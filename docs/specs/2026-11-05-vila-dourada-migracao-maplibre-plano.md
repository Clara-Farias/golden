# Vila Dourada — Migração do mapa: Leaflet → MapLibre GL · Plano

Data: 2026-11-05 · Base: v3 (`v3-mapa-tela-cheia`) · Protótipo de referência: `prototipos/mapa-maplibre.html`.

## Intenção

Trocar a biblioteca do mapa sem que o resto do app perceba. O ganho buscado é:
- **Fundo vetorial com a cara do produto:** sem nomes de cidades reais, nas cores do app.
- **Escala para dados reais:** com milhares de pontos, o agrupamento é feito em segundo plano.
- **Recursos que o Leaflet não tem:** inclinação, 3D e mapa de calor nativo.

O que o prefeito vê e faz no mapa continua igual.

## Decisão de arquitetura

**O contrato de `GC.criarMapa` não muda.** É o único ponto de contato: `app.js` chama 22 métodos do objeto
devolvido e ninguém fora de `js/map.js` usa `L`. A migração fica restrita a:

| Arquivo | Mudança |
|---|---|
| `js/map.js` | Reescrito sobre MapLibre (mesma API pública). |
| `js/mapa-logica.js` (novo) | Funções puras extraídas, testáveis em Node. |
| `js/app.js` | `GC.margensMapa` devolve formato neutro; checagem de `L` vira `maplibregl`. |
| `index.html` | Troca os scripts/CSS de Leaflet e plugins pelo MapLibre. |
| `css/styles.css`, `css/v3.css` | Seletores `.leaflet-*` → `.maplibregl-*` (11 regras). |
| `tests/mapa-logica.test.js` (novo) | Testes das funções puras. |

### Contrato a preservar (paridade)

`renderOcorrencias`, `focar`, `mostrarCamada`, `limparCamada`, `alternarConquistas`, `fecharPopup`,
`destacarBairro`, `mostrarAoLado`, `encerrarFoco`, `acender`, `ajustar`, `redimensionar`, `limparEVoltar`,
`temAlgoAberto`, `mostrarResolvida`, `visaoGeral`. Também os callbacks de `opcoes`: `aoAgir`, `legenda`,
`aoMudarCamada`, `aoSelecionarBairro`, `aoDetalhar` e `aoRolarSemCtrl`.

### Transição com chave

Durante a migração os dois motores coexistem.
- O Leaflet continua em `js/map.js` (`GC.criarMapa`).
- O MapLibre vai em `js/mapa-maplibre.js` (`GC.criarMapaMapLibre`), com a mesma API.
- **O padrão continua sendo o Leaflet.** `?mapa=maplibre` liga o novo. Sem WebGL, o app cai no Leaflet.

Isso permite comparar o comportamento a cada fase e desfazer sem reverter commits. Como o motor novo fica
incompleto até a fase 4, o app segue pronto para demonstração no padrão.

Ao fechar a paridade, o padrão passa a ser o MapLibre. Na fase 6, o Leaflet sai e `mapa-maplibre.js` vira
`map.js`.

> Ajustado na fase 1: a primeira versão deste plano renomeava o Leaflet e deixava o MapLibre como padrão
> desde o início.

## Fases

**Andamento:**
- **Migração concluída em 2026-11-05 (fases 0 a 6). O Leaflet saiu do projeto.**
- **Fase 6:**
  - `js/map.js` é o motor MapLibre, com `GC.criarMapa` e `GC.mapaDisponivel`.
  - Saíram:
    - os scripts e o CSS do Leaflet, `leaflet.markercluster` e `leaflet.heat`;
    - a chave `?mapa=`;
    - o `L.DomEvent` do `gaveta.js` (a gaveta fica fora de `#mapa`);
    - as regras `.leaflet-*`;
    - `margensLeaflet` e `zoomLeaflet`;
    - `prototipos/`.
  - Sem WebGL ou sem o CDN do MapLibre, o app mostra o aviso de mapa indisponível. Não há mais um segundo
    motor para cair.
  - `zoomMapLibre` fica: o contrato da IA (`mapa.foco.zoom`) segue na escala web clássica de 256 px.
- **Fase 5** conferida no Chrome headless, cada caso caindo no motor certo e com os pinos na tela:

  | Situação | Motor | Pinos e grupos |
  |---|---|---|
  | Padrão | MapLibre | 22 pinos e 1 grupo |
  | `?mapa=leaflet` | Leaflet | 22 pinos e 1 grupo |
  | Sem WebGL (`--disable-webgl`) | Leaflet | 22 pinos e 1 grupo |
  | CDN do MapLibre bloqueado | Leaflet | 22 pinos e 1 grupo |
  | Os dois CDNs bloqueados | aviso "Mapa indisponível" | — |
  | Provedor do fundo bloqueado | MapLibre com o estilo de reserva | 22 pinos e 1 grupo, nomes dos bairros visíveis |

  Também conferidos:
  - o tour inteiro (16 passos, sem erro);
  - a tecla N (o pino novo surge);
  - a tela de celular (390×844);
  - a regressão das fases 3 e 4 no padrão novo.
- **Decisões da fase 5:**
  - **Estilo de reserva:** antes, com o provedor do fundo fora (offline, firewall), o MapLibre não mostrava
    nada, nem bairros nem pinos. Agora, por erro do estilo ou após 8 s sem ele, sobe um fundo liso com tudo
    funcionando.
  - **Atribuição em tela estreita (< 640 px):** começa recolhida no ⓘ.
  - **`gaveta.js`:** a gaveta não fica dentro de `#mapa` (é irmã dele), então os eventos dela não chegam ao
    MapLibre. O `L.DomEvent` só serve ao Leaflet e sai na fase 6.
  - **Cache:** o servidor de desenvolvimento (`python -m http.server`) não manda cabeçalhos de cache, e o
    navegador pode servir JS antigo. Ao testar, recarregar sem cache (Ctrl+Shift+R).
- **Fase 4** conferida pelo mesmo roteiro nos dois motores, com resultado idêntico em cada etapa: calor e
  destaque pelo Copiloto, legenda ✕, "Limpar camada", conquistas e resolvida.
  - Mapa de calor calibrado lado a lado: intensidade 2, raio 55 px.
  - Bug evitado: as chaves do gradiente vêm fora de ordem no JS (`'1'` antes de `'0.2'`), e o MapLibre exige
    paradas crescentes. Daí `paradasCalor()`.
- **Fase 3** conferida com mouse de verdade num Chrome headless comandado pelo protocolo de depuração:
  resumo, popup, ação com o popup aberto, grupo que abre, bairro sob o pino não selecionado, realce de pino
  e de grupo, detalhes com o ponto ao lado da gaveta, "Ver no mapa" de ponto agrupado e fim do foco.
  Isso também cobriu o hover e o clique da fase 2.
- **Decisões da fase 3:**
  - HTML de pino, grupo, resumo e popup passou a ser compartilhado (`mapa-logica.js`), com o Leaflet usando
    o mesmo.
  - `clusterRadius` 40, calibrado lado a lado: no enquadramento inicial, os mesmos 22 pinos e 1 grupo do
    Leaflet.
  - O foco espera só as fontes dos pontos, não o fundo inteiro, para o popup abrir em cerca de 2 s em vez de
    cerca de 10 s.

Cada fase termina com o app funcionando, os testes (`node --test`) passando, nenhum erro no console e o
item correspondente da lista de paridade (abaixo) conferido no navegador.

### Fase 0 · Preparação (½ dia)
- Extrair para `js/mapa-logica.js` as funções puras:
  - montagem de GeoJSON (bairros, rótulos, ocorrências por gravidade, calor);
  - `assinatura` da ocorrência;
  - conversão de zoom (`zoomML = zoomLeaflet − 1`);
  - conversão de margens (`{ paddingTopLeft, paddingBottomRight }` → `{ top, right, bottom, left }`);
  - regras do tema do fundo (qual camada esconder ou recolorir).
- Fazer `GC.margensMapa` devolver o formato neutro `{ top, right, bottom, left }`. Cada motor converte o
  formato do seu lado.
- Testes unitários dessas funções, seguindo o padrão de `tests/helpers/carregar.js`.

### Fase 1 · Base do mapa (½ dia)
- Criar o `maplibregl.Map`:
  - estilo Positron com o tema "Vila Dourada" (já validado no protótipo);
  - controle de zoom no canto inferior direito;
  - atribuição compacta.
- Enquadramento: `fitBounds` com as margens convertidas e os mesmos tempos de animação.
  `zoomSnap: 0.25` não tem equivalente porque o zoom já é contínuo.
- Zoom com Ctrl + rodinha. **Recomendação:** manter o listener próprio e com isso a dica `aoRolarSemCtrl`.
  O `cooperativeGestures` nativo mostra um aviso em inglês que se sobrepõe à nossa dica.
- `ajustar` / `redimensionar` → `map.resize()`.

### Fase 2 · Bairros (½ dia)
- Fonte GeoJSON com `promoteId: 'id'` e `feature-state` para `hover`, `sel` e `destaque` (pintado pela IA).
- Contorno tracejado para os bairros normais e contínuo para o selecionado: duas camadas `line` com filtro,
  porque o tracejado não pode variar por feição.
- Rótulos permanentes: camada `symbol` com a fonte `Noto Sans Bold`.
- Clique → `aoSelecionarBairro`, ignorando cliques que vêm de pinos.

### Fase 3 · Ocorrências (1½ dia — a mais delicada)
- **Pinos em HTML** (`maplibregl.Marker`) com o mesmo HTML e as mesmas classes de hoje. O CSS do pino não muda.
- **Agrupamento por gravidade:** uma fonte com `cluster: true` por gravidade. `clusterProperties` soma os
  prazos estourados, para o grupo pulsar.
- **Ciclo de vida dos pinos:** sincronizar os marcadores no evento `render` (padrão do protótipo), com
  cache por id e por `cluster_id`.
  - `renderOcorrencias` faz o diff pela `assinatura` e chama `setData`.
  - A animação `surgir` aparece só em pinos novos depois da primeira renderização.
  - Pino que sai de um grupo é recriado e precisa reaplicar o realce (`acesa`).
- **Popup:** `Popup.setDOMContent` com os botões de ação.
  - O evento `close` substitui `popupclose`.
  - A flag `reabrindo` continua necessária quando o ícone muda.
- **Resumo ao passar o mouse:** um único `Popup` sem botão, com a classe `resumo-ponto`.
- **Grupo que esconde o ponto** (`acender`, `mostrarNoGrupo`): agora é assíncrono, via `getClusterLeaves`
  e `getClusterExpansionZoom`. Manter o `pedidoFoco` para descartar respostas atrasadas.
- `focar`:
  - voa até o ponto;
  - se ele continuar agrupado, usa `getClusterExpansionZoom` em vez de saltar para zoom fixo (o protótipo usa
    17, o que é provisório);
  - abre o popup no `idle`.
- `mostrarAoLado` → `map.panBy` com o mesmo cálculo de centro.

### Fase 4 · Camadas e extras (½ dia)
- Mapa de calor da IA: camada `heatmap` com o mesmo gradiente, abaixo dos rótulos.
- `foco.zoom` vindo de `ia-roteiro.js` passa pela conversão de zoom.
- Conquistas e "Resolvida" temporária: marcadores HTML, como hoje.
- Legenda, `limparEVoltar` e `temAlgoAberto`: o seletor `.leaflet-popup` passa a ser `.maplibregl-popup`.

### Fase 5 · CSS, tour e telas pequenas (½ dia)
- Portar as 11 regras `.leaflet-*`:
  - controles que fogem da gaveta;
  - modo `compacto`;
  - visual de vidro do zoom;
  - popup arredondado.
- Conferir o passo do tour que aponta para `#mapa` e o palco encolhendo a 35 % ao rolar.
- Fallback sem WebGL: se `maplibregl.supported()` for falso, mostrar `mapaOffline`, como já é feito quando `L`
  não existe.

### Fase 6 · Remoção (¼ dia)
- Remover `js/mapa-leaflet.js`, a chave `?mapa=`, os scripts e CSS do Leaflet, do markercluster e do
  `leaflet.heat`, e `prototipos/`.

**Total estimado:** cerca de 4 dias de desenvolvimento + ½ dia de conferência visual.

## Lista de paridade (conferir no navegador, Leaflet × MapLibre)

1. Abre enquadrando a cidade inteira, descontando menu, topo, chips, faixa de baixo e gaveta.
2. A rodinha rola a página. Ctrl + rodinha e pinça dão zoom. A dica aparece no máximo 3 vezes.
3. Bairro: realce ao passar o mouse; o clique seleciona e enquadra; um segundo clique ou "visão geral" volta.
4. Pinos com emoji, 🚧, pulsar (prazo estourado) e animação de surgir só nos novos.
5. Grupos não misturam gravidades, mostram o total e pulsam se esconderem um prazo estourado.
6. Mudar o status ou a gravidade atualiza o pino sem fechar o popup aberto. Trocar de gravidade troca de grupo.
7. O resumo ao passar o mouse aparece no pino e ao realçar pelo cartão.
8. Realçar pelo cartão acende o pino ou o grupo que o esconde, sem mexer no zoom.
9. "Ver no mapa" abre o grupo, centraliza e abre o popup. Clicar em outro cartão no meio cancela o anterior.
10. Os botões de ação do popup funcionam, e "Ver detalhes" abre a gaveta com o ponto à esquerda dela.
11. Fechar o popup encerra o foco e volta ao enquadramento inicial.
12. A IA aplica calor e destaque de bairros com legenda; o ✕ limpa e volta.
13. Conquistas ligam e desligam. "Resolvida" mostra o ✅ temporário.
14. Gaveta aberta: os controles do mapa se afastam dela. O modo compacto e o palco encolhido funcionam.
15. Desempenho: com 10 mil pontos a tela não trava (referência do protótipo: 738 ms sem travar contra
    2.958 ms travando).

## Decisões em aberto

1. **Provedor do fundo em produção.** O OpenFreeMap é gratuito e sem chave, mas não tem SLA. Para produção, as
   opções são:
   - MapTiler: pago, com SLA;
   - arquivo PMTiles da região hospedado por nós: custo de armazenamento e nenhuma dependência externa;
   - Azure Maps: o SDK é construído sobre MapLibre.
   Para demo, seguir com o OpenFreeMap.
2. ~~**Versão**~~ — **decidido na fase 1: `maplibre-gl@5.24.0`**, a última 5.x (abr/2026).
   - A 6.x (6.16.0 em nov/2026) é distribuída só como módulo ES (`maplibre-gl.mjs`, sem `<script>` clássico)
     e exige WebGL2.
   - Como o app carrega tudo por `<script>` com a global `GC`, que roda antes de qualquer módulo, adotar a 6.x
     é uma mudança à parte: migrar o carregamento do app para módulos ES.
   - Reavaliar depois da fase 6.
3. ~~**Aviso nativo do `cooperativeGestures`**~~ — **decidido na fase 1: a dica própria.**
   - Um listener de `wheel` em captura barra a rodinha sem Ctrl antes que ela chegue ao MapLibre, e chama
     `aoRolarSemCtrl`.
   - Com Ctrl, ou com pinça no trackpad, o zoom nativo do MapLibre cuida, sem o controle de ritmo manual do
     Leaflet.
4. **`js/gaveta.js`** usa `L.DomEvent` para isolar cliques e rolagem da gaveta. Na fase 6, sem o Leaflet, é
   preciso conferir se a gaveta fica dentro do contêiner do mapa e trocar por `stopPropagation`.

## Fora do escopo

Recursos novos que o MapLibre permite (prédios 3D, bairros em 3D por ocorrências, inclinação) ficam para
uma spec própria depois da paridade. Misturá-los com a migração dificulta saber se algo quebrou por causa da
troca ou por causa do recurso novo.

## Riscos

| Risco | Mitigação |
|---|---|
| Agrupamento assíncrono introduz condições de corrida no foco e no realce | Manter `pedidoFoco`; teste manual dos itens 8 e 9 com cliques rápidos |
| Zoom deslocado em 1 nível muda enquadramentos e o raio dos grupos | Conversão centralizada em `mapa-logica.js`; recalibrar `clusterRadius` olhando lado a lado |
| Pinos HTML não acompanham a inclinação | Irrelevante sem 3D; se o 3D vier, avaliar pinos como camada `symbol` |
| Sincronizar pinos a cada quadro custa caro com muitos pontos | Só refazer quando a fonte mudou ou no fim de cada zoom (`zoomend`); medir com a carga de 10 mil pontos |
| Máquinas sem WebGL (VDI, navegador corporativo antigo) | Fallback `mapaOffline` (Fase 5) |
