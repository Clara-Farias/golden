(function (GC) {
  // Sinais da Maia (spec docs/specs/2026-11-30-vila-dourada-maia-preditiva-design.md, fase 1): o que ainda não é
  // alerta, mas vira um se ninguém fizer nada. Cada tipo lê a MESMA função da tela de origem (GC.risco, GC.medicamentos,
  // GC.leitos, GC.vigilancia, GC.eventos, GC.casosRecorrentes, GC.sazonal); nada de número gerado só aqui.
  // A Maia sugere: a ação sai pelos caminhos de sempre (Passar demanda, gabinete preventivo, camada, tela).
  //
  // GC.sinaisMaia(ctx, opcoes) → [sinal], ordenada pelo horizonte (o mais perto primeiro) e pelo impacto.
  //   ctx: { ocorrencias (todas da store), tarefas (GC.tarefasUnificadas ou a lista do registro), agora }
  //   opcoes: { areas (recorte do setor; null = cidade), ignorar (ids de alvo que outra tela já mostra), dispensas }
  // sinal: { id, tipo, area, bairroId, titulo, porque, horizonteH, impacto, confianca, fontes, acoes, antesDe }

  const H = 3600000;
  // Limiares: o mesmo número da regra de alerta quando existe uma (o teste confere o do bueiro).
  GC.LIMITES_SINAL = Object.freeze({
    chuvaHoras: 24, // área de risco que passa do limiar em até 24 h
    bueiroMm: 20, // regra "bueiro": chuva prevista > 20 mm
    historicoAlagamento: 2, // casos da Defesa Civil no bairro em 30 dias
    eventoDias: 7, // evento em até 7 dias com frente que não ficou pronta
    surtoRazao: 2, // casos da semana acima do dobro da média (o mesmo critério da regra "surto")
    temporadaMeses: 1, // temporada que começa no mês que vem
    noInicio: 3, // quantos o Início mostra
    prazoJanelaMin: 240, // prazo sem equipe: o que vence em até 4 h (a caixa olha 2 h, GC.JANELA_ANTECIPA_MIN)
    compromissoDias: 90, // compromisso que sai do ritmo em até 90 dias
    obraFolgaDias: 30, // obra cuja data provável passa mais de 30 dias da agenda
    obraMinDias: 60, // só com 60 dias de obra a velocidade diz alguma coisa
  });

  GC.TIPOS_SINAL = [
    { id: 'chuva_area', nome: 'Chuva numa área de risco', emoji: '⛰', icone: 'mountain', area: 'defesa_civil', ordem: 10 },
    { id: 'bueiro_antes_chuva', nome: 'Bueiros antes da chuva', emoji: '🌧', icone: 'cloud-rain', area: 'limpeza', ordem: 20 },
    { id: 'remedio_falta', nome: 'Remédio que vai faltar', emoji: '💊', icone: 'pill', area: 'saude', ordem: 30 },
    { id: 'leitos_pico', nome: 'Leitos perto do pico', emoji: '🛏', icone: 'bed', area: 'saude', ordem: 40 },
    { id: 'evento_frente', nome: 'Evento com frente atrasada', emoji: '🎭', icone: 'masks-theater', area: null, ordem: 50 },
    { id: 'recorrente_temporada', nome: 'Caso que se repete às vésperas da temporada', emoji: '📅', icone: 'calendar', area: null, ordem: 60 },
    // Fase 2: prazo sem equipe, compromisso fora do ritmo e a data provável da obra.
    { id: 'prazo_sem_equipe', nome: 'Faltam equipes para o prazo', emoji: '⏰', icone: 'alarm', area: null, ordem: 70 },
    { id: 'compromisso_ritmo', nome: 'Compromisso saindo do ritmo', emoji: '🎯', icone: 'target-arrow', area: null, ordem: 80 },
    { id: 'obra_data_real', nome: 'Obra que não fica pronta na data', emoji: '🏗', icone: 'crane', area: null, ordem: 90 },
    // Despesa de exercícios anteriores (spec docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md).
    { id: 'vira_dea', nome: 'Gasto que vira dívida do ano que vem', emoji: '🧾', icone: 'receipt', area: null, ordem: 100 },
  ];
  const TIPO = Object.fromEntries(GC.TIPOS_SINAL.map((t) => [t.id, t]));
  GC.tipoSinal = (id) => TIPO[id] || null;
  GC.CONFIANCA_SINAL = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' };

  const nomeBairro = (id) => ((GC.data && GC.data.bairros) || []).find((b) => b.id === id)?.nome || id;
  const nomeArea = (id) => ((GC.data && GC.data.areas) || []).find((a) => a.id === id)?.nome || id;
  const um = (n) => Math.round(n * 10) / 10;
  const virgula = (n) => String(um(n)).replace('.', ',');
  const listaNomes = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

  // Em palavras: "em 6 h", "amanhã", "em 3 dias", "no mês que vem".
  GC.quandoSinal = function (horas) {
    if (horas <= 1) return 'em até 1 h';
    if (horas < 24) return `em ${Math.round(horas)} h`;
    const dias = Math.round(horas / 24);
    if (dias === 1) return 'amanhã';
    if (dias < 25) return `em ${dias} dias`;
    if (dias < 45) return 'em um mês';
    return `em ${Math.round(dias / 30)} meses`;
  };
  const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const mesAno = (ms) => { const d = new Date(ms); return `${MESES_LONGOS[d.getUTCMonth()]} de ${d.getUTCFullYear()}`; };
  const DIA = 24 * H;
  const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);

  // Ações prontas (as mesmas do chat; quem executa é js/app/telas.js por GC.acaoChatUso).
  // Passar demanda: abre o formulário de sempre preenchido. Prazo: antes do problema (3/4 do horizonte, no mínimo 1 h).
  function passar(s, texto, opcoes = {}) {
    const prazoH = Math.max(1, Math.min(opcoes.prazoMaxH || Infinity, Math.round(s.horizonteH * 0.75)));
    return {
      rotulo: opcoes.rotulo || `📋 Passar demanda: ${texto}`.slice(0, 90),
      tipo: 'passarDemandaSinal',
      payload: {
        sinalId: s.id, nome: s.titulo, area: opcoes.area || s.area, texto, detalhe: opcoes.detalhe || s.porque,
        bairroId: s.bairroId || null, checklistId: opcoes.checklistId || null, prazoH, prazoRotulo: `Antes ${s.antesDe}`,
      },
    };
  }
  const camada = (rotulo, nome, id) => ({ rotulo, tipo: 'abrirCamada', payload: id ? { camada: nome, id } : { camada: nome } });
  const tela = (rotulo, rota) => ({ rotulo, tipo: 'abrirTela', payload: { rota } });

  // ---------- Geradores (um por tipo). Recebem { ocorrencias abertas, agora } e devolvem sinais sem as ações filtradas. ----------
  GC.geradoresSinal = GC.geradoresSinal || {};
  const L = GC.LIMITES_SINAL;
  const temAberta = (abertas, f) => abertas.some(f);

  // Encosta (deslizamento) que passa do limiar em até 24 h e ainda não foi atingida: Defesa Civil vistoria e prepara o abrigo.
  GC.geradoresSinal.chuva_area = ({ abertas }) => {
    if (!GC.risco) return [];
    const r = GC.risco.resumo(abertas);
    return r.areas.filter((a) => a.tipo === 'deslizamento' && a.horasAte !== null && a.horasAte <= L.chuvaHoras && !a.atingida).map((a) => {
      const s = {
        id: `chuva_area:${a.id}`, tipo: 'chuva_area', area: 'defesa_civil', bairroId: a.bairroId, alvo: a.id,
        titulo: `${a.nome}: chuva acima do que a encosta aguenta`,
        porque: `A previsão soma ${a.chuvaConsiderada} mm com o que já choveu e passa do limite da encosta (${a.limiarMm} mm) ${GC.quandoSinal(a.horasAte)}. ${a.familias} famílias moram na área.`,
        horizonteH: a.horasAte, impacto: { familias: a.familias, texto: `${a.familias} famílias` },
        confianca: a.horasAte <= 6 ? 'alta' : 'media',
        fontes: ['defesa_civil.areas_risco', 'inmet.previsao_chuva'], antesDe: 'da chuva', rota: { tela: 'painel' },
      };
      s.acoes = [
        ...(a.nivel === 'alto' ? [{ rotulo: '🚨 Abrir o gabinete preventivo', tipo: 'abrirPreventivoSinal', payload: { areaId: a.id } }] : []),
        passar(s, `${a.acao} (${a.nome})`, { rotulo: '📋 Passar demanda à Defesa Civil' }),
        camada('🗺 Ver a área no mapa', 'risco', a.id),
      ];
      return s;
    });
  };

  // Chuva prevista acima do limiar do bueiro onde a água costuma subir: a área de alagamento que a chuva alcança em
  // até 24 h e os bairros com histórico de alagamento, sem alagamento nem bueiro aberto lá. Limpeza desobstrui antes.
  GC.geradoresSinal.bueiro_antes_chuva = ({ abertas }) => {
    if (!GC.risco) return [];
    const r = GC.risco.resumo(abertas);
    const mm24 = r.previsao.janelas[r.previsao.janelas.length - 1].mm;
    if (!(mm24 > L.bueiroMm)) return [];
    const aguaAberta = (b) => temAberta(abertas, (o) => o.bairroId === b && ['alagamento', 'bueiro'].includes(o.tipo));
    const porBairro = new Map();
    r.areas.filter((a) => a.tipo === 'alagamento' && a.horasAte !== null && a.horasAte <= L.chuvaHoras && !a.atingida && !aguaAberta(a.bairroId))
      .forEach((a) => { if (!porBairro.has(a.bairroId)) porBairro.set(a.bairroId, { bairroId: a.bairroId, horas: a.horasAte, familias: a.familias, area: a, casos: 0 }); });
    const hist = (GC.data.historico30d || {}).defesa_civil || {};
    const fontes = ['inmet.previsao_chuva', 'defesa_civil.areas_risco', 'defesa_civil.ocorrencias'];
    const aviso = `Vêm ${mm24} mm nas próximas 24 h (bueiro entupido vira alerta acima de ${L.bueiroMm} mm)`;
    // A área mapeada que a chuva alcança: um sinal por bairro.
    const dasAreas = [...porBairro.values()].map((x) => {
      const onde = nomeBairro(x.bairroId);
      const casos = hist[x.bairroId] || 0;
      const s = {
        id: `bueiro_antes_chuva:${x.bairroId}`, tipo: 'bueiro_antes_chuva', area: 'limpeza', bairroId: x.bairroId, alvo: x.bairroId,
        titulo: `Limpar os bueiros de ${onde} antes da chuva`,
        porque: `${aviso}, e a área ${x.area.nome} alaga com essa chuva ${GC.quandoSinal(x.horas)}${casos >= L.historicoAlagamento ? `; o bairro teve ${casos} ${casos === 1 ? 'caso' : 'casos'} da Defesa Civil em 30 dias` : ''}.`,
        horizonteH: x.horas, impacto: { familias: x.familias, texto: `${x.familias} famílias` },
        confianca: casos >= L.historicoAlagamento ? 'alta' : 'media',
        fontes, antesDe: 'da chuva', rota: { tela: 'painel' },
      };
      s.acoes = [passar(s, `Desobstruir os bueiros de ${onde}`, { rotulo: '📋 Passar demanda à Limpeza Urbana', checklistId: 'limpeza_geral' }), camada('🗺 Ver a área no mapa', 'risco', x.area.id)];
      return s;
    });
    // Os bairros com histórico de Defesa Civil e sem área mapeada: um sinal só, com a lista.
    const doHistorico = Object.entries(hist)
      .filter(([b, n]) => n >= L.historicoAlagamento && !porBairro.has(b) && !aguaAberta(b) && !temAberta(abertas, (o) => o.bairroId === b && o.area === 'defesa_civil'))
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
    if (!doHistorico.length) return dasAreas;
    const nomes = doHistorico.map(([b]) => nomeBairro(b));
    const mostra = nomes.length > 4 ? [...nomes.slice(0, 3), `mais ${nomes.length - 3}`] : nomes;
    const s = {
      id: 'bueiro_antes_chuva:historico', tipo: 'bueiro_antes_chuva', area: 'limpeza', bairroId: null, alvo: 'historico-alagamento',
      titulo: `Limpar os bueiros de ${nomes.length === 1 ? nomes[0] : `${nomes.length} bairros`} antes da chuva`,
      porque: `${aviso}, e ${listaNomes(mostra)} ${nomes.length === 1 ? 'teve' : 'tiveram'} ${L.historicoAlagamento} ou mais casos da Defesa Civil em 30 dias.`,
      horizonteH: 24, impacto: { bairros: nomes.length, texto: `${nomes.length} ${nomes.length === 1 ? 'bairro' : 'bairros'}` },
      confianca: 'media', bairros: doHistorico.map(([b]) => b),
      fontes, antesDe: 'da chuva', rota: { tela: 'painel' },
    };
    s.acoes = [passar(s, `Desobstruir os bueiros de ${listaNomes(mostra)}`.slice(0, 150), { rotulo: '📋 Passar demanda à Limpeza Urbana', checklistId: 'limpeza_geral', detalhe: `${s.porque} Bairros: ${nomes.join(', ')}.` })];
    return [...dasAreas, s];
  };

  // Remédio que acaba antes do pedido chegar (ou em menos de 30 dias sem pedido): o "vão faltar" da tela de medicamentos.
  GC.geradoresSinal.remedio_falta = () => {
    if (!GC.medicamentos) return [];
    const r = GC.medicamentos.resumo();
    return r.vaoFaltar.map((m) => {
      const rem = r.remanejamentos.find((x) => x.id === m.id);
      const previsao = m.fatorIA !== 1 ? ` O consumo previsto está ${Math.round((m.fatorIA - 1) * 100)}% acima do normal${m.motivoIA ? ` (${m.motivoIA})` : ''}.` : '';
      const s = {
        id: `remedio_falta:${m.id}`, tipo: 'remedio_falta', area: 'saude', bairroId: null, alvo: m.id,
        titulo: `${m.nome} acaba antes ${m.pedido ? 'do pedido chegar' : 'de um pedido novo chegar'}`,
        porque: `A rede tem ${virgula(m.dias)} dias de estoque${m.pedido ? ` e o pedido chega em ${m.chegaEmDias}` : ' e não há pedido em andamento'}.${previsao}`,
        horizonteH: Math.max(1, Math.round(m.dias * 24)), impacto: { unidades: m.ubsEmRuptura.length, texto: m.ubsEmRuptura.length ? `${m.ubsEmRuptura.length} UBS já em falta` : 'toda a rede' },
        confianca: m.fatorIA !== 1 ? 'media' : 'alta',
        fontes: ['saude.estoque_caf', 'saude.dispensacao_ubs', 'saude.pedidos_compra'], antesDe: 'do estoque acabar', rota: { tela: 'painel' },
      };
      const texto = m.pedido ? `Antecipar a entrega de ${m.nome}` : `Comprar ${m.nome}${m.compraSugerida ? ` (${m.compraSugerida.toLocaleString('pt-BR')} ${m.apresentacao || 'unidades'})` : ''}`;
      const detalhe = `${s.porque}${rem ? ` Dá para remanejar ${rem.qtd.toLocaleString('pt-BR')} da ${rem.de} para a ${rem.para}.` : ''}`;
      s.acoes = [passar(s, texto, { rotulo: '📋 Passar demanda à Saúde', detalhe, checklistId: GC.SEM_ROTEIRO || 'nenhum' }), camada('🗺 Ver as farmácias', 'farmacias')];
      return s;
    });
  };

  // Unidade em atenção (80 a 89%) num bairro com surto de dengue aberto, ou com a temporada de internações começando.
  // A crítica (90% ou mais) já é problema: fica com a tela e o alerta.
  GC.geradoresSinal.leitos_pico = () => {
    if (!GC.leitos) return [];
    const vig = GC.vigilancia ? GC.vigilancia.resumo().bairros : [];
    const saz = GC.sazonal ? GC.sazonal.agora() : null;
    const internacoes = saz ? saz.todas.find((t) => t.id === 'internacoes' && (t.situacao === 'pico' || t.situacao === 'temporada' || t.faltamMeses <= L.temporadaMeses)) : null;
    return GC.leitos.resumo().unidades.filter((u) => u.situacao === 'atencao').map((u) => {
      const surto = vig.find((b) => b.id === u.bairroId && b.razao >= L.surtoRazao);
      if (!surto && !internacoes) return null;
      const pior = Math.max(u.pct, u.utiPct || 0);
      const motivo = surto ? `${surto.casosSemana} casos suspeitos de dengue em ${surto.nome} na semana, ${virgula(surto.razao)} vezes a média da época` : `a temporada de ${internacoes.nome.toLowerCase()} ${internacoes.faltamMeses ? 'começa no mês que vem' : 'já começou'}`;
      const s = {
        id: `leitos_pico:${u.id}`, tipo: 'leitos_pico', area: 'saude', bairroId: u.bairroId, alvo: u.id,
        titulo: `${u.nome} pode passar de ${GC.leitos.limite ? GC.leitos.limite.critico : 90}% de ocupação`,
        porque: `Está com ${pior}% de ocupação${u.utiPct && u.utiPct > u.pct ? ' na UTI' : ''} e ${motivo}.`,
        horizonteH: surto ? 7 * 24 : 30 * 24, impacto: { unidades: 1, texto: `${u.livres} leitos livres` },
        confianca: surto ? 'media' : 'baixa',
        fontes: ['saude.central_leitos', surto ? 'saude.sinan_notificacoes' : 'secretarias.series_mensais'], antesDe: 'do pico', rota: { tela: 'painel' },
      };
      s.acoes = [passar(s, `Plano de contingência de leitos no ${u.nome}`, { rotulo: '📋 Passar demanda à Saúde', checklistId: GC.SEM_ROTEIRO || 'nenhum' }), camada('🗺 Ver os leitos', 'leitos', u.id)];
      return s;
    }).filter(Boolean);
  };

  // Evento em até 7 dias com frente do plano que não ficou pronta: um sinal por frente, para a pasta dela.
  GC.geradoresSinal.evento_frente = () => {
    if (!GC.eventos) return [];
    return GC.eventos.resumo().proximos.filter((e) => e.faltamDias >= 0 && e.faltamDias <= L.eventoDias).flatMap((e) => (e.frentes || [])
      .filter((f) => !f.pronto && f.area).map((f) => {
        const s = {
          id: `evento_frente:${e.id}:${f.id}`, tipo: 'evento_frente', area: f.area, bairroId: e.bairroId || null, alvo: e.id,
          titulo: `${e.nome}: ${f.nome} ainda não está pronta`,
          porque: `O evento é ${e.faltamDias === 0 ? 'hoje' : GC.quandoSinal(e.faltamDias * 24)}${e.publicoPrevisto ? `, com ${e.publicoPrevisto.toLocaleString('pt-BR')} pessoas previstas` : ''}, e falta: ${f.textoPrevisto}.${f.situacao === 'atrasado' ? ' O prazo da frente já passou.' : ''}`,
          horizonteH: Math.max(1, e.faltamDias * 24), impacto: { pessoas: e.publicoPrevisto || 0, texto: e.publicoPrevisto ? `${e.publicoPrevisto.toLocaleString('pt-BR')} pessoas` : '' },
          confianca: 'alta',
          fontes: ['eventos.agenda', 'eventos.plano_operacao'], antesDe: 'do evento', rota: { tela: 'painel' },
        };
        s.acoes = [passar(s, `Deixar pronto para ${e.nome}: ${f.textoPrevisto}`, { rotulo: `📋 Passar demanda à ${nomeArea(f.area)}` }), camada('🗺 Ver o evento', 'eventos', e.id)];
        return s;
      }));
  };

  // Secretaria + bairro com casos que se repetem (GC.casosRecorrentes, o mesmo da Central) e a temporada da mesma
  // pasta começando no mês que vem: um sinal por temporada, com os bairros.
  GC.geradoresSinal.recorrente_temporada = ({ ocorrencias }) => {
    if (!GC.sazonal || !GC.casosRecorrentes) return [];
    const saz = GC.sazonal.agora();
    const perto = saz.todas.filter((t) => t.situacao !== 'pico' && t.situacao !== 'temporada' && t.faltamMeses >= 1 && t.faltamMeses <= L.temporadaMeses);
    if (!perto.length) return [];
    const rec = GC.casosRecorrentes(ocorrencias);
    return perto.map((t) => {
      const doTipo = rec.filter((p) => p.area === t.area);
      if (!doTipo.length) return null;
      const bairros = doTipo.map((p) => nomeBairro(p.bairroId));
      const mostra = bairros.length > 3 ? [...bairros.slice(0, 2), `mais ${bairros.length - 2}`] : bairros;
      const acao = (t.acoes && t.acoes[0] && t.acoes[0].texto) || `Preparar ${t.nome.toLowerCase()}`;
      const s = {
        id: `recorrente_temporada:${t.id}`, tipo: 'recorrente_temporada', area: t.area, bairroId: doTipo[0].bairroId, alvo: t.id,
        titulo: `${t.nome}: preparar os bairros com casos repetidos`,
        porque: `A temporada começa em ${GC.sazonal.NOMES_MES[t.inicio]} e a ${nomeArea(t.area)} já tem casos que se repetem em ${listaNomes(mostra)} (${doTipo[0].casos} em 30 dias em ${bairros[0]}).`,
        horizonteH: t.faltamMeses * 30 * 24, impacto: { bairros: doTipo.length, texto: `${doTipo.length} ${doTipo.length === 1 ? 'bairro' : 'bairros'}` },
        confianca: 'media',
        fontes: ['secretarias.series_mensais', 'planejamento.bairros'], antesDe: 'da temporada', rota: { tela: 'sazonal', mes: t.inicio },
      };
      s.acoes = [passar(s, `${acao} (${listaNomes(mostra)})`.slice(0, 150), { rotulo: `📋 Passar demanda à ${nomeArea(t.area)}` }), tela('📅 Abrir a temporada', { tela: 'sazonal' })];
      return s;
    }).filter(Boolean);
  };

  // ---------- Fase 2 ----------
  // A pasta tem mais ocorrências sem equipe (fora do prazo de atendimento ou vencendo em até 4 h) do que equipes livres
  // (GC.situacaoEquipes, a mesma de "Equipes agora"). Um sinal por pasta; o secretário recebe também na caixa.
  GC.geradoresSinal.prazo_sem_equipe = ({ abertas, agora }) => {
    if (!GC.situacaoEquipes || !GC.equipesDaArea || !GC.prazoDe) return [];
    const store = { todas: () => abertas };
    const semEquipe = abertas.filter((o) => o.status === 'encaminhada' && !o.equipeId && !o.duplicadaDe && !(GC.pausaAtual && GC.pausaAtual(o)));
    const porArea = {};
    semEquipe.forEach((o) => {
      const r = GC.prazoDe(o, agora).atendimento.restanteMin;
      if (r <= L.prazoJanelaMin) (porArea[o.area] = porArea[o.area] || []).push({ o, r });
    });
    return Object.entries(porArea).map(([area, lista]) => {
      const equipes = GC.equipesDaArea(area);
      if (!equipes.length) return null;
      const livres = GC.situacaoEquipes(store, area).filter((e) => e.situacao === 'livre').length;
      if (lista.length <= livres) return null;
      lista.sort((a, b) => a.r - b.r);
      const fora = lista.filter((x) => x.r <= 0).length;
      const vencem = lista.filter((x) => x.r > 0);
      const nome = nomeArea(area);
      const partes = [fora ? `${fora} já ${fora === 1 ? 'passou' : 'passaram'} do prazo de atendimento` : '', vencem.length ? `${vencem.length} ${vencem.length === 1 ? 'vence' : 'vencem'} em até ${GC.quandoSinal(vencem[vencem.length - 1].r / 60).replace(/^em (até )?/, '')}` : ''].filter(Boolean);
      const s = {
        id: `prazo_sem_equipe:${area}`, tipo: 'prazo_sem_equipe', area, bairroId: lista[0].o.bairroId, alvo: `equipes:${area}`,
        titulo: `${nome}: ${lista.length} ${lista.length === 1 ? 'ocorrência' : 'ocorrências'} sem equipe e ${livres === 0 ? 'nenhuma equipe livre' : `só ${livres} ${livres === 1 ? 'equipe livre' : 'equipes livres'}`}`,
        porque: `Sem equipe a caminho, ${partes.join(' e ')}. A mais urgente: ${lista[0].o.titulo}${lista[0].o.titulo.includes(nomeBairro(lista[0].o.bairroId)) ? '' : ` (${nomeBairro(lista[0].o.bairroId)})`}.`,
        horizonteH: vencem.length ? Math.max(0.5, vencem[0].r / 60) : 0.5, impacto: { ocorrencias: lista.length, texto: `${lista.length} ocorrências` },
        confianca: 'alta', ocorrencias: lista.map((x) => x.o.id), livres, faltam: lista.length - livres,
        fontes: ['gestao.ocorrencias', 'gestao.prazos_sla', 'operacao.equipes'], antesDe: 'do prazo', rota: { tela: 'secretaria', area },
      };
      s.acoes = [
        { rotulo: '🔍 Abrir a mais urgente', tipo: 'focarOcorrencia', payload: { ocorrenciaId: lista[0].o.id } },
        tela('👥 Ver as equipes da pasta', { tela: 'secretaria', area }),
      ];
      return s;
    }).filter(Boolean);
  };

  // Compromisso do plano ainda "em dia" que, no ritmo de agora, passa para "atenção" em até 90 dias: o esperado sobe
  // mais rápido que o progresso. Mesmas contas de GC.statusMetaGoverno (início do mandato, fim do mês do prazo).
  GC.geradoresSinal.compromisso_ritmo = ({ agora }) => {
    if (!GC.statusMetaGoverno || !GC.mesDaMetaGoverno || !GC.LIMITES_META_GOVERNO) return [];
    const secs = (GC.data && GC.data.secretarias) || {};
    const hoje = GC.relogio ? GC.relogio.hoje : new Date(agora).toISOString().slice(0, 10);
    const t = utc(hoje);
    const ini = utc(`${GC.INICIO_MANDATO_GOVERNO || '2025-01'}-01`); // o início do mandato de js/metas-governo.js
    return Object.entries(secs).flatMap(([area, sec]) => (sec.metas || []).map((m) => {
      if (m.status !== 'em_dia' || m.progressoPct >= 100) return null;
      const prazoMes = GC.mesDaMetaGoverno(m.prazo);
      if (!prazoMes) return null;
      const [a, mm] = prazoMes.split('-').map(Number);
      const fim = Date.UTC(a, mm, 1) - 1; // fim do mês do prazo
      if (fim <= t || t <= ini) return null;
      const diasPassados = (t - ini) / DIA;
      const esperadoDia = 100 / ((fim - ini) / DIA);
      const progressoDia = m.progressoPct / diasPassados;
      const folga = GC.LIMITES_META_GOVERNO.atencaoPp - (m.esperadoPct - m.progressoPct);
      if (progressoDia >= esperadoDia || folga <= 0) return null;
      const dias = folga / (esperadoDia - progressoDia);
      if (dias > L.compromissoDias) return null;
      const terminaPct = Math.min(99, Math.round(m.progressoPct + progressoDia * ((fim - t) / DIA)));
      const s = {
        id: `compromisso_ritmo:${m.id}`, tipo: 'compromisso_ritmo', area, bairroId: null, alvo: m.id,
        titulo: `${m.titulo}: sai do ritmo ${GC.quandoSinal(dias * 24)}`,
        porque: `Está em ${m.progressoPct}% com ${m.esperadoPct}% esperado para hoje. No ritmo atual, chega ao prazo (${m.prazo}) com ${terminaPct}%.`,
        horizonteH: Math.round(dias * 24), impacto: { texto: `termina em ${terminaPct}%` },
        confianca: 'media', terminaPct,
        fontes: ['plano_governo.metas'], antesDe: 'de sair do ritmo', rota: { tela: 'metas', area, id: m.id },
      };
      s.acoes = [
        tela('🎯 Abrir o compromisso', { tela: 'metas', area, id: m.id }),
        passar(s, `Plano para recuperar o ritmo: ${m.titulo}`.slice(0, 150), { rotulo: `📋 Pedir plano à ${nomeArea(area)}`, checklistId: GC.SEM_ROTEIRO || 'nenhum', prazoMaxH: 7 * 24 }),
      ];
      return s;
    })).filter(Boolean);
  };

  // Obra em andamento cuja data provável, pela velocidade de avanço desde o início, passa mais de 30 dias da data da
  // agenda de entregas (GC.entregas, que já tem a remarcação). Parada e concluída ficam com a agenda. Se uma publicação
  // aprovada ou agendada anuncia a entrega, o porquê avisa (sem travar: a conferência é de GC.conferirPost).
  GC.geradoresSinal.obra_data_real = ({ agora }) => {
    if (!GC.obras || !GC.entregas) return [];
    const hoje = utc(GC.relogio ? GC.relogio.hoje : new Date(agora).toISOString().slice(0, 10));
    const entregas = GC.entregas.lista();
    const posts = GC.comunicacao && GC.comunicacao.lista ? GC.comunicacao.lista() : [];
    return GC.obras.resumo().obras.filter((ob) => ob.situacao !== 'paralisada' && ob.situacao !== 'concluida' && ob.avancoPct > 0 && ob.avancoPct < 100).map((ob) => {
      const e = entregas.find((x) => x.id === `obra:${ob.id}`);
      if (!e || !e.dataAtual) return null;
      const data = utc(e.dataAtual);
      const passados = (hoje - utc(ob.inicio)) / DIA;
      if (data < hoje || passados < L.obraMinDias) return null;
      const provavel = hoje + ((100 - ob.avancoPct) / (ob.avancoPct / passados)) * DIA;
      const atraso = (provavel - data) / DIA;
      if (atraso <= L.obraFolgaDias) return null;
      const anuncia = posts.find((p) => ['aprovado', 'agendado'].includes(p.estado) && p.pauta && p.pauta.tipo === 'entrega' && p.pauta.id === e.id);
      const s = {
        id: `obra_data_real:${ob.id}`, tipo: 'obra_data_real', area: e.area, bairroId: ob.bairroId, alvo: e.id,
        titulo: `${ob.nome}: pela velocidade, fica pronta em ${mesAno(provavel)}`,
        porque: `A agenda diz ${mesAno(data)}. A obra está em ${ob.avancoPct}% depois de ${Math.round(passados)} dias; nesse ritmo, faltam ${Math.round((provavel - hoje) / DIA)} dias.${anuncia ? ` A publicação "${anuncia.titulo}" anuncia a data da agenda.` : ''}`,
        horizonteH: Math.max(24, Math.round((data - hoje) / H)), impacto: { texto: `${Math.round(atraso)} dias depois` },
        confianca: ob.avancoPct >= 30 ? 'media' : 'baixa', atrasoDias: Math.round(atraso), provavelEm: new Date(provavel).toISOString().slice(0, 10), publicacao: anuncia ? anuncia.id : null,
        fontes: ['obras.medicoes', 'obras.contratos'], antesDe: 'da data da agenda', rota: { tela: 'entregas', mes: e.dataAtual.slice(0, 7), pasta: e.area },
      };
      s.acoes = [tela('📦 Abrir na agenda de entregas', { tela: 'entregas', mes: e.dataAtual.slice(0, 7), pasta: e.area })];
      if (anuncia) s.acoes.push(tela('📢 Ver a publicação', { tela: 'comunicacao', pub: anuncia.id }));
      return s;
    }).filter(Boolean);
  };

  // Gasto que vira despesa de exercícios anteriores (DEA) se ninguém agir até 31/12: o contrato que segue sem cobertura
  // (GC.contratos, riscoDea) e as ordens com custo em execução e sem empenho, por pasta (GC.ordensCusto). Os mesmos
  // números do bloco "Pode virar dívida até 31/12" de #/orcamento. Confiança alta a 30 dias ou menos do fim do ano.
  GC.geradoresSinal.vira_dea = ({ agora }) => {
    const hoje = GC.relogio ? GC.relogio.hoje : new Date(agora).toISOString().slice(0, 10);
    const fimAno = utc(`${hoje.slice(0, 4)}-12-31`) + DIA;
    const diasAteFim = Math.round((fimAno - utc(hoje)) / DIA);
    const confianca = diasAteFim <= 30 ? 'alta' : 'media';
    const mi = (n) => `R$ ${virgula(n < 10 ? Math.round(n * 100) / 100 : n)} mi`;
    const sinais = [];
    if (GC.contratos) {
      GC.contratos.lista().filter((c) => c.riscoDea).forEach((c) => {
        const ate = c.riscoDea.desde > hoje ? utc(c.riscoDea.desde) : fimAno;
        const s = {
          id: `vira_dea:${c.id}`, tipo: 'vira_dea', area: c.area || null, bairroId: c.obra ? c.obra.bairroId || null : null, alvo: c.id,
          titulo: `${c.objeto}: ${mi(c.riscoDea.valorMi)} podem virar dívida do ano que vem`,
          porque: c.riscoDea.frase,
          horizonteH: Math.max(24, Math.round((ate - utc(hoje)) / H)), impacto: { texto: mi(c.riscoDea.valorMi) },
          confianca, valorMi: c.riscoDea.valorMi, fontes: ['compras.contratos', 'contabilidade.execucao_despesa'], antesDe: 'do fim do ano',
          rota: { tela: 'contratos', id: c.id },
        };
        s.acoes = [tela('📑 Abrir o contrato', { tela: 'contratos', id: c.id })];
        if (c.area) s.acoes.push(passar(s, c.tipo === 'obra' ? `Pedir o aditivo de prazo: ${c.objeto}` : `Decidir o vencimento: ${c.objeto}`, { area: c.area }));
        sinais.push(s);
      });
    }
    if (GC.ordensCusto) {
      GC.ordensCusto.porPasta().forEach((p) => {
        const s = {
          id: `vira_dea:ordens:${p.area}`, tipo: 'vira_dea', area: p.area, bairroId: null, alvo: `ordens:${p.area}`,
          titulo: `${p.n === 1 ? '1 ordem' : `${p.n} ordens`} em ${nomeArea(p.area)}: ${mi(p.valorMi)} sem empenho`,
          porque: `${p.semOrcamento ? `${p.semOrcamento === p.n ? 'Saíram' : `${p.semOrcamento} saíram`} sem disponível no programa. ` : ''}O que for feito sem empenho até 31/12 só se paga no ano que vem, como dívida reconhecida.`,
          horizonteH: Math.round((fimAno - utc(hoje)) / H), impacto: { texto: mi(p.valorMi) },
          confianca, valorMi: p.valorMi, fontes: ['contabilidade.execucao_despesa'], antesDe: 'do fim do ano',
          rota: { tela: 'orcamento', area: p.area, dea: true },
        };
        s.acoes = [tela('🧾 Ver no orçamento', { tela: 'orcamento', area: p.area, dea: true })];
        sinais.push(s);
      });
    }
    return sinais;
  };

  // ---------- Motor ----------
  // Demanda aberta que nasceu do sinal: o sinal sai da lista (a demanda assume).
  const demandaAberta = (tarefas, id) => (tarefas || []).some((t) => t.contexto && t.contexto.tipo === 'sinal' && t.contexto.id === id && (GC.tarefaAberta ? GC.tarefaAberta(t) : !['feita', 'cancelada'].includes(t.status)));

  // A confiança cai um degrau quando alguma fonte de fora está atrasada (a mesma idade da tela Fontes).
  const DEGRAU = { alta: 'media', media: 'baixa', baixa: 'baixa' };
  function ajustarConfianca(s) {
    if (!GC.frescorDaFonte || !GC.fonteDados) return s;
    const velha = s.fontes.map((f) => GC.fonteDados(f)).filter((f) => f && !f.area).some((f) => { const fr = GC.frescorDaFonte(f.id); return fr && fr.situacao === 'atrasada'; });
    if (velha) Object.assign(s, { confianca: DEGRAU[s.confianca], fonteAtrasada: true });
    return s;
  }

  GC.sinaisMaia = function (ctx = {}, opcoes = {}) {
    const agora = ctx.agora || (GC.agora ? GC.agora() : Date.now());
    const ocorrencias = ctx.ocorrencias || [];
    const abertas = ocorrencias.filter((o) => o.status !== 'resolvida');
    const areas = opcoes.areas || null;
    const ignorar = new Set(opcoes.ignorar || []);
    const disp = opcoes.dispensas || {};
    const calado = (tipo) => (disp.calados || {})[tipo] > agora;
    const dispensado = (id) => (disp.dispensados || {})[id] > agora;
    const todos = [];
    GC.TIPOS_SINAL.forEach((t) => {
      if (calado(t.id)) return;
      const ger = GC.geradoresSinal[t.id];
      if (!ger) return;
      let lista = [];
      try { lista = ger({ abertas, ocorrencias, agora }) || []; } catch (e) { if (typeof console !== 'undefined') console.error(e); }
      todos.push(...lista);
    });
    return todos
      .filter((s) => !areas || areas.includes(s.area))
      .filter((s) => !ignorar.has(s.alvo) && !ignorar.has(s.id) && !dispensado(s.id) && !demandaAberta(ctx.tarefas, s.id))
      .map(ajustarConfianca)
      .map((s) => Object.assign(s, { quando: GC.quandoSinal(s.horizonteH), emoji: TIPO[s.tipo].emoji, criadoEm: agora }))
      .sort((a, b) => a.horizonteH - b.horizonteH || ((b.impacto && (b.impacto.familias || b.impacto.pessoas)) || 0) - ((a.impacto && (a.impacto.familias || a.impacto.pessoas)) || 0) || a.id.localeCompare(b.id));
  };

  // Os do Início: no máximo um por tipo (variedade), na ordem do motor, até o limite.
  GC.sinaisDoInicio = function (lista, max = L.noInicio) {
    const vistos = new Set();
    const escolhidos = [];
    lista.forEach((s) => { if (escolhidos.length < max && !vistos.has(s.tipo)) { vistos.add(s.tipo); escolhidos.push(s); } });
    return escolhidos;
  };

  // Ação que a pessoa pode fazer agora (a mesma permissão de quem faz pelo caminho de sempre).
  GC.acaoSinalPermitida = function (a) {
    if (!a) return false;
    if (a.tipo === 'passarDemandaSinal') return !!(GC.podeNaTarefa && GC.podeNaTarefa('passar', { area: a.payload.area }));
    if (a.tipo === 'abrirPreventivoSinal') return !!(GC.podeNaCrise && GC.podeNaCrise('abrir'));
    if (a.tipo === 'abrirCamada') return !(GC.perfilSemMapa && GC.perfil && GC.perfilSemMapa(GC.perfil));
    return true;
  };

  // A frase curta (fala, resumo em áudio e o aviso na aba Atividade).
  GC.textoSinal = (s) => `${s.titulo}, ${s.quando}. ${s.porque}`;

  // Dispensar ("Não ajudou") e calar o tipo, por pessoa, só neste navegador. Dispensar vale 24 h (ou até o sinal
  // mudar de id); calar um tipo, 7 dias. Sem armazenamento, na memória.
  GC.DISPENSA_SINAL_MS = 24 * H;
  GC.CALAR_SINAL_MS = 7 * 24 * H;
  GC.criarDispensasSinais = function (chave, armazenamento) {
    const A = armazenamento || (typeof localStorage !== 'undefined' ? localStorage : null);
    let memoria = { dispensados: {}, calados: {} };
    const ler = () => {
      if (!A) return memoria;
      try { const v = JSON.parse(A.getItem(chave) || 'null'); return v && typeof v === 'object' ? { dispensados: v.dispensados || {}, calados: v.calados || {} } : { dispensados: {}, calados: {} }; } catch (e) { return { dispensados: {}, calados: {} }; }
    };
    const gravar = (v) => { memoria = v; if (A) { try { A.setItem(chave, JSON.stringify(v)); } catch (e) { /* cheio ou bloqueado: fica na memória */ } } };
    const agora = () => (GC.agora ? GC.agora() : Date.now());
    return {
      ler,
      dispensar(id) { const v = ler(); v.dispensados[id] = agora() + GC.DISPENSA_SINAL_MS; gravar(v); },
      calar(tipo) { const v = ler(); v.calados[tipo] = agora() + GC.CALAR_SINAL_MS; gravar(v); },
      retrato: () => JSON.parse(JSON.stringify(ler())),
      restaurar(v) { gravar(v); },
    };
  };
})(window.GC = window.GC || {});
