 (satisfação)os mesmos testes em # Pedido do cidadão: protocolo, relatos repetidos e avaliação

Data: 2026-11-12 · Branch: `versao-davi` · Portal do Cidadão (`cidadao.html`)

## Contexto

No portal, "Pedir um serviço" hoje é "Ligue 156". O resto da história já está nos dados fictícios, mas
escrito à mão: a regra do buraco é `relatos_app >= 10`, a `oc-10` cita "31 fotos enviadas pelo App Cidadão",
o filtro de origem tem "Cidadão (156 / App)" e o indicador de satisfação diz "pesquisa após cada atendimento",
mas é um número fixo (`indicadoresBase.satisfacaoPct: 72`, `satisfacaoPorBairro` em `js/data.js`).
O workshop pediu "buracos (cidadão pode informar)".

Duas coisas do código atual moldam o desenho:
- **O portal e o painel têm cada um a sua store.** O que um faz só chega ao outro por um registro no
  `localStorage` (como cobranças, ajudas e operação). A simulação (`passoAutomatico`) anda sozinha em cada aba.
- **Só há três gravidades** (`critica`, `alta`, `media`). Uma gravidade "baixa" mexeria em cores, filtros e
  prazos de todo o painel.

## Objetivo

1. O morador abre um pedido no portal com o tipo, o ponto no mapa, uma foto e uma descrição, e recebe um protocolo.
2. Ele acompanha a situação: **recebido → encaminhado → em campo → resolvido**, e vê a foto do serviço feito.
3. Relatos do mesmo problema no mesmo lugar viram uma ocorrência só, com contador. Antes de enviar, o morador
   vê que já existe pedido ali e só confirma com "Também vi isso".
4. Resolvido, o morador avalia o atendimento, e a nota entra no indicador de satisfação.
5. No painel, a secretaria vê os relatos, as fotos e as notas no detalhe da ocorrência.

## Decisões

1. **Registro próprio** em `js/pedidos.js` (`GC.pedidos`, `gc.pedidos.<cidade>` no `localStorage`, sincronia
   pelo evento `storage`), no molde das cobranças. Ele é a **verdade compartilhada** da situação do pedido:
   o portal lê a situação dele, nunca da própria store.
2. **Duas peças no registro:**
   - **ponto** (o problema no lugar): `{ id, tipo, area, bairroId, lat, lng, relatos, criadoEm, ocorrenciaId,
     situacao, linha: [{ t, situacao, texto }], evidencia, juntadoA }`.
   - **pedido** (o relato de uma pessoa): `{ protocolo, pontoId, criadoEm, descricao, foto, meu, avaliacao }`.
     `meu: true` marca o que foi aberto neste aparelho ("Meus pedidos").
3. **Tipos que o portal aceita** (`GC.TIPOS_PEDIDO`): buraco, iluminação
   pública, queda de árvore (poda), entulho/lixo, vazamento de água, bueiro entupido. Cada um aponta para o
   tipo de ocorrência que já existe (a área sai de `GC.areaDoTipo`) e tem o **raio de agrupamento**: buraco 50 m,
   iluminação 30 m, árvore 30 m, entulho 80 m, vazamento 100 m, bueiro 40 m.
4. **Agrupamento:** ao marcar o ponto no mapa, o portal procura, no raio do tipo, um ponto aberto do mesmo tipo
   ou uma ocorrência aberta do mesmo tipo (as dos dados iniciais, como a `oc-10`). Achou: mostra "Já tem pedido
   aqui · 12 pessoas · em campo" e o botão **"Também vi isso"**, que cria só o pedido (protocolo próprio) e soma
   1 em `relatos`. Não achou: nasce um ponto novo. O agrupamento **não usa `store.juntar`**, porque ele fecha a
   duplicada como resolvida: o protocolo do morador segue a situação do ponto, e não fica "resolvido" do nada.
5. **Todo ponto vira ocorrência no painel**, com gravidade `media` (prazo de 3 dias) e origem "App Cidadão".
   Quando os relatos passam do limite da condição `relatos_app` da regra que vale para a ocorrência (10 no
   buraco), ela **sobe uma vez para `alta`**, com a linha do tempo "🔔 Passou de 10 relatos (regra Buraco)".
   Tipo cuja regra não mede relatos fica em `media`. A ocorrência carrega `pontoId` e `relatos`.
6. **Do registro para a store (painel):** `GC.aplicarPedidos(store, pedidos)`, chamado ao abrir e no evento
   `storage`, como o `GC.aplicarOperacao`. Ponto sem ocorrência vira `store.adicionar({ id: 'pc-<ponto>', … })`.
   O id fixo faz duas abas do painel criarem a mesma ocorrência, e os gestos do secretário (registro de operação)
   valem nas duas. Ponto agrupado a uma ocorrência que já existia só atualiza `o.relatos`.
7. **Da store para o registro (painel):** a aba do painel ouve a store e grava a situação do ponto:
   | Na store | No registro (o que o morador lê) |
   |---|---|
   | criada, sem equipe | `encaminhado` · "na fila da Secretaria de X" |
   | `encaminhada` com `equipeId` | `encaminhado` · "equipe a caminho" |
   | `em_campo` | `em_campo` · "equipe no local" |
   | `resolvida` | `resolvido`, com `evidencia` (texto e foto do `resolver`) |
   | `resolvida` com `duplicadaDe` | o ponto ganha `juntadoA` e passa a seguir o outro |
   | devolvida a outra pasta | continua `encaminhado` · "passou para a Secretaria de Y" |
8. **Sem o painel aberto, a Prefeitura simulada atende.** Toda aba do painel marca a presença em
   `gc.presenca.<cidade>.painel` (a mesma lógica de `js/app/simulacao.js`). Sem presença, o portal anda com o
   ponto pelo registro no tempo comprimido da simulação: encaminhado na hora, em campo na metade, resolvido com
   uma evidência simulada no fim. Assim a demo funciona só com o portal aberto.
9. **Foto de verdade, pequena:** reduzida no canvas para no máximo 640 px e JPEG 0,6 (≈40–60 KB), até
   30 fotos guardadas por cidade (as mais antigas perdem a foto, não o pedido). O aviso no formulário diz para
   não fotografar pessoas nem placas. Sem foto também vale.
10. **Sem contato pessoal:** o morador não informa nome, telefone nem e-mail. O protocolo e "Meus pedidos"
    (neste aparelho) bastam para acompanhar. Isso evita dado pessoal no registro.
11. **O que é público:** no mapa do portal, os pontos aparecem com tipo, contador e situação. A descrição e a
    foto de um pedido só aparecem para quem abriu o pedido (neste aparelho) e no painel. Nunca o `data-destaque`
    para o ponto de uma pessoa.
12. **Protocolo:** `<ano>-<seq de 6 dígitos>` por cidade (ex.: `2026-004812`), com a sequência começando depois
    dos pedidos iniciais. Busca por protocolo no portal abre o pedido de qualquer aparelho, mas mostra só a
    situação e a linha do tempo (sem foto nem descrição).
13. **Avaliação:** quando o ponto fica `resolvido`, "Meus pedidos" pede: "O problema foi resolvido?" (sim/não)
    e uma nota de 1 a 5, com comentário opcional. Uma avaliação por pedido.
14. **Satisfação com fonte única:** `GC.satisfacao.recalcular()` mistura a pesquisa (cópia guardada em
    `GC.data.satisfacaoPesquisa`, 1.840 respostas, 230 por bairro) com as avaliações (nota 4 ou 5 = satisfeito)
    e **grava no lugar** `GC.data.indicadoresBase.satisfacaoPct` e `GC.data.satisfacaoPorBairro`. Os quinze
    leitores atuais (indicadores, cruzamento, social, widgets, relatórios, Maia) continuam lendo de lá, sem mudar.
    `satisfacaoFonte` passa a dizer "… · 1.840 respostas da pesquisa + N avaliações do portal". Sem avaliação,
    os números ficam iguais aos de hoje (os testes atuais continuam valendo). Como uma nota mexe pouco numa base
    de 230, o widget de satisfação e o detalhe da ocorrência mostram também as avaliações em separado
    ("4,6 de 5 · 12 avaliações nos últimos 30 dias").
15. **Pedidos iniciais** em `js/data-pedidos.js` (datas por `GC.relogio`): alguns pontos espalhados, com
    relatos e avaliações de outros moradores, e **um buraco com 9 relatos**. O 10º relato, feito na demo, faz a
    ocorrência subir para `alta` no painel aberto ao lado.

## Telas

**Portal** (`js/portal-pedidos.js` + `css/cidadao-pedidos.css`, carregados pelo `cidadao.html`). Nada de aba nova:
o portal já tem cinco no celular.
- **Serviços:** "Pedir um serviço" deixa de ser só o telefone. Os tipos viram botões que abrem o formulário em
  `#/servicos/pedir/<tipo>`. O telefone continua como "Prefere ligar?".
- **Formulário em três passos:** onde (mapa com alfinete, começando no meu bairro ou na localização do aparelho)
  → já existe? ("Também vi isso" ou "É outro problema") → foto e descrição → enviado, com o protocolo, copiar
  e compartilhar.
- **Meus pedidos** em `#/pedidos` (cartão na Início quando há pedidos, e link em Serviços) e o pedido em
  `#/pedidos/<protocolo>`: os quatro passos, a frase de agora ("equipe a caminho"), quantas pessoas relataram,
  a foto do serviço feito e a avaliação.
- **Mapa:** camada "Pedidos" (pontos com contador e situação), desligada no começo.

**Painel** (`js/pedidos-ui.js` + `css/pedidos.css`):
- Bloco "Relatos dos moradores" no detalhe da ocorrência (`js/gaveta.js`): contador, miniaturas das fotos,
  descrições recentes e, depois de resolvida, as notas.
- Ao resolver uma ocorrência que veio de pedido, o formulário de evidência avisa "os moradores vão ver esta foto".

## Peças

| Arquivo | O quê |
|---|---|
| `js/pedidos.js` (novo) | `GC.criarPedidos({ armazenamento, agora, chave })`: `abrir`, `reforcar` ("também vi"), `perto(tipo, lat, lng, ocorrencias)`, `atualizar(pontoId, situacao, extra)`, `avaliar`, `doProtocolo`, `meus`, `pontos`, `assinar`, `recarregar`. `GC.TIPOS_PEDIDO`, `GC.SITUACOES_PEDIDO`, `GC.aplicarPedidos(store, pedidos)`. |
| `js/data-pedidos.js` (novo) | Pontos, pedidos e avaliações iniciais. |
| `js/satisfacao.js` (novo) | `GC.satisfacao.recalcular()`, `GC.satisfacao.avaliacoes({ bairro, dias })`. |
| `js/portal-pedidos.js` (novo) + `css/cidadao-pedidos.css` | Formulário, Meus pedidos, camada do mapa. |
| `js/portal-cidadao.js`, `cidadao.html` | Rotas novas, cartão na Início, Serviços, camada do mapa, tags. `GC.SERVICOS_CIDADAO` fica (a busca do portal usa). |
| `js/mapa-cidadao.js` | Alfinete arrastável e a camada de pedidos. |
| `js/pedidos-ui.js` (novo) + `css/pedidos.css` | Bloco no detalhe e aviso na evidência. |
| `js/store.js` (compartilhado) | `relatos` e `pontoId` na ocorrência; subida para `alta` ao passar do limite; evento `relatos`. |
| `js/app/simulacao.js` | Presença do painel, `aplicarPedidos` ao abrir e no `storage`, gravação da situação. |
| `js/gaveta.js`, `index.html` (compartilhados) | O bloco no detalhe e as tags novas. |
| `js/widgets/geral.js` | A linha das avaliações no widget de satisfação. |
| `js/tela-privacidade.js`, `privacidade.html` | Limpar `gc.pedidos.*`; um parágrafo sobre a foto e o pedido sem dado pessoal. |
| `js/icones.js` | Ícone para todo emoji novo (🔔 se ainda não houver). |

Os arquivos compartilhados (`store.js`, `gaveta.js`, `index.html`) vão em commits pequenos e separados.

## Testes

- `tests/pedidos.test.js`: abrir (tipo válido, ponto dentro da cidade, protocolo único e crescente); `perto`
  respeita o raio e o tipo e acha ocorrência inicial; "também vi" soma relato e não cria ponto; situação só anda
  para a frente; ponto juntado segue o outro; avaliação só depois de resolvido e uma por pedido; limite de fotos;
  duas abas pelo `storage`.
- No mesmo arquivo, a store: `aplicarPedidos` cria `pc-<ponto>` uma vez só; ocorrência nasce `media` com
  origem "App Cidadão"; passa de `alta` no 10º relato do buraco e só uma vez; regra sem `relatos_app` não sobe;
  devolver e juntar viram a situação certa no registro.
- E a satisfação: sem avaliação, os números são os de hoje; avaliações mexem no bairro certo e na cidade.
- `tests/icones.test.js` cobra os emojis novos.

## Fora desta spec

- Um caminho só para o cidadão (tirar a opção "Cidadão" do seletor do painel e as sobras de `ehCidadao`).
- Acompanhar mais de um bairro no portal.
- Números com contexto na aba Números.
- Pedido com login, aviso por WhatsApp ou e-mail quando resolver, e o morador responder à avaliação.
- Os widgets "Voz do cidadão" e "Resposta ao cidadão" lerem os pedidos de verdade (hoje vêm de `GC.gestao`).
- Tema da Maia sobre pedidos ("onde os moradores mais reclamam esta semana?").
