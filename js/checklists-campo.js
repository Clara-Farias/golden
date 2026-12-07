(function (GC) {
  // Roteiros de campo (checklists) das demandas: o que a equipe confere no lugar. Só lógica, sem DOM; carregado
  // antes de js/tarefas.js no painel e no portal do servidor. Nada aqui trava o serviço: quem conclui sem um item
  // obrigatório diz o motivo e a demanda fica "Concluída com pendência" (js/tarefas.js, concluir).
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 1).
  //
  // Item: { id, texto, curto? (para "Falta ..."), obrigatorio?, exige? }. Com `exige`, o item se marca sozinho quando o que ele pede existe:
  // 'checkin' (alguém chegou ao local), 'foto_antes', 'foto_durante' ou 'foto_depois'. Sem `exige`, a pessoa marca.

  const chegar = { id: 'chegar', texto: 'Chegar ao local', exige: 'checkin', obrigatorio: true };
  const fotoAntes = { id: 'foto_antes', texto: 'Foto de antes', exige: 'foto_antes', obrigatorio: true };
  const fotoDepois = { id: 'foto_depois', texto: 'Foto de depois', exige: 'foto_depois', obrigatorio: true };

  GC.CHECKLISTS_CAMPO = {
    bueiro: {
      area: 'infraestrutura', nome: 'Bueiro e tampa', tiposOcorrencia: ['bueiro'], palavras: ['bueiro', 'tampa', 'boca de lobo'],
      itens: [
        { id: 'isolar', texto: 'Isolar a área com cone ou fita', obrigatorio: true },
        fotoAntes,
        { id: 'medida', texto: 'Conferir a medida da tampa' },
        fotoDepois,
        { id: 'liberar', texto: 'Liberar a via e recolher a sinalização', curto: 'liberar a via', obrigatorio: true },
      ],
    },
    buraco: {
      area: 'infraestrutura', nome: 'Buraco na via', tiposOcorrencia: ['buraco'], palavras: ['buraco', 'asfalto', 'tapa-buraco', 'tapar'],
      itens: [
        { id: 'sinalizar', texto: 'Sinalizar o trecho antes de começar', obrigatorio: true },
        fotoAntes,
        { id: 'limpar', texto: 'Limpar e secar o buraco' },
        { id: 'compactar', texto: 'Aplicar a massa e compactar', curto: 'aplicar a massa', obrigatorio: true },
        fotoDepois,
      ],
    },
    iluminacao: {
      area: 'infraestrutura', nome: 'Iluminação pública', tiposOcorrencia: ['iluminação pública'], palavras: ['poste', 'iluminação', 'lâmpada', 'luminária'],
      itens: [
        chegar,
        { id: 'numero', texto: 'Anotar o número de cada poste com defeito', obrigatorio: true },
        fotoAntes,
        { id: 'testar', texto: 'Testar o acendimento depois do reparo', obrigatorio: true },
        fotoDepois,
      ],
    },
    encosta: {
      area: 'defesa_civil', nome: 'Vistoria de encosta', tiposOcorrencia: ['deslizamento'], palavras: ['encosta', 'deslizamento', 'morro', 'talude'],
      itens: [
        chegar,
        { id: 'rachaduras', texto: 'Procurar rachaduras novas em casas e muros', curto: 'procurar rachaduras novas', obrigatorio: true },
        { id: 'agua', texto: 'Ver se há água brotando do chão ou do muro' },
        fotoAntes,
        { id: 'moradores', texto: 'Falar com os moradores das casas mais perto', obrigatorio: true },
      ],
    },
    dengue: {
      area: 'saude', nome: 'Foco de dengue', tiposOcorrencia: ['dengue'], palavras: ['dengue', 'foco', 'larvicida', 'mosquito'],
      itens: [
        chegar,
        { id: 'recipientes', texto: 'Olhar caixas d’água, pneus, calhas e vasos', curto: 'olhar os recipientes', obrigatorio: true },
        fotoAntes,
        { id: 'larvicida', texto: 'Aplicar larvicida onde não dá para tirar a água' },
        { id: 'orientar', texto: 'Orientar o morador e deixar o folheto', curto: 'orientar o morador', obrigatorio: true },
      ],
    },
  };
  // Um genérico por pasta: chegar, foto de antes e foto de depois. Só vale para demanda com lugar (ver abaixo).
  const NOMES_GERAL = {
    infraestrutura: 'Serviço de manutenção', defesa_civil: 'Vistoria de campo', saude: 'Visita de campo', educacao: 'Visita à unidade',
    seguranca: 'Ronda ou apoio no local', mobilidade: 'Serviço na via', limpeza: 'Serviço de limpeza',
  };
  Object.entries(NOMES_GERAL).forEach(([area, nome]) => {
    GC.CHECKLISTS_CAMPO[`${area}_geral`] = { area, nome, geral: true, tiposOcorrencia: [], palavras: [], itens: [chegar, fotoAntes, fotoDepois] };
  });
  // "Sem roteiro (trabalho de escritório)": quem passou escolheu que a demanda não é de campo.
  GC.SEM_ROTEIRO = 'nenhum';
  GC.MOMENTOS_FOTO = { antes: 'Antes', durante: 'Durante', depois: 'Depois' };

  const minusculo = (t) => String(t || '').toLowerCase();
  const ocorrenciaDe = (id) => [...((GC.data && GC.data.ocorrencias) || []), ...((GC.data && GC.data.ocorrenciasExtras) || [])].find((o) => o.id === id) || null;

  // Roteiro da demanda, nesta ordem: o que o campo já fixou (mudar o catálogo não mexe numa demanda começada) →
  // o que quem passou escolheu → o tipo da ocorrência do alerta ligado → palavras no texto → o genérico da pasta
  // (só quando a demanda tem lugar: endereço, bairro ou alerta) → nenhum (escritório). Devolve { id, ...roteiro } ou null.
  GC.checklistDaDemanda = function (t) {
    if (!t) return null;
    const C = GC.CHECKLISTS_CAMPO;
    const com = (id) => (id && C[id] ? Object.assign({ id }, C[id]) : null);
    if (t.campo && t.campo.checklistId) return com(t.campo.checklistId);
    if (t.checklistId === GC.SEM_ROTEIRO) return null;
    if (t.checklistId && C[t.checklistId]) return com(t.checklistId);
    const especificos = Object.entries(C).filter(([, c]) => !c.geral);
    // Entre dois que servem, o da mesma pasta da demanda.
    const melhor = (lista) => (lista.find(([, c]) => c.area === t.area) || lista[0] || [])[0];
    if (t.contexto && t.contexto.tipo === 'alerta') {
      const o = ocorrenciaDe(t.contexto.id);
      const tipo = o ? minusculo(o.tipo) : '';
      const id = tipo && melhor(especificos.filter(([, c]) => c.tiposOcorrencia.includes(tipo)));
      if (id) return com(id);
    }
    const texto = minusculo([t.texto, t.detalhe, t.contexto && t.contexto.nome].filter(Boolean).join(' '));
    const id = melhor(especificos.filter(([, c]) => c.palavras.some((p) => texto.includes(p))));
    if (id) return com(id);
    const temLugar = !!(t.local || (t.contexto && t.contexto.tipo === 'alerta'));
    return temLugar ? com(`${t.area}_geral`) : null;
  };

  // Roteiros que cabem numa pasta (o formulário "Passar demanda" lista estes): os específicos da pasta, os das
  // outras e o genérico dela.
  GC.checklistsDaPasta = function (area) {
    return Object.entries(GC.CHECKLISTS_CAMPO)
      .filter(([, c]) => !c.geral || c.area === area)
      .sort(([, a], [, b]) => (a.area === area ? 0 : 1) - (b.area === area ? 0 : 1) || (a.geral ? 1 : 0) - (b.geral ? 1 : 0))
      .map(([id, c]) => ({ id, nome: c.nome, area: c.area, geral: !!c.geral }));
  };

  // O item está feito? Os de `exige` olham o check-in e as fotos; os outros, a marca da pessoa.
  GC.itemCampoFeito = function (t, item) {
    const c = (t && t.campo) || {};
    if (item.exige === 'checkin') return (c.checkins || []).length > 0;
    if (item.exige && item.exige.startsWith('foto_')) return (c.fotos || []).some((f) => f.momento === item.exige.slice(5));
    return !!(c.itens && c.itens[item.id] && c.itens[item.id].feito);
  };

  // Resumo do roteiro de uma demanda: { roteiro, itens: [{ ...item, feito }], feitos, total, faltam: [itens obrigatórios
  // não feitos] } ou null (sem roteiro).
  GC.situacaoCampo = function (t) {
    const roteiro = GC.checklistDaDemanda(t);
    if (!roteiro) return null;
    const itens = roteiro.itens.map((i) => Object.assign({}, i, { feito: GC.itemCampoFeito(t, i) }));
    return { roteiro, itens, feitos: itens.filter((i) => i.feito).length, total: itens.length, faltam: itens.filter((i) => i.obrigatorio && !i.feito) };
  };

  // "a foto de depois e liberar a via" (para "Falta ..." e para a pendência).
  GC.textoFaltamCampo = function (itens) {
    const nomes = (itens || []).map((i) => (i.exige && i.exige.startsWith('foto_') ? `a ${minusculo(i.texto)}` : i.curto || minusculo(i.texto.charAt(0)) + i.texto.slice(1)));
    if (nomes.length <= 1) return nomes.join('');
    return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
  };
})(window.GC = window.GC || {});
