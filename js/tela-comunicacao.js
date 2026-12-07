(function (GC) {
  // Tela Comunicação (#/comunicacao): a fila das publicações (com as pautas sugeridas pela Maia), o calendário do mês
  // e a ficha da publicação (#/comunicacao/pub/<id> ou #/comunicacao/nova[/<tipo>:<id>]), aberta numa folha por cima.
  // A ficha tem o texto-mãe e a versão de cada rede, o card (js/ia/cards.js), a conferência da Maia, a prévia por rede,
  // o histórico e, publicada, o resultado simulado. As ações passam por GC.agirNaComunicacao (aqui): permissão por
  // GC.podeNaComunicacao, auditoria comunicacao_* e "Desfazer" (publicar não tem: quem viu, viu; tirar do ar é Retirar).
  // Spec: docs/specs/2026-11-18-vila-dourada-comunicacao-design.md (fase 1).
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome, cls) => (GC.icone ? GC.icone(nome, cls) : `<i class="ti ti-${nome}${cls ? ` ${cls}` : ''}" aria-hidden="true"></i>`);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const DIA = 86400000;
  const num = (n) => Number(n || 0).toLocaleString('pt-BR');
  // "25 mil", "1,1 mil": para caber no cartão da fila (o número inteiro vai no title).
  const curto = (n) => Number(n || 0).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  const DATA_HORA = Object.freeze({ weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fmt = (ms, opc = DATA_HORA) => new Date(ms).toLocaleString('pt-BR', Object.assign({ timeZone: 'America/Sao_Paulo' }, opc)).replace(',', '');
  const isoBr = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
  const nomeUsuario = (id) => { const u = id && GC.buscarUsuario ? GC.buscarUsuario(id) : null; return u ? u.nome : id ? 'Alguém da assessoria' : ''; };
  const nomeArea = (id) => ((GC.data.areas || []).find((a) => a.id === id) || { nome: '' }).nome;
  const COLUNAS = [
    ['rascunho', 'Rascunho', 'pencil'], ['revisao', 'Em revisão', 'eye'], ['aprovado', 'Aprovadas', 'circle-check'],
    ['agendado', 'Agendadas', 'calendar-time'], ['publicado', 'Publicadas', 'speakerphone', 'Publicadas nos últimos 7 dias'],
  ];
  const PAUTAS_VISIVEIS = 3;
  const ACAO_AUDITORIA = {
    criar: 'comunicacao_criar', editar: 'comunicacao_editar', enviarRevisao: 'comunicacao_revisao', devolver: 'comunicacao_devolver',
    aprovar: 'comunicacao_aprovar', ciente: 'comunicacao_ciente', agendar: 'comunicacao_agendar', desagendar: 'comunicacao_desagendar',
    publicarAgora: 'comunicacao_publicar', retirar: 'comunicacao_retirar', cancelar: 'comunicacao_cancelar', duplicar: 'comunicacao_criar',
  };
  const PERMISSAO = { criar: 'escrever', editar: 'editar', enviarRevisao: 'enviar', devolver: 'devolver', aprovar: 'aprovar', ciente: 'ciente', agendar: 'agendar', desagendar: 'desagendar', publicarAgora: 'publicar', retirar: 'retirar', cancelar: 'cancelar', duplicar: 'duplicar' };

  // cb: { ir(rota), rota(), aberta(), comDesfazer(fn, opcoes), store }.
  GC.criarTelaComunicacao = function (el, cb) {
    const reg = () => GC.comunicacao;
    let rota = { tela: 'comunicacao', vista: 'fila' };
    let ed = null; // a publicação em edição: { id, pauta, titulo, redes, texto, porRede, card, utilidadePublica }
    let sujo = false;
    let aba = 'mae';
    let painelAcao = null; // 'agendar' | 'devolver' | 'retirar' | 'cancelar'
    let msg = '';
    let chaveFicha = null;
    // Fase 2: filtros e rascunhos das respostas às menções e o formulário "Sugerir pauta" (sobrevivem ao redesenho).
    const filtroMen = { rede: '', tema: '', sent: '', pede: false };
    const respostas = {}; // mencaoId → rascunho da resposta (aberto)
    const sugestao = { titulo: '', texto: '' };
    let todasPautas = false;
    let rascArte = null; // o padrão da arte em edição na configuração (só salva no "Salvar padrão")
    let msgArte = '';
    let msgRegras = '';
    // Tudo de onde as pautas saem (gabinetes ativos e sugestões das secretarias além da store).
    const fontesPauta = () => ({ store: cb.store, gabinetes: cb.gabinetes ? cb.gabinetes() : [], sugestoes: reg().sugestoes ? reg().sugestoes() : [] });
    // A folha da ficha mora no body: dentro do #sobre (rolagem e filtro de vidro) o position: fixed fica recortado.
    const camada = document.createElement('div');
    camada.className = 'com-camada';
    document.body.appendChild(camada);
    const $q = (sel) => camada.querySelector(sel) || el.querySelector(sel);
    // Saiu da tela (outra rota): a folha some junto.
    window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/comunicacao')) camada.innerHTML = ''; });

    // A arte (js/comunicacao-arte.js) é opcional: sem ela (página antiga em cache), a ficha, as pautas e a fila
    // continuam funcionando, só sem as escolhas de arte.
    const temArte = () => !!(GC.normalizarArte && GC.artePadrao && GC.ESTILOS_ARTE && GC.FONTES_ARTE && GC.FUNDOS_ARTE_FABRICA);
    const eu = () => (GC.usuarioAtual ? GC.usuarioAtual() : null);
    const quem = () => { const u = eu(); return { id: u ? u.id : null, nome: u ? u.nome : 'Assessoria' }; };
    const pode = (acao, p) => GC.podeNaComunicacao(acao, p);
    const areasPasta = () => (GC.areasDoPerfil ? GC.areasDoPerfil() : null);
    const agora = () => (GC.agora ? GC.agora() : Date.now());
    const posts = () => reg().lista().filter((p) => pode('ver', p));
    const config = () => reg().config();
    const conferir = (p) => GC.conferirPost(p, { agora: agora(), config: config() });

    // ---- ações ----
    function agir(acao, id, dados = {}) {
      const r0 = reg();
      const post = id ? r0.buscar(id) : null;
      if (acao !== 'criar' && !post) return { ok: false, motivo: 'nao_encontrada' };
      if (!pode(PERMISSAO[acao], post)) return { ok: false, motivo: 'permissao' };
      // Publicar e retirar pedem confirmação antes (GC.ACOES_CRITICAS em js/desfazer.js).
      const critica = acao === 'publicarAgora' ? 'comunicacao.publicar' : acao === 'retirar' ? 'comunicacao.retirar' : null;
      if (critica && !dados.confirmado && GC.confirmar && GC.confirmacaoDe) {
        const txt = GC.confirmacaoDe(critica, post, dados);
        if (txt) {
          GC.confirmar(Object.assign({ focoCancelar: true }, txt)).then((sim) => { if (sim) { const r = agir(acao, id, Object.assign({}, dados, { confirmado: true })); depois(r); } });
          return { ok: false, motivo: 'confirmar' };
        }
      }
      const q = quem();
      const executar = () => {
        let x;
        if (acao === 'criar') x = r0.criar(dados, q);
        else if (acao === 'editar') x = r0.editar(id, dados, q);
        else if (acao === 'devolver' || acao === 'retirar' || acao === 'cancelar') x = r0[acao](id, dados.texto, q);
        else if (acao === 'agendar') x = r0.agendar(id, dados.em, q);
        else if (acao === 'ciente') x = r0.ciente(id, dados.checagem, q);
        else x = r0[acao](id, q);
        if (x && x.ok && x.mudou !== false) {
          const p = x.post || post;
          const detalhe = [acao === 'agendar' ? `para ${fmt(dados.em)}` : '', dados.texto || '', dados.checagem || '', x.voltouRevisao ? 'voltou para revisão' : ''].filter(Boolean).join(' · ');
          if (GC.auditar) GC.auditar(ACAO_AUDITORIA[acao], { alvo: p.titulo, areaAlvo: p.pauta ? p.pauta.area : null, detalhe, ref: { tipo: 'post', id: p.id } });
        }
        return x;
      };
      const rotulo = `${(GC.ACOES_AUDITORIA[ACAO_AUDITORIA[acao]] || { nome: 'Comunicação' }).nome}: ${post ? post.titulo : dados.titulo || ''}`;
      return acao === 'publicarAgora' ? executar() : cb.comDesfazer(executar, { rotulo });
    }
    GC.agirNaComunicacao = agir;
    // Responder menção e sugerir pauta: fora do fluxo da publicação (não tocam num post).
    function agirFase2(acao, dados) {
      const r0 = reg();
      const q = quem();
      if (acao === 'responder') {
        if (!pode('responder')) return { ok: false, motivo: 'permissao' };
        return cb.comDesfazer(() => {
          const x = r0.responder(dados.mencaoId, dados.texto, q);
          if (x.ok && GC.auditar) GC.auditar('comunicacao_responder', { alvo: dados.alvo || 'Menção nas redes', detalhe: x.resposta.texto.slice(0, 120) });
          return x;
        }, { rotulo: `${GC.ACOES_AUDITORIA.comunicacao_responder.nome}: ${dados.alvo || ''}` });
      }
      if (acao === 'sugerir') {
        if (!pode('sugerir', { area: dados.area })) return { ok: false, motivo: 'permissao' };
        return cb.comDesfazer(() => {
          const x = r0.sugerir(dados, Object.assign({}, q));
          if (x.ok && GC.auditar) GC.auditar('comunicacao_sugerir', { alvo: x.sugestao.titulo, areaAlvo: dados.area, detalhe: x.sugestao.texto.slice(0, 120) });
          return x;
        }, { rotulo: `${GC.ACOES_AUDITORIA.comunicacao_sugerir.nome}: ${dados.titulo || ''}` });
      }
      return { ok: false, motivo: 'estado' };
    }
    GC.agirNaComunicacaoFase2 = agirFase2;

    function depois(r) {
      if (r && r.ok) { msg = ''; painelAcao = null; }
      else if (r && r.motivo && r.motivo !== 'confirmar') msg = GC.ERROS_COMUNICACAO[r.motivo] || 'Não deu certo.';
      desenhar();
    }

    // ---- edição ----
    const pautaDaChave = (chave) => (GC.pautaPorChave ? GC.pautaPorChave(chave, Object.assign(fontesPauta(), { areas: areasPasta() })) : null);
    function novoRascunho(chave, dia) {
      const pauta = chave && chave !== 'avulsa' ? pautaDaChave(chave) : null;
      const base = { id: null, pauta: pauta ? { tipo: pauta.tipo, id: pauta.id, nome: pauta.nome, area: pauta.area, bairroId: pauta.bairroId, numeros: pauta.numeros } : { tipo: 'avulsa', id: null, nome: '', area: null, bairroId: null, numeros: null }, titulo: pauta ? pauta.nome : '', redes: ['facebook'], texto: '', porRede: {}, card: null, utilidadePublica: null, dia: dia || null };
      if (pauta) {
        const t = GC.textosPost(pauta);
        base.texto = t.texto;
        base.porRede = t.porRede;
        base.redes = pauta.card ? ['instagram', 'facebook', 'x', 'whatsapp'] : ['facebook', 'x', 'whatsapp'];
        if (pauta.card) { base.card = Object.assign({}, pauta.card, temArte() ? { arte: GC.artePadrao() } : {}); base.card.alt = GC.altDoCard(cardDe(base.card)); base.altAuto = true; }
      }
      else if (temArte()) { base.card = { modelo: 'livre', alvo: '', arte: GC.artePadrao(), alt: '' }; base.altAuto = true; }
      return base;
    }
    const doPost = (p) => ({ id: p.id, pauta: p.pauta, titulo: p.titulo, redes: p.redes.slice(), texto: p.texto, porRede: Object.assign({}, p.porRede), card: p.card ? Object.assign({}, p.card, { arte: Object.assign({}, p.card.arte || {}) }) : null, utilidadePublica: p.utilidadePublica || null, altAuto: false });
    const comTitulo = (c) => (c && c.modelo === 'livre' && !(c.arte && c.arte.titulo) && ed && ed.titulo ? Object.assign({}, c, { arte: Object.assign({}, c.arte, { titulo: ed.titulo }) }) : c);
    const cardDe = (c0) => { const c = comTitulo(c0); try { return c && GC.cardMaia ? GC.cardMaia({ modelo: c.modelo, alvo: c.alvo, arte: c.arte }) : null; } catch (e) { return null; } };
    // O que se salva (as versões iguais ao texto-mãe saem).
    const dadosDe = (e) => ({ titulo: e.titulo, pauta: e.pauta, redes: e.redes, texto: e.texto, porRede: Object.fromEntries(Object.entries(e.porRede).filter(([r, t]) => e.redes.includes(r) && t && t !== e.texto)), card: comTitulo(e.card), utilidadePublica: e.utilidadePublica, origem: { tipo: e.pauta && e.pauta.tipo !== 'avulsa' ? 'maia' : 'painel' } });
    // A publicação como ficaria (para conferir e para a prévia), com os dados guardados de quem já existe.
    const comoFica = () => Object.assign({}, ed.id ? reg().buscar(ed.id) : { estado: 'rascunho', cientes: [] }, dadosDe(ed), { agendadoPara: ed.id ? (reg().buscar(ed.id) || {}).agendadoPara : null });
    const editavel = () => (ed.id ? pode('editar', reg().buscar(ed.id)) : pode('escrever'));

    // Salva o que mudou (antes de qualquer gesto da barra). Devolve o id ou null.
    function salvar() {
      if (!ed.id) {
        const r = agir('criar', null, dadosDe(ed));
        if (!r.ok) { depois(r); return null; }
        ed.id = r.post.id;
        sujo = false;
        chaveFicha = `pub:${ed.id}`;
        cb.ir({ tela: 'comunicacao', pub: ed.id });
        return ed.id;
      }
      if (sujo) {
        const r = agir('editar', ed.id, dadosDe(ed));
        if (!r.ok) { depois(r); return null; }
        if (r.voltouRevisao) msg = 'O texto mudou depois da aprovação: a publicação voltou para revisão.';
        sujo = false;
      }
      return ed.id;
    }

    // ---- desenho: fila ----
    function cartao(p) {
      const conf = GC.POST_EDITAVEL(p) ? GC.pendenciasPost(p, conferir(p)) : { bloqueios: [], avisos: [] };
      const nConf = conf.bloqueios.length + conf.avisos.length;
      const quando = p.estado === 'agendado' ? `Sai ${fmt(p.agendadoPara)}` : p.estado === 'publicado' ? `Publicada ${fmt(p.publicadoEm)}` : p.estado === 'retirado' ? 'Retirada das redes' : 'Sem data';
      const res = ['publicado', 'retirado'].includes(p.estado) ? GC.resultadoTotalPost(p, agora()) : null;
      return `<li><button type="button" class="com-cartao est-${p.estado}" data-com-abrir="${esc(p.id)}">
        <span class="com-cartao-tit">${esc(p.titulo)}</span>
        <span class="com-redes">${p.redes.map((r) => `<span class="com-rede r-${r}">${esc((GC.redeComunicacao(r) || {}).curto || r)}</span>`).join('')}</span>
        <span class="com-cartao-meta">${ic(p.estado === 'agendado' ? 'calendar-time' : 'clock')} ${esc(quando)}</span>
        <span class="com-cartao-meta">${ic('user')} ${esc(nomeUsuario(p.autorId))}${p.pauta && p.pauta.area ? ` · ${esc(nomeArea(p.pauta.area))}` : ''}</span>
        ${nConf ? `<span class="com-conf-n${conf.bloqueios.length ? ' bloq' : ''}">${ic(conf.bloqueios.length ? 'ban' : 'alert-circle')} ${conf.bloqueios.length ? plural(conf.bloqueios.length, 'bloqueio', 'bloqueios') : plural(conf.avisos.length, 'aviso', 'avisos')}</span>` : ''}
        ${res ? `<span class="com-alcance" title="${num(res.alcance)} pessoas alcançadas · ${num(res.interacoes)} interações">${ic('chart-bar')} <b>${curto(res.alcance)}</b> alcançadas · ${curto(res.interacoes)} interações</span>` : ''}
      </button></li>`;
    }

    function htmlFila() {
      const lista = posts().filter((p) => !rota.rede || p.redes.includes(rota.rede));
      const t = agora();
      const u = eu();
      const esperam = lista.filter((p) => pode('aprovar', p));
      const escrever = pode('escrever');
      const pautas = escrever ? GC.pautasComunicacao(Object.assign(fontesPauta(), { agora: t, areas: areasPasta(), posts: reg().lista(), dispensadas: reg().dispensadas(u ? u.id : null) })) : [];
      const pasta = (areasPasta() || [])[0] || null;
      const podeSugerir = !!pasta && pode('sugerir', { area: pasta });
      const minhas = podeSugerir ? reg().sugestoes().filter((x) => x.area === pasta).slice(-5).reverse() : [];
      const daColuna = (c) => lista.filter((p) => (c === 'publicado' ? (p.estado === 'publicado' || p.estado === 'retirado') && (p.publicadoEm || 0) >= t - 7 * DIA : p.estado === c))
        .sort((a, b) => (c === 'agendado' ? a.agendadoPara - b.agendadoPara : (b.publicadoEm || b.historico[b.historico.length - 1].t) - (a.publicadoEm || a.historico[a.historico.length - 1].t)));
      const chips = `<div class="com-chips" role="group" aria-label="Rede">${[['', 'Todas as redes'], ...GC.REDES_COMUNICACAO.map((r) => [r.id, r.curto])].map(([id, nome]) => `<button type="button" class="com-chip${(rota.rede || '') === id ? ' ativo' : ''}" data-com-rede="${id}" aria-pressed="${(rota.rede || '') === id}">${esc(nome)}</button>`).join('')}</div>`;
      // Comentários que pedem resposta (as menções saíram das abas: chegam por aqui).
      const pedemResp = pode('mencoes') && GC.mencoesComunicacao
        ? GC.mencoesComunicacao({ agora: t, posts: reg().lista(), respostas: reg().respostas() }).filter((m) => m.t >= t - 7 * DIA && m.pedeResposta && !m.resposta).length : 0;
      const pautasVer = todasPautas ? pautas : pautas.slice(0, PAUTAS_VISIVEIS);
      return `
        ${esperam.length || pedemResp ? `<section class="com-esperam" aria-label="Esperam você"><h3>${ic('eye-check')} Esperam você</h3>
          <ul>${esperam.map((p) => `<li><button type="button" class="com-link" data-com-abrir="${esc(p.id)}">${esc(p.titulo)}</button> <small>aprovar · de ${esc(nomeUsuario(p.autorId))}</small></li>`).join('')}
            ${pedemResp ? `<li><button type="button" class="com-link" data-com-vista="mencoes">${plural(pedemResp, 'comentário pede', 'comentários pedem')} resposta</button> <small>nas redes, últimos 7 dias</small></li>` : ''}</ul></section>` : ''}
        ${pautas.length ? `<section class="com-pautas" aria-label="Pautas sugeridas">
          <h3><span class="maia-rosto pequeno" aria-hidden="true"></span> Pautas sugeridas pela Maia <span class="com-n">${pautas.length}</span>
            ${pautas.length > PAUTAS_VISIVEIS ? `<button type="button" class="com-link com-pautas-mais" data-com-pautas-todas aria-expanded="${todasPautas}">${todasPautas ? 'Mostrar menos' : `Ver mais ${pautas.length - PAUTAS_VISIVEIS}`}</button>` : ''}</h3>
          <ul class="com-pautas-lista">${pautasVer.map((p) => `<li class="com-pauta t-${p.tipo}">
            <span class="com-pauta-tipo">${ic(GC.TIPOS_PAUTA[p.tipo].icone)} ${esc(GC.TIPOS_PAUTA[p.tipo].nome)}</span>
            <b>${esc(p.titulo)}</b><p>${esc(p.motivo)}</p>
            <span class="com-pauta-acoes"><button type="button" class="btn-primario" data-com-pauta="${esc(GC.chavePauta(p))}">${ic('pencil')} Escrever publicação</button>
            <button type="button" class="btn-sec" data-com-dispensar="${esc(GC.chavePauta(p))}">Dispensar</button></span></li>`).join('')}</ul></section>` : ''}
        ${podeSugerir ? `<section class="com-sugerir" aria-label="Sugerir pauta">
          <h3>${ic('bulb')} Sugerir pauta à assessoria de comunicação</h3>
          <p class="com-nota">Algo da ${esc(nomeArea(pasta))} que vale divulgar? A assessoria recebe a sugestão nas pautas e decide se publica.</p>
          <label class="com-campo"><span>Assunto</span><input type="text" data-com-sug="titulo" maxlength="${GC.LIMITES_POST.titulo}" value="${esc(sugestao.titulo)}" placeholder="Ex.: Mutirão de vacinação no sábado"></label>
          <label class="com-campo"><span>O que aconteceu ou vai acontecer</span><textarea data-com-sug="texto" rows="3" maxlength="${GC.LIMITES_POST.nota}">${esc(sugestao.texto)}</textarea></label>
          <div class="com-botoes"><button type="button" class="btn-primario" data-com-sugerir>${ic('send')} Enviar sugestão</button>${msg && !ed ? `<span class="com-msg" role="alert">${esc(msg)}</span>` : ''}</div>
          ${minhas.length ? `<ul class="com-sug-lista">${minhas.map((x) => `<li><b>${esc(x.titulo)}</b> <small>${x.usadaEm ? 'virou publicação' : 'com a assessoria'} · ${esc(fmt(x.em, { day: '2-digit', month: '2-digit' }))}</small></li>`).join('')}</ul>` : ''}
        </section>` : ''}
        ${chips}
        ${rota.sit ? `<p class="com-filtro-sit">Só: <b>${esc(GC.ESTADOS_POST[rota.sit] || rota.sit)}</b> <button type="button" class="com-link" data-com-rede="">Ver todas</button></p>` : ''}
        <div class="com-colunas">${COLUNAS.filter(([c]) => !rota.sit || c === rota.sit).map(([c, nome, icone, dica]) => {
          const l = daColuna(c);
          return `<details class="com-coluna c-${c}" open><summary><h3${dica ? ` title="${esc(dica)}"` : ''}>${ic(icone)} ${esc(nome)} <span class="com-n">${l.length}</span></h3></summary>
            ${l.length ? `<ul class="com-lista">${l.map(cartao).join('')}</ul>` : '<p class="com-vazio">Nenhuma publicação nesta etapa.</p>'}</details>`;
        }).join('')}</div>`;
    }

    // ---- desenho: menções (fase 2) ----
    function htmlMencoes() {
      const t = agora();
      const todas = GC.mencoesComunicacao({ agora: t, posts: reg().lista(), respostas: reg().respostas() });
      const placar = GC.placarMencoes(todas, t);
      const daSemana = todas.filter((m) => m.t >= t - 7 * DIA);
      const lista = daSemana.filter((m) => (!filtroMen.rede || m.rede === filtroMen.rede) && (!filtroMen.tema || m.tema === filtroMen.tema)
        && (!filtroMen.sent || m.sentimento === filtroMen.sent) && (!filtroMen.pede || (m.pedeResposta && !m.resposta)));
      const podeResp = pode('responder');
      const chip = (grupo, valor, rotulo, n) => { const ativo = String(filtroMen[grupo]) === String(valor); return `<button type="button" class="com-chip${ativo ? ' ativo' : ''}" data-com-men="${grupo}" data-valor="${esc(valor)}" aria-pressed="${ativo}">${esc(rotulo)}${n != null ? ` <b>${n}</b>` : ''}</button>`; };
      const conta = (f) => daSemana.filter(f).length;
      const dif = placar.negativasPct - placar.negativasAntesPct;
      const item = (m) => {
        const post = m.postId ? reg().buscar(m.postId) : null;
        const link = GC.linkPedidoDaMencao(m);
        const rasc = respostas[m.id];
        return `<li class="com-men s-${m.sentimento}">
          <header><span class="com-rede">${esc((GC.redeComunicacao(m.rede) || {}).curto || m.rede)}</span> <b>${esc(m.autor)}</b>
            <small>${esc(fmt(m.t, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</small>
            <span class="com-sent s-${m.sentimento}">${esc(GC.SENTIMENTOS[m.sentimento])}</span><span class="com-men-tema">${esc(m.temaNome)}</span></header>
          <p>${esc(m.texto)}</p>
          ${post ? `<p class="com-nota">Comentário em <button type="button" class="com-link" data-com-abrir="${esc(post.id)}">${esc(post.titulo)}</button></p>` : ''}
          ${m.resposta ? `<p class="com-men-resp">${ic('message-reply')} <b>${esc(m.resposta.porNome || 'Assessoria')}</b> respondeu: ${esc(m.resposta.texto)}</p>`
            : podeResp ? `${rasc != null ? `<label class="com-campo"><span>Resposta (sai em nome da Prefeitura)</span><textarea rows="3" data-com-resp="${esc(m.id)}" maxlength="${GC.LIMITES_POST.resposta}">${esc(rasc)}</textarea></label>` : ''}
              <div class="com-botoes">${rasc == null ? `<button type="button" class="btn-sec" data-com-sug-resp="${esc(m.id)}">${ic('sparkles')} Sugerir resposta</button>` : `<button type="button" class="btn-primario" data-com-responder="${esc(m.id)}">${ic('send')} Responder</button><button type="button" class="btn-sec" data-com-resp-fecha="${esc(m.id)}">Cancelar</button>`}
              ${link ? `<a class="btn-sec com-abrir-pedido" href="${esc(link)}" target="_blank" rel="noopener">${ic('map-pin-plus')} Abrir pedido</a>` : ''}
              ${m.pedeResposta ? '<small class="com-pede">pede resposta</small>' : ''}</div>` : ''}
        </li>`;
      };
      return `<div class="com-placar">
          <div class="com-kpi"><small>Menções em 7 dias</small><b>${placar.semana}</b><span>${placar.antes} na semana anterior</span></div>
          <div class="com-kpi${placar.negativasPct > placar.negativasAntesPct ? ' ruim' : ''}"><small>Negativas</small><b>${placar.negativasPct}%</b><span>${dif === 0 ? 'igual à semana anterior' : `${dif > 0 ? '+' : ''}${dif} p.p. na semana`}</span></div>
          <div class="com-kpi"><small>Pedem resposta</small><b>${placar.pedemResposta}</b><span>sem resposta ainda</span></div>
          <div class="com-kpi"><small>Temas que sobem</small><span class="com-sobem">${placar.temasSobem.slice(0, 3).map((x) => `${esc(x.nome)} (${x.antes} → ${x.n})`).join('<br>') || 'nenhum'}</span></div>
        </div>
        <p class="com-nota">${ic('info-circle')} Menções de demonstração, só nas contas da Prefeitura. O sentimento sai de uma regra de palavras. A Maia sugere a resposta; só sai quando alguém clica "Responder".</p>
        <div class="com-chips" role="group" aria-label="Filtros">${chip('pede', true, 'Pedem resposta', conta((m) => m.pedeResposta && !m.resposta))}
          ${['negativo', 'neutro', 'positivo'].map((x) => chip('sent', x, GC.SENTIMENTOS[x], conta((m) => m.sentimento === x))).join('')}
          ${GC.REDES_COMUNICACAO.map((r) => chip('rede', r.id, r.curto, conta((m) => m.rede === r.id))).join('')}
          ${Object.entries(GC.TEMAS_MENCAO).map(([id, x]) => chip('tema', id, x.nome, conta((m) => m.tema === id))).join('')}
          ${filtroMen.rede || filtroMen.tema || filtroMen.sent || filtroMen.pede ? '<button type="button" class="com-link" data-com-men-limpar>Limpar filtros</button>' : ''}</div>
        ${lista.length ? `<ul class="com-mencoes">${lista.map(item).join('')}</ul>` : filtroMen.rede || filtroMen.tema || filtroMen.sent || filtroMen.pede
          ? `<div class="au-vazio"><p>${ic('filter-off')} Nenhuma menção com esses filtros.</p><p class="au-vazio-dica">Tire um filtro ou veja todas as menções dos últimos 14 dias.</p><button type="button" class="btn-sec" data-com-men-limpar>${ic('x')} Limpar filtros</button></div>`
          : '<p class="com-vazio">Nenhuma menção nos últimos 14 dias.</p>'}`;
    }

    // ---- desenho: calendário ----
    function htmlCalendario() {
      const hoje = isoBr(agora());
      const mes = rota.mes || hoje.slice(0, 7);
      const [ano, m] = [+mes.slice(0, 4), +mes.slice(5, 7)];
      const primeiro = new Date(Date.UTC(ano, m - 1, 1));
      const diasNoMes = new Date(Date.UTC(ano, m, 0)).getUTCDate();
      const vazio = primeiro.getUTCDay();
      const mesMais = (k) => { const d = new Date(Date.UTC(ano, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };
      const nomeMes0 = primeiro.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      const nomeMes = nomeMes0.charAt(0).toUpperCase() + nomeMes0.slice(1); // "Novembro de 2026", não "De"
      const lista = posts();
      const doDia = (iso) => lista.filter((p) => (p.estado === 'agendado' && isoBr(p.agendadoPara) === iso) || (['publicado', 'retirado'].includes(p.estado) && isoBr(p.publicadoEm) === iso));
      const entregas = GC.entregas ? GC.entregas.lista({ de: `${mes}-01`, ate: `${mes}-31` }).filter((e) => ['entregue', 'no_prazo'].includes(e.situacao) && (!areasPasta() || areasPasta().includes(e.area))) : [];
      const inaug = GC.registroEntregas ? GC.registroEntregas.inauguracoes() : [];
      const temporadas = GC.sazonal ? GC.sazonal.temporadas().filter((t) => t.inicio === m - 1) : [];
      const eleitoral = GC.periodoEleitoral(config());
      const datas = (iso) => [
        ...entregas.filter((e) => e.dataAtual === iso).map((e) => ({ icone: e.situacao === 'entregue' ? 'circle-check' : 'package', texto: `${e.titulo}${e.situacao === 'entregue' ? ' (entregue)' : ''}` })),
        ...inaug.filter((x) => x.dia === iso).map((x) => ({ icone: 'building-community', texto: `Inauguração às ${x.hora}` })),
        ...(iso.endsWith('-01') ? temporadas.map((t) => ({ icone: 'calendar-month', texto: `Começa: ${t.nome}` })) : []),
      ];
      const escrever = pode('escrever');
      const celulas = [];
      for (let i = 0; i < vazio; i++) celulas.push('<li class="com-dia fora" aria-hidden="true"></li>');
      for (let d = 1; d <= diasNoMes; d++) {
        const iso = `${mes}-${String(d).padStart(2, '0')}`;
        const ps = doDia(iso);
        const ds = datas(iso);
        const elei = GC.noPeriodoEleitoral(iso, config());
        const podeNova = escrever && iso >= hoje;
        celulas.push(`<li class="com-dia${iso === hoje ? ' hoje' : ''}${elei ? ' eleitoral' : ''}${ps.length || ds.length ? '' : ' livre'}">
          <span class="com-dia-n">${d}</span>
          ${ps.map((p) => `<button type="button" class="com-dia-post est-${p.estado}" data-com-abrir="${esc(p.id)}" title="${esc(p.titulo)}">${esc(p.estado === 'agendado' ? fmt(p.agendadoPara, { hour: '2-digit', minute: '2-digit' }) : 'Saiu')} · ${esc(p.titulo)}</button>`).join('')}
          ${ds.map((x) => `<span class="com-dia-data">${ic(x.icone)} ${esc(x.texto)}</span>`).join('')}
          ${podeNova ? `<button type="button" class="com-dia-nova" data-com-nova-dia="${iso}" aria-label="Nova publicação em ${d}/${m}">${ic('plus')}</button>` : ''}
        </li>`);
      }
      return `<div class="com-cal-topo">
          <button type="button" class="btn-sec" data-com-mes="${mesMais(-1)}" aria-label="Mês anterior">${ic('chevron-left')}</button>
          <h3>${esc(nomeMes)}</h3>
          <button type="button" class="btn-sec" data-com-mes="${mesMais(1)}" aria-label="Próximo mês">${ic('chevron-right')}</button>
        </div>
        <p class="com-legenda"><span class="com-leg post">Publicação</span><span class="com-leg data">Data que pede comunicação</span>${eleitoral ? `<span class="com-leg elei">Período eleitoral (${esc(eleitoral.de.split('-').reverse().join('/'))} a ${esc(eleitoral.ate.split('-').reverse().join('/'))})</span>` : ''}</p>
        <ol class="com-cal" aria-label="${esc(nomeMes)}">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((x) => `<li class="com-sem" aria-hidden="true">${x}</li>`).join('')}${celulas.join('')}</ol>`;
    }

    // ---- desenho: ficha ----
    function htmlConferencia() {
      const p = comoFica();
      const conf = conferir(p);
      const cientes = new Set((p.cientes || []).map((c) => c.checagem));
      const podeCiente = !!ed.id && pode('ciente', reg().buscar(ed.id));
      const bloq = conf.filter((c) => c.nivel === 'bloqueio');
      const av = conf.filter((c) => c.nivel === 'aviso');
      const item = (c) => `<li class="com-chk ${c.nivel}${cientes.has(c.id) ? ' ciente' : ''}">
        ${ic(c.nivel === 'bloqueio' ? 'ban' : cientes.has(c.id) ? 'eye-check' : 'alert-circle')}
        <span>${esc(c.texto)}${c.trecho ? ` <q>${esc(c.trecho)}</q>` : ''}</span>
        ${c.nivel === 'aviso' && !cientes.has(c.id) && podeCiente && !sujo ? `<button type="button" class="btn-sec" data-com-ciente="${esc(c.id)}">Estou ciente</button>` : ''}
        ${c.nivel === 'aviso' && cientes.has(c.id) ? '<small>ciente</small>' : ''}</li>`;
      return `<h4>${ic('shield-check')} Conferência da Maia</h4>
        ${conf.length ? `<ul class="com-chks">${[...bloq, ...av].map(item).join('')}</ul>` : `<p class="com-ok">${ic('circle-check')} Nada encontrado: impessoalidade, dado pessoal, período eleitoral, números e tamanho conferidos.</p>`}
        ${av.some((c) => !cientes.has(c.id)) && !ed.id ? '<p class="com-nota">Salve o rascunho para dar ciência dos avisos.</p>' : ''}
        <p class="com-nota">Conferência de apoio. Em dúvida, consulte a assessoria jurídica.</p>`;
    }

    function htmlPrevia() {
      const p = comoFica();
      const contas = GC.contasComunicacao();
      const g = cardDe(p.card);
      const img = g ? `<img class="com-prev-img" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(g.svg)}" alt="${esc(p.card.alt || '')}">` : '';
      const ini = (GC.cidade ? GC.cidade.nome : 'VD').split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
      return `<h4>${ic('device-mobile')} Prévia por rede</h4>
        ${p.redes.length ? p.redes.map((r) => {
          const rd = GC.redeComunicacao(r);
          const conta = contas.find((c) => c.rede === r);
          const t = GC.textoNaRede(p, r);
          return `<article class="com-prev r-${r}"><header><span class="com-prev-av">${esc(ini)}</span><span><b>${esc(conta.nome)}</b><small>${esc(rd.nome)} · ${num(conta.seguidores)} seguidores</small></span></header>
            ${r === 'instagram' ? img : ''}<p>${esc(t).replace(/\n/g, '<br>')}</p>${r !== 'instagram' ? img : ''}</article>`;
        }).join('') : '<p class="com-vazio">Escolha uma rede.</p>'}
        <p class="com-nota">Moldura simples, sem a marca das redes. Publicação simulada: nada sai do protótipo.</p>`;
    }

    function htmlLado() {
      const p = ed.id ? reg().buscar(ed.id) : null;
      const res = p && ['publicado', 'retirado'].includes(p.estado) ? p.redes.map((r) => [r, GC.resultadoPost(p, r, agora())]) : null;
      return `${res ? `<section class="com-res"><h4>${ic('chart-bar')} Resultado até agora</h4>
          <table><thead><tr><th>Rede</th><th>Alcance</th><th>Curtidas</th><th>Comentários</th><th>Compart.</th></tr></thead>
          <tbody>${res.map(([r, x]) => `<tr><th>${esc(GC.redeComunicacao(r).curto)}</th><td>${num(x.alcance)}</td><td>${num(x.curtidas)}</td><td>${num(x.comentarios)}</td><td>${num(x.compartilhamentos)}</td></tr>`).join('')}</tbody></table>
          <p class="com-nota">Dados de demonstração: calculados pela hora da publicação, o mesmo número a cada abertura.</p></section>` : ''}
        ${p && GC.POST_EDITAVEL(p) || !p ? `<section class="com-conf" data-com-conf>${htmlConferencia()}</section>` : ''}
        <section class="com-previa" data-com-previa>${htmlPrevia()}</section>
        ${p ? `<section class="com-hist"><h4>${ic('history')} Histórico</h4><ol>${p.historico.slice().reverse().map((h) => `<li><time>${esc(fmt(h.t, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</time> <b>${esc(h.quemNome || nomeUsuario(h.quem) || 'Sistema')}</b> ${esc(ROTULO_HIST[h.acao] || h.acao)}${h.nota ? `: <q>${esc(h.nota)}</q>` : ''}</li>`).join('')}</ol></section>` : ''}`;
    }
    const ROTULO_HIST = { criar: 'escreveu', editar: 'editou', revisao: 'enviou para revisão', devolver: 'devolveu', aprovar: 'aprovou', ciente: 'deu ciência do aviso', agendar: 'agendou', desagendar: 'desfez o agendamento', publicar: 'publicou', retirar: 'retirou das redes', cancelar: 'cancelou' };

    function contador(r) {
      const t = r === 'mae' ? ed.texto : (ed.porRede[r] || ed.texto);
      const rede = r === 'mae' ? null : GC.redeComunicacao(r);
      const n = GC.tamanhoNaRede(t, r === 'mae' ? null : r);
      return rede ? `<span class="com-cont${n > rede.limite ? ' passou' : ''}">${num(n)} / ${num(rede.limite)}${r === 'x' ? ' (link conta 23)' : ''}</span>` : `<span class="com-cont">${num(n)} caracteres</span>`;
    }

    function htmlEdicao() {
      const pode_ = editavel();
      const dis = pode_ ? '' : ' disabled';
      const p = ed.id ? reg().buscar(ed.id) : null;
      const pauta = ed.pauta || { tipo: 'avulsa' };
      const temPauta = pauta.tipo !== 'avulsa' && !!pautaDaChave(GC.chavePauta(pauta));
      const abas = [['mae', 'Texto-mãe'], ...ed.redes.map((r) => [r, GC.redeComunicacao(r).curto])];
      if (!abas.some(([id]) => id === aba)) aba = 'mae';
      const igual = aba !== 'mae' && !ed.porRede[aba];
      const conf = conferir(comoFica());
      const precisaUtil = conf.some((c) => c.id === 'periodo_eleitoral' || c.id === 'utilidade_publica');
      return `
        <label class="com-campo"><span>Nome interno</span><input type="text" data-com-campo="titulo" maxlength="${GC.LIMITES_POST.titulo}" value="${esc(ed.titulo)}" placeholder="Para a fila e o calendário"${dis}></label>
        <p class="com-pauta-de">${ic(GC.TIPOS_PAUTA[pauta.tipo].icone)} ${pauta.tipo === 'avulsa' ? 'Publicação avulsa' : `Pauta: ${esc(GC.TIPOS_PAUTA[pauta.tipo].nome)} · ${esc(pauta.nome)}`}${pauta.area ? ` · ${esc(nomeArea(pauta.area))}` : ''}</p>
        <fieldset class="com-campo com-redes-esc"${dis}><legend>Redes</legend>${GC.REDES_COMUNICACAO.map((r) => `<label><input type="checkbox" data-com-redesel="${r.id}"${ed.redes.includes(r.id) ? ' checked' : ''}> ${esc(r.nome)}</label>`).join('')}</fieldset>
        <div class="com-texto">
          <div class="com-abas-rede" role="tablist">${abas.map(([id, nome]) => `<button type="button" role="tab" class="com-aba-rede${aba === id ? ' ativo' : ''}" data-com-aba="${id}" aria-selected="${aba === id}">${esc(nome)}</button>`).join('')}
            ${temPauta && pode_ ? `<button type="button" class="com-maia-escrever" data-com-maia>${ic('sparkles')} Escrever com a Maia</button>` : ''}</div>
          ${aba !== 'mae' ? `<label class="com-igual"><input type="checkbox" data-com-igual${igual ? ' checked' : ''}${dis}> Igual ao texto-mãe</label>` : ''}
          <textarea data-com-texto rows="9"${dis || (igual ? ' disabled' : '')} aria-label="Texto ${aba === 'mae' ? 'mãe' : `para ${esc(GC.redeComunicacao(aba).nome)}`}">${esc(aba === 'mae' ? ed.texto : (ed.porRede[aba] || ed.texto))}</textarea>
          <span data-com-cont>${contador(aba)}</span>
        </div>
        ${htmlArte(dis)}
        ${precisaUtil ? `<label class="com-campo"><span>Justificativa de utilidade pública (período eleitoral)</span><input type="text" data-com-campo="utilidadePublica" maxlength="${GC.LIMITES_POST.nota}" value="${esc(ed.utilidadePublica || '')}" placeholder="Por que a população precisa saber disso agora"${dis}></label>` : ''}
        ${p && !pode_ && GC.POST_EDITAVEL(p) ? '<p class="com-nota">Só leitura: você não edita publicações.</p>' : ''}`;
    }

    // ---- arte (js/comunicacao-arte.js): modelo visual, fonte e imagem de fundo ----
    // As miniaturas (só "Título e chamada", sem dado) ficam em cache; a arte da publicação é desenhada a cada vez.
    const cacheArte = new Map();
    const idsFundos = () => (GC.fundosArte ? GC.fundosArte.lista().map((f) => f.id).join(',') : '');
    function miniArte(arte) {
      const k = `${JSON.stringify(arte)}|${idsFundos()}`;
      if (!cacheArte.has(k)) {
        let g = null;
        try { g = GC.cardMaia({ modelo: 'livre', alvo: '', arte }); } catch (e) { g = null; }
        if (cacheArte.size > 80) cacheArte.delete(cacheArte.keys().next().value);
        cacheArte.set(k, g);
      }
      return cacheArte.get(k);
    }
    const imgArte = (g, alt = '', cls = 'com-card-img') => (g ? `<img class="${cls}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(g.svg)}" alt="${esc(alt)}">` : '');
    const fundosDisponiveis = () => [
      ...GC.FUNDOS_ARTE_FABRICA.map((f) => ({ id: f.id, nome: f.nome })),
      ...(GC.fundosArte ? GC.fundosArte.lista().map((f) => ({ id: `img:${f.id}`, nome: f.nome, enviada: true })) : []),
    ];
    const podeEnviarFundo = () => pode('escrever') || pode('personalizar');
    const nomeDe = (lista, id) => (lista.find((x) => x.id === id) || { nome: id }).nome;
    const resumoArte = (a) => [nomeDe(GC.ESTILOS_ARTE, a.estilo), `fonte ${nomeDe(GC.FONTES_ARTE, a.fonte).toLowerCase()}`, `fundo ${nomeDe(fundosDisponiveis(), a.fundo).toLowerCase()}`].join(' · ');

    // As escolhas da arte, iguais na configuração (grupo 'cfg') e na ficha (grupo 'post').
    function htmlOpcoesArte(grupo, arte, { dis = false, soFonte = false } = {}) {
      const nome = `com-${grupo}`;
      const amostra = (extra) => miniArte(Object.assign({}, arte, { titulo: 'Aa', chamada: '', selo: '' }, extra));
      const off = dis ? ' disabled' : '';
      const estilos = soFonte ? '' : `<fieldset class="com-campo com-opcoes-arte"${off}><legend>Modelo visual</legend>
        <div class="com-escolhas">${GC.ESTILOS_ARTE.map((e) => `<label class="com-escolha"><input type="radio" name="${nome}-estilo" data-com-arte="estilo" data-grupo="${grupo}" value="${e.id}"${arte.estilo === e.id ? ' checked' : ''}>
          ${imgArte(amostra({ estilo: e.id }), '', 'com-escolha-img')}<span><b>${esc(e.nome)}</b><small>${esc(e.descricao)}</small></span></label>`).join('')}</div></fieldset>`;
      const fontes = `<fieldset class="com-campo com-opcoes-arte"${off}><legend>Fonte dos textos</legend>
        <div class="com-fontes">${GC.FONTES_ARTE.map((f) => `<label class="com-fonte"><input type="radio" name="${nome}-fonte" data-com-arte="fonte" data-grupo="${grupo}" value="${f.id}"${arte.fonte === f.id ? ' checked' : ''}>
          <span class="com-fonte-aa" style="font-family: ${esc(f.familia)}" aria-hidden="true">Aa</span><span>${esc(f.nome)}</span></label>`).join('')}</div></fieldset>`;
      const fundos = soFonte ? '' : `<fieldset class="com-campo com-opcoes-arte"${off}><legend>Imagem de fundo</legend>
        <div class="com-fundos">${fundosDisponiveis().map((f) => `<div class="com-fundo-item"><label class="com-fundo"><input type="radio" name="${nome}-fundo" data-com-arte="fundo" data-grupo="${grupo}" value="${esc(f.id)}"${arte.fundo === f.id ? ' checked' : ''}>
            ${imgArte(amostra({ fundo: f.id }), '', 'com-fundo-img')}<span>${esc(f.nome)}</span></label>
            ${f.enviada && grupo === 'cfg' && pode('personalizar') ? `<button type="button" class="com-fundo-tirar" data-com-fundo-tirar="${esc(f.id)}" aria-label="Remover a imagem ${esc(f.nome)}">${ic('trash')}</button>` : ''}</div>`).join('')}
          ${podeEnviarFundo() && !dis ? `<label class="com-fundo com-fundo-enviar"><input type="file" accept="image/jpeg,image/png,image/webp" data-com-fundo-enviar data-grupo="${grupo}"><span class="com-fundo-mais">${ic('photo-plus')}</span><span>Enviar imagem</span></label>` : ''}</div>
        ${msgArte ? `<p class="com-msg" role="alert">${esc(msgArte)}</p>` : ''}
        <p class="com-nota">Com imagem, um véu da cor do modelo cobre a foto para o texto continuar legível. Até ${GC.LIMITES_ARTE.fundos} imagens enviadas.</p></fieldset>`;
      return estilos + fontes + fundos;
    }

    // Seção "Arte" da ficha: o conteúdo (sem arte, os dados da pauta ou título e chamada) e as escolhas da arte.
    function htmlArte(dis) {
      if (!temArte()) return '';
      const pauta = ed.pauta || { tipo: 'avulsa' };
      const daPauta = pauta.tipo !== 'avulsa' ? pautaDaChave(GC.chavePauta(pauta)) : null;
      const cardPauta = (ed.card && ed.card.modelo !== 'livre' ? ed.card : null) || (daPauta && daPauta.card) || ed.cardPauta || null;
      if (cardPauta) ed.cardPauta = { modelo: cardPauta.modelo, alvo: cardPauta.alvo };
      const conteudo = !ed.card ? '' : ed.card.modelo === 'livre' ? 'livre' : 'pauta';
      const opcoes = [['', 'Sem arte'], ...(cardPauta ? [['pauta', `Dados da pauta (${(GC.NOMES_MODELO_CARD[cardPauta.modelo] || 'card').toLowerCase()})`]] : []), ['livre', 'Título e chamada']];
      const arte = ed.card ? GC.normalizarArte(ed.card.arte || {}) : null;
      const grafico = !!ed.card && ed.card.modelo === 'evolucao';
      const L = GC.LIMITES_ARTE;
      return `<section class="com-arte" aria-label="Arte">
        <h4>${ic('photo')} Arte</h4>
        <label class="com-campo"><span>Conteúdo da arte</span><select data-com-arte-conteudo${dis}>${opcoes.map(([v, n]) => `<option value="${v}"${conteudo === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        ${!ed.card ? '<p class="com-nota">Sem arte, a publicação sai só com o texto. O Instagram pede imagem.</p>' : `
          ${conteudo === 'livre' ? `<div class="com-arte-textos">
            <label class="com-campo"><span>Título da arte</span><input type="text" data-com-arte-txt="titulo" maxlength="${L.titulo}" value="${esc(arte.titulo || '')}" placeholder="Em branco, usa o nome interno"${dis}></label>
            <label class="com-campo"><span>Chamada</span><input type="text" data-com-arte-txt="chamada" maxlength="${L.chamada}" value="${esc(arte.chamada || '')}" placeholder="Uma frase sob o título"${dis}></label>
            <label class="com-campo"><span>Selo</span><input type="text" data-com-arte-txt="selo" maxlength="${L.selo}" value="${esc(arte.selo || '')}" placeholder="Opcional. Ex.: Saúde"${dis}></label>
          </div>` : ''}
          <div class="com-arte-grade">
            <div class="com-arte-previa" data-com-arte-previa>${imgArte(cardDe(ed.card), ed.card.alt || '')}</div>
            <div class="com-arte-opcoes">${htmlOpcoesArte('post', arte, { dis: !!dis, soFonte: grafico })}
              ${grafico ? '<p class="com-nota">O gráfico sai sempre claro e sem nada atrás dos números: aqui muda só a fonte.</p>' : ''}</div>
          </div>
          <label class="com-campo"><span>Texto alternativo da imagem</span><input type="text" data-com-campo="alt" maxlength="${GC.LIMITES_POST.alt}" value="${esc(ed.card.alt || '')}"${dis}></label>`}
      </section>`;
    }

    // Envia a imagem (reduzida no navegador) para a galeria de fundos e já a escolhe.
    function enviarFundo(input, grupo) {
      const arq = input.files && input.files[0];
      if (!arq) return;
      if (!podeEnviarFundo() || !GC.fundosArte) { msgArte = GC.ERROS_FUNDO_ARTE.permissao; return redesenharArte(grupo); }
      const reduzir = GC.reduzirFoto ? GC.reduzirFoto(arq, { lado: 1080, qualidade: 0.72 }) : Promise.reject(new Error('foto'));
      reduzir.then((src) => {
        const nomeArq = arq.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        const r = cb.comDesfazer(() => {
          const x = GC.fundosArte.adicionar({ nome: nomeArq, src }, quem());
          if (x.ok && GC.auditar) GC.auditar('comunicacao_fundo', { alvo: 'Imagens de fundo', detalhe: `enviou "${x.fundo.nome}"` });
          return x;
        }, { rotulo: `${GC.ACOES_AUDITORIA.comunicacao_fundo.nome}: ${nomeArq}` });
        if (!r || !r.ok) msgArte = GC.ERROS_FUNDO_ARTE[r && r.motivo] || 'Não deu para enviar a imagem. Tente outra.';
        else {
          msgArte = '';
          const id = `img:${r.fundo.id}`;
          if (grupo === 'cfg') rascArte = Object.assign({}, rascArte, { fundo: id });
          else if (ed && ed.card) { ed.card = Object.assign({}, ed.card, { arte: Object.assign({}, ed.card.arte, { fundo: id }) }); sujo = true; }
        }
        redesenharArte(grupo);
      }).catch(() => { msgArte = GC.ERROS_FUNDO_ARTE.imagem; redesenharArte(grupo); });
    }
    function redesenharArte(grupo, foco) {
      if (grupo === 'post' && ed) { const e = $q('[data-com-edicao]'); if (e) e.innerHTML = htmlEdicao(); redesenharLado(); } else desenhar();
      if (foco) { const x = $q(foco); if (x) x.focus({ preventScroll: true }); }
    }
    // Card novo da ficha: a arte que já estava escolhida (ou o padrão) e o texto alternativo automático.
    function trocarConteudoArte(v) {
      const antes = ed.card && ed.card.arte ? ed.card.arte : (ed.arteMem || GC.artePadrao());
      if (ed.card && ed.card.arte) ed.arteMem = ed.card.arte;
      if (!v) ed.card = null;
      else if (v === 'livre') ed.card = { modelo: 'livre', alvo: '', arte: Object.assign({}, antes, { titulo: antes.titulo || ed.titulo || '' }) };
      else if (ed.cardPauta) ed.card = { modelo: ed.cardPauta.modelo, alvo: ed.cardPauta.alvo, arte: antes };
      if (ed.card) { ed.card.alt = GC.altDoCard(cardDe(ed.card)); ed.altAuto = true; }
    }

    function outroDaAssessoria() {
      const u = eu();
      if (!u || !u.papel) return null;
      return (GC.data.usuarios || []).find((x) => x.papel === u.papel && x.id !== u.id && x.ativo !== false) || null;
    }
    const urlComo = (u, id) => { const x = new URL(window.location.href); x.searchParams.set('perfil', u.perfil); x.searchParams.set('usuario', u.id); x.searchParams.delete('papel'); x.hash = `#/comunicacao/pub/${id}`; return x.toString(); };

    function htmlBarra() {
      const p = ed.id ? reg().buscar(ed.id) : null;
      const b = [];
      const btn = (acao, rotulo, icone, cls = 'btn-sec', extra = '') => `<button type="button" class="${cls}" data-com-acao="${acao}"${extra}>${ic(icone)} ${esc(rotulo)}</button>`;
      if (!p) {
        if (pode('escrever')) { b.push(btn('salvar', 'Salvar rascunho', 'device-floppy')); b.push(btn('enviarRevisao', 'Enviar para revisão', 'send', 'btn-primario')); }
      } else {
        if (sujo && pode('editar', p)) b.push(btn('salvar', (p.estado === 'aprovado' || p.estado === 'agendado') ? 'Salvar (volta para revisão)' : 'Salvar alterações', 'device-floppy', 'btn-primario'));
        if (pode('enviar', p)) b.push(btn('enviarRevisao', 'Enviar para revisão', 'send', sujo ? 'btn-sec' : 'btn-primario'));
        if (pode('devolver', p)) b.push(btn('devolver', 'Devolver', 'arrow-back-up'));
        if (pode('aprovar', p)) {
          const pend = GC.pendenciasPost(comoFica(), conferir(comoFica()));
          const motivo = pend.bloqueios.length ? 'A conferência tem bloqueio.' : pend.avisos.length ? 'Dê ciência dos avisos antes.' : '';
          b.push(btn('aprovar', 'Aprovar', 'circle-check', 'btn-primario', motivo || sujo ? ` disabled title="${esc(sujo ? 'Salve antes de aprovar.' : motivo)}"` : ''));
        }
        if (p.estado === 'revisao' && p.autorId && eu() && p.autorId === eu().id && !pode('aprovar', p)) {
          const outro = outroDaAssessoria();
          b.push(`<span class="com-espera">${ic('users')} Espera outra pessoa da assessoria aprovar.${outro ? ` <a href="${esc(urlComo(outro, p.id))}">Abrir como ${esc(outro.nome)}</a>` : ''}</span>`);
        }
        if (pode('agendar', p)) b.push(btn('agendar', p.estado === 'agendado' ? 'Mudar a data' : 'Agendar', 'calendar-time', p.estado === 'aprovado' ? 'btn-primario' : 'btn-sec'));
        if (pode('desagendar', p)) b.push(btn('desagendar', 'Desfazer agendamento', 'calendar-off'));
        if (pode('publicar', p)) b.push(btn('publicarAgora', 'Publicar agora', 'speakerphone'));
        if (pode('retirar', p)) b.push(btn('retirar', 'Retirar', 'trash-x'));
        const mais = [pode('duplicar', p) ? '<button type="button" data-com-acao="duplicar">Duplicar</button>' : '', pode('cancelar', p) ? '<button type="button" data-com-acao="cancelar">Cancelar publicação</button>' : ''].filter(Boolean);
        if (mais.length) b.push(`<details class="com-mais" data-flutua><summary aria-label="Mais ações">${ic('dots')}</summary><div>${mais.join('')}</div></details>`);
      }
      let form = '';
      if (painelAcao === 'agendar') {
        const pad = new Date(agora());
        if (ed.dia && `${ed.dia}T09:00` > isoBr(agora())) { const [y, mo, d] = ed.dia.split('-').map(Number); pad.setFullYear(y, mo - 1, d); } else pad.setDate(pad.getDate() + 1);
        pad.setHours(9, 0, 0, 0);
        const v = `${pad.getFullYear()}-${String(pad.getMonth() + 1).padStart(2, '0')}-${String(pad.getDate()).padStart(2, '0')}T09:00`;
        const melhores = GC.melhorHorario ? GC.melhorHorario(reg().lista()).filter((h) => ed.redes.includes(h.rede)) : [];
        const dica = melhores.length ? `<p class="com-nota com-melhor">${ic('clock-hour-4')} Melhor horário: ${melhores.map((h) => `${esc((GC.redeComunicacao(h.rede) || {}).curto || h.rede)} ${esc(h.rotulo)}`).join(' · ')}${melhores.some((h) => h.base === 'esperado') ? ' (pelo comportamento esperado das redes: ainda há poucas publicações)' : ' (pelas publicações da Prefeitura)'}.</p>` : '';
        form = `${dica}<div class="com-form"><label>Publicar em <input type="datetime-local" data-com-quando value="${v}"></label><button type="button" class="btn-primario" data-com-confirma="agendar">Agendar</button><button type="button" class="btn-sec" data-com-fecha-form>Cancelar</button></div>`;
      } else if (['devolver', 'retirar', 'cancelar'].includes(painelAcao)) {
        const r = { devolver: ['O que precisa mudar', 'Devolver'], retirar: ['Por que retirar', 'Retirar'], cancelar: ['Por que cancelar', 'Cancelar publicação'] }[painelAcao];
        form = `<div class="com-form"><label>${r[0]} <input type="text" data-com-nota maxlength="${GC.LIMITES_POST.nota}"></label><button type="button" class="btn-primario" data-com-confirma="${painelAcao}">${r[1]}</button><button type="button" class="btn-sec" data-com-fecha-form>Voltar</button></div>`;
      }
      return `${msg ? `<p class="com-msg" role="alert">${esc(msg)}</p>` : ''}${form}<div class="com-botoes">${b.join('')}</div>`;
    }

    function htmlFicha() {
      const p = ed.id ? reg().buscar(ed.id) : null;
      const estado = p ? p.estado : 'rascunho';
      return `<div class="com-folha-fundo" data-com-fechar></div>
        <aside class="com-folha" role="dialog" aria-modal="true" aria-labelledby="com-folha-tit">
          <header class="com-folha-cab"><span class="com-estado est-${estado}">${esc(p ? GC.ESTADOS_POST[estado] : 'Nova publicação')}</span>
            <h3 id="com-folha-tit">${esc(ed.titulo || 'Nova publicação')}</h3>
            <button type="button" class="com-fechar" data-com-fechar aria-label="Fechar">${ic('x')}</button></header>
          <div class="com-ficha"><section class="com-edicao" data-com-edicao>${htmlEdicao()}</section><div class="com-lado" data-com-lado>${htmlLado()}</div></div>
          <footer class="com-barra" data-com-barra>${htmlBarra()}</footer>
        </aside>`;
    }

    // ---- desenho geral ----
    // ---- desenho: configuração (fase 3, só quem tem comunicacao.configurar) ----
    function htmlConfig() {
      const c = config();
      const pe = GC.periodoEleitoral(c);
      const proprio = !!c.periodoEleitoral;
      const contas = GC.contasComunicacao();
      const salvo = GC.normalizarArte(c.arte || {}, GC.ARTE_PADRAO);
      if (!rascArte) rascArte = salvo;
      const mudou = JSON.stringify(rascArte) !== JSON.stringify(salvo);
      let exemplo = null;
      try { exemplo = GC.cardMaia({ modelo: 'livre', alvo: '', arte: Object.assign({}, rascArte, { selo: 'Saúde', titulo: 'Vacinação contra a gripe neste sábado', chamada: 'Das 8h às 17h, em todas as UBS. Leve a caderneta de vacinação.' }) }); } catch (e) { exemplo = null; }
      return `<p class="com-nota com-config-intro">O padrão vale para toda arte nova, inclusive os cards que a Maia faz. Cada publicação pode trocar na ficha, na seção "Arte".</p>
      <div class="com-config-grade">
        <section class="com-config" aria-label="Padrão da arte">
          ${htmlOpcoesArte('cfg', rascArte)}
          ${msg ? `<p class="com-msg" role="alert">${esc(msg)}</p>` : ''}
          <div class="com-botoes"><button type="button" class="btn-primario" data-com-cfg-arte-salvar>${ic('device-floppy')} Salvar padrão</button>
            ${c.arte ? '<button type="button" class="btn-sec" data-com-cfg-arte-fabrica>Voltar ao padrão de fábrica</button>' : ''}
            ${mudou ? '<span class="com-cont">Mudanças ainda não salvas</span>' : ''}</div>
        </section>
        <aside class="com-config-previa" aria-label="Prévia da arte">
          <h4>${ic('eye')} Prévia</h4>
          ${imgArte(exemplo, 'Exemplo de arte com o padrão escolhido')}
          <p class="com-nota" data-com-cfg-aviso>${esc(resumoArte(rascArte))}. Exemplo com o modelo "Título e chamada"; os cards com dados da pauta usam o mesmo modelo visual, fonte e fundo.</p>
        </aside>
      </div>
      ${pode('configurar') ? `<details class="com-config com-regras"${rota.regras ? ' open' : ''}>
        <summary>${ic('scale')} Regras da conferência e contas das redes</summary>
        <h3>${ic('calendar-event')} Período eleitoral</h3>
        <p class="com-nota">Nesse período a conferência bloqueia publicidade que não seja de utilidade pública (Lei 9.504/1997, art. 73). ${proprio ? 'Datas definidas pela Prefeitura.' : 'Valendo o padrão: os 3 meses antes do 1º turno da próxima eleição municipal até o fim de outubro.'} Em dúvida, confirme as datas com a assessoria jurídica.</p>
        <div class="com-form">
          <label>Nome <input type="text" data-com-cfg="nome" maxlength="80" value="${esc(pe.nome || '')}"></label>
          <label>Começa em <input type="date" data-com-cfg="de" value="${esc(pe.de)}"></label>
          <label>Termina em <input type="date" data-com-cfg="ate" value="${esc(pe.ate)}"></label>
        </div>
        <h3>${ic('message-circle')} Canal de WhatsApp</h3>
        <label class="com-igual"><input type="checkbox" data-com-cfg="emoji"${c.emojiWhatsapp ? ' checked' : ''}> Permitir emoji nas publicações do canal de WhatsApp (nas outras redes, o tom de voz continua sem emoji)</label>
        ${msgRegras ? `<p class="com-msg" role="alert">${esc(msgRegras)}</p>` : ''}
        <div class="com-botoes"><button type="button" class="btn-primario" data-com-cfg-salvar>${ic('device-floppy')} Salvar regras</button>${proprio ? `<button type="button" class="btn-sec" data-com-cfg-padrao>Voltar ao período padrão</button>` : ''}</div>
        <h3>${ic('users-group')} Contas da Prefeitura</h3>
        <p class="com-nota">Contas de demonstração: nada é publicado de verdade. Conectar as contas reais exige integração com cada rede, fora do protótipo.</p>
        <table class="com-contas"><thead><tr><th>Rede</th><th>Conta</th><th>Seguidores</th></tr></thead><tbody>${contas.map((x) => `<tr><td>${esc(GC.redeComunicacao(x.rede).nome)}</td><td>${esc(x.nome)}</td><td>${num(x.seguidores)}</td></tr>`).join('')}</tbody></table>
      </details>` : ''}`;
    }
    // Arte (modelo, fonte, fundo): quem personaliza. Regras (período eleitoral, emoji): só o gestor geral.
    function salvarConfig(d) {
      const soArte = Object.keys(d).every((k) => k === 'arte');
      if (!pode(soArte ? 'personalizar' : 'configurar')) return { ok: false, motivo: 'permissao' };
      return cb.comDesfazer(() => {
        const x = reg().configurar(d, quem());
        if (x.ok && GC.auditar) GC.auditar('comunicacao_config', { alvo: 'Comunicação', detalhe: d.arte !== undefined ? (d.arte ? `arte padrão: ${resumoArte(GC.normalizarArte(d.arte, GC.ARTE_PADRAO))}` : 'arte padrão de fábrica') : d.periodoEleitoral === null ? 'período eleitoral padrão' : d.periodoEleitoral ? `período eleitoral ${d.periodoEleitoral.de} a ${d.periodoEleitoral.ate}${d.emojiWhatsapp !== undefined ? ` · emoji no WhatsApp ${d.emojiWhatsapp ? 'ligado' : 'desligado'}` : ''}` : '' });
        return x;
      }, { rotulo: GC.ACOES_AUDITORIA.comunicacao_config.nome });
    }
    const principalHtml = () => (rota.vista === 'calendario' ? htmlCalendario() : rota.vista === 'mencoes' && pode('mencoes') ? htmlMencoes() : rota.vista === 'config' && (pode('personalizar') || pode('configurar')) && temArte() ? htmlConfig() : htmlFila());
    const principal = principalHtml;
    function desenhar() {
      const escrever = pode('escrever');
      const pasta = areasPasta();
      // Duas vistas no seletor (Fila e Calendário). Menções e Configuração não são abas: a configuração abre pela
      // botão "Personalizar" do topo e as menções pela linha "comentários pedem resposta" de "Esperam você" (e pela Maia).
      const subvista = rota.vista === 'mencoes' || rota.vista === 'config';
      const podeConfig = (pode('personalizar') || pode('configurar')) && temArte();
      const vista = (id, nome, icone) => `<button type="button" class="com-vista${rota.vista === id ? ' ativo' : ''}" data-com-vista="${id}" aria-pressed="${rota.vista === id}">${ic(icone)} ${nome}</button>`;
      el.innerHTML = `<div class="com-tela">
        <header class="sec-topo"><div><h2>📢 Comunicação</h2>
          <p>${pasta ? `As publicações da ${esc(nomeArea(pasta[0]))} nas redes da Prefeitura (só leitura).` : 'Da pauta à publicação nas redes da Prefeitura. A Maia sugere e escreve; quem aprova e publica é a assessoria.'}</p>
          <p class="com-demo">${ic('info-circle')} Publicação simulada: nada sai para as redes de verdade.</p></div>
          ${escrever || podeConfig ? `<span class="sec-acoes com-acoes-topo">${podeConfig ? `<button type="button" class="btn-sec com-personalizar${rota.vista === 'config' ? ' ativo' : ''}" data-com-vista="config" aria-pressed="${rota.vista === 'config'}">${ic('palette')} Personalizar</button>` : ''}${escrever ? `<button type="button" class="btn-primario" data-com-nova>${ic('plus')} Nova publicação</button>` : ''}</span>` : ''}</header>
        ${subvista ? `<div class="com-sub-topo"><button type="button" class="btn-sec" data-com-vista="fila">${ic('chevron-left')} Voltar à fila</button><h3>${rota.vista === 'config' ? 'Personalizar as publicações' : 'Menções nas redes'}</h3></div>`
          : `<nav class="com-vistas" aria-label="Vista">${vista('fila', 'Fila', 'layout-kanban')}${vista('calendario', 'Calendário', 'calendar')}</nav>`}
        <div class="com-principal" data-com-principal>${principal()}</div>
      </div>`;
      camada.innerHTML = ed ? htmlFicha() : '';
      if (ed) {
        const foco = $q('[data-com-texto]:not([disabled])') || $q('.com-fechar');
        if (foco && !camada.contains(document.activeElement)) foco.focus({ preventScroll: true });
      }
    }

    // Só o lado da ficha e a barra (ao digitar: o campo não perde o foco).
    function redesenharLado() {
      const lado = $q('[data-com-lado]');
      const barra = $q('[data-com-barra]');
      const cont = $q('[data-com-cont]');
      if (lado) lado.innerHTML = htmlLado();
      if (barra) barra.innerHTML = htmlBarra();
      if (cont) cont.innerHTML = contador(aba);
      const tit = $q('#com-folha-tit');
      if (tit) tit.textContent = ed.titulo || 'Nova publicação';
    }

    // ---- eventos ----
    const aoClicar = (ev) => {
      const t = ev.target.closest('button, [data-com-fechar]');
      if (!t || !ev.currentTarget.contains(t)) return;
      const d = t.dataset;
      if (d.comAbrir) return cb.ir({ tela: 'comunicacao', pub: d.comAbrir });
      if (d.comPauta) return cb.ir({ tela: 'comunicacao', nova: d.comPauta });
      if (d.comDispensar) { const r = reg().dispensar(d.comDispensar, quem()); return depois(r); }
      if ('comNova' in d) return cb.ir({ tela: 'comunicacao', nova: 'avulsa' });
      if (d.comNovaDia) return cb.ir({ tela: 'comunicacao', nova: 'avulsa', dia: d.comNovaDia });
      if (d.comVista) return cb.ir({ tela: 'comunicacao', vista: d.comVista, mes: rota.mes, rede: rota.rede });
      if (d.comMes) return cb.ir({ tela: 'comunicacao', vista: 'calendario', mes: d.comMes });
      if ('comCfgSalvar' in d) {
        const v = (k) => (el.querySelector(`[data-com-cfg="${k}"]`) || {}).value;
        const r = salvarConfig({ periodoEleitoral: { de: v('de'), ate: v('ate'), nome: v('nome') }, emojiWhatsapp: !!(el.querySelector('[data-com-cfg="emoji"]') || {}).checked });
        rota.regras = true;
        if (r && r.ok) { msgRegras = ''; desenhar(); const n = el.querySelector('.com-regras .com-nota'); if (n) n.textContent = 'Regras salvas. A conferência já usa as datas novas.'; return; }
        msgRegras = r && r.motivo === 'data' ? 'Confira as datas: o fim não pode vir antes do começo.' : 'Não deu para salvar.';
        return desenhar();
      }
      if ('comCfgPadrao' in d) { rota.regras = true; const r = salvarConfig({ periodoEleitoral: null }); return depois(r); }
      if ('comCfgArteSalvar' in d) {
        const r = salvarConfig({ arte: rascArte });
        if (r && r.ok) { msg = ''; cacheArte.clear(); desenhar(); const n = el.querySelector('[data-com-cfg-aviso]'); if (n) n.textContent = 'Padrão salvo. Toda arte nova já sai assim.'; return; }
        msg = 'Não deu para salvar o padrão.';
        return desenhar();
      }
      if ('comCfgArteFabrica' in d) { const r = salvarConfig({ arte: null }); rascArte = null; return depois(r); }
      if (d.comFundoTirar) {
        if (!pode('personalizar') || !GC.fundosArte) return;
        const f = GC.fundosArte.buscar(d.comFundoTirar);
        const r = cb.comDesfazer(() => {
          const x = GC.fundosArte.remover(d.comFundoTirar);
          if (x.ok && GC.auditar) GC.auditar('comunicacao_fundo', { alvo: 'Imagens de fundo', detalhe: `removeu "${f ? f.nome : d.comFundoTirar}"` });
          return x;
        }, { rotulo: `${GC.ACOES_AUDITORIA.comunicacao_fundo.nome}: ${f ? f.nome : ''}` });
        if (r && r.ok && rascArte && rascArte.fundo === d.comFundoTirar) rascArte = Object.assign({}, rascArte, { fundo: GC.ARTE_PADRAO.fundo });
        msgArte = r && r.ok ? '' : GC.ERROS_FUNDO_ARTE[r && r.motivo] || '';
        return desenhar();
      }
      if ('comPautasTodas' in d) { todasPautas = !todasPautas; desenhar(); const b = el.querySelector('[data-com-pautas-todas]'); if (b) b.focus({ preventScroll: true }); return; }
      if (d.comMen) { const v = d.comMen === 'pede' ? !filtroMen.pede : (filtroMen[d.comMen] === d.valor ? '' : d.valor); filtroMen[d.comMen] = v; return desenhar(); }
      if ('comMenLimpar' in d) { Object.assign(filtroMen, { rede: '', tema: '', sent: '', pede: false }); return desenhar(); }
      if (d.comSugResp) {
        const m = GC.mencoesComunicacao({ agora: agora(), posts: reg().lista(), respostas: reg().respostas() }).find((x) => x.id === d.comSugResp);
        if (m) respostas[m.id] = GC.respostaSugerida(m, { store: cb.store });
        desenhar();
        const c = el.querySelector(`[data-com-resp="${d.comSugResp}"]`);
        if (c) c.focus();
        return;
      }
      if (d.comRespFecha) { delete respostas[d.comRespFecha]; return desenhar(); }
      if (d.comResponder) {
        // Resposta vazia: o botão continua clicável e diz o que falta, no próprio campo.
        if (!String(respostas[d.comResponder] || '').trim()) {
          const t = el.querySelector(`[data-com-resp="${d.comResponder}"]`);
          if (t) { t.focus(); if (GC.formularios) GC.formularios.mostrar(t, 'Escreva a resposta antes de enviar.'); }
          return;
        }
        const m = GC.mencoesComunicacao({ agora: agora(), posts: reg().lista(), respostas: reg().respostas() }).find((x) => x.id === d.comResponder);
        const r = agirFase2('responder', { mencaoId: d.comResponder, texto: respostas[d.comResponder], alvo: m ? `${m.autor} (${m.temaNome})` : '' });
        if (r && r.ok) delete respostas[d.comResponder];
        return depois(r);
      }
      if ('comSugerir' in d) {
        const r = agirFase2('sugerir', { titulo: sugestao.titulo, texto: sugestao.texto, area: (areasPasta() || [])[0] });
        if (r && r.ok) { sugestao.titulo = ''; sugestao.texto = ''; msg = ''; desenhar(); const ok = el.querySelector('.com-sugerir .com-nota'); if (ok) ok.textContent = 'Sugestão enviada. A assessoria recebe nas pautas sugeridas.'; return; }
        return depois(r);
      }
      if (d.comRede !== undefined) return cb.ir({ tela: 'comunicacao', vista: 'fila', rede: d.comRede || null });
      if ('comFechar' in d) {
        const sair = () => cb.ir({ tela: 'comunicacao', vista: rota.vista || 'fila' });
        if (!sujo) return sair();
        const pergunta = GC.confirmar
          ? GC.confirmar({ titulo: 'Sair sem salvar as mudanças desta publicação?', texto: 'O que você mudou desde a última vez que salvou se perde.', sim: 'Descartar mudanças', nao: 'Continuar editando', perigo: true, nota: false })
          : Promise.resolve(window.confirm('Sair sem salvar as mudanças desta publicação?'));
        pergunta.then((ok) => { if (ok) sair(); });
        return;
      }
      if (!ed) return;
      if (d.comAba) { aba = d.comAba; const e = $q('[data-com-edicao]'); e.innerHTML = htmlEdicao(); return; }
      if ('comMaia' in d) {
        const pauta = pautaDaChave(GC.chavePauta(ed.pauta));
        if (pauta) { const tx = GC.textosPost(pauta); ed.texto = tx.texto; ed.porRede = tx.porRede; sujo = true; $q('[data-com-edicao]').innerHTML = htmlEdicao(); redesenharLado(); }
        return;
      }
      if (d.comCiente) { const r = agir('ciente', ed.id, { checagem: d.comCiente }); return depois(r); }
      if ('comFechaForm' in d) { painelAcao = null; return redesenharLado(); }
      if (d.comConfirma) {
        const id = salvar();
        if (!id) return;
        if (d.comConfirma === 'agendar') {
          const v = $q('[data-com-quando]').value;
          return depois(agir('agendar', id, { em: v ? new Date(v).getTime() : Number.NaN }));
        }
        return depois(agir(d.comConfirma, id, { texto: $q('[data-com-nota]').value }));
      }
      const acao = d.comAcao;
      if (!acao) return;
      if (['agendar', 'devolver', 'retirar', 'cancelar'].includes(acao)) { painelAcao = acao; msg = ''; redesenharLado(); const c = $q('[data-com-quando], [data-com-nota]'); if (c) c.focus(); return; }
      if (acao === 'salvar') { if (salvar()) depois({ ok: true }); return; }
      const id = salvar();
      if (!id) return;
      if (acao === 'duplicar') { const r = agir('duplicar', id); if (r.ok) return cb.ir({ tela: 'comunicacao', pub: r.post.id }); return depois(r); }
      depois(agir(acao, id));
    };
    el.addEventListener('click', aoClicar);
    camada.addEventListener('click', aoClicar);

    el.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.matches('[data-com-resp]')) {
        respostas[t.dataset.comResp] = t.value;
      } else if (t.matches('[data-com-sug]')) sugestao[t.dataset.comSug] = t.value;
    });
    camada.addEventListener('input', (ev) => {
      if (!ed) return;
      const t = ev.target;
      if (t.matches('[data-com-texto]')) {
        if (aba === 'mae') ed.texto = t.value; else ed.porRede[aba] = t.value;
      } else if (t.matches('[data-com-campo]')) {
        const k = t.dataset.comCampo;
        if (k === 'alt') { ed.card = Object.assign({}, ed.card, { alt: t.value }); ed.altAuto = false; } else ed[k] = t.value;
        if (k === 'titulo' && ed.card && ed.card.modelo === 'livre' && !(ed.card.arte && ed.card.arte.titulo)) {
          const g = cardDe(ed.card);
          if (ed.altAuto) { ed.card.alt = GC.altDoCard(g); const a = $q('[data-com-campo="alt"]'); if (a) a.value = ed.card.alt; }
          const prev = $q('[data-com-arte-previa]');
          if (prev) prev.innerHTML = imgArte(g, ed.card.alt || '');
        }
      } else if (t.matches('[data-com-arte-txt]') && ed.card) {
        // Título, chamada e selo da arte: redesenha só a imagem (o campo não perde o foco).
        ed.card = Object.assign({}, ed.card, { arte: Object.assign({}, ed.card.arte, { [t.dataset.comArteTxt]: t.value }) });
        const g = cardDe(ed.card);
        if (ed.altAuto) { ed.card.alt = GC.altDoCard(g); const a = $q('[data-com-campo="alt"]'); if (a) a.value = ed.card.alt; }
        const prev = $q('[data-com-arte-previa]');
        if (prev) prev.innerHTML = imgArte(g, ed.card.alt || '');
      } else return;
      sujo = true;
      msg = '';
      redesenharLado();
    });
    camada.addEventListener('change', (ev) => {
      if (!ed) return;
      const t = ev.target;
      if (t.matches('[data-com-redesel]')) {
        const r = t.dataset.comRedesel;
        ed.redes = t.checked ? GC.REDES_COMUNICACAO.map((x) => x.id).filter((x) => x === r || ed.redes.includes(x)) : ed.redes.filter((x) => x !== r);
      } else if (t.matches('[data-com-igual]')) {
        if (t.checked) delete ed.porRede[aba]; else ed.porRede[aba] = ed.texto;
      } else if (t.matches('[data-com-arte-conteudo]')) {
        trocarConteudoArte(t.value);
      } else if (t.matches('[data-com-arte][data-grupo="post"]') && ed.card) {
        ed.card = Object.assign({}, ed.card, { arte: Object.assign({}, ed.card.arte, { [t.dataset.comArte]: t.value }) });
        sujo = true;
        msgArte = '';
        return redesenharArte('post', `[name="${t.name}"][value="${t.value}"]`);
      } else if (t.matches('[data-com-fundo-enviar]')) {
        return enviarFundo(t, 'post');
      } else return;
      sujo = true;
      $q('[data-com-edicao]').innerHTML = htmlEdicao();
      redesenharLado();
      if (t.matches('[data-com-arte-conteudo]')) { const s = $q('[data-com-arte-conteudo]'); if (s) s.focus({ preventScroll: true }); }
    });
    // Configuração das publicações: as escolhas do padrão só valem no "Salvar padrão".
    el.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.matches('[data-com-arte][data-grupo="cfg"]')) {
        rascArte = Object.assign({}, rascArte, { [t.dataset.comArte]: t.value });
        msgArte = '';
        msg = '';
        return redesenharArte('cfg', `[name="${t.name}"][value="${t.value}"]`);
      }
      if (t.matches('[data-com-fundo-enviar]')) enviarFundo(t, 'cfg');
    });
    camada.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && ed && !document.querySelector('.cf-fundo')) { ev.stopPropagation(); const f = $q('.com-fechar'); if (f) f.click(); }
    });

    if (GC.comunicacao) GC.comunicacao.assinar((e) => { if (e.tipo === 'recarga' && cb.aberta()) atualizar(); });

    function mostrar(r) {
      if ((r && r.vista) !== 'config') { rascArte = null; msgArte = ''; msgRegras = ''; }
      rota = Object.assign({ vista: 'fila', regras: rota.vista === 'config' && rota.regras }, r);
      const chave = rota.pub ? `pub:${rota.pub}` : rota.nova ? `nova:${rota.nova}:${rota.dia || ''}` : null;
      if (chave !== chaveFicha) {
        chaveFicha = chave;
        aba = 'mae';
        painelAcao = null;
        msg = '';
        sujo = false;
        if (rota.pub) {
          const p = reg().buscar(rota.pub);
          ed = p && pode('ver', p) ? doPost(p) : null;
          if (!ed) msg = '';
        } else if (rota.nova && pode('escrever')) {
          try { ed = novoRascunho(rota.nova, rota.dia); } catch (e) {
            console.error('Comunicação: não deu para abrir a pauta', rota.nova, e);
            ed = novoRascunho('avulsa', rota.dia);
            msg = 'Essa pauta não está mais disponível: a publicação abriu em branco.';
          }
        }
        else ed = null;
      } else if (ed && ed.id && !sujo) {
        const p = reg().buscar(ed.id);
        if (p) ed = Object.assign(doPost(p), { dia: ed.dia });
      }
      desenhar();
    }
    // A cada render do painel: a fila acompanha; com a ficha aberta, só o lado (o resultado cresce, outra aba mudou).
    function atualizar() {
      if (!el.isConnected || el.hidden) return;
      if (ed && $q('[data-com-lado]')) {
        if (ed.id && !sujo) { const p = reg().buscar(ed.id); if (p) Object.assign(ed, doPost(p)); }
        const principal = $q('[data-com-principal]');
        if (principal && !principal.contains(document.activeElement)) principal.innerHTML = principalHtml();
        if (!$q('.com-form')) redesenharLado();
        return;
      }
      const ativo = document.activeElement;
      if (ativo && el.contains(ativo) && /^(INPUT|TEXTAREA|SELECT)$/.test(ativo.tagName)) return;
      desenhar();
    }
    return { mostrar, atualizar };
  };
})(window.GC = window.GC || {});
