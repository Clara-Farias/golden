const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Perfil "só acompanha" e o modo resumido no Jeito de usar (spec:
// docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md, fase 3).
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'data-gestao.js',
  'data-usuarios.js', 'usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'uso.js', 'resumo-telas.js', 'resumo-dia.js', 'indicadores.js', 'metas-governo.js', 'eixos-governo.js'];
const js = (v) => JSON.parse(JSON.stringify(v));
function preparar() {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  GC.agora = () => new Date(2026, 10, 5, 10).getTime();
  return GC;
}
const usuario = (GC, filtro) => GC.data.usuarios.find(filtro);

test('detalhe: completo de fábrica, resumido para o diretor de unidade, e passa pelos níveis', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 1 });
  const prefeita = usuario(GC, (u) => u.perfil === 'prefeito' && !u.papel);
  const diretor = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) === 'unidade');
  assert.equal(uso.vale(prefeita).detalhe, 'completo');
  assert.equal(uso.vale(diretor).detalhe, 'resumido');
  assert.equal(uso.vale(diretor).origem.detalhe, 'fabrica');
  uso.salvarPadrao('prefeitura', null, { detalhe: 'resumido' });
  assert.equal(uso.vale(prefeita).detalhe, 'resumido');
  assert.equal(uso.vale(prefeita).origem.detalhe, 'prefeitura');
  uso.salvarPessoal(prefeita, { detalhe: 'completo' });
  assert.equal(uso.vale(prefeita).detalhe, 'completo');
  assert.equal(uso.vale(prefeita).origem.detalhe, 'pessoal');
  // Valor inválido não entra.
  uso.salvarPessoal(prefeita, { detalhe: 'enorme' });
  assert.equal(uso.vale(prefeita).detalhe, 'resumido');
});

test('a trava do perfil vence o nível pessoal; os blocos guardam só os que voltam', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 1 });
  const vice = usuario(GC, (u) => u.papel === 'acompanhamento');
  assert.ok(vice, 'o vice-prefeito de demonstração existe');
  assert.equal(vice.nome, 'Otávio Lins');
  uso.salvarPessoal(vice, { detalhe: 'completo' });
  const v = uso.vale(vice);
  assert.equal(v.detalhe, 'resumido');
  assert.equal(v.origem.detalhe, 'trava');
  assert.deepEqual(js(v.travas), { detalhe: 'resumido' });
  uso.salvarBloco(vice, 'secretaria', 'evolucao', true);
  uso.salvarBloco(vice, 'secretaria', 'unidades', true);
  uso.salvarBloco(vice, 'secretaria', 'unidades', false);
  assert.deepEqual(js(uso.vale(vice).blocos), { secretaria: { evolucao: true } });
  const ocultos = js(GC.blocosOcultos('secretaria', uso.vale(vice)).map((b) => b.id));
  assert.deepEqual(ocultos, ['unidades', 'equipes', 'pactuadas']);
  assert.equal(GC.textoBlocosOcultos(GC.blocosOcultos('secretaria', uso.vale(vice))), 'unidades, equipes agora e metas pactuadas');
  // No completo nada some.
  assert.deepEqual(js(GC.blocosOcultos('secretaria', { detalhe: 'completo' })), []);
  uso.salvarBloco(vice, 'secretaria', 'evolucao', false);
  assert.equal(uso.pessoal(vice).blocos, undefined);
});

test('perfil Acompanhamento: vê a cidade, só segue ocorrências, não cobra nem age', () => {
  const GC = preparar();
  const papel = GC.papelPorId('acompanhamento');
  assert.equal(papel.visao, 'cidade');
  assert.deepEqual(js(papel.travas), { detalhe: 'resumido' });
  assert.deepEqual(Object.keys(papel.permissoes).sort(), ['acompanhar.seguir', 'aparencia.pessoal', 'maia.voz']);
  const vice = usuario(GC, (u) => u.papel === 'acompanhamento');
  const perfil = { id: 'prefeito', area: null, papel: 'acompanhamento' };
  const q = { perfil, usuario: vice };
  assert.equal(GC.visaoDe(perfil, vice), 'cidade');
  assert.equal(GC.pode('acompanhar.seguir', null, q), true);
  for (const k of ['cobranca.recobrar', 'acompanhar.delegar', 'ocorrencia.priorizar', 'tarefa.passar', 'crise.abrir', 'meta_governo.editar', 'usuarios.gerir']) {
    assert.equal(GC.pode(k, null, q), false, k);
  }
  // O perfil do sistema no catálogo de fábrica leva a trava (é o que "Voltar ao padrão" devolve).
  assert.deepEqual(js(GC.PERFIS_FABRICA.acompanhamento.travas), { detalhe: 'resumido' });
  assert.deepEqual(js(GC.PERFIS_FABRICA.gestor_geral.travas), {});
});

test('perfis de acesso: a trava se edita, mas não em quem gerencia usuários ou perfis', () => {
  const GC = preparar();
  const reg = GC.criarPerfisAcesso({});
  const autor = usuario(GC, (u) => u.perfil === 'prefeito' && !u.papel);
  const r = reg.editar('gestor_geral', { travas: { detalhe: 'resumido' } }, autor);
  assert.equal(r.ok, false);
  assert.ok(r.erros.travas);
  // O secretário gerencia os usuários da pasta: também não pode ser travado.
  assert.equal(reg.editar('secretario', { travas: { detalhe: 'resumido' } }, autor).ok, false);
  // O Acompanhamento: tira a trava, e Voltar ao padrão devolve.
  const ac = reg.editar('acompanhamento', { travas: {} }, autor);
  assert.equal(ac.ok, true);
  assert.ok(ac.mudou.includes('travas'));
  assert.deepEqual(js(GC.papelPorId('acompanhamento').travas), {});
  assert.equal(reg.restaurar('acompanhamento', autor).ok, true);
  assert.deepEqual(js(GC.papelPorId('acompanhamento').travas), { detalhe: 'resumido' });
  // Um perfil criado a partir do Acompanhamento nasce travado.
  const novo = reg.criar({ nome: 'Conselho', visao: 'cidade', base: 'acompanhamento', permissoes: { 'acompanhar.seguir': 'cidade' } }, autor);
  assert.equal(novo.ok, true);
  assert.deepEqual(js(novo.perfil.travas), { detalhe: 'resumido' });
});

test('manchete do dia: urgência alta, fora do prazo e onde se concentram os atrasos', () => {
  const GC = preparar();
  assert.deepEqual(js(GC.mancheteDoDia(null)), { manchete: null, sub: null });
  assert.equal(GC.mancheteDoDia([]).manchete, 'Nenhuma ocorrência aberta');
  const store = GC.criarStore(GC.data);
  const abertas = store.ocorrencias();
  const m = GC.mancheteDoDia(abertas);
  const altas = abertas.filter((o) => o.severidade === 'critica').length;
  const fora = abertas.filter(GC.estourada).length;
  assert.match(m.manchete, new RegExp(`^${altas} ocorrências? de urgência alta, ${fora ? `${fora} fora do prazo` : 'nenhuma fora do prazo'}$`));
  if (fora) assert.match(m.sub, /concentra|Todas na/);
});

test('Resumo do dia no resumido: a linha do plano por eixo e a do orçamento, com os números das telas', () => {
  const GC = preparar();
  const plano = GC.eixosComResumo(GC.metasGoverno.lista());
  const orcamento = GC.orcamento.execucao({}).cidade;
  const r = GC.resumoDoDia({ resumido: true, plano, orcamento, abertas: [], agora: GC.agora() });
  assert.deepEqual(js(r.linhas.map((l) => l.tipo)), ['plano', 'orcamento']);
  const atras = plano.filter((x) => x.status === 'critico' || x.status === 'atencao').sort((a, b) => b.atrasoPp - a.atrasoPp)[0];
  assert.match(r.linhas[0].texto, new RegExp(`^${atras.eixo.nome} é o eixo mais atrás: ${atras.feitoPct}% feito`));
  assert.match(r.linhas[1].texto, new RegExp(`^${String(orcamento.liquidadoPct).replace('.', ',')}% executado`));
  // Fora do resumido, nada de linhas.
  assert.deepEqual(js(GC.resumoDoDia({ plano, orcamento, agora: GC.agora() }).linhas), []);
});

test('blocos das telas: ids únicos, nome e seletor em cada um', () => {
  const GC = preparar();
  for (const [tela, def] of Object.entries(GC.BLOCOS_TELAS)) {
    assert.ok(def.nome, tela);
    const ids = def.blocos.map((b) => b.id);
    assert.equal(new Set(ids).size, ids.length, tela);
    def.blocos.forEach((b) => { assert.ok(b.nome && b.seletor, `${tela}.${b.id}`); assert.match(b.id, /^[a-z0-9_-]+$/); });
  }
});
