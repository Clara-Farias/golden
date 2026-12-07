(function (GC) {
  // Tela "Linha do tempo" (#/tempo[/comparar | /tocar | /antes]), na identidade v2 (docs/propostas/v2/linha-do-tempo.html,
  // identidade-visual/aplicacao-v2.md seção 3). Dois modos:
  // - Acompanhar o dia: hora grande, abertas naquela hora e a pílula "↓ N do comum"; a curva em barras (passado sólido,
  //   depois de agora hachurado = o comum da hora, que é o previsto) com a linha tracejada do comum e os marcos em
  //   pílulas; a régua (arrastar, setas ou ▶ "o dia em 20 segundos"), o mini mapa (com "Antes e agora") e o que
  //   aconteceu entrando como notícia. Embaixo, os números e as secretarias no instante.
  // - Comparar períodos: A (antes, letra em tinta) e B (agora, letra na cor do clima) em pílulas que abrem a escolha
  //   numa folha (atalhos, os meses, os dias); "Antes → agora" em quatro placas; as vistas Dois mapas (cortina),
  //   Onde mudou, Tabela e Curvas; "O que mais mudou" e a frase da Maia.
  // No código, PA é o período principal (o "agora", B na tela) e PB a comparação (o "antes", A na tela): as contas de
  // GC.compararPeriodos dão delta = PA - PB, que é "B comparado com A".
  // Lógica em js/tempo-cidade.js e js/linha-tempo*.js (as mesmas da linha do tempo do mapa); aqui é só o desenho.
  // opcoes: { ocorrencias(), noRecorte(o), areas (null = todas), agenda(), irMapa(t) | null, ir(rota), podeVoz() }.
  const MIN = 60000, HORA = 60 * MIN, DIA = 24 * HORA;
  const esc = (t) => GC.escaparHtml(String(t));
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const semMovimento = () => document.documentElement.dataset.efeitos === 'leves' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ICONE_AREA = { infraestrutura: 'tool', defesa_civil: 'cloud-rain', saude: 'heart-rate-monitor', educacao: 'school', seguranca: 'shield', mobilidade: 'traffic-lights', limpeza: 'trash' };
  const ICONE_MARCO = { critica: 'alert-triangle', alta: 'alert-circle', campo: 'truck', resolvida: 'circle-check', agenda: 'calendar-event' };
  const VERBO = { critica: () => `Abriu · urgência ${GC.nomeUrgencia('critica').toLowerCase()}`, alta: () => `Abriu · urgência ${GC.nomeUrgencia('alta').toLowerCase()}`, campo: () => 'Equipe em campo', resolvida: () => 'Resolvida', agenda: () => 'Na agenda' };
  const sinal = (d) => (d > 0 ? '+' : '−');
  const curto = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const faixaTxt = (i, a) => (i === a ? curto(i) : `${curto(i)} a ${curto(a)}`);
  const maisDias = (t, n) => { const x = new Date(t); return new Date(x.getFullYear(), x.getMonth(), x.getDate() + n).getTime(); };
  const fmt = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : String(v));
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  let instancias = 0;

  // Contorno dos bairros num SVG (os mesmos [lng, lat] do mapa), com o centro de cada um para o número e o nome.
  function geometria(bairros) {
    const pts = bairros.flatMap((b) => b.poligono || []);
    const lat0 = pts.reduce((s, p) => s + p[1], 0) / Math.max(1, pts.length);
    const kx = Math.cos((lat0 * Math.PI) / 180);
    const xs = pts.map((p) => p[0] * kx); const ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = 520, pad = 8, k = (W - 2 * pad) / Math.max(1e-9, x1 - x0);
    const xy = (p) => [pad + (p[0] * kx - x0) * k, pad + (y1 - p[1]) * k];
    const centro = {};
    bairros.forEach((b) => { const q = (b.poligono || []).map(xy); centro[b.id] = q.length ? [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length] : [0, 0]; });
    return { W, H: Math.round((y1 - y0) * k + 2 * pad), xy, centro };
  }

  GC.criarTelaTempo = function (el, opcoes) {
    const { ocorrencias, noRecorte = () => true, areas = null, agenda = () => [], irMapa = null, ir, podeVoz = () => false } = opcoes;
    const T = GC.tempoCidade;
    const uid = `tp${++instancias}`;
    const q = (s) => el.querySelector(s);
    const qa = (s) => [...el.querySelectorAll(s)];
    const bairros = GC.data.bairros;
    const areasVisiveis = GC.data.areas.filter((a) => !areas || areas.includes(a.id));
    const geo = geometria(bairros);
    const BAIRRO = Object.fromEntries(bairros.map((b) => [b.id, b]));
    const nomeArea = (id) => (GC.data.areas.find((a) => a.id === id) || {}).nome || id;
    const agora = () => GC.agora();
    const pontos = (b) => (b.poligono || []).map(geo.xy).map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');

    // ---- estado ----
    let modo = 'comparar'; // como o protótipo: Comparar primeiro
    let escala = 'dia';
    let J = null, hist = [], serie = [], marcos = [], barras = [], yMax = 1, AG = 0;
    let inst = null; // null = ao vivo
    let replay = null;
    let cortina = false;
    let assinaturaDados = '';
    let preparadoEm = 0;
    let animarBarras = false;

    el.innerHTML = `<div class="tp">
      <header class="sec-topo tp-topo">
        <div><h2>Linha do tempo</h2><p data-tp-sub></p></div>
        <div class="tp-topo-ctl">
          <div class="v2-seg" role="group" aria-label="O que ver">
            <button type="button" data-tp-ir="comparar" aria-pressed="true">Comparar<span class="tp-longo"> períodos</span></button>
            <button type="button" data-tp-ir="acompanhar" aria-pressed="false">Acompanhar<span class="tp-longo"> o dia</span></button>
          </div>
          <div class="v2-seg p" role="group" aria-label="Período da curva" data-tp-escalas>
            ${Object.entries(GC.ESCALAS_TEMPO).map(([id, e]) => `<button type="button" data-tp-escala="${id}" aria-pressed="${id === 'dia'}">${e.rotulo}</button>`).join('')}
          </div>
          <button type="button" class="btn-sec tp-aovivo" data-tp-aovivo hidden><span class="ponto-vivo" aria-hidden="true"></span>Voltar ao vivo</button>
          <button type="button" class="btn-sec" data-tp-csv hidden><i class="ti ti-download" aria-hidden="true"></i>Baixar planilha</button>
        </div>
      </header>

      <div class="tp-modo" data-tp-acomp>
        <section class="tp-cartao tp-hero tp-bloco" style="--i:0" aria-labelledby="${uid}-dia">
          <header class="tp-cab">
            <h3 id="${uid}-dia" data-tp-dia-tit>O dia em 20 segundos</h3><span class="tp-sub" data-tp-dia-sub></span>
            <div class="tp-cab-dir">${irMapa ? '<button type="button" class="btn-sec" data-tp-ir-mapa><i class="ti ti-map-pin" aria-hidden="true"></i>Ver no mapa neste instante</button>' : ''}</div>
          </header>
          <div class="tp-dia">
            <div class="tp-dia-esq">
              <div class="tp-agora">
                <div><div class="tp-hora" data-tp-hora></div><div class="mono tp-hora-rot" data-tp-hora-rot></div></div>
                <div><div class="tp-abertas" aria-live="polite"><span data-tp-n>0</span></div><div class="mono" data-tp-n-rot>abertas nesta hora</div></div>
                <span class="tend" data-tp-comum hidden></span>
              </div>
              <p class="tp-frase" data-tp-frase></p>
              <div class="tp-curva" data-tp-grafico>
                <div class="tp-marcos" data-tp-marcos></div>
                <svg class="tp-barras" data-tp-barras aria-hidden="true" focusable="false"></svg>
                <div class="tp-linha-agora" data-tp-linha-agora aria-hidden="true"><span class="quando">agora</span></div>
                <div class="tp-cursor" data-tp-cursor aria-hidden="true"><span data-tp-balao></span></div>
                <div class="tp-toque" data-tp-toque aria-hidden="true"></div>
              </div>
              <button type="button" class="btn-circ escuro tp-tocar" data-tp-tocar aria-label="Passar o dia em 20 segundos"><i class="ti ti-player-play" aria-hidden="true"></i></button>
              <div class="tp-trilho">
                <span class="fundo"></span><span class="prev" data-tp-r-prev></span><span class="feito" data-tp-r-feito></span>
                <input type="range" class="tp-range" data-tp-trilha aria-label="Instante (setas andam 5 minutos; com Shift, 1 hora)">
                <span class="pol" data-tp-r-pol></span>
              </div>
              <div class="tp-eixo mono" data-tp-eixo aria-hidden="true"></div>
              <div class="tp-dia-pe">
                <ul class="tp-leg" aria-label="Como ler a curva">
                  <li><i class="tp-leg-solido"></i>Aconteceu</li>
                  <li><i class="tp-leg-hach"></i>Previsto (o comum da hora)</li>
                  <li><i class="tp-leg-comum"></i>O comum</li>
                </ul>
                <label class="tp-voz" data-tp-voz-rot hidden><input type="checkbox" data-tp-voz> Com a voz da Maia</label>
              </div>
            </div>
            <div class="tp-dia-dir">
              <div class="tp-mapa tp-mini" data-tp-mapa role="img" aria-label="">
                <div data-tp-camada-inst></div>
                <div class="tp-camada-agora" data-tp-camada-agora hidden></div>
                <span class="tp-cortina-rot esq" data-tp-rot-antes hidden></span>
                <span class="tp-cortina-rot dir" data-tp-rot-agora hidden>Agora</span>
                <button type="button" class="tp-divisor" data-tp-divisor role="slider" aria-label="Divisão entre o antes e o agora" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" hidden></button>
              </div>
              <div class="tp-mini-pe">
                <span class="tp-mini-quando mono">Mapa <span data-tp-mapa-quando>agora</span></span>
                <button type="button" class="btn-sec tp-p" data-tp-cortina aria-pressed="false"><i class="ti ti-columns-2" aria-hidden="true"></i>Antes e agora</button>
              </div>
              <h4 class="tp-feed-tit">O que aconteceu <span data-tp-feed-quando>até agora</span></h4>
              <ul class="tp-feed" data-tp-feed aria-live="polite"></ul>
              <p class="tp-nota mono">Antes de hoje, histórico simulado</p>
            </div>
          </div>
        </section>

        <div class="tp-grade2">
          <section class="tp-cartao tp-bloco" style="--i:1" aria-labelledby="${uid}-num">
            <header class="tp-cab"><h3 id="${uid}-num">Números <span data-tp-num-quando>agora</span></h3></header>
            <ul class="tp-nums" data-tp-nums></ul>
          </section>
          <section class="tp-cartao tp-bloco" style="--i:2" aria-labelledby="${uid}-sec">
            <header class="tp-cab"><h3 id="${uid}-sec">Por secretaria</h3><span class="tp-sub" data-tp-sec-quando></span></header>
            <div class="tp-faixas" data-tp-faixas></div>
          </section>
        </div>
      </div>

      <div class="tp-modo" data-tp-comp hidden>
        <div class="tp-periodos tp-bloco" style="--i:0">
          <button type="button" class="tp-per a" data-tp-editar="b" aria-haspopup="dialog" aria-expanded="false"><span class="letra" aria-hidden="true">A</span><span class="txt"><small data-tp-cap="b">Antes</small><b data-tp-faixa="b"></b><small class="det" data-tp-det="b"></small></span><i class="ti ti-chevron-down" aria-hidden="true"></i></button>
          <button type="button" class="btn-circ tp-trocar" data-tp-inverter aria-label="Inverter os períodos A e B"><i class="ti ti-arrows-left-right" aria-hidden="true"></i></button>
          <button type="button" class="tp-per b" data-tp-editar="a" aria-haspopup="dialog" aria-expanded="false"><span class="letra" aria-hidden="true">B</span><span class="txt"><small data-tp-cap="a">Agora</small><b data-tp-faixa="a"></b><small class="det" data-tp-det="a"></small></span><i class="ti ti-chevron-down" aria-hidden="true"></i></button>
          <div class="tp-atalhos">
            <div class="tp-chips" role="group" aria-label="Atalhos" data-tp-combos></div>
            <label class="tp-pilula-sel"><span class="so-leitor">Secretaria</span><select data-tp-f-area></select><i class="ti ti-chevron-down" aria-hidden="true"></i></label>
            <label class="tp-pilula-sel"><span class="so-leitor">Bairro</span><select data-tp-f-bairro></select><i class="ti ti-chevron-down" aria-hidden="true"></i></label>
          </div>
        </div>

        <div class="tp-placas" data-tp-placas aria-label="Antes e agora" role="list"></div>

        <div class="tp-cgrade">
          <section class="tp-cartao tp-vistas tp-bloco" style="--i:2" aria-labelledby="${uid}-vista">
            <header class="tp-cab">
              <h3 id="${uid}-vista" data-tp-vista-tit>Dois mapas</h3><span class="tp-sub" data-tp-vista-sub></span>
              <div class="tp-cab-dir">
                <div class="v2-seg p tp-seg-vistas" role="group" aria-label="Como ver a comparação">
                  <button type="button" data-tp-vista="mapas" aria-pressed="true" aria-label="Dois mapas"><i class="ti ti-columns-2" aria-hidden="true"></i><span>Dois mapas</span></button>
                  <button type="button" data-tp-vista="diferenca" aria-pressed="false" aria-label="Onde mudou"><i class="ti ti-map-2" aria-hidden="true"></i><span>Onde mudou</span></button>
                  <button type="button" data-tp-vista="tabela" aria-pressed="false" aria-label="Tabela"><i class="ti ti-table" aria-hidden="true"></i><span>Tabela</span></button>
                  <button type="button" data-tp-vista="curvas" aria-pressed="false" aria-label="Curvas"><i class="ti ti-chart-line" aria-hidden="true"></i><span>Curvas</span></button>
                </div>
              </div>
            </header>
            <div class="tp-vista-caixa" data-tp-corpo></div>
          </section>
          <aside class="tp-lado">
            <section class="tp-cartao tp-bloco" style="--i:3" aria-labelledby="${uid}-mudou">
              <header class="tp-cab"><h3 id="${uid}-mudou">O que mais mudou</h3><span class="tp-sub">por bairro</span></header>
              <ol class="tp-mudou" data-tp-mudou></ol>
            </section>
            <div class="balao-maia tp-maia tp-bloco" style="--i:4">
              <span class="maia-orbe" aria-hidden="true"><i class="ic-maia"></i></span>
              <div><p data-tp-maia></p><div class="tp-maia-acoes"><button type="button" class="tp-btn-maia" data-tp-relatorio><i class="ti ti-file-text" aria-hidden="true"></i>Montar o relatório</button>${irMapa ? '<button type="button" class="btn-sec tp-p" data-tp-maia-mapa><i class="ti ti-map-pin" aria-hidden="true"></i>Ver no mapa</button>' : ''}</div></div>
            </div>
          </aside>
        </div>
      </div>
    </div>`;

    // Entrada em cascata dos blocos (a cada troca de modo); sem movimento, nada.
    function cascata() {
      const raiz = q('.tp');
      raiz.classList.remove('tp-anima');
      if (semMovimento()) return;
      void raiz.offsetWidth;
      raiz.classList.add('tp-anima');
      // Só a entrada: o que se redesenha depois (placas, vistas) não volta a entrar em cascata.
      clearTimeout(cascata.tmr);
      cascata.tmr = setTimeout(() => raiz.classList.remove('tp-anima'), 1400);
    }

    // ======================= ACOMPANHAR =======================
    const filtroAcomp = (o) => noRecorte(o);
    const xPct = (t, j = J) => ((t - j.de) / (j.ate - j.de)) * 100;
    const hora = (t) => GC.rotuloHora(t);
    const quando = (t) => (escala === 'dia' ? hora(t) : `${GC.rotuloDia(GC.inicioDoDia(t), agora()).split(' · ')[0]} ${hora(t)}`);
    const abertasEm = (t) => T.abertasEm(t, ocorrencias(), hist, filtroAcomp);

    // O comum da hora: as ocorrências de partida do cenário já abertas naquela hora mais a mediana do que o histórico
    // tinha aberto no mesmo dia da semana e na mesma hora, nas últimas GC.SEMANAS_PULSO semanas (a conta do Pulso,
    // js/clima-cidade.js, estendida ao longo do dia e no recorte do perfil). Em agora, bate com GC.medirPulso.
    const idsPartida = new Set((GC.data.ocorrencias || []).filter((o) => o.status !== 'resolvida').map((o) => o.id));
    function comumEm(t) {
      if (!GC.medianaPulso || !GC.historicoEm) return null;
      const semanas = GC.SEMANAS_PULSO || 8;
      const xs = [];
      for (let k = 1; k <= semanas; k++) { const tk = t - k * 7 * DIA; xs.push(GC.abertasEm(tk, [], GC.historicoEm(GC.data, tk, AG)).filter(filtroAcomp).length); }
      const partida = ocorrencias().filter((o) => idsPartida.has(o.id) && o.criadaEm <= t && filtroAcomp(o)).length;
      return Math.round(partida + GC.medianaPulso(xs));
    }

    function preparar() {
      AG = agora();
      J = T.janela(escala, AG);
      hist = T.historico(GC.data, escala, AG);
      serie = T.serie({ janela: J, ocorrencias: ocorrencias(), historico: hist, agora: AG, filtro: filtroAcomp });
      marcos = T.marcos({ janela: J, ocorrencias: ocorrencias(), historico: hist, agora: AG, filtro: filtroAcomp, agenda: agenda() || [] });
      // Barras: uma por hora no dia, uma a cada 6 horas na semana. O valor é o maior número de abertas na barra;
      // depois de agora, o comum da hora (o previsto, hachurado).
      const tam = escala === 'dia' ? HORA : 6 * HORA;
      const n = Math.round((J.ate - J.de) / tam);
      barras = Array.from({ length: n }, (_, i) => {
        const b0 = J.de + i * tam; const b1 = b0 + tam;
        const pts = serie.filter((p) => p.t >= b0 && p.t < b1);
        return { b0, b1, v: pts.length ? Math.max(...pts.map((p) => p.n)) : null, futura: b0 > AG, comum: comumEm(b0 + tam / 2) };
      });
      const r = q('[data-tp-trilha]');
      r.min = J.de; r.max = J.ate; r.step = J.passo;
      preparadoEm = Date.now();
      assinaturaDados = assinar();
    }
    // O que muda a curva: alerta novo, resolvido ou que andou (a cada render, só refaz quando muda ou a cada minuto).
    const assinar = () => ocorrencias().map((o) => `${o.id}:${o.status}:${o.resolvidaEm || ''}`).join('|');

    function desenharGrafico() {
      const g = q('[data-tp-grafico]');
      const svg = q('[data-tp-barras]');
      const W = Math.max(280, g.clientWidth || 720); const H = Math.max(120, (svg.clientHeight || 190));
      const n = barras.length;
      yMax = Math.max(4, ...barras.map((b) => Math.max(b.v || 0, b.comum || 0))) * 1.12;
      const gap = Math.max(2, Math.min(6, (W / n) * 0.2));
      const bw = (W - gap * (n - 1)) / n;
      const y = (v) => H - (v / yMax) * (H - 6);
      const xb = (i) => i * (bw + gap);
      const rx = Math.min(6, bw / 2);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      const comum = barras.some((b) => b.comum !== null)
        ? `<path class="tp-comum" d="M${barras.map((b, i) => `${(xb(i) + bw / 2).toFixed(1)} ${y(b.comum || 0).toFixed(1)}`).join(' L')}"/>` : '';
      svg.innerHTML = `<defs><pattern id="${uid}-hach" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.4" height="6" class="tp-hach-traco"/></pattern></defs>
        <line class="tp-base" x1="0" x2="${W}" y1="${H - 0.5}" y2="${H - 0.5}"/>
        ${barras.map((b, i) => {
          const v = b.futura ? b.comum : b.v;
          if (v === null || v === undefined) return '';
          const h = Math.max(2, H - y(v));
          return `<rect class="${b.futura ? 'tp-bh futura' : 'tp-bh'}" data-i="${i}" style="--i:${i}${b.futura ? `;fill:url(#${uid}-hach)` : ''}" x="${xb(i).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}"/>`;
        }).join('')}${comum}`;
      svg.classList.toggle('anima', animarBarras && !semMovimento());
      animarBarras = false;
      // Eixo: 0h, 6h, 12h, 18h e 24h no dia; os dias na semana.
      const marcas = escala === 'dia' ? [0, 6, 12, 18, 24].map((h) => ({ t: J.de + h * HORA, rot: `${h}h` }))
        : Array.from({ length: 7 }, (_, i) => ({ t: J.de + i * DIA + DIA / 2, rot: GC.rotuloDia(J.de + i * DIA, AG).split(' · ')[0].replace(/^./, (x) => x.toUpperCase()) }));
      q('[data-tp-eixo]').innerHTML = marcas.map((m) => `<span style="left:${xPct(m.t)}%">${esc(m.rot)}</span>`).join('');
      q('[data-tp-linha-agora]').style.left = `${xPct(AG)}%`;
      q('[data-tp-linha-agora]').hidden = xPct(AG) >= 99.5;
      q('[data-tp-r-prev]').style.left = `${Math.min(100, xPct(AG))}%`;
      desenharMarcos();
      desenharFaixas();
    }

    // Marcos em pílulas sobre a curva, em duas filas; o que não cabe fica só na lista (e na faixa da secretaria).
    function desenharMarcos() {
      const caixa = q('[data-tp-marcos]');
      caixa.innerHTML = marcos.map((m, i) => `<button type="button" class="tp-marco ${m.tipo}" data-i="${i}" style="left:${xPct(m.t)}%" aria-label="${esc(rotuloMarco(m))}"><i aria-hidden="true"></i><span>${esc(m.titulo)}</span></button>`).join('');
      const W = caixa.clientWidth || 1;
      const filas = [-Infinity, -Infinity];
      [...caixa.children].forEach((b) => {
        const w = b.offsetWidth; const centro = (Number.parseFloat(b.style.left) / 100) * W;
        const ini = Math.max(0, Math.min(W - w, centro - w / 2));
        const f = ini > filas[0] + 4 ? 0 : ini > filas[1] + 4 ? 1 : -1;
        if (f < 0) { b.hidden = true; return; }
        filas[f] = ini + w;
        b.style.left = `${ini}px`; b.style.top = `${f * 30}px`;
      });
      [...caixa.children].forEach((b) => {
        const m = marcos[+b.dataset.i];
        b.addEventListener('click', () => { pararReplay(); irPara(m.t); });
      });
    }
    const ondeDe = (m) => (m.bairroId && BAIRRO[m.bairroId] ? BAIRRO[m.bairroId].nome : m.local || '');
    const rotuloMarco = (m) => `${quando(m.t)}, ${VERBO[m.tipo]()}: ${m.titulo}${ondeDe(m) ? `, ${ondeDe(m)}` : ''}`;

    // Uma faixa por secretaria (do recorte): os marcos dela e as abertas no instante.
    function desenharFaixas() {
      const passado = Math.min(100, xPct(AG));
      q('[data-tp-faixas]').innerHTML = areasVisiveis.map((a) => {
        const dela = marcos.map((m, i) => ({ m, i })).filter((x) => x.m.area === a.id);
        return `<div class="tp-f-nome"><span class="tp-ic" aria-hidden="true"><i class="ti ti-${ICONE_AREA[a.id] || 'building'}"></i></span>${esc(a.nome)}</div>
          <div class="tp-pista"><span class="tp-pista-futuro" style="left:${passado}%"></span>
            ${dela.map(({ m, i }) => `<button type="button" class="tp-pt ${m.tipo}" data-i="${i}" style="left:${xPct(m.t)}%" aria-label="${esc(`${a.nome}, ${rotuloMarco(m)}`)}" title="${esc(rotuloMarco(m))}"><i></i></button>`).join('')}
            <span class="tp-pista-agora"></span></div>
          <div class="tp-f-abertas" data-tp-abertas="${a.id}"></div>`;
      }).join('') + `<span></span><div class="tp-f-eixo mono" aria-hidden="true">${q('[data-tp-eixo]').innerHTML}</div><span></span>`;
      qa('[data-tp-faixas] .tp-pt').forEach((b) => b.addEventListener('click', () => { const m = marcos[+b.dataset.i]; pararReplay(); irPara(m.t); }));
    }

    // ---- mini mapa dos bairros ----
    function svgMapa() {
      return `<svg viewBox="0 0 ${geo.W} ${geo.H}" aria-hidden="true" focusable="false">${bairros.map((b) => {
        const [cx, cy] = geo.centro[b.id];
        return `<polygon class="tp-b tp-b-ok" data-b="${b.id}" points="${pontos(b)}"/>
          <text class="tp-b-n" data-n="${b.id}" x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}"></text>`;
      }).join('')}</svg>`;
    }
    q('[data-tp-camada-inst]').innerHTML = svgMapa();
    q('[data-tp-camada-agora]').innerHTML = svgMapa();
    function pintar(camada, dados) {
      dados.forEach((d) => {
        const p = camada.querySelector(`[data-b="${d.id}"]`);
        if (p && p.getAttribute('class') !== `tp-b tp-b-${d.situacao}`) p.setAttribute('class', `tp-b tp-b-${d.situacao}`);
        const n = camada.querySelector(`[data-n="${d.id}"]`);
        if (n) { n.textContent = d.n || ''; n.setAttribute('class', `tp-b-n${d.situacao === 'critica' ? ' escuro' : ''}`); }
      });
    }
    const descreverMapa = (dados, rot) => {
      const piores = dados.filter((d) => d.n).sort((a, b) => b.criticas - a.criticas || b.n - a.n).slice(0, 3);
      return `Mapa ${rot}: ${piores.length ? piores.map((d) => `${d.nome}, ${plural(d.n, 'aberta', 'abertas')}`).join('; ') : 'nenhum bairro com ocorrência aberta'}.`;
    };

    // ---- frase, números e lista ----
    function frase(t) {
      const m = T.mudanca({ t, janela: J, ocorrencias: ocorrencias(), historico: hist, bairros, filtro: filtroAcomp });
      if (!m) return escala === 'dia' ? 'Começo do dia. Arraste a régua ou passe o dia para ver como ele andou.' : 'Começo da semana. Arraste a régua para ver como ela andou.';
      const tend = m.delta > 0 ? `<b>${plural(m.delta, 'alerta a mais', 'alertas a mais')}</b> que às ${hora(m.antes)}`
        : m.delta < 0 ? `<b>${plural(-m.delta, 'alerta a menos', 'alertas a menos')}</b> que às ${hora(m.antes)}` : `O mesmo número que às ${hora(m.antes)}`;
      const p = T.pico(serie.filter((x) => x.t <= t));
      const picoTxt = p.t < t - 30 * MIN ? ` Pico ${escala === 'dia' ? 'do dia' : 'da semana'} até aqui: ${p.n}, ${esc(quando(p.t))}.` : '';
      return `${tend}.${m.subiu ? ` O que mais subiu: <b>${esc(m.subiu.nome)}</b> (+${m.subiu.delta}).` : ''}${picoTxt}`;
    }
    // A pílula do comum: as abertas do instante contra o comum da hora (a mesma conta da linha tracejada, para a
    // pílula e a curva dizerem a mesma coisa). Texto de GC.textoDoComum, o mesmo do Início.
    function pilulaComum(t, n) {
      const p = q('[data-tp-comum]');
      const c = comumEm(t);
      const m = c === null ? null : { diferenca: n - c };
      p.hidden = !m || !GC.textoDoComum;
      if (p.hidden) return;
      p.textContent = GC.textoDoComum(m);
      p.className = `tend${!m.diferenca ? ' neutro' : m.diferenca > 0 ? ' ruim' : ''}`;
    }
    function numeros(t) {
      const i = GC.indicadoresEm(t, AG);
      const a = inst === null ? null : GC.indicadoresEm(AG, AG);
      const v = (x, y, un) => (a === null || x === y ? '' : `${sinal(x - y)}${Math.abs(x - y)}${un} que agora`);
      const lista = [
        i.leitos && ['heartbeat', 'UTI ocupada', `${i.leitos.utiPct}%`, v(i.leitos.utiPct, a && a.leitos.utiPct, ' p.p.')],
        i.leitos && ['bed', 'Leitos ocupados', `${i.leitos.pct}%`, v(i.leitos.pct, a && a.leitos.pct, ' p.p.')],
        i.bo && ['shield', 'B.O.s no dia até a hora', String(i.bo.noDia), ''],
        i.frota && ['bus', 'Ônibus disponíveis', `${i.frota.disponibilidadePct}%`, v(i.frota.disponibilidadePct, a && a.frota.disponibilidadePct, ' p.p.')],
        i.frota && ['ambulance', 'Resposta do SAMU', `${i.frota.tempoRespostaMin} min`, v(i.frota.tempoRespostaMin, a && a.frota.tempoRespostaMin, ' min')],
      ].filter(Boolean);
      q('[data-tp-nums]').innerHTML = lista.map(([ic, rot, n, d]) => `<li><span class="tp-ic" aria-hidden="true"><i class="ti ti-${ic}"></i></span><div><small>${esc(rot)}</small><b>${esc(n)}</b></div><span class="tp-var mono">${esc(d)}</span></li>`).join('');
    }
    let feedAntes = '';
    function feed(t) {
      // Depois de agora só entra o que já estava marcado (a agenda): nada inventado, e com "· prev." na hora.
      const ate = marcos.filter((m) => m.t <= t && (m.tipo !== 'agenda' || m.t > AG)).reverse().slice(0, 5);
      const chave = `${ate.map((m) => m.t).join()}|${inst !== null}`;
      if (chave === feedAntes) return;
      const tinha = new Set(feedAntes.split('|')[0].split(','));
      const primeira = feedAntes === '';
      feedAntes = chave;
      q('[data-tp-feed]').innerHTML = ate.length ? ate.map((m, k) => `<li class="${m.tipo}${k === 0 && inst !== null ? ' atual' : ''}${!primeira && !tinha.has(String(m.t)) ? ' tp-entra' : ''}">
        <button type="button" data-t="${m.t}"><span class="tp-q" aria-hidden="true"><i class="ti ti-${ICONE_MARCO[m.tipo]}"></i></span>
        <span class="txt"><span class="tit">${esc(m.titulo)}</span><span class="sub">${esc(VERBO[m.tipo]())}${ondeDe(m) ? ` · ${esc(ondeDe(m))}` : ''}</span></span><span class="mono">${esc(quando(m.t))}${m.t > AG ? ' · prev.' : ''}</span></button></li>`).join('')
        : `<li><p class="tp-vazio">Nada de urgência ${esc(GC.nomeUrgencia('critica').toLowerCase())} ou ${esc(GC.nomeUrgencia('alta').toLowerCase())} até esta hora.</p></li>`;
      qa('[data-tp-feed] [data-t]').forEach((b) => b.addEventListener('click', () => { pararReplay(); irPara(+b.dataset.t); }));
    }

    // O que segue o instante a cada quadro: cursor, régua, barras acesas e o número.
    function moverCursor(t) {
      const x = xPct(t);
      const cur = q('[data-tp-cursor]');
      cur.style.left = `${x}%`;
      cur.hidden = inst === null;
      q('[data-tp-balao]').textContent = quando(t);
      q('[data-tp-r-pol]').style.left = `${x}%`;
      q('[data-tp-r-feito]').style.width = `${Math.min(x, xPct(AG))}%`;
      const r = q('[data-tp-trilha]');
      if (+r.value !== t) r.value = t;
      qa('[data-tp-barras] .tp-bh').forEach((b) => { const br = barras[+b.dataset.i]; b.classList.toggle('depois', !br.futura && br.b0 > t); });
      qa('.tp-pista-agora').forEach((a) => { a.style.left = `${x}%`; });
    }
    // Depois de agora (a régua vai até o fim da janela): o número é o comum da hora (comumEm, a mesma conta da
    // linha tracejada e da hachura), o mapa, os números e as secretarias ficam no agora, e a lista traz só a agenda.
    function atualizarInstante() {
      const t = inst === null ? AG : inst;
      const prev = t > AG;
      const abertas = abertasEm(prev ? AG : t);
      const comum = prev ? comumEm(t) : null;
      const n = prev && comum !== null ? comum : abertas.length;
      contarAte(q('[data-tp-n]'), n);
      q('[data-tp-n-rot]').textContent = prev ? (n === 1 ? 'prevista nesta hora' : 'previstas nesta hora') : n === 1 ? 'aberta nesta hora' : 'abertas nesta hora';
      q('[data-tp-hora]').textContent = quando(t);
      q('[data-tp-hora-rot]').innerHTML = inst === null ? '<span class="ponto-vivo" aria-hidden="true"></span>ao vivo' : prev ? 'previsão' : 'passado';
      if (prev) q('[data-tp-comum]').hidden = true; else pilulaComum(t, n);
      q('[data-tp-frase]').innerHTML = prev
        ? `Previsão: nesta hora costumam estar <b>${plural(n, 'alerta aberto', 'alertas abertos')}</b>, pelo comum das últimas ${GC.SEMANAS_PULSO || 8} semanas. É estimativa, não alerta.`
        : frase(t);
      if (irMapa) { const b = q('[data-tp-ir-mapa]'); b.disabled = prev; b.title = prev ? 'O mapa mostra até agora' : ''; }
      q('[data-tp-aovivo]').hidden = inst === null || modo !== 'acompanhar';
      moverCursor(t);
      qa('[data-tp-marcos] .tp-marco').forEach((b) => b.classList.toggle('depois', marcos[+b.dataset.i].t > t));
      qa('[data-tp-faixas] .tp-pt').forEach((b) => b.classList.toggle('depois', marcos[+b.dataset.i].t > t));
      areasVisiveis.forEach((a) => {
        const k = abertas.filter((o) => o.area === a.id).length;
        const c = q(`[data-tp-abertas="${a.id}"]`); if (c) c.innerHTML = `<b>${k}</b> ${k === 1 ? 'aberta' : 'abertas'}`;
      });
      const tr = q('[data-tp-trilha]');
      tr.setAttribute('aria-valuetext', prev ? `Previsão, ${quando(t)}: cerca de ${plural(n, 'alerta aberto', 'alertas abertos')} (o comum da hora)` : `${inst === null ? `Agora, ${quando(t)}` : quando(t)}: ${plural(n, 'alerta aberto', 'alertas abertos')}`);
      const rot = inst === null || prev ? 'agora' : `às ${quando(t)}`;
      numeros(prev ? AG : t);
      const dados = T.porBairro(abertas, bairros);
      pintar(q('[data-tp-camada-inst]'), dados);
      q('[data-tp-mapa]').setAttribute('aria-label', descreverMapa(dados, rot));
      q('[data-tp-mapa-quando]').textContent = rot;
      q('[data-tp-num-quando]').textContent = rot;
      q('[data-tp-feed-quando]').textContent = inst === null ? 'até agora' : prev ? `até ${quando(t)}, com o previsto` : `até ${quando(t)}`;
      q('[data-tp-sec-quando]').textContent = `Abertas ${rot}`;
      atualizarCortina();
      feed(t);
    }
    function irPara(t) {
      t = Math.max(J.de, Math.min(J.ate, t));
      inst = Math.abs(t - AG) < J.passo / 2 ? null : Math.min(J.ate, Math.round((t - J.de) / J.passo) * J.passo + J.de);
      atualizarInstante();
    }
    // "Abertas nesta hora" conta até o valor (do que estava ao novo); durante o replay e sem movimento, direto.
    function contarAte(alvoEl, n) {
      const de = Number(alvoEl.dataset.valor ?? alvoEl.textContent) || 0;
      alvoEl.dataset.valor = n;
      cancelAnimationFrame(contarAte.raf);
      if (replay || semMovimento() || de === n) { alvoEl.textContent = n; return; }
      const ini = performance.now(); const dur = Math.min(700, 180 + Math.abs(n - de) * 30);
      const passo = (ms) => {
        const k = Math.min(1, (ms - ini) / dur); const e = 1 - Math.pow(1 - k, 3);
        alvoEl.textContent = Math.round(de + (n - de) * e);
        if (k < 1) contarAte.raf = requestAnimationFrame(passo);
      };
      contarAte.raf = requestAnimationFrame(passo);
    }

    // Régua: o input de faixa (teclado e leitor de tela) e a curva (arrastar ou tocar).
    const trilha = q('[data-tp-trilha]');
    trilha.addEventListener('input', () => { pararReplay(); irPara(+trilha.value); });
    trilha.addEventListener('keydown', (ev) => {
      const t = inst === null ? AG : inst;
      const passo = ev.shiftKey ? (escala === 'dia' ? HORA : DIA) : J.passo;
      const salto = escala === 'dia' ? 3 * HORA : DIA;
      const k = { ArrowLeft: t - passo, ArrowDown: t - passo, ArrowRight: t + passo, ArrowUp: t + passo, Home: J.de, End: AG, PageDown: t - salto, PageUp: t + salto };
      if (!(ev.key in k)) return;
      ev.preventDefault(); pararReplay(); irPara(k[ev.key]);
    });
    const toque = q('[data-tp-toque]');
    const deEvento = (ev) => { const r = q('[data-tp-grafico]').getBoundingClientRect(); return J.de + (((ev.clientX - r.left) / r.width)) * (J.ate - J.de); };
    toque.addEventListener('pointerdown', (ev) => { pararReplay(); toque.setPointerCapture(ev.pointerId); irPara(deEvento(ev)); });
    toque.addEventListener('pointermove', (ev) => { if (toque.hasPointerCapture(ev.pointerId)) irPara(deEvento(ev)); });
    q('[data-tp-aovivo]').addEventListener('click', () => { pararReplay(); irPara(AG); });
    qa('[data-tp-escala]').forEach((b) => b.addEventListener('click', () => {
      pararReplay();
      escala = b.dataset.tpEscala;
      qa('[data-tp-escala]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      inst = null; feedAntes = '';
      montarAcompanhar();
    }));
    if (irMapa) q('[data-tp-ir-mapa]').addEventListener('click', () => irMapa(inst));
    qa('[data-tp-ir]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.tpIr !== modo) ir({ tela: 'tempo', modo: b.dataset.tpIr, acao: null }); }));
    // Barras refeitas quando a largura muda (a régua e os marcos acompanham).
    if (window.ResizeObserver) {
      let larg = 0;
      new ResizeObserver(() => {
        const w = q('[data-tp-grafico]').clientWidth;
        if (!J || modo !== 'acompanhar' || !w || Math.abs(w - larg) < 2) return;
        larg = w; desenharGrafico(); atualizarInstante();
      }).observe(q('[data-tp-grafico]'));
    }

    // ---- antes e agora (no mini mapa) ----
    function atualizarCortina() {
      const pode = inst !== null && inst < AG;
      const btn = q('[data-tp-cortina]');
      btn.disabled = !pode;
      btn.title = pode ? '' : 'Volte no tempo para comparar com agora';
      const ver = cortina && pode;
      ['[data-tp-camada-agora]', '[data-tp-divisor]', '[data-tp-rot-antes]', '[data-tp-rot-agora]'].forEach((s) => { q(s).hidden = !ver; });
      btn.setAttribute('aria-pressed', String(ver));
      if (ver) { q('[data-tp-rot-antes]').textContent = quando(inst); pintar(q('[data-tp-camada-agora]'), T.porBairro(abertasEm(AG), bairros)); }
    }
    q('[data-tp-cortina]').addEventListener('click', () => { cortina = !cortina; atualizarCortina(); });
    const divisor = q('[data-tp-divisor]');
    const corteMini = (p) => { p = Math.max(5, Math.min(95, p)); q('[data-tp-mapa]').style.setProperty('--corte', `${p}%`); divisor.setAttribute('aria-valuenow', Math.round(p)); };
    const pDe = (ev, alvo) => { const r = alvo.getBoundingClientRect(); return ((ev.clientX - r.left) / r.width) * 100; };
    divisor.addEventListener('pointerdown', (ev) => { divisor.setPointerCapture(ev.pointerId); corteMini(pDe(ev, q('[data-tp-mapa]'))); });
    divisor.addEventListener('pointermove', (ev) => { if (divisor.hasPointerCapture(ev.pointerId)) corteMini(pDe(ev, q('[data-tp-mapa]'))); });
    divisor.addEventListener('keydown', (ev) => {
      const v = +divisor.getAttribute('aria-valuenow');
      const k = { ArrowLeft: v - 5, ArrowDown: v - 5, ArrowRight: v + 5, ArrowUp: v + 5, Home: 5, End: 95 };
      if (ev.key in k) { ev.preventDefault(); corteMini(k[ev.key]); }
    });

    // ---- o dia em 20 segundos ----
    const DURACAO = 20000;
    const rotuloTocar = () => (escala === 'dia' ? 'Passar o dia em 20 segundos' : 'Passar a semana em 20 segundos');
    function pararReplay() {
      if (!replay) return;
      cancelAnimationFrame(replay.raf); clearTimeout(replay.tmr);
      replay = null;
      const b = q('[data-tp-tocar]');
      b.querySelector('i').className = 'ti ti-player-play';
      b.setAttribute('aria-label', rotuloTocar());
    }
    function terminar() {
      pararReplay(); irPara(AG);
      const voz = q('[data-tp-voz]');
      if (voz.checked && GC.falaMaia) {
        const p = T.pico(serie);
        const texto = T.resumoFalado({ escala, serie, marcos, bairros: T.porBairro(abertasEm(AG), bairros), rotuloPico: `${escala === 'dia' ? 'às ' : ''}${quando(p.t)}` });
        GC.falaMaia.falar(GC.textoAssistente ? GC.textoAssistente(texto) : texto);
      }
    }
    function tocar() {
      if (replay) { pararReplay(); return; }
      if (GC.falaMaia) GC.falaMaia.parar();
      const b = q('[data-tp-tocar]');
      b.querySelector('i').className = 'ti ti-player-pause';
      b.setAttribute('aria-label', 'Pausar');
      replay = {};
      if (semMovimento()) {
        // Sem deslizar: de hora em hora (de 6 em 6 horas na semana), um passo a cada 0,7 s.
        const salto = escala === 'dia' ? HORA : 6 * HORA;
        let t = J.de;
        const passo = () => { if (!replay) return; t += salto; if (t >= AG) { terminar(); return; } irPara(t); replay.tmr = setTimeout(passo, 700); };
        irPara(t); replay.tmr = setTimeout(passo, 700);
        return;
      }
      const de = inst !== null && inst < AG - HORA ? inst : J.de;
      const inicio = performance.now();
      const dur = DURACAO * ((AG - de) / Math.max(1, AG - J.de));
      let caro = 0;
      const quadro = (ms) => {
        if (!replay) return;
        const p = Math.min(1, (ms - inicio) / dur);
        if (p >= 1) { terminar(); return; }
        const t = de + (AG - de) * p;
        inst = t;
        // O caro (mapa, números, lista, frase) a cada 250 ms; o cursor e o número a cada quadro.
        if (ms - caro > 250) { caro = ms; atualizarInstante(); } else { const nEl = q('[data-tp-n]'); nEl.textContent = nEl.dataset.valor = abertasEm(t).length; q('[data-tp-hora]').textContent = quando(t); moverCursor(t); }
        replay.raf = requestAnimationFrame(quadro);
      };
      replay.raf = requestAnimationFrame(quadro);
    }
    q('[data-tp-tocar]').addEventListener('click', tocar);

    function montarAcompanhar() {
      preparar();
      animarBarras = true;
      q('[data-tp-dia-tit]').textContent = escala === 'dia' ? 'O dia em 20 segundos' : 'A semana em 20 segundos';
      q('[data-tp-dia-sub]').textContent = escala === 'dia' ? `${GC.rotuloDiaLongo ? GC.rotuloDiaLongo(GC.inicioDoDia(AG)) : curto(AG)} · de 0h às 24h` : `de ${curto(J.de)} a ${curto(AG)}`;
      q('[data-tp-tocar]').setAttribute('aria-label', rotuloTocar());
      desenharGrafico();
      atualizarInstante();
    }

    // ======================= COMPARAR PERÍODOS =======================
    const comp = { diasA: 7, ateA: null, modo: 'anterior', bInicio: null, area: areas && areas.length === 1 ? areas[0] : '', bairro: '', vista: 'mapas', realce: null, fixo: null,
      tabela: 'bairros', ordem: { bairros: ['delta', -1], areas: ['delta', -1] } };
    let R = null, PA = null, PB = null, LIM = null, edicao = null, varreu = false;
    const filtroComp = (o) => noRecorte(o) && (!comp.area || o.area === comp.area) && (!comp.bairro || o.bairroId === comp.bairro);

    function periodos() {
      const a0 = agora();
      LIM = GC.limitesLinhaTempo(a0);
      const n = comp.diasA;
      const pa = GC.encaixarPeriodo(GC.periodoDeDias(n, comp.ateA === null ? GC.inicioDoDia(a0) : comp.ateA, a0), LIM.min, LIM.max, a0);
      comp.modo = GC.referenciaValida(n, comp.modo);
      const pb0 = comp.modo === 'livre' && comp.bInicio !== null ? GC.periodoEntre(comp.bInicio, maisDias(comp.bInicio, n - 1), a0) : GC.periodoReferencia(pa, comp.modo, a0);
      return { pa, pb: GC.encaixarPeriodo(pb0, LIM.min, LIM.max, a0) };
    }
    const rotP = (p) => GC.rotuloPeriodo(p, agora());
    // Valor de um bairro: A (antes) é a comparação PB; B (agora) é o período PA.
    const valA = (id) => R.b.alertas.porBairro[id] || 0;
    const valB = (id) => R.a.alertas.porBairro[id] || 0;
    const pctMuda = (a, b) => (a ? Math.round(((b - a) / a) * 100) : null);
    const textoMuda = (a, b) => { if (a === b) return 'igual'; const p = pctMuda(a, b); return p === null ? `+${b}` : `${sinal(b - a)}${Math.abs(p)}%`; };

    // Recorte: o setor só escolhe entre as pastas dele (com uma só, o campo fica travado nela).
    const fArea = q('[data-tp-f-area]');
    const fBairro = q('[data-tp-f-bairro]');
    fArea.innerHTML = `${areas ? '' : '<option value="">Todas as secretarias</option>'}${areasVisiveis.map((a) => `<option value="${a.id}">${esc(a.nome)}</option>`).join('')}`;
    fArea.value = comp.area;
    fArea.disabled = !!areas && areas.length === 1;
    fBairro.innerHTML = `<option value="">Toda a cidade</option>${bairros.map((b) => `<option value="${b.id}">${esc(b.nome)}</option>`).join('')}`;
    fArea.addEventListener('change', () => { comp.area = fArea.value; desenharComparar(); });
    fBairro.addEventListener('change', () => { comp.bairro = fBairro.value; desenharComparar(); });

    // Atalhos: o período principal e a comparação de uma vez.
    function combos() {
      const a0 = agora();
      const at = Object.fromEntries(GC.atalhosPeriodo(a0).map((x) => [x.id, x]));
      return [
        at.hoje && { id: 'hoje', rotulo: 'Hoje × ontem', p: at.hoje, modo: 'anterior' },
        at.ult7 && { id: 'ult7', rotulo: '7 dias × os 7 antes', p: at.ult7, modo: 'anterior' },
        at.esteMes && { id: 'esteMes', rotulo: 'Este mês × o anterior', p: at.esteMes, modo: 'mes' },
        at.ult30 && { id: 'ult30', rotulo: '30 dias × os 30 antes', p: at.ult30, modo: 'anterior' },
      ].filter(Boolean).filter((c) => c.p.inicio >= LIM.min);
    }
    function desenharCombos() {
      q('[data-tp-combos]').innerHTML = combos().map((c) => {
        const liga = PA.inicio === c.p.inicio && PA.ate === c.p.ate && comp.modo === GC.referenciaValida(PA.dias, c.modo);
        return `<button type="button" class="chip-f" data-tp-combo="${c.id}" aria-pressed="${liga}">${esc(c.rotulo)}</button>`;
      }).join('');
    }
    q('[data-tp-combos]').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-tp-combo]'); if (!b) return;
      const c = combos().find((x) => x.id === b.dataset.tpCombo); if (!c) return;
      const p = GC.periodoEntre(c.p.inicio, c.p.ate, agora());
      Object.assign(comp, { diasA: p.dias, ateA: p.ate, modo: c.modo, bInicio: null });
      desenharComparar();
    });

    // "Antes", "Agora", "Depois": onde cada período fica em relação ao outro.
    function legenda(p, o, principal) {
      if (p.ate < o.inicio) return 'Antes';
      if (p.inicio > o.ate) return p.ate === GC.inicioDoDia(agora()) ? 'Agora' : 'Depois';
      return principal ? 'Período' : 'Comparar com';
    }
    function desenharPeriodos() {
      [['a', PA, null, PB], ['b', PB, PA, PA]].forEach(([k, p, base, outro]) => {
        const rot = rotP(p);
        const det = GC.detalhePeriodo(p, agora(), base);
        const cap = legenda(p, outro, k === 'a');
        q(`[data-tp-faixa="${k}"]`).textContent = rot;
        q(`[data-tp-det="${k}"]`).textContent = det;
        q(`[data-tp-cap="${k}"]`).textContent = cap;
        q(`[data-tp-editar="${k}"]`).setAttribute('aria-label', `Período ${k === 'a' ? 'B' : 'A'}, ${cap.toLowerCase()}: ${rot}, ${det}. Mudar as datas`);
      });
    }

    // ---- escolher as datas (numa folha) ----
    const mesDe = (t) => { const x = new Date(t); return { ano: x.getFullYear(), mes: x.getMonth() }; };
    const mesMais = ({ ano, mes }, n) => { const x = new Date(ano, mes + n, 1); return { ano: x.getFullYear(), mes: x.getMonth() }; };
    const inicioMes = (m) => new Date(m.ano, m.mes, 1).getTime();
    const fimMes = (m) => new Date(m.ano, m.mes + 1, 0).getTime();
    const fq = (s) => edicao.el.querySelector(s);
    const fqa = (s) => [...edicao.el.querySelectorAll(s)];
    function intervaloVisto() {
      const n = comp.diasA;
      if (edicao.k === 'b') { const i = edicao.hover !== null ? edicao.hover : edicao.inicio; return { inicio: i, ate: maisDias(i, n - 1), previa: edicao.hover !== null }; }
      if (edicao.fase === 'fim') { const o = edicao.hover !== null ? edicao.hover : edicao.inicio; return { inicio: Math.min(edicao.inicio, o), ate: Math.max(edicao.inicio, o), previa: true }; }
      return { inicio: edicao.inicio, ate: edicao.ate, previa: false };
    }
    const diaFora = (d) => d < LIM.min || d > LIM.max || (edicao.k === 'b' && maisDias(d, comp.diasA - 1) > LIM.max);
    // Os últimos 12 meses: um clique escolhe o mês inteiro (A: começa no dia 1, com o tamanho de B). O mês do outro
    // período aparece contornado.
    function desenharMeses12() {
      const outro = edicao.k === 'a' ? PB : PA;
      const ult = mesDe(LIM.max);
      const lista = Array.from({ length: 12 }, (_, i) => mesMais(ult, i - 11));
      const anoHoje = ult.ano;
      fq('[data-tp-meses12]').innerHTML = lista.map((m) => {
        const i0 = inicioMes(m); const i1 = fimMes(m);
        const fora = i1 < LIM.min || i0 > LIM.max;
        const liga = edicao.k === 'a' ? edicao.inicio === Math.max(i0, LIM.min) && edicao.ate === Math.min(i1, LIM.max) : edicao.inicio === i0;
        const toca = outro.inicio <= i1 && outro.ate >= i0;
        return `<button type="button" data-tp-mes12="${i0}" aria-pressed="${liga}" class="${toca ? 'outro' : ''}"${fora ? ' disabled' : ''} aria-label="${GC.rotuloMes(m.ano, m.mes)}${toca ? ' (tem o outro período)' : ''}">${MESES_CURTOS[m.mes]}${m.ano !== anoHoje ? `/${String(m.ano).slice(-2)}` : ''}</button>`;
      }).join('');
    }
    function desenharDias() {
      const m = edicao.mes;
      const hoje = GC.inicioDoDia(agora());
      const sem = GC.DIAS_SEMANA.map((s) => `<span class="sem" aria-hidden="true">${s[0].toUpperCase()}</span>`).join('');
      fq('[data-tp-mes-nome]').textContent = GC.rotuloMes(m.ano, m.mes);
      fq('[data-tp-dias]').innerHTML = `<div class="tp-cal-grade" role="grid" aria-label="${GC.rotuloMes(m.ano, m.mes)}">${sem}${GC.gradeMes(m.ano, m.mes).flat().map((d) => (d === null ? '<span></span>'
        : `<button type="button" class="tp-cal-d${d === hoje ? ' hoje' : ''}" data-dia="${d}" tabindex="-1"${diaFora(d) ? ' disabled' : ''} aria-label="${GC.rotuloDiaLongo(d)}${d === hoje ? ' (hoje)' : ''}">${new Date(d).getDate()}</button>`)).join('')}</div>`;
      const [ant, prox] = fqa('[data-tp-mes]');
      ant.disabled = inicioMes(m) <= LIM.min;
      prox.disabled = fimMes(m) >= LIM.max;
      pintarDias();
    }
    function pintarDias() {
      const v = intervaloVisto();
      const outro = edicao.k === 'a' ? PB : PA;
      fqa('[data-tp-dias] [data-dia]').forEach((b) => {
        const d = +b.dataset.dia;
        const dentro = d >= v.inicio && d <= v.ate;
        b.classList.toggle('dentro', dentro); b.classList.toggle('previa', dentro && v.previa);
        b.classList.toggle('ini', d === v.inicio); b.classList.toggle('fim', d === v.ate);
        b.classList.toggle('no-outro', d >= outro.inicio && d <= outro.ate);
        b.setAttribute('aria-selected', String(dentro && !v.previa));
        b.tabIndex = d === edicao.foco ? 0 : -1;
      });
      const n = Math.round((maisDias(v.ate, 1) - v.inicio) / DIA);
      fq('[data-tp-escolha]').innerHTML = edicao.k === 'a' && edicao.fase === 'fim'
        ? `<b>${curto(edicao.inicio)}</b> a … agora clique no último dia (até ${GC.MAX_DIAS_COMPARAR} dias)`
        : `<b>${faixaTxt(v.inicio, v.ate)}</b> · ${plural(n, 'dia', 'dias')}${edicao.k === 'b' ? ' (o mesmo tamanho de B)' : ''}`;
      fq('[data-tp-aplicar]').disabled = edicao.k === 'a' && edicao.fase === 'fim';
      fqa('[data-tp-atalhos] [data-ini]').forEach((b) => b.setAttribute('aria-pressed', String(!v.previa && +b.dataset.ini === v.inicio && +b.dataset.ate === v.ate)));
    }
    function desenharAtalhos() {
      const a0 = agora();
      const lista = edicao.k === 'a'
        ? GC.atalhosPeriodo(a0).filter((x) => x.inicio >= LIM.min && x.ate <= LIM.max && (maisDias(x.ate, 1) - x.inicio) / DIA <= GC.MAX_DIAS_COMPARAR)
        : GC.referenciasComparar(PA.dias).map((r) => { const p = GC.encaixarPeriodo(GC.periodoReferencia(PA, r.id, a0), LIM.min, LIM.max, a0); return { id: r.id, rotulo: r.rotulo, titulo: r.titulo, inicio: p.inicio, ate: p.ate }; });
      fq('[data-tp-atalhos]').innerHTML = lista.map((x) => `<button type="button" class="chip-f" data-atalho="${x.id}" data-ini="${x.inicio}" data-ate="${x.ate}" aria-pressed="false"${x.titulo ? ` title="${esc(x.titulo)}"` : ''}>${esc(x.rotulo)} <small class="mono">${faixaTxt(x.inicio, x.ate)}</small></button>`).join('');
    }
    function abrirEdicao(k) {
      if (!GC.pecasV2) return;
      const p = k === 'a' ? PA : PB;
      const letra = k === 'a' ? 'B' : 'A';
      edicao = { k, inicio: p.inicio, ate: p.ate, fase: 'pronto', hover: null, foco: p.inicio, mes: mesDe(p.ate), el: null, folha: null };
      const ajuda = k === 'a' ? `Um atalho, um mês ou o primeiro e o último dia (até ${GC.MAX_DIAS_COMPARAR}). O período A aparece contornado.`
        : `Um atalho, um mês ou o primeiro dia: A tem ${plural(PA.dias, 'dia', 'dias')}, como B. O período B aparece contornado.`;
      const botao = q(`[data-tp-editar="${k}"]`);
      const folha = GC.pecasV2.folha({
        rotulo: `Escolher o período ${letra}`,
        topo: `<span class="tp-folha-letra ${k === 'a' ? 'b' : 'a'}" aria-hidden="true">${letra}</span>`,
        titulo: k === 'a' ? 'Período B' : 'Período A',
        sub: esc(ajuda),
        corpo: `<div class="tp-cal">
            <section><h4>Atalhos</h4><div class="tp-cal-atalhos" data-tp-atalhos role="group" aria-label="Atalhos"></div></section>
            <section><h4>Meses</h4><div class="tp-cal-meses" data-tp-meses12 role="group" aria-label="Meses"></div></section>
            <section><h4>Ou escolha os dias</h4>
              <div class="tp-cal-nav"><button type="button" class="btn-circ" data-tp-mes="-1" aria-label="Mês anterior"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
                <b data-tp-mes-nome></b><button type="button" class="btn-circ" data-tp-mes="1" aria-label="Próximo mês"><i class="ti ti-chevron-right" aria-hidden="true"></i></button></div>
              <div data-tp-dias></div></section>
            <p class="tp-cal-escolha" data-tp-escolha aria-live="polite"></p>
          </div>`,
        pe: '<button type="button" class="btn-sec" data-tp-cancelar>Cancelar</button><button type="button" class="btn-primario" data-tp-aplicar>Aplicar</button>',
        aoFechar: () => {
          if (edicao && edicao.folha === folha) edicao = null;
          botao.setAttribute('aria-expanded', 'false');
        },
      });
      edicao.folha = folha; edicao.el = folha.el;
      folha.el.classList.add('tp-folha');
      botao.setAttribute('aria-expanded', 'true');
      desenharAtalhos(); desenharMeses12(); desenharDias();
      ligarFolha(folha.el);
    }
    function fecharEdicao(foco = true) {
      if (!edicao) return false;
      const f = edicao.folha;
      edicao = null;
      f.fechar(!foco);
      return true;
    }
    function aplicar(inicio, ate, modoRef) {
      if (edicao.k === 'a') { const p = GC.periodoEntre(inicio, ate, agora()); comp.diasA = p.dias; comp.ateA = p.ate; } else { comp.modo = modoRef || 'livre'; comp.bInicio = modoRef ? null : inicio; }
      fecharEdicao();
      desenharComparar();
    }
    function clicarDia(d) {
      if (diaFora(d)) return;
      edicao.foco = d;
      if (edicao.k === 'b') { Object.assign(edicao, { inicio: d, ate: maisDias(d, comp.diasA - 1), hover: null }); pintarDias(); return; }
      if (edicao.fase === 'fim') {
        let ini = Math.min(edicao.inicio, d); const fim = Math.max(edicao.inicio, d);
        if ((maisDias(fim, 1) - ini) / DIA > GC.MAX_DIAS_COMPARAR) ini = maisDias(fim, -(GC.MAX_DIAS_COMPARAR - 1));
        Object.assign(edicao, { inicio: ini, ate: fim, fase: 'pronto', hover: null });
      } else Object.assign(edicao, { inicio: d, ate: d, fase: 'fim', hover: null });
      pintarDias();
    }
    function focarDia(d) {
      const alvo = Math.min(LIM.max, Math.max(LIM.min, d));
      const m = mesDe(alvo);
      edicao.foco = alvo;
      if (m.ano !== edicao.mes.ano || m.mes !== edicao.mes.mes) { edicao.mes = m; desenharDias(); } else pintarDias();
      const b = fq(`[data-tp-dias] [data-dia="${alvo}"]`); if (b) b.focus();
    }
    function ligarFolha(f) {
      const dias = f.querySelector('[data-tp-dias]');
      dias.addEventListener('click', (ev) => { const b = ev.target.closest('[data-dia]'); if (b && !b.disabled) clicarDia(+b.dataset.dia); });
      dias.addEventListener('pointerover', (ev) => {
        if (!edicao) return;
        const b = ev.target.closest('[data-dia]');
        const novo = b && !b.disabled && (edicao.k === 'b' || edicao.fase === 'fim') ? +b.dataset.dia : null;
        if (novo !== edicao.hover) { edicao.hover = novo; pintarDias(); }
      });
      dias.addEventListener('pointerleave', () => { if (edicao && edicao.hover !== null) { edicao.hover = null; pintarDias(); } });
      dias.addEventListener('keydown', (ev) => {
        const b = ev.target.closest('[data-dia]'); if (!b) return;
        const d = +b.dataset.dia;
        const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (passos[ev.key]) { ev.preventDefault(); focarDia(maisDias(d, passos[ev.key])); } else if (ev.key === 'PageUp' || ev.key === 'PageDown') { ev.preventDefault(); focarDia(GC.mesesAntes(d, ev.key === 'PageUp' ? 1 : -1)); }
      });
      f.querySelectorAll('[data-tp-mes]').forEach((b) => b.addEventListener('click', () => { edicao.mes = mesMais(edicao.mes, +b.dataset.tpMes); desenharDias(); }));
      f.querySelector('[data-tp-meses12]').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-tp-mes12]'); if (!b || b.disabled) return;
        const i0 = +b.dataset.tpMes12; const m = mesDe(i0);
        if (edicao.k === 'a') aplicar(Math.max(i0, LIM.min), Math.min(fimMes(m), LIM.max), null);
        else aplicar(Math.max(i0, LIM.min), null, null);
      });
      f.querySelector('[data-tp-atalhos]').addEventListener('click', (ev) => { const b = ev.target.closest('[data-ini]'); if (b) aplicar(+b.dataset.ini, +b.dataset.ate, edicao.k === 'b' ? b.dataset.atalho : null); });
      f.querySelector('[data-tp-aplicar]').addEventListener('click', () => { const v = intervaloVisto(); aplicar(edicao.inicio, edicao.k === 'b' ? edicao.ate : v.ate, null); });
      f.querySelector('[data-tp-cancelar]').addEventListener('click', () => fecharEdicao());
    }
    qa('[data-tp-editar]').forEach((b) => b.addEventListener('click', () => abrirEdicao(b.dataset.tpEditar)));
    q('[data-tp-inverter]').addEventListener('click', (ev) => {
      fecharEdicao(false);
      ev.currentTarget.classList.toggle('gira');
      const [a, b] = [PA, PB];
      comp.ateA = b.ate; comp.modo = 'livre'; comp.bInicio = a.inicio;
      desenharComparar();
    });

    // ---- antes → agora: quatro placas ----
    function desenharPlacas() {
      const pega = (id) => R.linhas.find((l) => l.id === id);
      const quarta = ['coleta', 'frota', 'leitos', 'bo'].map(pega).find(Boolean);
      const lista = [pega('alertas'), pega('criticas'), pega('resolver'), quarta].filter(Boolean);
      q('[data-tp-placas]').innerHTML = lista.map((l, i) => {
        const cor = l.tom === 'igual' ? 'nevoa' : l.tom === 'melhor' ? 'menta' : 'pessego';
        const un = l.unidade ? `<small>${esc(l.unidade.trim())}</small>` : '';
        const muda = l.tom === 'igual' ? 'igual' : `${T.variacao(l)} · ${l.tom === 'melhor' ? 'melhorou' : 'piorou'}`;
        return `<div role="listitem"><button type="button" class="tp-pl ${cor} tp-bloco" style="--i:${i + 1}" data-tp-placa="${l.id}" aria-label="${esc(`${l.rotulo}: de ${fmt(l.b)}${l.unidade} em A para ${fmt(l.a)}${l.unidade} em B, ${muda}. Ver na tabela`)}">
          <h4>${esc(l.rotulo)}</h4>
          <svg class="tp-pl-mini" viewBox="0 0 76 30" aria-hidden="true" data-tp-trilha-de="${l.id}"></svg>
          <span class="tp-pl-ab" aria-hidden="true"><span class="a">${fmt(l.b)}${esc(l.unidade)}</span><span class="seta">→</span><span class="b"><span data-contar="${l.a}">${fmt(l.a)}</span>${un}</span></span>
          <span class="tend${l.tom === 'igual' ? ' neutro' : l.tom === 'melhor' ? '' : ' ruim'}" aria-hidden="true">${esc(muda)}</span>
          <span class="ir" aria-hidden="true"><i class="ti ti-arrow-right"></i></span>
        </button></div>`;
      }).join('');
      desenharTrilhas();
    }
    // A linha de 8 pontos de cada placa: 4 pedaços de A e 4 de B (GC.trilhaComparacao, as mesmas contas da
    // comparação em fatias). Custa outra passada pelo histórico, então vem depois das placas e fica guardada.
    let trilhaGuardada = { chave: '', valores: null };
    function desenharTrilhas() {
      if (!GC.trilhaComparacao) return;
      const chave = `${PA.inicio}|${PA.fim}|${PB.inicio}|${PB.fim}|${comp.area || ''}|${comp.bairro || ''}|${assinar()}`;
      const pintar = (tr) => qa('[data-tp-trilha-de]').forEach((svg) => {
        const pts = (tr[svg.dataset.tpTrilhaDe] || []).map((v, k) => [k, v]).filter(([, v]) => v !== null && v !== undefined);
        if (pts.length < 2) { svg.innerHTML = ''; return; }
        const vs = pts.map(([, v]) => v); const mx = Math.max(...vs), mn = Math.min(...vs);
        const n = (tr[svg.dataset.tpTrilhaDe] || []).length - 1 || 1;
        const xy = pts.map(([k, v]) => [3 + (k / n) * 70, 27 - ((v - mn) / (mx - mn || 1)) * 22]);
        const [ux, uy] = xy[xy.length - 1];
        const meio = (3 + (((n + 1) / 2 - 0.5) / n) * 70).toFixed(1); // a divisa entre os pedaços de A e os de B
        svg.innerHTML = `<line class="meio" x1="${meio}" x2="${meio}" y1="2" y2="28"/><polyline points="${xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/><circle cx="${ux.toFixed(1)}" cy="${uy.toFixed(1)}" r="3.5"/>`;
      });
      if (trilhaGuardada.chave === chave) { pintar(trilhaGuardada.valores); return; }
      clearTimeout(desenharTrilhas.tmr);
      desenharTrilhas.tmr = setTimeout(() => {
        try {
          trilhaGuardada = { chave, valores: GC.trilhaComparacao(GC.data, PA, PB, agora(), ocorrencias(), filtroComp) };
          pintar(trilhaGuardada.valores);
        } catch (e) { /* sem a linha, a placa continua com os dois números */ }
      }, 120);
    }
    // Placa: abre a tabela dos indicadores. Com o mouse, inclina de leve (até 5°) para o lado do ponteiro.
    const caixaPlacas = q('[data-tp-placas]');
    caixaPlacas.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-tp-placa]'); if (!b) return;
      comp.tabela = 'indicadores'; trocarVista('tabela');
      const alvo = q('.tp-vistas'); if (alvo && alvo.scrollIntoView) alvo.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'nearest' });
    });
    let placaInclinada = null;
    const soltarPlaca = () => { if (placaInclinada) { placaInclinada.style.removeProperty('--rx'); placaInclinada.style.removeProperty('--ry'); placaInclinada = null; } };
    caixaPlacas.addEventListener('pointermove', (ev) => {
      if (ev.pointerType !== 'mouse' || semMovimento()) return;
      const b = ev.target.closest('.tp-pl');
      if (b !== placaInclinada) soltarPlaca();
      if (!b) return;
      placaInclinada = b;
      const r = b.getBoundingClientRect(); if (!r.width) return;
      b.style.setProperty('--ry', `${(((ev.clientX - r.left) / r.width - 0.5) * 10).toFixed(2)}deg`);
      b.style.setProperty('--rx', `${(-((ev.clientY - r.top) / r.height - 0.5) * 10).toFixed(2)}deg`);
    });
    caixaPlacas.addEventListener('pointerleave', soltarPlaca);

    // ---- vistas ----
    const TIT = {
      mapas: ['Dois mapas', 'arraste a linha para comparar A e B'],
      diferenca: ['Onde mudou', 'verde melhorou, coral piorou'],
      tabela: ['Tabela', 'clique no título para ordenar'],
      curvas: ['Curvas', 'passe o mouse para ler cada dia'],
    };
    function trocarVista(v) {
      comp.vista = v;
      qa('[data-tp-vista]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpVista === v)));
      desenharVista();
    }
    qa('[data-tp-vista]').forEach((b) => b.addEventListener('click', () => trocarVista(b.dataset.tpVista)));
    const corpo = q('[data-tp-corpo]');
    function desenharVista() {
      q('[data-tp-vista-tit]').textContent = TIT[comp.vista][0];
      q('[data-tp-vista-sub]').textContent = TIT[comp.vista][1];
      corpo.dataset.vista = comp.vista;
      ({ mapas: vistaMapas, diferenca: vistaDiferenca, tabela: vistaTabela, curvas: vistaCurvas })[comp.vista]();
      const filho = corpo.firstElementChild; if (filho) filho.classList.add('v2-vista');
      ligarRealce();
    }

    function svgComp(classe, rotulo, extra = '') {
      return `<svg viewBox="0 0 ${geo.W} ${geo.H}" focusable="false" aria-hidden="true">${bairros.map((b) => {
        const [cx, cy] = geo.centro[b.id]; const c = classe(b); const r = rotulo(b);
        const rt = r && typeof r === 'object' ? r : { t: r, cls: '' };
        return `<g class="${/q3|q4|v2|v3|e2|e3/.test(c) ? 'escuro' : ''}"><polygon class="tp-bc ${c}" data-b="${b.id}" points="${pontos(b)}"/>${rt.t ? `<text class="tn${rt.cls ? ` ${rt.cls}` : ''}" x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}">${esc(rt.t)}</text>` : ''}</g>`;
      }).join('')}${extra}</svg>`;
    }
    const descreverPorBairro = (val, rot) => `${rot}: ${bairros.map((b) => ({ nome: b.nome, n: val(b.id) })).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => `${x.nome}, ${x.n}`).join('; ')}.`;

    // Dois mapas: A e B sobrepostos, com a cortina entre eles. Em tela estreita, lado a lado (css/tempo.css).
    function vistaMapas() {
      const max = Math.max(1, ...bairros.map((b) => Math.max(valA(b.id), valB(b.id))));
      const nivel = (n) => (n ? `q${Math.min(4, 1 + Math.floor((n / max) * 3.999))}` : 'q0');
      corpo.innerHTML = `<div class="tp-mapas-caixa">
        <div class="tp-cortina" data-tp-cort style="--corte:50%" role="group" aria-label="Mapas A e B com uma divisão que se arrasta">
          <span class="tp-rot a"><i aria-hidden="true">A</i>${esc(rotP(PB))}</span>
          <span class="tp-rot b"><i aria-hidden="true">B</i>${esc(rotP(PA))}</span>
          <div class="tp-cam a" role="img" aria-label="${esc(descreverPorBairro(valA, `A, ${rotP(PB)}`))}">${svgComp((b) => nivel(valA(b.id)), (b) => valA(b.id) || '')}</div>
          <div class="tp-cam b" role="img" aria-label="${esc(descreverPorBairro(valB, `B, ${rotP(PA)}`))}">${svgComp((b) => nivel(valB(b.id)), (b) => valB(b.id) || '')}</div>
          <div class="tp-alca" data-tp-alca><button type="button" role="slider" aria-label="Divisão entre os mapas A e B (setas)" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="Metade A, metade B"><i class="ti ti-arrows-horizontal" aria-hidden="true"></i></button></div>
          <span class="tp-dica-arraste" data-tp-dica-arraste aria-hidden="true">Arraste para comparar</span>
        </div>
        <div class="tp-leg-esc" aria-hidden="true"><span>0</span><span class="tp-rampa seq"></span><span>${max} alertas no bairro</span></div>
      </div>`;
      ligarCortina();
    }
    function ligarCortina() {
      const c = corpo.querySelector('[data-tp-cort]');
      const alca = corpo.querySelector('[data-tp-alca]');
      const bt = alca.querySelector('button');
      let anim = 0;
      const porCorte = (p) => {
        p = Math.max(4, Math.min(96, p));
        c.style.setProperty('--corte', `${p}%`);
        bt.setAttribute('aria-valuenow', Math.round(p));
        bt.setAttribute('aria-valuetext', `${Math.round(p)}% do mapa em A, ${100 - Math.round(p)}% em B`);
      };
      const parar = () => { cancelAnimationFrame(anim); anim = 0; const d = corpo.querySelector('[data-tp-dica-arraste]'); if (d) d.classList.add('some'); };
      alca.addEventListener('pointerdown', (ev) => { parar(); alca.setPointerCapture(ev.pointerId); });
      alca.addEventListener('pointermove', (ev) => { if (alca.hasPointerCapture(ev.pointerId)) porCorte(pDe(ev, c)); });
      bt.addEventListener('keydown', (ev) => {
        const v = +bt.getAttribute('aria-valuenow');
        const k = { ArrowLeft: v - 5, ArrowDown: v - 5, ArrowRight: v + 5, ArrowUp: v + 5, Home: 4, End: 96 };
        if (ev.key in k) { ev.preventDefault(); parar(); porCorte(k[ev.key]); }
      });
      // A primeira vez que os mapas aparecem, a cortina passa sozinha de um lado ao outro (ensina o gesto).
      if (!varreu && !semMovimento() && c.offsetWidth > 560) {
        varreu = true;
        const t0 = performance.now() + 700;
        const passo = (t) => {
          if (!anim) return;
          const k = Math.max(0, Math.min(1, (t - t0) / 2200));
          porCorte(50 + Math.sin(k * Math.PI * 2) * 32 * (1 - k));
          if (k < 1) anim = requestAnimationFrame(passo); else anim = 0;
        };
        anim = requestAnimationFrame(passo);
      }
    }

    // Onde mudou: verde onde B tem menos alertas que A, coral onde tem mais. O percentual só aparece no bairro que
    // mudou mais de 15% (o resto é ruído e poluía o mapa) e em destaque acima de 30%, como no protótipo.
    const ROTULO_DIF_PCT = 15; const DESTAQUE_DIF_PCT = 30;
    const rotuloDif = (a, v) => {
      if (a === v) return '';
      const pct = pctMuda(a, v);
      if (pct !== null && Math.abs(pct) <= ROTULO_DIF_PCT) return '';
      return { t: textoMuda(a, v), cls: pct === null || Math.abs(pct) > DESTAQUE_DIF_PCT ? 'forte' : 'leve' };
    };
    function vistaDiferenca() {
      const classe = (b) => {
        const a = valA(b.id), v = valB(b.id); if (a === v) return 'd0';
        const p = a ? Math.abs((v - a) / a) : 1;
        const k = p >= 0.6 ? 3 : p >= 0.3 ? 2 : p >= 0.1 ? 1 : 0;
        return `${v > a ? 'v' : 'e'}${k}`;
      };
      const subiu = R.bairros.filter((x) => x.delta > 0); const caiu = R.bairros.filter((x) => x.delta < 0);
      corpo.innerHTML = `<div class="tp-mapas-caixa">
        <div class="tp-dif" role="img" aria-label="${esc(`Onde mudou de A para B. Piorou: ${subiu.map((x) => x.nome).join(', ') || 'nenhum'}. Melhorou: ${caiu.map((x) => x.nome).join(', ') || 'nenhum'}.`)}">${svgComp(classe, (b) => rotuloDif(valA(b.id), valB(b.id)))}</div>
        <div class="tp-leg-esc" aria-hidden="true"><span>melhorou</span><span class="tp-rampa div"></span><span>piorou</span></div>
      </div>`;
    }

    // Tabela: bairros, secretarias ou indicadores, com a barra divergente da mudança.
    function vistaTabela() {
      const segs = [['bairros', 'Bairros'], ['areas', 'Secretarias'], ['indicadores', 'Indicadores']];
      const cab = `<div class="v2-seg p tp-seg-tab" role="group" aria-label="O que comparar">${segs.map(([id, rot]) => `<button type="button" data-tp-tab="${id}" aria-pressed="${comp.tabela === id}">${rot}</button>`).join('')}</div>`;
      const barra = (lado, w) => `<span class="tp-div" aria-hidden="true"><i class="${lado}" style="${lado === 'bom' ? `right:50%` : 'left:50%'};width:${w.toFixed(1)}%"></i></span>`;
      let tabela;
      if (comp.tabela === 'indicadores') {
        tabela = `<table class="v2-tbl"><caption class="so-leitor">Indicadores em A e em B</caption><thead><tr><th scope="col">Indicador</th><th scope="col" class="n">A · ${esc(rotP(PB))}</th><th scope="col" class="n">B · ${esc(rotP(PA))}</th><th scope="col">Mudança</th><th scope="col"><span class="so-leitor">Barra</span></th></tr></thead>
          <tbody>${R.linhas.map((l) => `<tr><td class="t"><b>${esc(l.rotulo)}</b></td><td class="n">${fmt(l.b)}${l.unidade}</td><td class="n">${fmt(l.a)}${l.unidade}</td>
            <td><span class="tend${l.tom === 'igual' ? ' neutro' : l.tom === 'melhor' ? '' : ' ruim'}">${esc(T.variacao(l))}</span></td><td>${l.tom === 'igual' ? barra('bom', 0) : barra(l.tom === 'melhor' ? 'bom' : 'ruim', Math.max(3, Math.min(100, T.relativa(l))) / 2)}</td></tr>`).join('')}</tbody></table>
          <p class="tp-nota mono">Alertas, B.O.s e obras contam o que aconteceu no período; leitos, frota e coleta são a média.</p>`;
      } else {
        const qual = comp.tabela;
        const lista = qual === 'bairros' ? R.bairros : R.areas.filter((x) => areasVisiveis.some((a) => a.id === x.id));
        const [chave, dir] = comp.ordem[qual];
        const val = { nome: (x) => x.nome, antes: (x) => x.b, agora: (x) => x.a, delta: (x) => x.delta };
        const ord = lista.slice().sort((x, y) => (chave === 'nome' ? x.nome.localeCompare(y.nome) * dir : ((val[chave](x) - val[chave](y)) * dir) || x.nome.localeCompare(y.nome)));
        const maxAbs = Math.max(1, ...lista.map((x) => Math.abs(x.delta)));
        const th = (k, rot, n) => `<th scope="col"${n ? ' class="n"' : ''}${chave === k ? ` aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-ordem="${k}">${rot}<i class="ti ti-chevron-down" aria-hidden="true"></i></button></th>`;
        tabela = `<table class="v2-tbl"><caption class="so-leitor">Alertas por ${qual === 'bairros' ? 'bairro' : 'secretaria'} em A e em B</caption>
          <thead><tr>${th('nome', qual === 'bairros' ? 'Bairro' : 'Secretaria')}${th('antes', `A · ${esc(rotP(PB))}`, true)}${th('agora', `B · ${esc(rotP(PA))}`, true)}${th('delta', 'Mudança')}<th scope="col"><span class="so-leitor">Barra</span></th></tr></thead>
          <tbody>${ord.map((x) => `<tr${qual === 'bairros' ? ` data-lista-b="${x.id}"` : ''}><td class="t"><b>${esc(x.nome)}</b></td><td class="n">${x.b}</td><td class="n">${x.a}</td>
            <td><span class="tend${!x.delta ? ' neutro' : x.delta < 0 ? '' : ' ruim'}">${esc(T.variacaoContagem(x.a, x.b))}</span></td><td>${barra(x.delta < 0 ? 'bom' : 'ruim', (Math.abs(x.delta) / maxAbs) * 50)}</td></tr>`).join('') || '<tr><td colspan="5">Nenhum alerta nos dois períodos.</td></tr>'}</tbody></table>`;
      }
      corpo.innerHTML = `<div class="tp-tab">${cab}<div class="v2-tbl-caixa">${tabela}</div></div>`;
      corpo.querySelectorAll('[data-tp-tab]').forEach((b) => b.addEventListener('click', () => { comp.tabela = b.dataset.tpTab; vistaTabela(); ligarRealce(); }));
      corpo.querySelectorAll('[data-ordem]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.ordem; const qual = comp.tabela;
        const [atual, dir] = comp.ordem[qual];
        comp.ordem[qual] = [k, atual === k ? -dir : (k === 'nome' ? 1 : -1)];
        vistaTabela(); ligarRealce();
        const x = corpo.querySelector(`[data-ordem="${k}"]`); if (x) x.focus();
      }));
    }

    // Curvas: A tracejada em cinza, B cheia na cor do clima; a dica preta segue o mouse dia a dia (hora a hora num dia).
    function vistaCurvas() {
      const a0 = agora();
      const sB = T.serieDoPeriodo(GC.data, PA, ocorrencias(), a0, filtroComp);
      const sA = T.serieDoPeriodo(GC.data, PB, ocorrencias(), a0, filtroComp);
      const n = PA.dias === 1 ? 25 : PA.dias;
      const soma = (l) => l.reduce((s, v) => s + v, 0);
      const titulo = PA.dias === 1 ? 'alertas abertos a cada hora' : 'alertas que abriram em cada dia';
      corpo.innerHTML = `<div class="tp-curvas-v">
        <div class="tp-cc" data-tp-cc role="img" aria-label="${esc(`Curvas, ${titulo}. A, ${rotP(PB)}: total ${soma(sA)}, pico ${Math.max(0, ...sA)}. B, ${rotP(PA)}: total ${soma(sB)}, pico ${Math.max(0, ...sB)}.`)}"><svg aria-hidden="true" focusable="false"></svg><div class="v2-dica" data-tp-cc-dica></div></div>
        <div class="tp-leg-c"><span><i class="a"></i>A · <b>${esc(rotP(PB))}</b></span><span><i class="b"></i>B · <b>${esc(rotP(PA))}</b></span><span class="mono">${esc(titulo)}</span></div>
      </div>`;
      const caixa = corpo.querySelector('[data-tp-cc]');
      const svg = caixa.querySelector('svg');
      const W = Math.max(300, caixa.clientWidth || 640); const H = Math.max(200, caixa.clientHeight || 340);
      const max = Math.max(3, ...sA, ...sB) * 1.12;
      const x = (i) => 34 + (n > 1 ? i / (n - 1) : 0.5) * (W - 44);
      const y = (v) => H - 24 - (v / max) * (H - 40);
      const linha = (s) => (s.length ? `M${s.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' L')}` : '');
      const rotX = (i, p) => (p.dias === 1 ? `${String(i).padStart(2, '0')}h` : curto(maisDias(p.inicio, i)));
      const marcasX = PA.dias === 1 ? [0, 6, 12, 18, 24] : [...new Set([0, Math.round((n - 1) / 3), Math.round((2 * (n - 1)) / 3), n - 1])];
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = `${[0, 0.5, 1].map((k) => `<line class="gr" x1="34" x2="${W - 10}" y1="${y(max / 1.12 * k).toFixed(1)}" y2="${y(max / 1.12 * k).toFixed(1)}"/><text class="ty" x="28" y="${(y(max / 1.12 * k) + 4).toFixed(1)}">${Math.round(max / 1.12 * k)}</text>`).join('')}
        ${sB.length ? `<path class="area" d="${linha(sB)} L${x(sB.length - 1).toFixed(1)} ${H - 24} L${x(0).toFixed(1)} ${H - 24} Z"/>` : ''}
        <path class="la" d="${linha(sA)}"/><path class="lb" d="${linha(sB)}" data-tp-lb/>
        ${marcasX.map((i) => `<text class="tx" x="${x(i).toFixed(1)}" y="${H - 6}">${esc(rotX(i, PA))}</text>`).join('')}
        <line class="cursor" data-tp-cc-cur y1="10" y2="${H - 24}" opacity="0"/><circle class="pa" data-tp-cc-a r="5" opacity="0"/><circle class="pb" data-tp-cc-b r="6" opacity="0"/>`;
      const lb = svg.querySelector('[data-tp-lb]');
      if (!semMovimento() && lb.getTotalLength) {
        const L = lb.getTotalLength();
        lb.style.strokeDasharray = L; lb.style.strokeDashoffset = L;
        lb.getBoundingClientRect();
        lb.style.transition = 'stroke-dashoffset 1.4s var(--e-sai)'; lb.style.strokeDashoffset = 0;
      }
      const dica = caixa.querySelector('[data-tp-cc-dica]');
      const cur = svg.querySelector('[data-tp-cc-cur]'); const ca = svg.querySelector('[data-tp-cc-a]'); const cb = svg.querySelector('[data-tp-cc-b]');
      const mostrar = (ev) => {
        const r = caixa.getBoundingClientRect();
        const px = ((ev.clientX - r.left) / r.width) * W;
        const i = Math.max(0, Math.min(n - 1, Math.round(((px - 34) / (W - 44)) * (n - 1))));
        const cx = x(i);
        cur.setAttribute('x1', cx); cur.setAttribute('x2', cx); cur.setAttribute('opacity', 1);
        [[ca, sA], [cb, sB]].forEach(([c, s]) => { if (s[i] === undefined) { c.setAttribute('opacity', 0); return; } c.setAttribute('cx', cx); c.setAttribute('cy', y(s[i])); c.setAttribute('opacity', 1); });
        dica.innerHTML = `<b>${esc(rotX(i, PB))} × ${esc(rotX(i, PA))}</b><span class="mono">A ${sA[i] ?? '—'} · B ${sB[i] ?? '—'}</span>`;
        dica.style.left = `${(cx / W) * 100}%`;
        dica.style.top = `${(y(Math.max(sA[i] || 0, sB[i] || 0)) / H) * 100}%`;
        dica.classList.add('vis');
      };
      caixa.addEventListener('pointermove', mostrar); caixa.addEventListener('pointerdown', mostrar);
      caixa.addEventListener('pointerleave', () => { [cur, ca, cb].forEach((c) => c.setAttribute('opacity', 0)); dica.classList.remove('vis'); });
    }

    // Realce: passar num bairro (nos mapas, na tabela ou em "O que mais mudou") acende o mesmo bairro em todos os
    // mapas e diz os dois números na dica preta.
    function realcar(id, ev) {
      const caixa = q('[data-tp-corpo]');
      caixa.classList.toggle('realcando', !!id);
      caixa.querySelectorAll('[data-b]').forEach((p) => p.classList.toggle('realce', p.dataset.b === id));
      caixa.querySelectorAll('[data-lista-b]').forEach((p) => p.classList.toggle('realce', p.dataset.listaB === id));
      qa('[data-tp-mudou] [data-mudou-b]').forEach((p) => p.classList.toggle('realce', p.dataset.mudouB === id));
      let d = caixa.querySelector(':scope > .tp-dica-b');
      if (!id || !ev || !BAIRRO[id] || comp.vista === 'tabela' || comp.vista === 'curvas') { if (d) d.classList.remove('vis'); return; }
      if (!d) { d = document.createElement('div'); d.className = 'v2-dica tp-dica-b'; caixa.appendChild(d); }
      const a = valA(id), b = valB(id);
      d.innerHTML = `<b>${esc(BAIRRO[id].nome)}</b><span class="mono">A ${a} · B ${b} · ${esc(textoMuda(a, b))}</span>`;
      const r = caixa.getBoundingClientRect(); const k = GC.escalaDe ? GC.escalaDe(caixa) : 1;
      if (ev.clientX !== undefined) { d.style.left = `${(ev.clientX - r.left) / k}px`; d.style.top = `${(ev.clientY - r.top) / k}px`; } else {
        const p = caixa.querySelector(`.tp-cam.b [data-b="${id}"], .tp-dif [data-b="${id}"]`);
        if (p) { const rp = p.getBoundingClientRect(); d.style.left = `${(rp.left + rp.width / 2 - r.left) / k}px`; d.style.top = `${(rp.top + rp.height / 2 - r.top) / k}px`; }
      }
      d.classList.add('vis');
    }
    function ligarRealce() {
      corpo.querySelectorAll('[data-b]').forEach((p) => {
        p.addEventListener('pointermove', (ev) => realcar(p.dataset.b, ev));
        p.addEventListener('pointerleave', () => realcar(comp.fixo, null));
        p.addEventListener('click', () => { comp.fixo = comp.fixo === p.dataset.b ? null : p.dataset.b; });
      });
      corpo.querySelectorAll('[data-lista-b]').forEach((p) => { p.addEventListener('pointerenter', () => realcar(p.dataset.listaB, null)); p.addEventListener('pointerleave', () => realcar(comp.fixo, null)); });
      if (comp.fixo) realcar(comp.fixo, null);
    }

    // ---- o que mais mudou e a Maia ----
    function desenharMudou() {
      const ls = R.bairros.slice().sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta) || y.a - x.a).filter((x) => x.delta).slice(0, 6);
      const mx = Math.max(1, ...ls.map((x) => Math.abs(x.delta)));
      const ol = q('[data-tp-mudou]');
      ol.innerHTML = ls.length ? ls.map((x, i) => `<li><button type="button" data-mudou-b="${x.id}" aria-label="${esc(`${i + 1}º, ${x.nome}: ${x.b} em A, ${x.a} em B, ${T.variacaoContagem(x.a, x.b)}. Ver no mapa`)}">
          <span class="pos mono" aria-hidden="true">${i + 1}</span><span class="txt"><b>${esc(x.nome)}</b><span class="bar"><i class="${x.delta < 0 ? 'bom' : 'ruim'}" data-w="${((Math.abs(x.delta) / mx) * 100).toFixed(1)}" style="transition-delay:${i * 80}ms"></i></span></span>
          <span class="tp-mudou-n"><span class="tend${x.delta < 0 ? '' : ' ruim'}">${x.b ? `${sinal(x.delta)}${Math.abs(Math.round((x.delta / x.b) * 100))}%` : 'novo'}</span><small class="mono">${sinal(x.delta)}${Math.abs(x.delta)}</small></span></button></li>`).join('')
        : '<li><p class="tp-vazio">Nenhum bairro mudou de um período para o outro.</p></li>';
      requestAnimationFrame(() => requestAnimationFrame(() => ol.querySelectorAll('.bar i').forEach((b) => { b.style.width = `${b.dataset.w}%`; })));
      ol.querySelectorAll('[data-mudou-b]').forEach((b) => {
        const id = b.dataset.mudouB;
        b.addEventListener('pointerenter', () => realcar(id, null)); b.addEventListener('focus', () => realcar(id, null));
        b.addEventListener('pointerleave', () => realcar(comp.fixo, null)); b.addEventListener('blur', () => realcar(comp.fixo, null));
        b.addEventListener('click', () => { comp.fixo = id; if (comp.vista === 'tabela' || comp.vista === 'curvas') trocarVista('diferenca'); else realcar(id, null); });
      });
      // A Maia resume em uma frase.
      const al = R.linhas.find((l) => l.id === 'alertas');
      const melhor = R.bairros.filter((x) => x.delta < 0).sort((x, y) => x.delta - y.delta)[0];
      const pior = R.bairros.filter((x) => x.delta > 0)[0];
      const total = al.delta === 0 ? `Em <b>${esc(rotP(PA))}</b>, o mesmo número de alertas que em ${esc(rotP(PB))}`
        : `Em <b>${esc(rotP(PA))}</b>, ${plural(Math.abs(al.delta), 'alerta', 'alertas')} ${al.delta < 0 ? 'a menos' : 'a mais'} que em ${esc(rotP(PB))}${al.b ? ` (${sinal(al.delta)}${Math.abs(al.pct)}%)` : ''}`;
      const bairrosTxt = melhor && pior ? `; <b>${esc(melhor.nome)}</b> foi o que mais melhorou e <b>${esc(pior.nome)}</b> foi na direção contrária.`
        : melhor ? `; <b>${esc(melhor.nome)}</b> foi o que mais melhorou.` : pior ? `; <b>${esc(pior.nome)}</b> foi onde mais subiu.` : '.';
      q('[data-tp-maia]').innerHTML = total + bairrosTxt;
    }
    // "Montar o relatório": o relatório do recorte nos últimos 7 ou 30 dias (com o mês anterior, quando cabe).
    q('[data-tp-relatorio]').addEventListener('click', () => {
      const periodo = PA.dias <= 7 ? '7' : '30';
      if (comp.bairro) { ir({ tela: 'relatorios', tipo: 'bairro', alvo: comp.bairro, periodo }); return; }
      if (areas && areas.length === 1) { ir({ tela: 'relatorios', tipo: 'secretaria', alvo: areas[0], periodo, comparar: periodo === '30' }); return; }
      ir({ tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo, comparar: periodo === '30', secretarias: comp.area ? [comp.area] : null });
    });

    // "Ver no mapa": o mapa no fim do período B (o "agora" da comparação), pela linha do tempo do mapa; se B chega
    // até agora, o mapa ao vivo.
    if (irMapa) q('[data-tp-maia-mapa]').addEventListener('click', () => {
      const fim = Math.min(PA.fim, agora());
      irMapa(fim >= agora() - 5 * MIN ? null : fim - MIN);
    });

    q('[data-tp-csv]').addEventListener('click', () => {
      const blob = new Blob([T.csvComparacao(R, rotP(PA), rotP(PB))], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `comparacao-${rotP(PA)}-x-${rotP(PB)}.csv`.replace(/[\s/·]+/g, '-');
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });

    function desenharComparar() {
      ({ pa: PA, pb: PB } = periodos());
      R = GC.compararPeriodos(GC.data, PA, PB, agora(), ocorrencias(), filtroComp);
      if (comp.fixo && !BAIRRO[comp.fixo]) comp.fixo = null;
      desenharPeriodos();
      desenharCombos();
      desenharPlacas();
      desenharVista();
      desenharMudou();
      q('[data-tp-sub]').textContent = `B (${rotP(PA)}) comparado com A (${rotP(PB)})${areas ? ` · ${areasVisiveis.map((a) => a.nome).join(', ')}` : ''}`;
    }
    // A largura da vista mudou: as curvas são medidas em pixels.
    if (window.ResizeObserver) {
      let larg = 0;
      new ResizeObserver(() => {
        const w = corpo.clientWidth;
        if (modo !== 'comparar' || !R || !w || Math.abs(w - larg) < 2) return;
        const antes = larg; larg = w;
        if (antes && comp.vista === 'curvas') vistaCurvas();
      }).observe(corpo);
    }

    // ======================= troca de modo =======================
    function mostrar(rota = {}) {
      pararReplay();
      modo = rota.modo === 'acompanhar' ? 'acompanhar' : 'comparar';
      q('[data-tp-acomp]').hidden = modo !== 'acompanhar';
      q('[data-tp-comp]').hidden = modo !== 'comparar';
      q('[data-tp-escalas]').hidden = modo !== 'acompanhar';
      q('[data-tp-csv]').hidden = modo !== 'comparar';
      qa('[data-tp-ir]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpIr === modo)));
      q('[data-tp-voz-rot]').hidden = !(podeVoz() && !!GC.falaMaia);
      cascata();
      if (modo === 'comparar') { fecharEdicao(false); q('[data-tp-aovivo]').hidden = true; varreu = false; desenharComparar(); return; }
      q('[data-tp-sub]').textContent = escala === 'dia' ? 'Como a cidade andou hoje, e o que vem no resto do dia' : 'Como a cidade andou nos últimos 7 dias';
      inst = null; feedAntes = ''; cortina = false;
      montarAcompanhar();
      if (rota.acao === 'antes') { cortina = true; irPara(AG - 3 * HORA); }
      if (rota.acao === 'tocar') tocar();
    }
    // A cada render do painel: ao vivo, a curva acompanha (refeita quando um alerta muda ou a cada minuto).
    function atualizar() {
      if (modo !== 'acompanhar' || replay || inst !== null) return;
      if (assinar() === assinaturaDados && Date.now() - preparadoEm < 60000) return;
      preparar();
      desenharGrafico();
      atualizarInstante();
    }
    return { mostrar, atualizar, sair: () => { pararReplay(); fecharEdicao(false); if (GC.falaMaia) GC.falaMaia.parar(); }, fecharSuspenso: () => fecharEdicao() };
  };
})(window.GC = window.GC || {});
