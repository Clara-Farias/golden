// Movimento de abertura: números que contam (js/movimento.js), halo dos bairros em alerta e ordem de
// entrada dos bairros (js/mapa-logica.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'contrato.js', 'mapa-logica.js', 'movimento.js');
const ML = GC.mapaLogica;

test('lerNumero acha o primeiro número no jeito brasileiro e guarda o formato', () => {
  const casos = {
    '5.305 t': [5305, 0, true],
    '4,3 h': [4.3, 1, false],
    '95%': [95, 0, false],
    '2 de 7': [2, 0, false],
    '11.120': [11120, 0, true],
    '95,3%': [95.3, 1, false],
    'R$ 72 mil': [72, 0, false],
  };
  for (const [txt, [valor, casas, milhar]] of Object.entries(casos)) {
    const n = GC.movimento.lerNumero(txt);
    assert.ok(n, txt);
    assert.equal(n.valor, valor, txt);
    assert.equal(n.casas, casas, txt);
    assert.equal(n.milhar, milhar, txt);
  }
  assert.equal(GC.movimento.lerNumero('sem número'), null);
});

test('bairros em alerta são os que têm ocorrência que pulsa (prazo estourado e sem ação)', () => {
  const store = GC.criarStore(GC.data);
  const lista = store.ocorrencias();
  const esperado = [...new Set(lista.filter((o) => ML.pulsa(o)).map((o) => o.bairroId))].sort();
  assert.deepEqual([...ML.bairrosEmAlerta(lista)].sort(), esperado);
  assert.ok(esperado.length > 0, 'a demo tem prazo estourado');
  assert.equal(ML.bairrosEmAlerta(lista.map((o) => ({ ...o, historico: true }))).length, 0, 'o histórico da linha do tempo não acende bairro');
});

test('a entrada desenha todos os bairros, uma vez cada, do centro para fora', () => {
  const ordem = ML.ordemEntradaBairros(GC.data.bairros);
  assert.equal(ordem.length, GC.data.bairros.length);
  assert.equal(new Set(ordem).size, ordem.length);
  const pts = GC.data.bairros.map((b) => b.centro);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const dist = (id) => { const c = GC.data.bairros.find((b) => b.id === id).centro; return Math.hypot(c[0] - cx, c[1] - cy); };
  for (let i = 1; i < ordem.length; i++) assert.ok(dist(ordem[i]) >= dist(ordem[i - 1]) - 1e-12);
});

test('câmera do foco: sempre de cima e sem giro; nada com menos movimento ou no telão', () => {
  const o = { id: 'oc-1', severidade: 'critica' };
  const cam = ML.cameraCinematica(o);
  assert.equal(cam.pitch, 0, 'o mapa do painel não inclina');
  assert.equal(cam.bearing, 0);
  assert.equal(ML.PITCH_PERTO, 0);
  assert.equal(ML.PITCH_BAIRRO, 0);
  const alta = ML.cameraCinematica({ id: 'oc-1', severidade: 'alta' });
  assert.equal(alta.pitch, 0);
  assert.equal(alta.bearing, 0);
  assert.equal(ML.cameraCinematica(o, { poucoMovimento: true }), null);
  assert.equal(ML.cameraCinematica(o, { telao: true }), null);
  assert.equal(ML.cameraCinematica({ ...o, historico: true }), null);
});

test('luz do dia: sem véu de dia, dourada de manhã e à tarde, azul à noite', () => {
  assert.equal(ML.luzDoDia(12).opacidade, 0);
  assert.equal(ML.luzDoDia(6).fase, 'amanhecer');
  assert.equal(ML.luzDoDia(17).fase, 'tarde');
  assert.equal(ML.luzDoDia(23).fase, 'noite');
  assert.equal(ML.luzDoDia(2).fase, 'noite');
  for (let h = 0; h < 24; h += 0.5) {
    const l = ML.luzDoDia(h);
    assert.ok(l.opacidade >= 0 && l.opacidade <= 0.2, `véu discreto às ${h} h`);
    // Véu escuro em multiply acinzenta o mapa claro.
    assert.notEqual(l.mistura, 'multiply', `sem multiply às ${h} h`);
  }
});
