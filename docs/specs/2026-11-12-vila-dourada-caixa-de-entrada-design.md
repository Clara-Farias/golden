# Caixa de entrada do secretário e aviso antecipado de prazo

Data: 2026-11-12 · Branch: `versao-davi` · Fase 3 de 5 (fases anteriores: cobranças e operação da pasta)

## Contexto

O secretário já responde cobranças (fase 1) e opera a pasta (fase 2), mas chega tarde: o "Precisam de você"
segue o critério do prefeito (prazo estourado, mais de uma secretaria, caso repetido). Ninguém avisa que
"estas 3 vão estourar nas próximas 2 h", e o painel abre no mapa, sem dizer o que ele tem para fazer hoje.

## Objetivo

1. **Caixa de entrada** ("Para fazer hoje"): uma lista única, em ordem de urgência, do que espera o secretário.
2. **Aviso antecipado**: a ocorrência da pasta sem equipe que vai estourar o prazo nas próximas 2 h aparece
   na caixa e gera um aviso uma vez, com tempo para despachar.

## Decisões

1. **A caixa mora no Resumo do dia.** É o cartão que já abre o painel. Para o gestor do setor, "Exigem decisão
   agora" vira "Para fazer hoje", o primeiro destaque passa a contar os itens da caixa e o número no botão da
   doca é o total da caixa. Com algo na caixa, o Resumo do dia já abre aberto ao entrar no painel (o do prefeito
   continua começando recolhido).
2. **Uma ocorrência aparece uma vez**, no tipo mais urgente. Ordem dos tipos:
   1. `cobranca`: cobrança do prefeito para responder (inclui prazo recusado e previsão estourada);
   2. `estourada`: prazo estourado e sem equipe;
   3. `vai_estourar`: sem equipe e com o prazo acabando em até 2 h (`GC.JANELA_ANTECIPA_MIN = 120`);
   4. `devolvida`: chegou devolvida de outra pasta e ainda está sem equipe;
   5. `no_local_longo`: equipe no local há mais de 4 h (confirmar se já dá para resolver).
   Dentro do tipo, o que vence primeiro vem antes.
3. **Cada item diz o próximo passo** e abre o detalhe da ocorrência, onde ficam os blocos da cobrança e da
   operação. Sem a ocorrência nesta aba (cobrança de ocorrência que a aba ainda não tem), abre a aba Cobranças.
4. **Aviso antecipado só uma vez por ocorrência**, quando ela entra na janela de 2 h, e só na aba do secretário
   da pasta. O prefeito ganha o destaque "N vão estourar em 2 h" no Resumo do dia (sem aviso, para não virar ruído).
5. **Só lógica no módulo.** `js/caixa-entrada.js` não toca DOM: recebe as ocorrências, as cobranças e a hora
   e devolve os itens. A tela é a do Resumo do dia.

## Peças

| Arquivo | O quê |
|---|---|
| `js/caixa-entrada.js` (novo) | `GC.caixaDeEntrada({ ocorrencias, cobrancas, area, agora })` → `{ itens, total, porTipo }`. `GC.vaoEstourar(ocorrencias, agora, janela)`. |
| `js/resumo-dia.js` | `GC.resumoDoDia` recebe `caixa` e `vaoEstourar`; o cartão mostra "Para fazer hoje" e o destaque "⏳ N vão estourar em 2 h". |
| `js/app/doca.js` | Monta a caixa para o setor e abre o Resumo do dia ao entrar quando há itens. |
| `js/app/simulacao.js` | Aviso antecipado na aba do secretário. |
| `js/ia/tema-caixa.js` (novo) | "O que eu preciso fazer hoje?" e "O que vai estourar?" (ordem 183). Ação pronta no catálogo do setor. |
| `css/resumo-dia.css` | Estilo da lista "Para fazer hoje". |

## Testes

`tests/caixa-entrada.test.js`: ordem dos tipos, uma ocorrência só uma vez, janela de 2 h (dentro, fora, já
estourada), despachada sai de "vai estourar", devolvida, equipe no local há muito tempo, cobranças só da pasta,
`vaoEstourar` para o prefeito, e o Resumo do dia do setor com a caixa.

## Fora desta fase

Pedido de ajuda a outra secretaria e decisão sobre recurso (fase 4); metas pactuadas, plano de ação, reunião de
resultados e níveis dentro da pasta (fase 5).
