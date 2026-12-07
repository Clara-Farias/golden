# Portal do Cidadão 2: conta, serviços, transparência e participação

Data: 18/11/2026 · Branch: `versao-davi` · Portal do Cidadão (`cidadao.html`) · Proposta (nada implementado)

## Problema

O pedido veio do CEO: "o portal do cidadão ser mais robusto, ter mais funcionalidades". Hoje o portal faz bem
uma coisa, informar, e uma coisa de serviço, pedir um reparo. Comparado ao que um morador espera do site da
Prefeitura, faltam quatro grupos:

- **Saber que é ele.** Não há conta: "Meus pedidos" vale só neste aparelho, e o morador não recebe nenhuma
  notícia do andamento se não abrir o pedido.
- **Resolver um serviço.** Marcar consulta na UBS, atendimento no CRAS, pôr o filho na fila da creche, tirar a
  2ª via do IPTU. Hoje a FAQ manda "procurar a recepção da sua UBS ou ligar 156".
- **Ver o dinheiro e as obras.** O painel já sabe quanto cada secretaria gasta em cada bairro
  (`GC.orcamento.resumo()`) e como anda cada obra (`GC.obras`, `GC.entregas`). O portal mostra só o pino da obra.
- **Dar opinião.** Não há ouvidoria (elogio e reclamação), votação de prioridades nem consulta pública.

## Objetivo

1. O morador entra numa conta simulada e vê, num lugar só, os pedidos, as manifestações e os agendamentos dele,
   com avisos de andamento ("Seu pedido de buraco está em campo").
2. O portal ganha serviços de verdade (simulados de ponta a ponta) e uma carta de serviços.
3. O morador vê para onde vai o dinheiro do bairro dele e acompanha cada obra, com os mesmos números do painel.
4. O morador participa: ouvidoria com resposta da secretaria, votação de prioridades do bairro e consulta pública.
5. O que o morador faz chega ao painel no lugar certo (caixa do secretário, relatório de bairro), sempre agregado
   ou sem nome.

## O que já existe (e não muda)

| Peça | Onde | Nesta spec |
|---|---|---|
| Página única com seções e rotas que rolam até elas (`SECOES`) | `js/portal-cidadao.js`, `cidadao.html` | Ganha seções novas; nenhuma aba |
| Folha `#p-folha` por cima da página (pedidos) | `js/portal-pedidos.js` | Recebe os fluxos novos (conta, agendar, ouvidoria) |
| Pedido de reparo: ponto, relatos, protocolo, avaliação | `js/pedidos.js`, `js/data-pedidos.js` | Pedido passa a guardar a conta (`contaId`) |
| "Meus pedidos" deste aparelho (`meu: true`) | `GC.pedidos.meus()` | Continua valendo sem conta |
| Satisfação misturada (pesquisa + avaliações) | `js/satisfacao.js` | Sem mudança |
| Conteúdo do portal (avisos, bairro, FAQ, busca) | `GC.conteudoCidadao`, `GC.buscaCidadao` (`js/tela-cidadao.js`) | A busca passa a achar a carta de serviços |
| Mapa do portal (avisos, saúde, escolas, obras, pedidos) | `js/mapa-cidadao.js` | Sem camada nova |
| Maia do portal (reparo e acompanhar) | `js/portal-maia.js` | Fase 3: intenções novas |
| Personalização do portal (cores, atendimento, rodapé) | `GC.atendimentoPortal`, `GC.telefonePrefeitura()` | E-mail da ouvidoria vira o canal "por e-mail" da ouvidoria |
| Widgets públicos (`embed.html`) | `GC.conteudoPublico` | Fora desta spec |

Três regras do portal continuam valendo e guiam todas as decisões abaixo:

- **Bloco novo é seção nova, não aba.** Fluxo de vários passos abre na folha `#p-folha`.
- **O portal nunca lê a store do painel.** O que vai e volta passa por um registro no `localStorage`, com sincronia
  pelo evento `storage` (o molde de `GC.pedidos`).
- **Nada de dado interno ou de pessoa.** Nunca `em_risco`, nunca nome de morador no painel, nunca `data-destaque`
  para o ponto de uma pessoa.

## Decisões

1. **Conta simulada, sem senha e sem marca de terceiros.** O botão é "Entrar" e a janela diz "Entrar com a conta
   da Prefeitura · demonstração". Não usamos nome, logo nem cores do gov.br: a tela só lembra o desenho (escolher
   quem é, um toque, pronto). Na demonstração, o morador escolhe uma das quatro pessoas fictícias de
   `js/data-cidadaos.js` ou "Criar uma conta de teste" (só nome e bairro). Sem CPF, sem senha, sem e-mail.
2. **A conta mora neste aparelho.** `gc.contaCidadao.<cidade>` guarda a conta e as preferências. Os registros
   compartilhados com o painel (pedidos, ouvidoria, agendamentos, votos) levam só o `contaId` (um pseudônimo,
   `cid-xxxx`), nunca o nome. O painel nunca lê `gc.contaCidadao`.
3. **Sem conta, tudo o que existe hoje continua igual.** Informar, pedir reparo e acompanhar por protocolo não
   pedem conta. A conta é exigida só onde há uma pessoa por trás do serviço: agendar, fila da creche, IPTU, votar
   e acompanhar a ouvidoria identificada.
4. **Avisos de andamento são derivados, não guardados.** `GC.notificacoesCidadao(conta, fontes)` lê os registros
   (pedido mudou de situação, ouvidoria respondida, agendamento amanhã, votação que fecha em 2 dias) e devolve a
   lista. O registro da conta guarda só o que já foi lido. Assim não há mensagem para manter em sincronia.
5. **Cada serviço novo tem o próprio registro**, no molde das cobranças: `GC.ouvidoria`, `GC.agendamentos`,
   `GC.creche`, `GC.participacao`. Um arquivo por registro, com `assinar`, `recarregar` e a chave
   `gc.<registro>.<cidade>`.
6. **A ouvidoria é respondida pela secretaria, nunca sozinha.** Ela segue a regra das cobranças: nada responde por
   conta própria. Sem painel aberto (presença em `gc.presenca.<cidade>.painel`), a manifestação só anda de
   "recebida" para "na secretaria". Com `?simular=1` no portal, a secretaria simulada responde, para a demonstração
   de uma aba só.
7. **Transparência lê a mesma fonte do painel.** "Para onde vai o dinheiro do meu bairro" lê `GC.orcamento.resumo()`
   (hoje lê `GC.gestao.orcamento()`; pela spec de contratos e orçamento passa a ler `GC.orcamento.execucao()`, e
   `GC.gestao.orcamento()` vira adaptador com o mesmo formato), e "Obras do bairro" lê `GC.obras.resumo()` e `GC.entregas` com
   `{ publico: true }`. Nada de número escrito só para o portal. Um adaptador `GC.transparenciaCidadao(bairroId)`
   isola o portal dessas funções (ver "Dependência").
8. **Agendar mexe só em contagens no painel.** O painel vê "12 agendados hoje pelo portal" no popup da UBS ou do
   CRAS, nunca a lista com nomes. A lista nominal fica com a unidade (fora do protótipo).
9. **Votação: uma conta, um voto por ciclo.** Vale a conta deste aparelho. A spec diz com todas as letras que isso
   não resiste a fraude: num sistema real o voto pede a conta verificada.
10. **Comentário do morador não é público.** Na consulta pública e na ouvidoria, o texto vai só à secretaria. O
    portal publica números agregados ("312 votos · Iluminação da Praça liderando com 41%").

## Dependência: contratos e orçamento

Em paralelo, a frente "contratos e orçamento" do painel vai mexer na fonte de orçamento em `js/data-gestao.js`
(`GC.gestao.orcamento()`, `GC.gestao.contratos()`). O portal **lê essa mesma fonte** e não guarda cópia.

- Toda leitura do portal passa por `GC.transparenciaCidadao(bairroId)` em `js/transparencia-cidadao.js`. Se a forma
  dos dados mudar, muda só o adaptador.
- O teste `tests/transparencia-cidadao.test.js` confere que o total do bairro no portal bate com
  `GC.orcamento.resumo()` e o da cidade com `GC.gestao.orcamento()`. Se a outra frente mudar a fonte, o teste avisa.
- Se a outra frente criar contratos por obra (empresa, valor, aditivos), a ficha da obra no portal mostra o contrato
  na fase 2. Até lá, mostra o que `GC.obras` já tem: empresa, valor contratado, valor pago, avanço, previsão.
- A fase 1 da transparência só começa depois de a outra frente fechar a forma de `GC.gestao.orcamento()`, ou
  combina com ela o que o adaptador pode ler.

## Modelo de dados

### Conta (`js/conta-cidadao.js`, só neste aparelho)

```js
// gc.contaCidadao.<cidade>
{ atual: 'cid-ana',
  contas: { 'cid-ana': { id, nome, bairroId, criadaEm, ultimaEntrada, demonstracao: true,
    lidas: ['ped:2026-004812:em_campo', 'ouv:OUV-2026-000031:respondida'],   // avisos já vistos
    inscricao: { canais: ['sms'], bairros: ['vila_nova'], temas: ['defesa_civil', 'coleta'] } } } }  // fase 3
```

`GC.contaCidadao`: `entrar(id)`, `criarTeste({ nome, bairroId })`, `sair()`, `atual()`, `marcarLida(chave)`,
`apagarMeusDados()` (apaga a conta e tira o `contaId` dos registros deste aparelho que são só dele).
Pessoas fictícias em `js/data-cidadaos.js`: quatro moradores de bairros diferentes, cada um com um imóvel de IPTU
de demonstração e, uma delas, com uma criança na idade de creche (só a faixa: berçário, maternal I ou II).

Ao entrar, os pedidos deste aparelho (`meu: true`) passam a ser da conta (`contaId`). O registro de pedidos ganha
só esse campo.

### Ouvidoria (`js/ouvidoria.js`, compartilhado com o painel)

```js
// gc.ouvidoria.<cidade>
{ protocolo: 'OUV-2026-000031', tipo: 'elogio' | 'reclamacao' | 'sugestao' | 'informacao',
  area: 'saude', unidadeId: 'ubs-centro' | null, bairroId, assunto, texto,   // texto até 1.000 caracteres
  contaId: 'cid-ana' | null, identificada: true,                               // null = anônima, sem acompanhamento
  criadaEm, prazoEm, prorrogadaEm, motivoProrrogacao,
  situacao: 'recebida' | 'na_secretaria' | 'respondida' | 'encerrada',
  historico: [{ t, situacao, texto, quem: { cargo, area } }],                  // quem responde aparece pelo cargo
  resposta: { texto, em, quem: { cargo, area } }, avaliacao: { nota, resolvido, em } }
```

- Prazo de resposta: 30 dias, prorrogável uma vez por mais 30 com motivo (Lei 13.460, art. 16). A constante
  `GC.PRAZO_OUVIDORIA_DIAS` mora em `js/prazos.js`, com os outros prazos de resposta. Na demonstração, o tempo anda
  comprimido como nos pedidos.
- Reclamação de algo no lugar (buraco, poste) não entra na ouvidoria: o formulário oferece "Isto é um reparo?
  Peça aqui" e leva a `#/pedir/<tipo>`.
- Denúncia (corrupção, assédio) fica fora: o formulário mostra o canal da Controladoria e não guarda nada.

### Agendamentos (`js/agendamentos.js`, compartilhado, fase 2)

```js
// gc.agendamentos.<cidade>
{ id, protocolo: 'AG-2026-000210', servico: 'ubs_consulta' | 'cras_atendimento',
  unidadeId, dia: 'aaaa-mm-dd', horario: '09:30', contaId,
  situacao: 'marcado' | 'cancelado' | 'realizado' | 'faltou', criadoEm, canceladoEm }
```

Vagas por unidade e dia em `js/data-servicos-cidadao.js` (capacidade fixa por turno). `GC.vagasAgenda(unidade, dia)`
= capacidade menos os marcados. As UBS vêm das farmácias de `js/data-medicamentos.js` e os CRAS de
`js/data-predios.js`, pelo id. Uma conta tem no máximo um agendamento aberto por serviço.

### Fila da creche (`js/creche.js`, compartilhado, fase 2)

```js
// gc.creche.<cidade>
{ id, protocolo: 'CR-2026-000045', contaId, faixa: 'bercario' | 'maternal1' | 'maternal2',
  bairroId, cmeis: ['cmei-vila-nova', …],        // até 3, em ordem de preferência
  criadaEm, situacao: 'na_fila' | 'vaga_oferecida' | 'matriculada' | 'desistiu' }
```

Sem nome nem data de nascimento da criança: a faixa basta para a fila. A posição mostrada é a fila do CMEI em
`GC.educacao.resumo()` mais as inscrições do portal feitas antes. **As inscrições do portal não mudam o `fila` do
CMEI no painel** (ver "Dúvidas abertas").

### IPTU (sem registro, fase 2)

`GC.iptuDemo(contaId)` lê o imóvel fictício da pessoa em `js/data-cidadaos.js`: inscrição `DEMO-…`, endereço
genérico ("Rua fictícia, 100"), valor do ano, cotas pagas e a vencer. A 2ª via abre uma página para imprimir com a
marca d'água "DEMONSTRAÇÃO · SEM VALOR" e a linha digitável toda em zeros. Nada de botão "pagar".

### Participação (`js/participacao.js`, compartilhado, fase 3)

```js
// gc.participacao.<cidade>   (padrão de fábrica em js/data-participacao.js; o registro guarda criados e votos)
{ ciclos: [{ id, tipo: 'prioridades' | 'consulta', titulo, texto, bairroId | null, area | null,
    abreEm, fechaEm, maxEscolhas: 3,
    opcoes: [{ id, titulo, area, estimativaMi }],                  // prioridades
    perguntas: [{ id, texto, alternativas: [...] }] }],             // consulta
  votos: [{ cicloId, contaId, escolhas: [...], respostas: {…}, comentario, em }] }
```

`GC.resultadoParticipacao(cicloId)` devolve só contagens e percentuais. O comentário sai só para o painel, sem
`contaId`.

## Seções e rotas novas

A página continua uma só. Ordem proposta, com o que entra em cada fase:

| Seção | Rota | Conteúdo | Fase |
|---|---|---|---|
| Topo | `#/entrar`, `#/conta` | Botão "Entrar" ou o nome da pessoa com o número de avisos não lidos | 1 |
| `#sec-bairro` | `#/bairro` | Ganha a linha "Dinheiro e obras do bairro" que rola até a transparência | 1 |
| `#sec-servicos` | `#/servicos` | "Pedir um reparo" (como hoje) + "Outros serviços" (agendar, creche, IPTU, ouvidoria) + "Ver todos os serviços" | 1 (ouvidoria), 2 (o resto) |
| `#sec-transparencia` | `#/transparencia` | Dinheiro do bairro e obras do bairro | 1 |
| `#sec-participar` | `#/participar` | Votações e consultas abertas, resultados das encerradas | 3 |
| `#sec-agenda` | `#/agenda` | Eventos dos próximos 30 dias | 2 |
| `#sec-avisos`, `#sec-epoca`, `#sec-numeros`, `#sec-atendimento` | (as de hoje) | O atendimento ganha o botão "Ouvidoria: elogio, reclamação, sugestão" | 1 |

Fluxos na folha `#p-folha` (cada um com a sua seção dentro da folha, no molde de `#aba-pedidos`):

- `#/entrar`: escolher a pessoa da demonstração ou criar uma conta de teste.
- `#/conta`: Minha conta, com "Avisos para você", "Meus pedidos", "Minhas manifestações" e, a partir da fase 2,
  "Meus agendamentos" e "Creche". No pé, "Sair" e "Apagar meus dados deste aparelho".
- `#/ouvidoria[/<tipo>]`: formulário em dois passos (sobre o quê → o que aconteceu), com "Quero ficar anônimo"
  (sem acompanhamento) e o aviso de que a resposta vem da secretaria em até 30 dias.
  `#/ouvidoria/<protocolo>`: a situação, a linha do tempo, a resposta e a avaliação da resposta.
- `#/transparencia/obra/<id>`: ficha pública da obra (avanço, previsão, valor contratado e pago, empresa,
  situação pública pelo `GC.entregas.rotulo(e, { publico: true })`, "Ver no mapa").
- Fase 2: `#/servicos/todos` e `#/servicos/<id>` (carta de serviços), `#/agendar[/<servico>[/<unidade>]]`,
  `#/agendamentos/<protocolo>`, `#/creche`, `#/iptu`.
- Fase 3: `#/participar/<ciclo>` (votar ou responder), `#/avisos-celular` (inscrição em SMS e WhatsApp).

### Transparência: o que aparece

"Para onde vai o dinheiro do Vila Nova", número primeiro, com comparação:

> R$ 1.240 por morador neste ano, 18% acima da média da cidade. Quase metade vai para a Saúde (Hospital Municipal).

- Uma barra por secretaria (R$ por morador no bairro × média da cidade), com a faixa de `GC.orcamento.faixa`.
- "O que é da cidade toda": a parte que não dá para pôr num bairro (sede, folha da administração), para o morador
  não achar que o bairro recebe só aquilo.
- A cidade: previsto, empenhado e pago no ano, de `GC.gestao.orcamento()`.
- Obras do bairro: cartões com avanço e previsão, ordenados por previsão; o selo usa só os rótulos públicos
  (Entregue, No prazo, Atrasada, Parada). `em_risco` aparece como "No prazo", como no widget público de entregas.
- Fonte e data em toda tela ("Dados da Secretaria de Fazenda, atualizados em 05/11/2026").
- **Não aparece:** "obra paga à frente" do `GC.orcamento.resumo().pagoAFrente` (ver "Dúvidas abertas").

### Carta de serviços (fase 2)

`GC.CARTA_SERVICOS` em `js/data-servicos-cidadao.js`, no formato da Lei 13.460 (art. 7): o que é, quem pode pedir,
documentos, prazo, custo, onde e como, e a ação no portal quando houver (`acao: '#/agendar/ubs_consulta'`).
Uns 15 serviços. `GC.SERVICOS_CIDADAO` continua (a busca usa) e `GC.buscaCidadao` passa a achar a carta também.

### Agenda de eventos (fase 2)

`GC.eventosPublicos({ dias: 30 })` em `js/transparencia-cidadao.js`, a partir de `GC.eventos.resumo()`: nome, tipo,
data, horário, local (nome e bairro) e uma dica por tipo ("Haverá ônibus extra; evite ir de carro"). As frentes
de operação (SAMU de prontidão, efetivo de segurança, prontidão por secretaria) são internas e não aparecem.

## O que chega ao painel

| Do portal | No painel | Fase |
|---|---|---|
| Manifestação da ouvidoria | Tipo `ouvidoria` na caixa do secretário (`js/caixa-entrada.js`): nova, vence em 5 dias, vencida. Tela `#/ouvidoria[/<protocolo>]` em `js/tela-ouvidoria.js` + `css/ouvidoria.css` (menu ⋯), com filtros no endereço como a de cobranças. Responder, prorrogar (com motivo) e passar a outra pasta. | 1 |
| Elogio | Na mesma tela, com "Agradecer" (resposta curta pronta). O secretário pode levar o elogio à equipe pelo `reconhecimento` das ações do prefeito, se fizer sentido para a ocorrência ligada | 1 |
| Avaliação da resposta | Na manifestação e na contagem da tela ("4,2 de 5 · 18 respostas avaliadas"). Não entra na satisfação geral | 1 |
| Agendamentos | Contagem por unidade e dia no popup da UBS (camada Farmácias) e do CRAS (camada Prédios públicos): "12 agendados hoje pelo portal · 3 faltas na semana" | 2 |
| Inscrições na creche | Contagem por CMEI no popup da escola: "7 inscrições pelo portal", ao lado da fila oficial | 2 |
| Resultado da votação e da consulta | Seção `participacao` (id fixo) no relatório de bairro, e tela `#/participacao` para o gestor geral abrir, encerrar e ler os comentários | 3 |
| Inscritos em avisos | No comunicado do gabinete de crise: "vai a 214 inscritos no bairro (simulado)", ao lado da versão curta do SMS | 3 |

Permissões novas no catálogo `GC.PERMISSOES` (`js/permissoes.js`):

- `ouvidoria.ver` (gestor geral `cidade`, secretário e diretor `pasta`), `ouvidoria.responder` (secretário `pasta`;
  gestor geral `cidade` só para passar de pasta), `ouvidoria.prorrogar` (secretário `pasta`).
- `participacao.gerir` (gestor geral, `cidade`), fase 3.
- Atalho `GC.podeNaOuvidoria(acao, m)` em `js/perfil.js`. O cidadão continua sem permissão nenhuma no painel.

Auditoria (`GC.ACOES_AUDITORIA`): `ouvidoria_responder`, `ouvidoria_prorrogar`, `ouvidoria_encaminhar`,
`participacao_criar`, `participacao_encerrar`, com `ref: { tipo: 'ouvidoria', id }` para o link da tela de auditoria.
Os gestos do painel passam por `app.comDesfazer` (o registro novo entra em `registros()` de `js/app/desfazer.js`).
Os gestos do morador não vão à auditoria do painel: são do portal.

Gestão: os widgets "Voz do cidadão" e "Resposta ao cidadão" (`GC.gestao.vozCidadao`, `respostaCidadao`) continuam
com os números de hoje. Somar as manifestações reais neles fica fora desta spec.

## Privacidade (LGPD)

- **Mínimo necessário.** Conta com nome e bairro; creche com faixa etária, sem nome nem nascimento; agendamento com
  unidade e horário; ouvidoria com o texto que a pessoa escreveu. Sem CPF, telefone real, e-mail, endereço ou
  geolocalização guardada (a localização do aparelho serve só para sugerir o bairro, como hoje).
- **Pseudônimo no que é compartilhado.** O painel vê `contaId`, nunca o nome. Na ouvidoria identificada aparece
  "Manifestação identificada (sigilo da ouvidoria)": a identidade fica com a ouvidoria (Lei 13.460, art. 10, § 7º).
  No protótipo, isso quer dizer que o nome não sai do aparelho.
- **Anônimo é escolha do morador.** Sem conta ou marcando "Quero ficar anônimo", a manifestação vai sem `contaId` e
  sem acompanhamento além do protocolo.
- **Aviso no formulário,** em linguagem simples, antes de enviar: o que guardamos, quem vê e por quanto tempo. Um
  texto por serviço, com link para `privacidade.html` (que ganha uma seção do portal).
- **Apagar.** "Apagar meus dados deste aparelho" apaga a conta e tira o `contaId` dos registros compartilhados; o que
  já foi feito fica anônimo (o agendamento conta como vaga ocupada até o dia, o voto continua no total).
- **Nada de pessoa no mapa nem no painel agregado.** Contagens por unidade e por bairro, nunca por pessoa; nunca
  `data-destaque` para o ponto de um morador; comentário de consulta sem `contaId`.
- **Avisos por SMS e WhatsApp são simulados.** Nenhum número real é pedido: a conta tem um número fictício
  mascarado, e "Mensagens que você receberia" mostra no portal o que seria enviado.
- **Retenção.** Cada registro guarda no máximo o ano corrente e o anterior; fotos seguem o limite dos pedidos.

## Celular e acessibilidade

- Mobile primeiro, uma coluna até 720 px, alvos de toque de 44 px, sem rolagem lateral. Os fluxos ocupam a folha
  inteira no celular.
- Cada rota foca o título (`focarTitulo`, como hoje) e anuncia em `#p-anuncio`. Erros de formulário com
  `role="alert"` ao lado do campo, rótulos visíveis, nada só por cor (situação sempre com texto).
- Gráficos da transparência têm a tabela equivalente ("Ver em tabela") e o número escrito na barra.
- Horários de agendamento como grupo de botões de rádio (`role="radiogroup"`); o teclado anda pelas setas.
- Movimento só pelo `js/portal-movimento.js`, que já respeita `prefers-reduced-motion`.
- Leitura fácil: frases curtas, nenhuma sigla sem explicação na primeira vez (UBS, CRAS, CMEI, IPTU).
- Funciona sem `localStorage` (modo privado): a conta vale só nesta visita e o portal avisa.

## Maia do portal

- **Fase 1:** a Maia reconhece manifestação ("quero reclamar do atendimento", "quero elogiar") e oferece o link da
  ouvidoria. Hoje "reclama" cai em `pedido`: sem tipo de reparo, passa a ser `ouvidoria`. Uma lista em
  `GC.PALAVRAS_OUVIDORIA_MAIA`.
- **Fase 3:** intenções `agendar`, `creche`, `obra` ("como está a obra da escola?") e `dinheiro` ("quanto a
  Prefeitura gasta no meu bairro?"), respondidas pelas mesmas funções das seções. A Maia não marca nem vota
  sozinha: ela leva ao formulário já preenchido.

## Testes

- `tests/conta-cidadao.test.js`: entrar, criar conta de teste, sair; pedidos `meu: true` passam à conta ao entrar;
  `apagarMeusDados` tira o `contaId` dos registros; `GC.notificacoesCidadao` acha mudança de situação de pedido e
  de ouvidoria e respeita as lidas; sem `localStorage`, tudo na memória.
- `tests/ouvidoria.test.js`: protocolo único e crescente; anônima sem `contaId`; prazo de 30 dias e uma prorrogação
  só, com motivo; nada responde sozinho sem `?simular=1`; passar de pasta muda `area` e reinicia "na secretaria";
  avaliação só depois de respondida e uma por manifestação; caixa do secretário com o tipo `ouvidoria` só da pasta;
  `GC.podeNaOuvidoria` por perfil; duas abas pelo `storage`.
- `tests/transparencia-cidadao.test.js`: o total do bairro bate com `GC.orcamento.resumo()` e o da cidade com
  `GC.gestao.orcamento()`; nenhuma obra sai como `em_risco`; `pagoAFrente` não aparece; eventos sem frentes.
- `tests/portal-privacidade.test.js`: nenhum registro compartilhado tem nome, telefone ou e-mail; o HTML das seções
  novas não tem `data-camada`, `data-destaque` nem emoji.
- Fase 2: `tests/agendamentos.test.js` (vagas, um aberto por serviço, cancelar libera vaga, contagem por unidade) e
  `tests/creche.test.js` (até 3 CMEIs, posição, fila oficial sem mudança).
- Fase 3: `tests/participacao.test.js` (um voto por conta e ciclo, ciclo fechado não aceita, resultado só com
  contagens, comentário sem `contaId`, seção `participacao` no relatório de bairro, que entra na lista de
  `tests/relatorios-personalizar.test.js`).
- `tests/permissoes.test.js`: chaves novas sem mexer nos atalhos antigos. `tests/icones.test.js` cobra os ícones
  novos. `tests/portal-maia.test.js`: a intenção `ouvidoria`.

## Fases

**Fase 1: conta, ouvidoria e transparência (demonstrável em 5 minutos)**
- Conta simulada, Minha conta (avisos para você, meus pedidos, minhas manifestações), "Apagar meus dados".
- Ouvidoria de ponta a ponta: portal → caixa do secretário → resposta → aviso no portal → avaliação.
- Seção `#sec-transparencia` com o dinheiro do bairro e as obras do bairro (leitura, sem registro).
- Maia leva "reclamação" à ouvidoria.
- Roteiro da demo: a Ana (Vila Nova) entra e vê "Seu pedido de buraco está em campo"; abre "Dinheiro e obras do
  bairro"; reclama da espera na UBS; no painel ao lado, o secretário de Saúde vê a manifestação na caixa e
  responde; no portal, o aviso "A Secretaria de Saúde respondeu" aparece e a Ana avalia.

**Fase 2: serviços**
- Carta de serviços e busca, agendamento na UBS e no CRAS, fila da creche, 2ª via do IPTU de demonstração.
- Agenda de eventos.
- Contagens no popup das unidades no painel. Contrato na ficha da obra, se a frente de contratos já tiver entregue.

**Fase 3: participação e avisos no celular**
- Votação de prioridades do bairro e consulta pública; tela `#/participacao` no painel; seção no relatório de bairro.
- Inscrição em avisos por SMS e WhatsApp (simulada) e "Mensagens que você receberia"; contagem de inscritos no
  comunicado do gabinete.
- Maia com as intenções novas.

## Fora desta spec

- Login real (gov.br ou outro), CPF, verificação de identidade, voto à prova de fraude.
- Pagamento de verdade (IPTU, taxas), parcelamento, certidões.
- Matrícula escolar completa e convocação da creche pelo painel.
- Envio real de SMS, WhatsApp, e-mail ou notificação do navegador.
- Denúncia (fica com a Controladoria) e pedido formal da Lei de Acesso à Informação (e-SIC).
- Widgets públicos novos no `embed.html` (transparência, agenda), que podem vir depois pelo `GC.conteudoPublico`.
- Somar as manifestações reais nos widgets "Voz do cidadão" e "Resposta ao cidadão".
- Mais de um bairro por conta.

## Dúvidas abertas

1. **Obra paga à frente.** É dado público (valor pago e avanço), mas o painel trata como sinal de alerta. Mostrar
   no portal como "pago: 70% · feito: 45%" sem rótulo, ou deixar de fora? A spec deixa de fora.
2. **Ouvidoria anônima.** A spec aceita anônima sem acompanhamento. A Prefeitura quer exigir identificação (com
   sigilo), como pede a Lei 13.460?
3. ~~Quem responde a ouvidoria.~~ **Decidido (18/11):** a secretaria responde, como a spec propõe. Não há ouvidor
   próprio nem perfil de triagem.
4. **Fila da creche.** As inscrições do portal devem somar no `fila` do CMEI que o painel e o indicador usam? A spec
   mantém separadas para não mudar números do painel.
5. **2ª via do IPTU.** Mesmo com marca d'água e código zerado, a Prefeitura quer mostrar um boleto na demo, ou só a
   tela de cotas?
6. **Ordem das fases.** A transparência depende da frente de contratos e orçamento; se ela atrasar, a fase 1 sai só
   com conta e ouvidoria, e a transparência vai para a fase 2?

## Arquivos compartilhados que esta frente toca

- `cidadao.html`: seções novas, tags de script e de CSS (inclui carregar `js/data-gestao.js`,
  `js/data-orcamento.js`, `js/data-entregas.js` e, na fase 2, `js/data-eventos.js`, que o portal ainda não carrega).
- `js/portal-cidadao.js` (`SECOES`, `desenhar`, rotas da folha) e `js/tela-cidadao.js` (busca e FAQ).
- `css/cidadao.css` (só o necessário; o resto em `css/cidadao-conta.css`, `css/cidadao-servicos.css`).
- `js/pedidos.js` (campo `contaId`) e `js/portal-maia.js` (intenção `ouvidoria`).
- `js/prazos.js` (`GC.PRAZO_OUVIDORIA_DIAS`), `js/permissoes.js` e `js/perfil.js` (chaves e atalho),
  `js/caixa-entrada.js` (tipo `ouvidoria`), `js/auditoria.js` (ações novas), `js/app/desfazer.js` (registro novo),
  `js/app/telas.js` (rota `#/ouvidoria` e ações), `index.html` (tags da tela da ouvidoria).
- Só leitura, dono é outra frente: `js/data-gestao.js` e `js/data-orcamento.js` (contratos e orçamento).
- Fase 2: `js/mapa/camada-medicamentos.js` e `js/mapa/camada-predios.js` (contagem no popup), `js/mapa/camada-educacao.js`
  (inscrições da creche). Fase 3: `js/relatorios.js` (seção `participacao`),
  `js/crise.js` ou a tela da sala (inscritos no comunicado).
