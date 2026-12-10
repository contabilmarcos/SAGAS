"""Fluxo real do assistente no Chromium com API inteiramente fictícia."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
html = (ROOT/'tests/assistente-etapa01.html').read_text(encoding='utf-8').split('<script>\n(async () => {')[0]
html += """<script>
const config={permissions:[...SAGAS_NOTAS_FISCAIS.permissions]};
const bridge=fixtureBridge(()=>true,config);
const base=bridge.request;
const paths={
 '/api/purchase-suppliers':{suppliers:[{id:'S',code:'F001',name:'Fornecedor fictício',active:1}]},
 '/api/movement-types':{movement_types:[{id:'MT',code:'01',name:'Compra fictícia',active:1,generate_financial:1,stock_effect:'IN',accounting_event_id:'E',allow_edit_accounting_event:0}]},
 '/api/branches':{branches:[{id:'F',code:'01',name:'Filial fictícia',active:1}]},
 '/api/movement-accounting-events':{events:[{id:'E',code:'EV01',name:'Evento fictício',active:1}]},
 '/api/journal-batches':{batches:[{id:'B',code:'01',description:'Lote fictício',status:'OPEN'}]},
 '/api/purchase-products':{products:[{id:'P',code:'P001',description:'Produto fictício',item_type:'PRODUCT',active:1,purchase_unit:'UN'},{id:'V',code:'V001',description:'Serviço fictício',item_type:'SERVICE',active:1,purchase_unit:'HR'}]},
 '/api/budget-natures':{natures:[]},
 '/api/cost-centers':{cost_centers:[]}
};
let writes=0, previews=0, failWrite=false, changed=false, saved=null, oldAPI=false;
let pauseAuth=false,waiters=[],permissionReads=0,revokeBeforePost=false;
const releaseAuth=()=>{pauseAuth=false;waiters.splice(0).forEach(resolve=>resolve());};
const cents=v=>Math.round(Number(String(v).replace(',','.'))*100);
bridge.request=async (path,options)=>{
 if(path.startsWith('/api/auth/')){
   if(path==='/api/auth/permissions'){
     permissionReads++;
     if(pauseAuth)await new Promise(resolve=>waiters.push(resolve));
   }
   return base(path,options);
 }
 if(options.company!==true||options.cache!=='no-store'||options.authRedirect!==false)throw Error('Contrato inválido');
 if(options.method==='GET' && paths[path])return paths[path];
 if(path==='/api/purchase-invoices/preview'&&options.method==='POST'){
   previews++;
   if(oldAPI)throw Object.assign(Error('Rota indisponível'),{status:404});
   const b=options.body,items=b.items.map(i=>({product_id:i.product_id,product_code:i.product_id==='P'?'P001':'V001',
     description:i.product_id==='P'?'Produto fictício':'Serviço fictício',quantity_milli:Math.round(Number(i.quantity.replace(',','.'))*1000),
     unit:i.unit,unit_price_cents:cents(i.unit_price),total_cents:Math.round(Number(i.quantity.replace(',','.'))*cents(i.unit_price)),
     budget_nature_id:null,cost_center_id:null}));
   const sub=items.reduce((n,i)=>n+i.total_cents,0),total=sub+cents(b.freight);
   const installments=b.installments?b.installments.map((p,i)=>({no:i+1,due_date:p.due_date,amount_cents:cents(p.amount)})):[{no:1,due_date:b.due_date,amount_cents:total}];
   if(installments.some(p=>!(p.amount_cents>0))||installments.reduce((n,p)=>n+p.amount_cents,0)!==total)throw Error('Parcelas inválidas');
   if(revokeBeforePost){
     revokeBeforePost=false;pauseAuth=true;config.permissions=['purchasing.receipt.read'];
     window.dispatchEvent(new Event('focus'));
   }
   return {preview:{...b,supplier_code:'F001',supplier_name:'Fornecedor fictício',movement_type_code:'01',movement_type_name:'Compra fictícia',
     total_cents:total,items_subtotal_cents:sub,freight_cents:cents(b.freight),items,installments,
     generate_financial:true,stock_effect:'IN',accounting_lines:[{side:'D',account_code:'1.01',amount_cents:total},{side:'C',account_code:'2.01',amount_cents:total}],
     stock:[{product_code:'P001',quantity_milli:1000}],review_token:(changed?'b':'a').repeat(64)}};
 }
 if(path==='/api/purchase-invoices'&&options.method==='POST'){
   writes++;const b=options.body;
   if(b.assistant_review!==(changed?'b':'a').repeat(64))throw Error('Token inválido');
   saved={id:'NF-FICTICIO',number:'NF-000001',supplier_id:'S',supplier_code:'F001',
     document_number:b.document_number,series:b.series,financial_payable_id:'CP-FICTICIO',
     journal_entry_id:'LC-FICTICIO',stock_effect:'IN',total_cents:1500};
   if(failWrite)throw Error('Resposta fictícia perdida');
   return {invoice:saved};
 }
 if(path==='/api/purchase-invoices'&&options.method==='GET')return {invoices:saved?[saved]:[]};
 if(path==='/api/purchase-invoices/NF-FICTICIO'&&options.method==='GET')return {invoice:saved};
 throw Error('Endpoint não permitido na fixture: '+path);
};
SAGAS_ASSISTENTE.mount(bridge);
document.querySelector('#app').classList.remove('hidden');
</script></body></html>"""
html=html.replace('<link rel="stylesheet" href="../assistente/assistente.css">','<style>'+(ROOT/'assistente/assistente.css').read_text()+'</style>')
for path in ['motor-fluxos.js','fluxos/demonstracao.js','fluxos/notas-fiscais.js','fluxos/contabilidade.js','api.js','permissoes.js','interface-fluxos.js','assistente.js']:
    marker='<script src="../assistente/'+path+'"></script>'
    assert html.count(marker)==1, path
    html=html.replace(marker,'<script>'+(ROOT/'assistente'/path).read_text(encoding='utf-8')+'</script>')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    for mode in ['success','revoked','uncertain','changed','cancel','company','old-api','revoked-before-post']:
        page=browser.new_page(viewport={'width':390,'height':844})
        errors=[];network=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def block(route):
            network.append(route.request.url)
            route.abort()
        page.route('http://**/*',block);page.route('https://**/*',block)
        page.set_content(html)
        page.locator('.sa-launcher').click()
        page.get_by_role('button',name='Gestão de Notas Fiscais e Estoque').click()
        page.get_by_role('button',name='Lançar Nota Fiscal',exact=True).click()
        def field(name,index=None):
            s='[data-invoice-field="'+name+'"]'
            if index is not None:s+='[data-item="'+str(index)+'"]'
            return page.locator(s)
        def act(name):
            page.locator('[data-sa-invoice="'+name+'"]').first.click()
        expect(field('movement_type_id')).to_be_visible()
        field('movement_type_id').select_option('MT')
        page.get_by_role('searchbox',name='Pesquisar Fornecedor',exact=True).fill('f001')
        field('supplier_id').select_option('S')
        field('branch_id').select_option('F')
        field('accounting_batch_id').select_option('B')
        field('document_number').fill('FICTICIO-123')
        field('series').fill('1')
        field('freight').fill('0,00')
        if mode=='success':
            # O campo pesquisável e o cursor não são destruídos pela renovação.
            search=page.get_by_role('searchbox',name='Pesquisar Fornecedor',exact=True)
            search.fill('F001')
            search.focus()
            page.evaluate("""() => {
              window.searchNode=document.activeElement;searchNode.setSelectionRange(2,2);
              pauseAuth=true;window.beforeReads=permissionReads;
              window.dispatchEvent(new Event('focus'));
            }""")
            page.wait_for_function('waiters.length === 1')
            expect(search).to_have_value('F001')
            expect(search).to_be_focused()
            assert page.evaluate('searchNode === document.activeElement && searchNode.selectionStart === 2')
            page.evaluate("async ()=>{releaseAuth();await new Promise(r=>setTimeout(r,0));}")
            assert page.evaluate('searchNode === document.activeElement && searchNode.selectionStart === 2')
            expect(search).to_have_value('F001')
        act('next')
        field('product_id',0).select_option('P')
        expect(field('unit',0)).to_have_value('UN')
        field('quantity',0).fill('1,5')
        field('unit_price',0).fill('6,00')
        act('addItem')
        field('product_id',1).select_option('V')
        field('quantity',1).fill('1')
        field('unit_price',1).fill('6,00')
        act('next')
        act('addItem')
        act('distribute')
        expect(field('amount',0)).to_have_value('7,50')
        expect(field('amount',1)).to_have_value('7,50')
        assert page.evaluate('writes')==0
        if mode=='old-api':page.evaluate('oldAPI=true')
        act('next')
        if mode=='old-api':
            expect(page.locator('.sa-error')).to_contain_text('Rota indisponível')
            expect(page.locator('[data-sa-invoice=confirm]')).to_have_count(0)
        else:
            expect(page.locator('[data-sa-invoice=confirm]')).to_be_visible()
            expect(page.locator('.sa-flow')).to_contain_text('Contabilidade')
            expect(page.locator('.sa-flow')).to_contain_text('Estoque')
            assert page.evaluate('writes')==0
            if mode=='revoked':
                # A confirmação aguarda o check de rotina em curso; revogação
                # não pode autorizar nem a prévia nem a gravação.
                page.evaluate("""() => {
                  pauseAuth=true;window.beforePreviews=previews;
                  window.dispatchEvent(new Event('focus'));
                }""")
                page.wait_for_function('waiters.length === 1')
                act('confirm')
                assert page.evaluate('writes===0 && previews===beforePreviews')
                page.evaluate("config.permissions=['purchasing.receipt.read'];releaseAuth()")
                expect(page.locator('[data-sa-flow=module]')).to_be_visible()
            elif mode=='revoked-before-post':
                # Revalidação adicional entre prévia e POST: bloquear o envio
                # mesmo após a confirmação explícita anterior.
                page.evaluate('revokeBeforePost=true')
                act('confirm')
                page.wait_for_function('waiters.length === 1')
                assert page.evaluate('writes===0')
                page.evaluate('releaseAuth()')
                expect(page.locator('[data-sa-flow=module]')).to_be_visible()
            elif mode=='cancel':
                act('cancel')
                expect(page.locator('[data-sa-flow=module]')).to_be_visible()
            elif mode=='company':
                page.evaluate("document.querySelector('#companySelect').value='B'; document.querySelector('#companySelect').dispatchEvent(new Event('change'))")
                expect(page.locator('.sa-launcher')).to_be_visible()
                page.locator('.sa-launcher').click()
                expect(page.locator('[data-sa-flow=module]')).to_be_visible()
                expect(page.locator('[data-invoice-field=document_number]')).to_have_count(0)
            else:
                if mode=='changed':page.evaluate('changed=true')
                if mode=='uncertain':page.evaluate('failWrite=true')
                page.locator('[data-sa-invoice=confirm]').evaluate('(b)=>{b.click();b.click()}')
                if mode=='changed':
                    expect(page.locator('.sa-error')).to_contain_text('mudaram')
                    assert page.evaluate('writes')==0
                    act('confirm')
                if mode=='uncertain':
                    expect(page.locator('[data-sa-invoice=reconcile]')).to_be_visible()
                    assert page.evaluate('writes')==1
                    act('reconcile')
                    expect(page.locator('.sa-flow')).to_contain_text('Nota localizada')
                expect(page.locator('.sa-flow')).to_contain_text('NF-000001')
                assert page.evaluate('writes')==1
        if mode in ['revoked','cancel','company','old-api','revoked-before-post']:assert page.evaluate('writes')==0
        assert not errors and not network,(mode,errors,network)
        print(mode+': OK; somente API fictícia',flush=True)
        page.close()
    browser.close()
