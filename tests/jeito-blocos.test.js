const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Jeito de usar → "Blocos do Início": com a grade (modo Cartões e mapa), a lista é a dos blocos do Início da
// visualização em uso (js/widgets-inicio.js) e aplicar muda os ativos da visualização, pelo mesmo caminho do
// Personalizar (js/app/telas.js). GC.arrumarBlocosInicio (js/tela-jeito.js) faz a conta.

const BLOCOS = ['inicio_destaque', 'inicio_pulso', 'inicio_numeros', 'inicio_sinais'];

test('reordena só os blocos do Início: os widgets de domínio ficam no lugar', () => {
  const GC = carregar('tela-jeito.js');
  const ativos = ['inicio_destaque', 'inicio_pulso', 'leitos', 'inicio_numeros', 'coleta'];
  const r = GC.arrumarBlocosInicio(ativos, ['inicio_numeros', 'inicio_destaque', 'inicio_pulso'], BLOCOS);
  assert.deepEqual([...r], ['inicio_numeros', 'inicio_destaque', 'leitos', 'inicio_pulso', 'coleta']);
});

test('desligar tira o bloco dos ativos; ligar põe logo depois do último bloco', () => {
  const GC = carregar('tela-jeito.js');
  const ativos = ['inicio_destaque', 'inicio_pulso', 'leitos', 'coleta'];
  assert.deepEqual([...GC.arrumarBlocosInicio(ativos, ['inicio_pulso'], BLOCOS)], ['inicio_pulso', 'leitos', 'coleta']);
  assert.deepEqual([...GC.arrumarBlocosInicio(ativos, ['inicio_destaque', 'inicio_pulso', 'inicio_sinais'], BLOCOS)], ['inicio_destaque', 'inicio_pulso', 'inicio_sinais', 'leitos', 'coleta']);
  // Sem nenhum bloco antes: os ligados entram no começo.
  assert.deepEqual([...GC.arrumarBlocosInicio(['leitos'], ['inicio_sinais'], BLOCOS)], ['inicio_sinais', 'leitos']);
});

test('nada muda quando a ordem é a mesma; ids fora dos blocos e repetidos são ignorados', () => {
  const GC = carregar('tela-jeito.js');
  const ativos = ['inicio_destaque', 'leitos', 'inicio_pulso'];
  assert.deepEqual([...GC.arrumarBlocosInicio(ativos, ['inicio_destaque', 'inicio_pulso'], BLOCOS)], ativos);
  assert.deepEqual([...GC.arrumarBlocosInicio(ativos, ['leitos', 'inicio_pulso', 'inicio_pulso', 'inicio_destaque'], BLOCOS)], ['inicio_pulso', 'leitos', 'inicio_destaque']);
});

test('a tela usa os blocos da visualização, não um armazenamento novo', () => {
  const raiz = path.join(__dirname, '..');
  const telas = fs.readFileSync(path.join(raiz, 'js/app/telas.js'), 'utf8');
  const jeito = fs.readFileSync(path.join(raiz, 'js/tela-jeito.js'), 'utf8');
  // Os ativos saem do estado da visualização e voltam por ela (gancho do app ou aplicarEstado).
  assert.match(telas, /inicio: \(\) => blocosDoInicioNaVista\(\)/);
  assert.match(telas, /GC\.arrumarBlocosInicio\(/);
  assert.doesNotMatch(jeito, /localStorage/);
  // No modo Lista e no perfil sem mapa, continuam os módulos.
  assert.match(jeito, /gradeNoInicio = \(\) => rascunho\.modo === 'cartoes' && !\(GC\.perfilSemMapa/);
});
