const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Casca da tela do cruzamento na v2 (js/tela-cruzamento.js): as partes puras (frase, medidor, "Por onde começar",
// texto da Maia, nomes dos grupos e ícones). O motor (js/cruzamento.js) tem os testes dele em cruzamento.test.js.
const GC = carregar({ cidade: 'media' }, 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'contrato.js', 'icones.js', 'cruzamento.js', 'tela-cruzamento.js');
const T = GC.cruzamentoTela;
const ctx = { ocorrencias: GC.criarStore(GC.data).ocorrencias() };

test('medidor: 21 segmentos, acende do meio até o ρ, nos dois sentidos', () => {
  const zero = T.medidor(0);
  assert.equal(zero.length, 21);
  assert.equal(zero.filter((s) => s.on).length, 0);
  assert.ok(zero[10].meio);
  const um = T.medidor(1);
  assert.deepEqual([...um.filter((s) => s.on).map((s) => s.i)], [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.ok(um[20].ponta && um[20].altura === 100);
  const menos = T.medidor(-0.5);
  assert.deepEqual([...menos.filter((s) => s.on).map((s) => s.i)], [5, 6, 7, 8, 9]);
  assert.equal(T.medidor(null).filter((s) => s.on || s.ponta).length, 0, 'sem medida, nada acende');
});

test('frase: força em destaque e o sentido para quem decide', () => {
  const r = GC.cruzamento.cruzar('bos', 'casos_infraestrutura', ctx);
  const f = T.frase(r);
  assert.equal(f.destaque, 'forte');
  assert.match(`${f.antes}${f.destaque}${f.depois}`, /^Relação forte: sobem juntos\.$/);
  assert.match(f.sub, /também tende a estar/);
  // Satisfação (ruim baixa) com abertas (ruim alta): mesmo que a relação seja inversa, "pioram juntos".
  const s = GC.cruzamento.cruzar('satisfacao', 'abertas', ctx);
  if (s.forca.sentido === 'inversa') assert.match(T.frase(s).sub, /também tende a estar/);
});

test('"Por onde começar": os 5 mais altos nos dois, na ordem do motor, com as barras pelo valor', () => {
  const r = GC.cruzamento.cruzar('bos', 'casos_infraestrutura', ctx);
  const top = T.porOndeComecar(r);
  assert.equal(top.length, 5);
  for (let i = 1; i < top.length; i++) assert.ok(top[i - 1].p.peso >= top[i].p.peso);
  assert.equal(top[0].p.id, r.grupos.ambos[0].id, 'o primeiro é o primeiro de "Piores nos dois"');
  top.forEach((x) => assert.ok(x.barraA > 0 && x.barraA <= 100 && x.barraB > 0 && x.barraB <= 100));
  // Proporcional ao valor: 100% é o maior da cidade, e o comprimento acompanha o número.
  const maxA = Math.max(...r.pontos.map((p) => p.a));
  top.forEach((x) => assert.equal(x.barraA, Math.max(1, Math.round((x.p.a / maxA) * 100))));
});

test('Maia: o número de bairros piores nos dois e os dois primeiros, nomes escapados', () => {
  const r = GC.cruzamento.cruzar('bos', 'casos_infraestrutura', ctx);
  const t = T.textoMaia(r);
  assert.match(t, new RegExp(`<b>${r.grupos.ambos.length} bairros</b> estão piores nos dois`));
  assert.ok(t.includes(GC.escaparHtml(r.grupos.ambos[0].nome)));
  assert.match(t, /ρ = 0,\d+/);
});

test('grupos: nomes da v2 numa fonte só (tela = mapa = planilha), com o indicador escrito; ícone de todo indicador vem do Tabler', () => {
  const r = GC.cruzamento.cruzar('bos', 'casos_infraestrutura', ctx);
  assert.deepEqual({ ...T.nomesGrupos(r) }, { ambos: 'Piores nos dois', soA: 'Só no A (B.O.s)', soB: 'Só no B (casos de Infraestrutura)', nenhum: 'Bem nos dois' });
  assert.deepEqual({ ...T.nomesGrupos(r, true) }, { ambos: 'Piores nos dois', soA: 'Só no A', soB: 'Só no B', nenhum: 'Bem nos dois' });
  assert.deepEqual({ ...T.nomesGrupos(r) }, { ...GC.cruzamento.mapa(r).rotulos }, 'a tela e o mapa principal dizem o mesmo');
  for (const i of GC.cruzamento.indicadores({ id: 'prefeito' })) assert.match(T.iconeIndicador(i), /^[a-z0-9-]+$/, i.id);
});
