# Vila Dourada — Painel do Prefeito · v2 · Design

Data: 2026-10-30 · Branch: `v2` · Base: o MVP descrito em `docs/specs/2026-10-28-golden-city-design.md` (tudo que lá está continua valendo, salvo o que esta spec muda).

## Intenção

O gestor viu outro protótipo da mesma ideia e comentou duas coisas: o bloco de **"Exigem decisão agora"** (cartões com a ação recomendada) deveria ficar **abaixo do mapa**, e os **pontos de atenção no mapa precisam ser auto‑explicativos**. Comparando os dois protótipos, o nosso tem o mapa real, o copiloto conversacional e a cidade "viva", mas fica atrás em **explicar por que cada alerta existe** e **de onde vêm os números**.

A v2 traz esses ganhos para o nosso painel **sem perder o que já é nosso** (mapa Leaflet, chat que desenha no mapa, ciclo de acionamento, filtros e painel de indicadores). A audiência continua sendo o time interno; o objetivo é que o prefeito **entenda o mapa sem clicar** e **confie na recomendação** porque vê a regra, as evidências e as fontes.

Nomes de cidade, bairros e pessoas não são relevantes — usamos os que já existem nos dados.

## Objetivos (escopo: itens 1 a 3)

1. **Decisão abaixo do mapa + pontos auto‑explicativos** (o que o gestor pediu).
2. **Alerta explicado:** cada ocorrência mostra regra, evidências, impacto, responsável, ação recomendada e linha do tempo.
3. **Origem dos dados na IA:** as respostas do Copiloto mostram fontes, confiabilidade e a consulta.

> Em 2026-10-30 o usuário retirou o item "Colorir bairros por indicador" do escopo (achou desnecessário depois de ver funcionando).

## Não‑objetivos (ficam para depois)

- Página própria por secretaria (série 12 meses, metas, projeção), relatórios em PDF/CSV, modo apresentação narrado.
- Colorir bairros por indicador (retirado pelo usuário).
- Central de alertas em tabela e tela de regras de monitoramento (a regra aparece **dentro** do alerta, não numa tela própria).
- Massa de dados sintética grande (dezenas de milhares de registros). Os dados continuam escritos à mão, mas **coerentes** entre si.
- Backend, IA real, persistência — iguais ao MVP.

## Anti‑objetivos

- O mapa ficar **poluído**: etiquetas demais a ponto de esconder o próprio mapa. Por isso, nada de etiqueta fixa: resumo ao passar o mouse.
- O bloco de decisão **roubar a altura do mapa** a ponto de o mapa deixar de ser protagonista.
- Mostrar fonte/regra/evidência **inventada de forma incoerente** (ex.: evidência dizendo "4º caso em 30 dias" quando o histórico diz outro número).
- Acoplar os novos campos da IA a ponto de a IA real ser obrigada a mandá‑los — tudo novo no contrato é **opcional**.
- Quebrar o que já funciona: popup com "Acionar", feedback no chat, filtros acumulativos, painel e chat colapsáveis, modo sem internet.

## Decisões tomadas com o usuário (vistas em mockups)

### 1. Bloco "Exigem decisão agora" + pontos auto‑explicativos
- **Bloco abaixo do mapa**, dentro da coluna central, **colapsável** (mesma lógica dos outros painéis: preferência lembrada no navegador). Título "⚠️ Exigem decisão agora" + subtítulo "críticas e altas em aberto, com a ação recomendada" + contador "ver todas (N)".
- **3 cartões** com as ocorrências mais urgentes em aberto (críticas antes de altas; dentro da mesma gravidade, a mais antiga primeiro). Cada cartão: número (1, 2, 3), gravidade, secretaria, bairro, há quanto tempo; título; uma linha de evidência; caixa **"Ação recomendada"**; rodapé com responsável ("Sem responsável" em vermelho, ou o status, ex.: "📡 Defesa Civil acionada") e botão **"Acionar [secretaria]"**. Clicar no cartão abre a gaveta de detalhes (item 2).
- **Pontos do mapa (revisto pelo usuário em 2026-10-30, depois de ver no navegador):** as etiquetas fixas poluíam o mapa, então **todos os pontos** mostram um **resumo ao passar o mouse**: gravidade, ícone + título, bairro, há quanto tempo, impacto, situação/responsável e "clique para agir". A cor da gravidade e o pulsar dos críticos continuam.
  - **Legenda fixa** no canto do mapa: cor = gravidade (crítica/alta/média), ícone = tipo do problema, selo = situação (📡 acionada, 🚧 em campo).
  - Passar o mouse num cartão do bloco **acende o ponto** correspondente no mapa e **abre o resumo** dele.
- O bloco respeita os filtros atuais (secretarias e bairro): mostra as mais urgentes **dentro do filtro**.

### 2. Alerta explicado
- O **popup continua pequeno**: gravidade, título, bairro, tempo, impacto, responsável, botão **"Acionar [secretaria]"** e botão **"Ver detalhes →"**.
- "Ver detalhes" abre uma **gaveta sobre o mapa** (lado direito do mapa, fechável) com:
  - **Por que este alerta disparou:** a regra em linguagem de regra (ex.: `chuva_prevista > 40 mm E galeria.atraso > 30 dias`), quais fontes ela cruza (ex.: INMET × Infraestrutura) e quantas vezes disparou em 30 dias.
  - **Evidências nos dados:** 2–3 linhas com números.
  - **Impacto e responsável:** impacto (pessoas, equipamentos afetados) e um seletor de responsável (lista de cargos da secretaria).
  - **Ação recomendada pela IA** (destacada em roxo, cor da IA).
  - **Linha do tempo:** eventos com horário relativo.
  - Botões **"Atribuir e acionar"** e **"✨ Perguntar à IA"** (manda ao Copiloto uma pergunta sobre aquele alerta).
- **Depois de acionar**, a linha do tempo avança junto com o ciclo que já existe (acionada → em campo → resolvida), com o nome do responsável escolhido; as mensagens da secretaria continuam no chat.
- Os cartões do bloco "Exigem decisão agora" abrem a mesma gaveta.

### 3. Fontes e confiabilidade nas respostas da IA
- Toda resposta do Copiloto que trouxer esses dados ganha um **rodapé**: "📚 Fontes" com as tabelas consultadas (chips), **confiabilidade** (alta/média/baixa + motivo curto, ex.: "3 fontes · atualizadas há 5 min") e a **consulta gerada**, recolhida atrás de "Ver consulta".
- Mensagens sem esses campos aparecem como hoje.

## Contrato da IA — acréscimos (todos opcionais)

Além do que já existe (`texto`, `grafico`, `mapa`, `acoes`):

```json
{
  "fontes": ["saude.atendimentos_ubs", "planejamento.bairros"],
  "confiabilidade": { "nivel": "alta | media | baixa", "motivo": "3 fontes · atualizadas há 5 min" },
  "consulta": "SELECT bairro, AVG(espera_min) FROM saude.atendimentos_ubs …"
}
```

- `GC.sanearResposta` passa a validar os novos campos (texto curto, listas de strings, nível dentro dos três valores) e descartar o que vier inválido, como já faz com o resto.
- O contexto enviado à IA (`perguntar`/`aoEvento`) pode incluir a ocorrência em foco quando a pergunta nasce de "✨ Perguntar à IA" na gaveta.

## Dados (o que precisa existir no mock)

- Cada ocorrência (inclusive as extras que surgem durante a demo) ganha: `regra` (expressão + fontes cruzadas + disparos em 30 dias), `evidencias` (2–3 linhas), `impacto` (texto curto além de `afetados`), `acaoRecomendada`, `responsavel` (inicialmente vazio) e uma lista de responsáveis possíveis por secretaria.
- Evidências que citam histórico usam os números de `historico30d`; as que citam satisfação usam `satisfacaoPorBairro`; nada contraditório entre gaveta, cartões, chat e indicadores.
- O roteiro da IA ganha `fontes`, `confiabilidade` e `consulta` nas respostas em que fizer sentido.

## Restrições

- Mesmas do MVP: HTML + JS clássico (sem módulos ES), abre via `file://`, bibliotecas por CDN (Leaflet, leaflet.heat, Chart.js), português do Brasil, estilo institucional claro.
- Testes com `node --test` para a lógica (store, contrato, roteiro da IA, escolha dos 3 cartões); verificação visual no navegador para o resto.
- Sem internet: o painel continua funcionando (mapa indisponível, mas bloco de decisão, chat e painel seguem).

## Escolhas feitas pelo Claude — sujeitas a revisão

- **Responsáveis:** 2–3 cargos fictícios por secretaria (ex.: "Coord. de Defesa Civil"). "Acionar" pelo popup ou cartão usa o primeiro cargo da lista; a gaveta permite escolher outro antes de acionar.
- **Bloco de decisão colapsado** mostra só a linha do título com o contador, para devolver altura ao mapa; o mapa se reenquadra ao abrir/fechar, como já faz com os painéis.
- **Quem fica no bloco "Exigem decisão agora":** críticas e altas **ainda não resolvidas**. As em aberto vêm primeiro (crítica antes de alta, mais antiga primeiro); as já acionadas/em campo vêm depois, com o cartão mostrando o status no rodapé e o botão desabilitado. Resolvida sai do bloco. Assim, acionar não faz o cartão sumir na hora: ele muda de estado, e o espaço só abre quando a secretaria resolve. O contador "ver todas (N)" conta as mesmas (não resolvidas, críticas+altas, dentro do filtro).
- **"ver todas (N)"** expande o bloco no próprio lugar numa **lista compacta** (uma linha por ocorrência, com rolagem própria e altura máxima de ~2 linhas de cartão), e "ver menos" volta aos 3 cartões. Clicar numa linha abre a gaveta.
- **"✨ Perguntar à IA"** na gaveta: o roteiro responde com **uma resposta genérica montada a partir da própria ocorrência** (regra, evidências, histórico do bairro em `historico30d`, ação recomendada), com `fontes`/`confiabilidade`/`consulta`, foco no ponto e o botão de acionar se ainda estiver em aberto. Sem respostas escritas à mão por ocorrência.
- **Sem reatribuição:** depois de acionada, o responsável fica fixo; na gaveta o seletor vira texto e "Atribuir e acionar" some (como o "Acionar" do popup hoje).

## Deixado para quem for construir

- Texto exato de regras, evidências, impactos e ações de cada ocorrência (coerentes com os dados).
- Tempos de animação da gaveta e do bloco, posição exata da legenda no mapa.
- Estrutura interna do código, mantendo o módulo da IA isolado atrás do contrato.
