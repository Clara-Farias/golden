# Vila Dourada — Central de alertas + Dados · Design (entrega 3 de 3)

Data: 2026-10-30 · Branch: `main`, sem commits (o usuário commita) · Base: entregas 1 e 2 (`docs/specs/2026-10-30-vila-dourada-navegacao-secretarias-design.md`, `docs/specs/2026-10-30-vila-dourada-relatorios-design.md`).

## Intenção

Fechar a força-tarefa com as duas telas que faltam do modelo de referência, ambas já aprovadas em mockup (`.superpowers/brainstorm/11490-1793388116/content/alertas-dados.html`):

- **Central de alertas**: hoje o prefeito só vê as exceções (bloco "Precisam da sua atenção") e os pinos do mapa. Falta uma visão de **tudo** numa tabela, e falta mostrar **as regras que disparam os alertas**, com a opção de pausá-las.
- **Dados**: mostrar **de onde vêm os números**: as tabelas que alimentam o painel, com prévia e download. Na apresentação, isso responde "os dados batem?".

## Objetivos

1. **Tela "🔔 Alertas"** (`#/alertas`) no menu, com contador:
   - **KPIs**: ativas, prazo estourado, em atendimento e tempo médio de resolução (30 dias).
   - **Filtros**: chips de situação (Todas, Críticas, Prazo estourado, Em campo, Resolvidas), mais um seletor de secretaria e um de bairro.
   - **Tabela com todas as ocorrências**: gravidade, alerta (título + regra), secretaria, bairro, prazo, situação e ações. As ações são Cobrar/Priorizar/Gabinete, as mesmas de hoje, e "Ver no mapa". Clicar numa linha abre a gaveta no Painel.
   - **Regras de monitoramento** ao lado: tipo, expressão, fontes, disparos em 30 dias e uma chave **Ativa/Pausada**.
2. **"🔔 Transformar em alerta"** nas respostas do Copiloto que têm tema (alagamento, energia, saúde…): cria uma **regra nova** a partir da pergunta, que aparece na lista com a etiqueta "nova".
3. **Tela "🗄 Dados"** (`#/dados` e `#/dados/<tabela>`):
   - **KPIs**: tabelas, registros, período e "atualizado há X min".
   - **Lista das tabelas** à esquerda.
   - **À direita**: a descrição, as colunas (o dicionário), uma **prévia das 15 primeiras linhas**, e **⬇ CSV** daquela tabela.
   - No topo: **⬇ Baixar base completa** e **📘 Dicionário de dados**.

## Não‑objetivos

- Editar ou criar regras à mão: só pausar e "transformar em alerta" pelo Copiloto.
- Paginação, busca textual na tabela de alertas e ordenar por coluna. Os filtros resolvem.
- Uma massa de dados de dezenas de milhares de linhas. As tabelas da tela Dados são **os dados que o painel realmente usa**, agregados como estão. São coerentes por construção: é exatamente o que as telas mostram.

## Anti‑objetivos

- A Central contradizer o resto. Os contadores e filtros usam as mesmas regras do store (`GC.estourada`, `RECORTES`), e as ações são as mesmas da gaveta.
- Uma regra pausada não ter efeito nenhum. Pausar **impede que novas ocorrências daquele tipo entrem**, ou seja, as extras que chegam durante a demo. A regra mostra quantas ficaram retidas.
- A tela Dados mostrar números que não aparecem em lugar nenhum, ou o contrário.

## Restrições

- Mesmas de sempre: HTML + JS clássico, `file://`, português do Brasil, estilo institucional claro.
- Sem bibliotecas novas. A "base completa" sai como **um arquivo .json** com todas as tabelas, sem precisar de ZIP. O dicionário sai como **.md**.
- Lógica pura e testável (`node --test`) para:
  - o store (lista completa, pausar regra, criar regra, ocorrência retida);
  - as tabelas de dados;
  - o contrato e o roteiro da IA (ação nova).

  As telas são verificadas no navegador.

## Escolhas feitas pelo Claude — sujeitas a revisão

- **Filtros da Central são próprios da tela.** Não mexem nos filtros do Painel. Os chips de situação são exclusivos (um por vez); a secretaria e o bairro somam.
- **"Resolvidas"** mostra as resolvidas durante a demo. As que já vêm resolvidas nos dados aparecem no Desempenho, não aqui, porque não são ocorrências do store.
- **Ordem da tabela:** a mesma prioridade do bloco de atenção. Primeiro as exceções (prazo, conjunta, recorrente); depois gravidade; depois a mais antiga. As resolvidas vão por último, a mais recente primeiro.
- **Contador do menu "🔔 Alertas":** quantas precisam de atenção agora (o mesmo número do bloco).
- **Regra pausada:**
  - ocorrências novas daquele tipo são **retidas** (não entram) enquanto ela estiver pausada;
  - ao reativar, as retidas entram na hora, com a fala do Copiloto de sempre;
  - as que já existiam continuam.
- **Regra criada pelo Copiloto:**
  - o nome é "Pergunta: <texto da pergunta>";
  - a expressão vem do tema da resposta (ex.: alagamento → `casos_alagamento_bairro > média_30d × 1,3`);
  - as fontes são as da resposta;
  - começa com 0 disparos, ativa e com a etiqueta "nova";
  - pedir de novo para a mesma pergunta não duplica.
- **Tabelas da tela Dados** (nome · origem), todas a partir do que o painel usa:
  - `gestao.ocorrencias`: as ocorrências do store, inclusive as resolvidas na demo, com o status atual;
  - `monitoramento.regras`: as regras, ativa/pausada e disparos;
  - `monitoramento.alertas_mensais`: os 12 meses;
  - `historico.casos_30d`: área × bairro;
  - `gestao.desempenho_30d`: por secretaria;
  - `gabinete.orcamento_2026`;
  - `planejamento.metas_governo`;
  - `secretarias.series_12m`: secretaria × mês × valor × meta;
  - `unidades`;
  - `planejamento.bairros`;
  - `ouvidoria.satisfacao_bairro`.

  Cada uma tem a descrição e a lista de colunas com o significado.
- **Ao vivo:** a Central e a tabela `gestao.ocorrencias` da tela Dados se redesenham com a cidade, como as outras telas.
- **Copiloto:** "Transformar em alerta" é um novo tipo de ação do contrato, `criarAlerta` (payload: `nome`, `expressao`, `fontes`), validado como os outros.

### Respostas à revisão do design

- **Disparos não mudam ao vivo.**
  - `disparos30d` é o histórico de 30 dias, igual ao dos Relatórios. Uma ocorrência nova não soma.
  - As regras criadas pelo Copiloto ficam numa **lista própria no store** (`regrasCriadas`), começam com 0 disparos e **não entram** em `GC.alertas30d()`. Assim, Relatórios, Central e Dados continuam batendo.
  - A tabela `monitoramento.regras` da tela Dados mostra as duas listas, com uma coluna "origem" (`automática` / `Copiloto`).
- **Pausar vale para tipos de ocorrência.**
  - Só os tipos das ocorrências que chegam durante a demo (queda de árvore, queda de energia, surto, acidente) mostram efeito: as que chegam ficam retidas.
  - Nas outras, a chave funciona e a regra mostra "nenhuma retida". Isso é aceito.
  - O roteiro ensina a pausar "queda de energia" antes de apertar **N**.
- **Regra criada pelo Copiloto é só registro.**
  - Ela fica ligada à **área do tema**, não dispara e não retém. A chave Ativa/Pausada funciona igual, só como estado.
  - O botão "🔔 Transformar em alerta" aparece só nos 7 temas de secretaria: alagamento, energia, saúde, segurança, mobilidade, educação, limpeza. Não aparece em satisfação, desempenho ou resumo.
  - Payload do `criarAlerta`: `nome`, `expressao`, `fontes` e `area`.
- **Nada persiste no F5:** regras pausadas, regras novas e ocorrências retidas vivem na memória, como o resto da cidade simulada.
- **"Tempo médio de resposta"** é o tempo de resolução que já existe (`desempenho().resumo.tempoMedioH`). O KPI se chama **"Tempo médio de resolução (30 dias)"**.

## Deixado para quem for construir

- O texto das descrições das tabelas e das colunas.
- O layout fino das duas telas, seguindo o mockup aprovado.
- A estrutura interna: um módulo puro para os dados e um módulo por tela.
