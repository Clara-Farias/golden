const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Prazos, fase 2 (spec docs/specs/2026-11-12-vila-dourada-prazos-fase2-design.md): pausa, prorrogação,
// devolução, eventos entre abas, permissões e parâmetros.
const GC = carregar('data.js', 'data-alertas.js', 'data-usuarios.js', 'data-equipes.js', 'store.js', 'operacao.js', 'perfil.js', 'ajudas.js', 'caixa-entrada.js', 'prazos-parametros.js');
const INICIO = 1_700_000_000_000;
const MIN = 60000;
let agora = INICIO;
GC.agora = () => agora;

function novo() {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  const store = GC.criarStore(GC.data);
  GC.storeAtual = store;
  return store;
}
const passar = (min) => { agora += min * MIN; };

// ---- pausa ----
test('pausar para o relógio dos dois prazos; retomar volta a contar', () => {
  const s = novo();
  const o = s.buscar('oc-06'); // crítica, 80 min de 120
  assert.equal(s.pausar('oc-06', { motivo: 'inventado' }), false);
  assert.equal(s.pausar('oc-06', { motivo: 'outro' }), false, '"outro" pede texto');
  assert.equal(s.pausar('oc-06', { motivo: 'terceiro', texto: 'protocolo 4471', quem: 'Sec. Obras' }), true);
  assert.equal(s.pausar('oc-06', { motivo: 'clima' }), false, 'já pausada');
  assert.match(o.linhaTempo.at(-1).texto, /^⏸ Prazo pausado: Aguardando concessionária ou terceiro · protocolo 4471$/);
  passar(600);
  assert.equal(Math.round(GC.prazoRestanteMin(o)), 40);
  assert.equal(GC.estourada(o), false);
  assert.equal(GC.prazoDe(o).atendimento.pausada, true);
  assert.equal(Math.round(GC.idadeMin(o)), 680, 'a idade real continua');
  assert.ok(!GC.motivosAtencao(o).some((m) => m.tipo === 'vai_estourar'), 'pausada não vai estourar');
  assert.equal(s.retomar('oc-06'), true);
  assert.equal(s.retomar('oc-06'), false);
  assert.match(o.linhaTempo.at(-1).texto, /^▶ Prazo retomado \(ficou pausado 10 h\)$/);
  passar(50);
  assert.equal(GC.estourada(o), true);
  assert.equal(Math.round(GC.prazoRestanteMin(o)), -10);
});

test('pausar não apaga o estouro: o restante fica parado no negativo', () => {
  const s = novo();
  const o = s.buscar('oc-13'); // crítica, estourada há 120 min
  s.pausar('oc-13', { motivo: 'material' });
  passar(300);
  assert.equal(GC.estourada(o), true);
  assert.equal(Math.round(GC.prazoRestanteMin(o)), -120);
});

test('pausa longa: passa do teto, vira motivo de atenção, libera Cobrar e entra na caixa do secretário', () => {
  const s = novo();
  const o = s.todas().find((x) => x.status === 'encaminhada' && !GC.estourada(x) && x.areasEnvolvidas.length === 1);
  s.pausar(o.id, { motivo: 'cidadao' });
  passar(GC.PAUSA_TETO_MIN - 1);
  assert.equal(GC.pausaLonga(o), false);
  passar(2);
  assert.equal(GC.pausaLonga(o), true);
  assert.equal(GC.motivosAtencao(o)[0].tipo, 'pausa_longa');
  assert.ok(GC.acoesDisponiveis(o).includes('cobrar'));
  assert.match(GC.situacao(o), /^⏸ Prazo pausado há 3 dias · Aguardando o cidadão/);
  const caixa = GC.caixaDeEntrada({ ocorrencias: s.todas(), area: o.area, agora });
  assert.ok(caixa.itens ? caixa.itens.some((i) => i.tipo === 'pausa_longa' && i.ocorrenciaId === o.id) : JSON.stringify(caixa).includes('pausa_longa'));
});

test('resolver fecha a pausa aberta', () => {
  const s = novo();
  const o = s.buscar('oc-05');
  s.pausar('oc-05', { motivo: 'clima' });
  passar(60);
  s.avancar('oc-05');
  assert.equal(GC.pausaAtual(o), null);
  assert.equal(o.pausas[0].ate, agora);
});

// ---- prorrogação ----
test('prorrogar até o limite da gravidade vale na hora, uma vez; acima disso espera o prefeito', () => {
  const s = novo();
  const o = s.buscar('oc-06'); // crítica: livre até 2 h; atendimento correndo
  assert.equal(s.prorrogar('oc-06', { minutos: 60, motivo: '' }), false, 'pede motivo');
  const p1 = s.prorrogar('oc-06', { minutos: 60, motivo: 'Trânsito na ponte', quem: 'Sec. Obras' });
  assert.equal(p1.estado, 'automatica');
  assert.equal(p1.fase, 'atendimento');
  assert.equal(o.prazoMin, 180);
  assert.equal(o.historicoPrazo.at(-1).motivo, 'prorrogado');
  assert.match(o.historicoPrazo.at(-1).texto, /^Prorrogado pela pasta: mais 1 h para pôr equipe em campo$/);
  const p2 = s.prorrogar('oc-06', { minutos: 30, motivo: 'De novo' });
  assert.equal(p2.estado, 'pendente', 'segunda vez vai ao prefeito');
  assert.equal(o.prazoMin, 180, 'pendente não muda o prazo');
  assert.equal(s.prorrogar('oc-06', { minutos: 30, motivo: 'Mais uma' }), false, 'uma pendente por vez');
  assert.equal(GC.motivosAtencao(o).find((m) => m.tipo === 'prorrogacao').texto, '⏳ A secretaria pede mais 30 min para pôr equipe em campo');
  assert.equal(s.decidirProrrogacao('oc-06', true, { quem: 'Prefeito(a)' }), true);
  assert.equal(o.prazoMin, 210);
  assert.equal(p2.estado, 'aprovada');
  assert.equal(GC.prorrogacaoPendente(o), null);
});

test('prorrogação acima do limite, recusada, não muda o prazo; em campo vale para resolver', () => {
  const s = novo();
  const o = s.todas().find((x) => x.status === 'em_campo' && x.severidade === 'alta') || s.todas().find((x) => x.status === 'em_campo');
  const antes = o.prazoSolucaoMin;
  const p = s.prorrogar(o.id, { minutos: GC.PRORROGACAO_LIVRE_MIN[o.severidade] + 60, motivo: 'Peça importada' });
  assert.equal(p.fase, 'solucao');
  assert.equal(p.estado, 'pendente');
  assert.equal(s.decidirProrrogacao(o.id, false), true);
  assert.equal(o.prazoSolucaoMin, antes);
  assert.equal(p.estado, 'recusada');
  assert.equal(s.decidirProrrogacao(o.id, true), false, 'nada pendente');
});

test('limite 0: toda prorrogação passa pelo prefeito', () => {
  const s = novo();
  const antes = GC.PRORROGACAO_LIVRE_MIN.critica;
  GC.PRORROGACAO_LIVRE_MIN.critica = 0;
  try {
    assert.equal(s.prorrogar('oc-06', { minutos: 10, motivo: 'x' }).estado, 'pendente');
  } finally { GC.PRORROGACAO_LIVRE_MIN.critica = antes; }
});

// ---- devolução ----
test('devolução: a pasta certa ganha o atendimento inteiro e a solução recebe o tempo perdido', () => {
  const s = novo();
  const o = s.buscar('oc-06'); // crítica, 80 min; atendimento 120, solução 1440
  passar(20); // 100 min na pasta errada
  const para = o.area === 'saude' ? 'infraestrutura' : 'saude';
  assert.equal(s.devolver('oc-06', para, 'Não é da pasta'), true);
  assert.equal(o.prazoMin, 100 + 120);
  assert.equal(o.prazoSolucaoMin, 1440 + 100);
  const h = o.historicoPrazo.at(-1);
  assert.equal(h.motivo, 'devolvida');
  assert.equal(h.perdidoMin, 100);
  assert.equal(Math.round(GC.prazoRestanteMin(o)), 120);
  // Segunda devolução: conta só o tempo na segunda pasta.
  passar(30);
  s.devolver('oc-06', o.area === 'saude' ? 'limpeza' : 'saude', 'Também não');
  assert.equal(o.historicoPrazo.at(-1).perdidoMin, 30);
  assert.equal(o.prazoMin, 130 + 120);
});

test('devolver cancela o pedido de prazo pendente da pasta errada', () => {
  const s = novo();
  const o = s.buscar('oc-06');
  s.prorrogar('oc-06', { minutos: 600, motivo: 'x' });
  s.devolver('oc-06', o.area === 'saude' ? 'infraestrutura' : 'saude', 'Errado');
  assert.equal(GC.prorrogacaoPendente(o), null);
  assert.equal(o.prorrogacoes[0].estado, 'cancelada');
});

// ---- eventos entre abas ----
test('pausar, prorrogar e decidir viajam pelo registro de operação', () => {
  const a = novo();
  const b = GC.criarStore(GC.data);
  const op = GC.criarOperacao({ agora: () => agora });
  const evs = [
    { tipo: 'pausar', oid: 'oc-06', motivoPausa: 'clima', texto: '', quem: 'Sec' },
    { tipo: 'retomar', oid: 'oc-06', quem: 'Sec' },
    { tipo: 'prorrogar', oid: 'oc-06', minutos: 600, motivo: 'Chuva', quem: 'Sec' },
    { tipo: 'decidir_prazo', oid: 'oc-06', aprovar: true, quem: 'Prefeito(a)' },
  ];
  evs.forEach((e) => {
    const gravado = op.registrar(e);
    assert.ok(gravado, e.tipo);
    assert.equal(GC.aplicarOperacao(a, gravado), true, e.tipo);
    assert.equal(GC.aplicarOperacao(b, gravado), true, `${e.tipo} na outra aba`);
  });
  assert.equal(a.buscar('oc-06').prazoMin, b.buscar('oc-06').prazoMin);
  assert.equal(b.buscar('oc-06').prazoMin, 720);
  assert.deepEqual([...GC.TIPOS_OPERACAO], ['despachar', 'chegar', 'resolver', 'devolver', 'juntar', 'delegar'], 'a operação não muda');
});

// ---- permissões ----
test('permissões: a pasta pausa e pede prazo; o diretor só no que é dele; o prefeito decide', () => {
  const s = novo();
  const o = s.todas().find((x) => x.area === 'saude' && x.status === 'encaminhada');
  const outra = s.todas().find((x) => x.area === 'saude' && x.status === 'encaminhada' && x.id !== o.id);
  const setor = { id: 'setor', area: 'saude' };
  const prefeito = { id: 'prefeito' };
  ['pausar', 'retomar', 'prorrogar'].forEach((a) => {
    assert.equal(GC.podeNoPrazo(a, o, setor, null), true, a);
    assert.equal(GC.podeNoPrazo(a, o, { id: 'setor', area: 'limpeza' }, null), false, a);
    assert.equal(GC.podeNoPrazo(a, o, prefeito, null), false, a);
  });
  assert.equal(GC.podeNoPrazo('decidir', o, prefeito, null), true);
  assert.equal(GC.podeNoPrazo('decidir', o, setor, null), false);
  const diretora = GC.data.usuarios.find((u) => u.id === 'u-saude-d1');
  s.delegar(o.id, diretora.id);
  assert.equal(GC.podeNoPrazo('pausar', o, setor, diretora), true);
  assert.equal(GC.podeNoPrazo('pausar', outra, setor, diretora), false);
  assert.equal(GC.podeMudarParametrosPrazo(prefeito, null), true);
  assert.equal(GC.podeMudarParametrosPrazo(setor, null), false);
});

// ---- parâmetros ----
const disco = () => { const mem = {}; return { mem, ler: (k) => (mem[k] === undefined ? null : JSON.parse(mem[k])), gravar: (k, v) => { mem[k] = JSON.stringify(v); } }; };

test('parâmetros: fábrica, validação, aplicação nos valores que o painel lê e restaurar', () => {
  const d = disco();
  const reg = GC.criarParametrosPrazo({ armazenamento: d, chave: 'gc.prazos.teste' });
  const fab = reg.fabrica();
  assert.deepEqual({ ...fab.atendimento }, { critica: 120, alta: 1440, media: 4320 });
  assert.deepEqual({ ...fab.prorrogacaoLivreMin }, { critica: 120, alta: 720, media: 1440 });
  assert.equal(fab.pausaTetoMin, 4320);
  assert.equal(reg.salvar({ solucao: { alta: 600 } }).motivo, 'solucao.alta', 'resolver menor que pôr equipe');
  assert.equal(reg.salvar({ resposta: { media: 2 } }).motivo, 'resposta.media');
  assert.equal(reg.salvar({ atendimento: { alta: 1440 } }).semMudanca, true);
  try {
    const r = reg.salvar({ solucao: { alta: 2880 }, pausaTetoMin: 1440, resposta: { critica: 45 }, prorrogacaoLivreMin: { media: 0 } }, 'Prefeito(a)');
    assert.equal(r.ok, true);
    assert.deepEqual([...r.mudancas], ['Resolver (alta): 3 dias → 2 dias', 'Mais prazo sem aprovação (média): 24 h → nada', 'Pausa: volta ao prefeito depois de: 3 dias → 24 h', 'Responder cobrança ou explicação (crítica): 30 min → 45 min']);
    assert.equal(GC.data.prazoSolucaoMin.alta, 2880);
    assert.equal(GC.PAUSA_TETO_MIN, 1440);
    assert.equal(GC.PRAZO_RESPOSTA_MIN.critica, 45);
    assert.equal(GC.PRORROGACAO_LIVRE_MIN.media, 0);
    assert.equal(GC.prazosIniciais('alta').solucao, 2880, 'ocorrência nova nasce com o novo');
    // Outra "aba" sobre o mesmo disco lê o mesmo.
    const outra = GC.criarParametrosPrazo({ armazenamento: d, chave: 'gc.prazos.teste' });
    assert.equal(outra.valores().solucao.alta, 2880);
    assert.equal(reg.sobre().editadaPor, 'Prefeito(a)');
  } finally {
    const volta = reg.restaurar();
    assert.equal(volta.ok, true);
  }
  assert.equal(GC.data.prazoSolucaoMin.alta, 4320);
  assert.equal(GC.PAUSA_TETO_MIN, 4320);
  assert.equal(GC.PRAZO_RESPOSTA_MIN.critica, 30);
  assert.equal(reg.restaurar().motivo, 'fabrica');
});

test('parâmetros: estimativa do efeito nas ocorrências de agora (tela #/prazos)', () => {
  const fab = GC.criarParametrosPrazo({ armazenamento: disco(), chave: 'gc.prazos.estimar' }).fabrica();
  const h = 60;
  // alta: atendimento 24 h, solução 3 dias. Agora = INICIO + 100 h.
  const t = (horas) => INICIO + horas * h * MIN;
  const lista = [
    { id: 'a', severidade: 'alta', status: 'encaminhada', criadaEm: t(70) }, // 30 h sem equipe
    { id: 'b', severidade: 'alta', status: 'em_campo', criadaEm: t(80), chegouEm: t(90) }, // chegou em 10 h
    { id: 'c', severidade: 'alta', status: 'resolvida', criadaEm: t(0), chegouEm: t(5), resolvidaEm: t(60) }, // resolveu em 60 h
    { id: 'd', severidade: 'alta', status: 'resolvida', criadaEm: t(0), chegouEm: t(2), resolvidaEm: t(90) }, // resolveu em 90 h
    { id: 'e', severidade: 'alta', status: 'resolvida', criadaEm: t(0), resolvidaEm: t(1), duplicadaDe: 'a' }, // não conta
  ];
  const igual = GC.estimarParametrosPrazo(lista, fab, fab, t(100));
  assert.equal(igual.total, 4);
  assert.deepEqual({ ...igual.atendimento }, { antes: 1, depois: 1 });
  assert.deepEqual({ ...igual.solucao }, { antes: 1, depois: 1 }, 'só a d passou de 3 dias');
  assert.deepEqual({ ...igual.noPrazoPct }, { antes: 50, depois: 50 });
  const novo = JSON.parse(JSON.stringify(fab));
  novo.atendimento.alta = 8 * h; // a e b passam; c não (5 h), d não (2 h)
  novo.solucao.alta = 4 * 24 * h; // 4 dias: d entra no prazo
  const e = GC.estimarParametrosPrazo(lista, novo, fab, t(100));
  assert.deepEqual({ ...e.atendimento }, { antes: 1, depois: 2 });
  assert.deepEqual({ ...e.solucao }, { antes: 1, depois: 0 });
  assert.deepEqual({ ...e.noPrazoPct }, { antes: 50, depois: 100 });
  assert.equal(GC.estimarParametrosPrazo([], novo, fab).noPrazoPct, null);
});
