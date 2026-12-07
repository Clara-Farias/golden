const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-obras.js', 'data-frota.js',
  'data-coleta.js', 'store.js', 'linha-tempo.js', 'linha-tempo-indicadores.js');
const AGORA = new Date(2026, 10, 5, 15, 30).getTime();
const DIA = 86400000;
const lista = (x) => JSON.parse(JSON.stringify(x)); // arrays do vm têm outro protótipo

test('leitosEm: em agora é a ocupação de hoje; no passado muda, dentro dos limites, sempre igual', () => {
  const hoje = GC.leitos.resumo();
  const agora = GC.leitosEm(AGORA, AGORA);
  assert.equal(agora.pct, hoje.pct);
  assert.equal(agora.utiPct, hoje.utiPct);
  const antes = GC.leitosEm(AGORA - 40 * DIA, AGORA);
  assert.deepEqual(lista(antes), lista(GC.leitosEm(AGORA - 40 * DIA, AGORA)), 'determinístico');
  assert.notEqual(antes.pct, hoje.pct);
  antes.unidades.forEach((u) => u.grupos.forEach((g) => assert.ok(g.ocupados >= 0 && g.ocupados <= g.total, u.id)));
});

test('boEm: 30 dias até o instante perto do total do mês e o dia contado só até a hora', () => {
  const r = GC.boEm(AGORA, AGORA);
  assert.ok(r.total30d > 250 && r.total30d < 480, `total ${r.total30d}`);
  assert.deepEqual(Object.keys(r.porBairro30d).sort(), Object.keys(GC.data.seguranca.porBairro30d).sort());
  const cedo = GC.boEm(new Date(2026, 10, 4, 2, 0).getTime(), AGORA).noDia;
  const tarde = GC.boEm(new Date(2026, 10, 4, 23, 0).getTime(), AGORA).noDia;
  assert.ok(cedo < tarde, 'de madrugada o dia ainda tem poucos B.O.s');
});

test('obrasEm: obra antes do início não existe e o avanço cresce até o de hoje', () => {
  const hoje = GC.obrasEm(AGORA);
  assert.equal(hoje.obras.length, GC.data.obras.obras.length);
  assert.equal(hoje.atrasadas, GC.obras.resumo().atrasadas);
  const antes = GC.obrasEm(new Date(2026, 3, 20).getTime()); // 20/04/2026
  assert.ok(!antes.obras.some((o) => o.id === 'contencao-serra'), 'a contenção começa em julho');
  const galeriaAntes = antes.obras.find((o) => o.id === 'galeria-xv');
  const galeriaHoje = hoje.obras.find((o) => o.id === 'galeria-xv');
  assert.ok(galeriaAntes.avancoPct < galeriaHoje.avancoPct);
  assert.equal(galeriaAntes.situacao, 'em_dia', 'em abril a galeria ainda estava no prazo');
});

test('periodo e periodoAnterior: 1, 7 e 30 dias terminando no dia, cortados em agora', () => {
  const hoje = GC.inicioDoDia(AGORA);
  const dia = GC.periodo('dia', hoje, AGORA);
  assert.equal(dia.inicio, hoje);
  assert.equal(dia.fim, AGORA);
  const semana = GC.periodo('semana', hoje, AGORA);
  assert.equal(semana.inicio, new Date(2026, 9, 30).getTime());
  const ant = GC.periodoAnterior(semana, AGORA);
  assert.equal(ant.ate, new Date(2026, 9, 29).getTime());
  assert.equal(ant.fim, new Date(2026, 9, 30).getTime());
  assert.equal(GC.rotuloPeriodo(semana, AGORA), '30/10 a 05/11');
  assert.equal(GC.rotuloPeriodo(dia, AGORA), 'Hoje · 05/11');
});

test('periodoEntre: qualquer intervalo, em qualquer ordem, com os dias contados e o fim cortado em agora', () => {
  const hoje = GC.inicioDoDia(AGORA);
  const p = GC.periodoEntre(hoje, new Date(2026, 9, 20).getTime(), AGORA);
  assert.equal(p.inicio, new Date(2026, 9, 20).getTime());
  assert.equal(p.ate, hoje);
  assert.equal(p.dias, 17);
  assert.equal(p.tipo, 'livre');
  assert.equal(p.fim, AGORA);
  assert.equal(GC.periodoDeDias(30, hoje, AGORA).tipo, 'mes');
  assert.equal(GC.periodoAnterior(p, AGORA).dias, 17);
  assert.equal(GC.periodoAnterior(p, AGORA).fim, p.inicio, 'o anterior emenda no período');
  // Encaixar não muda o tamanho.
  const min = new Date(2026, 9, 1).getTime();
  const fora = GC.encaixarPeriodo(GC.periodoDeDias(10, new Date(2026, 9, 3).getTime(), AGORA), min, hoje, AGORA);
  assert.equal(fora.inicio, min);
  assert.equal(fora.dias, 10);
});

test('atalhosPeriodo: hoje, ontem, últimos 7 e 30 dias, este mês e o mês passado inteiro', () => {
  const at = Object.fromEntries(GC.atalhosPeriodo(AGORA).map((a) => [a.id, GC.periodoEntre(a.inicio, a.ate, AGORA)]));
  assert.equal(at.hoje.dias, 1);
  assert.equal(at.ult7.dias, 7);
  assert.equal(at.ult30.dias, 30);
  assert.equal(at.esteMes.inicio, new Date(2026, 10, 1).getTime());
  assert.equal(at.esteMes.dias, 5);
  assert.equal(at.mesPassado.inicio, new Date(2026, 9, 1).getTime());
  assert.equal(at.mesPassado.dias, 31);
});

test('referências de comparação: nenhuma opção repete o "período anterior" no mesmo tamanho', () => {
  const hoje = GC.inicioDoDia(AGORA);
  [1, 3, 7, 14, 30, 31, 60].forEach((n) => {
    const refs = GC.referenciasComparar(n);
    assert.equal(refs[0].id, 'anterior', n);
    const pa = GC.periodoDeDias(n, hoje, AGORA);
    const ps = refs.map((r) => GC.periodoReferencia(pa, r.id, AGORA));
    ps.forEach((p) => {
      assert.equal(p.dias, n, `${n}: a comparação tem o mesmo tamanho`);
      assert.ok(p.fim <= pa.inicio, `${n}: a comparação não cai em cima do período`);
    });
    const fins = ps.map((p) => p.ate);
    assert.equal(new Set(fins).size, fins.length, `${n}: duas referências dão o mesmo período`);
    fins.slice(1).forEach((f) => assert.ok(Math.abs(f - fins[0]) > DIA * 1.5, `${n}: quase igual ao anterior`));
  });
  assert.equal(GC.referenciaValida(7, 'semana'), 'anterior');
  assert.equal(GC.referenciaValida(1, 'semana'), 'semana');
  assert.equal(GC.referenciaValida(30, 'mes'), 'anterior');
  assert.equal(GC.referenciaValida(30, 'livre'), 'livre');
  const dia = GC.periodo('dia', hoje, AGORA);
  assert.equal(GC.periodoReferencia(dia, 'semana', AGORA).ate, new Date(2026, 9, 29).getTime());
  assert.equal(GC.periodoReferencia(dia, 'mes', AGORA).ate, new Date(2026, 9, 5).getTime());
});

test('detalhePeriodo: dias do período e onde a comparação fica (sem dia faltando nem repetido)', () => {
  const hoje = GC.inicioDoDia(AGORA);
  const mes = GC.periodo('mes', hoje, AGORA);
  const ant = GC.periodoReferencia(mes, 'anterior', AGORA);
  assert.equal(ant.fim, mes.inicio, 'os 30 dias anteriores emendam no período');
  assert.equal(GC.detalhePeriodo(mes, AGORA), '30 dias · até agora');
  assert.equal(GC.detalhePeriodo(ant, AGORA, mes), '30 dias · logo antes, sem intervalo');
  const semana = GC.periodo('semana', hoje, AGORA);
  assert.equal(GC.detalhePeriodo(GC.periodoReferencia(semana, 'mes', AGORA), AGORA, semana), '7 dias · intervalo de 24 dias');
  assert.equal(GC.detalhePeriodo(GC.periodo('semana', hoje - 3 * DIA, AGORA), AGORA, semana), '7 dias · 4 dias em comum');
  assert.equal(GC.detalhePeriodo(GC.periodo('semana', hoje - 8 * DIA, AGORA), AGORA, semana), '7 dias · intervalo de 1 dia');
  assert.equal(GC.detalhePeriodo(GC.periodo('semana', hoje - 7 * DIA, AGORA), AGORA), '7 dias');
});

test('compararPeriodos: linhas com variação e tom, bairros ordenados e níveis só onde subiu', () => {
  const pa = GC.periodo('semana', GC.inicioDoDia(AGORA), AGORA);
  const pb = GC.periodoAnterior(pa, AGORA);
  const c = GC.compararPeriodos(GC.data, pa, pb, AGORA, []);
  const ids = c.linhas.map((l) => l.id);
  ['alertas', 'criticas', 'leitos', 'uti', 'bo', 'obras', 'frota', 'coleta'].forEach((id) => assert.ok(ids.includes(id), id));
  c.linhas.forEach((l) => {
    assert.equal(l.delta, Math.round((l.a - l.b) * 10) / 10, l.id);
    assert.ok(['melhor', 'pior', 'igual'].includes(l.tom), l.id);
  });
  const alertas = c.linhas.find((l) => l.id === 'alertas');
  assert.ok(alertas.a > 20 && alertas.b > 20, 'uma semana tem dezenas de alertas');
  for (let i = 1; i < c.bairros.length; i++) assert.ok(c.bairros[i - 1].delta >= c.bairros[i].delta);
  Object.entries(c.niveis).forEach(([id, n]) => {
    assert.ok(n >= 1 && n <= 4);
    assert.ok(c.bairros.find((b) => b.id === id).delta > 0);
  });
  // Mesmo pedido, mesmo resultado.
  assert.deepEqual(lista(c.linhas), lista(GC.compararPeriodos(GC.data, pa, pb, AGORA, []).linhas));
});

test('compararPeriodos: cada período traz o ponto de cada alerta (os mapas lado a lado), no mesmo filtro', () => {
  const pa = GC.periodo('semana', GC.inicioDoDia(AGORA), AGORA);
  const pb = GC.periodoAnterior(pa, AGORA);
  const c = GC.compararPeriodos(GC.data, pa, pb, AGORA, []);
  ['a', 'b'].forEach((k) => {
    const al = c[k].alertas;
    assert.equal(al.pontos.length, al.total, k);
    al.pontos.forEach((p) => assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.severidade, k));
    // Por bairro, os pontos batem com a contagem que pinta o mapa.
    Object.entries(al.porBairro).forEach(([id, n]) => assert.equal(al.pontos.filter((p) => p.bairroId === id).length, n, `${k} ${id}`));
  });
  const soCentro = GC.compararPeriodos(GC.data, pa, pb, AGORA, [], (o) => o.bairroId === 'centro');
  assert.ok(soCentro.a.alertas.pontos.every((p) => p.bairroId === 'centro'));
});

test('compararPeriodos: o filtro do mapa vale para os alertas e as ocorrências da sessão entram', () => {
  const pa = GC.periodo('dia', GC.inicioDoDia(AGORA), AGORA);
  const pb = GC.periodoAnterior(pa, AGORA);
  const sessao = [{ id: 's1', area: 'saude', bairroId: 'centro', severidade: 'critica', criadaEm: AGORA - 3600000 }];
  const sem = GC.compararPeriodos(GC.data, pa, pb, AGORA, []);
  const com = GC.compararPeriodos(GC.data, pa, pb, AGORA, sessao);
  assert.equal(com.a.alertas.total, sem.a.alertas.total + 1);
  const soSaude = GC.compararPeriodos(GC.data, pa, pb, AGORA, sessao, (o) => o.area === 'saude');
  assert.deepEqual(Object.keys(soSaude.a.alertas.porArea), ['saude']);
});
