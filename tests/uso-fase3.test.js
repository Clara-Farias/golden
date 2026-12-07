const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Jeito de usar, fase 3 (js/uso.js e js/modulos.js): padrões por perfil e pasta, quem pode, preparar para alguém,
// resumo do dia por mensagem (simulado) e a sugestão da Maia pelo uso.
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'data-gestao.js',
  'data-usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'caixa-entrada.js', 'tarefas.js', 'ouvidoria.js', 'uso.js', 'modulos.js'];

function preparar() {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  GC.agora = () => new Date(2026, 10, 5, 10).getTime();
  return GC;
}
const usuario = (GC, filtro) => GC.data.usuarios.find(filtro);

test('padrões por perfil e por pasta, na ordem prefeitura → perfil → pasta → pessoal', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 9 });
  const secretario = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) !== 'unidade' && u.area === 'saude');
  const diretor = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) === 'unidade' && u.area === 'saude');
  uso.salvarPadrao('prefeitura', null, { letra: 'grande' });
  uso.salvarPadrao('perfil', 'secretario', { modo: 'lista' });
  assert.equal(uso.vale(secretario).modo, 'lista');
  assert.equal(uso.vale(secretario).origem.modo, 'perfil');
  assert.equal(uso.vale(secretario).letra, 'grande');
  assert.equal(uso.vale(diretor).modo, 'lista', 'o perfil do secretário não vale para o diretor');
  uso.salvarPadrao('pasta', 'saude', { modo: 'mapa', explicar: true });
  assert.equal(uso.vale(secretario).modo, 'mapa', 'a pasta vence o perfil');
  assert.equal(uso.vale(diretor).explicar, true);
  uso.salvarPessoal(secretario, { modo: 'cartoes' }, { visto: false });
  assert.equal(uso.vale(secretario).modo, 'cartoes', 'a pessoa vence a pasta');
  // O de todos guarda só o que foge da fábrica; o de perfil e o de pasta guardam o que foi salvo. Apagar volta.
  uso.salvarPadrao('prefeitura', null, { modo: 'cartoes', letra: 'grande' });
  assert.equal(uso.doPadrao('prefeitura').origem.modo, 'fabrica', 'igual à fábrica: não guarda');
  uso.salvarPadrao('perfil', 'secretario', { modo: 'mapa' });
  assert.equal(uso.doPadrao('perfil', 'secretario').guardado, true);
  uso.limparPadrao('perfil', 'secretario');
  assert.equal(uso.doPadrao('perfil', 'secretario').guardado, false);
  uso.limparPadrao('pasta', 'saude');
  assert.equal(uso.doPadrao('pasta', 'saude').guardado, false);
  assert.equal(uso.salvarPadrao('outro', 'x', {}).ok, false);
  // Retrato e restauração (o "Desfazer" dos padrões).
  const r = uso.retrato();
  uso.salvarPadrao('prefeitura', null, { modo: 'mapa' });
  uso.restaurar(r);
  assert.equal(uso.doPadrao('prefeitura').modo, 'cartoes');
  // Desligar o primeiro acesso para todos fica no padrão de todos.
  uso.salvarPadrao('prefeitura', null, { boasVindas: false });
  assert.equal(uso.doPadrao('prefeitura').boasVindas, false);
  assert.equal(uso.precisaBoasVindas(diretor, { login: true }), false);
});

test('quem prepara e muda os padrões (GC.podeNoUso)', () => {
  const GC = preparar();
  const cidade = GC.resolverPerfil('prefeito');
  const setor = GC.resolverPerfil('setor', 'saude');
  const prefeita = usuario(GC, (u) => u.perfil === 'prefeito' && !u.papel);
  const secretario = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) !== 'unidade' && u.area === 'saude');
  const diretorSaude = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) === 'unidade' && u.area === 'saude');
  const deOutraPasta = usuario(GC, (u) => u.perfil === 'setor' && u.area !== 'saude');
  const servidor = usuario(GC, (u) => u.perfil === 'servidor' && u.area === 'saude');
  assert.equal(GC.podeNoUso('pessoa', diretorSaude, cidade, prefeita), true);
  assert.equal(GC.podeNoUso('pessoa', prefeita, cidade, prefeita), false, 'nunca a si mesmo');
  assert.equal(GC.podeNoUso('pessoa', diretorSaude, setor, secretario), true, 'o secretário, na pasta');
  assert.equal(GC.podeNoUso('pessoa', deOutraPasta, setor, secretario), false);
  assert.equal(GC.podeNoUso('pessoa', prefeita, setor, secretario), false);
  if (servidor) assert.equal(GC.podeNoUso('pessoa', servidor, cidade, prefeita), false, 'o portal do servidor tem outro jeito');
  assert.equal(GC.podeNoUso('pasta', 'saude', setor, secretario), true);
  assert.equal(GC.podeNoUso('pasta', 'educacao', setor, secretario), false);
  assert.equal(GC.podeNoUso('perfil', null, setor, secretario), false);
  assert.equal(GC.podeNoUso('prefeitura', null, setor, secretario), false);
  assert.equal(GC.podeNoUso('prefeitura', null, cidade, prefeita), true);
  assert.equal(GC.podeNoUso('pasta', 'saude', setor, diretorSaude), false, 'o diretor de unidade não muda o padrão da pasta');
});

test('preparar para alguém guarda quem preparou e não toca em quem prepara', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 50 });
  const prefeita = usuario(GC, (u) => u.perfil === 'prefeito' && !u.papel);
  const diretor = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) === 'unidade');
  uso.salvarPessoal(diretor, { modo: 'cartoes', letra: 'maior' }, { preparadoPor: prefeita });
  const v = uso.vale(diretor);
  assert.equal(v.modo, 'cartoes');
  assert.equal(v.preparadoPor.usuarioId, prefeita.id);
  assert.equal(v.preparoVisto, null);
  assert.ok(v.vistoEm, 'ela entra direto, sem o passo a passo');
  assert.equal(uso.pessoal(prefeita), null);
  uso.marcarPreparoVisto(diretor);
  assert.equal(uso.vale(diretor).preparoVisto, 50);
  // O resumo por mensagem fica ao voltar ao padrão.
  assert.equal(uso.salvarResumo(diretor, { canal: 'whatsapp', hora: '07:30', dias: 'todos' }).ok, true);
  assert.equal(uso.salvarResumo(diretor, { canal: 'pombo' }).ok, false);
  uso.limparPessoal(diretor, { manterVisto: true });
  assert.equal(uso.vale(diretor).resumo.hora, '07:30');
  assert.equal(uso.vale(diretor).modo, 'lista');
});

test('mensagem do resumo do dia (simulada) segue a lista "Hoje" e não sai vazia', () => {
  const GC = preparar();
  GC.hashDe = (r) => `#/${r.tela}${r.id ? `/${r.id}` : ''}`;
  const item = (i, u) => ({ chave: `t:${i}`, urgencia: u, rotulo: 'Demanda', titulo: `Demanda ${i}`, texto: '', acao: 'Ver', abrir: { tipo: 'rota', rota: { tela: 'tarefas', id: `t${i}` } } });
  const hoje = { grupos: [{ id: 'agora', itens: [item(1, 'agora'), item(2, 'agora')] }, { id: 'hoje', itens: [item(3, 'hoje'), item(4, 'hoje')] }], total: 4 };
  const zap = GC.mensagemResumoUso({ usuario: { nome: 'Ana Lima' }, hoje, canal: 'whatsapp', agora: new Date(2026, 10, 18, 8).getTime(), base: 'p' });
  assert.ok(zap.linhas.length <= 5);
  assert.match(zap.linhas[0], /Ana/);
  assert.match(zap.linhas[1], /Demanda 1: p#\/tarefas\/t1/);
  assert.match(zap.linhas[zap.linhas.length - 1], /E mais 1/);
  const mail = GC.mensagemResumoUso({ usuario: { nome: 'Ana' }, hoje, canal: 'email', agora: new Date(2026, 10, 18).getTime(), base: 'p' });
  assert.match(mail.assunto, /Seu dia na Prefeitura · 18\/11/);
  const vazio = GC.mensagemResumoUso({ usuario: { nome: 'Ana' }, hoje: { grupos: [], total: 0 }, canal: 'whatsapp', agora: Date.now() });
  assert.equal(vazio.vazio, true);
  assert.match(vazio.linhas[0], /Nada pedindo você hoje/);
  // O secretário só recebe o que é da pasta: a lista já vem no recorte dele.
  const setor = GC.resolverPerfil('setor', 'saude');
  GC.perfil = setor;
  const store = GC.criarStore(GC.data);
  const ctx = { perfil: setor, usuario: null, store, areas: ['saude'], atencao: 0, gabinetes: [], caixa: () => ({ itens: [], total: 0 }), agora: GC.agora() };
  const daPasta = GC.itensDeHoje(ctx, ['alertas']);
  daPasta.grupos.flatMap((g) => g.itens).forEach((i) => { const o = store.buscar(i.abrir.id); assert.ok(o.area === 'saude' || (o.areasEnvolvidas || []).includes('saude'), i.titulo); });
});

test('sugestão da Maia pelo uso (5 aberturas na semana, uma por semana, "Agora não" por 30 dias)', () => {
  const GC = preparar();
  let t = 1000;
  const c = GC.criarContagemUso({ agora: () => t });
  for (let i = 0; i < 4; i += 1) c.contar('contratos');
  assert.equal(c.sugestao(['alertas'], ['alertas', 'contratos']), null);
  c.contar('contratos');
  assert.equal(c.sugestao(['alertas'], ['alertas', 'contratos']).id, 'contratos');
  assert.equal(c.sugestao(['contratos'], ['alertas', 'contratos']), null, 'já está na tela');
  assert.equal(c.sugestao(['alertas'], ['alertas']), null, 'fora do perfil');
  c.marcarSugerido();
  assert.equal(c.sugestao(['alertas'], ['alertas', 'contratos']), null, 'uma por semana');
  t += 8 * 86400000;
  for (let i = 0; i < 5; i += 1) c.contar('contratos');
  c.dispensar('contratos');
  assert.equal(c.sugestao(['alertas'], ['alertas', 'contratos']), null, '"Agora não" cala por 30 dias');
});
