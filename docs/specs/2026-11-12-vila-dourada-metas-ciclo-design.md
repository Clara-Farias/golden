# Metas: uma meta só em todas as telas e o ciclo do pacto

Data: 2026-11-12 · Branch: `versao-davi` · Situação: feita · Fase 1 de 3 do upgrade de metas (depois: plano de ação completo; metas do
plano de governo ligadas aos dados). Parte de `docs/specs/2026-11-12-vila-dourada-metas-e-niveis-design.md`.

## Contexto

A meta pactuada (`js/pactos.js`) já vale para dizer se o indicador está na meta, mas só em parte do painel:

- `GC.alinharMetasDasSeries` (`js/indicadores.js`) roda uma vez ao carregar e grava a meta **do catálogo** em
  `GC.data.secretarias[área].serie.meta`. Quem lê a série (gráfico da página da secretaria, `js/desempenho.js`,
  `js/relatorios.js`, tabela de `js/dados.js`, cards e arquivos da Maia) mostra a meta do catálogo, enquanto o cartão
  "Metas da pasta" mostra a pactuada. Exemplo: a Saúde pactua 65 min de espera nas UBS; o gráfico da pasta continua
  com a linha em 60.
- O relatório da secretaria não sabe que existe pacto.
- O prazo do pacto (`aaaa-mm`) é só um rótulo. Quando ele passa, nada diz se a meta foi cumprida, e o pacto não
  vira histórico.
- O pacto é um número só: não há ponto de partida nem caminho até a meta. Um indicador que sai de 71 para 60 em
  cinco meses aparece "fora da meta" no primeiro dia, mesmo indo bem.

## Objetivo

1. **Uma meta só.** Toda tela que mostra a meta de um indicador mostra a mesma: a pactuada, se houver, senão a do
   catálogo no porte da cidade.
2. **Ciclo do pacto.** O pacto guarda o ponto de partida, o caminho mês a mês e, quando o prazo passa, a apuração
   (cumprida ou não cumprida). O resultado fica no histórico do indicador.
3. **Ritmo.** Com o caminho, o painel diz se o indicador está no ritmo para chegar à meta, além de dizer se já chegou.

## Decisões

1. **Fonte única da meta: `GC.metaVigente(indId, { porte, em })`** em `js/indicadores.js`. Devolve
   `{ valor, origem: 'pacto' | 'catalogo', prazo, pactoVencido }`. `em` (timestamp, padrão agora) devolve a meta que
   valia naquele momento, lida do histórico do pacto (para relatório de período passado). `avaliarIndicadores` passa a
   usá-la; nenhum outro arquivo calcula meta por conta própria.
2. **A série acompanha o pacto.** `GC.alinharMetasDasSeries` usa `GC.metaVigente`. O `js/pactos.js` chama o
   alinhamento ao carregar e em toda mudança do registro (inclusive a `recarga` do evento `storage`). Quem lê
   `serie.meta` não muda: passa a receber o número certo. Séries sem indicador no catálogo (energia, alagamentos,
   segurança) mantêm a meta escrita à mão.
3. **Ponto de partida.** `aceitar(indId, lado, quem, { linhaBase })` grava `vigente.linhaBase` (o valor do indicador
   no aceite, que a tela já tem). A proposta não guarda linha de base: vale a do dia do aceite.
4. **Caminho até a meta (marcos).** Por padrão, linear entre a linha de base e a meta, um marco por mês até o prazo
   (`GC.trajetoriaMeta(pacto)` calcula, nada é guardado). Quem propõe pode escrever marcos à mão
   (`proposta.marcos: [{ mes: 'aaaa-mm', valor }]`, opcional, no máximo um por mês); se escritos, eles valem no lugar
   da linha reta e entram no aceite.
5. **Ritmo** (`GC.ritmoIndicador(i)`): compara o valor atual com o marco do mês corrente. `no_ritmo`, `atrasado`
   ou `null` (sem pacto, sem dado, ou pacto vencido). A **situação** (ok, atenção, crítico) continua medida contra a
   meta final: os testes de indicadores não mudam. O ritmo é um campo a mais (`i.ritmo`) que a tela mostra ao lado.
6. **Apuração no prazo.** O pacto vence no fim do mês do prazo. `GC.apurarPactos(pactos, indicadores, agora)`
   (só lógica) encontra os vencidos e não apurados e grava no registro, por `pactos.apurar(indId, apuracao)`:
   - `valor`: o ponto da série no mês do prazo, se o indicador tem série e o mês está nela (`fonte: 'serie'`);
     senão o valor atual no momento da apuração (`fonte: 'agora'`, a tela diz "apurado em dd/mm").
   - `resultado`: `cumprida` (situação `ok` contra a meta pactuada) ou `nao_cumprida`.
   - Vai para `pacto.ciclos[]` com linha de base, meta, prazo, valor, resultado e data.
   Quem chama: `js/app/simulacao.js`, ao abrir e a cada passo, como `store.avaliarRegras()`. A apuração não é ação de
   pessoa: não passa por permissão nem por auditoria; fica no histórico do pacto.
7. **Depois do prazo, a meta vencida continua valendo** até um novo pacto, marcada "prazo vencido"
   (`metaVigente(...).pactoVencido = true`). Voltar sozinho à meta do catálogo mudaria a situação de um dia para o
   outro sem ninguém decidir. Uma nova proposta abre o próximo ciclo; o aceite troca a vigente.
8. **Caixa de entrada e pauta.**
   - Tipo novo `meta_vencida` em `js/caixa-entrada.js` (secretário): "Prazo da meta venceu: cumprida/não cumprida",
     passo "Propor a meta do próximo ciclo". Fica entre `meta_proposta` e `acao_vencida` na `ORDEM`.
   - `meta_sem_plano` não aparece quando o indicador está fora da meta mas `no_ritmo` (o caminho combinado está sendo
     seguido). O cartão diz "ainda fora da meta, mas no ritmo" e a pauta, "sem plano, mas no ritmo" (tipo `no_ritmo`).
   - Prefeito: o Resumo do dia soma "N metas venceram sem novo pacto" ao destaque das metas para pactuar.
   - `GC.pautaReuniao` ganha `metasApuradas` (ciclos apurados no período) e um item por meta apurada:
     "Espera média nas UBS: meta 65 min até 10/2026, apurado 71 min. Não cumprida."
9. **Relatório da secretaria.** Seção nova `metas-pactuadas` (id fixo, no padrão dos outros) no relatório de secretaria: indicador, meta do
   catálogo, meta pactuada, prazo, valor, situação e ritmo, e os ciclos apurados no período. Números de série num
   período passado usam `GC.metaVigente(id, { em: fimDoPeriodo })`. O texto do pulso diz "(pactuada)" quando for o caso.
   `GC.filtrosDoRelatorio` não muda.
10. **Ficha do indicador** (`js/tela-indicadores.js`): linha "Meta pactuada até mm/aaaa" acima das metas por porte,
    o ritmo, a linha de marcos no gráfico (tracejada até o prazo) e o histórico de ciclos (resultado de cada um).
11. **Portal do cidadão: mostra a meta do catálogo** (decidido em 12/11). `avaliarIndicadores(..., { publico: true })`
    ignora o pacto. A meta pactuada é combinação interna e pode ser mais folgada que a do plano; trocar a régua pública
    sem aviso pareceria maquiagem.
12. **Dados de demonstração.** Com o registro vazio, `js/pactos.js` semeia dois pactos marcados `simulado: true`
    (padrão de `GC.historicoDemoCobrancas`): SAU03 (espera nas UBS) pactuada em 65 min até 10/2026, que vence na
    abertura e é apurada como não cumprida pelo ponto de outubro da série; e LIM01 (coleta no prazo) pactuada em 93%
    em três meses, linha de base 87%, para mostrar o ritmo. A semente só entra sem pacto nem plano guardado, e grava em
    silêncio (`comRelogio(t, fn, { silencio: true })`) antes de `js/app/simulacao.js` contar os avisos de meta: não vira
    aviso de "meta aceita" e não redesenha o painel no meio da montagem.

## Peças

| Arquivo | O quê |
|---|---|
| `js/indicadores.js` | `GC.metaVigente`, `GC.trajetoriaMeta`, `GC.ritmoIndicador`; `avaliarIndicadores` e `alinharMetasDasSeries` pela fonte única; `ritmo` e `pactoVencido` no indicador avaliado. |
| `js/pactos.js` | `linhaBase` e `marcos` no aceite; `apurar`, `vencidos`, `ciclosDa`, `vencidasSemNovoPacto`, `comRelogio`; alinhamento da série em cada mudança; `GC.apurarPactos` e `GC.semearPactosDemo`. |
| `js/pactos-ui.js` + `css/pactos.css` | Linha de base e marcos opcionais no formulário de proposta; ritmo, "prazo vencido" e ciclos no cartão. |
| `js/app/simulacao.js` | Chama `GC.apurarPactos` ao abrir e a cada passo. |
| `js/caixa-entrada.js`, `js/resumo-dia.js` | `meta_vencida`; regra do `meta_sem_plano` com ritmo; destaque do prefeito. |
| `js/reuniao.js` | `metasApuradas` e os itens da pauta. |
| `js/relatorios.js` | Seção `metas_pactuadas`; meta do período por `metaVigente`. **Arquivo grande e compartilhado com outras telas: commit separado.** |
| `js/tela-indicadores.js` | Pacto, ritmo, marcos e ciclos na ficha. |
| `js/ia/tema-metas.js` | "Quais metas venceram?", "A Saúde está no ritmo da meta?". |
| `js/app/telas.js` | `agirNasMetas`: `linhaBase` no aceite e `marcos` na proposta (o `app.js` não mudou). |

Não muda: `js/desempenho.js`, `js/dados.js`, `js/ia/cards.js`, `js/ia/arquivos.js` (leem `serie.meta`, que passa a
vir certo).

## Testes

- `tests/metas-ciclo.test.js` (novo):
  - **Uma meta só:** pactuar SAU03 e conferir o mesmo valor em `avaliarIndicadores`, `serie.meta` da Saúde, relatório
    da secretaria (seção e pulso) e resposta da Maia. Desfazer o pacto (registro novo) volta ao catálogo em todos.
  - `metaVigente` com `em` antes do aceite devolve o catálogo; depois, a pactuada; depois de um segundo ciclo, a nova.
  - Trajetória linear e marcos escritos à mão; ritmo `no_ritmo` e `atrasado` nos dois sentidos de polaridade.
  - Apuração: pela série quando o mês está nela, pelo valor atual quando não está; apura uma vez só; meta vencida
    continua valendo com `pactoVencido`.
  - Duas abas: apuração numa aba aparece na outra pelo `recarregar`.
- `tests/pactos.test.js`: aceite com `linhaBase`; semente só com registro vazio.
- `tests/caixa-entrada.test.js`: `meta_vencida`; `meta_sem_plano` some com `no_ritmo`.
- `tests/reuniao.test.js`: itens de metas apuradas.
- `tests/relatorios-personalizar.test.js`: a lista de ids ganha `metas-pactuadas`.
- `tests/indicadores.test.js` segue igual (sem pacto, nada muda), e o portal (`publico: true`) segue com a meta do
  catálogo.

## Em aberto

- **Indicadores sem pasta** (SOC01/02, GAB01/02) continuam sem pacto: não há "o outro lado" para negociar. Entram se
  o gabinete passar a ser uma pasta com secretário.

## Fora desta fase

Responsável e evidência por ação do plano, edição do plano, efeito do plano no indicador e ação vencida virando
cobrança (fase 2); metas do plano de governo ligadas a indicadores e obras e a tela `#/metas` da cidade (fase 3);
metas por unidade.
