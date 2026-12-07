(function (GC) {
  // Contratos da prefeitura: um registro para todas as origens, sem cópia (spec
  // docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md, fase 1).
  // - Serviço e fornecimento: escritos aqui (os seis de antes de js/data-gestao.js, com número, vigência, aditivos,
  //   fiscal, SLA de 12 meses, multas e glosas).
  // - Obra: toda obra de GC.obras.resumo() vira o contrato obra:<id>; valor, pago, empresa e prazo vêm dela. Só número,
  //   vigência e aditivos são escritos à parte (OBRAS, pelo id da obra).
  // - Concessão de ônibus: ct-onibus lê operadora, disponibilidade, meta e multa de GC.frota.resumo().
  // Datas escritas contra "hoje" = 05/11/2026 (GC.relogio.data). Valores em R$ milhões (multas e glosas em R$ mil) da
  // cidade média, escalados pela população como o resto de js/data-gestao.js. Tudo calculado na hora da chamada.
  // Quem lê: as telas #/contratos e #/orcamento, o widget Contratos e SLA (por GC.gestao.contratos), a agenda do
  // gabinete e a Maia (js/ia/tema-contratos.js).
  const BASE_POP = 250000;
  const fator = () => ((GC.cidade && GC.cidade.populacao) || BASE_POP) / BASE_POP;
  const r1 = (n) => Math.round(n * 10) / 10;
  const r2 = (n) => Math.round(n * 100) / 100;
  const d = (iso) => GC.relogio.data(iso);
  const DIA = 86400000;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const dias = (de, ate) => Math.round((utc(ate) - utc(de)) / DIA);
  const somarDias = (iso, n) => new Date(utc(iso) + n * DIA).toISOString().slice(0, 10);
  const somarAnos = (iso, n) => `${+iso.slice(0, 4) + n}${iso.slice(4)}`;
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  // Prazos da lei usados nas contas (Lei 14.133/2021).
  const VIGENCIA_MAX_ANOS = 10; // serviço e fornecimento contínuos (art. 107)
  const PRORROGACAO_DIAS = 365; // a prorrogação proposta: mais 12 meses
  const JANELA_90 = 90;
  const JANELA_60 = 60;
  const ADITIVO_ALTO_PCT = 20; // "aditivo perto do limite" nos números da tela

  // ---- serviço, fornecimento e concessão ----
  // sla: os 12 meses fechados até o mês do cenário (o último é outubro, com "hoje" em novembro), do mais antigo ao mais novo.
  // multas e glosas: atras = meses antes do último mês fechado (0 = o último).
  const SERVICOS = [
    {
      id: 'ct-luz', numero: '031/2022', objeto: 'Manutenção da iluminação pública', empresa: 'Luz da Cidade S.A.', tipo: 'servico',
      area: 'infraestrutura', programa: 'infra-iluminacao', modalidade: 'pregao', inicio: '2022-11-27', fimVigencia: '2026-11-27',
      valorOriginalMi: 9.8, limiteAditivoPct: 25, pagoMi: 10.9,
      aditivos: [
        { id: 'ad-1', tipo: 'valor', valorMi: 1.2, em: '2024-03-12', motivo: 'Ampliação do parque em 1.900 pontos nos loteamentos novos' },
        { id: 'ad-2', tipo: 'valor', valorMi: 0.96, em: '2025-08-18', motivo: 'Troca de 2.400 luminárias por LED no Centro' },
        { id: 'ad-3', tipo: 'prazo', dias: 365, em: '2025-11-20', motivo: 'Prorrogação por mais 12 meses' },
      ],
      sla: { metaPct: 90, valores: [91, 92, 90, 93, 91, 89, 92, 90, 88, 86, 84, 81], indicador: 'pontos reparados em até 48 h' },
      multas: [
        { atras: 0, valorMil: 18, motivo: 'Reparo acima de 48 h em 41 pontos', situacao: 'aplicada' },
        { atras: 1, valorMil: 12, motivo: 'Reparo acima de 48 h em 27 pontos', situacao: 'em_defesa' },
        { atras: 2, valorMil: 9, motivo: 'Reparo acima de 48 h em 19 pontos', situacao: 'paga' },
      ],
      glosas: [{ atras: 1, valorMil: 34, motivo: 'Pontos faturados sem a troca comprovada' }],
    },
    {
      id: 'ct-lixo', numero: '004/2021', objeto: 'Coleta e destinação de resíduos', empresa: 'LimpaMais Ambiental', tipo: 'servico',
      area: 'limpeza', programa: 'lim-coleta', modalidade: 'concorrencia', inicio: '2021-01-18', fimVigencia: '2027-01-18',
      valorOriginalMi: 33.9, limiteAditivoPct: 25, pagoMi: 33.6,
      aditivos: [
        { id: 'ad-1', tipo: 'valor', valorMi: 4.07, em: '2023-06-05', motivo: 'Coleta em dois bairros novos e um turno a mais no Centro' },
        { id: 'ad-2', tipo: 'prazo', dias: 365, em: '2026-01-10', motivo: 'Prorrogação por mais 12 meses' },
      ],
      sla: { metaPct: 95, valores: [96, 97, 95, 96, 95, 97, 96, 95, 96, 95, 94, 93], indicador: 'rotas feitas no horário' },
      multas: [
        { atras: 0, valorMil: 41, motivo: 'Rotas da Vila Nova e do Porto fora do horário', situacao: 'aplicada' },
        { atras: 1, valorMil: 22, motivo: 'Caminhões sem GPS em três rotas', situacao: 'paga' },
      ],
      glosas: [{ atras: 2, valorMil: 58, motivo: 'Toneladas sem pesagem na balança do aterro' }],
    },
    {
      id: 'ct-vigil', numero: '052/2021', objeto: 'Vigilância patrimonial', empresa: 'Guarda Forte', tipo: 'servico',
      area: 'seguranca', programa: 'seg-vigilancia', modalidade: 'pregao', inicio: '2021-12-23', fimVigencia: '2026-12-23',
      valorOriginalMi: 8.5, limiteAditivoPct: 25, pagoMi: 8.3,
      aditivos: [{ id: 'ad-1', tipo: 'valor', valorMi: 0.5, em: '2024-02-08', motivo: 'Quatro postos novos nas UBS inauguradas' }],
      sla: { metaPct: 95, valores: [95, 96, 97, 95, 96, 96, 95, 97, 96, 95, 96, 96], indicador: 'postos cobertos no turno' },
      multas: [], glosas: [],
    },
    {
      id: 'ct-ti', numero: '047/2021', objeto: 'Sistemas de gestão (ERP)', empresa: 'GovTech Brasil', tipo: 'servico',
      area: null, programa: 'administracao', modalidade: 'pregao', inicio: '2021-11-17', fimVigencia: '2026-11-17',
      valorOriginalMi: 6, limiteAditivoPct: 25, pagoMi: 5.6,
      aditivos: [],
      sla: { metaPct: 99, valores: [99, 100, 99, 99, 100, 99, 99, 99, 100, 99, 99, 99], indicador: 'sistema no ar' },
      multas: [], glosas: [],
    },
    {
      id: 'ct-poda', numero: '009/2024', objeto: 'Poda e roçada', empresa: 'Verde Vivo', tipo: 'servico',
      area: 'infraestrutura', programa: 'infra-poda', modalidade: 'pregao', inicio: '2024-03-15', fimVigencia: '2027-03-15',
      valorOriginalMi: 4, limiteAditivoPct: 25, pagoMi: 2.3,
      aditivos: [],
      sla: { metaPct: 90, valores: [91, 92, 90, 91, 93, 90, 91, 90, 92, 89, 88, 84], indicador: 'pedidos atendidos em até 30 dias' },
      multas: [{ atras: 0, valorMil: 9, motivo: 'Pedidos de poda acima de 30 dias', situacao: 'aplicada' }],
      glosas: [],
    },
    {
      id: 'ct-merenda', numero: '018/2025', objeto: 'Merenda escolar', empresa: 'Nutrir Alimentos', tipo: 'fornecimento',
      area: 'educacao', programa: 'edu-merenda', modalidade: 'pregao', inicio: '2025-05-14', fimVigencia: '2027-05-14',
      valorOriginalMi: 21, limiteAditivoPct: 25, pagoMi: 6.1,
      aditivos: [],
      sla: { metaPct: 97, valores: [98, 97, 98, 99, 97, 98, 98, 97, 98, 99, 98, 98], indicador: 'entregas no dia e na quantidade' },
      multas: [], glosas: [],
    },
    // Fase 1 das melhorias de 23/11: a licitação que o renova (lc-ambulancia, js/data-licitacoes.js) não termina a tempo.
    {
      id: 'ct-ambulancia', numero: '028/2021', objeto: 'Locação de ambulâncias', empresa: 'Rota Vida Locações', tipo: 'servico',
      area: 'saude', programa: 'sau-hospitalar', modalidade: 'pregao', inicio: '2022-01-20', fimVigencia: '2027-01-20',
      valorOriginalMi: 6.4, limiteAditivoPct: 25, pagoMi: 6.1,
      aditivos: [{ id: 'ad-1', tipo: 'valor', valorMi: 0.6, em: '2024-05-14', motivo: 'Duas ambulâncias a mais para o SAMU da região oeste' }],
      sla: { metaPct: 95, valores: [96, 95, 97, 96, 95, 96, 95, 96, 95, 96, 95, 96], indicador: 'ambulâncias disponíveis no turno' },
      multas: [{ atras: 3, valorMil: 6, motivo: 'Ambulância parada mais de 4 h sem reposição', situacao: 'paga' }],
      glosas: [],
    },
    // A concessão: disponibilidade do último mês, meta, operadora e multa vêm de GC.frota.resumo() (o mesmo do
    // widget Frota); os meses anteriores são escritos aqui.
    {
      id: 'ct-onibus', numero: '002/2019', objeto: 'Concessão do transporte coletivo', empresa: null, tipo: 'concessao',
      area: 'mobilidade', programa: 'mob-transporte', modalidade: 'concorrencia', inicio: '2019-02-01', fimVigencia: '2034-01-31',
      vigenciaMaxima: '2039-01-31', valorOriginalMi: 96, limiteAditivoPct: 25, pagoMi: 61,
      aditivos: [{ id: 'ad-1', tipo: 'qualitativo', em: '2023-04-03', motivo: 'Bilhete eletrônico e GPS em toda a frota' }],
      sla: { metaPct: 95, valores: [96, 95, 96, 94, 95, 96, 95, 94, 93, 94, 93, null], indicador: 'ônibus operando (disponibilidade)' },
      multas: [{ atras: 1, valorMil: 48, motivo: 'Disponibilidade abaixo da meta', situacao: 'em_defesa' }],
      glosas: [], frota: true,
    },
  ];

  // ---- o que só o contrato da obra tem (pelo id da obra; o resto vem da obra) ----
  // aditivos de valor em pctOriginal: o valor de hoje (contratoMi da obra) já os inclui. Sem fimVigencia, a vigência
  // vai até 60 dias depois da previsão atual da obra (já aditivada).
  const OBRAS = {
    'galeria-xv': {
      numero: '014/2026', programa: 'infra-drenagem', fimVigencia: '2026-10-31',
      aditivos: [{ id: 'ad-1', tipo: 'valor', pctOriginal: 24, em: '2026-07-20', motivo: 'Rocha no trecho da Rua XV: troca do método de escavação' }],
    },
    'cmei-vn': {
      numero: '041/2025', fimVigencia: '2026-12-31',
      aditivos: [
        { id: 'ad-1', tipo: 'prazo', dias: 153, em: '2026-07-25', motivo: 'Chuvas e troca do projeto da cobertura' },
        { id: 'ad-2', tipo: 'valor', pctOriginal: 9, em: '2026-07-25', motivo: 'Cobertura metálica no lugar da laje' },
      ],
    },
    'hm-uti': {
      numero: '003/2026',
      aditivos: [
        { id: 'ad-1', tipo: 'prazo', dias: 150, em: '2026-09-20', motivo: 'Atraso na entrega dos equipamentos de UTI' },
        { id: 'ad-2', tipo: 'valor', pctOriginal: 6, em: '2026-09-20', motivo: 'Gases medicinais em todos os leitos' },
      ],
    },
    'subestacao-vn': { numero: '022/2026' },
    'recape-dourada': { numero: '026/2026', modalidade: 'concorrencia' },
    'teatro-centro': {
      numero: '008/2026', limiteAditivoPct: 50, // reforma de edifício: até 50% (art. 125)
      aditivos: [{ id: 'ad-1', tipo: 'valor', pctOriginal: 18, em: '2026-06-10', motivo: 'Forro original comprometido: restauro peça a peça' }],
    },
    'escola-lagoa': { numero: '061/2026', limiteAditivoPct: 50, modalidade: 'dispensa' },
    'contencao-serra': { numero: '037/2026', modalidade: 'dispensa' },
    'ginasio-porto': { numero: '033/2026' },
    'ciclovia-industrial': { numero: '019/2026' },
    'praca-flores': { numero: '024/2026' },
    'ubs-bela-vista': { numero: '051/2025' },
  };
  // Pasta e programa do contrato da obra (as obras de Cultura e Esporte são da Infraestrutura, como na agenda de entregas).
  const AREA_OBRA = { cultura: 'infraestrutura', esporte: 'infraestrutura' };
  const PROGRAMA_OBRA = { infraestrutura: 'infra-obras', mobilidade: 'mob-vias', saude: 'sau-obras', educacao: 'edu-obras', defesa_civil: 'dc-prevencao' };

  GC.data.contratos = { servicos: SERVICOS, obras: OBRAS };

  const MODALIDADES = { pregao: 'Pregão', concorrencia: 'Concorrência', dispensa: 'Dispensa', inexigibilidade: 'Inexigibilidade' };
  const TIPOS = { servico: 'Serviço', fornecimento: 'Fornecimento', obra: 'Obra', concessao: 'Concessão' };
  const SITUACOES = { vigente: 'Vigente', vence_90: 'Vence em 90 dias', vence_60: 'Vence em 60 dias', vencido: 'Vencido', encerrado: 'Encerrado' };
  const SAIDAS = { prorrogar: 'Prorrogar', licitar: 'Nova licitação', emergencial: 'Contratação emergencial', encerrar: 'Encerrar' };

  // Mês "aaaa-mm" e rótulo "out/2026" de `atras` meses antes do último mês fechado.
  function mesAtras(atras, hoje = GC.relogio.hoje) {
    const t = +hoje.slice(0, 4) * 12 + (+hoje.slice(5, 7) - 1) - 1 - atras;
    const ano = Math.floor(t / 12);
    const m = t % 12;
    return { mes: `${ano}-${String(m + 1).padStart(2, '0')}`, rotulo: `${MESES[m]}/${ano}` };
  }

  const rotuloMes = (mes) => `${MESES[+mes.slice(5, 7) - 1]}/${mes.slice(0, 4)}`;

  // Monta os contratos "crus" (já com o que vem das fontes), antes da avaliação.
  function base() {
    const k = fator();
    const lista = [];
    const frota = GC.frota && GC.frota.resumo ? GC.frota.resumo().onibus : null;
    SERVICOS.forEach((c) => {
      const x = Object.assign({}, c, {
        inicio: d(c.inicio), fimVigencia: d(c.fimVigencia),
        vigenciaMaxima: d(c.vigenciaMaxima || somarAnos(c.inicio, VIGENCIA_MAX_ANOS)),
        valorOriginalMi: c.valorOriginalMi * k, pagoMi: c.pagoMi * k,
        aditivos: c.aditivos.map((a) => Object.assign({}, a, { em: d(a.em), valorMi: a.valorMi != null ? a.valorMi * k : null })),
        multas: c.multas.map((m) => Object.assign({}, m, { valorMil: Math.round(m.valorMil * k) })),
        glosas: c.glosas.map((g) => Object.assign({}, g, { valorMil: Math.round(g.valorMil * k) })),
        sla: { metaPct: c.sla.metaPct, indicador: c.sla.indicador, valores: c.sla.valores.slice() },
        fiscalId: c.area ? `u-${c.area}-s1` : null, gestorId: c.area ? `u-${c.area}` : null,
        ligacoes: { obra: null, entrega: null },
      });
      if (c.frota && frota) {
        x.empresa = frota.operadora;
        x.sla.metaPct = frota.metaDisponibilidadePct;
        x.sla.valores[x.sla.valores.length - 1] = frota.disponibilidadePct;
        // O descumprimento da concessão é o do widget Frota (disponibilidade e viagens): a multa do mês vem de lá.
        x.foraSlaFonte = !!frota.foraDoContrato;
        if (frota.foraDoContrato && frota.multaEstimadaMil) x.multas = [{ atras: 0, valorMil: frota.multaEstimadaMil, motivo: `${frota.pontosAbaixo} ${frota.pontosAbaixo === 1 ? 'ponto' : 'pontos'} abaixo da meta (disponibilidade e viagens)`, situacao: 'aplicada', estimada: true }, ...x.multas];
      } else if (c.frota) {
        x.empresa = 'Operadora do transporte coletivo';
        x.sla.valores[x.sla.valores.length - 1] = c.sla.metaPct;
      }
      lista.push(x);
    });
    const obras = GC.obras && GC.obras.resumo ? GC.obras.resumo().obras : [];
    obras.forEach((ob, i) => {
      const chave = String(ob.id).split('·')[0];
      const e = OBRAS[chave] || {};
      const area = AREA_OBRA[ob.setor] || ob.setor;
      const somaPct = (e.aditivos || []).filter((a) => a.tipo === 'valor').reduce((s, a) => s + a.pctOriginal, 0);
      const original = ob.contratoMi / (1 + somaPct / 100);
      const fim = e.fimVigencia ? d(e.fimVigencia) : somarDias(ob.previsaoAtual, 60);
      lista.push({
        id: `obra:${ob.id}`, numero: e.numero || `${String(70 + i).padStart(3, '0')}/${ob.inicio.slice(0, 4)}`,
        objeto: ob.nome, empresa: ob.empresa || 'Empresa a definir', tipo: 'obra', area,
        programa: e.programa || PROGRAMA_OBRA[area] || null, modalidade: e.modalidade || 'concorrencia',
        inicio: ob.inicio, fimVigencia: fim, vigenciaMaxima: null,
        valorOriginalMi: original, limiteAditivoPct: e.limiteAditivoPct || 25, pagoMi: ob.gastoMi,
        aditivos: (e.aditivos || []).map((a) => Object.assign({}, a, { em: d(a.em), valorMi: a.tipo === 'valor' ? (original * a.pctOriginal) / 100 : null })),
        sla: null, multas: [], glosas: [],
        fiscalId: `u-${area}-s2`, gestorId: `u-${area}`, // o fiscal da obra: o segundo servidor da pasta (engenharia)
        ligacoes: { obra: ob.id, entrega: null },
        obra: ob,
      });
    });
    return lista;
  }

  // Encaminhamento do vencimento (fase 2: js/contratos-registro.js). O último vale.
  const encaminhamentoDe = (id) => (GC.registroContratos && GC.registroContratos.ultimo ? GC.registroContratos.ultimo(id) : null);
  // Fiscalização (fase 3): SLA lançado pelo fiscal, glosas propostas e ocorrências.
  const fiscalizacaoDe = (id) => (GC.registroContratos && GC.registroContratos.fiscalizacao ? GC.registroContratos.fiscalizacao(id) : { sla: {}, glosas: [], ocorrencias: [], todos: [] });

  // Cobertura do vencimento (melhorias de 23/11, fase 1): o serviço ou fornecimento a JANELA_90 dias ou menos do fim
  // tem quem o substitua a tempo? Conta o encaminhamento já registrado (prorrogar, emergencial ou encerrar resolvem
  // sem licitação) e a licitação que o renova (js/data-licitacoes.js), pela conclusão prevista contra o fimVigencia.
  // Fora da janela, só diz algo se já há licitação. Obra e concessão não entram (o vencimento delas é outro).
  const COBERTURAS = {
    decidido: 'Coberto pela decisão',
    termina_antes: 'Licitação termina antes',
    nao_termina: 'Licitação não termina a tempo',
    licitacao_nao_aberta: 'Decidiu licitar, licitação não aberta',
    sem_licitacao: 'Sem licitação aberta',
  };
  const COBERTURA_RUIM = ['nao_termina', 'licitacao_nao_aberta', 'sem_licitacao'];
  function coberturaDe(c, encaminhamento, diasParaVencer, situacao, hoje) {
    if (c.tipo === 'obra' || c.tipo === 'concessao' || situacao === 'encerrado') return { cobertura: null, licitacao: null };
    const l = GC.licitacoes && GC.licitacoes.doContrato ? GC.licitacoes.doContrato(c.id) : null;
    const licitacao = l ? { id: l.id, fase: l.fase, faseNome: l.faseNome, conclusaoPrevista: l.conclusaoPrevista, diasParaConcluir: dias(hoje, l.conclusaoPrevista), homologada: l.homologada } : null;
    const naJanela = diasParaVencer <= JANELA_90;
    let cobertura = null;
    if (encaminhamento && encaminhamento.saida !== 'licitar') cobertura = 'decidido';
    else if (licitacao) cobertura = licitacao.conclusaoPrevista <= c.fimVigencia ? 'termina_antes' : 'nao_termina';
    else if (naJanela) cobertura = encaminhamento ? 'licitacao_nao_aberta' : 'sem_licitacao';
    if (!naJanela && cobertura === 'decidido') cobertura = null;
    return { cobertura, licitacao };
  }

  // Pode virar DEA (despesa de exercícios anteriores) até 31/12 do ano de hoje: o serviço que segue depois do fim da
  // vigência sem cobertura (sem encaminhamento, ou com a licitação que não fica pronta a tempo) e a obra que mede além
  // da vigência sem aditivo de prazo. O que for feito assim só se paga no ano seguinte, como reconhecimento de dívida.
  // Valor: o ritmo de pagamento do contrato até aqui (por dia) vezes os dias sem cobertura até 31/12 (na obra, até o
  // saldo). null = coberto, encerrado, concessão ou vigência que passa do ano. Spec:
  // docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md.
  function riscoDeaDe(c, r, hoje) {
    if (c.tipo === 'concessao' || r.situacao === 'encerrado') return null;
    const fimAno = `${hoje.slice(0, 4)}-12-31`;
    if (c.fimVigencia >= fimAno) return null;
    const ehObra = c.tipo === 'obra';
    if (ehObra && !r.precisaAditivoPrazo && r.situacao !== 'vencido') return null;
    if (!ehObra && r.encaminhamento && !COBERTURA_RUIM.includes(r.cobertura)) return null;
    const desde = c.fimVigencia > hoje ? c.fimVigencia : hoje;
    const diasSem = dias(desde, fimAno);
    if (diasSem <= 0) return null;
    const decorridos = Math.max(30, dias(c.inicio, c.fimVigencia < hoje ? c.fimVigencia : hoje));
    let valor = (c.pagoMi / decorridos) * diasSem;
    if (ehObra) valor = Math.min(valor, r.saldoMi);
    if (!(valor >= 0.01)) return null;
    const venceu = c.fimVigencia < hoje;
    const frase = ehObra
      ? `A obra segue depois da vigência (${venceu ? 'venceu' : 'vence'} em ${dataBr(c.fimVigencia)}) sem aditivo de prazo: o que for medido até 31/12 vira dívida do ano que vem.`
      : `${venceu ? 'Venceu' : 'Vence'} em ${dataBr(c.fimVigencia)} ${r.encaminhamento ? 'sem licitação pronta a tempo' : 'sem decisão'}: o serviço de ${plural(diasSem, 'dia', 'dias')} até 31/12 fica sem contrato e vira dívida do ano que vem.`;
    return { valorMi: r2(valor), dias: diasSem, desde, ate: fimAno, motivo: 'sem_contrato', frase };
  }

  // Contrato avaliado: valorAtualMi, aditivoPct (só acréscimos de valor sobre o original), folgaAditivoMi,
  // diasParaVencer, situacao, foraSla, mesesForaSla, multasMil, glosasMil, saldoMi, podeProrrogar, encaminhamento,
  // precisaDecisao, precisaAditivoPrazo (obra além da vigência), urgencia (para ordenar) e o porquê em uma frase.
  function avaliar(c, hoje = GC.relogio.hoje) {
    const acrescimos = c.aditivos.filter((a) => a.tipo === 'valor' && a.valorMi > 0).reduce((s, a) => s + a.valorMi, 0);
    const valorAtual = c.valorOriginalMi + c.aditivos.filter((a) => a.tipo === 'valor').reduce((s, a) => s + (a.valorMi || 0), 0);
    const aditivoPct = c.valorOriginalMi ? r1((acrescimos / c.valorOriginalMi) * 100) : 0;
    const folga = Math.max(0, (c.valorOriginalMi * c.limiteAditivoPct) / 100 - acrescimos);
    const diasParaVencer = dias(hoje, c.fimVigencia);
    const concluida = c.tipo === 'obra' && c.obra && c.obra.situacao === 'concluida';
    const situacao = concluida ? 'encerrado' : diasParaVencer < 0 ? 'vencido' : diasParaVencer <= JANELA_60 ? 'vence_60' : diasParaVencer <= JANELA_90 ? 'vence_90' : 'vigente';
    // SLA: os 12 meses fechados, com o rótulo de cada mês. O fiscal pode lançar o último fechado (vale o lançado) e o
    // mês atual (entra como o mais novo; a janela continua com 12).
    const fisc = fiscalizacaoDe(c.id);
    let sla = c.sla ? c.sla.valores.map((pct, i, l) => Object.assign(mesAtras(l.length - 1 - i, hoje), { pct })) : [];
    if (c.sla) {
      sla.forEach((m) => { const l = fisc.sla[m.mes]; if (l) Object.assign(m, { pct: l.pct, lancado: l }); });
      const atual = mesAtras(-1, hoje);
      if (fisc.sla[atual.mes]) sla = [...sla.slice(1), Object.assign(atual, { pct: fisc.sla[atual.mes].pct, lancado: fisc.sla[atual.mes], parcial: true })];
    }
    const ultimo = sla.length ? sla[sla.length - 1] : null;
    let mesesForaSla = 0;
    for (let i = sla.length - 1; i >= 0 && sla[i].pct < c.sla.metaPct; i--) mesesForaSla++;
    const foraSla = c.foraSlaFonte != null ? c.foraSlaFonte : !!(ultimo && ultimo.pct < c.sla.metaPct);
    if (foraSla && !mesesForaSla) mesesForaSla = 1;
    const multas = c.multas.map((m) => Object.assign({}, m, mesAtras(m.atras, hoje)));
    const glosas = c.glosas.map((g) => Object.assign({}, g, mesAtras(g.atras, hoje)));
    const anoHoje = hoje.slice(0, 4);
    const multasMil = multas.filter((m) => m.mes.slice(0, 4) === anoHoje).reduce((s, m) => s + m.valorMil, 0);
    const glosasMil = glosas.filter((g) => g.mes.slice(0, 4) === anoHoje).reduce((s, g) => s + g.valorMil, 0);
    const multaMesMil = multas.filter((m) => m.atras === 0).reduce((s, m) => s + m.valorMil, 0);
    const encaminhamento = encaminhamentoDe(c.id);
    const ehObra = c.tipo === 'obra';
    const podeProrrogar = ehObra ? true : somarDias(c.fimVigencia, PRORROGACAO_DIAS) <= c.vigenciaMaxima;
    // Obra: o vencimento que pede decisão é a obra passar da vigência (aditivo de prazo).
    const precisaAditivoPrazo = !!(ehObra && !concluida && c.obra && c.obra.previsaoAtual > c.fimVigencia);
    const precisaDecisao = !ehObra && !encaminhamento && (situacao === 'vence_60' || situacao === 'vencido');
    const pedeEncaminhamento = !ehObra && !encaminhamento && (situacao === 'vence_90' || situacao === 'vence_60' || situacao === 'vencido');
    const aditivoAlto = aditivoPct >= ADITIVO_ALTO_PCT;
    const { cobertura, licitacao } = coberturaDe(c, encaminhamento, diasParaVencer, situacao, hoje);
    const semCobertura = COBERTURA_RUIM.includes(cobertura);
    const urgencia = (precisaDecisao ? 4 : 0) + (precisaAditivoPrazo ? 4 : 0) + (situacao === 'vencido' ? 1 : 0)
      + (foraSla ? 2 + (mesesForaSla >= 2 ? 1 : 0) : 0) + (aditivoAlto ? 1 : 0) + (pedeEncaminhamento && !precisaDecisao ? 1 : 0)
      + (semCobertura ? 1 : 0);
    const r = Object.assign({}, c, {
      valorOriginalMi: r2(c.valorOriginalMi), valorAtualMi: r2(valorAtual), pagoMi: r2(c.pagoMi),
      aditivos: c.aditivos.map((a) => Object.assign({}, a, { valorMi: a.valorMi != null ? r2(a.valorMi) : null })),
      aditivoPct, folgaAditivoMi: r2(folga), aditivoAlto,
      diasParaVencer, situacao, encerrado: concluida,
      sla: c.sla ? { metaPct: c.sla.metaPct, indicador: c.sla.indicador, meses: sla } : null,
      slaPct: ultimo ? ultimo.pct : null, metaSlaPct: c.sla ? c.sla.metaPct : null, mesSla: ultimo ? ultimo.rotulo : null,
      foraSla, mesesForaSla, multas, glosas, multasMil, glosasMil, multaMesMil,
      saldoMi: r2(Math.max(0, valorAtual - c.pagoMi)),
      podeProrrogar, encaminhamento, precisaDecisao, pedeEncaminhamento, precisaAditivoPrazo,
      glosasPropostas: fisc.glosas.map((g) => Object.assign({}, g, { rotulo: rotuloMes(g.mes) })), ocorrenciasFiscal: fisc.ocorrencias.slice(),
      slaLancadoMes: !!(c.sla && fisc.sla[mesAtras(-1, hoje).mes]),
      gastoAFrente: !!(ehObra && c.obra && c.obra.gastoAFrente),
      cobertura, coberturaNome: COBERTURAS[cobertura] || null, semCobertura, licitacao,
      urgencia,
    });
    r.riscoDea = riscoDeaDe(c, r, hoje);
    r.porque = porque(r);
    return r;
  }

  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const num = (n, casas = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });
  const dataBr = (iso) => iso.split('-').reverse().join('/');
  // O porquê em uma frase (ou duas): "Vence em 22 dias, sem decisão. SLA 81% em out/2026 (meta 90%)."
  function porque(c) {
    const p = [];
    if (c.situacao === 'encerrado') p.push('Obra concluída: contrato encerrado.');
    else if (c.precisaAditivoPrazo) p.push(`A obra vai até ${dataBr(c.obra.previsaoAtual)}, depois do fim da vigência (${dataBr(c.fimVigencia)}): precisa de aditivo de prazo.`);
    else if (c.situacao === 'vencido') p.push(`Venceu há ${plural(-c.diasParaVencer, 'dia', 'dias')}${c.encaminhamento ? '' : ', sem decisão'}.`);
    else if (c.tipo !== 'obra' && c.diasParaVencer <= JANELA_90) p.push(`Vence em ${plural(c.diasParaVencer, 'dia', 'dias')}${c.encaminhamento ? `: ${SAIDAS[c.encaminhamento.saida].toLowerCase()}` : ', sem decisão'}.`);
    if (c.cobertura === 'nao_termina') p.push(`A licitação que o renova (${c.licitacao.faseNome.toLowerCase()}) termina em ${dataBr(c.licitacao.conclusaoPrevista)}, depois do vencimento.`);
    else if (c.cobertura === 'licitacao_nao_aberta') p.push('Decidiu licitar, mas a licitação ainda não foi aberta.');
    else if (c.cobertura === 'sem_licitacao' && c.situacao !== 'vencido') p.push('Sem licitação aberta para substituir.');
    if (c.foraSla) p.push(`SLA ${c.slaPct}% em ${c.mesSla} (meta ${c.metaSlaPct}%)${c.mesesForaSla >= 2 ? `, ${c.mesesForaSla} meses seguidos abaixo` : ''}.`);
    if (c.aditivoAlto) p.push(`Aditivos em ${num(c.aditivoPct)}% de ${c.limiteAditivoPct}%.`);
    if (c.gastoAFrente) p.push(`Pago ${c.obra.gastoPct}% com ${c.obra.avancoPct}% da obra feita.`);
    if (!p.length) {
      if (c.tipo === 'obra') p.push(`Obra com ${c.obra.avancoPct}% feitos, vigência até ${dataBr(c.fimVigencia)}.`);
      else p.push(`Em dia. Vence em ${dataBr(c.fimVigencia)}.`);
    }
    return p.join(' ');
  }

  // Liga cada contrato de obra à entrega dela (GC.entregas): uma leitura por chamada.
  function ligarEntregas(lista) {
    if (!GC.entregas || !GC.entregas.lista) return lista;
    const porObra = new Map(GC.entregas.lista().filter((e) => e.origem && e.origem.obra).map((e) => [e.origem.obra, e.id]));
    lista.forEach((c) => { if (c.ligacoes.obra) c.ligacoes.entrega = porObra.get(c.ligacoes.obra) || null; });
    return lista;
  }

  const ORDEM_SIT = { vencido: 0, vence_60: 1, vence_90: 2, vigente: 3, encerrado: 4 };
  const ordenar = (a, b) => (b.urgencia - a.urgencia) || (ORDEM_SIT[a.situacao] - ORDEM_SIT[b.situacao]) || (a.diasParaVencer - b.diasParaVencer);

  // { area, areas, tipo, situacao } recortam. area: '-' = só os da administração (sem pasta). Do mais urgente ao menos.
  function lista({ area = null, areas = null, tipo = null, situacao = null, hoje = GC.relogio.hoje } = {}) {
    let l = ligarEntregas(base().map((c) => avaliar(c, hoje)));
    if (area === '-') l = l.filter((c) => !c.area);
    else if (area) l = l.filter((c) => c.area === area);
    if (areas) l = l.filter((c) => areas.includes(c.area));
    if (tipo) l = l.filter((c) => (Array.isArray(tipo) ? tipo.includes(c.tipo) : c.tipo === tipo));
    if (situacao) l = l.filter((c) => c.situacao === situacao);
    return l.sort(ordenar);
  }

  const buscar = (id, opcoes = {}) => lista(opcoes).find((c) => c.id === id) || null;

  // Números do recorte: { vigentes, valorMi, vence60, vence90, semEncaminhamento, foraSla, aditivoAlto, multasMil,
  // glosasMil, obrasAlemDaVigencia, semCobertura, precisamDecisao, total }.
  function resumo(opcoes = {}) {
    const l = lista(opcoes);
    const ativos = l.filter((c) => c.situacao !== 'encerrado');
    const naoObra = ativos.filter((c) => c.tipo !== 'obra');
    return {
      total: l.length,
      vigentes: ativos.length,
      valorMi: r1(ativos.reduce((s, c) => s + c.valorAtualMi, 0)),
      pagoMi: r1(ativos.reduce((s, c) => s + c.pagoMi, 0)),
      vence60: naoObra.filter((c) => c.diasParaVencer >= 0 && c.diasParaVencer <= JANELA_60),
      vence90: naoObra.filter((c) => c.diasParaVencer >= 0 && c.diasParaVencer <= JANELA_90),
      vencidos: naoObra.filter((c) => c.situacao === 'vencido'),
      riscoDea: ativos.filter((c) => c.riscoDea),
      riscoDeaMi: r2(ativos.reduce((s, c) => s + (c.riscoDea ? c.riscoDea.valorMi : 0), 0)),
      semEncaminhamento: naoObra.filter((c) => c.pedeEncaminhamento),
      precisamDecisao: ativos.filter((c) => c.precisaDecisao || c.precisaAditivoPrazo),
      foraSla: ativos.filter((c) => c.foraSla),
      aditivoAlto: ativos.filter((c) => c.aditivoAlto),
      obrasAlemDaVigencia: ativos.filter((c) => c.precisaAditivoPrazo),
      semCobertura: naoObra.filter((c) => c.semCobertura),
      multasMil: l.reduce((s, c) => s + c.multasMil, 0),
      glosasMil: l.reduce((s, c) => s + c.glosasMil, 0),
      maisUrgente: ativos[0] || null,
    };
  }

  // Contratos que um programa do orçamento paga (liga as duas telas).
  const doPrograma = (programaId) => lista().filter((c) => c.programa === programaId);

  // Contratos de que a pessoa é fiscal (o portal do servidor mostra só esses).
  const doFiscal = (usuarioId) => lista().filter((c) => c.fiscalId === usuarioId && c.situacao !== 'encerrado');

  GC.contratos = {
    lista, buscar, resumo, avaliar, doPrograma, porque, doFiscal,
    MODALIDADES, TIPOS, SITUACOES, SAIDAS, COBERTURAS, JANELA_60, JANELA_90, ADITIVO_ALTO_PCT,
  };
})(window.GC = window.GC || {});
