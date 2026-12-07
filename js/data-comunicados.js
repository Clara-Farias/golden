(function (GC) {
  // Comunicados de exemplo do mural dos servidores (js/comunicados.js), escritos com "hoje" = 05/11/2026: as datas
  // passam por GC.relogio.data. São o ponto de partida de cada cidade enquanto nada foi publicado nela; viram o
  // registro (gc.comunicados.<cidade>) no primeiro gesto. `lidosPct`: a parte dos servidores do público que já leu
  // (e deu ciência, quando o comunicado pede), para o painel mostrar "18 de 21 leram" desde a abertura.
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 2).
  const dia = (iso, hora = '09:00') => new Date(`${GC.relogio ? GC.relogio.data(iso) : iso}T${hora}:00`).getTime();
  // A data no texto anda junto com a validade: '30/11' escrito contra a âncora vira o dia equivalente de hoje.
  const dm = (iso) => { const d = new Date(dia(iso)); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const extenso = (iso) => new Date(dia(iso)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  GC.COMUNICADOS_EXEMPLO = [
    {
      id: 'cm-ex-1', categoria: 'rh', titulo: `Recadastramento anual dos servidores até ${dm('2026-11-30')}`,
      texto: `Todo servidor precisa conferir e atualizar os dados cadastrais até ${extenso('2026-11-30')}: endereço, telefone, dependentes e conta para pagamento. Sem o recadastramento, o pagamento de dezembro pode atrasar. Leve um documento com foto e um comprovante de endereço ao RH da sua secretaria.`,
      publico: { tipo: 'todos' }, autorPerfil: 'gestor', publicadoEm: dia('2026-11-03', '08:30'), validoAte: dia('2026-11-30', '23:59'),
      fixado: true, pedeCiencia: true, lidosPct: 0.85,
    },
    {
      id: 'cm-ex-2', categoria: 'seguranca', titulo: 'EPI obrigatório em todo serviço de manutenção na rua',
      texto: 'A partir de segunda-feira, todo serviço na via pública só começa com colete refletivo, luvas e botina. Bueiro aberto ou buraco na pista: isolar a área com cone ou fita antes de começar. O encarregado confere o EPI da equipe na saída.',
      publico: { tipo: 'pastas', areas: ['infraestrutura', 'limpeza'] }, autorPerfil: 'secretario', autorArea: 'infraestrutura', publicadoEm: dia('2026-11-04', '07:15'), validoAte: null,
      fixado: false, pedeCiencia: true, lidosPct: 0.5,
    },
    {
      id: 'cm-ex-3', categoria: 'escala', titulo: `Escala do fim de ano: confirme com a sua chefia até ${dm('2026-12-10')}`,
      texto: `As escalas de plantão de 24/12 a 01/01 estão sendo montadas por cada secretaria. Quem tem viagem marcada ou folga do banco de horas para usar nesse período deve avisar a chefia até ${extenso('2026-12-10')}.`,
      publico: { tipo: 'todos' }, autorPerfil: 'gestor', publicadoEm: dia('2026-11-01', '10:00'), validoAte: dia('2026-12-10', '23:59'),
      fixado: false, pedeCiencia: false, lidosPct: 0.7,
    },
    {
      id: 'cm-ex-4', categoria: 'evento', titulo: 'Vacinação de gripe para servidores na UBS Central',
      texto: `De ${extenso('2026-11-10')} a ${extenso('2026-11-14')}, das 8h às 16h, a UBS Central vacina servidores contra a gripe. Leve o crachá e o cartão de vacina. Quem trabalha em campo pode ir no horário do serviço, avisando a chefia.`,
      publico: { tipo: 'todos' }, autorPerfil: 'gestor', publicadoEm: dia('2026-10-30', '14:00'), validoAte: dia('2026-11-14', '16:00'),
      fixado: false, pedeCiencia: false, lidosPct: 0.6,
    },
  ];
})(window.GC = window.GC || {});
