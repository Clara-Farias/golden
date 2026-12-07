# Vila Dourada · mais efeitos visuais

Data: 30/11/2026. Pedido do cliente depois de ver o protótipo: o painel está sóbrio demais, "é para trazer mais
efeito mesmo". Referência de catálogo: [React Bits](https://reactbits.dev/) (componentes React, licença
MIT + Commons Clause).

## Decisão

- O movimento da marca deixa de ser só "explica, não enfeita". Entra uma segunda família: **efeitos de vitrine**,
  que dão presença à marca nos lugares que o cliente mais vê. Vale só na zona **vitrine** da decisão 20
  (`identidade-visual/movimento.md`, seção 7); a zona de trabalho não muda. Os 19 itens de antes continuam valendo.
- Saem da lista de proibidos, só na vitrine e com ponteiro fino: o cartão que inclina (até 3°) e a luz na borda,
  desde que na cor da marca (`--acao`) ou da Maia (`--ia`). Continua sem canvas, WebGL ou vídeo para enfeitar.
- Nada de React. Cada efeito é reescrito à mão em JS puro (`js/efeitos.js`) e CSS (`css/efeitos.css`), a partir da
  ideia do componente, sem copiar código (evita a questão da Commons Clause).
- Toda pessoa pode escolher **Efeitos visuais: completos ou leves** no Jeito de usar (`efeitos` em
  `GC.usoPainel`, de fábrica `completos`). "Leves" é o painel de antes. Quem pede menos movimento no sistema
  (`prefers-reduced-motion`) fica sempre no leve, qualquer que seja a escolha.

## O que não muda (vale também para os efeitos)

- Reduzir movimento: estado final direto, nenhuma informação depende de movimento.
- No máximo 3 piscadas por segundo (WCAG 2.3.1); ciclo contínuo mínimo de 1,6 s.
- Cores de gravidade não mudam; o pulso crítico continua o único pulso.
- **Nada por cima do mapa:** nenhum efeito em pino, popup, camada ou widget fixado no mapa. O mapa é o que pesa no
  computador da prefeitura.
- **Nada na sala de crise** (vista, faixa, telão em crise): lá o movimento continua o de trabalho.
- Animar só `transform`, `opacity`, `filter` (uma vez) e propriedades registradas (`@property`) de cor ou ângulo.
- Texto continua legível durante o efeito: brilho passa por cima, nunca deixa o texto abaixo de 3:1.

## Leva 1 (esta entrega): entrada, Início e Maia

| Efeito | Ideia do React Bits | Onde | Como |
|---|---|---|---|
| Texto que entra | Split Text, Blur Text | Nome da cidade na abertura, saudação e manchete do Início | `GC.efeitos.texto(el, { por: 'letra' \| 'palavra' })`: parte o texto em pedaços que sobem e saem do desfoque em cascata, uma vez; o leitor de tela lê o texto inteiro |
| Brilho no logo | Metallic Paint, Shiny | Logo da tela de abertura (`#carregando`) | Faixa de luz que atravessa o logo, recortada pela forma dele (`mask-image`) |
| Campo que respira | Backgrounds (Topography) | Grafismo da tela de abertura | O campo de símbolos aproxima devagar enquanto carrega |
| Luz no cartão | Spotlight Card, Border Glow | Cartões e blocos do Início | Luz na cor da ação segue o ponteiro, e a borda acende perto dele |
| Cartão inclina | Tilted Card | Cartões de número do Início | Inclinação de até 3° na direção do ponteiro; volta ao sair |
| Entrada em cascata | Animated Content | Blocos do Início | Sobem 14 px saindo do desfoque, um depois do outro |
| Brilho na Maia | Shiny Text | Campo "Pergunte à Maia" | Faixa de luz que passa a cada 5 s, na cor da Maia, atrás do texto |
| Borda que corre | Star Border | Campo da Maia no Início (com foco ou ponteiro) e a caixa "Consultando os dados" no chat | Um traço de luz gira em volta da borda |
| Resposta que se revela | Blur Text | Respostas da Maia no chat | Cada parte da resposta sai do desfoque em cascata |

Só com ponteiro fino (mouse): luz e inclinação. No toque, ficam a entrada, o brilho e a borda.

## Levas seguintes (por fazer)

- **Leva 2 · telão e portal:** números em placa de aeroporto (Split Flap) na cena de números, manchete que gira
  (Rotating Text), fundo animado da marca nas cenas de abertura fora da crise; no portal do cidadão, capa com fundo
  animado, seções que se revelam ao rolar (Scroll Reveal), faísca ao enviar o protocolo (Click Spark) e o botão de
  emergência que puxa o ponteiro (Magnet).
- **Leva 3 · micro-interações do painel:** chave que amassa (Squish Switch), marca de feito com mola (Spring Check),
  aviso "Desfazer" que sai arrastando (Swipe Toast), seletor de abas que desliza (Glide Select), trilho que aumenta
  no ponteiro (Dock), espera longa em grade (Lattice Loader).

## Arquivos

- `js/efeitos.js` (no `<head>`, logo depois de `js/personalizacao.js`): `GC.efeitos` (`nivel`, `ativos`,
  `partes`, `texto`, `abertura`, `aplicar`), `GC.NIVEIS_EFEITOS`. Põe `data-efeitos` no `<html>` já no carregamento
  (pela cópia em `gc.efeitos`, só neste aparelho) e liga a luz e a inclinação por delegação no documento (o Início
  se redesenha sem perder o efeito).
- `css/efeitos.css` (a última folha do painel): tudo sob `html[data-efeitos="completos"]` e
  `@media (prefers-reduced-motion: no-preference)`.
- `js/uso.js`: campo `efeitos` (`completos` | `leves`) nos níveis; `GC.aplicarLeitura` chama `GC.efeitos.aplicar`.
- `js/tela-jeito.js`: escolha "Efeitos visuais" na seção Leitura.
- `js/tela-inicio.js`: chama `GC.efeitos.texto` na saudação e na manchete ao entrar.
- `index.html`: a tag do script, a da folha e a chamada `GC.efeitos.abertura` no `#carregando`.
- `identidade-visual/movimento.md` e `.ux-profile.md`: a família nova e o que continua proibido.
- Testes em `tests/efeitos.test.js`.
