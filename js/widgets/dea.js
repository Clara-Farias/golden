(function (GC) {
  // Widget "Exercícios anteriores" (DEA, spec docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md,
  // fase 3): quanto o orçamento do ano já paga de anos que fecharam e o que pode virar dívida até 31/12 (contratos sem
  // cobertura e ordens sem empenho). Lê GC.orcamento.dea, a mesma conta da tela #/orcamento, do relatório e do sinal da
  // Maia. Fora do painel padrão (NOVOS em js/visualizacoes.js), sem versão pública. Estilo em css/dominios/orcamento.css
  // (classes w-dea-).
  const { esc } = GC.widgetUtil;

  GC.registrarWidget({ id: 'dea', ordem: 366, nome: 'Exercícios anteriores', emoji: '🧾', icone: 'receipt', categoria: 'financas', descricao: 'Dívida de anos que já fecharam paga com o orçamento de agora, e o que pode virar dívida até 31/12' });

  const mi = (n) => `R$ ${Number(n).toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 2 : 1 })} mi`;

  GC.conteudoWidget.dea = () => {
    if (!GC.orcamento || !GC.orcamento.dea) return '';
    const d = GC.orcamento.dea();
    const r = d.risco;
    const itens = [
      ...r.contratos.map((c) => ({ nome: c.objeto, valor: c.riscoDea.valorMi, link: `#/contratos/${encodeURIComponent(c.id)}`, nota: c.tipo === 'obra' ? 'obra além da vigência' : 'contrato sem cobertura' })),
      ...r.ordens.map((o) => ({ nome: o.texto, valor: o.valorMi, link: '#/orcamento/dea', nota: o.semOrcamento ? 'ordem sem orçamento' : 'ordem sem empenho' })),
    ].sort((a, b) => b.valor - a.valor).slice(0, 3);
    return `<div class="w-numeros">
        <div class="w-num ${r.riscoMi ? 'alerta' : 'bom'}"><b>${mi(r.riscoMi)}</b><small>podem virar dívida até 31/12</small></div>
        <div class="w-num"><b>${mi(d.totalMi)}</b><small>de anos anteriores no orçamento do ano</small></div>
      </div>
      ${itens.length ? `<ul class="w-dea-lista">${itens.map((x) => `<li><a href="${x.link}">${esc(x.nome)}</a><small>${esc(x.nota)}</small><b>${mi(x.valor)}</b></li>`).join('')}</ul>` : '<p class="w-legenda">Nada vira dívida do ano que vem: contratos e ordens estão cobertos.</p>'}
      ${d.abertos.length ? `<p class="w-legenda">${d.abertos.length === 1 ? '1 processo aberto' : `${d.abertos.length} processos abertos`}${d.pedeApuracao.length ? ` · ${d.pedeApuracao.length} ${d.pedeApuracao.length === 1 ? 'pede' : 'pedem'} apuração` : ''}</p>` : ''}
      <a class="w-ent-abrir" href="#/orcamento/dea">Abrir exercícios anteriores</a>`;
  };
})(window.GC = window.GC || {});
