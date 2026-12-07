const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Prazos, fase 3 (spec docs/specs/2026-11-12-vila-dourada-prazos-fase3-design.md): "% equipe em campo no prazo"
// no desempenho e a seção Prazos dos relatórios.
const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js', 'relatorios.js');
const INICIO = 1_700_000_000_000;
const MIN = 60000;
let agora = INICIO;
GC.agora = () => agora;
function novo() {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  return GC.criarStore(GC.data);
}
const linha = (sec, rotulo) => (sec.linhas.find((l) => l[0].startsWith(rotulo)) || [])[1];

test('desempenho: equipe no prazo por pasta e na cidade, a partir da base de 30 dias', () => {
  const d = novo().desempenho(null);
  d.secretarias.forEach((s) => assert.equal(s.atendidoPct, GC.data.desempenho30d[s.area].atendidoPct, s.area));
  assert.ok(Number.isInteger(d.resumo.atendidoPct) && d.resumo.atendidoPct > 0 && d.resumo.atendidoPct <= 100);
  assert.ok(Number.isInteger(d.resumo.atendidoPctAnt));
  assert.ok(d.resumo.atendidoPct >= d.resumo.noPrazoPct, 'na base, chegar no prazo é mais comum que resolver no prazo');
});

test('desempenho: resolver uma que chegou atrasada derruba a equipe no prazo; uma a tempo, não', () => {
  const s = novo();
  const antes = s.desempenho(null).secretarias.find((x) => x.area === s.buscar('oc-13').area).atendidoPct;
  s.agir('oc-13', 'cobrar'); s.avancar('oc-13'); s.avancar('oc-13'); // crítica, chegou 2 h depois do prazo
  const depois = s.desempenho(null).secretarias.find((x) => x.area === s.buscar('oc-13').area).atendidoPct;
  assert.ok(depois < antes, `${depois} < ${antes}`);
});

test('resumoPrazos: estouradas, solução vencida, pausas e causas, pedidos de prazo e devoluções', () => {
  const s = novo();
  const o = s.buscar('oc-06');
  s.pausar('oc-06', { motivo: 'clima' });
  agora += 120 * MIN;
  s.retomar('oc-06');
  s.prorrogar('oc-06', { minutos: 60, motivo: 'Chuva forte' }); // automática
  s.prorrogar('oc-06', { minutos: 600, motivo: 'De novo' }); // pendente
  s.decidirProrrogacao('oc-06', false);
  s.devolver('oc-06', o.area === 'saude' ? 'infraestrutura' : 'saude', 'Errado');
  const r = GC.resumoPrazos(s.todas());
  assert.equal(r.estouradas, s.todas().filter((x) => x.status !== 'resolvida' && GC.estourada(x)).length);
  assert.equal(r.pausadas, 0);
  assert.equal(r.pausadoMin, 120);
  assert.deepEqual(JSON.parse(JSON.stringify(r.causasPausa)), [{ motivo: 'clima', nome: 'Chuva ou clima', n: 1 }]);
  assert.deepEqual({ ...r.prorrogacoes }, { automaticas: 1, aprovadas: 0, recusadas: 1, aguardando: 0, concedidasMin: 60 });
  assert.equal(r.devolucoes, 1);
  assert.equal(r.perdidoMin, 80); // 80 min de prazo na pasta errada (as 2 h pausadas não contam)
});

test('relatório executivo: seção Prazos com equipe e solução no prazo e os números do painel', () => {
  const s = novo();
  s.pausar('oc-06', { motivo: 'terceiro' });
  const r = GC.montarRelatorio(s, { tipo: 'executivo', alvo: '-', periodo: '30' });
  const sec = r.secoes.find((x) => x.id === 'prazos');
  const d = s.desempenho(null).resumo;
  assert.equal(linha(sec, 'Equipe em campo no prazo'), `${d.atendidoPct}% (mês anterior: ${d.atendidoPctAnt}%)`);
  assert.match(linha(sec, 'Resolvidas no prazo'), new RegExp(`^${d.noPrazoPct}% · `));
  assert.equal(linha(sec, 'Com o prazo pausado agora'), '1');
  assert.equal(linha(sec, 'Abertas fora do prazo de pôr equipe'), String(s.kpis().estouradas));
  assert.ok(!JSON.stringify(r).includes('undefined') && !JSON.stringify(r).includes('NaN'));
});

test('relatório da secretaria e do bairro: a seção segue o recorte', () => {
  const s = novo();
  const o = s.buscar('oc-06');
  s.pausar('oc-06', { motivo: 'material' });
  const daPasta = GC.montarRelatorio(s, { tipo: 'secretaria', alvo: o.area, periodo: '30' }).secoes.find((x) => x.id === 'prazos');
  assert.equal(linha(daPasta, 'Com o prazo pausado agora'), '1');
  assert.equal(linha(daPasta, 'Equipe em campo no prazo').split('%')[0], String(s.desempenho(null).secretarias.find((x) => x.area === o.area).atendidoPct));
  const outra = GC.data.areas.find((a) => a.id !== o.area).id;
  assert.equal(linha(GC.montarRelatorio(s, { tipo: 'secretaria', alvo: outra, periodo: '30' }).secoes.find((x) => x.id === 'prazos'), 'Com o prazo pausado agora'), '0');
  const doBairro = GC.montarRelatorio(s, { tipo: 'bairro', alvo: o.bairroId, periodo: '30' }).secoes.find((x) => x.id === 'prazos');
  assert.equal(linha(doBairro, 'Com o prazo pausado agora'), '1');
  assert.ok(linha(doBairro, 'Equipe em campo no prazo (30 dias, cidade)'), 'no bairro, os % são os da cidade');
});

test('a seção Prazos se esconde pela rota (sem:prazos) como as outras', () => {
  const r = GC.montarRelatorio(novo(), { tipo: 'executivo', alvo: '-', periodo: '30', ocultar: ['prazos'] });
  assert.ok(!r.secoes.some((x) => x.id === 'prazos'));
  assert.deepEqual([...r.ocultos], ['prazos']);
});
