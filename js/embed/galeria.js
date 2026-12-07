(function (GC) {
  // Galeria de embed.html (sem ?w=): cada widget público com a prévia ao vivo e o código para colar no site
  // da Prefeitura. A prévia é o próprio embed num iframe, então o que se vê aqui é o que o site vai mostrar.
  const esc = (t) => GC.escaparHtml(t);
  const ic = GC.widgetUtil.ic;

  GC.galeriaEmbed = function (raiz) {
    const cidade = (GC.cidade && GC.cidade.nome) || 'Vila Dourada';
    const base = window.location.href;
    const lista = GC.widgetsPublicos();
    const params = new URLSearchParams(window.location.search);
    // ?painel=1: dentro da janela da gaveta Widgets (js/embed/dialogo.js), que já tem título e fecha com Esc.
    const noPainel = params.get('painel') === '1';
    if (noPainel) document.body.classList.add('vg-no-painel');
    // A cidade da demonstração vai junto no código (num site de verdade, cada prefeitura tem o seu endereço).
    const fixos = params.get('cidade') ? { cidade: params.get('cidade') } : {};
    const estado = {}; // por widget: { tema, ...opções }
    const avisarPainel = (msg) => { if (noPainel && window.parent !== window) window.parent.postMessage(msg, window.location.origin); };

    const campoOpcao = (w, o) => `<label class="vp-campo"><span>${esc(o.rotulo)}</span>
      <select data-w="${esc(w.id)}" data-campo="${esc(o.id)}"><option value="">Nenhum (o visitante escolhe)</option>${o.valores()
        .slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        .map((v) => `<option value="${esc(v.id)}">${esc(v.nome)}</option>`).join('')}</select></label>`;

    raiz.innerHTML = `<main class="vg">
      <header class="vg-topo">
        <h1>Quadros para o site da Prefeitura</h1>
        <p>Escolha um quadro, ajuste e copie o código. Cole no site da Prefeitura de ${esc(cidade)} (WordPress, Plone ou qualquer página que aceite HTML). Os números se atualizam sozinhos.</p>
        <p class="vg-nota">${ic('lock')} Só aparece aqui o que pode ser público. Segurança, CadÚnico e os números internos das secretarias ficam só no painel.</p>
      </header>
      ${lista.map((w) => `<section class="vg-item" data-item="${esc(w.id)}" aria-labelledby="vg-t-${esc(w.id)}">
        <div class="vg-ajustes">
          <h2 id="vg-t-${esc(w.id)}">${ic(w.icone)} ${esc(w.nome)}</h2>
          <p>${esc(w.descricao)}</p>
          <label class="vp-campo"><span>Aparência</span>
            <select data-w="${esc(w.id)}" data-campo="tema"><option value="">Clara</option><option value="escuro">Escura</option></select></label>
          ${(w.opcoes || []).map((o) => campoOpcao(w, o)).join('')}
          <label class="vp-campo vg-codigo"><span>Código para colar no site</span><textarea readonly rows="6" data-codigo="${esc(w.id)}"></textarea></label>
          <button type="button" class="vg-copiar" data-copiar="${esc(w.id)}">${ic('copy')} Copiar código</button>
          <span class="vg-copiado" role="status" data-copiado="${esc(w.id)}"></span>
        </div>
        <div class="vg-previa"><span class="vg-rotulo">Prévia</span><iframe data-previa="${esc(w.id)}" title="Prévia: ${esc(w.nome)}" data-vd-embed></iframe></div>
      </section>`).join('')}
    </main>`;

    function atualizar(id) {
      const w = lista.find((x) => x.id === id);
      const url = GC.urlEmbed(base, id, Object.assign({}, estado[id], fixos));
      const iframe = raiz.querySelector(`[data-previa="${id}"]`);
      if (iframe.src !== url) iframe.src = url;
      raiz.querySelector(`[data-codigo="${id}"]`).value = GC.codigoEmbed({ url, titulo: `${w.nome} · Prefeitura de ${cidade}` });
    }
    lista.forEach((w) => atualizar(w.id));

    raiz.addEventListener('change', (e) => {
      const s = e.target.closest('[data-w]');
      if (!s) return;
      estado[s.dataset.w] = Object.assign({}, estado[s.dataset.w], { [s.dataset.campo]: s.value });
      atualizar(s.dataset.w);
    });

    raiz.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-copiar]');
      if (!b) return;
      const id = b.dataset.copiar;
      const area = raiz.querySelector(`[data-codigo="${id}"]`);
      const aviso = raiz.querySelector(`[data-copiado="${id}"]`);
      try {
        await navigator.clipboard.writeText(area.value);
        aviso.textContent = 'Código copiado.';
      } catch (err) {
        // Sem a API (navegador antigo ou permissão negada): o jeito antigo, e por último o Ctrl+C.
        area.focus();
        area.select();
        let copiou = false;
        try { copiou = document.execCommand('copy'); } catch (e2) { copiou = false; }
        aviso.textContent = copiou ? 'Código copiado.' : 'Selecionei o código: use Ctrl+C para copiar.';
      }
      avisarPainel({ tipo: 'vd-embed-copiado', id, url: raiz.querySelector(`[data-previa="${id}"]`).getAttribute('src') });
      setTimeout(() => { aviso.textContent = ''; }, 4000);
    });

    // Aberta já num widget (#coleta, pelo atalho da gaveta): rola até ele, destaca e põe o foco no título.
    function irPara() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      raiz.querySelectorAll('.vg-item.destaque').forEach((x) => x.classList.remove('destaque'));
      const item = id && raiz.querySelector(`[data-item="${CSS.escape(id)}"]`);
      if (!item) return;
      item.classList.add('destaque');
      item.scrollIntoView({ block: 'start' });
      const t = item.querySelector('h2');
      t.setAttribute('tabindex', '-1');
      t.focus({ preventScroll: true });
    }
    irPara();
    window.addEventListener('hashchange', irPara);
    // Dentro da janela do painel, o Esc fecha a janela (o foco está aqui no iframe, o painel não ouve a tecla).
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') avisarPainel({ tipo: 'vd-embed-fechar' }); });

    // A prévia se ajusta à altura do quadro, como o site vai fazer com o código colado.
    window.addEventListener('message', (e) => {
      if (e.origin !== window.location.origin || !e.data || e.data.tipo !== 'vd-embed') return;
      raiz.querySelectorAll('iframe[data-previa]').forEach((f) => { if (f.contentWindow === e.source) f.style.height = `${e.data.altura}px`; });
    });
  };
})(window.GC = window.GC || {});
