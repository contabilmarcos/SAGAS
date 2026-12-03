/* Etapa 03 — adaptação da sessão/API do SAGAS, sem credenciais próprias. */
(() => {
  'use strict';
  const id = x => typeof x === 'string' && x.length > 0;
  function createSession({ readContext, request, onExpired }) {
    if (typeof readContext !== 'function' || typeof request !== 'function' ||
        typeof onExpired !== 'function') throw Error('Ponte de sessão incompleta.');
    let key = null, generation = 0, active = null;
    function context() {
      try {
        const c = readContext();
        return c && id(c.userId) && id(c.companyId) && id(c.apiScope)
          ? { userId: c.userId, companyId: c.companyId, apiScope: c.apiScope } : null;
      } catch { return null; }
    }
    function invalidate() { generation++; active = null; }
    function contextKey() {
      const c = context();
      const next = c ? JSON.stringify([c.apiScope, c.userId, c.companyId]) : null;
      if (next !== key) { key = next; invalidate(); }
      return key;
    }
    function verify() {
      const expected = contextKey(), c = context(), epoch = generation;
      const current = () => contextKey() === expected && generation === epoch;
      if (!expected || !c) return Promise.resolve({ status: 'anonymous' });
      if (active) return active;
      // Limite de espera: a interface não fica presa em uma conexão interrompida.
      const controller = new AbortController();
      const options = company => ({ method: 'GET', company, authRedirect: false,
        cache: 'no-store', signal: controller.signal });
      let timeout;
      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => { controller.abort(); reject(Error('Tempo de validação esgotado.')); }, 10000);
      });
      const read = (path, company) => Promise.race([request(path, options(company)), deadline]);
      const task = (async () => {
        try {
          const me = await read('/api/auth/me', false);
          if (!current()) return { status: 'stale' };
          const company = Array.isArray(me?.companies) && me.companies.find(x => x?.id === c.companyId);
          if (me?.user?.id !== c.userId || !company) return { status: 'denied' };
          const response = await read('/api/auth/permissions', true);
          if (!current()) return { status: 'stale' };
          if (!Array.isArray(response?.permissions) || !response.permissions.every(id))
            return { status: 'unavailable' };
          return Object.freeze({ status: 'ready', key: expected, companyId: c.companyId,
            companyLabel: [company.code, company.legal_name].filter(id).join(' - ') || c.companyId,
            permissions: Object.freeze([...new Set(response.permissions)]) });
        } catch (error) {
          if (!current()) return { status: 'stale' };
          if (error?.status === 401) {
            invalidate();
            onExpired();
            return { status: 'anonymous' };
          }
          return { status: error?.status === 403 ? 'denied' : 'unavailable' };
        } finally { clearTimeout(timeout); }
      })();
      active = task;
      task.then(() => { if (active === task) active = null; }, () => { if (active === task) active = null; });
      return task;
    }
    return Object.freeze({ contextKey, verify, invalidate });
  }
  globalThis.SAGAS_ASSISTENTE_API = Object.freeze({ createSession });
})();
