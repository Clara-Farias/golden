// Várias camadas ao mesmo tempo: grupos do painel, nível dos pinos, selo por bairro, sobrepostos e legenda única.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'contrato.js', 'mapa-logica.js', 'foco.js');
const ML = GC.mapaLogica;
const raiz = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const camadasDoPainel = [...index.matchAll(/id="toggle-([a-z-]+)"/g)].map((m) => m[1]).sort();

test('toda camada do painel está em um grupo só', () => {
  const nosGrupos = ML.GRUPOS_CAMADAS.flatMap((g) => g.camadas);
  assert.deepEqual([...nosGrupos].sort(), camadasDoPainel);
  assert.equal(new Set(nosGrupos).size, nosGrupos.length);
  assert.equal(new Set(ML.GRUPOS_CAMADAS.map((g) => g.id)).size, ML.GRUPOS_CAMADAS.length);
});

test('toda camada do painel tem ícone para o selo e a lista de sobrepostos', () => {
  camadasDoPainel.forEach((c) => assert.ok(ML.EMOJI_CAMADA[c], c));
});

test('o nome da camada sai do nome da função registrada em js/mapa/', () => {
  const pasta = path.join(raiz, 'js', 'mapa');
  const modulos = fs.readdirSync(pasta).filter((f) => f.startsWith('camada-'))
    .map((f) => /GC\.camadasMapa\.push\(function (\w+)/.exec(fs.readFileSync(path.join(pasta, f), 'utf8'))[1]);
  modulos.forEach((m) => assert.ok(camadasDoPainel.includes(ML.nomeCamada(m)), `${m} → ${ML.nomeCamada(m)}`));
  assert.equal(ML.camadaDaLegenda('calorBO'), 'calor-bo');
});

test('todo pino de camada nasce por ctx.marcador (registrado, com data-camada)', () => {
  const pasta = path.join(raiz, 'js', 'mapa');
  fs.readdirSync(pasta).filter((f) => f.startsWith('camada-')).forEach((f) => {
    assert.doesNotMatch(fs.readFileSync(path.join(pasta, f), 'utf8'), /new maplibregl\.Marker\(/, f);
  });
});

test('nível do pino: crítica, atenção, em dia; sem regra é neutro', () => {
  assert.equal(ML.nivelPino('leitos', 'critica'), 'critica');
  assert.equal(ML.nivelPino('leitos', 'atencao'), 'atencao');
  assert.equal(ML.nivelPino('leitos', 'ok'), 'ok');
  assert.equal(ML.nivelPino('obras', 'paralisada'), 'critica');
  assert.equal(ML.nivelPino('coleta', 'em_andamento'), 'atencao');
  assert.equal(ML.nivelPino('risco', 'alto'), 'critica');
  assert.equal(ML.nivelPino('orcamento', 'alto'), 'neutro');
  Object.entries(ML.SITUACOES_PINO).forEach(([tipo, s]) => {
    s.critica.forEach((x) => assert.ok(s.atencao.includes(x), `${tipo}: ${x} crítica fora de atencao`));
  });
});

test('selo por bairro: cada pino vai para o bairro mais perto, com a pior cor e a contagem por camada', () => {
  const [a, b] = GC.data.bairros;
  const perto = (bairro, d = 0.0005) => ({ lat: bairro.centro[0] + d, lng: bairro.centro[1] - d });
  const grupos = ML.agruparPorBairro([
    { camada: 'leitos', nivel: 'ok', ...perto(a) },
    { camada: 'leitos', nivel: 'atencao', ...perto(a) },
    { camada: 'escolas', nivel: 'critica', ...perto(a) },
    { camada: 'obras', nivel: 'ok', ...perto(b) },
  ]);
  assert.equal(grupos.length, 2);
  const ga = grupos.find((g) => g.bairroId === a.id);
  assert.equal(ga.total, 3);
  assert.equal(ga.pior, 'critica');
  assert.equal(JSON.stringify(ga.camadas), JSON.stringify([{ camada: 'leitos', n: 2 }, { camada: 'escolas', n: 1 }]));
  assert.equal(grupos[0].bairroId, a.id, 'o pior vem primeiro');
  assert.equal(grupos.find((g) => g.bairroId === b.id).pior, 'ok');
  assert.match(ML.htmlSeloBairro(ga), /selo-camadas critica/);
  assert.match(ML.tituloSeloBairro(ga), /3 pontos.*crítico/);
});

test('agrupar só com a cidade inteira à vista, 2 ou mais camadas e pinos suficientes', () => {
  const base = { camadas: { leitos: true, escolas: true }, zoom: 11, zoomCidade: 11, pinos: 30 };
  assert.equal(ML.agruparCamadasAtivo(base), true);
  assert.equal(ML.agruparCamadasAtivo({ ...base, camadas: { leitos: true } }), false);
  assert.equal(ML.agruparCamadasAtivo({ ...base, zoom: 12 }), false);
  assert.equal(ML.agruparCamadasAtivo({ ...base, pinos: ML.MIN_PINOS_AGRUPAR - 1 }), false);
});

test('sobrepostos: só os pinos dentro do raio do clicado', () => {
  const pontos = [{ x: 100, y: 100, id: 1 }, { x: 110, y: 105, id: 2 }, { x: 160, y: 100, id: 3 }];
  assert.deepEqual(ML.sobrepostos({ x: 100, y: 100 }, pontos).map((p) => p.id), [1, 2]);
});

test('legenda: até 2 camadas, uma seção cada; com 3 ou mais, a escala uma vez e cada camada recolhida', () => {
  const duas = GC.htmlLegendaMapa([], {}, { leitos: true, escolas: true });
  assert.doesNotMatch(duas, /Cores das camadas/);
  assert.match(duas, /data-camada-leg="leitos"/);
  assert.match(duas, /data-fixar-camada="escolas"/);
  const tres = GC.htmlLegendaMapa([], {}, { leitos: true, escolas: true, calorBO: true, soAtencao: true });
  assert.match(tres, /Cores das camadas/);
  assert.match(tres, /Em dia \(não aparece agora\)/);
  assert.equal((tres.match(/<details class="leg-camada"/g) || []).length, 3);
  assert.match(tres, /data-camada-leg="calor-bo"/);
});
