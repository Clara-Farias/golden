const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Matrícula 2027 (js/matriculas.js): renovação, pedidos de vaga do portal e das escolas, vagas por escola, creche,
// 9º ano para o Estado, CadÚnico fora da escola e Fundeb. O registro é o mesmo para o portal e o painel.
const ARQ = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js',
  'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'store.js'];
const ITA = carregar({ cidade: 'itapipoca', hoje: '2026-12-10' }, ...ARQ);
const VD = carregar({ cidade: 'media', hoje: '2026-12-10' }, ...ARQ);
const AGORA = Date.UTC(2026, 11, 10, 13, 30);
const novoRegistro = (G) => G.criarRegistroMatriculas({ agora: () => AGORA });

test('calendário: renovação aberta em 10/12, antes em novembro e encerrada depois de 18/12; Censo na última quarta de maio', () => {
  const M = ITA.matriculasRede;
  const c = M.calendario('2026-12-10');
  assert.equal(c.ano, 2027);
  assert.equal(c.renovacao.fase, 'aberta');
  assert.ok(c.renovacao.faltamUteis > 0 && c.renovacao.faltamUteis <= 7);
  assert.equal(M.calendario('2026-11-20').renovacao.fase, 'antes');
  assert.equal(M.calendario('2026-12-21').renovacao.fase, 'encerrada');
  const censo = new Date(`${c.censo.data}T12:00:00Z`);
  assert.equal(censo.getUTCDay(), 3); // quarta-feira
  assert.equal(censo.getUTCMonth(), 4); // maio
  assert.ok(censo.getUTCDate() > 24); // a última do mês
  assert.equal(c.censo.fundeb, 2028);
});

test('resumo: renovação, pedidos e vagas coerentes nas duas cidades', () => {
  for (const G of [ITA, VD]) {
    const r = G.matriculasRede.resumo({ hoje: '2026-12-10', agora: AGORA, registro: novoRegistro(G) });
    assert.equal(r.renovacao.continuam, r.renovacao.renovados + r.renovacao.faltam);
    assert.ok(r.renovacao.pct > 30 && r.renovacao.pct < 95, `renovação ${r.renovacao.pct}`);
    assert.equal(r.vagas.length, G.data.educacao.escolas.length);
    assert.ok(r.contagem.total > 0);
    assert.ok(r.contagem.portal <= r.contagem.total && r.contagem.atrasados <= r.contagem.semResposta);
    assert.equal(r.porEtapa.reduce((s, x) => s + x.n, 0), r.contagem.total);
    // Todo pedido aponta para escola que oferece a etapa.
    const esc = Object.fromEntries(G.data.educacao.escolas.map((e) => [e.id, e]));
    assert.ok(r.pedidos.every((p) => p.opcoes.every((id) => esc[id] && G.matriculasRede.oferece(esc[id], p.etapa))));
    // Mais adiante na renovação, mais gente renovou.
    const depois = G.matriculasRede.resumo({ hoje: '2026-12-21', agora: AGORA + 11 * 86400000, registro: novoRegistro(G) });
    assert.ok(depois.renovacao.pct > r.renovacao.pct);
  }
});

test('Itapipoca: a falta de vaga é na creche; no fundamental sobra lugar; 9º ano vai ao Estado e o Fundeb usa dado real', () => {
  const r = ITA.matriculasRede.resumo({ hoje: '2026-12-10', agora: AGORA, registro: novoRegistro(ITA) });
  assert.ok(r.creche.faltam > 0);
  assert.ok(r.creche.unidades[0].saldo < 0);
  assert.ok(r.sobram > r.creche.faltam);
  assert.ok(r.nono.concluintes > 1000);
  assert.equal(r.nono.garantidos, 0); // o período do Estado ainda não abriu em 10/12
  assert.ok(r.fora.total > 0 && r.fora.total === r.fora.de4a5 + r.fora.de6a14);
  assert.equal(r.fundeb.vaafMin, 5962.79);
  assert.equal(r.fundeb.matriculasCenso, 27628);
  assert.ok(r.fundeb.real);
});

test('registro: a família pede pelo portal, a Secretaria responde e o portal vê a resposta', () => {
  const M = ITA.matriculasRede;
  const reg = novoRegistro(ITA);
  const ctx = { hoje: '2026-12-10', agora: AGORA, registro: reg };
  const [e1, e2] = M.escolasPara('ef1', 'centro');
  assert.ok(e1 && e2 && M.oferece(e1, 'ef1'));
  assert.equal(reg.pedir({ etapa: 'ef1', escolas: [e1.id] }).motivo, 'conta');
  assert.equal(reg.pedir({ contaId: 'c1', etapa: 'xx', escolas: [e1.id] }).motivo, 'etapa');
  assert.equal(reg.pedir({ contaId: 'c1', etapa: 'ef1', escolas: [] }).motivo, 'escola');
  const creche = ITA.data.educacao.escolas.find((e) => M.oferece(e, 'creche') && !M.oferece(e, 'ef1'));
  if (creche) assert.equal(reg.pedir({ contaId: 'c1', etapa: 'ef1', escolas: [creche.id] }).motivo, 'escola');
  const r = reg.pedir({ contaId: 'c1', etapa: 'ef1', bairroId: 'centro', escolas: [e1.id, e2.id], transporte: true });
  assert.ok(r.ok);
  assert.match(r.pedido.protocolo, /^MT-2027-\d{6}$/);
  assert.equal(reg.pedir({ contaId: 'c1', etapa: 'ef1', escolas: [e1.id] }).motivo, 'ja_pediu');
  const antes = M.resumo(ctx);
  assert.ok(antes.pedidos.some((p) => p.protocolo === r.pedido.protocolo && p.origem === 'portal' && p.situacao === 'recebido'));
  // A Secretaria oferece a 2ª opção; a família vê na conta.
  assert.ok(reg.decidir(r.pedido.protocolo, 'outra', { quem: 'Setor de matrícula', ctx }).ok);
  const meu = reg.daConta('c1', ctx)[0];
  assert.equal(meu.situacao, 'outra_escola');
  assert.equal(meu.escolaId, e2.id);
  assert.ok(reg.desfazer(r.pedido.protocolo).ok);
  assert.equal(reg.daConta('c1', ctx)[0].situacao, 'recebido');
  // Família desiste: o pedido sai da contagem e pode pedir de novo.
  assert.ok(reg.decidir(r.pedido.protocolo, 'cancelar', { quem: 'família', ctx }).ok);
  assert.equal(M.resumo(ctx).contagem.total, antes.contagem.total - 1);
  assert.ok(reg.pedir({ contaId: 'c1', etapa: 'ef1', escolas: [e1.id] }).ok);
});

test('registro: decidir pedido da semente (da escola) e avisar quem assina', () => {
  const reg = novoRegistro(ITA);
  const ctx = { hoje: '2026-12-10', agora: AGORA, registro: reg };
  const r0 = ITA.matriculasRede.resumo(ctx);
  const p = r0.pedidos.find((x) => x.situacao === 'recebido' && x.etapa !== 'creche');
  const eventos = [];
  reg.assinar((ev) => eventos.push(ev.tipo));
  assert.ok(reg.decidir(p.protocolo, 'confirmar', { ctx }).ok);
  const r1 = ITA.matriculasRede.resumo(ctx);
  assert.equal(r1.contagem.confirmados, r0.contagem.confirmados + 1);
  assert.equal(r1.contagem.semResposta, r0.contagem.semResposta - 1);
  assert.deepEqual(eventos, ['decisao']);
  assert.equal(reg.decidir('MT-0000-000000', 'confirmar', { ctx }).motivo, 'nao_encontrado');
  assert.equal(reg.decidir(p.protocolo, 'xx', { ctx }).motivo, 'acao');
});

test('escolasPara: da mais perto para a mais longe do bairro, só quem oferece a etapa', () => {
  const M = ITA.matriculasRede;
  for (const et of M.ETAPAS) {
    const lista = M.escolasPara(et.id, ITA.data.bairros[0].id);
    assert.ok(lista.every((e) => M.oferece(e, et.id)), et.id);
  }
  assert.ok(M.escolasPara('creche').length > 0 && M.escolasPara('eja').length > 0);
});

test('prazos e Maia falam da matrícula', () => {
  const ps = ITA.redeEducacao.prazos({ hoje: '2026-12-10' });
  assert.ok(ps.some((p) => p.id === 'renovacao' && p.data === '2026-12-18'));
  assert.ok(ps.some((p) => p.id === 'censo-2027' && p.real));
  assert.ok(ITA.ABAS_EDUCACAO.includes('matriculas'));
  const ex = ITA.redeEducacao.exemplosOficio().find((x) => x.id === 'of-dp-creche');
  const o = ITA.redeEducacao.rascunharOficio(ex.texto, { hoje: '2026-12-10' });
  assert.ok(o.lido.assuntos.some((a) => a.id === 'creche'));
  assert.match(ITA.redeEducacao.textoOficio(o), /Francisca de Sousa Braga/);
});
