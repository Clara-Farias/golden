# Portal do servidor (demandas e gabinetes de quem executa)

Data: 17/11/2026 · Fases 1 e 2 feitas (ver "Como a fase 1 ficou" e "Como a fase 2 ficou" no fim).

## Problema

O painel tem três jeitos de olhar a cidade: a cidade toda (gestor geral), a pasta (secretário e diretor de unidade)
e o portal (cidadão). Os três de dentro da Prefeitura são de gestão: mapa, widgets, indicadores, Central de alertas.

Quem executa não está em nenhum deles. O técnico da Defesa Civil chamado para um gabinete, a enfermeira que
recebeu uma demanda da secretária, o encarregado de uma turma de manutenção: essas pessoas precisam saber o que
foi passado a elas, dar notícia do andamento e responder o que a sala de crise pergunta. Hoje isso não tem onde
acontecer:

- Nada é passado a uma pessoa abaixo do diretor: `GC.responsaveisPlano` só devolve secretário e diretores.
- O gabinete atribui tudo à secretaria: as demandas da sala têm só `area`, as questões não dizem quem responde e a
  sala não tem membros.
- A demanda vai de "iniciar" a "concluir": não há como dar notícia no meio.
- Não há visão sem gestão: qualquer perfil de dentro cai no mapa.

## Decisões

1. **Página separada**, `servidor.html`, no molde do `cidadao.html`: mobile primeiro, sem mapa de gestão, sem
   widgets, sem indicadores.
2. **Quem chama o servidor para um gabinete é o secretário da pasta.** A sala (gestor geral) não escolhe pessoas de
   outra pasta: ela pede "mais alguém da pasta X", e o pedido cai na caixa do secretário.
3. **A dúvida do servidor** (decidido nesta spec, revisável): numa demanda comum vai a quem passou a demanda; numa
   demanda ou num gabinete de crise vai à sala, como questão no sentido contrário (a sala responde).
4. **A Maia aparece**, com um catálogo pequeno de ações prontas para o servidor (ver "Maia").

## Perfil e permissões

Perfil do sistema novo em `GC.PERFIS_SISTEMA` (`js/permissoes.js`):

```js
{ id: 'servidor', nome: 'Servidor(a)', descricao: 'Recebe demandas e é chamado para gabinetes: atualiza, responde e conclui o que é dele.',
  sistema: true, pagina: 'servidor', visao: 'pessoal', permissoes: {
    'tarefa.fazer': 'delegadas',        // só as passadas a ele
    'tarefa.duvida': 'delegadas',
    'crise.avancar': 'delegadas',       // só as demandas da sala com responsavelId = ele
    'crise.responder': 'delegadas',
    'crise.questao': 'delegadas',       // questões com para.usuarioId = ele, ou da pasta dele quando é membro da sala
    'crise.atualizar': 'delegadas',     // "Enviar atualização" na sala em que é membro
    'crise.duvida': 'delegadas',
    'aparencia.pessoal': 'cidade',
  } }
```

- **Visão nova `pessoal`.** `GC.visaoDe` passa a devolver `cidade | pasta | pessoal | portal`. Tudo o que hoje decide
  menu, widgets, camadas e filtros pela visão trata `pessoal` como "nada de gestão" (o mesmo ramo do `portal`, salvo
  onde esta spec diz o contrário). `GC.areasDoPerfil` dá a pasta do servidor (ele pertence a uma).
- **Alcance `delegadas` reaproveitado**: é exatamente "o que foi passado a mim". O servidor não ganha nenhuma
  permissão com alcance `pasta`.
- **Chaves novas** no catálogo `GC.PERMISSOES`: `tarefa.duvida`, `crise.questao`, `crise.atualizar`, `crise.duvida`,
  `crise.membros` (secretário: `pasta`; gestor geral: `cidade`, só para pedir pessoa a uma pasta). Os perfis do
  sistema que já existem ganham as chaves novas com o alcance de hoje: o secretário e o diretor respondem questões
  da pasta (`crise.questao: 'pasta'`, o mesmo que `aoResponderQuestao` aceita hoje pelo `avancar`).
- **`tests/permissoes.test.js`**: os atalhos antigos continuam batendo com o legado; o perfil novo tem testes
  próprios (não entra em `permissoes-legado.js`).
- **Perfis criados pelo gestor**: a visão `pessoal` entra em `GC.alcancesPermitidos` (só `delegadas`), para o gestor
  poder duplicar "Servidor(a)" (por exemplo, "Agente de campo"). Fica para a fase 2 se complicar a tela de perfis.

## Pessoas: servidores da demonstração

`js/data-usuarios.js` ganha servidores fictícios, três por pasta, com `perfil: 'servidor'`, `area`, `unidade`,
`nivel: 'servidor'` e, quando é de campo, `equipeId` (das equipes de `js/data-equipes.js`). Exemplos: "Técnica de
Defesa Civil", "Enfermeiro da UBS Central", "Encarregado da Turma de manutenção 02".

- `GC.usuarioDoPerfil` dá o primeiro servidor ativo da pasta para o perfil `servidor`; `?usuario=<id>` abre como
  qualquer um.
- `GC.responsaveisPlano(area)` passa a incluir os servidores, ordenados depois dos diretores, mas **só para
  demandas** (`GC.responsaveisDemanda`). As ações do plano de metas continuam com secretário e diretores.
- `GC.nivelDe(u)` devolve `'servidor'` para quem tem a visão `pessoal`. Quem lê `nivelDe(u) === 'unidade'` não muda.
- Cadastro (`#/usuarios`): o papel "Servidor(a)" aparece no formulário; o secretário cadastra servidores da pasta
  (`usuarios.gerir` com alcance `pasta` já cobre).

## Demandas (`js/tarefas.js`)

- **Gesto `atualizar(id, { texto, foto }, quem)`**: nota de andamento. Entra no `historico` com `tipo: 'atualizacao'`
  e guarda `ultimaAtualizacaoEm`. Não muda status nem prazo. Permissão: `tarefa.fazer`. Auditoria `tarefa_atualizar`.
- **Gesto `duvidar(id, texto, quem)` e `esclarecer(id, texto, quem)`**: o servidor pergunta, quem passou a demanda
  responde. `t.duvidaPendente` até a resposta. A dúvida não pausa o prazo (quem responde vê isso na caixa).
  Auditoria `tarefa_duvida` e `tarefa_esclarecer`.
- **Pedir atualização** (`pedirAtualizacao`): quem passou pode pedir notícia sem cobrar (cobrança continua sendo
  cobrança). Vira item na fila do servidor.
- `GC.podeNaTarefa` ganha `atualizar`, `duvidar`, `esclarecer` e `pedir_atualizacao`. `GC.tarefasVisiveis` com visão
  `pessoal`: só as com `responsavelId` dele.

## Gabinete de crise (`js/crise.js`)

- **Membros**: `g.membros = [{ usuarioId, area, chamadoPor, chamadoEm, saiuEm }]`. Métodos `chamarMembro(gid,
  usuarioId, quem)` e `dispensarMembro(gid, usuarioId, quem)`, permissão `crise.membros` na pasta do servidor.
  Registro da sala: "Juliana Ribeiro chamou Ana Lima (Defesa Civil) para a sala". Auditoria `crise_membro`.
- **Pedido de pessoa**: `pedirMembro(gid, area, motivo)` (a sala, `crise.gerir`) cria `g.pedidosMembro`, que cai na
  caixa do secretário da pasta como `pessoa_gabinete`. Atender é chamar um membro.
- **Demanda da sala com responsável**: `t.responsavelId` opcional; o secretário passa a demanda da pasta a um membro
  (`passarDemandaSala(gid, tid, usuarioId)`). Sem responsável, continua da secretaria.
- **Questão para alguém**: `q.para = { area } | { usuarioId } | null` (null = a sala inteira, como hoje) e `q.prazoMin`
  opcional. A sala aponta a questão ao criar; o modelo de crise pode trazer `para: { area }`.
- **Atualização da sala**: `enviarAtualizacao(gid, texto, quem)` entra no registro com nome e pasta, marcada como
  `tipo: 'atualizacao'` para a sala poder filtrar.
- **Dúvida para a sala**: `perguntarASala(gid, texto, quem)` cria `g.duvidas` (pendentes até alguém com `crise.gerir`
  responder). Aparece na sala como bloco "Dúvidas da equipe", acima das questões.
- A tela da sala (`js/tela-crise.js`) mostra os membros por pasta, o responsável em cada demanda e o `para` das
  questões. O modo de crise (`js/modo-crise.js`) não muda: a faixa é do painel, não do portal do servidor.

## Caixa do servidor

Reaproveita `GC.caixaDeEntrada` com o recorte `pessoal` e tipos novos, nesta ordem:

1. `questao_gabinete`: questão apontada a ele (ou à pasta dele, sendo membro), sem resposta.
2. `cobranca_demanda`: demanda cobrada (comum ou da sala).
3. `chamado_gabinete`: acabou de ser chamado para uma sala (some ao abrir).
4. `atualizacao_pedida`: pediram notícia de uma demanda.
5. `demanda_atrasada`, `demanda_vence` (24 h), como hoje.
6. `duvida_respondida`: a resposta da dúvida chegou.

Do lado do secretário entram `pessoa_gabinete` (a sala pediu alguém) e `duvida_demanda` (servidor perguntou).

## Página `servidor.html`

Molde do `cidadao.html`: `js/personalizacao.js` no `<head>` (cores do painel), `js/relogio.js`, `js/prazos.js`, os
registros (`tarefas`, `crise`, `modelos-crise`, `auditoria`, `sessao`) e uma casca nova em `js/servidor/`
(`app.js`, `fila.js`, `demanda.js`, `sala.js`) com `css/servidor.css`. Sem MapLibre na fase 1.

Login: com `?login=1` exige sessão como o painel; sem ele, o servidor de demonstração (`?usuario=` troca). O
`entrar.html` manda quem tem `pagina: 'servidor'` para `servidor.html`, e o painel faz o mesmo se um servidor
cair lá.

Rotas:

- `#/` **Minha fila**: a caixa do servidor, um cartão por item, com o gesto principal no próprio cartão
  (Responder, Atualizar, Abrir a sala). Em cima, os gabinetes de que é membro, com o tempo de crise.
- `#/demandas[/<id>]`: as demandas dele (abertas primeiro, feitas recolhidas). O detalhe tem contexto, prazo, o
  histórico e os gestos: Iniciar, Atualizar (texto e foto), Tenho uma dúvida, Concluir (com evidência), Responder
  cobrança.
- `#/sala/<gid>`: a sala enxuta. Situação (título, local, há quanto tempo, quantas demandas atrasadas), as minhas
  demandas, as questões para mim ou para minha pasta, "Enviar atualização", "Perguntar à sala", o comunicado em vigor
  e o registro, só para leitura. Nada de cobrar, convocar, encerrar ou comunicar.
- `#/conta`: a tela Minha conta de sempre, num layout de uma coluna.

Tudo com Desfazer (`desfazerApp.com`) nos gestos, como no painel; o aviso "Desfazer" fica preso embaixo.

As abas se falam pelo evento `storage` de `gc.tarefas.<cidade>` e `gc.gabinetes.<cidade>`: o que o servidor faz
aparece na sala aberta no painel e vice-versa. A presença do servidor (`gc.presenca.<cidade>.servidor.<id>`) faz a
simulação de `?simular=1` não responder por ele.

## Maia

- `GC.acoesProntasMaia({ perfil })` com visão `pessoal` devolve um grupo só, "Para o meu dia":
  "O que tenho para hoje?", "Resumir a sala de crise", "Escrever a atualização da demanda" (a partir do histórico,
  o texto vai para o campo, não é enviado), "O que a sala ainda pergunta?".
- Temas novos em `js/ia/tema-servidor.js` (ordem 185), que leem só a fila e as salas dele. A Maia do servidor não
  responde sobre indicadores, outras pastas ou a cidade: o tema devolve "Isso fica no painel da gestão".
- `tests/maia-acoes.test.js` ganha o perfil servidor (cada ação com resposta de verdade).

## Auditoria

Entradas novas em `GC.ACOES_AUDITORIA`: `tarefa_atualizar`, `tarefa_duvida`, `tarefa_esclarecer`,
`tarefa_pedir_atualizacao`, `crise_membro`, `crise_pedido_membro`, `crise_atualizacao`, `crise_duvida`. Todas com
`ref` para a demanda ou o gabinete.

## Fases

**Fase 1: a fila e as demandas**
- Perfil `servidor`, visão `pessoal`, servidores da demonstração.
- `servidor.html` com Minha fila, Demandas e Conta.
- Gestos `atualizar`, `duvidar`, `esclarecer`, `pedirAtualizacao` e a caixa do servidor.
- Responsável servidor nas demandas passadas no painel (formulário de `js/tarefas-ui.js`).

**Fase 2: o gabinete**
- Membros, pedido de pessoa, demanda da sala com responsável, questão com `para`, atualização e dúvida da sala.
- `#/sala/<gid>` no portal do servidor e as mudanças na tela da sala.
- Maia do servidor.

**Fase 3: campo (opcional)**
- Servidor de equipe vê as ocorrências despachadas à equipe dele (chegar, resolver com foto), pelos gestos de
  operação com alcance `delegadas`.
- Mapa só com o ponto da demanda ou da ocorrência.

## Testes

- `tests/servidor.test.js`: visão `pessoal`, `GC.tarefasVisiveis`, `GC.podeNaTarefa` com os gestos novos, caixa do
  servidor (ordem e tipos), nada de gestão no catálogo de widgets e camadas para a visão `pessoal`.
- `tests/tarefas.test.js`: `atualizar`, dúvida e esclarecimento, pedir atualização.
- `tests/crise.test.js` (fase 2): membros, pedido de pessoa, questão com `para`, atualização, dúvida.
- `tests/permissoes.test.js`: os atalhos antigos sem mudança; o perfil novo não alcança nada fora de `delegadas`.

## Fora desta spec

- Várias pastas por usuário (próxima fase dos níveis).
- Notificação fora do navegador (SMS, push).
- Ponto, escala e banco de horas.

## Como a fase 1 ficou

O que mudou em relação ao plano acima:

- **Sem chaves novas de permissão.** Atualizar e tirar dúvida usam `tarefa.fazer` (alcance `delegadas` no servidor).
  Responder a dúvida e pedir notícia seguem a regra do cobrar (`tarefa.cobrar`: a cidade em qualquer uma, a pasta nas
  passadas a uma pessoa), e quem passou também responde. As chaves de crise ficam para a fase 2.
- **O perfil servidor não aparece na aba Perfis de acesso** (ela lista só os perfis da página do painel), e perfis
  criados com a visão `pessoal` ficam para depois. No cadastro, o gestor geral já escolhe "Servidor(a)"; o secretário
  ainda não cadastra servidor sozinho (ele não muda perfil de ninguém).
- **Sem foto na notícia e sem "Desfazer" no portal** (o desfazer mora no `app.js` do painel). Todo gesto vai à auditoria.
- **Fila:** os tipos são `cobrada`, `noticia_pedida`, `atrasada`, `duvida_respondida` (até 3 dias, ou até a pessoa dar
  notícia), `vence` (24 h) e `nova` (ainda não começada). A caixa do secretário ganhou `tarefa_duvida`.
- **Demonstração:** sem login, o servidor que abre o portal pela primeira vez recebe três demandas do secretário da
  pasta (uma cobrada, uma com notícia pedida, uma nova). O seletor de perfil do painel e do portal do cidadão ganhou
  "Servidor (portal do servidor)", e o login de demonstração, o grupo dos servidores.

## Como a fase 2 ficou

- **Chaves:** `sala.chamar` (secretário, pasta), `sala.atualizar` e `sala.duvida` (pasta; servidor com `delegadas`) e
  `sala.questao` (só o servidor, `delegadas`). O gestor geral não ganhou `sala.chamar`: a sala pede, quem chama é o
  secretário. Responder a dúvida da equipe e pedir alguém usam `crise.gerir`. Tudo passa por `GC.podeNoGabinete`.
- **Pedido de pessoa:** um aberto por pasta. Chamar alguém da pasta atende o pedido mais antigo dela.
- **Demanda da sala:** vai a um membro da mesma pasta. Se ele sai da sala, ela volta à secretaria.
- **Questão para alguém:** só para quem está na sala, ou para uma pasta da sala; senão, fica para a sala inteira.
- **Fila:** `questao_gabinete`, `cobrada` (também a da sala), `chamado_gabinete` (até abrir a sala), `noticia_pedida`,
  `atrasada`, `duvida_respondida` (também a da sala, até abrir a sala de novo), `sala_demanda`, `vence` e `nova`.
- **Maia:** em `js/servidor/maia.js`, roteirizada como a do portal do cidadão (não carrega o motor da Maia do painel,
  então não usa `GC.acoesProntasMaia` nem um tema em `js/ia/`). Os quatro pedidos da spec, e o rascunho da notícia
  vai direto para o "Dar notícia" da demanda, com colchetes no que a pessoa precisa completar.
