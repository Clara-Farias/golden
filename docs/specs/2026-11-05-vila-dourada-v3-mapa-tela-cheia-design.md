# Vila Dourada — v3 · Mapa em tela cheia · Design

Data: 2026-11-05 · Branch: `v3-mapa-tela-cheia` · Base: v2 (tudo continua valendo, salvo o que esta spec muda).

## Intenção

O mapa vira o palco: ocupa a janela inteira e **nunca sai de cena**. Todo o resto flutua sobre ele em
superfícies de vidro, abre em gavetas pela direita ou sobe de baixo ao rolar. Resolve os problemas da
análise de UI/UX de 2026-11-05: mapa perdendo altura para os blocos, gaveta espremida, sobreposições e
layout sem resposta a telas menores.

## Decisões tomadas com o usuário

1. **Rolagem × zoom — combinar:** a rodinha rola a página; **Ctrl + rodinha** (ou pinça no trackpad) dá zoom.
   Ao rolar, o mapa encolhe até uma **faixa fixa de 35 % da altura** no topo e o dashboard sobe por baixo.
   Uma barra "▾ Indicadores e widgets" na base do mapa mostra que há conteúdo abaixo.
2. **Vidro:** fundo branco a **80 %** + desfoque (14 px) + borda fina. Sem `backdrop-filter`, fica branco sólido.
3. **Tudo que é painel lateral é gaveta** pela direita, **uma por vez**, abrindo por cima do mapa (sem empurrá-lo):
   Filtros, Widgets, Visualizações, Copiloto e Detalhes do alerta.
4. **Visualizações:** um conjunto salvo de **filtros + widgets**. Trocar de visualização é o atalho rápido
   no mapa (chips sob o cabeçalho), sem abrir gaveta. Há visualizações prontas (fixas) e as do prefeito
   (salvas no navegador). Quando o estado atual difere da visualização escolhida, aparece "alterada · Salvar".
   Criar, renomear, sobrescrever e excluir ficam na gaveta Visualizações.
5. **Widgets configuráveis** numa gaveta: quais aparecem no dashboard de baixo, em que ordem, e quais
   secretarias o widget de pulso mostra.
6. **Telas sem mapa** (Relatórios, Alertas, Dados, Secretarias, Secretaria) abrem **num painel sobre o mapa
   esmaecido**, com "✕ Voltar ao mapa" (e Esc). O mapa continua lá atrás: nunca se sai dele.

## Layout

- **Palco** (`position: fixed`, altura variável): o mapa e os elementos flutuantes.
  - Esquerda: menu em trilho flutuante (só ícones; ☰ expande por cima do mapa).
  - Topo: cabeçalho de vidro — nome, números-chave (clicáveis = filtro) e os botões das gavetas
    (Filtros com contador, Widgets, Copiloto com não lidas, Tour).
  - Abaixo do cabeçalho: chips das **visualizações** e chips dos **filtros ativos** (cada um com ✕, + "Limpar").
  - Base: faixa "Precisam da sua atenção" (recolhível) e, à direita, **legenda** recolhida, que também filtra
    (clicar numa gravidade ou num tipo liga/desliga o filtro).
  - Modo **compacto** (palco < 60 % da altura): somem a faixa de atenção e a legenda.
- **Dashboard** (fluxo normal da página, começa logo abaixo do mapa): os widgets ligados.
- **Painel de tela** (`#sobre`): fixo, centralizado, por cima do mapa esmaecido; rola por dentro.
- O enquadramento do mapa desconta o espaço dos elementos flutuantes (o pino nunca fica escondido).

## Filtros (um estado só, alimenta mapa, cartões, legenda, números e dashboard)

Situação (todas · só críticas · prazo estourado · em atendimento), gravidade (multi), secretarias (multi) e
bairro (um). Contador ao vivo de ocorrências no mapa; aplicam na hora (sem botão "Aplicar").

## Widgets (dashboard)

`numeros` (números-chave grandes), `pulsos` (pulso das secretarias), `desempenho` (desempenho 30 dias),
`satisfacao` (satisfação por bairro).

## Não-objetivos

Backend e persistência no servidor (as visualizações ficam no `localStorage`), compartilhar visualização
por link, arrastar widgets, layout de celular dedicado (só garantir que nada quebre).

## Revisão de UI/UX (2026-11-05, tarde)

- **Agrupamento de pinos:** uma fonte só com todas as gravidades. Pinos próximos viram um círculo com o total,
  na cor da pior gravidade e com um anel proporcional (crítica/alta/média); clicar (ou Enter) aproxima.
- **Alertas viram gaveta pela direita** (botão "Alertas" no cabeçalho, com contador, e o sino do menu). Abas
  "Precisam de você" (exceções) e "Todos ativos" (do mais urgente ao menos). O item abre o detalhe com
  "← Alertas". A Central completa (tabela e regras) fica no rodapé da gaveta. A faixa sobre o mapa saiu.
- Regra do alerta em linguagem simples; a expressão técnica fica em "Ver regra técnica".
- Mapa encolhido (rolagem): só mapa e cabeçalho, margem mínima e meio nível a mais de zoom.
- Aviso discreto de ocorrência nova (clicável); contador do Copiloto na cor da IA.
- Relatório executivo: etiqueta das secretarias diz qual indicador mede; legenda das barras; dados detalhados abertos.
- Telas sobre o mapa escondem Filtros e Widgets; tooltip do mapa mais curto; nomes acessíveis nos pinos e grupos.

## Simplificação, etapa 1 (2026-11-05)

Objetivo: a tela inicial responde "o que precisa de mim agora?". De ~50 para ~15 elementos visíveis.

- **Cabeçalho:** nome + ponto "ao vivo" (a hora vai para o title), 3 números (críticas, prazo estourado, em
  atendimento; satisfação foi para o dashboard), Alertas, Copiloto e **⋯** (Configurar widgets, Tour, cidade da
  demonstração e a dica do atalho N).
- **Uma fileira sobre o mapa:** seletor de visualização ("Visualização: Cidade inteira ▾", lista suspensa com
  "Salvar e gerenciar…"), Filtros com contador, chips dos filtros ativos e, à direita, **Camadas** (painel com as
  6 camadas e contador das ligadas).
- **Menu com 5 itens:** Mapa, Alertas, Secretarias, Relatórios, Dados. Cada secretaria abre de dentro de Secretarias.
- **Mapa:** contorno dos bairros fino e contínuo; sem selo "em campo" no pino (fica o contorno azul); nomes de
  rua só a partir do zoom 14.
- Etapa 2 (a validar com usuários): um caminho só para filtrar e dashboard como tela própria (sem a rolagem
  que encolhe o mapa).

## Simplificação, etapa 2: um filtro só (2026-11-05)

- **Um lugar para filtrar:** a gaveta Filtros. No topo dela, a visualização (seletor com a lista e "Salvar e
  gerenciar…"); abaixo, situação, gravidade, secretarias e bairro. O botão Filtros mostra a visualização em uso
  ("Filtros · Cidade inteira", com • se alterada) e o contador de filtros ligados; os chips sobre o mapa mostram
  o estado e tiram um filtro de cada vez.
- **Atalhos que continuam** (mexem no mesmo filtro e aparecem como chip): os números do topo (Situação) e o
  clique num bairro do mapa (Bairro).
- **Deixaram de filtrar:** a legenda (só explica e conta o que está no mapa) e o widget de satisfação (só informa).
- O dashboard continua subindo ao rolar (decidido com o usuário em 2026-11-05).

## Revisão de UI/UX, rodada 2 (2026-11-05, noite)

Decidido com o usuário:

- **Doca na base do mapa:** "Resumo do dia" e "Indicadores e widgets" lado a lado; cada um abre só no clique
  (um por vez; Esc e clique fora fecham). O Resumo começa sempre recolhido (botão com o número de alertas) e abre
  acima da doca. **A rodinha do mouse não rola mais a página:** sobre o mapa ela dá zoom; o dashboard abre num
  painel que sobe da base (mapa vira faixa de 35 %), rola por dentro e tem "Voltar ao mapa". A doca fica pronta
  para outros painéis.
- **Clique num bairro só abre o painel dele** (e o destaca); não filtra. Filtrar é o botão "Filtrar o painel por
  este bairro" na gaveta (vira "Tirar o filtro do bairro").
- **Alertas saiu do menu** (porta única: o botão do cabeçalho). Menu com 6 itens.
- **Cidade inteira não liga Números-chave nem Desempenho** (repetem o cabeçalho e a tela Secretarias); seguem em
  Configurar widgets. O Pulso ganha o atalho "Ranking e detalhes na tela Secretarias".

Correções: o Resumo segue o mesmo recorte do mapa e dos Alertas (secretaria, bairro, número do topo) e diz
"N deles são críticos" (a conta é entre os que precisam de você, não todas as críticas abertas); o menu expandido
recolhe ao escolher um destino, ao clicar fora e no Esc; trocar de tela no celular fecha a gaveta aberta.

Rodada 2, legibilidade (aplicada a pedido do usuário):

- **Pinos:** raio de agrupamento 56 (era 44) e onda de prazo estourado mais curta (1,7×, era 2,4×): os grupos
  não se encostam no zoom da cidade nem cobrem o nome dos bairros.
- **Menos vermelho:** a frase de situação do alerta estourado fica em texto escuro; o selo e a barra continuam
  vermelhos. As decisões do Resumo quebram em duas linhas (título; bairro e prazo) em vez de reticências.
- **Escala tipográfica:** 8 tamanhos (12, 13, 14, 16, 18, 20, 24 e os números grandes), mínimo 12 px nos CSS e
  nos gráficos. Os rótulos do mapa (cartografia) ficaram como estavam.
- **Telas sem vazio:** Indicadores abre, em tela larga, com a ficha do primeiro fora da meta ("sugestão");
  Gabinete de crise sem gabinete mostra o gráfico da chuva prevista e as áreas de risco em observação.
- **Vocabulário:** a secretaria de Segurança chama-se "Secretaria de Segurança" (a Guarda Municipal segue como
  quem atende); "Limpeza Urbana" com a mesma grafia em todo lugar; gravidade sempre "Crítica/Alta/Média";
  códigos (SAU01…) só na ficha do indicador.
