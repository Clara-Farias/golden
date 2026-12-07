const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

const CENAS = fs.readdirSync(path.join(__dirname, '..', 'js', 'telao')).filter((f) => f.endsWith('.js')).sort().map((f) => `telao/${f}`);
const GC = carregar('contrato.js', 'store.js', 'widgets-extra.js', 'modos-mapa.js', ...CENAS);
GC.agora = () => 1_000_000_000;
GC.data = Object.assign(GC.data || {}, {
  areas: [{ id: 'saude', nome: 'Saúde' }, { id: 'obras', nome: 'Obras' }, { id: 'limpeza', nome: 'Limpeza' }],
  bairros: [{ id: 'centro', nome: 'Centro' }],
});
const cena = (id) => GC.cenasTelao.find((c) => c.id === id);
const passos = (r) => r.map((p) => (p.tipo === 'cena' ? `[${p.id}]` : p.id)).join(' ');

const C = (abertura, contexto) => ({ abertura, contexto });

test('roteiro: abre com as cenas de abertura e põe uma de contexto a cada dois alertas', () => {
  const r = GC.roteiroTelao(['a', 'b', 'c', 'd', 'e'], C(['num'], ['sec', 'res']));
  assert.equal(passos(r), '[num] a b [sec] c d [res] e');
  assert.equal(passos(GC.roteiroTelao(['a', 'b'], C(['crise', 'num'], ['sec']))), '[crise] [num] a b [sec]');
});

test('roteiro: as cenas de contexto giram de uma volta para a outra', () => {
  assert.equal(passos(GC.roteiroTelao(['a', 'b'], C(['num'], ['sec', 'res']), { giro: 0 })), '[num] a b [sec]');
  assert.equal(passos(GC.roteiroTelao(['a', 'b'], C(['num'], ['sec', 'res']), { giro: 1 })), '[num] a b [res]');
  assert.equal(passos(GC.roteiroTelao(['a', 'b'], C(['num'], ['sec', 'res']), { giro: 2 })), '[num] a b [sec]');
});

test('roteiro: um alerta só ainda ganha cena de contexto; sem alertas, todas as cenas', () => {
  assert.equal(passos(GC.roteiroTelao(['a'], C(['num'], ['sec']))), '[num] a [sec]');
  assert.equal(passos(GC.roteiroTelao([], C(['num'], ['sec', 'res']), { giro: 1 })), '[num] [res] [sec]');
  assert.equal(passos(GC.roteiroTelao(['a', 'b', 'c'], C([], []))), 'a b c');
});

test('roteiro: cena de contexto não se repete na mesma volta', () => {
  assert.equal(passos(GC.roteiroTelao(['a', 'b', 'c', 'd', 'e', 'f'], C(['num'], ['sec']))), '[num] a b [sec] c d e f');
});

test('cenas registradas: ids e ordens únicos, crise e números abrem a volta, só a crise é fixa', () => {
  const ids = GC.cenasTelao.map((c) => c.id);
  const ordens = GC.cenasTelao.map((c) => c.ordem);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(ordens).size, ordens.length);
  const emOrdem = GC.cenasTelao.slice().sort((a, b) => a.ordem - b.ordem);
  assert.deepEqual(emOrdem.filter((c) => c.abertura).map((c) => c.id).join(), 'crise,numeros');
  assert.deepEqual(emOrdem.filter((c) => c.fixa).map((c) => c.id).join(), 'crise');
  GC.cenasTelao.forEach((c) => assert.ok(c.nome && c.descricao && typeof c.montar === 'function', c.id));
});

test('ajustes salvos: valor estranho volta ao padrão', () => {
  const a = GC.ajustesTelaoValidos({ ritmo: 7, cenasDesligadas: ['linha24h', 3], soCriticas: 'sim' });
  assert.equal(a.ritmo, 8);
  assert.deepEqual([...a.cenasDesligadas], ['linha24h']);
  assert.equal(a.soCriticas, false);
  assert.equal(GC.ajustesTelaoValidos(null).ritmo, 8);
  assert.equal(GC.ajustesTelaoValidos({ ritmo: 12, soCriticas: true }).soCriticas, true);
});

test('crise: andamento das tarefas, atrasadas primeiro, câmera na ocorrência e rodízio entre gabinetes', () => {
  const sec = (nome) => ({ nome });
  const gab = (id, titulo) => ({
    gabinete: { id, titulo, ocorrenciaId: `o-${id}` }, bairro: 'Centro', abertoHaMin: 40, feitas: 1, total: 3, pct: 33, atrasadas: 1,
    tarefas: [
      { texto: 'Isolar a área', area: 'saude', status: 'concluida', secretaria: sec('Secretaria de Saúde'), atrasada: false, restanteMin: 10 },
      { texto: 'Mandar ambulância', status: 'a_fazer', secretaria: sec('Saúde'), atrasada: false, restanteMin: 25 },
      { texto: 'Desviar o trânsito', status: 'em_andamento', secretaria: sec('Mobilidade'), atrasada: true, restanteMin: -15 },
      { texto: 'Cancelada', status: 'cancelada', secretaria: sec('Obras'), atrasada: false, restanteMin: 0 },
    ],
  });
  const memoria = {};
  const dados = { gabinetes: [gab('g1', 'Desabamento no Centro'), gab('g2', 'Alagamento na Vila Nova')] };
  const r = cena('crise').montar({ dados, memoria });
  assert.equal(r.titulo, 'Desabamento no Centro');
  assert.equal(r.foco, 'o-g1');
  assert.equal(r.sub, 'Centro · aberto há 40 min · 1 de 2 gabinetes');
  assert.match(r.html, /1 de 3 demandas concluídas/);
  const ordem = [...r.html.matchAll(/tcr-texto">([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(ordem, ['Desviar o trânsito', 'Mandar ambulância', 'Isolar a área']);
  assert.match(r.html, /atrasada há 15 min/);
  assert.equal(cena('crise').montar({ dados, memoria }).titulo, 'Alagamento na Vila Nova');
  assert.equal(cena('crise').montar({ dados: { gabinetes: [] }, memoria: {} }), null);
});

const resumo = { resolvidas: 120, resolvidasAnt: 100, noPrazoPct: 88, noPrazoPctAnt: 84, tempoMedioH: 3.4, tempoMedioHAnt: 4 };
const secretarias = [
  { area: 'saude', noPrazoPct: 72, tempoMedioH: 5, metaPrazoPct: 85, noFiltro: true },
  { area: 'obras', noPrazoPct: 91, tempoMedioH: 3, metaPrazoPct: 85, noFiltro: true },
  { area: 'limpeza', noPrazoPct: 88, tempoMedioH: 2, metaPrazoPct: 85, noFiltro: true },
];
const ativa = (sev, status = 'encaminhada') => ({ severidade: sev, status, criadaEm: GC.agora(), prazoMin: 60 });

test('números: conta pelo que está no mapa e diz o que mudou desde a volta anterior', () => {
  const memoria = {};
  const fila = { total: 2, criterio: 'atencao', alertas: 2 };
  const dados = { ativas: [ativa('critica'), ativa('alta', 'em_campo')], desempenho: { resumo } };
  const r1 = cena('numeros').montar({ dados, fila, memoria });
  assert.equal(r1.titulo, '2 ocorrências precisam de atenção');
  assert.match(r1.sub, /os 2 alertas mais urgentes/);
  assert.doesNotMatch(r1.html, /volta anterior/); // primeira volta: sem comparação
  dados.ativas.push(ativa('critica'));
  const r2 = cena('numeros').montar({ dados, fila, memoria });
  assert.match(r2.html, /class="tn-var pior">▲ 1 desde a volta anterior/);
  assert.match(r2.html, /3,4 h/);
});

test('secretarias: da melhor para a pior, com quantas cumprem a meta', () => {
  const r = cena('secretarias').montar({ dados: { desempenho: { secretarias, resumo } } });
  assert.equal(r.titulo, '2 de 3 secretarias cumprem a meta de 85% no prazo');
  const ordem = [...r.html.matchAll(/ts-nome">([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(ordem, ['Obras', 'Limpeza', 'Saúde']);
  assert.match(r.html, /class="abaixo"><span class="ts-nome">Saúde/);
});

test('secretarias: com uma só no filtro, a cena é pulada', () => {
  const uma = secretarias.map((s) => Object.assign({}, s, { noFiltro: s.area === 'saude' }));
  assert.equal(cena('secretarias').montar({ dados: { desempenho: { secretarias: uma, resumo } } }), null);
});

test('resolvidas: lista as da última hora; sem nenhuma, o balanço de 30 dias', () => {
  const agora = GC.agora();
  const lista = [{ titulo: 'Poste apagado', bairroId: 'centro', noPrazo: true, resolvidaEm: agora - 10 * 60000 }];
  const r = cena('resolvidas').montar({ dados: { agora, resolvidas: lista, desempenho: { resumo } } });
  assert.equal(r.titulo, '1 ocorrência resolvida na última hora, dentro do prazo');
  assert.match(r.html, /Poste apagado<small>Centro · dentro do prazo/);
  assert.match(r.html, /há 10 min/);
  const r30 = cena('resolvidas').montar({ dados: { agora, resolvidas: [], desempenho: { resumo } } });
  assert.equal(r30.titulo, '120 ocorrências resolvidas em 30 dias');
  assert.match(r30.html, /88%/);
  assert.match(r30.html, /tn-var melhor">▼ 0,6 h sobre o mês anterior/);
});

test('tendência: compara as últimas 6 h com as 6 h anteriores', () => {
  const horas = (antes, agora) => [...Array(12).fill({ n: 0 }), ...Array(6).fill({ n: antes / 6 }), ...Array(6).fill({ n: agora / 6 })];
  const t = GC.tendencia6h(horas(12, 6));
  assert.equal(t.texto, 'Nas últimas 6 h, 6 ocorrências, menos que as 12 das 6 h anteriores');
  assert.equal(t.sentido, 'melhor');
  assert.equal(GC.tendencia6h(horas(6, 12)).sentido, 'pior');
  assert.equal(GC.tendencia6h(horas(6, 6)).texto, 'Nas últimas 6 h, 6 ocorrências, o mesmo ritmo das 6 h anteriores');
});

test('24 h: conta as abertas por hora, marca o pico e pula sem nenhuma', () => {
  const agora = new Date(2026, 10, 12, 14, 30).getTime();
  const H = 3600000;
  const todas = [
    { criadaEm: agora - 2 * H, severidade: 'critica', status: 'resolvida' },
    { criadaEm: agora - 2 * H, severidade: 'media', status: 'encaminhada' },
    { criadaEm: agora - 10 * 60000, severidade: 'alta', status: 'encaminhada' },
    { criadaEm: agora - 30 * H, severidade: 'alta', status: 'encaminhada' }, // fora das 24 h
  ];
  const r = cena('linha24h').montar({ dados: { agora, todas } });
  assert.equal(r.titulo, '3 ocorrências abertas em 24 h, com pico às 12h (2)');
  assert.equal((r.html.match(/<span class="/g) || []).length, 24);
  assert.match(r.html, /--c:50%/); // metade crítica na hora do pico
  assert.equal(cena('linha24h').montar({ dados: { agora, todas: [] } }), null);
});

test('rodapé: hora fixa, gravidade e resolvida marcada, com texto escapado', () => {
  const t = new Date(2026, 10, 12, 9, 5).getTime();
  const html = GC.htmlRodapeTelao([
    { titulo: 'Árvore <caída>', severidade: 'critica', status: 'encaminhada', criadaEm: t, bairroId: 'centro' },
    { titulo: 'Buraco', severidade: 'media', status: 'resolvida', criadaEm: t, bairroId: 'centro' },
  ], () => 'Centro');
  assert.match(html, /<span class="trf-item sev-critica"><time>09:05<\/time><i class="trf-sev"/);
  assert.match(html, /Árvore &lt;caída&gt;/);
  assert.match(html, /trf-item sev-media resolvida"><time>09:05<\/time><i class="ti ti-circle-check"/);
  assert.match(html, /<small>Centro · resolvida<\/small>/);
});

test('crise: a coluna da tarefa usa o nome curto da área', () => {
  const r = cena('crise').montar({ memoria: {}, dados: { gabinetes: [{ gabinete: { titulo: 'X' }, bairro: '', abertoHaMin: 5, feitas: 0, total: 1, pct: 0, atrasadas: 0,
    tarefas: [{ texto: 'Atender', area: 'saude', status: 'a_fazer', secretaria: { nome: 'Secretaria de Saúde' }, atrasada: false, restanteMin: 30 }] }] } });
  assert.match(r.html, /tcr-quem">Saúde</);
  assert.equal(r.foco, null);
});

test('bairros: lista os mais carregados pela gravidade e devolve os níveis para pintar o mapa', () => {
  const bairrosAntes = GC.data.bairros;
  GC.data.bairros = [{ id: 'centro', nome: 'Centro' }, { id: 'norte', nome: 'Norte' }, { id: 'sul', nome: 'Sul' }];
  const oc = (bairroId, severidade, status = 'encaminhada') => ({ bairroId, severidade, status });
  const todas = [oc('norte', 'critica'), oc('centro', 'media'), oc('centro', 'media'), oc('sul', 'alta', 'resolvida')];
  const r = cena('bairros').montar({ dados: { todas } });
  assert.equal(r.titulo, 'Norte é o bairro mais carregado, entre 2 com ocorrências abertas');
  const ordem = [...r.html.matchAll(/tb-nome">([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(ordem, ['Norte', 'Centro']);
  assert.match(r.html, /1 aberta · <b>1 crítica<\/b>/);
  assert.equal(r.niveis.norte, 4);
  assert.equal(r.niveis.sul, 0); // só resolvida: sem pintura
  assert.ok(r.niveis.centro > 0 && r.niveis.centro < 4);
  assert.equal(cena('bairros').montar({ dados: { todas: [oc('sul', 'alta', 'resolvida')] } }), null);
  GC.data.bairros = bairrosAntes;
});

test('crise: disponivel diz, sem montar, se há gabinete ativo', () => {
  assert.equal(cena('crise').disponivel({ gabinetes: [] }), false);
  assert.equal(cena('crise').disponivel({}), false);
  assert.equal(cena('crise').disponivel({ gabinetes: [{}] }), true);
});
