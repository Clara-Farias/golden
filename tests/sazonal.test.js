const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Calendário sazonal (js/data-sazonal.js), o widget (js/widgets/sazonal.js) e o tema da Maia (js/ia/tema-sazonal.js).
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'data-sazonal.js'];
const GC = carregar({ cidade: 'media' }, ...DADOS);
const NOV = 10;

test('o mês do cenário é o da âncora (novembro), mesmo em outro dia', () => {
  assert.equal(GC.relogio.mesCenario, NOV);
  const outro = carregar({ cidade: 'media', hoje: '2027-05-20' }, ...DADOS);
  assert.equal(outro.relogio.mesCenario, NOV);
  assert.equal(outro.sazonal.agora().nomeMes, 'novembro');
});

test('temporada com série: meses e pico saem da mesma série da tela da secretaria', () => {
  const chuvas = GC.sazonal.temporadas().find((t) => t.id === 'chuvas');
  const serie = GC.data.secretarias.defesa_civil.serie.meses;
  assert.equal(chuvas.origem, 'serie');
  // A série fecha no mês anterior ao do cenário: o ponto i é o mês (nov + i) % 12.
  const pior = serie.indexOf(Math.max(...serie));
  assert.equal(chuvas.pico, (NOV + pior) % 12);
  assert.equal(chuvas.fonte.valorPico, Math.max(...serie));
  for (const m of chuvas.meses) assert.ok(chuvas.intensidade[m] >= GC.sazonal.LIMIAR, `mês ${m}`);
  // Seguidos: cada mês é o anterior + 1.
  chuvas.meses.slice(1).forEach((m, i) => assert.equal(m, (chuvas.meses[i] + 1) % 12));
  assert.equal(GC.sazonal.periodo(chuvas), 'set a mar');
  assert.equal(chuvas.pico, 0, 'pico em janeiro');
});

test('marcos: meses válidos, sem intensidade inventada; preparo antes do início', () => {
  const todas = GC.sazonal.temporadas();
  const ids = todas.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'ids únicos');
  for (const t of todas) {
    assert.ok(GC.data.areas.some((a) => a.id === t.area), `${t.id}: área`);
    assert.ok(t.meses.length >= 1 && t.meses.every((m) => m >= 0 && m < 12), `${t.id}: meses`);
    if (t.origem === 'marco') { assert.equal(t.intensidade, null); assert.equal(t.pico, null); }
    t.preparo.forEach((m) => assert.ok(!t.meses.includes(m), `${t.id}: preparo fora da temporada`));
    if (t.camada) assert.ok(['leitos', 'escolas', 'obras', 'frota', 'coleta', 'farmacias', 'risco', 'calor-bo'].includes(t.camada), `${t.id}: camada`);
  }
});

test('novembro: chuvas em curso, dengue e fim de ano em preparo, volta às aulas depois', () => {
  const s = GC.sazonal.agora();
  assert.deepEqual([...s.emCurso.map((t) => t.id)], ['chuvas']);
  for (const id of ['dengue', 'fim-de-ano', 'internacoes']) assert.ok(s.emPreparo.some((t) => t.id === id), id);
  assert.ok(s.proximas.some((t) => t.id === 'volta-aulas'));
  assert.equal(s.emPreparo[0].faltamMeses, 1, 'o mais próximo primeiro');
});

test('meta de preparo atrasada: temporada começou e a meta não está concluída', () => {
  const s = GC.sazonal.agora();
  const titulos = s.atrasadas.map((a) => a.meta.titulo);
  assert.ok(titulos.includes('Limpar 100% das galerias antes das chuvas'));
  assert.ok(!titulos.includes('Plano de contingência atualizado'), 'concluída não atrasa');
  // Antes da temporada (em julho), nada está atrasado nas chuvas.
  assert.equal(GC.sazonal.agora(6).atrasadas.filter((a) => a.temporadaId === 'chuvas').length, 0);
});

test('a situação muda com o mês olhado', () => {
  const em = (mes, id) => GC.sazonal.agora(mes).todas.find((t) => t.id === id).situacao;
  assert.equal(em(0, 'chuvas'), 'pico');
  assert.equal(em(7, 'chuvas'), 'preparo');
  assert.equal(em(5, 'chuvas'), 'preparo');
  assert.equal(em(4, 'chuvas'), 'fora');
  assert.equal(em(11, 'fim-de-ano'), 'temporada');
});

test('as outras cidades também têm calendário (série escalada, mesma forma)', () => {
  for (const cidade of ['pequena', 'grande']) {
    const g = carregar({ cidade }, ...DADOS);
    const chuvas = g.sazonal.temporadas().find((t) => t.id === 'chuvas');
    assert.equal(chuvas.pico, 0, cidade);
  }
});

test('widget: mês, faixa de 12 meses e as metas atrasadas', () => {
  const W = carregar({ cidade: 'media' }, 'icones.js', 'contrato.js', ...DADOS, 'visualizacoes.js');
  assert.ok(W.WIDGETS.some((w) => w.id === 'sazonal' && w.ordem === 370));
  const html = W.conteudoWidget.sazonal({});
  assert.match(html, /Novembro/);
  assert.equal((html.match(/<li title=/g) || []).length, W.sazonal.temporadas().length);
  assert.match(html, /Limpar 100% das galerias antes das chuvas \(58%\)/);
  assert.match(html, /data-camada="risco"/);
});

test('Maia: visão geral e uma época citada', () => {
  const M = carregar({ cidade: 'media' }, ...DADOS, 'store.js', 'contrato.js', 'ia-roteiro.js');
  const store = M.criarStore(M.data);
  M.storeAtual = store;
  const ctx = { ocorrencias: store.ocorrencias(), memoria: [] };
  const geral = M.sanearResposta(M.ia.perguntar('O que preparar para os próximos meses?', ctx));
  assert.equal(geral.cenario, 'sazonal');
  assert.deepEqual([...M.validarResposta(geral)], []);
  assert.match(geral.texto, /Em novembro/);
  assert.match(geral.texto, /galerias/);
  const aulas = M.ia.perguntar('Quando é a volta às aulas?', ctx);
  assert.equal(aulas.cenario, 'sazonal');
  assert.match(aulas.texto, /^Volta às aulas: fev/);
});

test('rota #/sazonal: com e sem mês, ida e volta', () => {
  const R = carregar({ cidade: 'media' }, ...DADOS, 'rotas.js');
  assert.deepEqual({ ...R.lerRota('#/sazonal') }, { tela: 'sazonal', mes: null });
  assert.deepEqual({ ...R.lerRota('#/sazonal/mar') }, { tela: 'sazonal', mes: 'mar' });
  assert.deepEqual({ ...R.lerRota('#/sazonal/xyz') }, { tela: 'sazonal', mes: null });
  assert.equal(R.hashDe({ tela: 'sazonal', mes: 'jan' }), '#/sazonal/jan');
  assert.equal(R.hashDe({ tela: 'sazonal', mes: null }), '#/sazonal');
});

test('perfil: o setor abre o calendário; o cidadão vai para "Para você"', () => {
  const P = carregar({ cidade: 'media' }, ...DADOS, 'perfil.js');
  assert.equal(P.rotaDoPerfil({ tela: 'sazonal' }, { id: 'setor', area: 'saude' }).tela, 'sazonal');
  assert.equal(P.rotaDoPerfil({ tela: 'sazonal' }, { id: 'cidadao' }).tela, 'cidadao');
  assert.ok(P.menuDoPerfil([], { id: 'setor', area: 'saude' }).some((i) => i.rota.tela === 'sazonal'));
});

test('tela: mês olhado vem da rota; setor vê a pasta em destaque', () => {
  const T = carregar({ cidade: 'media' }, 'icones.js', 'contrato.js', ...DADOS, 'visualizacoes.js', 'tela-sazonal.js');
  assert.equal(T.mesDaRotaSazonal({ tela: 'sazonal', mes: 'mar' }), 2);
  assert.equal(T.mesDaRotaSazonal({ tela: 'sazonal', mes: null }), NOV);
  const el = { innerHTML: '', addEventListener() {} };
  const tela = T.criarTelaSazonal(el);
  tela.mostrar({ tela: 'sazonal', mes: null }, { areas: null });
  assert.match(el.innerHTML, /Em novembro/);
  assert.match(el.innerHTML, /Limpar 100% das galerias antes das chuvas/);
  assert.match(el.innerHTML, /data-saz-temp="chuvas"/);
  assert.match(el.innerHTML, /sz-barras/, 'a temporada aberta (chuvas) mostra a série');
  tela.mostrar({ tela: 'sazonal', mes: 'jan' }, { areas: ['saude'] });
  assert.match(el.innerHTML, /Em janeiro/);
  assert.match(el.innerHTML, /sua pasta/);
  assert.ok(el.innerHTML.indexOf('Saúde') < el.innerHTML.indexOf('Defesa Civil'), 'a pasta vem primeiro');
});

test('Maia: a resposta abre a tela do calendário', () => {
  const M = carregar({ cidade: 'media' }, ...DADOS, 'store.js', 'contrato.js', 'ia-roteiro.js');
  const store = M.criarStore(M.data);
  M.storeAtual = store;
  const r = M.sanearResposta(M.ia.perguntar('O que vem por aí nos próximos meses?', { ocorrencias: store.ocorrencias(), memoria: [] }));
  assert.deepEqual([...M.validarResposta(r)], []);
  assert.ok(r.acoes.some((a) => a.tipo === 'abrirTela' && a.payload.rota.tela === 'sazonal'));
});

test('Resumo da semana: linha da época do ano, no recorte de secretarias', () => {
  const R = carregar({ cidade: 'media' }, ...DADOS, 'resumo-semana.js');
  const geral = R.resumoDaSemana({});
  assert.match(geral.temporada.texto, /^Chuvas de verão \(pico em janeiro\) em curso\. Preparar: /);
  assert.equal(geral.temporada.atrasadas, 2);
  const saude = R.resumoDaSemana({ areas: ['saude'] });
  assert.doesNotMatch(saude.temporada.texto, /Chuvas/);
  assert.match(saude.temporada.texto, /dengue/);
  assert.equal(saude.temporada.atrasadas, 0);
  assert.equal(R.resumoDaSemana({ areas: ['limpeza'] }).temporada, null, 'sem época na pasta: sem linha');
});

test('telão: cena "Época do ano" com o pico e as metas atrasadas; filtro de secretarias', () => {
  const T = carregar({ cidade: 'media' }, ...DADOS, 'contrato.js', 'telao/cena-sazonal.js');
  const cena = T.cenasTelao.find((c) => c.id === 'sazonal');
  const todas = cena.montar({ dados: {} });
  assert.match(todas.titulo, /^Chuvas de verão: pico em janeiro, com 2 compromissos de preparo atrasados$/);
  assert.match(todas.html, /Limpar 100% das galerias/);
  const so = (area) => ({ desempenho: { secretarias: T.data.areas.map((a) => ({ area: a.id, noFiltro: a.id === area })) } });
  assert.match(cena.montar({ dados: so('saude') }).titulo, /^Hora de preparar: /);
  assert.equal(cena.disponivel(so('limpeza')), false);
  assert.equal(cena.montar({ dados: so('limpeza') }), null);
});

test('portal: "Fique atento neste mês" só com a dica ao morador e o telefone da Prefeitura', () => {
  const P = carregar({ cidade: 'media' }, ...DADOS, 'contrato.js', 'store.js', 'tela-cidadao.js');
  P.atendimentoPortal = () => ({ telefone: '0800 123 4567' });
  const lista = P.conteudoCidadao({ ocorrencias: [] }).epoca;
  assert.deepEqual([...lista.map((e) => e.id)], ['chuvas', 'fim-de-ano', 'dengue'], 'em curso primeiro; internações não têm dica ao morador');
  assert.equal(lista[0].quando, 'até março');
  assert.equal(lista[2].quando, 'a partir de fevereiro');
  assert.match(lista.find((e) => e.id === 'fim-de-ano').dica, /0800 123 4567/);
  for (const e of lista) assert.doesNotMatch(e.dica, /meta|%/, 'nada interno');
});
