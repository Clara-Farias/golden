const test = require('node:test');
const assert = require('node:assert');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-obras.js', 'data-frota.js',
  'data-coleta.js', 'store.js', 'linha-tempo.js', 'clima-cidade.js');
const MIN = 60000;

test('faixas do clima: tranquila abaixo de 40, normal de 40 a 65, tensa acima', () => {
  assert.equal(GC.climaDoPulso(0).id, 'tranquila');
  assert.equal(GC.climaDoPulso(39).id, 'tranquila');
  assert.equal(GC.climaDoPulso(40).id, 'normal');
  assert.equal(GC.climaDoPulso(64).id, 'normal');
  assert.equal(GC.climaDoPulso(65).id, 'tensa');
  assert.equal(GC.climaDoPulso(100).id, 'tensa');
});

test('pulso: 50 é o comum, o dobro ou mais é 100, nada é 0', () => {
  assert.equal(GC.pulsoCidade({ carga: 30, comum: 30 }), 50);
  assert.equal(GC.pulsoCidade({ carga: 60, comum: 30 }), 100);
  assert.equal(GC.pulsoCidade({ carga: 90, comum: 30 }), 100);
  assert.equal(GC.pulsoCidade({ carga: 0, comum: 30 }), 0);
  assert.equal(GC.pulsoCidade({ carga: 0, comum: 0 }), 50);
});

test('carga: urgência alta pesa 3, fora do prazo soma 1', () => {
  const agora = GC.agora();
  const lista = [
    { severidade: 'media', status: 'em_campo', criadaEm: agora, prazoMin: 60 },
    { severidade: 'critica', status: 'em_campo', criadaEm: agora, prazoMin: 60 },
    { severidade: 'alta', status: 'encaminhada', criadaEm: agora - 120 * MIN, prazoMin: 60 },
  ];
  assert.equal(GC.cargaCidade(lista, agora), 1 + 3 + 2);
  assert.equal(GC.cargaCidade(lista, agora, { comPrazo: false }), 1 + 3 + 1);
});

test('medida do cenário de partida: perto do comum (normal) e mais carga empurra para tensa', () => {
  const store = GC.criarStore(GC.data);
  const agora = GC.agora();
  const m = GC.medirPulso({ data: GC.data, ocorrencias: store.todas(), base: GC.data.ocorrencias, agora });
  assert.equal(m.clima, 'normal', `pulso ${m.pulso}`);
  assert.ok(m.comum > 0 && m.carga > 0);
  // Muitas de urgência alta a mais: tensa.
  const extra = Array.from({ length: 12 }, (_, i) => ({ id: `x${i}`, severidade: 'critica', status: 'em_campo', criadaEm: agora, prazoMin: 60 }));
  assert.equal(GC.medirPulso({ data: GC.data, ocorrencias: [...store.todas(), ...extra], base: GC.data.ocorrencias, agora }).clima, 'tensa');
  // Quase tudo resolvido: tranquila.
  const poucas = store.todas().map((o, i) => (i % 3 ? Object.assign({}, o, { status: 'resolvida' }) : o));
  const t = GC.medirPulso({ data: GC.data, ocorrencias: poucas, base: GC.data.ocorrencias, agora });
  assert.equal(t.clima, 'tranquila', `pulso ${t.pulso}`);
  assert.ok(t.diferenca < 0);
  assert.match(GC.textoDoComum(t), /^↓ \d+ do comum$/);
});

test('permanência: o clima só troca depois de 30 min na faixa nova', () => {
  const t0 = 1_000_000_000;
  let e = GC.climaComPermanencia(null, 'normal', t0);
  assert.equal(e.clima, 'normal', 'a primeira medida vale direto');
  e = GC.climaComPermanencia(e, 'tensa', t0 + MIN);
  assert.equal(e.clima, 'normal');
  e = GC.climaComPermanencia(e, 'tensa', t0 + 20 * MIN);
  assert.equal(e.clima, 'normal');
  // Voltou ao normal no meio: o candidato some.
  e = GC.climaComPermanencia(e, 'normal', t0 + 25 * MIN);
  assert.equal(e.candidato, null);
  e = GC.climaComPermanencia(e, 'tensa', t0 + 26 * MIN);
  e = GC.climaComPermanencia(e, 'tensa', t0 + 55 * MIN);
  assert.equal(e.clima, 'normal');
  e = GC.climaComPermanencia(e, 'tensa', t0 + 56 * MIN);
  assert.equal(e.clima, 'tensa');
});
