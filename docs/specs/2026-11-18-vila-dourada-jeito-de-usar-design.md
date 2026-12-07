# Jeito de usar: primeiro acesso, modo Cartões e leitura mais fácil

Data: 18/11/2026 · Branch: `versao-davi` · Painel (`index.html`) · As 3 fases feitas (ver "Como ficou a fase 1", "… fase 2" e "… fase 3")

## Problema

O feedback veio de quem apresenta a plataforma: parte de quem vai usar o painel são pessoas mais velhas, ou que
não lidam com sistemas no dia a dia (secretário, diretor de unidade, chefe de gabinete). O painel de hoje foi
desenhado para quem acompanha a cidade inteira: mapa no centro, doca, camadas, filtros, widgets sobre o mapa,
gavetas e o menu ⋯. Para essas pessoas, isso cria três problemas:

- **Muita coisa na primeira tela.** Quem só responde as demandas e as cobranças da própria pasta precisa achar
  isso no meio do mapa.
- **Letra e alvos pequenos.** O CSS é todo em `px` (473 ocorrências em `css/styles.css`, 1 em `rem`), e não há
  como aumentar a letra sem o zoom do navegador, que também afeta o mapa.
- **A personalização é só de cores.** A Personalização (`#/personalizar`) muda paleta, fonte, nome e logo, mas
  não muda o que aparece nem como aparece.

## Objetivo

1. No primeiro acesso, a pessoa responde em três passos o que mais vai usar e como prefere ver a tela. Pode
   pular, e pode refazer depois.
2. Há três modos de tela: **Com o mapa** (o painel de hoje), **Em cartões** (uma grade de cartões grandes, um
   por módulo, sem mapa à vista) e **Só o que fazer hoje** (uma lista com um botão por item, fase 2).
3. Quem não quer configurar escolhe uma frase ("Cuido da minha pasta"), ou recebe o jeito pronto de quem o
   prepara, ou recebe o resumo do dia sem abrir o painel.
4. Letra maior, contraste reforçado e termos explicados valem em todos os modos.
5. O gestor geral pode definir o padrão por perfil de acesso ou por pasta (por exemplo, o diretor de unidade já
   abre em cartões), e cada pessoa continua podendo mudar para si.
6. Nada some: tudo o que o perfil pode fazer continua a um clique, em "Todas as funções".

## O que já existe (e não muda)

| Peça | Onde | Nesta spec |
|---|---|---|
| Níveis pessoal → pasta → prefeitura da aparência | `js/personalizacao.js` | O uso segue o mesmo molde, num registro próprio |
| Telas que o perfil abre | `GC.telasDoPerfil`, `GC.menuDoPerfil` (`js/perfil.js`) | Base do catálogo de módulos: nenhum módulo fora do perfil |
| Permissões e alcances | `GC.pode` (`js/permissoes.js`) | Módulo com `permissoes` só aparece para quem tem uma delas |
| Widgets e o conteúdo de cada um | `GC.conteudoWidget`, `js/widgets/` | O cartão do módulo lê as mesmas fontes; "Ver detalhes" pode mostrar o widget |
| Telas sobre o mapa e a troca de rota | `js/app/telas.js` | No modo Cartões, abrem expandidas |
| Expandir para a tela inteira | `GC.expandir` (grupo `tela`) | Fica forçado no modo Cartões |
| Modo de crise e a faixa no cabeçalho | `js/app/modo-crise.js` | Continua igual; no modo Cartões, o gabinete vira o primeiro cartão |
| Resumo do dia e "Para fazer hoje" | `js/resumo-dia.js`, `js/caixa-entrada.js` | Viram cartões no modo Cartões |
| Maia e as ações prontas | `js/ia/acoes-prontas.js` | Atalhos em destaque na tela inicial do modo Cartões |
| Portal do servidor e portal do cidadão | `servidor.html`, `cidadao.html` | Fora desta spec (já são simples; ver "Fora desta spec") |

## Decisões

1. **"Uso" é uma dimensão nova da personalização, num registro próprio.** Não misturamos com a aparência: as
   regras de quem pode mudar são diferentes (o secretário pode querer que a pasta abra em cartões sem mexer nas
   cores) e o formulário fica mais curto. O registro segue o molde de `js/personalizacao.js`.
2. **Níveis, do mais geral ao mais pessoal:** fábrica → prefeitura → perfil de acesso → pasta → pessoal. Vence
   o último definido. O nível "perfil de acesso" é novo em relação à aparência, porque a diferença de público
   costuma seguir o papel (diretor de unidade, assessoria) mais que a pasta.
3. **O modo Cartões é uma tela inicial nova, não um painel paralelo.** As telas (`#/tarefas`, `#/entregas`,
   `#/orcamento`…) são as mesmas nos dois modos. O modo Cartões só muda a casa (`#/inicio` em vez do mapa) e
   abre as telas expandidas. Assim não há duas versões de cada tela para manter.
4. **O mapa continua montado, só escondido.** Na fase 1 o `app.js` monta o mapa como hoje e o modo Cartões o
   esconde (`body.modo-cartoes`). "Ver no mapa" mostra o mapa sem trocar a preferência. Montar o mapa só quando
   pedido (economia em computador fraco) fica para a fase 2, porque mexe no `app.js`.
5. **Catálogo de módulos único**, derivado das telas e permissões que já existem. Um módulo é uma porta de
   entrada (Alertas, Demandas, Agenda de entregas, Orçamento…). Não criamos permissão nova para ver um módulo:
   se o perfil não abre a tela, o módulo não aparece.
6. **Letra maior sem quebrar o mapa.** Como o CSS é em `px`, a escala é por `zoom` nos contêineres de conteúdo
   (`#sobre`, gavetas, cabeçalho, doca, `#inicio`, janelas), nunca no contêiner do mapa: o MapLibre erra o
   clique com `zoom` aplicado. Pinos e popups do mapa ganham um tamanho próprio por variável. Migrar o CSS para
   `rem` está fora desta spec.
7. **Contraste reforçado mexe só nos tokens neutros** (texto, bordas, fundo de cartão, foco). As cores de
   gravidade não mudam, como na aparência.
8. **O primeiro acesso nunca trava ninguém.** "Pular" está em todos os passos; pular grava que já viu e deixa o
   padrão (do perfil, da pasta ou da prefeitura). Refazer fica em Minha conta e em Personalizar.
9. **Na demonstração, o fluxo se mostra quando quem apresenta quer.** Sem `?login=1`, o primeiro acesso não abre
   sozinho (trocar de perfil ou de cidade no meio da apresentação não pode ser interrompido). Para mostrar o
   fluxo há três portas:
   - **Menu ⋯ → "Ver o primeiro acesso"**, sempre à vista no painel de demonstração (sem `?login=1`), para
     qualquer perfil. Abre o fluxo do perfil que está na tela, com os módulos e o padrão dele.
   - **Na tela de entrada** (`entrar.html`, lista de usuários de demonstração), a caixa "Mostrar o primeiro
     acesso ao entrar".
   - **`?boasvindas=1`** no endereço, para deixar o link pronto no roteiro da apresentação.
   No fim do fluxo de demonstração, o aviso "Escolhas guardadas para <nome> neste navegador" traz "Voltar ao
   padrão", que apaga o nível pessoal daquele usuário, para a próxima apresentação começar igual. Com login, o
   fluxo abre na primeira entrada da pessoa. `?jeito=cartoes|mapa` força o modo naquela aba, sem gravar.
10. **O menu segue o que a pessoa usa; nada perde permissão.** Os módulos escolhidos vão para a tela inicial e
    para o topo do menu lateral, na ordem escolhida. O resto do que o perfil abre fica recolhido atrás do botão
    "Mais funções" no fim do menu, e em "Todas as funções" no fim da tela inicial. Vale em todos os modos,
    inclusive no Mapa. Trocar de perfil é coisa da apresentação, não de quem usa, então a ordem mudar entre
    perfis não é problema.
11. **O primeiro passo é uma frase, não uma lista de módulos.** "Contratos" ou "Plano de governo" não dizem nada
    a quem não conhece o sistema. A pessoa escolhe o jeito que parece com ela (ver "Jeitos prontos"), que
    preenche módulos e modo; a lista de módulos fica em "Ajustar".
12. **Três modos de tela:** `mapa`, `cartoes` e `lista` (o "Hoje", fase 2). Os três abrem as mesmas telas.
13. **Ninguém configura sozinho quem não quer configurar.** O gestor geral e o secretário podem preparar o jeito
    de uma pessoa antes dela entrar (fase 3).

## Modelo de dados

### Preferências de uso (`js/uso.js`, `GC.usoPainel`, `gc.uso.<cidade>`)

```js
{
  prefeitura: { modo, modulos, letra, contraste, boasVindas: true },   // padrão de todos
  perfis:  { '<papelId>': { modo, modulos, letra, contraste } },         // por perfil de acesso
  pastas:  { '<área>':    { modo, modulos, letra, contraste } },         // por pasta
  pessoas: { '<usuárioId>': { modo, modulos, letra, contraste, vistoEm } }
}
```

- `jeito`: id de `GC.JEITOS_USO` escolhido no primeiro acesso (só para lembrar e mostrar "Você escolheu: …").
- `modo`: `'mapa'` | `'cartoes'` | `'lista'`.
- `modulos`: lista ordenada de ids do catálogo (até 8 na tela inicial; a ordem é a dos cartões).
- `letra`: `'normal'` | `'grande'` | `'maior'` (escala 1, 1,15 e 1,3). No celular (largura até 480 px), "maior"
  vale como "grande": com 1,3, os 375 px viram cerca de 290 px úteis.
- `contraste`: `'normal'` | `'reforcado'`.
- `explicar`: `true` | `false`, a linguagem simples (fase 2).
- `resumo` (só pessoal, fase 3): `{ canal: 'email' | 'whatsapp', hora: '08:00', dias: 'uteis' | 'todos' }` ou
  ausente.
- `preparadoPor` (só pessoal, fase 3): `{ usuarioId, em }` quando outra pessoa montou o jeito.
- `boasVindas` (só prefeitura): o gestor geral pode desligar o primeiro acesso para todos.
- `vistoEm` (só pessoal): quando a pessoa concluiu ou pulou o primeiro acesso.

Cada nível guarda só o que foge do nível de cima. Funções:

- `GC.usoPainel.vale(u)` → `{ modo, modulos, letra, contraste, origem: { modo: 'pessoal' | 'pasta' | … } }`.
- `GC.usoPainel.salvar(nivel, alvo, valor, quem)`; `limpar(nivel, alvo)` ("Voltar ao padrão").
- `GC.usoPainel.precisaBoasVindas(u, { login, url })`: sem `vistoEm`, com `boasVindas` ligado e (com login ou
  `?boasvindas=1`).
- `GC.USO_FABRICA`: `{ modo: 'mapa', modulos: null, letra: 'normal', contraste: 'normal' }`. `modulos: null` =
  os sugeridos do perfil (`GC.modulosSugeridos(perfil)`).
- `GC.USO_FABRICA_NIVEL`: o que muda de fábrica por nível de quem usa (`GC.nivelDe(u)`, nunca `u.nivel`):
  `{ unidade: { modo: 'cartoes' } }`. O diretor de unidade abre em cartões desde a fase 1, sem ninguém configurar.
  Fica abaixo de todos os níveis guardados (a prefeitura, o perfil, a pasta e a pessoa podem mudar).

Abas pelo evento `storage`, como os outros registros. Entra em `registros()` de `js/app/desfazer.js` (salvar
um padrão tem "Desfazer").

### Catálogo de módulos (`js/modulos.js`, `GC.MODULOS`)

```js
{
  id: 'demandas', nome: 'Demandas', emoji: '📋',
  rota: { tela: 'tarefas', id: null },          // a mesma rota do menu
  permissoes: null,                              // ou [chaves]; como no menuDoPerfil
  visoes: ['cidade', 'pasta'],                   // GC.visaoDe
  sugerido: { cidade: 3, pasta: 2 },             // ordem nos sugeridos (ausente = não sugerido)
  cartao: (ctx) => ({ numero, rotulo, frase, nivel, acao: { texto, rota } }),
}
```

- `GC.modulosDoPerfil(p)`: os módulos cuja tela o perfil abre (`GC.telasDoPerfil` e a regra de rotas de
  `js/perfil.js`), filtrados por `permissoes` e `visoes`. É a única lista que o primeiro acesso, a tela inicial e
  o menu leem.
- `cartao(ctx)` lê as MESMAS fontes da tela ou do widget do módulo (`ctx` traz `store`, `perfil`, `usuario` e os
  registros: tarefas, cobranças, gabinetes…). Nada é calculado só para o cartão. `nivel` (`ok` | `atencao` |
  `critico`) pinta a borda.
- **Uma contagem, dois lugares.** Módulo que tem widget declara `widget: '<id>'` e o número do cartão sai da
  mesma função de contagem que o widget usa (extraída para o arquivo do domínio quando hoje está dentro do
  `GC.conteudoWidget`). O teste confere todo módulo com `widget`, não uma amostra.
- `itensHoje(ctx)` (opcional, fase 2): os itens que o módulo põe no modo Lista, no formato
  `{ id, quando, texto, urgencia, acao: { texto, rota } }`.
- Módulos da fase 1: Precisam de você (alertas), Para fazer hoje (caixa do secretário), Demandas, Agenda de
  entregas, Plano de governo, Orçamento, Contratos, Ouvidoria, Pessoas, Comunicação, Relatórios, Calendário
  sazonal, Mural dos servidores, Mapa da cidade (abre o mapa). Os demais entram em "Todas as funções" pelo menu.
- Todo emoji do catálogo precisa de ícone em `js/icones.js` (o `icones.test.js` já cobra).

## Primeiro acesso

Janela em tela cheia (`js/boas-vindas.js` + `css/boas-vindas.css`, classes `bv-`), com "Pular" no canto em todos
os passos e o progresso "Passo 1 de 3".

1. **Qual frase parece mais com você?** Quatro cartões grandes, cada um com uma frase e uma linha do que muda
   (ver "Jeitos prontos"). Já vem marcado o que combina com o perfil. Embaixo, o link "Ajustar o que aparece"
   abre a lista de módulos: cartões com ícone, nome e uma linha do que é ("Demandas: o que passaram para você e
   para a sua equipe"), já marcados pelo jeito escolhido; marcar e desmarcar com um toque, a ordem é a do toque.
   Embaixo: "Você pode mudar isso quando quiser".
2. **Como prefere ver a tela?** Já vem marcado o modo do jeito escolhido; o passo existe para confirmar ou
   trocar. Prévias lado a lado, desenhadas (não captura de tela), duas na fase 1 e três a partir da fase 2:
   - **Com o mapa:** "A cidade no centro, com os pinos e os painéis por cima. Bom para acompanhar tudo ao mesmo
     tempo."
   - **Em cartões:** "Um cartão grande para cada coisa que você escolheu. Mais simples, sem mapa à vista."
   - **Só o que fazer hoje** (fase 2): "Uma lista do que precisa de você agora, com um botão em cada item. O
     mais simples."
3. **Leitura.** Três botões de tamanho de letra com a frase de exemplo crescendo ao vivo, a chave "Contraste
   reforçado" e, a partir da fase 2, "Explicar os termos". Botão final: "Abrir o painel" ("Preparar a tela de <nome>" ao preparar para outra pessoa).

Ao concluir ou pular, grava `vistoEm` no nível pessoal (só o que difere do padrão) e aplica sem recarregar.
No celular, o passo 2 já vem com Cartões (ou Lista, a partir da fase 2) marcado, salvo quando o jeito escolhido é
"Acompanho a cidade inteira".

### Jeitos prontos (`GC.JEITOS_USO`, em `js/modulos.js`)

| id | Frase | O que preenche |
|---|---|---|
| `cidade` | "Acompanho a cidade inteira" | `mapa`; módulos sugeridos da visão `cidade` |
| `pasta` | "Cuido da minha pasta" | `cartoes`; Para fazer hoje, Demandas, Agenda de entregas, Orçamento, Ouvidoria |
| `executo` | "Faço o que me passam" | `lista` (`cartoes` na fase 1); Para fazer hoje, Demandas |
| `simples` | "Prefiro algo bem simples" | `cartoes`, letra `grande`, `explicar: true`, até 4 módulos, Maia em destaque |

- Cada jeito só oferece módulos que o perfil abre (`GC.modulosDoPerfil`); o que sobra fica vazio, sem erro.
- O jeito marcado de início vem do perfil: visão `cidade` → `cidade`; secretário → `pasta`; diretor de unidade
  → `executo`. Na assessoria de comunicação, só `cidade` e `simples` aparecem.
- Escolher um jeito e depois "Ajustar" guarda os módulos ajustados; `jeito` continua gravado só para a frase.

## Modo Cartões

### Tela inicial (`#/inicio`, `js/tela-inicio.js` + `css/inicio.css`, classes `in-`)

- **Saudação curta** com o dia ("Bom dia, Marta. Quarta, 18 de novembro."), no tom de voz.
- **Faixa de crise** quando há gabinete ativo (a de hoje, sem mudança); o gabinete vira o primeiro cartão.
- **Nenhum cartão é obrigatório.** Fora o do gabinete na crise, a grade tem só o que a pessoa escolheu, na ordem
  dela. "Precisam de você" vem marcado nos sugeridos do gestor geral, mas ele pode desmarcar ou pôr em outra
  posição; o botão Alertas do cabeçalho continua mostrando o número de qualquer jeito.
- **Grade de cartões** dos módulos escolhidos, na ordem escolhida. Cada cartão: ícone, nome, número grande,
  rótulo ("pedem você"), uma frase e um botão grande ("Ver as 16"). Cartão inteiro clicável; o botão é o alvo
  principal. Uma coluna no celular, duas no tablet, três ou quatro no computador.
- **Atalhos da Maia**: três ações prontas do perfil (`GC.acoesProntasMaia`) como botões com texto, e o campo
  "Pergunte à Maia".
- **Todas as funções**: lista em texto de tudo o que o perfil abre e não está na grade, agrupada como o menu.
- **"Mudar a minha tela"**: leva ao passo 1 do primeiro acesso.

### O resto do painel no modo Cartões

- `body.modo-cartoes`: esconde o mapa, a doca, o painel Camadas, os filtros do mapa e os widgets fixados. O
  cabeçalho fica, com o botão "Início" no lugar do contexto do mapa.
- Toda tela abre expandida (grupo `tela` do `GC.expandir` forçado, sem o botão de recolher) e ganha "← Início"
  no topo.
- O menu lateral mostra os escolhidos e recolhe o resto em "Mais funções" (ver "Menu lateral").
- "Ver no mapa" (cartão Mapa da cidade, e os links `data-camada`/`data-destaque` dentro das telas) mostra o mapa
  com o botão "← Início"; não muda a preferência. Ao mostrar, chama `mapa.resize()` (o MapLibre montado num
  contêiner oculto fica com tamanho zero) antes de focar o ponto ou destacar os bairros.
- Gavetas (Alertas, detalhe do alerta, Maia) abrem expandidas.
- Esc fecha o que está aberto e volta ao Início, nunca ao mapa.

## Menu lateral (todos os modos)

- **No topo:** "Início" (fora do modo Mapa) e os módulos escolhidos, na ordem da pessoa.
- **"Mais funções":** um botão no fim do menu com o número do que está recolhido ("Mais funções · 9"). Abre a
  lista no próprio menu, agrupada como hoje; a escolha de deixar aberto fica guardada só neste navegador
  (`gc.uso.menuAberto.<usuário>`).
- **O que está recolhido nunca esconde um aviso.** Item recolhido com número de atenção (cobrança, prazo
  estourado, demanda atrasada) mostra o número no próprio botão "Mais funções" ("Mais funções · 2 pedem você")
  e o item aparece com o selo quando a lista abre.
- **A tela aberta aparece no topo** enquanto está aberta, mesmo que seja de um módulo recolhido, para a pessoa
  saber onde está.
- `modulos: null` (ninguém escolheu) mostra o menu como hoje, sem nada recolhido.
- Na fase 3, a contagem de uso da Maia pode sugerir trazer um módulo recolhido para o topo (a sugestão já
  prevista); nunca move sozinho.
- Montagem: `GC.menuDoPerfil` continua a única fonte do que o perfil abre; `GC.menuDoUso(itens, uso)` só separa
  em `{ topo, recolhidos }`.

## Modo Lista, "Hoje" (fase 2)

O modo mais simples, para quem executa (diretor de unidade, secretário no celular). Mora na mesma rota
`#/inicio`, com outro desenho (`in-lista`).

- **Uma coluna só**, do mais urgente ao menos: "Agora" (prazo estourado, cobrança, crise), "Hoje" e "Esta
  semana". Cada item tem uma frase ("Responder a cobrança do prefeito sobre o buraco na Rua das Flores"), quando
  vence e **um botão com o verbo** ("Responder", "Ver a demanda", "Dar notícia").
- Os itens vêm de `itensHoje(ctx)` dos módulos escolhidos. A base é a mesma do "Para fazer hoje"
  (`GC.caixaDeEntrada`, `GC.tarefasVisiveis`), então a ordem e a deduplicação seguem as regras de lá: cada
  ocorrência aparece uma vez.
- Feito o gesto, o item some com "Desfazer" (o de sempre).
- Lista vazia: "Nada pedindo você agora." e os atalhos da Maia.
- No fim: "Ver por módulos" (troca para cartões só naquela visita) e "Todas as funções".

## Leitura mais fácil (todos os modos)

- `html[data-letra="grande"|"maior"]` aplica `zoom` de 1,15 ou 1,3 em `#sobre`, gavetas, cabeçalho, doca,
  `#inicio`, janelas (`GC.confirmar`, folhas) e menus. No mapa, variável `--escala-pino` para pinos, popups e
  legenda. No celular, "maior" vale como "grande".
- **O que se posiciona por coordenada precisa ser conferido.** Menus suspensos, popups, dicas e folhas que
  usam `getBoundingClientRect` abrem fora do lugar quando só o contêiner tem `zoom` (a medida vem com a escala,
  a posição não). Antes da fase 2 valer: levantar essas peças (`grep getBoundingClientRect js/`), fazer cada uma
  dividir a medida pela escala (`GC.escalaLetra()`) ou ser montada dentro do contêiner com `zoom`, e conferir
  uma a uma no navegador, no computador e a 375 px.
- `html[data-contraste="reforcado"]`: tokens neutros mais fortes em `identidade-visual/tokens.css` (texto, texto
  secundário, bordas, fundo de cartão, anel de foco de 3 px), no claro e no escuro.
- No modo Cartões e no modo Lista, alvos de clique de pelo menos 48 px e todo botão com texto (ícone sozinho só
  com rótulo à vista ao lado).

## Linguagem simples, "Explicar os termos" (fase 2)

- Glossário em `js/glossario.js` (`GC.GLOSSARIO`: termo → explicação em uma linha, no tom de voz). Primeiros
  termos: empenhado, liquidado, pago, dotação, remanejamento, aditivo, SLA, glosa, p.p., piso, LRF, RCL,
  vigência, pactuada, gabinete de crise, ocorrência, regra de alerta.
- `GC.termo('liquidado', 'Liquidado')` devolve o texto com a marca `<abbr class="termo" data-termo>`. Com
  `explicar` ligado, a marca ganha um "?" que mostra a explicação ao tocar; desligado, é texto comum. As telas
  passam a usar `GC.termo` nos rótulos de indicador e nos cabeçalhos de tabela, começando por Orçamento,
  Contratos e Prazos.
- Com `explicar` ligado, os cartões e os widgets que têm gráfico pequeno mostram também a frase que o resume
  ("A execução está 12 pontos abaixo do esperado para novembro"). A frase sai da mesma conta do gráfico.
- Teste: todo `GC.termo` usado em `js/` tem entrada no glossário.

## Padrão pelo gestor (fase 3)

- Aba nova "Jeito de usar" em Personalizar (`js/tela-personalizar.js`), com os mesmos alvos da aparência ("Só
  para mim", "Padrão da pasta", "Padrão de todos") e um alvo novo "Por perfil de acesso" (lista dos perfis).
- Permissões novas em `GC.PERMISSOES`: `uso.pasta` (secretário, `pasta`), `uso.perfil` e `uso.prefeitura` (gestor
  geral, `cidade`). O nível pessoal é livre (qualquer pessoa do painel), sem chave.
- Auditoria `uso_padrao` (grupo `aparencia`, com nível e alvo). A escolha pessoal não é auditada.
- A chave "Mostrar o primeiro acesso a quem entra pela primeira vez" fica no "Padrão de todos".

## Preparar para alguém (fase 3)

O caso real de muita prefeitura: quem vai usar não quer configurar, e o chefe de gabinete ou o RH monta para ele.

- Em Usuários (`#/usuarios`), na ficha da pessoa, o botão "Preparar o jeito de usar" abre o mesmo fluxo do
  primeiro acesso em nome dela, com os módulos do perfil DELA (não de quem prepara).
- No fim, "Ver como ela vai ver" abre o painel como a pessoa (`?usuario=<id>`, o "Ver como" que já existe).
- Grava no nível pessoal da pessoa, com `preparadoPor` e `vistoEm`: ela entra direto no jeito pronto, sem o
  fluxo. Na primeira entrada, um aviso curto: "Sua tela foi preparada por <nome>. Mudar a minha tela".
- Quem pode: chave `uso.pessoa`, gestor geral `cidade` e secretário `pasta` (só gente da pasta). Nunca a si
  mesmo por aqui (para si é o nível pessoal comum). Auditoria `uso_preparar` (grupo `pessoas`, ref
  `{ tipo: 'usuario', id }`), com "Desfazer".
- A pessoa sempre pode mudar depois; o que ela muda vale sobre o preparado.

## Resumo que chega até a pessoa (fase 3)

Para quem quase não abre o painel. Simulado, como os avisos por SMS do portal: nada sai de verdade.

- Em Minha conta, "Receber o resumo do dia": canal (e-mail ou WhatsApp), hora e dias. Grava `resumo` no nível
  pessoal. Também é oferecido no fim do primeiro acesso no jeito "Prefiro algo bem simples".
- `GC.mensagemResumoUso(u, { canal, em })` monta a mensagem a partir do que a pessoa já veria: os três primeiros
  itens do modo Lista (ou dos cartões), com números, e um link por item que abre o painel direto nele
  (`index.html#/inicio` com o item em foco). WhatsApp com até 5 linhas; e-mail com assunto "Seu dia na
  Prefeitura · 18/11".
- "Ver a mensagem de hoje" mostra a prévia como no celular, com o selo "Simulado: nenhuma mensagem foi enviada".
- Sem dado de cidadão nem nome de morador; a mensagem segue o recorte do perfil (o setor só vê a pasta).
- Teste: a mensagem de um secretário nunca cita outra pasta; com a lista vazia, a mensagem diz "Nada pedindo
  você hoje" e não sai vazia.

## Maia (fase 3)

- Contagem local de módulos abertos (`gc.uso.contagem.<cidade>.<usuário>`, só neste navegador, nunca no
  registro compartilhado nem na auditoria).
- Uma vez por semana, no máximo: "Você abriu Contratos 9 vezes esta semana. Quer pôr na sua tela inicial?" com
  "Pôr" e "Agora não". "Agora não" cala a sugestão daquele módulo por 30 dias.
- Ação pronta "Mudar a minha tela" no grupo de ajuda.

## Testes (`tests/uso.test.js`)

- Níveis: pessoal vence pasta, pasta vence perfil, perfil vence prefeitura; `limpar` volta ao de cima; cada nível
  guarda só o que difere.
- `GC.modulosDoPerfil`: para cada perfil do sistema, todo módulo devolvido tem a tela aberta pelo perfil; o setor
  nunca recebe módulo só da cidade; a assessoria de comunicação recebe só os das `telas` dela.
- Todo `modulos` gravado é filtrado pelo perfil ao ler (módulo que o perfil perdeu some sem erro).
- `cartao(ctx)` de cada módulo bate com a fonte da tela (ex.: o número de Precisam de você é o mesmo do botão
  Alertas; o de Demandas, o de `GC.tarefasVisiveis` em aberto). Todo módulo com `widget` tem o mesmo número no
  cartão e no widget.
- `GC.JEITOS_USO`: para cada perfil do sistema, cada jeito oferecido só preenche módulos do perfil; o jeito
  marcado de início é o do perfil.
- Letra: no celular, `maior` aplica a escala de `grande`.
- `GC.menuDoUso`: `topo` + `recolhidos` = exatamente o `GC.menuDoPerfil` (nada some, nada aparece a mais); o
  `topo` segue a ordem de `modulos`; com `modulos: null`, nada recolhido; item recolhido com número de atenção
  soma no contador do botão.
- Fase 2: `itensHoje` não repete ocorrência entre módulos e segue a ordem do "Para fazer hoje"; todo `GC.termo`
  tem entrada no glossário.
- Fase 3: `uso.pessoa` só na pasta para o secretário; preparar não toca o nível pessoal de quem prepara; a
  mensagem do resumo segue o recorte do perfil.
- `precisaBoasVindas`: sem login e sem `?boasvindas=1`, falso; com login e sem `vistoEm`, verdadeiro; com
  `boasVindas: false` na prefeitura, falso. O "Ver o primeiro acesso" do menu abre mesmo com `vistoEm`.
- Diretor de unidade sem nada guardado: `vale(u).modo === 'cartoes'` com `origem.modo === 'fabrica'`; o
  secretário da mesma pasta: `'mapa'`. Com `modo` guardado na pessoa ou na prefeitura, o guardado vence.
- Nenhum módulo forçado: `modulos: []` guardado dá uma grade vazia (só "Todas as funções"), também para o gestor
  geral; com gabinete ativo, só o cartão do gabinete.
- "Voltar ao padrão" da demonstração apaga só o nível pessoal daquele usuário.
- Fase 3: permissões `uso.*` (`tests/permissoes.test.js` sem mudança na lógica antiga) e a auditoria.

## Como ficou a fase 1 (18/11/2026)

O que mudou em relação ao texto acima, na implementação:

- **Primeiro acesso com dois passos** (jeito e modo). O passo "Leitura" entra com a fase 2, junto da letra e do
  contraste. O botão de seguir ("Escolher a tela", "Ajustar a leitura") fica preso embaixo da janela, à vista mesmo com a lista de módulos aberta.
- **Refazer:** "Jeito de usar" no menu ⋯ (grupo Painel, sempre), "Ver o primeiro acesso" no grupo Demonstração
  (só sem login) e "Mudar a minha tela" no pé do Início. Não entrou botão em Minha conta.
- **"Voltar ao padrão"** fica no pé do Início (quando há escolha guardada) e o aviso do fim do fluxo traz
  "Desfazer" (volta ao que estava antes). Os dois têm "Desfazer" pelo `GC.mostrarDesfazer`.
- **Menu:** o topo pode trazer módulos que moram no menu ⋯ (Ouvidoria, Pessoas), e o "Para fazer hoje" não tem
  item no menu (abre o Resumo do dia sobre o mapa). Sem módulos guardados e no modo Mapa, o menu é o de sempre.
- **Números dos cartões:** cada módulo chama a mesma função de domínio da tela (`GC.entregas.resumo`,
  `GC.contratos.resumo`, `GC.orcamento.execucao`, `GC.ouvidoria.estatisticas`, `store.atencao`, a caixa do
  Resumo do dia). A extração das contagens de dentro dos widgets ficou para quando um módulo precisar de um
  número que só o widget calcula hoje.
- **Arquivos:** `js/uso.js` (`GC.usoPainel`, `gc.uso.<cidade>`), `js/modulos.js` (`GC.MODULOS`, `GC.JEITOS_USO`,
  `GC.menuDoUso`, `GC.cartoesDoInicio`, `GC.atencaoPorTela`), `js/tela-inicio.js` + `css/inicio.css`,
  `js/boas-vindas.js` + `css/boas-vindas.css`; ligados em `js/app/telas.js` (`aplicarUso`, `abrirBoasVindas`,
  `iniciarUso`), `js/dashboard.js` (`remontarMenu`, `marcarAtencaoMenu`), `js/perfil.js` (rota `inicio` e
  `GC.rotaInicialDoPerfil`), `js/rotas.js`, `js/app.js` (Esc volta à casa), `index.html`, `entrar.html` e
  `js/tela-entrar.js`. Testes em `tests/uso.test.js`.

## Como ficou a fase 2 (18/11/2026)

- **Modo Lista ("Hoje")**: `modo: 'lista'` em `GC.MODOS_USO`; a casa é o mesmo `#/inicio` (`body.modo-cartoes` vale para os dois
  modos sem mapa e `body.modo-lista` marca a lista). Cada módulo pode ter `itensHoje(ctx)` (caixa, alertas, demandas,
  comunicação e gabinete) e `GC.itensDeHoje(ctx, modulos)` junta, tira repetidos pela `chave` (`o:`, `t:`, `p:`, `g:`,
  `c:`) e separa em Agora, Hoje e Esta semana (até 40 itens). O item da caixa abre pelo mesmo `abrirItemCaixa` do
  Resumo do dia (`js/app/doca.js`). "Ver por módulos" mostra os cartões só naquela visita.
- **Diretor de unidade** abre na lista de fábrica (`GC.USO_FABRICA_NIVEL`), e "Faço o que me passam" é o jeito da lista.
- **Passo Leitura** no primeiro acesso (passo 3 de 3), aplicado ao vivo na própria janela; "Pular" devolve a leitura
  de antes. "Prefiro algo bem simples" já marca letra grande e "Explicar os termos".
- **Letra** por `zoom` em `#sobre > .tela`, `.gavetas .gaveta-painel` e na janela do primeiro acesso (`css/leitura.css`;
  no celular, "maior" vale como "grande"). O cabeçalho, o menu lateral, a doca e o mapa ficam como estão.
  Levantamento do que posiciona por coordenada dentro desses contêineres: gráfico de série (`js/grafico-dica.js`),
  cruzamento (`js/tela-cruzamento.js`), painel "Montar" e abas do relatório (`js/tela-relatorios.js`) e a conversa
  da Maia (`js/chat.js`) agora dividem pela escala (`GC.escalaDe`). Os menus de Regras (já mediam a escala) e de
  Usuários (vão para o `<body>`) não precisaram. Conferido no navegador: o balão do cruzamento com "Maior".
- **Contraste reforçado** em `css/leitura.css` (não em `tokens.css`, para não mexer no arquivo compartilhado), claro e
  escuro, só nos tokens neutros.
- **Explicar os termos**: `js/glossario.js` (`GC.GLOSSARIO`, `GC.termo`, o balão preso ao `<body>`), marcado em
  Orçamento (empenhado, liquidado, pago, executado, dotação, disponível, projeção) e Contratos (aditivo, SLA, glosa,
  vigência). Teste em `tests/glossario.test.js`.
- **Ficou para depois**: a frase que resume os gráficos pequenos com "Explicar os termos" ligado; montar o mapa só
  quando pedido fora do modo Mapa (mexe no núcleo do `js/app.js`); a revisão das telas Demandas e detalhe do alerta
  (os alvos de 48 px valem por ora no Início, na lista e no primeiro acesso); letra maior no cabeçalho, no menu e na
  doca; os termos na tela de Prazos (os rótulos de lá são escapados e pedem outra forma de marcar).

## Como ficou a fase 3 (18/11/2026)

- **Níveis**: `GC.usoPainel` guarda `prefeitura`, `perfis` (pelo id do papel), `pastas` e `pessoas`; a ordem é fábrica →
  fábrica do nível → prefeitura → perfil → pasta → pessoal. O padrão de todos guarda só o que foge da fábrica; os de
  perfil e de pasta guardam tudo o que foi salvo (senão "mapa" na pasta não venceria "cartões" no perfil), e "Apagar
  este padrão" volta a seguir o de cima. `retrato()`/`restaurar()` dão o "Desfazer".
- **Tela "Jeito de usar"**: rota própria `#/jeito` (`js/tela-jeito.js` + `css/jeito.css`, classes `jt-`), mostrada como a
  segunda aba da Personalização (`GC.navPersonalizar`, também no topo de `#/personalizar`). O item "Jeito de usar" do
  menu ⋯ abre essa tela; "Ver o primeiro acesso" continua abrindo o passo a passo. Alvos: Só para mim, Padrão da
  pasta, Por perfil de acesso (os papéis de painel, inclusive os criados) e Padrão de todos (com a chave do primeiro
  acesso). Cada campo diz de onde vem hoje ("Hoje vem do padrão do perfil").
- **Permissões** `uso.pessoa`, `uso.pasta` (secretário, `pasta`; gestor geral, `cidade`), `uso.perfil` e `uso.prefeitura`
  (gestor geral); atalho `GC.podeNoUso(acao, alvo)`. Auditoria `uso_padrao` (configuração) e `uso_preparar` (pessoas).
- **Preparar para alguém**: no menu ⋯ da linha em Usuários, "Preparar o jeito de usar" (o passo a passo em nome da
  pessoa, com os módulos do perfil dela e sem mexer na leitura de quem prepara) e "Ver o painel como" (aba nova,
  `?usuario=`). A pessoa entra direto no jeito pronto e vê uma vez "Sua tela foi preparada por …".
- **Resumo do dia por mensagem**: ficou na própria tela "Jeito de usar" (alvo Só para mim), não em Minha conta, para
  morar junto do resto do jeito. `GC.mensagemResumoUso` (`js/modulos.js`) monta a mensagem a partir da lista "Hoje";
  a prévia leva o selo "Simulado: nenhuma mensagem foi enviada". "Voltar ao padrão" não apaga o resumo.
- **Sugestão da Maia**: `GC.criarContagemUso` conta neste navegador (`gc.uso.contagem.<cidade>.<usuário>`); 5 aberturas na
  semana de um módulo fora da tela inicial viram a pergunta na conversa da Maia, com "Pôr na minha tela" e "Agora
  não" (30 dias). Os botões passam por `GC.acaoChatUso` (uma linha no despacho de ações do `js/app.js`). Só sugere a quem
  já tem tela inicial (modo sem mapa ou módulos escolhidos).
- **Ficou para depois**: oferecer o resumo no fim do passo a passo do jeito "simples"; a ação pronta "Mudar a minha
  tela" nas ações da Maia; o padrão por pasta para o diretor de unidade (hoje só o secretário e o gestor geral).

## Fases

1. **Primeiro acesso e modo Cartões.** `js/uso.js` (níveis pessoal e prefeitura, mais o padrão de fábrica do
   diretor de unidade em cartões), `js/modulos.js` com os jeitos prontos, `js/boas-vindas.js`,
   `js/tela-inicio.js`, `body.modo-cartoes`, menu com "Mais funções", as portas da demonstração ("Ver o primeiro acesso"
   no menu ⋯, a caixa na tela de entrada, `?boasvindas=1`, "Voltar ao padrão"), `?jeito=` e refazer em Minha
   conta. Testes.
2. **Modo Lista, leitura e linguagem.** Modo Lista ("Hoje") e `itensHoje`; o diretor de unidade passa ao jeito
   `executo` em lista. Letra (`zoom` nos contêineres, levantamento do que se posiciona por coordenada,
   `--escala-pino`), contraste reforçado, alvos de 48 px, "Explicar os termos" com o glossário, revisão das
   telas mais usadas por esse público (Demandas, Para fazer hoje, detalhe do alerta). Mapa montado só quando
   pedido fora do modo Mapa.
3. **Configurar por outros e chegar até a pessoa.** Níveis perfil e pasta, aba "Jeito de usar" em Personalizar,
   "Preparar para alguém", resumo do dia por e-mail ou WhatsApp simulado, permissões `uso.*`, auditoria,
   sugestão da Maia.

## Fora desta spec

- **Portal do servidor e portal do cidadão.** Já são simples. A escala de letra e o contraste podem ir para lá
  depois, reaproveitando os atributos de `html`.
- **Migrar o CSS de `px` para `rem`.** Seria o caminho limpo para a letra, mas toca todo o CSS.
- **Modo de leitura em voz alta** e navegação por voz.
- **Cartões arrastáveis na tela inicial.** A ordem é a do primeiro acesso; reordenar é refazer o passo 1.
- **Outras ideias levantadas e deixadas para depois:** confirmar antes de toda ação e Desfazer mais longo;
  balão de explicação na primeira visita a cada tela; Maia como tela inicial, com respostas em áudio; densidade
  compacta para quem usa muito; menos movimento (`prefers-reduced-motion`); gravidade sempre com texto e forma,
  sem depender só da cor.

## Decidido depois da primeira leitura (18/11/2026)

- **Demonstração:** o fluxo precisa poder ser mostrado. Não abre sozinho sem login, mas tem porta própria (menu
  ⋯ "Ver o primeiro acesso", a caixa na tela de entrada e `?boasvindas=1`), com "Voltar ao padrão" no fim
  (decisão 9).
- **Diretor de unidade:** abre em cartões de fábrica (`GC.USO_FABRICA_NIVEL`), já na fase 1. Na fase 2, quando o
  modo Lista existir, passa a abrir em lista (jeito `executo`).
- **"Precisam de você" do gestor geral:** só se ele escolher. Vem marcado nos sugeridos, mas não é forçado.

## Arquivos compartilhados que esta frente toca

- `index.html`: tags de `js/uso.js`, `js/modulos.js`, `js/boas-vindas.js`, `js/tela-inicio.js` e dos CSS; o
  contêiner `#inicio`.
- `js/app.js`: aplicar `body.modo-cartoes` e a rota inicial (mudança pequena, num commit separado).
- `js/app/telas.js`: rota `inicio`, expandir forçado e o "← Início".
- `js/dashboard.js` / `GC.menuDoPerfil` (`js/perfil.js`): menu com os escolhidos no topo e "Mais funções".
- `js/app/cabecalho.js`: item "Ver o primeiro acesso" no menu ⋯ da demonstração.
- `js/tela-entrar.js`: a caixa "Mostrar o primeiro acesso ao entrar".
- Widgets com contagem dentro do `GC.conteudoWidget`: a contagem sai para o arquivo do domínio, para o cartão
  usar a mesma (fase 1, um commit por domínio).
- `js/tela-usuarios.js`: "Preparar o jeito de usar" (fase 3).
- `identidade-visual/tokens.css`: tokens do contraste reforçado (fase 2).
- `js/permissoes.js`: chaves `uso.*` (fase 3).

Antes de começar: o merge em andamento em `versao-davi` tem conflitos em `index.html`, `js/app/telas.js`,
`js/app/doca.js` e `js/permissoes.js`, que esta frente também toca. Resolver o merge primeiro.
