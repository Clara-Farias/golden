# Central de alertas + Dados (entrega 3) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As telas "🔔 Alertas" (todas as ocorrências + regras com pausar) e "🗄 Dados" (as tabelas que alimentam o painel), e o "Transformar em alerta" no Copiloto.

**Architecture:**
- **Store** (`js/store.js`): lista completa, estado das regras (pausadas, criadas pelo Copiloto) e ocorrências retidas.
- **Módulo puro** `js/dados.js`: monta as tabelas da tela Dados, o JSON da base e o dicionário.
- **Telas:** `js/tela-alertas.js` e `js/tela-dados.js`.
- **Rotas, menu e app:** ligam as duas telas.
- **Contrato e roteiro da IA:** ganham a ação `criarAlerta`.

**Tech Stack:** HTML + JS clássico (IIFE `window.GC`), `node --test "tests/*.test.js"`.

**Spec:** `docs/specs/2026-10-30-vila-dourada-alertas-dados-design.md`

## Global Constraints

- **Sem commits:** o trabalho é na `main` e o usuário commita.
- **`disparos30d` é estático.** As regras do Copiloto ficam em `regrasCriadas`, começam com 0 disparos e não entram em `GC.alertas30d()`.
- **Pausar regra:** vale para o tipo de ocorrência. `store.adicionar` de um tipo pausado retém a ocorrência. Ao reativar, as retidas entram e emitem `'nova'`.
- **KPI:** "Tempo médio de resolução (30 dias)" = `desempenho(null).resumo.tempoMedioH`.
- **"Transformar em alerta"** só nos 7 temas de secretaria. Payload `{ nome, expressao, fontes, area }`. A mesma pergunta não duplica.
- **Rotas:** `#/alertas`, `#/dados` e `#/dados/<tabela>`. Tabela inválida → `#/dados` com a primeira tabela.
- **Sem bibliotecas novas:** a base sai como `.json` e o dicionário como `.md`.

## Review Focus

1. **Regra pausada e as extras que chegam** (tecla N): a ocorrência fica retida, não aparece no mapa nem nos contadores e não emite evento. Ao reativar, ela entra — Task 1.
2. **Filtros combinados da Central sem resultado** (ex.: Resolvidas + Educação): a tabela mostra "Nada a listar" — Task 4.
3. **Ação na linha da tabela** (Cobrar) não pode abrir a gaveta pelo clique da linha — Task 4.
4. **Tabela `gestao.ocorrencias` ao vivo:** resolver na demo muda o status na prévia. O CSV da tabela sai com o que está na tela — Task 5.
5. **"Transformar em alerta" duas vezes** na mesma resposta não duplica a regra — Task 1 e Task 3.

---

### Task 1: Store — lista completa, regras pausadas/criadas, retidas

**Files:** `js/store.js`. Test `tests/alertas-central.test.js` (novo; carrega `data.js, data-alertas.js, data-secretarias.js, store.js`).

**Interfaces — Produces:**
- `store.todas() -> ocorrencia[]`: todas, inclusive as resolvidas.
- `store.regras() -> Array<{ id, nome, expressao, fontes: string[], disparos30d, area|null, origem: 'automatica'|'copiloto', ativa: boolean, retidas: number, nova: boolean }>`:
  - automáticas: `id` = tipo e `nome` = tipo com a inicial maiúscula;
  - criadas: `id` = `copiloto-<n>`.
- `store.alternarRegra(id) -> boolean`:
  - inverte o estado e emite `{ tipo: 'regra' }`;
  - ao reativar uma regra automática, adiciona as retidas daquele tipo, na ordem (cada uma emite `'nova'`).
- `store.criarRegra({ nome, expressao, fontes, area }) -> { id, criada: boolean }`. Com o mesmo `nome` já existente, devolve `criada: false` e o mesmo id. Quando cria, emite `{ tipo: 'regra' }`.
- `store.adicionar(oc)` passa a devolver `true` quando entrou e `false` quando ficou retida (regra do tipo pausada). Retida não emite evento.

- [ ] **Step 1: tests**

```js
test('todas inclui resolvidas', () => { const s = novo(); s.avancar('oc-05'); assert.ok(s.todas().some((o) => o.id === 'oc-05')); assert.equal(s.todas().length, 24); });
test('regras: automáticas com origem e ativa', () => {
  const r = novo().regras();
  assert.equal(r.filter((x) => x.origem === 'automatica').length, Object.keys(GC.data.regras).length);
  assert.ok(r.every((x) => x.ativa && x.retidas === 0));
});
test('pausar retém ocorrência nova do tipo; reativar libera', () => {
  const s = novo(); const ev = []; s.assinar((e) => ev.push(e.tipo));
  const extra = GC.data.ocorrenciasExtras.find((o) => o.tipo === 'queda de energia');
  s.alternarRegra('queda de energia');
  assert.equal(s.adicionar(extra), false);
  assert.ok(!s.todas().some((o) => o.id === extra.id));
  assert.equal(s.regras().find((x) => x.id === 'queda de energia').retidas, 1);
  s.alternarRegra('queda de energia');
  assert.ok(s.ocorrencias().some((o) => o.id === extra.id));
  assert.deepEqual(ev, ['regra', 'regra', 'nova']);
});
test('criarRegra não duplica e não muda alertas30d', () => {
  const s = novo(); const antes = GC.alertas30d();
  const a = s.criarRegra({ nome: 'Pergunta: Onde mais alaga este mês?', expressao: 'x', fontes: ['f'], area: 'defesa_civil' });
  const b = s.criarRegra({ nome: 'Pergunta: Onde mais alaga este mês?', expressao: 'x', fontes: ['f'], area: 'defesa_civil' });
  assert.equal(a.criada, true); assert.equal(b.criada, false); assert.equal(a.id, b.id);
  const r = s.regras().find((x) => x.id === a.id);
  assert.equal(r.origem, 'copiloto'); assert.equal(r.nova, true); assert.equal(r.disparos30d, 0);
  assert.equal(GC.alertas30d(), antes);
});
```

- [ ] **Step 2–4:** FAIL → implementar → suíte PASS.

---

### Task 2: Tabelas de dados (puro)

**Files:** Create `js/dados.js`. Test `tests/dados.test.js` (carrega também `relatorios.js` e `dados.js`).

**Interfaces — Produces:**
- `GC.tabelasDados(store) -> Array<{ id, nome, descricao, colunas: [{ nome, descricao }], linhas: Array<Array<string|number>> }>`, nesta ordem e com estes ids:
  - `gestao.ocorrencias`
  - `monitoramento.regras`
  - `monitoramento.alertas_mensais`
  - `historico.casos_30d`
  - `gestao.desempenho_30d`
  - `gabinete.orcamento_2026`
  - `planejamento.metas_governo`
  - `secretarias.series_12m`
  - `unidades`
  - `planejamento.bairros`
  - `ouvidoria.satisfacao_bairro`
- `GC.resumoDados(store) -> { tabelas, registros, periodo: '12 meses', atualizadoHaMin }`. `atualizadoHaMin` é o menor de `basesSecretarias`.
- `GC.csvTabela(t) -> string`: BOM, `;`, o mesmo escape do CSV de relatório. Reutilize a função de campo de `relatorios.js`, exposta como `GC.campoCsv`.
- `GC.baseJson(store) -> string`: `{ geradoEm, tabelas: { <id>: { colunas, linhas } } }`.
- `GC.dicionarioMd(store) -> string`: um `## <id>` por tabela, com a descrição e as colunas como lista.

- [ ] **Step 1: tests**

```js
test('11 tabelas, colunas e linhas do mesmo tamanho', () => {
  const t = GC.tabelasDados(novo());
  assert.equal(t.length, 11);
  t.forEach((x) => { assert.ok(x.linhas.length > 0, x.id); assert.ok(x.linhas.every((l) => l.length === x.colunas.length), x.id); });
});
test('coerência: ocorrências = store, alertas mensais = alertasPorMes, casos = historico', () => {
  const s = novo(); const t = Object.fromEntries(GC.tabelasDados(s).map((x) => [x.id, x]));
  assert.equal(t['gestao.ocorrencias'].linhas.length, s.todas().length);
  assert.deepEqual(t['monitoramento.alertas_mensais'].linhas.map((l) => Number(l[1])), [...GC.alertasPorMes()]);
  assert.equal(t['historico.casos_30d'].linhas.length, 7 * 8);
  assert.equal(t['secretarias.series_12m'].linhas.length, 7 * 12);
});
test('ao vivo: status muda na tabela de ocorrências', () => {
  const s = novo(); s.avancar('oc-05');
  const l = GC.tabelasDados(s)[0].linhas.find((x) => x[0] === 'oc-05');
  assert.ok(l.includes('resolvida'));
});
test('resumo, CSV, JSON e dicionário', () => {
  const s = novo(); const r = GC.resumoDados(s);
  assert.equal(r.tabelas, 11);
  assert.equal(r.registros, GC.tabelasDados(s).reduce((n, x) => n + x.linhas.length, 0));
  assert.ok(GC.csvTabela(GC.tabelasDados(s)[1]).startsWith('﻿'));
  assert.equal(Object.keys(JSON.parse(GC.baseJson(s)).tabelas).length, 11);
  assert.match(GC.dicionarioMd(s), /## gestao\.ocorrencias/);
});
```

- [ ] **Step 2–4:** FAIL → implementar → PASS.

---

### Task 3: Contrato e Copiloto — `criarAlerta`

**Files:** `js/contrato.js`, `js/ia-roteiro.js`. Tests `tests/contrato.test.js`, `tests/ia.test.js`.

**Interfaces — Produces:**
- **Contrato:** `TIPOS_ACAO` ganha `criarAlerta`, com o payload válido assim:
  - `nome`: string de até 120;
  - `expressao`: string de até 200;
  - `fontes`: lista de 1 a 8 strings;
  - `area`: um id de área.

  Payload inválido descarta a ação.
- **Roteiro:** nos temas `alagamento`, `energia`, `saude`, `seguranca`, `mobilidade`, `educacao` e `limpeza`, o `comOrigem` acrescenta:
  - a ação `{ rotulo: '🔔 Transformar em alerta', tipo: 'criarAlerta', payload: { nome: 'Pergunta: <texto da pergunta>', expressao: EXPR[tema], fontes, area } }`;
  - `EXPR[tema]` é uma expressão por tema (ex.: `casos_alagamento_bairro > média_30d × 1,3`);
  - `perguntar(texto, ...)` passa o texto ao `comOrigem`.

- [ ] **Step 1: tests**

```js
// contrato
test('criarAlerta válido passa; sem área ou fontes descarta', () => {
  const ok = { rotulo: 'a', tipo: 'criarAlerta', payload: { nome: 'n', expressao: 'e', fontes: ['f'], area: 'saude' } };
  const r = GC.sanearResposta({ texto: 'x', acoes: [ok, { ...ok, rotulo: 'b', payload: { nome: 'n', expressao: 'e', fontes: [], area: 'saude' } }, { ...ok, rotulo: 'c', payload: { nome: 'n', expressao: 'e', fontes: ['f'], area: 'xyz' } }] });
  assert.deepEqual([...r.acoes.map((a) => a.rotulo)], ['a']);
});
// ia
test('temas de secretaria oferecem Transformar em alerta; satisfação não', () => {
  const r = GC.ia.perguntar('Onde mais alaga este mês?', ctx());
  const a = r.acoes.find((x) => x.tipo === 'criarAlerta');
  assert.equal(a.payload.nome, 'Pergunta: Onde mais alaga este mês?');
  assert.equal(a.payload.area, 'defesa_civil');
  assert.deepEqual([...GC.validarResposta(r)], []);
  assert.ok(!GC.ia.perguntar('Como está a satisfação por bairro?', ctx()).acoes?.some((x) => x.tipo === 'criarAlerta'));
});
```

- [ ] **Step 2–4:** FAIL → implementar → suíte PASS.

---

### Task 4: Tela "🔔 Alertas"

**Files:** Create `js/tela-alertas.js`. Modify `index.html` (`#tela-alertas` e o script), `js/rotas.js` (`alertas`), `js/dashboard.js` (item de menu depois de Relatórios, com badge = `store.atencao().todas.length`; `atualizarBadges` aceita esse contador), `js/app.js`, `css/styles.css`. Test `tests/rotas.test.js` (`#/alertas`).

**Interfaces — Produces:** `GC.criarTelaAlertas(el, { aoAgir(id, tipo), aoAbrir(id), aoVerNoMapa(id), aoAlternarRegra(id) }) -> { mostrar(estado), atualizar(estado) }`, com `estado = { kpis, ocorrencias, regras }`.

**O que a tela faz:**
- **Filtros** (estado interno da tela):
  - chips de situação, um por vez: `todas | criticas | estourado | em_campo | resolvidas`;
  - seletores de secretaria e de bairro.
- **Tabela:** colunas Gravidade | Alerta (título + regra em letra menor) | Secretaria | Bairro | Prazo (`GC.prazoRestanteMin` → "estourado há X" / "faltam X" / "—" se resolvida) | Situação (`GC.situacao`) | Ações (`GC.botoesAcao(o, { compacto: true })` + botão "🗺"). Os botões param a propagação. Clicar na linha chama `aoAbrir(id)`. Sem resultado: "Nada a listar".
- **Ordem:** como em `store.atencao` para as que têm motivo, depois gravidade, depois a mais antiga. As resolvidas por último, da mais recente para a mais antiga.
- **Regras** ao lado:
  - para cada regra: a chave (switch), o nome, a expressão em `<code>`, as fontes, "N disparos/30d";
  - etiqueta "pausada · N retidas" quando houver retidas, e "nova" nas do Copiloto.
- **App:**
  - `estado = { kpis: { ativas, estouradas, emAndamento, tempoMedioH }, ocorrencias: store.todas(), regras: store.regras() }`;
  - `aoAbrir` / `aoVerNoMapa` → `noPainel(() => detalhar(id))` / `noPainel(() => focar(id))`;
  - eventos `'regra'` re-renderizam;
  - `novaOcorrencia()` usa o retorno de `store.adicionar`: se retida, `chat.ia({ texto: '🔕 Alerta retido: <título> (regra "<tipo>" pausada).' })`.

- [ ] **Step 1:** teste da rota `#/alertas` (FAIL → PASS). **Step 2:** implementar a tela.
- [ ] **Step 3: Verify in browser:**
  1. o menu tem "🔔 Alertas" com badge;
  2. os 4 KPIs;
  3. a tabela com 24 linhas;
  4. o chip "Prazo estourado" mostra 2;
  5. "Resolvidas" + Educação mostra "Nada a listar";
  6. Cobrar na linha não abre a gaveta e a linha muda de situação;
  7. clicar na linha leva ao Painel com a gaveta aberta;
  8. pausar "Queda de energia" e apertar N duas vezes: a primeira (árvore) entra, a de energia fica retida, aparecem "1 retida" e a mensagem no chat; reativar faz ela entrar;
  9. 0 erros, inclusive offline.

---

### Task 5: Tela "🗄 Dados" e "Transformar em alerta" ligado

**Files:** Create `js/tela-dados.js`. Modify `index.html`, `js/rotas.js` (`dados` e `dados/<id>`), `js/dashboard.js` (item "🗄 Dados" depois de Alertas), `js/app.js` (tela; `executar` trata `criarAlerta` com `store.criarRegra` e responde no chat "🔔 Regra criada…" ou "Essa regra já existe."), `css/styles.css`. Test `tests/rotas.test.js`.

**Interfaces — Produces:** `GC.criarTelaDados(el, { aoAbrirTabela(id) }) -> { mostrar(id, estado), atualizar(estado) }`, com `estado = { resumo, tabelas }`.

**O que a tela faz:**
- 4 KPIs.
- Lista das tabelas, com nome e número de linhas. Clicar → `#/dados/<id>`.
- **Painel da tabela:** nome, descrição, colunas (nome + descrição), prévia das 15 primeiras linhas e `⬇ CSV` (`GC.csvTabela`).
- **No topo:** `⬇ Baixar base completa (.json)` e `📘 Dicionário de dados (.md)`.
- **Downloads:** usam o `baixar` de `tela-relatorios.js`, exposto como `GC.baixarArquivo(conteudo, nome, tipo)`.

- [ ] **Step 1:** testes de rota (`#/dados`, `#/dados/gestao.ocorrencias`, `#/dados/xyz` → primeira tabela). FAIL → PASS.
- [ ] **Step 2:** implementar.
- [ ] **Step 3: Verify in browser:**
  1. o menu tem Dados;
  2. 11 tabelas e o total de registros;
  3. trocar de tabela muda o hash, e o F5 mantém;
  4. a prévia mostra até 15 linhas;
  5. o CSV, o JSON e o MD baixam (interceptando o click);
  6. resolver uma ocorrência muda o status em `gestao.ocorrencias`;
  7. no Copiloto, "Onde mais alaga este mês?" → "🔔 Transformar em alerta" → a regra aparece na Central com a etiqueta "nova", e clicar de novo responde que já existe;
  8. 0 erros, inclusive offline.
- [ ] **Step 4:** atualizar o roteiro local (fora do git) com uma parte curta: "Alertas" (pausar uma regra, apertar N, regra retida) e "Dados" ("os números batem; dá para baixar tudo").
