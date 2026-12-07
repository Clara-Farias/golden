# Prazos, fase 3: equipe em campo no prazo e seção Prazos no relatório

Data: 2026-11-12 · Branch: `versao-davi` · Fase 3 de 3 do upgrade de prazos. Antes:
`docs/specs/2026-11-12-vila-dourada-prazos-design.md` (dois prazos, fonte única) e
`docs/specs/2026-11-12-vila-dourada-prazos-fase2-design.md` (pausa, prorrogação, devolução, parâmetros).

## Decisões

1. **Escopo (decisão).** Entram o indicador "equipe em campo no prazo" e a seção Prazos dos relatórios. Ficam de
   fora: previsão no Portal do Cidadão e tema da Maia. Quando o portal entrar, o combinado é mostrar a previsão de
   solução e, pausado, o motivo do catálogo (`GC.MOTIVOS_PAUSA`), nunca o texto livre da pasta.
2. **Meta (decisão).** Continua 85% para todas as pastas, só para o "no prazo" (resolver). O "equipe no prazo" não
   tem meta própria.
3. **Indicador.** `desempenho30d[área].atendidoPct` (e `anterior.atendidoPct`) em `js/data.js` é a base simulada dos
   30 dias. `store.desempenho` soma as resolvidas da demonstração pelo `o.atendidoNoPrazo` (gravado na chegada,
   fase 1) e devolve `atendidoPct` por secretaria e `resumo.atendidoPct` / `resumo.atendidoPctAnt`.
   Tela: coluna "Equipe no prazo" no ranking das secretarias (`js/desempenho.js`; some no widget e em tela estreita)
   e uma linha sob o "no prazo" nos números do topo.
   Não vira indicador (`kpis`) do relatório: executivo e secretaria já têm 6, o máximo do layout.
4. **Seção `prazos`** (id fixo) nos relatórios executivo, de secretaria e de bairro (`secaoPrazos` em
   `js/relatorios.js`), tabela Item × Valor:
   equipe em campo no prazo e resolvidas no prazo (30 dias; no bairro, os da cidade), abertas com prazo de equipe
   estourado, abertas com prazo de resolver vencido, pausadas agora (e quantas além do teto), tempo pausado, causas
   de pausa, pedidos de mais prazo (na hora, aprovados, recusados, aguardando), prazo a mais concedido e devoluções
   (com o tempo na pasta errada). Os números de pausa, prorrogação e devolução saem de `GC.resumoPrazos(ocorrencias)`
   (`js/prazos.js`, só lógica) sobre as ocorrências do painel no recorte (secretarias, bairro, gravidade).
   Se esconde pela rota como as outras (`sem:prazos`).

## Testes

`tests/prazos-fase3.test.js`; `tests/relatorios-personalizar.test.js` ganha `prazos` na lista de seções.
