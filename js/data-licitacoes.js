(function (GC) {
  // Licitações em andamento (spec docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md, fase 1).
  // Cada licitação renova um contrato (contratoId) ou gasta um recurso de fora (recursoId), ou nenhum dos dois, e tem
  // o programa do orçamento que a paga. A cobertura do contrato (a licitação termina antes de ele vencer?) é calculada
  // em GC.contratos.avaliar (js/data-contratos.js), que lê base() daqui; o risco do recurso (termina a menos de
  // FOLGA_RECURSO_DIAS do prazo para gastar) é calculado aqui, com GC.orcamento.recursos().
  // Datas escritas contra "hoje" = 05/11/2026 (GC.relogio.data); valores em R$ mi da cidade média, escalados pela
  // população como o resto dos dados de finanças. Carregado logo depois de js/data-contratos.js.
  const BASE_POP = 250000;
  const fator = () => ((GC.cidade && GC.cidade.populacao) || BASE_POP) / BASE_POP;
  const r2 = (n) => Math.round(n * 100) / 100;
  const DIA = 86400000;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const dias = (de, ate) => Math.round((utc(ate) - utc(de)) / DIA);
  const data = (iso) => (GC.relogio && GC.relogio.data ? GC.relogio.data(iso) : iso);
  const hojeDe = () => (GC.relogio ? GC.relogio.hoje : '2026-11-05');

  const FASES = [
    { id: 'planejamento', nome: 'Planejamento' },
    { id: 'edital', nome: 'Edital publicado' },
    { id: 'propostas', nome: 'Propostas' },
    { id: 'julgamento', nome: 'Julgamento' },
    { id: 'homologada', nome: 'Homologada' },
  ];
  // A licitação de um recurso precisa terminar com folga para empenhar e começar antes do prazo do recurso.
  const FOLGA_RECURSO_DIAS = 30;

  const lc = (id, objeto, modalidade, programa, valorMi, fase, conclusaoPrevista, liga = {}) =>
    Object.assign({ id, objeto, modalidade, programa, valorMi, fase, conclusaoPrevista, contratoId: null, recursoId: null }, liga);
  const LICITACOES = [
    lc('lc-luz', 'Manutenção da iluminação pública (LED)', 'concorrencia', 'infra-iluminacao', 13.5, 'julgamento', '2026-12-10', { contratoId: 'ct-luz' }),
    lc('lc-lixo', 'Coleta e destinação de resíduos', 'concorrencia', 'lim-coleta', 41, 'edital', '2027-02-08', { contratoId: 'ct-lixo' }),
    lc('lc-vigil', 'Vigilância patrimonial', 'pregao', 'seg-vigilancia', 9.4, 'propostas', '2026-12-05', { contratoId: 'ct-vigil' }),
    lc('lc-ambulancia', 'Locação de ambulâncias', 'pregao', 'sau-hospitalar', 7.6, 'planejamento', '2027-02-10', { contratoId: 'ct-ambulancia' }),
    lc('lc-creche', 'Obra de 2 creches (Proinfância)', 'concorrencia', 'edu-infantil', 8.9, 'propostas', '2026-12-15', { recursoId: 'rc-fnde-creche' }),
    lc('lc-drenagem', 'Drenagem do Centro · lote 2', 'concorrencia', 'infra-drenagem', 14.2, 'edital', '2027-01-14', { recursoId: 'rc-pac-drenagem' }),
    lc('lc-semaforos', 'Semáforos inteligentes (fornecimento e instalação)', 'pregao', 'mob-transito', 2.3, 'homologada', '2026-10-28', { recursoId: 'rc-semaforos' }),
    lc('lc-merenda', 'Gêneros alimentícios da agricultura familiar', 'chamada_publica', 'edu-merenda', 2.1, 'homologada', '2026-10-20'),
  ];
  GC.data.licitacoes = { lista: LICITACOES, fases: FASES, folgaRecursoDias: FOLGA_RECURSO_DIAS };

  const MODALIDADES = { pregao: 'Pregão eletrônico', concorrencia: 'Concorrência', chamada_publica: 'Chamada pública', dispensa: 'Dispensa' };
  const faseIdx = (id) => FASES.findIndex((f) => f.id === id);

  // As licitações "cruas" (datas e valores da cidade aberta), sem ler contratos nem recursos: é o que o contrato lê.
  function base() {
    const k = fator();
    const hoje = hojeDe();
    return LICITACOES.map((l) => {
      const conclusaoPrevista = data(l.conclusaoPrevista);
      return Object.assign({}, l, {
        valorMi: r2(l.valorMi * k), conclusaoPrevista, faseIdx: faseIdx(l.fase), faseNome: FASES[faseIdx(l.fase)].nome,
        modalidadeNome: MODALIDADES[l.modalidade] || l.modalidade, homologada: l.fase === 'homologada',
        diasParaConcluir: Math.max(0, dias(hoje, conclusaoPrevista)),
      });
    });
  }
  const doContrato = (contratoId) => base().find((l) => l.contratoId === contratoId) || null;

  // Licitações avaliadas: o contrato que renovam (objeto, fim da vigência, se termina antes) ou o recurso que gastam
  // (prazo, se termina com folga), a pasta (do programa) e atrasa = não termina a tempo para o contrato ou o recurso.
  function lista({ area = null, areas = null } = {}) {
    const contratos = GC.contratos ? GC.contratos.lista() : [];
    const recursos = GC.orcamento && GC.orcamento.recursos ? GC.orcamento.recursos() : [];
    const progs = GC.orcamento && GC.orcamento.execucao ? Object.fromEntries(GC.orcamento.execucao().programas.map((p) => [p.id, p])) : {};
    let l = base().map((x) => {
      const c = x.contratoId ? contratos.find((y) => y.id === x.contratoId) : null;
      const r = x.recursoId ? recursos.find((y) => y.id === x.recursoId) : null;
      const pr = progs[x.programa];
      const terminaAntesDoContrato = c ? x.conclusaoPrevista <= c.fimVigencia : null;
      const folgaRecursoDias = r ? dias(x.conclusaoPrevista, r.prazoExecucao) : null;
      const atrasa = !x.homologada && ((c && !terminaAntesDoContrato) || (r && folgaRecursoDias < FOLGA_RECURSO_DIAS));
      return Object.assign(x, {
        area: (c && c.area) || (r && r.area) || (pr && pr.area) || null,
        contrato: c ? { id: c.id, objeto: c.objeto, fimVigencia: c.fimVigencia, diasParaVencer: c.diasParaVencer } : null,
        recurso: r ? { id: r.id, nome: r.nome, prazoExecucao: r.prazoExecucao, situacao: r.situacao } : null,
        terminaAntesDoContrato, folgaRecursoDias, atrasa: !!atrasa,
      });
    });
    const recorte = areas || (area ? [area] : null);
    if (recorte) l = l.filter((x) => recorte.includes(x.area));
    return l.sort((a, b) => (b.atrasa - a.atrasa) || (a.faseIdx - b.faseIdx) || (a.diasParaConcluir - b.diasParaConcluir));
  }
  // Por fase, na ordem do processo (a lista da tela).
  const porFase = (opcoes = {}) => { const l = lista(opcoes); return FASES.map((f) => Object.assign({}, f, { itens: l.filter((x) => x.fase === f.id) })); };

  GC.licitacoes = { base, lista, porFase, doContrato, FASES, MODALIDADES, FOLGA_RECURSO_DIAS };
})(window.GC = window.GC || {});
