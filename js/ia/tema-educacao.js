(function (GC) {
  // Tema da Maia (IA roteirizada): educacao. O motor (js/ia-roteiro.js) escolhe o tema pelas palavras-chave
  // e completa a resposta com origem, base, selo e alerta daqui.
  const { bairro, area, maisGrave, camada, unicos, pct, nomes, soma } = GC.iaUtil;

  // Educação com a rede escolar carregada: professores faltando, escola mais grave, evasão e escolaridade.
  function educacaoDaRede(ctx) {
    const r = GC.educacao.resumo();
    const top = r.escolas[0];
    const PROSA = {
      professor: () => `faltam ${top.faltando} professores`,
      evasao: () => `a evasão chegou a ${pct(top.evasaoPct)}`,
      frequencia: () => `a frequência caiu para ${top.frequenciaPct}%`,
      fila: () => `há ${top.fila} crianças na fila`,
      lotacao: () => `está com ${top.ocupacaoPct}% da capacidade`,
    };
    const motivos = top.motivos.filter((m) => m.critico).map((m) => PROSA[m.tipo]());
    const faltam = r.escolas.filter((x) => x.faltando > 0);
    const oc = maisGrave(ctx, (x) => x.area === 'educacao' && x.bairroId === top.bairroId);
    return {
      texto: `A rede tem ${r.alunos.toLocaleString('pt-BR')} alunos em ${r.escolas.length} escolas e faltam ${r.faltando} professores (${r.aulasPerdidasSemana.toLocaleString('pt-BR')} aulas perdidas por semana). A situação mais grave é na ${top.nome}${motivos.length ? `: ${nomes(motivos)}` : ''}.${oc ? ` Hoje há um agravante: ${oc.titulo}.` : ''} A evasão média está em ${pct(r.evasaoPct)}${r.evasaoAlta.length ? `, acima de 4% em ${nomes(r.evasaoAlta.map((x) => x.nome))}` : ''}, e a frequência em ${pct(r.frequenciaPct)}. ${pct(r.alfabetizacao3anoPct)} das crianças estão alfabetizadas no 3º ano; entre os adultos, ${pct(r.cidade.ensinoMedio25)} concluíram o ensino médio.`,
      ...(faltam.length ? { grafico: { tipo: 'barra', titulo: 'Professores faltando por escola', rotulos: faltam.map((x) => x.nome), series: [{ nome: 'Professores faltando', valores: faltam.map((x) => x.faltando) }], unidade: 'professores' } } : {}),
      mapa: { tipo: 'destaque', bairros: unicos(r.escolas.filter((x) => x.situacao === 'critica').map((x) => x.bairroId).concat(top.bairroId)), legenda: 'Bairros com escola em situação crítica' },
      acoes: [camada(`Ver ${top.nome} no mapa`, 'escolas', top.id), ...(oc ? [{ rotulo: `Ver no mapa: ${oc.titulo}`, tipo: 'focarOcorrencia', payload: { ocorrenciaId: oc.id } }] : [])],
    };
  }

  // ---- A rede por dentro (js/educacao-rede.js): o dia de aula, a aprendizagem, a busca ativa, o dinheiro e os prazos ----
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const pl = (n, s1, s2) => `${fmt(n)} ${Number(n) === 1 ? s1 : s2}`;
  const p1 = (n) => `${String(n).replace('.', ',')}%`;
  const mi = (v) => `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} milhões`;
  const abrir = (rotulo, aba) => ({ rotulo, tipo: 'abrirTela', payload: { rota: aba ? { tela: 'secretaria', area: 'educacao', aba } : { tela: 'secretaria', area: 'educacao' } } });
  const fonteRede = { areas: ['educacao'], fontes: ['educacao.frequencia', 'educacao.transporte', 'planejamento.bairros'], consulta: 'SELECT escola, rota, situacao FROM educacao.dia WHERE data = hoje()' };
  function respDia(c) {
    const d = GC.redeEducacao.dia(c);
    const ro = d.rotas;
    const ponte = d.ponte[0];
    const parada = ro.lista.find((rt) => rt.situacao === 'parada');
    return {
      texto: `${fmt(d.alunosSemAula)} alunos estão sem aula agora, em ${d.comProblema} das ${d.escolas} escolas.${parada ? ` O ponto crítico é a ${parada.nome}, parada (${parada.motivo.charAt(0).toLowerCase()}${parada.motivo.slice(1)}), com ${fmt(parada.alunos)} alunos da ${parada.escola}.` : ''} ${d.professores.semCobertura ? `${pl(d.professores.semCobertura, 'turma está', 'turmas estão')} sem professor` : 'Nenhuma turma está sem professor'} e ${d.estrutura.length ? pl(d.estrutura.length, 'escola está', 'escolas estão') : 'nenhuma escola está'} sem água.${ponte ? ` Da Infraestrutura vem o maior efeito: ${ponte.titulo.charAt(0).toLowerCase()}${ponte.titulo.slice(1)} (${ponte.efeito}).` : ''} A frequência de hoje está em ${p1(d.frequencia.hoje)}, para uma meta de ${d.frequencia.meta}%. Sugiro começar pelo ônibus reserva e pelos substitutos.`,
      grafico: { tipo: 'barra', titulo: 'Rotas do transporte escolar hoje', rotulos: ['No horário', 'Atrasadas', 'Em desvio', 'Paradas'], series: [{ nome: 'Rotas', valores: [ro.noHorario, ro.atrasadas, ro.desvio, ro.paradas] }], unidade: 'rotas' },
      acoes: [abrir('Abrir o dia de aula'), ...(parada && parada.ocorrenciaId ? [{ rotulo: `Ver no mapa: ${parada.nome}`, tipo: 'focarOcorrencia', payload: { ocorrenciaId: parada.ocorrenciaId } }] : [])],
    };
  }
  function respAprend() {
    const a = GC.redeEducacao.aprendizagem();
    const v = a.visitar[0];
    const real = a.real ? ` O dado oficial mais recente é de ${a.real.alfabetizacao.ano}: ${p1(a.real.alfabetizacao.pct)} alfabetizados, ${a.real.alfabetizacao.posicao}.` : '';
    return {
      texto: `Na diagnóstica de saída, ${p1(a.alfabetizadosPct)} das crianças do 2º ano estão alfabetizadas (eram ${p1(a.rodadas[0].pct)} na entrada) e ${fmt(a.naoAlfabetizados)} ainda não leem com autonomia.${v ? ` O ponto de atenção é a ${v.escola}: ${v.porque}.` : ''} ${pl(a.porSituacao.critica + a.porSituacao.atencao, 'escola está', 'escolas estão')} abaixo de 85%.${real}`,
      grafico: { tipo: 'barra', titulo: 'Alfabetizados no 2º ano por avaliação', rotulos: a.rodadas.map((r) => r.nome), series: [{ nome: 'Alfabetizados', valores: a.rodadas.map((r) => r.pct) }], unidade: '%' },
      acoes: [abrir('Ver turma a turma', 'aprendizagem'), ...(v ? [camada(`Ver ${v.escola} no mapa`, 'escolas', v.escolaId)] : [])],
    };
  }
  function respBusca(c) {
    const b = GC.redeEducacao.buscaAtiva(c, (GC.lerBuscaAtiva && GC.lerBuscaAtiva()) || {});
    const fase = (id) => b.fases.find((f) => f.id === id).n;
    const m = b.motivos[0];
    return {
      texto: `A busca ativa acompanha ${fmt(b.abertos)} estudantes com 3 ou mais faltas seguidas: ${fase('escola')} com a escola falando com a família, ${fase('visita')} com visita marcada, ${fase('cras')} com o CRAS e ${fase('conselho')} no Conselho Tutelar. ${fmt(b.voltaram)} voltaram à escola na última semana.${m ? ` O motivo mais comum é "${m.nome.toLowerCase()}" (${m.n} casos).` : ''} ${fmt(b.bolsaFamilia.abaixo)} são do Bolsa Família e estão abaixo do mínimo no mês: o motivo precisa ir para o Sistema Presença.`,
      grafico: { tipo: 'barra', titulo: 'Busca ativa por etapa', rotulos: b.fases.map((f) => f.nome), series: [{ nome: 'Estudantes', valores: b.fases.map((f) => f.n) }], unidade: 'estudantes' },
      acoes: [abrir('Abrir a busca ativa', 'busca')],
    };
  }
  function respDinheiro(c) {
    const m = GC.redeEducacao.dinheiro(c);
    const abaixo = m.vaar.participacao.abaixo80;
    return {
      texto: m.real
        ? `Cerca de ${mi(m.total)} por ano dependem do resultado da Educação. O VAAR do Fundeb trouxe ${mi(m.vaar.valor)} em 2026 (o ${m.vaar.posicaoCE}º maior do Ceará) e a cidade está habilitada para 2027. Pela minha estimativa, a parte do ICMS que vem da educação rende perto de ${mi(m.icms.anoEstimado)} por ano; chegar à média do Estado no índice da educação somaria uns ${mi(m.icms.ganhoMedia)}.${abaixo.length ? ` O ponto de atenção é o Saeb de 2027: ${abaixo.length} escolas ficaram abaixo de 80% de participação na última prova.` : ''}`
        : `Com valores de exemplo, cerca de ${mi(m.total)} por ano dependem do resultado da Educação, somando o VAAR do Fundeb e a parte do ICMS distribuída pela educação.`,
      grafico: { tipo: 'barra', titulo: 'Dinheiro que depende de resultado (por ano)', rotulos: ['VAAR do Fundeb', 'ICMS pela educação'], series: [{ nome: 'R$ milhões', valores: [Math.round(m.vaar.valor / 1e5) / 10, Math.round(m.icms.anoEstimado / 1e5) / 10] }], unidade: 'R$ mi' },
      acoes: [abrir('Abrir o dinheiro em jogo', 'recursos')],
    };
  }
  function respVaar(c) {
    const m = GC.redeEducacao.dinheiro(c);
    const v = m.vaar;
    const ab = v.participacao.abaixo80;
    return {
      texto: `O VAAR pede cinco condições: diretores escolhidos por critério técnico ou com a comunidade, pelo menos 80% dos alunos nas avaliações nacionais, redução das desigualdades, regime de colaboração com o Estado e currículo alinhado à BNCC. Além disso, a rede precisa avançar nos indicadores de aprendizagem e de atendimento do Inep.${m.real ? ` ${GC.cidade.nome} está habilitada para 2027 e recebeu ${mi(v.valor)} em 2026.` : ''} A participação da rede no último Saeb foi de ${p1(v.participacao.rede)}${ab.length ? `, mas ${pl(ab.length, 'escola ficou', 'escolas ficaram')} abaixo de 80%: é o ponto de atenção para a prova de 2027` : ''}.`,
      acoes: [abrir('Ver as cinco condições', 'recursos')],
    };
  }
  function respPrazos(c) {
    const ps = GC.redeEducacao.prazos(c).filter((x) => x.situacao !== 'feito');
    const prox = ps.filter((x) => x.dias != null && x.dias >= 0).slice(0, 3);
    return {
      texto: `${prox.length ? `Os próximos prazos da Educação são: ${prox.map((x) => `${x.titulo.split(':')[0]} (${x.dias === 0 ? 'hoje' : x.dias === 1 ? 'amanhã' : `em ${x.dias} dias`})`).join('; ')}.` : 'Não há prazo com data nos próximos dias.'} ${ps.filter((x) => x.real).length} dos ${ps.length} itens em aberto seguem regra oficial, com a fonte na tela.`,
      acoes: [abrir('Abrir os prazos da pasta', 'prazos')],
    };
  }
  function respMatricula(c) {
    const m = GC.matriculasRede.resumo(c);
    const cal = m.calendario;
    const k = m.contagem;
    const renov = cal.renovacao.fase === 'antes' ? `A renovação da matrícula de ${cal.ano} ainda não abriu.` : `${p1(m.renovacao.pct)} dos alunos já renovaram a matrícula para ${cal.ano}; ${fmt(m.renovacao.faltam)} ainda não${cal.renovacao.fase === 'aberta' ? `, e faltam ${pl(cal.renovacao.faltamUteis, 'dia útil', 'dias úteis')}` : ' e vão para a busca ativa'}.`;
    return {
      texto: `${renov} ${pl(k.total, 'pedido de vaga nova chegou', 'pedidos de vaga nova chegaram')}, ${fmt(k.portal)} pelo Portal do Cidadão; ${pl(k.semResposta, 'espera', 'esperam')} resposta, ${fmt(k.atrasados)} há mais de 2 dias. O ponto de atenção é a creche: ${pl(m.creche.faltam, 'criança fica', 'crianças ficam')} sem vaga com as vagas que abrem em ${cal.ano}. No fundamental sobra lugar. ${fmt(m.nono.concluintes)} alunos saem do 9º ano e precisam de matrícula no Ensino Médio do Estado.`,
      grafico: { tipo: 'barra', titulo: 'Pedidos de vaga nova por etapa', rotulos: m.porEtapa.map((x) => x.nome), series: [{ nome: 'Pedidos', valores: m.porEtapa.map((x) => x.n) }], unidade: 'pedidos' },
      acoes: [abrir('Abrir as matrículas', 'matriculas')],
    };
  }
  function respCreche(c) {
    const cr = GC.matriculasRede.creche();
    const pior = cr.unidades[0];
    return {
      texto: `${pl(cr.fila + cr.portal + cr.pedidos, 'criança espera', 'crianças esperam')} vaga em creche: ${fmt(cr.fila)} na fila das unidades, ${fmt(cr.portal)} inscritas pelo Portal do Cidadão e ${fmt(cr.pedidos)} em pedidos de matrícula. Em ${GC.CALENDARIO_MATRICULA.ano} abrem ${fmt(cr.abrem)} vagas para crianças novas, então ${pl(cr.faltam, 'criança fica', 'crianças ficam')} sem vaga.${pior && pior.saldo < 0 ? ` O ponto crítico é ${pior.escola}, com ${-pior.saldo} crianças a mais do que as vagas.` : ''}`,
      grafico: { tipo: 'barra', titulo: 'Creche: crianças sem vaga por unidade', rotulos: cr.unidades.filter((u) => u.saldo < 0).slice(0, 6).map((u) => u.escola), series: [{ nome: 'Sem vaga', valores: cr.unidades.filter((u) => u.saldo < 0).slice(0, 6).map((u) => -u.saldo) }], unidade: 'crianças' },
      acoes: [abrir('Abrir as matrículas', 'matriculas'), ...(pior ? [camada(`Ver ${pior.escola} no mapa`, 'escolas', pior.escolaId)] : [])],
    };
  }
  // ---- A rede escola a escola (js/educacao-escolas.js): professores de 2027, merenda, prédio, integral, dias, inclusão, risco ----
  const E = () => GC.redeEscolas;
  const ovE = () => (GC.lerOverridesEscolas ? GC.lerOverridesEscolas() : {});
  const fichaDe = (rotulo, id) => ({ rotulo, tipo: 'abrirTela', payload: { rota: { tela: 'secretaria', area: 'educacao', aba: 'escolas', escola: id } } });
  function respLotacao(c) {
    const l = E().lotacao(c);
    const s = l.seletivo;
    return {
      texto: `Para ${l.ano}, a rede precisa de ${pl(l.necessidade.professores, 'professor', 'professores')} para ${fmt(l.necessidade.turmas)} turmas e de ${pl(l.necessidade.monitores, 'monitor', 'monitores')} para os alunos com deficiência. Ficam ${fmt(l.efetivos2027)} efetivos; o seletivo nº ${s.numero}${s.real ? ` (${fmt(s.vagas)} vagas temporárias)` : ''} cobre ${fmt(s.professores)} professores e ${fmt(s.monitores)} monitores. Ainda faltam ${fmt(l.falta.professores)} professores e ${fmt(l.falta.monitores)} monitores, concentrados em ${l.porLugar.slice(0, 3).map((p) => p.nome).join(', ')}. Hoje, ${p1(l.quadro2026.pctTemporario)} dos professores são temporários${l.concurso.mp ? `, e o MP recomendou concurso para ${fmt(l.concurso.mp.cargos)} cargos efetivos vagos na Prefeitura` : ''}.`,
      grafico: { tipo: 'barra', titulo: `O que ainda falta em ${l.ano}, por lugar`, rotulos: l.porLugar.slice(0, 6).map((p) => p.nome), series: [{ nome: 'Professores', valores: l.porLugar.slice(0, 6).map((p) => p.faltaProfessores) }, { nome: 'Monitores', valores: l.porLugar.slice(0, 6).map((p) => p.faltaMonitores) }], unidade: 'pessoas' },
      acoes: [abrir('Abrir Professores', 'professores')],
    };
  }
  function respMerenda(c) {
    const m = E().merenda(c, ovE().merenda || {});
    return {
      texto: `${m.sem.length ? `Hoje ${pl(m.sem.length, 'escola está', 'escolas estão')} sem merenda: ${m.sem.slice(0, 4).map((l) => `${l.escola} (${l.motivo})`).join('; ')}.` : 'Todas as escolas têm merenda hoje.'} ${pl(m.pouco.length, 'escola tem', 'escolas têm')} pouco estoque e ${pl(m.entregasAtrasadas, 'entrega está atrasada', 'entregas estão atrasadas')}. A rede serve ${fmt(m.refeicoesDia)} refeições por dia. A compra da agricultura familiar está em ${p1(m.pnae.afPct)}, abaixo do mínimo de ${m.pnae.afMinPct}% que vale desde 2026.`,
      acoes: [abrir('Abrir a Merenda', 'merenda'), ...m.sem.slice(0, 1).map((l) => fichaDe(`Ficha: ${l.escola}`, l.escolaId))],
    };
  }
  function respObras(c) {
    const o = E().obras(c, ovE().manut || {});
    return {
      texto: `${o.obras.length ? `Há ${pl(o.obras.length, 'obra', 'obras')} em escola: ${o.obras.map((x) => `${x.tipo.charAt(0).toLowerCase()}${x.tipo.slice(1)} na ${x.escola} (${x.situacao === 'em_obra' ? `${x.pct}% feita` : x.situacao === 'contratada' ? 'contratada' : 'em licitação'})`).join('; ')}. ` : ''}${pl(o.abertos.length, 'pedido de manutenção está aberto', 'pedidos de manutenção estão abertos')}, ${fmt(o.altas.length)} urgentes; o mais antigo: ${o.altas[0] ? `${o.altas[0].nome.toLowerCase()} na ${o.altas[0].escola}, há ${o.altas[0].dias} dias` : '—'}.`,
      acoes: [abrir('Abrir Escolas', 'escolas')],
    };
  }
  function respIntegral() {
    const t = E().tempoIntegral();
    return {
      texto: `${fmt(t.integrais)} das ${fmt(t.escolas)} escolas são de tempo integral (${p1(t.pctEscolas)}), com ${fmt(t.alunos)} alunos (${p1(t.pctAlunos)}). A meta 6 do Plano Municipal pede ${t.meta.escolasPct}% das escolas e ${t.meta.alunosPct}% dos alunos: ${t.metaAlunosOk ? 'a de alunos está cumprida' : 'a de alunos ainda não'}${t.metaEscolasOk ? ' e a de escolas também' : `, e faltam ${fmt(t.faltamEscolas)} escolas para a de escolas, quase todas pequenas da zona rural`}.${t.obra ? ' A escola de tempo integral Dr. Geraldo Gomes de Azevedo está em construção.' : ''}`,
      acoes: [abrir('Ver o tempo integral', 'escolas')],
    };
  }
  function respDias(c) {
    const d = E().diasLetivos(c, ovE().dias || {});
    const lista = [...d.risco, ...d.repor];
    return {
      texto: `O calendário de 2026 tem ${fmt(d.previstos)} dias letivos e faltam ${pl(d.restantes, 'dia', 'dias')} até ${d.calendario.fim.split('-').reverse().slice(0, 2).join('/')}. ${lista.length ? `${pl(lista.length, 'escola não fecha', 'escolas não fecham')} os 200 dias sem reposição: ${lista.slice(0, 4).map((l) => `${l.escola} (faltam ${l.faltaRepor})`).join('; ')}. Há ${pl(d.sabados, 'sábado livre', 'sábados livres')} até o fim do ano; o que não couber vai para janeiro.` : 'Todas as escolas fecham os 200 dias.'} O que mais tirou aula no ano: ${d.porMotivo.slice(0, 3).map((m) => m.nome).join(', ')}.`,
      acoes: [abrir('Planejar a reposição', 'escolas')],
    };
  }
  function respInclusao(c) {
    const n = E().inclusao(c);
    const pior = n.escolas.find((x) => x.faltaMonitores > 0);
    return {
      texto: `A rede tem ${fmt(n.total)} alunos da educação especial em ${fmt(n.escolasComAlunos)} escolas${n.real ? ' (Censo Escolar 2025)' : ''}. ${fmt(n.precisamApoio)} precisam de monitor em sala: são ${fmt(n.monitoresPrecisa)} monitores em 2027, ${fmt(n.monitores2027)} pelo seletivo, e faltam ${fmt(n.faltaMonitores)}${pior ? `, mais na ${pior.escola} (${pior.faltaMonitores})` : ''}. ${pl(n.longeDoAee.length, 'escola fica', 'escolas ficam')} a mais de 5 km de uma sala de recursos. A rede tem ${pl(n.equipe.psicologos, 'psicólogo', 'psicólogos')}: 1 para ${fmt(n.equipe.alunosPorPsicologo)} alunos.`,
      acoes: [abrir('Abrir Inclusão', 'inclusao')],
    };
  }
  function respRisco(c) {
    const r = E().riscoEvasao(c, ovE().risco || {});
    const NOMES = { faltas: 'faltas espaçadas', renovacao: 'matrícula não renovada', rota: 'rota com problema', bolsa: 'Bolsa Família perto do mínimo', distorcao: 'idade acima da série', notas: 'notas caindo', endereco: 'mudança de endereço', irmao: 'irmão que saiu da escola' };
    return {
      texto: `${pl(r.total, 'aluno tem', 'alunos têm')} sinais de risco de evasão antes de chegar às 3 faltas seguidas, ${fmt(r.alto)} com risco alto. Os sinais mais comuns: ${r.porFator.slice(0, 4).map((x) => `${NOMES[x.id]} (${x.n})`).join(', ')}. Não é previsão: cada aluno aparece com os motivos, para a escola conferir. As escolas com mais casos: ${r.porEscola.slice(0, 3).map((x) => x.escola).join(', ')}.`,
      acoes: [abrir('Ver os alunos', 'busca')],
    };
  }
  // "Como está a escola X?": a ficha. Só com o nome da escola por inteiro (sem o EEB/CEI) e um pedido de situação.
  const semAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function escolaCitada(q) {
    if (!/como esta|como vai|ficha|tudo (sobre|da|do)|situacao d|resumo d|me fal/.test(q)) return null;
    const cands = (GC.data.educacao.escolas || []).map((e) => ({ e, n: semAc(e.nome.replace(/^(EEB|CEI|EMEF|CMEI|EM)\s+/i, '')) })).filter((x) => x.n.length >= 8 && q.includes(x.n));
    return cands.sort((a, b) => b.n.length - a.n.length)[0] || null;
  }
  function respFicha(c, q) {
    const x = escolaCitada(q);
    if (!x) return null;
    const f = E().ficha(x.e.id, c, ovE());
    if (!f) return null;
    return {
      texto: `${f.escola.nome} (${f.escola.lugar}): ${pl(f.numeros.alunos, 'aluno', 'alunos')}${f.numeros.etapas.especial ? `, ${fmt(f.numeros.etapas.especial)} da educação especial` : ''}. ${f.atencao.length ? `Pede atenção: ${f.atencao.slice(0, 4).map((a) => a.texto.charAt(0).toLowerCase() + a.texto.slice(1)).join('; ')}.` : 'Nada pedindo atenção agora.'}${f.aprendizagem ? ` No 2º ano, ${p1(f.aprendizagem.alfabetizadosPct)} estão alfabetizados.` : ''}`,
      acoes: [fichaDe('Abrir a ficha da escola', x.e.id), camada('Ver no mapa', 'escolas', x.e.id)],
    };
  }

  const INTENCOES = [
    [/risco de (evas|abandon)|sinais de risco|antes das (3 )?faltas|previs\w* de evas/, (c) => (E() ? respRisco(c) : null)],
    [/lotacao|seletivo|concurso|temporari|efetivos?\b|professores (para|em) 2027|faltam para 2027|quadro de professores/, (c) => (E() ? respLotacao(c) : null)],
    [/merenda|alimentacao escolar|\bpnae\b|cardapio|agricultura familiar/, (c) => (E() ? respMerenda(c) : null)],
    [/dias? letivos?|200 dias|reposic|repor (as )?aulas?|repor dias|sabado letivo|ano letivo/, (c) => (E() ? respDias(c) : null)],
    [/tempo integral|escola integral|meta 6|jornada ampliada/, () => (E() ? respIntegral() : null)],
    [/educacao especial|deficien|autis|\btea\b|\baee\b|sala de recursos|monitor|inclusao|psicolog|assistente social/, (c) => (E() ? respInclusao(c) : null)],
    [/obras? (na|nas|da|das|em) escola|reforma|manutencao|telhado|goteira|predio da escola|conserto/, (c) => (E() ? respObras(c) : null)],
    [/creche/, (c) => (GC.matriculasRede ? respCreche(c) : null)],
    [/matricula|rematricula|renovac|renovar|pedidos? de vaga|vaga nova|pre-matricula|nono ano|9o ano/, (c) => (GC.matriculasRede ? respMatricula(c) : null)],
    [/\bvaar\b.*(exig|condic|cumpr|regra|pede)|(exig|condic|cumpr|regra|pede).*\bvaar\b/, respVaar],
    [/\bvaar\b|\biqe\b|icms da educa|nota dez|dinheiro|depende do resultado|complementacao/, respDinheiro],
    [/busca ativa|faltas seguidas|evasao|abandono|bolsa familia|sistema presenca|conselho tutelar|infrequen/, respBusca],
    [/alfabetiz|2o ano|segundo ano|spaece|turmas? do|aprendizag|nao leem|ainda nao le/, respAprend],
    [/siope|censo escolar|educacenso|obrigac|prazos? da educa/, respPrazos],
    [/rota|onibus|transporte escolar|dia de aula|sem aula|aula hoje|escolas hoje/, respDia],
  ];

  GC.temasIA.push({
    ordem: 130, // empate de palavras-chave: vence o menor
    id: 'educacao',
    // Peso: texto vale 2; { peso: 3 } é palavra específica, { peso: 1 } genérica. inteira: só a palavra ou o plural.
    chaves: ['escola', 'educa', { termo: 'evasao', peso: 3 }, 'matricula', 'aula', 'aluno', 'professor', { termo: 'alfabet', peso: 3 }, 'ensino medio', 'creche', { termo: 'fila', peso: 1 },
      { termo: 'vaar', peso: 3 }, { termo: 'busca ativa', peso: 3 }, { termo: 'transporte escolar', peso: 3 }, { termo: 'rota escolar', peso: 3 }, { termo: 'dia de aula', peso: 3 },
      { termo: 'spaece', peso: 3 }, { termo: 'siope', peso: 3 }, { termo: 'censo escolar', peso: 3 }, { termo: 'nota dez', peso: 3 }, { termo: 'turma', peso: 1 },
      { termo: 'rematricula', peso: 3 }, { termo: 'pedido de vaga', peso: 3 }, { termo: 'pedidos de vaga', peso: 3 }, { termo: 'renovacao da matricula', peso: 3 },
      { termo: 'merenda', peso: 3 }, { termo: 'lotacao', peso: 3 }, { termo: 'seletivo', peso: 3 }, { termo: 'tempo integral', peso: 3 }, { termo: 'dias letivos', peso: 3 },
      { termo: 'educacao especial', peso: 3 }, { termo: 'sala de recursos', peso: 3 }, { termo: 'monitor', peso: 2 }, { termo: 'risco de evasao', peso: 3 }, { termo: 'ficha da escola', peso: 3 }],
    // Pergunta de volta ("Você quer saber das escolas e creches ou …?") e "Você quis dizer…".
    nome: 'Escolas e creches',
    assunto: 'das escolas e creches',
    exemplo: 'Onde faltam professores?',
    // Área cujos casos por bairro o tema conta: o motor compara com o mês anterior e explica o "por que piorou?".
    historico: 'educacao',
    responder(ctx, q = '') {
      if (GC.redeEducacao) {
        const fi = E() ? respFicha({ ocorrencias: ctx.ocorrencias }, q) : null;
        if (fi) return fi;
        const achou = INTENCOES.find(([re]) => re.test(q));
        const r = achou ? achou[1]({ ocorrencias: ctx.ocorrencias }) : null;
        if (r) return r;
      }
      if (GC.educacao) return educacaoDaRede(ctx);
      const f = GC.data.series.frequenciaEscolar;
      const ord = Object.entries(f).sort((a, b) => a[1] - b[1]);
      const media = Math.round(Object.values(f).reduce((s, n) => s + n, 0) / ord.length);
      return {
        texto: `A frequência escolar média da rede está em ${media}%. O ponto de atenção é ${bairro(ord[0][0]).nome} (${ord[0][1]}%).${(() => { const o = maisGrave(ctx, (x) => x.area === 'educacao' && x.bairroId === ord[0][0]); return o ? ` Hoje há um agravante: ${o.titulo}.` : ''; })()}`,
        grafico: { tipo: 'barra', titulo: 'Frequência escolar por bairro', rotulos: ord.map(([id]) => bairro(id).nome), series: [{ nome: 'Frequência', valores: ord.map(([, n]) => n) }], unidade: '%' },
        mapa: { tipo: 'destaque', bairros: [ord[0][0]], legenda: 'Menor frequência escolar' },
      };
    },
    // De onde vem a resposta (fontes, secretarias e a consulta mostrada no "Ver consulta").
    origem: { areas: ['educacao'], fontes: ['educacao.frequencia', 'planejamento.bairros'], consulta: 'SELECT bairro, AVG(frequencia_pct) FROM educacao.frequencia WHERE mes = mes_atual() GROUP BY bairro ORDER BY 2' },
    // Base consultada: registros lidos e período (GC.baseConsultada).
    base: { periodo: 'mês atual', registros: () => (GC.educacao ? GC.educacao.resumo().alunos : soma(GC.data.series.frequenciaEscolar)) },
    // Regra do "🔔 Transformar em alerta".
    alerta: 'frequencia_escolar_bairro < 92%',
  });
})(window.GC = window.GC || {});
