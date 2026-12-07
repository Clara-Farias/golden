const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Cada widget do catálogo (GC.WIDGETS) tem quem desenhe o conteúdo: um arquivo em js/widgets/,
// os widgets extras (js/widgets-extra.js) ou um dos casos especiais de js/widgets.js.
const ESPECIAIS = ['pulsos', 'desempenho'];
const dominios = fs.readdirSync(path.join(__dirname, '..', 'js', 'widgets')).filter((f) => f !== 'base.js').map((f) => `widgets/${f}`);
// visualizacoes.js já traz js/widgets/ (tests/helpers/carregar.js).
const GC = carregar('contrato.js', 'data.js', 'visualizacoes.js', 'widgets-extra.js');

test('todo widget do catálogo tem conteúdo registrado', () => {
  const semConteudo = GC.WIDGETS.map((w) => w.id)
    .filter((id) => !ESPECIAIS.includes(id) && !GC.conteudoWidget[id] && !(GC.WIDGETS_EXTRA && GC.WIDGETS_EXTRA[id]));
  assert.deepEqual([...semConteudo], []); // a lista vem do contexto do vm: copia para comparar
});

test('um arquivo por domínio, registrando o widget de mesmo nome', () => {
  for (const f of dominios) {
    const id = path.basename(f, '.js');
    if (id === 'geral') continue; // números e satisfação
    assert.equal(typeof GC.conteudoWidget[id], 'function', `js/${f} registra GC.conteudoWidget.${id}`);
  }
});

test('catálogo em ordem, sem id nem ordem repetidos, e o painel padrão acompanha', () => {
  const ids = GC.WIDGETS.map((w) => w.id);
  const ordens = GC.WIDGETS.map((w) => w.ordem);
  assert.equal(new Set(ids).size, ids.length, 'id repetido');
  assert.equal(new Set(ordens).size, ordens.length, 'ordem repetida');
  assert.deepEqual([...ordens], [...ordens].sort((a, b) => a - b), 'catálogo fora da ordem');
  // Os de domínio (registrados em js/widgets/) entram no painel padrão, na posição da ordem.
  assert.deepEqual([...GC.WIDGETS_PADRAO].slice(0, 4), ['pulsos', 'satisfacao', 'coleta', 'frota']);
  assert.equal(GC.VISTAS_PRONTAS.find((v) => v.id === 'cidade').widgets.ativos, GC.WIDGETS_PADRAO);
});

test('widget sem dados não quebra (devolve vazio)', () => {
  for (const id of ['leitos', 'seguranca', 'risco', 'obras', 'educacao', 'frota', 'coleta', 'medicamentos', 'social']) {
    assert.equal(GC.conteudoWidget[id]({}, {}), '', id);
  }
});
