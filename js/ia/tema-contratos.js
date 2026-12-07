(function (GC) {
  // Tema da Maia (IA roteirizada): contratos (js/data-contratos.js). "Quais contratos vencem em 90 dias?", "quem está
  // fora do SLA?", "aditivos perto do limite". Lê sempre GC.contratos, o mesmo da tela #/contratos e do widget.
  // Vem logo depois de obras (40), que fica com "obra" e "empreit"; "contrato" aqui pesa mais.
  const { plural, camada, nomes, normalizar } = GC.iaUtil;

  const nomeArea = (id) => (id ? ((GC.data.areas || []).find((a) => a.id === id) || { nome: id }).nome : 'Administração');
  const num = (n, c = 1) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: c });
  const dataBr = (iso) => iso.split('-').reverse().join('/');

  // Recorte: a secretaria citada ("da limpeza"), senão o filtro do mapa; o setor nunca sai da própria pasta.
  function areasDe(ctx = {}, ent = {}) {
    const citadas = (ent.secretarias || []).filter((a) => (GC.data.areas || []).some((x) => x.id === a));
    const base = citadas.length ? citadas : ctx.area && ctx.area.length ? ctx.area : null;
    if (!(ctx.areasPerfil && ctx.areasPerfil.length)) return base;
    const dentro = (base || []).filter((a) => ctx.areasPerfil.includes(a));
    return dentro.length ? dentro : ctx.areasPerfil;
  }
  const quemDe = (areas) => (!areas ? 'Na prefeitura' : areas.length === 1 ? `Na ${GC.data.areas.find((a) => a.id === areas[0]).secretaria.nome}` : 'Nas secretarias do recorte');
  const abrir = (id) => ({ rotulo: id ? '📑 Abrir a ficha do contrato' : '📑 Abrir os contratos', tipo: 'abrirTela', payload: { rota: Object.assign({ tela: 'contratos' }, id ? { id } : {}) } });
  const linha = (c) => `${c.objeto} (${c.empresa}${c.area ? `, ${nomeArea(c.area)}` : ''})`;
  const verObra = (c) => (c && c.ligacoes && c.ligacoes.obra ? [camada(`Ver ${c.objeto} no mapa`, 'obras', c.ligacoes.obra)] : []);

  GC.temasIA.push({
    ordem: 42, // empate de palavras-chave: vence o menor
    id: 'contratos',
    chaves: [
      { termo: 'contrato', peso: 3 }, { termo: 'aditivo', peso: 3 }, { termo: 'vencimento', peso: 2 }, { termo: 'licita', peso: 3 },
      { termo: 'sla', peso: 3, inteira: true }, { termo: 'glosa', peso: 4 }, { termo: 'multa', peso: 2 }, { termo: 'prorrog', peso: 1 },
      { termo: 'concessao', peso: 3 }, { termo: 'terceirizad', peso: 3 },
    ],
    nome: 'Contratos',
    assunto: 'dos contratos (vencimentos, SLA e aditivos)',
    exemplo: 'Quais contratos vencem nos próximos 90 dias?',
    disponivel: () => !!GC.contratos,
    responder(ctx = {}, q = '', ent = {}) {
      const areas = areasDe(ctx, ent);
      const r = GC.contratos.resumo({ areas });
      const quem = quemDe(areas);
      const fala = (t) => q.includes(t);
      // Um contrato citado pelo objeto ou pela empresa ("como está o contrato da iluminação pública?"): a ficha dele.
      const citado = GC.contratos.lista({ areas }).find((c) => q.includes(normalizar(c.objeto)) || (c.empresa && q.includes(normalizar(c.empresa))));
      if (citado) {
        const c = citado;
        const sla = c.sla ? ` SLA de ${c.slaPct}% em ${c.mesSla} (meta ${c.metaSlaPct}%)${c.mesesForaSla ? `, ${c.mesesForaSla === 1 ? 'abaixo no último mês' : `${c.mesesForaSla} meses seguidos abaixo`}` : ''}.` : '';
        const saida = c.pedeEncaminhamento ? ` Falta decidir: prorrogar${c.podeProrrogar ? '' : ' (não cabe: passa da vigência máxima)'}, nova licitação, contratação emergencial ou encerrar.${c.foraSla && c.podeProrrogar ? ' Com o SLA abaixo da meta, prorrogar pede um plano de melhoria da empresa.' : ''}` : '';
        return {
          texto: `${c.objeto} (nº ${c.numero}, ${c.empresa}): ${c.porque} Valor de R$ ${num(c.valorAtualMi, 2)} mi com aditivos, R$ ${num(c.pagoMi, 2)} mi pagos, vigência até ${dataBr(c.fimVigencia)}.${c.foraSla ? "" : sla}${c.multasMil ? ` Multas no ano: R$ ${num(c.multasMil, 0)} mil.` : ''}${saida}`,
          ...(c.sla ? { grafico: { tipo: 'linha', titulo: `SLA de ${c.objeto} (12 meses)`, rotulos: c.sla.meses.map((m) => m.rotulo), series: [{ nome: 'SLA', valores: c.sla.meses.map((m) => m.pct) }, { nome: 'Meta', valores: c.sla.meses.map(() => c.metaSlaPct) }], unidade: '%' } } : {}),
          acoes: [abrir(c.id), ...verObra(c)],
        };
      }
      // Licitações (melhorias de 23/11): o contrato tem quem o substitua a tempo? (cobertura de GC.contratos) e as
      // licitações em andamento (GC.licitacoes). "Contratos sem licitação a tempo", "como estão as licitações?".
      if (fala('licita') || fala('a tempo') || fala('substitu')) {
        const sem = r.semCobertura;
        const lics = GC.licitacoes ? GC.licitacoes.lista({ areas }) : [];
        const andamento = lics.filter((l) => !l.homologada);
        const atrasam = andamento.filter((l) => l.atrasa);
        const tSem = sem.length
          ? `${plural(sem.length, 'contrato vence', 'contratos vencem')} em até 90 dias sem quem o substitua a tempo: ${nomes(sem.map((c) => `${c.objeto} (vence em ${dataBr(c.fimVigencia)}; ${c.coberturaNome.toLowerCase()})`))}.`
          : 'Nenhum contrato que vence em 90 dias está sem cobertura.';
        const tLic = andamento.length ? ` ${plural(andamento.length, 'licitação está', 'licitações estão')} em andamento${atrasam.length ? `, ${plural(atrasam.length, 'termina', 'terminam')} tarde demais para o contrato ou o recurso que ${atrasam.length === 1 ? 'usa' : 'usam'}: ${nomes(atrasam.map((l) => l.objeto))}` : ''}.` : '';
        return {
          texto: `${quem}, ${tSem.charAt(0).toLowerCase()}${tSem.slice(1)}${tLic}${sem.length ? ' A Maia escreve o memorando à secretaria: peça "memorando do contrato" com o nome dele.' : ''}`,
          ...(andamento.length ? { grafico: { tipo: 'barra', titulo: 'Licitações em andamento: dias até a conclusão prevista', rotulos: andamento.map((l) => l.objeto), series: [{ nome: 'Dias', valores: andamento.map((l) => l.diasParaConcluir) }], unidade: 'dias' } } : {}),
          acoes: [
            ...(sem[0] ? [{ rotulo: `📝 Memorando: ${sem[0].objeto}`, tipo: 'perguntar', payload: { texto: `Escreva o memorando do contrato ${sem[0].objeto}` } }] : []),
            { rotulo: '📑 Ver as licitações', tipo: 'abrirTela', payload: { rota: { tela: 'contratos', licitacoes: true } } },
          ],
        };
      }
      const foco = fala('sla') || fala('multa') || fala('glosa') || fala('fora do') ? 'sla'
        : fala('aditivo') ? 'aditivo'
          : fala('venc') || fala('prorrog') || fala('90') || fala('60') || fala('renov') ? 'vencimento' : 'geral';

      if (foco === 'sla') {
        const l = r.foraSla;
        if (!l.length) return { texto: `${quem}, nenhum contrato está abaixo da meta de SLA no último mês. Multas no ano: R$ ${num(r.multasMil, 0)} mil.`, acoes: [abrir()] };
        const pior = l.slice().sort((a, b) => (b.metaSlaPct - b.slaPct) - (a.metaSlaPct - a.slaPct))[0];
        return {
          texto: `${quem}, ${plural(l.length, 'contrato está fora do SLA', 'contratos estão fora do SLA')}: ${nomes(l.map((c) => `${c.objeto} (${c.slaPct}% contra ${c.metaSlaPct}%${c.mesesForaSla >= 2 ? `, ${c.mesesForaSla} meses seguidos` : ''})`))}. O mais longe da meta é ${linha(pior)}. Multas no ano: R$ ${num(r.multasMil, 0)} mil; glosas: R$ ${num(r.glosasMil, 0)} mil.`,
          grafico: { tipo: 'barra', titulo: 'SLA do último mês contra a meta', rotulos: l.map((c) => c.objeto), series: [{ nome: 'SLA', valores: l.map((c) => c.slaPct) }, { nome: 'Meta', valores: l.map((c) => c.metaSlaPct) }], unidade: '%' },
          acoes: [abrir(pior.id), ...verObra(pior)],
        };
      }
      if (foco === 'aditivo') {
        const l = r.aditivoAlto;
        if (!l.length) return { texto: `${quem}, nenhum contrato passou de ${GC.contratos.ADITIVO_ALTO_PCT}% em aditivos de valor.`, acoes: [abrir()] };
        return {
          texto: `${quem}, ${plural(l.length, 'contrato está', 'contratos estão')} perto do limite legal de aditivos: ${nomes(l.map((c) => `${c.objeto} (${num(c.aditivoPct)}% de ${c.limiteAditivoPct}%, cabe mais R$ ${num(c.folgaAditivoMi, 2)} mi)`))}. Acima do limite, só com nova licitação.`,
          acoes: [abrir(l[0].id), ...verObra(l[0])],
        };
      }
      if (foco === 'vencimento') {
        const l = r.vence90;
        const obras = r.obrasAlemDaVigencia;
        const tObras = obras.length ? ` ${plural(obras.length, 'obra vai', 'obras vão')} terminar depois do fim da vigência e ${obras.length === 1 ? 'precisa' : 'precisam'} de aditivo de prazo: ${nomes(obras.map((c) => c.objeto))}.` : '';
        if (!l.length) return { texto: `${quem}, nenhum contrato de serviço vence nos próximos 90 dias.${tObras}`, acoes: [abrir()] };
        const sem = l.filter((c) => c.pedeEncaminhamento);
        return {
          texto: `${quem}, ${plural(l.length, 'contrato vence', 'contratos vencem')} nos próximos 90 dias: ${nomes(l.map((c) => `${c.objeto} em ${dataBr(c.fimVigencia)} (${plural(c.diasParaVencer, 'dia', 'dias')})`))}. ${sem.length ? `${sem.length === l.length ? 'Nenhum tem' : `${plural(sem.length, 'ainda não tem', 'ainda não têm')}`} decisão sobre prorrogar ou licitar${sem.length === l.length ? '' : `: ${nomes(sem.map((c) => c.objeto))}`}.` : 'Todos já têm decisão.'}${tObras}${r.maisUrgente ? ` O mais urgente: ${r.maisUrgente.objeto}. ${r.maisUrgente.porque}` : ''}`,
          grafico: { tipo: 'barra', titulo: 'Dias até o fim da vigência', rotulos: l.map((c) => c.objeto), series: [{ nome: 'Dias', valores: l.map((c) => c.diasParaVencer) }], unidade: 'dias' },
          acoes: [abrir(r.maisUrgente ? r.maisUrgente.id : null)],
        };
      }
      const top = r.maisUrgente;
      return {
        texto: `${quem}, são ${plural(r.vigentes, 'contrato vigente', 'contratos vigentes')} (R$ ${num(r.valorMi)} mi). ${plural(r.vence90.length, 'vence', 'vencem')} em 90 dias, ${plural(r.foraSla.length, 'está', 'estão')} fora do SLA e ${plural(r.aditivoAlto.length, 'tem', 'têm')} aditivo acima de ${GC.contratos.ADITIVO_ALTO_PCT}%.${top ? ` O mais urgente é ${linha(top)}: ${top.porque}` : ''}`,
        acoes: [abrir(top ? top.id : null), ...verObra(top)],
      };
    },
    origem: { areas: ['infraestrutura', 'limpeza', 'mobilidade', 'educacao', 'seguranca', 'saude', 'defesa_civil'], fontes: ['compras.contratos', 'compras.aditivos', 'compras.licitacoes', 'fiscalizacao.sla_mensal', 'financas.pagamentos'], consulta: "SELECT c.numero, c.objeto, c.empresa, c.fim_vigencia, s.pct AS sla, s.meta FROM compras.contratos c LEFT JOIN fiscalizacao.sla_mensal s ON s.contrato = c.id AND s.mes = date_trunc('month', current_date) - interval '1 month' WHERE c.situacao = 'vigente' ORDER BY c.fim_vigencia" },
    base: { periodo: 'contratos vigentes', registros: () => GC.contratos.lista().length * 14 },
    alerta: 'contrato.dias_para_vencer <= 60 E contrato.sem_encaminhamento',
  });
})(window.GC = window.GC || {});
