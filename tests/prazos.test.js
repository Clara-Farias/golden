const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Prazos de atendimento e de solução (js/prazos.js), spec docs/specs/2026-11-12-vila-dourada-prazos-design.md.
const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'ajudas.js', 'caixa-entrada.js');
const INICIO = 1_700_000_000_000;
const MIN = 60000;
let agora = INICIO;
GC.agora = () => agora;

function novo() {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  return GC.criarStore(GC.data);
}
const disco = () => { const mem = {}; return { ler: (k) => (mem[k] === undefined ? null : JSON.parse(mem[k])), gravar: (k, v) => { mem[k] = JSON.stringify(v); } }; };

test('padrões por gravidade: atendimento de antes e solução de 24 h, 3 dias e 7 dias', () => {
  const p = GC.prazosPadrao();
  assert.deepEqual({ ...p.atendimento }, { critica: 120, alta: 1440, media: 4320 });
  assert.deepEqual({ ...p.solucao }, { critica: 1440, alta: 4320, media: 10080 });
});

test('prazos iniciais: os da regra valem, e a solução nunca fica menor que o atendimento', () => {
  assert.deepEqual({ ...GC.prazosIniciais('alta') }, { atendimento: 1440, solucao: 4320 });
  assert.deepEqual({ ...GC.prazosIniciais('alta', { atendimentoMin: 60, solucaoMin: 600 }) }, { atendimento: 60, solucao: 600 });
  assert.deepEqual({ ...GC.prazosIniciais('critica', { atendimentoMin: 3000 }) }, { atendimento: 3000, solucao: 3000 });
});

test('toda ocorrência nasce com os dois prazos e o histórico de abertura', () => {
  const s = novo();
  s.todas().forEach((o) => {
    assert.equal(o.prazoMin, GC.data.prazoMin[o.severidade]);
    assert.equal(o.prazoSolucaoMin, GC.data.prazoSolucaoMin[o.severidade]);
    assert.equal(o.historicoPrazo.length, 1);
    assert.equal(o.historicoPrazo[0].motivo, 'abertura_gravidade');
    if (o.status === 'em_campo') assert.equal(o.chegouEm, o.criadaEm);
  });
});

test('prazoDe: limite, restante e uso de cada fase; o atendimento para na chegada, a solução na resolução', () => {
  const s = novo();
  const o = s.buscar('oc-06'); // crítica, aberta há 80 min
  let p = GC.prazoDe(o);
  assert.equal(p.atendimento.limiteEm, o.criadaEm + 120 * MIN);
  assert.equal(Math.round(p.atendimento.restanteMin), 40);
  assert.equal(Math.round(p.atendimento.usadoPct), 67);
  assert.equal(Math.round(p.solucao.restanteMin), 1440 - 80);
  assert.equal(p.atendimento.estourado, false);
  s.avancar('oc-06'); // chegou aos 80 min
  agora += 2000 * MIN;
  p = GC.prazoDe(o);
  assert.equal(p.atendimento.cumpridoEm, INICIO);
  assert.equal(p.atendimento.estourado, false);
  assert.equal(p.solucao.estourado, true);
  assert.equal(GC.solucaoAtrasada(o), true);
  assert.equal(GC.estourada(o), false); // em campo não estoura: o painel do prefeito não muda
  s.avancar('oc-06');
  agora += 5000 * MIN;
  assert.equal(GC.prazoDe(o).solucao.restanteMin, (o.criadaEm + 1440 * MIN - o.resolvidaEm) / MIN); // parou na resolução
  assert.equal(o.noPrazo, false);
  assert.equal(GC.solucaoAtrasada(o), true);
});

test('priorizar corta pela metade o que falta nos dois prazos e registra no histórico', () => {
  const s = novo();
  const o = s.buscar('oc-06'); // crítica, 80 min de 120 (atendimento) e de 1440 (solução)
  s.agir('oc-06', 'priorizar');
  assert.equal(o.prazoMin, 100); // 80 + 40/2
  assert.equal(o.prazoSolucaoMin, 80 + (1440 - 80) / 2);
  assert.equal(o.historicoPrazo.length, 2);
  assert.equal(o.historicoPrazo[1].motivo, 'priorizado');
  assert.equal(o.historicoPrazo[1].atendimentoMin, 100);
});

test('em campo, priorizar só mexe na solução (o atendimento já foi cumprido)', () => {
  const s = novo();
  const o = s.todas().find((x) => x.status === 'em_campo');
  const antes = o.prazoMin;
  s.agir(o.id, 'priorizar');
  assert.equal(o.prazoMin, antes);
  assert.ok(o.prazoSolucaoMin < GC.data.prazoSolucaoMin[o.severidade]);
});

test('devolver volta a esperar equipe: a chegada é esquecida', () => {
  const s = novo();
  const o = s.buscar('oc-06');
  s.avancar('oc-06');
  assert.ok(o.chegouEm);
  assert.equal(s.devolver('oc-06', o.area === 'saude' ? 'infraestrutura' : 'saude', 'Não é da pasta'), true);
  assert.equal(o.chegouEm, null);
  assert.equal(GC.prazoDe(o).atendimento.cumpridoEm, null);
});

test('regra com prazo para resolver: validação, mudança em palavras e disparo', () => {
  const oc = GC.data.ocorrenciasExtras[0];
  const reg = GC.criarRegrasAlerta({ armazenamento: disco(), chave: 'gc.regras.teste' });
  assert.equal(reg.buscar(oc.tipo).prazoSolucaoMin, null);
  assert.equal(reg.salvar(oc.tipo, { prazoSolucaoMin: 30 }).motivo, 'prazo_solucao'); // menos de 1 h
  assert.equal(reg.salvar(oc.tipo, { prazoMin: 600, prazoSolucaoMin: 300 }).motivo, 'prazo_solucao'); // menor que o atendimento
  const r = reg.salvar(oc.tipo, { prazoSolucaoMin: 2880 }, 'Prefeito(a)');
  assert.equal(r.ok, true);
  assert.deepEqual([...r.mudancas], ['Prazo para resolver: o da gravidade → 2 dias']);
  agora = INICIO;
  const s = GC.criarStore(GC.data, { regras: reg });
  assert.equal(s.adicionar(oc), true);
  const o = s.buscar(oc.id);
  assert.equal(o.prazoSolucaoMin, Math.max(2880, o.prazoMin));
  assert.equal(o.prazoMin, GC.data.prazoMin[o.severidade]);
  assert.equal(o.historicoPrazo[0].motivo, 'abertura_regra');
});

test('catálogo único dos prazos de resposta', () => {
  assert.deepEqual({ ...GC.PRAZO_RESPOSTA_MIN }, { critica: 30, alta: 60, media: 120 });
  assert.equal(GC.PRAZO_RESPOSTA_AJUDA_MIN, 60);
  assert.equal(GC.PREVISAO_DETERMINADA_MIN, 120);
  assert.equal(GC.JANELA_ANTECIPA_MIN, 120);
});

test('priorizar com data de antes da abertura (registro de outro dia) não deixa o prazo negativo', () => {
  const o = { criadaEm: INICIO, prazoMin: 120, prazoSolucaoMin: 1440, pausas: [] };
  GC.encurtarPrazos(o, INICIO - 7 * 24 * 60 * MIN);
  assert.equal(o.prazoMin, 60);
  assert.ok(o.prazoSolucaoMin >= o.prazoMin);
});
