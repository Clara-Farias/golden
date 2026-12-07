/* Atlas v2 · base comum das telas de proposta (casca, ícones, cidade, utilidades). */
(() => {
  'use strict';
  const V2 = window.V2 = {};
  const $ = V2.$ = (s, el = document) => el.querySelector(s);
  V2.$$ = (s, el = document) => [...el.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  V2.reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  V2.mouse = matchMedia('(pointer: fine)').matches;
  V2.el = (t, a = {}) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
  V2.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  V2.ic = (id, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  V2.fmt = (v, dec = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });

  /* ---------------- ícones (traço Tabler, 24, 1,8) ---------------- */
  const ICONES = {
    casa: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
    sino: '<path d="M6 16V11a6 6 0 1112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>',
    predio: '<path d="M4 20h16"/><path d="M6 20V8l6-4 6 4v12"/><path d="M10 20v-4h4v4"/>',
    alvo: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
    moeda: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6v2M12 16v2"/>',
    relatorio: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 17v-3M13 17v-5M16 17v-2"/>',
    busca: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    seta: '<path d="M7 17L17 7"/><path d="M9 7h8v8"/>',
    direita: '<path d="M9 6l6 6-6 6"/>', esquerda: '<path d="M15 6l-6 6 6 6"/>', baixo: '<path d="M6 9l6 6 6-6"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>', pausa: '<path d="M8 5v14M16 5v14"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    maia: '<g fill="currentColor" stroke="none"><circle cx="12" cy="5.5" r="2.1"/><circle cx="17.6" cy="9" r="1.6"/><circle cx="6.6" cy="9.6" r="1.7"/><circle cx="12.6" cy="12.4" r="1.3"/><circle cx="16.8" cy="15.6" r="1.9"/><circle cx="8" cy="16.2" r="1.4"/><circle cx="12.4" cy="19" r="1.1"/></g>',
    paleta: '<path d="M12 21a9 9 0 110-18c5 0 9 3.6 9 8a4 4 0 01-4 4h-2a2 2 0 00-1 3.7A1.6 1.6 0 0112 21z"/><circle cx="7.5" cy="11" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16.5" cy="11" r="1"/>',
    ajustes: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    relogio: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    calendario: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    cruzar: '<path d="M4 7h11l-3-3M20 17H9l3 3"/>',
    camadas: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>',
    filtro: '<path d="M4 5h16l-6 8v5l-4 2v-7z"/>',
    mapa: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    olho: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    cadeado: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    troca: '<path d="M7 4L4 7l3 3M4 7h12a4 4 0 014 4M17 20l3-3-3-3M20 17H8a4 4 0 01-4-4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', mais: '<path d="M12 5v14M5 12h14"/>', menos: '<path d="M5 12h14"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    chuva: '<path d="M7 15a4 4 0 01-.5-8 5.5 5.5 0 0110.6 1A3.5 3.5 0 0117 15"/><path d="M9 18l-1 2M13 18l-1 2M17 18l-1 2"/>',
    leito: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 00-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
    escola: '<path d="M3 9l9-5 9 5-9 5z"/><path d="M7 11v5c3 2 7 2 10 0v-5"/>',
    obra: '<path d="M4 18h16M6 18v-3a6 6 0 0112 0v3M12 9V6M10 6h4"/>',
    onibus: '<rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8 20v-3M16 20v-3"/><circle cx="8.5" cy="14" r=".8"/><circle cx="15.5" cy="14" r=".8"/>',
    caminhao: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    remedio: '<rect x="4" y="9" width="16" height="7" rx="3.5" transform="rotate(-45 12 12.5)"/><path d="M9.5 9.5l5 5"/>',
    alerta: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
    moradia: '<path d="M3 11l9-7 9 7M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
    evento: '<path d="M4 20l5-14 9 9z"/><path d="M14 4l1 2M19 8l2-1M17 3l-1 3"/>',
    loja: '<path d="M4 9l1-5h14l1 5M4 9v11h16V9M4 9h16"/><path d="M9 20v-6h6v6"/>',
    escudo: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
    transito: '<rect x="8" y="3" width="8" height="18" rx="3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="16.5" r="1.3"/>',
    virus: '<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    reparticao: '<path d="M3 20h18M5 20V10M19 20V10M9 20v-6M15 20v-6M3 10l9-6 9 6z"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    lua: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
    letra: '<path d="M4 19l5-14h2l5 14M6.5 13h7M17 19v-6M15 15h4"/>',
    tela: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>',
    celular: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
    mira: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    estrela: '<path d="M12 4l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 15.8l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
    desfazer: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
    grade: '<rect x="4" y="4" width="6" height="6" rx="2"/><rect x="14" y="4" width="6" height="6" rx="2"/><rect x="4" y="14" width="6" height="6" rx="2"/><rect x="14" y="14" width="6" height="6" rx="2"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    tabela: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 10h16M4 15h16M10 10v10"/>',
    curva: '<path d="M4 19l5-7 4 4 7-10"/>', colunas: '<rect x="4" y="4" width="7" height="16" rx="2"/><rect x="13" y="4" width="7" height="16" rx="2"/>',
    diferenca: '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
    baixar: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>', link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>',
    pino: '<path d="M12 21s-6-5.3-6-10a6 6 0 0112 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>',
    circulo: '<circle cx="12" cy="12" r="7"/>', voz: '<path d="M5 9v6h4l5 4V5L9 9z"/><path d="M17 9a4 4 0 010 6"/>',
    funcoes: '<rect x="4" y="4" width="6" height="6" rx="2"/><rect x="14" y="4" width="6" height="6" rx="2"/><rect x="4" y="14" width="6" height="6" rx="2"/><rect x="14" y="14" width="6" height="6" rx="2"/>',
    pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>', equipe: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0112 0M15 20a4.5 4.5 0 016-4.2"/>',
  };
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(ICONES).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('')}
    <pattern id="hach-clima" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.4" height="6" style="fill:var(--clima)"/></pattern>
    <pattern id="hach-tensa" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.6" height="7" fill="#f2643f" opacity=".6"/></pattern>
  </defs></svg>`);

  /* ---------------- casca: palco, barra da demonstração, moldura, trilho ---------------- */
  const TELAS = [
    { id: 'inicio', nome: 'Início', href: '../identidade-v2.html' },
    { id: 'mapa', nome: 'Mapa', href: 'mapa.html' },
    { id: 'tempo', nome: 'Tempo', href: 'linha-do-tempo.html' },
    { id: 'cruzamento', nome: 'Cruzamento', href: 'cruzamento.html' },
    { id: 'plano', nome: 'Plano', href: 'plano.html' },
    { id: 'alertas', nome: 'Alertas', href: 'alertas.html' },
    { id: 'crise', nome: 'Gabinete', href: 'gabinete.html' },
    { id: 'personalizar', nome: 'Personalização', href: 'personalizacao.html' },
  ];
  const TRILHO = [
    ['casa', 'Início', '../identidade-v2.html', 'inicio'], ['mapa', 'Mapa', 'mapa.html', 'mapa'], ['sino', 'Central de alertas', 'alertas.html', 'alertas'],
    ['relogio', 'Linha do tempo', 'linha-do-tempo.html', 'tempo'], ['cruzar', 'Cruzamento de dados', 'cruzamento.html', 'cruzamento'],
    ['alvo', 'Plano de governo', 'plano.html', 'plano'], ['escudo', 'Gabinete de crise', 'gabinete.html', 'crise'], ['moeda', 'Finanças', '#', ''],
  ];
  V2.casca = function ({ ativa, semTopo }) {
    const tela = $('#tela');
    const palco = document.createElement('main');
    palco.className = 'palco';
    palco.innerHTML = `<div class="palco-bolhas" aria-hidden="true"><span></span><span></span></div>
      <svg class="palco-curvas" viewBox="0 0 1440 1000" preserveAspectRatio="none" aria-hidden="true"><path d="M-40 760 C220 640 360 820 620 700 S1040 520 1480 640"/><path d="M-40 820 C240 700 400 880 660 760 S1080 590 1480 700"/><path d="M-40 160 C200 240 420 60 700 150 S1160 280 1480 100"/></svg>
      <div class="demo">
        <a class="demo-titulo" href="index.html"><img src="../../../identidade-visual/logo/svg/simbolo-claro.svg" alt=""><div><b>Atlas v2 · telas</b><span>Proposta de aplicação da identidade</span></div></a>
        <nav class="demo-telas" aria-label="Telas da proposta">${TELAS.map((t) => `<a href="${t.href}"${t.id === ativa ? ' aria-current="page"' : ''}>${t.nome}</a>`).join('')}</nav>
        <div class="seg vidro p" id="seg-clima" role="group" aria-label="Simular o clima da cidade">
          <span class="seg-ind" aria-hidden="true"></span>
          <button type="button" data-clima="tranquila" aria-pressed="true"><i class="ponto" style="background:var(--c-tranquila)"></i>Tranquila</button>
          <button type="button" data-clima="normal" aria-pressed="false"><i class="ponto" style="background:var(--c-normal)"></i>Normal</button>
          <button type="button" data-clima="tensa" aria-pressed="false"><i class="ponto" style="background:var(--c-tensa)"></i>Tensa</button>
        </div>
      </div>
      <div class="moldura">
        <nav class="trilho" aria-label="Navegação">
          <div class="logo"><img src="../../../identidade-visual/logo/svg/simbolo-claro.svg" alt="Golden Atlas"></div>
          <div class="trilho-pilula">${TRILHO.map(([ic, nome, href, id]) => `<a href="${href}" aria-label="${nome}"${id === ativa ? ' aria-current="page"' : ''}>${V2.ic(ic)}${id === 'mapa' ? '<i class="selo"></i>' : ''}</a>`).join('')}</div>
          <div class="trilho-fim"><a class="btn-circ" href="personalizacao.html" aria-label="Personalização"${ativa === 'personalizar' ? ' style="background:var(--tinta);color:#fff;border:0"' : ''}>${V2.ic('paleta')}</a></div>
        </nav>
        <section class="principal" id="principal"></section>
      </div>
      <p class="pe"><span>Protótipo de proposta · dados fictícios de Vila Dourada.</span><a href="../../../identidade-visual/aplicacao-v2.md">Leia a análise</a><a href="../../../identidade-visual/manual-v2/index.html">Manual v2</a></p>`;
    tela.parentNode.insertBefore(palco, tela);
    $('#principal', palco).appendChild(tela);
    tela.hidden = false;
    // clima
    const seg = $('#seg-clima', palco);
    const salvo = (() => { try { return localStorage.getItem('v2.clima'); } catch { return null; } })();
    V2.clima = salvo || 'tranquila';
    document.documentElement.dataset.clima = V2.clima;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.clima === V2.clima));
    V2.segmentado(seg, (b) => {
      V2.clima = b.dataset.clima; document.documentElement.dataset.clima = V2.clima;
      try { localStorage.setItem('v2.clima', V2.clima); } catch { /* sem armazenamento */ }
      document.dispatchEvent(new CustomEvent('v2:clima', { detail: V2.clima }));
    });
    requestAnimationFrame(() => document.body.classList.add('entrou'));
  };

  /* controle segmentado com indicador que desliza; o atributo de estado é aria-pressed */
  V2.segmentado = function (seg, aoEscolher) {
    let ind = seg.querySelector('.seg-ind');
    if (!ind) { ind = document.createElement('span'); ind.className = 'seg-ind'; ind.setAttribute('aria-hidden', 'true'); seg.prepend(ind); }
    const mover = () => {
      const b = seg.querySelector('button[aria-pressed="true"]'); if (!b) { ind.style.width = 0; return; }
      ind.style.width = b.offsetWidth + 'px'; ind.style.transform = `translateX(${b.offsetLeft}px)`;
    };
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
      seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      mover(); aoEscolher && aoEscolher(b);
    });
    mover(); new ResizeObserver(mover).observe(seg);
    document.fonts && document.fonts.ready.then(mover);
    return { mover };
  };

  /* número que conta */
  V2.contar = function (no, para, { dec = 0, ms = 800, suf = '', pre = '' } = {}) {
    const de = parseFloat(no.dataset.v || '0'); no.dataset.v = para;
    if (V2.reduz) { no.textContent = pre + V2.fmt(para, dec) + suf; return; }
    const t0 = performance.now();
    const passo = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 4); no.textContent = pre + V2.fmt(de + (para - de) * e, dec) + suf; if (k < 1) requestAnimationFrame(passo); };
    requestAnimationFrame(passo);
  };

  /* dica preta posicionada dentro de um contêiner */
  V2.dica = function (caixa) {
    const d = document.createElement('div'); d.className = 'dica'; caixa.appendChild(d);
    return {
      mostrar(html, x, y) { d.innerHTML = html; d.style.left = x + 'px'; d.style.top = y + 'px'; d.classList.add('vis'); },
      esconder() { d.classList.remove('vis'); },
    };
  };

  /* inclinação leve com o ponteiro */
  V2.inclinar = function (el, graus = 5) {
    if (V2.reduz || !V2.mouse) return;
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; el.style.transform = `perspective(700px) rotateX(${-y * graus}deg) rotateY(${x * graus}deg) translateY(-3px)`; });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  };

  /* ---------------- a cidade: bairros com vértices compartilhados ---------------- */
  const NOMES = {
    '0,2': 'Morada do Sol', '0,3': 'Nova Esperança', '0,4': 'Santo Antônio',
    '1,1': 'Primavera', '1,2': 'Bela Vista', '1,3': 'Vila Nova', '1,4': 'Novo Horizonte', '1,5': 'Conj. Palmeiras',
    '2,0': 'Planalto', '2,1': 'São José', '2,2': 'Centro', '2,3': 'Morro da Vila Nova', '2,4': 'Parque Industrial', '2,5': 'Recanto Verde', '2,6': 'Jardim Leste',
    '3,1': 'Santa Lúcia', '3,2': 'Jardim América', '3,3': 'Porto Dourado', '3,4': 'Boa Esperança', '3,5': 'Lagoa', '3,6': 'Cidade Alta',
    '4,2': 'Vila Operária', '4,3': 'Beira-Rio', '4,4': 'Sul',
  };
  const MASCARA = ['..XXX..', '.XXXXX.', 'XXXXXXX', '.XXXXXX', '..XXX..'];
  V2.cidade = function ({ W = 420, H = 320, pad = 18, semente = 7, curva = 14 } = {}) {
    let s = semente; const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const COLS = 7, ROWS = 5, cw = (W - pad * 2) / COLS, ch = (H - pad * 2) / ROWS, vert = {}, meios = {};
    const V = (r, c) => { const k = r + ',' + c; if (!vert[k]) { const b = r === 0 || c === 0 || r === ROWS || c === COLS, j = b ? .22 : .32; vert[k] = [pad + c * cw + (rnd() - .5) * cw * j * 2, pad + r * ch + (rnd() - .5) * ch * j * 2]; } return k; };
    const M = (a, b) => { const k = [a, b].sort().join('|'); if (!meios[k]) { const p = vert[a], q = vert[b], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, off = (rnd() - .5) * curva; meios[k] = [mx - dy / len * off, my + dx / len * off]; } return meios[k]; };
    const bairros = [], arestas = new Map();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (MASCARA[r][c] !== 'X') continue;
      const ks = [V(r, c), V(r, c + 1), V(r + 1, c + 1), V(r + 1, c)];
      const pts = [];
      for (let i = 0; i < 4; i++) { pts.push(vert[ks[i]]); pts.push(M(ks[i], ks[(i + 1) % 4])); const ka = [ks[i], ks[(i + 1) % 4]].sort().join('|'); arestas.set(ka, (arestas.get(ka) || 0) + 1); }
      const d = 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L') + 'Z';
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const id = r + ',' + c;
      bairros.push({ id, r, c, nome: NOMES[id] || 'Bairro', pts, d, cx, cy, ruido: rnd() });
    }
    // ruas = arestas internas (compartilhadas) e de contorno
    const ruas = [...arestas.entries()].map(([k, n]) => { const [a, b] = k.split('|'); const m = meios[k]; const p = vert[a], q = vert[b]; return { d: `M${p[0].toFixed(1)} ${p[1].toFixed(1)}Q${m[0].toFixed(1)} ${m[1].toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`, interna: n > 1 }; });
    const ponto = (b, k = 0) => { const a = (b.ruido * 6.28 + k * 2.1), r = Math.min(cw, ch) * (.12 + ((k * 37 + b.ruido * 100) % 10) / 45); return [b.cx + Math.cos(a) * r, b.cy + Math.sin(a) * r]; };
    return { W, H, bairros, ruas, ponto, rnd, porId: (id) => bairros.find((b) => b.id === id) };
  };

  /* mistura de cores rgb */
  V2.mistura = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, k))));
  V2.hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));

  /* folha lateral de detalhe (uma por página) */
  V2.folha = function () {
    const fundo = document.createElement('div'); fundo.className = 'folha-fundo';
    const f = document.createElement('aside'); f.className = 'folha'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
    document.body.append(fundo, f);
    let aoFechar = null, voltar = null;
    const fechar = () => { f.classList.remove('vis'); fundo.classList.remove('vis'); aoFechar && aoFechar(); voltar && voltar.focus && voltar.focus(); };
    fundo.addEventListener('click', fechar);
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && f.classList.contains('vis')) fechar(); });
    return {
      el: f,
      abrir(html, { fechou } = {}) {
        voltar = document.activeElement; aoFechar = fechou;
        f.innerHTML = html; f.classList.add('vis'); fundo.classList.add('vis');
        const x = f.querySelector('.fechar'); if (x) { x.addEventListener('click', fechar); setTimeout(() => x.focus(), 60); }
      },
      fechar,
    };
  };

  /* aviso de baixo, com "Desfazer" opcional */
  V2.aviso = (() => {
    let el, t;
    return (txt, desfazer) => {
      if (!el) { el = document.createElement('div'); el.className = 'aviso-v2'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
      el.innerHTML = `<span>${V2.esc(txt)}</span>${desfazer ? '<button type="button">Desfazer</button>' : ''}`;
      if (desfazer) el.querySelector('button').onclick = () => { desfazer(); el.classList.remove('vis'); };
      el.classList.add('vis'); clearTimeout(t); t = setTimeout(() => el.classList.remove('vis'), 4500);
    };
  })();

  /* ordena uma lista de objetos pela coluna */
  V2.ordenar = (lista, col, dir) => lista.slice().sort((a, b) => { const x = a[col], y = b[col]; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir; });
})();
