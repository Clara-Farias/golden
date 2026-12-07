const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Login opcional da demonstração: usuários, sessão, bloqueio, recuperação e troca de senha.
const GC = carregar('data.js', 'contrato.js', 'data-usuarios.js', 'sessao.js', 'perfil.js', 'rotas.js');
const MIN = 60000;

function novaSessao() {
  const relogio = { t: Date.UTC(2026, 10, 12, 12) };
  const s = GC.criarSessao({ agora: () => relogio.t });
  return { s, relogio };
}
const prefeita = () => GC.data.usuarios.find((u) => u.id === 'u-prefeita');

test('usuários: gabinete + um por secretaria, e-mails únicos sem acento', () => {
  const us = GC.data.usuarios;
  assert.equal(us.filter((u) => u.perfil === 'prefeito' && !u.papel).length, 2);
  // A assessoria de comunicação: painel da cidade com o perfil do sistema 'comunicacao'.
  assert.deepEqual([...us.filter((u) => u.papel === 'comunicacao').map((u) => u.id)], ['u-com-coord', 'u-com-analista']);
  assert.equal(GC.usuarioDoPerfil({ id: 'prefeito', papel: 'comunicacao' }).id, 'u-com-coord');
  GC.data.areas.forEach((a) => assert.ok(us.some((u) => u.perfil === 'setor' && u.area === a.id), a.id));
  assert.equal(new Set(us.map((u) => u.email)).size, us.length);
  us.forEach((u) => assert.match(u.email, /^[a-z.]+@prefeitura\.demo$/));
  assert.equal(GC.usuarioDoPerfil({ id: 'setor', area: 'saude' }).area, 'saude');
  assert.equal(GC.usuarioDoPerfil({ id: 'prefeito' }).id, 'u-prefeita');
  assert.equal(GC.usuarioDoPerfil({ id: 'cidadao' }), null);
});

test('entrar: senha de demonstração, e-mail sem diferença de maiúsculas; erro não diz se o e-mail existe', () => {
  const { s } = novaSessao();
  assert.equal(s.atual(), null);
  const ok = s.entrar(`  ${prefeita().email.toUpperCase()} `, GC.SENHA_DEMO);
  assert.equal(ok.ok, true);
  assert.equal(s.atual().id, 'u-prefeita');
  s.sair();
  assert.equal(s.atual(), null);
  const a = s.entrar(prefeita().email, 'errada1');
  const b = s.entrar('ninguem@prefeitura.demo', 'errada1');
  assert.equal(a.motivo, 'credenciais');
  assert.equal(b.motivo, 'credenciais');
  assert.equal(a.tentativasRestantes, b.tentativasRestantes);
});

test('sessão vence em 8 h; "manter conectado" dura 30 dias', () => {
  const { s, relogio } = novaSessao();
  s.entrar(prefeita().email, GC.SENHA_DEMO);
  relogio.t += 8 * 60 * MIN + 1;
  assert.equal(s.situacao(), 'vencida');
  assert.equal(s.atual(), null);
  s.entrar(prefeita().email, GC.SENHA_DEMO, { manter: true });
  relogio.t += 29 * 24 * 60 * MIN;
  assert.equal(s.situacao(), 'ativa');
});

test('5 erros bloqueiam por 5 min, até com a senha certa', () => {
  const { s, relogio } = novaSessao();
  const email = prefeita().email;
  for (let i = 0; i < 4; i += 1) assert.equal(s.entrar(email, 'x').motivo, 'credenciais');
  const quinto = s.entrar(email, 'x');
  assert.equal(quinto.motivo, 'bloqueado');
  assert.equal(quinto.acabouDeBloquear, true);
  assert.equal(s.entrar(email, GC.SENHA_DEMO).motivo, 'bloqueado');
  relogio.t += 5 * MIN + 1;
  assert.equal(s.entrar(email, GC.SENHA_DEMO).ok, true);
});

test('recuperação: código de 6 dígitos, 3 tentativas, validade de 10 min, nova senha passa a valer', () => {
  const { s, relogio } = novaSessao();
  const u = prefeita();
  assert.deepEqual({ ...s.pedirCodigo('ninguem@prefeitura.demo') }, { enviado: true, codigo: null });
  const p = s.pedirCodigo(u.email);
  assert.match(p.codigo, /^\d{6}$/);
  assert.equal(s.redefinirSenha(u.email, p.codigo, 'NovaSenha9').motivo, 'codigo', 'sem conferir antes, não redefine');
  assert.equal(s.conferirCodigo(u.email, '000000').restantes, 2);
  assert.equal(s.conferirCodigo(u.email, p.codigo).ok, true);
  assert.equal(s.redefinirSenha(u.email, p.codigo, 'curta1').motivo, 'senha');
  assert.equal(s.redefinirSenha(u.email, p.codigo, 'NovaSenha9').ok, true);
  assert.equal(s.entrar(u.email, GC.SENHA_DEMO).ok, false, 'a senha antiga deixa de valer');
  assert.equal(s.entrar(u.email, 'NovaSenha9').ok, true);

  const q = s.pedirCodigo(u.email);
  ['1', '2', '3'].forEach(() => s.conferirCodigo(u.email, '000000'));
  assert.equal(s.conferirCodigo(u.email, q.codigo).ok, false, '3 erros invalidam o código');
  const r = s.pedirCodigo(u.email);
  relogio.t += 10 * MIN + 1;
  assert.equal(s.conferirCodigo(u.email, r.codigo).motivo, 'expirou');
});

test('regras de senha e troca de senha', () => {
  const u = prefeita();
  assert.equal(GC.senhaValida('abc12345', u), true);
  assert.equal(GC.senhaValida('abcdefgh', u), false);
  assert.equal(GC.senhaValida('helena2026', u), false, 'não pode ter o nome');
  const { s } = novaSessao();
  assert.equal(s.trocarSenha(u.id, 'errada', 'abc12345').motivo, 'atual');
  assert.equal(s.trocarSenha(u.id, GC.SENHA_DEMO, GC.SENHA_DEMO).motivo, 'igual');
  assert.equal(s.trocarSenha(u.id, GC.SENHA_DEMO, 'abc12345').ok, true);
  assert.equal(s.senhaTrocada(u.id), true);
  assert.equal(s.entrar(u.email, 'abc12345').ok, true);
});

test('urls: entrar leva a cidade e a rota de volta; depois de entrar, o perfil e a pasta do usuário', () => {
  const e = new URL(GC.urlEntrar({ motivo: 'vencida', volta: '#/alertas' }, 'http://x/index.html?cidade=grande&perfil=setor&area=saude#/painel'));
  assert.equal(e.pathname, '/entrar.html');
  assert.equal(e.searchParams.get('cidade'), 'grande');
  assert.equal(e.searchParams.get('login'), '1');
  assert.equal(e.searchParams.get('perfil'), null);
  assert.equal(e.searchParams.get('volta'), '#/alertas');
  const saude = GC.data.usuarios.find((u) => u.area === 'saude');
  const d = new URL(GC.urlDepoisDeEntrar(saude, e.toString()));
  assert.equal(d.pathname, '/index.html');
  assert.equal(d.searchParams.get('perfil'), 'setor');
  assert.equal(d.searchParams.get('area'), 'saude');
  assert.equal(d.searchParams.get('cidade'), 'grande');
  assert.equal(d.searchParams.get('volta'), null);
  assert.equal(d.hash, '#/alertas');
  const ruim = new URL(GC.urlDepoisDeEntrar(saude, 'http://x/entrar.html?volta=javascript:alert(1)'));
  assert.equal(ruim.hash, '', 'rota de volta só se for #/...');
});

test('conta, auditoria e usuários: o setor abre as três; nenhuma fica no menu lateral', () => {
  const SAUDE = { id: 'setor', area: 'saude' };
  assert.equal(GC.hashDe(GC.rotaDoPerfil(GC.lerRota('#/conta'), SAUDE)), '#/conta');
  assert.equal(GC.hashDe(GC.rotaDoPerfil(GC.lerRota('#/auditoria'), SAUDE)), '#/auditoria');
  assert.equal(GC.hashDe(GC.rotaDoPerfil(GC.lerRota('#/auditoria'), { id: 'cidadao' })), '#/cidadao');
  assert.equal(GC.hashDe(GC.rotaDoPerfil(GC.lerRota('#/usuarios/perfis'), SAUDE)), '#/usuarios/perfis');
  assert.ok(!GC.menuDoPerfil([], SAUDE).some((i) => i.rota.tela === 'auditoria'));
});

test('gov.br: CPF fictício válido, único por usuário e mascarado como o gov.br mostra', () => {
  const valido = (cpf) => {
    const d = cpf.replace(/\D/g, '').split('').map(Number);
    const dig = (n) => { const s = d.slice(0, n).reduce((t, x, i) => t + x * (n + 1 - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return d.length === 11 && dig(9) === d[9] && dig(10) === d[10];
  };
  const cpfs = GC.data.usuarios.map((u) => GC.contaGovbr(u).cpf).concat(GC.CONTA_GOVBR_SEM_CADASTRO.cpf);
  cpfs.forEach((c) => assert.ok(valido(c), c));
  assert.equal(new Set(cpfs).size, cpfs.length);
  assert.equal(GC.cpfDemo('x'), GC.cpfDemo('x'));
  assert.match(GC.mascararCpf('123.456.789-09'), /^\*\*\*\.456\.789-\*\*$/);
});

test('gov.br: entra quem tem cadastro e conta prata ou ouro; recusa sem cadastro, desativado e bronze', () => {
  const { s } = novaSessao();
  const p = prefeita();
  const ok = s.entrarGovbr(GC.contaGovbr(p), { manter: true });
  assert.equal(ok.ok, true);
  assert.equal(s.atual().id, p.id);
  assert.equal(s.dados().manter, true);

  const { s: s2 } = novaSessao();
  const sem = s2.entrarGovbr(GC.CONTA_GOVBR_SEM_CADASTRO);
  assert.equal(sem.ok, false);
  assert.equal(sem.motivo, 'sem_cadastro');
  assert.equal(s2.entrarGovbr({ cpf: '', nivel: 'ouro' }).motivo, 'sem_cadastro');
  const bronze = s2.entrarGovbr({ cpf: GC.contaGovbr(p).cpf, nivel: 'bronze' });
  assert.equal(bronze.motivo, 'nivel');
  assert.equal(s2.atual(), null);
  assert.ok(GC.nivelGovbrBasta('prata') && GC.nivelGovbrBasta('ouro') && !GC.nivelGovbrBasta('bronze'));

  const inativo = { ...p, id: 'u-inativo', ativo: false };
  const s3 = GC.criarSessao({ usuarios: () => [inativo] });
  assert.equal(s3.entrarGovbr(GC.contaGovbr(inativo)).motivo, 'inativo');
  assert.equal(s3.atual(), null);
});

test('gov.br: não conta tentativa errada nem pede troca da senha provisória', () => {
  const nova = { ...prefeita(), id: 'u-nova', email: 'nova@prefeitura.demo', provisoria: GC.resumoSenha('Temp1234') };
  const s = GC.criarSessao({ usuarios: () => [nova] });
  for (let i = 0; i < 6; i++) s.entrarGovbr({ cpf: GC.contaGovbr(nova).cpf, nivel: 'bronze' });
  assert.equal(s.bloqueio(nova.email), null);
  const r = s.entrarGovbr(GC.contaGovbr(nova));
  assert.equal(r.ok, true);
  assert.equal(r.primeiroAcesso, undefined);
  assert.equal(s.atual().id, 'u-nova');
});

test('último usuário: lembrado ao entrar, continua depois de sair, some com "usar outra conta" e se for desativado', () => {
  const p = prefeita();
  const { s } = novaSessao();
  assert.equal(s.ultimo(), null);
  s.entrar(p.email, GC.SENHA_DEMO);
  s.sair();
  assert.equal(s.ultimo().id, p.id);
  s.esquecerUltimo();
  assert.equal(s.ultimo(), null);
  s.entrarGovbr(GC.contaGovbr(p));
  assert.equal(s.ultimo().id, p.id);
  const lista = [{ ...p }];
  const s2 = GC.criarSessao({ usuarios: () => lista });
  s2.entrar(p.email, GC.SENHA_DEMO);
  lista[0].ativo = false;
  assert.equal(s2.ultimo(), null);
});
