# Metas: plano de ação completo

Data: 2026-11-12 · Branch: `versao-davi` · Situação: feita · Fase 2 de 3 do upgrade de metas (fase 1:
`docs/specs/2026-11-12-vila-dourada-metas-ciclo-design.md`; fase 3: metas do plano de governo ligadas aos dados).

## Contexto

O plano de ação (`js/pactos.js`) tem causa e até 5 ações com prazo, mas:

- o formulário mostra 3 ações e o plano não muda depois de criado (nem texto, nem prazo, nem ação nova);
- a ação não tem responsável, embora cada pasta já tenha dois diretores de unidade;
- "feita" é uma caixinha: não diz quem fez nem o que foi feito;
- o prefeito vê a ação atrasada na pauta, mas não tem como cobrá-la;
- nada mostra se o plano está fazendo efeito no indicador.

## Objetivo

1. **Responsável por ação:** o secretário ou um diretor de unidade da pasta. O diretor vê e marca como feitas só as
   ações dele.
2. **Ação feita com evidência:** o que foi feito (texto) e foto, os dois opcionais; quem marcou e quando.
3. **Plano editável:** mudar texto, prazo e responsável de ação não feita; acrescentar ação até 5.
4. **Cobrança leve da ação atrasada:** o prefeito cobra a ação; o responsável responde com nova data ou marca feita.
5. **Efeito do plano:** o valor do indicador quando o plano foi criado × agora.

## Decisões

1. **Tudo continua em `js/pactos.js`** (`gc.pactos.<cidade>`). A ação ganha `responsavel` (id de usuário ou null =
   o secretário), `feitaPor`, `evidencia: { texto, foto }`, `alteracoes: [{ em, quem, de, para }]` e
   `cobrancas: [{ em, quem, resposta: null | { tipo: 'nova_data' | 'feita', prazo?, texto, em, quem } }]`.
   Planos gravados antes (sem esses campos) continuam valendo.
2. **Cobrança leve, decidida em 12/11:** não usa `GC.cobrancas` (preso a ocorrência). `cobrarAcao` só vale para ação
   atrasada e sem cobrança aberta; cobrar de novo depois da resposta abre outra. Responder "nova data" muda o prazo
   da ação (precisa ser hoje ou depois) e fecha a cobrança; marcar a ação feita também fecha. A cobrança não tem
   prazo próprio: a ação continua atrasada até a nova data ou até ser feita.
3. **Efeito:** `criarPlano` guarda `valorInicial` (a tela manda o valor do indicador). `GC.efeitoPlano(plano, i)`
   devolve `{ inicial, atual, delta, melhorou }` pela polaridade. Sem valor inicial, null.
4. **Permissões** (`js/permissoes.js`): chaves novas `pacto.acao` (marcar feita e responder a cobrança da ação) e
   `pacto.cobrar_acao`. Secretário: `pacto.*` da pasta, menos `cobrar_acao`. Diretor de unidade: `pacto.acao` com
   alcance `delegadas` (a ação é dele). Gestor geral: `pacto.cobrar_acao` na cidade. Atalho
   `GC.podeNaAcaoPlano(acao, item, area)` em `js/perfil.js`, com `acao`: `marcar` | `responder` | `cobrar` |
   `editar` (editar é `pacto.plano`). A matriz `GC.MATRIZ_PERMISSOES` ganha as linhas.
5. **Responsáveis possíveis:** `GC.responsaveisPlano(area)`: o secretário e os diretores da pasta
   (`GC.data.usuarios`).
6. **Caixa de entrada:**
   - tipo novo `acao_cobrada` ("O prefeito cobrou uma ação do plano", passo "Dar nova data ou marcar feita"), logo
     depois de `explicacao`;
   - o diretor passa a ver `acao_cobrada` e `acao_vencida` das ações dele (continua sem metas e sem pedidos);
   - a ação cobrada aparece uma vez só (`acao_cobrada`, não também como `acao_vencida`).
7. **Pauta:** o item do indicador com plano diz as ações atrasadas e cobradas e o efeito ("desde o plano: 74 → 71
   min"); o item `plano_atrasado` continua.
8. **Avisos:** cobrança e resposta de ação feitas em outra aba viram aviso em `js/app/simulacao.js`, como a
   proposta de meta. Auditoria: `plano_cobrar`, `plano_responder`, `plano_editar`, `plano_nova_acao`; `plano_acao`
   passa a levar a evidência no detalhe.
9. **Maia:** "Quais ações do plano estão atrasadas?" (pasta, ou todas para o prefeito, com quem é o responsável e se
   já foi cobrada).

## Peças

| Arquivo | O quê |
|---|---|
| `js/pactos.js` | Campos da ação; `criarPlano` com responsável e `valorInicial`; `marcarAcao` com evidência e quem; `editarAcao`, `adicionarAcao`, `cobrarAcao`, `responderCobrancaAcao`, `acoesCobradas`; `GC.efeitoPlano`. |
| `js/permissoes.js`, `js/perfil.js` | `pacto.acao`, `pacto.cobrar_acao`; `GC.podeNaAcaoPlano`; `GC.responsaveisPlano`; matriz. |
| `js/pactos-ui.js` + `css/pactos.css` | Formulário com 5 ações e responsável; ação com responsável, "Feita" (texto e foto), editar, cobrar e responder; ação nova; efeito do plano. |
| `js/app/telas.js` | `agirNasMetas` com as ações novas e a auditoria. |
| `js/caixa-entrada.js` | `acao_cobrada`; o diretor vê as ações dele. |
| `js/reuniao.js` | Ações cobradas e efeito no item do plano. |
| `js/app/simulacao.js` | Aviso de ação cobrada e respondida. |
| `js/auditoria.js` | Entradas novas. |
| `js/ia/tema-metas.js` | Ações atrasadas. |

## Testes

`tests/plano-acao.test.js` (novo): responsável e valor inicial; feita com evidência e quem; editar e acrescentar
(não editar feita, até 5); cobrar só atrasada e sem cobrança aberta; nova data no passado recusada; responder fecha
a cobrança; marcar feita fecha a cobrança; efeito nos dois sentidos; permissões do diretor (só as dele) e do
prefeito (cobrar, não marcar); caixa do secretário e do diretor; pauta; Maia. `tests/permissoes.test.js` segue igual
para as chaves antigas.

## Fora desta fase

Ação vencida virando cobrança completa (`GC.cobrancas`), anexos além de uma foto, plano com mais de 5 ações e metas
do plano de governo (fase 3).
