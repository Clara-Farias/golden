const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Perfis de acesso criados pelo gestor (js/perfis-acesso.js), o perfil no cadastro (js/usuarios.js) e a resolução do
// papel (GC.papelDe em js/permissoes.js). Fase 3 de "perfis e permissões".
const novoGC = () => {
  const GC = carregar('data.js', 'contrato.js', 'data-usuarios.js', 'usuarios.js', 'sessao.js', 'perfil.js', 'rotas.js');
  GC.usuarioAtual = () => null;
  // Cadastro próprio (o do navegador grava no localStorage, que os testes não têm).
  GC.cad = GC.criarCadastro({ base: GC.data.usuarios.slice() });
  return GC;
};
const json = (x) => JSON.parse(JSON.stringify(x));

// Coordenador: perfil de pasta que responde cobrança e opera só o que foi delegado a ele, sem metas.
const COORDENADOR = {
  nome: 'Coordenador de unidade', descricao: 'Coordena uma unidade da pasta', visao: 'pasta', base: 'secretario',
  permissoes: { 'cobranca.responder': 'delegadas', 'operacao.despachar': 'delegadas', 'operacao.resolver': 'pasta', 'regra.ver': 'pasta', 'aparencia.pessoal': 'cidade' },
};

test('só quem tem perfis.gerir cria, edita e exclui', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  const secretaria = GC.buscarUsuario('u-saude');
  assert.equal(GC.alcance('perfis.gerir', { perfil: { id: 'prefeito' } }), 'cidade');
  assert.equal(GC.perfisAcesso.criar(COORDENADOR, secretaria).motivo, 'permissao');
  assert.equal(GC.perfisAcesso.criar(COORDENADOR, Object.assign({}, prefeita, { ativo: false })).motivo, 'permissao');
  const r = GC.perfisAcesso.criar(COORDENADOR, prefeita);
  assert.equal(r.ok, true);
  assert.equal(r.perfil.sistema, false);
  assert.equal(r.perfil.base, 'secretario');
  assert.equal(GC.perfisAcesso.temCriados(), true);
  assert.equal(GC.perfisAcesso.editar(r.perfil.id, { nome: 'Outro nome' }, secretaria).motivo, 'permissao');
  assert.equal(GC.perfisAcesso.excluir(r.perfil.id, secretaria).motivo, 'permissao');
  assert.equal(GC.perfisAcesso.excluir(r.perfil.id, prefeita).ok, true);
  assert.equal(GC.perfisAcesso.temCriados(), false);
});

test('cada visão só guarda as permissões e alcances que cabem nela', () => {
  const GC = novoGC();
  // Pasta: não ganha o lado de quem cobra; cidade: não ganha o de quem responde nem alcance de pasta.
  assert.deepEqual(json(GC.alcancesPermitidos('pasta', 'cobranca.recobrar')), []);
  assert.deepEqual(json(GC.alcancesPermitidos('pasta', 'cobranca.responder')), ['pasta', 'delegadas']);
  assert.deepEqual(json(GC.alcancesPermitidos('pasta', 'regra.ver')), ['pasta']);
  assert.deepEqual(json(GC.alcancesPermitidos('pasta', 'aparencia.pessoal')), ['cidade']);
  assert.deepEqual(json(GC.alcancesPermitidos('cidade', 'operacao.despachar')), []);
  assert.deepEqual(json(GC.alcancesPermitidos('cidade', 'dados.ver')), ['cidade']);
  assert.ok(!GC.chavesDaVisao('pasta').includes('perfis.gerir'));
  assert.ok(GC.chavesDaVisao('cidade').includes('perfis.gerir'));
  const n = GC.normalizarPermissoes('pasta', { 'cobranca.recobrar': 'cidade', 'regra.ver': 'delegadas', 'operacao.juntar': 'pasta', xyz: 'pasta' });
  assert.deepEqual(json(n), { 'operacao.juntar': 'pasta' });
  const r = GC.perfisAcesso.criar(Object.assign({}, COORDENADOR, { permissoes: { ...COORDENADOR.permissoes, 'dados.ver': 'cidade' } }), GC.buscarUsuario('u-prefeita'));
  assert.equal(r.perfil.permissoes['dados.ver'], undefined);
});

test('confere nome, visão e permissões', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  const erros = (d) => Object.keys(GC.perfisAcesso.criar(Object.assign({}, COORDENADOR, d), prefeita).erros || {});
  assert.deepEqual(erros({ nome: 'ab' }), ['nome']);
  assert.deepEqual(erros({ nome: 'Gestor geral' }), ['nome'], 'nome de perfil do sistema');
  assert.deepEqual(erros({ visao: 'bairro' }), ['visao']);
  assert.deepEqual(erros({ permissoes: { 'cobranca.recobrar': 'cidade' } }), ['permissoes'], 'nada que caiba na visão');
  assert.deepEqual(erros({ descricao: 'x'.repeat(201) }), ['descricao']);
  GC.perfisAcesso.criar(COORDENADOR, prefeita);
  assert.deepEqual(erros({}), ['nome'], 'nome repetido');
});

test('o papel vale pelo link "Ver como" e pelo usuário; o que não combina é ignorado', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  const coord = GC.perfisAcesso.criar(COORDENADOR, prefeita).perfil;
  const saude = { id: 'setor', area: 'saude' };
  // Pelo perfil aberto (?papel=)
  assert.equal(GC.papelDe(Object.assign({ papel: coord.id }, saude)).id, coord.id);
  assert.equal(GC.papelDe({ id: 'prefeito', papel: coord.id }).id, 'gestor_geral', 'perfil de pasta no painel da cidade');
  assert.equal(GC.papelDe(Object.assign({ papel: 'diretor_unidade' }, saude)).id, 'diretor_unidade');
  assert.equal(GC.papelDe(Object.assign({ papel: 'nao-existe' }, saude)).id, 'secretario');
  // Pelo usuário (cadastro)
  const r = GC.cad.criar({ nome: 'Bia Lopes', email: 'bia.lopes@prefeitura.demo', cargo: 'Coordenadora', papel: coord.id, area: 'saude' }, prefeita);
  assert.equal(r.ok, true, JSON.stringify(r.erros));
  const bia = r.usuario;
  assert.equal(bia.perfil, 'setor');
  assert.equal(bia.papel, coord.id);
  assert.equal(GC.papelDoUsuario(bia).id, coord.id);
  const quem = { perfil: saude, usuario: bia };
  assert.equal(GC.papelDe(saude, bia).id, coord.id);
  assert.equal(GC.visaoDe(saude, bia), 'pasta');
  assert.equal(GC.nivelDe(bia), 'unidade', 'age só no delegado em alguma permissão');
  // As permissões dela são as do perfil criado.
  assert.equal(GC.pode('operacao.resolver', { area: 'saude' }, quem), true);
  assert.equal(GC.pode('operacao.despachar', { area: 'saude' }, quem), false);
  assert.equal(GC.pode('operacao.despachar', { area: 'saude', delegada: true }, quem), true);
  assert.equal(GC.pode('operacao.juntar', { area: 'saude' }, quem), false);
  assert.equal(GC.pode('pacto.propor', { area: 'saude' }, quem), false);
  assert.equal(GC.podeOperar('resolver', { area: 'saude', status: 'aberta' }, saude, bia), true);
  assert.equal(GC.podeOperar('juntar', { area: 'saude', status: 'aberta' }, saude, bia), false);
  // No painel de outra pasta, o perfil dela não vale (não é ela).
  assert.notEqual(GC.papelDe({ id: 'setor', area: 'educacao' }, bia).id, coord.id);
  // Editar o perfil vale na hora.
  GC.perfisAcesso.editar(coord.id, { permissoes: { ...COORDENADOR.permissoes, 'operacao.juntar': 'pasta' } }, prefeita, 1);
  assert.equal(GC.pode('operacao.juntar', { area: 'saude' }, quem), true);
});

test('perfil em uso: a visão não muda e não se exclui', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  const coord = GC.perfisAcesso.criar(COORDENADOR, prefeita).perfil;
  assert.equal(GC.perfisAcesso.editar(coord.id, { visao: 'cidade', permissoes: { 'dados.ver': 'cidade' } }, prefeita, 2).motivo, 'visao-em-uso');
  assert.equal(GC.perfisAcesso.excluir(coord.id, prefeita, 2).motivo, 'em-uso');
  const r = GC.perfisAcesso.editar(coord.id, { visao: 'cidade', permissoes: { 'dados.ver': 'cidade' } }, prefeita, 0);
  assert.equal(r.ok, true);
  assert.deepEqual(json(r.mudou), ['visao', 'permissoes']);
  assert.equal(GC.perfisAcesso.editar(coord.id, {}, prefeita).mudou.length, 0, 'nada mudou');
});

test('comparar dois perfis permissão a permissão', () => {
  const GC = novoGC();
  const dif = GC.perfisAcesso.comparar('secretario', 'diretor_unidade');
  const de = (k) => dif.find((x) => x.chave === k);
  assert.deepEqual(json(de('cobranca.responder')), { chave: 'cobranca.responder', nome: 'Responder cobrança', grupo: 'Cobranças', a: 'pasta', b: 'delegadas' });
  assert.equal(de('operacao.juntar').b, null);
  assert.equal(de('regra.ver'), undefined, 'igual nos dois');
});

test('cadastro: o perfil escolhido define perfil, nível e papel; sempre sobra um gestor geral do sistema', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  const camposDe = (id, area) => json(GC.camposDoPapel(id, area));
  assert.deepEqual(camposDe('gestor_geral', 'saude'), { perfil: 'prefeito', area: null, nivel: null, papel: null });
  assert.deepEqual(camposDe('secretario', 'saude'), { perfil: 'setor', area: 'saude', nivel: 'secretario', papel: null });
  assert.deepEqual(camposDe('diretor_unidade', 'saude'), { perfil: 'setor', area: 'saude', nivel: 'unidade', papel: null });
  assert.equal(GC.camposDoPapel('cidadao'), null);
  // Do secretário para diretor de unidade pelo formulário (papel), registrado como mudança de perfil.
  const r = GC.cad.editar('u-educacao', { papel: 'diretor_unidade', area: 'educacao' }, prefeita);
  assert.equal(r.ok, true);
  assert.ok(r.mudou.includes('nivel'));
  assert.equal(GC.papelDoUsuario(r.usuario).id, 'diretor_unidade');
  // Como antes: perfil 'setor' mantém o nível de quem já era diretor.
  assert.equal(GC.papelDoUsuario(GC.cad.editar('u-educacao', { perfil: 'setor', area: 'saude' }, prefeita).usuario).id, 'diretor_unidade');
  // Perfil criado da cidade: quem o recebe deixa de contar como gestor geral do sistema.
  const analista = GC.perfisAcesso.criar({ nome: 'Analista de dados', visao: 'cidade', permissoes: { 'dados.ver': 'cidade', 'auditoria.ver': 'cidade' } }, prefeita).perfil;
  assert.equal(GC.cad.editar('u-gabinete', { papel: analista.id }, prefeita).ok, true);
  assert.equal(GC.cad.buscar('u-gabinete').perfil, 'prefeito');
  assert.equal(GC.papelDoUsuario(GC.cad.buscar('u-gabinete')).id, analista.id);
  // A prefeita é agora a única gestora geral do sistema: ninguém a tira de lá (nem ela mesma).
  const outra = GC.cad.criar({ nome: 'Lia Prado', email: 'lia.prado@prefeitura.demo', cargo: 'Assessora', papel: 'gestor_geral' }, prefeita).usuario;
  assert.equal(GC.cad.desativar(outra.id, prefeita).ok, true);
  assert.equal(GC.cad.editar('u-prefeita', { papel: analista.id }, GC.cad.buscar('u-gabinete')).motivo, 'permissao', 'o analista não muda perfil');
  // Quem gerencia só a pasta cadastra secretário(a) da própria pasta, seja qual for o perfil pedido.
  const pelaPasta = GC.cad.criar({ nome: 'Rui Mota', email: 'rui.mota@prefeitura.demo', cargo: 'Apoio', papel: 'gestor_geral' }, GC.buscarUsuario('u-saude'));
  assert.equal(pelaPasta.ok, true);
  assert.equal(GC.papelDoUsuario(pelaPasta.usuario).id, 'secretario');
  assert.equal(pelaPasta.usuario.area, 'saude');
});

test('rotas da aba de perfis e o link "Ver o painel como"', () => {
  const GC = novoGC();
  const ida = (h) => GC.hashDe(GC.lerRota(h));
  assert.equal(ida('#/usuarios/perfis'), '#/usuarios/perfis');
  assert.equal(ida('#/usuarios/perfis/pf-abc'), '#/usuarios/perfis/pf-abc');
  assert.equal(ida('#/usuarios/perfis/novo/secretario'), '#/usuarios/perfis/novo/secretario');
  assert.deepEqual(json(GC.lerRota('#/usuarios/perfis/novo/secretario')), { tela: 'usuarios', aba: 'perfis', perfil: 'novo', base: 'secretario' });
  assert.equal(ida('#/usuarios/permissoes'), '#/usuarios/perfis', 'a matriz saiu: o endereço antigo abre os perfis');
  const url = new URL(GC.urlVerComo('diretor_unidade', 'saude', 'http://x.test/index.html?login=1&usuario=u-a&cidade=pequena#/regras'));
  assert.equal(url.searchParams.get('papel'), 'diretor_unidade');
  assert.equal(url.searchParams.get('perfil'), 'setor');
  assert.equal(url.searchParams.get('area'), 'saude');
  assert.equal(url.searchParams.get('cidade'), 'pequena');
  assert.equal(url.searchParams.get('login'), null);
  assert.equal(url.searchParams.get('usuario'), null);
  assert.equal(GC.urlVerComo('cidadao', null, 'http://x.test/'), null);
  // Trocar de perfil sai do "Ver como".
  assert.equal(new URL(GC.urlDoPerfil('prefeito', null, 'http://x.test/index.html?papel=secretario&perfil=setor')).searchParams.get('papel'), null);
});

test('perfil do sistema: ajusta nome, descrição e permissões, vale no GC.pode e volta ao padrão', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  const secretaria = GC.buscarUsuario('u-saude');
  const SAUDE = { perfil: { id: 'setor', area: 'saude' } };
  const fabrica = Object.assign({}, GC.papelPorId('secretario').permissoes);
  assert.equal(GC.pode('ajuda.pedir', { area: 'saude' }, SAUDE), true);
  // Só o gestor geral ajusta; a visão não muda; o do cidadão não é do painel.
  assert.equal(GC.perfisAcesso.editar('secretario', { nome: 'Secretário municipal' }, secretaria).motivo, 'permissao');
  assert.equal(GC.perfisAcesso.editar('secretario', { visao: 'cidade' }, prefeita).motivo, 'visao-sistema');
  assert.equal(GC.perfisAcesso.excluir('secretario', prefeita).motivo, 'sistema');
  const sem = Object.assign({}, fabrica);
  delete sem['ajuda.pedir'];
  const r = GC.perfisAcesso.editar('secretario', { nome: 'Secretário municipal', permissoes: sem }, prefeita);
  assert.equal(r.ok, true);
  assert.deepEqual(json(r.mudou), ['nome', 'permissoes']);
  // O ajuste vale para todos que leem o perfil, inclusive GC.pode e GC.papelPorId.
  assert.equal(GC.papelPorId('secretario').nome, 'Secretário municipal');
  assert.equal(GC.papelPorId('secretario').alterado, true);
  assert.equal(GC.pode('ajuda.pedir', { area: 'saude' }, SAUDE), false);
  assert.ok(GC.perfisAcesso.ajusteDe('secretario'));
  // Os alcances de cada visão seguem a fábrica (ajustar não muda o que cabe numa visão).
  assert.deepEqual(json(GC.alcancesPermitidos('pasta', 'ajuda.pedir')), ['pasta']);
  // Voltar ao padrão.
  const v = GC.perfisAcesso.restaurar('secretario', prefeita);
  assert.equal(v.ok, true);
  assert.equal(GC.papelPorId('secretario').nome, GC.PERFIS_FABRICA.secretario.nome);
  assert.equal(GC.papelPorId('secretario').alterado, false);
  assert.equal(GC.pode('ajuda.pedir', { area: 'saude' }, SAUDE), true);
  assert.equal(GC.perfisAcesso.ajusteDe('secretario'), null);
});

test('perfil do sistema: editar até ficar igual à fábrica apaga o ajuste', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  const nome = GC.papelPorId('diretor_unidade').nome;
  assert.equal(GC.perfisAcesso.editar('diretor_unidade', { nome: 'Diretor de unidade (ajustado)' }, prefeita).ok, true);
  assert.ok(GC.perfisAcesso.ajusteDe('diretor_unidade'));
  assert.equal(GC.perfisAcesso.editar('diretor_unidade', { nome }, prefeita).ok, true);
  assert.equal(GC.perfisAcesso.ajusteDe('diretor_unidade'), null);
  assert.equal(GC.papelPorId('diretor_unidade').alterado, false);
});

test('o gestor geral não perde as permissões essenciais (perfis e usuários)', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  GC.PERMISSOES_ESSENCIAIS.forEach((k) => {
    const sem = Object.assign({}, GC.papelPorId('gestor_geral').permissoes);
    delete sem[k];
    const r = GC.perfisAcesso.editar('gestor_geral', { permissoes: sem }, prefeita);
    assert.equal(r.motivo, 'campos', k);
    assert.ok(r.erros.permissoes, k);
  });
  // Tirar outra permissão pode.
  const sem = Object.assign({}, GC.papelPorId('gestor_geral').permissoes);
  delete sem['widgets.site'];
  assert.equal(GC.perfisAcesso.editar('gestor_geral', { permissoes: sem }, prefeita).ok, true);
  assert.equal(GC.pode('widgets.site', null, { perfil: { id: 'prefeito' } }), false);
});

test('o ajuste do perfil do sistema é guardado e relido', () => {
  const GC = novoGC();
  const prefeita = GC.buscarUsuario('u-prefeita');
  let guardado = null;
  const armazenamento = { ler: () => guardado, gravar: (o) => { guardado = JSON.parse(JSON.stringify(o)); } };
  const reg = GC.criarPerfisAcesso({ armazenamento });
  assert.equal(reg.editar('secretario', { descricao: 'Quem responde pela pasta' }, prefeita).ok, true);
  assert.equal(guardado.sistema.secretario.descricao, 'Quem responde pela pasta');
  assert.deepEqual(json(guardado.criados), []);
  // Outra aba (outro registro) lê o mesmo armazenamento e aplica o ajuste.
  GC.papelPorId('secretario').descricao = 'qualquer';
  GC.criarPerfisAcesso({ armazenamento });
  assert.equal(GC.papelPorId('secretario').descricao, 'Quem responde pela pasta');
});
