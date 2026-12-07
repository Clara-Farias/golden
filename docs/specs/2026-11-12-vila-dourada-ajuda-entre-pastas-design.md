# Pedido de ajuda entre secretarias e decisão sobre recurso

Data: 2026-11-12 · Branch: `versao-davi` · Fase 4 de 5 (anteriores: cobranças, operação da pasta, caixa de entrada)

## Contexto

O secretário já responde cobranças, opera a pasta e vê o que vai estourar. Faltam duas coisas:
- quando a ocorrência depende de outra pasta (a UBS precisa da Guarda, o alagamento precisa da Limpeza), o
  único caminho hoje é a justificativa "depende de outra pasta" ou o gabinete de crise, que é do prefeito;
- o pedido de recurso da fase 1 só tem "Ciente": o prefeito não aprova nem nega.

## Objetivo

1. Um secretário pede ajuda a outra secretaria dentro da ocorrência. A outra aceita (com previsão) ou recusa
   (com motivo). Recusado ou parado, quem pediu leva ao prefeito, que determina a ajuda ou arquiva o pedido.
2. O prefeito aprova ou nega o pedido de recurso de uma cobrança.

## Decisões

1. **Registro próprio** em `js/ajudas.js` (`GC.ajudas`, `gc.ajudas.<cidade>` no `localStorage`, sincronia
   pelo evento `storage`), no mesmo molde das cobranças. O pedido guarda o retrato da ocorrência.
2. **Estados:** `aberto → aceito → concluido`, ou `aberto → recusado`. Quem pediu pode **levar ao prefeito**
   (`escalado`) um pedido recusado ou parado (aberto há mais de 1 h sem resposta, ou aceito com a previsão
   estourada). O prefeito **determina** (vira `aceito`, com previsão de 2 h e a marca "determinado pelo prefeito")
   ou **arquiva** (`arquivado`, com motivo). Um pedido aberto por ocorrência e pasta.
3. **O que se pede:** equipe de apoio, equipamento ou veículo, autorização ou informação, ação conjunta no
   local; texto obrigatório. A ajuda não muda a pasta responsável nem as secretarias envolvidas: a ocorrência
   continua da pasta que pediu (o "mais de uma secretaria" das exceções do prefeito não muda).
4. **Quem pode** (`GC.podeNaAjuda` em `js/perfil.js`): pedir e levar ao prefeito, o secretário da pasta da
   ocorrência; aceitar e recusar, o da pasta pedida; concluir, qualquer um dos dois; determinar e arquivar, o prefeito.
5. **Onde aparece:** bloco "🤝 Ajuda de outras secretarias" no detalhe da ocorrência (todos veem; cada um tem os
   botões do seu papel); seção "Pedidos entre secretarias" na aba Cobranças da gaveta Alertas; na caixa de
   entrada, `ajuda_recebida` (logo depois de cobrança) e `ajuda_parada` (recusado ou parado, para levar ao prefeito).
6. **Recurso:** "Ciente" sai da tela; entram "Aprovar recurso" e "Negar". Aprovado, a cobrança continua
   respondida e a secretaria deve a previsão no prazo de resposta. Negado, a cobrança volta a "sem resposta".
7. **Simulação:** sem a aba da pasta pedida aberta (presença da fase 1), a secretaria simulada responde ao
   pedido na aba de quem pediu: 7 em 10 aceitam e concluem no tempo comprimido; 3 em 10 recusam.

## Peças

| Arquivo | O quê |
|---|---|
| `js/ajudas.js` (novo) | `GC.criarAjudas({ armazenamento, agora, chave })`: `pedir`, `aceitar`, `recusar`, `concluir`, `escalar`, `determinar`, `arquivar`, `daOcorrencia`, `grupos(perfil)`, `parado`, `assinar`, `recarregar`. `GC.PEDIDOS_AJUDA`, `GC.resumoAjuda`. |
| `js/cobrancas.js` | `decidirRecurso(id, aprovado, texto, quem)`; resumo e grupos sabem do recurso decidido. |
| `js/ajudas-ui.js` (novo) + `css/ajudas.css` | Bloco no detalhe, itens da seção na aba Cobranças, formulários. |
| `js/cobrancas-ui.js` | Botões "Aprovar recurso"/"Negar"; a lista da aba anexa a seção de pedidos. |
| `js/caixa-entrada.js` | Tipos `ajuda_recebida` e `ajuda_parada`. |
| `js/perfil.js`, `js/app.js`, `js/gaveta.js`, `js/decisao.js` | Permissão, ação (`agirNaAjuda`), bloco, contador da aba. |
| `js/app/simulacao.js` | Pasta simulada e avisos entre abas. |
| `js/auditoria.js` | `ajuda_*`, `cobranca_aprovar_recurso`, `cobranca_negar_recurso`. |
| `js/ia/tema-ajuda.js` (novo) | "Quais pedidos de ajuda estão parados?" (ordem 186). |

## Testes

`tests/ajudas.test.js`: pedir (validações, um aberto por pasta, não pede à própria pasta), aceitar e recusar só
aberto, concluir só aceito, parado (sem resposta em 1 h, previsão estourada), escalar só parado ou recusado,
determinar e arquivar só escalado, grupos de cada perfil, permissões, duas abas. Em `tests/cobrancas.test.js`:
aprovar e negar recurso. Em `tests/caixa-entrada.test.js`: os dois tipos novos na ordem.

## Fora desta fase

Metas pactuadas, plano de ação quando o indicador sai da meta, reunião de resultados e níveis dentro da pasta (fase 5).
