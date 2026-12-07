(function (GC) {
  // Comunicação: o que a Maia faz (roteirizado, sem texto livre). Só lógica, sem DOM.
  // - GC.pautasComunicacao: o que vale virar publicação agora, a partir dos dados do painel (entregas, temporadas,
  //   avisos à população, indicador que melhorou). Lê as mesmas fontes das telas de origem.
  // - GC.textosPost / GC.legendaPost: o texto-mãe e a versão de cada rede, preenchidos com os campos da pauta.
  // - GC.conferirPost: a conferência da comunicação pública (bloqueios e avisos). É apoio, não parecer jurídico.
  // - GC.resultadoPost: alcance e interações simulados, estáveis (mesma entrada, mesmo número).
  // Spec: docs/specs/2026-11-18-vila-dourada-comunicacao-design.md.
  const DIA = 86400000;
  const HORA = 3600000;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const isoDe = (ms) => new Date(ms - 3 * HORA).toISOString().slice(0, 10); // dia em Brasília
  const agoraPadrao = () => (GC.agora ? GC.agora() : Date.now());
  const nomeBairro = (id) => (id ? ((GC.data.bairros || []).find((b) => b.id === id) || { nome: '' }).nome : '');
  const nomeArea = (id) => ((GC.data.areas || []).find((a) => a.id === id) || { nome: '' }).nome;
  const diaMes = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const cidadeNome = () => (GC.cidade ? GC.cidade.nome : 'Vila Dourada');
  // O telefone da Prefeitura (Personalização → Portal do Cidadão); no painel não há GC.telefonePrefeitura.
  const telefone = () => {
    try {
      if (GC.telefonePrefeitura) return GC.telefonePrefeitura();
      return (GC.atendimentoPortal && GC.atendimentoPortal().telefone) || '156';
    } catch (e) { return '156'; }
  };
  GC.telefoneComunicacao = telefone;
  const link = () => (GC.linkPortalComunicacao ? GC.linkPortalComunicacao() : 'https://prefeitura.demo');
  const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  GC.TIPOS_PAUTA = {
    crise: { nome: 'Crise', icone: 'urgent' },
    aviso: { nome: 'Aviso à população', icone: 'speakerphone' },
    entrega: { nome: 'Entrega', icone: 'package' },
    temporada: { nome: 'Temporada', icone: 'calendar-month' },
    resolvido: { nome: 'Resolvido', icone: 'circle-check' },
    indicador: { nome: 'Indicador', icone: 'trending-up' },
    sugestao: { nome: 'Sugestão da pasta', icone: 'bulb' },
    avulsa: { nome: 'Avulsa', icone: 'pencil' },
  };
  const ORDEM_PAUTA = ['crise', 'aviso', 'entrega', 'sugestao', 'temporada', 'resolvido', 'indicador'];

  // Números que a pauta "traz": os dígitos dos campos. A Maia só escreve número que está aqui.
  const numerosDe = (campos) => [...new Set((JSON.stringify(campos || {}).match(/\d+/g) || []))];

  // ---- pautas ----
  // opcoes: { agora, areas (null = cidade), posts (as publicações, para não repetir), dispensadas: [chave], store, limite,
  //   gabinetes (lista dos ativos: pauta de crise), pedidos (registro GC.pedidos: pauta "resolvido"),
  //   sugestoes (as pautas sugeridas pelas secretarias, do registro) }
  GC.chavePauta = (p) => `${p.tipo}:${p.id || ''}`;
  GC.pautasComunicacao = function ({ agora = agoraPadrao(), areas = null, posts = null, dispensadas = [], store = GC.storeAtual, limite = 5, gabinetes = null, pedidos = GC.pedidos || null, sugestoes = [] } = {}) {
    const hoje = GC.relogio.hoje;
    const lista = [];
    // Crise: gabinete ativo com comunicado que não foi para as redes (o que vai pelo canal "redes" já vira publicação).
    (gabinetes || []).filter((g) => !g.encerradoEm && (g.comunicados || []).length && !(g.comunicados || []).some((c) => (c.canais || []).includes('redes'))).forEach((g) => {
      const c = g.comunicados[g.comunicados.length - 1];
      lista.push({
        tipo: 'crise', id: g.id, nome: g.titulo, area: (g.areas || [])[0] || null, bairroId: g.bairroId || null,
        titulo: `Crise: ${g.titulo}`, motivo: 'A sala publicou comunicado, mas não nas redes.',
        campos: { titulo: g.titulo, texto: c.texto, sms: c.textoSms || '' }, card: null,
      });
    });
    // Aviso publicado pelo prefeito no portal, ainda sem publicação nas redes.
    const avisos = GC.acoesPrefeito && GC.acoesPrefeito.avisosPublicos ? GC.acoesPrefeito.avisosPublicos() : [];
    avisos.slice(0, 2).forEach((a) => lista.push({
      tipo: 'aviso', id: a.id, nome: a.titulo, area: null, bairroId: a.bairroId || null,
      titulo: `Levar às redes: ${a.titulo}`, motivo: 'Aviso publicado no Portal do Cidadão, ainda fora das redes.',
      campos: { titulo: a.titulo, texto: a.texto, bairro: nomeBairro(a.bairroId) }, card: null,
    }));
    // Entregas: inauguração marcada ou data confirmada de 0 a 14 dias; e a entregue nos últimos 15 dias (com card).
    // Em risco e parada nunca: é projeção interna.
    if (GC.entregas) {
      GC.entregas.lista().forEach((e) => {
        const reg = e.registro || {};
        const futura = e.situacao === 'no_prazo' && e.diasParaEntrega >= 0 && e.diasParaEntrega <= 14 && (reg.confirmada || reg.inauguracao);
        const recente = e.situacao === 'entregue' && e.conquista && e.diasParaEntrega <= 0 && e.diasParaEntrega >= -15;
        if (!futura && !recente) return;
        const inaug = reg.inauguracao;
        const quandoTxt = inaug ? `${diaMes(inaug.dia)}, às ${inaug.hora}` : diaMes(e.dataAtual);
        lista.push({
          tipo: 'entrega', id: e.id, nome: e.titulo, area: e.area, bairroId: e.bairroId,
          titulo: futura ? (inaug ? `Inauguração: ${e.titulo} em ${e.diasParaEntrega} ${e.diasParaEntrega === 1 ? 'dia' : 'dias'}` : `${e.titulo} em ${e.diasParaEntrega} ${e.diasParaEntrega === 1 ? 'dia' : 'dias'}`) : e.titulo,
          motivo: futura ? (inaug ? `Inauguração marcada para ${quandoTxt}.` : `Data confirmada pela secretaria: ${diaMes(e.dataAtual)}.`) : `Entregue em ${diaMes(e.dataAtual)} e ainda sem publicação.`,
          futura: !!futura,
          campos: { titulo: e.titulo, descricao: e.descricao || '', bairro: nomeBairro(e.bairroId), data: diaMes(e.dataAtual), local: inaug ? inaug.local : '', hora: inaug ? inaug.hora : '', secretaria: nomeArea(e.area) },
          card: { modelo: 'entrega', alvo: e.id },
          peso: futura ? e.diasParaEntrega : 20 - e.diasParaEntrega,
        });
      });
    }
    // Temporada que começa em até 30 dias (uma vez por temporada).
    if (GC.sazonal) {
      const [ano, mes] = [+hoje.slice(0, 4), +hoje.slice(5, 7) - 1];
      GC.sazonal.temporadas().forEach((t) => {
        if (t.situacao === 'pico' || t.situacao === 'temporada') return;
        const inicioAno = t.inicio >= mes ? ano : ano + 1;
        const inicioIso = `${inicioAno}-${String(t.inicio + 1).padStart(2, '0')}-01`;
        const dias = Math.round((utc(inicioIso) - utc(hoje)) / DIA);
        if (dias < 1 || dias > 30) return;
        const dica = t.cidadao ? t.cidadao.replace('{tel}', telefone()) : '';
        lista.push({
          tipo: 'temporada', id: t.id, nome: t.nome, area: t.area, bairroId: null,
          titulo: `${t.nome} começa em ${dias} dias`, motivo: `Começa em ${GC.sazonal.NOMES_MES[t.inicio]}: ${t.porque}.`,
          campos: { nome: t.nome, mes: GC.sazonal.NOMES_MES[t.inicio], dica, porque: t.porque },
          // O card de aviso é o de risco de chuva: só serve à temporada das chuvas.
          card: t.camada === 'risco' && GC.risco ? { modelo: 'aviso', alvo: '' } : null,
          peso: dias,
        });
      });
    }
    // Resolvido: ponto do Pedido do cidadão (o registro GC.pedidos, nunca a store do portal) resolvido há até 3 dias,
    // com 3 relatos ou mais. Sem foto de morador e sem protocolo: só o tipo, o bairro e quantos pediram.
    if (pedidos && pedidos.pontos) {
      pedidos.pontos().filter((p) => p.situacao === 'resolvido' && !p.juntadoA && (p.relatos || 0) >= 3 && (p.situacaoEm || 0) >= agora - 3 * DIA).forEach((p) => {
        const tp = GC.tipoPedido ? GC.tipoPedido(p.tipo) : null;
        const tipoNome = tp ? tp.nome : 'Pedido';
        lista.push({
          tipo: 'resolvido', id: p.id, nome: `${tipoNome} no ${nomeBairro(p.bairroId)}`, area: p.area || null, bairroId: p.bairroId || null,
          titulo: `${tipoNome} no ${nomeBairro(p.bairroId)} resolvido, ${p.relatos} relatos`, motivo: 'Pedido do cidadão resolvido nos últimos 3 dias.',
          campos: { tipo: tipoNome, bairro: nomeBairro(p.bairroId), relatos: p.relatos, secretaria: nomeArea(p.area) }, card: null,
        });
      });
    }
    // Sugestão de pauta da secretaria (comunicacao.sugerir), ainda sem publicação.
    (sugestoes || []).filter((s) => !s.usadaEm && !s.dispensadaEm).forEach((s) => lista.push({
      tipo: 'sugestao', id: s.id, nome: s.titulo, area: s.area, bairroId: null,
      titulo: s.titulo, motivo: `Sugerida pela ${nomeArea(s.area)}${s.porNome ? ` (${s.porNome})` : ''}.`,
      campos: { titulo: s.titulo, texto: s.texto, secretaria: nomeArea(s.area) }, card: null,
    }));
    // Indicador: o que mais melhorou na semana (o mesmo pulso do cabeçalho e do card).
    const pulsos = store && store.pulsos ? store.pulsos().filter((p) => p.positivo) : [];
    const melhor = pulsos.find((p) => !areas || areas.includes(p.area));
    if (melhor) {
      lista.push({
        tipo: 'indicador', id: melhor.area, nome: melhor.rotulo, area: melhor.area, bairroId: null,
        titulo: `${melhor.rotulo}: melhorou ${String(melhor.variacao).replace(/^[+-]/, '')}`, motivo: 'O número que mais melhorou nesta semana.',
        campos: { rotulo: melhor.rotulo, nivel: melhor.nivel, variacao: String(melhor.variacao).replace(/^[+-]/, ''), periodo: melhor.periodo, secretaria: nomeArea(melhor.area) },
        card: { modelo: 'numero', alvo: melhor.area },
      });
    }
    const usadas = new Set((posts || []).filter((p) => p.estado !== 'cancelado' && p.pauta && p.pauta.tipo !== 'avulsa').map((p) => GC.chavePauta(p.pauta)));
    const fora = new Set(dispensadas || []);
    return lista
      .filter((p) => (!areas || !p.area || areas.includes(p.area)) && (!areas || p.area))
      .filter((p) => !usadas.has(GC.chavePauta(p)) && !fora.has(GC.chavePauta(p)))
      .map((p) => Object.assign(p, { numeros: numerosDe(p.campos) }))
      .sort((a, b) => ORDEM_PAUTA.indexOf(a.tipo) - ORDEM_PAUTA.indexOf(b.tipo) || (a.peso || 0) - (b.peso || 0))
      .slice(0, limite);
  };

  // A pauta pela chave da rota ("entrega:cq-01"), mesmo a dispensada ou já usada.
  GC.pautaPorChave = function (chave, opcoes = {}) {
    if (!chave) return null;
    return GC.pautasComunicacao(Object.assign({}, opcoes, { posts: [], dispensadas: [], limite: 99 })).find((p) => GC.chavePauta(p) === chave) || null;
  };

  // ---- textos ----
  const hashtagCidade = () => `#${cidadeNome().replace(/\s+/g, '')}`;
  const HASHTAG_TIPO = { entrega: '#Entregas', temporada: '#FiqueAtento', aviso: '#Aviso', indicador: '#Resultados', resolvido: '#Resolvido', crise: '#Aviso' };
  // Tira do fim os sinais dados (sem regex: o "[.!]+$" retrocede em texto longo).
  const semFinal = (t, sinais) => { const s = String(t); let i = s.length; while (i > 0 && sinais.includes(s[i - 1])) i--; return s.slice(0, i); };
  const semPontoFinal = (t) => semFinal(String(t || '').trim(), '.!');
  // "texto ." vira "texto" (o ponto solto depois de espaço).
  const semPontoSolto = (s) => { if (!s.endsWith('.')) return s; const antes = s.slice(0, -1); const limpo = antes.trimEnd(); return limpo.length < antes.length ? limpo : s; };

  // { gancho, corpo: [frases], servico, curta } por tipo de pauta, só com os campos.
  function partes(p) {
    const c = p.campos || {};
    const tel = telefone();
    if (p.tipo === 'entrega') {
      const onde = c.bairro ? `, no bairro ${c.bairro}` : '';
      if (p.futura) {
        const quando = c.hora ? `no dia ${c.data}, às ${c.hora}` : `a partir de ${c.data}`;
        return {
          gancho: `Vem aí${onde}: ${c.titulo}.`,
          corpo: [c.descricao, c.local ? `A inauguração é ${quando}, em ${c.local}.` : `Começa ${quando}.`].filter(Boolean),
          servico: `Dúvidas: ligue ${tel}.`,
          curta: `Vem aí: ${c.titulo}${onde}, ${quando}.`,
        };
      }
      return {
        gancho: `Pronto: ${c.titulo}${onde}.`,
        corpo: [c.descricao, `Entregue em ${c.data}.`].filter(Boolean),
        servico: `Endereço, horário e serviços: ${tel}.`,
        curta: semPontoSolto(`Pronto: ${c.titulo}${onde}. ${semPontoFinal(c.descricao)}.`),
      };
    }
    if (p.tipo === 'temporada') {
      return {
        gancho: `${c.nome}: começa em ${c.mes}.`,
        corpo: [`É a época de ${c.porque}.`, c.dica].filter(Boolean),
        servico: `Dúvidas: ligue ${tel}.`,
        curta: `${c.nome} começa em ${c.mes}. ${c.dica ? c.dica.split('. ')[0].replace(/\.$/, '') + '.' : ''}`.trim(),
      };
    }
    if (p.tipo === 'aviso') {
      return {
        gancho: `${c.titulo}.`,
        corpo: [c.texto].filter(Boolean),
        servico: `Dúvidas: ligue ${tel}.`,
        curta: `${c.titulo}.`,
      };
    }
    if (p.tipo === 'crise') {
      return { gancho: `${semPontoFinal(c.titulo)}.`, corpo: [c.texto].filter(Boolean), servico: 'Em perigo, ligue 199 (Defesa Civil) ou 193 (Bombeiros).', curta: c.sms || `${semPontoFinal(c.titulo)}.` };
    }
    if (p.tipo === 'resolvido') {
      return {
        gancho: `Resolvido: ${c.tipo.toLowerCase()} no ${c.bairro}.`,
        corpo: [`${c.relatos} moradores avisaram pelo portal e a ${c.secretaria} resolveu.`, 'Viu um problema na rua? Peça pelo portal, com foto e localização.'],
        servico: `Dúvidas: ligue ${tel}.`,
        curta: `Resolvido: ${c.tipo.toLowerCase()} no ${c.bairro}, depois de ${c.relatos} pedidos pelo portal.`,
      };
    }
    if (p.tipo === 'sugestao') {
      return { gancho: `${semPontoFinal(c.titulo)}.`, corpo: [c.texto].filter(Boolean), servico: `Dúvidas: ligue ${tel}.`, curta: `${semPontoFinal(c.titulo)}.` };
    }
    if (p.tipo === 'indicador') {
      return {
        gancho: `${c.rotulo}: ${c.nivel}.`,
        corpo: [`O número melhorou ${c.variacao} ${c.periodo}, segundo a ${c.secretaria}.`],
        servico: 'Os números da Prefeitura ficam no portal.',
        curta: `${c.rotulo}: ${c.nivel}, melhora de ${c.variacao} ${c.periodo}.`,
      };
    }
    return { gancho: p.nome || 'Recado da Prefeitura.', corpo: [], servico: `Dúvidas: ligue ${tel}.`, curta: p.nome || 'Recado da Prefeitura.' };
  }

  // Texto de uma rede. rede: null = texto-mãe (o do Facebook).
  GC.legendaPost = function (pauta, { rede = null } = {}) {
    const x = partes(pauta);
    const url = link();
    if (rede === 'instagram') {
      const tags = [hashtagCidade(), HASHTAG_TIPO[pauta.tipo]].filter(Boolean).slice(0, 3).join(' ');
      return [x.gancho, ...x.corpo.slice(0, 2), `Saiba mais no portal da Prefeitura.\n\n${tags}`].join('\n\n');
    }
    if (rede === 'x') {
      let t = `${x.curta} ${url}`;
      if (GC.tamanhoNaRede(t, 'x') > 280) t = `${x.gancho} ${url}`;
      return t;
    }
    if (rede === 'whatsapp') return [x.gancho, x.corpo[0], `Saiba mais: ${url}`].filter(Boolean).join('\n');
    return [x.gancho, ...x.corpo, `${x.servico} Mais em ${url}.`].join(' ');
  };

  // O texto-mãe e as versões que fogem dele (Instagram, X, WhatsApp; o Facebook é o texto-mãe).
  GC.textosPost = function (pauta) {
    return {
      texto: GC.legendaPost(pauta),
      porRede: { instagram: GC.legendaPost(pauta, { rede: 'instagram' }), x: GC.legendaPost(pauta, { rede: 'x' }), whatsapp: GC.legendaPost(pauta, { rede: 'whatsapp' }) },
    };
  };

  // Tamanho como a rede conta: no X, todo link vale 23.
  GC.tamanhoNaRede = (texto, rede) => {
    const t = String(texto || '');
    if (rede !== 'x') return t.length;
    return t.replace(/https?:\/\/\S+/g, 'x'.repeat(GC.LINK_NO_X || 23)).length;
  };
  // O texto que sai numa rede: a versão própria ou o texto-mãe.
  GC.textoNaRede = (post, rede) => ((post.porRede && post.porRede[rede]) || post.texto || '');

  // Texto alternativo do card a partir dos campos que o card mostra.
  GC.altDoCard = function (g) {
    if (!g || !g.campos) return '';
    const c = g.campos;
    if (g.modelo === 'entrega') return `Card ${c.selo === 'VEM AÍ' ? '"Vem aí"' : '"Entregue"'}: ${c.titulo}. ${c.bairro}, ${c.data}.`;
    if (g.modelo === 'aviso') return `Card de aviso: ${c.titulo}, ${c.local}, ${c.quando}. ${c.orientacao}`;
    if (g.modelo === 'numero') return `Card com número em destaque: ${c.chamada}, ${c.numero}, ${c.variacao}.`;
    if (g.modelo === 'evolucao') return `Card com a evolução em 6 meses: ${c.titulo}.`;
    if (g.modelo === 'livre') return `${[c.selo, c.titulo, c.chamada].filter(Boolean).map((x) => semFinal(String(x).trim(), '.!?;:')).join('. ')}.`;
    return '';
  };

  // ---- conferência ----
  GC.periodoEleitoral = (config) => (config && config.periodoEleitoral) || GC.PERIODO_ELEITORAL_PADRAO;
  GC.noPeriodoEleitoral = (iso, config) => { const p = GC.periodoEleitoral(config); return !!p && iso >= p.de && iso <= p.ate; };

  // Autoridades: a prefeita, o chefe de gabinete e os secretários (pelos usuários do gabinete e das pastas).
  function autoridades() {
    const us = (GC.data.usuarios || []).filter((u) => (u.perfil === 'prefeito' && !u.papel) || (u.perfil === 'setor' && u.nivel !== 'unidade'));
    return us.flatMap((u) => { const p = u.nome.split(/\s+/); return [u.nome, p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : null]; }).filter(Boolean);
  }
  const CARGO = '(?:prefeit[oa]|vice-prefeit[oa]|secret[aá]ri[oa]|chefe de gabinete)';
  const VERBO = '(?:entregou|entregaram|inaugurou|conquistou|garantiu|trouxe|realizou|construiu|investiu|cumpriu|fez|promete|prometeu|presenteia|presenteou)';
  const ESC = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const trechoDe = (texto, m) => (m ? texto.slice(Math.max(0, m.index - 10), m.index + m[0].length + 10).trim() : '');

  // opcoes: { agora, config (registro: periodoEleitoral, emojiWhatsapp), slogan }.
  // Devolve [{ id, nivel: 'bloqueio' | 'aviso', texto, trecho?, rede? }].
  GC.conferirPost = function (post, { agora = agoraPadrao(), config = null, slogan } = {}) {
    const out = [];
    const add = (id, nivel, texto, extra = {}) => { if (!out.some((x) => x.id === id && x.rede === extra.rede)) out.push(Object.assign({ id, nivel, texto }, extra)); };
    const redes = post.redes || [];
    const textos = [post.texto || '', ...redes.map((r) => GC.textoNaRede(post, r))];
    const tudo = textos.join('\n');
    const pauta = post.pauta || { tipo: 'avulsa' };

    // Impessoalidade (Constituição, art. 37, § 1º).
    const nomes = autoridades().map(ESC).join('|');
    const reAutor = new RegExp(`(?:${CARGO}${nomes ? `|${nomes}` : ''})[^.!?\\n]{0,40}?\\b${VERBO}\\b`, 'i');
    const reGracas = new RegExp(`gra[cç]as (?:a|ao|à|aos|às) (?:${CARGO}|nossa gest|gest[aã]o${nomes ? `|${nomes}` : ''})`, 'i');
    const reGestao = { exec: (t) => /\bnossa gest[aã]o\b/i.exec(t) || /\bgest[aã]o (?:d[oa] )?[A-ZÁÉÍÓÚ][a-zà-ú]+/.exec(t) };
    const m = reGracas.exec(tudo) || reAutor.exec(tudo) || reGestao.exec(tudo);
    if (m) add('promocao_pessoal', 'bloqueio', 'Promoção pessoal: a publicação liga o feito a uma autoridade ou à gestão. A publicidade da Prefeitura é impessoal (Constituição, art. 37, § 1º).', { trecho: trechoDe(tudo, m) });

    // Slogan da gestão (Personalização).
    const sl = slogan !== undefined ? slogan : sloganDaCidade();
    if (sl && normal(tudo).includes(normal(sl).split('·').pop().trim())) add('slogan', 'aviso', 'O texto usa o slogan da gestão. Publicidade institucional não deve carregar marca de governo.', { trecho: sl });

    // Período eleitoral (Lei 9.504/1997, art. 73).
    const dia = isoDe(post.agendadoPara || agora);
    if (GC.noPeriodoEleitoral(dia, config)) {
      const p = GC.periodoEleitoral(config);
      if (pauta.tipo === 'crise') { /* crise passa: é utilidade pública por definição */ } else if (post.utilidadePublica && String(post.utilidadePublica).trim()) {
        add('utilidade_publica', 'aviso', `Publicação em período eleitoral (${diaMes(p.de)} a ${diaMes(p.ate)}) marcada como utilidade pública: "${String(post.utilidadePublica).trim()}".`);
      } else add('periodo_eleitoral', 'bloqueio', `A data cai no período eleitoral (${diaMes(p.de)} a ${diaMes(p.ate)}). Só sai publicidade de utilidade pública, com justificativa (Lei 9.504/1997, art. 73).`);
      if (pauta.tipo === 'entrega') add('inauguracao_eleitoral', 'aviso', 'Inauguração ou entrega divulgada em período eleitoral: confira com a assessoria jurídica.');
    }

    // Dado pessoal.
    const tel = normal(telefone()).replace(/\D/g, '');
    const cpf = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.exec(tudo);
    const fones = [...tudo.matchAll(/(?:\(?\d{2}\)?\s?)?9?\d{4}[-\s]?\d{4}\b/g)].filter((x) => x[0].replace(/\D/g, '') !== tel && !cpfTem(x[0], cpf));
    const placa = /\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/.exec(tudo);
    const casa = /\b(?:rua|avenida|av\.|travessa|alameda|estrada)\s[^,.\n]{2,40},?\s*(?:n[º°o]?\.?\s*)?\d{1,5}\b/i.exec(tudo);
    const pessoa = /\b(?:morador(?:a)?|dona|sr\.|sra\.)\s[A-ZÁÉÍÓÚ][a-zà-ú]+(?:\s[A-ZÁÉÍÓÚ][a-zà-ú]+)?/.exec(tudo);
    const dado = cpf || fones[0] || placa || casa || pessoa;
    if (dado) add('dado_pessoal', 'bloqueio', 'Dado pessoal no texto (nome de morador, CPF, telefone que não é da Prefeitura, placa ou número de casa).', { trecho: dado[0] });

    // Número sem fonte: dígitos que não estão nos campos da pauta (nem o telefone e o link da Prefeitura).
    if (pauta.numeros) {
      const permitidos = new Set([...pauta.numeros, ...(normal(telefone()).match(/\d+/g) || []), '199', '193', '190', '192']);
      const semLink = tudo.replace(/https?:\/\/\S+/g, ' ');
      const soltos = [...new Set(semLink.match(/\d+/g) || [])].filter((n) => !permitidos.has(n));
      if (soltos.length) add('numero_sem_fonte', 'aviso', `Número que não veio da pauta: ${soltos.slice(0, 4).join(', ')}. Confira a fonte antes de publicar.`, { trecho: soltos.join(', ') });
    }

    // Data prometida de entrega que não está garantida.
    if (pauta.tipo === 'entrega' && GC.entregas) {
      const e = GC.entregas.lista().find((x) => x.id === pauta.id);
      if (e && (e.situacao === 'em_risco' || e.situacao === 'parada' || (e.situacao === 'atrasada' && !e.remarcada))) {
        add('data_em_risco', 'bloqueio', `A entrega "${e.titulo}" está ${e.situacao === 'parada' ? 'parada' : e.situacao === 'atrasada' ? 'atrasada, sem data nova' : 'com o ritmo abaixo do esperado'}: não prometa data.`);
      }
    }

    // A entrega da pauta foi remarcada depois de escrito o texto (o registro marca post.dataMudou): editar resolve.
    if (post.dataMudou) add('data_mudou', 'bloqueio', `A data da entrega mudou (${String(post.dataMudou.de || '').split('-').reverse().slice(0, 2).join('/')} → ${String(post.dataMudou.para || '').split('-').reverse().slice(0, 2).join('/')}). Atualize o texto antes de aprovar.`);

    // Por rede: tamanho e imagem.
    redes.forEach((r) => {
      const rd = GC.redeComunicacao(r);
      if (!rd) return;
      const n = GC.tamanhoNaRede(GC.textoNaRede(post, r), r);
      if (n > rd.limite) add('tamanho', 'bloqueio', `${rd.nome}: ${n} caracteres, o limite é ${rd.limite.toLocaleString('pt-BR')}.`, { rede: r });
      if (rd.imagem === 'obrigatoria' && !post.card) add('sem_imagem', 'bloqueio', `${rd.nome} pede imagem: escolha um card.`, { rede: r });
      const tags = (GC.textoNaRede(post, r).match(/#[\p{L}\d_]+/gu) || []).length;
      if (tags > rd.hashtags) add('hashtags', 'aviso', `${rd.nome}: ${tags} hashtags, o máximo é ${rd.hashtags}.`, { rede: r });
    });
    if (!redes.length) add('sem_rede', 'bloqueio', 'Escolha pelo menos uma rede.');
    if (!String(post.texto || '').trim()) add('sem_texto', 'bloqueio', 'Escreva o texto da publicação.');
    if (post.card && !String(post.card.alt || '').trim()) add('sem_alt', 'aviso', 'O card está sem texto alternativo (quem usa leitor de tela não vê a imagem).');

    // Tom: exclamação em aviso de risco, caixa alta para ênfase, emoji fora do WhatsApp.
    const risco = ['aviso', 'temporada', 'crise'].includes(pauta.tipo);
    const fora = [post.texto || '', ...redes.filter((r) => r !== 'whatsapp').map((r) => GC.textoNaRede(post, r))].join('\n');
    const noZap = redes.includes('whatsapp') ? GC.textoNaRede(post, 'whatsapp') : '';
    const emoji = /\p{Extended_Pictographic}/u;
    const gritos = (tudo.replace(/#\S+/g, '').match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{5,}\b/g) || []);
    const problemas = [];
    if (risco && /!/.test(tudo)) problemas.push('exclamação em aviso de risco');
    if (gritos.length) problemas.push(`caixa alta para ênfase (${gritos[0]})`);
    if (emoji.test(fora) || (emoji.test(noZap) && !(config && config.emojiWhatsapp))) problemas.push('emoji fora do que o tom de voz libera');
    if (problemas.length) add('tom', 'aviso', `Tom: ${problemas.join('; ')}.`);
    return out;
  };
  function cpfTem(fone, cpf) { return !!cpf && cpf[0].includes(fone.trim()); }
  function sloganDaCidade() {
    try {
      if (GC.personalizacao && GC.personalizacao.config) {
        const r = GC.personalizacao.config().resolver(null);
        if (r && r.marca) return r.marca.slogan || '';
      }
    } catch (e) { /* sem personalização */ }
    const ex = GC.PERSONALIZACAO_EXEMPLO && GC.cidade && GC.PERSONALIZACAO_EXEMPLO[GC.cidade.id];
    return (ex && ex.prefeitura && ex.prefeitura.marca && ex.prefeitura.marca.slogan) || '';
  }
  GC.sloganDaCidade = sloganDaCidade;
  // Bloqueios e avisos ainda sem ciência.
  GC.pendenciasPost = function (post, conf) {
    const cientes = new Set((post.cientes || []).map((c) => c.checagem));
    return { bloqueios: conf.filter((c) => c.nivel === 'bloqueio'), avisos: conf.filter((c) => c.nivel === 'aviso' && !cientes.has(c.id)) };
  };

  // ---- resultado simulado ----
  const TAXA = { instagram: 0.35, facebook: 0.18, x: 0.12, whatsapp: 0.6 };
  const PESO = { crise: 2.0, entrega: 1.4, temporada: 1.1, resolvido: 1.2, indicador: 0.8, aviso: 1.3, avulsa: 1.0 };
  // [curtidas (ou reações), comentários, compartilhamentos (ou encaminhamentos)] por alcance.
  const INTERACOES = { instagram: [0.06, 0.004, 0.008], facebook: [0.03, 0.005, 0.01], x: [0.02, 0.002, 0.005], whatsapp: [0.04, 0, 0.015] };
  const hash = (s) => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 2147483647; return h; };
  // Entre 0,8 e 1,2, sempre o mesmo para o mesmo id e rede.
  const ruido = (id, rede) => 0.8 + (hash(`${id}|${rede}`) % 401) / 1000;

  // Faixas do dia (hora de Brasília) e quanto cada rede rende nelas (fase 3, "melhor horário"). Simulado e fixo.
  GC.FAIXAS_HORARIO = [
    { id: 'madrugada', rotulo: '0h às 6h', de: 0, ate: 6 }, { id: 'manha', rotulo: '7h às 9h', de: 7, ate: 9 },
    { id: 'meio_manha', rotulo: '10h às 11h', de: 10, ate: 11 }, { id: 'almoco', rotulo: '12h às 13h', de: 12, ate: 13 },
    { id: 'tarde', rotulo: '14h às 17h', de: 14, ate: 17 }, { id: 'noite', rotulo: '18h às 21h', de: 18, ate: 21 }, { id: 'tarde_noite', rotulo: '22h às 23h', de: 22, ate: 23 },
  ];
  const RENDE = {
    instagram: { madrugada: 0.5, manha: 0.95, meio_manha: 0.9, almoco: 1.1, tarde: 0.9, noite: 1.3, tarde_noite: 0.9 },
    facebook: { madrugada: 0.5, manha: 1.05, meio_manha: 1.0, almoco: 1.15, tarde: 0.95, noite: 1.2, tarde_noite: 0.8 },
    x: { madrugada: 0.5, manha: 1.2, meio_manha: 1.05, almoco: 1.15, tarde: 1.0, noite: 1.0, tarde_noite: 0.85 },
    whatsapp: { madrugada: 0.4, manha: 1.3, meio_manha: 1.0, almoco: 1.1, tarde: 0.9, noite: 1.0, tarde_noite: 0.6 },
  };
  const horaBr = (ms) => new Date(ms - 3 * HORA).getUTCHours();
  GC.faixaDoHorario = (ms) => { const h = horaBr(ms); return GC.FAIXAS_HORARIO.find((f) => h >= f.de && h <= f.ate); };
  GC.fatorHorario = (rede, ms) => ((RENDE[rede] || {})[GC.faixaDoHorario(ms).id] || 1);

  // Melhor horário por rede, pelo resultado simulado das publicadas (alcance em 48 h por seguidor, média por faixa).
  // Com menos de 3 publicadas na rede, vale o comportamento esperado da rede (base: 'esperado'), e a tela diz isso.
  GC.melhorHorario = function (posts = []) {
    return GC.REDES_COMUNICACAO.map((r) => {
      const conta = GC.contasComunicacao().find((c) => c.rede === r.id);
      const pubs = posts.filter((p) => p.publicadoEm && ['publicado', 'retirado'].includes(p.estado) && (p.redes || []).includes(r.id));
      const porFaixa = {};
      pubs.forEach((p) => {
        const f = GC.faixaDoHorario(p.publicadoEm).id;
        const x = Object.assign({}, p, { estado: 'publicado' });
        (porFaixa[f] = porFaixa[f] || []).push(GC.resultadoPost(x, r.id, p.publicadoEm + 48 * HORA).alcance / conta.seguidores);
      });
      const medias = Object.entries(porFaixa).map(([f, v]) => [f, v.reduce((a, b) => a + b, 0) / v.length]).sort((a, b) => b[1] - a[1]);
      const daRede = Object.entries(RENDE[r.id]).sort((a, b) => b[1] - a[1])[0][0];
      const base = pubs.length >= 3 && medias.length ? 'publicadas' : 'esperado';
      const faixa = GC.FAIXAS_HORARIO.find((f) => f.id === (base === 'publicadas' ? medias[0][0] : daRede));
      return { rede: r.id, nome: r.nome, faixa: faixa.id, rotulo: faixa.rotulo, base, publicadas: pubs.length };
    });
  };

  GC.resultadoPost = function (post, rede, agora = agoraPadrao()) {
    const zero = { alcance: 0, curtidas: 0, comentarios: 0, compartilhamentos: 0, interacoes: 0 };
    if (!post || !post.publicadoEm || !['publicado', 'retirado'].includes(post.estado) || !(post.redes || []).includes(rede)) return zero;
    const ate = post.estado === 'retirado' && post.retiradoEm ? Math.min(agora, post.retiradoEm) : agora;
    const h = Math.max(0, (ate - post.publicadoEm) / HORA);
    if (h <= 0) return zero;
    const conta = GC.contasComunicacao().find((c) => c.rede === rede);
    const tipo = (post.pauta && post.pauta.tipo) || 'avulsa';
    const alcance = Math.round(conta.seguidores * TAXA[rede] * (PESO[tipo] || 1) * ruido(post.id, rede) * GC.fatorHorario(rede, post.publicadoEm) * (1 - Math.exp(-h / 12)));
    const [c, m, s] = INTERACOES[rede];
    const r = { alcance, curtidas: Math.round(alcance * c), comentarios: Math.round(alcance * m), compartilhamentos: Math.round(alcance * s) };
    r.interacoes = r.curtidas + r.comentarios + r.compartilhamentos;
    return r;
  };
  GC.resultadoTotalPost = function (post, agora = agoraPadrao()) {
    return (post.redes || []).reduce((t, r) => { const x = GC.resultadoPost(post, r, agora); t.alcance += x.alcance; t.interacoes += x.interacoes; return t; }, { alcance: 0, interacoes: 0 });
  };

  // ---- menções (fase 2) ----
  // Sentimento pela regra (palavras), não por modelo: o mesmo número a cada abertura.
  GC.PALAVRAS_SENTIMENTO = {
    positivo: ['obrigad', 'parabens', 'otim', 'excelente', 'gostei', 'bem atendid', 'agilidade', 'rapid', 'melhorou', 'ficou bom', 'ficou otimo', 'pratico', 'funcionou', 'ajuda muito', 'que bom', 'atencios', 'seguro', 'pontual', 'util', 'limpa'],
    negativo: ['absurd', 'pessim', 'descaso', 'ninguem resolve', 'perigos', 'horrivel', 'demora', 'atrasad', 'nada', 'falta', 'lotado', 'sem avisar', 'quebrando', 'acumulad', 'esburacad', 'escur', 'inseguranca', 'caindo', 'estourou', 'cai ', 'cai de', 'lixao', 'sem luz', 'sem cobertura', 'apagado', 'nao passou', 'bloqueando', 'enchendo', 'faltou', 'longa', 'demais', 'nao resolveram', 'abre de novo'],
  };
  GC.SENTIMENTOS = { positivo: 'Positiva', neutro: 'Neutra', negativo: 'Negativa' };
  GC.sentimentoMencao = function (texto) {
    const t = normal(texto);
    const conta = (lista) => lista.filter((p) => t.includes(p)).length;
    const s = conta(GC.PALAVRAS_SENTIMENTO.positivo) - conta(GC.PALAVRAS_SENTIMENTO.negativo);
    return s > 0 ? 'positivo' : s < 0 ? 'negativo' : 'neutro';
  };

  // Comentários nas publicações publicadas (as iniciais e as da sessão): modelos por tipo de pauta, sorteio estável
  // pelo id. Chegam ao longo das primeiras horas depois de publicar.
  const COMENTARIOS = {
    entrega: [['Que notícia boa para o bairro, obrigado.', false], ['Qual o horário de funcionamento?', true], ['Demorou, mas ficou ótimo.', false]],
    temporada: [['Informação útil, obrigado pelo aviso.', false], ['Onde pego mais informações?', true], ['No meu bairro sempre alaga e ninguém resolve.', true]],
    aviso: [['Obrigado pelo aviso.', false], ['Vai durar até quando?', true]],
    crise: [['Obrigado pelo aviso, estamos atentos.', false], ['Minha rua está alagada, quem eu chamo?', true], ['Demora demais pra chegar ajuda.', true]],
    resolvido: [['Ficou ótimo, obrigado pela agilidade.', false], ['Agora falta a minha rua.', true]],
    indicador: [['Bom ver o número melhorando.', false], ['Esse número é de onde?', true]],
    sugestao: [['Boa iniciativa.', false], ['Como faço para participar?', true]],
    avulsa: [['Obrigado pela informação.', false], ['Tem telefone para dúvidas?', true]],
  };
  GC.comentariosDoPost = function (post, agora = agoraPadrao()) {
    if (!post || !post.publicadoEm || !['publicado', 'retirado'].includes(post.estado)) return [];
    const modelos = COMENTARIOS[(post.pauta && post.pauta.tipo) || 'avulsa'] || COMENTARIOS.avulsa;
    const n = 1 + (hash(post.id) % modelos.length);
    const bairros = (GC.data && GC.data.bairros) || [];
    const fim = post.estado === 'retirado' && post.retiradoEm ? post.retiradoEm : Infinity;
    return Array.from({ length: n }, (_, k) => {
      const [texto, pede] = modelos[(hash(post.id) + k) % modelos.length];
      const b = post.pauta && post.pauta.bairroId ? bairros.find((x) => x.id === post.pauta.bairroId) : bairros[(hash(post.id) + k * 7) % Math.max(1, bairros.length)];
      const rede = post.redes[(hash(post.id) + k) % post.redes.length];
      return { id: `men-${post.id}-${k}`, rede, t: post.publicadoEm + (k + 1) * 2 * HORA, autor: `Morador(a) do ${b ? b.nome : 'Centro'}`, texto, postId: post.id, tema: 'publicacao', bairroId: b ? b.id : null, pedeResposta: pede };
    }).filter((m) => m.t <= agora && m.t <= fim);
  };

  // Todas as menções de até 14 dias, mais nova primeiro, com sentimento e a resposta dada (se houver).
  // opcoes: { agora, posts, respostas: [{ mencaoId, texto, por, porNome, em }] }
  GC.mencoesComunicacao = function ({ agora = agoraPadrao(), posts = [], respostas = [] } = {}) {
    const base = GC.mencoesIniciais ? GC.mencoesIniciais() : [];
    const iniciais = new Set(base.filter((m) => m.postId).map((m) => m.postId));
    const dosPosts = posts.filter((p) => !iniciais.has(p.id)).flatMap((p) => GC.comentariosDoPost(p, agora));
    const resp = Object.fromEntries((respostas || []).map((r) => [r.mencaoId, r]));
    return [...base, ...dosPosts]
      .filter((m) => m.t <= agora && m.t >= agora - 14 * DIA)
      .map((m) => Object.assign({}, m, { sentimento: GC.sentimentoMencao(m.texto), resposta: resp[m.id] || null, temaNome: (GC.TEMAS_MENCAO[m.tema] || { nome: m.tema }).nome }))
      .sort((a, b) => b.t - a.t);
  };

  // Placar de 7 dias: total, % negativas (com a semana anterior), por sentimento, temas que sobem e o que pede resposta.
  GC.placarMencoes = function (lista, agora = agoraPadrao()) {
    const semana = lista.filter((m) => m.t >= agora - 7 * DIA);
    const antes = lista.filter((m) => m.t < agora - 7 * DIA);
    const pct = (l) => (l.length ? Math.round((l.filter((m) => m.sentimento === 'negativo').length / l.length) * 100) : 0);
    const porTema = (l) => l.reduce((o, m) => Object.assign(o, { [m.tema]: (o[m.tema] || 0) + 1 }), {});
    const a = porTema(semana);
    const b = porTema(antes);
    return {
      semana: semana.length, antes: antes.length,
      negativasPct: pct(semana), negativasAntesPct: pct(antes),
      porSentimento: ['positivo', 'neutro', 'negativo'].reduce((o, s) => Object.assign(o, { [s]: semana.filter((m) => m.sentimento === s).length }), {}),
      temasSobem: Object.keys(a).filter((t) => t !== 'publicacao' && a[t] > (b[t] || 0)).sort((x, y) => (a[y] - (b[y] || 0)) - (a[x] - (b[x] || 0)))
        .map((t) => ({ tema: t, nome: GC.TEMAS_MENCAO[t].nome, n: a[t], antes: b[t] || 0 })),
      pedemResposta: semana.filter((m) => m.pedeResposta && !m.resposta).length,
    };
  };

  // Resposta sugerida: modelo por tema e sentimento, com a situação real do bairro (pedidos e ocorrências abertos
  // da mesma pasta), sem prometer prazo. Elogio: agradecimento curto. Crítica: reconhece, diz o que está sendo feito e
  // o canal. O nome da assistente nunca aparece; ninguém envia sem clicar "Responder".
  GC.respostaSugerida = function (m, { store = GC.storeAtual, pedidos = GC.pedidos || null } = {}) {
    const tel = telefone();
    const tema = GC.TEMAS_MENCAO[m.tema] || {};
    const bairro = nomeBairro(m.bairroId) || 'seu bairro';
    if (m.sentimento === 'positivo') return m.tema === 'publicacao' ? 'Obrigado pelo retorno! Seguimos informando por aqui.' : `Obrigado pelo retorno! Vamos repassar à equipe que atende o bairro ${bairro}.`;
    const tp = tema.pedido && GC.tipoPedido ? GC.tipoPedido(tema.pedido) : null;
    const pontos = tp && pedidos && pedidos.pontos ? pedidos.pontos().filter((p) => p.tipo === tp.id && p.bairroId === m.bairroId && !p.juntadoA && p.situacao !== 'resolvido') : [];
    const abertas = tema.area && store && store.ocorrencias ? store.ocorrencias().filter((o) => o.area === tema.area && o.bairroId === m.bairroId && o.status !== 'resolvida') : [];
    const situacao = pontos.length
      ? `Já há ${pontos.length === 1 ? 'um pedido aberto' : `${pontos.length} pedidos abertos`} sobre isso no bairro ${bairro} (${(GC.SITUACOES_PEDIDO[pontos[0].situacao] || '').toLowerCase()}), e o seu relato reforça o caso.`
      : abertas.length ? `A ${nomeArea(tema.area)} já foi avisada e acompanha ${abertas.length === 1 ? 'o caso aberto' : `os ${abertas.length} casos abertos`} no bairro ${bairro}.` : '';
    if (m.tema === 'publicacao') return `Obrigado pela pergunta. As informações completas estão no portal da Prefeitura, e você também pode ligar ${tel}.`;
    if (!m.pedeResposta && m.sentimento === 'neutro') return `Obrigado pelo contato. Qualquer dúvida, fale com a Prefeitura pelo ${tel}.`;
    const canal = tp ? `Para registrar ou acompanhar, use o portal da Prefeitura (com foto e localização) ou ligue ${tel}.` : `Para falar com a equipe, ligue ${tel} ou use o portal da Prefeitura.`;
    return [`Sentimos muito pelo transtorno no bairro ${bairro}.`, situacao, canal].filter(Boolean).join(' ');
  };
  // "Abrir pedido": o portal com o tipo do problema (nunca com dado da pessoa).
  GC.linkPedidoDaMencao = (m) => { const t = (GC.TEMAS_MENCAO[m.tema] || {}).pedido; return t ? `cidadao.html#/pedir/${t}` : null; };

  // ---- fase 3: seção do relatório executivo ----
  // periodo: '7' | '30' | '90' | '12m' | 'm<de>-<ate>' (meses: conta como os últimos 30 dias, que é o que há de
  // publicação). areas: o recorte de secretarias (pela pasta da pauta). Devolve a seção { id: 'comunicacao', ... }.
  GC.secaoComunicacaoRelatorio = function (periodo, { areas = null, agora = agoraPadrao(), registro = GC.comunicacao } = {}) {
    const dias = { 7: 7, 30: 30, 90: 90, '12m': 365 }[periodo] || 30;
    const titulo = 'Comunicação nas redes';
    const colunas = ['Indicador', 'Valor'];
    if (!registro) return { id: 'comunicacao', titulo, tipo: 'tabela', colunas, linhas: [], vazio: 'Sem dados da comunicação.' };
    const naArea = (p) => !areas || (p.pauta && areas.includes(p.pauta.area));
    const posts = registro.lista().filter(naArea);
    const noPeriodo = posts.filter((p) => p.publicadoEm && p.publicadoEm >= agora - dias * DIA && p.publicadoEm <= agora);
    const tot = noPeriodo.reduce((t, p) => { const x = GC.resultadoTotalPost(p, agora); t.alcance += x.alcance; t.interacoes += x.interacoes; return t; }, { alcance: 0, interacoes: 0 });
    const ment = GC.mencoesComunicacao({ agora, posts: registro.lista(), respostas: registro.respostas ? registro.respostas() : [] });
    const pl = GC.placarMencoes(ment, agora);
    const n = (x) => Number(x).toLocaleString('pt-BR');
    const linhas = [
      [`Publicações no período (${dias === 365 ? '12 meses' : `${dias} dias`})`, n(noPeriodo.length)],
      ['Pessoas alcançadas (soma das redes)', n(tot.alcance)],
      ['Interações', n(tot.interacoes)],
      ['Retiradas das redes', n(noPeriodo.filter((p) => p.estado === 'retirado').length)],
      ['Esperam aprovação agora', n(posts.filter((p) => p.estado === 'revisao').length)],
      ['Agendadas', n(posts.filter((p) => p.estado === 'agendado').length)],
      ['Menções nos últimos 7 dias', `${n(pl.semana)} (${n(pl.antes)} na semana anterior)`],
      ['Menções negativas', `${pl.negativasPct}% (${pl.negativasAntesPct}% na semana anterior)`],
      ['Temas que sobem', pl.temasSobem.slice(0, 3).map((x) => `${x.nome} (${x.antes} → ${x.n})`).join('; ') || 'nenhum'],
      ['Menções esperando resposta', n(pl.pedemResposta)],
    ];
    return { id: 'comunicacao', titulo, tipo: 'tabela', colunas, linhas };
  };
})(window.GC = window.GC || {});
