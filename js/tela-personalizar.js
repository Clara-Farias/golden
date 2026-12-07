(function (GC) {
  // Tela "Personalização" (#/personalizar e #/personalizar/portal), identidade v2 (identidade-visual/aplicacao-v2.md,
  // seção 5; protótipo em docs/propostas/v2/personalizacao.html). Três abas em pílula: Aparência (aqui), Jeito de
  // usar (js/tela-jeito.js, #/jeito) e Portal do Cidadão (aqui, só o gestor geral).
  //   - "Vale para" (Só para mim | Secretaria | Todos) num controle segmentado, com a frase de quem vê.
  //   - Prévia ao vivo, presa ao rolar: o mini painel no palco (Painel | Celular | Entrada), um pulinho a cada
  //     escolha e "Segure para ver como está hoje".
  //   - Nada vale até "Aplicar": a barra em pílula preta sobe quando há mudança; depois, "Aplicado · Desfazer".
  // As regras (níveis, quem pode o quê, variáveis) ficam em js/personalizacao.js; gravar, auditar e desfazer, em
  // js/app/telas.js (opcoes). Estilo em css/personalizar.css (classes pz-).
  const esc = (t) => GC.escaparHtml(t);
  const reduzir = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ORIGEM = { original: 'a marca de fábrica (Golden Atlas)', prefeitura: 'o padrão de todos', pasta: 'o padrão da secretaria', pessoal: 'a sua aparência' };
  const NIVEL = {
    pessoal: { nome: 'Só para mim', icone: 'user', previa: () => 'como você vai ver', aplicar: () => 'Aplicar só para mim', feito: () => 'Aplicado só para você' },
    // O botão diz o mesmo nome que o "Vale para" mostra (a pasta pelo nome: "Aplicar para a Saúde").
    pasta: { nome: 'Secretaria', icone: 'building', previa: (a) => `como a ${a || 'secretaria'} vai ver`, aplicar: (a) => `Aplicar para a ${a || 'Secretaria'}`, feito: (a) => `Aplicado para a ${a || 'Secretaria'}` },
    prefeitura: { nome: 'Todos', icone: 'users-group', previa: () => 'como todos vão ver', aplicar: () => 'Aplicar para todos', feito: () => 'Aplicado para todos' },
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // Rosto da assistente (a cor e a forma do rascunho, em linha: o .maia-rosto da página é o que já vale).
  function rostoHtml(a, extra = '') {
    const n = GC.normalizarAssistente(a);
    if (n.foto) return `<span class="pz-rosto${extra}" style="background:var(--cartao) url('${esc(n.foto)}') center / cover no-repeat" aria-hidden="true"></span>`;
    const m = `url('${esc(GC.mascaraAssistente(n))}') center / contain no-repeat`;
    return `<span class="pz-rosto${extra}" style="background:${esc(n.cor)}" aria-hidden="true"><i style="-webkit-mask:${m};mask:${m}"></i></span>`;
  }
  GC.rostoAssistenteHtml = rostoHtml;

  // ---------- A prévia: o mini painel no palco (também usada por js/tela-jeito.js) ----------
  // o: { aparencia, escuro, assistente, marca: { nome, nomeCabecalho, logo }, entrada, cidade, esc, vista }
  const BARRAS = [5, 7, 6, 8, 9, 7, 6, 9, 11, 8, 6];
  const CLIMA_FRASE = { tranquila: 'tranquila.', normal: 'em ritmo normal.', tensa: 'tensa.' };
  GC.criarPreviaPersonalizar = function (host) {
    host.classList.add('pz-palco');
    host.innerHTML = `<svg class="pz-curvas" viewBox="0 0 600 500" preserveAspectRatio="none" aria-hidden="true"><path d="M-20 380 C120 320 200 420 330 360 S520 280 620 330"/><path d="M-20 90 C110 140 230 40 360 90 S540 150 620 60"/></svg>
      <div class="pz-mini" data-assistente-fixo aria-hidden="true"></div>
      <button type="button" class="pz-segurar"><i class="ti ti-eye" aria-hidden="true"></i> Segure para ver como está hoje</button>`;
    const mini = host.querySelector('.pz-mini');
    const botao = host.querySelector('.pz-segurar');
    let atual = null;
    let hoje = null;
    let segurando = false;

    function desenhar(o) {
      const ap = GC.normalizarAparencia(o.aparencia);
      const m = GC.MODELOS_APARENCIA.find((x) => x.id === ap.modelo);
      const escuro = !!(o.escuro || m.escuro);
      const marca = GC.corDaMarca(ap.cor);
      const raios = GC.CANTOS_APARENCIA.find((c) => c.id === ap.cantos).raios;
      const fonte = GC.FONTES_TITULO.find((f) => f.id === ap.fonte);
      const ia = GC.normalizarAssistente(o.assistente);
      const placas = escuro ? ['#3a2b26', '#232c40', '#2c2742'] : m.amostra;
      const vars = {
        '--p-marca': escuro && ap.cor === GC.APARENCIA_PADRAO.cor ? '#000000' : marca,
        '--p-r': `${raios[1] + 2}px`, '--p-fonte': fonte.css, '--p-ia': ia.cor, '--p-esc': o.esc || 1,
        '--p1': placas[0], '--p2': placas[1], '--p3': placas[2],
      };
      if (!escuro) vars['--p-fundo'] = m.fundo;
      mini.setAttribute('style', Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';'));
      mini.className = `pz-mini${escuro ? ' escuro' : ''}${o.vista === 'cel' ? ' cel' : ''}${o.vista === 'entrada' ? ' entrada' : ''}`;
      host.classList.toggle('plano', !ap.palco);
      const cidade = (o.marca && o.marca.nomeCabecalho) || o.cidade || 'Vila Dourada';
      const logo = o.marca && o.marca.logo;
      const pergunte = GC.trocarNomeAssistente('Pergunte à Maia', ia);
      const veChegando = GC.trocarNomeAssistente('Maia vê chegando', ia);
      const clima = document.documentElement.dataset.clima || 'normal';
      const fundoEntrada = GC.fundoEntradaCss(o.entrada, marca);
      mini.innerHTML = `
        <div class="pz-mini-tr"><span class="lg">${logo ? `<img src="${esc(logo)}" alt="">` : `<img src="identidade-visual/logo/svg/simbolo-${escuro ? 'negativo' : 'claro'}.svg" alt="">`}</span>
          <span class="pil"><i class="ti ti-home"></i><i class="ti ti-map-2"></i><i class="ti ti-bell"></i><i class="ti ti-clock"></i></span></div>
        <div class="pz-mini-cp">
          <div class="pz-tp"><span class="bsc">${rostoHtml(ia, ' p')} ${esc(pergunte)}</span><span class="nome-c">${esc(cidade)}</span><span class="av"></span></div>
          <div><div class="ola">A cidade está <span>${CLIMA_FRASE[clima] || CLIMA_FRASE.normal}</span></div><div class="sub">38 abertas, 27% abaixo de uma terça comum.</div></div>
          <div class="bt"><span class="pri">Ouvir o dia</span><span class="sec2">Ver o que vem</span></div>
          <div class="pls"><div class="pl" style="background:var(--p1)"><small>Abertas agora</small><b>38</b><i></i></div><div class="pl" style="background:var(--p2)"><small>Resolvidas</small><b>61</b><i></i></div><div class="pl" style="background:var(--p3)"><small>No prazo</small><b>91%</b><i></i></div></div>
          <div class="lin2">
            <div class="crt"><small>As próximas 48 horas</small><div class="barras">${BARRAS.map((h, i) => `<i class="${i > 6 ? 'f' : ''}" style="height:${h * 8}%"></i>`).join('')}</div></div>
            <div class="crt"><small>${esc(veChegando)}</small><div class="ia-b">${rostoHtml(ia, ' o')}<span>Chuva forte amanhã à tarde no Centro.</span></div></div>
          </div>
        </div>
        <div class="ent-marca${fundoEntrada === null ? ' grafismo' : ''}"${fundoEntrada ? ` style="background:${esc(fundoEntrada)}"` : ''}>
          ${logo ? `<img src="${esc(logo)}" alt="" class="ent-logo">` : '<img src="identidade-visual/logo/svg/horizontal-negativo.svg" alt="" class="ent-logo">'}
          <div><small>Prefeitura de</small><b>${esc(cidade)}</b></div></div>
        <div class="ent-form"><div class="f"><b>Entrar no painel</b><span class="pri"></span><span></span><span></span></div></div>`;
    }
    function pular() {
      if (reduzir() || !mini.animate) return;
      mini.animate([{ transform: 'scale(1)' }, { transform: 'scale(.985)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    }
    const ver = (on) => {
      if (!hoje || on === segurando) return;
      segurando = on;
      botao.classList.toggle('ativo', on);
      desenhar(on ? Object.assign({}, atual, hoje) : atual);
    };
    botao.addEventListener('pointerdown', (e) => { e.preventDefault(); ver(true); });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((t) => botao.addEventListener(t, () => ver(false)));
    botao.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); ver(true); } });
    botao.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') ver(false); });
    return {
      // hoje: o que vale agora (os mesmos campos), para o "Segure". pulo: o pulinho da escolha.
      mostrar(o, h, { pulo } = {}) {
        atual = o; hoje = h || null;
        if (!segurando) desenhar(o);
        botao.hidden = !hoje;
        if (pulo) pular();
      },
      // A transição da entrada (login → painel), tocada na própria prévia.
      tocarTransicao(entrada) {
        const e = GC.normalizarEntrada(entrada);
        if (e.transicao === 'direta' || !atual) return;
        mini.querySelectorAll('.pz-capa').forEach((c) => c.remove());
        const capa = document.createElement('span');
        capa.className = `pz-capa pz-capa-${e.transicao}`;
        const cor = GC.corDaMarca(GC.normalizarAparencia(atual.aparencia).cor);
        capa.style.background = GC.fundoEntradaCss(e, cor) || cor;
        const logo = atual.marca && atual.marca.logo;
        capa.innerHTML = `<img src="${esc(logo || 'identidade-visual/logo/svg/vertical-negativo.svg')}" alt="">`;
        mini.appendChild(capa);
        capa.getBoundingClientRect();
        capa.classList.add('aberta');
        setTimeout(() => capa.remove(), 2200);
      },
    };
  };

  // ---------- As abas da Personalização, por quem a mudança atinge (também em js/tela-jeito.js) ----------
  //   Para mim (#/jeito): o que é só da pessoa (tema, fundo, jeito de usar, leitura, resumo). Todos veem.
  //   Prefeitura (gestor geral) ou Secretaria (secretário): o que vale para os outros, em três partes:
  //     Marca (#/personalizar: aparência de todos ou da pasta, nome e logo, assistente, entrada),
  //     Portal do Cidadão (#/personalizar/portal) e Jeito de usar (#/personalizar/uso: os padrões).
  // O que a pessoa muda para os outros (null = nada: a tela fica só com "Para mim").
  GC.equipePersonalizar = function (u = GC.usuarioAtual ? GC.usuarioAtual() : null) {
    if (!u) return null;
    const niveis = GC.niveisDoUsuario ? GC.niveisDoUsuario(u) : [];
    // O perfil aberto é o da pessoa em uso; para outra pessoa, o do cadastro dela.
    const atual = GC.usuarioAtual ? GC.usuarioAtual() : null;
    const perfil = atual && atual.id === u.id && GC.perfil ? GC.perfil
      : GC.resolverPerfil ? Object.assign(GC.resolverPerfil(u.perfil, u.area), u.papel ? { papel: u.papel } : {}) : GC.perfil;
    const usoNa = (acao, alvo) => !!(GC.podeNoUso && GC.podeNoUso(acao, alvo, perfil, u));
    const marca = niveis.includes('prefeitura') || niveis.includes('pasta');
    const portal = !!(GC.podePersonalizar && GC.podePersonalizar(u, 'prefeitura', 'marca'));
    const uso = usoNa('prefeitura') || usoNa('perfil') || ((GC.data && GC.data.areas) || []).some((a) => usoNa('pasta', a.id));
    if (!marca && !portal && !uso) return null;
    const cidade = niveis.includes('prefeitura') || portal || usoNa('prefeitura');
    return { nome: cidade ? 'Prefeitura' : 'Secretaria', icone: cidade ? 'building-community' : 'building', marca, portal, uso };
  };
  // A primeira parte da aba da equipe que a pessoa abre.
  GC.rotaEquipePersonalizar = (e = GC.equipePersonalizar()) => (!e ? '#/jeito' : e.marca ? '#/personalizar' : e.portal ? '#/personalizar/portal' : '#/personalizar/uso');
  const ANTIGAS = { aparencia: 'marca', jeito: 'mim' };
  // atual: 'mim' | 'marca' | 'portal' | 'uso' (aceita os nomes de antes: 'aparencia', 'jeito').
  GC.navPersonalizar = (atual) => {
    const id = ANTIGAS[atual] || atual;
    const e = GC.equipePersonalizar();
    const naEquipe = id !== 'mim';
    const link = (ativo, href, ic, nome, cls = '') => `<a href="${href}"${cls}${ativo ? ' aria-current="page"' : ''}><i class="ti ti-${ic}" aria-hidden="true"></i> ${nome}</a>`;
    const abas = e ? `<nav class="pz-abas" aria-label="Para quem personalizar">${link(!naEquipe, '#/jeito', 'user', 'Para mim')}${link(naEquipe, GC.rotaEquipePersonalizar(e), e.icone, e.nome)}</nav>` : '';
    const partes = e && naEquipe ? [
      e.marca ? link(id === 'marca', '#/personalizar', 'palette', e.nome === 'Prefeitura' ? 'Marca e assistente' : 'Aparência') : '',
      e.portal ? link(id === 'portal', '#/personalizar/portal', 'world', 'Portal do Cidadão') : '',
      e.uso ? link(id === 'uso', '#/personalizar/uso', 'adjustments-horizontal', 'Jeito de usar') : '',
    ].join('') : '';
    return { abas, partes: partes ? `<nav class="pz-partes" aria-label="O que mudar para ${e.nome === 'Prefeitura' ? 'a Prefeitura' : 'a secretaria'}">${partes}</nav>` : '' };
  };
  const FRASE_TOPO = {
    mim: 'Só a sua tela: tema, fundo, como o painel abre e a leitura. Ninguém mais vê.',
    marca: 'O que todos veem. Tudo muda na prévia antes de valer.',
    portal: 'O que o morador vê no Portal do Cidadão.',
    uso: 'Como o painel abre para os outros, até cada pessoa escolher o próprio jeito.',
  };
  // Topo comum: título, frase, as abas e, na aba da equipe, as partes.
  GC.topoPersonalizar = (atual) => {
    const id = ANTIGAS[atual] || atual;
    const n = GC.navPersonalizar(id);
    return `<header class="sec-topo pz-topo"><div><h2>Personalização</h2>
      <p>${FRASE_TOPO[id] || FRASE_TOPO.mim}</p></div>${n.abas}</header>${n.partes}`;
  };

  // opcoes: { aoAplicar({ nivel, aparencia, marca }), aoAplicarPortal(dados), aoVoltarPadrao(nivel), aoRestaurarMarca(),
  //           aoRestaurarExemplo(), retrato(), oferecerDesfazer(rotulo, retrato), tema: { atual(), trocar(t) } }
  GC.criarTelaPersonalizar = function (el, opcoes) {
    let estado = null; // { usuario, cfg, nomeArea, cidadeNome, perfilRotulo }
    let nivel = null;
    let alvo = 'painel'; // 'painel' | 'portal'
    let rascunho = null; // { aparencia, tema, marca, portal }
    let salvo = null; // o mesmo, como estava ao carregar
    let vista = 'painel'; // o que a prévia mostra: 'painel' | 'cel' | 'entrada'
    let erro = null; // { texto, campo }
    let errosPortal = {};
    let previa = null;

    // A aparência só da pessoa (o fundo) mora em "Para mim" (js/tela-jeito.js): aqui ficam a pasta e todos.
    const niveis = () => GC.niveisDoUsuario(estado.usuario).filter((n) => n !== 'pessoal');
    const config = () => estado.cfg.ler();
    const podeMarca = () => nivel === 'prefeitura' && GC.podePersonalizar(estado.usuario, 'prefeitura', 'marca');
    const podePortal = () => niveis().includes('prefeitura') && GC.podePersonalizar(estado.usuario, 'prefeitura', 'marca');
    const travado = () => nivel === 'pessoal' && !GC.podePersonalizar(estado.usuario, 'pessoal', 'aparencia', config());
    const noPortal = () => alvo === 'portal' && podePortal();
    const marcaSalva = () => {
      const m = estado.cfg.marca();
      return { nome: m.nome, nomeCabecalho: m.nomeCabecalho, nomeOficial: m.nomeOficial, slogan: m.slogan, logo: m.logo, assistente: m.assistente, entrada: m.entrada, permitirPessoal: config().prefeitura.permitirPessoal !== false };
    };

    function carregarNivel(n) {
      nivel = n;
      const proprio = estado.cfg.doNivel(n, estado.usuario);
      const aparencia = proprio ? GC.normalizarAparencia(proprio) : estado.cfg.herdado(n, estado.usuario).aparencia;
      const p = estado.cfg.portal();
      rascunho = {
        aparencia: clone(aparencia),
        marca: marcaSalva(),
        portal: { segue: p.segue, cor: p.aparencia.cor, atendimento: Object.assign({}, p.atendimento), assinatura: p.assinatura },
      };
      salvo = clone(rascunho);
      errosPortal = {};
      erro = null;
    }

    // ---- quantas mudanças (cada escolha conta uma) ----
    function mudancas() {
      const lista = [];
      const dif = (grupo, a, b, chaves) => chaves.forEach((k) => { if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) lista.push(`${grupo}.${k}`); });
      dif('aparencia', rascunho.aparencia, salvo.aparencia, ['modelo', 'cor', 'fonte', 'cantos', 'palco']);
      if (podeMarca()) {
        dif('marca', rascunho.marca, salvo.marca, ['nome', 'nomeCabecalho', 'nomeOficial', 'slogan', 'logo', 'permitirPessoal']);
        dif('assistente', rascunho.marca.assistente, salvo.marca.assistente, ['nome', 'genero', 'cor', 'forma', 'foto']);
        dif('entrada', rascunho.marca.entrada, salvo.marca.entrada, ['estilo', 'imagem', 'veu', 'transicao']);
      }
      if (podePortal()) {
        dif('portal', rascunho.portal, salvo.portal, ['segue', 'assinatura']);
        if (!rascunho.portal.segue && rascunho.portal.cor !== salvo.portal.cor) lista.push('portal.cor');
        dif('atendimento', rascunho.portal.atendimento, salvo.portal.atendimento, ['telefone', 'whatsapp', 'email']);
      }
      return lista;
    }
    const mudouPainel = (l) => l.some((k) => /^(aparencia|marca|assistente|entrada)\./.test(k));
    const mudouPortal = (l) => l.some((k) => /^(portal|atendimento)\./.test(k));

    // ---------- desenho ----------
    function desenhar() {
      const u = estado.usuario;
      if (!u || !niveis().length) {
        el.innerHTML = `${GC.topoPersonalizar('marca')}<p class="ct-vazio">Este perfil muda só a própria tela, em <a class="ct-link" href="#/jeito">Para mim</a>.</p>`;
        return;
      }
      if (alvo === 'portal' && !podePortal()) alvo = 'painel';
      const portal = noPortal();
      if (portal && nivel !== 'prefeitura') carregarNivel('prefeitura');
      if (!podeMarca() && vista === 'entrada') vista = 'painel';
      const r = estado.cfg.resolver(u);
      const proprio = estado.cfg.doNivel(nivel, u);
      const herd = estado.cfg.herdado(nivel, u);
      const N = NIVEL[nivel];
      el.innerHTML = `
        ${GC.topoPersonalizar(portal ? 'portal' : 'marca')}
        ${portal ? '' : `<div class="pz-contexto">
          ${niveis().length > 1 ? `<span class="pz-rot" id="pz-nivel-rot">Vale para</span>
          <div class="v2-seg pz-seg-nivel" role="group" aria-labelledby="pz-nivel-rot">${niveis().map((n) => `<button type="button" data-nivel="${n}" aria-pressed="${n === nivel}"><i class="ti ti-${NIVEL[n].icone}" aria-hidden="true"></i> ${esc(n === 'pasta' && estado.nomeArea ? estado.nomeArea : NIVEL[n].nome)}</button>`).join('')}</div>` : ''}
        </div>
        <p class="pz-quem"><i class="ti ti-${N.icone}" aria-hidden="true"></i><span>${esc(GC.NIVEIS_PERSONALIZACAO[nivel].quem)} Hoje você vê ${esc(ORIGEM[r.origem])}.${proprio || herd.origem === r.origem ? '' : ` Este nível ainda segue ${esc(ORIGEM[herd.origem])}.`}</span>
          ${proprio ? `<button type="button" class="ct-link pz-padrao">${nivel === 'prefeitura' ? 'Voltar à marca de fábrica' : 'Voltar ao padrão'}</button>` : ''}</p>`}
        ${travado() ? '<p class="pz-trava-nivel"><i class="ti ti-lock" aria-hidden="true"></i> O gestor geral definiu uma aparência única para todos. Para mudar, fale com o Gabinete.</p>' : ''}
        <div class="pz">
          <div class="pz-esq">${portal ? secoesPortal() : secoesAparencia()}</div>
          <aside class="pz-dir" aria-label="Prévia">
            <div class="pz-previa-cab"><h3>Prévia</h3><span class="mono pz-previa-quem">${portal ? 'como o morador vai ver' : esc(N.previa(estado.nomeArea))}</span>
              ${portal ? '' : `<div class="v2-seg p pz-seg-vista" role="group" aria-label="O que a prévia mostra">
                <button type="button" data-vista="painel" aria-pressed="${vista === 'painel'}">Painel</button>
                <button type="button" data-vista="cel" aria-pressed="${vista === 'cel'}">Celular</button>
                ${podeMarca() ? `<button type="button" data-vista="entrada" aria-pressed="${vista === 'entrada'}">Entrada</button>` : ''}</div>`}</div>
            ${portal ? '<div class="pz-palco pz-palco-portal"><div class="pz-celular" data-assistente-fixo aria-hidden="true"></div></div>' : '<div class="pz-previa-host"></div>'}
            <p class="pz-previa-nota">${portal ? 'Os avisos urgentes continuam em vermelho e as cores do mapa por tipo de serviço não mudam.' : 'O mapa, o clima da cidade e as cores de urgência não mudam: dizem estado, e todos precisam ler igual.'}</p>
          </aside>
        </div>
        <div class="pz-aplicar" role="region" aria-label="Mudanças por aplicar">
          <span class="pz-n" aria-hidden="true">0</span><span class="pz-txt" role="status"></span>
          <span class="pz-aplicar-dir"><button type="button" class="pz-descartar">Descartar</button><button type="button" class="pz-aplicar-btn">${esc(portal ? 'Aplicar no portal' : N.aplicar(estado.nomeArea))}</button></span>
        </div>`;
      previa = portal ? null : GC.criarPreviaPersonalizar(el.querySelector('.pz-previa-host'));
      GC.FONTES_TITULO.forEach((f) => GC.carregarFonteTitulo && GC.carregarFonteTitulo(f.id));
      ligar();
      atualizar();
    }

    const radio = (attr, valor, atual, conteudo, extra = '') => `<button type="button" role="radio" ${attr}="${esc(valor)}" aria-checked="${valor === atual}"${extra}>${conteudo}</button>`;
    const bolinhas = (lista, atual, attr, rotulo, livre) => `<div class="pz-cores" role="radiogroup" aria-label="${esc(rotulo)}">
        ${lista.map((c) => `<button type="button" role="radio" class="pz-cor" ${attr}="${c.cor}" aria-checked="${c.cor === atual}" aria-label="${esc(c.nome)}" style="background:${c.cor}"></button>`).join('')}
        <label class="pz-cor pz-cor-livre${lista.some((c) => c.cor === atual) ? '' : ' marcada'}" title="Outra cor"><span class="so-leitor">${esc(livre)}</span><input type="color" ${attr}-livre value="${esc(atual)}"></label>
      </div>`;

    function secoesAparencia() {
      const a = rascunho.aparencia;
      const off = travado() ? ' disabled' : '';
      const ajustada = GC.corDaMarca(a.cor) !== a.cor;
      return `
        <section class="pz-sec" aria-labelledby="pz-t-modelos"><h3 id="pz-t-modelos">Modelos</h3><p class="pz-exp">Um ponto de partida. Dá para ajustar tudo depois.</p>
          <div class="pz-modelos" role="radiogroup" aria-labelledby="pz-t-modelos">${GC.MODELOS_APARENCIA.filter((m) => !m.escuro || m.id === a.modelo).map((m) => `<button type="button" role="radio" class="pz-modelo" data-modelo="${m.id}" aria-checked="${m.id === a.modelo}"${off}>
            <span class="mini" style="background:${m.fundo}" aria-hidden="true"><span class="tr"></span><span class="cp"><i style="background:${m.escuro ? '#2a2d34' : '#e7e8ee'}"></i><span class="lin">${m.amostra.map((c) => `<i style="background:${c}"></i>`).join('')}</span><span class="lin dois"><i class="${m.escuro ? 'esc' : ''}"></i><i class="${m.escuro ? 'esc' : ''}"></i></span></span></span>
            <span class="ok" aria-hidden="true"><i class="ti ti-check"></i></span><b>${esc(m.nome)}</b><small>${esc(m.descricao)}</small></button>`).join('')}</div>
        </section>
        <section class="pz-sec" aria-labelledby="pz-t-cor"><h3 id="pz-t-cor">${nivel === 'pasta' ? 'Cor da secretaria' : 'Cor da Prefeitura'}</h3><p class="pz-exp">Vai no trilho, nos botões principais e na entrada. O logotipo fica com as cores dele.</p>
          ${travado() ? '' : bolinhas(GC.CORES_PREFEITURA, a.cor, 'data-cor', 'Cor da Prefeitura', 'Outra cor da Prefeitura')}
          ${ajustada ? '<p class="pz-dica">Esta cor ficou um pouco mais escura na tela, para o texto branco ler bem sobre ela.</p>' : ''}
          <div class="pz-trava"><i class="ti ti-lock" aria-hidden="true"></i><span>Clima da cidade e urgência não mudam: essas cores dizem estado, e todos precisam ler igual.</span>
            <span class="pz-ams" aria-hidden="true"><i style="background:var(--c-tranquila)"></i><i style="background:var(--c-normal)"></i><i style="background:var(--c-tensa)"></i><i style="background:var(--g-alta)"></i><i style="background:var(--g-media)"></i></span></div>
        </section>
        <section class="pz-sec" aria-labelledby="pz-t-forma"><h3 id="pz-t-forma">Fundo e cantos</h3>
          <div class="pz-linha pz-linha-1"><span class="t"><b id="pz-r-palco">Fundo que sente a cidade</b><small>O palco muda de cor com o clima: menta, azul ou coral. Cada pessoa pode desligar o dela em "Para mim".</small></span>
            <button type="button" class="v2-chave" role="switch" data-palco aria-checked="${a.palco}" aria-labelledby="pz-r-palco"${off}></button></div>
          <div class="pz-linha"><span class="t"><b id="pz-r-cantos">Cantos</b></span></div>
          <div class="pz-cantos" role="radiogroup" aria-labelledby="pz-r-cantos">${GC.CANTOS_APARENCIA.map((c) => radio('data-cantos', c.id, a.cantos, `<span class="forma" style="border-radius:${c.amostra}px" aria-hidden="true"></span>${esc(c.nome)}`, off)).join('')}</div>
        </section>
        <section class="pz-sec" aria-labelledby="pz-t-fonte"><h3 id="pz-t-fonte">Letra dos títulos</h3><p class="pz-exp">O texto e os números continuam na mesma letra, para ler bem.</p>
          <div class="pz-fontes" role="radiogroup" aria-labelledby="pz-t-fonte">${GC.FONTES_TITULO.map((f) => radio('data-fonte', f.id, a.fonte, `<span class="aa" style="font-family:${esc(f.css)}" aria-hidden="true">Aa</span><small><b>${esc(f.nome)}</b> · ${esc(f.descricao)}</small>`, off)).join('')}</div>
        </section>
        ${podeMarca() ? secaoAssistente() + secaoMarca() + secaoEntrada() : secaoSemMarca()}`;
    }

    function secaoSemMarca() {
      const u = estado.usuario;
      const geral = GC.pode('aparencia.marca', null, { perfil: Object.assign({ id: u.perfil, area: u.area }, u.papel ? { papel: u.papel } : {}), usuario: u });
      return `<p class="pz-trava"><i class="ti ti-${geral ? 'info-circle' : 'lock'}" aria-hidden="true"></i><span>${geral
        ? 'Assistente, nome e logo, entrada do painel e o Portal do Cidadão ficam no padrão de todos.'
        : 'Assistente, nome e logo, entrada do painel e o Portal do Cidadão: só o gestor geral muda.'}</span></p>`;
    }

    // ---- Assistente: nome, ela/ele, cor (e o rosto), com a conversa de exemplo ao lado ----
    function secaoAssistente() {
      const a = rascunho.marca.assistente;
      const e = GC.conferirNomeAssistente(a.nome);
      return `<section class="pz-sec pz-assistente" aria-labelledby="pz-t-ia" data-assistente-fixo><h3 id="pz-t-ia">Assistente</h3><p class="pz-exp">O nome troca em todo o painel. O jeito de falar continua o mesmo.</p>
        <div class="pz-ia">
          <div class="pz-ia-campos">
            <label class="pz-campo">Nome<input type="text" data-ia="nome" maxlength="20" value="${esc(a.nome)}" autocomplete="off" spellcheck="false" aria-describedby="pz-ia-dica"${e ? ' aria-invalid="true"' : ''}></label>
            <small id="pz-ia-dica" class="pz-dica${e ? ' pz-erro' : ''}">${esc(e || 'Um nome curto e fácil de falar. Ex.: Iara, Clara, Léo.')}</small>
            <div class="pz-campo"><span id="pz-r-gen">Como chamar</span><div class="v2-seg p" role="group" aria-labelledby="pz-r-gen">
              <button type="button" data-genero="f" aria-pressed="${a.genero === 'f'}">"a ${esc(e ? 'Maia' : a.nome)}" (ela)</button><button type="button" data-genero="m" aria-pressed="${a.genero === 'm'}">"o ${esc(e ? 'Maia' : a.nome)}" (ele)</button></div></div>
            <div class="pz-campo"><span>Cor</span>${bolinhas(GC.CORES_ASSISTENTE, a.cor, 'data-ia-cor', 'Cor da assistente', 'Outra cor da assistente')}</div>
            <div class="pz-campo"><span id="pz-r-rosto">Rosto</span><div class="pz-formas" role="radiogroup" aria-labelledby="pz-r-rosto">${GC.FORMAS_ASSISTENTE.map((f) => `<button type="button" role="radio" class="pz-forma" data-forma="${f.id}" aria-checked="${!a.foto && a.forma === f.id}" aria-label="${esc(f.nome)}">${rostoHtml(Object.assign({}, a, { forma: f.id, foto: null }))}</button>`).join('')}</div>
              <span class="pz-foto"><label class="ct-link pz-enviar">${a.foto ? 'Trocar a foto' : 'Usar uma foto'}<input type="file" data-ia="foto" accept="image/png,image/jpeg,image/webp" class="so-leitor"></label>${a.foto ? '<button type="button" class="ct-link" data-ia="tirar-foto">Voltar à forma</button>' : ''}</span></div>
          </div>
          <div class="pz-chat" aria-label="Prévia da conversa"></div>
        </div></section>`;
    }
    function atualizarAssistente() {
      const s = el.querySelector('.pz-assistente');
      if (!s) return;
      const a = rascunho.marca.assistente;
      const e = GC.conferirNomeAssistente(a.nome);
      const ok = Object.assign({}, a, { nome: e ? 'Maia' : a.nome });
      s.querySelector('.pz-chat').innerHTML = `<span class="quem-ia">${rostoHtml(ok, ' g')}<b>${esc(ok.nome)}</b></span>
        <span class="bal eu">O que vem por aí hoje?</span><span class="bal">Hoje está calmo. Vejo 2 coisas chegando para amanhã.</span>`;
      s.querySelectorAll('[data-genero]').forEach((b) => { b.textContent = `"${b.dataset.genero === 'm' ? 'o' : 'a'} ${ok.nome}" (${b.dataset.genero === 'm' ? 'ele' : 'ela'})`; });
      s.querySelectorAll('.pz-forma').forEach((b) => {
        b.setAttribute('aria-checked', String(!a.foto && b.dataset.forma === a.forma));
        b.innerHTML = rostoHtml(Object.assign({}, ok, { forma: b.dataset.forma, foto: null }));
      });
      const nome = s.querySelector('[data-ia="nome"]');
      const dica = s.querySelector('#pz-ia-dica');
      if (e) nome.setAttribute('aria-invalid', 'true'); else nome.removeAttribute('aria-invalid');
      dica.className = `pz-dica${e ? ' pz-erro' : ''}`;
      dica.textContent = e || 'Um nome curto e fácil de falar. Ex.: Iara, Clara, Léo.';
    }

    // ---- Nome e logo ----
    function secaoMarca() {
      const m = rascunho.marca;
      return `<section class="pz-sec pz-marca" aria-labelledby="pz-t-marca"><h3 id="pz-t-marca">Nome e logo</h3><p class="pz-exp">Aparecem no topo, na entrada e no Portal do Cidadão, e assinam os relatórios.</p>
        <div class="pz-campos2">
          <label class="pz-campo">Nome no topo<input type="text" data-marca="nomeCabecalho" maxlength="40" value="${esc(m.nomeCabecalho)}" placeholder="${esc(estado.cidadeNome)}"></label>
          <label class="pz-campo">Slogan da gestão<input type="text" data-marca="slogan" maxlength="70" value="${esc(m.slogan)}" placeholder="Gestão 2025–2028 · Cidade que cuida"></label>
          <label class="pz-campo">Nome da plataforma<input type="text" data-marca="nome" maxlength="40" value="${esc(m.nome)}" aria-describedby="pz-nome-dica"></label>
          <label class="pz-campo">Nome oficial nos documentos<input type="text" data-marca="nomeOficial" maxlength="70" value="${esc(m.nomeOficial)}" placeholder="${esc(GC.nomeOficialPrefeitura(null, estado.cidadeNome))}"></label>
        </div>
        <small id="pz-nome-dica" class="pz-dica">A plataforma aparece na aba do navegador; o nome oficial assina os relatórios em PDF, Word e Excel.</small>
        <label class="pz-solta">
          <span class="q">${m.logo ? `<img src="${esc(m.logo)}" alt="Logo atual">` : '<i class="ti ti-upload" aria-hidden="true"></i>'}</span>
          <span><b>${m.logo ? 'Trocar o logo da Prefeitura' : 'Arraste o logo da Prefeitura'}</b><br>ou clique para escolher · PNG, JPG, SVG ou WebP, até ${GC.LOGO_MAX_BYTES / 1024} KB</span>
          <input type="file" data-logo accept="image/png,image/jpeg,image/svg+xml,image/webp" class="so-leitor"></label>
        ${m.logo ? '<button type="button" class="ct-link pz-logo-tirar">Usar o logo de fábrica</button>' : ''}
        <div class="pz-linha"><span class="t"><b id="pz-r-pessoal">Cada pessoa pode mudar o fundo da própria tela</b><small>Desligado, todos veem o fundo do padrão de todos ou da secretaria.</small></span>
          <button type="button" class="v2-chave" role="switch" data-marca-pessoal aria-checked="${m.permitirPessoal}" aria-labelledby="pz-r-pessoal"></button></div>
        <span class="pz-links"><button type="button" class="ct-link pz-marca-original">Restaurar nome e logo de fábrica</button>
          ${estado.cfg.temExemplo && estado.cfg.temExemplo() && !estado.cfg.noExemplo() ? '<button type="button" class="ct-link pz-restaurar-exemplo">Restaurar o exemplo da demonstração</button>' : ''}</span>
      </section>`;
    }

    // ---- Entrada do painel: fundo e transição ----
    function secaoEntrada() {
      const e = rascunho.marca.entrada;
      return `<section class="pz-sec pz-entrada" aria-labelledby="pz-t-ent"><h3 id="pz-t-ent">Entrada do painel</h3><p class="pz-exp">O fundo da tela de login e da abertura, e a passagem de uma para a outra. Veja em "Entrada", na prévia.</p>
        <div class="pz-linha pz-linha-1"><span class="t"><b id="pz-r-fundo">Fundo</b></span>
          <div class="v2-seg p" role="group" aria-labelledby="pz-r-fundo">${GC.ESTILOS_FUNDO_ENTRADA.map((o) => `<button type="button" data-en-estilo="${o.id}" aria-pressed="${e.estilo === o.id}" title="${esc(o.descricao)}">${esc(o.nome)}</button>`).join('')}</div></div>
        <div class="pz-en-imagem"${e.estilo === 'imagem' ? '' : ' hidden'}>
          <label class="ct-link pz-enviar">${e.imagem ? 'Trocar a imagem' : 'Escolher a imagem'}<input type="file" data-en-imagem accept="image/png,image/jpeg,image/webp" class="so-leitor"></label>
          <label class="pz-campo pz-veu">Véu na cor da Prefeitura <output data-en-veu-txt>${e.veu}%</output><input type="range" min="20" max="85" step="5" value="${e.veu}" data-en-veu aria-describedby="pz-veu-dica"></label>
          <small id="pz-veu-dica" class="pz-dica">Mais véu, mais fácil de ler o texto branco por cima.</small>
        </div>
        <div class="pz-linha"><span class="t"><b id="pz-r-trans">Transição do login ao painel</b></span>
          <div class="v2-seg p" role="group" aria-labelledby="pz-r-trans">${GC.TRANSICOES_ENTRADA.map((o) => `<button type="button" data-en-trans="${o.id}" aria-pressed="${e.transicao === o.id}" title="${esc(o.descricao)}">${esc(o.nome)}</button>`).join('')}</div></div>
        <button type="button" class="btn-sec pz-tocar"${e.transicao === 'direta' ? ' disabled' : ''}><i class="ti ti-player-play" aria-hidden="true"></i> Ver a transição</button>
      </section>`;
    }

    // ---- Portal do Cidadão: cores, atendimento e assinatura ----
    function secoesPortal() {
      const p = rascunho.portal;
      const a = p.atendimento;
      const campo = (k, rotulo, dica, extra) => `<label class="pz-campo">${rotulo}<input type="text" data-atendimento="${k}" value="${esc(a[k])}" ${extra}${errosPortal[k] ? ' aria-invalid="true"' : ''} aria-describedby="pz-at-${k}"></label>
        <small id="pz-at-${k}" class="pz-dica${errosPortal[k] ? ' pz-erro' : ''}">${esc(errosPortal[k] || dica)}</small>`;
      return `<section class="pz-sec" aria-labelledby="pz-t-portal"><h3 id="pz-t-portal">Portal do Cidadão</h3><p class="pz-exp">O portal é aberto a qualquer pessoa, sem conta: vale um padrão só. O noturno segue o celular de cada morador.</p>
          <div class="pz-linha pz-linha-1"><span class="t"><b id="pz-r-segue">Usar as mesmas cores do painel</b><small>Desligado, escolha uma cor só para o portal.</small></span>
            <button type="button" class="v2-chave" role="switch" data-segue aria-checked="${p.segue}" aria-labelledby="pz-r-segue"></button></div>
          ${p.segue ? '' : `<div class="pz-portal-cor">${bolinhas(GC.CORES_PREFEITURA, p.cor, 'data-portal-cor', 'Cor do portal', 'Outra cor do portal')}</div>`}
          <div class="pz-linha"><span class="t"><b id="pz-r-assina">"Feito com o Golden Atlas" no rodapé</b></span>
            <button type="button" class="v2-chave" role="switch" data-assinatura aria-checked="${p.assinatura}" aria-labelledby="pz-r-assina"></button></div>
          <a class="ct-link pz-ver-portal" href="${esc(GC.urlDoPerfil ? GC.urlDoPerfil('cidadao') : 'cidadao.html')}" target="_blank" rel="noopener"><i class="ti ti-external-link" aria-hidden="true"></i> Abrir o portal</a>
        </section>
        <section class="pz-sec" aria-labelledby="pz-t-at"><h3 id="pz-t-at">Atendimento ao cidadão</h3><p class="pz-exp">Vai em todo texto que manda ligar, em "Serviços e contatos" e na busca do portal.</p>
          ${campo('telefone', 'Telefone da Prefeitura', 'Obrigatório. Ex.: 156 ou 0800 123 4567.', 'inputmode="tel" maxlength="20" autocomplete="off"')}
          ${campo('whatsapp', 'WhatsApp (opcional)', 'Com DDD. Vira um botão "WhatsApp" em Serviços.', 'inputmode="tel" maxlength="20" autocomplete="off" placeholder="11 91234-5678"')}
          ${campo('email', 'E-mail da ouvidoria (opcional)', 'Vira um link "Ouvidoria" em Serviços.', 'type="email" maxlength="80" autocomplete="off" placeholder="ouvidoria@prefeitura.gov.br"')}
        </section>`;
    }

    // ---------- prévia ----------
    function dadosPrevia(r) {
      const ap = r.aparencia;
      return {
        aparencia: ap,
        escuro: document.documentElement.dataset.tema === 'escuro', // o tema é de cada aparelho (Para mim)
        assistente: GC.conferirNomeAssistente(r.marca.assistente.nome) ? Object.assign({}, r.marca.assistente, { nome: 'Maia' }) : r.marca.assistente,
        marca: r.marca, entrada: r.marca.entrada, cidade: estado.cidadeNome, esc: 1, vista,
      };
    }
    function desenharPrevia(pulo) {
      if (previa) { previa.mostrar(dadosPrevia(rascunho), dadosPrevia(salvo), { pulo }); return; }
      const cel = el.querySelector('.pz-celular');
      if (cel) desenharCelularPortal(cel);
    }
    // O portal num celular: topo, um aviso, o atendimento e as abas da base.
    function desenharCelularPortal(cel) {
      const p = rascunho.portal;
      const cor = GC.corDaMarca(p.segue ? rascunho.aparencia.cor : p.cor);
      const m = rascunho.marca;
      const a = p.atendimento;
      const tel = String(a.telefone || '').trim() || '156';
      cel.style.setProperty('--p-marca', cor);
      cel.innerHTML = `
        <div class="c-topo"><span class="c-marca">${m.logo ? `<img src="${esc(m.logo)}" alt="">` : '<i class="ti ti-building-community"></i>'}</span>
          <span class="c-nome">${m.nomeCabecalho ? `<b>${esc(m.nomeCabecalho)}</b>` : `<small>Prefeitura de</small><b>${esc(estado.cidadeNome)}</b>`}</span></div>
        <div class="c-corpo">
          <h4>Bom dia! O que acontece hoje</h4>
          <div class="c-cartao"><span class="c-urg"><i></i> Urgente</span><b>Rua alagada no Centro</b><p>Evite a região e não atravesse ruas alagadas.</p></div>
          <div class="c-cartao"><b>Pedir um serviço</b><p>Ligue <b>${esc(tel)}</b>. Diga o endereço e um ponto de referência.</p>
            <span class="c-botao"><i class="ti ti-phone"></i> Ligar ${esc(tel)}</span>
            ${a.whatsapp || a.email ? `<span class="c-canais">${a.whatsapp ? '<span><i class="ti ti-brand-whatsapp"></i> WhatsApp</span>' : ''}${a.email ? '<span><i class="ti ti-mail"></i> Ouvidoria</span>' : ''}</span>` : ''}</div>
          ${m.slogan ? `<p class="c-slogan">${esc(m.slogan)}</p>` : ''}
          ${p.assinatura ? '<p class="c-assina">Feito com o Golden Atlas</p>' : ''}
        </div>
        <div class="c-abas"><span class="ativo"><i class="ti ti-home"></i>Início</span><span><i class="ti ti-map-2"></i>Mapa</span><span><i class="ti ti-tool"></i>Serviços</span><span><i class="ti ti-chart-bar"></i>Números</span></div>`;
    }

    // ---------- a barra de aplicar e os estados dos controles ----------
    function atualizar(pulo) {
      const lista = mudancas();
      const n = lista.length;
      const barra = el.querySelector('.pz-aplicar');
      if (!barra) return;
      barra.querySelector('.pz-n').textContent = n;
      const txt = barra.querySelector('.pz-txt');
      txt.classList.toggle('pz-txt-erro', !!erro);
      txt.textContent = erro ? erro.texto : n === 1 ? '1 mudança ainda não vale' : `${n} mudanças ainda não valem`;
      barra.classList.toggle('vis', n > 0 || !!erro);
      barra.classList.toggle('pz-com-erro', !!erro);
      // O trilho das miniaturas dos modelos leva a cor escolhida (na Noite, a tinta vira preto).
      const cor = GC.corDaMarca(rascunho.aparencia.cor);
      const tinta = rascunho.aparencia.cor === GC.APARENCIA_PADRAO.cor;
      el.querySelectorAll('.pz-modelo').forEach((b) => {
        const m = GC.MODELOS_APARENCIA.find((x) => x.id === b.dataset.modelo);
        b.querySelector('.tr').style.background = m.escuro && tinta ? '#000000' : cor;
      });
      atualizarAssistente();
      desenharPrevia(pulo);
    }
    // Uma escolha mudou: atualiza os controles daquela parte sem redesenhar a tela (o foco fica onde está).
    function marcar(sel, attr, valor, aria = 'aria-checked') { el.querySelectorAll(sel).forEach((b) => b.setAttribute(aria, String(b.getAttribute(attr) === String(valor)))); }
    // redesenhar: true ou o seletor do que volta a ter o foco depois de redesenhar a tela.
    function mudou(redesenhar) {
      erro = null;
      if (redesenhar) {
        const y = el.scrollTop;
        desenhar();
        el.scrollTop = y;
        const f = typeof redesenhar === 'string' && el.querySelector(redesenhar);
        if (f) f.focus({ preventScroll: true });
      }
      atualizar(true);
    }

    // Foto ou imagem enviada: reduzida no navegador (JPEG) antes de guardar, para caber no armazenamento.
    function reduzirImagem(arquivo, maxLado, limite, pronto) {
      if (!arquivo || !/^image\/(png|jpeg|webp)$/.test(arquivo.type)) { pronto(null, 'Use JPG, PNG ou WebP.'); return; }
      if (arquivo.size > 8 * 1024 * 1024) { pronto(null, 'Imagem grande demais (mais de 8 MB).'); return; }
      const leitor = new FileReader();
      leitor.onload = () => {
        const img = new Image();
        img.onload = () => {
          const k = Math.min(1, maxLado / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const url = c.toDataURL('image/jpeg', 0.82);
          if (url.length * 0.75 > limite) pronto(null, 'A imagem ainda ficou pesada. Tente uma menor.'); else pronto(url);
        };
        img.onerror = () => pronto(null, 'Não deu para abrir esta imagem.');
        img.src = leitor.result;
      };
      leitor.readAsDataURL(arquivo);
    }
    const mostrarErro = (texto) => { erro = { texto }; atualizar(); };
    function lerLogo(f) {
      const e = GC.conferirLogo(f);
      if (e) { mostrarErro(e); return; }
      const leitor = new FileReader();
      leitor.onload = () => { rascunho.marca.logo = leitor.result; mudou(true); };
      leitor.readAsDataURL(f);
    }
    const perguntar = (o) => (GC.confirmar ? GC.confirmar(o) : Promise.resolve(window.confirm(o.titulo)));

    // ---------- eventos ----------
    function ligar() {
      const ap = () => rascunho.aparencia;
      const on = (sel, ev, fn) => el.querySelectorAll(sel).forEach((x) => x.addEventListener(ev, (e) => fn(x, e)));
      // Vale para
      on('[data-nivel]', 'click', async (b) => {
        if (b.dataset.nivel === nivel) return;
        if (mudancas().length && !(await perguntar({ titulo: 'Descartar as mudanças?', texto: 'O que você mudou ainda não foi aplicado. Ao trocar para quem vale, as mudanças se perdem.', sim: 'Descartar e trocar', nao: 'Continuar editando', perigo: true, nota: 'Para guardar, use "Aplicar" antes de trocar.' }))) return;
        carregarNivel(b.dataset.nivel);
        desenhar();
        const f = el.querySelector(`[data-nivel="${nivel}"]`); if (f) f.focus();
      });
      // Prévia: painel, celular ou entrada
      on('[data-vista]', 'click', (b) => { vista = b.dataset.vista; marcar('[data-vista]', 'data-vista', vista, 'aria-pressed'); desenharPrevia(true); });
      // Modelos (a Noite é o escuro; voltar ao claro com a Noite volta ao Atlas)
      on('[data-modelo]', 'click', (b) => {
        const m = b.dataset.modelo;
        ap().modelo = m;
        marcar('[data-modelo]', 'data-modelo', m);
        mudou(false);
      });
      // Cores (bolinhas e a livre)
      const corEscolhida = (attr, valor, aplicarFn) => { aplicarFn(valor.toLowerCase()); marcar(`[${attr}]`, attr, valor.toLowerCase()); el.querySelectorAll(`[${attr}-livre]`).forEach((i) => { i.closest('.pz-cor-livre').classList.toggle('marcada', ![...el.querySelectorAll(`[${attr}]`)].some((x) => x.getAttribute(attr) === valor.toLowerCase())); }); };
      on('[data-cor]', 'click', (b) => { corEscolhida('data-cor', b.dataset.cor, (c) => { ap().cor = c; }); mudou(); });
      on('[data-cor-livre]', 'input', (i) => { corEscolhida('data-cor', i.value, (c) => { ap().cor = c; }); mudou(); });
      on('[data-cor-livre]', 'change', () => mudou('[data-cor-livre]'));
      // Tema, palco, cantos, letra
      on('[data-palco]', 'click', (b) => { ap().palco = !ap().palco; b.setAttribute('aria-checked', String(ap().palco)); mudou(); });
      on('[data-cantos]', 'click', (b) => { ap().cantos = b.dataset.cantos; marcar('[data-cantos]', 'data-cantos', ap().cantos); mudou(); });
      on('[data-fonte]', 'click', (b) => { ap().fonte = b.dataset.fonte; marcar('[data-fonte]', 'data-fonte', ap().fonte); mudou(); });
      // Assistente
      const ia = () => rascunho.marca.assistente;
      on('[data-ia="nome"]', 'input', (i) => { ia().nome = i.value; mudou(); });
      on('[data-genero]', 'click', (b) => { ia().genero = b.dataset.genero; marcar('[data-genero]', 'data-genero', ia().genero, 'aria-pressed'); mudou(); });
      on('[data-ia-cor]', 'click', (b) => { corEscolhida('data-ia-cor', b.getAttribute('data-ia-cor'), (c) => { ia().cor = c; }); mudou(); });
      on('[data-ia-cor-livre]', 'input', (i) => { corEscolhida('data-ia-cor', i.value, (c) => { ia().cor = c; }); mudou(); });
      on('[data-forma]', 'click', (b) => { const tinha = !!ia().foto; ia().forma = b.dataset.forma; ia().foto = null; mudou(tinha ? `[data-forma="${b.dataset.forma}"]` : false); });
      on('[data-ia="foto"]', 'change', (i) => reduzirImagem(i.files[0], 256, GC.FOTO_ASSISTENTE_MAX_BYTES, (url, e) => { if (e) { mostrarErro(e); return; } ia().foto = url; mudou(true); }));
      on('[data-ia="tirar-foto"]', 'click', () => { ia().foto = null; mudou(true); });
      // Nome e logo
      on('input[data-marca]', 'input', (i) => { rascunho.marca[i.dataset.marca] = i.value; mudou(); });
      on('[data-marca-pessoal]', 'click', (b) => { rascunho.marca.permitirPessoal = !rascunho.marca.permitirPessoal; b.setAttribute('aria-checked', String(rascunho.marca.permitirPessoal)); mudou(); });
      on('[data-logo]', 'change', (i) => lerLogo(i.files[0]));
      on('.pz-solta', 'dragover', (s, e) => { e.preventDefault(); s.classList.add("pz-sobre"); });
      on('.pz-solta', 'dragleave', (s) => s.classList.remove("pz-sobre"));
      on('.pz-solta', 'drop', (s, e) => { e.preventDefault(); s.classList.remove("pz-sobre"); if (e.dataTransfer.files[0]) lerLogo(e.dataTransfer.files[0]); });
      on('.pz-logo-tirar', 'click', () => { rascunho.marca.logo = null; mudou('[data-logo]'); });
      on('.pz-marca-original', 'click', async () => {
        if (!(await perguntar({ titulo: 'Restaurar nome e logo de fábrica?', texto: 'O painel e o Portal do Cidadão voltam ao nome "Golden Atlas" e ao logo de fábrica, e cada pessoa volta a poder mudar o fundo da própria tela.', sim: 'Restaurar', nao: 'Cancelar', perigo: true, nota: false }))) return;
        const antes = opcoes.retrato ? opcoes.retrato() : null;
        const r = opcoes.aoRestaurarMarca();
        if (r.ok) { carregarNivel(nivel); desenhar(); if (antes && opcoes.oferecerDesfazer) opcoes.oferecerDesfazer('Nome e logo de fábrica de volta', antes); }
      });
      on('.pz-restaurar-exemplo', 'click', async () => {
        if (!(await perguntar({ titulo: 'Restaurar o exemplo da demonstração?', texto: `Tudo o que foi personalizado em ${estado.cidadeNome} (aparência de todos, das secretarias e de cada pessoa, nome, logo e portal) volta ao exemplo de fábrica.`, sim: 'Restaurar o exemplo', nao: 'Cancelar', perigo: true }))) return;
        const antes = opcoes.retrato ? opcoes.retrato() : null;
        const r = opcoes.aoRestaurarExemplo ? opcoes.aoRestaurarExemplo() : { ok: false };
        if (r.ok) { carregarNivel(nivel); desenhar(); if (antes && opcoes.oferecerDesfazer) opcoes.oferecerDesfazer('O exemplo da demonstração está de volta', antes); }
      });
      // Entrada
      const en = () => rascunho.marca.entrada;
      on('[data-en-estilo]', 'click', (b) => {
        en().estilo = b.dataset.enEstilo;
        marcar('[data-en-estilo]', 'data-en-estilo', en().estilo, 'aria-pressed');
        el.querySelector('.pz-en-imagem').hidden = en().estilo !== 'imagem';
        if (en().estilo === 'imagem' && !en().imagem) el.querySelector('[data-en-imagem]').click();
        if (vista !== 'entrada') { vista = 'entrada'; marcar('[data-vista]', 'data-vista', vista, 'aria-pressed'); }
        mudou();
      });
      on('[data-en-imagem]', 'change', (i) => reduzirImagem(i.files[0], 1600, GC.FUNDO_MAX_BYTES, (url, e) => { if (e) { mostrarErro(e); return; } en().imagem = url; en().estilo = 'imagem'; vista = 'entrada'; mudou(true); }));
      on('[data-en-veu]', 'input', (i) => { en().veu = Number(i.value); el.querySelector('[data-en-veu-txt]').textContent = `${en().veu}%`; mudou(); });
      on('[data-en-trans]', 'click', (b) => {
        en().transicao = b.dataset.enTrans;
        marcar('[data-en-trans]', 'data-en-trans', en().transicao, 'aria-pressed');
        el.querySelector('.pz-tocar').disabled = en().transicao === 'direta';
        mudou();
        tocar();
      });
      const tocar = () => {
        if (!previa) return;
        if (vista !== 'entrada') { vista = 'entrada'; marcar('[data-vista]', 'data-vista', vista, 'aria-pressed'); desenharPrevia(); }
        previa.tocarTransicao(en());
      };
      on('.pz-tocar', 'click', tocar);
      // Portal
      on('[data-segue]', 'click', () => { rascunho.portal.segue = !rascunho.portal.segue; if (!rascunho.portal.segue && rascunho.portal.cor === GC.APARENCIA_PADRAO.cor) rascunho.portal.cor = rascunho.aparencia.cor; mudou('[data-segue]'); });
      on('[data-portal-cor]', 'click', (b) => { corEscolhida('data-portal-cor', b.getAttribute('data-portal-cor'), (c) => { rascunho.portal.cor = c; }); mudou(); });
      on('[data-portal-cor-livre]', 'input', (i) => { corEscolhida('data-portal-cor', i.value, (c) => { rascunho.portal.cor = c; }); mudou(); });
      on('[data-assinatura]', 'click', (b) => { rascunho.portal.assinatura = !rascunho.portal.assinatura; b.setAttribute('aria-checked', String(rascunho.portal.assinatura)); mudou(); });
      on('[data-atendimento]', 'input', (i) => { rascunho.portal.atendimento[i.dataset.atendimento] = i.value; mudou(); });
      // Voltar ao padrão (apaga o nível)
      on('.pz-padrao', 'click', () => {
        const antes = opcoes.retrato ? opcoes.retrato() : null;
        const r = opcoes.aoVoltarPadrao(nivel);
        if (!r.ok) return;
        carregarNivel(nivel);
        desenhar();
        if (antes && opcoes.oferecerDesfazer) opcoes.oferecerDesfazer(nivel === 'prefeitura' ? 'Todos voltaram à marca de fábrica' : 'Este nível voltou a seguir o padrão', antes);
      });
      // Barra de aplicar
      on('.pz-descartar', 'click', () => { carregarNivel(nivel); desenhar(); const b = el.querySelector('.pz-aplicar-btn'); if (b) b.blur(); if (GC.avisoDesfazer) GC.avisoDesfazer('Mudanças descartadas.', true); });
      on('.pz-aplicar-btn', 'click', aplicar);
    }

    function aplicar() {
      const lista = mudancas();
      const falha = (texto, sel) => { erro = { texto }; atualizar(); const f = sel && el.querySelector(sel); if (f) f.focus(); };
      if (!lista.length) { falha('Nada mudou ainda. Escolha um modelo, uma cor ou a letra e aplique.'); return; }
      if (podeMarca() && !String(rascunho.marca.nome || '').trim()) { falha('Digite o nome da plataforma.', '[data-marca="nome"]'); return; }
      if (podeMarca() && GC.conferirNomeAssistente(rascunho.marca.assistente.nome)) { falha('Confira o nome da assistente.', '[data-ia="nome"]'); return; }
      const antes = opcoes.retrato ? opcoes.retrato() : null;
      const mPortal = mudouPortal(lista);
      const mPainel = mudouPainel(lista);
      const portal = noPortal();
      // O portal primeiro: se o atendimento tiver erro, nada é salvo e a aba do portal mostra onde.
      if (mPortal) {
        const p = rascunho.portal;
        const rp = opcoes.aoAplicarPortal({ segue: p.segue, aparencia: p.segue ? null : Object.assign({}, rascunho.aparencia, { cor: p.cor }), atendimento: p.atendimento, assinatura: p.assinatura });
        if (!rp.ok) {
          if (rp.motivo === 'atendimento') {
            errosPortal = rp.erros;
            if (!portal) { alvo = 'portal'; desenhar(); }
            else desenhar();
            falha('Confira os dados do atendimento ao cidadão.', `[data-atendimento="${Object.keys(rp.erros)[0]}"]`);
          } else falha('Você não tem permissão para mudar o Portal do Cidadão.');
          return;
        }
      }
      if (mPainel) {
        const r = opcoes.aoAplicar({ nivel, aparencia: rascunho.aparencia, marca: podeMarca() ? rascunho.marca : null });
        if (!r.ok) { falha('Você não tem permissão para mudar este nível.'); return; }
      }
      const rotulo = portal || (mPortal && !mPainel) ? 'Portal do Cidadão atualizado' : NIVEL[nivel].feito(estado && estado.nomeArea);
      carregarNivel(nivel);
      desenhar();
      if (antes && opcoes.oferecerDesfazer) opcoes.oferecerDesfazer(rotulo, antes);
    }

    return {
      // extra.alvo: 'portal' (#/personalizar/portal) ou null. extra.recarregar: relê tudo (depois do "Desfazer").
      mostrar(e, extra = {}) {
        const trocouUsuario = !estado || !e.usuario || !estado.usuario || estado.usuario.id !== e.usuario.id;
        estado = e;
        const novoAlvo = extra.alvo === 'portal' ? 'portal' : 'painel';
        alvo = novoAlvo;
        if (!niveis().length) { desenhar(); return; }
        if (trocouUsuario || !nivel || !niveis().includes(nivel) || extra.recarregar) carregarNivel(niveis().includes(nivel) ? nivel : niveis()[0]);
        else if (alvo === 'portal' && nivel !== 'prefeitura') carregarNivel('prefeitura');
        else if (!mudancas().length) carregarNivel(nivel);
        desenhar();
      },
    };
  };
})(window.GC = window.GC || {});
