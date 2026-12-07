const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Mural dos servidores (js/comunicados.js): público por pasta e unidade, GC.comunicadosPara, leitura e ciência,
// edição que pede ciência de novo, quem publica o quê e o tipo comunicado_ciencia na fila do servidor.
// Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 2).
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-equipes.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js',
  'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'usuarios.js', 'perfil.js', 'auditoria.js', 'checklists-campo.js', 'tarefas.js', 'crise.js', 'data-comunicados.js', 'comunicados.js', 'servidor-fila.js'];
const MIN = 60000;
const DIA = 1440 * MIN;
const AGORA = new Date(2026, 10, 5, 12).getTime();
const js = (v) => JSON.parse(JSON.stringify(v));

function preparar({ exemplos = false } = {}) {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  const relogio = { t: AGORA };
  GC.agora = () => relogio.t;
  GC.comunicados = GC.criarComunicados({ agora: () => relogio.t, semExemplos: !exemplos });
  return { GC, relogio, u: (id) => GC.buscarUsuario(id) };
}
const GESTOR = { id: 'prefeito', area: null };
const SEC_INFRA = { id: 'setor', area: 'infraestrutura' };
const autor = (u) => ({ id: u.id, nome: u.nome, area: u.area || null });
const base = (extra = {}) => Object.assign({ titulo: 'Recadastramento', texto: 'Atualize os dados até 30/11.', categoria: 'rh', publico: { tipo: 'todos' } }, extra);

test('público: todos, pastas e unidade; GC.comunicadosPara com fixados primeiro e sem vencidos nem retirados', () => {
  const { GC, relogio, u } = preparar();
  const C = GC.comunicados;
  const jorge = u('u-infraestrutura-s1'); // Manutenção Urbana
  const simone = u('u-infraestrutura-s2'); // Obras Viárias
  const saude = u('u-saude-s1');
  const todos = C.publicar(base(), autor(u('u-prefeita'))).comunicado;
  relogio.t += MIN;
  const pasta = C.publicar(base({ titulo: 'EPI', publico: { tipo: 'pastas', areas: ['infraestrutura', 'xyz'] } }), autor(u('u-infraestrutura'))).comunicado;
  assert.deepEqual(js(pasta.publico), { tipo: 'pastas', areas: ['infraestrutura'] }, 'pasta inválida sai');
  relogio.t += MIN;
  const unidade = C.publicar(base({ titulo: 'Manutenção', publico: { tipo: 'unidade', area: 'infraestrutura', unidade: 'Manutenção Urbana' }, fixado: true }), autor(u('u-infraestrutura'))).comunicado;
  relogio.t += MIN;
  const curto = C.publicar(base({ titulo: 'Vacina', validoAte: relogio.t + 2 * DIA }), autor(u('u-prefeita'))).comunicado;
  const ids = (x) => js(GC.comunicadosPara(C.lista(), x).map((c) => c.id));
  assert.deepEqual(ids(jorge), [unidade.id, curto.id, pasta.id, todos.id], 'fixado primeiro, depois os mais novos');
  assert.deepEqual(ids(simone), [curto.id, pasta.id, todos.id]);
  assert.deepEqual(ids(saude), [curto.id, todos.id]);
  relogio.t += 3 * DIA;
  assert.ok(!ids(saude).includes(curto.id), 'vencido sai do mural');
  C.retirar(todos.id, autor(u('u-prefeita')));
  assert.deepEqual(ids(saude), [], 'retirado sai do mural');
  assert.equal(GC.alcanceDoMural(pasta).total, 3);
  assert.equal(GC.alcanceDoMural(unidade).total, 2, 'Jorge e Wellington estão na Manutenção Urbana');
  assert.equal(GC.textoPublicoComunicado(unidade.publico), 'Manutenção Urbana (Infraestrutura)');
  // Validação.
  assert.equal(C.publicar(base({ titulo: ' ' })).motivo, 'titulo');
  assert.equal(C.publicar(base({ publico: { tipo: 'pastas', areas: [] } })).motivo, 'publico');
  assert.equal(C.publicar(base({ categoria: 'xyz' })).motivo, 'categoria');
  assert.equal(C.publicar(base({ validoAte: relogio.t - DIA })).motivo, 'validade');
});

test('leitura e ciência; editar o texto pede ciência de novo; a fila mostra o que pede ciência', () => {
  const { GC, relogio, u } = preparar();
  const C = GC.comunicados;
  const jorge = u('u-infraestrutura-s1');
  const c = C.publicar(base({ pedeCiencia: true }), autor(u('u-prefeita'))).comunicado;
  const fila = () => GC.filaDoServidor({ comunicados: C.lista(), usuario: jorge, agora: relogio.t }).itens.filter((x) => x.tipo === 'comunicado_ciencia');
  assert.equal(fila().length, 1);
  assert.equal(fila()[0].comunicado.id, c.id);
  relogio.t += MIN;
  assert.equal(C.marcarLido(c.id, jorge.id).ok, true);
  assert.equal(GC.comunicadoLido(C.buscar(c.id), jorge.id), true);
  assert.equal(fila().length, 1, 'ler não é dar ciência');
  relogio.t += MIN;
  assert.equal(C.darCiencia(c.id, jorge.id).ok, true);
  assert.equal(C.darCiencia(c.id, jorge.id).motivo, 'estado', 'uma vez');
  assert.equal(fila().length, 0);
  assert.equal(GC.alcanceDoMural(C.buscar(c.id)).ciencia, 1);
  // Mudar só a validade não pede ciência de novo; mudar o texto pede.
  relogio.t += MIN;
  assert.equal(C.editar(c.id, { validoAte: relogio.t + 5 * DIA }, autor(u('u-prefeita'))).ok, true);
  assert.equal(GC.comunicadoComCiencia(C.buscar(c.id), jorge.id), true);
  assert.equal(C.editar(c.id, {}, autor(u('u-prefeita'))).motivo, 'igual');
  relogio.t += MIN;
  assert.equal(C.editar(c.id, { texto: 'Atualize os dados até 05/12.' }, autor(u('u-prefeita'))).ok, true);
  assert.equal(GC.comunicadoLido(C.buscar(c.id), jorge.id), false, 'texto novo: volta a não lido');
  assert.equal(GC.comunicadoPedeCiencia(C.buscar(c.id), jorge.id), true);
  assert.equal(fila().length, 1);
  // A ciência marca a leitura também. Sem pedir ciência, darCiencia não vale.
  relogio.t += MIN;
  C.darCiencia(c.id, jorge.id);
  assert.equal(GC.comunicadoLido(C.buscar(c.id), jorge.id), true);
  const semCiencia = C.publicar(base(), autor(u('u-prefeita'))).comunicado;
  assert.equal(C.darCiencia(semCiencia.id, jorge.id).motivo, 'estado');
  assert.ok(C.buscar(c.id).historico.some((h) => /ciência é pedida de novo/.test(h.texto)));
  assert.ok(GC.TIPOS_FILA_SERVIDOR.comunicado_ciencia);
  const ordem = Object.keys(GC.TIPOS_FILA_SERVIDOR);
  assert.equal(ordem.indexOf('comunicado_ciencia'), ordem.indexOf('chamado_gabinete') + 1);
});

test('quem publica: o gestor geral para todos; o secretário só para a pasta dele; o servidor nada', () => {
  const { GC, u } = preparar();
  const pode = (acao, publico, p, x) => GC.podeNoComunicado(acao, { publico }, p, x);
  const sec = u('u-infraestrutura');
  const prefeita = u('u-prefeita');
  assert.equal(pode('publicar', { tipo: 'todos' }, GESTOR, prefeita), true);
  assert.equal(pode('publicar', { tipo: 'pastas', areas: ['saude', 'educacao'] }, GESTOR, prefeita), true);
  assert.equal(pode('publicar', { tipo: 'todos' }, SEC_INFRA, sec), false, 'secretário não publica para todos');
  assert.equal(pode('publicar', { tipo: 'pastas', areas: ['infraestrutura'] }, SEC_INFRA, sec), true);
  assert.equal(pode('publicar', { tipo: 'pastas', areas: ['infraestrutura', 'saude'] }, SEC_INFRA, sec), false, 'fora da pasta');
  assert.equal(pode('publicar', { tipo: 'unidade', area: 'infraestrutura', unidade: 'Manutenção Urbana' }, SEC_INFRA, sec), true);
  assert.equal(pode('retirar', { tipo: 'pastas', areas: ['saude'] }, SEC_INFRA, sec), false);
  assert.equal(GC.podeNoComunicado('ver', null, SEC_INFRA, sec), true);
  const diretor = u('u-infraestrutura-d1');
  assert.equal(GC.podeNoComunicado('ver', null, SEC_INFRA, diretor), false, 'o diretor de unidade não publica');
  const sv = { id: 'servidor', area: 'infraestrutura' };
  assert.equal(GC.podeNoComunicado('ver', null, sv, u('u-infraestrutura-s1')), false);
  assert.equal(pode('publicar', { tipo: 'pastas', areas: ['infraestrutura'] }, sv, u('u-infraestrutura-s1')), false);
  assert.equal(GC.ACOES_AUDITORIA.comunicado_ciencia.grupo, 'pessoas');
});

test('exemplos: datas pelo relógio, autores da cidade e leituras de demonstração', () => {
  const { GC } = preparar({ exemplos: true });
  const lista = GC.comunicados.lista();
  assert.equal(lista.length, 4);
  const rec = lista.find((c) => c.id === 'cm-ex-1');
  assert.equal(rec.autor.nome, 'Helena Prado');
  assert.equal(rec.fixado, true);
  const al = GC.alcanceDoMural(rec);
  assert.equal(al.total, 21);
  assert.ok(al.leram > 0 && al.leram < al.total, `${al.leram} de ${al.total}`);
  assert.equal(al.ciencia, al.leram);
  const epi = lista.find((c) => c.id === 'cm-ex-2');
  assert.equal(epi.autor.nome, 'Carlos Andrade');
  assert.equal(GC.alcanceDoMural(epi).total, 6);
  // No "hoje" dos dados (05/11), os quatro estão no ar para quem é da Infraestrutura.
  assert.equal(GC.comunicadosPara(lista, GC.buscarUsuario('u-infraestrutura-s1')).length, 4);
});

test('nomes: o mural não sobrescreve o alcance do comunicado da crise (js/crise.js), em nenhuma ordem de carga', () => {
  const ordem = ARQUIVOS.filter((f) => f !== 'crise.js' && f !== 'servidor-fila.js');
  const GC = carregar({ cidade: 'media' }, ...ordem, 'crise.js');
  assert.equal(GC.alcanceComunicado.length, 2, 'o da crise: (gabinete, ids)');
  assert.equal(typeof GC.alcanceDoMural, 'function');
});
