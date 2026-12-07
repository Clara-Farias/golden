const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'data-risco.js', 'contrato.js', 'store.js', 'crise.js', 'resumo-dia.js');
GC.agora = () => 5_000_000_000;
const store = GC.criarStore(GC.data);
const risco = GC.risco.resumo(store.ocorrencias());
const base = () => ({ atencao: store.atencao().todas, tendencias: GC.data.tendencias, risco, gabinetesAtivos: [] });

test('quatro destaques: alertas, chuva, o que mais melhorou e o que mais piorou', () => {
  const r = GC.resumoDoDia(base());
  assert.deepEqual([...r.destaques.map((d) => d.tipo)], ['alertas', 'chuva', 'melhorou', 'piorou']);
  assert.match(r.destaques[2].rotulo, /Criminalidade/); // -9%: a maior variação boa
  assert.match(r.destaques[3].rotulo, /Alagamentos/); // +25%: a maior variação ruim
  assert.match(r.destaques[1].rotulo, /48 mm/);
});

test('decisões: as duas primeiras de "precisam de você", na mesma ordem', () => {
  const r = GC.resumoDoDia(base());
  const todas = store.atencao().todas;
  assert.equal(r.totalDecisoes, todas.length);
  assert.deepEqual([...r.decisoes.map((d) => d.id)], [...todas.slice(0, 2).map((o) => o.id)]);
  assert.ok(r.decisoes.every((d) => d.acoes.length > 0));
});

test('filtro de secretaria vale para melhorou/piorou', () => {
  const r = GC.resumoDoDia(Object.assign(base(), { areas: ['saude'] }));
  assert.match(r.destaques.find((d) => d.tipo === 'melhorou').rotulo, /vacinal/);
  assert.match(r.destaques.find((d) => d.tipo === 'piorou').rotulo, /espera/);
  assert.equal(r.escopo, 'Saúde');
});

test('sem alertas, o destaque diz que está tudo encaminhado', () => {
  const r = GC.resumoDoDia(Object.assign(base(), { atencao: [] }));
  assert.equal(r.destaques[0].tom, 'ok');
  assert.equal(r.decisoes.length, 0);
});

test('gabinete: sugere o preventivo; com um aberto, mostra o ativo com o progresso', () => {
  assert.equal(GC.resumoDoDia(base()).gabinete.tipo, 'sugerido');
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(store.buscar('oc-01'));
  gab.avancarTarefa(g.id, 't1');
  gab.avancarTarefa(g.id, 't1');
  const r = GC.resumoDoDia(Object.assign(base(), { gabinetesAtivos: gab.ativos() }));
  assert.equal(r.gabinete.tipo, 'ativo');
  assert.equal(r.gabinete.id, g.id);
  assert.match(r.gabinete.detalhe, /^1\/4 demandas/);
});

test('recorte por bairro: escopo com o nome do bairro e críticos contados entre os que precisam de você', () => {
  const o = store.atencao().todas[0];
  const doBairro = store.atencao([], [o.bairroId]).todas;
  const r = GC.resumoDoDia(Object.assign(base(), { atencao: doBairro, bairros: [o.bairroId] }));
  assert.equal(r.totalDecisoes, doBairro.length);
  assert.equal(r.escopo, GC.data.bairros.find((b) => b.id === o.bairroId).nome);
  assert.match(r.destaques[0].detalhe, /de urgência alta/);
});

test('uma porta de entrada: ao abrir o painel, um cartão da doca só (ou nenhum)', () => {
  const agora = 10 * 3600000;
  const h = (x) => agora - x * 3600000;
  const e = (o) => GC.cartaoDeEntrada(Object.assign({ agora, ausenciaMin: 30 }, o));
  // Prefeito na primeira visita: o Resumo do dia (antes, as 44 "novas" das últimas 8 h cobriam o mapa).
  assert.equal(e({ visao: 'cidade', visitaAnteriorEm: null, novidades: 44 }), 'resumo');
  // Voltou depois de horas, com novidade: o que mudou enquanto esteve fora.
  assert.equal(e({ visao: 'cidade', visitaAnteriorEm: h(3), novidades: 5 }), 'desde');
  // Voltou há pouco, ou fora sem novidade: o Resumo do dia.
  assert.equal(e({ visao: 'cidade', visitaAnteriorEm: agora - 5 * 60000, novidades: 5 }), 'resumo');
  assert.equal(e({ visao: 'cidade', visitaAnteriorEm: h(3), novidades: 0 }), 'resumo');
  // Secretário: a caixa tem a vez; sem caixa, só as novidades de quem ficou fora.
  assert.equal(e({ visao: 'pasta', caixaTotal: 2, visitaAnteriorEm: h(3), novidades: 5 }), 'resumo');
  assert.equal(e({ visao: 'pasta', caixaTotal: 0, visitaAnteriorEm: h(3), novidades: 5 }), 'desde');
  assert.equal(e({ visao: 'pasta', caixaTotal: 0, visitaAnteriorEm: null, novidades: 5 }), null);
  // Modo resumido: sempre o Resumo do dia.
  assert.equal(e({ visao: 'cidade', resumido: true, visitaAnteriorEm: h(3), novidades: 5 }), 'resumo');
  // Modos sem mapa: a porta é a tela Início; nada abre por cima do mapa escondido.
  assert.equal(e({ modo: 'cartoes', visao: 'cidade', visitaAnteriorEm: h(3), novidades: 5 }), null);
  assert.equal(e({ modo: 'lista', resumido: true, visao: 'pasta', caixaTotal: 3 }), null);
  assert.equal(e({ visao: 'portal' }), null);
});

test('"N precisam de você": a mesma conta e a mesma frase no botão Alertas, no Resumo do dia e no Início', () => {
  const t = GC.textoPrecisamDeVoce;
  assert.deepEqual({ ...t(16, 0, 7) }, { total: 16, rotulo: '16 precisam de você', detalhe: '16 ocorrências, 7 delas de urgência alta' });
  assert.equal(t(16, 2, 7).rotulo, '18 precisam de você', 'as cobranças entram, como no botão Alertas');
  assert.equal(t(16, 2, 7).detalhe, '16 ocorrências (7 delas de urgência alta) e 2 cobranças');
  assert.equal(t(0, 1).detalhe, '1 cobrança esperando você');
  assert.equal(t(3, 0, 1).detalhe, '3 ocorrências, 1 de urgência alta');
  assert.equal(t(3, 0, 0).detalhe, '3 ocorrências, nenhuma delas de urgência alta');
  assert.deepEqual({ ...t(0, 0, 0) }, { total: 0, rotulo: 'Nada precisa de você', detalhe: 'tudo encaminhado' });
  // O Resumo do dia usa a mesma conta (com as cobranças que esperam quem vê).
  const r = GC.resumoDoDia(Object.assign(base(), { cobrancas: 2 }));
  assert.equal(r.destaques[0].rotulo, `${store.atencao().todas.length + 2} precisam de você`);
});
