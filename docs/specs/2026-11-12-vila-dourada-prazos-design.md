# Prazos: atendimento e solução, uma fonte só

Data: 2026-11-12 · Branch: `versao-davi` · Fase 1 de 3 do upgrade de prazos (depois: pausa e prorrogação;
cumprimento por pasta, relatório e previsão no portal).

## Contexto

- A ocorrência tem um prazo só (`prazoMin`), contado em tempo corrido desde a abertura. O painel o trata como prazo
  **para pôr equipe em campo** ("Equipe deve chegar em até", `GC.estourada` só vale para `encaminhada`), mas o
  `noPrazo` gravado na resolução usa o mesmo número. Uma ocorrência com equipe no local há 3 dias some de "prazo
  estourado" e conta como fora do prazo no "% no prazo".
- A conta `prazoMin - idade` está repetida em `js/caixa-entrada.js`, `js/decisao.js`, `js/gaveta.js`, `js/app.js`,
  `js/tela-alertas.js` e outros.
- Priorizar reescreve `prazoMin` sem guardar o anterior.
- Os prazos de resposta (cobrança, explicação, pedido de ajuda) e a janela de "vai estourar" são constantes soltas em
  `js/cobrancas.js`, `js/ajudas.js` e `js/caixa-entrada.js`.

## Decisões

1. **Dois prazos por ocorrência.**
   - **Atendimento** (`o.prazoMin`, nome mantido): pôr equipe em campo. Continua sendo o de `GC.estourada`,
     `GC.prazoRestanteMin`, "Precisam de você", "vai estourar", pinos que pulsam, cobrança e caixa de entrada. Nada
     disso muda de comportamento.
   - **Solução** (`o.prazoSolucaoMin`, novo): resolver. Padrão por gravidade em `GC.data.prazoSolucaoMin`
     (`js/data-alertas.js`): crítica 24 h, alta 3 dias, média 7 dias. Nunca menor que o de atendimento (se for,
     vale o de atendimento).
2. **"% no prazo" mede a solução.** `o.noPrazo` (gravado ao resolver) passa a comparar com o prazo de solução. A meta
   (85%), o desempenho das pastas, os relatórios, o telão e a Maia continuam lendo `noPrazoPct`/`noPrazo`: só a régua
   muda. Os números de base (`desempenho30d.noPrazoPct`) passam a ser lidos como solução.
   Ao chegar ao local, a ocorrência grava `o.chegouEm` e `o.atendidoNoPrazo` (base para o indicador de atendimento
   da fase 3; nenhuma tela o soma ainda).
3. **Fonte única: `js/prazos.js`** (carregado logo depois de `js/relogio.js` em toda página que tem ocorrência; nos
   testes, o `carregar()` o traz sempre). Expõe:
   - `GC.prazoDe(o, agora?)` → `{ atendimento, solucao }`, cada um
     `{ totalMin, limiteEm, restanteMin, usadoPct, estourado, cumpridoEm }`. `cumpridoEm` é a chegada (atendimento)
     ou a resolução (solução); depois dele o relógio da fase para.
   - `GC.idadeMin`, `GC.prazoRestanteMin`, `GC.estourada` (saem de `js/store.js`, mesmo comportamento).
   - `GC.solucaoAtrasada(o)`: aberta e passou do prazo de solução (resolvida: `o.noPrazo === false`).
   - `GC.prazosPadrao()` → `{ atendimento: { critica, alta, media }, solucao: {…} }`.
   - Catálogo dos prazos de resposta, com os nomes de antes: `GC.PRAZO_RESPOSTA_MIN` (cobrança e explicação),
     `GC.PRAZO_RESPOSTA_AJUDA_MIN`, `GC.PREVISAO_DETERMINADA_MIN`, `GC.JANELA_ANTECIPA_MIN`. Os arquivos que os definiam passam a só ler.
   Quem precisa de limite ou tempo restante lê `GC.prazoDe`; ninguém mais calcula `criadaEm + prazoMin`.
4. **Histórico do prazo.** `o.historicoPrazo = [{ em, motivo, atendimentoMin, solucaoMin, texto }]`, começando por
   `abertura` (de onde veio: regra própria ou gravidade). Priorizar corta pela metade o tempo que falta **nos dois**
   prazos e soma um item `priorizado`. O detalhe mostra o histórico quando há mais de um item.
5. **Gravidade que sobe não mexe no prazo** (decisão). Pedido do cidadão que passa do limite de relatos sobe para alta
   e mantém os prazos da abertura.
6. **Regras de alerta.** Campo novo `prazoSolucaoMin` (null = o da gravidade), de 1 hora a 90 dias, e não menor que o
   `prazoMin` da regra quando os dois são próprios (motivo `prazo_solucao`). Entra em `EDITAVEIS`, no `aplicar`, no
   disparo (`store.adicionar`, `doPedido`, regra medida), em `GC.mudancasRegra` e no editor (passo 5 vira "Prazos",
   com atendimento e solução). Regras padrão começam com `prazoSolucaoMin: null`.
7. **Onde a solução atrasada aparece (decisão): só no detalhe e na Central.**
   - Detalhe (`js/gaveta.js`): com equipe em campo, a barra passa a ser a da solução ("Resolver em até…" /
     "Solução atrasada há…"); resolvida diz "no prazo de solução" ou "fora do prazo de solução".
   - Central (`js/tela-alertas.js`): etiqueta "solução atrasada" nas abertas em campo e recorte `solucao_atrasada`.
   - "Precisam de você", pinos que pulsam, caixa do secretário, `kpis().estouradas` e telão não mudam.
8. **Exportação.** A planilha de ocorrências (`js/dados.js`) ganha a coluna do prazo de solução.

## Fora desta fase

- Pausa do relógio, prorrogação pedida pela pasta, devolução que reinicia o atendimento, horário útil (fase 2).
- Indicador "% atendido no prazo", meta por pasta, seção de prazos no relatório, previsão no portal, prazos de
  resposta editáveis na tela de regras (fase 3).

## Testes

- `tests/prazos.test.js`: `prazoDe` (limites, restante, uso, parada na chegada e na resolução), solução nunca menor
  que atendimento, padrões, `solucaoAtrasada`, histórico na abertura e ao priorizar.
- `tests/store.test.js`: `noPrazo` pela solução; `chegouEm`/`atendidoNoPrazo`; priorizar corta os dois.
- `tests/regras-alerta.test.js`: validação e disparo com `prazoSolucaoMin`.
- O resto da suíte passa sem mudar (o painel do prefeito não muda).
