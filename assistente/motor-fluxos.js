/* Etapa 02 — máquina de estados determinística, sem DOM, API ou armazenamento. */
(() => {
  'use strict';
  const copy = value => JSON.parse(JSON.stringify(value));
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const validId = id => typeof id === 'string' && /^[a-z][a-z0-9_-]*$/.test(id) &&
    !['constructor', 'prototype', '__proto__'].includes(id);

  function createEngine(definitions, { clock = Date.now, ttlMs = 15 * 60 * 1000 } = {}) {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || typeof clock !== 'function') throw new Error('Política de rascunho inválida.');
    const modules = copy(definitions);
    const unique = entries => Array.isArray(entries) && entries.length > 0 &&
      entries.every(e => validId(e.id) && typeof e.label === 'string' && e.label.trim()) &&
      new Set(entries.map(e => e.id)).size === entries.length;
    const validFields = fields => unique(fields) && fields.every(f =>
      ['text', 'select', 'integer'].includes(f.type) &&
      (f.type !== 'select' || unique(f.options)) &&
      (f.type !== 'integer' || (Number.isSafeInteger(f.min) && Number.isSafeInteger(f.max) && f.min <= f.max)) &&
      (f.type !== 'text' || (Number.isSafeInteger(f.maxLength) && f.maxLength > 0 && f.maxLength <= 2000)));
    if (!unique(modules) || !modules.every(m => unique(m.operations) && m.operations.every(o =>
      unique(o.steps) && o.steps.every(s => ['fields', 'items'].includes(s.type) && validFields(s.fields) &&
        (s.type !== 'items' || (Number.isSafeInteger(s.maxItems) && s.maxItems >= 1 && s.maxItems <= 100))))))
      throw new Error('Registro de fluxos inválido.');

    let state, expiresAt = 0, serial = 0;
    const reset = () => {
      state = { stage: 'modules', moduleId: null, operationId: null, step: 0, answers: {}, error: '', runId: null };
      expiresAt = 0;
    };
    reset();
    const module = () => modules.find(m => m.id === state.moduleId);
    const operation = () => module()?.operations.find(o => o.id === state.operationId);
    const step = () => operation()?.steps[state.step];
    const blank = fields => Object.fromEntries(fields.map(f => [f.id, '']));
    const touch = () => { expiresAt = clock() + ttlMs; };
    const expire = () => {
      if (expiresAt && clock() >= expiresAt) reset();
    };
    const getState = () => { expire(); return copy(state); };
    const validateFields = (fields, values) => {
      for (const field of fields) {
        const value = values[field.id];
        if (!value.trim()) { if (field.optional === true) continue; return 'Preencha: ' + field.label + '.'; }
        if (field.type === 'text' && value.length > field.maxLength) return 'Texto muito longo: ' + field.label + '.';
        if (field.type === 'select' && !field.options.some(o => o.id === value)) return 'Seleção inválida: ' + field.label + '.';
        if (field.type === 'integer' && (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) ||
            Number(value) < field.min || Number(value) > field.max))
          return field.label + ': informe um inteiro entre ' + field.min + ' e ' + field.max + '.';
      }
      return '';
    };
    const validateStep = s => {
      const values = state.answers[s.id];
      if (s.type === 'fields') return validateFields(s.fields, values);
      if (values.length < 1 || values.length > s.maxItems) return 'Quantidade de itens inválida.';
      for (let i = 0; i < values.length; i++) {
        const error = validateFields(s.fields, values[i]);
        if (error) return 'Item ' + (i + 1) + ': ' + error;
      }
      return '';
    };
    const validateAll = () => {
      const steps = operation().steps;
      for (let i = 0; i < steps.length; i++) {
        const error = validateStep(steps[i]);
        if (error) { state.stage = 'collect'; state.step = i; state.error = error; return false; }
      }
      return true;
    };

    function dispatch(action = {}) {
      expire();
      if (!action || typeof action !== 'object') return getState();
      const type = action.type;
      if (type === 'reset') { reset(); return getState(); }
      if (state.stage === 'executing') {
        // Somente o resultado com o identificador da confirmação atual é aceito.
        if (type === 'resolve' && action.runId === state.runId && typeof action.ok === 'boolean') {
          state.stage = action.ok ? 'result' : 'error';
          state.error = action.ok ? '' : 'Falha fictícia. Revise os dados antes de tentar novamente.';
          state.runId = null;
          if (action.ok) { state.answers = {}; expiresAt = 0; }
          else touch();
        }
        return getState();
      }
      if (type === 'cancel' && ['collect', 'review', 'error'].includes(state.stage)) {
        reset(); return getState();
      }
      if (state.stage === 'modules' && type === 'module') {
        if (modules.some(m => m.id === action.id)) {
          state.moduleId = action.id; state.stage = 'operations';
        }
      } else if (state.stage === 'operations') {
        if (type === 'back') reset();
        else if (type === 'operation') {
          const selected = module().operations.find(o => o.id === action.id);
          if (selected) {
            state.operationId = selected.id; state.step = 0; state.stage = 'collect';
            state.answers = Object.fromEntries(selected.steps.map(s =>
              [s.id, s.type === 'items' ? [blank(s.fields)] : blank(s.fields)]));
            touch();
          }
        }
      } else if (state.stage === 'collect') {
        const current = step();
        const values = state.answers[current.id];
        if (type === 'field' || type === 'itemField') {
          const field = current.fields.find(f => f.id === action.id);
          const target = type === 'field' && current.type === 'fields' ? values :
            type === 'itemField' && current.type === 'items' && Number.isInteger(action.index) ? values[action.index] : null;
          if (field && target && own(target, field.id) && typeof action.value === 'string' && action.value.length <= 2000) {
            target[field.id] = action.value; state.error = ''; touch();
          }
        } else if (type === 'clearFollowing') {
          // Descartar passos dependentes quando o fluxo de domínio muda parâmetros.
          for (const later of operation().steps.slice(state.step + 1))
            state.answers[later.id] = later.type === 'items' ? [blank(later.fields)] : blank(later.fields);
          state.error = ''; touch();
        } else if (type === 'addItem' && current.type === 'items' && values.length < current.maxItems) {
          values.push(blank(current.fields)); state.error = ''; touch();
        } else if (type === 'removeItem' && current.type === 'items' && values.length > 1 &&
                   Number.isInteger(action.index) && action.index >= 0 && action.index < values.length) {
          values.splice(action.index, 1); state.error = ''; touch();
        } else if (type === 'back' && state.step > 0) {
          state.step--; state.error = ''; touch();
        } else if (type === 'next') {
          state.error = validateStep(current); touch();
          if (!state.error) {
            if (state.step < operation().steps.length - 1) state.step++;
            else if (validateAll()) state.stage = 'review';
          }
        }
      } else if (state.stage === 'review') {
        if (type === 'edit' && Number.isInteger(action.step) && action.step >= 0 && action.step < operation().steps.length) {
          state.stage = 'collect'; state.step = action.step; state.error = ''; touch();
        } else if (type === 'back') {
          state.stage = 'collect'; state.step = operation().steps.length - 1; state.error = ''; touch();
        } else if (type === 'confirm' && validateAll()) {
          state.stage = 'executing'; state.runId = ++serial; state.error = ''; touch();
        }
      } else if (state.stage === 'error' && type === 'review') {
        if (validateAll()) { state.stage = 'review'; state.error = ''; touch(); }
      } else if (state.stage === 'result' && type === 'new') reset();
      return getState();
    }
    return Object.freeze({ getState, dispatch, getModules: () => copy(modules) });
  }
  globalThis.SAGAS_MOTOR_FLUXOS = Object.freeze({ createEngine });
})();
