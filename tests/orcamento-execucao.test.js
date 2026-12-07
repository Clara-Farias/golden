const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Execução do orçamento por programa (js/data-orcamento.js, fase 1 da spec de contratos e orçamento): fonte única dos
// números de orçamento do painel. Spec: docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
  'data-gestao.js', 'data-secretarias.js'];
const montar = (cidade = 'media') => carregar({ cidade }, ...DADOS);
const GC = montar();
// O que a página da secretaria mostrava antes da fonte única (js/data-secretarias.js).
const EXECUTADO = { infraestrutura: 61, defesa_civil: 79, saude: 74, educacao: 78, seguranca: 81, mobilidade: 70, limpeza: 77 };
const DOTACAO = { infraestrutura: 140.2, defesa_civil: 18.6, saude: 298.6, educacao: 331.9, seguranca: 46.1, mobilidade: 64.5, limpeza: 52.3 };

test('as partes de cada pasta somam 100 e a dotação da pasta é a de GC.data.secretarias (nas três cidades)', () => {
  Object.entries(GC.data.orcamento.programas).forEach(([a, progs]) => {
    assert.equal(progs.reduce((s, p) => s + p.partePct, 0), 100, a);
  });
  for (const cidade of ['pequena', 'media', 'grande']) {
    const G = montar(cidade);
    const ex = G.orcamento.execucao();
    Object.entries(G.data.secretarias).forEach(([a, s]) => {
      const area = ex.areas.find((x) => x.id === a);
      assert.ok(area, `${cidade}: ${a}`);
      assert.ok(Math.abs(area.dotacaoAtualMi - s.orcamento.dotacaoMi) < 0.06, `${cidade} ${a}: ${area.dotacaoAtualMi} ≠ ${s.orcamento.dotacaoMi}`);
    });
  }
});

test('o executadoPct alinhado é o liquidado e bate com o de hoje das sete pastas', () => {
  for (const cidade of ['pequena', 'media', 'grande']) {
    const G = montar(cidade);
    const ex = G.orcamento.execucao();
    Object.entries(EXECUTADO).forEach(([a, pct]) => {
      assert.equal(G.data.secretarias[a].orcamento.executadoPct, pct, `${cidade} ${a}`);
      assert.equal(ex.areas.find((x) => x.id === a).executadoPct, pct, `${cidade} ${a}`);
    });
  }
  Object.entries(DOTACAO).forEach(([a, d]) => assert.equal(GC.data.secretarias[a].orcamento.dotacaoMi, d, a));
});

test('empenhado ≥ liquidado ≥ pago em todo programa e unidade; disponível = dotação − empenhado', () => {
  const ex = GC.orcamento.execucao();
  [...ex.programas, ...ex.areas].forEach((p) => {
    assert.ok(p.empenhadoMi >= p.liquidadoMi && p.liquidadoMi >= p.pagoMi, p.id);
    assert.ok(Math.abs(p.disponivelMi - (p.dotacaoAtualMi - p.empenhadoMi)) < 0.11, p.id);
    assert.ok(p.fimDoAnoMi >= p.liquidadoMi && p.fimDoAnoMi <= Math.max(p.dotacaoAtualMi, p.liquidadoMi) + 0.01, `${p.id}: projeção`);
  });
  // O esperado até agora é o do mês do cenário (outubro fechado), não o do relógio do navegador.
  assert.equal(ex.mesesFechados, 10);
  assert.equal(ex.esperadoPct, Math.round(GC.data.orcamento.curvaMensal.slice(0, 10).reduce((s, n) => s + n, 0) * 100));
});

test('GC.gestao.orcamento() e a camada por bairro somam o mesmo empenhado de execucao()', () => {
  const ex = GC.orcamento.execucao();
  const g = GC.gestao.orcamento();
  assert.equal(g.empenhadoMi, ex.cidade.empenhadoMi);
  assert.equal(g.previstoMi, ex.cidade.dotacaoAtualMi);
  assert.equal(g.esperadoPct, ex.esperadoPct);
  assert.deepEqual(g.areas.map((a) => a.id), ex.areas.map((a) => a.id));
  assert.ok(Math.abs(g.previstoMi - g.areas.reduce((s, a) => s + a.previstoMi, 0)) < 0.2);
  assert.ok(g.areas.some((a) => a.id === 'assistencia'), 'assistência continua com o mesmo id');
  assert.equal(GC.orcamento.resumo().empenhadoMi, ex.cidade.empenhadoMi);
  // A Saúde passa de 310 para a dotação da página da secretaria (decisão 2).
  assert.equal(g.areas.find((a) => a.id === 'saude').previstoMi, 298.6);
});

test('limites(): Educação apertada, Saúde folgada, pessoal acima do alerta (o momento da demonstração)', () => {
  const l = Object.fromEntries(GC.orcamento.limites().map((x) => [x.id, x]));
  assert.equal(l.educacao.aplicadoPct, 23.8);
  assert.equal(l.educacao.projetadoPct, 25.4);
  assert.equal(l.educacao.situacao, 'apertado');
  assert.equal(l.saude.situacao, 'cumpre');
  assert.ok(l.saude.aplicadoPct > 20);
  assert.equal(l.pessoal.aplicadoPct, 50);
  assert.equal(l.pessoal.situacao, 'alerta');
  // As três cidades dão os mesmos percentuais (tudo escala pela população).
  ['pequena', 'grande'].forEach((c) => {
    const o = Object.fromEntries(montar(c).orcamento.limites().map((x) => [x.id, x.situacao]));
    assert.deepEqual({ ...o }, { educacao: 'apertado', saude: 'cumpre', pessoal: 'alerta' }, c);
  });
});

test('limites(): a situação muda de cumpre para apertado e não cumpre quando os números mudam', () => {
  const G = montar();
  const base = G.data.orcamento.receitas.transferencias;
  const icms = base[0];
  const original = icms.previstoAnoMi;
  icms.previstoAnoMi = original - 60; // base menor: a Educação folga
  assert.equal(G.orcamento.limites()[0].situacao, 'cumpre');
  icms.previstoAnoMi = original + 40; // base maior: a projeção cai abaixo do mínimo
  assert.equal(G.orcamento.limites()[0].situacao, 'nao_cumpre');
  icms.previstoAnoMi = original;
  assert.equal(G.orcamento.limites()[0].situacao, 'apertado');
  G.data.orcamento.pessoal.pct12m.push(52);
  assert.equal(G.orcamento.limites()[2].situacao, 'prudencial');
  G.data.orcamento.pessoal.pct12m.push(54.2);
  assert.equal(G.orcamento.limites()[2].situacao, 'nao_cumpre');
  G.data.orcamento.pessoal.pct12m.push(47);
  assert.equal(G.orcamento.limites()[2].situacao, 'cumpre');
});

test('alinhar() lê os remanejamentos aprovados do registro e reescreve a dotação da pasta (gancho da fase 2)', () => {
  const G = montar();
  G.registroOrcamento = { ajustes: () => ({ 'infra-vias': -1.2, 'infra-iluminacao': 1.2, 'sau-obras': 3 }) };
  G.orcamento.alinhar();
  const infra = G.orcamento.execucao({ area: 'infraestrutura' });
  assert.equal(G.data.secretarias.infraestrutura.orcamento.dotacaoMi, 140.2, 'remanejar dentro da pasta não muda o total');
  assert.ok(Math.abs(G.orcamento.programa('infra-iluminacao').dotacaoAtualMi - (G.orcamento.programa('infra-iluminacao').dotacaoInicialMi + 1.2)) < 0.01);
  assert.equal(G.data.secretarias.saude.orcamento.dotacaoMi, 301.6);
  assert.equal(G.data.secretarias.saude.orcamento.dotacaoInicialMi, 298.6);
  assert.equal(infra.cidade.dotacaoInicialMi, 140.2);
  delete G.registroOrcamento;
  G.orcamento.alinhar();
  assert.equal(G.data.secretarias.saude.orcamento.dotacaoMi, 298.6);
});

test('projeção e receitas fecham as contas', () => {
  const p = GC.orcamento.projecao();
  assert.ok(p.fimDoAnoPct > GC.orcamento.execucao().cidade.liquidadoPct && p.fimDoAnoPct <= 100);
  assert.ok(Math.abs(p.sobraMi - p.areas.reduce((s, a) => s + a.sobraMi, 0)) < 0.5);
  const r = GC.orcamento.receitas();
  const a = GC.gestao.arrecadacao();
  assert.equal(r.propriasRealizadoMi, a.anoMi);
  assert.ok(r.baseImpostosMi < r.previstoMi, 'as taxas ficam fora da base dos pisos');
  assert.ok(r.baseRealizadaMi < r.baseImpostosMi);
  // Em outubro o esperado é ~83% do ano: receita nesse ritmo não está atrasada.
  assert.equal(r.esperadoPct, Math.round((GC.relogio.mesCenario / 12) * 100));
  [...r.proprias, ...r.transferencias].forEach((t) => assert.equal(t.abaixo, t.pct < r.esperadoPct - 5, t.nome));
});
