const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Desempenho do CSS. Um :has() preso a um pseudo-elemento (ex.: details:not(:has(> summary))::details-content) faz o
// Chrome recalcular o estilo da página inteira a cada elemento inserido em qualquer lugar: no Início, mais de 100 ms
// por mudança, e a troca de tela travava. Os menus "⋯" (summary só com ícone) saem do acordeão pela marca
// data-flutua no <details> (css/transicoes.css).

const RAIZ = path.join(__dirname, '..');

function arquivos(dir, ext) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name.startsWith('.') ? [] : arquivos(p, ext);
    return e.name.endsWith(ext) ? [p] : [];
  });
}

test('nenhum :has() junto de um pseudo-elemento no CSS', () => {
  const ruins = [];
  for (const f of [...arquivos(path.join(RAIZ, 'css'), '.css'), path.join(RAIZ, 'identidade-visual', 'tokens.css')]) {
    const css = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{/g)) {
      for (const sel of m[1].split(',')) {
        if (sel.includes(':has(') && /::[a-z-]+/.test(sel)) ruins.push(`${path.relative(RAIZ, f)}: ${sel.trim()}`);
      }
    }
  }
  assert.deepEqual(ruins, []);
});

test('todo <details> com summary só de ícone (aria-label) tem data-flutua', () => {
  const faltam = [];
  for (const f of [...arquivos(path.join(RAIZ, 'js'), '.js'), ...fs.readdirSync(RAIZ).filter((n) => n.endsWith('.html')).map((n) => path.join(RAIZ, n))]) {
    const txt = fs.readFileSync(f, 'utf8');
    for (const m of txt.matchAll(/<details\b([^>]*)>\s*<summary\b[^>]*\baria-label=/g)) {
      if (!/\bdata-flutua\b/.test(m[1])) faltam.push(`${path.relative(RAIZ, f)}: <details${m[1]}>`);
    }
  }
  assert.deepEqual(faltam, []);
});
