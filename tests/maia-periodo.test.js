const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Maia v2, fase 3 (docs/specs/2026-11-12-vila-dourada-maia-v2-design.md): mês passado, comparação e "por que piorou?".
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'contrato.js', 'ia-roteiro.js'];
const cidade = (c) => carregar({ cidade: c }, ...ARQUIVOS);
const GC = cidade('media');
const ocorrencias = GC.criarStore(GC.data).ocorrencias();

function conversar(perguntas, extra = {}, G = GC) {
  const memoria = [];
  const ocs = G === GC ? ocorrencias : G.criarStore(G.data).ocorrencias();
  return perguntas.map((p) => {
    const r = G.sanearResposta(G.ia.perguntar(p, Object.assign({ ocorrencias: ocs, memoria: memoria.slice() }, extra)));
    assert.deepEqual([...G.validarResposta(r)], [], p);
    if (r.memoria) memoria.push(r.memoria);
    return r;
  });
}

test('dados: mês anterior em toda área do histórico, nos mesmos bairros, nas 3 cidades', () => {
  for (const c of ['pequena', 'media', 'grande']) {
    const G = cidade(c);
    for (const [area, hist] of Object.entries(G.data.historico30d)) {
      const ant = G.data.historicoMesAnterior[area];
      assert.ok(ant, `${c}: ${area}`);
      assert.deepEqual(Object.keys(ant).sort(), Object.keys(hist).sort(), `${c}: ${area} nos mesmos bairros`);
    }
  }
  // Coerente com as tendências do mês: alagamentos e quedas de energia subiram.
  const soma = (o) => Object.values(o).reduce((s, n) => s + n, 0);
  assert.ok(soma(GC.data.historico30d.defesa_civil) > soma(GC.data.historicoMesAnterior.defesa_civil));
  assert.ok(soma(GC.data.historico30d.infraestrutura) > soma(GC.data.historicoMesAnterior.infraestrutura));
});

test('mês passado num tema: os dois meses lado a lado, na cidade e no bairro', () => {
  const [, mes] = conversar(['onde mais alaga este mês?', 'e no mês passado?']);
  assert.equal(mes.cenario, 'alagamento');
  assert.match(mes.texto, /^Na cidade, foram \d+ casos de Defesa Civil no mês anterior e \d+ nos últimos 30 dias \(\+\d+%\)\. A maior alta foi em /);
  assert.deepEqual([...mes.grafico.series.map((s) => s.nome)], ['Mês anterior', 'Últimos 30 dias']);
  assert.equal(mes.base.periodo, 'últimos 60 dias');
  const [, bairro] = conversar(['segurança no Centro', 'e no mês passado?']);
  assert.match(bairro.texto, /^No bairro Centro, foram \d+ casos? de Segurança no mês anterior/);
});

test('mês passado no panorama do bairro', () => {
  const [, mes] = conversar(['como está o bairro Centro?', 'e no mês passado?']);
  assert.equal(mes.cenario, 'bairro');
  assert.match(mes.texto, /^No mês anterior, o bairro Centro teve \d+ casos; nos últimos 30 dias, \d+/);
  assert.equal(mes.grafico.series.length, 2);
});

test('comparação de bairros dentro de um tema: quem tem mais e o gráfico lado a lado', () => {
  const [r] = conversar(['compare a segurança do Centro e do Porto']);
  assert.equal(r.cenario, 'seguranca');
  assert.match(r.texto, /Entre eles, Centro tem mais casos de Segurança\./);
  assert.deepEqual([...r.grafico.rotulos], ['Centro', 'Porto Dourado']);
  assert.equal(r.grafico.series.length, 2);
});

test('"por que piorou?" sem assunto explica o indicador que mais piorou, com selo de análise', () => {
  const [r] = conversar(['por que piorou?']);
  assert.equal(r.selo, 'analise');
  assert.match(r.texto, /^Os casos de Defesa Civil subiram de \d+ para \d+ em 30 dias \(\+\d+%\)\. A alta veio sobretudo de /);
  assert.match(r.texto, /resolveu \d+% no prazo \(antes \d+%\)/);
  assert.match(r.texto, /Alagamentos \(mês\)/);
  assert.ok(r.fontes.includes('gestao.prazos_sla'));
  // Gestor da Saúde: o que mais piorou dentro da pasta dele.
  const [s] = conversar(['por que piorou?'], { areasPerfil: ['saude'] });
  assert.match(s.texto, /casos de Saúde/);
});

test('"por que piorou?" segue o assunto e o bairro da pergunta anterior; não inventa piora', () => {
  const [, energia] = conversar(['como está a energia?', 'por que piorou?']);
  assert.equal(energia.cenario, 'energia');
  assert.match(energia.texto, /^Os casos de Infraestrutura subiram .* Vila Nova \(3 → 6\)/);
  assert.match(energia.texto, /Sugiro cobrar da Secretaria de Obras e Infraestrutura um plano/);
  const [, centro] = conversar(['segurança no Centro', 'por que piorou?']);
  assert.match(centro.texto, /^Pelos registros, não piorou: os casos de Segurança em Centro caíram de 8 para 7/);
  assert.deepEqual([...centro.memoria.bairros], ['centro']);
});

test('"explique" sem "por que" não vira explicação de causa', () => {
  assert.ok(!GC.iaEntender('explique a lotação das UBS').porque);
  assert.equal(conversar(['qual o motivo da piora nas obras?'])[0].cenario, 'obras', 'tema sem histórico responde normalmente');
});
