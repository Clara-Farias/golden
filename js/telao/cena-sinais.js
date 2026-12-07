(function (GC) {
  // Telão · "A Maia vê chegando" (js/ia/sinais.js): o que vira problema nas próximas 24 h, só os avisos de confiança
  // alta (a parede não mostra estimativa fraca). Segue o filtro de secretarias do mapa; sem nenhum aviso assim, a cena
  // é pulada. As dispensas de cada pessoa não valem aqui: o telão é da sala.
  const MAX = 4;
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  function areasDoFiltro(dados) {
    const secs = dados && dados.desempenho && dados.desempenho.secretarias;
    const areas = secs ? secs.filter((s) => s.noFiltro).map((s) => s.area) : [];
    return areas.length ? areas : null;
  }
  // Os avisos da cena: horizonte de até 24 h e confiança alta.
  GC.sinaisDoTelao = function (dados) {
    if (!GC.sinaisMaia || !dados) return [];
    const lista = GC.sinaisMaia({ ocorrencias: dados.todas || [], tarefas: GC.tarefas && GC.tarefas.lista ? GC.tarefas.lista() : [], agora: dados.agora }, { areas: areasDoFiltro(dados) });
    return lista.filter((s) => s.horizonteH <= 24 && s.confianca === 'alta');
  };

  GC.cenasTelao = GC.cenasTelao || [];
  GC.cenasTelao.push({
    id: 'sinais',
    ordem: 80,
    nome: 'A Maia vê chegando',
    descricao: 'O que vira problema nas próximas 24 h, antes de virar alerta: chuva nas encostas, prazos sem equipe, eventos',
    disponivel: (dados) => GC.sinaisDoTelao(dados).length > 0,
    montar({ dados }) {
      const lista = GC.sinaisDoTelao(dados);
      if (!lista.length) return null;
      const esc = GC.escaparHtml;
      const itens = lista.slice(0, MAX).map((s) => {
        const t = GC.tipoSinal(s.tipo) || { icone: 'radar' };
        return `<li class="tz-curso"><i class="ti ti-${esc(t.icone)}" aria-hidden="true"></i><span>${esc(s.titulo)}<small>${esc(s.porque)}</small></span><time>${esc(s.quando.replace(/^em /, ''))}</time></li>`;
      }).join('');
      return {
        rotulo: 'A Maia vê chegando',
        sub: 'Estimativa · próximas 24 h',
        titulo: `${plural(lista.length, 'coisa para antecipar', 'coisas para antecipar')} antes de virar alerta`,
        html: `<ul class="tr-lista tz-lista">${itens}</ul>`,
      };
    },
  });
})(window.GC = window.GC || {});
