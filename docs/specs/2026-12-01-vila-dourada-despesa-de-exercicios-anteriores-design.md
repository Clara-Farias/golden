# Despesa de exercícios anteriores (DEA) no painel do gestor

Data: 01/12/2026 · Branch: `versao-davi` · Proposta (nada implementado)

## Problema

DEA é a despesa de um ano já encerrado que a Prefeitura paga com o orçamento do ano atual, depois de reconhecer a
dívida (Lei 4.320/64, art. 37; elemento de despesa 92). Ela aparece quando o serviço foi feito e ninguém empenhou a
tempo: contrato vencido com o serviço rodando, fatura de dezembro que chega em janeiro, diferença salarial
retroativa, multa ou glosa que a empresa reverte. O Tribunal de Contas olha a DEA recorrente como sinal de despesa
sem empenho prévio (art. 60 da mesma lei).

Hoje o painel não tem nada disso. A spec de contratos e orçamento
(`docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md`) deixou "restos a pagar" de fora, e com eles a
DEA. Mas as peças em volta já existem: execução por programa (`GC.orcamento.execucao`), contratos com vigência,
encaminhamento e fiscal (`GC.contratos`, `GC.registroContratos`), remanejamento com quatro olhos
(`GC.registroOrcamento`), os sinais da Maia (`GC.sinaisMaia`) e as regras medidas.

Os dados de demonstração já mostram onde a DEA nasce (cidade média, "hoje" = 05/11/2026, 56 dias para o fim do ano):

- `obra:galeria-xv` está 5 dias além da vigência, com R$ 5,9 mi pagos de R$ 8,4 mi. Medição sem aditivo vira
  indenização, e no ano seguinte, DEA.
- `ct-ti` vence em 12 dias e `ct-luz` em 22, os dois sem encaminhamento. Se o serviço seguir sem contrato, a conta de
  dezembro vira reconhecimento de dívida em 2027.
- Multas "em defesa" (`ct-luz`, `ct-onibus`): se a empresa ganhar, o valor retido é devido a um ano já fechado.

E há uma origem que não passa por contrato nenhum: **a ordem do gabinete sem orçamento por trás.** O prefeito manda
consertar (prioriza uma ocorrência, passa uma demanda, determina a ajuda de outra pasta, convoca o gabinete de crise),
a secretaria executa, e ninguém olhou se o programa tinha dotação para isso. O serviço é feito, a conta chega, e se não
houver empenho até 31/12, vira DEA. Hoje nenhum desses gestos (`store.priorizar`, `GC.tarefas.passar`,
`GC.ajudas.determinar`, as demandas da sala em `js/crise.js`) carrega custo nem programa: o painel não tem como ver
essa dívida nascendo.

O prefeito não consegue responder, no painel: "quanto do orçamento deste ano foi para pagar o ano passado?", "qual
pasta mais deixa conta para trás?", "o que vai virar dívida se ninguém agir até 31/12?". E a secretaria não tem como
abrir o processo de reconhecimento por dentro do sistema.

## Objetivo

1. **Prevenir:** mostrar, antes de 31/12, o que vira DEA se ninguém agir, com o valor e a origem (o contrato ou a
   ordem do gabinete).
2. **Dar orçamento à ordem:** quando o gabinete manda fazer algo que custa, dizer na hora se o programa tem
   disponível, sem impedir a ordem.
3. **Reconhecer:** o processo de DEA por dentro do painel, da secretaria que abre ao ordenador que reconhece, com
   conferência do controle e o atesto de quem viu o serviço.
4. **Contar:** a DEA empenhada sai do disponível do programa que paga, e todo número de orçamento a segue.
5. Uma fonte por número: tela, widget, relatórios, Maia, sinais e regras leem o mesmo cálculo.

## Decisões

1. **A DEA mora no orçamento, não numa tela nova.** Bloco "Exercícios anteriores" em `#/orcamento` e a rota
   `#/orcamento/dea[/<id>]`, no molde de `/remanejamentos`. Nada entra no trilho (a regra dos seis destinos vale) nem
   no lançador como item próprio; a busca acha "DEA", "exercícios anteriores" e "reconhecimento de dívida".
2. **Fluxo no molde do remanejamento, com quatro olhos.** A secretaria abre (`pendente`), o controle confere
   (`conferido`), o ordenador reconhece (`reconhecido`) e o empenho fecha (`empenhado`). Quem abriu não confere; quem
   conferiu não reconhece. Também `devolvido` (falta documento, volta à secretaria), `negado` (com justificativa) e
   `cancelado` (só o pendente, só quem abriu).
3. **O controle não é do prefeito.** Ele é, muitas vezes, a origem da despesa (a ordem do gabinete), então não pode
   ser quem confere nem quem reconhece a dívida que a própria ordem criou.
   - **Quem reconhece é o ordenador da pasta que paga:** o secretário (`dea.reconhecer`, alcance `pasta`). O gestor
     geral também tem a chave (`cidade`), para a pasta sem secretário ou acima do teto (dúvida 1).
   - **Quem confere é o controle interno:** `dea.conferir`, com alcance `cidade`, num papel de sistema novo,
     **Controle interno** (visão `cidade`, só leitura de finanças mais `dea.conferir` e `orcamento.conferir`). O
     gestor geral não recebe `dea.conferir` de fábrica.
   - **Regra do objeto: quem deu a ordem não confere nem reconhece.** Processo com `origem.ordemDe` (o usuário que
     priorizou, passou ou determinou) recusa `conferir` e `reconhecer` desse usuário (`propria_ordem`), seja quem for.
4. **Atesta quem viu o serviço.** Processo ligado a contrato pede o atesto do fiscal (`c.fiscalId`, permissão
   `contrato.fiscalizar` que já existe), pelo portal do servidor. Processo ligado a uma ordem pede o atesto de quem
   concluiu a demanda (a evidência de `GC.tarefas.concluir` já serve de prova) ou, na falta dele, do secretário.
   Sem contrato nem ordem (pessoal, fatura avulsa), do secretário da pasta.
5. **Nada trava, mas tudo fica marcado.** Os motivos "serviço sem contrato vigente" e "ordem sem dotação" ganham a
   marca **pede apuração** (é o que o Tribunal de Contas cobra); o processo segue. A única recusa dura é a
   prescrição: competência com mais de 5 anos (Decreto 20.910/32).
6. **Só sai do disponível.** Reconhecer confere que o programa que paga tem disponível (não empenhado) para o valor,
   como o `conferirValor` do remanejamento. Sem disponível, o reconhecimento é recusado com a sugestão de pedir
   remanejamento (o formulário já vem preenchido com o programa e o valor).
7. **Pisos e limite de pessoal não mudam de conta nesta spec.** A DEA aparece ao lado, com o ano de competência,
   até a contabilidade do cliente dizer como ela entra (dúvida 3). `GC.orcamento.limites()` ganha só o campo
   informativo `deaMi` em cada limite.
8. **Prevenção primeiro.** A fase 1 entrega o sinal "vira DEA" e o bloco com os exemplos; o fluxo vem na fase 2. É a
   parte que mais mostra valor perto do fim do ano.
9. **A ordem que custa diz quanto e de onde sai, sem ser barrada.** Os gestos do gabinete que mandam executar
   ganham um campo opcional "Gera gasto?": valor estimado e programa que paga (sugerido pela pasta). O formulário
   mostra o disponível do programa na hora. Sem disponível, ou sem programa escolhido, a ordem sai do mesmo jeito,
   com a marca **sem orçamento** e o aviso "pode virar dívida no ano que vem; peça remanejamento ou empenhe antes de
   31/12". Emergência (gabinete de crise) não pede o campo antes: a sala informa o custo depois, na demanda.

## Modelo de dados

### Exemplos de fábrica (`js/data-dea.js`, `GC.data.dea`)

Processos de exemplo do ano (datas por `GC.relogio.data`, valores em R$ mi da cidade média, escalados por
`js/cidade.js` como o resto do orçamento). Formato:

```js
{
  id: 'dea-ti-dez25', credor: 'Empresa do contrato ct-ti', competencia: '2025-12', valorMi: 0.42,
  area: 'administracao', programa: null, contratoId: 'ct-ti', motivo: 'documento_depois',
  status: 'empenhado', abertoEm: '2026-02-10', reconhecidoEm: '2026-03-02',
}
```

Os seis de fábrica: a fatura de TI de dez/2025 (empenhado), a energia de dez/2025 do `ct-luz` (empenhado), a
progressão retroativa da Educação de 2024 (reconhecido, esperando empenho), a medição da `galeria-xv` de 2025
(pendente, "pede apuração"), o recapeamento emergencial que o gabinete mandou fazer no Alto da Serra depois das
chuvas de dez/2025 sem dotação na Mobilidade (conferido, "pede apuração", origem `ordem`) e uma diferença de 2020
negada por prescrição. No navegador o registro nasce com eles;
nos testes, vazio (como `GC.exemplosRemanejamento`).

### Motivos (`GC.MOTIVOS_DEA`)

| id | Na tela | Pede apuração |
|---|---|---|
| `sem_contrato` | Serviço feito sem contrato vigente | sim |
| `ordem_sem_dotacao` | Feito por ordem do gabinete sem orçamento | sim |
| `empenho_insuficiente` | O empenho do ano não cobriu tudo | não |
| `documento_depois` | A nota ou a fatura chegou depois de 31/12 | não |
| `decisao` | Decisão judicial ou administrativa | não |
| `pessoal_retroativo` | Diferença de pessoal de anos anteriores | não |

### Registro (`js/dea-registro.js`, `GC.registroDEA`, `gc.dea.<cidade>`)

Mesmo molde de `js/orcamento-registro.js`: só lógica, `localStorage` (sem armazenamento, memória), abas pelo evento
`storage`, ouvintes. Cada processo:

`{ id, credor, competencia (aaaa-mm), valorMi, area, programa, contratoId?, origem?, motivo, descricao, documentos:
{ atesto, nota, dotacaoOrigem } (cada um { feito, quem, em }), pedeApuracao, status, historico: [{ tipo, quem,
quemNome, em, nota }], abertoPor, conferidoPor?, reconhecidoPor?, valorReconhecidoMi? }`

`origem`: `{ tipo: 'contrato' | 'ordem' | 'avulsa', ref: { tipo: 'tarefa' | 'ocorrencia' | 'ajuda' | 'gabinete', id },
ordemDe: usuarioId, ordemEm }`. Abrir a partir de uma ordem com custo copia valor, programa, pasta e `ordemDe`.

Gestos (cada um devolve `{ ok, motivo }` como os outros registros):

- `abrir(dados, quem)`: confere competência (`aaaa-mm`, de ano anterior ao corrente, até 5 anos: senão
  `prescrita`), valor, programa existente na pasta, contrato da pasta (se houver).
- `atestar(id, quem)`: o fiscal do contrato ou o secretário; marca `documentos.atesto`.
- `marcarDocumento(id, doc, quem)`: nota e declaração de dotação no ano de origem.
- `conferir(id, { parecer: 'favoravel' | 'contrario', nota }, quem)`: só no `pendente`, nunca quem abriu nem
  `origem.ordemDe` (`propria_ordem`); com documento faltando, o parecer favorável é recusado (`documentos`).
- `devolver(id, nota, quem)`: do `pendente` ou `conferido` de volta à secretaria.
- `reconhecer(id, { valorMi, nota }, quem)`: só no `conferido`, nunca quem conferiu nem `origem.ordemDe`; valor até
  o pedido; confere o disponível (decisão 6).
- `empenhar(id, quem)`: passa a `empenhado` (na demonstração, o mesmo gestor; no sistema real, viria do ERP).
- `negar(id, nota, quem)`, `cancelar(id, quem)`, `marcarVisto(id, quem)`.
- Leituras: `lista`, `buscar`, `doContrato(id)`, `daArea(area)`, `porPrograma()` (`{ programa: R$ mi }` dos
  reconhecidos e empenhados), `esperandoVoce(usuario)`.

### Orçamento (`js/data-orcamento.js`)

- `execucao()` lê `GC.registroDEA.porPrograma()` como lê os `ajustes()`: cada programa ganha `deaMi`, que entra no
  empenhado e sai do disponível. `somar` leva `deaMi` à pasta e à cidade. Unidades sem programa (Administração) usam
  a própria unidade como chave.
- `GC.orcamento.dea({ area | areas })`: `{ totalMi, pctDaDotacao, porPasta, porMotivo, porAno, pedeApuracao,
  abertos }`. É o que a tela, o widget, o relatório, a Maia e a regra leem.

### Risco de virar DEA (`js/data-contratos.js`)

`GC.contratos.avaliar` ganha `riscoDea`: `{ valorMi, motivo }` ou `null`. Entra quem, antes de 31/12 do ano do
cenário, vai ter serviço sem cobertura:

- serviço vencido, ou que vence antes de 31/12 sem encaminhamento (`pedeEncaminhamento`), com o valor de um mês pela
  média do pago (`pagoMi` / meses de vigência) vezes os meses descobertos até 31/12;
- obra com `precisaAditivoPrazo` e saldo a medir, com o valor da medição média do ritmo da obra até 31/12.

Concessão e contrato encerrado não entram. `resumo().riscoDeaMi` soma.

### Ordens com custo (`js/ordens-custo.js`, `GC.ordensCusto`)

O custo da ordem mora no próprio objeto do gesto, num campo comum `custo: { valorMi, programa, semOrcamento,
informadoPor, em, empenhado }`, gravado por quem já guarda o gesto:

| Gesto | Onde grava | Quem informa |
|---|---|---|
| Passar demanda (contexto avulsa, alerta ou sinal) | `t.custo` em `GC.tarefas.passar` / `informarCusto` | quem passa, ou a pasta depois |
| Priorizar ocorrência | evento `priorizar` da operação (`GC.TIPOS_GABINETE`), `o.custoPrioridade` | quem prioriza, ou a pasta depois |
| Determinar ajuda | `GC.ajudas.determinar(id, obs, quem, { custo })` | o prefeito, ou a pasta que ajuda |
| Demanda da sala de crise | `t.custo` em `gabinetes.adicionarTarefa` / `informarCusto` | a sala, depois (decisão 9) |

`js/ordens-custo.js` é só leitura sobre esses registros: `lista({ area | areas })` junta as ordens com custo no
formato `{ ref, area, programa, valorMi, ordemDe, ordemEm, semOrcamento, empenhado, executada }` (`executada` = a
demanda concluída ou a ocorrência resolvida), e `riscoDea()` devolve as executadas ou em execução, sem empenho, com
competência no ano corrente: são as que viram DEA em 1º/01. `semOrcamento` é calculado no momento da ordem pelo
`disponivelMi` do programa (`GC.orcamento.programa(id)`) e guardado (o retrato da hora), como o `regraDisparo` das
ocorrências. `marcarEmpenhada(ref, quem)` é o gesto da pasta que tira a ordem do risco.

`GC.orcamento.dea().riscoMi` passa a somar as duas origens: contratos (`riscoDea`) e ordens (`GC.ordensCusto.riscoDea`).

## Telas

### `#/orcamento` (cidade e pasta)

- Número no topo, ao lado de "De fora do tesouro": **De anos anteriores**, em R$ e % da dotação.
- Bloco "Exercícios anteriores" (classes `orc-dea-`), depois de "Recursos de fora do tesouro":
  - "Pode virar dívida até 31/12", em duas listas: os contratos com `riscoDea` ("Decidir o vencimento", abre a ficha
    em `#/contratos/<id>`) e as ordens do gabinete sem empenho ("Empenhar" para a pasta, "Pedir remanejamento" com o
    formulário preenchido, e o link para a demanda, a ocorrência ou a sala). Cada ordem diz quem mandou e quando.
  - "Esperam você" (do registro) e os processos do ano em lista, com situação, motivo e a marca "pede apuração".
  - Barras por ano de competência e por pasta (só na cidade).
  - "Abrir processo de DEA" para quem tem `dea.abrir`.
- Na linha do programa, o `deaMi` aparece junto do empenhado ("dos quais R$ X de anos anteriores").

### `#/orcamento/dea[/<id>]`

A lista inteira, e o processo aberto numa folha (`GC.pecasV2.folha`): dados, documentos em lista de conferência,
linha do tempo, ações do passo. O setor vê só a pasta (`GC.rotaDoPerfil` força a área, como no orçamento).
"Abrir processo" é um formulário na folha, com o programa sugerido pelo contrato e o efeito no disponível ao vivo
(como o `efeito` do remanejamento).

### Ficha do contrato (`#/contratos/<id>`)

- Aviso "Pode virar dívida de <ano>: R$ X" quando há `riscoDea`, ao lado da decisão do vencimento.
- "Dívidas reconhecidas deste contrato" com os processos do `doContrato(id)`.

### Formulários das ordens

- "Passar demanda" (`GC.htmlFormTarefa`), o formulário de priorizar e o de determinar ajuda (no "Mais ações" de
  `GC.htmlBarraAcoes`) ganham a seção recolhida **"Gera gasto?"**: valor estimado e programa (lista dos programas da
  pasta, o primeiro sugerido), com o disponível ao lado. Sem disponível, a linha em `--media-texto`: "Este programa
  não tem disponível para isso. A ordem sai, mas pode virar dívida do ano que vem." Nunca desabilita o envio.
- No cartão da demanda (`GC.htmlCartaoTarefa`) e no detalhe da ocorrência, o selo "Sem orçamento" quando
  `custo.semOrcamento` e a pasta ainda não empenhou; o ⋯ da pasta ganha "Informar o custo" e "Marcar como empenhada".
- Na sala de crise, cada demanda tem "Informar o custo" no ⋯; a sala mostra no placar o total das demandas sem
  orçamento.

### Portal do servidor (`js/servidor/fiscal.js`)

Na ficha do contrato do fiscal, o bloco "Atestar serviço de anos anteriores" com os processos que esperam o atesto
dele. Conta no número de pendências da aba "Contratos".

## Integrações

- **Sinal da Maia `vira_dea`** (`js/ia/sinais.js`): item em `GC.TIPOS_SINAL` (emoji com ícone em `js/icones.js`,
  área da pasta do contrato) e o gerador em `GC.geradoresSinal.vira_dea`, que lê `GC.contratos.lista()` e `GC.ordensCusto.riscoDea()` e
  devolve um sinal por contrato com `riscoDea` e um por pasta com ordens sem empenho ("3 ordens do gabinete na
  Mobilidade, R$ 1,2 mi, sem orçamento"). Some com encaminhamento registrado, com aditivo de prazo, com a ordem
  empenhada ou com demanda aberta do sinal. Ações: `passarDemandaSinal` e `abrirTela` (a ficha do contrato ou o bloco
  do orçamento). Confiança alta só a 30 dias ou menos de
  31/12.
- **Regras medidas** (`js/regras-alerta.js`): na fonte `contrato`, a métrica `risco_dea_mi`; na fonte
  `orcamento_programa`, `dea_pct` (DEA do ano sobre a dotação). Regras de fábrica desligadas, 0 disparos, sem pasta:
  `contrato pode virar DEA` (risco > 0 a 60 dias de 31/12) e `DEA acima do comum` (≥ 2% da dotação do programa).
  Modelos em `GC.MODELOS_ALERTA_MAIA`.
- **Caixa do secretário** (`GC.caixaDeEntrada`, parâmetro `dea`): `dea_devolvido` (até reabrir), `dea_atesto` (o
  secretário atesta quando não há fiscal), `dea_reconhecer` (o secretário é o ordenador, decisão 3),
  `dea_reconhecido` (até abrir o orçamento) e `ordem_sem_orcamento` (ordem com custo sem disponível ou sem empenho,
  até empenhar ou pedir remanejamento; entra antes de "vai estourar" a 30 dias de 31/12).
- **"Esperam a sua decisão"** (`GC.TIPOS_DECISAO`, `js/modulos.js`): só `dea` ("DEA para reconhecer"), para o gestor
  geral quando a pasta não tem secretário ou o valor passa do teto (dúvida 1), lendo `esperandoVoce`. O parecer não
  entra: é do controle interno, que tem a lista própria em `#/orcamento/dea`.
- **Prefeito: "As suas ordens sem orçamento".** No Início da visão da cidade, o bloco de sinais mostra o `vira_dea`
  das ordens; no detalhe da ocorrência priorizada e no cartão da demanda, o selo "Sem orçamento" fica à vista de quem
  mandou. O prefeito não reconhece nem confere essas: o caminho dele é pedir o remanejamento (`orcamento.propor`).
- **Resumo do dia da cidade:** o destaque `remanejamentos` passa a contar também os processos de DEA esperando parecer
  ou reconhecimento de quem vê ("2 pedidos de orçamento esperam você").
- **Relatórios** (`js/relatorios.js`): seção `dea` no executivo e no da secretaria (`secaoDea`: total, % da
  dotação, por motivo, os que pedem apuração e o risco até 31/12). Segue o `sec:`. Id fixo, entra na lista do
  `tests/relatorios-personalizar.test.js`.
- **Widget** "Exercícios anteriores" (`js/widgets/dea.js`, ordem 366, `financas`, fora do painel padrão, sem versão
  pública; o setor recebe só a pasta).
- **Maia:**
  - `tema-orcamento` responde "quanto pagamos de anos anteriores?", "o que vai virar DEA?", "qual pasta mais deixa
    conta para trás?" pela `GC.orcamento.dea` e pelo `riscoDea`. Fonte nova no catálogo de `js/fontes-dados.js`.
  - `GC.iaRascunho.termoReconhecimento(id)`: o termo de reconhecimento de dívida com os trechos `[Confirmar: …]`
    (número do processo, dotação de origem). Também vira arquivo para baixar (`MODELOS_ARQUIVO`).
  - Ações prontas: "O que pode virar DEA este ano" e "Quanto pagamos de anos anteriores".
- **Fora do Portal do Cidadão e do site da Prefeitura**, como o resto das finanças.

## Permissões, auditoria e desfazer

- Chaves em `GC.PERMISSOES` (grupo de finanças): `dea.abrir` (secretário `pasta`; gestor geral `cidade`),
  `dea.conferir` (só o papel novo **Controle interno**, `cidade`; cabe em perfil criado de visão cidade),
  `dea.reconhecer` (secretário `pasta`; gestor geral `cidade`) e `ordem.custo` (informar o custo e marcar empenhada:
  quem passou a ordem e a pasta que executa, `pasta`; gestor geral `cidade`). O atesto usa `contrato.fiscalizar`
  (fiscal), quem concluiu a demanda (`tarefa.fazer` na própria) ou `dea.abrir` (secretário). Atalho
  `GC.podeNaDEA(acao, processo)` em `js/perfil.js`; ele aplica a regra `propria_ordem` (decisão 3).
- Papel do sistema `controle_interno` em `GC.PERFIS_SISTEMA` (visão `cidade`, `orcamento.conferir`,
  `dea.conferir`, leitura de contratos e orçamento, `aparencia.pessoal`) e um usuário de demonstração
  (`u-controle`, `?papel=controle_interno`). A permissão `orcamento.conferir` do gestor geral fica como está.
- Ações em `js/financas-acoes.js` (`agirNaDea`), com erros em palavras pelo `GC.erroFinancas`.
- Auditoria (grupo `financas`, `ref: { tipo: 'dea', id }`, abre o processo): `dea_abrir`, `dea_atestar`,
  `dea_conferir`, `dea_devolver`, `dea_reconhecer`, `dea_negar`, `dea_cancelar`, `dea_empenhar`. Nunca o nome do
  credor pessoa física: no motivo `pessoal_retroativo`, o credor é "Servidores da pasta (N)".
- "Desfazer": a chave `gc.dea` em `registros()` de `js/app/desfazer.js`. Confirmação em `GC.ACOES_CRITICAS`:
  `dea.reconhecer` e `dea.negar`.

## Testes

`tests/dea.test.js`:

- quatro olhos (quem abriu não confere; quem conferiu não reconhece);
- prescrição (competência de mais de 5 anos recusada; do ano corrente também);
- disponível: reconhecer acima do disponível do programa é recusado, e o `deaMi` baixa o `disponivelMi` da
  `execucao`;
- `pedeApuracao` só no motivo `sem_contrato`;
- `riscoDea`: `galeria-xv` e `ct-ti` entram, `ct-onibus` e as obras encerradas não; o valor some com encaminhamento;
- quem deu a ordem não confere nem reconhece o processo dela (`propria_ordem`), mesmo sendo o gestor geral;
- ordem com custo acima do disponível sai e fica `semOrcamento`; executada e sem empenho entra no
  `GC.ordensCusto.riscoDea`; marcada como empenhada, sai;
- o sinal `vira_dea` lê o mesmo `riscoDea` (contratos e ordens) e o limiar da regra é o da regra (como o bueiro);
- `GC.orcamento.dea` bate com a seção do relatório e com o widget.

Os testes de sinais, regras, relatórios, ícones, ações da Maia e fontes de dados cobram os itens novos sozinhos.

## Fases

**Fase 1: ver e prevenir**
- `js/data-dea.js`, `GC.MOTIVOS_DEA`, o registro só com leitura dos exemplos, `deaMi` na `execucao` e
  `GC.orcamento.dea`.
- `riscoDea` nos contratos, o campo "Gera gasto?" nas ordens (`custo`), `GC.ordensCusto` e o sinal `vira_dea`
  com as duas origens.
- O número e o bloco em `#/orcamento`, o aviso na ficha do contrato.

**Fase 2: o fluxo**
- Gestos do registro, `#/orcamento/dea[/<id>]`, formulário, quatro olhos, a regra `propria_ordem` e o atesto do
  fiscal no portal do servidor.
- O papel Controle interno e o usuário de demonstração.
- Permissões, auditoria, desfazer e confirmação; caixa do secretário e "Esperam a sua decisão".

**Fase 3: alertas, relatórios e Maia**
- Métricas e regras de fábrica, seção `dea` nos relatórios, widget, tema e ações prontas, termo de reconhecimento.

## Fora desta spec

- Restos a pagar (inscrição, cancelamento, processados e não processados).
- Nota de empenho, liquidação e pagamento um a um, e a integração com o ERP: o `empenhar` é um clique na
  demonstração.
- A apuração de responsabilidade (sindicância) dos casos marcados: o painel só marca.
- Mudar a conta dos pisos e do limite de pessoal (decisão 7).

## Arquivos compartilhados que esta frente toca

Cada um em commit pequeno, avisado no resumo:

- `index.html`: tags de `data-dea.js` (logo depois de `data-licitacoes.js`), `dea-registro.js` (logo depois de
  `orcamento-registro.js`), `widgets/dea.js` e o `<link>` do CSS, se houver arquivo próprio.
- `servidor.html`: as mesmas duas tags de dados e registro.
- `js/permissoes.js`: as três chaves e os alcances nos perfis do sistema.
- `js/auditoria.js`: as entradas de `GC.ACOES_AUDITORIA` (mais `ordem_custo` e `ordem_empenhada`).
- `js/store.js`: o `custoPrioridade` no `priorizar` (e no caso do evento em `GC.aplicarOperacao`).
- `js/tarefas.js`, `js/ajudas.js` e `js/crise.js`: o campo `custo` e o gesto `informarCusto` (pequeno, um por
  arquivo). `js/tarefas-ui.js` e `js/acoes-prefeito-ui.js`: a seção "Gera gasto?".
- `js/data-usuarios.js`: o usuário do controle interno.
- `tests/helpers/carregar.js`: `data-dea.js` e `dea-registro.js` vêm junto com `data-gestao.js`.

## Dúvidas abertas

1. **Teto do ordenador.** A proposta põe o secretário como ordenador (decisão 3, ajustada em 01/12: o controle não é
   do prefeito). Vale um teto de valor acima do qual o reconhecimento sobe ao gestor geral? E quando a ordem foi do
   próprio prefeito, quem reconhece acima do teto (o vice, o chefe de gabinete)?
2. ~~Quem confere.~~ **Proposto (01/12):** o controle interno, como papel próprio (decisão 3). Falta confirmar se o
   controle interno também passa a dar o parecer dos remanejamentos no lugar dos gestores da cidade.
3. **Como a DEA conta nos pisos e no limite de pessoal.** Depende da competência e da orientação do Tribunal de
   Contas do estado. Até a contabilidade decidir, o painel mostra ao lado (decisão 7).
4. **Dotação própria para DEA.** Algumas prefeituras reservam na LOA uma ação só para exercícios anteriores; outras
   pagam no programa de origem. A proposta paga no programa de origem; com ação própria, o `programa` do processo
   passaria a ser ela.
5. **Custo obrigatório na ordem?** A proposta deixa "Gera gasto?" opcional (decisão 9). Vale torná-lo obrigatório
   em algum gesto (determinar ajuda, por exemplo), ou acima de um valor?
