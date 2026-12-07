(function (GC) {
  // Tela Início (#/inicio), a casa dos modos sem mapa (js/uso.js, js/modulos.js):
  // - Cartões (a nova base, baseHtml): topo baixo com a Maia como barra de comando e três colunas — manchete e
  //   cartões que pedem atenção; decisões e agenda; o cartão do mapa e o que está em dia (GC.cartoesDoInicio).
  //   Estilo em css/inicio-base.css; protótipo em docs/propostas/inicio-base-v2.html.
  // - Lista ("Hoje"): uma coluna com o que precisa da pessoa, em Agora, Hoje e Esta semana, cada item com um botão
  //   com o verbo (GC.itensDeHoje). "Ver por módulos" mostra os cartões só nesta visita. Tem "Todas as funções".
  // Os dois têm a pergunta à Maia e "Mudar a minha tela". Estilo comum em css/inicio.css (in-).
  const esc = (t) => GC.escaparHtml(t);

  function saudacao(t) {
    const h = new Date(t).getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }
  function hojeEmPalavras(t) {
    const s = new Date(t).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  // Depois de "Nome:", a frase segue em minúscula (sem mexer em sigla: só quando a segunda letra já é minúscula).
  const minuscula = (t) => (/^[A-ZÀ-Ú][a-zà-ú]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  // A manchete com os números na cor de destaque (o único destaque Chama da tela).
  const comNumeros = (t) => esc(t).replace(/\d+(?:[.,]\d+)?%?/g, (m) => `<em>${m}</em>`);

  // Curvas de nível da capa: brancas, só nas bordas da direita (longe do texto), geradas uma vez, um <path> por
  // nível. O momento da vitrine (identidade-visual/proposta-v2.md, §4): ao abrir o Início, os níveis acendem do
  // topo do morro para fora, uma vez (o --n de cada um dá o atraso, em css/inicio.css).
  const NIVEIS_CAPA = 16;
  let curvasCapa = null;
  function curvas() {
    if (curvasCapa != null) return curvasCapa;
    const g = GC.grafismo;
    if (!g || !g.curvas) return (curvasCapa = '');
    const w = 1200; const h = 320;
    const morros = [{ x: w * 1.05, y: h * 0.1, s: 260, a: 1.2 }, { x: w * 0.88, y: h * 1.1, s: 200, a: 0.9 }, { x: w * 1.15, y: h * 0.75, s: 180, a: 0.7 }];
    const caminhos = g.curvas({ w, h, cor: '#fff', op: 0.18, morros, niveis: NIVEIS_CAPA, porNivel: true })
      .replace(/data-nivel="(\d+)"/g, (_, k) => `style="--n:${NIVEIS_CAPA - 1 - +k}"`);
    curvasCapa = g.fundo(caminhos, w, h, 'in-capa-curvas');
    return curvasCapa;
  }

  // Primeira contagem (identidade-visual/proposta-v2.md, §4): os números da manchete e dos cartões contam do 0 ao valor na primeira
  // vez que o Início abre na sessão. Só números inteiros; o texto final é o de sempre (o leitor de tela lê o fim).
  let contouNaSessao = false;
  let momentoFeito = false;
  const semMovimento = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function contarNumeros(raiz) {
    if (contouNaSessao || semMovimento() || typeof requestAnimationFrame !== 'function') return;
    contouNaSessao = true;
    const alvos = [...raiz.querySelectorAll('.in-manchete em, .in-num b')]
      .map((n) => { const txt = n.textContent; const m = /^\d+/.exec(txt); return m && +m[0] > 1 ? { n, fim: +m[0], resto: txt.slice(m[0].length), txt } : null; })
      .filter(Boolean);
    if (!alvos.length) return;
    const DUR = 500; const t0 = performance.now();
    const sai = (t) => 1 - Math.pow(1 - t, 3);
    alvos.forEach((a) => { a.n.textContent = `0${a.resto}`; });
    const passo = (agora) => {
      const t = Math.min(1, (agora - t0) / DUR);
      alvos.forEach((a) => { if (a.n.isConnected) a.n.textContent = t >= 1 ? a.txt : `${Math.round(a.fim * sai(t))}${a.resto}`; });
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  // Ícone pelo tipo da decisão (GC.TIPOS_DECISAO): diz o que é sem ler o rótulo.
  const ICONE_DECISAO = {
    prorrogacao: 'clock-plus', novo_prazo: 'calendar-time', recurso: 'coin', ajuda: 'heart-handshake', remanejamento: 'arrows-exchange',
    parecer: 'file-check', explicacao: 'message-2', delegada: 'user-share', publicacao: 'speakerphone', meta: 'target', sinal: 'radar',
  };
  const ESTADO = {
    critico: '<span class="in-estado in-estado-critico"><i class="ti ti-alert-triangle" aria-hidden="true"></i> Crítico</span>',
    atencao: '<span class="in-estado in-estado-atencao"><i class="ti ti-clock-exclamation" aria-hidden="true"></i> Pede atenção</span>',
  };

  // Gráfico pequeno do cartão (o `grafico` que o cartão do módulo devolve, js/modulos.js). A cor nunca vem sozinha:
  // a legenda diz o número e o nome de cada parte (por isso o cartão com partes não repete a frase).
  function graficoHtml(g) {
    if (!g) return '';
    if (g.tipo === 'partes' && g.partes && g.partes.length) {
      const desc = g.partes.map((p) => `${p.n} ${p.rotulo}`).join(', ');
      const leg = `<ul class="in-leg" aria-hidden="true">${g.partes.map((p) => `<li class="in-c-${esc(p.cor)}"><b>${p.n}</b> ${esc(p.rotulo)}</li>`).join('')}</ul>`;
      if (g.forma === 'quadros') {
        const quadros = g.partes.flatMap((p) => Array.from({ length: p.n }, () => `<i class="in-c-${esc(p.cor)}">${p.cor === 'critica' ? '!' : ''}</i>`)).join('');
        return `<div class="in-quadros" role="img" aria-label="${esc(desc)}">${quadros}</div>${leg}`;
      }
      return `<div class="in-barra" role="img" aria-label="${esc(desc)}">${g.partes.map((p) => `<i class="in-c-${esc(p.cor)}" style="flex:${p.n}"></i>`).join('')}</div>${leg}`;
    }
    if (g.tipo === 'meta') {
      const v = Math.max(0, Math.min(100, g.valor)); const e = Math.max(0, Math.min(100, g.esperado));
      return `<div class="in-meta" role="img" aria-label="${esc(`${g.valor}% executado; ${g.rotulo}`)}"><i style="width:${v}%"></i><s style="left:${e}%"></s></div>
        <div class="in-meta-rot" aria-hidden="true"><span style="left:${e}%">${esc(g.rotulo)}</span></div>`;
    }
    if (g.tipo === 'linha' && g.pontos && g.pontos.length) {
      const fora = g.pontos.filter((p) => p.fora).length;
      const desc = `${g.pontos.length} nos próximos ${g.dias} dias${fora ? `, ${fora} fora do prazo` : ''}`;
      return `<div class="in-linha" role="img" aria-label="${esc(desc)}">
        ${g.pontos.map((p) => `<i class="${p.fora ? 'in-fora' : ''}" style="left:${Math.min(100, (p.d / g.dias) * 100)}%" title="${esc(p.titulo)}"></i>`).join('')}
        <small style="left:0">Hoje</small><small style="right:0">${esc(g.fim)}</small>
      </div>`;
    }
    return '';
  }

  // ======================================================================================================
  // Identidade v2 (1º/12, docs/propostas/identidade-v2.html): as contas dos blocos novos do Início, puras
  // (sem DOM, testadas em tests/widgets-inicio.test.js). Tudo sai das fontes de sempre: a store (as ocorrências da
  // sessão), o histórico simulado da linha do tempo (GC.historicoDoDia/historicoEm/abertasEm, js/linha-tempo.js),
  // o Pulso (js/clima-cidade.js), os sinais da Maia (js/ia/sinais.js), a coleta, as conquistas e a satisfação.
  // Nada é gerado só para a tela.
  // ======================================================================================================
  const MIN = 60000;
  const HORA = 60 * MIN;
  const DIA = 24 * HORA;
  const SEMANA = 7 * DIA;
  const aberta = (o) => o.status !== 'resolvida' && !o.falsoAlarme;
  const naPasta = (areas) => (o) => !areas || areas.includes(o.area);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const mediana = (xs) => (GC.medianaPulso ? GC.medianaPulso(xs) : (() => { const v = xs.slice().sort((a, b) => a - b); const m = Math.floor(v.length / 2); return !v.length ? 0 : v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; })());
  const inicioDia = (t) => (GC.inicioDoDia ? GC.inicioDoDia(t) : (() => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); })());

  // O comum para a hora, como no Pulso (GC.medirPulso): a carga típica do cenário (as de partida que já tinham aberto
  // naquela hora) mais a mediana do que o histórico tinha aberto no mesmo dia da semana e na mesma hora, nas últimas
  // GC.SEMANAS_PULSO semanas. Em agora e daqui para a frente, é o mesmo comum do Pulso.
  function comumEm(t, { data, agora, filtro }) {
    const partida = ((data && data.ocorrencias) || []).filter((o) => o.status !== 'resolvida' && filtro(o) && !(o.abertaHaMin != null && agora - o.abertaHaMin * MIN > t)).length;
    if (!data || !GC.historicoEm || !GC.abertasEm) return partida;
    const semanas = [];
    for (let k = 1; k <= (GC.SEMANAS_PULSO || 8); k++) {
      const tk = t - k * SEMANA;
      semanas.push(GC.abertasEm(tk, [], GC.historicoEm(data, tk, agora)).filter(filtro).length);
    }
    return Math.round(partida + mediana(semanas));
  }

  // As próximas 48 horas: 8 barras do passado (de 3 em 3 h, até agora) e 16 da previsão (até +48 h), com o comum
  // da hora em cada uma. O previsto é uma estimativa declarada: o comum da hora, puxado pela diferença de agora
  // (que some pela metade a cada 12 h) e somado aos sinais da Maia na hora em que cada um chega (peso pela
  // confiança). Os bairros previstos são os dos sinais (cada um vale de 3 h antes a 9 h depois do horizonte).
  const PASSO_48 = 3;
  const PESO_SINAL = { alta: 4, media: 2.5, baixa: 1.5 };
  function previsao48h({ data, ocorrencias = [], sinais = [], agora, areas = null } = {}) {
    const filtro = naPasta(areas);
    const pontos = [];
    for (let k = 7; k >= 0; k--) {
      const t = agora - k * PASSO_48 * HORA;
      const hist = data && GC.historicoEm ? GC.historicoEm(data, t, agora) : [];
      const n = (GC.abertasEm ? GC.abertasEm(t, ocorrencias, hist) : ocorrencias.filter((o) => o.criadaEm <= t && (!o.resolvidaEm || o.resolvidaEm > t)))
        .filter((o) => !o.falsoAlarme && filtro(o)).length;
      pontos.push({ t, h: -k * PASSO_48, n, comum: comumEm(t, { data, agora, filtro }), previsto: false });
    }
    const agoraN = pontos[pontos.length - 1].n;
    const comumAgora = pontos[pontos.length - 1].comum;
    const razao = comumAgora > 0 ? agoraN / comumAgora : 1;
    const comHorizonte = (sinais || []).filter((s) => s && s.horizonteH != null && s.horizonteH <= 48);
    for (let i = 1; i <= 16; i++) {
      const h = i * PASSO_48;
      const t = agora + h * HORA;
      const comum = comumEm(t, { data, agora, filtro });
      const fator = 1 + (razao - 1) * Math.pow(0.5, h / 12);
      const sinal = comHorizonte.reduce((s, x) => s + (PESO_SINAL[x.confianca] || 1.5) * Math.exp(-Math.pow((h - x.horizonteH) / 5, 2)), 0);
      pontos.push({ t, h, n: Math.max(0, Math.round(comum * fator + sinal)), comum, previsto: true });
    }
    const bairros = comHorizonte.filter((s) => s.bairroId).map((s) => ({
      bairroId: s.bairroId, de: Math.max(0, s.horizonteH - 3), ate: s.horizonteH + 9, h: s.horizonteH, confianca: s.confianca, titulo: s.titulo, quando: s.quando,
    }));
    return { pontos, agora: agoraN, comumAgora, em6h: pontos.find((p) => p.h === 6).n, bairros };
  }
  // O ponto da curva para a hora da régua (0 = agora).
  const pontoDaHora = (prev, h) => prev.pontos.reduce((a, p) => (Math.abs(p.h - h) < Math.abs(a.h - h) ? p : a));
  // Os bairros previstos para a hora da régua.
  const bairrosNaHora = (prev, h) => prev.bairros.filter((b) => h > 0 && h >= b.de && h <= b.ate);
  // O bairro na hora da régua (0 = ok, 1 = algumas, 2 = muitas, 3 = urgência alta), com as mesmas contas da curva:
  // a situação de agora acompanha a curva da cidade (o previsto daquela hora contra as abertas de agora) e soma os
  // sinais da Maia no próprio bairro, com o mesmo peso pela confiança e o mesmo sino em volta do horizonte.
  const NIVEIS_BAIRRO = ['ok', 'media', 'alta', 'critica'];
  function nivelBairroNaHora(prev, bairroId, nivelAgora, h) {
    if (!prev || !(h > 0)) return nivelAgora;
    const p = pontoDaHora(prev, h);
    const tendencia = prev.agora > 0 ? p.n / prev.agora : 1;
    const sinal = (prev.bairros || []).filter((b) => b.bairroId === bairroId)
      .reduce((s, b) => s + ((PESO_SINAL[b.confianca] || 1.5) / 2) * Math.exp(-Math.pow((h - (b.h != null ? b.h : b.de + 3)) / 5, 2)), 0);
    return Math.max(0, Math.min(3, nivelAgora * tendencia + sinal));
  }
  const situacaoDoNivel = (v) => NIVEIS_BAIRRO[Math.max(0, Math.min(3, Math.round(v)))];

  // Esta semana: o que abriu em cada dia (seg a dom; o histórico do dia mais as da sessão) e, nos dias que faltam, o
  // previsto (a mediana do mesmo dia nas 4 semanas de antes). A tendência compara os dias já fechados (seg a ontem)
  // com os mesmos da semana passada, só pelo histórico (a sessão não tem semana passada).
  const DIAS_SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  function semanaDoInicio({ data, ocorrencias = [], agora, areas = null } = {}) {
    const filtro = naPasta(areas);
    const hoje = inicioDia(agora);
    const d = new Date(hoje);
    const segunda = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
    const doDia = (dia, ate) => {
      if (!data || !GC.historicoDoDia) return 0;
      const ev = GC.historicoDoDia(data, dia);
      return (ate != null && GC.historicoAte ? GC.historicoAte(ev, ate) : ev).filter((e) => filtro(e.o)).length;
    };
    const dias = DIAS_SEMANA.map((rotulo, k) => {
      const dt = new Date(segunda); const dia = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + k).getTime();
      if (dia > hoje) {
        const ant = [1, 2, 3, 4].map((s) => doDia(dia - s * SEMANA));
        return { rotulo, dia, n: Math.round(mediana(ant)), previsto: true, hoje: false };
      }
      const daSessao = ocorrencias.filter((o) => o.criadaEm >= dia && o.criadaEm < dia + DIA && !o.falsoAlarme && filtro(o)).length;
      return { rotulo, dia, n: doDia(dia, dia === hoje ? agora : null) + daSessao, previsto: false, hoje: dia === hoje };
    });
    const fechados = dias.filter((x) => x.dia < hoje);
    const atual = fechados.reduce((s, x) => s + doDia(x.dia), 0);
    const anterior = fechados.reduce((s, x) => s + doDia(x.dia - SEMANA), 0);
    const tendencia = fechados.length && anterior ? Math.round(((atual - anterior) / anterior) * 100) : null;
    return { dias, total: dias.reduce((s, x) => s + x.n, 0), tendencia };
  }

  // Os quatro números do momento, na ordem do clima (proposta-v2: tranquila abre pelo que vai bem; tensa, pelo
  // urgente). Cada um com a cor da placa e o destino do botão no recorte (alvo).
  // dados: { clima, ocorrencias, agora, areas, medida, decisoes (n ou null sem o módulo), noPrazoPct, metaPct,
  //   satisfacaoPct, equipes: { livres, total } | null }
  function numerosDoClima(d) {
    const filtro = naPasta(d.areas);
    const abertas = (d.ocorrencias || []).filter((o) => aberta(o) && filtro(o));
    const criticas = abertas.filter((o) => o.severidade === 'critica').length;
    const fora = abertas.filter((o) => GC.estourada && GC.estourada(o)).length;
    const hoje = inicioDia(d.agora);
    const resolvidas = (d.ocorrencias || []).filter((o) => o.status === 'resolvida' && !o.falsoAlarme && (o.resolvidaEm || 0) >= hoje && filtro(o));
    const cidade = !d.areas && d.medida;
    const P = {
      abertas: { id: 'abertas', titulo: 'Abertas agora', det: d.areas ? 'na sua pasta' : 'em toda a cidade', valor: abertas.length, comp: cidade ? GC.textoDoComum(d.medida) : plural(criticas, 'de urgência alta', 'de urgência alta'), alvo: 'alertas' },
      resolvidas: { id: 'resolvidas', titulo: 'Resolvidas hoje', det: 'desde 0h', valor: resolvidas.length, comp: resolvidas.length ? `${resolvidas.filter((o) => o.noPrazo).length} no prazo` : 'nenhuma ainda', alvo: 'alertas' },
      noprazo: d.noPrazoPct != null ? { id: 'noprazo', titulo: 'No prazo', det: 'últimos 30 dias', valor: d.noPrazoPct, sufixo: '%', comp: `meta ${d.metaPct}%`, alvo: 'fichas' } : null,
      satisfacao: d.satisfacaoPct != null && !d.areas ? { id: 'satisfacao', titulo: 'Satisfação', det: 'aprovam o atendimento', valor: d.satisfacaoPct, sufixo: '%', comp: 'pesquisa e portal', alvo: 'fichas' } : null,
      decisoes: d.decisoes != null ? { id: 'decisoes', titulo: 'Esperam você', det: 'decisões', valor: d.decisoes, comp: d.decisoes ? 'só você resolve' : 'nada esperando', alvo: 'decisoes' } : null,
      urgencia: { id: 'urgencia', titulo: 'Urgência alta', det: 'abertas agora', valor: criticas, comp: `${fora} fora do prazo`, alvo: 'alertas' },
      fora: { id: 'fora', titulo: 'Fora do prazo', det: 'equipe ainda não chegou', valor: fora, comp: fora ? 'cobrar a pasta' : 'tudo no prazo', alvo: 'alertas' },
      equipes: d.equipes && d.equipes.total ? { id: 'equipes', titulo: 'Equipes livres', det: `de ${d.equipes.total}`, valor: d.equipes.livres, comp: d.equipes.livres ? 'prontas para sair' : 'todas em campo', alvo: 'secretarias' } : null,
    };
    const ORDEM = {
      tranquila: [['abertas', 'menta'], ['resolvidas', 'ceu'], ['noprazo', 'lavanda'], ['satisfacao', 'lima'], ['decisoes', 'lima'], ['fora', 'nevoa']],
      normal: [['abertas', 'ceu'], ['decisoes', 'lavanda'], ['noprazo', 'menta'], ['resolvidas', 'nevoa'], ['fora', 'nevoa'], ['satisfacao', 'lima']],
      tensa: [['urgencia', 'pessego'], ['abertas', 'pessego'], ['decisoes', 'lavanda'], ['fora', 'pessego'], ['equipes', 'nevoa'], ['resolvidas', 'ceu']],
    };
    const usados = new Set();
    const lista = (ORDEM[d.clima] || ORDEM.normal)
      .filter(([id]) => P[id] && !usados.has(id) && usados.add(id))
      .slice(0, 4)
      .map(([id, cor], i) => Object.assign({ cor, destaque: d.clima === 'tensa' && i === 0 && P[id].valor > 0 }, P[id]));
    // As contas de todos (também as que não viraram placa): a frase da saudação lê daqui.
    lista.contas = { abertas: abertas.length, criticas, fora, resolvidas: resolvidas.length };
    return lista;
  }

  // A frase de baixo da manchete, em pedaços ({ t, b: negrito }), pelo clima. sinal: o primeiro da Maia.
  function subDoClima({ clima, numeros, medida, decisoes, sinal, cidade }) {
    const c = numeros.contas || {};
    const CONTA = { abertas: 'abertas', urgencia: 'criticas', fora: 'fora', resolvidas: 'resolvidas' };
    const v = (id) => (c[CONTA[id]] != null ? c[CONTA[id]] : (numeros.find((p) => p.id === id) || {}).valor);
    const abertas = v('abertas');
    const comum = cidade && medida
      ? (medida.diferenca < 0 ? `, ${Math.abs(medida.diferenca)} abaixo do comum para a hora` : medida.diferenca > 0 ? `, ${medida.diferenca} acima do comum para a hora` : ', como de costume para a hora')
      : '';
    const sinalTxt = sinal ? `${minuscula(semEmojiTxt(sinal.titulo))} ${sinal.quando}` : '';
    const partes = [];
    if (clima === 'tensa') {
      const urg = v('urgencia') || 0;
      partes.push({ t: plural(urg, 'de urgência alta', 'de urgência alta'), b: true }, { t: `, ${plural(v('fora') || 0, 'fora do prazo', 'fora do prazo')}.` });
      if (sinal) partes.push({ t: ` ${semEmojiTxt(sinal.titulo)} ` }, { t: sinal.quando, b: true }, { t: '.' });
      return partes;
    }
    if (abertas != null) partes.push({ t: plural(abertas, 'ocorrência aberta', 'ocorrências abertas'), b: true }, { t: `${comum}.` });
    if (clima === 'normal') {
      if (decisoes) partes.push({ t: ' ' }, { t: plural(decisoes, 'decisão espera', 'decisões esperam'), b: true }, { t: ' você' });
      if (sinalTxt) partes.push({ t: `${decisoes ? ' e' : ''} ${decisoes ? sinalTxt : sinalTxt.charAt(0).toUpperCase() + sinalTxt.slice(1)}` });
      if (decisoes || sinalTxt) partes.push({ t: '.' });
      return partes;
    }
    const fora = v('fora');
    partes.push({ t: fora ? ` ${plural(fora, 'está fora do prazo', 'estão fora do prazo')}` : ' Nada fora do prazo' });
    if (sinalTxt) partes.push({ t: ', e a Maia já vê ' }, { t: sinalTxt, b: true });
    partes.push({ t: '.' });
    return partes;
  }
  const semEmojiTxt = (t) => String(t || '').replace(/^\p{Extended_Pictographic}️?\s*/u, '');

  // O que deu certo (tranquila), "Andando bem" (normal) ou "Segurando bem" (tensa): até 3 linhas, das fontes de
  // sempre (resolvidas da sessão, a coleta, as conquistas, a satisfação e as equipes a caminho).
  const TITULO_BOAS = { tranquila: ['O que deu certo', 'desde ontem'], normal: ['Andando bem', 'hoje'], tensa: ['Segurando bem', 'mesmo hoje'] };
  function boasDoClima({ clima, ocorrencias = [], agora, areas = null, conquistas = [], coleta = null, satisfacaoPct = null }) {
    const filtro = naPasta(areas);
    const hoje = inicioDia(agora);
    const resolvidas = ocorrencias.filter((o) => o.status === 'resolvida' && !o.falsoAlarme && (o.resolvidaEm || 0) >= hoje && filtro(o));
    const aCaminho = ocorrencias.filter((o) => aberta(o) && o.equipeId && filtro(o)).length;
    const dias = (t) => Math.max(0, Math.round((hoje - inicioDia(t)) / DIA));
    const quando = (t) => { const k = dias(t); return k === 0 ? 'hoje' : k === 1 ? 'ontem' : `há ${k} d`; };
    const itens = {};
    if (resolvidas.length) itens.resolvidas = { icone: 'circle-check', cor: 'ceu', titulo: `${plural(resolvidas.length, 'resolvida', 'resolvidas')} desde 0h`, texto: `${resolvidas.filter((o) => o.noPrazo).length} no prazo`, quando: 'hoje' };
    if (coleta && !areas && coleta.atrasadas && !coleta.atrasadas.length) itens.coleta = { icone: 'truck', cor: 'menta', titulo: 'Coleta em dia', texto: `${coleta.noPrazoPct}% das rotas no prazo em 30 dias`, quando: 'agora' };
    const cq = conquistas.filter((c) => c.data <= agora && filtro(c)).sort((a, b) => b.data - a.data);
    if (cq[0]) itens.conquista = { icone: 'trophy', cor: 'lima', titulo: cq[0].titulo, texto: cq[0].descricao || '', quando: quando(cq[0].data) };
    if (cq[1]) itens.conquista2 = { icone: 'trophy', cor: 'lavanda', titulo: cq[1].titulo, texto: cq[1].descricao || '', quando: quando(cq[1].data) };
    if (satisfacaoPct != null && !areas) itens.satisfacao = { icone: 'mood-smile', cor: 'lima', titulo: `Satisfação em ${satisfacaoPct}%`, texto: 'pesquisa e avaliações do portal', quando: 'mês' };
    if (aCaminho) itens.equipes = { icone: 'truck-delivery', cor: 'menta', titulo: `${plural(aCaminho, 'equipe', 'equipes')} em campo agora`, texto: 'a caminho ou no local', quando: 'agora' };
    const ORDEM = {
      tranquila: ['coleta', 'conquista', 'resolvidas', 'satisfacao', 'conquista2', 'equipes'],
      normal: ['resolvidas', 'coleta', 'conquista', 'satisfacao', 'equipes', 'conquista2'],
      tensa: ['equipes', 'resolvidas', 'coleta', 'conquista', 'satisfacao', 'conquista2'],
    };
    const [titulo, sub] = TITULO_BOAS[clima] || TITULO_BOAS.normal;
    return { titulo, sub, itens: (ORDEM[clima] || ORDEM.normal).map((k) => itens[k]).filter(Boolean).slice(0, 3) };
  }

  // A frase da Maia no alto do bloco "A Maia vê chegando", pelo clima e pelos sinais de verdade.
  function falaDaMaia(clima, sinais, total) {
    const n = total || sinais.length;
    const s = sinais[0];
    if (!s) return [{ t: 'Nada no horizonte agora.' }];
    if (clima === 'tensa') return [{ t: 'O quadro pode piorar ' }, { t: s.quando, b: true }, { t: `. Agir antes evita o pior${s.impacto && s.impacto.familias ? ` para ${plural(s.impacto.familias, 'família', 'famílias')}` : ''}.` }];
    if (clima === 'tranquila') return [{ t: 'Dia calmo por aqui. Bom momento para adiantar o que vem: vejo ' }, { t: plural(n, 'coisa', 'coisas'), b: true }, { t: ' pela frente.' }];
    return [{ t: 'Dia dentro do esperado. ' }, { t: plural(n, 'coisa', 'coisas'), b: true }, { t: ' para olhar antes.' }];
  }
  // O dia da semana para "comparado a uma terça comum" e "numa terça comum".
  const COMUM_DIA = ['um domingo', 'uma segunda', 'uma terça', 'uma quarta', 'uma quinta', 'uma sexta', 'um sábado'];
  const comparadoA = (t) => `comparado a ${COMUM_DIA[new Date(t).getDay()]} comum`;
  const numDiaComum = (t) => { const d = COMUM_DIA[new Date(t).getDay()]; return `${d.startsWith('um ') ? 'num' : 'numa'} ${d.slice(d.indexOf(' ') + 1)} comum`; };

  GC.inicioV2 = { previsao48h, pontoDaHora, bairrosNaHora, nivelBairroNaHora, situacaoDoNivel, NIVEIS_BAIRRO, semanaDoInicio, numerosDoClima, subDoClima, boasDoClima, falaDaMaia, comumEm, comparadoA, numDiaComum, PASSO_48 };

  // estado: { usuario, modo, cartoes, hoje: { grupos, total } | null, outros, atalhos, agora, temPessoal, manchete }
  GC.criarTelaInicio = function (el, opcoes) {
    const { aoAbrir, aoItem, aoPerguntar, aoMudarTela, aoVoltarPadrao, aoTrocarModo, aoModo = () => {}, aoPainel = null, aoDesenhar = null, aoAntesDeDesenhar = null, aoSinal = () => {} } = opcoes;
    let estado = null;
    let cartoesNestaVisita = false; // "Ver por módulos" no modo Lista (não grava)
    let itensHoje = [];
    let primeiroBotao = true; // uma ação forte por bloco: só o primeiro item tem o botão cheio

    function cartaoHtml(c, comEstado) {
      const num = c.numero == null ? '' : `<p class="in-num"><b>${esc(String(c.numero))}</b> <span>${esc(c.rotulo)}</span></p>`;
      return `<article class="in-cartao in-${c.nivel}" data-modulo="${esc(c.id)}">
        <button type="button" class="in-cartao-alvo" data-abrir="${esc(c.id)}" aria-label="${esc(`${c.nome}: ${c.acao}`)}"></button>
        <div class="in-cartao-topo">
          <h3 class="in-cartao-tit"><span class="in-emoji" aria-hidden="true">${c.emoji}</span> ${esc(c.nome)}</h3>
          ${comEstado ? ESTADO[c.nivel] || '' : ''}
        </div>
        ${num}
        ${graficoHtml(c.grafico)}
        <div class="in-cartao-pe">
          ${c.grafico && c.grafico.tipo === 'partes' ? '' : `<p class="in-frase${c.grafico ? ' in-frase-curta' : ''}">${esc(c.frase)}</p>`}
          <span class="in-acao" aria-hidden="true">${esc(c.acao)}</span>
        </div>
      </article>`;
    }

    function itemHtml(it) {
      const i = itensHoje.push(it) - 1;
      const forte = primeiroBotao; primeiroBotao = false;
      const ic = ICONE_DECISAO[it.tipo];
      return `<li class="in-item in-u-${esc(it.urgencia || 'hoje')}${ic ? ' in-item-com-ic' : ''}">
        ${ic ? `<span class="in-item-ic" aria-hidden="true"><i class="ti ti-${ic}"></i></span>` : ''}
        <div class="in-item-txt">
          <span class="in-item-rot">${esc(it.rotulo || '')}${it.texto && ic ? ` · ${esc(it.texto)}` : ''}</span>
          <b class="in-item-tit">${esc(it.titulo || '')}</b>
          ${it.texto && !ic ? `<span class="in-item-det">${esc(it.texto)}</span>` : ''}
        </div>
        <button type="button" class="in-item-btn${forte ? '' : ' in-item-btn-sec'}" data-item="${i}">${esc(it.acao || 'Abrir')}</button>
      </li>`;
    }

    // Uma decisão como no protótipo da v2: a bolinha da urgência, o título com o porquê embaixo e a seta num círculo.
    const COR_DECISAO = { agora: 'alta', hoje: 'media' };
    function decisaoHtml(it) {
      const i = itensHoje.push(it) - 1;
      const sub = [it.rotulo, it.texto].filter(Boolean).join(' · ');
      return `<li class="in-dec">
        <span class="in-dec-bol in-dec-${COR_DECISAO[it.urgencia] || 'baixa'}" aria-hidden="true"></span>
        <div class="in-dec-txt"><b>${esc(it.titulo || '')}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
        <button type="button" class="btn-circ in-dec-ir" data-item="${i}" aria-label="${esc(`${it.acao || 'Abrir'}: ${it.titulo || ''}`)}"><i class="ti ti-arrow-up-right" aria-hidden="true"></i></button>
      </li>`;
    }

    // "Esperam a sua decisão" (visão da cidade, js/modulos.js): um bloco com a lista, não um cartão.
    // Mostra as cinco primeiras (as de prazo antes); "Ver todas" abre o resto nesta visita.
    const MAX_DECISOES = 4;
    let decisoesTodas = false;
    // "Ouvir o resumo": a fala do navegador pela GC.falaMaia (js/voz.js), só com a permissão maia.voz.
    let falando = false;
    const podeOuvir = () => !!(GC.falaMaia && GC.falaMaia.suportada && GC.textoResumoFalado && (!GC.pode || GC.pode('maia.voz', null)));
    // Devolve o foco ao botão redesenhado, só se ele não foi para outro lugar no meio da fala.
    const focarOuvir = () => { const b = el.querySelector('[data-ouvir]'); const a = document.activeElement; if (b && (!a || a === document.body || el.contains(a))) b.focus(); };
    function decisoesHtml(c) {
      const itens = c.itens || [];
      if (!itens.length) {
        return `<section class="in-decisoes in-decisoes-vazio" id="in-decisoes" tabindex="-1" aria-labelledby="in-dec-tit">
          <h3 id="in-dec-tit" class="in-sec-tit">Esperam a sua decisão</h3>
          <p class="in-hoje-nada"><i class="ti ti-circle-check" aria-hidden="true"></i> Nada esperando a sua decisão agora.</p>
        </section>`;
      }
      const vis = decisoesTodas ? itens : itens.slice(0, MAX_DECISOES);
      return `<section class="in-decisoes in-${esc(c.nivel)}" id="in-decisoes" tabindex="-1" aria-labelledby="in-dec-tit">
        <header>
          <h3 id="in-dec-tit" class="in-sec-tit">Esperam a sua decisão <span class="in-sec-n">${itens.length}</span></h3>
          <p class="in-sec-frase">${esc(c.frase)}</p>
        </header>
        <ol class="in-dec-lista">${vis.map(decisaoHtml).join('')}</ol>
        ${itens.length > MAX_DECISOES ? `<button type="button" class="in-dec-mais" data-dec-todas aria-expanded="${decisoesTodas}">${decisoesTodas ? 'Mostrar só as primeiras' : `Ver todas (${itens.length})`}</button>` : ''}
      </section>`;
    }

    function listaHtml(hoje) {
      if (!hoje || !hoje.grupos.length) {
        return `<section class="in-hoje in-hoje-vazio" aria-label="O que fazer hoje"><p class="in-hoje-nada"><i class="ti ti-circle-check" aria-hidden="true"></i> Nada pedindo você agora.</p></section>`;
      }
      return `<section class="in-hoje" aria-label="O que fazer hoje">${hoje.grupos.map((g) => `
        <h3 class="in-hoje-grupo in-g-${esc(g.id)}">${esc(g.nome)} <span class="in-hoje-n">${g.itens.length}</span></h3>
        <ol class="in-hoje-lista">${g.itens.map(itemHtml).join('')}</ol>`).join('')}
        ${hoje.total > itensHoje.length ? `<p class="in-hoje-mais">Mostrando ${itensHoje.length} de ${hoje.total}. O resto está em cada tela.</p>` : ''}
      </section>`;
    }

    function todasHtml(itens, aberta) {
      if (!itens.length) return '';
      const lista = `<ul class="in-todas-lista">${itens.map((m) => `<li><button type="button" class="in-todas-item" data-abrir="${esc(m.id)}"><span aria-hidden="true">${m.emoji}</span> ${esc(m.nome)}</button></li>`).join('')}</ul>`;
      // No modo Lista é o caminho para os módulos: fica aberta. Nos cartões, o menu já tem as funções: recolhida.
      return aberta
        ? `<section class="in-todas" aria-labelledby="in-todas-tit"><h3 id="in-todas-tit" class="in-sec-tit">Todas as funções</h3>${lista}</section>`
        : `<details class="in-todas in-todas-recolhida"><summary>Todas as funções (${itens.length})</summary>${lista}</details>`;
    }

    function capaHtml({ lista, primeiro, agora, hoje, atalhos }) {
      const ola = `${saudacao(agora)}${primeiro ? `, ${esc(primeiro)}` : ''}`;
      const m = estado.manchete && !lista ? estado.manchete : null;
      const totalHoje = lista && hoje && hoje.total ? hoje.total : 0;
      // O título é a notícia do dia: a manchete (cartões), o que pede a pessoa (lista) ou, sem nada, a saudação.
      const titulo = m ? comNumeros(m.texto)
        : totalHoje ? comNumeros(`${totalHoje} ${totalHoje === 1 ? 'coisa pede' : 'coisas pedem'} você hoje`)
          : `${ola}.`;
      const comOla = !!(m || totalHoje);
      const sub = m && m.sub ? m.sub : '';
      const botoes = [
        podeOuvir() && !lista ? `<button type="button" class="in-capa-btn in-ouvir" data-ouvir aria-pressed="${falando}">${falando ? '<i class="ti ti-player-stop" aria-hidden="true"></i> Parar' : '<i class="ti ti-volume" aria-hidden="true"></i> Ouvir o resumo'}</button>` : '',
        estado.modo === 'lista' ? `<button type="button" class="in-capa-btn" data-alternar>${cartoesNestaVisita ? '<i class="ti ti-list-check" aria-hidden="true"></i> Voltar à lista' : '<i class="ti ti-layout-grid" aria-hidden="true"></i> Ver por módulos'}</button>` : '',
      ].join('');
      return `<header class="in-capa">
        ${curvas()}
        <div class="in-capa-linha">
          <p class="in-capa-meta">${comOla ? `<span>${ola}</span>` : ''}<span>${esc(hojeEmPalavras(agora))}</span><span class="in-ao-vivo">Ao vivo</span></p>
          ${botoes ? `<div class="in-capa-botoes">${botoes}</div>` : ''}
        </div>
        <h2 class="in-manchete">${titulo}</h2>
        ${sub ? `<p class="in-capa-sub">${esc(sub)}.</p>` : ''}
        ${atalhos.length ? `<form class="in-maia" data-maia-form>
          <label for="in-maia-pergunta" class="in-maia-rot">Pergunte à Maia</label>
          <div class="in-maia-campo">
            <span class="maia-rosto in-maia-rosto" aria-hidden="true"></span>
            <input type="text" id="in-maia-pergunta" name="pergunta" placeholder="Ex.: o que resolvo primeiro hoje?" autocomplete="off">
            <button type="submit" class="in-maia-enviar" aria-label="Perguntar à Maia"><i class="ti ti-send" aria-hidden="true"></i></button>
          </div>
          <p class="in-maia-sug"><span>Sugestões:</span>${atalhos.map((a, i) => `<button type="button" class="in-maia-btn" data-atalho="${i}">${esc(a.nome)}</button>`).join('')}</p>
        </form>` : ''}
      </header>`;
    }

    // ---- Nova base (modo Cartões, docs/propostas/inicio-base-v2.html): o Início em blocos numa tela só ----
    // Topo baixo (saudação, "Pergunte à Maia" como barra de comando e o botão Alertas) e três colunas:
    // a manchete e os cartões que pedem atenção; as decisões e a agenda; o mapa como cartão e o que está em dia.
    // A faixa "Modos e visualizações" saiu: o mapa abre pelo cartão dele; Telão, Linha do tempo e Ronda, pelo
    // lançador "Todas as funções" (js/lancador.js); a Ronda também pela manchete.
    function botaoOuvir() {
      if (!podeOuvir()) return '';
      return `<button type="button" class="in-topo-btn in-ouvir" data-ouvir aria-pressed="${falando}" aria-label="${falando ? 'Parar o resumo falado' : 'Ouvir o resumo do dia'}"><i class="ti ti-${falando ? 'player-stop' : 'volume'}" aria-hidden="true"></i></button>`;
    }
    // Notificações (o sino do topo): o que chegou sozinho, as falas das secretarias e as observações da Maia (a aba
    // Atividade da Maia, js/chat.js). Não são os alertas: esses moram na Central (Alertas, no trilho).
    let notificacoes = 0;
    // O botão da Maia, colado à barra dela: as Plêiades na cor da Maia (não um sino, que lia como alerta) e o número
    // das novidades da aba Atividade.
    const rotuloSino = (n) => (n ? `Abrir a Maia: ${n} ${n === 1 ? 'novidade' : 'novidades'} na atividade` : 'Abrir a Maia');
    function sinoHtml() {
      const n = notificacoes;
      return `<button type="button" class="btn-circ in-sino in-maia-abrir${n ? ' tem' : ''}" data-notificacoes aria-label="${rotuloSino(n)}"><i class="ic-maia" aria-hidden="true"></i><span class="in-sino-n" aria-hidden="true"${n ? '' : ' hidden'}>${n > 99 ? '99+' : n}</span></button>`;
    }
    function marcarSino() {
      const b = el.querySelector('[data-notificacoes]');
      if (!b) return;
      const n = notificacoes;
      b.classList.toggle('tem', n > 0);
      b.setAttribute('aria-label', rotuloSino(n));
      const s = b.querySelector('.in-sino-n');
      s.textContent = n > 99 ? '99+' : String(n);
      s.hidden = !n;
    }
    const lerNotificacoes = (e) => { if (e && e.notificacoes) notificacoes = e.notificacoes.n || 0; };
    document.addEventListener('gc:notificacoes', (ev) => { notificacoes = (ev.detail && ev.detail.n) || 0; marcarSino(); });

    // Topo da v2 (com a grade): à esquerda, a arrumação do Início (visualização, fichas, Personalizar); à direita, a
    // barra "Pergunte à Maia ou busque uma função", com o botão que abre o painel dela colado.
    // A barra é a cara do painel de comando (Ctrl K, js/busca.js): o clique abre o painel sobre ela
    // ([data-abrir-comando] e [data-comando-ancora]), que acha funções, lugares e ações e leva o texto à Maia.
    // Com a conversa aberta, a barra recolhe e o painel da Maia desce dela (vigiarConversa, abaixo).
    // A saudação desceu para o bloco "Saudação e clima" (destaqueHtml), que leva a data e a hora.
    const ATALHO_COMANDO = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘K' : 'Ctrl K';
    function topoV2Html({ atalhos, barra = '' }) {
      return `<header class="in-topo-v2 in-bloco" style="--i:0">
        <div class="in-topo-esq">${barra}</div>
        <div class="in-topo-dir in-maia-grupo">
        ${atalhos.length ? `<button type="button" class="in-busca-v2 in-comando-barra" data-abrir-comando data-comando-ancora aria-haspopup="dialog" aria-keyshortcuts="Control+K">
          <span class="in-maia-campo">
            <i class="ic-maia in-busca-maia" aria-hidden="true"></i>
            <span class="in-comando-txt">Pergunte à Maia ou busque uma função</span>
            <kbd class="in-comando-kbd" aria-hidden="true">${ATALHO_COMANDO}</kbd>
            <span class="in-maia-enviar btn-circ escuro" aria-hidden="true"><i class="ti ti-arrow-up-right"></i></span>
          </span>
        </button>` : ''}
          ${estado.notificacoes ? sinoHtml() : ''}
        </div>
      </header>`;
    }
    function topoHtml({ primeiro, agora, atalhos }) {
      const nDec = (estado.cartoes.find((c) => c.id === 'decisoes') || { itens: [] }).itens || [];
      const linha = nDec.length ? `<b>${nDec.length} ${nDec.length === 1 ? 'decisão espera' : 'decisões esperam'} você</b>` : '';
      const n = estado.alertas || 0;
      return `<header class="in-topo in-bloco" style="--i:0">
        <div class="in-ola">
          <h2 class="in-ola-tit">${saudacao(agora)}${primeiro ? `, ${esc(primeiro)}` : ''}</h2>
          <p class="in-ola-sub">${esc(hojeEmPalavras(agora))}${linha ? ` · ${linha}` : ''}</p>
        </div>
        ${atalhos.length ? `<form class="in-maia in-comando" data-maia-form>
          <label for="in-maia-pergunta" class="so-leitor">Pergunte à Maia</label>
          <div class="in-maia-campo">
            <span class="maia-rosto in-maia-rosto" aria-hidden="true"></span>
            <input type="text" id="in-maia-pergunta" name="pergunta" placeholder="Pergunte à Maia: o que resolvo primeiro hoje?" autocomplete="off">
            <button type="submit" class="in-maia-enviar" aria-label="Perguntar à Maia"><i class="ti ti-send" aria-hidden="true"></i></button>
          </div>
          <p class="in-maia-sug"><span>Sugestões:</span>${atalhos.map((a, i) => `<button type="button" class="in-maia-btn" data-atalho="${i}">${esc(a.nome)}</button>`).join('')}</p>
        </form>` : '<span></span>'}
        <div class="in-topo-acoes">
          ${botaoOuvir()}
          ${estado.mostrarAlertas ? `<button type="button" class="in-topo-btn in-topo-alertas" data-modo="alertas" aria-label="Abrir os alertas${n ? `: ${n} ${n === 1 ? 'precisa' : 'precisam'} de você` : ''}"><i class="ti ti-bell" aria-hidden="true"></i><span class="in-topo-rot">Alertas</span>${n ? `<span class="in-topo-n">${n}</span>` : ''}</button>` : ''}
        </div>
      </header>`;
    }
    // A manchete, mais baixa: a notícia do dia e o que fazer com ela (Ronda e alertas).
    function manchetePainelHtml() {
      const m = estado.manchete;
      const hub = estado.hub;
      const n = estado.alertas || 0;
      const botoes = [
        hub && hub.ronda && n ? '<button type="button" class="in-capa-btn in-capa-btn-forte" data-modo="ronda"><i class="ti ti-route" aria-hidden="true"></i> Começar a Ronda</button>' : '',
        estado.mostrarAlertas && n ? `<button type="button" class="in-capa-btn" data-modo="alertas">Ver ${n === 1 ? 'o alerta' : `os ${n} alertas`}</button>` : '',
      ].join('');
      return `<section class="in-capa in-capa-base in-bloco" style="--i:1" aria-labelledby="in-man-tit">
        ${curvas()}
        <p class="in-capa-meta"><span class="in-ao-vivo">Ao vivo</span></p>
        <h3 class="in-manchete" id="in-man-tit">${m ? comNumeros(m.texto) : 'Nada fora do normal agora.'}</h3>
        ${m && m.sub ? `<p class="in-capa-sub">${esc(m.sub)}.</p>` : ''}
        ${botoes ? `<div class="in-capa-botoes">${botoes}</div>` : ''}
      </section>`;
    }

    // Situação do bairro no cartão do mapa: urgência alta aberta, muitas abertas, alguma aberta ou em dia.
    const SITUACAO_BAIRRO = {
      critica: 'urgência alta aberta', alta: 'muitas abertas', media: 'algumas abertas', ok: 'poucas ou nenhuma',
    };
    // O nível é relativo (GC.calorBairros: 1 a 4 pelo peso do bairro mais carregado): o nível 1 conta como em dia no desenho.
    const situacaoBairro = (b) => (b.criticas ? 'critica' : b.nivel >= 3 ? 'alta' : b.nivel === 2 ? 'media' : 'ok');
    // Os bairros desenhados pelos contornos de verdade (b.poligono, [lng, lat]), sem o MapLibre: um SVG leve.
    function svgBairros(bairros) {
      const pts = bairros.flatMap((b) => b.poligono || []);
      if (!pts.length) return '';
      const lat0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const kx = Math.cos((lat0 * Math.PI) / 180);
      const xs = pts.map((p) => p[0] * kx); const ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
      const W = 320; const pad = 6;
      const esc1 = (W - 2 * pad) / Math.max(1e-9, x1 - x0);
      const H = Math.round((y1 - y0) * esc1 + 2 * pad);
      const xy = (p) => `${(pad + (p[0] * kx - x0) * esc1).toFixed(1)},${(pad + (y1 - p[1]) * esc1).toFixed(1)}`;
      return `<svg viewBox="0 0 ${W} ${H}" class="in-mapa-svg" aria-hidden="true" focusable="false">${bairros.map((b, i) => `<polygon class="in-b in-b-${situacaoBairro(b)}" style="--k:${i}" data-bairro="${esc(b.id)}" points="${(b.poligono || []).map(xy).join(' ')}"><title>${esc(b.nome)}: ${esc(SITUACAO_BAIRRO[situacaoBairro(b)])}</title></polygon>`).join('')}</svg>`;
    }
    function mapaHtml() {
      const hub = estado.hub; const m = estado.mapa;
      if (!hub || !m) return '';
      const ordem = m.bairros.filter((b) => b.n).sort((a, b) => b.criticas - a.criticas || b.peso - a.peso || a.nome.localeCompare(b.nome)).slice(0, 4);
      const descricao = ordem.length
        ? `Bairros que pedem atenção: ${ordem.map((b) => `${b.nome}, ${b.criticas ? `${b.criticas} de urgência alta` : `${b.n} ${b.n === 1 ? 'aberta' : 'abertas'}`}`).join('; ')}.`
        : 'Nenhum bairro com ocorrência aberta.';
      // O seletor de visualização saiu daqui: fica na barra da grade (barraPainelHtml) e escolhe o Início inteiro.
      const vistas = '';
      return `<section class="in-bloco in-cartao-base in-mapa" style="--i:3" aria-labelledby="in-mapa-tit">
        <header class="in-bloco-cab">
          <span class="in-placa" aria-hidden="true"><i class="ti ti-map-2"></i></span>
          <h3 id="in-mapa-tit" class="in-bloco-tit">Mapa</h3>
          <span class="in-bloco-n">${m.abertas} ${m.abertas === 1 ? 'aberta' : 'abertas'}</span>
        </header>
        <div class="in-mapa-ctl">
          ${vistas}
          <button type="button" class="in-btn in-btn-forte" data-modo="mapa" aria-label="Abrir o mapa em tela cheia"><i class="ti ti-arrows-maximize" aria-hidden="true"></i> Abrir</button>
        </div>
        <div class="in-mapa-fig" role="img" aria-label="${esc(descricao)}">${svgBairros(m.bairros)}</div>
        <ul class="in-mapa-leg" aria-hidden="true">${['critica', 'alta', 'media', 'ok'].map((k) => `<li><span class="in-ponto in-b-${k}"></span>${esc(SITUACAO_BAIRRO[k])}</li>`).join('')}</ul>
        ${ordem.length ? `<ul class="in-bairros" aria-label="Bairros que pedem atenção">${ordem.map((b) => `<li><button type="button" class="in-bairro" data-bairro="${esc(b.id)}">
          <span class="in-ponto in-b-${situacaoBairro(b)}" aria-hidden="true"></span><span class="in-bairro-nome">${esc(b.nome)}</span>
          <span class="in-bairro-q">${b.criticas ? `${b.criticas} de urgência alta` : `${b.n} ${b.n === 1 ? 'aberta' : 'abertas'}`}</span></button></li>`).join('')}</ul>` : '<p class="in-bloco-nada"><i class="ti ti-circle-check" aria-hidden="true"></i> Nenhum bairro com ocorrência aberta.</p>'}
      </section>`;
    }

    // Agenda: os próximos cinco dias (GC.gestao.agenda, a mesma do widget Agenda), um dia por vez.
    const TIPO_AGENDA = { reuniao: 'Reunião', audiencia: 'Audiência', evento: 'Evento', prazo: 'Prazo', contrato: 'Contrato', obra: 'Obra', entrega: 'Entrega', inauguracao: 'Inauguração', visita: 'Visita' };
    const SEM_HORA = ['contrato', 'obra', 'entrega', 'prazo'];
    const ICONE_AGENDA = { contrato: 'file-certificate', obra: 'crane', entrega: 'package', prazo: 'alarm' };
    let diaAgenda = 0;
    function agendaHtml() {
      const itens = estado.agenda;
      if (!itens) return '';
      const base = new Date(estado.agora); base.setHours(0, 0, 0, 0);
      const dias = Array.from({ length: 5 }, (_, k) => { const d = new Date(base); d.setDate(d.getDate() + k); return d; });
      const doDia = (k) => itens.filter((x) => x.emDias === k);
      const sem = (d) => d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
      const lista = doDia(diaAgenda);
      const proximo = !lista.length ? itens.find((x) => x.emDias > diaAgenda) : null;
      return `<section class="in-bloco in-cartao-base in-agenda" style="--i:4" aria-labelledby="in-age-tit">
        <header class="in-bloco-cab">
          <span class="in-placa" aria-hidden="true"><i class="ti ti-calendar-event"></i></span>
          <h3 id="in-age-tit" class="in-bloco-tit">Agenda</h3>
        </header>
        <div class="in-dias" role="group" aria-label="Dia da agenda">${dias.map((d, k) => `<button type="button" class="in-dia" data-dia="${k}" aria-pressed="${k === diaAgenda}" aria-label="${esc(d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))}${doDia(k).length ? `: ${doDia(k).length} na agenda` : ''}">
          <span>${esc(sem(d))}</span><b>${String(d.getDate()).padStart(2, '0')}</b><i class="${doDia(k).length ? 'tem' : ''}"></i></button>`).join('')}</div>
        ${lista.length ? `<ol class="in-eventos">${lista.slice(0, 4).map((x) => `<li class="in-evento">
            ${SEM_HORA.includes(x.tipo) ? `<span class="in-evento-ic" aria-hidden="true"><i class="ti ti-${ICONE_AGENDA[x.tipo]}"></i></span>` : `<time>${new Date(x.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>`}
            <div><b>${esc(x.titulo)}</b><small>${esc([TIPO_AGENDA[x.tipo], x.local].filter(Boolean).join(' · '))}</small></div></li>`).join('')}</ol>
            ${lista.length > 4 ? `<p class="in-bloco-mais">e mais ${lista.length - 4} neste dia.</p>` : ''}`
          : `<p class="in-bloco-nada in-bloco-nada-neutro">Nada marcado${proximo ? `. Próximo: ${esc(proximo.titulo)}, ${proximo.emDias === 1 ? 'amanhã' : `em ${proximo.emDias} dias`}.` : ' nos próximos dias.'}</p>`}
      </section>`;
    }

    // Linha do tempo: o dia em miniatura (a mesma curva da tela #/tempo, js/tempo-cidade.js) e três fatos. É a porta
    // da tela: o cartão inteiro abre a Linha do tempo (e, com a transição de tela, vira o bloco de cima dela).
    function tempoHtml() {
      const t = estado.tempo;
      if (!t || !t.serie.length) return '';
      const max = Math.max(4, ...t.serie.map((p) => p.n)) * 1.12;
      const x = (v) => ((v - t.de) / (t.ate - t.de)) * 1000;
      const y = (n) => 196 - (n / max) * 176;
      const linha = `M${t.serie.map((p) => `${x(p.t).toFixed(1)},${y(p.n).toFixed(1)}`).join(' L')}`;
      const xFim = x(t.agora).toFixed(1);
      const perto = (tt) => t.serie.reduce((a, b) => (Math.abs(b.t - tt) < Math.abs(a.t - tt) ? b : a));
      const marcos = t.marcos.map((m) => `<span class="in-tempo-marco ${m.tipo}" style="left:${(x(m.t) / 10).toFixed(2)}%;top:${(y(perto(m.t).n) / 2).toFixed(1)}%"></span>`).join('');
      const hora = (v) => GC.rotuloHora(v);
      const m = t.mudanca;
      const fatos = [
        [`${t.pico.n} às ${hora(t.pico.t)}`, 'pico do dia'],
        m ? [m.delta === 0 ? 'igual' : `${m.delta > 0 ? '+' : '−'}${Math.abs(m.delta)}`, `desde as ${hora(m.antes)}${m.subiu ? ` · mais no ${m.subiu.nome}` : ''}`] : null,
        [String(t.criticasHoje), `${t.criticasHoje === 1 ? 'abriu' : 'abriram'} com urgência ${GC.nomeUrgencia('critica').toLowerCase()}`],
      ].filter(Boolean);
      return `<section class="in-bloco in-cartao-base in-tempo" style="--i:3" aria-labelledby="in-tempo-tit" data-tempo-cartao>
        <header class="in-bloco-cab">
          <span class="in-placa" aria-hidden="true"><i class="ti ti-history"></i></span>
          <h3 id="in-tempo-tit" class="in-bloco-tit">Linha do tempo</h3>
          <span class="in-bloco-n">Hoje até ${esc(hora(t.agora))}</span>
        </header>
        <div class="in-tempo-fig" role="img" aria-label="${esc(`Alertas abertos hoje, de 00h até agora: pico de ${t.pico.n} às ${hora(t.pico.t)}; agora, ${t.abertas}.`)}">
          <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <defs><linearGradient id="in-tempo-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--secundaria)" stop-opacity=".28"/><stop offset="1" stop-color="var(--secundaria)" stop-opacity="0"/></linearGradient></defs>
            <g class="in-tempo-grade">${[6, 12, 18].map((h) => `<line x1="${(h / 24) * 1000}" x2="${(h / 24) * 1000}" y1="0" y2="200"/>`).join('')}</g>
            <rect class="in-tempo-futuro" x="${xFim}" y="0" width="${Math.max(0, 1000 - xFim)}" height="200"/>
            <path class="in-tempo-cheio" d="${linha} L${xFim},200 L0,200 Z"/><path class="in-tempo-linha" pathLength="1" d="${linha}"/>
          </svg>${marcos}
        </div>
        <div class="in-tempo-eixo" aria-hidden="true"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div>
        <ul class="in-tempo-fatos">${fatos.map(([b, s0]) => `<li><b>${esc(b)}</b><span>${esc(s0)}</span></li>`).join('')}</ul>
        <div class="in-tempo-acoes">
          <a class="in-btn in-btn-forte" href="#/tempo/acompanhar" data-tempo-abrir><i class="ti ti-history" aria-hidden="true"></i> Abrir a linha do tempo</a>
          <a class="in-btn" href="#/tempo/tocar"><i class="ti ti-player-play" aria-hidden="true"></i> O dia em 20 segundos</a>
          <a class="in-btn" href="#/tempo"><i class="ti ti-arrows-diff" aria-hidden="true"></i> Comparar</a>
        </div>
      </section>`;
    }

    // O que está em dia: um cartão pequeno com uma linha por módulo (antes, a linha "Em dia" do pé).
    function emDiaCartaoHtml(lista) {
      if (!lista.length) return '';
      return `<section class="in-bloco in-cartao-base in-emdia-cartao" style="--i:5" aria-labelledby="in-emdia-tit">
        <header class="in-bloco-cab">
          <span class="in-placa in-placa-ok" aria-hidden="true"><i class="ti ti-circle-check"></i></span>
          <h3 id="in-emdia-tit" class="in-bloco-tit">Em dia</h3>
        </header>
        <ul class="in-emdia-lista">${lista.map((c) => `<li><button type="button" class="in-emdia-linha" data-abrir="${esc(c.id)}"><b>${esc(c.nome)}</b><span>${esc(GC.linhaEmDia(c))}</span></button></li>`).join('')}</ul>
      </section>`;
    }

    // ==== Identidade v2: os blocos novos (docs/propostas/identidade-v2.html) ====
    // v2: o retrato do momento, montado uma vez por desenho em dadosV2() (clima, Pulso, números, previsão, semana).
    let v2 = null;
    // Entrada (e troca de clima): os números contam e as letras entram só nesta janela; depois, redesenhar não
    // recomeça nada (a grade se redesenha a cada passo da cidade).
    let animando = false;
    const comMovimento = () => animando && (!GC.efeitos || GC.efeitos.ativos());
    // Cada número lembra o valor que mostrou por último (pela chave): na troca de clima ele conta do anterior até o
    // novo (data-contar-de, js/pecas-v2.js); na entrada (mostrar), a memória zera e tudo conta do 0.
    let ultimos = {};
    const contar = (v, casas = 0, chave = null) => {
      if (typeof v !== 'number') return '';
      const de = chave != null ? ultimos[chave] : undefined;
      if (chave != null) ultimos[chave] = v;
      if (!comMovimento()) return '';
      return ` data-contar="${casas ? v.toFixed(casas) : v}"${typeof de === 'number' ? ` data-contar-de="${casas ? de.toFixed(casas) : de}"` : ''}`;
    };
    const fmtNum = (v, casas = 0) => (typeof v === 'number' ? v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) : String(v));
    const pedacos = (lista) => lista.map((p) => (p.b ? `<b>${esc(p.t)}</b>` : esc(p.t))).join('');
    // Cache da previsão e da semana: só refaz quando muda o quarto de hora ou o número de abertas.
    let cacheV2 = { chave: '', prev: null, semana: null };

    function dadosV2() {
      const st = GC.storeAtual || null;
      const agora = estado.agora;
      const areas = GC.areasDoPerfil ? GC.areasDoPerfil(GC.perfil) : null;
      const clima = GC.climaCidade ? GC.climaCidade.atual() : 'normal';
      const ocorrencias = st && st.todas ? st.todas() : [];
      let medida = GC.climaCidade ? GC.climaCidade.medida() : null;
      if (!medida && GC.medirPulso && st) {
        try { const m = GC.medirPulso({ data: GC.data, ocorrencias, base: GC.data.ocorrencias, agora }); medida = Object.assign({ climaAtual: clima }, m); } catch (e) { medida = null; }
      }
      const dec = estado.cartoes.find((c) => c.id === 'decisoes');
      let noPrazoPct = null;
      try { if (st && st.desempenho) noPrazoPct = st.desempenho(null, areas || undefined).resumo.noPrazoPct; } catch (e) { noPrazoPct = null; }
      let equipes = null;
      if (st && GC.situacaoEquipes && GC.data && GC.data.areas) {
        try {
          const lista = GC.data.areas.filter((a) => !areas || areas.includes(a.id)).flatMap((a) => GC.situacaoEquipes(st, a.id));
          equipes = { livres: lista.filter((e) => e.situacao === 'livre').length, total: lista.length };
        } catch (e) { equipes = null; }
      }
      const sinais = estado.sinais || [];
      const numeros = numerosDoClima({
        clima, ocorrencias, agora, areas, medida, decisoes: dec ? (dec.itens || []).length : null,
        noPrazoPct, metaPct: GC.metaNoPrazo ? GC.metaNoPrazo() : 85,
        satisfacaoPct: GC.data && GC.data.indicadoresBase ? GC.data.indicadoresBase.satisfacaoPct : null, equipes,
      });
      const chave = [Math.floor(agora / (15 * MIN)), ocorrencias.filter(aberta).length, (areas || []).join(), sinais.map((s) => s.id).join()].join('|');
      if (cacheV2.chave !== chave) {
        let prev = null; let semana = null;
        try { prev = previsao48h({ data: GC.data, ocorrencias, sinais: (app2Sinais() || sinais), agora, areas }); } catch (e) { prev = null; }
        try { semana = semanaDoInicio({ data: GC.data, ocorrencias, agora, areas }); } catch (e) { semana = null; }
        cacheV2 = { chave, prev, semana };
      }
      let coleta = null;
      try { coleta = GC.coleta && GC.coleta.resumo ? GC.coleta.resumo() : null; } catch (e) { coleta = null; }
      const boas = boasDoClima({ clima, ocorrencias, agora, areas, conquistas: (GC.data && GC.data.conquistas) || [], coleta, satisfacaoPct: GC.data && GC.data.indicadoresBase ? GC.data.indicadoresBase.satisfacaoPct : null });
      return { st, agora, areas, clima, medida, numeros, prev: cacheV2.prev, semana: cacheV2.semana, boas, decisoes: dec ? (dec.itens || []).length : 0, sinais, forcado: !!(GC.climaCidade && GC.climaCidade.forcado && GC.climaCidade.forcado()) };
    }
    // Todos os sinais (não só os três do bloco) entram na previsão: a lista da doca, a mesma do Início.
    const app2Sinais = () => (opcoes.sinaisTodos ? opcoes.sinaisTodos() : null);

    // A manchete do clima letra a letra (o destaque na cor do clima, --clima-texto). Sem movimento, texto simples.
    function mancheteClima(frase) {
      const i = frase.indexOf('está ');
      const antes = i >= 0 ? frase.slice(0, i + 5) : '';
      const destaque = i >= 0 ? frase.slice(i + 5) : frase;
      if (!comMovimento()) return `${esc(antes)}<span class="in-clima-pal">${esc(destaque)}</span>`;
      let k = 0;
      const letras = (txt) => txt.split(/(\s+)/).filter(Boolean).map((p) => (/^\s+$/.test(p) ? ' '
        : `<span class="in-pal">${[...p].map((c) => `<span class="in-lt" style="--l:${k++}">${esc(c)}</span>`).join('')}</span>`)).join('');
      return `<span aria-hidden="true">${letras(antes)}<span class="in-clima-pal">${letras(destaque)}</span></span>`;
    }

    // 1 · Data e clima: "Terça, 1 de dezembro · 9h41", a manchete pela frase do clima e a ação do momento.
    const dataHeroi = (agora) => {
      const d = new Date(agora);
      const dia = d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/-feira$/, '');
      return `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}`;
    };
    const salaDeCrise = () => (typeof document !== 'undefined' ? document.querySelector('.menu .menu-item.menu-crise') : null);
    function destaqueHtml() {
      const c = (GC.CLIMAS || []).find((x) => x.id === v2.clima) || { frase: 'A cidade está como sempre.' };
      const hora = new Date(v2.agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
      const sinal = (v2.sinais || [])[0];
      // Quem não abre os alertas (a assessoria) vê só a frase do clima, sem os números das ocorrências.
      const sub = estado.mostrarAlertas ? subDoClima({ clima: v2.clima, numeros: v2.numeros, medida: v2.medida, decisoes: v2.decisoes, sinal, cidade: !v2.areas }) : [];
      const hub = estado.hub; const n = estado.alertas || 0;
      const prevOk = !!v2.prev && !!estado.painel; // o bloco das 48 horas só existe na grade
      const B = {
        ouvir: podeOuvir() ? { id: 'ouvir', rot: falando ? 'Parar' : 'Ouvir o dia em 20 s' } : null,
        // Na tensão com gabinete em crise (a sala está no trilho do menu, js/dashboard.js), o atalho é a sala.
        gabinete: salaDeCrise() ? { id: 'gabinete', rot: 'Abrir o gabinete' } : null,
        previsao: prevOk ? { id: 'previsao', rot: 'Ver o que vem por aí' } : null,
        decisoes: v2.decisoes ? { id: 'decisoes', rot: `Ver ${v2.decisoes === 1 ? 'a decisão' : `as ${v2.decisoes} decisões`}` } : null,
        ronda: hub && hub.ronda && n ? { id: 'ronda', rot: 'Começar a Ronda' } : null,
        alertas: estado.mostrarAlertas && n ? { id: 'alertas', rot: `Ver ${n === 1 ? 'o alerta' : `os ${n} alertas`}` } : null,
      };
      const ORDEM = { tranquila: ['ouvir', 'previsao', 'decisoes'], normal: ['decisoes', 'previsao', 'ouvir'], tensa: ['ronda', B.gabinete ? 'gabinete' : 'alertas', 'previsao'] };
      const botoes = (ORDEM[v2.clima] || ORDEM.normal).map((k) => B[k]).filter(Boolean).slice(0, 2);
      const frase = c.frase;
      // Com uma visualização temática, a saudação diz qual é (as prontas têm o próprio Início, js/widgets-inicio.js).
      const vista = hub && hub.vistas && hub.vistaAtual && hub.vistaAtual !== 'cidade' ? hub.vistas.find((x) => x.id === hub.vistaAtual) : null;
      return `<section class="in-bloco in-heroi" style="--i:0" aria-labelledby="in-heroi-tit">
        <p class="in-heroi-ola"><span class="ponto-vivo" aria-hidden="true"></span><time datetime="${new Date(v2.agora).toISOString()}">${esc(dataHeroi(v2.agora))} · ${esc(hora)}</time>${vista ? ` <span class="in-heroi-vista">· Vendo ${esc(vista.nome)}</span>` : ''}</p>
        <h2 class="in-heroi-tit" id="in-heroi-tit" aria-label="${esc(frase)}">${mancheteClima(frase)}</h2>
        ${sub.length ? `<p class="in-heroi-sub">${pedacos(sub)}</p>` : ''}
        ${botoes.length ? `<div class="in-heroi-acoes">${botoes.map((b, i) => (i === 0
          ? `<button type="button" class="btn-primario btn-seta in-magnetico" data-heroi="${b.id}"${b.id === 'ouvir' ? ` aria-pressed="${falando}"` : ''}>${esc(b.rot)}<span class="seta" aria-hidden="true"><i class="ti ti-arrow-up-right"></i></span></button>`
          : `<button type="button" class="btn-sec in-btn-leve in-magnetico" data-heroi="${b.id}">${esc(b.rot)}</button>`)).join('')}</div>` : ''}
      </section>`;
    }

    // 2 · Pulso da cidade: arco em 22 segmentos (do menta ao coral, pelo azul do comum), a etiqueta do clima na
    // ponta e o halo que respira no ritmo do clima. 50 é o comum para o dia e a hora (GC.pulsoCidade).
    const SEG = 22;
    const corSegmento = (i) => {
      const k = i / (SEG - 1);
      return k < 0.5 ? `color-mix(in srgb, var(--c-normal) ${Math.round((k / 0.5) * 100)}%, var(--c-tranquila))`
        : `color-mix(in srgb, var(--c-tensa) ${Math.round(((k - 0.5) / 0.5) * 100)}%, var(--c-normal))`;
    };
    function pulsoHtml() {
      const m = v2.medida;
      if (!m) return '';
      const p = m.pulso; const n = Math.round((p / 100) * SEG);
      const c = (GC.CLIMAS || []).find((x) => x.id === v2.clima) || { nome: v2.clima };
      const segs = Array.from({ length: SEG }, (_, i) => {
        const a = Math.PI + (i + 0.5) * (Math.PI / SEG);
        const x = 160 + 128 * Math.cos(a); const y = 160 + 128 * Math.sin(a);
        const on = i < n;
        return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((a * 180) / Math.PI + 90).toFixed(1)})"><rect class="in-seg-fundo" x="-7" y="-20" width="14" height="40" rx="6"/>${on ? `<rect class="in-seg${i === n - 1 ? ' in-seg-ponta' : ''}" style="--k:${i};fill:${corSegmento(i)}" x="-7" y="-20" width="14" height="40" rx="6"/>` : ''}</g>`;
      }).join('');
      const a = Math.PI + (Math.max(n, 1) - 0.5) * (Math.PI / SEG);
      const ex = Math.max(14, Math.min(86, ((160 + 158 * Math.cos(a)) / 320) * 100));
      const ey = Math.max(0, (((160 + 158 * Math.sin(a)) - 16) / 172) * 100);
      const rot = p < 45 ? `${50 - p} abaixo do comum` : p > 55 ? `${p - 50} acima do comum` : 'dentro do comum';
      return `<section class="in-bloco in-cartao-base in-pulso" style="--i:1" aria-labelledby="in-pulso-tit">
        <header class="in-v2-cab"><h3 id="in-pulso-tit">Pulso da cidade</h3><span class="in-v2-sub">${esc(comparadoA(v2.agora))}</span></header>
        <div class="in-medidor" role="img" aria-label="${esc(`Pulso ${p} de 100, ${rot}: cidade ${c.nome.toLowerCase()}. ${m.abertas} abertas agora, o comum para a hora é ${m.comumAbertas}.`)}">
          <svg viewBox="0 0 320 172" aria-hidden="true" focusable="false">${segs}</svg>
          <div class="in-medidor-meio" aria-hidden="true"><div class="in-medidor-num"${contar(p, 0, 'pulso')}>${p}</div><div class="in-medidor-rot">${esc(rot)}</div></div>
          <span class="in-medidor-etq" style="left:${ex.toFixed(1)}%;top:${ey.toFixed(1)}%" aria-hidden="true"><i></i>${esc(c.nome)}</span>
        </div>
        <div class="in-pulso-pe" aria-hidden="true"><span>0 · calma total</span><span>Comum <b>50</b></span><span>100 · crise</span></div>
        ${v2.forcado ? '<p class="in-pulso-demo mono">Clima de demonstração: o número é o medido.</p>' : ''}
      </section>`;
    }

    // 3 · Números do momento: quatro placas pastel, com o botão encaixado no recorte do canto.
    const ROT_ALVO = { alertas: 'Abrir os alertas', decisoes: 'Ver as decisões', fichas: 'Abrir os indicadores', secretarias: 'Abrir as secretarias' };
    const alvoPermitido = (alvo) => (alvo === 'alertas' ? !!estado.mostrarAlertas : alvo === 'fichas' ? !!(estado.painel && estado.painel.fichas)
      : alvo === 'decisoes' ? v2.decisoes > 0 : alvo === 'secretarias' ? !GC.telasDoPerfil || !GC.telasDoPerfil() || GC.telasDoPerfil().includes('secretarias') : false);
    function numerosHtml() {
      if (!v2.numeros.length) return '';
      return `<section class="in-bloco in-placas-v2" style="--i:2" aria-label="Números do momento"><ul class="in-placas">${v2.numeros.map((p, i) => {
        const pode = alvoPermitido(p.alvo);
        const tag = pode ? 'button' : 'div';
        const casas = Number.isInteger(p.valor) ? 0 : 1;
        const desc = `${p.titulo}: ${fmtNum(p.valor, casas)}${p.sufixo || ''}, ${p.det}. ${p.comp}.${pode ? ` ${ROT_ALVO[p.alvo]}.` : ''}`;
        return `<li style="--k:${i}"><${tag}${pode ? ' type="button"' : ''} class="placa ${p.cor} in-placa-num${p.destaque ? ' in-placa-destaque' : ''}"${pode ? ` data-placa="${esc(p.alvo)}"` : ''} aria-label="${esc(desc)}">
          <span class="in-placa-t" aria-hidden="true">${esc(p.titulo)}</span><span class="in-placa-det" aria-hidden="true">${esc(p.det)}</span>
          <span class="in-placa-valor" aria-hidden="true"><span${contar(p.valor, casas, `placa-${p.id}`)}>${fmtNum(p.valor, casas)}</span>${p.sufixo ? `<small>${esc(p.sufixo)}</small>` : ''}</span>
          <span class="in-placa-comp" aria-hidden="true">${esc(p.comp)}</span>
          ${pode ? '<span class="in-placa-ir" aria-hidden="true"><i class="ti ti-arrow-up-right"></i></span>' : ''}
        </${tag}></li>`;
      }).join('')}</ul></section>`;
    }

    // 4 · As próximas 48 horas: o mapa dos bairros (os contornos de verdade) e a curva (sólido = aconteceu,
    // hachura = previsto, tracejado = o comum da hora, a pílula "agora"), com a régua arrastável e o ▶.
    let horaVista = 0;
    let tocando = null;
    function projetar(bairros) {
      const pts = bairros.flatMap((b) => b.poligono || []);
      if (!pts.length) return null;
      const lat0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const kx = Math.cos((lat0 * Math.PI) / 180);
      const xs = pts.map((p) => p[0] * kx); const ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
      const W = 420; const pad = 14;
      const k = (W - 2 * pad) / Math.max(1e-9, x1 - x0);
      const H = Math.round((y1 - y0) * k + 2 * pad);
      const xy = (p) => [pad + (p[0] * kx - x0) * k, pad + (y1 - p[1]) * k];
      return { W, H, lista: bairros.map((b) => { const ps = (b.poligono || []).map(xy); return { b, pts: ps.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' '), cx: ps.reduce((s, q) => s + q[0], 0) / (ps.length || 1), cy: ps.reduce((s, q) => s + q[1], 0) / (ps.length || 1) }; }) };
    }
    const horaEmPalavras = (h) => {
      if (!h) return `Agora · ${new Date(v2.agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h')}`;
      const t = new Date(v2.agora + h * HORA);
      const dias = Math.round((inicioDia(t.getTime()) - inicioDia(v2.agora)) / DIA);
      const dia = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : t.toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0];
      return `+${h} h · ${dia} ${t.getHours()}h`;
    };
    // Cada bairro na hora da régua (GC.inicioV2.nivelBairroNaHora: a situação de agora, a curva e os sinais dele).
    const ROT_PREVISTO = { ok: 'tranquilo', media: 'algumas abertas', alta: 'pede atenção', critica: 'urgência alta' };
    const nivelAgoraDe = (b) => NIVEIS_BAIRRO.indexOf(situacaoBairro(b));
    const nivelNaHora = (b, h) => nivelBairroNaHora(v2 && v2.prev, b.id, nivelAgoraDe(b), h);
    const sitNaHora = (b, h) => situacaoDoNivel(nivelNaHora(b, h));
    const rotBairro = (b, h) => (h > 0 ? `previsto: ${ROT_PREVISTO[sitNaHora(b, h)]}` : SITUACAO_BAIRRO[situacaoBairro(b)]);
    // O foco forte (três anéis): bairro com sinal da Maia na janela daquela hora e que chega a "muitas abertas".
    const focoForte = (b, foco, h) => h > 0 && h >= foco.de && h <= foco.ate && nivelNaHora(b, h) >= 1.5;
    function previsaoHtml() {
      const pv = v2.prev; const m = estado.mapa;
      if (!pv) return '';
      const proj = m ? projetar(m.bairros) : null;
      const naHora = bairrosNaHora(pv, horaVista);
      // Os bairros sobem do centro para fora: o atraso de cada um é a distância do centro do mapa (até 600 ms).
      const longe = proj ? Math.max(1, ...proj.lista.map((x) => Math.hypot(x.cx - proj.W / 2, x.cy - proj.H / 2))) : 1;
      const focos = proj ? pv.bairros.filter((b, i, l) => l.findIndex((y) => y.bairroId === b.bairroId) === i) : [];
      const mapaSvg = proj ? `<svg viewBox="0 0 ${proj.W} ${proj.H}" class="in-48-svg" focusable="false">
          <defs><pattern id="in-hach-48" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.6" height="7" class="in-hach-traco"/></pattern></defs>
          <g>${proj.lista.map((x) => `<polygon class="in-b in-b-${sitNaHora(x.b, horaVista)}" style="--d:${Math.round((Math.hypot(x.cx - proj.W / 2, x.cy - proj.H / 2) / longe) * 600)}" points="${x.pts}" tabindex="0" role="img" data-b48="${esc(x.b.id)}" aria-label="${esc(`${x.b.nome}: ${rotBairro(x.b, horaVista)}`)}"></polygon>`).join('')}</g>
          <g class="in-48-hachs" aria-hidden="true">${proj.lista.map((x) => `<polygon class="in-48-hach${naHora.some((b) => b.bairroId === x.b.id) ? ' vis' : ''}" data-bairro-prev="${esc(x.b.id)}" points="${x.pts}"/>`).join('')}</g>
          <g class="in-48-focos" aria-hidden="true">${focos.map((f) => {
            const x = proj.lista.find((y) => y.b.id === f.bairroId);
            if (!x) return '';
            const c = `cx="${x.cx.toFixed(1)}" cy="${x.cy.toFixed(1)}"`;
            return `<g class="in-48-foco${focoForte(x.b, f, horaVista) ? ' vis' : ''}" data-foco="${esc(f.bairroId)}" data-de="${f.de}" data-ate="${f.ate}"><circle class="in-anel" ${c} r="12"/><circle class="in-anel b" ${c} r="12"/><circle class="in-anel c" ${c} r="12"/><circle class="in-miolo" ${c} r="5"/></g>`;
          }).join('')}</g>
        </svg>` : '';
      // A curva: 24 barras numa caixa de 480 × 200 (esticada na largura; os traços não engrossam). As previstas mais
      // distantes esmaecem (até 55%), como a confiança que cai com a distância.
      const pts = pv.pontos; const N = pts.length; const gap = 5; const W = 480; const H = 200;
      const max = Math.max(4, ...pts.map((p) => Math.max(p.n, p.comum))) * 1.15;
      const bw = (W - gap * (N - 1)) / N;
      const y = (v) => H - 4 - (v / max) * (H - 22);
      const iAgora = pts.findIndex((p) => p.h === 0);
      const xAgora = iAgora * (bw + gap) + bw + gap / 2;
      const atual = pontoDaHora(pv, horaVista);
      const esmaece = (i) => (i > iAgora + 2 ? `;opacity:${Math.max(0.55, 1 - (i - iAgora - 1) * 0.03).toFixed(2)}` : '');
      const xBarra = (i) => (((i * (bw + gap) + bw / 2) / W) * 100).toFixed(2);
      const barras = pts.map((p, i) => `<rect class="in-48-barra${p.previsto ? ' prev' : ''}${p === atual && horaVista ? ' sel' : ''}" style="--k:${i}${esmaece(i)}" data-h="${p.h}" data-n="${p.n}" data-x="${xBarra(i)}" x="${(i * (bw + gap)).toFixed(1)}" y="${y(p.n).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, H - 4 - y(p.n)).toFixed(1)}" rx="${Math.min(5, bw / 2).toFixed(1)}"></rect>`).join('');
      const comum = `M${pts.map((p, i) => `${(i * (bw + gap) + bw / 2).toFixed(1)} ${y(p.comum).toFixed(1)}`).join(' L')}`;
      const legenda = naHora.length ? `Previsto: ${naHora.map((b) => b.titulo).join('; ')}` : 'Nenhum bairro com aviso da Maia nesta hora';
      const mudou = pv.em6h - pv.agora;
      const dicaVis = horaVista > 0;
      return `<section class="in-bloco in-cartao-base in-48" style="--i:4" aria-labelledby="in-48-tit" data-previsao>
        <header class="in-v2-cab"><h3 id="in-48-tit">As próximas 48 horas</h3><span class="in-v2-sub">arraste para ver a cidade daqui a pouco</span>
          <span class="in-v2-dir in-pilula-p"><span class="ponto-vivo" aria-hidden="true"></span>Estimativa da Maia</span></header>
        <div class="in-48-corpo">
          ${proj ? `<div class="in-48-mapa" data-48-mapa>
            <div class="in-48-fig" role="group" aria-label="${esc(`Mapa dos bairros, ${horaEmPalavras(horaVista)}. ${legenda}.`)}" data-48-fig>${mapaSvg}</div>
            <span class="in-48-hora"><i class="ti ti-clock" aria-hidden="true"></i><span class="mono" data-48-hora>${esc(horaEmPalavras(horaVista))}</span></span>
            <ul class="in-48-leg" aria-hidden="true"><li><i class="in-b-ok"></i>tranquilo</li><li><i class="in-b-alta"></i>pede atenção</li><li><i class="hach"></i>previsto</li></ul>
            <div class="in-48-dica" data-48-dica aria-hidden="true"></div>
          </div>` : ''}
          <div class="in-48-curva">
            <div class="in-48-nums">
              <div><b class="in-48-n"${contar(pv.agora, 0, '48-agora')}>${pv.agora}</b><span>abertas agora</span></div>
              <div><b class="in-48-n" data-48-prev>${atual.previsto ? atual.n : pv.em6h}</b><span data-48-prev-rot>previstas em +${atual.previsto ? atual.h : 6} h</span></div>
              <div><b class="in-48-n"${contar(pv.comumAgora, 0, '48-comum')}>${pv.comumAgora}</b><span>${esc(numDiaComum(v2.agora))}</span></div>
            </div>
            <div class="in-48-graf" role="img" aria-label="${esc(`Abertas nas últimas 21 horas e previstas até daqui a 48 horas. Agora ${pv.agora}; em 6 horas, cerca de ${pv.em6h} (${mudou === 0 ? 'igual' : mudou > 0 ? `${mudou} a mais` : `${-mudou} a menos`}); o comum para a hora é ${pv.comumAgora}.`)}">
              <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <defs><pattern id="in-hach-curva" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.4" height="6" class="in-hach-traco"/></pattern></defs>
                ${barras}<path class="in-48-comum" d="${comum}"/><line class="in-48-agora" x1="${xAgora.toFixed(1)}" x2="${xAgora.toFixed(1)}" y1="14" y2="${H - 4}"/>
              </svg>
              <span class="in-48-pil-agora mono" style="left:${((xAgora / W) * 100).toFixed(2)}%" aria-hidden="true">agora</span>
              <span class="in-48-bdica mono${dicaVis ? ' vis' : ''}" data-48-bdica style="left:${xBarra(pts.indexOf(atual))}%" aria-hidden="true">${dicaVis ? esc(textoBarra(atual.h, atual.n)) : ''}</span>
            </div>
            <ul class="in-48-legc" aria-hidden="true"><li><i class="ok"></i>aconteceu</li><li><i class="prev"></i>previsto</li><li><i class="comum"></i>o comum para a hora</li></ul>
          </div>
        </div>
        <div class="in-48-regua">
          <button type="button" class="btn-circ escuro in-48-tocar" data-48-tocar aria-label="${tocando ? 'Parar' : 'Passar as próximas 48 horas'}"><i class="ti ti-player-${tocando ? 'pause' : 'play'}" aria-hidden="true"></i></button>
          <div class="in-48-trilho" style="--k:${(horaVista / 48).toFixed(4)}">
            <span class="in-48-fundo"></span><span class="in-48-prevfx"></span><span class="in-48-feito"></span>
            <input type="range" min="0" max="48" step="1" value="${horaVista}" data-48-regua aria-label="Horas à frente" aria-valuetext="${esc(horaEmPalavras(horaVista))}">
            <span class="in-48-polegar" aria-hidden="true"></span>
          </div>
        </div>
        <div class="in-48-marcas mono" aria-hidden="true"><span>agora</span><span>+12 h</span><span>+24 h</span><span>+36 h</span><span>+48 h</span></div>
      </section>`;
    }
    // A pílula preta sobre a barra: "+12 h · previsto · 31" (a da régua; sob o ponteiro, a da barra apontada).
    const textoBarra = (h, n) => `${h > 0 ? `+${h} h · previsto` : h === 0 ? 'agora' : `${h} h`} · ${n}`;
    function mostrarDicaBarra(barra) {
      const d = el.querySelector('[data-48-bdica]');
      if (!d || !v2 || !v2.prev) return;
      if (!barra && horaVista > 0) barra = el.querySelector(`.in-48-barra[data-h="${pontoDaHora(v2.prev, horaVista).h}"]`);
      if (!barra) { d.classList.remove('vis'); return; }
      d.textContent = textoBarra(+barra.dataset.h, +barra.dataset.n);
      d.style.left = `${barra.dataset.x}%`;
      d.classList.add('vis');
    }
    // A dica preta no bairro (ponteiro ou foco): o nome e a situação na hora da régua. Em pixels de layout.
    function mostrarDicaBairro(pol) {
      const caixa = el.querySelector('[data-48-mapa]'); const d = caixa && caixa.querySelector('[data-48-dica]');
      if (!d) return;
      const b = pol && estado.mapa ? estado.mapa.bairros.find((x) => x.id === pol.dataset.b48) : null;
      if (!b) { d.classList.remove('vis'); return; }
      const k = GC.escalaDe ? GC.escalaDe(caixa) : 1;
      const r = caixa.getBoundingClientRect(); const pr = pol.getBoundingClientRect();
      d.innerHTML = `<b>${esc(b.nome)}</b>${esc(rotBairro(b, horaVista))}`;
      d.style.left = `${(pr.left + pr.width / 2 - r.left) / k}px`;
      d.style.top = `${(pr.top + pr.height / 2 - r.top) / k}px`;
      d.classList.add('vis');
    }
    // Arrastar a régua (ou o ▶): só troca o que muda na hora, sem redesenhar o bloco.
    function aplicarHora(h) {
      horaVista = h;
      const bloco = el.querySelector('[data-previsao]');
      if (!bloco || !v2 || !v2.prev) return;
      const pv = v2.prev;
      const naHora = bairrosNaHora(pv, h);
      const p = pontoDaHora(pv, h);
      const trilho = bloco.querySelector('.in-48-trilho'); if (trilho) trilho.style.setProperty('--k', (h / 48).toFixed(4));
      const r = bloco.querySelector('[data-48-regua]'); if (r) { if (+r.value !== h) r.value = h; r.setAttribute('aria-valuetext', horaEmPalavras(h)); }
      const hr = bloco.querySelector('[data-48-hora]'); if (hr) hr.textContent = horaEmPalavras(h);
      const porId = {}; (estado.mapa ? estado.mapa.bairros : []).forEach((b) => { porId[b.id] = b; });
      bloco.querySelectorAll('[data-b48]').forEach((x) => {
        const b = porId[x.dataset.b48]; if (!b) return;
        const sit = sitNaHora(b, h);
        NIVEIS_BAIRRO.forEach((s) => x.classList.toggle(`in-b-${s}`, s === sit));
        x.setAttribute('aria-label', `${b.nome}: ${rotBairro(b, h)}`);
      });
      bloco.querySelectorAll('[data-bairro-prev]').forEach((x) => x.classList.toggle('vis', naHora.some((b) => b.bairroId === x.dataset.bairroPrev)));
      bloco.querySelectorAll('[data-foco]').forEach((x) => { const b = porId[x.dataset.foco]; x.classList.toggle('vis', !!b && focoForte(b, { de: +x.dataset.de, ate: +x.dataset.ate }, h)); });
      bloco.querySelectorAll('.in-48-barra').forEach((x) => x.classList.toggle('sel', h > 0 && +x.dataset.h === p.h));
      mostrarDicaBarra(null);
      const ativo = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-b48]');
      if (ativo && bloco.contains(ativo)) mostrarDicaBairro(ativo);
      const pn = bloco.querySelector('[data-48-prev]'); if (pn) pn.textContent = p.previsto ? p.n : pv.em6h;
      const pr = bloco.querySelector('[data-48-prev-rot]'); if (pr) pr.textContent = `previstas em +${p.previsto ? p.h : 6} h`;
      const fig = bloco.querySelector('[data-48-fig]'); if (fig) fig.setAttribute('aria-label', `Mapa dos bairros, ${horaEmPalavras(h)}. ${naHora.length ? `Previsto: ${naHora.map((b) => b.titulo).join('; ')}` : 'Nenhum bairro com aviso da Maia nesta hora'}.`);
    }
    function marcarTocar() {
      const b = el.querySelector('[data-48-tocar]');
      if (!b) return;
      b.setAttribute('aria-label', tocando ? 'Parar' : 'Passar as próximas 48 horas');
      b.innerHTML = `<i class="ti ti-player-${tocando ? 'pause' : 'play'}" aria-hidden="true"></i>`;
    }
    function pararTocar() { if (tocando) { cancelAnimationFrame(tocando.q); clearTimeout(tocando.q); tocando = null; marcarTocar(); } }
    function tocar() {
      if (tocando) { pararTocar(); return; }
      const de = horaVista >= 48 ? 0 : horaVista;
      // Sem movimento: passa de 3 em 3 h, devagar, sem animação entre os passos.
      if (!GC.efeitos || !GC.efeitos.ativos() || typeof requestAnimationFrame !== 'function') {
        let h = de;
        const passo = () => { h = Math.min(48, h + PASSO_48); aplicarHora(h); if (h < 48 && tocando) tocando.q = setTimeout(passo, 450); else pararTocar(); };
        tocando = { q: setTimeout(passo, 300) }; marcarTocar(); return;
      }
      const dur = 7000 * ((48 - de) / 48);
      let t0 = null;
      const passo = (ts) => {
        if (!tocando) return;
        if (t0 == null) t0 = ts;
        const k = Math.min(1, (ts - t0) / dur);
        const h = Math.round(de + (48 - de) * k);
        if (h !== horaVista) aplicarHora(h);
        if (k < 1) tocando.q = requestAnimationFrame(passo); else pararTocar();
      };
      tocando = { q: requestAnimationFrame(passo) }; marcarTocar();
    }

    // 5 · Esta semana: o cartão escuro, ocorrências por dia em tiques (o previsto hachurado) e a tendência.
    // Na tensão, o que pode esperar recolhe (a prancha da v2: "some o que pode esperar"): o bloco fica no lugar da
    // grade, só com o título e "Mostrar", que abre nesta visita. A ordem da grade não muda.
    let esperamAbertos = false;
    const recolher = () => v2 && v2.clima === 'tensa' && !esperamAbertos;
    function recolhidoHtml({ classe, i, id, titulo }) {
      return `<section class="in-bloco ${classe} in-recolhido" style="--i:${i}" aria-labelledby="${id}">
        <header class="in-v2-cab"><h3 id="${id}">${esc(titulo)}</h3><span class="in-v2-sub">pode esperar</span></header>
        <p class="in-recolhido-txt">Guardado enquanto a cidade está tensa.</p>
        <button type="button" class="in-pilula-p in-recolhido-btn" data-esperam aria-expanded="false">Mostrar</button>
      </section>`;
    }
    function semanaHtml() {
      const s = v2.semana;
      if (!s) return '';
      if (recolher()) return recolhidoHtml({ classe: 'in-semana cartao-escuro', i: 5, id: 'in-sem-tit', titulo: 'Esta semana' });
      const max = Math.max(1, ...s.dias.map((d) => d.n));
      const TIQ = 14;
      const tend = s.tendencia;
      return `<section class="in-bloco in-semana cartao-escuro" style="--i:5" aria-labelledby="in-sem-tit">
        <header class="in-v2-cab"><h3 id="in-sem-tit">Esta semana</h3><span class="in-v2-sub">ocorrências por dia</span>
          ${tend != null ? `<span class="in-v2-dir tend${tend > 0 ? ' ruim' : tend === 0 ? ' neutro' : ''}" title="Seg a ontem, contra os mesmos dias da semana passada">${tend > 0 ? '+' : tend < 0 ? '−' : ''}${Math.abs(tend)}%</span>` : ''}</header>
        <p class="in-sem-total"><span${contar(s.total, 0, 'semana')}>${s.total}</span><small>na semana, com a previsão</small></p>
        <ol class="in-sem-dias" aria-label="${esc(s.dias.map((d) => `${d.rotulo}: ${d.n}${d.previsto ? ' previstas' : ''}`).join('; '))}">${s.dias.map((d, i) => {
          const on = Math.max(d.n ? 1 : 0, Math.round((d.n / max) * TIQ));
          return `<li class="${d.hoje ? 'hoje' : ''}" aria-hidden="true"><span class="in-sem-pilha">${Array.from({ length: TIQ }, (_, j) => `<i class="${j < on ? (d.previsto ? 'prev' : 'on') : ''}" style="--k:${i * 3 + j}"></i>`).join('')}</span><span class="mono">${esc(d.rotulo)}</span></li>`;
        }).join('')}</ol>
      </section>`;
    }

    // 6 · O que deu certo (o título muda com o clima).
    function boasHtml() {
      const b = v2.boas;
      if (!b || !b.itens.length) return '';
      if (recolher()) return recolhidoHtml({ classe: 'in-cartao-base in-boas', i: 6, id: 'in-boas-tit', titulo: b.titulo });
      return `<section class="in-bloco in-cartao-base in-boas" style="--i:6" aria-labelledby="in-boas-tit">
        <header class="in-v2-cab"><h3 id="in-boas-tit">${esc(b.titulo)}</h3><span class="in-v2-sub">${esc(b.sub)}</span></header>
        <ul class="in-boas-lista">${b.itens.map((x) => `<li><span class="placa ${esc(x.cor)} in-boas-q" aria-hidden="true"><i class="ti ti-${esc(x.icone)}"></i></span>
          <div><b>${esc(x.titulo)}</b>${x.texto ? `<span>${esc(x.texto)}</span>` : ''}</div><span class="in-boas-fim mono">${esc(x.quando)}</span></li>`).join('')}</ul>
      </section>`;
    }

    // Controle da demonstração: o clima de agora (Tranquila, Normal, Tensa), por GC.climaCidade.forcar. Só aparece
    // na demonstração (?demo=1 ou ?clima=) no alto do Início; no menu Demonstração, sempre (ligarDemoClima).
    const demoClima = (() => { try { const q = new URLSearchParams(location.search); return q.has('demo') || q.has('clima'); } catch (e) { return false; } })();
    const segClimaHtml = (classe = '') => `<div class="v2-seg p in-seg-clima ${classe}" role="group" aria-label="Simular o momento da cidade">${(GC.CLIMAS || []).map((c) => `<button type="button" data-clima-forcar="${c.id}" aria-pressed="${(GC.climaCidade ? GC.climaCidade.atual() : 'normal') === c.id}"><i class="in-seg-ponto ${c.id}" aria-hidden="true"></i>${esc(c.nome)}</button>`).join('')}</div>`;

    // ---- O Início é o painel (30/11): embaixo do topo, uma grade só de widgets ----
    // Os blocos de cima (manchete, cartões, decisões, sinais, linha do tempo, agenda, mapa, em dia) são widgets da
    // categoria "Início" (js/widgets-inicio.js) e convivem com os de domínio na mesma grade (#widgets, js/widgets.js,
    // emprestado ao encaixe data-painel-slot por js/app/telas.js): ordem, tamanho, ocultar e adicionar pelo
    // Personalizar, guardados na visualização. Esta tela só monta o HTML de cada bloco (montarBlocos, uma vez por
    // estado) e o entrega por GC.blocosInicio; a grade o pede a cada desenho.
    let blocos = {};
    function montarBlocos() {
      entregues = new Set();
      itensHoje = [];
      primeiroBotao = true;
      const dec = estado.cartoes.find((c) => c.id === 'decisoes');
      const { grandes, emDia } = GC.separarCartoesInicio(estado.cartoes.filter((c) => c.id !== 'decisoes'));
      const numeros = grandes.length
        ? `<div class="in-grade">${grandes.map((c) => cartaoHtml(c, true)).join('')}</div>`
        : `<p class="in-hoje-nada"><i class="ti ti-circle-check" aria-hidden="true"></i> Nenhum dos seus módulos pede atenção agora.</p>`;
      v2 = dadosV2();
      // Cada bloco num try: um bloco quebrado não derruba o Início.
      const seguro = (f) => { try { return f(); } catch (e) { if (typeof console !== 'undefined') console.error(e); return ''; } };
      blocos = {
        destaque: seguro(destaqueHtml),
        pulso: seguro(pulsoHtml),
        numeros: seguro(numerosHtml),
        sinais: seguro(sinaisHtml),
        previsao: seguro(previsaoHtml),
        semana: seguro(semanaHtml),
        boas: seguro(boasHtml),
        modulos: grandes.length ? `<section class="in-numeros in-bloco" style="--i:8" aria-label="Pedem atenção">${numeros}</section>` : '',
        decisoes: dec ? `<div class="in-bloco" style="--i:7">${decisoesHtml(dec)}</div>` : '',
        tempo: seguro(tempoHtml),
        agenda: seguro(agendaHtml),
        mapa: seguro(mapaHtml),
        emdia: seguro(() => emDiaCartaoHtml(emDia)),
      };
    }
    // Bloco sem nada agora: a frase só aparece no Personalizar (fora dele o cartão some, css/inicio-base.css).
    // Cada corpo de bloco que a grade pediu desde o último montarBlocos já está em dia: o refrescarBlocos logo depois
    // não o reescreve (reescrever todos refazia o estilo e o layout do Início inteiro de novo, ~200 ms na entrada).
    let entregues = new Set();
    GC.blocosInicio = (b) => { entregues.add(b); return blocos[b] || '<p class="in-bloco-vazio">Nada para mostrar aqui agora.</p>'; };
    // Os blocos mudaram (estado novo, dia da agenda, "Ver todas"): troca só o corpo deles na grade.
    function refrescarBlocos() {
      const etq = el.querySelector('.in-medidor-etq');
      const antes = etq && !etqDoComeco ? { left: etq.style.left, top: etq.style.top } : null;
      etqDoComeco = false;
      el.querySelectorAll('[data-painel-slot] .widget[data-widget^="inicio_"] > .w-corpo').forEach((corpo) => {
        const id = corpo.parentNode.dataset.widget;
        const bloco = GC.BLOCO_DO_WIDGET ? GC.BLOCO_DO_WIDGET[id] : '';
        if (entregues.has(bloco)) return;
        const novo = GC.blocosInicio(bloco);
        if (novo === corpo.__wFonte) return; // igual ao que já está (o Início se redesenha a cada passo da cidade)
        corpo.innerHTML = novo;
        corpo.__wFonte = novo;
        corpo.__wHtml = corpo.innerHTML; // o que a grade compara para atualizar no lugar (js/widgets.js)
      });
      correrEtiqueta(antes);
    }
    // A etiqueta do clima corre pelo arco até a ponta nova, com mola (a transição mora em css/efeitos.css): na
    // entrada, sai do começo do arco; na troca, de onde estava. O bloco é HTML novo, então ela parte do lugar velho.
    let etqDoComeco = false;
    function correrEtiqueta(antes) {
      const etq = el.querySelector('.in-medidor-etq');
      if (!etq || semMovimento() || (GC.efeitos && !GC.efeitos.ativos())) return;
      const fim = { left: etq.style.left, top: etq.style.top };
      const de = antes && antes.left ? antes : animando ? { left: '14%', top: '86%' } : null;
      if (!de || (de.left === fim.left && de.top === fim.top)) return;
      etq.style.transition = 'none'; etq.style.left = de.left; etq.style.top = de.top;
      // Solta no quadro seguinte (o ponto de partida já desenhado), sem ler o layout aqui: o offsetWidth de antes
      // forçava o layout do Início inteiro no meio da montagem (~190 ms na entrada).
      const soltar = () => { if (!etq.isConnected) return; etq.style.transition = ''; etq.style.left = fim.left; etq.style.top = fim.top; };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(soltar)); else soltar();
    }
    const emGrade = () => !!el.querySelector('[data-painel-slot]');
    // A Maia ao lado dos números e das 48 horas, como no protótipo (grid-row: span 2): a coluna dela vai até o fim
    // das 48 horas. Só quando os três estão nessa ordem e lado a lado (tela larga, tamanho de fábrica); senão, a
    // altura do conteúdo. Medido em offsetTop/offsetHeight (pixels de layout, certos com o painel em 90%).
    let olhoMaia = null;
    function esticarMaia() {
      const slot = el.querySelector('[data-painel-slot]');
      const area = slot && slot.querySelector('.widgets');
      if (!area) return;
      // A grade em linhas (js/widgets.js: cada cartão ocupa linhas inteiras e estica até o fim delas) já alinha as
      // alturas: aqui só se limpa o que a conta antiga deixou.
      if (area.classList.contains('encaixe')) { area.querySelectorAll(':scope > .widget').forEach((w) => { w.style.minHeight = ''; }); return; }
      // Os blocos do Início que dividem uma linha ficam da mesma altura, como na grade do protótipo (a semana, o
      // que deu certo e as decisões). Limpa, mede e põe de novo no mesmo quadro: o tamanho final não muda à toa.
      const largo = !/--w-cols:\s*1\b/.test(area.getAttribute('style') || ''); // uma coluna só (celular): cada um na sua altura
      const blocos = [...area.children].filter((w) => /^inicio_/.test(w.dataset.widget || '') && w.dataset.widget !== 'inicio_sinais');
      blocos.forEach((w) => { w.style.minHeight = ''; });
      if (largo) {
        const linhas = {};
        blocos.forEach((w) => { const k = Math.round(w.offsetTop / 6); (linhas[k] = linhas[k] || []).push(w); });
        Object.values(linhas).filter((l) => l.length > 1).forEach((l) => {
          const alto = Math.max(...l.map((w) => w.offsetHeight));
          l.forEach((w) => { if (w.offsetHeight < alto - 1) w.style.minHeight = `${alto}px`; });
        });
      }
      const maia = area.querySelector('.widget[data-widget="inicio_sinais"]');
      if (!maia) return;
      const ant = maia.previousElementSibling; const prox = maia.nextElementSibling;
      const ok = ant && prox && ant.dataset.widget === 'inicio_numeros' && prox.dataset.widget === 'inicio_previsao'
        && maia.offsetLeft > ant.offsetLeft + ant.offsetWidth - 1 && Math.abs(prox.offsetLeft - ant.offsetLeft) < 2;
      const alvo = ok ? (prox.offsetTop + prox.offsetHeight) - ant.offsetTop : 0;
      const atual = Number.parseFloat(maia.style.minHeight) || 0;
      if (Math.abs(alvo - atual) > 1) maia.style.minHeight = alvo ? `${alvo}px` : '';
    }
    // Os widgets chegam ao encaixe depois do desenho (emprestados pela doca): o olho fica no próprio encaixe e em cada
    // bloco que aparecer nele; qualquer mudança de tamanho refaz a conta no quadro seguinte.
    function vigiarMaia() {
      if (!window.ResizeObserver) return;
      const slot = el.querySelector('[data-painel-slot]');
      if (!slot) return;
      if (olhoMaia) olhoMaia.disconnect();
      const vistos = new Set();
      const ligar = () => {
        slot.querySelectorAll('.widgets, .widget[data-widget^="inicio_"]').forEach((w) => { if (!vistos.has(w)) { vistos.add(w); olhoMaia.observe(w); } });
        clearTimeout(vigiarMaia.t); vigiarMaia.t = setTimeout(esticarMaia, 0);
      };
      olhoMaia = new ResizeObserver(ligar);
      olhoMaia.observe(slot);
      ligar();
    }
    // A conversa da Maia desce da barra: aberta com a barra do Início à vista, o painel (as gavetas) se alinha à
    // borda direita do grupo da barra, logo abaixo dele, e a barra recolhe até o botão das Plêiades
    // (body.maia-da-barra, css/inicio-base.css). Fora disso, a gaveta fica onde sempre ficou.
    function vigiarConversa() {
      const gav = document.querySelector('.gavetas');
      if (!gav || !window.MutationObserver) return;
      const soltar = () => document.body.classList.remove('maia-da-barra');
      const sincronizar = () => {
        const aberta = gav.dataset.aberta === 'copiloto';
        if (!aberta) { soltar(); return; }
        if (document.body.classList.contains('maia-da-barra')) return; // já presa: não mede de novo com a barra recolhida
        const grupo = !el.hidden && el.querySelector('.in-maia-grupo');
        const r = grupo ? grupo.getBoundingClientRect() : null;
        if (!r || !r.width || r.top < 0 || r.bottom > window.innerHeight || window.innerWidth <= 720) return;
        const k = GC.escalaTela ? GC.escalaTela() : 1;
        const vw = window.innerWidth;
        const largura = Math.min(Math.max(r.width, 420), vw - 24);
        gav.style.setProperty('--maia-top', `${(r.bottom + 8) / k}px`);
        gav.style.setProperty('--maia-dir', `${Math.max(12, vw - r.right) / k}px`);
        gav.style.setProperty('--maia-w', `${largura / k}px`);
        document.body.classList.add('maia-da-barra');
      };
      new MutationObserver(sincronizar).observe(gav, { attributes: true, attributeFilter: ['data-aberta'] });
      // Trocar de tela com a conversa aberta: a gaveta volta ao lugar de sempre.
      window.addEventListener('hashchange', () => { if (!/^#\/inicio/.test(location.hash)) soltar(); });
      window.addEventListener('resize', () => { if (document.body.classList.contains('maia-da-barra')) { soltar(); sincronizar(); } });
    }
    vigiarConversa();
    function redesenharBlocos() {
      if (emGrade()) { montarBlocos(); refrescarBlocos(); } else desenhar();
    }
    // A arrumação da grade (a visualização, que escolhe o Início inteiro; as fichas dos indicadores; o Personalizar).
    // Na v2 ela mora no alto da moldura, ao lado da data, como as pílulas do protótipo (sem faixa própria).
    // O seletor de visualizações: um botão em pílula que abre a lista (as suas, as prontas) e, no pé, "Gerenciar
    // visualizações" (a gaveta de sempre, js/filtros.js). O aberto sobrevive aos redesenhos do Início.
    let vmAberto = false;
    function menuVistasHtml(hub) {
      const atual = hub.vistas.find((v) => v.id === hub.vistaAtual) || hub.vistas[0];
      const op = (v) => `<button type="button" role="menuitemradio" aria-checked="${v.id === atual.id}" class="in-vm-op" data-vista-op="${esc(v.id)}" tabindex="-1"><span class="in-vm-nome">${esc(v.nome)}</span><i class="ti ti-check in-vm-marca" aria-hidden="true"></i></button>`;
      const grupo = (tit, lista) => (lista.length ? `<div role="group" aria-label="${tit}" class="in-vm-grupo"><p class="in-vm-tit" aria-hidden="true">${tit}</p>${lista.map(op).join('')}</div>` : '');
      return `<div class="in-vm" data-vm>
        <button type="button" class="in-vm-btn" data-vm-abrir aria-haspopup="menu" aria-expanded="${vmAberto}" aria-controls="in-vm-lista">
          <i class="ti ti-layout-dashboard" aria-hidden="true"></i><span class="in-vm-atual"><span class="so-leitor">Visualização: </span>${esc(atual.nome)}</span><i class="ti ti-chevron-down in-vm-seta" aria-hidden="true"></i>
        </button>
        <div class="in-vm-lista" id="in-vm-lista" role="menu" aria-label="Visualizações do Início"${vmAberto ? '' : ' hidden'}>
          ${grupo('Suas visualizações', hub.vistas.filter((v) => !v.fixa))}
          ${grupo('Prontas', hub.vistas.filter((v) => v.fixa))}
          <div class="in-vm-pe"><button type="button" role="menuitem" class="in-vm-op in-vm-gerir" data-vm-gerir tabindex="-1"><i class="ti ti-settings" aria-hidden="true"></i><span class="in-vm-nome">Gerenciar visualizações</span></button></div>
        </div>
      </div>`;
    }
    const itensVm = () => [...el.querySelectorAll('.in-vm-lista [role^="menuitem"]')];
    function abrirVm(valor, { foco = true } = {}) {
      vmAberto = valor;
      const btn = el.querySelector('[data-vm-abrir]');
      const lista = el.querySelector('.in-vm-lista');
      if (!btn || !lista) return;
      btn.setAttribute('aria-expanded', String(valor));
      lista.hidden = !valor;
      if (valor && foco) (lista.querySelector('[aria-checked="true"]') || itensVm()[0]).focus();
      else if (!valor && foco) btn.focus();
    }
    document.addEventListener('pointerdown', (ev) => { if (vmAberto && !ev.target.closest('[data-vm]')) abrirVm(false, { foco: false }); });

    function barraPainelHtml() {
      const p = estado.painel; const hub = estado.hub;
      const vistas = hub && hub.vistas && hub.vistas.length ? menuVistasHtml(hub) : '';
      return `<span class="in-barra-painel" role="group" aria-label="Arrumação do Início">
        ${vistas}
        ${botaoEditarHtml(!!p.editando)}
      </span>`;
    }
    // Personalizar é só o ícone (pedido de 1º/12); editando, vira o visto de "Concluir a edição". As fichas dos
    // indicadores saíram daqui: abrem pela aba Indicadores do Plano, pelo lançador e pela busca.
    function botaoEditarHtml(ed) {
      return `<button type="button" class="btn-circ in-editar" data-painel="editar" aria-pressed="${ed}" aria-controls="gaveta-widgets" aria-label="${ed ? 'Concluir a edição do Início' : 'Personalizar o Início'}"><i class="ti ti-${ed ? 'check' : 'adjustments'}" data-painel-ic aria-hidden="true"></i></button>`;
    }
    GC.marcarBotaoEditarInicio = (b, ed) => {
      if (!b) return;
      b.setAttribute('aria-pressed', String(ed));
      b.setAttribute('aria-label', ed ? 'Concluir a edição do Início' : 'Personalizar o Início');
      const ic = b.querySelector('[data-painel-ic]');
      if (ic) ic.className = `ti ti-${ed ? 'check' : 'adjustments'}`;
    };
    // O palco da v2: bolhas que derivam no ritmo do clima (--deriva) e curvas de nível brancas que se desenham na
    // entrada. Fica preso atrás do conteúdo (sticky no #tela-inicio, css/inicio-base.css), sem caixa em volta.
    const PALCO = `<div class="in-palco" aria-hidden="true"><div class="in-palco-vista"><div class="in-bolhas"><span></span><span></span><span></span></div>
      <svg class="in-curvas-v2" viewBox="0 0 1440 1000" preserveAspectRatio="none" focusable="false">
        <path d="M-40 760 C220 640 360 820 620 700 S1040 520 1480 640"/><path d="M-40 820 C240 700 400 880 660 760 S1080 590 1480 700"/>
        <path d="M-40 180 C200 260 420 80 700 170 S1160 300 1480 120"/><path d="M-40 120 C220 200 460 20 740 110 S1180 240 1480 60"/>
      </svg></div></div>`;
    function gradeHtml({ agora, atalhos }) {
      montarBlocos();
      // A moldura sobe do desfoque sobre o palco (identidade v2): topo, barra da grade e a grade.
      return `${PALCO}<div class="in-moldura">
        ${topoV2Html({ atalhos, barra: barraPainelHtml() })}
        ${demoClima ? `<div class="in-demo-clima"><span class="in-demo-rot">Simular o momento da cidade</span>${segClimaHtml()}</div>` : ''}
        <div class="in-painel ind-fora" data-painel-slot></div>
      </div>`;
    }

    // A Maia vê chegando (js/ia/sinais.js): até 3 sinais, um por tipo, com a ação pronta, "Ver no mapa" e o menu
    // para dispensar. Sem sinal, o bloco não aparece. Os botões só levam ao formulário ou à tela: nada é feito sozinho.
    const semEmoji = (t) => String(t || '').replace(/^\p{Extended_Pictographic}️?\s*/u, '');
    const ICONE_ACAO_SINAL = { passarDemandaSinal: 'clipboard-plus', abrirPreventivoSinal: 'urgent', abrirCamada: 'map-2', abrirTela: 'eye' };
    // Identidade v2: a Maia no alto (orbe com as Plêiades e o balão com a fala do clima, que "digita" na entrada);
    // cada sinal com o quando em pílula preta, a confiança em três barras e uma ação na cor da Maia.
    const NIVEL_CONF = { alta: 3, media: 2, baixa: 1 };
    function sinaisHtml() {
      const lista = estado.sinais || [];
      if (!lista.length) return '';
      const clima = v2 ? v2.clima : 'normal';
      const hora = new Date(estado.agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
      const linha = (s, i) => {
        const tipo = GC.tipoSinal(s.tipo) || { icone: 'radar' };
        const acoes = (s.acoes || []).map((a, j) => ({ a, j })).filter(({ a }) => GC.acaoSinalPermitida(a)).slice(0, 2);
        const nc = NIVEL_CONF[s.confianca] || 1;
        const [prim, ...outras] = acoes;
        return `<li class="in-sinal in-sinal-${esc(s.confianca)}" style="--k:${i}">
          <div class="in-sinal-cab">
            <span class="in-sinal-ic" aria-hidden="true"><i class="ti ti-${esc(tipo.icone)}"></i></span>
            <div class="in-sinal-txt"><b class="in-sinal-tit">${esc(s.titulo)}</b><p class="in-sinal-porque">${esc(s.porque)}</p></div>
            <span class="quando in-sinal-quando">${esc(s.quando)}</span>
          </div>
          <div class="in-sinal-pe">
            ${prim ? `<button type="button" class="in-btn in-btn-maia" data-sinal="${i}" data-sinal-acao="${prim.j}">${esc(semEmoji(prim.a.rotulo))}</button>` : ''}
            <span class="in-sinal-conf" title="${s.fonteAtrasada ? 'Uma das fontes está atrasada: a confiança caiu um degrau' : 'Estimativa da Maia'}"><span class="so-leitor">${esc(GC.CONFIANCA_SINAL[s.confianca])}</span><span aria-hidden="true">confiança</span><i aria-hidden="true">${[1, 2, 3].map((n) => `<s class="${n <= nc ? 'on' : ''}"></s>`).join('')}</i></span>
            <details class="in-sinal-mais" data-flutua>
              <summary class="in-btn in-btn-ic" aria-label="Mais opções deste aviso"><i class="ti ti-dots" aria-hidden="true"></i></summary>
              <div class="in-sinal-menu">
                ${outras.map(({ a, j }) => `<button type="button" data-sinal="${i}" data-sinal-acao="${j}">${esc(semEmoji(a.rotulo))}</button>`).join('')}
                <button type="button" data-sinal="${i}" data-sinal-dispensar="aviso">Dispensar este aviso por 24 h</button>
                <button type="button" data-sinal="${i}" data-sinal-dispensar="tipo">Não mostrar avisos deste tipo por 7 dias</button>
              </div>
            </details>
          </div>
        </li>`;
      };
      const total = estado.sinaisTotal || lista.length;
      return `<section class="in-bloco in-cartao-base in-sinais" style="--i:3" aria-labelledby="in-sinais-tit">
        <header class="in-maia-cab">
          <span class="maia-orbe" aria-hidden="true"><i class="ic-maia"></i></span>
          <div><h3 id="in-sinais-tit">A Maia vê chegando</h3><span>pela previsão, estoque, agenda e histórico</span></div>
        </header>
        <p class="in-balao-maia"><span class="in-digitando" aria-hidden="true"><i></i><i></i><i></i></span><span class="in-balao-txt">${pedacos(falaDaMaia(clima, lista, total))} <span class="mono">${esc(hora)}</span></span></p>
        <ul class="in-sinais-lista">${lista.map(linha).join('')}</ul>
        <p class="in-sinais-pe">Nada vira demanda sem você passar.${total > lista.length ? ` <button type="button" class="in-link" data-sinais-todos>Ver os ${total}</button>` : ''}</p>
        <button type="button" class="in-campo-maia" data-perguntar-frente><span>Pergunte o que vem pela frente</span><span class="btn-circ escuro" aria-hidden="true"><i class="ti ti-arrow-up-right"></i></span></button>
      </section>`;
    }

    function baseHtml({ primeiro, agora, atalhos, dec, grandes, emDia }) {
      const numeros = grandes.length
        ? `<div class="in-grade">${grandes.map((c) => cartaoHtml(c, true)).join('')}</div>`
        : `<p class="in-hoje-nada"><i class="ti ti-circle-check" aria-hidden="true"></i> Nenhum dos seus módulos pede atenção agora.</p>`;
      return `${topoV2Html({ agora, atalhos })}
        <div class="in-base-grade">
          <div class="in-col in-col-a">
            ${destaqueHtml()}
            ${estado.mostrarAlertas ? numerosHtml() : ''}
            <section class="in-numeros in-bloco" style="--i:2" aria-label="Pedem atenção">${numeros}</section>
            ${tempoHtml()}
          </div>
          <div class="in-col in-col-b">
            ${dec ? `<div class="in-bloco" style="--i:2">${decisoesHtml(dec)}</div>` : ''}
            ${sinaisHtml()}
            ${agendaHtml()}
          </div>
          <div class="in-col in-col-c">
            ${mapaHtml()}
            ${emDiaCartaoHtml(emDia)}
          </div>
        </div>`;
    }

    // Troca o Início pelo HTML novo deixando o encaixe do Painel ([data-painel-slot], com a grade) onde está: muda a
    // classe da raiz e os irmãos do encaixe e da moldura dele. Sem encaixe no velho ou no novo, não faz nada (false).
    function trocarEmVoltaDoEncaixe(html) {
      const raiz = el.firstElementChild;
      const slot = raiz && raiz.matches('.in') ? raiz.querySelector(':scope > .in-moldura > [data-painel-slot]') : null;
      if (!slot || !slot.firstElementChild) return false;
      const tpl = document.createElement('template');
      tpl.innerHTML = html;
      const nova = tpl.content.firstElementChild;
      const novoSlot = nova && nova.matches('.in') ? nova.querySelector(':scope > .in-moldura > [data-painel-slot]') : null;
      if (!novoSlot || el.children.length !== 1) return false;
      // Os irmãos de `fica` passam a ser os de `modelo` (o lugar de cada um em volta dele se mantém).
      const trocarIrmaos = (fica, modelo) => {
        [...fica.parentNode.childNodes].forEach((n) => { if (n !== fica) n.remove(); });
        const antes = []; const depois = []; let passou = false;
        [...modelo.parentNode.childNodes].forEach((n) => { if (n === modelo) passou = true; else (passou ? depois : antes).push(n); });
        fica.before(...antes);
        fica.after(...depois);
      };
      if (raiz.className !== nova.className) raiz.className = nova.className;
      trocarIrmaos(slot, novoSlot);
      trocarIrmaos(slot.parentNode, novoSlot.parentNode);
      return true;
    }
    function desenhar(entrada) {
      if (!estado) return;
      const { usuario, cartoes, outros, atalhos, agora, modo, hoje } = estado;
      const lista = modo === 'lista' && !cartoesNestaVisita;
      const primeiro = usuario && usuario.nome ? usuario.nome.split(' ')[0] : '';
      itensHoje = [];
      primeiroBotao = true;
      // No modo Lista as decisões já entram na lista "Hoje"; nos cartões, viram o bloco ao lado dos números.
      const dec = lista ? null : cartoes.find((c) => c.id === 'decisoes');
      const { grandes, emDia } = GC.separarCartoesInicio(cartoes.filter((c) => c.id !== 'decisoes'));
      // O retrato da v2 (clima, Pulso, números) vale para os modos sem lista; a grade o refaz em montarBlocos.
      if (!lista && !estado.painel) v2 = dadosV2();
      let corpoHtml;
      if (lista) corpoHtml = capaHtml({ lista, primeiro, agora, hoje, atalhos }) + listaHtml(hoje);
      // Com a grade de widgets (perfil com mapa): o Início é o painel. Sem ela (a assessoria), as colunas de antes.
      else if (estado.painel) corpoHtml = gradeHtml({ primeiro, agora, atalhos });
      else if (cartoes.length || estado.mapa || estado.agenda || (estado.sinais && estado.sinais.length)) corpoHtml = baseHtml({ primeiro, agora, atalhos, dec, grandes, emDia });
      else {
        corpoHtml = `${topoHtml({ primeiro, agora, atalhos })}<section class="in-vazio" aria-labelledby="in-vazio-tit">
          <h3 id="in-vazio-tit">Nenhum cartão nesta tela ainda</h3>
          <p>Escolha as funções que você usa todo dia e cada uma vira um cartão com o número do momento.</p>
          <button type="button" class="btn-primario" data-mudar-vazio><i class="ti ti-layout-grid" aria-hidden="true"></i> Escolher os cartões</button>
        </section>`;
      }
      // Nos cartões, as outras funções estão no lançador "Todas as funções" (botão Funções do menu).
      const todas = lista ? [...cartoes.map((c) => ({ id: c.id, nome: c.nome, emoji: c.emoji })), ...outros] : [];
      // O campo da Maia: o redesenho (números que mudaram) guarda o que foi digitado e o foco.
      const campoAntes = el.querySelector('#in-maia-pergunta');
      const digitado = campoAntes ? campoAntes.value : '';
      const comFoco = !!campoAntes && document.activeElement === campoAntes;
      const cursor = comFoco ? campoAntes.selectionStart : null;
      // O mesmo para o menu das visualizações: o item com foco volta a ter foco depois do redesenho.
      const focoVm = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-vm]') && el.contains(document.activeElement)
        ? (document.activeElement.dataset.vistaOp ? `[data-vista-op="${CSS.escape(document.activeElement.dataset.vistaOp)}"]` : document.activeElement.matches('[data-vm-gerir]') ? '[data-vm-gerir]' : '[data-vm-abrir]')
        : null;
      // O momento da vitrine roda só na primeira entrada da sessão; a cascata, a cada entrada.
      const momento = entrada && !momentoFeito;
      if (momento) momentoFeito = true;
      const novoHtml = `<div class="in${lista ? ' in-modo-lista' : ' in-base in-v2'}${entrada ? ' in-entra' : ''}${momento ? ' in-momento' : ''}">
        ${corpoHtml}
        <footer class="in-pe">
          ${todasHtml(todas, lista)}
          <div class="in-pe-acoes">
            <button type="button" class="in-pe-btn" data-mudar><i class="ti ti-layout-grid" aria-hidden="true"></i> Mudar a minha tela</button>
            ${estado.temPessoal ? '<button type="button" class="in-pe-btn" data-padrao><i class="ti ti-restore" aria-hidden="true"></i> Voltar ao padrão</button>' : ''}
          </div>
        </footer>
      </div>`;
      // A cada passo da cidade, só o que está em volta do encaixe do Painel muda de lugar: o encaixe fica, com a grade
      // emprestada dentro. Tirar a grade e pôr de volta (o innerHTML apagava o encaixe) fazia o navegador refazer o
      // estilo e o layout dos ~1000 elementos dela a cada passo. Na entrada (e sem grade), o innerHTML de sempre.
      if (entrada || !trocarEmVoltaDoEncaixe(novoHtml)) {
        // O que está no encaixe do Painel é emprestado (o #widgets): volta ao dono antes de o innerHTML apagá-lo.
        const slotAntes = el.querySelector('[data-painel-slot]');
        if (slotAntes && slotAntes.firstElementChild && aoAntesDeDesenhar) aoAntesDeDesenhar();
        el.innerHTML = novoHtml;
      }
      // Os cliques dos blocos (no topo, na lista ou dentro da grade de widgets, que se redesenha sozinha) são por
      // delegação, ligados uma vez só (ligarDelegacao, abaixo).
      el.querySelectorAll('[data-atalho]').forEach((b) => b.addEventListener('click', () => aoPerguntar(atalhos[+b.dataset.atalho].pergunta || atalhos[+b.dataset.atalho].nome)));
      const form = el.querySelector('[data-maia-form]');
      if (form && digitado) form.pergunta.value = digitado;
      if (form && comFoco) { form.pergunta.focus(); if (cursor != null) form.pergunta.setSelectionRange(cursor, cursor); }
      if (focoVm) { const x = el.querySelector(focoVm); if (x) x.focus(); }
      if (form) form.addEventListener('submit', (ev) => { ev.preventDefault(); const t = form.pergunta.value.trim(); if (t) { form.pergunta.value = ''; aoPerguntar(t); } });
      const alt = el.querySelector('[data-alternar]');
      if (alt) alt.addEventListener('click', () => { cartoesNestaVisita = !cartoesNestaVisita; desenhar(); const x = el.querySelector('[data-alternar]'); if (x) x.focus(); });
      el.querySelector('[data-mudar]').addEventListener('click', aoMudarTela);
      const mudarVazio = el.querySelector('[data-mudar-vazio]');
      if (mudarVazio) mudarVazio.addEventListener('click', aoMudarTela);
      const padrao = el.querySelector('[data-padrao]');
      if (padrao) padrao.addEventListener('click', aoVoltarPadrao);
      // A grade chega ao encaixe (js/app/telas.js) e os blocos do Início ganham o conteúdo de agora.
      if (aoDesenhar) aoDesenhar(el);
      if (emGrade()) { refrescarBlocos(); vigiarMaia(); }
      if (entrada && GC.efeitos) {
        // Texto que entra (identidade-visual/proposta-v2.md, §4): a saudação letra a letra, a manchete palavra a palavra.
        GC.efeitos.texto(el.querySelector('.in-ola-tit'), { por: 'letra' });
        GC.efeitos.texto(el.querySelector('.in-manchete'), { por: 'palavra' });
      }
      // A grade se redesenha a cada passo da cidade: a cascata de entrada (e o momento) valem só para a chegada,
      // senão os blocos entrariam de novo a cada redesenho. Atrás da tela de abertura, a entrada fica parada
      // (html.abrindo, css/efeitos.css) e a contagem e a janela de 2,6 s só começam quando ela sai.
      if (entrada) {
        const comecar = () => { contarNumeros(el); fimDaEntrada(); };
        if (GC.abertura) GC.abertura.depois(comecar); else comecar();
      }
    }
    let fimEntrada = null;
    // Fim da janela de entrada (ou da onda da troca de clima): tira as classes e remonta os blocos sem a contagem
    // e sem as letras soltas, para o próximo redesenho da grade não recomeçar nada.
    function fimDaEntrada(ms = 2600) {
      clearTimeout(fimEntrada);
      fimEntrada = setTimeout(() => {
        const r = el.querySelector('.in');
        if (r) r.classList.remove('in-entra', 'in-momento', 'in-onda');
        animando = false;
        if (estado && emGrade()) montarBlocos();
      }, ms);
    }
    // Falar o resumo (o botão do topo ou o do bloco de saudação).
    function alternarOuvir() {
      if (!podeOuvir()) return;
      if (falando) { GC.falaMaia.parar(); return; }
      falando = true; desenhar(); focarOuvir();
      GC.falaMaia.falar(GC.textoAssistente ? GC.textoAssistente(GC.textoResumoFalado(estado)) : GC.textoResumoFalado(estado), { aoFim: () => { falando = false; desenhar(); focarOuvir(); } });
    }
    // A troca de clima chega em onda: os blocos se refazem em cascata, a manchete entra de novo letra a letra e os
    // números contam até o valor novo (css/efeitos.css, .in-onda).
    function ondaDoClima() {
      marcarSegsClima();
      if (!estado || !el.querySelector('.in-v2')) return;
      animando = true;
      const r = el.querySelector('.in');
      if (r) { r.classList.remove('in-onda'); void r.offsetWidth; r.classList.add('in-onda'); }
      if (emGrade()) { montarBlocos(); refrescarBlocos(); } else desenhar();
      fimDaEntrada(2200);
    }
    function marcarSegsClima() {
      const c = GC.climaCidade ? GC.climaCidade.atual() : 'normal';
      document.querySelectorAll('[data-clima-forcar]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.climaForcar === c)));
    }

    // Cliques dos blocos por delegação (uma vez): valem no topo, na lista e dentro da grade, que se redesenha.
    function ligarDelegacao() {
      el.addEventListener('click', (ev) => {
        const t = ev.target;
        // O seletor de visualizações e o sino das notificações (no topo).
        if (t.closest('[data-vm-abrir]')) { abrirVm(!vmAberto); return; }
        const vop = t.closest('[data-vista-op]');
        if (vop) {
          abrirVm(false, { foco: false });
          if (vop.getAttribute('aria-checked') !== 'true') aoModo('vista', vop.dataset.vistaOp);
          const b = el.querySelector('[data-vm-abrir]'); if (b) b.focus();
          return;
        }
        if (t.closest('[data-vm-gerir]')) { abrirVm(false, { foco: false }); aoModo('gerenciar-vistas'); return; }
        if (t.closest('[data-notificacoes]')) { aoModo('notificacoes'); return; }
        const pn = t.closest('[data-painel]');
        if (pn) {
          const editando = aoPainel ? aoPainel(pn.dataset.painel) : null;
          // Personalizar liga e desliga a edição sem redesenhar o Início (os widgets ficam onde estão).
          if (pn.dataset.painel === 'editar' && typeof editando === 'boolean') {
            GC.marcarBotaoEditarInicio(pn, editando);
          }
          return;
        }
        // Sinais: a ação (pelo índice no sinal) ou dispensar; "Ver os N" pergunta à Maia.
        const sn = t.closest('[data-sinal]');
        if (sn) {
          const s = (estado.sinais || [])[+sn.dataset.sinal];
          if (!s) return;
          const menu = sn.closest('details');
          if (menu) menu.open = false;
          if (sn.dataset.sinalDispensar) aoSinal(s, null, sn.dataset.sinalDispensar);
          else aoSinal(s, s.acoes[+sn.dataset.sinalAcao]);
          return;
        }
        if (t.closest('[data-sinais-todos], [data-perguntar-frente]')) { aoPerguntar('O que dá para antecipar?'); return; }
        // Identidade v2: ouvir, os botões da saudação, as placas, o ▶ das 48 horas e o clima da demonstração.
        if (t.closest('[data-ouvir]')) { alternarOuvir(); return; }
        const hr = t.closest('[data-heroi]');
        if (hr) { agirNoHeroi(hr.dataset.heroi); return; }
        const pl = t.closest('[data-placa]');
        if (pl) { agirNoHeroi(pl.dataset.placa); return; }
        if (t.closest('[data-48-tocar]')) { tocar(); return; }
        const cf = t.closest('[data-clima-forcar]');
        if (cf) { forcarClima(cf.dataset.climaForcar); return; }
        const it = t.closest('[data-item]');
        if (it) { aoItem(itensHoje[+it.dataset.item]); return; }
        const dia = t.closest('[data-dia]');
        if (dia) {
          diaAgenda = +dia.dataset.dia; redesenharBlocos();
          const x = el.querySelector(`[data-dia="${diaAgenda}"]`); if (x) x.focus();
          return;
        }
        if (t.closest('[data-esperam]')) {
          esperamAbertos = true; redesenharBlocos();
          const x = el.querySelector('#in-sem-tit'); if (x) { const b = x.closest('.in-bloco'); b.setAttribute('tabindex', '-1'); b.focus({ preventScroll: true }); }
          return;
        }
        if (t.closest('[data-dec-todas]')) {
          decisoesTodas = !decisoesTodas; redesenharBlocos();
          const x = el.querySelector('[data-dec-todas]'); if (x) x.focus();
          return;
        }
        const ab = t.closest('[data-abrir]');
        if (ab) { aoAbrir(ab.dataset.abrir); return; }
        const md = t.closest('[data-modo]');
        if (md) { aoModo(md.dataset.modo); return; }
        const br = t.closest('[data-bairro]');
        if (br) { aoModo('bairro', br.dataset.bairro); return; }
        // O cartão da Linha do tempo abre a tela por qualquer ponto (os botões dele levam cada um ao seu lugar).
        const tempo = t.closest('[data-tempo-cartao]');
        if (tempo && !t.closest('a, button, summary')) { const a = tempo.querySelector('[data-tempo-abrir]'); if (a) a.click(); }
      });
      // O menu das visualizações pelo teclado: setas, Home e End andam; Esc fecha e volta ao botão; Tab fecha.
      el.addEventListener('keydown', (ev) => {
        if (!ev.target.closest || !ev.target.closest('[data-vm]')) return;
        if (ev.target.matches('[data-vm-abrir]') && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { ev.preventDefault(); abrirVm(true); return; }
        if (!vmAberto) return;
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); abrirVm(false); return; }
        if (ev.key === 'Tab') { abrirVm(false, { foco: false }); return; }
        const itens = itensVm();
        const i = itens.indexOf(document.activeElement);
        const ir = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: itens.length - 1 }[ev.key];
        if (ir == null || !itens.length) return;
        ev.preventDefault();
        itens[(ir + itens.length) % itens.length].focus();
      });
      // A régua das 48 horas: arrastar para o ▶ e mostra a hora escolhida.
      el.addEventListener('input', (ev) => {
        const r = ev.target.closest && ev.target.closest('[data-48-regua]');
        if (!r) return;
        pararTocar();
        aplicarHora(+r.value);
      });
      // O ⋯ do aviso: um aberto por vez (o toggle não sobe: escuta na captura); Esc fecha e devolve o foco ao botão
      // (antes do Esc geral, que fecharia a tela); sair do menu com o teclado fecha.
      el.addEventListener('toggle', (ev) => {
        const d = ev.target;
        if (!d.classList || !d.classList.contains('in-sinal-mais') || !d.open) return;
        el.querySelectorAll('.in-sinal-mais[open]').forEach((x) => { if (x !== d) x.open = false; });
      }, true);
      el.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        const d = ev.target.closest && ev.target.closest('.in-sinal-mais[open]');
        if (!d) return;
        ev.stopPropagation();
        d.open = false;
        d.querySelector('summary').focus();
      });
      // As 48 horas: a dica preta no bairro (ponteiro e foco do teclado) e a pílula sobre a barra apontada.
      const perto = (ev, sel) => (ev.target && ev.target.closest ? ev.target.closest(sel) : null);
      el.addEventListener('pointerover', (ev) => {
        const p = perto(ev, '[data-b48]'); if (p) { mostrarDicaBairro(p); return; }
        const b = perto(ev, '.in-48-barra'); if (b) mostrarDicaBarra(b);
      });
      el.addEventListener('pointerout', (ev) => {
        const p = perto(ev, '[data-b48]');
        if (p && document.activeElement !== p) { const q = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('[data-b48]') : null; if (!q) mostrarDicaBairro(null); }
        if (perto(ev, '.in-48-barra')) mostrarDicaBarra(null);
      });
      el.addEventListener('focusin', (ev) => { const p = perto(ev, '[data-b48]'); if (p) mostrarDicaBairro(p); });
      el.addEventListener('focusout', (ev) => { if (perto(ev, '[data-b48]')) mostrarDicaBairro(null); });
      el.addEventListener('focusout', (ev) => {
        const d = ev.target.closest && ev.target.closest('.in-sinal-mais[open]');
        if (d && ev.relatedTarget && !d.contains(ev.relatedTarget)) d.open = false;
      });
    }
    ligarDelegacao();

    // As ações da saudação e das placas (os mesmos caminhos de sempre: alertas, Ronda, decisões, indicadores).
    function agirNoHeroi(id) {
      if (id === 'ouvir') return alternarOuvir();
      if (id === 'gabinete') { const s = salaDeCrise(); if (s) s.click(); else aoAbrir('crise'); return; }
      if (id === 'decisoes') { const b = el.querySelector('#in-decisoes'); if (b) { b.scrollIntoView({ block: 'center', behavior: GC.efeitos && GC.efeitos.ativos() ? 'smooth' : 'auto' }); b.focus({ preventScroll: true }); } return; }
      if (id === 'previsao') {
        const b = el.querySelector('[data-previsao]');
        if (!b) return;
        const suave = !!(GC.efeitos && GC.efeitos.ativos());
        b.scrollIntoView({ block: 'center', behavior: suave ? 'smooth' : 'auto' });
        setTimeout(() => { if (!tocando) tocar(); const x = el.querySelector('[data-48-tocar]'); if (x) x.focus({ preventScroll: true }); }, suave ? 600 : 0);
        return;
      }
      if (id === 'fichas') { if (aoPainel) aoPainel('fichas'); return; }
      if (id === 'secretarias') { aoAbrir('secretaria'); return; }
      aoModo(id); // alertas, ronda
    }
    // Demonstração: força o clima nesta aba (js/clima-cidade.js); a onda vem pelo aoMudar.
    function forcarClima(c) {
      if (!GC.climaCidade || !GC.climaCidade.forcar) return;
      GC.climaCidade.forcar(c);
      marcarSegsClima();
    }
    if (GC.climaCidade && GC.climaCidade.aoMudar) {
      GC.climaCidade.aoMudar(() => {
        marcarSegsClima();
        if (!estado) return;
        if (el.hidden) { if (emGrade()) montarBlocos(); return; }
        ondaDoClima();
      });
    }
    // O seletor de clima também no menu Demonstração (o ⋯ do avatar), montado aqui para não mexer no index.html.
    (function ligarDemoClima() {
      if (typeof document === 'undefined') return;
      const grupo = document.querySelector('#menu-mais .mais-demo');
      if (!grupo || grupo.querySelector('.in-demo-menu')) return;
      const caixa = document.createElement('div');
      caixa.className = 'in-demo-menu';
      caixa.innerHTML = `<span class="item-mais-campo in-demo-menu-rot">Momento da cidade</span>${segClimaHtml('in-seg-menu')}`;
      const linha = grupo.querySelector('#perfil-desc');
      if (linha) linha.after(caixa); else grupo.appendChild(caixa);
      caixa.addEventListener('click', (ev) => { const b = ev.target.closest('[data-clima-forcar]'); if (b) forcarClima(b.dataset.climaForcar); });
    }());

    // O que a v2 lê fora do estado (clima, Pulso, resolvidas): mudou, só os blocos se refazem.
    let ultimaExtra = '';
    const extraV2 = () => {
      const st = GC.storeAtual;
      const m = GC.climaCidade ? GC.climaCidade.medida() : null;
      const todas = st && st.todas ? st.todas() : [];
      return [GC.climaCidade ? GC.climaCidade.atual() : '', m && m.pulso, todas.filter((o) => o.status === 'resolvida').length, todas.filter(aberta).length, todas.filter((o) => o.equipeId && aberta(o)).length].join('|');
    };
    const assinatura = (e) => JSON.stringify([e.modo, e.manchete, e.cartoes, e.hoje && e.hoje.grupos.map((g) => g.itens.map((i) => [i.chave, i.urgencia, i.texto])), e.temPessoal, e.hub, e.alertas, e.mapa && e.mapa.bairros.map((b) => [b.n, b.criticas]), e.agenda && e.agenda.map((x) => [x.titulo, x.emDias]), e.painel && [e.painel.vista, e.painel.n, e.painel.fichas], e.tempo && [e.tempo.abertas, e.tempo.pico.n, e.tempo.criticasHoje, e.tempo.serie.length], e.sinais && e.sinais.map((s) => [s.id, s.quando, s.confianca]), e.sinaisTotal]);

    return {
      // Entrar no Início (vindo de outra tela) volta à lista, se o modo for Lista. Só aqui a tela entra com movimento.
      mostrar(e) { estado = e; lerNotificacoes(e); ultimos = {}; etqDoComeco = true; cartoesNestaVisita = false; decisoesTodas = false; esperamAbertos = false; diaAgenda = 0; animando = true; pararTocar(); ultimaExtra = extraV2(); desenhar(true); },
      // O módulo "Esperam a sua decisão" aberto de outro lugar: leva ao bloco.
      focarDecisoes() { const b = el.querySelector('#in-decisoes'); if (b) { b.scrollIntoView({ block: 'start' }); b.focus({ preventScroll: true }); } },
      // A cada render: só redesenha se algo mudou (não perde o texto digitado para a Maia).
      atualizar(e) {
        const antes = estado ? assinatura(estado) : '';
        estado = e; lerNotificacoes(e);
        if (assinatura(e) !== antes) { ultimaExtra = extraV2(); desenhar(); return; }
        const x = extraV2();
        if (x !== ultimaExtra) { ultimaExtra = x; redesenharBlocos(); }
      },
      trocarModo: aoTrocarModo,
    };
  };
})(window.GC = window.GC || {});
