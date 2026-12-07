(function (GC) {
  // Moradores fictícios da demonstração do Portal do Cidadão (js/conta-cidadao.js). Só o portal carrega este
  // arquivo: o painel nunca vê o nome, só o pseudônimo (id cid-…) nos registros compartilhados.
  // O bairro tem um de reserva pela posição, para valer nas três cidades de js/cidade.js.
  // A Ana tem um pedido de poste em andamento (js/data-pedidos.js) e um elogio já respondido (js/ouvidoria.js);
  // o Joaquim, uma reclamação esperando a Saúde; o Rafael, uma reclamação de calçada na Infraestrutura.
  const bs = GC.data.bairros;
  const bairro = (id, k) => (bs.find((b) => b.id === id) || bs[k % bs.length]).id;
  GC.data.cidadaos = [
    { id: 'cid-ana', nome: 'Ana Souza', bairroId: bairro('vila_nova', 15), sobre: 'Tem um pedido de poste em andamento',
      imovel: { inscricao: 'DEMO-01.042.0315', valorAnoReais: 1240, cotasPagas: 'em_dia' } },
    { id: 'cid-joaquim', nome: 'Joaquim Pereira', bairroId: bairro('alto_da_serra', 6), sobre: 'Reclamou da falta de remédio na UBS',
      imovel: { inscricao: 'DEMO-03.118.0072', valorAnoReais: 680, cotasPagas: 'uma_atrasada' } },
    // A Márcia tem uma criança na idade da creche (só a faixa, sem nome nem nascimento).
    { id: 'cid-marcia', nome: 'Márcia Lima', bairroId: bairro('centro', 14), sobre: 'Tem um filho na idade da creche', crianca: { faixa: 'maternal1' },
      imovel: { inscricao: 'DEMO-02.007.0881', valorAnoReais: 1980, cotasPagas: 'em_dia' } },
    { id: 'cid-rafael', nome: 'Rafael Costa', bairroId: bairro('lagoa_azul', 13), sobre: 'Reclamou de uma calçada quebrada',
      imovel: { inscricao: 'DEMO-04.233.0154', valorAnoReais: 910, cotasPagas: 'em_dia' } },
  ];

  // IPTU de demonstração (fase 2): o imóvel fictício da pessoa, com endereço genérico e dez cotas que vencem no
  // dia 10, de março a dezembro do ano de hoje. A conta de teste ganha um imóvel tirado do id. Nada de pagar:
  // a 2ª via tem marca d'água e linha digitável zerada (js/portal-servicos.js).
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  GC.iptuDemo = function (contaId, hoje = (GC.relogio && GC.relogio.hoje) || new Date().toISOString().slice(0, 10)) {
    if (!contaId) return null;
    const p = GC.data.cidadaos.find((c) => c.id === contaId);
    let h = 0;
    for (const c of contaId) h = (h * 31 + c.charCodeAt(0)) % 100000;
    const im = (p && p.imovel) || { inscricao: `DEMO-09.${String(h % 1000).padStart(3, '0')}.${String(h % 10000).padStart(4, '0')}`, valorAnoReais: 600 + (h % 900), cotasPagas: 'em_dia' };
    const ano = hoje.slice(0, 4);
    const valorCota = Math.round((im.valorAnoReais / 10) * 100) / 100;
    const vencidas = [];
    const cotas = Array.from({ length: 10 }, (_, i) => {
      const vencimento = `${ano}-${String(i + 3).padStart(2, '0')}-10`;
      const venceu = vencimento < hoje;
      if (venceu) vencidas.push(i);
      return { n: i + 1, vencimento, mes: MESES[i + 2], valor: valorCota, situacao: venceu ? 'paga' : 'a_vencer' };
    });
    if (im.cotasPagas === 'uma_atrasada' && vencidas.length) cotas[vencidas[vencidas.length - 1]].situacao = 'atrasada';
    return { inscricao: im.inscricao, endereco: 'Rua fictícia, 100', ano, valorAno: im.valorAnoReais, cotas,
      pagas: cotas.filter((c) => c.situacao === 'paga').length, atrasadas: cotas.filter((c) => c.situacao === 'atrasada').length, aVencer: cotas.filter((c) => c.situacao === 'a_vencer').length };
  };
})(window.GC = window.GC || {});
