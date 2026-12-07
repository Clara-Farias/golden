const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Transparência do portal (js/transparencia-cidadao.js): o adaptador lê as MESMAS fontes do painel. Se a frente de
// contratos e orçamento mudar a forma de GC.gestao.orcamento() ou de GC.orcamento.resumo(), estes testes avisam.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-entregas.js',
  'cidade.js', 'data-gestao.js', 'data-secretarias.js', 'data-orcamento.js', 'transparencia-cidadao.js'];
const GC = carregar(...DADOS);
const js = (x) => JSON.parse(JSON.stringify(x));

test('o total do bairro bate com GC.orcamento.resumo() e o da cidade com GC.gestao.orcamento()', () => {
  const r = GC.orcamento.resumo();
  const orc = GC.gestao.orcamento({ mesDoAno: GC.relogio.mesCenario + 1 });
  GC.data.bairros.forEach((b) => {
    const t = GC.transparenciaCidadao(b.id);
    const doPainel = r.bairros.find((x) => x.bairroId === b.id);
    assert.equal(t.empenhadoMi, doPainel.empenhadoMi, b.id);
    assert.equal(t.porHab, doPainel.porHab, b.id);
    assert.equal(t.mediaPorHab, r.mediaPorHab);
    assert.equal(t.cidadeTodaMi, r.cidadeTodaMi);
    assert.deepEqual(js(t.cidade), { previstoMi: orc.previstoMi, empenhadoMi: orc.empenhadoMi, pagoMi: orc.pagoMi, empenhadoPct: orc.empenhadoPct, pagoPct: orc.pagoPct });
    // As secretarias somam o total do bairro (arredondadas a 0,1).
    const soma = t.areas.reduce((s, a) => s + a.mi, 0);
    assert.ok(Math.abs(soma - t.empenhadoMi) <= 0.1 * t.areas.length, `${b.id}: ${soma} ≠ ${t.empenhadoMi}`);
  });
});

test('a frase do topo começa pelo número e compara com a média', () => {
  const t = GC.transparenciaCidadao('vila_nova');
  const f = GC.fraseTransparencia(t);
  assert.match(f, /^R\$ [\d.]+ por morador neste ano, /);
  assert.match(f, /acima da média da cidade/);
  assert.match(f, /Saúde/);
});

test('nenhuma obra sai "em risco" e o pago à frente não aparece', () => {
  const emRisco = GC.entregas.lista().filter((e) => e.situacao === 'em_risco' && e.origem && e.origem.obra);
  GC.data.bairros.forEach((b) => {
    const t = GC.transparenciaCidadao(b.id);
    t.obras.forEach((o) => {
      assert.ok(['entregue', 'no_prazo', 'atrasada', 'parada'].includes(o.situacao), `${o.id}: ${o.situacao}`);
      assert.ok(['Entregue', 'No prazo', 'Atrasada', 'Parada'].includes(o.rotulo));
      Object.keys(o).forEach((k) => assert.ok(!/frente|risco|esperado/i.test(k), `campo interno ${k}`));
    });
    assert.ok(!JSON.stringify(js(t)).match(/pagoAFrente|gastoAFrente|em_risco/), b.id);
  });
  // Se houver obra em risco no painel, no portal ela aparece "No prazo".
  emRisco.forEach((e) => assert.equal(GC.obraPublica(e.origem.obra).situacao, 'no_prazo'));
});

test('obras do bairro em ordem de previsão, com os números de GC.obras', () => {
  const t = GC.transparenciaCidadao('vila_nova');
  assert.ok(t.obras.length > 0);
  assert.ok(t.obras.every((o, i) => i === 0 || t.obras[i - 1].previsao <= o.previsao));
  const ob = GC.obras.resumo().obras.find((o) => o.id === t.obras[0].id);
  assert.equal(t.obras[0].contratoMi, Math.round(ob.contratoMi * 10) / 10);
  assert.equal(t.obras[0].pagoMi, Math.round(ob.gastoMi * 10) / 10);
  assert.equal(GC.transparenciaCidadao('nao_existe'), null);
});
