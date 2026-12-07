const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// O Início é o painel (30/11): os blocos dele são widgets da categoria "Início" (js/widgets-inicio.js).
const GC = carregar('data.js', 'visualizacoes.js', 'widgets-inicio.js');
const puro = (x) => JSON.parse(JSON.stringify(x));
function memoria(inicial) {
  let guardado = inicial === undefined ? null : inicial;
  return { ler: () => guardado, gravar: (o) => { guardado = puro(o); }, ver: () => guardado };
}

test('os blocos do Início entram no catálogo: categoria Início, só no Início, antes dos outros', () => {
  const blocos = GC.WIDGETS.filter((w) => w.categoria === 'inicio');
  assert.deepEqual(puro(blocos.map((w) => w.id)), puro(GC.WIDGETS_INICIO));
  assert.ok(blocos.every((w) => w.soInicio), 'não aparecem na gaveta do modo Mapa nem se fixam no mapa');
  assert.ok(blocos.every((w) => typeof GC.conteudoWidget[w.id] === 'function'), 'cada bloco tem conteúdo registrado');
  assert.equal(GC.conteudoWidget.inicio_mapa(), '', 'sem a tela do Início (testes), o bloco fica vazio');
  assert.ok(GC.CATEGORIAS_WIDGET.some((c) => c.id === 'inicio'));
  assert.deepEqual(puro(GC.WIDGETS_PADRAO.slice(0, GC.WIDGETS_INICIO.length)), puro(GC.WIDGETS_INICIO), 'a Cidade inteira começa pelos blocos');
  const ordens = GC.WIDGETS.map((w) => w.ordem);
  assert.equal(new Set(ordens).size, ordens.length, 'ordem repetida');
});

test('cada visualização pronta temática tem um Início próprio: os widgets do tema e alguns blocos, sem a saudação', () => {
  const topos = new Set();
  for (const v of GC.VISTAS_PRONTAS) {
    const e = GC.normalizarEstado(v);
    const ativos = e.widgets.ativos;
    if (v.id === 'cidade') {
      assert.equal(ativos[0], 'inicio_destaque', 'a Cidade inteira começa pela saudação');
      assert.deepEqual(puro(ativos.slice(0, GC.WIDGETS_INICIO.length)), puro(GC.WIDGETS_INICIO));
      continue;
    }
    assert.ok(!ativos.includes('inicio_destaque'), `${v.id}: só a Cidade inteira tem a saudação`);
    // Os widgets do tema sobem para logo depois do topo (nos 4 primeiros).
    const doTema = ativos.filter((id) => !GC.WIDGETS_INICIO.includes(id));
    assert.ok(ativos.slice(0, 4).includes(doTema[0]), `${v.id}: o tema aparece no topo`);
    assert.ok(ativos.filter((id) => GC.WIDGETS_INICIO.includes(id)).length < GC.WIDGETS_INICIO.length, `${v.id}: só os blocos que combinam`);
    topos.add(ativos.slice(0, 4).join(','));
  }
  assert.equal(topos.size, GC.VISTAS_PRONTAS.length - 1, 'nenhuma pronta tem o topo igual ao de outra');
  // Nas temáticas, todo widget tem a largura escolhida para a pronta (nada cai na largura de fábrica por acaso).
  for (const v of GC.VISTAS_PRONTAS.filter((x) => x.id !== 'cidade')) {
    const p = GC.INICIO_DAS_PRONTAS[v.id];
    for (const id of p.ordem) {
      assert.ok(p.tamanhos[id] || GC.LARGURAS_PADRAO[id], `${v.id}: ${id} sem largura`);
    }
  }
  const saude = GC.normalizarEstado(GC.VISTAS_PRONTAS.find((v) => v.id === 'saude'));
  assert.equal(saude.widgets.ativos[0], 'leitos');
});

test('visualização salva antes ganha os blocos uma vez; quem os tira depois não os vê voltar', () => {
  const arm = memoria({ salvas: [{ id: 'v-minha', nome: 'Minha', filtros: {}, widgets: { ativos: ['leitos', 'obras'] } }], atual: 'v-minha' });
  const v = GC.criarVistas(arm);
  const e = v.selecionar('v-minha');
  assert.deepEqual(puro(e.widgets.ativos), [...GC.WIDGETS_INICIO, 'leitos', 'obras']);
  assert.equal(arm.ver().inicio, 2, 'a marca da migração foi gravada');
  // A pessoa tira todos os blocos e salva: na próxima abertura, continuam fora.
  const guardado = arm.ver();
  guardado.salvas[0].widgets.ativos = ['leitos'];
  const v2 = GC.criarVistas(memoria(guardado));
  assert.deepEqual(puro(v2.selecionar('v-minha').widgets.ativos), ['leitos']);
});

test('salva com a marca 1 (antes da v2) ganha só os blocos novos, no lugar certo', () => {
  const antigos = GC.WIDGETS_INICIO.filter((id, i) => i % 2 === 0);
  const arm = memoria({ inicio: 1, salvas: [{ id: 'v-a', nome: 'A', filtros: {}, widgets: { ativos: [...antigos, 'leitos'] } }, { id: 'v-b', nome: 'B', filtros: {}, widgets: { ativos: ['obras'] } }], atual: 'v-a' });
  const v = GC.criarVistas(arm);
  assert.deepEqual(puro(v.selecionar('v-a').widgets.ativos), [...GC.WIDGETS_INICIO, 'leitos']);
  assert.deepEqual(puro(v.selecionar('v-b').widgets.ativos), ['obras'], 'quem já tinha tirado os blocos não os vê voltar');
  assert.equal(arm.ver().inicio, 2);
});

test('o secretário também recebe os blocos do Início (o recorte da pasta já vem no conteúdo)', () => {
  const G = carregar('data.js', 'visualizacoes.js', 'widgets-inicio.js', 'perfil.js');
  const setor = { id: 'setor', area: 'infraestrutura' };
  const ativos = [...G.WIDGETS_INICIO, 'obras', 'leitos', 'pulsos'];
  assert.deepEqual(puro(G.widgetsDoPerfil(ativos, setor)), [...G.WIDGETS_INICIO, 'obras', 'pulsos']);
});

// ---- Identidade v2 (docs/propostas/identidade-v2.html): os blocos novos e as contas puras de js/tela-inicio.js ----
const V2 = carregar('data.js', 'store.js', 'linha-tempo.js', 'clima-cidade.js', 'visualizacoes.js', 'widgets-inicio.js', 'tela-inicio.js');
const agoraV2 = V2.agora();
const ocV2 = V2.criarStore(V2.data).todas();

test('v2: o Início de fábrica segue o protótipo (saudação, Pulso, números, Maia, 48 horas, semana, deu certo, decisões)', () => {
  assert.deepEqual(puro(V2.WIDGETS_INICIO.slice(0, 8)), ['inicio_destaque', 'inicio_pulso', 'inicio_numeros', 'inicio_sinais', 'inicio_previsao', 'inicio_semana', 'inicio_boas', 'inicio_decisoes']);
  V2.WIDGETS_INICIO.forEach((id) => assert.ok(V2.BLOCO_DO_WIDGET[id], id));
  // Os blocos ficam antes dos widgets de domínio (ordem < 10).
  assert.ok(V2.WIDGETS.filter((w) => w.categoria === 'inicio').every((w) => w.ordem < 10));
});

test('v2: as próximas 48 horas têm 8 barras do passado e 16 da previsão, e o comum de agora é o do Pulso', () => {
  const p = V2.inicioV2.previsao48h({ data: V2.data, ocorrencias: ocV2, sinais: [], agora: agoraV2 });
  assert.equal(p.pontos.length, 24);
  assert.equal(p.pontos.filter((x) => !x.previsto).length, 8);
  assert.deepEqual(puro(p.pontos.map((x) => x.h)), [-21, -18, -15, -12, -9, -6, -3, 0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48]);
  const m = V2.medirPulso({ data: V2.data, ocorrencias: ocV2, base: V2.data.ocorrencias, agora: agoraV2 });
  assert.equal(p.comumAgora, m.comumAbertas, 'o tracejado de agora é o comum do Pulso');
  assert.equal(p.agora, m.abertas, 'a barra de agora são as abertas do Pulso');
  assert.equal(p.em6h, p.pontos.find((x) => x.h === 6).n);
  assert.ok(p.pontos.every((x) => x.n >= 0 && Number.isInteger(x.n)));
});

test('v2: o sinal da Maia sobe a previsão na hora dele e marca o bairro só naquela janela', () => {
  const base = V2.inicioV2.previsao48h({ data: V2.data, ocorrencias: ocV2, sinais: [], agora: agoraV2 });
  const sinal = { id: 's1', bairroId: V2.data.bairros[0].id, horizonteH: 6, confianca: 'alta', titulo: 'Chuva na encosta', quando: 'em 6 h' };
  const com = V2.inicioV2.previsao48h({ data: V2.data, ocorrencias: ocV2, sinais: [sinal], agora: agoraV2 });
  assert.ok(com.pontos.find((x) => x.h === 6).n > base.pontos.find((x) => x.h === 6).n);
  assert.equal(com.pontos.find((x) => x.h === -3).n, base.pontos.find((x) => x.h === -3).n, 'o passado não muda');
  assert.equal(V2.inicioV2.bairrosNaHora(com, 0).length, 0, 'agora não é previsão');
  assert.equal(V2.inicioV2.bairrosNaHora(com, 6)[0].bairroId, sinal.bairroId);
  assert.equal(V2.inicioV2.bairrosNaHora(com, 30).length, 0, 'depois da janela, some');
  // Sinal sem horizonte nas 48 horas não entra.
  const longe = V2.inicioV2.previsao48h({ data: V2.data, ocorrencias: ocV2, sinais: [Object.assign({}, sinal, { horizonteH: 24 * 20 })], agora: agoraV2 });
  assert.deepEqual(puro(longe.pontos.map((x) => x.n)), puro(base.pontos.map((x) => x.n)));
});

test('v2: a régua pinta cada bairro pela previsão da hora (a curva da cidade mais o sinal do próprio bairro)', () => {
  const I = V2.inicioV2;
  const id = V2.data.bairros[0].id; const outro = V2.data.bairros[1].id;
  const sinal = { id: 's1', bairroId: id, horizonteH: 12, confianca: 'alta', titulo: 'Chuva na encosta', quando: 'em 12 h' };
  const com = I.previsao48h({ data: V2.data, ocorrencias: ocV2, sinais: [sinal], agora: agoraV2 });
  // Agora é a situação de agora, com ou sem sinal.
  assert.equal(I.nivelBairroNaHora(com, id, 1, 0), 1);
  // Bairro em dia com sinal de confiança alta chega a "muitas abertas" no horizonte e volta depois dele.
  assert.equal(I.situacaoDoNivel(I.nivelBairroNaHora(com, id, 0, 12)), 'alta');
  assert.ok(I.nivelBairroNaHora(com, id, 0, 12) > I.nivelBairroNaHora(com, id, 0, 30));
  // Sem sinal no bairro, só a curva da cidade: em dia continua em dia; quem tem abertas acompanha a curva.
  assert.equal(I.nivelBairroNaHora(com, outro, 0, 12), 0);
  const p = I.pontoDaHora(com, 24);
  assert.equal(I.nivelBairroNaHora(com, outro, 2, 24), Math.min(3, 2 * (p.n / com.agora)));
  assert.deepEqual(puro(I.NIVEIS_BAIRRO), ['ok', 'media', 'alta', 'critica']);
  assert.equal(I.numDiaComum(new Date(2026, 11, 1, 10).getTime()), 'numa terça comum');
  assert.equal(I.numDiaComum(new Date(2026, 11, 6, 10).getTime()), 'num domingo comum');
});

test('v2: esta semana vai de segunda a domingo; os dias depois de hoje são previsão', () => {
  const s = V2.inicioV2.semanaDoInicio({ data: V2.data, ocorrencias: ocV2, agora: agoraV2 });
  assert.deepEqual(puro(s.dias.map((d) => d.rotulo)), ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']);
  const hoje = s.dias.findIndex((d) => d.hoje);
  assert.ok(hoje >= 0);
  s.dias.forEach((d, i) => assert.equal(d.previsto, i > hoje, d.rotulo));
  assert.equal(s.total, s.dias.reduce((t, d) => t + d.n, 0));
});

test('v2: os números mudam de ordem com o clima e seguem o recorte da pasta', () => {
  const comum = { ocorrencias: ocV2, agora: agoraV2, medida: { diferenca: -3 }, decisoes: 2, noPrazoPct: 88, metaPct: 85, satisfacaoPct: 72, equipes: { livres: 3, total: 24 } };
  const calma = V2.inicioV2.numerosDoClima(Object.assign({ clima: 'tranquila' }, comum));
  assert.equal(calma.length, 4);
  assert.equal(calma[0].id, 'abertas');
  assert.equal(calma[0].cor, 'menta');
  assert.equal(calma[0].comp, '↓ 3 do comum');
  const tensa = V2.inicioV2.numerosDoClima(Object.assign({ clima: 'tensa' }, comum));
  assert.equal(tensa[0].id, 'urgencia');
  assert.equal(tensa[0].cor, 'pessego');
  const abertas = ocV2.filter((o) => o.status !== 'resolvida');
  assert.equal(tensa[0].valor, abertas.filter((o) => o.severidade === 'critica').length);
  assert.equal(tensa[0].destaque, tensa[0].valor > 0);
  // Recorte da pasta: só as da pasta, sem satisfação (é da cidade).
  const area = abertas[0].area;
  const pasta = V2.inicioV2.numerosDoClima(Object.assign({ clima: 'tranquila', areas: [area] }, comum));
  assert.equal(pasta.find((x) => x.id === 'abertas').valor, abertas.filter((o) => o.area === area).length);
  assert.ok(!pasta.some((x) => x.id === 'satisfacao'));
  // As contas valem mesmo para o que não virou placa: a frase nunca diz "nada fora do prazo" com algo fora.
  const sub = V2.inicioV2.subDoClima({ clima: 'tranquila', numeros: calma, medida: { diferenca: -3 }, decisoes: 2, sinal: null, cidade: true }).map((x) => x.t).join('');
  if (calma.contas.fora) assert.doesNotMatch(sub, /Nada fora do prazo/);
  else assert.match(sub, /Nada fora do prazo/);
});

test('v2: o que deu certo muda de título com o clima e só usa conquistas que já aconteceram', () => {
  const boas = (clima) => V2.inicioV2.boasDoClima({ clima, ocorrencias: ocV2, agora: agoraV2, conquistas: V2.data.conquistas, satisfacaoPct: 72 });
  assert.equal(boas('tranquila').titulo, 'O que deu certo');
  assert.equal(boas('normal').titulo, 'Andando bem');
  assert.equal(boas('tensa').titulo, 'Segurando bem');
  ['tranquila', 'normal', 'tensa'].forEach((c) => assert.ok(boas(c).itens.length <= 3));
  const futuras = V2.data.conquistas.filter((c) => c.data > agoraV2).map((c) => c.titulo);
  boas('tranquila').itens.forEach((x) => assert.ok(!futuras.includes(x.titulo)));
  assert.match(V2.inicioV2.comparadoA(agoraV2), /^comparado a (um|uma) .+ comum$/);
});
