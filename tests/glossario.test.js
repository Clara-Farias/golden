const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// "Explicar os termos" (js/glossario.js): todo termo marcado nas telas tem explicação, e GC.termo escapa o texto.
const GC = carregar('glossario.js');

test('todo GC.termo / T(…) usado em js/ tem explicação no glossário', () => {
  const pasta = path.join(__dirname, '..', 'js');
  const arquivos = [];
  const andar = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? andar(path.join(d, e.name)) : e.name.endsWith('.js') && arquivos.push(path.join(d, e.name))));
  andar(pasta);
  const usados = new Set();
  arquivos.forEach((f) => {
    const s = fs.readFileSync(f, 'utf8');
    if (!s.includes('GC.termo')) return; // T(...) de outro arquivo é outra coisa
    for (const m of s.matchAll(/(?:GC\.termo|\bT)\('([a-z_]+)'/g)) usados.add(m[1]);
  });
  assert.ok(usados.size >= 5, 'as telas de orçamento e contratos marcam termos');
  usados.forEach((id) => assert.ok(GC.GLOSSARIO[id], `termo sem explicação: ${id}`));
  Object.values(GC.GLOSSARIO).forEach((g) => { assert.ok(g.nome); assert.ok(g.texto.length <= 160, g.nome); });
});

test('GC.termo marca a palavra e escapa; termo desconhecido vira texto comum', () => {
  GC.escaparHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  assert.match(GC.termo('sla', 'SLA'), /class="termo" data-termo="sla"/);
  assert.equal(GC.termo('nada', '<b>x</b>'), '&lt;b&gt;x&lt;/b&gt;');
});
