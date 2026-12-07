const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-educacao.js', 'data-transito.js');
const T = GC.data.transito;

test('cada ponto crítico fica dentro do seu bairro', () => {
  for (const x of T.pontos) {
    const b = GC.data.bairros.find((y) => y.id === x.bairroId);
    assert.ok(b, x.id);
    assert.ok(GC.transito.dentro([x.lat, x.lng], b.poligono), `${x.id} fora de ${b.id}`);
  }
});

test('dados coerentes: semestres somam os acidentes; mortes e atropelamentos cabem nos com vítima', () => {
  for (const x of T.pontos) {
    assert.equal(x.semestres[0] + x.semestres[1], x.comVitima + x.semVitima, x.id);
    assert.ok(x.mortes <= x.comVitima, x.id);
    assert.ok(x.atropelamentos <= x.comVitima, x.id);
  }
  assert.equal(new Set(T.pontos.map((x) => x.id)).size, T.pontos.length);
});

test('resumo: as contagens batem com a soma dos pontos', () => {
  const r = GC.transito.resumo();
  const soma = (f) => T.pontos.reduce((s, x) => s + f(x), 0);
  assert.equal(r.acidentes, soma((x) => x.comVitima + x.semVitima));
  assert.equal(r.comVitima + r.semVitima, r.acidentes);
  assert.equal(r.mortes, soma((x) => x.mortes));
  assert.equal(r.atropelamentos, soma((x) => x.atropelamentos));
  assert.equal(Object.values(r.porBairro).reduce((s, n) => s + n, 0), r.acidentes);
  assert.equal(r.tendencia.anterior + r.tendencia.atual, r.acidentes);
  assert.equal(r.piorBairroId, 'centro');
  // Ordem: críticos primeiro.
  const peso = { critica: 3, atencao: 2, ok: 1 };
  r.pontos.reduce((a, b) => { assert.ok(peso[a.situacao] >= peso[b.situacao]); return b; });
});

test('escola mais próxima a menos de 300 m e atropelamentos perto de escola em destaque', () => {
  const r = GC.transito.resumo();
  const por = (id) => r.pontos.find((x) => x.id === id);
  assert.equal(por('tr-aurora-matriz').escola.id, 'emef-centro');
  assert.equal(por('tr-palmeiras-ipe').escola.id, 'emef-vn'); // a Escola Vila Nova, não o CMEI (mais longe)
  assert.equal(por('tr-ponte-porto').escola, null);
  for (const x of r.pontos) if (x.escola) assert.ok(x.escola.distanciaM <= T.raioEscolaM, x.id);
  assert.deepEqual([...r.pertoEscola.map((x) => x.id)].sort(), ['tr-aurora-matriz', 'tr-brasil-acacias', 'tr-estrada-lagoa', 'tr-palmeiras-ipe']);
  assert.equal(r.atropelamentosPertoEscola, r.pertoEscola.reduce((s, x) => s + x.atropelamentos, 0));
  assert.match(por('tr-aurora-matriz').medida, /Agente de trânsito.*Escola Centro.*faixa elevada/);
  assert.match(por('tr-ponte-porto').medida, /radar/);
  assert.equal(por('tr-aurora-matriz').situacao, 'critica');
});

test('sem os dados da Educação, nenhum ponto tem escola (e nada quebra)', () => {
  const G = carregar('data.js', 'data-transito.js');
  const r = G.transito.resumo();
  assert.equal(r.pertoEscola.length, 0);
  assert.ok(r.pontos.every((x) => x.escola === null));
});

test('contagemCamada: total de pontos e os críticos em alerta', () => {
  const c = GC.transito.contagemCamada();
  assert.equal(c.total, T.pontos.length);
  assert.equal(c.alerta, GC.transito.resumo().criticos.length);
  assert.ok(c.alerta > 0 && c.alerta < c.total);
  assert.deepEqual([...c.rotulo], ['ponto crítico', 'pontos críticos']);
});

test('widget: vazio sem dados; com dados, itens que abrem a camada do trânsito', () => {
  const sem = carregar('contrato.js', 'data.js', 'visualizacoes.js');
  assert.equal(sem.conteudoWidget.transito({}, {}), '');
  const W = carregar('contrato.js', 'data.js', 'data-educacao.js', 'data-transito.js', 'visualizacoes.js');
  const w = W.WIDGETS.find((x) => x.id === 'transito');
  assert.equal(w.ordem, 65);
  const html = W.conteudoWidget.transito({}, {});
  assert.match(html, /data-camada="transito" data-id="tr-aurora-matriz"/);
  assert.match(html, /data-destaque="[a-z_,]+"/);
  for (const x of T.pontos) assert.ok(html.includes(`data-id="${x.id}"`), x.id);
});

test('Maia: perguntas de acidente e atropelamento vão para o tema do trânsito', () => {
  const M = carregar('data.js', 'data-educacao.js', 'data-transito.js', 'data-alertas.js', 'store.js', 'contrato.js', 'ia-roteiro.js');
  const ctx = () => ({ area: null, ocorrencias: M.criarStore(M.data).ocorrencias() });
  const tema = M.temasIA.find((t) => t.id === 'transito');
  for (const q of [tema.exemplo, 'Quantos atropelamentos perto de escolas?', 'Como está a segurança no trânsito?', 'Teve morte em acidente este ano?']) {
    const r = M.ia.perguntar(q, ctx());
    assert.equal(r.cenario, 'transito', q);
    assert.ok(r.texto.includes('acidentes'), q);
    // 'transito' entra em CAMADAS de js/contrato.js pelo coordenador; até lá, só a ação de camada falharia.
    assert.deepEqual([...M.validarResposta(r)].filter((e) => !/abrirCamada/.test(e)), [], q);
  }
  // Não rouba o trânsito (congestionamento) da mobilidade nem o crime da segurança.
  assert.equal(M.ia.perguntar('Onde está o trânsito crítico?', ctx()).cenario, 'mobilidade');
  assert.equal(M.ia.perguntar('Tem semáforo apagado?', ctx()).cenario, 'mobilidade');
  assert.equal(M.ia.perguntar('Como evoluiu a criminalidade?', ctx()).cenario, 'seguranca');
  assert.equal(M.ia.perguntar('Como está a frequência nas escolas?', ctx()).cenario, 'educacao');
});

test('Maia: sem os dados do trânsito, o tema fica de fora', () => {
  const M = carregar('data.js', 'data-alertas.js', 'store.js', 'contrato.js', 'ia-roteiro.js');
  assert.equal(M.temasIA.find((t) => t.id === 'transito').disponivel(), false);
});
