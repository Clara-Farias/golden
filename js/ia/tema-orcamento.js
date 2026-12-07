(function (GC) {
  // Tema da Maia (IA roteirizada): orçamento (js/data-orcamento.js). "Como está a execução do orçamento?", "vamos
  // cumprir os pisos?", "a arrecadação está na meta?". Lê sempre GC.orcamento, o mesmo da tela #/orcamento, da página
  // da secretaria e do widget. O setor nunca sai da própria pasta (e só vê o piso dela, quando for Saúde ou Educação).
  const { plural, nomes } = GC.iaUtil;

  const num = (n, c = 1) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: c });
  const mi = (n) => `R$ ${num(n)} mi`;
  const abrir = (rota = {}) => ({ rotulo: '🏦 Abrir o orçamento', tipo: 'abrirTela', payload: { rota: Object.assign({ tela: 'orcamento' }, rota) } });
  const SIT = { cumpre: 'cumpre', apertado: 'cumpre, mas apertado', nao_cumpre: 'não cumpre', alerta: 'acima do limite de alerta', prudencial: 'acima do limite prudencial' };

  // Frase de um limite: "Educação: 23,8% aplicados até outubro, projeção de 25,4% (mínimo 25%): cumpre, mas apertado."
  function fraseLimite(l, meses) {
    if (l.id === 'pessoal') return `Despesa com pessoal: ${num(l.aplicadoPct)}% da receita corrente líquida (alerta em ${num(l.alertaPct)}%, prudencial em ${num(l.prudencialPct)}%, máximo ${l.maximoPct}%): ${SIT[l.situacao]}.`;
    const dif = l.projetadoPct - l.minimoPct;
    return `${l.nome}: ${num(l.aplicadoPct)}% aplicados até ${meses}, projeção de ${num(l.projetadoPct)}% no ano (mínimo ${l.minimoPct}%), ${num(Math.abs(dif))} ${Math.abs(dif) < 2 ? 'ponto' : 'pontos'} ${dif >= 0 ? 'acima' : 'abaixo'} do mínimo: ${SIT[l.situacao]}.`;
  }

  GC.temasIA.push({
    ordem: 157, // empate de palavras-chave: vence o menor (entre economia, 155, e desempenho, 160)
    id: 'orcamento',
    chaves: [
      { termo: 'orcament', peso: 3 }, { termo: 'empenh', peso: 3 }, { termo: 'liquidad', peso: 3 }, { termo: 'remanej', peso: 4 },
      { termo: 'piso', peso: 4 }, { termo: 'minimo constitucional', peso: 4 }, { termo: 'lrf', peso: 4, inteira: true }, { termo: 'responsabilidade fiscal', peso: 4 },
      { termo: 'despesa com pessoal', peso: 4 }, { termo: 'folha de pagamento', peso: 3 }, { termo: 'arrecada', peso: 3 }, { termo: 'dotac', peso: 3 },
      { termo: 'receita', peso: 1 }, { termo: 'execucao', peso: 1 }, { termo: 'verba', peso: 2 }, { termo: 'dinheiro', peso: 1 },
      // Recursos de fora do tesouro (melhorias de 23/11, fase 1).
      { termo: 'devolv', peso: 3 }, { termo: 'devoluc', peso: 3 }, { termo: 'convenio', peso: 4 }, { termo: 'emenda', peso: 3 },
      { termo: 'recurso federa', peso: 4 }, { termo: 'recursos federa', peso: 4 }, { termo: 'recurso de fora', peso: 4 }, { termo: 'recursos de fora', peso: 4 },
      { termo: 'fundo a fundo', peso: 4 }, { termo: 'transferencia volunt', peso: 4 },
    ],
    nome: 'Orçamento',
    assunto: 'do orçamento (execução, limites legais, arrecadação e recursos de fora)',
    exemplo: 'Como está a execução do orçamento?',
    disponivel: () => !!(GC.orcamento && GC.orcamento.execucao),
    responder(ctx = {}, q = '') {
      const pasta = ctx.areasPerfil && ctx.areasPerfil.length ? ctx.areasPerfil[0] : null;
      const fala = (t) => q.includes(t);
      const meses = (GC.relogio && GC.relogio.meses ? GC.relogio.meses(1)[0] : 'o último mês').replace(/^./, (c) => c);
      const MESES_LONGOS = { jan: 'janeiro', fev: 'fevereiro', mar: 'março', abr: 'abril', mai: 'maio', jun: 'junho', jul: 'julho', ago: 'agosto', set: 'setembro', out: 'outubro', nov: 'novembro', dez: 'dezembro' };
      const ateMes = MESES_LONGOS[meses] || meses;

      // Recursos de fora do tesouro: o que pode voltar a quem mandou (GC.orcamento.recursos, o mesmo da tela).
      if (fala('devol') || fala('convenio') || fala('emenda') || fala('federa') || fala('recurso de fora') || fala('recursos de fora') || fala('fundo a fundo') || fala('transferencia volunt')) {
        const rr = GC.orcamento.resumoRecursos(pasta ? { area: pasta } : {});
        if (!rr.total) return { texto: `${pasta ? 'Sua pasta' : 'A prefeitura'} não tem recurso de fora com prazo para gastar agora.`, acoes: [abrir(pasta ? { area: pasta } : {})] };
        const data = (iso) => iso.split('-').reverse().join('/');
        const risco = rr.emRisco;
        const tRisco = risco.length
          ? `${plural(risco.length, 'pode voltar', 'podem voltar')} a quem mandou se não andar${risco.length === 1 ? '' : 'em'} até o prazo, ${mi(rr.emRiscoMi)} no total: ${nomes(risco.map((r) => `${r.nome} (${r.executadoPct}% executado, prazo em ${data(r.prazoExecucao)})`))}.`
          : 'Nenhum está em risco de devolução.';
        return {
          texto: `${pasta ? 'Na sua pasta' : 'Na prefeitura'}, ${plural(rr.total, 'recurso de fora soma', 'recursos de fora somam')} ${mi(rr.valorMi)} (${mi(rr.executadoMi)} executados). ${tRisco}${rr.atencao.length ? ` Em atenção: ${nomes(rr.atencao.map((r) => r.nome))}.` : ''} Recurso vinculado não entra na base dos pisos da Saúde e da Educação.`,
          grafico: { tipo: 'barra', titulo: 'Recursos de fora: executado e dias até o prazo', rotulos: rr.lista.map((r) => r.nome), series: [{ nome: '% executado', valores: rr.lista.map((r) => r.executadoPct) }], unidade: '%' },
          acoes: [
            ...(risco[0] ? [{ rotulo: `📝 Ofício: ${risco[0].nome}`, tipo: 'perguntar', payload: { texto: `Escreva o ofício pedindo a prorrogação do recurso ${risco[0].nome}` } }] : []),
            abrir(pasta ? { area: pasta } : {}),
          ],
        };
      }
      // Limites legais (pisos e LRF).
      if (fala('piso') || fala('lrf') || fala('responsabilidade fiscal') || fala('pessoal') || fala('minimo') || fala('limite') || fala('cumprir')) {
        const todos = GC.orcamento.limites();
        const ls = pasta ? todos.filter((l) => l.area === pasta) : todos;
        if (!ls.length) {
          const ex = GC.orcamento.execucao({ area: pasta });
          return { texto: `Os limites legais de gasto mínimo valem para a Saúde e a Educação, e o de pessoal é da prefeitura inteira. Na sua pasta, a execução está em ${num(ex.cidade.liquidadoPct)}% liquidado, com ${mi(ex.cidade.disponivelMi)} ainda disponíveis para empenhar.`, acoes: [abrir({ area: pasta })] };
        }
        const apertados = ls.filter((l) => l.situacao !== 'cumpre');
        return {
          texto: `${ls.map((l) => fraseLimite(l, ateMes)).join(' ')}${apertados.length ? ` Pede atenção: ${nomes(apertados.map((l) => l.nome.toLowerCase()))}.` : ''}`,
          grafico: { tipo: 'barra', titulo: 'Limites legais: aplicado e projeção', rotulos: ls.map((l) => l.nome), series: [{ nome: 'Aplicado', valores: ls.map((l) => l.aplicadoPct) }, { nome: 'Projeção', valores: ls.map((l) => l.projetadoPct) }, { nome: 'Limite', valores: ls.map((l) => l.minimoPct || l.maximoPct) }], unidade: '%' },
          acoes: [abrir(pasta ? { area: pasta } : {})],
        };
      }

      // Arrecadação (só a visão da cidade: é receita da prefeitura inteira).
      if (!pasta && (fala('arrecad') || fala('receita') || fala('iptu') || fala('iss'))) {
        const r = GC.orcamento.receitas();
        const abaixo = [...r.proprias, ...r.transferencias].filter((t) => t.abaixo);
        return {
          texto: `Até ${ateMes}, entraram ${mi(r.realizadoMi)} de ${mi(r.previstoMi)} previstos no ano (${num(r.realizadoPct)}%): ${mi(r.propriasRealizadoMi)} de receitas próprias e ${mi(r.transferenciasRealizadoMi)} de transferências.${abaixo.length ? ` Abaixo do esperado até ${ateMes} (cerca de ${r.esperadoPct}% do ano): ${nomes(abaixo.map((t) => `${t.nome} (${num(t.pct)}%)`))}.` : ''} A inadimplência do IPTU está em ${num(r.inadimplenciaIptuPct)}%.`,
          grafico: { tipo: 'barra', titulo: 'Receitas no ano contra o previsto', rotulos: [...r.proprias, ...r.transferencias].map((t) => t.nome), series: [{ nome: '% do previsto', valores: [...r.proprias, ...r.transferencias].map((t) => t.pct) }], unidade: '%' },
          acoes: [abrir()],
        };
      }

      // Execução (com remanejamento: onde ainda há dotação disponível).
      const ex = GC.orcamento.execucao(pasta ? { area: pasta } : {});
      const c = ex.cidade;
      if (fala('remanej') || fala('disponivel') || fala('sobra')) {
        const progs = ex.programas.slice().sort((a, b) => b.sobraMi - a.sobraMi).filter((p) => p.sobraMi > 0).slice(0, 4);
        return {
          texto: `${pasta ? 'Na sua pasta' : 'Na prefeitura'}, ${mi(c.disponivelMi)} ainda não foram empenhados. No ritmo de hoje, sobram ${mi(c.sobraMi)} até dezembro${progs.length ? `, a maior parte em ${nomes(progs.map((p) => `${p.nome} (${mi(p.sobraMi)})`))}` : ''}. O pedido de remanejamento passa pela conferência de um gestor e pela decisão do prefeito.`,
          acoes: [abrir(pasta ? { area: pasta } : {})],
        };
      }
      const atrasadas = ex.areas.filter((a) => a.atrasada && !a.reserva);
      const progAtrasados = pasta ? ex.programas.filter((p) => p.atrasada) : [];
      const quem = pasta ? `Na ${(GC.data.areas.find((a) => a.id === pasta) || { secretaria: { nome: pasta } }).secretaria.nome}` : 'Na prefeitura';
      return {
        texto: `${quem}, dos ${mi(c.dotacaoAtualMi)} previstos no ano, ${num(c.empenhadoPct)}% já foram empenhados, ${num(c.liquidadoPct)}% liquidados e ${num(c.pagoPct)}% pagos (o esperado até ${ateMes} era ${ex.esperadoPct}%). No ritmo dos últimos três meses, o ano fecha com ${num(c.fimDoAnoPct)}% liquidado e ${mi(c.sobraMi)} sem uso.${atrasadas.length && !pasta ? ` Pagamento atrasado (mais de 15 pontos abaixo do esperado): ${nomes(atrasadas.map((a) => `${a.nome} (${num(a.pagoPct)}% pago)`))}.` : ''}${progAtrasados.length ? ` Programas com pagamento atrasado: ${nomes(progAtrasados.map((p) => `${p.nome} (${num(p.pagoPct)}%)`))}.` : ''}`,
        grafico: pasta
          ? { tipo: 'barra', titulo: 'Execução por programa', rotulos: ex.programas.map((p) => p.nome), series: [{ nome: 'Empenhado', valores: ex.programas.map((p) => p.empenhadoPct) }, { nome: 'Liquidado', valores: ex.programas.map((p) => p.liquidadoPct) }, { nome: 'Pago', valores: ex.programas.map((p) => p.pagoPct) }], unidade: '%' }
          : { tipo: 'barra', titulo: 'Execução por secretaria', rotulos: ex.areas.filter((a) => a.pasta).map((a) => a.nome), series: [{ nome: 'Empenhado', valores: ex.areas.filter((a) => a.pasta).map((a) => a.empenhadoPct) }, { nome: 'Liquidado', valores: ex.areas.filter((a) => a.pasta).map((a) => a.liquidadoPct) }, { nome: 'Pago', valores: ex.areas.filter((a) => a.pasta).map((a) => a.pagoPct) }], unidade: '%' },
        acoes: [abrir(pasta ? { area: pasta } : {})],
      };
    },
    origem: { areas: ['saude', 'educacao', 'infraestrutura', 'seguranca', 'mobilidade', 'limpeza', 'defesa_civil'], fontes: ['contabilidade.execucao_despesa', 'contabilidade.receitas', 'contabilidade.convenios', 'siope.mde', 'siops.asps'], consulta: "SELECT unidade, programa, SUM(dotacao_atual) AS dotacao, SUM(empenhado) AS empenhado, SUM(liquidado) AS liquidado, SUM(pago) AS pago FROM contabilidade.execucao_despesa WHERE exercicio = extract(year FROM current_date) GROUP BY unidade, programa" },
    base: { periodo: 'exercício corrente', registros: () => GC.orcamento.execucao().programas.length * 120 },
    alerta: 'orcamento.esperado_pct - orcamento.pago_pct > 15',
  });
})(window.GC = window.GC || {});
