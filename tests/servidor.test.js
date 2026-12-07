const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Portal do servidor (servidor.html, fase 1): o perfil 'servidor' com a visão 'pessoal', os servidores da
// demonstração, os gestos novos das demandas (atualizar, dúvida, resposta, pedir notícia), a fila do servidor e a
// dúvida na caixa do secretário. Spec: docs/specs/2026-11-17-vila-dourada-portal-do-servidor-design.md.
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-equipes.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js',
  'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'caixa-entrada.js', 'tarefas.js', 'crise.js', 'servidor-fila.js'];
const MIN = 60000;
const DIA = 1440 * MIN;
const AGORA = new Date(2026, 10, 12, 12).getTime();
const js = (v) => JSON.parse(JSON.stringify(v));

function preparar() {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  const relogio = { t: AGORA };
  GC.agora = () => relogio.t;
  GC.tarefas = GC.criarTarefas({ agora: () => relogio.t });
  const u = (id) => GC.buscarUsuario(id);
  return { GC, relogio, u };
}
const SERVIDOR = 'u-saude-s1';
const OUTRO = 'u-saude-s2';
const SEC = 'u-saude';
const PREFEITO = { id: 'prefeito', area: null };
const SETOR = { id: 'setor', area: 'saude' };
const SV = { id: 'servidor', area: 'saude' };
const quem = (x) => ({ id: x.id, nome: x.nome, area: x.area });

test('perfil servidor: visão pessoal, papel, página e nível', () => {
  const { GC, u } = preparar();
  assert.deepEqual(js(GC.resolverPerfil('servidor', 'saude')), SV);
  assert.equal(GC.resolverPerfil('servidor', 'xyz').id, 'servidor');
  assert.ok(GC.resolverPerfil('servidor', 'xyz').area, 'servidor sem pasta válida cai numa pasta');
  assert.equal(GC.visaoDe(SV), 'pessoal');
  assert.equal(GC.papelDe(SV).id, 'servidor');
  assert.equal(GC.papelDe({ id: 'servidor', area: null }), null);
  assert.deepEqual(js(GC.areasDoRecorte(SV)), ['saude']);
  assert.equal(GC.paginaDoPerfil('servidor'), 'servidor.html');
  assert.equal(GC.urlDoPerfil('servidor', 'saude', 'http://x/index.html?cidade=grande'), 'http://x/servidor.html?cidade=grande&perfil=servidor&area=saude');
  assert.equal(GC.nivelDe(u(SERVIDOR)), 'servidor');
  assert.equal(GC.nivelDe(u(SEC)), 'secretario');
  assert.equal(GC.perfilRotulo(SV), 'Servidor · Secretaria de Saúde');
  // Nada de gestão: o servidor não tem nenhuma permissão com alcance de pasta ou da cidade, fora a aparência pessoal.
  const p = GC.papelPorId('servidor').permissoes;
  Object.entries(p).forEach(([chave, alcance]) => assert.ok(alcance === 'delegadas' || chave === 'aparencia.pessoal' || chave === 'maia.voz', chave));
  assert.equal(GC.pode('tarefa.passar', { area: 'saude' }, { perfil: SV, usuario: u(SERVIDOR) }), false);
  assert.equal(GC.pode('ocorrencia.priorizar', { area: 'saude' }, { perfil: SV, usuario: u(SERVIDOR) }), false);
});

test('servidores da demonstração: três por pasta, com unidade e o primeiro como usuário do perfil', () => {
  const { GC } = preparar();
  GC.data.areas.forEach((a) => {
    const us = GC.data.usuarios.filter((x) => x.perfil === 'servidor' && x.area === a.id);
    assert.equal(us.length, 3, a.id);
    us.forEach((x) => { assert.ok(x.email && x.iniciais && x.cargo && x.unidade, x.id); assert.equal(x.nivel, 'servidor'); });
    us.filter((x) => x.equipeId).forEach((x) => assert.ok(GC.data.equipes.some((e) => e.id === x.equipeId), x.id));
  });
  assert.equal(GC.usuarioDoPerfil(SV).id, SERVIDOR);
  assert.equal(GC.papelDoUsuario(GC.buscarUsuario(SERVIDOR)).id, 'servidor');
  // Recebem demanda, mas não ações do plano de metas.
  assert.ok(GC.responsaveisDemanda('saude').some((x) => x.id === SERVIDOR));
  assert.ok(!GC.responsaveisPlano('saude').some((x) => x.id === SERVIDOR));
  assert.deepEqual(js(GC.camposDoPapel('servidor', 'saude')), { perfil: 'servidor', area: 'saude', nivel: 'servidor', papel: null });
});

test('quem pode o quê na demanda do servidor', () => {
  const { GC, u } = preparar();
  const sec = u(SEC);
  const t = GC.tarefas.passar({ texto: 'Visitar as gestantes da área 3', area: 'saude', responsavelId: SERVIDOR, prazoEm: AGORA + 3 * DIA, contexto: { tipo: 'avulsa' } }, quem(sec)).tarefa;
  const pode = (acao, p, x) => GC.podeNaTarefa(acao, t, p, x);
  ['iniciar', 'atualizar', 'duvidar', 'concluir', 'responder'].forEach((a) => {
    assert.ok(pode(a, SV, u(SERVIDOR)), `servidor: ${a}`);
    assert.ok(!pode(a, SV, u(OUTRO)), `outro servidor: ${a}`);
  });
  ['cobrar', 'pedir_atualizacao', 'esclarecer', 'remarcar', 'cancelar'].forEach((a) => assert.ok(!pode(a, SV, u(SERVIDOR)), `servidor não: ${a}`));
  ['cobrar', 'pedir_atualizacao', 'esclarecer'].forEach((a) => {
    assert.ok(pode(a, SETOR, sec), `secretário: ${a}`);
    assert.ok(pode(a, PREFEITO, u('u-prefeita')), `prefeito: ${a}`);
  });
  assert.ok(!pode('esclarecer', { id: 'setor', area: 'educacao' }, u('u-educacao')), 'outra pasta não responde');
  // O que cada um vê: o servidor, só as dele.
  const outra = GC.tarefas.passar({ texto: 'Conferir as vacinas', area: 'saude', responsavelId: OUTRO, prazoEm: AGORA + DIA, contexto: { tipo: 'avulsa' } }, quem(sec)).tarefa;
  assert.deepEqual(js(GC.tarefasVisiveis(GC.tarefas.lista(), SV, u(SERVIDOR)).map((x) => x.id)), [t.id]);
  assert.deepEqual(js(GC.tarefasVisiveis(GC.tarefas.lista(), SV, u(OUTRO)).map((x) => x.id)), [outra.id]);
  assert.equal(GC.tarefasVisiveis(GC.tarefas.lista(), SETOR, sec).length, 2);
});

test('gestos novos: atualizar, dúvida, resposta e pedir notícia', () => {
  const { GC, relogio, u } = preparar();
  const sec = quem(u(SEC));
  const sv = quem(u(SERVIDOR));
  const T = GC.tarefas;
  const t = T.passar({ texto: 'Mutirão de busca de focos', area: 'saude', responsavelId: SERVIDOR, prazoEm: AGORA + 3 * DIA, contexto: { tipo: 'avulsa' } }, sec).tarefa;
  assert.equal(T.atualizar(t.id, '  ', sv).motivo, 'atualizacao');
  assert.equal(T.pedirAtualizacao(t.id, sec).ok, true);
  assert.equal(T.pedirAtualizacao(t.id, sec).motivo, 'ja_pedida');
  relogio.t += 60 * MIN;
  const a = T.atualizar(t.id, 'Metade das casas visitada', sv);
  assert.ok(a.ok);
  assert.equal(a.tarefa.status, 'a_fazer', 'dar notícia não muda a situação');
  assert.equal(a.tarefa.atualizacaoPedidaEm, null);
  assert.equal(a.tarefa.ultimaAtualizacaoEm, relogio.t);
  assert.equal(a.tarefa.historico.at(-1).tipo, 'atualizacao');
  assert.equal(T.esclarecer(t.id, 'Pode', sec).motivo, 'estado', 'sem dúvida, nada a responder');
  assert.ok(T.duvidar(t.id, 'Posso usar o carro da UBS?', sv).ok);
  assert.equal(T.duvidar(t.id, 'E outra?', sv).motivo, 'duvida_aberta');
  assert.equal(T.buscar(t.id).duvida.quem, sv.nome);
  assert.equal(T.esclarecer(t.id, '', sec).motivo, 'esclarecimento');
  const e = T.esclarecer(t.id, 'Pode, até as 17 h', sec);
  assert.ok(e.ok);
  assert.equal(e.tarefa.duvida, null);
  assert.equal(e.tarefa.esclarecidaEm, relogio.t);
  // Pedida e concluída: o pedido some.
  T.pedirAtualizacao(t.id, sec);
  assert.equal(T.concluir(t.id, '120 casas visitadas', sv).tarefa.atualizacaoPedidaEm, null);
  assert.equal(T.pedirAtualizacao(t.id, sec).motivo, 'estado');
  // Passar a quem não é da pasta continua recusado.
  assert.equal(T.passar({ texto: 'x', area: 'educacao', responsavelId: SERVIDOR, prazoEm: AGORA + DIA, contexto: { tipo: 'avulsa' } }, sec).motivo, 'responsavel');
});

test('fila do servidor: um item por demanda, do mais urgente ao menos', () => {
  const { GC, relogio, u } = preparar();
  const sec = quem(u(SEC));
  const sv = quem(u(SERVIDOR));
  const T = GC.tarefas;
  const passar = (texto, prazoMin, para = SERVIDOR) => T.passar({ texto, area: 'saude', responsavelId: para, prazoEm: AGORA + prazoMin * MIN, contexto: { tipo: 'avulsa' } }, sec).tarefa;
  const nova = passar('nova', 7 * 1440);
  const vence = passar('vence', 180);
  const cobrada = passar('cobrada', 5 * 1440);
  T.cobrar(cobrada.id, sec);
  const pedida = passar('pedida', 4 * 1440);
  T.iniciar(pedida.id, sv);
  T.pedirAtualizacao(pedida.id, sec);
  const atrasada = passar('atrasada', 60);
  T.iniciar(atrasada.id, sv);
  const respondida = passar('respondida', 6 * 1440);
  T.iniciar(respondida.id, sv);
  T.duvidar(respondida.id, 'Qual endereço?', sv);
  const esperando = passar('esperando', 6 * 1440);
  T.iniciar(esperando.id, sv);
  T.duvidar(esperando.id, 'Quem leva o material?', sv);
  const emDia = passar('em dia', 6 * 1440);
  T.iniciar(emDia.id, sv);
  passar('de outro servidor', 60, OUTRO);
  relogio.t += 90 * MIN; // a de 60 min atrasa
  T.esclarecer(respondida.id, 'Rua 7, 120', sec);
  const f = GC.filaDoServidor({ tarefas: T.lista(), usuario: u(SERVIDOR), agora: relogio.t });
  assert.deepEqual(js(f.itens.map((x) => [x.tipo, x.tarefa.texto])), [
    ['cobrada', 'cobrada'], ['noticia_pedida', 'pedida'], ['atrasada', 'atrasada'], ['duvida_respondida', 'respondida'], ['vence', 'vence'], ['nova', 'nova'],
  ]);
  assert.equal(f.abertas, 8);
  assert.equal(f.atrasadas, 1);
  assert.equal(f.esperandoResposta, 1);
  // Deu notícia depois da resposta: a resposta sai da fila.
  T.atualizar(respondida.id, 'Fui ao endereço', sv);
  assert.ok(!GC.filaDoServidor({ tarefas: T.lista(), usuario: u(SERVIDOR), agora: relogio.t }).itens.some((x) => x.tarefa.id === respondida.id));
  T.concluir(nova.id, 'feito', sv);
  assert.equal(GC.filaDoServidor({ tarefas: T.lista(), usuario: u(SERVIDOR), agora: relogio.t }).feitasSemana, 1);
  assert.deepEqual(js(GC.filaDoServidor({ tarefas: T.lista(), usuario: null }).itens), []);
  assert.ok(vence && emDia && esperando);
});

test('caixa do secretário: a dúvida do servidor aparece; a demanda dele, não', () => {
  const { GC, u } = preparar();
  const sec = u(SEC);
  const T = GC.tarefas;
  const t = T.passar({ texto: 'Conferir o estoque de vacinas', area: 'saude', responsavelId: SERVIDOR, prazoEm: AGORA + 2 * 60 * MIN, contexto: { tipo: 'avulsa' } }, quem(sec)).tarefa;
  const caixa = () => GC.caixaDeEntrada({ tarefas: T.lista(), usuario: sec, area: 'saude', agora: AGORA }).itens;
  assert.ok(!caixa().some((x) => x.tarefaId === t.id), 'a demanda do servidor é dele (vence em 2 h, mas não entra)');
  T.duvidar(t.id, 'Conto as da geladeira 2?', quem(u(SERVIDOR)));
  const item = caixa().find((x) => x.tarefaId === t.id);
  assert.equal(item.tipo, 'tarefa_duvida');
  assert.match(item.texto, /geladeira 2/);
  assert.ok(GC.TIPOS_CAIXA.tarefa_duvida);
  T.esclarecer(t.id, 'Sim', quem(sec));
  assert.ok(!caixa().some((x) => x.tarefaId === t.id));
});

test('auditoria e página: as entradas existem e o portal carrega os arquivos certos', () => {
  const { GC } = preparar();
  ['tarefa_atualizar', 'tarefa_duvida', 'tarefa_esclarecer', 'tarefa_pedir_atualizacao'].forEach((a) => assert.ok(GC.ACOES_AUDITORIA[a], a));
  const raiz = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(raiz, 'servidor.html'), 'utf8');
  assert.match(html, /<body data-pagina="servidor">/);
  const scripts = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => m[1]);
  scripts.forEach((s) => assert.ok(fs.existsSync(path.join(raiz, s)), s));
  ['js/tarefas.js', 'js/perfil.js', 'js/servidor-fila.js', 'js/servidor/app.js'].forEach((s) => assert.ok(scripts.includes(s), s));
  assert.ok(scripts.indexOf('js/sessao.js') < scripts.indexOf('js/perfil.js'));
  assert.ok(scripts.indexOf('js/tarefas.js') < scripts.indexOf('js/servidor/app.js'));
  // O portal do servidor não carrega nada de gestão.
  ['js/map.js', 'js/app.js', 'js/widgets.js', 'js/ia-roteiro.js', 'js/store.js'].forEach((s) => assert.ok(!scripts.includes(s), s));
});

// ---------- Fase 2: a sala de crise ----------
function comSala() {
  const ctx = preparar();
  const { GC } = ctx;
  const reg = GC.criarGabinetes();
  const o = { id: 'oc-x', titulo: 'Queda de energia no Centro', tipo: 'queda de energia', bairroId: GC.data.bairros[0].id, area: 'infraestrutura', areasEnvolvidas: ['infraestrutura', 'saude'], afetados: 300 };
  const sala = reg.abrirDeOcorrencia(o);
  return Object.assign(ctx, { reg, sala });
}

test('sala: o secretário chama, passa a demanda e a sala pede alguém; quem pode o quê', () => {
  const { GC, u, reg, sala } = comSala();
  const SAUDE_SEC = { id: 'setor', area: 'saude' };
  const sec = u(SEC);
  assert.ok(GC.podeNoGabinete('chamar', sala, 'saude', SAUDE_SEC, sec));
  assert.ok(!GC.podeNoGabinete('chamar', sala, 'infraestrutura', SAUDE_SEC, sec), 'só a própria pasta');
  assert.ok(!GC.podeNoGabinete('chamar', sala, 'saude', PREFEITO, u('u-prefeita')), 'a sala pede, não chama');
  assert.ok(GC.podeNoGabinete('pedir', sala, 'saude', PREFEITO, u('u-prefeita')));
  assert.ok(!GC.podeNoGabinete('pedir', sala, 'saude', SAUDE_SEC, sec));
  // Pedido de pessoa: um aberto por pasta, cai na caixa do secretário e é atendido ao chamar.
  assert.ok(reg.pedirMembro(sala.id, 'saude', 'Um enfermeiro para os pacientes com aparelho', { nome: 'Helena Prado' }));
  assert.equal(reg.pedirMembro(sala.id, 'saude', 'outro', {}), null);
  const caixa = () => GC.caixaDeEntrada({ gabinetes: reg.ativos(), usuario: sec, area: 'saude', agora: GC.agora() }).itens.filter((x) => x.tipo === 'pessoa_gabinete');
  assert.equal(caixa().length, 1);
  assert.equal(caixa()[0].gabineteId, sala.id);
  assert.equal(GC.servidoresParaSala(sala, 'saude').length, 3);
  const m = reg.chamarMembro(sala.id, u(SERVIDOR), { nome: sec.nome, area: 'saude' });
  assert.equal(m.usuarioId, SERVIDOR);
  assert.equal(reg.chamarMembro(sala.id, u(SERVIDOR), {}), null, 'já está na sala');
  assert.equal(GC.servidoresParaSala(reg.buscar(sala.id), 'saude').length, 2);
  assert.equal(caixa().length, 0, 'chamar atendeu o pedido');
  // Demanda da sala: só a membro da mesma pasta.
  const t = reg.buscar(sala.id).tarefas.find((x) => x.area === 'saude');
  const infra = reg.buscar(sala.id).tarefas.find((x) => x.area === 'infraestrutura');
  assert.ok(GC.podeNoGabinete('passar', sala, t, SAUDE_SEC, sec));
  assert.ok(reg.passarDemandaSala(sala.id, t.id, SERVIDOR, { nome: sec.nome }));
  assert.ok(!reg.passarDemandaSala(sala.id, infra.id, SERVIDOR, {}), 'demanda de outra pasta não');
  assert.equal(GC.tarefasUnificadas({ tarefas: GC.tarefas, gabinetes: reg }).find((x) => x.tarefaGabineteId === t.id).responsavelId, SERVIDOR);
  // O servidor avança só a dele, e só na sala em que está.
  const g = reg.buscar(sala.id);
  assert.ok(GC.podeNoGabinete('ver', g, null, SV, u(SERVIDOR)));
  assert.ok(!GC.podeNoGabinete('ver', g, null, SV, u(OUTRO)));
  assert.ok(GC.podeNoGabinete('avancar', g, t, SV, u(SERVIDOR)));
  assert.ok(!GC.podeNoGabinete('avancar', g, infra, SV, u(SERVIDOR)));
  assert.ok(!GC.podeNoGabinete('pedir', g, 'saude', SV, u(SERVIDOR)));
  assert.ok(reg.avancarTarefa(sala.id, t.id, { nome: 'Fábio Rezende', area: 'saude' }));
  assert.match(g.registro.at(-1).quem, /Fábio Rezende/);
  // Sair da sala devolve a demanda à secretaria.
  assert.ok(reg.dispensarMembro(sala.id, SERVIDOR, { nome: sec.nome }));
  assert.equal(reg.buscar(sala.id).tarefas.find((x) => x.id === t.id).responsavelId, null);
  assert.ok(!GC.podeNoGabinete('ver', reg.buscar(sala.id), null, SV, u(SERVIDOR)));
});

test('sala: questão apontada, atualização, dúvida e a fila do servidor', () => {
  const { GC, u, reg, sala, relogio } = comSala();
  const sv = u(SERVIDOR);
  reg.chamarMembro(sala.id, sv, { nome: 'Marina Costa', area: 'saude' });
  const t = reg.buscar(sala.id).tarefas.find((x) => x.area === 'saude');
  reg.passarDemandaSala(sala.id, t.id, SERVIDOR, {});
  const qPasta = reg.adicionarPergunta(sala.id, 'Quantos pacientes dependem de aparelho?', { area: 'saude' });
  const qEle = reg.adicionarPergunta(sala.id, 'A UBS tem gerador?', { usuarioId: SERVIDOR });
  const qOutra = reg.adicionarPergunta(sala.id, 'A concessionária deu prazo?', { area: 'infraestrutura' });
  assert.equal(reg.adicionarPergunta(sala.id, 'De quem?', { usuarioId: OUTRO }).para, undefined, 'quem não está na sala não recebe questão');
  assert.deepEqual(js(qEle.para), { usuarioId: SERVIDOR, nome: sv.nome, area: 'saude' });
  const g = () => reg.buscar(sala.id);
  assert.ok(GC.podeNoGabinete('questao', g(), qPasta, SV, sv));
  assert.ok(GC.podeNoGabinete('questao', g(), qEle, SV, sv));
  assert.ok(!GC.podeNoGabinete('questao', g(), qOutra, SV, sv));
  const fila = () => GC.filaDoServidor({ tarefas: [], gabinetes: reg.todos(), usuario: sv, agora: GC.agora() });
  let f = fila();
  assert.equal(f.salas.length, 1);
  assert.deepEqual(js(f.itens.map((x) => x.tipo)), ['questao_gabinete', 'questao_gabinete', 'chamado_gabinete', 'sala_demanda']);
  assert.equal(f.abertas, 1);
  // Abrir a sala tira o chamado; responder tira a questão; a cobrança da sala sobe.
  reg.marcarVisto(sala.id, SERVIDOR);
  reg.responderPergunta(sala.id, qPasta.id, '7 pacientes', sv.nome);
  reg.cobrarTarefa(sala.id, t.id);
  f = fila();
  assert.deepEqual(js(f.itens.map((x) => x.tipo)), ['questao_gabinete', 'cobrada']);
  // Atualização e dúvida: no registro e nas dúvidas; a resposta volta à fila.
  assert.ok(GC.podeNoGabinete('atualizar', g(), null, SV, sv));
  assert.ok(GC.podeNoGabinete('duvidar', g(), null, SV, sv));
  assert.ok(!GC.podeNoGabinete('atualizar', g(), null, SV, u(OUTRO)));
  const r = reg.enviarAtualizacao(sala.id, 'Gerador ligado na UBS', { id: SERVIDOR, nome: sv.nome, area: 'saude' });
  assert.equal(r.tipo, 'atualizacao');
  assert.equal(reg.enviarAtualizacao(sala.id, '  ', {}), null);
  const d = reg.perguntarASala(sala.id, 'Levo os pacientes para a UPA?', { id: SERVIDOR, nome: sv.nome, area: 'saude' });
  assert.equal(fila().esperandoResposta, 1);
  assert.ok(GC.podeNoGabinete('esclarecer', g(), null, PREFEITO, u('u-prefeita')));
  assert.ok(!GC.podeNoGabinete('esclarecer', g(), null, SV, sv));
  relogio.t += MIN;
  assert.ok(reg.responderDuvidaSala(sala.id, d.id, 'Sim, com o SAMU', { nome: 'Helena Prado' }));
  assert.ok(!reg.responderDuvidaSala(sala.id, d.id, 'de novo', {}));
  assert.ok(fila().itens.some((x) => x.tipo === 'duvida_respondida'));
  relogio.t += MIN;
  reg.marcarVisto(sala.id, SERVIDOR);
  assert.ok(!fila().itens.some((x) => x.tipo === 'duvida_respondida'), 'vista ao abrir a sala');
  // Sala encerrada: some da fila e nada mais se faz nela.
  reg.encerrar(sala.id, {});
  assert.equal(fila().salas.length, 0);
  assert.ok(!GC.podeNoGabinete('atualizar', g(), null, SV, sv));
});

function carregarMaia(GC) {
  const vm = require('vm');
  const ctx = vm.createContext({ window: { GC } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'servidor', 'maia.js'), 'utf8'), ctx);
}

test('Maia do servidor: entende o pedido, fica no que é da pessoa e não inventa', () => {
  const { GC, u, reg, sala } = comSala();
  carregarMaia(GC);
  const e = GC.entenderMaiaServidor;
  assert.equal(e('o que tenho pra hoje?'), 'hoje');
  assert.equal(e('resume a sala de crise'), 'sala');
  assert.equal(e('o que a sala ainda pergunta?'), 'perguntas');
  assert.equal(e('me ajuda a escrever a notícia'), 'noticia');
  assert.equal(e('qual a meta de satisfação da cidade?'), 'gestao');
  assert.equal(e('bom dia'), 'saudacao');
  assert.equal(e('xyz'), null);
  const sv = u(SERVIDOR);
  reg.chamarMembro(sala.id, sv, { nome: 'Marina Costa', area: 'saude' });
  const q = reg.adicionarPergunta(sala.id, 'A UBS tem gerador?', { usuarioId: SERVIDOR });
  const T = GC.tarefas;
  const t = T.passar({ texto: 'Conferir as vacinas', area: 'saude', responsavelId: SERVIDOR, prazoEm: AGORA + 3 * DIA, contexto: { tipo: 'avulsa' } }, { id: SEC, nome: 'Marina Costa' }).tarefa;
  T.iniciar(t.id, { nome: sv.nome });
  T.atualizar(t.id, 'Metade conferida.', { nome: sv.nome });
  T.pedirAtualizacao(t.id, { nome: 'Marina Costa' });
  const dados = { fila: GC.filaDoServidor({ tarefas: T.lista(), gabinetes: reg.todos(), usuario: sv, agora: AGORA }), tarefas: T.lista(), usuario: sv, agora: AGORA };
  // Cada pedido pronto tem resposta de verdade (não cai no "não entendi").
  GC.ACOES_MAIA_SERVIDOR.forEach((a) => {
    const r = GC.responderMaiaServidor(a.id, dados);
    assert.ok(r.paragrafos.length && !/Não entendi/.test(r.paragrafos[0]), a.id);
  });
  const hoje = GC.responderMaiaServidor('hoje', dados);
  assert.equal(hoje.itens[0].href, `#/sala/${sala.id}/q-${q.id}`);
  const not = GC.responderMaiaServidor('noticia', dados);
  assert.equal(not.rascunho.tarefaId, t.id);
  assert.match(not.rascunho.texto, /Metade conferida/);
  assert.match(not.rascunho.texto, /\[conte o que avançou\]/);
  assert.match(GC.responderMaiaServidor('gestao', dados).paragrafos[0], /painel da gestão/);
  assert.match(GC.responderMaiaServidor('perguntas', dados).paragrafos[0], /espera 1 resposta sua/);
  // Sem sala: diz que não há, não inventa.
  const semSala = Object.assign({}, dados, { fila: GC.filaDoServidor({ tarefas: [], gabinetes: [], usuario: sv, agora: AGORA }) });
  assert.match(GC.responderMaiaServidor('sala', semSala).paragrafos[0], /não está em nenhuma sala/);
});
