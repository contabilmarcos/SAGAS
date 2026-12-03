import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../assistente/api.js';
import '../assistente/permissoes.js';
import '../assistente/fluxos/demonstracao.js';
const {createSession}=globalThis.SAGAS_ASSISTENTE_API;
const policy=globalThis.SAGAS_ASSISTENTE_PERMISSOES;
function fixture(){
 let ctx={userId:'U',companyId:'A',apiScope:'mock'}, expired=0, failure=0, perms=['payroll.read'], calls=[];
 const session=createSession({readContext:()=>ctx, onExpired:()=>expired++, request:async(path,opt)=>{
  calls.push([path,opt]); if(failure)throw Object.assign(Error('mock'),{status:failure});
  return path.endsWith('/me')?{user:{id:'U'},companies:[{id:'A',legal_name:'Fictícia'}]}:{permissions:perms};
 }});
 return {session,calls,setContext:v=>ctx=v,fail:v=>failure=v,permissions:v=>perms=v,expired:()=>expired};
}
test('sessão e empresa confirmadas; somente GET sem cache',async()=>{
 const f=fixture(), r=await f.session.verify();assert.equal(r.status,'ready');assert.equal(r.companyId,'A');
 assert.deepEqual(f.calls.map(([p,o])=>[p,o.method,o.company,o.cache,o.authRedirect]),[
 ['/api/auth/me','GET',false,'no-store',false],['/api/auth/permissions','GET',true,'no-store',false]]);
});
test('permite apenas operação mapeada',async()=>{
 const f=fixture(),r=await f.session.verify();assert.equal(policy.can(r,'folha','exercicio'),true);
 assert.equal(policy.can(r,'folha','desconhecida'),false);assert.equal(policy.can(r,'financeiro','exercicio'),false);
 assert.deepEqual(policy.visible(globalThis.SAGAS_FLUXOS_DEMO.getModules(),r).map(m=>m.id),['folha']);
});
test('revogação em nova consulta',async()=>{const f=fixture();assert.equal((await f.session.verify()).permissions.length,1);f.permissions([]);assert.equal((await f.session.verify()).permissions.length,0);});
test('empresa ou usuário divergente bloqueado',async()=>{const f=fixture();f.setContext({userId:'U',companyId:'B',apiScope:'mock'});assert.equal((await f.session.verify()).status,'denied');f.setContext({userId:'V',companyId:'A',apiScope:'mock'});assert.equal((await f.session.verify()).status,'denied');});
test('401 delega encerramento; 403 e rede bloqueiam',async()=>{const f=fixture();f.fail(401);assert.equal((await f.session.verify()).status,'anonymous');assert.equal(f.expired(),1);f.fail(403);assert.equal((await f.session.verify()).status,'denied');f.fail(500);assert.equal((await f.session.verify()).status,'unavailable');});
test('logout sem contexto não consulta',async()=>{const f=fixture();f.setContext(null);assert.equal((await f.session.verify()).status,'anonymous');assert.equal(f.calls.length,0);});
test('resposta tardia não expira sessão nova',async()=>{let c={userId:'U',companyId:'A',apiScope:'mock'},reject,expired=0;const s=createSession({readContext:()=>c,request:()=>new Promise((_,r)=>reject=r),onExpired:()=>expired++});const p=s.verify();c={...c,userId:'V'};reject(Object.assign(Error(),{status:401}));assert.equal((await p).status,'stale');assert.equal(expired,0);});
test('resposta tardia de uma validação cancelada não é reutilizada',async()=>{
 let resolve; const s=createSession({readContext:()=>({userId:'U',companyId:'A',apiScope:'mock'}),request:()=>new Promise(r=>resolve=r),onExpired:()=>assert.fail('não expirou')});
 const p=s.verify();s.invalidate();resolve({user:{id:'U'},companies:[{id:'A'}]});assert.equal((await p).status,'stale');
});
test('resposta de permissões malformada falha fechada',async()=>{const f=fixture();f.permissions([null]);assert.equal((await f.session.verify()).status,'unavailable');assert.equal(policy.can({status:'unavailable'},'folha','exercicio'),false);});
