// Relatórios personalizáveis (fase 1): ids, ocultar, observações, versão resumida, rota, marca e meta.
// Spec: docs/specs/2026-11-12-vila-dourada-relatorios-personalizaveis-design.md
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js', 'relatorios.js', 'rotas.js', 'indicadores.js', 'personalizacao.js', 'relatorio-formatos.js');
GC.agora = () => 1_700_000_000_000;
const novo = () => GC.criarStore(GC.data);
const ALVO = { secretaria: 'saude', bairro: 'centro' };
const montar = (tipo, extra = {}) => GC.montarRelatorio(novo(), Object.assign({ tipo, alvo: ALVO[tipo] || '-', periodo: '30' }, extra));

// Contrato: os ids viram rota e, na fase 3, modelos salvos. Mudar um id quebra links já compartilhados.
const IDS = {
  executivo: { kpis: ['orcamento', 'executado', 'resolvidas', 'no-prazo', 'atencao', 'satisfacao'], secoes: ['painel-secretarias', 'execucao', 'limites', 'contratos', 'recursos', 'dea', 'atencao-agora', 'prazos', 'recomendacoes'] },
  secretaria: { kpis: ['orcamento', 'executado', 'no-prazo', 'tempo-medio', 'alertas', 'status'], secoes: ['evolucao', 'metas', 'entregas', 'programas', 'contratos', 'recursos', 'dea', 'metas-pactuadas', 'unidades', 'alertas-ativos', 'prazos'] },
  bairro: { kpis: ['populacao', 'ativas', 'estourados', 'satisfacao', 'casos'], secoes: ['comparacao', 'unidades', 'entregas', 'ocorrencias', 'prazos', 'participacao'] },
  alertas: { kpis: ['disparados', 'criticos', 'no-prazo', 'tempo-medio'], secoes: ['por-secretaria', 'por-regra', 'por-bairro'] },
};

test('ids de indicadores e seções: os da spec, únicos dentro do relatório, em todos os períodos', () => {
  for (const [tipo, ids] of Object.entries(IDS)) {
    const r = montar(tipo);
    assert.deepEqual([...r.kpis.map((k) => k.id)], ids.kpis, tipo);
    assert.deepEqual([...r.secoes.map((s) => s.id)], ids.secoes, tipo);
    for (const periodo of GC.periodosDoRelatorio(tipo)) {
      const x = montar(tipo, { periodo });
      const todos = [...x.kpis, ...x.secoes].map((i) => i.id);
      assert.ok(todos.every(Boolean), `${tipo} ${periodo}: item sem id`);
      assert.equal(new Set(x.kpis.map((k) => k.id)).size, x.kpis.length, `${tipo} ${periodo}`);
      assert.equal(new Set(x.secoes.map((s) => s.id)).size, x.secoes.length, `${tipo} ${periodo}`);
    }
  }
  // "Por mês" só existe em período por meses.
  assert.ok(montar('alertas', { periodo: '12m' }).secoes.some((s) => s.id === 'por-mes'));
});

test('ocultar: tira o pedido, mantém a ordem do resto; tópicos e painel não mudam', () => {
  const completo = montar('executivo');
  const r = montar('executivo', { ocultar: ['orcamento', 'execucao', 'nao-existe'] });
  assert.deepEqual([...r.kpis.map((k) => k.id)], IDS.executivo.kpis.filter((id) => id !== 'orcamento'));
  assert.deepEqual([...r.secoes.map((s) => s.id)], ['painel-secretarias', 'limites', 'contratos', 'recursos', 'dea', 'atencao-agora', 'prazos', 'recomendacoes']);
  assert.deepEqual([...r.ocultos], ['orcamento', 'execucao']);
  assert.deepEqual(JSON.parse(JSON.stringify(r.topicos)), JSON.parse(JSON.stringify(completo.topicos)));
  assert.deepEqual(JSON.parse(JSON.stringify(r.painel)), JSON.parse(JSON.stringify(completo.painel)));
  assert.equal(completo.versao, 'completa');
  assert.equal(r.versao, 'resumida');
});

test('ocultar tudo não vale: o relatório sai completo', () => {
  const todos = [...IDS.bairro.kpis, ...IDS.bairro.secoes];
  const r = montar('bairro', { ocultar: todos });
  assert.equal(r.kpis.length, IDS.bairro.kpis.length);
  assert.equal(r.secoes.length, IDS.bairro.secoes.length);
  assert.equal(r.versao, 'completa');
  assert.ok([...r.partes.indicadores, ...r.partes.secoes].every((x) => x.visivel));
});

test('partes: lista tudo, com visível certo e a marca de "só no documento"', () => {
  const r = montar('executivo', { ocultar: ['satisfacao', 'recomendacoes'] });
  assert.deepEqual([...r.partes.indicadores.map((x) => x.id)], IDS.executivo.kpis);
  assert.deepEqual([...r.partes.secoes.map((x) => x.id)], IDS.executivo.secoes);
  assert.equal(r.partes.indicadores.find((x) => x.id === 'satisfacao').visivel, false);
  assert.equal(r.partes.secoes.find((x) => x.id === 'recomendacoes').soDocumento, true);
  assert.equal(GC.rotuloVersao(r), 'versão resumida · 8 de 9 seções · 5 de 6 indicadores');
  assert.equal(GC.rotuloVersao(montar('executivo')), '');
});

test('versão resumida: as linhas que sobram no CSV são as mesmas do relatório completo', () => {
  const linhas = (rel) => GC.relatorioCsv(rel).split('\r\n');
  const completo = new Set(linhas(montar('secretaria')));
  const resumido = linhas(montar('secretaria', { ocultar: ['metas', 'orcamento'] }));
  assert.ok(resumido.every((l) => completo.has(l)), resumido.find((l) => !completo.has(l)));
  assert.ok(!resumido.includes('Metas do plano de governo'));
});

test('observações: última seção, cortadas em 1.000, em branco não entram; CSV escapa', () => {
  const r = montar('alertas', { observacoes: '  Levar à reunião; "urgente"\nsegunda linha  ' });
  const ult = r.secoes[r.secoes.length - 1];
  assert.deepEqual({ id: ult.id, titulo: ult.titulo, tipo: ult.tipo }, { id: 'observacoes', titulo: 'Observações', tipo: 'texto' });
  assert.equal(ult.texto, 'Levar à reunião; "urgente"\nsegunda linha');
  assert.ok(GC.relatorioCsv(r).includes('"Levar à reunião; ""urgente""\nsegunda linha"'));
  assert.equal(montar('alertas', { observacoes: 'x'.repeat(1500) }).secoes.at(-1).texto.length, 1000);
  assert.ok(!montar('alertas', { observacoes: '   ' }).secoes.some((s) => s.id === 'observacoes'));
  // Aplicar de novo troca a nota, sem duplicar a seção.
  const duas = GC.comObservacoes(r, 'outra');
  assert.equal(duas.secoes.filter((s) => s.id === 'observacoes').length, 1);
  assert.equal(duas.secoes.at(-1).texto, 'outra');
});

test('Word: escapa as observações e mostra a versão resumida no subtítulo', () => {
  const r = montar('executivo', { ocultar: ['execucao'], observacoes: '<script>alert(1)</script>' });
  const html = GC.relatorioWordHtml(r);
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('versão resumida · 8 de 9 seções'));
  assert.ok(!html.includes('Execução orçamentária'));
});

test('rota: sem:<ids> vira ocultar; sem nada oculto a rota é a de sempre', () => {
  const r = GC.lerRota('#/relatorios/executivo/-/30/sem:orcamento,recomendacoes');
  assert.deepEqual([...r.ocultar], ['orcamento', 'recomendacoes']);
  assert.equal(GC.hashDe(r), '#/relatorios/executivo/-/30/sem:orcamento,recomendacoes');
  assert.ok(!('ocultar' in GC.lerRota('#/relatorios/executivo/-/30/qualquer')));
  assert.ok(!('ocultar' in GC.lerRota('#/relatorios/executivo/-/30/sem:')));
  assert.deepEqual([...GC.lerRota('#/relatorios/bairro/centro/30/sem:Casos,<x>,casos').ocultar], ['casos', 'x']);
  assert.equal(GC.hashDe({ tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30', ocultar: [] }), '#/relatorios/executivo/-/30');
});

test('marca do documento: cor da personalização com contraste; senão a padrão; logo só PNG/JPEG', () => {
  const original = GC.personalizacao;
  const com = (cor, logo) => { GC.personalizacao = { config: () => ({ resolver: () => ({ aparencia: { cor }, marca: { logo } }) }) }; return GC.marcaDoDocumento(); };
  try {
    const azul = com('#1e3a8a', 'data:image/png;base64,AAAA');
    assert.deepEqual([...azul.cor], [30, 58, 138]);
    assert.equal(azul.logo, 'data:image/png;base64,AAAA');
    assert.match(azul.nomePrefeitura, /^Prefeitura Municipal/);
    const clara = com('#f5f5a0', 'data:image/svg+xml;base64,AAAA');
    assert.deepEqual([...clara.cor], [20, 22, 28]);
    assert.equal(clara.logo, null);
  } finally {
    GC.personalizacao = original;
  }
});

test('meta de prazo: uma só, do catálogo (GAB01), 85 nos três portes', () => {
  for (const porte of ['pequena', 'media', 'grande']) assert.equal(GC.metaNoPrazo(porte), 85);
  assert.equal(montar('executivo').kpis.find((k) => k.id === 'no-prazo').detalhe, 'meta 85%');
});

// ---- Fase 2: recorte de secretarias, gravidade e mês anterior ----
const area = (id) => GC.data.areas.find((a) => a.id === id);

test('recorte (executivo): números, tabelas, barras e recomendações seguem as secretarias escolhidas', () => {
  const s = novo();
  const areas = ['saude', 'infraestrutura'];
  const r = GC.montarRelatorio(s, { tipo: 'executivo', alvo: '-', periodo: '30', secretarias: areas });
  const d = s.desempenho(null, areas).resumo;
  assert.equal(r.kpis.find((k) => k.id === 'no-prazo').valor, `${d.noPrazoPct}%`);
  assert.equal(r.kpis.find((k) => k.id === 'resolvidas').valor, d.resolvidas.toLocaleString('pt-BR'));
  assert.equal(r.kpis.find((k) => k.id === 'atencao').valor, String(s.atencao(areas).todas.length));
  const nomes = areas.map((id) => area(id).secretaria.nome);
  assert.deepEqual([...r.secoes.find((x) => x.id === 'painel-secretarias').linhas.map((l) => l[0])].sort(), [...nomes].sort());
  assert.equal(r.painel.direita.barras.length, 2);
  // Recomendações: só das pastas do recorte (link de secretaria ou ocorrência delas).
  const daPasta = (l) => (l.tipo === 'secretaria' ? areas.includes(l.id) : areas.includes(s.todas().find((o) => o.id === l.id).area));
  assert.ok(r.painel.esquerda.itens.every((i) => daPasta(i.link)));
  assert.equal(r.kpis.find((k) => k.id === 'satisfacao').detalhe, 'cidade inteira');
  assert.equal(GC.rotuloFiltros(r), 'Recorte: Infraestrutura e Saúde');
  assert.match(r.subtitulo, /2 secretarias \(recorte\)/);
});

test('recorte com todas as secretarias = sem filtro; ids inválidos são ignorados', () => {
  const todas = GC.data.areas.map((a) => a.id);
  const sem = montar('executivo');
  const comTodas = montar('executivo', { secretarias: [...todas, 'xyz'] });
  assert.equal(comTodas.filtros.areas, null);
  assert.equal(GC.relatorioCsv(comTodas), GC.relatorioCsv(sem));
  assert.equal(montar('executivo', { secretarias: ['xyz'] }).filtros.areas, null);
  // Secretaria e bairro não têm recorte.
  assert.equal(montar('bairro', { secretarias: ['saude'] }).filtros.areas, null);
});

test('recorte (alertas): regras, total, por secretaria e por bairro só das pastas escolhidas', () => {
  const r = montar('alertas', { secretarias: ['defesa_civil'] });
  const regras = Object.entries(GC.data.regras).filter(([tipo]) => GC.areaDoTipo(tipo) === 'defesa_civil');
  const total = regras.reduce((n, [, x]) => n + x.disparos30d, 0);
  assert.equal(r.kpis.find((k) => k.id === 'disparados').valor, total.toLocaleString('pt-BR'));
  assert.equal(r.secoes.find((x) => x.id === 'por-regra').linhas.length, regras.length);
  assert.deepEqual([...r.secoes.find((x) => x.id === 'por-secretaria').linhas.map((l) => l[0])], ['Defesa Civil']);
  const hist = GC.data.historico30d.defesa_civil || {};
  const casos = r.secoes.find((x) => x.id === 'por-bairro').linhas.reduce((n, l) => n + Number(l[1]), 0);
  assert.equal(casos, Object.values(hist).reduce((a, b) => a + b, 0));
  // Por mês: a curva da cidade × a parte do recorte, e diz que é estimativa.
  const meses = montar('alertas', { periodo: '12m', secretarias: ['defesa_civil'] });
  assert.match(meses.secoes.find((x) => x.id === 'por-mes').titulo, /estimativa/);
  assert.match(meses.painel.direita.legenda, /Estimativa/);
});

test('gravidade: as ocorrências e o que é contado nelas seguem o filtro, nos três tipos', () => {
  const s = novo();
  const so = (o) => o.severidade === 'critica';
  const ex = GC.montarRelatorio(s, { tipo: 'executivo', alvo: '-', periodo: '30', gravidades: ['critica'] });
  assert.equal(ex.kpis.find((k) => k.id === 'atencao').valor, String(s.atencao().todas.filter(so).length));
  assert.equal(ex.secoes.find((x) => x.id === 'atencao-agora').linhas.length, s.atencao().todas.filter(so).length);
  const sec = GC.montarRelatorio(s, { tipo: 'secretaria', alvo: 'saude', periodo: '30', gravidades: ['critica'] });
  const alertasSaude = s.paginaSecretaria('saude').alertas.filter(so);
  assert.equal(sec.kpis.find((k) => k.id === 'alertas').valor, String(alertasSaude.length));
  assert.equal(sec.secoes.find((x) => x.id === 'alertas-ativos').linhas.length, alertasSaude.length);
  const b = GC.montarRelatorio(s, { tipo: 'bairro', alvo: 'centro', periodo: '30', gravidades: ['alta', 'media'] });
  const ativas = s.ocorrencias(null, 'centro').filter((o) => o.severidade !== 'critica');
  assert.equal(b.kpis.find((k) => k.id === 'ativas').valor, String(ativas.length));
  assert.equal(GC.rotuloFiltros(b), 'urgência média e baixa');
  // Alertas não tem filtro de gravidade; todas marcadas = sem filtro.
  assert.equal(montar('alertas', { gravidades: ['critica'] }).filtros.grav, null);
  assert.equal(montar('executivo', { gravidades: ['critica', 'alta', 'media'] }).filtros.grav, null);
});

test('mês anterior: coluna só em 30 dias, com o dado ou "—", e nos arquivos', () => {
  const r = montar('executivo', { comparar: true });
  const t = GC.tabelaIndicadores(r);
  assert.deepEqual([...t.colunas], ['Indicador', 'Valor', 'Mês anterior', 'Observação']);
  const d = novo().desempenho(null).resumo;
  assert.equal(t.linhas.find((l) => l[0] === 'No prazo')[2], `${d.noPrazoPctAnt}%`);
  assert.equal(t.linhas.find((l) => l[0] === 'Orçamento 2026')[2], '—');
  assert.ok(GC.relatorioCsv(r).includes('Mês anterior'));
  assert.equal(montar('executivo', { periodo: '90', comparar: true }).filtros.comparar, false);
  assert.equal(GC.tabelaIndicadores(montar('executivo', { periodo: '90', comparar: true })).colunas.length, 3);
  // Bairro não tem mês anterior nos dados: sem comparação, nem pela rota.
  assert.equal(montar('bairro', { comparar: true }).filtros.comparar, false);
  assert.ok(!('comparar' in GC.lerRota('#/relatorios/bairro/centro/30/cmp')));
  const sec = GC.tabelaIndicadores(montar('secretaria', { comparar: true }));
  assert.notEqual(sec.linhas.find((l) => /^Tempo médio/.test(l[0]))[2], '—');
});

test('filtros vão para o subtítulo dos arquivos e para o CSV', () => {
  const r = montar('executivo', { secretarias: ['saude'], gravidades: ['critica'], ocultar: ['execucao'] });
  assert.match(GC.subtituloDocumento(r), /Recorte: Saúde · urgência alta · versão resumida/);
  assert.equal(GC.relatorioCsv(r).split('\r\n')[2], 'Recorte: Saúde · urgência alta');
});

test('rota: sec, grav e cmp, na ordem certa; inválidos e "tudo marcado" ficam de fora', () => {
  const r = GC.lerRota('#/relatorios/executivo/-/30/sem:execucao/sec:saude,defesa_civil,xyz/grav:critica/cmp');
  assert.deepEqual([...r.secretarias], ['defesa_civil', 'saude']);
  assert.deepEqual([...r.gravidades], ['critica']);
  assert.equal(r.comparar, true);
  assert.equal(GC.hashDe(r), '#/relatorios/executivo/-/30/sem:execucao/sec:defesa_civil,saude/grav:critica/cmp');
  // Bairro não tem recorte; alertas não tem gravidade.
  assert.ok(!('secretarias' in GC.lerRota('#/relatorios/bairro/centro/30/sec:saude')));
  assert.ok(!('gravidades' in GC.lerRota('#/relatorios/alertas/-/30/grav:critica')));
  const todas = GC.data.areas.map((a) => a.id).join(',');
  assert.ok(!('secretarias' in GC.lerRota('#/relatorios/executivo/-/30/sec:' + todas)));
  assert.equal(GC.hashDe({ tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30', ocultar: [], secretarias: [], gravidades: [], comparar: false }), '#/relatorios/executivo/-/30');
});
