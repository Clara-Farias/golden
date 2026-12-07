const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Lançador "Todas as funções" (js/lancador.js): o que aparece sem busca e o que a busca acha.
const GC = carregar('lancador.js');
// O resultado vem de outro contexto (vm): compara pelo conteúdo.
const nomes = (grupos) => JSON.parse(JSON.stringify(grupos.flatMap((g) => g.itens.map((i) => i.nome))));

const ITENS = [
  { id: 'trilho:orcamento', nome: 'Finanças', desc: 'Execução e remanejamentos', busca: 'Orçamento', grupo: 'Gestão', soBusca: true, noMenu: true },
  { id: 'trilho:secretaria', nome: 'Secretaria', desc: 'A página da pasta', grupo: 'Gestão', soBusca: false },
  { id: 'tela:contratos', nome: 'Contratos', desc: 'Vencimentos e SLA', grupo: 'Gestão' },
  { id: 'conta:btn-tema', nome: 'Tema noturno', desc: 'Claro ou escuro neste aparelho', grupo: 'Conta', soBusca: true },
];

test('sem busca: o que já está no menu e as opções da conta ficam de fora', () => {
  const g = GC.agruparLancador(ITENS, '');
  assert.deepEqual(nomes(g), ['Secretaria', 'Contratos'], 'o destino que não coube na barra do celular aparece');
  assert.ok(!g.some((x) => x.grupo === 'Conta'), 'grupo sem item à vista some');
});

test('a busca acha os destinos do trilho (também pelo nome longo) e as opções da conta', () => {
  assert.deepEqual(nomes(GC.agruparLancador(ITENS, 'orcamento')), ['Finanças']);
  assert.deepEqual(nomes(GC.agruparLancador(ITENS, 'finanças')), ['Finanças']);
  assert.deepEqual(nomes(GC.agruparLancador(ITENS, 'tema')), ['Tema noturno']);
  assert.deepEqual(nomes(GC.agruparLancador(ITENS, 'xyz')), []);
});

test('Conta é o último grupo', () => {
  assert.equal(GC.GRUPOS_LANCADOR[GC.GRUPOS_LANCADOR.length - 1], 'Conta');
});
