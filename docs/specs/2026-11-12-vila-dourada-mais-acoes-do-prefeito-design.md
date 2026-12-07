# Mais ações do prefeito: delegar, pedir explicação e adiar com motivo

Data: 12/11/2026

## Problema

Diante de uma ocorrência, o prefeito só podia cobrar, priorizar ou convocar gabinete. Faltavam três gestos comuns:
passar a decisão a alguém, perguntar por que algo está como está (sem cobrar) e dizer "isso pode esperar" com um motivo.

## O que entra

| Ação | Quem faz | O que acontece | Quem responde |
|---|---|---|---|
| **Delegar a…** | gabinete (perfil prefeito) | Escolhe o chefe de gabinete ou o secretário de uma pasta envolvida, com orientação opcional. A ocorrência sai de "Precisam de você" e vai para a caixa de quem recebe. | Quem recebeu dá o retorno (texto) e a delegação termina. O prefeito pode retomar a qualquer hora. |
| **Pedir explicação** | gabinete | Pergunta livre à secretaria da ocorrência. Prazo de resposta = o da cobrança pela gravidade (`GC.PRAZO_RESPOSTA_MIN`). Não é cobrança: o prazo da ocorrência não muda. | A secretaria (o diretor de unidade, só no que foi delegado a ele) explica por escrito. O prefeito dá "Entendido" ou pergunta de novo (novo prazo). |
| **Adiar com motivo** | gabinete | Motivo (lista + detalhe; "Outro motivo" exige o detalhe) e duração (2 h, 6 h, 1 dia, 3 dias). Sai de "Precisam de você" até a hora marcada e volta sozinha. O prazo da secretaria não muda, e ela vê o motivo. | — (o prefeito pode desfazer antes da hora) |

Uma de cada tipo ativa por ocorrência. Adiar não aparece em ocorrência já priorizada, com gabinete ou com cobrança aberta.

## Regras

- `GC.tratada(o)` passa a contar delegação ativa, adiamento em vigor e explicação pedida ainda no prazo
  (a vencida volta a pedir atenção, como a cobrança). `GC.situacao(o)` mostra a linha da ação (adiamento, depois
  explicação, depois delegação), abaixo de cobrança e de `acaoPrefeito`.
- Resolver (ou juntar) a ocorrência encerra a delegação e o adiamento; o pedido de explicação continua devido.
- Nada responde sozinho; só com `?simular=1` a secretaria simulada explica (e não quando a aba da pasta está aberta).

## Onde mora

- Registro: `js/acoes-prefeito.js` (`GC.acoesPrefeito`, `gc.acoesPrefeito.<cidade>`, relido antes de cada mudança;
  abas pelo evento `storage`). Não usa `o.acaoPrefeito`.
- Telas: `js/acoes-prefeito-ui.js` + `css/acoes-prefeito.css`: bloco "🏛 Decisões do prefeito" no detalhe e seção na
  aba Cobranças (explicações para ler, delegadas a você, sem resposta, em curso; para o setor, explicações para responder).
- Ações pelo `agirNaAcaoPrefeito` do `app.js`; permissão `GC.podeNaAcaoPrefeito` (`js/perfil.js`); auditoria
  `prefeito_*`, `explicacao_*`, `delegacao_retornar`.
- Caixa do secretário: tipos `explicacao` e `delegada_prefeito` em `js/caixa-entrada.js`.
- Avisos entre abas e secretaria simulada: `js/app/simulacao.js`.
- Testes: `tests/acoes-prefeito.test.js`.
