# Vila Dourada — Prefeito cuida das exceções + Desempenho · Design

Data: 2026-10-30 · Branch: `v2` · Base: `docs/specs/2026-10-30-golden-city-v2-design.md` (continua valendo, salvo o que esta spec muda).

## Intenção

Hoje o painel faz o prefeito **acionar** cada ocorrência. Isso não bate com a realidade de nenhum centro de operações (COR no Rio, Digital Mayor's Office em Seul, 311 em Chicago/NY, CitiStat em Baltimore): a ocorrência vai **sozinha** para a secretaria responsável, com **prazo**, e o prefeito só entra no que **fugiu do normal**. Na apresentação, isso vira: *"o prefeito não deve ser o gargalo; o sistema encaminha sozinho e ele só entra no que precisa dele."*

Além disso, o usuário quer que o prefeito tenha **a visão de tudo que foi resolvido, do que está ruim e das métricas** — um balanço de desempenho das secretarias.

## Objetivos

1. **Encaminhamento automático com prazo.** Toda ocorrência nasce encaminhada à secretaria, com responsável e prazo pela gravidade. A cidade anda sozinha durante a demo.
2. **Prefeito cuida das exceções.** O bloco abaixo do mapa vira **"👁️ Precisam da sua atenção"**, e as ações do prefeito passam a ser **Cobrar, Priorizar e Gabinete de crise**.
3. **Aba "Desempenho · 30 dias"** no painel de Indicadores: o que foi resolvido, o que está ruim e as métricas por secretaria.

## Não‑objetivos

- Reatribuir responsável, editar prazo à mão, configurar metas.
- Relógio acelerado de demo (prazo continua em tempo real; ver "Dados").
- Página própria por secretaria, relatório em PDF.
- Backend, IA real, persistência — iguais ao MVP.

## Anti‑objetivos

- O prefeito continuar parecendo o gargalo (qualquer botão "Acionar" sobrando).
- O bloco de atenção virar uma lista de tudo: ele só mostra exceções; se nada fugiu do normal, mostra o estado vazio.
- Números do Desempenho incoerentes com o resto (ex.: mais resolvidas no mês do que casos no `historico30d`; ranking dizendo uma coisa e a frase "o que está ruim" outra).
- Quebrar o que já funciona: hover dos pontos, gaveta, Esc em camadas, filtros acumulativos, recortes da faixa, chat que desenha no mapa, modo sem internet.

## Decisões tomadas com o usuário (vistas em mockups)

### 1. Ciclo da ocorrência
- Status novos: **`encaminhada` → `em_campo` → `resolvida`**. Somem `aberta` e `acionada`.
- Ao nascer (inclusive as que chegam durante a demo), a ocorrência já está **encaminhada**: responsável = primeiro cargo da secretaria, prazo pela gravidade. Linha do tempo: "Regra disparou automaticamente" → "Encaminhada à {secretaria} · responsável: {cargo}".
- A **cidade anda sozinha**: as secretarias confirmam, vão a campo e resolvem sem clique, e as mensagens continuam chegando no chat.
- **Algumas atrasam**: uma ocorrência com prazo estourado **fica parada** ("sem equipe em campo") até o prefeito agir.

### 2. Prazo
- **Prazo por gravidade: crítica 2 h, alta 24 h, média 72 h** (palpite do Claude, aceito pelo usuário).
- Gaveta mostra uma faixa de prazo: "⏰ Estourado há X" ou "faltam X", com barra de progresso e o responsável.

### 3. Faixa do topo
- Sai **"aguardando ação"**, entra **"prazo estourado"** (clicável como recorte, como os outros números). Ficam: críticas, prazo estourado, em atendimento, satisfação.

### 4. Bloco "👁️ Precisam da sua atenção" (substitui "Exigem decisão agora")
- Subtítulo: "o que fugiu do normal". Mesmo comportamento de hoje: abaixo do mapa, colapsável, 3 cartões, "ver todas (N)", passar o mouse acende o ponto, clicar abre a gaveta.
- Cada cartão tem um **selo com o motivo**, em destaque:
  - **⏰ Prazo estourado há X**
  - **🤝 Envolve N secretarias**
  - **🔁 Nº caso no bairro em 30 dias**
- Linha de situação ("📡 Encaminhada há 5 h · prazo era 2 h · sem equipe em campo") e as ações cabíveis.

### 5. Ações do prefeito (substituem "Acionar" em cartões, popup, gaveta e chat)
- **📣 Cobrar** — a secretaria responde no chat com a posição ("equipe sai em N min") e a ocorrência volta a andar (vai a campo e depois resolve).
- **⚡ Priorizar** — a ocorrência fura a fila: o prazo cai pela metade e a equipe vai a campo na hora.
- **🚨 Gabinete de crise** — só para ocorrências que envolvem mais de uma secretaria: cada secretaria envolvida confirma no chat, e a linha do tempo registra.
- Cada ação fica registrada na linha do tempo ("Prefeito cobrou a Defesa Civil", etc.).
- Popup do mapa: **Cobrar**, **Priorizar** e **Ver detalhes →**.

### 6. Aba "Desempenho · 30 dias" (painel de Indicadores)
- O painel ganha duas abas: **Agora** (tudo o que existe hoje) e **Desempenho · 30 dias**.
- **3 números do mês**: resolvidas, % no prazo e tempo médio, cada um com a variação contra o mês anterior.
- **⚠️ O que está ruim**: até 3 frases geradas pelo sistema: pior secretaria em % no prazo (quando abaixo da meta), bairro com mais prazos estourados agora e tipo/indicador que mais piorou.
- **Ranking das secretarias**: resolvidas, % no prazo, tempo médio e atrasadas agora. A pior fica em vermelho, e clicar numa linha filtra o mapa por aquela secretaria (mesmo efeito do menu).
- **✅ Resolvidas recentemente**: inclui as resolvidas durante a demo, marcando "no prazo" ou "X atrasada". Clicar mostra no mapa onde foi.
- **Respeita os filtros**: com um bairro selecionado, tudo vira o desempenho daquele bairro.
- **Meta de prazo: 85%** (palpite do Claude, aceito).

### 7. Copiloto
- Novo tema **"desempenho"** ("como está o desempenho da Infraestrutura?", "quem está atrasando?"): texto + gráfico de barras do % no prazo por secretaria + fontes/confiabilidade/consulta, como os outros.
- As respostas que hoje oferecem "Acionar" passam a oferecer **Cobrar** ou **Priorizar**. A saudação inicial fala em prazos estourados, não em "aguardando ação".

## Dados

- `prazoMin` por gravidade (constante). Prazo começa quando a ocorrência nasce (`abertaHaMin`).
- **Ocorrências conjuntas**: 2–3 ocorrências ganham `areasEnvolvidas` (ex.: queda de energia em Vila Nova + Saúde por causa do hospital; alagamento no Centro + Mobilidade). As demais envolvem só a própria secretaria.
- **Estado inicial coerente**: as ocorrências já começam em estágios diferentes (umas encaminhadas, outras em campo), e o tempo que já passou faz algumas estarem com prazo estourado logo na abertura (hoje: hospital com fila de 4 h e coleta atrasada há 3 dias, por exemplo). Na abertura da demo, o bloco de atenção precisa ter pelo menos 3 cartões, com os três tipos de motivo representados.
- **Desempenho mensal** por secretaria (escrito à mão): resolvidas no mês, % no prazo, tempo médio e o mesmo para o mês anterior. **Resolvidas no mês ≤ casos daquela secretaria em `historico30d`**; recortado por bairro, usa a proporção do `historico30d` daquele bairro. As resoluções da demo somam em tempo real.
- O "🔁 Nº caso no bairro" usa `historico30d[area][bairro] + 1`.

## Restrições

- Mesmas do MVP: HTML + JS clássico (sem módulos ES), abre via `file://`, Leaflet/leaflet.heat/Chart.js por CDN, português do Brasil, estilo institucional claro.
- Testes com `node --test` para a lógica (ciclo e prazos no store, quem entra no bloco de atenção e em que ordem, ações do prefeito, métricas de desempenho e frases do "o que está ruim", tema novo da IA); verificação visual no navegador para o resto.
- Sem internet: tudo continua funcionando, exceto o mapa.

## Escolhas feitas pelo Claude — sujeitas a revisão

- **O que é "prazo estourado"**: ocorrência ainda **encaminhada** (sem equipe em campo) cujo prazo já passou. Uma ocorrência em campo com prazo vencido **não** conta: a equipe já está lá. Toda encaminhada que estoura o prazo **fica parada** até o prefeito agir. Essa única regra alimenta o número da faixa, o recorte, o bloco e o botão Cobrar.
- **A cidade sozinha não mexe nas exceções**: o avanço automático só pega ocorrências que **não** estão no bloco de atenção (conjuntas e recorrentes ficam esperando o prefeito). Ele também **para quando restam 15 ocorrências ativas**, para o mapa não esvaziar numa apresentação longa. As ocorrências que chegam durante a demo continuam chegando.
- **Uma ação por ocorrência**: Cobrar, Priorizar e Gabinete de crise colocam a ocorrência no ciclo de hoje (em campo em ~6 s, resolvida em ~16 s). Depois de qualquer uma delas, os botões de ação somem e a situação mostra o que foi feito ("📣 Cobrada · equipe a caminho"). Gabinete de crise põe todas as secretarias envolvidas em campo.
- **Números da aba "Agora" vêm dos mesmos dados do Desempenho**: o "% no prazo" e o tempo médio que existem hoje (`indicadoresBase`) passam a ser calculados a partir do desempenho mensal + resoluções da demo, para as duas abas não se contradizerem.
- **Filtros na aba Desempenho**: ela segue **só o filtro de bairro**, não o de secretaria. Assim o ranking fica completo, e clicar numa linha filtra o mapa sem esvaziar a tabela. Com um bairro selecionado:
  - "resolvidas" é proporcional ao `historico30d` do bairro;
  - % no prazo e tempo médio continuam sendo os da secretaria, marcados "(cidade)";
  - "o que está ruim" usa frases do bairro: prazos estourados no bairro agora, secretaria com mais casos no bairro em 30 dias e satisfação do bairro abaixo da média da cidade.
- **Ordem do bloco de atenção**: prazo estourado primeiro (o mais estourado antes), depois conjuntas, depois recorrentes; dentro do mesmo motivo, crítica antes de alta.
- **Quem é "recorrente"**: crítica ou alta cujo bairro teve **6+ casos** da mesma área em 30 dias. Com 4+, 10 das 24 ocorrências seriam recorrentes e o bloco perderia o sentido.
- **Selos múltiplos**: uma ocorrência pode ter mais de um motivo; o cartão mostra o primeiro na ordem acima e os outros como selos menores.
- **Ritmo da cidade sozinha**: a cada ~20 s uma ocorrência dentro do prazo avança uma etapa (encaminhada → em campo → resolvida). Após Cobrar/Priorizar, o avanço segue o ciclo de hoje (em campo em ~6 s, resolvida em ~16 s).
- **O que sai do bloco**: a ocorrência deixa o bloco quando o motivo dela some. Ex.: depois de Cobrar, ela volta a andar e sai do bloco quando vai a campo; recorrentes e conjuntas saem quando resolvidas.
- **Priorizar** fica disponível para qualquer ocorrência não resolvida e não priorizada; **Cobrar** só aparece com prazo estourado; **Gabinete de crise** só em conjuntas que ainda não tiveram gabinete.
- **Aba lembrada** no navegador, como os outros painéis.
- **Roteiro de apresentação** (`docs/roteiro-apresentacao.md`) atualizado para o novo fluxo.

## Deixado para quem for construir

- Números exatos do desempenho mensal e quais ocorrências começam em campo, contanto que respeitem as regras de coerência acima.
- Textos das falas das secretarias para Cobrar/Priorizar/Gabinete.
- Layout fino da aba de Desempenho e da faixa de prazo na gaveta.
- Estrutura interna do código, mantendo o módulo da IA isolado atrás do contrato.
