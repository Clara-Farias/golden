const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Grandes eventos (js/data-eventos.js), o widget (js/widgets/eventos.js) e o tema da Maia (js/ia/tema-eventos.js).
const DADOS = ['data.js', 'data-frota.js', 'data-sazonal.js', 'data-eventos.js'];
const GC = carregar(...DADOS);
const r = GC.eventos.resumo();
const ev = (id) => r.eventos.find((e) => e.id === id);

test('cada evento fica dentro do seu bairro', () => {
  assert.ok(r.eventos.length >= 5);
  for (const e of r.eventos) {
    const b = GC.data.bairros.find((x) => x.id === e.local.bairroId);
    assert.ok(b, e.id);
    assert.equal(e.bairroId, b.id, e.id);
    assert.ok(GC.eventos.dentro([e.lat, e.lng], b.poligono), `${e.id}: fora de ${b.id}`);
  }
});

test('situação pela data: realizados, em andamento hoje e próximos', () => {
  assert.equal(ev('ev-festival-porto').status, 'realizado');
  assert.equal(ev('ev-show-aniversario').status, 'em_andamento');
  assert.equal(ev('ev-expo').status, 'em_andamento');
  assert.equal(ev('ev-expo').diaAtual, 3);
  assert.equal(ev('ev-final-campeonato').status, 'proximo');
  assert.equal(ev('ev-final-campeonato').faltamDias, 3);
  // Amanhã (o relógio desloca as datas junto com o hoje; aqui o dia passa direto ao resumo): o show já foi.
  const depois = GC.eventos.resumo('2026-11-06');
  assert.equal(depois.eventos.find((e) => e.id === 'ev-show-aniversario').status, 'realizado');
});

test('público real só em quem já aconteceu ou está acontecendo; desvio contra o previsto comparável', () => {
  for (const e of r.proximos) assert.equal(e.desvioPct, null, e.id);
  assert.equal(ev('ev-festival-porto').desvioPct, 43);
  assert.equal(ev('ev-festival-porto').lotado, true);
  // Expo: 6 dias, 3 passados → compara com metade do previsto.
  assert.equal(ev('ev-expo').previstoComparavel, 18000);
  assert.equal(ev('ev-expo').desvioPct, -17);
  assert.equal(ev('ev-show-aniversario').desvioPct, 24);
});

test('plano por frente: pronto, pendente e atrasado', () => {
  const final = ev('ev-final-campeonato');
  assert.deepEqual([...final.frentes].map((f) => [f.id, f.situacao]), [['mobilidade', 'pronto'], ['saude', 'pendente'], ['limpeza', 'pendente'], ['seguranca', 'atrasado']]);
  assert.equal(final.plano, 'atrasado');
  // Evento em andamento com frente não pronta: atrasada.
  assert.equal(ev('ev-show-aniversario').frentes.find((f) => f.id === 'saude').situacao, 'atrasado');
  assert.equal(ev('ev-natal-iluminado').plano, 'pendente');
  // Realizado: tudo feito, com o feito por frente.
  const fest = ev('ev-festival-porto');
  assert.ok(fest.frentes.every((f) => f.feito && f.situacao === 'pronto'));
  assert.equal(fest.limpezaAtrasou, true);
  assert.equal(ev('ev-maratona').limpezaAtrasou, false);
  // As frentes são das secretarias existentes.
  for (const e of r.eventos) for (const f of e.frentes) assert.ok(GC.data.areas.some((a) => a.id === f.area), f.area);
});

test('linhas reforçadas existem na frota; temporada alinhada ao calendário sazonal', () => {
  const ids = GC.data.frota.linhas.map((l) => l.id);
  for (const e of r.eventos) for (const l of e.linhas) assert.ok(ids.includes(l.id), `${e.id}: linha ${l.id}`);
  assert.match(ev('ev-show-aniversario').linhas[0].nome, /^Linha 101/);
  assert.equal(ev('ev-reveillon').temporadaNome, 'Movimento de fim de ano');
  // Sem a frota, a linha fica só com o número.
  const sem = carregar('data.js', 'data-eventos.js').eventos.resumo();
  assert.equal(sem.eventos.find((e) => e.id === 'ev-expo').linhas[0].nome, 'Linha 105');
});

test('resumo coerente e contagem da camada', () => {
  assert.equal(r.emAndamento.length + r.proximos.length + r.realizados.length, r.eventos.length);
  assert.equal(r.publicoPrevistoProximos, r.proximos.reduce((s, e) => s + e.publicoPrevisto, 0));
  assert.deepEqual([...r.planosAtrasados.map((e) => e.id)].sort(), ['ev-final-campeonato', 'ev-show-aniversario']);
  assert.deepEqual([...r.atencao.map((e) => e.id)].sort(), ['ev-final-campeonato', 'ev-show-aniversario']);
  const c = GC.eventos.contagemCamada();
  assert.equal(c.total, r.eventos.length);
  assert.equal(c.alerta, r.atencao.length);
  assert.deepEqual([...c.rotulo], ['evento', 'eventos']);
  // Fora da janela (mais de 14 dias depois do fim) o evento sai do resumo.
  const longe = GC.eventos.resumo('2026-11-20');
  assert.ok(!longe.eventos.some((e) => e.id === 'ev-maratona'));
});

test('widget: vazio sem dados; com dados, itens abrem o evento no mapa', () => {
  const sem = carregar('contrato.js', 'data.js', 'visualizacoes.js');
  assert.equal(sem.conteudoWidget.eventos({}), '');
  const W = carregar('contrato.js', ...DADOS, 'visualizacoes.js');
  const html = W.conteudoWidget.eventos({});
  assert.match(html, /data-camada="eventos" data-id="ev-show-aniversario"/);
  assert.match(html, /\+43%/);
  assert.doesNotMatch(html, /data-destaque/);
});

test('Maia: perguntas de eventos vão para o tema de eventos; as dos outros temas continuam lá', () => {
  const M = carregar(...DADOS, 'data-alertas.js', 'data-obras.js', 'store.js', 'contrato.js', 'ia-roteiro.js');
  const store = M.criarStore(M.data);
  M.storeAtual = store;
  const perguntar = (q) => M.ia.perguntar(q, { ocorrencias: store.ocorrencias(), memoria: [] });
  const tema = M.temasIA.find((t) => t.id === 'eventos');
  assert.equal(tema.ordem, 195);
  const geral = perguntar(tema.exemplo);
  assert.equal(geral.cenario, 'eventos');
  // A única falha aceita é a da camada 'eventos', até ela entrar em CAMADAS de js/contrato.js.
  assert.deepEqual([...M.validarResposta(geral).filter((e) => !/abrirCamada/.test(e))], []);
  assert.match(geral.texto, /Show do aniversário da cidade/);
  assert.ok(geral.acoes.some((a) => a.tipo === 'abrirCamada' && a.payload.camada === 'eventos'));
  const fest = perguntar('Quantas pessoas vieram no festival?');
  assert.equal(fest.cenario, 'eventos');
  assert.match(fest.texto, /^Festival Gastronômico do Porto/);
  assert.match(fest.texto, /\+43%/);
  assert.match(perguntar('Tem SAMU de prontidão na final do campeonato?').texto, /^Final do Campeonato Municipal/);
  assert.match(perguntar('Quantos ônibus extras para o réveillon?').texto, /^Réveillon na Lagoa/);
  // Não rouba dos outros temas.
  assert.equal(perguntar('O que preparar para o fim de ano?').cenario, 'sazonal');
  assert.equal(perguntar('Quais obras estão atrasadas?').cenario, 'obras');
  assert.notEqual(perguntar('Como estão os ônibus?').cenario, 'eventos');
});
