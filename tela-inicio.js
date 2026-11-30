(function (GC) {
  // Início (revisão de 24/11): a tela de abertura do painel deixa de ser o mapa e vira um hub de ações.
  // Feedback da apresentação: menos foco no mapa (Bruno), mais simples e mais preditivo.
  //   - Saudação e uma caixa para pedir à Maia.
  //   - "Precisa de você agora": o que pede ação hoje (no máximo 4 linhas).
  //   - "Nos próximos 30 dias": o que deve acontecer pelo ritmo atual (previsão simples e explicada).
  //   - As funcionalidades como cartões de ação, cada uma com a situação de agora numa linha.
  // O perfil manda: o setor vê as ações da própria pasta (GC.rotaDoPerfil) e o que não abre não aparece.
  // Recebe opcoes.ir(rota), opcoes.perguntar(texto) e o contexto em mostrar/atualizar (js/app/telas.js).
  const esc = (t) => (GC.escaparHtml ? GC.escaparHtml(t) : String(t));
  const ic = (n) => `<i class="ti ti-${n}" aria-hidden="true"></i>`;
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const agora = () => (GC.agora ? GC.agora() : Date.now());
  const tentar = (f, padrao) => { try { return f(); } catch (e) { return padrao; } };

  // Rota de cada ação é a do gestor geral; o perfil ajusta (setor: a própria pasta).
  const ACOES = [
    { id: 'secretarias', grupo: 'acompanhar', icone: 'building-community', titulo: 'Acompanhar as secretarias', tituloSetor: 'Acompanhar a minha secretaria', desc: 'Como cada pasta está hoje e onde está o problema.', descSetor: 'Ocorrências, indicadores e equipe da pasta.', rota: { tela: 'secretarias' } },
    { id: 'metas', grupo: 'acompanhar', icone: 'target-arrow', titulo: 'Ver o plano de governo', tituloSetor: 'Ver o plano da pasta', desc: 'Compromissos do mandato e o que está atrasando.', rota: { tela: 'metas', area: null } },
    { id: 'orcamento', grupo: 'acompanhar', icone: 'receipt-2', titulo: 'Controlar o orçamento', tituloSetor: 'Controlar o orçamento da pasta', desc: 'Execução, recursos de fora, contratos e licitações.', rota: { tela: 'orcamento', area: null } },
    { id: 'entregas', grupo: 'acompanhar', icone: 'package', titulo: 'Ver obras e entregas', desc: 'O que entrega este mês e o que deve atrasar.', rota: { tela: 'entregas', mes: null } },
    { id: 'sazonal', grupo: 'acompanhar', icone: 'calendar-event', titulo: 'Preparar as épocas do ano', desc: 'Chuvas, dengue, matrículas: o que fazer antes do pico.', rota: { tela: 'sazonal', mes: null } },
    { id: 'indicadores', grupo: 'acompanhar', icone: 'chart-line', titulo: 'Consultar indicadores', desc: 'Os números da cidade, com a ficha de cada um.', rota: { tela: 'indicadores', alvo: null } },
    // O mapa fica numa faixa no fim: continua a um clique, mas deixa de ser o centro (feedback do Bruno).
    { id: 'painel', grupo: 'mapa', icone: 'map-2', titulo: 'Ver o mapa da cidade', desc: 'Ocorrências, bairros e camadas, para quando a pergunta for “onde”.', rota: { tela: 'painel' } },
    { id: 'alertas', grupo: 'agir', icone: 'bell', titulo: 'Responder alertas', desc: 'O que precisa de resposta, do mais urgente ao menos.', rota: { tela: 'alertas' } },
    { id: 'tarefas', grupo: 'agir', icone: 'clipboard-list', titulo: 'Passar e cobrar demandas', desc: 'Tarefas para as secretarias, com prazo e cobrança.', rota: { tela: 'tarefas', id: null } },
    { id: 'crise', grupo: 'agir', icone: 'urgent', titulo: 'Gabinete de crise', desc: 'Abrir ou acompanhar uma sala de crise.', rota: { tela: 'crise', id: null } },
    { id: 'relatorios', grupo: 'agir', icone: 'file-text', titulo: 'Gerar um relatório', tituloSetor: 'Gerar o relatório da pasta', desc: 'Executivo, por secretaria ou por bairro, em PDF.', descSetor: 'O relatório da pasta, pronto para PDF.', rota: { tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30' } },
    { id: 'publicacoes', grupo: 'agir', icone: 'speakerphone', titulo: 'Programar posts', desc: 'A Maia escreve, a Comunicação aprova e agenda.', rota: { tela: 'publicacoes' } },
    { id: 'cruzamento', grupo: 'agir', icone: 'chart-dots-3', titulo: 'Cruzar dados', desc: 'Compare dois indicadores e veja se andam juntos.', rota: { tela: 'cruzamento' } },
  ];
  const GRUPOS = [
    { id: 'acompanhar', nome: 'Acompanhar' },
    { id: 'agir', nome: 'Agir' },
  ];
  // As mesmas perguntas das ações prontas da Maia (js/ia/acoes-prontas.js), que ela sabe responder.
  const SUGESTOES = [
    { rotulo: 'O que fazer primeiro', texto: 'O que devo fazer primeiro?', textoSetor: 'O que eu preciso fazer hoje?' },
    { rotulo: 'O que deve atrasar?', texto: 'Quais entregas estão em risco ou atrasadas?' },
    { rotulo: 'Post sobre as obras', texto: 'Escreva a legenda do post para as redes sociais' },
  ];

  const ehSetor = () => !!(GC.visaoDe && GC.perfil && GC.visaoDe(GC.perfil) === 'pasta');
  // O que o perfil abre, já com a rota dele. O que a pessoa tirou do menu (Minha visão) sai daqui também.
  function acoesDoPerfil() {
    const setor = ehSetor();
    return ACOES.map((a) => {
      if (GC.motivoNegado && GC.motivoNegado(a.rota)) return null;
      const rota = GC.rotaDoPerfil ? GC.rotaDoPerfil(a.rota) : a.rota;
      if (!rota || rota.tela === 'cidadao') return null;
      if (GC.minhaVisao && !['painel', 'alertas', 'indicadores'].includes(a.id) && GC.minhaVisao.ocultaNoMenu(a.rota.tela)) return null;
      return Object.assign({}, a, { rota, titulo: (setor && a.tituloSetor) || a.titulo, desc: (setor && a.descSetor) || a.desc });
    }).filter(Boolean);
  }

  // ---- a situação de cada ação, numa linha, e as listas "agora" e "próximos 30 dias" ----
  function ler(ctx) {
    const areas = ctx.areas || null;
    const naArea = (a) => !areas || !a || areas.includes(a);
    const s = {};
    const agoraLista = [];
    const vem = [];

    const k = ctx.kpis || {};
    if (k.criticas) {
      s.alertas = { texto: plural(k.criticas, 'alerta crítico', 'alertas críticos'), tom: 'critico' };
      agoraLista.push({ tom: 'critico', icone: 'alert-triangle', texto: `${plural(k.criticas, 'ocorrência crítica', 'ocorrências críticas')} sem resposta final`, rota: { tela: 'alertas' }, acao: 'Ver alertas' });
    } else if (k.estouradas) s.alertas = { texto: plural(k.estouradas, 'com prazo estourado', 'com prazo estourado'), tom: 'atencao' };
    else s.alertas = { texto: 'Nada crítico agora', tom: 'ok' };
    if (k.estouradas) agoraLista.push({ tom: 'atencao', icone: 'clock-exclamation', texto: `${plural(k.estouradas, 'ocorrência', 'ocorrências')} com prazo estourado`, rota: { tela: 'alertas' }, acao: 'Cobrar' });
    if (typeof k.emAndamento === 'number') s.painel = { texto: `${plural(k.emAndamento, 'equipe', 'equipes')} em campo`, tom: 'neutro' };

    const ps = ctx.porSecretaria || [];
    if (areas && areas.length === 1) {
      const m = ps.find((x) => x.area === areas[0]);
      if (m) s.secretarias = m.criticas ? { texto: plural(m.criticas, 'crítica aberta', 'críticas abertas'), tom: 'critico' } : { texto: `${plural(m.ativas, 'ocorrência ativa', 'ocorrências ativas')}`, tom: 'neutro' };
    } else if (ps.length) {
      const comCritica = ps.filter((x) => x.criticas > 0).length;
      s.secretarias = comCritica ? { texto: `${plural(comCritica, 'pasta', 'pastas')} com crítica aberta`, tom: 'atencao' } : { texto: 'Nenhuma pasta com crítica', tom: 'ok' };
    }

    const gab = ctx.gabinetes || [];
    s.crise = gab.length ? { texto: plural(gab.length, 'sala aberta', 'salas abertas'), tom: 'critico' } : { texto: 'Nenhuma sala aberta', tom: 'neutro' };
    if (gab.length) agoraLista.push({ tom: 'critico', icone: 'urgent', texto: `Gabinete de crise ativo: ${gab[0].titulo || 'sala aberta'}`, rota: { tela: 'crise', id: gab[0].id }, acao: 'Entrar na sala' });

    const t = (ctx.tarefas || []).filter((x) => (x.status === 'a_fazer' || x.status === 'fazendo') && naArea(x.area));
    const tAtras = t.filter((x) => x.prazoEm && x.prazoEm < agora());
    s.tarefas = tAtras.length ? { texto: plural(tAtras.length, 'atrasada', 'atrasadas'), tom: 'critico' } : t.length ? { texto: plural(t.length, 'aberta', 'abertas'), tom: 'neutro' } : { texto: 'Nenhuma aberta', tom: 'ok' };
    if (tAtras.length) agoraLista.push({ tom: 'atencao', icone: 'clipboard-x', texto: `${plural(tAtras.length, 'demanda atrasada', 'demandas atrasadas')} nas secretarias`, rota: { tela: 'tarefas', id: null }, acao: 'Cobrar' });

    const metas = tentar(() => GC.metasGoverno.lista({ area: areas && areas.length === 1 ? areas[0] : null }), []);
    const mCrit = metas.filter((m) => m.status === 'critico');
    const mAten = metas.filter((m) => m.status === 'atencao');
    s.metas = mCrit.length ? { texto: `${plural(mCrit.length, 'crítica', 'críticas')}${mAten.length ? ` · ${mAten.length} em atenção` : ''}`, tom: 'critico' } : mAten.length ? { texto: `${mAten.length} em atenção`, tom: 'atencao' } : metas.length ? { texto: 'Tudo em dia', tom: 'ok' } : null;
    if (mAten.length) vem.push({ tom: 'atencao', icone: 'target-arrow', texto: `${plural(mAten.length, 'meta do plano pode', 'metas do plano podem')} atrasar`, base: 'progresso abaixo do esperado para hoje', rota: { tela: 'metas', area: null } });

    const orc = tentar(() => GC.orcamentoGestao.resumo({ areas }), null);
    if (orc) {
      const fmt = GC.orcamentoGestao.fmtMi;
      const risco = orc.externo ? orc.externo.emRiscoMi : 0;
      const crit = orc.pendencias.filter((p) => p.gravidade === 'critica');
      s.orcamento = risco > 0 ? { texto: `R$ ${fmt(risco)} podem voltar`, tom: crit.length ? 'critico' : 'atencao' } : orc.pendencias.length ? { texto: plural(orc.pendencias.length, 'pendência', 'pendências'), tom: 'atencao' } : { texto: 'Sem pendências', tom: 'ok' };
      if (crit.length) agoraLista.push({ tom: 'critico', icone: 'receipt-2', texto: crit[0].titulo, rota: { tela: 'orcamento', area: null }, acao: 'Resolver' });
      if (risco > 0) {
        const prazo = Math.min(...orc.externo.emRisco.map((x) => x.prazoDias));
        vem.push({ tom: 'critico', icone: 'cash-banknote-off', texto: `R$ ${fmt(risco)} de recursos de fora podem ser devolvidos`, base: `execução lenta; o primeiro prazo vence em ${prazo} dias`, rota: { tela: 'orcamento', area: null } });
      }
      const vencem = orc.semCobertura.filter((c) => c.venceDias <= 90);
      if (vencem.length) vem.push({ tom: 'atencao', icone: 'file-alert', texto: `${plural(vencem.length, 'contrato vence', 'contratos vencem')} sem substituto`, base: 'vencimento em até 90 dias e licitação que não termina a tempo', rota: { tela: 'orcamento', area: null } });
    }

    const ent = tentar(() => GC.entregas.resumo({ areas }), null);
    if (ent) {
      const atras = ent.atrasadas.length + ent.paradas.length;
      s.entregas = atras ? { texto: plural(atras, 'atrasada ou parada', 'atrasadas ou paradas'), tom: 'critico' } : ent.emRisco.length ? { texto: plural(ent.emRisco.length, 'em risco', 'em risco'), tom: 'atencao' } : { texto: `${ent.proximas30.length} nos próximos 30 dias`, tom: 'neutro' };
      if (ent.paradas.length) agoraLista.push({ tom: 'atencao', icone: 'barrier-block', texto: `${plural(ent.paradas.length, 'obra parada', 'obras paradas')} sem avanço`, rota: { tela: 'entregas', mes: null }, acao: 'Ver' });
      if (ent.emRisco.length) vem.push({ tom: 'atencao', icone: 'trending-down', texto: `${plural(ent.emRisco.length, 'obra deve', 'obras devem')} atrasar`, base: 'avanço abaixo do esperado para a data', rota: { tela: 'entregas', mes: null } });
      if (ent.proximas30.length) vem.push({ tom: 'ok', icone: 'package', texto: `${plural(ent.proximas30.length, 'entrega prevista', 'entregas previstas')}`, base: 'pela data atual de cada uma', rota: { tela: 'entregas', mes: null } });
    }

    const saz = tentar(() => GC.sazonal.agora(), null);
    if (saz) {
      const doPerfil = (lst) => lst.filter((x) => naArea(x.area));
      const pico = doPerfil(saz.emPico);
      const preparo = doPerfil(saz.emPreparo);
      const atr = saz.atrasadas.filter((a) => naArea((saz.todas.find((x) => x.id === a.temporadaId) || {}).area));
      s.sazonal = atr.length ? { texto: plural(atr.length, 'preparo atrasado', 'preparos atrasados'), tom: 'critico' } : pico.length ? { texto: `${pico[0].nome} no pico`, tom: 'atencao' } : preparo.length ? { texto: `Preparar: ${preparo[0].nome.toLowerCase()}`, tom: 'neutro' } : null;
      const prox = preparo[0] || doPerfil(saz.proximas)[0];
      if (prox) vem.push({ tom: 'neutro', icone: 'calendar-event', texto: `${prox.nome}: ${prox.faltamMeses ? `começa em ${plural(prox.faltamMeses, 'mês', 'meses')}` : 'começa agora'}`, base: 'calendário das épocas da cidade', rota: { tela: 'sazonal', mes: null } });
    }

    const posts = tentar(() => GC.publicacoes.lista().filter((p) => p.estado === 'aprovacao'), []);
    s.publicacoes = posts.length ? { texto: plural(posts.length, 'esperando aprovação', 'esperando aprovação'), tom: 'atencao' } : { texto: 'Nada para aprovar', tom: 'ok' };
    // Aprovar post é do gabinete (a Comunicação responde a ele): na lista de "agora" só para quem vê a cidade.
    if (posts.length && !ehSetor()) agoraLista.push({ tom: 'neutro', icone: 'speakerphone', texto: `${plural(posts.length, 'post espera', 'posts esperam')} a sua aprovação`, rota: { tela: 'publicacoes' }, acao: 'Aprovar' });

    const ordem = { critico: 0, atencao: 1, neutro: 2, ok: 3 };
    agoraLista.sort((a, b) => ordem[a.tom] - ordem[b.tom]);
    vem.sort((a, b) => ordem[a.tom] - ordem[b.tom]);
    return { s, agora: agoraLista.slice(0, 4), vem: vem.slice(0, 4) };
  }

  function saudacao(u) {
    const h = new Date(agora()).getHours();
    const oi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const nome = u && u.nome ? String(u.nome).split(' ')[0] : '';
    return nome ? `${oi}, ${nome}` : oi;
  }
  function dataHoje() {
    const t = new Date(agora()).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  GC.criarTelaInicio = function (el, opcoes) {
    let acoes = [];
    const rotaDe = new Map(); // chave do link → rota

    const linha = (x, i, lista) => {
      const chave = `${lista}:${i}`;
      rotaDe.set(chave, x.rota);
      return `<li class="ini-linha tom-${x.tom}">
          <span class="ini-linha-ic">${ic(x.icone)}</span>
          <span class="ini-linha-txt"><b>${esc(x.texto)}</b>${x.base ? `<small>Previsão: ${esc(x.base)}</small>` : ''}</span>
          <a class="ini-linha-ir" href="${GC.hashDe(x.rota)}" data-ini-ir="${chave}">${esc(x.acao || 'Ver')} ${ic('chevron-right')}</a>
        </li>`;
    };
    const listas = (dados) => `
      <section class="ini-bloco" aria-labelledby="ini-agora-tit">
        <h3 id="ini-agora-tit">${ic('hand-finger')} Precisa de você agora</h3>
        ${dados.agora.length ? `<ul class="ini-linhas">${dados.agora.map((x, i) => linha(x, i, 'agora')).join('')}</ul>` : `<p class="ini-vazio">${ic('circle-check')} Nada urgente agora.</p>`}
      </section>
      <section class="ini-bloco ini-bloco-vem" aria-labelledby="ini-vem-tit">
        <h3 id="ini-vem-tit">${ic('crystal-ball')} Nos próximos 30 dias</h3>
        ${dados.vem.length ? `<ul class="ini-linhas">${dados.vem.map((x, i) => linha(x, i, 'vem')).join('')}</ul>` : `<p class="ini-vazio">${ic('circle-check')} Nada previsto que peça atenção.</p>`}
      </section>`;
    const status = (st) => (st ? `<span class="ini-status tom-${st.tom}">${esc(st.texto)}</span>` : '');
    const cartao = (a, st) => `<a class="ini-cartao" href="${GC.hashDe(a.rota)}" data-ini-acao="${a.id}">
        <span class="ini-cartao-ic">${ic(a.icone)}</span>
        <span class="ini-cartao-txt"><b>${esc(a.titulo)}</b><small>${esc(a.desc)}</small><span class="ini-st" data-ini-st="${a.id}">${status(st)}</span></span>
        ${ic('arrow-right')}
      </a>`;

    function desenhar(ctx) {
      acoes = acoesDoPerfil();
      rotaDe.clear();
      const dados = ler(ctx || {});
      el.innerHTML = `<div class="ini">
        <header class="ini-ola">
          <p class="ini-data">${esc(dataHoje())}</p>
          <h2>${esc(saudacao(ctx && ctx.usuario))}</h2>
          <form class="ini-maia" role="search" aria-label="Pedir à Maia">
            <span class="maia-rosto" aria-hidden="true"></span>
            <input id="ini-maia-campo" type="text" autocomplete="off" placeholder="Pergunte ou peça algo à Maia" aria-label="Pergunte ou peça algo à Maia">
            <button type="submit" class="btn-sec principal">${ic('send')} <span>Perguntar</span></button>
          </form>
          <div class="ini-sugestoes"><span>Experimente:</span>${SUGESTOES.map((x) => `<button type="button" class="ini-chip" data-maia="${esc((ehSetor() && x.textoSetor) || x.texto)}">${esc(x.rotulo)}</button>`).join('')}</div>
        </header>
        <div class="ini-listas">${listas(dados)}</div>
        ${GRUPOS.map((g) => {
          const doGrupo = acoes.filter((a) => a.grupo === g.id);
          return doGrupo.length ? `<section class="ini-grupo" aria-labelledby="ini-g-${g.id}">
            <h3 id="ini-g-${g.id}">${esc(g.nome)}</h3>
            <div class="ini-cartoes">${doGrupo.map((a) => cartao(a, dados.s[a.id])).join('')}</div>
          </section>` : '';
        }).join('')}
        ${acoes.filter((a) => a.grupo === 'mapa').map((a) => `<a class="ini-mapa" href="${GC.hashDe(a.rota)}" data-ini-acao="${a.id}">
            <span class="ini-cartao-ic">${ic(a.icone)}</span>
            <span class="ini-cartao-txt"><b>${esc(a.titulo)}</b><small>${esc(a.desc)}</small></span>
            <span class="ini-st" data-ini-st="${a.id}">${status(dados.s[a.id])}</span>${ic('arrow-right')}
          </a>`).join('')}
      </div>`;
    }

    // Só o que muda com os dados: as duas listas e a linha de situação de cada cartão (a caixa da Maia fica como está).
    function atualizar(ctx) {
      if (!el.querySelector('.ini')) { desenhar(ctx); return; }
      rotaDe.clear();
      const dados = ler(ctx || {});
      // Só troca o que mudou: assim um clique ou o foco do teclado numa linha não se perde a cada atualização.
      const caixa = el.querySelector('.ini-listas');
      const html = listas(dados);
      if (caixa._html !== html) { caixa.innerHTML = html; caixa._html = html; }
      acoes.forEach((a) => {
        const x = el.querySelector(`[data-ini-st="${a.id}"]`);
        const novo = status(dados.s[a.id]);
        if (x && x._html !== novo) { x.innerHTML = novo; x._html = novo; }
      });
    }

    el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-ini-acao]');
      if (c) { e.preventDefault(); const a = acoes.find((x) => x.id === c.dataset.iniAcao); if (a) opcoes.ir(a.rota); return; }
      const l = e.target.closest('[data-ini-ir]');
      if (l) { e.preventDefault(); const r = rotaDe.get(l.dataset.iniIr); if (r) opcoes.ir(GC.rotaDoPerfil ? GC.rotaDoPerfil(r) : r); }
    });
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      const campo = el.querySelector('#ini-maia-campo');
      const texto = campo ? campo.value.trim() : '';
      if (!texto) { if (campo) campo.focus(); return; }
      campo.value = '';
      opcoes.perguntar(texto);
    });

    return { mostrar: desenhar, atualizar, ler };
  };
})(window.GC = window.GC || {});
