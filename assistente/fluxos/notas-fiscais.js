/* Etapa 04 — fluxo de lançamento direto; regras de negócio no Worker existente. */
(() => {
  'use strict';
  const OP = 'lancar-nota';
  const PATH = '/api/purchase-invoices';
  const catalogs = {
    supplier_id: ['/api/purchase-suppliers', 'suppliers', x => x.active],
    movement_type_id: ['/api/movement-types', 'movement_types', x => x.active],
    branch_id: ['/api/branches', 'branches', x => x.active],
    accounting_event_id: ['/api/movement-accounting-events', 'events', x => x.active],
    accounting_batch_id: ['/api/journal-batches', 'batches', x => x.status === 'OPEN'],
    product_id: ['/api/purchase-products', 'products', x => x.active],
    budget_nature_id: ['/api/budget-natures', 'natures', x => x.active && x.synthetic_analytic === 'ANALYTIC'],
    cost_center_id: ['/api/cost-centers', 'cost_centers', x => x.active && /^\d{2}\.\d{2}\.\d{3}$/.test(x.code)]
  };
  const permissions = Object.freeze([
    'purchasing.receipt.read', 'purchasing.receipt.manage', 'purchasing.supplier.read',
    'purchasing.product.read', 'purchasing.movement_type.read', 'core.branch.read',
    'purchasing.accounting_event.read', 'accounting.batch.read', 'purchasing.nature.read',
    'accounting.cost_center.read'
  ]);
  const f = (id, label, maxLength = 80, optional = false) => ({id, label, type:'text', maxLength, optional});
  const operation = {
    id: OP, label: 'Lançar Nota Fiscal',
    steps: [
      {id:'cabecalho', label:'Identificação e parâmetros', type:'fields', fields:[
        f('movement_type_id','Tipo de movimento'), f('supplier_id','Fornecedor'),
        f('branch_id','Filial (opcional)',80,true), f('document_number','Número da nota',120),
        f('series','Série (opcional)',40,true), f('issue_date','Emissão',10), f('entry_date','Entrada',10),
        f('due_date','Primeiro vencimento',10), f('freight','Frete (R$)',30),
        f('accounting_event_id','Evento contábil',80,true), f('accounting_batch_id','Lote contábil',80,true),
        f('notes','Observações (opcional)',2000,true)
      ]},
      {id:'itens', label:'Produtos e serviços', type:'items', maxItems:100, fields:[
        f('product_id','Produto ou serviço'), f('quantity','Quantidade (até 3 decimais)',30),
        f('unit','Unidade (padrão do produto se vazia)',20,true), f('unit_price','Valor unitário (R$)',30),
        f('budget_nature_id','Natureza orçamentária/financeira',80,true),
        f('cost_center_id','Centro de custo',80,true)
      ]},
      {id:'parcelas', label:'Parcelas e vencimentos', type:'items', maxItems:60, fields:[
        f('due_date','Vencimento',10), f('amount','Valor da parcela (R$)',30)
      ]}
    ]
  };
  function register(modules) {
    return modules.map(m => m.id === 'notas-estoque' ? {...m,operations:[...m.operations,operation]} : m);
  }
  const money = n => (n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const decimal = n => (n/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false});
  const label = x => [x.code,x.name || x.description].filter(Boolean).join(' - ') || x.id;
  const normalized = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function plusMonths(date, months) {
    const [year,month,day] = date.split('-').map(Number);
    const total = year*12+month-1+months, y = Math.floor(total/12), m = total%12;
    return String(y).padStart(4,'0')+'-'+String(m+1).padStart(2,'0')+'-'+String(Math.min(day,new Date(Date.UTC(y,m+1,0)).getUTCDate())).padStart(2,'0');
  }
  function split(total, count, date) {
    if (!Number.isSafeInteger(total) || !Number.isInteger(count) || count<1 || count>60 || total<count ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Informe parcelas e vencimento válidos.');
    const base = Math.floor(total/count);
    return Array.from({length:count},(_,i)=>({due_date:plusMonths(date,i),amount:decimal(base+(i===count-1?total-base*count:0))}));
  }
  function payload(s, includeInstallments = true) {
    const h=s.answers.cabecalho;
    const body={...h, document_number:h.document_number.trim(), series:h.series.trim(),
      branch_id:h.branch_id||null, accounting_event_id:h.accounting_event_id||null,
      accounting_batch_id:h.accounting_batch_id||null,
      items:s.answers.itens.map(i=>({...i,budget_nature_id:i.budget_nature_id||null,cost_center_id:i.cost_center_id||null}))};
    if(includeInstallments) body.installments=s.answers.parcelas.map(x=>({...x}));
    return body;
  }
  function createController({engine, guard, verify, getAccess, contextKey, requestFor, repaint, onSaved = ()=>{}}) {
    let generation=0,key=null,lists=null,busy=false,preview=null,receipt=null,error='',attempted=null,uncertain=false;
    const state=()=>engine.getState();
    const allowed=()=>getAccess()?.key===key && permissions.every(p=>getAccess()?.permissions?.includes(p));
    const current=(g)=>generation===g && key!==null && contextKey()===key && state().operationId===OP;
    const interactive=()=>guard() && allowed() && state().operationId===OP;
    function reset(){ generation++;key=null;lists=null;busy=false;preview=null;receipt=null;error='';attempted=null;uncertain=false; }
    function set(id,value,index) {
      engine.dispatch({type:index===undefined?'field':'itemField',id,index,value:String(value??'')});
    }
    async function call(path,method='GET',body) {
      return requestFor(key,path,{method,body,company:true,authRedirect:false,cache:'no-store'});
    }
    function checkedPreview(response) {
      const p=response?.preview;
      if(!p || !/^[a-f0-9]{64}$/.test(p.review_token) || !Number.isSafeInteger(p.total_cents) ||
          p.total_cents<=0 || !Array.isArray(p.items) || !Array.isArray(p.installments) ||
          !Array.isArray(p.accounting_lines) || !Array.isArray(p.stock)) throw Error('Prévia inválida ou API da Etapa 04 indisponível.');
      return p;
    }
    async function load() {
      if(!interactive() || busy) return;
      const g=generation;busy=true;error='';repaint();
      try {
        const entries=await Promise.all(Object.entries(catalogs).map(async ([id,[path,prop,filter]])=>{
          const data=await call(path);
          if(!Array.isArray(data?.[prop])) throw Error('Cadastro indisponível: '+prop);
          return [id,data[prop].filter(x=>typeof x?.id==='string' && filter(x))];
        }));
        if(!current(g))return;
        lists=Object.fromEntries(entries);
        for(const id of ['supplier_id','movement_type_id','product_id'])if(!lists[id].length)throw Error('Não há cadastro ativo para '+id+'.');
      } catch(e){if(current(g)){lists=null;error=e.message||'Não foi possível consultar os cadastros.';}}
      finally {if(current(g)){busy=false;repaint();}}
    }
    function start(){
      reset();key=getAccess()?.key||null;
      const today=new Date().toISOString().slice(0,10);
      for(const id of ['issue_date','entry_date','due_date'])set(id,today);
      set('freight','0,00');void load();
    }
    function choose(id,value,index){
      if(!interactive()||busy||!lists)return;
      const s=state(); if(s.stage!=='collect')return;
      const step=operation.steps[s.step], def=step.fields.find(f=>f.id===id);
      if(!def || (step.type==='items'?!Number.isInteger(index):index!==undefined))return;
      if(catalogs[id] && value && !lists[id].some(x=>x.id===value))return;
      const old=s.answers.cabecalho;
      if(id==='accounting_event_id'&&step.id==='cabecalho'){
        const mt=lists.movement_type_id.find(x=>x.id===old.movement_type_id);
        if(!mt?.allow_edit_accounting_event)return;
      }
      set(id,value,index);preview=null;error='';
      if(step.id==='cabecalho'&&id==='movement_type_id'&&old.movement_type_id!==value){
        const mt=lists.movement_type_id.find(x=>x.id===value);
        set('accounting_event_id',mt?.accounting_event_id||'');set('accounting_batch_id','');
        engine.dispatch({type:'clearFollowing'});
        repaint();
      } else if(step.id==='cabecalho'&&id==='accounting_event_id'){
        set('accounting_batch_id','');repaint();
      } else if(step.id==='cabecalho'&&id==='issue_date'){
        set('entry_date',value);repaint();
      } else if(step.id==='itens'&&id==='product_id'){
        const p=lists.product_id.find(x=>x.id===value),mt=lists.movement_type_id.find(x=>x.id===old.movement_type_id);
        set('unit',p?.purchase_unit||p?.unit||'',index);
        set('budget_nature_id',mt?.fetch_product_nature?p?.budget_nature_id||'':'',index);
        repaint();
      }
    }
    async function prepare(distribute=false){
      if(!interactive()||busy)return;
      const before=state(),g=generation;busy=true;error='';repaint();
      try{
        if(!await verify()||!current(g)||!interactive()||JSON.stringify(state())!==JSON.stringify(before))return;
        const p=checkedPreview(await call(PATH+'/preview','POST',payload(before,!distribute)));
        if(!current(g)||JSON.stringify(state())!==JSON.stringify(before))return;
        if(distribute){
          const parts=split(p.total_cents,before.answers.parcelas.length,before.answers.cabecalho.due_date);
          parts.forEach((v,i)=>{set('due_date',v.due_date,i);set('amount',v.amount,i);});
        }else preview=p;
      }catch(e){if(current(g)){preview=null;error=e.message||'Não foi possível validar a nota.';}}
      finally{if(current(g)){busy=false;repaint();}}
    }
    async function confirm(){
      if(!interactive()||busy||!preview||state().stage!=='review'||attempted)return;
      const before=state(),g=generation,token=preview.review_token;
      busy=true;error='';repaint();
      try{
        if(!await verify()||!current(g)||!interactive()||JSON.stringify(state())!==JSON.stringify(before))return;
        const fresh=checkedPreview(await call(PATH+'/preview','POST',payload(before)));
        if(!current(g)||!interactive()||JSON.stringify(state())!==JSON.stringify(before))return;
        preview=fresh;
        if(fresh.review_token!==token){error='Os dados ou efeitos mudaram. Confira a nova prévia e confirme novamente.';return;}
        const run=engine.dispatch({type:'confirm'});
        if(run.stage!=='executing')return;
        // Só uma tentativa. Nenhum reenvio automático, inclusive após timeout.
        attempted=payload(before);repaint();
        const response=await call(PATH,'POST',{...attempted,assistant_review:token});
        if(!current(g))return;
        const inv=response?.invoice;
        if(!inv?.id||!inv?.number)throw Error('Resposta de gravação sem identificação.');
        receipt=inv;try{onSaved(key);}catch{/* Resultado já recebido; não repetir. */}
        engine.dispatch({type:'resolve',runId:run.runId,ok:true});
      }catch(e){
        if(!current(g))return;
        if(attempted){
          const s=state();
          // REVIEW_CHANGED é rejeitado pelo servidor antes de iniciar a transação.
          if(e.code==='INVOICE_REVIEW_CHANGED'){
            attempted=null;preview=null;error='A configuração mudou. Revise e confirme novamente.';
            engine.dispatch({type:'resolve',runId:s.runId,ok:false});
            engine.dispatch({type:'review'});
          }else{
            uncertain=true;error='Não foi possível confirmar o resultado da gravação. Consulte a nota antes de qualquer nova tentativa. '+(e.message||'');
            engine.dispatch({type:'resolve',runId:s.runId,ok:false});
          }
        }else {preview=null;error=e.message||'Revalidação não concluída.';}
      }finally{if(current(g)){busy=false;repaint();}}
    }
    async function reconcile(){
      if(!interactive()||busy||!attempted||!uncertain)return;
      const g=generation;busy=true;repaint();
      try{
        if(!await verify()||!current(g)||!interactive())return;
        const data=await call(PATH);
        if(!Array.isArray(data?.invoices))throw Error('Consulta inválida.');
        const supplier=lists.supplier_id.find(x=>x.id===attempted.supplier_id);
        const candidates=data.invoices.filter(x=>x.supplier_code===supplier?.code &&
          x.document_number===attempted.document_number && (x.series||'')===attempted.series);
        if(candidates.length!==1){error='Não foi possível identificar uma nota única. Não reenvie; consulte o módulo tradicional e confirme com o responsável.';return;}
        const detail=(await call(PATH+'/'+encodeURIComponent(candidates[0].id))).invoice;
        if(!current(g))return;
        if(detail?.supplier_id!==attempted.supplier_id||detail?.document_number!==attempted.document_number||
          (detail?.series||'')!==attempted.series)throw Error('Documento não corresponde à identificação consultada.');
        receipt=detail;try{onSaved(key);}catch{/* Somente invalidar cache. */}error='Nota localizada. Confira o registro e os efeitos; a consulta não comprova que esta tentativa o criou.';
      }catch(e){if(current(g))error='Reconciliação indisponível. Não reenvie. '+(e.message||'');}
      finally{if(current(g)){busy=false;repaint();}}
    }
    function act(type,index){
      if(!interactive()||busy)return;
      const s=state();preview=type==='confirm'?preview:null;
      if(type==='confirm'){void confirm();return;}
      if(type==='prepare'){void prepare();return;}
      if(type==='distribute'){void prepare(true);return;}
      if(type==='load'){void load();return;}
      if(type==='reconcile'){void reconcile();return;}
      if(type==='new'||type==='cancel'){
        if(s.stage==='result')engine.dispatch({type:'new'});else engine.dispatch({type:'cancel'});
        reset();repaint();return;
      }
      if(uncertain)return;
      error='';
      if(type==='edit')engine.dispatch({type:'edit',step:index});
      else if(type==='removeItem')engine.dispatch({type,index});
      else engine.dispatch({type});
      const n=state();
      if(n.stage==='collect'&&n.step===1){
        n.answers.itens.forEach((item,i)=>{
          if(!item.quantity)set('quantity','1',i);
          if(!item.unit_price)set('unit_price','0,00',i);
        });
      }
      if(n.stage==='collect'&&n.step===2){
        n.answers.parcelas.forEach((part,i)=>{
          if(!part.due_date)set('due_date',plusMonths(n.answers.cabecalho.due_date,i),i);
        });
      }
      repaint();
      if(n.stage==='review')void prepare();
    }
    function render(area,s,element){
      const add=(tag,text,parent=area,cls)=>element(tag,text,parent,cls);
      const btn=(text,type,index,primary=false,parent=area)=>{
        const b=add('button',text,parent,primary?'sa-primary':'sa-choice');b.type='button';b.dataset.saInvoice=type;
        b.disabled=busy;b.onclick=()=>{if(area.contains(b))act(type,index);};return b;
      };
      const line=(dl,k,v)=>{add('dt',k,dl);add('dd',String(v??'—'),dl);};
      const lookup=(id,value)=>lists?.[id]?.find(x=>x.id===value);
      const shown=(id,value)=>value?(lookup(id,value)?label(lookup(id,value)):value):'—';
      function field(parent,def,value,index){
        const name=add('label',def.label,parent,'sa-field');
        let control;
        const mt=lookup('movement_type_id',s.answers.cabecalho.movement_type_id);
        if(catalogs[def.id]){
          const search=add('input',null,name);search.type='search';search.placeholder='Pesquisar código ou nome';search.setAttribute('aria-label','Pesquisar '+def.label);
          control=add('select',null,name);
          const options=lists[def.id];
          const fill=(selected=control.value)=>{
            control.replaceChildren();add('option',def.optional?'Padrão / não informado':'Selecione…',control).value='';
            for(const x of options)if(x.id===selected||normalized(label(x)).includes(normalized(search.value)))add('option',label(x),control).value=x.id;
            if(selected&&!options.some(x=>x.id===selected))add('option','Cadastro não disponível: '+selected,control).value=selected;
            control.value=selected;
          };
          fill(value);search.oninput=()=>fill();
          const disabled=def.id==='accounting_event_id'&&!mt?.allow_edit_accounting_event ||
            def.id==='accounting_batch_id'&&!s.answers.cabecalho.accounting_event_id;
          control.disabled=search.disabled=disabled;
          control.onchange=()=>{if(area.contains(control))choose(def.id,control.value,index);};
        }else{
          control=add(def.id==='notes'?'textarea':'input',null,name);
          if(control.tagName==='INPUT')control.type=def.id.endsWith('_date')?'date':'text';
          control.maxLength=def.maxLength;control.value=value;control.autocomplete='off';
          if(['quantity','unit_price','freight','amount'].includes(def.id))control.inputMode='decimal';
          control.oninput=()=>{if(area.contains(control))choose(def.id,control.value,index);};
        }
        control.setAttribute('aria-label',def.label);
        control.dataset.invoiceField=def.id;if(index!==undefined)control.dataset.item=String(index);
      }
      if(error)add('p',error,area,'sa-error').setAttribute('role','alert');
      if(busy){add('p',attempted?'Gravação/consulta em andamento. Não repita.':'Validando no SAGAS…').setAttribute('role','status');return;}
      if(s.stage==='result'||receipt&&uncertain){
        const dl=add('dl',null,area,'sa-summary');
        line(dl,'Documento',receipt?.document_number);line(dl,'Lançamento',receipt?.number);line(dl,'ID',receipt?.id);
        line(dl,'Total',receipt?.total_cents!=null?money(receipt.total_cents):receipt?.total);
        line(dl,'Financeiro',receipt?.financial_payable_id||'Não gerado');line(dl,'Contabilidade',receipt?.journal_entry_id||'Não gerado');line(dl,'Estoque',receipt?.stock_effect);
        btn('Voltar aos módulos','new',undefined,true);return;
      }
      if(uncertain||s.stage==='executing'||s.stage==='error'){
        if(uncertain)btn('Consultar resultado sem gravar','reconcile',undefined,true);
        add('p','Nenhum reenvio automático será realizado.');if(s.stage!=='executing')btn('Descartar rascunho e voltar aos módulos','cancel');return;
      }
      if(!lists){btn('Consultar cadastros novamente','load',undefined,true);btn('Cancelar','cancel');return;}
      if(s.stage==='collect'){
        const step=operation.steps[s.step],values=s.answers[step.id];
        add('p','Passo '+(s.step+1)+' de '+operation.steps.length,area,'sa-context');
        if(step.type==='fields')for(const def of step.fields)field(area,def,values[def.id]);
        else{
          values.forEach((v,i)=>{
            const group=add('fieldset',null);add('legend',(s.step===1?'Item ':'Parcela ')+(i+1),group);
            for(const def of step.fields)field(group,def,v[def.id],i);
            if(values.length>1)btn('Remover '+(s.step===1?'item ':'parcela ')+(i+1),'removeItem',i,false,group);
          });
          if(values.length<step.maxItems)btn(s.step===1?'Adicionar item':'Adicionar parcela','addItem');
          if(s.step===2)btn('Distribuir valores igualmente pelo total validado','distribute');
        }
        if(s.step===0){
          const mt=lookup('movement_type_id',values.movement_type_id);
          if(mt)add('p',(mt.generate_financial?'Gera contas a pagar':'Sem financeiro')+' • Estoque: '+mt.stock_effect+' • '+(mt.accounting_event_id?'Evento contábil padrão':'Sem evento padrão'));
          add('p','Tributos e descontos não são campos separados do lançamento existente. Informe os valores conforme o documento e as regras do SAGAS.');
        }
        if(s.error)add('p',s.error,area,'sa-error').setAttribute('role','alert');
        btn(s.step===2?'Validar e conferir':'Avançar','next',undefined,true);
        if(s.step>0)btn('Voltar','back');btn('Cancelar e descartar rascunho','cancel');return;
      }
      if(s.stage==='review'){
        if(!preview)btn('Validar dados e efeitos no servidor','prepare',undefined,true);
        else{
          add('p','Confira os dados reais antes de confirmar. A prévia não cria documentos.');
          const dl=add('dl',null,area,'sa-summary');
          for(const def of operation.steps[0].fields){
            const id=def.id;
            const v=id==='supplier_id'?preview.supplier_code+' - '+preview.supplier_name:
              id==='movement_type_id'?preview.movement_type_code+' - '+preview.movement_type_name:
              id==='due_date'?preview.installments[0]?.due_date:
              id==='freight'?money(preview.freight_cents):
              shown(id,preview[id]??s.answers.cabecalho[id]);
            line(dl,def.label,v);
          }
          line(dl,'Subtotal',money(preview.items_subtotal_cents));line(dl,'Frete',money(preview.freight_cents));line(dl,'Total',money(preview.total_cents));
          add('h4','Itens validados');
          for(const i of preview.items){const d=add('dl',null,area,'sa-summary');line(d,'Produto/serviço',i.product_code+' - '+i.description);line(d,'Quantidade / unidade',i.quantity_milli/1000+' '+i.unit);line(d,'Unitário / total',money(i.unit_price_cents)+' / '+money(i.total_cents));line(d,'Natureza',shown('budget_nature_id',i.budget_nature_id));line(d,'Centro de custo',shown('cost_center_id',i.cost_center_id));}
          add('h4','Parcelas e financeiro');
          add('p',preview.generate_financial?'Serão gerados títulos de contas a pagar.':'Não serão gerados títulos.');
          for(const p of preview.installments)add('p','Parcela '+p.no+' — '+p.due_date+' — '+money(p.amount_cents));
          add('h4','Contabilidade');
          if(!preview.accounting_lines.length)add('p','Sem lançamento contábil.');
          for(const l of preview.accounting_lines){
            const d=add('dl',null,area,'sa-summary');
            line(d,l.side==='D'?'Débito':'Crédito',(l.account_code||l.account_id)+' • '+money(l.amount_cents));
            line(d,'Filial',shown('branch_id',l.branch_id));line(d,'Centro de custo',shown('cost_center_id',l.cost_center_id));
            line(d,'Histórico',l.history_complement||'—');
          }
          add('h4','Estoque');
          if(!preview.stock.length)add('p','Sem movimentação de estoque.');
          for(const m of preview.stock)add('p',m.product_code+' • '+(m.quantity_milli>0?'Entrada ':'Saída ')+Math.abs(m.quantity_milli)/1000);
          btn('Confirmar e gravar Nota Fiscal real','confirm',undefined,true);
        }
        operation.steps.forEach((step,i)=>btn('Editar '+step.label.toLowerCase(),'edit',i));
        btn('Cancelar e descartar rascunho','cancel');
      }
    }
    return Object.freeze({start,reset,render});
  }
  globalThis.SAGAS_NOTAS_FISCAIS=Object.freeze({OP,permissions,register,createController,payload,split});
})();
