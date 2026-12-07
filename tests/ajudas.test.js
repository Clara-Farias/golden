const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Pedido de ajuda entre secretarias: estados, parado, levar ao prefeito, grupos, permissões e duas abas.
const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'ajudas.js', 'perfil.js');
const MIN = 60000;

function armazenamento() {
  const m = {};
  return { ler: (k) => (m[k] === undefined ? null : JSON.parse(m[k])), gravar: (k, v) => { m[k] = JSON.stringify(v); } };
}
function novo(A = armazenamento(), relogio = { t: Date.UTC(2026, 10, 12, 12) }) {
  return { aj: GC.criarAjudas({ armazenamento: A, agora: () => relogio.t }), relogio };
}
const oc = (extra = {}) => Object.assign({ id: 'oc-12', area: 'saude', titulo: 'UBS lotada', bairroId: 'b1', severidade: 'alta', status: 'encaminhada' }, extra);
const pedido = (extra = {}) => Object.assign({ para: 'seguranca', tipo: 'equipe', texto: 'Viatura para organizar a fila' }, extra);
const ids = (g, gid) => [...g.grupos.find((x) => x.id === gid).itens].map((a) => a.id);

test('pedir: valida pasta, tipo e texto; um pedido em andamento por pasta', () => {
  const { aj, relogio } = novo();
  assert.equal(aj.pedir(oc(), pedido({ para: 'saude' })).motivo, 'mesma_pasta');
  assert.equal(aj.pedir(oc(), pedido({ para: 'nada' })).motivo, 'para');
  assert.equal(aj.pedir(oc(), pedido({ tipo: 'x' })).motivo, 'tipo');
  assert.equal(aj.pedir(oc(), pedido({ texto: ' ' })).motivo, 'texto');
  assert.equal(aj.pedir(oc({ status: 'resolvida' }), pedido()).motivo, 'ocorrencia');
  const r = aj.pedir(oc(), pedido(), 'Marina');
  assert.equal(r.ok, true);
  assert.equal(r.ajuda.estado, 'aberto');
  assert.equal(r.ajuda.prazoRespostaEm, relogio.t + 60 * MIN);
  assert.equal(aj.pedir(oc(), pedido()).motivo, 'ja_pedido');
  assert.equal(aj.pedir(oc(), pedido({ para: 'limpeza' })).ok, true, 'outra pasta pode');
  assert.equal(aj.daOcorrencia('oc-12').length, 2);
});

test('aceitar com previsão, concluir; recusar exige motivo; só do estado certo', () => {
  const { aj, relogio } = novo();
  const id = aj.pedir(oc(), pedido()).ajuda.id;
  assert.equal(aj.concluir(id).motivo, 'estado');
  assert.equal(aj.aceitar(id, 0).motivo, 'minutos');
  assert.equal(aj.aceitar(id, 30, 'Viatura 12 a caminho', 'Ricardo').ok, true);
  assert.equal(aj.buscar(id).previsaoEm, relogio.t + 30 * MIN);
  assert.match(GC.resumoAjuda(aj.buscar(id), relogio.t), /chega em 30 min/);
  assert.equal(aj.recusar(id, 'x').motivo, 'estado');
  assert.equal(aj.concluir(id, 'Fila organizada').ok, true);
  assert.equal(aj.buscar(id).estado, 'concluido');
  const id2 = aj.pedir(oc(), pedido()).ajuda.id;
  assert.equal(aj.recusar(id2, ' ').motivo, 'motivo');
  assert.equal(aj.recusar(id2, 'Todas as viaturas no evento do estádio').ok, true);
  assert.match(GC.resumoAjuda(aj.buscar(id2)), /recusou/);
});

test('parado, levar ao prefeito, determinar e arquivar', () => {
  const { aj, relogio } = novo();
  const id = aj.pedir(oc(), pedido()).ajuda.id;
  assert.equal(aj.escalar(id).motivo, 'nao_parado');
  relogio.t += 61 * MIN;
  assert.equal(aj.parado(aj.buscar(id)), true);
  assert.equal(aj.determinar(id).motivo, 'estado', 'não foi levado ao prefeito');
  assert.equal(aj.escalar(id, 'Sem resposta', 'Marina').ok, true);
  assert.equal(aj.escalar(id).motivo, 'ja_escalado');
  assert.match(GC.resumoAjuda(aj.buscar(id), relogio.t), /levado ao prefeito/);
  assert.equal(aj.determinar(id, 'A Guarda manda uma viatura').ok, true);
  const a = aj.buscar(id);
  assert.equal(a.estado, 'aceito');
  assert.equal(a.determinado, true);
  assert.equal(a.previsaoEm, relogio.t + 120 * MIN);
  assert.match(GC.resumoAjuda(a, relogio.t), /determinado pelo prefeito/);
  // Aceito com a previsão estourada também para.
  relogio.t += 121 * MIN;
  assert.equal(aj.parado(aj.buscar(id)), true);

  const id2 = aj.pedir(oc({ id: 'oc-13' }), pedido()).ajuda.id;
  aj.recusar(id2, 'Sem viatura');
  aj.escalar(id2);
  assert.equal(aj.arquivar(id2, 'Resolver com a equipe própria').ok, true);
  assert.equal(aj.buscar(id2).estado, 'arquivado');
  assert.equal(aj.arquivar(id2).motivo, 'estado');
});

test('grupos: o que espera a pasta pedida, quem pediu e o prefeito', () => {
  const { aj, relogio } = novo();
  const a = aj.pedir(oc(), pedido()).ajuda.id; // saúde → segurança
  const b = aj.pedir(oc({ id: 'oc-13' }), pedido()).ajuda.id;
  aj.recusar(b, 'Sem viatura');
  let seg = aj.grupos({ id: 'setor', area: 'seguranca' });
  assert.deepEqual(ids(seg, 'recebidos'), [a]);
  assert.equal(seg.pendentes, 1);
  let sau = aj.grupos({ id: 'setor', area: 'saude' });
  assert.deepEqual(ids(sau, 'levar'), [b]);
  assert.deepEqual(ids(sau, 'andamento'), [a]);
  assert.equal(sau.pendentes, 1);
  assert.equal(aj.grupos({ id: 'prefeito' }).pendentes, 0);
  aj.escalar(b);
  assert.deepEqual(ids(aj.grupos({ id: 'prefeito' }), 'escalados'), [b]);
  sau = aj.grupos({ id: 'setor', area: 'saude' });
  assert.equal(sau.pendentes, 0, 'já levado ao prefeito');
  relogio.t += 61 * MIN;
  sau = aj.grupos({ id: 'setor', area: 'saude' });
  assert.deepEqual(ids(sau, 'levar'), [a], 'parado sem resposta');
  seg = aj.grupos({ id: 'setor', area: 'seguranca' });
  assert.deepEqual(ids(seg, 'recebidos'), [a]);
});

test('duas abas no mesmo armazenamento', () => {
  const A = armazenamento();
  const relogio = { t: Date.UTC(2026, 10, 12, 12) };
  const saude = novo(A, relogio).aj;
  const seguranca = novo(A, relogio).aj;
  const id = saude.pedir(oc(), pedido()).ajuda.id;
  assert.equal(seguranca.aceitar(id, 20).ok, true);
  assert.equal(saude.buscar(id).estado, 'aceito');
});

test('permissões', () => {
  const o = oc();
  const a = { de: 'saude', para: 'seguranca' };
  const saude = { id: 'setor', area: 'saude' };
  const seg = { id: 'setor', area: 'seguranca' };
  const prefeito = { id: 'prefeito' };
  assert.equal(GC.podeNaAjuda('pedir', o, saude), true);
  assert.equal(GC.podeNaAjuda('pedir', o, seg), false);
  assert.equal(GC.podeNaAjuda('pedir', o, prefeito), false);
  assert.equal(GC.podeNaAjuda('aceitar', a, seg), true);
  assert.equal(GC.podeNaAjuda('aceitar', a, saude), false);
  assert.equal(GC.podeNaAjuda('escalar', a, saude), true);
  assert.equal(GC.podeNaAjuda('escalar', a, seg), false);
  assert.equal(GC.podeNaAjuda('concluir', a, seg), true);
  assert.equal(GC.podeNaAjuda('concluir', a, { id: 'setor', area: 'limpeza' }), false);
  assert.equal(GC.podeNaAjuda('determinar', a, prefeito), true);
  assert.equal(GC.podeNaAjuda('determinar', a, saude), false);
});

test('Maia: pedidos de ajuda para a pasta pedida e para o prefeito', () => {
  const G = carregar('data.js', 'data-alertas.js', 'store.js', 'ajudas.js', 'contrato.js', 'ia-roteiro.js');
  G.ajudas = G.criarAjudas();
  const store = G.criarStore(G.data);
  const ctx = (extra = {}) => Object.assign({ ocorrencias: store.ocorrencias(), memoria: [] }, extra);
  const o = store.buscar('oc-13');
  const id = G.ajudas.pedir(o, { para: 'seguranca', tipo: 'equipe', texto: 'Viatura na porta' }).ajuda.id;
  let r = G.ia.perguntar('Quais pedidos de ajuda estão parados?', ctx({ areasPerfil: ['seguranca'] }));
  assert.match(r.texto, /espera a sua resposta/);
  G.ajudas.recusar(id, 'Sem viatura');
  G.ajudas.escalar(id);
  r = G.ia.perguntar('Quais pedidos de ajuda estão parados?', ctx());
  assert.match(r.texto, /levado a você/);
  assert.equal(r.acoes[0].payload.ocorrenciaId, 'oc-13');
});

test('determinado pelo prefeito volta para a pasta pedida cumprir', () => {
  const { aj } = novo();
  const id = aj.pedir(oc(), pedido()).ajuda.id;
  aj.recusar(id, 'Sem viatura');
  aj.escalar(id);
  aj.determinar(id, 'Mande uma viatura');
  const seg = aj.grupos({ id: 'setor', area: 'seguranca' });
  assert.deepEqual(ids(seg, 'recebidos'), [id]);
  assert.equal(seg.pendentes, 1);
  aj.concluir(id, 'Viatura no local');
  assert.equal(aj.grupos({ id: 'setor', area: 'seguranca' }).pendentes, 0);
});
