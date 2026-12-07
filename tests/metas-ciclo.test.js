const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Uma meta só em todas as telas e o ciclo do pacto (spec: docs/specs/2026-11-12-vila-dourada-metas-ciclo-design.md):
// GC.metaVigente, caminho até a meta, ritmo, apuração no prazo, caixa, pauta, relatório e Maia.
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'indicadores.js', 'pactos.js', 'reuniao.js', 'caixa-entrada.js', 'relatorios.js'];
const DIA = 86400000;
// "Hoje" dos dados: 05/11/2026; a série de 12 meses termina em 10/2026.
const AGORA = new Date(2026, 10, 12, 12).getTime();

function preparar(extra = []) {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS, ...extra);
  GC.agora = () => AGORA;
  GC.pactos = GC.criarPactos({ agora: () => AGORA });
  return GC;
}
const js = (v) => JSON.parse(JSON.stringify(v)); // arrays do vm são de outro realm
const ficha = (GC, id) => GC.CATALOGO_INDICADORES.find((i) => i.id === id);
// Pacto aceito num dia (o registro anda no relógio que a gente manda).
function pactuar(GC, id, { valor, prazo, linhaBase = null, marcos, em = AGORA }) {
  return GC.pactos.comRelogio(em, () => {
    assert.equal(GC.pactos.propor(ficha(GC, id), { valor, prazo, motivo: 'Combinado na reunião', marcos }, 'setor').ok, true);
    return GC.pactos.aceitar(id, 'prefeito', 'Prefeito', { linhaBase });
  });
}
const avaliar = (GC, area, opcoes = {}) => GC.avaliarIndicadores(GC.contextoIndicadores(null), Object.assign({ area }, opcoes));
const um = (GC, id, opcoes) => avaliar(GC, ficha(GC, id).area, opcoes).find((i) => i.id === id);

test('metaVigente: catálogo sem pacto; pactuada depois do aceite; com "em", a que valia no momento', () => {
  const GC = preparar();
  assert.deepEqual({ ...GC.metaVigente('SAU03') }, { valor: 60, origem: 'catalogo', prazo: null, pactuadaEm: null, linhaBase: null, marcos: null, pactoVencido: false, apurada: null });
  const t1 = AGORA - 60 * DIA;
  pactuar(GC, 'SAU03', { valor: 66, prazo: '2027-03', linhaBase: 71, em: t1 });
  const m = GC.metaVigente('SAU03');
  assert.equal(m.valor, 66);
  assert.equal(m.origem, 'pacto');
  assert.equal(m.linhaBase, 71);
  assert.equal(GC.metaVigente('SAU03', { em: t1 - DIA }).origem, 'catalogo');
  // Segundo ciclo: o primeiro fecha como substituído; antes do novo aceite, valia o primeiro.
  const t2 = AGORA - 10 * DIA;
  pactuar(GC, 'SAU03', { valor: 64, prazo: '2027-06', linhaBase: 70, em: t2 });
  assert.equal(GC.metaVigente('SAU03').valor, 64);
  assert.equal(GC.metaVigente('SAU03', { em: t2 - DIA }).valor, 66);
  assert.equal(GC.pactos.pacto('SAU03').ciclos[0].resultado, 'substituida');
  // O portal (publico) e os indicadores sem pasta ficam sempre com o catálogo.
  assert.equal(GC.metaVigente('SAU03', { publico: true }).valor, 60);
  assert.equal(GC.metaVigente('GAB01').origem, 'catalogo');
});

test('uma meta só: a pactuada vale no cartão, na série da secretaria, no relatório e na Maia', () => {
  const GC = preparar(['ia-roteiro.js']);
  const store = GC.criarStore(GC.data);
  GC.storeAtual = store;
  assert.equal(GC.data.secretarias.saude.serie.meta, 60);
  pactuar(GC, 'SAU03', { valor: 65, prazo: '2027-02', linhaBase: 71, em: AGORA - 20 * DIA });
  const i = GC.avaliarIndicadores(GC.contextoIndicadores(store), { area: 'saude' }).find((x) => x.id === 'SAU03');
  assert.equal(i.metaAtual, 65);
  assert.equal(i.metaDoPlano, 60);
  assert.equal(GC.data.secretarias.saude.serie.meta, 65, 'a série acompanha o pacto');
  const rel = GC.montarRelatorio(store, { tipo: 'secretaria', alvo: 'saude', periodo: '30' });
  const sec = rel.secoes.find((s) => s.id === 'metas-pactuadas');
  const linha = sec.linhas.find((l) => l[0] === i.nome);
  assert.match(linha[3], /^65 min até 02\/2027/);
  assert.equal(linha[2], '60 min');
  assert.match(rel.topicos[0], /meta de 65 min \(pactuada\)/);
  const ev = rel.secoes.find((s) => s.id === 'evolucao');
  assert.equal(ev.linhas[ev.linhas.length - 1][2], '65 min', 'o mês passado já tinha a pactuada');
  // Portal: a meta do catálogo.
  assert.equal(GC.avaliarIndicadores(GC.contextoIndicadores(store), { publico: true }).find((x) => x.id === 'SAU03').metaAtual, 60);
  const r = GC.ia.perguntar('A Saúde está no ritmo da meta?', { ocorrencias: store.ocorrencias(), memoria: [] });
  assert.match(r.texto, /Espera média nas UBS: .*meta 65 min até 02\/2027/);
  // Registro novo (sem pacto): tudo volta ao catálogo.
  GC.pactos = GC.criarPactos({ agora: () => AGORA });
  GC.alinharMetasDasSeries();
  assert.equal(GC.data.secretarias.saude.serie.meta, 60);
});

test('mudança no registro em outra aba realinha a série pelo recarregar', () => {
  const GC = preparar();
  const A = { m: {}, ler(k) { return this.m[k] ? JSON.parse(this.m[k]) : null; }, gravar(k, v) { this.m[k] = JSON.stringify(v); } };
  GC.pactos = GC.criarPactos({ armazenamento: A, agora: () => AGORA });
  const outraAba = GC.criarPactos({ armazenamento: A, agora: () => AGORA });
  outraAba.propor(ficha(GC, 'LIM01'), { valor: 93, prazo: '2027-02', motivo: 'Caminhões novos' }, 'setor');
  outraAba.aceitar('LIM01', 'prefeito', '', { linhaBase: 87 });
  assert.equal(GC.data.secretarias.limpeza.serie.meta, 95);
  GC.pactos.recarregar();
  assert.equal(GC.data.secretarias.limpeza.serie.meta, 93);
});

test('caminho até a meta: linha reta da linha de base, ou os marcos escritos; ritmo nos dois sentidos', () => {
  const GC = preparar();
  const aceite = new Date(2026, 8, 10).getTime(); // 10/09/2026
  // Menor é melhor: 71 → 59 em quatro meses (out, nov, dez, jan) = 3 por mês.
  const caminho = GC.trajetoriaMeta({ valor: 59, prazo: '2027-01', pactuadaEm: aceite, linhaBase: 71 });
  assert.deepEqual(js(caminho.map((c) => [c.mes, c.valor])), [['2026-10', 68], ['2026-11', 65], ['2026-12', 62], ['2027-01', 59]]);
  const marcos = GC.trajetoriaMeta({ valor: 59, prazo: '2027-01', pactuadaEm: aceite, linhaBase: 71, marcos: [{ mes: '2026-12', valor: 61 }] });
  assert.deepEqual(js(marcos.map((c) => [c.mes, c.valor])), [['2026-12', 61], ['2027-01', 59]]);
  assert.equal(GC.marcoDoMes({ valor: 59, prazo: '2027-01', pactuadaEm: aceite, linhaBase: 71, marcos: [{ mes: '2026-12', valor: 61 }] }, '2026-11'), 71, 'antes do primeiro marco: a linha de base');
  // Ritmo (novembro: marco 65).
  const meta = GC.metaVigente('SAU03');
  const ind = (valorAtual, polaridade = 'menor', m = { valor: 59, prazo: '2027-01', pactuadaEm: aceite, linhaBase: 71 }) => ({ valorAtual, polaridade, metaInfo: Object.assign({}, meta, m, { origem: 'pacto', pactoVencido: false }) });
  assert.equal(GC.ritmoIndicador(ind(64), AGORA), 'no_ritmo');
  assert.equal(GC.ritmoIndicador(ind(66), AGORA), 'atrasado');
  // Maior é melhor: 87 → 93 até 01/2027 (out 88,5, nov 90).
  const maior = { valor: 93, prazo: '2027-01', pactuadaEm: aceite, linhaBase: 87 };
  assert.equal(GC.ritmoIndicador(ind(90, 'maior', maior), AGORA), 'no_ritmo');
  assert.equal(GC.ritmoIndicador(ind(89, 'maior', maior), AGORA), 'atrasado');
  assert.equal(GC.ritmoIndicador(ind(null), AGORA), null);
  // No indicador avaliado.
  pactuar(GC, 'SAU03', { valor: 59, prazo: '2027-01', linhaBase: 71, em: aceite });
  const i = um(GC, 'SAU03');
  assert.equal(i.marcoAtual, 65);
  assert.equal(i.ritmo, i.valorAtual <= 65 ? 'no_ritmo' : 'atrasado');
});

test('proposta: marcos opcionais validados (mês antes do prazo, um por mês, com valor)', () => {
  const GC = preparar();
  const base = { valor: 60, prazo: '2027-03', motivo: 'x' };
  assert.equal(GC.pactos.propor(ficha(GC, 'SAU03'), Object.assign({ marcos: [{ mes: '2027-04', valor: 62 }] }, base), 'setor').motivo, 'marcos');
  assert.equal(GC.pactos.propor(ficha(GC, 'SAU03'), Object.assign({ marcos: [{ mes: '2027-01', valor: '' }] }, base), 'setor').motivo, 'marcos');
  assert.equal(GC.pactos.propor(ficha(GC, 'SAU03'), Object.assign({ marcos: [{ mes: '2027-01', valor: 64 }, { mes: '2027-01', valor: 63 }] }, base), 'setor').motivo, 'marcos');
  const r = GC.pactos.propor(ficha(GC, 'SAU03'), Object.assign({ marcos: [{ mes: '2027-02', valor: 62 }, { mes: '', valor: '' }, { mes: '2027-01', valor: 64 }] }, base), 'setor');
  assert.equal(r.ok, true);
  assert.deepEqual(js(r.pacto.proposta.marcos.map((m) => m.mes)), ['2027-01', '2027-02']);
  GC.pactos.aceitar('SAU03', 'prefeito', '', { linhaBase: 71 });
  assert.equal(GC.metaVigente('SAU03').marcos.length, 2);
});

test('apuração no prazo: pelo ponto da série, ou pelo valor de agora; uma vez só; a meta vencida continua valendo', () => {
  const GC = preparar();
  // SAU03 tem série: o prazo 09/2026 é o ponto de setembro (65 min, a série é 82 … 65, 71).
  pactuar(GC, 'SAU03', { valor: 64, prazo: '2026-09', linhaBase: 74, em: new Date(2026, 4, 10).getTime() });
  // SAU01 não tem série: vale o valor de agora (polaridade menor; meta folgada = cumprida).
  const atual = um(GC, 'SAU01').valorAtual;
  pactuar(GC, 'SAU01', { valor: Math.ceil(atual) + 2, prazo: '2026-10', em: new Date(2026, 6, 1).getTime() });
  // LIM01 ainda no prazo: não apura.
  pactuar(GC, 'LIM01', { valor: 93, prazo: '2027-02', linhaBase: 87 });
  assert.deepEqual(js(GC.pactos.vencidos(AGORA).map((p) => p.indicadorId).sort()), ['SAU01', 'SAU03']);
  const inds = GC.avaliarIndicadores(GC.contextoIndicadores(null));
  const feitas = GC.apurarPactos(GC.pactos, inds, AGORA);
  const por = Object.fromEntries(feitas.map((c) => [c.indicadorId, c]));
  assert.equal(por.SAU03.valor, GC.data.secretarias.saude.serie.meses[10]);
  assert.equal(por.SAU03.fonte, 'serie');
  assert.equal(por.SAU03.resultado, por.SAU03.valor <= 64 ? 'cumprida' : 'nao_cumprida');
  assert.equal(por.SAU01.fonte, 'agora');
  assert.equal(por.SAU01.resultado, 'cumprida');
  assert.equal(GC.apurarPactos(GC.pactos, inds, AGORA).length, 0, 'apura uma vez só');
  const i = um(GC, 'SAU03');
  assert.equal(i.metaAtual, 64, 'continua valendo');
  assert.equal(i.pactoVencido, true);
  assert.equal(i.ritmo, null);
  assert.equal(GC.pactos.vencidasSemNovoPacto('saude').length, 2);
  // Nova proposta tira da lista de "sem novo pacto".
  GC.pactos.propor(ficha(GC, 'SAU03'), { valor: 62, prazo: '2027-03', motivo: 'Próximo ciclo' }, 'setor');
  assert.deepEqual(js(GC.pactos.vencidasSemNovoPacto('saude').map((p) => p.indicadorId)), ['SAU01']);
});

test('caixa do secretário: meta vencida pede o próximo ciclo; fora da meta mas no ritmo não pede plano', () => {
  const GC = preparar();
  pactuar(GC, 'SAU03', { valor: 50, prazo: '2026-09', linhaBase: 74, em: new Date(2026, 4, 10).getTime() });
  GC.apurarPactos(GC.pactos, GC.avaliarIndicadores(GC.contextoIndicadores(null)), AGORA);
  let caixa = GC.caixaDeEntrada({ pactos: GC.pactos, indicadores: avaliar(GC, 'saude'), area: 'saude', agora: AGORA });
  const vencida = caixa.itens.find((it) => it.tipo === 'meta_vencida');
  assert.match(vencida.texto, /^Meta de 50 min até 09\/2026: não cumprida \(apurado \d+ min\)$/);
  // Ritmo: 71 → 40 até 04/2027, aceito em 10/2026 (marco de novembro ≈ 65,8). Com o valor de agora abaixo do marco: no ritmo.
  GC.pactos = GC.criarPactos({ agora: () => AGORA });
  const inds = avaliar(GC, 'saude');
  const sau01 = inds.find((i) => i.id === 'SAU01');
  pactuar(GC, 'SAU01', { valor: Math.floor(sau01.valorAtual) - 30, prazo: '2027-04', linhaBase: sau01.valorAtual + 20, em: new Date(2026, 9, 5).getTime() });
  const i = um(GC, 'SAU01');
  assert.equal(i.situacao, 'critico');
  assert.equal(i.ritmo, 'no_ritmo');
  caixa = GC.caixaDeEntrada({ pactos: GC.pactos, indicadores: avaliar(GC, 'saude'), area: 'saude', agora: AGORA });
  assert.equal(caixa.itens.some((it) => it.tipo === 'meta_sem_plano' && it.indicadorId === 'SAU01'), false);
});

test('pauta da reunião: metas apuradas no período', () => {
  const GC = preparar();
  pactuar(GC, 'SAU03', { valor: 64, prazo: '2026-10', linhaBase: 74, em: new Date(2026, 4, 10).getTime() });
  GC.apurarPactos(GC.pactos, GC.avaliarIndicadores(GC.contextoIndicadores(null)), AGORA);
  const pauta = GC.pautaReuniao({ area: 'saude', indicadores: avaliar(GC, 'saude'), pactos: GC.pactos, agora: AGORA });
  assert.equal(pauta.metasApuradas.length, 1);
  const item = pauta.itens.find((it) => it.indicadorId === 'SAU03' && it.tipo.startsWith('meta_'));
  assert.equal(item.tipo, 'meta_nao_cumprida');
  assert.equal(item.texto, `Espera média nas UBS: meta 64 min até 10/2026, apurado ${GC.data.secretarias.saude.serie.meses[11]} min. Não cumprida.`);
});

test('semente de demonstração: só com o registro vazio; a espera nas UBS vence na abertura', () => {
  const GC = preparar();
  assert.equal(GC.semearPactosDemo(GC.pactos, AGORA), true);
  assert.equal(GC.semearPactosDemo(GC.pactos, AGORA), false, 'não semeia duas vezes');
  assert.equal(GC.pactos.pacto('SAU03').simulado, true);
  assert.equal(GC.pactos.pacto('SAU03').vigente.prazo, '2026-10');
  assert.equal(typeof GC.pactos.pacto('LIM01').vigente.linhaBase, 'number');
  const feitas = GC.apurarPactos(GC.pactos, GC.avaliarIndicadores(GC.contextoIndicadores(null)), AGORA);
  assert.deepEqual(js(feitas.map((c) => [c.indicadorId, c.resultado])), [['SAU03', 'nao_cumprida']]);
  // Registro com qualquer coisa: não semeia.
  const outro = GC.criarPactos({ agora: () => AGORA });
  outro.salvarNota('saude', 'algo');
  assert.equal(GC.semearPactosDemo(outro, AGORA), true, 'nota não conta como pacto nem plano');
  const comPlano = GC.criarPactos({ agora: () => AGORA });
  comPlano.criarPlano(ficha(GC, 'SAU01'), { causa: 'x', acoes: [{ texto: 'y', prazo: '2026-12-01' }] });
  assert.equal(GC.semearPactosDemo(comPlano, AGORA), false);
});
