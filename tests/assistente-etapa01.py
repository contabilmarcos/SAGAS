"""Teste isolado de interface; requer Playwright e Chromium, nunca a API do SAGAS."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
fixture = (ROOT / 'tests/assistente-etapa01.html').read_text(encoding='utf-8')
css = (ROOT / 'assistente/assistente.css').read_text(encoding='utf-8')
# Inserir os arquivos reais na fixture torna a execucao independente de rede.
html = fixture.replace('<link rel="stylesheet" href="../assistente/assistente.css">',
                       '<style>' + css + '</style>')
for path in ['assistente/motor-fluxos.js', 'assistente/fluxos/demonstracao.js', 'assistente/fluxos/notas-fiscais.js', 'assistente/fluxos/contabilidade.js',
             'assistente/api.js', 'assistente/permissoes.js',
             'assistente/interface-fluxos.js', 'assistente/assistente.js']:
    marker = '<script src="../' + path + '"></script>'
    assert html.count(marker) == 1, path
    html = html.replace(marker, '<script>' + (ROOT / path).read_text(encoding='utf-8') + '</script>')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    for width, height in [(1440, 900), (768, 1024), (390, 844), (320, 568), (844, 390)]:
        page = browser.new_page(viewport={'width': width, 'height': height})
        errors, network = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        def block(route):
            network.append(route.request.url)
            route.abort()
        page.route('http://**/*', block)
        page.route('https://**/*', block)
        page.set_content(html)
        page.wait_for_function('document.documentElement.dataset.result', timeout=10000)
        result = page.locator('#results').text_content()
        assert result == 'PASS: 28', (width, height, result)
        assert page.locator('html').get_attribute('data-result') == 'pass'
        page.locator('.sa-launcher').click()
        page.keyboard.press('Tab')
        assert page.locator('[data-sa-action=minimize]').evaluate('(e)=>e===document.activeElement')
        page.keyboard.press('Tab')
        page.keyboard.press('Enter')
        assert page.locator('#sa-dialog').evaluate('(e)=>e.matches(":modal")')
        page.keyboard.press('Escape')
        assert page.locator('.sa-launcher').evaluate('(e)=>e===document.activeElement')
        assert not errors and not network, (errors, network)
        print(f'{width}x{height}: {result}; teclado OK; sem erros ou requisicoes HTTP', flush=True)
        page.close()
    browser.close()
