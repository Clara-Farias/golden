# Vila Dourada — Relatórios personalizáveis · Design (fase 1 de 3)

Data: 2026-11-12 · Branch: `versao-davi` · Base: `docs/specs/2026-10-30-vila-dourada-relatorios-design.md` (a tela Relatórios, já feita).

## Intenção

Hoje o gestor escolhe só o tipo de relatório, um alvo e o período. O que sai é sempre o mesmo documento. Para levar o relatório a uma reunião, à Câmara ou a um secretário, ele precisa:

- tirar o que não interessa àquele público;
- sair no formato que a pessoa usa (Word, Excel);
- ter a cara da Prefeitura;
- trazer uma nota própria.

A fase 1 resolve isso sem mudar como os números são calculados. Ela também deixa o terreno pronto para os modelos salvos da fase 3.

## Como está hoje (o que a fase 1 mexe)

- `js/relatorios.js`: `GC.montarRelatorio(store, { tipo, alvo, periodo })` devolve `{ titulo, subtitulo, periodo, kpis, topicos, secoes, fontes, painel }`. Seções e indicadores não têm `id`.
- `js/tela-relatorios.js`: a tela e o PDF (`GC.relatorioPdf`). O PDF usa a cor `[15, 76, 92]` fixa e o selo com as iniciais da cidade.
- `js/ia/arquivos.js`: `word(doc)` e `excel(doc)` existem só para os arquivos da Maia. A tela exporta só CSV e PDF.
- A meta de 85% no prazo está escrita em `relatorios.js` (`META`) e em `ia/arquivos.js` (`META_PRAZO`). O catálogo de indicadores já a tem: `GAB01`, `meta: mesmo(85)`, em `js/indicadores.js`.
- Rota: `#/relatorios/<tipo>/<alvo>/<periodo>` (`js/rotas.js`).

## Objetivos

1. **Escolher as partes do relatório.** Um botão **"⚙ Montar"** na barra do topo abre um painel com duas listas de caixas de marcar:
   - **Indicadores**: os `kpis` do tipo (a tabela "Indicadores" da tela, do CSV e do PDF);
   - **Seções**: as `secoes` do tipo, inclusive as que só saem no documento (`soDocumento`, por exemplo "Recomendações").

   O que for desmarcado some da tela (em "Ver dados detalhados"), do CSV, do PDF, do Word e do Excel. O link compartilhado leva a mesma escolha.
2. **Word e Excel na tela Relatórios**, ao lado de CSV e PDF, com o mesmo conteúdo.
3. **Marca da Personalização no PDF e no Word**:
   - a cor principal do usuário atual no lugar do azul fixo;
   - o nome da prefeitura;
   - o logo, quando houver um logo próprio em PNG ou JPEG.
4. **Observações do gestor**: um campo de texto livre que entra no fim do documento como a seção "Observações".
5. **Uma fonte só para a meta de 85%**: relatório e arquivos da Maia leem a meta do catálogo de indicadores.

## Não‑objetivos (ficam para depois)

- Filtros dentro do relatório (gravidade, recorte de bairros, várias secretarias) e comparação com o período anterior: fase 2.
- Salvar um relatório montado como modelo, níveis pessoal/pasta/todos, agendamento, e a Maia editando o modelo: fase 3.
- Mudar o **painel** da tela (os 4 cartões de números, a lista da esquerda e as barras da direita). Ele continua escolhido à mão por tipo. A personalização vale para o documento: indicadores, seções e fontes.
- Escolher colunas dentro de uma tabela.
- Reordenar seções.

## Anti‑objetivos

- **Um número diferente entre a tela, o CSV, o PDF, o Word e o Excel.** A escolha é aplicada uma vez, dentro de `GC.montarRelatorio`, e todos os formatos leem o mesmo `rel`.
- **Relatório vazio.** Não é possível desmarcar todos os indicadores e todas as seções juntos: a última caixa marcada fica travada, com a dica "O relatório precisa de pelo menos uma parte".
- **Esconder sem avisar.** Um relatório montado diz isso no cabeçalho da tela e na linha de subtítulo do PDF e do Word ("versão resumida: 3 de 5 seções"), para quem recebe saber que não é o documento completo.
- **Texto do gestor tratado como HTML.** As observações passam por `GC.escaparHtml` na tela e no Word. No PDF e no CSV saem como texto.
- **Logo quebrando o PDF.** O jsPDF não desenha SVG: com logo SVG, ou sem logo próprio, fica o selo com as iniciais, já na cor da marca.

## Design

### 1. `id` em indicadores e seções (`js/relatorios.js`)

- Cada item de `kpis` e de `secoes` ganha um `id` curto e estável, único dentro do tipo. A tabela abaixo lista os ids propostos.
- Os ids são o contrato da rota e, na fase 3, dos modelos salvos: depois de publicados, não mudam de nome.

| Tipo | Indicadores (`kpis`) | Seções (`secoes`) |
|---|---|---|
| executivo | `orcamento`, `executado`, `resolvidas`, `no-prazo`, `atencao`, `satisfacao` | `painel-secretarias`, `execucao`, `atencao-agora`, `recomendacoes` |
| secretaria | `orcamento`, `executado`, `no-prazo`, `tempo-medio`, `alertas`, `status` | `evolucao`, `metas`, `unidades`, `alertas-ativos` |
| bairro | `populacao`, `ativas`, `estourados`, `satisfacao`, `casos` | `comparacao`, `unidades`, `ocorrencias` |
| alertas | `disparados`, `criticos`, `no-prazo`, `tempo-medio` | `por-secretaria`, `por-regra`, `por-bairro`, `por-mes` |

- `por-mes` só existe em períodos por mês (como hoje). Se a rota pedir para escondê-la num período em dias, a escolha é ignorada, sem erro.
- Os arquivos da Maia que reaproveitam seções (`prestacao`, `briefing`) não mudam nesta fase. Os modelos próprios deles (`pauta`, `planilha`) não precisam de `id` agora.

### 2. A escolha: `ocultar` no `montarRelatorio`

```js
GC.montarRelatorio(store, { tipo, alvo, periodo, ocultar = [], observacoes = '' })
```

- O relatório é montado inteiro, como hoje. Depois saem os `kpis` e as `secoes` cujo `id` está em `ocultar`.
- `ocultar` só esconde o que existe no tipo. Um id desconhecido é ignorado.
- Se a escolha esvaziar tudo (`kpis` e `secoes` ao mesmo tempo), ela é ignorada e o relatório sai completo.
- O resultado ganha campos novos:
  - `rel.ocultos`: os ids que de fato saíram;
  - `rel.partes`: `{ indicadores: [{ id, rotulo, visivel }], secoes: [{ id, titulo, visivel }] }`, para o painel "Montar" listar as opções sem conhecer cada tipo;
  - `rel.versao`: `'completa'` ou `'resumida'`.
- `topicos` (o resumo) **não** é filtrado: ele é a leitura do relatório inteiro e cita números que continuam verdadeiros.
- `observacoes` vira a última seção, antes das fontes: `{ id: 'observacoes', titulo: 'Observações', tipo: 'texto', texto }`. Ela só entra quando o texto, sem espaços, não está vazio, e é cortada em 1.000 caracteres. Os exportadores ganham o caso `tipo: 'texto'`:
  - tela: um parágrafo;
  - PDF: `splitTextToSize`;
  - CSV: uma linha;
  - Word: `<p>`;
  - Excel: entra na aba "Leia-me".

### 3. Rota (`js/rotas.js`)

```
#/relatorios/<tipo>/<alvo>/<periodo>[/sem:<id>,<id>,…]
```

- **Leitura (`lerRelatorio`):**
  - o quinto pedaço, quando começa com `sem:`, vira `ocultar`, com os ids limpos para `[a-z0-9-]`;
  - qualquer outro quinto pedaço é ignorado;
  - a validação de tipo, alvo e período continua como hoje.
- **Escrita da rota:** sem nada oculto, a rota não ganha o quinto pedaço, então os links antigos continuam iguais.
- **Troca de tipo:** a escolha é esquecida, porque os ids mudam de um tipo para outro. Trocar só o alvo ou o período mantém a escolha.
- **Observações:** não entram na rota (texto longo e livre). Ficam guardadas só enquanto a tela está aberta, por chave `tipo/alvo`, e se perdem ao recarregar. Na fase 3, quem quiser guardar uma nota salva o modelo.

### 4. Tela (`js/tela-relatorios.js` + `css/relatorios.css`)

- **Barra do topo:** `⚙ Montar` entra antes dos botões de exportar. Os botões passam a ser `⬇ CSV`, `⬇ Excel`, `⬇ Word` e `⬇ PDF` (o PDF continua como botão principal).
  - Excel, Word e CSV ficam sempre no menu `⬇ Outros formatos` (o PDF é o botão principal). A barra tem duas linhas: abas e download em cima; secretaria ou bairro, período e ⚙ Montar embaixo.
- **Painel "Montar":** um suspenso ancorado no botão, no padrão dos menus do cabeçalho (fecha com Esc e com clique fora). De cima para baixo:
  - "Indicadores" e "Seções", cada um com suas caixas, o nome como aparece no documento e "Marcar todas";
  - "Observações para o documento", um `<textarea>` de 4 linhas com contador "n de 1.000";
  - um link "Voltar ao relatório completo", que limpa as escolhas e as observações.

  Cada caixa muda a rota na hora (`aoMudar`), como os seletores de período. O texto das observações é aplicado 400 ms depois da última tecla.
- **Cabeçalho do relatório na tela:** quando `rel.versao === 'resumida'`, aparece uma etiqueta "Versão resumida · n de m seções". Clicar nela abre o painel Montar.
- **"Ver dados detalhados"** continua mostrando as seções visíveis menos as `soDocumento`, mais a seção "Observações".
- **Gestor do setor:** tem o Montar normalmente, porque a escolha só tira coisas do relatório da própria pasta.

### 5. Exportação

- **Novo `js/relatorio-formatos.js`**, carregado depois de `tela-relatorios.js` e antes dos arquivos da Maia, com:
  - `word(doc)` e `excel(doc)`, movidos de `js/ia/arquivos.js`;
  - o carregamento do SheetJS;
  - `GC.relatorioWord(doc, nome)` e `GC.relatorioExcel(doc, nome)` (o Excel, sem a biblioteca, cai no CSV, como hoje).

  `js/ia/arquivos.js` passa a chamar esses dois, sem mudar o que a Maia entrega.
- **Marca:** `GC.marcaDoDocumento()`, também em `relatorio-formatos.js`, devolve `{ nomePrefeitura, cor: [r, g, b], corHex, logo }`.
  - Cor e marca vêm de `GC.personalizacao.config().resolver(GC.usuarioAtual())`.
  - O logo só vem quando é data URL PNG ou JPEG.
  - O fallback é o atual: `[15, 76, 92]`, "Prefeitura Municipal de <cidade>" e as iniciais.
  - **Contraste:** a cor só é usada se tiver contraste de pelo menos 4,5 com o branco (`GC.contraste`). Senão, fica a cor padrão, porque ela é o fundo do cabeçalho das tabelas com texto branco.

  Quem usa a marca:
  - **PDF:** o selo ou o logo (28 × 28 pt, proporção mantida), o nome, os títulos de seção e o cabeçalho das tabelas.
  - **Word:** a variável `cor` do `<style>` e o logo em `<img>` no topo.
  - **Excel e CSV:** só o nome, na aba "Leia-me" e na primeira linha.
- **Nome dos arquivos:** sem mudança. A versão resumida ganha o sufixo `-resumido` (`relatorio-executivo---30-resumido-2026-11-12.pdf`).
- **Auditoria:**
  - `relatorio_exportado`, nova entrada em `GC.ACOES_AUDITORIA`, chamada pela tela. O alvo é o título do relatório (a secretaria vai em `areaAlvo`); o detalhe junta formato, período e "versão resumida" ("PDF · 13/10/2026 a 12/11/2026 (30 dias) · versão resumida");
  - os downloads da Maia continuam sem auditoria nesta fase.

### 6. Meta de prazo

- `GC.metaNoPrazo()` em `js/indicadores.js` devolve a `metaAtual` do `GAB01` para o porte da cidade, ou 85 se o catálogo não estiver carregado.
- `relatorios.js` e `ia/arquivos.js` trocam a constante por essa função. O valor continua 85 em todos os portes, então nenhum número muda. O ganho é haver um lugar só para mudar a meta.
- A meta pactuada não entra aqui: o pacto vale para os indicadores de cada pasta, e o `GAB01` é do Gabinete.

## Arquivos

| Arquivo | Mudança |
|---|---|
| `js/relatorios.js` | `id` em kpis e seções; `ocultar`, `observacoes`, `partes`, `versao`; seção `texto` no CSV; `GC.metaNoPrazo()` |
| `js/rotas.js` | pedaço `sem:` na leitura e na escrita da rota de relatórios |
| `js/tela-relatorios.js` | botão e painel Montar; botões Word e Excel; etiqueta "versão resumida"; seção `texto`; marca no PDF; auditoria |
| `js/relatorio-formatos.js` (novo) | `word`, `excel`, SheetJS, `GC.relatorioWord`, `GC.relatorioExcel`, `GC.marcaDoDocumento` |
| `js/ia/arquivos.js` | usa `relatorio-formatos.js` e `GC.metaNoPrazo()` |
| `js/indicadores.js` | `GC.metaNoPrazo()` |
| `js/auditoria.js` | entrada `relatorio_exportado` |
| `css/relatorios.css` (novo) | painel Montar, etiqueta, menu de formatos (o layout antigo da tela segue em `css/styles.css`) |
| `index.html` | `<script>` de `relatorio-formatos.js` e `<link>` de `css/relatorios.css` (**arquivo compartilhado**: commit pequeno e separado) |
| `tests/relatorios-personalizar.test.js` (novo) | testes abaixo; `tests/relatorios.test.js`, `tests/rotas.test.js` e `tests/maia-acoes.test.js` continuam passando sem mudança |

Nenhum ícone novo: `⚙`, `⬇` e `📝` já existem em `js/icones.js`.

## Testes

- **Ids:**
  - todo kpi e toda seção dos 4 tipos, em todos os períodos válidos, têm `id`, único dentro do relatório;
  - os ids batem com a tabela desta spec, como teste de contrato.
- **`ocultar`:**
  - esconde o kpi e a seção pedidos e mantém o resto na mesma ordem;
  - ids desconhecidos são ignorados;
  - esconder tudo devolve o relatório completo;
  - `topicos` e `painel` não mudam.
- **Mesmos números:** com `ocultar`, cada linha que sobra no CSV é idêntica à do relatório completo.
- **`versao` e `partes`:** `'completa'` sem nada oculto e `'resumida'` com algo oculto; `partes` lista todos os itens com `visivel` certo.
- **Observações:**
  - entram como última seção;
  - são cortadas em 1.000 caracteres;
  - texto em branco não cria a seção;
  - o CSV leva o texto escapado (`;`, aspas, quebra de linha);
  - o Word escapa HTML (`<script>` vira texto).
- **Rota:**
  - `#/relatorios/executivo/-/30/sem:orcamento,recomendacoes` dá `ocultar: ['orcamento', 'recomendacoes']`;
  - um quinto pedaço sem `sem:` é ignorado;
  - escrever uma rota sem nada oculto dá a mesma string de hoje;
  - trocar de tipo limpa `ocultar`.
- **Marca:**
  - `GC.marcaDoDocumento()` usa a cor da personalização quando ela tem contraste e a padrão quando não tem;
  - logo SVG não é devolvido.
- **Meta:** `GC.metaNoPrazo()` é 85 nos três portes. Os testes que hoje citam "meta 85%" continuam passando.
- **Maia:** os testes de `tests/maia-acoes.test.js` que baixam Word e Excel continuam passando com os exportadores movidos.
- **Na tela** (abrir `index.html#/relatorios`):
  - desmarcar uma seção some com ela dos detalhes e muda a rota;
  - recarregar mantém a escolha;
  - baixar PDF, Word e Excel em versão resumida;
  - trocar a paleta em Personalização muda a cor do PDF.

## Fase 2: recorte, gravidade e mês anterior

Decidido em 2026-11-12, depois da fase 1. Mesmo princípio: o filtro entra no `montarRelatorio`, e **todo número do relatório segue o filtro** (indicadores, resumo, seções e painel), para a tela e os arquivos nunca se contradizerem. O que não dá para recortar diz isso no próprio indicador.

### O que entra

1. **Recorte de secretarias** (relatórios executivo e de alertas): escolher quais secretarias entram.
   - **Executivo:**
     - resolvidas, % no prazo e tempo médio vêm de `store.desempenho(null, areas)`, a mesma conta do filtro de secretarias do painel;
     - orçamento e executado somam só as escolhidas;
     - "Precisam de atenção" vem de `store.atencao(areas)`;
     - as tabelas por secretaria e as barras do painel mostram só as escolhidas;
     - as recomendações são filtradas antes do corte de 5;
     - a satisfação é da cidade e diz isso no detalhe ("cidade inteira").
   - **Alertas:**
     - entram só as regras das secretarias escolhidas (as sem secretaria saem);
     - o total, os "críticos agora", o % no prazo e o tempo médio seguem o recorte;
     - os casos por bairro somam só essas pastas;
     - o gráfico "por mês" é a curva da cidade vezes a parte do recorte nos 30 dias. É uma estimativa e diz isso na legenda.
   - **Secretaria e bairro:** não têm recorte (o de secretaria já é uma pasta só; o de bairro é intersetorial de propósito).
2. **Gravidade das ocorrências** (executivo, secretaria e bairro): crítica, alta e média, todas marcadas por padrão.
   - Vale para todo conjunto de ocorrências do relatório e para os números contados nele:
     - executivo: "Precisam de atenção", prazos estourados e recomendações sobre ocorrências;
     - secretaria: alertas ativos e estourados;
     - bairro: ocorrências ativas, prazos estourados e a lista do painel.
   - Não vale para taxas de 30 dias, que não têm gravidade nos dados.
   - O relatório de alertas não tem filtro de gravidade: o "Críticos agora" já é uma gravidade.
3. **Comparar com o mês anterior** (executivo, secretaria e alertas, só no período de 30 dias, o único com o mês anterior nos dados; o de bairro não tem nenhum indicador com mês anterior, então a opção nem aparece):
   - a tabela de indicadores ganha a coluna "Mês anterior";
   - quem não tem esse dado mostra "—";
   - em outros períodos a opção aparece desligada, com a dica "Só no período de 30 dias".

   Fontes do mês anterior:

   | Relatório | Indicadores com mês anterior | Fonte |
   |---|---|---|
   | Executivo | resolvidas, % no prazo | `desempenho(...).resumo.resolvidasAnt` e `noPrazoPctAnt` |
   | Secretaria | % no prazo, tempo médio | `resumo.noPrazoPctAnt` e `tempoMedioHAnt` |
   | Alertas | alertas disparados, % no prazo, tempo médio | `alertasPorMes()[10]` e o `resumo` |

### Como fica

- **Rota:** os ajustes viram pedaços depois do período, cada um opcional e nesta ordem:

  ```
  #/relatorios/<tipo>/<alvo>/<periodo>[/sem:<ids>][/sec:<áreas>][/grav:<gravidades>][/cmp]
  ```

  - Pedaço inválido ou que não vale para o tipo é ignorado.
  - Todas as secretarias ou todas as gravidades marcadas equivalem a nenhum filtro: o pedaço não vai para a rota.
  - Trocar de tipo limpa tudo. Trocar de período mantém, e `cmp` só tem efeito em 30 dias.
- **`GC.montarRelatorio`** passa a aceitar `{ secretarias, gravidades, comparar }`. O relatório ganha `rel.filtros` com o que de fato valeu, e `GC.rotuloFiltros(rel)` devolve, por exemplo, "Recorte: Saúde e Obras · gravidade crítica". Esse rótulo aparece:
  - no cabeçalho da tela;
  - no subtítulo do PDF e do Word (`GC.subtituloDocumento`);
  - na segunda linha do CSV.
- **Montar:** três grupos novos acima de "Observações":
  - "Secretarias" (só no executivo e no de alertas);
  - "Gravidade das ocorrências" (não aparece no de alertas);
  - "Comparar com o mês anterior".

  Como nas partes, a última secretaria ou gravidade marcada não pode ser desmarcada.

### Fica para depois

- Vários alvos lado a lado (por exemplo 3 bairros num relatório).
- "Usar os filtros do mapa".
- Recorte por bairros dentro do executivo.

## Relatórios de comparação

Pedido em 2026-11-12: comparar lado a lado. Vira um quinto tipo, **Comparação**, com três modos.

| Modo | Alvos | Período | O que compara |
|---|---|---|---|
| Bairros | 2 a 4 bairros | últimos 30 dias (dados por bairro só existem para 30 dias) | população, ocorrências ativas e críticas, prazos estourados, satisfação, casos em 30 dias e por mil habitantes, casos por secretaria; a coluna "Média da cidade" é a referência |
| Secretarias | 2 a 4 secretarias | últimos 30 dias, com o mês anterior | resolvidas, % no prazo e tempo médio (com o mês anterior), em aberto, alertas ativos, prazos estourados, orçamento e executado, metas críticas, indicador principal |
| Períodos | dois intervalos de meses da série (A e B) | os dois intervalos | alertas disparados, resolvidas (estimativa, como no executivo) e a média do indicador principal de cada secretaria em cada intervalo, com a diferença e a leitura (melhorou, piorou ou estável, pelo sentido de cada indicador) |

### Regras

- **Mesma fonte das outras telas.** Os números de bairro vêm do mesmo lugar do relatório de bairro, os de secretaria do mesmo lugar do relatório de secretaria e os de períodos da série mensal e da curva de alertas. Nada é gerado só para a comparação.
- **Estrutura:** o documento não tem tabela de indicadores (`kpis` vazio). O conteúdo é a tabela "Comparativo", com uma coluna por alvo, mais as seções do modo. Os ids de seção são:
  - bairros: `comparativo`, `casos-por-secretaria`, `ocorrencias`;
  - secretarias: `comparativo`, `metas`, `alertas-ativos`;
  - períodos: `comparativo`, `alertas-por-mes`.
- **"Montar":** esconder seções e escrever observações funcionam como nos outros tipos. Recorte, gravidade e mês anterior não se aplicam (o modo secretarias já traz o mês anterior). Na tela, "Ver dados detalhados" já abre, porque a tabela é o relatório.
- **Painel da tela:**
  - um cartão por alvo (por bairro: casos por mil habitantes; por secretaria: % no prazo com a tendência; por períodos: alertas, resolvidas, quantos indicadores melhoraram e quantos pioraram);
  - à esquerda, "O que muda de um para outro" (o pior e o melhor em cada indicador, ou as maiores mudanças entre os períodos);
  - à direita, barras do indicador principal.
- **Rota:** o alvo diz o modo.
  - Bairros e secretarias: `#/relatorios/comparacao/bairros:<id>,<id>[,…]/30` e `…/secretarias:<id>,<id>/30`.
  - Períodos: `#/relatorios/comparacao/periodos:m<de>-<ate>/m<de>-<ate>`. O alvo é o período A; o pedaço do período é o B.
  - Alvo inválido (menos de 2 ou mais de 4 ids válidos) abre a comparação padrão: os dois primeiros bairros.
  - O padrão de períodos é os 3 meses anteriores (A) contra os 3 últimos (B).
- **Tela:** a aba "Comparação" entra depois de "Alertas". O topo mostra:
  - o modo (Bairros, Secretarias ou Períodos);
  - para bairros e secretarias, um seletor com caixas de marcar (a 2ª caixa marcada não sai; com 4 marcadas, as outras ficam desligadas);
  - para períodos, dois pares de meses, "de … até …" e "com … até …".
- **Maia:** "gere um relatório comparando os bairros X e Y" (ou duas ou mais secretarias) monta a comparação.
- **Quem vê:** como os outros tipos de outras pastas, o gestor do setor não tem a aba.

## Fases seguintes (registro, sem design fechado)
- **Fase 3: modelos salvos.**
  - **Registro de blocos `GC.blocosRelatorio`:** `{ id, nome, tipos, periodos, montar(store, ctx) }`, no molde de widgets e temas. Os ids desta fase viram os ids dos blocos.
  - **Modelo:** `{ titulo, alvo, periodo, blocos, kpis, observacoes }`, guardado em `gc.relatorios.<cidade>`. Os 4 tipos e os modelos da Maia (prestação, briefing, pauta, planilha) viram o padrão de fábrica, como nas regras de alerta.
  - Níveis pessoal, pasta e todos, como na Personalização, e auditoria `relatorio_*`.
  - A Maia ajustando o modelo ("tire o orçamento").
  - Agendamento simulado no Resumo do dia.
