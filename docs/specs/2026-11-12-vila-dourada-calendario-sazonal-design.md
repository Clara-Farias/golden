# Calendário sazonal: o que cada época do ano pede da prefeitura

Data: 2026-11-12 · Branch: `versao-davi` · Fase 1 de 3

## Contexto

O painel mostra o que está acontecendo agora, mas a prefeitura vive de épocas: as chuvas de verão, a dengue
que vem logo depois, a volta às aulas, a campanha da gripe, a estiagem, o movimento de fim de ano. Muito do
que dá certo numa temporada é feito meses antes (limpar galerias, mutirão contra o mosquito, manutenção das
escolas). O projeto já tem as peças, só que soltas:

- séries de 12 meses por secretaria (`js/data-secretarias.js`) e a de ocupação dos leitos (`js/data-leitos.js`);
- metas presas a uma época ("Limpar 100% das galerias antes das chuvas", 58%, nov/2026);
- a história de começo das chuvas (previsão, áreas de risco, gabinete preventivo) e a dengue na Lagoa Azul (oc-27);
- a regra de surto falando em "média sazonal" (`js/data-alertas.js`), que nunca foi calculada.

## Objetivo

Um calendário que diz, para o mês de hoje: qual temporada está em curso (e quando é o pico), o que precisa
estar sendo preparado agora para a próxima, e se as metas ligadas a essa preparação estão em dia. Visível num
widget do painel e respondido pela Maia ("o que vem por aí?").

## Decisões

1. **Peça transversal, não domínio.** `js/data-sazonal.js` (`GC.data.sazonal`, `GC.sazonal`), como o
   `data-gestao.js`. Carrega depois de `data-secretarias.js`, porque lê as séries já ajustadas à cidade.
2. **Uma fonte por número.** Temporada com série (`fonte: { area, serie }`) tem os meses e o pico **calculados**
   da mesma série que a tela da secretaria mostra: intensidade 0 a 1 por mês (o pior valor = 1, conforme
   `ruim: 'alto' | 'baixo'`), pico = mês de intensidade 1, temporada = meses seguidos em volta do pico com
   intensidade ≥ 0,4. Nada de curva escrita só para o calendário. Épocas sem série na base (dengue, gripe, volta
   às aulas, estiagem, fim de ano) são **marcos** escritos à mão, só com os meses: o calendário não inventa
   intensidade para elas.
3. **Mês do cenário.** Os dados contam uma história de novembro. O "mês de hoje" do calendário é o mês da
   âncora do relógio (`GC.relogio.mesCenario`, 0 = jan), e a série de 12 meses é lida com o último ponto no mês
   anterior a ele. Assim calendário, séries e narrativa batem em qualquer dia em que a demo for aberta.
   (Os rótulos de `GC.relogio.meses(n)` ainda seguem a data real: corrigir isso é um commit à parte.)
4. **Preparação com antecedência.** Cada temporada tem `preparo` (meses antes do início) e `acoes`. Uma ação
   pode citar uma meta do plano (`meta: { area, titulo }`): o calendário mostra o progresso dela e marca
   "atrasada" quando a temporada já começou e a meta não está concluída.
5. **Situação no mês:** `pico`, `temporada`, `preparo` ou `fora`. "Próximas" são as que começam nos próximos
   3 meses e ainda não estão em preparo.
6. **Um clima só.** As três cidades usam o clima da Vila Dourada (Sudeste). A grande tem litoral no Nordeste,
   mas copia as séries e a chuva prevista de agora da Vila Dourada: dar a ela a quadra chuvosa de fevereiro a maio
   (e seca em novembro) contradiria o cenário ao vivo. Só faz sentido junto com uma previsão e séries próprias
   para ela; até lá, fica de fora.

## Temporadas da Vila Dourada (fase 1)

| id | Nome | Área | Base | Preparo |
|---|---|---|---|---|
| `chuvas` | Chuvas de verão | defesa_civil | série de alagamentos | 3 meses: galerias, sirenes, plano de contingência |
| `internacoes` | Pico de internações | saude | série de ocupação dos leitos | 2 meses: leitos de retaguarda, escala |
| `dengue` | Dengue e arboviroses | saude | marco (fev a mai) | 3 meses: mutirão contra o mosquito, soro e paracetamol |
| `volta-aulas` | Volta às aulas | educacao | marco (fev) | 2 meses: manutenção das escolas, transporte escolar |
| `gripe` | Campanha da gripe | saude | marco (abr a mai) | 2 meses: vacinas e salas de vacinação |
| `estiagem` | Estiagem e queimadas | defesa_civil | marco (jul a set) | 2 meses: aceiros, brigada |
| `fim-de-ano` | Movimento de fim de ano | seguranca | marco (dez) | 1 mês: Guarda e trânsito no Centro |

## Peças (fase 1)

| Arquivo | O quê |
|---|---|
| `js/relogio.js` (pequeno) | `mesCenario`: mês da âncora (0 a 11). |
| `js/data-sazonal.js` (novo) | `GC.data.sazonal` (temporadas escritas) e `GC.sazonal`: `temporadas(mes)`, `agora(mes)` → `{ mes, emPico, emTemporada, emPreparo, proximas, atrasadas }`, `NOMES_MES`. |
| `js/widgets/sazonal.js` (novo) | Widget `sazonal`, ordem 370, categoria `gestao`: faixa dos 12 meses, o que está em curso, o que preparar agora (com metas) e o que vem depois. |
| `css/dominios/sazonal.css` (novo) | Estilo do widget. |
| `js/ia/tema-sazonal.js` (novo) | Tema `sazonal`, ordem 190: "o que vem por aí", "próximos meses", "temporada", "preparar". |
| `js/ia/acoes-prontas.js` | Ação "O que preparar para os próximos meses" no grupo Entender. |
| `tests/sazonal.test.js` (novo) | Pico e meses batem com a série; marcos válidos; situação muda com o mês; meta atrasada. |

## Fase 2: tela `#/sazonal`

`#/sazonal` (mês de hoje) ou `#/sazonal/<jan…dez>` (outro mês). Em `js/tela-sazonal.js` + `css/sazonal.css`:

- **Números do mês olhado:** em curso, preparar agora e metas de preparo atrasadas.
- **O ano:** uma linha por temporada, agrupadas por secretaria. Clicar num mês olha aquele mês; clicar numa
  temporada abre o detalhe.
- **Em <mês>:** os mesmos cartões do widget (`GC.sazonalUi`).
- **Detalhe:** por quê, meses de preparo, de onde vem o pico (barras da série, com o pior mês em destaque) ou o
  aviso de que é data conhecida, sem série; o que fazer, as metas, "Ver no mapa" e a Maia.
- **Metas de preparo:** todas as metas do plano ligadas a temporadas, com o progresso e a situação no mês olhado.

Perfis: o gestor geral vê tudo. O gestor do setor vê a cidade inteira, com a pasta dele primeiro e as outras
esmaecidas (as épocas são contexto para todos). O cidadão não abre a tela. Portas: menu lateral, busca,
"Abrir o calendário do ano" no widget e a ação "Abrir o calendário" nas respostas da Maia (`abrirTela`).
"Ver no mapa" liga a camada pelo próprio interruptor do painel Camadas, respeitando `podeCamada`.

## Fase 3: as pontas

- **Resumo da semana** (`js/resumo-semana.js`): `resumoDaSemana` devolve `temporada: { texto, atrasadas }` no
  recorte de secretarias (null quando a pasta não tem época agora); o cartão mostra a linha "Época do ano" com
  o link para `#/sazonal`.
- **Telão** (`js/telao/cena-sazonal.js`, ordem 60): a temporada em curso com o pico, o que está em preparo e
  até duas metas atrasadas. Segue o filtro de secretarias do mapa; sem nada no recorte, é pulada (`disponivel`).
- **Portal do Cidadão:** cada temporada ganha `cidadao`, a dica ao morador (sem meta nem ação interna; `{tel}`
  vira `GC.telefonePrefeitura()`). `GC.sazonal.paraCidadao()` lista as em curso e as em preparo que têm dica;
  `GC.conteudoCidadao` devolve `epoca` e o portal mostra "Fique atento neste mês" depois dos avisos. Pico de
  internações não tem dica (é capacidade dos hospitais, não algo que o morador faça). `cidadao.html` carrega
  `js/data-sazonal.js`.

**Fora:** a "média sazonal" da regra de surto. A dengue é um marco, sem série mensal de casos na base;
calcular uma média seria inventar o número. Entra quando houver a série de casos suspeitos por mês.
