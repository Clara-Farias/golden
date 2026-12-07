// Relatórios de comparação: bairros, secretarias ou dois períodos lado a lado.
// Spec: "Relatórios de comparação" em docs/specs/2026-11-12-vila-dourada-relatorios-personalizaveis-design.md
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js', 'relatorios.js', 'rotas.js', 'indicadores.js', 'relatorio-formatos.js');
GC.agora = () => 1_700_000_000_000;
const novo = () => GC.criarStore(GC.data);
const comparar = (alvo, periodo = '30', extra = {}, s = novo()) => GC.montarRelatorio(s, Object.assign({ tipo: 'comparacao', alvo, periodo }, extra));
const coluna = (rel, rotulo) => rel.secoes[0].linhas.find((l) => l[0] === rotulo);
const semLixo = (rel) => { const j = JSON.stringify(rel); assert.ok(!/undefined|NaN/.test(j), j.match(/.{30}(undefined|NaN).{10}/)); };

test('alvo da comparação: modo e ids válidos, de 2 a 4; o resto é inválido', () => {
  assert.equal(JSON.stringify(GC.lerAlvoComparacao('bairros:centro,vila_nova')), JSON.stringify({ modo: 'bairros', ids: ['centro', 'vila_nova'] }));
  assert.equal(GC.lerAlvoComparacao('bairros:centro'), null);
  assert.equal(GC.lerAlvoComparacao('bairros:centro,centro'), null);
  assert.equal(GC.lerAlvoComparacao('secretarias:saude,educacao,limpeza,mobilidade,seguranca'), null);
  assert.deepEqual([...GC.lerAlvoComparacao('secretarias:saude,xyz,educacao').ids], ['saude', 'educacao']);
  assert.deepEqual({ ...GC.lerAlvoComparacao('periodos:m6-8') }, { modo: 'periodos', base: 'm6-8' });
  assert.equal(GC.lerAlvoComparacao('periodos:30'), null);
  assert.equal(GC.lerAlvoComparacao('-'), null);
});

test('bairros: uma coluna por bairro, com os mesmos números do relatório de bairro', () => {
  const s = novo();
  const r = comparar('bairros:centro,vila_nova,lagoa_azul', '30', {}, s);
  semLixo(r);
  assert.deepEqual([...r.secoes[0].colunas], ['Indicador', 'Centro', 'Vila Nova', 'Lagoa Azul', 'Média da cidade']);
  assert.deepEqual([...r.secoes.map((x) => x.id)], ['comparativo', 'casos-por-secretaria', 'ocorrencias']);
  for (const [i, id] of ['centro', 'vila_nova', 'lagoa_azul'].entries()) {
    const sozinho = GC.montarRelatorio(s, { tipo: 'bairro', alvo: id, periodo: '30' });
    const k = (kid) => sozinho.kpis.find((x) => x.id === kid).valor;
    assert.equal(coluna(r, 'Ocorrências ativas')[i + 1], k('ativas'), id);
    assert.equal(coluna(r, 'Fora do prazo')[i + 1], k('estourados'), id);
    assert.equal(coluna(r, 'Satisfação')[i + 1], k('satisfacao'), id);
    assert.equal(coluna(r, 'Casos registrados (30 dias)')[i + 1], k('casos'), id);
  }
  assert.equal(r.kpis.length, 0);
  assert.equal(r.painel.kpis.length, 3);
  assert.equal(r.painel.direita.barras.length, 3);
  assert.ok(r.topicos.every((t) => /[.]$/.test(t)));
});

test('secretarias: % no prazo, tempo e mês anterior iguais aos do relatório de secretaria', () => {
  const s = novo();
  const r = comparar('secretarias:saude,infraestrutura', '30', {}, s);
  semLixo(r);
  assert.deepEqual([...r.secoes[0].colunas], ['Indicador', 'Saúde', 'Infraestrutura']);
  for (const [i, id] of ['saude', 'infraestrutura'].entries()) {
    const sozinho = GC.montarRelatorio(s, { tipo: 'secretaria', alvo: id, periodo: '30', comparar: true });
    const k = (kid) => sozinho.kpis.find((x) => x.id === kid);
    assert.equal(coluna(r, 'No prazo (30 dias)')[i + 1], k('no-prazo').valor, id);
    assert.equal(coluna(r, 'No prazo (mês anterior)')[i + 1], k('no-prazo').anterior, id);
    assert.equal(coluna(r, 'Tempo médio (30 dias)')[i + 1], k('tempo-medio').valor, id);
    assert.equal(coluna(r, 'Alertas ativos')[i + 1], k('alertas').valor, id);
    assert.equal(coluna(r, 'Executado')[i + 1], k('executado').valor, id);
  }
  // Barras com a meta e link para a secretaria.
  assert.equal(r.painel.direita.meta, 85);
  assert.ok(r.painel.direita.barras.every((b) => b.link && b.link.tipo === 'secretaria'));
});

test('períodos: A × B pela curva de alertas e pela série de cada secretaria, com a leitura certa', () => {
  const s = novo();
  const r = comparar('periodos:m6-8', 'm9-11', {}, s);
  semLixo(r);
  assert.deepEqual([...r.secoes.map((x) => x.id)], ['comparativo', 'alertas-por-mes']);
  const curva = GC.alertasPorMes();
  const al = coluna(r, 'Alertas disparados');
  assert.equal(al[1], curva.slice(6, 9).reduce((a, b) => a + b, 0).toLocaleString('pt-BR'));
  assert.equal(al[2], curva.slice(9, 12).reduce((a, b) => a + b, 0).toLocaleString('pt-BR'));
  // Uma linha por secretaria com série; "menor é melhor" nas contagens e tempos, "maior" nos %.
  const linhas = r.secoes[0].linhas;
  assert.equal(linhas.length, 2 + GC.data.areas.length);
  for (const l of linhas) assert.ok(['melhorou', 'piorou', 'estável', '—'].includes(l[4]), l.join(' | '));
  const seg = linhas.find((l) => /^Segurança/.test(l[0]));
  const sr = s.paginaSecretaria('seguranca').serie;
  const media = (de, ate) => sr.meses.slice(de, ate + 1).reduce((a, b) => a + b, 0) / (ate - de + 1);
  assert.equal(seg[4], media(9, 11) < media(6, 8) ? 'melhorou' : 'piorou');
  // Sem ponto decimal em inglês.
  assert.ok(linhas.every((l) => !/\d\.\d/.test(l[1]) && !/\d\.\d/.test(l[2])), 'decimal com vírgula');
  assert.match(r.periodo.rotulo, /^A: .* × B: /);
  assert.equal(r.secoes[1].linhas.length, 6);
});

test('períodos de tamanhos diferentes: contagens em média por mês, e o resumo avisa', () => {
  const r = comparar('periodos:m0-8', 'm9-11');
  const curva = GC.alertasPorMes();
  const al = coluna(r, 'Alertas disparados (média por mês)');
  assert.ok(al, r.secoes[0].linhas.map((l) => l[0]).join(' | '));
  assert.equal(al[1], Math.round(curva.slice(0, 9).reduce((a, b) => a + b, 0) / 9).toLocaleString('pt-BR'));
  assert.equal(al[2], Math.round(curva.slice(9, 12).reduce((a, b) => a + b, 0) / 3).toLocaleString('pt-BR'));
  assert.ok(r.topicos.some((t) => /tamanhos diferentes \(9 e 3 meses\)/.test(t)));
  assert.equal(r.painel.kpis[0].rotulo, 'Alertas por mês no período B');
  // Mesmo tamanho: totais.
  assert.ok(coluna(comparar('periodos:m6-8', 'm9-11'), 'Alertas disparados'));
});

test('comparação no CSV e no Word, sem tabela de indicadores; "Montar" esconde seções', () => {
  const r = comparar('bairros:centro,vila_nova', '30', { ocultar: ['ocorrencias'] });
  const csv = GC.relatorioCsv(r);
  assert.ok(csv.includes('Comparativo'));
  assert.ok(!csv.includes('Ocorrências ativas nos bairros'));
  assert.equal(r.versao, 'resumida');
  const html = GC.relatorioWordHtml(r);
  assert.ok(!html.includes('<h2>Números</h2>'));
  assert.ok(html.includes('Comparativo'));
  // Filtros não valem na comparação.
  const f = comparar('secretarias:saude,educacao', '30', { gravidades: ['critica'], comparar: true }).filtros;
  assert.equal(f.grav, null);
  assert.equal(f.comparar, false);
});

test('rota da comparação: alvo canônico, período certo para cada modo, padrão quando inválido', () => {
  const b = GC.lerRota('#/relatorios/comparacao/bairros:centro,vila_nova/90');
  assert.equal(b.alvo, 'bairros:centro,vila_nova');
  assert.equal(b.periodo, '30');
  assert.equal(GC.hashDe(b), '#/relatorios/comparacao/bairros:centro,vila_nova/30');
  const p = GC.lerRota('#/relatorios/comparacao/periodos:m0-2/m9-11');
  assert.equal(p.alvo, 'periodos:m0-2');
  assert.equal(p.periodo, 'm9-11');
  assert.equal(GC.lerRota('#/relatorios/comparacao/periodos:m0-2/30').periodo, 'm9-11');
  const pad = GC.lerRota('#/relatorios/comparacao/bairros:centro/30');
  assert.equal(pad.alvo, GC.comparacaoPadrao().alvo);
  assert.equal(GC.lerRota('#/relatorios/comparacao/secretarias:saude,educacao/30/sem:metas').ocultar[0], 'metas');
  assert.ok(!('gravidades' in GC.lerRota('#/relatorios/comparacao/bairros:centro,vila_nova/30/grav:critica')));
});
