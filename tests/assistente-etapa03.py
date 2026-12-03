"""Segurança do fluxo em Chromium, com API exclusivamente fictícia."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'tests/assistente-etapa01.html').read_text(encoding='utf-8').split('<script>\n(async () => {')[0]
html += """<script>
let authenticated=true;
const config={userId:'U',permissions:['payroll.read'],expire:()=>{authenticated=false;document.querySelector('#app').classList.add('hidden')}};
SAGAS_ASSISTENTE.mount(fixtureBridge(()=>authenticated,config));
document.querySelector('#app').classList.remove('hidden');
</script></body></html>"""
html=html.replace('<link rel="stylesheet" href="../assistente/assistente.css">','<style>'+(ROOT/'assistente/assistente.css').read_text()+'</style>')
for path in ['motor-fluxos.js','fluxos/demonstracao.js','fluxos/notas-fiscais.js','api.js','permissoes.js','interface-fluxos.js','assistente.js']:
    html=html.replace('<script src="../assistente/'+path+'"></script>','<script>'+(ROOT/'assistente'/path).read_text()+'</script>')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    network=[]
    def block(route):
        network.append(route.request.url)
        route.abort()
    page.route('http://**/*',block)
    page.route('https://**/*',block)
    page.set_content(html)
    launcher=page.locator('.sa-launcher')
    modules=page.locator('[data-sa-flow=module]')
    launcher.click()
    expect(modules).to_have_count(1)
    expect(modules).to_have_text('Gestão da Folha de Pagamento')
    expect(page.locator('.sa-flow')).to_contain_text('Empresa ativa: A - Empresa fictícia')
    modules.click()
    page.locator('[data-sa-flow=operation]').click()
    page.locator('[data-field=referencia]').fill('RASCUNHO FICTICIO')
    page.locator('[data-sa-action=minimize]').click()
    page.evaluate("config.permissions=[]")
    launcher.click()
    expect(page.locator('.sa-flow')).to_contain_text('Nenhuma demonstração autorizada')
    page.evaluate("config.permissions=['payroll.read']; window.dispatchEvent(new Event('focus'))")
    expect(modules).to_have_count(1)
    modules.click()
    page.locator('[data-sa-flow=operation]').click()
    expect(page.locator('[data-field=referencia]')).to_have_value('')
    page.locator('[data-field=referencia]').fill('USUARIO U')
    page.evaluate("config.userId='V'; window.dispatchEvent(new Event('focus'))")
    expect(launcher).to_be_visible()
    launcher.click()
    expect(modules).to_have_count(1)
    modules.click()
    page.locator('[data-sa-flow=operation]').click()
    expect(page.locator('[data-field=referencia]')).to_have_value('')
    # Revogar entre conferência e confirmação, sem recarregar a página.
    page.locator('[data-field=referencia]').fill('FICTICIO')
    page.locator('[data-field=cenario]').select_option('sucesso')
    page.locator('[data-sa-flow=next]').click()
    page.locator('[data-field=item]').select_option('a')
    page.locator('[data-field=quantidade]').fill('1')
    page.locator('[data-sa-flow=next]').click()
    expect(page.locator('.sa-flow h3')).to_have_text('Confira os dados fictícios')
    page.evaluate("config.permissions=[]")
    page.locator('[data-sa-flow=confirm]').click()
    expect(page.locator('.sa-flow')).to_contain_text('Nenhuma demonstração autorizada')
    expect(page.locator('.sa-summary')).to_have_count(0)
    # Falha de rede/servidor bloqueia e permite nova validação.
    page.evaluate("config.failure=503; window.dispatchEvent(new Event('focus'))")
    expect(page.locator('.sa-flow h3')).to_have_text('Acesso não disponível')
    page.evaluate("config.failure=0; config.permissions=['payroll.read']")
    page.locator('[data-sa-flow=retryAccess]').click()
    expect(modules).to_have_count(1)
    modules.click()
    page.locator('[data-sa-flow=operation]').click()
    expect(page.locator('[data-field=referencia]')).to_have_value('')
    page.evaluate("config.failure=401; window.dispatchEvent(new Event('focus'))")
    expect(launcher).to_be_hidden()
    assert not errors and not network,(errors,network)
    browser.close()
    print('Permissões, revogação, isolamento de usuário e expiração: OK')
