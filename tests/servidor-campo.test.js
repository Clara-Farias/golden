const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Portal do servidor, segunda leva, fase 1: o campo na demanda (check-in, fotos, roteiro e conclusão com pendência),
// o registro das fotos e o bloco "Do campo" do painel.
// Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md.
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-equipes.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js',
  'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'caixa-entrada.js', 'checklists-campo.js', 'tarefas.js', 'fotos-campo.js', 'crise.js', 'servidor-fila.js'];
const MIN = 60000;
const DIA = 1440 * MIN;
const AGORA = new Date(2026, 10, 12, 12).getTime();
const js = (v) => JSON.parse(JSON.stringify(v));

function preparar() {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  const relogio = { t: AGORA };
  GC.agora = () => relogio.t;
  GC.tarefas = GC.criarTarefas({ agora: () => relogio.t });
  const u = (id) => GC.buscarUsuario(id);
  return { GC, relogio, u };
}
const ENCARREGADO = 'u-infraestrutura-s1';
const SEC = 'u-infraestrutura';
const quem = (x) => ({ id: x.id, nome: x.nome, area: x.area });
const FOTO = 'data:image/jpeg;base64,AAAA';

function bueiro(GC, u, extra = {}) {
  return GC.tarefas.passar(Object.assign({
    texto: 'Trocar a tampa quebrada do bueiro da Rua das Flores', area: 'infraestrutura', responsavelId: ENCARREGADO,
    prazoEm: AGORA + DIA, contexto: { tipo: 'avulsa' }, local: { texto: 'Rua das Flores, 120', bairroId: 'centro' },
  }, extra), quem(u(SEC))).tarefa;
}

test('roteiro da demanda: escolha de quem passou, tipo do alerta, palavras, genérico com lugar, escritório sem', () => {
  const { GC, u } = preparar();
  const t = bueiro(GC, u);
  assert.equal(GC.checklistDaDemanda(t).id, 'bueiro', 'palavra no texto');
  const escolhido = bueiro(GC, u, { checklistId: 'buraco' });
  assert.equal(GC.checklistDaDemanda(escolhido).id, 'buraco', 'quem passou escolheu');
  const semRoteiro = bueiro(GC, u, { checklistId: 'nenhum' });
  assert.equal(GC.checklistDaDemanda(semRoteiro), null, 'sem roteiro (escritório)');
  const invalido = bueiro(GC, u, { checklistId: 'nao-existe' });
  assert.equal(invalido.checklistId, undefined, 'roteiro inválido não grava');
  // Alerta ligado: o tipo da ocorrência manda (oc-10 é "buraco"), mesmo com outra palavra no texto.
  const alerta = GC.tarefas.passar({ texto: 'Resolver o problema da Rua Aurora', area: 'infraestrutura', prazoEm: AGORA + DIA, contexto: { tipo: 'alerta', id: 'oc-10', nome: 'Buraco na Rua Aurora' } }, quem(u(SEC))).tarefa;
  assert.equal(GC.checklistDaDemanda(alerta).id, 'buraco');
  // Com lugar e sem palavra: o genérico da pasta. Sem lugar: escritório.
  const comLugar = GC.tarefas.passar({ texto: 'Conferir a calçada', area: 'saude', prazoEm: AGORA + DIA, local: { texto: 'UBS Central' } }, quem(u('u-saude'))).tarefa;
  assert.equal(GC.checklistDaDemanda(comLugar).id, 'saude_geral');
  const semLugar = GC.tarefas.passar({ texto: 'Organizar a escala da semana', area: 'saude', prazoEm: AGORA + DIA }, quem(u('u-saude'))).tarefa;
  assert.equal(GC.checklistDaDemanda(semLugar), null);
  // Cada pasta tem o genérico, e todo item de foto ou check-in tem um `exige` válido.
  GC.data.areas.forEach((a) => assert.ok(GC.CHECKLISTS_CAMPO[`${a.id}_geral`], a.id));
  Object.entries(GC.CHECKLISTS_CAMPO).forEach(([id, c]) => c.itens.forEach((i) => {
    if (i.exige) assert.ok(i.exige === 'checkin' || /^foto_(antes|durante|depois)$/.test(i.exige), `${id}.${i.id}`);
  }));
  assert.ok(Object.values(GC.CHECKLISTS_CAMPO).filter((c) => !c.geral).length >= 5, 'cinco específicos');
});

test('chegar: distância até o ponto, simulado longe da cidade, manual sem localização, começa a demanda', () => {
  const { GC, u, relogio } = preparar();
  const t = bueiro(GC, u);
  const ponto = GC.pontoDaDemanda(t).coords;
  // A 0,0003 grau de latitude (cerca de 33 m) do ponto: GPS de verdade.
  let r = GC.tarefas.chegar(t.id, { lat: ponto[0] + 0.0003, lng: ponto[1], precisaoM: 12, modo: 'gps' }, quem(u(ENCARREGADO)));
  assert.equal(r.ok, true);
  const c1 = r.tarefa.campo.checkins[0];
  assert.equal(c1.modo, 'gps');
  assert.ok(c1.distanciaM > 25 && c1.distanciaM < 40, String(c1.distanciaM));
  assert.equal(c1.precisaoM, 12);
  assert.equal(r.tarefa.status, 'fazendo', 'começou');
  assert.equal(r.tarefa.campo.checklistId, 'bueiro', 'o roteiro fica fixo no primeiro gesto');
  assert.ok(r.tarefa.historico.some((h) => h.tipo === 'campo' && /Chegou ao local a \d+ m/.test(h.texto)));
  assert.equal(r.tarefa.prazoEm, AGORA + DIA, 'nenhum gesto de campo muda prazo');
  // Longe da cidade (São Paulo, mais de 30 km): grava o ponto da demanda, com o modo "simulado".
  relogio.t += 60 * MIN;
  r = GC.tarefas.chegar(t.id, { lat: -23.55, lng: -46.63, precisaoM: 20, modo: 'gps' }, quem(u(ENCARREGADO)));
  const c2 = r.tarefa.campo.checkins[1];
  assert.equal(c2.modo, 'simulado');
  assert.deepEqual([c2.lat, c2.lng], js(ponto));
  assert.equal(c2.distanciaM, 0);
  assert.equal(r.tarefa.campo.checkins[0].saidaEm, relogio.t, 'o check-in anterior fecha');
  r = GC.tarefas.chegar(t.id, { modo: 'manual' }, quem(u(ENCARREGADO)));
  assert.equal(r.tarefa.campo.checkins[2].modo, 'manual');
  assert.equal(r.tarefa.campo.checkins[2].distanciaM, null);
  assert.equal(GC.tarefas.sair(t.id, quem(u(ENCARREGADO))).ok, true);
  assert.equal(GC.tarefas.sair(t.id, quem(u(ENCARREGADO))).motivo, 'estado', 'já saiu');
  // Demanda fechada não recebe check-in.
  GC.tarefas.cancelar(t.id, 'não precisa mais', quem(u(SEC)));
  assert.equal(GC.tarefas.chegar(t.id, { modo: 'manual' }, quem(u(ENCARREGADO))).motivo, 'estado');
});

test('fotos: teto por momento, só quem anexou tira, e o item com `exige` se marca sozinho', () => {
  const { GC, u } = preparar();
  const t = bueiro(GC, u);
  const eu = quem(u(ENCARREGADO));
  const situacao = () => GC.situacaoCampo(GC.tarefas.buscar(t.id));
  assert.equal(situacao().itens.find((i) => i.id === 'foto_antes').feito, false);
  for (let i = 0; i < 4; i += 1) assert.equal(GC.tarefas.anexarFoto(t.id, { fotoId: `f${i}`, momento: 'antes' }, eu).ok, true);
  assert.equal(GC.tarefas.anexarFoto(t.id, { fotoId: 'f9', momento: 'antes' }, eu).motivo, 'teto_fotos');
  assert.equal(GC.tarefas.anexarFoto(t.id, { fotoId: 'f9', momento: 'depois' }, eu).ok, true, 'o teto é por momento');
  assert.equal(GC.tarefas.anexarFoto(t.id, { fotoId: 'f8', momento: 'qualquer' }, eu).motivo, 'foto');
  assert.equal(situacao().itens.find((i) => i.id === 'foto_antes').feito, true);
  assert.equal(situacao().itens.find((i) => i.id === 'foto_depois').feito, true);
  assert.equal(GC.tarefas.buscar(t.id).status, 'fazendo', 'a primeira foto começa a demanda');
  // Só quem anexou tira.
  assert.equal(GC.tarefas.tirarFoto(t.id, 'f9', quem(u('u-infraestrutura-s3'))).motivo, 'permissao');
  assert.equal(GC.tarefas.tirarFoto(t.id, 'f9', eu).ok, true);
  assert.equal(situacao().itens.find((i) => i.id === 'foto_depois').feito, false);
  // Marcar item: os de `exige` não se marcam à mão; marcar não vai ao histórico.
  const antes = GC.tarefas.buscar(t.id).historico.length;
  assert.equal(GC.tarefas.marcarItem(t.id, 'foto_antes', true, eu).motivo, 'item');
  assert.equal(GC.tarefas.marcarItem(t.id, 'xyz', true, eu).motivo, 'item');
  assert.equal(GC.tarefas.marcarItem(t.id, 'isolar', true, eu).ok, true);
  assert.equal(GC.tarefas.buscar(t.id).historico.length, antes);
  assert.equal(situacao().feitos, 2);
  assert.equal(GC.tarefas.marcarItem(t.id, 'isolar', false, eu).ok, true);
  assert.equal(situacao().feitos, 1);
  const escritorio = GC.tarefas.passar({ texto: 'Organizar a escala', area: 'infraestrutura', responsavelId: ENCARREGADO, prazoEm: AGORA + DIA }, quem(u(SEC))).tarefa;
  assert.equal(GC.tarefas.marcarItem(escritorio.id, 'isolar', true, eu).motivo, 'sem_roteiro');
});

test('concluir: pede o motivo quando falta o que o roteiro pede, grava a pendência; escritório conclui como antes', () => {
  const { GC, u } = preparar();
  const eu = quem(u(ENCARREGADO));
  const t = bueiro(GC, u);
  GC.tarefas.chegar(t.id, { modo: 'manual' }, eu);
  GC.tarefas.anexarFoto(t.id, { fotoId: 'a1', momento: 'antes' }, eu);
  GC.tarefas.marcarItem(t.id, 'isolar', true, eu);
  let r = GC.tarefas.concluir(t.id, 'Tampa trocada', eu, { campo: true });
  assert.equal(r.ok, false);
  assert.equal(r.motivo, 'pendencia_campo');
  assert.deepEqual(js(r.faltam.map((i) => i.id)), ['foto_depois', 'liberar']);
  assert.equal(GC.textoFaltamCampo(r.faltam), 'a foto de depois e liberar a via');
  assert.equal(GC.tarefas.buscar(t.id).status, 'fazendo', 'nada mudou');
  r = GC.tarefas.concluir(t.id, 'Tampa trocada', eu, { campo: true, motivoPendencia: 'O morador não deixou fotografar' });
  assert.equal(r.ok, true);
  assert.equal(r.tarefa.status, 'feita');
  assert.deepEqual(js(r.tarefa.campo.pendencia.itens), ['foto_depois', 'liberar']);
  assert.equal(r.tarefa.campo.pendencia.motivo, 'O morador não deixou fotografar');
  assert.ok(r.tarefa.campo.checkins[0].saidaEm, 'concluir marca a saída');
  assert.ok(r.tarefa.historico.some((h) => h.tipo === 'campo' && h.texto.startsWith('Concluída com pendência')));
  // Com tudo feito: conclui sem motivo e sem pendência.
  const t2 = bueiro(GC, u);
  ['isolar', 'liberar'].forEach((i) => GC.tarefas.marcarItem(t2.id, i, true, eu));
  GC.tarefas.anexarFoto(t2.id, { fotoId: 'b1', momento: 'antes' }, eu);
  GC.tarefas.anexarFoto(t2.id, { fotoId: 'b2', momento: 'depois' }, eu);
  r = GC.tarefas.concluir(t2.id, 'Tampa trocada', eu, { campo: true });
  assert.equal(r.ok, true);
  assert.equal(r.tarefa.campo.pendencia, null);
  // Escritório (sem roteiro): conclui como antes, sem bloco de campo.
  const t3 = GC.tarefas.passar({ texto: 'Organizar a escala da semana', area: 'infraestrutura', responsavelId: ENCARREGADO, prazoEm: AGORA + DIA }, quem(u(SEC))).tarefa;
  r = GC.tarefas.concluir(t3.id, 'Escala pronta', eu, { campo: true });
  assert.equal(r.ok, true);
  assert.equal(r.tarefa.campo, undefined);
  // Quem passou concluindo pelo painel (sem `campo`) não é barrado pelo roteiro.
  const t4 = bueiro(GC, u);
  GC.tarefas.anexarFoto(t4.id, { fotoId: 'c1', momento: 'antes' }, eu);
  assert.equal(GC.tarefas.concluir(t4.id, 'Resolvido pela outra equipe', quem(u(SEC))).ok, true);
  // Mas quem faz, depois de um gesto de campo, recebe o pedido de motivo mesmo sem `campo`.
  const t5 = bueiro(GC, u);
  GC.tarefas.chegar(t5.id, { modo: 'manual' }, eu);
  assert.equal(GC.tarefas.concluir(t5.id, 'Feito', eu).motivo, 'pendencia_campo');
});

test('permissão: os gestos de campo são de quem faz (tarefa.fazer, delegadas no servidor)', () => {
  const { GC, u } = preparar();
  const t = bueiro(GC, u);
  const SV = { id: 'servidor', area: 'infraestrutura' };
  assert.equal(GC.podeNaTarefa('campo', t, SV, u(ENCARREGADO)), true);
  assert.equal(GC.podeNaTarefa('campo', t, SV, u('u-infraestrutura-s2')), false, 'não foi passada a ele');
  assert.equal(GC.podeNaTarefa('campo', t, { id: 'prefeito', area: null }, u('prefeito')), false);
});

test('registro de fotos: guarda, lê, remove, teto da cidade apaga as de demandas fechadas há mais de 30 dias', () => {
  const { GC } = preparar();
  const relogio = { t: AGORA };
  const fechadas = { velha: AGORA - 40 * DIA, nova: AGORA - 2 * DIA };
  const fc = GC.criarFotosCampo({ agora: () => relogio.t, tarefaFechadaEm: (id) => (id in fechadas ? fechadas[id] : null) });
  assert.equal(fc.guardar('não é imagem'), null);
  const id = fc.guardar(FOTO, { tarefaId: 'velha' });
  assert.ok(id);
  assert.equal(fc.ler(id), FOTO);
  assert.equal(fc.remover(id), true);
  assert.equal(fc.ler(id), null);
  const teto = GC.LIMITES_FOTOS_CAMPO.porCidade;
  const velhas = [];
  for (let i = 0; i < 3; i += 1) { relogio.t += 1; velhas.push(fc.guardar(FOTO, { tarefaId: 'velha' })); }
  for (let i = 3; i < teto; i += 1) { relogio.t += 1; assert.ok(fc.guardar(FOTO, { tarefaId: i % 2 ? 'aberta' : 'nova' })); }
  assert.equal(fc.quantas(), teto);
  relogio.t += 1;
  const nova = fc.guardar(FOTO, { tarefaId: 'aberta' });
  assert.ok(nova, 'abriu espaço apagando a mais antiga de demanda fechada há mais de 30 dias');
  assert.equal(fc.ler(velhas[0]), null);
  assert.equal(fc.ler(velhas[1]), FOTO);
  // Sem nada para apagar, recusa.
  const cheio = GC.criarFotosCampo({ agora: () => relogio.t, tarefaFechadaEm: () => null });
  for (let i = 0; i < teto; i += 1) cheio.guardar(FOTO, { tarefaId: 'x' });
  assert.equal(cheio.guardar(FOTO, { tarefaId: 'x' }), null);
  // O navegador recusou (cheio): devolve null e não deixa lixo.
  const recusa = GC.criarFotosCampo({ armazenamento: { ler: () => null, gravar: (k, v) => v == null } });
  assert.equal(recusa.guardar(FOTO), null);
});

test('páginas: o painel e o portal do servidor carregam o roteiro e as fotos antes do uso; o cidadão não', () => {
  const raiz = path.join(__dirname, '..');
  const ordem = (html, a, b) => html.indexOf(a) > -1 && html.indexOf(a) < html.indexOf(b);
  ['index.html', 'servidor.html'].forEach((p) => {
    const html = fs.readFileSync(path.join(raiz, p), 'utf8');
    assert.ok(ordem(html, 'js/checklists-campo.js', 'js/tarefas.js'), `${p}: roteiros antes das demandas`);
    assert.ok(ordem(html, 'js/tarefas.js', 'js/fotos-campo.js'), `${p}: fotos depois das demandas`);
  });
  const cidadao = fs.readFileSync(path.join(raiz, 'cidadao.html'), 'utf8');
  assert.ok(!cidadao.includes('js/fotos-campo.js'));
});

test('caixa do secretário: "Concluída com pendência" até ele abrir a demanda', () => {
  const { GC, u } = preparar();
  const eu = quem(u(ENCARREGADO));
  const t = bueiro(GC, u);
  const caixa = () => GC.caixaDeEntrada({ tarefas: GC.tarefas.lista(), usuario: u(SEC), area: 'infraestrutura', agora: AGORA }).itens.filter((x) => x.tipo === 'tarefa_pendencia');
  GC.tarefas.chegar(t.id, { modo: 'manual' }, eu);
  GC.tarefas.concluir(t.id, 'Tampa trocada', eu, { campo: true, motivoPendencia: 'A câmera do celular quebrou' });
  assert.equal(caixa().length, 1);
  assert.equal(caixa()[0].texto, 'A câmera do celular quebrou');
  assert.equal(GC.TIPOS_CAIXA.tarefa_pendencia.rotulo, 'Concluída com pendência');
  assert.equal(GC.tarefas.verPendencia(t.id, quem(u(SEC))).ok, true);
  assert.equal(caixa().length, 0);
  assert.equal(GC.tarefas.verPendencia(t.id, quem(u(SEC))).motivo, 'estado');
});
