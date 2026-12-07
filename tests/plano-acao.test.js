const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Plano de ação completo (spec: docs/specs/2026-11-12-vila-dourada-plano-de-acao-design.md): responsável, evidência,
// edição, cobrança leve do prefeito, efeito do plano, permissões, caixa, pauta e Maia.
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'perfil.js', 'store.js', 'indicadores.js', 'pactos.js', 'reuniao.js', 'caixa-entrada.js'];
const DIA = 86400000;
const AGORA = new Date(2026, 10, 12, 12).getTime(); // 12/11/2026
const js = (v) => JSON.parse(JSON.stringify(v)); // arrays do vm são de outro realm
const FOTO = `data:image/jpeg;base64,${'A'.repeat(400)}`;

function preparar(extra = []) {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS, ...extra);
  const relogio = { t: AGORA };
  GC.agora = () => relogio.t;
  GC.pactos = GC.criarPactos({ agora: () => relogio.t });
  return { GC, relogio };
}
const ficha = (GC, id) => GC.CATALOGO_INDICADORES.find((i) => i.id === id);
const DIRETOR = 'u-saude-d1';
// Plano da Saúde no SAU01: ação 1 do diretor (vence 10/11, já atrasada), ação 2 do secretário (vence 20/11).
function plano(GC) {
  return GC.pactos.criarPlano(ficha(GC, 'SAU01'), {
    causa: 'Surto de gripe', valorInicial: 90,
    acoes: [{ texto: 'Abrir 6 leitos de retaguarda', prazo: '2026-11-10', responsavel: DIRETOR }, { texto: 'Mutirão de altas', prazo: '2026-11-20' }],
  }, 'Secretária');
}

test('plano com responsável e valor inicial; ações antigas sem os campos novos continuam valendo', () => {
  const { GC } = preparar();
  const r = plano(GC);
  assert.equal(r.ok, true);
  assert.equal(r.plano.valorInicial, 90);
  assert.deepEqual(js(r.plano.acoes.map((a) => [a.responsavel, a.feita, a.cobrancas.length])), [[DIRETOR, false, 0], [null, false, 0]]);
  // Plano gravado antes da fase 2 (sem responsavel nem cobrancas): cobrar e marcar funcionam.
  const A = { m: {}, ler(k) { return this.m[k] ? JSON.parse(this.m[k]) : null; }, gravar(k, v) { this.m[k] = JSON.stringify(v); } };
  A.gravar('gc.pactos', { pactos: {}, notas: {}, planos: { SAU02: [{ id: 'pl-SAU02-1', indicadorId: 'SAU02', area: 'saude', causa: 'x', estado: 'ativo', em: 0, acoes: [{ id: 1, texto: 'Velha', prazo: '2026-11-01', feita: false, feitaEm: null }] }] } });
  const pc = GC.criarPactos({ armazenamento: A, agora: () => AGORA });
  assert.equal(pc.cobrarAcao('SAU02', 1, 'Prefeita').ok, true);
  assert.equal(pc.acoesCobradas('saude').length, 1);
  assert.equal(GC.nomeResponsavelPlano(pc.acao('SAU02', 1), 'saude'), GC.usuarioDoPerfil({ id: 'setor', area: 'saude' }).nome);
});

test('ação feita: quem, quando e evidência (texto e foto opcionais); foto grande recusada; desfazer limpa', () => {
  const { GC } = preparar();
  plano(GC);
  assert.equal(GC.pactos.marcarAcao('SAU01', 2, true, { quem: 'Ana', evidencia: { foto: 'data:image/png;base64,' + 'A'.repeat(500000) } }).motivo, 'foto_grande');
  const r = GC.pactos.marcarAcao('SAU01', 2, true, { quem: 'Ana', evidencia: { texto: ' 14 altas no sábado ', foto: FOTO } });
  assert.equal(r.ok, true);
  assert.equal(r.acao.feitaPor, 'Ana');
  assert.equal(r.acao.feitaEm, AGORA);
  assert.deepEqual(js(r.acao.evidencia), { texto: '14 altas no sábado', foto: FOTO });
  const sem = GC.pactos.marcarAcao('SAU01', 1, true, { quem: 'Davi' });
  assert.equal(sem.acao.evidencia, null, 'evidência é opcional');
  const desfeita = GC.pactos.marcarAcao('SAU01', 2, false, { quem: 'Ana' });
  assert.deepEqual(js([desfeita.acao.feita, desfeita.acao.feitaPor, desfeita.acao.evidencia]), [false, null, null]);
});

test('editar e acrescentar: não edita ação feita; registra a alteração; até 5 ações', () => {
  const { GC } = preparar();
  plano(GC);
  assert.equal(GC.pactos.editarAcao('SAU01', 2, { texto: ' ' }).motivo, 'texto');
  assert.equal(GC.pactos.editarAcao('SAU01', 2, { prazo: '20/11' }).motivo, 'prazo');
  assert.equal(GC.pactos.editarAcao('SAU01', 2, { texto: 'Mutirão de altas' }).motivo, 'sem_mudanca');
  const r = GC.pactos.editarAcao('SAU01', 2, { prazo: '2026-11-25', responsavel: 'u-saude-d2' }, 'Secretária');
  assert.equal(r.ok, true);
  assert.deepEqual(js(r.acao.alteracoes[0].de), { prazo: '2026-11-20', responsavel: null });
  assert.deepEqual(js(r.acao.alteracoes[0].para), { prazo: '2026-11-25', responsavel: 'u-saude-d2' });
  GC.pactos.marcarAcao('SAU01', 2, true);
  assert.equal(GC.pactos.editarAcao('SAU01', 2, { texto: 'Outra' }).motivo, 'ja_feita');
  for (let k = 3; k <= 5; k++) assert.equal(GC.pactos.adicionarAcao('SAU01', { texto: `Ação ${k}`, prazo: '2026-12-01' }).acao.id, k);
  assert.equal(GC.pactos.adicionarAcao('SAU01', { texto: 'Sexta', prazo: '2026-12-01' }).motivo, 'muitas_acoes');
  assert.equal(GC.pactos.adicionarAcao('SAU02', { texto: 'x', prazo: '2026-12-01' }).motivo, 'sem_plano');
});

test('cobrança leve: só ação atrasada e sem cobrança aberta; nova data no passado recusada; responder fecha', () => {
  const { GC, relogio } = preparar();
  plano(GC);
  assert.equal(GC.pactos.cobrarAcao('SAU01', 2, 'Prefeita').motivo, 'nao_atrasada');
  assert.equal(GC.pactos.cobrarAcao('SAU01', 1, 'Prefeita').ok, true);
  assert.equal(GC.pactos.cobrarAcao('SAU01', 1, 'Prefeita').motivo, 'ja_cobrada');
  assert.equal(GC.pactos.responderCobrancaAcao('SAU01', 2, { tipo: 'nova_data', prazo: '2026-11-30', texto: 'x' }).motivo, 'sem_cobranca');
  assert.equal(GC.pactos.responderCobrancaAcao('SAU01', 1, { tipo: 'nova_data', prazo: '2026-11-11', texto: 'x' }).motivo, 'prazo_passado');
  assert.equal(GC.pactos.responderCobrancaAcao('SAU01', 1, { tipo: 'nova_data', prazo: '2026-11-30', texto: ' ' }).motivo, 'motivo');
  const r = GC.pactos.responderCobrancaAcao('SAU01', 1, { tipo: 'nova_data', prazo: '2026-11-30', texto: 'Obra na ala B atrasou' }, 'Davi');
  assert.equal(r.ok, true);
  assert.equal(r.acao.prazo, '2026-11-30');
  assert.equal(r.acao.cobrancas[0].resposta.prazoAntes, '2026-11-10');
  assert.equal(GC.pactos.acoesCobradas('saude').length, 0);
  assert.equal(GC.pactos.acoesVencidas('saude').length, 0, 'com a nova data, deixa de estar atrasada');
  // Venceu de novo: cobra outra vez; marcar feita fecha a cobrança.
  relogio.t = new Date(2026, 11, 2, 12).getTime();
  assert.equal(GC.pactos.cobrarAcao('SAU01', 1, 'Prefeita').ok, true);
  const f = GC.pactos.responderCobrancaAcao('SAU01', 1, { tipo: 'feita', texto: 'Leitos abertos' }, 'Davi');
  assert.equal(f.ok, true);
  assert.equal(f.acao.feita, true);
  assert.equal(f.acao.cobrancas[1].resposta.tipo, 'feita');
  assert.equal(f.acao.evidencia.texto, 'Leitos abertos');
});

test('efeito do plano nos dois sentidos de polaridade', () => {
  const { GC } = preparar();
  assert.deepEqual(js(GC.efeitoPlano({ valorInicial: 90 }, { valorAtual: 86, polaridade: 'menor' })), { inicial: 90, atual: 86, delta: -4, melhorou: true });
  assert.equal(GC.efeitoPlano({ valorInicial: 87 }, { valorAtual: 85, polaridade: 'maior' }).melhorou, false);
  assert.equal(GC.efeitoPlano({ valorInicial: 87 }, { valorAtual: 87, polaridade: 'maior' }).melhorou, null);
  assert.equal(GC.efeitoPlano({ valorInicial: null }, { valorAtual: 87 }), null);
});

test('permissões: o diretor marca e responde só as dele; o secretário, todas; o prefeito cobra e não marca', () => {
  const { GC } = preparar();
  const setor = { id: 'setor', area: 'saude' };
  const prefeito = { id: 'prefeito' };
  const diretor = GC.buscarUsuario(DIRETOR);
  const secretario = GC.usuarioDoPerfil(setor);
  const dele = { responsavel: DIRETOR };
  const doSecretario = { responsavel: null };
  assert.equal(GC.podeNaAcaoPlano('marcar', dele, 'saude', setor, diretor), true);
  assert.equal(GC.podeNaAcaoPlano('responder', dele, 'saude', setor, diretor), true);
  assert.equal(GC.podeNaAcaoPlano('marcar', doSecretario, 'saude', setor, diretor), false);
  assert.equal(GC.podeNaAcaoPlano('editar', dele, 'saude', setor, diretor), false);
  assert.equal(GC.podeNaAcaoPlano('marcar', doSecretario, 'saude', setor, secretario), true);
  assert.equal(GC.podeNaAcaoPlano('editar', null, 'saude', setor, secretario), true);
  assert.equal(GC.podeNaAcaoPlano('cobrar', dele, 'saude', setor, secretario), false);
  assert.equal(GC.podeNaAcaoPlano('marcar', dele, 'limpeza', { id: 'setor', area: 'limpeza' }, GC.usuarioDoPerfil({ id: 'setor', area: 'limpeza' })), true, 'pasta da própria secretaria');
  assert.equal(GC.podeNaAcaoPlano('marcar', dele, 'saude', { id: 'setor', area: 'limpeza' }, GC.usuarioDoPerfil({ id: 'setor', area: 'limpeza' })), false);
  assert.equal(GC.podeNaAcaoPlano('cobrar', dele, 'saude', prefeito, GC.usuarioDoPerfil(prefeito)), true);
  assert.equal(GC.podeNaAcaoPlano('marcar', dele, 'saude', prefeito, GC.usuarioDoPerfil(prefeito)), false);
  assert.deepEqual(js(GC.responsaveisPlano('saude').map((u) => u.nivel)), ['secretario', 'unidade', 'unidade']);
});

test('caixa: a ação cobrada vem antes e uma vez só; o diretor vê só as ações dele', () => {
  const { GC } = preparar();
  plano(GC);
  GC.pactos.adicionarAcao('SAU01', { texto: 'Contratar plantonistas', prazo: '2026-11-05' }); // do secretário, atrasada
  GC.pactos.cobrarAcao('SAU01', 1, 'Prefeita');
  const sec = GC.caixaDeEntrada({ pactos: GC.pactos, area: 'saude', agora: AGORA });
  assert.deepEqual(js(sec.itens.filter((i) => i.tipo.startsWith('acao_')).map((i) => [i.tipo, i.acaoId])), [['acao_cobrada', 1], ['acao_vencida', 3]]);
  assert.match(sec.itens[0].texto, /Abrir 6 leitos de retaguarda · prazo era 10\/11\/2026 · cobrada por Prefeita/);
  const dir = GC.caixaDeEntrada({ pactos: GC.pactos, area: 'saude', agora: AGORA, usuario: GC.buscarUsuario(DIRETOR) });
  assert.deepEqual(js(dir.itens.map((i) => [i.tipo, i.acaoId])), [['acao_cobrada', 1]]);
  const outro = GC.caixaDeEntrada({ pactos: GC.pactos, area: 'saude', agora: AGORA, usuario: GC.buscarUsuario('u-saude-d2') });
  assert.equal(outro.itens.length, 0);
});

test('pauta: ações cobradas e efeito do plano no item do indicador', () => {
  const { GC } = preparar();
  const inds = GC.avaliarIndicadores(GC.contextoIndicadores(null), { area: 'saude' });
  const sau01 = inds.find((i) => i.id === 'SAU01');
  // Força o indicador para fora da meta (só nesta lista) para ele entrar na pauta.
  const fora = inds.map((i) => (i.id === 'SAU01' ? Object.assign({}, i, { situacao: 'critico' }) : i));
  GC.pactos.criarPlano(ficha(GC, 'SAU01'), { causa: 'Gripe', valorInicial: sau01.valorAtual + 5, acoes: [{ texto: 'Abrir leitos', prazo: '2026-11-10' }] });
  GC.pactos.cobrarAcao('SAU01', 1, 'Prefeita');
  const pauta = GC.pautaReuniao({ area: 'saude', indicadores: fora, pactos: GC.pactos, agora: AGORA });
  const item = pauta.itens.find((it) => it.indicadorId === 'SAU01');
  assert.equal(item.tipo, 'plano_atrasado');
  assert.match(item.texto, /Plano: 0 de 1 ação feita, 1 atrasada \(1 cobrada pelo prefeito\)\. Desde o plano: .* → .*, melhorou\./);
});

test('Maia: ações do plano atrasadas, com responsável e cobrança', () => {
  const { GC } = preparar(['ia-roteiro.js']);
  GC.storeAtual = GC.criarStore(GC.data);
  plano(GC);
  GC.pactos.cobrarAcao('SAU01', 1, 'Prefeita');
  const ctx = { ocorrencias: GC.storeAtual.ocorrencias(), memoria: [] };
  const r = GC.ia.perguntar('Quais ações do plano estão atrasadas?', ctx);
  assert.match(r.texto, /1 ação do plano atrasada das secretarias:/);
  assert.match(r.texto, /Abrir 6 leitos de retaguarda \(Ocupação de leitos da rede, Saúde\): prazo era 10\/11\/2026, responsável .+, já cobrada, espera resposta/);
  const daPasta = GC.ia.perguntar('Quais ações do plano estão atrasadas?', Object.assign({ areasPerfil: ['limpeza'] }, ctx));
  assert.match(daPasta.texto, /Nenhuma ação de plano atrasada da Limpeza/);
});
