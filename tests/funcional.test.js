const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Vida funcional fictícia do portal do servidor (js/data-funcional.js): o retrato é determinístico, o líquido fecha
// com proventos e descontos, o regime sai da unidade, e só o servidor.html carrega o arquivo.
// Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 2).
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-equipes.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js',
  'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-usuarios.js', 'escala.js', 'data-funcional.js'];
const js = (v) => JSON.parse(JSON.stringify(v));
const preparar = (hoje) => carregar(Object.assign({ cidade: 'media' }, hoje ? { hoje } : {}), ...ARQUIVOS);

test('o retrato é determinístico: a mesma pessoa, os mesmos números', () => {
  const a = preparar();
  const b = preparar();
  a.data.usuarios.filter((u) => u.perfil === 'servidor').forEach((u) => {
    const ra = js(a.funcional.de(u));
    const rb = js(b.funcional.de(b.buscarUsuario(u.id)));
    assert.deepEqual(ra, rb, u.id);
    assert.equal(ra.ficticio, true);
  });
  const x = a.funcional.de(a.buscarUsuario('u-infraestrutura-s1'));
  const y = a.funcional.de(a.buscarUsuario('u-infraestrutura-s2'));
  assert.notEqual(x.matricula, y.matricula);
});

test('contracheque: seis meses fechados; líquido = proventos − descontos; nada negativo', () => {
  const GC = preparar();
  GC.data.usuarios.filter((u) => u.perfil === 'servidor').forEach((u) => {
    const r = GC.funcional.de(u);
    assert.equal(r.contracheques.length, 6);
    assert.equal(r.contracheques[0].mes, '2026-10', 'o mais novo é o mês anterior a hoje');
    assert.equal(r.contracheques[5].mes, '2026-05');
    r.contracheques.forEach((c) => {
      const soma = (l) => Math.round(l.reduce((s, x) => s + x.valor, 0) * 100) / 100;
      assert.equal(c.bruto, soma(c.proventos));
      assert.equal(c.totalDescontos, soma(c.descontos));
      assert.equal(c.liquido, Math.round((c.bruto - c.totalDescontos) * 100) / 100);
      assert.ok(c.liquido > 0 && c.proventos.every((p) => p.valor > 0) && c.descontos.every((d) => d.valor > 0), `${u.id} ${c.mes}`);
      assert.equal(c.proventos[0].rubrica, 'Vencimento');
    });
  });
});

test('regime pela unidade: SAMU, Guarda e Defesa Civil de campo em plantão; coleta em turno; o resto em expediente', () => {
  const GC = preparar();
  const regime = (id) => GC.funcional.de(GC.buscarUsuario(id)).regime;
  assert.equal(regime('u-saude-s3'), 'plantao_12x36'); // SAMU
  assert.equal(regime('u-seguranca-s1'), 'plantao_12x36'); // Guarda
  assert.equal(regime('u-defesa_civil-s1'), 'plantao_12x36'); // Áreas de Risco, com equipe
  assert.equal(regime('u-limpeza-s1'), 'turno'); // Coleta
  assert.equal(regime('u-infraestrutura-s1'), 'expediente');
  // Plantão: dia sim, dia não. Expediente: segunda a sexta (e sobreaviso em sábados alternados para quem é de campo).
  const plantao = GC.funcional.de(GC.buscarUsuario('u-saude-s3')).escala.mes('2026-11');
  assert.equal(plantao.length, 30);
  plantao.slice(1).forEach((d, i) => assert.notEqual(d.tipo, plantao[i].tipo, d.dia));
  const exp = GC.funcional.de(GC.buscarUsuario('u-infraestrutura-s1')).escala.mes('2026-11');
  exp.forEach((d) => {
    const sem = new Date(`${d.dia}T12:00`).getDay();
    if (sem >= 1 && sem <= 5) assert.equal(d.tipo, 'expediente', d.dia);
    else if (sem === 0) assert.equal(d.tipo, 'folga', d.dia);
  });
  assert.ok(exp.some((d) => d.tipo === 'sobreaviso'), 'Jorge é de campo: tem sobreaviso');
});

test('férias e banco de horas: saldo dentro de 0 a 30 dias, limite depois do período, horas somam os lançamentos', () => {
  const GC = preparar();
  GC.data.usuarios.filter((u) => u.perfil === 'servidor').forEach((u) => {
    const r = GC.funcional.de(u);
    assert.ok(r.ferias.saldoDias >= 0 && r.ferias.saldoDias <= 30, u.id);
    assert.ok(r.ferias.limite > r.ferias.periodoAquisitivo.ate, u.id);
    assert.equal(r.ferias.saldoDias, 30 - r.ferias.marcadas.reduce((s, f) => s + f.dias, 0));
    assert.equal(r.horas.saldoMin, r.horas.lancamentos.reduce((s, l) => s + l.minutos, 0));
    r.horas.lancamentos.forEach((l) => assert.ok(l.dia < r.hoje && l.dia >= '2026-09-06', `${u.id} ${l.dia}`));
    // Férias marcadas cobrem os dias delas na escala.
    r.ferias.marcadas.filter((f) => f.situacao === 'marcadas').forEach((f) => {
      const dia = r.escala.mes(f.de.slice(0, 7)).find((d) => d.dia === f.de);
      assert.equal(dia.tipo, 'ferias', `${u.id} ${f.de}`);
    });
  });
  // Os meses andam com o relógio da demonstração.
  const depois = preparar('2027-02-10');
  assert.equal(depois.funcional.de(depois.buscarUsuario('u-infraestrutura-s1')).contracheques[0].mes, '2027-01');
});

test('privacidade: só o servidor.html carrega o retrato funcional', () => {
  const raiz = path.join(__dirname, '..');
  const carrega = (p) => fs.readFileSync(path.join(raiz, p), 'utf8').includes('js/data-funcional.js');
  assert.equal(carrega('servidor.html'), true);
  ['index.html', 'cidadao.html', 'embed.html', 'entrar.html'].filter((p) => fs.existsSync(path.join(raiz, p))).forEach((p) => assert.equal(carrega(p), false, p));
  // O painel tem o mural (comunicados), mas não a vida funcional.
  assert.equal(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').includes('js/comunicados.js'), true);
});
