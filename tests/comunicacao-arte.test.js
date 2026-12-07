const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Arte das publicações (js/comunicacao-arte.js): modelo visual, fonte e imagem de fundo do card (js/ia/cards.js),
// o padrão na configuração da comunicação e a escolha por publicação (post.card.arte).
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'data-equipes.js', 'operacao.js', 'caixa-entrada.js', 'pactos.js', 'reuniao.js',
  'indicadores.js', 'relatorios.js', 'cruzamento.js', 'contrato.js', 'grafismo.js', 'ia-roteiro.js'];
const js = (v) => JSON.parse(JSON.stringify(v));
const PNG = `data:image/png;base64,${'A'.repeat(200)}`;

function preparar() {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS);
  GC.storeAtual = GC.criarStore(GC.data);
  return GC;
}
const COORD = { id: 'u-com-coord', nome: 'Coordenadora' };
const base = { titulo: 'Teste', redes: ['instagram'], texto: 'Texto da publicação.' };

test('normalizarArte: só ids que existem; o resto vem do padrão', () => {
  const GC = preparar();
  assert.deepEqual(js(GC.normalizarArte({}, GC.ARTE_PADRAO)), { estilo: 'escuro', fonte: 'marca', fundo: 'curvas-canto' });
  const a = GC.normalizarArte({ estilo: 'claro', fonte: 'nada', fundo: 'img:f3', titulo: '  Olá   mundo ' }, GC.ARTE_PADRAO);
  assert.deepEqual(js(a), { estilo: 'claro', fonte: 'marca', fundo: 'img:f3', titulo: 'Olá mundo' });
  assert.equal(GC.normalizarArte({ fundo: 'javascript:x' }, GC.ARTE_PADRAO).fundo, 'curvas-canto');
});

test('configurar: o padrão da arte vale para cards sem arte própria; null volta ao de fábrica', () => {
  const GC = preparar();
  assert.equal(GC.artePadrao().estilo, 'escuro');
  assert.ok(GC.comunicacao.configurar({ arte: { estilo: 'destaque', fonte: 'serifada', fundo: 'grade' } }, COORD).ok);
  assert.deepEqual(js(GC.artePadrao()), { estilo: 'destaque', fonte: 'serifada', fundo: 'grade' });
  const g = GC.cardMaia({ modelo: 'livre', alvo: '', arte: { titulo: 'Mutirão no sábado' } });
  assert.equal(g.arte.estilo, 'destaque');
  assert.match(g.svg, /Georgia/);
  assert.match(g.svg, /vd-grade/);
  GC.comunicacao.configurar({ arte: null }, COORD);
  assert.equal(GC.artePadrao().fonte, 'marca');
});

test('cardMaia: fonte e modelo visual mudam o SVG; o gráfico continua claro', () => {
  const GC = preparar();
  const escuro = GC.cardMaia({ modelo: 'livre', alvo: '', arte: { titulo: 'Olá', estilo: 'escuro' } });
  const claro = GC.cardMaia({ modelo: 'livre', alvo: '', arte: { titulo: 'Olá', estilo: 'claro', fonte: 'estreita' } });
  assert.match(escuro.svg, /vd-fundo/);
  assert.doesNotMatch(claro.svg, /vd-fundo/);
  assert.match(claro.svg, /Arial Narrow/);
  assert.doesNotMatch(claro.svg, /Inter,/);
  // Depois de um card com outra fonte, o próximo volta ao padrão.
  assert.match(GC.cardMaia({ modelo: 'livre', alvo: '', arte: { titulo: 'Olá' } }).svg, /Inter,/);
  const graf = GC.cardMaia({ modelo: 'evolucao', alvo: 'saude', arte: { estilo: 'escuro', fundo: 'curvas' } });
  assert.doesNotMatch(graf.svg, /vd-fundo/, 'o gráfico não ganha fundo escuro');
  // O "Título e chamada" não entra nos cards que a Maia oferece.
  assert.ok(!GC.MODELOS_CARD.includes('livre'));
  assert.equal(GC.altDoCard(GC.cardMaia({ modelo: 'livre', alvo: '', arte: { titulo: 'Vacina', chamada: 'No sábado' } })), 'Vacina. No sábado.');
});

test('imagens de fundo: enviar, usar no card, limite e remover (o card volta às curvas)', () => {
  const GC = preparar();
  const F = GC.fundosArte;
  assert.equal(F.adicionar({ src: 'https://x/y.png' }).motivo, 'imagem');
  const r = F.adicionar({ nome: 'Praça', src: PNG }, COORD);
  assert.ok(r.ok);
  const id = `img:${r.fundo.id}`;
  const g = GC.cardMaia({ modelo: 'livre', alvo: '', arte: { titulo: 'Olá', fundo: id } });
  assert.ok(g.svg.includes(PNG), 'a imagem vai dentro do SVG');
  for (let i = 1; i < GC.LIMITES_ARTE.fundos; i++) assert.ok(F.adicionar({ src: PNG }).ok);
  assert.equal(F.adicionar({ src: PNG }).motivo, 'cheio');
  assert.ok(F.remover(id).ok);
  assert.ok(!GC.cardMaia({ modelo: 'livre', alvo: '', arte: { titulo: 'Olá', fundo: id } }).svg.includes(PNG));
});

test('publicação: guarda a arte normalizada; "Título e chamada" sem título falha', () => {
  const GC = preparar();
  const R = GC.comunicacao;
  const sem = R.criar(Object.assign({}, base, { card: { modelo: 'livre', alvo: '', arte: { estilo: 'claro' } } }), COORD);
  assert.equal(sem.motivo, 'arte_titulo');
  assert.ok(GC.ERROS_COMUNICACAO.arte_titulo);
  const ok = R.criar(Object.assign({}, base, { card: { modelo: 'livre', alvo: '', alt: 'Vacina', arte: { estilo: 'claro', fonte: 'leve', fundo: 'liso', titulo: 'Vacina', x: 1 } } }), COORD);
  assert.ok(ok.ok);
  assert.deepEqual(js(R.buscar(ok.post.id).card.arte), { estilo: 'claro', fonte: 'leve', fundo: 'liso', titulo: 'Vacina' });
  // Mudar só a arte de uma aprovada também conta como mudança de conteúdo.
  const ed = R.editar(ok.post.id, { card: { modelo: 'livre', alvo: '', alt: 'Vacina', arte: { estilo: 'escuro', titulo: 'Vacina' } } }, COORD);
  assert.ok(ed.ok);
  assert.equal(R.buscar(ok.post.id).card.arte.estilo, 'escuro');
});

test('auditoria: a ação das imagens de fundo existe', () => {
  const GC = preparar();
  assert.ok(GC.ACOES_AUDITORIA.comunicacao_fundo);
  assert.equal(GC.ACOES_AUDITORIA.comunicacao_fundo.grupo, 'comunicacao');
});
