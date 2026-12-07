# Vila Dourada — Relatórios · Design (entrega 2 de 3)

Data: 2026-10-30 · Branch: `main`, sem commits (o usuário commita) · Base: `docs/specs/2026-10-30-vila-dourada-navegacao-secretarias-design.md` (entrega 1, já feita).

## Intenção

O painel precisa ser o lugar central de informação do prefeito. Isso inclui sair dele com **informação fácil para agir em melhorias** e levar para a reunião do secretariado. O protótipo de referência tem uma tela de **Relatórios** com 4 tipos, períodos e exportação, e o usuário aprovou o mockup dessa tela: tipo e período no topo, o relatório montado na tela e os botões CSV/PDF.

## Objetivos

1. **Nova tela "📄 Relatórios"** no menu, entre o Painel e o grupo Secretarias, com rota própria.
2. **4 tipos de relatório**, que montam na tela na hora:
   - **Executivo do Gabinete**: visão consolidada das 7 secretarias e recomendações;
   - **Secretaria**, com um seletor de secretaria: evolução, metas, unidades e alertas da pasta;
   - **Bairro**, com um seletor de bairro: comparação com a média da cidade, unidades e ocorrências do bairro;
   - **Alertas**: desempenho das regras automáticas e da resposta das secretarias.
3. **Período**: 7 dias, 30 dias, 90 dias ou 12 meses.
4. **Estrutura comum a todo relatório**, nesta ordem:
   - título e subtítulo;
   - período com datas;
   - 4 a 6 números (KPIs);
   - **resumo em texto**;
   - seções (tabelas, barras simples, listas);
   - fontes.
5. **Exportar**:
   - **CSV**, separado por `;`, com BOM para o Excel abrir acentuado. Leva os KPIs e cada tabela;
   - **PDF**, com cabeçalho "Prefeitura Municipal de Vila Dourada", o aviso "Dados simulados para demonstração", título, período, KPIs, resumo, tabelas e fontes.
6. **Atalhos de outras telas:**
   - "📄 Gerar relatório" na página de cada secretaria abre o relatório daquela secretaria (30 dias);
   - "📄 Relatório executivo" na visão geral das secretarias.

## Não‑objetivos

- Central de alertas e tela de Dados (entrega 3).
- Agendar ou enviar relatórios por e-mail, editar o relatório, gráficos interativos dentro do PDF.
- Massa de dados diária: as contagens por período saem dos dados mensais que já existem ou de um novo dado mensal de alertas (ver "Dados").

## Anti‑objetivos

- Números do relatório que contradizem o resto do painel. Exemplos:
  - o % no prazo de 30 dias diferente da visão geral;
  - o orçamento diferente da página da secretaria;
  - a evolução diferente do gráfico de 12 meses.
- Recomendações genéricas ("melhorar a gestão"). Cada recomendação cita **quem, o quê e o número** que a justifica.
- O PDF quebrar sem internet. Sem a biblioteca, o botão PDF fica desabilitado com uma dica, e o CSV continua funcionando.

## Decisões tomadas com o usuário

- A tela segue o mockup aprovado (`layout.html`, tela 3):
  - **barra de tipo e período** no topo, com os botões **⬇ CSV** e **⬇ PDF** à direita;
  - abaixo, o relatório montado num cartão branco, como um documento.
- Os 4 tipos, os períodos e a exportação vieram do modelo de referência, que o usuário pediu para seguir.

## Dados

- **Taxas e tempos** (% no prazo, tempo médio) **sempre usam os últimos 30 dias** de `store.desempenho()`, que é a mesma fonte da visão geral. Em períodos diferentes de 30 dias, o rótulo diz "(30 dias)".
- **Contagens** (ocorrências resolvidas, alertas disparados) **seguem o período**:
  - 30 dias = o mesmo número da visão geral;
  - 7 dias = `round(30 dias × 7 / 30)`;
  - 90 dias e 12 meses = a soma dos últimos 3 ou 12 meses de um novo `GC.data.alertasPorMes` (12 valores, nov/2025–out/2026), em que **o último mês é o total de 30 dias**.

  A divisão por secretaria segue a proporção dos 30 dias.
- **Evolução no relatório de Secretaria** = a série de 12 meses que já existe:
  - 7 e 30 dias: o último mês contra o anterior;
  - 90 dias: os 3 últimos meses;
  - 12 meses: os 12 meses com a meta.
- **Orçamento**: `GC.data.secretarias[area].orcamento`. O executivo soma as dotações e pondera o % executado pela dotação.
- **Regras**: `GC.data.regras` (expressão, fontes, `disparos30d`).

### Definições que fecham as contas (respostas à revisão do design)

- **"Alerta disparado"** = um disparo de regra automática. O total de 30 dias é a **soma de `regras[*].disparos30d`** (89 hoje).
  - **Por secretaria:** soma as regras dos tipos daquela área. O tipo vira área pelas ocorrências dos dados.
  - **Por bairro:** não existe disparo por bairro. A seção se chama **"Casos registrados por bairro (30 dias)"** e usa `historico30d`, com esse nome, para não se passar pela mesma medida.
- **`GC.data.alertasPorMes`** guarda os **11 meses anteriores** (nov/2025–set/2026). O 12º mês (out) é **calculado**: é o total de 30 dias acima, e não fica escrito à mão.
- **Resolvidas em 90 dias e 12 meses** = resolvidas de 30 dias (ao vivo, de `store.desempenho()`) × (soma dos alertas no período ÷ alertas do último mês), arredondado. Em 7 dias, ×7/30.
- **Ao vivo:** a montagem recebe o **store**, não só os dados. O relatório aberto se redesenha junto com a cidade, como as outras telas, então o "30 dias" sempre bate com a visão geral.
- **Datas do período:**
  - 7 e 30 dias contam em **dias** até hoje;
  - 90 dias e 12 meses contam em **meses**, iguais aos que foram somados: "ago/2026 a out/2026" e "nov/2025 a out/2026".

## Restrições

- Mesmas de sempre: HTML + JS clássico, `file://`, português do Brasil, estilo institucional claro.
- Bibliotecas novas só por CDN e com versão fixa: **jsPDF 2.5.1** e **jspdf-autotable 3.8.2**.
- A montagem dos relatórios é uma **função pura e testável** com `node --test`. Os testes cobrem:
  - cada tipo × período;
  - a coerência com o resto do painel;
  - as recomendações;
  - o CSV.

  A tela e o PDF são verificados no navegador.

## Escolhas feitas pelo Claude — sujeitas a revisão

- **Rota:** `#/relatorios/<tipo>/<alvo>/<periodo>`, com `tipo` em `executivo | secretaria | bairro | alertas`, `alvo` = id da área, id do bairro ou `-`, e `periodo` em `7 | 30 | 90 | 12m`. Exemplo: `#/relatorios/secretaria/saude/30`. Rota incompleta ou inválida vira `executivo/-/30`. O F5 mantém o relatório.
- **Conteúdo do Executivo:**
  - KPIs: orçamento total, % executado, ocorrências resolvidas no período, % no prazo (30 dias), precisam de atenção agora e satisfação.
  - Seções:
    - "Painel das secretarias": secretaria, orçamento, executado, no prazo, status e indicador principal;
    - "Precisam da sua atenção agora": título, motivo e situação;
    - "Recomendações": até 5, numeradas.
- **Recomendações do Executivo**, geradas por regras, nesta ordem:
  1. Cada ocorrência com prazo estourado: "Cobrar a <secretaria> sobre <título> (estourado há <tempo>)".
  2. Secretaria abaixo da meta de prazo: "Pedir plano de ação à <secretaria>: <n>% no prazo (meta 85%)".
  3. Meta do plano de governo crítica: "Destravar a meta '<título>' (<secretaria>, <n>%, prazo <prazo>)".
  4. Ocorrência conjunta sem gabinete: "Convocar gabinete de crise para <título> (<secretarias>)".
- **Conteúdo do Secretaria:**
  - KPIs: orçamento, executado, % no prazo (30 dias), tempo médio, alertas ativos e status.
  - Seções: evolução (tabela mês × valor × meta), metas do plano de governo, unidades e alertas ativos.
- **Conteúdo do Bairro:**
  - KPIs: população, ocorrências ativas, prazos estourados, satisfação e casos em 30 dias.
  - Seções:
    - "Comparação com a média da cidade": por secretaria, casos do bairro contra a média por bairro e "casos por mil habitantes"; satisfação do bairro contra a da cidade;
    - unidades no bairro (de todas as secretarias);
    - ocorrências ativas no bairro.
- **Conteúdo do Alertas:**
  - KPIs: alertas disparados no período, críticos agora, % resolvidos no prazo (30 dias) e tempo médio de resposta (30 dias).
  - Seções: por secretaria, por regra (expressão, fontes e disparos em 30 dias), por bairro e **por mês** (só em 90 dias e 12 meses).
- **Barras simples** nas seções em que comparar ajuda (% executado por secretaria e alertas por mês): uma barra em HTML/CSS, sem Chart.js, para sair igual no PDF como tabela.
- **Nome dos arquivos exportados:** `relatorio-<tipo>-<alvo>-<periodo>-<aaaa-mm-dd>.csv` / `.pdf`.
- **Período com datas:** termina em "hoje" (`GC.agora()`) e começa N dias antes. Para 12 meses, vai de nov/2025 a out/2026, como as séries.
- **Copiloto:** não muda nesta entrega.

## Deixado para quem for construir

- O texto exato do resumo de cada tipo, desde que use só números que o relatório mostra.
- O layout fino do PDF (fonte, margens, quebra de página).
- A estrutura interna: um módulo de montagem puro e um módulo de tela e exportação.
