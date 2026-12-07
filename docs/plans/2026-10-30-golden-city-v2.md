# Vila Dourada v2 — Decisão, alertas explicados, fontes e bairros coloridos · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Acrescentar ao painel o bloco "Exigem decisão agora" abaixo do mapa, pontos auto‑explicativos, a gaveta de alerta explicado, fontes/confiabilidade nas respostas da IA e a pintura dos bairros por indicador.

**Architecture:** Lógica pura em arquivos testáveis com `node --test` (dados dos alertas, catálogo de indicadores, store, contrato, roteiro da IA); componentes de tela pequenos e isolados (`decisao.js`, `gaveta.js`) no mesmo padrão `GC.criarX(el, opcoes)` dos existentes; `app.js` continua sendo o único lugar que liga tudo.

**Tech Stack:** HTML + JS clássico (IIFE `(function (GC) {...})(window.GC = window.GC || {})`), Leaflet 1.9.4, leaflet.heat 0.2.0, Chart.js 4.4.1, Node 22 `node --test`.

**Spec:** `docs/specs/2026-10-30-golden-city-v2-design.md` (base: `docs/specs/2026-10-28-golden-city-design.md`)

> **Atualização 2026-10-30:** o usuário retirou "Colorir bairros por indicador". A Task 10 e o catálogo da Task 2 foram revertidos; na Task 4 o contrato não aceita `mapa.tipo = "indicador"`, e na Task 5 a saúde não oferece "Pintar bairros". As Tasks 1, 3–9 seguem como estão.

## Global Constraints

- Scripts clássicos, sem módulos ES; a página abre via `file://`.
- Bibliotecas só por CDN (as três já usadas). Nada novo.
- Português do Brasil em toda a interface; estilo institucional claro; roxo `--ia` para o que vem da IA.
- Todo texto vindo de dados ou da IA entra no HTML via `GC.escaparHtml` (ou `textContent`).
- Tudo novo no contrato da IA é **opcional**; `GC.sanearResposta` descarta o que vier inválido.
- Sem internet: painel segue funcionando (stub `mapaOffline` em `app.js` precisa ganhar os novos métodos do mapa).
- `localStorage` sempre dentro de try/catch (chave nova: `gc.decisaoAberta`).
- Nada de contradição entre gaveta, cartões, chat e indicadores: números de histórico vêm de `GC.data.historico30d`.
- Testes: `node --test "tests/*.test.js"` precisa ficar verde a cada commit. Arrays vindos do `vm` comparados com spread (`[...x]`).
- Branch `v2`; um commit por tarefa, mensagem terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Ocorrências que surgem na demo (oc-25..oc-28)** precisam ter regra, evidências, ação e responsáveis como as demais — gaveta e cartão nunca podem mostrar `undefined`. (Teste na Task 1 cobre as 28.)
2. **Filtro sem nenhuma crítica/alta pendente** (ex.: só Educação): o bloco mostra estado vazio ("Nada exige decisão agora 🎉"), não some nem quebra. (Teste na Task 3 + verificação na Task 8.)
3. **Indicador com todos os valores iguais** (ex.: "Ocorrências ativas" com filtro que zera tudo): escala sem divisão por zero, sem `NaN` na cor nem no rótulo. (Teste na Task 2.)
4. **Gaveta aberta enquanto a ocorrência avança/resolve ou sai do filtro**: a gaveta se atualiza ao vivo e, ao resolver, mostra o estado resolvido em vez de fechar sozinha. (Verificação na Task 9.)
5. **Fontes/consulta vindas da IA com HTML** (`<img onerror>`): aparecem como texto. (Teste na Task 4 + verificação na Task 6.)

---

## Arquivos

| Arquivo | Papel |
|---|---|
| `js/data.js` (modificar) | + `esperaUbsMin`, `tempoRespostaPorBairro`, `deslocamentoMin` por bairro |
| `js/data-alertas.js` (novo) | regras por tipo, detalhes por ocorrência, responsáveis por área, `GC.detalharOcorrencia` |
| `js/indicadores.js` (novo) | catálogo `GC.indicadores`, `GC.valoresIndicador`, `GC.escalaIndicador` |
| `js/store.js` (modificar) | responsável, linha do tempo, `decisaoAgora` |
| `js/contrato.js` (modificar) | `fontes`, `confiabilidade`, `consulta`, `mapa.tipo = "indicador"` |
| `js/ia-roteiro.js` (modificar) | fontes nas respostas, saúde pinta bairros, cenário `ocorrencia` |
| `js/chat.js` (modificar) | rodapé de fontes |
| `js/map.js` (modificar) | etiquetas, resumo ao passar o mouse, legenda fixa, `acender`, "Ver detalhes", `pintarBairros` |
| `js/decisao.js` (novo) | bloco "Exigem decisão agora" |
| `js/gaveta.js` (novo) | gaveta de alerta explicado |
| `js/app.js`, `index.html`, `css/styles.css` (modificar) | ligação e layout |
| `tests/alertas.test.js`, `tests/indicadores.test.js` (novos); `tests/store.test.js`, `tests/contrato.test.js`*, `tests/ia.test.js` (modificar) | testes |

\* Se não existir `tests/contrato.test.js`, os testes de contrato existentes estão em `tests/ia.test.js`; crie `tests/contrato.test.js` carregando `data.js`, `contrato.js`.

Ordem dos scripts em `index.html`: CDNs → `data` → `data-alertas` → `indicadores` → `store` → `contrato` → `ia-roteiro` → `map` → `chat` → `dashboard` → `painel` → `decisao` → `gaveta` → `app`.

---

### Task 1: Dados dos alertas

**Files:**
- Create: `js/data-alertas.js`
- Test: `tests/alertas.test.js`

**Interfaces:**
- Consumes: `GC.data` (`areas`, `bairros`, `ocorrencias`, `ocorrenciasExtras`, `historico30d`).
- Produces:
  - `GC.data.responsaveis: { [areaId]: string[] }` — 2 cargos por área, nesta ordem:
    `infraestrutura: ['Coord. de Manutenção Elétrica', 'Coord. de Obras Viárias']`, `defesa_civil: ['Coord. de Defesa Civil', 'Chefe de Plantão da Defesa Civil']`, `saude: ['Coord. de Atenção Básica', 'Diretor do Hospital Municipal']`, `educacao: ['Coord. de Infraestrutura Escolar', 'Coord. de Transporte Escolar']`, `seguranca: ['Comandante da Guarda Municipal', 'Coord. de Videomonitoramento']`, `mobilidade: ['Coord. da Central de Tráfego', 'Coord. de Transporte Público']`, `limpeza: ['Coord. de Coleta', 'Coord. de Limpeza Urbana']`.
  - `GC.data.regras: { [tipo]: { expressao: string, fontes: string[], disparos30d: number } }` — uma por `tipo` usado nas 28 ocorrências (21 tipos). `fontes` com 1–2 nomes curtos de sistema (ex.: `['INMET', 'Infraestrutura']`).
  - `GC.data.detalhes: { [ocId]: { evidencias: string[2], impacto: string, acaoRecomendada: string } }` — para as 28 ocorrências.
  - `GC.detalharOcorrencia(o) → { regra, evidencias: string[3], impacto, acaoRecomendada, responsaveis: string[] }` — `evidencias` = as 2 do detalhe + a linha de histórico gerada:
    `` `${n} casos de ${nomeArea} no bairro em 30 dias (média por bairro: ${m})` `` com `n = historico30d[o.area][o.bairroId] || 0` e `m = Math.round(soma de historico30d[o.area] / 8)`.

- [ ] **Step 1: Write the failing tests** em `tests/alertas.test.js` (carregar `data.js`, `data-alertas.js`):
  - `todas as 28 ocorrências têm detalhe completo` — para cada `o` de `ocorrencias` + `ocorrenciasExtras`: `d = GC.detalharOcorrencia(o)`; `d.regra.expressao` não vazio; `d.regra.fontes.length >= 1`; `Number.isInteger(d.regra.disparos30d)`; `d.evidencias.length === 3` e todas strings não vazias; `d.impacto` e `d.acaoRecomendada` não vazios; `d.responsaveis.length >= 2`.
  - `linha de histórico bate com historico30d` — `oc-01` (defesa_civil, centro): `d.evidencias[2] === '4 casos de Defesa Civil no bairro em 30 dias (média por bairro: 1)'`.
  - `bairro sem histórico mostra 0` — `oc-15` (educacao, lagoa_azul → 2) vira `'2 casos de Educação…'`; `oc-25` (defesa_civil, jardim_das_flores → 0) começa com `'0 casos de Defesa Civil'`.
  - `responsáveis na ordem fixada` — `GC.data.responsaveis.defesa_civil[0] === 'Coord. de Defesa Civil'`.

- [ ] **Step 2: Run** `node --test tests/alertas.test.js` — Expected: FAIL (`detalharOcorrencia is not a function`).

- [ ] **Step 3: Implement** `js/data-alertas.js` com os três objetos e `GC.detalharOcorrencia`. Evidências escritas à mão, curtas, com números coerentes com a ocorrência (`afetados`, `abertaHaMin`, `fonte`). Ex. `oc-01`: `['Sensor pluviométrico marca 48 mm/h na região', '18 chamados no 156 na última hora']`, ação `'Desobstruir as bocas de lobo da Rua XV e interditar o trecho alagado'`, impacto `'~1.200 moradores · 2 escolas no entorno'`. `detalharOcorrencia` não muta `o`.

- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS (todos).

- [ ] **Step 5: Commit** `feat(v2): regras, evidências e responsáveis dos alertas`.

---

### Task 2: Catálogo de indicadores por bairro

**Files:**
- Modify: `js/data.js` (acrescentar ao `GC.data`)
- Create: `js/indicadores.js`
- Test: `tests/indicadores.test.js`

**Interfaces:**
- Produces em `GC.data`:
  - `esperaUbsMin = { centro: 131, vila_nova: 98, porto_dourado: 82, lagoa_azul: 76, jardim_das_flores: 64, parque_industrial: 58, bela_vista: 51, alto_da_serra: 45 }`
  - `tempoRespostaPorBairro = { centro: 31, bela_vista: 34, jardim_das_flores: 36, porto_dourado: 41, vila_nova: 44, lagoa_azul: 47, alto_da_serra: 49, parque_industrial: 52 }`
  - `deslocamentoMin = { bela_vista: 42, centro: 38, vila_nova: 35, jardim_das_flores: 33, porto_dourado: 31, parque_industrial: 29, lagoa_azul: 27, alto_da_serra: 24 }`
- Produces em `js/indicadores.js`:
  - `GC.indicadores: Array<{ id, nome, area: string|null, unidade: string, maisEPior: boolean }>` com exatamente estes ids, nesta ordem:
    `ocorrencias_ativas` (Ocorrências ativas, null, '', true) · `satisfacao` (Satisfação, null, '%', false) · `tempo_resposta` (Tempo de resposta, null, ' min', true) · `energia_30d` (Quedas de energia em 30 dias, infraestrutura, '', true) · `alagamentos_30d` (Alagamentos em 30 dias, defesa_civil, '', true) · `espera_ubs` (Espera na UBS, saude, ' min', true) · `frequencia_escolar` (Frequência escolar, educacao, '%', false) · `ocorrencias_seguranca` (Ocorrências de segurança em 30 dias, seguranca, '', true) · `deslocamento` (Deslocamento médio, mobilidade, ' min', true) · `coleta_30d` (Atrasos de coleta em 30 dias, limpeza, '', true).
  - `GC.indicadorDaArea(areaId) → indicador | undefined`.
  - `GC.valoresIndicador(id, { ocorrencias, areas }) → { [bairroId]: number }` — sempre as 8 chaves. `ocorrencias_ativas` conta `ocorrencias` não resolvidas cuja área está em `areas` (lista vazia = todas). `*_30d`/`ocorrencias_seguranca` vêm de `historico30d[area]` (ausente = 0). `satisfacao` ← `satisfacaoPorBairro`; `frequencia_escolar` ← `series.frequenciaEscolar`; os outros ← os mapas acima. Id desconhecido → `null`.
  - `GC.escalaIndicador(id, valores) → { min, max, intensidade(bairroId) → number 0..1 }` — 1 = mais atenção. Normaliza `(v - min) / (max - min)`; inverte quando `maisEPior === false`; quando `max === min` devolve 0 para todos.
  - `GC.CORES_INDICADOR = ['#fff7ed', '#fed7aa', '#fdba74', '#ea580c', '#9a3412']` e `GC.corIndicador(intensidade) → string` (índice `Math.min(4, Math.floor(intensidade * 5))`).

- [ ] **Step 1: Write the failing tests** em `tests/indicadores.test.js` (carregar `data.js`, `indicadores.js`):
  - `catálogo tem 10 indicadores e um por secretaria` — `GC.indicadores.length === 10`; para cada `a` de `GC.data.areas`, `GC.indicadorDaArea(a.id)` existe.
  - `todo indicador devolve as 8 chaves numéricas` — para cada id, com `{ ocorrencias: GC.data.ocorrencias, areas: [] }`: 8 chaves, todas `Number.isFinite`.
  - `ocorrencias_ativas respeita o filtro de áreas` — com `areas: ['defesa_civil']`: `centro === 2`, `lagoa_azul === 1`, `bela_vista === 0`.
  - `escala: maior espera = intensidade 1, menor = 0` — `espera_ubs`: `intensidade('centro') === 1`, `intensidade('alto_da_serra') === 0`.
  - `escala invertida quando mais é melhor` — `satisfacao`: `intensidade('vila_nova') === 1` (58, a pior), `intensidade('bela_vista') === 0` (81).
  - `valores todos iguais não geram NaN` — `GC.escalaIndicador('ocorrencias_ativas', {a:0,…8 bairros…:0})`: todas intensidades `=== 0`; `GC.corIndicador(0) === '#fff7ed'`; `GC.corIndicador(1) === '#9a3412'`.
  - `id desconhecido devolve null` — `GC.valoresIndicador('xyz', {...}) === null`.

- [ ] **Step 2: Run** `node --test tests/indicadores.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** os dados em `js/data.js` e `js/indicadores.js` conforme as assinaturas.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): catálogo de indicadores por bairro`.

---

### Task 3: Store — responsável, linha do tempo e "Exigem decisão agora"

**Files:**
- Modify: `js/store.js`
- Test: `tests/store.test.js`

**Interfaces:**
- Consumes: `GC.data.responsaveis`, `GC.data.regras` (Task 1). O teste carrega `data.js`, `data-alertas.js`, `store.js`.
- Produces:
  - Cada ocorrência no store ganha `responsavel: string|null` (inicial `null`) e `linhaTempo: Array<{ t: number /*ms epoch*/, texto: string }>`. Inicial (em `criarStore` e em `adicionar`): `[{ t: agora - abertaHaMin*60000, texto: 'Regra disparou automaticamente' }, { t: mesmo t, texto: `Notificação enviada à ${secretaria.nome}` }]`.
  - `acionar(id, responsavel?) → boolean` — além do que já faz: `responsavel = responsavel || responsaveis[area][0]`; acrescenta `{ t: agora, texto: `Prefeito acionou · responsável: ${responsavel}` }` **antes** de emitir.
  - `avancar(id)` acrescenta `'🚧 Equipe em campo'` (em_campo) ou `'✅ Resolvida'` (resolvida) antes de emitir.
  - `decisaoAgora(areas, bairro) → { cartoes: Ocorrencia[], todas: Ocorrencia[] }` — `todas` = não resolvidas, severidade `critica` ou `alta`, que passam no filtro (mesma regra de `ocorrencias(area, bairro)`), ordenadas por: status `aberta` antes dos demais; depois `critica` antes de `alta`; depois maior `abertaHaMin` primeiro. `cartoes = todas.slice(0, 3)`.
  - O relógio vem de `GC.agora = () => Date.now()` (definido em `store.js` se ausente) para os testes poderem fixar.

- [ ] **Step 1: Write the failing tests**:
  - `decisaoAgora sem filtro: abertas críticas mais antigas primeiro` — `cartoes.map(o => o.id)` deep equal `['oc-13', 'oc-06', 'oc-01']` (critica abertas por `abertaHaMin`: 240, 80, 42).
  - `acionadas vão para o fim, resolvidas saem` — acionar `oc-13` → `cartoes[0].id === 'oc-06'` e `todas.at(-1).id === 'oc-13'`; avançar `oc-13` duas vezes → `todas` não contém `oc-13`.
  - `filtro sem crítica/alta devolve listas vazias` — `decisaoAgora(['educacao'], null)` → `cartoes.length === 0 && todas.length === 0`.
  - `filtro de bairro` — `decisaoAgora([], 'lagoa_azul').todas.map(o => o.id)` deep equal `['oc-03']`.
  - `acionar sem responsável usa o primeiro da área e registra na linha do tempo` — `acionar('oc-01')` → `responsavel === 'Coord. de Defesa Civil'`; último item da `linhaTempo` tem `texto === 'Prefeito acionou · responsável: Coord. de Defesa Civil'`.
  - `acionar com responsável escolhido` — `acionar('oc-01', 'Chefe de Plantão da Defesa Civil')` → `responsavel` igual.
  - `linha do tempo inicial e avanço` — `oc-01` começa com 2 itens (o 1º `'Regra disparou automaticamente'`, `t === agoraFixo - 42*60000` com `GC.agora` fixado); depois de acionar + avançar 2× tem 5 itens, o último `'✅ Resolvida'`.
  - `ocorrência nova também ganha linha do tempo` — `adicionar(oc-25 dos extras)` → `buscar('oc-25').linhaTempo.length === 2` e `responsavel === null`.

- [ ] **Step 2: Run** `node --test tests/store.test.js` — Expected: FAIL nos novos testes; os antigos continuam passando (o `carregar` do arquivo passa a incluir `data-alertas.js`; o mesmo vale para `tests/ia.test.js` na Task 5).
- [ ] **Step 3: Implement** em `js/store.js`.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): responsável, linha do tempo e fila de decisão no store`.

---

### Task 4: Contrato — fontes, confiabilidade, consulta e mapa por indicador

**Files:**
- Modify: `js/contrato.js`
- Test: `tests/contrato.test.js` (novo; carregar `data.js`, `indicadores.js`, `contrato.js`)

**Interfaces:**
- Consumes: `GC.indicadores` (Task 2) para validar `mapa.indicador`.
- Produces (validação e saneamento):
  - `fontes`: lista de 1–8 strings não vazias, cada uma ≤ 80 caracteres. Inválida → descartada inteira.
  - `confiabilidade`: `{ nivel: 'alta'|'media'|'baixa', motivo?: string ≤ 120 }`. Nível fora → descartada.
  - `consulta`: string não vazia ≤ 2000 caracteres. Senão → descartada.
  - `mapa.tipo` aceita `'indicador'` com `mapa.indicador` = id existente em `GC.indicadores`; senão a parte `mapa` é descartada (e `mostrarMapa` que dependia dela também, como já acontece).
  - `GC.sanearResposta` copia os três campos válidos para a saída.

- [ ] **Step 1: Write the failing tests**:
  - `fontes, confiabilidade e consulta válidas passam` — resposta com os três → saída contém os três iguais (spread nos arrays).
  - `cada campo inválido é descartado sem derrubar o texto` — `fontes: 'x'`, `confiabilidade: { nivel: 'altíssima' }`, `consulta: ''` → saída `{ texto }` só.
  - `fontes com HTML são mantidas como texto (escape é na renderização)` — `fontes: ['<img src=x onerror=alert(1)>']` passa no saneamento sem alteração (o teste de escape está na Task 6).
  - `mapa indicador válido passa; id desconhecido é descartado` — `{ tipo: 'indicador', indicador: 'espera_ubs', legenda: 'Espera' }` fica; `indicador: 'xyz'` some; ação `mostrarMapa` sem payload herda o mapa indicador válido.
  - `validarResposta aponta erro de nível de confiabilidade` — devolve lista não vazia.

- [ ] **Step 2: Run** `node --test tests/contrato.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** em `js/contrato.js` (`TIPOS_MAPA` ganha `'indicador'`; `NIVEIS = ['alta','media','baixa']`).
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): contrato da IA aceita fontes, confiabilidade, consulta e mapa por indicador`.

---

### Task 5: Roteiro da IA — fontes, pintura por indicador e pergunta sobre um alerta

**Files:**
- Modify: `js/ia-roteiro.js`
- Test: `tests/ia.test.js` (carregar `data.js`, `data-alertas.js`, `indicadores.js`, `store.js`, `contrato.js`, `ia-roteiro.js`)

**Interfaces:**
- Consumes: `GC.detalharOcorrencia` (Task 1), `GC.indicadorDaArea` (Task 2), contrato (Task 4).
- Produces:
  - Os 8 cenários existentes passam a devolver `fontes` (nomes no formato `secretaria.tabela`, ex.: `saude.atendimentos_ubs`, `defesa_civil.ocorrencias`, `planejamento.bairros`), `confiabilidade` (`alta` quando ≥ 2 fontes, motivo `` `${n} fontes · atualizadas há ${min} min` `` com `min` = menor `basesSecretarias[area].atualizadoHaMin` envolvido) e `consulta` (um `SELECT` curto e plausível). O `fallback` não tem fontes.
  - Cenário `saude` ganha a ação `{ rotulo: '🗺 Pintar bairros por espera na UBS', tipo: 'mostrarMapa', payload: { mapa: { tipo: 'indicador', indicador: 'espera_ubs', legenda: 'Espera média na UBS' } } }`.
  - Novo cenário `ocorrencia`: `perguntar(texto, contexto)` com `contexto.ocorrenciaFoco` (id de ocorrência existente no store/contexto) **ignora palavras‑chave** e responde a partir de `GC.detalharOcorrencia`: texto cita o título, a regra (`expressao`), a linha de histórico e a ação recomendada; `fontes` = `regra.fontes` mapeadas para `secretaria.tabela` + `planejamento.bairros`; `confiabilidade`; `acoes` = `focarOcorrencia` e, se `status === 'aberta'`, `acionarSecretaria`. Id desconhecido → segue o caminho normal de palavras‑chave.

- [ ] **Step 1: Write the failing tests**:
  - `cenários do roteiro trazem fontes e confiabilidade válidas` — para cada `EXEMPLOS`: `r.fontes.length >= 1`, `['alta','media','baixa'].includes(r.confiabilidade.nivel)`, `typeof r.consulta === 'string'`; e `GC.validarResposta(r)` vazio.
  - `saúde oferece pintar bairros por espera na UBS` — ação `mostrarMapa` com `payload.mapa.indicador === 'espera_ubs'` e passa no saneamento.
  - `pergunta sobre alerta usa a ocorrência em foco` — `GC.ia.perguntar('Me explique este alerta', { ...ctx(), ocorrenciaFoco: 'oc-01' })` → `cenario === 'ocorrencia'`; `texto` inclui `'Alagamento na Rua XV de Novembro'` e `'4 casos de Defesa Civil'`; `acoes` inclui `acionarSecretaria` com `payload.ocorrenciaId === 'oc-01'`.
  - `alerta já acionado não oferece acionar de novo` — contexto com `oc-01` acionada no store → sem `acionarSecretaria`.
  - `ocorrenciaFoco desconhecida cai no roteiro normal` — `perguntar('onde alaga', { ...ctx(), ocorrenciaFoco: 'oc-99' }).cenario === 'alagamento'`.

- [ ] **Step 2: Run** `node --test tests/ia.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** em `js/ia-roteiro.js`. A ocorrência em foco é buscada em `contexto.ocorrencias` (as ativas, que o app já envia); se não estiver lá (ex.: acabou de ser resolvida), cair no roteiro normal.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): IA roteirizada com fontes, pintura por indicador e pergunta sobre alerta`.

---

### Task 6: Chat — rodapé de fontes

**Files:**
- Modify: `js/chat.js`, `css/styles.css`

**Interfaces:**
- Consumes: `resposta.fontes`, `resposta.confiabilidade`, `resposta.consulta` (já saneados).
- Produces: dentro da mensagem da IA, depois do gráfico e antes das ações, `div.fontes` com: "📚 Fontes:" + um `span.chip-fonte` por fonte; linha `span.conf.conf-<nivel>` com "● Confiabilidade alta|média|baixa" + ` · ${motivo}`; se houver `consulta`, um `<details><summary>Ver consulta</summary><pre>` com o texto. Tudo via `textContent`. Sem nenhum dos três campos → nada é criado.

- [ ] **Step 1: Verificação que falha** — no navegador (harness CDP do scratchpad, `node cdp.js <roteiro>`), perguntar "Como está a lotação das UBS hoje?" e checar `document.querySelector('.msg.ia:last-child .fontes')` → hoje `null`. Expected: null.
- [ ] **Step 2: Implement** a renderização e o estilo (cores: alta `--positivo`, média `--media`, baixa `--critica`; chips com borda `#ddd6fe`, texto `#4c1d95`, mono 11px; `pre` com fundo `#1e1b4b`, texto `#c7d2fe`, rolagem horizontal).
- [ ] **Step 3: Verify** — mesma pergunta: `.fontes` existe, tem ≥ 1 `.chip-fonte`, `.conf` contém "Confiabilidade alta"; abrir `details` mostra `SELECT`. Injetar `chat.ia({ texto: 'x', fontes: ['<img src=x onerror="window.__xss=1">'] })` via `GC` exposto no teste → `window.__xss` continua `undefined` e o chip mostra o texto literal. Mensagem de boas‑vindas (sem fontes) não tem `.fontes`. Sem erros no console.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): rodapé de fontes e confiabilidade nas respostas do Copiloto`.

---

### Task 7: Mapa — pontos auto‑explicativos, legenda, realce e "Ver detalhes"

**Files:**
- Modify: `js/map.js`, `css/styles.css`, `index.html`

**Interfaces:**
- Consumes: ocorrências do store (com `responsavel`).
- Produces (novos itens no objeto devolvido por `GC.criarMapa`, e novas opções):
  - opção `aoDetalhar(id)`; o popup ganha botão secundário "Ver detalhes →" (chama `aoDetalhar`) e a linha "Sem responsável" (vermelho) ou "👤 {responsavel}".
  - **Etiqueta fixa** (tooltip permanente Leaflet, `direction: 'right'`, classe `etiqueta-ponto etiqueta-<severidade>`) para `critica`/`alta` com duas linhas: `titulo` e `há {tempo} · ~{afetados} afetados` (aberta) ou `há {tempo} · 📡 acionada`/`🚧 em campo`. Atualiza quando a assinatura muda.
  - **Resumo ao passar o mouse** (tooltip não permanente, classe `resumo-ponto`) para `media`: título, "Média · {bairro} · há {tempo}", "Sem responsável"/responsável, "clique para agir".
  - Etiquetas escondidas quando `zoom < 13` (classe `sem-etiquetas` no container do mapa em `zoomend`).
  - **Legenda fixa** `#mapa-legenda-fixa` (novo elemento em `index.html`, canto inferior direito): cores de gravidade (crítica/alta/média), "📡 secretaria acionada · 🚧 equipe em campo", "Ícone = tipo do problema". A legenda da camada da IA (`#mapa-legenda`) passa para o canto inferior esquerdo.
  - `acender(id|null)` — adiciona/remove a classe `acesa` no ícone do marcador (anel maior + `z-index` alto); `null` apaga.

- [ ] **Step 1: Verificação que falha** — no navegador: `document.querySelectorAll('.etiqueta-ponto').length` → hoje 0; Expected: 0.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Verify** — com zoom inicial: nº de `.etiqueta-ponto` = nº de ocorrências crítica+alta ativas; passar o mouse num marcador médio mostra `.resumo-ponto`; `mapa.acender('oc-01')` deixa um `.marcador.acesa`; acionar `oc-01` muda a etiqueta para "📡 acionada" e o popup mostra "👤 Coord. de Defesa Civil"; zoom 12 esconde etiquetas; screenshot para conferir sobreposição. Sem erros no console.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): pontos auto-explicativos, legenda fixa e realce no mapa`.

---

### Task 8: Bloco "Exigem decisão agora"

**Files:**
- Create: `js/decisao.js`
- Modify: `index.html`, `css/styles.css`, `js/app.js`

**Interfaces:**
- Consumes: `store.decisaoAgora(areas, bairro)` (Task 3), `GC.detalharOcorrencia` (Task 1), `mapa.acender` (Task 7).
- Produces: `GC.criarDecisao(el, { aoAcionar(id), aoDetalhar(id), aoRealcar(id|null), aoAlternar(aberto) }) → { atualizar({ cartoes, todas }), expandir(bool), estaAberto() }`.
  - `el = { raiz, cabecalho, corpo }` — `section#decisao.decisao` em `index.html`, **dentro de `main.centro`, depois de `.mapa-wrap`**.
  - Cabeçalho: "⚠️ Exigem decisão agora", subtítulo "críticas e altas em aberto, com a ação recomendada", botão "ver todas (N)"/"ver menos" (só quando `todas.length > 3`) e botão de recolher (seta que gira, como os outros). Recolhido: só o cabeçalho; preferência em `localStorage['gc.decisaoAberta']`.
  - Cartão: número (1–3) com a cor da gravidade, `CRÍTICO|ALTO · {secretaria.nome} · {bairro} · há {tempo}`, título, `evidencias[0]`, caixa "Ação recomendada: {acaoRecomendada}", rodapé com "Sem responsável" (aberta) ou "📡 {secretaria} acionada"/"🚧 Equipe em campo" + botão "Acionar {secretaria.nome}" (desabilitado se não aberta). Clique no cartão (fora do botão) → `aoDetalhar`; `mouseenter/leave` → `aoRealcar(id|null)`.
  - "ver todas": lista compacta (uma linha por ocorrência: gravidade, título, bairro, status), `max-height` igual à altura dos cartões com rolagem própria; clique na linha → `aoDetalhar`.
  - Estado vazio: "Nada exige decisão agora 🎉".
  - Layout: `main.centro` passa a ter o mapa flexível e o bloco com altura própria (cartões ~150px); abrir/fechar chama `aoAlternar` → `app` usa `ajustarMapa()`.
- `app.js`: cria o bloco; `render()` chama `decisao.atualizar(store.decisaoAgora(fa, bairro))`; `aoAcionar` = `acionar`; `aoRealcar` = `mapa.acender`; `aoDetalhar` liga na gaveta na Task 9 (por ora `mapa.focar(id)`).

- [ ] **Step 1: Verificação que falha** — `document.getElementById('decisao')` → null.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Verify** — 3 cartões na ordem `oc-13, oc-06, oc-01`; "ver todas (N)" com N = `store.decisaoAgora([],null).todas.length`; clicar "Acionar" no 1º → cartão fica com "📡 … acionada" e vai para o fim, o mapa e o chat reagem como hoje; filtro Educação → estado vazio; selecionar bairro Lagoa Azul → só `oc-03`; passar o mouse no cartão acende o ponto; recolher → mapa ganha altura e reenquadra; recarregar mantém recolhido. Screenshot 1366×768: mapa continua dominante. Sem erros no console.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): bloco "Exigem decisão agora" abaixo do mapa`.

---

### Task 9: Gaveta de alerta explicado

**Files:**
- Create: `js/gaveta.js`
- Modify: `index.html`, `css/styles.css`, `js/app.js`

**Interfaces:**
- Consumes: `GC.detalharOcorrencia`, ocorrência do store (`status`, `responsavel`, `linhaTempo`), `GC.data.responsaveis`.
- Produces: `GC.criarGaveta(el, { aoAcionar(id, responsavel), aoPerguntar(id), aoFechar() }) → { abrir(ocorrencia), atualizar(ocorrencia), fechar(), abertaId() → string|null }`.
  - `el` = `aside#gaveta.gaveta` dentro de `.mapa-wrap` (absoluta, lado direito, largura `min(420px, 60%)`, desliza da direita; `hidden` quando fechada; botão ✕; Esc fecha).
  - Seções na ordem da spec: cabeçalho (gravidade, secretaria, bairro, tempo, título) · **Por que este alerta disparou** (`regra.expressao` em mono, "Regra cruza {fontes.join(' × ')} · disparou {disparos30d}× em 30 dias") · **Evidências nos dados** (3 itens) · **Impacto e responsável** (impacto; `select` com `responsaveis` se aberta, senão texto "👤 {responsavel}") · **Ação recomendada pela IA** (caixa roxa com ✨) · **Linha do tempo** (itens com tempo relativo "há 42 min"/"agora"; o último pendente "aguardando acionamento do prefeito…" se aberta) · botões "Atribuir e acionar" (só se aberta; chama `aoAcionar(id, select.value)`) e "✨ Perguntar à IA".
  - Resolvida: selo "✅ Resolvida", sem botões de ação.
- `app.js`: `aoDetalhar` (popup, cartões, lista) → `gaveta.abrir(store.buscar(id))` + `mapa.acender(id)`; o assinante do store chama `gaveta.atualizar(o)` quando `o.id === gaveta.abertaId()`; `aoAcionar(id, resp)` → `store.acionar(id, resp)`; `aoPerguntar(id)` → `chat.prefeito('Me explique o alerta: {titulo}')` + `chat.ia(daIA(() => GC.ia.perguntar(texto, { ...contexto(), ocorrenciaFoco: id })))` e abre o chat se recolhido; `aoFechar` → `mapa.acender(null)`. Popup "Acionar" continua usando o primeiro responsável.

- [ ] **Step 1: Verificação que falha** — `document.getElementById('gaveta')` → null.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Verify** — abrir pelo popup de `oc-01` e pelo cartão: as 6 seções aparecem, nenhuma com "undefined"; escolher "Chefe de Plantão da Defesa Civil" e "Atribuir e acionar" → linha do tempo ganha "Prefeito acionou · responsável: Chefe de Plantão…", o chat mostra a secretaria, e em ~16 s a gaveta mostra "✅ Resolvida" **sem fechar**; "Perguntar à IA" gera resposta `ocorrencia` com rodapé de fontes; abrir a gaveta de `oc-28` depois de "N" funciona; mudar filtro com a gaveta aberta não a quebra; Esc fecha e apaga o realce. Sem erros no console.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): gaveta de alerta explicado sobre o mapa`.

---

### Task 10: Colorir bairros por indicador

**Files:**
- Modify: `js/map.js`, `js/app.js`, `index.html`, `css/styles.css`

**Interfaces:**
- Consumes: `GC.indicadores`, `GC.valoresIndicador`, `GC.escalaIndicador`, `GC.corIndicador`, `GC.indicadorDaArea` (Task 2); `mapa.tipo = 'indicador'` (Tasks 4–5).
- Produces:
  - `mapa.pintarBairros(pintura|null)` — `pintura = { nome, area: string|null, unidade, valores: {bairroId: number}, intensidade(bairroId) }`. Preenche cada polígono com `GC.corIndicador(intensidade)` (`fillOpacity 0.55`), escreve o valor no rótulo do bairro (`{nome}<br><b>{valor}{unidade}</b>`), mostra a escala `#mapa-escala` (canto inferior esquerdo, acima da legenda da IA): nome do indicador · secretaria dona, barra com `CORES_INDICADOR`, mínimo e máximo. `null` volta ao estilo normal e esconde a escala.
  - `estiloDe(id)` passa a compor: base (pintura ou padrão) → contorno do selecionado → destaque da IA por cima (só nos bairros destacados). `limparCamada()` **não** mexe na pintura.
  - Controle em `#mapa-controles`: `label` "🎨 Colorir bairros por" + `select#select-indicador` (opção "Nenhum" + os 10 do catálogo). Quando há filtro de secretaria, a opção `GC.indicadorDaArea(primeira área filtrada)` ganha o sufixo " · sugerido" e o `select` recebe a classe `sugerido` (realce) — **sem mudar o valor**.
  - `app.js`: estado `indicador = null`; `render()` recalcula `GC.valoresIndicador(indicador, { ocorrencias: store.ocorrencias(), areas: fa })` e chama `mapa.pintarBairros` (repinta ao vivo); `executar`/`perguntar`: se `mapa.tipo === 'indicador'`, em vez de `mostrarCamada` define `select.value = mapa.indicador`, `indicador = id` e `render()`. `mapaOffline` ganha `pintarBairros`, `acender`.

- [ ] **Step 1: Verificação que falha** — `document.getElementById('select-indicador')` → null.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Verify** — escolher "Espera na UBS": Centro com a cor mais escura (`#9a3412`) e "131 min", Alto da Serra a mais clara, escala "45 min … 131 min"; "Satisfação": Vila Nova a mais escura; "Ocorrências ativas" + acionar e resolver uma ocorrência → cor/valor do bairro mudam; filtrar Defesa Civil → "Alagamentos em 30 dias · sugerido" aparece, valor do `select` não muda; pedir à IA "lotação das UBS" e clicar "🗺 Pintar bairros por espera na UBS" → `select` vai para `espera_ubs`; com pintura ativa, mapa de calor da IA aparece por cima e "Limpar camada" mantém a pintura; clicar num bairro pintado continua filtrando; "Nenhum" limpa. Sem erros no console. Rodar também com `--offline`: painel, bloco e chat funcionam.
- [ ] **Step 4: Run** `node --test "tests/*.test.js"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(v2): colorir bairros por indicador`.
