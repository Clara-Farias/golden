const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Maia v2, fase 1 (docs/specs/2026-11-12-vila-dourada-maia-v2-design.md): extrator único, pesos, exclusões,
// pergunta de volta, "Você quis dizer…", bairro em qualquer tema e panorama do bairro.
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js',
  'data-vigilancia.js', 'data-transito.js', 'data-habitacao.js', 'data-predios.js', 'data-economia.js', 'data-eventos.js', 'cidade.js', 'data-secretarias.js', 'data-gestao.js',
  'store.js', 'contrato.js', 'ia-roteiro.js'];
const cidade = (c) => carregar({ cidade: c }, ...ARQUIVOS);
const GC = cidade('media');
const ctx = (extra = {}) => Object.assign({ ocorrencias: GC.criarStore(GC.data).ocorrencias() }, extra);
const perguntar = (p, extra) => GC.ia.perguntar(p, ctx(extra));
const valida = (r, p) => assert.deepEqual([...GC.validarResposta(r)], [], p);

test('extrator: bairros na ordem da frase, pelo nome inteiro ou pelo apelido', () => {
  assert.deepEqual([...GC.iaEntender('compare Centro e Porto').bairros], ['centro', 'porto_dourado']);
  assert.deepEqual([...GC.iaEntender('segurança no Jardim das Flores e na Vila Nova').bairros], ['jardim_das_flores', 'vila_nova']);
  assert.deepEqual([...GC.iaEntender('como está a Vila Dourada?').bairros], [], 'o nome da cidade não é bairro');
  assert.deepEqual([...GC.iaEntender('qual a cor do céu').bairros], []);
});

test('extrator: todo bairro das 3 cidades é reconhecido pelo nome', () => {
  for (const c of ['pequena', 'media', 'grande']) {
    const G = cidade(c);
    for (const b of G.data.bairros) assert.deepEqual([...G.iaEntender(`como está ${b.nome}?`).bairros], [b.id], `${c}: ${b.nome}`);
  }
});

test('extrator: secretaria, período, comparação, porquê, continuação e intenção', () => {
  const e = GC.iaEntender('escreva um ofício cobrando a Infraestrutura');
  assert.deepEqual([...e.secretarias], ['infraestrutura']);
  assert.equal(e.intencao, 'rascunho');
  assert.equal(e.documento, 'oficio');
  assert.equal(GC.iaEntender('quantos comunicados saíram?').intencao, null, 'citar um documento não é pedir rascunho');
  const lote = GC.iaEntender('cobrar todas as críticas');
  assert.equal(lote.intencao, 'lote');
  assert.equal(lote.acao, 'cobrar');
  const m = GC.iaEntender('e no mês passado?');
  assert.equal(m.periodo.id, 'mes_passado');
  assert.ok(m.continuacao);
  assert.equal(GC.iaEntender('nos últimos 15 dias').periodo.dias, 15);
  assert.ok(GC.iaEntender('compare Centro e Porto').comparar);
  assert.ok(GC.iaEntender('por que piorou?').porque);
  assert.ok(!GC.iaEntender('como está a saúde?').porque);
});

test('chave casa no começo da palavra: "cobrando" não é obra, "metade" não é meta, "útil" não é UTI', () => {
  const temas = (p) => GC.ia.pontuar(p).map((x) => x.id);
  assert.ok(!temas('escreva um ofício cobrando a Infraestrutura').includes('obras'));
  assert.ok(!temas('qual a metade disso?').includes('desempenho'));
  assert.ok(!temas('isso é útil?').includes('leitos'));
  assert.equal(temas('quais obras estão atrasadas?')[0], 'obras');
  assert.equal(temas('as metas foram batidas?')[0], 'desempenho');
});

test('palavra específica pesa mais que genérica e exclusão tira o tema errado', () => {
  assert.equal(perguntar('fila de escola no Porto').cenario, 'educacao');
  assert.equal(perguntar('fila da UBS').cenario, 'saude');
  assert.equal(perguntar('a UBS perto da escola está cheia?').cenario, 'saude', 'UBS é específica: a exclusão não vale');
  assert.notEqual(perguntar('queda de árvore na Vila Nova').cenario, 'energia');
  assert.equal(perguntar('teve queda de energia?').cenario, 'energia');
});

test('empate fraco: a Maia pergunta de volta e o botão refaz a pergunta com o tema escolhido', () => {
  const r = perguntar('qual a fila?');
  assert.equal(r.cenario, 'esclarecer');
  assert.match(r.texto, /“fila”.*das UBS ou das escolas e creches\?/);
  valida(r);
  assert.deepEqual([...r.acoes.map((a) => a.payload.tema)], ['saude', 'educacao']);
  assert.ok(r.acoes.every((a) => a.tipo === 'perguntar' && a.payload.texto === 'qual a fila?'));
  assert.equal(perguntar('qual a fila?', { tema: 'educacao' }).cenario, 'educacao');
  // Gestor da Saúde: no empate, fica o tema da pasta dele.
  assert.equal(perguntar('qual a fila?', { areasPerfil: ['saude'] }).cenario, 'saude');
});

test('"Você quis dizer…": erro de digitação sugere o tema certo', () => {
  const r = perguntar('aagamento');
  assert.equal(r.cenario, 'fallback');
  assert.match(r.texto, /Você quis dizer/);
  assert.equal(r.acoes[0].payload.texto, 'Onde mais alaga este mês?');
  assert.equal(r.acoes.length, 3);
  valida(r);
});

test('secretaria citada sem assunto puxa os temas dela no "Você quis dizer"', () => {
  const r = perguntar('o que houve com a Infraestrutura?');
  assert.equal(r.cenario, 'fallback');
  assert.ok(r.acoes.some((a) => a.payload.texto === 'Quais obras estão atrasadas?'));
  // Rascunho e lote viraram a fase 4 (tests/maia-lote-rascunho.test.js).
});

test('bairro em qualquer tema: os números do bairro vêm primeiro e o mapa destaca o bairro', () => {
  const r = perguntar('como está a saúde no Centro?');
  assert.equal(r.cenario, 'saude');
  assert.match(r.texto, /^No bairro Centro, \d+ casos? de Saúde em 30 dias/);
  assert.deepEqual([...r.mapa.bairros], ['centro']);
  valida(r);
  const dois = perguntar('segurança no Porto e na Lagoa');
  assert.match(dois.texto, /^No bairro Porto Dourado, .*; no bairro Lagoa Azul, /);
  // A coleta já responde o calendário do bairro: o motor não repete.
  assert.doesNotMatch(perguntar('quando passa o lixo no Porto Dourado?').texto, /^No bairro/);
});

test('panorama do bairro e comparação de bairros sem tema', () => {
  const r = perguntar('Como está o bairro Centro?');
  assert.equal(r.cenario, 'bairro');
  assert.match(r.texto, /^O bairro Centro tem /);
  valida(r);
  const c = perguntar('compare Centro e Porto Dourado');
  assert.equal(c.cenario, 'bairro');
  assert.equal(c.grafico.series.length, 2);
  valida(c);
  // Gestor da Saúde: só a pasta dele.
  const s = perguntar('Como está o bairro Centro?', { areasPerfil: ['saude'] });
  assert.ok(s.grafico.rotulos.every((r) => r === 'Saúde'));
  assert.doesNotMatch(s.texto, /satisfação/);
});

test('todo tema tem nome, assunto e um exemplo que cai nele mesmo', () => {
  for (const t of GC.temasIA) {
    assert.ok(t.nome && t.assunto && t.exemplo, `${t.id}: nome, assunto e exemplo`);
    assert.equal(perguntar(t.exemplo).cenario, t.id, `${t.id}: "${t.exemplo}"`);
  }
});
