const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Desfazer (volta ao "antes" só o que a ação mudou, e só se ninguém mexeu depois) e o texto da confirmação.
const GC = carregar('data.js', 'data-alertas.js', 'data-equipes.js', 'store.js', 'operacao.js', 'ajudas.js', 'desfazer.js');

// Armazenamento cru (texto), como o localStorage.
function armazenamento() {
  const m = {};
  return { ler: (k) => (k in m ? m[k] : null), gravar: (k, v) => { if (v == null) delete m[k]; else m[k] = v; }, m };
}
function montar() {
  const A = armazenamento();
  const relidas = [];
  const relogio = { t: 1_000 };
  const reg = GC.criarDesfazer({ armazenamento: A, chaves: () => ['k.a', 'k.b'], recarregar: (k) => relidas.push(k), relogio: () => relogio.t });
  const store = GC.criarStore(GC.data);
  return { A, reg, store, relidas, relogio };
}
const aberta = (store) => store.ocorrencias().find((o) => o.status === 'encaminhada');

test('volta só a chave que a ação mudou e avisa quem relê', () => {
  const { A, reg, store, relidas } = montar();
  A.gravar('k.a', '1');
  A.gravar('k.b', 'x');
  const foto = reg.fotografar({ store });
  A.gravar('k.a', '2');
  reg.registrar({ rotulo: 'Mudou a', foto: foto.fixar() });
  const r = reg.desfazer();
  assert.equal(r.ok, true);
  assert.equal(A.ler('k.a'), '1');
  assert.equal(A.ler('k.b'), 'x');
  assert.deepEqual(relidas, ['k.a']);
  assert.equal(reg.desfazer().motivo, 'nada');
});

test('chave que não existia antes some ao desfazer', () => {
  const { A, reg, store } = montar();
  const foto = reg.fotografar({ store });
  A.gravar('k.b', 'novo');
  reg.registrar({ rotulo: 'Criou b', foto: foto.fixar() });
  assert.equal(reg.desfazer().ok, true);
  assert.equal(A.ler('k.b'), null);
});

test('ação que não mudou nada não vira "Desfazer"', () => {
  const { reg, store } = montar();
  const foto = reg.fotografar({ store });
  assert.equal(reg.registrar({ rotulo: 'Nada', foto: foto.fixar() }), null);
  assert.equal(reg.tamanho(), 0);
});

test('alguém mexeu depois (a secretaria respondeu): recusa e não apaga o que o outro fez', () => {
  const { A, reg, store } = montar();
  A.gravar('k.a', '1');
  const foto = reg.fotografar({ store });
  A.gravar('k.a', '2');
  reg.registrar({ rotulo: 'Cobrou', foto: foto.fixar() });
  A.gravar('k.a', '3'); // outra aba
  const r = reg.desfazer();
  assert.equal(r.ok, false);
  assert.equal(r.motivo, 'mudou');
  assert.equal(A.ler('k.a'), '3');
});

test('ocorrência volta ao retrato de antes (priorizar), na mesma referência, e emite "restaurada"', () => {
  const { reg, store } = montar();
  const o = aberta(store);
  const prazoAntes = o.prazoMin;
  const eventos = [];
  store.assinar((e) => eventos.push(e.tipo));
  const foto = reg.fotografar({ store, ocorrencias: [o.id] });
  assert.equal(store.agir(o.id, 'priorizar'), true);
  assert.equal(o.acaoPrefeito, 'priorizar');
  reg.registrar({ rotulo: 'Priorizou', foto: foto.fixar() });
  const r = reg.desfazer();
  assert.equal(r.ok, true);
  assert.equal(o.acaoPrefeito, null);
  assert.equal(o.prazoMin, prazoAntes);
  assert.equal(store.buscar(o.id), o);
  assert.ok(eventos.includes('restaurada'));
  assert.ok(r.retratos[o.id], 'devolve o retrato para as outras abas');
});

test('resolver desfeito: volta a aberta e sai da conta das resolvidas', () => {
  const { reg, store } = montar();
  const o = aberta(store);
  const resolvidas = () => store.desempenho().resumo.resolvidas;
  const antes = resolvidas();
  const foto = reg.fotografar({ store, ocorrencias: [o.id] });
  assert.equal(store.resolver(o.id, 'Feito'), true);
  assert.equal(resolvidas(), antes + 1);
  reg.registrar({ rotulo: 'Resolveu', foto: foto.fixar() });
  assert.equal(reg.desfazer().ok, true);
  assert.equal(o.status, 'encaminhada');
  assert.equal(resolvidas(), antes);
});

test('desfaz da mais recente para a mais antiga; vence depois da janela', () => {
  const { A, reg, store, relogio } = montar();
  A.gravar('k.a', '0');
  for (const v of ['1', '2']) {
    const f = reg.fotografar({ store });
    A.gravar('k.a', v);
    reg.registrar({ rotulo: `→${v}`, foto: f.fixar() });
  }
  assert.equal(reg.ultimo().rotulo, '→2');
  assert.equal(reg.desfazer().ok, true);
  assert.equal(A.ler('k.a'), '1');
  assert.equal(reg.desfazer().ok, true);
  assert.equal(A.ler('k.a'), '0');
  const f = reg.fotografar({ store });
  A.gravar('k.a', '9');
  reg.registrar({ rotulo: 'velha', foto: f.fixar() });
  relogio.t += GC.JANELA_DESFAZER_MS + 1;
  assert.equal(reg.ultimo(), null);
  assert.equal(reg.desfazer().motivo, 'nada');
});

test('operação: o evento "desfazer" leva os retratos e as outras abas voltam a ocorrência', () => {
  const op = GC.criarOperacao();
  const aba1 = GC.criarStore(GC.data);
  const aba2 = GC.criarStore(GC.data);
  const o1 = aba1.ocorrencias().find((o) => o.status === 'encaminhada' && !o.equipeId && GC.equipeLivre(aba1, o.area));
  const id = o1.id;
  const antes = aba1.retrato(id);
  const ev = op.registrar({ tipo: 'despachar', oid: id, equipeId: GC.equipeLivre(aba1, o1.area).id });
  assert.equal(GC.aplicarOperacao(aba1, ev), true);
  assert.equal(GC.aplicarOperacao(aba2, ev), true);
  assert.ok(aba2.buscar(id).equipeId);
  const desf = op.registrar({ tipo: 'desfazer', oid: id, retratos: { [id]: antes } });
  assert.ok(desf, 'aceita o tipo "desfazer" com retratos');
  assert.equal(op.registrar({ tipo: 'desfazer', oid: id }), null, 'sem retratos, não');
  assert.equal(GC.aplicarOperacao(aba2, desf), true);
  assert.equal(aba2.buscar(id).equipeId, antes.equipeId);
  assert.ok(!GC.TIPOS_OPERACAO.includes('desfazer'), 'não é um gesto com permissão própria');
});

test('confirmação: só as ações de efeito grande pedem, com texto que diz o efeito', () => {
  const store = GC.criarStore(GC.data);
  const o = store.ocorrencias().find((x) => (x.areasEnvolvidas || []).length > 1) || aberta(store);
  const g = GC.confirmacaoDe('ocorrencia.gabinete', o);
  assert.match(g.titulo, /gabinete/i);
  assert.equal(g.sim, 'Convocar gabinete');
  assert.match(GC.confirmacaoDe('operacao.resolver', o).texto, /sai do mapa/);
  assert.match(GC.confirmacaoDe('operacao.devolver', o, { para: 'saude' }).titulo, /Saúde/);
  assert.match(GC.confirmacaoDe('ajuda.determinar', { de: 'saude', para: 'seguranca' }).texto, /Segurança/);
  assert.equal(GC.confirmacaoDe('ocorrencia.priorizar', o), null);
  assert.equal(GC.confirmacaoDe('operacao.despachar', o), null);
  assert.equal(GC.confirmacaoDe('operacao.resolver', null), null);
});
