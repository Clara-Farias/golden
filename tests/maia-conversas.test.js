const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Maia v2, fase 2 (docs/specs/2026-11-12-vila-dourada-maia-v2-design.md): memória da conversa e várias conversas.
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'contrato.js', 'ia-roteiro.js', 'conversas.js'];
const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
const ocorrencias = GC.criarStore(GC.data).ocorrencias();

// Conversa simulada: cada resposta saneada devolve a memória do turno, que entra no contexto da próxima.
function conversar(perguntas, extra = {}) {
  const memoria = [];
  return perguntas.map((p) => {
    const r = GC.sanearResposta(GC.ia.perguntar(p, Object.assign({ ocorrencias, memoria: memoria.slice() }, extra)));
    if (r.memoria) memoria.push(Object.assign({ pergunta: p }, r.memoria));
    return r;
  });
}

test('memória: a resposta devolve o que entendeu e o contrato aceita', () => {
  const [r] = conversar(['como está a saúde no Centro?']);
  assert.deepEqual(JSON.parse(JSON.stringify(r.memoria)), { tema: 'saude', bairros: ['centro'], periodo: null });
  assert.deepEqual([...GC.validarResposta(r)], []);
  assert.ok(GC.validarResposta({ texto: 'x', memoria: { tema: 'x', bairros: ['nao_existe'] } }).length, 'bairro inventado não passa');
  assert.equal(GC.sanearResposta({ texto: 'x', memoria: { bairros: 'centro' } }).memoria, undefined);
});

test('continuação: "e no Porto?", "e a segurança?" e "e no mês passado?" seguem a pergunta anterior', () => {
  const [, porto, seg, mes] = conversar(['como está a saúde no Centro?', 'e no Porto?', 'e a segurança?', 'e no mês passado?']);
  assert.equal(porto.cenario, 'saude');
  assert.match(porto.texto, /^No bairro Porto Dourado, /);
  assert.equal(seg.cenario, 'seguranca');
  assert.match(seg.texto, /^No bairro Porto Dourado, \d+ casos? de Segurança/);
  assert.equal(mes.cenario, 'seguranca');
  // Fase 3: a segurança tem o mês anterior; o período que falta (semana passada) continua sendo dito.
  assert.match(mes.texto, /^No bairro Porto Dourado, foram \d+ casos? de Segurança no mês anterior e \d+ nos últimos 30 dias/);
  assert.equal(mes.memoria.periodo.id, 'mes_passado');
  const [, semana] = conversar(['como está a saúde no Centro?', 'e na semana passada?']);
  assert.match(semana.texto, /^Ainda não tenho os números da semana passada separados neste assunto/, 'diz que o período falta, não inventa');
});

test('continuação: "compare com a Lagoa" junta o bairro novo aos anteriores', () => {
  const [, c] = conversar(['segurança no Centro', 'compare com a Lagoa']);
  assert.equal(c.cenario, 'seguranca');
  assert.deepEqual([...c.memoria.bairros], ['centro', 'lagoa_azul']);
  assert.match(c.texto, /^No bairro Centro, .*; no bairro Lagoa Azul, /);
});

test('pergunta nova com assunto próprio não herda o bairro; "bairro" pede o panorama', () => {
  const [, obras, bairro] = conversar(['segurança no Centro', 'quais obras estão atrasadas?', 'como está o bairro Vila Nova?']);
  assert.equal(obras.cenario, 'obras');
  assert.deepEqual([...obras.memoria.bairros], []);
  assert.equal(bairro.cenario, 'bairro');
  // Sem memória, "e no mês passado?" sozinho não tem assunto.
  const sozinho = conversar(['e no mês passado?'])[0];
  assert.equal(sozinho.cenario, 'fallback');
  assert.match(sozinho.texto, /^Esta conversa ainda não tem um assunto/);
});

test('turno sem assunto (pergunta de volta, fallback) não apaga o assunto anterior', () => {
  const [, , porto] = conversar(['como está a saúde no Centro?', 'qual a capital da França?', 'e no Porto?']);
  assert.equal(porto.cenario, 'saude');
});

// ---- js/conversas.js ----
function memoriaFalsa(inicial = null) {
  let salvo = inicial;
  return { ler: () => (salvo ? JSON.parse(JSON.stringify(salvo)) : null), gravar: (o) => { salvo = JSON.parse(JSON.stringify(o)); }, ver: () => salvo };
}

test('conversas: registrar dá título pela primeira pergunta e guarda a memória (até 6 turnos)', () => {
  let t = Date.UTC(2026, 10, 12, 15);
  const arm = memoriaFalsa();
  const c = GC.criarConversas(arm, { agora: () => t++ });
  c.registrar({ autor: 'ia', resposta: { texto: 'Boa tarde.' } });
  c.registrar({ autor: 'prefeito', texto: 'como está a saúde no Centro?' });
  for (let i = 0; i < 8; i++) c.lembrar({ tema: 'saude', bairros: [], periodo: null, n: i });
  assert.equal(c.lista()[0].titulo, 'como está a saúde no Centro?');
  assert.equal(c.memoria().length, 6);
  assert.equal(c.memoria()[5].n, 7);
  // Reabrir o painel lê do armazenamento.
  const reaberta = GC.criarConversas(arm, { agora: () => t });
  assert.equal(reaberta.atual().mensagens.length, 2);
});

test('conversas: nova, abrir e apagar; conversa vazia não se acumula', () => {
  let t = 1000;
  const c = GC.criarConversas(memoriaFalsa(), { agora: () => (t += 1000) });
  c.registrar({ autor: 'prefeito', texto: 'primeira' });
  const primeira = c.atual().id;
  const nova = c.nova();
  assert.notEqual(nova.id, primeira);
  assert.equal(c.nova().id, nova.id, 'nova de novo reaproveita a vazia');
  assert.equal(c.memoria().length, 0, 'conversa nova começa sem memória');
  c.abrir(primeira);
  assert.equal(c.lista().length, 1, 'sair da conversa vazia apaga essa conversa');
  c.nova();
  c.registrar({ autor: 'prefeito', texto: 'segunda' });
  assert.deepEqual([...c.lista().map((x) => x.titulo)], ['segunda', 'primeira']);
  c.apagar(c.atual().id);
  assert.equal(c.atual().id, primeira, 'apagar a atual abre a mais recente');
  c.apagar(primeira);
  assert.equal(c.atual().mensagens.length, 0, 'sem nenhuma, começa uma nova');
});

test('conversas: retomar continua a de hoje e começa outra no dia seguinte', () => {
  let t = new Date(2026, 10, 12, 9).getTime();
  const arm = memoriaFalsa();
  const c = GC.criarConversas(arm, { agora: () => t });
  c.registrar({ autor: 'prefeito', texto: 'bom dia' });
  t = new Date(2026, 10, 12, 17).getTime();
  assert.equal(GC.criarConversas(arm, { agora: () => t }).retomar(), true);
  t = new Date(2026, 10, 13, 8).getTime();
  const amanha = GC.criarConversas(arm, { agora: () => t });
  assert.equal(amanha.retomar(), false);
  assert.equal(amanha.atual().mensagens.length, 0);
  assert.equal(amanha.lista().length, 2, 'a de ontem continua na lista');
});

test('conversas: no máximo 20 guardadas, some a mais antiga; armazenamento quebrado não derruba', () => {
  let t = 0;
  const c = GC.criarConversas(memoriaFalsa(), { agora: () => (t += 1000) });
  for (let i = 0; i < 25; i++) { c.nova(); c.registrar({ autor: 'prefeito', texto: `p${i}` }); }
  const titulos = c.lista().map((x) => x.titulo);
  assert.equal(titulos.length, 20);
  assert.equal(titulos[0], 'p24');
  assert.ok(!titulos.includes('p0'));
  const quebrado = GC.criarConversas({ ler: () => { throw new Error('x'); }, gravar: () => { throw new Error('x'); } });
  quebrado.registrar({ autor: 'prefeito', texto: 'oi' });
  assert.equal(quebrado.lista().length, 1);
});
