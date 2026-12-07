const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// A Secretaria de Educação por dentro (js/educacao-rede.js): dia de aula, ponte entre pastas, aprendizagem, busca
// ativa, dinheiro, prazos e ofícios. Itapipoca (real) e Vila Dourada (fictícia) têm de funcionar.
const ARQ = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js',
  'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'store.js'];
const ITA = carregar({ cidade: 'itapipoca', hoje: '2026-12-10' }, ...ARQ);
const VD = carregar({ cidade: 'media', hoje: '2026-12-10' }, ...ARQ);
const R = ITA.redeEducacao;

test('dia de aula: números coerentes e as ocorrências viram rota parada, desvio e escola sem água', () => {
  for (const G of [ITA, VD]) {
    const d = G.redeEducacao.dia();
    assert.equal(d.escolas, G.data.educacao.escolas.length);
    assert.equal(d.rotas.total, d.rotas.noHorario + d.rotas.atrasadas + d.rotas.desvio + d.rotas.paradas);
    assert.equal(d.comProblema + d.semProblema, d.escolas);
    assert.ok(d.alunosSemAula > 0 && d.alunosSemAula < d.alunos);
    assert.ok(d.frequencia.hoje > 80 && d.frequencia.hoje <= 100);
    assert.equal(d.professores.faltas, d.professores.cobertas + d.professores.semCobertura);
    assert.ok(d.avisos.length > 0 && d.avisos.every((a) => /^\d\d:\d\d$/.test(a.hora)));
    assert.ok(d.rotas.lista.every((rt) => G.data.educacao.escolas.some((e) => e.id === rt.escolaId)));
  }
  const d = R.dia();
  const parada = d.rotas.lista.find((rt) => rt.situacao === 'parada');
  assert.equal(parada.ocorrenciaId, 'it-04');
  assert.equal(parada.escola, 'EEB Menino Deus'); // a comunidade "Mocambo de Cima" do endereço do Censo
  assert.ok(d.estrutura.some((s) => s.escola === 'EEB de Mulatão' && s.ocorrenciaId === 'it-07'));
  assert.ok(d.estrutura.some((s) => s.escola === 'EEB Raquel de Queiroz'));
});

test('o mesmo dia mostra os mesmos números; outro dia, outras faltas', () => {
  const a = R.dia();
  const b = R.dia();
  assert.equal(a.alunosSemAula, b.alunosSemAula);
  assert.deepEqual(a.professores.escolas.map((x) => x.escolaId), b.professores.escolas.map((x) => x.escolaId));
  const outro = R.dia({ hoje: '2026-12-09' });
  assert.notDeepEqual(outro.professores.escolas.map((x) => x.escolaId), a.professores.escolas.map((x) => x.escolaId));
  // Fim de semana: mostra a sexta e avisa que não é dia letivo.
  const sab = R.dia({ hoje: '2026-12-12' });
  assert.equal(sab.ref.letivo, false);
  assert.equal(sab.ref.iso, '2026-12-11');
});

test('ponte entre pastas: a estrada da Infraestrutura tira alunos da rota; rua da cidade não liga a escola por nome de gente', () => {
  const p = R.ponte();
  const calugi = p.find((x) => x.ocorrenciaId === 'it-06');
  assert.ok(calugi, 'estrada Calugi–Macaco');
  assert.equal(p[0].tipo, 'estrada');
  assert.ok(calugi.escolas.some((e) => e.nome === 'EEB Josefa Pereira de Sousa'));
  assert.ok(calugi.escolas.some((e) => e.nome === 'EEB Luzia Rola Teixeira'));
  assert.equal(calugi.escolas.length, 3); // o alerta diz "3 escolas"
  assert.ok(calugi.alunos > 0 && calugi.marcadaPelaPasta);
  // A passagem molhada do Livramento não marcou a Educação; a comunidade da escola liga as duas.
  const liv = p.find((x) => x.ocorrenciaId === 'it-20');
  assert.ok(liv && !liv.marcadaPelaPasta && liv.escolas[0].nome === 'EEB Filomena Lopes de Sousa');
  // "Buracos na Rua Cristo Redentor" (sede) não pega escola nenhuma.
  assert.ok(!p.some((x) => x.ocorrenciaId === 'it-14'));
  // O detalhe do alerta (js/gaveta.js) usa o mesmo cálculo; alerta da própria Educação não tem bloco.
  const it06 = ITA.data.ocorrencias.find((o) => o.id === 'it-06');
  assert.equal(R.impactoNaEducacao(it06).alunos, calugi.alunos);
  assert.equal(R.impactoNaEducacao(ITA.data.ocorrencias.find((o) => o.id === 'it-04')), null);
  // Resolvida, sai da ponte.
  const resolvidas = ITA.data.ocorrencias.map((o) => (o.id === 'it-06' ? Object.assign({}, o, { status: 'resolvida' }) : o));
  assert.ok(!R.ponte({ ocorrencias: resolvidas }).some((x) => x.ocorrenciaId === 'it-06'));
});

test('aprendizagem: três avaliações que sobem, níveis que somam 100 e a lista do que visitar', () => {
  for (const G of [ITA, VD]) {
    const a = G.redeEducacao.aprendizagem();
    assert.ok(a.escolas.length > 0);
    assert.ok(a.rodadas[0].pct < a.rodadas[1].pct && a.rodadas[1].pct < a.rodadas[2].pct);
    assert.equal(a.rodadas[2].pct, a.alfabetizadosPct);
    for (const x of a.escolas) assert.equal(Object.values(x.niveis).reduce((s, n) => s + n, 0), 100, x.escola);
    assert.ok(a.visitar.length <= 6 && a.visitar.every((x) => x.situacao !== 'ok' && x.porque));
  }
  const a = R.aprendizagem();
  assert.equal(a.real.alfabetizacao.pct, 88.96);
  assert.ok(Math.abs(a.alfabetizadosPct - 89.5) < 1.5, 'a rede perto do dado oficial');
  assert.equal(VD.redeEducacao.aprendizagem().real, null);
});

test('busca ativa: só código e iniciais, etapa pelas faltas e a mudança de etapa guardada', () => {
  const b = R.buscaAtiva();
  assert.ok(b.casos.length > 20);
  assert.equal(b.abertos + b.voltaram, b.casos.length);
  for (const c of b.casos) {
    assert.match(c.id, /^BA-\d{4}$/);
    assert.match(c.iniciais, /^[A-Z]\. [A-Z]\.$/);
    assert.ok(!('nome' in c));
    assert.ok(R.FASES_BUSCA.some((f) => f.id === c.fase));
  }
  const c = b.casos.find((x) => x.fase === 'escola');
  const r = R.moverCaso({}, c.id, 'cras', { nota: 'mãe não atende', quem: 'Secretária', agora: 1 });
  assert.ok(r.ok);
  const depois = R.buscaAtiva({}, r.overrides);
  assert.equal(depois.casos.find((x) => x.id === c.id).fase, 'cras');
  assert.equal(depois.fases.find((f) => f.id === 'cras').n, b.fases.find((f) => f.id === 'cras').n + 1);
  assert.equal(R.moverCaso({}, c.id, 'sumiu').ok, false);
  assert.equal(R.moverCaso({}, 'BA-0001', 'cras').ok, false);
});

test('dinheiro em jogo: os números oficiais de Itapipoca e a estimativa do ICMS', () => {
  const m = R.dinheiro();
  assert.equal(m.real, true);
  assert.equal(m.vaar.valor, 20000000);
  assert.equal(m.vaar.posicaoCE, 3);
  assert.equal(m.vaar.condicoes.length, 5);
  assert.deepEqual({ ...m.icms.pesos }, { vaf: 65, educacao: 18, saude: 15, ambiente: 2 });
  assert.ok(m.icms.anoEstimado > 3e6 && m.icms.anoEstimado < 5e6, `ICMS da educação ${m.icms.anoEstimado}`);
  assert.ok(m.icms.participacao < m.icms.media, 'abaixo da média do Estado no IQE');
  assert.ok(m.icms.ganhoMedia > 0);
  assert.equal(m.total, m.vaar.valor + m.icms.anoEstimado);
  const p = m.vaar.participacao;
  assert.ok(p.rede >= 80, 'a rede passa dos 80%');
  assert.ok(p.abaixo80.every((x) => x.pct < 80));
  // Cidade fictícia: valores de exemplo, sem fonte.
  const f = VD.redeEducacao.dinheiro();
  assert.equal(f.real, false);
  assert.equal(f.vaar.fonte, null);
});

test('prazos: ordem pela data, datas oficiais com fonte e a contagem de dias', () => {
  const ps = R.prazos();
  const comData = ps.filter((p) => p.data);
  assert.deepEqual([...comData.map((p) => p.data)], [...comData.map((p) => p.data)].sort());
  assert.ok(ps.filter((p) => p.real).every((p) => p.fonte));
  const censo = ps.find((p) => p.id === 'censo-final');
  assert.equal(censo.data, '2026-12-11');
  assert.equal(censo.dias, 1); // de 10/12 para 11/12
  assert.equal(ps.find((p) => p.id === 'siope').data, '2027-01-30');
  assert.equal(ps.find((p) => p.id === 'censo-2etapa').ate, '2027-03-12');
});

test('ofícios: lê órgão, número, prazo e assunto e responde com os números da rede', () => {
  const ex = R.exemplosOficio();
  const mp = R.lerOficio(ex.find((x) => x.id === 'of-mp-vaar').texto);
  assert.equal(mp.orgao, 'mp');
  assert.equal(mp.numero, '112/2026');
  assert.equal(mp.prazoDias, 10);
  assert.ok(mp.uteis);
  assert.ok(mp.assuntos.some((a) => a.id === 'vaar'));
  // O nome do conselho do Fundeb não é assunto: o CACS pedindo veículos é sobre transporte.
  const cacs = R.lerOficio(ex.find((x) => x.id === 'of-cacs-transporte').texto);
  assert.equal(cacs.orgao, 'cacs');
  assert.deepEqual([...cacs.assuntos.map((a) => a.id)], ['transporte']);
  for (const o of ex) {
    const r = R.rascunharOficio(o.texto);
    const t = R.textoOficio(r, { data: '2026-12-10' });
    assert.ok(r.paragrafos.length > 0, o.id);
    assert.ok(r.conferir.length > 0, `${o.id}: o que é simulado vai para "conferir"`);
    assert.match(t, /Itapipoca, 10 de dezembro de 2026\./);
    assert.doesNotMatch(t, /undefined|NaN|outrossim|no tocante/i, o.id);
  }
  const ct = R.rascunharOficio(ex.find((x) => x.id === 'of-ct-frequencia').texto);
  assert.ok(ct.paragrafos.some((p) => p.includes('BA-1004')));
  const camara = R.rascunharOficio(ex.find((x) => x.id === 'of-camara-calugi').texto);
  assert.ok(camara.paragrafos.some((p) => p.includes('Calugi–Macaco')));
  // Texto colado sem assunto conhecido: resposta geral, sem quebrar.
  const geral = R.rascunharOficio('Solicito informações gerais sobre a rede.');
  assert.equal(geral.lido.assuntos[0].id, 'geral');
});

test('rota #/secretaria/educacao/<aba> vai e volta; a aba de abrir não vai para o endereço', () => {
  const G = carregar('data.js', 'educacao-rede.js', 'rotas.js');
  assert.deepEqual({ ...G.lerRota('#/secretaria/educacao/busca') }, { tela: 'secretaria', area: 'educacao', aba: 'busca' });
  assert.deepEqual({ ...G.lerRota('#/secretaria/educacao') }, { tela: 'secretaria', area: 'educacao' });
  assert.deepEqual({ ...G.lerRota('#/secretaria/educacao/hoje') }, { tela: 'secretaria', area: 'educacao' });
  assert.deepEqual({ ...G.lerRota('#/secretaria/educacao/inventada') }, { tela: 'secretaria', area: 'educacao' });
  assert.deepEqual({ ...G.lerRota('#/secretaria/saude/busca') }, { tela: 'secretaria', area: 'saude' });
  for (const aba of G.ABAS_EDUCACAO.slice(1)) assert.equal(G.hashDe({ tela: 'secretaria', area: 'educacao', aba }), `#/secretaria/educacao/${aba}`);
  assert.equal(G.hashDe({ tela: 'secretaria', area: 'educacao', aba: 'hoje' }), '#/secretaria/educacao');
});

test('Itapipoca: a Visão geral da Educação mostra escolas de verdade', () => {
  const ed = ITA.data.secretarias.educacao;
  const nomes = new Set(ITA.data.educacao.escolas.map((e) => e.nome));
  assert.ok(ed.unidades.every((u) => nomes.has(u.nome)));
  assert.equal(ed.indicadores.length, 3);
  assert.match(ed.indicadores[0].variacao, /88,96%/);
});
