# Ações do prefeito, segunda leva (e como caber tudo sem poluir)

Data: 13/11/2026

## Problema

O prefeito ganhou oito ações novas sobre uma ocorrência: definir a pasta responsável, reabrir uma resolvida, acionar
órgão de fora, avisar a população, acompanhar, reconhecer a equipe, agendar visita ou conversa e marcar como falso
alarme. Somadas às que já existiam (cobrar, priorizar, gabinete, delegar, pedir explicação, adiar), seriam 14 botões.
Antes desta mudança, as ações já estavam em dois lugares do detalhe (a linha do pé e o bloco "Decisões do prefeito"),
cada uma com o seu formulário aberto no meio do texto.

## Organização

1. **Uma barra só, fixa no pé do detalhe.** A ação recomendada (a primeira de `GC.acoesDisponiveis`: cobrar quando
   estourou, senão gabinete ou priorizar) vira o botão principal; o resto entra em **"Mais ações"**. Sobrou uma só?
   Vira botão, sem menu. Sem ação da store (resolvida), o menu se chama "Ações".
2. **O menu tem quatro grupos**, cada item com uma linha que diz o efeito:
   - Cobrar e decidir: cobrar, priorizar, pedir explicação, gabinete, adiar
   - Encaminhar: delegar, definir a pasta, acionar órgão de fora
   - Comunicar: avisar a população, agendar visita ou conversa, reconhecer a equipe
   - Encerrar: falso alarme, reabrir
   Aparece só o que vale agora (o que já está em curso sai do menu e aparece no bloco). Teclado: setas andam,
   Esc fecha o menu antes da gaveta.
3. **Um formulário por vez**, logo acima da barra. O detalhe não redesenha com menu ou formulário aberto.
4. **Acompanhar é a estrela no topo do detalhe**: é pessoal (cada usuário acompanha as suas), não é decisão e não
   tira a ocorrência de "Precisam de você". A secretaria também acompanha as da pasta.
5. **O bloco "Decisões do prefeito" só conta o que aconteceu**: em curso em cima, o resto em "Histórico (n)".
6. Os cartões das listas continuam com uma ação só.

## As ações

| Ação | Onde mora | Efeito | Confirma? |
|---|---|---|---|
| Definir a pasta | store (`definirPasta`), evento da operação | Para outra pasta: vai como devolução (atendimento recomeça). Mesma pasta: só trava. Com a pasta definida, a secretaria não devolve (`GC.podeOperar`). | Sim |
| Reabrir | store (`reabrir`), evento | Resolvida (ou falso alarme) volta à mesma pasta, sem equipe; sai da conta das resolvidas; guarda a evidência anterior. Caixa: "Reaberta pelo prefeito". | Não (tem motivo e desfazer) |
| Falso alarme | store (`falsoAlarme`), evento | Fecha sem contar como resolvida (fora do "% no prazo"), fecha a cobrança, conta contra a regra (`GC.falsosAlarmes`, mostrado em "Por que este alerta disparou"). Não vale para pedido de morador. | Sim |
| Órgão de fora | registro (`orgao`) | Ofício com prazo de retorno (1, 3 ou 7 dias). "Aguardando Concessionária de energia" na situação; vencido volta a pedir atenção. O gabinete registra o retorno. | Sim |
| Avisar a população | registro (`aviso`) | Texto proposto, revisado pelo prefeito; aparece em Avisos do Portal do Cidadão; sai ao resolver ou ao retirar. Não conta como "tratada". | Sim |
| Acompanhar | registro (`acompanhamento`) | Aviso quando a ocorrência anda (status, gesto de outra aba) e quando resolve. | Não |
| Reconhecer | registro (`reconhecimento`) | Com equipe em campo ou resolvida, uma vez. Vai para a secretaria (aviso e fala no chat) e para a pauta da reunião de resultados. | Não |
| Agendar | registro (`agenda`) | Visita ou conversa em horário pronto; entra na agenda do gabinete e na caixa do secretário; conta como tratada até 2 h depois da hora. | Não |

Todas passam pelo "Desfazer" (as três da store, entre abas, pelo evento `desfazer`). Permissões novas em
`acompanhar.*` (`js/permissoes.js`): as do gabinete com alcance cidade; `acompanhar.seguir` também para a pasta.
Auditoria `prefeito_*`, `orgao_retorno`, `agenda_*` e `acompanhar`.

## Onde mexer

`js/acoes-prefeito.js` (registro e regras), `js/acoes-prefeito-ui.js` (barra, menu, formulários, estrela, bloco),
`css/acoes-prefeito.css`, `js/store.js` (três gestos), `js/operacao.js` (`GC.TIPOS_GABINETE`), `js/app.js`
(`agirNaAcaoPrefeito`), `js/gaveta.js`, `js/caixa-entrada.js`, `js/app/simulacao.js` (avisos), `js/portal-cidadao.js`
(avisos públicos), `js/data-gestao.js` + `js/widgets-extra.js` (agenda), `js/reuniao.js` (reconhecimentos).
Testes: `tests/acoes-prefeito-2.test.js`.
