import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { releaseVersion, versionedHtml } from '../scripts/versionar-assistente.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'sagas-cache-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'assistente', 'fluxos'), { recursive: true });
  writeFileSync(join(root, 'assistente', 'assistente.js'), 'const version = 1;\n');
  writeFileSync(join(root, 'assistente', 'assistente.css'), 'body { color: red; }\n');
  return root;
}

test('mesma versão para conteúdo idêntico; qualquer alteração invalida o conjunto', t => {
  const root = fixture(t);
  const first = releaseVersion(root);
  assert.match(first, /^[0-9a-f]{20}$/);
  assert.equal(releaseVersion(root), first);
  writeFileSync(join(root, 'assistente', 'assistente.css'), 'body { color: blue; }\n');
  const second = releaseVersion(root);
  assert.notEqual(second, first);
  writeFileSync(join(root, 'assistente', 'fluxos', 'novo.js'), 'const demo = true;\n');
  assert.notEqual(releaseVersion(root), second);
});

test('versiona apenas URLs do assistente, preserva ERP e é idempotente', t => {
  const root = fixture(t);
  const html = '<link rel="stylesheet" href="assistente/assistente.css"><script src="erp.js"></script><script src="assistente/assistente.js?v=antiga"></script>';
  const v = releaseVersion(root);
  const updated = versionedHtml(html, v, root);
  assert.equal(updated, '<link rel="stylesheet" href="assistente/assistente.css?v=' + v +
    '"><script src="erp.js"></script><script src="assistente/assistente.js?v=' + v + '"></script>');
  assert.equal(versionedHtml(updated, v, root), updated);
  assert.throws(() => versionedHtml(html + '<script src="assistente/ausente.js"></script>', v, root));
  assert.throws(() => versionedHtml(html + '<script src="assistente/assistente.js"></script>', v, root));
});

test('index real corresponde à versão calculada e não contém URLs antigas do assistente', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const version = releaseVersion();
  assert.equal(versionedHtml(html, version), html);
  const refs = [...html.matchAll(/(?:src|href)="(assistente\/[^"]+)"/g)];
  assert.equal(refs.length, 5);
  for (const [,ref] of refs) assert.ok(ref.endsWith('?v=' + version), ref);
});
