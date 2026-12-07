(function (GC) {
  // Tema da Maia (IA roteirizada): os sinais de js/ia/sinais.js, "o que vem aí" antes de virar alerta.
  // "O que dá para antecipar?", "o que vai dar problema?". Lista todos os do recorte (sem o limite do Início e sem as
  // dispensas de cada pessoa), agrupados por quando: hoje, esta semana, este mês. As ações são as dos sinais.
  // Cuidado com as palavras: "vem por aí" é do calendário sazonal, "vem aí" é do card de entregas e "previsão" é do
  // tema de risco. Aqui ficam só as de antecipar e prevenir.
  const { plural } = GC.iaUtil;
  const MAX_ACOES = 6;

  const GRUPOS = [
    { ate: 24, nome: 'Nas próximas 24 h' },
    { ate: 7 * 24, nome: 'Nesta semana' },
    { ate: Infinity, nome: 'Neste mês' },
  ];
  const confianca = (s) => (s.confianca === 'alta' ? '' : ` (${GC.CONFIANCA_SINAL[s.confianca].toLowerCase()})`);
  const tarefas = () => (GC.tarefas && GC.tarefas.lista ? GC.tarefas.lista() : []);

  GC.temasIA.push({
    ordem: 15, // antes dos temas de domínio: quem pede "antecipar" quer a lista junta
    id: 'sinais',
    chaves: [{ termo: 'antecip', peso: 4 }, { termo: 'vai dar problema', peso: 4 }, { termo: 'vao dar problema', peso: 4 },
      { termo: 've chegando', peso: 4 }, { termo: 'vem chegando', peso: 4 }, { termo: 'pela frente', peso: 3 },
      { termo: 'prevenir', peso: 3 }, { termo: 'prevencao', peso: 3 }, { termo: 'preventiv', peso: 2 }, { termo: 'adiantar', peso: 3 },
      { termo: 'antes de acontecer', peso: 4 }, { termo: 'antes que aconteca', peso: 4 }],
    nome: 'O que vem aí',
    assunto: 'do que dá para antecipar antes de virar alerta',
    exemplo: 'O que dá para antecipar?',
    disponivel: () => !!GC.sinaisMaia,
    responder(ctx) {
      const lista = GC.sinaisMaia({ ocorrencias: ctx.ocorrencias || [], tarefas: tarefas() }, { areas: ctx.areasPerfil || null });
      if (!lista.length) {
        return { texto: 'Não vejo nada chegando que peça ação antes: nenhuma encosta passa do limite com a chuva prevista, nenhum remédio acaba antes do pedido, nenhum evento da semana está com frente atrasada.', acoes: [] };
      }
      const partes = [`Vejo ${plural(lista.length, 'coisa que dá para antecipar', 'coisas que dá para antecipar')}.`];
      let de = 0;
      GRUPOS.forEach((g) => {
        const doGrupo = lista.filter((s) => s.horizonteH > de && s.horizonteH <= g.ate);
        de = g.ate;
        if (!doGrupo.length) return;
        partes.push(`${g.nome}: ${doGrupo.map((s) => `${GC.tipoSinal(s.tipo).emoji} ${s.titulo}, ${s.quando}${confianca(s)}`).join('; ')}.`);
      });
      const primeiro = lista[0];
      partes.push(`O mais perto: ${primeiro.porque}`);
      partes.push('São estimativas pela previsão do tempo, pelo estoque, pela agenda e pelo histórico; nada vira demanda sem você passar.');
      // Uma ação por sinal (a primeira que a pessoa pode fazer), até 6.
      const acoes = lista.map((s) => (s.acoes || []).find((a) => GC.acaoSinalPermitida(a))).filter(Boolean).slice(0, MAX_ACOES);
      return { texto: partes.join(' '), acoes };
    },
    origem: {
      areas: ['defesa_civil', 'limpeza', 'saude', 'seguranca', 'mobilidade'],
      fontes: ['inmet.previsao_chuva', 'defesa_civil.areas_risco', 'saude.estoque_caf', 'saude.central_leitos', 'saude.sinan_notificacoes', 'eventos.plano_operacao', 'secretarias.series_mensais'],
      consulta: 'SELECT tipo, alvo, horizonte_h, confianca FROM maia.sinais WHERE horizonte_h <= 720 ORDER BY horizonte_h',
    },
    base: { periodo: 'próximos 30 dias', registros: () => (GC.TIPOS_SINAL || []).length },
    selo: 'previsao',
  });
})(window.GC = window.GC || {});
