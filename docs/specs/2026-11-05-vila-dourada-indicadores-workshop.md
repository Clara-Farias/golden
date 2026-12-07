# Vila Dourada — Indicadores e alertas do workshop (04/11) · Agrupamento e plano

Fonte: chat do Meet "Workshop - Projeto Vila Dourada - 4 de nov." (09:00–12:00) e o resumo do Gemini.
Legenda: **Amarelo** = risco/alerta (algo a agir) · **Verde** = indicador/visualização (algo a acompanhar).
Status no protótipo v3: ✅ já tem · 🟡 parcial · ❌ falta · ⛔ fora do escopo do painel do gestor.

## Resultado das votações

**1ª rodada (áreas):** Saúde e Segurança foram as mais votadas, seguidas de Transporte.

**2ª rodada (indicadores, 2 votos por pessoa, 9 pessoas):**

| Opção | Votos | Quem |
|---|---|---|
| Saúde — leitos ocupados e vagas | **8** | Tobias, Ana, Victor, Felipe, Giovanna, Uriel, Pedro, Francisco |
| Indicadores de segurança | **6** | Tobias, Victor, Gustavo, Giovanna, Uriel, Pedro |
| Defesa Civil — risco de ocorrência climática | 3 | Ana, Felipe, Gustavo |
| Obras atrasadas × no prazo | 1 | Francisco |
| Mapa de eventos | 0 | — |

Decisões registradas no resumo: **Saúde e Segurança são as camadas prioritárias**, com indicadores
quantitativos. A demonstração terá **3 cidades fictícias de tamanhos diferentes** (pequena, média e grande).

## Itens agrupados por área

### Saúde — prioridade 1
| Item | Tipo | Quem citou | Status |
|---|---|---|---|
| Leitos ocupados × vagas (hospitais/UPAs) | Verde | votação | ❌ só há lotação de UBS |
| Superlotação em UPAs/hospitais | Amarelo | Felipe, Victor | 🟡 regra `ocupacao_ubs > 90%`, sem hospital/UPA |
| Atraso em atendimento | Amarelo | Francisco | 🟡 espera média nas UBS |
| Atendimentos por dia, por tipo | Verde | Victor | ❌ |
| Gestão de medicamentos/estoque (ruptura; IA prevendo demanda) | Amarelo | Ana | ❌ |
| Ambulâncias: rodando, em manutenção, preventiva agendada | Verde | Victor | ❌ |
| Saúde + Escola + ECA: criança faltando em consulta e escola | Amarelo | Ana | ✅ busca ativa CadÚnico × Saúde × Escola |

### Segurança — prioridade 1
| Item | Tipo | Quem citou | Status |
|---|---|---|---|
| Mapa de calor dos pontos com mais B.O.s | Verde | Victor | 🟡 só aparece quando o Copiloto mostra |
| Roubos | Amarelo | Francisco | ✅ oc-17, regra de média móvel |
| Criminalidade contra crianças e mulheres | Verde/Amarelo | Felipe | ❌ |

### Defesa Civil / Clima — prioridade 2
| Item | Tipo | Quem citou | Status |
|---|---|---|---|
| Alerta de risco climático por região (antes de acontecer) | Amarelo | votação, Victor | 🟡 só ocorrências já abertas |
| Zonas afetadas | Verde | Victor | 🟡 pinos, sem polígono de área afetada |
| Enchente/alagamento | Amarelo | Francisco | ✅ |

### Obras públicas — prioridade 2
| Item | Tipo | Quem citou | Status |
|---|---|---|---|
| Obras atrasadas × no prazo, com alerta de atraso | Amarelo | votação, Felipe | 🟡 "Obras atrasadas: 6" + unidades da Infraestrutura |
| Obras que nunca terminam | Amarelo | Victor | 🟡 (é o "atraso" acima) |
| Mapa de obras com filtro por setor (cultura, saúde…) | Verde | Victor | ❌ |
| Valor do contrato, valor gasto, previsão, tempo em andamento | Verde | Victor, Felipe | ❌ |

### Trânsito e transporte
| Item | Tipo | Quem citou | Status |
|---|---|---|---|
| Buracos na rua (cidadão pode informar) | Amarelo | Felipe, Ana | ✅ App Cidadão |
| Semáforo com defeito | Amarelo | Francisco | ✅ |
| Atraso do transporte público (espera nos pontos) | Amarelo | Ana | 🟡 linha atrasada, sem espera nos pontos |
| Frota de ônibus: rodando, em manutenção, preventiva | Verde | Victor, Ana | ❌ (manutenção é da concessionária: a prefeitura cobra) |
| Postos de combustível vistoriados/adulterados (mapa estilo ANP) | Amarelo/Verde | Victor | ❌ entra em Fiscalização |
| Ajuda para escolher a faixa certa em avenidas | — | Tobias | ⛔ navegação do cidadão |

### Educação
| Item | Tipo | Quem citou | Status |
|---|---|---|---|
| Falta de professor | Amarelo | Francisco | ❌ |
| Evasão escolar | Amarelo | Victor | ❌ (há frequência média) |
| Professores por escola, alunos por escola, frequência por escola | Verde | Victor | 🟡 frequência geral e salas lotadas |
| Alfabetização / ensino médio concluído | Verde | Felipe | ❌ |

### Limpeza urbana
| Item | Tipo | Quem citou | Status |
|---|---|---|---|
| Caminhão de lixo não passou | Amarelo | Francisco | ✅ coleta atrasada |
| Rotas, bairros, dias e horários da coleta | Verde | Victor, Felipe, Ana | 🟡 rotas como unidades, sem traçado no mapa |

### Transversais e ideias soltas
| Item | Quem citou | Status |
|---|---|---|
| Gestão de fiscalização: mapa por categoria, pontos a fiscalizar, fiscalizados (há quanto tempo), atrasados, nº de fiscais | Ana | ❌ boa candidata a camada própria |
| Eventos: ingressos vendidos × público presente | Victor | ❌ (0 votos) |
| Pesquisas de opinião abertas à população da área | Ana | ⛔ produto do cidadão |
| Obras: manejo de equipe e perfil do colaborador | Ana | ⛔ (tema do CRM, não do painel) |
| Primeira tela só com o mapa; seta para expandir | Ana | ✅ é a proposta da v3 |

## Plano para o protótipo

**Fase 1 — Saúde: leitos (8 votos)** · ✅ feita em 05/11. Dados e cálculos em `js/data-leitos.js`, pinos no mapa
(controle "🛏 Leitos"), widget `leitos`, alerta oc-13 ligado à UTI do Hospital Municipal e indicador na Secretaria
de Saúde. Testes em `tests/leitos.test.js`.
- Dados: hospitais e UPAs da cidade com leitos totais/ocupados por tipo (UTI, enfermaria, pediátrico),
  série de 12 meses e atendimentos/dia por tipo.
- Mapa: pino de unidade colorido pela ocupação; filtro "Leitos" na gaveta de filtros.
- Alertas novos: `ocupacao_uti > 90%`, `ocupacao_leitos > 85% por 2 h`, `upa.espera > 4 h`.
- Widget `leitos` no dashboard: ocupação geral, vagas livres agora e unidade mais cheia.
- Secretaria de Saúde: indicador "Leitos ocupados" e unidades com leitos.

**Fase 2 — Segurança (6 votos)** · ✅ feita em 05/11. Dados e cálculos em `js/data-seguranca.js`, controle
"🔥 B.O.s (30 dias)" no mapa, widget `seguranca`, visualização pronta "Segurança" e indicador na Secretaria.
Decisão: violência contra mulheres e crianças aparece **só agregada por bairro** (destaque no mapa), nunca como
ponto. Testes em `tests/seguranca.test.js`.
- Mapa de calor de B.O.s como camada fixa (liga/desliga na legenda), não só via Copiloto.
- Indicador e recorte "violência contra mulheres e crianças" (série + bairros com mais casos).
- Widget `seguranca`: ocorrências do dia, variação e bairro mais crítico.

**Fase 3 — Defesa Civil: risco previsto (3 votos)** · ✅ feita em 05/11. 6 áreas de risco e previsão de chuva em
`js/data-risco.js`. Regra: deslizamento soma a chuva das últimas 72 h com a prevista; alagamento usa só a prevista.
Até 6 h para passar do limiar = risco alto; até 24 h = médio. Área "atingida" = tem alagamento/deslizamento aberto
dentro dela. Controle "⚠ Áreas de risco" no mapa, widget `risco` com alerta preventivo (área alta ainda não
atingida: Morro da Vila Nova), widget na visualização "Chuva e obras" e indicador na Defesa Civil.
Testes em `tests/risco.test.js`.
- Polígonos de áreas de risco com nível previsto (chuva prevista × área mapeada), alerta preventivo
  ("risco alto em 6 h no Alto da Serra") e área afetada desenhada no mapa.

**Fase 4 — Obras** · ✅ feita em 05/11. 12 obras em 7 setores em `js/data-obras.js` (6 atrasadas, como o
indicador da Infraestrutura). Situação: paralisada (atrasada e sem avanço há mais de 60 dias), atrasada, no prazo,
concluída. Alerta de "pago à frente do feito" (15 p.p. ou mais). Controle "🏗 Obras" no mapa, widget `obras` com
chips de setor que filtram o widget e o mapa, widget na visualização "Chuva e obras". As obras se ligam às
outras fases: a nova ala de UTI do Hospital Municipal (leitos) e a contenção da encosta do Alto da Serra (risco).
Testes em `tests/obras.test.js`.
- Camada de obras: no prazo × atrasada, filtro por setor, detalhe com contrato, gasto, previsão e dias em andamento.

**Fase 5 — 3 cidades fictícias** · ✅ feita em 05/11, em `js/cidade.js`. Decisões:
- **Seletor no mesmo protótipo** (respondendo à pergunta 2): fica no cabeçalho, ao lado do relógio. A troca recarrega
  a página com `?cidade=pequena|media|grande` e o navegador lembra a última escolhida.
- **Cara de cidade real (revisto em 05/11):** pequena e grande não são mais grades retangulares. Têm contorno irregular,
  bairros menores no miolo e maiores na periferia (1, 2 ou 4 quarteirões), e o número de bairros acompanha o porte.
- **Pequena: Arraial do Sol, 22 mil hab., 7 bairros.** Alto da Serra, Centro, Lagoa Azul e Vila Nova + São Benedito, Beira Rio
  e Sítio Novo, num núcleo ao longo da estrada. Os novos ganham ocorrências e escola do molde, mas nada de hospital ou obra.
- **Média: Vila Dourada, 250 mil hab., 25 bairros** (o porte sugerido no plano original). Os 8 bairros escritos à mão
  ficam no miolo, na mesma disposição, com a mesma população e tudo o que acontece neles (ocorrências, leitos, obras,
  escolas, frota): o roteiro da demo não muda. Em volta, 17 bairros novos e mais calmos: nenhuma ocorrência nova, escola
  em dia em 1 a cada 2 e área de risco em 1 a cada 4. Mudam só os totais que somam a cidade toda (B.O.s, violência,
  coleta no prazo), porque a população cresceu.
- **Grande: Nova Aurora, 2,5 milhões de hab., 123 bairros** (Fortaleza tem 121), gerados com litoral ao norte e o Centro perto
  da praia. Os 8 bairros da Vila Dourada ficam espalhados pela cidade e cada bairro novo copia o perfil do mais próximo
  deles, então a cidade tem regiões (morros a sudoeste, área industrial ao sul). Todo bairro novo ganha escola e 1 a cada 3
  ocorrências do molde; 1 em cada 3 ganha área de risco e obra; 1 em cada 6 ganha hospital ou UPA; 1 em cada 8, base do SAMU.
  Linhas de ônibus cruzam a cidade de leste a oeste e de norte a sul; coleta domiciliar a cada 2 bairros e seletiva por regional.
  B.O.s e violência escalam com a população por bairro. No mapa, nome de bairro que colide some (fica o mais populoso); no
  filtro, o bairro vira uma lista; o widget de satisfação mostra os 8 piores.
- Testes em `tests/cidades.test.js`: geografia, tudo dentro do bairro certo, números coerentes, store, Copiloto e relatórios
  funcionando nas 3 cidades.

Plano original desta fase:
- Pequena (~20 mil hab.), média (~250 mil, porte de Maracanaú/Sobral) e grande (~2,5 milhões, porte de Fortaleza),
  com seletor de cidade. Hoje a Vila Dourada tem 8 bairros e ~170 mil hab. Precisa de escala de bairros, de
  ocorrências e de números proporcional à população.

**Educação (do backlog)** · ✅ feita em 05/11, em `js/data-educacao.js`. Rede de 9 escolas (8 de ensino fundamental + o CMEI
Vila Nova) com alunos, professores lotados × necessários, frequência, evasão, alfabetização no 3º ano e fila.
Escolaridade da população por bairro: 15+ alfabetizados e 25+ com ensino médio.
- **Regra:** a partir de 4 professores faltando, evasão de 6% ou frequência abaixo de 92%, a escola fica crítica; fila de
  50 crianças ou mais também é crítica. Qualquer professor faltando, evasão a partir de 4%, frequência abaixo de 94% ou
  escola acima da capacidade deixam a escola em atenção.
- **Números da Vila Dourada:** 15 professores faltando, o que dá 300 aulas perdidas por semana.
- **Na tela:** controle "Escolas" no mapa (o pino mostra quantos professores faltam), widget `educacao`, visualização pronta
  "Educação" e indicador "Professores faltando" na Secretaria. Nas 3 cidades: 5, 9 e 21 escolas.
- Testes em `tests/educacao.test.js`.

**Frota (do backlog)** · ✅ feita em 05/11, em `js/data-frota.js`.
- **O que tem:**
  - **ônibus**, numa garagem da concessionária Viação Dourada: 120 na frota; hoje 96 de 104 necessários rodando, 11 em
    manutenção, 7 em preventiva e 9 com a preventiva vencida. Há também 14 ônibus acima da idade máxima, que pedem troca;
  - **ambulâncias**, em 4 bases do SAMU: 10 de 12 rodando e tempo de resposta de 14 min (meta 12);
  - **agenda de manutenção**: vencidas, de hoje e próximas;
  - **6 linhas**, com a espera real nos pontos comparada ao intervalo programado e o % de viagens cumpridas.
- **Contrato de concessão** (a manutenção é da empresa e a prefeitura cobra): meta de 95% de disponibilidade e 98% das
  viagens, com multa estimada por ponto abaixo da meta. Hoje: 92% e 95%, multa de R$ 72 mil.
- **Situação de cada linha:** crítica se a espera passa de 1,8× o intervalo programado ou se cumpre menos de 88% das viagens;
  atenção a partir de 1,25× ou abaixo de 95%. A Linha 102 é crítica (é a oc-21).
- **Na tela:** camada "Frota e linhas" (trajetos coloridos, garagem e bases), widget `frota`, visualização "Frota e
  transporte", indicador "Frota de ônibus disponível" na Mobilidade e tema "frota" no Copiloto.
- **Nas 3 cidades:**
  - **pequena:** 12 de 13 ônibus rodando e uma base do SAMU;
  - **grande:** 1.413 de 1.530 ônibus rodando, 10 bases e 4 linhas novas nos bairros novos.
- Testes em `tests/frota.test.js`.

**Rotas da coleta (do backlog)** · ✅ feita em 05/11, em `js/data-coleta.js`.
- **Rotas:** 5 de lixo comum e 2 de seletiva, cada uma com caminhão, bairros, dias, horário, % no prazo em 30 dias e toneladas
  por mês.
- **Hoje (quinta):** 4 rotas com coleta.
  - A Rota Porto e Parque Industrial está **atrasada**: caminhão quebrado e 3 dias sem coleta no Porto (= oc-22).
  - Dois caminhões estão na rua.
  - O "no prazo" ponderado pelas toneladas dá 87%, igual à série da Limpeza.
- **Calendário por bairro** ("quando passa o caminhão no meu bairro?", o pedido da Ana como cidadã): dias e horário do lixo
  comum, dia dos recicláveis e a próxima passagem (hoje, amanhã ou o dia da semana).
- **Na tela:**
  - camada "Coleta de lixo": rotas tracejadas na cor da situação e o caminhão onde está agora;
  - widget `coleta`, com o calendário e cada bairro levando ao mapa;
  - visualização "Limpeza urbana";
  - indicador "Rotas de coleta atrasadas hoje" na Limpeza;
  - Copiloto: sem bairro, responde a situação das rotas; citando um bairro, responde o calendário dele.
- **Nas 3 cidades:**
  - **pequena:** 6 rotas. Bairro herdado só entra numa rota se nenhuma outra do mesmo tipo já o atende, e a rota é renomeada;
  - **grande:** 15 rotas, com 6 de lixo comum e 2 de seletiva novas para os bairros novos.
- Testes em `tests/coleta.test.js`.

**Tour guiado** · ✅ atualizado em 05/11 (`js/tour.js`, 17 passos).
- **Passos novos:**
  - "Camadas: os indicadores no mapa" (5): abre o painel Camadas e sugere ligar Áreas de risco e Coleta de lixo;
  - "Do tamanho da sua cidade" (16): abre o menu ⋯ com o seletor das 3 cidades.
- **Textos atualizados:** Filtros (visualizações prontas), Copiloto (perguntas novas e botão que abre a camada), Dashboard
  (um widget por tema do workshop) e o passo final.
- **Painel Camadas:** Frota e Coleta ganharam contador, como as outras camadas ("1 linha crítica", "1 atrasada").

**Estoque de medicamentos (do backlog)** · ✅ feito em 05/11, em `js/data-medicamentos.js`.
- **O que tem:** 10 itens da lista municipal, com estoque na central de abastecimento (CAF), consumo diário, pedidos em
  aberto e a farmácia de cada UBS.
- **Situação de cada item:** pelos dias de cobertura com o consumo previsto. Em falta (0), crítico (menos de 7 dias),
  atenção (menos de 15) ou sobrando (mais de 60).
- **Previsão da IA**, a ideia da Ana inspirada na C&A: a dengue na Lagoa Azul (oc-27) aumenta o consumo previsto de
  paracetamol (+60%) e de soro (+80%).
  - Item que acaba antes do pedido chegar → **antecipar a entrega**. Exemplo: insulina dura 17 dias e o pedido chega em 20.
  - Sem pedido em aberto → **compra sugerida** para 45 dias.
- **Remanejamento antes de comprar:** a UBS com sobra (mais de 60 dias) cede o que cobre 15 dias da UBS em falta, sem ficar
  com menos de 30 dias. Exemplos: Losartana da Bela Vista para a Central; Amoxicilina da Serra para a Vila Nova.
- **Na tela:**
  - camada "Medicamentos" (o pino da farmácia mostra quantos itens faltam);
  - widget `medicamentos`, com o quadro "Previsão da IA", na visualização Saúde;
  - indicador "Medicamentos em falta nas UBS" na Saúde, no lugar de "Cobertura vacinal";
  - tema "medicamentos" no Copiloto.
- **Nas 3 cidades:** consumo e estoque escalam com a população; as farmácias são as UBS da cidade (4, 6 e 6).
- Testes em `tests/medicamentos.test.js`.

**CadÚnico × Saúde × Escola (do backlog)** · ✅ feito em 05/11, em `js/data-social.js`. Item da Ana (Saúde + Escola + ECA)
e pergunta da proposta "versão clara" (famílias vulneráveis faltando a consultas).
- **Privacidade:** só números agregados por bairro, nunca ponto no mapa. A lista com nomes fica com o CRAS e a UBS do território.
- **De onde vem cada bairro:** a vulnerabilidade sai da escolaridade da população (`data-educacao`) e da satisfação, então vale
  nas 3 cidades sem mexer em `cidade.js`. Dela saem:
  - famílias no CadÚnico (16% a 46% dos domicílios);
  - famílias vulneráveis (renda até ½ salário mínimo por pessoa);
  - vulneráveis com 2 ou mais faltas em consultas nos últimos 90 dias, e quantas delas estão sem celular atualizado no cadastro;
  - crianças de 0 a 14 anos que faltam à consulta e têm frequência escolar abaixo de 75% (a lista de **busca ativa**);
  - % de cadastros atualizados.
- **A história dos lembretes por WhatsApp** (marco de jun. na Saúde): as faltas da cidade caíram de 16,7% para 10,7%, mas as
  das famílias vulneráveis só de 24,3% para 22,7%. Recomendação: busca ativa do agente de saúde com o CRAS e atualizar o telefone.
- **Situação do bairro, relativa à própria cidade:** crítico com taxa de faltas 15% acima da média da cidade; atenção a partir da média.
- **Números da Vila Dourada:** 23.861 famílias no CadÚnico, 12.253 vulneráveis, 861 faltando (7%), 158 crianças em busca ativa,
  cadastro 80% atualizado e 5 bairros críticos.
- **Na tela:**
  - widget `social` ("Busca ativa · CadÚnico"), também nas visualizações Saúde e Educação;
  - "Ver no mapa" destaca os bairros críticos;
  - tema "social" no Copiloto ("faltas em consulta", "lembrete", "CadÚnico", "busca ativa"), com "Transformar em alerta";
  - tabela `assistencia.cadunico_bairro` na tela Dados;
  - indicadores SOC01 (famílias vulneráveis faltando, meta ≤ 5%) e SOC02 (CadÚnico atualizado, meta ≥ 80%) no catálogo.
- Testes em `tests/social.test.js`.

**Backlog (depois das fases):** fiscalização, eventos.

**Copiloto** · ✅ feito em 05/11, em `js/ia-roteiro.js`. Ele agora conhece os indicadores do workshop.
- **Temas novos:**
  - **risco** ("onde vai alagar?", "previsão", "deslizamento"): alerta preventivo e chuva prevista;
  - **leitos** ("UTI", "hospital", "internação"): sugere transferência só para o mesmo tipo de UTI;
  - **obras** ("obra", "paralisada", "contrato");
  - **violência contra mulheres e crianças**: só números por bairro, nunca endereços.
- **Temas reforçados:** segurança (B.O.s de hoje × média) e educação (professores faltando, escola mais grave, evasão e
  escolaridade).
- **Ação nova `abrirCamada`** no contrato da IA: liga a camada no mapa (leitos, risco, obras, escolas, calor dos B.O.s) e
  abre o ponto, limpando a camada da resposta anterior.
- **Sugestões** começam pelos indicadores novos.
- **Testes** em `tests/ia-indicadores.test.js`, nas 3 cidades.

## Perguntas em aberto
1. Leitos: só rede municipal ou também a rede estadual/contratada?
2. As 3 cidades trocam no mesmo protótipo (seletor) ou viram 3 demos separadas?
3. Criminalidade contra mulheres e crianças: mostrar no mapa (dado sensível) ou só no agregado por bairro?
