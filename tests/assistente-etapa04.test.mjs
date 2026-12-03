import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {randomUUID,webcrypto} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import '../assistente/motor-fluxos.js';
import '../assistente/fluxos/demonstracao.js';
import '../assistente/fluxos/notas-fiscais.js';
import '../assistente/permissoes.js';

const notes=globalThis.SAGAS_NOTAS_FISCAIS;
const worker=readFileSync(new URL('../SAGAS_worker.js',import.meta.url),'utf8');
const extract=(start,end)=>{
  const a=worker.indexOf(start), b=worker.indexOf(end,a+1);
  assert.ok(a>=0 && b>a,start);return worker.slice(a,b);
};
const code=extract('function cleanText(','function clientIp(')+
  extract('function qtyToMilli(','async function purchaseEntity(')+
  extract('function validateInvoiceInstallments(','async function invoicePayables(')+
  extract('async function createPurchaseInvoice(','async function deletePurchaseInvoice(')+
  '\ncreatePurchaseInvoice';
class HttpError extends Error {constructor(status,message,code){super(message);this.status=status;this.code=code;}}
function fixture(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const name of ['purchase_invoices','purchase_invoice_items','purchase_invoice_installments',
    'product_stock_balances','product_stock_movements','financial_payables']){
    const start=worker.indexOf('CREATE TABLE IF NOT EXISTS '+name+' (');
    assert.ok(start>=0,name);
    // A definição é uma template string estática da própria API.
    const end=worker.indexOf(String.fromCharCode(96),start);
    assert.ok(end>start && end-start<5000,name);
    db.exec(worker.slice(start,end));
  }
  db.exec('CREATE TABLE test_journal(id TEXT PRIMARY KEY,total_cents INTEGER)');
  let beforeBatch=null, batches=0, audits=0, permitted=true;
  const mt={id:'MT',code:'01',name:'Movimento fictício',active:1,generate_financial:1,
    stock_effect:'IN',accounting_event_id:'E',allow_edit_accounting_event:0,require_accounting_event:1};
  const supplier={id:'S',code:'F001',name:'Fornecedor fictício',active:1};
  const products={P:{id:'P',code:'P001',description:'Produto fictício',item_type:'PRODUCT',active:1,purchase_unit:'UN'},
    V:{id:'V',code:'V001',description:'Serviço fictício',item_type:'SERVICE',active:1,unit:'HR'}};
  const env={DB:{
    prepare(sql){return {bind(...args){return {sql,args,first:async()=>db.prepare(sql).get(...args)};}};},
    async batch(stmts){
      batches++;beforeBatch?.();db.exec('BEGIN');
      try{for(const s of stmts)db.prepare(s.sql).run(...s.args);db.exec('COMMIT');}
      catch(e){db.exec('ROLLBACK');throw e;}
    }
  }};
  const create=runInNewContext(code,{
    HttpError,crypto:webcrypto,TextEncoder,uuid:randomUUID,
    required:(x,name)=>{if(x===undefined||x===null||x==='')throw new HttpError(400,name,'VALIDATION_ERROR');return x;},
    requirePermission:async(_e,u,c,p)=>{assert.equal(p,'purchasing.receipt.manage');if(!permitted||u!=='U'||c!=='A')throw new HttpError(403,'Negado','FORBIDDEN');},
    purchaseEntity:async(_e,table,id,c)=>{assert.equal(c,'A');const v=table==='purchase_suppliers'?(id==='S'?supplier:null):products[id];if(!v)throw new HttpError(404,'Não encontrado','NOT_FOUND');return v;},
    getMovementType:async(_e,c,id)=>{assert.equal(c,'A');assert.equal(id,'MT');return mt;},
    assertCompanyEntity:async(_e,table,id,c)=>{assert.equal(c,'A');return {id,status:'OPEN',active:1,code:id};},
    getMovementAccountingEvent:async()=>({active:1}),
    validateCostCenterForEntry:async()=>{},
    nextPurchaseNumber:async()=> 'NF-000001',
    nextPayableNumber:async()=> 'CP-000001',
    buildRmAccountingLines:async(_e,_c,d)=>[{side:'D',account_id:'D',amount:d.totalCents/100},{side:'C',account_id:'C',amount:d.totalCents/100}],
    buildInternalPostedEntry:async(e,_a,_c,d)=>{const id=randomUUID();return {entryId:id,stmts:[e.DB.prepare('INSERT INTO test_journal VALUES(?,?)').bind(id,Math.round(d.lines[0].amount*100))]};},
    audit:async()=>{audits++;},
    getPurchaseInvoice:async(_e,c,id)=>db.prepare('SELECT * FROM purchase_invoices WHERE company_id=? AND id=?').get(c,id)
  });
  const body={supplier_id:'S',movement_type_id:'MT',document_number:'123',series:'1',
    issue_date:'2026-12-01',entry_date:'2026-12-01',due_date:'2026-12-30',freight:'1,00',accounting_event_id:'E',
    accounting_batch_id:'B',items:[
      {product_id:'P',quantity:'1,500',unit_price:'10,00'},
      {product_id:'P',quantity:'2',unit_price:'2,00'},
      {product_id:'V',quantity:'1',unit_price:'5,00'}],
    installments:[{due_date:'2026-12-30',amount:'12,50'},{due_date:'2027-01-30',amount:'12,50'}]};
  const call=(b=body,options={},company='A')=>create(env,{}, {user:{id:'U'}},company,b,options);
  const preview=(b=body)=>call(b,{previewOnly:true});
  const count=name=>Number(db.prepare('SELECT count(*) AS n FROM '+name).get().n);
  const empty=()=>{for(const table of ['purchase_invoices','purchase_invoice_items','purchase_invoice_installments','financial_payables','product_stock_movements','test_journal'])assert.equal(count(table),0,table);};
  return {db,mt,supplier,products,body,call,preview,count,empty,setBeforeBatch:fn=>beforeBatch=fn,
    deny:()=>permitted=false,batches:()=>batches,audits:()=>audits};
}
test('operação real requer todos os códigos de leitura e gravação; exercício permanece',()=>{
  const access={status:'ready',permissions:[...notes.permissions]};
  assert.ok(SAGAS_ASSISTENTE_PERMISSOES.can(access,'notas-estoque',notes.OP));
  for(const missing of notes.permissions){
    assert.equal(SAGAS_ASSISTENTE_PERMISSOES.can({...access,permissions:notes.permissions.filter(p=>p!==missing)},'notas-estoque',notes.OP),false);
  }
  assert.ok(SAGAS_ASSISTENTE_PERMISSOES.can({status:'ready',permissions:['purchasing.receipt.read']},'notas-estoque','exercicio'));
});
test('motor admite campos opcionais e limpa dependências ao alterar o movimento',()=>{
  const e=SAGAS_MOTOR_FLUXOS.createEngine(notes.register(SAGAS_FLUXOS_DEMO.getModules()));
  e.dispatch({type:'module',id:'notas-estoque'});e.dispatch({type:'operation',id:notes.OP});
  const values={movement_type_id:'MT',supplier_id:'S',document_number:'1',issue_date:'2026-12-01',entry_date:'2026-12-01',due_date:'2026-12-30',freight:'0,00',notes:'x'.repeat(2000)};
  for(const [id,value] of Object.entries(values))e.dispatch({type:'field',id,value});
  assert.equal(e.dispatch({type:'next'}).step,1);
  e.dispatch({type:'itemField',index:0,id:'product_id',value:'P'});e.dispatch({type:'back'});
  assert.equal(e.dispatch({type:'clearFollowing'}).answers.itens[0].product_id,'');
});
test('parcelas em centavos, resto final, datas de fim de mês e limite',()=>{
  assert.deepEqual(notes.split(1000,3,'2026-01-31'),[
    {due_date:'2026-01-31',amount:'3,33'},{due_date:'2026-02-28',amount:'3,33'},{due_date:'2026-03-31',amount:'3,34'}]);
  assert.throws(()=>notes.split(1,2,'2026-01-01'));
  assert.throws(()=>notes.split(100,61,'2026-01-01'));
});
test('prévia usa regras de centavos/milésimos do Worker, não grava e é determinística',async t=>{
  const f=fixture(t);const p=await f.preview(),q=await f.preview();
  assert.equal(p.total_cents,2500);assert.equal(p.items_subtotal_cents,2400);
  assert.equal(p.stock.length,1);assert.equal(p.stock[0].quantity_milli,3500);
  assert.equal(p.accounting_lines.length,2);assert.equal(p.accounting_lines[0].amount_cents,2500);
  assert.match(p.review_token,/^[a-f0-9]{64}$/);assert.equal(p.review_token,q.review_token);
  f.empty();assert.equal(f.batches(),0);assert.equal(f.audits(),0);
});
test('criação com prévia confirma nota, três itens, duas parcelas, títulos, contabilidade e estoque',async t=>{
  const f=fixture(t);const p=await f.preview();
  const result=await f.call({...f.body,assistant_review:p.review_token});
  assert.equal(result.number,'NF-000001');assert.equal(result.total_cents,2500);
  assert.equal(f.count('purchase_invoice_items'),3);assert.equal(f.count('purchase_invoice_installments'),2);
  assert.equal(f.count('financial_payables'),2);assert.equal(f.count('test_journal'),1);
  assert.equal(f.count('product_stock_movements'),2);
  assert.equal(f.db.prepare('SELECT quantity_milli FROM product_stock_balances').get().quantity_milli,3500);
  assert.equal(f.audits(),3);
  await assert.rejects(()=>f.call({...f.body,assistant_review:p.review_token}),e=>e.code==='DUPLICATE_INVOICE');
  assert.equal(f.count('purchase_invoices'),1);
});
test('mudança de efeito invalida conferência, sem gravação',async t=>{
  const f=fixture(t);const p=await f.preview();f.mt.generate_financial=0;
  await assert.rejects(()=>f.call({...f.body,assistant_review:p.review_token}),e=>e.code==='INVOICE_REVIEW_CHANGED');
  f.empty();assert.equal(f.batches(),0);
});
test('permissão e empresa inválidas, quantidade, fornecedor e parcelas inválidas',async t=>{
  const f=fixture(t);
  await assert.rejects(()=>f.call(f.body,{previewOnly:true},'B'),e=>e.status===403);
  await assert.rejects(()=>f.preview({...f.body,items:[{product_id:'P',quantity:'0',unit_price:'1,00'}]}),e=>e.code==='VALIDATION_ERROR');
  await assert.rejects(()=>f.preview({...f.body,installments:[{due_date:'2026-12-30',amount:'1,00'}]}),e=>e.code==='INSTALLMENT_TOTAL_MISMATCH');
  f.supplier.active=0;await assert.rejects(()=>f.preview(),e=>e.code==='INACTIVE_SUPPLIER');
  f.supplier.active=1;f.deny();await assert.rejects(()=>f.preview(),e=>e.status===403);
  f.empty();
});
test('duplicidade concorrente de número/série e fornecedor aborta batch inteiro',async t=>{
  const f=fixture(t);const p=await f.preview();
  f.setBeforeBatch(()=>f.db.prepare("INSERT INTO purchase_invoices(id,company_id,number,supplier_id,movement_type_id,issue_date,entry_date,document_number,series) VALUES('OTHER','A','NF-999999','S','MT','2026-12-01','2026-12-01','123','1')").run());
  await assert.rejects(()=>f.call({...f.body,assistant_review:p.review_token}));
  assert.equal(f.count('purchase_invoices'),1);
  for(const table of ['purchase_invoice_items','financial_payables','purchase_invoice_installments','test_journal','product_stock_movements'])assert.equal(f.count(table),0);
});
test('saídas de produto repetido verificam saldo agregado e saldo concorrente',async t=>{
  const f=fixture(t);f.mt.stock_effect='OUT';
  f.db.exec("INSERT INTO product_stock_balances(id,company_id,product_id,quantity_milli) VALUES('BAL','A','P',3000)");
  await assert.rejects(()=>f.preview(),e=>e.code==='INSUFFICIENT_STOCK');
  f.db.exec('UPDATE product_stock_balances SET quantity_milli=3500');const p=await f.preview();
  f.setBeforeBatch(()=>f.db.exec('UPDATE product_stock_balances SET quantity_milli=1000'));
  await assert.rejects(()=>f.call({...f.body,assistant_review:p.review_token}));f.empty();
  assert.equal(f.db.prepare('SELECT quantity_milli FROM product_stock_balances').get().quantity_milli,1000);
});
test('rota e contrato da tela tradicional continuam utilizando a criação existente',async t=>{
  assert.ok(worker.includes('path==="/api/purchase-invoices/preview"'));
  const f=fixture(t);const saved=await f.call();
  assert.equal(saved.total_cents,2500);assert.equal(f.count('purchase_invoices'),1);
});
