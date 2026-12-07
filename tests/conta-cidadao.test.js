const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Conta simulada do portal (js/conta-cidadao.js) e os avisos de andamento derivados dos registros.
const GC = carregar('data.js', 'data-alertas.js', 'data-pedidos.js', 'pedidos.js', 'ouvidoria.js', 'data-cidadaos.js', 'conta-cidadao.js');
let agora = 1_790_000_000_000;
GC.agora = () => agora;
const mem = () => { const m = {}; return { ler: (k) => m[k], gravar: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };

function mundo() {
  const pedidos = GC.criarPedidos({ agora: () => agora, armazenamento: mem() });
  const ouvidoria = GC.criarOuvidoria({ agora: () => agora, armazenamento: mem() });
  const conta = GC.criarContaCidadao({ agora: () => agora, armazenamento: mem(), pedidos: () => pedidos, ouvidoria: () => ouvidoria });
  return { pedidos, ouvidoria, conta };
}
const b = GC.data.bairros[0];

test('entrar como pessoa da demonstração, criar conta de teste e sair', () => {
  const { conta } = mundo();
  assert.equal(conta.atual(), null);
  assert.equal(conta.pessoas().length, 4);
  const r = conta.entrar('cid-ana');
  assert.equal(r.ok, true);
  assert.equal(conta.atual().nome, 'Ana Souza');
  assert.equal(conta.entrar('cid-ninguem').ok, false);
  assert.equal(conta.criarTeste({ nome: 'X', bairroId: b.id }).motivo, 'nome');
  assert.equal(conta.criarTeste({ nome: 'Maria Teste', bairroId: 'lugar_nenhum' }).motivo, 'bairro');
  const t = conta.criarTeste({ nome: '  Maria   Teste ', bairroId: b.id });
  assert.equal(t.ok, true);
  assert.equal(conta.atual().nome, 'Maria Teste');
  assert.match(conta.atual().id, /^cid-t/);
  assert.equal(conta.contasDeTeste().length, 1);
  assert.equal(conta.sair(), true);
  assert.equal(conta.atual(), null);
  assert.equal(conta.entrar(t.conta.id).ok, true, 'volta à conta de teste deste aparelho');
});

test('ao entrar, os pedidos deste aparelho passam à conta; os novos já nascem com ela', () => {
  const { pedidos, conta } = mundo();
  const r = pedidos.abrir({ tipo: 'buraco', lat: b.centro[0], lng: b.centro[1], bairroId: b.id });
  assert.equal(r.pedido.contaId, null);
  conta.entrar('cid-marcia');
  assert.equal(pedidos.daConta('cid-marcia').length, 1);
  const r2 = pedidos.abrir({ tipo: 'entulho', lat: b.centro[0] + 0.01, lng: b.centro[1], bairroId: b.id, contaId: 'cid-marcia' });
  assert.equal(r2.pedido.contaId, 'cid-marcia');
  assert.equal(pedidos.daConta('cid-marcia').length, 2);
  // A Ana já tem um relato de demonstração (o poste em campo).
  assert.equal(pedidos.daConta('cid-ana').length, 1);
});

test('apagarMeusDados tira o contaId dos registros e apaga a conta', () => {
  const { pedidos, ouvidoria, conta } = mundo();
  conta.entrar('cid-ana');
  ouvidoria.abrir({ tipo: 'reclamacao', area: 'saude', bairroId: b.id, assunto: 'Espera', texto: 'Esperei demais na UBS hoje.', contaId: 'cid-ana' });
  assert.ok(ouvidoria.daConta('cid-ana').length >= 2);
  const r = conta.apagarMeusDados();
  assert.equal(r.ok, true);
  assert.equal(conta.atual(), null);
  assert.equal(pedidos.daConta('cid-ana').length, 0);
  assert.equal(ouvidoria.daConta('cid-ana').length, 0);
  assert.ok(ouvidoria.todas().filter((m) => m.contaId === 'cid-ana').length === 0);
  assert.ok(pedidos.pedidos().length > 0, 'os pedidos continuam, anônimos');
});

test('avisos: mudança de situação do pedido e resposta da ouvidoria, respeitando as lidas', () => {
  const { pedidos, ouvidoria, conta } = mundo();
  conta.entrar('cid-ana');
  let n = GC.notificacoesCidadao(conta.atual(), { pedidos, ouvidoria });
  const poste = n.avisos.find((a) => a.tipo === 'pedido');
  assert.ok(poste, 'o poste em campo vira aviso');
  assert.match(poste.texto, /em campo/);
  assert.equal(poste.lida, false);
  conta.marcarLida(poste.chave);
  n = GC.notificacoesCidadao(conta.atual(), { pedidos, ouvidoria });
  assert.equal(n.avisos.find((a) => a.chave === poste.chave).lida, true);
  // Manifestação nova: chega à secretaria e depois é respondida (dois avisos diferentes).
  const m = ouvidoria.abrir({ tipo: 'reclamacao', area: 'saude', bairroId: b.id, assunto: 'Espera no atendimento', texto: 'Esperei três horas na UBS.', contaId: 'cid-ana' }).manifestacao;
  assert.equal(GC.notificacoesCidadao(conta.atual(), { pedidos, ouvidoria }).avisos.some((a) => a.protocolo === m.protocolo), false, 'recebida ainda não avisa');
  ouvidoria.chegar(m.protocolo);
  n = GC.notificacoesCidadao(conta.atual(), { pedidos, ouvidoria });
  assert.match(n.avisos.find((a) => a.protocolo === m.protocolo).texto, /chegou à Secretaria de Saúde/);
  ouvidoria.responder(m.protocolo, { texto: 'Contratamos mais um clínico para a manhã.' });
  n = GC.notificacoesCidadao(conta.atual(), { pedidos, ouvidoria });
  const resp = n.avisos.find((a) => a.protocolo === m.protocolo);
  assert.match(resp.texto, /A Secretaria de Saúde respondeu/);
  assert.equal(resp.lida, false);
  assert.ok(n.naoLidas >= 1);
  assert.equal(conta.marcarTodasLidas(n.avisos.map((a) => a.chave)) > 0, true);
  assert.equal(GC.notificacoesCidadao(conta.atual(), { pedidos, ouvidoria }).naoLidas, 0);
  assert.equal(GC.notificacoesCidadao(null).avisos.length, 0);
});

test('sem localStorage, a conta vale na memória (não persistente)', () => {
  assert.equal(GC.contaCidadao.persistente, false);
  assert.equal(GC.contaCidadao.entrar('cid-joaquim').ok, true);
  assert.equal(GC.contaCidadao.atual().id, 'cid-joaquim');
});

test('aviso de agendamento amanhã e a busca acha a carta de serviços', () => {
  const G = carregar({ hoje: '2026-11-05' }, 'data.js', 'data-alertas.js', 'data-medicamentos.js', 'data-predios.js', 'data-educacao.js', 'data-pedidos.js', 'pedidos.js', 'ouvidoria.js',
    'data-cidadaos.js', 'data-servicos-cidadao.js', 'agendamentos.js', 'creche.js', 'conta-cidadao.js', 'contrato.js', 'tela-cidadao.js');
  G.contaCidadao.entrar('cid-ana');
  const u = G.SERVICOS_AGENDA.ubs_consulta;
  const amanha = G.somarDiasIso(G.relogio.hoje, 1); // 05/11/2026 é quinta: amanhã é dia útil
  assert.equal(G.agendamentos.marcar({ servico: 'ubs_consulta', unidadeId: u.unidades()[0].id, dia: amanha, horario: '09:30', contaId: 'cid-ana' }).ok, true);
  const n = G.notificacoesCidadao(G.contaCidadao.atual());
  assert.ok(n.avisos.some((a) => a.tipo === 'agendamento' && /amanhã às 09h30/.test(a.texto)), JSON.stringify(n.avisos));
  assert.ok(G.buscaCidadao({ avisos: [], faq: [] }, 'creche').some((x) => x.tipo === 'carta' && x.alvo === 'creche'));
  assert.ok(G.buscaCidadao({ avisos: [], faq: [] }, 'iptu').some((x) => x.tipo === 'carta' && x.alvo === 'iptu'));
});
