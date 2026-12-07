# Proposta de identidade v2: "Atlas que se sente"

1º/12/2026. Feita sobre as 11 referências trazidas pelo cliente e três direções novas:

1. O painel é uma **experiência**, com muito movimento e interação, não só dados para olhar.
2. O produto serve para **prever** mais do que reagir.
3. O painel **reage ao momento da cidade**: num dia mais calmo que o normal, a prefeita sente a calma ao entrar.

Protótipo interativo: [`docs/propostas/identidade-v2.html`](../docs/propostas/identidade-v2.html) (troque Tranquila / Normal / Tensa no
alto e arraste a régua das próximas 48 h). O cliente escolheu o caminho das referências, com mais movimento.

## 1. O que as referências têm em comum

| Traço | Em quantas | Como entra na v2 |
|---|---|---|
| Palco claro com gradiente suave e linhas finas curvas atrás de uma moldura de cantos muito redondos | 8 de 11 | Palco com gradiente de clima, bolhas que derivam e as **curvas de nível** da marca no lugar das linhas soltas |
| Botão principal em tinta quase preta, em pílula, com seta num círculo | 7 | Botão tinta com a seta ↗ que gira ao passar o mouse |
| Tudo em pílula; ícone sozinho sempre num círculo | 10 | Busca, filtros, datas, chips e botões em pílula; botões de ícone em círculo de 44 px |
| Cartões de número em tons pastel, número grande em peso médio | 6 | Placas pastel (pêssego, céu, lavanda, menta, lima) com o botão encaixado no canto (o recorte da ref. "Aether") |
| Uma cor viva por tela | 9 | A cor viva é a do **clima da cidade** (menta, azul ou coral) |
| Saudação grande e pessoal no topo | 7 | "A cidade está tranquila." em 58 px, letra a letra |
| Trilho de ícones vertical, às vezes numa pílula escura | 6 | Trilho em pílula tinta com seis destinos |
| Barras arredondadas, barras hachuradas, barras em "tiques" | 4 | Hachura = previsão; tiques = a semana; segmentos = o Pulso |
| Medidor em arco de segmentos | 1 (ref. 11) | É o **Pulso da cidade** |
| Assistente em balão de conversa com campo em pílula e microfone | 3 | A Maia, com o que ela vê chegando |
| Mapa estilizado em cor lisa com anéis no ponto importante | 2 | Bairros com vértices compartilhados, anéis só onde a previsão é forte |
| Cartão escuro para contraste | 2 | "Esta semana", em tinta |

Ficou de fora de propósito (os ~10% que separam a v2 das referências):

- Ilustração cartoon e objetos 3D soltos (refs. 6 e 9): não combinam com uma prefeitura e envelhecem rápido.
- Gravidade como enfeite: vermelho continua só para estado, sempre com palavra ou forma.
- Fotos de pessoas no painel: o avatar fica com as iniciais.
- O brilho de "estrela de IA" (ref. 8): a Maia ganha as Plêiades, sete pontos.

## 2. Conceito: três ideias

**Clima.** O **Pulso da cidade** (0 a 100) compara o agora com o comum para aquele dia da semana e aquela hora. Ele
decide o clima: tranquila (abaixo de 40), normal (40 a 65) ou tensa (acima de 65). O clima muda a cor do palco, o
ritmo do movimento, a primeira frase, a ordem das placas e o que a Maia diz. Num dia tranquilo, o Início abre por
"O que deu certo"; num tenso, pelo urgente e pelo que vai piorar.

**Ver antes.** A tela gira em torno do que vem pela frente:
- o bloco "As próximas 48 horas" junta mapa, curva e uma **régua do tempo** que se arrasta ou se toca (▶);
- o passado é sólido, o previsto é hachurado e o comum da hora é uma linha tracejada;
- a Maia lista o que vê chegando, cada item com quando, confiança e **uma** ação.

**Movimento.** Tudo responde à mão e ao momento. O ritmo vem do clima: largo no tranquilo, curto no tenso.

## 3. Tokens

### Cor

| Papel | Token | Valor |
|---|---|---|
| Tinta (texto, botão principal, trilho) | `--tinta` | `#14161c` |
| Texto de apoio | `--suave` | `#6b7080` |
| Linha | `--linha` | `#e7e8ee` |
| Fundo da moldura / cartão | `--moldura` / `--cartao` | `#fbfbfd` / `#ffffff` |
| Placas | `--pessego` `--ceu` `--lavanda` `--menta` `--lima` `--nevoa` | `#fde8d6` `#dbe7ff` `#e6e2fb` `#d7f3ea` `#e8f8bd` `#eceef3` |
| Clima tranquila | `--c-tranquila` / `-s` | `#2fbf94` / `#d7f3ea` |
| Clima normal | `--c-normal` / `-s` | `#5b7cfa` / `#dde5ff` |
| Clima tensa | `--c-tensa` / `-s` | `#f2643f` / `#fde2d8` |
| Clima como texto | `--c-tranquila-t` `--c-normal-t` `--c-tensa-t` | `#167a5c` `#4a68e8` `#c94a28` (a cor viva do clima não passa como texto) |
| Maia | `--maia` / `--maia-s` | `#7050f5` / `#ebe6ff` (branco sobre ela: 5,1:1) |
| Gravidade | `--g-alta` `--g-media` `--g-baixa` | `#e5484d` `#f5923e` `#f2c94c` |
| Titã e Chama (logotipo) | `--tita` / `--chama` | `#0f4c5c` / `#f36f21`, só no logotipo e na assinatura |

`--clima` e `--clima-suave` apontam para o clima atual e trocam com transição de 1,2 s (`@property`). Nenhum
componente usa a cor de um clima direto: sempre `--clima`.

### Tipo

- **Plus Jakarta Sans** 300 a 700 em tudo. Manchete 58/600 com −0,045 em; número 38 a 56/500 com algarismos
  tabulares; título de cartão 17/600; texto 14/400.
- **JetBrains Mono** 10,5 a 11 para hora, "em 6 h", fonte e marcas da régua.

### Forma

- Cantos de 12, 20, 28 e 36 px; pílula em 999 px.
- Alvo mínimo de 44 px.
- Sombra em duas camadas suaves.
- A moldura flutua sobre o palco com sombra longa.

### Movimento

| Token | Tranquila | Normal | Tensa |
|---|---|---|---|
| `--respira` (Pulso, "ao vivo") | 8 s | 5,5 s | 3,2 s |
| `--deriva` (bolhas do palco) | 32 s | 22 s | 12 s |
| Contagem dos números | 900 ms | 700 ms | 500 ms |

Fixos em todos os climas:

- Curvas: `--e-sai` `cubic-bezier(.16,1,.3,1)` e `--e-mola` `cubic-bezier(.34,1.56,.64,1)`.
- Durações: micro 160 ms, média 320 ms, longa 700 ms, troca de clima 1,2 s.

## 4. Inventário de movimento (protótipo)

1. **Abertura.**
   - As curvas do palco se desenham.
   - A moldura sobe saindo do desfoque.
   - Os blocos entram em cascata, a 70 ms um do outro.
   - A manchete entra letra a letra.
2. **Pulso.** Os segmentos acendem um a um, do menta ao coral, e o último cresce. A etiqueta do clima corre até a
   ponta do arco, e o halo atrás respira no ritmo do clima.
3. **Placas.** O número conta. A placa inclina até 6° seguindo o ponteiro e sobe. A seta gira 45°.
4. **Maia.** Os três pontos de digitação, depois a frase e os sinais entrando de lado, um a um.
5. **Mapa.**
   - Os bairros sobem do centro para fora, com mola.
   - Ao arrastar a régua, a cor muda para a previsão daquela hora e a hachura aparece onde vai piorar.
   - Três anéis saem do foco forte.
   - A dica preta aparece no bairro.
6. **Curva.**
   - As barras crescem uma a uma.
   - A pílula "agora" fica presa na linha do presente.
   - A dica segue a hora escolhida na régua.
7. **Régua.** Arrastar ou tocar ▶ passa as 48 h em 7 s.
8. **Semana.** Os tiques acendem de baixo para cima; os dias previstos vêm hachurados.
9. **Botões.** Os principais seguem o ponteiro de leve e todo botão encolhe ao toque.
10. **Troca de clima.** Palco, Pulso, placas, manchete, Maia, mapa e curva mudam juntos numa onda.
11. **Reduzir movimento.** Tudo para ou vira troca direta; nenhuma informação depende de movimento.

No produto, a troca de clima acontece sozinha, só quando o Pulso cruza uma faixa e fica nela por 30 min (para não
piscar entre climas). No protótipo, o seletor do alto simula essa troca.

## 5. O que muda nas decisões fechadas

| Decisão | Hoje | v2 |
|---|---|---|
| 3 · Paleta | Titã + Egeu + Chama | Tinta + cor de clima na interface; Titã e Chama ficam no logotipo; Egeu sai |
| 4 · Maia | `#6d28d9` | `#7050f5` |
| 5 · Tipografia | Sora + Inter | Plus Jakarta Sans + JetBrains Mono |
| 6 · Logo | Símbolo em Titã, GOLDEN em Chama | **Não muda.** O kit de `logo/svg/` vale como está |
| 6 · Ícone da Maia | Estrela de quatro pontas | Plêiades (sete pontos) |
| 10 · Grafismo | Curvas a até 20% | Curvas brancas finas no palco, sempre |
| 11 · Modo escuro | Titã noturno | A refazer sobre a tinta (fica para a próxima rodada) |
| 17, 20 · Movimento | Vitrine × trabalho, efeitos contidos | Movimento em todo o Início, no ritmo do clima; telas de trabalho seguem rápidas |
| Nova | – | Pulso da cidade e clima (tranquila, normal, tensa) |
| Nova | – | Gramática da previsão: sólido, hachura, faixa de incerteza, "agora" |

As cores de gravidade foram afinadas, mas **mantêm a ordem e a leitura** (vermelho > laranja > amarelo) e continuam
só como estado. O "Pulso" é um número novo: precisa de uma regra de cálculo no produto (proposta: abertas, urgência
alta e fora do prazo, pesadas e comparadas à mediana das últimas 8 semanas no mesmo dia e na mesma hora).

## 6. Próximos passos

1. Aprovação do cliente sobre o protótipo (cor, tipo, clima, movimento).
2. Manual da v2: [`manual-v2/index.html`](manual-v2/index.html).
3. Regra do Pulso e do clima (`js/clima-cidade.js`, lógica pura com teste).
4. Tokens novos em `tokens.css` e troca de fontes; revisão de contraste das placas e do texto sobre o palco.
5. Novo Início sobre os blocos de hoje (`js/widgets-inicio.js`), começando por Pulso, placas, "As próximas 48 horas" e Maia.
6. Modo escuro da v2.
