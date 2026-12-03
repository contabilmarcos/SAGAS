/* Etapa 03 — catálogo de permissões reais para exercícios sem escrita.
 * Operações futuras só serão liberadas com mapeamento explícito e validação no servidor.
 */
(() => {
  'use strict';
  const rules = new Map([
    ['administracao/exercicio', 'core.user.read'],
    ['contabilidade/exercicio', 'accounting.entry.read'],
    ['notas-estoque/exercicio', 'purchasing.receipt.read'],
    ['folha/exercicio', 'payroll.read'],
    ['financeiro/exercicio', 'financial.payable.read']
  ]);
  function can(access, moduleId, operationId) {
    const code = rules.get(moduleId + '/' + operationId);
    return access?.status === 'ready' && Boolean(code) &&
      Array.isArray(access.permissions) && access.permissions.includes(code);
  }
  function visible(modules, access) {
    return modules.map(m => ({ ...m, operations: m.operations.filter(o => can(access, m.id, o.id)) }))
      .filter(m => m.operations.length > 0);
  }
  globalThis.SAGAS_ASSISTENTE_PERMISSOES = Object.freeze({ can, visible });
})();
