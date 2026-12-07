# Prefeito cuida das exceções + Desempenho — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o "Acionar" do prefeito por encaminhamento automático com prazo, um bloco "Precisam da sua atenção" com ações de exceção (Cobrar/Priorizar/Gabinete de crise) e uma aba "Desempenho · 30 dias" no painel de Indicadores.

**Architecture:** Toda a regra nova (prazo, estouro, motivos de atenção, ações, avanço automático, métricas) fica em `js/store.js` como funções puras/testáveis; os dados novos ficam em `js/data.js` e `js/data-alertas.js`. As telas (`decisao.js`, `gaveta.js`, `map.js`, `dashboard.js`, `painel.js`) só desenham o que o store devolve, e `app.js` liga tudo e roda o relógio da cidade. A IA continua isolada atrás do contrato (`contrato.js`): o tipo de ação `acionarSecretaria` vira `agir`.

**Tech Stack:** HTML + JS clássico (IIFE `(function (GC){...})(window.GC = window.GC || {})`), Leaflet 1.9.4, Chart.js 4.4.1, testes `node --test "tests/*.test.js"` com o loader `tests/helpers/carregar.js`.

**Spec:** `docs/specs/2026-10-30-vila-dourada-excecoes-design.md`

## Global Constraints

- HTML + JS clássico (sem módulos ES), abre via `file://`, bibliotecas por CDN, português do Brasil, estilo institucional claro.
- Status: `encaminhada` → `em_campo` → `resolvida`. Não pode sobrar `aberta`, `acionada` nem botão/texto "Acionar" em lugar nenhum.
- Prazo por gravidade: crítica 120 min, alta 1440 min, média 4320 min. Meta de prazo: 85%.
- "Prazo estourado" = status `encaminhada` E idade > prazo. Essa é a única regra usada para faixa, recorte, bloco e Cobrar.
- Avanço automático: a cada 20 s, só ocorrências fora do bloco de atenção, sem ação do prefeito e não estouradas; para quando houver ≤ 15 ativas.
- Depois de Cobrar/Priorizar/Gabinete: ciclo de hoje (`AVANCOS_MS = [6000, 16000]`), e as ações somem.
- Desempenho: resolvidas no mês ≤ casos da secretaria em `historico30d`; segue só o filtro de bairro.
- Sem internet: tudo funciona menos o mapa (o stub `mapaOffline` precisa de todo método novo do mapa).
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **O relógio sem eventos:** uma ocorrência estoura o prazo com a tela parada (nenhum evento do store). Faixa, bloco e pino precisam atualizar sozinhos (re-render a cada 30 s) — Task 5.
2. **Gaveta aberta enquanto a ocorrência muda** (cidade sozinha, ação, resolução): a gaveta redesenha com o novo status e os botões certos, sem fechar — Task 5 (verificação no navegador).
3. **Recorte "prazo estourado" ativo e o prefeito cobra:** a ocorrência sai do recorte e o bloco/mapa não quebram com lista vazia — Task 2 (teste `recorte estourado`) e Task 5.
4. **Ação repetida ou fora de hora** (cobrar sem estouro, gabinete sem conjunta, qualquer ação em resolvida, duas ações seguidas): o store recusa e não emite evento — Task 2.
5. **Desempenho com bairro sem histórico de uma secretaria** (divisão por zero na proporção) e bairro sem nenhum estouro: números inteiros, sem `NaN`, frases só quando fazem sentido — Task 3.

---

### Task 1: Dados — prazos, conjuntas, estado inicial e desempenho mensal

**Files:**
- Modify: `js/data.js` (fábrica `oc`, lista de ocorrências, `indicadoresBase`, novo `desempenho30d`, `resolvidasRecentes`)
- Modify: `js/data-alertas.js` (novo `GC.data.prazoMin`)
- Modify: `docs/specs/2026-10-30-vila-dourada-excecoes-design.md` (corte de recorrência, ver Step 3)
- Test: `tests/data.test.js`

**Interfaces:**
- Produces:
  - `GC.data.prazoMin = { critica: 120, alta: 1440, media: 4320 }`
  - ocorrência: `status` = `'encaminhada'` por padrão; `'em_campo'` em `oc-05`, `oc-11`, `oc-14`, `oc-16`, `oc-21`. Campo `areasEnvolvidas: string[]` (sempre presente; `[area]` por padrão; `oc-01` = `['defesa_civil','mobilidade']`, `oc-06` = `['infraestrutura','saude']`).
  - `GC.data.desempenho30d[area] = { resolvidas, noPrazoPct, tempoMedioH, anterior: { resolvidas, noPrazoPct, tempoMedioH } }` para as 7 áreas; Infraestrutura com `noPrazoPct: 62` (única abaixo de 85).
  - `GC.data.resolvidasRecentes = [{ titulo, area, bairroId, haMin, atrasoMin }]` (3 itens, um com `atrasoMin > 0`; `lat/lng` via `posicionar`).
  - `indicadoresBase` fica só com `satisfacaoPct: 72`.

- [ ] **Step 1: Write the failing tests** (troque o teste "status 'aberta'")

```js
test('ocorrências nascem encaminhadas, e 5 já estão em campo', () => {
  const emCampo = GC.data.ocorrencias.filter((o) => o.status === 'em_campo').map((o) => o.id);
  assert.deepEqual(emCampo, ['oc-05', 'oc-11', 'oc-14', 'oc-16', 'oc-21']);
  assert.ok(GC.data.ocorrencias.every((o) => ['encaminhada', 'em_campo'].includes(o.status)));
  assert.ok(GC.data.ocorrenciasExtras.every((o) => o.status === 'encaminhada'));
});
test('areasEnvolvidas: duas conjuntas, o resto só a própria área', () => {
  const todas = [...GC.data.ocorrencias, ...GC.data.ocorrenciasExtras];
  assert.deepEqual(todas.filter((o) => o.areasEnvolvidas.length > 1).map((o) => o.id), ['oc-01', 'oc-06']);
  assert.ok(todas.every((o) => o.areasEnvolvidas[0] === o.area));
});
test('prazoMin por gravidade', () => {
  assert.deepEqual({ ...GC.data.prazoMin }, { critica: 120, alta: 1440, media: 4320 });
});
test('desempenho30d coerente com historico30d', () => {
  for (const a of GC.data.areas) {
    const d = GC.data.desempenho30d[a.id];
    const casos = Object.values(GC.data.historico30d[a.id]).reduce((s, n) => s + n, 0);
    assert.ok(d.resolvidas <= casos && d.anterior.resolvidas > 0, a.id);
    assert.ok(d.noPrazoPct >= 0 && d.noPrazoPct <= 100, a.id);
  }
  assert.deepEqual(GC.data.areas.filter((a) => GC.data.desempenho30d[a.id].noPrazoPct < 85).map((a) => a.id), ['infraestrutura']);
});
```

(Os testes rodam no contexto de `carregar('data.js', 'data-alertas.js')`; `{ ...x }` evita a diferença de protótipo entre contextos do `vm`.)

- [ ] **Step 2: Run to verify fail**

Run: `node --test tests/data.test.js`
Expected: FAIL nos 4 testes novos (status `aberta`, `areasEnvolvidas` indefinido, `prazoMin`/`desempenho30d` indefinidos).

- [ ] **Step 3: Implement the data**

- `oc(...)` passa a gerar `status: 'encaminhada'` e `areasEnvolvidas: [area]`; depois da lista, aplique os 5 `em_campo` e as 2 conjuntas por id.
- `desempenho30d`: números à mão. Os casos de 30 dias por secretaria somam dc 11, infra 15, saúde 13, edu 5, seg 17, mob 23, limp 12, e as resolvidas não podem passar disso.
- **Spec:** na seção "Escolhas feitas pelo Claude", troque "**4+ casos**" por "**6+ casos**" e acrescente a frase: "(com 4+, 10 das 24 ocorrências seriam recorrentes e o bloco perderia o sentido)". Com 6+, as recorrentes são `oc-06`, `oc-07`, `oc-17`, `oc-19` e `oc-20`.

- [ ] **Step 4: Run to verify pass**

Run: `node --test tests/data.test.js`
Expected: PASS (as outras suítes podem quebrar até a Task 2; isso é esperado).

- [ ] **Step 5: Commit**

```bash
git add js/data.js js/data-alertas.js tests/data.test.js docs/specs/2026-10-30-vila-dourada-excecoes-design.md
git commit -m "feat(v2): dados de prazo, conjuntas, estado inicial e desempenho mensal"
```

---

### Task 2: Store — ciclo, prazo, atenção, ações e cidade sozinha

**Files:**
- Modify: `js/store.js`
- Test: `tests/store.test.js` (remover os testes de `acionar` e `decisaoAgora` e reescrevê-los como abaixo)

**Interfaces:**
- Consumes: dados da Task 1.
- Produces:
  - `GC.STATUS = ['encaminhada', 'em_campo', 'resolvida']`
  - `GC.idadeMin(o) -> number` = `(GC.agora() - o.criadaEm) / 60000`
  - `GC.prazoRestanteMin(o) -> number`: `o.prazoMin - idade`, negativo se estourado.
  - `GC.estourada(o) -> boolean`
  - `GC.motivosAtencao(o) -> Array<{ tipo: 'prazo'|'conjunta'|'recorrente', texto: string }>`, na ordem prazo, conjunta, recorrente. Os textos são:
    - `'⏰ Prazo estourado há 3 h'`
    - `'🤝 Envolve 2 secretarias'`
    - `'🔁 7º caso no bairro em 30 dias'` (n = `historico30d + 1`; recorrente = crítica/alta com `historico30d ≥ 6`)
    - Retorna `[]` para resolvida.
  - `GC.acoesDisponiveis(o) -> Array<'cobrar'|'priorizar'|'gabinete'>`. Retorna `[]` se resolvida ou se `o.acaoPrefeito` já existe; senão:
    - `cobrar` se estourada;
    - `gabinete` se conjunta;
    - `priorizar` sempre.
    - Ordem: cobrar, gabinete, priorizar.
  - Campos novos em cada ocorrência do store:
    - `criadaEm` (`agora - abertaHaMin*60000`), `prazoMin`, `acaoPrefeito` (null), `resolvidaEm` (null), `noPrazo` (null);
    - `responsavel`: o primeiro de `GC.data.responsaveis[area]`.
    - `linhaTempo` começa com `Regra disparou automaticamente` e `Encaminhada à {secretaria} · responsável: {cargo}`; as que já estão em campo ganham também `🚧 Equipe em campo`.
  - `store.agir(id, tipo) -> boolean`: só aceita se `tipo` estiver em `GC.acoesDisponiveis(o)`.
    - Grava `o.acaoPrefeito = tipo`; `priorizar` também faz `o.prazoMin = Math.round(o.prazoMin / 2)`.
    - Linha do tempo: `📣 Prefeito cobrou a {sec}`, `⚡ Prefeito priorizou` ou `🚨 Gabinete de crise: {sec1} + {sec2}`.
    - Emite `{ tipo: 'acao', ocorrencia }`.
  - `store.avancar(id)`: `encaminhada → em_campo → resolvida`. Ao resolver, grava `resolvidaEm` e `noPrazo = prazoRestanteMin(o) >= 0` (calculado no momento) e soma em `resolvidasDemo` (interno). Emite `'status'`.
  - `store.passoAutomatico() -> string|null`. Se houver mais de 15 ativas, avança a elegível mais antiga (maior idade) e devolve o id; senão devolve null.
    - Elegível: não resolvida, sem `acaoPrefeito`, sem motivos de atenção e não estourada.
  - `store.atencao(areas, bairro, recorte) -> { cartoes, todas }`: ativas com motivos, ordenadas por:
    1. primeiro motivo (prazo, conjunta, recorrente);
    2. dentro de prazo, o mais estourado primeiro (`prazoRestanteMin` crescente);
    3. depois crítica antes de alta antes de média;
    4. depois a mais antiga.

    `cartoes` = as 3 primeiras. Substitui `decisaoAgora`, que deve ser removido.
  - `RECORTES = { criticas, estourado: GC.estourada, andamento: status === 'em_campo' }`
  - `store.kpis(area, bairro) -> { criticas, estouradas, emAndamento, satisfacaoPct, noPrazoPct, tempoMedioH }`. Sai `abertas`, `resolvidasHoje`, `slaPct` e `tempoMedioRespostaMin`. `noPrazoPct` e `tempoMedioH` vêm de `store.desempenho(bairro).resumo` (Task 3); até lá, devolva `null`.
  - `store.adicionar(oc)`: cria a ocorrência encaminhada, com `criadaEm = agora` (as extras têm `abertaHaMin: 1`).
  - `GC.textoSecretaria(o, etapa)` com as etapas: `'em_campo'`, `'resolvida'`, `'cobrada'`, `'priorizada'` e `'gabinete'` (este último recebe um 3º argumento `areaId`, a secretaria que confirma).

- [ ] **Step 1: Write the failing tests** (relógio controlável: `GC.agora = () => agora` com `let agora = Date.now()` antes de criar o store)

```js
test('nasce encaminhada com responsável, prazo e linha do tempo', () => {
  const o = novo().store.buscar('oc-01');
  assert.equal(o.status, 'encaminhada');
  assert.equal(o.responsavel, GC.data.responsaveis.defesa_civil[0]);
  assert.equal(o.prazoMin, 120);
  assert.match(o.linhaTempo[1].texto, /^Encaminhada à Defesa Civil · responsável: /);
});
test('estourada só quando encaminhada e passou do prazo', () => {
  const { store } = novo();
  assert.equal(GC.estourada(store.buscar('oc-13')), true);   // crítica, 240 min
  assert.equal(GC.estourada(store.buscar('oc-22')), true);   // alta, 4320 min
  assert.equal(GC.estourada(store.buscar('oc-06')), false);  // crítica, 80 min
  agora += 41 * 60000;
  assert.equal(GC.estourada(store.buscar('oc-06')), true);   // passou de 120
  assert.equal(GC.estourada(store.buscar('oc-05')), false);  // em campo nunca conta
});
test('motivosAtencao: prazo, conjunta e recorrente', () => {
  const { store } = novo();
  assert.deepEqual(GC.motivosAtencao(store.buscar('oc-13')).map((m) => m.tipo), ['prazo']);
  assert.deepEqual(GC.motivosAtencao(store.buscar('oc-06')).map((m) => m.tipo), ['conjunta', 'recorrente']);
  assert.equal(GC.motivosAtencao(store.buscar('oc-17'))[0].texto, '🔁 8º caso no bairro em 30 dias');
  assert.equal(GC.motivosAtencao(store.buscar('oc-01'))[0].texto, '🤝 Envolve 2 secretarias');
  assert.deepEqual(GC.motivosAtencao(store.buscar('oc-10')), []);
});
test('atencao abre com 3+ cartões e os três motivos', () => {
  const { todas, cartoes } = novo().store.atencao([], null);
  assert.equal(cartoes.length, 3);
  assert.deepEqual(cartoes.map((o) => o.id).slice(0, 2), ['oc-22', 'oc-13']); // mais estourado primeiro
  const tipos = new Set(todas.map((o) => GC.motivosAtencao(o)[0].tipo));
  assert.deepEqual([...tipos].sort(), ['conjunta', 'prazo', 'recorrente']);
});
test('acoesDisponiveis por situação', () => {
  const { store } = novo();
  assert.deepEqual(GC.acoesDisponiveis(store.buscar('oc-13')), ['cobrar', 'priorizar']);
  assert.deepEqual(GC.acoesDisponiveis(store.buscar('oc-06')), ['gabinete', 'priorizar']);
  assert.deepEqual(GC.acoesDisponiveis(store.buscar('oc-10')), ['priorizar']);
});
test('agir: uma ação por ocorrência, registra e emite', () => {
  const { store, eventos } = novo();
  assert.equal(store.agir('oc-10', 'cobrar'), false, 'cobrar sem estouro');
  assert.equal(store.agir('oc-10', 'gabinete'), false, 'gabinete sem conjunta');
  assert.equal(store.agir('oc-13', 'cobrar'), true);
  assert.equal(store.agir('oc-13', 'priorizar'), false, 'segunda ação');
  assert.equal(store.agir('oc-999', 'cobrar'), false);
  assert.deepEqual(eventos.map((e) => e.tipo), ['acao']);
  assert.match(store.buscar('oc-13').linhaTempo.at(-1).texto, /^📣 Prefeito cobrou a /);
  assert.deepEqual(GC.acoesDisponiveis(store.buscar('oc-13')), []);
});
test('priorizar corta o prazo pela metade', () => {
  const { store } = novo();
  store.agir('oc-10', 'priorizar');
  assert.equal(store.buscar('oc-10').prazoMin, 2160);
});
test('cobrada sai do bloco ao ir a campo; recorrente só ao resolver', () => {
  const { store } = novo();
  store.agir('oc-13', 'cobrar'); store.avancar('oc-13');
  assert.ok(!store.atencao([], null).todas.some((o) => o.id === 'oc-13'));
  store.agir('oc-17', 'priorizar'); store.avancar('oc-17');
  assert.ok(store.atencao([], null).todas.some((o) => o.id === 'oc-17'));
  store.avancar('oc-17');
  assert.ok(!store.atencao([], null).todas.some((o) => o.id === 'oc-17'));
});
test('agir em resolvida é recusado', () => {
  const { store } = novo();
  store.avancar('oc-05');
  assert.equal(store.agir('oc-05', 'priorizar'), false);
});
test('recorte estourado e kpis.estouradas', () => {
  const { store } = novo();
  assert.deepEqual(store.ocorrencias([], null, 'estourado').map((o) => o.id).sort(), ['oc-13', 'oc-22']);
  assert.equal(store.kpis().estouradas, 2);
  store.agir('oc-13', 'cobrar'); store.avancar('oc-13');
  assert.equal(store.kpis().estouradas, 1);
  assert.equal(store.kpis().emAndamento, 6);
});
test('passoAutomatico ignora exceções e para em 15 ativas', () => {
  const { store } = novo();
  const avancadas = [];
  let id;
  while ((id = store.passoAutomatico())) avancadas.push(id);
  const atencaoIds = new Set(['oc-13', 'oc-22', 'oc-01', 'oc-06', 'oc-07', 'oc-17', 'oc-19', 'oc-20']);
  assert.ok(avancadas.every((x) => !atencaoIds.has(x)));
  assert.equal(store.ocorrencias().length, 15);
});
test('ao resolver grava noPrazo', () => {
  const { store } = novo();
  store.agir('oc-13', 'cobrar'); store.avancar('oc-13'); store.avancar('oc-13');
  assert.equal(store.buscar('oc-13').noPrazo, false);
  store.avancar('oc-05');
  assert.equal(store.buscar('oc-05').noPrazo, true);
});
```

Mantenha (ajustando `acionar` → `agir`/`avancar`) os testes que já existem de filtros, `porSecretaria`, imutabilidade dos dados originais e `adicionar`.

- [ ] **Step 2: Run to verify fail**

Run: `node --test tests/store.test.js`
Expected: FAIL (`GC.estourada is not a function`, `store.agir is not a function`, status `aberta`…).

- [ ] **Step 3: Implement in `js/store.js`** as Interfaces above. Remove `acionar`, `decisaoAgora`, `resolvidasHoje`, `PESO` of 2 levels (now `{ critica: 0, alta: 1, media: 2 }`).

- [ ] **Step 4: Run to verify pass**

Run: `node --test tests/store.test.js tests/data.test.js tests/alertas.test.js`
Expected: PASS. (`ia.test.js` é da Task 4.)

- [ ] **Step 5: Commit**

```bash
git add js/store.js tests/store.test.js
git commit -m "feat(v2): store com encaminhamento automático, prazo, atenção e ações do prefeito"
```

---

### Task 3: Store — desempenho de 30 dias

**Files:**
- Modify: `js/store.js`
- Test: `tests/store.test.js`

**Interfaces:**
- Consumes: `GC.data.desempenho30d`, `GC.data.resolvidasRecentes`, `historico30d`, `tendencias`, `satisfacaoPorBairro`, `resolvidasDemo` e `GC.estourada` (Task 2).
- Produces: `store.desempenho(bairro) -> { resumo, ruim, secretarias, recentes, escopoCidade }`
  - `resumo = { resolvidas, resolvidasAnt, noPrazoPct, noPrazoPctAnt, tempoMedioH, tempoMedioHAnt }`
    - `noPrazoPct` = média ponderada pelas resolvidas, somando as resolvidas da demo (que têm `noPrazo`). Inteiro.
    - `tempoMedioH` = média ponderada com 1 casa decimal. As resolvidas da demo entram com a idade na hora de resolver.
  - `secretarias = [{ area, resolvidas, noPrazoPct, tempoMedioH, atrasadas, pior }]`
    - Ordem: `noPrazoPct` crescente.
    - `pior` = true só na primeira, e só se ela estiver abaixo de 85.
    - `atrasadas` = estouradas agora, no bairro se houver.
  - Com bairro:
    - `resolvidas` = `Math.round(resolvidas * hist[area][bairro] / soma(hist[area]))`, com 0 quando a soma é 0. As da demo daquele bairro entram inteiras.
    - `noPrazoPct` e `tempoMedioH` continuam sendo os da cidade.
    - `escopoCidade = true` (a tela mostra "(cidade)").
  - `ruim: string[]` (≤ 3):
    - **Cidade:**
      - `'Infraestrutura: só 62% no prazo (meta 85%)'` — a pior abaixo de 85, se houver;
      - `'Vila Nova: 2 prazos estourados agora'` — o bairro com mais estourados, se ≥ 1; no singular, "1 prazo estourado agora";
      - `` `${t.rotulo}: ${t.valor}` `` — a tendência com `positivo: false` e maior `|variacao|`.
    - **Bairro:**
      - `'2 prazos estourados agora no bairro'`, se ≥ 1;
      - `'Mobilidade: 9 casos no bairro em 30 dias'` — a área com mais casos no bairro, se ≥ 1;
      - `'Satisfação de 58% (cidade: 72%)'`, se estiver abaixo da cidade.
  - `recentes`: as resolvidas da demo (as mais novas primeiro) seguidas de `GC.data.resolvidasRecentes`, no máximo 5.
    - Formato: `{ id|null, titulo, area, bairroId, haMin, atrasoMin, lat, lng }`.
    - `atrasoMin` = 0 se foi no prazo. Para uma resolvida da demo, `atrasoMin = max(0, -prazoRestanteMin)` no momento em que resolveu.
    - Com bairro, só as daquele bairro.
- `store.kpis` passa a preencher `noPrazoPct`/`tempoMedioH` com `desempenho(bairro).resumo`.

- [ ] **Step 1: Write the failing tests**

```js
test('desempenho da cidade: resumo, pior e frases', () => {
  const d = novo().store.desempenho(null);
  const soma = Object.values(GC.data.desempenho30d).reduce((s, x) => s + x.resolvidas, 0);
  assert.equal(d.resumo.resolvidas, soma);
  assert.equal(d.secretarias[0].area, 'infraestrutura');
  assert.equal(d.secretarias[0].pior, true);
  assert.equal(d.secretarias.filter((s) => s.pior).length, 1);
  assert.equal(d.ruim[0], 'Infraestrutura: só 62% no prazo (meta 85%)');
  assert.ok(d.ruim.length <= 3);
  assert.equal(d.escopoCidade, false);
});
test('resolver na demo soma no desempenho e aparece em recentes', () => {
  const { store } = novo();
  const antes = store.desempenho(null).resumo.resolvidas;
  store.avancar('oc-05');
  const d = store.desempenho(null);
  assert.equal(d.resumo.resolvidas, antes + 1);
  assert.equal(d.recentes[0].id, 'oc-05');
  assert.equal(d.recentes[0].atrasoMin, 0);
});
test('desempenho por bairro: proporcional, sem NaN, frases do bairro', () => {
  const { store } = novo();
  const d = store.desempenho('vila_nova');
  assert.equal(d.escopoCidade, true);
  assert.ok(d.secretarias.every((s) => Number.isInteger(s.resolvidas) && !Number.isNaN(s.noPrazoPct)));
  assert.ok(d.ruim.includes('Satisfação de 58% (cidade: 72%)'));
  const semCasos = store.desempenho('parque_industrial').secretarias.find((s) => s.area === 'educacao');
  assert.equal(semCasos.resolvidas, 0);
});
test('bairro sem estouro não gera frase de estouro', () => {
  assert.ok(!novo().store.desempenho('bela_vista').ruim.some((f) => f.includes('estourad')));
});
test('kpis traz noPrazoPct do desempenho', () => {
  const { store } = novo();
  assert.equal(store.kpis().noPrazoPct, store.desempenho(null).resumo.noPrazoPct);
});
```

- [ ] **Step 2: Run to verify fail** — `node --test tests/store.test.js` → FAIL with `store.desempenho is not a function`.
- [ ] **Step 3: Implement `desempenho(bairro)`** in `js/store.js` as above.
- [ ] **Step 4: Run to verify pass** — `node --test tests/store.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(v2): métricas de desempenho de 30 dias no store"`

---

### Task 4: Contrato e Copiloto — ação `agir` e tema "desempenho"

**Files:**
- Modify: `js/contrato.js`, `js/ia-roteiro.js`
- Test: `tests/contrato.test.js`, `tests/ia.test.js`

**Interfaces:**
- Consumes: `GC.acoesDisponiveis`, `store.desempenho` (via `contexto.desempenho`).
- Produces:
  - `TIPOS_ACAO = ['mostrarMapa', 'agir', 'focarOcorrencia', 'perguntar']`. O sanitizador aceita `agir` só com `payload.ocorrenciaId` (string) e `payload.acao` ∈ `cobrar|priorizar|gabinete`; caso contrário, descarta a ação.
  - Rótulos: `ROTULO_ACAO = { cobrar: '📣 Cobrar {sec}', priorizar: '⚡ Priorizar', gabinete: '🚨 Gabinete de crise' }`.
  - `sobreOcorrencia(o)`: oferece uma ação `agir` para cada item de `GC.acoesDisponiveis(o)`, mais "Ver no mapa".
  - `aoEvento`:
    - `'nova'`: texto `🚨 Novo alerta: … Já encaminhado à {sec} (prazo {2 h|24 h|72 h}).`, com as ações `agir/priorizar` e "Ver no mapa".
    - O ramo `'acionada'` passa a responder ao evento `'acao'` com o mesmo texto de histórico (≥ 2 casos), mantendo `cenario: 'evento_acao'`.
  - Novo item no ROTEIRO, com `id: 'desempenho'` e `chaves: ['desempenh', 'no prazo', 'atras', 'ranking', 'meta']`. A resposta usa `contexto.desempenho`:
    - texto com a pior secretaria, o seu % e a meta de 85%, e o % da cidade;
    - `grafico` de barras com o % no prazo por secretaria;
    - entrada em `ORIGEM` com fontes `['gestao.ocorrencias', 'gestao.prazos_sla']`.

    Sem `contexto.desempenho`, devolve o texto `'Ainda não tenho os números de desempenho.'`.
  - Nova sugestão: `'Quem está atrasando os prazos?'`.

- [ ] **Step 1: Write the failing tests**

```js
// contrato.test.js
test('agir válido passa; acao desconhecida ou sem id é descartada', () => {
  const r = GC.sanearResposta({ texto: 'x', acoes: [
    { rotulo: 'a', tipo: 'agir', payload: { ocorrenciaId: 'oc-1', acao: 'cobrar' } },
    { rotulo: 'b', tipo: 'agir', payload: { ocorrenciaId: 'oc-1', acao: 'acionar' } },
    { rotulo: 'c', tipo: 'agir', payload: { acao: 'priorizar' } },
    { rotulo: 'd', tipo: 'acionarSecretaria', payload: { ocorrenciaId: 'oc-1' } },
  ] });
  assert.deepEqual(r.acoes.map((a) => a.rotulo), ['a']);
});
// ia.test.js (substituem os testes de acionarSecretaria)
test('sobreOcorrencia oferece as ações disponíveis', () => {
  const r = GC.ia.perguntar('x', { ocorrencias: store.ocorrencias(), ocorrenciaFoco: 'oc-13' });
  assert.deepEqual(r.acoes.filter((a) => a.tipo === 'agir').map((a) => a.payload.acao), ['cobrar', 'priorizar']);
});
test('depois de agir, não oferece ação de novo', () => {
  store.agir('oc-13', 'cobrar');
  const r = GC.ia.perguntar('x', { ocorrencias: store.ocorrencias(), ocorrenciaFoco: 'oc-13' });
  assert.ok(!r.acoes.some((a) => a.tipo === 'agir'));
});
test("aoEvento 'nova' fala em encaminhado e oferece priorizar", () => {
  const r = GC.ia.aoEvento({ tipo: 'nova', ocorrencia: novaExtra }, {});
  assert.match(r.texto, /Já encaminhado à .+ \(prazo 2 h\)/);
  assert.equal(r.acoes[0].payload.acao, 'priorizar');
});
test('tema desempenho usa contexto.desempenho', () => {
  const r = GC.ia.perguntar('Quem está atrasando os prazos?', { desempenho: store.desempenho(null) });
  assert.equal(r.cenario, 'desempenho');
  assert.match(r.texto, /Infraestrutura/);
  assert.equal(r.grafico.dados.length, 7);   // ajuste ao formato de grafico já usado no roteiro
  assert.ok(r.fontes.includes('gestao.prazos_sla'));
});
test('nenhuma resposta do roteiro usa acionarSecretaria', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'ia-roteiro.js'), 'utf8');
  assert.ok(!/acionarSecretaria|Acionar /.test(src));
});
```

(`novaExtra` = a 1ª de `GC.data.ocorrenciasExtras` depois de `store.adicionar`. `oc-25` é crítica, por isso o prazo é de 2 h. O formato de `grafico` deve seguir o que os outros cenários do roteiro já usam.)

- [ ] **Step 2: Run to verify fail** — `node --test tests/contrato.test.js tests/ia.test.js` → FAIL.
- [ ] **Step 3: Implement** in `js/contrato.js` and `js/ia-roteiro.js` as above.
- [ ] **Step 4: Run to verify pass** — `node --test "tests/*.test.js"` → todas PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(v2): Copiloto oferece cobrar/priorizar/gabinete e responde sobre desempenho"`

---

### Task 5: Telas da exceção — faixa, bloco, gaveta, mapa e relógio da cidade

**Files:**
- Modify: `js/dashboard.js`, `js/decisao.js`, `js/gaveta.js`, `js/map.js`, `js/app.js`, `css/styles.css`

**Interfaces:**
- Consumes: Tasks 2 e 4.
- Produces:
  - Callback único de ação: `aoAgir(id: string, tipo: 'cobrar'|'priorizar'|'gabinete')`, que substitui `aoAcionar` em `criarDecisao`, `criarGaveta` e `criarMapa`.
  - Helper compartilhado `GC.botoesAcao(o) -> string`, em `js/store.js` ao lado de `acoesDisponiveis`. Ele gera `<button type="button" class="btn-acao" data-acao="cobrar">📣 Cobrar</button>…`, e as três telas usam o helper e delegam o clique por `[data-acao]`.
  - `GC.situacao(o) -> string` (texto puro):
    - `'📡 Encaminhada há 5 h · prazo era 2 h · sem equipe em campo'` — estourada;
    - `'📡 Encaminhada · faltam 9 h'`;
    - `'🚧 Em campo'`;
    - após uma ação, `'📣 Cobrada · equipe a caminho'`, `'⚡ Priorizada'` ou `'🚨 Gabinete convocado'`.

**O que cada tela faz:**
- **dashboard.js:** o número `abertas`/`aguardando ação` vira `{ chave: 'estouradas', rotulo: 'prazo estourado', classe: 'alerta', recorte: 'estourado', dica: 'Mostrar só as com prazo estourado' }`.
- **app.js:**
  - `ROTULO_RECORTE.estourado = '⏰ prazo estourado'`;
  - `render()` usa `store.atencao`.
- **decisao.js:**
  - Cabeçalho: `👁️ Precisam da sua atenção` e `<small>o que fugiu do normal</small>`. O vazio: `Nada fugiu do normal agora 🎉`.
  - Cartão:
    - selo do 1º motivo (`.motivo.m-prazo|m-conjunta|m-recorrente`) e os outros como `.motivo-mini`;
    - meta: gravidade · secretaria(s) envolvida(s) · bairro;
    - título;
    - linha `GC.situacao(o)`;
    - `GC.botoesAcao(o)` e `Ver detalhes →`.
  - Lista compacta: o selo do motivo e os botões.
- **gaveta.js:**
  - O `<select>` de responsável sai; o responsável aparece fixo.
  - Logo abaixo do título, uma faixa `.gaveta-prazo`: `⏰ Estourado há X (prazo de crítica: 2 h)` ou `⏳ Faltam X`, mais `👤 {responsável}` e uma barra (`width = min(100, idade/prazo*100)%`, laranja quando estourada).
  - Status: `{ encaminhada: '📡 Encaminhada', em_campo: '🚧 Equipe em campo', resolvida: '✅ Resolvida' }`.
  - Botões: `GC.botoesAcao(o)` (com o rótulo "📣 Cobrar {sec}" na gaveta) e `✨ Perguntar à IA`.
- **map.js:**
  - `STATUS`/`BADGE`/`SITUACAO` para os novos status (badge 🚧 só em campo).
  - `pulsar` quando `GC.estourada(o)`; o resumo do hover usa `GC.situacao(o)`.
  - Popup: `GC.botoesAcao(o)` + `Ver detalhes →`. A assinatura de redesenho inclui `acaoPrefeito` e `GC.estourada(o)`.
- **app.js (ligação):**
  - `agir(id, tipo)`:
    - `store.agir`; se recusar, nada acontece.
    - No evento `'acao'`, o chat mostra `GC.textoSecretaria(o, 'cobrada'|'priorizada')`, ou uma mensagem por área em `areasEnvolvidas` com `GC.textoSecretaria(o, 'gabinete', areaId)`.
    - Depois agenda `AVANCOS_MS.forEach(ms => setTimeout(() => store.avancar(o.id), ms))`.
  - `executar` trata `acao.tipo === 'agir'` → `agir(p.ocorrenciaId, p.acao)`.
  - `setInterval(() => { if (!store.passoAutomatico()) render(); }, 20000)` — o passo emite `'status'`, que já renderiza; sem passo, o re-render pega estouros novos (Review Focus 1).
  - Saudação: `${saudacao()}, prefeito. Vila Dourada tem ${k.criticas} ocorrências críticas e ${k.estouradas} com prazo estourado. As secretarias já recebem tudo automaticamente; abaixo do mapa ficam só as que precisam da sua atenção.` Ação: `Ver a mais atrasada` → focar a 1ª de `store.atencao().cartoes`.
  - `contexto()` inclui `desempenho: store.desempenho(bairro)`.
  - Remover `acionar`, `DESCRICAO_STATUS` e o ramo `'acionada'`.
- **css:** selos `.motivo*`, `.btn-acao`, `.gaveta-prazo` e a barra, seguindo as cores do mockup (prazo `#fff7ed/#c2410c`, conjunta `#eef2ff/#3730a3`, recorrente `#fef2f2/#b91c1c`).

- [ ] **Step 1: Implement** the above.
- [ ] **Step 2: Run the suite** — `node --test "tests/*.test.js"` → PASS. Depois, `grep -rn "acionar\|Acionar\|aberta'\|acionada" js/` → só a classe CSS `aberta` da gaveta.
- [ ] **Step 3: Verify in browser** (CDP harness do scratchpad, `URL=file:///C:/projects/golden-city/index.html`). Cenário:
  1. Abertura sem erros: faixa com "2 prazo estourado"; bloco com 3 cartões, o 1º `oc-22` com selo ⏰.
  2. Clicar "prazo estourado": o mapa mostra 2 pontos; clicar de novo volta.
  3. Abrir a gaveta da `oc-13`: faixa de prazo laranja e botões Cobrar e Priorizar. Clicar Cobrar: chat da secretaria; os botões somem sem a gaveta fechar; ~6 s depois, status "Equipe em campo" na gaveta aberta (Review Focus 2) e a `oc-13` fora do bloco.
  4. Gabinete na `oc-06`: duas mensagens de secretaria no chat.
  5. Popup de um ponto: Priorizar + Ver detalhes, sem "Acionar".
  6. Offline (`--offline`): bloco e gaveta funcionam, sem erro.
  7. Esc em camadas continua igual (gaveta → mapa → painel).
- [ ] **Step 4: Commit** — `git commit -m "feat(v2): telas do prefeito cuidando das exceções e cidade andando sozinha"`

---

### Task 6: Aba "Desempenho · 30 dias" no painel

**Files:**
- Modify: `index.html` (abas e o contêiner `#painel-desempenho` no painel), `js/painel.js`, `js/map.js`, `js/app.js`, `css/styles.css`

**Interfaces:**
- Consumes: `store.desempenho(bairro)` (Task 3).
- Produces:
  - `painel.atualizar(estado)` recebe também `estado.desempenho`.
  - `GC.criarPainel` ganha os callbacks `aoFiltrarArea(areaId)` (linha do ranking; o app chama `alternarArea(areaId)` só se a área ainda não estiver no filtro) e `aoVerResolvida(item)`.
  - Aba lembrada em `localStorage['gc.painelAba']` (`'agora' | 'desempenho'`), com try/catch.
  - `mapa.mostrarResolvida({ lat, lng, titulo, haMin, atrasoMin })`:
    - voa até o ponto e abre um marcador verde temporário com `✅ {titulo} · resolvida há X · no prazo|X atrasada`;
    - `limparEVoltar` e `temAlgoAberto` passam a considerar esse marcador.
    - No `mapaOffline`, vira `nada`.

**Conteúdo da aba** (copy fixa do mockup):
1. Três números: `resolvidas`, `no prazo`, `tempo médio`, cada um com `▲/▼` e a variação contra o mês anterior. O % mostra a diferença em "p.p." e o tempo em "h". Verde quando melhorou (mais resolvidas, mais % no prazo, menos tempo).
2. `⚠️ O que está ruim`: lista de `ruim`. Fica oculta se a lista estiver vazia.
3. `Secretarias`: tabela com resolvidas, no prazo, tempo e atrasadas. A linha `.pior` fica em vermelho; com `escopoCidade`, os cabeçalhos de % e tempo ganham "(cidade)".
4. `✅ Resolvidas recentemente`: `titulo · Secretaria · há X · no prazo | ⏰ X atrasada`.

- [ ] **Step 1: Implement** the above. A aba "Agora" fica idêntica à de hoje.
- [ ] **Step 2: Run the suite** — `node --test "tests/*.test.js"` → PASS.
- [ ] **Step 3: Verify in browser:**
  1. Trocar para Desempenho: os 3 números e a 1ª frase "Infraestrutura: só 62%…".
  2. Clicar na linha da Infraestrutura: o mapa filtra e o ranking continua com 7 linhas.
  3. Clicar num bairro: as colunas mostram "(cidade)" e as frases são do bairro.
  4. Resolver uma ocorrência (cobrar e esperar ~16 s): ela aparece no topo de "Resolvidas recentemente".
  5. Clicar nela: o marcador verde aparece no mapa, e Esc o limpa e volta o mapa.
  6. Recarregar: a aba escolhida continua.
  7. Offline: a aba funciona.
- [ ] **Step 4: Commit** — `git commit -m "feat(v2): aba Desempenho com resolvidas, o que está ruim e ranking das secretarias"`

---

### Task 7: Roteiro de apresentação

**Files:**
- Modify: `docs/roteiro-apresentacao.md`

- [ ] **Step 1: Atualizar o roteiro**, mantendo a voz em primeira pessoa e a estrutura atual:
  - **Parte 1:** acrescentar a ideia de que *"o prefeito não deve ser o gargalo: o sistema encaminha sozinho e ele só entra no que precisa dele"*, com as referências do COR, de Seul e do 311.
  - **Seção 2:** passa a ser "Precisam da sua atenção", explicando os três selos.
  - **Seção 4:** "Agir" vira Cobrar/Priorizar/Gabinete. O passo a passo usa a `oc-13` (cobrar) e a `oc-06` (gabinete).
  - **Nova seção:** "Desempenho", depois da IA, mostrando o que foi resolvido, o que está ruim e o ranking.
  - **Tabela de imprevistos e perguntas:** trocar qualquer "Acionar" e acrescentar a pergunta *"Quem define o prazo?"* → "Cada gravidade tem um prazo padrão; na versão real, cada secretaria configura os seus."
- [ ] **Step 2: Verify** — `grep -n "Acionar\|acionar" docs/roteiro-apresentacao.md` → só ocorrências que explicam a mudança, ou nenhuma.
- [ ] **Step 3: Commit** — `git add docs/roteiro-apresentacao.md && git commit -m "docs(v2): roteiro com prefeito cuidando das exceções e aba Desempenho"`
