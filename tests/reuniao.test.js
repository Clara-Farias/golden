const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Pauta da reunião de resultados (js/reuniao.js).
const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'pactos.js', 'ajudas.js', 'reuniao.js');
const MIN = 60000;
const AGORA = new Date(2026, 10, 12, 12).getTime();
GC.agora = () => AGORA;

const ind = (extra) => Object.assign({ area: 'saude', unidade: '%', situacao: 'ok', valorAtual: 80, metaAtual: 85 }, extra);

test('pauta: fora da meta com e sem plano, metas em negociação, cobranças, ajudas e devoluções', () => {
  const pactos = GC.criarPactos({ agora: () => AGORA });
  const cobrancas = GC.criarCobrancas({ agora: () => AGORA - 60 * MIN });
  const ajudas = GC.criarAjudas({ agora: () => AGORA - 30 * MIN });
  const indicadores = [
    ind({ id: 'SAU01', nome: 'Ocupação de leitos', situacao: 'critico', valorAtual: 95, metaAtual: 85 }),
    ind({ id: 'SAU02', nome: 'Ocupação de UTI', situacao: 'atencao', valorAtual: 92, metaAtual: 90 }),
    ind({ id: 'SAU03', nome: 'Lotação das UBS', situacao: 'ok' }),
    ind({ id: 'SEG01', area: 'seguranca', nome: 'Outra pasta', situacao: 'critico' }),
  ];
  pactos.criarPlano({ id: 'SAU02', area: 'saude' }, { causa: 'Surto', acoes: [{ texto: 'Abrir leitos', prazo: '2026-11-01' }, { texto: 'Mutirão', prazo: '2026-12-01' }] });
  pactos.propor({ id: 'SAU03', area: 'saude' }, { valor: 80, prazo: '2027-06', motivo: 'Nova UBS abre em março' }, 'setor');
  // Cobrança respondida em 10 min (no prazo) e outra sem resposta (vencida: crítica, 30 min).
  const o = (id, sev) => ({ id, area: 'saude', titulo: id, bairroId: 'b1', severidade: sev, status: 'encaminhada' });
  const c1 = cobrancas.cobrar(o('oc-a', 'alta')).cobranca;
  cobrancas.responder(c1.id, { tipo: 'previsao', minutos: 120 });
  cobrancas.cobrar(o('oc-b', 'critica'));
  ajudas.pedir(o('oc-c', 'alta'), { para: 'seguranca', tipo: 'equipe', texto: 'Viatura' });
  const ocorrencias = [{ titulo: 'Dengue', tipo: 'surto', devolucoes: [{ de: 'saude', para: 'limpeza', motivo: 'Terreno', t: AGORA - MIN }] }];

  const p = GC.pautaReuniao({ area: 'saude', indicadores, pactos, cobrancas, ajudas, ocorrencias, agora: AGORA });
  assert.deepEqual([...p.foraDaMeta].map((f) => f.id), ['SAU01', 'SAU02']);
  assert.equal(p.foraDaMeta[0].plano, null);
  assert.equal(p.foraDaMeta[1].plano.vencidas, 1);
  assert.equal(p.semPlano, 1);
  assert.equal(p.acoesVencidas, 1);
  assert.equal(p.metas.emNegociacao[0].comQuem, 'prefeito');
  assert.equal(p.metas.semPacto, 2);
  assert.deepEqual({ ...p.cobrancas }, { total: 2, noPrazo: 1, vencidas: 1, abertas: 2 });
  assert.equal(p.ajudas.pedidos, 1);
  assert.equal(p.devolucoes.feitas, 1);
  assert.deepEqual([...p.itens].map((i) => i.tipo), ['sem_plano', 'plano_atrasado', 'meta_negociacao', 'cobrancas', 'ajudas', 'devolucoes']);
  assert.match(p.itens[0].texto, /Ocupação de leitos: 95%, meta 85%\. Sem plano de ação\./);
  assert.match(p.itens[1].texto, /Plano: 0 de 2 ações feitas, 1 atrasada\./);
});

test('pauta vazia quando está tudo na meta e nada aconteceu', () => {
  const p = GC.pautaReuniao({ area: 'saude', indicadores: [ind({ id: 'SAU03' })], agora: AGORA });
  assert.equal(p.itens.length, 0);
  assert.equal(p.metas.semPacto, 1);
});
