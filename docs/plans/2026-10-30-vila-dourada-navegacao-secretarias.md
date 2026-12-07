# Navegação por telas + páginas das secretarias (entrega 1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o menu lateral por navegação entre telas (Painel, Secretarias, página de cada secretaria), levar os filtros para cima do mapa, trocar o painel de Indicadores por cartões de pulso e criar as páginas de evolução de cada secretaria.

**Architecture:**
- **Dados de evolução:** ficam em um arquivo novo, `js/data-secretarias.js`.
- **Montagem das telas:** a lógica pura que monta o conteúdo das telas vai para `js/store.js` (`paginaSecretaria`, `pulsos`, `statusSecretaria`), e a leitura de rotas para `js/rotas.js`. Tudo isso é testável com `node --test`.
- **Desenho das telas:**
  - `js/tela-secretaria.js` desenha a página de uma secretaria;
  - `js/tela-secretarias.js` desenha a visão geral;
  - `js/desempenho.js` desenha o bloco de desempenho, que sai de `painel.js`;
  - `js/dashboard.js` passa a cuidar do menu de telas, dos chips e dos pulsos.
- **Ligação:** `app.js` liga tudo e troca de tela pelo hash.
- **O que sai:** `js/painel.js` e a coluna de Indicadores.

**Tech Stack:** HTML + JS clássico (IIFE `(function (GC){...})(window.GC = window.GC || {})`), Leaflet 1.9.4, Chart.js 4.4.1, `node --test "tests/*.test.js"` com `tests/helpers/carregar.js`.

**Spec:** `docs/specs/2026-10-30-vila-dourada-navegacao-secretarias-design.md`

## Global Constraints

- HTML + JS clássico (sem módulos ES), abre via `file://`, bibliotecas por CDN, português do Brasil, estilo institucional claro.
- Secretarias = as nossas 7 áreas (`infraestrutura, defesa_civil, saude, educacao, seguranca, mobilidade, limpeza`).
- Rotas por hash: `#/painel`, `#/secretarias`, `#/secretaria/<area>`. Rota desconhecida ou área inválida → Painel. Tela inicial = Painel.
- Coerência:
  - o nível do pulso é o último mês da série;
  - a variação do pulso é o `valor` de `tendencias`;
  - a variação calculada pela série, no período da tendência, está a até 1 de `tendencias.variacao`;
  - Segurança: `tendencias` passa a −9% e a série mantém os 6 meses de `series.criminalidadeMensal`.
- Filtros:
  - os chips de secretaria valem só no Painel;
  - o bairro é compartilhado entre o Painel e a visão geral;
  - a página da secretaria ignora os filtros.
- Ações do Copiloto que mexem no mapa (`mostrarMapa`, `focarOcorrencia`, "Ver no mapa") vão primeiro para o Painel.
- Sem internet: todas as telas funcionam e os gráficos viram lista em texto.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Mapa escondido e reaberto:** ao voltar ao Painel, o Leaflet precisa de `invalidateSize`/`ajustar()`, senão aparece cortado ou cinza — Task 5 (verificação no navegador).
2. **F5 numa página de secretaria** abre a mesma página, e o voltar do navegador volta para a tela anterior — Task 3 (teste de `lerRota`) e Task 5 (navegador).
3. **Copiloto agindo fora do Painel** (sugestão "Onde mais alaga" estando em Saúde): vai para o Painel e mostra a camada, sem erro — Task 7.
4. **Gaveta aberta e troca de tela:** a gaveta fecha ao sair do Painel, e o Esc não tenta mexer no mapa escondido — Task 5.
5. **Gráfico de 12 meses sem internet (sem Chart.js)** e área com `marco` ausente: lista em texto, sem `undefined` — Task 6.

---

### Task 1: Dados de evolução das secretarias

**Files:**
- Create: `js/data-secretarias.js` (carregado depois de `data-alertas.js` e antes de `store.js` no `index.html`)
- Modify: `js/data.js` (tendência de Segurança: `valor: '-9%', variacao: -9`)
- Test: `tests/secretarias.test.js` (carrega `data.js`, `data-alertas.js`, `data-secretarias.js`, `store.js`)

**Interfaces:**
- Produces:
  - `GC.data.secretarias[area]`, com os campos:
    - `titular: string` (cargo, ex.: "Secretário(a) de Saúde");
    - `orcamento: { dotacaoMi: number, executadoPct: number }`;
    - `tendencia: string`, o `rotulo` exato da entrada de `tendencias` usada no pulso. Saúde usa `'Tempo de espera nas UBS'`;
    - `pulsoRotulo: string`, um nome curto (ex.: "Espera nas UBS");
    - `serie: { rotulo, unidade, meses: number[12], meta: number, projecao: number[2], marco?: { mes: 0..11, texto } }`. `unidade` é um de `'min' | '%' | 'ocorrências' | 'casos'`;
    - `indicadores: Array<{ rotulo, valor: string, variacao: string, bom: boolean }>` com **3** itens (o 4º, % no prazo, vem do store);
    - `metas: Array<{ titulo, progressoPct, prazo: string, status: 'concluida'|'em_dia'|'atencao'|'critico' }>` com 3 itens;
    - `unidades: Array<{ nome, bairroId, metricas: [{rotulo, valor}, {rotulo, valor}], situacao: 'ok'|'atencao'|'critica' }>` com 3 a 6 itens.
  - `GC.data.mesesSerie = ['nov','dez','jan','fev','mar','abr','mai','jun','jul','ago','set','out']`.
  - `GC.variacaoSerie(serie: object, rotuloTendencia: string) -> number`:
    - com `unidade === '%'`: `meses[11] - meses[10]` (p.p.);
    - com o rótulo contendo "trimestre": `(soma(meses[9..11]) / soma(meses[6..8]) - 1) * 100`;
    - nos outros casos: `(meses[11] / meses[10] - 1) * 100`.

- [ ] **Step 1: Write the failing tests**

```js
const AREAS = ['infraestrutura', 'defesa_civil', 'saude', 'educacao', 'seguranca', 'mobilidade', 'limpeza'];
test('toda secretaria tem os dados de evolução completos', () => {
  for (const a of AREAS) {
    const s = GC.data.secretarias[a];
    assert.equal(s.serie.meses.length, 12, a);
    assert.equal(s.serie.projecao.length, 2, a);
    assert.equal(s.metas.length, 3, a);
    assert.equal(s.indicadores.length, 3, a);
    assert.ok(s.unidades.length >= 3 && s.unidades.length <= 6, a);
    assert.ok(s.metas.every((m) => ['concluida', 'em_dia', 'atencao', 'critico'].includes(m.status)), a);
    assert.ok(s.unidades.every((u) => GC.data.bairros.some((b) => b.id === u.bairroId)), a);
  }
});
test('variação da série bate com tendencias (tolerância 1)', () => {
  for (const a of AREAS) {
    const s = GC.data.secretarias[a];
    const t = GC.data.tendencias.find((x) => x.area === a && x.rotulo === s.tendencia);
    assert.ok(t, a);
    assert.ok(Math.abs(GC.variacaoSerie(s.serie, t.rotulo) - t.variacao) <= 1, `${a}: ${GC.variacaoSerie(s.serie, t.rotulo)} vs ${t.variacao}`);
  }
});
test('Segurança estende criminalidadeMensal e a tendência é −9%', () => {
  assert.deepEqual([...GC.data.secretarias.seguranca.serie.meses.slice(6)], [...GC.data.series.criminalidadeMensal.valores]);
  assert.equal(GC.data.tendencias.find((t) => t.area === 'seguranca').variacao, -9);
});
test('Saúde: unidades vêm das UBS de series.lotacaoUbs', () => {
  const nomes = GC.data.secretarias.saude.unidades.map((u) => u.nome);
  assert.deepEqual([...nomes].sort(), GC.data.series.lotacaoUbs.map((u) => u.nome).sort());
});
```

- [ ] **Step 2: Run to verify fail** — `node --test tests/secretarias.test.js` → FAIL (`GC.data.secretarias` indefinido).
- [ ] **Step 3: Implement** `js/data-secretarias.js` (números à mão que passem nas regras) e a tendência de Segurança em `js/data.js`. Ponha `marco` na Saúde (`{ mes: 7, texto: 'Lembretes por WhatsApp ativados' }`) e na Mobilidade (`{ mes: 5, texto: 'Faixa exclusiva na Av. Dourada' }`). Inclua o `<script>` no `index.html`.
- [ ] **Step 4: Run to verify pass** — `node --test "tests/*.test.js"` → PASS (a suíte inteira segue verde).
- [ ] **Step 5: Commit** — `feat(v2): dados de evolução de 12 meses, metas, orçamento e unidades por secretaria`

---

### Task 2: Store — página da secretaria, pulsos e status

**Files:**
- Modify: `js/store.js`
- Test: `tests/secretarias.test.js`

**Interfaces:**
- Consumes: Task 1, além de `desempenho()`, `GC.estourada` e `GC.motivosAtencao`, que já existem.
- Produces:
  - `store.statusSecretaria(area) -> 'critico'|'atencao'|'em_dia'`:
    - `critico` se alguma ocorrência da área está estourada agora, ou se `noPrazoPct < 70`;
    - `atencao` se `noPrazoPct < 85` ou se alguma meta tem status `critico`;
    - `em_dia` nos outros casos.

    O `noPrazoPct` vem de `desempenho(null).secretarias`.
  - `store.pulsos() -> Array<{ area, rotulo, nivel: string, variacao: string, periodo: 'no mês'|'no trimestre', positivo: boolean, status }>`, na ordem de `GC.data.areas`:
    - `nivel` = último mês da série, formatado pela unidade (`'71 min'`, `'95%'`, `'363'`);
    - `variacao` = `tendencias.valor`;
    - `positivo` = `tendencias.positivo`.
  - `store.paginaSecretaria(area) -> null | { area, secretaria, titular, orcamento, status, base: { fonte, atualizadoHaMin }, pulso, indicadores, serie, meses, metas, unidades, alertas }`:
    - `indicadores` = os 3 de dados mais `{ rotulo: '% no prazo (30 dias)', valor: '<n>%', variacao: 'meta 85%', bom: n >= 85 }`, com 4 itens no total;
    - `alertas` = as ocorrências ativas da área, ordenadas com as que têm `motivosAtencao` primeiro, depois por gravidade;
    - área inválida devolve `null`.

- [ ] **Step 1: Write the failing tests**

```js
test('pulsos: 7, nível = último mês da série, variação = tendencias', () => {
  const p = novo().pulsos();
  assert.equal(p.length, 7);
  const saude = p.find((x) => x.area === 'saude');
  assert.equal(saude.nivel, `${GC.data.secretarias.saude.serie.meses[11]} min`);
  assert.equal(saude.variacao, '+9%');
  assert.equal(saude.periodo, 'no mês');
  assert.equal(p.find((x) => x.area === 'seguranca').periodo, 'no trimestre');
});
test('status: Saúde e Limpeza críticas (prazo estourado agora); Infraestrutura crítica por 62%', () => {
  const s = novo();
  assert.equal(s.statusSecretaria('saude'), 'critico');
  assert.equal(s.statusSecretaria('limpeza'), 'critico');
  assert.equal(s.statusSecretaria('infraestrutura'), 'critico');
});
test('status cai de crítico quando o estouro é resolvido', () => {
  const s = novo();
  s.agir('oc-13', 'cobrar'); s.avancar('oc-13');
  assert.notEqual(s.statusSecretaria('saude'), 'critico');
});
test('paginaSecretaria monta tudo e respeita a área', () => {
  const p = novo().paginaSecretaria('saude');
  assert.equal(p.indicadores.length, 4);
  assert.equal(p.indicadores[3].rotulo, '% no prazo (30 dias)');
  assert.ok(p.alertas.every((o) => o.area === 'saude'));
  assert.equal(p.alertas[0].id, 'oc-13');
  assert.equal(p.meses.length, 12);
  assert.equal(novo().paginaSecretaria('xyz'), null);
});
```

(`novo()` é o helper que cria um store com o relógio fixo, igual ao de `tests/store.test.js`. Copie o padrão.)

- [ ] **Step 2: Run to verify fail** — `node --test tests/secretarias.test.js` → FAIL (`store.pulsos is not a function`).
- [ ] **Step 3: Implement** em `js/store.js`, como descrito em Interfaces.
- [ ] **Step 4: Run to verify pass** — `node --test "tests/*.test.js"` → PASS.
- [ ] **Step 5: Commit** — `feat(v2): store monta página da secretaria, pulsos e status`

---

### Task 3: Rotas

**Files:**
- Create: `js/rotas.js` (carregado antes de `app.js`)
- Test: `tests/rotas.test.js`

**Interfaces:**
- Produces:
  - `GC.lerRota(hash: string) -> { tela: 'painel'|'secretarias'|'secretaria', area?: string }`;
  - `GC.hashDe(rota) -> string`;
  - `GC.criarRotas(aoMudar: (rota) => void) -> { ir(rota), atual() }`. Escuta `hashchange`, chama `aoMudar` na carga e a cada mudança, e `ir` troca o `location.hash`.

- [ ] **Step 1: Write the failing tests**

```js
test('lerRota reconhece as telas e cai no Painel no resto', () => {
  assert.deepEqual({ ...GC.lerRota('') }, { tela: 'painel' });
  assert.deepEqual({ ...GC.lerRota('#/painel') }, { tela: 'painel' });
  assert.deepEqual({ ...GC.lerRota('#/secretarias') }, { tela: 'secretarias' });
  assert.deepEqual({ ...GC.lerRota('#/secretaria/saude') }, { tela: 'secretaria', area: 'saude' });
  assert.deepEqual({ ...GC.lerRota('#/secretaria/xyz') }, { tela: 'painel' });
  assert.deepEqual({ ...GC.lerRota('#/qualquer') }, { tela: 'painel' });
});
test('hashDe é o inverso de lerRota', () => {
  for (const h of ['#/painel', '#/secretarias', '#/secretaria/limpeza']) assert.equal(GC.hashDe(GC.lerRota(h)), h);
});
```

- [ ] **Step 2: Run to verify fail** — `node --test tests/rotas.test.js` → FAIL.
- [ ] **Step 3: Implement** `js/rotas.js`. `lerRota` usa `GC.data.areas` para validar a área, por isso o teste carrega `data.js` e `rotas.js`.
- [ ] **Step 4: Run to verify pass** — `node --test "tests/*.test.js"` → PASS.
- [ ] **Step 5: Commit** — `feat(v2): rotas por hash`

---

### Task 4: Bloco de desempenho reutilizável

**Files:**
- Create: `js/desempenho.js`
- Modify: `js/painel.js`, que passa a usar o módulo novo. Ele é removido na Task 5.

**Interfaces:**
- Produces: `GC.desenharDesempenho(el: HTMLElement, d: object, { aoClicarArea(area), aoVerResolvida(item) })`. O HTML é o mesmo que `painel.js` gera hoje para a aba Desempenho (`desenharDesempenho` e `variacaoTexto`, com as mesmas classes `desemp-*`), movido para cá sem mudar o comportamento.

- [ ] **Step 1: Mover** `variacaoTexto` e `desenharDesempenho` de `js/painel.js` para `js/desempenho.js`, renomeando o callback `aoFiltrarArea` para `aoClicarArea`. O `painel.js` passa a chamar `GC.desenharDesempenho`.
- [ ] **Step 2: Verify** — `node --test "tests/*.test.js"` → PASS. No navegador (harness CDP do scratchpad), a aba Desempenho continua idêntica: 3 números, "o que está ruim", 7 linhas e recentes. 0 erros.
- [ ] **Step 3: Commit** — `refactor(v2): bloco de desempenho em módulo próprio`

---

### Task 5: Layout novo — menu de telas, chips e bairro acima do mapa, pulsos

**Files:**
- Modify: `index.html`, `js/dashboard.js`, `js/app.js`, `css/styles.css`
- Delete: `js/painel.js` (e o seu `<script>`)

**Interfaces:**
- Consumes: Tasks 2, 3 e 4.
- Produces:
  - no `index.html`, as telas `#tela-painel` (o atual `<main class="centro">`), `#tela-secretarias` e `#tela-secretaria`, das quais só uma fica visível;
  - `GC.criarDashboard(el, { aoIr(rota), aoAlternarArea, aoClicarNumero, aoSelecionarBairro })` passa a devolver `{ marcarTela(rota), marcarAreas, atualizarFaixa, atualizarBadges, marcarRecorte, marcarNumero, atualizarPulsos(lista), marcarBairro(id) }`.

**O que fazer:**
- **Menu lateral (`#menu`):**
  - logo "VD";
  - `🗺 Painel`;
  - o rótulo `SECRETARIAS`, com o item `Visão geral` e as 7 áreas (emoji e nome);
  - as badges de críticas continuam nas áreas;
  - `marcarTela` destaca o item ativo.
- **Barra acima do mapa (`#filtros`):**
  - "Filtrar:", seguido dos chips `Todas` e das 7 áreas, acumulativos como no menu de hoje (`Todas` limpa);
  - à direita, o `<select>` "📍 Bairro" com "todos" e os 8 bairros, ligado a `selecionarBairro`;
  - o clique no mapa atualiza o select (`marcarBairro`).
- **Fileira `#pulsos`** abaixo da faixa de números:
  - 7 cartões, cada um com `rotulo`, `nivel`, `variacao` + `periodo`, verde ou vermelho por `positivo`, e uma borda pelo `status`;
  - clicar num cartão leva a `#/secretaria/<area>`.
- **Remover:**
  - a seção `#painel` (Indicadores), o botão de recolher o painel e a coluna `--painel` do grid;
  - em `app.js`: `painel`, `criarPainel`, `painel.estaAberto/expandir` (no Esc e em `selecionarBairro`) e o `contexto.desempenho` não muda.
- **Troca de tela (`app.js`):**
  - `GC.criarRotas(mostrarTela)` esconde e mostra as `#tela-*`;
  - ao sair do Painel, chama `gaveta.fechar()`; ao voltar, chama `ajustarMapa()`;
  - chama `dashboard.marcarTela`;
  - delega para `telaSecretaria.mostrar(area)` / `telaSecretarias.mostrar()` (Tasks 6 e 8; até lá, telas vazias com o título).
- **Esc:** só age no Painel (gaveta → mapa). Fora dele, fecha a gaveta se estiver aberta e mais nada.
- **`render()`:** passa a chamar `dashboard.atualizarPulsos(store.pulsos())`, e chama a tela visível para redesenhar.

- [ ] **Step 1: Implement** the above.
- [ ] **Step 2: Run** — `node --test "tests/*.test.js"` → PASS; `grep -rn "criarPainel\|painel-agora\|painel\.js" js/ index.html` → vazio.
- [ ] **Step 3: Verify in browser** (CDP):
  1. abre no Painel sem erros;
  2. os chips filtram o mapa e o bloco;
  3. o select de bairro filtra, e clicar num bairro no mapa atualiza o select;
  4. 7 pulsos, e clicar em Saúde muda o hash para `#/secretaria/saude`;
  5. voltar ao Painel mostra o mapa inteiro (os polígonos com largura > 0, Review Focus 1);
  6. F5 em `#/secretaria/saude` continua lá, e o voltar do navegador volta ao Painel (Review Focus 2);
  7. gaveta aberta e troca de tela: a gaveta fecha (Review Focus 4);
  8. o Esc em camadas no Painel continua (gaveta → mapa);
  9. offline sem erros.
- [ ] **Step 4: Commit** — `feat(v2): menu de telas, filtros acima do mapa e cartões de pulso`

---

### Task 6: Página da secretaria

**Files:**
- Create: `js/tela-secretaria.js`
- Modify: `index.html` (o script), `js/app.js`, `css/styles.css`

**Interfaces:**
- Consumes: `store.paginaSecretaria(area)` (Task 2).
- Produces: `GC.criarTelaSecretaria(el, { aoAbrirAlerta(id), aoPerguntar(texto) }) -> { mostrar(pagina), atualizar(pagina) }`.

**O que a página mostra:**
- **Cabeçalho:**
  - emoji e nome da secretaria, mais o selo de status (`Em dia` / `Atenção` / `Crítico`);
  - a linha `Titular: <cargo> · Orçamento 2026: R$ <dotacaoMi> mi · executado <executadoPct>% · base atualizada há <n> min`;
  - o botão `✨ Perguntar`.
- **4 indicadores** em cartões.
- **Gráfico de 12 meses:** Chart.js do tipo `line` com 3 conjuntos:
  - a série, em navy;
  - a meta, numa linha horizontal tracejada verde com o rótulo `meta <valor>`;
  - a projeção, tracejada roxa (`#6d28d9`), ocupando os 2 meses depois de `out` (rótulos `nov*`, `dez*`), com a legenda "projeção da IA".

  O `marco` aparece como uma linha vertical (plugin inline simples) com o texto. Sem `Chart`, vira uma lista em texto: `mês: valor`, mais `meta` e `projeção` (Review Focus 5).
- **Metas do plano de governo:** título, barra de progresso, `progressoPct% · prazo` e um selo de status.
- **Unidades:** tabela com nome, bairro, as 2 métricas e o selo de situação.
- **Alertas da pasta:** lista com o selo do primeiro motivo (se houver), o título e `GC.situacao(o)`. Clicar chama `aoAbrirAlerta(id)`. O app leva ao Painel e chama `detalhar(id)`. Sem alertas: "Nenhum alerta ativo nesta pasta 🎉".
- **Pergunta do Copiloto por área:**
  - `defesa_civil` → "Onde mais alaga este mês?"
  - `infraestrutura` → "Quais bairros têm mais falta de energia?"
  - `saude` → "Como está a lotação das UBS?"
  - `seguranca` → "Como evoluiu a criminalidade?"
  - `mobilidade` → "Onde está o trânsito mais crítico?"
  - `educacao` → "Como está a frequência nas escolas?"
  - `limpeza` → "Onde a coleta de lixo está atrasada?"
- **`atualizar`:** é chamado no `render()` quando a página está visível, para status e alertas acompanharem a cidade. Não recria o gráfico se a área não mudou.

- [ ] **Step 1: Implement** the above.
- [ ] **Step 2: Run** — `node --test "tests/*.test.js"` → PASS.
- [ ] **Step 3: Verify in browser** — para as 7 áreas: título, 4 indicadores, um canvas com largura > 0, 3 metas, unidades e alertas, com 0 erros.
  1. Em Saúde, o gráfico mostra o marco.
  2. Clicar no alerta `oc-13` leva ao Painel com a gaveta aberta.
  3. `✨ Perguntar` em Saúde faz o Copiloto responder sobre a lotação das UBS.
  4. Offline: o gráfico vira lista, sem `undefined`.

  Tire um screenshot da Saúde.
- [ ] **Step 4: Commit** — `feat(v2): página da secretaria com 12 meses, meta, projeção, metas e unidades`

---

### Task 7: Copiloto fora do Painel

**Files:**
- Modify: `js/app.js`

**Interfaces:**
- Consumes: `rotas.ir` (Task 3).

**O que fazer:**
- Em `executar(acao)`, nos tipos `mostrarMapa` e `focarOcorrencia`, e em `perguntar()` quando a resposta tem `mapa`: se a tela atual não for o Painel, primeiro `rotas.ir({ tela: 'painel' })` e só depois a ação, depois de `ajustarMapa` (use o mesmo atraso de 320 ms já usado em `ajustarMapa`).
- "Ver a mais atrasada", na saudação, segue a mesma regra.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify in browser** (Review Focus 3):
  1. Estando em `#/secretaria/saude`, clicar na sugestão "Onde mais alaga este mês?" vai ao Painel e mostra o mapa de calor, com a legenda visível.
  2. "Ver no mapa" numa resposta funciona igual.
  3. 0 erros.
- [ ] **Step 3: Commit** — `feat(v2): ações do Copiloto levam ao Painel quando precisam do mapa`

---

### Task 8: Visão geral das secretarias

**Files:**
- Create: `js/tela-secretarias.js`
- Modify: `index.html`, `js/app.js`, `css/styles.css`

**Interfaces:**
- Consumes:
  - `GC.desenharDesempenho` (Task 4);
  - `store.desempenho(bairro)` e `store.pulsos()`;
  - o `bairro` compartilhado do app.
- Produces: `GC.criarTelaSecretarias(el, { aoSelecionarBairro(id), aoAbrirSecretaria(area), aoVerResolvida(item) }) -> { mostrar(estado), atualizar(estado) }`, com `estado = { bairro, desempenho, pulsos }`.

**O que a tela mostra:**
- **Título:** "Secretarias · desempenho dos últimos 30 dias".
- **Seletor de bairro:** o `<select>` "📍 Bairro", com o mesmo valor do Painel. Mudar aqui chama `aoSelecionarBairro`, que é a mesma função do Painel.
- **Grade com os 7 pulsos**, cada um com o selo de status.
- **Desempenho:** `GC.desenharDesempenho`:
  - `aoClicarArea` → `#/secretaria/<area>`;
  - `aoVerResolvida` → vai ao Painel e chama `mapa.mostrarResolvida(item)`, com o mesmo atraso da Task 7.
- **Filtro de bairro:** quando há bairro selecionado, o título mostra `· 📍 <bairro>`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** — `node --test "tests/*.test.js"` → PASS.
- [ ] **Step 3: Verify in browser:**
  1. `#/secretarias` mostra 7 pulsos, os 3 números, "o que está ruim" e o ranking com 7 linhas.
  2. Clicar na linha da Infraestrutura abre a página dela.
  3. Escolher Vila Nova aqui e voltar ao Painel mantém o select do Painel em Vila Nova, com o mapa filtrado.
  4. Clicar numa resolvida recente vai ao Painel com o marcador verde.
  5. 0 erros, inclusive offline.
- [ ] **Step 4: Commit** — `feat(v2): visão geral das secretarias com desempenho e bairro compartilhado`

---

### Task 9: Roteiro local

**Files:**
- Modify: `docs/roteiro-apresentacao.md` (ignorado pelo git; **não commitar**)

- [ ] **Step 1:** No roteiro curto, ajuste as falas para a navegação nova:
  - a parte 2 menciona os cartões de pulso e os chips acima do mapa;
  - a parte 6 ("Desempenho") passa a ser "Secretarias": abrir a visão geral, depois a Saúde, e mostrar o gráfico de 12 meses com a meta, a projeção e o marco "lembretes ativados", e as metas do plano de governo.

  Mantenha a voz em primeira pessoa e as frases curtas.
- [ ] **Step 2: Verify** — `git status --short docs/` não lista o roteiro.
