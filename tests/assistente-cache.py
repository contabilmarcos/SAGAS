"""Regressão de cache HTTP real no Chromium, somente servidor local e dados fictícios."""
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
import os
import re
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
index = (ROOT / 'index.html').read_text(encoding='utf-8')
refs = re.findall(r'(?:src|href)="(assistente/[^"]+)"', index)
assert len(refs) == 8 and all(re.search(r'\?v=[0-9a-f]{20}$', r) for r in refs)
assert len({urlsplit(r).query for r in refs}) == 1
assets = {'/' + r: (ROOT / urlsplit(r).path).read_bytes() for r in refs}
fixture = (ROOT / 'tests/assistente-etapa01.html').read_text(encoding='utf-8')
fixture = fixture.split('<script>\n(async () => {')[0] + """<script>
SAGAS_ASSISTENTE.mount(fixtureBridge(() => true));
document.querySelector('#app').classList.remove('hidden');
</script></body></html>"""
for ref in refs:
    marker = '../' + urlsplit(ref).path
    assert fixture.count(marker + '"') == 1, marker
    fixture = fixture.replace(marker + '"', '/' + ref + '"')
# A versão antiga fictícia fica no cache sob as URLs sem query.
legacy = """<!doctype html><html><head>
<link rel="stylesheet" href="/assistente/assistente.css">
</head><body><script src="/assistente/assistente.js"></script>
<div id="legacy">Versão antiga fictícia</div></body></html>"""
hits = Counter()
old_shell = b'document.documentElement.dataset.shell = "legacy";'
old_css = b'#legacy { color: red; }'

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        hits[self.path] += 1
        if self.path in ('/legacy', '/legacy-again'):
            data, mime, cache = legacy.encode(), 'text/html; charset=utf-8', 'no-store'
        elif self.path == '/updated':
            data, mime, cache = fixture.encode(), 'text/html; charset=utf-8', 'no-store'
        elif self.path == '/assistente/assistente.js':
            data, mime, cache = old_shell, 'text/javascript', 'public, max-age=31536000, immutable'
        elif self.path == '/assistente/assistente.css':
            data, mime, cache = old_css, 'text/css', 'public, max-age=31536000, immutable'
        elif self.path in assets:
            data = assets[self.path]
            mime = 'text/css' if urlsplit(self.path).path.endswith('.css') else 'text/javascript'
            cache = 'public, max-age=31536000, immutable'
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Cache-Control', cache)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
thread = Thread(target=server.serve_forever, daemon=True)
thread.start()
origin = 'http://127.0.0.1:' + str(server.server_address[1])
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
        page = browser.new_page()
        errors, external = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda req: external.append(req.url) if not req.url.startswith(origin + '/') else None)
        # Não usar route(): a interceptação desativa o cache HTTP do navegador.
        page.goto(origin + '/legacy')
        expect(page.locator('html')).to_have_attribute('data-shell', 'legacy')
        expect(page.locator('#legacy')).to_have_css('color', 'rgb(255, 0, 0)')
        page.goto(origin + '/legacy-again')
        expect(page.locator('html')).to_have_attribute('data-shell', 'legacy')
        assert hits['/assistente/assistente.js'] == 1, hits
        assert hits['/assistente/assistente.css'] == 1, hits
        # Mesmo contexto e cache, mas novo HTML com URLs versionadas do index real.
        page.goto(origin + '/updated')
        page.locator('.sa-launcher').click()
        expect(page.locator('.sa-stage')).to_have_text('Etapa 04 · Lançamento de notas fiscais')
        expect(page.locator('[data-sa-flow=module]')).to_have_count(5)
        expect(page.locator('.sa-launcher')).to_be_hidden()
        assert all(hits[path] == 1 for path in assets), hits
        assert hits['/assistente/assistente.js'] == 1 and hits['/assistente/assistente.css'] == 1, hits
        assert not errors and not external, (errors, external)
        print('Cache HTTP aquecido confirmado: CSS/JS antigos reutilizados, 8 URLs novas carregadas e Etapa 04 aberta; sem erros ou HTTP externo.')
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    thread.join()
