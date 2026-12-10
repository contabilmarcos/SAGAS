"""Segurança do fluxo em Chromium, com API exclusivamente fictícia."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'tests/assistente-etapa01.html').read_text(encoding='utf-8').split('<script>\n(async () => {')[0]
html += """<script>
let authenticated=true;
const config={userId:'U',permissions:['payroll.read'],expire:()=>{authenticated=false;document.querySelector('#app').classList.add('hidden')}};
// Capturar somente o intervalo de revalidação do shell (sem encurtar TTL).
let recheckTick=null, pauseAuth=false, waiters=[], permissionReads=0, tabState='visible';
const originalInterval=window.setInterval.bind(window);
window.setInterval=(fn,ms,...args)=>{
 if(ms===30000){recheckTick=fn;return 123;}
 return originalInterval(fn,ms,...args);
};
Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>tabState});
const setTab=state=>{tabState=state;document.dispatchEvent(new Event('visibilitychange'));};
const releaseAuth=()=>{pauseAuth=false;waiters.splice(0).forEach(resolve=>resolve());};
const bridge=fixtureBridge(()=>authenticated,config);
const base=bridge.request;
bridge.request=async(path,options)=>{
 if(path==='/api/auth/permissions'){
   permissionReads++;
   if(pauseAuth)await new Promise(resolve=>waiters.push(resolve));
 }
 return base(path,options);
};
SAGAS_ASSISTENTE.mount(bridge);
document.querySelector('#app').classList.remove('hidden');
</script></body></html>"""
html=html.replace('<link rel="stylesheet" href="../assistente/assistente.css">','<style>'+(ROOT/'assistente/assistente.css').read_text()+'</style>')
for path in ['motor-fluxos.js','fluxos/demonstracao.js','fluxos/notas-fiscais.js','fluxos/contabilidade.js','api.js','permissoes.js','interface-fluxos.js','assistente.js']:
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
    ref=page.locator('[data-field=referencia]')
    ref.fill('RASCUNHO FICTICIO')
    # A consulta de rotina não substitui o DOM nem tira o foco, inclusive
    # durante uma resposta deliberadamente lenta e eventos repetidos.
    ref.focus()
    page.evaluate("""() => {
      window.originalField=document.querySelector('[data-field=referencia]');
      originalField.setSelectionRange(3,3);
      pauseAuth=true;window.beforeReads=permissionReads;
      window.dispatchEvent(new Event('focus'));recheckTick();
    }""")
    page.wait_for_function('waiters.length === 1')
    assert page.evaluate('permissionReads === beforeReads + 1')
    expect(ref).to_have_value('RASCUNHO FICTICIO')
    expect(ref).to_be_focused()
    assert page.evaluate('originalField === document.activeElement && originalField.selectionStart === 3')
    page.keyboard.insert_text('X')
    expect(ref).to_have_value('RASXCUNHO FICTICIO')
    page.evaluate("async ()=>{releaseAuth();await new Promise(r=>setTimeout(r,0));}")
    assert page.evaluate('originalField === document.activeElement && originalField.selectionStart === 4')
    # Voltar de outra aba preserva o mesmo controle, mas consulta o servidor.
    page.evaluate("""() => {
      setTab('hidden');window.beforeReads=permissionReads;recheckTick();
      setTab('visible');window.dispatchEvent(new Event('focus'));
    }""")
    page.wait_for_function('permissionReads === beforeReads + 1')
    page.evaluate('()=>new Promise(r=>setTimeout(r,0))')
    assert page.evaluate('originalField === document.querySelector("[data-field=referencia]")')
    expect(ref).to_have_value('RASXCUNHO FICTICIO')
    # A primeira abertura e a reabertura sem autorização mantêm o bloqueio.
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
