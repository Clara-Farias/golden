const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Dica dos botões só de ícone (js/dica-botao.js): quem ganha a dica e o que ela diz.
const GC = carregar('dica-botao.js');
// O resultado vem de outro contexto (vm): compara pelo conteúdo.
const simples = (o) => JSON.parse(JSON.stringify(o));

test('só de ícone: sem texto visível, tirando contadores e selos', () => {
  assert.equal(GC.soIcone(''), true);
  assert.equal(GC.soIcone('  '), true);
  assert.equal(GC.soIcone('5'), true, 'selo de contagem');
  assert.equal(GC.soIcone(' 16 '), true);
  assert.equal(GC.soIcone('Filtros'), false);
  assert.equal(GC.soIcone('Contratos 5'), false);
});

test('a dica é o nome acessível; o atalho entre parênteses vira teclas', () => {
  assert.deepEqual(simples(GC.textoDicaBotao('Buscar', 'Buscar e agir (Ctrl K ou /)')), { texto: 'Buscar', teclas: ['Ctrl K', '/'] });
  assert.deepEqual(simples(GC.textoDicaBotao('', 'Fechar (Esc)')), { texto: 'Fechar', teclas: ['Esc'] });
  assert.deepEqual(simples(GC.textoDicaBotao('Fechar busca', 'Fechar (Esc)')), { texto: 'Fechar busca', teclas: ['Esc'] });
  assert.deepEqual(simples(GC.textoDicaBotao('Buscar', 'Buscar e agir (⌘K ou /)')), { texto: 'Buscar', teclas: ['⌘K', '/'] });
});

test('parêntese que não é atalho fica no texto', () => {
  assert.deepEqual(simples(GC.textoDicaBotao('Usar o tema noturno (sala de crise)', '')), { texto: 'Usar o tema noturno (sala de crise)', teclas: [] });
  assert.deepEqual(simples(GC.textoDicaBotao(null, 'Mais opções')), { texto: 'Mais opções', teclas: [] });
  assert.deepEqual(simples(GC.textoDicaBotao(null, null)), { texto: '', teclas: [] });
});
