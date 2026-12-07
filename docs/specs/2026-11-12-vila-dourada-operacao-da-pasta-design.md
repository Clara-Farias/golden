# Operação da pasta: equipes, despacho, situação à mão, devolução e duplicadas

Data: 2026-11-12 · Branch: `versao-davi` · Fase 2 de 5 (a fase 1 é `2026-11-12-vila-dourada-cobrancas-design.md`)

## Contexto

Depois da fase 1, o secretário responde às cobranças, mas a ocorrência continua andando sozinha: ele não
despacha equipe, não marca "no local" nem "resolvida" fora de uma cobrança, não devolve o que veio para a pasta
errada e não junta chamados repetidos. O prefeito vê "Equipe em campo" sem saber qual equipe.

## Objetivo

O secretário opera a pasta pelo painel: vê as equipes e a situação de cada uma, despacha uma equipe livre para
uma ocorrência, marca a chegada e a resolução (com descrição e foto opcional), devolve uma ocorrência mal
encaminhada para a pasta certa (com motivo) e junta uma duplicada à principal. O prefeito vê o resultado e,
na Central de alertas, quantas devoluções cada regra causou (para corrigir o encaminhamento).

## Decisões

1. **Sem status novo.** A ocorrência continua `encaminhada → em_campo → resolvida`. O despacho grava
   `o.equipeId` e `o.despachadaEm` sem mudar o status: "a caminho" é `encaminhada` com equipe. Assim o prazo,
   o "estourado" e todas as telas que já leem o status continuam valendo.
2. **Equipes por pasta**, fictícias, em `js/data-equipes.js`: 3 por secretaria, com nome do tipo de equipe
   da pasta (Ambulância, Viatura da Guarda, Turma de manutenção…) e um bairro de base. Situação calculada:
   `livre`, `deslocamento` (despachada, ocorrência ainda encaminhada) ou `no_local` (ocorrência em campo).
   No começo, as ocorrências que já nascem em campo ocupam as equipes da pasta, uma por equipe.
3. **Registro de operações** em `js/operacao.js` (`GC.operacao`), guardado em `localStorage`
   (`gc.operacao.<cidade>`): uma lista de eventos `{ id, t, tipo, oid, area, quem, … }` (`despachar`, `chegar`,
   `resolver`, `devolver`, `juntar`). Cada aba aplica à própria store os eventos que ainda não aplicou, ao abrir
   e no evento `storage`. Mesmo esquema da fase 1, e de quebra a operação sobrevive a recarregar a página.
4. **Quem pode:** só o gestor do setor, e só na pasta dele (`GC.podeOperar` em `js/perfil.js`). O prefeito
   vê, não opera: quem despacha equipe é a secretaria.
5. **Resolver pela operação** exige descrição; a foto é opcional (mesma redução da fase 1). Se houver cobrança
   aberta, ela encerra com a mesma evidência.
6. **Devolver** exige a pasta certa e o motivo. A ocorrência muda de área (`o.area`, `areasEnvolvidas`), volta a
   `encaminhada`, solta a equipe, e o prazo continua contando desde a abertura (a devolução não zera o relógio).
   A cobrança aberta, se houver, encerra sem evidência com a nota "devolvida". A linha do tempo registra de onde
   veio e por quê. Na Central de alertas, cada regra mostra "↩ N devolvidas".
7. **Juntar** fecha a duplicada como resolvida (`o.duplicadaDe = principal`), sem contar nos indicadores de
   prazo, e soma os afetados na principal. Só junta com uma ocorrência aberta da mesma pasta. Candidatas
   sugeridas primeiro: mesmo tipo, depois mesmo bairro.
8. **Simulação:** a cidade continua andando sozinha nas ocorrências comuns. Ocorrência com equipe despachada
   pelo secretário não anda sozinha (é dele). Quando a cidade resolve uma ocorrência com equipe, a equipe fica livre.

## Peças

| Arquivo | O quê |
|---|---|
| `js/data-equipes.js` (novo) | `GC.data.equipes`: `{ id, area, nome, baseBairroId }`, 3 por pasta. |
| `js/operacao.js` (novo) | `GC.criarOperacao({ armazenamento, agora, chave })`: `registrar(evento)`, `pendentes(aplicados)`, `todos()`, `devolucoesPorTipo()`, `assinar`, `recarregar`. `GC.situacaoEquipes(store, area)`: equipes da pasta com situação e ocorrência. `GC.candidatasDuplicada(store, o)`. |
| `js/store.js` (compartilhado) | `despachar(id, equipeId)`, `chegar(id)`, `resolver(id, texto)` (já existe), `devolver(id, para, motivo)`, `juntar(id, principalId)`. `GC.situacao` diz a equipe. `passoAutomatico` não toca ocorrência despachada. Juntada não entra em `resolvidasDemo`. |
| `js/perfil.js` (compartilhado) | `GC.podeOperar(acao, o, p)`; linha na matriz de permissões. |
| `js/operacao-ui.js` + `css/operacao.css` (novos) | Bloco "Operação da pasta" no detalhe da ocorrência (só o secretário da pasta) e o quadro "Equipes agora" na tela Minha secretaria. |
| `js/gaveta.js` | Inclui o bloco. |
| `js/tela-secretaria.js` | Seção "Equipes agora": nome, situação, ocorrência e há quanto tempo. Clicar abre a ocorrência. |
| `js/tela-alertas.js` | "↩ N devolvidas" em cada regra. |
| `js/app.js` (compartilhado) | `operarNaOcorrencia(acao, oid, dados)`: valida, aplica na store, registra o evento, audita. Aplica eventos de outras abas. |
| `js/auditoria.js` | `operacao_despachar`, `operacao_chegar`, `operacao_resolver`, `operacao_devolver`, `operacao_juntar`. |
| `js/app/simulacao.js` | Avisos: na aba do prefeito, "Saúde devolveu X para a Assistência Social: motivo"; na da pasta que recebe, "Chegou devolvida de…". |
| `js/ia/tema-equipes.js` (novo) | "Quais equipes estão livres?" (ordem 187), para o secretário; o prefeito pergunta "equipes da Saúde". |

## Telas

**Bloco "Operação da pasta"** (detalhe da ocorrência, secretário da pasta, ocorrência aberta):
- Sem equipe: lista das equipes da pasta com a situação; as livres têm o botão "Despachar". Se nenhuma estiver
  livre, a frase diz isso e mostra a que está há mais tempo no local.
- Com equipe a caminho: "Ambulância 02 a caminho há 6 min" e o botão "Chegou ao local".
- Em campo: "Resolver" abre o formulário (descrição obrigatória, foto opcional).
- Sempre: "Devolver (pasta errada)" com pasta e motivo; "Juntar com outra" com a lista de candidatas.

**Equipes agora** (Minha secretaria): uma linha por equipe, com selo (Livre, A caminho, No local), a ocorrência
e o tempo.

**Prefeito:** a situação da ocorrência passa a dizer a equipe ("🚐 Ambulância 02 a caminho há 6 min",
"🚧 Ambulância 02 no local"); a linha do tempo registra despacho, chegada, resolução, devolução e junção.

## Testes

`tests/operacao.test.js`: equipes iniciais (ocupadas pelas em campo), despacho só de equipe livre e só em
ocorrência encaminhada, chegada, resolução exige texto e libera a equipe, devolução muda a área e soma na regra,
juntar fecha a duplicada sem entrar nos indicadores, permissões, duas abas aplicando o mesmo registro (e reaplicar
não duplica), e o passo automático não toca ocorrência despachada.

## Fora desta fase

Pedido de ajuda a outra secretaria e decisão sobre recurso (fase 4); "vão estourar nas próximas 2 h" e a caixa
de entrada (fase 3); metas e níveis (fase 5). Equipes reais, GPS e escala de plantão ficam fora do protótipo.
