(function (GC) {
  // Abas da Secretaria de Educação (identidade v2), dentro da página da secretaria (js/tela-secretaria.js):
  // Hoje (o dia de aula), Aprendizagem, Busca ativa, Dinheiro em jogo, Prazos, Ofícios e a Visão geral de sempre.
  // Os números vêm de js/educacao-rede.js (GC.redeEducacao); aqui só o HTML, os cliques e o que fica guardado no
  // navegador (etapas da busca ativa, prazos feitos, ofícios respondidos). Classes edu-, estilo em css/educacao.css.
  if (typeof document === 'undefined') return;
  const esc = (t) => GC.escaparHtml(t);
  const ic = (n, c) => (GC.icone ? GC.icone(n, c) : '');
  const R = () => GC.redeEducacao;
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const pct = (n) => (n == null ? '—' : `${String(n).replace('.', ',')}%`);
  const mi = (v) => `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: v >= 1e7 ? 0 : 1 })} mi`;
  const plural = (n, s, p) => `${fmt(n)} ${Number(n) === 1 ? s : p}`;
  const nomeCurto = (n) => { const t = String(n || '').replace(/^(EEB|CEI|EMEF|CMEI|EM)\s+/i, ''); return /^d[aeo]s?\s/i.test(t) ? String(n) : t; };
  const sit = (classe, texto) => `<span class="v2-sit ${classe}"><i></i>${esc(texto)}</span>`;
  const ABAS = [
    ['hoje', 'Hoje', 'sun'], ['matriculas', 'Matrículas', 'clipboard-list'], ['escolas', 'Escolas', 'building-community'], ['professores', 'Professores', 'users'],
    ['merenda', 'Merenda', 'tools-kitchen-2'], ['inclusao', 'Inclusão', 'accessible'], ['aprendizagem', 'Aprendizagem', 'abc'], ['busca', 'Busca ativa', 'user-search'], ['recursos', 'Dinheiro', 'coin'],
    ['prazos', 'Prazos', 'calendar-due'], ['oficios', 'Ofícios', 'mail'], ['visao', 'Visão geral', 'layout-dashboard'],
  ];
  const ABA_PADRAO = 'hoje';
  GC.normalizarAbaEducacao = (aba) => (ABAS.some((a) => a[0] === aba) ? aba : ABA_PADRAO);
  const PERGUNTA = {
    hoje: 'Como está o dia de aula hoje?', matriculas: 'Como está a matrícula de 2027?', escolas: 'Quais escolas precisam repor dias letivos?', professores: 'Quantos professores faltam para 2027?',
    merenda: 'Quais escolas estão sem merenda hoje?', inclusao: 'Onde falta monitor para os alunos com deficiência?', aprendizagem: 'Onde a alfabetização do 2º ano está mais baixa?', busca: 'Quantos alunos estão na busca ativa das escolas?',
    recursos: 'Quanto dinheiro depende do resultado da educação?', prazos: 'Quais prazos da Educação vencem primeiro (Censo Escolar, SIOPE)?', oficios: 'O que o VAAR exige da Educação?',
  };

  // ---- o que fica no navegador (por cidade) ----
  const cidadeId = () => (GC.cidade && GC.cidade.id) || 'media';
  const ler = (k) => { try { return JSON.parse(localStorage.getItem(`${k}.${cidadeId()}`) || '{}') || {}; } catch (e) { return {}; } };
  const gravar = (k, v) => { try { localStorage.setItem(`${k}.${cidadeId()}`, JSON.stringify(v)); } catch (e) { /* sem armazenamento: vale até fechar */ } };
  const CH = { busca: 'gc.buscaAtiva', prazos: 'gc.prazosEdu', oficios: 'gc.oficiosEdu', merenda: 'gc.merendaEdu', manut: 'gc.manutEdu', dias: 'gc.diasEdu', risco: 'gc.riscoEdu' };
  GC.lerOverridesEscolas = () => ({ merenda: ler(CH.merenda), manut: ler(CH.manut), dias: ler(CH.dias), risco: ler(CH.risco) }); // a Maia lê o mesmo que a tela
  const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const haQuanto = (h) => (h < 1 ? 'agora há pouco' : h < 24 ? `há ${h} h` : `há ${plural(Math.round(h / 24), 'dia', 'dias')}`);
  GC.lerBuscaAtiva = () => ler(CH.busca); // a Maia (js/ia/tema-educacao.js) lê as mesmas etapas da tela
  const quem = () => { const u = GC.usuarioAtual ? GC.usuarioAtual() : null; return u ? u.nome : ''; };

  // ---- peças ----
  const placa = (cor, rotulo, valor, apoio, extra = '') => `<div class="placa ${cor} edu-placa"><small>${esc(rotulo)}</small><b>${valor}</b>${apoio ? `<span>${apoio}</span>` : ''}${extra}</div>`;
  const nota = (real, texto) => `<span class="edu-nota ${real ? 'real' : 'sim'}">${ic(real ? 'circle-check' : 'flask', '')}${esc(texto)}</span>`;
  const barra = (v, max = 100, cls = '') => `<span class="edu-barra ${cls}" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></i></span>`;
  const quando = (dias) => (dias == null ? '' : dias < 0 ? `venceu há ${plural(-dias, 'dia', 'dias')}` : dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`);
  const dataCurta = (iso) => { if (!iso) return ''; const [, m, d] = iso.split('-'); return `${+d}/${+m}`; };
  const SEMANA_CURTA = { 'segunda-feira': 'Segunda', 'terça-feira': 'Terça', 'quarta-feira': 'Quarta', 'quinta-feira': 'Quinta', 'sexta-feira': 'Sexta' };
  const SIT_ROTA = { parada: ['critico', 'Parada'], desvio: ['atencao', 'Em desvio'], atrasada: ['atencao', 'Atrasada'], no_horario: ['ok', 'No horário'] };
  const SIT_VIST = { em_dia: ['ok', 'Em dia'], vence: ['atencao', 'Vence logo'], reprovada: ['critico', 'Reprovada'] };
  const SIT_ESCOLA = { critica: ['critico', 'Crítica'], atencao: ['atencao', 'Atenção'], ok: ['ok', 'No ritmo'] };
  const SIT_PRAZO = { feito: ['feito', 'Feito'], andando: ['andando', 'Andando'], nao_comecou: ['atencao', 'Não começou'] };
  const SIT_COND = { cumprida: ['ok', 'Cumprida'], atencao: ['atencao', 'Atenção'], risco: ['critico', 'Em risco'] };
  const SIT_PEDIDO = { recebido: ['atencao', 'Esperando resposta'], documento: ['andando', 'Falta documento'], vaga_confirmada: ['ok', 'Vaga confirmada'],
    outra_escola: ['ia', 'Vaga em outra escola'], lista_espera: ['critico', 'Lista de espera'], cancelado: ['feito', 'Cancelado'] };
  const SIT_SALDO = { falta: ['critico', 'Falta vaga'], apertada: ['atencao', 'Apertada'], sobra: ['ok', 'Tem vaga'] };

  // Detalhe de um alerta de outra secretaria (js/gaveta.js): o que ele tira da escola. Só aparece quando pega escola.
  GC.htmlImpactoEducacao = function (o) {
    if (!R() || !o || o.area === 'educacao' || o.status === 'resolvida') return '';
    const st = GC.storeAtual;
    const imp = R().impactoNaEducacao(o, { ocorrencias: st && st.todas ? st.todas() : undefined });
    if (!imp || !imp.alunos) return '';
    return `<section class="gaveta-cartao gaveta-educacao" aria-label="Efeito na Educação">
      <h3>${ic('school')} Na Educação</h3>
      <p class="gaveta-edu-num"><b>${fmt(imp.alunos)}</b> ${imp.alunos === 1 ? 'aluno' : 'alunos'}<span>${esc(imp.efeito)}</span></p>
      <ul>${imp.escolas.map((e) => `<li>${esc(e.nome)}</li>`).join('')}</ul>
      ${imp.marcadaPelaPasta ? '' : `<p class="gaveta-edu-maia">${ic('@maia')} Este alerta não marcava a Educação: a Maia ligou pela comunidade da escola.</p>`}
      <a class="link-mais" href="#/secretaria/educacao">Ver o dia de aula da Educação</a>
    </section>`;
  };

  const X = () => (GC.redeEscolas ? GC.abasEducacaoExtra : null);
  GC.criarAbasEducacao = function (opcoes = {}) {
    const estado = { filtroPedidos: 'sem_resposta', todosPedidos: false, filtroVagas: 'apertadas', filtroRotas: 'problema', todasRotas: false, filtroAprend: 'atencao', oficio: null, rascunho: null, texto: '', colado: '', assinatura: '' };
    const ctx = () => Object.assign({}, opcoes.contexto ? opcoes.contexto() : {}, { overrides: ler(CH.busca) });

    // O que as abas de js/tela-educacao-escolas.js usam daqui (as mesmas peças, o mesmo estado guardado).
    const api = {
      ctx: () => ctx(), ler, gravar, CH, quem, esc, ic, fmt, pct, mi, plural, nomeCurto, sit, dataCurta,
      placa: (...x) => placa(...x), nota: (...x) => nota(...x), barra: (...x) => barra(...x), rodape: (x) => rodape(x),
      botaoDemanda: (...x) => botaoDemanda(...x), passarDemanda: (b) => passarDemanda(b), htmlCalmo: (t) => GC.htmlCalmo(t),
      ov: () => GC.lerOverridesEscolas(), irAba: (aba) => opcoes.aoIrAba && opcoes.aoIrAba(aba),
      verNoMapa: (id) => opcoes.aoVerEscola && opcoes.aoVerEscola(id), perguntar: (q) => opcoes.aoPerguntar && opcoes.aoPerguntar(q),
      // Ao fechar a ficha aberta pelo endereço (#/secretaria/educacao/escolas/<id>), o endereço volta para a aba.
      aoFecharFicha: (id) => { if (typeof location !== 'undefined' && location.hash.indexOf(`/escolas/${id}`) >= 0 && opcoes.aoIrAba) opcoes.aoIrAba('escolas'); },
    };
    function barraAbas(aba) {
      return `<nav class="edu-abas" aria-label="Partes da Secretaria de Educação"><span class="v2-seg" role="group">${ABAS.map(([id, nome, icone]) => `<button type="button" data-edu-aba="${id}" aria-pressed="${id === aba}">${ic(icone)}${esc(nome)}</button>`).join('')}</span>
        ${PERGUNTA[aba] ? `<button type="button" class="btn-sec edu-perguntar" data-edu="perguntar" data-q="${esc(PERGUNTA[aba])}">${ic('@maia')} ${esc(PERGUNTA[aba])}</button>` : ''}</nav>`;
    }

    // ================= Hoje =================
    function hoje() {
      const d = R().dia(ctx());
      const ref = d.ref;
      const [, mm, dd] = ref.iso.split('-');
      const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
      const titulo = `${ref.letivo ? SEMANA_CURTA[ref.semana] || ref.semana : 'Sexta'}, ${+dd} de ${MES[+mm - 1]}`;
      const ro = d.rotas;
      const pontes = d.ponte;
      const pedem = [];
      ro.lista.filter((rt) => rt.situacao === 'parada').forEach((rt) => pedem.push({ tom: 'critico', icone: 'bus-off', titulo: `${rt.nome} parada`, texto: `${rt.motivo}. ${plural(rt.alunos, 'aluno', 'alunos')} da ${rt.escola} sem aula até chegar outro veículo.`,
        acoes: [rt.ocorrenciaId ? botaoAlerta(rt.ocorrenciaId, 'Abrir o alerta') : '', botaoDemanda('Mandar o ônibus reserva', `Mandar o ônibus reserva para a ${rt.nome}`, `${rt.motivo}. ${rt.alunos} alunos da ${rt.escola} esperando.`, rt.bairroId)] }));
      d.estrutura.filter((s) => /10h/.test(s.efeito)).forEach((s) => pedem.push({ tom: 'critico', icone: 'droplet-off', titulo: `${s.escola} ${s.problema}`, texto: `${s.efeito.charAt(0).toUpperCase()}${s.efeito.slice(1)}. ${s.pasta !== 'educacao' ? `O alerta é da ${GC.redeEducacao ? nomePasta(s.pasta) : s.pasta}.` : ''}`,
        acoes: [botaoAlerta(s.ocorrenciaId, 'Abrir o alerta'), botaoDemanda('Avisar as famílias', `Avisar as famílias da ${s.escola}: ${s.efeito}`, s.titulo, s.bairroId)] }));
      const semProf = d.professores.escolas.filter((p) => p.semCobertura);
      if (semProf.length) pedem.push({ tom: 'atencao', icone: 'user-x', titulo: `${plural(d.professores.semCobertura, 'turma sem professor', 'turmas sem professor')}`, texto: `${plural(semProf.length, 'escola', 'escolas')}: ${semProf.slice(0, 4).map((p) => nomeCurto(p.escola)).join(', ')}${semProf.length > 4 ? ` e mais ${semProf.length - 4}` : ''}. ${plural(d.professores.alunosSemAula, 'aluno', 'alunos')} sem aula.`,
        acoes: [botaoDemanda('Chamar substitutos', `Chamar substitutos para ${plural(d.professores.semCobertura, 'turma', 'turmas')} sem professor hoje`, semProf.map((p) => `${p.escola}: ${p.semCobertura}`).join('; '))] });
      const mat = GC.matriculasRede ? GC.matriculasRede.resumo(ctx()) : null;
      if (mat && mat.contagem.atrasados) pedem.push({ tom: 'atencao', icone: 'clipboard-list', titulo: `${plural(mat.contagem.atrasados, 'pedido de vaga sem resposta', 'pedidos de vaga sem resposta')} há mais de 2 dias`,
        texto: `Matrícula ${mat.calendario.ano}: ${fmt(mat.contagem.semResposta)} pedidos esperando, ${fmt(mat.contagem.portal)} chegaram pelo portal.${mat.calendario.renovacao.fase === 'aberta' ? ` A renovação está em ${pct(mat.renovacao.pct)}.` : ''}`,
        acoes: [`<button type="button" class="btn-acao" data-edu-aba="matriculas">${ic('clipboard-list')} Ver os pedidos</button>`] });
      if (X()) X().pedemHoje(api).forEach((p) => pedem.push(p));
      ro.lista.filter((rt) => rt.situacao === 'atrasada' && rt.ocorrenciaId).forEach((rt) => pedem.push({ tom: 'atencao', icone: 'clock-exclamation', titulo: `${rt.nome}: ${rt.minutos} min de atraso`, texto: `${plural(rt.alunos, 'aluno', 'alunos')} da ${rt.escola}.`, acoes: [botaoAlerta(rt.ocorrenciaId, 'Abrir o alerta')] }));
      const freq = d.frequencia;
      const noHorario = ro.total ? Math.round((ro.noHorario / ro.total) * 100) : 100;
      const aviso = ref.letivo ? '' : `<p class="edu-fds">${ic('calendar-off')} Hoje não tem aula. Abaixo, o último dia letivo.</p>`;
      return `
        ${aviso}
        <section class="cartao-escuro edu-abre">
          <div class="edu-abre-topo"><span class="ponto-vivo" aria-hidden="true"></span><span class="mono">${esc(titulo)} · atualizado pelos avisos das escolas</span></div>
          <h3><b data-contar="${d.alunosSemAula}">${fmt(d.alunosSemAula)}</b> ${d.alunosSemAula === 1 ? 'aluno' : 'alunos'} sem aula agora</h3>
          <p>${plural(d.comProblema, 'escola tem', 'escolas têm')} algum problema hoje; as outras ${fmt(d.semProblema)} estão funcionando normalmente.</p>
          <div class="edu-abre-chips">
            <span>${ic('bus')} ${plural(ro.paradas, 'rota parada', 'rotas paradas')}, ${fmt(ro.desvio)} em desvio, ${fmt(ro.atrasadas)} ${ro.atrasadas === 1 ? 'atrasada' : 'atrasadas'}</span>
            <span>${ic('user-x')} ${plural(d.professores.semCobertura, 'turma sem professor', 'turmas sem professor')}</span>
            <span>${ic('droplet-off')} ${plural(d.estrutura.length, 'escola sem água', 'escolas sem água')}</span>
          </div>
        </section>
        <div class="edu-placas">
          ${placa(freq.hoje >= freq.meta ? 'menta' : 'pessego', 'Frequência hoje', pct(freq.hoje), `meta ${freq.meta}% · ontem ${pct(freq.ontem)}${freq.semSinal ? ` · ${freq.semSinal} sem sinal` : ''}`)}
          ${placa(noHorario >= 90 ? 'ceu' : 'pessego', 'Transporte no horário', `${noHorario}%`, `${fmt(ro.noHorario)} de ${plural(ro.total, 'rota', 'rotas')} · ${fmt(ro.alunos)} alunos`)}
          ${placa(d.professores.semCobertura ? 'pessego' : 'lavanda', 'Professores que faltaram', fmt(d.professores.faltas), `${fmt(d.professores.cobertas)} cobertos pela escola · ${fmt(d.professores.semCobertura)} sem substituto`)}
          ${placa('nevoa', 'Escolas funcionando', `${fmt(d.semProblema)}<small>/${fmt(d.escolas)}</small>`, `${fmt(d.alunos)} alunos na rede`)}
        </div>
        <div class="edu-grade">
          <section class="painel-card edu-pedem"><h3>Precisa de você agora <small>${plural(pedem.length, 'item', 'itens')}</small></h3>
            ${pedem.length ? `<ul class="edu-lista-acao">${pedem.map((x) => `<li class="t-${x.tom}"><span class="v2-qd">${ic(x.icone)}</span><div><b>${esc(x.titulo)}</b><p>${esc(x.texto)}</p><div class="edu-acoes">${x.acoes.join('')}</div></div></li>`).join('')}</ul>` : GC.htmlCalmo('Nenhuma escola precisa de você agora.')}
          </section>
          <section class="painel-card edu-feed"><h3>Chegou de manhã <small>celular, GPS e diários</small></h3>
            <ol>${d.avisos.map((a) => `<li class="t-${a.tom}"><time class="mono">${esc(a.hora)}</time><div><small>${esc(a.quem)}</small><span>${esc(a.texto)}</span>${a.ocorrenciaId ? `<button type="button" class="link-mais" data-alerta="${esc(a.ocorrenciaId)}">Ver o alerta</button>` : ''}</div></li>`).join('')}</ol>
          </section>
        </div>
        ${pontes.length ? `<section class="painel-card edu-ponte"><h3>${ic('arrows-exchange')} Por causa de outras secretarias <small>o que a Educação sente do problema dos outros</small></h3>
          <ul>${pontes.map((p) => `<li>
            <span class="edu-ponte-pasta" title="${esc(p.pasta)}">${esc(p.pastaCurta || p.pasta)}</span>
            <div><b>${esc(p.titulo)}</b><p>${esc(p.efeito)}: ${esc(p.escolas.map((e) => nomeCurto(e.nome)).join(', '))}.</p>
              ${p.marcadaPelaPasta ? '' : `<p class="edu-maia">${ic('@maia')} A ${esc(p.pasta)} não marcou a Educação neste alerta; a Maia ligou pela comunidade da escola.</p>`}</div>
            <span class="edu-ponte-num"><b>${fmt(p.alunos)}</b><small>alunos</small></span>
            <div class="edu-acoes">${botaoAlerta(p.ocorrenciaId, 'Abrir o alerta')}</div>
          </li>`).join('')}</ul></section>` : ''}
        <div class="edu-grade edu-grade-inversa">
          <section class="painel-card edu-rotas"><h3>Rotas do transporte escolar <small>${plural(ro.total, 'rota', 'rotas')} · ${plural(d.frota.onibus, 'ônibus', 'ônibus')} e ${plural(d.frota.vans, 'van', 'vans')}</small></h3>
            ${tabelaRotas(ro.lista)}
          </section>
          <section class="painel-card edu-freq"><h3>Frequência por lugar <small>${esc(freq.lancadas)} de ${esc(d.escolas)} escolas lançaram</small></h3>
            <ul class="edu-barras">${freq.porLugar.map((l) => `<li><span>${esc(l.nome)}</span>${barra(l.pct - 80, 20, l.pct < freq.meta ? 'baixa' : '')}<b>${pct(l.pct)}</b></li>`).join('')}</ul>
            ${freq.semSinal ? `<p class="edu-rodape">${ic('wifi-off')} ${plural(freq.semSinal, 'escola sem sinal lança', 'escolas sem sinal lançam')} quando voltar à sede; o diário guarda sem internet.</p>` : ''}
            <h4>Vistoria da frota (Detran-CE)</h4>
            <ul class="edu-vistoria">
              <li>${sit('ok', 'Em dia')}<b>${fmt(d.frota.emDia)}</b></li>
              <li>${sit('atencao', 'Vence em 30 dias')}<b>${fmt(d.frota.vence.length)}</b></li>
              <li>${sit('critico', 'Reprovada')}<b>${fmt(d.frota.reprovadas.length)}</b></li>
            </ul>
            ${d.frota.reprovadas.length ? `<p class="edu-rodape">Reprovadas não rodam: ${esc(d.frota.reprovadas.slice(0, 3).map((rt) => `${rt.nome} (${rt.vistoria.defeito})`).join('; '))}${d.frota.reprovadas.length > 3 ? '…' : ''}. A rota usa o veículo reserva.</p>` : ''}
            ${d.real ? `<p class="edu-rodape">${nota(true, `No Ceará, ${R().FATOS.transporteCE.reprovacaoPct}% da frota escolar das redes municipais foi reprovada nas vistorias de ${R().FATOS.transporteCE.ano} (Detran-CE).`)}</p>` : ''}
          </section>
        </div>
        ${rodape([['Escolas, matrículas e endereços: Censo Escolar 2025 (INEP) e CNEFE (IBGE)', true], ['Rotas, faltas, frequência do dia e avisos: simulados', false]])}`;
    }
    const nomePasta = (area) => ((GC.data.areas || []).find((a) => a.id === area) || { secretaria: { nome: area } }).secretaria.nome;
    function tabelaRotas(lista) {
      const filtradas = estado.filtroRotas === 'problema' ? lista.filter((rt) => rt.situacao !== 'no_horario' || rt.vistoria.situacao === 'reprovada')
        : estado.filtroRotas === 'vistoria' ? lista.filter((rt) => rt.vistoria.situacao !== 'em_dia') : lista;
      const mostrar = estado.todasRotas ? filtradas : filtradas.slice(0, 12);
      const seg = `<span class="v2-seg p" role="group" aria-label="Quais rotas">${[['problema', 'Com problema'], ['vistoria', 'Vistoria'], ['todas', 'Todas']].map(([v, t]) => `<button type="button" data-edu="rotas-filtro" data-v="${v}" aria-pressed="${estado.filtroRotas === v}">${t}</button>`).join('')}</span>`;
      if (!filtradas.length) return `${seg}${GC.htmlCalmo('Todas as rotas no horário e com a vistoria em dia.')}`;
      return `${seg}<div class="v2-tbl-caixa"><table class="v2-tbl edu-tbl"><thead><tr><th>Rota</th><th class="so-largo">Escola</th><th class="n">Alunos</th><th>Saída</th><th>Hoje</th><th>Vistoria</th></tr></thead><tbody>
        ${mostrar.map((rt) => `<tr${rt.ocorrenciaId ? ` data-alerta="${esc(rt.ocorrenciaId)}" class="clicavel"` : ''}><td class="t"><b>${esc(rt.nome)}</b><small>${esc(rt.lugar)} · ${rt.veiculo === 'van' ? 'van' : 'ônibus'} · ${rt.km} km</small></td>
          <td class="so-largo">${esc(nomeCurto(rt.escola))}</td><td class="n">${fmt(rt.alunos)}</td><td class="mono">${esc(rt.partida)}</td>
          <td>${sit(...SIT_ROTA[rt.situacao])}${rt.minutos && rt.situacao !== 'parada' ? `<small class="edu-min">+${rt.minutos} min</small>` : ''}</td>
          <td>${sit(...SIT_VIST[rt.vistoria.situacao])}${rt.vistoria.ate && rt.vistoria.situacao === 'vence' ? `<small class="edu-min">até ${dataCurta(rt.vistoria.ate)}</small>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      ${filtradas.length > 12 ? `<button type="button" class="link-mais" data-edu="rotas-todas">${estado.todasRotas ? 'Mostrar menos' : `Mostrar todas as ${filtradas.length}`}</button>` : ''}`;
    }

    // ================= Matrículas =================
    const nomeEscola = (id) => ((GC.data.educacao.escolas || []).find((e) => e.id === id) || { nome: id }).nome;
    const nomeBairro = (id) => ((GC.data.bairros || []).find((b) => b.id === id) || { nome: '' }).nome;
    const dataExtenso = (iso) => { const [, m, d] = iso.split('-'); return `${+d} de ${MESES_LONGOS[+m - 1]}`; };
    function matriculas() {
      const M = GC.matriculasRede;
      if (!M) return GC.htmlCalmo('As matrículas não estão carregadas nesta página.');
      const r = M.resumo(ctx());
      const cal = r.calendario;
      const ren = r.renovacao;
      const c = r.contagem;
      const vs = Object.fromEntries(r.vagas.map((v) => [v.escolaId, v]));
      const titulo = cal.renovacao.fase === 'antes'
        ? `A renovação da matrícula de ${cal.ano} abre em ${dataExtenso(cal.renovacao.de)}`
        : cal.renovacao.fase === 'aberta' ? `<b data-contar="${ren.pct}" data-sufixo="%">${pct(ren.pct)}</b> dos alunos já renovaram a matrícula para ${cal.ano}`
          : `${pct(ren.pct)} renovaram; <b>${fmt(ren.faltam)}</b> não renovaram e vão para a busca ativa`;
      const sub = cal.renovacao.fase === 'aberta'
        ? `Faltam ${plural(cal.renovacao.faltamUteis, 'dia útil', 'dias úteis')} até ${dataExtenso(cal.renovacao.ate)}: ${fmt(ren.faltam)} alunos ainda não renovaram. ${plural(c.total, 'pedido de vaga nova chegou', 'pedidos de vaga nova chegaram')}, ${fmt(c.portal)} pelo portal, e ${c.semResposta} ${c.semResposta === 1 ? 'espera' : 'esperam'} resposta.`
        : `${plural(c.total, 'pedido de vaga nova', 'pedidos de vaga nova')} até agora, ${fmt(c.portal)} pelo portal. As aulas começam em ${dataExtenso(cal.aulas)}.`;
      // Pedidos
      const filtro = estado.filtroPedidos;
      const lista = r.pedidos.filter((p) => p.situacao !== 'cancelado' && (filtro === 'sem_resposta' ? ['recebido', 'documento'].includes(p.situacao) : filtro === 'portal' ? p.origem === 'portal' : true));
      // O que acabou de chegar pelo portal vai para o topo (a família está esperando a resposta agora).
      const agoraMs = GC.agora ? GC.agora() : Date.now();
      const novo = (p) => p.situacao === 'recebido' && agoraMs - p.criadoEm < 2 * 3600000;
      lista.sort((a, b) => novo(b) - novo(a) || (novo(a) ? b.criadoEm - a.criadoEm : 0));
      const mostrar = estado.todosPedidos ? lista : lista.slice(0, 6);
      // Na creche a vaga é a da fila da unidade; nas outras etapas, o saldo da escola.
      const vagaTxt = (p, v1) => {
        if (p.etapa === 'creche') { const u = r.creche.unidades.find((x) => x.escolaId === p.opcoes[0]); return u ? ` <small>(${u.saldo < 0 ? `creche sem vaga, ${fmt(u.fila + u.portal + u.pedidos)} na fila` : `${fmt(u.saldo)} vagas na creche`})</small>` : ''; }
        return v1 ? ` <small>(${v1.situacao === 'falta' ? 'sem vaga' : `${fmt(Math.max(0, v1.saldo))} vagas`})</small>` : '';
      };
      const pedidoHtml = (p, i) => {
        const et = M.etapaDe(p.etapa);
        const v1 = vs[p.opcoes[0]];
        const podeConfirmar = p.etapa !== 'creche' || (r.creche.unidades.find((u) => u.escolaId === p.opcoes[0]) || { saldo: 1 }).saldo > 0;
        const aberto = ['recebido', 'documento'].includes(p.situacao);
        const detalhe = p.situacao === 'vaga_confirmada' || p.situacao === 'outra_escola' ? ` · ${nomeCurto(nomeEscola(p.escolaId))}` : p.situacao === 'documento' && p.documento ? ` · ${p.documento}` : '';
        return `<li class="${p.atrasado ? 't-critico' : ''}" style="--i:${i}">
          <div class="edu-pedido-topo"><span class="mono">${esc(p.protocolo)}</span><span class="edu-tag${p.origem === 'portal' ? '' : ' t-neutro'}">${p.origem === 'portal' ? 'pelo portal' : 'na escola'}</span><small>${esc(haQuanto(Math.round((agoraMs - p.criadoEm) / 3600000)))}</small>${sit(...SIT_PEDIDO[p.situacao])}${detalhe ? `<small>${esc(detalhe.slice(3))}</small>` : ''}</div>
          <b>${esc(et ? `${et.nome} (${et.idade})` : p.etapa)}${p.tipo === 'transferencia' ? ' · transferência' : ''} · ${esc(nomeBairro(p.bairroId))}</b>
          <p>1ª opção: ${esc(nomeCurto(nomeEscola(p.opcoes[0])))}${vagaTxt(p, v1)}${p.opcoes[1] ? ` · 2ª: ${esc(nomeCurto(nomeEscola(p.opcoes[1])))}` : ''}</p>
          <span class="edu-caso-pe">${novo(p) ? '<span class="edu-tag t-novo">acabou de chegar</span>' : ''}${p.transporte ? '<span class="edu-tag">precisa de transporte</span>' : ''}${p.aee ? '<span class="edu-tag">atendimento especializado</span>' : ''}${p.bolsaFamilia ? '<span class="edu-tag">Bolsa Família</span>' : ''}${p.atrasado ? '<span class="edu-tag t-critico">mais de 2 dias sem resposta</span>' : ''}</span>
          <div class="edu-acoes">${aberto ? `${podeConfirmar ? `<button type="button" class="btn-acao" data-edu="mt" data-acao="confirmar" data-p="${esc(p.protocolo)}">${ic('check')} Confirmar na 1ª opção</button>` : ''}
            ${p.opcoes[1] ? `<button type="button" class="btn-acao" data-edu="mt" data-acao="outra" data-p="${esc(p.protocolo)}">${ic('arrows-exchange')} Oferecer a 2ª</button>` : ''}
            ${p.situacao !== 'documento' ? `<button type="button" class="btn-acao" data-edu="mt" data-acao="documento" data-p="${esc(p.protocolo)}">${ic('file-alert')} Pedir documento</button>` : ''}
            <button type="button" class="btn-acao" data-edu="mt" data-acao="espera" data-p="${esc(p.protocolo)}">${ic('hourglass')} Lista de espera</button>`
            : p.decididoEm ? `<button type="button" class="link-mais" data-edu="mt-desfazer" data-p="${esc(p.protocolo)}">Desfazer</button>` : ''}</div></li>`;
      };
      const segPed = `<span class="v2-seg p" role="group" aria-label="Quais pedidos">${[['sem_resposta', `Esperando (${c.semResposta + c.documento})`], ['portal', `Pelo portal (${c.portal})`], ['todos', `Todos (${c.total})`]].map(([v, t]) => `<button type="button" data-edu="mt-filtro" data-v="${v}" aria-pressed="${filtro === v}">${t}</button>`).join('')}</span>`;
      const ORDEM_SALDO = { falta: 0, apertada: 1, sobra: 2 };
      const vagasLista = estado.filtroVagas === 'apertadas'
        ? r.vagas.filter((v) => v.pedidos > 0 || v.situacao !== 'sobra').sort((a, b) => ORDEM_SALDO[a.situacao] - ORDEM_SALDO[b.situacao] || b.pedidos - a.pedidos || a.saldo - b.saldo).slice(0, 8)
        : r.vagas.slice().sort((a, b) => a.saldo - b.saldo).slice(0, 12);
      const n9 = r.nono;
      return `
        <section class="cartao-escuro edu-abre edu-matricula">
          <div class="edu-abre-topo"><span class="ponto-vivo" aria-hidden="true"></span><span class="mono">Matrícula ${cal.ano} · calendário de exemplo, a Secretaria define o dela</span></div>
          <h3>${titulo}</h3>
          <p>${esc(sub)}</p>
          <div class="edu-abre-chips">
            <span>${ic('clock-exclamation')} ${plural(c.atrasados, 'pedido sem resposta', 'pedidos sem resposta')} há mais de 2 dias</span>
            <span>${ic('baby-carriage')} ${plural(r.creche.faltam, 'criança sem vaga', 'crianças sem vaga')} na creche</span>
            <span>${ic('bus')} ${plural(c.transporte, 'novo aluno precisa', 'novos alunos precisam')} de transporte</span>
            <span>${ic('school')} ${fmt(n9.concluintes)} saem do 9º ano para o Estado</span>
          </div>
        </section>
        <div class="edu-placas">
          ${placa(ren.pct >= 90 || cal.renovacao.fase === 'antes' ? 'menta' : 'ceu', 'Renovação', cal.renovacao.fase === 'antes' ? '—' : pct(ren.pct), `${fmt(ren.renovados)} de ${fmt(ren.continuam)} · faltam ${fmt(ren.faltam)}`)}
          ${placa('lavanda', 'Pedidos de vaga nova', fmt(c.total), `${fmt(c.portal)} pelo portal · ${fmt(c.confirmados)} com vaga confirmada`)}
          ${placa(c.atrasados ? 'pessego' : 'nevoa', 'Esperando resposta', fmt(c.semResposta), `${fmt(c.atrasados)} há mais de 2 dias · ${fmt(c.documento)} com documento pendente`)}
          ${placa(r.creche.faltam ? 'pessego' : 'menta', 'Creche: sem vaga', fmt(r.creche.faltam), `${fmt(r.creche.fila + r.creche.portal + r.creche.pedidos)} esperando · ${fmt(r.creche.abrem)} vagas abrem em ${cal.ano}`)}
        </div>
        <div class="edu-grade">
          <section class="painel-card edu-pedidos"><h3>Pedidos de vaga <small>do portal e das escolas: o que acabou de chegar e o mais antigo primeiro</small></h3>
            ${segPed}
            ${mostrar.length ? `<ul class="edu-pedido-lista">${mostrar.map(pedidoHtml).join('')}</ul>` : GC.htmlCalmo('Nenhum pedido esperando resposta.')}
            ${lista.length > 6 ? `<button type="button" class="link-mais" data-edu="mt-todos">${estado.todosPedidos ? 'Mostrar menos' : `Mostrar todos os ${lista.length}`}</button>` : ''}
          </section>
          <div class="edu-coluna-dir">
            <section class="painel-card edu-renovacao"><h3>Renovação por escola <small>as que estão mais atrasadas</small></h3>
              ${cal.renovacao.fase === 'antes' ? `<p class="edu-rodape">Abre em ${dataExtenso(cal.renovacao.de)}.</p>` : `<ul class="edu-barras">${ren.maisAtrasadas.map((v) => `<li><span>${esc(nomeCurto(v.escola))} <small>${esc(v.lugar)}</small></span>${barra(v.renovadosPct, 100, v.renovadosPct < ren.pct - 5 ? 'baixa' : '')}<b>${pct(v.renovadosPct)}</b></li>`).join('')}</ul>
              <div class="edu-acoes">${botaoDemanda('Lembrar as famílias', `Lembrar as famílias que ainda não renovaram a matrícula (até ${dataExtenso(cal.renovacao.ate)})`, `Escolas mais atrasadas: ${ren.maisAtrasadas.map((v) => `${v.escola} (${pct(v.renovadosPct)})`).join('; ')}.`)}</div>`}
              <p class="edu-rodape">${ic('user-search')} Quem não renovar até ${dataExtenso(cal.renovacao.ate)} entra na busca ativa: aluno que não renova é o primeiro sinal de evasão. <button type="button" class="link-mais" data-edu-aba="busca">Ver a busca ativa</button></p>
            </section>
            <section class="painel-card edu-nono"><h3>Do 9º ano para o Ensino Médio <small>rede do Estado (Seduc e CREDE 2)</small></h3>
              <p class="edu-nono-num"><b>${fmt(n9.concluintes)}</b> alunos terminam o 9º ano na rede e precisam de matrícula numa escola do Estado.${n9.periodo.antes ? '' : ` <b>${fmt(n9.garantidos)}</b> já garantiram a vaga.`}</p>
              <p class="edu-rodape">${!r.fundeb.real ? 'A rede estadual publica o calendário da matrícula do Ensino Médio; a escola ajuda a família a fazer a inscrição.' : (() => { const eeep = cal.estado && cal.eeep ? cal.eeep : null; const hj = cal.hoje; const ee = !eeep ? '' : hj <= eeep.ate ? `As escolas profissionais do Estado (EEEP) recebem inscrição para 2027 até ${dataExtenso(eeep.ate)}. ` : hj <= eeep.resultado ? `O resultado das escolas profissionais do Estado (EEEP) sai em ${dataExtenso(eeep.resultado)}. ` : ''; return `${ee}${n9.periodo.antes ? 'Na matrícula de 2026, no interior, a Seduc reservou de 8 a 14 de janeiro para quem vinha das redes municipais.' : n9.periodo.aberta ? 'Período de matrícula da rede estadual para quem vem da rede municipal aberto.' : 'O período da rede estadual para quem vem da rede municipal terminou.'}`; })()} ${r.fundeb.real ? nota(true, 'calendário da Seduc como referência') : ''}</p>
              ${n9.periodo.antes ? '' : `<ul class="edu-mini">${n9.escolas.slice(0, 4).map((x) => `<li><b>${esc(nomeCurto(x.escola))}</b><span>faltam ${fmt(x.faltam)} de ${fmt(x.concluintes)}</span></li>`).join('')}</ul>`}
              <div class="edu-acoes">${botaoDemanda('Preparar as turmas do 9º ano', 'Ajudar as famílias do 9º ano a fazer a matrícula no Ensino Médio do Estado', `${n9.concluintes} concluintes do 9º ano na rede municipal. No interior, em 2026, a Seduc reservou de 8 a 14 de janeiro para quem vinha das redes municipais; as escolas profissionais (EEEP) selecionam antes, em dezembro.`)}</div>
            </section>
          </div>
        </div>
        <div class="edu-grade">
          <section class="painel-card edu-creche"><h3>Creche: quem espera e as vagas que abrem <small>fila oficial, inscrições do portal e pedidos</small></h3>
            ${r.creche.unidades.length ? `<div class="v2-tbl-caixa"><table class="v2-tbl edu-tbl"><thead><tr><th>Unidade</th><th class="n">Fila</th><th class="n so-largo">Portal</th><th class="n so-largo">Pedidos</th><th class="n">Vagas ${cal.ano}</th><th>Saldo</th></tr></thead><tbody>
              ${r.creche.unidades.slice(0, 8).map((u) => `<tr data-edu="escola" data-id="${esc(u.escolaId)}" class="clicavel"><td class="t"><b>${esc(u.escola)}</b><small>${esc(u.lugar)}</small></td><td class="n">${fmt(u.fila)}</td><td class="n so-largo">${fmt(u.portal)}</td><td class="n so-largo">${fmt(u.pedidos)}</td><td class="n">${fmt(u.abrem)}</td><td>${u.saldo < 0 ? sit('critico', `faltam ${-u.saldo}`) : sit('ok', `sobram ${u.saldo}`)}</td></tr>`).join('')}
            </tbody></table></div>` : GC.htmlCalmo('Nenhuma criança esperando vaga na creche.')}
            <p class="edu-rodape">${ic('device-mobile')} A inscrição na fila feita no Portal do Cidadão entra aqui na hora, com o protocolo da família.</p>
          </section>
          <section class="painel-card edu-fora"><h3>Crianças fora da escola <small>CadÚnico sem matrícula na rede</small></h3>
            <p class="edu-nono-num"><b>${fmt(r.fora.total)}</b> crianças e adolescentes do CadÚnico sem matrícula: ${fmt(r.fora.de4a5)} de 4 e 5 anos (a pré-escola é obrigatória) e ${fmt(r.fora.de6a14)} de 6 a 14 anos.</p>
            <ul class="edu-barras">${r.fora.bairros.slice(0, 6).map((b) => `<li><span>${esc(b.nome)}</span>${barra(b.total, r.fora.bairros[0].total)}<b>${fmt(b.total)}</b></li>`).join('')}</ul>
            <p class="edu-rodape">${ic('lock')} Aqui só o número por bairro; a lista com os nomes fica com o CRAS do território.</p>
            <div class="edu-acoes">${botaoDemanda('Busca ativa com o CRAS', 'Busca ativa da matrícula com o CRAS nos bairros com mais crianças fora da escola', r.fora.bairros.slice(0, 5).map((b) => `${b.nome}: ${b.total}`).join('; '), r.fora.bairros[0] && r.fora.bairros[0].bairroId)}</div>
          </section>
        </div>
        <div class="edu-grade edu-grade-inversa">
          <section class="painel-card edu-vagas"><h3>Vagas por escola <small>${cal.ano}: capacidade, quem continua e os pedidos</small></h3>
            <span class="v2-seg p" role="group" aria-label="Quais escolas">${[['apertadas', 'Mais procuradas'], ['todas', 'Todas']].map(([v, t]) => `<button type="button" data-edu="mt-vagas" data-v="${v}" aria-pressed="${estado.filtroVagas === v}">${t}</button>`).join('')}</span>
            <div class="v2-tbl-caixa"><table class="v2-tbl edu-tbl"><thead><tr><th>Escola</th><th class="n so-largo">Vagas</th><th class="n so-largo">Continuam</th><th class="n">Renovaram</th><th class="n">Pedidos</th><th>Saldo</th></tr></thead><tbody>
              ${vagasLista.map((v) => `<tr data-edu="escola" data-id="${esc(v.escolaId)}" class="clicavel"><td class="t"><b>${esc(v.escola)}</b><small>${esc(v.lugar)}</small></td><td class="n so-largo">${fmt(v.capacidade)}</td><td class="n so-largo">${fmt(v.continuam)}</td><td class="n">${pct(v.renovadosPct)}</td><td class="n">${fmt(v.pedidos)}</td><td>${sit(...SIT_SALDO[v.situacao])}<small class="edu-min">${v.saldo >= 0 ? `${v.saldo} livres` : `${-v.saldo} a mais`}</small></td></tr>`).join('')}
            </tbody></table></div>
            <p class="edu-rodape">No fundamental sobra vaga: ${fmt(r.sobram)} lugares livres na rede. O aperto é na creche e nas escolas da sede mais procuradas.</p>
          </section>
          <section class="painel-card edu-transp-novos"><h3>Transporte para os novos <small>pedidos que precisam de rota</small></h3>
            ${r.transporte.length ? `<ul class="edu-mini">${r.transporte.slice(0, 7).map((t) => `<li><b>${esc(nomeCurto(t.escola))}</b><span>${plural(t.pedidos, 'aluno', 'alunos')} · ${t.cabe ? `cabe na ${esc(t.rotas[0])}` : t.rotas.length ? 'rota cheia' : 'sem rota'}</span></li>`).join('')}</ul>
              <div class="edu-acoes">${botaoDemanda('Passar à Coordenação de Transporte', 'Incluir os novos alunos de 2027 nas rotas do transporte escolar', r.transporte.map((t) => `${t.escola}: ${t.pedidos} (${t.cabe ? 'cabe' : 'precisa de lugar'})`).join('; '))}</div>` : GC.htmlCalmo('Nenhum pedido novo precisa de transporte.')}
            <p class="edu-rodape">${ic('bus')} As rotas são as mesmas da aba Hoje. <button type="button" class="link-mais" data-edu-aba="hoje">Ver as rotas</button></p>
          </section>
        </div>
        <section class="painel-card edu-fundeb-mat">
          <div><h3>${ic('coin')} Matrícula também é dinheiro</h3>
            <p>Quem está matriculado na data do Censo Escolar (${dataExtenso(cal.censo.data)} de ${cal.censo.data.slice(0, 4)}, a ${esc(cal.censo.regra.split(' (')[0])}) conta para o Fundeb de ${cal.censo.fundeb}. Em 2026, o valor mínimo por aluno foi de <b>R$ ${r.fundeb.vaafMin.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</b> por ano: cada criança fora da escola é dinheiro que não chega.</p></div>
          <div class="edu-fundeb-num"><b>≈ R$ ${fmt(Math.round((r.fora.total * r.fundeb.vaafMin) / 1e5) / 10)} mi</b><small>por ano, se as ${fmt(r.fora.total)} crianças fora da escola forem matriculadas até o Censo</small>${nota(false, 'estimativa')}</div>
        </section>
        ${rodape([[r.fundeb.real ? 'Matrículas por escola: Censo Escolar 2025 (INEP)' : 'Escolas e matrículas da cidade de demonstração', r.fundeb.real], ['Data do Censo (última quarta-feira de maio) e VAAF mínimo de 2026 (Portaria Interministerial nº 14/2025)', true], ['Calendário da Seduc (matrícula de 2026 no interior e seleção das EEEP para 2027)', true], ['Calendário municipal, renovação, pedidos, vagas, fila e crianças fora da escola: simulados', false]])}`;
    }

    // ================= Aprendizagem =================
    function aprendizagem() {
      const a = R().aprendizagem();
      const reais = a.real;
      const niv = a.niveisNomes;
      const CORES_NIV = ['n0', 'n1', 'n2', 'n3', 'n4'];
      const lista = estado.filtroAprend === 'atencao' ? a.escolas.filter((x) => x.situacao !== 'ok') : a.escolas;
      return `
        <div class="edu-placas">
          ${placa('menta', 'Alfabetizados no 2º ano', pct(a.alfabetizadosPct), `diagnóstica de saída · ${pct(a.rodadas[0].pct)} na entrada`)}
          ${placa('ceu', 'No nível desejável', pct(a.desejavelPct), `${fmt(a.alunos2ano)} crianças em ${fmt(a.turmas)} turmas`)}
          ${placa(a.naoAlfabetizados ? 'pessego' : 'menta', 'Crianças que ainda não leem', fmt(a.naoAlfabetizados), `${plural(a.porSituacao.critica + a.porSituacao.atencao, 'escola pede', 'escolas pedem')} atenção`)}
          ${placa('lavanda', '5º ano no nível adequado', `${pct(a.quinto.lp)}`, `Português · Matemática ${pct(a.quinto.mat)}`)}
        </div>
        ${reais ? `<div class="edu-real">${ic('circle-check')}<span><b>Dado oficial:</b> em ${reais.alfabetizacao.ano}, ${pct(reais.alfabetizacao.pct)} dos alunos de ${esc(GC.cidade.nome)} estavam alfabetizados, ${esc(reais.alfabetizacao.posicao)}.${reais.ideb ? ` Ideb ${reais.ideb.ano}: ${String(reais.ideb.anosIniciais).replace('.', ',')} nos anos iniciais e ${String(reais.ideb.anosFinais).replace('.', ',')} nos anos finais.` : ''}</span></div>` : ''}
        <div class="edu-grade">
          <section class="painel-card edu-visitar"><h3>Visitar esta semana <small>onde mais crianças ainda não leem</small></h3>
            ${a.visitar.length ? `<ol class="edu-cartoes">${a.visitar.map((x, i) => `<li style="--i:${i}">
              <div class="edu-cartao-topo">${sit(...SIT_ESCOLA[x.situacao])}<span class="mono">${esc(x.lugar)}</span></div>
              <b>${esc(x.escola)}</b><p>${esc(x.porque)}.</p>
              <div class="edu-rodadas" role="img" aria-label="Alfabetizados por avaliação: ${x.rodadas.map((v, k) => `${esc(a.rodadas[k].nome)} ${v}%`).join(', ')}">${x.rodadas.map((v, k) => `<span title="${esc(a.rodadas[k].nome)}"><em><i style="height:${v}%"></i></em><small>${v}%</small></span>`).join('')}</div>
              <div class="edu-acoes">${botaoDemanda('Passar reforço', `Plano de reforço do 2º ano na ${x.escola}`, `${x.porque}. Rodadas: ${x.rodadas.join('% → ')}%.`, x.bairroId)}<button type="button" class="btn-acao" data-edu="escola" data-id="${esc(x.escolaId)}">${ic('map-pin')} Mapa</button></div>
            </li>`).join('')}</ol>` : GC.htmlCalmo('Nenhuma escola abaixo de 85% de alfabetização no 2º ano.')}
          </section>
          <section class="painel-card edu-niveis"><h3>Como as crianças estão <small>padrões do SPAECE-Alfa</small></h3>
            <div class="edu-empilhada" role="img" aria-label="${esc(niv.map(([id, nome]) => `${nome}: ${pct(a.niveis[id])}`).join('; '))}">${niv.map(([id], k) => `<i class="${CORES_NIV[k]}" style="width:${a.niveis[id]}%"></i>`).join('')}</div>
            <ul class="edu-legenda">${niv.map(([id, nome], k) => `<li><i class="${CORES_NIV[k]}"></i>${esc(nome)} <b>${pct(a.niveis[id])}</b></li>`).join('')}</ul>
            <h4>As três avaliações do ano</h4>
            <ul class="edu-barras">${a.rodadas.map((r) => `<li><span>${esc(r.nome)} <small class="mono">${esc(r.mes)}</small></span>${barra(r.pct)}<b>${pct(r.pct)}</b></li>`).join('')}</ul>
            <p class="edu-rodape">Alfabetizado = suficiente + desejável. ${a.real ? 'Cada criança alfabetizada também conta no ICMS da educação.' : ''} <button type="button" class="link-mais" data-edu-aba="recursos">Ver o dinheiro em jogo</button></p>
          </section>
        </div>
        <section class="painel-card edu-escolas"><h3>Escola por escola <small>${plural(lista.length, 'escola', 'escolas')}</small></h3>
          <span class="v2-seg p" role="group" aria-label="Quais escolas">${[['atencao', 'Pedem atenção'], ['todas', 'Todas']].map(([v, t]) => `<button type="button" data-edu="aprend-filtro" data-v="${v}" aria-pressed="${estado.filtroAprend === v}">${t}</button>`).join('')}</span>
          <div class="v2-tbl-caixa"><table class="v2-tbl edu-tbl"><thead><tr><th>Escola</th><th class="n">2º ano</th><th class="n so-largo">Turmas</th><th>Entrada → saída</th><th class="n">Ainda não leem</th><th class="n so-largo">5º ano LP · MAT</th><th>Situação</th></tr></thead><tbody>
            ${lista.slice(0, 40).map((x) => `<tr data-edu="escola" data-id="${esc(x.escolaId)}" class="clicavel"><td class="t"><b>${esc(x.escola)}</b><small>${esc(x.lugar)}</small></td><td class="n">${fmt(x.alunos2ano)}</td><td class="n so-largo">${fmt(x.turmas)}</td>
              <td><span class="edu-evol">${x.rodadas[0]}% <i>→</i> <b>${x.alfabetizadosPct}%</b></span></td><td class="n">${fmt(x.naoAlfabetizados)}</td><td class="n so-largo">${x.quinto.lpAdequadoPct}% · ${x.quinto.matAdequadoPct}%</td><td>${sit(...SIT_ESCOLA[x.situacao])}</td></tr>`).join('')}
          </tbody></table></div>
          ${lista.length > 40 ? `<p class="edu-rodape">Mostrando 40 de ${lista.length}. Use o relatório da pasta para a lista inteira.</p>` : ''}
        </section>
        ${rodape([...(a.real ? [[`Alfabetização ${a.real.alfabetizacao.ano} (${a.real.alfabetizacao.fonte}) e Ideb (INEP)`, true]] : []), ['Avaliações de 2026 por escola e turma: simuladas', false]])}`;
    }

    // ================= Busca ativa =================
    function busca() {
      const b = R().buscaAtiva(ctx(), ler(CH.busca));
      const fases = b.fases;
      const porFase = (id) => b.casos.filter((c) => c.fase === id);
      const cartao = (c, i) => `<button type="button" class="edu-caso" data-edu="caso" data-id="${esc(c.id)}" style="--i:${i}">
        <span class="edu-caso-topo"><b>${esc(c.iniciais)}</b><span class="mono">${esc(c.id)}</span></span>
        <span>${esc(`${c.idade} anos · ${c.ano}`)}</span><small>${esc(nomeCurto(c.escola))} · ${esc(c.lugar)}</small>
        <span class="edu-caso-pe"><span class="edu-faltas">${c.fase === 'voltou' ? `voltou depois de ${plural(c.faltas, 'falta', 'faltas')}` : plural(c.faltas, 'falta', 'faltas')}</span>${c.bolsaFamilia ? '<span class="edu-tag">Bolsa Família</span>' : ''}${c.rotaParadaHoje ? '<span class="edu-tag t-critico">rota parada hoje</span>' : ''}</span>
        <small class="edu-motivo">${esc(R().MOTIVOS_BUSCA[c.motivo])}</small></button>`;
      return `
        <div class="edu-placas">
          ${placa('pessego', 'Em acompanhamento', fmt(b.abertos), '3 ou mais faltas seguidas')}
          ${placa('lavanda', 'No Conselho Tutelar', fmt(porFase('conselho').length), `${fmt(porFase('cras').length)} com o CRAS`)}
          ${placa('menta', 'Voltaram à escola', fmt(b.voltaram), 'nos últimos 7 dias')}
          ${placa('ceu', 'Bolsa Família abaixo do mínimo', fmt(b.bolsaFamilia.abaixo), 'o motivo vai para o Sistema Presença')}
        </div>
        <p class="edu-privacidade">${ic('lock')} Aqui só aparecem o código e as iniciais. O nome fica no sistema da escola.</p>
        ${(() => { const m = GC.matriculasRede ? GC.matriculasRede.resumo(ctx()) : null; if (!m || m.calendario.renovacao.fase === 'antes') return ''; const cal = m.calendario; return `<div class="edu-real edu-aviso-renov">${ic('clipboard-list')}<span>${cal.renovacao.fase === 'aberta' ? `<b>${fmt(m.renovacao.faltam)} alunos ainda não renovaram a matrícula para ${cal.ano}</b> (vai até ${dataExtenso(cal.renovacao.ate)}). Quem não renovar entra aqui, na etapa "contato da escola".` : `<b>${fmt(m.renovacao.faltam)} alunos não renovaram a matrícula para ${cal.ano}</b>: a escola faz o primeiro contato com cada família.`} <button type="button" class="link-mais" data-edu-aba="matriculas">Ver a renovação</button></span></div>`; })()}
        <div class="edu-fluxo" style="--cols:${fases.length}">${fases.map((f) => {
          const cs = porFase(f.id);
          return `<section class="edu-coluna${f.id === 'voltou' ? ' voltou' : ''}"><header><b>${esc(f.nome)}</b><span class="n">${fmt(cs.length)}</span></header><small class="edu-regra">${esc(f.regra)}</small>
            <div class="edu-coluna-lista">${cs.slice(0, 6).map(cartao).join('')}${cs.length > 6 ? `<small class="edu-mais">e mais ${cs.length - 6}</small>` : ''}</div></section>`;
        }).join('')}</div>
        ${X() ? X().riscoHtml(api) : ''}
        <div class="edu-grade">
          <section class="painel-card"><h3>Por que estão faltando <small>o que a escola levantou</small></h3>
            <ul class="edu-barras">${b.motivos.map((m) => `<li><span>${esc(m.nome)}</span>${barra(m.n, b.motivos[0].n)}<b>${fmt(m.n)}</b></li>`).join('')}</ul>
            ${b.semTransporte ? `<p class="edu-rodape">${ic('bus')} ${plural(b.semTransporte, 'caso é', 'casos são')} de transporte. <button type="button" class="link-mais" data-edu-aba="hoje">Ver as rotas de hoje</button></p>` : ''}
          </section>
          <section class="painel-card"><h3>Bolsa Família e Sistema Presença</h3>
            <p>A frequência mínima é de <b>75%</b> dos 6 aos 17 anos e de <b>60%</b> para 4 e 5 anos. A escola registra a frequência de dois em dois meses no Sistema Presença, com o motivo de quem ficou abaixo.</p>
            <p><b>${plural(b.bolsaFamilia.abaixo, 'beneficiário', 'beneficiários')}</b> da busca ativa ${b.bolsaFamilia.abaixo === 1 ? 'está' : 'estão'} abaixo do mínimo no mês: ${b.bolsaFamilia.abaixo === 1 ? 'o motivo precisa' : 'os motivos precisam'} entrar no registro de outubro e novembro.</p>
            <div class="edu-acoes">${botaoDemanda('Passar o registro às escolas', 'Registrar no Sistema Presença o motivo da baixa frequência (outubro e novembro)', `${b.bolsaFamilia.abaixo} beneficiários do Bolsa Família na busca ativa estão abaixo do mínimo no mês.`)}</div>
          </section>
        </div>
        ${rodape([['Regras do Bolsa Família (75% e 60%) e registro bimestral no Sistema Presença: gov.br (MEC e MDS)', true], ['Casos, faltas, motivos e sinais de risco de evasão: simulados', false]])}`;
    }
    function abrirCaso(id) {
      const b = R().buscaAtiva(ctx(), ler(CH.busca));
      const c = b.casos.find((x) => x.id === id);
      if (!c || !GC.pecasV2 || !GC.pecasV2.folha) return;
      const fases = R().FASES_BUSCA;
      const atual = fases.findIndex((f) => f.id === c.fase);
      const prox = fases[Math.min(fases.length - 2, atual + 1)];
      const ov = ler(CH.busca)[id];
      const corpo = `<table class="v2-kv"><tbody>
          <tr><td>Escola</td><td>${esc(c.escola)}</td></tr><tr><td>Lugar</td><td>${esc(c.lugar)}</td></tr><tr><td>Idade e ano</td><td>${c.idade} anos · ${esc(c.ano)}</td></tr>
          <tr><td>Faltas seguidas</td><td>${fmt(c.faltas)}</td></tr><tr><td>Motivo levantado</td><td>${esc(R().MOTIVOS_BUSCA[c.motivo])}</td></tr><tr><td>Bolsa Família</td><td>${c.bolsaFamilia ? 'Sim' : 'Não'}</td></tr>
          <tr><td>Etapa</td><td>${esc(fases[atual].nome)}</td></tr></tbody></table>
        <p class="edu-regra">${esc(fases[atual].regra)}.</p>
        ${c.rotaParadaHoje ? `<p class="edu-maia">${ic('@maia')} A rota da escola está parada hoje: a falta pode ser de transporte, não da família.</p>` : ''}
        ${ov ? `<p class="edu-rodape">Última mudança: ${esc(fases.find((f) => f.id === ov.fase).nome)}${ov.quem ? ` por ${esc(ov.quem)}` : ''}${ov.nota ? `: "${esc(ov.nota)}"` : ''}.</p>` : ''}
        <label class="cb-campo">O que aconteceu<textarea rows="3" maxlength="280" class="edu-caso-nota" placeholder="Ex.: a mãe atendeu e disse que o menino volta na segunda"></textarea></label>`;
      const pe = `${c.fase !== 'voltou' ? `<button type="button" class="btn-sec" data-mover="voltou">${ic('check')} Voltou à escola</button>` : ''}
        ${c.fase !== 'voltou' && prox && prox.id !== c.fase ? `<button type="button" class="btn-primario" data-mover="${prox.id}">${esc(prox.id === 'conselho' ? 'Encaminhar ao Conselho Tutelar' : prox.id === 'cras' ? 'Encaminhar ao CRAS' : 'Marcar visita à família')}</button>` : ''}
        ${c.fase === 'voltou' ? `<button type="button" class="btn-sec" data-mover="escola">Faltou de novo</button>` : ''}`;
      const f = GC.pecasV2.folha({ rotulo: `Busca ativa: ${c.id}`, topo: `<span class="mono">Busca ativa · ${esc(c.id)}</span>`, titulo: esc(c.iniciais), sub: esc(`${c.idade} anos · ${c.ano} · ${plural(c.faltas, 'falta', 'faltas')} seguidas`), corpo, pe });
      f.el.querySelectorAll('[data-mover]').forEach((bt) => { bt.onclick = () => {
        const notaTxt = (f.el.querySelector('.edu-caso-nota') || {}).value || '';
        const r = R().moverCaso(ler(CH.busca), id, bt.dataset.mover, { nota: notaTxt, quem: quem(), agora: GC.agora ? GC.agora() : Date.now() });
        if (r.ok) { gravar(CH.busca, r.overrides); f.fechar(); redesenhar(); }
      }; });
    }

    // ================= Dinheiro em jogo =================
    function recursos() {
      const m = R().dinheiro(ctx());
      const v = m.vaar;
      const ic2 = m.icms;
      const real = m.real;
      const part = v.participacao;
      const pesos = ic2.pesos;
      return `
        <section class="cartao-escuro edu-abre edu-dinheiro">
          <div class="edu-abre-topo"><span class="mono">por ano · ${real ? 'com os números oficiais de 2026' : 'valores de exemplo'}</span></div>
          <h3>Cerca de <b>${mi(m.total)}</b> dependem do resultado da Educação</h3>
          <p>${real ? `O VAAR do Fundeb trouxe ${mi(v.valor)} em 2026, o ${v.posicaoCE}º maior valor do Ceará, e a parte do ICMS que o Estado distribui pela educação rende por volta de ${mi(ic2.anoEstimado)} por ano.` : 'A complementação VAAR e a parte do ICMS distribuída pela educação, com valores de exemplo para esta cidade.'}</p>
        </section>
        <div class="edu-placas">
          ${placa('menta', 'VAAR do Fundeb em 2026', mi(v.valor), real ? `${v.posicaoCE}º maior do Ceará` : 'valor de exemplo', real ? nota(true, 'oficial') : nota(false, 'simulado'))}
          ${placa('ceu', 'ICMS pela educação', `≈ ${mi(ic2.anoEstimado)}`, real ? `${String(Math.round(ic2.fatiaEdu * 1000) / 10).replace('.', ',')}% do ICMS que a cidade recebe` : 'por ano, de exemplo', nota(false, 'estimativa'))}
          ${placa('lima', 'Se chegar à média do Estado', `+ ${mi(ic2.ganhoMedia)}`, 'por ano, no ICMS da educação', nota(false, 'estimativa'))}
          ${placa('lavanda', 'VAAR de 2027', real ? 'Habilitada' : '—', real ? `${v.habilitados2027} das 184 cidades do Ceará habilitadas` : '', real ? nota(true, 'oficial') : '')}
        </div>
        <div class="edu-grade">
          <section class="painel-card edu-icms"><h3>Como o ICMS chega à cidade</h3>
            <p>O Ceará reparte a cota do ICMS dos municípios por quatro critérios. A educação pesa ${pesos.educacao}%, medida pelo SPAECE: a alfabetização no 2º ano e o 5º ano em Português e Matemática.</p>
            <div class="edu-empilhada grande" role="img" aria-label="Valor adicionado ${pesos.vaf}%, educação ${pesos.educacao}%, saúde ${pesos.saude}%, meio ambiente ${pesos.ambiente}%"><i class="vaf" style="width:${pesos.vaf}%"><small>Economia ${pesos.vaf}%</small></i><i class="edu" style="width:${pesos.educacao}%"><small>Educação ${pesos.educacao}%</small></i><i class="sau" style="width:${pesos.saude}%"><small>Saúde ${pesos.saude}%</small></i><i class="amb" style="width:${pesos.ambiente}%"></i></div>
            ${real ? `<h4>A fatia de ${esc(GC.cidade.nome)} no índice da educação</h4>
            <ul class="edu-barras"><li><span>${esc(GC.cidade.nome)}</span>${barra(ic2.participacao * 100, 0.7)}<b>${String(Math.round(ic2.participacao * 100000) / 1000).replace('.', ',')}%</b></li>
              <li><span>Média das 184 cidades</span>${barra(ic2.media * 100, 0.7, 'ref')}<b>${String(Math.round(ic2.media * 100000) / 1000).replace('.', ',')}%</b></li></ul>
            <p class="edu-rodape">A cidade está abaixo da média do Estado neste índice. Cada escola que melhora a alfabetização no 2º ano puxa a fatia para cima.</p>` : ''}
            <h4>Onde está o ganho</h4>
            <ul class="edu-mini">${m.aprendizagem.visitar.map((x) => `<li><b>${esc(nomeCurto(x.escola))}</b><span>${plural(x.naoAlfabetizados, 'criança ainda não lê', 'crianças ainda não leem')}</span></li>`).join('')}</ul>
            <button type="button" class="link-mais" data-edu-aba="aprendizagem">Ver turma a turma</button>
          </section>
          <section class="painel-card edu-vaar"><h3>As cinco condições do VAAR <small>Lei nº 14.113/2020</small></h3>
            <ul class="edu-checklist">${v.condicoes.map((c) => `<li>${sit(...SIT_COND[c.situacao])}<div><b>${esc(c.nome)}</b><small>${esc(c.nota)}</small></div></li>`).join('')}</ul>
            <h4>Escolas abaixo de 80% de participação <small>a próxima prova é o Saeb 2027</small></h4>
            ${part.abaixo80.length ? `<ul class="edu-mini">${part.abaixo80.map((x) => `<li><b>${esc(nomeCurto(x.escola))}</b><span>${x.pct}% · ${esc(x.lugar)}</span></li>`).join('')}</ul>
              <div class="edu-acoes">${botaoDemanda('Mobilizar as famílias', 'Plano de participação no Saeb 2027 (meta: 80% ou mais em cada escola)', `Escolas abaixo de 80% na última edição: ${part.abaixo80.map((x) => `${x.escola} (${x.pct}%)`).join('; ')}.`)}</div>` : GC.htmlCalmo('Todas as escolas acima de 80% de participação.')}
          </section>
        </div>
        ${GC.redeEscolas ? (() => { const l = GC.redeEscolas.lotacao(ctx()); const m = GC.redeEscolas.merenda(ctx(), GC.lerOverridesEscolas()); const c = l.custo; return `<div class="edu-grade">
          <div class="edu-real">${ic('users')}<span><b>Salários e os 70% do Fundeb:</b> pelo menos 70% do Fundeb vai para a remuneração dos profissionais da educação${c.receitaFundeb ? ` (≈ ${mi(c.minimo70)} de ≈ ${mi(c.receitaFundeb)} estimados)` : ''}. O seletivo de ${l.ano} custa ≈ ${mi(c.seletivoAno)} por ano. <button type="button" class="link-mais" data-edu-aba="professores">Ver Professores</button></span></div>
          <div class="edu-real">${ic('tools-kitchen-2')}<span><b>Merenda (PNAE):</b> ≈ ${mi(m.pnae.repasseAno)} por ano do governo federal, pelo valor por aluno de 2026; pelo menos ${m.pnae.afMinPct}% na agricultura familiar (hoje ${pct(m.pnae.afPct)}). <button type="button" class="link-mais" data-edu-aba="merenda">Ver a Merenda</button></span></div></div>`; })() : ''}
        ${GC.matriculasRede ? (() => { const f = GC.matriculasRede.fundeb(); return `<div class="edu-real">${ic('coin')}<span><b>A matrícula também é dinheiro:</b> o Fundeb reparte pelo número de alunos no Censo Escolar. Em 2026, o valor mínimo por aluno foi de R$ ${f.vaafMin.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} por ano. <button type="button" class="link-mais" data-edu-aba="matriculas">Ver as matrículas de ${GC.CALENDARIO_MATRICULA.ano}</button></span></div>`; })() : ''}
        <section class="painel-card edu-notadez"><h3>Prêmio Escola Nota Dez <small>o Estado premia as escolas com melhor resultado no SPAECE</small></h3>
          <div class="edu-grade">
            <div><h4>Com chance de prêmio</h4>${m.notaDez.candidatas.length ? `<ul class="edu-mini">${m.notaDez.candidatas.map((x) => `<li><b>${esc(nomeCurto(x.escola))}</b><span>${x.alfabetizadosPct}% alfabetizados · ${x.niveis.desejavel}% no desejável</span></li>`).join('')}</ul>` : '<p class="edu-rodape">Nenhuma escola no patamar de prêmio nesta diagnóstica.</p>'}</div>
            <div><h4>Que podem receber apoio</h4>${m.notaDez.apoio.length ? `<ul class="edu-mini">${m.notaDez.apoio.map((x) => `<li><b>${esc(nomeCurto(x.escola))}</b><span>${x.alfabetizadosPct}% alfabetizados</span></li>`).join('')}</ul>` : '<p class="edu-rodape">Nenhuma escola abaixo de 75% de alfabetização.</p>'}</div>
          </div>
        </section>
        ${rodape(real ? [[`VAAR 2026 e 2027: ${v.fonte}; ${v.fonte2027}`, true], [`ICMS: ${ic2.fonte}`, true], ['Valor em reais do ICMS da educação e ganho até a média: estimativas a partir do índice e do repasse mensal', false], ['Participação por escola e diagnósticas: simuladas', false]]
          : [['Todos os valores desta aba são de exemplo', false]])}`;
    }

    // ================= Prazos =================
    function prazos() {
      const feitos = ler(CH.prazos);
      const lista = R().prazos(ctx()).map((p) => (feitos[p.id] ? Object.assign({}, p, { situacao: 'feito', tom: 'ok' }) : p));
      const abertos = lista.filter((p) => p.situacao !== 'feito');
      const prox = abertos.find((p) => p.dias != null && p.dias >= 0);
      return `
        <div class="edu-placas">
          ${placa(prox && prox.dias <= 15 ? 'pessego' : 'ceu', 'Próximo prazo', prox ? esc(quando(prox.dias)) : '—', prox ? esc(prox.titulo) : '')}
          ${placa('lavanda', 'Em aberto', fmt(abertos.length), `${fmt(lista.length - abertos.length)} ${lista.length - abertos.length === 1 ? 'feito' : 'feitos'}`)}
          ${placa('nevoa', 'Com data oficial', fmt(lista.filter((p) => p.real).length), 'regra pública, com a fonte')}
        </div>
        <section class="painel-card edu-prazos"><h3>Calendário da pasta <small>o que vence, de quem é e de onde vem a regra</small></h3>
          <ul class="edu-prazo-lista">${lista.map((p) => `<li class="t-${p.tom}">
            <div class="edu-prazo-data"><b>${p.data ? dataCurta(p.data) : esc(p.quando)}</b><small>${p.data ? esc(quando(p.dias)) : esc(p.quandoSub || 'sem dia fixo')}</small></div>
            <div><b>${esc(p.titulo)}</b><p>${esc(p.oque)}</p>
              <small>${esc(p.orgao)} · ${esc(p.resp)}${p.ate ? ` · até ${dataCurta(p.ate)}` : ''} · ${p.real ? `regra oficial · fonte: ${esc(p.fonte)}` : 'prazo interno da Secretaria'}</small></div>
            <div class="edu-prazo-dir">${sit(...SIT_PRAZO[p.situacao])}
              ${p.situacao !== 'feito' ? `<div class="edu-acoes">${botaoDemanda('Passar', p.titulo, `${p.oque} Responsável: ${p.resp}.`)}<button type="button" class="btn-acao" data-edu="prazo-feito" data-id="${esc(p.id)}">${ic('check')} Feito</button></div>` : `<button type="button" class="link-mais" data-edu="prazo-desfazer" data-id="${esc(p.id)}">Desfazer</button>`}</div>
          </li>`).join('')}</ul>
        </section>
        ${rodape([['Censo Escolar (Portaria MEC nº 217/2026), SIOPE (30 dias após o bimestre), Bolsa Família (Sistema Presença) e VAAR (Lei nº 14.113/2020): regras oficiais', true], ['Vistoria e chamada pública: datas internas de exemplo; andamento de cada item: simulado', false]])}`;
    }

    // ================= Ofícios =================
    function oficios() {
      const ex = R().exemplosOficio();
      const resp = ler(CH.oficios);
      const sel = estado.oficio ? (estado.oficio === 'colado' ? { id: 'colado', de: 'Ofício colado', numero: '', texto: estado.colado } : ex.find((x) => x.id === estado.oficio)) : null;
      const r = estado.rascunho;
      return `
        <div class="edu-oficios">
          <section class="painel-card edu-caixa"><h3>Recebidos <small>${plural(ex.filter((x) => !resp[x.id]).length, 'a responder', 'a responder')}</small></h3>
            <ul>${ex.map((x) => `<li><button type="button" data-edu="oficio" data-id="${esc(x.id)}" aria-pressed="${estado.oficio === x.id}">
              <span class="edu-oficio-topo"><b>${esc(x.de)}</b>${resp[x.id] ? sit('ok', 'Respondido') : sit(x.prazoDias - x.recebidoHaDias <= 3 ? 'critico' : 'atencao', `vence em ${x.prazoDias - x.recebidoHaDias} dias`)}</span>
              <span>Nº ${esc(x.numero)} · ${esc(R().lerOficio(x.texto).assuntos.map((a) => a.nome).join(', '))}</span><small>recebido há ${plural(x.recebidoHaDias, 'dia', 'dias')}</small></button></li>`).join('')}
              <li><button type="button" data-edu="oficio" data-id="colado" aria-pressed="${estado.oficio === 'colado'}"><span class="edu-oficio-topo"><b>${ic('clipboard-text')} Colar outro ofício</b></span><span>A Maia lê o pedido e monta a resposta com os números da rede.</span></button></li></ul>
          </section>
          <section class="painel-card edu-oficio">${!sel ? `<div class="edu-oficio-vazio">${ic('mail-opened')}<b>Escolha um ofício à esquerda</b><p>A Maia separa o que foi pedido, busca os números da rede e escreve a resposta. Você confere e assina.</p></div>`
            : `<h3>${esc(sel.de)}${sel.numero ? ` <small>nº ${esc(sel.numero)}</small>` : ''}</h3>
              ${sel.id === 'colado' ? `<label class="cb-campo">Texto do ofício<textarea rows="7" class="edu-colado" placeholder="Cole aqui o ofício, requerimento ou pedido de informação">${esc(estado.colado)}</textarea></label>`
                : `<details class="edu-original"${r ? '' : ' open'}><summary>Ofício recebido</summary><pre>${esc(sel.texto)}</pre></details>`}
              ${!r ? `<button type="button" class="btn-primario btn-seta" data-edu="rascunhar">Rascunhar a resposta<span class="seta">${ic('@maia')}</span></button>` : `
                <div class="edu-lido">${ic('@maia')}<span>Pedido de <b>${esc(r.lido.orgaoNome)}</b> sobre <b>${esc(r.lido.assuntos.map((a) => a.nome).join(', '))}</b>${r.prazo ? `, com prazo de <b>${esc(r.prazo)}</b>` : ''}.${r.lido.casos.length ? ` Cita ${esc(r.lido.casos.join(', '))}.` : ''}</span></div>
                <div class="edu-carta"><textarea class="edu-carta-texto" rows="18" aria-label="Texto da resposta">${esc(estado.texto)}</textarea></div>
                <div class="edu-grade">
                  <div class="edu-conferir"><h4>${ic('checklist')} Conferir antes de assinar</h4><ul>${r.conferir.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
                  <div class="edu-conferir"><h4>${ic('paperclip')} Anexos</h4><ul>${r.anexos.length ? r.anexos.map((c) => `<li>${esc(c)}</li>`).join('') : '<li>Nenhum anexo sugerido</li>'}</ul></div>
                </div>
                <div class="edu-acoes edu-acoes-carta">
                  <button type="button" class="btn-primario" data-edu="word">${ic('download')} Baixar no Word</button>
                  <button type="button" class="btn-sec" data-edu="copiar">${ic('copy')} Copiar o texto</button>
                  ${sel.id !== 'colado' ? `<button type="button" class="btn-sec" data-edu="respondido" data-id="${esc(sel.id)}">${ic('check')} ${resp[sel.id] ? 'Respondido' : 'Marcar como respondido'}</button>` : ''}
                  <button type="button" class="btn-sec" data-edu="rascunhar">${ic('refresh')} Refazer com os números de agora</button>
                </div>`}`}
          </section>
        </div>
        ${rodape([['Os ofícios de exemplo seguem o modelo de pedido do MP do Ceará sobre o VAAR (kit do CAOEDUC)', true], ['Os números da resposta vêm das outras abas; o que é simulado aparece em "Conferir"', false]])}`;
    }
    function rascunhar() {
      const ex = R().exemplosOficio();
      const texto = estado.oficio === 'colado' ? estado.colado : (ex.find((x) => x.id === estado.oficio) || {}).texto;
      if (!texto || !texto.trim()) return;
      estado.rascunho = R().rascunharOficio(texto, ctx());
      estado.texto = R().textoOficio(estado.rascunho);
    }
    function baixarWord() {
      const r = estado.rascunho;
      if (!r || !GC.baixarArquivo) return;
      const m = GC.marcaDoDocumento ? GC.marcaDoDocumento() : { nomePrefeitura: `Prefeitura Municipal de ${r.cidade}`, corHex: '#14161c', logo: null };
      const linhas = estado.texto.split(/\n/);
      const html = `﻿<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(r.titulo)}</title>
        <style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt;line-height:1.45}p{margin:0 0 8pt}.cab{color:${m.corHex};font-weight:bold;font-size:13pt;margin:0}.sub{color:#555;font-size:10pt;margin:0 0 18pt}</style></head><body>
        ${m.logo ? `<p><img src="${m.logo}" alt="" height="48"></p>` : ''}<p class="cab">${esc(m.nomePrefeitura)}</p><p class="sub">Secretaria Municipal de Educação</p>
        ${linhas.map((l) => (l.trim() ? `<p>${esc(l)}</p>` : '')).join('')}</body></html>`;
      GC.baixarArquivo(html, `resposta-${(r.lido.numero || 'oficio').replace(/[^0-9a-z]+/gi, '-')}.doc`, 'application/msword');
    }

    // ================= peças comuns =================
    function botaoAlerta(id, texto) { return id ? `<button type="button" class="btn-acao" data-alerta="${esc(id)}">${ic('alert-triangle')} ${esc(texto)}</button>` : ''; }
    function botaoDemanda(rotulo, texto, detalhe, bairroId) {
      if (!GC.htmlFormTarefa || !GC.podeNaTarefa || !GC.podeNaTarefa('passar', { area: 'educacao' })) return '';
      return `<button type="button" class="btn-acao" data-edu="demanda" data-texto="${esc(texto)}" data-detalhe="${esc(detalhe || '')}" data-bairro="${esc(bairroId || '')}">${ic('clipboard-plus')} ${esc(rotulo)}</button>`;
    }
    function rodape(itens) {
      return `<footer class="edu-fontes">${itens.map(([t, real]) => nota(real, t)).join('')}</footer>`;
    }
    // Passar demanda: o formulário de sempre (GC.htmlFormTarefa numa folha), já preenchido, como no cruzamento.
    function passarDemanda(b) {
      if (!GC.htmlFormTarefa || !GC.ligarTarefas) return;
      const velho = document.getElementById('edu-demanda');
      if (velho) velho.remove();
      const host = document.createElement('div');
      host.id = 'edu-demanda';
      host.setAttribute('data-tf-caixa', '');
      const lim = GC.LIMITES_TAREFA ? GC.LIMITES_TAREFA.texto : 160;
      host.innerHTML = GC.htmlFormTarefa({ tipo: 'avulsa', id: '', nome: '', area: 'educacao' }, {}, String(b.dataset.texto || '').slice(0, lim), { folha: true });
      document.body.appendChild(host);
      GC.ligarTarefas(host, { aoConcluir: () => { host.remove(); if (opcoes.aoMudar) opcoes.aoMudar(); } });
      const form = host.querySelector('.tf-passar');
      if (!form) return;
      const campo = (n) => form.querySelector(`[name="${n}"]`);
      if (b.dataset.detalhe && campo('detalhe')) campo('detalhe').value = b.dataset.detalhe.slice(0, 600);
      if (b.dataset.bairro && campo('localBairro')) campo('localBairro').value = b.dataset.bairro;
      if (b.dataset.detalhe || b.dataset.bairro) { const extra = form.querySelector('.tf-extra'); if (extra) extra.open = true; }
      form.hidden = false;
      if (campo('texto')) campo('texto').focus({ preventScroll: true });
    }

    const extra = (nome) => () => (X() && X()[nome] ? X()[nome](api) : GC.htmlCalmo('Esta parte não está carregada nesta página.'));
    const MONTAR = { hoje, matriculas, escolas: extra('escolas'), professores: extra('professores'), merenda: extra('merenda'), inclusao: extra('inclusao'), aprendizagem, busca, recursos, prazos, oficios };
    let raiz = null;
    let abaAtual = ABA_PADRAO;
    function conteudo(aba) { return MONTAR[aba] ? MONTAR[aba]() : ''; }
    function redesenhar() {
      if (!raiz) return;
      const c = raiz.querySelector('.edu-conteudo');
      if (c) { const y = window.scrollY; c.innerHTML = conteudo(abaAtual); window.scrollTo(0, y); }
    }
    // O que muda o conteúdo: as ocorrências abertas (e a fase delas). Sem mudança, nada é redesenhado.
    const assinar = () => { const c = ctx(); return (c.ocorrencias || []).filter((o) => o.status !== 'resolvida').map((o) => `${o.id}:${o.status}`).join('|'); };

    // Pedido novo vindo do portal (outra aba): a aba de Matrículas e a de Hoje mudam na hora.
    if (GC.matriculas && GC.matriculas.assinar) GC.matriculas.assinar((ev) => { if (ev.tipo !== 'decisao' && raiz && ['matriculas', 'hoje'].includes(abaAtual)) redesenhar(); });
    function ligar(el) {
      raiz = el;
      if (el.dataset.eduLigado) return;
      el.dataset.eduLigado = '1';
      el.addEventListener('input', (e) => {
        if (e.target.matches('.edu-carta-texto')) estado.texto = e.target.value;
        if (e.target.matches('.edu-colado')) estado.colado = e.target.value;
        if (X() && X().entrada) X().entrada(e, el);
      });
      el.addEventListener('click', (e) => {
        const ab = e.target.closest('[data-edu-aba]');
        if (ab && el.contains(ab)) { if (opcoes.aoIrAba) opcoes.aoIrAba(ab.dataset.eduAba); return; }
        const al = e.target.closest('[data-alerta]');
        if (al && el.querySelector('.edu-conteudo') && el.querySelector('.edu-conteudo').contains(al)) { if (opcoes.aoAbrirAlerta) opcoes.aoAbrirAlerta(al.dataset.alerta); return; }
        const b = e.target.closest('[data-edu]');
        if (!b || !el.contains(b)) return;
        const acao = b.dataset.edu;
        if (acao === 'perguntar') { if (opcoes.aoPerguntar) opcoes.aoPerguntar(b.dataset.q); return; }
        if (acao === 'escola') { if (X()) X().abrirFicha(b.dataset.id, api); else if (opcoes.aoVerEscola) opcoes.aoVerEscola(b.dataset.id); return; }
        if (X() && X().clique(acao, b, api)) { redesenhar(); return; }
        if (acao === 'demanda') { passarDemanda(b); return; }
        if (acao === 'mt') {
          const r = GC.matriculas.decidir(b.dataset.p, b.dataset.acao, { quem: quem(), ctx: ctx() });
          if (!r.ok) return;
        }
        if (acao === 'mt-desfazer') GC.matriculas.desfazer(b.dataset.p);
        if (acao === 'mt-filtro') { estado.filtroPedidos = b.dataset.v; estado.todosPedidos = false; }
        if (acao === 'mt-todos') estado.todosPedidos = !estado.todosPedidos;
        if (acao === 'mt-vagas') estado.filtroVagas = b.dataset.v;
        if (acao === 'rotas-filtro') { estado.filtroRotas = b.dataset.v; estado.todasRotas = false; }
        if (acao === 'rotas-todas') estado.todasRotas = !estado.todasRotas;
        if (acao === 'aprend-filtro') estado.filtroAprend = b.dataset.v;
        if (acao === 'caso') { abrirCaso(b.dataset.id); return; }
        if (acao === 'prazo-feito' || acao === 'prazo-desfazer') {
          const f = ler(CH.prazos);
          if (acao === 'prazo-feito') f[b.dataset.id] = { em: GC.agora ? GC.agora() : Date.now(), quem: quem() }; else delete f[b.dataset.id];
          gravar(CH.prazos, f);
        }
        if (acao === 'oficio') { if (estado.oficio !== b.dataset.id) { estado.oficio = b.dataset.id; estado.rascunho = null; estado.texto = ''; } }
        if (acao === 'rascunhar') rascunhar();
        if (acao === 'word') { baixarWord(); return; }
        if (acao === 'copiar') {
          const t = estado.texto;
          const ok = () => { b.innerHTML = `${ic('check')} Copiado`; setTimeout(() => { if (b.isConnected) b.innerHTML = `${ic('copy')} Copiar o texto`; }, 1800); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => {}); else ok();
          return;
        }
        if (acao === 'respondido') { const f = ler(CH.oficios); f[b.dataset.id] = { em: GC.agora ? GC.agora() : Date.now(), quem: quem() }; gravar(CH.oficios, f); }
        redesenhar();
      });
    }

    return {
      barra: barraAbas,
      html(aba) { abaAtual = GC.normalizarAbaEducacao(aba); estado.assinatura = assinar(); return `<div class="edu-conteudo v2-vista" data-aba="${abaAtual}">${conteudo(abaAtual)}</div>`; },
      ligar,
      // Ficha de uma escola (#/secretaria/educacao/escolas/<id>, a Maia, o mapa): abre uma vez por pedido.
      abrirFicha(id) { if (!X() || !id) return; const at = X().fichaAberta(); if (at && at.id === id) return; X().abrirFicha(id, api); },
      // A cada render do painel: só redesenha se as ocorrências mudaram e ninguém está escrevendo.
      atualizar(el) {
        raiz = el;
        const a = assinar();
        if (a === estado.assinatura) return;
        const ativo = document.activeElement;
        if (ativo && el.contains(ativo) && /^(TEXTAREA|INPUT|SELECT)$/.test(ativo.tagName)) return;
        estado.assinatura = a;
        redesenhar();
      },
      abaPadrao: ABA_PADRAO,
    };
  };
})(window.GC = window.GC || {});
