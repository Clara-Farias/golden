const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Caixa de entrada do secretário ("Para fazer hoje") e aviso antecipado de prazo.
const GC = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'caixa-entrada.js', 'resumo-dia.js');
const MIN = 60000;
const AGORA = 1_700_000_000_000;
GC.agora = () => AGORA;

// Ocorrência mínima: aberta há `idade` min com prazo de `prazo` min.
let n = 0;
const oc = (extra = {}) => Object.assign({
  id: `t-${++n}`, area: 'saude', titulo: `Ocorrência ${n}`, bairroId: GC.data.bairros[0].id, severidade: 'alta',
  status: 'encaminhada', criadaEm: AGORA - (extra.idade || 10) * MIN, prazoMin: extra.prazo || 600, equipeId: null,
}, extra);
const tipos = (caixa) => [...caixa.itens].map((i) => i.tipo); // array do vm vira array daqui

test('janela de 2 h: dentro entra, fora não, estourada é outro tipo, despachada sai', () => {
  const dentro = oc({ idade: 500, prazo: 600 }); // faltam 100 min
  const fora = oc({ idade: 100, prazo: 600 }); // faltam 500 min
  const estourada = oc({ idade: 700, prazo: 600 });
  const despachada = oc({ idade: 550, prazo: 600, equipeId: 'eq-saude-1' });
  assert.deepEqual([...GC.vaoEstourar([dentro, fora, estourada, despachada], AGORA)].map((o) => o.id), [dentro.id]);
  const caixa = GC.caixaDeEntrada({ ocorrencias: [dentro, fora, estourada, despachada], area: 'saude', agora: AGORA });
  assert.deepEqual(tipos(caixa), ['estourada', 'vai_estourar']);
  assert.match(caixa.itens[1].texto, /^Estoura em 1 h 40 min · sem equipe$/);
  assert.match(caixa.itens[0].texto, /^Estourou há 1 h 40 min/);
});

test('ordem: cobrança, estourada, vai estourar, devolvida, no local há muito tempo; uma vez cada ocorrência', () => {
  GC.cobrancas = GC.criarCobrancas({ agora: () => AGORA });
  const cobrada = oc({ idade: 700, prazo: 600 }); // estourada E cobrada: aparece só como cobrança
  GC.cobrancas.cobrar(cobrada);
  const devolvida = oc({ idade: 10, prazo: 1440, devolucoes: [{ de: 'educacao', para: 'saude', motivo: 'É posto de saúde', t: AGORA }] });
  const longa = oc({ status: 'em_campo', equipeId: 'eq-saude-2', despachadaEm: AGORA - 300 * MIN });
  const curta = oc({ status: 'em_campo', equipeId: 'eq-saude-3', despachadaEm: AGORA - 30 * MIN });
  const vai = oc({ idade: 590, prazo: 600 });
  const outraPasta = oc({ area: 'limpeza', idade: 590, prazo: 600 });
  const caixa = GC.caixaDeEntrada({ ocorrencias: [longa, devolvida, vai, cobrada, curta, outraPasta], cobrancas: GC.cobrancas, area: 'saude', agora: AGORA });
  assert.deepEqual(tipos(caixa), ['cobranca', 'vai_estourar', 'devolvida', 'no_local_longo']);
  assert.equal(caixa.itens[0].ocorrenciaId, cobrada.id);
  assert.equal(caixa.itens[0].naAba, true);
  assert.match(caixa.itens[2].texto, /Devolvida pela Secretaria de Educação: É posto de saúde/);
  assert.match(caixa.itens[3].texto, /Ambulância 02 no local há 5 h/);
  assert.equal(caixa.total, 4);
  assert.equal(caixa.porTipo.cobranca, 1);
});

test('cobrança de ocorrência que a aba não tem entra pelo retrato', () => {
  GC.cobrancas = GC.criarCobrancas({ agora: () => AGORA });
  GC.cobrancas.cobrar(oc({ id: 'longe', titulo: 'Só na outra aba', idade: 700, prazo: 600 }));
  const caixa = GC.caixaDeEntrada({ ocorrencias: [], cobrancas: GC.cobrancas, area: 'saude', agora: AGORA });
  assert.equal(caixa.itens[0].titulo, 'Só na outra aba');
  assert.equal(caixa.itens[0].naAba, false);
  assert.equal(GC.caixaDeEntrada({ ocorrencias: [], cobrancas: GC.cobrancas, area: 'limpeza', agora: AGORA }).total, 0);
});

test('Resumo do dia: o setor vê "Para fazer hoje" no primeiro destaque; todos veem o que vai estourar', () => {
  const vai = oc({ idade: 590, prazo: 600 });
  const caixa = GC.caixaDeEntrada({ ocorrencias: [vai], area: 'saude', agora: AGORA });
  const r = GC.resumoDoDia({ atencao: [], caixa, vaoEstourar: [vai], agora: AGORA });
  assert.equal(r.destaques[0].tipo, 'caixa');
  assert.match(r.destaques[0].rotulo, /^1 coisa para fazer hoje$/);
  assert.equal(r.totalDecisoes, 1);
  assert.ok(r.destaques.some((d) => d.tipo === 'antecipa' && /1 vai estourar em 2 h/.test(d.rotulo)));
  const prefeito = GC.resumoDoDia({ atencao: [], vaoEstourar: [vai], agora: AGORA });
  assert.equal(prefeito.destaques[0].tipo, 'alertas');
  assert.ok(prefeito.destaques.some((d) => d.tipo === 'antecipa'));
  assert.ok(!GC.resumoDoDia({ atencao: [], agora: AGORA }).destaques.some((d) => d.tipo === 'antecipa'));
});

test('Maia: "o que fazer hoje" para o setor e "o que vai estourar" para o prefeito', () => {
  const G = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'caixa-entrada.js', 'contrato.js', 'ia-roteiro.js');
  G.cobrancas = G.criarCobrancas();
  const store = G.criarStore(G.data);
  const ctx = (extra = {}) => Object.assign({ ocorrencias: store.ocorrencias(), memoria: [] }, extra);
  const setor = G.ia.perguntar('O que eu preciso fazer hoje?', ctx({ areasPerfil: ['saude'] }));
  assert.match(setor.texto, /para fazer hoje|Nada pendente agora/);
  const prefeito = G.ia.perguntar('O que vai estourar nas próximas 2 horas?', ctx());
  assert.match(prefeito.texto, /estourar o prazo nas próximas 2 horas/);
});

test('pedidos de ajuda: o recebido logo depois da cobrança; o seu parado antes de "equipe no local"', () => {
  const G = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'ajudas.js', 'caixa-entrada.js');
  G.agora = () => AGORA;
  const aj = G.criarAjudas({ agora: () => AGORA - 90 * MIN });
  const daSaude = oc({ area: 'saude', idade: 10, prazo: 1440 });
  const daSeg = oc({ area: 'seguranca', idade: 10, prazo: 1440 });
  aj.pedir(daSeg, { para: 'saude', tipo: 'equipe', texto: 'Ambulância de prontidão no jogo' });
  aj.pedir(daSaude, { para: 'limpeza', tipo: 'acao_conjunta', texto: 'Limpar o terreno ao lado da UBS' });
  const vai = oc({ area: 'saude', idade: 590, prazo: 600 });
  const caixa = G.caixaDeEntrada({ ocorrencias: [daSaude, daSeg, vai], ajudas: aj, area: 'saude', agora: AGORA });
  assert.deepEqual([...caixa.itens].map((i) => i.tipo), ['ajuda_recebida', 'vai_estourar', 'ajuda_parada']);
  assert.match(caixa.itens[0].texto, /Secretaria de Segurança pede equipe de apoio: Ambulância de prontidão no jogo/);
  assert.match(caixa.itens[2].texto, /Limpeza Urbana sem resposta há 30 min/);
});

test('metas na caixa do secretário; o diretor de unidade vê só o que foi delegado a ele', () => {
  const G = carregar('data.js', 'data-alertas.js', 'store.js', 'pactos.js', 'caixa-entrada.js');
  G.agora = () => AGORA;
  const pactos = G.criarPactos({ agora: () => AGORA });
  pactos.propor({ id: 'SAU01', area: 'saude' }, { valor: 85, prazo: '2027-03', motivo: 'Meta do plano' }, 'prefeito');
  pactos.criarPlano({ id: 'SAU02', area: 'saude' }, { causa: 'Surto', acoes: [{ texto: 'Abrir leitos', prazo: '2023-11-01' }] }); // AGORA é nov/2023
  const indicadores = [
    { id: 'SAU03', area: 'saude', nome: 'Lotação das UBS', situacao: 'critico', valorAtual: 95, metaAtual: 85, unidade: '%' },
    { id: 'SAU02', area: 'saude', nome: 'UTI', situacao: 'critico', valorAtual: 95, metaAtual: 90, unidade: '%' },
  ];
  const minha = oc({ area: 'saude', idade: 590, prazo: 600, delegadoA: 'u-saude-d1' });
  const deOutro = oc({ area: 'saude', idade: 590, prazo: 600 });
  const sec = G.caixaDeEntrada({ ocorrencias: [minha, deOutro], pactos, indicadores, area: 'saude', agora: AGORA });
  assert.deepEqual([...sec.itens].map((i) => i.tipo), ['vai_estourar', 'vai_estourar', 'meta_proposta', 'acao_vencida', 'meta_sem_plano']);
  assert.match(sec.itens[2].texto, /O prefeito propõe 85 até 2027-03/);
  assert.equal(sec.itens[4].indicadorId, 'SAU03', 'a UTI já tem plano');
  const dir = G.caixaDeEntrada({ ocorrencias: [minha, deOutro], pactos, indicadores, usuario: { id: 'u-saude-d1', nivel: 'unidade' }, area: 'saude', agora: AGORA });
  assert.deepEqual([...dir.itens].map((i) => i.ocorrenciaId), [minha.id]);
});
