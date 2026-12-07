const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Mais ações do prefeito: delegar a alguém, pedir explicação (a secretaria responde no sistema) e adiar com motivo.
const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'acoes-prefeito.js', 'data-usuarios.js', 'perfil.js', 'caixa-entrada.js');
const MIN = 60000;
const PREFEITO = { id: 'prefeito' };
const SAUDE = { id: 'setor', area: 'saude' };
const u = (id) => GC.buscarUsuario(id);

function armazenamento() {
  const m = {};
  return { ler: (k) => (m[k] === undefined ? null : JSON.parse(m[k])), gravar: (k, v) => { m[k] = JSON.stringify(v); } };
}
function novo(A = armazenamento(), relogio = { t: Date.UTC(2026, 10, 12, 12) }) {
  return { ap: GC.criarAcoesPrefeito({ armazenamento: A, agora: () => relogio.t }), relogio, A };
}
const oc = (extra = {}) => Object.assign({ id: 'oc-1', area: 'saude', areasEnvolvidas: ['saude', 'seguranca'], titulo: 'UBS lotada', bairroId: 'b1', severidade: 'alta', status: 'encaminhada' }, extra);
const DE = { usuarioId: 'u-prefeita', quem: 'Helena Prado' };
const ids = (g, gid) => [...g.grupos.find((x) => x.id === gid).itens].map((r) => r.id);

test('delegar: só ao gabinete e aos secretários das pastas envolvidas; uma ativa por vez; retorno ou retomada', () => {
  const { ap } = novo();
  const candidatos = [...GC.candidatosDelegacao(oc(), 'u-prefeita')].map((x) => x.id);
  assert.deepEqual(candidatos, ['u-gabinete', 'u-saude', 'u-seguranca']);
  assert.equal(ap.delegar(oc(), { para: 'u-limpeza' }, DE).motivo, 'para', 'pasta que não está envolvida');
  assert.equal(ap.delegar(oc(), { para: 'u-saude-d1' }, DE).motivo, 'para', 'diretor de unidade não recebe do prefeito');
  assert.equal(ap.delegar(oc({ status: 'resolvida' }), { para: 'u-gabinete' }, DE).motivo, 'ocorrencia');
  const r = ap.delegar(oc(), { para: 'u-gabinete', texto: 'Veja com a Defesa Civil' }, DE);
  assert.equal(r.ok, true);
  assert.equal(r.registro.paraNome, 'Rafael Moura');
  assert.equal(ap.delegar(oc(), { para: 'u-saude' }, DE).motivo, 'ja_existe');
  assert.match(ap.situacao('oc-1'), /^👤 Delegada a Rafael Moura/);
  assert.equal(ap.retornar(r.registro.id, ' ').motivo, 'texto');
  assert.equal(ap.retornar(r.registro.id, 'Equipe entra às 15 h', 'Rafael Moura').ok, true);
  assert.equal(ap.buscar(r.registro.id).estado, 'concluida');
  assert.equal(ap.retomar(r.registro.id).motivo, 'estado');
  const r2 = ap.delegar(oc(), { para: 'u-saude' }, DE).registro;
  assert.equal(ap.retomar(r2.id, '', 'Helena Prado').ok, true);
  assert.equal(ap.situacao('oc-1'), '');
});

test('pedir explicação: prazo da cobrança pela gravidade; a secretaria explica; o prefeito lê ou pergunta de novo', () => {
  const { ap, relogio } = novo();
  assert.equal(ap.pedirExplicacao(oc(), '  ', DE).motivo, 'texto');
  const r = ap.pedirExplicacao(oc(), 'Por que a equipe não saiu?', DE).registro;
  assert.equal(r.prazoRespostaEm, relogio.t + GC.PRAZO_RESPOSTA_MIN.alta * MIN);
  assert.equal(ap.pedirExplicacao(oc(), 'De novo?', DE).motivo, 'ja_existe');
  assert.match(ap.situacao('oc-1'), /resposta em até/);
  assert.equal(ap.darPorExplicada(r.id).motivo, 'estado', 'sem resposta ainda');
  assert.equal(ap.explicar(r.id, 'Equipe em atendimento grave', 'Marina Costa').ok, true);
  assert.match(GC.resumoAcaoPrefeito(ap.buscar(r.id)), /ainda não leu/);
  assert.equal(ap.perguntarDeNovo(r.id, 'E quando sai?').ok, true);
  assert.equal(ap.buscar(r.id).estado, 'aberta');
  assert.equal(ap.explicar(r.id, 'Sai às 14 h').ok, true);
  assert.equal(ap.darPorExplicada(r.id).ok, true);
  assert.equal(ap.buscar(r.id).estado, 'encerrada');
  assert.deepEqual([...ap.buscar(r.id).passos].map((p) => p.tipo), ['resposta', 'pergunta', 'resposta', 'lida']);
});

test('adiar: motivo obrigatório ("outro" pede texto), vale até a hora marcada e pode ser desfeito', () => {
  const { ap, relogio } = novo();
  assert.equal(ap.adiar(oc(), { motivo: 'x', horas: 2 }, DE).motivo, 'motivo');
  assert.equal(ap.adiar(oc(), { motivo: 'outro', horas: 2 }, DE).motivo, 'texto');
  assert.equal(ap.adiar(oc(), { motivo: 'clima', horas: 0 }, DE).motivo, 'horas');
  const r = ap.adiar(oc(), { motivo: 'clima', horas: 2 }, DE).registro;
  assert.equal(ap.tratando(oc()), true);
  assert.match(ap.situacao('oc-1'), /^🕰 Adiada por mais 2 h · Esperar o tempo melhorar/);
  assert.equal(ap.adiar(oc(), { motivo: 'clima', horas: 2 }, DE).motivo, 'ja_existe');
  relogio.t += 2 * 60 * MIN + 1;
  assert.equal(ap.tratando(oc()), false, 'passou a hora: volta a pedir atenção');
  assert.equal(ap.desfazerAdiamento(r.id).motivo, 'estado');
  const r2 = ap.adiar(oc(), { motivo: 'outro', texto: 'Obra vizinha termina sexta', horas: 24 }, DE).registro;
  assert.equal(ap.desfazerAdiamento(r2.id).ok, true);
  assert.equal(ap.tratando(oc()), false);
});

test('tratando: explicação vencida volta a pedir atenção; resolver fecha delegação e adiamento, não a explicação', () => {
  const { ap, relogio } = novo();
  const e = ap.pedirExplicacao(oc(), 'Por quê?', DE).registro;
  assert.equal(ap.tratando(oc()), true);
  relogio.t += GC.PRAZO_RESPOSTA_MIN.alta * MIN + 1;
  assert.equal(ap.tratando(oc()), false);
  assert.equal(ap.vencida(ap.buscar(e.id)), true);
  ap.delegar(oc(), { para: 'u-gabinete' }, DE);
  ap.adiar(oc(), { motivo: 'verba', horas: 6 }, DE);
  assert.equal(ap.fecharDaOcorrencia('oc-1'), 2);
  assert.equal(ap.ativaDe('oc-1', 'delegacao'), null);
  assert.equal(ap.ativaDe('oc-1', 'adiamento'), null);
  assert.equal(ap.buscar(e.id).estado, 'aberta', 'a secretaria ainda deve a explicação');
});

test('grupos: o prefeito lê as respondidas e vê as vencidas; a pasta responde; quem recebeu vê a delegação', () => {
  const { ap, relogio } = novo();
  const e1 = ap.pedirExplicacao(oc(), 'Por quê?', DE).registro;
  const e2 = ap.pedirExplicacao(oc({ id: 'oc-2', area: 'limpeza', areasEnvolvidas: ['limpeza'] }), 'E o lixo?', DE).registro;
  const d = ap.delegar(oc({ id: 'oc-3' }), { para: 'u-saude' }, DE).registro;
  ap.explicar(e1.id, 'Explicado');
  relogio.t += 3 * 60 * MIN;
  const gp = ap.grupos(PREFEITO, u('u-prefeita'));
  assert.deepEqual(ids(gp, 'ler'), [e1.id]);
  assert.deepEqual(ids(gp, 'sem_resposta'), [e2.id]);
  assert.deepEqual(ids(gp, 'andamento'), [d.id]);
  assert.equal(gp.pendentes, 2);
  const gs = ap.grupos(SAUDE, u('u-saude'));
  assert.deepEqual(ids(gs, 'delegadas'), [d.id]);
  assert.deepEqual(ids(gs, 'explicar'), []);
  assert.deepEqual(ids(gs, 'andamento'), [e1.id]);
  assert.deepEqual(ids(ap.grupos({ id: 'setor', area: 'limpeza' }, u('u-limpeza')), 'explicar'), [e2.id]);
});

test('permissões: o gabinete delega, pergunta e adia; a pasta explica; só quem recebeu dá o retorno', () => {
  const { ap } = novo();
  const e = ap.pedirExplicacao(oc(), 'Por quê?', DE).registro;
  const d = ap.delegar(oc(), { para: 'u-saude' }, DE).registro;
  const pode = GC.podeNaAcaoPrefeito;
  ['delegar', 'explicar', 'adiar'].forEach((a) => {
    assert.equal(pode(a, oc(), PREFEITO, u('u-prefeita')), true, a);
    assert.equal(pode(a, oc(), SAUDE, u('u-saude')), false, a);
    assert.equal(pode(a, oc({ status: 'resolvida' }), PREFEITO, u('u-prefeita')), false, `${a} em resolvida`);
  });
  assert.equal(pode('responder', e, SAUDE, u('u-saude')), true);
  assert.equal(pode('responder', e, { id: 'setor', area: 'limpeza' }, u('u-limpeza')), false);
  assert.equal(pode('responder', e, PREFEITO, u('u-prefeita')), false);
  assert.equal(pode('responder', e, SAUDE, u('u-saude-d1')), false, 'diretor: só o que foi delegado a ele');
  assert.equal(pode('retornar', d, SAUDE, u('u-saude')), true);
  assert.equal(pode('retornar', d, PREFEITO, u('u-prefeita')), false);
  assert.equal(pode('retomar', d, PREFEITO, u('u-gabinete')), true);
  assert.equal(pode('retornar', d, { id: 'cidadao' }, null), false);
});

test('na store: delegada, adiada ou com explicação no prazo conta como tratada e muda a situação', () => {
  const store = GC.criarStore(GC.data);
  const o = store.ocorrencias().find((x) => !x.acaoPrefeito && !GC.cobrancas.aberta(x.id) && x.status === 'encaminhada');
  const antes = GC.tratada(o);
  assert.equal(antes, false);
  const r = GC.acoesPrefeito.adiar(o, { motivo: 'baixo_impacto', horas: 6 }, DE);
  assert.equal(r.ok, true);
  assert.equal(GC.tratada(o), true);
  assert.match(GC.situacao(o), /^🕰 Adiada/);
  GC.acoesPrefeito.desfazerAdiamento(r.registro.id);
  assert.equal(GC.tratada(o), false);
});

test('caixa de entrada: explicação pedida e delegação do prefeito aparecem para o secretário', () => {
  const { ap } = novo();
  const agora = GC.agora();
  const o = oc({ criadaEm: agora - 10 * MIN, prazoMin: 600 });
  ap.pedirExplicacao(o, 'Por que a fila cresceu?', DE);
  ap.delegar(oc({ id: 'oc-9', criadaEm: agora, prazoMin: 600 }), { para: 'u-saude', texto: 'Decida com a UBS' }, DE);
  const caixa = GC.caixaDeEntrada({ ocorrencias: [o], acoesPrefeito: ap, usuario: u('u-saude'), area: 'saude', agora });
  assert.deepEqual([...caixa.itens].map((i) => i.tipo), ['explicacao', 'delegada_prefeito']);
  assert.match(caixa.itens[0].texto, /Por que a fila cresceu/);
  assert.match(caixa.itens[1].texto, /Decida com a UBS/);
  const outra = GC.caixaDeEntrada({ ocorrencias: [], acoesPrefeito: ap, usuario: u('u-limpeza'), area: 'limpeza', agora });
  assert.equal(outra.total, 0);
});

test('duas abas: o que o prefeito pede numa aparece na outra (mesmo armazenamento)', () => {
  const A = armazenamento();
  const relogio = { t: Date.UTC(2026, 10, 12, 12) };
  const prefeito = novo(A, relogio).ap;
  const secretaria = novo(A, relogio).ap;
  const r = prefeito.pedirExplicacao(oc(), 'Por quê?', DE).registro;
  assert.equal(secretaria.explicar(r.id, 'Explicado', 'Marina Costa').ok, true);
  assert.equal(prefeito.buscar(r.id).estado, 'respondida');
});
