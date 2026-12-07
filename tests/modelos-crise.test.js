const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'data-risco.js', 'crise.js');
let relogio = 1_000_000;
GC.agora = () => relogio;
const oc = (id) => Object.assign({ linhaTempo: [] }, GC.data.ocorrencias.find((o) => o.id === id));
const novoRegistro = () => { GC.modelosCrise = GC.criarModelosCrise(); return GC.modelosCrise; };

test('cada tipo das ocorrências iniciais cai num modelo; tipo sem modelo usa "Outras crises"', () => {
  const m = novoRegistro();
  assert.equal(m.doTipo('alagamento').id, 'chuva');
  assert.equal(m.doTipo('deslizamento').id, 'deslizamento');
  assert.equal(m.doTipo('queda de energia').id, 'energia');
  assert.equal(m.doTipo('tipo que não existe').id, 'geral');
  const ids = new Set(m.lista().map((x) => x.id));
  assert.equal(ids.size, m.lista().length);
  m.lista().forEach((x) => x.tarefas.forEach((t) => assert.ok(GC.data.areas.some((a) => a.id === t.area), `${x.id}: ${t.area}`)));
});

test('o modelo de fábrica dá o mesmo gabinete de antes (secretarias de apoio, uma tarefa cada)', () => {
  novoRegistro();
  const g = GC.criarGabinetes().abrirDeOcorrencia(oc('oc-01'));
  assert.equal(g.modeloId, 'chuva');
  assert.equal(g.grupo, 'chuva');
  assert.deepEqual([...g.areas.slice(0, 2)], ['defesa_civil', 'mobilidade']);
  assert.equal(g.tarefas.length, g.areas.length);
  assert.ok(g.perguntas.length > 0 && g.perguntas.every((q) => !q.resposta));
  assert.match(g.tarefas.find((t) => t.area === 'defesa_civil').texto, /Vistoriar/);
});

test('editar o modelo muda o próximo gabinete, não o que já está aberto', () => {
  const m = novoRegistro();
  const gab = GC.criarGabinetes();
  const antes = gab.abrirDeOcorrencia(oc('oc-01'));
  const base = m.buscar('chuva');
  const r = m.salvar('chuva', Object.assign({}, base, {
    tarefas: [...base.tarefas, { area: 'educacao', texto: 'Abrir a escola de {b} como abrigo', prazoMin: 60, sempre: true }],
    perguntas: ['Quantas pessoas estão no abrigo?'],
  }));
  assert.ok(r.ok, r.motivo);
  assert.ok(m.buscar('chuva').alterado);
  assert.ok(!antes.areas.includes('educacao') || antes.tarefas.every((t) => !/Abrir a escola/.test(t.texto)));
  const depois = gab.abrirDeOcorrencia(oc('oc-02'));
  const t = depois.tarefas.find((x) => /Abrir a escola/.test(x.texto));
  assert.ok(t && /Abrir a escola de Centro/.test(t.texto), 'o {b} vira o bairro');
  assert.deepEqual([...depois.perguntas].map((q) => q.texto), ['Quantas pessoas estão no abrigo?']);
  assert.ok(m.restaurar('chuva').ok);
  assert.equal(m.buscar('chuva').alterado, false);
});

test('tarefa "só se a pasta estiver na ocorrência" não chama a secretaria sozinha', () => {
  novoRegistro();
  const areas = GC.areasDoGabinete('alagamento', ['defesa_civil']);
  assert.ok(!areas.includes('educacao'));
  assert.ok(GC.areasDoGabinete('alagamento', ['defesa_civil', 'educacao']).includes('educacao'));
});

test('validação: nome, secretaria, prazo e nome repetido', () => {
  const m = novoRegistro();
  const base = m.buscar('energia');
  assert.equal(m.salvar('energia', Object.assign({}, base, { nome: '  ' })).motivo, 'nome');
  assert.equal(m.salvar('energia', Object.assign({}, base, { nome: 'Chuva e alagamento' })).motivo, 'nome_repetido');
  assert.equal(m.salvar('energia', Object.assign({}, base, { tarefas: [{ area: 'nada', texto: 'x', prazoMin: 30 }] })).motivo, 'area');
  assert.equal(m.salvar('energia', Object.assign({}, base, { tarefas: [{ area: 'saude', texto: 'x', prazoMin: 0 }] })).motivo, 'prazo');
});

test('criar a partir de outro herda o grupo; um tipo pertence a um modelo só', () => {
  const m = novoRegistro();
  const r = m.criar('chuva', { nome: 'Enchente do rio', tipos: ['alagamento'] });
  assert.ok(r.ok, r.motivo);
  assert.equal(r.modelo.grupo, 'chuva');
  assert.equal(m.doTipo('alagamento').id, r.modelo.id);
  assert.ok(!m.buscar('chuva').tipos.includes('alagamento'), 'saiu do modelo de antes');
  assert.ok(m.excluir(r.modelo.id).ok);
  assert.equal(m.buscar(r.modelo.id), null);
});

test('o modelo padrão não sai; o de fábrica removido volta pelo restaurar', () => {
  const m = novoRegistro();
  assert.equal(m.excluir('geral').motivo, 'padrao');
  assert.ok(m.excluir('saude').ok);
  assert.equal(m.doTipo('lotação').id, 'geral');
  assert.equal(m.removidos().length, 1);
  assert.ok(m.restaurar('saude').ok);
  assert.equal(m.doTipo('lotação').id, 'saude');
});

test('o registro guarda e relê do armazenamento', () => {
  let salvo = null;
  const arm = { ler: () => salvo, gravar: (o) => { salvo = JSON.parse(JSON.stringify(o)); } };
  const a = GC.criarModelosCrise({ armazenamento: arm });
  a.salvar('saude', Object.assign({}, a.buscar('saude'), { perguntas: ['Há fila na UPA?'] }));
  const b = GC.criarModelosCrise({ armazenamento: arm });
  assert.deepEqual([...b.buscar('saude').perguntas], ['Há fila na UPA?']);
});

test('plano revisado antes de convocar: tarefas e questões mudadas valem só para aquela sala', () => {
  novoRegistro();
  const gab = GC.criarGabinetes();
  const o = oc('oc-06');
  const plano = GC.planoGabinete({ tipo: o.tipo, areasBase: o.areasEnvolvidas || [o.area], bairroId: o.bairroId, local: GC.localDaOcorrencia(o) });
  assert.equal(plano.modeloId, 'energia');
  plano.tarefas = plano.tarefas.slice(0, 2).concat({ area: 'educacao', texto: 'Suspender as aulas noturnas', prazoMin: 60 }, { area: 'saude', texto: '', prazoMin: 30 });
  plano.perguntas = ['Quando a luz volta?', 'Quando a luz volta?', ''];
  gab.preparar(`oc:${o.id}`, plano);
  const g = gab.abrirDeOcorrencia(o);
  assert.equal(g.tarefas.length, 3, 'tarefa sem texto sai');
  assert.ok(g.areas.includes('educacao'));
  assert.deepEqual([...g.perguntas].map((q) => q.texto), ['Quando a luz volta?']);
  assert.match(g.registro[1].texto, /ajustado antes de abrir/);
  const outro = gab.abrirDeOcorrencia(oc('oc-07'));
  assert.ok(!outro.registro[1] || !/ajustado/.test(outro.registro[1].texto), 'o preparado é só da ocorrência dele');
});

test('questões da sala: responder, pôr outra e tirar, tudo no registro', () => {
  novoRegistro();
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(oc('oc-01'));
  const q = g.perguntas[0];
  assert.equal(gab.responderPergunta(g.id, q.id, '  '), false);
  assert.ok(gab.responderPergunta(g.id, q.id, 'Nenhum ferido até agora', 'Defesa Civil'));
  assert.equal(gab.resumo(g.id).respondidas, 1);
  const nova = gab.adicionarPergunta(g.id, 'A ponte do rio aguenta?');
  assert.ok(nova && nova.avulsa);
  assert.equal(gab.adicionarPergunta(g.id, 'a ponte do rio aguenta?'), null, 'sem repetir');
  assert.ok(gab.removerPergunta(g.id, nova.id));
  assert.equal(g.perguntas.length, GC.modelosCrise.buscar('chuva').perguntas.length);
  assert.ok(g.registro.some((r) => /Nenhum ferido/.test(r.texto)));
  gab.encerrar(g.id);
  assert.equal(gab.adicionarPergunta(g.id, 'Depois de fechar?'), null);
});

test('o comunicado usa a orientação do modelo copiada no gabinete', () => {
  const m = novoRegistro();
  m.salvar('energia', Object.assign({}, m.buscar('energia'), { orientacao: 'Fique longe dos fios caídos.', orientacaoCurta: 'Longe dos fios.' }));
  const gab = GC.criarGabinetes();
  const g = gab.abrirDeOcorrencia(oc('oc-06'));
  const r = gab.rascunho(g.id, 'alerta');
  assert.match(r.texto, /Fique longe dos fios caídos/);
  assert.match(r.sms, /Longe dos fios/);
});

test('rota dos modelos vai e volta (lista, editar e duplicar)', () => {
  const R = carregar('data.js', 'rotas.js');
  for (const h of ['#/crise/modelos', '#/crise/modelos/chuva', '#/crise/modelos/novo/energia']) assert.equal(R.hashDe(R.lerRota(h)), h);
  assert.equal(R.lerRota('#/crise/modelos/novo/energia').base, 'energia');
  assert.equal(R.lerRota('#/crise/g-1').modelos, undefined);
});
