const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Expandir para a tela inteira (js/expandir.js): escolha por grupo e o botão que a mostra.
const GC = carregar('expandir.js');

test('cada grupo guarda a própria escolha', () => {
  assert.equal(GC.expandir.ligado('alertas'), false, 'de fábrica, recolhida');
  assert.equal(GC.expandir.alternar('alertas'), true);
  assert.equal(GC.expandir.ligado('alertas'), true);
  assert.equal(GC.expandir.ligado('maia'), false, 'a Maia não muda junto');
  GC.expandir.marcar('alertas', false);
  assert.equal(GC.expandir.ligado('alertas'), false);
});

test('o botão diz o que o clique faz', () => {
  assert.match(GC.expandir.html('tela'), /data-expandir="tela" aria-pressed="false" title="Expandir para a tela inteira"/);
  GC.expandir.marcar('tela', true);
  assert.match(GC.expandir.html('tela', 'x'), /class="btn-expandir x".*aria-pressed="true" title="Recolher"/);
  GC.expandir.marcar('tela', false);
});
