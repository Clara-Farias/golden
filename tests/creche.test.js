const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Fila da creche pelo portal (js/creche.js): até 3 CMEIs, posição, fila oficial sem mudança.
const GC = carregar('data.js', 'data-alertas.js', 'data-educacao.js', 'data-servicos-cidadao.js', 'creche.js');
const mem = (m = {}) => ({ ler: (k) => m[k], gravar: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
let agora = 1_790_000_000_000;
const novo = () => GC.criarCreche({ armazenamento: mem(), agora: () => (agora += 1000) });
const cmei = () => GC.cmeisCreche()[0];

test('inscrever: conta, faixa e de 1 a 3 CMEIs válidos; uma aberta por conta e faixa', () => {
  const r = novo();
  const id = cmei().id;
  assert.equal(r.inscrever({ faixa: 'bercario', cmeis: [id] }).motivo, 'conta');
  assert.equal(r.inscrever({ contaId: 'cid-m', faixa: 'adulto', cmeis: [id] }).motivo, 'faixa');
  assert.equal(r.inscrever({ contaId: 'cid-m', faixa: 'bercario', cmeis: [] }).motivo, 'cmei');
  assert.equal(r.inscrever({ contaId: 'cid-m', faixa: 'bercario', cmeis: ['cmei-x'] }).motivo, 'cmei');
  assert.equal(r.inscrever({ contaId: 'cid-m', faixa: 'bercario', cmeis: ['a', 'b', 'c', 'd'] }).motivo, 'cmeis_demais');
  const i = r.inscrever({ contaId: 'cid-m', faixa: 'maternal1', cmeis: [id, id] });
  assert.equal(i.ok, true);
  assert.deepEqual([...i.inscricao.cmeis], [id], 'sem repetir');
  assert.match(i.inscricao.protocolo, /^CR-\d{4}-\d{6}$/);
  assert.ok(!('nome' in i.inscricao) && !('nascimento' in i.inscricao));
  assert.equal(r.inscrever({ contaId: 'cid-m', faixa: 'maternal1', cmeis: [id] }).motivo, 'ja_inscrita');
  assert.equal(r.inscrever({ contaId: 'cid-m', faixa: 'bercario', cmeis: [id] }).ok, true, 'outra faixa pode');
});

test('posição: fila oficial do CMEI + inscrições do portal antes; a fila oficial não muda', () => {
  const r = novo();
  const c = cmei();
  const fila = c.fila;
  const a = r.inscrever({ contaId: 'cid-1', faixa: 'bercario', cmeis: [c.id] }).inscricao;
  const b = r.inscrever({ contaId: 'cid-2', faixa: 'bercario', cmeis: [c.id] }).inscricao;
  assert.equal(r.posicao(a.protocolo).posicao, fila + 1);
  assert.equal(r.posicao(b.protocolo).posicao, fila + 2);
  assert.equal(GC.cmeisCreche()[0].fila, fila, 'o painel continua com a fila oficial');
  assert.equal(GC.educacao.resumo().escolas.find((e) => e.id === c.id).fila, fila);
  assert.equal(r.contagem(c.id), 2);
  assert.equal(r.desistir(a.protocolo, 'cid-2').motivo, 'conta');
  assert.equal(r.desistir(a.protocolo, 'cid-1').ok, true);
  assert.equal(r.posicao(b.protocolo).posicao, fila + 1, 'quem saiu da fila libera a posição');
  assert.equal(r.contagem(c.id), 1);
  assert.equal(r.tirarConta('cid-2'), 1);
  assert.equal(r.daConta('cid-2').length, 0);
});
