(function (GC) {
  // Custo e orçamento por bairro: quanto do empenhado de cada secretaria chega a cada bairro (R$ por habitante)
  // e onde a obra já recebeu mais do que fez.
  // Não há dado novo de valor: o empenhado vem do MESMO GC.orcamento.execucao() (fim deste arquivo, pelo adaptador
  // GC.gestao.orcamento() do widget Execução orçamentária), e as obras
  // do MESMO GC.obras.resumo() da camada Obras. Aqui fica só quanto cada bairro recebe de cada secretaria por
  // morador (onde estão as unidades, as rotas e o efetivo) e quanto de cada orçamento dá para pôr num bairro
  // (o resto é sede, folha da administração, frota central: cidade toda).
  // Escrito à mão, mas coerente: Vila Nova pesa na Saúde (Hospital Municipal), o Centro na Segurança e na
  // Mobilidade, a Defesa Civil e a Assistência vão para Alto da Serra e Lagoa Azul, e o Parque Industrial
  // (pouca escola, pouca UBS) e o Jardim das Flores ficam abaixo da média por habitante.

  // Parte do empenhado de cada secretaria que se gasta num bairro (o resto é cidade toda). As outras unidades sem
  // lugar (administração, Fazenda, encargos, reserva) são cidade toda: entram com 0 para o total fechar.
  const REGIONALIZAVEL = { saude: 0.7, educacao: 0.85, infraestrutura: 0.55, seguranca: 0.45, mobilidade: 0.5, limpeza: 0.9, defesa_civil: 0.5, assistencia: 0.75,
    administracao: 0, fazenda: 0, encargos: 0, reserva: 0 };

  // Quanto o bairro recebe de cada secretaria por morador, contra a média da cidade (1 = média). O valor em
  // reais sai da população do bairro × este fator, normalizado pelos bairros da cidade aberta.
  // Bairro sem linha aqui (as cidades pequena e grande de js/cidade.js têm outros): fator estável tirado do id.
  const INTENSIDADE = {
    alto_da_serra: { saude: 0.87, educacao: 1.15, infraestrutura: 1.12, seguranca: 0.75, mobilidade: 0.56, limpeza: 0.84, defesa_civil: 2.8, assistencia: 1.77 },
    bela_vista: { saude: 0.86, educacao: 1.07, infraestrutura: 0.9, seguranca: 0.76, mobilidade: 1.11, limpeza: 0.97, defesa_civil: 0.35, assistencia: 0.55 },
    jardim_das_flores: { saude: 0.58, educacao: 0.9, infraestrutura: 0.72, seguranca: 0.72, mobilidade: 0.64, limpeza: 0.96, defesa_civil: 0.4, assistencia: 0.8 },
    parque_industrial: { saude: 0.54, educacao: 0.54, infraestrutura: 1.73, seguranca: 1.39, mobilidade: 2.08, limpeza: 1.04, defesa_civil: 0.69, assistencia: 0.69 },
    lagoa_azul: { saude: 1.15, educacao: 1.15, infraestrutura: 1.02, seguranca: 0.81, mobilidade: 0.71, limpeza: 1.02, defesa_civil: 2.44, assistencia: 2.03 },
    centro: { saude: 1.08, educacao: 0.81, infraestrutura: 1.15, seguranca: 1.57, mobilidade: 1.47, limpeza: 1.1, defesa_civil: 0.94, assistencia: 0.63 },
    vila_nova: { saude: 1.63, educacao: 1.13, infraestrutura: 0.91, seguranca: 0.85, mobilidade: 0.79, limpeza: 0.97, defesa_civil: 0.37, assistencia: 0.79 },
    porto_dourado: { saude: 0.83, educacao: 1.1, infraestrutura: 0.8, seguranca: 1.07, mobilidade: 0.89, limpeza: 1.07, defesa_civil: 0.71, assistencia: 1.25 },
  };

  // Faixas do R$ por habitante contra a média da cidade.
  const FAIXA_BAIXA = 0.85; // abaixo de 85% da média = "abaixo da média"
  const FAIXA_ALTA = 1.15; // acima de 115% = "acima da média"

  // Onde fica o pino do bairro (a partir do centro), longe dos pinos de obra e de economia.
  const DESLOC = [-0.0042, 0.0005];
  const MAX_PINOS = 30;

  // A parte da execução (programas, outras unidades, receitas, pessoal) entra no mesmo objeto, no fim do arquivo.
  GC.data.orcamento = Object.assign(GC.data.orcamento || {}, { regionalizavel: REGIONALIZAVEL, intensidade: INTENSIDADE, faixaBaixa: FAIXA_BAIXA, faixaAlta: FAIXA_ALTA });

  // ---- cálculos ----
  const r1 = (n) => Math.round(n * 10) / 10;
  const bairroDe = (id) => GC.data.bairros.find((b) => b.id === id);
  const ponto = (b) => {
    if (GC.cidade && GC.cidade.real && GC.pontoNoBairro) { const [la, lo] = GC.pontoNoBairro(b, DESLOC); return { lat: la, lng: lo }; }
    return { lat: +(b.centro[0] + DESLOC[0]).toFixed(5), lng: +(b.centro[1] + DESLOC[1]).toFixed(5) };
  };
  // Fator de um bairro sem linha em INTENSIDADE: um nível do bairro (0,7 a 1,35) e uma variação por secretaria
  // (0,85 a 1,15), tirados do id, para a mesma cidade dar sempre o mesmo mapa.
  const sorteio = (txt) => { let h = 2166136261; for (const c of txt) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };
  function intensidade(bairroId, areaId, dados = GC.data.orcamento) {
    const escrito = dados.intensidade[bairroId];
    if (escrito && escrito[areaId] != null) return escrito[areaId];
    return (0.7 + 0.65 * sorteio(bairroId)) * (0.85 + 0.3 * sorteio(bairroId + ':' + areaId));
  }
  const faixa = (indice) => (indice < FAIXA_BAIXA ? 'baixo' : indice > FAIXA_ALTA ? 'alto' : 'medio');

  function resumo(dados = GC.data.orcamento) {
    const orc = GC.gestao.orcamento();
    const bairros = GC.data.bairros.filter((b) => b.populacao > 0);
    // Empenhado de cada secretaria em cada bairro (R$ milhões): população × intensidade, normalizado.
    const porArea = orc.areas.filter((a) => dados.regionalizavel[a.id] != null).map((a) => {
      const peso = Object.fromEntries(bairros.map((b) => [b.id, b.populacao * intensidade(b.id, a.id, dados)]));
      const somaPesos = Object.values(peso).reduce((s, n) => s + n, 0) || 1;
      const regionalMi = a.empenhadoMi * dados.regionalizavel[a.id];
      return { id: a.id, nome: a.nome, empenhadoMi: a.empenhadoMi, regionalMi, cidadeTodaMi: a.empenhadoMi - regionalMi,
        bairro: Object.fromEntries(bairros.map((b) => [b.id, (regionalMi * peso[b.id]) / somaPesos])) };
    });
    const obras = GC.obras ? GC.obras.resumo().obras.filter((o) => bairroDe(o.bairroId)) : [];

    const regionalMi = porArea.reduce((s, a) => s + a.regionalMi, 0);
    const populacao = bairros.reduce((s, b) => s + (b.populacao || 0), 0);
    const mediaPorHab = populacao ? Math.round((regionalMi * 1e6) / populacao) : 0;

    const lista = bairros.map((b) => {
      const empenhadoMi = porArea.reduce((s, a) => s + a.bairro[b.id], 0);
      const porHab = b.populacao ? Math.round((empenhadoMi * 1e6) / b.populacao) : 0;
      const indice = mediaPorHab ? Math.round((porHab / mediaPorHab) * 100) / 100 : 1;
      const areas = porArea.map((a) => ({ id: a.id, nome: a.nome, mi: r1(a.bairro[b.id]) }))
        .filter((a) => a.mi > 0).sort((x, y) => y.mi - x.mi);
      const doBairro = obras.filter((o) => o.bairroId === b.id);
      return Object.assign({ id: `orc-${b.id}`, bairroId: b.id, nome: b.nome, populacao: b.populacao }, ponto(b), {
        empenhadoMi: r1(empenhadoMi), porHab, indice, faixa: faixa(indice), areas,
        obras: doBairro.length,
        obrasContratoMi: r1(doBairro.reduce((s, o) => s + o.contratoMi, 0)),
        obrasPagoMi: r1(doBairro.reduce((s, o) => s + o.gastoMi, 0)),
      });
    }).sort((x, y) => x.porHab - y.porHab);

    // Obra que pagou à frente do que fez (o mesmo gastoAFrente da camada Obras): custo a conferir.
    const pagoAFrente = obras.filter((o) => o.gastoAFrente).map((o) => Object.assign({}, o, {
      id: `orc-obra-${o.id}`, obraId: o.id, difPp: o.gastoPct - o.avancoPct,
      aFrenteMi: r1(o.gastoMi - (o.contratoMi * o.avancoPct) / 100),
    })).sort((x, y) => y.difPp - x.difPp);

    return {
      ano: orc,
      bairros: lista,
      // Pinos no mapa: todos os bairros; na cidade grande, só as pontas (os 12 que menos recebem e os 6 que mais recebem).
      noMapa: lista.length <= MAX_PINOS ? lista : [...lista.slice(0, 12), ...lista.slice(-6)],
      mediaPorHab,
      regionalMi: r1(regionalMi),
      cidadeTodaMi: r1(porArea.reduce((s, a) => s + a.cidadeTodaMi, 0)),
      empenhadoMi: orc.empenhadoMi,
      abaixo: lista.filter((b) => b.faixa === 'baixo'),
      acima: lista.filter((b) => b.faixa === 'alto'),
      pagoAFrente,
      pagoAFrenteMi: r1(pagoAFrente.reduce((s, o) => s + o.aFrenteMi, 0)),
    };
  }

  // Número do interruptor no painel Camadas: os bairros; em vermelho, as obras com pago à frente do feito.
  function contagemCamada() {
    const r = resumo();
    return { total: r.bairros.length, alerta: r.pagoAFrente.length, rotulo: ['obra paga à frente', 'obras pagas à frente'] };
  }

  // Mancha de calor da camada (js/mapa/camada-orcamento.js): o R$ por morador de cada bairro vira pontos espalhados
  // em volta do centro (o mesmo ângulo de ouro dos B.O.s), com peso de 0,15 (o bairro que menos recebe) a 1,25
  // (o que mais recebe). Todos os bairros entram, também na cidade grande.
  const PONTOS_CALOR = 12;
  function pontosCalor(r = resumo()) {
    const valores = r.bairros.map((b) => b.porHab);
    const min = Math.min(...valores);
    const amplitude = Math.max(...valores) - min || 1;
    const pontos = [];
    r.bairros.forEach((b) => {
      const bairro = bairroDe(b.bairroId);
      if (!bairro) return;
      const [lat, lng] = bairro.centro;
      const peso = +(0.15 + 1.1 * ((b.porHab - min) / amplitude)).toFixed(3);
      for (let i = 0; i < PONTOS_CALOR; i++) {
        const ang = i * 2.39996;
        const raio = (0.0015 + 0.0085 * Math.sqrt(i / PONTOS_CALOR)) * (GC.escalaBairro ? Math.min(2, GC.escalaBairro(bairro)) : 1); // mais aberto que o dos B.O.s: cobre o bairro
        pontos.push({ lat: +(lat + Math.sin(ang) * raio).toFixed(5), lng: +(lng + Math.cos(ang) * raio * 0.9).toFixed(5), peso, bairroId: b.bairroId });
      }
    });
    return pontos;
  }

  GC.orcamento = { resumo, contagemCamada, faixa, intensidade, pontosCalor };
})(window.GC = window.GC || {});

(function (GC) {
  // ---- Execução do orçamento: previsto (dotação), empenhado, liquidado e pago por secretaria e programa ----
  // Fonte única dos números de orçamento do painel (spec docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md,
  // fase 1). A dotação de cada pasta é a de GC.data.secretarias (já escalada por js/cidade.js); cada programa é uma
  // parte dela (partePct, as partes de cada pasta somam 100). "Executado" é o liquidado: GC.orcamento.alinhar()
  // reescreve GC.data.secretarias[a].orcamento (dotacaoMi e executadoPct) com o que sai daqui, então a página da
  // secretaria, os relatórios, a prestação de contas da Maia, os widgets e a camada por bairro leem o mesmo número.
  // As outras unidades (sem pasta no painel) entram para os totais e os limites legais fecharem.
  // Tudo é calculado na hora da chamada. Valores em R$ milhões da cidade média (250 mil habitantes), escalados pela
  // população como o resto de js/data-gestao.js.
  const BASE_POP = 250000;
  const fator = () => ((GC.cidade && GC.cidade.populacao) || BASE_POP) / BASE_POP;
  const r1 = (n) => Math.round(n * 10) / 10;
  const r2 = (n) => Math.round(n * 100) / 100;
  const pct = (a, b) => (b ? r1((a / b) * 100) : 0);

  // p(id, nome, parte da dotação da pasta %, empenhado %, liquidado %, pago %, extras)
  // mde: manutenção e desenvolvimento do ensino (conta no piso da Educação); asps: ações e serviços públicos de saúde
  // (piso da Saúde). ritmo: o ritmo dos últimos três meses contra a média do ano (1 = igual; abaixo de 1, desacelerou).
  // Os liquidados estão calibrados para o liquidado ponderado de cada pasta dar o executadoPct de js/data-secretarias.js.
  const p = (id, nome, partePct, empenhadoPct, liquidadoPct, pagoPct, extra = {}) => Object.assign({ id, nome, partePct, empenhadoPct, liquidadoPct, pagoPct }, extra);
  const PROGRAMAS = {
    saude: [
      p('sau-atencao-basica', 'Atenção básica', 38, 82, 77, 70, { asps: true }),
      p('sau-hospitalar', 'Média e alta complexidade', 34, 80, 73, 66, { asps: true }),
      p('sau-vigilancia', 'Vigilância em saúde', 8, 84, 76, 70, { asps: true }),
      p('sau-farmacia', 'Assistência farmacêutica', 10, 88, 79, 72, { asps: true }),
      p('sau-obras', 'Obras e equipamentos de saúde', 10, 70, 56, 50, { asps: true, ritmo: 0.8 }),
    ],
    educacao: [
      p('edu-fundamental', 'Ensino fundamental', 46, 86, 80, 74, { mde: true }),
      p('edu-infantil', 'Educação infantil (creches e pré-escola)', 26, 84, 78, 71, { mde: true }),
      p('edu-transporte', 'Transporte escolar', 7, 88, 79, 72, { mde: true }),
      p('edu-merenda', 'Alimentação escolar', 10, 90, 82, 76),
      p('edu-obras', 'Construção e reforma de escolas', 11, 72, 63, 55, { mde: true, ritmo: 0.7 }),
    ],
    infraestrutura: [
      p('infra-vias', 'Manutenção de vias e tapa-buraco', 30, 80, 66, 58),
      p('infra-iluminacao', 'Iluminação pública', 14, 88, 74, 66),
      p('infra-drenagem', 'Drenagem e galerias', 18, 72, 52, 44, { ritmo: 0.8 }),
      p('infra-obras', 'Obras e equipamentos públicos', 28, 70, 50, 43, { ritmo: 0.8 }),
      p('infra-poda', 'Poda, roçada e áreas verdes', 10, 85, 74, 65),
    ],
    seguranca: [
      p('seg-guarda', 'Guarda Municipal', 62, 90, 84, 78),
      p('seg-video', 'Videomonitoramento', 22, 86, 76, 69),
      p('seg-vigilancia', 'Vigilância patrimonial', 16, 88, 77, 72),
    ],
    mobilidade: [
      p('mob-transporte', 'Transporte coletivo (subsídio)', 55, 86, 75, 68),
      p('mob-transito', 'Trânsito e sinalização', 25, 78, 66, 58),
      p('mob-vias', 'Pavimentação e ciclovias', 20, 74, 61, 52, { ritmo: 0.85 }),
    ],
    limpeza: [
      p('lim-coleta', 'Coleta e destinação de resíduos', 72, 88, 79, 72),
      p('lim-varricao', 'Varrição e limpeza de vias', 20, 84, 74, 67),
      p('lim-seletiva', 'Coleta seletiva e ecopontos', 8, 76, 64, 56),
    ],
    defesa_civil: [
      p('dc-prevencao', 'Prevenção e obras de contenção', 45, 90, 74, 66, { ritmo: 0.85 }),
      p('dc-resposta', 'Resposta a desastres e abrigos', 30, 92, 84, 78),
      p('dc-monitoramento', 'Monitoramento e alerta', 25, 95, 82, 76),
    ],
  };

  // O que não é pasta do painel (R$ mi da cidade média). assistencia mantém o id: a camada por bairro usa ele.
  const u = (id, nome, dotacaoMi, empenhadoPct, liquidadoPct, pagoPct, extra = {}) => Object.assign({ id, nome, dotacaoMi, empenhadoPct, liquidadoPct, pagoPct }, extra);
  const OUTRAS = [
    u('assistencia', 'Assistência Social', 46, 80, 70, 63),
    u('administracao', 'Gabinete e Administração', 96, 84, 76, 71),
    u('fazenda', 'Fazenda e arrecadação', 38, 82, 75, 70),
    u('encargos', 'Encargos gerais (dívida e previdência)', 124, 90, 80, 79),
    u('reserva', 'Reserva de contingência', 12, 0, 0, 0, { reserva: true }),
  ];

  // Receitas da base dos pisos (impostos e transferências, R$ mi da cidade média). Os impostos próprios (IPTU, ISS,
  // ITBI) vêm de GC.gestao.arrecadacao(); as taxas ficam fora da base (não são imposto).
  const TRANSFERENCIAS = [
    { nome: 'ICMS (cota-parte)', previstoAnoMi: 525, realizadoMi: 440 },
    { nome: 'FPM', previstoAnoMi: 288, realizadoMi: 239 },
    { nome: 'IPVA (cota-parte)', previstoAnoMi: 118, realizadoMi: 104 },
    { nome: 'IRRF retido na fonte', previstoAnoMi: 52, realizadoMi: 43 },
    { nome: 'IPI-exportação e ITR', previstoAnoMi: 9, realizadoMi: 7 },
  ];
  const IMPOSTOS_PROPRIOS = ['IPTU', 'ISS', 'ITBI'];
  // Receita corrente líquida dos últimos 12 meses (LRF, art. 2º).
  const RCL_12M = 1150;
  // % da RCL gasto com pessoal do Executivo nos últimos 12 fechamentos (o último é o de agora) e a projeção de
  // dezembro (com o 13º).
  const PESSOAL_PCT = [47.6, 47.9, 48.1, 48.2, 48.4, 48.7, 48.9, 49.1, 49.4, 49.6, 49.8, 50.0];
  const PESSOAL_DEZ_PCT = 50.4;

  // Como o liquidado se distribui no ano (jan … dez, soma 1): dezembro pesa mais (13º e o fechamento do exercício).
  const CURVA = [0.065, 0.07, 0.08, 0.08, 0.08, 0.08, 0.085, 0.08, 0.08, 0.085, 0.085, 0.13];

  // Limites legais (da cidade).
  const LIMITES = {
    educacao: { nome: 'Educação', minimoPct: 25, base: 'receita de impostos e transferências', lei: 'Art. 212 da Constituição' },
    saude: { nome: 'Saúde', minimoPct: 15, base: 'receita de impostos e transferências', lei: 'Lei Complementar 141/2012' },
    pessoal: { nome: 'Despesa com pessoal', maximoPct: 54, alertaPct: 48.6, prudencialPct: 51.3, base: 'receita corrente líquida', lei: 'Lei de Responsabilidade Fiscal, art. 20 e 59' },
  };

  GC.data.orcamento = Object.assign(GC.data.orcamento || {}, {
    programas: PROGRAMAS, outrasUnidades: OUTRAS, curvaMensal: CURVA, limites: LIMITES,
    receitas: { transferencias: TRANSFERENCIAS, impostosProprios: IMPOSTOS_PROPRIOS, rclMi12m: RCL_12M },
    pessoal: { pct12m: PESSOAL_PCT, projecaoDezPct: PESSOAL_DEZ_PCT },
  });

  // Meses fechados do ano do cenário (jan … out, com "hoje" em novembro).
  const mesesFechados = () => Math.max(0, Math.min(12, GC.relogio && GC.relogio.mesCenario != null ? GC.relogio.mesCenario : 10));
  const acumulado = (m, curva) => curva.slice(0, m).reduce((s, n) => s + n, 0);

  const nomePasta = (id) => ((GC.data.areas || []).find((a) => a.id === id) || { nome: id }).nome;
  // Dotação inicial da pasta: a escrita em js/data-secretarias.js (guardada antes do primeiro alinhar).
  function dotacaoInicialDaPasta(id) {
    const s = GC.data.secretarias && GC.data.secretarias[id];
    if (!s || !s.orcamento) return null;
    return s.orcamento.dotacaoInicialMi != null ? s.orcamento.dotacaoInicialMi : s.orcamento.dotacaoMi;
  }
  // Remanejamentos aprovados (fase 2: js/orcamento-registro.js): { programaOuUnidade: diferença em R$ mi }.
  const ajustes = () => (GC.registroOrcamento && GC.registroOrcamento.ajustes ? GC.registroOrcamento.ajustes() || {} : {});
  // DEA reconhecida ou empenhada (js/dea-registro.js): { programaOuUnidade: { reservadoMi, empenhadoMi } }. Entra no
  // empenhado do programa que paga (sai do disponível); a empenhada também no liquidado e no pago.
  const deaPorPrograma = () => (GC.registroDEA && GC.registroDEA.porPrograma ? GC.registroDEA.porPrograma() || {} : {});

  // Um programa (ou unidade) em R$ mi, com a projeção até dezembro: o ritmo médio dos últimos três meses aplicado
  // aos meses que faltam, na curva do ano (nunca passa da dotação).
  function calcular(base, dotacaoInicialMi, aj, ctx) {
    const atual = Math.max(0, dotacaoInicialMi + (aj[base.id] || 0));
    const dea = (ctx.dea && ctx.dea[base.id]) || { reservadoMi: 0, empenhadoMi: 0 };
    const deaMi = dea.reservadoMi + dea.empenhadoMi;
    const emp = (dotacaoInicialMi * base.empenhadoPct) / 100 + deaMi;
    const liq = (dotacaoInicialMi * base.liquidadoPct) / 100 + dea.empenhadoMi;
    const pago = (dotacaoInicialMi * base.pagoPct) / 100 + dea.empenhadoMi;
    const ritmo = base.ritmo != null ? base.ritmo : 1;
    const fim = ctx.feito > 0 ? Math.min(Math.max(atual, liq), liq + liq * (ctx.falta / ctx.feito) * ritmo) : liq;
    return { atual, emp, liq, pago, fim, deaMi };
  }
  function montar(id, nome, dotIni, valores, extra) {
    const { atual, emp, liq, pago, fim, deaMi = 0 } = valores;
    return Object.assign({
      id, nome,
      dotacaoInicialMi: r2(dotIni), dotacaoAtualMi: r2(atual), empenhadoMi: r2(emp), liquidadoMi: r2(liq), pagoMi: r2(pago),
      disponivelMi: r2(Math.max(0, atual - emp)), fimDoAnoMi: r2(fim), sobraMi: r2(Math.max(0, atual - fim)), deaMi: r2(deaMi),
      empenhadoPct: pct(emp, atual), liquidadoPct: pct(liq, atual), pagoPct: pct(pago, atual), fimDoAnoPct: pct(fim, atual),
    }, extra);
  }
  const SOMAR = ['dotacaoInicialMi', 'dotacaoAtualMi', 'empenhadoMi', 'liquidadoMi', 'pagoMi', 'disponivelMi', 'fimDoAnoMi', 'sobraMi', 'deaMi'];
  function somar(lista, extra, esperadoPct) {
    const t = Object.fromEntries(SOMAR.map((k) => [k, r1(lista.reduce((s, x) => s + x[k], 0))]));
    const atual = t.dotacaoAtualMi;
    return Object.assign(t, {
      empenhadoPct: pct(t.empenhadoMi, atual), liquidadoPct: pct(t.liquidadoMi, atual), pagoPct: pct(t.pagoMi, atual), fimDoAnoPct: pct(t.fimDoAnoMi, atual),
      esperadoPct,
    }, extra);
  }

  // Execução por secretaria e programa. { area } (ou { areas }) recorta; "cidade" soma o recorte.
  // Cada área: dotacaoInicialMi, dotacaoAtualMi, empenhadoMi, liquidadoMi, pagoMi, disponivelMi, os %, esperadoPct,
  // atrasada (pago mais de 15 pontos abaixo do esperado), executadoPct (o liquidado, em pontos inteiros: é o da
  // página da secretaria), fimDoAnoMi/Pct e sobraMi (a projeção) e os programas.
  // ajustesExtra: { programa: ±R$ mi } somados aos remanejamentos aprovados, para simular um pedido antes de gravar.
  function execucao({ area = null, areas = null, ajustesExtra = null } = {}) {
    const D = GC.data.orcamento;
    const curva = D.curvaMensal;
    const m = mesesFechados();
    const ctx = { feito: acumulado(m, curva), falta: 1 - acumulado(m, curva), dea: deaPorPrograma() };
    const esperadoPct = Math.round(ctx.feito * 100);
    const aj = Object.assign({}, ajustes());
    Object.entries(ajustesExtra || {}).forEach(([k, v]) => { aj[k] = (aj[k] || 0) + v; });
    const k = fator();
    const atrasada = (a) => !a.reserva && a.pagoPct < esperadoPct - 15;
    const lista = [];
    Object.entries(D.programas).forEach(([id, progs]) => {
      const dot = dotacaoInicialDaPasta(id);
      if (dot == null) return;
      const programas = progs.map((pr) => {
        const ini = (dot * pr.partePct) / 100;
        const x = montar(pr.id, pr.nome, ini, calcular(pr, ini, aj, ctx), { area: id, partePct: pr.partePct, mde: !!pr.mde, asps: !!pr.asps, esperadoPct });
        x.atrasada = atrasada(x);
        return x;
      });
      const a = somar(programas, { id, nome: nomePasta(id), pasta: true, programas }, esperadoPct);
      const dotTotal = programas.reduce((s, x) => s + x.dotacaoAtualMi, 0);
      a.executadoPct = Math.round(dotTotal ? (programas.reduce((s, x) => s + x.liquidadoMi, 0) / dotTotal) * 100 : 0);
      a.atrasada = atrasada(a);
      lista.push(a);
    });
    D.outrasUnidades.forEach((x) => {
      const ini = x.dotacaoMi * k;
      const un = montar(x.id, x.nome, ini, calcular(x, ini, aj, ctx), { area: x.id, esperadoPct });
      const a = somar([un], { id: x.id, nome: x.nome, pasta: false, reserva: !!x.reserva, programas: [] }, esperadoPct);
      a.executadoPct = Math.round(a.liquidadoPct);
      a.atrasada = atrasada(a);
      lista.push(a);
    });
    const recorte = areas || (area ? [area] : null);
    const vis = recorte ? lista.filter((a) => recorte.includes(a.id)) : lista;
    return {
      ano: GC.relogio ? +GC.relogio.ancora.slice(0, 4) : 2026,
      mesesFechados: m,
      esperadoPct,
      cidade: somar(vis, { id: recorte && recorte.length === 1 ? recorte[0] : 'cidade' }, esperadoPct),
      areas: vis,
      programas: vis.flatMap((a) => a.programas),
      atrasadas: vis.filter((a) => a.atrasada),
    };
  }

  // Projeção até dezembro (o mesmo cálculo da execução, só o que responde "como fechamos o ano?").
  function projecao(opcoes = {}) {
    const ex = execucao(opcoes);
    const de = (a) => ({ id: a.id, nome: a.nome, dotacaoAtualMi: a.dotacaoAtualMi, liquidadoMi: a.liquidadoMi, fimDoAnoMi: a.fimDoAnoMi, fimDoAnoPct: a.fimDoAnoPct, sobraMi: a.sobraMi });
    return Object.assign(de(ex.cidade), { areas: ex.areas.map(de), programas: ex.programas.map(de) });
  }

  // Receitas: impostos próprios (de GC.gestao.arrecadacao), transferências, a base dos pisos e a RCL.
  function receitas() {
    const D = GC.data.orcamento.receitas;
    const k = fator();
    const arr = GC.gestao && GC.gestao.arrecadacao ? GC.gestao.arrecadacao() : { tributos: [] };
    const proprias = arr.tributos.map((t) => ({ nome: t.nome, previstoAnoMi: t.metaAnoMi, realizadoMi: t.anoMi, pct: pct(t.anoMi, t.metaAnoMi), imposto: D.impostosProprios.includes(t.nome), mesMi: t.mesMi, metaMesMi: t.metaMesMi }));
    const transferencias = D.transferencias.map((t) => ({ nome: t.nome, previstoAnoMi: r1(t.previstoAnoMi * k), realizadoMi: r1(t.realizadoMi * k), pct: pct(t.realizadoMi, t.previstoAnoMi) }));
    const soma = (l, c) => r1(l.reduce((s, x) => s + x[c], 0));
    const impostos = proprias.filter((x) => x.imposto);
    const r = {
      proprias, transferencias,
      propriasPrevistoMi: soma(proprias, 'previstoAnoMi'), propriasRealizadoMi: soma(proprias, 'realizadoMi'),
      transferenciasPrevistoMi: soma(transferencias, 'previstoAnoMi'), transferenciasRealizadoMi: soma(transferencias, 'realizadoMi'),
      // Base dos pisos da Educação e da Saúde: impostos (sem as taxas) mais as transferências de impostos.
      baseImpostosMi: r1(soma(impostos, 'previstoAnoMi') + soma(transferencias, 'previstoAnoMi')),
      baseRealizadaMi: r1(soma(impostos, 'realizadoMi') + soma(transferencias, 'realizadoMi')),
      rclMi12m: r1(D.rclMi12m * k),
      inadimplenciaIptuPct: arr.inadimplenciaIptuPct,
    };
    r.previstoMi = r1(r.propriasPrevistoMi + r.transferenciasPrevistoMi);
    r.realizadoMi = r1(r.propriasRealizadoMi + r.transferenciasRealizadoMi);
    r.realizadoPct = pct(r.realizadoMi, r.previstoMi);
    // Esperado até o mês: a receita entra por igual nos meses (sem o peso do 13º, que é da despesa). Abaixo do esperado
    // = mais de 5 pontos atrás dele; comparar com o ano inteiro faria toda receita parecer atrasada antes de dezembro.
    r.esperadoPct = Math.round((mesesFechados() / 12) * 100);
    [...proprias, ...transferencias].forEach((t) => { t.abaixo = t.pct < r.esperadoPct - 5; });
    return r;
  }

  // Despesa com pessoal do Executivo: % da RCL nos últimos 12 fechamentos.
  function pessoal() {
    const D = GC.data.orcamento.pessoal;
    const rec = receitas();
    const atualPct = D.pct12m[D.pct12m.length - 1];
    const rotulos = GC.relogio && GC.relogio.meses ? GC.relogio.meses(12) : D.pct12m.map((_, i) => `m${i + 1}`);
    return {
      rclMi12m: rec.rclMi12m, despesa12mMi: r1((rec.rclMi12m * atualPct) / 100), pct: atualPct, projetadoPct: D.projecaoDezPct,
      meses: D.pct12m.map((v, i) => ({ mes: rotulos[i], pct: v })),
    };
  }

  // Situação de um piso (mínimo) pela projeção; "apertado" = a menos de 1 ponto do mínimo.
  const situacaoPiso = (projetado, minimo) => (projetado < minimo ? 'nao_cumpre' : projetado - minimo < 1 ? 'apertado' : 'cumpre');
  const situacaoTeto = (v, L) => (v >= L.maximoPct ? 'nao_cumpre' : v >= L.prudencialPct ? 'prudencial' : v >= L.alertaPct ? 'alerta' : 'cumpre');

  // Os três limites legais: [{ id, nome, area, minimoPct | maximoPct, alertaPct, prudencialPct, aplicadoPct,
  // projetadoPct, folgaPp, situacao, base, lei }]. Educação e Saúde: despesa liquidada dos programas marcados (mde,
  // asps) sobre a base de impostos e transferências (aplicado: até o último mês fechado; projetado: o ano inteiro).
  // Pessoal: despesa dos últimos 12 meses sobre a RCL (situação pelo de agora).
  function limites({ ajustesExtra = null } = {}) {
    const L = GC.data.orcamento.limites;
    const ex = execucao({ ajustesExtra });
    const rec = receitas();
    const soma = (marca, c) => ex.programas.filter((x) => x[marca]).reduce((s, x) => s + x[c], 0);
    const piso = (id, marca) => {
      const aplicadoPct = pct(soma(marca, 'liquidadoMi'), rec.baseRealizadaMi);
      const projetadoPct = pct(soma(marca, 'fimDoAnoMi'), rec.baseImpostosMi);
      return {
        id, nome: L[id].nome, area: id, minimoPct: L[id].minimoPct, aplicadoPct, projetadoPct,
        folgaPp: r1(projetadoPct - L[id].minimoPct), situacao: situacaoPiso(projetadoPct, L[id].minimoPct), base: L[id].base, lei: L[id].lei,
        aplicadoMi: r1(soma(marca, 'liquidadoMi')), projetadoMi: r1(soma(marca, 'fimDoAnoMi')),
      };
    };
    const pe = pessoal();
    const Lp = L.pessoal;
    return [
      piso('educacao', 'mde'),
      piso('saude', 'asps'),
      {
        id: 'pessoal', nome: Lp.nome, area: null, maximoPct: Lp.maximoPct, alertaPct: Lp.alertaPct, prudencialPct: Lp.prudencialPct,
        aplicadoPct: pe.pct, projetadoPct: pe.projetadoPct, folgaPp: r1(Lp.maximoPct - pe.projetadoPct),
        situacao: situacaoTeto(pe.pct, Lp), base: Lp.base, lei: Lp.lei, aplicadoMi: pe.despesa12mMi,
      },
    ];
  }

  // Reescreve no lugar GC.data.secretarias[a].orcamento: dotacaoMi = dotação atual (com os remanejamentos aprovados)
  // e executadoPct = liquidado. Chamado ao carregar (fim de js/data-secretarias.js) e a cada mudança do registro.
  function alinhar() {
    const S = GC.data.secretarias;
    if (!S) return;
    Object.values(S).forEach((s) => { if (s.orcamento && s.orcamento.dotacaoInicialMi == null) s.orcamento.dotacaoInicialMi = s.orcamento.dotacaoMi; });
    execucao().areas.filter((a) => a.pasta).forEach((a) => {
      const o = S[a.id] && S[a.id].orcamento;
      if (!o) return;
      o.dotacaoMi = r1(a.dotacaoAtualMi);
      o.executadoPct = a.executadoPct;
    });
  }

  const programa = (id) => execucao().programas.find((x) => x.id === id) || null;

  // ---- Recursos de fora do tesouro (spec docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md, fase 1) ----
  // Transferências fundo a fundo, convênios e emendas com prazo para gastar: o saldo não executado até o prazo volta a
  // quem mandou. Cada recurso é uma FATIA da dotação de um programa (não soma a ela, nem entra nas receitas da base dos
  // pisos: recurso vinculado não conta para os 15% e 25%). meta: título do compromisso do plano de governo (como o
  // sazonal e as entregas citam). Datas escritas contra "hoje" = 05/11/2026; valores em R$ mi da cidade média.
  const FONTES_RECURSO = {
    federal: { nome: 'Transferência federal', curto: 'Federal', icone: 'building-bank' },
    estadual: { nome: 'Transferência estadual', curto: 'Estadual', icone: 'building' },
    emenda: { nome: 'Emenda parlamentar', curto: 'Emenda', icone: 'gavel' },
    convenio: { nome: 'Convênio', curto: 'Convênio', icone: 'file-certificate' },
  };
  // Situação pelo executado contra o tempo que falta. Os mesmos números das regras de fábrica "recurso em risco de
  // devolução" e "recurso em atenção" (js/data-alertas.js); o tests/orcamento-recursos.test.js confere.
  const LIMITES_RECURSO = { riscoDias: 90, riscoExecPct: 70, atencaoDias: 180, atencaoExecPct: 50, concluidoPct: 95 };
  const rc = (id, nome, fonte, orgao, programa, valorMi, recebidoPct, executadoPct, prazoExecucao, prazoContas, meta = null) =>
    ({ id, nome, fonte, orgao, programa, valorMi, recebidoPct, executadoPct, prazoExecucao, prazoContas, meta });
  const RECURSOS = [
    rc('rc-fns-ubs', 'Ampliação da Atenção Primária (fundo a fundo)', 'federal', 'Ministério da Saúde · FNS', 'sau-atencao-basica', 18.4, 100, 71, '2027-12-20', '2028-04-18', 'Reduzir a espera nas UBS para 60 min'),
    rc('rc-pac-drenagem', 'Drenagem e galerias do Centro (Novo PAC)', 'federal', 'Ministério das Cidades · Caixa', 'infra-drenagem', 24, 40, 22, '2027-01-22', '2027-02-21', 'Rede subterrânea no Centro'),
    rc('rc-fnde-creche', 'Construção de creches (Proinfância)', 'federal', 'Ministério da Educação · FNDE', 'edu-infantil', 9.6, 60, 38, '2026-12-29', '2027-02-27', 'Abrir 300 vagas de creche'),
    rc('rc-pnae', 'Alimentação escolar (PNAE)', 'federal', 'Ministério da Educação · FNDE', 'edu-merenda', 6.2, 90, 86, '2026-12-18', '2027-03-18'),
    rc('rc-sirenes', 'Sistema de alerta e sirenes', 'federal', 'Ministério da Integração · Defesa Civil Nacional', 'dc-monitoramento', 3.1, 100, 64, '2026-12-10', '2027-01-09', 'Sirenes em todas as áreas de risco'),
    rc('rc-cameras', 'Videomonitoramento integrado', 'estadual', 'Governo do Estado · Segurança Pública', 'seg-video', 5.5, 50, 41, '2027-03-05', '2027-05-04', 'Câmeras em todas as praças'),
    rc('rc-asfalto', 'Programa estadual de pavimentação', 'estadual', 'Governo do Estado · Infraestrutura', 'infra-vias', 12, 70, 58, '2027-05-24', '2027-07-23', 'Recapear 40 km de vias'),
    rc('rc-semaforos', 'Semáforos inteligentes no Centro', 'emenda', 'Emenda individual · deputado federal', 'mob-transito', 2.4, 100, 18, '2027-01-06', '2027-02-05', 'Semáforos inteligentes no Centro'),
    rc('rc-ecopontos', 'Ecopontos nos bairros', 'emenda', 'Emenda de bancada', 'lim-seletiva', 1.8, 100, 47, '2027-04-04', '2027-06-03', 'Ecopontos em todos os bairros'),
    rc('rc-frota', 'Renovação da frota com ar-condicionado', 'convenio', 'BNDES · Refrota', 'mob-transporte', 14, 30, 30, '2027-09-01', '2027-11-30'),
  ];
  GC.data.orcamento.recursos = RECURSOS;
  GC.data.orcamento.limitesRecurso = LIMITES_RECURSO;

  const DIA_MS = 86400000;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const diasAte = (iso, hoje) => Math.round((utc(iso) - utc(hoje)) / DIA_MS);
  function situacaoRecurso(executadoPct, diasParaPrazo, L = LIMITES_RECURSO) {
    if (executadoPct >= L.concluidoPct) return 'concluido';
    if (diasParaPrazo <= L.riscoDias && executadoPct < L.riscoExecPct) return 'risco_devolucao';
    if (diasParaPrazo <= L.atencaoDias && executadoPct < L.atencaoExecPct) return 'atencao';
    return 'em_dia';
  }
  const ORDEM_RECURSO = { risco_devolucao: 0, atencao: 1, em_dia: 2, concluido: 3 };
  // Recursos do recorte ({ area } ou { areas }), do mais arriscado ao mais tranquilo. Cada um com a pasta, o programa,
  // os valores em R$ mi, o saldo, os dias até o prazo e a situação; emRiscoMi = o saldo que pode voltar.
  function recursos({ area = null, areas = null, hoje = GC.relogio ? GC.relogio.hoje : '2026-11-05' } = {}) {
    const k = fator();
    const progs = Object.fromEntries(execucao().programas.map((x) => [x.id, x]));
    const data = (iso) => (GC.relogio && GC.relogio.data ? GC.relogio.data(iso) : iso);
    let l = GC.data.orcamento.recursos.map((r) => {
      const pr = progs[r.programa];
      const valorMi = r2(r.valorMi * k);
      const prazoExecucao = data(r.prazoExecucao);
      const dias = diasAte(prazoExecucao, hoje);
      const situacao = situacaoRecurso(r.executadoPct, dias);
      const saldoMi = r2(valorMi * (1 - r.executadoPct / 100));
      return Object.assign({}, r, {
        area: pr ? pr.area : null, programaNome: pr ? pr.nome : r.programa, fonteNome: FONTES_RECURSO[r.fonte].nome,
        valorMi, recebidoMi: r2((valorMi * r.recebidoPct) / 100), executadoMi: r2((valorMi * r.executadoPct) / 100), saldoMi,
        prazoExecucao, prazoContas: data(r.prazoContas), diasParaPrazo: dias, diasParaContas: diasAte(data(r.prazoContas), hoje),
        situacao, emRiscoMi: situacao === 'risco_devolucao' ? saldoMi : 0,
      });
    });
    const recorte = areas || (area ? [area] : null);
    if (recorte) l = l.filter((r) => recorte.includes(r.area));
    return l.sort((a, b) => (ORDEM_RECURSO[a.situacao] - ORDEM_RECURSO[b.situacao]) || (a.diasParaPrazo - b.diasParaPrazo));
  }
  // Números do recorte: total, executado, em risco (saldo dos que podem voltar) e as listas por situação.
  function resumoRecursos(opcoes = {}) {
    const l = recursos(opcoes);
    const soma = (xs, c) => r1(xs.reduce((s, x) => s + x[c], 0));
    return {
      lista: l, total: l.length, valorMi: soma(l, 'valorMi'), executadoMi: soma(l, 'executadoMi'),
      emRisco: l.filter((r) => r.situacao === 'risco_devolucao'), atencao: l.filter((r) => r.situacao === 'atencao'),
      emRiscoMi: soma(l, 'emRiscoMi'),
    };
  }
  const recurso = (id) => recursos().find((r) => r.id === id) || null;

  // ---- Despesa de exercícios anteriores (spec docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md) ----
  // Uma fonte para a tela, o relatório, a Maia e o sinal: os processos do registro (js/dea-registro.js) no recorte e o
  // que pode virar DEA até 31/12 (contratos sem cobertura, GC.contratos riscoDea, e ordens do gabinete sem empenho,
  // GC.ordensCusto). totalMi = reconhecido + empenhado no ano (o que já pesa no orçamento de agora).
  function dea({ area = null, areas = null } = {}) {
    const recorte = areas || (area ? [area] : null);
    const noRecorte = (a) => !recorte || recorte.includes(a || 'administracao');
    const reg = GC.registroDEA;
    const processos = reg ? reg.lista().filter((p) => noRecorte(p.area)) : [];
    const pesa = processos.filter((p) => p.status === 'reconhecido' || p.status === 'empenhado');
    const valor = (p) => (p.valorReconhecidoMi != null ? p.valorReconhecidoMi : p.valorMi);
    const soma = (xs, f = valor) => r2(xs.reduce((s, p) => s + f(p), 0));
    const ex = execucao(recorte ? { areas: recorte } : {});
    const totalMi = soma(pesa);
    const agrupar = (chave) => {
      const o = {};
      pesa.forEach((p) => { const k = chave(p); o[k] = r2((o[k] || 0) + valor(p)); });
      return Object.entries(o).map(([id, mi]) => ({ id, mi })).sort((a, b) => b.mi - a.mi);
    };
    const contratos = GC.contratos ? GC.contratos.lista(recorte && recorte.length === 1 ? { area: recorte[0] === 'administracao' ? '-' : recorte[0] } : {}).filter((c) => c.riscoDea && noRecorte(c.area)) : [];
    const ordens = GC.ordensCusto ? GC.ordensCusto.riscoDea({ areas: recorte }) : [];
    const riscoMi = r2(contratos.reduce((s, c) => s + c.riscoDea.valorMi, 0) + ordens.reduce((s, o) => s + o.valorMi, 0));
    return {
      processos, totalMi, pctDaDotacao: pct(totalMi, ex.cidade.dotacaoAtualMi),
      empenhadoMi: soma(pesa.filter((p) => p.status === 'empenhado')), reservadoMi: soma(pesa.filter((p) => p.status === 'reconhecido')),
      abertos: processos.filter((p) => GC.STATUS_DEA && GC.STATUS_DEA[p.status] && GC.STATUS_DEA[p.status].aberto),
      pedeApuracao: processos.filter((p) => p.status !== 'negado' && p.status !== 'cancelado' && GC.MOTIVOS_DEA && GC.MOTIVOS_DEA[p.motivo] && GC.MOTIVOS_DEA[p.motivo].pedeApuracao),
      porPasta: agrupar((p) => p.area), porMotivo: agrupar((p) => p.motivo), porAno: agrupar((p) => p.competencia.slice(0, 4)),
      risco: { contratos: contratos.sort((a, b) => b.riscoDea.valorMi - a.riscoDea.valorMi), ordens, riscoMi },
    };
  }

  Object.assign(GC.orcamento, { execucao, projecao, receitas, pessoal, limites, alinhar, programa, mesesFechados, situacaoPiso,
    recursos, resumoRecursos, recurso, situacaoRecurso, FONTES_RECURSO, LIMITES_RECURSO, dea });
  // index.html: js/data-secretarias.js vem depois e chama o alinhar no fim; se ele já carregou, alinha agora.
  if (GC.data.secretarias) alinhar();
})(window.GC = window.GC || {});
