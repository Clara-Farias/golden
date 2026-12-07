const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js');
GC.agora = () => 1_700_000_000_000;
const novo = () => GC.criarStore(GC.data);

test('todas inclui resolvidas', () => {
  const s = novo();
  s.avancar('oc-05');
  assert.ok(s.todas().some((o) => o.id === 'oc-05'));
  assert.equal(s.todas().length, 24);
});

test('regras: as padrão com origem e ativa', () => {
  const r = novo().regras();
  assert.equal(r.filter((x) => x.origem === 'padrao').length, Object.keys(GC.data.regras).length);
  assert.ok(r.every((x) => x.ativa && x.retidas === 0));
  const al = r.find((x) => x.id === 'alagamento');
  assert.equal(al.nome, 'Alagamento');
  assert.equal(al.area, 'defesa_civil');
});

test('pausar retém ocorrência nova do tipo; reativar libera', () => {
  const s = novo();
  const ev = [];
  s.assinar((e) => ev.push(e.tipo));
  const extra = GC.data.ocorrenciasExtras.find((o) => o.tipo === 'queda de energia');
  s.alternarRegra('queda de energia');
  assert.equal(s.adicionar(extra), false);
  assert.ok(!s.todas().some((o) => o.id === extra.id));
  const r = s.regras().find((x) => x.id === 'queda de energia');
  assert.equal(r.ativa, false);
  assert.equal(r.retidas, 1);
  s.alternarRegra('queda de energia');
  assert.ok(s.ocorrencias().some((o) => o.id === extra.id));
  assert.equal(s.regras().find((x) => x.id === 'queda de energia').retidas, 0);
  assert.deepEqual(ev, ['regra', 'regra', 'nova']);
});

test('adicionar de tipo ativo devolve true', () => {
  assert.equal(novo().adicionar(GC.data.ocorrenciasExtras[0]), true);
});

test('criarRegra (Maia) vira rascunho, não duplica e não muda alertas30d', () => {
  const s = novo();
  const antes = GC.alertas30d();
  const dados = { nome: 'Pergunta: Onde mais alaga este mês?', expressao: 'x', fontes: ['f'], area: 'defesa_civil' };
  const a = s.criarRegra(dados);
  const b = s.criarRegra(dados);
  assert.equal(a.criada, true);
  assert.equal(b.criada, false);
  assert.equal(a.id, b.id);
  const r = s.regras().find((x) => x.id === a.id);
  assert.equal(r.origem, 'maia');
  assert.equal(r.rascunho, true);
  assert.equal(r.nova, true);
  assert.equal(r.disparos30d, 0);
  assert.equal(GC.alertas30d(), antes);
  // Rascunho não dispara nem tem chave: só o editor de regras o ativa.
  assert.equal(r.ativa, false);
  assert.equal(s.alternarRegra(a.id), false);
});

// ---- Central de alertas: números do topo e coluna Prazo ----
const GT = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js', 'tela-alertas.js');
let relogio = 1_700_000_000_000;
GT.agora = () => relogio;

test('resumoAlertas conta só a lista recebida (perfil e recorte), sem resolvidas', () => {
  const s = GT.criarStore(GT.data);
  const todas = s.todas();
  const r = GT.resumoAlertas(todas);
  assert.equal(r.abertas, s.ocorrencias().length);
  assert.equal(r.estouradas, todas.filter(GT.estourada).length);
  assert.equal(r.emCampo, todas.filter((o) => o.status === 'em_campo').length);
  const saude = todas.filter((o) => o.area === 'saude');
  assert.equal(GT.resumoAlertas(saude).abertas, saude.length);
  assert.ok(saude.length < todas.length);
  s.avancar(todas[0].id);
  s.avancar(todas[0].id);
  assert.equal(GT.resumoAlertas(s.todas()).abertas, r.abertas - 1);
});

test('prazoAlerta: em campo diz se a equipe chegou a tempo; resolvida, se fechou no prazo', () => {
  relogio = 1_700_000_000_000;
  const s = GT.criarStore(GT.data);
  const o = s.todas().find((x) => x.status === 'encaminhada' && GT.prazoRestanteMin(x) > 0);
  assert.match(GT.prazoAlerta(o).texto, /^faltam /);
  s.avancar(o.id);
  assert.deepEqual({ ...GT.prazoAlerta(o) }, { texto: 'equipe chegou no prazo', tom: 'ok' });
  const atrasada = s.todas().find((x) => GT.estourada(x));
  assert.equal(GT.prazoAlerta(atrasada).tom, 'estourado');
  s.avancar(atrasada.id);
  assert.match(GT.prazoAlerta(atrasada).texto, /^equipe chegou .* após o prazo$/);
  relogio += atrasada.prazoSolucaoMin * 60000; // "no prazo" na resolução é o prazo de solução
  assert.match(GT.prazoAlerta(atrasada).texto, /^solução atrasada há /);
  s.avancar(atrasada.id);
  assert.equal(GT.prazoAlerta(atrasada).texto, 'resolvida fora do prazo');
});

// ---- Central mais produtiva: filtros do mapa, busca, ordenação e exportação ----
const GP = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js', 'visualizacoes.js', 'relatorios.js', 'tela-alertas.js');
GP.agora = () => 1_700_000_000_000;
const SEM_FILTRO = { recorte: null, severidades: [], areas: [], bairros: [], afetados: [], tempos: [], origens: [], multi: false, tratamento: null };

test('noFiltroGlobal segue os Filtros do mapa: secretaria (inclusive envolvida), bairro, recorte e gravidade', () => {
  const todas = GP.criarStore(GP.data).todas();
  assert.equal(todas.filter((o) => GP.noFiltroGlobal(o, SEM_FILTRO)).length, todas.length);
  const conjunta = todas.find((o) => o.areasEnvolvidas.length > 1);
  const outra = conjunta.areasEnvolvidas.find((a) => a !== conjunta.area);
  assert.equal(GP.noFiltroGlobal(conjunta, { ...SEM_FILTRO, areas: [outra] }), true);
  const b = todas[0].bairroId;
  assert.ok(todas.filter((o) => GP.noFiltroGlobal(o, { ...SEM_FILTRO, bairros: [b] })).every((o) => o.bairroId === b));
  assert.ok(todas.filter((o) => GP.noFiltroGlobal(o, { ...SEM_FILTRO, severidades: ['critica'] })).every((o) => o.severidade === 'critica'));
  assert.ok(todas.filter((o) => GP.noFiltroGlobal(o, { ...SEM_FILTRO, recorte: 'estourado' })).every(GP.estourada));
});

test('buscaCentral: título, bairro, secretaria e número, sem diferença de acento; todas as palavras', () => {
  const todas = GP.criarStore(GP.data).todas();
  const o = todas.find((x) => /[áéíóúãõç]/i.test(GP.data.bairros.find((b) => b.id === x.bairroId).nome)) || todas[0];
  const nomeBairro = GP.data.bairros.find((b) => b.id === o.bairroId).nome;
  assert.equal(GP.buscaCentral(o, nomeBairro.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()), true);
  assert.equal(GP.buscaCentral(o, o.id), true);
  assert.equal(GP.buscaCentral(o, `${o.titulo.split(' ')[0]} ${nomeBairro.split(' ')[0]}`), true);
  assert.equal(GP.buscaCentral(o, 'xyzzy-inexistente'), false);
  assert.equal(GP.buscaCentral(o, '   '), true);
});

test('ordenarCentral: por coluna nos dois sentidos; sem coluna, a prioridade de sempre', () => {
  const s = GP.criarStore(GP.data);
  const lista = s.todas();
  const porBairro = GP.ordenarCentral(lista, 'bairro', 'asc').map((o) => GP.data.bairros.find((b) => b.id === o.bairroId).nome);
  assert.deepEqual(porBairro, porBairro.slice().sort((a, b) => a.localeCompare(b, 'pt-BR')));
  const desc = GP.ordenarCentral(lista, 'bairro', 'desc').map((o) => GP.data.bairros.find((b) => b.id === o.bairroId).nome);
  assert.deepEqual(desc, porBairro.slice().reverse().sort((a, b) => b.localeCompare(a, 'pt-BR')));
  const sev = GP.ordenarCentral(lista, 'gravidade').map((o) => o.severidade);
  assert.deepEqual(sev, sev.slice().sort((a, b) => ['critica', 'alta', 'media'].indexOf(a) - ['critica', 'alta', 'media'].indexOf(b)));
  const prazo = GP.ordenarCentral(lista.filter((o) => o.status === 'encaminhada'), 'prazo').map((o) => GP.prazoRestanteMin(o));
  assert.deepEqual(prazo, prazo.slice().sort((a, b) => a - b));
  assert.deepEqual(GP.ordenarCentral(lista, null).map((o) => o.id), GP.ordenarCentral(lista, 'inexistente').map((o) => o.id));
  assert.ok(GP.COLUNAS_CENTRAL.includes('situacao'));
});

test('csvCentral: cabeçalho, uma linha por ocorrência, ";" e BOM', () => {
  const lista = GP.criarStore(GP.data).ocorrencias().slice(0, 3);
  const csv = GP.csvCentral(lista);
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  const linhas = csv.slice(1).trim().split('\r\n');
  assert.equal(linhas.length, 4);
  assert.match(linhas[0], /^"?Número"?;"?Urgência"?;"?Alerta"?/);
  assert.ok(linhas[1].includes(lista[0].id));
  assert.ok(!/\p{Extended_Pictographic}/u.test(csv), 'sem emoji no CSV');
});

test('gruposRelacionados: mesmo tipo no mesmo bairro (ou perto) fica embaixo do mais antigo; resolvida não entra', () => {
  const s = GP.criarStore(GP.data);
  const base = s.ocorrencias().find((o) => o.status === 'encaminhada');
  const irma = Object.assign({}, base, { id: 'irma', abertaHaMin: 1, lat: base.lat + 0.001, lng: base.lng, bairroId: base.bairroId });
  const longe = Object.assign({}, base, { id: 'longe', abertaHaMin: 1, bairroId: GP.data.bairros.find((b) => b.id !== base.bairroId).id, lat: base.lat + 0.05, lng: base.lng + 0.05 });
  const lista = [...s.todas(), Object.assign({}, irma, { criadaEm: base.criadaEm + 60000, status: 'encaminhada' }), Object.assign({}, longe, { criadaEm: base.criadaEm + 60000, status: 'encaminhada' })];
  const g = GP.gruposRelacionados(lista);
  assert.ok((g.get(base.id) || []).includes('irma'));
  assert.ok(![...g.values()].some((f) => f.includes('longe')));
  // Nenhum relacionado é também principal de outro grupo.
  const filhos = new Set([...g.values()].flat());
  assert.ok([...g.keys()].every((k) => !filhos.has(k)));
  const resolvida = Object.assign({}, irma, { id: 'velha', status: 'resolvida', criadaEm: base.criadaEm + 1 });
  assert.ok(![...GP.gruposRelacionados([...lista, resolvida]).values()].some((f) => f.includes('velha')));
});

test('novidadesDesde: nova depois da visita, mudou pela linha do tempo; sem visita, nada', () => {
  const s = GP.criarStore(GP.data);
  const lista = s.todas();
  assert.equal(GP.novidadesDesde(lista, null).size, 0);
  const agora = GP.agora();
  const visita = agora - 5 * 60000;
  const antiga = lista.find((o) => o.criadaEm < visita && o.status === 'encaminhada');
  antiga.linhaTempo.push({ t: agora, texto: '🚧 Equipe em campo' });
  const nova = lista.find((o) => o.criadaEm >= visita) || Object.assign(lista[1], { criadaEm: agora });
  const n = GP.novidadesDesde(lista, visita);
  assert.deepEqual({ ...n.get(antiga.id) }, { tipo: 'mudou', texto: 'Equipe em campo' });
  assert.equal(n.get(nova.id).tipo, 'nova');
  assert.ok(lista.filter((o) => o.criadaEm < visita && !o.linhaTempo.some((x) => x.t > visita)).every((o) => !n.has(o.id)));
});

test('casosRecorrentes: mesma secretaria no mesmo bairro acima do limite, com as abertas e o mês anterior', () => {
  const s = GP.criarStore(GP.data);
  const lista = s.todas();
  const lim = GP.limitesAtencao().recorrenteMin;
  const rec = GP.casosRecorrentes(lista);
  assert.ok(rec.length > 0);
  rec.forEach((p) => {
    const hist = (GP.data.historico30d[p.area] || {})[p.bairroId] || 0;
    const daqui = lista.filter((o) => o.area === p.area && o.bairroId === p.bairroId);
    assert.equal(p.casos, hist + daqui.length);
    assert.ok(p.casos > lim);
    assert.deepEqual(p.abertas.map((o) => o.id), daqui.filter((o) => o.status !== 'resolvida').map((o) => o.id));
    assert.equal(p.variacao, p.casos - ((GP.data.historicoMesAnterior[p.area] || {})[p.bairroId] || 0));
  });
  // Mobilidade no Centro (9 no histórico + o semáforo) entra; com abertas vêm antes.
  assert.ok(rec.some((p) => p.chave === 'mobilidade|centro'));
  const primeiraSem = rec.findIndex((p) => !p.abertas.length);
  if (primeiraSem >= 0) assert.ok(rec.slice(primeiraSem).every((p) => !p.abertas.length));
  // Filtros do mapa e recorte do perfil.
  assert.ok(GP.casosRecorrentes(lista, { filtros: { bairros: ['centro'] } }).every((p) => p.bairroId === 'centro'));
  assert.ok(GP.casosRecorrentes(lista, { areas: ['mobilidade'] }).every((p) => p.area === 'mobilidade'));
  // Limite maior, menos casos.
  assert.ok(GP.casosRecorrentes(lista, { limite: 50 }).length === 0);
});

test('agruparCentral: por tipo, bairro e secretaria; tipos sem parecidas vão para o último grupo', () => {
  const lista = GP.criarStore(GP.data).todas();
  assert.equal(GP.agruparCentral(lista, 'relacionados'), null);
  assert.equal(GP.agruparCentral(lista, 'nenhum'), null);
  ['tipo', 'bairro', 'secretaria'].forEach((modo) => {
    const g = GP.agruparCentral(lista, modo);
    // Cada ocorrência aparece uma vez, na ordem da lista dentro do grupo.
    assert.deepEqual(g.flatMap((x) => x.itens.map((o) => o.id)).sort(), lista.map((o) => o.id).sort());
    g.forEach((x) => assert.deepEqual(x.itens.map((o) => lista.indexOf(o)), x.itens.map((o) => lista.indexOf(o)).slice().sort((a, b) => a - b)));
  });
  const porTipo = GP.agruparCentral(lista, 'tipo');
  const alag = porTipo.find((x) => x.chave === 'alagamento');
  assert.equal(alag.rotulo, 'Alagamento');
  assert.equal(alag.itens.length, 3);
  assert.equal(alag.bairros, 2);
  const outros = porTipo[porTipo.length - 1];
  assert.ok(outros.outros);
  assert.ok(porTipo.slice(0, -1).every((x) => x.itens.length > 1));
  const porBairro = GP.agruparCentral(lista, 'bairro');
  assert.equal(porBairro.find((x) => x.chave === 'centro').rotulo, 'Centro');
  const sec = GP.agruparCentral(lista, 'secretaria').find((x) => x.chave === 'defesa_civil');
  assert.equal(sec.criticas, lista.filter((o) => o.area === 'defesa_civil' && o.status !== 'resolvida' && o.severidade === 'critica').length);
});
