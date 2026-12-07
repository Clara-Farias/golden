(function (GC) {
  // Abas Escolas, Professores, Merenda e Inclusão da Secretaria de Educação, a ficha da escola (folha à direita) e os
  // sinais de risco de evasão na Busca ativa. Os números vêm de js/educacao-escolas.js (GC.redeEscolas); as peças
  // (placa, nota, barra, passar demanda...) vêm de js/tela-educacao.js, que chama estas funções com `a` (a api dela).
  // O que fica no navegador, por cidade: gc.merendaEdu (remanejamentos), gc.manutEdu (pedidos encaminhados),
  // gc.diasEdu (sábados letivos planejados) e gc.riscoEdu (alunos postos em acompanhamento).
  if (typeof document === 'undefined') return;
  const E = () => GC.redeEscolas;
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dataExt = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${+d} de ${MESES[+m - 1]}${y !== '2026' ? ` de ${y}` : ''}`; };
  const reais = (v) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
  const umDec = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
  const centavos = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const SIT_LOT = { critica: ['critico', 'Falta muito'], atencao: ['atencao', 'Falta'], ok: ['ok', 'Completa'] };
  const SIT_MER = { sem: ['critico', 'Sem merenda'], pouco: ['atencao', 'Pouco estoque'], ok: ['ok', 'Normal'] };
  const SIT_DIAS = { risco: ['critico', 'Repor em janeiro'], repor: ['atencao', 'Repor até 18/12'], ok: ['ok', 'Fecha os 200 dias'] };
  const SIT_OBRA = { licitacao: ['atencao', 'Em licitação'], contratada: ['andando', 'Contratada'], em_obra: ['andando', 'Em obra'] };
  const st = { filtroEscolas: 'atencao', filtroLot: 'todos', filtroMer: 'atencao', filtroRisco: 'alto', todosRisco: false, todasEscolas: false };

  // Cada escola com o que pede atenção (o mesmo que a ficha mostra no topo, em curto).
  function marcas(a, r) {
    const M = {};
    const add = (id, tom, texto) => { (M[id] = M[id] || []).push({ tom, texto }); };
    const rotas = GC.redeEducacao ? GC.redeEducacao.rotasDoDia(a.ctx()) : [];
    rotas.filter((rt) => rt.situacao === 'parada' || rt.situacao === 'desvio').forEach((rt) => add(rt.escolaId, rt.situacao === 'parada' ? 'critico' : 'atencao', rt.situacao === 'parada' ? 'rota parada' : 'rota em desvio'));
    r.dias.fechadasHoje.forEach((l) => add(l.escolaId, 'critico', 'sem aula hoje'));
    r.merenda.escolas.filter((l) => l.situacao !== 'ok').forEach((l) => add(l.escolaId, l.situacao === 'sem' ? 'critico' : 'atencao', l.situacao === 'sem' ? 'sem merenda' : 'pouco estoque'));
    r.dias.escolas.filter((l) => l.situacao !== 'ok').forEach((l) => add(l.escolaId, l.situacao === 'risco' ? 'critico' : 'atencao', `repor ${l.faltaRepor} ${l.faltaRepor === 1 ? 'dia' : 'dias'}`));
    r.lotacao.escolas.filter((l) => l.situacao !== 'ok').forEach((l) => add(l.escolaId, l.situacao === 'critica' ? 'atencao' : 'neutro', 'falta professor em 2027'));
    r.inclusao.escolas.filter((l) => l.longeDoAee).forEach((l) => add(l.escolaId, 'neutro', 'sem sala de recursos perto'));
    r.obras.obras.forEach((o) => add(o.escolaId, 'neutro', o.situacao === 'em_obra' ? 'em obra' : 'obra em licitação'));
    r.obras.altas.forEach((p) => add(p.escolaId, 'atencao', p.nome.toLowerCase()));
    return M;
  }
  const chip = (m, a) => `<span class="edu-marca t-${m.tom}">${a.esc(m.texto)}</span>`;

  // ================= Escolas =================
  function escolas(a) {
    const c = a.ctx();
    const r = E().resumo(c, a.ov());
    const M = marcas(a, r);
    const todas = (GC.data.educacao.escolas || []).map((e) => ({ e, m: M[e.id] || [], rural: GC.redeEducacao ? GC.redeEducacao.rural(e) : false }))
      .sort((x, y) => y.m.filter((m) => m.tom === 'critico').length - x.m.filter((m) => m.tom === 'critico').length || y.m.length - x.m.length || y.e.alunos - x.e.alunos);
    const f = st.filtroEscolas;
    const passa = (x) => (f === 'atencao' ? x.m.some((m) => m.tom !== 'neutro') : f === 'rural' ? x.rural : f === 'sede' ? !x.rural : true);
    const lista = todas.filter(passa);
    let k = 0;
    todas.forEach((x) => { x.vis = passa(x) && (st.todasEscolas || k < 18); if (passa(x)) k++; });
    const nAtencao = todas.filter((x) => x.m.some((m) => m.tom !== 'neutro')).length;
    const dl = r.dias;
    const ti = r.integral;
    const ob = r.obras;
    const card = (x, i) => `<li${x.vis ? '' : ' hidden'} data-ini="${x.vis ? 1 : 0}" data-nome="${a.esc(`${x.e.nome} ${x.e.distrito || ''}`.toLowerCase())}" style="--i:${i}"><button type="button" class="edu-escola-cartao" data-edu="escola" data-id="${a.esc(x.e.id)}">
        <b>${a.esc(x.e.nome)}</b><small>${a.esc(x.e.distrito || '')} · ${a.plural(x.e.alunos, 'aluno', 'alunos')}${x.e.inep ? ` · INEP ${a.esc(x.e.inep)}` : ''}</small>
        ${x.m.length ? `<span class="edu-marcas">${x.m.slice(0, 4).map((m) => chip(m, a)).join('')}${x.m.length > 4 ? `<span class="edu-marca">+${x.m.length - 4}</span>` : ''}</span>` : '<span class="edu-marcas"><span class="edu-marca t-ok">em ordem</span></span>'}
        ${a.ic('chevron-right')}</button></li>`;
    const seg = `<span class="v2-seg p" role="group" aria-label="Quais escolas">${[['atencao', `Pedem atenção (${nAtencao})`], ['sede', 'Sede'], ['rural', 'Zona rural e distritos'], ['todas', `Todas (${todas.length})`]].map(([v, t]) => `<button type="button" data-edu="esc-filtro" data-v="${v}" aria-pressed="${f === v}">${t}</button>`).join('')}</span>`;
    const reporLista = [...dl.risco, ...dl.repor];
    return `
      <section class="cartao-escuro edu-abre">
        <div class="edu-abre-topo"><span class="ponto-vivo" aria-hidden="true"></span><span class="mono">${a.plural(todas.length, 'escola', 'escolas')} · clique numa para ver tudo dela</span></div>
        <h3><b data-contar="${nAtencao}">${a.fmt(nAtencao)}</b> ${nAtencao === 1 ? 'escola pede' : 'escolas pedem'} atenção da Secretaria</h3>
        <p>A ficha de cada escola junta o que hoje está espalhado: alunos e turmas, professores de 2027, merenda, prédio, dias letivos, rotas, aprendizagem e busca ativa. É a página para abrir antes de visitar a escola ou de receber a diretora.</p>
        <div class="edu-abre-chips">
          <span>${a.ic('tools-kitchen-2')} ${a.plural(r.merenda.sem.length, 'escola sem merenda', 'escolas sem merenda')} hoje</span>
          <span>${a.ic('calendar-x')} ${a.plural(reporLista.length, 'escola precisa', 'escolas precisam')} repor dias letivos</span>
          <span>${a.ic('crane')} ${a.plural(ob.obras.length, 'obra', 'obras')} e ${a.plural(ob.abertos.length, 'pedido de manutenção', 'pedidos de manutenção')}</span>
          <span>${a.ic('clock-hour-4')} ${a.fmt(ti.integrais)} em tempo integral</span>
        </div>
      </section>
      <section class="painel-card edu-escolas"><h3>As escolas <small>as que pedem atenção primeiro</small></h3>
        <div class="edu-escolas-topo">${seg}<label class="edu-busca">${a.ic('search')}<span class="p-so-leitor">Procurar escola</span><input type="search" class="edu-busca-escola" placeholder="Procurar pelo nome ou distrito" autocomplete="off"></label></div>
        <ul class="edu-escolas-lista">${todas.map(card).join('')}</ul>
        <p class="edu-busca-vazio" hidden>Nenhuma escola com esse nome nesta lista.</p>
        ${lista.length > 18 ? `<button type="button" class="link-mais" data-edu="esc-todas">${st.todasEscolas ? 'Mostrar menos' : `Mostrar todas as ${lista.length}`}</button>` : ''}
      </section>
      <div class="edu-grade">
        <section class="painel-card edu-dias"><h3>Dias letivos de 2026 <small>os 200 dias da lei, escola por escola</small></h3>
          <div class="edu-dias-num">
            <div><b>${a.fmt(dl.ateHoje)}</b><small>dias dados até hoje</small></div>
            <div><b>${a.fmt(dl.restantes)}</b><small>dias até ${a.esc(dataExt(dl.calendario.fim))}</small></div>
            <div><b>${a.fmt(dl.sabados)}</b><small>${dl.sabados === 1 ? 'sábado livre' : 'sábados livres'} para repor</small></div>
          </div>
          ${reporLista.length ? `<ul class="edu-acao-lista">${reporLista.slice(0, 7).map((l) => `<li>
              <div><b>${a.esc(a.nomeCurto(l.escola))}</b> <small>${a.esc(l.lugar)}</small>${a.sit(...SIT_DIAS[l.situacao])}
                <p>${a.plural(l.perdidos, 'dia perdido', 'dias perdidos')} no ano${l.motivoPrincipal ? `, mais por ${a.esc(l.motivoPrincipal)}` : ''}; ${a.plural(l.repostos, 'reposto', 'repostos')}${l.planejados ? ` e ${a.plural(l.planejados, 'sábado planejado', 'sábados planejados')}` : ''}. Faltam <b>${a.plural(l.faltaRepor, 'dia', 'dias')}</b> para chegar a 200.</p></div>
              <div class="edu-acoes"><button type="button" class="btn-acao" data-edu="dias-sabado" data-id="${a.esc(l.escolaId)}">${a.ic('calendar-plus')} Planejar sábado letivo</button><button type="button" class="link-mais" data-edu="escola" data-id="${a.esc(l.escolaId)}">Ficha</button></div></li>`).join('')}</ul>`
            : a.htmlCalmo('Todas as escolas fecham os 200 dias no calendário.')}
          ${dl.porMotivo.length ? `<p class="edu-rodape">Por que se perdeu aula no ano: ${dl.porMotivo.slice(0, 4).map((m) => `${a.esc(m.nome)} (${a.fmt(m.dias)} dias-escola)`).join(', ')}.</p>` : ''}
          ${reporLista.length ? `<div class="edu-acoes">${a.botaoDemanda('Plano de reposição', 'Fechar o plano de reposição dos dias letivos de 2026', reporLista.map((l) => `${l.escola}: ${l.faltaRepor} dias`).join('; '))}</div>` : ''}
        </section>
        <section class="painel-card edu-integral"><h3>Tempo integral <small>meta 6 do Plano Municipal de Educação</small></h3>
          <ul class="edu-metas">
            <li><span>Escolas em tempo integral <small>meta: ${ti.meta.escolasPct}%</small></span><b>${a.pct(ti.pctEscolas)}</b>${a.barra(ti.pctEscolas, 100, ti.metaEscolasOk ? '' : 'baixa')}<i class="edu-meta-marca" style="left:${ti.meta.escolasPct}%"></i><small>${a.fmt(ti.integrais)} de ${a.fmt(ti.escolas)}${ti.metaEscolasOk ? ' · meta cumprida' : ` · faltam ${a.fmt(ti.faltamEscolas)}`}</small></li>
            <li><span>Alunos em tempo integral <small>meta: ${ti.meta.alunosPct}%</small></span><b>${a.pct(ti.pctAlunos)}</b>${a.barra(ti.pctAlunos, 100, ti.metaAlunosOk ? '' : 'baixa')}<i class="edu-meta-marca" style="left:${ti.meta.alunosPct}%"></i><small>${a.fmt(ti.alunos)} alunos${ti.metaAlunosOk ? ' · meta cumprida' : ''}</small></li>
          </ul>
          <p class="edu-rodape">${ti.metaAlunosOk && !ti.metaEscolasOk ? `A meta de alunos já foi batida com as escolas grandes da sede; a de escolas depende das pequenas da zona rural: só ${a.fmt(ti.ruraisIntegrais)} das ${a.fmt(ti.rurais)} são integrais.` : `${a.fmt(ti.ruraisIntegrais)} das ${a.fmt(ti.rurais)} escolas da zona rural são integrais.`}</p>
          ${ti.obra ? `<p class="edu-real">${a.ic('crane')}<span>Em construção: a escola de tempo integral <b>Dr. Geraldo Gomes de Azevedo</b>, na sede (${a.esc(ti.obra.licitacao)}).</span></p>` : ''}
          <h4 class="edu-sub">Próximas candidatas</h4>
          <ul class="edu-mini">${ti.candidatas.slice(0, 6).map((l) => `<li><button type="button" class="link-mais" data-edu="escola" data-id="${a.esc(l.escolaId)}">${a.esc(a.nomeCurto(l.escola))}</button><span>${a.esc(l.lugar)} · ${a.plural(l.alunos, 'aluno', 'alunos')} · ${a.esc(l.porque)}</span></li>`).join('')}</ul>
          <p class="edu-rodape">${a.ic('tools-kitchen-2')} Cada escola nova em tempo integral serve 3 refeições por dia; o PNAE paga R$ ${centavos(ti.merenda.perCapita)} por aluno ao dia no integral.</p>
        </section>
      </div>
      <section class="painel-card edu-obras"><h3>Obras e manutenção <small>o prédio de cada escola</small></h3>
        <div class="edu-grade">
          <div>
            <h4 class="edu-sub">Obras</h4>
            ${ob.obras.length ? `<ul class="edu-obras-lista">${ob.obras.map((o) => `<li><div class="edu-pedido-topo"><b>${a.esc(o.escola)}</b>${a.sit(...SIT_OBRA[o.situacao])}</div>
                <p>${a.esc(o.tipo)} · ${a.esc(o.lugar)} · ${a.plural(o.alunos, 'aluno', 'alunos')}</p>
                ${o.situacao === 'em_obra' ? `<span class="edu-obra-barra">${a.barra(o.pct)}<small>${o.pct}% feito${o.previsao ? ` · previsão: ${a.esc(MESES[+o.previsao.slice(5, 7) - 1])} de ${o.previsao.slice(0, 4)}` : ''}</small></span>` : ''}
                ${o.ondeEstudam ? `<p class="edu-rodape">Durante a obra: ${a.esc(o.ondeEstudam)}.</p>` : ''}
                <small class="edu-min">${a.esc(o.licitacao)}${o.abertura ? `, aberta em ${a.esc(a.dataCurta(o.abertura))}` : ''}</small></li>`).join('')}</ul>${a.nota(true, 'obras em licitação reais; a situação de hoje é simulada')}`
              : a.htmlCalmo('Nenhuma obra em escola agora.')}
          </div>
          <div>
            <h4 class="edu-sub">Pedidos de manutenção <small>${a.plural(ob.abertos.length, 'aberto', 'abertos')} · cerca de ${a.esc(reais(ob.custoAberto))}</small></h4>
            <ul class="edu-manut">${ob.pedidos.slice(0, 8).map((p) => `<li class="${p.situacao !== 'aberto' ? 'feito' : ''}">
                <div><b>${a.esc(p.nome)}</b> <small>${a.esc(a.nomeCurto(p.escola))} · ${a.esc(p.lugar)}</small>${p.prioridade === 'alta' && p.situacao === 'aberto' ? a.sit('critico', 'Urgente') : ''}
                  <p>Aberto há ${a.plural(p.dias, 'dia', 'dias')} · ${a.esc(p.quem)}${p.liga === 'merenda' ? ' · afeta a merenda' : p.liga === 'inclusao' ? ' · acessibilidade' : ''}</p></div>
                ${p.situacao === 'aberto' ? `<button type="button" class="btn-acao" data-edu="manut-enc" data-id="${a.esc(p.id)}">${a.ic('send')} Encaminhar</button>` : `<span class="edu-min">${a.ic('check')} encaminhado</span>`}</li>`).join('')}</ul>
            ${ob.abertos.length ? `<div class="edu-acoes">${a.botaoDemanda('Passar a lista à Infraestrutura', 'Consertos urgentes nas escolas', ob.altas.map((p) => `${p.escola}: ${p.nome} (${p.dias} dias)`).join('; '))}</div>` : ''}
          </div>
        </div>
      </section>
      ${a.rodape([['Escolas, endereços e matrículas: Censo Escolar 2025 (INEP)', r.integral.real], ['200 dias letivos e 800 horas: LDB, art. 24', true], ['Meta 6 do Plano Municipal de Educação (Lei nº 22/2015)', r.integral.real], ['Obras: licitações de 2026 (TCE-CE)', r.obras.real && r.obras.obras.length > 0], ['Calendário de 2026, dias perdidos, escolas integrais, situação das obras e pedidos de manutenção: simulados', false]].filter((x) => x[1] !== false || /simulados/.test(x[0])))}`;
  }

  // ================= Professores =================
  function professores(a) {
    const c = a.ctx();
    const l = E().lotacao(c);
    const sel = l.seletivo;
    const filt = st.filtroLot;
    const lugares = l.porLugar.filter((p) => p.faltaProfessores + p.faltaMonitores > 0);
    const onde = l.escolas.filter((x) => x.situacao !== 'ok' && (filt === 'todos' || x.lugar === filt)).sort((x, y) => (y.faltaProfessores + y.faltaMonitores) - (x.faltaProfessores + x.faltaMonitores));
    const maxF = Math.max(1, ...l.porFuncao.map((f) => f.precisa));
    const item = (i) => (i.aulas != null ? `${i.aulas} aulas de ${i.nome.replace('PEB II · ', '')}` : `${Math.max(1, Math.round(i.falta))} ${i.funcao === 'monitor' ? (Math.round(i.falta) === 1 ? 'monitor' : 'monitores') : i.funcao === 'eja' ? 'de EJA' : `de ${i.nome.replace('PEB I · ', '').toLowerCase()}`}`);
    const custo = l.custo;
    return `
      <section class="cartao-escuro edu-abre">
        <div class="edu-abre-topo"><span class="ponto-vivo" aria-hidden="true"></span><span class="mono">Lotação de ${l.ano} · seletivo nº ${a.esc(sel.numero)}: ${a.esc(sel.faseNome.toLowerCase())}</span></div>
        <h3>Para ${l.ano}, ainda faltam <b data-contar="${l.falta.professores}">${a.fmt(l.falta.professores)}</b> professores e ${a.fmt(l.falta.monitores)} monitores depois do seletivo</h3>
        <p>A rede precisa de ${a.fmt(l.necessidade.professores)} professores para as ${a.fmt(l.necessidade.turmas)} turmas de ${l.ano} e de ${a.fmt(l.necessidade.monitores)} monitores para os alunos com deficiência. Ficam ${a.fmt(l.efetivos2027)} efetivos; o seletivo cobre ${a.fmt(sel.professores)} professores e ${a.fmt(sel.monitores)} monitores. O que sobra está concentrado nas escolas mais longe, onde menos candidatos escolhem a vaga.</p>
        <div class="edu-abre-chips">
          <span>${a.ic('users')} ${a.pct(l.quadro2026.pctTemporario)} dos professores de 2026 são temporários</span>
          ${l.concurso.mp ? `<span>${a.ic('gavel')} MP recomendou concurso para ${a.fmt(l.concurso.mp.cargos)} cargos efetivos vagos</span>` : ''}
          <span>${a.ic('school')} ${a.plural(l.falta.escolas, 'escola ainda sem o quadro completo', 'escolas ainda sem o quadro completo')}</span>
        </div>
      </section>
      <div class="edu-placas">
        ${a.placa('ceu', `Precisa em ${l.ano}`, a.fmt(l.necessidade.professores), `professores para ${a.fmt(l.necessidade.turmas)} turmas · ${a.fmt(l.necessidade.monitores)} monitores`)}
        ${a.placa('menta', 'Efetivos que ficam', a.fmt(l.efetivos2027), `${a.fmt(l.aposentam)} se aposentam · ${a.fmt(l.quadro2026.efetivos)} em 2026`)}
        ${a.placa('lavanda', `Seletivo nº ${sel.numero}`, a.fmt(sel.vagas), `vagas temporárias · ${a.esc(sel.faseNome.toLowerCase())}`, sel.real ? a.nota(true, 'edital real') : '')}
        ${a.placa(l.falta.professores ? 'pessego' : 'menta', 'Ainda faltam', a.fmt(l.falta.professores + l.falta.monitores), `${a.fmt(l.falta.professores)} professores · ${a.fmt(l.falta.monitores)} monitores`)}
      </div>
      <div class="edu-grade">
        <div class="edu-coluna-dir">
        <section class="painel-card edu-funcoes"><h3>Por função <small>precisa, efetivos, seletivo e o que falta</small></h3>
          <div class="v2-tbl-caixa"><table class="v2-tbl edu-tbl"><thead><tr><th>Função</th><th class="n">Precisa</th><th class="n so-largo">Efetivos</th><th class="n so-largo">Seletivo</th><th class="n">Falta</th><th class="so-largo" aria-label="Cobertura"></th></tr></thead><tbody>
            ${l.porFuncao.map((f) => `<tr><td class="t"><b>${a.esc(f.nome.replace(/^PEB (I|II) · /, ''))}</b><small>${a.esc(f.nome.startsWith('PEB') ? f.nome.split(' · ')[0] : f.grupo === 'monitor' ? 'nível médio' : 'professor')}</small></td><td class="n">${a.fmt(f.precisa)}</td><td class="n so-largo">${a.fmt(f.efetivos)}</td><td class="n so-largo">${a.fmt(f.seletivo)}</td><td class="n">${f.falta ? `<b class="edu-falta">${a.fmt(f.falta)}</b>` : '0'}</td>
              <td class="so-largo"><span class="edu-empilha" title="Efetivos, seletivo e falta" style="--max:${maxF}"><i class="ef" style="width:${(f.efetivos / maxF) * 100}%"></i><i class="sel" style="width:${(f.seletivo / maxF) * 100}%"></i><i class="fa" style="width:${(f.falta / maxF) * 100}%"></i></span></td></tr>`).join('')}
          </tbody></table></div>
          <p class="edu-legenda"><span><i class="ef"></i>efetivos</span><span><i class="sel"></i>seletivo</span><span><i class="fa"></i>falta</span></p>
          <p class="edu-rodape">PEB II em professores de 40 horas (cerca de ${l.horasAula} aulas por semana), pela carga de cada área nos anos finais; no tempo integral, a carga é 1,5 vez maior.</p>
        </section>
        <section class="painel-card edu-concurso"><h3>Efetivo ou temporário <small>o que o MP cobra</small></h3>
          ${l.concurso.mp ? `<p class="edu-real">${a.ic('gavel')}<span>Em ${a.esc(dataExt(l.concurso.mp.data))}, a ${a.esc(l.concurso.mp.quem)} recomendou concurso para <b>${a.fmt(l.concurso.mp.cargos)} cargos efetivos vagos</b> na Prefeitura e o fim do temporário em função permanente.</span></p>` : ''}
          <ul class="edu-metas">
            <li><span>Temporários em 2026</span><b>${a.pct(l.quadro2026.pctTemporario)}</b>${a.barra(l.quadro2026.pctTemporario, 100, 'baixa')}<small>${a.fmt(l.quadro2026.temporarios)} de ${a.fmt(l.quadro2026.professores)} professores</small></li>
            <li><span>Temporários em ${l.ano}, sem concurso</span><b>${a.pct(l.concurso.pctTemporario2027)}</b>${a.barra(l.concurso.pctTemporario2027, 100, 'baixa')}<small>cargos efetivos que faltam na Educação: cerca de ${a.fmt(l.concurso.cargosEducacao)}</small></li>
          </ul>
          <p class="edu-rodape">O seletivo resolve 2027, mas o contrato temporário acaba todo dezembro: a escola recomeça o ano com professor novo e a turma perde o vínculo. O concurso tira isso do calendário.</p>
          <div class="edu-acoes">${a.botaoDemanda('Levar ao prefeito: concurso da Educação', 'Levar ao prefeito a proposta de concurso para os cargos efetivos vagos da Educação', `Cerca de ${l.concurso.cargosEducacao} cargos efetivos vagos na Educação; ${l.quadro2026.pctTemporario}% de temporários em 2026.${l.concurso.mp ? ` Recomendação do MP de ${a.dataCurta(l.concurso.mp.data)}/2026 (${l.concurso.mp.cargos} cargos na Prefeitura).` : ''}`)}
            <button type="button" class="btn-acao" data-edu-aba="oficios">${a.ic('mail')} Responder ao MP</button></div>
        </section>
        </div>
        <div class="edu-coluna-dir">
        <section class="painel-card edu-onde"><h3>Onde ainda falta <small>depois do seletivo</small></h3>
          <span class="v2-seg p" role="group" aria-label="Lugar">${[['todos', 'Todos'], ...lugares.slice(0, 4).map((p) => [p.nome, p.nome])].map(([v, t]) => `<button type="button" data-edu="lot-filtro" data-v="${a.esc(v)}" aria-pressed="${filt === v}">${a.esc(t)}</button>`).join('')}</span>
          ${onde.length ? `<ul class="edu-acao-lista">${onde.slice(0, 7).map((x) => `<li><div><button type="button" class="link-mais edu-escola-link" data-edu="escola" data-id="${a.esc(x.escolaId)}">${a.esc(a.nomeCurto(x.escola))}</button> <small>${a.esc(x.lugar)}</small>${a.sit(...SIT_LOT[x.situacao])}
              <p>${x.itens.map(item).map(a.esc).join(' · ')}</p></div></li>`).join('')}</ul>
            <div class="edu-acoes">${a.botaoDemanda('Convocar do cadastro reserva', `Convocar do cadastro reserva do seletivo ${sel.numero} para as escolas sem quadro completo em ${l.ano}`, onde.slice(0, 10).map((x) => `${x.escola} (${x.lugar}): ${x.itens.map(item).join(', ')}`).join('; '))}</div>`
            : a.htmlCalmo('O quadro de 2027 fecha com o seletivo.')}
          <ul class="edu-barras">${lugares.slice(0, 6).map((p) => `<li><span>${a.esc(p.nome)}</span>${a.barra(p.faltaProfessores + p.faltaMonitores, lugares[0].faltaProfessores + lugares[0].faltaMonitores)}<b>${a.fmt(p.faltaProfessores + p.faltaMonitores)}</b></li>`).join('')}</ul>
        </section>
              <section class="painel-card edu-custo"><h3>Quanto custa <small>estimativa</small></h3>
          <dl class="edu-kv">
            <div><dt>Piso do magistério em 2026 (40 h)</dt><dd>R$ ${custo.piso.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} ${a.nota(true, 'MEC')}</dd></div>
            <div><dt>Seletivo de ${l.ano}, por ano (piso proporcional e encargos)</dt><dd>≈ ${a.mi(custo.seletivoAno)}</dd></div>
            <div><dt>Folha dos professores em ${l.ano}</dt><dd>≈ ${a.mi(custo.folhaProfessores)}</dd></div>
            ${custo.receitaFundeb ? `<div><dt>Fundeb estimado (matrículas × valor mínimo por aluno)</dt><dd>≈ ${a.mi(custo.receitaFundeb)}</dd></div>
            <div><dt>Mínimo de 70% do Fundeb nos salários</dt><dd>≈ ${a.mi(custo.minimo70)} ${a.nota(true, 'Lei 14.113/2020')}</dd></div>` : ''}
          </dl>
          ${custo.pctFundeb ? `<p class="edu-rodape">A folha estimada dos professores equivale a ${a.pct(custo.pctFundeb)} do Fundeb estimado: ${custo.pctFundeb >= 70 ? 'o mínimo de 70% está cumprido com folga; o resto da folha sai dos 25% da educação.' : 'abaixo do mínimo de 70%, o que exigiria rever a aplicação.'}</p>` : ''}
        </section>
              </div>
      </div>
      ${a.rodape([[sel.real ? 'Seletivo nº 05/2026: 688 vagas temporárias, funções e inscrições de 12 a 25/11 (edital)' : 'Seletivo da demonstração', sel.real], ['Recomendação do MP de 09/07/2026: concurso para 1.050 cargos efetivos vagos', !!l.concurso.mp], ['Piso de 2026 (R$ 5.130,63) e 70% do Fundeb nos salários (Lei nº 14.113/2020)', true], ['Turmas, quadro de 2026, efetivos, divisão do seletivo por função e escola, custos: simulados', false]].filter((x) => x[1] !== false || /simulados/.test(x[0])))}`;
  }

  // ================= Merenda =================
  function merenda(a) {
    const c = a.ctx();
    const m = E().merenda(c, a.ov().merenda);
    const f = st.filtroMer;
    const lista = f === 'atencao' ? m.escolas.filter((l) => l.situacao !== 'ok') : m.escolas.slice(0, 24);
    const dias = (n) => (n === 0 ? '<b class="edu-falta">0</b>' : n <= 2 ? `<b class="edu-pouco">${n}</b>` : String(n));
    const af = m.pnae;
    return `
      <section class="cartao-escuro edu-abre">
        <div class="edu-abre-topo"><span class="ponto-vivo" aria-hidden="true"></span><span class="mono">Merenda de hoje · ${a.fmt(m.refeicoesDia)} refeições por dia na rede</span></div>
        <h3>${m.sem.length ? `<b data-contar="${m.sem.length}">${a.fmt(m.sem.length)}</b> ${m.sem.length === 1 ? 'escola está' : 'escolas estão'} sem merenda hoje` : 'Todas as escolas com merenda hoje'}</h3>
        <p>${m.sem.length ? `${m.sem.map((l) => `${a.nomeCurto(l.escola)} (${l.motivo})`).slice(0, 3).join('; ')}${m.sem.length > 3 ? ` e mais ${m.sem.length - 3}` : ''}. Para cada falta, a escola mais perto que tem sobra aparece ao lado: remanejar resolve hoje, antes da próxima entrega.` : 'O estoque de cada escola, as entregas da semana e a agricultura familiar, num lugar só.'}</p>
        <div class="edu-abre-chips">
          <span>${a.ic('package')} ${a.plural(m.pouco.length, 'escola com pouco estoque', 'escolas com pouco estoque')}</span>
          <span>${a.ic('truck-delivery')} ${a.plural(m.entregasAtrasadas, 'entrega atrasada', 'entregas atrasadas')}</span>
          <span>${a.ic('plant-2')} agricultura familiar: ${a.pct(af.afPct)} (mínimo ${af.afMinPct}%)</span>
        </div>
      </section>
      <div class="edu-placas">
        ${a.placa('ceu', 'Refeições por dia', a.fmt(m.refeicoesDia), 'alunos, mais 2 refeições no tempo integral e a EJA da noite')}
        ${a.placa(m.sem.length ? 'pessego' : 'menta', 'Sem merenda hoje', a.fmt(m.sem.length), m.sem.filter((l) => l.semAgua).length ? `${a.fmt(m.sem.filter((l) => l.semAgua).length)} por falta de água` : 'estoque zerado')}
        ${a.placa('lavanda', 'Repasse do PNAE', a.mi(af.repasseAno), 'por ano, pelo per capita de 2026', a.nota(false, 'estimativa'))}
        ${a.placa(af.afPct < af.afMinPct ? 'pessego' : 'menta', 'Agricultura familiar', a.pct(af.afPct), `mínimo de ${af.afMinPct}% · faltam ≈ ${a.mi(af.afFaltaValor)}`)}
      </div>
      <div class="edu-grade">
        <section class="painel-card edu-merenda"><h3>Escola por escola <small>dias de estoque de cada grupo</small></h3>
          <span class="v2-seg p" role="group" aria-label="Quais escolas">${[['atencao', `Sem ou com pouco (${m.sem.length + m.pouco.length})`], ['todas', 'Todas']].map(([v, t]) => `<button type="button" data-edu="mer-filtro" data-v="${v}" aria-pressed="${f === v}">${t}</button>`).join('')}</span>
          ${lista.length ? `<ul class="edu-acao-lista edu-merenda-lista">${lista.map((l) => `<li><div>
              <button type="button" class="link-mais edu-escola-link" data-edu="escola" data-id="${a.esc(l.escolaId)}">${a.esc(a.nomeCurto(l.escola))}</button> <small>${a.esc(l.lugar)} · ${a.plural(l.refeicoes, 'refeição', 'refeições')}/dia</small>${a.sit(...SIT_MER[l.situacao])}
              ${l.motivo ? `<p>${a.esc(l.motivo.charAt(0).toUpperCase() + l.motivo.slice(1))}${l.entregaAtrasada ? '; entrega da semana atrasada' : ''}.</p>` : ''}
              <span class="edu-estoque">${m.grupos.map((g) => `<span title="${a.esc(g.nome)}"><small>${a.esc(g.nome.split(' ')[0])}</small>${dias(l.estoque[g.id])}</span>`).join('')}</span>
              ${l.remanejar.length && !l.semAgua ? `<div class="edu-acoes">${l.remanejar.slice(0, 2).map((x) => `<button type="button" class="btn-acao" data-edu="mer-remanejar" data-id="${a.esc(l.escolaId)}" data-g="${a.esc(x.grupo)}">${a.ic('arrows-exchange')} Trazer ${a.esc(x.grupoNome.toLowerCase())} (${a.esc(a.nomeCurto(x.de.escola))}, ${umDec(x.de.km)} km)</button>`).join('')}</div>` : ''}
              ${l.semAgua ? `<div class="edu-acoes">${a.botaoDemanda('Pedir carro-pipa', `Carro-pipa para a ${l.escola}: sem água, a cozinha não funciona`, `${l.escola} (${l.lugar}) está sem água; a merenda de hoje é seca.`, l.bairroId)}</div>` : ''}
              ${l.remanejado ? `<p class="edu-rodape">${a.ic('check')} Remanejamento pedido.</p>` : ''}
            </div></li>`).join('')}</ul>` : a.htmlCalmo('Nenhuma escola sem merenda ou com pouco estoque.')}
        </section>
        <div class="edu-coluna-dir">
          <section class="painel-card edu-pnae"><h3>PNAE e agricultura familiar <small>o dinheiro federal da merenda</small></h3>
            <dl class="edu-kv">
              <div><dt>Por aluno ao dia: fundamental e EJA</dt><dd>R$ ${centavos(af.perCapita.fundamental)}</dd></div>
              <div><dt>Pré-escola</dt><dd>R$ ${centavos(af.perCapita.pre)}</dd></div>
              <div><dt>Creche e tempo integral</dt><dd>R$ ${centavos(af.perCapita.creche)}</dd></div>
              <div><dt>Repasse estimado no ano</dt><dd>≈ ${a.mi(af.repasseAno)}</dd></div>
              <div><dt>Mínimo para a agricultura familiar (${af.afMinPct}%)</dt><dd>≈ ${a.mi((af.repasseAno * af.afMinPct) / 100)}</dd></div>
            </dl>
            <p class="edu-rodape">${a.nota(true, 'per capita de 2026 e mínimo de 45% (lei de 2025)')} Comprado da agricultura familiar em 2026 até agora: ${a.pct(af.afPct)} ${a.nota(false, 'simulado')}. A chamada pública de 2027 está nos Prazos.</p>
            ${af.licitacao ? `<p class="edu-real">${a.ic('file-description')}<span>Licitação em andamento: ${a.esc(af.licitacao.objeto)}, ${a.esc(af.licitacao.numero)}, cerca de ${a.mi(af.licitacao.valor)}.</span></p>` : ''}
            <div class="edu-acoes">${a.botaoDemanda('Chamada da agricultura familiar', `Preparar a chamada pública da agricultura familiar para a merenda de 2027 (mínimo de ${af.afMinPct}%)`, `Em 2026 a compra da agricultura familiar está em ${af.afPct}%; faltam cerca de ${Math.round(af.afFaltaValor / 1000)} mil reais para o mínimo.`)}</div>
          </section>
          <section class="painel-card edu-cardapio"><h3>Cardápio da semana <small>da nutricionista, para toda a rede</small></h3>
            <ul class="edu-mini">${m.cardapio.map(([d, prato, af2]) => `<li><b>${a.esc(d)}</b><span>${a.esc(prato)}<small>${a.esc(af2)}</small></span></li>`).join('')}</ul>
            <p class="edu-rodape">Conselho de Alimentação Escolar: última visita em ${a.esc(a.dataCurta(m.cae.ultimaVisita))}; contas de 2025 ${a.esc(m.cae.parecer2025)} (${a.esc(m.cae.ressalva)}).</p>
          </section>
        </div>
      </div>
      ${a.rodape([['Per capita do PNAE de 2026 (Resolução CD/FNDE nº 1/2026) e mínimo de 45% da agricultura familiar (Lei nº 15.226/2025)', true], ['Licitação de biscoitos para a merenda, 26.06.04-PE (PNCP)', !!af.licitacao], ['Estoques, entregas, cardápio, compra da agricultura familiar e o conselho: simulados', false]].filter((x) => x[1] !== false || /simulados/.test(x[0])))}`;
  }

  // ================= Inclusão =================
  function inclusao(a) {
    const c = a.ctx();
    const n = E().inclusao(c);
    const eq = n.equipe;
    const falta = n.escolas.filter((x) => x.faltaMonitores > 0);
    return `
      <section class="cartao-escuro edu-abre">
        <div class="edu-abre-topo"><span class="ponto-vivo" aria-hidden="true"></span><span class="mono">Educação especial na rede municipal</span></div>
        <h3><b data-contar="${n.total}">${a.fmt(n.total)}</b> alunos da educação especial em ${a.fmt(n.escolasComAlunos)} escolas</h3>
        <p>${a.fmt(n.precisamApoio)} precisam de apoio de monitor em sala, o que pede ${a.fmt(n.monitoresPrecisa)} monitores em 2027. O seletivo cobre ${a.fmt(n.monitores2027)}; faltam ${a.fmt(n.faltaMonitores)}. ${a.plural(n.longeDoAee.length, 'escola com alunos da educação especial fica', 'escolas com alunos da educação especial ficam')} a mais de 5 km de uma sala de recursos.</p>
        <div class="edu-abre-chips">
          <span>${a.ic('door')} ${a.plural(n.salasRecursos, 'sala de recursos', 'salas de recursos')} na rede</span>
          <span>${a.ic('clipboard-list')} ${a.plural(n.pedidosAee, 'pedido de matrícula com atendimento especializado', 'pedidos de matrícula com atendimento especializado')}</span>
          <span>${a.ic('brain')} 1 psicólogo para ${a.fmt(eq.alunosPorPsicologo)} alunos</span>
        </div>
      </section>
      <div class="edu-placas">
        ${a.placa('ceu', 'Educação especial', a.fmt(n.total), `alunos em ${a.fmt(n.escolasComAlunos)} escolas`, n.real ? a.nota(true, 'Censo 2025') : '')}
        ${a.placa('lavanda', 'Precisam de monitor', a.fmt(n.precisamApoio), `${a.fmt(n.monitoresPrecisa)} monitores em 2027`)}
        ${a.placa(n.faltaMonitores ? 'pessego' : 'menta', 'Monitores que faltam', a.fmt(n.faltaMonitores), `depois do seletivo · ${a.plural(falta.length, 'escola', 'escolas')}`)}
        ${a.placa(n.longeDoAee.length ? 'pessego' : 'menta', 'Longe da sala de recursos', a.fmt(n.longeDoAee.length), 'escolas a mais de 5 km')}
      </div>
      <div class="edu-grade">
        <section class="painel-card edu-monitores"><h3>Onde falta monitor <small>em 2027, depois do seletivo</small></h3>
          ${falta.length ? `<div class="v2-tbl-caixa"><table class="v2-tbl edu-tbl"><thead><tr><th>Escola</th><th class="n">Alunos</th><th class="n so-largo">Precisam</th><th class="n">Monitores</th><th class="n">Faltam</th></tr></thead><tbody>
            ${falta.slice(0, 10).map((x) => `<tr data-edu="escola" data-id="${a.esc(x.escolaId)}" class="clicavel"><td class="t"><b>${a.esc(x.escola)}</b><small>${a.esc(x.lugar)}</small></td><td class="n">${a.fmt(x.alunos)}</td><td class="n so-largo">${a.fmt(x.precisamApoio)}</td><td class="n">${a.fmt(x.monitores2027)} de ${a.fmt(x.monitoresPrecisa)}</td><td class="n"><b class="edu-falta">${a.fmt(x.faltaMonitores)}</b></td></tr>`).join('')}
          </tbody></table></div>
          <div class="edu-acoes">${a.botaoDemanda('Convocar monitores', 'Convocar monitores de apoio à pessoa com deficiência do cadastro reserva', falta.slice(0, 10).map((x) => `${x.escola}: ${x.faltaMonitores}`).join('; '))}</div>` : a.htmlCalmo('Nenhuma escola sem monitor em 2027.')}
          <p class="edu-rodape">${a.ic('info-circle')} O atendimento especializado não depende de laudo médico: a escola faz o estudo de caso e o plano de atendimento.</p>
        </section>
        <section class="painel-card edu-aee"><h3>Longe da sala de recursos <small>o atendimento especializado no contraturno</small></h3>
          ${n.longeDoAee.length ? `<ul class="edu-acao-lista">${n.longeDoAee.slice(0, 6).map((x) => `<li><div><button type="button" class="link-mais edu-escola-link" data-edu="escola" data-id="${a.esc(x.escolaId)}">${a.esc(a.nomeCurto(x.escola))}</button> <small>${a.esc(x.lugar)}</small>
              <p>${a.plural(x.alunos, 'aluno', 'alunos')} da educação especial; a sala de recursos mais perto é a da ${a.esc(x.srmPerto ? a.nomeCurto(x.srmPerto.escola) : '—')}, a ${x.srmPerto ? umDec(x.srmPerto.km) : '—'} km.</p></div></li>`).join('')}</ul>
            <div class="edu-acoes">${a.botaoDemanda('Transporte para o AEE', 'Incluir no transporte escolar os alunos que vão à sala de recursos no contraturno', n.longeDoAee.map((x) => `${x.escola}: ${x.alunos} alunos, sala mais perto a ${x.srmPerto ? x.srmPerto.km : '?'} km`).join('; '))}</div>`
            : a.htmlCalmo('Todas as escolas têm sala de recursos perto.')}
          <h4 class="edu-sub">Psicólogos e assistentes sociais</h4>
          <dl class="edu-kv">
            <div><dt>Psicólogos na rede</dt><dd>${a.fmt(eq.psicologos)}</dd></div>
            <div><dt>Assistentes sociais</dt><dd>${a.fmt(eq.assistentes)}</dd></div>
            <div><dt>Alunos por psicólogo</dt><dd>${a.fmt(eq.alunosPorPsicologo)}</dd></div>
          </dl>
          <p class="edu-rodape">${a.nota(true, 'Lei nº 13.935/2019')} A lei manda ter os dois profissionais nas redes de educação básica.${n.real ? ' O MP do Ceará está perguntando aos municípios como ela foi cumprida (Ofício Circular nº 0059/2026): a resposta pronta está nos Ofícios.' : ''}</p>
          ${n.real ? `<div class="edu-acoes"><button type="button" class="btn-acao" data-edu-aba="oficios">${a.ic('mail')} Ver o ofício do MP</button></div>` : ''}
        </section>
      </div>
      ${a.rodape([[n.real ? 'Alunos da educação especial por escola: Censo Escolar 2025 (INEP)' : 'Alunos da educação especial da cidade de demonstração', n.real], ['Lei nº 13.935/2019 e a consulta do MP do Ceará (Ofício Circular nº 0059/2026)', n.real], ['Quem precisa de monitor, monitores do seletivo, salas de recursos e equipe: simulados', false]].filter((x) => x[1] !== false || /simulados/.test(x[0])))}`;
  }

  // ================= Risco de evasão (na Busca ativa) =================
  function riscoHtml(a) {
    const c = a.ctx();
    const ri = E().riscoEvasao(c, a.ler(a.CH.risco));
    const lista = ri.alunos.filter((x) => (st.filtroRisco === 'alto' ? x.nivel === 'alto' : true));
    const mostrar = st.todosRisco ? lista : lista.slice(0, 6);
    const NOMES = { faltas: 'Faltas espaçadas', renovacao: 'Não renovou a matrícula', rota: 'Rota com problema', bolsa: 'Bolsa Família perto do mínimo', distorcao: 'Idade acima da série', notas: 'Notas caindo', endereco: 'Mudou de endereço', irmao: 'Irmão saiu da escola' };
    return `<section class="painel-card edu-risco"><h3>Antes das 3 faltas seguidas <small>sinais de risco de evasão, com os motivos ao lado</small></h3>
      <p class="edu-rodape">${a.plural(ri.total, 'aluno tem', 'alunos têm')} sinais de risco e ainda não estão na busca ativa: ${a.fmt(ri.alto)} com risco alto. É um aviso para a escola olhar, não uma previsão: cada motivo está escrito. ${ri.acompanhados ? `${a.plural(ri.acompanhados, 'já está', 'já estão')} em acompanhamento.` : ''}</p>
      <div class="edu-risco-topo"><span class="v2-seg p" role="group" aria-label="Quais alunos">${[['alto', `Risco alto (${ri.alto})`], ['todos', `Todos (${ri.total})`]].map(([v, t]) => `<button type="button" data-edu="risco-filtro" data-v="${v}" aria-pressed="${st.filtroRisco === v}">${t}</button>`).join('')}</span>
        <span class="edu-fatores">${ri.porFator.slice(0, 4).map((x) => `<span>${a.esc(NOMES[x.id])}: <b>${a.fmt(x.n)}</b></span>`).join('')}</span></div>
      <ul class="edu-risco-lista">${mostrar.map((x, i) => `<li class="${x.acompanhado ? 'feito' : ''}" style="--i:${i}">
          <div class="edu-pedido-topo"><b>${a.esc(x.iniciais)}</b><span class="mono">${a.esc(x.id)}</span><small>${x.idade} anos · ${a.esc(x.ano)}</small>${a.sit(x.nivel === 'alto' ? 'critico' : 'atencao', x.nivel === 'alto' ? 'Risco alto' : 'Risco médio')}</div>
          <p><button type="button" class="link-mais edu-escola-link" data-edu="escola" data-id="${a.esc(x.escolaId)}">${a.esc(a.nomeCurto(x.escola))}</button> · ${a.esc(x.lugar)}</p>
          <ul class="edu-motivos">${x.fatores.map((f) => `<li>${a.esc(f.texto)}</li>`).join('')}</ul>
          ${x.acompanhado ? `<p class="edu-rodape">${a.ic('check')} Em acompanhamento pela escola${x.acompanhado.quem ? ` (${a.esc(x.acompanhado.quem)})` : ''}. <button type="button" class="link-mais" data-edu="risco-desfazer" data-id="${a.esc(x.id)}">Desfazer</button></p>`
            : `<div class="edu-acoes"><button type="button" class="btn-acao" data-edu="risco-acompanhar" data-id="${a.esc(x.id)}">${a.ic('eye-check')} Pôr em acompanhamento</button></div>`}
        </li>`).join('')}</ul>
      ${lista.length > 6 ? `<button type="button" class="link-mais" data-edu="risco-todos">${st.todosRisco ? 'Mostrar menos' : `Mostrar todos os ${lista.length}`}</button>` : ''}
      <p class="edu-privacidade">${a.ic('lock')} Só o código e as iniciais. O nome fica no sistema da escola.</p>
    </section>`;
  }

  // ================= Itens de "Precisa de você agora" (aba Hoje) =================
  function pedemHoje(a) {
    const c = a.ctx();
    const r = E().resumo(c, a.ov());
    const out = [];
    const semEstoque = r.merenda.sem.filter((l) => !l.semAgua);
    if (semEstoque.length) out.push({ tom: 'critico', icone: 'tools-kitchen-2', titulo: `${a.plural(semEstoque.length, 'escola sem merenda', 'escolas sem merenda')} hoje`,
      texto: `${semEstoque.slice(0, 3).map((l) => `${a.nomeCurto(l.escola)} (${l.motivo})`).join('; ')}. Há escola perto com sobra para remanejar.`,
      acoes: [`<button type="button" class="btn-acao" data-edu-aba="merenda">${a.ic('arrows-exchange')} Remanejar</button>`] });
    const repor = [...r.dias.risco, ...r.dias.repor];
    if (repor.length) out.push({ tom: r.dias.risco.length ? 'critico' : 'atencao', icone: 'calendar-x', titulo: `${a.plural(repor.length, 'escola não fecha', 'escolas não fecham')} os 200 dias letivos`,
      texto: `Faltam ${a.plural(r.dias.restantes, 'dia', 'dias')} de calendário e ${a.plural(r.dias.sabados, 'sábado', 'sábados')}. ${repor.slice(0, 3).map((l) => `${a.nomeCurto(l.escola)}: ${l.faltaRepor}`).join('; ')}.`,
      acoes: [`<button type="button" class="btn-acao" data-edu-aba="escolas">${a.ic('calendar-plus')} Planejar a reposição</button>`] });
    if (r.lotacao.falta.professores + r.lotacao.falta.monitores > 0) out.push({ tom: 'atencao', icone: 'users', titulo: `Lotação de ${r.lotacao.ano}: faltam ${a.fmt(r.lotacao.falta.professores)} professores e ${a.fmt(r.lotacao.falta.monitores)} monitores`,
      texto: `Mesmo com o seletivo nº ${r.lotacao.seletivo.numero}. O que falta está nas escolas mais longe: ${r.lotacao.porLugar.slice(0, 3).map((p) => p.nome).join(', ')}.`,
      acoes: [`<button type="button" class="btn-acao" data-edu-aba="professores">${a.ic('users')} Ver onde falta</button>`] });
    if (r.risco.alto - r.risco.alunos.filter((x) => x.nivel === 'alto' && x.acompanhado).length > 0) out.push({ tom: 'atencao', icone: 'alert-circle', titulo: `${a.plural(r.risco.alto, 'aluno com risco alto', 'alunos com risco alto')} de evasão`,
      texto: 'Ainda antes das 3 faltas seguidas: faltas espaçadas, matrícula não renovada, rota com problema. Cada um com os motivos escritos.',
      acoes: [`<button type="button" class="btn-acao" data-edu-aba="busca">${a.ic('user-search')} Ver os alunos</button>`] });
    return out;
  }

  // ================= Ficha da escola (folha à direita) =================
  let fichaAberta = null;
  function abrirFicha(id, a) {
    if (!GC.pecasV2 || !GC.pecasV2.folha || !E()) return null;
    const c = a.ctx();
    const ov = a.ov();
    const fi = E().ficha(id, c, ov);
    if (!fi) return null;
    const e = fi.escola;
    const n = fi.numeros;
    const et = n.etapas;
    const etapasTxt = [['creche', 'na creche'], ['pre', 'na pré-escola'], ['iniciais', 'nos anos iniciais'], ['finais', 'nos anos finais'], ['eja', 'na EJA']].filter(([k]) => et[k] > 0).map(([k, nome]) => `${a.fmt(et[k])} ${nome}`).join(' · ');
    const secao = (titulo, corpo, aba) => (corpo ? `<section class="edu-ficha-secao"><h4>${titulo}${aba ? `<button type="button" class="link-mais" data-ficha-aba="${aba}">Abrir</button>` : ''}</h4>${corpo}</section>` : '');
    const linha = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    const kv = (linhas) => `<table class="v2-kv"><tbody>${linhas.filter(Boolean).join('')}</tbody></table>`;
    const lot = fi.lotacao;
    const mer = fi.merenda;
    const dl = fi.dias;
    const apr = fi.aprendizagem;
    const corpo = `
      ${fi.atencao.length ? `<section class="edu-ficha-atencao"><h4>${a.ic('alert-triangle')} O que pede atenção</h4><ul>${fi.atencao.map((x) => `<li class="t-${x.tom}">${a.ic(x.icone)}<span>${a.esc(x.texto)}</span><button type="button" class="link-mais" data-ficha-aba="${x.aba}">Resolver</button></li>`).join('')}</ul></section>`
        : `<p class="edu-ficha-ok">${a.ic('circle-check')} Nada pedindo atenção nesta escola agora.</p>`}
      <div class="edu-ficha-numeros">
        <div><b>${a.fmt(n.alunos)}</b><small>alunos</small></div>
        <div><b>${lot ? a.fmt(Object.values(lot.turmas).reduce((s, x) => s + x, 0)) : '—'}</b><small>turmas em 2027</small></div>
        <div><b>${n.professores != null ? a.fmt(n.professores) : '—'}</b><small>professores</small></div>
        <div><b>${n.frequenciaPct != null ? `${a.fmt(n.frequenciaPct)}%` : '—'}</b><small>frequência</small></div>
      </div>
      <p class="edu-ficha-etapas">${a.esc(etapasTxt)}${et.especial ? ` · ${a.fmt(et.especial)} da educação especial` : ''}</p>
      ${secao('Hoje', fi.rotas.length || fi.profHoje || fi.estrutura.length ? `<ul class="edu-mini">
          ${fi.estrutura.map((s) => `<li><b>${a.esc(s.problema)}</b><span>${a.esc(s.efeito)}</span></li>`).join('')}
          ${fi.rotas.map((rt) => `<li><b>${a.esc(rt.nome)}</b><span>${a.sit(...({ parada: ['critico', 'Parada'], desvio: ['atencao', 'Em desvio'], atrasada: ['atencao', 'Atrasada'], no_horario: ['ok', 'No horário'] })[rt.situacao])} ${a.fmt(rt.alunos)} alunos</span></li>`).join('')}
          ${fi.profHoje ? `<li><b>Professores</b><span>${a.plural(fi.profHoje.faltas, 'falta', 'faltas')} hoje, ${fi.profHoje.semCobertura ? `${a.plural(fi.profHoje.semCobertura, 'turma', 'turmas')} sem professor` : 'todas cobertas'}</span></li>` : ''}
        </ul>` : '<p class="edu-rodape">Dia normal: rotas no horário e professores em sala.</p>', 'hoje')}
      ${secao('Matrícula 2027', fi.vaga ? kv([linha('Renovação', `${a.pct(fi.vaga.renovadosPct)} (${a.fmt(fi.vaga.renovados)} de ${a.fmt(fi.vaga.continuam)})`), linha('Vagas', `${a.fmt(fi.vaga.capacidade)} · saldo ${fi.vaga.saldo >= 0 ? `${a.fmt(fi.vaga.saldo)} livres` : `${a.fmt(-fi.vaga.saldo)} a mais`}`), linha('Pedidos esperando', a.fmt(fi.pedidos.length)), fi.creche ? linha('Creche', `${a.fmt(fi.creche.fila + fi.creche.portal + fi.creche.pedidos)} esperando · ${a.fmt(fi.creche.abrem)} vagas abrem`) : '']) : '', 'matriculas')}
      ${secao('Professores em 2027', lot ? `${kv([linha('Efetivos que ficam', a.fmt(lot.efetivosTotal)), linha('Do seletivo', a.fmt(Math.round(Object.values(lot.seletivo).reduce((s, x) => s + x, 0)))), linha('Ainda falta', lot.itens.length ? lot.itens.map((i) => (i.aulas != null ? `${i.aulas} aulas de ${i.nome.replace('PEB II · ', '')}` : `${Math.max(1, Math.round(i.falta))} · ${i.nome.replace(/^PEB I · /, '')}`)).map(a.esc).join('<br>') : 'nada')])}` : '', 'professores')}
      ${secao('Inclusão', fi.inclusao ? kv([linha('Educação especial', `${a.fmt(fi.inclusao.alunos)} alunos · ${a.fmt(fi.inclusao.precisamApoio)} precisam de monitor`), linha('Monitores em 2027', `${a.fmt(fi.inclusao.monitores2027)} de ${a.fmt(fi.inclusao.monitoresPrecisa)}`), linha('Sala de recursos', fi.inclusao.srm ? 'na escola' : fi.inclusao.srmPerto ? `${a.esc(fi.inclusao.srmPerto.escola)}, a ${umDec(fi.inclusao.srmPerto.km)} km` : 'nenhuma perto')]) : '', 'inclusao')}
      ${secao('Merenda', mer ? `<p>${a.sit(...SIT_MER[mer.situacao])} ${a.plural(mer.refeicoes, 'refeição', 'refeições')} por dia${mer.motivo ? ` · ${a.esc(mer.motivo)}` : ''}</p>
          <span class="edu-estoque">${E().GRUPOS.map((g) => `<span><small>${a.esc(g.nome.split(' ')[0])}</small>${mer.estoque[g.id]}</span>`).join('')}</span>` : '', 'merenda')}
      ${secao('Prédio', fi.obra || fi.manutencao.length ? `<ul class="edu-mini">${fi.obra ? `<li><b>${a.esc(fi.obra.tipo)}</b><span>${a.sit(...SIT_OBRA[fi.obra.situacao])}${fi.obra.pct ? ` ${fi.obra.pct}% feito` : ''}</span></li>` : ''}
          ${fi.manutencao.map((p) => `<li><b>${a.esc(p.nome)}</b><span>há ${a.plural(p.dias, 'dia', 'dias')}${p.prioridade === 'alta' ? ' · urgente' : ''}</span></li>`).join('')}</ul>` : '<p class="edu-rodape">Nenhum pedido de manutenção aberto.</p>', 'escolas')}
      ${secao('Dias letivos de 2026', dl ? `<p>${a.sit(...SIT_DIAS[dl.situacao])} ${a.plural(dl.perdidos, 'dia perdido', 'dias perdidos')}${dl.motivoPrincipal ? ` (mais por ${a.esc(dl.motivoPrincipal)})` : ''}, ${a.plural(dl.repostos, 'reposto', 'repostos')}${dl.faltaRepor ? `; faltam ${a.plural(dl.faltaRepor, 'dia', 'dias')}` : ''}.</p>` : '', 'escolas')}
      ${secao('Aprendizagem', apr ? `<p>${a.pct(apr.alfabetizadosPct)} do 2º ano alfabetizados na última avaliação (${apr.rodadas.map((x) => `${x}%`).join(' → ')}); ${a.plural(apr.naoAlfabetizados, 'criança ainda não lê', 'crianças ainda não leem')} com autonomia.</p>` : '', 'aprendizagem')}
      ${secao('Busca ativa e risco', fi.busca.length || fi.risco.length ? `<p>${a.plural(fi.busca.length, 'aluno na busca ativa', 'alunos na busca ativa')}; ${a.plural(fi.risco.length, 'aluno com sinais de risco', 'alunos com sinais de risco')} (${a.fmt(fi.risco.filter((x) => x.nivel === 'alto').length)} alto).</p>` : '', 'busca')}
      ${fi.integral.integral ? `<p class="edu-rodape">${a.ic('clock-hour-4')} Tempo integral desde ${fi.integral.desde} (${fi.integral.etapas.map((k) => ({ creche: 'creche', pre: 'pré-escola', iniciais: 'anos iniciais', finais: 'anos finais' })[k]).join(' e ')}).</p>` : ''}`;
    const pe = `<button type="button" class="btn-sec" data-ficha="mapa">${a.ic('map-pin')} Ver no mapa</button>
      <button type="button" class="btn-sec" data-ficha="word">${a.ic('file-download')} Levar na visita</button>
      ${a.botaoDemanda('Passar à escola', `Para a ${e.nome}: `, fi.atencao.map((x) => x.texto).join('; '), e.bairroId).replace('data-edu="demanda"', 'data-ficha="demanda"')}
      <button type="button" class="btn-primario" data-ficha="perguntar">${a.ic('@maia')} Perguntar sobre a escola</button>`;
    const f = GC.pecasV2.folha({ rotulo: `Ficha da escola ${e.nome}`, topo: `<span class="mono">Ficha da escola${e.inep ? ` · INEP ${a.esc(e.inep)}` : ''}</span>`, titulo: a.esc(e.nome),
      sub: a.esc(`${e.lugar}${e.bairro && e.bairro !== e.lugar ? ` · ${e.bairro}` : ''}${e.endereco ? ` · ${e.endereco}` : ''}${e.noite ? ' · tem turno da noite' : ''}`), corpo, pe, aoFechar: () => { fichaAberta = null; if (a.aoFecharFicha) a.aoFecharFicha(id); } });
    f.el.classList.add('edu-ficha-folha');
    fichaAberta = { id, f };
    f.el.addEventListener('click', (ev) => {
      const ab = ev.target.closest('[data-ficha-aba]');
      if (ab) { f.fechar(true); a.irAba(ab.dataset.fichaAba); return; }
      const b = ev.target.closest('[data-ficha]');
      if (!b) return;
      if (b.dataset.ficha === 'mapa') { f.fechar(true); a.verNoMapa(id); }
      if (b.dataset.ficha === 'perguntar') { f.fechar(true); a.perguntar(`Como está a ${e.nome}?`); }
      if (b.dataset.ficha === 'demanda') a.passarDemanda(b);
      if (b.dataset.ficha === 'word') baixarFicha(fi, a);
    });
    return f;
  }
  function baixarFicha(fi, a) {
    if (!GC.baixarArquivo) return;
    const m = GC.marcaDoDocumento ? GC.marcaDoDocumento() : { nomePrefeitura: 'Prefeitura Municipal', corHex: '#14161c', logo: null };
    const corpo = document.querySelector('.edu-ficha-folha .v2-folha-corpo');
    const texto = corpo ? corpo.innerText.split('\n').map((l) => l.trim()).filter((l) => l && l !== 'Abrir' && l !== 'Resolver') : [];
    const hoje = GC.relogio ? GC.relogio.hoje : new Date().toISOString().slice(0, 10);
    const html = `﻿<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Ficha da escola</title>
      <style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}p{margin:0 0 5pt}.cab{color:${m.corHex};font-weight:bold;font-size:13pt;margin:0}.sub{color:#555;font-size:10pt;margin:0 0 14pt}h1{font-size:16pt;margin:0 0 4pt}</style></head><body>
      ${m.logo ? `<p><img src="${m.logo}" alt="" height="44"></p>` : ''}<p class="cab">${a.esc(m.nomePrefeitura)}</p><p class="sub">Secretaria Municipal de Educação · ficha para a visita · ${a.esc(a.dataCurta(hoje))}/${hoje.slice(0, 4)}</p>
      <h1>${a.esc(fi.escola.nome)}</h1><p>${a.esc(fi.escola.lugar)}${fi.escola.inep ? ` · INEP ${a.esc(fi.escola.inep)}` : ''}</p>
      ${texto.map((l) => `<p>${a.esc(l)}</p>`).join('')}
      <p class="sub">Números da demonstração: matrículas do Censo Escolar 2025; o resto é simulado.</p></body></html>`;
    GC.baixarArquivo(html, `ficha-${fi.escola.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')}.doc`, 'application/msword');
  }

  // ================= cliques das abas novas =================
  function clique(acao, b, a) {
    const agora = GC.agora ? GC.agora() : Date.now();
    if (acao === 'esc-filtro') { st.filtroEscolas = b.dataset.v; st.todasEscolas = false; return true; }
    if (acao === 'esc-todas') { st.todasEscolas = !st.todasEscolas; return true; }
    if (acao === 'lot-filtro') { st.filtroLot = b.dataset.v; return true; }
    if (acao === 'mer-filtro') { st.filtroMer = b.dataset.v; return true; }
    if (acao === 'mer-remanejar') { const o = a.ler(a.CH.merenda); o[b.dataset.id] = o[b.dataset.id] || { remanejado: {} }; o[b.dataset.id].remanejado[b.dataset.g] = { em: agora, quem: a.quem() }; a.gravar(a.CH.merenda, o); return true; }
    if (acao === 'dias-sabado') { const o = a.ler(a.CH.dias); o[b.dataset.id] = { sabados: ((o[b.dataset.id] || {}).sabados || 0) + 1, em: agora, quem: a.quem() }; a.gravar(a.CH.dias, o); return true; }
    if (acao === 'manut-enc') { const o = a.ler(a.CH.manut); o[b.dataset.id] = { situacao: 'encaminhado', em: agora, quem: a.quem() }; a.gravar(a.CH.manut, o); return true; }
    if (acao === 'risco-filtro') { st.filtroRisco = b.dataset.v; st.todosRisco = false; return true; }
    if (acao === 'risco-todos') { st.todosRisco = !st.todosRisco; return true; }
    if (acao === 'risco-acompanhar') { const o = a.ler(a.CH.risco); o[b.dataset.id] = { em: agora, quem: a.quem() }; a.gravar(a.CH.risco, o); return true; }
    if (acao === 'risco-desfazer') { const o = a.ler(a.CH.risco); delete o[b.dataset.id]; a.gravar(a.CH.risco, o); return true; }
    return false;
  }
  // Procurar escola: esconde os cartões sem redesenhar (o foco fica no campo).
  function entrada(ev, raiz) {
    if (!ev.target.matches('.edu-busca-escola')) return false;
    const sem = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const q = sem(ev.target.value.trim());
    let vis = 0;
    // Procurando, vale a rede toda; sem nada escrito, volta ao filtro escolhido.
    raiz.querySelectorAll('.edu-escolas-lista > li').forEach((li) => { const ok = q ? sem(li.dataset.nome).includes(q) : li.dataset.ini === '1'; li.hidden = !ok; if (ok) vis++; });
    const vazio = raiz.querySelector('.edu-busca-vazio');
    if (vazio) vazio.hidden = vis > 0;
    return true;
  }
  GC.abasEducacaoExtra = { escolas, professores, merenda, inclusao, riscoHtml, pedemHoje, abrirFicha, clique, entrada, fichaAberta: () => fichaAberta };
})(window.GC = window.GC || {});
