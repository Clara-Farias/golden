const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// O lado da secretaria (e do morador) depois de uma ação do prefeito: priorizar chega à aba da pasta e à caixa,
// reabrir volta o protocolo do morador, e definir a pasta solta o que era da pasta que saiu.
const GC = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'acoes-prefeito.js',
  'data-usuarios.js', 'perfil.js', 'caixa-entrada.js', 'data-pedidos.js', 'pedidos.js', 'conta-cidadao.js');
const MIN = 60000;
const INICIO = Date.UTC(2026, 10, 5, 12);
let agora = INICIO;
GC.agora = () => agora;
const memoria = () => { const m = {}; return { ler: (k) => m[k], gravar: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const aberta = (store, extra = () => true) => store.ocorrencias().find((o) => o.status === 'encaminhada' && !o.equipeId && !o.pontoId && extra(o));

function duasAbas() {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  return { prefeito: GC.criarStore(GC.data), pasta: GC.criarStore(GC.data), op: GC.criarOperacao({ agora: () => agora }) };
}

test('priorizar viaja pelo registro: a aba da pasta encurta o mesmo prazo, uma vez', () => {
  const { prefeito, pasta, op } = duasAbas();
  const o = aberta(prefeito);
  const t = agora;
  assert.equal(prefeito.agir(o.id, 'priorizar', t), true);
  assert.ok(GC.TIPOS_GABINETE.includes('priorizar'));
  const ev = op.registrar({ tipo: 'priorizar', oid: o.id, area: o.area, titulo: o.titulo, quem: 'Helena' });
  assert.ok(ev, 'o registro aceita a priorização');
  assert.equal(GC.aplicarOperacao(pasta, ev), true);
  const x = pasta.buscar(o.id);
  assert.equal(x.acaoPrefeito, 'priorizar');
  assert.equal(x.prazoMin, prefeito.buscar(o.id).prazoMin, 'o mesmo prazo nas duas abas');
  assert.equal(x.prazoSolucaoMin, prefeito.buscar(o.id).prazoSolucaoMin);
  assert.deepEqual([...GC.acoesFeitas(x)], ['priorizar']);
  assert.equal(GC.aplicarOperacao(pasta, ev), false, 'reaplicar não corta de novo');
  assert.equal(pasta.priorizar(o.id), false);
});

test('priorizar põe a ocorrência na caixa da pasta até sair equipe', () => {
  const { prefeito } = duasAbas();
  // Uma com folga (fora de "vai estourar" mesmo com o prazo cortado), para o tipo próprio aparecer.
  const o = aberta(prefeito, (x) => GC.prazoDe(x).atendimento.restanteMin > 2 * GC.JANELA_ANTECIPA_MIN + 10);
  assert.ok(o, 'há uma encaminhada com folga');
  prefeito.agir(o.id, 'priorizar');
  const caixa = () => GC.caixaDeEntrada({ ocorrencias: prefeito.ocorrencias(), area: o.area, agora }).itens;
  const it = caixa().find((i) => i.ocorrenciaId === o.id);
  assert.equal(it.tipo, 'priorizada');
  assert.match(it.texto, /^Equipe em campo em até/);
  assert.equal(GC.TIPOS_CAIXA.priorizada.passo, 'Despachar equipe');
  prefeito.despachar(o.id, GC.equipeLivre(prefeito, o.area).id);
  assert.ok(!caixa().some((i) => i.tipo === 'priorizada' && i.ocorrenciaId === o.id), 'com equipe, sai da caixa');
});

test('reabrir um pedido de morador volta o protocolo, guarda a evidência e avisa de novo', () => {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  const r = GC.criarPedidos({ agora: () => agora, armazenamento: memoria() });
  const store = GC.criarStore(GC.data);
  const b = GC.data.bairros[0];
  const a = r.abrir({ tipo: 'buraco', lat: b.centro[0], lng: b.centro[1], bairroId: b.id, descricao: 'Buraco grande' });
  GC.aplicarPedidos(store, r, () => agora);
  const o = store.buscar(`pc-${a.ponto.id}`);
  store.resolver(o.id, 'Buraco tapado', { quem: 'Equipe' });
  GC.sincronizarPedido(r, o);
  assert.equal(r.ponto(a.ponto.id).situacao, 'resolvido');

  agora += 60 * MIN;
  assert.equal(store.reabrir(o.id, 'cidadao', 'O buraco abriu de novo'), true);
  assert.equal(GC.sincronizarPedido(r, o), true);
  const p = r.ponto(a.ponto.id);
  assert.equal(p.situacao, 'encaminhado');
  assert.match(p.detalhe, /^Reaberto pela Prefeitura/);
  assert.equal(p.evidencia, null);
  assert.equal(p.evidenciasAnteriores[0].texto, 'Buraco tapado');
  assert.equal(p.linha.at(-1).reaberto, true);
  assert.equal(GC.sincronizarPedido(r, o), false, 'a mesma reabertura não volta duas vezes');

  // A conta do morador recebe um aviso novo (chave com a vez da reabertura).
  const avisos = GC.notificacoesCidadao({ id: 'cid-x', lidas: [`ped:${a.pedido.protocolo}:encaminhado`] }, {
    pedidos: { daConta: () => [Object.assign({}, a.pedido, { ponto: p })] }, ouvidoria: null, agendamentos: null, participacao: null,
  });
  assert.equal(avisos.avisos[0].chave, `ped:${a.pedido.protocolo}:encaminhado:r1`);
  assert.equal(avisos.naoLidas, 1);

  // Resolvida de novo: anda para a frente com a evidência nova.
  store.resolver(o.id, 'Recapeado', { quem: 'Equipe' });
  GC.sincronizarPedido(r, o);
  assert.equal(r.ponto(a.ponto.id).situacao, 'resolvido');
  assert.equal(r.ponto(a.ponto.id).evidencia.texto, 'Recapeado');
});

test('definir a pasta: solta a delegação ao secretário da pasta que saiu e o diretor dela', () => {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  const store = GC.criarStore(GC.data);
  const ap = GC.criarAcoesPrefeito({ agora: () => agora });
  const o = aberta(store, (x) => x.area === 'saude');
  const sec = GC.data.usuarios.find((x) => x.perfil === 'setor' && x.area === 'saude' && GC.nivelDe(x) !== 'unidade');
  const diretor = GC.data.usuarios.find((x) => x.perfil === 'setor' && x.area === 'saude' && GC.nivelDe(x) === 'unidade');
  const del = ap.delegar(o, { para: sec.id }, { usuarioId: 'u-prefeita', quem: 'Helena' }).registro;
  const exp = ap.pedirExplicacao(o, 'Por que demorou?', { usuarioId: 'u-prefeita', quem: 'Helena' }).registro;
  assert.equal(store.delegar(o.id, diretor.id), true);

  const eventos = [];
  store.assinar((e) => eventos.push(e));
  assert.equal(store.definirPasta(o.id, 'infraestrutura', 'É obra na calçada'), true);
  assert.equal(o.delegadoA, null, 'o diretor da Saúde não opera mais');
  const e = eventos.find((x) => x.acao === 'definir_pasta');
  assert.equal(e.de, 'saude');
  assert.equal(ap.aoMudarPasta(o.id, e.de, o.area), 1);
  assert.equal(ap.buscar(del.id).estado, 'encerrada');
  assert.match(ap.buscar(del.id).passos.at(-1).texto, /^passou à /);
  assert.equal(ap.buscar(exp.id).estado, 'aberta', 'a explicação continua devida');
  assert.equal(ap.aoMudarPasta(o.id, 'saude', 'saude'), 0, 'a mesma pasta não solta nada');
});

test('devolver também solta o diretor da pasta que devolveu', () => {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  const store = GC.criarStore(GC.data);
  const o = aberta(store, (x) => x.area === 'saude');
  const diretor = GC.data.usuarios.find((x) => x.perfil === 'setor' && x.area === 'saude' && GC.nivelDe(x) === 'unidade');
  store.delegar(o.id, diretor.id);
  assert.equal(store.devolver(o.id, 'limpeza', 'Não é da saúde'), true);
  assert.equal(o.delegadoA, null);
});
