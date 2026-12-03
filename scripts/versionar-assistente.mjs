/* Versiona somente os recursos estáticos do Assistente; sem dependências externas. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const isAsset = path => /\.(?:js|mjs|css)$/.test(path);
// Mesmo formato de hash de blob Git; não depende de histórico, timestamp ou ambiente.
const blobHash = bytes => createHash('sha1')
  .update('blob ' + bytes.length + '\0').update(bytes).digest('hex');

function listAssets(dir, base) {
  return readdirSync(resolve(base, dir), { withFileTypes: true }).flatMap(entry => {
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) return listAssets(path, base);
    return entry.isFile() && isAsset(path) ? [path] : [];
  });
}

export function releaseVersion(base = root) {
  const paths = listAssets('assistente', base).sort();
  if (!paths.length) throw Error('Nenhum recurso do Assistente encontrado.');
  const manifest = paths.map(path => path + '\t' +
    blobHash(readFileSync(resolve(base, path))) + '\n').join('');
  return blobHash(Buffer.from(manifest, 'utf8')).slice(0, 20);
}

export function versionedHtml(html, version, base = root) {
  const paths = new Set(listAssets('assistente', base));
  const seen = new Set();
  // Somente referências estáticas do Assistente; não reescrever o ERP.
  const updated = html.replace(/((?:href|src)=")(assistente\/[a-zA-Z0-9/_-]+\.(?:js|mjs|css))(?:\?v=[^"]*)?(")/g,
    (_match, prefix, path, suffix) => {
      if (!paths.has(path)) throw Error('Recurso inexistente: ' + path);
      if (seen.has(path)) throw Error('Referência duplicada: ' + path);
      seen.add(path);
      return prefix + path + '?v=' + version + suffix;
    });
  if (!seen.size) throw Error('Nenhuma referência estática do Assistente.');
  return updated;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  if (!['--write', '--check'].includes(mode)) throw Error('Use --write ou --check.');
  const path = resolve(root, 'index.html');
  const html = readFileSync(path, 'utf8');
  const version = releaseVersion();
  const updated = versionedHtml(html, version);
  if (mode === '--write') {
    if (html !== updated) writeFileSync(path, updated, 'utf8');
  } else if (html !== updated) {
    throw Error('Versão desatualizada. Execute node scripts/versionar-assistente.mjs --write e inclua o index.html no commit.');
  }
  console.log('Versão do Assistente: ' + version);
}
