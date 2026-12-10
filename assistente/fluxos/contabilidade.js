/* Etapa 05 — operações contábeis reais; conferência e gravação no Worker. */
(() => {
  'use strict';
  const BATCH='criar-lote', ENTRY='lancar-contabil';
  const basePermissions=['accounting.period.read','accounting.batch.read'];
  const permissions=Object.freeze({
    [BATCH]:Object.freeze([...basePermissions,'accounting.batch.manage']),
    [ENTRY]:Object.freeze([...basePermissions,'accounting.entry.read','accounting.entry.create',
      'accounting.account.read','core.branch.read','accounting.cost_center.read','accounting.history.read'])
  });
  const endpoints={[BATCH]:'/api/journal-batches',[ENTRY]:'/api/journal-entries'};
  const f=(id,label,maxLength=80,optional=false)=>({id,label,type:'text',maxLength,optional});
  const operations=[
    {id:BATCH,label:'Criar lote contábil',steps:[{id:'capa',label:'Período e capa do lote',type:'fields',fields:[
      f('period_id','Período contábil'),f('description','Descrição do lote',500),f('cover_mode','Tipo de capa'),
      f('start_date','Data inicial da capa',10,true),f('end_date','Data final da capa',10,true),f('cover_amount','Valor da capa (R$)',30,true)
    ]}]},
    {id:ENTRY,label:'Lançar contabilmente',steps:[
      {id:'cabecalho',label:'Identificação do lançamento',type:'fields',fields:[
        f('period_id','Período contábil'),f('batch_id','Lote de trabalho'),f('branch_id','Filial (opcional)',80,true),
        f('entry_date','Data do lançamento',10),f('document_number','Documento (opcional)',120,true),f('description','Descrição (opcional)',1000,true)
      ]},
      {id:'partidas',label:'Partidas de débito e crédito',type:'items',maxItems:40,fields:[
        f('side','Natureza da partida'),f('account_id','Conta contábil'),f('amount','Valor da partida (R$)',30),
        f('branch_id','Filial da partida (opcional)',80,true),f('cost_center_id','Centro de custo (opcional)',80,true),
        f('history_template_id','Histórico padrão (opcional)',80,true),f('history_complement','Complemento do histórico',2000,true),
        f('allocations','Rateios',2000,true)
      ]}
    ]}
  ];
  function register(modules) {
    return modules.map(m=>m.id==='contabilidade'?{...m,operations:[...m.operations,...operations]}:m);
  }
  const isOperation=id=>Object.hasOwn(permissions,id);
  const availablePeriod=p=>!!p && ['OPEN','CLOSED'].includes(p.status) &&
    !(p.status==='CLOSED'&&!p.closed_until) && (!p.closed_until||p.closed_until<p.end_date);
  const availableBatch=(b,p)=>!!b&&availablePeriod(p)&&b.period_id===p.id&&b.status==='OPEN'&&
    b.id!=='official'&&Number(b.code)!==0&&b.end_date>=p.start_date&&b.start_date<=p.end_date&&
    (!p.closed_until||b.end_date>p.closed_until);
  const catalogs={
    period_id:['/api/accounting-periods','periods',availablePeriod],
    batch_id:['/api/journal-batches','batches',b=>b.status==='OPEN'&&b.id!=='official'&&Number(b.code)!==0],
    branch_id:['/api/branches','branches',x=>x.active],
    account_id:['/api/accounts','accounts',x=>x.active&&x.analytic],
    cost_center_id:['/api/cost-centers','cost_centers',x=>x.active&&/^\d{2}\.\d{2}\.\d{3}$/.test(x.code)],
    history_template_id:['/api/history-templates','history_templates',x=>x.active]
  };
  const label=x=>[x.code,x.name||x.description,x.start_date&&x.end_date?x.start_date+' a '+x.end_date:null,
    x.closed_until?'fechado até '+x.closed_until:null].filter(Boolean).join(' — ')||x.id;
  const searchText=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  function cents(v) {
    const s=String(v).trim();
    if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s))return null;
    const [a,b='']=s.replace(/\./g,'').split(',');
    const n=Number(a)*100+Number(b.padEnd(2,'0'));
    return Number.isSafeInteger(n)&&n>0?n:null;
  }
  function totals(lines) {
    let debit=0,credit=0;
    for(const l of lines){
      const n=cents(l.amount);
      if(n===null||!['D','C'].includes(l.side))return null;
      if(l.side==='D')debit+=n;else credit+=n;
    }
    return Number.isSafeInteger(debit)&&Number.isSafeInteger(credit)?{debit,credit}:null;
  }
  function allocations(value) {
    if(!value)return [];
    const a=JSON.parse(value);
    if(!Array.isArray(a)||a.length>20||a.some(x=>!Array.isArray(x)||x.length!==2||
        typeof x[0]!=='string'||typeof x[1]!=='string'))throw Error('Rateios inválidos.');
    return a;
  }
  function payload(s,id) {
    if(s.operationId===BATCH){
      const h=s.answers.capa;
      const b={period_id:h.period_id,description:h.description.trim(),cover_mode:h.cover_mode,assistant_request_id:id};
      if(h.cover_mode==='MANUAL')Object.assign(b,{start_date:h.start_date,end_date:h.end_date,cover_amount:h.cover_amount});
      return b;
    }
    const h=s.answers.cabecalho;
    return {assistant_request_id:id,batch_id:h.batch_id,branch_id:h.branch_id||null,entry_date:h.entry_date,
      document_number:h.document_number.trim(),description:h.description.trim(),
      lines:s.answers.partidas.map(l=>({side:l.side,account_id:l.account_id,amount:l.amount,
        branch_id:l.branch_id||null,cost_center_id:l.cost_center_id||null,history_template_id:l.history_template_id||null,
        history_complement:l.history_complement.trim(),
        allocations:allocations(l.allocations).map(([cost_center_id,amount])=>({cost_center_id,amount}))}))};
  }
  function requestId(){
    const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
    const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
    return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
  }
  function createController({engine,guard,verify,getAccess,contextKey,requestFor,repaint,onSaved=()=>{}}) {
    let generation=0,key=null,op=null,id=null,lists=null,busy=false,preview=null,receipt=null,error='',attempted=false,uncertain=false;
    const state=()=>engine.getState();
    const definition=()=>operations.find(o=>o.id===op);
    const allowed=()=>getAccess()?.status==='ready'&&getAccess()?.key===key&&
      permissions[op]?.every(p=>getAccess().permissions?.includes(p));
    const current=g=>generation===g&&key!==null&&contextKey()===key&&state().operationId===op;
    const interactive=()=>guard()&&allowed()&&state().operationId===op;
    const set=(id,value,index)=>engine.dispatch({type:index===undefined?'field':'itemField',id,index,value:String(value??'')});
    const call=(path,method='GET',body)=>requestFor(key,path,{method,body,company:true,authRedirect:false,cache:'no-store'});
    const find=(id,v)=>lists?.[id]?.find(x=>x.id===v);
    function reset(){generation++;key=null;op=null;id=null;lists=null;busy=false;preview=null;receipt=null;error='';attempted=false;uncertain=false;}
    async function load(){
      if(!interactive()||busy)return;
      const g=generation;busy=true;error='';repaint();
      try{
        const keys=op===BATCH?['period_id']:Object.keys(catalogs);
        const entries=await Promise.all(keys.map(async k=>{
          const [path,prop,filter]=catalogs[k],r=await call(path);
          if(!Array.isArray(r?.[prop]))throw Error('Cadastro indisponível: '+prop);
          return [k,r[prop].filter(x=>typeof x?.id==='string'&&filter(x))];
        }));
        if(!current(g))return;
        lists=Object.fromEntries(entries);
      }catch(e){if(current(g)){lists=null;error=e.message||'Não foi possível consultar os cadastros.';}}
      finally{if(current(g)){busy=false;repaint();}}
    }
    function start(){
      reset();op=state().operationId;key=getAccess()?.key||null;id=requestId();
      if(op===BATCH)set('cover_mode','AUTO');
      else set('entry_date',new Date().toISOString().slice(0,10));
      void load();
    }
    function validate(s){
      const h=s.answers[op===BATCH?'capa':'cabecalho'];
      const p=find('period_id',h.period_id);
      if(!p)throw Error('Selecione um período disponível.');
      if(op===BATCH){
        if(!['AUTO','MANUAL'].includes(h.cover_mode))throw Error('Selecione o tipo de capa.');
        if(h.cover_mode==='MANUAL'&&(!h.start_date||!h.end_date||h.start_date>h.end_date||
          h.start_date<p.start_date||h.end_date>p.end_date||(p.closed_until&&h.start_date<=p.closed_until)||cents(h.cover_amount)===null))
          throw Error('Informe o intervalo aberto do período e o valor positivo da capa manual.');
        return;
      }
      const b=find('batch_id',h.batch_id);
      if(!availableBatch(b,p)||!h.entry_date||h.entry_date<b.start_date||h.entry_date>b.end_date||
          h.entry_date<p.start_date||h.entry_date>p.end_date||(p.closed_until&&h.entry_date<=p.closed_until))
        throw Error('Selecione um lote aberto e uma data no intervalo contábil disponível.');
      if(h.branch_id&&!find('branch_id',h.branch_id))throw Error('Filial indisponível.');
      if(s.step===0&&s.stage==='collect')return;
      const ls=s.answers.partidas,t=totals(ls);
      if(ls.length<2||!t||t.debit<=0||t.debit!==t.credit)throw Error('Débitos e créditos devem ser positivos e fechar exatamente em centavos.');
      let totalAlloc=0;
      for(const l of ls){
        if(!find('account_id',l.account_id))throw Error('Selecione uma conta analítica ativa.');
        for(const k of ['branch_id','cost_center_id','history_template_id'])if(l[k]&&!find(k,l[k]))throw Error('Cadastro indisponível: '+k);
        if(find('history_template_id',l.history_template_id)?.complement_required&&!l.history_complement.trim())
          throw Error('Preencha o complemento obrigatório do histórico.');
        const as=allocations(l.allocations);totalAlloc+=as.length;
        if(as.length&&(as.some(([cc,v])=>!find('cost_center_id',cc)||cents(v)===null)||
          as.reduce((n,a)=>n+cents(a[1]),0)!==cents(l.amount)))throw Error('Os rateios devem totalizar exatamente o valor da partida.');
      }
      if(totalAlloc>40)throw Error('Limite de 40 rateios por lançamento.');
    }
    function checkPreview(r){
      const p=r?.preview;
      if(p?.id!==id||!p.period||!/^[a-f0-9]{64}$/.test(p.review_token)||
        (op===ENTRY&&(!p.batch||!Array.isArray(p.lines)||p.status!=='POSTED'||p.official_status!=='PENDING'||
          !Number.isSafeInteger(p.total_debit_cents)||p.total_debit_cents<=0||p.total_debit_cents!==p.total_credit_cents))||
        (op===BATCH&&(!p.code||Number(p.code)===0||p.status!=='OPEN')))
        throw Error('Prévia contábil inválida ou versão do servidor indisponível.');
      return p;
    }
    const same=s=>JSON.stringify(state())===JSON.stringify(s);
    async function prepare(confirm=false){
      if(!interactive()||busy||attempted||state().stage!=='review'||confirm&&!preview)return;
      const g=generation,before=state(),token=preview?.review_token;
      busy=true;error='';repaint();
      try{
        validate(before);
        if(!await verify()||!current(g)||!interactive()||!same(before))return;
        const body=payload(before,id);
        const fresh=checkPreview(await call(endpoints[op]+'/preview','POST',body));
        if(!current(g)||!interactive()||!same(before))return;
        preview=fresh;
        if(!confirm)return;
        if(fresh.review_token!==token){error='Os dados mudaram. Confira a nova prévia e confirme novamente.';return;}
        const run=engine.dispatch({type:'confirm'});
        if(run.stage!=='executing')return;
        attempted=true;repaint();
        const r=await call(endpoints[op],'POST',{...body,assistant_review:token});
        if(!current(g))return;
        const saved=r?.[op===BATCH?'batch':'entry'];
        if(saved?.id!==id)throw Error('Resposta sem identificação correspondente.');
        receipt=saved;
        try{onSaved(key,op);}catch{/* Não repetir gravação já concluída. */}
        engine.dispatch({type:'resolve',runId:run.runId,ok:true});
      }catch(e){
        if(!current(g))return;
        if(attempted){
          const s=state();
          if(e.code==='ACCOUNTING_REVIEW_CHANGED'){
            attempted=false;preview=null;error='Os dados mudaram. Valide e confirme novamente.';
            engine.dispatch({type:'resolve',runId:s.runId,ok:false});engine.dispatch({type:'review'});
          }else{
            uncertain=true;error='Resultado incerto. Consulte o ID da tentativa antes de qualquer novo lançamento. '+(e.message||'');
            engine.dispatch({type:'resolve',runId:s.runId,ok:false});
          }
        }else{preview=null;error=e.message||'Não foi possível validar.';}
      }finally{if(current(g)){busy=false;repaint();}}
    }
    async function reconcile(){
      if(!interactive()||busy||!uncertain)return;
      const g=generation;busy=true;error='';repaint();
      try{
        if(!await verify()||!current(g)||!interactive())return;
        const r=await call(endpoints[op]+'/'+encodeURIComponent(id));
        if(!current(g))return;
        const saved=r?.[op===BATCH?'batch':'entry'];
        if(saved?.id!==id)throw Error('Registro não localizado.');
        receipt=saved;try{onSaved(key,op);}catch{}
        error='Registro localizado pelo ID da tentativa. Confira o resultado; não reenvie.';
      }catch(e){if(current(g))error='Resultado não comprovado. Não reenvie. Consulte o responsável. '+(e.message||'');}
      finally{if(current(g)){busy=false;repaint();}}
    }
    function choose(k,v,i){
      if(!interactive()||busy||!lists||state().stage!=='collect')return;
      const s=state(),step=definition().steps[s.step];
      if(!step.fields.some(f=>f.id===k))return;
      if(catalogs[k]&&v&&!find(k,v))return;
      if(k==='batch_id'&&v&&!availableBatch(find(k,v),find('period_id',s.answers.cabecalho.period_id)))return;
      set(k,v,i);preview=null;error='';
      if(k==='period_id'){
        if(op===ENTRY){set('batch_id','');engine.dispatch({type:'clearFollowing'});}
        else{set('start_date','');set('end_date','');}
        repaint();
      }else if(k==='cover_mode'||k==='history_template_id'){repaint();}
    }
    function act(type,index){
      if(!interactive()||busy)return;
      const s=state();
      if(type==='prepare'||type==='confirm'){void prepare(type==='confirm');return;}
      if(type==='reconcile'){void reconcile();return;}
      if(type==='load'){void load();return;}
      if(type==='cancel'||type==='new'){
        engine.dispatch({type:s.stage==='result'?'new':'cancel'});reset();repaint();return;
      }
      if(uncertain)return;
      preview=null;error='';
      if(type==='next'){
        try{validate(s);}catch(e){error=e.message;repaint();return;}
      }
      const after=engine.dispatch(type==='edit'?{type,step:index}:type==='removeItem'?{type,index}:{type});
      if(op===ENTRY&&after.stage==='collect'&&after.step===1){
        if(after.answers.partidas.length===1&&!after.answers.partidas[0].side){
          set('side','D',0);engine.dispatch({type:'addItem'});set('side','C',1);
        }else if(type==='addItem')set('side','D',after.answers.partidas.length-1);
      }
      repaint();
      if(after.stage==='review')void prepare();
    }
    function render(area,s,element){
      const add=(tag,text,parent=area,cls)=>element(tag,text,parent,cls);
      const btn=(text,type,index,primary=false,parent=area,action=null)=>{
        const b=add('button',text,parent,primary?'sa-primary':'sa-choice');b.type='button';b.dataset.saAccounting=type;
        b.disabled=busy;b.onclick=()=>{if(area.contains(b)&&interactive()&&!busy){if(action)action();else act(type,index);}};return b;
      };
      const pair=(dl,k,v)=>{add('dt',k,dl);add('dd',String(v??'—'),dl);};
      const shown=x=>x?label(x):'—';
      const updateTotals=()=>{
        const el=area.querySelector('[data-accounting-totals]');if(!el)return;
        const t=totals(state().answers.partidas);
        el.textContent=t?'Débitos: '+money(t.debit)+' | Créditos: '+money(t.credit)+' | '+(t.debit>0&&t.debit===t.credit?'Equilibrado':'Diferença: '+money(Math.abs(t.debit-t.credit))):'Informe valores válidos nas partidas.';
      };
      function selector(parent,title,options,value,optional,onchange){
        const lab=add('label',title,parent,'sa-field');
        const search=add('input',null,lab);search.type='search';search.placeholder='Pesquisar código ou nome';search.setAttribute('aria-label','Pesquisar '+title);
        const control=add('select',null,lab);control.setAttribute('aria-label',title);
        const fill=selected=>{
          control.replaceChildren();add('option',optional?'Não informado':'Selecione…',control).value='';
          for(const x of options)if(x.id===selected||searchText(label(x)+' '+(x.reduced_code||'')).includes(searchText(search.value)))add('option',label(x),control).value=x.id;
          if(selected&&!options.some(x=>x.id===selected))add('option','Indisponível: '+selected,control).value=selected;
          control.value=selected;
        };
        fill(value);search.oninput=()=>fill(control.value);
        control.onchange=()=>{if(area.contains(control)&&interactive())onchange(control.value);};return control;
      }
      function field(parent,d,value,index){
        const k=d.id;let control;
        if(k==='allocations'){
          const as=allocations(value);
          add('p','Rateios opcionais por centro de custo; informe valores que somem à partida.',parent);
          const update=(a,rebuild=false)=>{choose(k,JSON.stringify(a),index);if(rebuild)repaint();};
          as.forEach(([cc,v],i)=>{
            const group=add('fieldset',null,parent);add('legend','Rateio '+(i+1),group);
            selector(group,'Centro de custo do rateio',lists.cost_center_id,cc,false,val=>{const a=allocations(state().answers.partidas[index].allocations);a[i][0]=val;update(a);});
            const lab=add('label','Valor do rateio (R$)',group,'sa-field');
            const input=add('input',null,lab);input.value=v;input.inputMode='decimal';input.maxLength=30;input.setAttribute('aria-label','Valor do rateio (R$)');
            input.oninput=()=>{if(!area.contains(input)||!interactive())return;const a=allocations(state().answers.partidas[index].allocations);a[i][1]=input.value;update(a);};
            btn('Remover rateio','removeAllocation',i,false,group,()=>{const a=allocations(state().answers.partidas[index].allocations);a.splice(i,1);update(a,true);});
          });
          if(as.length<20)btn('Adicionar rateio','addAllocation',index,false,parent,()=>{const a=allocations(state().answers.partidas[index].allocations);a.push(['','']);update(a,true);});
          return;
        }
        if(catalogs[k]){
          const opts=k==='batch_id'?lists[k].filter(b=>availableBatch(b,find('period_id',s.answers.cabecalho.period_id))):lists[k];
          control=selector(parent,d.label,opts,value,d.optional,v=>choose(k,v,index));
        }else{
          const lab=add('label',d.label,parent,'sa-field');
          if(k==='side'||k==='cover_mode'){
            control=add('select',null,lab);
            for(const [v,t] of (k==='side'?[['','Selecione…'],['D','Débito'],['C','Crédito']]:[['AUTO','Automática'],['MANUAL','Manual']]))add('option',t,control).value=v;
          }else{
            control=add(k==='history_complement'?'textarea':'input',null,lab);
            if(control.tagName==='INPUT')control.type=k.endsWith('_date')?'date':'text';
            control.maxLength=d.maxLength;control.autocomplete='off';
            if(k==='amount'||k==='cover_amount')control.inputMode='decimal';
          }
          control.value=value;
          const change=()=>{if(area.contains(control)){choose(k,control.value,index);if(k==='side'||k==='amount')updateTotals();}};
          if(control.tagName==='SELECT')control.onchange=change;else control.oninput=change;
          control.setAttribute('aria-label',d.label);
        }
        control.dataset.accountingField=k;if(index!==undefined)control.dataset.item=String(index);
      }
      if(error)add('p',error,area,'sa-error').setAttribute('role','alert');
      if(busy){add('p',attempted?'Gravação ou consulta em andamento. Não repita.':'Validando no SAGAS…').setAttribute('role','status');return;}
      if(s.stage==='result'||receipt&&uncertain){
        const d=add('dl',null,area,'sa-summary');pair(d,'ID do registro',receipt.id);
        if(op===BATCH){pair(d,'Código do lote',receipt.code);pair(d,'Situação',receipt.status);}
        else{pair(d,'Situação',receipt.status);pair(d,'Lote 0',receipt.official_status==='PENDING'?'Pendente de integração':receipt.official_status);
          pair(d,'Débito / crédito',money(Math.round(receipt.total_debit*100))+' / '+money(Math.round(receipt.total_credit*100)));}
        btn('Voltar aos módulos','new',undefined,true);return;
      }
      if(uncertain||s.stage==='error'||s.stage==='executing'){
        add('p','ID da tentativa: '+id);add('p','Nenhum reenvio automático será realizado. Anote o ID antes de sair.');
        if(uncertain)btn('Consultar resultado sem gravar','reconcile',undefined,true);
        if(s.stage!=='executing')btn('Descartar rascunho e voltar aos módulos','cancel');return;
      }
      if(!lists){btn('Consultar cadastros novamente','load',undefined,true);btn('Cancelar','cancel');return;}
      if(s.stage==='collect'){
        const step=definition().steps[s.step],values=s.answers[step.id];
        add('p','Passo '+(s.step+1)+' de '+definition().steps.length,area,'sa-context');
        if(step.type==='fields'){
          for(const d of step.fields)if(op!==BATCH||values.cover_mode==='MANUAL'||!['start_date','end_date','cover_amount'].includes(d.id))field(area,d,values[d.id]);
          if(op===BATCH&&values.cover_mode==='AUTO')add('p','A capa automática usa o intervalo disponível do período; o código será sugerido pelo SAGAS na conferência.');
        }else{
          values.forEach((v,i)=>{
            const group=add('fieldset',null);add('legend','Partida '+(i+1),group);
            for(const d of step.fields)field(group,d,v[d.id],i);
            if(find('history_template_id',v.history_template_id)?.complement_required)add('p','Complemento obrigatório para o histórico selecionado.',group);
            if(values.length>2)btn('Remover partida','removeItem',i,false,group);
          });
          if(values.length<step.maxItems)btn('Adicionar partida','addItem');
          add('p','',area,'sa-context').dataset.accountingTotals='';updateTotals();
        }
        if(s.error)add('p',s.error,area,'sa-error').setAttribute('role','alert');
        btn(s.step===definition().steps.length-1?'Validar e conferir':'Avançar','next',undefined,true);
        if(s.step>0)btn('Voltar','back');btn('Cancelar e descartar rascunho','cancel');return;
      }
      if(s.stage==='review'){
        if(!preview)btn('Validar dados e efeitos no servidor','prepare',undefined,true);
        else{
          add('p','Confira os dados validados pelo SAGAS. A prévia não grava registros.');
          const d=add('dl',null,area,'sa-summary');pair(d,'Período',shown(preview.period));
          if(op===BATCH){
            pair(d,'Código sugerido',preview.code);pair(d,'Descrição',preview.description);pair(d,'Capa',preview.cover_mode==='MANUAL'?'Manual':'Automática');
            pair(d,'Intervalo',preview.start_date+' a '+preview.end_date);pair(d,'Valor da capa',preview.cover_amount_cents==null?'Automático':money(preview.cover_amount_cents));
            pair(d,'Efeito','Novo lote de trabalho aberto, sem lançamentos.');
          }else{
            pair(d,'Lote de trabalho',shown(preview.batch));pair(d,'Data',preview.entry_date);pair(d,'Filial',shown(preview.branch));
            pair(d,'Documento',preview.document_number);pair(d,'Descrição',preview.description);
            pair(d,'Débitos',money(preview.total_debit_cents));pair(d,'Créditos',money(preview.total_credit_cents));
            pair(d,'Efeito','Contabilizado imediatamente; pendente de integração ao Lote 0 Oficial.');
            for(const l of preview.lines){
              const dl=add('dl',null,area,'sa-summary');pair(dl,'Partida '+l.line_no,(l.side==='D'?'Débito':'Crédito')+' • '+money(l.amount_cents));
              pair(dl,'Conta',shown(l.account));pair(dl,'Filial',shown(l.branch));pair(dl,'Centro de custo',shown(l.cost_center));
              pair(dl,'Histórico',shown(l.history));pair(dl,'Complemento',l.history_complement);pair(dl,'Documento',l.document_number);
              for(const a of l.allocations)pair(dl,'Rateio',shown(a.cost_center)+' • '+money(a.amount_cents)+' • '+(a.percentage_basis_points/100).toFixed(2)+'%');
            }
          }
          btn(op===BATCH?'Confirmar e criar lote real':'Confirmar e gravar lançamento real','confirm',undefined,true);
        }
        definition().steps.forEach((step,i)=>btn('Editar '+step.label.toLowerCase(),'edit',i));
        btn('Cancelar e descartar rascunho','cancel');
      }
    }
    return Object.freeze({start,reset,render});
  }
  globalThis.SAGAS_CONTABILIDADE=Object.freeze({BATCH,ENTRY,permissions,isOperation,register,createController,payload,cents,totals,availablePeriod,availableBatch});
})();
