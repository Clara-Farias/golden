(function (GC) {
  // Registro da Comunicação: as publicações (na tela; "post" no código), da pauta ao que saiu nas redes.
  // Só lógica, sem DOM; guardado em localStorage (gc.comunicacao.<cidade>) e relido antes de cada mudança, no molde
  // das demandas (js/tarefas.js). Abas pelo evento storage. Spec: docs/specs/2026-11-18-vila-dourada-comunicacao-design.md.
  //
  // Fluxo: rascunho → revisao → aprovado → agendado → publicado (→ retirado); cancelado a qualquer momento antes de sair.
  // Quatro olhos: quem escreveu não aprova. Aprovar exige a conferência sem bloqueio e os avisos com ciência.
  // Editar um texto aprovado ou agendado volta para revisão (a aprovação vale para um texto). Publicar é simulado:
  // muda o estado e o resultado é calculado (GC.resultadoPost). Agendado vira publicado sozinho na hora marcada
  // (publicarVencidos, chamado por js/app/simulacao.js): foi uma pessoa que agendou, não a Maia.
  // Quem pode o quê: GC.podeNaComunicacao (js/perfil.js), chaves comunicacao.* (js/permissoes.js).

  GC.ESTADOS_POST = {
    rascunho: 'Rascunho', revisao: 'Em revisão', aprovado: 'Aprovada', agendado: 'Agendada',
    publicado: 'Publicada', retirado: 'Retirada', cancelado: 'Cancelada',
  };
  const EDITAVEIS = ['rascunho', 'revisao', 'aprovado', 'agendado'];
  GC.POST_EDITAVEL = (p) => !!p && EDITAVEIS.includes(p.estado);
  GC.LIMITES_POST = { titulo: 90, texto: 5000, nota: 300, alt: 300, resposta: 600 };
  GC.ERROS_COMUNICACAO = {
    titulo: 'Dê um nome à publicação (só a assessoria vê).',
    redes: 'Escolha pelo menos uma rede.',
    texto: 'Escreva o texto da publicação.',
    arte_titulo: 'Escreva o título da arte ou escolha "Sem arte".',
    estado: 'Essa publicação já mudou. Atualize a tela.',
    autor: 'Quem escreveu não aprova a própria publicação. Peça a outra pessoa da assessoria.',
    bloqueio: 'A conferência encontrou um bloqueio. Corrija o texto antes.',
    ciente: 'Dê ciência dos avisos da conferência antes.',
    data: 'Escolha uma data e hora daqui para a frente.',
    nota: 'Diga o motivo.',
    permissao: 'Você não pode fazer isso nesta publicação.',
    nao_encontrada: 'Essa publicação não existe mais.',
    resposta: 'Escreva a resposta.',
    ja_respondida: 'Essa menção já foi respondida.',
    sugestao: 'Conte o que aconteceu ou o que vale divulgar.',
    area: 'Escolha a secretaria.',
  };
  const limpo = (t, max) => String(t == null ? '' : t).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
  const falha = (motivo) => ({ ok: false, motivo });
  const copia = (o) => JSON.parse(JSON.stringify(o));

  GC.criarComunicacao = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.comunicacao', iniciais = () => (GC.postsIniciaisComunicacao ? GC.postsIniciaisComunicacao() : []) } = {}) {
    const memoria = {};
    const A = armazenamento || {
      ler: (k) => memoria[k],
      gravar: (k, v) => { if (v == null) delete memoria[k]; else memoria[k] = copia(v); },
    };
    // Sem nada guardado: as publicações iniciais (gravadas na primeira mudança).
    const ler = () => {
      const v = A.ler(chave);
      if (v && Array.isArray(v.posts)) return Object.assign({ seq: 0, dispensadas: {}, config: {}, respostas: [], sugestoes: [] }, v);
      return { seq: 0, posts: iniciais(), dispensadas: {}, config: {}, respostas: [], sugestoes: [] };
    };
    let estado = ler();
    const ouvintes = new Set();
    const emitir = (tipo, post) => ouvintes.forEach((fn) => fn({ tipo, post }));
    const gravar = () => A.gravar(chave, estado);
    const nota = (p, acao, quem, de, para, texto) => p.historico.push({ t: agora(), quem: (quem && quem.id) || null, quemNome: (quem && quem.nome) || '', acao, de, para, nota: texto || '' });
    const conferir = (p, em) => (GC.conferirPost ? GC.conferirPost(Object.assign({}, p, em ? { agendadoPara: em } : {}), { agora: agora(), config: estado.config }) : []);

    function dadosValidos(d, base = {}) {
      const redes = (d.redes || base.redes || []).filter((r) => GC.redeComunicacao(r));
      const titulo = limpo(d.titulo != null ? d.titulo : base.titulo, GC.LIMITES_POST.titulo);
      const texto = limpo(d.texto != null ? d.texto : base.texto, GC.LIMITES_POST.texto);
      if (!titulo) return falha('titulo');
      if (!redes.length) return falha('redes');
      if (!texto) return falha('texto');
      const porRede = {};
      Object.entries(d.porRede || base.porRede || {}).forEach(([r, t]) => { const x = limpo(t, GC.LIMITES_POST.texto); if (GC.redeComunicacao(r) && x && x !== texto) porRede[r] = x; });
      const c = d.card !== undefined ? d.card : base.card;
      const card = c && c.modelo ? { modelo: String(c.modelo), alvo: c.alvo == null ? '' : String(c.alvo), alt: limpo(c.alt, GC.LIMITES_POST.alt) } : null;
      // Arte da publicação (js/comunicacao-arte.js): modelo visual, fonte, fundo e, no "Título e chamada", os textos.
      if (card && c.arte && GC.normalizarArte) card.arte = GC.normalizarArte(c.arte);
      if (card && card.modelo === 'livre' && !(card.arte && card.arte.titulo)) return falha('arte_titulo');
      const up = d.utilidadePublica !== undefined ? d.utilidadePublica : base.utilidadePublica;
      return { ok: true, dados: { titulo, redes: [...new Set(redes)], texto, porRede, card, utilidadePublica: up ? limpo(up, GC.LIMITES_POST.nota) : null } };
    }

    // d: { titulo, pauta, redes, texto, porRede, card, origem, utilidadePublica }. quem: { id, nome }.
    function criar(d, quem = {}) {
      estado = ler();
      const v = dadosValidos(d || {});
      if (!v.ok) return v;
      const pauta = d.pauta && d.pauta.tipo ? {
        tipo: d.pauta.tipo, id: d.pauta.id == null ? null : String(d.pauta.id), nome: limpo(d.pauta.nome, 120),
        area: d.pauta.area || null, bairroId: d.pauta.bairroId || null, numeros: Array.isArray(d.pauta.numeros) ? d.pauta.numeros.map(String) : null,
      } : { tipo: 'avulsa', id: null, nome: '', area: null, bairroId: null, numeros: null };
      const p = Object.assign({ id: `pub-${++estado.seq}-${agora().toString(36)}` }, v.dados, {
        pauta, estado: 'rascunho', agendadoPara: null, publicadoEm: null, retiradoEm: null,
        autorId: quem.id || null, revisorId: null, aprovadoPor: null, cientes: [],
        origem: d.origem && d.origem.tipo ? { tipo: d.origem.tipo, id: d.origem.id || null } : { tipo: 'painel', id: null },
        criadoEm: agora(), historico: [],
      });
      nota(p, 'criar', quem, null, 'rascunho');
      estado.posts.push(p);
      // A sugestão da secretaria que virou publicação sai das pautas sugeridas.
      if (pauta.tipo === 'sugestao') { const sg = estado.sugestoes.find((x) => x.id === pauta.id); if (sg) { sg.usadaEm = agora(); sg.postId = p.id; } }
      gravar();
      emitir('criar', p);
      return { ok: true, post: p };
    }

    function mudar(id, fn, evento) {
      estado = ler();
      const p = estado.posts.find((x) => x.id === id);
      if (!p) return falha('nao_encontrada');
      const r = fn(p);
      if (r && r.ok === false) return r;
      gravar();
      emitir(evento, p);
      return Object.assign({ ok: true, post: p }, r || {});
    }
    const exige = (p, ...estados) => (estados.includes(p.estado) ? null : falha('estado'));
    const transicao = (p, acao, para, quem, texto) => { const de = p.estado; p.estado = para; nota(p, acao, quem, de, para, texto); };

    const api = {
      lista: () => (estado = ler()).posts.slice(),
      buscar: (id) => (estado = ler()).posts.find((x) => x.id === id) || null,
      config: () => Object.assign({}, (estado = ler()).config),
      conferir: (p, em) => conferir(p, em),
      criar,
      // Editar: aprovado ou agendado volta para revisão (o texto aprovado fica no histórico).
      editar: (id, d, quem) => mudar(id, (p) => {
        if (!GC.POST_EDITAVEL(p)) return falha('estado');
        const v = dadosValidos(d || {}, p);
        if (!v.ok) return v;
        const mudouTexto = ['titulo', 'texto', 'card', 'utilidadePublica'].some((k) => JSON.stringify(v.dados[k]) !== JSON.stringify(p[k]))
          || JSON.stringify(v.dados.redes) !== JSON.stringify(p.redes) || JSON.stringify(v.dados.porRede) !== JSON.stringify(p.porRede);
        if (!mudouTexto) return { mudou: false };
        const antes = { texto: p.texto, porRede: p.porRede };
        Object.assign(p, v.dados);
        if (p.dataMudou && (antes.texto !== p.texto || JSON.stringify(antes.porRede) !== JSON.stringify(p.porRede))) p.dataMudou = null;
        if (p.estado === 'aprovado' || p.estado === 'agendado') {
          const de = p.estado;
          p.estado = 'revisao';
          p.agendadoPara = null;
          p.aprovadoPor = null;
          p.historico.push({ t: agora(), quem: (quem && quem.id) || null, quemNome: (quem && quem.nome) || '', acao: 'editar', de, para: 'revisao', nota: 'O texto mudou depois da aprovação: volta para revisão.', textoAprovado: antes });
          return { mudou: true, voltouRevisao: true };
        }
        nota(p, 'editar', quem, p.estado, p.estado);
        return { mudou: true };
      }, 'editar'),
      enviarRevisao: (id, quem) => mudar(id, (p) => exige(p, 'rascunho') || transicao(p, 'revisao', 'revisao', quem), 'revisao'),
      devolver: (id, texto, quem) => mudar(id, (p) => {
        const e = exige(p, 'revisao');
        if (e) return e;
        const t = limpo(texto, GC.LIMITES_POST.nota);
        if (!t) return falha('nota');
        p.revisorId = (quem && quem.id) || null;
        transicao(p, 'devolver', 'rascunho', quem, t);
        return null;
      }, 'devolver'),
      aprovar: (id, quem) => mudar(id, (p) => {
        const e = exige(p, 'revisao');
        if (e) return e;
        if (quem && quem.id && quem.id === p.autorId) return falha('autor');
        const pend = GC.pendenciasPost ? GC.pendenciasPost(p, conferir(p)) : { bloqueios: [], avisos: [] };
        if (pend.bloqueios.length) return Object.assign(falha('bloqueio'), { conferencia: pend });
        if (pend.avisos.length) return Object.assign(falha('ciente'), { conferencia: pend });
        p.revisorId = (quem && quem.id) || null;
        p.aprovadoPor = (quem && quem.id) || null;
        transicao(p, 'aprovar', 'aprovado', quem);
        return null;
      }, 'aprovar'),
      // Ciência de um aviso da conferência (fica no histórico).
      ciente: (id, checagem, quem) => mudar(id, (p) => {
        if (!GC.POST_EDITAVEL(p)) return falha('estado');
        if ((p.cientes || []).some((c) => c.checagem === checagem)) return { mudou: false };
        p.cientes = [...(p.cientes || []), { checagem: String(checagem), por: (quem && quem.id) || null, em: agora() }];
        nota(p, 'ciente', quem, p.estado, p.estado, String(checagem));
        return null;
      }, 'ciente'),
      agendar: (id, em, quem) => mudar(id, (p) => {
        const e = exige(p, 'aprovado', 'agendado');
        if (e) return e;
        const t = Math.round(Number(em));
        if (!(t > agora())) return falha('data');
        const pend = GC.pendenciasPost ? GC.pendenciasPost(p, conferir(p, t)) : { bloqueios: [] };
        if (pend.bloqueios.length) return Object.assign(falha('bloqueio'), { conferencia: pend });
        p.agendadoPara = t;
        transicao(p, 'agendar', 'agendado', quem);
        return null;
      }, 'agendar'),
      desagendar: (id, quem) => mudar(id, (p) => exige(p, 'agendado') || (p.agendadoPara = null, transicao(p, 'desagendar', 'aprovado', quem)), 'desagendar'),
      publicarAgora: (id, quem) => mudar(id, (p) => {
        const e = exige(p, 'aprovado', 'agendado');
        if (e) return e;
        const pend = GC.pendenciasPost ? GC.pendenciasPost(p, conferir(Object.assign({}, p, { agendadoPara: null }))) : { bloqueios: [] };
        if (pend.bloqueios.length) return Object.assign(falha('bloqueio'), { conferencia: pend });
        p.publicadoEm = agora();
        p.agendadoPara = null;
        transicao(p, 'publicar', 'publicado', quem);
        return null;
      }, 'publicar'),
      retirar: (id, texto, quem) => mudar(id, (p) => {
        const e = exige(p, 'publicado');
        if (e) return e;
        const t = limpo(texto, GC.LIMITES_POST.nota);
        if (!t) return falha('nota');
        p.retiradoEm = agora();
        transicao(p, 'retirar', 'retirado', quem, t);
        return null;
      }, 'retirar'),
      cancelar: (id, texto, quem) => mudar(id, (p) => {
        if (!GC.POST_EDITAVEL(p)) return falha('estado');
        const t = limpo(texto, GC.LIMITES_POST.nota);
        if (!t) return falha('nota');
        p.agendadoPara = null;
        transicao(p, 'cancelar', 'cancelado', quem, t);
        return null;
      }, 'cancelar'),
      duplicar(id, quem) {
        const p = api.buscar(id);
        if (!p) return falha('nao_encontrada');
        return criar({ titulo: `${p.titulo} (cópia)`.slice(0, GC.LIMITES_POST.titulo), pauta: p.pauta, redes: p.redes, texto: p.texto, porRede: p.porRede, card: p.card, origem: { tipo: 'painel' } }, quem);
      },
      // Agendadas cuja hora chegou viram publicadas, com o horário marcado (mesmo que o painel tenha ficado fechado).
      publicarVencidos(t = agora()) {
        estado = ler();
        const vencidos = estado.posts.filter((p) => p.estado === 'agendado' && p.agendadoPara && p.agendadoPara <= t);
        vencidos.forEach((p) => {
          p.publicadoEm = p.agendadoPara;
          p.estado = 'publicado';
          p.historico.push({ t: p.agendadoPara, quem: null, quemNome: 'Agendamento', acao: 'publicar', de: 'agendado', para: 'publicado', nota: 'Publicada na hora agendada.' });
        });
        if (vencidos.length) { gravar(); vencidos.forEach((p) => emitir('publicar', p)); }
        return vencidos;
      },
      // Pautas sugeridas dispensadas, por pessoa.
      dispensadas: (usuarioId) => ((estado = ler()).dispensadas[usuarioId || '-'] || []).slice(),
      dispensar(chavePauta, quem = {}) {
        estado = ler();
        const k = quem.id || '-';
        const lista = estado.dispensadas[k] || [];
        if (!lista.includes(chavePauta)) estado.dispensadas[k] = [...lista, String(chavePauta)];
        gravar();
        emitir('dispensar', null);
        return { ok: true };
      },
      // Período eleitoral e emoji no WhatsApp (gestor geral).
      configurar(d = {}, quem = {}) {
        estado = ler();
        const c = Object.assign({}, estado.config);
        const iso = /^\d{4}-\d{2}-\d{2}$/;
        if (d.periodoEleitoral === null) delete c.periodoEleitoral;
        else if (d.periodoEleitoral) {
          const { de, ate } = d.periodoEleitoral;
          if (!iso.test(de || '') || !iso.test(ate || '') || ate < de) return falha('data');
          c.periodoEleitoral = { de, ate, nome: limpo(d.periodoEleitoral.nome, 80) || 'Período eleitoral' };
        }
        if (d.emojiWhatsapp !== undefined) c.emojiWhatsapp = !!d.emojiWhatsapp;
        // Padrão da arte das publicações (modelo visual, fonte e fundo); null volta ao de fábrica.
        if (d.arte === null) delete c.arte;
        else if (d.arte && GC.normalizarArte) { const x = GC.normalizarArte(d.arte, GC.ARTE_PADRAO); c.arte = { estilo: x.estilo, fonte: x.fonte, fundo: x.fundo }; }
        estado.config = c;
        estado.configPor = { id: quem.id || null, em: agora() };
        gravar();
        emitir('configurar', null);
        return { ok: true, config: c };
      },
      // ---- fase 2 ----
      // Respostas a menções: só uma pessoa responde, clicando "Responder" (nada responde sozinho).
      respostas: () => ((estado = ler()).respostas || []).slice(),
      responder(mencaoId, texto, quem = {}) {
        estado = ler();
        const t = limpo(texto, GC.LIMITES_POST.resposta || 600);
        if (!mencaoId) return falha('nao_encontrada');
        if (!t) return falha('resposta');
        if (estado.respostas.some((r) => r.mencaoId === mencaoId)) return falha('ja_respondida');
        const r = { mencaoId: String(mencaoId), texto: t, por: quem.id || null, porNome: quem.nome || '', em: agora() };
        estado.respostas.push(r);
        gravar();
        emitir('responder', null);
        return { ok: true, resposta: r };
      },
      // Pauta sugerida por uma secretaria (comunicacao.sugerir): vira cartão nas pautas sugeridas da assessoria.
      sugestoes: () => ((estado = ler()).sugestoes || []).slice(),
      sugerir(d = {}, quem = {}) {
        estado = ler();
        const titulo = limpo(d.titulo, GC.LIMITES_POST.titulo);
        const texto = limpo(d.texto, GC.LIMITES_POST.nota);
        if (!titulo) return falha('titulo');
        if (!texto) return falha('sugestao');
        if (!((GC.data && GC.data.areas) || []).some((a) => a.id === d.area)) return falha('area');
        const sg = { id: `sg-${++estado.seq}-${agora().toString(36)}`, titulo, texto, area: d.area, por: quem.id || null, porNome: quem.nome || '', em: agora(), usadaEm: null, postId: null };
        estado.sugestoes.push(sg);
        gravar();
        emitir('sugerir', null);
        return { ok: true, sugestao: sg };
      },
      // Comunicado publicado na sala de crise com o canal "Redes sociais e site": vira publicação já publicada, com
      // origem no gabinete, sem revisão (quem publicou na sala já decidiu). O SMS vai como a versão do WhatsApp.
      registrarDaCrise(g, c, quem = {}) {
        estado = ler();
        if (!g || !c || !(c.canais || []).includes('redes')) return falha('estado');
        if (estado.posts.some((p) => p.origem && p.origem.tipo === 'gabinete' && p.origem.id === g.id && p.publicadoEm === c.t)) return falha('estado');
        const link = GC.linkPortalComunicacao ? GC.linkPortalComunicacao() : '';
        const texto = limpo(c.texto, GC.LIMITES_POST.texto);
        const curto = limpo(c.textoSms || texto, 240);
        const x = GC.tamanhoNaRede ? (GC.tamanhoNaRede(`${curto} ${link}`, 'x') <= 280 ? `${curto} ${link}` : `${curto.slice(0, 250)}… ${link}`) : curto;
        const p = {
          id: `pub-${++estado.seq}-${agora().toString(36)}`, titulo: limpo(`Comunicado: ${g.titulo}`, GC.LIMITES_POST.titulo),
          pauta: { tipo: 'crise', id: g.id, nome: limpo(g.titulo, 120), area: (g.areas || [])[0] || null, bairroId: g.bairroId || null, numeros: null },
          redes: ['facebook', 'x', 'whatsapp'], texto, porRede: Object.assign({ x }, c.textoSms ? { whatsapp: limpo(c.textoSms, 1000) } : {}),
          card: null, utilidadePublica: null, estado: 'publicado', agendadoPara: null, publicadoEm: c.t, retiradoEm: null,
          autorId: quem.id || null, revisorId: null, aprovadoPor: quem.id || null, cientes: [],
          origem: { tipo: 'gabinete', id: g.id }, criadoEm: agora(), alcanceSala: c.alcance || null,
          historico: [{ t: c.t, quem: quem.id || null, quemNome: quem.nome || 'Gabinete de crise', acao: 'publicar', de: null, para: 'publicado', nota: 'Comunicado publicado na sala de crise (sem revisão: a sala já decidiu).' }],
        };
        estado.posts.push(p);
        gravar();
        emitir('publicar', p);
        return { ok: true, post: p };
      },
      // A entrega da pauta foi remarcada: a aprovada ou agendada volta para revisão, e toda publicação ainda aberta
      // ganha o bloqueio "a data mudou" até o texto ser atualizado.
      pautaMudou(entregaId, { de = null, para = null } = {}) {
        estado = ler();
        const tocadas = estado.posts.filter((p) => GC.POST_EDITAVEL(p) && p.pauta && p.pauta.tipo === 'entrega' && p.pauta.id === entregaId);
        tocadas.forEach((p) => {
          p.dataMudou = { de, para, em: agora() };
          if (p.estado === 'aprovado' || p.estado === 'agendado') {
            const ant = p.estado;
            p.estado = 'revisao';
            p.agendadoPara = null;
            p.aprovadoPor = null;
            p.historico.push({ t: agora(), quem: null, quemNome: 'Agenda de entregas', acao: 'editar', de: ant, para: 'revisao', nota: 'A data da entrega mudou: volta para revisão.' });
          }
        });
        if (tocadas.length) { gravar(); tocadas.forEach((p) => emitir('editar', p)); }
        return tocadas;
      },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
      recarregar() { estado = ler(); emitir('recarga', null); },
    };
    return api;
  };

  // Instância do navegador, por cidade; nos testes (sem localStorage), em memória.
  const ls = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  const chave = `gc.comunicacao.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.CHAVE_COMUNICACAO = chave;
  GC.comunicacao = GC.criarComunicacao(ls ? {
    chave,
    armazenamento: {
      ler(k) { try { return JSON.parse(ls.getItem(k)); } catch (e) { return null; } },
      gravar(k, v) { try { if (v == null) ls.removeItem(k); else ls.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    },
  } : { chave });
  if (ls && typeof window.addEventListener === 'function') window.addEventListener('storage', (e) => { if (e.key === chave) GC.comunicacao.recarregar(); });
  // Remarcação na agenda de entregas (js/entregas-registro.js, nesta aba): a publicação da entrega volta para revisão.
  GC.ligarComunicacaoEntregas = (registro, comunicacao) => (registro && registro.ouvir ? registro.ouvir((ev) => { if (ev.tipo === 'remarcar' && ev.evento) comunicacao.pautaMudou(ev.evento.entregaId, { de: ev.evento.de, para: ev.evento.data }); }) : null);
  GC.ligarComunicacaoEntregas(GC.registroEntregas, GC.comunicacao);
})(window.GC = window.GC || {});
