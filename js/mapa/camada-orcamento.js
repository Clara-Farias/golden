(function (GC) {
  // Camada do mapa · Custo e orçamento: quanto do empenhado das secretarias chega a cada bairro (R$ por morador),
  // como uma mancha de calor sobre os bairros, e as obras que já receberam mais do que fizeram, como pinos.
  // Registrada em GC.camadasMapa: js/map.js chama esta função dentro de GC.criarMapa com o ctx (o mapa e os
  // ajudantes de popup e foco). api entra no objeto do mapa; montar roda a cada estilo carregado.
  GC.camadasMapa = GC.camadasMapa || [];
  GC.camadasMapa.push(function orcamento(ctx) {
    const { mapa, abrirPopupDoPino, elementoDe, popupSimples, fecharPopups, marcarFoco, esc, nomeBairro, ZOOM_FOCO, avisarLegenda } = ctx;
    const ML = GC.mapaLogica;
    if (!GC.orcamento || !GC.gestao) return { api: { alternarOrcamento() {}, focarOrcamento() {} }, legenda: () => ({ orcamento: false }), fecharPopups() {} };

    const r = GC.orcamento.resumo();
    const num = (n, casas = 1) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas });
    const mi = (n) => `R$ ${num(n)} mi`;
    const porHab = (n) => `R$ ${n.toLocaleString('pt-BR')}`;
    const FAIXA = { baixo: 'Abaixo da média da cidade', medio: 'Perto da média da cidade', alto: 'Acima da média da cidade' };

    // ---- Bairro: empenhado no ano, R$ por morador e as secretarias que mais gastam ali ----
    function conteudoBairro(b) {
      const dif = Math.round((b.indice - 1) * 100);
      const comparado = dif === 0 ? 'igual à média' : `${Math.abs(dif)}% ${dif < 0 ? 'abaixo' : 'acima'} da média`;
      const areas = b.areas.slice(0, 3).map((a) => `<li><span>${esc(a.nome)}</span><b>${mi(a.mi)}</b></li>`).join('');
      const obras = b.obras
        ? `<div class="linha">🏗 ${b.obras} ${b.obras === 1 ? 'obra' : 'obras'} no bairro: ${mi(b.obrasContratoMi)} contratados, ${mi(b.obrasPagoMi)} pagos</div>`
        : '<div class="linha">Nenhuma obra em andamento no bairro</div>';
      return elementoDe(`<span class="sev orc-${b.faixa}">${FAIXA[b.faixa]}</span>
        <h3>💰 ${esc(b.nome)}</h3>
        <div class="linha">Empenhado pelas secretarias neste ano, sem o que é da cidade toda (sede e administração)</div>
        <ul class="orc-numeros">
          <li><b>${porHab(b.porHab)}</b><small>por morador · ${comparado} (${porHab(r.mediaPorHab)})</small></li>
          <li><b>${mi(b.empenhadoMi)}</b><small>empenhado no bairro · ${b.populacao.toLocaleString('pt-BR')} moradores</small></li>
        </ul>
        <ul class="orc-areas">${areas}</ul>
        ${obras}`, 'popup popup-orcamento');
    }
    // ---- Obra paga à frente do que foi feito ----
    function conteudoObra(o) {
      return elementoDe(`<span class="sev orc-alerta">Pago à frente do feito</span>
        <h3>🏗 ${esc(o.nome)}</h3>
        <div class="linha">📍 ${esc(nomeBairro(o.bairroId))} · ${esc(o.empresa)}</div>
        <ul class="orc-numeros">
          <li><b class="neg">${o.gastoPct}% pago</b><small>${mi(o.gastoMi)} de ${mi(o.contratoMi)}</small></li>
          <li><b>${o.avancoPct}% feito</b><small>${o.difPp} pontos de diferença</small></li>
        </ul>
        <div class="linha orc-destaque">Cerca de ${mi(o.aFrenteMi)} pagos além do que a obra andou: vale conferir a medição.</div>`, 'popup popup-orcamento');
    }

    // ---- Mancha de calor do R$ por morador (sob o contorno dos bairros, como o calor dos B.O.s) ----
    let visivel = false;
    function montar() {
      mapa.addSource('calor-orcamento', { type: 'geojson', data: ML.geoCalor(GC.orcamento.pontosCalor(r)) });
      mapa.addLayer({ id: 'calor-orcamento', type: 'heatmap', source: 'calor-orcamento', layout: { visibility: visivel ? 'visible' : 'none' }, paint: {
        'heatmap-weight': ['get', 'peso'],
        // O bairro que mais recebe por morador chega ao azul-marinho; o que menos recebe fica verde-claro.
        // Com zoom, o raio cresce (a mancha não vira pontinhos) e a intensidade cai (não satura).
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 12, 0.75, 15, 0.4],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 12, 42, 15, 80],
        'heatmap-opacity': 0.6,
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, ML.CUSTO_TRANSPARENTE, ...ML.paradasCusto().flat()],
      } }, 'bairros-contorno');
    }

    // O bairro não tem pino: o clique nele (com a camada ligada) e o foco pelo widget abrem o popup no centro.
    const doBairro = new Map(r.bairros.map((b) => [b.bairroId, b]));
    const porId = new Map(r.bairros.map((b) => [b.id, b]));
    const centroDe = (b) => { const x = GC.data.bairros.find((y) => y.id === b.bairroId); return x ? [x.centro[1], x.centro[0]] : null; };
    let popupBairro = null;
    function abrirBairro(b) {
      const centro = centroDe(b);
      if (!centro) return false;
      if (popupBairro) popupBairro.remove();
      popupBairro = popupSimples('');
      popupBairro.setDOMContent(conteudoBairro(b)).setLngLat(centro).addTo(mapa);
      return true;
    }
    // Clique num bairro com a camada ligada: abre o custo dele em vez de selecionar o bairro.
    function bloqueiaClique(ponto) {
      if (!visivel || !mapa.getLayer('bairros-preenchimento')) return false;
      const f = mapa.queryRenderedFeatures(ponto, { layers: ['bairros-preenchimento'] })[0];
      const b = f && doBairro.get(f.id);
      if (!b) return false;
      fecharPopups();
      return abrirBairro(b);
    }

    // ---- Pinos das obras pagas à frente do feito ----
    const pinos = new Map();
    r.pagoAFrente.forEach((o) => {
      const el = elementoDe(`<div class="marcador-equip marcador-orc-obra">🏗<b>+${o.difPp}</b></div>`);
      el.title = `${o.nome}: ${o.gastoPct}% pago com ${o.avancoPct}% feito`;
      const popup = popupSimples('');
      popup.on('open', () => popup.setDOMContent(conteudoObra(o)));
      pinos.set(o.id, { marker: ctx.marcador({ element: el }).setLngLat([o.lng, o.lat]).setPopup(popup), popup });
    });

    function alternarOrcamento(v) {
      visivel = !!v;
      if (mapa.getLayer('calor-orcamento')) mapa.setLayoutProperty('calor-orcamento', 'visibility', visivel ? 'visible' : 'none');
      pinos.forEach((p) => { if (visivel) p.marker.addTo(mapa); else p.marker.remove(); });
      if (!visivel && popupBairro) popupBairro.remove();
      avisarLegenda();
    }
    // id: bairro (orc-<bairro>) ou obra paga à frente (orc-obra-<obra>).
    function focarOrcamento(id) {
      const b = porId.get(id);
      const p = pinos.get(id);
      const centro = p ? p.marker.getLngLat() : b && centroDe(b);
      if (!centro) return;
      if (p && !visivel) p.marker.addTo(mapa);
      fecharPopups();
      mapa.flyTo({ center: centro, zoom: ZOOM_FOCO, duration: 800, offset: [0, 140] }); // ponto mais baixo: o popup cabe acima
      mapa.once('moveend', () => {
        if (p ? abrirPopupDoPino(p.marker) : abrirBairro(b)) marcarFoco();
      });
    }

    return {
      api: { alternarOrcamento, focarOrcamento },
      montar,
      desenhos: ['calor-orcamento'], // esmaece quando outra camada é destacada (js/mapa/varias-camadas.js)
      bloqueiaClique,
      legenda: () => ({ orcamento: visivel }),
      fecharPopups() {
        pinos.forEach((p) => { if (p.popup.isOpen()) p.popup.remove(); });
        if (popupBairro) popupBairro.remove();
      },
    };
  });
})(window.GC = window.GC || {});
