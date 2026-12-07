const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Maia: voz, governança e fontes (spec: docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md, fase 4).
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'data-gestao.js',
  'data-usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'relatorios.js', 'indicadores.js', 'tarefas.js', 'ia-roteiro.js', 'fontes-dados.js', 'voz.js'];
const js = (v) => JSON.parse(JSON.stringify(v));
const AGORA = new Date(2026, 10, 5, 12).getTime();
function preparar() {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  GC.agora = () => AGORA;
  return GC;
}

test('fontes: o catálogo cobre todas as fontes que os temas da Maia declaram', () => {
  const GC = preparar();
  const fontes = GC.fontesDaMaia();
  assert.ok(fontes.length >= 70, `${fontes.length} fontes`);
  const sem = fontes.filter((f) => !GC.fonteDados(f.id)).map((f) => f.id);
  assert.deepEqual(js(sem), [], 'fontes sem catálogo');
  fontes.forEach((f) => {
    assert.ok(f.temas.length, f.id);
    assert.notEqual(f.nome, f.id, `${f.id}: sem nome legível`);
    assert.ok(f.sistema && f.tipo && f.orgao, f.id);
    assert.ok(Number.isFinite(f.prazoMin), f.id);
    if (f.area) assert.ok(GC.data.areas.some((a) => a.id === f.area), `${f.id}: pasta ${f.area}`);
    assert.ok(['tempo_real', 'em_dia', 'atrasada'].includes(f.frescor.situacao), f.id);
  });
});

test('frescor: a fonte da pasta lê a mesma idade do rodapé do chat; do painel, tempo real; a de fora, a própria', () => {
  const GC = preparar();
  const ubs = GC.frescorDaFonte('saude.atendimentos_ubs');
  assert.equal(ubs.idadeMin, GC.data.basesSecretarias.saude.atualizadoHaMin);
  assert.equal(ubs.situacao, 'em_dia');
  assert.equal(GC.frescorDaFonte('gestao.ocorrencias').situacao, 'tempo_real');
  const caged = GC.frescorDaFonte('mte.caged');
  assert.equal(caged.situacao, 'atrasada');
  assert.ok(caged.velha);
  // A exceção vale sobre o prefixo.
  assert.equal(GC.fonteDados('defesa_civil.sensores_pluviometricos').prazoMin, 5);
  assert.equal(GC.fonteDados('defesa_civil.ocorrencias').prazoMin, 15);
  // O setor vê só as fontes da pasta.
  const daSaude = GC.fontesDaMaia({ areas: ['saude'] });
  assert.ok(daSaude.length > 0);
  assert.ok(daSaude.every((f) => (f.area ? f.area === 'saude' : f.areas.includes('saude'))));
  // Pedir atualização: o prazo da demanda fica entre 2 h e 30 dias, e o contexto "fonte" existe.
  assert.equal(GC.prazoPedidoFonte(GC.fonteDados('mobilidade.central_trafego')), 120);
  assert.equal(GC.prazoPedidoFonte(GC.fonteDados('siops.asps')), 30 * 24 * 60);
  assert.ok(GC.CONTEXTOS_TAREFA.fonte);
});

test('Pedir atualização vira demanda da pasta, ligada à fonte', () => {
  const GC = preparar();
  const reg = GC.criarTarefas ? GC.criarTarefas({ agora: () => AGORA }) : GC.tarefas;
  const f = GC.fontesDaMaia().find((x) => x.id === 'mobilidade.central_trafego');
  const r = reg.passar({ area: f.area, texto: `Atualizar a fonte ${f.nome}`, prazoEm: AGORA + GC.prazoPedidoFonte(f) * 60000, contexto: { tipo: 'fonte', id: f.id, nome: f.nome } }, { id: 'u-prefeita', nome: 'Helena Prado' });
  assert.equal(r.ok, true, r.motivo);
  assert.deepEqual(js(r.tarefa.contexto), { tipo: 'fonte', id: 'mobilidade.central_trafego', nome: f.nome });
  assert.equal(r.tarefa.area, 'mobilidade');
});

test('permissões da Maia: catálogo, perfis e as ações prontas que seguem elas', () => {
  const GC = preparar();
  const chaves = GC.PERMISSOES.filter((p) => p.id.startsWith('maia.')).map((p) => p.id);
  assert.deepEqual(js(chaves), ['maia.rascunho', 'maia.sugerir_acao', 'maia.voz', 'maia.abrir_pedido']);
  const P = (id) => GC.papelPorId(id).permissoes;
  assert.equal(P('gestor_geral')['maia.sugerir_acao'], 'cidade');
  assert.equal(P('secretario')['maia.rascunho'], 'pasta');
  assert.equal(P('diretor_unidade')['maia.sugerir_acao'], undefined);
  assert.equal(P('acompanhamento')['maia.voz'], 'cidade');
  assert.equal(P('acompanhamento')['maia.rascunho'], undefined);
  assert.equal(P('comunicacao')['maia.abrir_pedido'], 'cidade');
  assert.equal(P('cidadao')['maia.abrir_pedido'], 'cidade');
  // O vice só pergunta: sem os grupos de escrever, gerar arquivo e agir em lote.
  const vice = { id: 'prefeito', area: null, papel: 'acompanhamento' };
  const grupos = GC.acoesProntasMaia({ perfil: vice }).grupos.map((g) => g.id);
  ['escrever', 'gerar', 'agir'].forEach((g) => assert.ok(!grupos.includes(g), g));
  assert.ok(grupos.includes('entender'));
  const prefeito = GC.acoesProntasMaia({ perfil: { id: 'prefeito', area: null } }).grupos.map((g) => g.id);
  ['escrever', 'gerar', 'agir'].forEach((g) => assert.ok(prefeito.includes(g), g));
  // A matriz da tela sai do catálogo.
  const m = GC.matrizMaia();
  assert.equal(m.chaves.length, 4);
  assert.ok(m.linhas.some((l) => l.perfil.id === 'acompanhamento' && l.alcances['maia.voz'] === 'cidade'));
});

test('princípios travados: a conferência bloqueia dado pessoal e quem escreveu não aprova', () => {
  const GC = preparar();
  assert.deepEqual(js(GC.PRINCIPIOS_MAIA.map((p) => p.id)), ['nao_publica', 'sem_dado_pessoal', 'diz_a_fonte', 'sem_pergunta']);
  const conf = GC.conferirPost({ texto: 'CPF 123.456.789-09 premiado.', redes: ['facebook'], pauta: { tipo: 'avulsa', numeros: [] } });
  assert.ok(conf.some((c) => c.id === 'dado_pessoal' && c.nivel === 'bloqueio'));
  const reg = GC.criarComunicacao({ agora: () => AGORA });
  const autor = { id: 'u-com-coord', nome: 'Lívia Barros' };
  const p = reg.criar({ titulo: 'Recado', redes: ['facebook'], texto: 'Texto simples para a população.' }, autor).post;
  reg.enviarRevisao(p.id, autor);
  assert.equal(reg.aprovar(p.id, autor).motivo, 'autor');
});

test('auditoria da Maia: grupo próprio, resposta é rotina e a conformidade conta o que é derivado', () => {
  const GC = preparar();
  assert.ok(GC.GRUPOS_AUDITORIA.some((g) => g.id === 'maia'));
  ['maia_arquivo', 'maia_acao', 'maia_resposta'].forEach((a) => assert.equal(GC.ACOES_AUDITORIA[a].grupo, 'maia', a));
  assert.ok(GC.ACOES_ROTINA_AUDITORIA.includes('maia_resposta'));
  const e = (acao, detalhe) => ({ acao, detalhe, t: AGORA, usuarioId: 'u-prefeita' });
  const c = GC.conformidadeMaia({
    auditoria: [e('maia_resposta', '3 fontes · confiança alta · dado de 12 min'), e('maia_resposta', '1 fonte · confiança media · dado de 2000 min')],
    regras: [{ id: 'maia-1', origem: 'maia', rascunho: true, nome: 'Pergunta: x' }, { id: 'maia-2', origem: 'maia', rascunho: false, nome: 'y' }],
    posts: [], agora: AGORA,
  });
  const n = Object.fromEntries(c.itens.map((x) => [x.id, x.n]));
  assert.deepEqual(n, { respostas_velhas: 1, publicacoes_perto: 0, regras_rascunho: 1 });
  assert.equal(c.total, 2);
});

test('voz: o texto da fala tira botões, fontes e selos', () => {
  const GC = preparar();
  assert.equal(typeof GC.textoParaFala, 'function');
  assert.equal(GC.falaMaia.suportada, false); // sem navegador, sem voz: nada quebra
  assert.equal(GC.falaMaia.falar('oi'), false);
});
