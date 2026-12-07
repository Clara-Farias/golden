# Maia v2: entender melhor, lembrar a conversa e ajudar fora do chat

Data: 2026-11-12 · Branch: `versao-davi`

## Contexto

A Maia é roteirizada (`js/ia-roteiro.js` + um tema por arquivo em `js/ia/tema-*.js`). Até a v1, o motor contava
quantas palavras-chave de cada tema apareciam **como trecho** da pergunta: todas valiam 1, nada desclassificava um
tema, o empate ia para a menor `ordem` e cada pergunta era tratada sozinha. Sem tema, a resposta era sempre "Não
encontrei isso…" com as mesmas sugestões fixas.

Perguntas testadas no motor da v1:

| Pergunta | Tema escolhido | Por quê |
|---|---|---|
| "escreva um ofício cobrando a Infraestrutura" | obras | "c**obra**ndo" contém "obra" |
| "fila de escola no Porto" | saúde | "fila" empata com "escola" e saúde tem ordem menor |
| "queda de árvore na Vila Nova" | energia | "queda" é genérica |
| "como está a saúde no Centro?" | saúde | o bairro é ignorado (só a coleta lia bairro) |
| "Como está o bairro Centro?" (botão do painel do bairro) | fallback | nenhum tema fala de bairro |
| "e no mês passado?", "compare Centro e Porto" | fallback | sem memória e sem extrator |

O contrato com a IA real continua o mesmo: `GC.ia.perguntar(texto, contexto)` e `GC.ia.aoEvento(evento, contexto)`
devolvem uma Resposta (`js/contrato.js`). Tudo o que entra aqui é detalhe da IA roteirizada ou campo opcional novo.

## Fases

1. **Entender a pergunta** (esta entrega): extrator único, pesos, exclusões, casamento por palavra, pergunta de volta,
   "Você quis dizer…", bairro em qualquer tema e panorama do bairro.
2. **Memória e conversas**: últimos turnos por conversa ("e no mês passado?" reaproveita tema e bairro), várias
   conversas na gaveta da Maia, guardadas no navegador por perfil. Mexe em `chat.js` e `app.js`.
3. **Período, comparação e porquê**: dados simulados do mês anterior em `data.js`, comparador genérico de bairros
   (gancho `porBairro(id)` nos temas) e "por que piorou?" cruzando tendências, ocorrências e prazos (selo análise).
4. **Ação em lote e rascunhos**: "cobrar todas as críticas da Infraestrutura" mostra a lista e pede confirmação;
   ofício de cobrança, comunicado (reaproveita `crise.rascunho`), nota à imprensa e resposta ao cidadão, editáveis,
   com Copiar e PDF. O contrato ganha os campos `documento` e a ação `agirLote`.
5. **Maia nas telas**: "Perguntar à Maia" com o contexto da tela no gabinete de crise, nos relatórios, no Resumo do dia
   e nas Decisões. O `ocorrenciaFoco` vira `foco: { tipo, id }`.

A fase 1 vem primeiro porque as outras usam o que o extrator devolve. Depois dela, 4 e 5 podem andar em paralelo.

## Fase 1 em detalhe

### Extrator: `GC.iaEntender(texto)` em `js/ia/entender.js`

Puro e testável em Node. Devolve:

```js
{
  q,                 // texto normalizado (sem acento, minúsculo)
  palavras,          // q quebrado em palavras
  bairros,           // ids citados, na ordem em que aparecem ("compare Centro e Porto" → ['centro', 'porto_dourado'])
  secretarias,       // ids de área citados pelo nome ("Infraestrutura", "Defesa Civil", "Secretaria de Saúde")
  equipamentos,      // tipos da busca citados pelos sinônimos de GC.TIPOS_BUSCA ("creche" → 'escola')
  periodo,           // null | { id: 'hoje'|'ontem'|'semana'|'semana_passada'|'mes'|'mes_passado'|'dias'|'ano', dias? }
  comparar,          // "compare", "versus", "diferença entre"
  porque,            // "por que", "motivo", "causa"
  intencao,          // null | 'rascunho' | 'lote'
  documento,         // null | 'oficio' | 'comunicado' | 'nota' | 'resposta'
  acao,              // verbo do lote: 'cobrar' | 'priorizar' | null
  continuacao,       // começa com "e …" ("e no mês passado?") ou é curta e sem assunto próprio
}
```

- **Bairro:** nome inteiro ou um apelido gerado sozinho: palavra do nome com 5 letras ou mais, que só um bairro tem e
  que não é genérica ("Porto" → Porto Dourado, "Flores" → Jardim das Flores). Vale para as três cidades.
- **Secretaria:** nome da área e nome da secretaria, por palavra inteira.
- **Equipamento:** os sinônimos que a busca rápida já tem. Sem `busca.js` carregado (testes), a lista fica vazia.

### Pontuação dos temas

- Casamento **por palavra**: a chave precisa começar no início de uma palavra ("obra" casa "obras", não "cobrando").
- Chave com peso: `'escola'` vale 2 (padrão); `{ termo: 'uti', peso: 3, inteira: true }`. Peso 3 para o que é
  específico ("UTI", "CadÚnico", "insulina"), 1 para o genérico ("linha", "fila", "queda", "estoque").
- `inteira: true`: a palavra é a chave ou o plural dela ("meta"/"metas", mas não "metade"; "uti", mas não "útil").
- `exclui`: palavras que pedem outro assunto. Se aparecem, o tema sai, a não ser que ele tenha casado uma chave de
  peso 3 ("fila de escola" tira a saúde; "UBS perto da escola" não tira).
- O tema de maior soma vence. Empate fica com a menor `ordem`, **menos** quando o empate é fraco (soma abaixo de 3):
  aí a Maia pergunta de volta.

### Pergunta de volta (`cenario: 'esclarecer'`)

"Fiquei em dúvida sobre “fila”. Você quer saber das UBS ou das escolas e creches?" com dois botões ("UBS",
"Escolas e creches"). O botão refaz a pergunta com o tema escolhido (`payload.tema`, lido em `contexto.tema`).
Cada tema ganha `nome` (rótulo do botão) e `assunto` ("das UBS").

### "Você quis dizer…" (fallback)

Sem tema, a Maia procura os 3 temas mais próximos: palavras com erro de digitação (distância de edição pequena até a
chave), prefixo comum e secretaria citada. Cada tema ganha `exemplo`, a pergunta mostrada no botão. Se nada se
aproxima, ficam as sugestões de sempre. Pedido de rascunho ou de lote ainda sem suporte diz isso com clareza.

### Bairro em qualquer tema

Se a pergunta cita bairros e o tema não trata bairro sozinho (`entendeBairro: true`, como a coleta), o motor acrescenta
os números do bairro na área do tema (casos em 30 dias, posição entre os bairros, ocorrências em aberto) e destaca o
bairro no mapa. Até 3 bairros na mesma frase.

### Panorama do bairro (`cenario: 'bairro'`)

Pergunta só com bairro ("Como está o bairro Centro?"): ocorrências em aberto, a mais grave, as áreas com mais casos em
30 dias e a satisfação. Para o gestor de uma secretaria, só a pasta dele.

### Arquivos

- `js/ia/entender.js` (novo) e `<script>` no `index.html`, logo depois de `ia-roteiro.js`.
- `js/ia-roteiro.js`: pontuação, esclarecimento, fallback, bairro genérico e panorama. `GC.ia.pontuar(texto)` para
  testes e depuração.
- `js/ia/tema-*.js`: pesos, `exclui`, `nome`, `assunto` e `exemplo`.
- `js/app.js` (commit pequeno à parte): a ação `perguntar` repassa `payload.tema` e mostra o rótulo do botão como fala
  do usuário.
- `tests/ia-entender.test.js` (novo).

## Fase 2 em detalhe

### Memória no motor

- A resposta devolve `memoria: { tema, bairros, periodo }` (campo opcional do contrato, validado em `contrato.js`:
  bairros precisam existir, até 5). A IA real pode devolver o mesmo campo ou não devolver nada.
- O app manda os últimos turnos em `contexto.memoria` (do mais antigo ao mais novo). Vale o último turno com assunto:
  pergunta de volta e fallback não apagam o assunto anterior.
- **Continuação**: a pergunta começa com "e …" ("e no Porto?", "e a segurança?") ou tem até 5 palavras e só traz
  bairro, período ou comparação. Quem diz "bairro" quer o panorama, não o assunto anterior.
  - Sem assunto próprio, fica o tema anterior. Com assunto novo ("e a segurança?"), troca o tema e mantém os bairros.
  - Bairro novo substitui; com "compare", junta aos anteriores ("compare com a Lagoa" → Centro e Lagoa Azul).
  - O período passa adiante até a pergunta trazer outro.
- **Período que o tema ainda não separa** (até a fase 3, todos menos "hoje" e "este mês"): a Maia diz isso primeiro,
  "Ainda não tenho os números do mês passado separados neste assunto; abaixo, o quadro atual (últimos 30 dias)."
  Um tema que já separa lista os ids em `periodos`.
- "e no mês passado?" numa conversa sem assunto: "Esta conversa ainda não tem um assunto para eu seguir…".

### Várias conversas: `js/conversas.js`

- `GC.criarConversas(armazenamento, { agora })`: `atual`, `nova`, `abrir`, `apagar`, `registrar(mensagem)`,
  `lembrar(turno)`, `memoria()`, `retomar()` e `lista()`. Só lógica; testável em Node.
- Guardadas no navegador por cidade e perfil (`gc.maia.conversas.<cidade>[.<perfil>]`), até 20 conversas, 80
  mensagens e 6 turnos de memória cada. Conversa vazia não se acumula.
- Ao abrir o painel, a conversa de hoje volta desenhada e sem novo cumprimento (tom de voz: cumprimento só na primeira
  mensagem do dia). De outro dia, começa uma nova e a antiga fica na lista.
- Na gaveta da Maia: "Nova conversa" e "Conversas anteriores" no topo; a lista mostra título (a primeira pergunta),
  quando e quantas perguntas, com apagar. Esc fecha só a lista. CSS em `css/maia-conversas.css`.
- `js/chat.js` registra cada mensagem (prefeito, Maia e secretarias) e redesenha a conversa ao reabrir, sem animação
  e sem contar como não lida. `js/app.js` cria as conversas e manda a memória em `perguntar`.

## Fase 3 em detalhe

### Dados: `GC.data.historicoMesAnterior`

Os 30 dias antes dos últimos 30, por área e bairro, no formato do `historico30d` (em `data.js`; `cidade.js` leva para
os bairros das outras cidades). Coerente com as tendências: alagamentos sobem (Centro), quedas de energia sobem (Vila
Nova), coleta piora (Porto Dourado). As resolvidas de `desempenho30d.anterior` nunca passam desses casos.

### Temas que contam casos: campo `historico`

Alagamento, energia, saúde (UBS), segurança, trânsito, coleta e educação ganham `historico: '<área>'`. É o que liga o
tema ao mês anterior, à comparação e ao "por quê". Temas sem `historico` (leitos, obras, medicamentos…) continuam
como antes; para eles, um período que falta segue sendo dito ("Ainda não tenho…").

### Mês passado

- Num tema com `historico`: "Na cidade, foram 31 casos de Defesa Civil no mês anterior e 39 nos últimos 30 dias
  (+26%). A maior alta foi em Centro (2 → 4)…". Com bairro, a mesma linha por bairro. Gráfico com as duas séries,
  mapa nos bairros que subiram, base de 60 dias.
- No panorama do bairro: total do mês anterior × últimos 30 dias e o gráfico por área com as duas séries.
- Semana passada, ontem e ano continuam sem dado separado e a Maia diz isso.

### Comparação dentro de um tema

Dois bairros ou mais num tema: a linha de cada bairro, "Entre eles, Centro tem mais casos de Segurança." e o gráfico
por bairro com o mês anterior e os últimos 30 dias.

### "Por que piorou?" (`selo: 'analise'`)

- Qual área: a do tema da pergunta (se tem `historico`), senão a do tema anterior da conversa, senão o indicador que
  mais piorou (dentro da pasta do gestor). O "piorou" casa o tema do resumo, mas aqui a pergunta é a causa.
- O texto: variação dos casos entre os dois meses, os bairros que puxaram, o prazo e o tempo médio da secretaria
  (antes × agora), o indicador da semana, o ponto mais urgente e uma sugestão (cobrar um plano quando o prazo caiu,
  acompanhar quando não caiu). Ações: cobrar (quando o perfil pode) e ver no mapa.
- Não inventa piora: se os casos caíram, começa por "Pelos registros, não piorou: …".
- "explique a lotação" não é pedido de causa; só "por que", "motivo" e "causa".

## Fase 4 em detalhe

### Ação em lote (`cenario: 'lote'`, ação `agirLote`)

- O extrator reconhece o lote por "todas", "em lote" ou o plural do grupo ("cobre as críticas", "priorize as
  atrasadas") e o recorte: `severidade: 'critica'` e `estourado` ("atrasadas", "estouradas", "fora do prazo").
- Secretaria: a citada, a do tema da pergunta ("priorize todos os alagamentos"), a do assunto anterior; o gestor do
  setor fica na pasta dele. Bairro: o citado ou o da pergunta anterior.
- Só entram as ocorrências em que a ação ainda vale (`GC.acoesDisponiveis`: cobrar exige prazo estourado), até 12, as
  mais graves primeiro. A Maia lista o que vai fazer, diz quantas ficaram de fora e por quê, e termina com "Confirma?".
- Nada acontece até o botão "📣 Cobrar as N" / "⚡ Priorizar as N". No clique, `app.js` age em cada uma que ainda
  aceita a ação (clicar de novo, ou reabrir a conversa, não cobra duas vezes) e a Maia confirma quantas foram.
- O gabinete de crise fica fora do lote: abre uma sala por vez. O contrato só aceita `cobrar` e `priorizar`, até 30 ids.

### Rascunhos (`cenario: 'rascunho'`, campo `documento`)

- `js/ia/rascunhos.js` (`GC.iaRascunho`) monta o texto com os dados; o motor escolhe secretaria e bairro como no lote.
- **Ofício de cobrança:** número em branco, data por extenso, destinatário, assunto, as ocorrências de prazo estourado
  (ou as em aberto) com idade e atraso, o prazo da secretaria (agora e no mês anterior) e o pedido de um plano em 48 h.
- **Comunicado à população:** a ocorrência do assunto (ou a mais grave do recorte), a secretaria responsável, a
  orientação da área e os telefones de emergência, com a versão SMS (até 160 caracteres, sem acento).
- **Nota à imprensa:** casos do mês com a variação sobre o mês anterior, prazo, tempo médio e o atendimento do momento.
- **Resposta ao cidadão:** o caso em aberto no bairro e a situação dele (não promete prazo que já venceu); sem caso,
  diz que vai encaminhar à secretaria.
- Sem secretaria (ofício, nota, resposta), a Maia pergunta qual, com as que têm mais em aberto. "Faça um rascunho" sem
  tipo pergunta qual dos quatro. Sem ocorrência para comunicar, diz isso.
- No chat: título, texto editável, SMS com contador, "Copiar texto" e "Baixar PDF" (`GC.exportarDocumentoPdf`).
  A edição fica guardada na conversa. CSS em `css/maia-documentos.css`.
- Tom: número primeiro, sem juridiquês e sem emoji no texto do documento.

## Fase 5 em detalhe

### Contexto da tela: `contexto.foco`

- `js/app/maia-telas.js` (`GC.criarAppMaiaTelas`) monta o foco da tela aberta e o põe em toda pergunta
  (`GC.focoMaiaAtual()`, lido por `app.perguntar`):
  - gabinete de crise com uma sala aberta: `{ tipo: 'gabinete', resumo, rascunhos }` (de `js/app/telas.js`, `focoMaia`);
  - tela Relatórios: `{ tipo: 'relatorio', rel }` (o mesmo `GC.montarRelatorio` da tela);
  - Resumo do dia aberto: `{ tipo: 'resumoDia', resumo }` (`doca.dadosResumoDia`);
  - gaveta de Alertas aberta: `{ tipo: 'decisoes', lista }` (as exceções do recorte atual).
- Qualquer botão com `data-maia="<pergunta>"` abre a Maia e pergunta com esse foco; `data-maia-foco` força a tela
  quando o botão está num cartão ou gaveta que fecha ao abrir a Maia.
- No motor, cada tela tem uma resposta em `js/ia/foco-<tela>.js` (`GC.focosIA[tipo].responder(foco, ent, ctx)`).
  Ela vale para as perguntas sobre a tela; devolve `null` para as outras. Pergunta com assunto próprio ("o que fazer
  com as obras?") vai direto para o tema; pedido de rascunho fica com a tela.

### O que a Maia faz em cada tela

- **Gabinete de crise** (botão "🛞 Perguntar à Maia" no cabeçalho da sala): "O que falta neste gabinete?" dá tarefas
  concluídas, as atrasadas (secretaria e quanto além do prazo), o último comunicado e a sugestão (cobrar a mais
  atrasada, publicar o alerta ou avaliar o encerramento). Encerrado, o balanço. "Escreva o comunicado" devolve o
  rascunho da fase sugerida, o mesmo da aba Comunicado (publicar continua na aba, que escolhe canais e registra).
- **Relatórios** ("🛞 Resumir com a Maia" no cabeçalho): os três primeiros tópicos, os números do painel com a
  tendência e o que fazer primeiro. No relatório de uma secretaria, oferece o ofício de cobrança.
- **Resumo do dia** ("🛞 Por onde começar?"): a primeira decisão com o motivo e a ação sugerida (com o botão), a
  segunda, a chuva em risco, o gabinete ativo ou sugerido e o que mais piorou (com "Por que piorou?").
- **Alertas** ("🛞 Por onde começar? Pergunte à Maia"): separa as exceções que pedem cobrança (prazo estourado), as que
  pedem gabinete (mais de uma secretaria) e as que se repetem no bairro, e oferece cobrar as estouradas de uma vez
  (o lote da fase 4, com confirmação).
