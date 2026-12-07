# Identidade visual · Atlas v2

Desde 1º/12/2026 o projeto segue a **identidade v2**. A v1 (manual de 67 pranchas, paleta Titã/Egeu, Sora + Inter,
regras de movimento sóbrias) foi retirada; ela continua no histórico do git, se precisar consultar.

## Arquivos

| Arquivo / pasta | Para quê |
|---|---|
| `proposta-v2.md` | A proposta: análise das referências do cliente, conceito (clima da cidade, ver antes, movimento), tokens e o que mudou da v1 |
| `manual-v2/index.html` | **Manual da identidade v2** (pranchas 16:9, botão Apresentar) |
| `aplicacao-v2.md` | Como a v2 entra nas telas (mapa com filtros e camadas, linha do tempo, cruzamento, personalização, plano de governo, central de alertas, gabinete de crise) |
| `naming.md` | Nome do produto (Golden Atlas) e da assistente (Maia). Continua valendo |
| `tom-de-voz.md` | Como o produto e a Maia escrevem. Continua valendo |
| `logo/svg/` | Kit oficial do logotipo. **Não muda na v2** (só os `maia-*.svg`, o ícone da Maia, passaram às Plêiades em `#7050f5`) |
| `tokens.css` | **Os tokens da v2 que o app carrega** (os nomes antigos, como `--primaria` e `--critica`, recebem os valores da v2; os novos são `--tinta`, as placas, o clima, `--g-*`, `--r-*`) |

Protótipos: `docs/propostas/identidade-v2.html` (Início) e `docs/propostas/v2/` (as outras telas).

No app (1º/12/2026): `tokens.css`, `css/atlas-v2.css` (as peças comuns a todas as telas), `css/colecoes.css` + `js/pecas-v2.js` (tabela, cartão, lista, quadro, folha, lote, placar, controle segmentado) e `js/clima-cidade.js` (Pulso e clima).

## Decisões da v2

| # | Decisão | Escolha |
|---|---|---|
| 1 | Logotipo | O kit de `logo/svg/` como está (símbolo em Titã, GOLDEN em Chama). Titã e Chama ficam só no logotipo |
| 2 | Interface | Palco claro com gradiente de clima, tinta `#14161c` nos botões principais e no trilho, placas pastel nos números |
| 3 | Clima da cidade | Pulso de 0 a 100 contra o comum da hora; tranquila `#2fbf94`, normal `#5b7cfa`, tensa `#f2643f` (texto: `#167a5c`, `#4a68e8`, `#c94a28`) |
| 4 | Maia | Violeta `#7050f5`, ícone das Plêiades (sete pontos) |
| 5 | Letras | Plus Jakarta Sans em tudo; JetBrains Mono nas notas (hora, "em 6 h", fonte) |
| 6 | Forma | Cantos 12/20/28/36, tudo em pílula, ícone sozinho em círculo de 44 px |
| 7 | Previsão | Sólido = aconteceu, hachura = previsto, faixa = incerteza, pílula "agora" |
| 8 | Movimento | Muito movimento, no ritmo do clima; "reduzir movimento" desliga tudo o que não é informação |
| 9 | Gravidade | Mesma ordem e leitura (vermelho > laranja > amarelo), só como estado, sempre com palavra ou forma |

## Pendente

- Aprovação do cliente sobre as decisões em aberto do fim de `aplicacao-v2.md` (o app segue a proposta de cada uma).
- Regra do Pulso com dado real: no protótipo, o comum soma a carga das ocorrências de partida do cenário à mediana do histórico simulado das últimas 8 semanas (`js/clima-cidade.js`); num produto de verdade, só a mediana das 8 semanas reais.
- Modo escuro da v2 (o de agora é provisório, feito sobre a tinta).
- Gravidade como texto: o vermelho da v2 (`#e5484d`) não passa de 4,5:1 no branco; como texto e com branco por cima ele vai a `#d63a3f` (`--critica`), e os pinos e bolinhas ficam no `#e5484d` (`--g-alta`).
