const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Ronda (js/ronda.js): o roteiro do telão no painel, para decidir. Aqui, só a lógica pura.
const CENAS = fs.readdirSync(path.join(__dirname, '..', 'js', 'telao')).filter((f) => f.endsWith('.js')).sort().map((f) => `telao/${f}`);
const GC = carregar('contrato.js', 'store.js', 'modos-mapa.js', ...CENAS, 'ronda.js');

const oc = (extra = {}) => Object.assign({ id: 'a', titulo: 'Buraco', status: 'aberta', severidade: 'alta', area: 'infraestrutura', bairroId: 'centro', criadaEm: 0, prazoMin: 60 }, extra);
const passos = (r) => r.map((p) => (p.tipo === 'cena' ? `[${p.id}]` : p.id)).join(' ');

test('roteiro: as cenas de abertura e depois todos os alertas, sem repetir', () => {
  assert.equal(passos(GC.roteiroRonda(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'b'], ['crise', 'numeros'])), '[crise] [numeros] a b c d e f g');
  assert.equal(passos(GC.roteiroRonda([], ['numeros'])), '[numeros]');
});

test('decidido: ação do gabinete, pasta trocada e falso alarme contam; o andamento da secretaria não', () => {
  const base = GC.assinaturaRonda(oc());
  assert.notEqual(GC.assinaturaRonda(oc({ acoesFeitas: ['priorizar'], acaoPrefeito: 'priorizar' })), base);
  assert.notEqual(GC.assinaturaRonda(oc({ area: 'saude' })), base);
  assert.notEqual(GC.assinaturaRonda(oc({ status: 'resolvida', falsoAlarme: { motivo: 'duplicado' } })), base);
  assert.equal(GC.assinaturaRonda(oc({ status: 'em_campo', equipeId: 'eq-1', delegadoA: 'u-diretor' })), base);
  assert.equal(GC.assinaturaRonda(oc({ status: 'resolvida' })), 'saiu');
  assert.equal(GC.assinaturaRonda(null), 'saiu');
});

test('estado: muda frente ao começo = decidido; desfeito volta a faltar; resolvido sem decisão saiu', () => {
  const inicio = GC.assinaturaRonda(oc());
  assert.equal(GC.estadoNaRonda(inicio, inicio), 'falta');
  assert.equal(GC.estadoNaRonda(inicio, GC.assinaturaRonda(oc({ acaoPrefeito: 'cobrar' }))), 'decidido');
  assert.equal(GC.estadoNaRonda(inicio, 'saiu'), 'saiu');
});

test('placar: os que saíram sem decisão não contam no total', () => {
  const r = GC.roteiroRonda(['a', 'b', 'c', 'd'], ['numeros']);
  const est = { a: 'decidido', b: 'falta', c: 'saiu', d: 'falta' };
  assert.deepEqual({ ...GC.placarRonda(r, (id) => est[id]) }, { total: 3, decididos: 1, faltam: 2, sairam: 1 });
});

test('próximo que falta: pula cenas, decididos e os que saíram; -1 no fim', () => {
  const r = GC.roteiroRonda(['a', 'b', 'c', 'd'], ['numeros']);
  const est = { a: 'decidido', b: 'saiu', c: 'falta', d: 'falta' };
  assert.equal(GC.proximoPendenteRonda(r, 0, (id) => est[id]), 3); // c
  assert.equal(GC.proximoPendenteRonda(r, 3, (id) => est[id]), 4); // d
  assert.equal(GC.proximoPendenteRonda(r, 4, (id) => est[id]), -1);
  assert.equal(GC.proximoPendenteRonda(r, -1, (id) => est[id]), 3); // "Rever os que ficaram"
});

test('"Feito": diz a ação que acabou de entrar', () => {
  assert.match(GC.textoFeitoRonda(oc(), oc({ acoesFeitas: ['cobrar'] })), /Cobrança enviada/);
  assert.match(GC.textoFeitoRonda(oc({ acoesFeitas: ['cobrar'] }), oc({ acoesFeitas: ['cobrar', 'priorizar'] })), /Priorizada/);
  assert.match(GC.textoFeitoRonda(oc(), oc({ area: 'saude' })), /outra secretaria/);
  assert.equal(GC.textoFeitoRonda(oc(), oc()), 'Decisão registrada.');
});

test('disponível: só a visão da cidade; no modo Cartões sim (sobre o mapa em tela cheia), na Lista não', () => {
  const modo = GC.modoDeUso;
  GC.modoDeUso = () => 'mapa';
  assert.equal(GC.rondaDisponivel({ id: 'prefeito' }), true);
  assert.equal(GC.rondaDisponivel({ id: 'setor', area: 'saude' }), false);
  GC.modoDeUso = () => 'cartoes';
  assert.equal(GC.rondaDisponivel({ id: 'prefeito' }), true);
  GC.modoDeUso = () => 'lista';
  assert.equal(GC.rondaDisponivel({ id: 'prefeito' }), false);
  GC.modoDeUso = modo;
});

test('abertura: os destaques do dia que não são alerta, até quatro', () => {
  const d = (tipo) => ({ tipo, rotulo: tipo });
  const r = GC.destaquesDaRonda([d('alertas'), d('chuva'), d('caixa'), d('antecipa'), d('metas'), d('comunicacao'), d('remanejamentos'), d('melhorou')]);
  assert.deepEqual(r.map((x) => x.tipo), ['chuva', 'metas', 'comunicacao', 'remanejamentos']);
  assert.equal(GC.destaquesDaRonda(null).length, 0);
});

test('index.html: a Ronda carrega depois das cenas do telão e o estilo depois do telão', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const ultimaCena = Math.max(...CENAS.map((c) => html.indexOf(`src="js/${c}"`)));
  assert.ok(html.indexOf('src="js/ronda.js"') > ultimaCena);
  assert.ok(html.indexOf('href="css/ronda.css"') > html.indexOf('href="css/telao.css"'));
});

test('o cartão do telão e o da Ronda usam o mesmo bloco do prazo', () => {
  const p = GC.htmlPrazoTelao({ estado: 'correndo', rotulo: 'Equipe deve chegar em até', tempo: '40 min', usadoPct: 70 });
  assert.match(p, /tc-prazo correndo meio/);
  assert.match(GC.htmlPrazoTelao({ estado: 'atrasada', rotulo: 'Equipe atrasada há', tempo: '2 h', detalhe: 'x' }), /tc-prazo atrasada/);
});

test('porta do mapa: com a Ronda pedida, ela vence o Resumo do dia e o "Desde a última visita" na visão da cidade', () => {
  const G = carregar('resumo-dia.js');
  const agora = 10 * 3600000;
  assert.equal(G.cartaoDeEntrada({ modo: 'mapa', visao: 'cidade', ronda: true }), 'ronda');
  assert.equal(G.cartaoDeEntrada({ modo: 'mapa', visao: 'cidade', ronda: true, visitaAnteriorEm: 0, novidades: 5, agora }), 'ronda');
  assert.equal(G.cartaoDeEntrada({ modo: 'mapa', visao: 'cidade', ronda: false }), 'resumo');
  // O resumido e os modos sem mapa seguem como antes; a pasta nunca abre na Ronda.
  assert.equal(G.cartaoDeEntrada({ modo: 'mapa', visao: 'cidade', ronda: true, resumido: true }), 'resumo');
  assert.equal(G.cartaoDeEntrada({ modo: 'cartoes', visao: 'cidade', ronda: true }), null);
  assert.equal(G.cartaoDeEntrada({ modo: 'mapa', visao: 'pasta', ronda: true, caixaTotal: 2 }), 'resumo');
});

test('preferência "Abrir o mapa na Ronda": ligada de fábrica, guardada só quando foge do que vale acima', () => {
  const G = carregar('perfil.js', 'uso.js');
  assert.equal(G.USO_FABRICA.ronda, true);
  const uso = G.criarUsoPainel();
  const u = { id: 'u-teste', perfil: 'prefeito' };
  assert.equal(uso.vale(u).ronda, true);
  assert.equal(uso.vale(u).origem.ronda, 'fabrica');
  uso.salvarPrefeitura({ ronda: false });
  assert.equal(uso.vale(u).ronda, false);
  uso.salvarPessoal(u, { ronda: true });
  assert.equal(uso.vale(u).ronda, true);
  assert.equal(uso.vale(u).origem.ronda, 'pessoal');
});
