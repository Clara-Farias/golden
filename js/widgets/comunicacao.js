(function (GC) {
  // Widget "Comunicação" (interno, sem versão pública): o que espera aprovação, o que sai nos próximos dias, o alcance
  // da semana e o que estão falando nas redes. Lê o registro js/comunicacao.js e js/comunicacao-maia.js, os mesmos da
  // tela #/comunicacao. Fica fora do painel padrão (entra pela gaveta Widgets). Fase 3 da spec
  // docs/specs/2026-11-18-vila-dourada-comunicacao-design.md.
  const { esc, plural, ic } = GC.widgetUtil;

  GC.registrarWidget({ id: 'comunicacao', ordem: 390, nome: 'Comunicação', emoji: '📢', icone: 'speakerphone', categoria: 'gestao', descricao: 'Publicações que esperam aprovação, o que sai nos próximos dias, o alcance da semana e as menções nas redes' });

  const DIA = 86400000;
  const quando = (ms) => new Date(ms).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', '');
  const num = (n) => Number(n || 0).toLocaleString('pt-BR');

  GC.conteudoWidget.comunicacao = () => {
    if (!GC.comunicacao || !GC.mencoesComunicacao) return '';
    const agora = GC.agora ? GC.agora() : Date.now();
    const posts = GC.comunicacao.lista().filter((p) => !GC.podeNaComunicacao || GC.podeNaComunicacao('ver', p));
    const revisao = posts.filter((p) => p.estado === 'revisao');
    const proximas = posts.filter((p) => p.estado === 'agendado' && p.agendadoPara <= agora + 7 * DIA).sort((a, b) => a.agendadoPara - b.agendadoPara);
    const semana = posts.filter((p) => p.publicadoEm && p.publicadoEm >= agora - 7 * DIA);
    const alcance = semana.reduce((t, p) => t + GC.resultadoTotalPost(p, agora).alcance, 0);
    const pl = GC.placarMencoes(GC.mencoesComunicacao({ agora, posts: GC.comunicacao.lista(), respostas: GC.comunicacao.respostas() }), agora);
    return `<div class="w-com">
      <div class="w-numeros">
        <div class="w-num ${revisao.length ? 'atencao' : 'bom'}"><b>${revisao.length}</b><small>${revisao.length === 1 ? 'espera' : 'esperam'} aprovação</small></div>
        <div class="w-num"><b>${num(alcance)}</b><small>alcançadas em 7 dias</small></div>
        <div class="w-num ${pl.negativasPct > pl.negativasAntesPct ? 'critica' : ''}"><b>${pl.negativasPct}%</b><small>menções negativas (${pl.negativasAntesPct}% antes)</small></div>
      </div>
      <h4>Saem nos próximos 7 dias</h4>
      ${proximas.length ? `<ul class="w-com-lista">${proximas.slice(0, 4).map((p) => `<li><a href="#/comunicacao/pub/${encodeURIComponent(p.id)}"><b>${esc(p.titulo)}</b><small>${esc(quando(p.agendadoPara))}</small></a></li>`).join('')}</ul>` : `<p class="w-legenda">${ic('calendar')} Nada agendado.</p>`}
      <p class="w-legenda">${pl.pedemResposta ? `${plural(pl.pedemResposta, 'menção pede', 'menções pedem')} resposta. ` : ''}${pl.temasSobem.length ? `Sobe: ${esc(pl.temasSobem[0].nome.toLowerCase())}.` : ''}</p>
      <a class="w-ent-abrir" href="#/comunicacao">Abrir a Comunicação</a>
    </div>`;
  };
})(window.GC = window.GC || {});
