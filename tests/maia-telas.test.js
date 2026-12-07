const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Maia v2, fase 5 (docs/specs/2026-11-12-vila-dourada-maia-v2-design.md): a Maia nas telas, com contexto.foco.
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'contrato.js', 'crise.js', 'relatorios.js', 'resumo-dia.js', 'ia-roteiro.js'];
const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
const store = GC.criarStore(GC.data);
const ocorrencias = store.ocorrencias();

function perguntar(p, foco) {
  const r = GC.sanearResposta(GC.ia.perguntar(p, { ocorrencias, foco }));
  assert.deepEqual([...GC.validarResposta(r)], [], p);
  return r;
}

// Sala de crise aberta a partir de uma ocorrência conjunta, como a tela monta o foco.
function salaDeCrise() {
  const gab = GC.criarGabinetes({});
  const o = ocorrencias.find((x) => GC.acoesDisponiveis(x).includes('gabinete'));
  const g = gab.abrirDeOcorrencia(o);
  const foco = () => ({ tipo: 'gabinete', resumo: gab.resumo(g.id, o), rascunhos: Object.fromEntries(GC.FASES_COMUNICADO.map((f) => [f.id, gab.rascunho(g.id, f.id)])) });
  return { gab, g, foco };
}

test('gabinete: "o que falta?" dá o andamento, os atrasos e o comunicado que falta', () => {
  const { foco, g } = salaDeCrise();
  const r = perguntar('O que falta neste gabinete?', foco());
  assert.equal(r.cenario, 'gabinete');
  assert.match(r.texto, new RegExp(`^Gabinete "${g.titulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" \\(.+\\), aberto há .*: 0 de \\d+ demandas concluídas \\(0%\\)\\.`));
  assert.match(r.texto, /Ainda não há comunicado à população\. Sugiro publicar o comunicado de alerta\./);
  assert.ok(r.acoes.some((a) => a.payload.texto === 'Escreva o comunicado à população'));
});

test('gabinete: o comunicado é o rascunho da fase certa, o mesmo da aba Comunicado', () => {
  const { foco, gab, g } = salaDeCrise();
  const r = perguntar('Escreva o comunicado à população', foco());
  assert.equal(r.documento.tipo, 'comunicado');
  assert.match(r.documento.titulo, /^Comunicado de alerta · /);
  assert.equal(r.documento.texto, gab.rascunho(g.id, 'alerta').texto);
  assert.ok(r.documento.sms.length <= 160);
  assert.match(r.texto, /para publicar, use a aba Comunicado do gabinete/);
});

test('gabinete: pergunta de outro assunto segue para o tema', () => {
  const { foco } = salaDeCrise();
  assert.equal(perguntar('como estão os leitos de UTI?', foco()).cenario, 'leitos');
});

test('relatório: "resuma" lê os tópicos, o painel e o que fazer primeiro; o da secretaria oferece o ofício', () => {
  const rel = GC.montarRelatorio(store, { tipo: 'executivo', alvo: '-', periodo: '30' });
  const r = perguntar('Resuma este relatório', { tipo: 'relatorio', rel });
  assert.equal(r.cenario, 'relatorio');
  assert.ok(r.texto.startsWith(`${rel.titulo}, ${rel.periodo.rotulo}. ${rel.topicos[0]}`));
  assert.match(r.texto, /O que fazer primeiro: /);
  const sec = GC.montarRelatorio(store, { tipo: 'secretaria', alvo: 'infraestrutura', periodo: '30' });
  const s = perguntar('Resuma este relatório', { tipo: 'relatorio', rel: sec });
  assert.equal(s.acoes[0].payload.texto, 'Escreva um ofício cobrando a Infraestrutura');
});

test('Resumo do dia: "por onde começar?" põe as decisões em ordem e oferece a ação da primeira', () => {
  const resumo = GC.resumoDoDia({ atencao: store.atencao().todas, tendencias: GC.data.tendencias, risco: GC.risco ? GC.risco.resumo(ocorrencias) : null, gabinetesAtivos: [], agora: GC.agora() });
  const r = perguntar('Por onde começar hoje?', { tipo: 'resumoDia', resumo });
  assert.equal(r.cenario, 'resumoDia');
  const d1 = resumo.decisoes[0];
  assert.ok(r.texto.startsWith(`Comece por ${d1.titulo} (${d1.bairro})`));
  assert.ok(r.acoes.some((a) => a.tipo === 'agir' && a.payload.ocorrenciaId === d1.id));
  // "o que fazer com as obras?" tem assunto próprio: vai para o tema.
  assert.equal(perguntar('o que fazer com as obras?', { tipo: 'resumoDia', resumo }).cenario, 'obras');
});

test('Alertas: separa cobrança, gabinete e o resto, e oferece cobrar as estouradas de uma vez', () => {
  const lista = store.atencao().todas;
  const r = perguntar('Por onde começar?', { tipo: 'decisoes', lista });
  assert.equal(r.cenario, 'decisoes');
  assert.match(r.texto, /^São \d+ exceções esperando você\. \d+ estão fora do prazo e pedem cobrança: comece por /);
  const lote = r.acoes.find((a) => a.tipo === 'agirLote');
  assert.ok(lote.payload.ocorrenciaIds.every((id) => GC.acoesDisponiveis(ocorrencias.find((o) => o.id === id)).includes('cobrar')));
});

test('sem foco, as mesmas perguntas seguem o caminho de sempre', () => {
  assert.notEqual(perguntar('O que falta neste gabinete?', null).cenario, 'gabinete');
  assert.equal(GC.sanearResposta(GC.ia.perguntar('Por onde começar?', { ocorrencias, foco: { tipo: 'desconhecido' } })).cenario, 'fallback');
});
