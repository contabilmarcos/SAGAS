import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../assistente/motor-fluxos.js';
import '../assistente/fluxos/demonstracao.js';
const registry = () => SAGAS_FLUXOS_DEMO.getModules();
const create = options => SAGAS_MOTOR_FLUXOS.createEngine(registry(), options);
const choose = e => { e.dispatch({type:'module',id:'financeiro'}); e.dispatch({type:'operation',id:'exercicio'}); };
const field = (e,id,value) => e.dispatch({type:'field',id,value});
const item = (e,index,id,value) => e.dispatch({type:'itemField',index,id,value});
const step1 = (e,scenario='sucesso') => { choose(e); field(e,'referencia','EXEMPLO'); field(e,'cenario',scenario); e.dispatch({type:'next'}); };
const step2 = e => { item(e,0,'item','a'); item(e,0,'quantidade','2'); e.dispatch({type:'next'}); };
const review = (e,scenario) => { step1(e,scenario); step2(e); };
test('catálogo dos cinco módulos e seleção inválida não avança', () => {
  const e=create(); assert.equal(e.getModules().length,5);
  assert.equal(e.dispatch({type:'module',id:'inexistente'}).stage,'modules');
  for(const m of e.getModules()) {
    assert.equal(e.dispatch({type:'module',id:m.id}).stage,'operations');
    assert.equal(e.dispatch({type:'operation',id:'inexistente'}).stage,'operations');
    assert.equal(e.dispatch({type:'operation',id:'exercicio'}).stage,'collect');
    assert.equal(e.dispatch({type:'cancel'}).stage,'modules');
  }
});
test('registro inválido é rejeitado e cópias não alteram estado', () => {
  const r=registry(); r[0].operations[0].steps[0].fields[0].id='constructor';
  assert.throws(()=>SAGAS_MOTOR_FLUXOS.createEngine(r));
  const e=create(); choose(e);
  const s=e.getState(); s.answers.contexto.referencia='alterado';
  e.getModules()[0].label='alterado';
  assert.equal(e.getState().answers.contexto.referencia,'');
  assert.notEqual(e.getModules()[0].label,'alterado');
});
test('campos obrigatórios, limites, seleção inválida e avanço', () => {
  const e=create(); choose(e);
  assert.match(e.dispatch({type:'next'}).error,/Preencha/);
  field(e,'referencia','x'.repeat(61)); field(e,'cenario','sucesso');
  assert.match(e.dispatch({type:'next'}).error,/longo/);
  field(e,'referencia','TESTE'); field(e,'cenario','outro');
  assert.match(e.dispatch({type:'next'}).error,/inválida/);
  field(e,'cenario','sucesso'); assert.equal(e.dispatch({type:'next'}).step,1);
});
test('itens múltiplos, limites, remoção e validação numérica', () => {
  const e=create(); step1(e);
  assert.equal(e.dispatch({type:'removeItem',index:0}).answers.itens.length,1);
  item(e,0,'item','a');
  for(const q of ['0','1.5','-1','10000','NaN','1e2']) {
    item(e,0,'quantidade',q); assert.match(e.dispatch({type:'next'}).error,/inteiro/);
  }
  item(e,0,'quantidade','2'); e.dispatch({type:'addItem'});
  item(e,1,'item','b'); item(e,1,'quantidade','3');
  assert.equal(e.getState().answers.itens.length,2);
  for(let i=0;i<25;i++) e.dispatch({type:'addItem'});
  assert.equal(e.getState().answers.itens.length,20);
  for(let i=0;i<18;i++) e.dispatch({type:'removeItem',index:2});
  assert.equal(e.dispatch({type:'next'}).stage,'review');
});
test('retorno e edição preservam itens e exigem nova conferência', () => {
  const e=create(); review(e);
  assert.equal(e.dispatch({type:'edit',step:0}).stage,'collect');
  field(e,'referencia','NOVO');
  assert.equal(e.dispatch({type:'confirm'}).stage,'collect');
  e.dispatch({type:'next'});
  assert.equal(e.getState().answers.itens[0].quantidade,'2');
  assert.equal(e.dispatch({type:'back'}).step,0);
  assert.equal(e.getState().answers.contexto.referencia,'NOVO');
  e.dispatch({type:'next'}); assert.equal(e.dispatch({type:'next'}).stage,'review');
});
test('cancelamento e reset apagam o rascunho em qualquer fase editável', () => {
  const e=create(); review(e); assert.deepEqual(e.dispatch({type:'cancel'}).answers,{});
  step1(e); assert.deepEqual(e.dispatch({type:'reset'}).answers,{});
  review(e,'falha'); const run=e.dispatch({type:'confirm'}).runId;
  e.dispatch({type:'resolve',runId:run,ok:false});
  assert.deepEqual(e.dispatch({type:'cancel'}).answers,{});
});
test('confirmação explícita, bloqueio, resultado e id antigo', () => {
  const e=create(); step1(e);
  assert.equal(e.dispatch({type:'confirm'}).stage,'collect');
  step2(e);
  const first=e.dispatch({type:'confirm'});
  assert.equal(first.stage,'executing');
  assert.equal(e.dispatch({type:'confirm'}).runId,first.runId);
  assert.equal(e.dispatch({type:'cancel'}).stage,'executing');
  assert.equal(e.dispatch({type:'resolve',runId:0,ok:true}).stage,'executing');
  assert.equal(e.dispatch({type:'resolve',runId:first.runId,ok:true}).stage,'result');
  assert.deepEqual(e.getState().answers,{});
  e.dispatch({type:'new'}); review(e); const second=e.dispatch({type:'confirm'}).runId;
  assert.notEqual(first.runId,second);
  assert.equal(e.dispatch({type:'resolve',runId:first.runId,ok:true}).stage,'executing');
  assert.equal(e.dispatch({type:'resolve',runId:second,ok:true}).stage,'result');
});
test('falha conserva respostas; revisão e nova confirmação', () => {
  const e=create(); review(e,'falha'); const id=e.dispatch({type:'confirm'}).runId;
  assert.equal(e.dispatch({type:'resolve',runId:id,ok:false}).stage,'error');
  assert.equal(e.getState().answers.contexto.referencia,'EXEMPLO');
  assert.equal(e.dispatch({type:'confirm'}).stage,'error');
  assert.equal(e.dispatch({type:'review'}).stage,'review');
  e.dispatch({type:'edit',step:0}); field(e,'cenario','sucesso');
  e.dispatch({type:'next'}); e.dispatch({type:'next'});
  assert.equal(e.dispatch({type:'confirm'}).stage,'executing');
});
test('rascunho expira por inatividade; instâncias isoladas', () => {
  let now=0; const e=create({clock:()=>now,ttlMs:100}), other=create();
  choose(e); now=90; field(e,'referencia','TESTE'); now=189;
  assert.equal(e.getState().stage,'collect'); assert.equal(other.getState().stage,'modules');
  now=190; assert.equal(e.getState().stage,'modules'); assert.deepEqual(e.getState().answers,{});
  assert.equal(e.dispatch({type:'next'}).stage,'modules');
});
test('reset durante execução invalida resolução tardia', () => {
  const e=create(); review(e); const runId=e.dispatch({type:'confirm'}).runId;
  e.dispatch({type:'reset'}); assert.equal(e.dispatch({type:'resolve',runId,ok:true}).stage,'modules');
});
