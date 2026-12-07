(function (GC) {
  // Tema da Maia (IA roteirizada): Comunicação (js/comunicacao.js e js/comunicacao-maia.js).
  // "Quais pautas você sugere?", "O que está esperando aprovação?", "O que vamos publicar nesta semana?",
  // "Escreva a publicação da inauguração da UBS Bela Vista" (abre a tela com a pauta e o texto prontos).
  // A Maia nunca publica nem aprova: só sugere e escreve; a pessoa revisa na tela Comunicação.
  const { plural, normalizar, nomes } = GC.iaUtil;
  const DIA = 86400000;
  const nomeUsuario = (id) => { const u = id && GC.buscarUsuario ? GC.buscarUsuario(id) : null; return u ? u.nome : 'alguém da assessoria'; };
  const quando = (ms) => new Date(ms).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  const abrir = (rota, rotulo = '📢 Abrir Comunicação') => ({ rotulo, tipo: 'abrirTela', payload: { rota: Object.assign({ tela: 'comunicacao' }, rota) } });
  const visiveis = (ctx) => GC.comunicacao.lista().filter((p) => !(ctx.areasPerfil && ctx.areasPerfil.length) || (p.pauta && ctx.areasPerfil.includes(p.pauta.area)));
  const pautasDe = (ctx) => GC.pautasComunicacao({ areas: ctx.areasPerfil && ctx.areasPerfil.length ? ctx.areasPerfil : null, posts: GC.comunicacao.lista(), store: GC.storeAtual });

  function pautas(ctx) {
    const lista = pautasDe(ctx);
    if (!lista.length) return { texto: 'Agora não há pauta nova nos dados do painel: as entregas, as temporadas e os números da semana já têm publicação ou não pedem uma. Você pode escrever uma publicação avulsa na tela Comunicação.', acoes: [abrir({})] };
    const linha = (p) => `${p.titulo} (${GC.TIPOS_PAUTA[p.tipo].nome.toLowerCase()}: ${p.motivo.replace(/\.$/, '').toLowerCase()})`;
    return {
      texto: `Sugiro ${plural(lista.length, 'pauta', 'pautas')} para as redes: ${nomes(lista.map(linha))}. Comece pela primeira: ${lista[0].tipo === 'entrega' ? 'entrega é o que o morador mais procura' : 'é a mais urgente'}. Eu escrevo o texto e a versão de cada rede; a publicação só sai depois da revisão de outra pessoa da assessoria.`,
      acoes: [abrir({ nova: GC.chavePauta(lista[0]) }, `📢 Escrever: ${lista[0].nome}`), abrir({})],
    };
  }

  function escrever(ctx, q) {
    const todas = GC.pautasComunicacao({ areas: ctx.areasPerfil && ctx.areasPerfil.length ? ctx.areasPerfil : null, posts: [], store: GC.storeAtual, limite: 99 });
    const entregas = todas.filter((p) => p.tipo === 'entrega');
    // A entrega citada pelo nome; senão a inauguração mais próxima; senão a primeira pauta de entrega.
    const citada = entregas.find((p) => q.includes(normalizar(p.nome).replace(/ inaugurada$/, ''))) || entregas.find((p) => normalizar(p.nome).split(' ').filter((w) => w.length > 4).some((w) => q.includes(w)) && /inaugur|entreg|ubs|escola|obra/.test(q));
    const p = citada || entregas.find((x) => x.futura) || entregas[0] || todas[0];
    if (!p) return { texto: 'Não encontrei uma entrega com pauta agora (inauguração marcada, data confirmada ou entrega dos últimos 15 dias). Você pode escrever uma publicação avulsa na tela Comunicação.', acoes: [abrir({ nova: 'avulsa' }, '📢 Nova publicação')] };
    const t = GC.textosPost(p);
    const ja = GC.comunicacao.lista().find((x) => x.estado !== 'cancelado' && x.pauta && GC.chavePauta(x.pauta) === GC.chavePauta(p));
    const conf = GC.conferirPost({ texto: t.texto, porRede: t.porRede, redes: ['instagram', 'facebook', 'x', 'whatsapp'], card: p.card ? Object.assign({ alt: 'x' }, p.card) : null, pauta: p });
    const bloqueios = conf.filter((c) => c.nivel === 'bloqueio');
    return {
      texto: `Escrevi a publicação de "${p.nome}" para Instagram, Facebook, X e o canal de WhatsApp${p.card ? ', com o card' : ''}. O texto-mãe: "${t.texto}"${bloqueios.length ? ` A conferência encontrou ${plural(bloqueios.length, 'bloqueio', 'bloqueios')}: ${nomes(bloqueios.map((b) => b.texto.split(':')[0].toLowerCase()))}.` : ' A conferência não encontrou bloqueio.'}${ja ? ` Atenção: já existe a publicação "${ja.titulo}" (${GC.ESTADOS_POST[ja.estado].toLowerCase()}) sobre esta pauta.` : ''} Abra para revisar e enviar para revisão: quem aprova é outra pessoa da assessoria.`,
      acoes: [abrir({ nova: GC.chavePauta(p) }, '📢 Abrir a publicação para revisar')],
    };
  }

  function aprovacao(ctx) {
    const lista = visiveis(ctx).filter((p) => p.estado === 'revisao');
    if (!lista.length) return { texto: 'Nenhuma publicação está esperando aprovação agora.', acoes: [abrir({})] };
    const config = GC.comunicacao.config();
    const linha = (p) => {
      const pend = GC.pendenciasPost(p, GC.conferirPost(p, { config }));
      const extra = pend.bloqueios.length ? `, ${plural(pend.bloqueios.length, 'bloqueio', 'bloqueios')} na conferência` : pend.avisos.length ? `, ${plural(pend.avisos.length, 'aviso', 'avisos')} sem ciência` : ', conferência sem bloqueio';
      return `"${p.titulo}" (de ${nomeUsuario(p.autorId)}${extra})`;
    };
    return {
      texto: `${plural(lista.length, 'publicação espera', 'publicações esperam')} aprovação: ${nomes(lista.map(linha))}. Quem escreveu não aprova a própria: a aprovação é de outra pessoa da assessoria ou do gestor geral.`,
      acoes: [abrir({ pub: lista[0].id }, `📢 Abrir "${lista[0].titulo}"`), abrir({ sit: 'revisao' })],
    };
  }

  function semana(ctx) {
    const agora = GC.agora ? GC.agora() : Date.now();
    const lista = visiveis(ctx);
    const agendadas = lista.filter((p) => p.estado === 'agendado' && p.agendadoPara <= agora + 7 * DIA).sort((a, b) => a.agendadoPara - b.agendadoPara);
    const aprovadas = lista.filter((p) => p.estado === 'aprovado');
    const revisao = lista.filter((p) => p.estado === 'revisao');
    const partes = [];
    partes.push(agendadas.length ? `Agendadas para os próximos 7 dias: ${nomes(agendadas.map((p) => `"${p.titulo}" (${quando(p.agendadoPara)})`))}.` : 'Nada agendado para os próximos 7 dias.');
    if (aprovadas.length) partes.push(`${plural(aprovadas.length, 'aprovada espera', 'aprovadas esperam')} data: ${nomes(aprovadas.map((p) => `"${p.titulo}"`))}.`);
    if (revisao.length) partes.push(`${plural(revisao.length, 'está', 'estão')} em revisão.`);
    const pts = pautasDe(ctx);
    if (pts.length) partes.push(`E há ${plural(pts.length, 'pauta sugerida', 'pautas sugeridas')}, a primeira: ${pts[0].titulo}.`);
    return { texto: partes.join(' '), acoes: [abrir({ vista: 'calendario' }, '📢 Abrir o calendário')] };
  }

  // Fase 2: o que estão falando da Prefeitura nas contas dela (menções) e o que pede resposta. A Maia não responde:
  // aponta e sugere; quem responde clica "Responder" na tela.
  function mencoes(ctx, soResponder) {
    const agora = GC.agora ? GC.agora() : Date.now();
    const todas = GC.mencoesComunicacao({ agora, posts: GC.comunicacao.lista(), respostas: GC.comunicacao.respostas() });
    const p = GC.placarMencoes(todas, agora);
    const pedem = todas.filter((m) => m.t >= agora - 7 * DIA && m.pedeResposta && !m.resposta);
    if (soResponder) {
      if (!pedem.length) return { texto: 'Nenhum comentário pede resposta agora.', acoes: [abrir({ vista: 'mencoes' }, '📢 Abrir as menções')] };
      const neg = pedem.filter((m) => m.sentimento === 'negativo');
      return {
        texto: `${plural(pedem.length, 'comentário pede', 'comentários pedem')} resposta nos últimos 7 dias${neg.length ? `, ${neg.length} ${neg.length === 1 ? 'negativo' : 'negativos'}` : ''}. Os mais recentes: ${nomes(pedem.slice(0, 3).map((m) => `${m.autor} sobre ${m.temaNome.toLowerCase()}`))}. Eu sugiro o texto de cada resposta com a situação do bairro; a resposta só sai quando alguém clica Responder.`,
        acoes: [abrir({ vista: 'mencoes' }, '📢 Responder nas menções')],
      };
    }
    const dif = p.negativasPct - p.negativasAntesPct;
    return {
      texto: `Nos últimos 7 dias foram ${plural(p.semana, 'menção', 'menções')} à Prefeitura nas redes (${p.antes} na semana anterior). ${p.negativasPct}% negativas, ${dif === 0 ? 'igual à semana anterior' : `${Math.abs(dif)} pontos ${dif > 0 ? 'a mais' : 'a menos'} que na semana anterior`}. ${p.temasSobem.length ? `Os temas que sobem: ${nomes(p.temasSobem.slice(0, 3).map((x) => `${x.nome.toLowerCase()} (${x.antes} para ${x.n})`))}.` : 'Nenhum tema subiu.'} ${p.pedemResposta ? `${plural(p.pedemResposta, 'menção pede', 'menções pedem')} resposta.` : ''}`.trim(),
      grafico: { tipo: 'barra', titulo: 'Menções em 7 dias por sentimento', unidade: 'menções', rotulos: ['Positivas', 'Neutras', 'Negativas'], series: [{ nome: 'Menções', valores: [p.porSentimento.positivo, p.porSentimento.neutro, p.porSentimento.negativo] }] },
      acoes: [abrir({ vista: 'mencoes' }, '📢 Abrir as menções')],
    };
  }

  GC.temasIA.push({
    ordem: 197,
    id: 'comunicacao',
    chaves: [{ termo: 'publicac', peso: 3 }, { termo: 'escreva a publicac', peso: 3 }, { termo: 'nas redes', peso: 2 }, { termo: 'redes sociais', peso: 3 }, { termo: 'rede social', peso: 3 }, { termo: 'instagram', peso: 3 },
      { termo: 'comunicacao', peso: 2 }, { termo: 'post ', peso: 2 }, { termo: 'pautas', peso: 2 }, { termo: 'esperando aprovacao', peso: 2 }, { termo: 'publicar', peso: 2 },
      { termo: 'mencoes', peso: 3 }, { termo: 'falando da prefeitura', peso: 3 }, { termo: 'comentarios', peso: 2 }],
    nome: 'Comunicação',
    assunto: 'das publicações nas redes da Prefeitura',
    exemplo: 'Quais pautas você sugere para publicar nas redes?',
    // A entrega citada (bairro, nome) já recorta a pauta; "nesta semana" já sai separado (agendadas em 7 dias).
    entendeBairro: true,
    periodos: ['semana'],
    disponivel: () => !!(GC.comunicacao && GC.pautasComunicacao),
    responder(ctx, pergunta) {
      const q = normalizar(pergunta || '');
      if (/comentarios? para responder|pedem resposta|responder (os|as) (comentarios|mencoes)/.test(q)) return mencoes(ctx, true);
      if (/mencoes|mencao|falando da prefeitura|falam da prefeitura|comentarios/.test(q)) return mencoes(ctx, false);
      if (/aprova|revis/.test(q)) return aprovacao(ctx);
      if (/escrev|redija|faca a publicac|crie a publicac|monte a publicac/.test(q)) return escrever(ctx, q);
      if (/semana|agend|calendar|vamos publicar/.test(q)) return semana(ctx);
      return pautas(ctx);
    },
    origem: { areas: ['infraestrutura', 'saude', 'educacao', 'mobilidade', 'defesa_civil', 'limpeza', 'seguranca'], fontes: ['comunicacao.publicacoes', 'gabinete.entregas', 'planejamento.sazonal', 'indicadores.pulsos'], consulta: 'SELECT titulo, estado, redes, agendado_para, publicado_em FROM comunicacao.publicacoes ORDER BY coalesce(agendado_para, publicado_em)' },
    base: { periodo: 'publicações e pautas de agora', registros: () => (GC.comunicacao ? GC.comunicacao.lista().length : 0) },
    selo: 'analise',
  });
})(window.GC = window.GC || {});
