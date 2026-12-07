const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Jeito de usar (js/uso.js e js/modulos.js): níveis da preferência, primeiro acesso, catálogo de módulos por
// perfil, jeitos prontos, menu com "Mais funções" e os cartões da tela Início.
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js', 'data-gestao.js',
  'data-usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'caixa-entrada.js', 'tarefas.js', 'ouvidoria.js', 'uso.js', 'modulos.js'];
const js = (v) => JSON.parse(JSON.stringify(v));

function preparar() {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  GC.agora = () => new Date(2026, 10, 5, 10).getTime();
  return GC;
}
const usuario = (GC, filtro) => GC.data.usuarios.find(filtro);

test('níveis: fábrica, fábrica do diretor de unidade, prefeitura e pessoal (vence o último)', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 1 });
  const prefeita = usuario(GC, (u) => u.perfil === 'prefeito' && !u.papel);
  const secretario = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) !== 'unidade');
  const diretor = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) === 'unidade');
  // De fábrica, o Início é o hub (o mapa abre em tela cheia, com o menu ao lado).
  assert.equal(uso.vale(prefeita).modo, 'cartoes');
  assert.equal(uso.vale(secretario).modo, 'cartoes');
  // O diretor de unidade abre na lista "Hoje" sem ninguém configurar.
  assert.equal(uso.vale(diretor).modo, 'lista');
  assert.equal(uso.vale(diretor).origem.modo, 'fabrica');
  // A prefeitura vence a fábrica; a pessoa vence a prefeitura.
  uso.salvarPrefeitura({ modo: 'mapa' });
  assert.equal(uso.vale(secretario).modo, 'mapa');
  assert.equal(uso.vale(secretario).origem.modo, 'prefeitura');
  uso.salvarPessoal(secretario, { modo: 'cartoes' });
  assert.equal(uso.vale(secretario).modo, 'cartoes');
  assert.equal(uso.vale(secretario).origem.modo, 'pessoal');
  // ?jeito= vale só na aba, por cima de tudo.
  assert.equal(uso.vale(secretario, { forcarModo: 'lista' }).modo, 'lista');
  assert.equal(uso.vale(secretario, { forcarModo: 'outro' }).modo, 'cartoes');
});

test('o nível pessoal guarda só o que difere do de cima; limpar volta ao padrão', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 7 });
  const diretor = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) === 'unidade');
  uso.salvarPessoal(diretor, { modo: 'lista', modulos: ['caixa', 'demandas'], jeito: 'executo', letra: 'normal' });
  const p = js(uso.pessoal(diretor));
  assert.equal(p.modo, undefined, 'a lista já é o padrão do diretor: não guarda');
  assert.equal(p.letra, undefined, 'letra normal é a de fábrica: não guarda');
  assert.deepEqual(p.modulos, ['caixa', 'demandas']);
  assert.equal(p.vistoEm, 7);
  uso.limparPessoal(diretor);
  assert.equal(uso.pessoal(diretor), null);
  assert.equal(uso.vale(diretor).modulos, null);
  // Valor inválido não entra.
  uso.salvarPessoal(diretor, { modo: 'tela-cheia', modulos: 'x', letra: 'enorme', contraste: 'alto', explicar: 'sim' });
  const v = uso.vale(diretor);
  assert.equal(v.modo, 'lista');
  assert.equal(v.letra, 'normal');
  assert.equal(v.contraste, 'normal');
  assert.equal(v.explicar, false);
  // Leitura guardada vale; a casa do modo Lista é o Início.
  uso.salvarPessoal(diretor, { letra: 'maior', contraste: 'reforcado', explicar: true });
  assert.equal(uso.vale(diretor).letra, 'maior');
  assert.equal(uso.vale(diretor).contraste, 'reforcado');
  assert.equal(uso.vale(diretor).explicar, true);
});

test('primeiro acesso: sozinho só com login; na demonstração, só quando pedido; a prefeitura pode desligar', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 1 });
  const u = usuario(GC, (x) => x.perfil === 'setor');
  assert.equal(uso.precisaBoasVindas(u, {}), false);
  assert.equal(uso.precisaBoasVindas(u, { login: true }), true);
  assert.equal(uso.precisaBoasVindas(u, { forcar: true }), true);
  uso.salvarPessoal(u, {});
  assert.equal(uso.precisaBoasVindas(u, { login: true }), false, 'já viu');
  assert.equal(uso.precisaBoasVindas(u, { forcar: true }), true, 'pedido abre mesmo visto');
  const outro = usuario(GC, (x) => x.perfil === 'setor' && x.id !== u.id);
  uso.salvarPrefeitura({ boasVindas: false });
  assert.equal(uso.precisaBoasVindas(outro, { login: true }), false);
  // Limpar mantendo o visto: o fluxo não volta a abrir sozinho.
  uso.limparPessoal(u, { manterVisto: true });
  assert.ok(uso.pessoal(u).vistoEm);
});

test('módulos por perfil: só os que têm tela aberta no perfil', () => {
  const GC = preparar();
  const cidade = GC.resolverPerfil('prefeito');
  const setor = GC.resolverPerfil('setor', 'saude');
  const ids = (p) => js(GC.modulosDoPerfil(p).map((m) => m.id));
  for (const p of [cidade, setor]) {
    GC.modulosDoPerfil(p).forEach((m) => {
      const rota = m.rota(p);
      assert.equal(GC.rotaDoPerfil(rota, p).tela, rota.tela, `${m.id} abre no perfil`);
      assert.equal(GC.motivoNegado(rota, p), null);
    });
  }
  assert.ok(!ids(cidade).includes('caixa'), 'o "Para fazer hoje" é do secretário');
  assert.ok(ids(setor).includes('caixa'));
  assert.ok(ids(cidade).includes('alertas'));
  // O cidadão não tem módulo nenhum.
  assert.deepEqual(ids(GC.resolverPerfil('cidadao')), []);
  // A assessoria de comunicação só recebe o que as telas dela abrem.
  const asse = Object.assign(GC.resolverPerfil('prefeito'), { papel: 'comunicacao' });
  const telas = GC.telasDoPerfil(asse);
  GC.modulosDoPerfil(asse).forEach((m) => assert.ok(telas.includes(m.rota(asse).tela), m.id));
  assert.ok(ids(asse).includes('comunicacao'));
  assert.ok(!ids(asse).includes('alertas'));
  // Todo emoji do catálogo tem ícone.
  GC.MODULOS.forEach((m) => assert.ok(GC.ICONES[m.emoji], `${m.id}: ${m.emoji}`));
});

test('jeitos prontos: cada um só preenche módulos do perfil; o marcado de início segue o perfil', () => {
  const GC = preparar();
  const cidade = GC.resolverPerfil('prefeito');
  const setor = GC.resolverPerfil('setor', 'saude');
  const diretor = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) === 'unidade');
  for (const p of [cidade, setor]) {
    const meus = GC.modulosDoPerfil(p).map((m) => m.id);
    GC.jeitosDoPerfil(p).forEach((j) => {
      const r = GC.aplicarJeito(j.id, p);
      r.modulos.forEach((id) => assert.ok(meus.includes(id), `${j.id}: ${id}`));
      assert.ok(r.modulos.length >= 1);
    });
  }
  assert.equal(GC.jeitoInicial(cidade), 'cidade');
  assert.equal(GC.jeitoInicial(setor), 'pasta');
  assert.equal(GC.jeitoInicial(GC.resolverPerfil('setor', diretor.area), diretor), 'executo');
  assert.deepEqual(js(GC.jeitosDoPerfil(cidade).map((j) => j.id)), ['cidade', 'simples']);
  assert.ok(GC.aplicarJeito('simples', setor).modulos.length <= 4);
  // O jeito simples traz a leitura mais fácil; "Faço o que me passam" abre na lista.
  assert.equal(GC.aplicarJeito('simples', setor).letra, 'grande');
  assert.equal(GC.aplicarJeito('simples', setor).explicar, true);
  assert.equal(GC.aplicarJeito('pasta', setor).letra, 'normal');
  assert.equal(GC.aplicarJeito('executo', setor).modo, 'lista');
  // "Precisam de você" vem sugerido ao gestor geral, mas não é forçado: escolher sem ele vale.
  assert.ok(GC.modulosSugeridos(cidade).includes('alertas'));
  assert.deepEqual(js(GC.modulosEscolhidos({ modulos: ['metas'] }, cidade)), ['metas']);
  assert.deepEqual(js(GC.modulosEscolhidos({ modulos: [] }, cidade)), []);
  // Módulo que o perfil perdeu some sem erro.
  assert.deepEqual(js(GC.modulosEscolhidos({ modulos: ['caixa', 'metas'] }, cidade)), ['metas']);
});

test('menu: topo com os escolhidos na ordem; nada some nem aparece a mais', () => {
  const GC = preparar();
  const setor = GC.resolverPerfil('setor', 'saude');
  const itens = GC.menuDoPerfil([], setor);
  const semEscolha = GC.menuDoUso(itens, null, setor);
  assert.equal(semEscolha.recolhidos.length, 0);
  assert.equal(semEscolha.topo.length, itens.filter((i) => !i.grupo).length);
  const m = GC.menuDoUso(itens, ['demandas', 'caixa', 'entregas'], setor);
  assert.deepEqual(js(m.topo.map((i) => i.modulo)), ['demandas', 'entregas'], 'o "Para fazer hoje" não tem item no menu');
  // topo + recolhidos cobrem o menu do perfil inteiro (o topo pode trazer módulos do menu ⋯).
  const telasMenu = itens.filter((i) => !i.grupo).map((i) => i.rota.tela);
  const telasUso = [...m.topo, ...m.recolhidos].map((i) => i.rota.tela);
  telasMenu.forEach((t) => assert.ok(telasUso.includes(t), t));
  assert.equal(new Set(telasUso).size, telasUso.length, 'sem repetir');
  const disp = GC.modulosDoPerfil(setor).map((x) => x.id);
  m.topo.forEach((i) => assert.ok(disp.includes(i.modulo)));
});

test('cartões do Início: leem as fontes das telas; com gabinete aberto, ele vem primeiro', () => {
  const GC = preparar();
  const setor = GC.resolverPerfil('setor', 'saude');
  GC.perfil = setor;
  const store = GC.criarStore(GC.data);
  const ctx = { perfil: setor, usuario: null, store, areas: ['saude'], atencao: store.atencao(['saude']).todas.length, gabinetes: [], caixa: () => ({ total: 3 }), agora: GC.agora() };
  const cartoes = GC.cartoesDoInicio(ctx, ['alertas', 'caixa', 'entregas', 'contratos', 'orcamento', 'metas']);
  const por = Object.fromEntries(cartoes.map((c) => [c.id, c]));
  assert.equal(por.alertas.numero, ctx.atencao, 'o mesmo número do botão Alertas');
  assert.equal(por.caixa.numero, 3);
  assert.equal(por.entregas.numero, GC.entregas.resumo({ areas: ['saude'] }).proximas30.length);
  assert.equal(por.contratos.numero, GC.contratos.resumo({ areas: ['saude'] }).precisamDecisao.length);
  // O liquidado da pasta, o mesmo "executado" da tela de Orçamento (e nunca "NaN%").
  assert.equal(por.orcamento.numero, `${Math.round(GC.orcamento.execucao({ area: 'saude' }).areas[0].liquidadoPct)}%`);
  assert.match(por.orcamento.numero, /^\d+%$/);
  const daCidade = GC.cartaoDoModulo(GC.moduloPorId('orcamento'), Object.assign({}, ctx, { perfil: GC.resolverPerfil('prefeito'), areas: null }));
  assert.match(String(daCidade.numero), /^\d+%$/);
  cartoes.forEach((c) => { assert.ok(!/NaN|undefined/.test(`${c.numero} ${c.frase}`), c.id); assert.ok(c.frase, c.id); assert.ok(c.acao, c.id); assert.ok(['ok', 'atencao', 'critico'].includes(c.nivel), c.id); });
  // Gabinete aberto: o cartão dele vem primeiro, mesmo sem ser escolhido.
  const comCrise = GC.cartoesDoInicio(Object.assign({}, ctx, { gabinetes: [{ id: 'g1', titulo: 'Alagamento no Centro' }] }), ['alertas']);
  assert.deepEqual(js(comCrise.map((c) => c.id)), ['crise', 'alertas']);
  // Nenhum módulo escolhido: grade vazia (o gestor geral também).
  assert.deepEqual(js(GC.cartoesDoInicio(ctx, [])), []);
});

test('lista "Hoje": uma linha por coisa, em agora, hoje e esta semana, com o verbo no botão', () => {
  const GC = preparar();
  const setor = GC.resolverPerfil('setor', 'saude');
  GC.perfil = setor;
  const store = GC.criarStore(GC.data);
  const oc = store.atencao(['saude']).todas[0];
  const agora = GC.agora();
  // A caixa traz a mesma ocorrência do alerta: aparece uma vez só (a da caixa, que vem primeiro na ordem).
  const caixa = { itens: [
    { tipo: 'cobranca', ocorrenciaId: oc.id, titulo: oc.titulo, texto: 'Responder até 14h', naAba: true },
    { tipo: 'ouvidoria', ouvidoriaProtocolo: 'OUV-1', titulo: 'Reclamação', texto: 'vence em 3 dias', venceEm: agora + 3 * 86400000 },
    { tipo: 'contrato_decidir', contratoId: 'ct-1', titulo: 'Contrato vence sem decisão', texto: '' },
  ], total: 3 };
  const ctx = { perfil: setor, usuario: null, store, areas: ['saude'], atencao: 0, gabinetes: [], caixa: () => caixa, agora };
  const r = GC.itensDeHoje(ctx, ['caixa', 'alertas', 'demandas']);
  const todos = r.grupos.flatMap((g) => g.itens);
  const chaves = todos.map((i) => i.chave);
  assert.equal(new Set(chaves).size, chaves.length, 'sem repetir');
  assert.equal(chaves.filter((c) => c === `o:${oc.id}`).length, 1);
  assert.equal(todos.find((i) => i.chave === `o:${oc.id}`).modulo, 'caixa');
  assert.equal(r.grupos[0].id, 'agora');
  assert.equal(todos.find((i) => i.chave === 'c:ouvidoria:OUV-1').urgencia, 'semana');
  assert.equal(todos.find((i) => i.chave === 'c:contrato_decidir:ct-1').urgencia, 'hoje');
  todos.forEach((i) => { assert.ok(i.acao, i.chave); assert.ok(i.abrir, i.chave); });
  // A ordem dos grupos é sempre agora → hoje → esta semana.
  const ordem = js(r.grupos.map((g) => g.id));
  assert.deepEqual(ordem, ['agora', 'hoje', 'semana'].filter((g) => ordem.includes(g)));
  // Com gabinete aberto, a sala entra em "Agora" mesmo sem o módulo escolhido.
  const comCrise = GC.itensDeHoje(Object.assign({}, ctx, { gabinetes: [{ id: 'g1', titulo: 'Alagamento' }] }), ['caixa']);
  assert.equal(comCrise.grupos[0].itens[0].chave, 'g:g1');
  // Nada pendente: sem grupos.
  assert.equal(GC.itensDeHoje(Object.assign({}, ctx, { caixa: () => ({ itens: [], total: 0 }) }), ['caixa']).grupos.length, 0);
});

test('"Esperam a sua decisão": só na visão da cidade, lê os registros de cada tela e vem no topo do Início', () => {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS, 'cobrancas.js', 'ajudas.js', 'acoes-prefeito.js', 'pactos.js', 'orcamento-registro.js');
  GC.agora = () => new Date(2026, 10, 5, 10).getTime();
  const cidade = GC.resolverPerfil('prefeito');
  const setor = GC.resolverPerfil('setor', 'saude');
  const ids = (p) => GC.modulosDoPerfil(p).map((m) => m.id);
  assert.ok(ids(cidade).includes('decisoes'));
  assert.ok(!ids(setor).includes('decisoes'), 'a pasta tem o "Para fazer hoje"');
  assert.ok(!ids(Object.assign(GC.resolverPerfil('prefeito'), { papel: 'comunicacao' })).includes('decisoes'), 'a assessoria não decide');
  assert.ok(!ids(Object.assign(GC.resolverPerfil('prefeito'), { papel: 'acompanhamento' })).includes('decisoes'), 'quem só acompanha não decide');
  assert.ok(GC.modulosSugeridos(cidade).includes('decisoes'));
  assert.deepEqual(js(GC.aplicarJeito('simples', cidade).modulos), ['decisoes', 'alertas', 'metas', 'orcamento']);

  GC.perfil = cidade;
  const store = GC.criarStore(GC.data);
  const prefeita = usuario(GC, (u) => u.perfil === 'prefeito' && !u.papel);
  const ctx = { perfil: cidade, usuario: prefeita, store, areas: null, atencao: store.atencao().todas.length, gabinetes: [], agora: GC.agora() };
  // Sem nada esperando: não entra sozinho no Início; escolhido, fica (vazio).
  assert.deepEqual(js(GC.decisoesDoGestor(ctx)), []);
  assert.ok(!GC.cartoesDoInicio(ctx, ['alertas']).some((c) => c.id === 'decisoes'));
  assert.equal(GC.cartoesDoInicio(ctx, ['alertas', 'decisoes'])[0].id, 'decisoes');

  // Um remanejamento conferido (decidir) e um pendente (dar parecer), dos exemplos; e um pedido de mais prazo.
  GC.registroOrcamento = GC.criarRegistroOrcamento({ exemplos: GC.exemplosRemanejamento });
  const oc = store.atencao().todas[0];
  assert.ok(store.prorrogar(oc.id, { minutos: 20 * 1440, motivo: 'Peça importada' }));
  const dec = GC.decisoesDoGestor(ctx);
  const tipos = dec.map((d) => d.tipo);
  assert.ok(tipos.includes('remanejamento'), 'o conferido espera a decisão');
  assert.ok(tipos.includes('parecer'), 'o pendente espera o parecer');
  assert.equal(dec[0].tipo, 'prorrogacao', 'o de prazo vem primeiro');
  assert.equal(dec[0].chave, `o:${oc.id}`);
  dec.forEach((d) => { assert.ok(d.acao && d.titulo && d.abrir, d.chave); assert.ok(!/NaN|undefined/.test(`${d.titulo} ${d.texto}`), d.chave); });

  // O cartão conta a mesma lista; entra sozinho no topo, depois do gabinete aberto.
  const c = GC.cartaoDoModulo(GC.moduloPorId('decisoes'), ctx);
  assert.equal(c.numero, dec.length);
  assert.equal(c.nivel, 'critico');
  assert.deepEqual(js(GC.cartoesDoInicio(ctx, ['alertas']).map((x) => x.id)), ['decisoes', 'alertas']);
  assert.deepEqual(js(GC.cartoesDoInicio(Object.assign({}, ctx, { gabinetes: [{ id: 'g1', titulo: 'Chuva' }] }), ['alertas']).map((x) => x.id)), ['crise', 'decisoes', 'alertas']);
  // Na lista "Hoje", a ocorrência aparece uma vez, com o rótulo da decisão (e não o de Pendentes).
  const hoje = GC.itensDeHoje(ctx, ['alertas']).grupos.flatMap((g) => g.itens);
  const daOc = hoje.filter((i) => i.chave === `o:${oc.id}`);
  assert.equal(daOc.length, 1);
  assert.equal(daOc[0].modulo, 'decisoes');
  assert.equal(daOc[0].rotulo, 'Pedido de mais prazo');
  // O menu não ganha item (o bloco mora no Início) e o selo não vai para outra tela.
  assert.ok(!GC.menuDoUso(GC.menuDoPerfil([], cidade), ['decisoes', 'alertas'], cidade).topo.some((i) => i.modulo === 'decisoes'));
  assert.equal(GC.atencaoPorTela(ctx, cidade).inicio, undefined);
});

test('cartão Pendentes: o mesmo número do botão Alertas (ocorrências mais cobranças esperando)', () => {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS, 'resumo-dia.js');
  GC.agora = () => new Date(2026, 10, 5, 10).getTime();
  const cidade = GC.resolverPerfil('prefeito');
  GC.perfil = cidade;
  const store = GC.criarStore(GC.data);
  const ctx = { perfil: cidade, usuario: null, store, areas: null, atencao: 16, cobrancas: 2, gabinetes: [], agora: GC.agora() };
  const c = GC.cartaoDoModulo(GC.moduloPorId('alertas'), ctx);
  assert.equal(c.numero, 18);
  assert.equal(c.rotulo, 'precisam de você');
  // A urgência alta é contada entre as ocorrências de Pendentes, como no Resumo do dia.
  const altas = store.atencao().todas.filter((o) => o.severidade === 'critica').length;
  const frase = (d) => `${d.charAt(0).toUpperCase()}${d.slice(1)}.`;
  assert.equal(c.frase, frase(GC.textoPrecisamDeVoce(16, 2, altas).detalhe));
  assert.match(c.frase, /^16 ocorrências .* e 2 cobranças.$/);
  assert.equal(GC.cartaoDoModulo(GC.moduloPorId('alertas'), Object.assign({}, ctx, { cobrancas: 0 })).frase, frase(GC.textoPrecisamDeVoce(16, 0, altas).detalhe));
});

test('Início: os que pedem atenção ficam grandes (crítico primeiro); os em dia viram uma linha', () => {
  const GC = preparar();
  const c = (id, nivel, extra = {}) => Object.assign({ id, nivel, nome: id, numero: null, rotulo: '', frase: `${id}.`, acao: 'Abrir' }, extra);
  const lista = [c('mapa', 'ok'), c('alertas', 'atencao'), c('crise', 'ok', { numero: 0, rotulo: 'gabinetes abertos', frase: 'Nenhuma sala de crise aberta.' }), c('metas', 'critico'), c('orcamento', 'atencao'), c('entregas', 'critico')];
  const r = GC.separarCartoesInicio(lista);
  // Dentro do nível, a ordem que a pessoa escolheu.
  assert.deepEqual(js(r.grandes.map((x) => x.id)), ['metas', 'entregas', 'alertas', 'orcamento']);
  assert.deepEqual(js(r.emDia.map((x) => x.id)), ['mapa', 'crise']);
  // Zero ou sem número: a frase, sem o ponto; com número, o número e o rótulo.
  assert.equal(GC.linhaEmDia(r.emDia[1]), 'Nenhuma sala de crise aberta');
  assert.equal(GC.linhaEmDia(c('mapa', 'ok', { numero: 44, rotulo: 'ocorrências abertas' })), '44 ocorrências abertas');
  // Nada pedindo atenção: nenhum grande; todos em "Em dia", na ordem escolhida.
  const calmo = GC.separarCartoesInicio([c('mapa', 'ok'), c('metas', 'ok')]);
  assert.equal(calmo.grandes.length, 0);
  assert.deepEqual(js(calmo.emDia.map((x) => x.id)), ['mapa', 'metas']);
});

test('cartão Secretarias: quantas estão em atenção ou críticas, pela mesma situação da tela', () => {
  const GC = preparar();
  const cidade = GC.resolverPerfil('prefeito');
  GC.perfil = cidade;
  const store = GC.criarStore(GC.data);
  const ctx = { perfil: cidade, usuario: null, store, areas: null, atencao: 0, gabinetes: [], agora: GC.agora() };
  const ps = store.pulsos();
  const c = GC.cartaoDoModulo(GC.moduloPorId('secretaria'), ctx);
  assert.equal(c.numero, ps.filter((p) => p.status !== 'em_dia').length);
  assert.equal(c.nivel, ps.some((p) => p.status === 'critico') ? 'critico' : c.numero ? 'atencao' : 'ok');
  assert.ok(!/NaN|undefined/.test(c.frase));
  // A pasta continua com a página dela, sem número.
  const setor = GC.resolverPerfil('setor', 'saude');
  assert.equal(GC.cartaoDoModulo(GC.moduloPorId('secretaria'), Object.assign({}, ctx, { perfil: setor, areas: ['saude'] })).numero, null);
});

test('"Ouvir o resumo": a manchete, as decisões e o que pede atenção, só com o que já está nos cartões', () => {
  const GC = preparar();
  const agora = new Date(2026, 10, 5, 15).getTime();
  const cartoes = [
    { id: 'decisoes', nivel: 'atencao', itens: [{ rotulo: 'Remanejamento para decidir', titulo: 'R$ 0,8 mi para o transporte escolar' }, { rotulo: 'Publicação para aprovar', titulo: 'Fim de ano' }] },
    { id: 'mapa', nome: 'Mapa da cidade', nivel: 'ok', numero: 44, rotulo: 'ocorrências abertas' },
    { id: 'alertas', nome: 'Pendentes', nivel: 'critico', numero: 16, rotulo: 'precisam de você' },
    { id: 'metas', nome: 'Plano de governo', nivel: 'critico', numero: 7, rotulo: 'compromissos críticos' },
  ];
  const t = GC.textoResumoFalado({ usuario: { nome: 'Helena Prado' }, agora, manchete: { texto: '8 ocorrências de urgência alta, 6 fora do prazo', sub: 'Limpeza Urbana concentra os atrasos' }, cartoes });
  assert.equal(t, 'Boa tarde, Helena. 8 ocorrências de urgência alta, 6 fora do prazo. Limpeza Urbana concentra os atrasos. '
    + '2 coisas esperam a sua decisão. A primeira: Remanejamento para decidir, R$ 0,8 mi para o transporte escolar. '
    + 'Pendentes: 16 precisam de você. Plano de governo: 7 compromissos críticos.');
  // O que está em dia não entra; sem decisões, diz que nada espera.
  const calmo = GC.textoResumoFalado({ agora, cartoes: [{ id: 'decisoes', nivel: 'ok', itens: [] }, { id: 'mapa', nome: 'Mapa', nivel: 'ok', numero: 3, rotulo: 'abertas' }] });
  assert.equal(calmo, 'Boa tarde. Nada espera a sua decisão agora.');
});

test('forma de cada tela de coleção: por pessoa, só as formas conhecidas, null volta ao padrão', () => {
  const GC = preparar();
  const uso = GC.criarUsoPainel({ agora: () => 3 });
  const prefeita = usuario(GC, (u) => u.perfil === 'prefeito' && !u.papel);
  const secretario = usuario(GC, (u) => u.perfil === 'setor' && GC.nivelDe(u) !== 'unidade');
  assert.deepEqual(js(uso.vale(prefeita).formas), {});
  assert.ok(uso.salvarForma(prefeita, 'metas', 'tabela').ok);
  assert.equal(uso.salvarForma(prefeita, 'metas', 'pizza').motivo, 'forma');
  assert.equal(uso.vale(prefeita).formas.metas, 'tabela');
  assert.deepEqual(js(uso.vale(secretario).formas), {}, 'a escolha é de cada pessoa');
  uso.salvarForma(prefeita, 'metas', null);
  assert.deepEqual(js(uso.vale(prefeita).formas), {});
  assert.equal(uso.salvarForma(null, 'metas', 'lista').motivo, 'sem_usuario');
});
