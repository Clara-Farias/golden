(function (GC) {
  // Arquivo da Maia: o plano editorial do mês (fase 3 da Comunicação). "Gere o plano editorial do mês" vira resposta
  // com o resumo e o botão de baixar (PDF ou Word, no formato dos relatórios). Lê o registro js/comunicacao.js e as
  // mesmas fontes das pautas (entregas, temporadas, pedidos, pulsos), como a tela #/comunicacao.
  if (!GC.arquivosMaia) return;
  const DIA = 86400000;
  const tabela = (titulo, colunas, linhas, vazio) => (linhas.length ? { titulo, tipo: 'tabela', colunas, linhas } : { titulo, tipo: 'tabela', colunas, linhas, vazio: vazio || 'Nada a mostrar.' });
  const lista = (titulo, itens, vazio) => (itens.length ? { titulo, tipo: 'lista', itens } : { titulo, tipo: 'lista', itens, vazio: vazio || 'Nada a mostrar.' });
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const isoBr = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
  const dia = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  const redes = (p) => p.redes.map((r) => (GC.redeComunicacao(r) || { curto: r }).curto).join(', ');
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const somaMes = (mes, k) => { const d = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + k, 1)); return d.toISOString().slice(0, 7); };

  // Plano de um mês ('aaaa-mm'); null = o de hoje.
  GC.planoEditorial = function ({ mes = null, agora = GC.agora ? GC.agora() : Date.now(), registro = GC.comunicacao, store = GC.storeAtual } = {}) {
    const m = mes || isoBr(agora).slice(0, 7);
    const nomeMes = `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
    const posts = registro ? registro.lista() : [];
    const doMes = posts.filter((p) => (p.estado === 'agendado' && isoBr(p.agendadoPara).startsWith(m)) || (['publicado', 'retirado'].includes(p.estado) && isoBr(p.publicadoEm).startsWith(m)))
      .sort((a, b) => (a.agendadoPara || a.publicadoEm) - (b.agendadoPara || b.publicadoEm));
    const semData = posts.filter((p) => p.estado === 'aprovado');
    const emRevisao = posts.filter((p) => p.estado === 'revisao');
    const pautas = GC.pautasComunicacao ? GC.pautasComunicacao({ agora, posts, store, sugestoes: registro && registro.sugestoes ? registro.sugestoes() : [], limite: 10 }) : [];
    const entregas = GC.entregas ? GC.entregas.lista({ de: `${m}-01`, ate: `${m}-31` }).filter((e) => ['no_prazo', 'entregue'].includes(e.situacao)) : [];
    const inaug = GC.registroEntregas ? GC.registroEntregas.inauguracoes().filter((x) => x.dia.startsWith(m)) : [];
    const temporadas = GC.sazonal ? GC.sazonal.temporadas().filter((t) => t.inicio === +m.slice(5, 7) - 1) : [];
    const datas = [
      ...entregas.map((e) => [dia(e.dataAtual), `${e.titulo} (${e.situacao === 'entregue' ? 'entregue' : 'prevista'})`]),
      ...inaug.map((x) => [dia(x.dia), `Inauguração às ${x.hora}, em ${x.local}`]),
      ...temporadas.map((t) => [dia(`${m}-01`), `Começa: ${t.nome}`]),
    ].sort((a, b) => a[0].localeCompare(b[0]));
    const config = registro ? registro.config() : {};
    const pe = GC.periodoEleitoral ? GC.periodoEleitoral(config) : null;
    const eleitoral = pe && pe.de.slice(0, 7) <= m && pe.ate.slice(0, 7) >= m;
    const horarios = GC.melhorHorario ? GC.melhorHorario(posts) : [];
    const SIT = GC.ESTADOS_POST || {};
    return {
      titulo: `Plano editorial de ${nomeMes}`,
      subtitulo: 'O que vai para as redes da Prefeitura, as datas que pedem comunicação e as pautas sugeridas',
      periodo: { rotulo: nomeMes },
      kpis: [
        { rotulo: 'Publicações no mês', valor: String(doMes.length), detalhe: `${doMes.filter((p) => p.estado === 'agendado').length} agendadas` },
        { rotulo: 'Aprovadas sem data', valor: String(semData.length) },
        { rotulo: 'Em revisão', valor: String(emRevisao.length) },
        { rotulo: 'Pautas sugeridas', valor: String(pautas.length) },
      ],
      topicos: [
        `Em ${nomeMes}: ${doMes.length === 1 ? '1 publicação' : `${doMes.length} publicações`} no calendário e ${datas.length === 1 ? '1 data' : `${datas.length} datas`} que pedem comunicação.`,
        semData.length ? `${semData.length === 1 ? '1 publicação aprovada espera' : `${semData.length} publicações aprovadas esperam`} data.` : 'Nenhuma publicação aprovada sem data.',
        eleitoral ? `Atenção: o mês cai no período eleitoral (${dia(pe.de)} a ${dia(pe.ate)}). Só sai publicidade de utilidade pública, com justificativa.` : 'O mês está fora do período eleitoral.',
      ],
      secoes: [
        tabela('1. Publicações do mês', ['Dia', 'Hora', 'Publicação', 'Redes', 'Situação'],
          doMes.map((p) => { const t = p.agendadoPara || p.publicadoEm; return [dia(isoBr(t)), hora(t), p.titulo, redes(p), (SIT[p.estado] || p.estado)]; }), 'Nada agendado nem publicado no mês.'),
        tabela('2. Datas que pedem comunicação', ['Dia', 'O quê'], datas, 'Nenhuma entrega, inauguração ou temporada no mês.'),
        tabela('3. Pautas sugeridas', ['Pauta', 'Tipo', 'Por quê'], pautas.map((p) => [p.titulo, GC.TIPOS_PAUTA[p.tipo].nome, p.motivo]), 'Nenhuma pauta nova.'),
        tabela('4. Melhor horário por rede', ['Rede', 'Faixa', 'Com base em'], horarios.map((h) => [h.nome, h.rotulo, h.base === 'publicadas' ? `${h.publicadas} publicações da Prefeitura` : 'comportamento esperado da rede (poucas publicações ainda)'])),
        lista('5. Aprovadas sem data', semData.map((p) => `${p.titulo} (${redes(p)})`), 'Nenhuma.'),
      ],
      fontes: ['comunicacao.publicacoes', 'gabinete.entregas', 'planejamento.sazonal', 'cidadao.pedidos'],
      nome: `plano-editorial-${m}`,
    };
  };

  GC.arquivosMaia.registrar('plano_editorial', {
    nome: 'Plano editorial do mês',
    quando: (q) => /plano editorial|calendario editorial|plano de (publicac|comunicacao|postage)/.test(q),
    params: (q) => {
      const hoje = isoBr(GC.agora ? GC.agora() : Date.now()).slice(0, 7);
      const n = norm(q);
      return { mes: /mes que vem|proximo mes/.test(n) ? somaMes(hoje, 1) : /mes passado/.test(n) ? somaMes(hoje, -1) : hoje };
    },
    montar: (p) => GC.planoEditorial({ mes: p.mes }),
    formatos: () => ['pdf', 'doc'],
    texto: (d) => `${d.titulo} pronto. ${d.topicos.join(' ')}`,
  });
})(window.GC = window.GC || {});
