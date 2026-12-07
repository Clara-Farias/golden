const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Pedido do cidadão: protocolo, relatos repetidos, situação, avaliação, a ocorrência no painel e a satisfação.
const GC = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'data-pedidos.js', 'pedidos.js', 'satisfacao.js');
const INICIO = 1_700_000_000_000;
let agora = INICIO;
GC.agora = () => agora;

const bairro = GC.data.bairros[0];
const [lat, lng] = bairro.centro;
// Um registro novo, com a memória compartilhada entre "abas" quando pedido.
function registro(memoria = {}) {
  return GC.criarPedidos({ agora: () => agora, armazenamento: { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } } });
}
const abrir = (r, extra = {}) => r.abrir(Object.assign({ tipo: 'buraco', lat, lng, bairroId: bairro.id, descricao: 'Buraco grande' }, extra));

test('começa com os pedidos de demonstração e protocolos únicos', () => {
  agora = INICIO;
  const r = registro();
  assert.ok(r.pontos().length >= 4);
  const protos = r.pedidos().map((p) => p.protocolo);
  assert.equal(new Set(protos).size, protos.length);
  assert.equal(r.meus().length, 0);
  assert.equal(r.pontos().find((p) => p.id === 'pt-d1').relatos, 9);
});

test('abrir valida tipo, local e bairro, e gera protocolo crescente', () => {
  const r = registro();
  assert.equal(r.abrir({ tipo: 'xyz', lat, lng, bairroId: bairro.id }).motivo, 'tipo');
  assert.equal(r.abrir({ tipo: 'buraco', lat: NaN, lng, bairroId: bairro.id }).motivo, 'local');
  assert.equal(r.abrir({ tipo: 'buraco', lat, lng, bairroId: 'nao-existe' }).motivo, 'fora');
  assert.equal(abrir(r, { foto: 'nao-e-imagem' }).motivo, 'foto');
  const a = abrir(r);
  const b = abrir(r, { tipo: 'bueiro' });
  assert.ok(a.ok && b.ok);
  assert.match(a.pedido.protocolo, /^\d{4}-\d{6}$/);
  assert.ok(b.pedido.protocolo > a.pedido.protocolo);
  assert.equal(a.ponto.situacao, 'recebido');
  assert.equal(r.meus().length, 2);
  assert.equal(r.doProtocolo(a.pedido.protocolo).ponto.id, a.ponto.id);
});

test('perto respeita o tipo e o raio, e acha ocorrência aberta da store', () => {
  const r = registro();
  const a = abrir(r);
  assert.equal(r.perto('buraco', lat + 0.0002, lng).ponto.id, a.ponto.id); // ~22 m
  assert.equal(r.perto('buraco', lat + 0.002, lng), null); // ~220 m
  assert.equal(r.perto('bueiro', lat, lng), null);
  const store = GC.criarStore(GC.data);
  const oc10 = store.buscar('oc-10');
  const p = r.perto('buraco', oc10.lat, oc10.lng + 0.0001, store.ocorrencias());
  assert.equal(p.ocorrencia.id, 'oc-10');
  // Confirmado pelo morador: o ponto adota a ocorrência e a situação dela.
  const c = abrir(r, { lat: oc10.lat, lng: oc10.lng, bairroId: oc10.bairroId, ocorrencia: oc10 });
  assert.equal(c.ponto.ocorrenciaId, 'oc-10');
  assert.equal(c.ponto.situacao, 'encaminhado');
  assert.equal(r.perto('buraco', oc10.lat, oc10.lng, store.ocorrencias()).ponto.id, c.ponto.id);
});

test('também vi isso soma relato com protocolo próprio, sem ponto novo', () => {
  const r = registro();
  const a = abrir(r);
  const n = r.pontos().length;
  const b = r.reforcar(a.ponto.id, { descricao: '' });
  assert.ok(b.ok);
  assert.equal(r.pontos().length, n);
  assert.equal(r.ponto(a.ponto.id).relatos, 2);
  assert.notEqual(b.pedido.protocolo, a.pedido.protocolo);
  assert.equal(r.relatosDe(a.ponto.id).length, 2);
});

test('a situação só anda para a frente e só grava quando muda', () => {
  const r = registro();
  const a = abrir(r);
  assert.ok(r.atualizar(a.ponto.id, 'encaminhado', { detalhe: 'Na fila' }));
  assert.equal(r.atualizar(a.ponto.id, 'encaminhado', { detalhe: 'Na fila' }), false);
  assert.ok(r.atualizar(a.ponto.id, 'encaminhado', { detalhe: 'Equipe a caminho' }));
  assert.ok(r.atualizar(a.ponto.id, 'em_campo'));
  assert.equal(r.atualizar(a.ponto.id, 'encaminhado'), false);
  assert.equal(r.ponto(a.ponto.id).situacao, 'em_campo');
  assert.ok(r.atualizar(a.ponto.id, 'resolvido', { evidencia: { texto: 'Tapado', foto: null } }));
  assert.equal(r.ponto(a.ponto.id).evidencia.texto, 'Tapado');
  assert.equal(r.reforcar(a.ponto.id).motivo, 'estado');
});

test('avaliação: só pedido deste aparelho, resolvido, nota de 1 a 5, uma vez', () => {
  const r = registro();
  const a = abrir(r);
  assert.equal(r.avaliar(a.pedido.protocolo, { nota: 5, resolvido: true }).motivo, 'estado');
  r.atualizar(a.ponto.id, 'resolvido');
  assert.equal(r.avaliar(a.pedido.protocolo, { nota: 7, resolvido: true }).motivo, 'nota');
  assert.equal(r.avaliar(a.pedido.protocolo, { nota: 4 }).motivo, 'resolvido');
  assert.ok(r.avaliar(a.pedido.protocolo, { nota: 4, resolvido: true, comentario: 'ok' }).ok);
  assert.equal(r.avaliar(a.pedido.protocolo, { nota: 4, resolvido: true }).motivo, 'ja_avaliado');
  const alheio = r.pedidos().find((p) => !p.meu && !p.avaliacao);
  assert.equal(r.avaliar(alheio.protocolo, { nota: 4, resolvido: true }).motivo, 'estado');
});

test('fotos: só as mais novas ficam guardadas', () => {
  const r = registro();
  const foto = `data:image/jpeg;base64,${'A'.repeat(400)}`;
  for (let k = 0; k < GC.MAX_FOTOS_PEDIDO + 3; k++) { agora += 1000; abrir(r, { foto, lat: lat + k * 0.01 }); }
  assert.equal(r.pedidos().filter((p) => p.foto).length, GC.MAX_FOTOS_PEDIDO);
  assert.equal(abrir(r, { foto: `data:image/jpeg;base64,${'A'.repeat(GC.FOTO_PEDIDO_MAX_BYTES * 2)}` }).motivo, 'foto_grande');
});

test('duas abas: o que uma grava a outra lê', () => {
  const mem = {};
  const portal = registro(mem);
  const painel = registro(mem);
  const a = abrir(portal);
  assert.equal(painel.ponto(a.ponto.id).relatos, 1);
  painel.atualizar(a.ponto.id, 'em_campo');
  assert.equal(portal.doProtocolo(a.pedido.protocolo).ponto.situacao, 'em_campo');
});

// ---- no painel: o registro vira ocorrência na store e a situação volta ----
function painel() {
  agora = INICIO;
  GC.cobrancas = GC.criarCobrancas({ agora: () => agora });
  const r = registro();
  const store = GC.criarStore(GC.data);
  return { r, store };
}

test('aplicarPedidos cria a ocorrência pc-<ponto> uma vez, média e com origem do app', () => {
  const { r, store } = painel();
  const a = abrir(r);
  const criadas = GC.aplicarPedidos(store, r, () => agora);
  const o = store.buscar(`pc-${a.ponto.id}`);
  assert.ok(o);
  assert.ok(criadas.some((x) => x.id === o.id));
  assert.equal(o.severidade, 'media');
  assert.equal(o.fonte, 'App Cidadão');
  assert.equal(o.relatos, 1);
  assert.equal(GC.aplicarPedidos(store, r, () => agora).length, 0);
  assert.equal(r.ponto(a.ponto.id).situacao, 'encaminhado');
  assert.equal(r.ponto(a.ponto.id).ocorrenciaId, o.id);
  // Pontos já resolvidos não viram ocorrência.
  assert.equal(store.buscar('pc-pt-d3'), undefined);
});

test('o 10º relato do buraco sobe a ocorrência para alta, uma vez só', () => {
  const { r, store } = painel();
  GC.aplicarPedidos(store, r, () => agora);
  const o = store.buscar('pc-pt-d1');
  assert.equal(o.relatos, 9);
  assert.equal(o.severidade, 'media');
  r.reforcar('pt-d1', {});
  GC.aplicarPedidos(store, r, () => agora);
  assert.equal(o.relatos, 10);
  assert.equal(o.severidade, 'alta');
  assert.ok(o.linhaTempo.some((p) => /Passou de 10 relatos/.test(p.texto)));
  r.reforcar('pt-d1', {});
  GC.aplicarPedidos(store, r, () => agora);
  assert.equal(o.linhaTempo.filter((p) => /Passou de 10 relatos/.test(p.texto)).length, 1);
});

test('tipo cuja regra não mede relatos não sobe', () => {
  const { r, store } = painel();
  const a = abrir(r, { tipo: 'bueiro' });
  for (let k = 0; k < 15; k++) r.reforcar(a.ponto.id, {});
  GC.aplicarPedidos(store, r, () => agora);
  assert.equal(store.buscar(`pc-${a.ponto.id}`).severidade, 'media');
});

test('equipe, chegada, resolução, devolução e juntada viram a situação certa', () => {
  const { r, store } = painel();
  const a = abrir(r);
  GC.aplicarPedidos(store, r, () => agora);
  const o = store.buscar(`pc-${a.ponto.id}`);
  store.devolver(o.id, 'limpeza', 'É entulho, não buraco');
  GC.sincronizarPedido(r, o);
  assert.match(r.ponto(a.ponto.id).detalhe, /Passou para a/);
  const eq = GC.equipeLivre(store, 'limpeza');
  store.despachar(o.id, eq.id);
  GC.sincronizarPedido(r, o);
  assert.equal(r.ponto(a.ponto.id).detalhe, 'Equipe a caminho');
  store.chegar(o.id);
  GC.sincronizarPedido(r, o);
  assert.equal(r.ponto(a.ponto.id).situacao, 'em_campo');
  store.resolver(o.id, 'Entulho recolhido', { foto: null, quem: 'Equipe' });
  GC.sincronizarPedido(r, o);
  assert.equal(r.ponto(a.ponto.id).situacao, 'resolvido');
  assert.equal(r.ponto(a.ponto.id).evidencia.texto, 'Entulho recolhido');

  // Juntada: o ponto passa a seguir a ocorrência principal.
  const b = abrir(r, { tipo: 'vazamento' });
  GC.aplicarPedidos(store, r, () => agora);
  const ob = store.buscar(`pc-${b.ponto.id}`);
  const principal = store.todas().find((x) => x.id !== ob.id && x.area === ob.area && x.status !== 'resolvida');
  assert.ok(store.juntar(ob.id, principal.id));
  GC.sincronizarPedido(r, ob);
  assert.equal(r.ponto(b.ponto.id).ocorrenciaId, principal.id);
  assert.equal(r.daOcorrencia(principal.id).id, b.ponto.id);
});

test('satisfação: sem avaliação nova os números ficam; avaliação mexe no bairro e na cidade', () => {
  const r = registro();
  const antesCidade = GC.data.indicadoresBase.satisfacaoPct;
  const antesBairro = GC.data.satisfacaoPorBairro[bairro.id];
  GC.satisfacao.recalcular(r);
  assert.equal(GC.data.indicadoresBase.satisfacaoPct, antesCidade);
  assert.equal(GC.data.satisfacaoPorBairro[bairro.id], antesBairro);
  for (let k = 0; k < 40; k++) {
    const a = abrir(r, { lat: lat + k * 0.001 });
    r.atualizar(a.ponto.id, 'resolvido');
    r.avaliar(a.pedido.protocolo, { nota: 1, resolvido: false });
  }
  GC.satisfacao.recalcular(r);
  assert.ok(GC.data.satisfacaoPorBairro[bairro.id] < antesBairro);
  assert.ok(GC.data.indicadoresBase.satisfacaoPct < antesCidade);
  assert.match(GC.data.indicadoresBase.satisfacaoFonte, /40 avaliações do portal/);
  const outro = GC.data.bairros[1].id;
  assert.equal(GC.data.satisfacaoPorBairro[outro], GC.data.satisfacaoPesquisa.porBairro[outro]);
  const res = GC.satisfacao.resumoAvaliacoes({ bairroId: bairro.id }, r);
  assert.equal(res.n, 40);
  assert.equal(res.media, 1);
  // Volta ao normal (os outros testes leem GC.data).
  GC.satisfacao.recalcular(registro());
  assert.equal(GC.data.indicadoresBase.satisfacaoPct, antesCidade);
});
