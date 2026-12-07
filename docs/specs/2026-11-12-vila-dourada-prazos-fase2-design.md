# Prazos, fase 2: pausa, prorrogação, devolução e parâmetros

Data: 2026-11-12 · Branch: `versao-davi` · Fase 2 de 3 do upgrade de prazos. A fase 1
(`docs/specs/2026-11-12-vila-dourada-prazos-design.md`) criou os dois prazos e a fonte única `js/prazos.js`.

## Objetivo

1. A pasta para o relógio quando a espera não depende dela (pausa), sem apagar atraso que já existia.
2. A pasta pede mais tempo (prorrogação). Até um limite por gravidade, vale na hora; acima, o prefeito decide.
3. A pasta que recebe uma devolução ganha o prazo de pôr equipe em campo inteiro.
4. Todos os prazos ficam numa tela de parâmetros, que só o gestor geral muda.

Fora desta fase: horário útil (decisão: fase própria depois), indicador de atendimento no prazo, relatório e portal
(fase 3).

## Decisões

1. **Relógio do prazo.** `GC.tempoDePrazoMin(o, ref)` = idade da ocorrência menos o tempo pausado até `ref`. É o que
   `GC.prazoRestanteMin`, `GC.prazoDe`, o "vai estourar", o escalonamento da regra e o priorizar usam. `GC.idadeMin`
   continua a idade real ("aberta há…").
2. **Pausa (decisão: a pasta pausa sozinha, teto 72 h).**
   - `o.pausas = [{ desde, ate, motivo, texto, quem }]`; a aberta é a última sem `ate` (`GC.pausaAtual(o)`).
     Motivos fechados em `GC.MOTIVOS_PAUSA` (terceiro, cidadão, clima, material, contratação, outro; "outro" pede texto).
   - Para os dois prazos (o que ainda está correndo). Pausar uma ocorrência já estourada **não** apaga o estouro:
     o restante fica parado no negativo e ela segue estourada.
   - Pausada não entra em "vai estourar" nem sobe degrau de escalonamento.
   - Passou do teto (`GC.PAUSA_TETO_MIN`, padrão 72 h): motivo `pausa_longa` em "Precisam de você" e liberado
     "Cobrar". O relógio continua parado até alguém retomar. A caixa do secretário ganha o item `pausa_longa`.
   - Resolver, devolver ou juntar fecha a pausa aberta.
3. **Prorrogação (decisão: limite livre por gravidade, nos parâmetros).**
   - `o.prorrogacoes = [{ id, fase, minutos, motivo, quem, em, estado, decididaEm, decididaPor }]`. A fase é a que está
     correndo: atendimento sem equipe no local, senão solução.
   - Até `GC.PRORROGACAO_LIVRE_MIN[gravidade]` (padrão crítica 2 h, alta 12 h, média 24 h), uma vez por ocorrência:
     estado `automatica`, vale na hora. Acima disso, ou na segunda vez: `pendente`, até o prefeito aprovar
     (`aprovada`, vale) ou recusar (`recusada`). Uma pendente por vez. Limite 0 = sempre passa pelo prefeito.
   - Pendente vira o motivo `prorrogacao` em "Precisam de você". Prorrogar o atendimento não mexe na solução, a não
     ser para mantê-la ≥ atendimento.
   - Toda prorrogação aplicada entra em `o.historicoPrazo` (`prorrogado`).
4. **Devolução (decisão: o atendimento recomeça).** A pasta que recebe ganha o prazo de atendimento da abertura
   (o primeiro item do histórico) contado da devolução. A solução ganha o tempo de prazo que passou na pasta errada.
   O histórico (`devolvida`) guarda de qual pasta veio e quanto tempo ficou lá. Prorrogação pendente da pasta errada
   é cancelada.
5. **Eventos entre abas.** Pausar, retomar, prorrogar e decidir são eventos do registro de operação
   (`js/operacao.js`, lista própria `GC.TIPOS_PRAZO`; `GC.TIPOS_OPERACAO` não muda). Executados por
   `operarNaOcorrencia` do `app.js`, com auditoria `prazo_pausar`, `prazo_retomar`, `prazo_prorrogar`,
   `prazo_decidir`.
6. **Permissões.** Grupo novo "Prazos": `prazo.pausar`, `prazo.retomar`, `prazo.prorrogar` (secretário: pasta;
   diretor de unidade: delegadas), `prazo.decidir` e `prazo.parametros` (gestor geral: cidade). Atalho
   `GC.podeNoPrazo(acao, o)` em `js/perfil.js`.
7. **Parâmetros (decisão: tudo numa tela, só o gestor geral muda).** Registro em `js/prazos-parametros.js`
   (`GC.parametrosPrazo`, `gc.prazos.<cidade>`, abas pelo evento `storage`; logo antes de `js/regras-alerta.js`).
   Guarda só as sobreposições sobre os valores de fábrica e, ao carregar e a cada mudança, escreve nos lugares que
   todos já leem: `GC.data.prazoMin`, `GC.data.prazoSolucaoMin`, `GC.PRAZO_RESPOSTA_MIN`, `GC.PRAZO_RESPOSTA_AJUDA_MIN`,
   `GC.PREVISAO_DETERMINADA_MIN`, `GC.JANELA_ANTECIPA_MIN`, `GC.PAUSA_TETO_MIN`, `GC.PRORROGACAO_LIVRE_MIN`.
   Prazos por gravidade valem só para ocorrências novas. Auditoria `prazo_parametros`.
   Tela `#/prazos` (`js/tela-prazos.js`, estilos em `css/prazos.css`), no menu ⋯ ("Parâmetros de prazo") e com link
   na tela de regras. Quem não é gestor geral vê os valores sem poder mudar.
8. **Telas.** Bloco "Prazo" no detalhe (`js/prazos-ui.js`): pausa aberta, prorrogações e os botões de quem pode
   (Pausar / Retomar / Pedir mais prazo para a pasta; Aprovar / Recusar para o prefeito). Usa o mesmo
   `GC.ligarOperacao` do bloco de operação.

## Testes

- `tests/prazos-fase2.test.js`: relógio com pausa, estourada que continua estourada, pausa longa, prorrogação
  automática e pendente, decisão, devolução, eventos entre abas, permissões e parâmetros (validação, aplicação,
  restaurar).
- O teste de permissões continua comparando `podeOperar` com o legado sem mudança.
