# Vila Dourada · Mapa como ponto focal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na tela inicial o mapa vira o centro: menu, Copiloto, atenção, filtros e cartões das secretarias começam fechados; pinos se agrupam; a legenda mostra só o que está no mapa.

**Architecture:** Lógica sem DOM num arquivo novo `js/foco.js` (testado com `node --test` via `tests/helpers/carregar.js`). As telas existentes (`dashboard.js`, `decisao.js`, `chat.js`, `map.js`, `app.js`, `tour.js`) consomem essas funções. Agrupamento com `leaflet.markercluster`.

**Tech Stack:** HTML/CSS/JS vanilla (scripts clássicos, namespace `window.GC`), Leaflet 1.9.4, leaflet.markercluster 1.5.3, `node --test`.

**Spec:** `docs/specs/2026-11-04-vila-dourada-mapa-foco-design.md`

## Global Constraints

- Tudo começa fechado **a cada carregamento da página**; trocar de rota não fecha nada.
- `gc.chatRecolhido` e `gc.decisaoAberta` deixam de ser lidas e gravadas. A única preferência nova guardada é `gc.widgets` (ids de secretaria escolhidos).
- CDN com versão exata: `https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css` e `https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js` (depois do `leaflet.js`).
- Sem internet (`L` indefinido) o comportamento atual (`mapaOffline`) continua; se só o markercluster faltar, os pinos ficam sem grupo, sem erro.
- Textos em pt-BR, no tom do painel. Botões: `⚙ Filtros`, `▶ Tour`, `Limpar filtros`, `📊 Secretarias`, `✎ Escolher`.
- Repositório na `main`: **não commitar** (preferência do usuário). Os passos de "commit" viram "conferir `git status`".
- Rodar os testes com `node --test tests/*.test.js` (o glob é necessário no Windows).

## Review Focus

1. Ponto com prazo estourado dentro de um grupo: o grupo tem que pulsar e ter a cor da maior gravidade (teste em Task 1: `urgenciaGrupo`).
2. Focar num ponto agrupado (cartão de atenção, "Ver a mais atrasada", Alertas → ver no mapa): o grupo se abre e o popup/gaveta aparecem (verificação no navegador em Task 6).
3. Filtro ligado e bloco de atenção recolhido: o título mostra "(3 · 8 na cidade)" e bate com os cartões abertos (teste em Task 1: `tituloAtencao`).
4. Escolha de widgets corrompida ou com id que não existe mais em `localStorage`: mostra todas as secretarias, sem quebrar (teste em Task 1: `widgetsVisiveis`).
5. Esc com o painel de filtros aberto e a gaveta aberta: cada Esc fecha um nível, primeiro o painel de filtros (verificação no navegador em Task 4).

---

### Task 1: Funções puras em `js/foco.js`

**Files:**
- Create: `js/foco.js`
- Test: `tests/foco.test.js`
- Modify: `index.html` (incluir `<script src="js/foco.js"></script>` logo depois de `js/store.js`)

**Interfaces:**
- Consumes: `GC.data.areas`, `GC.estourada(o)` (de `js/store.js`).
- Produces:
  - `GC.resumoLegenda(lista) → { severidades: [{ chave: 'critica'|'alta'|'media', n }], tipos: [{ area, emoji, nome, n }], total }`. Só entra quem tem `n > 0`. Severidades na ordem crítica, alta, média. Tipos por `n` decrescente e, no empate, pela ordem de `GC.data.areas`.
  - `GC.contarFiltros(areas: string[], bairro: string|null) → number` = `areas.length + (bairro ? 1 : 0)`.
  - `GC.tituloAtencao(filtradas: number, cidade: number, temFiltro: boolean) → string`: `"(8)"`; com filtro e números diferentes, `"(3 · 8 na cidade)"`; com filtro e números iguais, `"(8)"`.
  - `GC.contarPiorando(pulsos) → number`: quantos têm `positivo === false`.
  - `GC.widgetsVisiveis(pulsos, escolhidos: string[]|null) → pulsos`: `null`, não-array ou nenhum id válido devolve todos; senão, só os escolhidos, na ordem de `pulsos`.
  - `GC.urgenciaGrupo(ocorrencias) → { severidade, pulsar }`: a maior gravidade; `pulsar` se alguma `GC.estourada(o) && !o.acaoPrefeito` (mesma regra de `icone()` em `map.js`).

- [ ] **Step 1: Write the failing tests** em `tests/foco.test.js`, carregando `carregar('data.js', 'data-alertas.js', 'store.js', 'foco.js')`:
  - `resumoLegenda conta só o que aparece`: com 2 críticas de saúde e 1 média de defesa_civil, `severidades` deep-equals `[{chave:'critica',n:2},{chave:'media',n:1}]`, `tipos[0].area === 'saude'`, `tipos[0].n === 2` e `total === 3`.
  - `resumoLegenda de lista vazia`: `{ severidades: [], tipos: [], total: 0 }`.
  - `contarFiltros`: `([], null) → 0`, `(['saude','educacao'], 'centro') → 3`.
  - `tituloAtencao`: `(8,8,false) → '(8)'`, `(3,8,true) → '(3 · 8 na cidade)'`, `(8,8,true) → '(8)'`, `(0,0,false) → '(0)'`.
  - `contarPiorando`: `[{positivo:true},{positivo:false},{positivo:false}] → 2`.
  - `widgetsVisiveis`: `null` → todos; `['saude']` → só saúde; `['nao_existe']` → todos; `'lixo'` → todos.
  - `urgenciaGrupo`: alta + média → `{severidade:'alta', pulsar:false}`; uma média estourada sem ação → `pulsar: true`; uma estourada com `acaoPrefeito: 'cobrar'` → `pulsar: false`. Monte a estourada com `status:'encaminhada'` e os campos que `GC.prazoRestanteMin` lê (ver `js/store.js`), com o relógio `GC.agora` controlado como em `tests/store.test.js`.
- [ ] **Step 2: Run** `node --test tests/foco.test.js` → FAIL (`GC.resumoLegenda is not a function`).
- [ ] **Step 3: Implement** as seis funções em `js/foco.js`, no padrão IIFE `(function (GC) { … })(window.GC = window.GC || {});`, com um comentário de cabeçalho dizendo para que serve o arquivo.
- [ ] **Step 4: Run** `node --test tests/*.test.js` → todos PASS.
- [ ] **Step 5:** `git status` mostra só os arquivos desta task (sem commit).

### Task 2: Menu lateral recolhível

**Files:**
- Modify: `js/dashboard.js` (bloco `// ---- menu de telas ----`), `js/app.js` (criação do dashboard), `css/styles.css` (`.app` linha ~34 e regras `.menu-*` ~624-630)

**Interfaces:**
- Produces: classe `menu-recolhido` em `.app`; `opcoes.aoRecolherMenu(recolhido: boolean)` em `GC.criarDashboard`; `dashboard.recolherMenu(valor: boolean)`.

- [ ] **Step 1:** Em `.menu-marca`, um botão `<button type="button" class="menu-alternar" aria-label="Expandir o menu" title="Expandir o menu">☰</button>` antes do logo. O clique alterna `menu-recolhido` em `document.querySelector('.app')`, atualiza `title`/`aria-label` ("Expandir o menu" / "Recolher o menu") e `aria-expanded`, e chama `aoRecolherMenu`. Ao criar, começa recolhido (`recolherMenu(true)`). Cada `.menu-item` ganha `title` com o nome, para ver o nome passando o mouse quando recolhido.
- [ ] **Step 2:** CSS: `grid-template-columns: var(--menu) minmax(0, 1fr) var(--chat)` com `--menu: 196px` e `.app.menu-recolhido { --menu: 60px; }`. Recolhido: escondem `.menu-nome`, `.menu-grupo`, `.menu-marca b` e o logo (o ☰ ocupa o lugar dele); itens centralizados; badges continuam visíveis no canto do ícone. Transição na largura, como o Copiloto já faz.
- [ ] **Step 3:** Em `app.js`, passar `aoRecolherMenu: ajustarMapa` no `GC.criarDashboard`.
- [ ] **Step 4: Verify** abrindo `index.html`: o menu começa fino; ☰ expande e recolhe; o mapa se reajusta; F5 volta a recolher.

### Task 3: Copiloto e "Precisam da sua atenção" recolhidos por padrão

**Files:**
- Modify: `js/chat.js:96-114`, `js/decisao.js:17-40` e `atualizar`, `js/app.js:174`

**Interfaces:**
- Consumes: `GC.tituloAtencao` (Task 1).
- Produces: `decisao.atualizar(estado, { cidade: number, temFiltro: boolean })`.

- [ ] **Step 1:** `chat.js`: remover a leitura e a gravação de `gc.chatRecolhido`; no fim da criação, `recolher(true)`. A saudação inicial passa a contar como não lida na aba (comportamento desejado).
- [ ] **Step 2:** `decisao.js`: remover `CHAVE` e o `localStorage`; `aberto = false` ao criar. No cabeçalho, depois do `<h2>`, um `<span class="decisao-total"></span>` preenchido em `atualizar` com `GC.tituloAtencao(estado.todas.length, extra.cidade, extra.temFiltro)`.
- [ ] **Step 3:** `app.js` `render()`: `decisao.atualizar(store.atencao(fa, bairro, recorte), { cidade: store.atencao().todas.length, temFiltro: fa.length > 0 || !!bairro || !!recorte })`.
- [ ] **Step 4: Verify** no navegador: ao abrir, o Copiloto está na aba com "1" não lida, e o bloco mostra "👁️ Precisam da sua atenção (8) ▸" recolhido; filtrando Saúde, o título vira "(N · 8 na cidade)" e, aberto, mostra N cartões/itens.
- [ ] **Step 5: Run** `node --test tests/*.test.js` → PASS.

### Task 4: Topo numa linha e painel ⚙ Filtros

**Files:**
- Modify: `index.html` (`.topo` e as seções `#kpis`/`#filtros`), `js/dashboard.js` (filtros e faixa), `js/app.js` (`rotuloContexto`, relógio, `mostrarTela`, `render`, Esc), `css/styles.css`

**Interfaces:**
- Consumes: `GC.contarFiltros` (Task 1).
- Produces: `opcoes.aoLimparFiltros()` em `GC.criarDashboard`; `dashboard.marcarFiltrosAtivos(n: number)`; `dashboard.fecharFiltros() → boolean` (true se estava aberto); ids `#topo-painel`, `#btn-filtros`, `#painel-filtros`.

- [ ] **Step 1: `index.html`:** `.topo` passa a ter, em linha: o `<h1>`, `<div id="topo-painel" class="topo-painel">` com `#kpis` (movido de dentro de `#tela-painel`) e `<div class="filtros-ancora"><button type="button" id="btn-filtros" class="btn-sec" aria-expanded="false">⚙ Filtros <span class="filtros-contador" hidden></span></button><div id="painel-filtros" class="painel-filtros" hidden><section id="filtros" …></section></div></div>`, e o `#btn-tour` com texto `▶ Tour`. O `<p class="subtitulo">` sai (com `#relogio`).
- [ ] **Step 2: `dashboard.js`:** remover `.faixa-contexto` de `kpis` e o parâmetro `contexto` de `atualizarFaixa(kpis)`. Nos filtros, depois do seletor de bairro, um botão `Limpar filtros` que chama `aoLimparFiltros`. `#btn-filtros` alterna `#painel-filtros` e o `aria-expanded`; clique fora de `.filtros-ancora` fecha. `marcarFiltrosAtivos(n)` mostra `n` no `.filtros-contador` (escondido com 0) e a classe `ativo` no botão.
- [ ] **Step 3: `app.js`:**
  - remover `rotuloContexto`, `ROTULO_RECORTE` (se ficar sem uso) e o relógio;
  - em `render()`: `dashboard.atualizarFaixa(store.kpis(fa, bairro))` e `dashboard.marcarFiltrosAtivos(GC.contarFiltros(fa, bairro))`;
  - `aoLimparFiltros`: `areas.clear()`, `if (bairro) selecionarBairro(null); else render();`;
  - em `mostrarTela`, `$('topo-painel').hidden = tela !== 'painel'` e, saindo do Painel, `dashboard.fecharFiltros()`;
  - no handler de Esc em captura (`app.js:332`), o primeiro passo passa a ser `if (dashboard.fecharFiltros()) { ev.stopImmediatePropagation(); return; }`, antes da gaveta.
- [ ] **Step 4: CSS:** `.topo` numa linha (`gap`, `flex-wrap: nowrap`, h1 com `white-space: nowrap`); `.topo-painel { display:flex; align-items:center; gap:8px; margin-left:auto; }`; `.filtros-ancora { position: relative; }`; `.painel-filtros` absoluto abaixo do botão, alinhado à direita, `z-index` acima do mapa (1500), com cartão/sombra do painel e chips quebrando linha (`flex-wrap: wrap`, largura máx. ~560px); `.faixa` sem fundo de cartão próprio se ficar estranho na linha do topo.
- [ ] **Step 5: Verify** no navegador: topo numa linha a 1600×900; ⚙ Filtros abre e fecha (clique fora e Esc); marcar Saúde + bairro mostra "2" no botão; Limpar zera; em Relatórios o topo mostra só título e ▶ Tour.
- [ ] **Step 6: Run** `node --test tests/*.test.js` → PASS (incluindo `tests/rotas.test.js`).

### Task 5: Faixa 📊 Secretarias recolhível com escolha de widgets

**Files:**
- Modify: `index.html` (`#pulsos`), `js/dashboard.js` (`atualizarPulsos`), `js/app.js` (`ajustarMapa` no alternar), `css/styles.css`

**Interfaces:**
- Consumes: `GC.contarPiorando`, `GC.widgetsVisiveis` (Task 1).
- Produces: `#pulsos-faixa` com classe `recolhido`; botões `.pulsos-alternar` e `.pulsos-escolher`; `opcoes.aoAlternarPulsos()` em `GC.criarDashboard`; chave `gc.widgets` (JSON array de ids de área).

- [ ] **Step 1: `index.html`:** trocar `#pulsos` por `<section id="pulsos-faixa" class="pulsos-faixa recolhido"><header class="pulsos-cabecalho"><button type="button" class="pulsos-alternar" aria-expanded="false"><span class="seta-borda">▾</span> 📊 Secretarias <small class="pulsos-resumo"></small></button><button type="button" class="pulsos-escolher btn-sec" hidden>✎ Escolher</button></header><div class="pulsos-escolha" hidden></div><section id="pulsos" class="pulsos" aria-label="Pulso das secretarias"></section></section>`.
- [ ] **Step 2: `dashboard.js`:** `atualizarPulsos(lista)` desenha `GC.widgetsVisiveis(lista, lerWidgets())` e escreve em `.pulsos-resumo` `"· N piorando no mês"` (`GC.contarPiorando(lista)`, sobre a lista completa; com 0, `"· nenhuma piorando"`). `.pulsos-alternar` alterna `recolhido`/`aria-expanded`, mostra `.pulsos-escolher` só quando aberta e chama `aoAlternarPulsos`. `✎ Escolher` abre `.pulsos-escolha` com um checkbox por área (`GC.data.areas`, emoji + nome); cada mudança grava `gc.widgets` (try/catch, como o resto do projeto) e redesenha. `lerWidgets()` faz `JSON.parse` em try/catch e devolve `null` se falhar.
- [ ] **Step 3: `app.js`:** `aoAlternarPulsos: ajustarMapa`.
- [ ] **Step 4: CSS:** cabeçalho compacto no estilo de `.decisao-cabecalho`; `.pulsos-faixa.recolhido #pulsos, .pulsos-faixa.recolhido .pulsos-escolha { display: none; }`; seta girando como `.decisao.recolhido`.
- [ ] **Step 5: Verify** no navegador: começa fechada com "· N piorando no mês"; abre; ✎ Escolher → desmarcar 3 → ficam 4 cartões; F5 → faixa fechada, e ao abrir os 4 continuam; `localStorage.setItem('gc.widgets','lixo')` + F5 → 7 cartões.

### Task 6: Agrupamento de pinos e legenda filtrada

**Files:**
- Modify: `index.html` (CDN do markercluster; conteúdo de `#mapa-legenda-fixa` passa a ser gerado), `js/map.js`, `js/dashboard.js`, `js/app.js` (`render`), `css/styles.css` (~463-472 e regras novas `.grupo-pinos`)

**Interfaces:**
- Consumes: `GC.urgenciaGrupo`, `GC.resumoLegenda` (Task 1).
- Produces: `dashboard.atualizarLegenda(resumo)` escrevendo em `$('mapa-legenda-fixa')` (passar `legendaFixa` em `el` do `GC.criarDashboard`).

- [ ] **Step 1: `map.js`:** `const grupo = L.markerClusterGroup ? L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 40, iconCreateFunction: iconeGrupo }) : L.layerGroup(); grupo.addTo(mapa);`. Marcadores entram e saem por `grupo.addLayer/removeLayer`. Cada marker guarda a ocorrência em `marker.options.ocorrencia`, atualizada junto com `item.ocorrencia`. Depois de `setIcon` num marcador agrupado, `if (grupo.refreshClusters) grupo.refreshClusters(item.marker)`.
- [ ] **Step 2:** `iconeGrupo(cluster)`: `GC.urgenciaGrupo(cluster.getAllChildMarkers().map((m) => m.options.ocorrencia))` → `L.divIcon({ className: 'marcador-wrap', html: `<div class="grupo-pinos ${severidade}${pulsar ? ' pulsar' : ''}">${cluster.getChildCount()}</div>`, iconSize: [36, 36] })`. A classe `pulsar` reaproveita a animação dos marcadores.
- [ ] **Step 3:** helper `mostrarNoGrupo(marker, depois)` = `grupo.zoomToShowLayer ? grupo.zoomToShowLayer(marker, depois) : depois()`. Usar em `focar` (envolvendo o `flyTo`/`openPopup` atual), em `acender` (antes de `openTooltip`), em `mostrarAoLado` (antes do `panBy`) e no reabrir de popup de `renderOcorrencias`. `marcarAceso` tolera `getElement()` nulo (marcador dentro de grupo), como já faz.
- [ ] **Step 4: Legenda:** `dashboard.atualizarLegenda(r)` gera a 1ª linha com as bolas só das severidades de `r.severidades` (com número, ex.: "● Crítica 2"); a 2ª com `emoji nome n` de `r.tipos`; a 3ª fixa: `🚧 equipe em campo · pulsando = prazo estourado · número = pinos agrupados`. Com `r.total === 0`: "Nenhuma ocorrência com estes filtros". Em `app.js` `render()`: `const visiveis = store.ocorrencias(fa, bairro, recorte); mapa.renderOcorrencias(visiveis); dashboard.atualizarLegenda(GC.resumoLegenda(visiveis));`.
- [ ] **Step 5: Verify** no navegador (Chrome via CDP, como em `docs` do tour): na cidade inteira aparecem grupos com número; um grupo com estourada pulsa; filtrar Saúde → legenda só com 🏥; clicar num cartão de atenção cujo ponto está agrupado → o grupo abre, o ponto acende e a gaveta mostra; "Ver a mais atrasada" do Copiloto abre o popup; Alertas → ver no mapa idem. Recarregar com o markercluster bloqueado (`--host-resolver-rules` ou remover a tag temporariamente) → pinos soltos, sem erro no console.
- [ ] **Step 6: Run** `node --test tests/*.test.js` → PASS.

### Task 7: Tour guiado acompanha o layout novo

**Files:**
- Modify: `js/tour.js` (`PASSOS`)

**Interfaces:**
- Consumes: `.pulsos-alternar`, `#pulsos-faixa.recolhido` (Task 5); `#btn-filtros`, `#painel-filtros` (Task 4); `.decisao-alternar`, `#decisao.recolhido` (Task 3); `.menu-alternar` (Task 2).

- [ ] **Step 1:** Passo "Os números da cidade": continua com alvo `#kpis`. Passo "Pulso das secretarias": alvo `#pulsos-faixa`, `antes` abre a faixa se estiver `recolhido` (clicando em `.pulsos-alternar`). Passo "Filtros do mapa": alvo `#painel-filtros`, `antes` abre via `#btn-filtros` se estiver `hidden`, e o texto menciona "⚙ Filtros" e "Limpar filtros". Passo do mapa: `antes` fecha o painel de filtros se estiver aberto, e o texto cita os grupos ("números = pinos agrupados; o zoom separa"). Passo "Precisam da sua atenção": `antes` expande se `#decisao` tiver `recolhido`.
- [ ] **Step 2: Verify** rodando o script CDP do tour (15 passos com "Próximo") a 1600×900: todo passo tem destaque com largura > 0, exceto o 1º e o último, e o tour fecha no fim.

### Task 8: Verificação final

- [ ] **Step 1: Run** `node --test tests/*.test.js` → todos PASS.
- [ ] **Step 2:** Captura a 1600×900 do Painel recém-aberto: menu fino, topo numa linha, faixa Secretarias fechada, mapa ocupando o centro, atenção recolhida, Copiloto na aba. Comparar com a captura de antes.
- [ ] **Step 3:** Percorrer a lista da Review Focus no navegador e anotar o resultado.
- [ ] **Step 4:** `git status`: listar os arquivos alterados para o usuário (sem commit, por estar na `main`).
