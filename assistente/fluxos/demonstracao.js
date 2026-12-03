/* Catálogo fictício — nenhuma operação de negócio é disponibilizada nesta etapa. */
(() => {
  'use strict';
  const modules = [
    ['administracao', 'Administração'],
    ['contabilidade', 'Gestão Contábil'],
    ['notas-estoque', 'Gestão de Notas Fiscais e Estoque'],
    ['folha', 'Gestão da Folha de Pagamento'],
    ['financeiro', 'Gestão Financeira']
  ].map(([id, label]) => ({
    id, label, operations: [{
      id: 'exercicio', label: 'Exercício fictício',
      steps: [
        { id: 'contexto', label: 'Dados de exemplo', type: 'fields', fields: [
          { id: 'referencia', label: 'Referência fictícia', type: 'text', maxLength: 60 },
          { id: 'cenario', label: 'Resultado a simular', type: 'select', options: [
            { id: 'sucesso', label: 'Sucesso fictício' }, { id: 'falha', label: 'Falha fictícia' }
          ] }
        ] },
        { id: 'itens', label: 'Itens de exemplo', type: 'items', maxItems: 20, fields: [
          { id: 'item', label: 'Item fictício', type: 'select', options: [
            { id: 'a', label: 'Exemplo A' }, { id: 'b', label: 'Exemplo B' }
          ] },
          { id: 'quantidade', label: 'Quantidade fictícia', type: 'integer', min: 1, max: 9999 }
        ] }
      ]
    }]
  }));
  globalThis.SAGAS_FLUXOS_DEMO = Object.freeze({ getModules: () => JSON.parse(JSON.stringify(modules)) });
})();
