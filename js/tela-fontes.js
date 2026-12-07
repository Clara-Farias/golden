(function (GC) {
  // Tela "Fontes e integrações" (#/fontes[/<fonte>]): de onde vem cada número que a Maia usa, agrupado por órgão.
  // A lista sai dos temas da Maia (GC.fontesDaMaia, js/fontes-dados.js), com o sistema, o jeito de chegar, a idade
  // do dado contra o prazo esperado e os temas que leem a fonte. "Pedir atualização" vira demanda para a pasta que
  // responde pela fonte (GC.agirNaTarefa('passar'), contexto 'fonte'). O setor vê só as fontes da pasta.
  // Padrão de página: lista (com a ficha da fonte aberta na própria linha). Estilo em css/governanca.css (gv-).
  const esc = (t) => GC.escaparHtml(t);
  const ic = (n) => GC.icone(n);
  const idade = (min) => {
    if (min == null) return '—';
    if (min < 1) return 'agora';
    if (min < 60) return `há ${min} min`;
    if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
    const d = Math.round(min / 1440);
    return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
  };
  const prazoTxt = (min) => (min === 0 ? 'tempo real' : min == null ? '—' : min < 60 ? `a cada ${min} min` : min < 1440 ? `a cada ${Math.round(min / 60)} h` : `a cada ${Math.round(min / 1440)} ${Math.round(min / 1440) === 1 ? 'dia' : 'dias'}`);

  // "Dados e fontes": Fontes (#/fontes) e Tabelas (#/dados) são duas abas de um lugar só, com um item só no
  // lançador. As abas aparecem só quando o perfil abre as duas telas (o setor não baixa a base: fica com a
  // tela Fontes e integrações sozinha). Mesmo molde das abas do Plano (GC.abasPlano, js/tela-metas.js).
  const ABAS_DADOS = [
    { id: 'fontes', nome: 'Fontes', icone: 'plug-connected', rota: '#/fontes' },
    { id: 'dados', nome: 'Tabelas', icone: 'table', rota: '#/dados' },
  ];
  GC.temAbasDados = function () {
    const telas = GC.telasDoPerfil ? GC.telasDoPerfil() : null;
    return ABAS_DADOS.every((a) => (!telas || telas.includes(a.id)) && !(GC.motivoNegado && GC.motivoNegado({ tela: a.id })));
  };
  GC.abasDados = function (ativa) {
    if (!GC.temAbasDados()) return '';
    return `<div class="dad-abas"><span class="v2-seg" role="group" aria-label="O que ver em Dados e fontes">${ABAS_DADOS.map((a) => `<button type="button" data-dados-aba="${a.rota}" aria-pressed="${a.id === ativa}">${ic(a.icone)} ${a.nome}</button>`).join('')}</span></div>`;
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest && ev.target.closest('[data-dados-aba]');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      window.location.hash = b.dataset.dadosAba;
    });
  }

  // tabelas(): os códigos das tabelas de #/dados que a pessoa pode abrir (vazio sem dados.ver); a ficha da
  // fonte com o mesmo código ganha "Ver a tabela e baixar".
  GC.criarTelaFontes = function (el, { ir = () => {}, pedir = () => ({ ok: false }), areas = () => null, podePedir = () => false, tabelas = () => [] } = {}) {
    let aberta = null;
    let filtro = 'todas';
    let avisos = {}; // fonte → texto depois de pedir

    function desenhar() {
      const lista = GC.fontesDaMaia({ areas: areas() });
      const conta = (s) => lista.filter((f) => f.frescor && f.frescor.situacao === s).length;
      const visiveis = lista.filter((f) => filtro === 'todas' || (f.frescor && f.frescor.situacao === filtro));
      const grupos = [...new Set(visiveis.map((f) => f.orgao))];
      const chip = (id, nome, n) => `<button type="button" class="gv-chip${filtro === id ? ' ativo' : ''}" data-fn-filtro="${id}" aria-pressed="${filtro === id}">${esc(nome)} <small>${n}</small></button>`;
      const linha = (f) => {
        const fr = f.frescor || {};
        const aberto = aberta === f.id;
        const pode = !!f.area && !f.externa && podePedir(f.area);
        return `<li class="gv-fonte s-${esc(fr.situacao || 'nada')}${aberto ? ' aberta' : ''}">
          <button type="button" class="gv-fonte-linha" data-fn-abrir="${esc(f.id)}" aria-expanded="${aberto}">
            <span class="gv-fonte-nome"><b>${esc(f.nome)}</b><small>${esc(f.sistema)} · ${esc(f.tipo)}</small></span>
            <span class="gv-fonte-idade"><span class="gv-selo ${esc(fr.situacao || '')}">${esc(GC.SITUACOES_FONTE[fr.situacao] || '—')}</span><small>${fr.situacao === 'tempo_real' ? 'no painel' : `dado ${esc(idade(fr.idadeMin))}`}</small></span>
          </button>
          ${aberto ? `<div class="gv-fonte-ficha">
            <dl class="gv-dl">
              <div><dt>Chega</dt><dd>${esc(f.tipo)} (espera-se ${esc(prazoTxt(f.prazoMin))})</dd></div>
              <div><dt>Responde</dt><dd>${f.externa ? 'Órgão de fora da Prefeitura' : f.area ? esc(GC.nomeAreaFonte(f.area)) : 'O próprio painel'}</dd></div>
              <div><dt>A Maia usa em</dt><dd>${f.temas.length} ${f.temas.length === 1 ? 'tema' : 'temas'}: ${esc(f.temas.slice(0, 6).join(', '))}${f.temas.length > 6 ? '…' : ''}</dd></div>
              <div><dt>Código</dt><dd><code>${esc(f.id)}</code></dd></div>
            </dl>
            ${tabelas().includes(f.id) ? `<p class="gv-tabela-link"><a class="btn-sec" href="${esc(GC.hashDe({ tela: 'dados', tabela: f.id }))}">${ic('table')} Ver a tabela e baixar</a></p>` : ''}
            ${f.consulta ? `<details class="gv-consulta"><summary>Ver a consulta</summary><pre>${esc(f.consulta)}</pre></details>` : ''}
            ${avisos[f.id] ? `<p class="gv-aviso" role="status">${esc(avisos[f.id])}</p>` : ''}
            ${pode ? `<button type="button" class="btn-sec" data-fn-pedir="${esc(f.id)}">${ic('refresh')} Pedir atualização à ${esc(GC.nomeAreaFonte(f.area))}</button>`
              : f.externa ? '<p class="gv-nota">Fonte de fora: a atualização depende do órgão que a publica.</p>'
                : f.prazoMin === 0 ? '<p class="gv-nota">Atualiza sozinha: é o próprio painel.</p>' : ''}
          </div>` : ''}
        </li>`;
      };
      const comAbas = GC.temAbasDados();
      el.innerHTML = `
        <header class="sec-topo"><div><h2>${ic('database')} ${comAbas ? 'Dados e fontes' : 'Fontes e integrações'}</h2>
          <p>De onde vem cada número que a Maia e as telas usam, quando chegou e quando deveria chegar de novo. Dados de demonstração.</p></div>
          <span class="sec-acoes"><a class="btn-sec" href="#/governanca">${ic('shield-check')} Governança da Maia</a></span></header>
        ${GC.abasDados('fontes')}
        <div class="gv-kpis">
          <div class="gv-kpi"><small>Fontes</small><b>${lista.length}</b><span>declaradas nos temas da Maia</span></div>
          <div class="gv-kpi${conta('atrasada') ? ' ruim' : ''}"><small>Atrasadas</small><b>${conta('atrasada')}</b><span>passaram do prazo esperado</span></div>
          <div class="gv-kpi"><small>Em dia</small><b>${conta('em_dia')}</b><span>dentro do prazo</span></div>
          <div class="gv-kpi"><small>Tempo real</small><b>${conta('tempo_real')}</b><span>do próprio painel</span></div>
        </div>
        <div class="gv-chips" role="group" aria-label="Filtrar pela situação">${chip('todas', 'Todas', lista.length)}${chip('atrasada', 'Atrasadas', conta('atrasada'))}${chip('em_dia', 'Em dia', conta('em_dia'))}${chip('tempo_real', 'Tempo real', conta('tempo_real'))}</div>
        ${grupos.length ? grupos.map((g) => `<section class="rel-cartao gv-grupo"><h3>${esc(g)} <small>${visiveis.filter((f) => f.orgao === g).length}</small></h3>
          <ul class="gv-fontes">${visiveis.filter((f) => f.orgao === g).map(linha).join('')}</ul></section>`).join('')
          : `<p class="gv-vazio">Nenhuma fonte nesta situação. <button type="button" class="mg-link" data-fn-filtro="todas">Ver todas</button></p>`}`;
    }

    el.addEventListener('click', (e) => {
      const f = e.target.closest('[data-fn-filtro]');
      if (f) { filtro = f.dataset.fnFiltro; desenhar(); const b = el.querySelector(`[data-fn-filtro="${filtro}"]`); if (b) b.focus(); return; }
      const a = e.target.closest('[data-fn-abrir]');
      if (a) { const id = a.dataset.fnAbrir; ir({ tela: 'fontes', id: aberta === id ? null : id }); return; }
      const p = e.target.closest('[data-fn-pedir]');
      if (p) {
        const fonte = GC.fontesDaMaia().find((x) => x.id === p.dataset.fnPedir);
        const r = pedir(fonte) || { ok: false };
        avisos[fonte.id] = r.ok ? `Demanda passada à ${GC.nomeAreaFonte(fonte.area)}, com prazo ${prazoTxt(GC.prazoPedidoFonte(fonte)).replace('a cada', 'de')}. Ela aparece em Demandas.` : 'Não deu para passar a demanda agora. Tente de novo.';
        desenhar();
      }
    });

    return {
      mostrar(rota = {}) {
        aberta = rota.id || null;
        desenhar();
        if (aberta) { const x = el.querySelector(`[data-fn-abrir="${CSS.escape(aberta)}"]`); if (x) { x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true }); } }
      },
      atualizar() { if (!el.hidden) desenhar(); },
    };
  };
})(window.GC = window.GC || {});
