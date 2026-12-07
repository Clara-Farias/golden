# Cobrança com resposta: o prefeito acompanha, o secretário responde

Data: 2026-11-12 · Branch: `versao-davi` · Fase 1 de 5 (ver "Depois desta fase")

## Contexto

Hoje a cobrança é um botão de mão única:

- Ela é só um campo na ocorrência (`o.acaoPrefeito = 'cobrar'`, `js/store.js` em `agir`). Não tem prazo de
  resposta, resposta nem histórico próprio, e ocupa a única ação permitida por ocorrência: depois de cobrar, o
  prefeito não consegue cobrar de novo nem convocar o gabinete.
- A secretaria "responde" sozinha (`GC.textoSecretaria(o, 'cobrada')`, com a previsão tirada do número do id), e a
  simulação resolve a ocorrência 6 s e 16 s depois (`AVANCOS_MS` em `js/app/simulacao.js`). Não sobra nada para
  o prefeito acompanhar.
- O secretário não fica sabendo da cobrança, não pode responder e não muda a situação da ocorrência (o perfil
  setor só prioriza; `store.avancar` só é chamado pela simulação).

## Objetivo

A cobrança vira um registro com ciclo de vida. O prefeito vê o que cobrou e em que pé está cada cobrança. O
secretário recebe, responde com informação de verdade e encerra com evidência.

## Decisões

1. **A cobrança sai de `acaoPrefeito`.** `acaoPrefeito` continua valendo para priorizar e gabinete. A cobrança fica
   num registro próprio (`js/cobrancas.js`). Assim, cobrar não impede convocar o gabinete depois.
2. **Uma cobrança aberta por ocorrência.** Enquanto houver uma aberta, o botão "Cobrar" dá lugar ao estado dela.
   "Cobrar de novo" só aparece quando a cobrança **venceu** (ver Estados) e reaproveita o mesmo registro
   (`vezes++`), para a linha do tempo contar "cobrada 2×".
3. **A resposta é do secretário, não do sistema.** A fala automática da cobrança deixa de existir. Sem ninguém na
   pasta (demonstração com uma aba só), uma secretaria simulada responde (ver Simulação).
4. **As duas abas conversam.** As cobranças ficam em `localStorage` (`gc.cobrancas.<cidade>`) e cada aba ouve o
   evento `storage`, como já fazem os gabinetes (`gc.gabinetes.<cidade>`). O prefeito numa aba e o secretário em
   outra veem a mesma cobrança.
5. **A cobrança guarda um retrato da ocorrência** (título, bairro, área, gravidade, prazo). Cada aba simula a
   própria cidade, e uma ocorrência extra pode existir numa aba e ainda não existir na outra; o retrato garante que
   a cobrança sempre tenha o que mostrar.

## Estados

```
aberta ──responder──▶ respondida ──resolver com evidência──▶ encerrada
  │                       │
  │                       └──pedir novo prazo──▶ novo_prazo ──aprovar──▶ respondida (prazo novo)
  └──pedir novo prazo─────────────────────────▶      │
                                                     └──recusar──▶ aberta (vale o prazo anterior)
```

- `aberta`: o prefeito cobrou e a secretaria ainda não respondeu.
- `respondida`: há uma resposta do tipo previsão, justificativa ou pedido de recurso.
- `novo_prazo`: o secretário pediu mais tempo; espera o prefeito aprovar ou recusar.
- `encerrada`: o secretário marcou a ocorrência como resolvida, com evidência. Também encerra se a ocorrência for
  resolvida por outro caminho (sem evidência; o registro diz isso).

**Vencida** é calculada, não guardada. A cobrança venceu quando:
- está `aberta` e passou o prazo de resposta; ou
- está `respondida` com previsão e a previsão passou sem a ocorrência resolver; ou
- está `respondida` com justificativa ou pedido de recurso (sem previsão) e passou um novo prazo de resposta,
  contado da resposta: a secretaria deve uma atualização.

Na implementação, o pedido de recurso ganhou o botão "Ciente" para o prefeito: ele tira o item de "Esperam
você" sem aprovar nem recusar (a decisão sobre o recurso fica para a fase 4).

Prazo de resposta pela gravidade: crítica 30 min, alta 1 h, média 2 h (`GC.PRAZO_RESPOSTA_MIN`).

## Registro

```js
{
  id: 'cb-1',
  ocorrenciaId: 'oc-03',
  area: 'limpeza',
  retrato: { titulo, bairroId, severidade, prazoMin, criadaEm },
  de: { usuarioId, quem },            // quem cobrou (GC.usuarioAtual())
  em: 1731400000000,
  vezes: 1,
  prazoRespostaEm: 1731401800000,
  estado: 'aberta',                   // aberta | respondida | novo_prazo | encerrada
  previsaoEm: null,                   // da última previsão aceita
  novoPrazoPedido: null,              // { horas, motivo, em }
  respostas: [                        // em ordem; o histórico inteiro aparece nas duas telas
    { tipo: 'previsao', minutos: 40, texto: '', quem, em },
    { tipo: 'justificativa', motivo: 'falta_equipe', area: null, texto: '', quem, em },
    { tipo: 'recurso', pedido: 'veiculo', texto: '', quem, em },
    { tipo: 'novo_prazo', horas: 6, motivo: '…', quem, em },
    { tipo: 'decisao', aprovado: false, texto: '', quem, em },        // do prefeito
    { tipo: 'recobranca', quem, em },                                  // do prefeito
    { tipo: 'evidencia', texto: '…', foto: 'data:image/jpeg;…', quem, em },
  ],
  simulada: false,                    // true quando a resposta veio da secretaria simulada
}
```

Valores fechados (rótulos em `js/cobrancas.js`):
- `justificativa.motivo`: `falta_equipe` (Falta equipe), `clima` (Chuva ou clima), `outra_pasta` (Depende de
  outra secretaria; pede `area`), `material` (Falta material), `outro` (texto obrigatório).
- `recurso.pedido`: `equipe`, `veiculo`, `material`, `verba`, `outro` (texto sempre obrigatório: o que e quanto).
- `previsao.minutos`: atalhos 30, 60, 120 e "hoje até as 18 h"; ou um valor livre.
- `novo_prazo`: horas (atalhos 4, 12, 24, 48) e motivo obrigatório.
- `evidencia`: descrição obrigatória; foto opcional, reduzida no navegador para JPEG de até 640 px de lado (cabe no
  `localStorage`; acima de 300 KB a foto é recusada com aviso).

## Peças

| Arquivo | O quê |
|---|---|
| `js/cobrancas.js` (novo) | `GC.criarCobrancas({ armazenamento, agora, cidade })`: `cobrar(o, de)`, `recobrar(id, de)`, `responder(id, resposta)`, `pedirNovoPrazo(id, horas, motivo, quem)`, `decidirPrazo(id, aprovado, texto, quem)`, `encerrar(id, evidencia)`, `daOcorrencia(oid)`, `lista({ area, estado })`, `vencida(c)`, `pendentesPara(perfil)`, `assinar(fn)`, `recarregar()` (chamado no evento `storage`). Lógica pura, sem DOM, testável no `vm`. `GC.cobrancas` é a instância do navegador. |
| `js/cobrancas-ui.js` (novo) | HTML da lista e do bloco da cobrança no detalhe, e o formulário de resposta. `GC.htmlCobrancas(lista, perfil)`, `GC.htmlBlocoCobranca(c, perfil)`, `GC.ligarCobrancas(el, acoes)`. |
| `css/cobrancas.css` (novo) | Lista, selo de estado, formulário de resposta, miniatura da foto. `<link>` depois de `css/v3.css`. |
| `js/store.js` (compartilhado) | `GC.acoesDisponiveis`: "cobrar" quando estourada e sem cobrança aberta, sem olhar `acaoPrefeito`. `agir(id, 'cobrar')` grava na linha do tempo e chama `GC.cobrancas.cobrar`, sem mexer em `acaoPrefeito`. Novo `resolver(id, texto)` (pula direto para resolvida, para o encerramento com evidência). Novo `GC.tratada(o)` = `acaoPrefeito` ou cobrança não vencida. Sai o caso `'cobrada'` de `GC.textoSecretaria`. |
| `js/decisao.js` | Terceira aba **📣 Cobranças** na gaveta Alertas, com contador do que espera quem está vendo. "Precisam de você" passa a usar `GC.tratada(o)` no lugar de `!!o.acaoPrefeito`. |
| `js/gaveta.js`, `js/foco.js`, `js/mapa-logica.js` | Trocam `acaoPrefeito` por `GC.tratada(o)` onde decidem "pendente", "pulsa" e "alarme". Cobrança vencida volta a pulsar. |
| `js/gaveta.js` | Bloco "Cobrança" no detalhe da ocorrência: estado, prazo, histórico e as ações do perfil. |
| `js/app/simulacao.js` | Tira o `AVANCOS_MS` da cobrança (fica só para priorizar). Secretaria simulada (ver abaixo). |
| `js/app.js` (compartilhado) | Cria `GC.cobrancas`, ouve `storage`, redesenha ao mudar, liga as ações do bloco e da aba. A ação em lote da Maia (`agirLote`, cobrar) passa por `store.agir`, então não muda. |
| `js/perfil.js` (compartilhado) | `GC.podeNaCobranca(acao, c, p)`: setor responde, pede prazo e encerra só na pasta; prefeito cobra, recobra e decide prazo. Matriz: linhas "Responder cobrança" e "Aprovar novo prazo". |
| `js/auditoria.js` | Novas ações: `cobranca_responder`, `cobranca_pedir_prazo`, `cobranca_aprovar_prazo`, `cobranca_recusar_prazo`, `cobranca_recobrar`, `cobranca_encerrar` (grupo "ocorrencias"). O histórico simulado de 30 dias ganha algumas respostas. |
| `js/app/cabecalho.js` | O botão Alertas soma as cobranças que esperam quem está vendo (`marcarBotaoAlertas`). |
| `index.html` (compartilhado) | Tags de `js/cobrancas.js` (depois de `js/store.js`), `js/cobrancas-ui.js` e `css/cobrancas.css`. |
| `js/icones.js` | Ícone para emoji novo, se aparecer algum (o teste `icones.test.js` cobra). |

## Telas

### Prefeito: aba "📣 Cobranças" na gaveta Alertas

Agrupada pelo que pede ação dele, nesta ordem:

1. **Esperam você**: novo prazo pedido e pedido de recurso ainda sem decisão. Botões: "Aprovar prazo" e "Recusar"
   (texto opcional); para recurso, "Ver no mapa" e "Abrir gabinete" (escalar). No recurso não há aprovar ou
   recusar nesta fase: ele fica como pedido registrado.
2. **Venceram**: sem resposta no prazo, ou previsão passou. Botões: "Cobrar de novo" e "Abrir gabinete".
3. **Em andamento**: respondidas, dentro da previsão. Mostra a última resposta em uma linha ("Previsão: chega em
   25 min", "Justificativa: chuva").
4. **Encerradas hoje**: com a evidência (descrição e miniatura da foto).

Cada item: título, bairro, secretaria, "cobrada há X" (e "2×" se recobrada), selo de estado, tempo restante do
prazo de resposta ou da previsão. Clique abre o detalhe da ocorrência com o bloco "Cobrança".

O contador da aba conta só os grupos 1 e 2.

### Secretário: aba "📣 Cobranças" na gaveta Alertas

Só as cobranças da pasta, ordenadas pelo prazo de resposta que vence primeiro:

1. **Para responder** (`aberta`, inclusive vencida, com "venceu há X" em vermelho).
2. **Prazo recusado** (voltou para `aberta` com a decisão do prefeito à vista).
3. **Em andamento** (respondidas e `novo_prazo` aguardando o prefeito).
4. **Encerradas hoje**.

O contador da aba conta só o grupo 1 e 2. A aba abre por padrão quando há cobrança para responder.

### Bloco "Cobrança" no detalhe da ocorrência

Histórico em linha do tempo (quem, quando, o quê). Abaixo, as ações do perfil:

- **Secretário**, com a cobrança `aberta` ou `respondida`: quatro botões que abrem o formulário certo no próprio
  bloco: "⏱ Previsão", "Justificar", "Pedir recurso", "Pedir novo prazo". E "✅ Resolver com evidência"
  (descrição obrigatória, foto opcional), que encerra a cobrança e chama `store.resolver`.
- **Prefeito**: conforme o estado, "Aprovar prazo" / "Recusar", "Cobrar de novo", "Abrir gabinete".

Uma resposta nova do secretário avisa o prefeito pelo aviso discreto (`avisar` em `simulacao.js`) e pela Maia no
chat, e vice-versa para a decisão do prefeito.

## Simulação

- Ao cobrar, a ocorrência **não** avança mais sozinha.
- **Presença:** a aba do secretário grava `gc.presenca.<cidade>.<area>` com a hora a cada 15 s. Presença com menos
  de 45 s significa "tem gente na pasta".
- **Sem gente na pasta**, a secretaria simulada responde depois de 8 a 20 s. O tipo sai do id da cobrança, de forma
  determinística: 6 em 10 previsão, 2 justificativa, 1 recurso, 1 novo prazo. Previsão simulada: a ocorrência vai a
  "em campo" na metade do tempo e encerra com evidência simulada (texto, sem foto) no fim, com tempo comprimido
  (1 min previsto = 1 s). Novo prazo simulado espera a decisão do prefeito; aprovado, segue como previsão.
- **Com gente na pasta**, nada é simulado: quem responde é a pessoa.
- `?demo=1` mantém o comportamento acima (as respostas simuladas são a graça da apresentação).

## Maia

- Ação pronta no grupo de decisões do prefeito: "Quais cobranças estão sem resposta?", e no do secretário: "O que
  eu tenho para responder?" (`js/ia/acoes-prontas.js` + casos em `tests/maia-acoes.test.js`).
- Tema novo `js/ia/tema-cobrancas.js` (ordem 185), chaves "cobrança", "cobranças", "resposta", "novo prazo".
  Responde com a contagem por grupo e um botão por item que abre o detalhe.
- O foco "Por onde começar?" (`js/ia/foco-decisoes.js`) passa a contar cobrança vencida como "pede cobrar de novo".

## Testes

`tests/cobrancas.test.js` (com `armazenamento` em memória e `agora` controlado):
- cobrar cria `aberta` com o prazo de resposta da gravidade; cobrar de novo uma não vencida falha;
- vencida: aberta depois do prazo; respondida com previsão passada; não vence se encerrada;
- responder cada tipo exige os campos obrigatórios e muda para `respondida`;
- novo prazo: `novo_prazo` → aprovar → `respondida` com `previsaoEm` novo; recusar → `aberta`;
- encerrar exige descrição; recusa foto acima do limite;
- `recobrar` só em vencida, soma `vezes` e reabre o prazo de resposta;
- permissões: setor de outra pasta não responde; setor não decide prazo; prefeito não responde;
- duas instâncias sobre o mesmo armazenamento: o que uma grava, a outra lê depois de `recarregar()`;
- `pendentesPara` devolve os grupos certos para cada perfil.

Atualizar: `GC.acoesDisponiveis` em testes que esperam "uma ação por ocorrência"; `ia-temas.test.js` (ordem 185
única); `icones.test.js`, se surgir emoji.

## Ordem dos commits

1. `js/cobrancas.js` + `tests/cobrancas.test.js` (sem tocar em nada compartilhado).
2. Compartilhados, pequeno: `store.js` (`acoesDisponiveis`, `agir`, `resolver`, `GC.tratada`), `perfil.js`,
   `index.html`, `app.js`.
3. Telas: `cobrancas-ui.js`, `css/cobrancas.css`, `decisao.js`, `gaveta.js`, `cabecalho.js`, troca de
   `acaoPrefeito` por `GC.tratada`.
4. Simulação e presença.
5. Auditoria, Maia e ações prontas.

## Textos

No tom de `identidade-visual/tom-de-voz.md`: curtos, diretos, sem jargão. Exemplos:
- Selo: "Sem resposta", "Venceu há 12 min", "Previsão: 25 min", "Pediu mais 6 h", "Resolvida".
- Prefeito: "Limpeza Urbana pediu mais 6 h: chuva forte desde as 14 h." / "Aprovar prazo" / "Recusar".
- Secretário: "O prefeito cobrou há 5 min. Responda até 15h40." / "Quando a equipe chega?"

## Fora desta fase

- Equipes da pasta e despacho; mudar a situação para "a caminho" ou "no local" à mão; devolver ocorrência
  mal encaminhada; juntar duplicadas (fase 2).
- "Vão estourar nas próximas 2 h" e a caixa "o que eu preciso fazer hoje" na tela inicial do secretário (fase 3).
- Pedido de ajuda a outra secretaria; decisão do prefeito sobre pedido de recurso (fase 4).
- Metas pactuadas, plano de ação, reunião de resultados, níveis dentro da pasta e delegação (fase 5).
- As cobranças das tarefas do gabinete de crise (`crise.js`) continuam com a resposta automática; o mesmo
  padrão chega lá depois desta fase.

## Em aberto

- Os prazos de resposta (30 min, 1 h, 2 h) servem para a demonstração?
- O prefeito pode cobrar de novo antes de vencer? (A spec diz que não, para não virar insistência sem informação nova.)
- Pedido de recurso pede uma decisão do prefeito já nesta fase, ou basta ficar registrado?
