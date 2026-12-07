const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Despesa de exercícios anteriores (DEA), fase 1: o registro (js/dea-registro.js), o efeito na execução
// (GC.orcamento.execucao e GC.orcamento.dea), o risco nos contratos (riscoDea), as ordens com custo
// (js/tarefas.js + js/ordens-custo.js) e o sinal "vira_dea" da Maia.
// Spec: docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md.
const DADOS = ['icones.js', 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-vigilancia.js',
  'data-eventos.js', 'data-gestao.js', 'data-secretarias.js', 'data-usuarios.js', 'fontes-dados.js', 'tarefas.js', 'ia/sinais.js'];
const novo = (opcoes = {}) => carregar(Object.assign({ cidade: 'media' }, opcoes), ...DADOS);

const SEC = { id: 'u-mobilidade', nome: 'Secretário de Mobilidade' };
const CTL = { id: 'u-controle', nome: 'Controle interno' };
const PREF = { id: 'u-prefeita', nome: 'Prefeita' };
const base = (extra = {}) => Object.assign({ credor: 'Pavimenta Serra', competencia: '2025-12', valorMi: 0.5, area: 'mobilidade', programa: 'mob-vias', motivo: 'documento_depois', descricao: 'x' }, extra);
const comDocs = (GC, id) => ['atesto', 'nota', 'dotacaoOrigem'].forEach((d) => GC.registroDEA.marcarDocumento(id, d, SEC));

test('motivos: os que pedem apuração são "sem contrato" e "ordem sem orçamento"', () => {
  const GC = novo();
  const apura = Object.entries(GC.MOTIVOS_DEA).filter(([, m]) => m.pedeApuracao).map(([id]) => id).sort();
  assert.deepEqual(apura, ['ordem_sem_dotacao', 'sem_contrato']);
});

test('abrir: competência de ano fechado e até 5 anos; programa da pasta', () => {
  const GC = novo();
  const reg = GC.registroDEA;
  assert.equal(reg.abrir(base({ competencia: '2026-03' }), SEC).motivo, 'competencia'); // o ano de hoje ainda não fechou
  assert.equal(reg.abrir(base({ competencia: '2020-06' }), SEC).motivo, 'prescrita');
  assert.equal(reg.abrir(base({ programa: 'sau-hospitalar' }), SEC).motivo, 'programa');
  assert.equal(reg.abrir(base({ valorMi: 0 }), SEC).motivo, 'valor');
  const r = reg.abrir(base(), SEC);
  assert.ok(r.ok);
  assert.equal(r.processo.status, 'pendente');
});

test('quatro olhos: quem abriu não confere; quem conferiu não reconhece; favorável pede os documentos', () => {
  const GC = novo();
  const reg = GC.registroDEA;
  const { processo: p } = reg.abrir(base(), SEC);
  assert.equal(reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, SEC).motivo, 'mesma_pessoa');
  assert.equal(reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, CTL).motivo, 'documentos');
  comDocs(GC, p.id);
  assert.ok(reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, CTL).ok);
  assert.equal(reg.reconhecer(p.id, {}, CTL).motivo, 'mesma_pessoa');
  assert.ok(reg.reconhecer(p.id, {}, SEC).ok);
  assert.ok(reg.empenhar(p.id, SEC).ok);
  assert.equal(reg.buscar(p.id).status, 'empenhado');
});

test('quem deu a ordem não confere nem reconhece a dívida que a ordem criou', () => {
  const GC = novo();
  const reg = GC.registroDEA;
  const { processo: p } = reg.abrir(base({ motivo: 'ordem_sem_dotacao', origem: { tipo: 'ordem', ordemDe: PREF.id } }), SEC);
  comDocs(GC, p.id);
  assert.equal(reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, PREF).motivo, 'propria_ordem');
  assert.ok(reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, CTL).ok);
  assert.equal(reg.reconhecer(p.id, {}, PREF).motivo, 'propria_ordem');
  assert.ok(reg.pedeApuracao(reg.buscar(p.id)));
});

test('reconhecer sai do disponível do programa: a execução e o GC.orcamento.dea seguem o registro', () => {
  const GC = novo();
  const reg = GC.registroDEA;
  const antes = GC.orcamento.programa('mob-vias');
  const { processo: p } = reg.abrir(base({ valorMi: 0.5 }), SEC);
  comDocs(GC, p.id);
  reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, CTL);
  reg.reconhecer(p.id, {}, SEC);
  const depois = GC.orcamento.programa('mob-vias');
  assert.equal(depois.deaMi, 0.5);
  assert.ok(Math.abs(antes.disponivelMi - depois.disponivelMi - 0.5) < 0.02, 'o disponível cai o valor reconhecido');
  assert.equal(depois.liquidadoMi, antes.liquidadoMi, 'reconhecido ainda não liquida');
  reg.empenhar(p.id, SEC);
  assert.ok(Math.abs(GC.orcamento.programa('mob-vias').liquidadoMi - antes.liquidadoMi - 0.5) < 0.02, 'empenhado liquida e paga');
  const d = GC.orcamento.dea({ area: 'mobilidade' });
  assert.equal(d.totalMi, 0.5);
  assert.equal(d.porMotivo[0].id, 'documento_depois');
});

test('reconhecer acima do disponível é recusado (peça remanejamento antes)', () => {
  const GC = novo();
  const reg = GC.registroDEA;
  const disp = GC.orcamento.programa('mob-vias').disponivelMi;
  const { processo: p } = reg.abrir(base({ valorMi: disp + 1 }), SEC);
  comDocs(GC, p.id);
  reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, CTL);
  assert.equal(reg.reconhecer(p.id, {}, SEC).motivo, 'disponivel');
});

test('risco nos contratos: o serviço que vence antes de 31/12 sem decisão e a obra além da vigência', () => {
  const GC = novo();
  const com = GC.contratos.lista().filter((c) => c.riscoDea).map((c) => c.id);
  assert.ok(com.includes('ct-ti'));
  assert.ok(com.includes('obra:galeria-xv'));
  assert.ok(!com.includes('ct-onibus'), 'concessão fica de fora');
  assert.ok(!com.includes('ct-lixo'), 'vence depois de 31/12');
  assert.ok(GC.contratos.lista().filter((c) => c.situacao === 'encerrado').every((c) => !c.riscoDea));
  // Encaminhado (prorrogar), sai do risco.
  const r = GC.registroContratos.encaminhar('ct-ti', { saida: 'prorrogar', quem: 'u-gabinete', quemNome: 'Chefe de gabinete' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(GC.contratos.buscar('ct-ti').riscoDea, null);
});

test('ordem com custo: sem disponível sai do mesmo jeito, marcada; feita e sem empenho entra no risco', () => {
  const GC = novo();
  const disp = GC.orcamento.programa('mob-vias').disponivelMi;
  const agora = GC.agora ? GC.agora() : Date.now();
  const d = { texto: 'Recapear a Rua das Flores', area: 'mobilidade', prazoEm: agora + 3 * 86400000, contexto: { tipo: 'avulsa' } };
  assert.equal(GC.tarefas.passar(Object.assign({}, d, { custo: { valorMi: 0.2, programa: 'sau-hospitalar' } }), PREF).motivo, 'custo');
  const r = GC.tarefas.passar(Object.assign({}, d, { custo: { valorMi: disp + 1, programa: 'mob-vias' } }), PREF);
  assert.ok(r.ok);
  assert.equal(r.tarefa.custo.semOrcamento, true);
  assert.equal(GC.ordensCusto.riscoDea().length, 0, 'a fazer ainda não gastou nada');
  GC.tarefas.iniciar(r.tarefa.id, SEC);
  const risco = GC.ordensCusto.riscoDea();
  assert.equal(risco.length, 1);
  assert.equal(risco[0].ordemDe, PREF.id);
  assert.ok(GC.orcamento.dea().risco.ordens.length === 1);
  assert.ok(GC.tarefas.marcarEmpenhada(r.tarefa.id, SEC).ok);
  assert.equal(GC.ordensCusto.riscoDea().length, 0);
});

test('sinal "vira_dea": lê o mesmo riscoDea dos contratos e as ordens por pasta', () => {
  const GC = novo();
  const sinais = GC.geradoresSinal.vira_dea({ agora: Date.now() });
  const doTi = sinais.find((s) => s.alvo === 'ct-ti');
  assert.ok(doTi);
  assert.equal(doTi.valorMi, GC.contratos.buscar('ct-ti').riscoDea.valorMi);
  assert.ok(doTi.fontes.every((f) => GC.fonteDados(f)), 'fonte fora do catálogo');
  assert.ok(GC.ICONES[GC.tipoSinal('vira_dea').emoji]);
});
