(function (GC) {
  // Comunicados do mural dos servidores: o painel publica (gestor geral para todos ou algumas pastas; secretário só
  // para a pasta dele), o portal do servidor (servidor.html) recebe, a pessoa lê e, quando o comunicado pede, dá
  // ciência. Só lógica, sem DOM; guardado em localStorage (gc.comunicados.<cidade>) e relido antes de cada mudança,
  // no molde dos pedidos de ajuda (js/ajudas.js). As abas se falam pelo evento storage.
  // Quem publica: GC.podeNoComunicado (js/perfil.js), chave comunicado.publicar. Ler e dar ciência não são permissão:
  // é a página do servidor com o usuário dela, para os comunicados que valem para ele (GC.comunicadoVale).
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 2).
  //
  // comunicado: { id, titulo, texto, categoria, publico: { tipo: 'todos' } | { tipo: 'pastas', areas } |
  //   { tipo: 'unidade', area, unidade }, autor: { id, nome, area }, publicadoEm, validoAte (ms | null), fixado,
  //   pedeCiencia, lidos: { usuarioId: t }, ciencias: { usuarioId: t }, retiradoEm, editadoEm, historico }
  // Editar muda só o texto e a validade; com texto novo, quem já tinha lido vê "mudou" e dá ciência de novo.

  GC.CATEGORIAS_COMUNICADO = {
    aviso: { nome: 'Aviso', icone: 'info-circle' },
    seguranca: { nome: 'Segurança', icone: 'shield-check' },
    rh: { nome: 'Gestão de pessoas', icone: 'id-badge-2' },
    evento: { nome: 'Evento', icone: 'calendar-event' },
    escala: { nome: 'Escala', icone: 'calendar-time' },
  };
  GC.LIMITES_COMUNICADO = { titulo: 100, texto: 1200, validadeMaxDias: 366 };
  GC.ERROS_COMUNICADO = {
    titulo: 'Escreva o título.',
    texto: 'Escreva o comunicado.',
    categoria: 'Escolha o tipo do comunicado.',
    publico: 'Escolha para quem é o comunicado.',
    validade: 'A validade vai de hoje a um ano.',
    estado: 'Esse comunicado já mudou. Atualize a tela.',
    retirado: 'Esse comunicado foi retirado.',
    permissao: 'Você não pode publicar para esse público.',
    nao_encontrado: 'Esse comunicado não existe mais.',
    igual: 'Nada mudou no comunicado.',
  };
  const DIA = 1440 * 60000;
  const limpo = (t, max) => String(t == null ? '' : t).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
  const falha = (motivo) => ({ ok: false, motivo });
  const agoraPadrao = () => (GC.agora ? GC.agora() : Date.now());

  const areasValidas = () => ((GC.data && GC.data.areas) || []).map((a) => a.id);
  // Público normalizado (ou null se inválido).
  GC.normalizarPublico = function (p) {
    if (!p || p.tipo === 'todos') return p && p.tipo === 'todos' ? { tipo: 'todos' } : null;
    if (p.tipo === 'pastas') {
      const areas = [...new Set((p.areas || []).filter((a) => areasValidas().includes(a)))];
      return areas.length ? { tipo: 'pastas', areas } : null;
    }
    if (p.tipo === 'unidade') {
      const unidade = limpo(p.unidade, 80);
      return areasValidas().includes(p.area) && unidade ? { tipo: 'unidade', area: p.area, unidade } : null;
    }
    return null;
  };
  // As pastas que o público toca (null = todas): é o que a permissão confere.
  GC.areasDoPublico = (p) => (!p || p.tipo === 'todos' ? null : p.tipo === 'pastas' ? p.areas.slice() : [p.area]);
  // "Todos os servidores", "Infraestrutura e Limpeza Urbana", "Manutenção Urbana (Infraestrutura)".
  GC.textoPublicoComunicado = function (p) {
    const nome = (id) => ((GC.data && GC.data.areas) || []).find((a) => a.id === id) || { nome: id };
    if (!p || p.tipo === 'todos') return 'Todos os servidores';
    if (p.tipo === 'unidade') return `${p.unidade} (${nome(p.area).nome})`;
    const ns = p.areas.map((a) => nome(a).nome);
    return ns.length === 1 ? ns[0] : `${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`;
  };

  // Vale para a pessoa agora: não retirado, dentro da validade, e o público a inclui.
  GC.comunicadoNoAr = (c, agora = agoraPadrao()) => !c.retiradoEm && c.publicadoEm <= agora && (!c.validoAte || c.validoAte >= agora);
  GC.publicoInclui = function (p, u) {
    if (!u || !p) return false;
    if (p.tipo === 'todos') return true;
    if (p.tipo === 'pastas') return p.areas.includes(u.area);
    return p.tipo === 'unidade' && u.area === p.area && u.unidade === p.unidade;
  };
  GC.comunicadoVale = (c, u, agora) => GC.comunicadoNoAr(c, agora) && GC.publicoInclui(c.publico, u);
  // Lido depois da última mudança do texto.
  GC.comunicadoLido = (c, uid) => !!(c.lidos && c.lidos[uid] && c.lidos[uid] >= (c.editadoEm || 0));
  GC.comunicadoComCiencia = (c, uid) => !!(c.ciencias && c.ciencias[uid] && c.ciencias[uid] >= (c.editadoEm || 0));
  GC.comunicadoPedeCiencia = (c, uid) => !!c.pedeCiencia && !GC.comunicadoComCiencia(c, uid);

  // Os que valem para a pessoa: fixados primeiro, depois os mais novos.
  GC.comunicadosPara = function (lista, u, agora = agoraPadrao()) {
    return (lista || []).filter((c) => GC.comunicadoVale(c, u, agora))
      .sort((a, b) => (b.fixado ? 1 : 0) - (a.fixado ? 1 : 0) || b.publicadoEm - a.publicadoEm);
  };

  // Servidores que o comunicado alcança (portal do servidor), e quantos leram e deram ciência.
  GC.servidoresDoPublico = (p) => ((GC.data && GC.data.usuarios) || []).filter((u) => u.perfil === 'servidor' && u.ativo !== false && GC.publicoInclui(p, u));
  GC.alcanceDoMural = function (c) {
    const us = GC.servidoresDoPublico(c.publico);
    const leram = us.filter((u) => GC.comunicadoLido(c, u.id));
    const deram = us.filter((u) => GC.comunicadoComCiencia(c, u.id));
    return {
      total: us.length, leram: leram.length, ciencia: deram.length,
      faltamLer: us.filter((u) => !GC.comunicadoLido(c, u.id)),
      faltamCiencia: c.pedeCiencia ? us.filter((u) => !GC.comunicadoComCiencia(c, u.id)) : [],
    };
  };

  // Estado inicial: os exemplos (js/data-comunicados.js), com autor e leituras de demonstração.
  function exemplos() {
    const us = (GC.data && GC.data.usuarios) || [];
    const achar = (id) => us.find((u) => u.id === id) || null;
    return (GC.COMUNICADOS_EXEMPLO || []).map((e) => {
      const publico = GC.normalizarPublico(e.publico);
      if (!publico) return null;
      const autorU = e.autorPerfil === 'secretario' ? achar(`u-${e.autorArea}`) : (us.find((u) => u.perfil === 'prefeito' && !u.papel) || null);
      const c = {
        id: e.id, titulo: e.titulo, texto: e.texto, categoria: e.categoria, publico,
        autor: autorU ? { id: autorU.id, nome: autorU.nome, area: autorU.area || null } : { id: null, nome: 'Prefeitura', area: null },
        publicadoEm: e.publicadoEm, validoAte: e.validoAte || null, fixado: !!e.fixado, pedeCiencia: !!e.pedeCiencia,
        lidos: {}, ciencias: {}, retiradoEm: null, editadoEm: null, exemplo: true, historico: [{ t: e.publicadoEm, texto: 'Publicado', quem: autorU ? autorU.nome : '' }],
      };
      // Leituras de demonstração: os primeiros servidores do público, numa ordem que não segue a pasta.
      const alvo = GC.servidoresDoPublico(publico).sort((a, b) => (a.id.length * 7 + a.id.charCodeAt(a.id.length - 1)) % 11 - (b.id.length * 7 + b.id.charCodeAt(b.id.length - 1)) % 11 || a.id.localeCompare(b.id));
      alvo.slice(0, Math.round(alvo.length * (e.lidosPct || 0))).forEach((u, i) => {
        c.lidos[u.id] = e.publicadoEm + (i + 1) * 47 * 60000;
        if (c.pedeCiencia) c.ciencias[u.id] = c.lidos[u.id] + 60000;
      });
      return c;
    }).filter(Boolean);
  }

  GC.criarComunicados = function ({ armazenamento, agora = agoraPadrao, chave = 'gc.comunicados', semExemplos = false } = {}) {
    const memoria = {};
    const A = armazenamento || {
      ler: (k) => memoria[k],
      gravar: (k, v) => { if (v == null) delete memoria[k]; else memoria[k] = JSON.parse(JSON.stringify(v)); },
    };
    const ler = () => { const v = A.ler(chave); return v && Array.isArray(v.lista) ? v : { seq: 0, lista: semExemplos ? [] : exemplos() }; };
    let estado = ler();
    const ouvintes = new Set();
    const emitir = (tipo, c) => ouvintes.forEach((fn) => fn({ tipo, comunicado: c }));
    const gravar = () => A.gravar(chave, estado);
    const nota = (c, texto, quem) => { (c.historico = c.historico || []).push({ t: agora(), texto, quem: (quem && quem.nome) || '' }); };

    // d: { titulo, texto, categoria, publico, validoAte (ms | null), fixado, pedeCiencia }.
    function validar(d) {
      const L = GC.LIMITES_COMUNICADO;
      const titulo = limpo(d.titulo, L.titulo);
      if (!titulo) return falha('titulo');
      const texto = limpo(d.texto, L.texto);
      if (!texto) return falha('texto');
      if (!GC.CATEGORIAS_COMUNICADO[d.categoria]) return falha('categoria');
      const publico = GC.normalizarPublico(d.publico);
      if (!publico) return falha('publico');
      const validoAte = d.validoAte == null || d.validoAte === '' ? null : Math.round(Number(d.validoAte));
      if (validoAte != null && !(validoAte > agora() && validoAte <= agora() + L.validadeMaxDias * DIA)) return falha('validade');
      return { ok: true, dados: { titulo, texto, categoria: d.categoria, publico, validoAte, fixado: !!d.fixado, pedeCiencia: !!d.pedeCiencia } };
    }

    function publicar(d, autor = {}) {
      estado = ler();
      const v = validar(d || {});
      if (!v.ok) return v;
      const c = Object.assign({ id: `cm-${++estado.seq}` }, v.dados, {
        autor: { id: autor.id || null, nome: autor.nome || '', area: autor.area || null }, publicadoEm: agora(),
        lidos: {}, ciencias: {}, retiradoEm: null, editadoEm: null, historico: [],
      });
      nota(c, 'Publicado', autor);
      estado.lista.push(c);
      gravar();
      emitir('publicar', c);
      return { ok: true, comunicado: c };
    }

    function mudar(id, fn, evento) {
      estado = ler();
      const c = estado.lista.find((x) => x.id === id);
      if (!c) return falha('nao_encontrado');
      const r = fn(c) || { ok: true };
      if (!r.ok) return r;
      gravar();
      emitir(evento, c);
      return { ok: true, comunicado: c };
    }

    // Só o texto e a validade. Texto novo: quem já leu vê que mudou e, se pede ciência, dá de novo.
    const editar = (id, d = {}, quem = {}) => mudar(id, (c) => {
      if (c.retiradoEm) return falha('retirado');
      const texto = d.texto === undefined ? c.texto : limpo(d.texto, GC.LIMITES_COMUNICADO.texto);
      if (!texto) return falha('texto');
      const validoAte = d.validoAte === undefined ? c.validoAte : d.validoAte == null || d.validoAte === '' ? null : Math.round(Number(d.validoAte));
      if (validoAte != null && validoAte !== c.validoAte && !(validoAte > agora() && validoAte <= agora() + GC.LIMITES_COMUNICADO.validadeMaxDias * DIA)) return falha('validade');
      const mudouTexto = texto !== c.texto;
      if (!mudouTexto && validoAte === c.validoAte) return falha('igual');
      c.texto = texto;
      c.validoAte = validoAte;
      if (mudouTexto) c.editadoEm = agora();
      nota(c, mudouTexto ? (c.pedeCiencia ? 'Texto mudou: a ciência é pedida de novo' : 'Texto mudou') : 'Validade mudou', quem);
      return null;
    }, 'editar');

    const retirar = (id, quem = {}) => mudar(id, (c) => {
      if (c.retiradoEm) return falha('retirado');
      c.retiradoEm = agora();
      nota(c, 'Retirado do mural', quem);
      return null;
    }, 'retirar');

    // Leitura e ciência (portal do servidor). Ler de novo não muda nada; ciência marca a leitura também.
    const marcarLido = (id, usuarioId) => {
      const c0 = buscar(id);
      if (c0 && GC.comunicadoLido(c0, usuarioId)) return { ok: true, comunicado: c0, igual: true };
      return mudar(id, (c) => {
        if (!usuarioId) return falha('estado');
        c.lidos[usuarioId] = agora();
        return null;
      }, 'ler');
    };
    const darCiencia = (id, usuarioId) => mudar(id, (c) => {
      if (!usuarioId || !c.pedeCiencia) return falha('estado');
      if (c.retiradoEm) return falha('retirado');
      if (GC.comunicadoComCiencia(c, usuarioId)) return falha('estado');
      c.ciencias[usuarioId] = agora();
      if (!GC.comunicadoLido(c, usuarioId)) c.lidos[usuarioId] = agora();
      return null;
    }, 'ciencia');

    const lista = () => estado.lista.slice();
    const buscar = (id) => estado.lista.find((c) => c.id === id) || null;
    return {
      publicar, editar, retirar, marcarLido, darCiencia, validar, lista, buscar,
      recarregar() { estado = ler(); emitir('recarga', null); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };

  // Instância do navegador, por cidade. Sem localStorage (testes), só memória.
  const local = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  GC.CHAVE_COMUNICADOS = `gc.comunicados.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.comunicados = GC.criarComunicados(local ? {
    chave: GC.CHAVE_COMUNICADOS,
    armazenamento: {
      ler(k) { try { return JSON.parse(local.getItem(k)); } catch (e) { return null; } },
      gravar(k, v) { try { if (v == null) local.removeItem(k); else local.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    },
  } : { chave: GC.CHAVE_COMUNICADOS });
})(window.GC = window.GC || {});
