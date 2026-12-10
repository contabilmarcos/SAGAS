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
    if (moduleId === 'notas-estoque' && operationId === 'lancar-nota') {
      const required = globalThis.SAGAS_NOTAS_FISCAIS?.permissions;
      return access?.status === 'ready' && Array.isArray(required) && required.length > 0 &&
        Array.isArray(access.permissions) && required.every(code => access.permissions.includes(code));
    }
    if (moduleId === 'contabilidade' && globalThis.SAGAS_CONTABILIDADE?.isOperation(operationId)) {
      const required = globalThis.SAGAS_CONTABILIDADE.permissions[operationId];
      return access?.status === 'ready' && Array.isArray(access.permissions) &&
        required.every(code => access.permissions.includes(code));
    }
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
