(function (GC) {
  // Matrícula na rede municipal (pedido de 07/12/2026: "algo que se integre com matrículas"). Só lógica, sem DOM.
  // O registro é compartilhado entre o painel (aba Matrículas da Secretaria de Educação, js/tela-educacao.js) e o
  // Portal do Cidadão (#/matricula, js/portal-servicos.js), na chave gc.matriculas.<cidade>: o pedido feito pela família
  // no celular aparece na Secretaria, e a decisão da Secretaria aparece para a família.
  // Sem nome nem data de nascimento: a etapa e o bairro bastam para pedir a vaga; os documentos ficam para a escola.
  // O que liga a matrícula ao resto: renovação de quem já estuda (quem não renova vai para a busca ativa), vagas por
  // escola, fila da creche (GC.creche), transporte dos novos (rotas de js/educacao-rede.js), saída do 9º ano para a rede
  // do Estado, crianças do CadÚnico fora da escola (GC.social) e o Fundeb (matrícula na data do Censo Escolar).
  // Real: as matrículas por escola (Censo Escolar 2025), a data do Censo, o VAAF mínimo de 2026 e o calendário de
  // matrícula da rede estadual de 2026. Simulado: o calendário da rede municipal, a renovação, os pedidos e as vagas.
  const DIA = 86400000;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const isoDe = (ms) => new Date(ms).toISOString().slice(0, 10);
  const hojeIso = () => (GC.relogio ? GC.relogio.hoje : isoDe(Date.now()));
  const somar = (xs, f) => xs.reduce((s, x) => s + (f ? f(x) : x), 0);
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
  const falha = (motivo) => ({ ok: false, motivo });
  function hash(t) { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function sorteio(semente) {
    let a = hash(semente);
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const escolher = (r, itens) => { const tot = somar(itens, (x) => x[1]); let v = r() * tot; for (const [x, p] of itens) { v -= p; if (v <= 0) return x; } return itens[itens.length - 1][0]; };
  const diasUteis = (de, ate) => { let n = 0; for (let t = utc(de); t <= utc(ate); t += DIA) { const d = new Date(t).getUTCDay(); if (d && d !== 6) n++; } return n; };

  // ---- calendário ----
  // O da rede municipal é de exemplo (a Secretaria define o dela; a tela diz). A data do Censo é a regra do MEC
  // (última quarta-feira de maio) e o da rede estadual é o de 2026, publicado pela Seduc (referência).
  const CALENDARIO = {
    ano: 2027, exemplo: true,
    renovacao: { de: '2026-11-30', ate: '2026-12-18', nome: 'Renovação de quem já estuda na rede' },
    nova: { de: '2026-11-30', ate: '2027-01-22', resultado: '2027-01-08', nome: 'Pedido de vaga nova (portal ou escola)' },
    aulas: '2027-02-01',
    censo: { data: '2027-05-26', regra: 'última quarta-feira de maio (Portaria MEC nº 264/2007)', fundeb: 2028 },
    // Interior do Ceará (Itapipoca), matrícula de 2026: quem vinha das redes municipais, de 8 a 14/01/2026 (Seduc).
    estado: { de: '2026-01-08', ate: '2026-01-14', fonte: 'Seduc-CE, matrícula 2026 no interior: estudantes vindos das redes municipais, de 8 a 14/01/2026' },
    // Escolas estaduais de educação profissional (EEEP) do interior, entrada no 1º ano do Ensino Médio de 2027.
    eeep: { ate: '2026-12-09', resultado: '2026-12-21', fonte: 'Seduc-CE, seleção das EEEP do interior para 2027: inscrição até 09/12/2026, resultado em 21/12/2026' },
  };
  GC.CALENDARIO_MATRICULA = CALENDARIO;
  // VAAF mínimo de 2026 (Portaria Interministerial nº 14/2025): o valor de referência de uma matrícula por ano.
  const VAAF_MIN_2026 = 5962.79;
  GC.VAAF_MIN_2026 = VAAF_MIN_2026;
  function fase(periodo, hoje) {
    if (hoje < periodo.de) return { fase: 'antes', faltamDias: Math.round((utc(periodo.de) - utc(hoje)) / DIA), progresso: 0 };
    if (hoje > periodo.ate) return { fase: 'encerrada', faltamDias: 0, progresso: 1 };
    const total = diasUteis(periodo.de, periodo.ate);
    const feitos = diasUteis(periodo.de, hoje);
    return { fase: 'aberta', faltamDias: Math.round((utc(periodo.ate) - utc(hoje)) / DIA), faltamUteis: Math.max(0, total - feitos), progresso: limitar(feitos / total, 0, 1) };
  }
  function calendario(hoje = hojeIso()) {
    return Object.assign({}, CALENDARIO, {
      hoje,
      renovacao: Object.assign({}, CALENDARIO.renovacao, fase(CALENDARIO.renovacao, hoje)),
      nova: Object.assign({}, CALENDARIO.nova, fase(CALENDARIO.nova, hoje)),
      censoFaltamDias: Math.round((utc(CALENDARIO.censo.data) - utc(hoje)) / DIA),
    });
  }

  // ---- etapas ----
  // campo: a etapa do Censo (js/cidade-itapipoca.js, etapas) que diz se a escola oferece.
  const ETAPAS = [
    { id: 'creche', nome: 'Creche', idade: 'até 3 anos', campo: 'creche' },
    { id: 'pre', nome: 'Pré-escola', idade: '4 e 5 anos', campo: 'pre' },
    { id: 'ef1', nome: '1º ano', idade: '6 anos', campo: 'iniciais' },
    { id: 'ef2a5', nome: '2º ao 5º ano', idade: '7 a 10 anos', campo: 'iniciais' },
    { id: 'ef6', nome: '6º ano', idade: '11 anos', campo: 'finais' },
    { id: 'ef7a9', nome: '7º ao 9º ano', idade: '12 a 14 anos', campo: 'finais' },
    { id: 'eja', nome: 'EJA', idade: '15 anos ou mais', campo: 'eja' },
  ];
  GC.ETAPAS_MATRICULA = ETAPAS;
  const etapaDe = (id) => ETAPAS.find((x) => x.id === id) || null;
  const escolas = () => ((GC.data && GC.data.educacao && GC.data.educacao.escolas) || []);
  const bairroDe = (id) => ((GC.data && GC.data.bairros) || []).find((b) => b.id === id) || null;
  const lugarDe = (e) => e.distrito || (bairroDe(e.bairroId) || {}).nome || '';
  const rural = (e) => (GC.redeEducacao ? GC.redeEducacao.rural(e) : /serra|lagoa|porto|rural|distrito/.test(e.bairroId));
  // Sem as etapas do Censo (cidades fictícias): escola de ensino fundamental oferece do 1º ao 9º; CMEI, creche e pré.
  function oferece(e, etapaId) {
    const et = etapaDe(etapaId);
    if (!et) return false;
    if (e.etapas) return (e.etapas[et.campo] || 0) > 0;
    return e.tipo === 'cmei' ? ['creche', 'pre'].includes(etapaId) : !['creche', 'pre', 'eja'].includes(etapaId);
  }
  const distancia = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));
  // Escolas que oferecem a etapa, da mais perto para a mais longe do bairro.
  function escolasPara(etapaId, bairroId) {
    const b = bairroDe(bairroId);
    const ref = b && b.centro ? { lat: b.centro[0], lng: b.centro[1] } : null;
    const lista = escolas().filter((e) => oferece(e, etapaId));
    return ref ? lista.sort((x, y) => distancia(x, ref) - distancia(y, ref)) : lista;
  }

  // ---- renovação e vagas por escola ----
  // Quem sai da escola no fim do ano: o 9º ano vai para a rede do Estado; o 5º ano de escola sem anos finais e a pré de
  // escola sem anos iniciais mudam de escola dentro da rede (precisam de vaga em outra).
  function saidas(e) {
    const et = e.etapas;
    if (!et) return { estado: e.tipo === 'emef' ? Math.round(e.alunos * 0.08) : 0, interna: e.tipo === 'cmei' ? Math.round(e.alunos * 0.3) : 0 };
    return { estado: Math.round(et.finais / 4), interna: (et.finais ? 0 : Math.round(et.iniciais / 5)) + (et.iniciais ? 0 : Math.round(et.pre / 2)) };
  }
  function vagas(ctx = {}, pedidosLista = null) {
    const cal = calendario(ctx.hoje);
    const p = cal.renovacao.progresso;
    const curva = 1 - (1 - p) ** 1.7;
    const peds = pedidosLista || pedidos(ctx);
    return escolas().map((e) => {
      const r = sorteio(`renov|${e.inep || e.id}`);
      const s = saidas(e);
      const continuam = Math.max(0, e.alunos - s.estado - s.interna);
      const teto = rural(e) ? 0.93 + r() * 0.05 : 0.95 + r() * 0.035;
      const ritmo = rural(e) ? 0.78 + r() * 0.2 : 0.9 + r() * 0.14;
      const pct = cal.renovacao.fase === 'antes' ? 0 : Math.min(teto, curva * ritmo * teto + (cal.renovacao.fase === 'encerrada' ? 1 : 0));
      const renovados = Math.round(continuam * Math.min(teto, pct));
      // Vagas para 2027: na sede, a escola já está quase no limite; na zona rural sobra sala.
      const capacidade = Math.round(Math.min(e.capacidade || e.alunos * 1.08, e.alunos * (rural(e) ? 1.12 : 1.03)));
      const novos = peds.filter((x) => x.situacao !== 'cancelado' && x.opcoes[0] === e.id);
      const confirmados = peds.filter((x) => x.situacao === 'vaga_confirmada' && x.escolaId === e.id).length;
      const pendentes = novos.filter((x) => ['recebido', 'documento'].includes(x.situacao)).length;
      const livres = capacidade - continuam - confirmados;
      return {
        escolaId: e.id, escola: e.nome, bairroId: e.bairroId, lugar: lugarDe(e), tipo: e.tipo, rural: rural(e),
        alunos: e.alunos, capacidade, continuam, saemEstado: s.estado, mudamNaRede: s.interna, renovados, faltamRenovar: continuam - renovados,
        renovadosPct: continuam ? Math.round((renovados / continuam) * 1000) / 10 : 100,
        pedidos: novos.length, pendentes, confirmados, livres, saldo: livres - pendentes,
        situacao: livres - pendentes < 0 ? 'falta' : livres - pendentes <= 8 ? 'apertada' : 'sobra',
      };
    });
  }

  // ---- pedidos de vaga ----
  const PESO_ETAPA = [['creche', 25], ['pre', 19], ['ef1', 18], ['ef2a5', 12], ['ef6', 13], ['ef7a9', 8], ['eja', 5]];
  const SITUACOES = {
    recebido: 'Recebido', documento: 'Falta documento', vaga_confirmada: 'Vaga confirmada', outra_escola: 'Vaga em outra escola',
    lista_espera: 'Lista de espera', cancelado: 'Cancelado',
  };
  GC.SITUACOES_MATRICULA = SITUACOES;
  const DOCUMENTOS = ['comprovante de endereço', 'certidão de nascimento', 'histórico escolar da escola de antes', 'cartão de vacina'];
  const protocoloDe = (n) => `MT-${CALENDARIO.ano}-${String(n).padStart(6, '0')}`;
  // Pedidos simulados: os que chegaram desde a abertura (portal ou escola), estáveis por número. Os mais antigos já
  // têm resposta; os de hoje, ainda não.
  function pedidosSemente(ctx = {}) {
    const hoje = ctx.hoje || hojeIso();
    const agora = ctx.agora || (GC.agora ? GC.agora() : Date.now());
    const aberto = Math.max(0, Math.round((utc(hoje) - utc(CALENDARIO.nova.de)) / DIA));
    if (hoje < CALENDARIO.nova.de) return [];
    const total = somar(escolas(), (e) => e.alunos);
    const n = Math.round(Math.min(total * 0.012, total * 0.00085 * (Math.min(aberto, 54) + 1)));
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = sorteio(`pedido|${i}`);
      const etapa = escolher(r, PESO_ETAPA);
      const ofertam = escolas().filter((e) => oferece(e, etapa));
      if (!ofertam.length) continue;
      const e1 = escolher(r, ofertam.map((e) => [e, Math.max(5, e.alunos)]));
      const proximas = escolasPara(etapa, e1.bairroId).filter((x) => x.id !== e1.id);
      const opcoes = [e1.id, ...(proximas[0] && r() < 0.75 ? [proximas[0].id] : [])];
      // Chegou há quanto tempo: os pedidos se espalham pelos dias de abertura, mais nos primeiros e nos últimos.
      // (pelo menos 3 horas: "acabou de chegar" fica só para o pedido feito agora no portal)
      const horas = 3 + Math.round(r() ** 1.4 * Math.max(6, aberto * 24));
      const criadoEm = agora - horas * 3600000;
      const idadeDias = horas / 24;
      const v = r();
      let situacao = 'recebido';
      if (idadeDias > 3) situacao = v < 0.66 ? 'vaga_confirmada' : v < 0.76 ? 'documento' : v < 0.83 ? 'lista_espera' : v < 0.91 ? 'outra_escola' : 'recebido';
      else if (idadeDias > 1) situacao = v < 0.45 ? 'vaga_confirmada' : v < 0.57 ? 'documento' : 'recebido';
      // Creche: a vaga só sai pela fila; o pedido antigo sem vaga vai para a lista de espera.
      if (etapa === 'creche' && situacao === 'vaga_confirmada' && v < 0.5) situacao = 'lista_espera';
      out.push({
        protocolo: protocoloDe(101 + i), origem: r() < 0.72 ? 'portal' : 'escola', tipo: ['ef6', 'ef7a9', 'ef2a5'].includes(etapa) && r() < 0.45 ? 'transferencia' : 'nova',
        etapa, bairroId: e1.bairroId, opcoes, criadoEm, transporte: rural(e1) && r() < 0.55, aee: r() < 0.035, bolsaFamilia: r() < 0.5,
        situacao, escolaId: situacao === 'vaga_confirmada' ? e1.id : situacao === 'outra_escola' ? (opcoes[1] || e1.id) : null,
        documento: situacao === 'documento' ? DOCUMENTOS[Math.floor(r() * DOCUMENTOS.length)] : null, semente: true,
      });
    }
    return out;
  }
  let registroAtual = null; // o registro do navegador (criado abaixo); nos testes, o da memória
  function pedidos(ctx = {}) {
    const reg = ctx.registro || registroAtual;
    const st = reg ? reg.estado() : { novos: [], decisoes: {} };
    const agora = ctx.agora || (GC.agora ? GC.agora() : Date.now());
    return [...pedidosSemente(ctx), ...st.novos].map((p) => {
      const d = st.decisoes[p.protocolo];
      const x = Object.assign({}, p, d ? { situacao: d.situacao, escolaId: d.escolaId || null, documento: d.documento || null, decididoEm: d.em, decididoPor: d.quem || '' } : {});
      x.horasSemResposta = x.situacao === 'recebido' ? Math.max(0, Math.round((agora - x.criadoEm) / 3600000)) : 0;
      x.atrasado = x.situacao === 'recebido' && x.horasSemResposta >= 48;
      return x;
    }).sort((a, b) => (b.atrasado - a.atrasado) || (a.situacao === 'recebido' ? 0 : 1) - (b.situacao === 'recebido' ? 0 : 1) || a.criadoEm - b.criadoEm);
  }

  // ---- registro compartilhado (painel e portal) ----
  GC.criarRegistroMatriculas = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.matriculas' } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ouvintes = new Set();
    const emitir = (tipo, p) => ouvintes.forEach((fn) => fn({ tipo, pedido: p }));
    const estado = () => { const v = A.ler(chave); return v && Array.isArray(v.novos) ? Object.assign({ decisoes: {} }, v) : { seq: 900, novos: [], decisoes: {} }; };
    const api = {
      estado,
      // Pedido da família: { contaId, etapa, bairroId, escolas: [1ª, 2ª opcional], transporte, aee, tipo }.
      pedir({ contaId, etapa, bairroId, escolas: opcoes, transporte = false, aee = false, tipo = 'nova' } = {}) {
        if (!contaId) return falha('conta');
        if (!etapaDe(etapa)) return falha('etapa');
        if (bairroId && !bairroDe(bairroId)) return falha('bairro');
        const lista = [...new Set(opcoes || [])].filter(Boolean);
        if (!lista.length) return falha('escola');
        if (lista.length > 2) return falha('escolas_demais');
        if (!lista.every((id) => escolas().some((e) => e.id === id && oferece(e, etapa)))) return falha('escola');
        const st = estado();
        if (st.novos.some((p) => p.contaId === contaId && p.etapa === etapa && !['cancelado'].includes((st.decisoes[p.protocolo] || p).situacao))) return falha('ja_pediu');
        st.seq += 1;
        const p = { protocolo: protocoloDe(st.seq), origem: 'portal', tipo: tipo === 'transferencia' ? 'transferencia' : 'nova', contaId, etapa, bairroId: bairroId || null, opcoes: lista,
          criadoEm: agora(), transporte: !!transporte, aee: !!aee, bolsaFamilia: false, situacao: 'recebido', escolaId: null, documento: null };
        st.novos.push(p);
        A.gravar(chave, st);
        emitir('novo', p);
        return { ok: true, pedido: p };
      },
      daConta: (contaId, ctx) => (contaId ? pedidos(Object.assign({}, ctx, { registro: api })).filter((p) => p.contaId === contaId) : []),
      buscar: (protocolo, ctx) => pedidos(Object.assign({}, ctx, { registro: api })).find((p) => p.protocolo === String(protocolo || '').trim().toUpperCase()) || null,
      // A Secretaria (ou a escola) responde: confirmar (na escola dada ou na 1ª opção), outra (vaga em outra escola),
      // documento (qual falta), espera (lista de espera) ou cancelar (a família desistiu).
      decidir(protocolo, acao, { escolaId = null, documento = null, quem = '', ctx = {} } = {}) {
        const p = api.buscar(protocolo, ctx);
        if (!p) return falha('nao_encontrado');
        const SIT = { confirmar: 'vaga_confirmada', outra: 'outra_escola', documento: 'documento', espera: 'lista_espera', cancelar: 'cancelado' };
        if (!SIT[acao]) return falha('acao');
        const alvo = acao === 'confirmar' ? escolaId || p.opcoes[0] : acao === 'outra' ? escolaId || p.opcoes[1] : null;
        if ((acao === 'confirmar' || acao === 'outra') && !escolas().some((e) => e.id === alvo && oferece(e, p.etapa))) return falha('escola');
        const st = estado();
        st.decisoes[p.protocolo] = { situacao: SIT[acao], escolaId: alvo, documento: acao === 'documento' ? documento || DOCUMENTOS[0] : null, em: agora(), quem };
        A.gravar(chave, st);
        emitir('decisao', p);
        return { ok: true, situacao: SIT[acao], escolaId: alvo };
      },
      desfazer(protocolo) {
        const st = estado();
        if (!st.decisoes[protocolo]) return falha('nada');
        delete st.decisoes[protocolo];
        A.gravar(chave, st);
        emitir('decisao', null);
        return { ok: true };
      },
      recarregar() { emitir('recarga', null); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
    return api;
  };

  // ---- o que liga a matrícula ao resto da rede ----
  // Crianças e adolescentes do CadÚnico sem matrícula, por bairro (só números; a lista nominal fica com o CRAS).
  function foraDaEscola() {
    const vul = (id) => (GC.social && GC.social.vulnerabilidade ? GC.social.vulnerabilidade(id) : 0.5);
    const lista = ((GC.data && GC.data.bairros) || []).map((b) => {
      const n = Math.round((b.populacao || 0) * 0.0021 * (0.5 + vul(b.id)));
      const pre = Math.round(n * 0.42);
      return { bairroId: b.id, nome: b.nome, total: n, de4a5: pre, de6a14: n - pre };
    }).filter((x) => x.total > 0).sort((a, b) => b.total - a.total);
    return { total: somar(lista, (x) => x.total), de4a5: somar(lista, (x) => x.de4a5), de6a14: somar(lista, (x) => x.de6a14), bairros: lista };
  }
  // Saída do 9º ano para o Ensino Médio do Estado: quem já garantiu escola (simulado, cresce no período do Estado).
  function nonoAno(ctx = {}, vs = null) {
    const hoje = ctx.hoje || hojeIso();
    const linhas = (vs || vagas(ctx)).filter((v) => v.saemEstado > 0);
    // Período do Estado para 2027: o de 2026 no interior, deslocado um ano (referência; a Seduc publica o calendário).
    const de = '2027-01-08';
    const ate = '2027-01-14';
    const p = hoje < de ? 0 : hoje > ate ? 1 : (utc(hoje) - utc(de)) / (utc(ate) - utc(de));
    const escolasLista = linhas.map((v) => {
      const r = sorteio(`nono|${v.escolaId}`);
      const garantidos = Math.round(v.saemEstado * limitar((1 - (1 - p) ** 1.5) * (0.85 + r() * 0.12), 0, 0.98));
      return { escolaId: v.escolaId, escola: v.escola, lugar: v.lugar, concluintes: v.saemEstado, garantidos, faltam: v.saemEstado - garantidos };
    }).sort((a, b) => b.faltam - a.faltam);
    return { concluintes: somar(escolasLista, (x) => x.concluintes), garantidos: somar(escolasLista, (x) => x.garantidos), escolas: escolasLista,
      periodo: { de, ate, aberta: hoje >= de && hoje <= ate, antes: hoje < de }, referencia: CALENDARIO.estado };
  }
  // Pedidos novos que precisam de transporte, por escola: a rota da escola tem lugar ou não.
  function transporte(ctx = {}, peds = null) {
    const ps = (peds || pedidos(ctx)).filter((p) => p.transporte && p.situacao !== 'cancelado');
    const rotas = GC.redeEducacao ? GC.redeEducacao.rotasDoDia(ctx) : [];
    const porEscola = {};
    ps.forEach((p) => { const id = p.escolaId || p.opcoes[0]; (porEscola[id] = porEscola[id] || []).push(p); });
    return Object.entries(porEscola).map(([id, lista]) => {
      const e = escolas().find((x) => x.id === id) || { nome: id, bairroId: '' };
      const rts = rotas.filter((rt) => rt.escolaId === id);
      // Lugares sobrando: 2 viagens por veículo (manhã e tarde) menos os alunos de hoje.
      const lugares = somar(rts, (rt) => (rt.veiculo === 'van' ? 16 : 48) * 2 - rt.alunos);
      return { escolaId: id, escola: e.nome, lugar: lugarDe(e), pedidos: lista.length, rotas: rts.map((rt) => rt.nome), lugares: Math.max(0, lugares), cabe: rts.length > 0 && lugares >= lista.length };
    }).sort((a, b) => (a.cabe - b.cabe) || b.pedidos - a.pedidos);
  }
  // Fila da creche: a oficial de cada unidade, as inscrições abertas pelo portal (GC.creche) e as vagas que abrem em
  // 2027 (as crianças de 3 anos que passam para a pré-escola liberam o lugar). Falta vaga é aqui, não no fundamental.
  function creche(peds = null) {
    const ps = (peds || pedidos()).filter((p) => p.etapa === 'creche' && ['recebido', 'documento', 'lista_espera'].includes(p.situacao));
    const unidades = escolas().filter((e) => oferece(e, 'creche')).map((e) => {
      // Abrem para criança nova perto de metade dos lugares das que saem (o resto é da própria turma que sobe).
      const abrem = Math.round(((e.etapas ? e.etapas.creche : e.alunos * 0.5) / 3) * 0.45);
      const portal = GC.creche ? GC.creche.contagem(e.id) : 0;
      const pedidosAqui = ps.filter((p) => p.opcoes[0] === e.id).length;
      const espera = (e.fila || 0) + portal + pedidosAqui;
      return { escolaId: e.id, escola: e.nome, lugar: lugarDe(e), fila: e.fila || 0, portal, pedidos: pedidosAqui, abrem, saldo: abrem - espera };
    }).filter((x) => x.fila || x.portal || x.pedidos).sort((a, b) => a.saldo - b.saldo);
    return { unidades, fila: somar(unidades, (x) => x.fila), portal: somar(unidades, (x) => x.portal), pedidos: somar(unidades, (x) => x.pedidos),
      abrem: somar(unidades, (x) => x.abrem), faltam: somar(unidades.filter((x) => x.saldo < 0), (x) => -x.saldo) };
  }
  function fundeb() {
    const f = GC.cidade && GC.cidade.fatos && GC.cidade.fatos.educacao;
    const mat = f ? f.matriculasMunicipais : somar(escolas(), (e) => e.alunos);
    return { vaafMin: VAAF_MIN_2026, matriculasCenso: mat, real: !!f, censo: CALENDARIO.censo, porAnoEstimado: mat * VAAF_MIN_2026, fonte: 'Portaria Interministerial nº 14/2025 (VAAF mínimo de 2026)' };
  }

  // ---- resumo (tela, Maia, Início) ----
  function resumo(ctx = {}) {
    const cal = calendario(ctx.hoje);
    const ps = pedidos(ctx);
    const vs = vagas(ctx, ps);
    const abertos = ps.filter((p) => p.situacao !== 'cancelado');
    const continuam = somar(vs, (v) => v.continuam);
    const renovados = somar(vs, (v) => v.renovados);
    return {
      calendario: cal, pedidos: ps, vagas: vs,
      renovacao: { continuam, renovados, faltam: continuam - renovados, pct: continuam ? Math.round((renovados / continuam) * 1000) / 10 : 0,
        maisAtrasadas: vs.filter((v) => v.continuam >= 20).sort((a, b) => a.renovadosPct - b.renovadosPct).slice(0, 6) },
      contagem: {
        total: abertos.length, portal: abertos.filter((p) => p.origem === 'portal').length, semResposta: abertos.filter((p) => p.situacao === 'recebido').length,
        atrasados: abertos.filter((p) => p.atrasado).length, confirmados: abertos.filter((p) => p.situacao === 'vaga_confirmada').length,
        documento: abertos.filter((p) => p.situacao === 'documento').length, espera: abertos.filter((p) => p.situacao === 'lista_espera').length,
        transporte: abertos.filter((p) => p.transporte).length, aee: abertos.filter((p) => p.aee).length,
      },
      porEtapa: ETAPAS.map((et) => ({ id: et.id, nome: et.nome, n: abertos.filter((p) => p.etapa === et.id).length })),
      escolasSemVaga: vs.filter((v) => v.situacao === 'falta'), sobram: somar(vs.filter((v) => v.saldo > 0), (v) => v.saldo),
      nono: nonoAno(ctx, vs), fora: foraDaEscola(), transporte: transporte(ctx, ps), creche: creche(ps), fundeb: fundeb(),
    };
  }

  GC.matriculasRede = { calendario, vagas, pedidos, pedidosSemente, resumo, foraDaEscola, nonoAno, transporte, creche, fundeb, escolasPara, oferece, etapaDe, ETAPAS, SITUACOES, DOCUMENTOS };

  if (typeof window !== 'undefined' && window.localStorage) {
    const chave = `gc.matriculas.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_MATRICULAS = chave;
    registroAtual = GC.criarRegistroMatriculas({
      chave,
      armazenamento: {
        ler(k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
        gravar(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: vale só nesta aba */ } },
      },
    });
    // Pedido feito no portal (outra aba): a Secretaria vê na hora.
    window.addEventListener('storage', (e) => { if (e.key === chave) registroAtual.recarregar(); });
  } else registroAtual = GC.criarRegistroMatriculas();
  GC.matriculas = registroAtual;
})(window.GC = window.GC || {});
