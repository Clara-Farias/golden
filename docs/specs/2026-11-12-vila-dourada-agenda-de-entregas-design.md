# Agenda de entregas: o que a prefeitura entregou, o que vai entregar e o que está em risco

Data: 2026-11-12 · Branch: `versao-davi` · As 3 fases feitas

## Contexto

Entrega é o dia em que algo começa a servir ao morador: uma obra pronta, um serviço novo, um programa que chega
a um bairro. É o que o prefeito anuncia, inaugura e cobra. O projeto já tem entregas, mas em quatro lugares
que não se conhecem:

- **Conquistas** (`GC.data.conquistas`, `js/data.js`): seis entregas já feitas, escritas à mão. Alimentam a
  camada do mapa, o Resumo da semana, o card "Entrega à população" (`js/ia/cards.js`), o briefing de bairro
  e o resumo em áudio. Só olham para trás.
- **Obras** (`js/data-obras.js`): cada obra tem `previsaoOriginal`, `previsaoAtual`, `avancoPct` e a `situacao`
  calculada (em dia, atrasada, parada, concluída). A previsão só vira "entrega" no widget de agenda, e só nos
  próximos 14 dias.
- **Agenda do gabinete** (`GC.gestao.agenda`, `js/data-gestao.js`, widget `agenda` em `js/widgets-extra.js`):
  reuniões, audiências, prazos, contratos vencendo e "Entrega: <obra>", tudo junto.
- **Metas das secretarias** (`js/data-secretarias.js`): algumas são entregas ("Inaugurar a UBS Bela Vista",
  "Bilhete único digital", "Base da Guarda no Porto"), com prazo em texto (`'out/2026'`).

A mesma coisa aparece repetida sem ligação entre as cópias: a UBS Bela Vista é a obra `ubs-bela-vista`, a
conquista `cq-01` e uma meta da Saúde; a Praça das Flores é a obra `praca-flores` e a conquista `cq-02`.

## Objetivo

Uma agenda única de entregas que responde, para a cidade, para uma pasta ou para um bairro:

1. o que foi entregue (e quando);
2. o que vem nos próximos 30, 60 e 90 dias;
3. o que já passou do prazo ou está em risco de passar.

Visível num widget, numa tela própria (`#/entregas`) e nas respostas da Maia ("o que vamos entregar este mês?").

## Decisões

1. **O que é entrega.** Obra ou serviço que tem um dia de começar a funcionar para o morador. Metas de
   resultado ("Reduzir a espera nas UBS para 60 min", "Reduzir ocorrências em 20%") ficam de fora: não têm
   dia de entrega, têm indicador, e continuam nas metas e nos pactos.
2. **Domínio próprio, calculado das fontes.** `js/data-entregas.js` (`GC.data.entregas`, `GC.entregas`), no
   molde do `data-sazonal.js`. Carrega antes de `cidade.js` (que leva as escritas para os bairros das outras
   cidades) e calcula tudo na hora da chamada, quando obras e metas já estão ajustadas à cidade.
   Obras de Cultura e Esporte (Teatro, Ginásio, Praça) são da Infraestrutura, que executa a obra (decidido em 12/11).
   Uma fonte por número: a entrega de uma obra lê a `previsaoAtual`, o `avancoPct` e a `situacao` do mesmo
   `GC.obras.resumo()` que a tela de obras mostra. Nada de data escrita só para a agenda.
3. **Três origens, sem cópia.**
   - `obra:<id>`: toda obra de `GC.data.obras` vira uma entrega.
   - `escrita`: as entregas que não são obra (serviço, programa), escritas à mão em `GC.data.entregas`, com
     data por `GC.relogio.data`. Podem citar a meta que cumprem (`meta: { area, titulo }`, como no sazonal).
   - As **conquistas** deixam de ser uma lista à parte e passam a ser a parte "entregue" da agenda. Elas
     mantêm os ids `cq-*` (mapa, cards e Resumo da semana dependem deles) e ganham o vínculo `obra` ou
     `entrega` quando são a mesma coisa. Uma entrega aparece uma vez só, com o id da conquista quando houver.
4. **Situação.** `entregue`, `no_prazo`, `em_risco`, `atrasada` ou `parada`.
   - De obra: `concluida` → `entregue`; `paralisada` → `parada`; `atrasada` → `atrasada`; `em_dia` → `no_prazo`
     ou `em_risco`.
   - `em_risco` (só obra, só interno): o feito está mais de `LIMITE_RISCO_PP` (15 pontos) abaixo do esperado
     pelo tempo corrido, `esperado = (hoje − início) / (previsão atual − início)`. Vale só com 30 dias ou mais
     de andamento. Pelos dados de 05/11/2026 caem aqui o restauro do Teatro Municipal (40% feito, esperado 87%)
     e a reforma da Escola Lagoa (60%, esperado 81%). O Ginásio do Porto fica no limite (25%, esperado 40%) e
     não entra, porque a regra pede mais de 15 pontos. O teste fixa a lista.
   - Escrita: `entregue` com data no passado e `feita: true`; `atrasada` com data no passado sem `feita`;
     `no_prazo` com data no futuro. Escrita nunca é `em_risco`: não há avanço medido para calcular.
5. **Datas.** Toda entrega guarda `dataOriginal` e `dataAtual`. Quando mudam, a tela mostra a original
   riscada ("nova previsão: fevereiro de 2027, era janeiro"), com as mesmas palavras do widget público de obras.
6. **No site da Prefeitura, a mesma franqueza das obras.** O widget público de obras já diz "Atrasada" e
   "Parada". A agenda pública segue: mostra entregue, prevista, remarcada (com a data antiga) e parada. O
   `em_risco` não sai: é uma projeção interna, não um fato.
7. **A agenda do gabinete continua separada.** Reunião, audiência e contrato vencendo não são entregas.
   `GC.gestao.agenda` passa a ler as entregas de obra por `GC.entregas` (fim do cálculo duplicado) e mostra
   também as entregas escritas do período.

## O modelo

```js
{
  id: 'obra:hm-uti' | 'cq-01' | 'en-bilhete-digital',
  titulo: 'Nova ala de UTI do Hospital Municipal',
  tipo: 'obra' | 'servico' | 'programa',
  area: 'saude',              // pasta responsável (de obras: o setor, mapeado para a área)
  bairroId: 'vila_nova',      // null = cidade inteira
  lat, lng,                   // da obra ou da conquista; escrita sem ponto fica fora do mapa
  dataOriginal: 'aaaa-mm-dd',
  dataAtual: 'aaaa-mm-dd',
  situacao: 'entregue' | 'no_prazo' | 'em_risco' | 'atrasada' | 'parada',
  avancoPct: 48,              // só obra
  esperadoPct: 78,            // só obra em andamento
  diasParaEntrega: 37,        // negativo = passou
  origem: { obra: 'hm-uti' } | { conquista: 'cq-03' } | { escrita: true },
  meta: { area, titulo } | null,
  conquista: 'cq-01' | null,  // quando já entregue e com conquista
  descricao: '...',           // da conquista ou escrita
  publica: true,              // false esconde do site da Prefeitura
}
```

### Ligações a fazer nos dados

| Conquista | Liga com | Observação |
|---|---|---|
| `cq-01` UBS Bela Vista inaugurada | obra `ubs-bela-vista` e meta "Inaugurar a UBS Bela Vista" | as datas já batem (21/10) |
| `cq-02` Praça das Flores revitalizada | obra `praca-flores` | as datas já batem (14/10, a obra terminou antes da previsão de 31/10) |
| `cq-03` Recapeamento da Av. Central | — | entrega escrita, sem obra na base |
| `cq-04` Escola Alto da Serra climatizada | meta "Climatizar todas as escolas" | é um passo da meta, que continua em andamento |
| `cq-05` Base da Guarda no Porto | meta "Base da Guarda no Porto" | |
| `cq-06` Ecoponto Parque Industrial | meta "Ecopontos em todos os bairros" | um passo da meta |

### Entregas escritas (proposta para a fase 1)

Poucas, só para a agenda não ser só de obra:

| id | Entrega | Área | Data | Situação hoje | Meta |
|---|---|---|---|---|---|
| `en-whatsapp-ubs` | Lembrete por WhatsApp em todas as UBS | saude | jun/2026 | entregue | sim |
| `en-bilhete-digital` | Bilhete único digital | mobilidade | ago/2026 | entregue | sim |
| `en-matricula-online` | Matrícula 100% online | educacao | fev/2026 | entregue | sim |
| `en-sirenes-serra` | Sirenes nas áreas de risco do Alto da Serra | defesa_civil | mar/2026 | atrasada | "Sirenes em todas as áreas de risco" (71%) |
| `en-seletiva-flores` | Coleta seletiva chega ao Jardim das Flores | limpeza | nov/2026 | no prazo | "Coleta seletiva em 30% dos domicílios" |

As datas de dia exato entram com `GC.relogio.data`.

## Peças (fase 1)

| Arquivo | O quê |
|---|---|
| `js/data-entregas.js` (novo) | `GC.data.entregas` (escritas) e `GC.entregas`: `lista({ area, bairro, de, ate })`, `resumo({ area, bairro })` → `{ entregues, proximas30, proximas90, emRisco, atrasadas, paradas, porMes }`, `situacaoEmPalavras(e, { publico })`, `LIMITE_RISCO_PP`. |
| `js/data.js` (pequeno) | Vínculos `obra`/`entrega` nas conquistas da tabela acima. |
| `js/cidade.js` (pequeno) | `GC.data.entregas` entra na lista de itens movidos para os bairros das outras cidades, junto com as conquistas. |
| `js/data-gestao.js` (pequeno) | `agenda()` lê as entregas por `GC.entregas.lista` em vez de recalcular pelas obras. |
| `js/widgets/entregas.js` (novo) | Widget `entregas`, ordem 380, categoria `gestao`: números (entregues no ano, próximas 30 dias, em risco ou atrasadas), as próximas cinco e a faixa "precisam de atenção". Cada item de obra abre o pino (`data-camada="obras" data-id=…`); "Abrir a agenda" vai a `#/entregas`. |
| `css/dominios/entregas.css` (novo) | Estilo do widget. |
| `js/tela-entregas.js` + `css/entregas.css` (novos) | Tela `#/entregas[/<mês>]` (abaixo). |
| `js/rotas.js` | Rota `#/entregas[/<aaaa-mm>]` (a linha do tempo cruza o ano, então o mês leva o ano). |
| `js/app/telas.js`, `js/app.js` (pequeno) | Monta a tela; `app.abrirCamada(nome, id)` liga a camada de obras e abre o pino; `d.entregas` dos widgets segue o filtro de secretarias e o bairro. |
| `js/perfil.js`, `js/dashboard.js`, `js/busca.js` | Menu lateral (gestor e setor), busca, matriz de permissões e a rota liberada para o setor (abre na pasta). |
| `js/icones.js` | 📦 → `package`. |
| `index.html` | Tags `<script>`/`<link>` nos blocos do tipo. |
| `tests/entregas.test.js` (novo) | Ver "Testes". |

### Tela `#/entregas`

- **Números do recorte:** entregues no ano, previstas nos próximos 90 dias, em risco, atrasadas e paradas.
- **Linha do tempo por mês:** de seis meses atrás a seis meses à frente, com o mês de hoje
  (`GC.relogio.mesCenario`) marcado. Cada entrega fica no mês da `dataAtual`; a remarcada mostra a original
  riscada. Clicar num mês filtra a lista; `#/entregas/<mês>` abre nele.
- **Precisam de atenção:** em risco, atrasadas e paradas, da pior para a menos grave, com o porquê em uma linha
  ("40% feito, o esperado hoje era 87%").
- **Detalhe:** a mesma ficha para qualquer origem: situação, datas, avanço (obra), meta ligada, "Ver no mapa" e
  "Perguntar à Maia".
- **Filtros:** pasta e bairro. Seguem `GC.areasDoPerfil` (o setor vê a pasta dele primeiro e as outras
  esmaecidas, como no sazonal). O cidadão não abre a tela.
- **Portas:** menu lateral, busca e o link do widget.

### Testes

- Toda obra vira exatamente uma entrega, com `dataAtual`, `avancoPct` e situação iguais às do `GC.obras.resumo()`.
- Conquista ligada a obra não duplica: a UBS Bela Vista aparece uma vez, com o id `cq-01`.
- `em_risco` segue a regra (lista fixada pelos dados de hoje) e nunca aparece em entrega escrita.
- Mudar o dia (`carregar({ hoje: '…' })`) move entregas entre "próximas" e "atrasadas".
- `situacaoEmPalavras(e, { publico: true })` nunca diz "em risco".
- O `agenda()` do gabinete continua com as mesmas entregas de obra de antes nos próximos 14 dias.
- Todo emoji novo tem ícone em `js/icones.js`.

## Fase 2: as pontas (feita)

O que mudou na implementação: o mapa ficou como estava (decidido em 12/11). As únicas entregas futuras com
ponto são obras, que a camada Obras já mostra com a situação; a camada Conquistas continua com as entregues.
A Maia separa "este ano" e "esta semana" (`periodos`), entende a secretaria e o bairro citados e nunca tira
o setor da pasta. A seção do relatório lista as entregues no período e todas as ainda não entregues. O
`tests/helpers/carregar.js` põe `data-entregas.js` antes de `cidade.js`, como no `index.html`.

- **Mapa:** a camada de conquistas vira a camada de entregas, sem nome novo no painel Camadas (evita a exceção
  de `camadas.js`, `CAMADAS_MAPA` e `LEGENDA_CAMADAS`): estrela cheia para entregue, contorno para prevista,
  contorno âmbar para em risco ou atrasada. A legenda em `js/foco.js` ganha as duas amostras novas. O
  `focarConquista` continua funcionando pelos ids `cq-*`.
- **Maia:** `js/ia/tema-entregas.js`, ordem 35 (antes de obras, 40). Chaves: "entrega", "inaugur", "vamos
  entregar", "agenda de entregas". "Obra atrasada" e "paralisada" continuam indo para obras. Responde com os
  números do recorte e a lista, sempre lendo `GC.entregas`. Ações prontas em `js/ia/acoes-prontas.js`: "O que
  vamos entregar este mês" e "Entregas em risco", cada uma com teste em `tests/maia-acoes.test.js`.
- **Cards e arquivos:** o card `entrega` (`js/ia/cards.js`) passa a aceitar entregas futuras ("Vem aí", com a
  data) e lê de `GC.entregas`. O briefing de bairro e o áudio trocam `GC.data.conquistas` por
  `GC.entregas.lista({ bairro, situacao: 'entregue' })`.
- **Resumo da semana:** "Entregas recentes" lê de `GC.entregas` e ganha a linha "Nesta semana vem aí: …".
- **Telão:** `js/telao/cena-entregas.js`, ordem 70: próximas entregas e até duas em risco; `disponivel` só
  quando há alguma no recorte.
- **Relatórios:** seção `id: 'entregas'` nos relatórios de secretaria e de bairro (entregues no período,
  previstas, em risco), seguindo os filtros do `montarRelatorio`; o `tests/relatorios-personalizar.test.js`
  ganha o id.

## Fase 3: o fluxo e o site (feita)

O que mudou na implementação (decidido em 12/11): a remarcação muda a data da própria obra (`previsaoAtual`), então
obras, entregas, Maia e relatórios mostram a mesma data, e a obra remarcada além da previsão do contrato fica
"atrasada". A cobrança da entrega em risco é uma 22ª regra de fábrica, `entrega em risco` (fonte `obra_entrega`,
métrica `atraso_ritmo_pp`, `medir: false` e 0 disparos no histórico, para o painel não mudar); o alerta nasce na
pasta da obra (`alvo.area` no `store.avaliarRegras`) e segue o silêncio de sempre (um aberto por tipo e bairro).
O registro é `js/entregas-registro.js` (`gc.entregas.<cidade>`). O gestor geral só marca a inauguração; confirmar e
remarcar são da secretaria da pasta.

- **Confirmar ou remarcar** (secretaria): registro `js/entregas-registro.js` (`gc.entregas.<cidade>`, abas
  pelo evento `storage`, mesmo molde das cobranças). "Confirmar a data" e "Remarcar" com motivo de uma lista
  curta (chuva, fornecedor, licença, orçamento, outro). A remarcação muda a `dataAtual` e vira histórico na
  ficha. Permissão nova `entrega.remarcar` (alcance `pasta`) em `js/permissoes.js`; auditoria
  `entrega_confirmar` e `entrega_remarcar`.
- **Inauguração** (prefeito): marcar data, hora e local da inauguração de uma entrega. Ela aparece na agenda do
  gabinete (`tipo: 'inauguracao'`) e na ficha. Permissão `entrega.inaugurar` (alcance `cidade`); auditoria
  `entrega_inaugurar`.
- **Cobrar entrega em risco:** sem caminho novo. A fonte `obras` entra em `GC.FONTES_MEDIDAS` com a métrica
  `atraso_ritmo_pp`; uma regra medida cria a ocorrência quando a obra entra em risco, e a cobrança já existente
  faz o resto.
- **Site da Prefeitura:** `GC.conteudoPublico.entregas` ("Próximas entregas no seu bairro"), com escolha de
  bairro (`GC.widgetUtil.escolha`), texto de `situacaoEmPalavras(e, { publico: true })`, sem emoji e sem as
  entregas com `publica: false`. Entra no `embed.html` e no `tests/embed.test.js`.

## Fora

- Metas de resultado (decisão 1).
- Eventos sem entrega (mutirão, audiência): continuam na agenda do gabinete.
- `em_risco` para entrega escrita: precisa de avanço medido, que a base não tem.
