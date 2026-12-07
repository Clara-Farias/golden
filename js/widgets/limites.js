(function (GC) {
  // Widget "Limites legais" (fase 3 da spec docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md): o piso
  // da Educação (25%), o da Saúde (15%) e a despesa com pessoal na LRF, com o aplicado, a projeção do ano e a linha do
  // limite. Lê GC.orcamento.limites(), o mesmo da tela #/orcamento. Só a visão da cidade (o setor não recebe widgets de
  // finanças: GC.widgetsDoPerfil). Estilo em css/dominios/orcamento.css (classes w-lim-).
  const { esc } = GC.widgetUtil;

  GC.registrarWidget({ id: 'limites', ordem: 365, nome: 'Limites legais', emoji: '⚖', icone: 'scale', categoria: 'financas', descricao: 'Pisos da Educação e da Saúde e a despesa com pessoal na LRF: aplicado, projeção do ano e o limite' });

  const num = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  // Situação em bolinha + palavra (.v2-sit, a mesma peça da tela #/orcamento).
  const SIT = { cumpre: ['ok', 'Cumpre'], apertado: ['atencao', 'Apertado'], nao_cumpre: ['critico', 'Não cumpre'], alerta: ['atencao', 'Acima do alerta'], prudencial: ['critico', 'Acima do prudencial'] };

  function linha(l) {
    const teto = l.id === 'pessoal';
    const escala = teto ? 60 : 30;
    const pos = (v) => `${Math.min(100, (v / escala) * 100)}%`;
    const [cls, rot] = SIT[l.situacao];
    const frase = teto
      ? `${num(l.aplicadoPct)}% da receita corrente líquida · alerta em ${num(l.alertaPct)}%, máximo ${l.maximoPct}%`
      : `projeção de ${num(l.projetadoPct)}% · ${num(Math.abs(l.folgaPp))} ${Math.abs(l.folgaPp) < 2 ? 'ponto' : 'pontos'} ${l.folgaPp >= 0 ? 'acima' : 'abaixo'} do mínimo de ${l.minimoPct}%`;
    return `<li class="w-lim">
        <span class="w-lim-topo"><b>${esc(l.nome)}</b><span class="v2-sit ${cls}"><i aria-hidden="true"></i>${rot}</span></span>
        <span class="w-lim-regua" role="img" aria-label="${esc(`${l.nome}: ${frase}`)}">
          <i class="aplicado" style="--v:${pos(l.aplicadoPct)}"></i>${teto ? '' : `<i class="projetado" style="--v:${pos(l.projetadoPct)}"></i>`}
          ${teto ? `<em class="alerta" style="--m:${pos(l.alertaPct)}"></em>` : ''}<em class="limite" style="--m:${pos(teto ? l.maximoPct : l.minimoPct)}"></em>
        </span>
        <small>${esc(frase)}</small>
      </li>`;
  }

  GC.conteudoWidget.limites = () => {
    if (!GC.orcamento || !GC.orcamento.limites) return '';
    const ls = GC.orcamento.limites();
    const ruins = ls.filter((l) => l.situacao !== 'cumpre').length;
    return `<div class="w-numeros"><div class="w-num ${ruins ? 'alerta' : 'bom'}"><b>${ruins}</b><small>${ruins === 1 ? 'limite pede atenção' : 'limites pedem atenção'} de ${ls.length}</small></div></div>
      <ul class="w-lim-lista">${ls.map(linha).join('')}</ul>
      <p class="w-legenda"><span><i class="w-lim-aplicado"></i>aplicado</span><span><i class="w-lim-projetado"></i>projeção do ano</span><span><i style="background:var(--critica);width:2px"></i>limite</span></p>
      <a class="w-ent-abrir" href="#/orcamento">Abrir o orçamento</a>`;
  };
})(window.GC = window.GC || {});
