# Maia preditiva: avisar antes do problema, com a ação pronta

Data: 30/11/2026 · Branch: `versao-davi` · Fases 1 e 2 feitas; fase 3 por fazer

## De onde veio

Hoje a Maia quase só responde. Os temas de `js/ia/` esperam a pergunta; o que ela fala sozinha é pouco:

- `GC.ia.aoEvento` (`js/ia-roteiro.js`) fala só quando alguém age numa ocorrência e o bairro já teve 2 casos ou mais
  em 30 dias ("problema que se repete").
- O escalonamento das regras (`avisarEscaladas` em `js/app/simulacao.js`) avisa quando a regra pede escalar.
- O "vai estourar" da caixa é uma janela fixa de 2 h (`GC.JANELA_ANTECIPA_MIN`), que não olha se há equipe livre.

O que já é previsão está espalhado, e cada tela mostra o seu pedaço sem ninguém juntar:

- Chuva × áreas de risco: `GC.risco.resumo()` dá `horasAte` e o `preventivo` (área de risco alto ainda não atingida).
  O Resumo do dia usa isso para sugerir o gabinete preventivo e o destaque `chuva`.
- Remédios: `GC.medicamentos.resumo()` dá `vaoFaltar` (acaba antes do pedido chegar), `compras` e `remanejamentos`.
- Eventos: `GC.eventos.resumo()` dá `planosAtrasados` e `proximos30`.
- Séries de 12 meses com `projecao` em `GC.data.secretarias[a].serie`, o ritmo das metas (`GC.ritmoIndicador`),
  o histórico por bairro (`GC.data.historico30d`), os casos recorrentes (`GC.casosRecorrentes`) e o calendário
  sazonal (`GC.sazonal`).

A proposta: a Maia junta esses sinais, diz **o que vem aí** nas próximas horas e dias e oferece a ação de prevenção
já pronta. Quem decide continua sendo a pessoa.

## A ideia

**Sinal** é um aviso de algo que ainda não é alerta, mas vai ser se ninguém fizer nada. Cada sinal tem:

```js
{
  id: 'remedio_falta:insulina',  // tipo:alvo, estável entre chamadas (chave de dispensa e de auditoria)
  tipo: 'remedio_falta',         // um de GC.TIPOS_SINAL
  area: 'saude',                 // pasta que faria a prevenção (recorte do setor)
  bairroId: null | 'lagoa-azul',
  titulo: 'Insulina acaba antes do pedido chegar',
  porque: 'A rede tem 17 dias de estoque e o pedido chega em 20.',
  horizonteH: 17 * 24,           // em quantas horas o problema aparece (ordena e diz "em 3 dias")
  impacto: { pessoas | familias | unidades },  // o número que já existe na fonte, nunca estimado aqui
  confianca: 'alta' | 'media' | 'baixa',
  fontes: ['medicamentos.estoque'],            // prefixos do catálogo GC.FONTES_DADOS (js/fontes-dados.js)
  acoes: [ { rotulo, tipo, payload } ],        // as mesmas ações do chat (agirLote, abrirTela, passarDemanda…)
  rota: '#/…'                                  // a tela de origem do número
}
```

Na tela, o bloco se chama **"A Maia vê chegando"** e cada linha diz o quê, em quanto tempo e o porquê em uma
frase, com um botão de ação e "Ver de onde vem".

## Regras (valem para todas as fases)

1. **Uma fonte por número.** O sinal lê a MESMA função da tela de origem (`GC.risco.resumo`, `GC.medicamentos.resumo`,
   `GC.eventos.resumo`…), como já é regra no cruzamento e nos módulos. Nada de número gerado só para a previsão.
   O teste confere, para cada tipo, que o número do `porque` é o da fonte.
2. **Ela sugere, nunca age sozinha.** Toda ação sai pelo caminho de sempre (`GC.agirNaTarefa`, `app.telas.abrirPreventivo`,
   `agirLote`), com a permissão dele, "Desfazer" e auditoria. Sem a permissão da ação, a linha mostra só "Ver de onde vem".
3. **Sinal não é alerta.** Não repete o que já está aberto: alvo com ocorrência aberta (ou demanda aberta com o mesmo
   `contexto: { tipo: 'sinal', id }`) não vira sinal. Quando o problema acontece, o sinal some e o alerta assume.
4. **Honestidade.** No protótipo, "previsão" é regra + tendência + época do ano, não modelo treinado. A tela diz
   "estimativa", mostra a confiança e a idade da fonte (`GC.frescorDaFonte`). A confiança cai um degrau quando a fonte
   de fora está velha, como a `confiabilidade` de `js/ia-roteiro.js`.
5. **Pouco e bom.** No Início, no máximo 3 (ordem: horizonte, depois impacto). "Não ajudou" cala o sinal; "Não quero
   esse tipo" cala o tipo por 7 dias, por pessoa. Tudo o mais fica em "Ver todos" (o tema da Maia).
6. **Recorte.** O setor vê só os sinais da pasta (`GC.areasDoPerfil`); o perfil sem mapa vê só os que não dependem dele.
   Nunca o ponto de uma pessoa: o sinal é sobre lugar, unidade ou serviço.
7. **Datas pelo relógio.** Toda conta de tempo usa `GC.agora()` / `GC.relogio`, nunca `new Date()`.

## Fase 1: o motor e os seis primeiros sinais

### Motor

`js/ia/sinais.js` (carregado depois dos temas de `js/ia/`, antes de `js/ia/acoes-prontas.js`):

- `GC.TIPOS_SINAL`: `{ id, nome, area | null, icone, ordem }` para cada tipo. O emoji precisa de ícone em `js/icones.js`.
- `GC.sinaisMaia(ctx, { areas, agora, dispensas })`: puro, devolve a lista ordenada. `ctx` traz `ocorrencias` (as abertas
  da store), `tarefas` (`GC.tarefasUnificadas`) e o recorte. Cada tipo é uma função `(ctx) => sinal[]` registrada em
  `GC.geradoresSinal` (para que um tipo novo não mexa no motor).
- `GC.textoSinal(s)`: a frase curta para a fala (`GC.textoParaFala`) e para o resumo em áudio.

### Os seis tipos

| Tipo | Fonte (a mesma da tela) | Vira sinal quando | Confiança | Ação pronta |
|---|---|---|---|---|
| `chuva_area` | `GC.risco.resumo(abertas)` | encosta (deslizamento) com `horasAte` ≤ 24 e não `atingida`; a área de alagamento vai para o bueiro | alta se ≤ 6 h, média se ≤ 24 h | "Abrir o gabinete preventivo" (só no risco alto e com `crise.abrir`), "Passar demanda à Defesa Civil" com a ação da área e "Ver a área no mapa" |
| `bueiro_antes_chuva` | previsão de `GC.risco` + `GC.data.historico30d.defesa_civil` | chuva prevista em 24 h > 20 mm (o limiar da regra `bueiro`) e: a área de alagamento que a chuva alcança em até 24 h (um sinal por bairro), ou os bairros com 2 ou mais casos da Defesa Civil em 30 dias e sem área mapeada (um sinal só, com a lista); nunca com alagamento, bueiro ou outra ocorrência da Defesa Civil aberta no bairro | alta com área e histórico; média nos outros | "Passar demanda à Limpeza Urbana" (desobstruir, roteiro `limpeza_geral`, prazo antes da chuva) |
| `remedio_falta` | `GC.medicamentos.resumo().vaoFaltar` | `faltaAntesDoPedido` | alta (é conta de estoque); média se `fatorIA` ≠ 1 | "Passar demanda à Saúde": antecipar a entrega (com pedido) ou comprar a quantidade sugerida (sem); o remanejamento entre UBS, quando há, vai no detalhe |
| `leitos_pico` | `GC.leitos.resumo()` + `GC.vigilancia.resumo()` + `GC.sazonal` | unidade em atenção (80 a 89%) e, no mesmo bairro, casos de dengue da semana ≥ 2 vezes a média (o critério da regra "surto"), ou a temporada de internações em curso ou começando no mês que vem | média com surto (7 dias); baixa só com a temporada (30 dias) | "Passar demanda à Saúde: plano de contingência" e "Ver os leitos" |
| `evento_frente` | `GC.eventos.resumo().proximos` | evento em até 7 dias com frente que não ficou pronta (um sinal por frente, na pasta dela) | alta | "Passar demanda à <pasta da frente>" com o que falta e "Ver o evento" |
| `recorrente_temporada` | `GC.casosRecorrentes` + `GC.sazonal` | temporada que começa no mês que vem e a mesma pasta com casos recorrentes (um sinal por temporada, com os bairros) | média | "Passar demanda" com a primeira ação do "O que fazer" da temporada e "Abrir a temporada" |

Os limiares ficam em `GC.LIMITES_SINAL` no mesmo arquivo, com o mesmo número da regra de alerta quando existe uma
(o teste confere `bueiro_antes_chuva` contra a condição da regra `bueiro` em `js/data-alertas.js`).

### Demanda que nasce de um sinal

- `contexto: { tipo: 'sinal', id: s.id, nome: s.titulo }` em `GC.CONTEXTOS_TAREFA`. Abre o "Passar demanda" de sempre
  (`GC.htmlFormTarefa`) já preenchido, numa folha no `<body>` (`abrirDemandaSinal` em `js/app/telas.js`): pasta, texto,
  detalhe, bairro, prazo sugerido ("Antes da chuva": 3/4 do horizonte, no mínimo 1 h) e o roteiro de campo. A pessoa
  revisa e passa (`GC.agirNaTarefa`, com auditoria e "Desfazer"). Nada é passado com um clique só.
- Com a demanda aberta, o sinal sai da lista (regra 3) e o cartão da demanda mostra o chip "Aviso da Maia: <título>".
- As ações dos sinais são dois tipos novos no contrato da Maia (`js/contrato.js`): `passarDemandaSinal` e
  `abrirPreventivoSinal`. Quem executa é `GC.agirNoSinal` (`js/app/telas.js`), também pela conversa (`GC.acaoChatUso`).
  `GC.acaoSinalPermitida` esconde o botão sem a permissão do caminho de sempre.

### Onde aparece

- **Início (modo Cartões):** bloco "A Maia vê chegando" na coluna do meio, abaixo de "Esperam a sua decisão"
  (`sinaisHtml` em `js/tela-inicio.js`; estilo no fim de `css/inicio-base.css`, classes `in-sinal-`). Até 3, um por tipo
  (`GC.sinaisDoInicio`): ícone, título, "em 6 h" / "amanhã", o porquê, o selo de confiança, até duas ações e o ⋯ com
  "Não ajudou" e "Não mostrar este tipo". "Ver os N" pergunta à Maia. Sem sinal, o bloco não aparece. No modo Lista, os
  sinais entram em "Hoje" (horizonte ≤ 24 h) ou "Esta semana" (≤ 7 dias) pelo `GC.itensDeHoje` (`ctx.sinais`).
- **Uma lista só:** `app.doca.sinais()` (`js/app/doca.js`) chama o motor com o recorte do perfil e as dispensas da pessoa,
  no máximo a cada 3 s; Resumo do dia, Início, lista "Hoje" e o aviso da simulação leem dela. A assessoria de comunicação
  (sem a Central) e o cidadão não recebem.
- **Resumo do dia:** destaque `sinal` com o primeiro da lista ("A Maia vê chegando: …"). O destaque `chuva` e a sugestão
  de gabinete preventivo continuam como estão; o sinal da área que o destaque da chuva já mostra fica de fora. Como
  `GC.destaquesDaRonda` lê os destaques, o sinal também aparece no "Também hoje" da abertura da Ronda (ícone em `js/ronda.js`).
- **Conversa:** tema `js/ia/tema-sinais.js` (ordem 15) para "o que dá para antecipar?", "o que vai dar problema?", "o que
  a Maia vê chegando?". Lista todos os sinais do recorte (sem limite nem dispensas), agrupados por horizonte (24 h, semana,
  mês), com uma ação por sinal. "Vem por aí" continua do calendário sazonal e "previsão" do tema de risco (o teste cobra).
  Ação pronta "O que dá para antecipar" no grupo Entender de `js/ia/acoes-prontas.js`.
- **Aviso na aba Atividade:** quando um sinal novo entra com horizonte ≤ 6 h e confiança alta, a Maia avisa uma vez
  (mesmo molde do `avisarEscaladas`, chave por `s.id`), só para quem vê a pasta.

### Dispensar e auditoria

- Preferência por pessoa em `gc.sinais.<cidade>.<usuário>` (`GC.criarDispensasSinais`: `{ dispensados: { id: ateMs },
  calados: { tipo: ateMs } }`; dispensar vale 24 h, calar um tipo vale 7 dias). Sem armazenamento, na memória. O
  "Desfazer" é o aviso de sempre (`GC.mostrarDesfazer`) com o retrato da preferência: a chave é por pessoa, por isso fica
  fora de `registros()` de `js/app/desfazer.js`.
- Auditoria grupo `maia`: `maia_sinal` ao passar demanda ou abrir o preventivo por um aviso, ao dispensar e ao calar o
  tipo; o detalhe leva só o gesto e o id do sinal. Mostrar não audita (é rotina).
- A linha de `GC.conformidadeMaia` ("N mostrados, N com ação, N dispensados") ficou para a fase 3, junto da calibragem:
  a conformidade lista só o que pede atenção.

### Arquivos da fase 1

| Arquivo | O quê |
|---|---|
| `js/ia/sinais.js` (novo) | motor, tipos, limites, geradores, dispensas |
| `js/ia/tema-sinais.js` (novo) | tema da conversa |
| `js/ia/acoes-prontas.js` | ação pronta "O que dá para antecipar" |
| `js/contrato.js` | ações `passarDemandaSinal` e `abrirPreventivoSinal` |
| `js/tela-inicio.js`, `css/inicio-base.css` | bloco do Início |
| `js/app/doca.js` | a lista única (`sinais`), dispensar e o destaque |
| `js/app/telas.js` | `GC.agirNoSinal`, a folha "Passar demanda" e o Início |
| `css/tarefas.css` | a folha acima do Início e da barra do celular |
| `js/resumo-dia.js`, `js/ronda.js` | destaque `sinal` e o ícone dele na Ronda |
| `js/modulos.js` | itens de "Hoje" no modo Lista |
| `js/tarefas.js` | contexto `sinal` |
| `js/app/simulacao.js` | aviso de sinal urgente |
| `js/auditoria.js` | `maia_sinal` |
| `index.html` | as duas `<script>` no bloco de `js/ia/` |

Arquivos compartilhados tocados: `index.html` (só as tags). Não toca `js/app.js`, `js/store.js` nem `js/ia-roteiro.js`.

### Testes (`tests/sinais.test.js`)

- Cada tipo gera o sinal no cenário de hoje (05/11/2026) e o número do `porque` é o da fonte.
- Some quando há ocorrência ou demanda aberta do mesmo alvo.
- Recorte do setor: só a pasta.
- Ordem: horizonte, depois impacto; o Início pega 3.
- Dispensar e calar respeitam o tempo (`carregar({ hoje })`).
- `GC.LIMITES_SINAL.bueiroMm` igual ao limiar da regra `bueiro`.
- Ids e ordens de `GC.TIPOS_SINAL` únicos; todo ícone existe.
- O tema responde aos pedidos e não rouba "vem aí" nem "previsão do tempo".

## Fase 2: prazo com equipe, ritmo e obras (feita)

- **`prazo_sem_equipe`** (frente 2): a pasta tem mais ocorrências sem equipe (encaminhadas, sem pausa, já fora do prazo
  de atendimento ou vencendo em até 4 h, `GC.LIMITES_SINAL.prazoJanelaMin`, pelo `GC.prazoDe`) do que equipes livres
  (`GC.situacaoEquipes`, a mesma de "Equipes agora"). Um sinal por pasta, confiança alta, com "Abrir a mais urgente"
  (`focarOcorrencia`: no detalhe estão despachar e pedir ajuda) e "Ver as equipes da pasta". O tempo médio da pasta
  ficou de fora: o `tempoMedioH` de `desempenho30d` é de resolver, não de chegar. Para o secretário (não o diretor de
  unidade): tipo `sinal_prazo` ("Faltam equipes") na caixa, depois de `vai_estourar` (`sinais` no `GC.caixaDeEntrada`,
  passado pela doca); o destaque do Resumo do dia da pasta não repete esse. O gabinete o vê no Início.
- **`compromisso_ritmo`** (frente 4): compromisso do plano ainda "em dia" que, no ritmo de agora, passa a "atenção" em
  até 90 dias. Mesmas contas de `GC.statusMetaGoverno` (início do mandato em `GC.INICIO_MANDATO_GOVERNO`, fim do mês do
  prazo): o esperado sobe 100% no mandato e o progresso sobe no ritmo de até hoje; "chega ao prazo com X%". Ações:
  "Abrir o compromisso" e "Pedir plano à <pasta>" (Passar demanda, prazo de até 7 dias). O indicador pactuado
  (`GC.ritmoIndicador`) ficou para a fase 3: ele já tem o ritmo na ficha.
- **`obra_data_real`** (frente 7): obra em andamento (não parada nem concluída, com 60 dias ou mais) cuja data provável,
  pela velocidade desde o `inicio`, passa mais de 30 dias da data da agenda (`GC.entregas`, que já tem a remarcação).
  Confiança média (baixa abaixo de 30% de avanço). Ação: "Abrir na agenda de entregas" (mês e pasta), onde a ficha tem
  "Remarcar". Publicação aprovada ou agendada com a pauta da entrega: o porquê avisa e "Ver a publicação" (sem travar).
- **Cena no telão** `js/telao/cena-sinais.js` (ordem 80): os de até 24 h e confiança alta (`GC.sinaisDoTelao`, no filtro
  de secretarias do mapa, sem as dispensas pessoais). A Ronda a põe logo depois das cenas de abertura quando há o que
  mostrar.
- Testes em `tests/sinais.test.js` (fase 2: equipes contra "Equipes agora", caixa do secretário e do diretor, a conta do
  ritmo, a obra contra a agenda, a publicação no porquê, o texto de "quando" e a cena).

## Fase 3: finanças, saúde, cidadão, pessoas e calibragem

- **Orçamento** (frente 5): programa que vai sobrar ou faltar pela projeção (`GC.orcamento.projecao`), com o
  remanejamento já montado em `registroOrcamento.efeito` para a pessoa revisar; piso de Educação ou Saúde com folga
  caindo; recurso perto do `risco_devolucao` (antes da regra de fábrica disparar).
- **Contratos** (frente 6): segundo mês fora do SLA pela tendência da série; licitação cuja fase (`GC.licitacoes.porFase`)
  não termina antes do vencimento.
- **Saúde** (frente 8): próximo bairro da dengue (vizinho de bairro em surto, com LIRAa em alerta e chuva prevista) e o
  `fatorIA` dos remédios calculado da temporada e do surto, não escrito à mão (o número muda em `data-medicamentos.js`,
  e todas as telas que leem o `resumo()` acompanham).
- **Sinal fraco do cidadão** (frente 9): pico de relatos (`GC.pedidos`), de ouvidoria ou de menções negativas
  (`GC.sentimentoMencao`) num tema e bairro, abaixo do limite da regra, contra a média de 30 dias.
- **Pessoas** (frente 10): férias e folgas aprovadas (`GC.ausenciasAprovadas`, `GC.escalaDoMes`) contra a temporada que
  pede a pasta ("2 de 3 equipes de férias na semana das chuvas").
- **Calibragem:** com os gestos de `maia_sinal`, o tipo muito dispensado cai um degrau de confiança e sai do Início
  (continua na conversa). A tela `#/governanca` mostra a taxa por tipo.

## Fora desta frente

- Modelo estatístico ou de aprendizado de verdade: o protótipo fica em regra + tendência + época, e diz isso.
- Agir sem a pessoa (passar demanda, comprar, remanejar sozinho).
- Sinal no Portal do Cidadão ou no site da Prefeitura: só o que já é público (risco de chuva) continua como está.
- Sinal sobre uma pessoa (servidor ou cidadão).

## Perguntas abertas

1. O bloco do Início entra para todos os perfis da cidade ou só para quem tem permissão de agir em algum sinal?
   (Proposta: todos veem; o botão segue a permissão.)
2. O aviso urgente na aba Atividade pode tocar o som de alerta novo, ou fica silencioso para não competir com o alerta?
   (Proposta: silencioso.)
3. O diretor de unidade (modo Lista, resumido) recebe sinais da pasta ou só os ligados às demandas dele?
