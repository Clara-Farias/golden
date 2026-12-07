(function (GC) {
  // Os blocos do Início como widgets (pedido de 30/11: o Início é o painel e o painel é o Início, tudo
  // personalizado). Cada bloco entra na mesma grade dos widgets de domínio (#widgets, js/widgets.js): ordem,
  // tamanho P/M/L, ocultar e adicionar pela gaveta Widgets, guardados na visualização em uso.
  // O conteúdo vem da tela do Início (js/tela-inicio.js, GC.blocosInicio), que sabe montar cada bloco com o estado
  // da tela; fora do Início (a gaveta de Indicadores do modo Mapa) eles não aparecem (soInicio, js/widgets.js).
  // Fixar no mapa também não: são a tela, não um número para levar ao mapa.
  // Identidade v2 (1º/12, docs/propostas/identidade-v2.html): a ordem de fábrica é a do protótipo — saudação com o
  // clima, Pulso da cidade, os números em placas, a Maia vê chegando, as próximas 48 horas, esta semana, o que deu
  // certo e as decisões; depois os blocos de antes (cartões dos módulos, linha do tempo, agenda, mapa, em dia).
  // As ordens ficam abaixo de 10 (os widgets de domínio começam em 10): decimais para caber os novos.
  const BLOCOS = [
    { id: 'inicio_destaque', ordem: 1, bloco: 'destaque', nome: 'Saudação e clima', icone: 'news', emoji: '☀', descricao: 'Como a cidade está agora, com a ação do momento' },
    { id: 'inicio_pulso', ordem: 1.2, bloco: 'pulso', nome: 'Pulso da cidade', icone: 'activity-heartbeat', emoji: '⏱', descricao: 'A carga de agora contra o comum para o dia e a hora' },
    { id: 'inicio_numeros', ordem: 1.4, bloco: 'numeros', nome: 'Números do momento', icone: 'numbers', emoji: '🔢', descricao: 'Quatro números que mudam com o clima da cidade' },
    { id: 'inicio_sinais', ordem: 1.6, bloco: 'sinais', nome: 'A Maia vê chegando', icone: 'radar', emoji: '📡', descricao: 'O que a Maia estima que vem aí, com a ação pronta' },
    { id: 'inicio_previsao', ordem: 1.8, bloco: 'previsao', nome: 'As próximas 48 horas', icone: 'clock-hour-4', emoji: '🕒', descricao: 'O mapa e a curva de agora até daqui a dois dias, com a régua do tempo' },
    { id: 'inicio_semana', ordem: 2, bloco: 'semana', nome: 'Esta semana', icone: 'calendar', emoji: '📅', descricao: 'Ocorrências por dia, com a previsão dos dias que faltam' },
    { id: 'inicio_boas', ordem: 2.2, bloco: 'boas', nome: 'O que deu certo', icone: 'flag', emoji: '🏁', descricao: 'O que andou bem desde ontem' },
    { id: 'inicio_decisoes', ordem: 2.4, bloco: 'decisoes', nome: 'Esperam a sua decisão', icone: 'gavel', emoji: '⚖', descricao: 'O que só você resolve: prazos, recursos, remanejamentos e publicações' },
    { id: 'inicio_modulos', ordem: 2.6, bloco: 'modulos', nome: 'Pedem atenção', icone: 'layout-grid', emoji: '📊', descricao: 'Os cartões dos seus módulos que pedem atenção agora' },
    { id: 'inicio_tempo', ordem: 2.8, bloco: 'tempo', nome: 'Linha do tempo de hoje', icone: 'history', emoji: '🕰', descricao: 'Alertas abertos ao longo do dia, com o pico' },
    { id: 'inicio_agenda', ordem: 3, bloco: 'agenda', nome: 'Agenda da semana', icone: 'calendar-event', emoji: '📅', descricao: 'Os próximos 5 dias do gabinete' },
    { id: 'inicio_mapa', ordem: 3.2, bloco: 'mapa', nome: 'Mapa da cidade', icone: 'map-2', emoji: '🗺', descricao: 'Os bairros pela situação, com o mapa ao lado ou em tela cheia' },
    { id: 'inicio_emdia', ordem: 3.4, bloco: 'emdia', nome: 'Em dia', icone: 'circle-check', emoji: '✅', descricao: 'Os módulos que não pedem nada agora' },
  ];
  // A ordem de fábrica no Início (também o começo das visualizações prontas, js/visualizacoes.js).
  GC.WIDGETS_INICIO = BLOCOS.map((b) => b.id);
  GC.BLOCO_DO_WIDGET = Object.fromEntries(BLOCOS.map((b) => [b.id, b.bloco]));

  BLOCOS.forEach((b) => {
    GC.registrarWidget({ id: b.id, ordem: b.ordem, nome: b.nome, emoji: b.emoji, icone: b.icone, categoria: 'inicio', soInicio: true, descricao: b.descricao });
    GC.conteudoWidget[b.id] = () => (GC.blocosInicio ? GC.blocosInicio(b.bloco) : '');
  });
  // As visualizações prontas começam pelos blocos do Início (a "Cidade inteira" já os tem pelo painel padrão,
  // que segue a ordem do catálogo). Trocar de visualização troca o Início inteiro, com os widgets dela embaixo.
  // Tamanhos de fábrica (a grade do Início tem 12 colunas em tela larga, css/inicio-base.css): Médio para os blocos
  // grandes do protótipo (saudação, pulso, números, Maia, 48 horas); Compacto (um terço da linha, como os três
  // cartões da fileira de baixo do protótipo) para semana, o que deu certo e decisões.
  // Na Cidade inteira, os blocos da fileira de baixo vão de meia linha (agenda, mapa, em dia): o mapa fica ao lado
  // dos cartões dos módulos, da mesma altura, e a linha do tempo com a agenda embaixo dela fecham a mesma altura.
  GC.TAMANHOS_INICIO = { inicio_semana: 'p', inicio_boas: 'p', inicio_decisoes: 'p' };
  // Cada visualização pronta temática tem o próprio Início (1º/12: com os 13 blocos na frente de todas, trocar de
  // visualização não mudava nada à vista). Só a "Cidade inteira" tem a saudação (pedido de 1º/12): as temáticas
  // abrem direto no widget do tema, com um bloco do Início que combina ao lado; depois, só os blocos que fazem
  // sentido ali. Larguras em colunas (grade de 6), escolhidas pelas alturas medidas no painel em 1º/12: os lados
  // fecham na mesma altura (um par lado a lado, ou um bloco alto ao lado de dois baixos), sem branco embaixo.
  GC.INICIO_DAS_PRONTAS = {
    criticas: { ordem: ['numeros', 'inicio_decisoes', 'inicio_tempo', 'desempenho', 'inicio_mapa', 'inicio_modulos'],
      tamanhos: { numeros: 6, inicio_decisoes: 3, inicio_tempo: 3, desempenho: 3, inicio_mapa: 3, inicio_modulos: 6 } },
    chuva: { ordem: ['risco', 'obras', 'inicio_sinais', 'inicio_mapa', 'pulsos', 'inicio_agenda', 'numeros', 'inicio_previsao'],
      tamanhos: { risco: 3, obras: 3, inicio_sinais: 3, inicio_mapa: 3, inicio_agenda: 3, numeros: 3, inicio_previsao: 6 } },
    saude: { ordem: ['leitos', 'inicio_semana', 'medicamentos', 'desempenho', 'satisfacao', 'social', 'pulsos', 'inicio_sinais'],
      tamanhos: { leitos: 4, inicio_semana: 2, medicamentos: 3, desempenho: 3, satisfacao: 4, social: 2, inicio_sinais: 6 } },
    seguranca: { ordem: ['seguranca', 'inicio_pulso', 'inicio_tempo', 'inicio_mapa', 'desempenho', 'pulsos', 'inicio_semana'],
      tamanhos: { seguranca: 6, inicio_pulso: 3, inicio_tempo: 3, desempenho: 3, inicio_mapa: 3, inicio_semana: 6 } },
    educacao: { ordem: ['educacao', 'social', 'inicio_sinais', 'inicio_agenda', 'inicio_boas', 'desempenho', 'pulsos'],
      tamanhos: { educacao: 4, social: 2, inicio_sinais: 3, inicio_agenda: 3, inicio_boas: 3, desempenho: 6 } },
    frota: { ordem: ['frota', 'inicio_pulso', 'inicio_tempo', 'inicio_previsao', 'inicio_mapa', 'pulsos', 'desempenho'],
      tamanhos: { frota: 6, inicio_pulso: 3, inicio_tempo: 3, inicio_previsao: 4, inicio_mapa: 2, desempenho: 6 } },
    limpeza: { ordem: ['coleta', 'inicio_boas', 'desempenho', 'inicio_mapa', 'inicio_semana', 'inicio_emdia', 'pulsos'],
      tamanhos: { coleta: 4, inicio_boas: 2, desempenho: 3, inicio_mapa: 3, inicio_semana: 3, inicio_emdia: 3 } },
  };
  (GC.VISTAS_PRONTAS || []).forEach((v) => {
    if (!v.widgets) return;
    const proprio = GC.INICIO_DAS_PRONTAS[v.id];
    if (proprio) {
      // Os widgets do tema que a lista não citar vão para o fim (nada some da visualização).
      const resto = v.widgets.ativos.filter((id) => !proprio.ordem.includes(id) && !GC.WIDGETS_INICIO.includes(id));
      v.widgets.ativos = [...proprio.ordem, ...resto];
      v.widgets.tamanhos = Object.assign({}, GC.TAMANHOS_INICIO, proprio.tamanhos, v.widgets.tamanhos || {});
      return;
    }
    if (v.widgets.ativos !== GC.WIDGETS_PADRAO) v.widgets.ativos = [...GC.WIDGETS_INICIO, ...v.widgets.ativos.filter((id) => !GC.WIDGETS_INICIO.includes(id))];
    v.widgets.tamanhos = Object.assign({}, GC.TAMANHOS_INICIO, v.widgets.tamanhos || {});
  });
})(window.GC = window.GC || {});
