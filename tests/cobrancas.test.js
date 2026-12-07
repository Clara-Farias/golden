const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Cobrança com resposta: ciclo de vida, vencimento, permissões e duas abas no mesmo armazenamento.
const GC = carregar('data.js', 'contrato.js', 'store.js', 'perfil.js'); // store.js já traz cobrancas.js
const MIN = 60000;

function armazenamento() {
  const m = {};
  return { ler: (k) => (m[k] === undefined ? null : JSON.parse(m[k])), gravar: (k, v) => { m[k] = JSON.stringify(v); } };
}
function novo(A = armazenamento(), relogio = { t: Date.UTC(2026, 10, 12, 12) }) {
  return { cb: GC.criarCobrancas({ armazenamento: A, agora: () => relogio.t }), relogio, A };
}
const oc = (extra = {}) => Object.assign({ id: 'oc-22', area: 'limpeza', titulo: 'Lixo acumulado', bairroId: 'b1', severidade: 'alta', prazoMin: 1440, criadaEm: 0, status: 'encaminhada' }, extra);

test('cobrar cria aberta com o prazo de resposta da gravidade; não cobra duas vezes', () => {
  const { cb, relogio } = novo();
  const r = cb.cobrar(oc(), { quem: 'Prefeita' });
  assert.equal(r.ok, true);
  assert.equal(r.cobranca.estado, 'aberta');
  assert.equal(r.cobranca.prazoRespostaEm, relogio.t + 60 * MIN);
  assert.equal(cb.cobrar(oc()).motivo, 'ja_cobrada');
  const crit = cb.cobrar(oc({ id: 'oc-01', severidade: 'critica' }));
  assert.equal(crit.cobranca.prazoRespostaEm, relogio.t + 30 * MIN);
  assert.equal(cb.cobrar(oc({ id: 'oc-x', status: 'resolvida' })).ok, false);
});

test('vencida: aberta depois do prazo; respondida com previsão passada; encerrada nunca', () => {
  const { cb, relogio } = novo();
  const c = cb.cobrar(oc()).cobranca;
  assert.equal(cb.vencida(cb.buscar(c.id)), false);
  relogio.t += 61 * MIN;
  assert.equal(cb.vencida(cb.buscar(c.id)), true);
  cb.responder(c.id, { tipo: 'previsao', minutos: 20 });
  assert.equal(cb.vencida(cb.buscar(c.id)), false);
  relogio.t += 21 * MIN;
  assert.equal(cb.vencida(cb.buscar(c.id)), true);
  cb.encerrar(c.id, { texto: 'Recolhido' });
  assert.equal(cb.vencida(cb.buscar(c.id)), false);
});

test('responder: cada tipo cobra os campos obrigatórios', () => {
  const { cb } = novo();
  const id = cb.cobrar(oc()).cobranca.id;
  assert.equal(cb.responder(id, { tipo: 'previsao', minutos: 0 }).motivo, 'minutos');
  assert.equal(cb.responder(id, { tipo: 'justificativa', motivo: 'nada' }).motivo, 'motivo');
  assert.equal(cb.responder(id, { tipo: 'justificativa', motivo: 'outra_pasta' }).motivo, 'area');
  assert.equal(cb.responder(id, { tipo: 'justificativa', motivo: 'outro' }).motivo, 'texto');
  assert.equal(cb.responder(id, { tipo: 'recurso', pedido: 'veiculo' }).motivo, 'texto');
  assert.equal(cb.responder(id, { tipo: 'qualquer' }).motivo, 'tipo');
  assert.equal(cb.buscar(id).estado, 'aberta');
  assert.equal(cb.responder(id, { tipo: 'justificativa', motivo: 'clima' }).ok, true);
  assert.equal(cb.buscar(id).estado, 'respondida');
  assert.equal(cb.responder(id, { tipo: 'recurso', pedido: 'veiculo', texto: 'Um caminhão' }).ok, true);
  assert.equal(cb.recursoPendente(cb.buscar(id)), true);
  assert.equal(cb.ciente(id).ok, true);
  assert.equal(cb.recursoPendente(cb.buscar(id)), false);
});

test('novo prazo: aprovar volta a respondida com a previsão nova; recusar volta a aberta', () => {
  const { cb, relogio } = novo();
  const id = cb.cobrar(oc()).cobranca.id;
  assert.equal(cb.pedirNovoPrazo(id, 6, '').motivo, 'motivo');
  assert.equal(cb.pedirNovoPrazo(id, 0, 'chuva').motivo, 'horas');
  const t0 = relogio.t;
  assert.equal(cb.pedirNovoPrazo(id, 6, 'Chuva forte').ok, true);
  assert.equal(cb.buscar(id).estado, 'novo_prazo');
  assert.equal(cb.vencida(cb.buscar(id), t0 + 999 * MIN), false); // esperando o prefeito não vence
  assert.equal(cb.responder(id, { tipo: 'previsao', minutos: 10 }).motivo, 'estado');
  assert.equal(cb.decidirPrazo(id, true).ok, true);
  assert.equal(cb.buscar(id).estado, 'respondida');
  assert.equal(cb.buscar(id).previsaoEm, t0 + 6 * 60 * MIN);

  const id2 = cb.cobrar(oc({ id: 'oc-23' })).cobranca.id;
  cb.pedirNovoPrazo(id2, 12, 'Falta caminhão');
  assert.equal(cb.decidirPrazo(id2, false, 'Precisa ser hoje').ok, true);
  assert.equal(cb.buscar(id2).estado, 'aberta');
  assert.equal(cb.decidirPrazo(id2, true).motivo, 'estado');
});

test('encerrar exige descrição e recusa foto grande', () => {
  const { cb } = novo();
  const id = cb.cobrar(oc()).cobranca.id;
  assert.equal(cb.encerrar(id, { texto: ' ' }).motivo, 'texto');
  const grande = `data:image/jpeg;base64,${'A'.repeat(Math.ceil(GC.FOTO_MAX_BYTES / 0.75) + 100)}`;
  assert.equal(cb.encerrar(id, { texto: 'Feito', foto: grande }).motivo, 'foto_grande');
  const r = cb.encerrar(id, { texto: 'Feito', foto: 'data:image/jpeg;base64,AAAA' });
  assert.equal(r.ok, true);
  assert.equal(r.cobranca.estado, 'encerrada');
  assert.equal(cb.aberta('oc-22'), null);
  assert.equal(cb.daOcorrencia('oc-22').id, id);
  // Com a anterior encerrada, uma nova cobrança pode nascer.
  assert.equal(cb.cobrar(oc()).ok, true);
});

test('recobrar só a vencida: soma vezes e reabre o prazo de resposta', () => {
  const { cb, relogio } = novo();
  const id = cb.cobrar(oc()).cobranca.id;
  assert.equal(cb.recobrar(id).motivo, 'nao_vencida');
  relogio.t += 90 * MIN;
  const r = cb.recobrar(id, { quem: 'Prefeita' });
  assert.equal(r.ok, true);
  assert.equal(r.cobranca.vezes, 2);
  assert.equal(r.cobranca.prazoRespostaEm, relogio.t + 60 * MIN);
  assert.equal(cb.vencida(r.cobranca), false);
});

test('fecharDaOcorrencia encerra sem evidência', () => {
  const { cb } = novo();
  cb.cobrar(oc());
  assert.equal(cb.fecharDaOcorrencia('oc-22').ok, true);
  const c = cb.daOcorrencia('oc-22');
  assert.equal(c.estado, 'encerrada');
  assert.equal(c.respostas[0].semEvidencia, true);
  assert.equal(cb.fecharDaOcorrencia('oc-22').ok, false);
});

test('duas abas no mesmo armazenamento veem a mesma cobrança', () => {
  const A = armazenamento();
  const relogio = { t: Date.UTC(2026, 10, 12, 12) };
  const prefeito = novo(A, relogio).cb;
  const secretario = novo(A, relogio).cb;
  const id = prefeito.cobrar(oc()).cobranca.id;
  let avisos = 0;
  secretario.assinar(() => { avisos++; });
  secretario.recarregar();
  assert.equal(avisos, 1);
  assert.equal(secretario.buscar(id).estado, 'aberta');
  secretario.responder(id, { tipo: 'previsao', minutos: 30 }, 'Secretário');
  assert.equal(prefeito.buscar(id).estado, 'respondida');
});

test('grupos: o que espera cada perfil', () => {
  const { cb, relogio } = novo();
  const a = cb.cobrar(oc()).cobranca.id; // limpeza
  const b = cb.cobrar(oc({ id: 'oc-23' })).cobranca.id; // limpeza
  cb.cobrar(oc({ id: 'oc-12', area: 'saude' }));
  cb.pedirNovoPrazo(b, 4, 'Chuva');
  let g = cb.grupos({ id: 'prefeito' });
  const ids = (gs, gid) => gs.grupos.find((x) => x.id === gid).itens.map((c) => c.id);
  assert.deepEqual(ids(g, 'esperam'), [b]);
  assert.equal(g.pendentes, 1);
  relogio.t += 70 * MIN; // as abertas vencem
  g = cb.grupos({ id: 'prefeito' });
  assert.equal(ids(g, 'venceram').length, 2);
  assert.equal(g.pendentes, 3);
  const s = cb.grupos({ id: 'setor', area: 'limpeza' });
  assert.deepEqual(ids(s, 'responder'), [a]);
  assert.deepEqual(ids(s, 'andamento'), [b]);
  assert.equal(s.pendentes, 1);
  cb.decidirPrazo(b, false);
  assert.deepEqual(ids(cb.grupos({ id: 'setor', area: 'limpeza' }), 'recusado'), [b]);
});

test('permissões: setor responde só a pasta; prefeito cobra e decide', () => {
  const c = { area: 'limpeza' };
  const setor = { id: 'setor', area: 'limpeza' };
  const outro = { id: 'setor', area: 'saude' };
  const prefeito = { id: 'prefeito' };
  ['responder', 'pedir_prazo', 'encerrar'].forEach((a) => {
    assert.equal(GC.podeNaCobranca(a, c, setor), true, a);
    assert.equal(GC.podeNaCobranca(a, c, outro), false, a);
    assert.equal(GC.podeNaCobranca(a, c, prefeito), false, a);
  });
  ['recobrar', 'decidir', 'ciente'].forEach((a) => {
    assert.equal(GC.podeNaCobranca(a, c, prefeito), true, a);
    assert.equal(GC.podeNaCobranca(a, c, setor), false, a);
  });
  assert.equal(GC.podeNaCobranca('responder', c, { id: 'cidadao' }), false);
});

test('Maia: o tema de cobranças responde ao prefeito e ao secretário', () => {
  const G = carregar('data.js', 'data-alertas.js', 'store.js', 'contrato.js', 'perfil.js', 'ia-roteiro.js');
  G.cobrancas = G.criarCobrancas();
  const store = G.criarStore(G.data);
  const ctx = (extra = {}) => Object.assign({ ocorrencias: store.ocorrencias(), memoria: [] }, extra);
  let r = G.ia.perguntar('Quais cobranças estão sem resposta?', ctx());
  assert.match(r.texto, /não tem cobranças em aberto/);
  store.agir('oc-13', 'cobrar'); // saúde
  const id = G.cobrancas.aberta('oc-13').id;
  G.cobrancas.pedirNovoPrazo(id, 6, 'Falta médico plantonista');
  r = G.ia.perguntar('Quais cobranças estão sem resposta?', ctx());
  assert.match(r.texto, /espera a sua decisão/);
  assert.equal(r.acoes[0].payload.ocorrenciaId, 'oc-13');
  G.cobrancas.decidirPrazo(id, false);
  r = G.ia.perguntar('O que eu tenho para responder?', ctx({ areasPerfil: ['saude'] }));
  assert.match(r.texto, /1 cobrança para responder/);
});

test('recurso: o prefeito aprova (segue respondida, deve previsão) ou nega (volta a sem resposta)', () => {
  const { cb, relogio } = novo();
  const id = cb.cobrar(oc()).cobranca.id;
  assert.equal(cb.decidirRecurso(id, true).motivo, 'estado', 'sem pedido de recurso');
  cb.responder(id, { tipo: 'recurso', pedido: 'veiculo', texto: 'Um caminhão' });
  relogio.t += 10 * MIN;
  assert.equal(cb.decidirRecurso(id, true, 'Use o da Obras').ok, true);
  let c = cb.buscar(id);
  assert.equal(c.estado, 'respondida');
  assert.equal(cb.recursoPendente(c), false);
  assert.equal(c.prazoRespostaEm, relogio.t + 60 * MIN);
  assert.match(GC.resumoCobranca(c, relogio.t), /^📣 Recurso aprovado · previsão em até 1 h$/);
  assert.equal(cb.grupos({ id: 'prefeito' }).pendentes, 0);

  const id2 = cb.cobrar(oc({ id: 'oc-23' })).cobranca.id;
  cb.responder(id2, { tipo: 'recurso', pedido: 'verba', texto: 'R$ 20 mil' });
  assert.equal(cb.decidirRecurso(id2, false, 'Sem verba neste mês').ok, true);
  c = cb.buscar(id2);
  assert.equal(c.estado, 'aberta');
  assert.match(GC.resumoCobranca(c, relogio.t), /^📣 Recurso negado/);
  assert.equal(GC.podeNaCobranca('decidir_recurso', c, { id: 'prefeito' }), true);
  assert.equal(GC.podeNaCobranca('decidir_recurso', c, { id: 'setor', area: 'limpeza' }), false);
});
