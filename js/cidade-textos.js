(function (GC) {
  // Cidade real (Itapipoca): os arquivos de dados carregados depois de js/cidade.js também foram escritos para a
  // Vila Dourada. Esta passada (logo depois do último js/data-*.js de cada página) troca nos textos deles os nomes
  // inventados pelos lugares reais (GC.trocarNomes, em js/cidade.js) e acerta o calendário para o clima do Ceará.
  // Nas cidades fictícias não faz nada.
  if (!(GC.cidade && GC.cidade.real && GC.trocarNomesEm)) return;
  const D = GC.data || {};
  GC.trocarNomesEm(D);
  // Exemplos montados na hora da chamada (publicações e menções da Comunicação): a troca vale na saída.
  ['postsIniciaisComunicacao', 'mencoesIniciais'].forEach((f) => {
    const original = GC[f];
    if (typeof original === 'function') GC[f] = (...args) => GC.trocarNomesEm(original(...args));
  });

  if (GC.cidade.id !== 'itapipoca') return;
  // Clima do litoral oeste do Ceará: chuva de pré-estação em dezembro e janeiro, quadra chuvosa de fevereiro a maio
  // (pico em março e abril), seca de agosto a dezembro. Alagamentos por mês, contando do mês do cenário (novembro).
  const dc = D.secretarias && D.secretarias.defesa_civil;
  if (dc && dc.serie && Array.isArray(dc.serie.meses) && dc.serie.meses.length === 12) {
    // Mesmo tamanho da série de antes (que já cresceu com os casos da cidade), com a forma do ano cearense.
    const k = Math.max(...dc.serie.meses) / 9;
    dc.serie.meses = [1, 3, 5, 8, 9, 5, 2, 1, 0, 0, 0, 1].map((v) => Math.round(v * k));
    dc.serie.projecao = [3, 5].map((v) => Math.round(v * k));
  }
  const temporadas = (D.sazonal && D.sazonal.temporadas) || [];
  const ajustar = (id, campos) => { const t = temporadas.find((x) => x.id === id); if (t) Object.assign(t, campos); };
  ajustar('chuvas', { nome: 'Quadra chuvosa', porque: 'alagamentos no Centro e nas Madalenas (Riacho das Almas) e deslizamentos na Ladeira, no Sanharão e na serra de Arapari' });
  ajustar('dengue', { marco: { de: 'mar', ate: 'jun' } });
  ajustar('estiagem', { nome: 'Estiagem (B-R-O-BRÓ)', marco: { de: 'ago', ate: 'dez' }, porque: 'tempo seco, carro-pipa nas comunidades rurais e focos de queimada' });
  ajustar('fim-de-ano', { porque: 'comércio do Centro cheio, trânsito e festas de fim de ano' });
})(window.GC = window.GC || {});
