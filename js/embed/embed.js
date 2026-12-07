(function (GC) {
  // embed.html?w=<id>: um widget público sozinho, para ir num iframe do site da Prefeitura.
  // Sem ?w=: a galeria (js/embed/galeria.js), com a prévia e o código para copiar.
  // ?tema=escuro usa o noturno dos tokens; ?cidade= escolhe a cidade da demonstração, como no painel.
  const esc = (t) => GC.escaparHtml(t);
  const ic = GC.widgetUtil.ic;
  const params = new URLSearchParams(window.location.search);
  const raiz = document.getElementById('embed');
  if (params.get('tema') === 'escuro') document.documentElement.dataset.tema = 'escuro';

  const id = params.get('w');
  if (!id) {
    document.body.classList.add('vd-galeria');
    GC.galeriaEmbed(raiz);
    return;
  }

  const w = GC.widgetsPublicos().find((x) => x.id === id);
  const cidade = (GC.cidade && GC.cidade.nome) || 'Vila Dourada';
  const hora = (d) => (d.getMinutes() ? `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` : `${d.getHours()}h`);
  const portal = new URL('cidadao.html', window.location.href).href;

  // Avisa ao site que hospeda a altura do conteúdo (o script do código colado ajusta o iframe).
  function avisarAltura() {
    if (window.parent === window) return;
    window.parent.postMessage({ tipo: 'vd-embed', id, altura: Math.ceil(document.documentElement.scrollHeight) }, '*');
  }

  if (!w) {
    raiz.innerHTML = `<article class="vd-embed"><p class="vp-vazio">${ic('info-circle')} Este quadro não está disponível. Confira o endereço com a Prefeitura.</p></article>`;
    avisarAltura();
    return;
  }
  document.title = `${w.nome} · Prefeitura de ${cidade}`;

  const opcoes = {};
  (w.opcoes || []).forEach((o) => { const v = params.get(o.id); if (v) opcoes[o.id] = v; });

  function desenhar() {
    let corpo;
    try { corpo = w.montar(opcoes); } catch (e) {
      corpo = `<p class="vp-vazio">${ic('alert-circle')} Não consegui carregar estes dados agora. Tente de novo em alguns minutos.</p>`;
      if (window.console) console.error(e);
    }
    raiz.innerHTML = `<article class="vd-embed" aria-labelledby="vd-embed-titulo">
      <header><h2 id="vd-embed-titulo">${ic(w.icone)} ${esc(w.nome)}</h2><small>Atualizado às ${hora(new Date())}</small></header>
      <div class="vd-embed-corpo">${corpo}</div>
      <footer><span>Prefeitura de ${esc(cidade)}</span><a href="${esc(portal)}" target="_blank" rel="noopener">Ver no Portal do Cidadão ${ic('external-link')}</a></footer>
    </article>`;
  }

  // Escolha feita dentro do widget (o bairro da coleta): redesenha e devolve o foco ao mesmo campo.
  raiz.addEventListener('change', (e) => {
    const campo = e.target.closest('[data-opcao]');
    if (!campo) return;
    opcoes[campo.dataset.opcao] = campo.value;
    desenhar();
    const novo = raiz.querySelector(`[data-opcao="${campo.dataset.opcao}"]`);
    if (novo) novo.focus();
  });

  desenhar();
  if (window.ResizeObserver) new ResizeObserver(avisarAltura).observe(document.body);
  avisarAltura();
})(window.GC = window.GC || {});
