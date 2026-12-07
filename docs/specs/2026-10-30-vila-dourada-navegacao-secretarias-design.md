# Vila Dourada — Navegação por telas + páginas das secretarias · Design (entrega 1 de 3)

Data: 2026-10-30 · Branch: `v2` · Base: `docs/specs/2026-10-30-golden-city-v2-design.md` e `docs/specs/2026-10-30-vila-dourada-excecoes-design.md` (continuam valendo, salvo o que esta spec muda).

## Intenção

O usuário quer que o painel seja **o lugar central de informação do prefeito**, e para isso precisa de **várias telas**: relatórios, páginas de evolução por secretaria, central de alertas, dados. Hoje o menu lateral é um filtro de secretaria e o painel de Indicadores ocupa a esquerda, então não há onde pôr telas novas. Comparando com o protótipo de referência (`Downloads/vila-dourada-painel-da-cidade.html`), o que mais falta é a **evolução**: séries de 12 meses com meta e projeção, metas do plano de governo, orçamento por secretaria.

A força-tarefa foi dividida em 3 entregas, nesta ordem:
1. **(esta)** Navegação por telas + Painel reorganizado + páginas das secretarias + visão geral das secretarias.
2. Relatórios (executivo, secretaria, bairro, alertas · períodos · PDF/CSV).
3. Central de alertas (tabela + regras de monitoramento + "Transformar em alerta") e tela de Dados.

O layout das 5 telas foi aprovado pelo usuário em mockup (`.superpowers/brainstorm/11490-1793388116/content/layout.html` e `alertas-dados.html`).

## Objetivos (entrega 1)

1. **Menu lateral vira navegação entre telas.** Itens: 🗺 Painel, e o grupo **SECRETARIAS** com a visão geral e as 7 secretarias. Relatórios, Alertas e Dados entram no menu nas entregas 2 e 3.
2. **Painel reorganizado:**
   - o filtro de secretaria vira uma **barra de chips acima do mapa**, com o seletor de bairro ao lado;
   - o painel de Indicadores da esquerda **sai**, e no lugar entra uma **fileira de 7 cartões de pulso**, um por secretaria, com o número principal e a tendência;
   - clicar num cartão abre a página da secretaria.
3. **Página de cada secretaria:**
   - cabeçalho com status, orçamento e execução;
   - 4 indicadores;
   - **gráfico de 12 meses com linha de meta e 2 meses de projeção** (e, quando houver, o marco de uma ação);
   - **3 metas do plano de governo** com % de progresso, prazo e status;
   - **tabela de unidades**;
   - **alertas da pasta**;
   - botão "✨ Perguntar".
4. **Visão geral das secretarias:** recebe o que hoje é a aba "Desempenho · 30 dias":
   - os 3 números do mês;
   - "o que está ruim";
   - ranking das secretarias, em que clicar numa linha abre a página dela;
   - resolvidas recentemente.

## Não‑objetivos (desta entrega)

- Relatórios, exportação PDF/CSV, Central de alertas, regras de monitoramento, tela de Dados — entregas 2 e 3.
- Colorir bairros por indicador (o usuário já retirou isso antes).
- Camadas de equipamentos (UBS, escolas…) no mapa.
- Base de dados sintética de dezenas de milhares de linhas (vem na entrega 3, se for preciso). Aqui, os dados de evolução são **escritos à mão**, mas coerentes.
- Trocar as 7 áreas da cidade. As secretarias continuam as **nossas 7**: Infraestrutura, Defesa Civil, Saúde, Educação, Segurança, Mobilidade e Limpeza urbana. Assistência Social e Meio Ambiente, que aparecem no modelo, ficam de fora.

## Anti‑objetivos

- O mapa perder espaço por causa da fileira de cartões ou da barra de filtros.
- Números da página da secretaria que contradizem o resto. Exemplos de contradição:
  - o último mês da série diferente do cartão de pulso;
  - a tendência do cartão contrariando `tendencias`;
  - o % no prazo diferente do que a visão geral mostra;
  - os alertas da pasta diferentes dos pinos do mapa.
- Quebrar o que já funciona: exceções e ações do prefeito, gaveta, Copiloto que desenha no mapa, Esc em camadas, cidade andando sozinha, modo sem internet.
- Recarregar a página (F5) e cair numa tela diferente da que estava.

## Decisões tomadas com o usuário (vistas em mockup)

- **Menu lateral = navegação entre telas**, com um grupo "SECRETARIAS" listando as 7.
- **Filtros acima do mapa:** chips das secretarias (acumulativos, como hoje) e o seletor de bairro (como hoje, um por vez; também segue o clique no mapa).
- **Cartões de pulso no Painel**, um por secretaria, no lugar do painel de Indicadores.
- **Página da secretaria** com cabeçalho e orçamento, 4 indicadores, gráfico de 12 meses com meta, projeção e marco, metas do plano de governo, unidades e alertas da pasta.
- **O Copiloto continua à direita em todas as telas.**

## Dados (o que precisa existir no mock)

Para cada uma das 7 áreas, em `GC.data.secretarias[area]`:

- **Cabeçalho:**
  - `titular`: um cargo, por exemplo "Secretário(a) de Saúde"; nomes de pessoas não são relevantes;
  - `orcamento`: `{ dotacaoMi, executadoPct }`;
  - `status`: `em_dia | atencao | critico`.
- **`pulso`:** o cartão mostra **um nível e uma variação**, como no mockup (ex.: Saúde "Espera nas UBS · **71 min** · +9% no mês").
  - O **nível** é o último mês da `serie`.
  - A **variação** é o `valor` da entrada de `tendencias` daquela área. A Saúde tem duas entradas e usa "Tempo de espera nas UBS".
  - O cartão também mostra o período, "no mês" ou "no trimestre", tirado do rótulo da tendência.
- **`indicadores`:** 4 itens `{ rotulo, valor, variacao, bom }`. Um deles é o **% no prazo** vindo de `store.desempenho()`, e não fixo; os outros 3 são escritos à mão.
- **`serie`:**
  - `{ rotulo, unidade, meses: [12 valores], meta, projecao: [2 valores], marco?: { mes, texto } }`, de nov/2025 a out/2026;
  - **regra de coerência com `tendencias`:** a variação calculada pela série, no período da tendência, é igual a `tendencias.variacao` (com tolerância de 1).
    - Para indicadores em % (frequência, coleta no prazo), a variação é em **pontos percentuais** entre o último mês e o anterior.
    - Para os demais, é em **%** entre o último mês e o anterior. Quando o rótulo diz "trimestre", compara a soma dos últimos 3 meses com a dos 3 anteriores.
  - a série de Segurança estende `series.criminalidadeMensal`, mantendo os 6 meses que já existem (que terminam com uma leve alta em outubro, como o Copiloto já diz). Com eles, o trimestre dá cerca de **−9%**, então **a entrada de Segurança em `tendencias` passa de −12% para −9%**. É uma correção de coerência; nenhum teste nem resposta do Copiloto usa o −12%.
- **`metas`:** 3 itens `{ titulo, progressoPct, prazo, status: concluida | em_dia | atencao | critico }`.
- **`unidades`:** 3 a 6 linhas `{ nome, bairroId, metricas: [2 valores com rótulo], situacao }`. Na Saúde, as linhas e a lotação vêm de `series.lotacaoUbs`, que já existe.

Coerência: nada contradiz `historico30d`, `desempenho30d`, `tendencias`, `series` e `satisfacaoPorBairro`.

## Restrições

- Mesmas de sempre:
  - HTML + JS clássico (sem módulos ES), abre via `file://`;
  - Leaflet, leaflet.heat e Chart.js por CDN (o gráfico de 12 meses usa **Chart.js**, com uma lista em texto quando não há internet);
  - português do Brasil, estilo institucional claro.
- Testes com `node --test` para a lógica, cobrindo:
  - a coerência dos dados de evolução;
  - a montagem dos dados de cada página;
  - a navegação: rota → tela, rota inválida → Painel.

  O resto é verificado no navegador.
- Sem internet: todas as telas funcionam. O mapa mostra o aviso de hoje e os gráficos viram lista.

## Escolhas feitas pelo Claude — sujeitas a revisão

- **Rotas por hash** (`#/painel`, `#/secretarias`, `#/secretaria/saude`). Funcionam via `file://`, o F5 mantém a tela e o voltar do navegador funciona. Rota desconhecida vai para o Painel.
- **O Painel continua sendo a tela inicial.**
- **Filtros:**
  - os chips de secretaria só valem no Painel;
  - a página da secretaria mostra a cidade inteira daquela pasta;
  - a visão geral tem um **seletor de bairro próprio** ("📍 Bairro: todos ▾"), que **compartilha o mesmo bairro do Painel**: escolher num lugar vale no outro;
  - como hoje, o bairro não sobrevive ao F5.
- **O que acontece com a aba "Agora" de hoje:**
  - a pizza de ocorrências por secretaria some (os chips e os cartões substituem);
  - a "variação dos indicadores" vira a tendência dos cartões;
  - a "base de cada secretaria" (fonte e "atualizado há X min") vai para o cabeçalho da página da secretaria.
- **O Copiloto em outras telas:** ações que mexem no mapa (focar ocorrência, mostrar camada, ver no mapa) **levam ao Painel primeiro** e então agem. "✨ Perguntar" na página da secretaria manda ao Copiloto uma pergunta do roteiro daquela área (ex.: Saúde → "Como está a lotação das UBS?").
- **Alertas da pasta:** clicar abre a gaveta daquela ocorrência **no Painel**, porque a gaveta vive sobre o mapa.
- **O bloco "Precisam da sua atenção" fica só no Painel.**
- **Esc nas outras telas:** fecha a gaveta se estiver aberta. Não volta de tela, porque para isso existe o voltar do navegador.
- **Cartões de pulso:** clicar abre a página da secretaria. Para filtrar continuam os chips. A cor da tendência segue `positivo` de `tendencias`.
- **Status da secretaria:**
  - `critico` se ela tem ocorrência com prazo estourado agora, ou se está abaixo de 70% no prazo;
  - `atencao` se está abaixo de 85% no prazo ou tem meta crítica;
  - `em_dia` no resto.

  É calculado, não fixo.
- **Marco de ação na série:** só onde faz sentido (ex.: Saúde, "Lembretes por WhatsApp ativados" em jun/2026; Mobilidade, "Faixa exclusiva na Av. Dourada" em abr/2026).
- **Projeção:** 2 meses, tracejada, cor da IA, com legenda "projeção da IA".
- **Roteiro de apresentação** (arquivo local, fora do git) atualizado para a navegação nova.

## Deixado para quem for construir

- Os números exatos de séries, metas, orçamento e unidades, desde que respeitem as regras de coerência.
- Ícones, espaçamentos e responsividade fina.
- Estrutura interna do código: um módulo por tela, roteador simples, IA isolada atrás do contrato.
