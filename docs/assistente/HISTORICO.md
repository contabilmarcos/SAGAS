# Assistente Operacional SAGAS — Histórico e continuidade

## 03/12/2026 — Etapa 00: planejamento

### Decisões aprovadas

- Implementar um assistente operacional guiado dentro do SAGAS, com operações reais pelos serviços existentes e telas tradicionais preservadas.
- Excluir IA generativa externa, comandos de voz e leitura de documentos da primeira versão.
- Disponibilizar botão minimizado, painel lateral e tela completa; manter padrão visual do ERP.
- Organizar menus por módulo e operação. Permitir retorno, correções, pesquisas, múltiplos itens, padrões, totais, rascunhos, conferência e confirmação, respeitando as regras existentes.
- Modularizar os arquivos do assistente fora do index.html e desenvolver progressivamente.
- Priorizar notas fiscais e, em seguida, lançamentos e consultas contábeis, depois financeiro, folha e demais operações, conforme cronograma.
- Organizar uma conversa por etapa no projeto ChatGPT SAGAS, mantendo documentação persistente no GitHub e trabalhando com branches, testes, PRs e aprovação antes da integração à main.

### Referência técnica inicial

- Repositório: contabilmarcos/SAGAS.
- Branch base: main; commit consultado: 8d79c65cd900f4b5a086acbf22d7d629b6197494 (18/11/2026).
- Frontend: index.html e módulos JS; backend: SAGAS_worker.js e módulos de negócio; D1 existente; GitHub Actions.
- A revisão inicial de 03/12 identificou 159 arquivos, 41 arquivos de teste, e confirmou pelo histórico de Actions que a publicação do Worker e os checks de folha da atualização de 18/11 concluíram com sucesso. Não foi realizado novo teste integral nem acesso direto ao D1.
- A conta conectada contabilmarcos possui permissões de leitura, escrita e administração no GitHub.
- O repositório estava público na revisão inicial; documentação não deve conter segredos ou dados reais de produção.

### Entrega da Etapa 00

Documentação em docs/assistente:
- DIRETRIZES.md — escopo, regras e método de trabalho.
- ARQUITETURA.md — proposta técnica e contratos.
- CRONOGRAMA.md — etapas, critérios de aceite e instrução de continuidade.
- HISTORICO.md — decisões e registro de evolução.

Branch proposta: docs/assistente-etapa-00. O commit e o PR serão identificados pelo histórico Git e pelo GitHub. Status nesta entrega: em revisão, pendente de integração à main após aprovação. Nenhuma funcionalidade, arquivo executável, workflow, banco ou configuração de produção é alterada nesta etapa. Validação prevista: inspeção do diff e dos documentos, sem necessidade de executar testes funcionais por se tratar apenas de Markdown.

### Próximo passo

Após revisão e merge, iniciar Etapa 01 em nova conversa no projeto SAGAS, seguindo a instrução do [CRONOGRAMA.md](CRONOGRAMA.md). Confirmar a integração pelo GitHub e registrar o estado atualizado na próxima entrega documental. O assistente ainda não está implementado.

## Modelo de registro para próximas etapas

- Data, número e título da etapa.
- Branch, commit(s), PR (link) e status (planejada, em desenvolvimento, em revisão, integrada ou bloqueada).
- Objetivo e decisões técnicas, inclusive mudanças em relação ao planejamento e justificativas.
- Arquivos alterados e comportamento entregue.
- Testes executados, resultados, verificações não realizadas e limitações.
- Riscos, segurança, impacto em produção/D1 e plano de reversão.
- Aprovação e resultado de merge/publicação, quando aplicáveis; conferir o estado real no GitHub.
- Pendências e instrução para a conversa seguinte.

Nunca incluir credenciais, tokens, dados pessoais reais ou conteúdo de produção neste histórico.
