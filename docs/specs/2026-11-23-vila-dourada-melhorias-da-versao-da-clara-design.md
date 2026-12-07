# Melhorias trazidas da versão da Clara (Golden Atlas 2.2)

Data: 23/11/2026 · Branch: `versao-davi` · As 5 fases feitas (e a correção da cidade pequena)

## De onde veio

A Clara fez uma versão paralela do painel, publicada em `clara-farias.github.io/golden` (repositório público
`github.com/clara-farias/golden`). Ela documentou tudo no arquivo "Golden Atlas · Evidências das melhorias por
visão" (23/11). A versão atende ao workshop de 18/11, aos 8 itens da pauta do Paulo Fiuza e às revisões dela de 19 a 23/11.

Ela partiu do staging de 18/11, antes de entrarem aqui:

- Contratos e orçamento;
- Comunicação;
- Jeito de usar;
- Portal do Cidadão 2;
- Portal do servidor 2.

Por isso:

- **Nada é copiado arquivo por arquivo.** O `docs/melhorias.patch` dela não se aplica no nosso código.
- Quatro arquivos têm o mesmo nome e conteúdo diferente: `js/tela-orcamento.js`, `js/ia/tema-orcamento.js`,
  `js/portal-servicos.js` e `css/cidadao-servicos.css`. Cada ideia é refeita sobre o nosso código, por função.
- Valem as regras do `CLAUDE.md`: uma fonte por número, registro no molde `gc.<x>.<cidade>` com "Desfazer",
  permissão pelo catálogo `GC.PERMISSOES`, auditoria em `js/auditoria.js` e nada de dado escrito só para a tela nova.

## O que fica de fora, e por quê

| Da versão dela | Por que não entra |
|---|---|
| Agenda de publicação (`#/publicacoes`) e legenda do post | A nossa Comunicação faz o mesmo e mais: fila, aprovação, calendário, conferência, menções e plano editorial |
| Diálogo "Regras de alerta" do orçamento | Os limites viram regras medidas em `#/regras` (fase 1) |
| "Minha visão", `visao-simples.js`, `tamanho-texto.js` | Seria uma segunda personalização. O Jeito de usar já tem modo, módulos, tela inicial e letra; o que falta entra nele (fase 3) |
| Arrumação Foco | Repete o modo Cartões com a letra grande. O "resumo preso ao lado do mapa" mexe na doca e no `app.js` por pouco ganho |
| "Resumo de hoje" como cartão novo da doca | O Resumo do dia já existe; ele ganha só a manchete e as linhas do modo resumido |
| "Suas solicitações" do portal (`gc.solicitacoes`) | Repete os nossos `GC.agendamentos` e `GC.creche` |
| `tarefas-demo.js` | O servidor já recebe demandas de exemplo |
| Lista de 17 fontes e registro da Maia escritos à mão | As duas telas leem dados que já existem (fase 4) |
| Apagar `GC.MATRIZ_PERMISSOES` | Os testes ainda a conferem |

## Já feito: cidade pequena

`js/data-transito.js` e `js/data-habitacao.js` davam erro na cidade pequena porque procuravam bairros que ela não
tem. Agora o registro de bairro inexistente fica de fora, como em `js/data-predios.js` e `js/data-vigilancia.js`.

A correção dela levava o ponto a um bairro qualquer e mantinha o `bairroId` antigo, por isso não foi usada.

O teste novo em `tests/cidades.test.js` confere as três cidades.

## Fase 1 · Orçamento: recursos de fora e licitações (feita)

### Problema

O painel não mostra o dinheiro que vem de fora do tesouro com prazo para gastar: fundo a fundo, convênios e
emendas. Também não mostra se o contrato que vence tem licitação que termina a tempo. Esses são os dois riscos
que mais custam caro: devolver verba e ficar sem o serviço.

### Decisões

1. **Recurso de fora é uma fatia de um programa, não uma receita nova.**
   - `GC.orcamento.receitas().transferencias` continua só com as constitucionais (ICMS, FPM…), que formam a base
     dos pisos. Pôr ali o recurso vinculado inflaria a base da Educação e da Saúde.
   - Cada recurso tem `programa` real do orçamento. Mapa inicial pelos ids de hoje:

     | Recurso | Programa |
     |---|---|
     | Atenção Primária | `sau-atencao-basica` |
     | Drenagem | `infra-drenagem` |
     | Creches | `edu-infantil` |
     | PNAE | `edu-merenda` |
     | Sirenes | `dc-monitoramento` |
     | Câmeras | `seg-video` |
     | Pavimentação | `infra-vias` |
     | Semáforos | `mob-transito` |
     | Ecopontos | `lim-seletiva` |
     | Frota | `mob-transporte` |

     O recurso do SUAS (Assistência) fica de fora enquanto a Assistência não for pasta do orçamento.
   - `execucao()` continua a única fonte do executado da pasta e do programa.
2. **Dados** em `js/data-orcamento.js`:
   - bloco `recursos` em `GC.data.orcamento` e `GC.orcamento.recursos({ area | areas })`;
   - campos: `id`, `nome`, `fonte` (`federal`, `estadual`, `emenda`, `convenio`), `orgao`, `programa`, `valorMi`,
     `recebidoPct`, `executadoPct`, `prazoExecucao` e `prazoContas`;
   - datas fixas por `GC.relogio.data(...)`, valores escalados pela população como o resto do arquivo;
   - o compromisso ligado vem pelo título em `GC.data.secretarias[a].metas`, e o teste confere que o título existe;
   - calculados: `saldoMi`, `diasParaPrazo`, `situacao` (`risco_devolucao`, `atencao`, `em_dia`, `concluido`) e
     `emRiscoMi`.
3. **Licitações** em `js/data-licitacoes.js` (`GC.licitacoes`, logo depois de `js/data-contratos.js`):
   - campos: `id`, `objeto`, `modalidade`, `programa`, `valorMi`, `fase` (Planejamento, Edital publicado,
     Propostas, Julgamento, Homologada), `conclusaoPrevista`, e `contratoId` ou `recursoId`;
   - o `ct-ambulancia` dela entra em `js/data-contratos.js` com `programa` (`sau-hospitalar`), vencendo em 76 dias e com
     o SLA na meta, para não mudar as listas de "fora do SLA" e "vence em 60 dias". Não há segunda lista de contratos.
4. **Cobertura do contrato** dentro de `GC.contratos.avaliar`, levando em conta o encaminhamento já registrado:
   - prorrogar, emergencial ou encerrar: coberto pela decisão;
   - `licitar` sem licitação cadastrada: "decidido, licitação não aberta";
   - com licitação: a conclusão prevista contra o `fimVigencia`, que dá "termina antes" ou "não termina a tempo";
   - sem nada: "sem licitação aberta".

   A cobertura entra no `porque`. "Não termina a tempo" sobe a `urgencia`. A janela é a nossa (90 dias), não a
   dela (120).
5. **Os limites viram regras medidas**, editadas em `#/regras`, sem diálogo próprio:
   - fonte nova `recurso` em `GC.FONTES_MEDIDAS` (`porAlvo: true`, ponto no Paço Municipal), com as métricas
     `recurso_prazo_dias`, `recurso_executado_pct` e `recurso_contas_dias`;
   - na fonte `contrato`, a métrica `contrato_sem_cobertura` (sim ou não): contrato a 90 dias ou menos do fim sem quem
     o substitua a tempo. Ficou no lugar da `licitacao_folga_dias` da proposta, que não dizia nada do contrato sem
     licitação, o caso mais comum;
   - regras de fábrica, todas com `medir: false` e um tipo cada:
     - "recurso em risco de devolução": prazo ≤ 90 dias e executado < 70%;
     - "recurso em atenção": prazo ≤ 180 dias e executado < 50%;
     - "contrato sem licitação a tempo";
   - sem modelo em `GC.MODELOS_ALERTA_MAIA`: cada tema da Maia tem uma expressão de alerta só, e as de orçamento e
     contratos continuam as de antes;
   - o atraso da pasta continua sendo `execucao_atraso_pp` (15 p.p.), não os 20 p.p. dela;
   - os limites ficam em `GC.orcamento.LIMITES_RECURSO`, e o teste confere que as regras de fábrica usam os mesmos,
     para tela e alerta nunca discordarem.
6. **Ofício e memorando com a Maia** em `js/ia/rascunhos.js`, no formato dos rascunhos de hoje (`tipo`, `titulo`,
   `texto`, `resumo`):
   - `oficioRecurso(r)`: ao órgão, pedindo prorrogação do prazo;
   - `memorandoContrato(c)`: à secretaria, sobre o contrato sem licitação a tempo;
   - os trechos a confirmar vêm marcados (`[Confirmar …]`) e listados em `confirmar: []`;
   - o envio do ofício se registra pelo `acionarOrgao` (tipo `orgao`) na ocorrência criada pela regra do recurso.
     Entra a chave `uniao` em `GC.ORGAOS_EXTERNOS`;
   - o memorando usa a cobrança que já existe, sem fluxo novo.

### Telas

- **`#/orcamento`** (cidade e pasta):
  - bloco "Recursos de fora", com filtro por fonte e o botão do ofício nos em risco;
  - número de valor em risco no topo;
  - a ficha do programa lista os recursos dele.
- **`#/contratos`:**
  - a ficha mostra a licitação: fase, conclusão prevista e o selo de cobertura;
  - vista nova `ver:sem_cobertura`;
  - lista por fase em `#/contratos/licitacoes`.
- **Setor:** já vê só a pasta, pelo `GC.rotaDoPerfil`.
- **Maia:** as falas de recurso no `js/ia/tema-orcamento.js` (ordem 157) e as de licitação no
  `js/ia/tema-contratos.js` (ordem 42). Ações prontas "Tem recurso que pode ser devolvido?" e "Contratos sem
  licitação a tempo", cobradas em `tests/maia-acoes.test.js`.
- **Relatórios:** a seção `recursos` no executivo e na secretaria, com `id` fixo.

### Auditoria e testes

- Auditoria: nenhuma chave nova. Gerar o rascunho não é auditado, como os outros rascunhos da Maia; o envio continua
  no `prefeito_orgao` de sempre e as regras nas `regra_*`.
- Testes em `tests/orcamento-recursos.test.js`:
  - todo recurso tem programa que existe e compromisso que existe;
  - situação e regra concordam;
  - a cobertura respeita o encaminhamento;
  - as três cidades carregam.

## Fase 2 · Eixos estratégicos do plano de governo (feita)

### Decisões

1. **O eixo agrupa pastas, não compromissos.**
   - Cada eixo tem `{ id, nome, objetivo, icone, areas[] }`, e uma pasta fica em um eixo só.
   - O compromisso herda o eixo pela `area`. Pasta sem eixo cai em "Outros compromissos".
   - Os 4 eixos dela são o padrão de fábrica: "Cuidar das pessoas", "Educação que transforma", "Cidade segura e
     preparada" e "Cidade que funciona".
2. **Registro** `js/eixos-governo.js` (`GC.eixosGoverno`, `gc.eixosGoverno.<cidade>`, logo depois de
   `js/metas-governo.js`), no molde do sazonal:
   - guarda alterados, criados e removidos, com `doArea(id)`;
   - entra em `registros()` de `js/app/desfazer.js`.
3. **Nenhum número novo:**
   - feito e esperado do eixo são a média do `progressoPct` e do `esperadoPct` de `GC.metasGoverno.lista()`, com
     o concluído valendo 100;
   - a cor usa os mesmos limites do compromisso (`LIMITE_CRITICO_PP` 40 e `LIMITE_ATENCAO_PP` 15 de
     `js/metas-governo.js`, exportados);
   - o dinheiro é `GC.orcamento.execucao({ areas: eixo.areas }).cidade` (pago contra a dotação atual), com rótulo
     próprio para não se confundir com o esperado do compromisso;
   - função pura `GC.resumoEixo(eixo, metas)`.
4. **Tela** `#/metas`:
   - cartões dos eixos no topo, só sem filtro de pasta;
   - vista nova "Por eixo" em `VISTAS`;
   - "Editar eixos" (nome, objetivo, ícone, pastas, eixo novo ou retirado) com `GC.confirmar` e "Desfazer".
5. **PDF do plano:** tipo novo `plano` em `GC.montarRelatorio` (`#/relatorios/plano/<- | área>/<período>`):
   - indicadores do placar por situação e uma seção por eixo (`eixo-<id>`), com feito × esperado e a tabela dos
     compromissos;
   - PDF, Word e marca saem de `js/tela-relatorios.js` e `js/relatorio-formatos.js`, sem o jsPDF à mão dela.
6. **Permissão** `meta_governo.editar`, sem chave nova. **Auditoria** `meta_governo_eixos` (grupo `metas`). O PDF cai
   no `relatorio_exportado` de sempre.

### Testes

- `tests/eixos-governo.test.js`:
  - uma pasta em um eixo só;
  - a média bate com a lista;
  - o "Desfazer" funciona.
- Os ids do relatório `plano` (`eixos`, `eixo-<id>`, `compromissos` e os cinco indicadores) ficaram em
  `tests/eixos-governo.test.js`: o `tests/relatorios-personalizar.test.js` carrega sem o plano de governo.

### Como ficou

- O editor salva o conjunto inteiro de uma vez (`salvarTodos`): a escolha "em que eixo fica cada secretaria" é um
  seletor por pasta, então uma pasta nunca fica em dois eixos.
- Só retirar um eixo que existe pede confirmação; o resto salva direto, com "Desfazer".
- O relatório do plano diz "Situação em <dia>" no lugar do período: o período não muda os números.
- O eixo mostra a contagem de críticos mesmo quando a média está em dia (a média pode esconder um compromisso
  crítico).

## Fase 3 · Perfil "só acompanha" e o modo resumido no Jeito de usar (feita)

### Problema

O workshop pediu visões simples e completa para gestores com familiaridade diferente com tecnologia. O nosso
Jeito de usar muda o modo (Mapa, Cartões, Lista), mas não a quantidade de informação dentro de cada tela. Também
não há perfil para quem só acompanha, como o vice-prefeito.

### Decisões

1. **Um campo novo no Jeito de usar, sem segunda personalização.**
   - Em `js/uso.js`, o campo `detalhe: 'completo' | 'resumido'` passa pelos níveis de sempre:
     fábrica → fábrica do nível → prefeitura → perfil → pasta → pessoal.
   - De fábrica: `completo`. O diretor de unidade (`GC.USO_FABRICA_NIVEL.unidade`) abre `resumido`, junto com a lista.
   - As chaves `uso.*` e a auditoria `uso_padrao`/`uso_preparar` servem como estão.
2. **Blocos por tela.** Novo `js/resumo-telas.js` + `css/resumo-telas.css`, a partir do dela:
   - cada tela declara blocos com nome; o resumido esconde os de detalhe e encurta as listas;
   - uma faixa abaixo do cabeçalho diz o que ficou de fora e tem dois botões:
     - "Ver a tela completa": vale só para a visita;
     - "Personalizar": abre `#/jeito/tela:<id>`;
   - a pessoa liga e desliga blocos só no nível pessoal (`blocos: { <tela>: { <bloco>: bool } }`, só o que difere).

   O que o resumido esconde:

   | Tela | Fica de fora |
   |---|---|
   | Secretarias | colunas do ranking além de abertas, atrasadas, no prazo e plano; "Resolvidas recentemente" |
   | Secretaria | gráfico do ano, Unidades, Equipes agora, Metas pactuadas |
   | Gabinete de crise (lista) | decisões além das 3 primeiras; previsão e áreas de risco |
   | Relatórios | "Montar o relatório" e as tabelas detalhadas |
   | Entregas | filtros, meses e linha do tempo |
   | Sazonal | o ano inteiro e a tabela de compromissos |
   | Demandas | busca e filtros; além de 5 por grupo |
   | Central de alertas | filtros, novidades, recorrentes, seleção em lote; além de 10 |
   | Indicadores | vistas e filtros; só os fora da meta |
   | Orçamento | recursos, contratos e licitações num botão (depende da fase 1) |
   | Plano de governo | abre na vista "Por eixo" (depende da fase 2) |

   Comunicação, ouvidoria, participação, contratos, cobranças e prazos não têm blocos nesta fase.
3. **"Só resumido" é trava do perfil, não preferência.** No `usoPainel` vence o último nível, então o pessoal
   derrubaria uma preferência.
   - O perfil ganha `travas: { detalhe: 'resumido' }`, no molde do `telas` da comunicação, em
     `GC.PERFIS_SISTEMA`, `GC.PERFIS_FABRICA` e no ajuste de `vd-perfis`.
   - `GC.usoAtual()` aplica a trava depois do nível pessoal. Em `#/jeito`, o travado aparece com cadeado.
   - Perfil com `usuarios.gerir` ou `perfis.gerir` não pode ter trava (Usuários só abre completo).
   - A tela Perfis de acesso edita a trava, com a auditoria `perfil_editar` de sempre.
4. **Perfil do sistema "Acompanhamento (só leitura)"** (`id: 'acompanhamento'`):
   - visão `cidade`, `pagina: 'painel'`, `travas: { detalhe: 'resumido' }`;
   - só `acompanhar.seguir` e `aparencia.pessoal`, com alcance cidade. Não cobra, não delega e não age;
   - usuário de demonstração Otávio Lins, vice-prefeito, numa lista própria em `js/data-usuarios.js`, como a da
     comunicação (`perfil: 'prefeito', papel: 'acompanhamento'`), com atalho na tela de entrada;
   - o `GC.papelDe` não muda: o `js/perfil.js` já lê o papel de quem tem perfil próprio;
   - auditar os lugares que testam `GC.visaoDe(...) === 'cidade'` para mostrar Cobrar ou Delegar sem passar por
     `GC.pode`.
5. **Resumo do dia** (`js/resumo-dia.js`), sem cartão novo:
   - ganha `manchete` e `sub` montadas dos dados (ex.: "8 ocorrências críticas, 6 com prazo estourado",
     "Limpeza Urbana e Saúde concentram os atrasos");
   - no resumido, ganha também as linhas do plano por eixo e do orçamento;
   - no resumido, abre sozinho e fica aberto até a pessoa fechar.

### Testes

- `tests/uso.test.js`: o `detalhe` passa pelos níveis, a trava vence o pessoal e os `blocos` guardam só a diferença.
- `tests/permissoes.test.js`: asserts próprios do perfil novo, sem mudar `tests/helpers/permissoes-legado.js`.
- Os testes de usuários e perfis que contam itens.

### Como ficou

- Os blocos são declarados por seletor em `GC.BLOCOS_TELAS` e marcados por um observador no `#sobre`: nenhuma tela
  mudou. Os testes do perfil e do resumido ficaram em `tests/resumo-telas.test.js` (o `tests/permissoes.test.js` e o
  `tests/uso.test.js` não precisaram mudar).
- Indicadores ficaram de fora: moram na gaveta de baixo, não numa tela de `#sobre`.
- No Orçamento, o resumido esconde os recursos de fora do tesouro e os remanejamentos já decididos (contratos e
  licitações já moram em outra tela).
- O secretário e o diretor de unidade também gerenciam usuários (da pasta), então só o Acompanhamento e os perfis
  criados podem ter a trava.
- "Ver a tela completa" vale até sair da tela. Com a trava, o botão da faixa diz "Escolher o que aparece".
- Ligar ou desligar um bloco grava na hora e não vai à auditoria (é escolha pessoal).

## Fase 4 · Maia: voz, governança e fontes (feita)

### Voz

- `js/voz.js` + `css/voz.css`, nas três conversas (painel, portal do cidadão e portal do servidor), depois de
  quem monta cada conversa.
- **Microfone:**
  - reconhecimento de fala do navegador em `pt-BR`; o texto aparece no campo e é enviado quando a pessoa para;
  - sem suporte (Firefox), o botão não aparece;
  - microfone negado mostra o erro com o caminho para resolver, no padrão de `js/formularios.js`.
- **Alto-falante:**
  - lê as respostas novas, nunca as restauradas (`.msg-restaurada`);
  - uma só dona da fala, `GC.falaMaia` (`falar`, `parar`, `vozPtBR`), que o player do resumo em áudio de
    `js/chat.js` também passa a usar. Hoje um `cancel()` corta o outro;
  - o texto passa por `GC.textoAssistente` e tira fontes e selos;
  - a escolha fica em `gc.maia.voz`, só no aparelho.
- **Ícones:** pelo `GC.icone`. Se entrar emoji em texto, ele ganha ícone em `js/icones.js`.
- **Privacidade:** no Chrome o reconhecimento passa pelo servidor do Google. A `privacidade.html` passa a dizer isso,
  e o texto da tela não promete que "nada sai do aparelho".

### Governança da Maia (`#/governanca`)

- **O que a Maia pode fazer em cada perfil** fica no catálogo real, não numa matriz paralela:
  - chaves `maia.rascunho`, `maia.sugerir_acao`, `maia.voz` e `maia.abrir_pedido` em `GC.PERMISSOES`, com alcance
    em `GC.PERFIS_SISTEMA` (incluindo comunicação, servidor e o perfil novo);
  - a tela Perfis de acesso edita;
  - `GC.acoesProntasMaia` filtra por elas.
- **Princípios travados** em `GC.PRINCIPIOS_MAIA`, só leitura na tela: "não publica sozinha" e "não mostra dado
  pessoal". Os testes cobram que `GC.conferirPost` bloqueia dado pessoal e que `GC.comunicacao.aprovar` nunca
  aceita o autor.
- **Registro do que a Maia fez.** Hoje a Maia não audita nada. Passa a auditar só o que tem efeito:
  - `maia_arquivo`: arquivo montado;
  - `maia_acao`: alerta, cobrança ou camada criados pela conversa;
  - `maia_resposta`: tema, fontes, nível de confiança e idade do dado, nunca o texto da pergunta. É rotina
    escondida, como as entradas, e junta por pessoa e dia.

  Grupo novo `maia`, lido por `GC.filtrarAuditoria`.
- **Conformidade**, toda derivada, sem caso escrito à mão:
  - respostas com dado de mais de 24 h, o mesmo corte do "dados de…" do chat;
  - publicações da Maia em revisão perto da data (`GC.comunicacao`);
  - regras criadas pela Maia ainda em rascunho (`GC.regrasAlerta`).
- **Onde fica:** `js/tela-governanca.js` + `css/governanca.css`, menu ⋯ (Administração), para quem tem
  `perfis.gerir`.

### Fontes e integrações (`#/fontes`)

- **De onde vem a lista.** Os temas da Maia já declaram 73 fontes distintas em `origem.fontes`. A tela sai delas:
  - `GC.fontesDaMaia()` em `js/fontes-dados.js` dá fonte → temas, áreas e consulta;
  - um catálogo pequeno `GC.FONTES_DADOS` diz `sistema`, `tipo` de chegada, `prazoMin` e `area`. O teste cobra
    que ele cobre todas as fontes declaradas;
  - a lista agrupa por órgão.
- **Frescor.** Hoje ele é por pasta (`GC.data.basesSecretarias[área].atualizadoHaMin`); as fontes de fora ganham o
  próprio.
  - Tela, rodapé "dados de…" e conformidade leem o mesmo valor.
  - A confiança da Maia (`js/ia-roteiro.js`) passa a ler por fonte. É um commit pequeno e separado, porque
    `ia-roteiro.js` e `chat.js` são compartilhados.
- **"Pedir atualização"** vira demanda de verdade:
  - `GC.tarefas.passar` para a pasta da fonte, com prazo = `prazoMin`;
  - contexto novo `fonte` em `GC.CONTEXTOS_TAREFA`;
  - permissão `tarefa.passar` e auditoria `tarefa_passar` de sempre.
- **Quem vê:** menu ⋯. O setor vê só as fontes da pasta.

### Como ficou (fase 4)

- O catálogo de fontes é por prefixo (o sistema de onde a fonte vem), com exceções por fonte e um nome legível
  para cada uma; o teste cobra que as 75 fontes dos temas têm catálogo e nome.
- A confiança da Maia continua lendo a idade das pastas e passa a somar a da fonte de fora mais velha (INMET,
  CAGED, SIOPE…). Ficou num trecho pequeno do `confiabilidade` em `js/ia-roteiro.js`.
- `maia.abrir_pedido` está no catálogo, no perfil da comunicação e no do cidadão; o portal ainda não confere a
  chave (o cidadão sempre tem).
- Os botões de voz só aparecem para quem tem `maia.voz`; a escolha de ler em voz alta é por aparelho.
- Publicação "da Maia" na conformidade é a que nasceu de uma pauta sugerida por ela (fora as de crise).

## Fase 5 · Portal do Cidadão: entrada mais fácil (feita)

O portal continua uma página só, com seções. Cada item novo é uma seção ou um bloco de seção que já existe.

| Item | Onde entra | Lê de |
|---|---|---|
| Barra de acessibilidade (A, A+, A++, alto contraste, "Ouvir os avisos") | topo do `cidadao.html`, `js/portal-acessivel.js` + `css/portal-acessivel.css` | O mesmo `data-letra`/`data-contraste` e `css/leitura.css` do painel (nunca no mapa). "Ouvir" usa `GC.falaMaia` da fase 4. Escolha em `gc.portal.acessivel` |
| Mais procurados | capa | Links para `#/pedir`, `#/servicos/remedio`, `#/creche`, `#/iptu`, `#/agendar/cras_atendimento` e `#/pedidos` |
| Remédio no posto | bloco "Onde tem hoje" na ficha `#/servicos/remedio` | `GC.medicamentos` (tem, tem pouco, em falta) |
| Simulação de benefícios | item `beneficios` no `GC.CARTA_SERVICOS` | Função pura `GC.simularBeneficios` em `js/data-servicos-cidadao.js`. Termina no agendamento do CRAS |
| Refis do IPTU | dentro de `#/iptu` | Função pura `GC.simularRefis(valor)`. Com conta, as cotas vencidas de `GC.iptuDemo` |
| Onde ser atendido | seção `#sec-regiao`, rota `#/onde` em `SECOES` | Regionais por `GC.regionaisAtendimento()`. Posto pelas unidades de `GC.SERVICOS_AGENDA`. Movimento de `js/portal-movimento.js`. Telefone por `GC.telefonePrefeitura()` |

- **Nada de semente de pedidos** no registro compartilhado. A conta de demonstração já traz pedidos.
- **Testes:** `tests/portal-privacidade.test.js` e funções puras de benefício e Refis.

### Como ficou (fase 5)

- A letra maior do portal usa os mesmos atributos do painel, com regras próprias em `css/portal-acessivel.css`: o
  `zoom` vale no texto da capa, nas seções, na folha e na conversa da Maia, nunca no mapa.
- As regionais são tiradas do mapa: o bairro Centro e, para os outros, o lado em que ficam (Norte, Sul, Leste,
  Oeste). Regional sem UBS ou CRAS diz que atende a mais perto.
- Benefícios e Refis usam valores de referência da demonstração (salário mínimo, linha do Bolsa Família, multa e
  juros) e a tela diz que é orientação; nada vai a registro nenhum (o teste confere).
- O "Remédio no posto" lê as farmácias das UBS, as mesmas do agendamento e da camada Farmácias do painel.

## Ordem e dependências

1. Fase 1 (orçamento) e fase 2 (eixos) são independentes e podem andar em paralelo.
2. A fase 3 usa as duas para o Orçamento e o Plano no modo resumido. Ela pode começar antes, com essas duas linhas
   da tabela por último.
3. Na fase 4, a voz vem primeiro, porque a governança usa `maia.voz` e o portal usa `GC.falaMaia`.
4. A fase 5 usa a fala da fase 4. O resto dela é independente.

Arquivos compartilhados tocados: `index.html` (tags), `js/ia-roteiro.js` e `js/chat.js` (fase 4) e
`js/data-orcamento.js` (fase 1). Cada um em commit pequeno, como pede o `CLAUDE.md`.

## Dúvidas abertas

1. **Pisos e recurso vinculado.** Recurso federal da Saúde não conta para os 15%. O cálculo do piso precisa
   separar a fonte do pagamento, ou a tela deixa isso declarado. Qual dos dois?
2. **Peso dos eixos.** A média simples dá o mesmo peso a compromissos pequenos e grandes. Pesar pela dotação?
3. **Regionais de atendimento.** Não há fonte. A proposta é reaproveitar a divisão de oeste a leste de
   `js/cidade.js`, mas isso não é uma fonte oficial.
4. **WhatsApp de demonstração.** O número `00 90000-0156` faz os botões aparecerem, mas o `wa.me` abre o WhatsApp de
   verdade com um número falso. Alternativa: na demonstração, o botão abre a conversa simulada.
5. **Volume de `maia_resposta`** na auditoria: teto por dia ou só agrupar?
6. **Retorno do órgão.** O ofício pede a prorrogação, mas o novo prazo do recurso só muda quando alguém registra o
   retorno. Isso fica pelo retorno do órgão na ocorrência (`retorno_orgao`, auditoria `orgao_retorno`), ou cada recurso ganha um registro próprio?
7. **Compromisso pelo título.** O vínculo do recurso ao compromisso é pelo título, como no sazonal e nas
   entregas. Trocar por id dos compromissos?
