(function (GC) {
  // embed.html não carrega o catálogo do painel (js/visualizacoes.js, com grade, padrão e visões). Os arquivos de
  // js/widgets/ se registram do mesmo jeito; aqui o registro só guarda nome e ícone de cada um, pela ordem.
  GC.WIDGETS = GC.WIDGETS || [];
  GC.registrarWidget = GC.registrarWidget || function (w) {
    const i = GC.WIDGETS.findIndex((x) => x.id === w.id);
    if (i >= 0) GC.WIDGETS.splice(i, 1);
    GC.WIDGETS.push(w);
    GC.WIDGETS.sort((a, b) => (a.ordem ?? Infinity) - (b.ordem ?? Infinity));
  };

  // Telefone da Prefeitura, como no Portal do Cidadão (js/tela-cidadao.js, que o embed não carrega): o da
  // Personalização, senão o 156. Usado nas dicas do calendário sazonal e nos rodapés dos widgets.
  GC.telefonePrefeitura = GC.telefonePrefeitura || (() => {
    try { return (GC.atendimentoPortal && GC.atendimentoPortal().telefone) || '156'; } catch (e) { return '156'; }
  });

  // Os widgets que têm versão pública, na ordem do catálogo, com o ícone do painel.
  GC.widgetsPublicos = () => Object.keys(GC.conteudoPublico || {})
    .map((id) => Object.assign({ id, icone: (GC.WIDGETS.find((w) => w.id === id) || {}).icone || 'layout-grid',
      ordem: (GC.WIDGETS.find((w) => w.id === id) || {}).ordem ?? Infinity }, GC.conteudoPublico[id]))
    .sort((a, b) => a.ordem - b.ordem);

  // Endereço do widget embutido (absoluto, para colar em outro site).
  GC.urlEmbed = (base, id, opcoes = {}) => {
    const u = new URL('embed.html', base);
    u.searchParams.set('w', id);
    Object.entries(opcoes).forEach(([k, v]) => { if (v) u.searchParams.set(k, v); });
    return u.href;
  };

  // Código para colar no site: o iframe e um script curto que ajusta a altura quando o conteúdo muda.
  // O script só aceita mensagens vindas do endereço do Atlas (origem), e só mexe no iframe que mandou.
  GC.codigoEmbed = ({ url, titulo }) => {
    const origem = new URL(url).origin;
    const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return `<iframe src="${esc(url)}" title="${esc(titulo)}" loading="lazy" style="width:100%;max-width:560px;height:520px;border:0" data-vd-embed></iframe>
<script>window.addEventListener("message",function(e){if(e.origin!=="${origem}"||!e.data||e.data.tipo!=="vd-embed")return;document.querySelectorAll("iframe[data-vd-embed]").forEach(function(f){if(f.contentWindow===e.source)f.style.height=e.data.altura+"px"})});</script>`;
  };
})(window.GC = window.GC || {});
