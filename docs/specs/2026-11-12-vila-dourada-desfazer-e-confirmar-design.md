# Desfazer e confirmar

Data: 12/11/2026

## Problema

Nenhuma ação do painel tinha volta: um clique errado em "Cobrar" avisava a secretaria, um "Devolver" mandava a
ocorrência para outra pasta, e não havia como voltar. As ações de efeito grande (convocar gabinete, resolver) também
não pediam confirmação.

## Desfazer

- Toda ação do painel sobre ocorrências, cobranças, pedidos de ajuda, decisões do prefeito (delegar, explicar,
  adiar), operação e prazo da pasta, metas e plano de ação, pausa de regra e ações em lote da Central mostra um aviso
  embaixo: "✓ Cobrou a secretaria: … · Desfazer". O aviso some em 10 s; **Ctrl+Z** (fora de campo de texto) desfaz
  a última por até 5 minutos (`GC.JANELA_DESFAZER_MS`), da mais recente para a mais antiga.
- Como funciona: antes da ação, o app fotografa os registros guardados (cobranças, ajudas, decisões do prefeito,
  gabinetes, metas, regras, pedidos do cidadão) e as ocorrências que ela toca (`store.retrato`). Depois, guarda como
  ficou. Desfazer volta ao "antes" **só o que a ação mudou**, e **só se ninguém mexeu depois**; se a secretaria já
  respondeu ou a ocorrência andou, recusa e explica, em vez de apagar o trabalho de outra pessoa.
- A ocorrência volta pela `store.restaurar(id, retrato)` (mesmo objeto, evento `restaurada`, sem fala da secretaria)
  e sai da conta das resolvidas. Gesto da pasta desfeito vira o evento `desfazer` no registro da operação, com os
  retratos: as outras abas (e quem recarrega a página) voltam a ocorrência também.
- Gabinete desfeito: a sala some e o painel volta ao mapa. Lote da Central: um "Desfazer" só para o lote todo.
- A auditoria guarda a ação e o desfazer (`acao_desfeita`): o registro é honesto, nada é apagado.
- Mensagens já mostradas (aviso na aba da secretaria, fala no chat) não se apagam; a outra aba vê a cobrança sumir e
  recebe o aviso "desfez".

## Confirmar

Pedem confirmação, numa janela do painel (`GC.confirmar`), as ações de efeito grande:

| Ação | Por quê |
|---|---|
| Convocar gabinete de crise | Avisa várias secretarias com tarefas e abre a sala |
| Resolver (operação ou evidência da cobrança) | Tira do mapa, fecha a cobrança, avisa quem acompanha |
| Devolver a outra pasta | A ocorrência muda de dono |
| Juntar como duplicada | Fecha uma das ocorrências |
| Determinar ajuda (prefeito) | Impõe prazo a outra pasta |
| Cobrar ou priorizar em lote (Central) | Já pedia; agora na mesma janela |

A janela diz o efeito em uma frase e lembra que dá para desfazer. Esc ou clique fora cancelam (o formulário continua
aberto, como estava). O texto de cada uma está em `GC.ACOES_CRITICAS` (`js/desfazer.js`).

## Onde mora

- Lógica: `js/desfazer.js` (`GC.criarDesfazer`, `GC.ACOES_CRITICAS`, `GC.confirmacaoDe`). Janela e aviso:
  `js/desfazer-ui.js` + `css/desfazer.css`. No painel: `js/app/desfazer.js` (`com`, `confirmarAntes`, Ctrl+Z).
- `app.js`: `agir`, `agirNaCobranca`, `operarNaOcorrencia`, `agirNaAjuda` e `agirNaAcaoPrefeito` passam por
  `desfazerApp.com` (e as críticas por `confirmarAntes`); o corpo antigo ficou em `…DeVez`. Outras telas usam
  `app.comDesfazer` (lote, metas, regras em `js/app/telas.js`).
- Testes: `tests/desfazer.test.js`.

## Fora, por ora

Ações das telas de Usuários, Perfis de acesso, Personalização e editor de regras (salvar, excluir) seguem com a
confirmação que já tinham, sem "Desfazer".
