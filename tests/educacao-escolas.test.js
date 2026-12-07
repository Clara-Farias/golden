const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// A rede escola a escola (js/educacao-escolas.js): lotação de 2027, inclusão, merenda, obras, tempo integral, dias
// letivos, risco de evasão e a ficha da escola. Itapipoca (real) e Vila Dourada (fictícia) têm de funcionar.
const ARQ = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js',
  'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'store.js'];
const ITA = carregar({ cidade: 'itapipoca', hoje: '2026-12-10' }, ...ARQ);
const VD = carregar({ cidade: 'media', hoje: '2026-12-10' }, ...ARQ);
const ctx = { hoje: '2026-12-10' };

test('lotação de 2027: precisa = efetivos + seletivo + falta, função por função e escola por escola', () => {
  for (const G of [ITA, VD]) {
    const l = G.redeEscolas.lotacao(ctx);
    assert.equal(l.escolas.length, G.data.educacao.escolas.length);
    l.porFuncao.forEach((f) => assert.ok(Math.abs(f.precisa - (f.efetivos + f.seletivo + f.falta)) <= 3, `${f.id}: ${f.precisa} ≠ ${f.efetivos}+${f.seletivo}+${f.falta}`));
    assert.equal(l.porFuncao.find((f) => f.id === 'monitor').efetivos, 0); // monitor é sempre temporário
    assert.ok(l.quadro2026.pctTemporario > 20 && l.quadro2026.pctTemporario < 70);
    assert.ok(l.escolas.every((x) => x.faltaProfessores >= 0 && x.faltaMonitores >= 0));
    assert.equal(l.falta.escolas, l.escolas.filter((x) => x.situacao !== 'ok').length);
  }
  const l = ITA.redeEscolas.lotacao(ctx);
  assert.equal(l.seletivo.vagas, 688);
  assert.equal(l.seletivo.professores + l.seletivo.monitores, 688);
  assert.equal(l.seletivo.fase, 'analise'); // inscrições acabaram em 25/11
  assert.equal(l.concurso.mp.cargos, 1050);
  assert.equal(l.custo.piso, 5130.63);
  // O que sobra sem candidato fica fora da sede.
  const faltaSede = l.escolas.filter((x) => !x.rural).reduce((s, x) => s + x.faltaProfessores, 0);
  const faltaRural = l.escolas.filter((x) => x.rural).reduce((s, x) => s + x.faltaProfessores, 0);
  assert.ok(faltaRural > faltaSede);
});

test('inclusão: alunos da educação especial do Censo e monitores coerentes com a lotação', () => {
  const n = ITA.redeEscolas.inclusao(ctx);
  const censo = ITA.data.educacao.escolas.reduce((s, e) => s + (e.etapas.especial || 0), 0);
  assert.equal(n.total, censo);
  const l = ITA.redeEscolas.lotacao(ctx);
  assert.equal(n.faltaMonitores, l.falta.monitores);
  assert.ok(n.salasRecursos > 0 && n.longeDoAee.every((x) => !x.srm && (!x.srmPerto || x.srmPerto.km > 5)));
  assert.ok(n.equipe.psicologos >= 2 && n.equipe.alunosPorPsicologo > 1000);
});

test('merenda: escola sem água fica sem merenda, remanejamento vem da mais perto e o PNAE usa o per capita de 2026', () => {
  const m = ITA.redeEscolas.merenda(ctx);
  const semAgua = ITA.redeEducacao.dia(ctx).estrutura.filter((s) => /água/.test(s.problema)).map((s) => s.escolaId);
  semAgua.forEach((id) => assert.equal(m.escolas.find((l) => l.escolaId === id).situacao, 'sem'));
  m.escolas.filter((l) => l.remanejar.length).forEach((l) => l.remanejar.forEach((x) => assert.ok(x.de.escolaId !== l.escolaId && x.de.dias >= 12)));
  assert.equal(m.pnae.perCapita.fundamental, 0.57);
  assert.equal(m.pnae.afMinPct, 45);
  assert.ok(m.pnae.repasseAno > 2e6 && m.pnae.repasseAno < 2e7);
  // Remanejar some com a falta daquele grupo.
  const alvo = m.escolas.find((l) => !l.semAgua && l.zerados.length);
  if (alvo) {
    const g = alvo.zerados[0];
    const depois = ITA.redeEscolas.merenda(ctx, { [alvo.escolaId]: { remanejado: { [g]: { em: 1 } } } }).escolas.find((l) => l.escolaId === alvo.escolaId);
    assert.ok(depois.estoque[g] >= 5);
  }
});

test('obras reais em Itapipoca; tempo integral com a meta 6; dias letivos com os 200 da LDB', () => {
  const o = ITA.redeEscolas.obras(ctx);
  assert.equal(o.obras.length, 3);
  assert.ok(o.obras.some((x) => /Geraldo Gomes/.test(x.escola) && x.integral));
  assert.equal(VD.redeEscolas.obras(ctx).obras.length, 0); // na cidade fictícia, só manutenção
  const t = ITA.redeEscolas.tempoIntegral();
  assert.equal(t.meta.escolasPct, 50);
  assert.equal(t.meta.alunosPct, 25);
  assert.equal(t.metaEscolasOk, t.pctEscolas >= 50);
  const d = ITA.redeEscolas.diasLetivos(ctx);
  assert.ok(d.previstos >= 200 && d.previstos <= 204, `previstos ${d.previstos}`);
  assert.equal(d.ateHoje + d.restantes, d.previstos);
  d.escolas.forEach((l) => { assert.equal(l.faltaRepor, Math.max(0, -l.saldo)); assert.ok(l.repostos <= l.perdidos); });
  // Escola fechada hoje (sem água) perde o dia.
  assert.ok(d.fechadasHoje.length > 0 && d.fechadasHoje.every((l) => l.perdas.some((p) => p.hoje)));
  // Planejar sábado letivo reduz o que falta repor.
  const alvo = d.escolas.find((l) => l.faltaRepor > 0);
  if (alvo) {
    const depois = ITA.redeEscolas.diasLetivos(ctx, { [alvo.escolaId]: { sabados: alvo.faltaRepor } }).escolas.find((l) => l.escolaId === alvo.escolaId);
    assert.equal(depois.faltaRepor, 0);
  }
});

test('risco de evasão: cada aluno com motivos, nível pelos pontos e acompanhamento guardado', () => {
  const r = ITA.redeEscolas.riscoEvasao(ctx);
  assert.ok(r.total > 20);
  r.alunos.forEach((a) => {
    assert.ok(a.fatores.length >= 2 && a.fatores.some((f) => f.id === 'faltas'));
    assert.equal(a.pontos, a.fatores.reduce((s, f) => s + f.peso, 0));
    assert.equal(a.nivel, a.pontos >= 8 ? 'alto' : 'medio');
    assert.match(a.iniciais, /^[A-Z]\. [A-Z]\.$/);
  });
  const id = r.alunos[0].id;
  const r2 = ITA.redeEscolas.riscoEvasao(ctx, { [id]: { em: 1, quem: 'Diretora' } });
  assert.equal(r2.acompanhados, 1);
  assert.equal(r2.alunos[r2.alunos.length - 1].id, id); // acompanhado vai para o fim
});

test('ficha da escola junta tudo e ordena o que pede atenção (crítico primeiro)', () => {
  for (const G of [ITA, VD]) {
    G.data.educacao.escolas.forEach((e) => {
      const f = G.redeEscolas.ficha(e.id, ctx);
      assert.equal(f.escola.id, e.id);
      assert.ok(f.lotacao && f.dias && f.merenda);
      const tons = f.atencao.map((a) => a.tom);
      assert.deepEqual([...tons], [...tons].sort((a, b) => (a === 'critico' ? 0 : 1) - (b === 'critico' ? 0 : 1)));
      f.atencao.forEach((a) => assert.ok(G.ABAS_EDUCACAO.includes(a.aba), a.aba));
    });
  }
  assert.equal(ITA.redeEscolas.ficha('nao-existe', ctx), null);
  const sem = ITA.redeEscolas.merenda(ctx).sem[0];
  assert.ok(ITA.redeEscolas.ficha(sem.escolaId, ctx).atencao.some((a) => a.aba === 'merenda' || a.aba === 'hoje'));
});

test('rota da ficha, abas novas, ofícios do MP e Maia', () => {
  const RT = carregar('data.js', 'educacao-rede.js', 'rotas.js');
  assert.deepEqual({ ...RT.lerRota('#/secretaria/educacao/escolas/esc-23238364') }, { tela: 'secretaria', area: 'educacao', aba: 'escolas', escola: 'esc-23238364' });
  assert.deepEqual({ ...RT.lerRota('#/secretaria/educacao/professores') }, { tela: 'secretaria', area: 'educacao', aba: 'professores' });
  assert.equal(RT.hashDe({ tela: 'secretaria', area: 'educacao', aba: 'escolas', escola: 'esc-23238364' }), '#/secretaria/educacao/escolas/esc-23238364');
  ['escolas', 'professores', 'merenda', 'inclusao'].forEach((a) => assert.ok(ITA.ABAS_EDUCACAO.includes(a)));
  const R = ITA.redeEducacao;
  const concurso = R.rascunharOficio(R.exemplosOficio().find((x) => x.id === 'of-mp-concurso').texto, ctx);
  assert.ok(concurso.lido.assuntos.some((a) => a.id === 'concurso'));
  assert.match(R.textoOficio(concurso), /seletivo nº 05\/2026/);
  const psi = R.rascunharOficio(R.exemplosOficio().find((x) => x.id === 'of-mp-psicologos').texto, ctx);
  assert.ok(psi.lido.assuntos.some((a) => a.id === 'psicologos'));
  assert.equal(psi.lido.orgao, 'mp');
  const pz = R.prazos(ctx);
  assert.ok(pz.some((p) => p.id === 'ano-letivo') && pz.some((p) => p.id === 'seletivo-convocacao'));
});
