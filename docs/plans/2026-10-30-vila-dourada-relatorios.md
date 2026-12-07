# Relatórios (entrega 2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tela "📄 Relatórios" com 4 tipos (executivo, secretaria, bairro, alertas), 4 períodos e exportação CSV/PDF, montados ao vivo a partir do store.

**Architecture:**
- `js/relatorios.js`: montagem **pura** (`GC.montarRelatorio(store, opcoes)` → objeto de relatório) e `GC.relatorioCsv(rel)`. Testável no Node.
- `js/tela-relatorios.js`: desenha a barra de tipo e período e o documento, e exporta o CSV (Blob) e o PDF (jsPDF + autotable por CDN).
- `js/rotas.js`: ganha a rota `relatorios`.
- `js/app.js`: liga a tela nova e os atalhos das outras telas.

**Tech Stack:** HTML + JS clássico (IIFE `window.GC`), `node --test "tests/*.test.js"`, jsPDF 2.5.1 e jspdf-autotable 3.8.2 por CDN.

**Spec:** `docs/specs/2026-10-30-vila-dourada-relatorios-design.md`

## Global Constraints

- **Sem commits:** o trabalho é na `main` e o usuário commita.
- **Taxas e tempos** sempre de `store.desempenho(null)` (30 dias). Com outro período, o rótulo diz "(30 dias)".
- **Contagens:**
  - alertas disparados em 30 dias = soma de `GC.data.regras[*].disparos30d`;
  - 90 dias / 12 meses = soma de `GC.data.alertasPorMes` (11 meses escritos à mão + o último calculado);
  - 7 dias = round(30d × 7/30);
  - resolvidas = resolvidas de 30 dias × (alertas do período ÷ alertas de 30 dias).
- **Datas do período:**
  - 7 e 30 dias: em dias até `GC.agora()`;
  - 90 dias: `ago/2026 a out/2026`;
  - 12 meses: `nov/2025 a out/2026`.
- **Rota:** `#/relatorios/<tipo>/<alvo>/<periodo>`, com `tipo ∈ executivo|secretaria|bairro|alertas`, `periodo ∈ 7|30|90|12m` e `alvo` = área, bairro ou `-`. Qualquer coisa inválida → `executivo/-/30`.
- **Recomendações:** no máximo 5, nesta ordem: estouradas → secretaria abaixo de 85% → meta crítica → conjunta sem gabinete. Cada uma cita quem, o quê e o número.
- **Sem jsPDF:** o botão PDF fica desabilitado com a dica "Exportar PDF precisa de internet", e o CSV funciona.
- **CSV:** com BOM, separado por `;`, aspas quando o campo tem `;`, aspas ou quebra de linha.

## Review Focus

1. Relatório aberto enquanto a cidade anda: o "30 dias" acompanha a visão geral — Task 4 (navegador).
2. Rota inválida ou incompleta (`#/relatorios/bairro/xyz/45`) → executivo 30 dias, sem erro — Task 1.
3. Secretaria ou bairro sem nada para listar (sem alertas ativos, sem unidades no bairro): a seção mostra "Nada a listar", não uma tabela vazia — Task 2.
4. Acentos e emoji no PDF: o jsPDF com a fonte padrão não desenha emoji. O texto do PDF tira os emoji e mantém os acentos — Task 4.
5. Exportar duas vezes seguidas ou trocar o tipo durante a exportação: o arquivo tem o relatório que está na tela — Task 4.

---

### Task 1: Dados e rota

**Files:** Modify `js/data-alertas.js`, `js/rotas.js`. Test `tests/relatorios.test.js` (new) e `tests/rotas.test.js`.

**Interfaces — Produces:**
- `GC.data.alertasMensaisAnteriores: number[11]` (nov/2025–set/2026). Escrito à mão; cada valor fica entre 70 e 110.
- `GC.alertasPorMes() -> number[12]`: os 11 anteriores mais `GC.alertas30d()`.
- `GC.alertas30d() -> number`: soma de `disparos30d`.
- `GC.areaDoTipo(tipo) -> areaId | null`, usando `GC.data.ocorrencias` e `ocorrenciasExtras`.
- `GC.lerRota('#/relatorios/...')` → `{ tela: 'relatorios', tipo, alvo, periodo }`, com o alvo validado conforme o tipo. `GC.hashDe` faz o inverso.

- [ ] **Step 1: tests**

```js
test('alertas30d = soma das regras; alertasPorMes tem 12 e termina nele', () => {
  const soma = Object.values(GC.data.regras).reduce((s, r) => s + r.disparos30d, 0);
  assert.equal(GC.alertas30d(), soma);
  const m = GC.alertasPorMes();
  assert.equal(m.length, 12);
  assert.equal(m[11], soma);
});
test('areaDoTipo', () => {
  assert.equal(GC.areaDoTipo('alagamento'), 'defesa_civil');
  assert.equal(GC.areaDoTipo('xyz'), null);
});
// rotas.test.js
test('rota de relatórios: válida e inválida', () => {
  assert.deepEqual({ ...GC.lerRota('#/relatorios/secretaria/saude/90') }, { tela: 'relatorios', tipo: 'secretaria', alvo: 'saude', periodo: '90' });
  assert.deepEqual({ ...GC.lerRota('#/relatorios') }, { tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30' });
  assert.deepEqual({ ...GC.lerRota('#/relatorios/bairro/xyz/45') }, { tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30' });
  assert.equal(GC.hashDe(GC.lerRota('#/relatorios/bairro/centro/12m')), '#/relatorios/bairro/centro/12m');
});
```

- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** `node --test "tests/*.test.js"` → PASS.

---

### Task 2: Montagem dos 4 relatórios

**Files:** Create `js/relatorios.js`. Test `tests/relatorios.test.js`.

**Interfaces — Produces:**
- `GC.montarRelatorio(store, { tipo, alvo, periodo }) -> { tipo, titulo, subtitulo, periodo: { rotulo, de, ate }, kpis: [{ rotulo, valor, detalhe? }], resumo: string, secoes: [Secao], fontes: string[] }`.
- Uma `Secao` tem `{ titulo, tipo: 'tabela'|'lista'|'barras', vazio?: string }` e um destes formatos:
  - `tabela`: `colunas: string[]`, `linhas: string[][]`;
  - `lista`: `itens: string[]`, numerada em Recomendações;
  - `barras`: `itens: [{ rotulo, valor: number, texto }]`, com `valor` de 0 a 100.
- Lista ou tabela vazia → `vazio: 'Nada a listar'`.
- `GC.recomendacoes(store) -> string[]` (≤ 5).
- Títulos:
  - "Relatório executivo do Gabinete";
  - "Relatório da <secretaria.nome>";
  - "Relatório do bairro <nome>";
  - "Relatório de alertas e monitoramento".

- [ ] **Step 1: tests** (relógio fixo como em `tests/store.test.js`; carregar `data.js, data-alertas.js, data-secretarias.js, store.js, relatorios.js`)

```js
for (const tipo of ['executivo', 'secretaria', 'bairro', 'alertas']) for (const periodo of ['7', '30', '90', '12m']) {
  test(`${tipo} ${periodo}: estrutura completa`, () => {
    const alvo = { secretaria: 'saude', bairro: 'centro' }[tipo] || '-';
    const r = GC.montarRelatorio(novo(), { tipo, alvo, periodo });
    assert.ok(r.titulo && r.resumo && r.fontes.length);
    assert.ok(r.kpis.length >= 4 && r.kpis.length <= 6);
    assert.ok(r.secoes.length >= 2);
    assert.ok(!JSON.stringify(r).includes('undefined') && !JSON.stringify(r).includes('NaN'));
  });
}
test('30 dias bate com a visão geral', () => {
  const s = novo();
  const r = GC.montarRelatorio(s, { tipo: 'executivo', alvo: '-', periodo: '30' });
  const d = s.desempenho(null).resumo;
  assert.equal(r.kpis.find((k) => k.rotulo.startsWith('Resolvidas')).valor, String(d.resolvidas));
  assert.equal(r.kpis.find((k) => k.rotulo.startsWith('No prazo')).valor, `${d.noPrazoPct}%`);
});
test('90 dias e 12 meses: resolvidas seguem a curva de alertas; período em meses', () => {
  const s = novo();
  const r = GC.montarRelatorio(s, { tipo: 'executivo', alvo: '-', periodo: '12m' });
  assert.equal(r.periodo.rotulo, 'nov/2025 a out/2026');
  assert.equal(GC.montarRelatorio(s, { tipo: 'alertas', alvo: '-', periodo: '90' }).periodo.rotulo, 'ago/2026 a out/2026');
  const m = GC.alertasPorMes();
  const esperado = Math.round(s.desempenho(null).resumo.resolvidas * m.reduce((a, b) => a + b, 0) / m[11]);
  assert.equal(r.kpis.find((k) => k.rotulo.startsWith('Resolvidas')).valor, esperado.toLocaleString('pt-BR'));
});
test('recomendações: ordem e limite, citando números', () => {
  const rec = GC.recomendacoes(novo());
  assert.ok(rec.length <= 5);
  assert.match(rec[0], /^Cobrar a .+ sobre .+ \(estourado há /);
  assert.ok(rec.some((t) => /Pedir plano de ação à Secretaria de Obras e Infraestrutura: 62% no prazo \(meta 85%\)/.test(t)));
});
test('alertas: por secretaria soma o total; por mês só em 90/12m', () => {
  const r30 = GC.montarRelatorio(novo(), { tipo: 'alertas', alvo: '-', periodo: '30' });
  const sec = r30.secoes.find((x) => x.titulo === 'Por secretaria');
  assert.equal(sec.linhas.reduce((s, l) => s + Number(l[1]), 0), GC.alertas30d());
  assert.ok(!r30.secoes.some((x) => x.titulo === 'Por mês'));
  assert.ok(GC.montarRelatorio(novo(), { tipo: 'alertas', alvo: '-', periodo: '12m' }).secoes.some((x) => x.titulo === 'Por mês'));
});
test('bairro sem unidades ou sem ocorrências: seção vazia com aviso', () => {
  const r = GC.montarRelatorio(novo(), { tipo: 'bairro', alvo: 'jardim_das_flores', periodo: '30' });
  assert.ok(r.secoes.some((x) => x.vazio === 'Nada a listar' || (x.linhas && x.linhas.length) || (x.itens && x.itens.length)));
});
test('secretaria: evolução 12 meses = série da página', () => {
  const r = GC.montarRelatorio(novo(), { tipo: 'secretaria', alvo: 'saude', periodo: '12m' });
  const ev = r.secoes.find((x) => x.titulo.startsWith('Evolução'));
  assert.equal(ev.linhas.length, 12);
});
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar `js/relatorios.js` como no spec ("Escolhas feitas pelo Claude"). **Step 4:** suíte PASS.

---

### Task 3: CSV

**Files:** `js/relatorios.js`. Test `tests/relatorios.test.js`.

**Interfaces — Produces:** `GC.relatorioCsv(rel) -> string`. O conteúdo, nesta ordem:
1. o BOM `﻿`;
2. o título e o período;
3. uma linha vazia, `Indicador;Valor` e os KPIs;
4. uma linha vazia e o resumo;
5. para cada seção: uma linha vazia, o título, e então as colunas e linhas, os itens, ou as barras como `rotulo;texto`;
6. uma linha vazia e `Fontes;` com as fontes juntas por `, `.

As linhas são separadas por `\r\n`.

- [ ] **Step 1: tests**

```js
test('CSV: BOM, ; e escape', () => {
  const csv = GC.relatorioCsv({ titulo: 'T; "x"', periodo: { rotulo: 'p' }, kpis: [{ rotulo: 'a', valor: '1' }], resumo: 'r', secoes: [{ titulo: 's', tipo: 'tabela', colunas: ['c1', 'c2'], linhas: [['1;2', 'ok']] }], fontes: ['f'] });
  assert.ok(csv.startsWith('﻿'));
  assert.ok(csv.includes('"T; ""x"""'));
  assert.ok(csv.includes('"1;2";ok'));
  assert.ok(csv.includes('\r\n'));
});
```

- [ ] **Step 2–4:** FAIL → implementar → PASS.

---

### Task 4: Tela de Relatórios, exportação e atalhos

**Files:** Create `js/tela-relatorios.js`. Modify `index.html` (div `#tela-relatorios` com classe `tela tela-rolagem`, os scripts de jsPDF e autotable por CDN, `relatorios.js` e `tela-relatorios.js`), `js/dashboard.js` (item de menu `📄 Relatórios` depois do Painel, rota `{ tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30' }`, ativo em qualquer relatório), `js/app.js`, `js/tela-secretaria.js` (botão "📄 Gerar relatório") e `js/tela-secretarias.js` (botão "📄 Relatório executivo"), `css/styles.css`.

**Interfaces — Produces:** `GC.criarTelaRelatorios(el, { aoMudar(rota) }) -> { mostrar(rota, rel), atualizar(rel) }`.
- **Barra:**
  - chips de tipo;
  - um seletor de secretaria (no tipo secretaria) ou de bairro (no tipo bairro). Trocar o tipo escolhe o primeiro alvo da lista;
  - chips de período;
  - `⬇ CSV` e `⬇ PDF`, este com `disabled` e `title` quando `window.jspdf` não existe.

  Cada mudança chama `aoMudar` com a rota nova. O app faz `rotas.ir`, o que mantém o F5.
- **Documento:**
  - título, subtítulo e período;
  - KPIs em cartões;
  - resumo;
  - seções: tabela; lista (numerada em "Recomendações"); barras (`<div>` com largura em %);
  - fontes no rodapé.
- **CSV:** `Blob` + `<a download>` com o nome `relatorio-<tipo>-<alvo>-<periodo>-<aaaa-mm-dd>.csv`.
- **PDF:** `new jspdf.jsPDF()`:
  - cabeçalho "Prefeitura Municipal de Vila Dourada" e, logo abaixo, "Dados simulados para demonstração";
  - título, período, KPIs (autotable de 2 colunas), resumo com `splitTextToSize`;
  - cada seção vira um autotable (barras viram a tabela rótulo/texto);
  - fontes no fim.

  Antes de escrever, tire os emoji com `texto.replace(/\p{Extended_Pictographic}️?/gu, '').trim()`, porque a Helvetica do jsPDF não desenha emoji (Review Focus 4).
- **App:**
  - `mostrarTela` trata `tela === 'relatorios'` e monta com `GC.montarRelatorio(store, rota)`;
  - `render()` chama `telaRelatorios.atualizar(...)` quando essa tela está visível (Review Focus 1);
  - o atalho da secretaria vai a `{ tela: 'relatorios', tipo: 'secretaria', alvo: area, periodo: '30' }`;
  - o atalho da visão geral vai ao executivo de 30 dias.

- [ ] **Step 1: Implement.** **Step 2:** `node --test "tests/*.test.js"` → PASS.
- [ ] **Step 3: Verify in browser** (CDP), online e offline:
  1. o menu tem Relatórios;
  2. os 4 tipos × 4 períodos montam sem `undefined`/`NaN` na tela;
  3. trocar o tipo e o período muda o hash, e o F5 mantém;
  4. "📄 Gerar relatório" na página da Saúde abre `#/relatorios/secretaria/saude/30`;
  5. o CSV dispara um download (intercepte `URL.createObjectURL`/click do `<a>` e confira que o texto começa com BOM e contém o título);
  6. o PDF chama `save` com o nome certo (intercepte `jsPDF.prototype.save`); offline, o PDF fica desabilitado e o CSV funciona;
  7. com o relatório executivo aberto, resolver uma ocorrência (`store` via cobrar no Painel e esperar) e voltar: o número de resolvidas sobe junto com a visão geral;
  8. 0 erros no console.

  Tire um screenshot do executivo.
- [ ] **Step 4:** Atualizar o roteiro local (fora do git) com uma parte curta "Relatórios": abrir o executivo, mostrar as recomendações e exportar o PDF.
