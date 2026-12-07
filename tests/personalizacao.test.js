const test = require('node:test');
const assert = require('node:assert');
const { carregar } = require('./helpers/carregar');

const GC = carregar('data.js', 'contrato.js', 'data-usuarios.js', 'sessao.js', 'personalizacao.js', 'rotas.js', 'perfil.js', 'auditoria.js');
const PREFEITA = { id: 'u-prefeita', perfil: 'prefeito', area: null };
const SAUDE = { id: 'u-saude', perfil: 'setor', area: 'saude' };
const EDUCACAO = { id: 'u-educacao', perfil: 'setor', area: 'educacao' };
const AZUL = { modelo: 'sobrio', cor: '#1d3b70' };
const VINHO = { modelo: 'vivo', cor: '#7a2e2e' };

test('modelos v2: Atlas, Sóbrio, Vivo e Noite; cores da Prefeitura com o branco legível em cima', () => {
  assert.deepEqual(GC.MODELOS_APARENCIA.map((m) => m.id), ['atlas', 'sobrio', 'vivo', 'noite']);
  assert.ok(GC.MODELOS_APARENCIA.find((m) => m.id === 'noite').escuro, 'a Noite é o escuro');
  GC.CORES_PREFEITURA.forEach((c) => {
    assert.ok(GC.corValida(c.cor), c.nome);
    assert.deepEqual(GC.conferirContraste({ cor: c.cor }).filter((l) => !l.ok).map((l) => l.texto), [], c.nome);
  });
  assert.deepEqual(GC.FONTES_TITULO.map((f) => f.id), ['jakarta', 'sora', 'inter', 'dmserif']);
  assert.ok(GC.FONTES_TITULO.filter((f) => f.id !== 'jakarta').every((f) => /^https:\/\/fonts\.googleapis\.com\//.test(f.url)), 'as outras letras vêm sob demanda');
  assert.deepEqual(GC.CANTOS_APARENCIA.find((c) => c.id === 'redondos').raios, [12, 20, 28, 36], 'redondos = os de tokens.css');
});

test('contraste: preto e branco dão 21:1; a mesma cor dá 1:1', () => {
  assert.equal(Math.round(GC.contraste('#000000', '#ffffff')), 21);
  assert.equal(GC.contraste('#0f4c5c', '#0f4c5c'), 1);
});

test('normalizar: o que não vale volta ao padrão de fábrica (Atlas, tinta, Jakarta, redondos, palco ligado)', () => {
  assert.deepEqual(GC.normalizarAparencia(null), GC.APARENCIA_PADRAO);
  assert.deepEqual(GC.normalizarAparencia({ modelo: 'nao-existe', cor: 'vermelho', fonte: 'comic', cantos: 'x', palco: 'sim' }), GC.APARENCIA_PADRAO);
  const a = GC.normalizarAparencia({ modelo: 'vivo', cor: '#ABCDEF', fonte: 'dmserif', cantos: 'bem', palco: false });
  assert.deepEqual(a, { modelo: 'vivo', cor: '#abcdef', fonte: 'dmserif', cantos: 'bem', palco: false });
  assert.ok(GC.aparenciaAjustada({ modelo: 'vivo', cor: '#1d3b70' }));
  assert.ok(!GC.aparenciaAjustada({ modelo: 'vivo' }));
  assert.equal(GC.descreverAparencia({ modelo: 'sobrio', cor: '#0f4c5c', cantos: 'discretos', palco: false }), 'Sóbrio · Titã · cantos discretos · fundo fixo');
});

test('compatível com o que o v1 salvou: modelo, cores.principal e a fonte de fábrica', () => {
  // Azul institucional do v1: o modelo não existe mais (Atlas), a cor principal vira a cor da Prefeitura.
  assert.deepEqual(GC.normalizarAparencia({ modelo: 'institucional', cores: { principal: '#1E3A8A', acao: '#2563eb', acento: '#f59e0b', fundo: '#f4f6fb' }, fonte: 'sora' }),
    { modelo: 'atlas', cor: '#1e3a8a', fonte: 'jakarta', cantos: 'redondos', palco: true });
  // O Atlas do v1 (Titã) era a marca de fábrica: vira a tinta. O Grafite vira o Sóbrio.
  assert.equal(GC.normalizarAparencia({ modelo: 'atlas', cores: { principal: '#0f4c5c' }, fonte: 'sora' }).cor, '#14161c');
  assert.equal(GC.normalizarAparencia({ modelo: 'grafite', cores: { principal: '#1f2937' }, fonte: 'inter' }).modelo, 'sobrio');
  // Fonte escolhida de propósito (diferente da do modelo) fica; a "sistema" não existe mais.
  assert.equal(GC.normalizarAparencia({ modelo: 'mata', cores: { principal: '#14532d' }, fonte: 'inter' }).fonte, 'inter');
  assert.equal(GC.normalizarAparencia({ modelo: 'mata', cores: { principal: '#14532d' }, fonte: 'sistema' }).fonte, 'jakarta');
  // Cor inválida no v1: tinta.
  assert.equal(GC.normalizarAparencia({ modelo: 'vinho', cores: { principal: 'roxo' } }).cor, '#14161c');
});

test('variáveis: a cor pinta trilho e botão; clima e urgência não mudam; cor clara é escurecida até ler', () => {
  const fabrica = GC.variaveisAparencia(null);
  assert.deepEqual([fabrica.comum, fabrica.claro, fabrica.escuro], [{}, {}, {}], 'padrão: nada por cima de tokens.css');
  const v = GC.variaveisAparencia({ cor: '#0f4c5c', fonte: 'sora', cantos: 'discretos' });
  ['--primaria', '--acao', '--barra', '--secundaria'].forEach((k) => assert.equal(v.claro[k], '#0f4c5c', k));
  assert.equal(v.claro['--sobre-acao'], '#ffffff');
  assert.match(v.comum['--fonte-titulo'], /Sora/);
  assert.equal(v.comum['--r-s'], '6px');
  assert.equal(v.comum['--raio-cartao'], '10px');
  const tudo = Object.keys(Object.assign({}, v.comum, v.claro, v.escuro));
  ['--clima', '--critica', '--g-alta', '--acento', '--texto', '--fundo'].forEach((k) => assert.ok(!tudo.includes(k), `${k} não muda`));
  // No escuro, o botão lê sobre o fundo e o texto do botão lê sobre ele.
  assert.ok(GC.contraste(v.escuro['--acao'], '#121418') >= 3);
  assert.ok(GC.contraste(v.escuro['--sobre-acao'], v.escuro['--acao']) >= 4.5);
  assert.ok(GC.contraste(v.escuro['--secundaria-texto'], '#1b1e24') >= 4.5);
  // Cor livre clara (amarelo): escurecida para o branco ler no trilho.
  const amarelo = GC.variaveisAparencia({ cor: '#f2c94c' });
  assert.ok(GC.contraste('#ffffff', amarelo.claro['--barra']) >= 4.5);
  assert.notEqual(GC.corDaMarca('#f2c94c'), '#f2c94c');
  assert.equal(GC.corDaMarca('#1d3b70'), '#1d3b70');
});

test('variáveis: modelos mudam as placas (e o escuro as devolve); a Noite força o escuro', () => {
  const sob = GC.variaveisAparencia({ modelo: 'sobrio' });
  assert.equal(sob.claro['--pessego'], '#eceef3');
  assert.equal(sob.claro['--moldura'], '#ffffff');
  assert.equal(sob.escuro['--pessego'], '#46332d', 'no escuro, as placas escuras de tokens.css');
  assert.ok(GC.variaveisAparencia({ modelo: 'noite' }).escuroForcado);
  assert.ok(!GC.variaveisAparencia({ modelo: 'vivo' }).escuroForcado);
  assert.equal(GC.variaveisAparencia({ palco: false }).palco, false);
});

test('permissões: o geral mexe no pessoal e no de todos; o setor no pessoal e no da pasta; nome e logo só o geral', () => {
  assert.deepEqual(GC.niveisDoUsuario(PREFEITA), ['pessoal', 'prefeitura']);
  assert.deepEqual(GC.niveisDoUsuario(SAUDE), ['pessoal', 'pasta']);
  assert.deepEqual(GC.niveisDoUsuario(null), []);
  assert.deepEqual(GC.niveisDoUsuario(Object.assign({}, SAUDE, { ativo: false })), []);
  assert.ok(GC.podePersonalizar(PREFEITA, 'prefeitura', 'marca'));
  assert.ok(!GC.podePersonalizar(PREFEITA, 'pessoal', 'marca'));
  assert.ok(!GC.podePersonalizar(SAUDE, 'pasta', 'marca'));
  assert.ok(!GC.podePersonalizar(SAUDE, 'prefeitura'));
  assert.ok(!GC.podePersonalizar(PREFEITA, 'pasta'));
});

test('camadas: pessoal vence a pasta, que vence o padrão de todos', () => {
  const cfg = GC.criarPersonalizacao();
  assert.equal(cfg.resolver(SAUDE).origem, 'original');
  assert.ok(cfg.salvarAparencia('prefeitura', PREFEITA, AZUL).ok);
  assert.equal(cfg.resolver(SAUDE).aparencia.modelo, 'sobrio');
  assert.equal(cfg.resolver(SAUDE).origem, 'prefeitura');
  assert.ok(cfg.salvarAparencia('pasta', SAUDE, { modelo: 'noite' }).ok);
  assert.equal(cfg.resolver(SAUDE).origem, 'pasta');
  assert.equal(cfg.resolver(EDUCACAO).origem, 'prefeitura', 'a pasta da Saúde não vale para a Educação');
  assert.ok(cfg.salvarAparencia('pessoal', SAUDE, VINHO).ok);
  assert.equal(cfg.resolver(SAUDE).aparencia.modelo, 'vivo');
  assert.equal(cfg.herdado('pessoal', SAUDE).origem, 'pasta');
  // Voltar ao padrão apaga só aquele nível.
  cfg.salvarAparencia('pessoal', SAUDE, null);
  assert.equal(cfg.resolver(SAUDE).origem, 'pasta');
  assert.equal(cfg.doNivel('pessoal', SAUDE), null);
});

test('"Para mim": a escolha pessoal é só o fundo e não congela as cores do padrão', () => {
  const cfg = GC.criarPersonalizacao();
  assert.ok(cfg.salvarAparencia('pessoal', EDUCACAO, { palco: false }).ok);
  assert.deepEqual(cfg.doNivel('pessoal', EDUCACAO), { palco: false }, 'guarda só o fundo');
  assert.ok(GC.aparenciaSoFundo(cfg.doNivel('pessoal', EDUCACAO)));
  assert.equal(cfg.resolver(EDUCACAO).aparencia.palco, false);
  // O padrão de todos muda depois: a pessoa recebe as cores novas e continua com o fundo dela.
  cfg.salvarAparencia('prefeitura', PREFEITA, AZUL);
  assert.equal(cfg.resolver(EDUCACAO).aparencia.modelo, 'sobrio');
  assert.equal(cfg.resolver(EDUCACAO).aparencia.palco, false);
  assert.equal(cfg.resolver(EDUCACAO).origem, 'prefeitura');
  // Com a trava do gestor geral, o fundo pessoal deixa de valer.
  cfg.salvarMarca(PREFEITA, { nome: 'Painel', permitirPessoal: false });
  assert.equal(cfg.resolver(EDUCACAO).aparencia.palco, true);
});

test('Personalização: as abas por quem a mudança atinge', () => {
  const T = carregar('data.js', 'contrato.js', 'data-usuarios.js', 'sessao.js', 'personalizacao.js', 'rotas.js', 'perfil.js', 'uso.js', 'tela-personalizar.js');
  assert.deepEqual(T.lerRota('#/personalizar/uso'), { tela: 'jeito', padroes: true });
  assert.equal(T.hashDe({ tela: 'jeito', padroes: true }), '#/personalizar/uso');
  assert.equal(T.hashDe({ tela: 'jeito' }), '#/jeito');
  const geral = T.equipePersonalizar(PREFEITA);
  assert.equal(geral.nome, 'Prefeitura');
  assert.ok(geral.marca && geral.portal, 'o gestor geral muda a marca e o portal');
  const setor = T.equipePersonalizar(SAUDE);
  assert.equal(setor.nome, 'Secretaria');
  assert.ok(setor.marca && !setor.portal, 'o secretário muda a aparência da pasta, não o portal');
  assert.equal(T.rotaEquipePersonalizar(null), '#/jeito', 'sem nada para os outros, fica "Para mim"');
});

test('o setor não muda o padrão de todos nem o nome', () => {
  const cfg = GC.criarPersonalizacao();
  assert.deepEqual(cfg.salvarAparencia('prefeitura', SAUDE, AZUL), { ok: false, motivo: 'permissao' });
  assert.deepEqual(cfg.salvarMarca(SAUDE, { nome: 'Outro' }), { ok: false, motivo: 'permissao' });
  assert.equal(cfg.marca().nome, 'Golden Atlas');
});

test('marca: nome obrigatório, logo só imagem, e a trava desliga a aparência pessoal', () => {
  const cfg = GC.criarPersonalizacao();
  assert.deepEqual(cfg.salvarMarca(PREFEITA, { nome: '   ' }), { ok: false, motivo: 'nome' });
  assert.ok(cfg.salvarMarca(PREFEITA, { nome: '  Painel   da Prefeitura ', nomeCabecalho: 'Prefeitura de Vila Dourada', logo: 'javascript:alert(1)' }).ok);
  assert.equal(cfg.marca().nome, 'Painel da Prefeitura');
  assert.equal(cfg.marca().logo, null, 'endereço que não é imagem é descartado');
  cfg.salvarMarca(PREFEITA, { nome: 'Painel', logo: 'data:image/png;base64,AAAA' });
  assert.equal(cfg.marca().logo, 'data:image/png;base64,AAAA');

  cfg.salvarAparencia('pessoal', SAUDE, VINHO);
  cfg.salvarMarca(PREFEITA, { nome: 'Painel', permitirPessoal: false });
  assert.notEqual(cfg.resolver(SAUDE).aparencia.modelo, 'vivo', 'travado: a pessoal deixa de valer');
  assert.ok(!GC.podePersonalizar(SAUDE, 'pessoal', 'aparencia', cfg.ler()));
  assert.equal(cfg.salvarAparencia('pessoal', SAUDE, AZUL).motivo, 'permissao');
  cfg.restaurarMarca(PREFEITA);
  assert.equal(cfg.resolver(SAUDE).aparencia.modelo, 'vivo', 'destravado: a escolha guardada volta');
  assert.equal(cfg.marca().nome, 'Golden Atlas');
});

test('escolher a marca original no padrão de todos é o mesmo que não ter padrão', () => {
  const cfg = GC.criarPersonalizacao();
  cfg.salvarAparencia('prefeitura', PREFEITA, AZUL);
  cfg.salvarAparencia('prefeitura', PREFEITA, { modelo: 'atlas' });
  assert.equal(cfg.doNivel('prefeitura', PREFEITA), null);
  assert.equal(cfg.resolver(PREFEITA).origem, 'original');
});

test('logo enviado: tipo e tamanho conferidos', () => {
  assert.equal(GC.conferirLogo({ type: 'image/png', size: 1000 }), null);
  assert.match(GC.conferirLogo({ type: 'application/pdf', size: 1000 }), /PNG/);
  assert.match(GC.conferirLogo({ type: 'image/svg+xml', size: 300 * 1024 }), /limite/);
});

test('rota #/personalizar existe e vale para o setor; tem registro na auditoria', () => {
  assert.deepEqual(GC.lerRota('#/personalizar'), { tela: 'personalizar' });
  assert.equal(GC.hashDe({ tela: 'personalizar' }), '#/personalizar');
  assert.deepEqual(GC.rotaDoPerfil({ tela: 'personalizar' }, { id: 'setor', area: 'saude' }), { tela: 'personalizar' });
  ['aparencia_pessoal', 'aparencia_pasta', 'aparencia_todos', 'marca'].forEach((a) => assert.ok(GC.ACOES_AUDITORIA[a], a));
  assert.ok(GC.MATRIZ_PERMISSOES.some((l) => /Nome e logo/.test(l[0]) && l[1] && !l[2]));
});

test('portal: segue as cores do padrão de todos até ganhar paleta própria', () => {
  const cfg = GC.criarPersonalizacao();
  assert.equal(cfg.portal().origem, 'original');
  cfg.salvarAparencia('prefeitura', PREFEITA, AZUL);
  assert.equal(cfg.portal().aparencia.modelo, 'sobrio');
  assert.ok(cfg.portal().segue);
  assert.ok(cfg.salvarPortal(PREFEITA, { segue: false, aparencia: VINHO }).ok);
  assert.equal(cfg.portal().aparencia.cor, '#7a2e2e');
  assert.equal(cfg.portal().origem, 'portal');
  assert.equal(cfg.resolver(PREFEITA).aparencia.modelo, 'sobrio', 'o painel não muda');
  cfg.salvarPortal(PREFEITA, { segue: true, aparencia: VINHO });
  assert.equal(cfg.portal().aparencia.modelo, 'sobrio');
});

test('portal: só o gestor geral muda; atendimento conferido', () => {
  const cfg = GC.criarPersonalizacao();
  assert.equal(cfg.salvarPortal(SAUDE, { segue: true }).motivo, 'permissao');
  assert.deepEqual(cfg.portal().atendimento, { telefone: '156', whatsapp: '', email: '' });
  assert.ok(cfg.portal().assinatura);
  const r = cfg.salvarPortal(PREFEITA, { segue: true, atendimento: { telefone: 'abc', whatsapp: '1234', email: 'x@' } });
  assert.equal(r.motivo, 'atendimento');
  assert.deepEqual(Object.keys(r.erros).sort(), ['email', 'telefone', 'whatsapp']);
  assert.ok(cfg.salvarPortal(PREFEITA, { segue: true, atendimento: { telefone: ' 0800 123 4567 ', whatsapp: '(11) 91234-5678', email: 'ouvidoria@vila.gov.br' }, assinatura: false }).ok);
  assert.equal(cfg.portal().atendimento.telefone, '0800 123 4567');
  assert.equal(cfg.portal().assinatura, false);
  assert.equal(GC.linkWhatsapp('(11) 91234-5678'), 'https://wa.me/5511912345678');
});

test('portal: variáveis com os nomes de css/cidadao.css, botão legível nos dois modos', () => {
  GC.CORES_PREFEITURA.filter((c) => c.cor !== '#14161c').forEach(({ cor, nome }) => {
    const v = GC.variaveisPortal({ cor });
    assert.equal(v.claro['--topo'], cor);
    assert.equal(v.claro['--primaria'], cor, 'no portal, --primaria é o botão');
    assert.ok(GC.contraste(v.claro['--sobre-primaria'], v.claro['--primaria']) >= 4.5, nome);
    assert.ok(GC.contraste(v.escuro['--sobre-primaria'], v.escuro['--primaria']) >= 4.5, nome);
    assert.ok(GC.contraste(v.escuro['--link'], '#121418') >= 4.5, nome);
  });
  // Tinta de fábrica: o portal fica com as cores de css/cidadao.css; o modelo do painel não vai ao portal.
  assert.deepEqual(GC.variaveisPortal(null), { comum: {}, claro: {}, escuro: {} });
  assert.deepEqual(GC.variaveisPortal({ modelo: 'noite', cantos: 'bem' }), { comum: {}, claro: {}, escuro: {} });
});

test('portal sem personalização: o telefone da Prefeitura continua 156', () => {
  const G = carregar('data.js', 'contrato.js', 'tela-cidadao.js');
  assert.equal(G.telefonePrefeitura(), '156');
  assert.equal(G.contatosCidadao()[0].numero, '156');
});

test('marca: nome oficial e slogan são guardados e assinam os documentos', () => {
  const cfg = GC.criarPersonalizacao();
  assert.equal(GC.nomeOficialPrefeitura(cfg.marca(), 'Vila Dourada'), 'Prefeitura Municipal de Vila Dourada');
  assert.ok(cfg.salvarMarca(PREFEITA, { nome: 'Painel', nomeOficial: '  Prefeitura da   Cidade de Teste ', slogan: 'Gestão 2025–2028' }).ok);
  assert.equal(cfg.marca().nomeOficial, 'Prefeitura da Cidade de Teste');
  assert.equal(cfg.marca().slogan, 'Gestão 2025–2028');
  assert.equal(GC.nomeOficialPrefeitura(cfg.marca(), 'Vila Dourada'), 'Prefeitura da Cidade de Teste');
});

test('exemplo de fábrica: vale até alguém salvar, e volta com "Restaurar o exemplo"', () => {
  const ex = GC.PERSONALIZACAO_EXEMPLO.grande;
  assert.ok(ex, 'Nova Aurora (grande) vem personalizada');
  assert.ok(!GC.PERSONALIZACAO_EXEMPLO.media && !GC.PERSONALIZACAO_EXEMPLO.pequena, 'as outras ficam com a marca original, para comparar');
  // Paleta do exemplo com boa leitura, atendimento válido e logo aceito pela regra de salvar.
  assert.deepEqual(GC.conferirContraste(ex.prefeitura.aparencia).filter((c) => !c.ok).map((c) => c.texto), []);
  assert.deepEqual(GC.conferirAtendimento(ex.prefeitura.portal.atendimento), {});
  assert.match(ex.prefeitura.marca.logo, /^data:image\/svg\+xml,/);

  let guardado = null;
  const cfg = GC.criarPersonalizacao({ armazenamento: { ler: () => guardado, gravar: (o) => { guardado = o; } }, fabrica: ex });
  assert.ok(cfg.temExemplo() && cfg.noExemplo() && cfg.personalizada());
  assert.equal(cfg.marca().slogan, ex.prefeitura.marca.slogan);
  assert.equal(cfg.resolver(SAUDE).origem, 'pasta', 'a Saúde tem o padrão da secretaria do exemplo');
  assert.equal(cfg.portal().assinatura, false);

  // Mudar só a cor de uma pessoa guarda o exemplo inteiro junto (nada some).
  assert.ok(cfg.salvarAparencia('pessoal', EDUCACAO, VINHO).ok);
  assert.ok(!cfg.noExemplo());
  assert.equal(cfg.marca().nome, ex.prefeitura.marca.nome);
  assert.equal(cfg.resolver(EDUCACAO).origem, 'pessoal');

  assert.equal(cfg.restaurarExemplo(SAUDE).ok, false, 'só o gestor geral restaura');
  assert.ok(cfg.restaurarExemplo(PREFEITA).ok);
  assert.ok(cfg.noExemplo());
  assert.equal(cfg.resolver(EDUCACAO).origem, 'prefeitura');
  // O exemplo de fábrica não é alterado por quem usa.
  assert.equal(ex.pessoas[EDUCACAO.id], undefined);
});

test('sem exemplo: cidade nova começa sem personalização', () => {
  const cfg = GC.criarPersonalizacao();
  assert.ok(!cfg.temExemplo() && !cfg.noExemplo() && !cfg.personalizada());
  assert.equal(cfg.restaurarExemplo(PREFEITA).motivo, 'sem_exemplo');
});

test('assistente: nome conferido, rosto e cores normalizados, máscara por forma', () => {
  assert.equal(GC.conferirNomeAssistente('Iara'), null);
  assert.equal(GC.conferirNomeAssistente('Léo'), null);
  assert.ok(GC.conferirNomeAssistente('A'));
  assert.ok(GC.conferirNomeAssistente('R2-D2'));
  assert.ok(GC.conferirNomeAssistente('Assistente da Prefeitura de Teste'));
  const n = GC.normalizarAssistente({ nome: '  Iara ', forma: 'xyz', cor: 'roxo', genero: 'x', foto: 'javascript:alert(1)' });
  assert.deepEqual(n, { nome: 'Iara', genero: 'f', forma: 'pleiades', cor: '#7050f5', foto: null });
  GC.FORMAS_ASSISTENTE.forEach((f) => assert.match(GC.mascaraAssistente({ nome: 'Léo', forma: f.id }), /^data:image\/svg\+xml,/));
  assert.match(decodeURIComponent(GC.mascaraAssistente({ nome: 'léo', forma: 'inicial' })), />L<\/text>/);
  // Cor escura demais para ler no noturno é clareada até o mínimo.
  const v = GC.variaveisAssistente({ cor: '#1e1b4b' });
  assert.ok(GC.contraste(v.escuro['--ia'], '#11292f') >= 4.5);
  assert.ok(GC.contraste(v.claro['--ia'], '#ffffff') >= 4.5);
});

test('assistente: o nome troca no texto e o artigo acompanha quando é "ele"', () => {
  const iara = { nome: 'Iara' };
  const leo = { nome: 'Léo', genero: 'm' };
  assert.equal(GC.trocarNomeAssistente('Pergunte à Maia.', null), 'Pergunte à Maia.');
  assert.equal(GC.trocarNomeAssistente('A Maia respondeu; a resposta da Maia.', iara), 'A Iara respondeu; a resposta da Iara.');
  assert.equal(GC.trocarNomeAssistente('A Maia viu. Pergunte à Maia, na Maia, pela Maia: da Maia.', leo), 'O Léo viu. Pergunte ao Léo, no Léo, pelo Léo: do Léo.');
  assert.equal(GC.trocarNomeAssistente('🛞 Maia · Rascunho da Maia', leo), '🛞 Léo · Rascunho do Léo');
  assert.equal(GC.trocarNomeAssistente('para Maia, Maiara e maia', leo), 'para Léo, Maiara e maia');
});

test('entrada: fundo e transição normalizados; imagem precisa de arquivo; véu entre 20% e 85%', () => {
  assert.deepEqual(GC.normalizarEntrada(null), GC.ENTRADA_PADRAO);
  assert.equal(GC.normalizarEntrada({ estilo: 'imagem' }).estilo, 'grafismo', 'sem imagem, fica o grafismo');
  assert.equal(GC.normalizarEntrada({ veu: 5 }).veu, 20);
  assert.equal(GC.normalizarEntrada({ veu: 99 }).veu, 85);
  assert.equal(GC.normalizarEntrada({ transicao: 'girar' }).transicao, 'abrir');
  assert.equal(GC.fundoEntradaCss(null, '#0f4c5c'), null);
  assert.equal(GC.fundoEntradaCss({ estilo: 'liso' }, '#0f4c5c'), '');
  const css = GC.fundoEntradaCss({ estilo: 'imagem', imagem: 'data:image/jpeg;base64,AAA', veu: 50 }, '#0f4c5c');
  assert.match(css, /linear-gradient\(.*rgba\(15, 76, 92, 0\.35\).*url\("data:image\/jpeg;base64,AAA"\)/);
});

test('assistente e entrada: só o gestor geral salva, nome inválido não salva, padrão não ocupa espaço', () => {
  const cfg = GC.criarPersonalizacao();
  assert.equal(cfg.salvarMarca(SAUDE, { nome: 'X', assistente: { nome: 'Iara' } }).ok, false);
  assert.equal(cfg.salvarMarca(PREFEITA, { nome: 'Painel', assistente: { nome: '1' } }).motivo, 'assistente');
  assert.equal(cfg.marca().nome, 'Golden Atlas', 'nada foi salvo');
  assert.ok(cfg.salvarMarca(PREFEITA, { nome: 'Painel', assistente: { nome: 'Léo', genero: 'm', forma: 'sol' }, entrada: { estilo: 'liso', transicao: 'esmaecer' } }).ok);
  assert.equal(cfg.marca().assistente.nome, 'Léo');
  assert.equal(cfg.marca().entrada.transicao, 'esmaecer');
  // Salvar a marca sem mandar os dois mantém o que estava.
  assert.ok(cfg.salvarMarca(PREFEITA, { nome: 'Painel 2' }).ok);
  assert.equal(cfg.marca().assistente.nome, 'Léo');
  // "Restaurar nome e logo" não mexe neles; voltar ao padrão apaga a chave.
  assert.ok(cfg.restaurarMarca(PREFEITA).ok);
  assert.equal(cfg.marca().assistente.nome, 'Léo');
  assert.ok(cfg.salvarMarca(PREFEITA, { nome: 'Painel', assistente: GC.ASSISTENTE_PADRAO, entrada: GC.ENTRADA_PADRAO }).ok);
  assert.equal(cfg.ler().prefeitura.assistente, undefined);
  assert.equal(cfg.ler().prefeitura.entrada, undefined);
});

test('exemplo de Nova Aurora: assistente e entrada próprios e válidos', () => {
  const p = GC.PERSONALIZACAO_EXEMPLO.grande.prefeitura;
  const a = GC.normalizarAssistente(p.assistente);
  assert.equal(a.nome, p.assistente.nome);
  assert.equal(a.forma, p.assistente.forma);
  const e = GC.normalizarEntrada(p.entrada);
  assert.equal(e.estilo, 'imagem');
  assert.equal(e.transicao, p.entrada.transicao);
});

test('assistente: trocar de nome com a página aberta volta o antigo a "Maia" e vai ao novo', () => {
  const leo = { nome: 'Léo', genero: 'm' };
  const iara = { nome: 'Iara' };
  const original = 'A Maia viu. Pergunte à Maia, pela Maia: da Maia.';
  const comLeo = GC.trocarNomeAssistente(original, leo);
  assert.equal(GC.voltarNomeAssistente(comLeo, leo), original);
  assert.equal(GC.trocarNomeAssistente(GC.voltarNomeAssistente(comLeo, leo), iara), 'A Iara viu. Pergunte à Iara, pela Iara: da Iara.');
  assert.equal(GC.voltarNomeAssistente('Iara e Iarana', iara), 'Maia e Iarana');
});
