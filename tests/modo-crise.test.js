const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Modo de crise (js/modo-crise.js): o estado sai dos gabinetes ativos.
const GC = carregar('data.js', 'data-risco.js', 'crise.js', 'visualizacoes.js');
let relogio = 1_000_000_000;
GC.agora = () => relogio;
const oc = (id) => Object.assign({ linhaTempo: [] }, GC.data.ocorrencias.find((o) => o.id === id));
const areaRisco = { id: 'ar-teste', tipo: 'alagamento', nome: 'Encosta do teste', bairroId: GC.data.bairros[0].id, familias: 10 };

test('sem gabinete: nível nenhum, sem faixa e sem vista', () => {
  const m = GC.modoCrise({ gabinetes: [] });
  assert.equal(m.nivel, 'nenhum');
  assert.equal(GC.faixaCrise(m), null);
  assert.equal(GC.vistaDaCrise(m), null);
  assert.equal(GC.relogioCrise(m), null);
});

test('só preventivo: prontidão; gabinete de ocorrência: crise', () => {
  const gab = GC.criarGabinetes();
  gab.abrirPreventivo(areaRisco);
  assert.equal(GC.modoCrise({ gabinetes: gab.ativos() }).nivel, 'prontidao');
  gab.abrirDeOcorrencia(oc('oc-01'));
  const m = GC.modoCrise({ gabinetes: gab.ativos(), ocorrencias: GC.data.ocorrencias });
  assert.equal(m.nivel, 'crise');
  assert.equal(m.principal.ocorrenciaId, 'oc-01', 'o de crise vem antes do preventivo');
  assert.match(GC.relogioCrise(m), /^Crise há /);
});

test('principal: com o mesmo nível, o com mais demandas atrasadas, depois o mais recente', () => {
  const gab = GC.criarGabinetes();
  const a = gab.abrirDeOcorrencia(oc('oc-01'));
  relogio += 60000;
  const b = gab.abrirDeOcorrencia(oc('oc-06'));
  assert.equal(GC.modoCrise({ gabinetes: gab.ativos() }).principal.id, b.id, 'empate: o mais recente');
  // As demandas de "a" vencem antes (abertas um minuto antes) quando o relógio passa do prazo da mais curta.
  const curta = Math.min(...a.tarefas.map((t) => t.prazoMin));
  relogio += curta * 60000;
  const atrasA = GC.demandasDoGabinete(a, relogio).atrasadas;
  const atrasB = GC.demandasDoGabinete(b, relogio).atrasadas;
  const esperado = atrasA > atrasB ? a.id : b.id;
  assert.equal(GC.modoCrise({ gabinetes: gab.ativos() }).principal.id, esperado);
  relogio = 1_000_000_000;
});

test('bairros, pastas e ocorrências ligadas saem dos gabinetes', () => {
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(oc('oc-01'));
  const outra = GC.data.ocorrencias.find((o) => o.tipo !== g.tipo && o.bairroId !== g.bairroId);
  const m = GC.modoCrise({ gabinetes: gab.ativos(), ocorrencias: GC.data.ocorrencias });
  assert.deepEqual([...m.bairros], [g.bairroId]);
  assert.deepEqual([...m.pastas].sort(), [...g.areas].sort());
  assert.ok(m.ocorrenciaIds.includes('oc-01'));
  assert.ok(!m.ocorrenciaIds.includes(outra.id), 'outro tipo em outro bairro não é da crise');
  assert.equal(m.desde, g.abertoEm);
});

test('pasta envolvida vê o modo completo; pasta de fora, só a faixa neutra', () => {
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(oc('oc-01'));
  const dentro = GC.modoCrise({ gabinetes: gab.ativos(), areas: [g.areas[0]] });
  assert.equal(dentro.envolvido, true);
  assert.equal(dentro.principal.id, g.id);
  const deFora = GC.data.areas.map((a) => a.id).find((a) => !g.areas.includes(a));
  const fora = GC.modoCrise({ gabinetes: gab.ativos(), areas: [deFora] });
  assert.equal(fora.envolvido, false);
  assert.equal(fora.nivel, 'crise');
  assert.equal(fora.principal, null);
  assert.equal(GC.vistaDaCrise(fora), null, 'pasta de fora não tem vista de crise');
  const f = GC.faixaCrise(fora);
  assert.equal(f.neutra, true);
  assert.doesNotMatch(f.titulo, new RegExp(g.titulo), 'a faixa neutra não conta o gabinete');
});

test('faixa: título, tempo, demandas, atrasadas e quantos gabinetes a mais', () => {
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(oc('oc-01'));
  gab.abrirDeOcorrencia(oc('oc-06'));
  relogio += 72 * 60000;
  const m = GC.modoCrise({ gabinetes: gab.ativos() });
  const f = GC.faixaCrise(m);
  assert.equal(f.rotulo, 'Gabinete de crise');
  assert.equal(f.mais, 1);
  assert.match(f.demandas, /^0 de \d+ demandas$/);
  assert.ok(f.atrasadas > 0, 'passou de 1 h: alguma demanda venceu');
  assert.ok(f.tempo.length > 0);
  relogio = 1_000_000_000;
  assert.ok(g);
});

test('vista da crise: widget do gabinete fixado, pulso das pastas, camadas e widgets do modelo', () => {
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(oc('oc-01'));
  assert.deepEqual([...g.painel.camadas], ['risco', 'obras', 'transito'], 'o gabinete copia o painel do modelo ao abrir');
  const v = GC.vistaDaCrise(GC.modoCrise({ gabinetes: gab.ativos() }));
  assert.deepEqual([...v.filtros.bairros], [g.bairroId]);
  assert.deepEqual([...v.widgets.fixados], ['crise']);
  assert.ok(['crise', 'numeros', 'pulsos', 'risco', 'obras'].every((id) => v.widgets.ativos.includes(id)));
  assert.deepEqual([...v.widgets.pulsos].sort(), [...g.areas].sort());
  assert.deepEqual([...v.mapa.camadas], ['risco', 'obras', 'transito']);
  const n = GC.normalizarEstado(v);
  assert.deepEqual([...n.widgets.fixados], ['crise'], 'o estado sobrevive à normalização das visualizações');
  assert.deepEqual([...n.filtros.bairros], [g.bairroId]);
});

test('gabinete no mapa: a pessoa escolhe não fixar, e a escolha fica guardada', () => {
  const gab = GC.criarGabinetes();
  gab.abrirDeOcorrencia(oc('oc-01'));
  const v = GC.vistaDaCrise(GC.modoCrise({ gabinetes: gab.ativos() }), { fixarGabinete: false });
  assert.deepEqual([...v.widgets.fixados], []);
  assert.ok(v.widgets.ativos.includes('crise'), 'o widget do gabinete continua em Indicadores');
  let guardado = null;
  const arm = { ler: () => guardado, gravar: (o) => { guardado = JSON.parse(JSON.stringify(o)); } };
  const p = GC.criarPreferenciasCrise(arm);
  assert.equal(p.fixarGabinete(), true, 'padrão: fixado');
  p.marcarFixarGabinete(false);
  p.limpar([]);
  assert.equal(GC.criarPreferenciasCrise(arm).fixarGabinete(), false, 'sobrevive à releitura e à limpeza dos gabinetes');
});

test('faixa no cabeçalho: fixa de fábrica, a pessoa solta e fixa de novo', () => {
  let guardado = null;
  const arm = { ler: () => guardado, gravar: (o) => { guardado = JSON.parse(JSON.stringify(o)); } };
  const p = GC.criarPreferenciasCrise(arm);
  assert.equal(p.faixaFixa(), true, 'padrão: fixa');
  p.marcarFaixaFixa(false);
  p.limpar([]);
  assert.equal(GC.criarPreferenciasCrise(arm).faixaFixa(), false, 'solta sobrevive à releitura');
  assert.equal(GC.criarPreferenciasCrise(arm).fixarGabinete(), true, 'não mexe no gabinete no mapa');
  p.marcarFaixaFixa(true);
  assert.equal(GC.criarPreferenciasCrise(arm).faixaFixa(), true);
  guardado = { escolhas: {}, anterior: null, fixarGabinete: true }; // guardado antes da opção existir
  assert.equal(GC.criarPreferenciasCrise(arm).faixaFixa(), true);
});

test('modelo criado sem painel usa o do grupo; grupo sem painel, nenhum extra', () => {
  assert.deepEqual([...GC.painelDoModelo({ grupo: 'chuva' }).camadas], ['risco', 'obras', 'transito']);
  assert.equal(JSON.stringify(GC.painelDoModelo({ grupo: 'geral' })), JSON.stringify({ camadas: [], widgets: [] }));
  assert.equal(JSON.stringify(GC.painelDoModelo(null)), JSON.stringify({ camadas: [], widgets: [] }));
});

test('toda camada e todo widget do painel dos modelos de fábrica existem', () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'js', 'app', 'camadas.js'), 'utf8');
  const bloco = fonte.slice(fonte.indexOf('const CAMADAS = {'), fonte.indexOf('};', fonte.indexOf('const CAMADAS = {')));
  const camadas = [...bloco.matchAll(/^\s*'?([a-z-]+)'?:\s*\[/gm)].map((x) => x[1]);
  const widgets = GC.WIDGETS.map((w) => w.id);
  GC.MODELOS_CRISE_FABRICA.filter((m) => m.painel).forEach((m) => {
    m.painel.camadas.forEach((c) => assert.ok(camadas.includes(c), `camada ${c} do modelo ${m.id}`));
    m.painel.widgets.forEach((w) => assert.ok(widgets.includes(w), `widget ${w} do modelo ${m.id}`));
  });
});

test('encerrar o último gabinete desliga o modo', () => {
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(oc('oc-01'));
  assert.equal(GC.modoCrise({ gabinetes: gab.ativos() }).nivel, 'crise');
  gab.encerrar(g.id, { motivo: 'resolvido' });
  assert.equal(GC.modoCrise({ gabinetes: gab.ativos() }).nivel, 'nenhum');
});

test('preferências: escolha por gabinete, a visualização de antes guardada uma vez só', () => {
  let guardado = null;
  const arm = { ler: () => guardado, gravar: (o) => { guardado = JSON.parse(JSON.stringify(o)); } };
  const p = GC.criarPreferenciasCrise(arm);
  p.marcar('g1', 'dentro');
  p.guardarAnterior({ filtros: { bairros: ['a'] } });
  p.guardarAnterior({ filtros: { bairros: ['b'] } });
  const relida = GC.criarPreferenciasCrise(arm);
  assert.equal(relida.escolha('g1'), 'dentro');
  assert.deepEqual(relida.anterior(), { filtros: { bairros: ['a'] } });
  assert.deepEqual(relida.tirarAnterior(), { filtros: { bairros: ['a'] } });
  assert.equal(relida.anterior(), null);
  relida.limpar([]);
  assert.equal(relida.escolha('g1'), null, 'gabinete fechado: a escolha some');
});

test('cronômetro da crise: minutos, horas com minutos e dias', () => {
  assert.equal(GC.duracaoCrise(40), '40 min');
  assert.equal(GC.duracaoCrise(72), '1 h 12');
  assert.equal(GC.duracaoCrise(120), '2 h');
  assert.equal(GC.duracaoCrise(3000), '2 dias');
});

// ---- fase 2: prioridade na crise ----
const G2 = carregar('data.js', 'data-alertas.js', 'data-risco.js', 'data-equipes.js', 'store.js', 'crise.js', 'caixa-entrada.js', 'tarefas.js');
const crise = (ids) => ({ nivel: 'crise', envolvido: true, ocorrenciaIds: ids });

test('ordenarNaCrise: as da crise primeiro; críticas, estouradas e escaladas nunca vão para "pode esperar"', () => {
  const store = G2.criarStore(G2.data);
  const abertas = store.ocorrencias();
  const daCrise = abertas[0];
  const r = G2.ordenarNaCrise(abertas, crise([daCrise.id]));
  assert.deepEqual([...r.crise.map((o) => o.id)], [daCrise.id]);
  assert.equal(r.crise.length + r.normal.length + r.esperar.length, abertas.length, 'ninguém some');
  assert.ok(r.esperar.every((o) => o.severidade !== 'critica' && !G2.estourada(o)), 'pode esperar: nem crítica nem estourada');
  assert.ok(r.normal.every((o) => o.severidade === 'critica' || G2.estourada(o) || G2.motivosAtencao(o).some((m) => m.tipo === 'prazo' || m.tipo === 'escalada')));
  assert.ok(r.esperar.length > 0, 'os dados de demonstração têm alguma que pode esperar');
});

test('ordenarNaCrise: sem crise, em prontidão ou para pasta de fora, nada muda; nenhum prazo é tocado', () => {
  const store = G2.criarStore(G2.data);
  const abertas = store.ocorrencias();
  const prazos = abertas.map((o) => [o.prazoMin, o.prazoSolucaoMin]);
  [null, { nivel: 'nenhum' }, { nivel: 'prontidao', envolvido: true, ocorrenciaIds: [abertas[0].id] }, { nivel: 'crise', envolvido: false, ocorrenciaIds: [] }]
    .forEach((m) => {
      const r = G2.ordenarNaCrise(abertas, m);
      assert.equal(r.normal.length, abertas.length);
      assert.equal(r.crise.length + r.esperar.length, 0);
    });
  G2.ordenarNaCrise(abertas, crise([abertas[0].id]));
  assert.deepEqual(abertas.map((o) => [o.prazoMin, o.prazoSolucaoMin]), prazos);
});

test('caixa do secretário: em crise, a demanda do gabinete passa à frente da cobrança e do prazo estourado', () => {
  const store = G2.criarStore(G2.data);
  const agora = G2.agora();
  const area = 'defesa_civil';
  const tarefas = [
    { id: 'g1:t1', origem: 'gabinete', area, texto: 'Vistoriar a encosta', status: 'a_fazer', prazoEm: agora + 40 * 60000, contexto: { tipo: 'gabinete', id: 'g1', nome: 'Alagamento' } },
    { id: 'tr-1', area, texto: 'Revisar o plano de contingência', status: 'a_fazer', prazoEm: agora - 60 * 60000, contexto: { tipo: 'avulsa', id: null, nome: '' } },
  ];
  const base = { ocorrencias: store.ocorrencias(), tarefas, area, agora };
  const normal = G2.caixaDeEntrada(base);
  const naCrise = G2.caixaDeEntrada(Object.assign({}, base, { crise: true }));
  assert.equal(normal.total, naCrise.total, 'os mesmos itens');
  assert.equal(naCrise.itens[0].tarefaId, 'g1:t1');
  assert.equal(naCrise.itens[0].daCrise, true);
  assert.notEqual(normal.itens[0].tarefaId, 'g1:t1', 'sem crise, a ordem dos tipos de sempre');
});
