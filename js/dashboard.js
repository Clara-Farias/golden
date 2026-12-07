(function (GC) {
  // Menu em trilho flutuante (navegação entre telas), números-chave do cabeçalho,
  // contadores do menu e o cartão de pulso (usado no widget e na visão geral).
  // Números do topo, sobre o mapa ao lado de Agora / +6 h / +24 h (protótipo docs/propostas/v2/mapa.html): duas placas
  // pastel que contam com todos os filtros do mapa. rotulo: [singular, plural]; recorte: o que o clique liga.
  const NUMEROS = [
    // Sem recorte: clicar tira o recorte ligado e mostra todas as abertas (com os outros filtros).
    { chave: 'abertas', rotulo: ['aberta', 'abertas'], placa: 'pessego', dica: 'Mostrar todas as abertas (tira o recorte)' },
    { chave: 'estouradas', rotulo: ['fora do prazo', 'fora do prazo'], placa: 'lavanda', recorte: 'estourado', dica: 'Mostrar só as que estão fora do prazo' },
  ];
  const esc = (t) => GC.escaparHtml(t);
  const area = (id) => GC.data.areas.find((a) => a.id === id);
  // Largura a partir da qual o menu aberto empurra o conteúdo (a mesma do @media em css/v3.css).
  GC.MENU_EMPURRA = '(min-width: 1100px)';

  // Número que conta até o valor (o efeito do data-contar de js/pecas-v2.js, mas a cada mudança, partindo do valor
  // de antes). Uma animação por elemento: a nova cancela a anterior (duas renderizações seguidas não deixam o valor
  // velho por último). Sem movimento, só escreve. Também usado pelas placas de urgência do painel do mapa.
  const reduzirMovimento = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  GC.contarNumero = function (el, para, { de = null, ms = 500, sufixo = '' } = {}) {
    if (!el) return;
    const fim = Number(para) || 0;
    const fmt = (v) => Math.round(v).toLocaleString('pt-BR') + sufixo;
    const vez = (el._contagem = (el._contagem || 0) + 1);
    const inicio = de === null ? Number(el.dataset.valor) || 0 : Number(de) || 0;
    el.dataset.valor = String(fim);
    if (inicio === fim || reduzirMovimento() || typeof requestAnimationFrame !== 'function') { el.textContent = fmt(fim); return; }
    const t0 = performance.now();
    const passo = (agora) => {
      if (el._contagem !== vez) return;
      const t = Math.min(1, (agora - t0) / ms);
      el.textContent = fmt(inicio + (fim - inicio) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };

  // Seletor de bairro (usado no Painel e na visão geral das secretarias).
  GC.seletorBairro = function (aoSelecionar) {
    const label = document.createElement('label');
    label.className = 'seletor-bairro';
    label.innerHTML = `📍 Bairro <select aria-label="Bairro"><option value="">Cidade inteira</option>${GC.data.bairros.slice().sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')).map((b) => `<option value="${b.id}">${esc(b.nome)}</option>`).join('')}</select>`;
    const select = label.querySelector('select');
    select.onchange = () => aoSelecionar(select.value || null);
    return { el: label, marcar: (id) => { select.value = id || ''; } };
  };

  GC.criarDashboard = function (el, opcoes) {
    const { aoIr, aoClicarNumero } = opcoes;

    // ---- menu de telas ----
    // As telas que o perfil abre (js/perfil.js recorta: setor, as da pasta; cidadão, "Para você" e o mapa). Daqui
    // saem o trilho (a casa, Alertas e as de TRILHO) e o lançador "Todas as funções" (o resto). Alertas não está
    // aqui: o trilho o põe pela tela `alertas`. Indicadores, Auditoria, Usuários e Dados também não: moram no
    // lançador pelo telas.js e pelos botões data-lancador do menu ⋯.
    const ITENS_GESTOR = [
      { rota: { tela: 'painel' }, emoji: '🗺', nome: 'Mapa' },
      { rota: { tela: 'crise', id: null }, emoji: '🚨', nome: 'Gabinete de crise' },
      { rota: { tela: 'secretarias' }, emoji: '🏛', nome: 'Secretarias', inclui: ['secretaria'] },
      { rota: { tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30' }, emoji: '📄', nome: 'Relatórios' },
      { rota: { tela: 'cruzamento' }, emoji: '📊', nome: 'Cruzamento de dados' },
      { rota: { tela: 'tempo', modo: 'comparar', acao: null }, emoji: '🕒', nome: 'Linha do tempo' },
      { rota: { tela: 'sazonal' }, emoji: '📅', nome: 'Calendário sazonal' },
      { rota: { tela: 'entregas' }, emoji: '📦', nome: 'Agenda de entregas' },
      { rota: { tela: 'metas', area: null }, emoji: '🎯', nome: 'Plano de governo' },
      { rota: { tela: 'contratos', id: null }, emoji: '📑', nome: 'Contratos' },
      { rota: { tela: 'orcamento', area: null }, emoji: '🏦', nome: 'Orçamento' },
      { rota: { tela: 'tarefas', id: null }, emoji: '📋', nome: 'Demandas' },
      // Comunicação: só para quem escreve publicações (gestor geral e assessoria; js/perfil.js filtra por permissoes).
      { rota: { tela: 'comunicacao' }, emoji: '📢', nome: 'Comunicação', permissoes: ['comunicacao.escrever'] },
    ];
    const ITENS = GC.menuDoPerfil ? GC.menuDoPerfil(ITENS_GESTOR) : ITENS_GESTOR;
    el.menu.innerHTML = '<div class="menu-marca"><button type="button" class="menu-alternar" aria-expanded="false">☰</button><img class="logo logo-atlas" src="identidade-visual/logo/svg/reduzida-escuro.svg" alt="Golden Atlas" width="103" height="30"><img class="logo-simbolo" src="identidade-visual/logo/svg/simbolo-claro.svg" alt="Golden Atlas" width="36" height="36"></div>';
    const itens = [];

    // Menu recolhível (☰). Em tela larga (GC.MENU_EMPURRA) ele abre expandido de fábrica e empurra o cabeçalho e os
    // controles (css/v3.css troca --esq), para quem chega ver tudo o que existe além do mapa; a escolha fica no
    // navegador (gc.menu.expandido). Em tela estreita começa recolhido e, aberto, flutua por cima: clique fora e Esc recolhem.
    const app = document.querySelector('.app');
    const btnMenu = el.menu.querySelector('.menu-alternar');
    const CHAVE_MENU = 'gc.menu.expandido';
    const largo = window.matchMedia ? window.matchMedia(GC.MENU_EMPURRA) : { matches: false, addEventListener() {} };
    function recolherMenu(valor, { guardar = false } = {}) {
      app.classList.toggle('menu-recolhido', valor);
      btnMenu.title = valor ? 'Expandir o menu' : 'Recolher o menu';
      btnMenu.setAttribute('aria-label', btnMenu.title);
      btnMenu.setAttribute('aria-expanded', String(!valor));
      if (guardar && largo.matches) { try { localStorage.setItem(CHAVE_MENU, valor ? 'nao' : 'sim'); } catch (e) { /* sem armazenamento */ } }
      // A faixa de cima mudou de largura: o mapa e os widgets fixados se reajustam.
      window.dispatchEvent(new Event('resize'));
    }
    const expandidoDeFabrica = () => { let v = null; try { v = localStorage.getItem(CHAVE_MENU); } catch (e) { /* sem armazenamento */ } return largo.matches && v !== 'nao'; };
    btnMenu.onclick = () => recolherMenu(!app.classList.contains('menu-recolhido'), { guardar: true });
    recolherMenu(!expandidoDeFabrica());
    largo.addEventListener('change', () => recolherMenu(!expandidoDeFabrica()));
    // Tela estreita: clique fora do menu aberto e Esc recolhem (aberto, ele cobre o título das telas).
    document.addEventListener('click', (ev) => {
      if (!largo.matches && !app.classList.contains('menu-recolhido') && !el.menu.contains(ev.target)) recolherMenu(true);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !largo.matches && !app.classList.contains('menu-recolhido')) { recolherMenu(true); btnMenu.focus(); }
    });
    // Só em tela estreita escolher um destino recolhe o menu (aberto, ele cobre a tela). Em tela larga o aberto
    // empurra o conteúdo e é a escolha guardada da pessoa: fica como está.
    const recolherSeEstreito = () => { if (!largo.matches && !app.classList.contains('menu-recolhido')) recolherMenu(true); };
    function criarItem(i, destino) {
      const b = document.createElement('a');
      b.className = `menu-item${i.crise ? ' menu-crise' : ''}`;
      b.dataset.tela = i.rota.tela;
      if (i.celular) b.dataset.celular = '';
      b.href = GC.hashDe(i.rota);
      b.title = i.nome;
      b.innerHTML = `<span class="menu-emoji">${i.icone ? `<i class="ti ti-${i.icone}" aria-hidden="true"></i>` : i.emoji}</span><span class="menu-nome">${esc(i.nome)}</span>`;
      b.onclick = (e) => { e.preventDefault(); recolherSeEstreito(); aoIr(i.rota); };
      itens.push({ b, i });
      destino.appendChild(b);
    }

    // Trilho (nova base do painel, docs/propostas/inicio-base-v2.html): a casa, Alertas, a sala de crise (enquanto
    // houver gabinete em crise), a tela de abertura do perfil e as de TRILHO, na ordem daqui, quando o perfil as
    // tem; tudo o mais mora no lançador "Todas as funções" (js/lancador.js), aberto pelo botão Funções logo abaixo.
    // `inclui` deixa o destino aceso nas telas que moram dentro dele (Plano: entregas; Finanças: contratos).
    // `celular`: a ordem de importância na barra de baixo do celular, que só cabe NO_CELULAR destinos (os outros
    // continuam no lançador). A pasta vem primeiro para o setor; para a cidade, Plano e Finanças.
    const TRILHO = [
      { telas: ['secretarias', 'secretaria'], nome: 'Secretarias', nomePasta: 'Secretaria', icone: 'building-community', celular: { pasta: 1, cidade: 3 } },
      { telas: ['metas'], nome: 'Plano', icone: 'target-arrow', inclui: ['entregas', 'indicadores'], celular: { pasta: 2, cidade: 1 } },
      { telas: ['orcamento'], nome: 'Finanças', icone: 'coin', inclui: ['contratos'], celular: { pasta: 3, cidade: 2 } },
      { telas: ['relatorios'], nome: 'Relatórios', icone: 'file-analytics', celular: { pasta: 4, cidade: 4 } },
    ];
    const NO_CELULAR = 4;
    let atencaoMenu = {};
    let funcoes = []; // os itens do menu que ficaram fora do trilho (o lançador os lista)
    let noTrilho = []; // os destinos do trilho (o lançador também os acha na busca)
    let crise = null; // { id } do gabinete em crise (js/app/modo-crise.js), que ganha lugar no trilho
    let btnFuncoes = null;
    const visaoMenu = () => (GC.visaoDe ? GC.visaoDe(GC.perfil) : 'cidade');
    const abreTela = (t) => { const ts = GC.telasDoPerfil ? GC.telasDoPerfil() : null; return !ts || ts.includes(t); };
    function montarMenu() {
      el.menu.querySelectorAll('.menu-item, .menu-grupo, .menu-fim, .menu-pilula').forEach((x) => x.remove());
      itens.length = 0;
      funcoes = [];
      btnFuncoes = null;
      // O perfil do cidadão (prévia do portal) continua com o menu curto de sempre.
      if (visaoMenu() === 'portal') { ITENS.forEach((i) => criarItem(i, el.menu)); return; }
      const uso = GC.usoAtual ? GC.usoAtual() : null;
      const semMapa = !!uso && uso.modo !== 'mapa';
      const lista = ITENS.filter((i) => !i.grupo);
      const mapa = lista.find((i) => i.rota.tela === 'painel');
      const casa = semMapa ? { rota: { tela: 'inicio' }, icone: 'home', nome: 'Início' } : mapa ? Object.assign({}, mapa, { icone: 'map-2' }) : null;
      const usados = new Set();
      // [item, importância no celular]: os NO_CELULAR mais importantes ficam na barra de baixo.
      const trilho = [];
      if (casa) trilho.push([casa, 0]);
      if (!semMapa && mapa) usados.add(mapa);
      if (abreTela('alertas')) trilho.push([{ rota: { tela: 'alertas' }, icone: 'bell', nome: 'Alertas', contador: true }, 0]);
      // Gabinete em crise: a sala ganha lugar logo depois de Alertas (a lista de gabinetes continua no lançador).
      if (crise && abreTela('crise')) trilho.push([{ rota: { tela: 'crise', id: crise.id }, icone: 'urgent', nome: 'Sala de crise', crise: true }, 0]);
      // Perfil com tela de abertura própria (a assessoria: Comunicação) leva essa tela ao trilho, logo depois.
      const casaPerfil = GC.casaDoPerfil ? GC.casaDoPerfil(GC.perfil) : null;
      const daCasa = casaPerfil && lista.find((x) => x.rota.tela === casaPerfil);
      if (daCasa) { usados.add(daCasa); trilho.push([Object.assign({}, daCasa, { icone: ({ comunicacao: 'speakerphone' })[casaPerfil] }), 0]); }
      const visao = visaoMenu() === 'pasta' ? 'pasta' : 'cidade';
      TRILHO.forEach((d) => {
        const i = lista.find((x) => !usados.has(x) && d.telas.includes(x.rota.tela));
        if (!i) return;
        usados.add(i);
        // nomeLongo: o nome de antes ("Orçamento", "Plano de governo"), que a busca do lançador também acha.
        trilho.push([Object.assign({}, i, { nome: i.rota.tela === 'secretaria' ? d.nomePasta : d.nome, nomeLongo: i.nome, icone: d.icone, inclui: [...(i.inclui || []), ...(d.inclui || [])] }), d.celular[visao]]);
      });
      // Ordem estável por importância: a casa, Alertas, a sala e a casa do perfil (0) antes das de TRILHO.
      trilho.map((x, k) => [x, k]).sort((a, b) => a[0][1] - b[0][1] || a[1] - b[1]).slice(0, NO_CELULAR).forEach(([x]) => { x[0].celular = true; });
      // Identidade v2: os destinos do trilho numa pílula tinta (no modo Mapa, display: contents, nada muda).
      const pilula = document.createElement('div');
      pilula.className = 'menu-pilula';
      el.menu.appendChild(pilula);
      trilho.forEach(([i]) => criarItem(i, pilula));
      noTrilho = trilho.map(([i]) => i);
      funcoes = lista.filter((i) => !usados.has(i));
      // Funções logo abaixo dos destinos (perto deles, não no pé) e, no pé, a conta (o mesmo menu ⋯, js/app/cabecalho.js).
      const fim = document.createElement('div');
      fim.className = 'menu-fim';
      fim.innerHTML = `<button type="button" class="menu-item menu-funcoes" id="menu-funcoes" aria-haspopup="dialog" aria-controls="lancador"><span class="menu-emoji"><i class="ti ti-layout-grid" aria-hidden="true"></i></span><span class="menu-nome">Funções</span></button>
        <button type="button" class="menu-conta" id="menu-conta-btn" aria-haspopup="true" aria-controls="menu-mais"><i class="ti ti-user" aria-hidden="true"></i></button>`;
      el.menu.appendChild(fim);
      btnFuncoes = fim.querySelector('.menu-funcoes');
      btnFuncoes.onclick = () => { recolherSeEstreito(); if (opcoes.aoFuncoes) opcoes.aoFuncoes(btnFuncoes); };
      const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
      const conta = fim.querySelector('.menu-conta');
      if (u && u.iniciais) conta.textContent = u.iniciais;
      conta.setAttribute('aria-label', u ? `Abrir a conta de ${u.nome} e mais opções` : 'Abrir a conta e mais opções');
      marcarFuncoes();
    }
    // O botão Funções fica sem selo (pedido de 1º/12): o número de cada função aparece dentro do lançador.
    function marcarFuncoes() {
      if (!btnFuncoes) return;
      btnFuncoes.title = 'Todas as funções';
      const s = btnFuncoes.querySelector('.menu-pedem');
      if (s) s.remove();
    }
    // { tela: número } de GC.atencaoPorTela: o selo em cada item e a soma no botão Funções.
    function marcarAtencaoMenu(mapa) {
      atencaoMenu = mapa || {};
      itens.forEach(({ b, i }) => {
        let s = b.querySelector('.menu-pedem');
        const k = i.contador ? 0 : atencaoMenu[i.rota.tela] || 0;
        if (!k) { if (s) s.remove(); return; }
        if (!s) { s = document.createElement('span'); s.className = 'menu-pedem'; b.appendChild(s); }
        s.textContent = k;
      });
      marcarFuncoes();
    }
    montarMenu();

    function marcarTela(rota) {
      itens.forEach(({ b, i }) => {
        // Aceso pela tela, seja qual for o resto da rota (tipo do relatório, pasta, gabinete...), e nas telas
        // que moram dentro do destino (`inclui`: Secretarias na página de uma secretaria, Plano nas entregas).
        const ativo = i.rota.tela === rota.tela || (i.inclui || []).includes(rota.tela);
        b.classList.toggle('ativo', ativo);
        if (ativo) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
      });
    }

    // Contador do item "Alertas": quantas precisam de atenção agora (o mesmo número do bloco). O mesmo selo
    // .menu-pedem dos outros itens: uma cor só para "pede você" no menu e no lançador.
    let contadorAlertas = 0;
    function marcarContadorAlertas(n) {
      contadorAlertas = n || 0;
      const item = itens.find(({ i }) => i.contador);
      if (!item) return;
      let s = item.b.querySelector('.menu-pedem');
      if (!contadorAlertas) { if (s) s.remove(); return; }
      if (!s) { s = document.createElement('span'); s.className = 'menu-pedem'; s.setAttribute('aria-hidden', 'true'); item.b.appendChild(s); }
      s.textContent = contadorAlertas;
      item.b.setAttribute('aria-label', `Alertas: ${contadorAlertas} ${contadorAlertas === 1 ? 'precisa' : 'precisam'} de você`);
    }

    // Gabinete em crise (js/app/modo-crise.js): { id } ou null. Só remonta quando muda.
    function marcarCrise(g) {
      const novo = g && g.id ? { id: g.id } : null;
      if ((crise && crise.id) === (novo && novo.id)) return;
      crise = novo;
      remontarMenu();
    }

    // ---- números do topo (placas pastel sobre o mapa, ao lado de Agora / +6 h / +24 h) ----
    el.kpis.innerHTML = NUMEROS.map((n) => `
      <button type="button" class="faixa-num placa-num ${n.placa}" data-numero="${n.chave}" title="${n.dica}"><b class="num" data-chave="${n.chave}">0</b><span class="fn-rot">${n.rotulo[1]}</span><i class="ti ti-x fn-x" aria-hidden="true"></i></button>`).join('');
    el.kpis.querySelectorAll('[data-numero]').forEach((b) => {
      const n = NUMEROS.find((x) => x.chave === b.dataset.numero);
      b.onclick = () => aoClicarNumero(n.recorte || null, n.chave);
    });

    // Dica e rótulo do leitor de tela: ligado, o número diz que o clique tira o filtro (o × mostra o mesmo).
    const anteriores = {};
    function rotular(b) {
      const n = NUMEROS.find((x) => x.chave === b.dataset.numero);
      const v = anteriores[n.chave] || 0;
      const nome = n.rotulo[v === 1 ? 0 : 1];
      const ativo = b.classList.contains('ativo');
      b.title = ativo ? `Tirar o filtro: ${n.rotulo[1]}` : n.dica;
      b.setAttribute('aria-label', `${v.toLocaleString('pt-BR')} ${nome}. ${ativo ? 'Filtro ligado; clique para tirar' : n.dica}`);
    }

    // Realça o número cujo recorte está ativo (só "fora do prazo" filtra; "abertas" tira o recorte).
    function marcarRecorte(recorte) {
      NUMEROS.forEach((n) => {
        const b = el.kpis.querySelector(`[data-numero="${n.chave}"]`);
        const ativo = !!n.recorte && n.recorte === recorte;
        b.classList.toggle('ativo', ativo);
        if (n.recorte) b.setAttribute('aria-pressed', String(ativo));
        rotular(b);
      });
    }

    // numeros: { abertas, estouradas }, contados com todos os filtros do mapa (render de js/app.js). Cada mudança
    // conta do valor de antes até o novo; a concordância segue o valor final.
    function atualizarFaixa(numeros) {
      NUMEROS.forEach((n) => {
        const v = Number(numeros && numeros[n.chave]) || 0;
        const alvo = el.kpis.querySelector(`[data-chave="${n.chave}"]`);
        if (anteriores[n.chave] !== v) GC.contarNumero(alvo, v, { de: anteriores[n.chave] || 0 });
        anteriores[n.chave] = v;
        const b = alvo.parentElement;
        b.classList.toggle('zero', v === 0);
        b.querySelector('.fn-rot').textContent = n.rotulo[v === 1 ? 0 : 1];
        rotular(b);
      });
    }

    function marcarNumero(chave, ativo) {
      const b = el.kpis.querySelector(`[data-numero="${chave}"]`);
      if (!b) return; // número que não está no cabeçalho (ex.: satisfação)
      b.classList.toggle('ativo', ativo);
      b.setAttribute('aria-pressed', String(ativo));
      rotular(b);
    }

    // Remontar (o jeito de usar mudou) mantém a tela marcada.
    let ultimaRota = null;
    const marcarTelaOriginal = marcarTela;
    const marcarTelaGuardando = (rota) => { ultimaRota = rota; marcarTelaOriginal(rota); };
    function remontarMenu() { montarMenu(); if (ultimaRota) marcarTelaOriginal(ultimaRota); marcarAtencaoMenu(atencaoMenu); marcarContadorAlertas(contadorAlertas); }
    // funcoes(): os itens do menu fora do trilho, para o lançador; trilho(): os destinos do trilho (o lançador os acha
    // na busca e mostra os que não cabem na barra do celular); atencao(): { tela: número } do último marcar.
    return { recolherMenu, marcarTela: marcarTelaGuardando, atualizarFaixa, marcarContadorAlertas, marcarCrise, marcarRecorte, marcarNumero, remontarMenu, marcarAtencaoMenu,
      funcoes: () => funcoes.slice(), trilho: () => noTrilho.slice(), atencao: () => Object.assign({}, atencaoMenu) };
  };

  // HTML de um cartão de pulso (Painel e visão geral das secretarias).
  // comNome: mostra a secretaria dona do indicador.
  GC.cartaoPulso = function (p, { comNome = false } = {}) {
    const a = area(p.area);
    const tom = p.neutro ? 'neutro' : p.positivo ? 'melhor' : 'pior';
    return `<button type="button" class="pulso status-${p.status}" data-pulso="${p.area}" title="${p.fonte ? `Fonte: ${esc(p.fonte)} · ` : ''}Abrir a página: ${esc(a.secretaria.nome)}">
      ${comNome ? `<span class="pulso-dono">${esc(a.nome)}</span>` : ''}
      <span class="pulso-rotulo">${a.secretaria.emoji} ${esc(p.rotulo)}</span>
      <b>${esc(p.nivel)}</b>
      <span class="pulso-var ${tom}">${esc(p.variacao)}${p.periodo ? ` ${p.periodo}` : ''}</span>
    </button>`;
  };
})(window.GC = window.GC || {});
