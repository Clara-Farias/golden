const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// DEA, fase 3: regras medidas e de fábrica (js/regras-alerta.js, js/data-alertas.js), a seção "dea" dos relatórios
// (js/relatorios.js), o widget (js/widgets/dea.js), o tema da Maia (js/ia/tema-dea.js) e o termo de reconhecimento
// (GC.iaRascunho.termoReconhecimento). Tudo lê GC.orcamento.dea / riscoDea, a mesma conta da tela.
// Spec: docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md.
const DADOS = ['icones.js', 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
  'data-gestao.js', 'data-secretarias.js', 'data-usuarios.js', 'fontes-dados.js', 'tarefas.js', 'store.js', 'relatorios.js', 'contrato.js', 'ia-roteiro.js'];
const montar = () => carregar({ cidade: 'media' }, ...DADOS);
const SEC = { id: 'u-mobilidade', nome: 'Fernanda Lima' };
const CTL = { id: 'u-controle', nome: 'Beatriz Soares' };
// Um processo de Mobilidade conferido (esperando o reconhecimento).
function conferido(G, extra = {}) {
  const { processo: p } = G.registroDEA.abrir(Object.assign({ credor: 'Pavimenta Serra Ltda.', competencia: '2025-12', valorMi: 0.4, area: 'mobilidade', programa: 'mob-vias', motivo: 'ordem_sem_dotacao', descricao: 'Recapeamento emergencial.', origem: { tipo: 'ordem', ordemDe: 'u-prefeita' } }, extra), SEC);
  ['atesto', 'nota', 'dotacaoOrigem'].forEach((d) => G.registroDEA.marcarDocumento(p.id, d, SEC));
  G.registroDEA.conferir(p.id, { parecer: 'favoravel', nota: 'Atestado.' }, CTL);
  return G.registroDEA.buscar(p.id);
}

test('regras de fábrica: desligadas, sem disparos, medidas pela fonte certa', () => {
  const G = montar();
  const fonte = { 'contrato pode virar DEA': 'contrato', 'DEA acima do comum': 'orcamento_programa' };
  Object.entries(fonte).forEach(([tipo, f]) => {
    const r = G.data.regras[tipo];
    assert.ok(r, tipo);
    assert.equal(r.disparos30d, 0, tipo);
    assert.equal(G.fonteDaRegra(r), f, tipo);
  });
});

test('"contrato pode virar DEA": os alvos são os contratos com riscoDea (com pasta), no valor da tela', () => {
  const G = montar();
  const reg = G.data.regras['contrato pode virar DEA'];
  const alvos = G.alvosQuePassam(reg);
  const esperados = G.contratos.lista().filter((c) => c.riscoDea && c.area && c.situacao !== 'encerrado').map((c) => c.id).sort();
  assert.deepEqual(alvos.map((a) => a.id).sort(), esperados);
  const luz = alvos.find((a) => a.id === 'ct-luz');
  assert.equal(luz.valores.risco_dea_mi, G.contratos.buscar('ct-luz').riscoDea.valorMi);
});

test('"DEA acima do comum": passa quando a DEA reconhecida chega a 2% da dotação do programa', () => {
  const G = montar();
  const reg = G.data.regras['DEA acima do comum'];
  assert.equal(G.alvosQuePassam(reg).length, 0, 'sem DEA, nada passa');
  const dot = G.orcamento.programa('mob-vias').dotacaoAtualMi;
  const p = conferido(G, { valorMi: Math.round(dot * 0.025 * 100) / 100, origem: null, motivo: 'documento_depois' });
  assert.ok(G.registroDEA.reconhecer(p.id, {}, SEC).ok);
  const alvos = G.alvosQuePassam(reg);
  assert.equal(alvos.map((a) => a.id).join(','), 'mob-vias');
  assert.ok(alvos[0].valores.dea_pct >= 2);
});

test('relatório: a seção "dea" no executivo e no da secretaria, com o processo e o risco no título', () => {
  const G = montar();
  const st = G.criarStore(G.data);
  const p = conferido(G);
  G.registroDEA.reconhecer(p.id, {}, SEC);
  const exec = G.montarRelatorio(st, { tipo: 'executivo', alvo: '-', periodo: '30' });
  const s = exec.secoes.find((x) => x.id === 'dea');
  assert.ok(s);
  assert.match(s.titulo, /Exercícios anteriores/);
  assert.match(s.titulo, /podem virar dívida até 31\/12/);
  assert.match(s.titulo, /pede apuração/);
  assert.ok(JSON.stringify(s).includes('Pavimenta Serra'));
  const sec = G.montarRelatorio(st, { tipo: 'secretaria', alvo: 'saude', periodo: '30' });
  const ss = sec.secoes.find((x) => x.id === 'dea');
  assert.ok(ss);
  assert.ok(!JSON.stringify(ss).includes('Pavimenta Serra'), 'o da Saúde não traz o processo da Mobilidade');
});

test('Maia: o tema responde o risco e o ano com os números de GC.orcamento.dea', () => {
  const G = montar();
  const st = G.criarStore(G.data);
  const perguntar = (t, ctx = {}) => G.ia.perguntar(t, Object.assign({ ocorrencias: st.todas() }, ctx));
  const d = G.orcamento.dea();
  const r = perguntar('O que pode virar dívida de exercícios anteriores este ano?');
  assert.equal(r.memoria.tema, 'dea');
  assert.ok(r.texto.includes(`R$ ${d.risco.riscoMi.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`), r.texto);
  const setor = perguntar('Quanto o orçamento deste ano paga de exercícios anteriores?', { areasPerfil: ['saude'] });
  assert.equal(setor.memoria.tema, 'dea');
  assert.match(setor.texto, /^Na Saúde|^Na /);
});

test('termo de reconhecimento: dados do processo, trechos a confirmar e a apuração quando o motivo pede', () => {
  const G = montar();
  const p = conferido(G);
  const t = G.iaRascunho.termoReconhecimento(p);
  assert.equal(t.tipo, 'termo');
  assert.match(t.texto, /art\. 37 da Lei nº 4\.320\/1964/);
  assert.match(t.texto, /Pavimenta Serra Ltda\./);
  assert.match(t.texto, /Competência: 12\/2025/);
  assert.match(t.texto, /art\. 60/);
  assert.ok(t.confirmar.includes('número do processo'));
  // Pelo chat: o pedido cita o credor.
  const st = G.criarStore(G.data);
  const r = G.ia.perguntar('Escreva o termo de reconhecimento da dívida da Pavimenta Serra', { ocorrencias: st.todas() });
  assert.equal(r.cenario, 'rascunho');
  assert.equal(r.documento.tipo, 'termo');
  assert.equal(r.acoes[0].payload.rota.dea, p.id);
});
