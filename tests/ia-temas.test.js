const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Temas da Maia em js/ia/tema-*.js: cada um se registra em GC.temasIA.
const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'contrato.js', 'ia-roteiro.js');

test('temas com id e ordem únicos (a ordem decide o empate de palavras-chave)', () => {
  const ids = GC.temasIA.map((t) => t.id);
  const ordens = GC.temasIA.map((t) => t.ordem);
  assert.equal(new Set(ids).size, ids.length, 'id repetido');
  assert.equal(new Set(ordens).size, ordens.length, 'ordem repetida');
  assert.ok(ordens.every(Number.isFinite), 'ordem numérica');
});

test('todo tema tem palavras-chave, resposta e origem', () => {
  for (const t of GC.temasIA) {
    assert.ok(Array.isArray(t.chaves) && t.chaves.length, `${t.id}: chaves`);
    assert.equal(typeof t.responder, 'function', `${t.id}: responder`);
    assert.ok(t.origem && t.origem.fontes.length && t.origem.areas.length, `${t.id}: origem`);
  }
});
