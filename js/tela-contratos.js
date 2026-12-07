(function (GC) {
  // Tela "Contratos" (#/contratos[/<id>][/ver:vencendo|sem_decisao|sem_cobertura|fora_sla|aditivo|obras|todos][/sec:<área>])
  // e as licitações por fase (#/contratos/licitacoes[/sec:<área>]; melhorias de 23/11, js/data-licitacoes.js).
  // O que está vigente, o que vence em 90 dias, quem está fora do SLA e quanto já foi aditivado contra o limite legal.
  // Números do recorte em cima (cada um filtra a lista), a lista do mais urgente para o menos e, ao lado, a ficha do
  // contrato escolhido (no celular, uma folha). Na ficha, a secretaria (ou o gestor geral) decide o vencimento: quatro
  // saídas com uma linha de efeito (fase 2; registro em js/contratos-registro.js, ações em js/financas-acoes.js).
  // O motor é js/data-contratos.js (o mesmo do widget e da Maia); aqui é só o desenho. Classes ctr- (css/contratos.css;
  // o prefixo ct- já é de css/conta.css).
  // Spec: docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome, cls) => GC.icone(nome, cls);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const num = (n, c = 1) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: c });
  const mi = (n) => `R$ ${num(n, n < 10 ? 2 : 1)} mi`;
  const mil = (n) => `R$ ${num(n, 0)} mil`;
  const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
  const nomeArea = (id) => (id ? ((GC.data.areas || []).find((a) => a.id === id) || { nome: id }).nome : 'Administração');
  const nomeSecretaria = (id) => (id ? (((GC.data.areas || []).find((a) => a.id === id) || {}).secretaria || { nome: id }).nome : 'Gabinete e Administração');
  const nomeUsuario = (id) => { const u = id && GC.buscarUsuario ? GC.buscarUsuario(id) : null; return u ? u.nome : null; };
  const celular = () => !!(window.matchMedia && window.matchMedia('(max-width: 720px)').matches);

  const VER = ['todos', 'vencendo', 'sem_decisao', 'sem_cobertura', 'fora_sla', 'aditivo', 'obras'];
  const lerVer = (v) => (VER.includes(v) ? v : 'todos');
  const FILTRO = {
    todos: (c) => c.situacao !== 'encerrado',
    vencendo: (c) => c.situacao !== 'encerrado' && ((c.tipo !== 'obra' && c.diasParaVencer <= GC.contratos.JANELA_90) || c.precisaAditivoPrazo),
    sem_decisao: (c) => c.pedeEncaminhamento || c.precisaAditivoPrazo,
    sem_cobertura: (c) => c.semCobertura,
    fora_sla: (c) => c.foraSla,
    aditivo: (c) => c.aditivoAlto && c.situacao !== 'encerrado',
    obras: (c) => c.tipo === 'obra',
  };
  const TITULO_VER = {
    todos: 'Contratos vigentes', vencendo: 'Vencem em 90 dias', sem_decisao: 'Pedem decisão', sem_cobertura: 'Sem substituto a tempo', fora_sla: 'Fora do SLA',
    aditivo: `Aditivo acima de ${20}%`, obras: 'Contratos de obra',
  };

  // Etiqueta da situação: o que pede mais atenção primeiro.
  function etiqueta(c) {
    if (c.situacao === 'encerrado') return '<span class="ctr-sit ok">Encerrado</span>';
    if (c.precisaAditivoPrazo) return '<span class="ctr-sit critica">Precisa de aditivo de prazo</span>';
    if (c.precisaDecisao) return `<span class="ctr-sit critica">${c.situacao === 'vencido' ? 'Vencido, sem decisão' : `Vence em ${plural(c.diasParaVencer, 'dia', 'dias')}`}</span>`;
    if (c.foraSla) return '<span class="ctr-sit alta">Fora do SLA</span>';
    if (c.pedeEncaminhamento) return `<span class="ctr-sit media">Vence em ${plural(c.diasParaVencer, 'dia', 'dias')}</span>`;
    if (c.aditivoAlto) return '<span class="ctr-sit media">Aditivo alto</span>';
    return '<span class="ctr-sit ok">Em dia</span>';
  }

  // Barra do limite legal de aditivos: "22% de 25%: cabe mais R$ 0,3 mi".
  // Palavra técnica com a explicação do glossário ("Explicar os termos", js/glossario.js).
  const T = (id, t) => (GC.termo ? GC.termo(id, t) : t);
  function barraAditivo(c) {
    const uso = Math.min(100, (c.aditivoPct / c.limiteAditivoPct) * 100);
    const cls = uso >= 88 ? 'critica' : uso >= 60 ? 'media' : 'ok';
    return `<div class="ctr-limite" role="img" aria-label="Aditivos em ${num(c.aditivoPct)}% de ${c.limiteAditivoPct}% permitidos">
        <div class="ctr-barra"><i class="${cls}" style="--v:${uso}%"></i></div>
        <p><b>${num(c.aditivoPct)}% de ${c.limiteAditivoPct}%</b>: ${c.folgaAditivoMi > 0 ? `cabe mais ${mi(c.folgaAditivoMi)}` : 'no limite, mais acréscimo só com nova licitação'}.</p>
      </div>`;
  }

  // SLA dos 12 meses em barras, com a linha da meta.
  function graficoSla(c) {
    if (!c.sla) return '';
    const min = Math.max(0, Math.min(c.sla.metaPct, ...c.sla.meses.map((m) => m.pct)) - 6);
    const alt = (v) => Math.max(4, ((v - min) / (100 - min)) * 100);
    return `<div class="ctr-sla" role="img" aria-label="SLA dos últimos 12 meses: ${c.sla.meses.map((m) => `${m.rotulo} ${m.pct}%`).join(', ')}; meta ${c.sla.metaPct}%">
        <div class="ctr-sla-barras" style="--meta:${alt(c.sla.metaPct)}%">${c.sla.meses.map((m) => `<span class="${m.pct < c.sla.metaPct ? 'abaixo' : ''}${m.lancado ? ' lancado' : ''}" style="--h:${alt(m.pct)}%" title="${esc(m.rotulo)}: ${m.pct}%${m.lancado ? ` (lançado pelo fiscal${m.parcial ? ', mês atual até agora' : ''})` : ''}"><b>${m.pct}</b></span>`).join('')}<em aria-hidden="true"></em></div>
        <div class="ctr-sla-meses" aria-hidden="true">${c.sla.meses.map((m) => `<small>${esc(m.rotulo.slice(0, 3))}</small>`).join('')}</div>
        <p class="ctr-legenda">${esc(c.sla.indicador)} · meta ${c.sla.metaPct}% (a linha). Abaixo da meta em laranja${c.sla.meses.some((m) => m.lancado) ? '; com contorno, o lançado pelo fiscal' : ''}.</p>
      </div>`;
  }

  // Linha do tempo: assinatura, aditivos, multas, meses fora do SLA, encaminhamentos e o vencimento à frente.
  function linhaDoTempo(c, hoje) {
    const ev = [{ data: c.inicio, tipo: 'assinatura', texto: `Assinatura (${GC.contratos.MODALIDADES[c.modalidade] || c.modalidade})` }];
    c.aditivos.forEach((a) => ev.push({ data: a.em, tipo: 'aditivo', texto: `Aditivo ${a.tipo === 'valor' ? `de valor, ${mi(a.valorMi)}` : a.tipo === 'prazo' ? `de prazo, ${plural(a.dias, 'dia', 'dias')}` : 'qualitativo'}: ${a.motivo}` }));
    c.multas.forEach((m) => ev.push({ data: `${m.mes}-28`, tipo: 'multa', texto: `Multa de ${mil(m.valorMil)} (${m.rotulo}): ${m.motivo}${m.situacao === 'em_defesa' ? ' · em defesa' : m.situacao === 'paga' ? ' · paga' : ''}${m.estimada ? ' · estimada' : ''}` }));
    c.glosas.forEach((g) => ev.push({ data: `${g.mes}-27`, tipo: 'glosa', texto: `Glosa de ${mil(g.valorMil)} (${g.rotulo}): ${g.motivo}` }));
    if (c.sla && c.mesesForaSla) {
      const desde = c.sla.meses[c.sla.meses.length - c.mesesForaSla];
      ev.push({ data: `${desde.mes}-26`, tipo: 'sla', texto: `SLA abaixo da meta desde ${desde.rotulo} (${plural(c.mesesForaSla, 'mês', 'meses')} seguidos)` });
    }
    // O que o fiscal lançou (fase 3, portal do servidor): SLA, glosa proposta e ocorrência.
    const diaDe = (ms) => new Date(ms).toISOString().slice(0, 10);
    const fisc = GC.registroContratos && GC.registroContratos.fiscalizacao ? GC.registroContratos.fiscalizacao(c.id).todos : [];
    fisc.forEach((e) => ev.push({ data: diaDe(e.em), tipo: e.tipo === 'ocorrencia' ? 'ocorrencia' : e.tipo === 'glosa' ? 'glosa' : 'sla',
      texto: e.tipo === 'sla' ? `SLA lançado pelo fiscal: ${String(e.pct).replace('.', ',')}% em ${e.mes.slice(5, 7)}/${e.mes.slice(0, 4)}${e.obs ? ` · ${e.obs}` : ''}${e.quemNome ? ` · ${e.quemNome}` : ''}`
        : e.tipo === 'glosa' ? `Glosa proposta pelo fiscal: ${mil(e.valorMil)} · ${e.motivo}${e.quemNome ? ` · ${e.quemNome}` : ''}`
          : `Ocorrência registrada pelo fiscal (${({ baixa: 'baixa', media: 'média', alta: 'alta' })[e.gravidade]}): ${e.texto}${e.quemNome ? ` · ${e.quemNome}` : ''}` }));
    // Todas as decisões do vencimento (a última vale; as anteriores ficam aqui).
    const dataDe = (ms) => new Date(ms).toISOString().slice(0, 10);
    const eventos = GC.registroContratos ? GC.registroContratos.eventos(c.id) : (c.encaminhamento ? [c.encaminhamento] : []);
    eventos.forEach((e, i) => ev.push({ data: dataDe(e.em), tipo: 'encaminhamento', texto: `Decisão${i < eventos.length - 1 ? ' (trocada depois)' : ''}: ${GC.contratos.SAIDAS[e.saida] || e.saida}${e.previsto ? `, novo contrato em ${dataBr(e.previsto)}` : ''}${e.obs ? ` · ${e.obs}` : ''}${e.quemNome ? ` · ${e.quemNome}` : ''}` }));
    if (c.obra && c.obra.previsaoAtual !== c.obra.previsaoOriginal) ev.push({ data: c.obra.previsaoAtual, tipo: c.precisaAditivoPrazo ? 'alerta' : 'obra', texto: `Entrega da obra prevista (era ${dataBr(c.obra.previsaoOriginal)})` });
    if (c.situacao !== 'encerrado') ev.push({ data: c.fimVigencia, tipo: c.diasParaVencer < 0 ? 'alerta' : 'vencimento', texto: c.diasParaVencer < 0 ? 'Fim da vigência (já passou)' : 'Fim da vigência' });
    ev.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
    const hojeIdx = ev.findIndex((e) => e.data > hoje);
    const itens = ev.map((e, i) => `${i === hojeIdx ? `<li class="ctr-hoje"><span>Hoje · ${dataBr(hoje)}</span></li>` : ''}<li class="ctr-ev ${e.tipo}${e.data > hoje ? ' futuro' : ''}"><time>${dataBr(e.data.slice(0, 10))}</time><span>${esc(e.texto)}</span></li>`).join('');
    return `<ol class="ctr-tempo">${itens}${hojeIdx < 0 ? `<li class="ctr-hoje"><span>Hoje · ${dataBr(hoje)}</span></li>` : ''}</ol>`;
  }

  // A licitação que renova o contrato: as cinco fases (a atual marcada), a conclusão prevista e a cobertura. Sem
  // substituto a tempo, o memorando da Maia à secretaria (js/ia/rascunhos.js).
  const COB_CLS = { decidido: 'ok', termina_antes: 'ok', nao_termina: 'critica', licitacao_nao_aberta: 'alta', sem_licitacao: 'alta' };
  function fasesLicitacao(faseIdx) {
    const fases = GC.licitacoes ? GC.licitacoes.FASES : [];
    return `<ol class="ctr-fases" aria-label="Fases da licitação">${fases.map((f, i) => `<li class="${i < faseIdx ? 'feita' : i === faseIdx ? 'atual' : ''}"${i === faseIdx ? ' aria-current="step"' : ''}><span>${esc(f.nome)}</span></li>`).join('')}</ol>`;
  }
  function blocoLicitacao(c) {
    if (!c.cobertura && !c.licitacao) return '';
    const l = c.licitacao;
    const selo = c.cobertura ? `<span class="ctr-sit ${COB_CLS[c.cobertura]}">${esc(c.coberturaNome)}</span>` : '';
    const texto = l ? `Conclusão prevista para <b>${dataBr(l.conclusaoPrevista)}</b>${l.homologada ? ' (homologada)' : ` (faltam ${plural(Math.max(0, l.diasParaConcluir), 'dia', 'dias')})`}; o contrato vence em ${dataBr(c.fimVigencia)}.`
      : c.cobertura === 'decidido' ? 'A decisão registrada resolve o vencimento sem nova licitação agora.'
        : c.cobertura === 'licitacao_nao_aberta' ? 'A decisão foi licitar, mas a licitação ainda não está no cadastro de compras.'
          : 'Não há licitação aberta para substituir este contrato.';
    const memo = c.semCobertura ? `<button type="button" class="btn-sec btn-maia-tela" data-maia="${esc(`Escreva o memorando do contrato ${c.objeto}`)}"><i class="ti ti-sparkles" aria-hidden="true"></i> Memorando com a Maia</button>` : '';
    return `<h4 class="ctr-lic-titulo">${ic('gavel')} Licitação que o renova ${selo}</h4>
        ${l ? fasesLicitacao(GC.licitacoes.FASES.findIndex((f) => f.id === l.fase)) : ''}
        <p>${texto}</p>${memo ? `<span class="ctr-ficha-acoes">${memo}</span>` : ''}`;
  }

  // Licitações por fase (#/contratos/licitacoes): do planejamento à homologação, com o contrato que renovam ou o
  // recurso que gastam e se terminam a tempo.
  function telaLicitacoes(opcoes, recorte, filtroPasta) {
    const fases = GC.licitacoes.porFase(opcoes);
    const todas = fases.flatMap((f) => f.itens);
    const andamento = todas.filter((l) => !l.homologada);
    const atrasam = todas.filter((l) => l.atrasa);
    const cartao = (l) => `<li class="ctr-lic${l.atrasa ? ' atrasa' : ''}">
        <b>${esc(l.objeto)}</b>
        <small>${esc(l.modalidadeNome)} · ${mi(l.valorMi)} · ${esc(nomeArea(l.area))}</small>
        <span>${l.homologada ? `Homologada em ${dataBr(l.conclusaoPrevista)}` : `Conclusão prevista: ${dataBr(l.conclusaoPrevista)}`}</span>
        ${l.contrato ? `<span>Renova <button type="button" class="ctr-link" data-ctr-id="${esc(l.contrato.id)}">${esc(l.contrato.objeto)}</button>, que vence em ${dataBr(l.contrato.fimVigencia)}</span>` : ''}
        ${l.recurso ? `<span>Usa <a class="ctr-link" href="#/orcamento/${esc(l.area)}">${esc(l.recurso.nome)}</a>, com prazo em ${dataBr(l.recurso.prazoExecucao)}</span>` : ''}
        ${l.atrasa ? `<span class="ctr-sit critica">${l.contrato ? 'Não termina antes do vencimento' : 'Termina perto do prazo do recurso'}</span>` : ''}
      </li>`;
    return `
        <header class="sec-topo ctr-topo">
          <div>
            <button type="button" class="btn-sec ctr-voltar" data-ctr-voltar>${ic('arrow-left')} Contratos</button>
            <h2>${ic('gavel')} Licitações</h2>
            <p>As licitações ${recorte} por fase, e se terminam a tempo do contrato que renovam ou do recurso que gastam.</p>
          </div>
          <span class="ctr-topo-acoes"><button type="button" class="btn-sec btn-maia-tela" data-maia="Quais contratos estão sem licitação a tempo?" aria-label="Licitações, com a Maia" title="Licitações, com a Maia"><i class="ti ti-sparkles" aria-hidden="true"></i> <span class="ctr-rot">Licitações, com a Maia</span></button></span>
        </header>
        ${filtroPasta ? `<div class="ctr-barra-filtros">${filtroPasta}</div>` : ''}
        <p class="ctr-lic-resumo">${plural(andamento.length, 'licitação em andamento', 'licitações em andamento')}${atrasam.length ? `: <b>${plural(atrasam.length, 'termina', 'terminam')} tarde demais</b>, com a borda vermelha` : ', todas a tempo'}.</p>
        ${todas.length ? `<div class="ctr-lic-fases">${fases.map((f) => `<section class="rel-cartao ctr-lic-fase" aria-labelledby="ctr-fase-${f.id}"><h3 id="ctr-fase-${f.id}">${esc(f.nome)} <small>${f.itens.length}</small></h3>${f.itens.length ? `<ul>${f.itens.map(cartao).join('')}</ul>` : '<p class="ctr-legenda">Nenhuma nesta fase.</p>'}</section>`).join('')}</div>` : `<p class="painel-vazio">Nenhuma licitação ${recorte}.</p>`}`;
  }

  // pode(acao, contrato) e aoAgir(acao, id, dados) vêm de js/app/telas.js (permissão, confirmação, "Desfazer" e auditoria).
  GC.criarTelaContratos = function (el, { aoIr = () => {}, aoVerObra = () => {}, pode = () => false, aoAgir = () => ({ ok: false, motivo: 'permissao' }) } = {}) {
    let saida = null; // a saída escolhida no formulário da ficha
    let aviso = null; // { ok, texto } depois de registrar
    let rota = { tela: 'contratos' };
    let ctx = { areas: null };
    let refocar = null;

    const ir = (mud) => {
      const r = Object.assign({ tela: 'contratos', id: rota.id || null, ver: rota.ver || null, sec: rota.sec || null, licitacoes: !!rota.licitacoes }, mud);
      if (r.id || !r.licitacoes) delete r.licitacoes;
      if (r.ver === 'todos') r.ver = null;
      aoIr(r);
    };

    function desenhar() {
      const hoje = GC.relogio.hoje;
      const minhas = ctx.areas || null;
      const sec = minhas ? null : (rota.sec && (rota.sec === '-' || (GC.data.areas || []).some((a) => a.id === rota.sec)) ? rota.sec : null);
      const opcoes = minhas ? { areas: minhas } : sec ? { area: sec } : {};
      const r = GC.contratos.resumo(opcoes);
      const todos = GC.contratos.lista(opcoes);
      const ver = lerVer(rota.ver);
      const lista = todos.filter(FILTRO[ver]);
      const sel = rota.id ? todos.find((c) => c.id === rota.id) || GC.contratos.buscar(rota.id, opcoes) : null;
      const kpi = (id, rotulo, n, texto, cls = '') => `<button type="button" class="ctr-kpi ${cls}${ver === id ? ' ativo' : ''}" data-ctr-ver="${id}" aria-pressed="${ver === id}"><small>${rotulo}</small><b>${n}</b><span>${texto}</span></button>`;
      const recorte = minhas ? `da ${nomeSecretaria(minhas[0])}` : sec ? `da ${sec === '-' ? 'Administração' : nomeSecretaria(sec)}` : 'da prefeitura';
      const filtroPasta = minhas ? '' : `<label class="ctr-filtro">Secretaria <select data-ctr-sec aria-label="Secretaria">
          <option value="">Todas</option>${(GC.data.areas || []).map((a) => `<option value="${esc(a.id)}"${sec === a.id ? ' selected' : ''}>${esc(a.nome)}</option>`).join('')}<option value="-"${sec === '-' ? ' selected' : ''}>Administração</option>
        </select></label>`;
      const cartao = (c) => `<li><button type="button" class="ctr-item${sel && sel.id === c.id ? ' aberto' : ''}" data-ctr-id="${esc(c.id)}" aria-expanded="${!!(sel && sel.id === c.id)}">
          <span class="ctr-item-topo">${etiqueta(c)}<small>${esc(GC.contratos.TIPOS[c.tipo])} · nº ${esc(c.numero)}</small></span>
          <b>${esc(c.objeto)}</b>
          <small class="ctr-item-quem">${esc(c.empresa)} · ${esc(nomeArea(c.area))}</small>
          <span class="ctr-item-porque">${esc(c.porque)}</span>
          <span class="ctr-item-valor">${mi(c.valorAtualMi)}</span>
        </button></li>`;
      const vazio = `<p class="painel-vazio">Nenhum contrato ${ver === 'todos' ? 'vigente' : 'nesta lista'} ${recorte}.</p>`;
      if (rota.licitacoes && GC.licitacoes) {
        el.innerHTML = telaLicitacoes(opcoes, recorte, filtroPasta);
        if (refocar) { const alvo = el.querySelector(refocar); if (alvo) alvo.focus({ preventScroll: true }); refocar = null; }
        return;
      }
      el.innerHTML = `
        <header class="sec-topo ctr-topo">
          <div>
            <h2>${ic('file-certificate')} Contratos</h2>
            <p>O que vence, quem está fora do SLA e quanto já foi aditivado, ${recorte}.</p>
            <details class="ctr-ajuda"><summary>${ic('info-circle')} De onde vêm estes dados</summary>
              <p>Serviços e fornecimentos vêm do cadastro de contratos; os de obra, da tela de obras (mesmo valor, pago, empresa e prazo); a concessão de ônibus, da frota (disponibilidade e multa). O SLA é o do último mês fechado. O limite de aditivos é o da Lei 14.133 (25%, ou 50% em reforma de edifício). Vencimento a 90 dias pede uma decisão: prorrogar, licitar, contratar em emergência ou encerrar; o sistema não renova nada sozinho.</p>
            </details>
          </div>
          <span class="ctr-topo-acoes">${GC.licitacoes ? `<button type="button" class="btn-sec" data-ctr-licitacoes>${ic('gavel')} <span class="ctr-rot">Licitações</span></button>` : ''}<a class="btn-sec" href="#/orcamento${minhas ? `/${esc(minhas[0])}` : ''}">${ic('building-bank')} <span class="ctr-rot">Abrir o orçamento</span></a><button type="button" class="btn-sec btn-maia-tela" data-maia="Quais contratos vencem nos próximos 90 dias?" aria-label="Vencimentos, com a Maia" title="Vencimentos, com a Maia"><i class="ti ti-sparkles" aria-hidden="true"></i> <span class="ctr-rot">Vencimentos, com a Maia</span></button></span>
        </header>
        ${filtroPasta ? `<div class="ctr-barra-filtros">${filtroPasta}</div>` : ''}
        <div class="ctr-kpis" role="group" aria-label="Números do recorte: escolha um para filtrar a lista">
          ${kpi('todos', 'Vigentes', r.vigentes, mi(r.valorMi))}
          ${kpi('vencendo', 'Vencem em 90 dias', r.vence90.length + r.obrasAlemDaVigencia.length, r.obrasAlemDaVigencia.length ? `${plural(r.obrasAlemDaVigencia.length, 'obra passa', 'obras passam')} da vigência` : `${r.vence60.length} em 60 dias`, r.vence60.length ? 'atencao' : '')}
          ${kpi('sem_decisao', 'Sem decisão', r.semEncaminhamento.length + r.obrasAlemDaVigencia.length, r.semEncaminhamento.length ? 'prorrogar, licitar ou encerrar' : 'nada pendente', r.precisamDecisao.length ? 'critico' : 'bom')}
          ${kpi('sem_cobertura', 'Sem substituto a tempo', r.semCobertura.length, r.semCobertura.length ? 'licitação tarde ou não aberta' : 'todos cobertos', r.semCobertura.length ? 'critico' : 'bom')}
          ${kpi('fora_sla', 'Fora do SLA', r.foraSla.length, r.foraSla.length ? `${r.foraSla.filter((c) => c.mesesForaSla >= 2).length} há 2 meses ou mais` : 'todos na meta', r.foraSla.length ? 'ruim' : 'bom')}
          ${kpi('aditivo', `${T('aditivo', 'Aditivo')} acima de 20%`, r.aditivoAlto.length, 'perto do limite legal', r.aditivoAlto.length ? 'atencao' : '')}
          <div class="ctr-kpi so-numero"><small>Multas e ${T('glosa', 'glosas')} no ano</small><b>${mil(r.multasMil + r.glosasMil)}</b><span>${mil(r.multasMil)} em multas · ${mil(r.glosasMil)} em glosas</span></div>
        </div>
        <div class="ctr-colunas${sel ? ' com-ficha' : ''}">
          <section class="rel-cartao ctr-lista" aria-labelledby="ctr-lista-titulo">
            <div class="ctr-lista-topo">
              <h3 id="ctr-lista-titulo">${esc(TITULO_VER[ver])} <small>${plural(lista.length, 'contrato', 'contratos')}, do mais urgente para o menos</small></h3>
              <span class="ctr-abas" role="group" aria-label="Tipo">${[['todos', 'Todos'], ['obras', 'Só obras']].map(([id, rot]) => `<button type="button" class="ctr-aba${(id === 'obras') === (ver === 'obras') ? ' ativo' : ''}" data-ctr-ver="${id}" aria-pressed="${(id === 'obras') === (ver === 'obras')}">${rot}</button>`).join('')}</span>
            </div>
            ${lista.length ? `<ul class="ctr-itens">${lista.map(cartao).join('')}</ul>` : vazio}
          </section>
          ${sel ? `<div class="ctr-veu" data-ctr-fechar aria-hidden="true"></div>${ficha(sel, hoje)}` : `<aside class="rel-cartao ctr-aside">${aside(r)}</aside>`}
        </div>`;
      if (refocar) { const alvo = el.querySelector(refocar); if (alvo) alvo.focus({ preventScroll: true }); refocar = null; }
    }

    // Sem ficha aberta: o que pede decisão agora (o "roteiro" do dia).
    function aside(r) {
      const l = r.precisamDecisao.slice(0, 5);
      return `<h3>${ic('flag')} Pede decisão agora</h3>
        ${l.length ? `<ul class="ctr-decidir">${l.map((c) => `<li><button type="button" class="ctr-link" data-ctr-id="${esc(c.id)}">${esc(c.objeto)}</button><small>${esc(c.porque)}</small></li>`).join('')}</ul>` : '<p class="painel-vazio">Nenhum contrato pede decisão agora.</p>'}
        <p class="ctr-legenda">Escolha um contrato para ver a ficha, o SLA dos 12 meses e a linha do tempo.</p>`;
    }

    // Decidir o vencimento: a partir de 90 dias, quatro saídas com uma linha de efeito. "Prorrogar" só aparece quando cabe
    // na vigência máxima e avisa se o SLA está abaixo da meta. Quem não pode decidir vê a situação, sem botões.
    function blocoDecisao(c) {
      const pede = c.tipo !== 'obra' && c.situacao !== 'encerrado' && c.diasParaVencer <= GC.contratos.JANELA_90;
      if (!pede) return '';
      const msg = aviso ? `<p class="ctr-msg ${aviso.ok ? 'ok' : 'erro'}" role="status" tabindex="-1">${esc(aviso.texto)}</p>` : '';
      const atual = c.encaminhamento;
      const feita = atual ? `<p class="ctr-ok">${ic('circle-check')} Decisão registrada: <b>${esc(GC.contratos.SAIDAS[atual.saida])}</b>${atual.previsto ? `, novo contrato em ${dataBr(atual.previsto)}` : ''}${atual.quemNome ? ` · ${esc(atual.quemNome)}` : ''}.${atual.obs ? ` ${esc(atual.obs)}` : ''}</p>` : '';
      if (!pode('encaminhar', c)) {
        return atual ? `${feita}${msg}` : `<div class="ctr-decisao"><h4>${ic('flag')} Vencimento sem decisão</h4><p>Faltam ${plural(Math.max(0, c.diasParaVencer), 'dia', 'dias')}. Quem decide é a ${esc(nomeSecretaria(c.area))} (ou o gestor geral): prorrogar, nova licitação, contratação emergencial ou encerrar.</p></div>${msg}`;
      }
      const saidas = Object.entries(GC.SAIDAS_CONTRATO || {}).filter(([id]) => id !== 'prorrogar' || c.podeProrrogar);
      const escolhida = saida && GC.SAIDAS_CONTRATO[saida] ? saida : null;
      const sx = escolhida ? GC.SAIDAS_CONTRATO[escolhida] : null;
      const form = sx ? `<form class="ctr-form" data-ctr-form>
          <p class="ctr-form-efeito">${esc(sx.efeito)}${escolhida === 'prorrogar' && c.foraSla ? ` Atenção: o SLA está em ${c.slaPct}%, abaixo da meta de ${c.metaSlaPct}% há ${plural(c.mesesForaSla, 'mês', 'meses')}.` : ''}</p>
          ${sx.data ? `<label>Novo contrato a partir de <input type="date" name="previsto" min="${GC.relogio.hoje}" value="${esc(c.fimVigencia >= GC.relogio.hoje ? c.fimVigencia : GC.relogio.hoje)}" required></label>` : ''}
          <label class="ctr-form-largo">${sx.obs ? 'Por quê (obrigatório)' : 'Observação (opcional)'} <textarea name="obs" rows="2" maxlength="400"${sx.obs ? ' required' : ''}></textarea></label>
          <span class="ctr-form-acoes"><button type="submit" class="btn-sec principal">Registrar a decisão</button><button type="button" class="btn-sec" data-ctr-saida="">Cancelar</button></span>
        </form>` : '';
      return `<div class="ctr-decisao${atual ? ' feita' : ''}">
          <h4>${ic('flag')} ${atual ? 'Trocar a decisão do vencimento' : 'Decidir o vencimento'}</h4>
          ${atual ? feita : `<p>Faltam ${plural(Math.max(0, c.diasParaVencer), 'dia', 'dias')} e ainda não há decisão.${c.podeProrrogar ? '' : ' Prorrogar não cabe: passa da vigência máxima da lei.'}</p>`}
          <div class="ctr-saidas" role="group" aria-label="Saídas do vencimento">${saidas.map(([id, x]) => `<button type="button" class="ctr-saida${escolhida === id ? ' ativo' : ''}" data-ctr-saida="${id}" aria-pressed="${escolhida === id}"><b>${esc(x.nome)}</b><small>${esc(x.efeito)}</small></button>`).join('')}</div>
          ${form}${msg}
        </div>`;
    }

    function ficha(c, hoje) {
      const fiscal = nomeUsuario(c.fiscalId);
      const gestor = nomeUsuario(c.gestorId);
      const linhas = [
        ['Empresa', esc(c.empresa)],
        ['Tipo', `${esc(GC.contratos.TIPOS[c.tipo])} · ${esc(GC.contratos.MODALIDADES[c.modalidade] || c.modalidade)}`],
        ['Secretaria', esc(nomeSecretaria(c.area))],
        ['Gestor', gestor ? esc(gestor) : '—'],
        ['Fiscal', fiscal ? esc(fiscal) : 'a designar'],
        [T('vigencia', 'Vigência'), `${dataBr(c.inicio)} a ${dataBr(c.fimVigencia)}${c.situacao !== 'encerrado' ? ` <small>(${c.diasParaVencer >= 0 ? `faltam ${plural(c.diasParaVencer, 'dia', 'dias')}` : `venceu há ${plural(-c.diasParaVencer, 'dia', 'dias')}`})</small>` : ''}`],
      ];
      if (c.vigenciaMaxima) linhas.push(['Pode ir até', `${dataBr(c.vigenciaMaxima)} <small>(${c.podeProrrogar ? 'cabe mais uma prorrogação de 12 meses' : 'não cabe outra prorrogação'})</small>`]);
      const pagoPct = c.valorAtualMi ? Math.min(100, Math.round((c.pagoMi / c.valorAtualMi) * 100)) : 0;
      const prog = c.programa && GC.orcamento && GC.orcamento.programa ? GC.orcamento.programa(c.programa) : null;
      const progUnid = !prog && c.programa && GC.orcamento ? GC.orcamento.execucao({ area: c.programa }).areas[0] : null;
      const blocoObra = c.obra ? `<h4>A obra</h4>
          <p>${c.obra.avancoPct}% feitos, ${c.obra.gastoPct}% pagos. Entrega prevista para ${dataBr(c.obra.previsaoAtual)}${c.obra.previsaoAtual !== c.obra.previsaoOriginal ? ` (era ${dataBr(c.obra.previsaoOriginal)})` : ''}.</p>
          ${c.gastoAFrente ? `<p class="ctr-aviso">${ic('alert-triangle')} Pago à frente do feito: ${c.obra.gastoPct - c.obra.avancoPct} pontos acima. Confira a medição antes do próximo pagamento.</p>` : ''}
          ${c.precisaAditivoPrazo ? `<p class="ctr-aviso critica">${ic('calendar-exclamation')} A obra termina depois do fim da vigência: sem aditivo de prazo, o contrato vence com a obra aberta.</p>` : ''}
          <span class="ctr-ficha-acoes"><button type="button" class="btn-sec" data-ctr-obra="${esc(c.ligacoes.obra)}">${ic('map-pin')} Ver no mapa</button>${c.ligacoes.entrega ? `<a class="btn-sec" href="#/entregas">${ic('package')} Ver na agenda de entregas</a>` : ''}</span>` : '';
      const decisao = blocoDecisao(c);
      return `<section class="rel-cartao ctr-ficha" tabindex="-1" aria-labelledby="ctr-ficha-titulo">
          <header class="ctr-ficha-topo">
            <div>${etiqueta(c)}<small>${esc(GC.contratos.TIPOS[c.tipo])} · nº ${esc(c.numero)}</small></div>
            <h3 id="ctr-ficha-titulo">${esc(c.objeto)}</h3>
            <button type="button" class="ctr-fechar" data-ctr-fechar aria-label="Fechar a ficha" title="Fechar a ficha">${ic('x')}</button>
          </header>
          <p class="ctr-ficha-resumo">${esc(c.porque)}</p>
          ${c.riscoDea ? `<p class="ctr-aviso ctr-aviso-dea">${ic('receipt')} <span><b>Pode virar dívida de ${esc(GC.relogio.hoje.slice(0, 4))}: ${mi(c.riscoDea.valorMi)}.</b> ${esc(c.riscoDea.frase)} <a class="orc-link" href="#/orcamento/dea">Ver em exercícios anteriores</a></span></p>` : ''}
          ${(() => {
            const ps = GC.registroDEA ? GC.registroDEA.doContrato(c.id).filter((p) => !['negado', 'cancelado'].includes(p.status)) : [];
            return ps.length ? `<h4>Dívidas de anos anteriores <small>${ps.length === 1 ? '1 processo' : `${ps.length} processos`}</small></h4><ul class="ctr-dea-lista">${ps.map((p) => `<li><a class="orc-link" href="#/orcamento/dea:${encodeURIComponent(p.id)}">${p.competencia.slice(5, 7)}/${p.competencia.slice(0, 4)} · ${mi(p.valorReconhecidoMi != null ? p.valorReconhecidoMi : p.valorMi)}</a><small>${esc(GC.STATUS_DEA[p.status].nome)}</small></li>`).join('')}</ul>` : '';
          })()}
          ${decisao}
          ${blocoLicitacao(c)}
          <dl>${linhas.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
          <h4>Valor</h4>
          <div class="ctr-valores"><div><small>Original</small><b>${mi(c.valorOriginalMi)}</b></div><div><small>Com aditivos</small><b>${mi(c.valorAtualMi)}</b></div><div><small>Pago</small><b>${mi(c.pagoMi)}</b></div><div><small>Saldo</small><b>${mi(c.saldoMi)}</b></div></div>
          <div class="ctr-barra pago" role="img" aria-label="Pago ${pagoPct}% do valor"><i style="--v:${pagoPct}%"></i></div>
          ${c.aditivos.some((a) => a.tipo === 'valor') || c.tipo !== 'concessao' ? `<h4>${T('aditivo', 'Aditivos')} de valor <small>limite da lei</small></h4>${barraAditivo(c)}` : ''}
          ${c.aditivos.length ? `<ul class="ctr-aditivos">${c.aditivos.map((a) => `<li><b>${a.tipo === 'valor' ? `+ ${mi(a.valorMi)}` : a.tipo === 'prazo' ? `+ ${plural(a.dias, 'dia', 'dias')}` : 'Qualitativo'}</b> ${esc(a.motivo)} <small>${dataBr(a.em)}</small></li>`).join('')}</ul>` : ''}
          ${c.sla ? `<h4>${T('sla', 'SLA')} dos últimos 12 meses</h4>${graficoSla(c)}` : ''}
          ${c.multas.length || c.glosas.length || (c.glosasPropostas || []).length ? `<h4>Multas e ${T('glosa', 'glosas')}</h4><ul class="ctr-multas">${(c.glosasPropostas || []).map((g) => `<li><b>${mil(g.valorMil)}</b> glosa proposta pelo fiscal · ${esc(g.rotulo)}: ${esc(g.motivo)} <small>a conferir</small></li>`).join('')}${c.multas.map((m) => `<li><b>${mil(m.valorMil)}</b> multa · ${esc(m.rotulo)}: ${esc(m.motivo)} <small>${m.situacao === 'em_defesa' ? 'em defesa' : m.situacao === 'paga' ? 'paga' : 'aplicada'}${m.estimada ? ', estimada' : ''}</small></li>`).join('')}${c.glosas.map((g) => `<li><b>${mil(g.valorMil)}</b> glosa · ${esc(g.rotulo)}: ${esc(g.motivo)}</li>`).join('')}</ul>` : ''}
          ${blocoObra}
          ${prog || progUnid ? `<h4>Quem paga</h4><p><a class="ctr-link" href="#/orcamento/${esc(prog ? prog.area : progUnid.id)}${prog ? `/programa:${esc(prog.id)}` : ''}">${esc(prog ? prog.nome : progUnid.nome)}</a>: ${num((prog || progUnid).liquidadoPct)}% liquidado, ${mi((prog || progUnid).disponivelMi)} disponíveis para empenhar.</p>` : ''}
          <h4>Linha do tempo</h4>
          ${linhaDoTempo(c, hoje)}
          <span class="ctr-ficha-acoes"><button type="button" class="btn-sec btn-maia-tela" data-maia="${esc(`Como está o contrato de ${c.objeto}?`)}"><i class="ti ti-sparkles" aria-hidden="true"></i> Perguntar à Maia</button></span>
        </section>`;
    }

    el.addEventListener('click', (e) => {
      const sb = e.target.closest('[data-ctr-saida]');
      if (sb) {
        saida = sb.dataset.ctrSaida && sb.dataset.ctrSaida !== saida ? sb.dataset.ctrSaida : null;
        aviso = null;
        refocar = saida ? '.ctr-form textarea, .ctr-form input' : '.ctr-saida';
        return desenhar();
      }
      if (e.target.closest('[data-ctr-licitacoes]')) { refocar = '[data-ctr-voltar]'; return ir({ licitacoes: true, id: null, ver: null }); }
      if (e.target.closest('[data-ctr-voltar]')) { refocar = '[data-ctr-licitacoes]'; return ir({ licitacoes: false }); }
      const v = e.target.closest('[data-ctr-ver]');
      if (v) { refocar = `[data-ctr-ver="${v.dataset.ctrVer}"]`; return ir({ ver: v.dataset.ctrVer, id: null }); }
      if (e.target.closest('[data-ctr-fechar]')) { refocar = rota.id ? `[data-ctr-id="${CSS.escape(rota.id)}"]` : null; return ir({ id: null }); }
      const o = e.target.closest('[data-ctr-obra]');
      if (o) return aoVerObra(o.dataset.ctrObra);
      const it = e.target.closest('[data-ctr-id]');
      if (it) {
        const id = it.dataset.ctrId;
        refocar = '.ctr-ficha';
        return ir({ id: rota.id === id ? null : id });
      }
      return undefined;
    });
    el.addEventListener('submit', (e) => {
      const f = e.target.closest('[data-ctr-form]');
      if (!f || !rota.id) return;
      e.preventDefault();
      const fd = new FormData(f);
      depoisDeAgir(aoAgir('encaminhar', rota.id, { saida, previsto: fd.get('previsto') || null, obs: fd.get('obs') || '' }));
    });
    // Resultado de uma ação: a mensagem fica na ficha.
    function depoisDeAgir(r) {
      if (r && r.ok) { aviso = { ok: true, texto: `Decisão registrada: ${GC.SAIDAS_CONTRATO[r.evento.saida].nome}.` }; saida = null; }
      else aviso = { ok: false, texto: GC.erroFinancas ? GC.erroFinancas(r) : 'Não deu certo.' };
      refocar = '.ctr-msg';
      desenhar();
    }
    el.addEventListener('change', (e) => {
      const s = e.target.closest('[data-ctr-sec]');
      if (s) { refocar = '[data-ctr-sec]'; ir({ sec: s.value || null, id: null }); }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && rota.id) { e.stopPropagation(); refocar = `[data-ctr-id="${CSS.escape(rota.id)}"]`; ir({ id: null }); }
    });

    return {
      mostrar(r, c = {}) {
        if (!r || r.id !== rota.id) { saida = null; aviso = null; }
        rota = r || { tela: 'contratos' };
        ctx = c;
        desenhar();
        const f = el.querySelector('.ctr-ficha');
        if (f && rota.id && !celular() && f.scrollIntoView) f.scrollIntoView({ block: 'nearest' });
      },
      // Depois de uma ação vinda de fora (a janela de confirmação, outra aba, o "Desfazer"): o recado de confirmar sai.
      atualizar: () => {
        if (aviso && aviso.texto === (GC.ERROS_FINANCAS || {}).confirmar) {
          const c = rota.id && GC.contratos.buscar(rota.id);
          aviso = c && c.encaminhamento ? { ok: true, texto: `Decisão registrada: ${GC.SAIDAS_CONTRATO[c.encaminhamento.saida].nome}.` } : null;
          saida = null;
        }
        desenhar();
      },
    };
  };
})(window.GC = window.GC || {});
