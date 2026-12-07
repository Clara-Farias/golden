const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Eixos do plano de governo (spec: docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md, fase 2).
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-entregas.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'perfil.js', 'store.js', 'relatorios.js', 'rotas.js', 'indicadores.js', 'metas-governo.js', 'eixos-governo.js', 'data-gestao.js', 'desfazer.js'];
const js = (v) => JSON.parse(JSON.stringify(v)); // arrays do vm são de outro realm
const AGORA = new Date(2026, 10, 12, 12).getTime();
function preparar(opcoes = {}) {
  const GC = carregar(Object.assign({ cidade: 'media' }, opcoes), ...ARQUIVOS);
  GC.agora = () => AGORA;
  return GC;
}
// Um registro com armazenamento num objeto, como o localStorage (para o "Desfazer").
function comArmazenamento(GC) {
  const caixa = {};
  const reg = GC.criarEixosGoverno({ armazenamento: { ler: () => (caixa.v ? JSON.parse(caixa.v) : null), gravar: (o) => { caixa.v = JSON.stringify(o); } } });
  return { reg, caixa };
}
const rascunho = (reg) => reg.lista().map((e) => ({ id: e.id, nome: e.nome, objetivo: e.objetivo, icone: e.icone, areas: e.areas.slice(), metas: e.metas.slice() }));

test('de fábrica: quatro eixos, cada pasta da cidade em um eixo só, e todas com eixo', () => {
  for (const cidade of ['pequena', 'media', 'grande']) {
    const GC = preparar({ cidade });
    const eixos = GC.eixosGoverno.lista();
    assert.equal(eixos.length, 4, cidade);
    const todas = eixos.flatMap((e) => e.areas);
    assert.equal(new Set(todas).size, todas.length, `${cidade}: pasta em dois eixos`);
    assert.deepEqual(js(GC.eixosGoverno.semEixo()), [], cidade);
    GC.data.areas.forEach((a) => assert.ok(GC.eixosGoverno.doArea(a.id), `${cidade}: ${a.id} sem eixo`));
  }
});

test('uma pasta em um eixo só: salvar com a pasta em dois eixos é recusado, e nada muda', () => {
  const GC = preparar();
  const r = rascunho(GC.eixosGoverno);
  r[0].areas.push('educacao');
  const res = GC.eixosGoverno.salvarTodos(r);
  assert.equal(res.ok, false);
  assert.equal(res.motivo, 'pasta_repetida');
  assert.equal(GC.eixosGoverno.doArea('educacao').id, 'educacao');
  assert.equal(GC.eixosGoverno.mudado(), false);
  assert.equal(GC.eixosGoverno.salvarTodos([]).motivo, 'nenhum');
  assert.equal(GC.eixosGoverno.salvarTodos([{ nome: ' ', areas: [] }]).motivo, 'nome');
  assert.equal(GC.eixosGoverno.salvarTodos([{ nome: 'A', areas: ['saude'] }, { nome: 'a', areas: [] }]).motivo, 'nome_repetido');
  assert.equal(GC.eixosGoverno.salvarTodos(rascunho(GC.eixosGoverno)).motivo, 'sem_mudanca');
});

test('a média do eixo bate com a lista de compromissos (concluído vale 100) e a cor segue os limites do compromisso', () => {
  const GC = preparar();
  const metas = GC.metasGoverno.lista();
  const resumos = GC.eixosComResumo(metas);
  assert.equal(resumos.reduce((s, r) => s + r.total, 0), metas.length, 'todo compromisso cai em um eixo');
  const L = GC.LIMITES_META_GOVERNO;
  assert.deepEqual(js(L), { criticoPp: 40, atencaoPp: 15 });
  for (const r of resumos) {
    const doEixo = metas.filter((m) => GC.eixosGoverno.daMeta(m).id === r.eixo.id);
    assert.deepEqual(js(r.metas.map((m) => m.id)), js(doEixo.map((m) => m.id)), r.nome);
    const media = (f) => Math.round(doEixo.reduce((s, m) => s + f(m), 0) / doEixo.length);
    assert.equal(r.feitoPct, media((m) => (m.status === 'concluida' ? 100 : m.progressoPct)), r.nome);
    assert.equal(r.esperadoPct, media((m) => (m.status === 'concluida' ? 100 : m.esperadoPct)), r.nome);
    const atras = r.esperadoPct - r.feitoPct;
    const esperado = doEixo.every((m) => m.status === 'concluida') ? 'concluida' : atras > L.criticoPp ? 'critico' : atras > L.atencaoPp ? 'atencao' : 'em_dia';
    assert.equal(r.status, esperado, r.nome);
    // O dinheiro é o mesmo da execução do orçamento das pastas do eixo.
    const c = GC.orcamento.execucao({ areas: [...new Set(doEixo.map((m) => m.area))] }).cidade;
    assert.equal(r.dinheiro.pagoPct, c.pagoPct, r.nome);
  }
});

test('pasta fora de todo eixo cai em "Outros compromissos"; eixo criado ganha id e entra na lista', () => {
  const GC = preparar();
  const r = rascunho(GC.eixosGoverno).filter((e) => e.id !== 'funciona');
  r.push({ id: null, nome: 'Cidade limpa', objetivo: 'Coleta e ecopontos', icone: 'leaf', areas: ['limpeza'] });
  const res = GC.eixosGoverno.salvarTodos(r);
  assert.equal(res.ok, true);
  assert.deepEqual(js(res.mudou.criados), ['Cidade limpa']);
  assert.deepEqual(js(res.mudou.removidos), ['Cidade que funciona']);
  assert.equal(GC.eixosGoverno.doArea('limpeza').nome, 'Cidade limpa');
  assert.deepEqual(js(GC.eixosGoverno.semEixo()).sort(), ['infraestrutura', 'mobilidade']);
  const resumos = GC.eixosComResumo(GC.metasGoverno.lista());
  const outros = resumos.find((x) => x.eixo.id === '-');
  assert.ok(outros, 'grupo Outros compromissos');
  assert.equal(outros.total, 6);
  assert.equal(GC.eixosGoverno.restaurar().ok, true);
  assert.equal(GC.eixosGoverno.lista().length, 4);
});

test('Desfazer: a foto da chave volta os eixos de antes', () => {
  const GC = preparar();
  const { reg, caixa } = comArmazenamento(GC);
  const desf = GC.criarDesfazer({
    armazenamento: { ler: (k) => (k === 'eixos' ? caixa.v || null : null), gravar: (k, v) => { if (k === 'eixos') { if (v == null) delete caixa.v; else caixa.v = v; } } },
    chaves: () => ['eixos'],
    recarregar: () => reg.recarregar(),
  });
  const foto = desf.fotografar({ store: null, ocorrencias: [] });
  const r = rascunho(reg);
  r[0].nome = 'Saúde perto de casa';
  assert.equal(reg.salvarTodos(r).ok, true);
  foto.fixar();
  desf.registrar({ rotulo: 'Eixos do plano salvos', foto });
  assert.equal(reg.buscar('pessoas').nome, 'Saúde perto de casa');
  assert.equal(desf.desfazer().ok, true);
  assert.equal(reg.buscar('pessoas').nome, 'Cuidar das pessoas');
  assert.equal(reg.mudado(), false);
});

test('relatório do plano: um tipo novo, uma seção por eixo, só a situação de hoje', () => {
  const GC = preparar();
  const store = GC.criarStore(GC.data);
  const rel = GC.montarRelatorio(store, { tipo: 'plano', alvo: '-', periodo: '30' });
  assert.deepEqual(js(rel.kpis.map((k) => k.id)), ['compromissos', 'criticos', 'atencao', 'em-dia', 'concluidos']);
  assert.deepEqual(js(rel.secoes.map((s) => s.id)), ['eixos', 'eixo-pessoas', 'eixo-educacao', 'eixo-segura', 'eixo-funciona']);
  const metas = GC.metasGoverno.lista();
  assert.equal(rel.kpis[0].valor, String(metas.length));
  assert.equal(rel.kpis[1].valor, String(metas.filter((m) => m.status === 'critico').length));
  assert.match(rel.periodo.rotulo, /^Situação em 05\/11\/2026$/);
  const sau = GC.montarRelatorio(store, { tipo: 'plano', alvo: 'saude', periodo: '30' });
  assert.deepEqual(js(sau.secoes.map((s) => s.id)), ['compromissos']);
  assert.equal(sau.secoes[0].linhas.length, metas.filter((m) => m.area === 'saude').length);
  // A rota: secretaria ou a cidade; período, gravidade e mês anterior não se aplicam.
  assert.deepEqual(js(GC.lerRota('#/relatorios/plano/saude/90/grav:critica/cmp')), { tela: 'relatorios', tipo: 'plano', alvo: 'saude', periodo: '30' });
  assert.equal(GC.lerRota('#/relatorios/plano/nao-existe/30').alvo, '-');
  assert.equal(GC.hashDe(GC.lerRota('#/relatorios/plano/-/30/sem:eixos')), '#/relatorios/plano/-/30/sem:eixos');
});

test('uma secretaria em mais de um eixo: o compromisso avulso vai para o eixo que o cita, e os outros da pasta ficam no padrão', () => {
  const GC = preparar();
  const metas = GC.metasGoverno.lista();
  const daSaude = metas.filter((m) => m.area === 'saude');
  assert.ok(daSaude.length >= 2, 'a Saúde precisa de dois compromissos para o teste');
  const avulso = daSaude[0];
  const r = rascunho(GC.eixosGoverno);
  r.find((e) => e.id === 'funciona').metas.push(avulso.id);
  assert.equal(GC.eixosGoverno.salvarTodos(r).ok, true);
  assert.equal(GC.eixosGoverno.daMeta(avulso).id, 'funciona');
  assert.equal(GC.eixosGoverno.daMeta(daSaude[1]).id, 'pessoas');
  const resumos = GC.eixosComResumo(GC.metasGoverno.lista());
  assert.equal(resumos.reduce((s, x) => s + x.total, 0), metas.length, 'cada compromisso conta uma vez');
  const funciona = resumos.find((x) => x.eixo.id === 'funciona');
  assert.ok(funciona.metas.some((m) => m.id === avulso.id));
  assert.ok(funciona.areas.includes('saude'), 'a verba do eixo passa a contar a Saúde');
  assert.equal(resumos.find((x) => x.eixo.id === 'pessoas').total, daSaude.length - 1);
});

test('avulso: num eixo só, compromisso que não existe sai, e o que já é da pasta do eixo não fica avulso', () => {
  const GC = preparar();
  const id = GC.metasGoverno.lista().find((m) => m.area === 'saude').id;
  const r = rascunho(GC.eixosGoverno);
  r.find((e) => e.id === 'funciona').metas.push(id);
  r.find((e) => e.id === 'segura').metas.push(id);
  const dois = GC.eixosGoverno.salvarTodos(r);
  assert.equal(dois.ok, false);
  assert.equal(dois.motivo, 'meta_repetida');
  const v = GC.eixosGoverno.validar(rascunho(GC.eixosGoverno).map((e) => (e.id === 'pessoas' ? Object.assign(e, { metas: [id, 'nao-existe'] }) : e)));
  assert.equal(v.ok, true);
  assert.deepEqual(js(v.eixos.find((e) => e.id === 'pessoas').metas), [], 'da própria pasta e inexistente saem');
});

test('o secretário vê os eixos em que a pasta tem compromisso: números do plano inteiro e a parte da pasta', () => {
  const GC = preparar();
  const metas = GC.metasGoverno.lista();
  const avulso = metas.find((m) => m.area === 'saude');
  const r = rascunho(GC.eixosGoverno);
  r.find((e) => e.id === 'funciona').metas.push(avulso.id);
  GC.eixosGoverno.salvarTodos(r);
  const geral = GC.eixosComResumo(metas);
  const daSaude = GC.eixosComResumo(metas, { areas: ['saude'] });
  assert.deepEqual(js(daSaude.map((x) => x.eixo.id)), ['pessoas', 'funciona']);
  daSaude.forEach((x) => {
    const g = geral.find((y) => y.eixo.id === x.eixo.id);
    assert.equal(x.feitoPct, g.feitoPct, 'o número do eixo é o do plano inteiro');
    assert.ok(x.daPasta.metas.every((m) => m.area === 'saude'));
  });
  assert.equal(daSaude.find((x) => x.eixo.id === 'funciona').daPasta.total, 1);
});
