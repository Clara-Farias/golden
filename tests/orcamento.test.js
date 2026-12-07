const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

const DADOS_CIDADE = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-entregas.js',
  'cidade.js', 'data-gestao.js', 'data-secretarias.js', 'data-orcamento.js'];
// Os valores vêm de outro contexto (vm): compara pelo JSON.
const js = (x) => JSON.parse(JSON.stringify(x));
// A execução lê a dotação das pastas (js/data-secretarias.js): a camada carrega a cidade inteira.
const GC = carregar({ cidade: 'media' }, ...DADOS_CIDADE);
const perto = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;

test('o empenhado regionalizado sai do mesmo GC.gestao.orcamento() do widget e não some nem sobra', () => {
  const r = GC.orcamento.resumo();
  const orc = GC.gestao.orcamento();
  assert.equal(r.empenhadoMi, orc.empenhadoMi);
  assert.ok(perto(r.regionalMi + r.cidadeTodaMi, orc.empenhadoMi), `${r.regionalMi} + ${r.cidadeTodaMi} ≠ ${orc.empenhadoMi}`);
  const somaBairros = r.bairros.reduce((s, b) => s + b.empenhadoMi, 0);
  assert.ok(perto(somaBairros, r.regionalMi, 0.1 * r.bairros.length), `${somaBairros} ≠ ${r.regionalMi}`);
});

test('cada bairro tem R$ por morador, faixa contra a média e as secretarias em ordem', () => {
  const r = GC.orcamento.resumo();
  assert.equal(r.bairros.length, GC.data.bairros.length);
  r.bairros.forEach((b) => {
    assert.ok(b.porHab > 0, b.id);
    assert.equal(b.faixa, GC.orcamento.faixa(b.indice), b.id);
    assert.ok(b.areas.every((a, i) => i === 0 || b.areas[i - 1].mi >= a.mi), b.id);
  });
  // Lista do que menos recebe para o que mais recebe; a demo tem bairros dos dois lados da média.
  assert.ok(r.bairros.every((b, i) => i === 0 || r.bairros[i - 1].porHab <= b.porHab));
  // Números revistos com a fonte única (spec de contratos e orçamento, decisão 2), na geografia da cidade média.
  assert.deepEqual(js(r.abaixo.map((b) => b.bairroId)), ['santa_luzia', 'jardim_das_flores', 'parque_industrial', 'cidade_alta']);
  assert.ok(r.acima.some((b) => b.bairroId === 'vila_nova'));
});

test('obras pagas à frente são as mesmas que a camada Obras marca (gastoAFrente)', () => {
  const r = GC.orcamento.resumo();
  const daObras = GC.obras.resumo().obras.filter((o) => o.gastoAFrente).map((o) => o.id).sort();
  assert.deepEqual(js(r.pagoAFrente.map((o) => o.obraId).sort()), js(daObras));
  assert.ok(r.pagoAFrente.length > 0);
  r.pagoAFrente.forEach((o) => {
    assert.equal(o.difPp, o.gastoPct - o.avancoPct);
    assert.ok(o.aFrenteMi > 0, o.id);
  });
  assert.deepEqual(js(GC.orcamento.contagemCamada()), { total: r.bairros.length, alerta: r.pagoAFrente.length, rotulo: ['obra paga à frente', 'obras pagas à frente'] });
});

test('funciona nas três cidades (bairros sem linha escrita ganham um fator estável)', () => {
  ['pequena', 'media', 'grande'].forEach((cidade) => {
    const P = carregar({ cidade }, ...DADOS_CIDADE);
    const r = P.orcamento.resumo();
    assert.equal(r.bairros.length, P.data.bairros.length, cidade);
    assert.ok(r.bairros.every((b) => Number.isFinite(b.porHab) && b.porHab > 0), cidade);
    assert.ok(r.noMapa.length <= 30, `${cidade}: ${r.noMapa.length} pinos`);
    const deNovo = carregar({ cidade }, ...DADOS_CIDADE).orcamento.resumo();
    assert.deepEqual(js(deNovo.bairros.map((b) => b.porHab)), js(r.bairros.map((b) => b.porHab)), `${cidade}: muda a cada carga`);
  });
});

test('a camada está ligada em todo lugar que o CLAUDE.md pede', () => {
  const raiz = path.join(__dirname, '..');
  const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
  const index = ler('index.html');
  assert.match(index, /id="toggle-orcamento"/);
  assert.match(index, /js\/mapa\/camada-orcamento\.js/);
  assert.match(index, /css\/dominios\/orcamento\.css/);
  assert.ok(index.indexOf('js/data-gestao.js') < index.indexOf('js/data-orcamento.js'), 'data-orcamento.js vem depois de data-gestao.js');
  assert.match(ler('js/app/camadas.js'), /orcamento: \['toggle-orcamento', 'alternarOrcamento', 'focarOrcamento', 'orcamento'\]/);
  const V = carregar('contrato.js', 'data.js', 'visualizacoes.js', 'foco.js');
  assert.ok(V.CAMADAS_MAPA.includes('orcamento'));
  assert.ok(V.LEGENDA_CAMADAS.some((x) => x.chave === 'orcamento'));
  // Só o gestor geral: nenhuma pasta enxerga a camada.
  const P = carregar('data.js', 'perfil.js');
  ['saude', 'educacao', 'infraestrutura', 'seguranca', 'mobilidade', 'limpeza', 'defesa_civil'].forEach((area) => {
    assert.ok(!P.camadasDoPerfil({ id: 'setor', area }).includes('toggle-orcamento'), area);
  });
});
