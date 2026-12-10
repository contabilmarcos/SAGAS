# Assistente Operacional SAGAS — Cronograma e critérios de aceite

**Atualizado em 10/12/2026.** Etapas sequenciais aprovadas. Não são datas prometidas; cada etapa é uma entrega revisável e deve ser concluída antes de avançar. Os status refletem fatos verificáveis no GitHub.

| Etapa | Conversa sugerida | Entrega / critério de aceite | Status |
| --- | --- | --- | --- |
| 00 | Planejamento e diretrizes gerais | Quatro documentos de referência revisados, registrados e integrados à main após aprovação. | Integrada ([PR #2](https://github.com/contabilmarcos/SAGAS/pull/2)) |
| 01 | Estrutura visual do assistente | Launcher autenticado, painel lateral, tela completa, minimizar/fechar; visual SAGAS, teclado e responsividade; sem escrita real; preservar ERP e testar carregamento. | Concluída e aceita ([PR #3](https://github.com/contabilmarcos/SAGAS/pull/3), [PR #4 e aceite final](https://github.com/contabilmarcos/SAGAS/pull/4#issuecomment-7386438331); 384 verificações aprovadas) |
| 02 | Motor de fluxos guiados | Registro de módulos/ações, passos, formulários, múltiplos itens, retorno/edição/cancelamento/conferência, estado de erro e política de rascunho; testes de transição. | Concluída, integrada, publicada e aceita ([PR #5](https://github.com/contabilmarcos/SAGAS/pull/5), [PR #6 e aceite final](https://github.com/contabilmarcos/SAGAS/pull/6#issuecomment-7387637498); 397 verificações aprovadas e cenários complementares) |
| 03 | Autenticação e permissões | Adaptador da sessão/API atual, empresa ativa, ações autorizadas, logout e expiração; testes de isolamento e permissão negada. | Concluída, integrada, publicada e aceita ([PR #7 e aceite final](https://github.com/contabilmarcos/SAGAS/pull/7#issuecomment-7388240610); 406 verificações aprovadas e cenários complementares) |
| 04 | Lançamento de notas fiscais | Fluxo completo dos campos reais do ERP, pesquisas, itens, totais, conferência, gravação pela API existente e identificação do documento; validar integrações e duplicidade. | Concluída, integrada, publicada e aceita ([PR #8](https://github.com/contabilmarcos/SAGAS/pull/8), [PR #9 e aceite final](https://github.com/contabilmarcos/SAGAS/pull/9#issuecomment-7409793723); 416 verificações aprovadas e cenários complementares) |
| 05 | Lançamentos contábeis | Criação de lote quando autorizada e lançamento por partidas, débitos/créditos, período, conta, CC, histórico e conferência; testes de integridade e permissões. | Em revisão técnica — branch `feat/assistente-etapa-05`; CI e aprovação pendentes |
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

## Instrução histórica usada para iniciar a Etapa 05

Título: **05 — Lançamentos contábeis pelo Assistente SAGAS**

> Inicie a Etapa 05 — Lançamentos contábeis do Assistente Operacional SAGAS. Acesse contabilmarcos/SAGAS na branch main e leia integralmente os quatro documentos em docs/assistente. Confirme o PR, merge, publicação do frontend e do Worker, CI e aceite final da Etapa 04; reconcilie HISTORICO.md e CRONOGRAMA.md. Implemente exclusivamente a Etapa 05 em branch separada: inventarie o formulário e as APIs de lotes e lançamentos; reutilize sessão, empresa, permissões de leitura e gravação, período/lote aberto, contas analíticas, filiais, centros de custo e históricos; permita partidas múltiplas, valores, rateios aplicáveis, conciliação de débitos/créditos, conferência de efeitos, confirmação explícita e revalidação; preserve Lote 0 e estados bloqueados; previna duplicidade e trate resposta incerta. Utilize dados fictícios em testes isolados, preservando a Etapa 04, todas as regressões anteriores, scripts inline, cache e versionamento. Atualize os documentos e abra PR para aprovação. Não faça merge nem publicação antecipada.

## Próxima conversa após aprovação, merge, publicação e aceite da Etapa 05

Título: **06 — Consultas contábeis pelo Assistente SAGAS**

> Inicie a Etapa 06 — Consultas contábeis do Assistente Operacional SAGAS. Acesse contabilmarcos/SAGAS na branch main e leia integralmente os quatro documentos de docs/assistente. Confirme o aceite final, PR, CI, merge e publicações da Etapa 05; reconcilie HISTORICO.md e CRONOGRAMA.md. Implemente exclusivamente a consulta de lançamentos, balancete e razão, reutilizando filtros, regras, empresa ativa e permissões existentes; apresente resultados e totais no chat, respeitando lote/período, Lote 0, paginação e escopo. Preserve os fluxos de notas, lotes e lançamentos contábeis, a revalidação silenciosa e todas as regressões, inclusive scripts inline, cache e versionamento. Trabalhe em branch separada, utilize dados fictícios nos testes e não grave em produção. Atualize a documentação, execute os testes e abra PR para aprovação; não faça merge ou publicação antecipada.

Não presumir conclusão de uma etapa apenas porque a conversa terminou.
