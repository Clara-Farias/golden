const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Maia do portal (js/portal-maia.js): o que o morador escreve vira tipo de pedido, bairro, protocolo ou intenção.
const GC = carregar('data.js', 'pedidos.js', 'portal-maia.js');
const entender = (t) => GC.entenderPedidoMaia(t);

test('acha o tipo de reparo no texto livre', () => {
  assert.equal(entender('tem um buraco enorme na minha rua').tipo, 'buraco');
  assert.equal(entender('O POSTE da esquina está apagado').tipo, 'iluminacao');
  assert.equal(entender('caiu um galho de árvore na calçada').tipo, 'arvore');
  assert.equal(entender('jogaram entulho e um sofá no terreno').tipo, 'entulho');
  assert.equal(entender('cano vazando água na rua').tipo, 'vazamento');
  assert.equal(entender('a boca de lobo está entupida').tipo, 'bueiro');
  assert.equal(entender('tem um buraco enorme').intencao, 'pedido');
});

test('todo tipo de pedido do portal tem palavras', () => {
  GC.TIPOS_PEDIDO.forEach((t) => assert.ok((GC.PALAVRAS_PEDIDO_MAIA[t.id] || []).length, t.id));
});

test('acha o bairro pelo nome, sem acento e sem confundir pedaço de palavra', () => {
  const b = GC.data.bairros.find((x) => x.nome.indexOf(' ') > 0) || GC.data.bairros[0];
  const sem = b.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  assert.equal(entender(`buraco no ${sem}`).bairroId, b.id);
  assert.equal(entender('buraco na rua').bairroId, null);
});

test('protocolo e acompanhar', () => {
  const e = entender('como está o protocolo 2026-004812?');
  assert.equal(e.intencao, 'acompanhar');
  assert.equal(e.protocolo, '2026-004812');
  assert.equal(entender('quero ver meus pedidos').intencao, 'acompanhar');
});

test('emergência manda ligar, não vira pedido', () => {
  assert.equal(entender('árvore caiu e tem gente ferida').intencao, 'emergencia');
  assert.equal(entender('tem fio caído na rua').intencao, 'emergencia');
});

test('cancelar, cumprimento e o que ela não entende', () => {
  assert.equal(entender('quero cancelar').intencao, 'cancelar');
  assert.equal(entender('oi, bom dia').intencao, 'saudacao');
  assert.equal(entender('quanto custa o IPTU?').intencao, null);
  assert.equal(entender('preciso de um reparo').intencao, 'pedido');
  assert.equal(entender('preciso de um reparo').tipo, null);
});

test('manifestação sem tipo de reparo vai para a ouvidoria; com reparo, continua pedido', () => {
  const r = entender('quero reclamar do atendimento na UBS');
  assert.equal(r.intencao, 'ouvidoria');
  assert.equal(r.tipoOuvidoria, 'reclamacao');
  assert.equal(entender('quero elogiar a equipe da escola').tipoOuvidoria, 'elogio');
  assert.equal(entender('tenho uma sugestão para o ponto de ônibus').tipoOuvidoria, 'sugestao');
  assert.equal(entender('esperei 4 horas na fila do posto').intencao, 'ouvidoria');
  // Reclamar de um buraco é pedido de reparo.
  const b = entender('quero reclamar de um buraco na rua');
  assert.equal(b.intencao, 'pedido');
  assert.equal(b.tipo, 'buraco');
  assert.equal(entender('quero fazer um pedido').intencao, 'pedido');
  assert.ok(Object.keys(GC.PALAVRAS_OUVIDORIA_MAIA).length >= 3);
});

test('fase 3: agendar, creche, obra e dinheiro levam aos serviços; reclamar continua ouvidoria', () => {
  assert.equal(entender('quero marcar consulta com o médico').servico, 'agendar');
  assert.equal(entender('como faço para conseguir vaga na creche').servico, 'creche');
  assert.equal(entender('como está a obra da escola no Centro').servico, 'obra');
  assert.equal(entender('quanto a prefeitura gasta no meu bairro?').servico, 'dinheiro');
  assert.equal(entender('quero reclamar da creche').intencao, 'ouvidoria');
  assert.equal(entender('tem um buraco perto da obra').intencao, 'pedido');
});
