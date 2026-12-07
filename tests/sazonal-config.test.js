const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Configuração do calendário sazonal: registro (js/sazonal-registro.js), rota, permissão, auditoria e a tela
// (js/tela-sazonal-config.js). O que o registro muda chega ao motor (GC.sazonal) na hora da chamada.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js'];
const novo = () => carregar({ cidade: 'media' }, ...DADOS);
const NOV = 10;
const j = (x) => JSON.parse(JSON.stringify(x)); // os objetos do vm são de outro realm

const base = (GC, extra = {}) => Object.assign({
  nome: 'Festa junina', area: 'seguranca', icone: 'confetti', camada: null, preparo: 1,
  porque: 'arraiais nas praças e trânsito no Centro', cidadao: 'Prefira o ônibus.',
  marco: { de: 'jun', ate: 'jun' }, acoes: [{ texto: 'Reforço da Guarda nos arraiais' }],
}, extra);

test('registro: começa igual ao de fábrica e o motor lê dele', () => {
  const GC = novo();
  assert.ok(GC.registroSazonal, 'o registro vem com data-secretarias.js');
  assert.equal(GC.registroSazonal.lista().length, GC.data.sazonal.temporadas.length);
  assert.ok(GC.registroSazonal.lista().every((t) => t.fabrica && !t.alterado));
  assert.deepEqual(GC.sazonal.temporadas().map((t) => t.id), GC.data.sazonal.temporadas.map((t) => t.id));
});

test('criar: a temporada nova entra no calendário, no mês dela e na preparação', () => {
  const GC = novo();
  const r = GC.registroSazonal.criar(null, base(GC));
  assert.ok(r.ok, r.motivo);
  const t = GC.sazonal.temporadas().find((x) => x.id === r.temporada.id);
  assert.deepEqual(j(t.meses), [5]);
  assert.deepEqual(j(t.preparo), [4], 'preparar em maio');
  assert.ok(GC.sazonal.agora(5).emCurso.some((x) => x.nome === 'Festa junina'));
  assert.ok(GC.sazonal.agora(4).emPreparo.some((x) => x.nome === 'Festa junina'));
  assert.ok(GC.sazonal.paraCidadao(5).some((x) => x.nome === 'Festa junina'), 'a dica chega ao portal');
});

test('salvar: mudar a temporada de fábrica troca série por data conhecida e volta ao padrão', () => {
  const GC = novo();
  const chuvas = GC.registroSazonal.buscar('chuvas');
  const r = GC.registroSazonal.salvar('chuvas', Object.assign({}, chuvas, { serie: null, ruim: null, marco: { de: 'dez', ate: 'fev' }, preparo: 2 }));
  assert.ok(r.ok, r.motivo);
  const t = GC.sazonal.temporadas().find((x) => x.id === 'chuvas');
  assert.equal(t.origem, 'marco');
  assert.deepEqual(j(t.meses), [11, 0, 1]);
  assert.equal(t.pico, null);
  assert.ok(GC.registroSazonal.buscar('chuvas').alterado);
  assert.ok(GC.registroSazonal.restaurar('chuvas').ok);
  assert.equal(GC.sazonal.temporadas().find((x) => x.id === 'chuvas').origem, 'serie');
});

test('salvar com série: meses e pico saem da série escolhida', () => {
  const GC = novo();
  const r = GC.registroSazonal.criar(null, base(GC, { nome: 'Leitos cheios', area: 'saude', marco: null, serie: 'leitos.serie', ruim: 'alto' }));
  assert.ok(r.ok, r.motivo);
  const t = GC.sazonal.temporadas().find((x) => x.id === r.temporada.id);
  const original = GC.sazonal.temporadas().find((x) => x.id === 'internacoes');
  assert.equal(t.origem, 'serie');
  assert.equal(t.pico, original.pico, 'mesma série, mesmo pico');
});

test('validar: os motivos de recusa', () => {
  const GC = novo();
  const R = GC.registroSazonal;
  assert.equal(R.criar(null, base(GC, { nome: ' ' })).motivo, 'nome');
  assert.equal(R.criar(null, base(GC, { nome: 'chuvas de verão' })).motivo, 'nome_repetido');
  assert.equal(R.criar(null, base(GC, { area: 'nada' })).motivo, 'area');
  assert.equal(R.criar(null, base(GC, { marco: { de: 'jun', ate: 'xyz' } })).motivo, 'meses');
  assert.equal(R.criar(null, base(GC, { marco: null, serie: 'nao.existe' })).motivo, 'serie');
  assert.equal(R.criar(null, base(GC, { preparo: 9 })).motivo, 'preparo');
  assert.equal(R.criar(null, base(GC, { porque: '' })).motivo, 'porque');
  assert.equal(R.criar(null, base(GC, { acoes: [{ texto: '' }] })).motivo, 'acoes');
  assert.equal(R.criar(null, base(GC, { acoes: Array.from({ length: 7 }, (_, i) => ({ texto: `Ação ${i}` })) })).motivo, 'acoes_demais');
  assert.equal(R.criar(null, base(GC, { acoes: [{ texto: 'X', meta: { area: 'saude', titulo: 'Meta que não existe' } }] })).motivo, 'meta');
});

test('meta do plano: a ação ligada a uma meta mostra o progresso dela', () => {
  const GC = novo();
  const grupo = GC.metasParaSazonal()[0];
  const r = GC.registroSazonal.criar(null, base(GC, { acoes: [{ texto: 'Acompanhar', meta: { area: grupo.area, titulo: grupo.metas[0] } }] }));
  assert.ok(r.ok, r.motivo);
  const t = GC.sazonal.temporadas().find((x) => x.id === r.temporada.id);
  assert.equal(t.acoes[0].meta.titulo, grupo.metas[0]);
  assert.equal(typeof t.acoes[0].meta.progressoPct, 'number');
});

test('excluir e restaurar: a de fábrica vai para "Removidas"; a última não sai', () => {
  const GC = novo();
  const R = GC.registroSazonal;
  assert.ok(R.excluir('gripe').ok);
  assert.ok(!GC.sazonal.temporadas().some((t) => t.id === 'gripe'));
  assert.deepEqual(j(R.removidas().map((t) => t.id)), ['gripe']);
  assert.ok(R.restaurar('gripe').ok);
  assert.ok(GC.sazonal.temporadas().some((t) => t.id === 'gripe'));
  R.lista().slice(1).forEach((t) => R.excluir(t.id));
  assert.equal(R.excluir(R.lista()[0].id).motivo, 'ultima');
});

test('duplicar: a cópia herda os campos da base com outro nome', () => {
  const GC = novo();
  const r = GC.registroSazonal.criar('dengue', { nome: 'Dengue (bairros altos)' });
  assert.ok(r.ok, r.motivo);
  assert.equal(r.temporada.base, 'dengue');
  assert.deepEqual(j(r.temporada.marco), { de: 'fev', ate: 'mai' });
  assert.equal(r.temporada.acoes.length, GC.registroSazonal.buscar('dengue').acoes.length);
});

test('armazenamento: o que foi salvo volta ao abrir; sem nada salvo, o de fábrica', () => {
  const GC = novo();
  let guardado = null;
  const arm = { ler: () => guardado, gravar: (o) => { guardado = JSON.parse(JSON.stringify(o)); } };
  const a = GC.criarRegistroSazonal({ fabrica: GC.data.sazonal.temporadas, armazenamento: arm });
  assert.ok(a.criar(null, base(GC)).ok);
  const b = GC.criarRegistroSazonal({ fabrica: GC.data.sazonal.temporadas, armazenamento: arm });
  assert.ok(b.lista().some((t) => t.nome === 'Festa junina'));
  guardado = null; // o "Desfazer" apagou a chave
  b.recarregar();
  assert.ok(!b.lista().some((t) => t.nome === 'Festa junina'));
});

test('prévia: a mesma conta do calendário, sem salvar', () => {
  const GC = novo();
  const p = GC.sazonal.previa({ id: 'x', nome: 'X', marco: { de: 'nov', ate: 'jan' }, preparo: 2 });
  assert.deepEqual(j(p.meses), [10, 11, 0]);
  assert.deepEqual(j(p.preparo), [8, 9]);
  assert.equal(p.situacao, 'temporada', 'novembro já está nela');
  assert.equal(GC.sazonal.previa({ id: 'x', nome: 'X', marco: { de: 'nov' }, preparo: 1 }), null, 'sem o mês final não há prévia');
  assert.equal(GC.sazonal.agora().todas.length, GC.data.sazonal.temporadas.length, 'a prévia não entra no calendário');
});

test('rota: #/sazonal/config, editar, nova e duplicar', () => {
  const R = carregar({}, 'rotas.js');
  assert.deepEqual({ ...R.lerRota('#/sazonal/config') }, { tela: 'sazonal', mes: null, config: true, temporada: null, base: null });
  assert.equal(R.lerRota('#/sazonal/config/chuvas').temporada, 'chuvas');
  assert.deepEqual({ ...R.lerRota('#/sazonal/config/nova/dengue') }, { tela: 'sazonal', mes: null, config: true, temporada: 'nova', base: 'dengue' });
  assert.equal(R.hashDe({ tela: 'sazonal', config: true }), '#/sazonal/config');
  assert.equal(R.hashDe({ tela: 'sazonal', config: true, temporada: 'chuvas' }), '#/sazonal/config/chuvas');
  assert.equal(R.hashDe({ tela: 'sazonal', config: true, temporada: 'nova', base: 'dengue' }), '#/sazonal/config/nova/dengue');
  assert.equal(R.hashDe({ tela: 'sazonal', mes: 'mar' }), '#/sazonal/mar', 'o calendário continua igual');
});

test('permissão e auditoria: só o gestor geral muda; cada ação tem registro', () => {
  const GC = carregar({}, 'auditoria.js', 'perfil.js');
  assert.ok(GC.PERMISSOES.some((p) => p.id === 'sazonal.editar'));
  assert.equal(GC.pode('sazonal.editar', null, { perfil: { id: 'prefeito' } }), true);
  assert.equal(GC.pode('sazonal.editar', null, { perfil: { id: 'setor', area: 'saude' } }), false);
  ['sazonal_salvar', 'sazonal_criar', 'sazonal_excluir', 'sazonal_restaurar'].forEach((a) => assert.ok(GC.ACOES_AUDITORIA[a], a));
  assert.ok(GC.MATRIZ_PERMISSOES.some((l) => /Calendário sazonal/.test(l[0]) && l[1] && l[2] === 'Só ver'));
});

test('tela: a lista agrupa por secretaria e o editor abre com a prévia', () => {
  const GC = carregar({ cidade: 'media' }, 'icones.js', 'contrato.js', ...DADOS, 'tela-sazonal-config.js');
  const el = { innerHTML: '', addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
  const tela = GC.criarTelaSazonalConfig(el, { ir() {} });
  tela.mostrar({ tela: 'sazonal', config: true });
  assert.match(el.innerHTML, /Configurar o calendário/);
  assert.match(el.innerHTML, /data-ir="chuvas"/);
  assert.match(el.innerHTML, /Defesa Civil/);
  assert.match(el.innerHTML, /calculada da série/);
  assert.match(el.innerHTML, /data conhecida/);
});

test('calendário: mês de hoje é novembro e a temporada criada aparece na grade', () => {
  const GC = carregar({ cidade: 'media' }, 'icones.js', 'contrato.js', ...DADOS, 'visualizacoes.js', 'tela-sazonal.js');
  assert.equal(GC.sazonal.mesCenario(), NOV);
  assert.ok(GC.registroSazonal.criar(null, base(GC, { nome: 'Black Friday', marco: { de: 'nov', ate: 'nov' } })).ok);
  const el = { innerHTML: '', addEventListener() {} };
  GC.criarTelaSazonal(el).mostrar({ tela: 'sazonal', mes: null }, { areas: null });
  assert.match(el.innerHTML, /Black Friday/);
});
