const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Efeitos de vitrine (js/efeitos.js + css/efeitos.css; identidade-visual/proposta-v2.md §4).
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

test('efeitos: completos de fábrica e partes de um texto', () => {
  const GC = carregar('efeitos.js');
  const js = (v) => JSON.parse(JSON.stringify(v));
  assert.deepEqual(js(GC.NIVEIS_EFEITOS), ['completos', 'leves']);
  assert.equal(GC.efeitos.nivel(), 'completos');
  assert.equal(GC.efeitos.ativos(), true);
  // As palavras e os espaços entre elas, sem perder nada do texto.
  const p = js(GC.efeitos.partes('Bom dia,  Maria'));
  assert.deepEqual(p, ['Bom', ' ', 'dia,', '  ', 'Maria']);
  assert.equal(p.join(''), 'Bom dia,  Maria');
  assert.deepEqual(js(GC.efeitos.partes('')), []);
  // Sem documento (testes), texto() não faz nada e não quebra.
  assert.equal(GC.efeitos.texto(null), false);
});

test('efeitos no jeito de usar: completos de fábrica, leves pela pessoa, valor estranho não passa', () => {
  const GC = carregar({ cidade: 'media' }, 'data.js', 'data-usuarios.js', 'perfil.js', 'efeitos.js', 'uso.js');
  const uso = GC.criarUsoPainel({ agora: () => 1 });
  const u = GC.data.usuarios.find((x) => x.perfil === 'prefeito' && !x.papel);
  assert.equal(GC.USO_FABRICA.efeitos, 'completos');
  assert.equal(uso.vale(u).efeitos, 'completos');
  uso.salvarPessoal(u, { efeitos: 'leves' });
  assert.equal(uso.vale(u).efeitos, 'leves');
  assert.equal(uso.vale(u).origem.efeitos, 'pessoal');
  uso.salvarPessoal(u, { efeitos: 'brilhantes' });
  assert.notEqual(uso.vale(u).efeitos, 'brilhantes');
});

test('css/efeitos.css: tudo sob "completos" e sem pedido de menos movimento; nada no mapa nem na crise', () => {
  const css = ler('css/efeitos.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // Fora dos @media só pode haver o @property do ângulo.
  let prof = 0; let fora = '';
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (prof === 0) fora += c;
    if (c === '{') prof++;
    else if (c === '}') prof--;
  }
  const blocos = fora.split('}').map((s) => s.trim()).filter(Boolean).map((s) => s.split('{')[0].trim());
  blocos.forEach((b) => assert.ok(/^@property\b/.test(b) || /^@media \(prefers-reduced-motion: no-preference\)/.test(b), `fora do @media: ${b}`));
  // Toda regra dentro dos @media começa por html[data-efeitos="completos"] (ou é um @keyframes).
  const regras = [...css.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter((s) => s && !/^(from|to|\d+%|@property)/.test(s));
  regras.forEach((s) => s.split(/,(?![^(]*\))/).forEach((sel) => assert.ok(sel.trim().startsWith('html[data-efeitos="completos"]'), `seletor sem a escolha: ${sel.trim()}`)));
  // Vitrine só: nada de mapa, pino, popup, camada ou sala de crise.
  assert.doesNotMatch(css, /maplibre|#mapa|\.pino|popup|camada|crise|telao/);
});

test('index.html: efeitos.js no <head> antes da abertura e a folha por último', () => {
  const html = ler('index.html');
  const cab = html.slice(0, html.indexOf('</head>'));
  const i = (s) => cab.indexOf(s);
  assert.ok(i('js/personalizacao.js') > 0 && i('js/efeitos.js') > i('js/personalizacao.js'));
  const folhas = [...cab.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(folhas[folhas.length - 1], 'css/efeitos.css');
  assert.match(html, /GC\.efeitos\.abertura\(el\)/);
});

test('identidade v2 no Início: placas inclinam até 6°, a onda do clima e o palco ficam só nos efeitos completos', () => {
  const GC = carregar('efeitos.js');
  assert.equal(GC.efeitos.GRAUS_PLACA, 6);
  const css = ler('css/efeitos.css');
  ['.in-placa-num.ef-luz-on', '.in-onda', '.in-bolhas span', '.in-lt', '.in-48-barra', '.in-magnetico'].forEach((s) => assert.ok(css.includes(s), s));
  // O estado parado do Início v2 (css/inicio-base.css) não esconde nada nem anima: o movimento mora em efeitos.css.
  const base = ler('css/inicio-base.css');
  const v2 = base.slice(base.indexOf('Identidade v2 no Início'));
  assert.doesNotMatch(v2.replace(/\/\*[\s\S]*?\*\//g, ''), /animation\s*:/);
});
