"""Etapa 05 no Chromium: API fictícia, sem credenciais nem rede externa."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'tests/assistente-etapa01.html').read_text(encoding='utf-8').split('<script>\n(async () => {')[0]
html += """<script>
const ac=SAGAS_CONTABILIDADE;
const config={permissions:[...new Set([...ac.permissions[ac.BATCH],...ac.permissions[ac.ENTRY]])]};
const bridge=fixtureBridge(()=>true,config),base=bridge.request;
const period={id:'P',code:'2026',start_date:'2026-01-01',end_date:'2026-12-31',status:'CLOSED',closed_until:'2026-06-30'};
const lot={id:'B',code:'1',description:'Lote fictício',period_id:'P',start_date:'2026-07-01',end_date:'2026-12-31',status:'OPEN'};
const cc1={id:'CC1',code:'01.01.001',name:'Centro fictício A',active:1},cc2={id:'CC2',code:'01.01.002',name:'Centro fictício B',active:1};
const paths={
 '/api/accounting-periods':{periods:[period,{...period,id:'PF',code:'2025',closed_until:period.end_date}]},
 '/api/journal-batches':{batches:[lot,{...lot,id:'Z',code:'0'},{...lot,id:'L',code:'2',status:'LOCKED'}]},
 '/api/accounts':{accounts:[{id:'D',code:'1.01',name:'Débito fictício',active:1,analytic:1,reduced_code:'100'},
   {id:'C',code:'2.01',name:'Crédito fictício',active:1,analytic:1},{id:'S',code:'1',name:'Sintética',active:1,analytic:0}]},
 '/api/branches':{branches:[{id:'F',code:'01',name:'Filial fictícia',active:1}]},
 '/api/cost-centers':{cost_centers:[cc1,cc2]},
 '/api/history-templates':{history_templates:[{id:'H',code:'01',description:'Histórico fictício',active:1,complement_required:1}]}
};
let writes=0,previews=0,changed=false,failWrite=false,oldAPI=false,saved=null,permissionReads=0,pauseAuth=false,waiters=[];
const releaseAuth=()=>{pauseAuth=false;waiters.splice(0).forEach(f=>f());};
const by=(path,id)=>Object.values(paths[path])[0].find(x=>x.id===id)||null;
bridge.request=async (path,options)=>{
  if(path.startsWith('/api/auth/')){
    if(path==='/api/auth/permissions'){permissionReads++;if(pauseAuth)await new Promise(f=>waiters.push(f));}
    return base(path,options);
  }
  if(options.company!==true||options.cache!=='no-store'||options.authRedirect!==false)throw Error('Contrato inválido');
  if(options.method==='GET'&&paths[path])return paths[path];
  if(options.method==='GET'&&saved&&path.endsWith('/'+saved.id))return path.startsWith('/api/journal-batches/')?{batch:saved}:{entry:saved};
  const b=options.body;
  if(path.endsWith('/preview')&&options.method==='POST'){
    previews++;
    if(oldAPI)throw Error('Rota indisponível');
    const review_token=(changed?'b':'a').repeat(64);
    if(path.includes('journal-batches'))return {preview:{id:b.assistant_request_id,period,code:'2',description:b.description,
      cover_mode:b.cover_mode,start_date:b.start_date||'2026-07-01',end_date:b.end_date||'2026-12-31',
      cover_amount_cents:b.cover_amount?ac.cents(b.cover_amount):null,status:'OPEN',review_token}};
    const totals=ac.totals(b.lines);
    if(!totals||totals.debit!==totals.credit)throw Error('Desequilibrado');
    const lines=b.lines.map((l,i)=>({line_no:i+1,side:l.side,amount_cents:ac.cents(l.amount),
      account:by('/api/accounts',l.account_id),branch:by('/api/branches',l.branch_id||b.branch_id),
      cost_center:by('/api/cost-centers',l.cost_center_id),history:by('/api/history-templates',l.history_template_id),
      history_complement:l.history_complement,document_number:b.document_number,allocations:l.allocations.map(a=>({
        cost_center:by('/api/cost-centers',a.cost_center_id),amount_cents:ac.cents(a.amount),
        percentage_basis_points:Math.round(ac.cents(a.amount)/ac.cents(l.amount)*10000)
      }))}));
    return {preview:{id:b.assistant_request_id,period,batch:lot,entry_date:b.entry_date,branch:by('/api/branches',b.branch_id),
      document_number:b.document_number,description:b.description,lines,status:'POSTED',official_status:'PENDING',
      total_debit_cents:totals.debit,total_credit_cents:totals.credit,review_token}};
  }
  if(options.method==='POST'&&['/api/journal-batches','/api/journal-entries'].includes(path)){
    if(b.assistant_review!==(changed?'b':'a').repeat(64))throw Error('Conferência inválida');
    writes++;
    saved=path.endsWith('batches')?{id:b.assistant_request_id,code:'2',status:'OPEN'}:
      {id:b.assistant_request_id,status:'POSTED',official_status:'PENDING',total_debit:10,total_credit:10};
    if(failWrite)throw Error('Resposta fictícia perdida');
    return path.endsWith('batches')?{batch:saved}:{entry:saved};
  }
  throw Error('Endpoint fictício não permitido: '+path);
};
SAGAS_ASSISTENTE.mount(bridge);
document.querySelector('#app').classList.remove('hidden');
</script></body></html>"""
html=html.replace('<link rel="stylesheet" href="../assistente/assistente.css">','<style>'+(ROOT/'assistente/assistente.css').read_text()+'</style>')
for path in ['motor-fluxos.js','fluxos/demonstracao.js','fluxos/notas-fiscais.js','fluxos/contabilidade.js','api.js','permissoes.js','interface-fluxos.js','assistente.js']:
    marker='<script src="../assistente/'+path+'"></script>'
    assert html.count(marker)==1,path
    html=html.replace(marker,'<script>'+(ROOT/'assistente'/path).read_text(encoding='utf-8')+'</script>')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    for mode in ['batch-auto','batch-manual','entry','changed','uncertain','cancel','revoked','company','old-api','silent','batch-only']:
        page=browser.new_page(viewport={'width':390,'height':844})
        errors=[];network=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def block(route):
            network.append(route.request.url);route.abort()
        page.route('http://**/*',block);page.route('https://**/*',block)
        page.set_content(html)
        if mode=='batch-only':
            page.evaluate('config.permissions=[...ac.permissions[ac.BATCH]]')
        launcher=page.locator('.sa-launcher')
        def click(name):
            page.get_by_role('button',name=name,exact=True).click()
        def action(name):
            page.locator('[data-sa-accounting="'+name+'"]').first.click()
        def field(name,index=None):
            return page.locator('[data-accounting-field="'+name+'"]'+('' if index is None else '[data-item="'+str(index)+'"]'))
        def open_module():
            launcher.click()
            click('Gestão Contábil')
        open_module()
        if mode.startswith('batch'):
            if mode=='batch-only':
                expect(page.get_by_role('button',name='Lançar contabilmente',exact=True)).to_have_count(0)
                expect(page.get_by_role('button',name='Exercício fictício',exact=True)).to_have_count(0)
            click('Criar lote contábil')
            field('period_id').select_option('P')
            expect(field('period_id').locator('option[value=PF]')).to_have_count(0)
            field('description').fill('Lote fictício <b>texto</b>')
            if mode=='batch-manual':
                field('cover_mode').select_option('MANUAL')
                field('start_date').fill('2026-12-01')
                field('end_date').fill('2026-12-31')
                field('cover_amount').fill('25,50')
            action('next')
            expect(page.locator('.sa-flow')).to_contain_text('Código sugerido')
            expect(page.locator('.sa-flow .sa-summary b')).to_have_count(0)
            assert page.evaluate('writes')==0
            action('confirm')
            expect(page.locator('.sa-flow h3')).to_have_text('Lote contábil criado')
            assert page.evaluate('writes')==1
        else:
            click('Lançar contabilmente')
            field('period_id').select_option('P')
            expect(field('batch_id').locator('option[value=Z]')).to_have_count(0)
            expect(field('batch_id').locator('option[value=L]')).to_have_count(0)
            field('batch_id').select_option('B')
            field('branch_id').select_option('F')
            field('entry_date').fill('2026-06-30')
            action('next')
            expect(page.locator('.sa-error')).to_contain_text('intervalo contábil')
            field('entry_date').fill('2026-12-10')
            field('document_number').fill('FICTICIO')
            field('description').fill('Lançamento fictício')
            if mode=='silent':
                node=field('description')
                node.focus();page.evaluate("window.oldField=document.activeElement;pauseAuth=true;window.dispatchEvent(new Event('focus'))")
                page.wait_for_function('waiters.length>0')
                node.fill('Preservar edição')
                page.evaluate('releaseAuth()')
                page.wait_for_function('waiters.length===0')
                expect(node).to_have_value('Preservar edição')
                assert page.evaluate('oldField===document.activeElement && oldField===document.querySelector("[data-accounting-field=description]")')
            action('next')
            expect(field('side',0)).to_have_value('D')
            expect(field('side',1)).to_have_value('C')
            expect(field('account_id',0).locator('option[value=S]')).to_have_count(0)
            page.get_by_label('Pesquisar Conta contábil',exact=True).first.fill('100')
            field('account_id',0).select_option('D')
            field('amount',0).fill('10,00')
            field('history_template_id',0).select_option('H')
            field('account_id',1).select_option('C')
            field('amount',1).fill('4,00')
            action('next')
            expect(page.locator('.sa-error')).to_contain_text('fechar exatamente')
            action('addItem')
            field('side',2).select_option('C')
            field('account_id',2).select_option('C')
            field('amount',2).fill('6,00')
            action('next')
            expect(page.locator('.sa-error')).to_contain_text('complemento obrigatório')
            field('history_complement',0).fill('Complemento fictício')
            page.locator('[data-sa-accounting=addAllocation]').first.click()
            page.get_by_label('Centro de custo do rateio',exact=True).first.select_option('CC1')
            page.get_by_label('Valor do rateio (R$)',exact=True).first.fill('6,00')
            page.locator('[data-sa-accounting=addAllocation]').first.click()
            page.get_by_label('Centro de custo do rateio',exact=True).nth(1).select_option('CC2')
            page.get_by_label('Valor do rateio (R$)',exact=True).nth(1).fill('4,00')
            if mode=='old-api':page.evaluate('oldAPI=true')
            action('next')
            assert page.evaluate('writes')==0
            if mode=='old-api':
                expect(page.locator('.sa-error')).to_contain_text('Rota indisponível')
                expect(page.locator('[data-sa-accounting=confirm]')).to_have_count(0)
            else:
                expect(page.locator('.sa-flow')).to_contain_text('pendente de integração ao Lote 0 Oficial')
                expect(page.locator('.sa-flow')).to_contain_text('Centro fictício A')
                if mode=='cancel':
                    action('cancel')
                    expect(page.locator('.sa-flow h3')).to_have_text('Escolha um módulo')
                elif mode=='company':
                    page.evaluate("document.querySelector('#companySelect').value='B';document.querySelector('#companySelect').dispatchEvent(new Event('change'))")
                    expect(launcher).to_be_visible()
                    launcher.click()
                    expect(page.locator('.sa-flow h3')).to_have_text('Escolha um módulo')
                elif mode=='revoked':
                    page.evaluate("config.permissions=['accounting.entry.read']")
                    action('confirm')
                    expect(page.locator('.sa-flow h3')).to_have_text('Escolha um módulo')
                else:
                    if mode=='changed':
                        page.evaluate('changed=true')
                        action('confirm')
                        expect(page.locator('.sa-error')).to_contain_text('Confira a nova prévia')
                        assert page.evaluate('writes')==0
                    if mode=='uncertain':page.evaluate('failWrite=true')
                    action('confirm')
                    if mode=='uncertain':
                        expect(page.locator('.sa-error')).to_contain_text('Resultado incerto')
                        expect(page.locator('[data-sa-accounting=confirm]')).to_have_count(0)
                        action('reconcile')
                        expect(page.locator('.sa-error')).to_contain_text('Registro localizado pelo ID')
                    else:
                        expect(page.locator('.sa-flow h3')).to_have_text('Lançamento contabilizado')
                    assert page.evaluate('writes')==1
            if mode in ['cancel','revoked','company','old-api']:assert page.evaluate('writes')==0
        assert not errors and not network,(mode,errors,network)
        print(mode+': OK — somente API fictícia',flush=True)
        page.close()
    browser.close()
