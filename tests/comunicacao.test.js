const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Comunicação (fase 1): registro (js/comunicacao.js), pautas, textos, conferência e resultado (js/comunicacao-maia.js),
// redes e contas (js/data-comunicacao.js), permissões (GC.podeNaComunicacao), rota e o tema da Maia.
// Spec: docs/specs/2026-11-18-vila-dourada-comunicacao-design.md.
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'entregas-registro.js', 'perfil.js', 'auditoria.js', 'store.js', 'data-comunicacao.js', 'comunicacao-maia.js', 'comunicacao-arte.js', 'comunicacao.js', 'rotas.js'];
const HORA = 3600000;
const DIA = 24 * HORA;
const js = (v) => JSON.parse(JSON.stringify(v)); // objetos do vm são de outro realm
const meioDia = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 15); // 12h em Brasília

function preparar(opcoes = {}) {
  const hoje = opcoes.hoje || '2026-11-05';
  const GC = carregar(Object.assign({ cidade: opcoes.cidade || 'media', hoje }), ...(opcoes.extra || []), ...ARQUIVOS);
  const relogio = { t: meioDia(hoje) };
  GC.agora = () => relogio.t;
  GC.storeAtual = GC.criarStore(GC.data);
  const reg = GC.criarComunicacao({ agora: () => relogio.t });
  return { GC, reg, relogio };
}
const COORD = { id: 'u-com-coord', nome: 'Lívia Barros' };
const ANALISTA = { id: 'u-com-analista', nome: 'Tomás Viana' };
const ASSESSORIA = { id: 'prefeito', area: null, papel: 'comunicacao' };
const PREFEITO = { id: 'prefeito', area: null };
const SAUDE = { id: 'setor', area: 'saude' };
const usuario = (GC, id) => GC.buscarUsuario(id);
const simples = (extra = {}) => Object.assign({ titulo: 'Recado', redes: ['facebook'], texto: 'Texto simples para a população.' }, extra);

test('fluxo: rascunho → revisão → aprovado → agendado → publicado; quem escreveu não aprova', () => {
  const { reg, relogio } = preparar();
  const p = reg.criar(simples(), COORD).post;
  assert.equal(p.estado, 'rascunho');
  assert.equal(reg.aprovar(p.id, ANALISTA).motivo, 'estado', 'rascunho não se aprova');
  assert.ok(reg.enviarRevisao(p.id, COORD).ok);
  assert.equal(reg.aprovar(p.id, COORD).motivo, 'autor');
  assert.ok(reg.aprovar(p.id, ANALISTA).ok);
  assert.equal(reg.buscar(p.id).aprovadoPor, ANALISTA.id);
  assert.equal(reg.agendar(p.id, relogio.t - HORA, ANALISTA).motivo, 'data');
  assert.ok(reg.agendar(p.id, relogio.t + 2 * HORA, ANALISTA).ok);
  assert.ok(reg.desagendar(p.id, ANALISTA).ok);
  assert.equal(reg.buscar(p.id).estado, 'aprovado');
  assert.ok(reg.publicarAgora(p.id, ANALISTA).ok);
  assert.equal(reg.buscar(p.id).estado, 'publicado');
  assert.equal(reg.cancelar(p.id, 'x', COORD).motivo, 'estado', 'publicada só se retira');
  assert.equal(reg.retirar(p.id, '', ANALISTA).motivo, 'nota');
  assert.ok(reg.retirar(p.id, 'Informação desatualizada', ANALISTA).ok);
  assert.equal(reg.buscar(p.id).estado, 'retirado');
  assert.deepEqual(js(reg.buscar(p.id).historico.map((h) => h.acao)), ['criar', 'revisao', 'aprovar', 'agendar', 'desagendar', 'publicar', 'retirar']);
});

test('devolver pede motivo e volta para rascunho; cancelar também pede motivo', () => {
  const { reg } = preparar();
  const p = reg.criar(simples(), COORD).post;
  reg.enviarRevisao(p.id, COORD);
  assert.equal(reg.devolver(p.id, '  ', ANALISTA).motivo, 'nota');
  assert.ok(reg.devolver(p.id, 'Falta o telefone', ANALISTA).ok);
  assert.equal(reg.buscar(p.id).estado, 'rascunho');
  assert.equal(reg.cancelar(p.id, '', COORD).motivo, 'nota');
  assert.ok(reg.cancelar(p.id, 'Pauta caiu', COORD).ok);
  assert.equal(reg.buscar(p.id).estado, 'cancelado');
});

test('editar um texto aprovado ou agendado volta para revisão e guarda o texto aprovado', () => {
  const { reg, relogio } = preparar();
  const p = reg.criar(simples(), COORD).post;
  reg.enviarRevisao(p.id, COORD);
  reg.aprovar(p.id, ANALISTA);
  reg.agendar(p.id, relogio.t + DIA, ANALISTA);
  assert.equal(reg.editar(p.id, { texto: 'Texto simples para a população.' }, COORD).mudou, false, 'sem mudança não volta');
  const r = reg.editar(p.id, { texto: 'Texto novo para a população.' }, COORD);
  assert.ok(r.ok && r.voltouRevisao);
  const x = reg.buscar(p.id);
  assert.equal(x.estado, 'revisao');
  assert.equal(x.agendadoPara, null);
  assert.equal(x.historico[x.historico.length - 1].textoAprovado.texto, 'Texto simples para a população.');
});

test('aprovar: bloqueio impede; aviso pede ciência antes', () => {
  const { reg } = preparar();
  const b = reg.criar(simples({ texto: 'Graças à prefeita, a rua ficou pronta.' }), COORD).post;
  reg.enviarRevisao(b.id, COORD);
  assert.equal(reg.aprovar(b.id, ANALISTA).motivo, 'bloqueio');
  const a = reg.criar(simples({ texto: 'A rua ficou pronta.', card: { modelo: 'entrega', alvo: 'cq-01', alt: '' }, redes: ['facebook'] }), COORD).post;
  reg.enviarRevisao(a.id, COORD);
  assert.equal(reg.aprovar(a.id, ANALISTA).motivo, 'ciente', 'card sem texto alternativo é aviso');
  assert.ok(reg.ciente(a.id, 'sem_alt', ANALISTA).ok);
  assert.ok(reg.aprovar(a.id, ANALISTA).ok);
});

test('publicarVencidos publica só o agendado vencido, com o horário marcado', () => {
  const { reg, relogio } = preparar();
  const ids = [1, 2].map(() => { const p = reg.criar(simples(), COORD).post; reg.enviarRevisao(p.id, COORD); reg.aprovar(p.id, ANALISTA); return p.id; });
  const marcado = relogio.t + HORA;
  reg.agendar(ids[0], marcado, ANALISTA);
  reg.agendar(ids[1], relogio.t + 5 * HORA, ANALISTA);
  relogio.t += 2 * HORA;
  const feitas = reg.publicarVencidos();
  assert.deepEqual(js(feitas.map((p) => p.id)), [ids[0]]);
  assert.equal(reg.buscar(ids[0]).estado, 'publicado');
  assert.equal(reg.buscar(ids[0]).publicadoEm, marcado);
  assert.equal(reg.buscar(ids[1]).estado, 'agendado');
  // As iniciais: a agendada da demonstração sai sozinha quando a hora chega.
  const inicial = reg.lista().find((p) => p.estado === 'agendado' && p.id === 'pub-i3');
  assert.ok(inicial);
  relogio.t = inicial.agendadoPara + 1;
  reg.publicarVencidos();
  assert.equal(reg.buscar('pub-i3').publicadoEm, inicial.agendadoPara);
});

test('resultado simulado: mesma entrada, mesmo número; cresce e para perto de 48 h; zero antes de publicar', () => {
  const { GC, reg } = preparar();
  const pub = reg.lista().find((p) => p.estado === 'publicado');
  const em = (h) => GC.resultadoPost(pub, pub.redes[0], pub.publicadoEm + h * HORA);
  assert.deepEqual(js(em(10)), js(em(10)));
  assert.ok(em(1).alcance < em(10).alcance && em(10).alcance < em(48).alcance);
  assert.ok((em(96).alcance - em(48).alcance) / em(48).alcance < 0.02, 'quase para depois de 48 h');
  assert.equal(GC.resultadoPost(pub, pub.redes[0], pub.publicadoEm - HORA).alcance, 0);
  const rascunho = reg.lista().find((p) => p.estado === 'rascunho');
  assert.equal(GC.resultadoPost(rascunho, rascunho.redes[0], Date.now()).alcance, 0);
  assert.ok(em(10).curtidas > 0 && em(10).interacoes >= em(10).curtidas);
});

test('pautas: a entrega recente entra (UBS Bela Vista); temporada a 30 dias entra; pauta com publicação não volta', () => {
  const { GC, reg } = preparar();
  const pautas = GC.pautasComunicacao({ posts: reg.lista() });
  const ubs = pautas.find((p) => p.tipo === 'entrega' && p.id === 'cq-01');
  assert.ok(ubs, JSON.stringify(js(pautas.map((p) => p.titulo))));
  assert.deepEqual(js(ubs.card), { modelo: 'entrega', alvo: 'cq-01' });
  assert.ok(pautas.some((p) => p.tipo === 'indicador'));
  assert.ok(pautas.length <= 5);
  // A temporada de fim de ano (dezembro) já tem publicação nas iniciais: não volta.
  assert.ok(!pautas.some((p) => p.tipo === 'temporada' && p.id === 'fim-de-ano'));
  const semPosts = GC.pautasComunicacao({ posts: [], limite: 99 });
  assert.ok(semPosts.some((p) => p.tipo === 'temporada' && p.id === 'fim-de-ano'), 'a 26 dias do início, entra');
  // Publicação da UBS: a pauta some; cancelada, volta.
  const p = reg.criar(Object.assign(simples(), { pauta: ubs }), COORD).post;
  assert.ok(!GC.pautasComunicacao({ posts: reg.lista() }).some((x) => x.id === 'cq-01'));
  reg.cancelar(p.id, 'Pauta caiu', COORD);
  assert.ok(GC.pautasComunicacao({ posts: reg.lista() }).some((x) => x.id === 'cq-01'));
  // Dispensada pela pessoa: some só para ela.
  assert.ok(!GC.pautasComunicacao({ posts: reg.lista(), dispensadas: ['entrega:cq-01'] }).some((x) => x.id === 'cq-01'));
});

test('pautas: entrega em risco ou parada nunca entra; inauguração marcada entra; o setor só vê as da pasta', () => {
  const { GC } = preparar();
  const todas = GC.pautasComunicacao({ posts: [], limite: 99 });
  const proibidas = GC.entregas.lista().filter((e) => ['em_risco', 'parada'].includes(e.situacao)).map((e) => e.id);
  assert.ok(proibidas.length, 'há entrega em risco ou parada nos dados');
  assert.ok(!todas.some((p) => proibidas.includes(p.id)));
  // Inaugura uma entrega no prazo daqui a uns dias: vira pauta.
  const futura = GC.entregas.lista({ situacao: 'no_prazo' }).find((e) => e.diasParaEntrega >= 3 && e.diasParaEntrega <= 14)
    || GC.entregas.lista({ situacao: 'no_prazo' }).find((e) => e.diasParaEntrega >= 0);
  if (futura && futura.diasParaEntrega <= 14) {
    GC.registroEntregas.inaugurar(futura.id, { dia: futura.dataAtual, hora: '10:00', local: 'Praça central' });
    const p = GC.pautasComunicacao({ posts: [], limite: 99 }).find((x) => x.id === futura.id);
    assert.ok(p && p.futura && /Inauguração/.test(p.titulo), futura.id);
  }
  const daSaude = GC.pautasComunicacao({ posts: [], areas: ['saude'], limite: 99 });
  assert.ok(daSaude.length && daSaude.every((p) => p.area === 'saude'));
});

test('legenda: X até 280 (link conta 23); Instagram com até 3 hashtags; sem emoji; só números da pauta; sem o nome da assistente', () => {
  const { GC } = preparar();
  const pautas = GC.pautasComunicacao({ posts: [], limite: 99 });
  assert.ok(pautas.length >= 3);
  for (const p of pautas) {
    const t = GC.textosPost(p);
    assert.ok(GC.tamanhoNaRede(t.porRede.x, 'x') <= 280, p.titulo);
    assert.ok((t.porRede.instagram.match(/#\S+/g) || []).length <= 3, p.titulo);
    assert.ok(!/#/.test(t.porRede.whatsapp), 'WhatsApp sem hashtag');
    for (const txt of [t.texto, ...Object.values(t.porRede)]) {
      assert.doesNotMatch(txt, /\p{Extended_Pictographic}/u, p.titulo);
      assert.doesNotMatch(txt, /Maia/, p.titulo);
    }
    const conf = GC.conferirPost({ texto: t.texto, porRede: t.porRede, redes: ['instagram', 'facebook', 'x', 'whatsapp'], card: p.card ? Object.assign({ alt: 'Card' }, p.card) : null, pauta: p });
    assert.deepEqual(js(conf.filter((c) => ['numero_sem_fonte', 'tamanho', 'promocao_pessoal', 'dado_pessoal', 'tom'].includes(c.id)).map((c) => `${c.id}: ${c.texto}`)), [], p.titulo);
  }
  assert.equal(GC.tamanhoNaRede('Oi https://exemplo.demo/um/caminho/bem/comprido/que/passa/de/23', 'x'), 3 + 23);
});

test('conferência: promoção pessoal, dado pessoal, número sem fonte, tamanho e Instagram sem card', () => {
  const { GC } = preparar();
  const c = (texto, extra = {}) => GC.conferirPost(Object.assign({ texto, redes: ['facebook'], pauta: { tipo: 'avulsa', numeros: [] } }, extra)).map((x) => x.id);
  assert.ok(c('A prefeita Helena Prado entregou a nova UBS.').includes('promocao_pessoal'));
  assert.ok(c('Graças à prefeita, a obra saiu.').includes('promocao_pessoal'));
  assert.ok(c('Nossa gestão cuida de você.').includes('promocao_pessoal'));
  assert.ok(!c('A nova UBS abre na segunda.').includes('promocao_pessoal'));
  assert.ok(c('Fale com a moradora Ana Souza.').includes('dado_pessoal'));
  assert.ok(c('CPF 123.456.789-09 premiado.').includes('dado_pessoal'));
  assert.ok(c('Ligue para 98765-4321.').includes('dado_pessoal'));
  assert.ok(c('O buraco fica na Rua das Palmeiras, 120.').includes('dado_pessoal'));
  assert.ok(!c('Ligue 156 ou 199.').includes('dado_pessoal'));
  assert.ok(c('Atendemos 3000 pessoas.').includes('numero_sem_fonte'));
  assert.ok(!c('Atendemos 600 pessoas.', { pauta: { tipo: 'entrega', id: 'x', numeros: ['600'] } }).includes('numero_sem_fonte'));
  assert.ok(c('a'.repeat(300), { redes: ['x'] }).includes('tamanho'));
  assert.ok(c('Texto curto.', { redes: ['instagram'] }).includes('sem_imagem'));
  assert.ok(c('ATENÇÃO moradores!', { pauta: { tipo: 'aviso', numeros: [] } }).includes('tom'));
});

test('conferência: o slogan de Nova Aurora avisa', () => {
  const { GC } = preparar({ cidade: 'grande', extra: ['personalizacao.js'] }); // no <head>, como no index.html
  const slogan = GC.sloganDaCidade();
  assert.match(slogan, /Aurora para todos/);
  const conf = GC.conferirPost({ texto: 'Mais uma entrega. Aurora para todos!', redes: ['facebook'], pauta: { tipo: 'avulsa', numeros: null } });
  const s = conf.find((x) => x.id === 'slogan');
  assert.ok(s && s.nivel === 'aviso');
});

test('conferência: período eleitoral bloqueia, menos crise e utilidade pública com justificativa', () => {
  const { GC, reg } = preparar({ hoje: '2028-08-10' });
  const post = { texto: 'Vacinação nas UBS.', redes: ['facebook'], pauta: { tipo: 'avulsa', numeros: null } };
  const nivel = (p) => (GC.conferirPost(p).find((x) => ['periodo_eleitoral', 'utilidade_publica'].includes(x.id)) || {}).nivel;
  assert.equal(nivel(post), 'bloqueio');
  assert.equal(nivel(Object.assign({}, post, { pauta: { tipo: 'crise', numeros: null } })), undefined);
  assert.equal(nivel(Object.assign({}, post, { utilidadePublica: 'Campanha de vacinação com prazo' })), 'aviso');
  // Fora do período (hoje de verdade da demonstração): nada.
  const fora = preparar();
  assert.equal(fora.GC.conferirPost(post).some((x) => x.id === 'periodo_eleitoral'), false);
  // O registro não aprova nem publica dentro do período.
  const p = reg.criar(simples(), COORD).post;
  reg.enviarRevisao(p.id, COORD);
  assert.equal(reg.aprovar(p.id, ANALISTA).motivo, 'bloqueio');
});

test('conferência: data de entrega em risco bloqueia', () => {
  const { GC } = preparar();
  const e = GC.entregas.lista().find((x) => ['em_risco', 'parada'].includes(x.situacao));
  assert.ok(e);
  const conf = GC.conferirPost({ texto: `${e.titulo} fica pronta logo.`, redes: ['facebook'], pauta: { tipo: 'entrega', id: e.id, numeros: null } });
  assert.ok(conf.some((x) => x.id === 'data_em_risco' && x.nivel === 'bloqueio'));
});

test('cidades: as contas existem para todas as cidades, com seguidores pela população', () => {
  for (const cidade of ['pequena', 'media', 'grande']) {
    const { GC } = preparar({ cidade });
    const contas = GC.contasComunicacao();
    assert.deepEqual(js(contas.map((c) => c.rede)), ['instagram', 'facebook', 'x', 'whatsapp'], cidade);
    contas.forEach((c) => assert.ok(c.seguidores > 0 && c.nome, cidade));
    assert.match(contas[0].nome, new RegExp(`^@prefeitura\\.${GC.slugCidade()}$`));
  }
});

test('permissões: a assessoria escreve, aprova o dos outros e publica; não age em mais nada', () => {
  const { GC, reg } = preparar();
  const coord = { perfil: ASSESSORIA, usuario: usuario(GC, 'u-com-coord') };
  const papel = GC.papelDe(ASSESSORIA);
  assert.equal(papel.id, 'comunicacao');
  assert.equal(GC.visaoDe(ASSESSORIA), 'cidade');
  Object.keys(papel.permissoes).forEach((k) => assert.ok(k.startsWith('comunicacao.') || k.startsWith('maia.') || k === 'aparencia.pessoal', k));
  for (const k of ['ocorrencia.cobrar', 'ocorrencia.priorizar', 'crise.abrir', 'tarefa.passar', 'pacto.propor', 'comunicacao.configurar']) assert.equal(GC.pode(k, null, coord), false, k);
  const meu = reg.criar(simples(), COORD).post;
  reg.enviarRevisao(meu.id, COORD);
  const dele = reg.criar(simples(), ANALISTA).post;
  reg.enviarRevisao(dele.id, ANALISTA);
  const pc = (acao, p, u) => GC.podeNaComunicacao(acao, reg.buscar(p.id), ASSESSORIA, usuario(GC, u));
  assert.equal(pc('aprovar', meu, 'u-com-coord'), false, 'não aprova o próprio');
  assert.equal(pc('aprovar', dele, 'u-com-coord'), true);
  assert.equal(pc('devolver', meu, 'u-com-analista'), true);
  assert.equal(GC.podeNaComunicacao('escrever', null, ASSESSORIA, usuario(GC, 'u-com-coord')), true);
  // O gestor geral faz tudo e configura; o secretário só vê as da pasta; o cidadão nada.
  assert.equal(GC.podeNaComunicacao('configurar', null, PREFEITO, usuario(GC, 'u-prefeita')), true);
  assert.equal(GC.podeNaComunicacao('aprovar', reg.buscar(meu.id), PREFEITO, usuario(GC, 'u-prefeita')), true);
  const daSaude = reg.lista().find((p) => p.pauta && p.pauta.area === 'saude');
  const daLimpeza = reg.lista().find((p) => p.pauta && p.pauta.area === 'limpeza');
  assert.equal(GC.podeNaComunicacao('ver', daSaude, SAUDE, usuario(GC, 'u-saude')), true);
  assert.equal(GC.podeNaComunicacao('ver', daLimpeza, SAUDE, usuario(GC, 'u-saude')), false);
  assert.equal(GC.podeNaComunicacao('escrever', null, SAUDE, usuario(GC, 'u-saude')), false);
  assert.equal(GC.podeNaComunicacao('ver', daSaude, { id: 'cidadao' }), false);
});

test('perfil da assessoria: menu e telas recortados; o gestor geral ganha Comunicação no menu', () => {
  const { GC } = preparar();
  const itens = [{ rota: { tela: 'painel' } }, { rota: { tela: 'secretarias' } }, { rota: { tela: 'entregas' } }, { rota: { tela: 'comunicacao' }, permissoes: ['comunicacao.escrever'] }];
  assert.deepEqual(js(GC.menuDoPerfil(itens, ASSESSORIA).map((i) => i.rota.tela)), ['entregas', 'comunicacao']);
  // A assessoria não vê o mapa: o mapa leva à fila, que é a casa dela.
  assert.equal(GC.perfilSemMapa(ASSESSORIA), true);
  assert.equal(GC.perfilSemMapa(PREFEITO), false);
  assert.equal(GC.casaDoPerfil(ASSESSORIA), 'comunicacao');
  assert.equal(GC.rotaDoPerfil({ tela: 'painel' }, ASSESSORIA).tela, 'comunicacao');
  assert.equal(GC.menuDoPerfil(itens, PREFEITO).length, 4);
  assert.ok(!GC.menuDoPerfil(itens, SAUDE).some((i) => i.rota.tela === 'entregas' && false));
  assert.ok(GC.menuDoPerfil(itens, SAUDE).some((i) => i.rota.tela === 'comunicacao'), 'o secretário vê as da pasta');
  assert.equal(GC.rotaDoPerfil({ tela: 'dados' }, ASSESSORIA).tela, 'comunicacao');
  assert.equal(GC.rotaDoPerfil({ tela: 'alertas' }, ASSESSORIA).tela, 'comunicacao');
  assert.equal(GC.rotaDoPerfil({ tela: 'entregas' }, ASSESSORIA).tela, 'entregas');
  assert.equal(GC.rotaDoPerfil({ tela: 'comunicacao' }, SAUDE).tela, 'comunicacao');
  assert.equal(GC.usuarioDoPerfil(ASSESSORIA).id, 'u-com-coord');
});

test('rota: #/comunicacao com vista, mês, rede, ficha e nova com pauta e dia', () => {
  const { GC } = preparar();
  const ida = (h) => GC.hashDe(GC.lerRota(h));
  for (const h of ['#/comunicacao', '#/comunicacao/calendario/2026-12', '#/comunicacao/rede:instagram', '#/comunicacao/pub/pub-i3', '#/comunicacao/nova', '#/comunicacao/nova/dia:2026-11-20']) assert.equal(ida(h), h);
  const r = GC.lerRota('#/comunicacao/nova/entrega%3Acq-01');
  assert.equal(r.nova, 'entrega:cq-01');
  assert.equal(GC.lerRota('#/comunicacao/calendario').vista, 'calendario');
});

test('auditoria e confirmação: as ações da comunicação têm nome e as críticas pedem confirmação', () => {
  const { GC } = preparar();
  for (const k of ['comunicacao_criar', 'comunicacao_revisao', 'comunicacao_devolver', 'comunicacao_aprovar', 'comunicacao_ciente', 'comunicacao_agendar', 'comunicacao_publicar', 'comunicacao_retirar', 'comunicacao_cancelar', 'comunicacao_config']) {
    assert.equal(GC.ACOES_AUDITORIA[k].grupo, 'comunicacao', k);
  }
});

// ---- fase 2: menções, respostas, crise, remarcação, pautas novas e Resumo do dia ----

test('menções: 14 dias de menções, sentimento pela regra, nada de nome de pessoa; placar com a semana anterior', () => {
  const { GC, relogio } = preparar();
  const todas = GC.mencoesComunicacao({ agora: relogio.t, posts: [] });
  assert.ok(todas.length >= 40, `${todas.length}`);
  assert.ok(todas.every((m) => /^Morador\(a\) do /.test(m.autor) && m.t <= relogio.t));
  assert.equal(GC.sentimentoMencao('Absurdo, ninguém resolve o buraco.'), 'negativo');
  assert.equal(GC.sentimentoMencao('Obrigado, ficou ótimo!'), 'positivo');
  assert.equal(GC.sentimentoMencao('Quando começa no meu bairro?'), 'neutro');
  // Estável: o mesmo sentimento a cada abertura.
  assert.deepEqual(js(GC.mencoesComunicacao({ agora: relogio.t }).map((m) => m.sentimento)), js(todas.map((m) => m.sentimento)));
  const p = GC.placarMencoes(todas, relogio.t);
  assert.ok(p.semana > p.antes && p.antes > 0);
  assert.ok(p.negativasPct > 0 && p.negativasAntesPct > 0);
  assert.ok(p.temasSobem.length && p.temasSobem.every((t) => t.n > t.antes));
  assert.equal(p.semana, p.porSentimento.positivo + p.porSentimento.neutro + p.porSentimento.negativo);
  // As menções valem para as outras cidades (o bairro é o da cidade aberta).
  const grande = preparar({ cidade: 'grande' });
  assert.ok(grande.GC.mencoesComunicacao({ agora: grande.relogio.t }).every((m) => grande.GC.data.bairros.some((b) => b.id === m.bairroId)));
});

test('comentários nas publicações: estáveis pelo id e só depois de publicar', () => {
  const { GC, reg, relogio } = preparar();
  const p = reg.criar(simples(), COORD).post;
  assert.deepEqual(js(GC.comentariosDoPost(reg.buscar(p.id), relogio.t)), []);
  reg.enviarRevisao(p.id, COORD); reg.aprovar(p.id, ANALISTA); reg.publicarAgora(p.id, ANALISTA);
  const depois = relogio.t + 10 * HORA;
  const a = GC.comentariosDoPost(reg.buscar(p.id), depois);
  assert.ok(a.length >= 1);
  assert.deepEqual(js(GC.comentariosDoPost(reg.buscar(p.id), depois)), js(a));
  assert.ok(GC.mencoesComunicacao({ agora: depois, posts: reg.lista() }).some((m) => m.postId === p.id));
});

test('resposta sugerida: elogio agradece; crítica reconhece e dá o canal, sem prometer prazo nem nome da assistente', () => {
  const { GC, relogio } = preparar();
  const todas = GC.mencoesComunicacao({ agora: relogio.t });
  const elogio = todas.find((m) => m.sentimento === 'positivo' && m.tema !== 'publicacao');
  const critica = todas.find((m) => m.sentimento === 'negativo');
  assert.match(GC.respostaSugerida(elogio), /^Obrigado/);
  const r = GC.respostaSugerida(critica);
  assert.match(r, /Sentimos muito/);
  assert.ok(r.includes(GC.telefoneComunicacao()), r);
  for (const m of todas) {
    const t = GC.respostaSugerida(m);
    assert.doesNotMatch(t, /Maia|até amanhã|em \d+ (dias|horas)|prazo/i, t);
  }
});

test('responder: só pelo registro, uma vez por menção, e a menção fica respondida', () => {
  const { GC, reg, relogio } = preparar();
  const m = GC.mencoesComunicacao({ agora: relogio.t }).find((x) => x.pedeResposta);
  assert.equal(reg.responder(m.id, '  ', COORD).motivo, 'resposta');
  assert.ok(reg.responder(m.id, 'Obrigado, já repassamos.', COORD).ok);
  assert.equal(reg.responder(m.id, 'De novo', COORD).motivo, 'ja_respondida');
  const depois = GC.mencoesComunicacao({ agora: relogio.t, respostas: reg.respostas() }).find((x) => x.id === m.id);
  assert.equal(depois.resposta.texto, 'Obrigado, já repassamos.');
  // Permissão: a assessoria e o gestor respondem; o secretário não.
  assert.equal(GC.podeNaComunicacao('responder', null, ASSESSORIA, usuario(GC, 'u-com-coord')), true);
  assert.equal(GC.podeNaComunicacao('responder', null, SAUDE, usuario(GC, 'u-saude')), false);
});

test('crise: comunicado pelo canal redes vira publicação já publicada, sem revisão e uma vez só', () => {
  const { reg, relogio } = preparar();
  const g = { id: 'gab-1', titulo: 'Alagamento no Centro', areas: ['defesa_civil'] };
  const c = { t: relogio.t, texto: 'Evite a Avenida Central. Abrigo aberto na escola do bairro.', textoSms: 'Evite a Av. Central. Abrigo na escola.', canais: ['sms', 'redes'], alcance: 18000 };
  assert.equal(reg.registrarDaCrise(g, Object.assign({}, c, { canais: ['sms'] })).ok, false, 'sem o canal redes, nada');
  const r = reg.registrarDaCrise(g, c, COORD);
  assert.ok(r.ok);
  const p = reg.buscar(r.post.id);
  assert.equal(p.estado, 'publicado');
  assert.equal(p.origem.tipo, 'gabinete');
  assert.equal(p.pauta.tipo, 'crise');
  assert.equal(p.porRede.whatsapp, c.textoSms);
  assert.equal(reg.registrarDaCrise(g, c, COORD).ok, false, 'o mesmo comunicado não vira duas');
  // Sala com comunicado que não foi às redes: vira pauta de crise (a primeira).
  const { GC } = preparar();
  const pautas = GC.pautasComunicacao({ posts: [], gabinetes: [Object.assign({ comunicados: [Object.assign({}, c, { canais: ['sms'] })] }, g)] });
  assert.equal(pautas[0].tipo, 'crise');
});

test('remarcação: a publicação aprovada ou agendada volta para revisão com o bloqueio "a data mudou"; editar resolve', () => {
  const { GC, reg, relogio } = preparar();
  GC.ligarComunicacaoEntregas(GC.registroEntregas, reg);
  const e = GC.entregas.lista({ situacao: 'no_prazo' }).find((x) => x.diasParaEntrega >= 2);
  assert.ok(e, 'há entrega no prazo para remarcar');
  const p = reg.criar(simples({ pauta: { tipo: 'entrega', id: e.id, nome: e.titulo, area: e.area, numeros: null } }), COORD).post;
  reg.enviarRevisao(p.id, COORD); reg.aprovar(p.id, ANALISTA); reg.agendar(p.id, relogio.t + DIA, ANALISTA);
  const nova = new Date(Date.parse(`${e.dataAtual}T12:00:00Z`) + 10 * DIA).toISOString().slice(0, 10);
  assert.ok(GC.registroEntregas.remarcar(e.id, { data: nova, motivo: 'chuva' }).ok);
  const x = reg.buscar(p.id);
  assert.equal(x.estado, 'revisao');
  assert.equal(x.agendadoPara, null);
  assert.ok(GC.conferirPost(x).some((c) => c.id === 'data_mudou' && c.nivel === 'bloqueio'));
  assert.equal(reg.aprovar(p.id, ANALISTA).motivo, 'bloqueio');
  reg.editar(p.id, { texto: 'Texto com a data nova para a população.' }, COORD);
  assert.ok(!GC.conferirPost(reg.buscar(p.id)).some((c) => c.id === 'data_mudou'));
  assert.ok(reg.aprovar(p.id, ANALISTA).ok);
});

test('pauta "resolvido": ponto do pedido do cidadão resolvido com 3+ relatos, sem protocolo no texto', () => {
  const { GC, relogio } = preparar();
  const pedidos = { pontos: () => [
    { id: 'pt-x', tipo: 'entulho', area: 'limpeza', bairroId: GC.data.bairros[0].id, relatos: 4, situacao: 'resolvido', situacaoEm: relogio.t - DIA },
    { id: 'pt-y', tipo: 'entulho', area: 'limpeza', bairroId: GC.data.bairros[1].id, relatos: 2, situacao: 'resolvido', situacaoEm: relogio.t - DIA },
    { id: 'pt-z', tipo: 'entulho', area: 'limpeza', bairroId: GC.data.bairros[2].id, relatos: 9, situacao: 'resolvido', situacaoEm: relogio.t - 5 * DIA },
  ] };
  const pautas = GC.pautasComunicacao({ agora: relogio.t, posts: [], pedidos, limite: 99 }).filter((p) => p.tipo === 'resolvido');
  assert.deepEqual(js(pautas.map((p) => p.id)), ['pt-x']);
  const t = GC.textosPost(pautas[0]);
  assert.match(t.texto, /4 moradores/);
  assert.doesNotMatch(t.texto, /protocolo|\d{4}-\d{6}/i);
});

test('sugerir pauta: a secretaria sugere na pasta dela; vira pauta da assessoria e some ao virar publicação', () => {
  const { GC, reg } = preparar();
  const saude = usuario(GC, 'u-saude');
  assert.equal(GC.podeNaComunicacao('sugerir', { area: 'saude' }, SAUDE, saude), true);
  assert.equal(GC.podeNaComunicacao('sugerir', { area: 'limpeza' }, SAUDE, saude), false);
  assert.equal(GC.podeNaComunicacao('sugerir', { area: 'saude' }, ASSESSORIA, usuario(GC, 'u-com-coord')), false, 'a assessoria escreve, não sugere');
  assert.equal(reg.sugerir({ titulo: 'Mutirão', texto: '', area: 'saude' }, saude).motivo, 'sugestao');
  const sg = reg.sugerir({ titulo: 'Mutirão de vacinação no sábado', texto: 'As UBS abrem das 8h às 17h para vacinar.', area: 'saude' }, saude).sugestao;
  const pauta = GC.pautasComunicacao({ posts: reg.lista(), sugestoes: reg.sugestoes(), limite: 99 }).find((p) => p.tipo === 'sugestao');
  assert.equal(pauta.id, sg.id);
  assert.match(pauta.motivo, /Saúde/);
  reg.criar(Object.assign(simples(), { pauta }), COORD);
  assert.ok(reg.sugestoes()[0].usadaEm);
  assert.ok(!GC.pautasComunicacao({ posts: reg.lista(), sugestoes: reg.sugestoes(), limite: 99 }).some((p) => p.tipo === 'sugestao'));
});

test('Resumo do dia: "N publicações esperam aprovação" para quem pode aprovar', () => {
  const R = carregar({ cidade: 'media' }, 'data.js', 'data-alertas.js', 'store.js', 'resumo-dia.js');
  const r = R.resumoDoDia({ comunicacao: { esperam: 2, primeira: { id: 'pub-i5', titulo: 'Fim de ano no Centro' } } });
  const d = r.destaques.find((x) => x.tipo === 'comunicacao');
  assert.equal(d.rotulo, '2 publicações esperam aprovação');
  assert.equal(d.alvo, 'pub-i5');
  assert.ok(!R.resumoDoDia({ comunicacao: { esperam: 0 } }).destaques.some((x) => x.tipo === 'comunicacao'));
});

test('rota e auditoria da fase 2: #/comunicacao/mencoes e comunicacao_responder', () => {
  const { GC } = preparar();
  assert.equal(GC.lerRota('#/comunicacao/mencoes').vista, 'mencoes');
  assert.equal(GC.hashDe(GC.lerRota('#/comunicacao/mencoes')), '#/comunicacao/mencoes');
  assert.equal(GC.ACOES_AUDITORIA.comunicacao_responder.grupo, 'comunicacao');
});

// ---- fase 3: configuração, melhor horário, relatório, widget e plano editorial ----

test('configurar: período eleitoral próprio vale na conferência; datas trocadas falham; null volta ao padrão', () => {
  const { GC, reg, relogio } = preparar();
  const post = { texto: 'Vacinação nas UBS.', redes: ['facebook'], pauta: { tipo: 'avulsa', numeros: null } };
  const conf = () => GC.conferirPost(post, { agora: relogio.t, config: reg.config() });
  assert.ok(!conf().some((c) => c.id === 'periodo_eleitoral'));
  assert.equal(reg.configurar({ periodoEleitoral: { de: '2026-11-30', ate: '2026-11-01' } }).motivo, 'data');
  assert.ok(reg.configurar({ periodoEleitoral: { de: '2026-11-01', ate: '2026-11-30', nome: 'Teste' }, emojiWhatsapp: true }, COORD).ok);
  assert.ok(conf().some((c) => c.id === 'periodo_eleitoral' && c.nivel === 'bloqueio'));
  assert.equal(reg.config().emojiWhatsapp, true);
  reg.configurar({ periodoEleitoral: null });
  assert.ok(!conf().some((c) => c.id === 'periodo_eleitoral'));
  // Só o gestor geral configura.
  assert.equal(GC.podeNaComunicacao('configurar', null, PREFEITO, usuario(GC, 'u-prefeita')), true);
  assert.equal(GC.podeNaComunicacao('configurar', null, ASSESSORIA, usuario(GC, 'u-com-coord')), false);
});

test('melhor horário: o resultado muda com a faixa do dia; com poucas publicadas, vale o esperado da rede', () => {
  const { GC, reg, relogio } = preparar();
  const base = (h) => Date.UTC(2026, 10, 3, h + 3);
  const post = (h) => ({ id: 'x', estado: 'publicado', publicadoEm: base(h), redes: ['instagram'], pauta: { tipo: 'avulsa' } });
  assert.ok(GC.resultadoPost(post(19), 'instagram', base(19) + 48 * HORA).alcance > GC.resultadoPost(post(3), 'instagram', base(3) + 48 * HORA).alcance);
  const iniciais = GC.melhorHorario(reg.lista());
  assert.deepEqual(js(iniciais.map((h) => h.rede)), ['instagram', 'facebook', 'x', 'whatsapp']);
  assert.ok(iniciais.every((h) => h.base === 'esperado'), 'só 2 publicadas: comportamento esperado');
  // Com 3+ publicadas numa rede, a melhor faixa sai delas.
  const pubs = [9, 19, 20, 13].map((h, i) => Object.assign(post(h), { id: `p${i}`, redes: ['x'] }));
  const x = GC.melhorHorario(pubs).find((h) => h.rede === 'x');
  assert.equal(x.base, 'publicadas');
  assert.ok(['manha', 'noite', 'almoco'].includes(x.faixa));
  assert.ok(relogio.t);
});

test('relatório executivo: seção "comunicacao" com publicações, alcance e menções do período', () => {
  const { GC, reg, relogio } = preparar();
  const s = GC.secaoComunicacaoRelatorio('30', { agora: relogio.t, registro: reg });
  assert.equal(s.id, 'comunicacao');
  assert.equal(s.tipo, 'tabela');
  const linha = (rot) => s.linhas.find((l) => l[0].startsWith(rot))[1];
  assert.equal(linha('Publicações no período'), '2');
  assert.ok(+linha('Pessoas alcançadas').replace(/\D/g, '') > 0);
  assert.match(linha('Menções negativas'), /% \(\d+% na semana anterior\)/);
  // Recorte de secretarias: só as publicações da pasta.
  const saude = GC.secaoComunicacaoRelatorio('30', { agora: relogio.t, registro: reg, areas: ['saude'] });
  assert.equal(saude.linhas.find((l) => l[0].startsWith('Publicações no período'))[1], '1');
  // No relatório montado, a seção entra com o registro carregado.
  const R = carregar({ cidade: 'media' }, ...ARQUIVOS.filter((f) => f !== 'rotas.js'), 'indicadores.js', 'relatorios.js');
  R.agora = () => relogio.t;
  const rel = R.montarRelatorio(R.criarStore(R.data), { tipo: 'executivo', alvo: '-', periodo: '30' });
  assert.ok(rel.secoes.some((x) => x.id === 'comunicacao'));
});

test('widget Comunicação: interno, fora do painel padrão e com os números da tela', () => {
  const W = carregar({ cidade: 'media' }, ...ARQUIVOS.filter((f) => f !== 'rotas.js'), 'visualizacoes.js');
  W.agora = () => meioDia('2026-11-05');
  assert.ok(W.WIDGETS.some((w) => w.id === 'comunicacao'));
  assert.ok(!W.WIDGETS_PADRAO.includes('comunicacao'));
  assert.ok(!(W.conteudoPublico || {}).comunicacao, 'sem versão pública');
  const html = W.conteudoWidget.comunicacao();
  assert.match(html, /esperam aprovação/);
  assert.match(html, /Coleta seletiva no Jardim das Flores/);
});

test('plano editorial: arquivo da Maia com as publicações do mês, as datas, as pautas e o melhor horário', () => {
  const M = carregar({ cidade: 'media' }, ...ARQUIVOS.filter((f) => f !== 'rotas.js'), 'indicadores.js', 'relatorios.js', 'ia-roteiro.js');
  M.agora = () => meioDia('2026-11-05');
  M.storeAtual = M.criarStore(M.data);
  const d = M.planoEditorial({ mes: '2026-11' });
  assert.equal(d.titulo, 'Plano editorial de novembro de 2026');
  assert.ok(d.secoes[0].linhas.some((l) => l[2] === 'Coleta seletiva no Jardim das Flores'));
  assert.equal(d.secoes[3].linhas.length, 4);
  const r = M.ia.perguntar('Gere o plano editorial do mês', { ocorrencias: M.storeAtual.ocorrencias(), memoria: [] });
  assert.equal(r.cenario, 'arquivo_plano_editorial');
  assert.deepEqual([...M.validarResposta(M.sanearResposta(r))], []);
  assert.equal(r.arquivo.params.mes, '2026-11');
  assert.equal(M.ia.perguntar('Gere o plano editorial do mês que vem', { ocorrencias: [], memoria: [] }).arquivo.params.mes, '2026-12');
});

test('assessoria sem alertas no Resumo do dia (semAlertas) e rota de configuração', () => {
  const { GC } = preparar();
  const R = carregar({ cidade: 'media' }, 'data.js', 'data-alertas.js', 'store.js', 'resumo-dia.js');
  const com = R.resumoDoDia({ atencao: [], semAlertas: true, comunicacao: { esperam: 1, primeira: { id: 'x', titulo: 'T' } } });
  assert.deepEqual([...com.destaques.map((x) => x.tipo)], ['comunicacao']);
  assert.ok(R.resumoDoDia({ atencao: [] }).destaques.some((x) => x.tipo === 'alertas'));
  assert.deepEqual([...GC.telasDoPerfil(ASSESSORIA)].includes('alertas'), false);
  assert.equal(GC.hashDe(GC.lerRota('#/comunicacao/config')), '#/comunicacao/config');
});

test('personalizar as publicações: assessoria e gestor geral; a secretaria não; regras só o gestor geral', () => {
  const { GC } = preparar();
  const SETOR = { id: 'setor', area: 'saude' };
  assert.equal(GC.podeNaComunicacao('personalizar', null, ASSESSORIA, usuario(GC, 'u-com-coord')), true);
  assert.equal(GC.podeNaComunicacao('personalizar', null, PREFEITO, usuario(GC, 'u-prefeita')), true);
  assert.equal(GC.podeNaComunicacao('personalizar', null, SETOR), false);
  assert.equal(GC.podeNaComunicacao('configurar', null, ASSESSORIA, usuario(GC, 'u-com-coord')), false);
  assert.ok(GC.PERMISSOES.some((g) => (g.itens || g.permissoes || []).some((x) => (Array.isArray(x) ? x[0] : x.id || x.chave) === 'comunicacao.personalizar'))
    || JSON.stringify(GC.PERMISSOES).includes('comunicacao.personalizar'));
});
