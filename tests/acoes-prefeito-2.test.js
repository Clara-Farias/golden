const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Ações do gabinete, segunda leva: definir a pasta, reabrir, falso alarme (na store, pela operação), órgão de fora,
// aviso à população, acompanhar, reconhecer e agendar (no registro), e o que a barra de ações oferece.
const GC = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'acoes-prefeito.js', 'data-usuarios.js', 'perfil.js', 'caixa-entrada.js', 'desfazer.js');
const MIN = 60000;
const DIA = 24 * 60 * MIN;
const PREFEITO = { id: 'prefeito' };
const SAUDE = { id: 'setor', area: 'saude' };
const u = (id) => GC.buscarUsuario(id);
const DE = { usuarioId: 'u-prefeita', quem: 'Helena Prado' };

function novo(relogio = { t: Date.UTC(2026, 10, 12, 12) }) {
  return { ap: GC.criarAcoesPrefeito({ agora: () => relogio.t }), relogio };
}
const oc = (extra = {}) => Object.assign({ id: 'oc-1', area: 'saude', areasEnvolvidas: ['saude'], titulo: 'UBS lotada', bairroId: GC.data.bairros[0].id, severidade: 'alta', status: 'encaminhada' }, extra);
const aberta = (store, extra = () => true) => store.ocorrencias().find((o) => o.status === 'encaminhada' && !o.pontoId && extra(o));

test('definir a pasta: vai para a outra pasta, trava a devolução e o atendimento recomeça; a mesma só trava', () => {
  const store = GC.criarStore(GC.data);
  const o = aberta(store, (x) => x.area !== 'limpeza');
  const de = o.area;
  assert.equal(store.definirPasta(o.id, 'limpeza', ' '), false, 'precisa do motivo');
  assert.equal(store.definirPasta(o.id, 'limpeza', 'É coleta de entulho'), true);
  assert.equal(o.area, 'limpeza');
  assert.equal(o.pastaDefinida.de, de);
  assert.equal(o.equipeId, null);
  assert.equal(GC.podeOperar('devolver', o, { id: 'setor', area: 'limpeza' }, u('u-limpeza')), false, 'não devolve mais');
  assert.equal(GC.podeOperar('despachar', o, { id: 'setor', area: 'limpeza' }, u('u-limpeza')), true);
  const outra = aberta(store, (x) => x.id !== o.id);
  const area = outra.area;
  assert.equal(store.definirPasta(outra.id, area, 'É dela mesmo'), true);
  assert.equal(outra.area, area);
  assert.ok(outra.pastaDefinida);
});

test('reabrir: só resolvida (não juntada); volta sem equipe, sai da conta das resolvidas e guarda a evidência anterior', () => {
  const store = GC.criarStore(GC.data);
  const o = aberta(store);
  assert.equal(store.reabrir(o.id, 'cidadao'), false, 'aberta não reabre');
  const resolvidas = () => store.desempenho().resumo.resolvidas;
  const antes = resolvidas();
  store.resolver(o.id, 'Feito');
  assert.equal(resolvidas(), antes + 1);
  assert.equal(GC.podeNaAcaoPrefeito('reabrir', o, PREFEITO, u('u-prefeita')), true);
  assert.equal(store.reabrir(o.id, 'evidencia', 'A foto é de outra rua'), true);
  assert.equal(o.status, 'encaminhada');
  assert.equal(o.evidencia, null);
  assert.equal(o.reaberturas[0].evidenciaAnterior.texto, 'Feito');
  assert.equal(resolvidas(), antes);
  // Caixa do secretário: aparece como "reaberta".
  const caixa = GC.caixaDeEntrada({ ocorrencias: store.ocorrencias(), area: o.area, agora: GC.agora() });
  assert.ok([...caixa.itens].some((i) => i.ocorrenciaId === o.id && (i.tipo === 'reaberta' || i.tipo === 'estourada' || i.tipo === 'vai_estourar')));
});

test('falso alarme: fecha sem contar como resolvida, conta contra a regra e não vale para pedido de morador', () => {
  const store = GC.criarStore(GC.data);
  const o = aberta(store);
  const antes = store.desempenho().resumo.resolvidas;
  assert.equal(store.falsoAlarme(o.id, 'dado_errado'), true);
  assert.equal(o.status, 'resolvida');
  assert.equal(o.noPrazo, null);
  assert.equal(store.desempenho().resumo.resolvidas, antes, 'não entra no "resolvidas"');
  assert.match(GC.situacao(o), /Falso alarme/);
  assert.equal(GC.falsosAlarmes(store)[o.regraId || o.tipo], 1);
  assert.equal(GC.podeNaAcaoPrefeito('falso_alarme', oc({ pontoId: 'p1' }), PREFEITO, u('u-prefeita')), false);
  // Reabrir depois do falso alarme também vale.
  assert.equal(store.reabrir(o.id, 'outro', 'Era real'), true);
  assert.equal(o.falsoAlarme, null);
});

test('os três gestos viajam pela operação e se aplicam em outra aba', () => {
  const op = GC.criarOperacao();
  const aba1 = GC.criarStore(GC.data);
  const aba2 = GC.criarStore(GC.data);
  const id = aberta(aba1).id;
  const ev = op.registrar({ tipo: 'falso_alarme', oid: id, motivo: 'ja_resolvido', texto: '', quem: 'Helena' });
  assert.ok(ev, 'o registro aceita o gesto do gabinete');
  assert.ok(!GC.TIPOS_OPERACAO.includes('falso_alarme'), 'não é gesto da pasta');
  assert.equal(GC.aplicarOperacao(aba2, ev), true);
  assert.equal(aba2.buscar(id).status, 'resolvida');
  const ev2 = op.registrar({ tipo: 'reabrir', oid: id, motivo: 'voltou', texto: '', quem: 'Helena' });
  assert.equal(GC.aplicarOperacao(aba2, ev2), true);
  assert.equal(aba2.buscar(id).status, 'encaminhada');
});

test('órgão de fora: valida, espera o retorno com prazo e vencido volta a pedir atenção', () => {
  const { ap, relogio } = novo();
  assert.equal(ap.acionarOrgao(oc(), { orgao: 'x', texto: 'a', dias: 1 }, DE).motivo, 'orgao');
  assert.equal(ap.acionarOrgao(oc(), { orgao: 'outro', texto: 'a', dias: 1 }, DE).motivo, 'nome_orgao');
  assert.equal(ap.acionarOrgao(oc(), { orgao: 'energia', texto: ' ', dias: 1 }, DE).motivo, 'texto');
  const r = ap.acionarOrgao(oc(), { orgao: 'energia', texto: 'Religar 14 quarteirões', dias: 1 }, DE).registro;
  assert.equal(r.prazoRetornoEm, relogio.t + DIA);
  assert.equal(ap.tratando(oc()), true);
  assert.match(ap.situacao('oc-1'), /Aguardando Concessionária de energia/);
  relogio.t += DIA + 1;
  assert.equal(ap.vencida(ap.buscar(r.id)), true);
  assert.equal(ap.tratando(oc()), false);
  assert.ok([...ap.grupos(PREFEITO, u('u-prefeita')).grupos.find((g) => g.id === 'sem_resposta').itens].some((x) => x.id === r.id));
  assert.equal(ap.retornoOrgao(r.id, 'Equipe no local às 14 h').ok, true);
  assert.equal(ap.buscar(r.id).estado, 'respondido');
});

test('aviso à população: publica, aparece para o portal, não conta como tratada e sai ao resolver', () => {
  const { ap } = novo();
  assert.equal(ap.avisarPopulacao(oc(), { texto: ' ' }, DE).motivo, 'texto');
  const texto = GC.textoAvisoPublico(oc());
  assert.match(texto, /já está cuidando/);
  ap.avisarPopulacao(oc(), { texto }, DE);
  assert.equal(ap.avisosPublicos().length, 1);
  assert.equal(ap.tratando(oc()), false, 'avisar o público não é decidir');
  ap.fecharDaOcorrencia('oc-1');
  assert.equal(ap.avisosPublicos().length, 0);
});

test('acompanhar: liga e desliga por usuário, não conta como tratada, e quem acompanhava sabe da resolução', () => {
  const { ap } = novo();
  assert.equal(ap.acompanhar(oc(), {}).motivo, 'usuario');
  assert.equal(ap.acompanhar(oc(), DE).ok, true);
  assert.ok(ap.acompanhamento('oc-1', 'u-prefeita'));
  assert.equal(ap.acompanhamento('oc-1', 'u-gabinete'), null, 'é pessoal');
  assert.equal(ap.tratando(oc()), false);
  assert.ok([...ap.grupos(PREFEITO, u('u-prefeita')).grupos.find((g) => g.id === 'acompanhando').itens].length === 1);
  ap.fecharDaOcorrencia('oc-1');
  assert.deepEqual([...ap.quemAcompanha('oc-1')], ['u-prefeita'], 'logo depois de resolver ainda conta (para o aviso)');
  const r2 = novo();
  r2.ap.acompanhar(oc(), DE);
  assert.equal(r2.ap.acompanhar(oc(), DE).ok, true, 'de novo desliga');
  assert.equal(r2.ap.acompanhamento('oc-1', 'u-prefeita'), null);
});

test('reconhecer: só com equipe em campo ou resolvida, uma vez, e entra na conta da pasta', () => {
  const { ap } = novo();
  assert.equal(ap.reconhecer(oc(), 'Bom trabalho', DE).motivo, 'ocorrencia');
  assert.equal(ap.reconhecer(oc({ status: 'resolvida' }), 'Bom trabalho', DE).ok, true);
  assert.equal(ap.reconhecer(oc({ status: 'resolvida' }), 'De novo', DE).motivo, 'ja_existe');
  assert.equal(ap.reconhecimentos('saude').length, 1);
  assert.equal(ap.reconhecimentos('limpeza').length, 0);
});

test('agendar: horário no futuro, entra na agenda do gabinete e na caixa do secretário, e conta como tratada até a hora', () => {
  const { ap, relogio } = novo();
  assert.equal(ap.agendar(oc(), { forma: 'conversa', quando: relogio.t - 1 }, DE).motivo, 'quando');
  assert.equal(ap.agendar(oc(), { forma: 'x', quando: relogio.t + DIA }, DE).motivo, 'forma');
  const r = ap.agendar(oc(), { forma: 'visita', quando: relogio.t + 3 * 60 * MIN, texto: 'Ver a fila' }, DE).registro;
  assert.equal(ap.tratando(oc()), true);
  assert.equal(ap.agendaDoGabinete()[0].tipo, 'visita');
  const caixa = GC.caixaDeEntrada({ ocorrencias: [], acoesPrefeito: ap, usuario: u('u-saude'), area: 'saude', agora: relogio.t });
  assert.ok([...caixa.itens].some((i) => i.tipo === 'agenda_prefeito'));
  relogio.t += 6 * 60 * MIN;
  assert.equal(ap.tratando(oc()), false, 'passou da hora: volta a pedir atenção');
  assert.equal(ap.concluirAgenda(r.id, 'Fila organizada').ok, true);
});

test('permissões: o gabinete faz as oito; a pasta só acompanha as dela; o que vale depende da situação', () => {
  const pode = GC.podeNaAcaoPrefeito;
  const P = u('u-prefeita');
  ['definir_pasta', 'falso_alarme', 'orgao', 'avisar', 'agendar', 'seguir'].forEach((a) => {
    assert.equal(pode(a, oc(), PREFEITO, P), true, a);
    assert.equal(pode(a, oc({ status: 'resolvida' }), PREFEITO, P), false, `${a} em resolvida`);
  });
  assert.equal(pode('reconhecer', oc(), PREFEITO, P), false, 'encaminhada ainda não');
  assert.equal(pode('reconhecer', oc({ status: 'em_campo' }), PREFEITO, P), true);
  assert.equal(pode('reabrir', oc({ status: 'resolvida', duplicadaDe: 'x' }), PREFEITO, P), false, 'juntada não reabre');
  assert.equal(pode('seguir', oc(), SAUDE, u('u-saude')), true);
  assert.equal(pode('seguir', oc({ area: 'limpeza' }), SAUDE, u('u-saude')), false);
  ['definir_pasta', 'falso_alarme', 'orgao', 'avisar', 'agendar', 'reconhecer', 'reabrir'].forEach((a) => assert.equal(pode(a, oc({ status: a === 'reabrir' ? 'resolvida' : 'em_campo' }), SAUDE, u('u-saude')), false, `secretário: ${a}`));
});

test('confirmação: definir a pasta, falso alarme, ofício e aviso público pedem; acompanhar e reconhecer, não', () => {
  const o = oc();
  assert.match(GC.confirmacaoDe('acompanhar.definir_pasta', o, { para: 'limpeza' }).texto, /recomeça/);
  assert.match(GC.confirmacaoDe('acompanhar.definir_pasta', o, { para: 'saude' }).titulo, /Definir que é da/);
  assert.ok(GC.confirmacaoDe('acompanhar.falso_alarme', o));
  assert.match(GC.confirmacaoDe('acompanhar.orgao', o, { orgao: 'energia', dias: 3 }).texto, /3 dias/);
  assert.ok(GC.confirmacaoDe('acompanhar.avisar', o));
  ['seguir', 'reconhecer', 'agendar', 'reabrir'].forEach((a) => assert.equal(GC.confirmacaoDe(`acompanhar.${a}`, o), null, a));
});
