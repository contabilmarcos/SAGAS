# Assistente Operacional SAGAS — Cronograma e critérios de aceite

**Atualizado em 03/12/2026.** Etapas sequenciais aprovadas. Não são datas prometidas; cada etapa é uma entrega revisável e deve ser concluída antes de avançar. Os status refletem fatos verificáveis no GitHub.

| Etapa | Conversa sugerida | Entrega / critério de aceite | Status |
| --- | --- | --- | --- |
| 00 | Planejamento e diretrizes gerais | Quatro documentos de referência revisados, registrados e integrados à main após aprovação. | Integrada ([PR #2](https://github.com/contabilmarcos/SAGAS/pull/2)) |
| 01 | Estrutura visual do assistente | Launcher autenticado, painel lateral, tela completa, minimizar/fechar; visual SAGAS, teclado e responsividade; sem escrita real; preservar ERP e testar carregamento. | Em revisão — testes isolados aprovados; checks do PR, aprovação e verificação de integração pendentes |
| 02 | Motor de fluxos guiados | Registro de módulos/ações, passos, formulários, múltiplos itens, retorno/edição/cancelamento/conferência, estado de erro e política de rascunho; testes de transição. | Pendente |
| 03 | Autenticação e permissões | Adaptador da sessão/API atual, empresa ativa, ações autorizadas, logout e expiração; testes de isolamento e permissão negada. | Pendente |
| 04 | Lançamento de notas fiscais | Fluxo completo dos campos reais do ERP, pesquisas, itens, totais, conferência, gravação pela API existente e identificação do documento; validar integrações e duplicidade. | Pendente |
| 05 | Lançamentos contábeis | Criação de lote quando autorizada e lançamento por partidas, débitos/créditos, período, conta, CC, histórico e conferência; testes de integridade e permissões. | Pendente |
| 06 | Consultas contábeis | Consulta de lançamentos, balancete e razão com os filtros, critérios e permissões existentes; resultados dentro do chat. | Pendente |
| 07 | Operações financeiras | Consultar títulos, efetuar pagamento/baixa e consultar pagos; confirmar efeitos e bloquear duplicações conforme API. | Pendente |
| 08 | Folha de pagamento | Cadastro de funcionários, cálculo, consulta e contabilização pelos fluxos suportados; preservar revisões, regras e integrações. | Pendente |
| 09 | Demais cadastros e operações | Expandir para fornecedores, produtos/serviços, estoque, empresas, filiais, usuários e outras ações existentes, conforme priorização e permissões. | Pendente |
| 10 | Auditoria e testes gerais | Revisão de segurança, acessibilidade, regressão, desempenho, isolamento e integrações ponta a ponta; tratar defeitos e documentar operação. | Pendente |

## Fluxo para cada etapa

1. Iniciar uma conversa específica no projeto ChatGPT SAGAS.
2. Ler [DIRETRIZES.md](DIRETRIZES.md), [ARQUITETURA.md](ARQUITETURA.md), este cronograma e [HISTORICO.md](HISTORICO.md); verificar a main, PRs e estado real da etapa anterior.
3. Inspecionar dependências e planejar escopo e testes da etapa atual. Se houver divergência, registrar antes de modificar.
4. Criar branch dedicada (por exemplo feat/assistente-etapa-01), implementar em pequenos commits e atualizar documentos.
5. Executar testes pertinentes, revisar diff e abrir PR para aprovação.
6. Após autorização, integrar à main, verificar checks/publicação aplicáveis e registrar resultado efetivo. Se a etapa não estiver concluída, não avançar.
7. Entregar resumo, links e instrução pronta para a próxima conversa.

## Critérios de conclusão comuns

- Escopo e critérios específicos atendidos; sem regressão conhecida nas funcionalidades existentes.
- Alterações em arquivos independentes sempre que viável, sem duplicar lógica de negócio.
- Testes e limitações registrados; erros críticos corrigidos ou etapa bloqueada.
- PR revisado e aprovado, merge e publicação (quando aplicáveis) confirmados; sem gravações de teste no D1 de produção.
- Histórico e cronograma coerentes com o estado do GitHub.

## Próxima conversa após aprovação, merge e verificação da Etapa 01

Título: **02 — Motor de fluxos guiados do Assistente SAGAS**

Mensagem:

> Inicie a Etapa 02 — Motor de fluxos guiados do Assistente Operacional SAGAS. Acesse contabilmarcos/SAGAS na branch main e leia integralmente os quatro documentos em docs/assistente. Confirme a aprovação, integração e verificações da Etapa 01 no GitHub e registre sua conclusão. Siga as diretrizes, arquitetura e cronograma aprovados. Implemente exclusivamente a Etapa 02 em uma branch separada, mantendo a estrutura visual, layout e funcionalidades existentes. Use arquivos independentes, testes de transição e dados fictícios, sem gravação operacional real. Atualize a documentação e abra um Pull Request para minha aprovação. Não realize merge ou publicação sem autorização. Ao final, informe como iniciar a Etapa 03 em nova conversa.

Para as próximas conversas, substituir o número e título da etapa conforme esta tabela. Não presumir que uma etapa foi concluída apenas porque a conversa anterior terminou.
