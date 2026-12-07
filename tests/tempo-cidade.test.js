const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-obras.js', 'data-frota.js',
  'data-coleta.js', 'store.js', 'linha-tempo.js', 'linha-tempo-indicadores.js', 'tempo-cidade.js');
const T = GC.tempoCidade;
const HORA = 3600000;
const DIA = 24 * HORA;
const lista = (x) => JSON.parse(JSON.stringify(x));

function cenario() {
  const store = GC.criarStore(GC.data);
  const agora = GC.agora();
  return { ocorrencias: store.todas(), agora };
}

test('serie: o último ponto é agora e bate com as abertas ao vivo; nada depois de agora', () => {
  const { ocorrencias, agora } = cenario();
  const j = T.janela('dia', agora);
  const hist = T.historico(GC.data, 'dia', agora);
  const s = T.serie({ janela: j, ocorrencias, historico: hist, agora });
  assert.equal(s[s.length - 1].t, agora);
  assert.equal(s[s.length - 1].n, GC.abertasEm(agora, ocorrencias, hist).length);
  assert.ok(s.every((p) => p.t <= agora && p.t >= j.de));
  assert.equal(s[0].t, GC.inicioDoDia(agora));
});

test('serie com filtro: a soma das secretarias é o total em cada instante', () => {
  const { ocorrencias, agora } = cenario();
  const j = T.janela('dia', agora);
  const hist = T.historico(GC.data, 'dia', agora);
  const total = T.serie({ janela: j, ocorrencias, historico: hist, agora });
  const porArea = GC.data.areas.map((a) => T.serie({ janela: j, ocorrencias, historico: hist, agora, filtro: (o) => o.area === a.id }));
  total.forEach((p, i) => assert.equal(porArea.reduce((s, x) => s + x[i].n, 0), p.n));
});

test('janela da semana: 7 dias, de hora em hora, até a meia-noite de hoje', () => {
  const { agora } = cenario();
  const j = T.janela('semana', agora);
  assert.equal(j.ate - j.de, 7 * DIA);
  assert.equal(j.passo, HORA);
  assert.equal(j.ate, GC.inicioDoDia(agora) + DIA);
});

test('marcos: dentro da janela, em ordem, a agenda só no futuro e o filtro vale', () => {
  const { ocorrencias, agora } = cenario();
  const j = T.janela('dia', agora);
  const hist = T.historico(GC.data, 'dia', agora);
  const agenda = [{ quando: agora + HORA, titulo: 'Reunião', local: 'Paço' }, { quando: agora - HORA, titulo: 'Já passou' }, { quando: j.ate + HORA, titulo: 'Amanhã' }];
  const tempo = Math.min(agora + HORA, j.ate - 1);
  agenda[0].quando = tempo;
  const m = T.marcos({ janela: j, ocorrencias, historico: hist, agora, agenda });
  assert.ok(m.every((x, i) => i === 0 || m[i - 1].t <= x.t));
  assert.ok(m.every((x) => x.t >= j.de && x.t <= j.ate));
  const ag = m.filter((x) => x.tipo === 'agenda');
  assert.ok(ag.every((x) => x.t > agora), 'agenda só no resto do dia');
  assert.ok(!ag.some((x) => x.titulo === 'Já passou' || x.titulo === 'Amanhã'));
  const so = T.marcos({ janela: j, ocorrencias, historico: hist, agora, filtro: (o) => o.area === 'defesa_civil' });
  assert.ok(so.filter((x) => x.tipo !== 'agenda').every((x) => x.area === 'defesa_civil'));
});

test('porBairro: escala fixa (urgência alta manda; o resto pelo peso)', () => {
  const b = [{ id: 'x', nome: 'X' }, { id: 'y', nome: 'Y' }, { id: 'z', nome: 'Z' }];
  const r = T.porBairro([
    { bairroId: 'x', severidade: 'critica' },
    { bairroId: 'y', severidade: 'alta' }, { bairroId: 'y', severidade: 'alta' }, { bairroId: 'y', severidade: 'media' },
    { bairroId: 'z', severidade: 'media' },
  ], b);
  assert.deepEqual(lista(r.map((x) => [x.id, x.n, x.situacao])), [['x', 1, 'critica'], ['y', 3, 'alta'], ['z', 1, 'ok']]);
});

test('resumoDoDia: o número de agora, o pico e a mudança das últimas 3 horas', () => {
  const { ocorrencias, agora } = cenario();
  const r = T.resumoDoDia({ data: GC.data, ocorrencias, agora });
  const hist = T.historico(GC.data, 'dia', agora);
  assert.equal(r.abertas, GC.abertasEm(agora, ocorrencias, hist).length);
  assert.ok(r.pico.n >= r.abertas);
  if (agora - GC.inicioDoDia(agora) > 3.5 * HORA) {
    assert.equal(r.mudanca.delta, r.abertas - GC.abertasEm(agora - 3 * HORA, ocorrencias, hist).length);
  }
});

test('serieDoPeriodo: um dia, hora a hora; vários dias, a soma é o "Alertas abertos" da comparação', () => {
  const { ocorrencias, agora } = cenario();
  const ontem = GC.periodoDeDias(1, GC.inicioDoDia(agora) - DIA, agora);
  assert.equal(T.serieDoPeriodo(GC.data, ontem, ocorrencias, agora).length, 25);
  const pa = GC.periodoDeDias(7, GC.inicioDoDia(agora), agora);
  const pb = GC.periodoAnterior(pa, agora);
  const s = T.serieDoPeriodo(GC.data, pb, ocorrencias, agora);
  assert.equal(s.length, 7);
  const r = GC.compararPeriodos(GC.data, pa, pb, agora, ocorrencias);
  assert.equal(s.reduce((a, b) => a + b, 0), r.b.alertas.total);
  const sa = T.serieDoPeriodo(GC.data, pa, ocorrencias, agora);
  assert.equal(sa.reduce((a, b) => a + b, 0), r.a.alertas.total);
});

test('destaques e planilha da comparação', () => {
  const { ocorrencias, agora } = cenario();
  const pa = GC.periodoDeDias(7, GC.inicioDoDia(agora), agora);
  const pb = GC.periodoAnterior(pa, agora);
  const r = GC.compararPeriodos(GC.data, pa, pb, agora, ocorrencias);
  const d = T.destaques(r);
  assert.ok(d.length >= 1 && d.length <= 4);
  d.filter((x) => x.tipo === 'bairro').forEach((x) => assert.ok(GC.data.bairros.some((b) => b.id === x.id)));
  assert.ok(!T.destaques(r, { semArea: true }).some((x) => x.tipo === 'area'));
  const csv = T.csvComparacao(r, 'A', 'B');
  assert.ok(csv.startsWith('﻿'));
  assert.equal(csv.split('\r\n').length, 1 + r.linhas.length + r.areas.length + r.bairros.length);
  assert.equal(T.variacaoContagem(12, 8), '+4 (+50%)');
  assert.equal(T.variacaoContagem(3, 0), '+3');
  assert.equal(T.variacao({ delta: -2, unidade: '%', a: 78, b: 80, pct: -3 }), '−2 p.p.');
});
