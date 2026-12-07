(function (GC) {
  // Mapa na identidade v2 (identidade-visual/aplicacao-v2.md, seção 2; protótipo docs/propostas/v2/mapa.html).
  // Duas metades:
  // 1. A "camada" painelV2 (registrada em GC.camadasMapa, antes de js/mapa/varias-camadas.js): não desenha pino.
  //    Dá ao painel o que só o MapLibre sabe, como métodos do mapa com o prefixo pm (pmPinosNaTela, pmContem,
  //    pmVoar, pmPrevisao, pmAcender, pmNascer, pmAbrirPino, pmAoMover, pmAoClicar, pmAoClicarFundo, pmDestacarOcorrencias,
  //    pmAoMudarCamadas), e desenha a hachura dos bairros previstos ("+6 h", "+24 h"). Sem mapa (sem WebGL), o Proxy do app.js engole as chamadas.
  // 2. GC.criarPainelMapaV2(app, camadas): HTML por cima do mapa, como os widgets fixados. O painel escuro à
  //    esquerda (visualização, busca, ocorrências, camadas por grupo, "Só o que pede atenção"), os filtros ativos
  //    em pílulas, Agora / +6 h / +24 h, a fila "Na tela agora" e a ficha à direita. Montado por js/app/camadas.js.
  //    Filtrar continua sendo app.aplicarFiltros (o mesmo estado da gaveta Filtros e das visualizações); ligar uma
  //    camada continua sendo o interruptor escondido de #painel-camadas (o mesmo change de sempre).
  const ML = () => GC.mapaLogica;
  const reduzir = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ======================= 1. a camada do mapa =======================
  GC.camadasMapa = GC.camadasMapa || [];
  GC.camadasMapa.push(function painelV2(ctx) {
    const { mapa } = ctx;
    const el = mapa.getContainer();
    let aoClicar = null;
    let aoMudar = null;
    let deixarPassar = false;
    let niveis = null; // { bairroId: 0 a 1 } da previsão; null = agora

    const escondidoPorAtencao = (e) => el.classList.contains('so-atencao') && e.classList.contains('pino-em-dia') && !e.classList.contains('pino-aberto');
    const noMapa = () => ctx.pinosDeCamada().filter((p) => p.marker._map && !escondidoPorAtencao(p.marker.getElement()));
    const descrever = (p) => {
      const e = p.marker.getElement();
      const { lng, lat } = p.marker.getLngLat();
      const b = e.querySelector('b');
      return { camada: p.camada, marker: p.marker, el: e, lng, lat, nivel: e.dataset.nivel || 'neutro', titulo: e.title || e.dataset.dicaTitulo || e.getAttribute('aria-label') || '', numero: b ? b.textContent.trim() : '' };
    };

    // Clique num pino: a ficha da v2 abre no lugar do popup (o "Abrir" dela leva ao detalhe de sempre).
    // Pinos sobrepostos e o selo por bairro continuam com js/mapa/varias-camadas.js.
    el.addEventListener('click', (ev) => {
      if (deixarPassar || !aoClicar) return;
      const m = ev.target.closest && ev.target.closest('.maplibregl-marker');
      if (!m || !el.contains(m)) return;
      let info = null;
      if (m.dataset.camada) {
        if (el.classList.contains('camadas-agrupadas')) return;
        const alvo = ctx.pinosDeCamada().find((p) => p.marker.getElement() === m);
        if (!alvo) return;
        const pontos = noMapa().map((p) => { const q = mapa.project(p.marker.getLngLat()); return { x: q.x, y: q.y }; });
        if (ML().sobrepostos(mapa.project(alvo.marker.getLngLat()), pontos).length >= 2) return;
        info = { tipo: 'pino', pino: descrever(alvo) };
      } else if (m.dataset.id) info = { tipo: 'ocorrencia', id: m.dataset.id };
      if (!info || aoClicar(info) === false) return;
      ev.stopPropagation();
      ev.preventDefault();
    }, true);

    // Clique no fundo do mapa (fora de pino e de popup): quem pediu fecha a ficha. O MapLibre não dá "click"
    // depois de arrastar, então arrastar o mapa não fecha.
    let aoClicarFundo = null;
    mapa.on('click', (e) => {
      if (!aoClicarFundo) return;
      const t = e && e.originalEvent && e.originalEvent.target;
      if (t && t.closest && t.closest('.maplibregl-marker, .maplibregl-popup, .maplibregl-ctrl')) return;
      // Clique num bairro é do bairro (js/map.js chama o clicarBairro antes, que abre ou fecha a ficha dele).
      if (e.point && mapa.getLayer('bairros-preenchimento') && mapa.queryRenderedFeatures(e.point, { layers: ['bairros-preenchimento'] }).length) return;
      aoClicarFundo();
    });

    // ---- previsão: bairros hachurados ----
    // A previsão é "pode piorar", não um clima: a cor é a da urgência média (--g-media), nunca a de um clima.
    const cor = () => {
      try { return getComputedStyle(document.documentElement).getPropertyValue('--g-media').trim() || '#f5923e'; } catch (e) { return '#f5923e'; }
    };
    const geo = () => ({ type: 'FeatureCollection', features: GC.data.bairros.filter((b) => niveis && niveis[b.id] > 0).map((b) => ({
      type: 'Feature', properties: { id: b.id, nivel: Math.max(0.2, Math.min(1, niveis[b.id])) },
      geometry: { type: 'Polygon', coordinates: [[...b.poligono, b.poligono[0]].map(([lat, lng]) => [lng, lat])] },
    })) });
    const CAMADAS_PREV = ['pm-previsao-cor', 'pm-previsao-hachura', 'pm-previsao-linha'];
    function montar() {
      if (mapa.getSource('pm-previsao')) return;
      const antes = mapa.getLayer('bairros-rotulo') ? 'bairros-rotulo' : undefined;
      const c = cor();
      mapa.addSource('pm-previsao', { type: 'geojson', data: geo() });
      mapa.addLayer({ id: 'pm-previsao-cor', type: 'fill', source: 'pm-previsao', paint: { 'fill-color': c, 'fill-opacity': ['*', ['get', 'nivel'], 0.22] } }, antes);
      if (GC.grafismo && GC.grafismo.hachuraImagem) {
        if (!mapa.hasImage('pm-hachura')) {
          const img = GC.grafismo.hachuraImagem(c, { op: 0.75 });
          if (img) mapa.addImage('pm-hachura', { width: img.width, height: img.height, data: img.data }, { pixelRatio: img.pixelRatio });
        }
        if (mapa.hasImage('pm-hachura')) mapa.addLayer({ id: 'pm-previsao-hachura', type: 'fill', source: 'pm-previsao', paint: { 'fill-pattern': 'pm-hachura', 'fill-opacity': ['*', ['get', 'nivel'], 0.7] } }, antes);
      }
      mapa.addLayer({ id: 'pm-previsao-linha', type: 'line', source: 'pm-previsao', paint: { 'line-color': c, 'line-width': 1.6, 'line-dasharray': [2, 2], 'line-opacity': ['get', 'nivel'] } }, antes);
    }
    function previsao(n) {
      niveis = n && Object.keys(n).length ? n : null;
      const s = mapa.getSource('pm-previsao');
      if (s) s.setData(geo());
      CAMADAS_PREV.forEach((id) => { if (mapa.getLayer(id)) mapa.setLayoutProperty(id, 'visibility', niveis ? 'visible' : 'none'); });
    }

    return {
      montar,
      aoMudarCamadas(estado) { if (aoMudar) aoMudar(estado); },
      api: {
        // Pinos de camada no mapa e dentro da tela agora (sem os que o "Só o que pede atenção" esconde).
        pmPinosNaTela() {
          const b = mapa.getBounds();
          return noMapa().filter((p) => b.contains(p.marker.getLngLat())).map(descrever);
        },
        pmContem: (lng, lat) => mapa.getBounds().contains([lng, lat]),
        // Voa até o ponto, no espaço livre (as margens descontam o painel, a fila e a ficha). 'bairro': mais aberto,
        // para ver o bairro inteiro (a previsão); sem zoom, o de foco num ponto. Nunca afasta.
        pmVoar(lng, lat, zoom) {
          const alvo = zoom === 'bairro' ? ctx.ZOOM_FOCO - 2 : zoom || ctx.ZOOM_FOCO;
          const z = Math.max(alvo, mapa.getZoom());
          mapa.flyTo({ center: [lng, lat], zoom: z, padding: ctx.margens(30), duration: reduzir() ? 0 : 900, essential: true });
        },
        pmPrevisao: previsao,
        pmAcender(marker, ligado) { if (marker && marker.getElement) marker.getElement().classList.toggle('pm-aceso', !!ligado); },
        // Ligar uma camada: os pinos dela nascem um a um, do centro para fora.
        pmNascer(nome) {
          if (reduzir()) return;
          const c = mapa.getCenter();
          const lista = ctx.pinosDeCamada().filter((p) => p.camada === nome && p.marker._map)
            .map((p) => { const q = p.marker.getLngLat(); return { e: p.marker.getElement(), d: (q.lng - c.lng) ** 2 + (q.lat - c.lat) ** 2 }; })
            .sort((a, z) => a.d - z.d);
          lista.forEach(({ e }) => e.classList.remove('pm-nasce'));
          void el.offsetWidth; // recomeça a animação
          lista.forEach(({ e }, i) => { e.style.setProperty('--pm-atraso', `${Math.min(i, 24) * 35}ms`); e.classList.add('pm-nasce'); });
          setTimeout(() => lista.forEach(({ e }) => e.classList.remove('pm-nasce')), 1600);
        },
        // Abre o detalhe de sempre do pino (o popup na gaveta da direita ou, sem popup, o clique dele).
        pmAbrirPino(marker) {
          if (!marker) return;
          if (marker.getPopup && marker.getPopup()) { ctx.abrirPopupDoPino(marker); return; }
          deixarPassar = true;
          try { marker.getElement().click(); } finally { deixarPassar = false; }
        },
        pmAoMover(fn) { mapa.on('moveend', fn); },
        pmAoClicar(fn) { aoClicar = fn; },
        pmAoClicarFundo(fn) { aoClicarFundo = fn; },
        // Passar o mouse nas placas de urgência: os pinos das camadas (e os selos por bairro) esmaecem e as
        // ocorrências ficam à vista (protótipo: o destaque "oc"). Não mexe no destaque de uma camada já pedido.
        pmDestacarOcorrencias(ligado) {
          if (ligado) {
            if (el.classList.contains('camada-destacada') && !el.classList.contains('pm-destaque-oc')) return;
            el.classList.add('camada-destacada', 'pm-destaque-oc');
            el.querySelectorAll('.maplibregl-marker[data-camada], .maplibregl-marker[data-selo]').forEach((m) => m.classList.add('esmaecido'));
            return;
          }
          if (!el.classList.contains('pm-destaque-oc')) return;
          el.classList.remove('camada-destacada', 'pm-destaque-oc');
          el.querySelectorAll('.maplibregl-marker.esmaecido').forEach((m) => m.classList.remove('esmaecido'));
        },
        pmAoMudarCamadas(fn) { aoMudar = fn; },
      },
    };
  });

  // Puro (testes): o nível de previsão por bairro (0 a 1, pela confiança) a partir dos sinais da Maia que chegam
  // em até h horas, e o pior (para onde o mapa voa). O sinal sem bairro próprio usa a lista dele (bueiros pelo histórico).
  const CONFIANCA_PREVISAO = { alta: 1, media: 0.7, baixa: 0.45 };
  GC.previsaoPorBairro = function (sinais, h) {
    const niveis = {};
    let pior = null;
    (sinais || []).filter((s) => typeof s.horizonteH === 'number' && s.horizonteH <= h).forEach((s) => {
      const v = CONFIANCA_PREVISAO[s.confianca] || 0.5;
      (s.bairroId ? [s.bairroId] : (s.bairros || [])).forEach((b) => {
        niveis[b] = Math.max(niveis[b] || 0, v);
        if (!pior || v > pior.v || (v === pior.v && s.horizonteH < pior.h)) pior = { b, v, h: s.horizonteH };
      });
    });
    return { niveis, pior: pior ? pior.b : null };
  };

  // ======================= 2. o painel (HTML por cima do mapa) =======================
  if (typeof document === 'undefined') return;
  const esc = (t) => GC.escaparHtml(String(t == null ? '' : t));
  const ic = (nome, extra = '') => `<i class="ti ti-${nome}${extra ? ` ${extra}` : ''}" aria-hidden="true"></i>`;
  const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
  const tempo = (min) => {
    const m = Math.max(0, Math.round(min));
    if (m < 60) return `${m} min`;
    if (m < 1440) { const h = Math.floor(m / 60); const r = m % 60; return r ? `${h} h ${r} min` : `${h} h`; }
    return `${Math.floor(m / 1440)} d`;
  };
  const RECORTES = [
    { id: null, nome: 'Todas' },
    { id: 'criticas', nome: 'Só urgência alta' },
    { id: 'estourado', nome: 'Fora do prazo' },
    { id: 'andamento', nome: 'Em atendimento' },
  ];
  const SEV = ['critica', 'alta', 'media'];
  const COR_SEV = { critica: 'var(--g-alta)', alta: 'var(--g-media)', media: 'var(--g-baixa)' };
  // Placa pastel do cartão e da ficha: pela urgência (ocorrência) ou pelo nível (pino de camada).
  const PLACA = { critica: 'pessego', alta: 'alta', media: 'lima', ok: 'menta', atencao: 'alta', neutro: 'nevoa' };
  const PALAVRA_NIVEL = { ok: 'em dia', atencao: 'pede atenção', critica: 'crítico', neutro: 'sem situação' };
  const PESO_NIVEL = { critica: 25, atencao: 12, ok: 1, neutro: 0 };
  const CHAVE_ABERTO = 'gc.mapa.painel';
  const CHAVE_FILA = 'gc.mapa.fila';
  const ler = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };

  GC.criarPainelMapaV2 = function (app, camadasApp) {
    if (!app || app.ehCidadao) return null;
    const $ = (id) => document.getElementById(id);
    const palco = $('palco');
    const sobTopo = document.querySelector('.sob-topo');
    if (!palco || !sobTopo) return null;
    const corpo = document.body;
    const mapa = () => app.mapa;
    const areasFixas = app.areasPerfil || null;
    const area = (id) => GC.data.areas.find((a) => a.id === id);
    const bairro = (id) => GC.data.bairros.find((b) => b.id === id);
    // O bairro cujo polígono contém o ponto; sem nenhum (borda), o de centro mais perto. Na cidade real os bairros
    // e distritos têm formas e tamanhos muito diferentes: só o centro mais perto errava o distrito.
    const noPoligono = ([y, x], pol) => {
      let d = false;
      for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
        const [yi, xi] = pol[i]; const [yj, xj] = pol[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
      }
      return d;
    };
    const bairroMaisPerto = (lat, lng) => {
      const dentro = GC.data.bairros.find((b) => b.poligono && noPoligono([lat, lng], b.poligono));
      if (dentro) return dentro;
      let melhor = null; let dist = Infinity;
      GC.data.bairros.forEach((b) => { const d = (b.centro[0] - lat) ** 2 + (b.centro[1] - lng) ** 2; if (d < dist) { dist = d; melhor = b; } });
      return melhor;
    };
    const filtros = () => (GC.filtrosMapa ? GC.filtrosMapa.estado() : GC.normalizarEstado({ filtros: {} }).filtros);
    const visiveis = () => (GC.filtrosMapa ? GC.filtrosMapa.visiveis() : []);
    const mudar = (parcial) => app.aplicarFiltros(Object.assign({}, filtros(), parcial));
    const alternarEm = (lista, id) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);

    // ---- camadas do painel (as de #painel-camadas que o perfil enxerga) ----
    const CAMADAS = camadasApp.CAMADAS;
    const toggle = (nome) => CAMADAS[nome] && $(CAMADAS[nome][0]);
    const podeVer = (nome) => { const t = toggle(nome); return !!t && app.podeCamada(t.id) && !t.closest('label').hidden; };
    const ligada = (nome) => { const t = toggle(nome); return !!t && t.checked; };
    // O nome é o texto do rótulo, sem a contagem que js/app/camadas.js pôs nele (.camada-n).
    const rotuloCamada = (nome) => {
      const l = toggle(nome) && toggle(nome).closest('label');
      if (!l) return nome;
      return [...l.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim() || nome;
    };
    const iconeCamada = (nome) => {
      const i = toggle(nome) && toggle(nome).closest('label').querySelector('i.ti');
      const c = i ? [...i.classList].find((x) => x.startsWith('ti-')) : null;
      return c ? c.slice(3) : 'map-pin';
    };
    function ligarCamada(nome, v) {
      const t = toggle(nome);
      if (!t || t.checked === v || !podeVer(nome)) return;
      t.checked = v;
      t.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // ================= markup =================
    const pm = document.createElement('aside');
    pm.id = 'pm';
    pm.className = 'pm';
    pm.setAttribute('aria-label', 'Filtros e camadas do mapa');
    pm.innerHTML = `
      <div class="pm-cab">
        <div class="pm-cab-l"><h2>Mapa da cidade</h2><button type="button" class="pm-circ" data-pm="recolher" aria-label="Recolher o painel de filtros e camadas" aria-controls="pm">${ic('chevron-left')}</button></div>
        <div class="pm-vis" data-pm-vis></div>
        <button type="button" class="pm-busca" data-pm="buscar">${ic('search')}<span>Buscar bairro, alerta ou unidade</span><kbd aria-hidden="true">/</kbd></button>
      </div>
      <div class="pm-corpo">
        <section class="pm-sec" aria-labelledby="pm-t-oc">
          <div class="pm-sec-t"><h3 id="pm-t-oc">Ocorrências</h3><span class="mono" data-pm-oc-conta></span><button type="button" class="pm-lnk" data-pm="limpar-oc">Limpar</button></div>
          <div class="pm-urg" role="group" aria-label="Urgência">
            ${SEV.map((s) => `<button type="button" data-pm-urg="${s}" aria-pressed="false"><b class="num" data-pm-urg-n="${s}">0</b><span><i style="background:${COR_SEV[s]}"></i>${esc(GC.nomeUrgencia(s))}</span></button>`).join('')}
          </div>
          <p class="pm-rot" id="pm-r-sit">Situação</p>
          <div class="pm-chips" role="group" aria-labelledby="pm-r-sit">${RECORTES.map((r) => `<button type="button" class="pm-chip" data-pm-rec="${r.id || ''}" aria-pressed="false">${esc(r.nome)}</button>`).join('')}</div>
          <p class="pm-rot" id="pm-r-sec">${areasFixas ? (areasFixas.length === 1 ? 'Sua pasta' : 'Suas pastas') : 'Secretaria'}</p>
          <div class="pm-chips" role="group" aria-labelledby="pm-r-sec">${areasFixas
            ? areasFixas.map(area).filter(Boolean).map((a) => `<span class="pm-chip fixo" title="Definido pelo seu perfil de acesso">${ic('lock')} ${esc(a.nome)}</span>`).join('')
            : GC.data.areas.map((a) => `<button type="button" class="pm-chip" data-pm-sec="${a.id}" aria-pressed="false">${esc(a.nome)}</button>`).join('')}</div>
          <button type="button" class="pm-mais" data-pm="mais-filtros">${ic('adjustments-horizontal')}<span>Bairros, tempo aberta e mais filtros</span><b class="pm-mais-n" data-pm-mais-n hidden></b></button>
        </section>
        <section class="pm-sec" aria-labelledby="pm-t-cam">
          <div class="pm-sec-t"><h3 id="pm-t-cam">Camadas</h3><span class="mono" data-pm-cam-conta></span><button type="button" class="pm-lnk" data-pm="desligar-camadas">Desligar todas</button></div>
          <div data-pm-grupos></div>
        </section>
      </div>
      <div class="pm-pe">
        <div class="pm-linha"><div id="pm-atencao-t">Só o que pede atenção<small>Com 2 camadas ou mais, some o que está em dia</small></div><button type="button" class="v2-chave pm-chave" role="switch" aria-checked="true" data-pm="so-atencao" aria-labelledby="pm-atencao-t"></button></div>
        <details class="pm-ajustes"><summary>Ajustes do mapa</summary>
          <div class="pm-linha"><span id="pm-ruas-t">Ruas no fundo</span><button type="button" class="v2-chave pm-chave" role="switch" aria-checked="false" data-pm="ruas" aria-labelledby="pm-ruas-t"></button></div>
          <div class="pm-linha"><span id="pm-circ-t">Pinos todos redondos</span><button type="button" class="v2-chave pm-chave" role="switch" aria-checked="true" data-pm="circulos" aria-labelledby="pm-circ-t"></button></div>
        </details>
        <div class="pm-acoes"><button type="button" class="pm-btn leve" data-pm="limpar-tudo">Limpar tudo</button><button type="button" class="pm-btn claro" data-pm="salvar">Salvar visualização</button></div>
      </div>`;
    palco.appendChild(pm);

    // Recolhido: o botão "Filtros e camadas" entra na fileira de cima, antes da busca.
    const abrirBtn = document.createElement('button');
    abrirBtn.type = 'button';
    abrirBtn.className = 'pm-abrir';
    abrirBtn.setAttribute('aria-controls', 'pm');
    abrirBtn.setAttribute('aria-expanded', 'false');
    abrirBtn.innerHTML = `<span class="q">${ic('adjustments')}</span>Filtros e camadas<span class="conta" data-pm-abrir-n hidden></span>`;
    sobTopo.prepend(abrirBtn);

    // Filtros ativos (pílulas) e Agora / +6 h / +24 h, na mesma fileira da busca.
    const ativos = document.createElement('div');
    ativos.className = 'pm-ativos';
    ativos.setAttribute('aria-live', 'polite');
    ativos.setAttribute('aria-label', 'Filtros ligados');
    const busca = $('busca');
    if (busca && busca.parentElement === sobTopo) busca.after(ativos); else sobTopo.appendChild(ativos);
    const quando = document.createElement('div');
    quando.className = 'pm-quando';
    quando.innerHTML = `<span class="pm-prev-nota mono" aria-live="polite" hidden></span><div class="v2-seg p" role="group" aria-label="Quando: agora ou a previsão">
        <button type="button" data-pm-h="0" aria-pressed="true">Agora</button><button type="button" data-pm-h="6" aria-pressed="false">+6 h</button><button type="button" data-pm-h="24" aria-pressed="false">+24 h</button></div>`;
    // O indicador do segmentado se mede de novo quando a fileira aparece (ela nasce escondida na Ronda, na tela aberta…).
    const seg = quando.querySelector('.v2-seg');
    if (window.ResizeObserver && GC.pecasV2) new ResizeObserver(() => { if (seg.offsetWidth) GC.pecasV2.segmentado(seg); }).observe(seg);
    // Os números do topo (#kpis, js/dashboard.js) e Agora / +6 h / +24 h andam juntos à direita (.pm-dir, como o .dir
    // do protótipo): quando a fileira quebra, os dois descem juntos.
    const dir = document.createElement('div');
    dir.className = 'pm-dir';
    const numeros = $('kpis');
    const controles = $('mapa-controles');
    if (controles && controles.parentElement === sobTopo) controles.before(dir); else sobTopo.appendChild(dir);
    if (numeros && numeros.parentElement === sobTopo) dir.appendChild(numeros);
    dir.appendChild(quando);

    // A visualização mora no alto do painel.
    const vistasEl = $('vistas');
    if (vistasEl) pm.querySelector('[data-pm-vis]').appendChild(vistasEl);

    // Fila "Na tela agora" e a ficha da direita.
    const fila = document.createElement('section');
    fila.className = 'pm-fila';
    fila.setAttribute('aria-labelledby', 'pm-fila-t');
    fila.innerHTML = `<div class="pm-fila-cab">
        <button type="button" class="pm-fila-tit" data-pm="fila" aria-expanded="true" aria-controls="pm-fila-trilho"><b id="pm-fila-t">Na tela agora</b>${ic('chevron-down')}</button>
        <div class="pm-legenda" aria-label="Legenda dos pinos"><span><i class="anel" style="--c:var(--g-ok)"></i>em dia</span><span><i class="anel" style="--c:var(--g-media)"></i>atenção</span><span><i class="anel" style="--c:var(--g-alta)"></i>crítico</span><span data-pm-leg-prev hidden><i class="hach"></i>previsto</span></div>
        <button type="button" class="pm-circ claro" data-pm="ant" aria-label="Cartões anteriores">${ic('chevron-left')}</button><button type="button" class="pm-circ claro" data-pm="prox" aria-label="Próximos cartões">${ic('chevron-right')}</button>
      </div>
      <div class="pm-fila-trilho" id="pm-fila-trilho" role="list"></div>`;
    palco.appendChild(fila);
    const trilho = fila.querySelector('.pm-fila-trilho');

    const ficha = document.createElement('aside');
    ficha.className = 'pm-ficha';
    ficha.setAttribute('aria-label', 'Detalhe do ponto');
    ficha.hidden = true;
    palco.appendChild(ficha);

    // ================= painel aberto / recolhido =================
    const estreito = () => palco.clientWidth < 900 || corpo.classList.contains('mapa-gaveta');
    let aberto = !estreito() && ler(CHAVE_ABERTO) !== 'fechado';
    function abrirPainel(v, { guardar = false, focar = false } = {}) {
      aberto = !!v;
      if (guardar && !estreito()) gravar(CHAVE_ABERTO, aberto ? 'aberto' : 'fechado');
      corpo.classList.toggle('pm-aberto', aberto);
      pm.toggleAttribute('inert', !aberto);
      pm.setAttribute('aria-hidden', String(!aberto));
      abrirBtn.setAttribute('aria-expanded', String(aberto));
      if (focar) (aberto ? pm.querySelector('[data-pm="recolher"]') : abrirBtn).focus({ preventScroll: true });
      reenquadrar();
    }
    let filaAberta = ler(CHAVE_FILA) ? ler(CHAVE_FILA) === 'aberta' : !estreito();
    function abrirFila(v, guardar) {
      filaAberta = !!v;
      if (guardar) gravar(CHAVE_FILA, filaAberta ? 'aberta' : 'fechada');
      corpo.classList.toggle('pm-fila-aberta', filaAberta);
      fila.querySelector('[data-pm="fila"]').setAttribute('aria-expanded', String(filaAberta));
      reenquadrar();
    }
    let tReenquadrar = null;
    function reenquadrar() {
      clearTimeout(tReenquadrar);
      tReenquadrar = setTimeout(() => { if (mapa() && mapa().redimensionar) mapa().redimensionar(); }, 380);
    }
    abrirBtn.addEventListener('click', () => abrirPainel(true, { guardar: true, focar: true }));

    // ================= ocorrências: contas e estado =================
    function contasUrgencia() {
      const f = filtros();
      const recorte = f.recorte === 'criticas' ? null : f.recorte;
      const base = app.store.ocorrencias(app.filtroAreas(), app.bairros(), recorte);
      const lista = GC.filtrarPorAtributos(base, Object.assign({}, f, { severidades: [], recorte }));
      const n = { critica: 0, alta: 0, media: 0 };
      lista.forEach((o) => { if (o.severidade in n) n[o.severidade] += 1; });
      return n;
    }
    // Conta até o valor a cada mudança (GC.contarNumero, js/dashboard.js), como os números do topo.
    const contarAnimado = (alvo, valor) => {
      const v = Number(valor) || 0;
      if (alvo.dataset.valor === String(v)) return;
      if (GC.contarNumero) GC.contarNumero(alvo, v); else { alvo.dataset.valor = String(v); alvo.textContent = v.toLocaleString('pt-BR'); }
    };
    const mais = (f) => f.bairros.length + f.afetados.length + f.tempos.length + f.origens.length + (f.multi ? 1 : 0) + (f.tratamento ? 1 : 0);
    function atualizarOcorrencias() {
      const f = filtros();
      const n = contasUrgencia();
      SEV.forEach((s) => {
        contarAnimado(pm.querySelector(`[data-pm-urg-n="${s}"]`), n[s]);
        const b = pm.querySelector(`[data-pm-urg="${s}"]`);
        const ligado = f.severidades.includes(s) || (s === 'critica' && f.recorte === 'criticas');
        b.setAttribute('aria-pressed', String(ligado));
        b.setAttribute('aria-label', `Urgência ${GC.nomeUrgencia(s).toLowerCase()}: ${plural(n[s], 'ocorrência', 'ocorrências')}`);
      });
      pm.querySelectorAll('[data-pm-rec]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.pmRec || null) === (f.recorte || null))));
      pm.querySelectorAll('[data-pm-sec]').forEach((b) => b.setAttribute('aria-pressed', String(f.areas.includes(b.dataset.pmSec))));
      const total = app.store.ocorrencias(areasFixas || [], [], null).length;
      pm.querySelector('[data-pm-oc-conta]').textContent = `${visiveis().length} de ${total}`;
      const nMais = mais(f);
      const selo = pm.querySelector('[data-pm-mais-n]');
      selo.hidden = !nMais;
      selo.textContent = nMais;
      pm.querySelector('[data-pm="limpar-oc"]').disabled = !contarFiltros(f);
    }
    const contarFiltros = (f) => GC.contarFiltrosEstado(areasFixas ? Object.assign({}, f, { areas: [] }) : f);

    // ================= camadas por grupo =================
    const gruposEl = pm.querySelector('[data-pm-grupos]');
    // O que o ML.resumoCamadas conta em "alerta", por camada (a chave do resumo): o nível crítico (escolas e leitos
    // críticos, risco alto, linhas críticas, prédios e pontos de trânsito críticos) ou o de atenção (o resto:
    // atrasadas, com falta, paradas…). Só pinta a bolinha ao lado do número; o texto continua o do resumo.
    const CONTA_CRITICOS = new Set(['escolas', 'leitos', 'risco', 'frota', 'predios', 'transito']);
    function desenharGrupos() {
      const resumo = ML().resumoCamadas();
      const chave = (nome) => (CAMADAS[nome] || [])[3];
      gruposEl.innerHTML = ML().GRUPOS_CAMADAS.map((g) => {
        const cams = g.camadas.filter(podeVer);
        if (!cams.length) return '';
        return `<div class="pm-grupo" role="group" aria-label="${esc(g.nome)}"><div class="pm-grupo-t"><b>${esc(g.nome)}</b><button type="button" class="pm-lnk" data-pm-grupo="${g.id}"></button></div>
          ${cams.map((nome) => {
            const r = resumo[chave(nome)] || {};
            const total = r.total || 0;
            const alerta = r.alerta || 0;
            const unidade = nome === 'calor-bo' ? `${total.toLocaleString('pt-BR')} B.O.s em 30 dias` : `${total.toLocaleString('pt-BR')} no mapa`;
            const at = alerta ? `<i class="${CONTA_CRITICOS.has(chave(nome)) ? 'critica' : 'atencao'}" aria-hidden="true"></i>${alerta.toLocaleString('pt-BR')} ${esc(r.rotulo ? r.rotulo[alerta > 1 ? 1 : 0] : (alerta > 1 ? 'pedem atenção' : 'pede atenção'))}` : (r.rotulo ? 'em dia' : '');
            const nomeVis = rotuloCamada(nome);
            return `<div class="pm-cam" data-pm-cam-linha="${nome}"><span class="q">${ic(iconeCamada(nome))}</span><div><b>${esc(nomeVis)}</b><small>${unidade}${at ? ` · ${at}` : ''}</small></div><button type="button" class="v2-chave pm-chave" role="switch" aria-checked="false" data-pm-cam="${nome}" aria-label="${esc(nomeVis)}"></button></div>`;
          }).join('')}</div>`;
      }).join('');
    }
    function atualizarCamadas() {
      let n = 0;
      gruposEl.querySelectorAll('[data-pm-cam]').forEach((b) => {
        const v = ligada(b.dataset.pmCam);
        if (v) n += 1;
        b.setAttribute('aria-checked', String(v));
        b.closest('.pm-cam').classList.toggle('on', v);
      });
      ML().GRUPOS_CAMADAS.forEach((g) => {
        const b = gruposEl.querySelector(`[data-pm-grupo="${g.id}"]`);
        if (!b) return;
        const cams = g.camadas.filter(podeVer);
        const todas = cams.length && cams.every(ligada);
        b.textContent = todas ? 'Desligar o grupo' : 'Ligar o grupo';
        b.setAttribute('aria-label', `${todas ? 'Desligar' : 'Ligar'} o grupo ${g.nome}`);
      });
      pm.querySelector('[data-pm-cam-conta]').textContent = n === 1 ? '1 ligada' : `${n} ligadas`;
      pm.querySelector('[data-pm="desligar-camadas"]').disabled = !n;
      const so = $('camadas-so-atencao');
      if (so) pm.querySelector('[data-pm="so-atencao"]').setAttribute('aria-checked', so.getAttribute('aria-checked'));
      const ruas = $('camadas-fundo-ruas');
      if (ruas) pm.querySelector('[data-pm="ruas"]').setAttribute('aria-checked', ruas.getAttribute('aria-checked'));
      const circ = $('camadas-pinos-circulos');
      if (circ) pm.querySelector('[data-pm="circulos"]').setAttribute('aria-checked', circ.getAttribute('aria-checked'));
      return n;
    }

    // ================= pílulas dos filtros ligados =================
    function pilulas() {
      const f = filtros();
      const a = [];
      SEV.forEach((s) => { if (f.severidades.includes(s)) a.push(['sev', s, `Urgência ${GC.nomeUrgencia(s).toLowerCase()}`]); });
      if (f.recorte) a.push(['rec', f.recorte, (RECORTES.find((r) => r.id === f.recorte) || { nome: f.recorte }).nome]);
      if (!areasFixas) f.areas.forEach((x) => { const ar = area(x); if (ar) a.push(['area', x, ar.nome]); });
      if (f.bairros.length > 3) a.push(['bairros', '', `${f.bairros.length} bairros`]);
      else f.bairros.forEach((x) => { const b = bairro(x); if (b) a.push(['bairro', x, b.nome]); });
      [['afetados', GC.FAIXAS_AFETADOS], ['tempos', GC.FAIXAS_TEMPO], ['origens', GC.ORIGENS]].forEach(([campo, faixas]) => {
        f[campo].forEach((x) => { const fx = (faixas || []).find((y) => y.id === x); if (fx) a.push([campo, x, fx.curto]); });
      });
      if (f.multi) a.push(['multi', '', 'Várias secretarias']);
      if (f.tratamento) { const t = (GC.TRATAMENTOS || []).find((x) => x.id === f.tratamento); a.push(['tratamento', '', t ? t.nome : f.tratamento]); }
      const cams = Object.keys(CAMADAS).filter((nome) => ligada(nome) && podeVer(nome));
      const html = a.map(([t, v, n]) => `<button type="button" class="pm-ativo" data-pm-tira="${t}:${v}" aria-label="Tirar o filtro ${esc(n)}">${esc(n)}<span class="x">${ic('x')}</span></button>`)
        + cams.map((nome) => `<button type="button" class="pm-ativo cam" data-pm-tira="cam:${nome}" aria-label="Desligar a camada ${esc(rotuloCamada(nome))}">${ic(iconeCamada(nome))}${esc(rotuloCamada(nome))}<span class="x">${ic('x')}</span></button>`).join('');
      const tem = a.length + cams.length;
      const assinatura = `${a.map((x) => x.join(':')).join('|')}#${cams.join(',')}`;
      if (ativos.dataset.assinatura !== assinatura) {
        ativos.dataset.assinatura = assinatura;
        ativos.innerHTML = tem ? `${html}<button type="button" class="pm-limpar" data-pm-tira="tudo">Limpar</button>` : '<span class="pm-vazio">Sem filtro: todas as ocorrências abertas</span>';
      }
      const n = contarFiltros(f) + cams.length;
      const conta = abrirBtn.querySelector('[data-pm-abrir-n]');
      conta.hidden = !n;
      conta.textContent = n;
      abrirBtn.setAttribute('aria-label', `Abrir filtros e camadas${n ? ` (${n} ${n === 1 ? 'ligado' : 'ligados'})` : ''}`);
    }
    ativos.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pm-tira]');
      if (!b) return;
      const i = b.dataset.pmTira.indexOf(':');
      const t = i < 0 ? b.dataset.pmTira : b.dataset.pmTira.slice(0, i);
      const v = i < 0 ? '' : b.dataset.pmTira.slice(i + 1);
      const f = filtros();
      if (t === 'tudo') return limparTudo();
      if (t === 'cam') return ligarCamada(v, false);
      if (t === 'sev') return mudar({ severidades: f.severidades.filter((x) => x !== v) });
      if (t === 'rec') return mudar({ recorte: null });
      if (t === 'area') return mudar({ areas: f.areas.filter((x) => x !== v) });
      if (t === 'bairro') return mudar({ bairros: f.bairros.filter((x) => x !== v) });
      if (t === 'bairros') return mudar({ bairros: [] });
      if (['afetados', 'tempos', 'origens'].includes(t)) return mudar({ [t]: f[t].filter((x) => x !== v) });
      if (t === 'multi') return mudar({ multi: false });
      if (t === 'tratamento') return mudar({ tratamento: null });
    });
    const VAZIO = { recorte: null, severidades: [], areas: [], bairros: [], afetados: [], tempos: [], origens: [], multi: false, tratamento: null };
    function limparTudo() {
      Object.keys(CAMADAS).forEach((nome) => ligarCamada(nome, false));
      app.aplicarFiltros(Object.assign({}, VAZIO));
    }

    // ================= cliques no painel =================
    pm.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !pm.contains(b)) return;
      const f = filtros();
      if (b.dataset.pmUrg) {
        const s = b.dataset.pmUrg;
        return mudar(Object.assign({ severidades: alternarEm(f.severidades, s) }, f.recorte === 'criticas' ? { recorte: null } : {}));
      }
      if ('pmRec' in b.dataset) { const v = b.dataset.pmRec || null; return mudar(v === 'criticas' ? { recorte: v, severidades: [] } : { recorte: v }); }
      if (b.dataset.pmSec) return mudar({ areas: alternarEm(f.areas, b.dataset.pmSec) });
      if (b.dataset.pmCam) {
        const nome = b.dataset.pmCam;
        ligarCamada(nome, !ligada(nome));
        return;
      }
      if (b.dataset.pmGrupo) {
        const g = ML().GRUPOS_CAMADAS.find((x) => x.id === b.dataset.pmGrupo);
        const cams = g ? g.camadas.filter(podeVer) : [];
        const ligar = !cams.every(ligada);
        cams.forEach((nome) => ligarCamada(nome, ligar));
        return;
      }
      const acao = b.dataset.pm;
      if (acao === 'recolher') return abrirPainel(false, { guardar: true, focar: true });
      if (acao === 'buscar') { const bb = $('btn-busca'); if (bb) bb.click(); return; }
      if (acao === 'limpar-oc') return app.aplicarFiltros(Object.assign({}, VAZIO));
      if (acao === 'mais-filtros') { if (app.gavetas) app.gavetas.abrir('filtros'); return; }
      if (acao === 'desligar-camadas') { Object.keys(CAMADAS).forEach((nome) => ligarCamada(nome, false)); return; }
      if (acao === 'so-atencao') { const x = $('camadas-so-atencao'); if (x) x.click(); return atualizarCamadas(); }
      if (acao === 'ruas') { const x = $('camadas-fundo-ruas'); if (x) x.click(); return atualizarCamadas(); }
      if (acao === 'circulos') { const x = $('camadas-pinos-circulos'); if (x) x.click(); return atualizarCamadas(); }
      if (acao === 'limpar-tudo') return limparTudo();
      if (acao === 'salvar') { if (GC.filtrosMapa && GC.filtrosMapa.salvarVista) GC.filtrosMapa.salvarVista(); }
    });
    // Passar o mouse (ou o foco) numa camada ligada esmaece as outras no mapa (js/mapa/varias-camadas.js).
    let destacada;
    const destacar = (nome) => {
      if (nome === destacada) return;
      destacada = nome;
      if (mapa() && mapa().destacarCamada) mapa().destacarCamada(nome);
    };
    const camadaDe = (alvo) => { const l = alvo.closest && alvo.closest('[data-pm-cam-linha]'); return l && ligada(l.dataset.pmCamLinha) ? l.dataset.pmCamLinha : null; };
    gruposEl.addEventListener('mouseover', (e) => destacar(camadaDe(e.target)));
    gruposEl.addEventListener('mouseleave', () => destacar(null));
    gruposEl.addEventListener('focusin', (e) => destacar(camadaDe(e.target)));
    gruposEl.addEventListener('focusout', () => destacar(null));
    // Passar o mouse (ou o foco) nas placas de urgência: as camadas esmaecem e as ocorrências ficam à vista.
    const urgEl = pm.querySelector('.pm-urg');
    const destacarOc = (v) => { if (mapa() && mapa().pmDestacarOcorrencias) mapa().pmDestacarOcorrencias(v); };
    urgEl.addEventListener('mouseenter', () => destacarOc(true));
    urgEl.addEventListener('mouseleave', () => destacarOc(false));
    urgEl.addEventListener('focusin', () => destacarOc(true));
    urgEl.addEventListener('focusout', (e) => { if (!urgEl.contains(e.relatedTarget)) destacarOc(false); });

    // ================= Agora / +6 h / +24 h =================
    let horas = 0;
    function previsao(h) {
      horas = h;
      quando.querySelectorAll('[data-pm-h]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.pmH) === h)));
      const nota = quando.querySelector('.pm-prev-nota');
      fila.querySelector('[data-pm-leg-prev]').hidden = !h;
      if (!h) {
        nota.hidden = true;
        if (mapa()) { mapa().pmPrevisao(null); if (mapa().visaoGeral) mapa().visaoGeral(); }
        return;
      }
      let sinais = [];
      try { sinais = (app.doca && app.doca.sinais && app.doca.sinais()) || []; } catch (e) { sinais = []; }
      const r = GC.previsaoPorBairro(sinais, h);
      const niveis = {};
      Object.keys(r.niveis).forEach((b) => { if (bairro(b)) niveis[b] = r.niveis[b]; });
      const pior = r.pior && bairro(r.pior) ? { b: r.pior } : null;
      const n = Object.keys(niveis).length;
      nota.hidden = false;
      nota.textContent = n ? `${plural(n, 'bairro previsto', 'bairros previstos')} em ${h} h` : `Nada previsto em ${h} h`;
      if (!mapa()) return;
      mapa().pmPrevisao(n ? niveis : null);
      if (pior) { const b = bairro(pior.b); mapa().pmVoar(b.centro[1], b.centro[0], 'bairro'); }
    }
    quando.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pm-h]');
      if (b) previsao(Number(b.dataset.pmH));
    });

    // ================= fila "Na tela agora" =================
    const registro = new Map(); // chave do cartão → o item (ocorrência ou pino)
    const peso = (it) => (it.tipo === 'oc' ? ({ critica: 30, alta: 20, media: 10 }[it.o.severidade] || 0) + (GC.estourada(it.o) ? 5 : 0) : PESO_NIVEL[it.p.nivel] || 0);
    function itensNaTela() {
      const m = mapa();
      const contem = (lng, lat) => { try { return !m || !m.pmContem ? true : m.pmContem(lng, lat) !== false; } catch (e) { return true; } };
      const ocs = visiveis().filter((o) => typeof o.lng === 'number' && contem(o.lng, o.lat)).map((o) => ({ tipo: 'oc', chave: `o:${o.id}`, o }));
      let pinos = [];
      try { pinos = (m && m.pmPinosNaTela && m.pmPinosNaTela()) || []; } catch (e) { pinos = []; }
      return [...ocs, ...pinos.map((p) => ({ tipo: 'pino', chave: `p:${p.camada}:${p.lng.toFixed(5)}:${p.lat.toFixed(5)}`, p }))];
    }
    const titulo = (p) => (p.titulo.split(':')[0] || ML().EMOJI_CAMADA[p.camada] || p.camada).trim();
    const detalhe = (p) => p.titulo.split(':').slice(1).join(':').trim();
    function htmlCartao(it, i) {
      if (it.tipo === 'oc') {
        const o = it.o;
        const a = area(o.area) || { emoji: '', nome: '' };
        const b = bairro(o.bairroId);
        const fora = GC.estourada(o);
        const etq = fora ? 'fora do prazo' : `urgência ${GC.nomeUrgencia(o.severidade).toLowerCase()}`;
        return `<button type="button" class="pm-card${vistos.has(it.chave) ? '' : ' novo'}" role="listitem" data-pm-card="${esc(it.chave)}" style="--i:${i}">
          <span class="pm-card-topo placa-${PLACA[o.severidade] || 'nevoa'}"><span class="q">${a.emoji || ic('alert-circle')}</span><span class="etq">${esc(etq)}</span></span>
          <b>${esc(o.titulo)}</b>
          <span class="lin">${ic('map-pin')}<span class="onde">${esc(b ? b.nome : '')}</span><span class="num">${esc(tempo(GC.idadeMin(o)))}</span></span></button>`;
      }
      const p = it.p;
      const b = bairroMaisPerto(p.lat, p.lng);
      return `<button type="button" class="pm-card${vistos.has(it.chave) ? '' : ' novo'}" role="listitem" data-pm-card="${esc(it.chave)}" style="--i:${i}">
        <span class="pm-card-topo placa-${PLACA[p.nivel] || 'nevoa'}"><span class="q">${ic(iconeCamada(p.camada))}</span><span class="etq">${esc(PALAVRA_NIVEL[p.nivel] || '')}</span></span>
        <b>${esc(titulo(p))}</b>
        <span class="lin">${ic('map-pin')}<span class="onde">${esc(b ? b.nome : '')}</span><span class="num">${esc(p.numero)}</span></span></button>`;
    }
    let assinaturaFila = '';
    let vistos = new Set(); // cartões já na fila: só os novos entram com a mola
    function desenharFila() {
      const todos = itensNaTela();
      const lista = todos.sort((a, z) => peso(z) - peso(a)).slice(0, 16);
      fila.querySelector('#pm-fila-t').textContent = `Na tela agora · ${todos.length}`;
      registro.clear();
      lista.forEach((it) => registro.set(it.chave, it));
      const assinatura = lista.map((it) => `${it.chave}=${it.tipo === 'oc' ? `${it.o.severidade}${GC.estourada(it.o) ? '!' : ''}` : it.p.nivel + it.p.numero}`).join('|');
      if (assinatura === assinaturaFila) return;
      assinaturaFila = assinatura;
      const focado = document.activeElement && trilho.contains(document.activeElement) ? document.activeElement.dataset.pmCard : null;
      vistos = new Set([...trilho.querySelectorAll('[data-pm-card]')].map((c) => c.dataset.pmCard));
      trilho.innerHTML = lista.length ? lista.map((it, i) => htmlCartao(it, i)).join('')
        : '<p class="pm-fila-vazia">Nada na tela com estes filtros. Afaste o mapa ou ligue uma camada.</p>';
      if (focado) { const c = trilho.querySelector(`[data-pm-card="${CSS.escape(focado)}"]`); if (c) c.focus({ preventScroll: true }); }
      marcarCartaoSelecionado();
    }
    let tFila = null;
    const pedirFila = () => { cancelAnimationFrame(tFila); tFila = requestAnimationFrame(desenharFila); };
    const doCartao = (alvo) => { const c = alvo.closest && alvo.closest('[data-pm-card]'); return c ? registro.get(c.dataset.pmCard) : null; };
    let aceso = null;
    function acender(it) {
      if (aceso === it) return;
      if (aceso) {
        if (aceso.tipo === 'oc') { if (mapa() && mapa().acender) mapa().acender(null); } else if (mapa()) mapa().pmAcender(aceso.p.marker, false);
      }
      aceso = it;
      if (!it || !mapa()) return;
      if (it.tipo === 'oc') { if (mapa().acender) mapa().acender(it.o.id); } else mapa().pmAcender(it.p.marker, true);
    }
    trilho.addEventListener('mouseover', (e) => acender(doCartao(e.target)));
    trilho.addEventListener('mouseleave', () => acender(null));
    trilho.addEventListener('focusin', (e) => acender(doCartao(e.target)));
    trilho.addEventListener('focusout', () => acender(null));
    trilho.addEventListener('click', (e) => { const it = doCartao(e.target); if (it) abrirFicha(it, { voar: true }); });
    fila.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pm]');
      if (!b) return;
      if (b.dataset.pm === 'fila') abrirFila(!filaAberta, true);
      if (b.dataset.pm === 'ant') trilho.scrollBy({ left: -460, behavior: reduzir() ? 'auto' : 'smooth' });
      if (b.dataset.pm === 'prox') trilho.scrollBy({ left: 460, behavior: reduzir() ? 'auto' : 'smooth' });
    });
    // Passar o mouse num pino acende o cartão dele.
    const mapaEl = $('mapa');
    if (mapaEl) {
      mapaEl.addEventListener('mouseover', (e) => {
        const m = e.target.closest && e.target.closest('.maplibregl-marker');
        trilho.querySelectorAll('.pm-card.foco').forEach((c) => { if (!c.classList.contains('sel')) c.classList.remove('foco'); });
        if (!m) return;
        const chave = m.dataset.id ? `o:${m.dataset.id}` : [...registro.entries()].find(([, it]) => it.tipo === 'pino' && it.p.el === m)?.[0];
        const c = chave && trilho.querySelector(`[data-pm-card="${CSS.escape(chave)}"]`);
        if (c) c.classList.add('foco');
      });
    }

    // ================= ficha à direita =================
    let selecionado = null; // chave do item da ficha
    let volta = null;
    function marcarCartaoSelecionado() {
      trilho.querySelectorAll('.pm-card').forEach((c) => { const s = c.dataset.pmCard === selecionado; c.classList.toggle('sel', s); c.classList.toggle('foco', s); });
    }
    // O que a Maia vê chegando no lugar (GC.sinaisMaia, pela lista da doca). Ocorrência: o sinal que a cita, senão
    // o do bairro. Pino de camada: só sinal do mesmo assunto no bairro (leitos perto do pico para um hospital…).
    const TIPOS_DA_CAMADA = {
      leitos: ['leitos_pico'], farmacias: ['remedio_falta'], vigilancia: ['leitos_pico', 'recorrente_temporada'],
      risco: ['chuva_area', 'bueiro_antes_chuva'], habitacao: ['chuva_area', 'bueiro_antes_chuva'],
      eventos: ['evento_frente'], obras: ['obra_data_real'],
    };
    const sinaisDoBairro = (bairroId, { camada = null, ocorrencia = null } = {}) => {
      let lista = [];
      try { lista = (app.doca && app.doca.sinais && app.doca.sinais()) || []; } catch (e) { lista = []; }
      const daOcorrencia = ocorrencia ? lista.filter((s) => (s.ocorrencias || []).includes(ocorrencia)) : [];
      if (daOcorrencia.length) return daOcorrencia;
      if (!bairroId) return [];
      const tipos = camada ? TIPOS_DA_CAMADA[camada] || [] : null;
      return lista.filter((s) => (s.bairroId === bairroId || (s.bairros || []).includes(bairroId)) && (!tipos || tipos.includes(s.tipo)))
        .sort((a, z) => a.horizonteH - z.horizonteH);
    };
    function htmlMaia(sinal, semSinal) {
      if (!sinal) return `<div class="balao-maia pm-maia"><span class="maia-orbe" aria-hidden="true"><span class="maia-rosto"></span></span><div><p>${esc(semSinal)}</p></div></div>`;
      const q = GC.quandoSinal ? GC.quandoSinal(sinal.horizonteH) : '';
      return `<div class="balao-maia pm-maia"><span class="maia-orbe" aria-hidden="true"><span class="maia-rosto"></span></span><div><p><b>${esc(sinal.titulo)}.</b> ${esc(sinal.porque || '')}</p>
        <div class="pm-maia-pe">${q ? `<span class="quando">${esc(q)}</span>` : ''}<span class="mono">${esc((GC.CONFIANCA_SINAL || {})[sinal.confianca] || '')}</span></div></div></div>`;
    }
    const acaoPassar = (s) => s && (s.acoes || []).find((a) => a.tipo === 'passarDemandaSinal' && (!GC.acaoSinalPermitida || GC.acaoSinalPermitida(a)));
    function conteudoOcorrencia(o) {
      const a = area(o.area) || { nome: '', emoji: '' };
      const b = bairro(o.bairroId);
      const pz = GC.prazoDe ? GC.prazoDe(o) : null;
      const fase = pz ? (pz.atendimento.cumpridoEm ? pz.solucao : pz.atendimento) : null;
      const usado = fase ? Math.round(fase.usadoPct) : 0;
      const fora = GC.estourada(o);
      const equipe = o.status === 'em_campo' ? '<span class="ok">no local</span>' : o.equipeId ? '<span class="ok">a caminho</span>' : '<span class="ruim">sem equipe</span>';
      const restante = fase ? (fase.estourado ? '<span class="ruim">fora do prazo</span>' : `${tempo(fase.restanteMin)} restantes`) : '';
      const linhas = [
        ['Secretaria', esc(a.nome)],
        ['Aberta há', esc(tempo(GC.idadeMin(o)))],
        ['Equipe', equipe],
        ['Situação', esc(GC.situacao ? GC.situacao(o) : o.status)],
        [pz && pz.atendimento.cumpridoEm ? 'Prazo de solução' : 'Prazo de atendimento', restante],
      ];
      if (o.afetados) linhas.push(['Pessoas afetadas', `~${o.afetados.toLocaleString('pt-BR')}`]);
      if (o.relatos) linhas.push(['Relatos de moradores', String(o.relatos)]);
      const outras = visiveis().filter((x) => x.id !== o.id && x.bairroId === o.bairroId).length;
      const sinal = sinaisDoBairro(o.bairroId, { ocorrencia: o.id })[0];
      const semSinal = outras ? `Há mais ${plural(outras, 'ocorrência aberta', 'ocorrências abertas')} em ${b ? b.nome : 'este bairro'}.` : 'Nada previsto para este bairro nas próximas 24 h.';
      const podePassar = GC.podeNaTarefa ? GC.podeNaTarefa('passar', { area: o.area }) : false;
      return {
        tipo: `<span class="pm-ficha-tipo placa-${PLACA[o.severidade] || 'nevoa'}"><span class="q">${a.emoji || ic('alert-circle')}</span>Ocorrência · urgência ${esc(GC.nomeUrgencia(o.severidade).toLowerCase())}</span>`,
        titulo: o.titulo,
        onde: b ? b.nome : '',
        numero: fase ? `<div class="pm-ficha-num"><span class="num" data-contar="${usado}">${usado}</span><small>% do prazo usado</small></div><div class="pm-barra"><i style="--w:${Math.min(100, usado)}%;background:${fora ? 'var(--g-alta)' : 'var(--acao)'}"></i></div>` : '',
        linhas,
        maia: htmlMaia(sinal, semSinal),
        pe: `${podePassar ? '<button type="button" class="btn-sec" data-pm-f="passar">Passar demanda</button>' : ''}<button type="button" class="btn-primario btn-seta" data-pm-f="abrir">Abrir<span class="seta">${ic('arrow-up-right')}</span></button>`,
      };
    }
    function conteudoPino(p) {
      const b = bairroMaisPerto(p.lat, p.lng);
      const det = detalhe(p).split(' · ').filter(Boolean);
      const pct = /^-?\d+%$/.test(p.numero) ? Number.parseInt(p.numero, 10) : null;
      const linhas = [['Camada', esc(rotuloCamada(p.camada))], ['Situação', `<span class="${p.nivel === 'ok' ? 'ok' : p.nivel === 'neutro' ? '' : 'ruim'}">${esc(PALAVRA_NIVEL[p.nivel] || '')}</span>`]];
      det.forEach((d, i) => linhas.push([i === 0 ? 'Agora' : 'Também', esc(d)]));
      const sinal = sinaisDoBairro(b && b.id, { camada: p.camada })[0];
      const passar = acaoPassar(sinal);
      return {
        tipo: `<span class="pm-ficha-tipo placa-${PLACA[p.nivel] || 'nevoa'}"><span class="q">${ic(iconeCamada(p.camada))}</span>${esc(rotuloCamada(p.camada))}</span>`,
        titulo: titulo(p),
        onde: b ? b.nome : '',
        numero: p.numero ? `<div class="pm-ficha-num"><span class="num"${pct !== null ? ` data-contar="${pct}" data-sufixo="%"` : ''}>${esc(p.numero)}</span></div>${pct !== null ? `<div class="pm-barra"><i style="--w:${Math.max(0, Math.min(100, pct))}%;background:${p.nivel === 'critica' ? 'var(--g-alta)' : 'var(--acao)'}"></i></div>` : ''}` : '',
        linhas,
        maia: htmlMaia(sinal, p.nivel === 'ok' ? 'Em dia. Nada previsto para este lugar nas próximas 24 h.' : 'Nada previsto pela Maia para este lugar nas próximas 24 h.'),
        pe: `${passar ? '<button type="button" class="btn-sec" data-pm-f="passar">Passar demanda</button>' : ''}<button type="button" class="btn-primario btn-seta" data-pm-f="abrir">Abrir<span class="seta">${ic('arrow-up-right')}</span></button>`,
        sinal,
      };
    }
    // Bairro (clique no contorno, js/app.js clicarBairro): o que o painel antigo do bairro mostrava (GC.resumoBairro,
    // a mesma fonte), na ficha da v2. As ações vêm do app (filtrar, perguntar à Maia, abrir uma ocorrência).
    const MAX_ABERTAS_BAIRRO = 5;
    function conteudoBairro(it) {
      const r = it.acoes.resumo();
      if (!r) return null;
      const n = r.abertas.length;
      const nivel = r.criticas ? 'critica' : n ? 'atencao' : 'ok';
      const num = (x) => Number(x).toLocaleString('pt-BR');
      const linhas = [
        ['Moradores', num(r.populacao)],
        ['Urgência alta', r.criticas ? `<span class="ruim">${num(r.criticas)}</span>` : '0'],
      ];
      if (r.satisfacao !== undefined) {
        linhas.push(['Satisfação', `<span class="${r.satisfacao >= (r.satisfacaoCidade || 0) ? 'ok' : 'ruim'}">${r.satisfacao}%</span>${r.satisfacaoCidade ? ` <small class="pm-tab-nota">cidade ${r.satisfacaoCidade}%</small>` : ''}`]);
      }
      if (r.bo30d !== undefined) linhas.push(['B.O.s em 30 dias', `${num(r.bo30d)}${r.boPorMil !== undefined ? ` <small class="pm-tab-nota">${num(r.boPorMil)} por mil</small>` : ''}`]);
      if (r.leitos.length) {
        const pior = r.leitos.reduce((m, u) => Math.max(m, u.pct || 0), 0);
        linhas.push([r.leitos.length === 1 ? 'Unidade de saúde' : `${r.leitos.length} unidades de saúde`, `<span class="${pior >= 90 ? 'ruim' : ''}">até ${pior}% dos leitos</span>`]);
      }
      if (r.escolas.length) {
        const crit = r.escolas.filter((x) => x.situacao === 'critica').length;
        linhas.push([plural(r.escolas.length, 'escola', 'escolas'), crit ? `<span class="ruim">${plural(crit, 'crítica', 'críticas')}</span>` : '<span class="ok">em dia</span>']);
      }
      if (r.obras.length) {
        const atr = r.obras.filter((x) => x.situacao === 'atrasada' || x.situacao === 'paralisada').length;
        linhas.push([plural(r.obras.length, 'obra', 'obras'), atr ? `<span class="ruim">${atr} atrasada${atr > 1 ? 's' : ''} ou parada${atr > 1 ? 's' : ''}</span>` : '<span class="ok">no ritmo</span>']);
      }
      const lista = n
        ? `<h4 class="pm-ficha-sub">Abertas agora</h4><ul class="pm-lista-oc">${r.abertas.slice(0, MAX_ABERTAS_BAIRRO).map((o) => `<li><button type="button" data-pm-f="oc" data-id="${esc(o.id)}">
            <span class="pm-pt" style="background:${COR_SEV[o.severidade] || 'var(--apagado)'}" aria-hidden="true"></span>
            <span class="pm-lista-txt"><b>${esc(o.titulo)}</b><small>${esc(GC.nomeUrgencia(o.severidade))} · ${esc(GC.situacao ? GC.situacao(o) : o.status)}</small></span>${ic('chevron-right')}</button></li>`).join('')}</ul>
            ${n > MAX_ABERTAS_BAIRRO ? `<p class="pm-lista-mais">e mais ${plural(n - MAX_ABERTAS_BAIRRO, 'ocorrência', 'ocorrências')}: filtre pelo bairro para ver todas.</p>` : ''}`
        : '';
      const sinal = sinaisDoBairro(r.id)[0];
      const filtrado = it.acoes.filtrado();
      return {
        tipo: `<span class="pm-ficha-tipo placa-${PLACA[nivel]}"><span class="q">${ic('map-2')}</span>Bairro · ${esc(PALAVRA_NIVEL[nivel])}</span>`,
        titulo: r.nome,
        onde: '',
        numero: `<div class="pm-ficha-num"><span class="num" data-contar="${n}">${n}</span><small>${n === 1 ? 'ocorrência aberta' : 'ocorrências abertas'}</small></div>`,
        linhas,
        extra: lista,
        maia: htmlMaia(sinal, n ? 'Nada previsto pela Maia para este bairro nas próximas 24 h.' : 'Nada aberto agora e nada previsto para as próximas 24 h.'),
        pe: `<button type="button" class="btn-sec" data-pm-f="filtrar" aria-pressed="${filtrado}">${ic(filtrado ? 'filter-off' : 'filter')}${filtrado ? 'Tirar o filtro' : 'Filtrar o painel'}</button>
          <button type="button" class="btn-primario btn-seta" data-pm-f="perguntar">Perguntar à Maia<span class="seta">${ic('arrow-up-right')}</span></button>`,
      };
    }
    let itemFicha = null;
    // Saindo da ficha de um bairro (fechar, ou abrir outro item no lugar): o app tira o destaque do bairro.
    const soltarBairro = (proximo) => {
      const it = itemFicha;
      if (it && it.tipo === 'bairro' && !(proximo && proximo.tipo === 'bairro' && proximo.id === it.id) && it.acoes.aoFechar) it.acoes.aoFechar();
    };
    function abrirFicha(it, { voar = false, foco = null } = {}) {
      if (!it) return;
      const c = it.tipo === 'oc' ? conteudoOcorrencia(it.o) : it.tipo === 'bairro' ? conteudoBairro(it) : conteudoPino(it.p);
      if (!c) return;
      if (app.gavetas && app.gavetas.aberta && app.gavetas.aberta()) app.gavetas.fechar();
      if (!itemFicha) volta = document.activeElement;
      soltarBairro(it);
      itemFicha = it;
      selecionado = it.chave;
      ficha.innerHTML = `<div class="pm-ficha-cab">${c.tipo}
          <button type="button" class="pm-circ claro fechar" data-pm-f="fechar" aria-label="Fechar o detalhe">${ic('x')}</button>
          <h3 id="pm-ficha-t">${esc(c.titulo)}</h3>
          ${c.onde ? `<div class="onde">${ic('map-pin')}${esc(c.onde)}</div>` : ''}
          ${c.numero}</div>
        <div class="pm-ficha-corpo"><table class="pm-tab"><caption class="sr-only">Atributos</caption><tbody>${c.linhas.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table>${c.extra || ''}${c.maia}</div>
        <div class="pm-ficha-pe">${c.pe}</div>`;
      ficha.setAttribute('aria-labelledby', 'pm-ficha-t');
      ficha.hidden = false;
      itemFicha.sinal = c.sinal;
      requestAnimationFrame(() => {
        corpo.classList.add('pm-com-ficha');
        const barra = ficha.querySelector('.pm-barra i');
        if (barra) requestAnimationFrame(() => barra.classList.add('cheia'));
        ((foco && ficha.querySelector(`[data-pm-f="${foco}"]`)) || ficha.querySelector('[data-pm-f="fechar"]')).focus({ preventScroll: true });
      });
      marcarCartaoSelecionado();
      const card = trilho.querySelector(`[data-pm-card="${CSS.escape(it.chave)}"]`);
      if (card) card.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduzir() ? 'auto' : 'smooth' });
      if (voar && mapa()) {
        const lng = it.tipo === 'oc' ? it.o.lng : it.p.lng;
        const lat = it.tipo === 'oc' ? it.o.lat : it.p.lat;
        setTimeout(() => mapa().pmVoar(lng, lat), 60); // depois da ficha entrar: as margens já a descontam
      }
    }
    function fecharFicha({ focar = true } = {}) {
      if (!itemFicha) return;
      const chave = itemFicha.chave;
      soltarBairro(null);
      itemFicha = null;
      selecionado = null;
      corpo.classList.remove('pm-com-ficha');
      marcarCartaoSelecionado();
      setTimeout(() => { if (!itemFicha) ficha.hidden = true; }, reduzir() ? 0 : 560);
      // O foco volta a quem abriu; se ele foi redesenhado, ao cartão do ponto (ou sai da ficha que some).
      const alvo = volta && volta.isConnected ? volta : trilho.querySelector(`[data-pm-card="${CSS.escape(chave)}"]`);
      if (focar && alvo && alvo.focus) alvo.focus({ preventScroll: true });
      else if (ficha.contains(document.activeElement)) document.activeElement.blur();
      volta = null;
    }
    ficha.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pm-f]');
      if (!b || !itemFicha) return;
      const it = itemFicha;
      if (b.dataset.pmF === 'fechar') return fecharFicha();
      if (it.tipo === 'bairro') {
        if (b.dataset.pmF === 'filtrar') { it.acoes.filtrar(); return abrirFicha(it, { foco: 'filtrar' }); }
        if (b.dataset.pmF === 'perguntar') { const r = it.acoes.resumo(); fecharFicha({ focar: false }); return it.acoes.perguntar(r ? r.nome : ''); }
        if (b.dataset.pmF === 'oc') {
          const o = app.store.buscar && app.store.buscar(b.dataset.id);
          if (o) abrirFicha({ tipo: 'oc', chave: `o:${o.id}`, o }, { voar: typeof o.lng === 'number' });
          else { fecharFicha({ focar: false }); it.acoes.detalhar(b.dataset.id); }
        }
        return;
      }
      if (b.dataset.pmF === 'abrir') {
        fecharFicha({ focar: false });
        if (it.tipo === 'oc') app.detalhar(it.o.id); else if (mapa()) mapa().pmAbrirPino(it.p.marker);
        return;
      }
      if (b.dataset.pmF === 'passar') {
        fecharFicha({ focar: false });
        if (it.tipo === 'pino') { const a = acaoPassar(it.sinal); if (a && GC.agirNoSinal) GC.agirNoSinal(it.sinal, a); return; }
        // Ocorrência: o "Passar demanda" de sempre, no detalhe do alerta (o bloco Demandas).
        app.detalhar(it.o.id);
        setTimeout(() => {
          const btn = document.querySelector('#gavetas [data-tf-form="passar"]');
          if (btn) { btn.scrollIntoView({ block: 'center' }); btn.click(); }
        }, 120);
      }
    });
    // Esc fecha a ficha antes do Esc geral do app (que reenquadra o mapa).
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !itemFicha || e.defaultPrevented) return;
      if (document.querySelector('dialog[open], .tf-folha, .confirmar-janela:not([hidden])')) return;
      e.stopImmediatePropagation();
      fecharFicha();
    }, true);
    // Uma gaveta da direita que abre (Alertas, Maia, detalhe) fecha a ficha: as duas moram no mesmo lado.
    new MutationObserver(() => { if (corpo.dataset.gaveta && itemFicha) fecharFicha({ focar: false }); })
      .observe(corpo, { attributes: true, attributeFilter: ['data-gaveta'] });

    // Clique num pino do mapa: a ficha (só no modo de sempre do mapa; Ronda e telão ficam como estão).
    const pinoAtivo = () => !corpo.classList.contains('ronda-ativa') && !corpo.classList.contains('telao-ativo') && !corpo.classList.contains('com-linha-tempo') && !corpo.classList.contains('tela-aberta');
    if (mapa() && mapa().pmAoClicar) {
      mapa().pmAoClicar((info) => {
        if (!pinoAtivo()) return false;
        if (info.tipo === 'ocorrencia') {
          const o = app.store.buscar && app.store.buscar(info.id);
          if (!o || o.historico) return false;
          abrirFicha({ tipo: 'oc', chave: `o:${o.id}`, o }, { voar: typeof o.lng === 'number' });
          return true;
        }
        const p = info.pino;
        const chave = [...registro.entries()].find(([, it]) => it.tipo === 'pino' && it.p.el === p.el)?.[0] || `p:${p.camada}:${p.lng.toFixed(5)}:${p.lat.toFixed(5)}`;
        abrirFicha({ tipo: 'pino', chave, p }, { voar: true });
        return true;
      });
    }
    // Clique num bairro (js/app.js clicarBairro): a ficha do bairro. 'abriu', 'fechou' (o mesmo bairro de novo) ou
    // false (Ronda, telão, linha do tempo, tela aberta: fica a gaveta de sempre).
    function abrirBairro(id, acoes) {
      if (!pinoAtivo() || !bairro(id) || !acoes || !acoes.resumo) return false;
      if (itemFicha && itemFicha.tipo === 'bairro' && itemFicha.id === id) { fecharFicha(); return 'fechou'; }
      abrirFicha({ tipo: 'bairro', chave: `b:${id}`, id, acoes });
      return itemFicha && itemFicha.tipo === 'bairro' && itemFicha.id === id ? 'abriu' : false;
    }
    // Clique no fundo do mapa fecha a ficha (o clique num pino não chega aqui; na Ronda a ficha não abre).
    if (mapa() && mapa().pmAoClicarFundo) mapa().pmAoClicarFundo(() => { if (itemFicha) fecharFicha({ focar: false }); });
    if (mapa() && mapa().pmAoMover) mapa().pmAoMover(pedirFila);
    if (mapa() && mapa().pmAoMudarCamadas) mapa().pmAoMudarCamadas(() => { atualizarCamadas(); pilulas(); pedirFila(); });

    // ================= margens do mapa: o painel, a fila e a ficha ocupam espaço =================
    // O GC.margensMapa do app conta o seletor de visualização na faixa de cima; aqui ele mora no painel.
    const margensOriginais = GC.margensMapa;
    if (typeof margensOriginais === 'function') {
      GC.margensMapa = function (n) {
        const v = $('vistas');
        const dentro = v && pm.contains(v);
        if (dentro) v.hidden = true;
        let m;
        try { m = margensOriginais(n); } finally { if (dentro) v.hidden = false; }
        if (!m || !palco) return m;
        const p = palco.getBoundingClientRect();
        const z = GC.escalaTela ? GC.escalaTela() : 1;
        const visivel = (el) => el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
        if (aberto && visivel(pm)) m.left = Math.max(m.left, (pm.getBoundingClientRect().right - p.left) / z + n);
        if (itemFicha && visivel(ficha)) m.right = Math.max(m.right, (p.right - ficha.getBoundingClientRect().left) / z + n);
        if (filaAberta && visivel(fila)) m.bottom = Math.max(m.bottom, (p.bottom - fila.getBoundingClientRect().top) / z + n);
        const w = p.width / z;
        const h = p.height / z;
        if (m.left + m.right > w * 0.8 || m.top + m.bottom > h * 0.8) return GC.mapaLogica.margensUniformes(n);
        return m;
      };
    }

    // ================= começo =================
    desenharGrupos();
    corpo.classList.add('pm-ligado');
    abrirPainel(aberto);
    abrirFila(filaAberta, false);
    // Tela estreita: o painel e a fila recolhem quando a janela encolhe (a escolha da pessoa vale no largo).
    let eraEstreito = estreito();
    window.addEventListener('resize', () => {
      const agora = estreito();
      if (agora && !eraEstreito) { abrirPainel(false); abrirFila(false, false); }
      if (!agora && eraEstreito) { abrirPainel(ler(CHAVE_ABERTO) !== 'fechado'); abrirFila(ler(CHAVE_FILA) !== 'fechada', false); }
      eraEstreito = agora;
    });
    // A busca aberta com o painel recolhido não fica atrás de nada: o painel continua recolhido (a busca é da fileira).

    function atualizar() {
      atualizarOcorrencias();
      atualizarCamadas();
      pilulas();
      pedirFila();
      // A ocorrência da ficha mudou (resolvida, juntada): fecha.
      if (itemFicha && itemFicha.tipo === 'oc') {
        const o = app.store.buscar && app.store.buscar(itemFicha.o.id);
        if (!o || o.status === 'resolvida') fecharFicha({ focar: false });
      }
    }
    if (GC.filtrosMapa && GC.filtrosMapa.ouvir) GC.filtrosMapa.ouvir(atualizar);

    return { atualizar, atualizarCamadas: () => { atualizarCamadas(); pilulas(); pedirFila(); }, abrirPainel, abrirBairro, fecharFicha, previsao, horas: () => horas };
  };
})(window.GC = window.GC || {});
