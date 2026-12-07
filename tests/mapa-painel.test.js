// Mapa na identidade v2 (js/mapa/painel-v2.js): a previsão por bairro do "+6 h / +24 h", a ordem das tags e o
// registro da camada (antes de varias-camadas.js, que continua a última de js/mapa/).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

const raiz = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const GC = carregar('data.js', 'mapa-logica.js', 'mapa/painel-v2.js');

test('previsão por bairro: só os sinais até a hora pedida, o nível pela confiança e o pior primeiro', () => {
  const sinais = [
    { bairroId: 'a', horizonteH: 3, confianca: 'media' },
    { bairroId: 'b', horizonteH: 5, confianca: 'alta' },
    { bairroId: 'c', horizonteH: 20, confianca: 'alta' },
    { bairroId: null, bairros: ['d', 'a'], horizonteH: 4, confianca: 'baixa' },
  ];
  const seis = GC.previsaoPorBairro(sinais, 6);
  assert.equal(Object.keys(seis.niveis).sort().join(), 'a,b,d');
  assert.equal(seis.niveis.a, 0.7, 'vale o maior nível do bairro');
  assert.equal(seis.niveis.b, 1);
  assert.equal(seis.pior, 'b');
  const dia = GC.previsaoPorBairro(sinais, 24);
  assert.ok('c' in dia.niveis);
  assert.equal(dia.pior, 'b', 'empate de nível: o que chega primeiro');
  assert.equal(JSON.stringify(GC.previsaoPorBairro([], 6)), JSON.stringify({ niveis: {}, pior: null }));
});

test('a camada do painel se registra e não pinta pino próprio', () => {
  const nomes = (GC.camadasMapa || []).map((f) => f.name);
  assert.ok(nomes.includes('painelV2'));
  assert.doesNotMatch(fs.readFileSync(path.join(raiz, 'js', 'mapa', 'painel-v2.js'), 'utf8'), /new maplibregl\.Marker\(/);
});

test('index.html: painel-v2 depois das camadas e antes de varias-camadas; a folha depois de colecoes.css', () => {
  const pos = (s) => index.indexOf(s);
  assert.ok(pos('src="js/mapa/camada-eventos.js"') < pos('src="js/mapa/painel-v2.js"'));
  assert.ok(pos('src="js/mapa/painel-v2.js"') < pos('src="js/mapa/varias-camadas.js"'));
  assert.ok(pos('href="css/colecoes.css"') < pos('href="css/mapa-painel.css"'));
});

test('clique no bairro: a ficha da v2 (com a mesma fonte do painel antigo) e o clique no fundo não a fecha', () => {
  const pv2 = fs.readFileSync(path.join(raiz, 'js', 'mapa', 'painel-v2.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(raiz, 'js', 'app.js'), 'utf8');
  const cam = fs.readFileSync(path.join(raiz, 'js', 'app', 'camadas.js'), 'utf8');
  assert.match(pv2, /function abrirBairro\(id, acoes\)/);
  assert.match(pv2, /abrirPainel, abrirBairro, fecharFicha/);
  assert.match(pv2, /queryRenderedFeatures\(e\.point, \{ layers: \['bairros-preenchimento'\] \}\)/);
  assert.match(cam, /painelV2: \(\) => painelV2/);
  assert.match(appJs, /v2\.abrirBairro\(id, \{[\s\S]*?resumo,[\s\S]*?GC\.resumoBairro/);
});
