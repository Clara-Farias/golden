const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Votação de prioridades, consulta pública e avisos no celular (fase 3 do Portal do Cidadão).
const GC = carregar('data.js', 'data-alertas.js', 'data-servicos-cidadao.js', 'data-participacao.js', 'participacao.js', 'avisos-celular.js', 'perfil.js');
const mem = (m = {}) => ({ ler: (k) => m[k], gravar: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
const novo = (m) => GC.criarParticipacao({ armazenamento: mem(m) });
const pri = () => GC.PARTICIPACAO_FABRICA.find((c) => c.tipo === 'prioridades');

test('ciclos de fábrica: prioridades por bairro grande, consulta aberta e uma encerrada', () => {
  const r = novo();
  const todos = r.ciclos();
  assert.ok(todos.some((c) => c.tipo === 'prioridades' && c.situacao === 'aberto'));
  assert.ok(todos.some((c) => c.tipo === 'consulta' && c.situacao === 'aberto'));
  assert.ok(todos.some((c) => c.situacao === 'encerrado'));
  // Do bairro: as do bairro e as da cidade toda.
  const b = pri().bairroId;
  assert.ok(r.ciclos({ bairroId: b }).every((c) => !c.bairroId || c.bairroId === b));
});

test('um voto por conta e ciclo; até 3 propostas válidas; ciclo fechado não aceita', () => {
  const r = novo();
  const c = pri();
  assert.equal(r.votar(c.id, { escolhas: ['academia'] }).motivo, 'conta');
  assert.equal(r.votar(c.id, { contaId: 'cid-a', escolhas: [] }).motivo, 'escolha');
  assert.equal(r.votar(c.id, { contaId: 'cid-a', escolhas: ['academia', 'onibus', 'ubs_reforma', 'recapeamento'] }).motivo, 'escolhas_demais');
  assert.equal(r.votar(c.id, { contaId: 'cid-a', escolhas: ['nada'] }).motivo, 'escolha');
  const antes = r.resultado(c.id);
  assert.equal(r.votar(c.id, { contaId: 'cid-a', escolhas: ['academia', 'onibus'] }).ok, true);
  assert.equal(r.votar(c.id, { contaId: 'cid-a', escolhas: ['academia'] }).motivo, 'ja_votou');
  assert.equal(r.jaVotou(c.id, 'cid-a'), true);
  const depois = r.resultado(c.id);
  assert.equal(depois.pessoas, antes.pessoas + 1);
  assert.equal(depois.opcoes.find((o) => o.id === 'academia').votos, antes.opcoes.find((o) => o.id === 'academia').votos + 1);
  const fechada = r.ciclos({ situacao: 'encerrado' })[0];
  assert.equal(r.votar(fechada.id, { contaId: 'cid-a', respostas: { iria: 0 } }).motivo, 'fechado');
  assert.equal(r.encerrar(c.id).ok, true);
  assert.equal(r.votar(c.id, { contaId: 'cid-b', escolhas: ['academia'] }).motivo, 'fechado');
});

test('resultado só com contagens; comentário sem contaId', () => {
  const r = novo();
  const cons = r.ciclos({ situacao: 'aberto' }).find((c) => c.tipo === 'consulta');
  const resp = Object.fromEntries(cons.perguntas.map((p) => [p.id, 1]));
  assert.equal(r.votar(cons.id, { contaId: 'cid-a', respostas: {} }).motivo, 'resposta');
  assert.equal(r.votar(cons.id, { contaId: 'cid-a', respostas: resp, comentario: 'Queria ônibus até meia-noite.' }).ok, true);
  const res = r.resultado(cons.id);
  const txt = JSON.stringify(res);
  assert.ok(!txt.includes('cid-'), 'resultado sem conta');
  res.perguntas.forEach((p) => assert.ok(p.alternativas.every((a) => typeof a.votos === 'number' && typeof a.pct === 'number')));
  const coms = r.comentarios(cons.id);
  assert.equal(coms.length, 1);
  assert.deepEqual(Object.keys(coms[0]).sort(), ['em', 'texto']);
  assert.match(r.frase(pri().id), /pessoas · .+ na frente, com \d+% dos votos/);
  // Apagar os dados: o voto continua no total, sem a conta.
  const total = r.resultado(cons.id).pessoas;
  assert.equal(r.tirarConta('cid-a'), 1);
  assert.equal(r.resultado(cons.id).pessoas, total);
  assert.equal(r.jaVotou(cons.id, 'cid-a'), false);
});

test('o gestor geral cria e encerra; validações do formulário', () => {
  const r = novo();
  const fecha = GC.somarDiasIso(GC.relogio.hoje, 10);
  assert.equal(r.criar({ tipo: 'x' }).motivo, 'tipo');
  assert.equal(r.criar({ tipo: 'prioridades', titulo: 'Oi', fechaEm: fecha, opcoes: ['a', 'b'] }).motivo, 'titulo');
  assert.equal(r.criar({ tipo: 'prioridades', titulo: 'Prioridades do bairro', fechaEm: '2020-01-01', opcoes: ['a', 'b'] }).motivo, 'prazo');
  assert.equal(r.criar({ tipo: 'prioridades', titulo: 'Prioridades do bairro', fechaEm: fecha, opcoes: ['só uma'] }).motivo, 'opcoes');
  const c = r.criar({ tipo: 'consulta', titulo: 'Feira de domingo', fechaEm: fecha, perguntas: [{ texto: 'Você iria?', alternativas: ['Sim', 'Não'] }] });
  assert.equal(c.ok, true);
  assert.equal(r.ciclo(c.ciclo.id).situacao, 'aberto');
  assert.equal(r.encerrar(c.ciclo.id).ok, true);
  assert.equal(r.encerrar(c.ciclo.id).motivo, 'fechado');
  // Permissão: só o gestor geral.
  assert.equal(GC.pode('participacao.gerir', null, { perfil: { id: 'prefeito' } }), true);
  assert.equal(GC.pode('participacao.gerir', null, { perfil: { id: 'setor', area: 'saude' } }), false);
});

test('avisos no celular: inscrição simulada, contagem por bairro e mensagens sem acento no SMS', () => {
  const a = GC.criarAvisosCelular({ armazenamento: mem() });
  const b = GC.data.bairros[0];
  assert.equal(a.inscrever('cid-a', { canais: [], bairros: [b.id], temas: ['defesa_civil'] }).motivo, 'canal');
  assert.equal(a.inscrever('cid-a', { canais: ['sms'], bairros: [], temas: ['defesa_civil'] }).motivo, 'bairro');
  const base = a.contagem(b.id).total;
  const i = a.inscrever('cid-a', { canais: ['sms', 'whatsapp'], bairros: [b.id], temas: ['defesa_civil'] }).inscricao;
  assert.match(i.numero, /^\(00\) 9••••-\d{4}$/, 'número fictício, DDD que não existe');
  assert.equal(a.contagem(b.id).total, base + 1);
  assert.match(GC.textoInscritosAvisos(b.id, a), /Vai a [\d.]+ inscritos .* \(simulado\)/);
  const avisos = [{ id: 'x', titulo: 'Alagamento na avenida', texto: 'Evite a região até a água baixar.', bairroId: b.id, nivel: 'urgente' },
    { id: 'y', titulo: 'Show na praça', texto: 'Ônibus extra.', bairroId: b.id }];
  const msgs = GC.mensagensSimuladas(i, avisos);
  assert.equal(msgs.length, 2, 'um por canal, só do tema escolhido');
  const sms = msgs.find((m) => m.canal === 'sms');
  assert.ok(sms.texto.length <= 160 && !/[áéíóúãõç]/i.test(sms.texto));
  assert.ok(!JSON.stringify(a.daConta('cid-a')).match(/nome|telefone|email/));
  assert.equal(a.tirarConta('cid-a'), 1);
  assert.equal(a.daConta('cid-a'), null);
});
