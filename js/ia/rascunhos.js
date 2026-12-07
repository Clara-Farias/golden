(function (GC) {
  // Rascunhos da Maia (spec 2026-11-12, Maia v2, fase 4): ofício de cobrança, comunicado à população, nota à imprensa
  // e resposta ao cidadão, montados com os dados do painel. Só texto (puro, testável em Node); o motor
  // (js/ia-roteiro.js) escolhe a secretaria e o bairro, e o chat mostra o rascunho editável.
  // Tom (identidade-visual/tom-de-voz.md): número primeiro, sem juridiquês ("outrossim", "no tocante a"), sem emoji.
  const nomeCidade = () => (GC.cidade && GC.cidade.nome) || 'Vila Dourada';
  const agora = () => new Date(GC.agora ? GC.agora() : Date.now());
  const bairroNome = (id) => ((GC.data.bairros || []).find((b) => b.id === id) || {}).nome || '';
  const areaDe = (id) => (GC.data.areas || []).find((a) => a.id === id);
  const plural = (n, um, varios) => `${n} ${Number(n) === 1 ? um : varios}`;
  const lista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] || '');
  const semAcento = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '');
  const dataPorExtenso = () => agora().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

  // "40 min", "3 h", "2 dias e 4 h".
  function tempo(min) {
    const m = Math.max(0, Math.round(min));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} h`;
    const d = Math.floor(h / 24);
    const r = h % 24;
    return `${plural(d, 'dia', 'dias')}${r ? ` e ${r} h` : ''}`;
  }

  const SEV = { critica: 0, alta: 1, media: 2, baixa: 3 };
  const estourada = (o) => (GC.estourada ? GC.estourada(o) : false);
  const idade = (o) => (GC.idadeMin ? GC.idadeMin(o) : o.abertaHaMin || 0);
  const restante = (o) => (GC.prazoRestanteMin ? GC.prazoRestanteMin(o) : 0);
  // Ocorrências em aberto do recorte, estouradas primeiro e depois pela gravidade.
  function emAberto(ocorrencias, areaId, bairros) {
    return (ocorrencias || []).filter((o) => o.status !== 'resolvida' && (!areaId || o.area === areaId) && (!bairros || !bairros.length || bairros.includes(o.bairroId)))
      .sort((a, b) => (estourada(b) - estourada(a)) || (SEV[a.severidade] - SEV[b.severidade]) || (idade(b) - idade(a)));
  }

  // O que dizer à população em cada área (direto: orientação de segurança é a exceção do "a Maia sugere").
  const ORIENTACAO = {
    defesa_civil: ['Evite a região e não atravesse ruas alagadas.', 'Evite a regiao e nao atravesse ruas alagadas.'],
    infraestrutura: ['Não se aproxime de fios caídos e deixe os aparelhos fora da tomada até a energia voltar.', 'Nao se aproxime de fios caidos.'],
    saude: ['Em caso de urgência, procure a UPA mais próxima; para consultas, prefira a UBS do seu bairro.', 'Urgencia: procure a UPA.'],
    seguranca: ['Em caso de emergência, ligue 190.', 'Emergencia: ligue 190.'],
    mobilidade: ['Se puder, evite a região e use rotas alternativas.', 'Evite a regiao se puder.'],
    limpeza: ['Mantenha o lixo dentro de casa até a nova passagem do caminhão.', 'Guarde o lixo ate a nova coleta.'],
    educacao: ['Os responsáveis devem acompanhar os avisos da escola.', 'Acompanhe os avisos da escola.'],
  };
  const EMERGENCIAS = 'Emergências: Defesa Civil 199 · Bombeiros 193 · SAMU 192.';
  // SMS cabe em 160 caracteres, sem acento (alfabeto GSM): as partes entram enquanto couberem.
  function caberSms(partes) {
    let s = '';
    for (const p of partes.map(semAcento)) {
      const c = s ? `${s} ${p}` : p;
      if (c.length > 160) break;
      s = c;
    }
    return s.slice(0, 160);
  }

  // ", todas com o prazo estourado", ", 3 delas com o prazo estourado", ", todas ainda dentro do prazo".
  function prazoTexto(total, estouradas) {
    if (!estouradas) return total === 1 ? ', ainda dentro do prazo' : ', todas ainda dentro do prazo';
    if (estouradas === total) return total === 1 ? ', fora do prazo' : ', todas fora do prazo';
    return estouradas === 1 ? ', uma delas fora do prazo' : `, ${estouradas} delas fora do prazo`;
  }

  // ---- ofício de cobrança à secretaria ----
  function oficio({ areaId, bairros = [], ocorrencias, recorte = {} }) {
    const a = areaDe(areaId);
    if (!a) return null;
    const sec = a.secretaria.nome;
    let abertas = emAberto(ocorrencias, areaId, bairros);
    if (recorte.severidade) abertas = abertas.filter((o) => o.severidade === recorte.severidade);
    const estouradas = abertas.filter(estourada);
    const itens = (estouradas.length ? estouradas : abertas).slice(0, 8);
    const onde = bairros.length ? ` no bairro ${lista(bairros.map(bairroNome))}` : '';
    const d = (GC.data.desempenho30d || {})[areaId];
    const linhas = itens.map((o, i) => `${i + 1}. ${o.titulo} (${bairroNome(o.bairroId)}) · aberta há ${tempo(idade(o))}${estourada(o) ? ` · fora do prazo há ${tempo(-restante(o))}` : ` · faltam ${tempo(restante(o))} para o prazo`}`);
    const situacao = abertas.length
      ? `O painel da Prefeitura registra ${plural(abertas.length, 'ocorrência', 'ocorrências')} da ${sec} em aberto${onde}${prazoTexto(abertas.length, estouradas.length)}:`
      : `O painel da Prefeitura não registra ocorrências da ${sec} em aberto${onde} neste momento.`;
    const desempenho = d ? `Nos últimos 30 dias, a secretaria resolveu ${d.noPrazoPct}% das ocorrências no prazo${d.anterior ? ` (no mês anterior, ${d.anterior.noPrazoPct}%)` : ''}, com tempo médio de ${String(d.tempoMedioH).replace('.', ',')} h.` : '';
    const pedido = itens.length
      ? 'Solicito o envio, em até 48 horas, de um plano com a equipe designada e a previsão de conclusão de cada item acima.'
      : 'Solicito o envio, em até 48 horas, de um plano para recuperar o cumprimento dos prazos.';
    const texto = [
      `Ofício nº ____/${agora().getFullYear()} · Gabinete do Prefeito`,
      `${nomeCidade()}, ${dataPorExtenso()}.`,
      '',
      `Ao(À) titular da ${sec}`,
      '',
      `Assunto: providências para ocorrências ${estouradas.length ? 'fora do prazo' : 'em aberto'}${onde}`,
      '',
      'Senhor(a) Secretário(a),',
      '',
      situacao,
      ...(linhas.length ? ['', ...linhas] : []),
      ...(abertas.length > itens.length ? [`(e mais ${plural(abertas.length - itens.length, 'ocorrência', 'ocorrências')} no painel)`] : []),
      '',
      ...(desempenho ? [desempenho, ''] : []),
      pedido,
      '',
      'Atenciosamente,',
      '',
      'Gabinete do Prefeito',
      `Prefeitura Municipal de ${nomeCidade()}`,
    ].join('\n');
    return {
      tipo: 'oficio',
      titulo: `Ofício de cobrança · ${sec}`,
      texto,
      resumo: itens.length ? `com ${plural(itens.length, 'ocorrência', 'ocorrências')}${estouradas.length ? ' fora do prazo' : ' em aberto'}` : 'sem ocorrência em aberto, pedindo um plano para os prazos',
      ocorrencias: itens.map((o) => o.id),
    };
  }

  // ---- comunicado à população: a ocorrência mais grave do recorte ----
  function comunicado({ areaId, bairros = [], ocorrencias, ocorrencia }) {
    const o = ocorrencia || emAberto(ocorrencias, areaId, bairros)[0];
    if (!o) return null;
    const a = areaDe(o.area);
    const [orienta, orientaCurta] = ORIENTACAO[o.area] || ['Acompanhe os canais oficiais da Prefeitura.', 'Acompanhe os canais oficiais.'];
    const b = bairroNome(o.bairroId);
    const equipe = o.status === 'em_campo' ? `A equipe da ${a.secretaria.nome} já está no local.` : `O caso já está com a ${a.secretaria.nome}.`;
    return {
      tipo: 'comunicado',
      titulo: `Comunicado à população · ${o.titulo}`,
      texto: `A Prefeitura de ${nomeCidade()} informa: ${o.titulo.charAt(0).toLowerCase()}${o.titulo.slice(1)} (${b}). ${equipe} ${orienta} Novas informações serão publicadas nos canais oficiais da Prefeitura. ${EMERGENCIAS}`,
      sms: caberSms([`Prefeitura de ${nomeCidade()}: ${o.titulo} (${b}).`, orientaCurta, 'Emergencia: 199.']),
      resumo: `sobre "${o.titulo}" (${b})`,
      ocorrencias: [o.id],
    };
  }

  // ---- nota à imprensa: os números da área no mês ----
  function nota({ areaId, bairros = [], ocorrencias }) {
    const a = areaDe(areaId);
    if (!a) return null;
    const hist = (GC.data.historico30d || {})[areaId];
    const ant = (GC.data.historicoMesAnterior || {})[areaId];
    const somar = (m) => (bairros.length ? bairros.reduce((s, id) => s + ((m || {})[id] || 0), 0) : Object.values(m || {}).reduce((s, n) => s + n, 0));
    const onde = bairros.length ? ` no bairro ${lista(bairros.map(bairroNome))}` : '';
    const d = (GC.data.desempenho30d || {})[areaId];
    const grave = emAberto(ocorrencias, areaId, bairros)[0];
    const n = hist ? somar(hist) : null;
    const nAnt = ant ? somar(ant) : null;
    const comparacao = n != null && nAnt != null && nAnt ? ` (${n >= nAnt ? '+' : ''}${Math.round(((n - nAnt) / nAnt) * 100)}% em relação ao mês anterior)` : '';
    const partes = [
      n != null ? `Nos últimos 30 dias, a ${a.secretaria.nome} registrou ${plural(n, 'ocorrência', 'ocorrências')}${onde}${comparacao}.` : '',
      d ? `${d.noPrazoPct}% das ocorrências foram resolvidas no prazo, com tempo médio de ${String(d.tempoMedioH).replace('.', ',')} h.` : '',
      grave ? `Neste momento, a secretaria atende ${grave.titulo.charAt(0).toLowerCase()}${grave.titulo.slice(1)} (${bairroNome(grave.bairroId)}).` : '',
      'A Prefeitura acompanha os números em tempo real e divulga novas informações pelos canais oficiais.',
    ].filter(Boolean);
    return {
      tipo: 'nota',
      titulo: `Nota à imprensa · ${a.secretaria.nome}`,
      texto: [`Nota à imprensa · ${a.secretaria.nome}`, '', `A Prefeitura de ${nomeCidade()} informa:`, '', partes.join(' '), '', `Assessoria de Comunicação · Prefeitura de ${nomeCidade()} · ${dataPorExtenso()}`].join('\n'),
      resumo: `com os números da ${a.secretaria.nome}${onde} no mês`,
      ocorrencias: grave ? [grave.id] : [],
    };
  }

  // ---- resposta ao cidadão: o que há em aberto no bairro, naquela área ----
  function resposta({ areaId, bairros = [], ocorrencias }) {
    const a = areaDe(areaId);
    if (!a) return null;
    const b = bairros[0];
    const o = emAberto(ocorrencias, areaId, b ? [b] : [])[0];
    const onde = b ? ` no bairro ${bairroNome(b)}` : '';
    const corpo = o
      ? `O caso "${o.titulo}" (${bairroNome(o.bairroId)}) já está com a ${a.secretaria.nome}${o.status === 'em_campo' ? ', com equipe no local'
        : estourada(o) ? '. O prazo de atendimento já passou, e o Gabinete do Prefeito acompanha o caso' : `, com prazo de atendimento de ${tempo(o.prazoMin || 0)}`}.`
      : `Não há registro em aberto sobre isso${onde} no painel da Prefeitura. Vamos encaminhar sua mensagem à ${a.secretaria.nome} para verificar.`;
    return {
      tipo: 'resposta',
      titulo: `Resposta ao cidadão · ${a.nome}${onde}`,
      texto: `Olá. Recebemos sua mensagem sobre ${a.nome.toLowerCase()}${onde}. ${corpo} Você pode acompanhar pelo Portal do Cidadão. Obrigado por avisar.\n\nPrefeitura de ${nomeCidade()}`,
      resumo: o ? `sobre "${o.titulo}"` : `sobre ${a.nome.toLowerCase()}${onde}`,
      ocorrencias: o ? [o.id] : [],
    };
  }

  // ---- ofício ao órgão (recurso de fora em risco) e memorando à secretaria (contrato sem substituto a tempo) ----
  // Melhorias de 23/11, fase 1. Os números vêm de GC.orcamento.recursos e GC.contratos (os mesmos da tela); o que o
  // painel não sabe (o novo prazo, o destinatário, os anexos) vem marcado "[Confirmar: …]" e listado em `confirmar`.
  const dataBr = (iso) => iso.split('-').reverse().join('/');
  const num = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const mi = (n) => `R$ ${num(n)} milhões`;
  const marcados = (texto) => [...new Set((texto.match(/\[Confirmar: [^\]]+\]/g) || []).map((x) => x.slice(12, -1)))];
  const assinatura = () => ['Atenciosamente,', '', '[Confirmar: nome de quem assina]', 'Gabinete do Prefeito', `Prefeitura Municipal de ${nomeCidade()}`];

  function oficioRecurso(r) {
    if (!r) return null;
    const lic = GC.licitacoes ? GC.licitacoes.lista().find((l) => l.recursoId === r.id && !l.homologada) : null;
    const sec = areaDe(r.area);
    const texto = [
      `Ofício nº ____/${agora().getFullYear()} · Gabinete do Prefeito`,
      `${nomeCidade()}, ${dataPorExtenso()}.`,
      '',
      'Ao(À) [Confirmar: nome e cargo do responsável no órgão]',
      r.orgao,
      '',
      `Assunto: prorrogação do prazo de execução · ${r.nome}`,
      '',
      'Senhor(a) Responsável,',
      '',
      `A Prefeitura Municipal de ${nomeCidade()} recebeu ${mi(r.recebidoMi)} (${r.recebidoPct}% de ${mi(r.valorMi)}) para ${r.nome.charAt(0).toLowerCase()}${r.nome.slice(1)}, com prazo de execução até ${dataBr(r.prazoExecucao)}. Até agora, ${r.executadoPct}% foram executados e restam ${mi(r.saldoMi)}.`,
      ...(lic ? ['', `A licitação "${lic.objeto}" está na fase ${lic.faseNome.toLowerCase()}, com conclusão prevista para ${dataBr(lic.conclusaoPrevista)}${lic.folgaRecursoDias != null && lic.folgaRecursoDias < (GC.licitacoes.FOLGA_RECURSO_DIAS || 30) ? `, a ${plural(Math.max(0, lic.folgaRecursoDias), 'dia', 'dias')} do fim do prazo` : ''}.`] : []),
      '',
      `Para concluir o objeto sem devolver o saldo, solicitamos a prorrogação do prazo de execução até [Confirmar: nova data], com a prestação de contas ajustada na mesma proporção (hoje, ${dataBr(r.prazoContas)}).`,
      '',
      'Seguem anexos o cronograma físico-financeiro atualizado e o relatório de execução. [Confirmar: anexos]',
      '',
      ...assinatura(),
    ].join('\n');
    return {
      tipo: 'oficio', titulo: `Ofício ao órgão · ${r.nome}`, texto, confirmar: marcados(texto),
      resumo: `pedindo a prorrogação do prazo de ${r.nome} (${r.executadoPct}% executado, prazo em ${dataBr(r.prazoExecucao)})`,
      area: r.area, secretaria: sec ? sec.secretaria.nome : null, recursoId: r.id,
    };
  }

  function memorandoContrato(c) {
    if (!c || !c.area) return null;
    const a = areaDe(c.area);
    if (!a) return null;
    const sec = a.secretaria.nome;
    const lic = c.licitacao;
    const cobertura = c.cobertura === 'nao_termina' ? `A licitação que o renova está na fase ${lic.faseNome.toLowerCase()}, com conclusão prevista para ${dataBr(lic.conclusaoPrevista)}: depois do vencimento.`
      : c.cobertura === 'licitacao_nao_aberta' ? 'A secretaria decidiu licitar, mas a licitação ainda não foi aberta.'
        : c.cobertura === 'sem_licitacao' ? 'Não há licitação aberta para substituí-lo, nem decisão registrada sobre o vencimento.' : '';
    const sla = c.foraSla ? `O SLA de ${c.mesSla} ficou em ${c.slaPct}% (meta de ${c.metaSlaPct}%)${c.mesesForaSla >= 2 ? `, o ${c.mesesForaSla}º mês seguido abaixo` : ''}.` : '';
    const saidas = [
      c.podeProrrogar ? 'prorrogar o contrato atual enquanto a licitação termina' : null,
      'antecipar a licitação (com o novo cronograma)',
      'contratar em emergência, com a justificativa, se o serviço não puder parar',
    ].filter(Boolean);
    const ou = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join('; ')} ou ${xs[xs.length - 1]}` : xs[0]);
    const texto = [
      `Memorando nº ____/${agora().getFullYear()} · Gabinete do Prefeito`,
      `${nomeCidade()}, ${dataPorExtenso()}.`,
      '',
      `À ${sec}`,
      '',
      `Assunto: contrato nº ${c.numero} (${c.objeto}) vence sem substituto a tempo`,
      '',
      `O contrato nº ${c.numero}, com ${c.empresa}, vence em ${dataBr(c.fimVigencia)} (${c.diasParaVencer >= 0 ? `faltam ${plural(c.diasParaVencer, 'dia', 'dias')}` : `venceu há ${plural(-c.diasParaVencer, 'dia', 'dias')}`}). ${cobertura}${sla ? ` ${sla}` : ''}`,
      '',
      `Solicito, até [Confirmar: prazo de resposta], a decisão da secretaria sobre o vencimento, registrada no painel: ${ou(saidas)}.`,
      '',
      ...assinatura(),
    ].join('\n');
    return {
      tipo: 'memorando', titulo: `Memorando · ${c.objeto}`, texto, confirmar: marcados(texto),
      resumo: `à ${sec} sobre o contrato ${c.objeto}, que vence em ${dataBr(c.fimVigencia)}`,
      area: c.area, secretaria: sec, contratoId: c.id,
    };
  }

  // Termo de reconhecimento de dívida (DEA, spec docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md,
  // fase 3): os dados do processo (js/dea-registro.js); o número do processo, quem assina e a dotação do ano de origem
  // vêm marcados "[Confirmar: …]". Motivo que pede apuração ganha a recomendação do art. 60 da Lei 4.320.
  const reais = (v) => (Number(v) * 1e6).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  function termoReconhecimento(p) {
    if (!p) return null;
    const a = p.area === 'administracao' ? null : areaDe(p.area);
    const sec = a ? a.secretaria.nome : 'Secretaria de Administração';
    const motivo = GC.MOTIVOS_DEA && GC.MOTIVOS_DEA[p.motivo];
    const prog = GC.orcamento ? (GC.orcamento.programa(p.programa) || GC.orcamento.execucao().areas.find((x) => x.id === p.programa)) : null;
    const valor = p.valorReconhecidoMi != null ? p.valorReconhecidoMi : p.valorMi;
    const mes = `${p.competencia.slice(5, 7)}/${p.competencia.slice(0, 4)}`;
    const atesto = p.documentos && p.documentos.atesto && p.documentos.atesto.feito ? `atestado por ${p.documentos.atesto.quem || 'quem acompanhou o serviço'}` : '[Confirmar: atesto do serviço]';
    const parecer = p.parecer ? `${p.parecer.sentido === 'favoravel' ? 'favorável' : 'contrário'}, de ${p.parecer.quemNome}, em ${new Date(p.parecer.em).toLocaleDateString('pt-BR')}` : '[Confirmar: parecer do controle interno]';
    const texto = [
      `Termo de reconhecimento de dívida nº ____/${agora().getFullYear()} · ${sec}`,
      'Processo [Confirmar: número do processo]',
      `${nomeCidade()}, ${dataPorExtenso()}.`,
      '',
      `O(A) [Confirmar: nome e cargo do ordenador de despesa], no uso de suas atribuições e com base no art. 37 da Lei nº 4.320/1964, reconhece a dívida de exercício anterior descrita abaixo, a ser paga com a dotação do exercício corrente, no elemento de despesa 92 (despesas de exercícios anteriores).`,
      '',
      `Credor: ${p.credor}`,
      `Competência: ${mes}`,
      `Valor reconhecido: ${reais(valor)}`,
      `Objeto: ${p.descricao || '[Confirmar: objeto]'}`,
      `Por que não foi empenhada no exercício próprio: ${motivo ? motivo.nome.toLowerCase() : p.motivo}.`,
      `Dotação que paga: ${prog ? prog.nome : p.programa} (${sec}).`,
      'Dotação e saldo no exercício de origem: [Confirmar: dotação e saldo no exercício de origem]',
      `Serviço: ${atesto}. Parecer do controle interno: ${parecer}.`,
      ...(motivo && motivo.pedeApuracao ? ['', 'Recomenda-se a apuração de responsabilidade, nos termos do art. 60 da Lei nº 4.320/1964, por se tratar de despesa realizada sem prévio empenho.'] : []),
      '',
      '[Confirmar: nome de quem assina]',
      '[Confirmar: cargo]',
    ].join('\n');
    return {
      tipo: 'termo', titulo: `Termo de reconhecimento de dívida · ${p.credor}`, texto, confirmar: marcados(texto),
      resumo: `de ${reais(valor)} a ${p.credor} (competência ${mes})`, area: p.area, secretaria: sec, deaId: p.id,
    };
  }

  // O pedido cita um recurso de fora ("ofício pedindo a prorrogação das sirenes") ou um contrato ("memorando do
  // contrato de ambulâncias")? Devolve o rascunho certo, ou null para o ofício de cobrança de sempre.
  // areas: as pastas que a pessoa vê (null = todas).
  const PALAVRAS_VAZIAS = new Set(['contrato', 'recurso', 'oficio', 'memorando', 'escreva', 'prorrogacao', 'prazo', 'pedindo', 'sobre', 'publica', 'publico', 'municipal', 'servico', 'programa', 'sistema', 'construcao', 'manutencao']);
  const tokens = (t) => semAcento(String(t).toLowerCase()).split(/[^a-z0-9]+/).filter((w) => w.length >= 5 && !PALAVRAS_VAZIAS.has(w));
  function melhor(lista, campo, q) {
    const palavras = new Set(tokens(q));
    let achado = null;
    let pontos = 0;
    lista.forEach((x) => {
      const p = tokens(x[campo]).filter((w) => palavras.has(w) || [...palavras].some((y) => y.length >= 6 && (w.startsWith(y) || y.startsWith(w)))).length;
      if (p > pontos) { achado = x; pontos = p; }
    });
    return achado;
  }
  function financeiro(texto, { areas = null } = {}) {
    const q = semAcento(String(texto).toLowerCase());
    const pede = /\b(escrev|redij|redig|rascunh|minut|elabor|prepar|faca|faz|monte|gere|oficio|memorando)\w*/.test(q);
    if (!pede) return null;
    const ver = (x) => !areas || areas.includes(x.area);
    // Termo de reconhecimento de dívida (DEA): pelo credor citado, ou o primeiro processo esperando reconhecimento.
    if (/\btermo\b|\breconhec\w*/.test(q) && /\bdivida|\bdea\b|exercicios? anterior/.test(q) && GC.registroDEA) {
      const lista = GC.registroDEA.lista().filter((x) => ver(x) && !['negado', 'cancelado'].includes(x.status));
      const p = melhor(lista, 'credor', q) || lista.find((x) => x.status === 'conferido') || null;
      if (p) return termoReconhecimento(p);
    }
    if (/\bmemorando\b|\bcontrato\b|\blicitac/.test(q) && GC.contratos) {
      const c = melhor(GC.contratos.lista().filter((x) => x.tipo !== 'obra' && ver(x)), 'objeto', q);
      if (c) return memorandoContrato(c);
    }
    if (/\b(prorrog|recurso|convenio|emenda|devolu|transferencia)\w*/.test(q) && GC.orcamento && GC.orcamento.recursos) {
      const r = melhor(GC.orcamento.recursos().filter(ver), 'nome', q);
      if (r) return oficioRecurso(r);
    }
    return null;
  }

  GC.iaRascunho = { oficio, comunicado, nota, resposta, tempo, emAberto, oficioRecurso, memorandoContrato, termoReconhecimento, financeiro };
})(window.GC = window.GC || {});
