const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-risco.js', 'data-habitacao.js');
const D = GC.data.habitacao;
const r = GC.habitacao.resumo();
const bairro = (id) => GC.data.bairros.find((b) => b.id === id);
const ocup = (id) => r.ocupacoes.find((x) => x.id === id);

test('ocupações e núcleos de REURB ficam dentro do seu bairro', () => {
  for (const x of [...D.ocupacoes, ...D.reurb]) {
    const b = bairro(x.bairroId);
    assert.ok(b, x.id);
    assert.ok(GC.risco.dentro([x.lat, x.lng], b.poligono), `${x.id}: fora de ${b.id}`);
    assert.ok(Number.isFinite(x.lat) && Number.isFinite(x.lng), x.id);
  }
  const ids = [...D.ocupacoes, ...D.reurb].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, 'id repetido');
});

test('área de risco calculada na hora pelos polígonos da Defesa Civil', () => {
  assert.deepEqual([...r.emRisco.map((x) => x.id)].sort(), ['ocup-beira-lagoa', 'ocup-corrego', 'ocup-encosta', 'ocup-morro']);
  assert.equal(ocup('ocup-encosta').areaRisco.id, 'encosta-serra');
  assert.equal(ocup('ocup-encosta').areaRisco.tipo, 'deslizamento');
  assert.equal(ocup('ocup-morro').areaRisco.nivel, 'alto');
  assert.equal(ocup('ocup-trilhos').emRisco, false);
  for (const x of r.emRisco) assert.equal(x.situacao, 'critica', x.id);
  // Nenhum núcleo de REURB fica em área de risco (lá o caminho é o reassentamento).
  assert.ok(r.reurb.every((n) => !n.emRisco));
  // Sem o módulo de risco, ninguém está em área de risco (e nada quebra).
  const semRisco = carregar('data.js', 'data-habitacao.js').habitacao.resumo();
  assert.equal(semRisco.emRisco.length, 0);
  assert.equal(semRisco.familiasEmRisco, 0);
});

test('situação: em risco primeiro, depois as que crescem (recente ou +25% em 12 meses)', () => {
  assert.equal(r.ocupacoes[0].situacao, 'critica');
  assert.equal(ocup('ocup-acacias').situacao, 'atencao');
  assert.equal(ocup('ocup-acacias').recente, true);
  assert.equal(ocup('ocup-esperanca').situacao, 'atencao');
  assert.ok(ocup('ocup-esperanca').crescimentoPct >= D.limite.crescimentoAtencao);
  assert.equal(ocup('ocup-porto-velho').situacao, 'ok');
  assert.deepEqual([...r.crescendo.map((x) => x.id)].sort(), ['ocup-acacias', 'ocup-esperanca']);
  const ordem = { critica: 0, atencao: 1, ok: 2 };
  r.ocupacoes.reduce((a, b) => { assert.ok(ordem[a.situacao] <= ordem[b.situacao]); return b; });
});

test('resumo coerente: as contagens batem com os dados', () => {
  assert.equal(r.familiasIrregulares, D.ocupacoes.reduce((s, x) => s + x.familias, 0));
  assert.equal(r.familiasEmRisco, r.emRisco.reduce((s, x) => s + x.familias, 0));
  assert.equal(r.familiasEmRisco, 145);
  assert.equal(r.filaTotal, D.fila.reduce((s, l) => s + l.inscritas, 0));
  assert.equal(r.prioridades.areaRisco, 81);
  assert.equal(r.emRiscoForaDaFila, 145 - 81);
  // Inscritas com prioridade de área de risco nunca passam das famílias em risco do bairro.
  for (const l of r.fila) assert.ok(l.prioridades.areaRisco <= l.familiasEmRisco, l.bairroId);
  assert.equal(r.fila.length, GC.data.bairros.length);
  r.fila.reduce((a, b) => { assert.ok(a.esperaMeses >= b.esperaMeses); return b; });
  assert.ok(r.esperaMediaMeses >= Math.min(...D.fila.map((l) => l.esperaMeses)) && r.esperaMediaMeses <= Math.max(...D.fila.map((l) => l.esperaMeses)));
  for (const x of D.ocupacoes) assert.ok(x.domicilios <= x.familias, x.id);
});

test('REURB: etapa atrasada pelo prazo de hoje, concluído fora da conta de andamento', () => {
  const n = (id) => r.reurb.find((x) => x.id === id);
  assert.deepEqual([...r.reurbAtrasados.map((x) => x.id)], ['reurb-trilhos', 'reurb-jardim-alto']);
  assert.equal(n('reurb-trilhos').diasAtraso, 36);
  assert.equal(n('reurb-bela-vista').concluido, true);
  assert.equal(n('reurb-bela-vista').progressoPct, 100);
  assert.equal(r.reurbAndamento.length, 5);
  assert.equal(r.lotesTitulados, 120);
  assert.equal(r.lotesEmProcesso, r.reurbAndamento.reduce((s, x) => s + x.lotes, 0));
  assert.equal(ocup('ocup-trilhos').reurbId, 'reurb-trilhos');
  // Outro dia: o atraso anda junto com o relógio (as datas passam por GC.relogio.data).
  const depois = carregar({ hoje: '2026-11-15' }, 'data.js', 'data-risco.js', 'data-habitacao.js').habitacao.resumo();
  assert.equal(depois.reurb.find((x) => x.id === 'reurb-trilhos').diasAtraso, 36);
});

test('contagemCamada: ocupações no mapa e quantas estão em área de risco', () => {
  const c = GC.habitacao.contagemCamada();
  assert.equal(c.total, D.ocupacoes.length);
  assert.equal(c.alerta, 4);
  assert.deepEqual([...c.rotulo], ['ocupação', 'ocupações']);
});

test('camada do mapa registra a api com os nomes combinados', () => {
  const G = carregar('mapa/camada-habitacao.js'); // sem os dados: a camada não monta pinos, mas a api existe
  const camada = G.camadasMapa[G.camadasMapa.length - 1]({ avisarLegenda() {} });
  assert.equal(typeof camada.api.alternarHabitacao, 'function');
  assert.equal(typeof camada.api.focarHabitacao, 'function');
  assert.deepEqual({ ...camada.legenda() }, { habitacao: false });
});

test('widget: vazio sem dados; com dados, itens que abrem a camada e destacam bairros', () => {
  const sem = carregar('contrato.js', 'data.js', 'visualizacoes.js');
  assert.equal(sem.conteudoWidget.habitacao({}), '');
  const G = carregar('contrato.js', 'data.js', 'data-risco.js', 'data-habitacao.js', 'visualizacoes.js');
  const w = G.WIDGETS.find((x) => x.id === 'habitacao');
  assert.ok(w);
  assert.equal(w.ordem, 95);
  const html = G.conteudoWidget.habitacao({});
  assert.match(html, /data-camada="habitacao" data-id="ocup-/);
  assert.match(html, /data-camada="habitacao" data-id="reurb-trilhos"/);
  assert.match(html, /data-destaque="[a-z_,]+"/);
  assert.match(html, /145 famílias moram em ocupações dentro de área de risco/);
  assert.doesNotMatch(html, /—/);
});

test('Maia: ocupações, fila e REURB caem no tema de habitação; "área de risco" sozinha continua do risco', () => {
  const M = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-risco.js', 'data-educacao.js', 'data-coleta.js', 'data-habitacao.js', 'store.js', 'contrato.js', 'ia-roteiro.js');
  const ctx = () => ({ ocorrencias: M.criarStore(M.data).ocorrencias() });
  const perguntar = (p) => M.ia.perguntar(p, ctx());
  const tema = M.temasIA.find((t) => t.id === 'habitacao');
  assert.equal(tema.ordem, 85);
  // Até o contrato (js/contrato.js) conhecer a camada 'habitacao', a ação de abrir a camada é a única ressalva.
  const conhece = !M.validarResposta({ texto: 'x', acoes: [{ rotulo: 'x', tipo: 'abrirCamada', payload: { camada: 'habitacao' } }] }).length;
  const valida = (res, p) => assert.deepEqual([...M.validarResposta(res)].filter((e) => conhece || !/abrirCamada/.test(e)), [], p);
  const pins = new Set([...M.data.habitacao.ocupacoes, ...M.data.habitacao.reurb].map((x) => x.id));

  const casos = {
    [tema.exemplo]: /4 delas ficam dentro de área de risco/,
    'Quantas famílias estão em ocupações irregulares?': /famílias vivem em 8 ocupações irregulares/,
    'Como está a fila de moradia?': /famílias esperam moradia, com espera média de \d+ meses/,
    'Como anda a regularização fundiária?': /REURB\) estão em andamento/,
    'Tem invasão nova na cidade?': /Vila Esperança|Terreno da Rua das Acácias/,
    'Quais REURBs estão atrasadas?': /Núcleo dos Trilhos/,
  };
  for (const [p, re] of Object.entries(casos)) {
    const res = perguntar(p);
    assert.equal(res.cenario, 'habitacao', p);
    assert.match(res.texto, re, p);
    valida(res, p);
    for (const a of res.acoes.filter((x) => x.tipo === 'abrirCamada')) {
      assert.equal(a.payload.camada, 'habitacao');
      assert.ok(pins.has(a.payload.id), `${p}: ${a.payload.id}`);
    }
  }
  // Bairro citado: só as ocupações dele.
  const vn = perguntar('ocupações irregulares na Vila Nova');
  assert.equal(vn.cenario, 'habitacao');
  assert.match(vn.texto, /em Vila Nova/);
  assert.match(vn.texto, /Ocupação do Morro/);
  assert.doesNotMatch(vn.texto, /Beira-Lagoa/);
  // Não rouba perguntas dos outros temas.
  assert.equal(perguntar('Onde vai alagar nas próximas horas?').cenario, 'risco');
  assert.equal(perguntar('Quais as áreas de risco?').cenario, 'risco');
  assert.equal(perguntar('Qual a ocupação dos leitos de UTI?').cenario, 'leitos');
  assert.equal(perguntar('Como está a ocupação das escolas?').cenario, 'educacao');
  assert.equal(perguntar('Onde tem descarte irregular de lixo?').cenario, 'limpeza');
});
