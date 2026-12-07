const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-economia.js');
const E = GC.data.economia;
const soma = (l) => l.reduce((s, n) => s + n, 0);

test('pinos de bairro e de alvará ficam dentro do bairro', () => {
  const r = GC.economia.resumo();
  for (const p of [...r.bairros, ...r.fila]) {
    const b = GC.data.bairros.find((x) => x.id === p.bairroId);
    assert.ok(b, p.id);
    assert.ok(GC.economia.dentro([p.lat, p.lng], b.poligono), `${p.id}: fora de ${b.id}`);
  }
});

test('séries de 12 meses com os rótulos do relógio', () => {
  assert.equal(E.meses.length, 12);
  assert.deepEqual([...E.meses], [...GC.relogio.meses(12)]);
  for (const [id, d] of Object.entries(E.porBairro)) {
    assert.ok(GC.data.bairros.some((b) => b.id === id), id);
    for (const campo of ['abertas', 'fechadas', 'empregos']) assert.equal(d[campo].length, 12, `${id}.${campo}`);
  }
  // Todo bairro da cidade tem dado e toda região cobre bairros sem repetir.
  assert.equal(Object.keys(E.porBairro).length, GC.data.bairros.length);
  const nasRegioes = E.regioes.flatMap((r) => r.bairros);
  assert.equal(new Set(nasRegioes).size, GC.data.bairros.length);
});

test('resumo: as contagens da cidade batem com os bairros e as regiões', () => {
  const r = GC.economia.resumo();
  const c = r.cidade;
  assert.equal(c.abertas12, soma(r.bairros.map((b) => b.abertas12)));
  assert.equal(c.fechadas12, soma(r.bairros.map((b) => b.fechadas12)));
  assert.equal(c.saldo12, c.abertas12 - c.fechadas12);
  assert.equal(c.saldo12, soma(r.bairros.map((b) => b.saldo12)));
  assert.equal(c.empregos12, soma(c.serieEmpregos));
  assert.equal(c.empregos12, soma(r.regioes.map((g) => g.empregos12)));
  assert.equal(c.empregosMes, c.serieEmpregos[11]);
  assert.equal(c.estoque, soma(r.regioes.map((g) => g.estoque)));
  // Situação: Lagoa Azul e Alto da Serra fecham mais do que abrem; o Porto virou nos últimos 3 meses.
  const sit = (id) => r.bairros.find((b) => b.bairroId === id).situacao;
  assert.equal(sit('lagoa_azul'), 'critica');
  assert.equal(sit('alto_da_serra'), 'critica');
  assert.equal(sit('porto_dourado'), 'atencao');
  assert.equal(sit('centro'), 'ok');
  assert.deepEqual([...r.fechandoMais.map((b) => b.bairroId)].sort(), ['alto_da_serra', 'lagoa_azul']);
  assert.equal(r.regioes[r.regioes.length - 1].id, 'oeste');
});

test('fila de alvarás: dias contra a meta, gargalo e vagas travadas', () => {
  const r = GC.economia.resumo();
  assert.equal(r.fila.length, E.alvaras.length);
  assert.ok(r.atrasados.every((x) => x.diasNaFila > r.metaDias));
  assert.ok(r.fila.filter((x) => !x.atrasado).every((x) => x.diasNaFila <= r.metaDias && x.situacao === 'ok'));
  assert.ok(r.criticos.every((x) => x.diasNaFila > r.metaDias * 2));
  assert.equal(r.atrasados.length, 7);
  assert.equal(r.criticos.length, 3);
  assert.equal(r.atrasados[0].id, 'alv-01207'); // o galpão de logística, 93 dias
  assert.equal(r.atrasados[0].diasNaFila, 93);
  assert.equal(r.vagasTravadas, soma(r.atrasados.map((x) => x.vagas)));
  assert.equal(soma(r.porEtapa.map((e) => e.total)), r.fila.length);
  assert.equal(soma(r.porEtapa.map((e) => e.atrasados)), r.atrasados.length);
  assert.equal(r.gargalo.id, 'vigilancia');
  // Protocolo único; todo pedido é de uma empresa com atividade.
  assert.equal(new Set(r.fila.map((x) => x.id)).size, r.fila.length);
  assert.ok(r.fila.every((x) => x.atividade && x.nome && GC.economia.ETAPAS[x.etapa]));
});

test('os dias na fila não mudam com o dia em que a demo abre', () => {
  const outro = carregar({ hoje: '2026-12-20' }, 'data.js', 'data-economia.js');
  const a = GC.economia.resumo().fila.map((x) => [x.id, x.diasNaFila]);
  const b = outro.economia.resumo().fila.map((x) => [x.id, x.diasNaFila]);
  assert.equal(JSON.stringify(b), JSON.stringify(a));
});

test('contagemCamada: alvarás na fila, em vermelho os parados além do prazo', () => {
  const c = GC.economia.contagemCamada();
  const r = GC.economia.resumo();
  assert.equal(c.total, r.fila.length);
  assert.equal(c.alerta, r.atrasados.length);
  assert.deepEqual([...c.rotulo], ['alvará parado', 'alvarás parados']);
});

test('widget: vazio sem dados; com dados, itens que abrem o mapa', () => {
  const sem = carregar('contrato.js', 'data.js', 'visualizacoes.js');
  assert.equal(sem.conteudoWidget.economia({}, {}), '');
  assert.ok(sem.WIDGETS.some((w) => w.id === 'economia' && w.ordem === 135));
  const com = carregar('contrato.js', 'data.js', 'data-economia.js', 'visualizacoes.js');
  const html = com.conteudoWidget.economia({}, {});
  assert.match(html, /data-camada="economia" data-id="alv-01207"/);
  assert.match(html, /data-camada="economia" data-id="eco-lagoa_azul"/);
  assert.match(html, /data-destaque="alto_da_serra,lagoa_azul"/);
});

test('Maia: as perguntas de economia caem no tema e respondem pelo contrato', () => {
  const G = carregar('data.js', 'data-alertas.js', 'store.js', 'contrato.js', 'data-economia.js', 'ia-roteiro.js');
  const ctx = () => ({ area: null, ocorrencias: G.criarStore(G.data).ocorrencias() });
  const tema = G.temasIA.find((t) => t.id === 'economia');
  const perguntas = [
    [tema.exemplo, /alvarás estão parados/],
    ['Quantas empresas abriram e fecharam este ano?', /abriram .* empresas e fecharam/],
    ['Como está o emprego com carteira assinada?', /vagas com carteira/],
    ['Quais bairros perderam empresas?', /Fecham mais do que abrem/],
    ['Qual alvará está parado na Vigilância Sanitária?', /gargalo é Vigilância Sanitária/],
    ['Me mostra o CAGED por região', /Região Central puxa/],
  ];
  for (const [p, re] of perguntas) {
    const r = G.ia.perguntar(p, ctx());
    assert.equal(r.cenario, 'economia', p);
    // A camada 'economia' entra na lista CAMADAS de js/contrato.js junto com o interruptor (arquivo compartilhado):
    // até lá, o contrato recusa só a ação abrirCamada.
    const erros = G.validarResposta(r).filter((e) => !/abrirCamada/.test(e));
    assert.deepEqual([...erros], [], `${p}: ${erros.join('; ')}`);
    assert.match(r.texto, re, p);
    assert.ok(r.acoes.some((a) => a.tipo === 'abrirCamada' && a.payload.camada === 'economia'), p);
  }
});
