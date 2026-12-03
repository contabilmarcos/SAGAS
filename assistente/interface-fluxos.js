/* Renderização dos fluxos dentro da estrutura visual da Etapa 01. */
(() => {
  'use strict';
  function mount(root, { guard }) {
    const engine = globalThis.SAGAS_MOTOR_FLUXOS.createEngine(globalThis.SAGAS_FLUXOS_DEMO.getModules());
    const modules = engine.getModules();
    const stageLabel = root.querySelector('.sa-stage');
    const bubble = root.querySelector('.sa-bubble');
    const status = root.querySelector('.sa-status');
    stageLabel.textContent = 'Etapa 02 · Fluxos de demonstração';
    root.querySelector('#sa-description').textContent = 'Navegue pelos fluxos guiados usando somente dados fictícios.';
    bubble.lastElementChild.remove();
    status.textContent = 'Simulação local. Nenhum dado é gravado no SAGAS.';
    const area = document.createElement('section');
    area.className = 'sa-flow';
    bubble.append(area);
    let renderedStage = '';
    let errorText;
    let pending = null;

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
      b.addEventListener('click', () => act(action));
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
        if (!guard()) return;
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
    function act(action) {
      if (!guard()) return;
      const before = engine.getState();
      if (before.stage !== renderedStage) { render(true); return; }
      const after = engine.dispatch(action);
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
      const mod = modules.find(m => m.id === s.moduleId);
      const op = mod?.operations.find(o => o.id === s.operationId);
      const heading = element('h3', ({
        modules: 'Escolha um módulo', operations: 'Escolha uma demonstração',
        collect: op?.steps[s.step]?.label, review: 'Confira os dados fictícios',
        executing: 'Simulando…', error: 'Simulação não concluída', result: 'Simulação concluída'
      })[s.stage], area);
      heading.tabIndex = -1;
      if (mod) element('p', mod.label + (op ? ' · ' + op.label : ''), area, 'sa-context');
      if (s.stage === 'modules') {
        for (const m of modules) button(area, m.label, {type: 'module', id: m.id});
      } else if (s.stage === 'operations') {
        for (const o of mod.operations) button(area, o.label, {type: 'operation', id: o.id}, true);
        button(area, 'Voltar aos módulos', {type: 'back'});
      } else if (s.stage === 'collect') {
        const current = op.steps[s.step];
        element('p', 'Passo ' + (s.step + 1) + ' de ' + op.steps.length, area, 'sa-context');
        const form = element('form', null, area);
        form.noValidate = true;
        form.addEventListener('submit', event => { event.preventDefault(); act({type: 'next'}); });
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
    function reset() {
      if (pending !== null) { clearTimeout(pending); pending = null; }
      engine.dispatch({type: 'reset'}); render(false);
    }
    render();
    return Object.freeze({ reset, refresh: () => {
      if (engine.getState().stage !== renderedStage) render(false);
    } });
  }
  globalThis.SAGAS_INTERFACE_FLUXOS = Object.freeze({ mount });
})();
