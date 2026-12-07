const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Metas pactuadas, planos de ação e notas da reunião (js/pactos.js) e a meta pactuada na avaliação dos indicadores.
const ARQUIVOS = ['icones.js', 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'indicadores.js', 'pactos.js'];
const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
const DIA = 86400000;

function armazenamento() {
  const m = {};
  return { ler: (k) => (m[k] === undefined ? null : JSON.parse(m[k])), gravar: (k, v) => { m[k] = JSON.stringify(v); } };
}
function novo(A = armazenamento(), relogio = { t: new Date(2026, 10, 12, 12).getTime() }) {
  return { pc: GC.criarPactos({ armazenamento: A, agora: () => relogio.t }), relogio };
}
const ind = (id) => GC.CATALOGO_INDICADORES.find((i) => i.id === id);
const prop = (extra = {}) => Object.assign({ valor: 88, prazo: '2027-03', motivo: 'Reforma da ala B só termina em fevereiro' }, extra);

test('propor valida valor, prazo e motivo; o mesmo lado não propõe duas vezes', () => {
  const { pc } = novo();
  assert.equal(pc.propor(ind('SAU01'), prop({ valor: '' }), 'setor').motivo, 'valor');
  assert.equal(pc.propor(ind('SAU01'), prop({ prazo: '2027-13' }), 'setor').motivo, 'prazo');
  assert.equal(pc.propor(ind('SAU01'), prop({ motivo: ' ' }), 'setor').motivo, 'motivo');
  assert.equal(pc.propor(ind('SAU01'), prop(), 'outro').motivo, 'lado');
  assert.equal(pc.propor(ind('SAU01'), prop(), 'setor', 'Marina').ok, true);
  assert.equal(pc.propor(ind('SAU01'), prop(), 'setor').motivo, 'ja_proposto');
  assert.equal(pc.pendentes('prefeito').length, 1);
  assert.equal(pc.pendentes('setor', 'saude').length, 0);
});

test('negociação: contraproposta passa a bola; aceite vira meta pactuada', () => {
  const { pc } = novo();
  pc.propor(ind('SAU01'), prop({ valor: 90 }), 'setor');
  assert.equal(pc.aceitar('SAU01', 'setor').motivo, 'mesmo_lado');
  assert.equal(pc.propor(ind('SAU01'), prop({ valor: 87, motivo: 'Dá para chegar a 87 com o mutirão' }), 'prefeito').ok, true);
  assert.equal(pc.pendentes('setor', 'saude').length, 1);
  assert.equal(pc.pendentes('prefeito').length, 0);
  assert.equal(pc.aceitar('SAU01', 'setor', 'Marina').ok, true);
  const { valor, prazo, pactuadaEm, linhaBase, apurada } = pc.metaPactuada('SAU01');
  assert.deepEqual({ valor, prazo, pactuadaEm, linhaBase, apurada }, { valor: 87, prazo: '2027-03', pactuadaEm: pc.pacto('SAU01').vigente.pactuadaEm, linhaBase: null, apurada: null });
  assert.equal(pc.pacto('SAU01').historico.length, 3);
  assert.equal(pc.aceitar('SAU01', 'prefeito').motivo, 'sem_proposta');
  // Nova proposta: a pactuada continua valendo até o aceite.
  pc.propor(ind('SAU01'), prop({ valor: 85 }), 'prefeito');
  assert.equal(pc.metaPactuada('SAU01').valor, 87);
});

test('a meta pactuada vale na avaliação do indicador', () => {
  GC.pactos = GC.criarPactos();
  const ctx = GC.contextoIndicadores(GC.criarStore(GC.data));
  const antes = GC.avaliarIndicadores(ctx).find((i) => i.id === 'SAU01');
  assert.equal(antes.metaPactuada, false);
  // Meta folgada acima do valor atual (polaridade "menor": abaixo da meta está na meta).
  GC.pactos.propor(ind('SAU01'), prop({ valor: Math.ceil(antes.valorAtual) + 1 }), 'setor');
  GC.pactos.aceitar('SAU01', 'prefeito');
  const depois = GC.avaliarIndicadores(ctx).find((i) => i.id === 'SAU01');
  assert.equal(depois.metaPactuada, true);
  assert.equal(depois.metaAtual, Math.ceil(antes.valorAtual) + 1);
  assert.equal(depois.metaDoPlano, antes.metaAtual);
  assert.equal(depois.situacao, 'ok');
  assert.equal(depois.prazoPactuado, '2027-03');
  GC.pactos = GC.criarPactos();
});

test('plano de ação: causa, até 5 ações com prazo, um ativo por indicador; ações vencidas', () => {
  const { pc, relogio } = novo();
  const acoes = [{ texto: 'Abrir 6 leitos de retaguarda', prazo: '2026-11-20' }, { texto: 'Mutirão de altas', prazo: '2026-11-13' }];
  assert.equal(pc.criarPlano(ind('SAU01'), { causa: ' ', acoes }).motivo, 'causa');
  assert.equal(pc.criarPlano(ind('SAU01'), { causa: 'Gripe', acoes: [] }).motivo, 'acoes');
  assert.equal(pc.criarPlano(ind('SAU01'), { causa: 'Gripe', acoes: [{ texto: 'x', prazo: '20/11' }] }).motivo, 'prazo');
  assert.equal(pc.criarPlano(ind('SAU01'), { causa: 'Gripe', acoes: Array.from({ length: 6 }, () => ({ texto: 'x', prazo: '2026-12-01' })) }).motivo, 'muitas_acoes');
  assert.equal(pc.criarPlano(ind('SAU01'), { causa: 'Surto de gripe', acoes }, 'Marina').ok, true);
  assert.equal(pc.criarPlano(ind('SAU01'), { causa: 'x', acoes }).motivo, 'ja_tem_plano');
  assert.equal(pc.acoesVencidas('saude').length, 0);
  relogio.t += 2 * DIA; // 14/11: o mutirão (13/11) venceu
  assert.deepEqual([...pc.acoesVencidas('saude')].map((a) => a.texto), ['Mutirão de altas']);
  assert.equal(pc.marcarAcao('SAU01', 2).ok, true);
  assert.equal(pc.acoesVencidas('saude').length, 0);
  assert.equal(pc.encerrarPlano('SAU01', 'Voltou à meta').ok, true);
  assert.equal(pc.planoAtivo('SAU01'), null);
  assert.equal(pc.planos('SAU01').length, 1);
  assert.equal(pc.criarPlano(ind('SAU01'), { causa: 'De novo', acoes }).ok, true, 'novo plano depois do encerrado');
});

test('notas da reunião e duas abas no mesmo armazenamento', () => {
  const A = armazenamento();
  const relogio = { t: Date.UTC(2026, 10, 12, 12) };
  const setor = novo(A, relogio).pc;
  const prefeito = novo(A, relogio).pc;
  setor.salvarNota('saude', '  Pedir 2 médicos para a UPA  ', 'Marina');
  assert.equal(prefeito.nota('saude').texto, 'Pedir 2 médicos para a UPA');
  setor.propor(ind('SAU02'), prop(), 'setor');
  assert.equal(prefeito.aceitar('SAU02', 'prefeito').ok, true);
  assert.equal(setor.metaPactuada('SAU02').valor, 88);
});

test('quem pactua: o prefeito qualquer pasta; o secretário só a dele; o diretor de unidade não', () => {
  const G = carregar('data.js', 'data-usuarios.js', 'perfil.js');
  const setor = { id: 'setor', area: 'saude' };
  assert.equal(G.podePactuar('propor', 'saude', { id: 'prefeito' }), true);
  assert.equal(G.podePactuar('plano', 'saude', { id: 'prefeito' }), false);
  assert.equal(G.podePactuar('plano', 'saude', setor, null), true);
  assert.equal(G.podePactuar('propor', 'limpeza', setor, null), false);
  assert.equal(G.podePactuar('propor', 'saude', setor, { id: 'u-saude-d1', nivel: 'unidade' }), false);
  assert.equal(G.ladoPacto({ id: 'prefeito' }), 'prefeito');
  assert.equal(G.ladoPacto(setor), 'setor');
});

test('Maia: metas que esperam o prefeito e a pauta da reunião da pasta', () => {
  const G = carregar({ cidade: 'media' }, ...ARQUIVOS, 'reuniao.js', 'contrato.js', 'ia-roteiro.js');
  G.pactos = G.criarPactos();
  const store = G.criarStore(G.data);
  G.storeAtual = store;
  const ctx = (extra = {}) => Object.assign({ ocorrencias: store.ocorrencias(), memoria: [] }, extra);
  G.pactos.propor(G.CATALOGO_INDICADORES.find((i) => i.id === 'SAU01'), { valor: 88, prazo: '2027-03', motivo: 'Reforma' }, 'setor');
  let r = G.ia.perguntar('Como estão as metas pactuadas?', ctx());
  assert.match(r.texto, /1 meta proposta espera você: Saúde/);
  r = G.ia.perguntar('Prepare a reunião de resultados', ctx({ areasPerfil: ['saude'] }));
  assert.match(r.texto, /Pauta da reunião de resultados da Secretaria de Saúde|Nada fora do normal para a reunião/);
  assert.match(r.texto, /Meta em negociação|Nada fora/);
});
