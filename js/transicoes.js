(function (GC) {
  // Transições da zona de trabalho (identidade-visual/proposta-v2.md). CSS em css/transicoes.css.
  //
  // GC.trocarNumero(el, texto): troca o número no lugar. Só os algarismos que mudaram se mexem: o antigo sai e o novo
  // entra (para cima quando o número cresce, para baixo quando cai). É o "Número mudou" (item 7) depois da primeira
  // contagem (item 8): nunca conta de novo a partir do zero. Com reduzir movimento, troca direto.
  const reduzir = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const valor = (s) => Number(String(s).replace(/[^\d,-]/g, '').replace(',', '.')) || 0;

  GC.trocarNumero = function (el, texto) {
    if (!el) return;
    texto = String(texto);
    const antes = el.dataset.numTexto != null ? el.dataset.numTexto : el.textContent;
    el.dataset.numTexto = texto;
    if (antes === texto) return;
    el.classList.add('tr-num');
    if (!antes || reduzir()) { el.textContent = texto; return; }
    const direcao = valor(texto) >= valor(antes) ? 'sobe' : 'desce';
    // Alinha pela direita: unidade com unidade, dezena com dezena.
    const desloc = antes.length - texto.length;
    let ordem = 0;
    let html = '';
    for (let i = texto.length - 1; i >= 0; i--) {
      const novo = texto[i];
      const velho = antes[i + desloc];
      if (/\d/.test(novo) && novo !== velho) {
        const atraso = Math.min(ordem++, 3) * 30;
        html = `<span class="tr-dig ${direcao}" data-antes="${velho && /\d/.test(velho) ? velho : ''}" style="--tr-atraso:${atraso}ms"><span>${novo}</span></span>${html}`;
      } else {
        html = esc(novo) + html;
      }
    }
    el.innerHTML = html;
  };
})(window.GC = window.GC || {});
