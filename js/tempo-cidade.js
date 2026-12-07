(function (GC) {
  // Tela Linha do tempo (js/tela-tempo.js) e o cartão do Início: só lógica, sem DOM, testável em Node.
  // Tudo sai das mesmas fontes da linha do tempo do mapa: GC.abertasEm, GC.historicoEm/historicoDias/historicoDoDia
  // (js/linha-tempo.js) e GC.compararPeriodos (js/linha-tempo-indicadores.js). Nada aqui é gerado só para a tela.
  const MIN = 60000;
  const HORA = 60 * MIN;
  const DIA = 24 * HORA;
  const passa = (filtro) => (o) => !filtro || filtro(o);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // Janela da curva: o dia de hoje (de 5 em 5 minutos) ou os últimos 7 dias (de hora em hora), até a meia-noite.
  GC.ESCALAS_TEMPO = { dia: { rotulo: 'Hoje', passo: 5 * MIN }, semana: { rotulo: '7 dias', passo: HORA } };
  function janela(escala, agora) {
    const hoje = GC.inicioDoDia(agora);
    return escala === 'semana' ? { escala, de: hoje - 6 * DIA, ate: hoje + DIA, passo: HORA } : { escala: 'dia', de: hoje, ate: hoje + DIA, passo: 5 * MIN };
  }
  // O histórico que a janela precisa (o dia de hoje e a véspera; ou os 8 últimos dias), já cortado em agora.
  function historico(data, escala, agora) {
    return escala === 'semana' ? GC.historicoDias(data, agora, 8) : GC.historicoEm(data, agora, agora);
  }
  // O que estava aberto no instante, no recorte (filtro = a pasta do perfil, a secretaria ou o bairro escolhidos).
  const abertasEm = (t, ocorrencias, hist, filtro) => GC.abertasEm(t, ocorrencias, hist).filter(passa(filtro));

  // A curva: quantos alertas abertos em cada passo da janela, até agora (o último ponto é agora, igual ao ao vivo).
  function serie({ janela: j, ocorrencias, historico: hist, agora, filtro = null }) {
    const pts = [];
    for (let t = j.de; t < agora; t += j.passo) pts.push({ t, n: abertasEm(t, ocorrencias, hist, filtro).length });
    pts.push({ t: agora, n: abertasEm(agora, ocorrencias, hist, filtro).length });
    return pts;
  }
  const pico = (pts) => pts.reduce((a, b) => (b.n > a.n ? b : a), pts[0] || { t: 0, n: 0 });

  // Marcos da curva: abriu com urgência alta (e média, no dia), equipe em campo, resolvida (as de urgência alta)
  // e, no resto do dia, a agenda (itens { quando, titulo, local, tipo } de GC.gestao.agenda).
  // Cada marco: { t, tipo: 'critica' | 'alta' | 'campo' | 'resolvida' | 'agenda', area, bairroId, titulo }.
  function marcos({ janela: j, ocorrencias, historico: hist, agora, filtro = null, agenda = [] }) {
    const dia = j.escala === 'dia';
    const m = [];
    ocorrencias.filter(passa(filtro)).forEach((o) => {
      const base = { area: o.area, bairroId: o.bairroId, titulo: o.titulo, id: o.id };
      if (o.severidade === 'critica' || (dia && o.severidade === 'alta')) m.push(Object.assign({ t: o.criadaEm, tipo: o.severidade }, base));
      if (dia) (o.linhaTempo || []).forEach((e) => { if (/Equipe em campo/.test(e.texto)) m.push(Object.assign({ t: e.t, tipo: 'campo' }, base)); });
      if (o.resolvidaEm && o.severidade === 'critica') m.push(Object.assign({ t: o.resolvidaEm, tipo: 'resolvida' }, base));
    });
    hist.forEach((e) => {
      if (e.o.severidade !== 'critica' || (filtro && !filtro(e.o))) return;
      const base = { area: e.o.area, bairroId: e.o.bairroId, titulo: e.o.titulo, historico: true };
      m.push(Object.assign({ t: e.abre, tipo: 'critica' }, base));
      if (e.fecha <= agora) m.push(Object.assign({ t: e.fecha, tipo: 'resolvida' }, base));
    });
    if (dia) agenda.filter((x) => x.quando > agora && x.quando < j.ate).forEach((x) => m.push({ t: x.quando, tipo: 'agenda', area: null, bairroId: null, titulo: x.titulo, local: x.local || '' }));
    return m.filter((x) => x.t >= j.de && x.t <= j.ate).sort((a, b) => a.t - b.t);
  }

  // Situação de cada bairro no instante, numa escala FIXA (não relativa ao bairro mais carregado, como no mapa do
  // Início): dois instantes ficam comparáveis. Peso: urgência alta 3, média 2, baixa 1.
  GC.LIMITES_BAIRRO_TEMPO = { alta: 5, media: 2 };
  function porBairro(abertas, bairros) {
    return bairros.map((b) => {
      const doB = abertas.filter((o) => o.bairroId === b.id);
      const peso = doB.reduce((s, o) => s + (o.severidade === 'critica' ? 3 : o.severidade === 'alta' ? 2 : 1), 0);
      const criticas = doB.filter((o) => o.severidade === 'critica').length;
      const L = GC.LIMITES_BAIRRO_TEMPO;
      return { id: b.id, nome: b.nome, n: doB.length, criticas, peso, situacao: criticas ? 'critica' : peso >= L.alta ? 'alta' : peso >= L.media ? 'media' : 'ok' };
    });
  }

  // O que mudou nas 3 horas antes de t: a diferença no total e o bairro que mais subiu. Começo da janela: nada.
  function mudanca({ t, janela: j, ocorrencias, historico: hist, bairros, filtro = null, horas = 3 }) {
    const antes = Math.max(j.de, t - horas * HORA);
    if (t - antes < 30 * MIN) return null;
    const agoraL = abertasEm(t, ocorrencias, hist, filtro);
    const antesL = abertasEm(antes, ocorrencias, hist, filtro);
    const a = porBairro(agoraL, bairros);
    const b = porBairro(antesL, bairros);
    const subiu = a.map((x, k) => ({ id: x.id, nome: x.nome, delta: x.n - b[k].n, n: x.n })).sort((x, y) => y.delta - x.delta || y.n - x.n)[0];
    return { antes, delta: agoraL.length - antesL.length, subiu: subiu && subiu.delta > 0 ? subiu : null };
  }

  // O cartão do Início: a curva de hoje (de 15 em 15 minutos basta para o desenho pequeno) e três fatos.
  function resumoDoDia({ data, ocorrencias, agora, filtro = null, bairros = data.bairros }) {
    const j = Object.assign(janela('dia', agora), { passo: 15 * MIN });
    const hist = historico(data, 'dia', agora);
    const pts = serie({ janela: j, ocorrencias, historico: hist, agora, filtro });
    const ms = marcos({ janela: j, ocorrencias, historico: hist, agora, filtro });
    return {
      de: j.de, ate: j.ate, agora, serie: pts, pico: pico(pts),
      abertas: pts[pts.length - 1].n,
      mudanca: mudanca({ t: agora, janela: j, ocorrencias, historico: hist, bairros, filtro }),
      criticasHoje: ms.filter((m) => m.tipo === 'critica').length,
      marcos: ms.filter((m) => m.tipo === 'critica' || m.tipo === 'resolvida'),
    };
  }

  // ---- Comparar períodos ----
  // Curva de um período para a vista "Curvas": um dia só, abertos a cada hora (25 pontos, 00h a 24h); mais de um
  // dia, os alertas que abriram em cada dia (a mesma conta do "Alertas abertos" de GC.resumoPeriodo).
  function serieDoPeriodo(data, p, ocorrencias, agora, filtro = null) {
    const ok = passa(filtro);
    if (p.dias === 1) {
      const hist = GC.historicoEm(data, p.inicio + 12 * HORA, agora);
      const pts = [];
      for (let k = 0; k <= 24; k++) {
        const t = Math.min(p.inicio + k * HORA, p.inicio + DIA - MIN);
        if (t > agora) break;
        pts.push(GC.abertasEm(t, ocorrencias, hist).filter(ok).length);
      }
      return pts;
    }
    const pts = [];
    for (let d = p.inicio; d < p.fim; d = GC.inicioDoDia(d + DIA + HORA)) {
      const fim = Math.min(d + DIA, agora);
      const doHist = GC.historicoAte(GC.historicoDoDia(data, d), agora).filter((e) => e.abre >= d && e.abre < fim && ok(e.o)).length;
      pts.push(doHist + ocorrencias.filter((o) => o.criadaEm >= d && o.criadaEm < fim && ok(o)).length);
    }
    return pts;
  }

  // Variação no formato da comparação do mapa: "+2 p.p." para percentual; "+35 (+23%)" para contagem e tempo.
  const fmt = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : String(v));
  const sinal = (d) => (d > 0 ? '+' : '−');
  function variacao(l) {
    if (l.delta === 0) return 'igual';
    if (l.unidade === '%') return `${sinal(l.delta)}${fmt(Math.abs(l.delta))} p.p.`;
    return `${sinal(l.delta)}${fmt(Math.abs(l.delta))}${l.unidade}${l.b ? ` (${l.pct > 0 ? '+' : '−'}${Math.abs(l.pct)}%)` : ''}`;
  }
  // Variação de uma contagem (secretaria, bairro): "+11 (+27%)" ou "igual".
  const variacaoContagem = (a, b) => (a === b ? 'igual' : `${sinal(a - b)}${Math.abs(a - b)}${b ? ` (${sinal(a - b)}${Math.round((Math.abs(a - b) / b) * 100)}%)` : ''}`);
  // Mudança relativa (até 100), para a barra e para achar o indicador que mais mudou.
  const relativa = (l) => (!l.delta ? 0 : l.unidade === '%' ? Math.abs(l.delta) : l.b ? Math.abs(l.pct) : 100);

  // O que mais mudou entre os dois períodos: o bairro que mais subiu, o que mais caiu, a secretaria que mais mudou
  // e o indicador (fora os alertas) com a maior mudança relativa.
  function destaques(r, { semArea = false } = {}) {
    const d = [];
    const sobe = r.bairros.filter((x) => x.delta > 0)[0];
    const desce = r.bairros.filter((x) => x.delta < 0).sort((x, y) => x.delta - y.delta)[0];
    const area = r.areas.slice().sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))[0];
    const ind = r.linhas.filter((l) => !['alertas', 'criticas'].includes(l.id) && l.delta).sort((x, y) => relativa(y) - relativa(x))[0];
    if (sobe) d.push({ tipo: 'bairro', id: sobe.id, icone: 'trending-up', titulo: `${sobe.nome}: ${sinal(sobe.delta)}${Math.abs(sobe.delta)} alertas`, sub: `${sobe.a} × ${sobe.b} · onde mais subiu` });
    if (desce) d.push({ tipo: 'bairro', id: desce.id, icone: 'trending-down', titulo: `${desce.nome}: ${sinal(desce.delta)}${Math.abs(desce.delta)} alertas`, sub: `${desce.a} × ${desce.b} · onde mais caiu` });
    if (area && area.delta && !semArea) d.push({ tipo: 'area', id: area.id, icone: 'building-community', titulo: `${area.nome}: ${sinal(area.delta)}${Math.abs(area.delta)} alertas`, sub: `${area.a} × ${area.b} · a secretaria que mais mudou` });
    if (ind) d.push({ tipo: 'indicador', id: ind.id, icone: ind.icone.replace(/^ti-/, ''), titulo: `${ind.rotulo}: ${variacao(ind)}`, sub: `${fmt(ind.a)}${ind.unidade} × ${fmt(ind.b)}${ind.unidade} · ${ind.tom === 'melhor' ? 'melhorou' : 'piorou'}` });
    return d;
  }

  // Planilha da comparação (separador ";" e BOM, para abrir no Excel em português).
  function csvComparacao(r, rotuloA, rotuloB) {
    const cel = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const linhas = [['Grupo', 'Item', `Período (${rotuloA})`, `Comparação (${rotuloB})`, 'Variação'],
      ...r.linhas.map((l) => ['Indicador', l.rotulo, `${fmt(l.a)}${l.unidade}`, `${fmt(l.b)}${l.unidade}`, variacao(l)]),
      ...r.areas.map((x) => ['Secretaria', x.nome, x.a, x.b, variacaoContagem(x.a, x.b)]),
      ...r.bairros.map((x) => ['Bairro', x.nome, x.a, x.b, variacaoContagem(x.a, x.b)])];
    return `﻿${linhas.map((l) => l.map(cel).join(';')).join('\r\n')}`;
  }

  // Frase falada no fim do "O dia em 20 segundos" (passa por GC.textoAssistente na tela).
  function resumoFalado({ escala, serie: pts, marcos: ms, bairros, rotuloPico }) {
    const p = pico(pts);
    const criticas = ms.filter((m) => m.tipo === 'critica').length;
    const resolvidas = ms.filter((m) => m.tipo === 'resolvida').length;
    const pior = bairros.slice().sort((a, b) => b.criticas - a.criticas || b.n - a.n)[0];
    return `${escala === 'dia' ? 'Hoje' : 'Nos últimos sete dias'}, ${plural(criticas, 'alerta abriu', 'alertas abriram')} com urgência alta e ${plural(resolvidas, 'foi resolvido', 'foram resolvidos')}. `
      + `O pico foi de ${p.n} abertos, ${rotuloPico}. Agora são ${pts[pts.length - 1].n}${pior && pior.n ? `, e o ${pior.nome} é o bairro que mais pede atenção` : ''}.`;
  }

  GC.tempoCidade = { janela, historico, serie, pico, marcos, porBairro, mudanca, resumoDoDia, serieDoPeriodo, variacao, variacaoContagem, relativa, destaques, csvComparacao, resumoFalado, abertasEm };
})(window.GC = window.GC || {});
