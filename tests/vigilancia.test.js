const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-vigilancia.js');
const r = GC.vigilancia.resumo();
const bairro = (id) => r.bairros.find((x) => x.id === id);

test('cada ponto fica dentro do seu bairro, nas 3 cidades', () => {
  for (const cidade of ['pequena', 'media', 'grande']) {
    const G = carregar({ cidade }, 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-vigilancia.js', 'cidade.js');
    const pontos = G.vigilancia.resumo().pontos;
    assert.ok(pontos.length > 0, cidade);
    for (const p of pontos) {
      const b = G.data.bairros.find((x) => x.id === p.bairroId);
      assert.ok(b, `${cidade}: ${p.id}`);
      assert.ok(G.vigilancia.dentro([p.lat, p.lng], b.poligono), `${cidade}: ${p.id} fora de ${b.id}`);
    }
  }
});

test('todo bairro da Vila Dourada tem dados, com metas e níveis do LIRAa', () => {
  assert.equal(r.bairros.length, 8);
  for (const x of r.bairros) {
    assert.ok(x.coberturaInfantil > 0 && x.coberturaInfantil <= 100, x.id);
    assert.equal(x.casos.length, r.rotulosSemanas.length, x.id);
    assert.equal(x.abaixoMeta, x.coberturaInfantil < 95, x.id);
  }
  assert.equal(GC.vigilancia.nivelLiraa(0.9), 'satisfatorio');
  assert.equal(GC.vigilancia.nivelLiraa(1), 'alerta');
  assert.equal(GC.vigilancia.nivelLiraa(3.9), 'alerta');
  assert.equal(GC.vigilancia.nivelLiraa(4), 'risco');
});

test('cidade coerente: Lagoa Azul em risco, abaixo da meta e com o surto da oc-27 (48 casos, 2,4 vezes a média)', () => {
  const lagoa = bairro('lagoa_azul');
  assert.equal(lagoa.nivelLiraa, 'risco');
  assert.ok(lagoa.abaixoMeta);
  assert.equal(lagoa.casosSemana, 48);
  assert.equal(lagoa.razao, 2.4);
  assert.equal(r.bairros[0].id, 'lagoa_azul'); // crítico com o maior LIRAa primeiro
  assert.deepEqual([...r.liraaRisco.map((x) => x.id)], ['lagoa_azul', 'porto_dourado']);
  assert.equal(r.abaixoMeta[0].id, 'lagoa_azul');
  assert.ok(GC.data.ocorrenciasExtras.some((o) => o.id === 'oc-27' && o.bairroId === 'lagoa_azul'));
  // A cobertura da cidade é a do indicador da Saúde (91%).
  assert.equal(r.cidade.coberturaInfantil, 91);
});

test('resumo: contagens batem', () => {
  const soma = (i) => r.bairros.reduce((s, x) => s + x.casos[i], 0);
  assert.deepEqual([...r.cidade.semanas], [...r.rotulosSemanas.map((_, i) => soma(i))]);
  assert.equal(r.cidade.casosSemana, soma(3));
  assert.equal(r.aedes.length + r.zoonoses.length, r.pontos.length);
  assert.equal(r.focos.length, 3);
  assert.equal(r.zoonosesAbertas.length, 4);
  assert.equal(r.emAlerta.length, r.focos.length + r.zoonoses.filter((p) => p.situacao === 'aberta').length);
  assert.ok(r.pontos.every((p) => p.dias >= 0 && GC.vigilancia.TIPOS[p.tipo]));
  assert.equal(r.pontos[0].classe, 'critica');
});

test('contagemCamada: total de pontos e quantos pedem ação', () => {
  const c = GC.vigilancia.contagemCamada();
  assert.equal(c.total, r.pontos.length);
  assert.equal(c.alerta, 5);
  assert.deepEqual([...c.rotulo], ['ponto de vigilância', 'pontos de vigilância']);
});

test('widget: vazio sem dados; com dados, pontos abrem a camada e bairros usam destaque', () => {
  const sem = carregar('contrato.js', 'data.js', 'visualizacoes.js');
  assert.equal(sem.conteudoWidget.vigilancia({}, {}), '');
  const W = carregar('contrato.js', 'data.js', 'data-vigilancia.js', 'visualizacoes.js');
  const w = W.WIDGETS.find((x) => x.id === 'vigilancia');
  assert.equal(w.ordem, 115);
  assert.equal(w.categoria, W.WIDGETS.find((x) => x.id === 'leitos').categoria);
  const html = W.conteudoWidget.vigilancia({}, {});
  assert.match(html, /data-camada="vigilancia" data-id="pe-borracharia-lagoa"/);
  assert.match(html, /data-destaque="lagoa_azul,porto_dourado"/);
  assert.doesNotMatch(html, /data-camada="vigilancia" data-id="zo-escorpiao-bela"/, 'encerrado não pede ação');
});

test('Maia: escolhe o tema e responde dengue, vacina e zoonoses', () => {
  const M = carregar({ cidade: 'media' }, 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-vigilancia.js', 'cidade.js', 'data-secretarias.js', 'store.js', 'contrato.js', 'ia-roteiro.js');
  const ctx = { area: null, ocorrencias: M.criarStore(M.data).ocorrencias() };
  const perguntar = (p) => M.ia.perguntar(p, ctx);
  // A camada 'vigilancia' entra na lista do contrato (js/contrato.js) pelo coordenador; até lá, só esse erro é tolerado.
  const valida = (x, p) => assert.deepEqual([...M.validarResposta(x)].filter((e) => !/abrirCamada/.test(e)), [], p);

  const tema = M.temasIA.find((t) => t.id === 'vigilancia');
  const d = perguntar(tema.exemplo);
  assert.equal(d.cenario, 'vigilancia');
  valida(d, tema.exemplo);
  assert.match(d.texto, /Lagoa Azul \(5,4%\) e Porto Dourado \(4,1%\)/);
  assert.match(d.texto, /Lagoa Azul teve 48, 2,4 vezes a média/);
  assert.deepEqual({ ...d.acoes[0].payload }, { camada: 'vigilancia', id: 'pe-borracharia-lagoa' });

  for (const p of ['Como está a cobertura vacinal?', 'Quais bairros estão abaixo da meta de vacinação?']) {
    const v = perguntar(p);
    assert.equal(v.cenario, 'vigilancia', p);
    valida(v, p);
    assert.match(v.texto, /calendário infantil está em 91%/, p);
    assert.deepEqual([...v.mapa.bairros].includes('lagoa_azul'), true);
  }

  for (const p of ['Tem chamado de escorpião?', 'Como estão as zoonoses?']) {
    const z = perguntar(p);
    assert.equal(z.cenario, 'vigilancia', p);
    valida(z, p);
    assert.match(z.texto, /morcego caído em quintal \(Alto da Serra\)/, p);
  }

  assert.equal(perguntar('Onde tem foco de dengue?').cenario, 'vigilancia');
  assert.equal(perguntar('Como está a vigilância em saúde?').cenario, 'vigilancia');
  // Não rouba de outros temas.
  assert.equal(perguntar('Como está a lotação das UBS?').cenario, 'saude');
  assert.equal(perguntar('O que preparar para a temporada da dengue?').cenario, 'sazonal');
  assert.equal(perguntar('Onde vai alagar nas próximas horas?').cenario, 'risco');
});
