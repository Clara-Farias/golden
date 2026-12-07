(function (GC) {
  // Jeito de usar o painel (docs/specs/2026-11-18-vila-dourada-jeito-de-usar-design.md): o que aparece e como.
  // A aparência (cores, fonte, logo) mora em js/personalizacao.js; aqui fica o uso: o modo de tela (mapa, cartões
  // ou lista), os módulos escolhidos, a leitura (letra, contraste, termos) e se a pessoa já passou pelo primeiro acesso.
  // Níveis, do mais geral ao mais pessoal (vence o último definido):
  //   fábrica → fábrica do nível de quem usa (o diretor de unidade abre na lista) → prefeitura (padrão de todos) →
  //   perfil de acesso (o papel) → pasta → pessoal.
  // O padrão de todos guarda só o que foge da fábrica. Os de perfil e de pasta guardam tudo o que foi salvo (senão
  // "mapa" na pasta não venceria "cartões" no perfil); "Apagar este padrão" volta a seguir o de cima. O pessoal guarda
  // só o que foge do que vale acima dele, e também o resumo por mensagem e quem preparou o jeito.

  // cartoes (de fábrica): o Início é o hub e o mapa abre numa gaveta ao lado (ou em tela cheia); mapa: abre direto
  // no mapa, como antes; lista: o Início como a lista "Hoje".
  GC.MODOS_USO = ['mapa', 'cartoes', 'lista'];
  // Leitura (fase 2): tamanho da letra, contraste reforçado e "Explicar os termos" (js/glossario.js).
  GC.LETRAS_USO = { normal: 1, grande: 1.15, maior: 1.3 };
  // Tamanho do painel inteiro (css/leitura.css, só em tela de computador): compacto = como o navegador em 90%.
  GC.ESCALAS_USO = { compacta: 0.9, normal: 1 };
  // detalhe: 'completo' (a tela inteira) ou 'resumido' (js/resumo-telas.js esconde os blocos de detalhe).
  GC.DETALHES_USO = ['completo', 'resumido'];
  // ronda: abrir o mapa na Ronda (js/ronda.js) quando há alerta esperando; só vale para a visão da cidade.
  // efeitos: os efeitos de vitrine (js/efeitos.js): 'completos' ou 'leves' (o painel de antes).
  GC.EFEITOS_USO = ['completos', 'leves'];
  GC.USO_FABRICA = { jeito: null, modo: 'cartoes', modulos: null, letra: 'normal', escala: 'compacta', contraste: 'normal', explicar: false, detalhe: 'completo', ronda: true, efeitos: 'completos' };
  // O que muda de fábrica por nível de quem usa (GC.nivelDe), abaixo de tudo o que foi guardado.
  // O diretor de unidade abre na lista "Hoje" (o jeito "Faço o que me passam").
  GC.USO_FABRICA_NIVEL = { unidade: { modo: 'lista', detalhe: 'resumido' } };
  GC.MAX_MODULOS_INICIO = 8;
  // Resumo do dia por mensagem (fase 3, simulado): canal, hora e dias.
  GC.CANAIS_RESUMO_USO = { email: 'E-mail', whatsapp: 'WhatsApp' };
  GC.NIVEIS_USO = ['prefeitura', 'perfil', 'pasta', 'pessoal'];

  const CAMPOS = ['jeito', 'modo', 'modulos', 'letra', 'escala', 'contraste', 'explicar', 'detalhe', 'ronda', 'efeitos'];
  const copia = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // Só o que é válido sobrevive (registro antigo, mão na URL, campo de outra versão).
  function limpo(v) {
    if (!v || typeof v !== 'object') return {};
    const o = {};
    if (typeof v.jeito === 'string' && v.jeito) o.jeito = v.jeito;
    if (GC.MODOS_USO.includes(v.modo)) o.modo = v.modo;
    if (Array.isArray(v.modulos)) o.modulos = [...new Set(v.modulos.filter((x) => typeof x === 'string'))].slice(0, GC.MAX_MODULOS_INICIO);
    if (v.letra in GC.LETRAS_USO) o.letra = v.letra;
    if (v.escala in GC.ESCALAS_USO) o.escala = v.escala;
    if (v.contraste === 'normal' || v.contraste === 'reforcado') o.contraste = v.contraste;
    if (typeof v.explicar === 'boolean') o.explicar = v.explicar;
    if (typeof v.ronda === 'boolean') o.ronda = v.ronda;
    if (GC.DETALHES_USO.includes(v.detalhe)) o.detalhe = v.detalhe;
    if (GC.EFEITOS_USO.includes(v.efeitos)) o.efeitos = v.efeitos;
    if (Number.isFinite(v.vistoEm)) o.vistoEm = v.vistoEm;
    return o;
  }
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  function limpoResumo(r) {
    if (!r || !GC.CANAIS_RESUMO_USO[r.canal]) return null;
    return { canal: r.canal, hora: HORA.test(r.hora) ? r.hora : '08:00', dias: r.dias === 'todos' ? 'todos' : 'uteis' };
  }
  // O pessoal leva também o resumo e quem preparou (nunca a senha, o e-mail ou o telefone: a mensagem é simulada).
  function limpoPessoal(v) {
    const o = limpo(v);
    if (!v || typeof v !== 'object') return o;
    const r = limpoResumo(v.resumo);
    if (r) o.resumo = r;
    if (v.preparadoPor && typeof v.preparadoPor.usuarioId === 'string') {
      o.preparadoPor = { usuarioId: v.preparadoPor.usuarioId, nome: String(v.preparadoPor.nome || ''), em: Number(v.preparadoPor.em) || 0 };
    }
    if (Number.isFinite(v.preparoVisto)) o.preparoVisto = v.preparoVisto;
    const b = limpoBlocos(v.blocos);
    if (b) o.blocos = b;
    const fm = limpoFormas(v.formas);
    if (fm) o.formas = fm;
    return o;
  }
  // Forma de cada tela de coleção (identidade v2, aplicacao-v2.md seção 6): { <tela>: 'cartoes' | 'lista' | 'tabela' | 'quadro' }.
  // Só o nível pessoal guarda: a escolha é por pessoa e por tela.
  GC.FORMAS_COLECAO = ['cartoes', 'lista', 'tabela', 'quadro'];
  function limpoFormas(x) {
    if (!x || typeof x !== 'object') return null;
    const o = {};
    Object.entries(x).forEach(([tela, forma]) => { if (/^[a-z-]{2,30}$/.test(tela) && GC.FORMAS_COLECAO.includes(forma)) o[tela] = forma; });
    return Object.keys(o).length ? o : null;
  }
  // Blocos que a pessoa quer ver mesmo no resumido: { <tela>: { <bloco>: true } }. Só o nível pessoal guarda; só
  // o que difere do resumido (o bloco à vista), então só vale true.
  function limpoBlocos(b) {
    if (!b || typeof b !== 'object') return null;
    const o = {};
    Object.entries(b).forEach(([tela, x]) => {
      if (!/^[a-z-]{2,30}$/.test(tela) || !x || typeof x !== 'object') return;
      const ids = Object.keys(x).filter((id) => /^[a-z0-9_-]{1,40}$/.test(id) && x[id] === true);
      if (ids.length) o[tela] = Object.fromEntries(ids.map((id) => [id, true]));
    });
    return Object.keys(o).length ? o : null;
  }
  // Travas do perfil de acesso (o papel): o que o perfil impõe por cima até do nível pessoal ("só resumido").
  // As travas válidas moram em js/permissoes.js (GC.limparTravas), junto do perfil.
  GC.travasDoPapel = (papel) => (papel && GC.limparTravas ? GC.limparTravas(papel.travas) : {});
  const normalizar = (o) => {
    const r = { prefeitura: {}, perfis: {}, pastas: {}, pessoas: {} };
    if (!o || typeof o !== 'object') return r;
    r.prefeitura = Object.assign(limpo(o.prefeitura), o.prefeitura && o.prefeitura.boasVindas === false ? { boasVindas: false } : {});
    delete r.prefeitura.vistoEm;
    ['perfis', 'pastas'].forEach((k) => Object.entries(o[k] || {}).forEach(([id, v]) => { const x = limpo(v); delete x.vistoEm; if (Object.keys(x).length) r[k][id] = x; }));
    Object.entries(o.pessoas || {}).forEach(([id, v]) => { const x = limpoPessoal(v); if (Object.keys(x).length) r.pessoas[id] = x; });
    return r;
  };
  const CHAVE_NIVEL = { perfil: 'perfis', pasta: 'pastas' };

  // O papel (perfil de acesso) de alguém: o do cadastro (js/usuarios.js) ou, sem ele, pelo perfil e nível.
  GC.papelDoUso = function (u) {
    if (!u) return null;
    const p = GC.papelDoUsuario ? GC.papelDoUsuario(u) : null;
    if (p) return p.id;
    if (u.papel) return u.papel;
    if (u.perfil === 'prefeito') return 'gestor_geral';
    if (u.perfil === 'setor') return GC.nivelDe && GC.nivelDe(u) === 'unidade' ? 'diretor_unidade' : 'secretario';
    return null;
  };

  GC.criarUsoPainel = function ({ armazenamento = null, agora = () => (GC.agora ? GC.agora() : Date.now()) } = {}) {
    let memoria = null;
    const ouvintes = new Set();
    const ler = () => normalizar(armazenamento ? armazenamento.ler() : copia(memoria));
    function gravar(o) {
      if (armazenamento) armazenamento.gravar(o); else memoria = copia(o);
      ouvintes.forEach((fn) => { try { fn(); } catch (e) { /* um ouvinte não derruba os outros */ } });
    }
    const nivelDe = (u) => (u && GC.nivelDe ? GC.nivelDe(u) : null);

    // O que vale acima de um nível. ate: 'perfil' (fábrica + prefeitura), 'pasta' (o mesmo), 'pessoal' (tudo).
    // papel e area vêm da pessoa (quando há) ou do que se passa (para a tela de padrões).
    function acima(ate, { u = null, papel = null, area = null } = {}, o = ler()) {
      const v = Object.assign({}, GC.USO_FABRICA);
      const origem = Object.fromEntries(CAMPOS.map((k) => [k, 'fabrica']));
      const camada = (c, nome) => CAMPOS.forEach((k) => { if (c && c[k] !== undefined) { v[k] = copia(c[k]); origem[k] = nome; } });
      camada(GC.USO_FABRICA_NIVEL[nivelDe(u)], 'fabrica');
      if (ate === 'prefeitura') return { v, origem };
      camada(o.prefeitura, 'prefeitura');
      if (ate === 'perfil' || ate === 'pasta') return { v, origem };
      const pp = papel || GC.papelDoUso(u);
      const aa = area || (u ? u.area : null);
      if (pp) camada(o.perfis[pp], 'perfil');
      if (aa) camada(o.pastas[aa], 'pasta');
      return { v, origem };
    }
    // Grava num padrão: o de todos, só o que foge da fábrica; o de perfil e o de pasta, tudo o que veio.
    function salvarPadrao(nivel, alvo, valor) {
      const o = ler();
      const { v: cima } = acima(nivel);
      const dado = limpo(valor);
      const novo = {};
      CAMPOS.forEach((k) => { if (dado[k] !== undefined && (nivel !== 'prefeitura' || !igual(dado[k], cima[k]))) novo[k] = dado[k]; });
      if (nivel === 'prefeitura') {
        if (valor && valor.boasVindas === false) novo.boasVindas = false;
        o.prefeitura = novo;
      } else if (CHAVE_NIVEL[nivel] && alvo) {
        if (Object.keys(novo).length) o[CHAVE_NIVEL[nivel]][alvo] = novo; else delete o[CHAVE_NIVEL[nivel]][alvo];
      } else return { ok: false, motivo: 'nivel' };
      gravar(o);
      return { ok: true };
    }

    const api = {
      // O jeito que vale para a pessoa e de onde vem cada campo. { forcarModo } (?jeito=) vale só na aba.
      vale(u, { forcarModo = null, papel = null } = {}) {
        const o = ler();
        const { v, origem } = acima('pessoal', { u, papel }, o);
        const p = u ? o.pessoas[u.id] : null;
        CAMPOS.forEach((k) => { if (p && p[k] !== undefined) { v[k] = copia(p[k]); origem[k] = 'pessoal'; } });
        if (GC.MODOS_USO.includes(forcarModo)) { v.modo = forcarModo; origem.modo = 'endereco'; }
        // A trava do perfil vence o nível pessoal (o pessoal derrubaria uma preferência).
        const pp = papel || GC.papelDoUso(u);
        const travas = GC.travasDoPapel(pp && GC.papelPorId ? GC.papelPorId(pp) : null);
        Object.entries(travas).forEach(([k, x]) => { v[k] = x; origem[k] = 'trava'; });
        return Object.assign(v, { origem, travas, blocos: p && p.blocos ? copia(p.blocos) : {}, formas: p && p.formas ? copia(p.formas) : {}, vistoEm: p && p.vistoEm ? p.vistoEm : null, resumo: p && p.resumo ? copia(p.resumo) : null, preparadoPor: p && p.preparadoPor ? copia(p.preparadoPor) : null, preparoVisto: p ? p.preparoVisto || null : null });
      },
      // O que vale num padrão, para a tela "Jeito de usar": o nível de cima mais o guardado nele.
      doPadrao(nivel, alvo) {
        const o = ler();
        const { v, origem } = acima(nivel);
        const g = nivel === 'prefeitura' ? o.prefeitura : CHAVE_NIVEL[nivel] ? o[CHAVE_NIVEL[nivel]][alvo] : null;
        CAMPOS.forEach((k) => { if (g && g[k] !== undefined) { v[k] = copia(g[k]); origem[k] = nivel; } });
        return Object.assign(v, { origem, guardado: !!g && Object.keys(g).some((k) => CAMPOS.includes(k)), boasVindas: o.prefeitura.boasVindas !== false });
      },
      salvarPadrao,
      limparPadrao(nivel, alvo) {
        const o = ler();
        if (nivel === 'prefeitura') o.prefeitura = o.prefeitura.boasVindas === false ? { boasVindas: false } : {};
        else if (CHAVE_NIVEL[nivel]) delete o[CHAVE_NIVEL[nivel]][alvo];
        gravar(o);
        return { ok: true };
      },
      // O que a pessoa guardou (só o nível pessoal), para o "Desfazer".
      pessoal: (u) => (u ? copia(ler().pessoas[u.id]) || null : null),
      // Guarda no nível pessoal só o que difere do nível de cima. visto: marca o primeiro acesso como feito.
      salvarPessoal(u, valor, { visto = true, preparadoPor = null } = {}) {
        if (!u || !u.id) return { ok: false, motivo: 'sem_usuario' };
        const o = ler();
        const { v: cima } = acima('pessoal', { u }, o);
        const novo = Object.assign({}, o.pessoas[u.id] || {});
        const dado = limpo(valor);
        CAMPOS.forEach((k) => {
          if (!(k in valor)) return;
          if (dado[k] === undefined || igual(dado[k], cima[k])) delete novo[k];
          else novo[k] = dado[k];
        });
        if (visto) novo.vistoEm = agora();
        // Preparado por outra pessoa: guarda quem e quando; a pessoa vê o aviso uma vez ao entrar.
        if (preparadoPor) { novo.preparadoPor = { usuarioId: preparadoPor.id, nome: preparadoPor.nome || '', em: agora() }; delete novo.preparoVisto; }
        if (Object.keys(novo).length) o.pessoas[u.id] = novo; else delete o.pessoas[u.id];
        gravar(o);
        return { ok: true };
      },
      // Liga (mostrar: true) ou volta a esconder um bloco da tela no resumido, só no nível pessoal.
      salvarBloco(u, tela, bloco, mostrar) {
        if (!u || !u.id) return { ok: false, motivo: 'sem_usuario' };
        const o = ler();
        const novo = Object.assign({}, o.pessoas[u.id] || {});
        const b = copia(novo.blocos) || {};
        b[tela] = Object.assign({}, b[tela]);
        if (mostrar) b[tela][bloco] = true; else delete b[tela][bloco];
        const x = limpoBlocos(b);
        if (x) novo.blocos = x; else delete novo.blocos;
        if (Object.keys(novo).length) o.pessoas[u.id] = novo; else delete o.pessoas[u.id];
        gravar(o);
        return { ok: true };
      },
      // Forma de uma tela de coleção (cartões, lista, tabela, quadro), só no nível pessoal. forma null volta ao padrão da tela.
      salvarForma(u, tela, forma) {
        if (!u || !u.id) return { ok: false, motivo: 'sem_usuario' };
        if (forma != null && !GC.FORMAS_COLECAO.includes(forma)) return { ok: false, motivo: 'forma' };
        const o = ler();
        const novo = Object.assign({}, o.pessoas[u.id] || {});
        const fm = Object.assign({}, novo.formas);
        if (forma) fm[tela] = forma; else delete fm[tela];
        const x = limpoFormas(fm);
        if (x) novo.formas = x; else delete novo.formas;
        if (Object.keys(novo).length) o.pessoas[u.id] = novo; else delete o.pessoas[u.id];
        gravar(o);
        return { ok: true };
      },
      // Resumo do dia por mensagem (simulado): { canal, hora, dias } ou null para parar.
      salvarResumo(u, resumo) {
        if (!u || !u.id) return { ok: false, motivo: 'sem_usuario' };
        const o = ler();
        const novo = Object.assign({}, o.pessoas[u.id] || {});
        const r = limpoResumo(resumo);
        if (resumo && !r) return { ok: false, motivo: 'canal' };
        if (r) novo.resumo = r; else delete novo.resumo;
        if (Object.keys(novo).length) o.pessoas[u.id] = novo; else delete o.pessoas[u.id];
        gravar(o);
        return { ok: true };
      },
      marcarPreparoVisto(u) {
        const o = ler();
        if (!u || !o.pessoas[u.id] || !o.pessoas[u.id].preparadoPor) return;
        o.pessoas[u.id].preparoVisto = agora();
        gravar(o);
      },
      // Volta a pessoa ao padrão (apaga o nível pessoal). manterVisto: o primeiro acesso não volta a abrir.
      // O resumo por mensagem é outra escolha: fica.
      limparPessoal(u, { manterVisto = false } = {}) {
        if (!u || !u.id) return { ok: false, motivo: 'sem_usuario' };
        const o = ler();
        const antes = o.pessoas[u.id] || {};
        const fica = {};
        if (manterVisto && antes.vistoEm) fica.vistoEm = antes.vistoEm;
        if (antes.resumo) fica.resumo = antes.resumo;
        if (Object.keys(fica).length) o.pessoas[u.id] = fica; else delete o.pessoas[u.id];
        gravar(o);
        return { ok: true };
      },
      // Devolve o nível pessoal a um retrato (o "Desfazer" do primeiro acesso).
      restaurarPessoal(u, retrato) {
        if (!u || !u.id) return;
        const o = ler();
        const x = limpoPessoal(retrato);
        if (Object.keys(x).length) o.pessoas[u.id] = x; else delete o.pessoas[u.id];
        gravar(o);
      },
      // Retrato do registro inteiro (o "Desfazer" dos padrões).
      retrato: () => copia(ler()),
      restaurar(r) { gravar(normalizar(r)); },
      // Atalho de antes (padrão de todos).
      salvarPrefeitura(valor) { return salvarPadrao('prefeitura', null, valor); },
      // O primeiro acesso abre sozinho só com login (a pessoa entrando de verdade) ou quando pedido
      // (?boasvindas=1, o menu ⋯, a caixa da tela de entrada). Na demonstração sem login, nunca sozinho.
      precisaBoasVindas(u, { login = false, forcar = false } = {}) {
        if (!u) return false;
        if (forcar) return true;
        const o = ler();
        if (o.prefeitura.boasVindas === false) return false;
        return !!login && !(o.pessoas[u.id] && o.pessoas[u.id].vistoEm);
      },
      recarregar() { ouvintes.forEach((fn) => fn()); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
    return api;
  };

  // Quem pode mudar o jeito de quem. acao: 'pessoa' (preparar para alguém, u = a pessoa), 'pasta' (alvo = área),
  // 'perfil' e 'prefeitura'. O nível pessoal de si mesmo é livre (não passa por aqui).
  GC.podeNoUso = function (acao, alvo, p = GC.perfil, autor = null) {
    if (!p) return false;
    const q = { perfil: p, usuario: autor || (GC.usuarioAtual ? GC.usuarioAtual() : null) };
    if (acao === 'pessoa') {
      const u = alvo;
      if (!u || (q.usuario && u.id === q.usuario.id) || u.ativo === false) return false;
      if (u.perfil !== 'prefeito' && u.perfil !== 'setor') return false; // o portal do servidor e o do cidadão têm outro jeito
      return !!GC.pode('uso.pessoa', { area: u.area || null }, q) && (!!u.area || GC.alcance('uso.pessoa', q) === 'cidade');
    }
    if (acao === 'pasta') return !!alvo && GC.pode('uso.pasta', { area: alvo }, q);
    if (acao === 'perfil') return GC.pode('uso.perfil', null, q);
    if (acao === 'prefeitura') return GC.pode('uso.prefeitura', null, q);
    return false;
  };

  // No navegador: um registro por cidade, guardado neste navegador; as abas se falam pelo evento storage.
  const temStorage = (() => { try { return typeof localStorage !== 'undefined' && !!localStorage; } catch (e) { return false; } })();
  if (temStorage && typeof window !== 'undefined' && window.addEventListener) {
    const CHAVE = `gc.uso.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_USO = CHAVE;
    GC.usoPainel = GC.criarUsoPainel({
      armazenamento: {
        ler() { try { return JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { return null; } },
        gravar(o) { try { localStorage.setItem(CHAVE, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } },
      },
    });
    window.addEventListener('storage', (e) => { if (e.key === CHAVE) GC.usoPainel.recarregar(); });
  } else GC.usoPainel = GC.criarUsoPainel();

  // Parâmetros da aba: ?jeito=cartoes|mapa|lista (só nesta aba, sem gravar) e ?boasvindas=1.
  const parametro = (k) => { try { return new URLSearchParams(window.location.search).get(k); } catch (e) { return null; } };
  GC.modoForcadoNaAba = () => { const j = parametro('jeito'); return GC.MODOS_USO.includes(j) ? j : null; };
  GC.boasVindasPedidas = () => parametro('boasvindas') === '1';

  // Atalhos para quem usa o painel agora.
  const usuario = () => (GC.usuarioAtual ? GC.usuarioAtual() : null);
  // Perfil que não abre o mapa (GC.perfilSemMapa, a assessoria de comunicação): o modo Mapa vira Cartões.
  GC.usoAtual = (u = usuario()) => {
    const v = GC.usoPainel.vale(u, { forcarModo: GC.modoForcadoNaAba(), papel: GC.perfil && GC.perfil.papel ? GC.perfil.papel : null });
    if (v.modo === 'mapa' && GC.perfilSemMapa && GC.perfilSemMapa(GC.perfil)) v.modo = 'cartoes';
    return v;
  };
  GC.modoDeUso = () => GC.usoAtual().modo;
  // Forma escolhida numa tela de coleção (plano, Central, gabinete…), senão o padrão da tela. Guardar: GC.guardarForma.
  GC.formaDaTela = (tela, padrao) => { const f = (GC.usoAtual().formas || {})[tela]; return GC.FORMAS_COLECAO.includes(f) ? f : padrao; };
  GC.guardarForma = (tela, forma) => GC.usoPainel.salvarForma(usuario(), tela, forma);
  // Para onde "voltar" (fechar uma tela, Esc): a casa do perfil, se ele tem; senão o Início nos modos sem mapa e o mapa no modo Mapa.
  GC.rotaDeCasa = () => {
    const casa = GC.casaDoPerfil ? GC.casaDoPerfil(GC.perfil) : null;
    if (casa) return { tela: casa };
    return GC.modoDeUso() !== 'mapa' ? { tela: 'inicio' } : { tela: 'painel' };
  };

  // ---- Leitura (fase 2) ----
  // Põe no <html> data-letra, data-contraste e data-explicar; o CSS (css/leitura.css) faz o resto.
  // A letra é um `zoom` nos contêineres de conteúdo (telas, gavetas, primeiro acesso), nunca no mapa.
  GC.aplicarLeitura = function (uso = GC.usoAtual()) {
    const h = typeof document !== 'undefined' ? document.documentElement : null;
    if (!h) return;
    h.dataset.letra = uso.letra || 'normal';
    h.dataset.escala = uso.escala || GC.USO_FABRICA.escala;
    h.dataset.contraste = uso.contraste || 'normal';
    if (uso.explicar) h.dataset.explicar = '1'; else delete h.dataset.explicar;
    // Modo resumido: o topo fica com um número só, o do botão Alertas (css/resumo-telas.css).
    // (A prévia do primeiro acesso passa só a leitura: sem `detalhe`, fica como está.)
    if ('detalhe' in uso) { if (uso.detalhe === 'resumido') h.dataset.detalhe = 'resumido'; else delete h.dataset.detalhe; }
    // Efeitos de vitrine (js/efeitos.js): completos ou leves; o pedido de menos movimento do sistema vence.
    if ('efeitos' in uso && GC.efeitos) GC.efeitos.aplicar(uso.efeitos);
  };
  // Escala de um elemento por causa da letra maior (o produto dos `zoom` dos ancestrais). Quem posiciona algo DENTRO
  // de um contêiner com zoom a partir de getBoundingClientRect (que vem na escala da tela) divide por ela.
  // Conta também o `zoom` do <html> (o tamanho do painel, GC.ESCALAS_USO).
  GC.escalaDe = function (el) {
    let z = 1;
    for (let x = el; x && x.nodeType === 1; x = x.parentElement) {
      const v = Number.parseFloat(getComputedStyle(x).zoom);
      if (v && v !== 1) z *= v;
    }
    return z;
  };

  // Escala do painel inteiro (o `zoom` do <html>, css/leitura.css). getBoundingClientRect, clientX/clientY e
  // innerWidth/innerHeight vêm em pixels da tela; para virar medida de CSS (left, top, width, translate), divida por ela.
  GC.escalaTela = function () {
    if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') return 1;
    const v = Number.parseFloat(getComputedStyle(document.documentElement).zoom);
    return v > 0 ? v : 1;
  };

  // ---- Sugestão da Maia pelo uso (fase 3) ----
  // Conta, só neste navegador, quantas vezes a pessoa abriu cada módulo na semana. Um módulo fora da tela inicial
  // aberto 5 vezes ou mais vira sugestão "Quer pôr na sua tela inicial?", no máximo uma por semana; "Agora não"
  // cala aquele módulo por 30 dias. Nunca vai para o registro compartilhado nem para a auditoria.
  const SEMANA = 7 * 86400000;
  GC.LIMIAR_SUGESTAO_USO = 5;
  GC.criarContagemUso = function ({ armazenamento = null, agora = () => (GC.agora ? GC.agora() : Date.now()) } = {}) {
    let memoria = null;
    const ler = () => { const x = armazenamento ? armazenamento.ler() : memoria; return x && typeof x === 'object' ? x : { inicio: 0, n: {}, dispensados: {}, sugeridoEm: 0 }; };
    const gravar = (x) => { if (armazenamento) armazenamento.gravar(x); else memoria = copia(x); };
    return {
      contar(id) {
        const x = ler();
        if (agora() - (x.inicio || 0) > SEMANA) { x.inicio = agora(); x.n = {}; }
        x.n[id] = (x.n[id] || 0) + 1;
        gravar(x);
        return x.n[id];
      },
      // O módulo a sugerir agora (ou null): fora dos escolhidos, perto do limiar, sem sugestão na semana.
      sugestao(escolhidos, disponiveis) {
        const x = ler();
        if (x.sugeridoEm && agora() - x.sugeridoEm < SEMANA) return null;
        const ok = Object.entries(x.n || {})
          .filter(([id, k]) => k >= GC.LIMIAR_SUGESTAO_USO && !escolhidos.includes(id) && disponiveis.includes(id) && !(x.dispensados[id] && agora() - x.dispensados[id] < 30 * 86400000))
          .sort((a, b) => b[1] - a[1]);
        return ok.length ? { id: ok[0][0], vezes: ok[0][1] } : null;
      },
      marcarSugerido() { const x = ler(); x.sugeridoEm = agora(); gravar(x); },
      dispensar(id) { const x = ler(); x.dispensados = x.dispensados || {}; x.dispensados[id] = agora(); gravar(x); },
    };
  };
})(window.GC = window.GC || {});
