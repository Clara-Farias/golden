const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Usuários e permissões: cadastro, quem gerencia quem, primeiro acesso e acesso negado.
const GC = carregar('data.js', 'contrato.js', 'data-usuarios.js', 'usuarios.js', 'sessao.js', 'perfil.js', 'rotas.js', 'indicadores.js');
const base = () => GC.data.usuariosBase.map((u) => ({ ...u }));
const novoCadastro = () => {
  const c = GC.criarCadastro({ base: base() });
  const sessao = GC.criarSessao({ usuarios: () => c.lista(), cadastro: () => c });
  return { c, sessao, u: (id) => c.buscar(id) };
};
const NOVO = { nome: 'Ana Souza', email: 'ana.souza@prefeitura.demo', cargo: 'Coordenadora de Atenção Básica', perfil: 'setor', area: 'saude' };

test('cadastrar: confere os campos, e-mail único e devolve senha provisória', () => {
  const { c, u } = novoCadastro();
  const prefeita = u('u-prefeita');
  const ruim = c.criar({ nome: 'Ana', email: 'x', cargo: '', perfil: 'setor', area: 'nada' }, prefeita);
  assert.equal(ruim.ok, false);
  assert.deepEqual(Object.keys(ruim.erros).sort(), ['area', 'cargo', 'email', 'nome']);
  assert.equal(c.criar({ ...NOVO, email: prefeita.email }, prefeita).erros.email, 'Já existe um usuário com este e-mail.');
  const r = c.criar(NOVO, prefeita);
  assert.equal(r.ok, true);
  assert.match(r.senhaProvisoria, /^[a-z2-9]{4}-[a-z2-9]{4}$/);
  assert.ok(r.usuario.provisoria);
  assert.equal(r.usuario.criadoPor, 'u-prefeita');
  assert.ok(c.lista().some((x) => x.email === NOVO.email));
});

test('gestor do setor: só a própria pasta, sempre com perfil setor, sem mudar perfil de ninguém', () => {
  const { c, u } = novoCadastro();
  const saude = u('u-saude');
  const r = c.criar({ ...NOVO, perfil: 'prefeito', area: 'educacao' }, saude);
  assert.equal(r.ok, true);
  assert.equal(r.usuario.perfil, 'setor');
  assert.equal(r.usuario.area, 'saude', 'cadastra sempre na própria pasta');
  assert.equal(c.editar('u-educacao', { cargo: 'X' }, saude).motivo, 'permissao');
  assert.equal(c.editar('u-prefeita', { cargo: 'X' }, saude).motivo, 'permissao');
  assert.equal(c.editar(r.usuario.id, { perfil: 'prefeito' }, saude).motivo, 'permissao');
  assert.equal(c.editar(r.usuario.id, { cargo: 'Coordenadora' }, saude).ok, true);
  assert.deepEqual(c.visiveis(saude).map((x) => x.area), c.visiveis(saude).map(() => 'saude'));
  assert.equal(c.visiveis(u('u-prefeita')).length, c.lista().length);
});

test('ninguém se desativa, nem tira o último gestor geral', () => {
  const { c, u } = novoCadastro();
  const prefeita = u('u-prefeita');
  assert.equal(c.desativar('u-prefeita', prefeita).motivo, 'permissao');
  assert.equal(c.editar('u-prefeita', { perfil: 'setor', area: 'saude' }, prefeita).motivo, 'permissao', 'nem muda o próprio perfil');
  assert.equal(c.desativar('u-gabinete', prefeita).ok, true);
  const chefe = u('u-gabinete');
  assert.equal(chefe.ativo, false);
  assert.equal(c.reativar('u-gabinete', prefeita).ok, true);
  // Só sobra a prefeita como gestora geral ativa: rebaixar o chefe deixa ela sozinha, e ela não pode sair.
  assert.equal(c.editar('u-gabinete', { perfil: 'setor', area: 'saude' }, prefeita).ok, true);
  const outro = c.criar({ ...NOVO, perfil: 'prefeito' }, prefeita).usuario;
  assert.equal(c.desativar(outro.id, prefeita).ok, true);
  assert.equal(c.editar(outro.id, { cargo: 'Vice' }, prefeita).ok, true, 'editar um desativado ainda vale');
});

test('desativado não entra, não recupera senha e perde a sessão aberta', () => {
  const { c, sessao, u } = novoCadastro();
  const chefe = u('u-gabinete');
  assert.equal(sessao.entrar(chefe.email, GC.SENHA_DEMO).ok, true);
  c.desativar(chefe.id, u('u-prefeita'));
  assert.equal(sessao.atual(), null);
  const r = sessao.entrar(chefe.email, GC.SENHA_DEMO);
  assert.equal(r.motivo, 'credenciais', 'mesma resposta de senha errada');
  assert.equal(r.inativo, true);
  assert.equal(sessao.pedirCodigo(chefe.email).codigo, null);
});

test('primeiro acesso: a provisória confere, a sessão só abre depois de criar a senha própria', () => {
  const { c, sessao, u } = novoCadastro();
  const { usuario, senhaProvisoria } = c.criar(NOVO, u('u-prefeita'));
  const r = sessao.entrar(NOVO.email, senhaProvisoria);
  assert.equal(r.ok, true);
  assert.equal(r.primeiroAcesso, true);
  assert.equal(sessao.atual(), null, 'ainda sem sessão');
  assert.equal(sessao.definirPrimeiraSenha('curta').motivo, 'senha');
  const fim = sessao.definirPrimeiraSenha('Prontuario42');
  assert.equal(fim.ok, true);
  assert.equal(sessao.atual().id, usuario.id);
  assert.equal(u(usuario.id).provisoria, null);
  sessao.sair();
  assert.equal(sessao.entrar(NOVO.email, senhaProvisoria).ok, false, 'a provisória deixou de valer');
  assert.equal(sessao.entrar(NOVO.email, 'Prontuario42').ok, true);
  // Novo acesso gerado pelo gestor: volta a pedir a criação da senha.
  const n = c.reenviarAcesso(usuario.id, u('u-prefeita'));
  assert.equal(sessao.entrar(NOVO.email, n.senhaProvisoria).primeiroAcesso, true);
  assert.equal(sessao.entrarComo(usuario.id).primeiroAcesso, true, '"Entrar como" também passa pelo primeiro acesso');
});

test('acesso negado só para o que não tem equivalente', () => {
  const SAUDE = { id: 'setor', area: 'saude' };
  const neg = (h) => GC.motivoNegado(GC.lerRota(h), SAUDE);
  assert.ok(neg('#/dados'));
  assert.ok(neg('#/secretaria/educacao'));
  assert.ok(neg('#/relatorios/secretaria/seguranca/30'));
  assert.ok(neg('#/indicadores/educacao'));
  assert.equal(neg('#/secretaria/saude'), null);
  assert.equal(neg('#/secretarias'), null, 'Secretarias tem equivalente (a própria)');
  assert.equal(neg('#/relatorios/executivo/-/30'), null, 'relatório executivo vira o da pasta');
  assert.equal(neg('#/usuarios'), null);
  assert.equal(GC.motivoNegado(GC.lerRota('#/dados'), { id: 'prefeito' }), null);
  assert.equal(neg('#/dados').quem, 'o gestor geral');
});

test('matriz de permissões: três perfis em toda linha', () => {
  assert.ok(GC.MATRIZ_PERMISSOES.length >= 10);
  GC.MATRIZ_PERMISSOES.forEach((l) => assert.equal(l.length, 4, l[0]));
  assert.ok(GC.MATRIZ_PERMISSOES.some((l) => l[0] === 'Usuários'));
});
