const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { carregar } = require('./helpers/carregar');

// Retorno de design de 23/11: na tela, a gravidade da ocorrência se chama urgência (Alta, Média, Baixa).
// O código continua com critica | alta | media e o rótulo sai só de GC.NOME_URGENCIA (js/prazos.js).
const GC = carregar('data.js');

test('urgência: crítica vira Alta, alta vira Média, média vira Baixa', () => {
  assert.equal(GC.nomeUrgencia('critica'), 'Alta');
  assert.equal(GC.nomeUrgencia('alta'), 'Média');
  assert.equal(GC.nomeUrgencia('media'), 'Baixa');
});

test('nenhum arquivo do painel guarda um rótulo de gravidade próprio', () => {
  const dir = path.join(__dirname, '..', 'js');
  const arquivos = [];
  const andar = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) andar(p); else if (e.name.endsWith('.js')) arquivos.push(p);
  });
  andar(dir);
  // Só a escala da ocorrência (critica, alta, media); a situação das camadas (critica, atencao, ok) é outra.
  const antigo = /critica:\s*\[?'Crítica'[^}\n]*\balta:/;
  const comMapa = arquivos.filter((p) => antigo.test(fs.readFileSync(p, 'utf8'))).map((p) => path.relative(dir, p));
  assert.deepEqual(comMapa, [], 'use GC.NOME_URGENCIA / GC.nomeUrgencia');
});
