# Ronda: o roteiro do telão no mapa, para decidir

Data: 30/11/2026 · Branch: `versao-davi` · Fase 1 e a Ronda como porta do mapa feitas; fases 2 e 3 por fazer

## De onde veio

Retorno do CEO: o mapa deveria parecer mais com o fluxo do telão, que encanta o cliente, só que interativo, para tomar ações.

O que encanta no telão (`GC.criarTelao` em `js/modos-mapa.js`, cenas em `js/telao/`):

- **Uma coisa por vez.** A câmera voa até o ponto e gira devagar; o anel marca o pino e os outros esmaecem (`body.telao-focando`).
- **Uma história.** "A cidade agora" abre a volta, os alertas vêm em ordem de urgência e as cenas de contexto ficam entre eles.
- **Um cartão grande.** Gravidade, secretaria, onde, prazo em barra, "Alerta 2 de 6" e "A seguir".
- **A cidade viva.** Faixa de "Nova ocorrência", cartão de "Resolvida" e a fita de últimas ocorrências.

O que falta nele: não se faz nada. É para a parede.

No mapa de hoje acontece o contrário: tudo aparece de uma vez (cabeçalho, chips, menu, doca, Resumo do dia no meio)
e quem usa decide sozinho por onde começar.

## A ideia

**Ronda**: o roteiro do telão dentro do painel, com três diferenças.

1. **Quem passa o passo é a pessoa.** Nada avança por tempo. ← e → no teclado, "Anterior" e "Próximo" e uma trilha
   de passos que se clica.
2. **O cartão tem as ações.** As da store (`GC.acoesDisponiveis`: cobrar, convocar gabinete, priorizar) como botões,
   a primeira em destaque. O resto (delegar, pedir explicação, adiar, ofício...) fica em "Detalhes e mais ações", que
   abre o detalhe de sempre (`app.detalhar`) ao lado do cartão. Feita a ação, o cartão diz "Feito", o "Desfazer" de
   sempre aparece e a Ronda vai sozinha para a próxima que falta.
3. **O mapa continua de quem usa.** Arrastar, aproximar e clicar em pino funcionam; o botão "Ir até o ponto" volta a
   câmera ao alerta da vez.

Na tela, o nome é **Ronda** ("Começar a Ronda", "Sair da Ronda"). Linguagem do telão: mapa noturno (T troca), cartão
escuro no canto de baixo à esquerda, anel no ponto e o resto esmaecido, mas em escala de computador, não de TV.

## Fase 1 (feita)

### Roteiro

- Abre com as cenas de abertura do telão que têm o que mostrar (`abertura: true`: crise, se houver gabinete, e
  "A cidade agora"), com o mesmo `montar` das cenas (`GC.cenasTelao`). O botão do cartão é "Começar".
- Depois, **todos** os alertas de "Pendentes" (`store.atencao`, no recorte do mapa), na ordem da lista. O telão
  pega só os 6 primeiros; a Ronda passa por todos.
- O roteiro é fotografado ao entrar. Alerta que chega no meio entra no fim (selo "Nova"); alerta que sai (resolvido,
  filtrado) é pulado.
- Fim: cartão "Ronda concluída" com quantos foram decididos e quantos ficaram, "Rever os que ficaram" e "Voltar ao mapa".

### "Decidido"

- Ao entrar, a Ronda guarda a assinatura de cada alerta (`GC.assinaturaRonda`: ações feitas, tratada, pasta, delegado,
  situação). Decidido = assinatura diferente da do começo. Vale para qualquer caminho: botão do cartão, formulário do
  detalhe, Maia ou outra aba.
- Desfazer volta a assinatura e o alerta deixa de contar.
- Placar no alto: "N de M decididos".

### Entradas

- Resumo do dia, ao lado de "Exigem decisão agora": "Começar a Ronda".
- Gaveta Alertas, no pé: "Ronda".
- Menu ⋯, ao lado de "Modo telão": "Ronda pelos alertas".
- `?ronda=1` abre o painel já na Ronda (demonstração).
- Só para a visão da cidade, no modo Mapa (`GC.rondaDisponivel`). O setor fica para a fase 2.

### Saídas

- "Sair da Ronda" e Esc (se o detalhe ou uma confirmação estão abertos, o Esc é deles).
- Trocar de tela (convocar gabinete abre a sala): a Ronda sai sozinha.
- Ao sair: tema do mapa de volta, anel e esmaecido tirados, cidade inteira.

### Arquivos

- `js/ronda.js`: lógica pura (`GC.roteiroRonda`, `GC.assinaturaRonda`, `GC.placarRonda`, `GC.proximoPendenteRonda`,
  `GC.rondaDisponivel`) e a interface (`GC.criarRonda`), carregado logo depois das cenas do telão.
- `css/ronda.css`: reusa as classes do cartão do telão (`.telao-cartao`, `.tc-*`) dentro de `.telao.ronda`, com as
  variáveis `--tv-*` em escala de computador; no celular, o cartão vira folha embaixo.
- `js/modos-mapa.js`: só tira o bloco do prazo do cartão para `GC.htmlPrazoTelao` (o telão e a Ronda usam o mesmo).
- `js/app.js`: monta a Ronda ao lado do telão (mesmo `descrever`), chama `ronda.atualizar()` no `render()` e expõe `app.ronda`.
- `js/resumo-dia.js`, `js/decisao.js`, `js/app/doca.js`, `index.html`: as entradas.
- Testes em `tests/ronda.test.js`.

## A Ronda como porta do mapa (feita, adiantada da fase 3)

- Preferência `ronda` no `GC.usoPainel` (`js/uso.js`), ligada de fábrica; passa pelos níveis de sempre (prefeitura,
  perfil, pasta, pessoal). Na tela `#/jeito`: chave "Abrir o mapa na Ronda", no bloco "Modo de tela", só para o nível
  da prefeitura e para quem vê a cidade.
- **Modo Mapa:** `GC.cartaoDeEntrada` responde `'ronda'` (visão da cidade, fora do resumido) quando quem chama diz que
  ela pode abrir; vence o Resumo do dia e o "Desde a última visita".
- **Modo Cartões (o de fábrica):** "Mapa em tela cheia" do Início abre na Ronda; o Início ganhou o atalho
  "Ronda pelos alertas". A Ronda abre sobre o mapa em tela cheia, como o telão (`telas.abrirMapa`).
- Uma vez por visita e só com alerta esperando (`rondaNaEntradaPossivel` em `js/app.js`). Saiu, o mapa fica livre
  até a próxima visita; os atalhos abrem quando a pessoa quer.
- Saída: "Explorar o mapa" (era "Sair da Ronda").
- A abertura "A cidade agora" traz "Também hoje": os destaques do Resumo do dia que não são alerta
  (`GC.destaquesDaRonda`: chuva, metas, remanejamentos, publicações...). O clique sai da Ronda e leva ao assunto
  (`doca.abrirDestaque`, o mesmo do Resumo do dia).
- O modo Lista e o perfil sem mapa (a assessoria) não têm Ronda.

## Fase 2 (por fazer)

- **Um motor só.** Separar de `GC.criarTelao` o roteiro, a câmera e o cartão; o telão vira uma pele (avanço por
  tempo, tela cheia, cursor oculto) e a Ronda outra. Hoje os dois dividem cenas, `GC.roteiroTelao`, `GC.htmlPrazoTelao`
  e a câmera do mapa, mas cada um tem o seu laço.
- **Cenas que respondem ao clique**, com os atributos dos widgets (`data-camada`, `data-destaque`): os números de
  "A cidade agora" recortam a Ronda (só críticas, só fora do prazo), a cena de bairros destaca o bairro, a de
  secretarias abre a secretaria, a de entregas abre a agenda. As cenas de contexto entram entre os alertas.
- **Cidade viva:** faixa "Nova ocorrência" com "Ver agora", cartão de resolvida e a fita clicável.
- **Setor:** a Ronda do secretário percorre a caixa "Para fazer hoje" (`GC.caixaDeEntrada`) com os gestos da pasta
  (despachar, responder cobrança). No modo de crise, as demandas do gabinete.

## Fase 3 (por fazer)

- A linguagem do telão no mapa de sempre: opção de mapa noturno no painel, esmaecer o que não está em foco ao abrir um
  alerta e cartão grande no lugar do popup.
- Pergunta à Maia no próprio cartão ("O que está por trás disso?"), com a resposta no cartão.
