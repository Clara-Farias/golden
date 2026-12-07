const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'indicadores.js', 'tela-alertas.js', 'desde-visita.js');
const AGORA = Date.UTC(2026, 10, 5, 15);
const MIN = 60000;
const oc = (id, extra) => Object.assign({ id, titulo: `Ocorrência ${id}`, area: 'defesa_civil', bairroId: 'centro', severidade: 'media', status: 'encaminhada', linhaTempo: [] }, extra);

test('novas, resolvidas e as que andaram, contadas a partir da visita', () => {
  const desde = AGORA - 120 * MIN;
  const lista = [
    oc('a', { criadaEm: AGORA - 30 * MIN, severidade: 'alta' }),
    oc('b', { criadaEm: AGORA - 10 * MIN, severidade: 'critica', bairroId: 'lagoa_azul' }),
    oc('c', { criadaEm: AGORA - 300 * MIN, status: 'resolvida', resolvidaEm: AGORA - 20 * MIN }),
    oc('d', { criadaEm: AGORA - 300 * MIN, linhaTempo: [{ t: AGORA - 300 * MIN, texto: 'Encaminhada' }, { t: AGORA - 5 * MIN, texto: '🚐 Equipe despachada' }] }),
    oc('e', { criadaEm: AGORA - 300 * MIN, linhaTempo: [{ t: AGORA - 300 * MIN, texto: 'Encaminhada' }] }),
  ];
  const r = GC.desdeAUltimaVisita({ ocorrencias: lista, desde, agora: AGORA });
  assert.equal(r.primeira, false);
  assert.deepEqual([...r.novas.map((o) => o.id)], ['b', 'a']); // a crítica primeiro
  assert.deepEqual(r.resolvidas.map((o) => o.id), ['c']);
  assert.deepEqual(r.andaram.map((o) => o.id), ['d']);
  assert.equal(r.andaram[0].texto, 'Equipe despachada'); // sem o emoji
  assert.equal(r.contagem.criticas, 1);
  assert.equal(r.total, 4);
  assert.deepEqual([...r.bairros].sort(), ['centro', 'lagoa_azul']);
  assert.match(r.quando, /^há 2 h \(/);
});

test('primeira visita: olha as últimas horas e diz isso', () => {
  const lista = [oc('x', { criadaEm: AGORA - 60 * MIN }), oc('y', { criadaEm: AGORA - (GC.JANELA_PRIMEIRA_VISITA_MIN + 10) * MIN })];
  const r = GC.desdeAUltimaVisita({ ocorrencias: lista, desde: null, agora: AGORA });
  assert.equal(r.primeira, true);
  assert.deepEqual(r.novas.map((o) => o.id), ['x']);
  assert.match(r.quando, /últimas 8 horas/);
});

test('resolvidas do histórico da demo entram sem clique; nada novo dá total zero', () => {
  const r = GC.desdeAUltimaVisita({ resolvidasRecentes: GC.data.resolvidasRecentes, desde: AGORA - 30 * MIN, agora: AGORA });
  assert.equal(r.resolvidas.length, 1); // a de 20 min atrás
  assert.equal(r.resolvidas[0].id, null);
  const vazio = GC.desdeAUltimaVisita({ ocorrencias: [oc('z', { criadaEm: AGORA - 300 * MIN })], desde: AGORA - 5 * MIN, agora: AGORA });
  assert.equal(vazio.total, 0);
});

test('indicadores: só a troca entre situações com dado, pioras primeiro', () => {
  const indicadores = [
    { id: 'i1', nome: 'Um', situacao: 'critico' },
    { id: 'i2', nome: 'Dois', situacao: 'ok' },
    { id: 'i3', nome: 'Três', situacao: 'sem_dado' },
    { id: 'i4', nome: 'Quatro', situacao: 'ok' },
  ];
  const foto = { i1: 'ok', i2: 'atencao', i3: 'ok', i4: 'ok' };
  const r = GC.desdeAUltimaVisita({ indicadores, fotoIndicadores: foto, desde: AGORA - 60 * MIN, agora: AGORA });
  assert.deepEqual(r.indicadores.map((i) => [i.id, i.melhorou]), [['i1', false], ['i2', true]]);
  assert.equal(r.contagem.pioraram, 1);
});

test('registro da visita: grava e lê de volta; armazenamento quebrado não derruba', () => {
  const mem = {};
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
  const reg = GC.registroVisitaMapa({ cidade: 'media', usuario: 'u1', armazenamento: ls });
  assert.equal(reg.ler(), null);
  reg.gravar(AGORA, { i1: 'ok' });
  assert.equal(JSON.stringify(reg.ler()), JSON.stringify({ t: AGORA, ind: { i1: 'ok' } }));
  assert.equal(reg.chave, 'gc.visitaMapa.media.u1');
  const quebrado = GC.registroVisitaMapa({ armazenamento: { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } } });
  assert.equal(quebrado.ler(), null);
  quebrado.gravar(AGORA);
});
