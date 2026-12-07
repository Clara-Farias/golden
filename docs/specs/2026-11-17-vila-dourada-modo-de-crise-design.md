# Modo de crise (o painel inteiro reage ao gabinete aberto)

Data: 17/11/2026

## Problema

O gabinete de crise já resolve a gestão da crise: a sala (`#/crise/<id>`), os modelos por tipo, as demandas por
secretaria, as questões, o comunicado, a cena fixa do telão e o cartão no Resumo do dia. Mas o gabinete é uma tela
para onde se vai. Fora dela, o painel continua igual a um dia comum: o mapa mostra a cidade inteira, os widgets falam
de metas e satisfação, "Precisam de você" mistura a crise com o buraco de rua e a caixa do secretário põe uma
cobrança de rotina acima da demanda do gabinete.

Quem está numa crise precisa que o painel mude de assunto, sem perder o resto de vista e sem ser arrancado da tela
que está olhando.

## Ideia

O modo de crise **não é um botão novo nem um registro novo**. É um estado **derivado dos gabinetes ativos**: abrir
um gabinete liga o modo, encerrar o último desliga. Quem decide que há crise continua sendo quem pode abrir o
gabinete (`crise.abrir`/`crise.gerir`). O modo só reflete isso no resto do painel.

## Fonte única: `GC.modoCrise`

Arquivo novo `js/modo-crise.js`, só lógica (carregado logo depois de `js/crise.js`; nos testes, pedir `crise.js`
já o traz).

```js
GC.modoCrise({ gabinetes, perfil, store, agora }) → {
  nivel: 'nenhum' | 'prontidao' | 'crise',
  gabinetes,       // ativos que cabem no perfil (mesma regra de gabineteDaPasta)
  principal,       // o que a faixa e a vista mostram (ver abaixo)
  bairros,         // bairro de cada gabinete + vizinhos (GC.data.bairros[].vizinhos, se houver; senão só o bairro)
  pastas,          // união de g.areas
  ocorrenciaIds,   // a de origem + as ligadas
  envolvido,       // visão da cidade, ou a pasta do perfil está em algum g.areas
  desde,           // abertoEm do principal
}
```

- **Nível:** um gabinete de ocorrência (`origem: 'ocorrencia'`) põe `crise`. Só preventivos (`origem: 'previsao'`)
  põem `prontidao`, que é mais leve (faixa e vista, sem mexer em "Precisam de você" nem na caixa).
- **Principal:** o de nível mais alto. No empate, o com mais demandas atrasadas e, depois, o mais recente.
  Com vários gabinetes, a faixa diz "+1 gabinete" e abre a listagem.
- **Ocorrências ligadas:** a de origem e as abertas que `GC.gruposRelacionados` juntaria a ela (mesmo tipo no bairro
  ou a menos de 400 m), mais as abertas nos `bairros` com tipo de um modelo do mesmo `grupo`. Nada é gerado só para
  o modo: tudo sai da store.
- **Quem vê o quê** (`GC.visaoDe(perfil)`):
  - `cidade`: o modo completo.
  - `pasta` com `envolvido`: o modo completo, recortado na pasta (`GC.areasDoPerfil`).
  - `pasta` sem envolvimento: só a faixa, em tom neutro ("Gabinete de crise ativo na cidade"), sem link para a sala
    se `gabineteDaPasta` não a deixa ver.
  - `portal`: nada aqui (o portal já mostra o comunicado publicado como manchete, ver abaixo).

Sem gabinete, `{ nivel: 'nenhum' }`. A função é pura e é recalculada a cada `render()`. A troca entre abas já vem do
evento `storage` de `gc.gabinetes.<cidade>` (`js/app/telas.js`).

## O que muda no painel

### 1. Faixa da crise (cabeçalho)

Uma faixa fixa logo abaixo do cabeçalho, em todas as telas do painel (não no telão, que tem a cena própria):

> 🚨 Gabinete de crise · Alagamento na Rua das Flores · há 1 h 12 · 4 de 9 demandas · 2 atrasadas · **Ir para a sala**

- A cor sai da gravidade da ocorrência de origem (prontidão usa a cor de atenção). Sem animação contínua: um
  realce de entrada só, desligado com `prefers-reduced-motion`.
- "Ao vivo · hora" da linha de contexto vira "Crise há 1 h 12".
- `document.title` ganha o prefixo "🚨 " (o `GC.semEmoji` de `js/icones.js` já trata o título).
- Na sala do próprio gabinete, a faixa encolhe (só o botão "Ver no mapa").
- Botões: "Ir para a sala" e, fora da vista de crise, "Ver como sala de crise" (ver 2).
- Código: `js/app/cabecalho.js` (a faixa é um elemento novo no `index.html`), estilo em `css/modo-crise.css`.

### 2. Vista "Sala de crise" (mapa e widgets)

Uma visualização gerada na hora (não salva em `GC.VISTAS_PRONTAS`), aplicada por `aplicarEstado` com `mapa`:

- **Filtros:** nenhum filtro de secretaria (a crise é de várias). Bairros = `modo.bairros`.
- **Mapa:** enquadramento no local do gabinete (ocorrência de origem ou área de risco), camadas do modelo (ver 3),
  legenda aberta. O que está fora dos `bairros` esmaece (classe no contêiner, como o `destacarCamada`), sem sumir.
  "Só o que pede atenção" fica ligado enquanto a vista estiver ativa, sem mexer na preferência `gc.mapa.soAtencao`.
- **Widgets:** `crise` (o do gabinete, de `js/widgets-extra.js`) fixado no mapa no primeiro lugar, mais `numeros`,
  `pulsos` das `modo.pastas` e os widgets do modelo. Metas, satisfação, entregas e sazonal saem dessa vista.
- A seleção de visualizações mostra a vista como "🚨 Sala de crise", no topo, enquanto o modo durar.

**Quando entra:**

1. Quem convocou o gabinete (ou abriu o preventivo) entra direto ao sair da sala para o mapa.
2. Os outros veem a faixa e entram pelo "Ver como sala de crise". O painel nunca troca sozinho a vista de quem
   está olhando outra coisa.
3. "Voltar ao painel normal" (na faixa, dentro da vista) sai sem encerrar o gabinete. A escolha fica em
   `gc.modoCrise.<cidade>.<usuário>` por id de gabinete (`{ [gid]: 'fora' | 'dentro' }`). Um gabinete novo pergunta
   de novo.

**Volta:** ao entrar, o estado atual (`GC.normalizarEstado` do que está na tela, com `mapa`) é guardado no mesmo
registro. Ao sair, ou quando o último gabinete é encerrado, o painel restaura esse estado. No encerramento, um aviso
traz o balanço (`gabinetes.balanco`) e "Voltar a <visualização>".

### 3. Modelo de crise diz como é o painel dela

Cada modelo em `js/modelos-crise.js` ganha um campo opcional:

```js
painel: { camadas: ['risco', 'obras', 'transito'], widgets: ['risco', 'obras'] }
```

- Padrões de fábrica por grupo (chuva/alagamento/deslizamento: `risco`, `obras`, `transito`; saúde: `leitos`,
  `farmacias`, `vigilancia`; segurança: `calor-bo`; incêndio/predial: `predios`, `risco`; evento: `eventos`,
  `transito`). Os nomes são os de `CAMADAS` em `js/app/camadas.js`; teste confere.
- O gabinete copia `painel` ao abrir (como já faz com `perguntas` e `orientacao`): mudar o modelo não mexe nas
  salas abertas.
- A tela de modelos (`js/tela-modelos-crise.js`) ganha a seção "Painel durante a crise", com as camadas e os widgets
  marcáveis. Quem muda continua sendo quem tem `crise.modelos`, com auditoria `crise_modelo_*` e "Desfazer".
- Sem `painel` no modelo nem no grupo: só o widget `crise`, `numeros` e `pulsos`, sem camadas extras.

### 4. "Precisam de você" e Central (nível `crise`)

- As ocorrências de `modo.ocorrenciaIds` sobem para o topo de "Precisam de você" com o selo "Crise".
- As decisões **fora da crise que não são críticas e não estouraram** vão para um grupo recolhido no fim:
  "Pode esperar a crise (n)". **Nenhum prazo muda.** É só ordem e agrupamento. O que estoura continua subindo
  (motivo `estourada`) e o crítico novo continua interrompendo.
- A Central ganha o filtro rápido "Da crise" (ids do modo), sem mudar os outros filtros.
- Código: o agrupamento sai de uma função pura nova, `GC.ordenarNaCrise(lista, modo)`, em `js/modo-crise.js`,
  chamada em `js/decisao.js` e em `js/tela-alertas.js`.

### 5. Caixa do secretário (pasta envolvida, nível `crise`)

As demandas do gabinete (`origem: 'gabinete'` em `GC.tarefasUnificadas`) passam à frente de todos os outros tipos.
As cobranças continuam logo depois. A mudança é só na ordem dos tipos de `js/caixa-entrada.js` quando recebe
`modoCrise`. Prontidão não mexe na caixa.

### 6. Maia

- No mapa, durante o modo, a Maia usa o foco `gabinete` (`js/ia/foco-gabinete.js`) do principal. As ações prontas
  "O que falta neste gabinete" e "Comunicado da crise" aparecem nos atalhos sem precisar estar na sala.
- Ação nova no mesmo grupo: "O que mudou na última hora" (registro do gabinete + ocorrências ligadas). Teste em
  `tests/maia-acoes.test.js`.
- Aviso de demanda do gabinete vencendo em 15 min, uma vez por demanda, com o mesmo molde dos avisos do
  escalonamento em `js/app/simulacao.js`. Nada é cobrado sozinho.

### 7. Telão

A cena `crise` já abre cada volta. No nível `crise`, o rodízio de `GC.roteiroTelao` fica só com as cenas `crise`,
`numeros` e `24h` (as de abertura e as marcadas `naCrise: true` no registro da cena). As outras voltam quando o
modo termina. Na janela de ajustes, aviso de que o roteiro está reduzido pela crise.

### 8. Portal do Cidadão

Nada a fazer: `comunicados()` em `js/portal-cidadao.js` já lê `g.comunicados` dos gabinetes, e a manchete já põe o
comunicado oficial na frente do aviso do mesmo nível. O modo não aparece no portal de outro jeito.

## Fora do escopo

- Declarar crise sem gabinete (o gabinete é o gatilho; abrir um preventivo já serve para "prontidão").
- Silenciar notificações ou esconder ocorrências fora da crise: elas esmaecem e se agrupam, nunca somem.
- Mudar prazos, gravidades ou limites de `GC.limitesAtencao` por causa da crise.
- Som, vibração ou notificação do sistema operacional.

## Permissões e auditoria

Nenhuma permissão nova: o modo só reflete gabinetes que a pessoa já pode ver. Entrar e sair da vista é preferência
pessoal, sem auditoria. A seção "Painel durante a crise" do modelo usa a auditoria `crise_modelo_salvar` que já existe.

## Arquivos

| Novo | Mexe |
|---|---|
| `js/modo-crise.js`, `css/modo-crise.css`, `tests/modo-crise.test.js` | `js/app/cabecalho.js` (faixa), `js/modelos-crise.js` (`painel`), `js/crise.js` (copiar `painel` ao abrir), `js/tela-modelos-crise.js`, `js/decisao.js`, `js/tela-alertas.js`, `js/caixa-entrada.js`, `js/ia/acoes-prontas.js`, `js/app/simulacao.js`, `js/modos-mapa.js` (roteiro), `js/telao/ajustes.js` |

**Compartilhados** (commit pequeno e separado): `index.html` (a faixa, a `<script>` e a `<link>`) e `js/app.js`
(calcular `modoCrise` no `render`, entrar/sair da vista guardando e restaurando o estado, passar o modo às partes).

## Testes (`tests/modo-crise.test.js`)

- Sem gabinete → `nenhum`; só preventivo → `prontidao`; com gabinete de ocorrência → `crise`.
- Escolha do principal (nível, atrasadas, mais recente).
- Pasta envolvida vê o modo completo; pasta de fora só `nivel` e `envolvido: false`; recorte por `GC.areasDoPerfil`.
- `ocorrenciaIds` inclui a origem e as relacionadas, e não inclui ocorrência de outro bairro e outro grupo.
- `GC.ordenarNaCrise`: as da crise primeiro, "pode esperar" sem críticas nem estouradas, nenhum prazo alterado.
- Caixa: com `modoCrise`, a demanda do gabinete vem antes da cobrança; sem modo, a ordem de sempre.
- Toda camada de `painel` nos modelos de fábrica existe em `CAMADAS`; todo widget existe em `GC.WIDGETS`.
- Encerrar o último gabinete → `nenhum` (a volta do estado é coberta no navegador).

## Fases

1. **Faixa e vista:** `js/modo-crise.js` (sem `ordenarNaCrise`), a faixa, a vista "Sala de crise" com entrar, sair e
   voltar, e `painel` nos modelos de fábrica (sem a seção na tela de modelos).
2. **Prioridade:** `GC.ordenarNaCrise` em "Precisam de você" e na Central, ordem da caixa do secretário.
3. **Resto:** seção "Painel durante a crise" na tela de modelos, Maia (foco no mapa, ação nova, aviso de vencimento)
   e o roteiro reduzido do telão.

### Como a fase 1 ficou (17/11/2026)

Feita: `js/modo-crise.js` (+ `tests/modo-crise.test.js`), `js/app/modo-crise.js`, `css/modo-crise.css`, `painel` nos
modelos de fábrica e copiado no gabinete. Diferenças em relação ao texto acima:

- **Bairros:** os dados não têm vizinhos; a vista usa só os bairros dos gabinetes. Como é um filtro de bairro comum, os
  pinos de fora do bairro saem do mapa (o esmaecer sem sumir fica para depois, junto com a fase 2).
- **Legenda fechada** na vista: aberta, ela cobria o widget do gabinete fixado no canto direito.
- **Seletor de visualizações:** ainda mostra a visualização de antes como "alterada"; o item "Sala de crise" no topo
  fica para a fase 3.
- **Faixa sempre atual:** além do `render`, a faixa se refaz ao convocar, ao trocar de rota, a cada gesto da sala
  (`atualizarCrise` em `js/app/telas.js`) e a cada 15 s.
- **Pasta de fora:** vê a faixa neutra e também o relógio "Crise há…" e o prefixo "Crise · " no título.

### Como a fase 2 ficou (17/11/2026)

Feita. `GC.ordenarNaCrise`, `GC.podeEsperarCrise`, `GC.criseMudaOrdem` e `GC.daCrise` em `js/modo-crise.js`:

- **Precisam de você** (`js/decisao.js`): grupo "Da crise agora" no topo, os grupos de sempre no meio e "Pode esperar
  a crise (n)" recolhido (um `<details>` que lembra se ficou aberto) antes de "Você já agiu". Pode esperar = nem
  crítica, nem estourada, nem com motivo `prazo` ou `escalada`. Selo "Crise" no cartão (também na aba Ativos e nas
  tratadas). A gaveta recebe o modo pelo `extra.modoCrise` do `decisao.atualizar` (`js/app.js`).
- **Central** (`js/tela-alertas.js`): chip "Da crise (n)" na linha das situações, só com gabinete aberto e alguma
  ocorrência ligada; selo "Crise" na coluna Alerta. O número conta também as relacionadas recolhidas embaixo da
  principal, como os outros números da Central. O estado vem de `estadoAlertas().modoCrise` (`js/app/telas.js`).
- **Caixa do secretário** (`js/caixa-entrada.js`): `crise: true` (só nível crise com a pasta envolvida, montado em
  `js/app/doca.js`) põe os itens `daCrise` (demandas do gabinete) antes de todos; selo "Crise" no Resumo do dia.
- Prontidão e pasta de fora não mudam a ordem. Nenhum prazo é tocado (teste cobra).

## Verificação no navegador

Abrir `index.html?simular=1`, convocar o gabinete numa ocorrência crítica e conferir: a faixa em todas as telas, a
entrada direta na vista para quem convocou, a vista com outro perfil de pasta envolvida e de pasta de fora, o
"Voltar ao painel normal", a volta ao encerrar e a faixa na segunda aba (evento `storage`).
