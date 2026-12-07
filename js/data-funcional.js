(function (GC) {
  // Vida funcional do servidor (portal do servidor, telas "Eu"): contracheque, férias, banco de horas e escala.
  // TUDO FICTÍCIO, gerado de forma determinística a partir do id da pessoa (a mesma pessoa vê os mesmos números em
  // qualquer aba) e do dia de hoje (os meses andam com o relógio da demonstração, js/relogio.js).
  // Só o servidor.html carrega este arquivo: o painel, o portal do cidadão e o site da Prefeitura não (o
  // tests/funcional.test.js confere). A tela mostra só o retrato de GC.usuarioAtual(). Salários são redondos e
  // plausíveis, e as rubricas e percentuais são inventados (nada de alíquota real).
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 2: só leitura; pedidos na fase 3).
  const DIA = 86400000;
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  GC.MESES_FUNCIONAL = MESES;
  const centavos = (v) => Math.round(v * 100) / 100;

  // Gerador de números a partir do id (mulberry32 sobre um hash simples).
  function semente(texto) {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i += 1) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function gerador(texto) {
    let a = semente(texto);
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const entre = (r, a, b) => a + Math.floor(r() * (b - a + 1));

  // Vencimento base por cargo (fictício). A primeira que casa vale.
  const SALARIOS = [
    [/engenheir/i, 8200], [/enfermeir/i, 5400], [/coordenador/i, 5600], [/assistente social/i, 4800], [/nutricionista/i, 4700],
    [/técnic/i, 4100], [/encarregad/i, 3800], [/socorrista/i, 3900], [/eletricista/i, 3600], [/guarda/i, 3600],
    [/fiscal/i, 3400], [/agente de trânsito/i, 3300], [/agente de defesa/i, 3300], [/motorista/i, 2950], [/operador/i, 2800],
    [/agente comunit/i, 2450], [/auxiliar/i, 2150],
  ];
  const salarioDe = (cargo) => (SALARIOS.find(([re]) => re.test(cargo || '')) || [null, 3000])[1];

  // Regime, dias da escala e tipos de dia moram em js/escala.js (o painel também lê a escala).

  const dataLocal = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const mesDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const hojeIso = () => (GC.relogio ? GC.relogio.hoje : isoDe(new Date()));
  GC.nomeMesFuncional = (aaaamm) => { const [a, m] = aaaamm.split('-').map(Number); return `${MESES[m - 1]} de ${a}`; };

  // Contracheque de um mês ('aaaa-mm'). As variáveis (horas extras, noturno) mudam de mês a mês, sempre iguais
  // para a mesma pessoa e o mesmo mês.
  function contracheque(u, base, anosCasa, regime, campo, mes) {
    const r = gerador(`${u.id}|${mes}`);
    const proventos = [['Vencimento', base]];
    const ats = centavos(base * Math.min(35, anosCasa) * 0.01);
    if (ats) proventos.push([`Adicional por tempo de serviço (${Math.min(35, anosCasa)}%)`, ats]);
    if (campo) proventos.push(['Adicional de insalubridade', 303.6]);
    if (regime === 'plantao_12x36') proventos.push(['Adicional noturno', centavos(entre(r, 18, 34) * 9.4)]);
    if (r() < 0.45) proventos.push(['Horas extras', centavos(entre(r, 4, 16) * base / 200 * 1.5)]);
    proventos.push(['Vale-alimentação', 600]);
    const tributavel = proventos.filter(([n]) => n !== 'Vale-alimentação').reduce((s, [, v]) => s + v, 0);
    const descontos = [['Previdência municipal', centavos((base + ats) * 0.11)]];
    const ir = centavos(Math.max(0, (tributavel - descontos[0][1] - 2600) * 0.12));
    if (ir > 0) descontos.push(['Imposto de renda', ir]);
    if (semente(u.id) % 3 === 0) descontos.push(['Plano de saúde dos servidores', 185]);
    if (semente(u.id) % 5 === 1) descontos.push(['Associação dos servidores', 42]);
    const total = (l) => centavos(l.reduce((s, [, v]) => s + v, 0));
    const fmt = (l) => l.map(([rubrica, valor]) => ({ rubrica, valor: centavos(valor) }));
    const bruto = total(proventos);
    const desc = total(descontos);
    return { mes, proventos: fmt(proventos), descontos: fmt(descontos), bruto, totalDescontos: desc, liquido: centavos(bruto - desc) };
  }

  // Retrato do servidor. opcoes: { hoje: 'aaaa-mm-dd' } (padrão: o do relógio).
  function de(u, { hoje = hojeIso() } = {}) {
    if (!u) return null;
    const r = gerador(u.id);
    const hojeD = dataLocal(hoje);
    const regime = GC.regimeDe(u);
    const campo = !!u.equipeId;
    const anoAdm = hojeD.getFullYear() - entre(r, 3, 18);
    const admissao = isoDe(new Date(anoAdm, entre(r, 0, 11), entre(r, 1, 28)));
    const anosCasa = Math.floor((hojeD - dataLocal(admissao)) / (365.25 * DIA));
    const base = salarioDe(u.cargo);
    const num = String(entre(r, 1, 9999)).padStart(4, '0');
    const matricula = `${anoAdm}.${num}-${(semente(u.id) % 9) + 1}`;
    const vinculo = anosCasa <= 4 && r() < 0.5 ? 'Contratado (prazo determinado)' : 'Efetivo';

    // Seis meses fechados, do mais novo para o mais antigo.
    const contracheques = Array.from({ length: 6 }, (_, i) => mesDe(new Date(hojeD.getFullYear(), hojeD.getMonth() - 1 - i, 1)))
      .map((mes) => contracheque(u, base, anosCasa, regime, campo, mes));

    // Férias: período aquisitivo que contém hoje (do aniversário de admissão), o anterior e as marcadas.
    const adm = dataLocal(admissao);
    let inicioAq = new Date(hojeD.getFullYear(), adm.getMonth(), adm.getDate());
    if (inicioAq > hojeD) inicioAq = new Date(hojeD.getFullYear() - 1, adm.getMonth(), adm.getDate());
    const fimAq = new Date(inicioAq.getFullYear() + 1, inicioAq.getMonth(), inicioAq.getDate() - 1);
    // O período anterior (já completo) é o que se marca agora; o limite é 12 meses depois do fim dele.
    const vencido = { de: isoDe(new Date(inicioAq.getFullYear() - 1, inicioAq.getMonth(), inicioAq.getDate())), ate: isoDe(new Date(inicioAq - DIA)) };
    const limite = isoDe(new Date(fimAq.getFullYear(), fimAq.getMonth(), fimAq.getDate()));
    const marcadas = [];
    const r2 = gerador(`${u.id}|ferias`);
    const gozados = [0, 10, 12, 15][entre(r2, 0, 3)];
    if (gozados) {
      const ini = new Date(hojeD.getFullYear(), hojeD.getMonth() - entre(r2, 2, 7), entre(r2, 1, 20));
      marcadas.push({ de: isoDe(ini), ate: isoDe(new Date(ini.getTime() + (gozados - 1) * DIA)), dias: gozados, situacao: 'gozadas' });
    }
    const saldoDias = Math.max(0, 30 - marcadas.reduce((s, f) => s + f.dias, 0));
    const ferias = { periodoAquisitivo: vencido, periodoAtual: { de: isoDe(inicioAq), ate: isoDe(fimAq) }, limite, saldoDias, marcadas };

    // Banco de horas: lançamentos dos últimos 60 dias.
    const MOTIVOS_MAIS = campo ? ['Ficou depois do horário: chuva forte', 'Mutirão de sábado', 'Atendimento de emergência', 'Serviço noturno na via'] : ['Ficou depois do horário: fechamento do mês', 'Reunião fora do horário', 'Evento da Prefeitura no sábado'];
    const MOTIVOS_MENOS = ['Folga do banco de horas', 'Saída para consulta médica', 'Saída antecipada combinada com a chefia'];
    const r3 = gerador(`${u.id}|horas`);
    const lancamentos = [];
    for (let k = 59; k >= 1; k -= 1) {
      const d = new Date(hojeD.getTime() - k * DIA);
      if (r3() < 0.14) {
        const credito = r3() < 0.72;
        const minutos = credito ? entre(r3, 2, 12) * 20 : -entre(r3, 3, 24) * 20;
        const lista = credito ? MOTIVOS_MAIS : MOTIVOS_MENOS;
        lancamentos.push({ dia: isoDe(d), minutos, motivo: lista[entre(r3, 0, lista.length - 1)] });
      }
    }
    const horas = { saldoMin: lancamentos.reduce((s, l) => s + l.minutos, 0), lancamentos: lancamentos.reverse() };

    // A escala é a mesma que o painel vê (js/escala.js); as férias já tiradas entram como ausências.
    const escala = {
      regime, padrao: GC.padraoDaEscala(u),
      ausencias: marcadas.map((f) => ({ tipo: 'ferias', de: f.de, ate: f.ate })),
      mes(aaaamm) { return GC.escalaDoMes(u, aaaamm, this.ausencias); },
    };
    escala.dias = escala.mes(mesDe(hojeD));

    return {
      ficticio: true, usuarioId: u.id, matricula, vinculo, admissao, anosCasa, cargaHoraria: regime === 'plantao_12x36' ? 36 : 40,
      regime, salarioBase: base, contracheques, ferias, horas, escala, hoje,
    };
  }

  // "Plantão amanhã, 7h às 19h", "Hoje: expediente até 17h", "Amanhã é folga".
  GC.linhaDaEscala = function (retrato) {
    if (!retrato) return '';
    const hoje = dataLocal(retrato.hoje);
    const amanhaIso = isoDe(new Date(hoje.getTime() + DIA));
    const dias = [...retrato.escala.dias, ...retrato.escala.mes(mesDe(new Date(hoje.getTime() + DIA)))];
    const dHoje = dias.find((d) => d.dia === retrato.hoje);
    const dAmanha = dias.find((d) => d.dia === amanhaIso);
    const h = (x) => x.replace(/^0/, '').replace(':00', 'h').replace(':', 'h');
    if (dHoje && dHoje.tipo === 'plantao') return `Você está de plantão hoje, até ${h(dHoje.fim)}`;
    if (dHoje && dHoje.tipo === 'ferias') return 'Você está de férias';
    if (dAmanha && dAmanha.tipo === 'plantao') return `Plantão amanhã, das ${h(dAmanha.inicio)} às ${h(dAmanha.fim)}`;
    if (dAmanha && dAmanha.tipo === 'sobreaviso') return `Sobreaviso amanhã, das ${h(dAmanha.inicio)} às ${h(dAmanha.fim)}`;
    if (dAmanha && dAmanha.tipo === 'folga' && dHoje && dHoje.tipo !== 'folga') return 'Amanhã é folga';
    return '';
  };

  // Dias corridos de 'aaaa-mm-dd' a 'aaaa-mm-dd', contando os dois.
  GC.diasEntre = (de, ate) => Math.round((dataLocal(ate) - dataLocal(de)) / DIA) + 1;

  GC.funcional = { de, contracheque: (u, mes) => (de(u).contracheques.find((c) => c.mes === mes) || null) };
})(window.GC = window.GC || {});
