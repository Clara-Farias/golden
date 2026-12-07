# Contratos e orçamento no painel do gestor

Data: 18/11/2026 · Branch: `versao-davi` · Proposta (nada implementado)

## Problema

O pedido veio do CEO: "no painel do gestor, ter uma gestão de contratos e orçamentos". Hoje o painel mostra
dinheiro em quatro lugares, e só como vitrine:

- **Widgets** (`js/widgets-extra.js`): Execução orçamentária, Contratos e SLA, Arrecadação e Custo por serviço,
  todos lendo `GC.gestao` (`js/data-gestao.js`). Não há tela para abrir, não há ficha e não há o que decidir.
- **Duas fontes de orçamento que não batem.** `GC.gestao.orcamento()` diz que a Saúde tem R$ 310 mi previstos;
  `GC.data.secretarias.saude.orcamento` (`js/data-secretarias.js`, lido pela página da secretaria, pelos relatórios
  e pela prestação de contas da Maia) diz R$ 298,6 mi, executado 74%. A Educação tem 290 num lugar e 331,9 no outro.
  O widget ainda calcula o "esperado até agora" pelo `new Date()`, não pelo `GC.relogio`.
- **Contratos soltos.** Os seis contratos de serviço de `GC.gestao.contratos()` não têm número, início, aditivo nem
  fiscal; o vencimento é relativo ao `Date.now()`. Os contratos de obra vivem dentro de `js/data-obras.js`
  (`contratoMi`, `gastoMi`, `empresa`) sem se reconhecerem como contratos. A concessão de ônibus está em
  `js/data-frota.js` e o widget a costura à mão.
- **Orçamento por bairro** (`js/data-orcamento.js`, camada `js/mapa/camada-orcamento.js`) já lê o empenhado de
  `GC.gestao.orcamento()` e as obras de `GC.obras.resumo()`. Esse está certo e serve de molde.

O prefeito não consegue responder, no painel: "quais contratos vencem antes do fim do ano e o que vamos fazer com
cada um?", "a Educação vai fechar o ano nos 25%?", "quanto a Infraestrutura ainda tem para empenhar?". E a
secretaria não tem como pedir reforço de orçamento por dentro do sistema.

## Objetivo

1. Uma tela de **Contratos**: o que está vigente, o que vence em 60 e 90 dias, quem está fora do SLA, quanto já
   foi aditivado contra o limite legal, multas e glosas, e a decisão de cada vencimento (prorrogar ou licitar).
2. Uma tela de **Orçamento**: previsto, empenhado, liquidado e pago por secretaria e programa, a projeção até
   dezembro, os limites legais (Educação, Saúde, pessoal) e a arrecadação.
3. O **pedido de remanejamento**: a secretaria pede, o prefeito decide.
4. Uma fonte por número. Widgets, telas, camada do mapa, relatórios, Maia e regras de alerta leem o mesmo cálculo.

## Decisões

1. **Duas telas, um assunto.** `#/contratos` e `#/orcamento`, cada uma com o próprio item no menu lateral, no grupo
   de gestão. Uma tela "Finanças" com abas esconderia o que o prefeito mais procura (o contrato que vence) atrás de
   um clique. As duas se apontam: a ficha do contrato mostra o programa que o paga; o programa lista os contratos.
2. **Fonte única para o orçamento: a dotação das secretarias.** Os números que o painel já mostra em mais lugares
   (dotação e executado de `GC.data.secretarias`, já escalados por `js/cidade.js`) ficam. A tabela `ORC` de
   `js/data-gestao.js` sai; `GC.gestao.orcamento()` vira um adaptador que devolve o mesmo formato a partir do novo
   cálculo. Consequência aceita: o widget Execução orçamentária e a camada Orçamento por bairro mudam de número
   (Saúde passa de 310 para 298,6; Educação de 290 para 331,9). O `tests/orcamento.test.js` é revisto.
3. **"Executado" passa a querer dizer liquidado.** É o que a página da secretaria e os relatórios chamam de
   executado hoje. Empenhado e pago aparecem ao lado, com o nome técnico e uma linha de explicação.
4. **Contratos: um registro de contratos para todas as origens, sem cópia.**
   - Serviço e fornecimento: escritos em `js/data-contratos.js` (os seis de hoje, com os campos que faltam).
   - Obra: toda obra de `GC.data.obras` vira um contrato `obra:<id>`; valor, pago, empresa e prazo vêm do mesmo
     `GC.obras.resumo()`. Só número, vigência, aditivos e fiscal são escritos à parte, por id da obra.
   - Concessão de ônibus: o contrato `ct-onibus` lê operadora, disponibilidade, meta e multa de `GC.frota.resumo()`.
     O widget deixa de costurar a concessão à mão.
5. **Remanejamento no molde da prorrogação de prazo, com conferência**: o pedido fica `pendente` até um gestor da
   cidade (outra pessoa com acesso ao painel da Prefeitura e a permissão `orcamento.conferir`, nunca quem pediu)
   dar o parecer (`favoravel` ou `contrario`, com nota). Conferido, vai à decisão do prefeito, que aprova,
   aprova em parte ou nega com justificativa. Quem conferiu não decide o mesmo pedido (quatro olhos). Decidido com
   o usuário em 18/11: não há pasta de Fazenda; a conferência é desses gestores. Diferente da prorrogação, não há faixa "livre" na fase 2: alterar
   dotação é decreto do prefeito (ver "Dúvidas abertas"). Só a dotação disponível (não empenhada) pode sair.
6. **Vencimento pede encaminhamento.** Contrato a 90 dias ou menos do fim da vigência pede à secretaria uma de
   quatro saídas: prorrogar, nova licitação, contratação emergencial ou encerrar. Sem encaminhamento a 60 dias, o
   contrato entra em "precisa de decisão". O sistema não renova nada sozinho.
7. **Os limites legais são da cidade.** O piso da Educação (25% da receita de impostos e transferências, art. 212
   da Constituição), o da Saúde (15%, LC 141/2012) e a despesa com pessoal na LRF (54% da receita corrente líquida
   para o Executivo, com alerta em 48,6% e limite prudencial em 51,3%). O secretário da Educação vê o piso dele,
   o da Saúde vê o dele; a despesa com pessoal só a visão da cidade.
8. **Nada vai ao Portal do Cidadão nem ao site da Prefeitura nesta spec.** Transparência tem regra própria
   (dados abertos, LAI) e fica para outra frente.

## O que já existe e como cada peça muda

| Hoje | Depois |
|---|---|
| `GC.gestao.orcamento({ mesDoAno })`, tabela `ORC` | Adaptador sobre `GC.orcamento.execucao()`. Mesmo formato (`areas`, `previstoMi`, `empenhadoPct`, `pagoPct`, `esperadoPct`, `atrasadas`). O mês vem de `GC.relogio.mesCenario`. |
| `GC.data.secretarias[a].orcamento` (`dotacaoMi`, `executadoPct`) | Continua sendo lido por todo mundo. `GC.orcamento.alinhar()` reescreve no lugar `dotacaoMi` (dotação atual, com remanejamentos aprovados) e `executadoPct` (liquidado), no molde do `alinhar()` das metas de governo. |
| `GC.gestao.contratos(agora)`, tabela `CONTR` | Adaptador sobre `GC.contratos.lista()` (só serviço e concessão, como hoje no widget). Mesmo formato (`lista`, `foraSla`, `vencendo`, `multaMil`). |
| `GC.gestao.arrecadacao()` | Fica onde está. O orçamento lê dela as receitas próprias (IPTU, ISS, ITBI, taxas). |
| `GC.gestao.agenda()` | Lê os vencimentos por `GC.contratos.lista()` (sem mudar o formato do item `contrato`). |
| `GC.orcamento.resumo()` (por bairro) | Lê o empenhado de `GC.orcamento.execucao()` no lugar de `GC.gestao.orcamento()`. As faixas e a camada não mudam. |
| Obra com `gastoAFrente` | A ficha do contrato de obra mostra o mesmo aviso, com o mesmo número. |
| Widget Contratos e SLA | Sem o caso especial da concessão (ela já vem na lista). O teste fixa: os mesmos contratos fora do SLA e a mesma multa de antes. |

## Modelo de dados

### Contrato (`js/data-contratos.js`, `GC.data.contratos`, `GC.contratos`)

```js
{
  id: 'ct-luz' | 'obra:hm-uti' | 'ct-onibus',
  numero: '031/2022',
  objeto: 'Manutenção da iluminação pública',
  empresa: 'Luz da Cidade S.A.',
  tipo: 'servico' | 'fornecimento' | 'obra' | 'concessao',
  area: 'infraestrutura',        // pasta gestora; null = administração (ex.: ERP)
  programa: 'infra-iluminacao',  // programa do orçamento que paga (liga as duas telas)
  modalidade: 'pregao' | 'concorrencia' | 'dispensa' | 'inexigibilidade',
  inicio: 'aaaa-mm-dd',          // GC.relogio.data
  fimVigencia: 'aaaa-mm-dd',
  vigenciaMaxima: 'aaaa-mm-dd',  // até onde a lei deixa prorrogar (serviço contínuo: 10 anos)
  valorOriginalMi: 10.2,
  aditivos: [{ id, tipo: 'valor' | 'prazo' | 'qualitativo', valorMi, dias, em, motivo }],
  limiteAditivoPct: 25,          // 50 para reforma de edifício ou equipamento (Lei 14.133, art. 125)
  fiscalId: 'u-srv-infra-2',     // servidor da pasta (js/data-usuarios.js); gestorId = secretário da pasta
  sla: { metaPct: 90, meses: [{ mes: '2026-01', pct: 88 }, …] },   // 12 meses até o mês do cenário
  multas: [{ mes, valorMil, motivo, situacao: 'aplicada' | 'em_defesa' | 'paga' }],
  glosas: [{ mes, valorMil, motivo }],
  pagoMi: 7.9,
  ligacoes: { obra: 'hm-uti' | null, entrega: 'obra:hm-uti' | null },
}
```

Calculado por `GC.contratos.avaliar(c, hoje)`: `valorAtualMi`, `aditivoPct` (só acréscimos de valor sobre o
original), `folgaAditivoMi`, `diasParaVencer`, `situacao` (`vigente`, `vence_90`, `vence_60`, `vencido`,
`encerrado`), `foraSla` (último mês abaixo da meta), `mesesForaSla` (seguidos), `multasMil`, `glosasMil`,
`saldoMi` (valor atual menos pago), `podeProrrogar` (cabe na vigência máxima), `encaminhamento` (do registro) e,
no contrato de obra, `precisaAditivoPrazo` (a `previsaoAtual` da obra passou do `fimVigencia`).

`GC.contratos.lista({ area, tipo, situacao })` e `GC.contratos.resumo({ area })` →
`{ vigentes, valorMi, vence60, vence90, semEncaminhamento, foraSla, aditivoAlto, multasMil, glosasMil }`.

Os seis contratos de hoje mantêm id, empresa, área, SLA e multa. O vencimento deixa de ser relativo ao relógio do
navegador: vira data fixa por `GC.relogio.data`, nos mesmos dias de distância de 05/11/2026 (o ERP vence em 17/11,
a iluminação em 27/11, a vigilância em 23/12, a coleta em 18/01/2027, a poda em 15/03/2027 e a merenda em
14/05/2027). Proposta de aditivos para a demonstração ter os três casos: a iluminação com 22% de acréscimo (perto do
limite), a coleta com 12% e um aditivo de prazo, e a galeria da Rua XV com 24% e a obra além da vigência.

Os valores escalam com a população como o resto de `data-gestao.js` (`fator()`); o `tests/cidades.test.js` confere
as três cidades.

### Orçamento (`js/data-orcamento.js`, que já é o domínio "orçamento")

O arquivo ganha a parte de execução ao lado da parte por bairro. `GC.data.orcamento` recebe:

```js
programas: [
  { id: 'sau-atencao-basica', area: 'saude', nome: 'Atenção básica', partePct: 38, mde: false, asps: true,
    empenhadoPct: 82, liquidadoPct: 77, pagoPct: 70 },
  …
],
outrasUnidades: [   // o que não é pasta do painel, para os limites fecharem: Gabinete e Administração, Fazenda,
  { id: 'assistencia', nome: 'Assistência Social', dotacaoMi: 46, … },   // Assistência Social, encargos e reserva
  { id: 'reserva', nome: 'Reserva de contingência', dotacaoMi: 12, … },
],
receitas: { proprias: 'GC.gestao.arrecadacao', transferencias: [{ nome: 'FPM', anoMi, previstoAnoMi }, …],
            baseImpostosMi, rclMi12m },
pessoal: { despesa12mMi, meses: [...] },
curvaMensal: [ … 12 pesos … ],   // como o liquidado se distribui no ano (dezembro pesa mais: 13º e restos)
```

- A dotação de cada programa é `partePct` da dotação da secretaria em `GC.data.secretarias`. As partes de cada pasta
  somam 100 (o teste confere). Assim a escala por cidade continua vindo de um lugar só.
- Os percentuais das secretarias saem dos programas e batem com o que o painel mostra: o liquidado ponderado da
  Saúde dá os 74% de hoje. Onde a tabela `ORC` tinha empenhado abaixo do executado (Segurança, Mobilidade, Defesa
  Civil), o empenhado sobe para ficar acima do liquidado.
- `assistencia` continua com o mesmo id: a camada por bairro usa ele.

Calculado (`GC.orcamento`, tudo na hora da chamada, com o registro de remanejamentos aplicado):

- `execucao({ area })` → por secretaria e programa: `dotacaoInicialMi`, `dotacaoAtualMi`, `empenhadoMi`,
  `liquidadoMi`, `pagoMi`, `disponivelMi` (dotação atual menos empenhado), `esperadoPct` (pelo mês do cenário),
  `atrasada` (pago mais de 15 pontos abaixo do esperado, a regra de hoje), e o mesmo para a cidade.
- `projecao({ area })` → liquidado projetado até dezembro: o ritmo médio dos últimos três meses aplicado à
  `curvaMensal`. Devolve `fimDoAnoMi`, `fimDoAnoPct` e `sobraMi` (dotação que não vai ser usada no ritmo de hoje).
- `limites()` → `[{ id: 'educacao' | 'saude' | 'pessoal', nome, minimoPct | maximoPct, alertaPct, prudencialPct,
  aplicadoPct, projetadoPct, situacao: 'cumpre' | 'apertado' | 'nao_cumpre' | 'alerta' | 'prudencial' }]`.
  Educação e Saúde dividem a despesa dos programas marcados (`mde`, `asps`) pela base de impostos e transferências;
  pessoal divide a despesa de 12 meses pela RCL. "Apertado" = projeção a menos de 1 ponto do piso.
- `alinhar()` → reescreve `GC.data.secretarias[a].orcamento` (decisão 2). Chamado ao carregar e a cada mudança do
  registro.

Números propostos para a demonstração (conferir na implementação, sempre a partir da dotação das pastas): a
Educação com 23,8% aplicados até outubro e 25,4% projetados (cumpre, mas apertado); a Saúde com 22,1% (folgada); o
pessoal em 50,0% da RCL (acima do alerta, abaixo do prudencial).

### Registros (`localStorage`, mesmo molde das cobranças)

- `js/contratos-registro.js` (`GC.registroContratos`, `gc.contratos.<cidade>`): os encaminhamentos de vencimento
  (`{ contratoId, saida: 'prorrogar' | 'licitar' | 'emergencial' | 'encerrar', previsto: 'aaaa-mm-dd', obs, quem, em }`;
  o último vale, os anteriores ficam na linha do tempo).
- `js/orcamento-registro.js` (`GC.registroOrcamento`, `gc.orcamento.<cidade>`): os remanejamentos.

```js
{
  id: 'rm-3', area: 'infraestrutura',
  de: { programa: 'infra-vias' },             // ou { reserva: true }; outra pasta só quando o prefeito propõe
  para: { programa: 'infra-iluminacao' },
  valorMi: 1.2, motivo: 'Troca emergencial de luminárias queimadas no Centro', ligacao: { contrato: 'ct-luz' } | null,
  status: 'pendente' | 'conferido' | 'aprovado' | 'parcial' | 'negado' | 'cancelado',
  parecer: { quem, em, sentido: 'favoravel' | 'contrario', nota } | null,
  pedidoPor, pedidoEm, decididoPor, decididoEm, valorAprovadoMi, justificativa,
}
```

Regras de `GC.registroOrcamento.pedir`: valor positivo; origem com `disponivelMi` suficiente na hora do pedido e de
novo na hora da decisão (empenhado pode ter subido); não tira de programa `mde` ou `asps` se a projeção do limite
cair abaixo do piso (o pedido é recusado com o motivo, não só avisado); um pendente por par origem-destino.
`conferir(id, { sentido, nota })` só no `pendente`, por quem tem `orcamento.conferir` e não pediu; passa a
`conferido`. `decidir(id, { valorAprovadoMi, justificativa })` só no `conferido`, por quem não conferiu; muda a dotação atual dos dois programas e chama `alinhar()`.
`cancelar` só o pendente, só quem pediu. As abas se falam pelo evento `storage`.

## Telas

### `#/contratos[/<id>][/ver:vencendo|fora_sla|aditivo|obras|todos][/sec:<área>]`

`js/tela-contratos.js` + `css/contratos.css` (classes `ct-`).

- **Números do recorte, que filtram:** vigentes (e o valor), vencem em 90 dias, sem encaminhamento, fora do SLA,
  aditivo acima de 20%, multas e glosas no ano.
- **Lista:** um cartão por contrato, do mais urgente para o menos (sem encaminhamento a 60 dias, fora do SLA há
  dois meses ou mais, aditivo perto do limite, o resto por vencimento). Cada linha diz o porquê em uma frase:
  "Vence em 22 dias, sem decisão. SLA 81% em outubro (meta 90%)."
- **Ficha** (ao lado; no celular, folha): situação, número, objeto, empresa, modalidade, pasta, fiscal e gestor;
  valor original, aditivos e a barra do limite legal ("22% de 25%: cabe mais R$ 0,3 mi"); pago e saldo; o SLA dos
  12 meses em barras com a meta; multas e glosas; a obra e a entrega ligadas (com "Ver no mapa" pelo
  `data-camada="obras" data-id=…`); o programa que paga (link para `#/orcamento/<área>/programa:<id>`).
- **Linha do tempo:** assinatura, aditivos, multas, meses fora do SLA, encaminhamentos, remarcações da obra e o
  vencimento à frente.
- **Encaminhar o vencimento** (fase 2): a partir de 90 dias, quatro botões com uma linha de efeito cada.
  "Prorrogar" só aparece com `podeProrrogar` e avisa se o SLA está abaixo da meta.
- **Perguntar à Maia** sobre o contrato.

### `#/orcamento[/<área>][/programa:<id>][/remanejamentos]`

`js/tela-orcamento.js` + `css/orcamento.css` (classes `orc-`; não confundir com `css/dominios/orcamento.css`, que é
o pino da camada).

- **Topo:** o ano em quatro números (previsto, empenhado, liquidado, pago), com o esperado até o mês do cenário e a
  projeção até dezembro.
- **Limites legais** (só visão da cidade, com o piso da pasta para Saúde e Educação): três cartões com aplicado,
  projetado e a linha do mínimo ou do máximo. Linguagem direta: "Projeção de 25,4%, 0,4 ponto acima do mínimo".
- **Por secretaria:** uma linha por pasta (e "Outras unidades" na visão da cidade) com as quatro barras e a
  projeção; clicar abre a pasta.
- **Pasta aberta:** os programas, com dotação inicial e atual, disponível, os contratos que pagam e os
  remanejamentos do ano.
- **Arrecadação:** receitas próprias (de `GC.gestao.arrecadacao()`) e transferências, mês e ano contra a meta.
- **Remanejamentos** (fase 2): pendentes de conferência no topo (para os gestores da cidade, com "Dar parecer"), os
  conferidos em seguida (para o prefeito, com o parecer à vista e "Aprovar", "Aprovar em parte" e "Negar"),
  depois os decididos. O formulário da secretaria escolhe origem, destino, valor e motivo e mostra o efeito antes de
  enviar ("A Atenção básica fica com R$ 2,1 mi disponíveis").

### O que cada perfil vê (por `GC.visaoDe` e `GC.areasDoPerfil`)

| | Contratos | Orçamento | Gestos |
|---|---|---|---|
| Gestor geral (`cidade`) | Todos, inclusive administração | Cidade, pastas, outras unidades, os três limites | Decide remanejamento; propõe remanejamento entre pastas ou da reserva; encaminha qualquer vencimento |
| Secretário (`pasta`) | Os da pasta | A pasta, com o piso dela quando for Saúde ou Educação | Pede remanejamento dentro da pasta ou da reserva; encaminha vencimento da pasta; cancela o próprio pedido |
| Diretor de unidade (`pasta`, nível `unidade`) | Os da pasta | A pasta | Só leitura |
| Servidor (`pessoal`) e cidadão (`portal`) | Não abre | Não abre | Nenhum |

## Integrações

- **Widgets:** Execução orçamentária, Contratos e SLA e Arrecadação continuam com o mesmo id e a mesma ordem, lendo
  a fonte nova pelos adaptadores. Ganham o link "Abrir os contratos" / "Abrir o orçamento". Nenhum widget novo na
  fase 1; na fase 3, "Limites legais" (ordem 365, categoria `financas`, só visão da cidade).
- **Mapa:** sem camada nova. A camada Orçamento por bairro passa a ler `GC.orcamento.execucao()`; o pino da obra
  paga à frente ganha "Ver o contrato".
- **Agenda de entregas:** a ficha de uma obra mostra número e vigência do contrato. Remarcar a entrega para depois
  do `fimVigencia` avisa "precisa de aditivo de prazo" (sem bloquear; a remarcação é da secretaria).
- **Agenda do gabinete:** os vencimentos vêm de `GC.contratos.lista()`.
- **Maia:**
  - `js/ia/tema-contratos.js`, ordem 42 (logo depois de obras, 40, que fica com "obra" e "empreit"). Chaves:
    `contrato` (peso 3), `aditivo`, `vencimento`, `licita`, `sla`, `glosa`, `multa`. Responde com os números do
    recorte e o contrato mais urgente, sempre lendo `GC.contratos`.
  - `js/ia/tema-orcamento.js`, ordem 157 (entre economia, 155, e desempenho, 160). Chaves: `orçament`, `empenh`,
    `liquid`, `remanej`, `piso`, `25%`, `15%`, `LRF`, `pessoal`, `arrecada`. Nunca tira o setor da pasta.
  - `alerta:` nos dois temas, com modelo em `GC.MODELOS_ALERTA_MAIA` quando medível (fase 3).
  - Ações prontas (`js/ia/acoes-prontas.js`), cada uma com teste em `tests/maia-acoes.test.js`: "Contratos que
    vencem em 90 dias", "Contratos fora do SLA", "Como está a execução do orçamento", "Vamos cumprir os pisos da
    Saúde e da Educação?".
  - A prestação de contas (`js/ia/arquivos.js`) continua lendo `GC.data.secretarias[a].orcamento`, que passa a ser
    o alinhado: sem mudança de código.
- **Relatórios** (`js/relatorios.js`): seções novas com `id` fixo, seguindo os filtros do `montarRelatorio`:
  `contratos` (executivo e secretaria: vencendo, fora do SLA, aditivo alto), `programas` (secretaria: execução por
  programa) e `limites` (executivo). As seções e indicadores de hoje (`orcamento`, `executado`, `execucao`) mantêm
  o id e passam a ler o alinhado. O `tests/relatorios-personalizar.test.js` ganha os ids.
- **Regras de alerta medidas** (`js/regras-alerta.js`):
  - Fonte `contrato` (`nome: 'contratos vigentes'`), alvos de `GC.contratos.lista()`. Métricas:
    `contrato_vence_dias` (dias, só sem encaminhamento), `contrato_sla_pp` (pontos abaixo da meta no último mês),
    `contrato_meses_fora_sla`, `aditivo_pct`. Ponto do alvo: o da obra, se for de obra; senão o Paço Municipal
    (`GC.data.predios`, no Centro). `area` do alvo = pasta do contrato.
  - Fonte `orcamento_programa`, alvos de `GC.orcamento.execucao()`. Métricas: `execucao_atraso_pp` (esperado
    menos pago) e `limite_folga_pp` (projeção menos o piso; só nos programas de piso). Ponto: o Paço.
  - **Mudança pequena na store** (`js/store.js`): hoje `avaliarRegras` não abre outro alerta do mesmo tipo no mesmo
    bairro. Como todo alvo sem lugar cai no Paço, a fonte ganha `porAlvo: true`, e para ela só vale a regra "um aberto
    por alvo". Commit separado.
  - Regras de fábrica novas, todas com `medir: false` e zero disparos no histórico (o painel não muda): "contrato
    vencendo sem decisão" (≤ 60 dias), "contrato fora do SLA" (2 meses seguidos), "aditivo perto do limite"
    (≥ 22%), "execução abaixo do esperado" (≥ 15 p.p.). Os tipos de alerta `contrato` e `orcamento` entram em
    `js/data-alertas.js`, com ícone em `js/icones.js`. O teste que conta as regras de fábrica é atualizado, e o
    CLAUDE.md também ("As 22 regras").
- **Caixa "Para fazer hoje"** (`js/caixa-entrada.js`, fase 2): `contrato_decidir` (vencimento a 60 dias sem
  encaminhamento, na pasta) e `remanejamento_decidido` (até a secretaria abrir). Para o prefeito, o Resumo do dia
  ganha "Remanejamentos esperando sua decisão" no bloco das decisões.
- **Busca e menu:** "Contratos" e "Orçamento" no menu lateral (gestor e setor), na busca (`js/busca.js`) e na matriz
  de `js/perfil.js`.

## Permissões, auditoria e desfazer

Chaves novas em `GC.PERMISSOES` (`js/permissoes.js`), grupo "Contratos e orçamento":

| Chave | Gestor geral | Secretário | Diretor | Servidor |
|---|---|---|---|---|
| `contrato.encaminhar` (registrar a saída do vencimento) | `cidade` | `pasta` | — | — |
| `orcamento.pedir` (pedir remanejamento; cancelar o próprio) | — | `pasta` | — | — |
| `orcamento.propor` (remanejar entre pastas ou da reserva) | `cidade` | — | — | — |
| `orcamento.conferir` (dar parecer antes da decisão) | `cidade` | — | — | — |
| `orcamento.decidir` (aprovar, aprovar em parte, negar) | `cidade` | — | — | — |
| `contrato.fiscalizar` (fase 3: lançar SLA, glosa e ocorrência) | — | `pasta` | `pasta` | `delegadas` (o fiscal) |

Atalho `GC.podeNoContrato(acao, c)` e `GC.podeNoOrcamento(acao, r)` em `js/perfil.js`, que só guardam as regras do
objeto (só o pendente se confere e só o conferido se decide; quem pediu não confere; quem conferiu não decide; só
quem pediu cancela). `orcamento.conferir` também cabe em perfil criado de visão `cidade` (`GC.alcancesPermitidos`):
é assim que outros gestores do painel conferem sem ser gestor geral. Ver as telas não tem chave: decide a visão, como na agenda
de entregas. O `tests/permissoes.test.js` não muda nos atalhos antigos; as chaves novas têm testes próprios.

Auditoria (`GC.ACOES_AUDITORIA`): `contrato_encaminhar`, `orcamento_pedir`, `orcamento_cancelar`,
`orcamento_conferir`, `orcamento_decidir`, `orcamento_propor` e, na fase 3, `contrato_sla`, `contrato_glosa`. Com `ref: { tipo: 'contrato'
| 'remanejamento', id }`; `abrivelNaAuditoria`/`aoAbrir` em `js/app/telas.js` abrem a ficha.

Desfazer: todo gesto passa por `desfazerApp.com` (por `app.comDesfazer`, das telas), e as chaves
`gc.contratos.<cidade>` e `gc.orcamento.<cidade>` entram em `registros()` de `js/app/desfazer.js`. Ações críticas
em `GC.ACOES_CRITICAS`: `orcamento.decidir` (aprovar ou negar) e `contrato.encaminhar` com saída `encerrar`. O mapa
de erros dos formulários ganha a entrada `confirmar`. As ações passam por `agirNoContrato` e `agirNoOrcamento` em
`js/app/telas.js`, que conferem a permissão e auditam.

## Testes

- `tests/contratos.test.js` (novo; não confundir com `tests/contrato.test.js`, que é o contrato das respostas da
  Maia em `js/contrato.js`):
  - Toda obra vira exatamente um contrato `obra:<id>`, com valor, pago e empresa iguais aos do `GC.obras.resumo()`.
  - O `ct-onibus` lê a frota: mesma disponibilidade, meta e multa do widget de hoje.
  - `GC.gestao.contratos()` devolve os mesmos contratos fora do SLA e a mesma multa total de antes.
  - `aditivoPct`, `folgaAditivoMi`, `podeProrrogar` e `precisaAditivoPrazo` nos casos escritos.
  - `carregar({ hoje: '…' })` move contratos entre `vigente`, `vence_90`, `vence_60` e `vencido`.
  - Encaminhamento: só com `contrato.encaminhar` no alcance certo; o último vale.
- `tests/orcamento-execucao.test.js` (novo):
  - As `partePct` de cada pasta somam 100; a dotação de cada pasta é a de `GC.data.secretarias` (nas três cidades).
  - O `executadoPct` alinhado é o liquidado e bate com o valor de hoje das sete pastas.
  - Empenhado ≥ liquidado ≥ pago em todo programa.
  - `GC.gestao.orcamento()` e `GC.orcamento.resumo()` (por bairro) somam o mesmo empenhado de `execucao()`.
  - `limites()`: a situação muda de `cumpre` para `apertado` e `nao_cumpre` quando os números mudam.
  - Remanejamento: pedir sem disponível é recusado; tirar de programa de piso abaixo do mínimo é recusado; aprovar
    muda as duas dotações e o `alinhar()`; aprovar em parte; negar não mexe em nada; cancelar só o pendente.
- `tests/orcamento.test.js`: números da camada por bairro revistos (decisão 2).
- `tests/regras-alerta.test.js`: as fontes novas, o `porAlvo` e as regras de fábrica com `medir: false`.
- `tests/relatorios-personalizar.test.js`, `tests/maia-acoes.test.js`, `tests/ia-temas.test.js` (ordens 42 e 157
  únicas), `tests/icones.test.js`, `tests/rotas.test.js` (as duas rotas e os pedaços `ver:`, `sec:`, `programa:`).

## Fases

**Fase 1: as duas telas, só leitura, com a fonte única** (o que dá para mostrar ao CEO)
- `js/data-contratos.js` com os seis contratos completos, os de obra e a concessão; adaptador em `GC.gestao.contratos`.
- Execução por programa em `js/data-orcamento.js`, `alinhar()`, projeção e limites; adaptador em `GC.gestao.orcamento`.
- Telas `#/contratos` e `#/orcamento`, com ficha, linha do tempo, limites legais e arrecadação. Menu, busca, rotas.
- Widgets lendo a fonte nova (com o `GC.relogio` no lugar do `new Date()`) e o link para as telas.
- Maia: os dois temas e as quatro ações prontas.
- Momento da demonstração: a iluminação pública vence em 22 dias, sem decisão, com SLA de 81% e aditivo de 22%; a
  Educação fecha o ano a 0,4 ponto do piso; o pessoal está acima do limite de alerta da LRF.

**Fase 2: os fluxos**
- Registros de contratos e de remanejamentos, encaminhar vencimento, pedir, propor e decidir remanejamento.
- Permissões, auditoria, desfazer e confirmação.
- Caixa da secretaria e Resumo do dia do prefeito.
- Aviso de aditivo de prazo na remarcação da entrega.

**Fase 3: alertas, relatórios e o fiscal**
- Fontes medidas, `porAlvo` na store, regras de fábrica e modelos da Maia.
- Seções `contratos`, `programas` e `limites` nos relatórios; widget "Limites legais".
- O fiscal no portal do servidor: lançar o SLA do mês, propor glosa e registrar ocorrência do contrato
  (`contrato.fiscalizar` com alcance `delegadas`), no molde das demandas.

## Fora desta spec

- Portal da transparência, dados abertos e widget público de contratos ou orçamento.
- Licitação (edital, propostas, julgamento): o sistema registra só a decisão de licitar e a data prevista.
- Empenho, liquidação e pagamento um a um (nota de empenho, ordem de pagamento). O painel mostra o agregado.
- Elaboração da LOA, da LDO e do PPA; restos a pagar; FUNDEB (os 70% para profissionais).
- Medição de obra pelo fiscal (já é o `avancoPct` da obra) e a assinatura de aditivo pelo sistema.
- Integração com sistema contábil real (o ERP da cidade).

## Arquivos compartilhados que esta frente toca

Outras três frentes vão andar em paralelo. Cada item abaixo é uma mudança pequena, em commit separado e avisada no
resumo da entrega:

- `index.html`: as tags `<script>` de `data-contratos.js`, `contratos-registro.js`, `orcamento-registro.js`,
  `tela-contratos.js`, `tela-orcamento.js`, `ia/tema-contratos.js`, `ia/tema-orcamento.js` e os `<link>` de
  `css/contratos.css` e `css/orcamento.css`, cada uma no bloco do tipo.
- `js/permissoes.js`: as cinco chaves e os alcances nos perfis do sistema (uma linha por perfil).
- `js/auditoria.js`: as entradas de `GC.ACOES_AUDITORIA`.
- `js/desfazer.js` (`GC.ACOES_CRITICAS`) e `js/app/desfazer.js` (as duas chaves em `registros()`).
- `js/store.js`: o `porAlvo` em `avaliarRegras` (fase 3; duas linhas).
- `js/regras-alerta.js` e `js/data-alertas.js`: fontes, métricas, tipos e regras de fábrica (fase 3).
- `js/relatorios.js`: as três seções (fase 3).
- `js/rotas.js`, `js/perfil.js` (menu, matriz e atalhos), `js/busca.js`, `js/app/telas.js` (montar as telas,
  `agirNoContrato`, `agirNoOrcamento`, auditoria abrível).
- `js/caixa-entrada.js` e `js/resumo-dia.js` (fase 2).
- `js/ia/acoes-prontas.js`, `js/icones.js`.
- Do domínio, mas lidos por outros: `js/data-gestao.js` (os adaptadores), `js/widgets-extra.js` (o widget de
  contratos sem o caso especial), `js/data-orcamento.js`.
- `tests/helpers/carregar.js`, se a ordem de carga mudar; `CLAUDE.md` (uma seção "Contratos e orçamento" e a
  contagem das regras de fábrica).

Não toca: `js/app.js`, `js/map.js`, `js/widgets.js`, `js/ia-roteiro.js`, `js/visualizacoes.js`,
`identidade-visual/tokens.css`, `css/styles.css` e `css/v3.css`.

## Dúvidas abertas

1. **Faixa livre no remanejamento.** Na fase 2 todo remanejamento vai ao prefeito. Vale ter uma faixa que a
   secretaria remaneja sozinha entre programas da própria pasta (por exemplo, até 5% da dotação do programa), como
   a prorrogação livre de prazo? Na lei, alterar dotação é decreto do Executivo; muitas prefeituras delegam isso à
   Fazenda.
2. ~~Quem confere o pedido antes do prefeito?~~ **Decidido (18/11):** outros gestores com acesso ao painel da
   Prefeitura (`orcamento.conferir`); ver a decisão 5.
3. ~~Mudança de números.~~ **Decidido (18/11):** aceito. O widget e a camada por bairro passam a bater com a página
   da secretaria (decisão 2).
4. **Diretor de unidade** vê os contratos da pasta inteira ou só os das unidades dele?
5. **Assistência Social** aparece como "outra unidade" (sem pasta no painel). Ela deveria virar pasta?
