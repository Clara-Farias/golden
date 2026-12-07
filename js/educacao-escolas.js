(function (GC) {
  // A rede por dentro, escola a escola (pedido de 07/12/2026: "faça tudo"). Só lógica, sem DOM.
  //   lotacao(ctx)        professores e monitores de 2027: turmas, quem fica (efetivos), o seletivo, o que ainda falta
  //   inclusao(ctx)       educação especial: alunos, monitores, salas de recursos, equipe de psicólogos e assistentes sociais
  //   merenda(ctx)        estoque por escola, escola sem merenda hoje, remanejamento, agricultura familiar e o repasse do PNAE
  //   obras(ctx)          obras em licitação nas escolas e os pedidos de manutenção
  //   tempoIntegral(ctx)  meta 6 do Plano Municipal: escolas e alunos em tempo integral
  //   diasLetivos(ctx)    os 200 dias do ano letivo, escola por escola: dias perdidos, repostos e o que falta repor
  //   riscoEvasao(ctx)    alunos com sinais de risco antes das 3 faltas seguidas (os motivos escritos ao lado)
  //   ficha(id, ctx)      tudo de uma escola numa página (aba Escolas, js/tela-educacao-escolas.js)
  //   resumo(ctx)         os números que a aba Hoje, a Maia e o Início usam
  // ctx = { ocorrencias, hoje, overrides } como em js/educacao-rede.js. Determinístico: o sorteio é pela escola (e pelo
  // dia, no que muda de um dia para o outro, como o estoque da merenda).
  // Real (Itapipoca, com fonte em FATOS): matrículas por etapa e de educação especial (Censo Escolar 2025), o seletivo
  // nº 05/2026 (688 vagas temporárias), a recomendação do MP (concurso para 1.050 cargos efetivos vagos), o piso de 2026,
  // os 70% do Fundeb, o per capita do PNAE de 2026 e os 45% da agricultura familiar, as obras em licitação, a meta 6 do
  // Plano Municipal (50% das escolas, 25% dos alunos) e os 200 dias/800 horas da LDB. O resto é simulado, e a tela diz.
  const DIA = 86400000;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const isoDe = (ms) => new Date(ms).toISOString().slice(0, 10);
  const hojeIso = (ctx) => (ctx && ctx.hoje) || (GC.relogio ? GC.relogio.hoje : isoDe(Date.now()));
  const somar = (xs, f) => xs.reduce((s, x) => s + (f ? f(x) : x), 0);
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
  const arred1 = (v) => Math.round(v * 10) / 10;
  function hash(t) { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function sorteio(semente) {
    let a = hash(semente);
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const escolher = (r, itens) => { const tot = somar(itens, (x) => x[1]); let v = r() * tot; for (const [x, p] of itens) { v -= p; if (v <= 0) return x; } return itens[itens.length - 1][0]; };

  // ---- fatos reais (só valem na cidade real) ----
  const FATOS = {
    piso2026: { valor: 5130.63, horas: 40, reajustePct: 5.4, fonte: 'Piso do magistério de 2026: R$ 5.130,63 para 40 horas (MEC, MP nº 1.334/2026)' },
    seletivo: {
      numero: '05/2026', vagas: 688, inscricoes: { de: '2026-11-12', ate: '2026-11-25' }, valorAte: 2565.32,
      funcoes: 'professores PEB I (educação infantil, anos iniciais e educação infantil indígena) e PEB II (Língua Portuguesa e Inglês, Matemática, Ciências Humanas, Educação Física e Ciências da Natureza) e monitores de apoio à pessoa com deficiência e à aprendizagem',
      fonte: 'Processo Seletivo nº 05/2026 da Prefeitura de Itapipoca: 688 vagas temporárias na Educação, inscrições de 12 a 25/11/2026',
    },
    mpConcurso: { cargos: 1050, data: '2026-07-09', quem: '4ª Promotoria de Justiça de Itapipoca', fonte: 'MPCE, 09/07/2026: recomendação de concurso para 1.050 cargos efetivos vagos e fim do temporário em função permanente' },
    fundeb70: { pct: 70, fonte: 'Lei nº 14.113/2020, art. 26: pelo menos 70% do Fundeb na remuneração dos profissionais da educação' },
    pnae: {
      perCapita: { creche: 1.57, pre: 0.82, fundamental: 0.57, eja: 0.57, integral: 1.57, aee: 0.78 },
      fonte: 'Resolução CD/FNDE nº 1, de 18/02/2026 (per capita do PNAE)',
      agriculturaFamiliarPct: 45, fonteAF: 'Lei nº 15.226/2025: pelo menos 45% do PNAE na agricultura familiar, desde 2026',
      licitacao: { numero: '26.06.04-PE', valor: 1883896, objeto: 'biscoitos para a merenda', abertura: '2026-07-06', fonte: 'PNCP, Edital 26.06.04-PE/2026' },
    },
    obras: [
      { nome: 'Dr. Geraldo Gomes de Azevedo', tipo: 'Construção da escola de tempo integral', licitacao: 'Concorrência 26.06.08-CE', abertura: '2026-07-30', integral: true },
      { nome: 'Jerônimo de Freitas Guimarães', tipo: 'Requalificação e ampliação', licitacao: 'Concorrência 26.06.09-CE', abertura: '2026-07-23' },
      { nome: 'Teófilo Pires Chaves', tipo: 'Requalificação e ampliação (localidade de Bastiões)', licitacao: 'Concorrência de 2026', abertura: null },
    ],
    fonteObras: 'Licitações da Secretaria de Educação Básica de Itapipoca (TCE-CE, julho de 2026)',
    meta6: { escolasPct: 50, alunosPct: 25, fonte: 'Plano Municipal de Educação (Lei nº 22/2015), meta 6: tempo integral em 50% das escolas e 25% dos alunos' },
    jornadaIntegral: { semanal: 35, anual: 1400, fonte: 'Parecer CMEI nº 07/2024 (Política Municipal de Tempo Integral): 35 horas por semana e 1.400 por ano' },
    ldb: { dias: 200, horas: 800, fonte: 'LDB (Lei nº 9.394/1996), art. 24: 200 dias letivos e 800 horas por ano' },
    lei13935: { fonte: 'Lei nº 13.935/2019: psicólogos e assistentes sociais nas redes públicas de educação básica', mp: 'MPCE, Ofício Circular nº 0059/2026: consulta aos municípios sobre a lei' },
    especial: 'Matrículas de educação especial por escola: Censo Escolar 2025 (INEP)',
  };
  GC.FATOS_ESCOLAS_REAIS = FATOS;
  const real = () => !!(GC.cidade && GC.cidade.real);

  // ---- a rede ----
  const R = () => GC.redeEducacao;
  const M = () => GC.matriculasRede;
  const escolas = () => ((GC.data && GC.data.educacao && GC.data.educacao.escolas) || []);
  const escolaDe = (id) => escolas().find((e) => e.id === id) || null;
  const bairroDe = (id) => ((GC.data && GC.data.bairros) || []).find((b) => b.id === id) || null;
  const lugarDe = (e) => e.distrito || (bairroDe(e.bairroId) || {}).nome || '';
  const rural = (e) => (R() ? R().rural(e) : /serra|lagoa|porto|rural|distrito/.test(e.bairroId));
  const distancia = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));
  const nomeCurto = (n) => { const t = String(n || '').replace(/^(EEB|CEI|EMEF|CMEI|EM)\s+/i, ''); return /^d[aeo]s?\s/i.test(t) ? String(n) : t; };
  // Etapas do Censo; nas cidades fictícias (sem Censo), pelo tipo da escola.
  function etapasDe(e) {
    if (e.etapas) return Object.assign({ creche: 0, pre: 0, iniciais: 0, finais: 0, eja: 0, especial: 0 }, e.etapas);
    const r = sorteio(`etapas|${e.id}`);
    if (e.tipo === 'cmei') { const creche = Math.round(e.alunos * 0.45); return { creche, pre: e.alunos - creche, iniciais: 0, finais: 0, eja: 0, especial: Math.round(e.alunos * (0.025 + r() * 0.02)) }; }
    const iniciais = Math.round(e.alunos * 0.55); const pre = Math.round(e.alunos * 0.08);
    return { creche: 0, pre, iniciais, finais: e.alunos - iniciais - pre, eja: 0, especial: Math.round(e.alunos * (0.03 + r() * 0.03)) };
  }

  // ---- tempo integral (quem já é) ----
  // A rede vem passando os anos finais para o tempo integral; aqui, as escolas da sede com anos finais e parte das
  // grandes da zona rural. Nas pequenas da zona rural é onde falta (simulado; a Secretaria tem a lista).
  function integralDe(e) {
    const et = etapasDe(e);
    const r = sorteio(`integral|${e.inep || e.id}`);
    if (et.finais > 0 && !rural(e)) return { integral: true, etapas: et.iniciais > 0 && r() < 0.35 ? ['iniciais', 'finais'] : ['finais'], desde: 2023 + Math.floor(r() * 3) };
    if (et.finais > 70 && r() < 0.6) return { integral: true, etapas: et.iniciais > 0 && et.iniciais < 120 && r() < 0.3 ? ['iniciais', 'finais'] : ['finais'], desde: 2024 + Math.floor(r() * 2) };
    if (e.tipo === 'cmei' && !rural(e) && r() < 0.6) return { integral: true, etapas: ['creche', 'pre'], desde: 2022 };
    if (!rural(e) && et.iniciais > 150 && r() < 0.4) return { integral: true, etapas: ['iniciais'], desde: 2025 };
    return { integral: false, etapas: [], desde: null };
  }
  const alunosIntegral = (e) => { const i = integralDe(e); const et = etapasDe(e); return i.integral ? somar(i.etapas, (k) => et[k] || 0) : 0; };

  // ---- turmas e lotação de 2027 ----
  const HORAS_AULA = 26; // professor de 40 h: 2/3 com aluno (Lei do Piso), cerca de 26 aulas por semana
  const AREAS_II = [
    { id: 'lp', nome: 'Língua Portuguesa e Inglês', aulas: 7 },
    { id: 'mat', nome: 'Matemática', aulas: 5 },
    { id: 'hum', nome: 'Ciências Humanas', aulas: 6 },
    { id: 'cn', nome: 'Ciências da Natureza', aulas: 3 },
    { id: 'ef', nome: 'Educação Física', aulas: 2 },
  ];
  const FUNCOES = [
    { id: 'infantil', nome: 'PEB I · Educação infantil', grupo: 'professor' },
    { id: 'iniciais', nome: 'PEB I · Anos iniciais', grupo: 'professor' },
    ...AREAS_II.map((a) => ({ id: a.id, nome: `PEB II · ${a.nome}`, grupo: 'professor', area: true })),
    { id: 'eja', nome: 'EJA', grupo: 'professor' },
    { id: 'monitor', nome: 'Monitor de apoio à pessoa com deficiência', grupo: 'monitor' },
  ];
  function turmasDe(e, et) {
    const ru = rural(e);
    const t = (k, tam) => (et[k] > 0 ? Math.max(1, Math.ceil(et[k] / tam)) : 0);
    return { creche: t('creche', ru ? 12 : 16), pre: t('pre', ru ? 16 : 22), iniciais: t('iniciais', ru ? 19 : 27), finais: t('finais', ru ? 25 : 33), eja: t('eja', 26) };
  }
  // Alunos de 2027 por etapa: quem renova e os pedidos novos (js/matriculas.js), na proporção das etapas de hoje.
  function alunos2027(e, vagasPorEscola) {
    const et = etapasDe(e);
    const v = vagasPorEscola && vagasPorEscola[e.id];
    const total = v ? Math.max(0, v.continuam + v.confirmados + Math.round(v.pendentes * 0.7)) + Math.round((v.mudamNaRede || 0) * 0.3) : e.alunos;
    const f = e.alunos ? total / e.alunos : 1;
    const out = {};
    ['creche', 'pre', 'iniciais', 'finais', 'eja', 'especial'].forEach((k) => { out[k] = Math.round((et[k] || 0) * f); });
    return out;
  }
  // Precisa (em professores de 40 h; PEB II em fração, pela carga das áreas) e quem fica de 2026.
  function necessidadeDe(e, et) {
    const tu = turmasDe(e, et);
    const integ = integralDe(e);
    const fIni = integ.etapas.includes('iniciais') ? 1.4 : 1;
    const fFin = integ.etapas.includes('finais') ? 1.5 : 1;
    const ap = apoioDe(e, et);
    const n = { infantil: tu.creche + tu.pre, iniciais: Math.ceil(tu.iniciais * fIni), eja: tu.eja, monitor: ap.monitoresPrecisa };
    AREAS_II.forEach((a) => { n[a.id] = arred1((tu.finais * a.aulas * fFin) / HORAS_AULA); });
    return { turmas: tu, precisa: n };
  }
  // Educação especial: quem precisa de apoio de monitor (1 monitor para até 3 alunos na mesma escola).
  function apoioDe(e, et) {
    const r = sorteio(`apoio|${e.inep || e.id}`);
    const alunos = et.especial || 0;
    const precisam = Math.round(alunos * (0.3 + r() * 0.12));
    return { alunos, precisam, monitoresPrecisa: Math.ceil(precisam / 3) };
  }

  let cacheLot = null;
  function lotacao(ctx = {}) {
    const hoje = hojeIso(ctx);
    const chave = `${hoje}|${escolas().length}|${M() ? M().pedidos(ctx).length : 0}`;
    if (cacheLot && cacheLot.chave === chave && !ctx.semCache) return cacheLot.v;
    const vs = M() ? Object.fromEntries(M().vagas(ctx).map((v) => [v.escolaId, v])) : {};
    const rows = escolas().map((e) => {
      const r = sorteio(`lotacao|${e.inep || e.id}`);
      const et27 = alunos2027(e, vs);
      const { turmas, precisa } = necessidadeDe(e, et27);
      // Quadro de 2026: efetivos e temporários. Na zona rural, menos efetivos (o concurso antigo lotou a sede).
      const quadro26 = e.professores || Math.round(somar(Object.entries(precisa).filter(([k]) => k !== 'monitor'), ([, v]) => v));
      const pctEf = limitar((rural(e) ? 0.42 : 0.62) + (r() - 0.5) * 0.16, 0.2, 0.85);
      const efetivos26 = Math.round(quadro26 * pctEf);
      const aposentam = r() < efetivos26 * 0.02 ? 1 : 0;
      const efetivos = efetivos26 - aposentam;
      // Os efetivos ficam nas funções da escola, na proporção do que ela precisa.
      const totPrec = somar(FUNCOES.filter((f) => f.grupo === 'professor'), (f) => precisa[f.id] || 0) || 1;
      const ef = {};
      FUNCOES.forEach((f) => { ef[f.id] = f.grupo === 'monitor' ? 0 : arred1((efetivos * (precisa[f.id] || 0)) / totPrec); });
      return { e, escolaId: e.id, escola: e.nome, lugar: lugarDe(e), rural: rural(e), bairroId: e.bairroId, alunos2027: somar(['creche', 'pre', 'iniciais', 'finais', 'eja'], (k) => et27[k]),
        turmas, precisa, efetivos: ef, efetivosTotal: efetivos, quadro26, efetivos26, temporarios26: quadro26 - efetivos26, aposentam };
    });
    // O seletivo nº 05/2026: as vagas vão para onde falta, função por função. Os candidatos escolhem a sede primeiro;
    // o que sobra sem candidato fica na zona rural mais longe (distribuição simulada; o edital tem a divisão real).
    const deficit = (row, f) => Math.max(0, (row.precisa[f] || 0) - (row.efetivos[f] || 0));
    const defFuncao = Object.fromEntries(FUNCOES.map((f) => [f.id, somar(rows, (row) => deficit(row, f.id))]));
    const defTotal = somar(Object.values(defFuncao));
    const vagasSel = real() ? FATOS.seletivo.vagas : Math.round(defTotal * 0.82);
    // Divide as vagas do seletivo pelas funções (maior resto), sem passar do que falta em cada uma.
    const cota = {};
    let resto = vagasSel;
    const fr = FUNCOES.map((f) => { const ideal = defTotal ? (vagasSel * defFuncao[f.id]) / defTotal : 0; const base = Math.min(Math.floor(ideal), Math.floor(defFuncao[f.id] * 0.97)); cota[f.id] = base; resto -= base; return [f.id, ideal - base]; });
    fr.sort((a, b) => b[1] - a[1]).forEach(([id]) => { if (resto > 0 && cota[id] < defFuncao[id]) { cota[id] += 1; resto -= 1; } });
    // Ordem de escolha: sede antes, depois zona rural do mais perto ao mais longe do centro.
    const centro = (GC.cidade && GC.cidade.centro) ? { lat: GC.cidade.centro[0], lng: GC.cidade.centro[1] } : { lat: rows[0] ? rows[0].e.lat : 0, lng: rows[0] ? rows[0].e.lng : 0 };
    const ordem = rows.slice().sort((a, b) => (a.rural - b.rural) || (distancia(a.e, centro) - distancia(b.e, centro)));
    rows.forEach((row) => { row.seletivo = {}; row.falta = {}; });
    FUNCOES.forEach((f) => {
      let disp = cota[f.id];
      ordem.forEach((row) => {
        const d = deficit(row, f.id);
        const pega = Math.min(d, disp);
        row.seletivo[f.id] = arred1(pega);
        disp = Math.max(0, disp - pega);
        row.falta[f.id] = arred1(Math.max(0, d - pega));
      });
    });
    rows.forEach((row) => {
      row.faltaProfessores = arred1(somar(FUNCOES.filter((f) => f.grupo === 'professor'), (f) => row.falta[f.id] || 0));
      row.faltaMonitores = Math.round(row.falta.monitor || 0);
      row.itens = FUNCOES.filter((f) => (row.falta[f.id] || 0) >= 0.5).map((f) => ({ funcao: f.id, nome: f.nome, falta: row.falta[f.id], aulas: f.area ? Math.round(row.falta[f.id] * HORAS_AULA) : null }));
      row.situacao = row.faltaProfessores >= 2 || row.faltaMonitores >= 2 ? 'critica' : row.faltaProfessores >= 0.5 || row.faltaMonitores >= 1 ? 'atencao' : 'ok';
      delete row.e;
    });
    const porFuncao = FUNCOES.map((f) => ({ id: f.id, nome: f.nome, grupo: f.grupo,
      precisa: Math.round(somar(rows, (row) => row.precisa[f.id] || 0)), efetivos: Math.round(somar(rows, (row) => row.efetivos[f.id] || 0)),
      seletivo: cota[f.id], falta: Math.round(somar(rows, (row) => row.falta[f.id] || 0)) }));
    const prof = porFuncao.filter((f) => f.grupo === 'professor');
    const mon = porFuncao.find((f) => f.id === 'monitor');
    const quadro26 = somar(rows, (row) => row.quadro26);
    const efetivos26 = somar(rows, (row) => row.efetivos26);
    const efetivos27 = somar(rows, (row) => row.efetivosTotal);
    const precisaProf = somar(prof, (f) => f.precisa);
    const faltaProf = somar(prof, (f) => f.falta);
    const porLugar = {};
    rows.forEach((row) => { const k = row.lugar; porLugar[k] = porLugar[k] || { nome: k, faltaProfessores: 0, faltaMonitores: 0, escolas: 0 }; porLugar[k].faltaProfessores += row.faltaProfessores; porLugar[k].faltaMonitores += row.faltaMonitores; if (row.situacao !== 'ok') porLugar[k].escolas += 1; });
    // O seletivo: inscrições de 12 a 25/11 (real); análise, resultado e convocação (simulados, pela data).
    const fs = hoje <= '2026-11-25' ? 'inscricoes' : hoje < '2026-12-15' ? 'analise' : hoje < '2027-01-20' ? 'resultado' : 'convocacao';
    const FASES_SEL = { inscricoes: 'Inscrições abertas', analise: 'Análise dos títulos', resultado: 'Resultado e escolha de vaga', convocacao: 'Convocados e lotados' };
    // Custos (estimativa): piso proporcional para o temporário; efetivo com a carreira (35% acima do piso, em média).
    const piso = FATOS.piso2026.valor;
    const encargos = 1.22;
    const anual = (mensal) => mensal * 13.33 * encargos;
    const monitorMes = 1830;
    const custoSeletivo = anual(piso) * somar(prof, (f) => f.seletivo) + anual(monitorMes) * (mon ? mon.seletivo : 0);
    const folhaProf = anual(piso * 1.35) * efetivos27 + custoSeletivo + anual(piso) * faltaProf;
    const fundeb = M() ? M().fundeb() : null;
    const receita = fundeb ? fundeb.porAnoEstimado : null;
    const v = {
      ano: 2027, horasAula: HORAS_AULA, escolas: rows,
      quadro2026: { professores: quadro26, efetivos: efetivos26, temporarios: quadro26 - efetivos26, pctTemporario: Math.round(((quadro26 - efetivos26) / Math.max(1, quadro26)) * 1000) / 10 },
      necessidade: { professores: Math.round(precisaProf), monitores: mon ? mon.precisa : 0, turmas: somar(rows, (row) => somar(Object.values(row.turmas))) },
      efetivos2027: efetivos27, aposentam: somar(rows, (row) => row.aposentam),
      porFuncao, falta: { professores: Math.round(faltaProf), monitores: mon ? mon.falta : 0, escolas: rows.filter((row) => row.situacao !== 'ok').length },
      porLugar: Object.values(porLugar).map((l) => Object.assign(l, { faltaProfessores: Math.round(l.faltaProfessores) })).sort((a, b) => b.faltaProfessores + b.faltaMonitores - a.faltaProfessores - a.faltaMonitores),
      seletivo: Object.assign({}, real() ? FATOS.seletivo : { numero: 'da demonstração', vagas: vagasSel }, { fase: fs, faseNome: FASES_SEL[fs], real: real(),
        professores: somar(prof, (f) => f.seletivo), monitores: mon ? mon.seletivo : 0 }),
      // Concurso: os cargos efetivos que faltam na Educação (o que hoje é temporário em função permanente).
      concurso: { real: real(), mp: real() ? FATOS.mpConcurso : null, cargosEducacao: Math.max(0, Math.round(precisaProf - efetivos27)),
        pctTemporario2027: Math.round(((precisaProf - efetivos27) / Math.max(1, precisaProf)) * 1000) / 10 },
      custo: { piso, seletivoAno: custoSeletivo, folhaProfessores: folhaProf, receitaFundeb: receita, minimo70: receita ? receita * 0.7 : null,
        pctFundeb: receita ? Math.round((folhaProf / receita) * 1000) / 10 : null },
    };
    cacheLot = { chave, v };
    return v;
  }

  // ---- inclusão ----
  function inclusao(ctx = {}) {
    const lot = lotacao(ctx);
    const L = Object.fromEntries(lot.escolas.map((row) => [row.escolaId, row]));
    const comSrm = (e) => { const r = sorteio(`srm|${e.inep || e.id}`); return !rural(e) ? e.alunos > 250 || r() < 0.4 : e.alunos > 200 && r() < 0.6; };
    const todas = escolas();
    const srm = todas.filter(comSrm);
    const pedidosAee = M() ? M().pedidos(ctx).filter((p) => p.aee && ['recebido', 'documento'].includes(p.situacao)) : [];
    const rows = todas.map((e) => {
      const et = etapasDe(e);
      const ap = apoioDe(e, et);
      const temSrm = comSrm(e);
      const perto = temSrm ? null : srm.map((s) => ({ escolaId: s.id, escola: s.nome, km: Math.round(distancia(e, s) * 10) / 10 })).sort((a, b) => a.km - b.km)[0] || null;
      const row = L[e.id] || {};
      const monitoresVem = Math.round((row.seletivo && row.seletivo.monitor) || 0);
      return { escolaId: e.id, escola: e.nome, lugar: lugarDe(e), bairroId: e.bairroId, rural: rural(e), alunos: ap.alunos, precisamApoio: ap.precisam,
        monitoresPrecisa: Math.round((row.precisa && row.precisa.monitor) || ap.monitoresPrecisa), monitores2027: monitoresVem, faltaMonitores: Math.round((row.falta && row.falta.monitor) || 0),
        srm: temSrm, srmPerto: perto, longeDoAee: !temSrm && ap.alunos > 0 && (!perto || perto.km > 5),
        pedidosAee: pedidosAee.filter((p) => p.opcoes[0] === e.id).length };
    }).filter((x) => x.alunos > 0 || x.pedidosAee > 0);
    const total = somar(rows, (x) => x.alunos);
    const r = sorteio(`equipe|${GC.cidade ? GC.cidade.id : 'x'}`);
    const psicologos = Math.max(2, Math.round(todas.length / 22 + r() * 2));
    const assistentes = Math.max(1, Math.round(todas.length / 30 + r() * 2));
    const alunosRede = somar(todas, (e) => e.alunos);
    return {
      real: real(), fonte: FATOS.especial, total, escolasComAlunos: rows.filter((x) => x.alunos > 0).length,
      precisamApoio: somar(rows, (x) => x.precisamApoio), monitoresPrecisa: somar(rows, (x) => x.monitoresPrecisa),
      monitores2027: somar(rows, (x) => x.monitores2027), faltaMonitores: somar(rows, (x) => x.faltaMonitores),
      salasRecursos: srm.length, escolasSemSrm: rows.filter((x) => !x.srm && x.alunos > 0).length,
      longeDoAee: rows.filter((x) => x.longeDoAee), pedidosAee: pedidosAee.length,
      equipe: { psicologos, assistentes, alunosPorPsicologo: Math.round(alunosRede / psicologos), lei: FATOS.lei13935 },
      escolas: rows.sort((a, b) => b.faltaMonitores - a.faltaMonitores || b.longeDoAee - a.longeDoAee || b.alunos - a.alunos),
    };
  }

  // ---- merenda ----
  const GRUPOS = [
    { id: 'graos', nome: 'Grãos e cereais' }, { id: 'proteina', nome: 'Proteínas' }, { id: 'hortifruti', nome: 'Frutas e verduras' },
    { id: 'leite', nome: 'Leite e derivados' }, { id: 'panificacao', nome: 'Biscoitos e pães' },
  ];
  const CARDAPIO = [
    ['Segunda', 'Cuscuz com ovo mexido e suco de caju', 'agricultura familiar: caju e ovos'],
    ['Terça', 'Baião de dois com frango e salada de tomate', 'agricultura familiar: feijão e tomate'],
    ['Quarta', 'Sopa de feijão com legumes e banana', 'agricultura familiar: banana e jerimum'],
    ['Quinta', 'Arroz, carne moída com macaxeira e salada', 'agricultura familiar: macaxeira'],
    ['Sexta', 'Mingau de milho e salada de frutas', 'agricultura familiar: milho, mamão e goiaba'],
  ];
  function merenda(ctx = {}, overrides = {}) {
    const hoje = hojeIso(ctx);
    const pf = FATOS.pnae.perCapita;
    // Escola sem água hoje (ocorrências de js/educacao-rede.js): a cozinha não funciona, a merenda vira seca.
    const semAgua = new Set(R() ? R().dia(ctx).estrutura.filter((s) => /água/.test(s.problema)).map((s) => s.escolaId) : []);
    const todas = escolas();
    const linhas = todas.map((e) => {
      const r = sorteio(`merenda|${e.inep || e.id}|${hoje}`);
      const et = etapasDe(e);
      const integ = integralDe(e);
      const refeicoes = e.alunos + alunosIntegral(e) * 2 + (e.noite ? et.eja : 0);
      const estoque = {};
      GRUPOS.forEach((g) => { const v = r(); estoque[g.id] = v < 0.007 ? 0 : v < 0.045 ? 1 + Math.floor(r() * 2) : 4 + Math.floor(r() * 18); });
      const entregaAtrasada = r() < 0.05 ? escolher(r, GRUPOS.map((g) => [g.id, g.id === 'hortifruti' ? 3 : 1])) : null;
      if (entregaAtrasada) estoque[entregaAtrasada] = Math.min(estoque[entregaAtrasada], 1);
      const ov = overrides[e.id] || {};
      Object.keys(ov.remanejado || {}).forEach((g) => { estoque[g] = Math.max(estoque[g], 5); });
      const zerados = GRUPOS.filter((g) => estoque[g.id] === 0).map((g) => g.id);
      const baixos = GRUPOS.filter((g) => estoque[g.id] > 0 && estoque[g.id] <= 2).map((g) => g.id);
      const agua = semAgua.has(e.id);
      const situacao = agua || zerados.includes('graos') || zerados.includes('proteina') ? 'sem' : zerados.length || baixos.length >= 2 ? 'pouco' : 'ok';
      return { escolaId: e.id, escola: e.nome, lugar: lugarDe(e), bairroId: e.bairroId, rural: rural(e), lat: e.lat, lng: e.lng, alunos: e.alunos, integral: integ.integral,
        refeicoes, estoque, zerados, baixos, entregaAtrasada, semAgua: agua, situacao, remanejado: ov.remanejado || null,
        motivo: agua ? 'sem água: a cozinha não funciona, merenda seca' : zerados.length ? `acabou: ${zerados.map((g) => GRUPOS.find((x) => x.id === g).nome.toLowerCase()).join(', ')}` : baixos.length ? `pouco: ${baixos.map((g) => GRUPOS.find((x) => x.id === g).nome.toLowerCase()).join(', ')}` : '' };
    });
    // Remanejar: a escola mais perto com sobra do que acabou (mais de 12 dias).
    linhas.forEach((l) => {
      l.remanejar = [...l.zerados, ...l.baixos].map((g) => {
        const doador = linhas.filter((o) => o.escolaId !== l.escolaId && o.estoque[g] >= 12).map((o) => ({ escolaId: o.escolaId, escola: o.escola, km: Math.round(distancia(l, o) * 10) / 10, dias: o.estoque[g] }))
          .sort((a, b) => a.km - b.km)[0];
        return doador ? { grupo: g, grupoNome: GRUPOS.find((x) => x.id === g).nome, de: doador } : null;
      }).filter(Boolean);
    });
    // Repasse federal do PNAE (estimativa): per capita de 2026 × alunos × 200 dias.
    const repasse = somar(todas, (e) => {
      const et = etapasDe(e);
      const integ = integralDe(e);
      const v = (k, pc) => (et[k] || 0) * (integ.etapas.includes(k) ? pf.integral : pc);
      return (v('creche', pf.creche) + v('pre', pf.pre) + v('iniciais', pf.fundamental) + v('finais', pf.fundamental) + (et.eja || 0) * pf.eja + (et.especial || 0) * 0.4 * pf.aee) * 200;
    });
    const ra = sorteio(`af|${GC.cidade ? GC.cidade.id : 'x'}|2026`);
    const afPct = Math.round((36 + ra() * 6) * 10) / 10;
    const ordem = { sem: 0, pouco: 1, ok: 2 };
    return {
      real: real(), hoje, cardapio: CARDAPIO, grupos: GRUPOS,
      escolas: linhas.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || b.alunos - a.alunos),
      sem: linhas.filter((l) => l.situacao === 'sem'), pouco: linhas.filter((l) => l.situacao === 'pouco'),
      refeicoesDia: somar(linhas, (l) => l.refeicoes), entregasAtrasadas: linhas.filter((l) => l.entregaAtrasada).length,
      pnae: { repasseAno: repasse, perCapita: pf, fonte: FATOS.pnae.fonte, afMinPct: FATOS.pnae.agriculturaFamiliarPct, afPct, fonteAF: FATOS.pnae.fonteAF,
        afFaltaValor: Math.max(0, repasse * (FATOS.pnae.agriculturaFamiliarPct - afPct) / 100), licitacao: real() ? FATOS.pnae.licitacao : null },
      cae: { ultimaVisita: isoDe(utc(hoje) - 23 * DIA), parecer2025: 'aprovado com ressalvas', ressalva: 'cardápio sem fruta em 3 dias de outubro em escolas da zona rural' },
    };
  }

  // ---- obras e manutenção ----
  const TIPOS_MANUT = [
    ['telhado', 'Telhado com goteira', 'Infraestrutura', 3], ['banheiro', 'Banheiro sem funcionar', 'Infraestrutura', 2], ['eletrica', 'Fiação e tomadas', 'Infraestrutura', 2],
    ['ventilacao', 'Ventiladores quebrados', 'Educação (manutenção)', 3], ['bebedouro', 'Bebedouro', 'Educação (manutenção)', 2], ['cozinha', 'Fogão ou freezer da cozinha', 'Educação (manutenção)', 1],
    ['muro', 'Muro ou portão', 'Infraestrutura', 1], ['rampa', 'Rampa de acessibilidade', 'Infraestrutura', 1], ['carteiras', 'Carteiras e quadro', 'Educação (manutenção)', 2],
  ];
  function obras(ctx = {}, overrides = {}) {
    const hoje = hojeIso(ctx);
    const todas = escolas();
    // Obras em licitação (reais em Itapipoca); a situação de hoje é simulada.
    const lista = (real() ? FATOS.obras : []).map((o, i) => {
      const e = todas.find((x) => x.nome.includes(o.nome));
      if (!e) return null;
      const r = sorteio(`obra|${o.nome}`);
      const sitn = escolher(r, [['contratada', 3], ['em_obra', 5], ['licitacao', 2]]);
      const pct = sitn === 'em_obra' ? 8 + Math.floor(r() * 30) : 0;
      return { id: `obra-${i + 1}`, escolaId: e.id, escola: e.nome, lugar: lugarDe(e), tipo: o.tipo, licitacao: o.licitacao, abertura: o.abertura, real: true,
        situacao: sitn, pct, previsao: sitn === 'licitacao' ? null : isoDe(utc('2027-01-01') + (180 + Math.floor(r() * 240)) * DIA), alunos: e.alunos, integral: !!o.integral,
        ondeEstudam: sitn === 'em_obra' ? (r() < 0.5 ? 'salas cedidas pela igreja e pela associação da comunidade' : 'turnos remanejados na própria escola') : null };
    }).filter(Boolean);
    // Pedidos de manutenção das escolas (simulados): poucos por escola, mais nas antigas e na zona rural.
    const pedidos = [];
    todas.forEach((e) => {
      const r = sorteio(`manut|${e.inep || e.id}`);
      const n = r() < (rural(e) ? 0.32 : 0.22) ? 1 + (r() < 0.25 ? 1 : 0) : 0;
      for (let k = 0; k < n; k++) {
        const [tipo, nome, quem, peso] = escolher(r, TIPOS_MANUT.map((t) => [t, t[3]]));
        const dias = 2 + Math.floor(r() ** 2 * 64);
        const prioridade = ['telhado', 'eletrica', 'cozinha'].includes(tipo) && dias > 20 ? 'alta' : dias > 45 ? 'alta' : 'normal';
        const id = `MN-${(e.inep || e.id).slice(-4)}-${k + 1}`;
        const ov = overrides[id];
        pedidos.push({ id, escolaId: e.id, escola: e.nome, lugar: lugarDe(e), bairroId: e.bairroId, tipo, nome, quem, dias, prioridade, peso,
          custo: Math.round((600 + r() * 9000) / 50) * 50, situacao: ov ? ov.situacao : 'aberto', encaminhadoEm: ov ? ov.em : null,
          liga: tipo === 'cozinha' ? 'merenda' : tipo === 'rampa' ? 'inclusao' : tipo === 'telhado' && r() < 0.5 ? 'dias' : null });
      }
    });
    // O que a escola avisou hoje e virou ocorrência (sem água, energia) também é manutenção.
    const hojeEstrutura = R() ? R().dia(ctx).estrutura.map((s) => ({ escolaId: s.escolaId, escola: s.escola, lugar: s.lugar, problema: s.problema, ocorrenciaId: s.ocorrenciaId })) : [];
    pedidos.sort((a, b) => (b.prioridade === 'alta') - (a.prioridade === 'alta') || b.dias - a.dias);
    return { real: real(), fonte: FATOS.fonteObras, obras: lista, pedidos, abertos: pedidos.filter((p) => p.situacao === 'aberto'), altas: pedidos.filter((p) => p.prioridade === 'alta' && p.situacao === 'aberto'),
      hoje: hojeEstrutura, custoAberto: somar(pedidos.filter((p) => p.situacao === 'aberto'), (p) => p.custo), hojeIso: hoje };
  }

  // ---- tempo integral ----
  function tempoIntegral() {
    const todas = escolas();
    const linhas = todas.map((e) => ({ escolaId: e.id, escola: e.nome, lugar: lugarDe(e), rural: rural(e), alunos: e.alunos, etapas: etapasDe(e), ...integralDe(e), alunosIntegral: alunosIntegral(e) }));
    const integrais = linhas.filter((l) => l.integral);
    const alunosRede = somar(todas, (e) => e.alunos);
    const alunosInt = somar(linhas, (l) => l.alunosIntegral);
    const metaE = FATOS.meta6.escolasPct;
    const metaA = FATOS.meta6.alunosPct;
    const faltamEscolas = Math.max(0, Math.ceil((todas.length * metaE) / 100) - integrais.length);
    // Próximas candidatas: com anos finais ou anos iniciais grandes, ainda em tempo parcial, que caberiam (capacidade).
    const candidatas = linhas.filter((l) => !l.integral && l.alunos >= 60).map((l) => {
      const e = todas.find((x) => x.id === l.escolaId);
      const folga = (e.capacidade || e.alunos) - e.alunos;
      const porque = l.etapas.finais > 0 ? 'tem anos finais' : folga > 20 ? 'tem sala sobrando para a jornada maior' : 'precisaria de sala nova';
      return Object.assign(l, { folga, porque, pontos: (l.etapas.finais > 0 ? 2 : 0) + (folga > 20 ? 1 : 0) + (l.rural ? 1 : 0) });
    }).sort((a, b) => b.pontos - a.pontos || b.alunos - a.alunos).slice(0, Math.max(6, faltamEscolas));
    const obra = (real() ? FATOS.obras : []).find((o) => o.integral);
    return {
      real: real(), meta: FATOS.meta6, jornada: FATOS.jornadaIntegral, escolas: todas.length, integrais: integrais.length,
      pctEscolas: Math.round((integrais.length / Math.max(1, todas.length)) * 1000) / 10, alunos: alunosInt, pctAlunos: Math.round((alunosInt / Math.max(1, alunosRede)) * 1000) / 10,
      metaEscolasOk: (integrais.length / Math.max(1, todas.length)) * 100 >= metaE, metaAlunosOk: (alunosInt / Math.max(1, alunosRede)) * 100 >= metaA,
      faltamEscolas, candidatas, lista: integrais, obra: obra || null,
      ruraisIntegrais: integrais.filter((l) => l.rural).length, rurais: linhas.filter((l) => l.rural).length,
      merenda: { refeicoesIntegral: alunosInt * 3, perCapita: FATOS.pnae.perCapita.integral },
    };
  }

  // ---- dias letivos ----
  // Calendário de 2026 (exemplo): 09/02 a 18/12, recesso de 06 a 17/07, jornada pedagógica em 20 e 21/07.
  const CAL = { inicio: '2026-02-09', fim: '2026-12-18', recesso: ['2026-07-06', '2026-07-21'],
    feriados: ['2026-02-16', '2026-02-17', '2026-03-19', '2026-03-25', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20'] };
  function letivosEntre(de, ate) {
    let n = 0;
    for (let t = utc(de); t <= utc(ate); t += DIA) {
      const iso = isoDe(t); const d = new Date(t).getUTCDay();
      if (!d || d === 6 || CAL.feriados.includes(iso) || (iso >= CAL.recesso[0] && iso <= CAL.recesso[1])) continue;
      n++;
    }
    return n;
  }
  const sabadosEntre = (de, ate) => { let n = 0; for (let t = utc(de) + DIA; t <= utc(ate); t += DIA) if (new Date(t).getUTCDay() === 6) n++; return n; };
  const MOTIVOS_DIAS = { agua: 'falta de água', chuva: 'chuva e estrada', energia: 'falta de energia', reforma: 'reforma', transporte: 'transporte parado', paralisacao: 'paralisação' };
  function diasLetivos(ctx = {}, overrides = {}) {
    const hoje = hojeIso(ctx);
    const previstos = letivosEntre(CAL.inicio, CAL.fim);
    const ateHoje = hoje < CAL.inicio ? 0 : letivosEntre(CAL.inicio, hoje > CAL.fim ? CAL.fim : hoje);
    const restantes = previstos - ateHoje;
    const sabados = hoje >= CAL.fim ? 0 : sabadosEntre(hoje, CAL.fim);
    const fechadasHoje = new Map(R() ? R().dia(ctx).estrutura.filter((s) => /água|energia/.test(s.problema)).map((s) => [s.escolaId, s.problema]) : []);
    const obrasL = obras(ctx).obras;
    const linhas = escolas().map((e) => {
      const r = sorteio(`dias|${e.inep || e.id}|2026`);
      const ru = rural(e);
      const perdas = [];
      const nPerdas = r() < (ru ? 0.55 : 0.25) ? 1 + Math.floor(r() * (ru ? 4 : 2)) : 0;
      for (let k = 0; k < nPerdas; k++) {
        const m = escolher(r, ru ? [['chuva', 5], ['agua', 3], ['transporte', 2], ['energia', 2], ['paralisacao', 1]] : [['agua', 3], ['energia', 2], ['paralisacao', 2], ['reforma', 1]]);
        perdas.push({ motivo: m, dias: 1 + Math.floor(r() * (m === 'chuva' ? 3 : 2)) });
      }
      if (fechadasHoje.has(e.id)) perdas.push({ motivo: /energia/.test(fechadasHoje.get(e.id)) ? 'energia' : 'agua', dias: 1, hoje: true });
      if (obrasL.some((o) => o.escolaId === e.id && o.situacao === 'em_obra')) perdas.push({ motivo: 'reforma', dias: 2 });
      const perdidos = somar(perdas, (p) => p.dias);
      // A maior parte já foi reposta durante o ano; o que sobra cai em dezembro.
      const sobra = perdidos === 0 ? 0 : r() < 0.62 ? 0 : r() < 0.7 ? 1 + Math.floor(r() * 2) : 3 + Math.floor(r() * 4);
      const repostos26 = Math.max(0, perdidos - Math.min(perdidos, sobra));
      const ov = overrides[e.id];
      const planejados = ov ? ov.sabados || 0 : 0;
      // Folga: o calendário tem dias a mais que 200 (previstos − 200). O que passar da folga precisa ser reposto.
      const saldo = previstos - 200 - perdidos + repostos26 + planejados;
      const situacao = saldo >= 0 ? 'ok' : -saldo <= sabados ? 'repor' : 'risco';
      return { escolaId: e.id, escola: e.nome, lugar: lugarDe(e), bairroId: e.bairroId, rural: ru, perdas, perdidos, repostos: repostos26, planejados, saldo,
        faltaRepor: Math.max(0, -saldo), situacao, fechadaHoje: fechadasHoje.has(e.id), integral: integralDe(e).integral,
        motivoPrincipal: perdas.length ? MOTIVOS_DIAS[perdas.slice().sort((a, b) => b.dias - a.dias)[0].motivo] : null };
    });
    const ordem = { risco: 0, repor: 1, ok: 2 };
    const porMotivo = {};
    linhas.forEach((l) => l.perdas.forEach((p) => { porMotivo[p.motivo] = (porMotivo[p.motivo] || 0) + p.dias; }));
    return {
      real: real(), ldb: FATOS.ldb, calendario: Object.assign({ exemplo: true }, CAL), previstos, ateHoje, restantes, sabados, folga: previstos - 200,
      escolas: linhas.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || b.faltaRepor - a.faltaRepor),
      repor: linhas.filter((l) => l.situacao === 'repor'), risco: linhas.filter((l) => l.situacao === 'risco'), fechadasHoje: linhas.filter((l) => l.fechadaHoje),
      perdidosTotal: somar(linhas, (l) => l.perdidos), porMotivo: Object.entries(porMotivo).map(([id, dias]) => ({ id, nome: MOTIVOS_DIAS[id], dias })).sort((a, b) => b.dias - a.dias),
    };
  }

  // ---- risco de evasão ----
  // Sinais que aparecem antes das 3 faltas seguidas (que já são busca ativa). Cada aluno vem com os motivos: é um sinal
  // para a escola olhar, não uma previsão. Só código e iniciais; o nome fica no sistema da escola.
  const FATORES = {
    faltas: { peso: 3, texto: (r) => `${7 + Math.floor(r() * 6)} faltas espaçadas nas últimas 4 semanas` },
    renovacao: { peso: 3, texto: () => 'Ainda não renovou a matrícula de 2027' },
    rota: { peso: 2, texto: () => 'A rota escolar teve problema nesta semana' },
    bolsa: { peso: 2, texto: (r) => `Bolsa Família com frequência de ${76 + Math.floor(r() * 4)}% (o mínimo é 75%)` },
    distorcao: { peso: 2, texto: () => 'Dois anos ou mais acima da idade da série' },
    notas: { peso: 1, texto: () => 'Notas de Português e Matemática caindo no ano' },
    endereco: { peso: 1, texto: () => 'Mudou de endereço em 2026' },
    irmao: { peso: 1, texto: () => 'Irmão saiu da escola em 2026' },
  };
  const LETRAS = 'ABCDEFGHIJLMNPRSTV';
  function riscoEvasao(ctx = {}, acompanhados = {}) {
    const rotas = R() ? R().rotasDoDia(ctx) : [];
    const comRota = new Set(rotas.filter((rt) => rt.situacao !== 'no_horario').map((rt) => rt.escolaId));
    const renov = M() ? Object.fromEntries(M().vagas(ctx).map((v) => [v.escolaId, v.renovadosPct])) : {};
    const casosBusca = R() ? new Set(R().buscaAtiva(ctx, ctx.overrides || {}).casos.map((c) => c.escolaId)) : new Set();
    const alunos = [];
    let seq = 2001;
    escolas().forEach((e) => {
      const et = etapasDe(e);
      const ef = (et.iniciais || 0) + (et.finais || 0);
      if (!ef) return;
      const r = sorteio(`risco|${e.inep || e.id}`);
      const n = Math.round(ef * (rural(e) ? 0.009 : 0.006) + r() * 1.1);
      for (let k = 0; k < n; k++) {
        const finais = et.finais > 0 && r() < 0.65;
        const idade = finais ? 12 + Math.floor(r() * 4) : 8 + Math.floor(r() * 3);
        const ano = finais ? `${6 + Math.floor(r() * 4)}º ano` : `${3 + Math.floor(r() * 3)}º ano`;
        const fs = ['faltas'];
        if ((renov[e.id] || 100) < 75 && r() < 0.55) fs.push('renovacao');
        if (comRota.has(e.id) && r() < 0.6) fs.push('rota');
        if (r() < 0.45) fs.push('bolsa');
        if (finais && r() < 0.4) fs.push('distorcao');
        if (r() < 0.35) fs.push('notas');
        if (r() < 0.15) fs.push('endereco');
        if (r() < 0.12) fs.push('irmao');
        const fatores = fs.map((id) => ({ id, peso: FATORES[id].peso, texto: FATORES[id].texto(r) }));
        const pontos = somar(fatores, (f) => f.peso);
        if (pontos < 5) continue;
        const id = `RE-${seq++}`;
        alunos.push({ id, iniciais: `${LETRAS[Math.floor(r() * LETRAS.length)]}. ${LETRAS[Math.floor(r() * LETRAS.length)]}.`, idade, ano, escolaId: e.id, escola: e.nome, lugar: lugarDe(e), bairroId: e.bairroId,
          rural: rural(e), fatores, pontos, nivel: pontos >= 8 ? 'alto' : 'medio', acompanhado: acompanhados[id] || null, escolaTemBusca: casosBusca.has(e.id) });
      }
    });
    alunos.sort((a, b) => !!a.acompanhado - !!b.acompanhado || b.pontos - a.pontos);
    const porFator = Object.keys(FATORES).map((id) => ({ id, n: alunos.filter((a) => a.fatores.some((f) => f.id === id)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    const porEscola = {};
    alunos.forEach((a) => { porEscola[a.escolaId] = porEscola[a.escolaId] || { escolaId: a.escolaId, escola: a.escola, lugar: a.lugar, n: 0, alto: 0 }; porEscola[a.escolaId].n += 1; if (a.nivel === 'alto') porEscola[a.escolaId].alto += 1; });
    return { alunos, total: alunos.length, alto: alunos.filter((a) => a.nivel === 'alto').length, acompanhados: alunos.filter((a) => a.acompanhado).length,
      porFator, porEscola: Object.values(porEscola).sort((a, b) => b.alto - a.alto || b.n - a.n), nomesFatores: Object.fromEntries(Object.keys(FATORES).map((k) => [k, FATORES[k].texto(() => 0.5).replace(/\d+/g, 'N')])) };
  }

  // ---- ficha da escola ----
  function ficha(id, ctx = {}, ov = {}) {
    const e = escolaDe(id);
    if (!e) return null;
    const et = etapasDe(e);
    const lot = lotacao(ctx).escolas.find((x) => x.escolaId === id) || null;
    const inc = inclusao(ctx).escolas.find((x) => x.escolaId === id) || null;
    const mer = merenda(ctx, ov.merenda || {}).escolas.find((x) => x.escolaId === id) || null;
    const ob = obras(ctx, ov.manut || {});
    const dl = diasLetivos(ctx, ov.dias || {}).escolas.find((x) => x.escolaId === id) || null;
    const ri = riscoEvasao(ctx, ov.risco || {}).alunos.filter((a) => a.escolaId === id);
    const integ = integralDe(e);
    const rotas = R() ? R().rotasDoDia(ctx).filter((rt) => rt.escolaId === id) : [];
    const profHoje = R() ? (R().professoresDoDia(ctx).escolas || []).find((x) => x.escolaId === id) || null : null;
    const estrutura = R() ? R().dia(ctx).estrutura.filter((s) => s.escolaId === id) : [];
    const apr = R() ? (R().aprendizagem().escolas || []).find((x) => x.escolaId === id) || null : null;
    const busca = R() ? R().buscaAtiva(ctx, ctx.overrides || {}).casos.filter((c) => c.escolaId === id && c.fase !== 'voltou') : [];
    const vaga = M() ? M().vagas(ctx).find((v) => v.escolaId === id) || null : null;
    const pedidos = M() ? M().pedidos(ctx).filter((p) => p.opcoes[0] === id && ['recebido', 'documento'].includes(p.situacao)) : [];
    const creche = M() ? M().creche().unidades.find((u) => u.escolaId === id) || null : null;
    const obra = ob.obras.find((o) => o.escolaId === id) || null;
    const manut = ob.pedidos.filter((p) => p.escolaId === id && p.situacao === 'aberto');
    // O que precisa de atenção, do mais urgente ao menos, cada um com a aba onde se resolve.
    const atencao = [];
    estrutura.forEach((s) => atencao.push({ tom: 'critico', icone: 'droplet-off', texto: `${s.problema[0].toUpperCase()}${s.problema.slice(1)} hoje: ${s.efeito}`, aba: 'hoje' }));
    rotas.filter((rt) => rt.situacao === 'parada' || rt.situacao === 'desvio').forEach((rt) => atencao.push({ tom: rt.situacao === 'parada' ? 'critico' : 'atencao', icone: 'bus', texto: `${rt.nome} ${rt.situacao === 'parada' ? 'parada' : 'em desvio'}: ${rt.alunos} alunos`, aba: 'hoje' }));
    if (mer && mer.situacao !== 'ok') atencao.push({ tom: mer.situacao === 'sem' ? 'critico' : 'atencao', icone: 'tools-kitchen-2', texto: `Merenda: ${mer.motivo}`, aba: 'merenda' });
    if (profHoje && profHoje.semCobertura) atencao.push({ tom: 'critico', icone: 'user-off', texto: `${profHoje.semCobertura} ${profHoje.semCobertura === 1 ? 'turma' : 'turmas'} sem professor hoje`, aba: 'hoje' });
    if (dl && dl.situacao !== 'ok') atencao.push({ tom: dl.situacao === 'risco' ? 'critico' : 'atencao', icone: 'calendar-x', texto: `Faltam ${dl.faltaRepor} ${dl.faltaRepor === 1 ? 'dia letivo' : 'dias letivos'} para chegar a 200`, aba: 'escolas' });
    if (lot && lot.situacao !== 'ok') atencao.push({ tom: lot.situacao === 'critica' ? 'critico' : 'atencao', icone: 'users', texto: `Para 2027, ainda faltam ${lot.itens.map((i) => (i.aulas != null ? `${i.aulas} aulas de ${i.nome.replace('PEB II · ', '')}` : `${Math.max(1, Math.round(i.falta))} ${i.funcao === 'monitor' ? (Math.round(i.falta) === 1 ? 'monitor' : 'monitores') : i.funcao === 'eja' ? 'de EJA' : `de ${i.nome.replace('PEB I · ', '').toLowerCase()}`}`)).join(', ')}`, aba: 'professores' });
    if (inc && inc.longeDoAee) atencao.push({ tom: 'atencao', icone: 'accessible', texto: `${inc.alunos} alunos da educação especial sem sala de recursos perto${inc.srmPerto ? ` (a mais perto fica a ${String(inc.srmPerto.km).replace('.', ',')} km)` : ''}`, aba: 'inclusao' });
    manut.filter((p) => p.prioridade === 'alta').forEach((p) => atencao.push({ tom: 'atencao', icone: 'tool', texto: `${p.nome}: pedido aberto há ${p.dias} dias`, aba: 'escolas' }));
    if (ri.filter((a) => !a.acompanhado).length) atencao.push({ tom: 'atencao', icone: 'alert-circle', texto: `${ri.filter((a) => !a.acompanhado).length} ${ri.length === 1 ? 'aluno' : 'alunos'} com sinais de risco de evasão`, aba: 'busca' });
    if (pedidos.length) atencao.push({ tom: 'atencao', icone: 'clipboard-list', texto: `${pedidos.length} ${pedidos.length === 1 ? 'pedido de vaga esperando' : 'pedidos de vaga esperando'} resposta`, aba: 'matriculas' });
    const ordemTom = { critico: 0, atencao: 1 };
    atencao.sort((a, b) => ordemTom[a.tom] - ordemTom[b.tom]);
    return {
      escola: { id: e.id, inep: e.inep || null, nome: e.nome, tipo: e.tipo, lugar: lugarDe(e), bairro: (bairroDe(e.bairroId) || {}).nome || '', bairroId: e.bairroId, endereco: e.endereco || '', rural: rural(e), lat: e.lat, lng: e.lng, noite: !!e.noite, real: real() && !!e.inep },
      numeros: { alunos: e.alunos, etapas: et, capacidade: e.capacidade || null, professores: e.professores || null, frequenciaPct: e.frequenciaPct, evasaoPct: e.evasaoPct, turmas2027: lot ? lot.turmas : null },
      integral: integ, atencao, rotas, profHoje, estrutura, aprendizagem: apr, busca, risco: ri, vaga, pedidos, creche, lotacao: lot, inclusao: inc, merenda: mer, obra, manutencao: manut, dias: dl,
    };
  }

  // ---- resumo (Hoje, Maia, Início) ----
  function resumo(ctx = {}, ov = {}) {
    const lot = lotacao(ctx);
    const mer = merenda(ctx, ov.merenda || {});
    const dl = diasLetivos(ctx, ov.dias || {});
    const inc = inclusao(ctx);
    const ob = obras(ctx, ov.manut || {});
    const ti = tempoIntegral();
    const ri = riscoEvasao(ctx, ov.risco || {});
    return { lotacao: lot, merenda: mer, dias: dl, inclusao: inc, obras: ob, integral: ti, risco: ri };
  }

  GC.redeEscolas = { lotacao, inclusao, merenda, obras, tempoIntegral, diasLetivos, riscoEvasao, ficha, resumo, etapasDe, integralDe, turmasDe, letivosEntre,
    FUNCOES, AREAS_II, GRUPOS, FATORES, FATOS, HORAS_AULA, CALENDARIO_LETIVO: CAL, nomeCurto };
})(window.GC = window.GC || {});
