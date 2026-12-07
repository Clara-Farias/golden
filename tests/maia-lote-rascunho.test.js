const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Maia v2, fase 4 (docs/specs/2026-11-12-vila-dourada-maia-v2-design.md): ação em lote e rascunhos.
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'contrato.js', 'ia-roteiro.js'];
const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
const ocorrencias = GC.criarStore(GC.data).ocorrencias();

function conversar(perguntas, extra = {}) {
  const memoria = [];
  return perguntas.map((p) => {
    const r = GC.sanearResposta(GC.ia.perguntar(p, Object.assign({ ocorrencias, memoria: memoria.slice() }, extra)));
    assert.deepEqual([...GC.validarResposta(r)], [], p);
    if (r.memoria) memoria.push(r.memoria);
    return r;
  });
}
const lote = (r) => (r.acoes || []).find((a) => a.tipo === 'agirLote');

test('extrator: lote pelo plural do grupo, severidade e prazo estourado', () => {
  const e = GC.iaEntender('cobre as atrasadas da Infraestrutura');
  assert.equal(e.intencao, 'lote');
  assert.ok(e.estourado);
  assert.equal(GC.iaEntender('cobrar todas as críticas').severidade, 'critica');
  assert.equal(GC.iaEntender('cobrar a secretaria').intencao, null, 'sem grupo não é lote');
});

test('lote: mostra o que vai fazer e só age no botão; só entra o que aceita a ação', () => {
  const [r] = conversar(['cobrar todas as críticas']);
  assert.equal(r.cenario, 'lote');
  assert.match(r.texto, /^Posso cobrar \d+ ocorrências? críticas?: .* Confirma\?$/);
  const a = lote(r);
  assert.equal(a.payload.acao, 'cobrar');
  for (const id of a.payload.ocorrenciaIds) {
    const o = ocorrencias.find((x) => x.id === id);
    assert.equal(o.severidade, 'critica');
    assert.ok(GC.acoesDisponiveis(o).includes('cobrar'), `${o.titulo} pode ser cobrada`);
  }
  assert.match(r.texto, /ficam? de fora: a cobrança vale para o que está fora do prazo/);
});

test('lote: recorte por secretaria e bairro; priorizar; nada a fazer é dito', () => {
  const [inf] = conversar(['cobre as atrasadas da Infraestrutura']);
  assert.ok(lote(inf).payload.ocorrenciaIds.every((id) => ocorrencias.find((o) => o.id === id).area === 'infraestrutura'));
  const [centro] = conversar(['priorize todas as ocorrências do Centro']);
  assert.equal(lote(centro).payload.acao, 'priorizar');
  assert.ok(lote(centro).payload.ocorrenciaIds.every((id) => ocorrencias.find((o) => o.id === id).bairroId === 'centro'));
  const [nada] = conversar(['cobrar todas as críticas da Educação']);
  assert.equal(lote(nada), undefined);
  assert.match(nada.texto, /^(Nenhuma das|Não há ocorrências em aberto)/);
  // Gestor da Saúde: só a pasta dele.
  const [saude] = conversar(['cobrar todas as atrasadas'], { areasPerfil: ['saude'] });
  assert.ok(lote(saude).payload.ocorrenciaIds.every((id) => ocorrencias.find((o) => o.id === id).area === 'saude'));
});

test('contrato: agirLote só cobra ou prioriza, com ids', () => {
  const ok = { texto: 'x', acoes: [{ rotulo: 'x', tipo: 'agirLote', payload: { acao: 'cobrar', ocorrenciaIds: ['a'] } }] };
  assert.deepEqual([...GC.validarResposta(ok)], []);
  assert.ok(GC.validarResposta({ texto: 'x', acoes: [{ rotulo: 'x', tipo: 'agirLote', payload: { acao: 'gabinete', ocorrenciaIds: ['a'] } }] }).length);
  assert.ok(GC.validarResposta({ texto: 'x', acoes: [{ rotulo: 'x', tipo: 'agirLote', payload: { acao: 'cobrar', ocorrenciaIds: [] } }] }).length);
});

test('ofício de cobrança: secretaria, ocorrências de prazo estourado, desempenho e pedido de plano', () => {
  const [r] = conversar(['escreva um ofício cobrando a Infraestrutura']);
  assert.equal(r.cenario, 'rascunho');
  assert.equal(r.documento.tipo, 'oficio');
  const t = r.documento.texto;
  assert.match(t, /^Ofício nº ____\/2026 · Gabinete do Prefeito/);
  assert.match(t, /Ao\(À\) titular da Secretaria de Obras e Infraestrutura/);
  assert.match(t, /1\. .* · fora do prazo há /);
  assert.match(t, /resolveu 62% das ocorrências no prazo \(no mês anterior, 71%\)/);
  assert.match(t, /Solicito o envio, em até 48 horas/);
  assert.doesNotMatch(t, /outrossim|no tocante/i, 'sem juridiquês');
});

test('ofício sem secretaria: a Maia pergunta qual, com as que têm mais em aberto', () => {
  const [r] = conversar(['escreva um ofício']);
  assert.equal(r.cenario, 'esclarecer');
  assert.match(r.texto, /^Para qual secretaria é o ofício\?/);
  assert.ok(r.acoes.length >= 2 && r.acoes.every((a) => /^Escreva um ofício cobrando a /.test(a.payload.texto)));
  assert.equal(conversar([r.acoes[0].payload.texto])[0].documento.tipo, 'oficio', 'o botão gera o ofício');
  const [qual] = conversar(['faça um rascunho']);
  assert.equal(qual.acoes.length, 4);
});

test('comunicado "sobre isso" segue o assunto anterior e tem SMS de até 160 caracteres sem acento', () => {
  const [, r] = conversar(['onde mais alaga este mês?', 'escreva um comunicado sobre isso']);
  assert.equal(r.documento.tipo, 'comunicado');
  assert.match(r.documento.titulo, /Alagamento/);
  assert.match(r.documento.texto, /Evite a região e não atravesse ruas alagadas\..*Emergências: Defesa Civil 199/);
  assert.ok(r.documento.sms.length <= 160);
  assert.doesNotMatch(r.documento.sms, /[À-ú]/);
});

test('nota à imprensa e resposta ao cidadão usam o bairro e os números', () => {
  const [nota] = conversar(['escreva uma nota à imprensa sobre a segurança no Centro']);
  assert.match(nota.documento.texto, /a Secretaria de Segurança registrou \d+ ocorrências? no bairro Centro \([+-]\d+% em relação ao mês anterior\)/);
  const [resp] = conversar(['redija uma resposta ao cidadão sobre coleta de lixo no Porto']);
  assert.match(resp.documento.texto, /^Olá\. Recebemos sua mensagem sobre limpeza urbana no bairro Porto Dourado\./);
  assert.match(resp.documento.texto, /O prazo de atendimento já passou/, 'coleta atrasada: não promete prazo que já venceu');
});

test('contrato: documento com tipo conhecido e SMS de até 160', () => {
  assert.deepEqual([...GC.validarResposta({ texto: 'x', documento: { tipo: 'nota', titulo: 'T', texto: 'abc' } })], []);
  assert.ok(GC.validarResposta({ texto: 'x', documento: { tipo: 'carta', titulo: 'T', texto: 'abc' } }).length);
  assert.equal(GC.sanearResposta({ texto: 'x', documento: { tipo: 'nota', titulo: 'T', texto: 'abc', sms: 'x'.repeat(200) } }).documento, undefined);
});
