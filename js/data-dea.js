(function (GC) {
  // Despesa de exercícios anteriores (DEA): a despesa de um ano já encerrado que a Prefeitura paga com o orçamento de
  // agora, depois de reconhecer a dívida (Lei 4.320/64, art. 37; elemento de despesa 92).
  // Spec: docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md (fase 1).
  // Aqui: os motivos, as situações e os processos de exemplo da demonstração. O registro (o que muda) é
  // js/dea-registro.js; o efeito no orçamento, GC.orcamento.execucao (deaMi) e GC.orcamento.dea.

  // Motivo de não ter empenhado no ano certo. pedeApuracao: o Tribunal de Contas cobra quem deixou a despesa nascer
  // sem empenho (art. 60 da Lei 4.320); o processo segue, só fica marcado.
  GC.MOTIVOS_DEA = {
    sem_contrato: { nome: 'Serviço feito sem contrato vigente', curto: 'Sem contrato', pedeApuracao: true },
    ordem_sem_dotacao: { nome: 'Feito por ordem do gabinete sem orçamento', curto: 'Ordem sem orçamento', pedeApuracao: true },
    empenho_insuficiente: { nome: 'O empenho do ano não cobriu tudo', curto: 'Empenho curto', pedeApuracao: false },
    documento_depois: { nome: 'A nota ou a fatura chegou depois de 31/12', curto: 'Fatura atrasada', pedeApuracao: false },
    decisao: { nome: 'Decisão judicial ou administrativa', curto: 'Decisão', pedeApuracao: false },
    pessoal_retroativo: { nome: 'Diferença de pessoal de anos anteriores', curto: 'Pessoal', pedeApuracao: false },
  };

  // Situação do processo. A ordem é a do fluxo: a secretaria abre, o controle interno confere, o ordenador da pasta
  // reconhece e o empenho fecha.
  GC.STATUS_DEA = {
    pendente: { nome: 'Esperando conferência', sit: 'atencao', aberto: true },
    devolvido: { nome: 'Devolvido à secretaria', sit: 'atencao', aberto: true },
    conferido: { nome: 'Esperando reconhecimento', sit: 'andando', aberto: true },
    reconhecido: { nome: 'Reconhecido, falta empenhar', sit: 'andando', aberto: true },
    empenhado: { nome: 'Empenhado', sit: 'ok', aberto: false },
    negado: { nome: 'Negado', sit: 'critico', aberto: false },
    cancelado: { nome: 'Cancelado', sit: 'feito', aberto: false },
  };

  // Documentos que o processo precisa antes do parecer favorável.
  GC.DOCUMENTOS_DEA = {
    atesto: 'Atesto de que o serviço foi feito',
    nota: 'Nota fiscal, fatura ou folha de cálculo',
    dotacaoOrigem: 'Declaração de que havia dotação no ano de origem',
  };

  GC.PRESCRICAO_DEA_ANOS = 5; // Decreto 20.910/32: dívida da Fazenda Pública prescreve em 5 anos

  // Processos de exemplo do ano (só no navegador, gravados na primeira vez, como os remanejamentos de exemplo).
  // Datas escritas contra "hoje" = 05/11/2026 (GC.relogio.data); valores em R$ mi da cidade média, escalados pela
  // população. A ordem do gabinete de dez/2025 é o caso que o cliente pediu (01/12): o prefeito mandou consertar, a
  // Mobilidade fez sem dotação e a conta virou dívida do ano seguinte.
  GC.exemplosDEA = function () {
    const dia = (iso, h = 10) => new Date(`${GC.relogio.data(iso)}T${String(h).padStart(2, '0')}:00:00`).getTime();
    const ano = (iso) => GC.relogio.data(`${iso}-01`).slice(0, 7); // competência aaaa-mm, pelo relógio
    const k = ((GC.cidade && GC.cidade.populacao) || 250000) / 250000;
    const v = (n) => Math.max(0.01, Math.round(n * k * 100) / 100);
    const us = (GC.data && GC.data.usuarios) || [];
    const pessoa = (id) => ({ id, nome: (us.find((u) => u.id === id) || { nome: '' }).nome });
    const sec = (a) => pessoa(`u-${a}`);
    const ctl = Object.assign(pessoa('u-controle'), { nome: pessoa('u-controle').nome || 'Controle interno' });
    const docs = (atesto, nota, dotacao, quem, em) => {
      const d = (f) => (f ? { feito: true, quem: quem.nome, em } : { feito: false });
      return { atesto: d(atesto), nota: d(nota), dotacaoOrigem: d(dotacao) };
    };
    const h = (t, quem, texto) => ({ t, quem, texto });
    return [
      {
        id: 'dea-1', credor: 'GovTech Brasil', competencia: ano('2025-12'), valorMi: v(0.42), area: 'administracao', programa: 'administracao',
        contratoId: 'ct-ti', origem: { tipo: 'contrato' }, motivo: 'documento_depois',
        descricao: 'Fatura de dezembro do suporte de TI, entregue em 14 de janeiro, depois do fechamento do ano.',
        documentos: docs(true, true, true, sec('administracao'), dia('2026-02-10')),
        status: 'empenhado', abertoPor: sec('administracao'), abertoEm: dia('2026-02-10'),
        parecer: { sentido: 'favoravel', quem: ctl.id, quemNome: ctl.nome, em: dia('2026-02-20'), nota: 'Serviço atestado pelo fiscal; havia saldo no empenho de 2025, cancelado no fechamento.' },
        reconhecidoPor: pessoa('u-gabinete'), reconhecidoEm: dia('2026-03-02'), valorReconhecidoMi: v(0.42), empenhadoEm: dia('2026-03-05'),
        historico: [h(dia('2026-02-10'), 'Secretaria de Administração', 'Abriu o processo'), h(dia('2026-02-20'), ctl.nome, 'Parecer favorável'), h(dia('2026-03-02'), pessoa('u-gabinete').nome, 'Reconheceu a dívida'), h(dia('2026-03-05'), 'Contabilidade', 'Empenhou')],
      },
      {
        id: 'dea-2', credor: 'Luz da Cidade S.A.', competencia: ano('2025-12'), valorMi: v(0.31), area: 'infraestrutura', programa: 'infra-iluminacao',
        contratoId: 'ct-luz', origem: { tipo: 'contrato' }, motivo: 'empenho_insuficiente',
        descricao: 'Manutenção de dezembro acima do empenho estimado: 1.900 pontos novos nos loteamentos.',
        documentos: docs(true, true, true, sec('infraestrutura'), dia('2026-01-28')),
        status: 'empenhado', abertoPor: sec('infraestrutura'), abertoEm: dia('2026-01-28'),
        parecer: { sentido: 'favoravel', quem: ctl.id, quemNome: ctl.nome, em: dia('2026-02-06'), nota: 'Medição conferida com o SLA de dezembro.' },
        reconhecidoPor: sec('infraestrutura'), reconhecidoEm: dia('2026-02-12'), valorReconhecidoMi: v(0.31), empenhadoEm: dia('2026-02-13'),
        historico: [h(dia('2026-01-28'), sec('infraestrutura').nome, 'Abriu o processo'), h(dia('2026-02-06'), ctl.nome, 'Parecer favorável'), h(dia('2026-02-12'), sec('infraestrutura').nome, 'Reconheceu a dívida'), h(dia('2026-02-13'), 'Contabilidade', 'Empenhou')],
      },
      {
        id: 'dea-3', credor: 'Servidores da Educação (214)', competencia: ano('2024-07'), valorMi: v(1.36), area: 'educacao', programa: 'edu-fundamental',
        origem: { tipo: 'avulsa' }, motivo: 'pessoal_retroativo',
        descricao: 'Progressão por titulação de 2024 que entrou na folha só em 2026, com a diferença de julho a dezembro de 2024.',
        documentos: docs(true, true, true, sec('educacao'), dia('2026-09-15')),
        status: 'reconhecido', abertoPor: sec('educacao'), abertoEm: dia('2026-09-15'),
        parecer: { sentido: 'favoravel', quem: ctl.id, quemNome: ctl.nome, em: dia('2026-10-08'), nota: 'Cálculo conferido pelo RH; a progressão foi concedida em 2024.' },
        reconhecidoPor: sec('educacao'), reconhecidoEm: dia('2026-10-21'), valorReconhecidoMi: v(1.36),
        historico: [h(dia('2026-09-15'), sec('educacao').nome, 'Abriu o processo'), h(dia('2026-10-08'), ctl.nome, 'Parecer favorável'), h(dia('2026-10-21'), sec('educacao').nome, 'Reconheceu a dívida')],
      },
      {
        id: 'dea-4', credor: 'Sabor da Terra Alimentos', competencia: ano('2025-04'), valorMi: v(0.58), area: 'educacao', programa: 'edu-merenda',
        origem: { tipo: 'avulsa' }, motivo: 'sem_contrato',
        descricao: 'Merenda de abril e maio de 2025, entregue pela empresa antiga depois que o contrato dela venceu e antes de o novo (Nutrir Alimentos) começar.',
        documentos: docs(true, true, false, sec('educacao'), dia('2026-10-30')),
        status: 'pendente', abertoPor: sec('educacao'), abertoEm: dia('2026-10-30'),
        historico: [h(dia('2026-10-30'), sec('educacao').nome, 'Abriu o processo')],
      },
      {
        id: 'dea-5', credor: 'Pavimenta Serra Ltda.', competencia: ano('2025-12'), valorMi: v(0.86), area: 'mobilidade', programa: 'mob-vias',
        origem: { tipo: 'ordem', ref: { tipo: 'ocorrencia', id: null }, ordemDe: 'u-prefeita', ordemEm: new Date(`${ano('2025-12')}-04T10:00:00`).getTime() }, motivo: 'ordem_sem_dotacao',
        descricao: 'Recapeamento emergencial no Alto da Serra que o gabinete mandou fazer depois das chuvas de dezembro de 2025. Pavimentação e ciclovias não tinha disponível e ninguém pediu remanejamento.',
        documentos: docs(true, true, true, sec('mobilidade'), dia('2026-10-14')),
        status: 'conferido', abertoPor: sec('mobilidade'), abertoEm: dia('2026-10-14'),
        parecer: { sentido: 'favoravel', quem: ctl.id, quemNome: ctl.nome, em: dia('2026-11-03'), nota: 'Serviço atestado e medido. Fica a recomendação de apuração: a ordem saiu sem dotação.' },
        historico: [h(dia('2026-10-14'), sec('mobilidade').nome, 'Abriu o processo'), h(dia('2026-11-03'), ctl.nome, 'Parecer favorável, com recomendação de apuração')],
      },
      {
        id: 'dea-6', credor: 'Clínica Santa Rita', competencia: ano('2020-06'), valorMi: v(0.12), area: 'saude', programa: 'sau-hospitalar',
        origem: { tipo: 'avulsa' }, motivo: 'documento_depois',
        descricao: 'Plantões de junho de 2020 cobrados só em 2026.',
        documentos: docs(false, true, false, sec('saude'), dia('2026-06-02')),
        status: 'negado', abertoPor: sec('saude'), abertoEm: dia('2026-06-02'),
        negadoPor: ctl, negadoEm: dia('2026-06-09'), justificativa: 'Prescrita: a competência tem mais de 5 anos.',
        historico: [h(dia('2026-06-02'), sec('saude').nome, 'Abriu o processo'), h(dia('2026-06-09'), ctl.nome, 'Negou: prescrita')],
      },
    ];
  };
})(window.GC = window.GC || {});
