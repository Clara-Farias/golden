# Regras de alerta configuráveis: várias por tipo, salvas e com editor

Data: 2026-11-12 · Branch: `versao-davi` · Fase 1 de 4 (ver "Fases")

## Contexto

Hoje a regra de alerta é um rótulo, não uma configuração:

- `GC.data.regras` (`js/data-alertas.js`) é um dicionário `tipo → { expressao, fontes, disparos30d, texto }`. A
  `expressao` é uma string que só aparece na tela. Nada a avalia: as ocorrências chegam prontas de
  `ocorrenciasExtras` (`js/app/simulacao.js`), já com gravidade, e a regra é achada depois pelo `tipo`.
- Uma regra por tipo, para a cidade inteira. Não dá para ter um alagamento mais sensível num bairro baixo.
- O prazo é fixo por gravidade (`GC.data.prazoMin`), igual para semáforo e para buraco.
- O que vai para "Precisam de você" é constante no código (`GC.motivosAtencao` em `js/store.js`:
  `RECORRENTE_MIN = 6`, só crítica e alta, "conjunta" e "prazo" escritos à mão).
- A única configuração é pausar ou reativar (`store.alternarRegra`). A pausa vive num `Set` dentro do
  `criarStore`: recarregar a página perde tudo, e não há separação por cidade.
- A regra criada pela Maia (`store.criarRegra`, ação `criarAlerta`) é só registro: 0 disparos, sem editar, sem
  excluir, sem disparar.
- A matriz `GC.MATRIZ_PERMISSOES` não diz quem pode mexer em regras. A auditoria já tem a ação `regra`
  ("Mudou regra de alerta"), usada só na pausa.

## Objetivo

A regra de alerta vira uma configuração de verdade: estruturada, salva por cidade, com várias regras por tipo,
recorte por bairro, gravidade e prazo próprios, permissão por perfil e registro na auditoria. Nas fases
seguintes ela ganha editor, escalonamento e, onde há dado simulado para medir, passa a disparar sozinha.

## Decisões

1. **Registro próprio, no mesmo padrão das cobranças.** `js/regras-alerta.js` (`GC.regrasAlerta`), guardado em
   `localStorage` em `gc.regras.<cidade>`. As abas se falam pelo evento `storage`, como em `gc.cobrancas.<cidade>`.
2. **As 21 regras de `data-alertas.js` são o padrão de fábrica e não mudam.** O registro guarda só o que o
   usuário mudou (sobreposição por id) e as regras novas. "Restaurar padrão" apaga a sobreposição. Excluir só
   vale para regra criada pelo usuário ou pela Maia; regra padrão se pausa ou se restaura.
3. **Sem nenhuma edição, o painel fica idêntico ao de hoje.** Gravidade e prazo das regras padrão começam em
   `null` ("o da ocorrência" e "o da gravidade"). Esse é o primeiro teste da fase.
4. **A regra tem id próprio; o `tipo` é o que a liga à ocorrência.** Pode haver várias regras para o mesmo tipo.
   Para cada ocorrência vale a regra ativa **mais específica**: uma com recorte de bairros que inclui o bairro da
   ocorrência vence a da cidade inteira; em empate, a de menor `ordem`. Se a mais específica estiver pausada, a
   ocorrência fica retida (não cai na regra geral: pausar o alagamento do Centro é calar o Centro).
5. **Editar uma regra não muda o passado.** Gravidade e prazo valem para ocorrências que nascem depois da
   mudança. A linha do tempo da ocorrência diz qual regra disparou e em que versão ("Regra Alagamento · Centro
   (v3) disparou").
6. **A regra é estruturada; o texto sai dela.** Condições são `{ metrica, operador, valor, janelaMin }` sobre um
   catálogo de métricas (`GC.METRICAS_ALERTA`). A expressão técnica e o texto em linguagem de gente são gerados
   da estrutura, para nunca se contradizerem. As 21 padrão mantêm o `texto` escrito à mão enquanto não forem
   editadas.
7. **O histórico não se reescreve.** `disparos30d` das regras padrão continua sendo a base de
   `GC.alertas30d` e do relatório de alertas. Regra nova começa com 0 e soma os disparos da sessão
   (`disparosSessao`), mostrados à parte ("3 nesta sessão"), sem entrar no total de 30 dias.
8. **Pausa pode ter hora para acabar.** "Pausar por 1 h / 4 h / até reativar". A pausa vencida volta sozinha e
   solta as retidas na ordem em que chegaram, como hoje no reativar.
9. **As retidas continuam na memória da aba.** Cada aba simula a própria cidade (como nas cobranças); o que é
   compartilhado entre abas é a configuração, não a fila.

## Registro

Regra efetiva (padrão + sobreposição, ou criada):

```js
{
  id: 'alagamento',                 // padrão: o tipo; criada: 'rg-<n>'; da Maia: 'maia-<n>'
  versao: 1,
  origem: 'padrao',                 // padrao | personalizada | maia
  rascunho: false,                  // da Maia, até alguém revisar e ativar (fase 2)
  nome: 'Alagamento',
  tipo: 'alagamento',               // liga à ocorrência
  area: 'defesa_civil',
  ordem: 10,
  escopo: { bairros: [] },          // vazio = cidade inteira
  condicoes: [
    { metrica: 'chuva_mm_h', operador: '>', valor: 30, janelaMin: 60 },
    { metrica: 'chamados_156', operador: '>=', valor: 5, janelaMin: 60, mesmaArea: true },
  ],
  combinar: 'E',                    // E | OU
  fontes: ['Sensores pluviométricos', 'Central 156'],
  gravidade: { base: null, sobe: [] },  // sobe: [{ metrica: 'afetados', operador: '>', valor: 1000, para: 'critica' }]
  prazoMin: null,                   // null = GC.data.prazoMin[gravidade]
  pausa: null,                      // { desde, ate: null | timestamp, quem }
  disparos30d: 6,                   // só as padrão; criadas: 0
  editadaEm: null, editadaPor: null,
}
```

O que vai para o `localStorage`:

```js
{
  sobreposicoes: { alagamento: { versao: 2, prazoMin: 60, editadaEm, editadaPor } },
  criadas: [ /* regras inteiras, origem personalizada ou maia */ ],
  pausas: { alagamento: { desde, ate, quem } },
  seq: 3,
}
```

Catálogo de métricas (`GC.METRICAS_ALERTA`, em `js/regras-alerta.js`): `{ id, nome, unidade, area, fonte,
operadores }`. A fase 1 traz as métricas usadas pelas 21 regras padrão e mais `afetados` (para subir a
gravidade). Nas fases 1 a 3 a métrica só descreve; a fase 4 dá a algumas um `ler(dados)`.

## Peças

| Arquivo | O que muda |
|---|---|
| `js/regras-alerta.js` (novo) | registro, catálogo de métricas, `paraOcorrencia(o)`, `efetivas()`, `salvar`, `restaurar`, `excluir`, `pausar(id, ateMin)`, `retomar`, `emPalavras(regra)`, `expressao(regra)` |
| `js/data-alertas.js` | cada uma das 21 regras ganha `condicoes`, `combinar` e `ordem` (o `texto` e a `expressao` atuais ficam) |
| `js/store.js` (compartilhado) | `preparar` lê gravidade e prazo de `GC.regrasAlerta.paraOcorrencia(o)` e grava `o.regraId`/`o.regraVersao`; `adicionar` retém pela regra efetiva; `regras()`, `alternarRegra` e `criarRegra` passam a delegar ao registro |
| `js/perfil.js` | `GC.podeNaRegra(acao, regra, perfil)` e a linha nova na `GC.MATRIZ_PERMISSOES` |
| `js/auditoria.js` | ações `regra_criada`, `regra_editada` (com antes e depois), `regra_excluida`, `regra_restaurada`; a `regra` atual continua para pausa e retomada |
| `js/tela-alertas.js` | lista de regras mostra origem, recorte, pausa com hora, "modificada" e "Restaurar padrão" |
| `js/app/telas.js` | `aoAlternarRegra` vira `aoRegra(id, acao, dados)` e audita |
| `js/data-alertas.js` → `GC.detalharOcorrencia` | usa a regra de `o.regraId` quando houver |
| `index.html`, `cidadao.html` | `<script src="js/regras-alerta.js">` logo depois de `js/data-alertas.js` |

## Permissões

Nova linha na matriz: `['Regras de alerta', 'Todas: criar, editar, pausar, excluir', 'Só as da pasta: criar, editar, pausar', '']`.

- Gestor geral: tudo.
- Gestor do setor: cria, edita, pausa e restaura regras cujo `area` é a da pasta. Não exclui (pede ao gestor
  geral) e não muda o `area` da regra para outra pasta.
- Cidadão: não vê regras.
- `GC.podeNaRegra` é a única fonte da regra: a Central, o editor e a Maia passam por ela.

## Telas

### Fase 1: lista de regras na Central de alertas

Cada item da coluna "Regras de monitoramento":

- nome, selo de origem (`padrão`, `sua`, `da Maia`) e, se mudou, `modificada · v2`;
- recorte: "Cidade inteira" ou os bairros;
- texto em palavras (a expressão técnica fica no `title`, como hoje na tabela);
- a chave Ativa/Pausada abre um menu curto: Pausar por 1 h, por 4 h, até reativar. Pausada mostra
  "pausada até 15h20 · 2 retidas";
- "Restaurar padrão" quando houver sobreposição.

Rodapé da coluna: "Gerenciar regras →" (leva à tela da fase 2; na fase 1 o link não aparece).

### Fase 2: tela `#/regras` e editor `#/regras/<id>`

- Lista com filtros (secretaria, origem, ativas/pausadas/rascunhos) e "+ Nova regra" (ou "Duplicar" a partir de
  uma existente, que é o jeito mais comum de criar a versão de um bairro).
- Editor em passos, sem campo de texto livre para a regra: quando (condições com métrica, operador, valor,
  janela; E/OU), onde (cidade inteira ou bairros, pelo mapa ou pela lista), quanto pesa (gravidade base e
  subidas), prazo (horas). A prévia em palavras atualiza a cada mudança.
- "Testar nos últimos 30 dias": quantas vezes a regra teria disparado, por bairro, a partir de `historico30d` e
  dos `disparos30d` da regra de origem. O resultado é estimativa e a tela diz isso.
- Salvar sobe a versão e audita com antes e depois.
- Entrada pelo menu ⋯ (junto de Auditoria e Usuários) e pela Central. Rota nova em `js/rotas.js`; perfil sem
  permissão cai em `js/tela-aviso.js`.

## Maia

- Fase 1: `criarAlerta` cria a regra no registro com `origem: 'maia'` e `rascunho: true`, pausada. A resposta
  diz "Rascunho salvo. Revise e ative na Central de alertas." A validação do contrato (`alertaValido` em
  `js/contrato.js`) continua igual.
- Fase 2: o rascunho abre no editor. Quando a expressão da Maia usa métricas do catálogo, as condições vêm
  preenchidas; senão, o editor mostra a expressão original para o usuário montar as condições.
- Tema novo (`js/ia/tema-regras.js`): "quais regras estão pausadas?", "quem mudou a regra de alagamento?",
  "quantos alertas a regra X disparou?". Ações prontas em `js/ia/acoes-prontas.js`, com teste em
  `tests/maia-acoes.test.js`.

## Fases

1. **Base (esta spec em detalhe).** Registro salvo por cidade, várias regras por tipo, recorte por bairro,
   gravidade e prazo por regra, pausa com hora, permissões, auditoria e a lista da Central.
2. **Editor.** Tela `#/regras`, editor em passos, duplicar, testar nos últimos 30 dias, rascunhos da Maia.
3. **Atenção e escalonamento.** Os limites de `GC.motivosAtencao` (caso repetido: quantos chamados e de que
   gravidade; "quase estourando" a 75% do prazo) passam a ser configuração global, com padrão igual ao de hoje.
   Por regra: escalonamento (`[{ aposMin, acao: 'avisar_gabinete' | 'propor_cobranca' }]`), intervalo mínimo entre
   disparos no mesmo bairro e juntar automaticamente a ocorrência repetida num raio. A cobrança continua sendo
   ato do prefeito: o escalonamento só a **propõe** (aparece em "Precisam de você" com o botão pronto), nunca
   cobra sozinho.
4. **Regras que disparam sozinhas.** Métricas do catálogo ganham `ler(dados)` sobre o que já é simulado:
   ocupação de leitos e UTI por unidade (`GC.leitos.resumo`), horas até a chuva passar do limiar da área
   (`GC.risco.resumo`), dias de estoque de remédio (`GC.medicamentos.resumo`), rotas de coleta atrasadas
   (`GC.coleta.resumo`), linhas críticas e tempo de resposta do SAMU (`GC.frota.resumo`). Um avaliador
   (`GC.regrasAlerta.avaliar(dados)`) roda no relógio da simulação e cria a ocorrência pelo `store.adicionar`,
   sem duplicar enquanto a anterior do mesmo alvo estiver aberta. Mudar o limiar no editor muda o que aparece no
   mapa.

## Testes

`tests/regras-alerta.test.js` (carregando `'regras-alerta.js'` e o que ele precisa):

- sem edição, `efetivas()` devolve as 21 regras com os mesmos campos de hoje, e toda ocorrência nasce com a
  mesma gravidade e o mesmo prazo de antes;
- sobreposição muda só o campo editado, sobe a versão, e "restaurar" volta ao padrão;
- regra com recorte de bairro vence a da cidade inteira; em empate vence a menor `ordem`; mais específica
  pausada retém a ocorrência;
- prazo e gravidade da regra valem para ocorrências novas, não para as já abertas;
- pausa com hora: antes da hora retém, depois solta as retidas na ordem;
- registro separado por cidade (`gc.regras.media` não aparece em outra cidade);
- `emPalavras` e `expressao` geradas da estrutura batem com as condições;
- `podeNaRegra`: setor edita a da pasta e não a de outra, não exclui; cidadão não faz nada;
- auditoria registra criar, editar (com antes e depois), excluir e restaurar.

Ajustes nos testes que já existem: `tests/store.test.js` (pausa e retenção passam pelo registro) e, se o
`criarAlerta` mudar de texto, o teste da Maia que o cobre.

## Ordem dos commits

1. `feat(regras): registro de regras de alerta salvo por cidade` (`js/regras-alerta.js`, condições nas 21 regras
   de `js/data-alertas.js`, testes).
2. `feat(regras): permissões e auditoria das regras` (`js/perfil.js`, `js/auditoria.js`).
3. `refactor(store): prazo, gravidade e pausa vêm da regra efetiva` (só `js/store.js`, commit pequeno: arquivo
   compartilhado).
4. `feat(alertas): regras com origem, recorte e pausa com hora na Central` (`js/tela-alertas.js`,
   `js/app/telas.js`, CSS da Central).
5. `chore: carrega js/regras-alerta.js` (`index.html`, `cidadao.html`: arquivo compartilhado, commit separado).
6. `feat(maia): regra da Maia vira rascunho` (`js/app.js` no `executar`, mudança de poucas linhas).

## Textos

- Pausa: "Pausada até 15h20 · 2 retidas" / "Pausada até reativar · nenhuma retida".
- Retenção (Maia): "🔕 Alerta retido: {título}. A regra “{nome}” está pausada até {hora}."
- Restaurar: "Voltar ao padrão? A regra fica como veio no sistema e a versão {n} sai do ar."
- Sem permissão: "Esta regra é da {secretaria}. Peça a quem cuida dela ou ao Gabinete do Prefeito."
- Rascunho da Maia: "Rascunho salvo. Revise e ative na Central de alertas."

## Fora desta fase

- Editor e tela `#/regras` (fase 2).
- Limites de atenção e escalonamento (fase 3).
- Avaliação automática sobre os dados simulados (fase 4).
- Canais de aviso fora do painel (e-mail, SMS): o protótipo não envia nada; quando entrar, só como registro
  simulado.
- Horário de silêncio por regra.

## Em aberto

- O `disparos30d` de uma regra duplicada a partir de uma padrão: começa em 0 ou herda a estimativa proporcional
  aos bairros do recorte? A proposta é 0, com a estimativa só no "Testar nos últimos 30 dias".
- ~~Na fase 4, confirmar que todo alvo medido tem bairro~~ Confirmado: unidade, área de risco e farmácia têm `bairroId`;
  rota e linha têm lista de bairros (vale o primeiro, ou o primeiro do recorte da regra). Farmácia e SAMU ficaram de fora
  por falta de tipo de alerta entre as 21 regras; entram quando houver um tipo "falta de remédio" / "tempo de resposta".
- O gestor do setor deveria poder criar regra com recorte de bairros fora da sua área de atuação? Hoje a pasta
  vale para a cidade inteira; a proposta é permitir.
