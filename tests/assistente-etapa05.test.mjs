import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {randomUUID,webcrypto} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import '../assistente/motor-fluxos.js';
import '../assistente/fluxos/demonstracao.js';
import '../assistente/fluxos/notas-fiscais.js';
import '../assistente/fluxos/contabilidade.js';
import '../assistente/permissoes.js';

const flow=globalThis.SAGAS_CONTABILIDADE,policy=globalThis.SAGAS_ASSISTENTE_PERMISSOES;
const worker=readFileSync(new URL('../SAGAS_worker.js',import.meta.url),'utf8');
const schema=readFileSync(new URL('../SAGAS_schema.sql',import.meta.url),'utf8');
function extract(a,b){const i=worker.indexOf(a),j=worker.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return worker.slice(i,j);}
const code=extract('function cleanText(','function clientIp(')+
  extract('async function assertCompanyEntity(','async function listSimple(')+
  extract('function assertDateOpenInPeriod(','async function createPeriod(')+
  extract('function nextIsoDate(','async function batchEntrySummary(')+
  extract('async function validateCostCenterForEntry(','async function createCostCenter(')+
  extract('const assistantAccountingPermissions','async function updateBatch(')+
  extract('async function validateEntry(','async function ensureViewFilterSchema(')+
  '\n({createBatch,createEntry})';
class HttpError extends Error{constructor(status,message,code){super(message);this.status=status;this.code=code;}}
function fixture(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('PRAGMA foreign_keys=OFF');
  for(const table of ['accounting_periods','journal_batches','journal_entries','journal_lines','allocation_lines']){
    const start=schema.indexOf('CREATE TABLE IF NOT EXISTS '+table+' (');
    assert.ok(start>=0,table);
    db.exec(schema.slice(start,schema.indexOf(';',start)+1));
  }
  db.exec("ALTER TABLE accounting_periods ADD COLUMN closed_until TEXT;"+
    "ALTER TABLE journal_batches ADD COLUMN cover_mode TEXT DEFAULT 'AUTO';"+
    "ALTER TABLE journal_batches ADD COLUMN cover_amount_cents INTEGER;"+
    "ALTER TABLE journal_entries ADD COLUMN official_status TEXT DEFAULT 'PENDING';"+
    "CREATE TABLE accounts(id TEXT PRIMARY KEY,company_id TEXT,code TEXT,name TEXT,active INTEGER,analytic INTEGER);"+
    "CREATE TABLE branches(id TEXT PRIMARY KEY,company_id TEXT,code TEXT,name TEXT,active INTEGER);"+
    "CREATE TABLE cost_centers(id TEXT PRIMARY KEY,company_id TEXT,code TEXT,name TEXT,active INTEGER);"+
    "CREATE TABLE history_templates(id TEXT PRIMARY KEY,company_id TEXT,code TEXT,description TEXT,active INTEGER,complement_required INTEGER);"+
    "INSERT INTO accounting_periods(id,company_id,code,start_date,end_date,status) VALUES('P','A','2026','2026-01-01','2026-12-31','OPEN');"+
    "INSERT INTO journal_batches(id,company_id,period_id,code,description,start_date,end_date,status,created_by) VALUES('B','A','P','1','Lote fictício','2026-01-01','2026-12-31','OPEN','U');"+
    "INSERT INTO accounts VALUES('D','A','1','Conta fictícia D',1,1),('C','A','2','Conta fictícia C',1,1),('X','B','3','Outra empresa',1,1),('S','A','4','Sintética',1,0);"+
    "INSERT INTO branches VALUES('F','A','01','Filial fictícia',1),('FX','B','01','Outra empresa',1);"+
    "INSERT INTO cost_centers VALUES('CC1','A','01.01.001','CC fictício 1',1),('CC2','A','01.01.002','CC fictício 2',1),('CCS','A','01','Sintético',1);"+
    "INSERT INTO history_templates VALUES('H','A','01','Histórico fictício',1,1)");
  let beforeBatch=null,beforeRun=null,audits=0,denied=null;
  const env={DB:{prepare(sql){return{bind(...args){return{sql,args,first:async()=>db.prepare(sql).get(...args),run:async()=>{
    const f=beforeRun;beforeRun=null;f?.();return db.prepare(sql).run(...args);
  }};}};},async batch(stmts){
    const f=beforeBatch;beforeBatch=null;f?.();
    db.exec('BEGIN');
    try{for(const s of stmts)db.prepare(s.sql).run(...s.args);db.exec('COMMIT');}
    catch(e){db.exec('ROLLBACK');throw e;}
  }}};
  const api=runInNewContext(code,{
    HttpError,crypto:webcrypto,TextEncoder,uuid:randomUUID,
    required:(x,k)=>{if(x===null||x===undefined||x==='')throw new HttpError(400,k,'VALIDATION_ERROR');return x;},
    ensureBatchIntegrationSchema:async()=>{},ensureAccountingPeriodSchema:async()=>{},
    requirePermission:async(_e,u,c,p)=>{if(u!=='U'||c!=='A'||p===denied)throw new HttpError(403,'Negado','FORBIDDEN');},
    parseCostCenterCodeMask:x=>({analytic:/^\d{2}\.\d{2}\.\d{3}$/.test(x)}),
    audit:async()=>{audits++;}
  });
  const entry={assistant_request_id:randomUUID(),batch_id:'B',branch_id:'F',entry_date:'2026-12-10',document_number:'FICTICIO',description:'Exemplo',
    lines:[{side:'D',account_id:'D',amount:'10,00',history_template_id:'H',history_complement:'Exemplo',
      allocations:[{cost_center_id:'CC1',amount:'6,00'},{cost_center_id:'CC2',amount:'4,00'}]},
    {side:'C',account_id:'C',amount:'4,00'},{side:'C',account_id:'C',amount:'6,00'}]};
  const batch={assistant_request_id:randomUUID(),period_id:'P',description:'Lote fictício novo',cover_mode:'AUTO'};
  const call=(kind,b,opts={},company='A',user='U')=>api[kind](env,{}, {user:{id:user}},company,b,opts);
  const preview=(kind,b)=>call(kind,b,{previewOnly:true});
  const confirm=(kind,b,p)=>call(kind,{...b,assistant_review:p.review_token});
  const count=table=>db.prepare('SELECT COUNT(*) n FROM '+table).get().n;
  return {db,entry,batch,call,preview,confirm,count,audits:()=>audits,
    deny:p=>denied=p,beforeBatch:f=>beforeBatch=f,beforeRun:f=>beforeRun=f};
}
test('catálogo contábil mantém exercícios e notas e separa permissões por operação',()=>{
  const modules=flow.register(SAGAS_NOTAS_FISCAIS.register(SAGAS_FLUXOS_DEMO.getModules()));
  const engine=SAGAS_MOTOR_FLUXOS.createEngine(modules);
  assert.equal(engine.getModules().find(m=>m.id==='contabilidade').operations.length,3);
  for(const op of [flow.BATCH,flow.ENTRY]){
    const permissions=flow.permissions[op];
    assert.equal(policy.can({status:'ready',permissions},'contabilidade',op),true);
    for(const p of permissions)assert.equal(policy.can({status:'ready',permissions:permissions.filter(x=>x!==p)},'contabilidade',op),false);
  }
  assert.equal(policy.can({status:'ready',permissions:flow.permissions[flow.BATCH]},'contabilidade',flow.ENTRY),false);
  assert.equal(policy.can({status:'ready',permissions:['accounting.entry.read']},'contabilidade','exercicio'),true);
});
test('totais em centavos sem arredondamento silencioso',()=>{
  assert.equal(flow.cents('1.234,56'),123456);
  for(const n of ['-1','0','1,001','1.23','NaN','1e3',''])assert.equal(flow.cents(n),null);
  assert.deepEqual(flow.totals([{side:'D',amount:'0,10'},{side:'D',amount:'0,20'},{side:'C',amount:'0,30'}]),{debit:30,credit:30});
});
test('período parcialmente fechado e exclusão de lote bloqueado e oficial',()=>{
  const p={id:'P',status:'CLOSED',start_date:'2026-01-01',end_date:'2026-12-31',closed_until:'2026-06-30'};
  const b={id:'B',period_id:'P',code:'1',status:'OPEN',start_date:'2026-01-01',end_date:'2026-12-31'};
  assert.ok(flow.availableBatch(b,p));assert.ok(!flow.availableBatch({...b,code:'0'},p));assert.ok(!flow.availableBatch({...b,status:'LOCKED'},p));
  assert.ok(!flow.availableBatch({...b,end_date:'2026-06-30'},p));assert.ok(!flow.availablePeriod({...p,closed_until:p.end_date}));
});
test('prévia de lançamento usa serviço original sem escrita, hash estável e efeitos completos',async t=>{
  const f=fixture(t),p=await f.preview('createEntry',f.entry),q=await f.preview('createEntry',f.entry);
  assert.equal(p.review_token,q.review_token);assert.equal(p.total_debit_cents,1000);assert.equal(p.total_credit_cents,1000);
  assert.equal(p.official_status,'PENDING');assert.equal(p.lines[0].allocations[0].percentage_basis_points,6000);
  assert.equal(p.lines[0].history.name,'Histórico fictício');assert.equal(p.lines[0].branch.id,'F');
  assert.equal(f.count('journal_entries'),0);assert.equal(f.count('journal_lines'),0);assert.equal(f.count('allocation_lines'),0);assert.equal(f.audits(),0);
});
test('grava partidas e rateios na mesma transação, sem integração e sem duplicar UUID',async t=>{
  const f=fixture(t),p=await f.preview('createEntry',f.entry),r=await f.confirm('createEntry',f.entry,p);
  assert.equal(r.id,f.entry.assistant_request_id);assert.equal(r.status,'POSTED');assert.equal(r.official_status,'PENDING');
  assert.equal(f.count('journal_entries'),1);assert.equal(f.count('journal_lines'),3);assert.equal(f.count('allocation_lines'),2);
  assert.equal(f.db.prepare('SELECT total_debit_cents FROM journal_entries').get().total_debit_cents,1000);
  await assert.rejects(f.confirm('createEntry',f.entry,p));assert.equal(f.count('journal_entries'),1);assert.equal(f.count('journal_lines'),3);assert.equal(f.audits(),1);
});
test('alteração de efeito após prévia exige nova conferência',async t=>{
  const f=fixture(t),p=await f.preview('createEntry',f.entry);
  f.db.exec("UPDATE accounts SET name='Outra descrição' WHERE id='D'");
  await assert.rejects(f.confirm('createEntry',f.entry,p),{code:'ACCOUNTING_REVIEW_CHANGED'});assert.equal(f.count('journal_entries'),0);
});
test('confirmação ausente ou permissão revogada não grava',async t=>{
  const f=fixture(t),p=await f.preview('createEntry',f.entry);
  await assert.rejects(f.call('createEntry',f.entry),{code:'ACCOUNTING_REVIEW_REQUIRED'});
  f.deny('accounting.account.read');
  await assert.rejects(f.confirm('createEntry',f.entry,p),{code:'FORBIDDEN'});assert.equal(f.count('journal_entries'),0);
});
test('sessão/empresa incorreta e entidades de outra empresa recusadas',async t=>{
  const f=fixture(t);
  await assert.rejects(f.call('createEntry',f.entry,{previewOnly:true},'B'),{code:'FORBIDDEN'});
  await assert.rejects(f.call('createEntry',f.entry,{previewOnly:true},'A','V'),{code:'FORBIDDEN'});
  const b=structuredClone(f.entry);b.lines[0].branch_id='FX';
  await assert.rejects(f.preview('createEntry',b),{code:'VALIDATION_ERROR'});
});
test('partidas inválidas: desequilíbrio, conta sintética, histórico obrigatório, rateio',async t=>{
  const f=fixture(t);
  for(const [change,expected] of [
    [b=>b.lines[1].amount='5,00','UNBALANCED_ENTRY'],
    [b=>b.lines[0].account_id='S','INVALID_ACCOUNT'],
    [b=>b.lines[0].history_complement='','VALIDATION_ERROR'],
    [b=>b.lines[0].allocations[0].amount='5,00','INVALID_ALLOCATION'],
    [b=>b.lines[0].cost_center_id='CCS','INVALID_COST_CENTER']
  ]){const b=structuredClone(f.entry);change(b);await assert.rejects(f.preview('createEntry',b),{code:expected});}
  assert.equal(f.count('journal_entries'),0);
});
test('lote bloqueado, Lote 0 e período fechado não aceitam lançamento',async t=>{
  const f=fixture(t);
  f.db.exec("UPDATE journal_batches SET status='LOCKED' WHERE id='B'");
  await assert.rejects(f.preview('createEntry',f.entry),{code:'BATCH_CLOSED'});
  f.db.exec("UPDATE journal_batches SET status='OPEN',code='0' WHERE id='B'");
  await assert.rejects(f.preview('createEntry',f.entry),{code:'INVALID_BATCH_CODE'});
  f.db.exec("UPDATE journal_batches SET code='1'; UPDATE accounting_periods SET status='CLOSED',closed_until='2026-12-10'");
  await assert.rejects(f.preview('createEntry',f.entry),{code:'DATE_CLOSED'});
});
test('fechamento concorrente aborta INSERT e todas as partidas',async t=>{
  const f=fixture(t),p=await f.preview('createEntry',f.entry);
  f.beforeBatch(()=>f.db.exec("UPDATE journal_batches SET status='LOCKED' WHERE id='B'"));
  await assert.rejects(f.confirm('createEntry',f.entry,p));assert.equal(f.count('journal_entries'),0);assert.equal(f.count('journal_lines'),0);assert.equal(f.count('allocation_lines'),0);
});
test('capa automática respeita fechamento parcial; confirmação cria lote de trabalho único',async t=>{
  const f=fixture(t);f.db.exec("UPDATE accounting_periods SET status='CLOSED',closed_until='2026-06-30'");
  const p=await f.preview('createBatch',f.batch);
  assert.equal(p.start_date,'2026-07-01');assert.equal(p.code,'2');assert.equal(f.count('journal_batches'),1);assert.equal(f.audits(),0);
  const b=await f.confirm('createBatch',f.batch,p);assert.equal(b.id,f.batch.assistant_request_id);assert.equal(b.code,'2');assert.equal(b.status,'OPEN');
  await assert.rejects(f.confirm('createBatch',f.batch,p));assert.equal(f.count('journal_batches'),2);assert.equal(f.audits(),1);
});
test('capa manual, datas e valor validados pelo serviço existente',async t=>{
  const f=fixture(t),b={...f.batch,cover_mode:'MANUAL',start_date:'2026-12-01',end_date:'2026-12-31',cover_amount:'25,50'};
  const p=await f.preview('createBatch',b);assert.equal(p.cover_amount_cents,2550);assert.equal(p.start_date,b.start_date);
  await assert.rejects(f.preview('createBatch',{...b,cover_amount:'0'}),{code:'VALIDATION_ERROR'});
  await assert.rejects(f.preview('createBatch',{...b,start_date:'2025-01-01'}),{code:'VALIDATION_ERROR'});
  await assert.rejects(f.preview('createBatch',{...b,code:'0'}),{code:'INVALID_BATCH_CODE'});
});
test('lote não grava após fechamento concorrente',async t=>{
  const f=fixture(t),p=await f.preview('createBatch',f.batch);
  f.beforeRun(()=>f.db.exec("UPDATE accounting_periods SET status='LOCKED' WHERE id='P'"));
  await assert.rejects(f.confirm('createBatch',f.batch,p));assert.equal(f.count('journal_batches'),1);
});
test('contratos convencionais sem campos do assistente continuam gravando',async t=>{
  const f=fixture(t),{assistant_request_id:_1,...entry}=f.entry,{assistant_request_id:_2,...batch}=f.batch;
  const e=await f.call('createEntry',entry),b=await f.call('createBatch',batch);
  assert.ok(e.id&&b.id);assert.equal(e.status,'POSTED');assert.equal(f.count('journal_entries'),1);assert.equal(f.count('journal_batches'),2);
});
