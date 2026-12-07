const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { carregar } = require('./helpers/carregar');

// Tamanho do painel (css/leitura.css, GC.ESCALAS_USO em js/uso.js): o painel abre com `zoom` de 0,9 no <html>,
// como o navegador em 90%. O `zoom` encolhe também vh/vw, então o CSS usa calc(N * var(--vh)) (tokens.css).

const RAIZ = path.join(__dirname, '..');
const UNIDADE_CRUA = /(?<![\w.-])\d*\.?\d+(dvh|svh|lvh|vh|vw)\b/;

function arquivosCss(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return arquivosCss(p);
    return e.name.endsWith('.css') ? [p] : [];
  });
}

test('nenhum CSS usa vh/vw crus (fora da definição em tokens.css)', () => {
  const ruins = [];
  arquivosCss(path.join(RAIZ, 'css')).forEach((p) => {
    fs.readFileSync(p, 'utf8').split('\n').forEach((linha, i) => {
      const semComentario = linha.replace(/\/\*.*?\*\//g, '');
      if (/^\s*@media/.test(semComentario)) return;
      if (UNIDADE_CRUA.test(semComentario)) ruins.push(`${path.relative(RAIZ, p)}:${i + 1}`);
    });
  });
  assert.deepEqual(ruins, [], 'use calc(N * var(--vh)) / var(--vw) no lugar de Nvh / Nvw');
});

test('tokens.css define as unidades com escala e leitura.css aplica o zoom compacto', () => {
  const tokens = fs.readFileSync(path.join(RAIZ, 'identidade-visual/tokens.css'), 'utf8');
  ['--vh', '--vw', '--dvh', '--svh'].forEach((v) => assert.match(tokens, new RegExp(`${v}: calc\\(1${v.slice(2)} / var\\(--escala-ui\\)\\)`)));
  const leitura = fs.readFileSync(path.join(RAIZ, 'css/leitura.css'), 'utf8');
  assert.match(leitura, /html:not\(\[data-escala="normal"\]\) \{ --escala-ui: 0\.9; zoom: var\(--escala-ui\); \}/);
});

test('preferência: compacto de fábrica, normal guardado, valor estranho descartado', () => {
  const GC = carregar({ cidade: 'media' }, 'icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js',
    'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
    'data-secretarias.js', 'data-gestao.js', 'data-usuarios.js', 'perfil.js', 'uso.js');
  assert.equal(GC.USO_FABRICA.escala, 'compacta');
  assert.equal(GC.ESCALAS_USO.compacta, 0.9);
  const uso = GC.criarUsoPainel({ agora: () => 1 });
  const prefeita = GC.data.usuarios.find((u) => u.perfil === 'prefeito' && !u.papel);
  assert.equal(uso.vale(prefeita).escala, 'compacta');
  uso.salvarPessoal(prefeita, { escala: 'normal' });
  assert.equal(uso.vale(prefeita).escala, 'normal');
  uso.salvarPessoal(prefeita, { escala: 'gigante' });
  assert.equal(uso.vale(prefeita).escala, 'compacta');
});
