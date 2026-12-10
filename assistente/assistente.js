/* Assistente Operacional SAGAS — shell visual e ciclo de vida. */
(() => {
  'use strict';
  let mounted = false;

  function mount({ readContext, request, onExpired, onInvoiceSaved = () => {}, onAccountingSaved = () => {} } = {}) {
    if (mounted || !window.SAGAS_ASSISTENTE_API || !window.SAGAS_ASSISTENTE_PERMISSOES ||
        !window.SAGAS_MOTOR_FLUXOS || !window.SAGAS_FLUXOS_DEMO || !window.SAGAS_NOTAS_FISCAIS || !window.SAGAS_CONTABILIDADE || !window.SAGAS_INTERFACE_FLUXOS) return;
    if ([readContext, request, onExpired].some(fn => typeof fn !== 'function')) return;
    const security = window.SAGAS_ASSISTENTE_API.createSession({ readContext, request, onExpired });
    const app = document.getElementById('app');
    const company = document.getElementById('companySelect');
    if (!app || !company) return;

    const root = document.createElement('div');
    root.id = 'sagas-assistente';
    root.hidden = true;
    // Conteúdo fixo: nenhum dado de sessão, cadastro ou entrada do usuário.
    root.innerHTML = `
      <button type="button" class="sa-launcher" aria-haspopup="dialog"
        aria-controls="sa-dialog" aria-expanded="false">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.5a8 8 0 0 1-8 8 8.5 8.5 0 0 1-3.6-.8L4 20l1.3-4.4A8 8 0 1 1 20 11.5Z"/><path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" stroke-width="3"/></svg>
        <span>Assistente</span>
      </button>
      <dialog id="sa-dialog" class="sa-dialog" aria-labelledby="sa-title" aria-describedby="sa-description">
        <header class="sa-header">
          <div class="sa-identity">
            <span class="sa-mark" aria-hidden="true">S</span>
            <div><h2 id="sa-title" tabindex="-1">Assistente Operacional SAGAS</h2><p>Interface guiada</p></div>
          </div>
          <div class="sa-actions">
            <button type="button" data-sa-action="minimize" aria-label="Minimizar assistente" title="Minimizar"><span aria-hidden="true">−</span></button>
            <button type="button" data-sa-action="expand" aria-label="Abrir em tela completa" title="Tela completa"><span aria-hidden="true">⛶</span></button>
            <button type="button" data-sa-action="close" aria-label="Fechar assistente" title="Fechar"><span aria-hidden="true">×</span></button>
          </div>
        </header>
        <div class="sa-body">
          <div class="sa-conversation">
            <div class="sa-stage">Etapa 01 · Prévia visual</div>
            <div class="sa-message">
              <span class="sa-mark" aria-hidden="true">S</span>
              <div class="sa-bubble"><strong>Olá! Bem-vindo ao assistente.</strong>
                <p id="sa-description">Aqui você poderá realizar operações do SAGAS por meio de uma conversa guiada, sem substituir as telas tradicionais.</p>
                <p>Os menus e fluxos serão disponibilizados nas próximas etapas.</p>
              </div>
            </div>
          </div>
        </div>
        <footer class="sa-footer">
          <span class="sa-status">Somente demonstração visual. Nenhuma operação disponível.</span>
        </footer>
      </dialog>`;
    const launcher = root.querySelector('.sa-launcher');
    const dialog = root.querySelector('dialog');
    const title = root.querySelector('#sa-title');
    const expand = root.querySelector('[data-sa-action="expand"]');
    // Navegadores sem suporte a dialog mantêm o ERP intacto.
    if (typeof dialog.show !== 'function' || typeof dialog.showModal !== 'function') return;
    document.body.appendChild(root);
    mounted = true;

    let mode = 'minimized';
    let preferred = 'side';
    let companyValue = company.value;
    let flow = null, lastContext = null, inFlight = null, loggingOut = false;

    let operationEpoch = 0;
    function invalidate() {
      operationEpoch++;
      security.invalidate();
      inFlight = null;
      flow?.reset();
      minimize({ reset: true, restoreFocus: false });
    }

    function minimize({ reset = false, restoreFocus = true } = {}) {
      // Invalidar autorizações pendentes sem descartar um rascunho válido.
      // A próxima abertura sempre faz uma nova consulta, não reaproveita a anterior.
      security.invalidate();
      inFlight = null;
      flow?.suspend();
      if (dialog.open) dialog.close();
      mode = 'minimized';
      if (reset) preferred = 'side';
      dialog.removeAttribute('data-mode');
      launcher.hidden = false;
      launcher.setAttribute('aria-expanded', 'false');
      if (restoreFocus && !root.hidden) launcher.focus();
    }

    function sync() {
      const context = security.contextKey();
      const hidden = app.classList.contains('hidden');
      if (hidden || !context) loggingOut = false;
      const authenticated = Boolean(context) && !hidden && !loggingOut;
      const changed = lastContext !== context || companyValue !== company.value;
      lastContext = context;
      companyValue = company.value;
      root.hidden = !authenticated;
      if (!authenticated || changed) invalidate();
      return authenticated;
    }

    const visibleTab = () => document.visibilityState !== 'hidden';
    function refreshAccess() {
      if (!sync() || !dialog.open || !visibleTab()) return Promise.resolve(false);
      if (inFlight) return inFlight;
      // A abertura/reabertura sem acesso ainda mostra a validação inicial.
      // No mesmo contexto, verificações de rotina preservam formulário, foco
      // e rascunho. Início/confirmação e requisições de domínio aguardam o check.
      const task = security.verify().then(result => {
        if (inFlight !== task || !sync() || inFlight !== task) return false;
        flow.applyAccess(result);
        return result.status === 'ready';
      }).catch(() => {
        if (inFlight === task) flow.applyAccess({status: 'unavailable'});
        return false;
      }).finally(() => { if (inFlight === task) inFlight = null; });
      inFlight = task;
      return task;
    }

    function open(next) {
      if (!sync()) return;
      if (dialog.open) dialog.close();
      mode = preferred = next;
      dialog.dataset.mode = next;
      const full = next === 'full';
      expand.setAttribute('aria-label', full ? 'Voltar ao painel lateral' : 'Abrir em tela completa');
      expand.title = full ? 'Painel lateral' : 'Tela completa';
      expand.firstElementChild.textContent = full ? '▣' : '⛶';
      launcher.hidden = true;
      launcher.setAttribute('aria-expanded', 'true');
      if (full) dialog.showModal();
      else dialog.show();
      title.focus({ preventScroll: true });
      void refreshAccess();
    }

    launcher.addEventListener('click', () => open(preferred));
    root.querySelector('[data-sa-action="minimize"]').addEventListener('click', () => minimize());
    root.querySelector('[data-sa-action="close"]').addEventListener('click', () => minimize({ reset: true }));
    expand.addEventListener('click', () => open(mode === 'full' ? 'side' : 'full'));
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      minimize();
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      minimize();
    });

    // A aplicação existente é a fonte da visibilidade da sessão. A troca de
    // empresa (inclusive a automática via chrome()) volta ao estado inicial.
    new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(sync).observe(company, { childList: true });
    company.addEventListener('change', sync);
    // Suspender imediatamente, sem interferir na requisição de logout do ERP.
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      loggingOut = true;
      sync();
    }, true);
    window.addEventListener('storage', event => {
      if (event.key === null || ['erp_token', 'erp_user', 'erp_company', 'erp_api'].includes(event.key)) {
        invalidate();
        sync();
      }
    });
    const recheck = () => { if (sync() && dialog.open && visibleTab()) void refreshAccess(); };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') recheck();
      else if (dialog.open) {
        // Invalidar somente a consulta pendente; o DOM fica no mesmo estado.
        // A volta à aba valida novamente, sem apagar a edição atual.
        security.invalidate();
        inFlight = null;
      }
    });
    setInterval(recheck, 30000);
    // Delegação autenticada com contexto fixado antes de cada requisição.
    // Nunca repetir POST, nem expirar a sessão de um usuário/contexto posterior.
    async function requestFor(expected, path, options) {
      const epoch = operationEpoch, operation = flow.domainOperation();
      const current = () => operationEpoch === epoch && expected === security.contextKey();
      const permitted = () => sync() && dialog.open && visibleTab() && current() &&
        flow.canUseDomain(expected, operation);
      if (!permitted()) throw Error('Acesso ou contexto alterado.');
      // A verificação silenciosa nunca autoriza um novo I/O por conta própria.
      // Aguardar todos os checks em curso e conferir novamente antes do envio.
      while (inFlight) {
        if (!await inFlight || !permitted()) throw Error('Acesso não validado.');
      }
      if (!permitted()) throw Error('Acesso ou contexto alterado.');
      const controller = new AbortController();
      let timer;
      try {
        const deadline = new Promise((_, reject) => {
          timer = setTimeout(() => { controller.abort(); reject(Error('Tempo de resposta esgotado.')); }, 30000);
        });
        const result = await Promise.race([request(path, {...options, signal: controller.signal}), deadline]);
        if (!current()) throw Error('Resposta de outro contexto descartada.');
        return result;
      } catch (e) {
        if (current() && e?.status === 401) { invalidate(); onExpired(); }
        throw e;
      } finally { clearTimeout(timer); }
    }
    flow = window.SAGAS_INTERFACE_FLUXOS.mount(root, {
      guard: () => sync() && dialog.open && visibleTab(), verify: refreshAccess,
      contextKey: security.contextKey, requestFor,
      onSaved: expected => { if (expected === security.contextKey()) onInvoiceSaved(); },
      onAccountingSaved: (expected, op) => { if (expected === security.contextKey()) onAccountingSaved(op); }
    });
    sync();
  }

  window.SAGAS_ASSISTENTE = Object.freeze({ mount });
})();
