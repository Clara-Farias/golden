const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Ações prontas da caixa da Maia (js/ia/acoes-prontas.js) e o tema de prioridade (js/ia/tema-prioridade.js).
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'data-gestao.js',
  'store.js', 'data-equipes.js', 'operacao.js', 'caixa-entrada.js', 'pactos.js', 'reuniao.js', 'indicadores.js', 'relatorios.js', 'cruzamento.js', 'contrato.js', 'data-comunicacao.js', 'comunicacao-maia.js', 'comunicacao.js', 'ia-roteiro.js'];
const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
const store = GC.criarStore(GC.data);
GC.storeAtual = store; // como no app.js: os arquivos da Maia montam com a mesma store das telas
const ocorrencias = store.ocorrencias();
const contexto = (extra = {}) => Object.assign({ ocorrencias, memoria: [], desempenho: store.desempenho ? store.desempenho(null) : undefined }, extra);
const PREFEITO = { id: 'prefeito' };
const SETOR = { id: 'setor', area: 'saude' };
const acoes = (cat) => cat.grupos.flatMap((g) => g.acoes);

test('catálogo: grupos, ids únicos e campos de cada ação', () => {
  const cat = GC.acoesProntasMaia({ perfil: PREFEITO, sugestoes: GC.ia.sugestoes });
  assert.deepEqual([...cat.grupos.map((g) => g.id)], ['entender', 'escrever', 'gerar', 'divulgar', 'agir', 'comunicacao', 'perguntas']);
  const ids = acoes(cat).map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'ids únicos');
  for (const a of acoes(cat)) {
    assert.ok(a.nome && a.pergunta && a.icone, a.id);
    assert.doesNotMatch(a.nome, /\p{Extended_Pictographic}/u, 'o ícone vem do Tabler, não de emoji');
  }
  assert.equal(cat.atalhos.length, 4);
  assert.equal(cat.atalhos[0].id, 'primeiro');
});

test('catálogo: o gestor do setor não cobra a própria pasta; o cidadão não tem ações', () => {
  const ids = acoes(GC.acoesProntasMaia({ perfil: SETOR })).map((a) => a.id);
  for (const fora of ['oficio', 'cobrar-atrasadas', 'prazos', 'prestacao', 'pauta']) assert.ok(!ids.includes(fora), fora);
  assert.ok(ids.includes('priorizar-criticas'));
  const cidadao = GC.acoesProntasMaia({ perfil: { id: 'cidadao' } });
  assert.equal(cidadao.grupos.length + cidadao.atalhos.length, 0);
});

test('catálogo: a tela aberta vem primeiro, no catálogo e nos atalhos', () => {
  const cat = GC.acoesProntasMaia({ perfil: PREFEITO, foco: { tipo: 'gabinete' } });
  assert.equal(cat.grupos[0].id, 'tela');
  assert.equal(cat.atalhos[0].id, 'gabinete-falta');
  assert.equal(cat.atalhos.length, 4);
});

test('cada ação pronta tem resposta de verdade (nunca o "não encontrei")', () => {
  for (const [perfil, extra] of [[PREFEITO, {}], [SETOR, { areasPerfil: ['saude'] }]]) {
    const daLista = acoes(GC.acoesProntasMaia({ perfil })).filter((a) => !a.id.startsWith('pergunta-'));
    for (const a of daLista) {
      const r = GC.sanearResposta(GC.ia.perguntar(a.pergunta, contexto(extra)));
      assert.deepEqual([...GC.validarResposta(r)], [], a.pergunta);
      assert.notEqual(r.cenario, 'fallback', `${perfil.id}: ${a.pergunta}`);
      assert.doesNotMatch(r.texto, /Ainda não tenho os números desta semana/, a.pergunta);
    }
  }
});

test('prioridade: "o que fazer primeiro" começa pela mais grave, com ação e mapa', () => {
  const r = GC.ia.perguntar('O que devo fazer primeiro?', contexto());
  assert.equal(r.cenario, 'prioridade');
  const o = ocorrencias.find((x) => r.texto.startsWith(`Comece por ${x.titulo}`));
  assert.ok(o, r.texto);
  assert.equal(o.severidade, 'critica');
  assert.ok(r.acoes.some((a) => a.tipo === 'focarOcorrencia' && a.payload.ocorrenciaId === o.id));
});

test('prioridade: "bairro pior" dá o ranking com gráfico; "piorou" continua no resumo', () => {
  const r = GC.ia.perguntar('Qual bairro está pior hoje?', contexto());
  assert.equal(r.cenario, 'prioridade');
  assert.equal(r.grafico.tipo, 'barra');
  assert.match(r.texto, /está pior agora/);
  assert.equal(GC.ia.perguntar('o que piorou na semana?', contexto()).cenario, 'resumo');
});

test('prioridade: gestor do setor só vê a pasta dele', () => {
  const r = GC.ia.perguntar('O que devo fazer primeiro?', contexto({ areasPerfil: ['saude'] }));
  const o = ocorrencias.find((x) => r.texto.startsWith(`Comece por ${x.titulo}`));
  assert.ok(!o || o.area === 'saude', r.texto);
});

test('prioridade: com o Resumo do dia aberto, a resposta da tela vence', () => {
  const resumo = { decisoes: [{ titulo: 'Decisão X', bairro: 'Centro', acoes: ['cobrar'] }], totalDecisoes: 1, destaques: [] };
  const r = GC.ia.perguntar('O que devo fazer primeiro?', contexto({ foco: { tipo: 'resumoDia', resumo } }));
  assert.match(r.texto, /Decisão X/);
});

// ---- arquivos da Maia (js/ia/arquivos.js) ----
const pedir = (texto, extra) => {
  const r = GC.sanearResposta(GC.ia.perguntar(texto, contexto(extra)));
  assert.deepEqual([...GC.validarResposta(r)], [], texto);
  return r;
};
// O documento tem a forma de um relatório: é o que o PDF e o CSV da tela Relatórios sabem desenhar.
function formaDeRelatorio(doc, nome) {
  assert.ok(doc.titulo && doc.subtitulo && doc.periodo && doc.periodo.rotulo, nome);
  assert.ok(Array.isArray(doc.kpis) && doc.kpis.length && Array.isArray(doc.topicos) && doc.topicos.length, nome);
  for (const s of doc.secoes) {
    assert.ok(['tabela', 'lista', 'barras'].includes(s.tipo), `${nome}: ${s.titulo}`);
    if (s.tipo === 'tabela' && !s.vazio) for (const l of s.linhas) assert.equal(l.length, s.colunas.length, `${nome}: ${s.titulo}`);
  }
  assert.ok(doc.nome && doc.fontes.length, nome);
  assert.ok(GC.relatorioCsv(doc).includes(doc.titulo), nome);
}

test('arquivos: cada pedido devolve resumo, arquivo válido e o documento monta de novo pelo arquivo', () => {
  const casos = [
    ['Gere o relatório executivo dos últimos 30 dias', 'relatorio', 'pdf'],
    ['Gere a prestação de contas dos últimos 90 dias em Word', 'prestacao', 'doc'],
    ['Gere o briefing de visita ao bairro Centro', 'briefing', 'pdf'],
    ['Prepare a pauta da reunião do secretariado', 'pauta', 'pdf'],
    ['Gere uma planilha Excel com as ocorrências abertas', 'planilha', 'xlsx'],
  ];
  for (const [texto, modelo, primeiro] of casos) {
    const r = pedir(texto);
    assert.equal(r.cenario, `arquivo_${modelo}`, texto);
    assert.equal(r.arquivo.modelo, modelo);
    assert.equal(r.arquivo.formatos[0], primeiro, texto);
    // Guardado na conversa (JSON) e montado de novo no clique.
    const doc = GC.montarArquivoMaia(JSON.parse(JSON.stringify(r.arquivo)));
    assert.equal(doc.titulo, r.arquivo.titulo);
    formaDeRelatorio(doc, modelo);
  }
});

test('arquivos: relatório segue secretaria, bairro e período do pedido; abre a tela Relatórios', () => {
  const sec = pedir('Gere o relatório da Defesa Civil dos últimos 90 dias');
  assert.equal(sec.arquivo.params.tipo, 'secretaria');
  assert.equal(sec.arquivo.params.alvo, 'defesa_civil');
  assert.equal(sec.arquivo.params.periodo, '90');
  const tela = sec.acoes.find((a) => a.tipo === 'abrirTela');
  assert.equal(tela.payload.rota.tela, 'relatorios');
  assert.equal(pedir('Monte o relatório do bairro Centro').arquivo.params.tipo, 'bairro');
  // Comparação: dois bairros (ou secretarias) e "comparando"/"lado a lado".
  const comp = pedir('Gere um relatório comparando os bairros Centro e Vila Nova');
  assert.equal(comp.arquivo.params.tipo, 'comparacao');
  assert.equal(comp.arquivo.params.alvo, 'bairros:centro,vila_nova');
  assert.equal(GC.montarArquivoMaia(comp.arquivo).titulo, 'Comparação entre bairros');
  assert.equal(pedir('Monte um relatório com Saúde e Educação lado a lado').arquivo.params.alvo, 'secretarias:saude,educacao');
  // Gestor do setor: sempre a própria pasta.
  const setor = pedir('Gere o relatório executivo', { areasPerfil: ['saude'] });
  assert.equal(setor.arquivo.params.alvo, 'saude');
  // "Resuma este relatório" é pergunta sobre a tela, não pedido de arquivo.
  assert.ok(!/^arquivo_/.test(pedir('Resuma este relatório').cenario || ''));
});

test('arquivos: briefing sem bairro vai para o mais crítico; pontos de atenção vêm primeiro', () => {
  const r = pedir('Gere o briefing de visita ao bairro');
  const pior = pedir('Qual bairro está pior hoje?');
  const nome = GC.data.bairros.find((b) => b.id === r.arquivo.params.bairro).nome;
  assert.ok(pior.texto.startsWith(nome), `${nome} × ${pior.texto}`);
  const doc = GC.montarArquivoMaia(r.arquivo);
  assert.equal(doc.secoes[0].titulo, 'Pontos de atenção para a conversa');
});

test('arquivos: a pauta e a planilha do gestor do setor ficam na pasta dele', () => {
  const pauta = GC.montarArquivoMaia(pedir('Prepare a pauta da reunião do secretariado', { areasPerfil: ['saude'] }).arquivo);
  const nomeSaude = GC.data.areas.find((a) => a.id === 'saude').secretaria.nome;
  for (const l of pauta.secoes[0].linhas) assert.equal(l[2], nomeSaude);
  const plan = GC.montarArquivoMaia(pedir('Gere uma planilha Excel', { areasPerfil: ['saude'] }).arquivo);
  const ocorr = plan.secoes.find((s) => s.titulo === 'Ocorrências abertas');
  for (const l of ocorr.linhas) assert.equal(l[2], nomeSaude);
});

test('contrato: arquivo e abrirTela inválidos são descartados', () => {
  const r = GC.sanearResposta({ texto: 'x', arquivo: { modelo: 'virus', params: {}, titulo: 't', formatos: ['exe'] }, acoes: [{ rotulo: 'a', tipo: 'abrirTela', payload: { rota: { tela: 'admin' } } }] });
  assert.equal(r.arquivo, undefined);
  assert.equal(r.acoes, undefined);
});

// ---- card para as redes (js/ia/cards.js) e resumo em áudio (js/ia/audio.js) ----
test('card: cada modelo sai do pedido certo, com prévia em SVG 1080 × 1080 e PNG/SVG para baixar', () => {
  const casos = [
    ['Faça um card para as redes com o número em destaque', 'numero'],
    ['Faça um card para as redes com a evolução em 6 meses', 'evolucao'],
    ['Faça um card para as redes com o aviso de chuva', 'aviso'],
    ['Faça um card para as redes sobre a última entrega', 'entrega'],
  ];
  for (const [texto, modelo] of casos) {
    const r = pedir(texto);
    assert.equal(r.cenario, 'arquivo_card', texto);
    assert.equal(r.arquivo.params.modelo, modelo, texto);
    assert.deepEqual([...r.arquivo.formatos], ['png', 'svg']);
    const p = GC.previaArquivoMaia(JSON.parse(JSON.stringify(r.arquivo)));
    assert.equal(p.tipo, 'imagem');
    assert.match(p.svg, /^<svg[^>]+viewBox="0 0 1080 1080"/);
    assert.doesNotMatch(p.svg, /undefined|NaN|null/, `${modelo}: campo vazio no SVG`);
    assert.ok(p.svg.includes(GC.cidade ? GC.cidade.nome : 'Vila Dourada'));
    // Os outros três modelos ficam como botões.
    assert.equal(r.acoes.filter((a) => a.tipo === 'perguntar').length, 3);
  }
});

test('card: segue a secretaria e o bairro do pedido', () => {
  const coleta = pedir('Faça um post sobre a coleta de lixo');
  assert.equal(coleta.arquivo.params.alvo, 'limpeza');
  const nomeLimpeza = GC.data.areas.find((a) => a.id === 'limpeza').secretaria.nome;
  assert.ok(GC.previaArquivoMaia(coleta.arquivo).svg.includes(nomeLimpeza.toUpperCase()));
  const aviso = pedir('Faça um card de aviso de alagamento no Centro');
  const area = GC.risco.resumo(ocorrencias).areas.find((a) => a.id === aviso.arquivo.params.alvo);
  assert.equal(area.bairroId, 'centro');
});

test('áudio: roteiro falável (sem % nem +), com o mais urgente e a meta; gestor ouve a pasta dele', () => {
  const r = pedir('Leia o resumo da semana em voz alta');
  assert.equal(r.cenario, 'arquivo_audio');
  const p = GC.previaArquivoMaia(r.arquivo);
  assert.equal(p.tipo, 'audio');
  assert.doesNotMatch(p.texto, /%|\+\d|p\.p\./);
  assert.match(p.texto, /por cento/);
  assert.match(p.texto, /Fim do resumo\.$/);
  const setor = GC.previaArquivoMaia(pedir('resumo em áudio', { areasPerfil: ['saude'] }).arquivo).texto;
  assert.match(setor, new RegExp(GC.data.areas.find((a) => a.id === 'saude').secretaria.nome));
  assert.equal(GC.textoParaFala('Espera +9% (mês) · 3,4 h e 2 p.p.'), 'Espera mais 9 por cento no mês, 3 vírgula 4 horas e 2 pontos percentuais');
});
