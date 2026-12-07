(function (GC) {
  // Tela "Cruzamento de dados" (#/cruzamento/<a>/<b>), na identidade v2 (identidade-visual/aplicacao-v2.md, seção 4;
  // protótipo em docs/propostas/v2/cruzamento.html). Dois indicadores por bairro, lado a lado:
  // - A × B em duas pílulas grandes (cada uma abre a lista com busca, agrupada por área), o botão redondo de trocar
  //   os eixos e os pares que a Maia sugere (GC.cruzamento.prontos) em pílulas;
  // - a frase antes do gráfico ("Relação forte: sobem juntos."), o medidor de 21 segmentos de −1 a +1 e a Maia
  //   lendo o resultado, com "Passar demanda aos N bairros" e "Transformar em alerta";
  // - a dispersão com os quadrantes em placas pastel, as medianas tracejadas e os pontos na cor do grupo (os pontos
  //   correm ao lugar novo quando o par muda e nascem do centro ao abrir); a legenda conta e filtra;
  // - o mapa dos bairros pelos grupos, ligado ao gráfico (passar o mouse acende nos dois);
  // - "Por onde começar" (os 5 mais altos nos dois) e a ficha do bairro com as duas placas e a mediana;
  // - "Ao longo do ano": as duas séries da cidade em índice, desenhando-se (só quando o par tem série).
  // O motor é js/cruzamento.js (o mesmo da Maia); aqui é só a casca. O esqueleto é montado uma vez e cada parte se
  // atualiza no lugar: é o que deixa os pontos andarem em vez de sumir e voltar.
  const esc = (t) => GC.escaparHtml(t);
  const fmt = (i, v) => GC.cruzamento.formatar(i, v);
  const ic = (nome, cls) => (GC.icone ? GC.icone(nome, cls) : `<i class="ti ti-${nome}${cls ? ` ${cls}` : ''}" aria-hidden="true"></i>`);
  const ORDEM = ['ambos', 'soA', 'soB', 'nenhum'];
  const num = (v, casas = 2) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas });
  const rTexto = (r) => String(r).replace('.', ',').replace('-', '−');
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const nomes = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0] || '');
  const maiuscula = (t) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;
  const reduzir = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Efeitos leves (Jeito de usar, ou a crise): sem a entrada em cascata e sem os pontos nascendo do centro, como em
  // js/tela-tempo.js. Trocar o par continua movendo os pontos (é leitura, não vitrine).
  const semEntrada = () => reduzir() || (typeof document !== 'undefined' && document.documentElement.dataset.efeitos === 'leves');
  // Ponto a menos disto (em px) da mediana no eixo que o fez "ruim" fica claro: está na divisa, não no extremo.
  const PERTO_MEDIANA_PX = 10;
  const SEGMENTOS = 21; // o medidor de −1 a +1, com o 0 no meio

  // ---------- Partes puras (os testes em tests/tela-cruzamento.test.js leem estas) ----------

  // Nome de cada grupo na tela (as placas da dispersão, a legenda, a ficha): a mesma regra do mapa principal e da
  // planilha, que mora só em GC.cruzamento.rotulos ("Piores nos dois", "Só no A (B.O.s)"; curto: "Só no A").
  const nomesGrupos = (res, curto) => GC.cruzamento.rotulos(res, curto);

  // A frase grande, antes do gráfico. destaque = a palavra que leva a cor; sub = o que isso quer dizer para quem
  // decide (pioram juntos ou vão em sentidos opostos, pelo lado "ruim" de cada indicador).
  function frase(res) {
    const f = res.forca;
    if (f.nivel === 'nd') {
      return { antes: 'Poucos bairros ', destaque: 'para medir', depois: '.', sub: `Só ${plural(res.n, 'bairro tem', 'bairros têm')} os dois números.` };
    }
    if (f.nivel === 'nenhuma') {
      return { antes: 'Os dois ', destaque: 'não andam juntos', depois: '.', sub: `${maiuscula(res.a.curto)} e ${res.b.curto} variam cada um por si nos ${res.n} bairros.` };
    }
    const direta = f.sentido === 'direta';
    const juntos = direta === (res.a.ruim === res.b.ruim);
    return {
      antes: 'Relação ',
      destaque: f.nivel,
      depois: `: ${direta ? 'sobem juntos' : 'um sobe, o outro desce'}.`,
      sub: juntos ? `Onde ${res.a.curto} está pior, ${res.b.curto} também tende a estar.` : `Onde ${res.a.curto} está pior, ${res.b.curto} tende a estar melhor.`,
    };
  }

  // Medidor de 21 segmentos (−1 à esquerda, 0 no meio, +1 à direita): acende do meio até o ρ.
  // Devolve, por segmento, se acende, se é a ponta e a altura (em % da faixa).
  function medidor(r) {
    const meio = (SEGMENTOS - 1) / 2;
    const alvo = r == null ? meio : Math.round(((r + 1) / 2) * (SEGMENTOS - 1));
    return Array.from({ length: SEGMENTOS }, (_, i) => {
      const on = r != null && i !== meio && (alvo >= meio ? i > meio && i <= alvo : i < meio && i >= alvo);
      const ponta = r != null && i === alvo && i !== meio;
      return { i, meio: i === meio, on, ponta, altura: ponta ? 100 : on ? 40 + Math.abs(i - meio) * 6 : i === meio ? 100 : 60 };
    });
  }

  // "Por onde começar": os mais altos nos dois (soma dos postos no sentido ruim, a mesma ordem do motor).
  // As barrinhas são proporcionais ao valor (100% = o maior valor da cidade naquele indicador), como no protótipo:
  // o comprimento diz o número, não a posição. Valor acima de zero nunca some (pelo menos 1%).
  function porOndeComecar(res, n = 5) {
    const maxA = Math.max(0, ...res.pontos.map((p) => p.a));
    const maxB = Math.max(0, ...res.pontos.map((p) => p.b));
    const barra = (v, max) => (max > 0 && v > 0 ? Math.max(1, Math.round((v / max) * 100)) : 0);
    return res.pontos.slice().sort((x, y) => y.peso - x.peso).slice(0, n).map((p) => ({
      p, barraA: barra(p.a, maxA), barraB: barra(p.b, maxB),
    }));
  }

  // O que a Maia lê do resultado (HTML com os nomes já escapados).
  function textoMaia(res) {
    const f = res.forca;
    const A = `<b>${esc(res.a.curto)}</b>`;
    const B = `<b>${esc(res.b.curto)}</b>`;
    const amb = res.grupos.ambos;
    let t;
    if (f.nivel === 'nd') t = `Só ${plural(res.n, 'bairro tem', 'bairros têm')} os dois números: poucos para dizer se ${A} e ${B} andam juntos. Vale olhar outro par.`;
    else if (f.nivel === 'nenhuma') t = `Entre ${A} e ${B} não aparece um padrão pela cidade (ρ = ${rTexto(res.r)}). Vale olhar outro par.`;
    else t = `Onde tem mais ${A}, ${f.sentido === 'direta' ? 'tem mais' : 'tem menos'} ${B} (ρ = ${rTexto(res.r)}).`;
    if (f.nivel !== 'nd') {
      if (amb.length === 1) t += ` <b>1 bairro</b> está pior nos dois: <b>${esc(amb[0].nome)}</b>.`;
      else if (amb.length) t += ` <b>${amb.length} bairros</b> estão piores nos dois, a começar por ${amb.slice(0, 2).map((p) => `<b>${esc(p.nome)}</b>`).join(' e ')}.`;
      else t += ' Nenhum bairro está do lado ruim nos dois.';
      if (res.fora.length) t += ` Fora do padrão: ${esc(nomes(res.fora.slice(0, 2).map((p) => p.nome)))}, com um número entre os piores sem o outro acompanhar.`;
    }
    return t;
  }

  // Ícone do indicador (Tabler): o próprio, senão o da secretaria (pelo emoji da área em GC.ICONES).
  const ICONE_INDICADOR = {
    casos: 'clipboard-list', abertas: 'alert-triangle', satisfacao: 'mood-smile', populacao: 'users', vulnerabilidade: 'home-heart',
    faltas: 'calendar-x', bos: 'shield', frequencia: 'school', risco: 'mountain', ubs: 'stethoscope', coleta: 'truck',
  };
  function iconeIndicador(i) {
    if (ICONE_INDICADOR[i.id]) return ICONE_INDICADOR[i.id];
    const a = i.area && GC.data && (GC.data.areas || []).find((x) => x.id === i.area);
    const e = a && GC.ICONES && GC.ICONES[String(a.emoji || '').replace('️', '')];
    return (Array.isArray(e) ? e[0] : e) || 'chart-dots-3';
  }
  function grupoDe(i) {
    if (!i.area) return 'Da cidade toda';
    const a = GC.data.areas.find((x) => x.id === i.area);
    return a ? a.nome : 'Outros';
  }

  // Escala linear com folga e 4 ou 5 marcas "redondas".
  function escala(valores, de, ate) {
    let lo = Math.min(...valores); let hi = Math.max(...valores);
    if (lo === hi) { lo -= 1; hi += 1; }
    const folga = (hi - lo) * 0.08;
    lo -= folga; hi += folga;
    const passo = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4)));
    const p = [1, 2, 2.5, 5, 10].map((m) => m * passo).find((x) => (hi - lo) / x <= 5);
    const marcas = [];
    for (let v = Math.ceil(lo / p) * p; v <= hi; v += p) marcas.push(Math.round(v * 1000) / 1000 || 0); // || 0: sem "-0"
    return { f: (v) => de + ((v - lo) / (hi - lo)) * (ate - de), marcas };
  }

  // Bairros com o mesmo valor (ou quase) caem um em cima do outro: cada ponto que encostaria num já posto vai
  // para o lado, alternando direita e esquerda, só o bastante para aparecer. O valor do eixo não muda.
  function afastar(itens, raio, xMin, xMax) {
    const postos = [];
    const passo = raio * 1.7;
    let afastados = 0;
    itens.forEach((it) => {
      let x = it.x;
      for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) {
        const cx = it.x + k * passo;
        if (cx < xMin || cx > xMax) continue;
        if (!postos.some((p) => Math.hypot(p.x - cx, p.y - it.y) < raio * 2 - 1)) { x = cx; break; }
      }
      if (x !== it.x) afastados += 1;
      it.px = x;
      postos.push({ x, y: it.y });
    });
    return afastados;
  }

  GC.cruzamentoTela = { nomesGrupos, frase, medidor, porOndeComecar, textoMaia, iconeIndicador, escala, afastar };

  GC.criarTelaCruzamento = function (el, { aoIr, aoVerNoMapa, aoBaixar }) {
    let res = null;
    let rota = null;
    let ctxAtual = {};
    let sel = null;
    let filtroGrupo = null;
    let montado = false;
    let precisaEntrada = true;
    let entradaPendente = false;
    let ultimoAlvoMedidor = null;
    let chaveTempo = '';
    const P = {}; // as partes do esqueleto (data-cz-parte)
    const pontosEl = {}; // bairroId → <g> do ponto
    const bairrosEl = {}; // bairroId → <path> do mapa
    const svgNS = 'http://www.w3.org/2000/svg';
    let svgDisp = null;
    let quads = {};
    let quadRot = {};
    let gEixos = null;
    let posicoes = {}; // bairroId → { x, y } na dispersão (px do SVG = px de CSS)
    let medidas = { W: 640, H: 440 };
    let largura = 0; // a última largura desenhada da dispersão

    function csv() {
      const rot = GC.cruzamento.rotulos(res);
      const linhas = [['Bairro', `${res.a.nome} (${res.a.unidade})`, `${res.b.nome} (${res.b.unidade})`, 'Grupo'],
        ...GC.data.bairros.map((b) => { const p = res.pontos.find((x) => x.id === b.id); return [b.nome, p ? p.a : '', p ? p.b : '', p ? rot[p.grupo] : 'sem dado']; })];
      linhas.push([], ['Relação (Spearman)', res.r == null ? '' : res.r, res.forca.rotulo], ['Bairros com os dois números', res.n], ['Fontes', res.fontes.join(' · ')]);
      return `﻿${linhas.map((l) => l.map(GC.campoCsv || ((c) => String(c))).join(';')).join('\r\n')}\r\n`;
    }

    // Área da demanda e da regra: a do 1º indicador que tem pasta, senão a do 2º, senão a 1ª que a pessoa pode.
    function areaDoPar(podeEm) {
      const candidatas = [res.a.area, res.b.area].filter(Boolean);
      const ok = candidatas.find((a) => podeEm(a));
      if (ok) return ok;
      const recorte = ctxAtual.areas || (GC.data.areas || []).map((a) => a.id);
      return recorte.find((a) => podeEm(a)) || null;
    }
    const podePassar = (area) => !!(GC.podeNaTarefa && GC.podeNaTarefa('passar', { area }));
    const podeRegra = (area) => !!(GC.podeNaRegra && GC.podeNaRegra('criar', { area }));

    // ---------- Esqueleto (uma vez) ----------
    function montar() {
      el.innerHTML = `<div class="cz" data-cz-parte="raiz">
        <header class="sec-topo cz-topo cz-entra" style="--i:0">
          <div><h2>Cruzamento de dados</h2><p>Onde dois problemas aparecem juntos, bairro a bairro. Os números são os mesmos das outras telas.</p></div>
          <span class="cz-acoes">
            <button type="button" class="btn-sec" data-cz="csv">${ic('download')} Baixar planilha</button>
            <button type="button" class="btn-primario btn-seta" data-cz="mapa" title="Pinta os bairros no mapa principal pelos quatro grupos">Levar ao mapa<span class="seta">${ic('arrow-up-right')}</span></button>
          </span>
        </header>
        <div class="cz-escolha cz-entra" style="--i:1">
          <div class="cz-par">
            <div class="cz-combo cz-slot-a" data-combo="a"><button type="button" class="cz-pilula" data-cz="abrir-a" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="cz-rot-a cz-val-a" data-cz-parte="pilula-a"></button></div>
            <button type="button" class="cz-vezes" data-cz="trocar" aria-label="Trocar os eixos">${ic('arrows-left-right')}</button>
            <div class="cz-combo cz-slot-b" data-combo="b"><button type="button" class="cz-pilula" data-cz="abrir-b" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="cz-rot-b cz-val-b" data-cz-parte="pilula-b"></button></div>
          </div>
          <div class="cz-sugestoes" role="group" aria-label="Pares que a Maia sugere"><span class="mono">A Maia sugere</span><span class="cz-sugestoes-lista" data-cz-parte="sugestoes"></span></div>
        </div>
        <section class="cz-cartao cz-relacao cz-entra" style="--i:2" aria-label="Relação entre os dois">
          <div class="cz-rel-esq">
            <span class="etq">Relação entre os dois</span>
            <p class="cz-frase" data-cz-parte="frase" aria-live="polite"></p>
            <p class="cz-frase-sub" data-cz-parte="frase-sub"></p>
            <div class="cz-medidor">
              <div class="cz-segs" role="meter" aria-valuemin="-1" aria-valuemax="1" aria-label="Relação de Spearman, de −1 a +1" data-cz-parte="segs">${Array.from({ length: SEGMENTOS }, (_, i) => `<i${i === (SEGMENTOS - 1) / 2 ? ' class="meio"' : ''}></i>`).join('')}</div>
              <div class="cz-escala mono" aria-hidden="true"><span>−1 · um sobe, o outro desce</span><span>0 · sem relação</span><span>+1 · sobem juntos</span></div>
            </div>
          </div>
          <div class="cz-rel-dir">
            <div class="balao-maia"><span class="maia-orbe">${ic('@maia')}</span><div class="cz-maia-corpo"><p data-cz-parte="maia"></p><div class="cz-maia-acoes" data-cz-parte="maia-acoes"></div></div></div>
            <p class="cz-cuidado">${ic('alert-triangle')}<span>Andar junto não quer dizer que um causa o outro. Use para escolher onde olhar primeiro.</span></p>
          </div>
        </section>
        <div class="cz-grade">
          <section class="cz-cartao cz-disp-cartao cz-entra" style="--i:3">
            <div class="cz-cartao-topo"><h3>Cada bairro, os dois números</h3><span class="cz-sub">a linha tracejada é a mediana da cidade</span></div>
            <div class="cz-disp" data-cz-parte="disp"><div class="v2-dica cz-dica" aria-hidden="true"></div></div>
            <div class="cz-grupos-leg" role="group" aria-label="Filtrar os bairros por grupo" data-cz-parte="legenda"></div>
            <p class="cz-nota" data-cz-parte="nota"></p>
          </section>
          <div class="cz-lado">
            <section class="cz-cartao cz-entra" style="--i:4">
              <div class="cz-cartao-topo"><h3>No mapa</h3><span class="cz-sub">os bairros pelos grupos</span></div>
              <div class="cz-mapa-caixa" data-cz-parte="mapa"></div>
            </section>
            <section class="cz-cartao cz-bairro cz-entra" style="--i:5" data-cz-parte="bairro" aria-live="polite"></section>
          </div>
        </div>
        <section class="cz-cartao cz-tempo cz-entra" style="--i:6" data-cz-parte="tempo" hidden></section>
        <p class="cz-fontes" data-cz-parte="fontes"></p>
        <div class="cz-folha" role="region" aria-label="Bairro escolhido" data-cz-parte="folha" hidden></div>
      </div>`;
      el.querySelectorAll('[data-cz-parte]').forEach((x) => { P[x.dataset.czParte] = x; });
      // Dispersão: quadrantes, eixos e pontos ficam no lugar; só os atributos mudam.
      svgDisp = document.createElementNS(svgNS, 'svg');
      svgDisp.setAttribute('class', 'cz-svg-disp');
      svgDisp.setAttribute('role', 'group');
      const gq = document.createElementNS(svgNS, 'g');
      gq.setAttribute('class', 'cz-quads');
      ORDEM.forEach((g) => {
        const r = document.createElementNS(svgNS, 'rect');
        r.setAttribute('class', `cz-q cz-${g}`);
        const t = document.createElementNS(svgNS, 'text');
        t.setAttribute('class', `cz-q-rot cz-${g}`);
        t.setAttribute('text-anchor', 'middle');
        gq.append(r, t);
        quads[g] = r; quadRot[g] = t;
      });
      gEixos = document.createElementNS(svgNS, 'g');
      gEixos.setAttribute('class', 'cz-eixos');
      gEixos.setAttribute('aria-hidden', 'true');
      const gp = document.createElementNS(svgNS, 'g');
      gp.setAttribute('class', 'cz-pontos');
      svgDisp.append(gq, gEixos, gp);
      P.disp.prepend(svgDisp);
      P.pontos = gp;
      montarMapa();
      montado = true;
    }

    // Mapa dos bairros (polígonos de GC.data.bairros, [lat, lng]) em SVG. Montado uma vez; a cor vem pela classe.
    function montarMapa() {
      const bs = GC.data.bairros;
      const pts = bs.flatMap((b) => b.poligono);
      const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const k = Math.cos((lat0 * Math.PI) / 180);
      const xs = pts.map((p) => p[1] * k); const ys = pts.map((p) => p[0]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const W = 360; const e1 = (W - 16) / (x1 - x0); const H = Math.round((y1 - y0) * e1 + 16);
      const px = (p) => [8 + (p[1] * k - x0) * e1, 8 + (y1 - p[0]) * e1];
      P.mapa.innerHTML = `<svg class="cz-mapa" viewBox="0 0 ${W} ${H}" role="group" aria-label="Mapa dos bairros pelos grupos do cruzamento">
        ${bs.map((b) => `<path class="cz-b cz-sem" data-cz-bairro="${esc(b.id)}" d="M${b.poligono.map((p) => px(p).map((n) => n.toFixed(1)).join(',')).join('L')}Z"><title>${esc(b.nome)}</title></path>`).join('')}
        <text class="cz-mapa-nome" text-anchor="middle"></text>
      </svg><div class="v2-dica cz-dica" aria-hidden="true"></div>`;
      P.mapaSvg = P.mapa.querySelector('svg');
      P.mapaNome = P.mapa.querySelector('.cz-mapa-nome');
      P.mapa.querySelectorAll('.cz-b').forEach((p) => { bairrosEl[p.dataset.czBairro] = p; });
      P.centros = Object.fromEntries(bs.map((b) => [b.id, px(b.centro)]));
    }

    // ---------- Escolha do indicador: pílula com lista e busca (combobox) ----------
    // A pílula mostra o indicador; aberta, um campo de busca filtra a lista (sem acento, pelo nome, pela secretaria,
    // pela fonte e pelas palavras da Maia), agrupada por área. O indicador do outro eixo fica desabilitado.
    // Enquanto a lista está aberta, a tela não se atualiza (a cidade andando sozinha atrapalharia quem digita).
    const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    let combo = null; // { eixo, ativo, itens }
    let pendente = false;

    function pilula(eixo, ind) {
      return `<span class="cz-letra">${ic(iconeIndicador(ind))}</span>
        <span class="cz-pilula-txt"><small id="cz-rot-${eixo}">Indicador ${eixo.toUpperCase()}</small><b id="cz-val-${eixo}">${esc(ind.nome)}</b><span class="cz-unid">${esc(ind.unidade)} · ${esc(grupoDe(ind))}</span></span>
        ${ic('chevron-down', 'cz-pilula-seta')}`;
    }

    function filtrar(q) {
      const termos = norm(q).split(' ').filter(Boolean);
      const lista = GC.cruzamento.indicadores().filter((i) => {
        const texto = norm([i.nome, i.curto, i.fonte, grupoDe(i), ...(i.chaves || [])].join(' '));
        return termos.every((t) => texto.includes(t));
      });
      // O catálogo intercala cidade e secretarias: junta cada grupo (sort estável, grupo pela 1ª aparição).
      const ordem = [...new Set(lista.map(grupoDe))];
      return lista.sort((x, y) => ordem.indexOf(grupoDe(x)) - ordem.indexOf(grupoDe(y)));
    }

    function marcar(nome, q) {
      const termos = norm(q).split(' ').filter(Boolean);
      if (!termos.length) return esc(nome);
      // Marca no texto original as posições que casam no texto sem acento (mesmo comprimento letra a letra).
      const base = norm(nome); const marca = Array(nome.length).fill(false);
      if (base.length === nome.length) termos.forEach((t) => { for (let p = base.indexOf(t); p >= 0; p = base.indexOf(t, p + 1)) for (let k = p; k < p + t.length; k++) marca[k] = true; });
      let out = ''; let dentro = false;
      [...nome].forEach((c, k) => {
        if (marca[k] !== dentro) { out += marca[k] ? '<mark>' : '</mark>'; dentro = marca[k]; }
        out += esc(c);
      });
      return dentro ? `${out}</mark>` : out;
    }

    function desenharLista() {
      if (!combo) return;
      const caixa = el.querySelector(`.cz-combo[data-combo="${combo.eixo}"]`);
      const ul = caixa && caixa.querySelector('.cz-combo-lista');
      const input = caixa && caixa.querySelector('.cz-combo-busca');
      if (!ul) return;
      const q = input.value;
      const atual = combo.eixo === 'a' ? res.a.id : res.b.id;
      const outro = combo.eixo === 'a' ? res.b.id : res.a.id;
      const itens = filtrar(q);
      combo.itens = itens.filter((i) => i.id !== outro).map((i) => i.id);
      if (!combo.itens.includes(combo.ativo)) combo.ativo = combo.itens.includes(atual) && !q ? atual : combo.itens[0] || null;
      if (!itens.length) {
        ul.innerHTML = `<li class="cz-combo-vazio" role="presentation">Nenhum indicador com “${esc(q)}”. Tente o nome da secretaria.</li>`;
        input.removeAttribute('aria-activedescendant');
        return;
      }
      let grupo = null;
      ul.innerHTML = itens.map((i) => {
        const g = grupoDe(i);
        const cab = g !== grupo ? `<li class="cz-combo-grupo" role="presentation">${esc(g)}</li>` : '';
        grupo = g;
        const desab = i.id === outro;
        return `${cab}<li role="option" id="cz-op-${combo.eixo}-${esc(i.id)}" data-valor="${esc(i.id)}" class="${i.id === combo.ativo ? 'ativo' : ''}" aria-selected="${i.id === atual}"${desab ? ' aria-disabled="true"' : ''}>
          <span class="cz-op-ic">${ic(iconeIndicador(i))}</span><span class="cz-combo-nome">${marcar(i.nome, q)}</span><small>${desab ? 'no outro eixo' : esc(i.unidade)}</small></li>`;
      }).join('');
      if (combo.ativo) {
        input.setAttribute('aria-activedescendant', `cz-op-${combo.eixo}-${combo.ativo}`);
        const li = ul.querySelector('li.ativo');
        if (li) li.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }

    function abrirCombo(eixo) {
      fecharCombo(false);
      const caixa = el.querySelector(`.cz-combo[data-combo="${eixo}"]`);
      if (!caixa) return;
      combo = { eixo, ativo: eixo === 'a' ? res.a.id : res.b.id };
      caixa.classList.add('aberto');
      caixa.querySelector('.cz-pilula').setAttribute('aria-expanded', 'true');
      caixa.insertAdjacentHTML('beforeend', `<div class="cz-combo-pop">
        <div class="cz-combo-campo">${ic('search')}
          <input type="text" class="cz-combo-busca" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="cz-lista-${eixo}"
            aria-labelledby="cz-rot-${eixo}" placeholder="Buscar indicador ou secretaria" autocomplete="off" spellcheck="false"></div>
        <ul class="cz-combo-lista" id="cz-lista-${eixo}" role="listbox" aria-labelledby="cz-rot-${eixo}"></ul>
      </div>`);
      desenharLista();
      caixa.querySelector('.cz-combo-busca').focus();
    }

    // devolverFoco: o foco volta à pílula (Esc, escolha); clique fora não puxa o foco.
    function fecharCombo(devolverFoco) {
      if (!combo) return;
      const { eixo } = combo;
      combo = null;
      const caixa = el.querySelector(`.cz-combo[data-combo="${eixo}"]`);
      if (caixa) {
        caixa.classList.remove('aberto');
        const pop = caixa.querySelector('.cz-combo-pop');
        if (pop) pop.remove();
        const bt = caixa.querySelector('.cz-pilula');
        bt.setAttribute('aria-expanded', 'false');
        if (devolverFoco) bt.focus();
      }
      if (pendente) { pendente = false; pintar({ animar: false }); }
    }

    function escolher(id) {
      const eixo = combo && combo.eixo;
      const outro = eixo === 'a' ? res.b.id : res.a.id;
      if (!eixo || !id || id === outro) return;
      const atual = eixo === 'a' ? res.a.id : res.b.id;
      pendente = false;
      fecharCombo(true);
      if (id !== atual) aoIr(Object.assign({}, rota, { [eixo]: id }));
    }

    el.addEventListener('input', (e) => {
      if (e.target.classList.contains('cz-combo-busca') && combo) { combo.ativo = null; desenharLista(); }
    });
    el.addEventListener('keydown', (e) => {
      // Ponto do gráfico com o teclado: Enter ou espaço escolhe o bairro.
      const g = e.target.closest && e.target.closest('g[data-cz-bairro]');
      if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); escolherBairro(g.dataset.czBairro); return; }
      if (!combo || !e.target.classList || !e.target.classList.contains('cz-combo-busca')) return;
      const l = combo.itens || [];
      const k = l.indexOf(combo.ativo);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!l.length) return;
        combo.ativo = l[e.key === 'ArrowDown' ? Math.min(k + 1, l.length - 1) : Math.max(k - 1, 0)];
        desenharLista();
      } else if (e.key === 'Home' || e.key === 'End') {
        if (!l.length) return;
        e.preventDefault(); combo.ativo = l[e.key === 'Home' ? 0 : l.length - 1]; desenharLista();
      } else if (e.key === 'Enter') {
        e.preventDefault(); escolher(combo.ativo);
      } else if (e.key === 'Tab') fecharCombo(false);
    });
    // Esc: com a lista aberta, limpa a busca e depois fecha a lista; com a ficha do bairro em foco, fecha a ficha.
    // Na captura do documento, antes do Esc geral do painel, que fecharia a tela (como em js/tela-entregas.js).
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || el.hidden || !el.contains(document.activeElement)) return;
      if (combo) {
        e.stopImmediatePropagation(); e.preventDefault();
        const input = el.querySelector('.cz-combo-busca');
        if (input && input.value) { input.value = ''; combo.ativo = null; desenharLista(); } else fecharCombo(true);
      } else if (sel && document.activeElement.closest('.cz-bairro, .cz-folha')) {
        e.stopImmediatePropagation(); e.preventDefault();
        fecharFicha();
      }
    }, true);
    // Clique numa opção (pointerdown: antes de o campo perder o foco) e clique fora.
    el.addEventListener('pointerdown', (e) => {
      const li = e.target.closest && e.target.closest('.cz-combo-lista li[role="option"]');
      if (li) { e.preventDefault(); if (li.getAttribute('aria-disabled') !== 'true') escolher(li.dataset.valor); }
    });
    document.addEventListener('pointerdown', (e) => {
      if (combo && !(e.target.closest && e.target.closest('.cz-combo.aberto'))) fecharCombo(false);
    });

    // ---------- Pintura (cada parte no lugar) ----------
    // Guarda o elemento com foco para devolver depois de trocar o HTML de uma parte.
    function chaveDoFoco() {
      const a = document.activeElement;
      if (!a || !el.contains(a)) return null;
      const css = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v);
      const cls = a.classList && a.classList[0] ? `.${a.classList[0]}` : '';
      if (a.dataset.czBairro) return `${a.tagName.toLowerCase()}${cls}[data-cz-bairro="${css(a.dataset.czBairro)}"]`;
      if (a.dataset.czPronto) return `[data-cz-pronto="${css(a.dataset.czPronto)}"]`;
      if (a.dataset.czGrupo) return `[data-cz-grupo="${css(a.dataset.czGrupo)}"]`;
      if (a.dataset.cz) return `[data-cz="${css(a.dataset.cz)}"]`;
      return null;
    }

    function pintar({ animar = false } = {}) {
      if (!res) return;
      if (combo) { pendente = true; return; }
      if (!montado) montar();
      const foco = chaveDoFoco();
      P.raiz.toggleAttribute('data-grupo', !!filtroGrupo);
      if (filtroGrupo) P.raiz.setAttribute('data-grupo', filtroGrupo);
      P['pilula-a'].innerHTML = pilula('a', res.a);
      P['pilula-b'].innerHTML = pilula('b', res.b);
      P.sugestoes.innerHTML = GC.cruzamento.prontos().map((x) => {
        const ativo = x.a === res.a.id && x.b === res.b.id;
        return `<button type="button" class="cz-sug" data-cz-pronto="${esc(x.a)}|${esc(x.b)}" aria-pressed="${ativo}">${ic('@maia')}${esc(x.rotulo)}</button>`;
      }).join('');
      pintarRelacao();
      pintarMaia();
      desenharDisp({ animar });
      pintarLegenda();
      pintarMapa(animar);
      pintarBairro();
      pintarTempo();
      P.fontes.textContent = `Fontes: ${res.fontes.join(' · ')}. Contagens por mil habitantes. Grupos pelas medianas da cidade; relação de Spearman, pela ordem dos bairros${res.r == null ? '' : ` (ρ = ${rTexto(res.r)})`}.${res.semDado.length ? ` ${(res.leitura.find((x) => x.startsWith('Sem dado')) || '')}` : ''}`;
      if (foco) { const alvo = el.querySelector(foco); if (alvo && alvo !== document.activeElement) alvo.focus({ preventScroll: true }); }
    }

    function pintarRelacao() {
      const f = frase(res);
      const html = `${esc(f.antes)}<span>${esc(f.destaque)}</span>${esc(f.depois)}`;
      if (P.frase.innerHTML !== html) P.frase.innerHTML = html;
      P['frase-sub'].textContent = f.sub;
      const segs = [...P.segs.children];
      const m = medidor(res.r);
      P.segs.setAttribute('aria-valuenow', String(res.r == null ? 0 : res.r));
      P.segs.setAttribute('aria-valuetext', res.r == null ? 'sem medida: poucos bairros' : `ρ = ${rTexto(res.r)}, relação ${res.forca.nivel === 'nenhuma' ? 'fraca demais' : res.forca.nivel}`);
      const alvo = res.r == null ? null : res.r;
      if (alvo === ultimoAlvoMedidor) return;
      ultimoAlvoMedidor = alvo;
      const meio = (SEGMENTOS - 1) / 2;
      const sem = reduzir();
      m.forEach((s, i) => {
        const aplicar = () => { segs[i].classList.toggle('on', s.on); segs[i].classList.toggle('ponta', s.ponta); segs[i].style.height = `${s.altura}%`; };
        if (sem) aplicar(); else setTimeout(aplicar, Math.abs(i - meio) * 40);
      });
    }

    function pintarMaia() {
      P.maia.innerHTML = textoMaia(res);
      const amb = res.grupos.ambos.length;
      const areaDemanda = amb && res.forca.nivel !== 'nd' ? areaDoPar(podePassar) : null;
      const areaRegra = areaDoPar(podeRegra);
      P['maia-acoes'].innerHTML = [
        areaDemanda ? `<button type="button" class="cz-btn-maia" data-cz="demanda">${ic('send')} Passar demanda ${amb === 1 ? 'ao bairro' : `aos ${amb} bairros`}</button>` : '',
        areaRegra ? `<button type="button" class="btn-sec" data-cz="alerta">${ic('bell')} Transformar em alerta</button>` : '',
        '<button type="button" class="btn-sec btn-maia-tela" data-maia="Explique este cruzamento">Perguntar à Maia</button>',
      ].join('');
    }

    // Dispersão: medida pela caixa (1 unidade do SVG = 1 px de CSS, o texto não encolhe com o gráfico).
    function desenharDisp({ animar = false, semMovimento = false } = {}) {
      const caixa = P.disp;
      const W = caixa.clientWidth || medidas.W;
      const H = caixa.clientHeight || medidas.H;
      medidas = { W, H };
      const compacto = W < 520;
      const [ML, MR, MT, MB] = compacto ? [44, 12, 12, 42] : [58, 16, 14, 48];
      const R = compacto ? 7 : 8;
      svgDisp.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svgDisp.setAttribute('aria-label', `Dispersão dos bairros: ${res.a.nome} no eixo horizontal, ${res.b.nome} no vertical`);
      const fatia = res.pontos;
      if (!fatia.length) { gEixos.innerHTML = ''; Object.values(pontosEl).forEach((g) => g.classList.add('cz-fora')); return; }
      const ex = escala(fatia.map((p) => p.a), ML, W - MR);
      const ey = escala(fatia.map((p) => p.b), H - MB, MT);
      const mx = ex.f(res.medianaA); const my = ey.f(res.medianaB);
      // Quadrantes: o lado "ruim" de cada eixo (depende do sentido de cada indicador).
      const direitaRuim = res.a.ruim === 'alto'; const cimaRuim = res.b.ruim === 'alto';
      const xs = { ruim: direitaRuim ? [mx, W - MR] : [ML, mx], bom: direitaRuim ? [ML, mx] : [mx, W - MR] };
      const ys = { ruim: cimaRuim ? [MT, my] : [my, H - MB], bom: cimaRuim ? [my, H - MB] : [MT, my] };
      const pos = { ambos: [xs.ruim, ys.ruim], soA: [xs.ruim, ys.bom], soB: [xs.bom, ys.ruim], nenhum: [xs.bom, ys.bom] };
      const longos = nomesGrupos(res); const curtos = nomesGrupos(res, true);
      Object.entries(pos).forEach(([g, [x, y]]) => {
        const w = Math.max(0, x[1] - x[0] - 6); const h = Math.max(0, y[1] - y[0] - 6);
        const q = quads[g];
        q.setAttribute('x', x[0] + 3); q.setAttribute('y', y[0] + 3); q.setAttribute('width', w); q.setAttribute('height', h);
        q.setAttribute('rx', compacto ? 12 : 18);
        const t = quadRot[g];
        const nome = longos[g].length * 6.4 < w - 16 ? longos[g] : curtos[g];
        t.textContent = h >= 30 && nome.length * 6.4 < w - 8 ? nome : '';
        t.setAttribute('x', (x[0] + x[1]) / 2);
        t.setAttribute('y', y[0] + 22);
      });
      const rotulo = (v) => num(v, Math.abs(v) < 10 ? 1 : 0);
      gEixos.innerHTML = `${ex.marcas.map((v) => `<text class="cz-eixo" x="${ex.f(v).toFixed(1)}" y="${H - MB + 16}" text-anchor="middle">${rotulo(v)}</text>`).join('')}
        ${ey.marcas.map((v) => `<text class="cz-eixo" x="${ML - 8}" y="${(ey.f(v) + 4).toFixed(1)}" text-anchor="end">${rotulo(v)}</text>`).join('')}
        <line class="cz-mediana" x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${MT}" y2="${H - MB}"/><line class="cz-mediana" x1="${ML}" x2="${W - MR}" y1="${my.toFixed(1)}" y2="${my.toFixed(1)}"/>
        <text class="cz-titulo-eixo" x="${(ML + W - MR) / 2}" y="${H - 8}" text-anchor="middle">→ ${esc(compacto ? res.a.curto : res.a.nome)} (${esc(res.a.unidade)})</text>
        <text class="cz-titulo-eixo" transform="translate(14 ${(MT + H - MB) / 2}) rotate(-90)" text-anchor="middle">→ ${esc(compacto ? res.b.curto : res.b.nome)} (${esc(res.b.unidade)})</text>`;
      // Posições e o afastamento dos empilhados (na ordem do motor, que não muda com a seleção).
      const lista = fatia.map((p) => ({ p, x: ex.f(p.a), y: ey.f(p.b) }));
      const afastados = afastar(lista, R, ML + R, W - MR - R);
      const em = Object.fromEntries(lista.map((o) => [o.p.id, o]));
      const perto = (p) => {
        const o = em[p.id];
        const dA = Math.abs(o.x - mx); const dB = Math.abs(o.y - my);
        if (p.grupo === 'ambos') return Math.min(dA, dB) < PERTO_MEDIANA_PX;
        if (p.grupo === 'soA') return dA < PERTO_MEDIANA_PX;
        if (p.grupo === 'soB') return dB < PERTO_MEDIANA_PX;
        return false;
      };
      // Nomes escritos: o bairro escolhido e os 3 mais extremos de "Piores nos dois", sem um cobrir o outro
      // (~6,5 px por letra). Sem espaço à direita, o nome vai para a esquerda do ponto.
      const caixas = []; const lado = {};
      const cabe = (p) => {
        const w = p.nome.length * 6.5; const { px, y } = em[p.id];
        const ok = [['d', px + 12], ['e', px - 12 - w]].find(([, x]) => x >= ML && x + w <= W - MR && !caixas.some((c) => x < c.x + c.w && c.x < x + w && Math.abs(y - c.y) < 15));
        if (!ok) return false;
        caixas.push({ x: ok[1], y, w }); lado[p.id] = ok[0];
        return true;
      };
      const candidatos = [sel && fatia.find((p) => p.id === sel), ...res.grupos.ambos.slice(0, compacto ? 2 : 3)].filter(Boolean);
      const destaque = new Set(candidatos.filter((p, k) => candidatos.findIndex((q) => q.id === p.id) === k && cabe(p)).map((p) => p.id));
      const nomesG = nomesGrupos(res);
      const mexe = animar && !reduzir();
      if (semMovimento) svgDisp.classList.add('cz-sem-mov');
      posicoes = {};
      GC.data.bairros.forEach((b) => {
        let g = pontosEl[b.id];
        const p = em[b.id] && em[b.id].p;
        if (!g) {
          g = document.createElementNS(svgNS, 'g');
          g.setAttribute('data-cz-bairro', b.id);
          g.setAttribute('role', 'button');
          g.innerHTML = '<circle class="cz-anel" r="10"></circle><circle class="cz-alvo" r="16"></circle><circle class="cz-ponto" r="8"></circle><text class="cz-nome" y="4"></text>';
          g.style.transform = `translate(${W / 2}px, ${H / 2}px)`;
          P.pontos.appendChild(g);
          pontosEl[b.id] = g;
        }
        if (!p) {
          g.setAttribute('class', 'cz-p cz-fora');
          g.setAttribute('tabindex', '-1');
          g.setAttribute('aria-hidden', 'true');
          return;
        }
        const { px, y } = em[b.id];
        posicoes[b.id] = { x: px, y };
        g.setAttribute('class', `cz-p cz-${p.grupo}${p.id === sel ? ' sel' : ''}${perto(p) ? ' perto' : ''}`);
        g.setAttribute('tabindex', '0');
        g.removeAttribute('aria-hidden');
        g.setAttribute('aria-pressed', String(p.id === sel));
        g.setAttribute('aria-label', `${p.nome}, ${nomesG[p.grupo]}: ${fmt(res.a, p.a)}; ${fmt(res.b, p.b)}`);
        g.querySelector('.cz-ponto').setAttribute('r', p.id === sel ? R + 2 : R);
        const t = g.querySelector('.cz-nome');
        t.textContent = destaque.has(p.id) ? p.nome : '';
        t.setAttribute('x', lado[p.id] === 'e' ? -12 : 12);
        t.setAttribute('text-anchor', lado[p.id] === 'e' ? 'end' : 'start');
        const k = fatia.indexOf(p);
        g.style.setProperty('--d', mexe ? `${k * 18}ms` : '0ms');
        g.style.transform = `translate(${px.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });
      // Pontos que estavam fora do lugar entram onde estão, sem correr do canto.
      if (semMovimento) { svgDisp.getBoundingClientRect(); requestAnimationFrame(() => svgDisp.classList.remove('cz-sem-mov')); }
      const notas = [
        afastados ? 'Pontos lado a lado têm o mesmo valor (ou quase) e foram afastados para aparecer.' : '',
        fatia.some(perto) ? 'Ponto mais claro: está colado na mediana, quase do outro lado.' : '',
      ].filter(Boolean).join(' ');
      P.nota.textContent = notas;
      P.nota.hidden = !notas;
    }

    // Abertura: os pontos nascem do centro e se espalham (uma vez por abertura da tela).
    function entrada() {
      if (!montado || !res) return;
      if (!P.disp.clientWidth) { entradaPendente = true; return; }
      entradaPendente = false;
      largura = P.disp.clientWidth;
      P.raiz.classList.remove('cz-anima');
      if (semEntrada()) { pintarTempo(); desenharDisp({ semMovimento: true }); return; }
      P.raiz.getBoundingClientRect();
      P.raiz.classList.add('cz-anima');
      pintarTempo('desenhar');
      const W = P.disp.clientWidth; const H = P.disp.clientHeight;
      medidas = { W, H };
      svgDisp.classList.add('cz-sem-mov');
      Object.values(pontosEl).forEach((g) => { g.style.transform = `translate(${W / 2}px, ${H / 2}px)`; });
      svgDisp.getBoundingClientRect();
      svgDisp.classList.remove('cz-sem-mov');
      setTimeout(() => { if (res) desenharDisp({ animar: true }); }, 350);
    }

    function pintarLegenda() {
      const n = nomesGrupos(res);
      P.legenda.innerHTML = ORDEM.map((g) => `<button type="button" class="cz-leg cz-${g}" data-cz-grupo="${g}" aria-pressed="${filtroGrupo === g}"><span class="cz-leg-n">${res.grupos[g].length}</span>${esc(n[g])}</button>`).join('');
    }

    function pintarMapa(animar) {
      const grupo = Object.fromEntries(res.pontos.map((p) => [p.id, p.grupo]));
      const mexe = animar && !reduzir();
      GC.data.bairros.forEach((b, i) => {
        const p = bairrosEl[b.id];
        if (!p) return;
        p.style.setProperty('--d', mexe ? `${i * 22}ms` : '0ms');
        p.setAttribute('class', `cz-b cz-${grupo[b.id] || 'sem'}${b.id === sel ? ' sel' : ''}`);
      });
      // O escolhido vai por último, para o contorno não ficar por baixo dos vizinhos; o nome por cima de tudo.
      if (sel && bairrosEl[sel]) P.mapaSvg.insertBefore(bairrosEl[sel], P.mapaNome);
      const b = sel && GC.data.bairros.find((x) => x.id === sel);
      P.mapaNome.textContent = b ? b.nome : '';
      if (b) { P.mapaNome.setAttribute('x', P.centros[b.id][0].toFixed(1)); P.mapaNome.setAttribute('y', (P.centros[b.id][1] + 4).toFixed(1)); }
    }

    // Ficha do bairro (no cartão ao lado e, no celular, na folha presa ao pé da tela).
    function ficha(emFolha) {
      const p = res.pontos.find((x) => x.id === sel);
      const b = GC.data.bairros.find((x) => x.id === sel);
      const n = nomesGrupos(res);
      const fechar = `<button type="button" class="btn-circ cz-fechar" data-cz="fechar" aria-label="Fechar a ficha de ${esc(b.nome)}">${ic('x')}</button>`;
      if (!p) return `<div class="cz-cartao-topo"><h3>${esc(b.nome)}</h3>${fechar}</div><p class="cz-sub">Sem um dos dois números neste bairro.</p>`;
      const placa = (ind, v, med, cor) => `<div class="placa ${cor} cz-placa"><span class="cz-placa-num" data-contar="${Number(v)}"${ind.unidade === '%' ? ' data-sufixo="%"' : ''}>${esc(num(v))}${ind.unidade === '%' ? '%' : ''}</span>
        <small>${esc(ind.curto)}${ind.unidade === '%' ? '' : ` · ${esc(ind.unidade)}`}</small><small class="cz-placa-med">mediana da cidade ${esc(fmt(ind, med))}</small></div>`;
      return `<div class="cz-cartao-topo"><h3>${esc(b.nome)}</h3><span class="tend ${p.grupo === 'nenhum' ? '' : p.grupo === 'ambos' ? 'ruim' : 'neutro'}">${esc(n[p.grupo])}</span>${fechar}</div>
        <div class="cz-placas">${placa(res.a, p.a, res.medianaA, 'lavanda')}${placa(res.b, p.b, res.medianaB, 'ceu')}</div>
        <div class="cz-ficha-acoes">
          <button type="button" class="btn-primario btn-seta" data-cz="mapa-bairro">Destacar no mapa<span class="seta">${ic('arrow-up-right')}</span></button>
          <button type="button" class="btn-sec" data-cz="relatorio-bairro">Relatório do bairro</button>
          ${emFolha ? '' : `<button type="button" class="btn-sec btn-maia-tela" data-maia="Como está o bairro ${esc(b.nome)}?">Panorama com a Maia</button>`}
        </div>`;
    }

    function pintarBairro() {
      const temSel = !!(sel && GC.data.bairros.some((x) => x.id === sel));
      if (!temSel) sel = null;
      P.bairro.classList.toggle('com-sel', temSel);
      // O mesmo HTML não é trocado (a cidade andando sozinha faria os números da ficha contarem de novo).
      const trocar = (parte, html) => { if (parte.dataset.czHtml !== html) { parte.innerHTML = html; parte.dataset.czHtml = html; } };
      if (temSel) {
        trocar(P.bairro, ficha(false));
        trocar(P.folha, ficha(true));
        P.folha.hidden = false;
        return;
      }
      P.folha.hidden = true;
      trocar(P.folha, '');
      const top = porOndeComecar(res);
      trocar(P.bairro, `<div class="cz-cartao-topo"><h3>Por onde começar</h3><span class="cz-sub">os mais altos nos dois</span></div>
        ${top.length ? `<ol class="cz-comecar">${top.map(({ p, barraA, barraB }, i) => `<li><button type="button" class="cz-comecar-item" data-cz-bairro="${esc(p.id)}" aria-label="${esc(`${i + 1}º, ${p.nome}: ${fmt(res.a, p.a)}; ${fmt(res.b, p.b)}. Abrir a ficha`)}">
          <span class="cz-pos cz-${p.grupo}">${i + 1}</span>
          <span class="cz-comecar-txt"><b>${esc(p.nome)}</b><span class="cz-duas" aria-hidden="true">
            <span><i class="cz-barra-a" style="width:${barraA}%"></i><em>${esc(fmt(res.a, p.a))}</em></span>
            <span><i class="cz-barra-b" style="width:${barraB}%"></i><em>${esc(fmt(res.b, p.b))}</em></span></span></span>
          ${ic('chevron-right', 'cz-comecar-ir')}</button></li>`).join('')}</ol>
          <p class="cz-nota">As barras dizem a posição de cada número entre os bairros: cheia é o pior da cidade.</p>`
        : '<p class="cz-sub">Nenhum bairro tem os dois números.</p>'}`);
    }

    // Ao longo do ano: as duas séries da cidade em índice (média do ano = 100), no mesmo eixo, desenhando-se.
    function pintarTempo(forcar) {
      const t = res.tempo;
      if (!t) { P.tempo.hidden = true; chaveTempo = ''; return; }
      const base = P.tempo.clientWidth || P.raiz.clientWidth;
      const W = base ? Math.max(300, base - 44) : 640; const H = 230;
      const chave = `${res.a.id}|${res.b.id}|${t.a.join(',')}|${t.b.join(',')}|${W}`;
      const novoPar = !chaveTempo.startsWith(`${res.a.id}|${res.b.id}|`);
      if (chave === chaveTempo && !forcar) return;
      const desenhar = novoPar || forcar === 'desenhar';
      chaveTempo = chave;
      P.tempo.hidden = false;
      const ML = 40; const MR = 16; const MT = 12; const MB = 26;
      const ey = escala([...t.a, ...t.b], H - MB, MT);
      const x = (i) => ML + (i / (t.rotulos.length - 1)) * (W - ML - MR);
      const linha = (s) => `M${s.map((v, i) => `${x(i).toFixed(1)} ${ey.f(v).toFixed(1)}`).join('L')}`;
      const nota = `${t.r == null ? '' : `No tempo, a relação é ρ = ${rTexto(t.r)}${t.defasado ? `; com um mês de atraso no segundo, sobe para ρ = ${rTexto(t.rDefasado)}: o segundo reage depois do primeiro` : ''}.`} São 12 pontos: leia como pista, não como prova.${Math.sign(t.r || 0) !== Math.sign(res.r || 0) && Math.abs(t.r || 0) >= 0.35 && Math.abs(res.r || 0) >= 0.35 ? ' No tempo e entre bairros os sinais se invertem: o que vale para os bairros não vale para os meses.' : ''}`;
      P.tempo.innerHTML = `<div class="cz-cartao-topo"><h3>Ao longo do ano</h3><span class="cz-sub">os dois em índice (média do ano = 100), cidade inteira</span>
          <span class="cz-tempo-leg"><span><i class="cz-l-a"></i>${esc(t.rotuloA)}</span><span><i class="cz-l-b"></i>${esc(t.rotuloB)}</span></span></div>
        <svg class="cz-svg-tempo" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.rotuloA)} e ${esc(t.rotuloB)}, em índice, por mês">
          ${ey.marcas.map((v) => `<line class="cz-linha-grade" x1="${ML}" x2="${W - MR}" y1="${ey.f(v).toFixed(1)}" y2="${ey.f(v).toFixed(1)}"/><text class="cz-eixo" x="${ML - 6}" y="${(ey.f(v) + 4).toFixed(1)}" text-anchor="end">${num(v, 0)}</text>`).join('')}
          ${t.rotulos.map((m, i) => `<text class="cz-eixo" x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(m)}</text>`).join('')}
          <path class="cz-linha cz-l-a" d="${linha(t.a)}"/><path class="cz-linha cz-l-b" d="${linha(t.b)}"/>
          ${t.a.map((v, i) => `<circle class="cz-marca cz-l-a" cx="${x(i).toFixed(1)}" cy="${ey.f(v).toFixed(1)}" r="3.5"/>`).join('')}
          ${t.b.map((v, i) => `<circle class="cz-marca cz-l-b" cx="${x(i).toFixed(1)}" cy="${ey.f(v).toFixed(1)}" r="3.5"/>`).join('')}
        </svg>
        <p class="cz-nota">${esc(nota)}</p>`;
      if (desenhar && !reduzir()) {
        P.tempo.querySelectorAll('.cz-linha').forEach((p) => {
          const L = p.getTotalLength ? p.getTotalLength() : 0;
          if (!L) return;
          p.style.strokeDasharray = `${L}`;
          p.style.strokeDashoffset = `${L}`;
          p.getBoundingClientRect();
          p.style.transition = 'stroke-dashoffset 1.4s var(--e-sai)';
          p.style.strokeDashoffset = '0';
        });
        P.tempo.classList.remove('cz-desenha'); P.tempo.getBoundingClientRect(); P.tempo.classList.add('cz-desenha');
      }
    }

    // ---------- Realce (passar o mouse ou o foco): o mesmo bairro no gráfico, no mapa e na lista ----------
    function focar(id) {
      el.querySelectorAll('.foco').forEach((x) => x.classList.remove('foco'));
      const dicaD = P.disp.querySelector('.cz-dica');
      const dicaM = P.mapa.querySelector('.cz-dica');
      P.raiz.classList.toggle('cz-focando', !!id);
      // A dica escondida volta ao canto (largura zero): parada fora da caixa, ela faria a tela rolar para o lado.
      const esconder = (d) => { d.classList.remove('vis'); d.style.left = '0px'; d.style.top = '0px'; d.textContent = ''; };
      // Dentro da caixa: a dica nunca passa da borda do cartão.
      const por = (d, caixa, x, y) => {
        const meia = d.offsetWidth / 2;
        d.style.left = `${Math.min(Math.max(x, meia + 4), Math.max(meia + 4, caixa.clientWidth - meia - 4))}px`;
        d.style.top = `${y}px`;
        d.classList.add('vis');
      };
      if (!id) { esconder(dicaD); esconder(dicaM); return; }
      const css = window.CSS && CSS.escape ? CSS.escape(id) : id;
      el.querySelectorAll(`[data-cz-bairro="${css}"]`).forEach((x) => x.classList.add('foco'));
      const p = res.pontos.find((x) => x.id === id);
      const b = GC.data.bairros.find((x) => x.id === id);
      if (!b) return;
      const conteudo = `<b>${esc(b.nome)}</b>${p ? `<span class="mono">${esc(res.a.curto)} ${esc(fmt(res.a, p.a))} · ${esc(res.b.curto)} ${esc(fmt(res.b, p.b))}</span>` : '<span class="mono">sem um dos dois números</span>'}`;
      // No gráfico: a dica sobre o ponto (as medidas do SVG são px de CSS da caixa).
      const pos = posicoes[id];
      if (pos) {
        dicaD.innerHTML = conteudo;
        por(dicaD, P.disp, pos.x, pos.y - 6);
      } else esconder(dicaD);
      // No mapa: sobre o bairro (getBoundingClientRect vem em px da tela; divide pela escala do contêiner).
      const path = bairrosEl[id];
      if (path) {
        const z = GC.escalaDe ? GC.escalaDe(P.mapa) : 1;
        const c = P.mapa.getBoundingClientRect(); const r = path.getBoundingClientRect();
        dicaM.innerHTML = conteudo;
        por(dicaM, P.mapa, (r.left + r.width / 2 - c.left) / z, (r.top + r.height / 2 - c.top) / z);
      } else esconder(dicaM);
    }

    function escolherBairro(id) {
      sel = sel === id ? null : id;
      desenharDisp();
      pintarMapa(false);
      pintarBairro();
      if (sel) {
        // Teclado: o foco vai para a ficha (no celular, para a folha).
        const alvo = (P.folha.offsetParent ? P.folha : P.bairro).querySelector('.cz-fechar');
        if (alvo && document.activeElement && !document.activeElement.closest('g[data-cz-bairro]')) alvo.focus({ preventScroll: true });
      }
    }
    function fecharFicha() {
      const id = sel;
      sel = null;
      desenharDisp(); pintarMapa(false); pintarBairro();
      const volta = id && pontosEl[id];
      if (volta) volta.focus({ preventScroll: true });
    }

    // ---------- Demanda e alerta ----------
    // "Passar demanda aos N bairros": o formulário de sempre (GC.htmlFormTarefa numa folha), já preenchido; quem
    // passa é a pessoa (GC.agirNaTarefa confere a permissão, audita e põe o "Desfazer"), como em js/app/telas.js.
    function passarDemanda() {
      const amb = res.grupos.ambos;
      const area = areaDoPar(podePassar);
      if (!amb.length || !area || !GC.htmlFormTarefa || !GC.ligarTarefas) return;
      const velho = document.getElementById('cz-demanda');
      if (velho) velho.remove();
      const host = document.createElement('div');
      host.id = 'cz-demanda';
      host.setAttribute('data-tf-caixa', '');
      const ctx = { tipo: 'avulsa', id: '', nome: '', area };
      const texto = `Olhar ${amb.length === 1 ? `o bairro ${amb[0].nome}` : `os ${amb.length} bairros`}: piores em ${res.a.curto} e em ${res.b.curto}`.slice(0, GC.LIMITES_TAREFA ? GC.LIMITES_TAREFA.texto : 160);
      host.innerHTML = GC.htmlFormTarefa(ctx, {}, texto, { folha: true });
      document.body.appendChild(host);
      GC.ligarTarefas(host, { aoConcluir: () => host.remove() });
      const form = host.querySelector('.tf-passar');
      if (!form) return;
      const campo = (n) => form.querySelector(`[name="${n}"]`);
      const detalhe = `Do cruzamento ${res.a.nome} × ${res.b.nome} (relação ${res.forca.rotulo}${res.r == null ? '' : `, ρ = ${rTexto(res.r)}`}). Do pior para o melhor: ${nomes(amb.map((p) => p.nome))}. Andar junto não prova que um causa o outro.`;
      if (campo('detalhe')) campo('detalhe').value = detalhe.slice(0, 600);
      if (campo('localBairro')) campo('localBairro').value = amb[0].id;
      const extra = form.querySelector('.tf-extra');
      if (extra) extra.open = true;
      form.hidden = false;
      if (campo('texto')) campo('texto').focus({ preventScroll: true });
    }

    // ---------- Cliques, mouse e teclado (um ouvinte só) ----------
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cz], [data-cz-pronto], [data-cz-bairro], [data-cz-grupo]');
      if (!b || !res) return;
      if (b.dataset.cz === 'abrir-a' || b.dataset.cz === 'abrir-b') {
        const eixo = b.dataset.cz.slice(-1);
        if (combo && combo.eixo === eixo) fecharCombo(true); else abrirCombo(eixo);
        return;
      }
      if (b.dataset.czGrupo) { filtroGrupo = filtroGrupo === b.dataset.czGrupo ? null : b.dataset.czGrupo; pintar(); return; }
      if (b.dataset.czBairro) { escolherBairro(b.dataset.czBairro); return; }
      if (b.dataset.czPronto) { const [a, bb] = b.dataset.czPronto.split('|'); aoIr(Object.assign({}, rota, { a, b: bb })); return; }
      const acao = b.dataset.cz;
      if (acao === 'fechar') { fecharFicha(); return; }
      if (acao === 'trocar') { b.classList.toggle('gira'); aoIr(Object.assign({}, rota, { a: res.b.id, b: res.a.id })); return; }
      if (acao === 'mapa') aoVerNoMapa(GC.cruzamento.mapa(res));
      if (acao === 'mapa-bairro' && sel) aoVerNoMapa({ tipo: 'destaque', bairros: [sel], legenda: `${res.a.curto} e ${res.b.curto}` });
      if (acao === 'relatorio-bairro' && sel && GC.lerRota) aoIr(GC.lerRota(`#/relatorios/bairro/${encodeURIComponent(sel)}/30`));
      if (acao === 'csv') aoBaixar(csv(), `cruzamento-${res.a.id}-${res.b.id}.csv`);
      if (acao === 'demanda') passarDemanda();
      if (acao === 'alerta') aoIr({ tela: 'regras', id: 'nova', base: null });
    });
    el.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch' || !res) return;
      const b = e.target.closest('[data-cz-bairro]');
      focar(b && !b.closest('.cz-folha') ? b.dataset.czBairro : null);
    });
    el.addEventListener('pointerleave', () => focar(null));
    el.addEventListener('focusin', (e) => {
      const g = e.target.closest && e.target.closest('[data-cz-bairro]');
      if (res) focar(g ? g.dataset.czBairro : null);
    });
    el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) focar(null); });

    // Medidas: a dispersão e a linha do tempo se redesenham na largura nova, sem os pontos correrem.
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        if (!res || !montado || !P.disp.clientWidth) return;
        if (entradaPendente) { entrada(); return; }
        if (P.disp.clientWidth === largura) return;
        largura = P.disp.clientWidth;
        desenharDisp({ semMovimento: true });
        pintarTempo(true);
      }).observe(el);
    }
    // A tela saiu de vista: na próxima abertura, os blocos entram de novo e os pontos nascem do centro.
    if (window.MutationObserver) {
      new MutationObserver(() => { if (el.hidden) precisaEntrada = true; }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
    }

    return {
      // rota: { tela: 'cruzamento', a, b }; ctx: { ocorrencias, areas } (o recorte do perfil).
      mostrar(r, ctx) {
        const ok = GC.cruzamento.indicadores().map((i) => i.id);
        const padrao = GC.cruzamento.prontos()[0] || { a: ok[0], b: ok[1] };
        const a = ok.includes(r.a) ? r.a : padrao.a;
        let b = ok.includes(r.b) ? r.b : padrao.b;
        if (b === a) b = ok.find((x) => x !== a);
        const novoPar = !rota || rota.a !== a || rota.b !== b;
        if (novoPar) { sel = null; filtroGrupo = null; }
        rota = { tela: 'cruzamento', a, b };
        ctxAtual = ctx || {};
        res = GC.cruzamento.cruzar(a, b, ctxAtual);
        // Rota nova (atalho, Maia, voltar) vale mais que uma lista aberta: fecha sem esperar.
        combo = null; pendente = false;
        if (montado) el.querySelectorAll('.cz-combo.aberto').forEach((c) => { c.classList.remove('aberto'); const pop = c.querySelector('.cz-combo-pop'); if (pop) pop.remove(); c.querySelector('.cz-pilula').setAttribute('aria-expanded', 'false'); });
        const abrindo = precisaEntrada || !montado;
        pintar({ animar: novoPar && !abrindo });
        // A entrada espera a tela aparecer (a troca de tela pode estar no meio de uma transição).
        if (abrindo) { precisaEntrada = false; setTimeout(entrada, 30); }
      },
      atualizar(ctx) { if (rota) { ctxAtual = ctx || {}; res = GC.cruzamento.cruzar(rota.a, rota.b, ctxAtual); pintar(); } },
      resultado: () => res,
    };
  };
})(window.GC = window.GC || {});
