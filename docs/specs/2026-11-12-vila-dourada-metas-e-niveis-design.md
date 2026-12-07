# Metas pactuadas, plano de ação, reunião de resultados e níveis dentro da pasta

Data: 2026-11-12 · Branch: `versao-davi` · Fase 5 de 5 (anteriores: cobranças, operação, caixa de entrada, ajuda entre pastas)

## Contexto

Os indicadores mostram a situação diante da meta do catálogo (`js/indicadores.js`), mas:
- a meta não é combinada com a secretaria: não há compromisso do ciclo, só o número do plano;
- quando o indicador sai da meta, nada pede um plano de ação;
- a reunião de resultados com o prefeito não tem preparo (pauta, números do período, o que a pasta vai levar);
- a pasta é uma pessoa só: não há diretor de unidade (UBS, escola) nem delegação.

## Objetivo

1. **Pacto de metas:** secretário e prefeito combinam a meta e o prazo de cada indicador da pasta. Pactuada, ela
   passa a ser a meta usada para dizer se o indicador está na meta.
2. **Plano de ação:** indicador fora da meta pede um plano (causa e ações com prazo). Ação vencida e indicador sem
   plano aparecem na caixa de entrada e na pauta.
3. **Reunião de resultados:** a página da secretaria monta a pauta sozinha (indicadores fora da meta, planos,
   metas em negociação, cobranças, pedidos de ajuda e devoluções do período) e guarda o que a pasta vai levar.
4. **Níveis e delegação:** cada pasta ganha dois diretores de unidade. O secretário delega uma ocorrência a um
   diretor; o diretor vê e opera o que é dele.

## Decisões

1. **Um registro para metas, planos e notas da reunião:** `js/pactos.js` (`GC.pactos`, `gc.pactos.<cidade>`,
   sincronia pelo evento `storage`).
2. **Negociação em dois lados.** Quem propõe (secretário ou prefeito) manda valor, prazo (mês) e motivo; o outro
   lado aceita (vira `pactuada`) ou contrapropõe (a proposta passa para o outro lado). Uma proposta aberta por
   indicador. Pactuada, pode ser reaberta por uma nova proposta (a pactuada continua valendo até a nova ser aceita).
3. **A meta pactuada vale para a situação.** `GC.avaliarIndicadores` usa a meta pactuada no lugar da meta do porte,
   e marca `metaPactuada: true`. Sem pacto, nada muda (os testes de indicadores seguem iguais).
4. **Plano de ação:** um plano ativo por indicador, com causa e até 5 ações (`texto`, `prazo` aaaa-mm-dd, `feita`).
   Concluído quando o secretário encerra (o indicador voltou à meta ou o plano mudou). Ação vencida = prazo passou
   sem estar feita.
5. **Pauta da reunião** (`GC.pautaReuniao`, em `js/reuniao.js`): só lógica, a partir do que já existe (indicadores
   avaliados, pactos, cobranças, ajudas, operação). Notas da pasta: um texto livre por secretaria, salvo no registro.
6. **Níveis:** usuários com `nivel: 'unidade'` e `unidade` (nome da unidade) em `js/data-usuarios.js`, dois por
   pasta. O secretário (sem `nivel` ou `nivel: 'secretario'`) continua o primeiro da pasta. Sem login, `?usuario=<id>`
   escolhe o usuário de demonstração dentro do perfil (para ver o painel como diretor).
7. **Delegação:** `store.delegar(id, usuarioId)` grava `o.delegadoA`; é um evento de operação (`delegar`), que
   sincroniza entre abas. O diretor: despacha, marca chegada, resolve e responde cobrança só no que foi delegado a
   ele; não devolve, não junta, não pactua meta nem pede ajuda. A caixa de entrada do diretor mostra só o que é dele.

## Peças

| Arquivo | O quê |
|---|---|
| `js/pactos.js` (novo) | `GC.criarPactos`: `propor`, `aceitar`, `metaPactuada`, `pendentes`, `planoAtivo`, `criarPlano`, `marcarAcao`, `encerrarPlano`, `acoesVencidas`, `nota`, `salvarNota`. |
| `js/reuniao.js` (novo) | `GC.pautaReuniao({ area, indicadores, pactos, cobrancas, ajudas, ocorrencias, agora })`. |
| `js/pactos-ui.js` + `css/pactos.css` (novos) | Seções "Metas da pasta" (pacto e plano) e "Reunião de resultados" da página da secretaria. |
| `js/indicadores.js` | Meta pactuada no `avaliarIndicadores`. |
| `js/data-usuarios.js`, `js/sessao.js` | Diretores de unidade; `?usuario=`. |
| `js/store.js`, `js/operacao.js` | `delegar`; evento `delegar`. |
| `js/perfil.js` | `GC.nivelAtual`, `GC.podePactuar`, `GC.podeOperar`/`podeNaCobranca` com o nível; matriz. |
| `js/caixa-entrada.js` | Tipos `meta_proposta`, `meta_sem_plano`, `acao_vencida`; filtro do diretor. |
| `js/resumo-dia.js`, `js/app/doca.js` | Prefeito: destaque "N metas para pactuar". |
| `js/operacao-ui.js` | "Delegar a" no bloco de operação. |
| `js/ia/tema-metas.js` (novo) | "Como estão as metas da pasta?" e "Prepare a reunião de resultados" (ordem 188). |

## Testes

`tests/pactos.test.js` (negociação, pactuada vale na avaliação, plano, ações vencidas, notas, duas abas),
`tests/reuniao.test.js` (pauta), e nos testes de operação e caixa: delegar, permissões do diretor, caixa do diretor.

## Fora do protótipo

Calendário de reuniões, ata assinada, metas por unidade (a meta é da pasta) e mais de dois níveis.
