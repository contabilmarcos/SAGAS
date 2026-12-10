/* Renderização dos fluxos dentro da estrutura visual da Etapa 01. */
(() => {
  'use strict';
  function mount(root, { guard, verify, contextKey, requestFor, onSaved, onAccountingSaved }) {
    const notes = globalThis.SAGAS_NOTAS_FISCAIS;
    const accounting = globalThis.SAGAS_CONTABILIDADE;
    const engine = globalThis.SAGAS_MOTOR_FLUXOS.createEngine(accounting.register(notes.register(globalThis.SAGAS_FLUXOS_DEMO.getModules())));
    const modules = engine.getModules();
    const policy = globalThis.SAGAS_ASSISTENTE_PERMISSOES;
    let access = null;
    const visible = () => policy.visible(modules, access);
    function allowedState(s) {
      if (access?.status !== 'ready') return false;
      if (!s.moduleId) return true;
      return s.operationId ? policy.can(access, s.moduleId, s.operationId) :
        visible().some(m => m.id === s.moduleId);
    }
    const stageLabel = root.querySelector('.sa-stage');
    const bubble = root.querySelector('.sa-bubble');
    const status = root.querySelector('.sa-status');
    stageLabel.textContent = 'Etapa 05 · Lançamentos contábeis';
    root.querySelector('#sa-description').textContent = 'Escolha uma operação autorizada da empresa ativa. Exercícios são fictícios; notas fiscais, lotes e lançamentos contábeis são operações reais.';
    bubble.lastElementChild.remove();
    status.textContent = 'Exercícios não gravam dados. Operações reais exigem conferência e confirmação.';
    const area = document.createElement('section');
    area.className = 'sa-flow';
    bubble.append(area);
    let renderedStage = '';
    let errorText;
    let pending = null;
    const invoice = notes.createController({engine,guard,verify,getAccess:()=>access,
      contextKey,requestFor,onSaved,repaint:()=>render(false)});
    const ledger = accounting.createController({engine,guard,verify,getAccess:()=>access,
      contextKey,requestFor,onSaved:onAccountingSaved,repaint:()=>render(false)});

    function element(tag, text, parent, className) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== null) node.textContent = text;
      parent.append(node);
      return node;
    }
    function button(parent, label, action, primary = false) {
      const b = element('button', label, parent, primary ? 'sa-primary' : 'sa-choice');
      b.type = 'button'; b.dataset.saFlow = action.type;
      b.addEventListener('click', () => { if (area.contains(b)) void act(action); });
      return b;
    }
    function field(parent, definition, value, index) {
      const label = element('label', definition.label, parent, 'sa-field');
      const control = element(definition.type === 'select' ? 'select' : 'input', null, label);
      control.dataset.field = definition.id;
      if (index !== undefined) control.dataset.item = String(index);
      if (definition.type === 'select') {
        const placeholder = element('option', 'Selecione…', control);
        placeholder.value = '';
        for (const option of definition.options) element('option', option.label, control).value = option.id;
      } else {
        control.type = 'text';
        control.maxLength = definition.type === 'text' ? definition.maxLength : 16;
        if (definition.type === 'integer') control.inputMode = 'numeric';
        control.autocomplete = 'off';
      }
      control.value = value;
      control.required = true;
      control.addEventListener(definition.type === 'select' ? 'change' : 'input', () => {
        if (!guard() || !area.contains(control)) return;
        const before = engine.getState();
        if (!allowedState(before) || before.stage !== renderedStage) { render(false); return; }
        const s = engine.dispatch({ type: index === undefined ? 'field' : 'itemField',
          id: definition.id, index, value: control.value });
        if (s.stage !== renderedStage) render(true);
        else if (errorText) errorText.textContent = s.error;
      });
    }
    const displayed = (f, value) => f.type === 'select' ? f.options.find(o => o.id === value)?.label || '' : value;
    function summary(parent, fields, values) {
      const dl = element('dl', null, parent, 'sa-summary');
      for (const f of fields) {
        element('dt', f.label, dl);
        element('dd', displayed(f, values[f.id]), dl);
      }
    }
    async function act(action) {
      if (!guard()) return;
      if (action.type === 'retryAccess') { await verify(); return; }
      const before = engine.getState();
      if (!allowedState(before)) { render(false); return; }
      if (before.stage !== renderedStage) { render(true); return; }
      if (action.type === 'module' && !visible().some(m => m.id === action.id)) return;
      if (action.type === 'operation' || action.type === 'confirm') {
        // Não reutilizar a permissão da abertura para iniciar/confirmar uma operação.
        const op = action.type === 'operation' ? action.id : before.operationId;
        if (!policy.can(access, before.moduleId, op)) return;
        if (!await verify() || !guard() || !policy.can(access, before.moduleId, op) ||
            JSON.stringify(engine.getState()) !== JSON.stringify(before)) return;
      }
      const after = engine.dispatch(action);
      if (action.type === 'operation' && after.operationId === notes.OP) {
        invoice.start();
        return;
      }
      if (action.type === 'operation' && accounting.isOperation(after.operationId)) {
        ledger.start();
        return;
      }
      render(true);
      if (action.type === 'confirm' && after.stage === 'executing' && pending === null) {
        const runId = after.runId;
        // O único executor é fictício, sem I/O. A breve transição permite
        // apresentar o estado bloqueado; o identificador rejeita resultados antigos.
        pending = setTimeout(() => {
          pending = null;
          if (!guard()) {
            // Minimizado/fechado: não deixar uma simulação pendurada.
            // Reset de sessão/empresa já terá invalidado o identificador.
            engine.dispatch({type: 'resolve', runId, ok: after.answers.contexto.cenario === 'sucesso'});
            render(false);
            return;
          }
          engine.dispatch({type: 'resolve', runId, ok: after.answers.contexto.cenario === 'sucesso'});
          render(true);
        }, 250);
      }
    }
    function render(focus = false) {
      const s = engine.getState();
      renderedStage = s.stage;
      area.replaceChildren();
      errorText = null;
      if (access?.status !== 'ready') {
        renderedStage = 'access';
        element('h3', access === null ? 'Validando acesso…' : 'Acesso não disponível', area);
        element('p', access === null ? 'Conferindo sessão, empresa e permissões.' :
          'Não foi possível validar o acesso. O rascunho foi descartado.', area).setAttribute('role', 'status');
        if (access !== null) button(area, 'Tentar novamente', {type: 'retryAccess'}, true);
        return;
      }
      if (!allowedState(s)) { discard(); render(focus); return; }
      const mod = visible().find(m => m.id === s.moduleId);
      const op = mod?.operations.find(o => o.id === s.operationId);
      const heading = element('h3', ({
        modules: 'Escolha um módulo', operations: 'Escolha uma operação',
        collect: op?.steps[s.step]?.label, review: 'Confira os dados fictícios',
        executing: 'Simulando…', error: 'Simulação não concluída', result: 'Simulação concluída'
      })[s.stage], area);
      heading.tabIndex = -1;
      element('p', 'Empresa ativa: ' + access.companyLabel, area, 'sa-context');
      if (mod) element('p', mod.label + (op ? ' · ' + op.label : ''), area, 'sa-context');
      if (s.operationId === notes.OP) {
        heading.textContent = s.stage === 'collect' ? op?.steps[s.step]?.label :
          ({review:'Confira a Nota Fiscal',executing:'Gravando Nota Fiscal…',
            error:'Resultado da gravação',result:'Nota Fiscal lançada'})[s.stage];
        invoice.render(area,s,element);
        if (focus) heading.focus({preventScroll:true});
        return;
      }
      if (accounting.isOperation(s.operationId)) {
        const batch = s.operationId === accounting.BATCH;
        heading.textContent = s.stage === 'collect' ? op?.steps[s.step]?.label :
          ({review:batch?'Confira o lote contábil':'Confira o lançamento contábil',
            executing:'Gravando no SAGAS…',error:'Resultado da gravação',
            result:batch?'Lote contábil criado':'Lançamento contabilizado'})[s.stage];
        ledger.render(area,s,element);
        if (focus) heading.focus({preventScroll:true});
        return;
      }
      if (s.stage === 'modules') {
        const permitted = visible();
        if (!permitted.length) element('p', 'Nenhuma demonstração autorizada para esta empresa.', area).setAttribute('role', 'status');
        for (const m of permitted) button(area, m.label, {type: 'module', id: m.id});
      } else if (s.stage === 'operations') {
        for (const o of mod.operations) button(area, o.label, {type: 'operation', id: o.id}, true);
        button(area, 'Voltar aos módulos', {type: 'back'});
      } else if (s.stage === 'collect') {
        const current = op.steps[s.step];
        element('p', 'Passo ' + (s.step + 1) + ' de ' + op.steps.length, area, 'sa-context');
        const form = element('form', null, area);
        form.noValidate = true;
        form.addEventListener('submit', event => { event.preventDefault(); if (area.contains(form)) void act({type: 'next'}); });
        const values = s.answers[current.id];
        if (current.type === 'fields') {
          for (const f of current.fields) field(form, f, values[f.id]);
        } else {
          values.forEach((item, index) => {
            const group = element('fieldset', null, form);
            element('legend', 'Item ' + (index + 1), group);
            for (const f of current.fields) field(group, f, item[f.id], index);
            if (values.length > 1) button(group, 'Remover item ' + (index + 1), {type: 'removeItem', index});
          });
          if (values.length < current.maxItems) button(form, 'Adicionar item', {type: 'addItem'});
        }
        errorText = element('p', s.error, form, 'sa-error');
        errorText.setAttribute('role', 'alert');
        const next = element('button', s.step === op.steps.length - 1 ? 'Conferir dados' : 'Avançar', form, 'sa-primary');
        next.type = 'submit'; next.dataset.saFlow = 'next';
        if (s.step > 0) button(area, 'Voltar', {type: 'back'});
        button(area, 'Cancelar e descartar rascunho', {type: 'cancel'});
      } else if (s.stage === 'review') {
        element('p', 'Confirme somente para executar a demonstração, sem efeitos reais.', area);
        op.steps.forEach((step, i) => {
          element('h4', step.label, area);
          const values = s.answers[step.id];
          if (step.type === 'items') values.forEach((item, j) => {
            element('p', 'Item ' + (j + 1), area); summary(area, step.fields, item);
          });
          else summary(area, step.fields, values);
          button(area, 'Editar ' + step.label.toLowerCase(), {type: 'edit', step: i});
        });
        button(area, 'Confirmar simulação', {type: 'confirm'}, true);
        button(area, 'Voltar', {type: 'back'});
        button(area, 'Cancelar e descartar rascunho', {type: 'cancel'});
      } else if (s.stage === 'executing') {
        element('p', 'Ações do fluxo bloqueadas durante a simulação.', area).setAttribute('role', 'status');
      } else if (s.stage === 'error') {
        element('p', s.error, area, 'sa-error').setAttribute('role', 'alert');
        button(area, 'Revisar dados', {type: 'review'}, true);
        button(area, 'Cancelar e descartar rascunho', {type: 'cancel'});
      } else {
        element('p', 'Exercício finalizado. Nenhum registro foi criado ou alterado.', area).setAttribute('role', 'status');
        button(area, 'Nova demonstração', {type: 'new'}, true);
      }
      if (focus) heading.focus({preventScroll: true});
      if (focus) root.querySelector('.sa-body').scrollTop = 0;
    }
    function discard() {
      invoice.reset();
      ledger.reset();
      if (pending !== null) { clearTimeout(pending); pending = null; }
      engine.dispatch({type: 'reset'});
    }
    function reset() { access = null; discard(); render(false); }
    function suspend() { access = null; render(false); }
    function canUseDomain(expected, operation) {
      const s = engine.getState();
      return access?.key === expected && s.operationId === operation &&
        (operation === notes.OP || accounting.isOperation(operation)) && allowedState(s);
    }
    const domainOperation = () => engine.getState().operationId;
    function applyAccess(result) {
      const previous = access;
      access = result;
      const s = engine.getState();
      // Mudança de contexto, erro ou revogação continuam descartando o rascunho.
      // Se a validade de 15 minutos expirou, também descartar o controlador.
      if (!allowedState(s) || (s.stage === 'modules' && renderedStage !== 'modules' &&
          renderedStage !== 'access' && renderedStage !== 'operations')) {
        discard();
      } else if (previous?.status === 'ready' && result.status === 'ready' &&
          previous.key === result.key && previous.companyLabel === result.companyLabel &&
          previous.permissions.length === result.permissions.length &&
          previous.permissions.every(code => result.permissions.includes(code)) &&
          renderedStage === s.stage) {
        // Mesmo acesso: não reconstruir controles, pesquisa, cursor nem scroll.
        return;
      }
      render(false);
    }
    render();
    return Object.freeze({ reset, suspend, applyAccess, canUseDomain, domainOperation });
  }
  globalThis.SAGAS_INTERFACE_FLUXOS = Object.freeze({ mount });
})();
