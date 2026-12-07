# Comunicação: calendário editorial, publicações nas redes e menções, com a Maia escrevendo e a pessoa aprovando

Data: 18/11/2026 · Branch: `versao-davi` · Proposta (nada implementado)

## Problema

O pedido veio do CEO: "ter na gestão uma parte de marketing e comunicação, onde a IA ajuda a gerir posts e postar".

O painel já produz quase tudo o que uma assessoria de comunicação publica, mas em pedaços soltos, sem fila, sem
aprovação e sem saber o que já saiu:

- **Cards para as redes** (`js/ia/cards.js`, registrados em `js/ia/arquivos.js`): quatro modelos de 1080 × 1080
  (número em destaque, evolução em 6 meses, aviso à população, entrega à população, inclusive a "VEM AÍ"), com a
  marca da Personalização. A Maia gera e o gestor baixa o PNG. Não há legenda nem destino.
- **Resumo em áudio** (`js/ia/audio.js`): o resumo da semana escrito para ser ouvido, com `GC.textoParaFala`.
- **Comunicado da crise** (`js/crise.js`, `publicarComunicado`; orientação e versão SMS em `js/modelos-crise.js`):
  sai pelos canais de `GC.CANAIS_COMUNICADO`, entre eles "Redes sociais e site", mas só como estimativa de alcance.
- **Aviso à população** (`js/acoes-prefeito.js`, `avisosPublicos()`): o prefeito publica no Portal do Cidadão; as
  redes não ficam sabendo.
- **Rascunhos da Maia** (`js/ia/rascunhos.js`, ações prontas "Comunicado à população", "Nota à imprensa",
  "Resposta ao cidadão"): texto editável e PDF, sem fila.
- **Fontes de pauta**: agenda de entregas e inaugurações (`GC.entregas`), calendário sazonal (`GC.sazonal`),
  pedidos do cidadão resolvidos (`GC.pedidos`), indicadores que melhoraram (`store.pulsos()`), voz do cidadão
  (`GC.gestao.vozCidadao`, canais da Prefeitura, não as redes).

Falta o meio: quem decide o que sai, quando, em que rede, com que texto, quem aprova, o que já foi publicado, o
que o morador respondeu e se alguma coisa fere a regra da comunicação pública.

## Objetivo

Uma área de **Comunicação** no painel que responde, para a assessoria e para o gabinete:

1. o que vamos publicar nesta semana e neste mês (calendário editorial);
2. em que pé está cada publicação (rascunho, revisão, aprovada, agendada, publicada);
3. o que vale virar publicação agora (pautas sugeridas pela Maia, a partir dos dados do painel);
4. o que estão falando da Prefeitura nas redes, com que sentimento, e o que responder (fase 2).

A Maia sugere a pauta, escreve a legenda no tom da marca, gera o card, faz uma versão por rede e confere as regras
da comunicação pública. **Ela nunca publica nem responde sozinha**: toda publicação e toda resposta passam por uma
pessoa com permissão.

## Decisões

1. **Na tela, "publicação"; no código, `post`.** Como demanda/tarefa: "Nova publicação", "3 publicações esperam
   aprovação". O código, as rotas internas de dado, as chaves de permissão e de auditoria usam `post` e
   `comunicacao`. "Card" continua card (já é o nome na Maia). Sem anglicismo na tela: nada de "feed" nem "timeline", e
   "engajamento" vira "interações".
2. **Domínio próprio, no molde dos registros.** Registro `js/comunicacao.js` (`GC.comunicacao`,
   `gc.comunicacao.<cidade>`, abas pelo evento `storage`), dados fictícios em `js/data-comunicacao.js`, lógica pura
   de pauta, texto e checagem em `js/comunicacao-maia.js`. Nada de número escrito só para a comunicação: o card e a
   legenda leem a mesma fonte da tela de origem (entregas, sazonal, pulsos, pedidos).
3. **Perfil novo do sistema: Assessor(a) de comunicação** (`comunicacao`), visão `cidade`, sem nenhuma ação sobre
   ocorrência, cobrança, meta ou crise. Ver "Perfil e permissões". Alternativa descartada: perfil criado pelo
   gestor. Ele dependeria de cada cidade montar o perfil antes da demonstração, e a visão `pasta` não serve, porque
   a assessoria não pertence a uma secretaria.
4. **Quatro olhos.** Quem escreveu não aprova a própria publicação. O gestor geral aprova qualquer uma. Na
   demonstração há duas pessoas na assessoria (a coordenadora e o analista), então a demonstração fecha sem o gestor.
5. **Publicação simulada.** Nenhuma chamada para fora. "Publicar" muda o estado e o resultado (alcance e interações)
   é calculado, fictício e estável: o mesmo post, na mesma hora, dá sempre o mesmo número. Integração real fica fora
   (ver "Fora desta spec").
6. **Checagem da comunicação pública é da Maia, a decisão é da pessoa.** Impessoalidade, período eleitoral, dado
   pessoal, número sem fonte e promessa de data em risco são conferidos a cada mudança do texto. O que é bloqueio
   impede aprovar; o que é aviso pede "Estou ciente", que fica no histórico. A tela diz que a checagem é apoio e não
   substitui a assessoria jurídica.
7. **A crise não espera fila.** Comunicado publicado na sala com o canal "Redes sociais e site" vira publicação já
   publicada, com origem no gabinete, sem passar por revisão (quem publicou na sala já decidiu). Fase 2.
8. **`em_risco` nunca vira publicação.** Como no site da Prefeitura: entrega em risco é projeção interna. Entrega
   atrasada ou remarcada pode ser pauta, com a data nova e a antiga, mas a Maia não promete data de entrega em risco.

## Modelo

### Publicação (`js/comunicacao.js`)

```js
{
  id: 'pub-…',
  titulo: 'Inauguração da UBS Bela Vista',          // interno, para a fila e o calendário
  pauta: { tipo: 'entrega' | 'temporada' | 'aviso' | 'crise' | 'resolvido' | 'indicador' | 'avulsa',
           id: 'cq-01' | 'chuvas' | 'pc-…' | null, nome: 'UBS Bela Vista', area: 'saude' | null, bairroId: … | null },
  redes: ['instagram', 'facebook', 'x', 'whatsapp'],  // ids de GC.REDES_COMUNICACAO
  texto: 'Legenda base…',                            // o texto-mãe
  porRede: { x: '…', whatsapp: '…' },                // só as versões que fogem do texto-mãe
  card: { modelo: 'entrega', alvo: 'cq-01', alt: 'Texto alternativo da imagem' } | null,
  estado: 'rascunho' | 'revisao' | 'aprovado' | 'agendado' | 'publicado' | 'retirado' | 'cancelado',
  agendadoPara: 1795000000000 | null,                // ms
  publicadoEm: … | null,
  autorId, revisorId: null, aprovadoPor: null,
  cientes: [{ checagem: 'slogan', por, em }],        // avisos que alguém deu ciência
  origem: { tipo: 'painel' | 'maia' | 'gabinete' | 'sugestao_pasta', id },
  historico: [{ t, quem, acao, de, para, nota }],
}
```

Transições (a store do registro valida, a tela só oferece o que vale):

| De | Gesto | Para | Quem |
|---|---|---|---|
| rascunho | `enviarRevisao` | revisao | quem escreve |
| revisao | `devolver(nota)` | rascunho | quem aprova |
| revisao | `aprovar` | aprovado | quem aprova, nunca o autor; sem bloqueio; avisos com ciência |
| aprovado | `agendar(em)` | agendado | quem publica |
| aprovado, agendado | `publicarAgora` | publicado | quem publica (pede confirmação) |
| agendado | `desagendar` | aprovado | quem publica |
| publicado | `retirar(motivo)` | retirado | quem publica (pede confirmação) |
| rascunho, revisao, aprovado, agendado | `cancelar(motivo)` | cancelado | autor ou quem aprova |

- **Editar um texto aprovado ou agendado volta a publicação para revisão** (a aprovação vale para um texto). O
  histórico guarda o texto aprovado.
- **Agendado vira publicado sozinho na hora marcada**: `GC.comunicacao.publicarVencidos(agora)`, chamado por
  `js/app/simulacao.js` ao abrir e a cada passo. Com o painel fechado, publica ao abrir, com o horário original.
  Isso não é a Maia publicando: foi uma pessoa que agendou.
- **Pauta que mudou**: se a entrega da pauta foi remarcada (`GC.registroEntregas`) depois da aprovação, a
  publicação aprovada ou agendada ganha o bloqueio "a data mudou" e volta para revisão. Fase 2.

### Redes (`GC.REDES_COMUNICACAO`, em `js/data-comunicacao.js`)

| id | Nome na tela | Limite do texto | Imagem | Hashtags |
|---|---|---|---|---|
| `instagram` | Instagram | 2.200 | obrigatória (card) | até 3 |
| `facebook` | Facebook | 5.000 (limite do protótipo) | opcional | até 2 |
| `x` | X | 280 | opcional | até 1 |
| `whatsapp` | Canal de WhatsApp | 1.000 (limite do protótipo) | opcional | nenhuma |

As contas da cidade (`GC.data.comunicacao.contas`) têm nome fictício tirado de `GC.cidade.nome`
(`@prefeitura.<cidade sem acento e sem espaço>`) e seguidores proporcionais à população de
`cidade.js`, para Vila Dourada, Nova Aurora e as outras cidades funcionarem sem dado escrito para cada uma.

### Resultado simulado (`GC.resultadoPost(post, rede, agora)`)

Calculado, nunca guardado:

```
alcance(h) = seguidores(rede) × taxaBase(rede) × peso(pauta.tipo) × ruído(id + rede) × (1 − e^(−h / 12))
```

- `h`: horas desde `publicadoEm`; a curva quase para em 48 h.
- `peso`: crise 2,0; entrega 1,4; temporada 1,1; resolvido 1,2; indicador 0,8; aviso 1,3; avulsa 1,0.
- `ruído`: hash do id com a rede, entre 0,8 e 1,2 (o `GC.semente` do grafismo serve).
- Interações (curtidas, comentários, compartilhamentos) saem do alcance por taxas fixas por rede.

Tudo marcado "Dados de demonstração", como os cards.

### Menções (fase 2, `js/data-comunicacao.js`)

```js
{ id: 'men-…', rede, t: GC.relogio.data(…), autor: 'Morador(a) do Centro', texto, postId: 'pub-…' | null,
  tema: 'Buraco na rua', bairroId, sentimento: 'positivo' | 'neutro' | 'negativo', pedeResposta: true }
```

- Umas 40 menções escritas à mão nos 7 dias antes de hoje (05/11/2026), com os temas de `vozCidadao()` para as
  duas visões conversarem. Os autores são genéricos ("Morador(a) do Centro"): nada de nome de pessoa.
- Comentários nas publicações feitas na sessão saem de modelos por tipo de pauta, com sorteio estável pelo id.
- O sentimento é da regra (palavras de `GC.PALAVRAS_SENTIMENTO`), não de modelo: é o mesmo número a cada abertura.
- Respostas ficam no registro (`respostas: [{ mencaoId, texto, por, em }]`) e entram no estado `respondida`.

## Telas

Rota `#/comunicacao[/<vista>][/<aaaa-mm>][/rede:<id>][/sit:<estado>][/pasta:<id>]` e
`#/comunicacao/pub/<id>`, `#/comunicacao/nova[/<tipo>:<id>]` (abrir com a pauta). Vistas: `fila` (padrão),
`calendario`, `mencoes` (fase 2). Tela em `js/tela-comunicacao.js` + `css/comunicacao.css` (classes `com-`), menu
lateral "Comunicação" com o ícone 📢 (já tem par em `js/icones.js`).

**Fila** (a vista de entrada)
- Em cima, **Pautas sugeridas**: até 5 cartões da Maia ("Inauguração da UBS Bela Vista em 3 dias", "Temporada de
  chuvas começa em 12 dias", "Buraco da Rua das Palmeiras resolvido, 9 relatos"), cada um com "Escrever
  publicação" e "Dispensar" (dispensa por pessoa, guardada no registro).
- Embaixo, a fila por estado, em colunas no computador e em seções recolhíveis no celular: Rascunho, Em revisão,
  Aprovadas, Agendadas, Publicadas (últimos 7 dias). Cada cartão: título, redes (selos), quando sai, autor, número
  de checagens abertas. A publicada mostra o alcance de agora.
- "Esperam você" fica no topo para quem pode aprovar e tem algo em revisão de outra pessoa.

**Calendário**
- O mês em grade (semana em lista no celular), com as publicações agendadas e publicadas, e por baixo, em tom
  claro, as datas que pedem comunicação: inaugurações e entregas confirmadas (`GC.entregas`), começo de temporada
  (`GC.sazonal`) e o período eleitoral, quando houver, pintado.
- Clicar num dia vazio abre "Nova publicação" com a data já marcada.

**Publicação** (`#/comunicacao/pub/<id>`, ficha ao lado da fila; folha no celular)
- Esquerda: o texto-mãe e as abas por rede (versão própria ou "igual ao texto-mãe"), contador de caracteres pelo
  limite da rede, o card (prévia do `GC.cardMaia`, troca de modelo, texto alternativo) e a data.
- Direita: **Conferência da Maia** (bloqueios em vermelho, avisos com "Estou ciente"), a **prévia por rede**
  (moldura simples de cada rede, sem logo de terceiros), o histórico e, publicada, o resultado por rede.
- Barra de ações embaixo, só com o que o estado e a permissão deixam: "Enviar para revisão", "Devolver",
  "Aprovar", "Agendar", "Publicar agora", "Retirar", e no ⋯ "Cancelar" e "Duplicar".

**Menções** (fase 2)
- Placar: menções em 7 dias, % negativas com a semana anterior, temas que sobem. Lista com filtro por rede, tema,
  sentimento e "pedem resposta". Cada menção: "Sugerir resposta" (a Maia escreve no campo; ninguém envia sem
  clicar "Responder") e, quando é um problema de rua, "Abrir pedido" (leva ao portal com o tipo e o bairro, nunca
  com dado da pessoa).

**O que cada perfil vê**

| Perfil | Menu e telas | Pode |
|---|---|---|
| Assessor(a) de comunicação | Mapa (só leitura), Comunicação, Agenda de entregas, Calendário sazonal, Gabinete de crise (só leitura), Relatórios | escrever, aprovar o dos outros, agendar, publicar, retirar, responder menção |
| Gestor geral | o de hoje + Comunicação | tudo o que a assessoria faz (menos aprovar o que ele mesmo escreveu), e configura contas e período eleitoral |
| Secretário(a) | Comunicação só com as publicações da pasta (`pauta.area`), na vista fila, para leitura | "Sugerir pauta" (vira cartão nas pautas sugeridas da assessoria, com o nome da pasta) |
| Diretor(a), servidor(a), cidadão | nada | nada |

O Portal do Cidadão não muda nesta spec.

## Papel da Maia (roteirizada)

Tudo é regra e modelo de texto, como no resto do protótipo. Nada de texto livre gerado: a Maia escolhe modelos e
preenche com os dados da pauta. Os textos que a Maia escreve seguem `identidade-visual/tom-de-voz.md` na linha
"Portal do cidadão" (frases curtas, "você", sem termo técnico), com número e fonte.

**Pautas** (`GC.pautasComunicacao({ agora, areas })`, em `js/comunicacao-maia.js`)

| Tipo | De onde vem | Quando entra | Card |
|---|---|---|---|
| `entrega` | `GC.entregas`: inauguração marcada ou entrega confirmada | 0 a 14 dias antes; e no dia, "entregue" | `entrega` (VEM AÍ antes, entregue depois) |
| `temporada` | `GC.sazonal`: temporada com início em até 30 dias | uma vez por temporada | `aviso` |
| `aviso` | `GC.acoesPrefeito.avisosPublicos()` | aviso publicado sem publicação ligada | `aviso` |
| `resolvido` | `GC.pedidos`: ponto resolvido com 3 relatos ou mais | até 3 dias depois | nenhum (fase 1) |
| `indicador` | `store.pulsos()` com `positivo` | o melhor da semana | `numero` ou `evolucao` |
| `crise` | gabinete ativo com comunicado | enquanto a sala está aberta | `aviso` |

Ordem: crise, aviso, entrega, temporada, resolvido, indicador. Pauta que já tem publicação (não cancelada) não
volta. Entrega `em_risco` não entra; `parada` também não.

**Legenda e variações** (`GC.legendaPost(pauta, { rede })`)
- Texto-mãe: o que é, onde, quando, o que muda para o morador e onde saber mais (portal, `GC.telefonePrefeitura()`).
- Instagram: gancho na primeira linha, até 3 parágrafos curtos, até 3 hashtags (`#<Cidade>` e uma do tema).
- Facebook: o texto-mãe com o serviço completo (endereço, horário, telefone).
- X: uma frase com o número e o link, até 280 caracteres, contando o link como 23.
- Canal de WhatsApp: duas ou três linhas e o link; emoji só se a cidade ligar em Configurar (padrão: sem emoji,
  como manda o tom de voz).
- Texto alternativo do card: o `texto(campos)` do modelo em `js/ia/cards.js`.
- O nome da assistente não aparece no texto publicado.

**Conferência** (`GC.conferirPost(post, { agora })` → `[{ id, nivel: 'bloqueio' | 'aviso', texto, trecho }]`)

| id | Nível | O que confere |
|---|---|---|
| `promocao_pessoal` | bloqueio | nome de autoridade (prefeito(a), vice, secretários, pelos usuários do gabinete e das pastas) ligado a verbo de realização ("a prefeita entregou", "graças ao secretário") ou "nossa gestão", "gestão <nome>". Base: impessoalidade da publicidade dos órgãos públicos (Constituição, art. 37, § 1º) |
| `slogan` | aviso | slogan da gestão da Personalização (Nova Aurora tem um) ou símbolo de gestão no texto |
| `periodo_eleitoral` | bloqueio | data de publicação dentro do período eleitoral configurado, salvo pauta `crise` ou marcada "utilidade pública" com justificativa (que vira aviso com ciência). Base: restrições de publicidade institucional nos meses antes da eleição (Lei 9.504/1997, art. 73) |
| `inauguracao_eleitoral` | aviso | pauta de inauguração no mesmo período |
| `dado_pessoal` | bloqueio | nome de morador, CPF, telefone que não é da Prefeitura, placa, endereço com número de casa |
| `numero_sem_fonte` | aviso | número no texto que não está nos campos da pauta (a Maia nunca inventa número; quem editou pode ter mudado) |
| `data_em_risco` | bloqueio | data de entrega prometida cuja entrega está `em_risco`, `atrasada` sem nova data ou `parada` |
| `tamanho` | bloqueio | texto acima do limite da rede |
| `sem_imagem` | bloqueio | Instagram sem card |
| `sem_alt` | aviso | card sem texto alternativo |
| `tom` | aviso | exclamação em aviso de risco, caixa alta para ênfase, emoji fora do WhatsApp |

O período eleitoral é configurado pelo gestor geral (início e fim, com o padrão "3 meses antes do 1º turno" já
calculado para a próxima eleição municipal) e testado com `carregar({ hoje: '…' })`. A Maia avisa na tela:
"Conferência de apoio. Em dúvida, consulte a assessoria jurídica."

**Respostas a menções** (fase 2, `GC.respostaSugerida(mencao)`): modelos por tema e sentimento, com a situação
real do caso quando há pedido ou ocorrência no bairro (o mesmo cuidado da "Resposta ao cidadão": sem prometer prazo
vencido). Elogio ganha agradecimento curto; crítica ganha reconhecimento, o que está sendo feito e o canal.

**Na conversa** (tema `js/ia/tema-comunicacao.js`, ordem 197, palavras "publicação", "post", "rede social",
"Instagram", "menções", "comunicação")
- "O que vamos publicar nesta semana?", "O que está esperando aprovação?", "Quais pautas você sugere?",
  "Escreva a publicação da inauguração da UBS Bela Vista" (abre a tela com a pauta e o texto, com `abrirTela`),
  "O que estão falando da Prefeitura?" (fase 2).
- Ações prontas (`js/ia/acoes-prontas.js`), grupo "Comunicação", só para quem tem `comunicacao.escrever`:
  "Pautas da semana", "Publicação da próxima inauguração", "O que espera aprovação", e na fase 2 "Menções da
  semana" e "Comentários para responder". `tests/maia-acoes.test.js` cobra resposta de verdade.
- O tema `entregas` (ordem 35) continua ganhando "o que vamos entregar"; "card" continua sendo do arquivo da Maia
  (`js/ia/arquivos.js`). O card gerado no chat ganha a ação "Usar numa publicação", que abre `#/comunicacao/nova`
  com o card.

## Integrações

- **Cards** (`js/ia/cards.js`): reuso direto de `GC.cardMaia({ modelo, alvo })`. A publicação guarda só
  `{ modelo, alvo }` e redesenha na hora (a marca pode mudar). Nada muda no arquivo de cards na fase 1.
- **Entregas**: pauta e calendário leem `GC.entregas`; a remarcação devolve a publicação para revisão (fase 2).
  A inauguração marcada pelo prefeito (`entrega.inaugurar`) é a pauta mais forte da semana.
- **Sazonal**: pauta de temporada e faixa no calendário.
- **Aviso à população**: aviso publicado vira pauta "Levar às redes" com o texto do aviso.
- **Gabinete de crise** (fase 2): `publicarComunicado` com o canal `redes` chama
  `GC.comunicacao.registrarDaCrise(g, c)`, que cria a publicação já `publicado`, `origem: { tipo: 'gabinete' }`,
  com o texto e o SMS na versão do WhatsApp. O alcance continua o da sala (`GC.alcanceComunicado`).
- **Pedidos do cidadão**: pauta `resolvido` pelo registro `GC.pedidos` (nunca a store do portal). Sem foto de
  morador e sem protocolo no texto.
- **Personalização**: cores e logo pelo card; nome da cidade e telefone pela Personalização.
- **Resumo do dia** (fase 2): para quem pode aprovar, a linha "N publicações esperam aprovação".
- **Auditoria e Relatórios** (fase 3): seção `comunicacao` no relatório executivo (publicações, alcance,
  menções e sentimento do período).

## Perfil e permissões

Grupo novo "Comunicação" em `GC.PERMISSOES` (`js/permissoes.js`):

| Chave | Nome | Gestor geral | Assessor(a) | Secretário(a) |
|---|---|---|---|---|
| `comunicacao.escrever` | Escrever e editar publicação | cidade | cidade | |
| `comunicacao.aprovar` | Aprovar ou devolver publicação | cidade | cidade | |
| `comunicacao.publicar` | Agendar, publicar e retirar | cidade | cidade | |
| `comunicacao.sugerir` | Sugerir pauta à assessoria | cidade | cidade | pasta |
| `comunicacao.responder` | Responder menção (fase 2) | cidade | cidade | |
| `comunicacao.configurar` | Contas, período eleitoral e emoji no WhatsApp | cidade | | |

Perfil do sistema novo:

```js
{ id: 'comunicacao', nome: 'Assessor(a) de comunicação', descricao: 'Escreve, revisa e publica nas redes da Prefeitura; não age em ocorrências.',
  sistema: true, pagina: 'painel', visao: 'cidade', permissoes: {
    ...so(['comunicacao.escrever', 'comunicacao.aprovar', 'comunicacao.publicar', 'comunicacao.sugerir', 'comunicacao.responder'], 'cidade'),
    ...so(['aparencia.pessoal'], 'cidade'),
  } }
```

- Visão `cidade` para enxergar a cidade inteira (de onde vêm as pautas); como não tem nenhuma chave de ocorrência,
  cobrança, crise ou meta, todo botão de ação some pelo `GC.pode`. `GC.perfilDoPapel` dá `'prefeito'` (o tipo de
  painel) e o papel `comunicacao`; o "último gestor geral" continua sendo o do sistema sem `papel`.
- Atalho `GC.podeNaComunicacao(acao, post)` em `js/perfil.js`, com as regras do objeto: autor não aprova o próprio;
  secretário só sugere na pasta dele; publicada só se retira.
- Menu: `GC.menuDoPerfil` ganha "Comunicação" para quem tem `comunicacao.escrever` ou `comunicacao.sugerir`.
- Usuários fictícios em `js/data-usuarios.js`: "Coordenadora de comunicação" e "Analista de comunicação", no
  gabinete, com `papel: 'comunicacao'`. `?papel=comunicacao` ("Ver o painel como") abre como a coordenadora.
- Perfis criados: duplicar "Assessor(a) de comunicação" funciona sem mudança (visão `cidade`).
- `tests/permissoes.test.js`: os atalhos antigos sem mudança; o perfil novo não alcança nada fora de `comunicacao.*`
  e `aparencia.pessoal`.

**Auditoria** (`GC.ACOES_AUDITORIA`, grupo `comunicacao`): `comunicacao_criar`, `comunicacao_revisao`,
`comunicacao_devolver`, `comunicacao_aprovar`, `comunicacao_ciente`, `comunicacao_agendar`, `comunicacao_publicar`,
`comunicacao_retirar`, `comunicacao_cancelar`, `comunicacao_sugerir`, `comunicacao_config`, e na fase 2
`comunicacao_responder`. Todas com `ref: { tipo: 'post', id }`, que abre a ficha (`abrivelNaAuditoria`).

**Desfazer** (`desfazerApp.com` pelo `app.comDesfazer`): todos os gestos. A chave `gc.comunicacao.<cidade>` entra em
`registros()` de `js/app/desfazer.js`. Ações críticas em `GC.ACOES_CRITICAS`: `comunicacao.publicar` ("Publicar
agora nas redes escolhidas?") e `comunicacao.retirar`. Desfazer uma publicação dentro da janela vira **retirada**
registrada no histórico, não apagamento: fora do protótipo, quem viu, viu, e a tela diz isso.

## Testes

- `tests/comunicacao.test.js`
  - Transições válidas e inválidas; editar aprovado volta para revisão; autor não aprova o próprio.
  - `publicarVencidos` publica só o agendado vencido e guarda o horário marcado.
  - `GC.resultadoPost`: mesma entrada, mesmo número; cresce com as horas e para perto de 48 h; zero antes de publicar.
  - Pautas: inauguração marcada entra; entrega `em_risco` e `parada` não; temporada a 30 dias entra; pauta com
    publicação não volta; o setor só vê as da pasta.
  - Legenda: X até 280 (com link como 23); Instagram com no máximo 3 hashtags; nenhum emoji fora do WhatsApp;
    nenhum número que não esteja nos campos da pauta; o nome da assistente não aparece.
  - Conferência: "A prefeita Helena Prado entregou…" bloqueia; o slogan de Nova Aurora avisa; `carregar({ hoje })`
    dentro do período eleitoral bloqueia, menos crise e utilidade pública com justificativa; CPF e telefone de
    pessoa bloqueiam; data de entrega em risco bloqueia.
  - Cidades: as contas existem para todas as cidades de `cidade.js`.
- `tests/permissoes.test.js`: perfil `comunicacao` e as chaves novas.
- `tests/maia-acoes.test.js`: o grupo "Comunicação" com resposta de verdade.
- `tests/ia-temas.test.js`: a ordem 197 única.
- `tests/icones.test.js`: o 📢 do menu já tem ícone; emoji novo precisa de par.

## Fases

**Fase 1: publicar com a Maia (enxuta e demonstrável)**
- Perfil `comunicacao`, usuários da demonstração, chaves, auditoria e desfazer.
- Registro `js/comunicacao.js`, redes e contas em `js/data-comunicacao.js`, umas 8 publicações iniciais (2 por
  estado, as publicadas nos dias antes de 05/11/2026) para a tela não abrir vazia.
- `js/comunicacao-maia.js`: pautas (entrega, temporada, aviso, indicador), legenda, variações e conferência.
- Tela com Fila, Calendário e a ficha da publicação, com o card de `js/ia/cards.js`.
- Publicação simulada e resultado calculado; publicação agendada que vence sozinha.
- Tema da Maia e três ações prontas.

Roteiro da demonstração: a coordenadora abre Comunicação; a Maia sugere "Inauguração da UBS Bela Vista"; ela
escreve com a Maia, vê o card e as quatro versões, tenta pôr "graças à prefeita" e a conferência bloqueia; envia
para revisão; o analista aprova e agenda; o alcance aparece depois de publicada.

**Fase 2: ouvir e responder**
- Menções, sentimento, temas que sobem, respostas sugeridas com "Responder" humano, "Abrir pedido".
- Comunicado da crise vira publicação; remarcação de entrega devolve a publicação para revisão.
- Pauta `resolvido` pelos pedidos do cidadão; "Sugerir pauta" do secretário; linha no Resumo do dia.

**Fase 3: medir e planejar**
- Seção `comunicacao` no relatório executivo; widget "Comunicação" (interno, sem versão pública).
- Melhor horário por rede (pelo resultado simulado das publicadas).
- Plano editorial do mês em PDF como arquivo da Maia (`MODELOS_ARQUIVO` em `js/contrato.js`).

## Fora desta spec

- **Integração real com as redes.** Exigiria: contas comerciais da Prefeitura em cada rede; aplicativos
  aprovados (Meta Graph API para Instagram e Facebook, API do X com plano pago, API do WhatsApp Business, que hoje
  não publica em canal); tokens de acesso guardados no servidor, nunca no navegador, com renovação e revogação;
  limites de chamada; webhooks para comentários e menções; termos de uso de cada plataforma e a política de
  privacidade da Prefeitura. O protótipo não tem servidor, então nada disso cabe aqui.
- Monitoramento de menções fora das contas da Prefeitura (escuta ampla da internet) e de imprensa.
- Impulsionamento pago, verba de publicidade e o limite de gasto do ano eleitoral.
- Vídeo, reels, stories e transmissão ao vivo.
- Resposta automática de qualquer tipo.
- Parecer jurídico: a conferência é apoio, não decisão.

## Arquivos compartilhados que esta frente toca

Os arquivos novos (`js/comunicacao.js`, `js/data-comunicacao.js`, `js/comunicacao-maia.js`,
`js/tela-comunicacao.js`, `js/ia/tema-comunicacao.js`, `css/comunicacao.css`, `tests/comunicacao.test.js`) são só
desta frente. Os compartilhados, cada um num commit pequeno e separado:

- `index.html`: as tags `<script>`/`<link>` novas e o `<div id="tela-comunicacao">`.
- `js/app/telas.js`: a tela em `TELAS`, as ações (`agirNaComunicacao`, com `GC.podeNaComunicacao` e auditoria) e o
  `abrivelNaAuditoria` para `post`.
- `js/rotas.js` (ler e escrever `#/comunicacao…`) e `js/contrato.js` (`'comunicacao'` em `TELAS`).
- `js/permissoes.js` (grupo e perfil novos) e `js/perfil.js` (menu, `GC.podeNaComunicacao`, telas da visão).
- `js/data-usuarios.js` (as duas pessoas da assessoria).
- `js/auditoria.js`, `js/desfazer.js` e `js/app/desfazer.js`.
- `js/app/simulacao.js` (`publicarVencidos`).
- `js/ia/acoes-prontas.js` (o grupo "Comunicação").
- Fase 2: `js/crise.js` (`registrarDaCrise` no `publicarComunicado`) e `js/resumo-dia.js`.
- Nenhum de `js/app.js`, `js/map.js`, `js/widgets.js`, `js/ia-roteiro.js`, `js/store.js` ou `js/visualizacoes.js`.

## Para decidir

- [x] ~~Perfil do sistema ou perfil criado?~~ **Decidido (18/11):** Comunicação é um módulo a mais, uma tela a mais no
      mesmo painel (`#/comunicacao`, menu lateral), e um perfil novo do sistema (Assessor(a) de comunicação) tem acesso
      a ela. Nada de página separada.
- [ ] O gestor geral também passa pelos quatro olhos? A spec diz que sim.
- [ ] Período eleitoral: datas padrão e quais exceções valem. Pedir à assessoria jurídica de um cliente.
- [ ] Emoji nas redes: o tom de voz só libera no WhatsApp. Manter assim nas outras redes?
- [ ] Menções entram na voz do cidadão (`GC.gestao.vozCidadao`) como um quinto canal? A spec mantém separado para
      não mudar os números de hoje.
