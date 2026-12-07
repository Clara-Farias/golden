const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Operação da pasta: equipes, despacho, chegada, resolução, devolução, duplicadas e o registro entre abas.
const GC = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'perfil.js');
const INICIO = 1_700_000_000_000;
let agora = INICIO;
GC.agora = () => agora;

function novo() {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  const store = GC.criarStore(GC.data);
  const eventos = [];
  store.assinar((e) => eventos.push(e));
  return { store, eventos };
}
// Uma encaminhada de cada área, para os testes não dependerem de um id.
const encaminhadaDe = (store, area) => store.todas().find((o) => o.area === area && o.status === 'encaminhada');

test('equipes: 3 por pasta; quem nasce em campo ocupa uma equipe', () => {
  const { store } = novo();
  GC.data.areas.forEach((a) => assert.equal(GC.equipesDaArea(a.id).length, 3, a.id));
  const emCampo = store.todas().filter((o) => o.status === 'em_campo');
  assert.ok(emCampo.length > 0);
  emCampo.forEach((o) => assert.ok(o.equipeId, o.id));
  const eq = GC.situacaoEquipes(store, emCampo[0].area).find((e) => e.id === emCampo[0].equipeId);
  assert.equal(eq.situacao, 'no_local');
  assert.equal(eq.ocorrencia.id, emCampo[0].id);
});

test('despachar: só equipe livre da pasta, só em encaminhada sem equipe; chegar põe em campo', () => {
  const { store, eventos } = novo();
  const o = encaminhadaDe(store, 'saude');
  const livre = GC.equipeLivre(store, 'saude');
  assert.equal(store.despachar(o.id, 'eq-limpeza-1'), false, 'equipe de outra pasta');
  assert.equal(store.despachar(o.id, livre.id), true);
  assert.equal(store.despachar(o.id, livre.id), false, 'já tem equipe');
  assert.equal(eventos.at(-1).acao, 'despachar');
  assert.equal(GC.situacaoEquipes(store, 'saude').find((e) => e.id === livre.id).situacao, 'deslocamento');
  assert.match(GC.situacao(o), /^🚐 Ambulância \d\d a caminho/);
  const outra = store.todas().find((x) => x.area === 'saude' && x.status === 'encaminhada' && x.id !== o.id);
  if (outra) assert.equal(store.despachar(outra.id, livre.id), false, 'equipe ocupada');
  assert.equal(store.chegar(o.id), true);
  assert.equal(o.status, 'em_campo');
  assert.match(GC.situacao(o), /no local/);
  assert.equal(GC.situacaoEquipes(store, 'saude').find((e) => e.id === livre.id).situacao, 'no_local');
});

test('resolver guarda a evidência e libera a equipe; a cobrança aberta encerra junto', () => {
  const { store } = novo();
  const o = store.todas().find((x) => x.area === 'saude' && GC.estourada(x));
  store.agir(o.id, 'cobrar');
  const eq = GC.equipeLivre(store, 'saude');
  store.despachar(o.id, eq.id);
  store.chegar(o.id);
  assert.equal(store.resolver(o.id, 'Leitos liberados', { foto: 'data:image/jpeg;base64,AA', quem: 'Marina' }), true);
  assert.equal(o.evidencia.texto, 'Leitos liberados');
  assert.equal(o.evidencia.foto, 'data:image/jpeg;base64,AA');
  assert.equal(GC.situacaoEquipes(store, 'saude').find((e) => e.id === eq.id).situacao, 'livre');
  assert.equal(GC.cobrancas.daOcorrencia(o.id).estado, 'encerrada');
});

test('o passo automático não toca ocorrência despachada pelo secretário', () => {
  const { store } = novo();
  const comuns = () => store.ocorrencias().filter((o) => !GC.motivosAtencao(o).length && o.status === 'encaminhada');
  comuns().forEach((o) => { const e = GC.equipeLivre(store, o.area); if (e) store.despachar(o.id, e.id); });
  const despachadas = store.todas().filter((o) => o.despachoManual).map((o) => o.id);
  assert.ok(despachadas.length);
  for (let i = 0; i < 30; i++) {
    const id = store.passoAutomatico();
    if (id) assert.ok(!despachadas.includes(id), id);
  }
});

test('devolver: muda de pasta, volta a encaminhada, solta a equipe e encerra a cobrança', () => {
  const { store, eventos } = novo();
  const o = store.todas().find((x) => x.area === 'saude' && GC.estourada(x));
  const criada = o.criadaEm;
  store.agir(o.id, 'cobrar');
  store.despachar(o.id, GC.equipeLivre(store, 'saude').id);
  assert.equal(store.devolver(o.id, 'saude', 'x'), false, 'mesma pasta');
  assert.equal(store.devolver(o.id, 'educacao', ' '), false, 'sem motivo');
  assert.equal(store.devolver(o.id, 'educacao', 'É a creche, não a UBS'), true);
  assert.equal(o.area, 'educacao');
  assert.equal(o.areasEnvolvidas[0], 'educacao');
  assert.ok(!o.areasEnvolvidas.includes('saude'));
  assert.equal(o.status, 'encaminhada');
  assert.equal(o.equipeId, null);
  assert.equal(o.criadaEm, criada, 'o prazo segue contando');
  assert.deepEqual([o.devolucoes[0].de, o.devolucoes[0].para], ['saude', 'educacao']);
  assert.match(o.linhaTempo.at(-1).texto, /^↩ Devolvida pela Secretaria de Saúde à Secretaria de Educação/);
  assert.equal(eventos.at(-1).de, 'saude');
  const c = GC.cobrancas.daOcorrencia(o.id);
  assert.equal(c.estado, 'encerrada');
  assert.match(GC.resumoCobranca(c), /devolvida à Secretaria de Educação/);
});

test('juntar: a duplicada fecha sem entrar nos indicadores e a principal soma os afetados', () => {
  const { store } = novo();
  const daPasta = store.todas().filter((o) => o.area === 'infraestrutura' && o.status !== 'resolvida');
  const [p, d] = daPasta;
  const afetados = (p.afetados || 0) + (d.afetados || 0);
  const kpiAntes = JSON.stringify(store.desempenho(null).resumo);
  assert.equal(store.juntar(d.id, d.id), false);
  assert.equal(store.juntar(d.id, store.todas().find((o) => o.area === 'saude').id), false, 'outra pasta');
  assert.equal(store.juntar(d.id, p.id), true);
  assert.equal(d.status, 'resolvida');
  assert.equal(d.duplicadaDe, p.id);
  assert.equal(p.afetados, afetados);
  assert.equal(GC.situacao(d), '🔗 Juntada a outra ocorrência');
  assert.equal(JSON.stringify(store.desempenho(null).resumo), kpiAntes, 'não conta como resolvida no prazo');
  assert.ok(!GC.candidatasDuplicada(store, p).some((x) => x.id === d.id));
});

test('candidatas para juntar: mesma pasta, mesmo tipo primeiro', () => {
  const { store } = novo();
  const o = store.todas().find((x) => x.area === 'infraestrutura' && x.status !== 'resolvida');
  const lista = GC.candidatasDuplicada(store, o);
  assert.ok(lista.length);
  lista.forEach((x) => { assert.equal(x.area, o.area); assert.notEqual(x.id, o.id); });
  const mesmoTipo = lista.findIndex((x) => x.tipo !== o.tipo);
  if (mesmoTipo > 0) assert.ok(lista.slice(0, mesmoTipo).every((x) => x.tipo === o.tipo));
});

test('registro: duas abas aplicam o mesmo evento; reaplicar não duplica', () => {
  const m = {};
  const A = { ler: (k) => (m[k] ? JSON.parse(m[k]) : null), gravar: (k, v) => { m[k] = JSON.stringify(v); } };
  const op1 = GC.criarOperacao({ armazenamento: A, agora: () => agora });
  const op2 = GC.criarOperacao({ armazenamento: A, agora: () => agora });
  const { store: s1 } = novo();
  const s2 = GC.criarStore(GC.data);
  const o = encaminhadaDe(s1, 'limpeza');
  const eq = GC.equipeLivre(s1, 'limpeza');
  assert.equal(GC.aplicarOperacao(s1, { tipo: 'despachar', oid: o.id, equipeId: eq.id, t: agora }), true);
  const e = op1.registrar({ tipo: 'despachar', oid: o.id, area: 'limpeza', equipeId: eq.id });
  assert.ok(e.id);
  const aplicados = new Set();
  op2.pendentes(aplicados).forEach((x) => { assert.equal(GC.aplicarOperacao(s2, x), true); aplicados.add(x.id); });
  assert.equal(s2.buscar(o.id).equipeId, eq.id);
  assert.equal(op2.pendentes(aplicados).length, 0);
  assert.equal(GC.aplicarOperacao(s2, e), false, 'reaplicar não despacha de novo');
  op1.registrar({ tipo: 'devolver', oid: o.id, area: 'limpeza', para: 'infraestrutura', motivo: 'É bueiro', tipoOcorrencia: o.tipo });
  assert.equal(JSON.stringify(op2.devolucoesPorTipo()), JSON.stringify({ [o.tipo]: 1 }));
  assert.equal(op1.registrar({ tipo: 'inventado', oid: 'x' }), null);
});

test('permissões: só o secretário da pasta opera, e só ocorrência aberta', () => {
  const { store } = novo();
  const o = encaminhadaDe(store, 'saude');
  const setor = { id: 'setor', area: 'saude' };
  GC.TIPOS_OPERACAO.forEach((a) => {
    assert.equal(GC.podeOperar(a, o, setor), true, a);
    assert.equal(GC.podeOperar(a, o, { id: 'setor', area: 'limpeza' }), false, a);
    assert.equal(GC.podeOperar(a, o, { id: 'prefeito' }), false, a);
  });
  assert.equal(GC.podeOperar('despachar', Object.assign({}, o, { status: 'resolvida' }), setor), false);
});

test('Maia: equipes livres para o secretário e por pasta para o prefeito', () => {
  const G = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'contrato.js', 'ia-roteiro.js');
  G.cobrancas = G.criarCobrancas();
  const store = G.criarStore(G.data);
  G.storeAtual = store;
  const ctx = (extra = {}) => Object.assign({ ocorrencias: store.ocorrencias(), memoria: [] }, extra);
  let r = G.ia.perguntar('Quais equipes estão livres?', ctx({ areasPerfil: ['saude'] }));
  assert.match(r.texto, /Ambulância 0\d/);
  r = G.ia.perguntar('Quais equipes estão livres?', ctx());
  assert.match(r.texto, /Livres por pasta/);
  assert.equal(r.grafico.rotulos.length, G.data.areas.length);
});

test('delegar: só a diretor de unidade da pasta; o diretor opera só o que é dele', () => {
  const G = carregar('data.js', 'data-alertas.js', 'data-usuarios.js', 'data-equipes.js', 'store.js', 'operacao.js', 'perfil.js');
  G.cobrancas = G.criarCobrancas();
  const store = G.criarStore(G.data);
  G.storeAtual = store;
  const o = store.todas().find((x) => x.area === 'saude' && x.status === 'encaminhada');
  const outra = store.todas().find((x) => x.area === 'saude' && x.status === 'encaminhada' && x.id !== o.id);
  const diretora = G.data.usuarios.find((u) => u.id === 'u-saude-d1');
  assert.equal(diretora.nivel, 'unidade');
  assert.equal(G.usuarioDoPerfil({ id: 'setor', area: 'saude' }).nivel, 'secretario');
  assert.equal(store.delegar(o.id, 'u-limpeza-d1'), false, 'diretor de outra pasta');
  assert.equal(store.delegar(o.id, 'u-saude'), false, 'o secretário não é diretor');
  assert.equal(store.delegar(o.id, 'u-saude-d1'), true);
  assert.equal(store.delegar(o.id, 'u-saude-d1'), false, 'já delegada');
  assert.match(o.linhaTempo.at(-1).texto, /^👤 Delegada a Ana Beatriz Souza \(UBS Central\)$/);
  const setor = { id: 'setor', area: 'saude' };
  assert.equal(G.podeOperar('despachar', o, setor, diretora), true);
  assert.equal(G.podeOperar('devolver', o, setor, diretora), false);
  assert.equal(G.podeOperar('delegar', o, setor, diretora), false);
  assert.equal(G.podeOperar('despachar', outra, setor, diretora), false, 'não delegada a ela');
  assert.equal(G.podeOperar('delegar', o, setor, null), true, 'o secretário delega');
  G.cobrancas.cobrar(Object.assign({}, o, { status: 'encaminhada' }));
  const c = G.cobrancas.aberta(o.id);
  assert.equal(G.podeNaCobranca('responder', c, setor, diretora), true);
  assert.equal(G.podeNaCobranca('responder', Object.assign({}, c, { ocorrenciaId: outra.id }), setor, diretora), false);
  assert.equal(G.aplicarOperacao(store, { tipo: 'delegar', oid: o.id, usuarioId: null, t: Date.now() }), true);
  assert.equal(o.delegadoA, null);
});
