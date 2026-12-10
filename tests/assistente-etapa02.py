"""Fluxos guiados no Chromium, usando exclusivamente a fixture fictícia."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'tests/assistente-etapa01.html').read_text(encoding='utf-8')
html = html.split('<script>\n(async () => {')[0]
html += """<script>
let authenticated = true;
SAGAS_ASSISTENTE.mount(fixtureBridge(() => authenticated));
document.querySelector('#app').classList.remove('hidden');
</script></body></html>"""
html = html.replace('<link rel="stylesheet" href="../assistente/assistente.css">',
                    '<style>' + (ROOT / 'assistente/assistente.css').read_text(encoding='utf-8') + '</style>')
for path in ['assistente/motor-fluxos.js', 'assistente/fluxos/demonstracao.js', 'assistente/fluxos/notas-fiscais.js', 'assistente/fluxos/contabilidade.js',
             'assistente/api.js', 'assistente/permissoes.js',
             'assistente/interface-fluxos.js', 'assistente/assistente.js']:
    marker = '<script src="../' + path + '"></script>'
    assert html.count(marker) == 1
    html = html.replace(marker, '<script>' + (ROOT / path).read_text(encoding='utf-8') + '</script>')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    for width, height in [(1440, 900), (768, 1024), (390, 844), (320, 568), (844, 390)]:
        page = browser.new_page(viewport={'width':width, 'height':height})
        errors, network = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        def block(route):
            network.append(route.request.url)
            route.abort()
        page.route('http://**/*', block)
        page.route('https://**/*', block)
        page.set_content(html)
        def action(kind, index=0):
            page.locator('[data-sa-flow="' + kind + '"]').nth(index).click()
        def field(name, index=None):
            return page.locator('[data-field="' + name + '"]' +
                                ('' if index is None else '[data-item="' + str(index) + '"]'))
        def stage(title):
            expect(page.locator('.sa-flow h3')).to_have_text(title)
        def start():
            action('module', 4)
            action('operation')
        def enter_items(scenario):
            field('referencia').fill('FICTICIO <b>EXEMPLO</b>')
            field('cenario').select_option(scenario)
            action('next')
            field('item',0).select_option('a')
            field('quantidade',0).fill('2')
        launcher = page.locator('.sa-launcher')
        launcher.click()
        stage('Escolha um módulo')
        expect(page.locator('[data-sa-flow=module]')).to_have_count(5)
        start()
        action('next')
        expect(page.locator('.sa-error')).to_contain_text('Preencha')
        enter_items('falha')
        action('addItem')
        field('item',1).select_option('b')
        field('quantidade',1).fill('3')
        page.locator('[data-sa-action=minimize]').click()
        launcher.click()
        expect(field('quantidade',1)).to_have_value('3')
        page.locator('[data-sa-action=expand]').click()
        expect(field('quantidade',1)).to_have_value('3')
        action('next')
        stage('Confira os dados fictícios')
        expect(page.locator('.sa-summary').first).to_contain_text('FICTICIO <b>EXEMPLO</b>')
        expect(page.locator('.sa-summary b')).to_have_count(0)
        action('confirm')
        stage('Simulação não concluída')
        action('review')
        action('edit')
        expect(field('referencia')).to_have_value('FICTICIO <b>EXEMPLO</b>')
        field('cenario').select_option('sucesso')
        action('next')
        expect(field('quantidade',1)).to_have_value('3')
        action('removeItem',1)
        action('next')
        action('confirm')
        stage('Simulação concluída')
        expect(page.locator('.sa-flow')).to_contain_text('Nenhum registro foi criado')
        action('new')
        start()
        field('referencia').fill('DESCARTAR')
        action('cancel')
        start()
        expect(field('referencia')).to_have_value('')
        field('referencia').fill('EMPRESA A')
        # Mudança de empresa pelo shell, inclusive com painel em tela completa.
        page.evaluate("document.querySelector('#companySelect').value='B'; document.querySelector('#companySelect').dispatchEvent(new Event('change'))")
        expect(launcher).to_be_visible()
        launcher.click()
        stage('Escolha um módulo')
        start()
        expect(field('referencia')).to_have_value('')
        field('referencia').fill('SESSAO ANTIGA')
        page.evaluate("authenticated=false; document.querySelector('#app').classList.add('hidden')")
        expect(launcher).to_be_hidden()
        page.evaluate("authenticated=true; document.querySelector('#app').classList.remove('hidden')")
        launcher.click()
        stage('Escolha um módulo')
        start()
        expect(field('referencia')).to_have_value('')
        assert not errors and not network, (errors, network)
        print(f'{width}x{height}: fluxo completo, erro/revisão, itens, isolamento e zero HTTP OK', flush=True)
        page.close()
    browser.close()
