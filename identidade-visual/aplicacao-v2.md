# Aplicação da identidade v2 em quatro telas

1º/12/2026. Mostra como a v2 ([`proposta-v2.md`](proposta-v2.md), [`manual-v2/`](manual-v2/index.html)) entra em quatro
partes centrais do painel:

1. Personalização.
2. Linha do tempo com comparação de datas.
3. Cruzamento de dados.
4. Mapa com o painel de filtros e camadas.

A meta é ficar perto das 11 referências do cliente, sem largar o que o produto já faz.

**Protótipos (funcionam):** [`docs/propostas/v2/`](../docs/propostas/v2/index.html)

- `mapa.html`
- `linha-do-tempo.html`
- `cruzamento.html`
- `personalizacao.html`
- `index.html`, que leva a todas.

Todas usam `base.css` e `base.js`: tokens, casca, ícones, a cidade em SVG e utilidades. O seletor de clima no alto
vale para todas e fica guardado entre as páginas.

## 1. O que vem das referências, tela por tela

| Traço das referências | Mapa | Linha do tempo | Cruzamento | Personalização |
|---|---|---|---|---|
| Painel lateral escuro com filtros em pílula (ref. imobiliária) | **Painel de filtros e camadas** | – | – | – |
| Mapa liso com anéis no ponto (ref. servidores) | Pinos com anel de situação, foco com três anéis | Mapas A e B | Mapa por grupo | – |
| Ficha de detalhe à direita com tabela de itens (ref. servidores) | **Ficha do pino** | – | Ficha do bairro | – |
| Cartões em fila embaixo do mapa (ref. imobiliária) | **"Na tela agora"** | – | – | – |
| Números grandes em placa pastel com botão no recorte (ref. Aether) | Números do topo | **Antes → agora** | Ficha do bairro | Prévia |
| Barra hachurada e dica preta em pílula (refs. Aether e Sales) | Bairros previstos | Curva do dia, previsto | – | Prévia |
| Arco ou fileira de segmentos (ref. Sales) | – | – | **Medidor da relação** | – |
| Barras em "tiques" e cartão escuro (ref. Skymetrics) | Painel escuro | – | – | – |
| Controle segmentado com indicador que desliza (todas) | Agora / +6 h / +24 h | Modos e vistas | – | Abas, nível, tema |
| Cartões de opção com ilustração e "+" tracejado (ref. de notas) | – | – | – | **Modelos, modos, logo** |
| Assistente em balão de conversa (refs. casal e SETO) | Maia na ficha | Maia resume | Maia lê a relação | **Prévia da assistente** |
| Claro/escuro em pílula no topo (ref. de notas) | – | – | – | Tema |

Ficou de fora de propósito:

- Ilustração cartoon e objeto 3D.
- Foto de pessoas no painel.
- Selo "PRO".
- Cor de gravidade usada como enfeite.

## 2. Mapa: o painel de filtros e camadas

**Hoje:**

- Filtros (urgência, recorte, secretarias, bairros) e o painel Camadas são duas coisas separadas.
- As camadas vêm em grupos (`ML.GRUPOS_CAMADAS`), com "Ligar o grupo", "Só o que pede atenção" e a legenda à parte.
- A visualização salva filtros, widgets e camadas.

**Na v2:**

- **Um painel só, escuro, à esquerda**, como na referência imobiliária. De cima para baixo:
  - visualização (com o ponto "alterada"), busca;
  - **Ocorrências:** três placas de urgência que filtram e contam, situação em pílulas, secretarias em pílulas;
  - **Camadas:** por grupo, cada uma com ícone em círculo, quantos pinos tem, quantos pedem atenção e a chave;
  - no pé: "Só o que pede atenção", "Limpar tudo" e "Salvar visualização".
  - O painel recolhe (seta) e vira o botão "Filtros e camadas", com o número de filtros ligados.
- **Filtros ativos sobre o mapa**, em pílulas pretas (camadas em branco), cada uma com ×, mais "Limpar". Responde
  "por que estou vendo isto?" sem abrir o painel.
- **Números do topo** em placas pastel (abertas, fora do prazo), contando a cada filtro.
- **Agora / +6 h / +24 h**: o mapa pinta com hachura os bairros previstos e voa até o pior. É a previsão dentro do mapa.
- **"Na tela agora"**: uma fila de cartões embaixo, como na referência imobiliária, com o que pede mais primeiro.
  Passar o mouse num cartão acende o pino; clicar abre a ficha.
- **Ficha à direita** (referência de servidores):
  - tipo, nome, bairro;
  - o número grande (uso do prazo ou ocupação) com barra;
  - a tabela de atributos;
  - a Maia com o que vem;
  - os botões "Passar demanda" e "Abrir".
- **Pinos redondos** com anel na cor da situação (em dia, atenção, crítico). Ocorrência é a bolinha cheia na cor da
  urgência. Só o crítico fora do prazo pulsa.

**Movimento e interação:**

- **Abertura:** os bairros sobem do centro com mola e os pinos entram em cascata.
- **Ligar uma camada:** os pinos dela nascem um a um.
- **Passar o mouse numa camada do painel:** as outras esmaecem.
- **Navegação:** o mapa arrasta e aproxima com a rodinha, e voa até o pino escolhido.
- **Ficha e cartões:** a ficha entra deslizando e o cartão do pino sobe na fila.

**No código:** o painel junta o que hoje está em `js/app/camadas.js` e `js/filtros.js`. As regras continuam as de
`js/mapa-logica.js` (situações, "só o que pede atenção", grupos). A fila de cartões é nova e lê os mesmos pinos de
`ctx.pinosDeCamada()`. A previsão por bairro sai de `GC.sinaisMaia`. Nada sobre o MapLibre: painel, fila, ficha e
pílulas são HTML por cima, como os widgets fixados.

## 3. Linha do tempo: comparar datas

**Hoje:** `#/tempo` tem Acompanhar (curva do dia, marcos, "O dia em 20 segundos") e Comparar (seletor de
períodos, atalhos, filtro por secretaria e bairro, "O que mais mudou" e as vistas Dois mapas, Onde mudou, Tabela e
Curvas).

**Na v2:**

- **Os dois períodos viram duas pílulas grandes, A e B.**
  - A, "antes", tem a letra em tinta; B, "agora", tem a letra na cor do clima.
  - Cada uma abre a grade de meses numa folha. O mês do outro período aparece contornado.
  - Entre as duas, o botão de inverter gira 180°.
  - Os atalhos ("Este mês × anterior", "Nov × Nov de 2025", "Temporada de chuva") e o recorte por secretaria ficam
    ao lado, em pílulas.
- **Antes → agora** em quatro placas pastel: o valor de A riscado, a seta, o de B grande contando, a mudança em
  pílula e um mini gráfico. A placa é **menta quando melhorou e pêssego quando piorou**, já ajustado ao sentido do
  indicador (menos ocorrências é bom, mais satisfação é bom).
- **As quatro vistas continuam**, num controle segmentado:
  - **Dois mapas:** um mapa só, com uma **cortina** que se arrasta entre A e B. Ao abrir, ela passa sozinha de um
    lado ao outro uma vez, para ensinar o gesto. Também anda pelas setas do teclado.
  - **Onde mudou:** verde onde melhorou, coral onde piorou, com o percentual escrito no bairro.
  - **Tabela:** ordena pelo título, com uma barra divergente da mudança.
  - **Curvas:** A tracejada em cinza, B cheia na cor do clima. A linha se desenha ao entrar e a dica preta segue o
    mouse dia a dia.
- **"O que mais mudou"**:
  - lista numerada com barras que crescem;
  - passar o mouse num bairro acende o bairro em todos os mapas;
  - embaixo, a Maia resume em uma frase e oferece "Montar o relatório".
- **Acompanhar o dia:**
  - hora grande, abertas naquela hora e a pílula "↓ 14 do comum";
  - a curva do dia, com o passado sólido e o depois de agora hachurado;
  - os marcos em pílulas e a linha tracejada do comum;
  - a régua (arrastar ou ▶, o dia em 20 s), o mini mapa e o que aconteceu entrando como notícia.

**No código:**

- A lógica não muda: `GC.tempoCidade`, `GC.compararPeriodos`, os limites de `GC.MAX_DIAS_COMPARAR` e a escala fixa
  `GC.LIMITES_BAIRRO_TEMPO`.
- Muda a casca de `js/tela-tempo.js` e o CSS (`css/tempo.css`).
- A cortina é nova e substitui os dois mapas lado a lado. Em tela estreita, eles podem continuar lado a lado.

## 4. Cruzamento de dados

**Hoje:**

- `#/cruzamento/<a>/<b>` cruza dois indicadores por bairro (`js/cruzamento.js`).
- Os bairros se dividem em grupos pelas medianas e a relação é medida por Spearman.
- A tela mostra a dispersão, o mapa por grupo, a ficha do bairro, "Por onde começar", a evolução e a Maia.

**Na v2:**

- **A × B em duas pílulas grandes**, com ícone e unidade, e um botão redondo de trocar os eixos entre elas.
  - Cada pílula abre uma lista com busca, agrupada por área.
  - Embaixo, os pares que a Maia sugere viram atalhos em pílula.
- **A frase vem antes do gráfico:**
  - "Relação **forte**: sobem juntos.", em letra grande;
  - um medidor de 21 segmentos de −1 a +1 (como o arco da ref. Sales, deitado), que acende a partir do meio;
  - a Maia lê o resultado, com os bairros e as ações ("Passar demanda aos N bairros", "Transformar em alerta");
  - o aviso "andar junto não quer dizer que um causa o outro".
- **Dispersão:**
  - os quatro quadrantes em placas pastel com o nome do grupo ("Piores nos dois", "Só no A", "Só no B", "Bem nos dois");
  - as medianas tracejadas e os pontos na cor do grupo;
  - ao trocar um indicador, **os pontos correm para o lugar novo**; na abertura, nascem do centro e se espalham;
  - a legenda dos grupos mostra quantos bairros há em cada um e filtra: clicar num grupo esmaece os outros no gráfico
    e no mapa.
- **Mapa por grupo** ao lado, ligado ao gráfico: passar o mouse num ponto acende o bairro, e o contrário também.
- **"Por onde começar"**: os 5 mais altos nos dois, com duas barrinhas (A e B). Clicar abre a ficha do bairro, com
  os dois números em placas e a mediana.
- **Ao longo do ano**: as duas linhas em índice, desenhando-se.

**No código:**

- O motor não muda: `GC.cruzamento`, os indicadores e a regra de "mesma fonte da tela".
- Muda a casca (`js/tela-cruzamento.js`, `css/cruzamento.css`).
- As cores dos grupos passam a ser placas pastel, e `ML.GRUPOS` em `js/mapa-logica.js` acompanha, para o mapa principal
  pintar igual.

## 5. Personalização

**Hoje:**

- `#/personalizar` (aparência) e `#/jeito` (jeito de usar).
- Níveis: só para mim, secretaria, padrão de todos.
- Alvo: painel ou Portal do Cidadão.
- Opções: modelos, cores avançadas, letra dos títulos, assistente (nome, ela/ele, forma, cor, foto), entrada, nome e
  logo, slogan.
- Prévia com vistas.

**Na v2:**

- **Duas abas em pílula, por quem a mudança atinge** (mudou em 2/12; antes eram Aparência, Jeito de usar e Portal do
  Cidadão):
  - **Para mim**: o tema deste aparelho, o fundo que sente a cidade e todo o jeito de usar da pessoa. Sem "Vale para".
  - **Prefeitura** (ou **Secretaria**, para quem só muda a pasta), em partes: Marca e assistente, Portal do Cidadão
    (com o atendimento) e Jeito de usar (os padrões por pasta, perfil e todos).
  - Com a v2, a pessoa não escolhe mais cores: elas são da Prefeitura. A Noite sai da lista de modelos, porque o
    escuro é o tema de cada um.
- **"Vale para"** é um controle segmentado, só onde há mais de um alvo (nos padrões do jeito de usar: pasta, perfil,
  todos), com a frase de quem vê logo embaixo.
  O botão de aplicar muda junto ("Aplicar para a Secretaria").
- **Prévia ao vivo e presa ao rolar**:
  - um mini painel no palco, que muda na hora a cada escolha, com um pulinho;
  - Painel, Celular ou Entrada;
  - **"Segure para ver como está hoje"** mostra o que vale agora enquanto o botão está apertado.
- **Modelos** em cartões com miniatura (ref. de notas): Atlas, Sóbrio, Vivo e Noite.
- **Cor da Prefeitura** em bolinhas mais uma livre, para o trilho, os botões principais e a entrada.
  - Logo abaixo, a trava explica o que não muda: **clima e urgência têm cor fixa**, porque dizem estado.
  - O logotipo fica com as cores dele.
- **Tema** (claro, escuro, automático) e **"Fundo que sente a cidade"**: dá para desligar o palco que muda com o
  clima, para quem prefere um fundo fixo.
- **Cantos** (discretos, redondos, bem redondos) e **letra dos títulos** em cartões "Aa". O texto e os números não
  mudam de letra.
- **Assistente:**
  - nome, ela/ele e cor, com a conversa de exemplo ao lado mudando junto;
  - o nome troca em toda a prévia ("Pergunte à …", "… vê chegando").
- **Nome e logo:** campos e uma área tracejada para arrastar o logo (o "+" tracejado da ref. de notas). O logo
  aparece na prévia na hora.
- **Jeito de usar:**
  - como o painel abre: Início em cartões, Mapa ou Lista do dia, em cartões ilustrados;
  - leitura: tamanho da letra (que já muda a prévia), movimento completo ou calmo, explicar termos;
  - abrir o mapa na Ronda;
  - **blocos do Início**, que se arrastam para mudar a ordem e se ligam e desligam.
- **Barra de aplicar**: uma pílula preta que sobe só quando há mudança, com o número de mudanças, "Descartar" e
  "Aplicar". Depois, o aviso "Aplicado · Desfazer".

**No código:**

- Ficam como estão `GC.personalizacao` (níveis e trava), `GC.usoPainel` (jeito de usar) e
  `GC.normalizarAssistente`.
- O que é novo:
  - a "cor da Prefeitura" vira a variável que pinta o trilho e o botão principal;
  - "Fundo que sente a cidade" é um campo novo;
  - os modelos passam a ser os quatro da v2;
  - a "Personalização avançada" com cada cor some, porque a v2 tem menos cores para mexer.

## 6. Listas, cartões e tabelas: plano de governo, central de alertas e gabinete de crise

Protótipos: [`plano.html`](../docs/propostas/v2/plano.html), [`alertas.html`](../docs/propostas/v2/alertas.html) e
[`gabinete.html`](../docs/propostas/v2/gabinete.html). Cada um tem o controle **"Mostrar como"**, para comparar as
formas com os mesmos dados. As três usam as mesmas peças (`colecoes.css`): tabela, cartão, lista, quadro, folha de
detalhe à direita, barra de ações em lote e placar que filtra.

### A regra geral

| Forma | Quando usar | Como é na v2 |
|---|---|---|
| **Cartão** | Olhar de relance, poucos itens, quem decide (prefeita), celular e telão | Branco, canto 24, um número grande, barra ou anel, situação em pílula e a seta ↗ no canto |
| **Lista** | Uma linha por item, agrupada, para quem acompanha a própria parte (secretário) | Linha em pílula com marcador à esquerda, título e uma linha de apoio; à direita, a barra e o número |
| **Tabela** | Comparar, ordenar, agir em lote e exportar (chefe de gabinete, operação) | Cabeçalho fixo que ordena, linha que acende no mouse, caixa de seleção redonda, barra de ações em lote preta embaixo |
| **Quadro** | Fluxo de trabalho com etapas, em que arrastar faz a coisa andar | Colunas em cinza claro, cartões que se arrastam, número de cada coluna; arrastar avisa com "Desfazer" |

O que vale nas quatro:

- **Detalhe sempre na folha à direita**, sem sair da tela. O Esc fecha a folha e devolve o foco para onde estava.
- **A escolha de forma fica guardada por pessoa e por tela.** É o mesmo `GC.usoPainel` do Jeito de usar.
- **Gravidade e situação em bolinha mais palavra.** Nunca uma faixa de cor colorindo a linha inteira.
- **Prazo como barra ou contagem regressiva:** "vence em 25 min", "fora há 20 min". Nunca como hora solta.
- **A previsão da Maia entra na própria linha**, como uma pílula violeta ou uma hachura na barra.

### Plano de governo

- **Topo:**
  - os quatro **eixos** em placas pastel, cada um com um anel do progresso, a marca do esperado, uma bolinha por
    compromisso (cor da situação) e a verba do eixo; clicar num eixo filtra;
  - embaixo, o **placar** (No ritmo, Pedem atenção, Fora do ritmo, Concluídos), que também filtra.
- **Agrupar:** por eixo, situação ou prazo. A previsão ("chega a 68%") aparece como hachura na barra e se liga e
  desliga.
- **Folha do compromisso:** o número grande, a trajetória (sólido até hoje, faixa hachurada até o prazo, linha da
  meta) e a Maia dizendo quanto precisa andar por mês.
- **Recomendação:** cartões como padrão para a visão da cidade, lista para o secretário e tabela no relatório e no
  modo resumido.

### Central de alertas

- **Topo:**
  - abas Pendentes, Cobranças e Todos, com os números;
  - "Desde a sua última visita" em pílulas;
  - a **faixa da Maia** com a previsão do dia ("+6 até as 18h, 4 vão estourar antes das 14h");
  - os **casos recorrentes** em cartões pêssego que filtram.
- **Tabela (padrão):**
  - urgência, ocorrência (com "recorrente" e "+N relacionadas"), secretaria, prazo de atendimento em barra, equipe,
    relatos e um menu ⋯;
  - as relacionadas vêm embaixo da mais antiga, recuadas;
  - selecionar abre a **barra de lote**: Cobrar, Priorizar, Passar demanda, Juntar;
  - a pílula "vai estourar" é a previsão.
- **Cartões:** um anel do prazo usado no canto, para o celular e o telão.
- **Quadro:** colunas por equipe (Sem equipe, A caminho, No local, Resolvida). Arrastar muda a situação, com
  "Desfazer". É a visão da secretaria.
- **Folha:** os dois prazos (pôr equipe e resolver), a Maia, as relacionadas com "Juntar", o histórico e as ações.

### Gabinete de crise

- **Clima fixo:** a sala é sempre "tensa", com o palco coral e a respiração curta.
- **Faixa escura no topo:**
  - nível da crise e título;
  - modelo usado, quem convocou e as pastas;
  - quem está na sala, o **relógio** correndo, "Comunicado" e "Encerrar a sala".
- **Placar:**
  - famílias na área de risco;
  - demandas feitas, em barra;
  - questões sem resposta;
  - **próxima chuva forte** com a previsão hachurada.
- **Demandas:** **quadro** como padrão (A fazer, Em andamento, Feita), com responsável em avatar e prazo em contagem
  regressiva. "Por secretaria" (lista agrupada) serve ao secretário; a tabela, ao relatório depois da crise.
- **Ao lado:**
  - **questões da sala**, com a resposta ou "sem resposta · vence em 20 min · Cobrar";
  - mapa da área de risco com as equipes e o abrigo;
  - **comunicado** com os canais e o número de inscritos;
  - **registro ao vivo**, em que cada novidade entra em cima.

## 7. O que vale para todas as telas

- **Clima no alto:** o palco, o ponto "ao vivo" e os destaques mudam juntos (Tranquila, Normal, Tensa).
- **Previsão com a mesma cara em todo lugar:** sólido é o que aconteceu, hachura é o previsto, e a pílula preta
  "em 6 h" diz quando.
- **Botão principal:** tinta com a seta num círculo, que gira; um por bloco.
- **Ícone sozinho:** sempre num círculo de 44 px, com nome acessível.
- **Entrada:** a moldura sobe do desfoque, os blocos entram em cascata e os números contam.
- **Reduzir movimento:** tudo para.

## 8. Pontos para decidir com o cliente

1. **Painel do mapa escuro.** Ele dá o contraste da referência e separa controle de dado, mas é a única área escura
   grande no modo claro. A alternativa é o mesmo painel em branco.
2. **A cortina substitui os dois mapas lado a lado?** A proposta deixa os dois: cortina no computador, lado a lado
   no celular.
3. **Cores dos grupos do cruzamento em pastel.** Ficam mais leves, mas o "Piores nos dois" perde força no mapa
   principal. Proposta: pastel na tela de cruzamento e cor cheia como camada do mapa.
4. **Menos ajuste fino de cor na personalização.** A prefeitura escolhe uma cor e um modelo, não cada token. Isso
   protege a leitura do clima e da urgência, mas tira a "Personalização avançada" de hoje.
5. **Forma padrão de cada tela** (seção 6): cartões no plano, tabela na Central, quadro no gabinete. A escolha fica
   por pessoa.
