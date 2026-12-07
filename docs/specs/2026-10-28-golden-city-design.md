# Vila Dourada — Painel do Prefeito (MVP mockado) · Design

Data: 2026-10-28

## Intenção

Demonstrar ao **time interno** o conceito de um ambiente em que o prefeito de uma cidade fictícia (Vila Dourada) enxerga a cidade inteira num mapa com dashboard: **primeiro os problemas** (falta de energia, alagamento, etc.), depois as coisas boas e a visão gerencial — e **age sobre os problemas dentro do próprio sistema**.

O produto real será conectado a todas as secretarias. O MVP é só front-end com dados mockados, mas deve **se comportar como se as secretarias já estivessem integradas**: acionar uma secretaria gera retorno, status avança, equipe "chega".

Há também uma IA (desenvolvida por outro time) com a qual o prefeito conversa; ao perguntar sobre um problema, a resposta vem com gráfico e/ou zona de calor no mapa. No MVP a IA é **roteirizada**; o objetivo é mostrar como ela se integra ao produto.

## Objetivos

1. Em poucos segundos, o prefeito vê os problemas críticos ativos no mapa.
2. Clicar num problema → acionar a secretaria → acompanhar o status até resolver, com feedback no chat.
3. Perguntar à IA em linguagem natural e receber texto + gráfico e/ou mapa de calor.
4. Ver também o que vai bem (conquistas e indicadores em tendência positiva).
5. Ter impacto visual: mapa interativo, animações (motion), métricas vivas.

## Não-objetivos

- Backend, autenticação, persistência, integração real com secretarias.
- IA real / chamadas de API de LLM.
- Responsividade mobile refinada (a apresentação é em tela grande/desktop).
- Testes automatizados (é uma peça de apresentação).

## Anti-objetivos (falharia mesmo "funcionando")

- Parecer só um dashboard estático de gráficos — o mapa e a ação precisam ser protagonistas.
- A IA travar, responder algo sem sentido ou exigir internet/chave de API durante a demo.
- Coisas boas ganharem o mesmo peso visual que os problemas.
- Acoplar a lógica da IA roteirizada ao resto do código a ponto de dificultar trocar pela IA real.

## Decisões tomadas com o usuário

- **Formato:** HTML + JavaScript para apresentação, sem framework.
- **Layout "IA como copiloto":** menu por secretaria à esquerda, KPIs no topo + mapa no centro, chat da IA fixo à direita.
- **Fluxo de ação:** clicar no marcador abre **popup no mapa** (tipo, gravidade, tempo aberto, pessoas afetadas, botão "Acionar [secretaria]"); o retorno da secretaria e os insights chegam **como mensagens no chat da IA**.
- **IA roteirizada**, isolada em módulo próprio como ponto de integração futuro.
- **Estilo institucional claro:** fundo claro, azul‑marinho governamental, cartões limpos com sombra suave. Cores de severidade: vermelho (crítico), laranja/âmbar (alto/médio), verde (positivo), roxo para a IA.
- **Áreas (7):** Infraestrutura (energia, iluminação, buracos), Defesa Civil (alagamentos), Saúde (lotação de UBS/hospitais), Educação, Segurança, Mobilidade (trânsito), Limpeza urbana.
- **Coisas boas:** camada verde de "conquistas" no mapa (obra entregue, praça revitalizada, UBS nova), KPIs com setas de tendência (ex.: "criminalidade −12% no trimestre"), e um botão "Resumo da semana" na IA (o que melhorou / o que piorou).
- **Cidade:** Vila Dourada.

## Comportamento esperado

### Tela principal
- **Menu lateral (esquerda):** "Visão geral" + uma entrada por área. Selecionar uma área filtra o mapa e os KPIs para ela.
- **Faixa de KPIs (topo):** ex.: ocorrências críticas, abertas, tempo médio de resposta, SLA, satisfação do cidadão; cada um com número animado (count‑up) e seta de tendência.
- **Mapa (centro):** cidade fictícia com bairros nomeados; marcadores de ocorrência coloridos por severidade, os críticos pulsando; camada de conquistas (verde) que pode ser ligada/desligada; camada de mapa de calor acionada pela IA.
- **Chat da IA (direita):** mensagem de boas‑vindas com um resumo da situação, chips de perguntas sugeridas, campo de texto, botão "Resumo da semana".

### Ciclo de uma ocorrência
Aberta → Acionada → Em campo → Resolvida.
- Ao acionar: chat mostra confirmação da secretaria (ex.: "Defesa Civil confirmou. Equipe 3 a caminho, chegada em 12 min").
- Status avança sozinho por temporizadores de alguns segundos (para a demo fluir), marcador muda de cor/estilo a cada etapa e desaparece (ou vira "resolvido") ao final; KPIs se atualizam.
- A IA aproveita para dar contexto (ex.: "4º alagamento no Centro em 30 dias. Ver histórico no mapa?") com botão que dispara a zona de calor.

### IA roteirizada
- Conjunto de perguntas pré‑definidas, cada uma com: texto de resposta, opcionalmente um gráfico renderizado dentro do chat, e/ou uma camada de calor/destaque no mapa (com zoom/foco na região).
- Perguntas digitadas livremente são casadas por palavras‑chave com o roteiro; sem correspondência → resposta educada sugerindo as perguntas disponíveis.
- Indicador de "digitando…" antes das respostas.
- Exemplos de perguntas: onde mais alaga este mês; bairros com mais falta de energia; lotação das UBS hoje; evolução da criminalidade; pontos de trânsito crítico; resumo da semana.

### Vida durante a demo
- Recomendação: de tempos em tempos (ou por atalho), uma nova ocorrência surge no mapa com animação e um aviso no chat — reforça a ideia de "conectado às secretarias".

## Restrições

- Abre localmente no navegador para apresentação. Bibliotecas via CDN são aceitáveis (assume internet na apresentação).
- Dados todos mockados e coerentes entre si (números dos KPIs batem com o que está no mapa).
- Textos em português do Brasil.

## Escolhas feitas por mim (Claude) — sujeitas a revisão

- **Mapa:** Leaflet com tiles claros (ex.: CARTO Positron), sobre coordenadas reais de uma região qualquer, com bairros fictícios desenhados como polígonos. Mapa de calor via plugin Leaflet.heat.
- **Gráficos:** Chart.js.
- **Arquivos:** uma pasta com `index.html` + CSS + JS separados por responsabilidade (dados mock, mapa, dashboard, ciclo de ocorrências, IA roteirizada). Scripts clássicos (não módulos ES) para abrir direto via `file://` sem servidor.
- **Fonte:** Inter (Google Fonts) ou fonte do sistema.

## Contrato da IA (proposta neutra — a apresentar ao time de IA)

O time de IA ainda não tem formato definido (confirmado pelo usuário); este é um **formato proposto**, independente de biblioteca (não usa estruturas do Chart.js nem do Leaflet). O app converte esse formato para os renderizadores. A IA roteirizada devolve exatamente este formato, para que a troca pela IA real seja só substituir o módulo.

**Duas entradas (escolha minha):**
- `perguntar(texto, contexto) → Resposta` — o prefeito digitou ou clicou numa sugestão.
- `aoEvento(evento, contexto) → Resposta | null` — o app avisa a IA sobre algo que aconteceu (ocorrência acionada, status mudou, nova ocorrência surgiu); a IA decide se comenta. Ex.: o comentário "4º alagamento no Centro em 30 dias" vem daqui.

`contexto` = estado atual relevante (área selecionada, ocorrências ativas resumidas).

**Resposta:**
```json
{
  "texto": "O Centro concentrou 41% dos alagamentos em outubro.",
  "grafico": {
    "tipo": "barra | linha | pizza",
    "titulo": "Alagamentos por bairro – out/2026",
    "rotulos": ["Centro", "Vila Nova", "Jardim"],
    "series": [{ "nome": "Ocorrências", "valores": [12, 7, 3] }],
    "unidade": "ocorrências"
  },
  "mapa": {
    "tipo": "calor | destaque",
    "pontos": [{ "lat": 0, "lng": 0, "peso": 0.8 }],
    "bairros": ["centro"],
    "foco": { "lat": 0, "lng": 0, "zoom": 14 },
    "legenda": "Alagamentos últimos 30 dias"
  },
  "acoes": [
    { "rotulo": "Ver histórico no mapa", "tipo": "mostrarMapa", "payload": { } },
    { "rotulo": "Acionar Defesa Civil", "tipo": "acionarSecretaria", "payload": { "ocorrenciaId": "oc-12", "secretaria": "defesa_civil" } }
  ]
}
```
Todos os campos exceto `texto` são opcionais. `bairros` usa **ids** de bairro (ex.: `centro`, `vila_nova`). `payload` é opcional; `mostrarMapa` sem `payload.mapa` mostra o `mapa` da própria resposta. As funções podem devolver a Resposta direto ou uma Promise. Toda resposta passa por `GC.sanearResposta` (em `js/contrato.js`) antes de aparecer: partes inválidas são descartadas e erros viram uma mensagem amigável. `mapa.tipo = "calor"` usa `pontos`; `"destaque"` usa `bairros`. `acoes` vira botões na mensagem; o app executa a ação pelo `tipo`.

**Remetentes no chat (escolha minha):** as mensagens das secretarias (confirmações, "equipe chegou", "resolvido") são geradas pelo **app**, que simula a integração, e aparecem com remetente próprio (ex.: "🛰 Defesa Civil"), visualmente distinto das mensagens da IA ("✨ Copiloto"). A IA só fala pelo contrato acima.

## Deixado para quem for construir

- Quantidade exata e distribuição das ocorrências mock (algo como 20–30 ativas é razoável), nomes de bairros, valores dos KPIs.
- Roteiro exato das perguntas/respostas da IA (6–8 cenários).
- Detalhes das animações e tempos dos temporizadores.
- Estrutura interna do código, desde que o módulo da IA fique isolado e respeite o contrato da seção "Contrato da IA".
