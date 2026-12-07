(function (GC) {
  // Tema da Maia (IA roteirizada): despesa de exercícios anteriores (DEA). "Quanto pagamos de anos anteriores?", "o que
  // pode virar DEA este ano?", "quais dívidas pedem apuração?". Lê GC.orcamento.dea, a mesma conta da tela #/orcamento,
  // do relatório, do widget e do sinal. O setor nunca sai da própria pasta. O termo de reconhecimento vem de
  // GC.iaRascunho.termoReconhecimento (js/ia/rascunhos.js), pelo pedido "escreva o termo de reconhecimento da dívida…".
  // Spec: docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md (fase 3).
  const { plural, nomes } = GC.iaUtil;
  const num = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 2 : 1 });
  const mi = (n) => `R$ ${num(n)} mi`;
  const abrir = (rota = {}) => ({ rotulo: '🧾 Abrir exercícios anteriores', tipo: 'abrirTela', payload: { rota: Object.assign({ tela: 'orcamento', dea: true }, rota) } });
  const nomeArea = (a) => (a === 'administracao' ? 'Administração' : ((GC.data.areas || []).find((x) => x.id === a) || { nome: a }).nome);

  GC.temasIA.push({
    ordem: 158, // entre o orçamento (157) e o desempenho (160): "dívida de anos anteriores" vence a execução
    id: 'dea',
    chaves: [
      { termo: 'exercicios anteriores', peso: 8 }, { termo: 'exercicio anterior', peso: 8 }, { termo: 'dea', peso: 8, inteira: true },
      { termo: 'anos anteriores', peso: 6 }, { termo: 'ano passado', peso: 1 }, { termo: 'reconhecimento de divida', peso: 8 },
      { termo: 'virar divida', peso: 8 }, { termo: 'vira divida', peso: 8 }, { termo: 'divida', peso: 3 }, { termo: 'sem empenho', peso: 5 },
      { termo: 'apurac', peso: 3 },
    ],
    nome: 'Exercícios anteriores',
    assunto: 'da despesa de exercícios anteriores (dívida de anos que fecharam e o que pode virar dívida até 31/12)',
    exemplo: 'O que pode virar dívida de exercícios anteriores este ano?',
    disponivel: () => !!(GC.orcamento && GC.orcamento.dea),
    periodos: ['ano'], // "este ano" é o exercício corrente: o quadro já é o do ano
    responder(ctx = {}, q = '') {
      const pasta = ctx.areasPerfil && ctx.areasPerfil.length ? ctx.areasPerfil[0] : null;
      const d = GC.orcamento.dea(pasta ? { area: pasta } : {});
      const r = d.risco;
      const quem = pasta ? `Na ${nomeArea(pasta)}` : 'Na prefeitura';
      const ano = GC.relogio ? GC.relogio.hoje.slice(0, 4) : '';
      const riscos = [
        ...r.contratos.map((c) => ({ nome: c.objeto, valor: c.riscoDea.valorMi, porque: c.tipo === 'obra' ? 'obra além da vigência sem aditivo' : 'contrato sem cobertura' })),
        ...r.ordens.map((o) => ({ nome: o.texto, valor: o.valorMi, porque: o.semOrcamento ? 'ordem sem orçamento' : 'ordem sem empenho' })),
      ].sort((a, b) => b.valor - a.valor);
      const tRisco = r.riscoMi
        ? `Pode virar dívida do ano que vem, se ninguém agir até 31/12: ${mi(r.riscoMi)}, ${nomes(riscos.slice(0, 3).map((x) => `${x.nome} (${mi(x.valor)}, ${x.porque})`))}${riscos.length > 3 ? ` e mais ${riscos.length - 3}` : ''}.`
        : 'Nada pode virar dívida do ano que vem: contratos e ordens estão cobertos até 31/12.';
      const tAno = d.totalMi
        ? `O orçamento de ${ano} já paga ${mi(d.totalMi)} de anos que fecharam (${String(d.pctDaDotacao).replace('.', ',')}% da dotação)${!pasta && d.porPasta.length ? `, a maior parte em ${nomes(d.porPasta.slice(0, 2).map((x) => `${nomeArea(x.id)} (${mi(x.mi)})`))}` : ''}.`
        : `Nenhuma dívida de anos anteriores pesa no orçamento de ${ano}.`;
      const apura = d.pedeApuracao.length ? ` ${plural(d.pedeApuracao.length, 'processo pede', 'processos pedem')} apuração: serviço feito sem contrato ou por ordem sem orçamento.` : '';
      const espera = d.abertos.find((p) => p.status === 'conferido');
      // Pergunta sobre o que vira dívida: o risco primeiro; sobre o que já se paga: o ano primeiro.
      const primeiroRisco = /vira|virar|pode|risco|31\/12|fim do ano|sem empenho/.test(q);
      return {
        texto: `${quem}, ${primeiroRisco ? `${tRisco.charAt(0).toLowerCase()}${tRisco.slice(1)} ${tAno}` : `${tAno.charAt(0).toLowerCase()}${tAno.slice(1)} ${tRisco}`}${apura}`,
        grafico: riscos.length ? { tipo: 'barra', titulo: 'Pode virar dívida até 31/12', rotulos: riscos.slice(0, 6).map((x) => x.nome), series: [{ nome: 'R$ mi', valores: riscos.slice(0, 6).map((x) => x.valor) }], unidade: 'R$ mi' } : undefined,
        acoes: [
          ...(espera ? [{ rotulo: `📝 Termo de reconhecimento: ${espera.credor}`, tipo: 'perguntar', payload: { texto: `Escreva o termo de reconhecimento da dívida de ${espera.credor}` } }] : []),
          abrir(pasta ? { area: pasta } : {}),
        ],
      };
    },
    origem: { areas: ['saude', 'educacao', 'infraestrutura', 'seguranca', 'mobilidade', 'limpeza', 'defesa_civil'], fontes: ['contabilidade.execucao_despesa', 'compras.contratos'], consulta: "SELECT credor, competencia, valor, motivo, situacao FROM contabilidade.dea WHERE exercicio_pagamento = extract(year FROM current_date)" },
    base: { periodo: 'exercício corrente', registros: () => (GC.registroDEA ? GC.registroDEA.lista().length : 0) + (GC.contratos ? GC.contratos.lista().length : 0) },
    alerta: 'contrato.risco_dea > 0',
  });
})(window.GC = window.GC || {});
