# Assistente Operacional SAGAS — Arquitetura

**Desenho de referência da Etapa 00 | 03/12/2026.** A implementação incremental começa na Etapa 01; o estado de aprovação e integração consta no histórico e cronograma.

## 1. Base existente

O SAGAS possui frontend web em index.html e módulos JavaScript auxiliares, API Cloudflare Workers em SAGAS_worker.js e módulos de negócio, D1/SQLite com binding DB, GitHub Actions para testes e publicação. A interface possui cinco áreas: Administração, Gestão Contábil, Gestão de Notas Fiscais e Estoque, Gestão da Folha de Pagamento e Gestão Financeira.

A nova interface será um componente independente do frontend. A API existente continuará sendo a autoridade para autenticação, permissões, dados e execução. O backend só deve mudar quando uma lacuna real da operação exigir.

## 2. Organização proposta

    SAGAS/
      index.html                    # integração mínima do assistente
      SAGAS_worker.js               # API existente, preservada
      SAGAS_schema.sql              # núcleo do banco existente
      assistente/
        assistente.js               # montagem, componentes, ciclo de vida e navegação
        assistente.css              # estilos isolados, responsividade e acessibilidade
        motor-fluxos.js             # estado e transições determinísticas
        api.js                      # adaptador para API/sessão existente
        permissoes.js               # disponibilização de operações autorizadas
        fluxos/
          notas-fiscais.js
          contabilidade.js
          financeiro.js
          estoque.js
          folha-pagamento.js
          administracao.js
      docs/assistente/
        DIRETRIZES.md
        ARQUITETURA.md
        CRONOGRAMA.md
        HISTORICO.md
      tests/                        # adicionar testes do assistente aqui

Esta árvore é uma proposta incremental, não um compromisso de criar todos os arquivos vazios na Etapa 01. Nomes, formato de módulos e subdivisões poderão ser refinados com justificativa documentada. Preferir tecnologias já usadas pelo projeto; não introduzir framework, build ou dependência sem necessidade demonstrada. Carregar fluxos sob demanda quando compatível com a publicação atual.

Na entrega da Etapa 01, existiam apenas `assistente.js` e `assistente.css` no diretório do assistente. O `index.html` carrega ambos e chama `window.SAGAS_ASSISTENTE.mount({isAuthenticated: ...})`, passando somente uma função booleana baseada na sessão existente, sem transferir credenciais. O painel lateral usa `dialog.show()` (não modal), e a tela completa usa `dialog.showModal()`; ambos preservam o workspace. A etapa não realiza chamadas de API, gravação ou persistência. Os arquivos restantes serão criados nas etapas previstas. Os testes de interface isolada ficam em `tests/assistente-etapa01.*`, com um workflow exclusivo de PR, sem publicação.

### Incremento da Etapa 02

O motor `motor-fluxos.js` recebe um catálogo declarativo de módulos/operações/etapas e fornece `getModules()`, `getState()` e `dispatch(action)`. Os snapshots são cópias; os estados são modules, operations, collect, review, executing, error e result. Os campos de demonstração são texto limitado, seleção fixa e inteiro limitado; etapas podem conter formulários ou listas repetíveis. Não há cálculos de negócio. Dependências reais entre campos e respectivos contratos serão especificados nos fluxos reais, sem inventar regras.

`fluxos/demonstracao.js` contém exclusivamente exercícios fictícios para as cinco áreas. `interface-fluxos.js` adapta o motor à bolha do shell e simula resultado local sem I/O. Os scripts são carregados antes do shell, no final do body principal. O shell conserva os modos visuais e chama reset em mudança de empresa ou perda de sessão detectada. A confirmação é exclusivamente de simulação; não há executor operacional.

Rascunho em memória, validade de 15 minutos por inatividade, checada ao interagir ou reabrir; retomável ao minimizar/fechar, não ao recarregar. Cancelamento, sucesso, troca de empresa e perda de sessão detectada descartam o conteúdo. Nenhum localStorage/sessionStorage, token ou dado cadastral novo. A identificação explícita de usuário/empresa e permissões, revalidação e adaptador API ficam para Etapa 03; o booleano do shell não é controle de autorização. Ações reais permanecem indisponíveis.

### Versionamento dos recursos estáticos

O HTML publicado referencia CSS/JS do Assistente com uma versão comum `?v=...`, calculada deterministicamente a partir dos caminhos e conteúdos de todos os arquivos JS/CSS do diretório `assistente/`. A mudança de qualquer arquivo renova as URLs do conjunto, evitando mistura com versões previamente armazenadas no cache HTTP normal. Não se desabilita cache, não se usa timestamp por visita e não se altera a configuração do GitHub Pages/Cloudflare. O navegador precisa carregar o HTML novo; HTML antigo em cache ainda requer atualização/revalidação. O método não altera os módulos tradicionais.

Após modificar arquivos do Assistente, executar `node scripts/versionar-assistente.mjs --write` e incluir o index no commit. O CI executa `--check`, valida unicidade, posição e sintaxe integral dos scripts, além do teste de cache aquecido. Incluir novas referências estáticas no mesmo mecanismo; para importações dinâmicas, definir estratégia equivalente antes de uso. O script não é carregado no navegador.

### Incremento da Etapa 03

A ponte explícita no final do index passa somente `readContext()` (IDs de usuário e empresa e escopo da API), `request(path, options)` (delegação a api()) e `onExpired()` (delegação a loseSession()). Nenhum token adicional, autenticação paralela ou persistência. `api.js` valida /api/auth/me e /api/auth/permissions, em sequência e sem cache, com limite de 10 segundos. Só aceita o resultado do contexto/geração atual. O backend continua autoridade; o adaptador não concede autorização de gravação.

`permissoes.js` mapeia somente o exercício fictício de cada módulo a um código de leitura real: Administração/core.user.read, Contabilidade/accounting.entry.read, Notas e Estoque/purchasing.receipt.read, Folha/payroll.read, Financeiro/financial.payable.read. Módulos sem exercício autorizado ficam ocultos; operações desconhecidas são negadas. Etapa 04 e seguintes devem inventariar todos os códigos exigidos para cada operação real, sem reaproveitar permissões de leitura para gravar.

Rascunhos continuam exclusivamente em memória. O contexto inclui usuário, empresa e escopo da API. Mudança de contexto, logout, 401, revogação da permissão ativa, falha de acesso e recarga descartam rascunhos. Abertura, reabertura, início e confirmação da operação, foco/retorno e intervalo de 30 segundos enquanto aberto revalidam acesso. Na entrega da Etapa 03, durante a consulta os dados ficavam ocultos; ver o ajuste de renovação da Etapa 04 abaixo. Nenhuma escrita nesta etapa; os cenários usam APIs simuladas. As sete referências estáticas compartilham a versão calculada pelo script existente.

### Incremento da Etapa 04 — inventário e contrato da nota fiscal

O fluxo é o lançamento direto de nota do fornecedor (`purchaseInvoiceForm()`), não o recebimento de ordem de compra. Reutiliza os seguintes endpoints e permissões efetivas da empresa (todos os códigos abaixo são exigidos para exibir/iniciar a operação real):

| API existente | Permissão | Uso |
| --- | --- | --- |
| GET /api/purchase-suppliers | purchasing.supplier.read | fornecedor ativo |
| GET /api/movement-types | purchasing.movement_type.read | tipo ativo, geração financeira, estoque, evento padrão/editável, natureza do produto e CC padrão |
| GET /api/branches | core.branch.read | filial ativa, opcional |
| GET /api/purchase-products | purchasing.product.read | produto/serviço ativo, unidade de compra e natureza |
| GET /api/budget-natures | purchasing.nature.read | natureza ativa e analítica |
| GET /api/cost-centers | accounting.cost_center.read | CC ativo e analítico (01.01.001) |
| GET /api/movement-accounting-events | purchasing.accounting_event.read | evento ativo, default e exigência do tipo |
| GET /api/journal-batches | accounting.batch.read | lote aberto se houver evento |
| GET /api/purchase-invoices e /:id | purchasing.receipt.read | consultar resultado, reconciliar identificação |
| POST /api/purchase-invoices | purchasing.receipt.manage | criar a nota e seus efeitos |
| POST /api/purchase-invoices/preview (incremento) | purchasing.receipt.manage | validar e conferir pelo mesmo serviço, sem gravação operacional |

O payload da criação preserva `supplier_id, movement_type_id, branch_id, issue_date, entry_date, due_date, document_number, series, freight, accounting_event_id, accounting_batch_id, notes, items, installments`. Cada item tem `product_id, quantity, unit, unit_price, budget_nature_id, cost_center_id`; parcela: `due_date, amount`. Quantidades com até três decimais, valores em reais (texto pt-BR) convertidos em milésimos/centavos pelo Worker, arredondamento do total por item, frete não negativo, total positivo. Até 60 parcelas positivas com soma exatamente igual ao total; distribuição igualitária em centavos, resto na última e vencimentos mensais limitados ao último dia do mês, como no formulário tradicional. Emissão/entrada e primeiro vencimento têm os padrões existentes; parcela 1 determina o vencimento final. Observações, filial, série, unidade e classificações opcionais de acordo com configuração. O número é obrigatório no Assistente e na tela convencional. O serviço anterior permite número ausente por compatibilidade.

**Não existem nesse formulário/contrato campos próprios de tributos, descontos ou condição de pagamento cadastrada.** Não inferir ou criar tributos/descontos; valores e parcelas seguem o contrato atual. Não alterar contabilização de baixas financeiras ou outros movimentos.

O Worker aplica `createPurchaseInvoice()`, `validateInvoiceInstallments()`, `buildRmAccountingLines()`, `buildInternalPostedEntry()` e `validateEntry()` existentes: fornecedor/produtos ativos e empresa, evento conforme configuração, lote aberto, data dentro de lote/período e período aberto, contas ativas/analíticas, CC analítico, histórico e partidas conciliadas; uma conta a pagar por parcela quando habilitada; movimentação apenas de PRODUCT quando IN/OUT. A prévia usa o mesmo código, sem executar o batch operacional nem gravar auditorias de criação. Retorna itens normalizados, subtotal/frete/total em centavos, parcelas, partidas contábeis e estoque agregado, além de digest SHA-256 de usuário, empresa e efeitos. O digest é comparador de conferência, não autorização; POST real com `assistant_review` exige digest válido e correspondente à revalidação no servidor. A tela tradicional permanece compatível sem esse campo.

A gravação continua em `env.DB.batch`; identidade de negócio (empresa, fornecedor, número e série) é verificada no serviço e no INSERT atômico, além de unicidade da numeração. A movimentação consolida saldo por produto e impede saldo insuficiente no próprio batch sem novas tabelas/colunas. Prévia não reserva saldo, configurações nem número. Erros após o envio são tratados como resultado possivelmente incerto; não há retry automático nem garantia de idempotência por chave de requisição persistente. Consulta de nota pelo identificador de negócio pode localizar registro, não atribuir inequivocamente sua autoria à tentativa. O resultado real informa número/ID e vínculos. Em troca de contexto, perde-se o rascunho, não se transportam respostas a outra empresa; eventual gravação já enviada deve ser consultada no módulo tradicional antes de repetir.

`fluxos/notas-fiscais.js` registra a operação no motor existente, com pesquisa por código/nome e seleção pelos IDs reais, campos opcionais e limpeza de passos dependentes em mudança do tipo de movimento. Rascunho só em memória e política de 15 minutos preservada. A confirmação refaz sessão/permissões e prévia; se o digest divergir, exige nova confirmação. O shell delega requisições com contexto e epoch, prazo de 30 s e descarte de respostas tardias de outro contexto. O callback restrito ao index invalida os caches de notas/lotes/contas a pagar após sucesso. O Worker não precisa de migração adicional para esta etapa; os mecanismos existentes de inicialização de schema continuam. O deploy do Worker e do frontend deve ser conferido após autorização; com backend anterior a prévia não está disponível e a ação não grava.

### Correção de revalidação visual durante a homologação da Etapa 04

A abertura/reabertura sem autorização continua bloqueada até validar sessão e empresa. Após acesso validado, no mesmo contexto, foco, retorno da aba e intervalo de 30 segundos fazem consulta silenciosa: controles não são recriados se as permissões, empresa e estado permanecem iguais. Durante check pendente, edição local do rascunho já autorizado é preservada; início/confirmação aguardam revalidação e toda nova requisição de domínio de notas exige operação ainda autorizada, aguarda o check em curso e confere contexto/visibilidade antes do envio. Nenhuma operação é iniciada pela renovação automática. Aba oculta invalida o check antigo e suspende novas interações/consultas de domínio; o retorno faz nova consulta, sem reconstrução desnecessária. Revogação, falha, mudança de contexto, logout e expiração mantêm o descarte e bloqueio; o servidor continua autoridade. Não muda TTL, timeouts, persistência ou contrato de gravação. Testes com API fictícia e renovação lenta cobrem edição/pesquisa/foco, coalescência, retorno e revogação antes da confirmação e entre prévia e gravação.

### Etapa 05 — inventário de lançamentos contábeis

- Formulários convencionais: `batchForm()` (capa automática ou manual, descrição, período, intervalo e valor de capa; número automático), `entryForm()` (criar, copiar ou editar; lote, filial, data, documento, descrição, partidas, D/C, conta, valor, CC, histórico, complemento, rateios conservados em `_allocations`). `contextualEntryForm()` reutiliza `entryForm()` no lote selecionado. A Etapa 05 cobre somente criação; consulta/relatórios pertencem à 06. Edição, duplicação, anulação, exclusão, postagem de rascunhos e integração/desintegração ao Lote 0 permanecem na interface tradicional.
- GET /api/accounting-periods: `accounting.period.read`; GET /api/journal-batches e /:id: `accounting.batch.read`; POST /api/journal-batches: `accounting.batch.manage`. GET /api/accounts: `accounting.account.read`; GET /api/branches: `core.branch.read`; GET /api/cost-centers: `accounting.cost_center.read`; GET /api/history-templates: `accounting.history.read`; GET /api/journal-entries e /:id: `accounting.entry.read`; POST /api/journal-entries: `accounting.entry.create`. As permissões de leitura e gravação são exigidas por operação no Assistente, inclusive pelo servidor em modo de conferência.
- `createBatch()` e `validateEntry()/createEntry()` são os serviços originais, com prévias POST /preview sem INSERT operacional nem auditoria de criação. O hash SHA-256 compara usuário, empresa, UUID da tentativa e dados/efeitos normalizados, sem reservar código, período ou lote. Um POST do Assistente precisa corresponder ao hash revalidado; a tela tradicional permanece compatível.
- Criação de lote: período aberto ou parcialmente fechado, respeitando intervalo disponível; capa AUTO usa datas do serviço, MANUAL exige datas e valor positivo. Código 0 reservado e código de trabalho único por empresa. Criação de lançamento: data dentro de período/lote aberto, conta ativa analítica, CC válido, histórico e complemento obrigatório conforme cadastro, filial ativa da empresa, valores positivos, D=C, rateios com total da partida e percentual conforme serviço. O lançamento nasce POSTED e PENDING, não integrado ao Lote 0. Valores seguem reais pt-BR convertidos no Worker. Limites do Assistente de 40 partidas e 40 rateios totais, sem mudar a tela tradicional.
- UUID v4 do rascunho é utilizado como ID do novo registro apenas no contrato do Assistente: a PK original e a unicidade de código de lote impedem duplicação da mesma tentativa. A guarda no INSERT também reavalia período/lote contra fechamento concorrente. Não há garantia de deduplicação semântica entre rascunhos diferentes. Em falha incerta, consultar ID antes de repetir; não repetir automaticamente. Sem novas tabelas ou alteração de D1.

- Inventário complementar, fora do escopo de escrita do Assistente nesta etapa: `batchForm(item)`, `deleteBatchModal()`, `batchView()`, `officialBatchView()` e renderizadores contextualizados de lotes/lançamentos; PATCH/DELETE /api/journal-batches/:id, POST /:id/lock, /unlock, /integrate, /unintegrate (`accounting.batch.manage`). `entryForm(editId,duplicateId)`, `entryView()`, `printEntry()`, `deleteEntryModal()`, filtros e grade: PATCH /api/journal-entries/:id (`accounting.entry.edit`), DELETE (`accounting.entry.delete`), POST /:id/post (`accounting.entry.post`), POST /:id/void (`accounting.entry.void`), GET /api/journal-entry-grid (`accounting.entry.read`). Duplicação convencional cria novo lançamento pelo POST de criação. Não expor manutenção, integração ou consulta contábil geral antecipadamente.
- O controlador `fluxos/contabilidade.js` registra duas operações separadas no motor; usa os mesmos adaptador, política de rascunho e revalidação silenciosa da Etapa 04. Requisições autorizadas ficam vinculadas à operação ativa, além do contexto e epoch. Cadastros carregados sob demanda e pesquisados localmente, inclusive código reduzido de conta; GETs seguem limites originais (listSimple até 2000 linhas). O servidor é autoridade e revalida os cadastros, centavos, rateios e efeitos. Limite de 20 rateios por partida e 40 por lançamento, com até 40 partidas. Percentuais calculados pelo Worker conforme contrato; se a soma arredondada exceder a tolerância existente de um ponto-base, o serviço rejeita.
- Revisão: o POST de prévia retorna efeitos normalizados; confirmação revalida a sessão, refaz prévia e compara hash, depois envia uma única vez à API de criação. Em falha ambígua, não reenvia e consulta por UUID com a permissão de leitura correspondente. O usuário deve consultar o registro tradicional se perder o rascunho em recarga/troca/logout. O hash não é autorização, a identidade não é deduplicação de lançamentos semanticamente iguais. Audit permanece no serviço original após o INSERT/batch; a guarda SQL cobre concorrência de fechamento/bloqueio, não reserva todas as configurações cadastrais. Sem alteração de schema ou configuração de produção.
- A ponte do index apenas inclui o novo recurso versionado e invalida o cache de lotes após resultado confirmado; os fluxos tradicionais e notas fiscais permanecem. A publicação conjunta de Worker e Pages é necessária após aprovação; frontend novo com Worker antigo falha fechado na prévia, não grava. Todos os testes novos usam dados fictícios; regressões anteriores preservadas, nove recursos versionados e cinco scripts inline.

## 3. Camadas e contratos

| Camada | Responsabilidade |
| --- | --- |
| Interface | Launcher, painel lateral/tela completa, mensagens, botões, formulários, foco e teclado, estados de carregamento e erro. Estilos restritos ao assistente. |
| Motor de fluxos | Registro de operações, etapas, respostas, validações de entrada, avanço/retorno, revisão, cancelamento e estados de execução. Sem acesso direto ao banco. |
| Adaptador de sessão/API | Delegar ao cliente autenticado atual do SAGAS, usando empresa ativa, tratamento de sessão/erros e convenções do ERP; evitar segunda autenticação ou cópia de tokens. |
| Permissões | Mapear cada ação aos códigos reais do backend. Recalcular visibilidade quando sessão, empresa ou permissões mudarem. Servidor permanece autoridade. |
| Fluxos por domínio | Definir campos, consultas, validação, preparação da requisição e apresentação do resultado. Reusar regras de negócio existentes. |
| Backend/D1 | Validar autenticação, escopo empresarial, integridade, duplicidade e regras; executar transações e auditoria existentes. |

Na implementação, inspecionar a função api(), o estado de sessão, can(), seleção de empresa, logout e navegação do index.html. Expor uma ponte mínima e explícita somente se necessário; não assumir que variáveis léxicas do script principal são propriedades de window. Não entregar token bruto ao componente quando a função de API autenticada for suficiente.

## 4. Máquina de estados (referência)

    Menu de módulos -> Menu de operações -> Coleta de dados
          -> Validação -> Conferência -> Confirmação explícita
          -> Executando -> Resultado (sucesso ou erro)
          -> Nova operação / Abrir registro

- Voltar e editar antes da confirmação, mantendo campos válidos e invalidando dependências alteradas.
- Cancelar sem criar documentos; distinguir claramente rascunho de operação gravada.
- Travar ações enquanto executa. Em erro, manter informações úteis e permitir correção; em resposta incerta, verificar o resultado antes de reenviar.
- Revalidar sessão, empresa, parâmetros e permissões na execução. Nunca executar gravação em resposta à mera navegação.
- Definir política de rascunho e armazenamento seguro na Etapa 02/03: escopo por usuário/empresa, expiração, invalidação em logout/troca, sem tokens ou dados sensíveis persistidos indiscriminadamente.
- Usar identificadores reais, unidades e tipos exigidos pela API; permitir pesquisa/seleção, paginação e limites quando existirem.

## 5. Primeiros fluxos reais

### Notas fiscais (Etapa 04)

Inventariar o formulário existente e os endpoints de notas fiscais, tipos de movimento, fornecedores, produtos/serviços, filiais, centros de custo, naturezas, eventos e parâmetros de integração. O contrato final deve ser confirmado no código atualizado.

O chat deve coletar os campos realmente exigidos, incluindo emissão, número, fornecedor, tipo de movimento, itens de produtos ou serviços, quantidades, valores unitários, demais tributos/valores e parcelas/vencimentos quando aplicáveis. Permitir múltiplos itens, conferir totais e efeitos previstos e chamar a API de criação somente após confirmação. Preservar as integrações contábil, financeira e de estoque conforme a configuração. Não presumir que todos os campos são obrigatórios em todos os tipos de movimento.

### Contabilidade (Etapas 05/06)

Reutilizar cadastros de contas, centros de custo, históricos, filiais, períodos e lotes. Confirmar o contrato das APIs de lançamento, lotes e consulta. Permitir partidas múltiplas e conferência de débitos/créditos, respeitando período, lote, conta analítica, rateios, permissões e regras de postagem. Não contornar o Lote 0 nem estados bloqueados. Consultas de balancete, razão e lançamentos devem reutilizar filtros e critérios contábeis existentes.

## 6. Testes e implantação

- Testes unitários de estado, transições, validação e contrato; testes de interface/navegação e integração com API de teste.
- Cenários obrigatórios para gravações: permissão negada, sessão expirada, troca de empresa, dados inválidos, cancelamento, dupla confirmação, falha de rede, sucesso e conferência de efeitos.
- Verificar regressão das telas originais. Usar dados fictícios e ambiente não produtivo; não executar chamadas de escrita contra produção durante testes.
- Verificar carregamento de arquivos estáticos e caminhos relativos no ambiente de hospedagem existente. Atualizar CI conforme os novos módulos; manter testes de backend existentes.
- Branch e PR por etapa. Reversão por commit/PR se necessário. Antes do merge, verificar impacto de deploy do frontend/Worker; não trocar D1 ou segredos.
- Na Etapa 01, a interface é demonstrável, mas sem operações de escrita. A primeira ação real é prevista para a Etapa 04.

Ver também [DIRETRIZES.md](DIRETRIZES.md) e [CRONOGRAMA.md](CRONOGRAMA.md).
