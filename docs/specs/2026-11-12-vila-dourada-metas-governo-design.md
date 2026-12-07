# Metas: plano de governo ligado aos dados e a tela de metas da cidade

Data: 2026-11-12 · Branch: `versao-davi` · Situação: feita · Fase 3 de 3 do upgrade de metas (fases 1 e 2:
`docs/specs/2026-11-12-vila-dourada-metas-ciclo-design.md`, `docs/specs/2026-11-12-vila-dourada-plano-de-acao-design.md`).

## Contexto

As 21 metas do plano de governo ficam em `js/data-secretarias.js` (`GC.data.secretarias[área].metas`): título,
`progressoPct`, prazo em texto (`'dez/2026'`) e `status`, tudo escrito à mão. Ninguém atualiza, nada liga a meta a um
dado e o status não acompanha o tempo ("Câmeras em todas as praças", 80% com prazo em mar/2026, continua "em dia" em
novembro). Quem lê essas metas: a página da secretaria, `js/desempenho.js`, `js/relatorios.js`, o status da
secretaria em `js/store.js` (meta crítica põe a pasta em atenção), o calendário sazonal (`js/data-sazonal.js`, pelo
título) e a agenda de entregas (`js/data-entregas.js`, pelo título). Não há uma visão das metas da cidade inteira.

## Objetivo

1. **Progresso ligado aos dados** quando há dado: indicador do catálogo, série da secretaria ou entregas da agenda.
2. **A secretaria informa** o progresso das metas sem dado, com nota, data e auditoria.
3. **Status pelo ritmo:** progresso × tempo até o prazo.
4. **O gestor geral cria, edita, remove e restaura** metas do plano de governo.
5. **Tela `#/metas`:** as metas da cidade (plano de governo e pactuadas), os prazos que vêm e o CSV.

## Decisões (as três primeiras escolhidas em 12/11)

1. **Sem dado, a pasta informa.** Meta `informada`: o progresso é o último informe (`{ progressoPct, nota, em, quem }`).
   O número escrito no arquivo vale como o informe inicial ("dados iniciais do plano").
2. **Status pelo ritmo.** `esperado = (hoje − início) / (prazo − início)`, com início padrão no começo do mandato
   (`2025-01`). Concluída: progresso 100. Crítica: prazo vencido sem concluir, ou mais de 40 pontos atrás do esperado.
   Atenção: mais de 15 pontos atrás. (Com 25 e 10, 14 das 21 metas ficavam críticas: o esperado em novembro já passa de
   90%. Com 40 e 15: 7 críticas, 4 delas de prazo vencido, perto das 5 do arquivo.) Em dia: o resto. Meta ligada a uma entrega segue a entrega: entregue = concluída,
   atrasada ou parada = crítica, em risco = atenção, no prazo = pelo ritmo.
3. **O gestor geral cria e edita.** Como as regras de alerta: as metas do arquivo são o padrão de fábrica e não
   mudam; o registro `js/metas-governo.js` (`GC.metasGoverno`, `gc.metasGoverno.<cidade>`, abas pelo evento
   `storage`) guarda sobreposições (título, prazo, vínculo), metas criadas, removidas e os informes. Uma meta do
   arquivo removida pode ser restaurada; uma criada é apagada de vez.
4. **Uma fonte só: o mesmo array.** `GC.metasGoverno.alinhar()` reescreve, no lugar, `GC.data.secretarias[área].metas`
   com os valores calculados (`progressoPct`, `status`, `prazo`) e as metas criadas. Quem já lê o array (secretaria,
   desempenho, relatórios, store, sazonal, entregas) passa a receber o número calculado sem mudar uma linha. Roda ao
   carregar `js/metas-governo.js` (depois de `js/indicadores.js`), a cada mudança do registro e na recarga entre
   abas. Os títulos do arquivo não mudam (o sazonal e as entregas ligam por eles); renomear uma meta pelo editor
   desliga essas citações, e a tela avisa.
5. **Vínculos** (`vinculo`):
   - `{ tipo: 'indicador', id, de, ate }`: progresso = quanto do caminho de `de` até `ate` o valor atual do indicador
     (`GC.avaliarIndicadores`, o mesmo número do cartão) já andou, entre 0 e 100.
   - `{ tipo: 'serie', area, reducaoPct }` ou `{ tipo: 'serie', area, de, ate }`: o mesmo, com o primeiro e o último
     ponto da série de 12 meses da secretaria.
   - `{ tipo: 'entregas', ids }`: progresso = parte entregue (uma obra em andamento conta o avanço dela).
   - `{ tipo: 'informada' }` (padrão).
   Vínculos de fábrica: espera nas UBS → SAU03 (de 82 para 60 min); ocorrências de segurança −20% → série da
   Segurança; UBS Bela Vista → `cq-01`; Base da Guarda no Porto → `cq-05`; Bilhete único digital →
   `en-bilhete-digital`; Matrícula online → `en-matricula-online`; Lembrete por WhatsApp → `en-whatsapp-ubs`. As
   outras são informadas; as entregas que citam a meta pelo título aparecem como "entregas desta meta".
6. **Prazos acompanham o relógio.** O prazo do arquivo é deslocado pelos meses de `GC.relogio.deltaDias`, como as
   outras datas da demonstração (abrir a demo em outro mês não vence tudo de uma vez).
7. **Permissões:** `meta_governo.editar` (criar, editar, remover, restaurar: gestor geral, cidade) e
   `meta_governo.informar` (gestor geral, cidade; secretário, pasta). O diretor de unidade só vê. Atalho
   `GC.podeNaMetaGoverno(acao, area)`. Auditoria `meta_governo_criar`, `_editar`, `_remover`, `_restaurar`, `_informar`.
8. **Tela `#/metas`** (`js/tela-metas.js` + `css/metas.css`), no menu lateral do prefeito e do setor:
   - números da cidade (plano de governo por status; pactuadas no ritmo, atrasadas e vencidas);
   - "Plano de governo" por pasta: barra com o esperado, prazo, status, de onde vem o número, entregas da meta e as
     ações (informar, editar, remover, restaurar) de quem pode; "Nova meta" para o gestor geral;
   - "Prazos que vêm": os próximos 12 meses, metas de governo e pactuadas no mesmo calendário;
   - "Metas pactuadas": os indicadores com pacto, ritmo e prazo, com link para a secretaria;
   - CSV das metas do plano de governo. O setor vê a própria pasta (como a agenda de entregas).
9. **Maia:** "Quais metas do plano de governo estão críticas?" (da pasta, ou da cidade, com o porquê).

## Peças

| Arquivo | O quê |
|---|---|
| `js/metas-governo.js` (novo) | Registro, cálculo (`progresso`, `status`, `esperado`, `fonte`), `alinhar`, `GC.statusMetaGoverno`. |
| `js/tela-metas.js` + `css/metas.css` (novos) | A tela `#/metas`. |
| `js/rotas.js`, `js/app/telas.js`, `js/perfil.js`, `index.html` | Rota, tela, menu e permissão de rota; tags `<script>`/`<link>`; `<div id="tela-metas">`. |
| `js/permissoes.js`, `js/perfil.js`, `js/auditoria.js` | Chaves, atalho, matriz e auditoria. |
| `js/ia/tema-metas.js`, `js/contrato.js` | Metas do plano de governo críticas; `metas` e `secretaria` nas telas que uma resposta pode abrir (o tema de metas já abria a secretaria). |
| `js/dashboard.js`, `js/busca.js` | Item "Metas da cidade" no menu do prefeito e na busca. |

## Testes

`tests/metas-governo.test.js` (novo): vínculo com indicador, série e entregas; informe da pasta; status pelo ritmo
(prazo vencido, atrás do esperado, entrega atrasada); criar, editar, remover, restaurar; `alinhar` reescreve o array
que a secretaria, o relatório e o sazonal leem; prazo deslocado pelo relógio; permissões; CSV; Maia.

## Fora do protótipo

Metas por bairro, metas com várias etapas (cada uma com prazo) e anexos nos informes.
