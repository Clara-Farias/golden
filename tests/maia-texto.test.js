// Texto da resposta da Maia em blocos (js/chat.js, GC.blocosRespostaMaia): só apresentação.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function carregarChat() {
  const window = {};
  const ctx = vm.createContext({ window, console });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'chat.js'), 'utf8'), ctx);
  return window.GC.blocosRespostaMaia;
}
const blocos = carregarChat();

test('"Rótulo: a; b; c." vira lista, o resto fica em parágrafos', () => {
  const r = blocos('Resumo da semana. ⚠️ Piorou: Coleta 82%; Leitos 91%; B.O.s 120. ✅ Melhorou: Obras; Satisfação 71%. Fim.');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), [
    { texto: 'Resumo da semana.' },
    { rotulo: '⚠️ Piorou', itens: ['Coleta 82%', 'Leitos 91%', 'B.O.s 120'] },
    { rotulo: '✅ Melhorou', itens: ['Obras', 'Satisfação 71%'] },
    { texto: 'Fim.' },
  ]);
});

test('texto curto fica num bloco só; dois-pontos com um item não vira lista', () => {
  const t = 'O ponto crítico é UPA Norte: 100% na UTI. Às 9h40 chegou mais um paciente.';
  assert.deepStrictEqual(JSON.parse(JSON.stringify(blocos(t))), [{ texto: t }]);
});

test('texto longo separa a primeira frase e agrupa o resto de duas em duas', () => {
  const frases = ['Comece pela Rua A.', 'É crítica e está aberta há 5 h.', 'Afeta 300 pessoas.', 'Está com a Infraestrutura.', 'A equipe chega em 40 min e o prazo vence às 18h, então ainda dá para resolver hoje.'];
  const r = blocos(frases.join(' ') + ' Os moradores já reclamaram no portal e a Ouvidoria registrou 9 relatos parecidos.');
  assert.strictEqual(r[0].texto, frases[0]);
  assert.ok(r.length >= 3);
  assert.ok(r.slice(1).every((b) => b.texto.split(/(?<=\.)\s/).length <= 2));
});

test('abreviação não quebra a frase', () => {
  const t = 'Posso priorizar 8 ocorrências: Hospital Municipal, Colisão na Av. São José e Alagamento na R. Central. Confirma?';
  assert.strictEqual(blocos(t).length, 1);
});

test('quebra de linha vira parágrafo; texto vazio não gera bloco', () => {
  assert.strictEqual(blocos('Linha um.\nLinha dois.').length, 2);
  assert.strictEqual(blocos('').length, 0);
});
