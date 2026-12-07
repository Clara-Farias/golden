# Vila Dourada — Mapa como ponto focal · Design

Data: 2026-11-04 · Base: specs anteriores em `docs/specs/` (continuam valendo, salvo o que esta muda).

## Intenção

Uma análise de layout feita pelo gestor concluiu que o **mapa precisa ser o ponto focal** da tela inicial (Painel) e que hoje há informação demais em volta dele, tirando o foco. A regra geral é: **o que não é mapa começa fechado e abre quando alguém pede.**

Pontos da análise do gestor, nas palavras dele:
- **Mapa maior:** ampliar a área do mapa na tela inicial, com widgets personalizáveis e agrupamento de ícones.
- **Menus recolhíveis:** menu expansível acionado por botão no topo; camadas secundárias fechadas por padrão; filtros avançados em modal ou menu com cabeçalho recolhível.
- **Legendas filtradas por indicador**, para facilitar o detalhamento.

Pedidos diretos do usuário: (1) o menu lateral com botão de recolher/expandir; (2) Copiloto recolhido por padrão; (3) "Precisam da sua atenção" recolhido por padrão.

## Objetivos

1. Ao abrir o Painel, o mapa ocupa a maior parte da área central.
2. Menu lateral, Copiloto, bloco de atenção, filtros e cartões das secretarias começam fechados, cada um com um jeito óbvio de abrir.
3. Pinos próximos no mapa se agrupam.
4. A legenda do mapa mostra só o que está visível no mapa naquele momento.

## Não-objetivos

- Mudar as outras telas (Relatórios, Alertas, Dados, Secretarias). Elas só herdam o menu recolhível.
- Arrastar e reposicionar widgets livremente, ou criar widgets novos. "Personalizável" aqui significa escolher **quais** cartões de secretaria aparecem.
- Backend ou persistência no servidor. A escolha de widgets fica no navegador, como as outras preferências já ficam.

## Anti-objetivos

- Esconder o que exige o prefeito. Uma ocorrência com prazo estourado não pode sumir dentro de um grupo de pinos, e o bloco de atenção recolhido tem que mostrar quantas são.
- Quebrar o que já funciona: hover e popup dos pontos, gaveta, Esc em camadas, filtros acumulativos, recortes da faixa, chat que desenha no mapa, modo sem internet, rotas por hash e o tour guiado (`js/tour.js`).
- Números incoerentes entre o título recolhido e o conteúdo aberto (por exemplo, "(8)" no título e 7 cartões dentro).

## Decisões tomadas com o usuário (vistas em mockup)

O usuário escolheu a **opção B** entre dois mockups: os cartões das secretarias ficam numa faixa recolhível acima do mapa, e não flutuando sobre ele.

### Tela inicial, de cima para baixo

1. **Menu lateral:** recolhido por padrão como uma barra fina só com ícones (os badges continuam visíveis). Um botão ☰ no topo da barra expande e recolhe, e expandido ele mostra os nomes, como hoje.
2. **Topo:** uma linha só, com o título "Vila Dourada · Painel do Prefeito" e a faixa de números (críticas, prazo estourado, em atendimento, satisfação), que continuam clicáveis como recorte. Na mesma linha ficam o botão **⚙ Filtros** e o botão do tour, encurtado para **▶ Tour**. O subtítulo ("Conectado a 7 secretarias · relógio") e o texto de contexto antes dos números ("Cidade inteira", `.faixa-contexto`) **saem do Painel**; o usuário aprovou.
3. **⚙ Filtros:** os chips de secretaria e o seletor de bairro saem da tela e vão para um painel que abre a partir desse botão. O comportamento dos filtros não muda: são acumulativos, e "Todas" limpa. Com algum filtro ativo, o botão mostra quantos estão ativos, para o prefeito não esquecer que o mapa está filtrado.
4. **📊 Secretarias:** uma faixa acima do mapa, **fechada por padrão**, com a contagem no título. Aberta, mostra os cartões de pulso, com um controle para escolher quais secretarias aparecem. A escolha fica guardada no navegador.
5. **Mapa:** ocupa todo o espaço restante.
6. **👁️ Precisam da sua atenção:** **recolhido por padrão**, mostrando o título com o total, por exemplo "(8) ▸". Aberto, se comporta como hoje.
7. **Copiloto:** **recolhido por padrão** na aba lateral que já existe. Mensagens novas aparecem no contador da aba, que também já existe.

### Mapa

- **Agrupamento de pinos:** pinos próximos viram um círculo com o total, e o zoom desfaz o grupo.
- **Legenda filtrada:** a legenda fixa lista só as gravidades e os tipos (secretaria/ícone) presentes entre os pinos visíveis agora, **uma definição por linha, sem números**, numa coluna no canto que cresce para baixo, não para o lado (decidido com o usuário em mockup, 2026-11-04). Ela muda quando muda o filtro, o recorte ou o bairro. A legenda das camadas da IA continua como está.
- **Grupos não misturam gravidades:** só pinos da mesma gravidade se agrupam (críticas com críticas, altas com altas, médias com médias), e o grupo tem a cor sólida dela. Um grupo vermelho tem só críticas. No mesmo lugar podem aparecer dois grupos lado a lado (decidido com o usuário em mockup, 2026-11-04, depois de comparar com o anel dividido e com o raio menor).
- **Camadas secundárias** (⭐ Conquistas e as camadas que a IA pinta): continuam desligadas por padrão.

## Chamadas do Claude (não decididas com o usuário; podem ser corrigidas)

- **"Por padrão" vale a cada carregamento da página.** Menu, Copiloto, bloco de atenção, filtros e faixa de secretarias começam fechados sempre que a página carrega ou recarrega, mesmo que antes tenham ficado abertos. Trocar de tela (rota) não fecha nada. As chaves `gc.chatRecolhido` e `gc.decisaoAberta` deixam de ser lidas e gravadas. Motivo: numa demonstração, o navegador de quem apresenta pode ter guardado "aberto", e a primeira impressão tem que ser o mapa. A escolha de **quais** widgets aparecem continua guardada.
- **Legenda conta pelos filtros, não pela área na tela.** "Visível" significa que passa pelos filtros atuais (secretaria, bairro, recorte), ou seja, a mesma lista que vai para o mapa (`store.ocorrencias(fa, bairro, recorte)`). Pinos dentro de um grupo contam. Arrastar ou dar zoom não muda a legenda.
- **Contador do ⚙ Filtros** = secretarias marcadas + bairro escolhido (1 se houver), venha o bairro do seletor ou do clique no mapa. O recorte da faixa não conta, porque já fica realçado na própria faixa. O painel de filtros ganha **"Limpar filtros"**, que zera secretarias e bairro. "Todas" continua limpando só as secretarias.
- **Título do bloco de atenção recolhido.** Sem filtro, mostra o total, por exemplo "(8)". Com filtro, mostra o filtrado e o da cidade, por exemplo "(3 · 8 na cidade)". O conteúdo aberto continua filtrado, como hoje, e bate com o primeiro número. Assim, nada urgente fica escondido pelo filtro.
- **Título da faixa 📊 Secretarias fechada:** mostra quantas secretarias pioraram no mês, com o mesmo dado de "melhorou/piorou" dos cartões (`store.pulsos()`, `positivo: false`), contando todas as secretarias, mesmo as que o prefeito escondeu.
- **Grupo com urgência não some.** Um grupo que contém uma ocorrência com prazo estourado pulsa.
- **Focar num ponto agrupado abre o grupo.** Quando o painel foca ou abre o popup/gaveta de um ponto que está dentro de um grupo (cartão clicado, Copiloto, "Ver a mais atrasada", Alertas → "ver no mapa"), o mapa dá o zoom necessário para o ponto aparecer sozinho. Passar o mouse num cartão não dá zoom: o grupo que contém o ponto acende.
- **Painel de filtros:** desce logo abaixo do botão, sem escurecer a tela, e fecha ao clicar fora ou com Esc, entrando na sequência de Esc que já existe.
- **Biblioteca de agrupamento:** `leaflet.markercluster@1.5.3` via unpkg, com versão exata, no mesmo padrão dos outros CDNs. Sem internet, o mapa já fica indisponível e nada muda.

## Também precisa acompanhar

- **Tour guiado (`js/tour.js`):** os passos dos números, pulso das secretarias, filtros e atenção apontam para áreas que agora começam fechadas. O tour precisa abrir a área antes de destacá-la, ou apontar para o botão que a abre. O passo do Copiloto já abre a aba.
- **Testes:** a lógica nova que não depende de tela (contagem da legenda pelos pinos visíveis, filtros ativos, widgets escolhidos) vai para funções puras testáveis com `node --test`, como o resto do projeto.

## Deixado para quem construir

- Visual exato da barra de ícones, do painel de filtros, do controle de escolha de widgets e dos círculos de grupo, seguindo o estilo atual (`css/styles.css`).
- Raio de agrupamento e a partir de qual zoom os grupos se desfazem.
- Comportamento em telas estreitas, desde que nada quebre.
