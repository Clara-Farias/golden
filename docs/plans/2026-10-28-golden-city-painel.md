# Vila Dourada — Painel do Prefeito · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Página HTML+JS de apresentação em que o prefeito de Vila Dourada vê problemas e conquistas num mapa, aciona secretarias e conversa com uma IA roteirizada que responde com texto, gráfico e camadas no mapa.

**Architecture:** Scripts clássicos (sem módulos ES, abre via `file://`) que registram tudo no namespace global `window.GC`. A lógica pura (dados, ciclo de ocorrências/KPIs, IA roteirizada) fica em arquivos sem DOM, testados em Node com `vm`. A UI (mapa, chat, dashboard) consome essa lógica; `app.js` faz a fiação e os temporizadores da simulação.

**Tech Stack:** HTML/CSS/JS vanilla · Leaflet 1.9.4 + leaflet.heat 0.2.0 · Chart.js 4.4.1 (via CDN) · fonte Inter (Google Fonts) · testes com `node --test` (Node 22, sem dependências).

**Spec:** `docs/specs/2026-10-28-golden-city-design.md`

## Global Constraints

- Todos os textos visíveis em português do Brasil.
- Sem framework, sem build, sem módulos ES: cada arquivo JS é `(function (GC) { ... })(window.GC = window.GC || {});`.
- CDNs (versões exatas): `https://unpkg.com/leaflet@1.9.4/dist/leaflet.css`, `https://unpkg.com/leaflet@1.9.4/dist/leaflet.js`, `https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js`, `https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js`.
- Tiles: CARTO `light_nolabels` (`https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png`) — sem rótulos reais; os nomes vêm dos bairros fictícios.
- Centro do mapa: `[-22.905, -47.06]`, zoom 13.
- Estilo institucional claro: fundo `#f4f6f9`, navy `#1e3a5f`, crítico `#dc2626`, alto `#ea580c`, médio `#d97706`, positivo `#15803d`, IA `#6d28d9`.
- Severidades: `critica | alta | media`. Status: `aberta → acionada → em_campo → resolvida`.
- Áreas (ids): `infraestrutura, defesa_civil, saude, educacao, seguranca, mobilidade, limpeza`.
- A IA só fala pelo contrato `Resposta` do spec (seção "Contrato da IA"); mensagens de secretaria são geradas pelo app, com remetente próprio.
- Pasta não é repositório git: não há passos de commit. Se o usuário criar o repo, commitar ao fim de cada task e ignorar `.superpowers/`.

## Review Focus

1. **Acionar duas vezes** (clique repetido no popup, ou botão da IA para ocorrência já acionada/resolvida) → nada duplica: sem segundo temporizador nem mensagem repetida; a IA/app informa que já está em andamento. Teste em Task 2 (`acionar` retorna `false` fora de `aberta`).
2. **Pergunta livre fora do roteiro, vazia, em maiúsculas ou sem acento** ("ALAGAMENTO", "apagao", "   ") → normaliza e casa; vazio/sem match devolve resposta de fallback com ações `perguntar` sugeridas. Testes em Task 3.
3. **Camada de calor sobre camada de calor** (duas perguntas seguidas) ou troca de área no menu → a camada anterior é substituída, não empilhada; existe botão "Limpar camada". Verificação em Task 5.
4. **Ocorrência resolvida com popup aberto** → popup fecha e o marcador some sem erro no console. Verificação em Task 7.
5. **Sem internet / CDN fora** → página não fica em branco: mapa mostra aviso "Mapa indisponível sem conexão", chat e KPIs continuam; gráficos viram texto. Verificação em Task 7 (guarda `typeof L` / `typeof Chart`).

---

## Estrutura de arquivos

```
index.html            esqueleto do layout + tags de script/estilo
css/styles.css        todo o estilo e animações
js/data.js            GC.data — dados mock (bairros, ocorrências, conquistas, histórico, tendências)
js/store.js           GC.criarStore, GC.textoSecretaria — estado e ciclo das ocorrências, KPIs
js/ia-roteiro.js      GC.ia — IA roteirizada (perguntar / aoEvento) + GC.validarResposta
js/map.js             GC.criarMapa — Leaflet: bairros, marcadores, popups, conquistas, camadas da IA
js/chat.js            GC.criarChat — mensagens, digitando…, gráficos, botões de ação, sugestões
js/dashboard.js       GC.criarDashboard — menu lateral e faixa de KPIs (count-up)
js/app.js             fiação, temporizadores, novas ocorrências simuladas, fallback offline
tests/helpers/carregar.js   carrega arquivos de js/ num contexto vm e devolve GC
tests/*.test.js
```

Ordem de scripts no `index.html`: CDNs → data → store → ia-roteiro → map → chat → dashboard → app.

---

### Task 1: Dados mock + infraestrutura de teste

**Files:**
- Create: `js/data.js`, `tests/helpers/carregar.js`, `tests/data.test.js`

**Interfaces:**
- Produces: `GC.data` com
  - `areas: [{ id, nome, emoji, secretaria: { id, nome, emoji } }]` — 7 itens, ids das Global Constraints. Ex.: `defesa_civil` → secretaria `{ id:'defesa_civil', nome:'Defesa Civil', emoji:'🛰' }`.
  - `bairros: [{ id, nome, centro:[lat,lng], poligono:[[lat,lng],...], populacao }]` — 8 bairros: Centro, Vila Nova, Jardim das Flores, Porto Dourado, Alto da Serra, Parque Industrial, Lagoa Azul, Bela Vista, ao redor do centro do mapa, sem sobreposição.
  - `ocorrencias: [{ id:'oc-01', area, tipo, titulo, bairroId, lat, lng, severidade, abertaHaMin, afetados, status:'aberta', fonte }]` — 24 ativas.
  - `ocorrenciasExtras` — 4 no mesmo formato, usadas pela simulação de "nova ocorrência".
  - `conquistas: [{ id, titulo, area, bairroId, lat, lng, data:'2026-10-xx', descricao }]` — 6 itens.
  - `historico30d: { [area]: { [bairroId]: number } }` — contagem de ocorrências por bairro nos últimos 30 dias (usada pela IA e pelo contexto "4º alagamento").
  - `tendencias: [{ area, rotulo, valor, variacao, positivo }]` — ex.: `{ area:'seguranca', rotulo:'Criminalidade (trimestre)', valor:'-12%', variacao:-12, positivo:true }`, ao menos uma por área.
  - `indicadoresBase: { tempoMedioRespostaMin: 38, slaPct: 94, satisfacaoPct: 72 }`.
- Produces: `carregar(...arquivos) → GC` em `tests/helpers/carregar.js`: cria contexto `vm` com `{ window: { GC: {} }, console }`, executa cada `js/<arquivo>` nele e retorna `ctx.window.GC`.

Requisitos de conteúdo: Centro tem ≥ 2 alagamentos `critica`; Vila Nova tem ≥ 2 quedas de energia; `historico30d.defesa_civil.centro === 4` (gera a fala "4º alagamento no Centro"). Cada ponto `lat,lng` fica dentro do polígono do seu bairro.

- [ ] **Step 1: Escrever os testes** em `tests/data.test.js` (`node:test` + `node:assert/strict`):
  - `areas tem os 7 ids esperados` — `deepEqual(ids.sort(), [...].sort())`.
  - `toda ocorrência e conquista referencia bairro e área existentes`.
  - `toda ocorrência tem severidade válida e status 'aberta'`.
  - `há 24 ocorrências ativas e 4 extras com ids únicos entre si`.
  - `cada ponto está dentro do polígono do seu bairro` — ray-casting no próprio teste.
  - `Centro tem ≥2 alagamentos críticos e historico30d.defesa_civil.centro === 4`.
  - `toda área tem ao menos uma tendência`.
- [ ] **Step 2: Rodar e ver falhar** — `node --test "tests/*.test.js"` → FAIL (`js/data.js` não existe).
- [ ] **Step 3: Implementar `tests/helpers/carregar.js` e `js/data.js`.**
- [ ] **Step 4: Rodar e ver passar** — `node --test "tests/*.test.js"` → todos PASS.

---

### Task 2: Store — ciclo das ocorrências e KPIs

**Files:**
- Create: `js/store.js`, `tests/store.test.js`

**Interfaces:**
- Consumes: `GC.data`.
- Produces:
  - `GC.STATUS = ['aberta','acionada','em_campo','resolvida']`.
  - `GC.criarStore(data) → store` (copia profunda das ocorrências; não muta `GC.data`):
    - `store.ocorrencias(area?) → Ocorrencia[]` — apenas não resolvidas; filtra por área se dada.
    - `store.buscar(id) → Ocorrencia | undefined`.
    - `store.acionar(id) → boolean` — só de `aberta` para `acionada`; senão `false` sem evento.
    - `store.avancar(id) → boolean` — `acionada→em_campo→resolvida`; `false` em `aberta` ou `resolvida`.
    - `store.adicionar(ocorrencia) → void` — status forçado para `aberta`.
    - `store.kpis(area?) → { criticas, abertas, emAndamento, resolvidasHoje, tempoMedioRespostaMin, slaPct, satisfacaoPct }` — `criticas` = não resolvidas com severidade `critica`; `abertas` = status `aberta`; `emAndamento` = `acionada|em_campo`; `resolvidasHoje` começa em 0 e soma a cada resolução; os três últimos vêm de `indicadoresBase`.
    - `store.assinar(fn) → cancelar()` — `fn(evento)` com `evento = { tipo: 'acionada' | 'status' | 'nova', ocorrencia }` (`'status'` para cada `avancar`).
  - `GC.textoSecretaria(ocorrencia, status) → string` — fala da secretaria por status, ex.: `acionada` → "Defesa Civil confirmou. Equipe a caminho, chegada estimada em 12 min."; `em_campo` → "Equipe da Defesa Civil chegou ao local (Centro)."; `resolvida` → "Ocorrência resolvida: Alagamento na Rua XV. Área liberada.". Usa nome da secretaria da área e nome do bairro.

- [ ] **Step 1: Testes** em `tests/store.test.js`:
  - `acionar muda aberta→acionada e emite evento 'acionada'`.
  - `acionar duas vezes retorna false na segunda e emite um único evento` (Review Focus 1).
  - `acionar em resolvida retorna false`.
  - `avancar percorre acionada→em_campo→resolvida e depois retorna false`.
  - `resolvida some de ocorrencias() e incrementa kpis().resolvidasHoje`.
  - `kpis('defesa_civil').criticas conta só críticas da área`.
  - `adicionar emite 'nova' e entra em ocorrencias()`.
  - `criarStore não muta GC.data.ocorrencias`.
  - `textoSecretaria cita a secretaria e o bairro em cada status`.
- [ ] **Step 2: Rodar e ver falhar** — `node --test "tests/*.test.js"` → FAIL nos testes de store.
- [ ] **Step 3: Implementar `js/store.js`.**
- [ ] **Step 4: Rodar e ver passar** — todos PASS.

---

### Task 3: IA roteirizada (contrato do spec)

**Files:**
- Create: `js/ia-roteiro.js`, `tests/ia.test.js`

**Interfaces:**
- Consumes: `GC.data` (histórico, bairros, tendências, áreas).
- Produces:
  - `GC.validarResposta(r) → string[]` — lista de erros (vazia = válida) segundo o contrato: `texto` string não vazia; `grafico?` com `tipo ∈ {barra,linha,pizza}`, `titulo`, `rotulos[]`, `series[{nome, valores[]}]` com `valores.length === rotulos.length`; `mapa?` com `tipo ∈ {calor,destaque}`, `calor` exige `pontos[{lat,lng,peso}]`, `destaque` exige `bairros[]` de ids existentes, `foco?{lat,lng,zoom}`, `legenda?`; `acoes?[{rotulo, tipo ∈ {mostrarMapa, acionarSecretaria, focarOcorrencia, perguntar}, payload}]`.
  - `GC.ia.sugestoes → string[]` — 5 perguntas exibidas como chips.
  - `GC.ia.perguntar(texto, contexto) → Resposta`.
  - `GC.ia.aoEvento(evento, contexto) → Resposta | null`.
  - `contexto = { area: string|null, ocorrencias: Ocorrencia[] }`.
  - `GC.ia.normalizar(texto) → string` — minúsculas, sem acentos (NFD + remove diacríticos), espaços colapsados.

Roteiro (8 cenários). Casamento: normaliza a pergunta, conta quantas palavras-chave do cenário aparecem como substring, vence a maior contagem > 0; empate → primeiro da lista.

| id | palavras-chave | resposta |
|---|---|---|
| alagamento | alag, enchent, chuva, inund | barra por bairro (de `historico30d.defesa_civil`) + mapa `calor` + ação `mostrarMapa` |
| energia | energia, luz, apagao, queda | barra por bairro + `calor` centrado em Vila Nova |
| saude | ubs, saude, hospital, lotac, fila | barra "% de lotação por UBS" + `destaque` dos bairros > 85% |
| seguranca | crime, criminal, seguranc, violenc, roubo | linha 6 meses (mai–out) descendo 12% + `calor` |
| mobilidade | transito, trafego, congestion, mobilidade | `calor` em corredores + texto com horário de pico |
| educacao | escola, educa, evasao, matricula, aula | barra frequência escolar por bairro |
| limpeza | lixo, coleta, limpeza, entulho | barra coletas atrasadas + `destaque` |
| resumo | resumo, semana, melhorou, piorou, balanco | texto "o que melhorou / o que piorou" a partir de `tendencias` + barra de `variacao` |

Texto e números de cada resposta são derivados de `GC.data` (coerência com o mapa), nunca escritos à mão em duplicata.

`aoEvento`:
- `'acionada'` com `historico30d[area][bairroId] >= 2` → texto "É o {n}º caso de {tipo} em {bairro} nos últimos 30 dias. Quer ver o histórico no mapa?" + ação `mostrarMapa` com `calor` daquela área. Caso contrário → `null`.
- `'nova'` → texto "Novo alerta: {titulo} em {bairro} ({severidade})." + ações `acionarSecretaria` (rótulo "Acionar {secretaria}") e `focarOcorrencia`.
- `'status'` → `null`.

Fallback (vazio ou sem match): texto "Ainda não sei responder isso. Posso ajudar com:" + ações `perguntar` para cada sugestão.

- [ ] **Step 1: Testes** em `tests/ia.test.js`:
  - `cada cenário do roteiro devolve resposta válida` — para uma pergunta exemplo de cada um dos 8, `deepEqual(GC.validarResposta(r), [])`.
  - `casa sem acento e em maiúsculas` — `perguntar('ONDE MAIS ALAGA?')` e `perguntar('teve apagao?')` acertam cenário (checar pelo título do gráfico).
  - `pergunta vazia ou fora do roteiro devolve fallback com ações 'perguntar'` (Review Focus 2) — `'   '` e `'qual a cor do céu'`.
  - `dados do gráfico de alagamento batem com historico30d`.
  - `aoEvento 'acionada' de alagamento no Centro cita '4º'`.
  - `aoEvento 'acionada' sem histórico ≥2 retorna null`.
  - `aoEvento 'nova' traz ação acionarSecretaria com o ocorrenciaId`.
  - `validarResposta acusa valores.length diferente de rotulos.length`.
- [ ] **Step 2: Rodar e ver falhar** — `node --test "tests/*.test.js"` → FAIL nos testes de IA.
- [ ] **Step 3: Implementar `js/ia-roteiro.js`.**
- [ ] **Step 4: Rodar e ver passar** — todos PASS.

---

### Task 4: Esqueleto da página e estilo

**Files:**
- Create: `index.html`, `css/styles.css`

**Interfaces:**
- Produces (ids do DOM usados pelas tasks seguintes): `#menu` (nav lateral), `#kpis` (faixa), `#mapa` (container Leaflet), `#mapa-controles` (toggle "Conquistas", botão "Limpar camada"), `#chat-mensagens`, `#chat-sugestoes`, `#chat-form` com `#chat-input`, `#btn-resumo`.

Layout em grid de 3 colunas em tela cheia (`100vh`, sem scroll da página): menu 72px | centro (KPIs em cima, mapa ocupando o resto) | chat 380px. Cabeçalho do centro: "Vila Dourada · Painel do Prefeito" + data/hora. Classes de animação a definir aqui: `.pulsar` (anel expandindo, marcador crítico), `.surgir` (fade+scale para mensagens e novas ocorrências), `.digitando` (três pontos), transição de cor de marcador por status.

- [ ] **Step 1: Escrever `index.html` e `css/styles.css`** com os ids acima, as tags CDN das Global Constraints e os 8 scripts na ordem definida (arquivos ainda vazios são aceitos pelo navegador; criar `map.js`, `chat.js`, `dashboard.js`, `app.js` vazios).
- [ ] **Step 2: Verificar** — abrir `index.html` no navegador: três colunas visíveis, cores institucionais, sem erro no console, sem scroll horizontal em 1366×768 e 1920×1080.

---

### Task 5: Mapa

**Files:**
- Create: `js/map.js`

**Interfaces:**
- Consumes: `GC.data.bairros`, `GC.data.conquistas`, `GC.data.areas`, objetos `Ocorrencia` e `Resposta.mapa`.
- Produces: `GC.criarMapa(elemento, opcoes) → mapa`, `opcoes = { aoAcionar(ocorrenciaId) }`:
  - `mapa.renderOcorrencias(lista)` — sincroniza marcadores por id (adiciona/atualiza/remove, sem recriar todos). Marcador = `L.divIcon` com emoji da área e cor da severidade; críticos com `.pulsar`; `acionada`/`em_campo` com borda azul e ícone 🚧. Popup: título, bairro, severidade, "aberta há X min", "~N pessoas afetadas", fonte e botão "Acionar {secretaria}" (desabilitado e com o status escrito quando ≠ `aberta`).
  - `mapa.focar(ocorrenciaId)` — `flyTo` + abre popup.
  - `mapa.mostrarCamada(mapaResposta)` — remove a camada da IA anterior antes de desenhar (Review Focus 3); `calor` via `L.heatLayer`, `destaque` pinta os polígonos dos bairros listados; aplica `foco` com `flyTo`; mostra legenda.
  - `mapa.limparCamada()`.
  - `mapa.alternarConquistas(visivel: boolean)` — marcadores verdes ⭐ com popup título/data/descrição.
  - `mapa.fecharPopup(ocorrenciaId)`.
  - Bairros desenhados sempre como polígonos navy translúcidos com rótulo permanente (tooltip) do nome.

- [ ] **Step 1: Implementar `js/map.js`.** Para verificar sem o app, colar temporariamente no console: `const m = GC.criarMapa(document.getElementById('mapa'), { aoAcionar: console.log }); m.renderOcorrencias(GC.criarStore(GC.data).ocorrencias()); m.mostrarCamada(GC.ia.perguntar('onde alaga').mapa)`.
- [ ] **Step 2: Verificar** — bairros com nomes, 24 marcadores, críticos pulsando, popup abre com botão; segunda chamada `mostrarCamada(GC.ia.perguntar('apagao').mapa)` substitui o calor anterior (não empilha); `limparCamada()` remove; conquistas ligam/desligam.

---

### Task 6: Chat e dashboard

**Files:**
- Create: `js/chat.js`, `js/dashboard.js`

**Interfaces:**
- Consumes: `Resposta` (contrato), `GC.data.areas`, `GC.data.tendencias`, saída de `store.kpis()`.
- Produces:
  - `GC.criarChat(elementos, opcoes) → chat`, `elementos = { mensagens, sugestoes, form, input, btnResumo }`, `opcoes = { aoPerguntar(texto), aoAcao(acao) }`:
    - `chat.prefeito(texto)` — balão à direita.
    - `chat.ia(resposta, { atrasoMs = 900 })` — mostra `.digitando` por `atrasoMs`, depois balão "✨ Copiloto" com texto, gráfico (canvas Chart.js; tipo `barra→bar`, `linha→line`, `pizza→doughnut`; cores da paleta) e botões das `acoes` que chamam `opcoes.aoAcao(acao)`.
    - `chat.secretaria(area, texto)` — balão com "{emoji} {nome da secretaria}", estilo distinto (borda navy, fundo cinza claro).
    - `chat.sugestoes(lista)` — chips que chamam `aoPerguntar`.
    - Envio do form e `#btn-resumo` (envia "Resumo da semana") chamam `aoPerguntar`; input vazio não envia; rolagem automática para a última mensagem.
  - `GC.criarDashboard(elementos, opcoes) → dashboard`, `elementos = { menu, kpis }`, `opcoes = { aoSelecionarArea(areaId|null) }`:
    - Menu: "🏠 Visão geral" + 7 áreas (emoji + tooltip com nome); item ativo destacado.
    - `dashboard.atualizarKpis(kpis, area)` — 5 cartões: Críticas, Abertas, Em andamento, SLA, Satisfação; número anima com count-up (~600 ms) do valor anterior ao novo; abaixo, a(s) tendência(s) da área (ou as 3 primeiras na visão geral) com seta ▲/▼ verde se `positivo`, vermelha se não.

- [ ] **Step 1: Implementar `js/chat.js` e `js/dashboard.js`.**
- [ ] **Step 2: Verificar** pelo console (como na Task 5): `chat.ia(GC.ia.perguntar('onde alaga'))` mostra digitando → texto + gráfico de barras + botão; `chat.secretaria('defesa_civil', '...')` aparece com remetente da secretaria; `dashboard.atualizarKpis(store.kpis(), null)` anima os números.

---

### Task 7: Fiação, simulação e robustez da demo

**Files:**
- Create: `js/app.js`

**Interfaces:**
- Consumes: tudo acima.
- Produces: comportamento final da página (nada exportado).

Comportamento:
- No `DOMContentLoaded`: cria store, mapa, chat, dashboard; `area = null`; renderiza tudo; mensagem de boas-vindas da IA: "Bom dia, prefeito. Vila Dourada tem {criticas} ocorrências críticas e {abertas} abertas agora." + ação `focarOcorrencia` da crítica mais antiga; mostra sugestões.
- `store.assinar`: a cada evento → `mapa.renderOcorrencias(store.ocorrencias(area))`, `dashboard.atualizarKpis(store.kpis(area), area)`; em `'acionada'` → `chat.secretaria(oc.area, GC.textoSecretaria(oc,'acionada'))`, agenda `avancar` em 6 s e de novo 10 s depois; em `'status'` → `chat.secretaria(oc.area, ...)` com o novo status e, se `resolvida`, `mapa.fecharPopup(id)` (Review Focus 4); repassa todo evento para `GC.ia.aoEvento` e, se não for `null`, `chat.ia(resposta)`.
- `aoAcionar(id)` / ação `acionarSecretaria`: se `store.acionar(id)` retornar `false` → `chat.secretaria(oc.area, "Essa ocorrência já está {status}.")` (Review Focus 1).
- Ações: `mostrarMapa` → `mapa.mostrarCamada(payload.mapa)`; `focarOcorrencia` → `mapa.focar`; `perguntar` → mesmo fluxo de `aoPerguntar`.
- `aoPerguntar(texto)`: `chat.prefeito(texto)`; `r = GC.ia.perguntar(texto, contexto)`; `chat.ia(r)`; se `r.mapa`, `mapa.mostrarCamada(r.mapa)`.
- `aoSelecionarArea(a)`: atualiza `area`, re-renderiza marcadores e KPIs, `mapa.limparCamada()`.
- Simulação: a cada 45 s (e ao pressionar a tecla `N`) adiciona a próxima de `GC.data.ocorrenciasExtras` (até acabar) com `.surgir`.
- Offline (Review Focus 5): se `typeof L === 'undefined'`, `#mapa` mostra "Mapa indisponível sem conexão" e `mapa` vira um objeto com os mesmos métodos sem efeito; se `typeof Chart === 'undefined'`, o chat mostra o gráfico como lista "rótulo: valor".

- [ ] **Step 1: Implementar `js/app.js`.**
- [ ] **Step 2: Rodar os testes de lógica** — `node --test "tests/*.test.js"` → todos PASS.
- [ ] **Step 3: Verificar o roteiro completo da demo no navegador** (console sem erros em todo o percurso):
  1. Abre: KPIs animam, boas-vindas com contagens que batem com o mapa.
  2. Clica no alagamento crítico do Centro → popup → "Acionar Defesa Civil" → mensagem da secretaria; IA comenta "4º caso…" com botão; botão desenha o calor.
  3. Clica de novo em acionar (ou no botão da IA) → nenhuma duplicação.
  4. ~6 s: "Equipe chegou"; ~16 s: "resolvida", popup fecha, marcador some, Críticas −1, Em andamento volta.
  5. Digita "teve apagao?" → gráfico + calor em Vila Nova substituindo o anterior; "Limpar camada" remove.
  6. "Resumo da semana" → melhorou/piorou com gráfico.
  7. Seleciona "Saúde" no menu → só marcadores de saúde, KPIs e tendências da área.
  8. Pressiona `N` → nova ocorrência surge animada + alerta da IA com "Acionar…" funcionando.
  9. Liga "Conquistas" → marcadores verdes com popup.
  10. Desliga a rede e recarrega → aviso no mapa, chat funciona com gráficos em texto.
