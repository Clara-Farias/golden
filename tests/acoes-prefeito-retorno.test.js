const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// O retorno da secretaria às ações do prefeito: confirmar a agenda, pedir outro horário e mandar a pauta; pedir para
// retomar o adiado; contestar o falso alarme; repassar o reconhecimento à equipe. O prefeito decide o que voltou a ele
// (grupo "Respostas das secretarias" e "Esperam a sua decisão"), e a pasta vê o que fazer na caixa.
const GC = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'acoes-prefeito.js',
  'data-usuarios.js', 'perfil.js', 'caixa-entrada.js', 'modulos.js');
const MIN = 60000;
const DIA = 24 * 60 * MIN;
const PREFEITO = { id: 'prefeito' };
const SAUDE = { id: 'setor', area: 'saude' };
const u = (id) => GC.buscarUsuario(id);
const DE = { usuarioId: 'u-prefeita', quem: 'Helena Prado' };

function novo() {
  const relogio = { t: Date.UTC(2026, 10, 12, 12) };
  GC.agora = () => relogio.t;
  const ap = GC.criarAcoesPrefeito({ agora: () => relogio.t });
  GC.acoesPrefeito = ap;
  return { ap, relogio };
}
const oc = (extra = {}) => Object.assign({ id: 'oc-1', area: 'saude', areasEnvolvidas: ['saude'], titulo: 'UBS lotada', bairroId: GC.data.bairros[0].id, severidade: 'alta', status: 'encaminhada' }, extra);
const grupo = (ap, id, p = PREFEITO, usuario = u('u-prefeita')) => (ap.grupos(p, usuario).grupos.find((g) => g.id === id) || { itens: [] }).itens;

test('agenda: a secretaria confirma, pede outro horário e manda a pauta; o prefeito remarca', () => {
  const { ap, relogio } = novo();
  const r = ap.agendar(oc(), { forma: 'visita', quando: relogio.t + 3 * 60 * MIN }, DE).registro;
  assert.equal(GC.podeNaAcaoPrefeito('agenda_confirmar', r, SAUDE, u('u-saude')), true);
  assert.equal(GC.podeNaAcaoPrefeito('agenda_confirmar', r, { id: 'setor', area: 'limpeza' }, u('u-limpeza')), false, 'outra pasta não');
  assert.equal(GC.podeNaAcaoPrefeito('agenda_remarcar', r, PREFEITO, u('u-prefeita')), true);
  assert.equal(GC.podeNaAcaoPrefeito('agenda_remarcar', r, SAUDE, u('u-saude')), false, 'quem remarca é o gabinete');

  assert.ok(ap.confirmarAgenda(r.id, 'Secretária').ok);
  assert.ok(ap.buscar(r.id).confirmadaEm);
  assert.ok(ap.mandarPauta(r.id, 'Fila, médicos e o que depende do gabinete', 'Secretária').ok);
  assert.equal(ap.buscar(r.id).pauta, 'Fila, médicos e o que depende do gabinete');
  assert.equal(ap.esperaPrefeito(ap.buscar(r.id)), false, 'confirmar e mandar a pauta não pedem decisão');

  assert.equal(ap.pedirOutroHorario(r.id, ' ', 'Secretária').ok, false, 'precisa do motivo');
  assert.ok(ap.pedirOutroHorario(r.id, 'Estou na vistoria; amanhã às 9 h', 'Secretária').ok);
  assert.equal(ap.esperaPrefeito(ap.buscar(r.id)), true);
  assert.ok(grupo(ap, 'respostas').some((x) => x.id === r.id), 'vai para "Respostas das secretarias"');

  assert.equal(ap.remarcarAgenda(r.id, relogio.t - 1, 'Gabinete').ok, false, 'no passado não');
  const q = relogio.t + DIA;
  assert.ok(ap.remarcarAgenda(r.id, q, 'Gabinete').ok);
  const x = ap.buscar(r.id);
  assert.equal(x.quando, q);
  assert.equal(x.outroHorario, null);
  assert.equal(x.confirmadaEm, null, 'horário novo pede confirmação de novo');
  assert.equal(ap.esperaPrefeito(x), false);
  assert.deepEqual([...x.passos.map((p) => p.tipo).filter((t) => t !== 'criada')], ['confirmada', 'pauta', 'outro_horario', 'remarcada']);
});

test('adiamento: a secretaria pede para retomar; o prefeito desfaz ou mantém', () => {
  const { ap } = novo();
  const r = ap.adiar(oc(), { motivo: 'clima', horas: 24 }, DE).registro;
  assert.equal(GC.podeNaAcaoPrefeito('pedir_retomada', r, SAUDE, u('u-saude')), true);
  assert.equal(GC.podeNaAcaoPrefeito('pedir_retomada', r, { id: 'setor', area: 'limpeza' }, u('u-limpeza')), false);
  assert.equal(GC.podeNaAcaoPrefeito('manter', r, PREFEITO, u('u-prefeita')), true);
  assert.equal(GC.podeNaAcaoPrefeito('manter', r, SAUDE, u('u-saude')), false);

  assert.equal(ap.manterAdiamento(r.id, '', 'Prefeita').ok, false, 'sem pedido, nada a manter');
  assert.ok(ap.pedirRetomada(r.id, 'A chuva parou', 'Secretária').ok);
  assert.equal(ap.ativa(ap.buscar(r.id)), true, 'o adiamento continua até o prefeito decidir');
  assert.equal(ap.esperaPrefeito(ap.buscar(r.id)), true);
  assert.ok(ap.manterAdiamento(r.id, 'Ainda há alerta da Defesa Civil', 'Prefeita').ok);
  assert.equal(ap.esperaPrefeito(ap.buscar(r.id)), false);
  assert.equal(ap.ativa(ap.buscar(r.id)), true);

  assert.ok(ap.pedirRetomada(r.id, 'Agora sim', 'Secretária').ok, 'pode pedir de novo');
  assert.ok(ap.desfazerAdiamento(r.id, 'Prefeita').ok);
  assert.equal(ap.buscar(r.id).estado, 'retomado');
  assert.equal(ap.esperaPrefeito(ap.buscar(r.id)), false);
});

test('órgão de fora: a secretaria também registra o retorno', () => {
  const { ap } = novo();
  const r = ap.acionarOrgao(oc(), { orgao: Object.keys(GC.ORGAOS_EXTERNOS)[0], texto: 'Mandar a equipe', dias: 2 }, DE).registro;
  assert.equal(GC.podeNaAcaoPrefeito('retorno_orgao', r, SAUDE, u('u-saude')), true);
  assert.equal(GC.podeNaAcaoPrefeito('retorno_orgao', r, { id: 'setor', area: 'limpeza' }, u('u-limpeza')), false);
  assert.equal(GC.podeNaAcaoPrefeito('retorno_orgao', r, PREFEITO, u('u-prefeita')), true);
});

test('falso alarme: a pasta contesta uma vez; o prefeito reabre ou mantém; reabrir por outro caminho fecha a contestação', () => {
  const { ap, relogio } = novo();
  const o = oc({ status: 'resolvida', falsoAlarme: { t: relogio.t - 10 * MIN, motivo: Object.keys(GC.MOTIVOS_FALSO_ALARME)[0], quem: 'Helena Prado' } });
  assert.equal(GC.podeNaAcaoPrefeito('contestar', o, SAUDE, u('u-saude')), true);
  assert.equal(GC.podeNaAcaoPrefeito('contestar', oc(), SAUDE, u('u-saude')), false, 'só com falso alarme');
  assert.equal(GC.podeNaAcaoPrefeito('contestar', o, { id: 'setor', area: 'limpeza' }, u('u-limpeza')), false);
  assert.equal(GC.podeNaAcaoPrefeito('contestar', o, PREFEITO, u('u-prefeita')), false, 'quem contesta é a pasta');

  const caixa = () => GC.caixaDeEntrada({ ocorrencias: [o], acoesPrefeito: ap, area: 'saude', agora: relogio.t }).itens;
  assert.ok(caixa().some((i) => i.tipo === 'falso_alarme' && i.ocorrenciaId === o.id), 'a caixa da pasta mostra a marcação');

  assert.equal(ap.contestarFalsoAlarme(o, ' ', { quem: 'Secretária' }).ok, false, 'precisa do porquê');
  const c = ap.contestarFalsoAlarme(o, 'A equipe confirmou o vazamento', { quem: 'Secretária', usuarioId: 'u-saude' }).registro;
  assert.ok(c);
  assert.equal(ap.contestarFalsoAlarme(o, 'De novo', { quem: 'Secretária' }).motivo, 'ja_existe', 'uma por marcação');
  assert.ok(!caixa().some((i) => i.tipo === 'falso_alarme'), 'contestada, sai da caixa');
  assert.equal(ap.esperaPrefeito(c), true);
  assert.ok(grupo(ap, 'respostas').some((x) => x.id === c.id));
  assert.equal(GC.podeNaAcaoPrefeito('aceitar_contestacao', c, PREFEITO, u('u-prefeita')), true);
  assert.equal(GC.podeNaAcaoPrefeito('manter_falso', c, SAUDE, u('u-saude')), false);

  assert.ok(ap.decidirContestacao(c.id, false, 'A vistoria não achou nada', 'Prefeita').ok);
  assert.equal(ap.buscar(c.id).estado, 'mantida');
  assert.equal(ap.esperaPrefeito(ap.buscar(c.id)), false);

  // Nova marcação, nova contestação; reabrir pelo detalhe encerra a contestação aberta como aceita.
  o.falsoAlarme = Object.assign({}, o.falsoAlarme, { t: relogio.t });
  const c2 = ap.contestarFalsoAlarme(o, 'Voltou a vazar', { quem: 'Secretária' }).registro;
  assert.ok(c2, 'outra marcação aceita outra contestação');
  ap.aoReabrir(o.id);
  assert.equal(ap.buscar(c2.id).estado, 'aceita');
});

test('reconhecimento: a pasta repassa à equipe; sai da caixa', () => {
  const { ap, relogio } = novo();
  const r = ap.reconhecer(oc({ status: 'em_campo' }), 'Equipe rápida e cuidadosa', DE).registro;
  const caixa = () => GC.caixaDeEntrada({ ocorrencias: [], acoesPrefeito: ap, area: 'saude', agora: relogio.t }).itens;
  assert.ok(caixa().some((i) => i.tipo === 'reconhecimento' && i.acaoPrefeitoId === r.id));
  assert.ok(ap.marcarRepassado(r.id, 'cm-1', 'Secretária').ok);
  assert.ok(ap.buscar(r.id).repassadoEm);
  assert.ok(!caixa().some((i) => i.tipo === 'reconhecimento'), 'repassado, sai da caixa');
  assert.equal(ap.marcarRepassado(r.id, 'cm-2', 'Secretária').ok, false, 'uma vez');
});

test('a agenda na caixa diz o passo da vez', () => {
  const { ap, relogio } = novo();
  const r = ap.agendar(oc(), { forma: 'conversa', quando: relogio.t + 3 * 60 * MIN }, DE).registro;
  const item = () => GC.caixaDeEntrada({ ocorrencias: [], acoesPrefeito: ap, area: 'saude', agora: relogio.t }).itens.find((i) => i.tipo === 'agenda_prefeito');
  assert.equal(item().passo, 'Confirmar ou pedir outro horário');
  ap.confirmarAgenda(r.id, 'Secretária');
  assert.equal(item().passo, 'Mandar a pauta');
  ap.mandarPauta(r.id, 'Pauta', 'Secretária');
  assert.equal(item().passo, null, 'tudo feito: o passo do tipo');
});

test('"Esperam a sua decisão" traz as respostas das secretarias, com tipo próprio', () => {
  const { ap, relogio } = novo();
  const a = ap.adiar(oc({ id: 'oc-a' }), { motivo: 'clima', horas: 24 }, DE).registro;
  ap.pedirRetomada(a.id, 'Parou de chover', 'Secretária');
  const g = ap.agendar(oc({ id: 'oc-g' }), { forma: 'visita', quando: relogio.t + 3 * 60 * MIN }, DE).registro;
  ap.pedirOutroHorario(g.id, 'Amanhã', 'Secretária');
  const o = oc({ id: 'oc-f', status: 'resolvida', falsoAlarme: { t: relogio.t, motivo: Object.keys(GC.MOTIVOS_FALSO_ALARME)[0] } });
  ap.contestarFalsoAlarme(o, 'Não é', { quem: 'Secretária' });
  const tipos = GC.decisoesDoGestor({ perfil: PREFEITO, usuario: u('u-prefeita'), agora: relogio.t }).map((d) => d.tipo);
  for (const t of ['retomada', 'outro_horario', 'contestacao']) {
    assert.ok(tipos.includes(t), `tem ${t}`);
    assert.ok(GC.TIPOS_DECISAO[t], `tipo ${t} no catálogo`);
  }
  assert.ok(!grupo(ap, 'andamento').some((x) => ap.esperaPrefeito(x)), 'o que espera o prefeito sai de "Em andamento"');
});
