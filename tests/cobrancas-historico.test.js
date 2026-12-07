const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Histórico de cobranças: filtro, números, CSV e o histórico simulado (js/cobrancas-historico.js).
const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'cobrancas-historico.js');
const MIN = 60000;
const DIA = 1440 * MIN;
const AGORA = new Date(2026, 10, 12, 12).getTime();

const oc = (id, extra = {}) => Object.assign({ id, area: 'saude', titulo: `UBS ${id}`, bairroId: GC.data.bairros[0].id, severidade: 'alta', status: 'encaminhada' }, extra);

function montar() {
  const relogio = { t: AGORA - 5 * DIA };
  const cb = GC.criarCobrancas({ agora: () => relogio.t });
  const a = cb.cobrar(oc('a')).cobranca.id; // respondida em 10 min e resolvida
  relogio.t += 10 * MIN;
  cb.responder(a, { tipo: 'previsao', minutos: 30 });
  cb.encerrar(a, { texto: 'Feito' });
  relogio.t = AGORA - 40 * DIA;
  cb.cobrar(oc('velha', { area: 'limpeza', titulo: 'Lixo no Centro' })); // fora dos 30 dias, sem resposta
  relogio.t = AGORA - 3 * 60 * MIN;
  const c = cb.cobrar(oc('c')).cobranca.id; // vencida agora, cobrada de novo
  relogio.t = AGORA - 60 * MIN;
  cb.recobrar(c);
  relogio.t = AGORA;
  return cb;
}

test('filtro por secretaria, situação, período e busca (sem acento)', () => {
  const cb = montar();
  const todas = cb.todas();
  const f = (o) => [...GC.filtrarCobrancas(todas, o, cb, AGORA)].map((c) => c.ocorrenciaId);
  assert.deepEqual(f({}), ['c', 'a', 'velha'], 'mais recente primeiro');
  assert.deepEqual(f({ area: 'saude' }), ['c', 'a']);
  assert.deepEqual(f({ dias: 30 }), ['c', 'a']);
  assert.deepEqual(f({ estado: 'encerradas' }), ['a']);
  assert.deepEqual(f({ estado: 'abertas' }), ['c', 'velha']);
  assert.deepEqual(f({ estado: 'vencidas' }), ['velha'], 'a recobrada ainda está no novo prazo de resposta');
  assert.deepEqual(f({ busca: 'lixo centro' }), [], 'a busca é por trecho seguido');
  assert.deepEqual(f({ busca: 'LIXO' }), ['velha']);
});

test('números: respondidas no prazo, média da primeira resposta, recobradas', () => {
  const cb = montar();
  const e = GC.estatisticasCobrancas(cb.todas(), cb, AGORA);
  assert.equal(e.total, 3);
  assert.equal(e.respondidas, 1);
  assert.equal(e.noPrazo, 1);
  assert.equal(e.pctNoPrazo, 33);
  assert.equal(e.mediaPrimeiraRespostaMin, 10);
  assert.equal(e.recobradas, 1);
  assert.equal(e.abertas, 2);
  const csv = GC.csvCobrancas(cb.todas(), cb, AGORA).split('\n');
  assert.equal(csv.length, 4);
  assert.match(csv[0], /^cobrada_em;ocorrencia;bairro;secretaria;situacao/);
});

test('histórico simulado: encerradas nos 30 dias antes de hoje, determinístico e marcado', () => {
  const h1 = GC.historicoDemoCobrancas(AGORA);
  const h2 = GC.historicoDemoCobrancas(AGORA);
  assert.equal(h1.length, 24);
  assert.deepEqual(h1.map((c) => c.id), h2.map((c) => c.id));
  assert.ok(h1.every((c) => c.estado === 'encerrada' && c.simulada && c.em < AGORA && c.em > AGORA - 31 * DIA));
  assert.ok(h1.every((c) => GC.primeiraRespostaCobranca(c)));
  const e = GC.estatisticasCobrancas(h1, null, AGORA);
  assert.ok(e.pctNoPrazo > 50 && e.pctNoPrazo < 100, `no prazo: ${e.pctNoPrazo}%`);
  assert.ok(e.recobradas > 0);
});
