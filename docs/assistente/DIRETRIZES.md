# Assistente Operacional SAGAS — Diretrizes

**Etapa 00 — Planejamento geral | 03/12/2026**
**Escopo aprovado pelo responsável do SAGAS:** chat guiado operacional, integrado ao ERP existente, desenvolvido em etapas e arquivos independentes.

## 1. Objetivo

Oferecer uma segunda interface operacional do SAGAS, em português do Brasil, sem substituir as telas tradicionais. O usuário escolhe um módulo e uma operação, preenche campos dentro de uma conversa guiada, confere os dados e executa a operação real. Consultas devem poder apresentar resultados e tabelas no próprio chat.

O assistente não é um ERP paralelo e não deve manter uma cópia dos cadastros ou das regras contábeis. O mesmo resultado de negócio deve ser obtido pelo chat ou pela tela tradicional, respeitando os mesmos parâmetros, validações, efeitos e permissões.

## 2. Escopo da primeira versão

- Chat determinístico, com menus, perguntas, campos, botões, seletores e pesquisas nos cadastros reais.
- Três modos visuais: minimizado (botão flutuante), painel lateral e tela completa; disponível após autenticação e sem prejudicar a interface existente.
- Navegação por módulo e operação, avanço, retorno, edição, cancelamento e conferência final.
- Múltiplos itens e partidas quando a operação exigir; valores e totais calculados segundo as regras existentes.
- Aproveitamento de configurações e valores padrão do ERP.
- Rascunho retomável, sujeito a isolamento por usuário e empresa, validade e revalidação de dados; não representa gravação operacional.
- Confirmação explícita antes de qualquer alteração de dados; após sucesso, apresentar a identificação do documento e, se viável, abrir o registro na interface convencional.
- Respeito a todas as validações, permissões, auditoria e vínculos do SAGAS.
- Fora do escopo inicial: IA generativa, APIs externas de IA, comandos de voz e leitura de documentos (XML, PDF, imagens etc.). Não adicionar dependências ou custos de IA.

## 3. Princípios obrigatórios

1. Preservar layout, funcionalidades existentes, integridade contábil, financeira, de estoque e da folha. Não reescrever o ERP para construir o chat.
2. Reutilizar as APIs, serviços, cadastros, regras de negócio e D1 atuais. Não gravar diretamente no D1 a partir do navegador, não duplicar cálculo ou autorização. Se faltar uma capacidade, ampliar o serviço existente de maneira compatível, com testes.
3. Usar a sessão e a empresa ativa do SAGAS; validar permissões e empresa no servidor. Ocultar ações não autorizadas na interface sem tratar essa ocultação como controle de segurança.
4. Confirmar empresa, operação, parâmetros e efeitos antes da gravação. Em mudanças relevantes após a conferência, exigir nova confirmação. Em troca de empresa, sessão expirada ou logout, suspender a operação e não transportar dados para outra empresa ou usuário.
5. Evitar gravações repetidas (bloqueio de clique, tratamento de concorrência e idempotência quando suportada). Em falha ambígua, reconciliar o resultado antes de repetir. Preservar transações e rastreabilidade do serviço original.
6. Usar os padrões monetários do SAGAS, inclusive centavos inteiros nas APIs que os exigem; não inventar valores, códigos, fornecedores ou classificações.
7. Manter dados pessoais, tokens, senhas, notas, documentos reais e segredos fora do repositório público e dos logs. Não persistir tokens adicionais no chat. Não introduzir novas superfícies de XSS nem interpolar dados sem tratamento.
8. Separar CSS, componentes, motor de fluxos, integração de sessão/API e fluxos específicos em arquivos independentes. Alterar index.html apenas quando necessário para integração. Melhorias estruturais devem ser incrementais e verificáveis; desempenho é objetivo, não garantia.
9. Não ativar operação real incompleta ou não testada. Usar dados fictícios/ambiente de teste; não inserir registros de teste em produção.
10. Não alterar configuração do Cloudflare, esquema de produção, visibilidade do repositório ou outras áreas fora da etapa sem justificativa e autorização apropriada.

## 4. Método de trabalho

- Uma conversa no projeto SAGAS por etapa; GitHub é a fonte técnica persistente. Não depender da memória entre conversas.
- No começo de cada conversa: ler estes quatro documentos, verificar a main atual, revisar dependências e confirmar o escopo.
- Criar branch específica a partir da main atual. Implementar somente a etapa, revisar diff, executar testes pertinentes e atualizar documentação na mesma entrega.
- Abrir pull request com resumo, arquivos, testes executados/não executados, riscos, plano de reversão e critérios de aceite.
- Solicitar revisão/aprovação antes de integrar à main. Não fazer merge ou publicação antecipadamente. A integração existente pode acionar deploy automático quando arquivos elegíveis mudam; conferir o workflow e o resultado depois da aprovação.
- Registrar status real, commit/PR, validação e pendências em [HISTORICO.md](HISTORICO.md) e [CRONOGRAMA.md](CRONOGRAMA.md). Se o histórico não tiver sido atualizado após merge, reconciliar com o GitHub no início da próxima etapa.

## 5. Referências

- [Arquitetura](ARQUITETURA.md)
- [Cronograma](CRONOGRAMA.md)
- [Histórico](HISTORICO.md)
- [Publicação Cloudflare](../../CLOUDFLARE_DEPLOY.md)
