// "Só o que pede atenção" (painel Camadas): com 2 ou mais camadas ligadas, o que está em dia some do mapa.
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-educacao.js', 'data-obras.js', 'data-frota.js',
  'data-coleta.js', 'data-medicamentos.js', 'data-transito.js', 'data-eventos.js', 'data-predios.js', 'data-risco.js',
  'data-habitacao.js', 'data-vigilancia.js', 'data-economia.js', 'store.js', 'contrato.js', 'mapa-logica.js', 'foco.js');
const ML = GC.mapaLogica;

// O que cada camada do mapa desenha (js/mapa/camada-*.js), com o mesmo campo de situação que ela lê.
const DESENHADO = {
  leitos: () => GC.leitos.resumo().unidades.map((x) => x.situacao),
  escolas: () => GC.educacao.resumo().escolas.map((x) => x.situacao),
  obras: () => GC.obras.resumo().obras.map((x) => x.situacao),
  frota: () => { const r = GC.frota.resumo(); return [...r.garagens, ...r.bases].map((b) => (b.disponibilidadePct >= 95 ? 'ok' : b.disponibilidadePct >= 85 ? 'atencao' : 'critica')); },
  linhas: () => GC.frota.resumo().linhas.map((x) => x.situacao),
  coleta: () => GC.coleta.resumo().rotas.map((x) => x.status),
  farmacias: () => GC.medicamentos.resumo().farmacias.map((x) => x.situacao),
  transito: () => GC.transito.resumo().pontos.map((x) => x.situacao),
  eventos: () => GC.eventos.resumo().eventos.map((x) => x.situacao),
  predios: () => GC.predios.resumo().predios.map((x) => x.situacao),
  ocupacoes: () => GC.habitacao.resumo().ocupacoes.map((x) => x.situacao),
  reurb: () => GC.habitacao.resumo().reurb.map((x) => x.situacao),
  vigilancia: () => GC.vigilancia.resumo().pontos.map((x) => x.classe),
  economia: () => GC.economia.resumo().bairros.map((x) => x.situacao),
  risco: () => GC.risco.resumo().areas.map((x) => x.nivel),
};

test('toda situação desenhada no mapa está classificada como em dia ou pedindo atenção', () => {
  assert.deepEqual(Object.keys(DESENHADO).sort(), Object.keys(ML.SITUACOES_PINO).sort());
  Object.entries(DESENHADO).forEach(([tipo, situacoes]) => {
    const { emDia, atencao } = ML.SITUACOES_PINO[tipo];
    const lista = situacoes();
    assert.ok(lista.length, `${tipo}: nada no mapa`);
    lista.forEach((s) => assert.ok(emDia.includes(s) || atencao.includes(s), `${tipo}: situação "${s}" sem classificação`));
    assert.equal(emDia.filter((s) => atencao.includes(s)).length, 0, `${tipo}: situação nas duas listas`);
  });
});

test('o vermelho nunca some: crítica, atrasada, paralisada e risco alto pedem atenção', () => {
  ['leitos', 'escolas', 'farmacias', 'transito', 'predios', 'vigilancia', 'linhas', 'frota'].forEach((t) => assert.equal(ML.emDia(t, 'critica'), false, t));
  assert.equal(ML.emDia('obras', 'paralisada'), false);
  assert.equal(ML.emDia('obras', 'atrasada'), false);
  assert.equal(ML.emDia('coleta', 'atrasada'), false);
  assert.equal(ML.emDia('risco', 'alto'), false);
  assert.equal(ML.emDia('leitos', 'ok'), true);
  assert.equal(ML.emDia('obras', 'concluida'), true);
  assert.equal(ML.emDia('desconhecido', 'ok'), false); // tipo sem regra: não some
});

test('o modo vale só com a preferência ligada e 2 ou mais camadas (a da IA não conta)', () => {
  assert.equal(ML.soAtencaoAtivo({ leitos: true }, true), false);
  assert.equal(ML.soAtencaoAtivo({ leitos: true, obras: true }, true), true);
  assert.equal(ML.soAtencaoAtivo({ leitos: true, obras: true }, false), false);
  assert.equal(ML.soAtencaoAtivo({ leitos: true, obras: false, conquistas: false }, true), false);
  assert.equal(ML.soAtencaoAtivo({ leitos: true, destaqueIA: true, calorIA: true, soAtencao: true }, true), false);
  assert.equal(ML.soAtencaoAtivo({ calorBO: true, conquistas: true }, true), true);
});

test('o filtro do que é desenhado esconde só as situações em dia', () => {
  assert.equal(ML.filtroAtencao('risco', 'nivel', false), null);
  assert.equal(JSON.stringify(ML.filtroAtencao('risco', 'nivel', true)), JSON.stringify(['!', ['in', ['get', 'nivel'], ['literal', ['baixo']]]]));
});

test('marcarEmDia põe e tira a classe do pino (a linha do tempo repinta)', () => {
  const classes = new Set();
  const el = { classList: { toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)) }, dataset: {} };
  ML.marcarEmDia(el, 'leitos', 'ok');
  assert.ok(classes.has('pino-em-dia'));
  assert.equal(el.dataset.nivel, 'ok');
  ML.marcarEmDia(el, 'leitos', 'critica');
  assert.ok(!classes.has('pino-em-dia'));
  assert.equal(el.dataset.nivel, 'critica'); // o selo por bairro pinta pela pior
});

test('a legenda avisa o modo e oferece "Mostrar tudo"', () => {
  assert.match(GC.htmlLegendaMapa([], {}, { leitos: true, obras: true, soAtencao: true }), /data-mostrar-tudo/);
  assert.doesNotMatch(GC.htmlLegendaMapa([], {}, { leitos: true }), /data-mostrar-tudo/);
});
