// Atalhos visíveis (js/atalhos.js): todo selo mostrado num botão está explicado no quadro.
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('atalhos.js');

test('cada selo de atalho está no quadro de atalhos', () => {
  const noQuadro = GC.LISTA_ATALHOS.map((a) => a.teclas.join(' '));
  GC.SELOS_ATALHO.forEach((s) => assert.ok(noQuadro.includes(s.tecla), `o selo "${s.tecla}" (${s.sel}) falta no quadro`));
});
