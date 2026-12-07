# Telas acessórias: entrar, recuperar senha, minha conta e auditoria

Data: 2026-11-12 · Branch: `versao-davi`

## Contexto

O protótipo é estático (sem backend). Até aqui não existia a ideia de usuário: o perfil vinha de `?perfil=` ou do
`localStorage`, e o registro da crise gravava sempre "Gabinete do Prefeito". Estas telas simulam o acesso de uma
prefeitura de verdade **sem fingir segurança**: as senhas e a sessão ficam no navegador, e a tela de entrada diz isso.

## Decisão: login opcional (`?login=1`)

- Sem `?login=1`, nada muda: o painel abre direto, no perfil escolhido. O "usuário" é o de demonstração do perfil
  (`GC.usuarioDoPerfil`), para que a conta e a auditoria tenham um nome a mostrar.
- Com `?login=1`, o painel exige sessão. Sem sessão (ou com ela vencida), vai para `entrar.html`, que devolve à
  rota pedida depois de entrar. O perfil passa a ser o do usuário; o seletor de perfil do menu ⋯ dá lugar a "Sair".
- O `?login=1` viaja na URL (troca de perfil e de cidade preservam a busca), como o `?cidade=`.
- O Portal do Cidadão continua aberto, sem login.

## Peças

| Arquivo | O quê |
|---|---|
| `js/data-usuarios.js` | Usuários fictícios: 2 do gabinete (perfil prefeito) e 1 por secretaria (perfil setor). Senha de demonstração única, `GC.SENHA_DEMO`. `GC.usuarioDoPerfil(perfil)`. |
| `js/sessao.js` | `GC.criarSessao({ armazenamento, agora, usuarios })`: entrar, sair, sessão com validade (8 h; 30 dias com "manter conectado"), bloqueio após 5 erros (5 min), código de recuperação (6 dígitos, 10 min, 3 tentativas), regras de senha, troca de senha. `GC.sessao` é a instância do navegador; `GC.loginExigido` lê `?login=1`; `GC.usuarioAtual()`. |
| `js/auditoria.js` | `GC.criarAuditoria({ armazenamento, agora, usuarios, cidade })`: registrar, todos (histórico simulado de 30 dias + gravados), filtrar, visíveis ao perfil, CSV. `GC.auditar(acao, dados)` grava em nome do usuário atual. Catálogo `GC.ACOES_AUDITORIA`. |
| `entrar.html` + `js/tela-entrar.js` + `css/entrar.css` | Página própria: Entrar, Esqueci a senha (e-mail → código → nova senha), "Entrar como…" da demonstração, aviso de sessão vencida/saída. |
| `js/tela-conta.js` + `css/conta.css` | `#/conta`: identidade, troca de senha, tema, atividade recente, sair. |
| `js/tela-auditoria.js` (estilos em `css/conta.css`) | `#/auditoria`: números, filtros (busca, pessoa, tipo, secretaria, período), tabela paginada, CSV. |

## Quem vê o quê

- Gestor geral: conta e auditoria completa (menu lateral "Auditoria").
- Gestor do setor: conta e auditoria da pasta (eventos de pessoas da pasta ou que tocam a pasta).
- Cidadão: nada disso (não abre o painel).

## O que vira evento de auditoria

Entrar, sair, tentativa falha, bloqueio, pedido de código, redefinição e troca de senha; ação em ocorrência (cobrar,
priorizar, gabinete); gabinete de crise (abrir preventivo, avançar, cobrar, tarefa nova, prazo, comunicado, encerrar);
regra de alerta pausada/retomada; troca de perfil e de cidade; exportação da auditoria.

Cada evento: `{ id, t, usuarioId, quem, cargo, perfil, area, cidade, acao, alvo, areaAlvo, detalhe }`.

## Segunda leva (2026-11-12)

Decisões: permissões **fixas por perfil** (matriz só leitura); o gestor geral gerencia todo mundo e o gestor do
setor só as pessoas da própria pasta (sem mudar perfil nem secretaria); "Acesso restrito" só para rota fora do
perfil **sem equivalente** (o resto continua redirecionando); entram Página não encontrada, Privacidade e Primeiro acesso.

- **Menu ⋯:** Auditoria e Usuários e permissões saíram do menu lateral; Privacidade também fica ali.
- **Usuários** (`#/usuarios`, `#/usuarios/permissoes`): cadastrar (senha provisória mostrada uma vez), editar,
  desativar/reativar, gerar novo acesso. Ninguém se desativa nem muda o próprio perfil; sempre sobra um gestor geral ativo.
  Desativado não entra, não recebe código e perde a sessão. Tudo vai para a auditoria (grupo "Usuários").
- **Primeiro acesso:** com a senha provisória a sessão não abre; a pessoa cria a senha dela em `entrar.html`.
- **Acesso restrito** e **Página não encontrada:** `js/tela-aviso.js`; o endereço pedido fica na barra.
  A tentativa negada vai para a auditoria (`acesso_negado`).
- **Privacidade** (`privacidade.html`): aviso-modelo da LGPD e botão para apagar os dados da demonstração.

Ainda fora: aviso de sessão terminando.

## Textos

Tom de voz da assessora técnica: frases curtas, sem anglicismo ("Entrar", não "Login"), sem revelar se o e-mail
existe ("Se o e-mail estiver cadastrado, enviamos um código"), calma nos erros ("E-mail ou senha não conferem").
