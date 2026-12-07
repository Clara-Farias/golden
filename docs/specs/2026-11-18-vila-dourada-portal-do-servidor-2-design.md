# Portal do servidor, segunda leva (campo e vida funcional)

Data: 18/11/2026 · Fases 1 (campo na demanda), 2 (mural e "Eu" só de leitura) e 3 (pedidos ao RH e escala no painel) feitas; fases 4 e 5 por fazer. Na fase 3, a declaração abre como página para imprimir ou salvar em PDF (o portal do servidor não carrega o jsPDF do painel). Continua `docs/specs/2026-11-17-vila-dourada-portal-do-servidor-design.md`
(fases 1 e 2 feitas). A fase 3 de lá ("campo, opcional") foi absorvida por esta spec e revista: ver "Fase 1" e
"Fase 5".

## Problema

O pedido veio da direção: o portal do servidor precisa ser mais robusto e fazer mais coisas. Hoje ele faz bem uma
coisa: mostra o que foi passado à pessoa e deixa ela responder. Faltam dois lados.

**O trabalho de campo não deixa rastro.** O encarregado da turma de manutenção conclui "Trocar a tampa do bueiro"
escrevendo uma frase. O secretário não sabe se a equipe esteve no lugar, não vê o antes e o depois, e não sabe se o
serviço seguiu o procedimento (isolar a área, conferir a tampa). A evidência de hoje é texto livre: "foto no grupo da
equipe" é o exemplo que o próprio formulário sugere.

**A vida funcional mora fora do portal.** Contracheque, férias, banco de horas, escala de plantão, comunicados da
Prefeitura e pedidos ao RH são o que um servidor mais procura num portal, e nada disso existe. Sem isso, o portal é
uma lista de tarefas que a pessoa só abre quando alguém cobra.

## O que já existe

- `servidor.html` + `js/servidor/app.js` + `css/servidor.css` (classes `sv-`). Rotas `#/` (Minha fila),
  `#/demandas[/<id>]`, `#/sala/<gid>[/q-<id> | /t-<id>]` e `#/conta`. Barra de abas embaixo no celular (Fila,
  Demandas, Conta). Sem store, sem MapLibre.
- `js/servidor-fila.js`: `GC.filaDoServidor`, `GC.tipoNaFila`, `GC.TIPOS_FILA_SERVIDOR` (nove tipos, em ordem),
  `GC.salasDoServidor`, `GC.questoesParaServidor`.
- `js/servidor/maia.js`: Maia roteirizada, quatro pedidos (`GC.ACOES_MAIA_SERVIDOR`), rascunho da notícia.
- Demandas em `js/tarefas.js` (`gc.tarefas.<cidade>`): `passar`, `iniciar`, `concluir(id, evidencia)` (só texto),
  `atualizar`, `duvidar`, `esclarecer`, `pedirAtualizacao`, `cobrar`, `responder`, `remarcar`, `cancelar`. A demanda
  já tem `local: { texto, bairroId }` e pode estar ligada a um alerta (`contexto.tipo === 'alerta'`), de onde o portal
  tira as coordenadas (`ondeDe` em `js/servidor/app.js`) e o link "Como chegar".
- 21 servidores fictícios em `js/data-usuarios.js` (três por pasta, `unidade`, `equipeId` quando é de campo) e 21
  equipes em `js/data-equipes.js`.
- Perfil `servidor` (visão `pessoal`) em `js/permissoes.js`: `tarefa.fazer` e as chaves da sala com alcance
  `delegadas`, mais `aparencia.pessoal`.
- Fotos reduzidas no navegador: `GC.reduzirFotoPedido` (`js/portal-pedidos.js`, lado maior 640 px, JPEG).
- Mapa fora do painel: `js/mapa-cidadao.js` (MapLibre 5.24.0, fundo liso, `ML.limites`).

## Decisões

1. **O campo entra pela demanda, não pela ocorrência.** O portal não carrega a store e as ocorrências novas da
   simulação vivem na aba do painel. Para levar um alerta ao campo, o secretário passa uma demanda ligada ao alerta
   (já existe). Chegar e resolver a ocorrência pelo portal (o que a spec anterior chamava de fase 3) fica para a
   fase 5, opcional.
2. **Nada trava o serviço.** Checklist e fotos orientam e ficam registrados, mas a pessoa pode concluir sem eles:
   o portal pergunta "Concluir mesmo assim?" e pede um motivo. O painel mostra "Concluída com pendência". No campo
   falta sinal, a câmera quebra, o morador não deixa fotografar; travar a conclusão só empurraria a mentira para o
   texto.
3. **Dados pessoais e salariais são fictícios, gerados a partir do id da pessoa, e só o próprio servidor vê.**
   Eles moram num arquivo que o painel e o portal do cidadão não carregam (`js/data-funcional.js`). O RH vê o pedido,
   nunca o contracheque. A chefia vê férias marcadas e escala (precisa para planejar), não vê salário nem
   lançamentos do banco de horas.
4. **Comunicados saem do painel.** O gestor geral publica para todos ou para algumas pastas; o secretário publica só
   para a pasta dele. O portal recebe, a pessoa lê e, quando o comunicado pede, dá ciência.
5. **Pedido ao RH tem dois caminhos.** Férias e folga do banco de horas passam primeiro pela chefia (secretário da
   pasta) e depois pelo RH. Declaração, atualização de cadastro e dúvida sobre o contracheque vão direto ao RH. "RH"
   é quem tem a permissão nova `rh.atender` (de fábrica, o gestor geral). Ver "Dúvidas abertas".
6. **"Sem sinal" é simulado e honesto.** O portal guarda os gestos numa fila do aparelho e envia quando o sinal volta.
   Como o protótipo é um navegador só, a falta de sinal vem de `navigator.onLine` ou do botão "Simular sem sinal" da
   demonstração.
7. **A barra de baixo continua com quatro abas**: Fila, Demandas, Mural, Eu. "Eu" junta conta, contracheque, férias,
   horas, escala, treinamentos e pedidos ao RH. A rota do dia abre a partir da Fila e das Demandas.

## Modelo de dados

### Campo na demanda (`js/tarefas.js`)

A demanda ganha um bloco `campo`, criado no primeiro gesto de campo:

```js
t.campo = {
  checklistId: 'bueiro',                 // de GC.CHECKLISTS_CAMPO; fixado no primeiro gesto (mudar o catálogo não mexe)
  checkins: [{ t, quem, lat, lng, precisaoM, distanciaM, modo: 'gps' | 'simulado' | 'manual', saidaEm }],
  fotos: [{ id, momento: 'antes' | 'durante' | 'depois', t, quem, legenda }],   // a imagem mora em GC.fotosCampo
  itens: { <itemId>: { feito: true, t, quem } },
  pendencia: null | { itens: [ids], motivo, t },   // gravada ao concluir sem o que o checklist pede
  offline: [{ gesto, feitoEm, enviadoEm }],         // o que chegou pela fila do aparelho (ver "Sem sinal")
}
```

Gestos novos no registro (mesmo molde dos outros: relê, muda, grava, emite):

- `chegar(id, { lat, lng, precisaoM, modo }, quem)`: check-in. Calcula `distanciaM` até o ponto da demanda
  (`GC.pontoDaDemanda(t)`, o mesmo cálculo do `ondeDe` de hoje, movido para `js/tarefas.js`). Começa a demanda se
  ela estava "A fazer". Pode haver mais de um (a equipe volta no dia seguinte).
- `sair(id, quem)`: marca `saidaEm` no último check-in. Opcional; concluir também marca.
- `anexarFoto(id, { fotoId, momento, legenda }, quem)` e `tirarFoto(id, fotoId, quem)` (só quem anexou, só com a
  demanda aberta).
- `marcarItem(id, itemId, feito, quem)`.
- `concluir(id, evidencia, quem, { motivoPendencia })`: quando o checklist tem item obrigatório sem marcar (ou foto
  exigida faltando) e não veio `motivoPendencia`, devolve `{ ok: false, motivo: 'pendencia_campo', faltam: [...] }`.
  Com o motivo, conclui e grava `campo.pendencia`. Sem bloco `campo` (demanda de escritório), nada muda.

Nenhum gesto de campo muda prazo. Todos entram no `historico` com `tipo: 'campo'` (check-in, foto, conclusão com
pendência; marcar item não polui o histórico).

### Fotos (`js/fotos-campo.js`, novo)

`GC.fotosCampo` guarda as imagens fora do registro das demandas, em `gc.fotos.<cidade>` (uma chave por foto:
`gc.fotos.<cidade>.<id>`), para o registro das demandas continuar leve e o evento `storage` não carregar imagem.

- `guardar(dataUrl) → id | null`, `ler(id)`, `remover(id)`.
- Teto: 4 fotos por momento por demanda e 120 fotos por cidade. Passou do teto da cidade, apaga as mais antigas de
  demandas fechadas há mais de 30 dias. Se o navegador recusar (`QuotaExceededError`), devolve null e o portal
  diz "Não coube no aparelho. Tente uma foto só, ou conclua com o motivo.".
- `GC.reduzirFoto(arquivo, { lado = 640 })` mora aqui; `GC.reduzirFotoPedido` (portal do cidadão) passa a chamar a
  mesma função (uma linha em `js/portal-pedidos.js`).

### Checklists (`js/checklists-campo.js`, novo)

```js
GC.CHECKLISTS_CAMPO = {
  bueiro: { area: 'infraestrutura', nome: 'Bueiro e tampa', tiposOcorrencia: ['bueiro'], palavras: ['bueiro', 'tampa', 'boca de lobo'],
    itens: [
      { id: 'isolar', texto: 'Isolar a área com cone ou fita', obrigatorio: true },
      { id: 'foto_antes', texto: 'Foto de antes', exige: 'foto_antes', obrigatorio: true },
      { id: 'medida', texto: 'Conferir a medida da tampa' },
      { id: 'foto_depois', texto: 'Foto de depois', exige: 'foto_depois', obrigatorio: true },
      { id: 'liberar', texto: 'Liberar a via e recolher a sinalização', obrigatorio: true },
    ] },
  // ... um ou dois por pasta (buraco, poste apagado, vistoria de encosta, abrigo, visita domiciliar, foco de dengue,
  // ronda, semáforo, entulho, varrição) e um genérico por pasta (`<area>_geral`: chegar, foto de antes, foto de depois).
};
```

- `GC.checklistDaDemanda(t)` escolhe nesta ordem: `t.checklistId` (escolhido por quem passou) → tipo da ocorrência
  do alerta ligado → palavras no texto da demanda → o genérico da pasta → nenhum (demanda de escritório, sem campo).
- Item com `exige` se marca sozinho quando a foto ou o check-in existem (a pessoa não marca "foto de antes" à mão).
- No painel, o formulário "Passar demanda" (`js/tarefas-ui.js`) ganha o campo opcional "Roteiro de campo", com a
  sugestão de `GC.checklistDaDemanda` já escolhida e "Sem roteiro (trabalho de escritório)".

### Comunicados (`js/comunicados.js`, novo)

Registro `GC.comunicados` em `gc.comunicados.<cidade>`, no molde dos pedidos de ajuda:

```js
{ id, titulo, texto, categoria: 'aviso' | 'seguranca' | 'rh' | 'evento' | 'escala',
  publico: { tipo: 'todos' } | { tipo: 'pastas', areas: [...] } | { tipo: 'unidade', area, unidade },
  autor: { id, nome, area }, publicadoEm, validoAte, fixado: bool, pedeCiencia: bool,
  lidos: { <usuarioId>: t }, ciencias: { <usuarioId>: t }, retiradoEm, editadoEm }
```

`publicar`, `editar` (só o texto e a validade; quem já deu ciência é avisado de que mudou e dá ciência de novo),
`retirar`, `marcarLido`, `darCiencia`. `GC.comunicadosPara(usuario)` dá os que valem para a pessoa, fixados primeiro.
`GC.alcanceDoMural(c)` (o nome `GC.alcanceComunicado` já é do comunicado da crise) conta quantos servidores o comunicado alcança (para o "18 de 21 leram"). Comunicados de
exemplo em `js/data-comunicados.js` (recadastramento anual, EPI obrigatório na manutenção, escala do fim de ano,
vacinação de servidores), com datas por `GC.relogio.data`.

### Vida funcional (`js/data-funcional.js`, novo, só no `servidor.html`)

`GC.funcional.de(usuario)` monta, de forma determinística a partir do id (mesma pessoa, mesmos números em qualquer
aba), um retrato fictício:

```js
{ matricula: '2019.0417-3', vinculo: 'Efetivo', admissao, cargaHoraria: 40, regime: 'expediente' | 'plantao_12x36' | 'turno',
  contracheques: [{ mes: 'aaaa-mm', proventos: [{ rubrica, valor }], descontos: [{ rubrica, valor }], liquido }], // 6 meses
  ferias: { periodoAquisitivo: { de, ate }, saldoDias, marcadas: [{ de, ate, situacao }] },
  horas: { saldoMin, lancamentos: [{ dia, minutos, motivo }] },   // 60 dias
  escala: { padrao, dias: [{ dia, tipo: 'expediente' | 'plantao' | 'sobreaviso' | 'folga' | 'ferias', inicio, fim }] },
  treinamentos: [{ id, situacao: 'feito' | 'vence' | 'vencido' | 'pendente', feitoEm, venceEm }] }
```

- Salário base por cargo numa tabela do próprio arquivo (valores redondos e plausíveis, marcados como fictícios).
  Rubricas com nome genérico ("Vencimento", "Adicional de insalubridade", "Previdência municipal", "Imposto de
  renda", "Vale-alimentação"); nada de alíquota real.
- Regime pela unidade: SAMU, Guarda e Defesa Civil em plantão 12x36; coleta em turno; o resto em expediente com
  sobreaviso para quem é de campo.
- O que a pessoa muda (férias marcadas, folgas aprovadas) não fica aqui: vem de `GC.pedidosRH` e se sobrepõe ao
  retrato na hora da leitura (`GC.funcional.comPedidos(retrato, pedidos)`).
- Toda tela que mostra esses dados leva a faixa "Dados fictícios de demonstração".

### Pedidos ao RH (`js/pedidos-rh.js`, novo)

Registro `GC.pedidosRH` em `gc.pedidosRH.<cidade>`:

```js
{ id, protocolo: 'RH-2026-0042', tipo, usuarioId, area, criadoEm, dados, situacao, historico: [{ t, quem, texto, tipo }] }
```

| Tipo | Dados | Caminho |
|---|---|---|
| `ferias` | `{ de, ate }` (até 3 períodos, mínimo de 5 dias, dentro do saldo) | chefia → RH |
| `folga` | `{ dia, minutos }` (dentro do saldo do banco de horas) | chefia → RH |
| `declaracao` | `{ modelo: 'vinculo' \| 'rendimentos' }` | RH |
| `cadastro` | `{ campo: 'telefone' \| 'endereco' \| 'conta' \| 'dependentes', texto }` | RH |
| `contracheque` | `{ mes, rubrica, texto }` (a pessoa escolhe a linha que mostra ao RH) | RH |
| `outro` | `{ texto }` | RH |

Situações: `enviado` → `na_chefia` → `no_rh` → `atendido` | `recusado` | `cancelado`. Gestos: `pedir`,
`cancelar` (o próprio, antes de atendido), `decidirChefia(id, 'aprovar' | 'recusar', motivo)`,
`atender(id, { texto, arquivo? })`, `recusar(id, motivo)`. A declaração atendida vira um PDF simples montado na hora
(o mesmo molde dos arquivos da Maia, `GC.relatorioPdf`) com a marca da Prefeitura e o aviso de documento fictício.
No campo `conta` do cadastro a pessoa escreve só "quero mudar a conta"; o portal nunca pede número de conta.

### Treinamentos (`js/data-treinamentos.js`, novo)

Catálogo fictício: obrigatórios para todos (proteção de dados pessoais, atendimento ao público), por pasta (primeiros
socorros na Saúde e na Educação, trabalho em altura para eletricista, direção defensiva para quem dirige) e turmas
abertas com vagas. Inscrição pelo registro `gc.treinamentos.<cidade>` (`inscrever`, `desistir`). A situação de cada
obrigatório vem do retrato funcional.

### Fila do aparelho (`js/servidor/fila-local.js`, novo)

`gc.servidorPendentes.<cidade>.<usuarioId>`: `[{ id, gesto, args, feitoEm, tentativas, erro }]`. Sem sinal, `agir`,
`agirSala` e os gestos de campo entram aqui em vez de ir ao registro, e a tela mostra o efeito na hora com a marca
"Esperando sinal". Com sinal, envia na ordem pelos mesmos `agir`. Se o registro recusar (a demanda foi cancelada ou
passada a outra pessoa enquanto isso), o item fica "Não enviado", com o motivo e "Descartar". Fotos esperando sinal
contam no teto do aparelho.

## Telas e rotas do portal

Barra de baixo: **Fila · Demandas · Mural · Eu**. No computador, as mesmas quatro no topo.

### Demandas: o campo no detalhe (`#/demandas/<id>`)

Com roteiro de campo, o detalhe ganha, logo depois das ações:

- **"Cheguei ao local"** (o gesto principal enquanto não há check-in). Pede a localização; se o GPS der um ponto a
  mais de 30 km da cidade (o caso de toda demonstração, porque a cidade é fictícia sobre coordenadas reais), grava o
  ponto da demanda com `modo: 'simulado'` e diz isso na tela. Sem permissão de localização, `modo: 'manual'`. Depois
  do check-in: "No local desde 9h40 · a 35 m do ponto".
- **Roteiro**: a lista do checklist, com caixas de 44 px. Itens de foto abrem a câmera
  (`<input type="file" accept="image/*" capture="environment">`).
- **Fotos**: duas faixas, Antes e Depois (e Durante, recolhida), com miniaturas e "Tirar foto". Toque abre grande.
- **Concluir** mostra o que falta ("Falta a foto de depois e liberar a via"); "Concluir mesmo assim" pede o motivo.

### Rota do dia (`#/rota`)

Para quem tem demanda com lugar. Mapa (MapLibre 5.24.0, carregado só ao abrir a rota, fundo liso como o do
cidadão) com os pontos das demandas abertas de hoje e das atrasadas, numerados na ordem sugerida, e a lista ao lado
(embaixo no celular). A ordem é de `GC.rotaDoDia(itens, { inicio })` em `js/servidor-rota.js` (só lógica): primeiro o
que não pode esperar (os grupos "Agora" e "Hoje" da fila), e dentro de cada grupo o vizinho mais próximo, a partir da
base da equipe (ou do primeiro ponto). Cada ponto tem "Como chegar" e "Abrir a demanda". Sem WebGL, só a lista.
Código em `js/servidor/mapa.js` (separado do `js/mapa-cidadao.js` de propósito: nada de ponto público aqui).

### Mural (`#/mural[/<id>]`)

Os comunicados que valem para a pessoa, fixados primeiro, não lidos marcados. Abrir marca lido. Os que pedem
ciência têm "Li e estou ciente" e entram na fila como `comunicado_ciencia` até a ciência. Número de não lidos na aba.

### Eu (`#/eu`, `#/eu/<seção>`)

Um índice com cartões que já dizem o principal, sem abrir:

| Rota | Cartão | Tela |
|---|---|---|
| `#/eu/contracheque[/<aaaa-mm>]` | "Outubro: R$ 3.412,80 líquido" | proventos, descontos, líquido; meses anteriores; "Tenho uma dúvida sobre este contracheque" (abre o pedido `contracheque` com o mês) |
| `#/eu/ferias` | "18 dias para marcar até 30/04" | período aquisitivo, saldo, marcadas, "Pedir férias" |
| `#/eu/horas` | "Saldo: +6h40" | lançamentos de 60 dias, "Pedir folga" |
| `#/eu/escala[/<aaaa-mm>]` | "Plantão amanhã, 7h às 19h" | mês em lista (no celular) ou grade (no computador) |
| `#/eu/treinamentos[/<id>]` | "1 obrigatório vence em 20 dias" | obrigatórios, turmas abertas, inscrição |
| `#/eu/pedidos[/<protocolo> \| /novo[/<tipo>]]` | "1 pedido na chefia" | pedidos, situação e histórico, formulário por tipo |
| `#/conta` | (continua) | dados, tema, demonstração; ganha "Simular sem sinal" |

Contracheque escondido de fábrica na tela (valores com "Mostrar", porque o celular é visto por cima do ombro).

### Fila (`#/`)

Tipos novos em `GC.TIPOS_FILA_SERVIDOR`, nesta posição:

- `comunicado_ciencia` (depois de `chamado_gabinete`): comunicado que pede ciência, sem ciência.
- `pedido_rh_respondido` (depois de `duvida_respondida`): pedido atendido, recusado ou decidido pela chefia, até a
  pessoa abrir.
- `sem_sinal` (fora da ordem, sempre no topo quando há): "3 envios esperando sinal".

Acima dos grupos, uma linha da escala quando é relevante: "Você está de plantão até 19h" ou "Amanhã é folga".

### Maia do servidor

Pedidos novos em `GC.ACOES_MAIA_SERVIDOR` e em `GC.entenderMaiaServidor`: "Quanto recebi este mês?", "Quando posso
tirar férias?", "Qual meu saldo de horas?", "Estou de plantão amanhã?", "O que tem de novo no mural?" e "Qual a melhor
ordem para hoje?" (a rota). Respostas só com os dados do retrato e dos registros, com link para a tela. Pergunta
sobre o salário de outra pessoa ou da pasta: "Isso eu não mostro: cada um vê só o próprio contracheque.".

## O que chega ao painel

| No portal | No painel | Onde |
|---|---|---|
| Check-in, fotos, roteiro, pendência | Bloco "Do campo" no cartão da demanda: "No local às 9h40 · a 35 m", miniaturas de antes e depois, "4 de 5 itens", "Concluída com pendência: sem foto de depois (morador não permitiu)". Check-in simulado aparece como tal. | `js/tarefas-ui.js` (cartão, tela `#/demandas` e bloco no detalhe do alerta) |
| Concluída com pendência | Item `tarefa_pendencia` na caixa do secretário (até ele abrir a demanda) | `js/caixa-entrada.js` |
| Demanda de alerta concluída com foto de depois | A foto vai junto como sugestão na evidência ao resolver a ocorrência ("Usar a foto da equipe"); quem resolve continua sendo o secretário | `js/operacao-ui.js` |
| Comunicado lido e ciência | Tela `#/comunicados` (publicar, editar, retirar, "18 de 21 leram", lista de quem falta dar ciência) | `js/tela-comunicados.js` + `css/comunicados.css`, menu ⋯ |
| Pedido de férias ou folga | Item `pedido_rh_chefia` na caixa do secretário; decidir no próprio item ou em `#/pessoas` | `js/caixa-entrada.js`, `js/tela-pessoas.js` |
| Pedido no RH | Tela `#/pessoas/pedidos[/<protocolo>]` para quem tem `rh.atender` | `js/tela-pessoas.js` + `css/pessoas.css` |
| Férias, folga e escala | "De folga hoje" e "De férias até 02/12" ao lado do nome no "Passar demanda" e no "Passar a um servidor" da sala (sem impedir) | `GC.disponibilidadeServidor(u, dia)` em `js/escala.js` (ver abaixo) |
| Treinamento vencido | Nada (ver "Fora de escopo") | |

**A disponibilidade não usa o retrato funcional.** O painel não carrega `js/data-funcional.js`. A escala e as férias
que o painel precisa saem de `js/escala.js` (novo, carregado nas duas páginas): só o regime, os dias de plantão e
folga, e as férias aprovadas do registro de pedidos. Nada de salário, nada de banco de horas.

Tela `#/pessoas` (nome na tela: **Pessoas da pasta** para o secretário, **Gestão de pessoas** para o RH): aba
"Pedidos" e aba "Escala" (quem está de plantão, de folga e de férias hoje e na semana, por unidade). O secretário vê
só a pasta; o RH vê todas as pastas. Fica no menu ⋯, ao lado de Usuários.

## Permissões

Chaves novas em `GC.PERMISSOES` (`js/permissoes.js`):

| Chave | Gestor geral | Secretário | Diretor | Servidor |
|---|---|---|---|---|
| `comunicado.publicar` | cidade | pasta | – | – |
| `rh.pedir` | – | – | – | delegadas (só os próprios) |
| `rh.chefia` (férias e folga) | – | pasta | – | – |
| `rh.atender` | cidade | – | – | – |
| `pessoas.escala` (ver escala e férias) | cidade | pasta | pasta | – |

- Os gestos de campo usam `tarefa.fazer` (alcance `delegadas` no servidor), como a notícia e a dúvida. Nada novo.
- O alcance `delegadas` em `rh.pedir` lê "o que é dele"; não se cria alcance novo.
- Atalhos em `js/perfil.js`: `GC.podeNoComunicado(acao, c)`, `GC.podeNoPedidoRH(acao, p)`. Ler o mural e o próprio
  retrato funcional não é permissão: é a página `servidor` com o usuário dela.
- `tests/permissoes.test.js`: os atalhos antigos sem mudança (`permissoes-legado.js` não muda); as chaves novas têm
  testes próprios. Perfis criados pelo gestor herdam as chaves novas só se couberem na visão (`GC.alcancesPermitidos`).

## Auditoria

Entradas novas em `GC.ACOES_AUDITORIA`, grupo `tarefas` para o campo e grupo novo `pessoas` para o resto:

- `campo_checkin`, `campo_foto` (anexar e tirar), `tarefa_concluir` ganha no detalhe "com pendência: <motivo>".
  Marcar item do roteiro não vai à auditoria.
- `comunicado_publicar`, `comunicado_editar`, `comunicado_retirar`, `comunicado_ciencia`. Ler não vai.
- `rh_pedir`, `rh_cancelar`, `rh_chefia` (aprovar ou recusar), `rh_atender`, `rh_recusar`. O detalhe leva o tipo e o
  protocolo, nunca valor de contracheque nem o texto do pedido de cadastro.
- `treinamento_inscrever`, `treinamento_desistir`.
- Gesto que chegou pela fila do aparelho leva "feito às 10h12, sem sinal" no detalhe.
- `ref` nova `{ tipo: 'comunicado' | 'pedido_rh', id }` em `abrivelNaAuditoria` (`js/app/telas.js`).

## Privacidade

- O retrato funcional (`js/data-funcional.js`) só é carregado pelo `servidor.html`. Um teste confere que `index.html`,
  `cidadao.html` e `embed.html` não o carregam.
- O portal mostra o retrato só do `GC.usuarioAtual()`. Com `?usuario=` a demonstração troca a pessoa inteira, não
  mistura.
- O RH vê o pedido, não o contracheque. No pedido `contracheque`, a pessoa escolhe a linha que mostra.
- A chefia vê férias e folga da pasta, e o saldo do banco de horas só dentro do pedido de folga ("saldo suficiente":
  sim ou não, sem o número).
- Fotos de campo: o aviso "Não fotografe rosto nem placa de carro" fica embaixo do botão. Ficam só no aparelho
  (`localStorage`), com o teto acima.
- Localização: pedida só no "Cheguei ao local", nunca em segundo plano. Guarda o ponto do check-in, não um trajeto.
- A Maia do servidor não guarda a conversa e não fala de dado de outra pessoa.
- "Apagar meus dados deste navegador" (`js/tela-privacidade.js`) passa a limpar `gc.fotos.`, `gc.comunicados.`,
  `gc.pedidosRH.`, `gc.treinamentos.` e `gc.servidorPendentes.`.

## Testes

- `tests/servidor-campo.test.js`: `chegar` (distância, modo simulado longe da cidade, começa a demanda), fotos (teto
  por momento, `exige` marca o item), `GC.checklistDaDemanda` (ordem de escolha), `concluir` com e sem
  `motivoPendencia`, demanda sem roteiro concluindo como antes, `GC.rotaDoDia` (grupos antes da distância).
- `tests/servidor-fila-local.test.js`: entra na fila sem sinal, envia na ordem, item recusado fica "Não enviado".
- `tests/comunicados.test.js`: público por pasta e unidade, `GC.comunicadosPara`, ciência e edição que pede ciência de
  novo, secretário não publica fora da pasta.
- `tests/funcional.test.js`: o retrato é determinístico, líquido = proventos − descontos, regime pela unidade,
  férias aprovadas aparecem no retrato, e o teste de privacidade das páginas.
- `tests/pedidos-rh.test.js`: os dois caminhos, saldo de férias e de horas, cancelar, permissões de chefia e RH.
- `tests/servidor.test.js`: tipos novos da fila e a ordem.
- Maia do servidor (no `tests/servidor.test.js`): cada pedido novo com resposta de verdade; pergunta sobre outra
  pessoa recusada.
- `tests/permissoes.test.js` e `tests/icones.test.js` sem quebrar (nenhum emoji novo; ícones Tabler).

## Fases

**Fase 1: campo na demanda** (enxuta e demonstrável)
- `chegar`, `anexarFoto`, `tirarFoto`, `marcarItem`, `concluir` com pendência em `js/tarefas.js`.
- `js/fotos-campo.js`, `js/checklists-campo.js` (os genéricos por pasta e cinco específicos).
- No portal: "Cheguei ao local", roteiro, fotos, conclusão com pendência.
- No painel: bloco "Do campo" no cartão da demanda e "Roteiro de campo" no "Passar demanda".
- As demandas de exemplo do portal (`EXEMPLOS` em `js/servidor/app.js`) já nascem com roteiro e uma delas com
  check-in e foto de antes.
- Roteiro da demonstração: o secretário passa "Trocar a tampa do bueiro" pelo painel; no celular, o encarregado
  chega, tira a foto de antes, marca o roteiro, tira a de depois e conclui; o painel mostra as fotos e o check-in sem
  recarregar.

**Fase 2: mural e "Eu" (só leitura)**
- `js/comunicados.js`, `js/data-comunicados.js`, tela `#/comunicados` no painel, `#/mural` no portal, ciência na fila.
- `js/data-funcional.js` e as telas de contracheque, férias, horas e escala, sem pedidos ainda.
- Barra de baixo com Mural e Eu.

**Fase 3: pedidos ao RH e escala no painel**
- `js/pedidos-rh.js`, `js/escala.js`, `#/eu/pedidos`, tela `#/pessoas`, itens na caixa do secretário,
  disponibilidade no "Passar demanda", declaração em PDF.

**Fase 4: rota do dia e sem sinal**
- `js/servidor-rota.js`, `js/servidor/mapa.js`, `#/rota`.
- `js/servidor/fila-local.js`, "Simular sem sinal", o tipo `sem_sinal` na fila.
- Treinamentos (`js/data-treinamentos.js`, `#/eu/treinamentos`) e a Maia com os pedidos novos.

**Fase 5: ocorrência no portal (opcional)**
- O servidor de equipe vê as ocorrências despachadas à equipe dele e marca chegada e resolução pelos gestos de
  operação (`gc.operacao.<cidade>`) com alcance `delegadas`. Exige uma lista de ocorrências fora da store (as da
  simulação vivem na aba do painel), por isso fica por último.

## Fora de escopo

- Ponto eletrônico (bater ponto pelo celular): mexe em regra trabalhista e em cerca virtual; o banco de horas é só
  leitura do retrato.
- Contracheque, férias e escala de secretário e diretor (eles também são servidores; fica para quando o painel tiver
  um "Meu trabalho").
- Notificação fora do navegador (push, SMS) e instalação como aplicativo (PWA com service worker).
- Assinatura digital de documentos e holerite oficial.
- Treinamento vencido como alerta para o secretário.
- Chat entre servidores.
- Várias pastas por usuário.
- O fiscal de contrato no portal (lançar SLA, propor glosa, registrar ocorrência do contrato): é a fase 3 da spec
  `2026-11-18-vila-dourada-contratos-e-orcamento-design.md` (permissão `contrato.fiscalizar` com alcance
  `delegadas`). Quando entrar, vira uma rota nova deste portal, no molde das demandas.

## Dúvidas abertas

1. ~~Quem é o RH na demonstração?~~ **Decidido (18/11):** o gestor geral (`rh.atender`). Texto original: a proposta dá `rh.atender` ao gestor geral. A alternativa é um usuário fictício
   "Coordenação de Gestão de Pessoas" com um perfil criado (visão `cidade`), mas ele veria o mapa inteiro. Preferimos
   o gestor geral até existir uma visão própria para RH.
2. ~~Concluir sem foto deve travar em algum tipo?~~ **Decidido (18/11):** não, nunca trava (pede motivo). Texto original: a proposta nunca trava. Defesa Civil (vistoria de encosta) talvez
   devesse exigir.
3. **O secretário publica comunicado para a pasta sem passar pelo gabinete?** A proposta deixa; dá para pôr o
   comunicado do secretário em rascunho até o gestor geral aprovar.
4. **Contracheque escondido de fábrica** ("Mostrar" valores) ou à vista?
5. **A Maia do servidor fala de salário?** A proposta deixa, só do próprio. Se parecer arriscado numa apresentação,
   ela manda para a tela.

## Arquivos compartilhados que esta frente toca

Para combinar com as outras frentes que correm em paralelo. Cada um vira um commit pequeno e separado.

- `index.html`: tags de `js/comunicados.js`, `js/escala.js`, `js/pedidos-rh.js`, `js/fotos-campo.js`,
  `js/checklists-campo.js`, `js/tela-comunicados.js`, `js/tela-pessoas.js` e os CSS (fases 1 a 3).
- `js/tarefas.js` e `js/tarefas-ui.js`: gestos de campo e o bloco "Do campo" (fase 1). Quem mexer em demandas no
  mesmo período precisa saber.
- `js/permissoes.js`, `js/perfil.js`: chaves e atalhos novos (fases 2 e 3).
- `js/auditoria.js`: entradas novas e o grupo `pessoas`.
- `js/caixa-entrada.js`: `tarefa_pendencia` (fase 1), `pedido_rh_chefia` (fase 3).
- `js/app/telas.js`: rotas `#/comunicados` e `#/pessoas`, `abrivelNaAuditoria`, ações com auditoria.
- `js/app/desfazer.js`: as chaves novas em `registros()` (comunicados e pedidos ao RH no painel).
- `js/tela-privacidade.js`: chaves novas para apagar.
- `js/portal-pedidos.js`: uma linha (`GC.reduzirFotoPedido` chama `GC.reduzirFoto`).
- `js/operacao-ui.js`: "Usar a foto da equipe" (fase 1, opcional).

`js/app.js`, `js/map.js`, `js/store.js`, `js/widgets.js`, `js/ia-roteiro.js`, `js/visualizacoes.js`, `css/styles.css`,
`css/v3.css` e `identidade-visual/tokens.css` ficam de fora. O resto é do portal (`servidor.html`, `js/servidor/`,
`js/servidor-*.js`, `css/servidor.css`) ou arquivo novo.
