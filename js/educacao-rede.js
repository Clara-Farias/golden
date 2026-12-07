(function (GC) {
  // A rede municipal de Educação vista de dentro da Secretaria (pedido de 07/12/2026, preparação da visita de
  // Itapipoca em 10/12): o dia de aula (rotas, professores, estrutura, frequência), a ponte com as outras pastas,
  // a aprendizagem turma a turma, a busca ativa, o dinheiro que depende de resultado, os prazos da pasta e a resposta
  // a ofícios. Só lógica, sem DOM (testável em Node). Carregado logo depois de js/cidade.js, com as escolas no lugar.
  // O que é real está em FATOS (com fonte); o resto é simulado, determinístico pelo dia (o mesmo dia mostra os mesmos
  // números em qualquer aba e em qualquer aparelho) e marcado como simulado na tela.
  const DIA = 86400000;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const isoDe = (ms) => new Date(ms).toISOString().slice(0, 10);
  const hojeIso = () => (GC.relogio ? GC.relogio.hoje : isoDe(Date.now()));
  const semAcento = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const norm = (t) => semAcento(t).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const um = (n) => Math.round(n * 10) / 10;
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
  const plural = (n, s, p) => `${fmt(n)} ${Number(n) === 1 ? s : p}`;
  // Minutos desde a abertura (a store sabe a hora; sem ela, o que foi escrito no dado).
  const idadeDe = (o) => { const v = GC.idadeMin ? GC.idadeMin(o) : NaN; return Math.round(Number.isFinite(v) ? v : o.abertaHaMin || 0); };
  const lista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] || '');
  const somar = (xs, f) => xs.reduce((s, x) => s + (f ? f(x) : x), 0);

  // ---- sorteio determinístico (mulberry32 sobre um hash do texto) ----
  function hash(t) {
    let h = 2166136261;
    for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function sorteio(semente) {
    let a = hash(semente);
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const escolherPeso = (r, itens) => { // itens: [[valor, peso], ...]
    const total = somar(itens, (x) => x[1]);
    let v = r() * total;
    for (const [valor, peso] of itens) { v -= peso; if (v <= 0) return valor; }
    return itens[itens.length - 1][0];
  };

  // ---- fatos reais (Itapipoca), com fonte; usados só quando a cidade é a real ----
  const FATOS = {
    vaar: {
      valor2026: 20000000, posicaoCE: 3,
      fonte2026: 'Diário do Nordeste (repasses do VAAR em 2026: Caucaia, Sobral e Itapipoca à frente no Ceará)',
      habilitados2027: 169, foraCE2027: 15,
      fonte2027: 'Diário do Nordeste e O Povo, 01/12/2026: 169 municípios do Ceará habilitados ao VAAR de 2027; Itapipoca não está entre os 15 de fora',
    },
    icms: {
      pesos: { vaf: 65, educacao: 18, saude: 15, ambiente: 2 },
      iqeParticipacao: 0.0045231, iqeCoeficiente: 0.0814166, iqsCoeficiente: 0.0878957, municipiosCE: 184,
      indice2027: 0.64, posicao2027: 24,
      repasseMensal: 2601745.98, repasseMesRotulo: 'dez/2024',
      fonte: 'IPECE, Portaria nº 14/2026 (IQE 2026, aplicado em 2027); Sefaz-CE: índice de 2027 (Diário do Nordeste, 01/12/2026) e repasse de dez/2024',
    },
    alfabetizacao: { pct: 88.96, ano: 2024, posicao: '4º lugar entre as cidades do Brasil com mais de 100 mil habitantes', fonte: 'O Povo, 14/08/2025' },
    pnaeAgriculturaFamiliarPct: 45,
    transporteCE: { reprovacaoPct: 70, ano: 2025, fonte: 'Detran-CE (Diário do Nordeste): 70% da frota escolar das redes municipais reprovada nas vistorias de 2025' },
  };
  GC.FATOS_EDUCACAO_REAIS = FATOS;
  // Abas da página da Secretaria de Educação (#/secretaria/educacao/<aba>); a primeira é a de abrir.
  GC.ABAS_EDUCACAO = ['hoje', 'matriculas', 'escolas', 'professores', 'merenda', 'inclusao', 'aprendizagem', 'busca', 'recursos', 'prazos', 'oficios', 'visao'];
  const real = () => !!(GC.cidade && GC.cidade.real);
  const fatosCidade = () => (GC.cidade && GC.cidade.fatos) || null;

  // ---- a rede ----
  const escolas = () => ((GC.data && GC.data.educacao && GC.data.educacao.escolas) || []);
  const bairroDe = (id) => ((GC.data && GC.data.bairros) || []).find((b) => b.id === id) || null;
  const lugarDe = (e) => e.distrito || (bairroDe(e.bairroId) || {}).nome || '';
  // Rural: distrito ou zona rural (Itapipoca). Nas cidades fictícias (sem tipo de bairro): serra, lagoa e porto.
  function rural(e) {
    const b = bairroDe(e.bairroId);
    if (b && b.tipo) return b.tipo !== 'bairro';
    return /serra|lagoa|porto|rural|distrito/.test(e.bairroId);
  }
  const anosIniciais = (e) => (e.etapas ? e.etapas.iniciais : e.tipo === 'emef' ? Math.round(e.alunos * 0.55) : 0);
  const anosFinais = (e) => (e.etapas ? e.etapas.finais : e.tipo === 'emef' ? Math.round(e.alunos * 0.35) : 0);
  // "EEB Menino Deus" → "Menino Deus"; "EEB de Mulatão" fica inteiro (sem o tipo, sobraria "de Mulatão").
  const nomeCurto = (n) => { const t = String(n || '').replace(/^(EEB|CEI|EMEF|CMEI|EM)\s+/i, ''); return /^d[aeo]s?\s/i.test(t) ? String(n) : t; };

  // Comunidade da escola, tirada do endereço do Censo ("Mocambo de Cima", "Macaco II"); sem ela, o distrito.
  const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  const tituloDe = (t) => t.toLowerCase().split(' ').map((w, i) => (i && MINUSCULAS.has(w) ? w : w === 'ii' ? 'II' : w === 'i' ? 'I' : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
    .replace(/\bSao\b/g, 'São').replace(/\bJoao\b/g, 'João').replace(/\bMaceio\b/g, 'Maceió').replace(/\bSororo\b/g, 'Sororó').replace(/\bMulatao\b/g, 'Mulatão').replace(/\bAssuncao\b/g, 'Assunção').replace(/\bMazagao\b/g, 'Mazagão');
  function localidade(e) {
    const b = bairroDe(e.bairroId);
    const reserva = b && b.tipo === 'bairro' ? b.nome : lugarDe(e);
    const bruto = String(e.endereco || '').split(/[,–]|\s-\s/)[0].trim();
    if (!bruto || /^(sem endere|rua|avenida|av\.|travessa|sede rural|zona rural|distrito sede)/i.test(bruto) || /^\d/.test(bruto)) return reserva;
    let t = bruto.replace(/\b(localidade|sitio|sítio|st)\b/gi, ' ').replace(/\b(sede rural|zona rural)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    const dist = norm(lugarDe(e));
    const partes = norm(t).split(' ');
    const d = dist.split(' ');
    if (d.length && partes.length > d.length && partes.slice(-d.length).join(' ') === dist) t = partes.slice(0, -d.length).join(' ');
    else t = partes.join(' ');
    if (t.length < 3) return reserva;
    return tituloDe(t);
  }

  // ---- ocorrências que mexem com a escola (da pasta e das outras) ----
  // Nomes de gente e palavras comuns não ligam uma ocorrência a uma escola ("Rua Vicente Siebra" não é a EEB Vicente
  // Antenor). O que liga: o nome da escola no título ou a comunidade da escola citada no título ("Mocambo de Cima").
  const FRACAS = new Set(['eeb', 'cei', 'emef', 'cmei', 'escola', 'escolar', 'rua', 'sede', 'rural', 'zona', 'distrito', 'sitio', 'localidade', 'estrada',
    'rota', 'onibus', 'trecho', 'comunidade', 'sem', 'agua', 'dias', 'min', 'atraso', 'caixa', 'vazando', 'passagem', 'molhada', 'erosao', 'interrompido',
    'atolado', 'quebrado', 'aula', 'falta', 'com', 'por', 'para', 'transporte', 'professora', 'professor', 'avenida', 'itapipoca', 'centro', 'bairro', 'santa',
    'santo', 'sao', 'joao', 'jose', 'maria', 'francisco', 'francisca', 'sousa', 'souza', 'silva', 'teixeira', 'braga', 'pereira', 'nossa', 'senhora', 'vila', 'nova', 'boa', 'vista',
    'vicente', 'antonio', 'pedro', 'paulo', 'raimundo', 'raimunda', 'manoel', 'manuel', 'luiz', 'luis', 'ana', 'rita', 'dom', 'dona', 'padre', 'doutor', 'coronel',
    'gomes', 'lima', 'costa', 'oliveira', 'alves', 'rodrigues', 'ferreira', 'barbosa', 'mesquita', 'pinto', 'soares', 'araujo', 'moura', 'rocha', 'castro',
    'nascimento', 'santos', 'filho', 'neto', 'junior', 'lagoa', 'pedras', 'pedra', 'serra', 'encosta', 'soltas', 'buraco', 'buracos', 'arvore', 'caida', 'queda']);
  const termos = (t, fracas) => norm(t).split(' ').filter((w) => w.length > 2 && !FRACAS.has(w) && !fracas.has(w));
  const fracasDaCidade = () => new Set(((GC.data && GC.data.bairros) || []).flatMap((b) => norm(b.nome).split(' ')));
  const distancia = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));
  const contemPalavras = (texto, trecho) => !!trecho && ` ${texto} `.includes(` ${trecho} `);
  // A comunidade sem o número ("Macaco II" → "macaco"), quando não é só o nome do distrito ou do bairro.
  const comunidadeDe = (e) => {
    const c = norm(localidade(e)).replace(/\s+(i{1,3}|iv|v|\d+)$/, '');
    const b = bairroDe(e.bairroId);
    return c.length >= 4 && c !== norm(lugarDe(e)) && c !== norm(b ? b.nome : '') ? c : '';
  };
  // Escolas citadas no título (nome ou comunidade). Da própria Educação, também por palavra rara; sem citação, as mais
  // perto no mesmo bairro (até n, quando a ocorrência diz quantas escolas pega).
  function escolasCitadas(o, n = 0, { porPalavra = false } = {}) {
    const titulo = norm(o.titulo);
    const es = escolas();
    const porNome = es.filter((e) => nomeCurto(norm(e.nome)).length > 8 && titulo.includes(norm(nomeCurto(e.nome))));
    if (porNome.length) return porNome;
    let achadas = es.filter((e) => contemPalavras(titulo, comunidadeDe(e)));
    if (!achadas.length && porPalavra) {
      const ts = new Set(termos(o.titulo, fracasDaCidade()));
      const pontos = es.map((e) => ({ e, p: termos(`${e.nome} ${e.endereco || ''}`, fracasDaCidade()).filter((w) => ts.has(w)).length })).filter((x) => x.p > 0);
      const max = Math.max(0, ...pontos.map((x) => x.p));
      achadas = pontos.filter((x) => x.p === max).map((x) => x.e);
    }
    if (n > achadas.length && typeof o.lat === 'number') {
      const mais = es.filter((e) => e.bairroId === o.bairroId && !achadas.includes(e)).sort((a, b) => distancia(a, o) - distancia(b, o));
      return [...achadas, ...mais.slice(0, n - achadas.length)];
    }
    return achadas;
  }
  const ESTRADA = ['buraco', 'alagamento', 'deslizamento', 'queda de árvore', 'ponte', 'estrada'];
  const AGUA = ['falta de água', 'vazamento de água', 'sem água'];
  const ENERGIA = ['queda de energia', 'energia', 'falta de energia'];
  const detalhe = (o) => { try { return GC.detalharOcorrencia ? GC.detalharOcorrencia(o) : null; } catch (e) { return null; } };
  const evid = (o) => { const d = detalhe(o); return d ? [...(d.evidencias || []), d.impacto || ''].join(' · ') : ''; };
  const quantasEscolas = (o) => { const m = /(\d+)\s+escolas/.exec(evid(o)); return m ? +m[1] : 0; };
  const nomePasta = (area) => (((GC.data && GC.data.areas) || []).find((a) => a.id === area) || { secretaria: { nome: area } }).secretaria.nome;
  const nomeArea = (area) => (((GC.data && GC.data.areas) || []).find((a) => a.id === area) || { nome: area }).nome;

  // Classifica uma ocorrência aberta pelo efeito na escola: rota (parada ou atrasada), estrada (desvio), água, energia.
  function eventoDe(o) {
    if (!o || o.status === 'resolvida' || o.duplicadaDe) return null;
    const tipo = String(o.tipo || '');
    const t = semAcento(o.titulo);
    const envolve = (o.areasEnvolvidas || []).includes('educacao');
    if (o.area === 'educacao' && tipo === 'transporte escolar') {
      const min = /(\d+)\s*min/.exec(t);
      const parada = /atolad|quebrad|pane|parad|acident/.test(t);
      const es = escolasCitadas(o, 3, { porPalavra: true }).sort((a, b) => (a.tipo === 'cmei') - (b.tipo === 'cmei'));
      return es.length ? { tipo: 'rota', o, escolas: es.slice(0, 1), parada, minutos: parada ? idadeDe(o) : min ? +min[1] : 30 } : null;
    }
    if (AGUA.includes(tipo) && (o.area === 'educacao' || envolve || o.area === 'infraestrutura')) {
      const es = o.area === 'educacao' ? escolasCitadas(o, 1, { porPalavra: true }) : escolasCitadas(o, envolve ? Math.max(1, quantasEscolas(o)) : 0);
      return es.length ? { tipo: 'agua', o, escolas: es } : null;
    }
    if (ENERGIA.includes(tipo) && (envolve || o.area === 'educacao')) {
      const es = escolasCitadas(o, 1, { porPalavra: o.area === 'educacao' });
      return es.length ? { tipo: 'energia', o, escolas: es } : null;
    }
    if (ESTRADA.includes(tipo) && ['infraestrutura', 'defesa_civil'].includes(o.area)) {
      // Estrada só pesa onde há rota: escola da zona rural ou dos distritos.
      const es = escolasCitadas(o, envolve ? Math.max(1, quantasEscolas(o)) : 0).filter(rural);
      if (!es.length) return null;
      const km = /desvian\w*\s+(\d+)\s*km/.exec(semAcento(evid(o)));
      const interrompida = /interromp|bloquead|caiu|caid/.test(t);
      return { tipo: 'estrada', o, escolas: es, km: km ? +km[1] : null, parada: interrompida && !km, minutos: km ? +km[1] * 2 : interrompida ? 0 : 15 };
    }
    return null;
  }
  const ocorrenciasDe = (ctx) => (ctx && ctx.ocorrencias) || (GC.data && GC.data.ocorrencias) || [];
  const eventos = (ctx) => ocorrenciasDe(ctx).map(eventoDe).filter(Boolean);

  // ---- dia de referência ----
  const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  function diaDeAula(hoje = hojeIso()) {
    const t = utc(hoje);
    const d = new Date(t).getUTCDay();
    if (d === 0 || d === 6) return { iso: isoDe(t - (d === 6 ? 1 : 2) * DIA), letivo: false, hoje, semana: 'sexta-feira' };
    return { iso: hoje, letivo: true, hoje, semana: SEMANA[d] };
  }
  const diaAnterior = (iso) => { let t = utc(iso) - DIA; while ([0, 6].includes(new Date(t).getUTCDay())) t -= DIA; return isoDe(t); };
  const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;

  // ---- rotas do transporte escolar ----
  // Cada veículo faz a viagem da manhã e a da tarde: alunos por viagem = transportados / veículos / 2.
  const CAPACIDADE = { onibus: 48, van: 16 };
  const DEFEITOS = ['freio', 'pneus carecas', 'cintos de segurança', 'tacógrafo', 'saída de emergência'];
  function montarRotas(forcar = new Set()) {
    const hoje = hojeIso();
    const out = [];
    escolas().forEach((e) => {
      if (!rural(e) && !forcar.has(e.id)) return;
      const r = sorteio(`rota|${e.inep || e.id}`);
      const transp = Math.max(8, Math.round(e.alunos * (rural(e) ? 0.34 + r() * 0.16 : 0.12)));
      const n = Math.max(1, Math.ceil(transp / (2 * CAPACIDADE.onibus)));
      const loc = localidade(e);
      for (let k = 0; k < n; k++) {
        const alunos = Math.round(transp / n);
        const veiculo = alunos / 2 > CAPACIDADE.van ? 'onibus' : 'van';
        const v = r();
        const vistoria = v < 0.08
          ? { situacao: 'reprovada', defeito: DEFEITOS[Math.floor(r() * DEFEITOS.length)], ate: null }
          : v < 0.2 ? { situacao: 'vence', ate: isoDe(utc(hoje) + Math.round(5 + r() * 23) * DIA) }
            : { situacao: 'em_dia', ate: isoDe(utc(hoje) + Math.round(40 + r() * 130) * DIA) };
        out.push({
          id: `rt-${e.inep || e.id}-${k + 1}`, nome: `Rota ${loc}${n > 1 ? ` ${k + 1}` : ''}`, escolaId: e.id, escola: e.nome, bairroId: e.bairroId,
          lugar: lugarDe(e), localidade: loc, alunos, veiculo, km: Math.round(12 + r() * 50), partida: hhmm(5 * 60 + 35 + Math.round(r() * 40)),
          lat: e.lat, lng: e.lng, vistoria,
        });
      }
    });
    return out;
  }

  // Situação de cada rota no dia: as ocorrências decidem; sem ocorrência, um atraso leve de vez em quando (abaixo
  // dos 30 min que viram alerta).
  function rotasDoDia(ctx = {}) {
    const dia = diaDeAula(ctx.hoje);
    const evs = eventos(ctx);
    const forcar = new Set(evs.filter((x) => x.tipo === 'rota').flatMap((x) => x.escolas.map((e) => e.id)));
    const rotas = montarRotas(forcar);
    rotas.forEach((rt) => {
      const r = sorteio(`rotadia|${dia.iso}|${rt.id}`);
      rt.situacao = 'no_horario'; rt.minutos = 0; rt.motivo = ''; rt.ocorrenciaId = null; rt.pasta = null;
      if (r() < 0.07) { rt.situacao = 'atrasada'; rt.minutos = Math.round(8 + r() * 14); rt.motivo = 'trânsito na saída da comunidade'; }
    });
    const daEscola = (id) => rotas.filter((rt) => rt.escolaId === id);
    evs.forEach((ev) => {
      if (ev.tipo === 'rota') {
        const alvo = daEscola(ev.escolas[0].id).find((rt) => norm(ev.o.titulo).includes(norm(rt.localidade))) || daEscola(ev.escolas[0].id)[0];
        if (!alvo) return;
        Object.assign(alvo, { situacao: ev.parada ? 'parada' : 'atrasada', minutos: ev.minutos, motivo: ev.o.titulo, ocorrenciaId: ev.o.id, pasta: 'educacao' });
      }
      if (ev.tipo === 'estrada') {
        ev.escolas.forEach((e) => daEscola(e.id).forEach((rt) => {
          if (rt.situacao === 'parada') return;
          Object.assign(rt, { situacao: ev.parada ? 'parada' : 'desvio', minutos: ev.minutos, motivo: ev.km ? `${ev.o.titulo}: desvio de ${ev.km} km` : ev.o.titulo, ocorrenciaId: ev.o.id, pasta: ev.o.area });
        }));
      }
    });
    const ORD = { parada: 0, desvio: 1, atrasada: 2, no_horario: 3 };
    return rotas.sort((a, b) => ORD[a.situacao] - ORD[b.situacao] || b.minutos - a.minutos || b.alunos - a.alunos);
  }

  // ---- professores do dia ----
  const MOTIVOS_FALTA = [['atestado médico', 5], ['consulta marcada', 2], ['licença', 1], ['problema de família', 2], ['sem justificativa', 1]];
  const COBERTURAS = ['professor de apoio da escola', 'coordenação pedagógica assumiu', 'banco de substitutos', 'turmas juntadas com outra professora'];
  const ANOS = ['1º ano', '2º ano', '3º ano', '4º ano', '5º ano', '6º ano', '7º ano', '8º ano', '9º ano', 'Infantil IV', 'Infantil V'];
  function professoresDoDia(iso) {
    const porEscola = [];
    escolas().forEach((e) => {
      const r = sorteio(`prof|${iso}|${e.id}`);
      let faltas = 0;
      for (let i = 0; i < e.professores; i++) if (r() < 0.024) faltas++;
      if (!faltas) return;
      const itens = [];
      for (let i = 0; i < faltas; i++) {
        const coberta = r() < (rural(e) ? 0.6 : 0.84);
        const ano = e.tipo === 'cmei' ? ANOS[9 + Math.floor(r() * 2)] : ANOS[Math.floor(r() * (anosFinais(e) > 0 ? 9 : 5))];
        itens.push({ ano, motivo: escolherPeso(r, MOTIVOS_FALTA), coberta, cobertura: coberta ? COBERTURAS[Math.floor(r() * COBERTURAS.length)] : null, hora: hhmm(6 * 60 + 20 + Math.round(r() * 55)) });
      }
      const sem = itens.filter((x) => !x.coberta).length;
      const turma = rural(e) ? 18 : 26;
      porEscola.push({ escolaId: e.id, escola: e.nome, bairroId: e.bairroId, lugar: lugarDe(e), faltas, cobertas: faltas - sem, semCobertura: sem, alunosSemAula: sem * Math.min(turma, Math.round(e.alunos / Math.max(1, e.professores) * 1.5)), itens });
    });
    porEscola.sort((a, b) => b.semCobertura - a.semCobertura || b.faltas - a.faltas);
    const faltas = somar(porEscola, (x) => x.faltas);
    const sem = somar(porEscola, (x) => x.semCobertura);
    return { faltas, cobertas: faltas - sem, semCobertura: sem, turmasSemAula: sem, alunosSemAula: somar(porEscola, (x) => x.alunosSemAula), escolas: porEscola, professores: somar(escolas(), (e) => e.professores) };
  }

  // ---- o dia de aula ----
  const EFEITO_AGUA = 'aula até as 10h e merenda seca';
  function dia(ctx = {}) {
    const ref = diaDeAula(ctx.hoje);
    const es = escolas();
    const evs = eventos(ctx);
    const rotas = rotasDoDia(ctx);
    const prof = professoresDoDia(ref.iso);
    // Estrutura: água e energia (da pasta e das outras).
    const estrutura = [];
    evs.filter((x) => x.tipo === 'agua' || x.tipo === 'energia').forEach((ev) => ev.escolas.forEach((e) => {
      if (estrutura.some((s) => s.escolaId === e.id)) return;
      estrutura.push({ escolaId: e.id, escola: e.nome, bairroId: e.bairroId, lugar: lugarDe(e), alunos: e.alunos, problema: ev.tipo === 'agua' ? 'sem água' : 'sem energia',
        efeito: ev.tipo === 'agua' ? (/vazand/.test(semAcento(ev.o.titulo)) ? 'banheiros interditados, aula normal' : EFEITO_AGUA) : 'aula sem ventilação; merenda fria',
        ocorrenciaId: ev.o.id, pasta: ev.o.area, titulo: ev.o.titulo, desdeMin: idadeDe(ev.o) });
    }));
    // Frequência: a média do mês de cada escola, a variação do dia e o efeito do que deu errado hoje.
    const paradasPorEscola = {};
    rotas.filter((rt) => rt.situacao === 'parada').forEach((rt) => { paradasPorEscola[rt.escolaId] = (paradasPorEscola[rt.escolaId] || 0) + rt.alunos; });
    const freqDe = (iso, comEventos) => es.map((e) => {
      const r = sorteio(`freq|${iso}|${e.id}`);
      let pct = (e.frequenciaPct || 94) + (r() - 0.6) * 2.4;
      if (comEventos && paradasPorEscola[e.id]) pct -= (paradasPorEscola[e.id] / e.alunos) * 100;
      if (comEventos && estrutura.some((s) => s.escolaId === e.id && s.problema === 'sem água' && s.efeito === EFEITO_AGUA)) pct -= 7;
      const lancada = !(rural(e) && r() < 0.07);
      return { e, pct: limitar(pct, 40, 100), lancada };
    });
    const hojeF = freqDe(ref.iso, true);
    const ontemF = freqDe(diaAnterior(ref.iso), false);
    const media = (xs) => { const l = xs.filter((x) => x.lancada); const p = somar(l, (x) => x.e.alunos); return p ? um(somar(l, (x) => x.pct * x.e.alunos) / p) : null; };
    const grupos = {};
    hojeF.filter((x) => x.lancada).forEach((x) => { const g = lugarDe(x.e); (grupos[g] = grupos[g] || []).push(x); });
    const porLugar = Object.entries(grupos).map(([nome, xs]) => ({ nome, pct: media(xs), escolas: xs.length, alunos: somar(xs, (x) => x.e.alunos), ausentes: Math.round(somar(xs, (x) => x.e.alunos * (100 - x.pct) / 100)) }))
      .sort((a, b) => a.pct - b.pct);
    const lancadas = hojeF.filter((x) => x.lancada).length;
    const presentes = Math.round(somar(hojeF.filter((x) => x.lancada), (x) => x.e.alunos * x.pct / 100));
    const ausentes = Math.round(somar(hojeF.filter((x) => x.lancada), (x) => x.e.alunos * (100 - x.pct) / 100));
    const meta = (GC.data && GC.data.secretarias && GC.data.secretarias.educacao && GC.data.secretarias.educacao.serie.meta) || 96;
    // Alunos sem aula hoje: rota parada (até o ônibus reserva), turma sem professor e escola que mandou para casa às 10h.
    const semAula = somar(rotas.filter((rt) => rt.situacao === 'parada'), (rt) => rt.alunos) + prof.alunosSemAula
      + somar(estrutura.filter((s) => s.efeito === EFEITO_AGUA), (s) => Math.round(s.alunos * 0.5));
    const comProblema = new Set([...rotas.filter((rt) => rt.situacao !== 'no_horario' && rt.ocorrenciaId).map((rt) => rt.escolaId), ...estrutura.map((s) => s.escolaId), ...prof.escolas.filter((p) => p.semCobertura).map((p) => p.escolaId)]);
    const contar = (s) => rotas.filter((rt) => rt.situacao === s).length;
    const frota = {
      total: rotas.length, onibus: rotas.filter((rt) => rt.veiculo === 'onibus').length, vans: rotas.filter((rt) => rt.veiculo === 'van').length,
      emDia: rotas.filter((rt) => rt.vistoria.situacao === 'em_dia').length, vence: rotas.filter((rt) => rt.vistoria.situacao === 'vence').sort((a, b) => a.vistoria.ate.localeCompare(b.vistoria.ate)),
      reprovadas: rotas.filter((rt) => rt.vistoria.situacao === 'reprovada'), alunos: somar(rotas, (rt) => rt.alunos),
    };
    return {
      ref, escolas: es.length, alunos: somar(es, (e) => e.alunos), comProblema: comProblema.size, semProblema: es.length - comProblema.size, alunosSemAula: semAula,
      rotas: { lista: rotas, total: rotas.length, noHorario: contar('no_horario'), atrasadas: contar('atrasada'), desvio: contar('desvio'), paradas: contar('parada'),
        alunos: somar(rotas, (rt) => rt.alunos), alunosAfetados: somar(rotas.filter((rt) => rt.situacao !== 'no_horario' && rt.ocorrenciaId), (rt) => rt.alunos) },
      professores: prof, estrutura,
      frequencia: { hoje: media(hojeF), ontem: media(ontemF), meta, presentes, ausentes, lancadas, semSinal: es.length - lancadas, porLugar },
      frota, ponte: ponte(ctx, rotas), avisos: avisos(rotas, prof, estrutura, lancadas, es.length),
      real: real(),
    };
  }

  // Avisos que chegaram de manhã (celular do motorista, diretor, GPS, diários), na ordem da hora. As rotas de uma mesma
  // ocorrência viram um aviso só; as faltas de professor, um por escola.
  function avisos(rotas, prof, estrutura, lancadas, total) {
    const out = [];
    const porOc = {};
    rotas.filter((rt) => rt.ocorrenciaId).forEach((rt) => { (porOc[rt.ocorrenciaId] = porOc[rt.ocorrenciaId] || []).push(rt); });
    Object.values(porOc).forEach((rts) => {
      const rt = rts[0];
      const cedo = rts.map((x) => x.partida).sort()[0].split(':').map(Number);
      const hora = hhmm(cedo[0] * 60 + cedo[1] + (rt.situacao === 'parada' ? 25 : 15));
      const alunos = somar(rts, (x) => x.alunos);
      const texto = rt.situacao === 'parada' ? `${rt.nome} parada: ${rt.motivo.charAt(0).toLowerCase()}${rt.motivo.slice(1)}. ${plural(alunos, 'aluno esperando', 'alunos esperando')}.`
        : rt.situacao === 'desvio' ? `${rts.length > 1 ? `${rts.length} rotas` : rt.nome} em desvio (${rt.motivo.replace(/: desvio de .*/, '')}): ${plural(alunos, 'aluno chega', 'alunos chegam')} uns ${rt.minutos} min depois.`
          : `${rt.nome} com ${rt.minutos} min de atraso.`;
      out.push({ hora, quem: rt.situacao === 'desvio' ? 'GPS da frota escolar' : 'Motorista, pelo celular', texto, tom: rt.situacao === 'parada' ? 'critico' : 'atencao', ocorrenciaId: rt.ocorrenciaId, escolaId: rt.escolaId });
    });
    estrutura.forEach((s) => out.push({ hora: '06:45', quem: `Direção da ${s.escola}`, texto: `${s.problema.charAt(0).toUpperCase()}${s.problema.slice(1)}: ${s.efeito}.`, tom: s.efeito === EFEITO_AGUA ? 'critico' : 'atencao', ocorrenciaId: s.ocorrenciaId, escolaId: s.escolaId }));
    prof.escolas.filter((p) => p.semCobertura).forEach((p) => {
      const sem = p.itens.filter((x) => !x.coberta);
      const anos = lista([...new Set(sem.map((x) => x.ano))]);
      out.push({ hora: sem.map((x) => x.hora).sort()[0], quem: `Direção da ${p.escola}`, texto: sem.length === 1 ? `Professora do ${anos} faltou (${sem[0].motivo}). Sem substituto até agora.` : `${sem.length} professoras faltaram (${anos}). Sem substituto até agora.`, tom: 'atencao', escolaId: p.escolaId, professor: true });
    });
    out.push({ hora: '08:40', quem: 'Diários de classe', texto: `Frequência lançada por ${lancadas} de ${total} escolas${total - lancadas ? `; ${total - lancadas} sem sinal lançam quando voltarem à sede` : ''}.`, tom: 'ok' });
    return out.sort((a, b) => a.hora.localeCompare(b.hora));
  }

  // ---- ponte entre pastas: o que é de outra secretaria e tira aluno da escola ----
  function impactoDe(ev, rotas) {
    const ids = new Set(ev.escolas.map((e) => e.id));
    const rts = rotas.filter((rt) => ids.has(rt.escolaId) && rt.ocorrenciaId === ev.o.id);
    const alunos = ev.tipo === 'estrada' ? somar(rts, (rt) => rt.alunos) : somar(ev.escolas, (e) => e.alunos);
    const nomes = ev.escolas.map((e) => e.nome);
    const efeito = ev.tipo === 'estrada'
      ? (ev.parada ? `${plural(rts.length, 'rota parada', 'rotas paradas')}: ${plural(alunos, 'aluno sem aula', 'alunos sem aula')}` : `${plural(rts.length, 'rota', 'rotas')} em desvio${ev.km ? ` de ${ev.km} km` : ''}: ${plural(alunos, 'aluno chega', 'alunos chegam')} uns ${ev.minutos} min atrasados`)
      : ev.tipo === 'agua' ? `${plural(ev.escolas.length, 'escola', 'escolas')} sem água: ${EFEITO_AGUA}` : `${plural(ev.escolas.length, 'escola', 'escolas')} sem energia`;
    return {
      ocorrenciaId: ev.o.id, titulo: ev.o.titulo, area: ev.o.area, pasta: nomePasta(ev.o.area), pastaCurta: nomeArea(ev.o.area), bairroId: ev.o.bairroId, severidade: ev.o.severidade,
      abertaHaMin: idadeDe(ev.o), tipo: ev.tipo,
      escolas: ev.escolas.map((e) => ({ id: e.id, nome: e.nome, alunos: e.alunos })), rotas: rts.map((rt) => ({ id: rt.id, nome: rt.nome, alunos: rt.alunos, situacao: rt.situacao })),
      alunos, efeito, marcadaPelaPasta: (ev.o.areasEnvolvidas || []).includes('educacao'),
      texto: `${efeito} (${lista(nomes.map(nomeCurto))}).`,
    };
  }
  function ponte(ctx = {}, rotas = null) {
    const rts = rotas || rotasDoDia(ctx);
    // Estrada primeiro (é o que tira a rota do caminho), depois pelo número de alunos.
    return eventos(ctx).filter((ev) => ev.o.area !== 'educacao' && ['estrada', 'agua', 'energia'].includes(ev.tipo)).map((ev) => impactoDe(ev, rts))
      .sort((a, b) => (b.tipo === 'estrada') - (a.tipo === 'estrada') || b.alunos - a.alunos);
  }
  // O detalhe de um alerta de outra pasta (js/gaveta.js) mostra o efeito na Educação.
  function impactoNaEducacao(o, ctx = {}) {
    if (!o || o.area === 'educacao') return null;
    const ev = eventoDe(o);
    if (!ev || !['estrada', 'agua', 'energia'].includes(ev.tipo)) return null;
    return impactoDe(ev, rotasDoDia(ctx));
  }

  // ---- aprendizagem: alfabetização no 2º ano e o 5º ano, turma a turma ----
  const NIVEIS = [['nao', 'Não alfabetizado'], ['incompleta', 'Alfabetização incompleta'], ['intermediario', 'Intermediário'], ['suficiente', 'Suficiente'], ['desejavel', 'Desejável']];
  const RODADAS = [['entrada', 'Diagnóstica de entrada', 'mar'], ['meio', 'Avaliação do meio do ano', 'jun'], ['saida', 'Diagnóstica de saída', 'out']];
  function aprendizagem() {
    const base = escolas().filter((e) => anosIniciais(e) >= 10);
    const peso = (e) => Math.max(3, Math.round(anosIniciais(e) / 5));
    const w = somar(base, peso);
    const mediaBase = w ? somar(base, (e) => (e.alfabetizacao3anoPct || 80) * peso(e)) / w : 80;
    const alvo = real() ? 89.5 : mediaBase;
    const desloca = alvo - mediaBase;
    const lst = base.map((e) => {
      const r = sorteio(`alfa|${e.inep || e.id}`);
      const alunos2 = peso(e);
      const queda = r() < 0.09 ? 9 + r() * 10 : 0; // algumas escolas bem abaixo (troca de professora, turma nova)
      const fim = Math.round(limitar((e.alfabetizacao3anoPct || 80) + desloca + (r() - 0.5) * 7 - queda, 52, 100));
      const rodadas = [Math.round(limitar(fim - (15 + r() * 13), 25, 100)), Math.round(limitar(fim - (4 + r() * 8), 35, 100)), fim];
      const suf = Math.min(fim, Math.round(7 + r() * 9));
      const resto = 100 - fim;
      const inter = Math.round(resto * 0.5);
      const inc = Math.round(resto * 0.32);
      const niveis = { nao: resto - inter - inc, incompleta: inc, intermediario: inter, suficiente: suf, desejavel: fim - suf };
      const lp5 = Math.round(limitar(fim - 30 + r() * 22, 18, 96));
      const mat5 = Math.round(limitar(lp5 - (6 + r() * 12), 12, 94));
      const naoAlf = Math.round(alunos2 * (100 - fim) / 100);
      return { escolaId: e.id, escola: e.nome, bairroId: e.bairroId, lugar: lugarDe(e), alunos2ano: alunos2, turmas: Math.max(1, Math.round(alunos2 / 22)), alfabetizadosPct: fim,
        rodadas, niveis, naoAlfabetizados: naoAlf, quinto: { alunos: Math.max(2, Math.round(anosIniciais(e) / 5)), lpAdequadoPct: lp5, matAdequadoPct: mat5 },
        situacao: fim < 75 ? 'critica' : fim < 85 ? 'atencao' : 'ok', subiu: fim - rodadas[0] };
    });
    const tot = somar(lst, (x) => x.alunos2ano);
    const pond = (f) => (tot ? um(somar(lst, (x) => f(x) * x.alunos2ano) / tot) : 0);
    const visitar = lst.filter((x) => x.situacao !== 'ok').sort((a, b) => b.naoAlfabetizados - a.naoAlfabetizados || a.alfabetizadosPct - b.alfabetizadosPct).slice(0, 6)
      .map((x) => Object.assign({}, x, { porque: `${plural(x.naoAlfabetizados, 'criança ainda não lê', 'crianças ainda não leem')} com autonomia em ${plural(x.turmas, 'turma', 'turmas')} do 2º ano (${x.alfabetizadosPct}% alfabetizadas)` }));
    const f = fatosCidade();
    return {
      escolas: lst.sort((a, b) => a.alfabetizadosPct - b.alfabetizadosPct), alunos2ano: tot, turmas: somar(lst, (x) => x.turmas),
      alfabetizadosPct: pond((x) => x.alfabetizadosPct), desejavelPct: pond((x) => x.niveis.desejavel),
      niveis: Object.fromEntries(NIVEIS.map(([id]) => [id, pond((x) => x.niveis[id])])),
      rodadas: RODADAS.map(([id, nome, mes], i) => ({ id, nome, mes, pct: pond((x) => x.rodadas[i]) })),
      naoAlfabetizados: somar(lst, (x) => x.naoAlfabetizados), visitar,
      porSituacao: { critica: lst.filter((x) => x.situacao === 'critica').length, atencao: lst.filter((x) => x.situacao === 'atencao').length, ok: lst.filter((x) => x.situacao === 'ok').length },
      quinto: { lp: pond((x) => x.quinto.lpAdequadoPct), mat: pond((x) => x.quinto.matAdequadoPct) },
      real: real() ? { alfabetizacao: FATOS.alfabetizacao, ideb: f && f.educacao ? f.educacao.ideb : null } : null,
      niveisNomes: NIVEIS, rodadasNomes: RODADAS,
    };
  }

  // ---- busca ativa ----
  const FASES_BUSCA = [
    { id: 'escola', nome: 'Contato da escola', frase: 'com a escola falando com a família', regra: '3 a 5 faltas seguidas: a escola fala com a família em até 48 h' },
    { id: 'visita', nome: 'Visita à família', frase: 'com visita à família', regra: '6 a 10 faltas: visita da escola com o agente comunitário de saúde' },
    { id: 'cras', nome: 'Com o CRAS', frase: 'acompanhados pelo CRAS', regra: '11 a 15 faltas: a assistência social acompanha a família' },
    { id: 'conselho', nome: 'Conselho Tutelar', frase: 'no Conselho Tutelar', regra: '16 faltas ou mais, ou família não encontrada' },
    { id: 'voltou', nome: 'Voltou à escola', frase: 'de volta à escola', regra: 'de volta nos últimos 7 dias' },
  ];
  const MOTIVOS_BUSCA = { sem_transporte: 'Sem transporte', trabalho: 'Trabalho na roça ou em casa', saude: 'Doença na família', mudanca: 'Mudou de endereço', gravidez: 'Gravidez', conflito: 'Conflito ou desinteresse', sem_contato: 'Ainda sem contato' };
  const LETRAS = 'AAAABCCDEEFFGGIJJJJKLLMMMNPRRRSSSTVW';
  const faseDe = (faltas) => (faltas >= 16 ? 'conselho' : faltas >= 11 ? 'cras' : faltas >= 6 ? 'visita' : 'escola');
  function casosBusca() {
    const es = escolas().filter((e) => anosIniciais(e) + anosFinais(e) > 0);
    const total = somar(es, (e) => anosIniciais(e) + anosFinais(e));
    const n = limitar(Math.round(total * 0.0045), 6, 140);
    const pesos = es.map((e) => [e, (anosIniciais(e) + anosFinais(e)) * Math.max(0.6, e.evasaoPct || 2) * (rural(e) ? 1.3 : 1)]);
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = sorteio(`busca|${i}`);
      const e = escolherPeso(r, pesos);
      const finais = anosFinais(e) > 0 && r() < anosFinais(e) / (anosIniciais(e) + anosFinais(e)) + 0.15;
      const idade = finais ? 11 + Math.floor(r() * 6) : 6 + Math.floor(r() * 5);
      const sexo = r() < 0.5 ? 'F' : 'M';
      const motivos = [['sem_transporte', rural(e) ? 4 : 1], ['trabalho', finais ? 4 : 1], ['saude', 2], ['mudanca', 1.5], ['conflito', finais ? 2 : 0.7], ['sem_contato', 3]];
      if (finais && sexo === 'F' && idade >= 13) motivos.push(['gravidez', 1.2]);
      const faltas = 3 + Math.floor(r() ** 2.3 * 24);
      const voltou = r() < 0.18;
      out.push({
        id: `BA-${1001 + i}`, iniciais: `${LETRAS[Math.floor(r() * LETRAS.length)]}. ${LETRAS[Math.floor(r() * LETRAS.length)]}.`, sexo, idade,
        ano: finais ? `${6 + Math.min(3, idade - 11)}º ano` : `${Math.min(5, Math.max(1, idade - 5))}º ano`, escolaId: e.id, escola: e.nome, bairroId: e.bairroId, lugar: lugarDe(e), rural: rural(e),
        faltas, motivo: escolherPeso(r, motivos), bolsaFamilia: r() < 0.56, fase: voltou ? 'voltou' : faseDe(faltas), diasNoFluxo: Math.max(1, Math.round(faltas * 1.3)),
      });
    }
    return out;
  }
  // overrides: { [id]: { fase, em, nota, quem } } do registro (js/tela-educacao.js grava no navegador).
  function buscaAtiva(ctx = {}, overrides = {}) {
    const rotasParadas = new Set(rotasDoDia(ctx).filter((rt) => rt.situacao === 'parada').map((rt) => rt.escolaId));
    const casos = casosBusca().map((c) => {
      const ov = overrides[c.id];
      const x = Object.assign({}, c, ov ? { fase: ov.fase, nota: ov.nota || '', movidoEm: ov.em || null } : {});
      x.rotaParadaHoje = x.motivo === 'sem_transporte' && rotasParadas.has(x.escolaId);
      x.abaixoBolsa = x.bolsaFamilia && x.fase !== 'voltou' && x.faltas > (x.idade < 6 ? 8 : 5);
      return x;
    });
    const ORD = { conselho: 0, cras: 1, visita: 2, escola: 3, voltou: 4 };
    casos.sort((a, b) => ORD[a.fase] - ORD[b.fase] || b.faltas - a.faltas);
    const abertos = casos.filter((c) => c.fase !== 'voltou');
    const motivos = Object.keys(MOTIVOS_BUSCA).map((id) => ({ id, nome: MOTIVOS_BUSCA[id], n: abertos.filter((c) => c.motivo === id).length })).filter((m) => m.n).sort((a, b) => b.n - a.n);
    return {
      casos, abertos: abertos.length, voltaram: casos.length - abertos.length, fases: FASES_BUSCA.map((f) => Object.assign({}, f, { n: casos.filter((c) => c.fase === f.id).length })),
      motivos, semTransporte: abertos.filter((c) => c.motivo === 'sem_transporte').length, rotaParadaHoje: abertos.filter((c) => c.rotaParadaHoje).length,
      bolsaFamilia: { abertos: abertos.filter((c) => c.bolsaFamilia).length, abaixo: casos.filter((c) => c.abaixoBolsa).length },
    };
  }
  // Mudar a fase de um caso: devolve o novo override (quem chama grava).
  function moverCaso(overrides, id, fase, { nota = '', quem = '', agora = Date.now() } = {}) {
    if (!FASES_BUSCA.some((f) => f.id === fase) || !casosBusca().some((c) => c.id === id)) return { ok: false, motivo: 'Caso ou etapa desconhecida.' };
    const novo = Object.assign({}, overrides, { [id]: { fase, nota: String(nota || '').slice(0, 280), quem, em: agora } });
    return { ok: true, overrides: novo };
  }

  // ---- dinheiro que depende de resultado ----
  function dinheiro(ctx = {}) {
    const ap = aprendizagem();
    const f = FATOS;
    // Participação nas avaliações por escola (simulada): o VAAR pede pelo menos 80% em cada etapa avaliada.
    const avaliadas = escolas().filter((e) => anosIniciais(e) + anosFinais(e) >= 15).map((e) => {
      const r = sorteio(`saeb|${e.inep || e.id}`);
      const pct = Math.round(limitar(97.5 - r() ** 5 * 30, 60, 100));
      return { escolaId: e.id, escola: e.nome, lugar: lugarDe(e), alunos: Math.round((anosIniciais(e) + anosFinais(e)) / 4.5), pct };
    }).sort((a, b) => a.pct - b.pct);
    const abaixo80 = avaliadas.filter((x) => x.pct < 80);
    const perto = avaliadas.filter((x) => x.pct >= 80 && x.pct < 85);
    const partRede = avaliadas.length ? um(somar(avaliadas, (x) => x.pct * x.alunos) / somar(avaliadas, (x) => x.alunos)) : null;
    const ehReal = real();
    // ICMS: a parte que entra pela educação. Real: o coeficiente do IQE 2026 sobre o índice total de 2027, aplicado ao
    // repasse mensal conhecido (estimativa). Simulado: proporcional à população.
    const pop = (GC.cidade && GC.cidade.populacao) || 100000;
    const icmsAno = ehReal ? f.icms.repasseMensal * 12 : pop * 230;
    const fatiaEdu = ehReal ? f.icms.iqeCoeficiente / f.icms.indice2027 : 0.13;
    const iqeAno = icmsAno * fatiaEdu;
    const media = 1 / f.icms.municipiosCE;
    const ganhoMedia = ehReal ? iqeAno * (media / f.icms.iqeParticipacao - 1) : iqeAno * 0.15;
    const vaar = ehReal ? f.vaar.valor2026 : Math.round(pop * 32);
    const candidatas = ap.escolas.filter((x) => x.alfabetizadosPct >= 97 && x.niveis.desejavel >= 85).sort((a, b) => b.alfabetizadosPct - a.alfabetizadosPct).slice(0, 5);
    const apoio = ap.escolas.filter((x) => x.situacao === 'critica').slice(0, 5);
    return {
      real: ehReal,
      total: vaar + iqeAno,
      vaar: {
        valor: vaar, real: ehReal, posicaoCE: ehReal ? f.vaar.posicaoCE : null, fonte: ehReal ? f.vaar.fonte2026 : null,
        habilitada2027: ehReal ? true : null, fonte2027: ehReal ? f.vaar.fonte2027 : null, habilitados2027: f.vaar.habilitados2027,
        condicoes: [
          { id: 'diretores', nome: 'Diretores escolhidos por critério técnico ou com a comunidade', situacao: 'cumprida', nota: 'Seleção de diretores com avaliação e consulta à comunidade escolar.' },
          { id: 'participacao', nome: 'Pelo menos 80% dos alunos nas avaliações nacionais', situacao: partRede != null && partRede < 80 ? 'risco' : abaixo80.length ? 'atencao' : 'cumprida', nota: `A rede chegou a ${String(partRede).replace('.', ',')}% no último Saeb${abaixo80.length ? `, mas ${plural(abaixo80.length, 'escola ficou', 'escolas ficaram')} abaixo de 80%; a próxima prova é em 2027` : ''}.` },
          { id: 'desigualdade', nome: 'Redução das desigualdades socioeconômicas e raciais', situacao: 'cumprida', nota: 'Medida pelo Inep com os resultados do Saeb.' },
          { id: 'colaboracao', nome: 'Regime de colaboração com o Estado', situacao: 'cumprida', nota: 'No Ceará, o ICMS distribuído pela educação conta como colaboração.' },
          { id: 'bncc', nome: 'Currículo alinhado à BNCC', situacao: 'cumprida', nota: 'Referencial curricular do Ceará, adotado pela rede.' },
        ],
        participacao: { rede: partRede, escolas: avaliadas, abaixo80, perto },
      },
      icms: {
        real: ehReal, pesos: f.icms.pesos, anoEstimado: iqeAno, fatiaEdu, ganhoMedia,
        participacao: ehReal ? f.icms.iqeParticipacao : null, media, coeficiente: ehReal ? f.icms.iqeCoeficiente : null, indice2027: ehReal ? f.icms.indice2027 : null,
        posicao2027: ehReal ? f.icms.posicao2027 : null, fonte: ehReal ? f.icms.fonte : null,
      },
      notaDez: { candidatas, apoio },
      aprendizagem: { alfabetizadosPct: ap.alfabetizadosPct, naoAlfabetizados: ap.naoAlfabetizados, visitar: ap.visitar.slice(0, 3) },
    };
  }

  // ---- prazos da pasta ----
  // Datas reais quando a regra é pública (com fonte); "prazo interno" quando a data é da Secretaria (simulada).
  function prazos(ctx = {}) {
    const hoje = ctx.hoje || hojeIso();
    const f = fatosCidade();
    const mat = f && f.educacao ? fmt(f.educacao.matriculasMunicipais) : fmt(somar(escolas(), (e) => e.alunos));
    const itens = [
      { id: 'censo-final', data: '2026-12-11', titulo: 'Censo Escolar 2026: resultado final da 1ª etapa no Diário Oficial', orgao: 'Inep / MEC',
        oque: `É a matrícula que vale para o Fundeb de 2027. Conferir se as ${mat} matrículas declaradas estão lá.`, real: true, fonte: 'Portaria MEC nº 217/2026, pela Agência Brasil', situacao: 'andando', resp: 'Coordenação do Censo Escolar' },
      { id: 'presenca', data: null, quando: 'dezembro', quandoSub: 'out. e nov.', ordem: '2026-12-20', titulo: 'Bolsa Família: frequência de outubro e novembro no Sistema Presença', orgao: 'MEC / MDS',
        oque: 'Registro de dois em dois meses, com o motivo de quem ficou abaixo de 75% (6 a 17 anos) ou de 60% (4 e 5 anos).', real: true, fonte: 'gov.br, Acompanhar a condicionalidade de educação do Bolsa Família', situacao: 'andando', resp: 'Coordenação do Bolsa Família na Educação' },
      { id: 'vistoria', data: '2027-01-22', titulo: 'Vistoria semestral do transporte escolar (Detran-CE)', orgao: 'Detran-CE',
        oque: 'Levar os veículos reprovados ou vencendo antes da volta às aulas.', real: false, prazoInterno: true, situacao: 'nao_comecou', resp: 'Coordenação de Transporte Escolar' },
      { id: 'siope', data: '2027-01-30', titulo: 'SIOPE: receitas e despesas da educação do 6º bimestre de 2026', orgao: 'FNDE',
        oque: 'Até 30 dias depois do fim do bimestre. Sem o envio, a cidade fica sem transferências voluntárias.', real: true, fonte: 'CNM, pelo Brasil 61', situacao: 'nao_comecou', resp: 'Contabilidade da Educação' },
      { id: 'pnae', data: '2027-01-29', titulo: 'Chamada pública da agricultura familiar para a merenda de 2027', orgao: 'Secretaria (PNAE)',
        oque: `Pelo menos ${FATOS.pnaeAgriculturaFamiliarPct}% da verba do PNAE com a agricultura familiar. Publicar antes da volta às aulas.`, real: false, prazoInterno: true, situacao: 'andando', resp: 'Nutrição escolar' },
      { id: 'censo-2etapa', data: '2027-02-01', ate: '2027-03-12', titulo: 'Censo Escolar 2026, 2ª etapa: situação do aluno', orgao: 'Inep',
        oque: 'Aprovação, reprovação, abandono e transferência de cada aluno, escola por escola, no Educacenso.', real: true, fonte: 'Portaria MEC nº 217/2026, pela Agência Brasil', situacao: 'nao_comecou', resp: 'Secretarias escolares' },
      ...(GC.redeEscolas ? (() => {
        const dl = GC.redeEscolas.diasLetivos(ctx);
        const n = dl.repor.length + dl.risco.length;
        const lot = GC.redeEscolas.lotacao(ctx);
        return [
          { id: 'ano-letivo', data: dl.calendario.fim, titulo: 'Fim do ano letivo de 2026: 200 dias em todas as escolas', orgao: 'Secretaria (escolas)',
            oque: `A LDB pede 200 dias letivos e 800 horas. ${n ? `${n === 1 ? 'Uma escola ainda precisa' : `${n} escolas ainda precisam`} repor dias (aba Escolas).` : 'Todas as escolas fecham os 200 dias.'}`, real: false, prazoInterno: true, situacao: n ? 'andando' : 'feito', resp: 'Coordenação pedagógica' },
          { id: 'seletivo-convocacao', data: '2027-01-20', titulo: `Convocação do seletivo nº ${lot.seletivo.numero} e lotação de 2027`, orgao: 'Secretaria (RH da Educação)',
            oque: `Lotar ${lot.seletivo.professores} professores e ${lot.seletivo.monitores} monitores antes da volta às aulas; ainda faltam ${lot.falta.professores + lot.falta.monitores} para chamar do cadastro reserva.`, real: false, prazoInterno: true, situacao: 'nao_comecou', resp: 'RH da Educação' },
        ];
      })() : []),
      ...(GC.CALENDARIO_MATRICULA ? [
        { id: 'renovacao', data: GC.CALENDARIO_MATRICULA.renovacao.ate, titulo: `Fim da renovação da matrícula para ${GC.CALENDARIO_MATRICULA.ano}`, orgao: 'Secretaria (escolas)',
          oque: 'Quem já estuda na rede confirma a vaga na escola. Quem não renovar passa para a busca ativa.', real: false, prazoInterno: true, situacao: 'andando', resp: 'Secretarias escolares' },
        { id: 'resultado-vagas', data: GC.CALENDARIO_MATRICULA.nova.resultado, titulo: 'Resultado dos pedidos de vaga nova', orgao: 'Secretaria (portal)',
          oque: 'Responder cada pedido (vaga confirmada, outra escola, documento ou lista de espera); a família vê no portal.', real: false, prazoInterno: true, situacao: 'andando', resp: 'Setor de matrícula' },
        { id: 'censo-2027', data: GC.CALENDARIO_MATRICULA.censo.data, titulo: 'Data de referência do Censo Escolar 2027', orgao: 'Inep / MEC',
          oque: `A matrícula que existe neste dia é a que conta para o Fundeb de ${GC.CALENDARIO_MATRICULA.censo.fundeb}. Criança fora da escola até aqui é dinheiro que não chega.`, real: true, fonte: 'Portaria MEC nº 264/2007, última quarta-feira de maio', situacao: 'nao_comecou', resp: 'Coordenação do Censo Escolar' },
      ] : []),
      { id: 'saeb', data: null, quando: '2027', quandoSub: '2º semestre', ordem: '2027-08-01', titulo: 'Saeb 2027: participação de pelo menos 80% (VAAR)', orgao: 'Inep',
        oque: 'Cada escola precisa levar ao menos 80% dos alunos avaliados no dia da prova; abaixo disso, a rede arrisca o VAAR.', real: true, fonte: 'Lei nº 14.113/2020, condições do VAAR', situacao: 'nao_comecou', resp: 'Diretores escolares' },
    ];
    return itens.map((p) => {
      const dias = p.data ? Math.round((utc(p.data) - utc(hoje)) / DIA) : null;
      const fim = p.ate ? Math.round((utc(p.ate) - utc(hoje)) / DIA) : null;
      const tom = p.situacao === 'feito' ? 'ok' : dias == null ? 'neutro' : dias < 0 && (fim == null || fim < 0) ? 'critico' : dias <= 15 ? 'critico' : dias <= 45 ? 'atencao' : 'neutro';
      return Object.assign({ dias, diasFim: fim, tom }, p);
    }).sort((a, b) => (a.data || a.ordem || '9999').localeCompare(b.data || b.ordem || '9999'));
  }

  // ---- ofícios: ler o pedido e rascunhar a resposta com os números da rede ----
  const ORGAOS = [
    [/promotoria|minist[eé]rio p[uú]blico|mpce|promotor/i, 'mp', 'Ministério Público do Ceará'],
    [/c[aâ]mara municipal|vereador|requerimento/i, 'camara', 'Câmara Municipal'],
    [/conselho tutelar/i, 'conselho_tutelar', 'Conselho Tutelar'],
    [/cacs|acompanhamento e controle social/i, 'cacs', 'Conselho do Fundeb (CACS)'],
    [/tribunal de contas|tce/i, 'tce', 'Tribunal de Contas do Estado'],
    [/defensoria/i, 'defensoria', 'Defensoria Pública'],
    [/conselho municipal de educa/i, 'cme', 'Conselho Municipal de Educação'],
  ];
  const ASSUNTOS = [
    ['vaar', /vaar|fundeb|complementa[cç][aã]o/i, 'complementação VAAR do Fundeb'],
    ['transporte', /transporte|[oô]nibus|rota|ve[ií]culo/i, 'transporte escolar'],
    ['frequencia', /frequ[eê]ncia|faltas?\b|evas[aã]o|abandono|busca ativa|infrequ/i, 'frequência e busca ativa'],
    ['merenda', /merenda|alimenta[cç][aã]o escolar|pnae/i, 'alimentação escolar'],
    ['aprendizagem', /alfabetiz|spaece|aprendizagem|ideb|saeb/i, 'aprendizagem'],
    ['inclusao', /acessibilidade|rampa|defici[eê]ncia|inclus|educa[cç][aã]o especial|aee\b/i, 'educação inclusiva'],
    ['professores', /professor|lota[cç][aã]o|car[eê]ncia|docente/i, 'professores'],
    ['concurso', /concurso|tempor[aá]ri|cargos? efetivos?|seletivo/i, 'concurso'],
    ['psicologos', /psic[oó]log|assistentes? socia|13\.935/i, 'psicólogos e assistentes sociais'],
    ['creche', /creche|educa[cç][aã]o infantil/i, 'vaga em creche'],
    ['matricula', /matr[ií]cula|vaga na escola|transfer[eê]ncia/i, 'matrícula'],
  ];
  const EXEMPLOS_OFICIO = [
    { id: 'of-mp-vaar', de: 'Ministério Público do Ceará · Promotoria de Justiça de Itapipoca', numero: '112/2026', recebidoHaDias: 2, prazoDias: 10,
      texto: 'OFÍCIO Nº 112/2026 – Promotoria de Justiça de Itapipoca\nÀ Senhora Secretária Municipal de Educação\nASSUNTO: FUNDEB – Complementação VAAR. Ciclo 2026/2027. Requisição de informações.\n\nSenhora Secretária,\nCom fundamento no art. 14, § 1º, da Lei nº 14.113/2020, requisito, no prazo de 10 (dez) dias úteis, as seguintes informações: (a) o percentual de participação dos estudantes da rede municipal nas avaliações nacionais, por escola; (b) os critérios adotados para a escolha dos diretores escolares; (c) as ações em curso para reduzir as desigualdades de aprendizagem; (d) a destinação dos recursos da complementação VAAR recebidos em 2026.\nAtenciosamente,\nPromotor(a) de Justiça' },
    { id: 'of-camara-calugi', de: 'Câmara Municipal de Itapipoca · Requerimento de vereador', numero: '287/2026', recebidoHaDias: 1, prazoDias: 15,
      texto: 'REQUERIMENTO Nº 287/2026\nO vereador que este subscreve requer à Secretaria Municipal de Educação informações sobre o transporte escolar dos alunos de Calugi e do Macaco: quantos alunos estão sem aula ou chegando atrasados desde que a estrada Calugi–Macaco foi interrompida, e quais providências foram tomadas. Prazo: 15 dias.' },
    { id: 'of-ct-frequencia', de: 'Conselho Tutelar de Itapipoca', numero: '45/2026', recebidoHaDias: 3, prazoDias: 5,
      texto: 'OFÍCIO Nº 45/2026 – Conselho Tutelar\nÀ Secretaria Municipal de Educação\nSolicitamos, no prazo de 5 dias, informações sobre a frequência escolar do estudante de código BA-1004 e as medidas adotadas pela escola (busca ativa) antes do encaminhamento a este Conselho.' },
    { id: 'of-dp-creche', de: 'Defensoria Pública do Ceará · Núcleo de Itapipoca', numero: '318/2026', recebidoHaDias: 1, prazoDias: 5,
      texto: 'OFÍCIO Nº 318/2026 – Defensoria Pública do Estado do Ceará, Núcleo de Itapipoca\nÀ Secretaria Municipal de Educação\nAssunto: vaga em creche.\nA assistida, moradora do bairro Madalenas, informa que a filha de 2 anos está na fila do CEI Francisca de Sousa Braga sem previsão de vaga. Solicitamos, no prazo de 5 (cinco) dias, informar a posição na fila, a previsão de vaga e as alternativas de matrícula em unidade próxima, sob pena das medidas judiciais cabíveis.' },
    { id: 'of-mp-concurso', de: 'Ministério Público do Ceará · 4ª Promotoria de Justiça de Itapipoca', numero: '201/2026', recebidoHaDias: 4, prazoDias: 15,
      texto: 'OFÍCIO Nº 201/2026 – 4ª Promotoria de Justiça de Itapipoca\nÀ Senhora Secretária Municipal de Educação\nAssunto: acompanhamento da recomendação de 09/07/2026 (concurso público para os cargos efetivos vagos).\nRequisito, no prazo de 15 (quinze) dias, informar: (a) o número de cargos efetivos vagos na Secretaria de Educação, por cargo; (b) o número de professores e monitores contratados temporariamente em 2026 e os previstos para 2027 pelo processo seletivo nº 05/2026; (c) o cronograma do concurso público.' },
    { id: 'of-mp-psicologos', de: 'Ministério Público do Ceará · Centro de Apoio da Educação', numero: 'Circular 0059/2026', recebidoHaDias: 8, prazoDias: 20,
      texto: 'OFÍCIO CIRCULAR Nº 0059/2026 – Ministério Público do Estado do Ceará (MPCE)\nConsulta sobre a implementação da Lei nº 13.935/2019\nAos Municípios do Estado do Ceará\nSolicitamos informar: se a rede municipal de educação conta com psicólogos e assistentes sociais; quantos são e se todos os cargos estão preenchidos; onde atuam (sede da Secretaria, escolas ou centros de outras secretarias); e como é feito o atendimento às escolas.' },
    { id: 'of-cacs-transporte', de: 'Conselho do Fundeb (CACS) de Itapipoca', numero: '9/2026', recebidoHaDias: 6, prazoDias: 20,
      texto: 'OFÍCIO Nº 9/2026 – CACS/FUNDEB\nSolicitamos a relação dos veículos do transporte escolar com a situação da vistoria semestral do Detran-CE e as medidas para os veículos reprovados, para o parecer do Conselho.' },
  ];
  function lerOficio(texto) {
    const t = String(texto || '');
    const orgao = (ORGAOS.find(([re]) => re.test(t)) || [null, 'outro', ''])[1];
    const orgaoNome = (ORGAOS.find(([re]) => re.test(t)) || [null, null, 'Órgão não identificado'])[2];
    const numero = (/n[º°o.]\s*([\d./-]+\d)/i.exec(t) || [])[1] || '';
    const prazo = /(\d+)\s*(?:\([^)]*\)\s*)?dias(\s*[uú]teis)?/i.exec(t);
    // O nome do conselho do Fundeb não é assunto ("CACS/FUNDEB" pedindo a lista de veículos é sobre transporte).
    const corpo = t.replace(/cacs\s*[/–-]?\s*fundeb|conselho (?:municipal )?(?:de acompanhamento e controle social )?do fundeb/gi, ' ');
    const assuntos = ASSUNTOS.filter(([, re]) => re.test(corpo)).map(([id, , nome]) => ({ id, nome }));
    const casos = [...new Set((t.match(/BA-\d{4}/g) || []))];
    const fr = fracasDaCidade();
    const lugares = ((GC.data && GC.data.bairros) || []).filter((b) => b.nome.length > 3 && norm(t).includes(norm(b.nome))).map((b) => b.id);
    return { orgao, orgaoNome, numero, prazoDias: prazo ? +prazo[1] : null, uteis: !!(prazo && prazo[2]), assuntos: assuntos.length ? assuntos : [{ id: 'geral', nome: 'informações da rede' }], casos, lugares, termos: termos(t, fr).slice(0, 12) };
  }
  // Parágrafos da resposta, um bloco por assunto, com os números da rede (o que é simulado vai para "conferir").
  function rascunharOficio(texto, ctx = {}) {
    const lido = lerOficio(texto);
    const cidade = (GC.cidade && GC.cidade.nome) || 'Vila Dourada';
    const d = dia(ctx);
    const ap = aprendizagem();
    const ba = buscaAtiva(ctx, ctx.overrides || {});
    const di = dinheiro(ctx);
    const f = fatosCidade();
    const par = [];
    const conferir = [];
    const anexos = [];
    const ids = lido.assuntos.map((a) => a.id);
    if (ids.includes('vaar')) {
      const p = di.vaar.participacao;
      par.push(`Sobre a participação nas avaliações nacionais: na última edição do Saeb, a rede teve ${String(p.rede).replace('.', ',')}% de participação. ${p.abaixo80.length ? `${plural(p.abaixo80.length, 'escola ficou', 'escolas ficaram')} abaixo de 80% (${lista(p.abaixo80.slice(0, 4).map((x) => `${nomeCurto(x.escola)}, ${x.pct}%`))}) e ${p.abaixo80.length === 1 ? 'tem' : 'têm'} plano de mobilização das famílias para a prova de 2027.` : 'Todas as escolas ficaram acima de 80%.'} A tabela por escola segue em anexo.`);
      par.push('Sobre a escolha dos diretores: a rede adota seleção com avaliação técnica e consulta à comunidade escolar, conforme a legislação municipal, cuja cópia segue em anexo.');
      par.push(`Sobre a redução das desigualdades: as ${plural(ap.visitar.length, 'escola', 'escolas')} com menor alfabetização no 2º ano recebem visita mensal da equipe pedagógica e reforço no contraturno; hoje ${plural(ap.naoAlfabetizados, 'criança do 2º ano ainda não está alfabetizada', 'crianças do 2º ano ainda não estão alfabetizadas')}, e cada uma tem acompanhamento por turma.`);
      if (di.vaar.real) par.push(`Sobre os recursos da complementação VAAR recebidos em 2026 (cerca de R$ ${fmt(Math.round(di.vaar.valor / 1e6))} milhões): a aplicação está registrada no SIOPE e o demonstrativo por programa segue em anexo.`);
      anexos.push('Participação no Saeb por escola', 'Lei municipal de seleção de diretores', 'Demonstrativo da aplicação do VAAR 2026 (SIOPE)');
      conferir.push('Participação por escola (simulada na demonstração): conferir com o Inep', 'Valor do VAAR aplicado em cada programa: conferir com a contabilidade');
    }
    if (ids.includes('transporte')) {
      const lugares = lido.lugares;
      const rts = d.rotas.lista.filter((rt) => !lugares.length || lugares.includes(rt.bairroId) || norm(texto).includes(norm(rt.localidade)));
      const afetadas = rts.filter((rt) => rt.situacao !== 'no_horario' && rt.ocorrenciaId);
      const pontes = d.ponte.filter((p) => p.tipo === 'estrada' && (!lugares.length || lugares.includes(p.bairroId)));
      par.push(`O transporte escolar atende ${plural(d.rotas.alunos, 'aluno', 'alunos')} em ${plural(d.rotas.total, 'rota', 'rotas')} (${plural(d.frota.onibus, 'ônibus', 'ônibus')} e ${plural(d.frota.vans, 'van', 'vans')}).${lugares.length ? ` Na região citada, são ${plural(rts.length, 'rota', 'rotas')} e ${plural(somar(rts, (rt) => rt.alunos), 'aluno', 'alunos')}.` : ''}`);
      const querOcorrencias = lugares.length > 0 || /atras|sem aula|parad|interromp|providenc/i.test(texto);
      if (querOcorrencias) pontes.forEach((p) => par.push(`A ocorrência "${p.titulo}" está aberta na ${p.pasta} há ${tempo(p.abertaHaMin)}. Efeito na Educação: ${p.efeito}. A Secretaria pediu prioridade à ${p.pasta} e acompanha o desvio até a liberação do trecho.`));
      if (querOcorrencias) afetadas.filter((rt) => !pontes.some((p) => p.ocorrenciaId === rt.ocorrenciaId)).forEach((rt) => par.push(`${rt.nome}: ${rt.situacao === 'parada' ? 'parada' : `${rt.minutos} min de atraso`} (${rt.motivo.charAt(0).toLowerCase()}${rt.motivo.slice(1)}).`));
      if (/vistoria|detran/i.test(texto) || lido.orgao === 'cacs') {
        par.push(`Sobre a vistoria semestral do Detran-CE: ${plural(d.frota.emDia + d.frota.vence.length, 'veículo está', 'veículos estão')} com a vistoria em dia (${plural(d.frota.vence.length, 'vence', 'vencem')} nos próximos 30 dias) e ${plural(d.frota.reprovadas.length, 'foi reprovado', 'foram reprovados')}. Os reprovados não rodam: as rotas usam veículo reserva até o reparo (${lista([...new Set(d.frota.reprovadas.map((rt) => rt.vistoria.defeito))])}).`);
        anexos.push('Relação dos veículos com a situação da vistoria');
      }
      anexos.push('Relação das rotas e alunos transportados');
      conferir.push('Número de rotas, veículos e alunos transportados (simulados na demonstração)');
    }
    if (ids.includes('frequencia')) {
      par.push(`A frequência média da rede hoje é de ${String(d.frequencia.hoje).replace('.', ',')}% (meta de ${d.frequencia.meta}%). A busca ativa acompanha ${plural(ba.abertos, 'estudante', 'estudantes')} com 3 ou mais faltas seguidas: ${lista(ba.fases.filter((fa) => fa.id !== 'voltou' && fa.n).map((fa) => `${fa.n} ${fa.frase}`))}; ${plural(ba.voltaram, 'voltou', 'voltaram')} à escola na última semana.`);
      lido.casos.forEach((id) => {
        const c = ba.casos.find((x) => x.id === id);
        if (!c) { par.push(`O código ${id} não consta na busca ativa da rede; a escola será consultada.`); return; }
        const fase = FASES_BUSCA.find((fa) => fa.id === c.fase);
        par.push(`Estudante ${c.id} (${c.iniciais}, ${c.idade} anos, ${c.ano}, ${c.escola}): ${c.faltas} faltas seguidas. Motivo levantado: ${MOTIVOS_BUSCA[c.motivo].toLowerCase()}. Etapa atual: ${fase.frase} (${fase.regra}).${c.bolsaFamilia ? ' A família recebe o Bolsa Família; a frequência é registrada no Sistema Presença com o motivo.' : ''}`);
      });
      anexos.push('Histórico de contatos da busca ativa');
      conferir.push('Casos e etapas da busca ativa (simulados na demonstração): conferir com a escola');
    }
    if (ids.includes('aprendizagem')) {
      par.push(`${di.real && ap.real ? `Em ${FATOS.alfabetizacao.ano}, ${String(FATOS.alfabetizacao.pct).replace('.', ',')}% dos alunos estavam alfabetizados (${FATOS.alfabetizacao.posicao}). ` : ''}Na diagnóstica de saída deste ano, ${String(ap.alfabetizadosPct).replace('.', ',')}% das crianças do 2º ano estão alfabetizadas; ${plural(ap.visitar.length, 'escola tem', 'escolas têm')} plano de reforço por turma.${ap.real && ap.real.ideb ? ` O Ideb ${ap.real.ideb.ano} da rede foi ${String(ap.real.ideb.anosIniciais).replace('.', ',')} nos anos iniciais e ${String(ap.real.ideb.anosFinais).replace('.', ',')} nos anos finais.` : ''}`);
      conferir.push('Resultado da diagnóstica de saída (simulado na demonstração)');
    }
    const RE = GC.redeEscolas;
    const ovE = GC.lerOverridesEscolas ? GC.lerOverridesEscolas() : {};
    if (ids.includes('inclusao')) {
      if (RE) {
        const n = RE.inclusao(ctx);
        par.push(`A rede tem ${plural(n.total, 'matrícula', 'matrículas')} de educação especial em ${plural(n.escolasComAlunos, 'escola', 'escolas')}${f ? ` (${f.educacao.censo})` : ''}. ${plural(n.precisamApoio, 'estudante precisa', 'estudantes precisam')} de apoio de monitor em sala; para 2027, são ${plural(n.monitoresPrecisa, 'monitor', 'monitores')}, ${fmt(n.monitores2027)} pelo processo seletivo e ${fmt(n.faltaMonitores)} a convocar do cadastro reserva.`);
        par.push(`O atendimento educacional especializado funciona em ${plural(n.salasRecursos, 'sala de recursos multifuncionais', 'salas de recursos multifuncionais')}. ${n.longeDoAee.length ? `Para ${plural(n.longeDoAee.length, 'escola que fica', 'escolas que ficam')} a mais de 5 km de uma sala, a Secretaria inclui o deslocamento no transporte escolar do contraturno.` : ''} O atendimento não depende de laudo médico.`);
        anexos.push('Alunos da educação especial, monitores e salas de recursos por escola');
        conferir.push('Monitores, salas de recursos e alunos que precisam de apoio (simulados na demonstração)');
      } else {
        const esp = somar(escolas(), (e) => (e.etapas ? e.etapas.especial : 0));
        par.push(`A rede tem ${plural(esp, 'matrícula', 'matrículas')} de educação especial${f ? ` (${f.educacao.censo})` : ''}. As adaptações de acessibilidade seguem o plano de obras da pasta, com prioridade para as escolas que recebem estudantes com deficiência.`);
      }
      if (/acessibilidade|rampa/i.test(texto)) conferir.push('Escolas adaptadas e cronograma de obras: conferir com a Infraestrutura');
    }
    if (ids.includes('merenda')) {
      if (RE) {
        const m = RE.merenda(ctx, ovE.merenda || {});
        par.push(`A rede serve ${plural(m.refeicoesDia, 'refeição', 'refeições')} por dia. O repasse federal do PNAE é de cerca de R$ ${fmt(Math.round(m.pnae.repasseAno / 1e5) / 10).replace('.', ',')} milhões por ano, pelo valor por aluno de 2026; pelo menos ${m.pnae.afMinPct}% vai para a agricultura familiar, e em 2026 a compra está em ${String(m.pnae.afPct).replace('.', ',')}%. ${m.sem.length ? `Hoje ${plural(m.sem.length, 'escola está', 'escolas estão')} sem merenda (${lista(m.sem.slice(0, 3).map((l) => `${nomeCurto(l.escola)}: ${l.motivo}`))}), com remanejamento da escola mais próxima.` : 'Hoje todas as escolas têm merenda.'}`);
        conferir.push('Estoques e compra da agricultura familiar (simulados na demonstração)');
      } else par.push(`A alimentação escolar segue o PNAE, com pelo menos ${FATOS.pnaeAgriculturaFamiliarPct}% da verba federal na compra da agricultura familiar. A chamada pública de 2027 está em preparação.`);
      conferir.push('Percentual efetivamente comprado da agricultura familiar em 2026');
    }
    if ((ids.includes('professores') || ids.includes('concurso')) && RE) {
      const l = RE.lotacao(ctx);
      par.push(`Em 2026, a rede tem ${plural(l.quadro2026.professores, 'professor', 'professores')}: ${fmt(l.quadro2026.efetivos)} efetivos e ${fmt(l.quadro2026.temporarios)} temporários (${String(l.quadro2026.pctTemporario).replace('.', ',')}%). Para as ${fmt(l.necessidade.turmas)} turmas de ${l.ano}, são necessários ${plural(l.necessidade.professores, 'professor', 'professores')} e ${plural(l.necessidade.monitores, 'monitor', 'monitores')} de apoio à pessoa com deficiência.`);
      par.push(`Permanecem ${plural(l.efetivos2027, 'efetivo', 'efetivos')}. O processo seletivo nº ${l.seletivo.numero}${l.seletivo.real ? ` (${fmt(l.seletivo.vagas)} vagas temporárias, inscrições encerradas em 25/11/2026)` : ''} cobre ${plural(l.seletivo.professores, 'professor', 'professores')} e ${plural(l.seletivo.monitores, 'monitor', 'monitores')}; o restante (${fmt(l.falta.professores)} professores e ${fmt(l.falta.monitores)} monitores) será chamado do cadastro reserva, com prioridade para ${lista(l.porLugar.slice(0, 3).map((p) => p.nome))}.`);
      if (ids.includes('concurso')) {
        par.push(`A Secretaria estima cerca de ${plural(l.concurso.cargosEducacao, 'cargo efetivo vago', 'cargos efetivos vagos')} na Educação, ocupados hoje por contratos temporários. Esse levantamento será encaminhado ao Gabinete para subsidiar o concurso; até a posse dos aprovados, a contratação temporária fica restrita às vagas sem servidor efetivo.`);
        anexos.push('Quadro de cargos efetivos vagos da Educação, por cargo');
        conferir.push('Cargos vagos por cargo e cronograma do concurso: conferir com o RH e o Gabinete (o texto não pode prometer data que não foi definida)');
      }
      anexos.push('Lotação de 2027 por escola e função');
      conferir.push('Quadro, turmas e divisão do seletivo por função (simulados na demonstração): conferir com o RH');
    } else if (ids.includes('professores')) {
      const r = GC.educacao ? GC.educacao.resumo() : null;
      par.push(`${r ? `A rede tem ${plural(r.professores, 'professor', 'professores')} em sala e ${plural(r.faltando, 'vaga ainda sem professor lotado', 'vagas ainda sem professor lotado')}. ` : ''}Hoje, ${plural(d.professores.faltas, 'professor faltou', 'professores faltaram')}; ${d.professores.cobertas} foram cobertos pela própria escola ou pelo banco de substitutos.`);
      conferir.push('Lotação e faltas de professores (simuladas na demonstração)');
    }
    if (ids.includes('psicologos') && RE) {
      const n = RE.inclusao(ctx);
      const e = n.equipe;
      par.push(`A rede municipal de educação conta com ${plural(e.psicologos, 'psicólogo', 'psicólogos')} e ${plural(e.assistentes, 'assistente social', 'assistentes sociais')}, lotados na sede da Secretaria, que atendem as escolas por agenda e por encaminhamento da busca ativa e da educação especial: hoje, 1 psicólogo para cerca de ${fmt(e.alunosPorPsicologo)} estudantes.`);
      par.push('A Secretaria reconhece que o número é insuficiente para o que a Lei nº 13.935/2019 prevê e estuda a ampliação das equipes multiprofissionais com recursos da educação.');
      conferir.push('Número de profissionais, vínculo e lotação (simulados na demonstração): conferir com o RH', 'A frase sobre a ampliação depende de decisão do Gabinete');
    }
    if (ids.includes('creche')) {
      const cr = GC.matriculasRede ? GC.matriculasRede.creche() : null;
      const citada = cr ? cr.unidades.find((u) => norm(texto).includes(norm(nomeCurto(u.escola)))) : null;
      if (cr) {
        if (citada) {
          par.push(`Na unidade ${citada.escola}, ${plural(citada.fila + citada.portal + citada.pedidos, 'criança espera', 'crianças esperam')} vaga, e ${plural(citada.abrem, 'vaga abre', 'vagas abrem')} para crianças novas em ${GC.CALENDARIO_MATRICULA.ano}, quando a turma de 3 anos passa para a pré-escola. A posição da criança na fila sai pelo protocolo da inscrição, que pedimos à família para confirmar.`);
          const alt = GC.matriculasRede.escolasPara('creche', citada ? (escolas().find((e) => e.id === citada.escolaId) || {}).bairroId : null)
            .map((e) => cr.unidades.find((u) => u.escolaId === e.id) || { escolaId: e.id, escola: e.nome, saldo: 1 }).filter((u) => u.escolaId !== citada.escolaId && u.saldo > 0).slice(0, 2);
          if (alt.length) par.push(`Como alternativa, há vaga em unidade próxima: ${lista(alt.map((u) => u.escola))}. Se a família quiser, a criança pode começar numa delas e seguir na fila da primeira opção.`);
        } else par.push(`Hoje ${plural(cr.fila + cr.portal + cr.pedidos, 'criança espera', 'crianças esperam')} vaga em creche na rede e ${plural(cr.abrem, 'vaga abre', 'vagas abrem')} em ${GC.CALENDARIO_MATRICULA.ano}.`);
      }
      par.push('A ampliação de vagas está no programa Primeira Infância na Escola do PPA 2026–2029.');
      anexos.push('Posição da criança na fila e unidades próximas com vaga');
      conferir.push('Posição na fila e vagas por unidade (simuladas na demonstração): conferir no sistema de matrícula');
    }
    if (ids.includes('matricula') && !ids.includes('creche') && GC.matriculasRede) {
      const m = GC.matriculasRede.resumo(ctx);
      par.push(`A matrícula de ${m.calendario.ano} está em andamento: ${String(m.renovacao.pct).replace('.', ',')}% dos alunos renovaram e ${plural(m.contagem.total, 'pedido de vaga nova chegou', 'pedidos de vaga nova chegaram')}, ${fmt(m.contagem.portal)} deles pelo Portal do Cidadão. Cada pedido recebe resposta (vaga confirmada, outra escola, documento ou lista de espera), que a família acompanha pelo protocolo.`);
      conferir.push('Números da matrícula (simulados na demonstração)');
    }
    if (ids.includes('geral') || !par.length) {
      par.push(`A rede municipal tem ${plural(d.escolas, 'escola', 'escolas')} e ${plural(d.alunos, 'matrícula', 'matrículas')}. As informações pedidas seguem detalhadas em anexo.`);
      conferir.push('Conferir se a resposta cobre todos os itens do pedido');
    }
    const prazoTexto = lido.prazoDias ? `${lido.prazoDias} dias${lido.uteis ? ' úteis' : ''}` : null;
    const ref = `${lido.numero ? `Ofício nº ${lido.numero}` : 'seu pedido'}${lido.orgaoNome && lido.orgao !== 'outro' ? ` (${lido.orgaoNome})` : ''}`;
    return {
      lido, cidade,
      titulo: `Resposta ao ${lido.numero ? `ofício nº ${lido.numero}` : 'ofício'}${lido.orgao !== 'outro' ? ` · ${lido.orgaoNome}` : ''}`,
      assunto: `Resposta sobre ${lista(lido.assuntos.map((a) => a.nome))}`,
      abertura: `Em atenção ao ${ref}, a Secretaria Municipal de Educação de ${cidade} presta as informações abaixo.`,
      paragrafos: par,
      fecho: 'A Secretaria fica à disposição para o que mais for preciso.',
      assinatura: 'Secretária Municipal de Educação',
      anexos: [...new Set(anexos)], conferir: [...new Set(conferir)], prazo: prazoTexto,
    };
  }
  // "40 min", "5 h", "2 dias".
  function tempo(min) {
    const m = Math.max(0, Math.round(min));
    if (m < 60) return `${m} min`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} h` : plural(Math.round(h / 24), 'dia', 'dias');
  }
  // Texto inteiro do ofício (para copiar e para o Word).
  function textoOficio(r, { data = hojeIso(), numero = '' } = {}) {
    const [a, m, d] = data.split('-').map(Number);
    const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return [
      `Ofício nº ${numero || '____/2026'} – Secretaria Municipal de Educação`,
      `${r.cidade}, ${d} de ${MES[m - 1]} de ${a}.`,
      '',
      `Assunto: ${r.assunto}`,
      '',
      r.abertura,
      '',
      ...r.paragrafos.flatMap((p, i) => [`${i + 1}. ${p}`, '']),
      r.anexos.length ? `Anexos: ${r.anexos.join('; ')}.` : '',
      '',
      r.fecho,
      '',
      r.assinatura,
    ].join('\n').replace(/\n{3,}/g, '\n\n');
  }

  // ---- resumo para a Maia e para o Início ----
  function resumo(ctx = {}) {
    const d = dia(ctx);
    const ap = aprendizagem();
    const ba = buscaAtiva(ctx, ctx.overrides || {});
    return { dia: d, aprendizagem: ap, busca: ba };
  }

  GC.redeEducacao = {
    dia, rotasDoDia, professoresDoDia, ponte, impactoNaEducacao, aprendizagem, buscaAtiva, moverCaso, casosBusca, dinheiro, prazos,
    lerOficio, rascunharOficio, textoOficio, exemplosOficio: () => EXEMPLOS_OFICIO.map((x) => Object.assign({}, x)), resumo,
    diaDeAula, localidade, rural, escolasCitadas, eventoDe, tempo,
    FASES_BUSCA, MOTIVOS_BUSCA, NIVEIS, RODADAS, FATOS,
  };
})(window.GC = window.GC || {});
