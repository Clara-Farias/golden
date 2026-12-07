const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Cruzamento de dados por bairro (js/cruzamento.js, js/ia/cruzamento-ia.js, rota em js/rotas.js).
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'relatorios.js', 'rotas.js', 'cruzamento.js', 'contrato.js', 'ia-roteiro.js'];

for (const cidade of ['pequena', 'media', 'grande']) {
  test(`${cidade}: cada indicador tem um valor por bairro (ou "sem dado"), sem NaN`, () => {
    const GC = carregar({ cidade }, ...ARQUIVOS);
    const ocorrencias = GC.criarStore(GC.data).ocorrencias();
    for (const i of GC.cruzamento.indicadores({ id: 'prefeito' })) {
      const v = i.valores({ ocorrencias });
      for (const b of GC.data.bairros) {
        const x = v[b.id];
        assert.ok(x === null || x === undefined || Number.isFinite(x), `${i.id} em ${b.id}: ${x}`);
      }
    }
    for (const p of GC.cruzamento.prontos({ id: 'prefeito' })) {
      const r = GC.cruzamento.cruzar(p.a, p.b, { ocorrencias });
      assert.ok(r && r.leitura.length >= 2, p.rotulo);
      assert.equal(Object.values(r.grupos).reduce((s, g) => s + g.length, 0), r.n, `${p.rotulo}: todo bairro com dado está num grupo`);
    }
  });
}

const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
const store = GC.criarStore(GC.data);
const ocorrencias = store.ocorrencias();
const ctx = { ocorrencias };

test('os números são os mesmos das outras telas (nada inventado para o cruzamento)', () => {
  const b = GC.data.bairros.find((x) => x.id === 'centro');
  const v = (id) => GC.cruzamento.indicador(id).valores(ctx).centro;
  assert.equal(v('satisfacao'), GC.data.satisfacaoPorBairro.centro);
  const casos = GC.data.areas.reduce((s, a) => s + ((GC.data.historico30d[a.id] || {}).centro || 0), 0);
  assert.equal(v('casos'), Math.round((casos * 1000 / b.populacao) * 100) / 100, 'casos de 30 dias por mil habitantes');
  assert.equal(v('bos'), Math.round((GC.data.seguranca.porBairro30d.centro * 1000 / b.populacao) * 100) / 100);
  assert.equal(v('frequencia'), GC.data.series.frequenciaEscolar.centro);
  // Bairro sem UBS fica sem dado (não vira zero).
  const semUbs = GC.data.bairros.find((x) => !GC.data.series.lotacaoUbs.some((u) => u.bairroId === x.id));
  assert.equal(GC.cruzamento.indicador('ubs').valores(ctx)[semUbs.id], null);
});

test('Spearman: ordem perfeita dá 1 e -1; empates não quebram', () => {
  assert.equal(GC.cruzamento.spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(GC.cruzamento.spearman([1, 2, 3, 4], [9, 7, 5, 1]), -1);
  assert.equal(GC.cruzamento.spearman([1, 1, 2, 3], [1, 1, 2, 3]), 1);
  // Um bairro muito fora da curva não vira a relação (Pearson viraria).
  assert.ok(GC.cruzamento.spearman([1, 2, 3, 4, 5, 6, 7, 1000], [1, 2, 3, 4, 5, 6, 7, 8]) > 0.9);
});

test('grupos seguem o sentido do indicador: satisfação ruim é baixa, casos ruins são altos', () => {
  const r = GC.cruzamento.cruzar('satisfacao', 'casos', ctx);
  for (const p of r.grupos.ambos) {
    assert.ok(p.a < r.medianaA, `${p.nome}: satisfação abaixo da mediana`);
    assert.ok(p.b > r.medianaB, `${p.nome}: casos acima da mediana`);
  }
  for (const p of r.grupos.nenhum) assert.ok(p.a >= r.medianaA && p.b <= r.medianaB, p.nome);
  assert.match(r.leitura[r.leitura.length - 1], /não prova/);
});

test('B.O.s × quedas de energia: relação forte entre bairros e a linha do tempo da cidade', () => {
  const r = GC.cruzamento.cruzar('bos', 'casos_infraestrutura', ctx);
  assert.equal(r.forca.nivel, 'forte');
  assert.match(r.leitura[0], /onde B\.O\.s está pior, casos de Infraestrutura também tende a estar/);
  const mediaDe = (l) => l.reduce((s, v) => s + v, 0) / l.length;
  assert.ok(r.tempo && r.tempo.a.length === 12 && Math.abs(mediaDe(r.tempo.a) - 100) <= 1 && Math.abs(mediaDe(r.tempo.b) - 100) <= 1, 'índice com a média do ano = 100');
  // Sem série mensal do mesmo conceito, não há linha do tempo.
  assert.equal(GC.cruzamento.cruzar('satisfacao', 'abertas', ctx).tempo, null);
});

test('perfil: o gestor do setor só cruza a pasta e os de contexto; o cidadão, nada', () => {
  const ids = GC.cruzamento.indicadores({ id: 'setor', area: 'saude' }).map((i) => i.id);
  assert.ok(ids.includes('casos_saude') && ids.includes('ubs') && ids.includes('satisfacao'));
  assert.ok(!ids.includes('bos') && !ids.includes('casos_seguranca'));
  assert.equal(GC.cruzamento.prontos({ id: 'setor', area: 'saude' })[0].a, 'casos_saude');
  assert.equal(GC.cruzamento.indicadores({ id: 'cidadao' }).length, 0);
  // Ocorrências abertas do setor: só as da pasta.
  const doSetor = GC.cruzamento.indicador('abertas').valores({ ocorrencias, areas: ['saude'] });
  const todas = GC.cruzamento.indicador('abertas').valores(ctx);
  assert.ok(Object.keys(todas).some((b) => doSetor[b] < todas[b]));
});

test('interpretar: acha os dois indicadores na ordem do pedido, sem contar o mesmo trecho duas vezes', () => {
  const par = (t) => { const p = GC.cruzamento.interpretar(t, { id: 'prefeito' }); return p && `${p.a}|${p.b}`; };
  assert.equal(par('cruze B.O.s com quedas de energia'), 'bos|casos_infraestrutura');
  assert.equal(par('cruze casos de saúde com satisfação'), 'casos_saude|satisfacao');
  assert.equal(par('relação entre coleta no prazo e satisfação'), 'coleta|satisfacao');
  assert.equal(par('frequência escolar x vulnerabilidade'), 'frequencia|vulnerabilidade');
  assert.equal(par('como estão os leitos?'), null);
});

test('rota #/cruzamento/<a>/<b> vai e volta', () => {
  assert.deepEqual({ ...GC.lerRota('#/cruzamento') }, { tela: 'cruzamento', a: null, b: null });
  const r = GC.lerRota('#/cruzamento/bos/casos_infraestrutura');
  assert.equal(GC.hashDe(r), '#/cruzamento/bos/casos_infraestrutura');
});

test('Maia: "cruze X com Y" responde com leitura, mapa, tela e planilha; o resto segue para os temas', () => {
  GC.storeAtual = store;
  const r = GC.sanearResposta(GC.ia.perguntar('Cruze B.O.s com quedas de energia', { ocorrencias, memoria: [] }));
  assert.deepEqual([...GC.validarResposta(r)], []);
  assert.equal(r.cenario, 'cruzamento');
  assert.equal(r.mapa.tipo, 'grupos');
  assert.equal(Object.keys(r.mapa.grupos).length, 25, 'todo bairro com os dois números entra no mapa');
  assert.ok(r.acoes.some((a) => a.tipo === 'abrirTela' && a.payload.rota.tela === 'cruzamento' && a.payload.rota.a === 'bos'));
  assert.equal(r.arquivo.modelo, 'cruzamento');
  const doc = GC.montarArquivoMaia(JSON.parse(JSON.stringify(r.arquivo)));
  assert.equal(doc.secoes[0].linhas.length, GC.data.bairros.length);
  // Comparar bairros não é cruzamento de indicadores.
  assert.notEqual(GC.ia.perguntar('Compare Centro e Porto Dourado', { ocorrencias, memoria: [] }).cenario, 'cruzamento');
});

test('Maia na tela do cruzamento: "explique este cruzamento" usa o par da tela', () => {
  const res = GC.cruzamento.cruzar('frequencia', 'vulnerabilidade', ctx);
  const r = GC.sanearResposta(GC.ia.perguntar('Explique este cruzamento', { ocorrencias, memoria: [], foco: { tipo: 'cruzamento', res } }));
  assert.equal(r.cenario, 'cruzamento_tela');
  assert.match(r.texto, /Frequência escolar × Vulnerabilidade/);
  assert.match(r.texto, /Por onde começar/);
});

test('mapa principal: a camada "grupos" passa no contrato e a legenda diz o que é cada cor', () => {
  const res = GC.cruzamento.cruzar('bos', 'casos_infraestrutura', ctx);
  const m = GC.cruzamento.mapa(res);
  assert.deepEqual([...GC.validarResposta({ texto: 'x', mapa: m })], []);
  assert.equal(m.rotulos.soA, 'Só no A (B.O.s)');
  assert.equal(m.rotulos.ambos, 'Piores nos dois');
  // Grupo inventado ou bairro que não existe: a camada cai fora.
  assert.equal(GC.sanearResposta({ texto: 'x', mapa: { tipo: 'grupos', grupos: { centro: 'pessimo' } } }).mapa, undefined);
  assert.equal(GC.sanearResposta({ texto: 'x', mapa: { tipo: 'grupos', grupos: { atlantida: 'ambos' } } }).mapa, undefined);

  // A pintura do mapa principal (js/mapa-logica.js): número do grupo por bairro e a legenda com as contagens.
  const L = carregar('data.js', 'contrato.js', 'mapa-logica.js').mapaLogica;
  assert.deepEqual({ ...L.ordemDosGrupos({ centro: 'ambos', vila_nova: 'nenhum', x: 'nada' }) }, { centro: 1, vila_nova: 4 });
  const html = L.htmlGrupos({ grupos: m.grupos, rotulos: m.rotulos });
  assert.match(html, /Piores nos dois <small>9<\/small>/);
  assert.match(html, /Só no A \(B\.O\.s\)/);
  assert.match(L.htmlLegenda('Título', false, { grupos: m.grupos, rotulos: m.rotulos }), /legenda-grupos/);
});
