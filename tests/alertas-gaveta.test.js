const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Busca e ordem da gaveta Alertas (js/decisao.js): as mesmas chaves da Central.
const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js', 'tela-alertas.js', 'decisao.js');
const ativas = () => GC.criarStore(GC.data).todas().filter((o) => o.status !== 'resolvida');

test('ordens da gaveta: cada uma devolve a mesma lista, só em outra ordem', () => {
  const lista = ativas();
  GC.ORDENS_ALERTAS.forEach(([id]) => {
    const r = GC.ordenarAlertas(lista, id);
    assert.equal(r.length, lista.length, id);
    assert.deepEqual(r.map((o) => o.id).sort(), lista.map((o) => o.id).sort(), id);
  });
});

test('mais novos e mais antigos pela abertura', () => {
  const lista = ativas();
  const novos = GC.ordenarAlertas(lista, 'recentes').map((o) => o.criadaEm);
  const antigos = GC.ordenarAlertas(lista, 'antigos').map((o) => o.criadaEm);
  assert.ok(novos.every((t, i) => i === 0 || novos[i - 1] >= t));
  assert.ok(antigos.every((t, i) => i === 0 || antigos[i - 1] <= t));
});

test('ordem por bairro segue o nome do bairro', () => {
  const nome = (o) => GC.data.bairros.find((b) => b.id === o.bairroId).nome;
  const r = GC.ordenarAlertas(ativas(), 'bairro').map(nome);
  assert.ok(r.every((n, i) => i === 0 || r[i - 1].localeCompare(n, 'pt-BR') <= 0));
});
