(function (GC) {
  // Telas sobre o mapa esmaecido (Relatórios, Alertas, Dados, Secretarias, Secretaria, Gabinete de crise), a troca
  // entre elas (rotas) e os gabinetes de crise. O Painel é o próprio mapa.
  // Recebe o app (js/app.js: estado e ações compartilhadas, ligados na hora da chamada) e devolve o que o resto usa.
  GC.criarAppTelas = function (app) {
    const { $, corpo, store, areasPerfil, daPasta, nomeSecretaria } = app;
    const TELAS = { relatorios: $('tela-relatorios'), alertas: $('tela-alertas'), dados: $('tela-dados'), secretarias: $('tela-secretarias'), secretaria: $('tela-secretaria'), crise: $('tela-crise'), conta: $('tela-conta'), auditoria: $('tela-auditoria'), cobrancas: $('tela-cobrancas'), usuarios: $('tela-usuarios'), regras: $('tela-regras'), prazos: $('tela-prazos'), personalizar: $('tela-personalizar'), aviso: $('tela-aviso'), cruzamento: $('tela-cruzamento'), ...($('tela-tempo') ? { tempo: $('tela-tempo') } : {}), sazonal: $('tela-sazonal'), entregas: $('tela-entregas'), metas: $('tela-metas'), tarefas: $('tela-tarefas'), contratos: $('tela-contratos'), orcamento: $('tela-orcamento'), ...($('tela-comunicacao') ? { comunicacao: $('tela-comunicacao') } : {}), ouvidoria: $('tela-ouvidoria'), participacao: $('tela-participacao'), ...($('tela-governanca') ? { governanca: $('tela-governanca'), fontes: $('tela-fontes') } : {}), comunicados: $('tela-comunicados'), ...($('tela-inicio') ? { inicio: $('tela-inicio') } : {}), ...($('tela-jeito') ? { jeito: $('tela-jeito') } : {}), ...($('tela-ind') ? { indicadores: $('tela-ind') } : {}) };
    // Registro na auditoria (js/auditoria.js) em nome de quem usa o painel.
    const auditar = (acao, dados) => { if (GC.auditar) GC.auditar(acao, dados); };

    // ---- Gabinete de crise: nasce do botão "Gabinete de crise" de uma ocorrência ou da previsão de chuva ----
    // Salvos no navegador (por cidade): recarregar a página não apaga a sala, o registro nem os comunicados.
    const CHAVE_GABINETES = `gc.gabinetes.${GC.cidade ? GC.cidade.id : 'media'}`;
    const gabinetes = GC.criarGabinetes({
      armazenamento: {
        ler() { try { return JSON.parse(localStorage.getItem(CHAVE_GABINETES)); } catch (e) { return null; } },
        gravar(o) { try { localStorage.setItem(CHAVE_GABINETES, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } },
      },
    });
    // #/crise é sempre a listagem (é para lá que o menu leva, mesmo depois de sair olhando uma sala);
    // um gabinete só abre com o id na rota (#/crise/<id>). #/crise/novo e id que não existe: listagem.
    // Outra aba (o prefeito cobra, a secretaria responde): relê os gabinetes e redesenha.
    window.addEventListener('storage', (e) => { if (e.key === CHAVE_GABINETES) { gabinetes.recarregar(); app.render(); } });
    const gabineteDaPasta = (g) => !areasPerfil || g.areas.some((a) => areasPerfil.includes(a));
    function gabineteDaRota(rota) {
      if (!rota || !rota.id || rota.id === GC.CRISE_NOVO) return null;
      const g = gabinetes.buscar(rota.id);
      return g && gabineteDaPasta(g) ? g : null;
    }
    // Abas: os ativos e o que está aberto; sem gabinete aberto, a listagem mostra todos (com o resumo de cada sala).
    const estadoCrise = (rota) => {
      const g = gabineteDaRota(rota);
      const lista = (g ? gabinetes.todos().filter((x) => x.id === g.id || !x.encerradoEm) : gabinetes.todos()).filter(gabineteDaPasta);
      const risco = GC.risco.resumo(store.ocorrencias());
      const comSala = new Set(gabinetes.ativos().map((x) => x.ocorrenciaId).filter(Boolean));
      return {
        atual: g ? gabinetes.resumo(g.id, g.ocorrenciaId ? store.buscar(g.ocorrenciaId) : null, g.areaRiscoId ? risco.areas.find((a) => a.id === g.areaRiscoId) : null) : null,
        gabinetes: lista,
        salas: g ? [] : lista.map((x) => gabinetes.resumo(x.id)),
        risco,
        // Ocorrências que pedem gabinete e ainda não têm sala aberta (a sala sobrevive ao recarregar; a ocorrência, não).
        candidatas: store.ocorrencias().filter((o) => GC.acoesDisponiveis(o).includes('gabinete') && !comSala.has(o.id)),
        dispensas: gabinetes.dispensas(),
        // Ocorrências abertas com posição: o mini-mapa da sala desenha as que caem perto do gabinete.
        pontos: g ? store.ocorrencias().filter((o) => o.status !== 'resolvida' && Number.isFinite(o.lat) && Number.isFinite(o.lng))
          .map((o) => ({ id: o.id, lat: o.lat, lng: o.lng, titulo: o.titulo, severidade: o.severidade,
            bairroId: o.bairroId, equipe: o.equipeId && GC.nomeEquipe ? GC.nomeEquipe(o.equipeId) : null, noLocal: !!o.chegouEm })) : [],
        rascunhos: g ? Object.fromEntries(GC.FASES_COMUNICADO.map((f) => [f.id, gabinetes.rascunho(g.id, f.id)])) : null,
      };
    };
    const irParaGabinete = (g) => { if (g) app.rotas.ir({ tela: 'crise', id: g.id }); };
    const abrirPreventivo = (areaId) => {
      const g = gabinetes.abrirPreventivo(GC.risco.resumo(store.ocorrencias()).areas.find((a) => a.id === areaId));
      if (g) auditar('crise_abrir', { alvo: g.titulo, areaAlvo: g.areas[0], ref: { tipo: 'gabinete', id: g.id } });
      if (g && app.modoCrise) app.modoCrise.convocou(g); // quem abriu entra direto na vista da crise ao voltar ao mapa
      irParaGabinete(g);
    };
    const tituloGabinete = (gid) => (gabinetes.buscar(gid) || {}).titulo || '';
    const atualizarCrise = () => {
      if (tela === 'crise' && !app.rotas.atual().modelos) telaCrise.atualizar(estadoCrise(app.rotas.atual()));
      // A faixa do modo de crise acompanha a sala (demanda concluída, gabinete encerrado) sem esperar o render.
      if (app.modoCrise) app.modoCrise.atualizar();
    };

    // ---- Modelos de gabinete (#/crise/modelos; registro em js/modelos-crise.js) ----
    // Só o gestor geral muda (crise.modelos); cada mudança vai à auditoria e vira um "Desfazer".
    const modelos = () => GC.modelosCrise;
    const nomeModeloCrise = (id) => ((modelos().buscar(id) || {}).nome || id);
    function noModelo(acao, fazer, alvo) {
      if (!GC.pode('crise.modelos', null)) return { ok: false, motivo: 'sem_permissao' };
      return app.comDesfazer(() => {
        const r = fazer();
        if (r && r.ok) auditar(acao, { alvo: (r.modelo && r.modelo.nome) || alvo });
        return r;
      }, { rotulo: `${((GC.ACOES_AUDITORIA || {})[acao] || { nome: 'Mudou modelo de gabinete' }).nome}: ${alvo}` });
    }
    const telaModelos = GC.criarTelaModelosCrise ? GC.criarTelaModelosCrise($('tela-crise'), {
      ir: (rota) => app.rotas.ir(rota),
      aoSalvar: (id, dados) => noModelo('crise_modelo_salvar', () => modelos().salvar(id, dados), nomeModeloCrise(id)),
      aoCriar: (base, dados) => noModelo('crise_modelo_criar', () => modelos().criar(base, dados), dados.nome),
      aoExcluir: (id) => noModelo('crise_modelo_excluir', () => modelos().excluir(id), nomeModeloCrise(id)),
      aoRestaurar: (id) => noModelo('crise_modelo_restaurar', () => modelos().restaurar(id), nomeModeloCrise(id)),
    }) : null;
    window.addEventListener('storage', (e) => {
      if (e.key !== GC.CHAVE_MODELOS_CRISE) return;
      modelos().recarregar();
      if (tela === 'crise' && app.rotas.atual().modelos && telaModelos) telaModelos.mostrar(app.rotas.atual());
    });
    const tarefaDe = (gid, tid) => gabinetes.buscar(gid).tarefas.find((x) => x.id === tid);

    const telaCrise = GC.criarTelaCrise($('tela-crise'), {
      aoAbrirGabinete: (id) => app.rotas.ir({ tela: 'crise', id: id === GC.CRISE_NOVO ? null : id }),
      // plano (opcional): tarefas e questões revisadas na listagem antes de convocar (js/crise.js, preparar).
      aoConvocar: (id, plano) => { if (plano) gabinetes.preparar(`oc:${id}`, plano); app.agir(id, 'gabinete', plano ? { confirmado: true } : {}); }, // a revisão já é a confirmação
      aoPreventivo: (areaId, plano) => { if (GC.podeNaCrise('abrir')) { if (plano) gabinetes.preparar(`prev:${areaId}`, plano); abrirPreventivo(areaId); } },
      aoIrModelos: (modelo) => app.rotas.ir({ tela: 'crise', id: null, modelos: true, modelo: modelo || null }),
      aoResponderQuestao: (gid, qid, texto) => {
        const g = gabinetes.buscar(gid);
        const q = g && (g.perguntas || []).find((x) => x.id === qid);
        if (!q || !(GC.podeNaCrise('gerir') || g.areas.some((a) => GC.podeNaCrise('avancar', a)))) return false;
        const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
        if (!gabinetes.responderPergunta(gid, qid, texto, u ? u.nome : null)) return false;
        auditar('crise_questao', { alvo: q.texto, detalhe: `${tituloGabinete(gid)} · ${texto}`, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
        return true;
      },
      // para (opcional): { area } ou { usuarioId } (portal do servidor): a quem a questão é apontada.
      aoAdicionarQuestao: (gid, texto, para) => {
        if (!GC.podeNaCrise('gerir')) return null;
        const q = gabinetes.adicionarPergunta(gid, texto, para);
        if (q) atualizarCrise();
        return q;
      },
      // ---- Equipe da sala (portal do servidor): o secretário chama e passa; a sala pede alguém e responde às dúvidas ----
      aoChamarMembro: (gid, usuarioId) => {
        const g = gabinetes.buscar(gid);
        const u = GC.buscarUsuario(usuarioId);
        if (!g || !u || u.perfil !== 'servidor' || !GC.podeNoGabinete('chamar', g, u.area)) return false;
        const m = gabinetes.chamarMembro(gid, u, quemFaz());
        if (!m) return false;
        auditar('crise_membro', { alvo: u.nome, areaAlvo: u.area, detalhe: `${tituloGabinete(gid)} · chamado(a) para a sala`, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
        return true;
      },
      aoDispensarMembro: (gid, usuarioId) => {
        const g = gabinetes.buscar(gid);
        const u = GC.buscarUsuario(usuarioId);
        if (!g || !u || !GC.podeNoGabinete('chamar', g, u.area) || !gabinetes.dispensarMembro(gid, usuarioId, quemFaz())) return false;
        auditar('crise_membro', { alvo: u.nome, areaAlvo: u.area, detalhe: `${tituloGabinete(gid)} · saiu da sala`, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
        return true;
      },
      aoPedirMembro: (gid, area, motivo) => {
        const g = gabinetes.buscar(gid);
        if (!g || !GC.podeNoGabinete('pedir', g, area)) return null;
        const p = gabinetes.pedirMembro(gid, area, motivo, quemFaz());
        if (p) { auditar('crise_pedido_membro', { alvo: nomeSecretaria(area), areaAlvo: area, detalhe: `${tituloGabinete(gid)} · ${p.motivo}`, ref: { tipo: 'gabinete', id: gid } }); atualizarCrise(); }
        return p;
      },
      aoPassarDemandaSala: (gid, tid, usuarioId) => {
        const g = gabinetes.buscar(gid);
        const t = tarefaDe(gid, tid);
        if (!g || !t || !GC.podeNoGabinete('passar', g, t) || !gabinetes.passarDemandaSala(gid, tid, usuarioId || null, quemFaz())) return false;
        const u = usuarioId ? GC.buscarUsuario(usuarioId) : null;
        auditar('crise_membro', { alvo: t.texto, areaAlvo: t.area, detalhe: `${tituloGabinete(gid)} · ${u ? `passada a ${u.nome}` : 'voltou à secretaria'}`, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
        return true;
      },
      aoResponderDuvidaSala: (gid, did, texto) => {
        const g = gabinetes.buscar(gid);
        if (!g || !GC.podeNoGabinete('esclarecer', g) || !gabinetes.responderDuvidaSala(gid, did, texto, quemFaz())) return false;
        const d = g.duvidas.find((x) => x.id === did);
        auditar('crise_duvida', { alvo: d.texto, areaAlvo: d.area, detalhe: `${tituloGabinete(gid)} · resposta: ${texto}`, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
        return true;
      },
      aoAtualizarSala: (gid, texto) => {
        const g = gabinetes.buscar(gid);
        if (!g || !GC.podeNoGabinete('atualizar', g) || !gabinetes.enviarAtualizacao(gid, texto, quemFaz())) return false;
        auditar('crise_atualizacao', { alvo: tituloGabinete(gid), areaAlvo: (GC.perfil && GC.perfil.area) || null, detalhe: texto, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
        return true;
      },
      aoRemoverQuestao: (gid, qid) => { if (GC.podeNaCrise('gerir') && gabinetes.removerPergunta(gid, qid)) atualizarCrise(); },
      // Arrastar no quadro da sala (js/tela-crise.js): os mesmos "Iniciar"/"Concluir", um por coluna, num "Desfazer" só.
      aoMoverDemanda(gid, tid, passos) {
        const t0 = tarefaDe(gid, tid);
        if (!t0 || !GC.podeNaCrise('avancar', t0.area)) return false;
        return app.comDesfazer(() => {
          let andou = false;
          for (let i = 0; i < passos; i++) {
            const antes = tarefaDe(gid, tid).status;
            this.aoAvancar(gid, tid);
            if (tarefaDe(gid, tid).status === antes) break;
            andou = true;
          }
          return andou;
        }, { rotulo: () => `${t0.texto}: ${tarefaDe(gid, tid).status === 'concluida' ? 'feita' : 'em andamento'}` });
      },
      aoAvancar: (gid, tid) => {
        if (!GC.podeNaCrise('avancar', tarefaDe(gid, tid).area)) return;
        if (!gabinetes.avancarTarefa(gid, tid)) return;
        const t = tarefaDe(gid, tid);
        auditar('crise_avancar', { alvo: t.texto, areaAlvo: t.area, detalhe: `${tituloGabinete(gid)} · ${t.status === 'concluida' ? 'concluída' : 'iniciada'}`, ref: { tipo: 'gabinete', id: gid } });
        app.chat.secretaria(t.area, `${nomeSecretaria(t.area)}: ${t.status === 'concluida' ? 'concluímos' : 'iniciamos'} "${t.texto}".`);
        atualizarCrise();
      },
      aoCobrar: (gid, tid) => {
        if (!GC.podeNaCrise('cobrar', tarefaDe(gid, tid).area)) return;
        if (!gabinetes.cobrarTarefa(gid, tid)) return;
        const t = tarefaDe(gid, tid);
        auditar('crise_cobrar', { alvo: t.texto, areaAlvo: t.area, detalhe: tituloGabinete(gid), ref: { tipo: 'gabinete', id: gid } });
        // Sem resposta automática: a tarefa fica "aguardando resposta" até a secretaria responder.
        atualizarCrise();
      },
      aoResponder: (gid, tid, texto) => {
        if (!GC.podeNaCrise('responder', tarefaDe(gid, tid).area)) return;
        const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
        if (!gabinetes.responderCobranca(gid, tid, texto, u ? u.nome : null)) return;
        const t = tarefaDe(gid, tid);
        auditar('crise_responder', { alvo: t.texto, areaAlvo: t.area, detalhe: `${tituloGabinete(gid)} · ${texto}`, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
      },
      // Devolve o comunicado publicado (ou null): a tela confirma e esvazia a caixa só quando publicou.
      aoPublicar: (gid, comunicado) => {
        if (!GC.podeNaCrise('comunicar')) return null;
        const c = gabinetes.publicarComunicado(gid, comunicado);
        if (c) {
          auditar('crise_comunicado', { alvo: tituloGabinete(gid), detalhe: `${c.canais.length} ${c.canais.length === 1 ? 'canal' : 'canais'}`, ref: { tipo: 'gabinete', id: gid } });
          // Comunicação: pelo canal "Redes sociais e site", vira publicação já publicada (js/comunicacao.js).
          const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
          const pub = GC.comunicacao && GC.comunicacao.registrarDaCrise(gabinetes.buscar(gid), c, { id: u ? u.id : null, nome: u ? u.nome : 'Gabinete de crise' });
          if (pub && pub.ok) auditar('comunicacao_publicar', { alvo: pub.post.titulo, detalhe: 'do gabinete de crise', ref: { tipo: 'post', id: pub.post.id } });
          atualizarCrise();
        }
        return c;
      },
      // Encerrado, a sala continua aberta (a rota tem o id) e mostra o balanço.
      aoEncerrar: (gid, opcoes) => {
        if (!GC.podeNaCrise('gerir') || !gabinetes.encerrar(gid, opcoes)) return;
        auditar('crise_encerrar', { alvo: tituloGabinete(gid), detalhe: (opcoes && opcoes.motivo) || '', ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
      },
      aoAdicionarTarefa: (gid, dados) => {
        if (!GC.podeNaCrise('gerir')) return null;
        const t = gabinetes.adicionarTarefa(gid, dados);
        if (!t) return null;
        auditar('crise_tarefa', { alvo: t.texto, areaAlvo: t.area, detalhe: tituloGabinete(gid), ref: { tipo: 'gabinete', id: gid } });
        app.chat.secretaria(t.area, `${nomeSecretaria(t.area)}: recebemos a nova demanda do gabinete ("${t.texto}").`);
        atualizarCrise();
        return t;
      },
      aoEstenderPrazo: (gid, tid, min) => {
        if (!GC.podeNaCrise('gerir') || !gabinetes.estenderPrazo(gid, tid, min)) return;
        const t = tarefaDe(gid, tid);
        auditar('crise_prazo', { alvo: t.texto, areaAlvo: t.area, detalhe: `+${min} min · ${tituloGabinete(gid)}`, ref: { tipo: 'gabinete', id: gid } });
        atualizarCrise();
      },
      aoDispensar: (chave, motivo) => { if (GC.podeNaCrise('abrir') && gabinetes.dispensar(chave, motivo)) atualizarCrise(); },
      aoReativar: (chave) => { if (GC.podeNaCrise('abrir') && gabinetes.reativar(chave)) atualizarCrise(); },
      aoAbrirAlerta: (id) => noPainel(() => app.detalhar(id)),
      aoVerNoMapa: (g) => {
        const o = g.ocorrenciaId && store.buscar(g.ocorrenciaId);
        if (o && o.status !== 'resolvida') return noPainel(() => app.focar(o.id));
        if (g.areaRiscoId) {
          $('toggle-risco').checked = true; app.marcarCamadas();
          return noPainel(() => { app.subirAoMapa(); app.mapa.focarRisco(g.areaRiscoId); });
        }
        noPainel(() => { app.selecionarBairro(g.bairroId); app.subirAoMapa(); });
      },
      aoPerguntar: (g) => {
        app.abrirCopiloto();
        app.perguntar(g.grupo === 'chuva' ? 'Qual o risco de chuva nas próximas horas e quem será afetado?'
          : g.grupo === 'energia' ? 'Como estão as quedas de energia?' : `Como está o bairro ${GC.data.bairros.find((b) => b.id === g.bairroId).nome}?`);
      },
    });
    const telaAlertas = GC.criarTelaAlertas($('tela-alertas'), {
      aoAgir: (id, tipo) => app.agir(id, tipo),
      aoAbrir: (id) => noPainel(() => app.detalhar(id)),
      aoVerNoMapa: (id) => noPainel(() => app.focar(id)),
      // "Desde a sua última visita" → "Ver no mapa": os bairros com novidade (dado agregado, camada destaque).
      aoVerNovidadesNoMapa: (bairros) => noPainel(() => { app.subirAoMapa(); app.mapa.mostrarCamada({ tipo: 'destaque', bairros, legenda: 'Bairros com ocorrências novas desde a sua última visita' }); }),
      // Ações em lote: uma ação por ocorrência (cada uma audita), só onde ela ainda vale.
      // O lote inteiro vira um "Desfazer" só.
      aoLote: (ids, acao) => {
        let feitas = [];
        app.comDesfazer(() => {
          feitas = ids.filter((id) => { const o = store.buscar(id); return o && GC.acoesDisponiveis(o).includes(acao) && app.agir(id, acao) !== false; });
          return feitas.length > 0;
        }, { rotulo: () => `${acao === 'cobrar' ? 'Cobrou' : 'Priorizou'} ${feitas.length === 1 ? '1 ocorrência' : `${feitas.length} ocorrências`}`, ocorrencias: ids });
        return { feitas, ignoradas: ids.filter((id) => !feitas.includes(id)) };
      },
      aoExportar: (lista, { selecao } = {}) => {
        GC.baixarArquivo(GC.csvCentral(lista), `alertas-${GC.cidade ? GC.cidade.id : 'cidade'}-${new Date(GC.agora()).toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
        auditar('exportar', { alvo: 'Central de alertas', detalhe: `CSV · ${lista.length} ${lista.length === 1 ? 'ocorrência' : 'ocorrências'}${selecao ? ' selecionadas' : ''}` });
      },
      // Os Filtros do mapa: a gaveta abre por cima da tela; limpar volta à cidade inteira (o setor segue na pasta).
      aoFiltros: () => app.gavetas.abrir('filtros'),
      aoLimparFiltros: () => app.aplicarFiltros({ recorte: null, severidades: [], areas: [], bairros: [], afetados: [], tempos: [], origens: [], multi: false, tratamento: null }),
      // Relacionados: a secretaria junta a duplicada à principal (o mesmo gesto do detalhe, js/operacao.js).
      aoJuntar: (id, principal) => app.operar('juntar', id, { principal }),
      // Quadro por equipe e lote (js/tela-alertas.js): despachar, chegar e juntar pelos gestos de sempre.
      aoOperar: (acao, id, dados) => app.operar(acao, id, dados),
      aoMarcarVisto: () => { visitaCentral = GC.agora(); gravarVisita(visitaCentral); telaAlertas.atualizar(estadoAlertas()); },
    });
    // Pausar, retomar e restaurar (lista e editor de regras, js/tela-regras.js). Quem pode o quê: GC.podeNaRegra;
    // a store solta as retidas sozinha quando a regra volta a valer.
    function telaAlertasRegra(id, acao, dados = {}) {
      const r = store.regrasAlerta && store.regrasAlerta.buscar(id);
      const rotulo = `${acao === 'pausar' ? 'Pausou' : acao === 'retomar' ? 'Retomou' : 'Restaurou'} a regra${r ? `: ${r.nome}` : ''}`;
      return app.comDesfazer(() => telaAlertasRegraDeVez(id, acao, dados), { rotulo });
    }
    function telaAlertasRegraDeVez(id, acao, dados = {}) {
      const reg = store.regrasAlerta;
      const r = reg && reg.buscar(id);
      if (!r || !GC.podeNaRegra(acao === 'retomar' ? 'pausar' : acao, r)) return false;
      const res = acao === 'pausar' ? reg.pausar(id, dados.minutos || null, quemEdita())
        : acao === 'retomar' ? reg.retomar(id)
          : acao === 'restaurar' ? reg.restaurar(id) : null;
      if (!res || !res.ok) return false;
      const base = { alvo: r.nome, areaAlvo: r.area || null, ref: { tipo: 'regra', id: r.id } };
      if (acao === 'restaurar') auditar('regra_restaurada', Object.assign(base, { detalhe: GC.mudancasRegra(res.antes, res.regra).join(' · ') || `Versão ${res.antes.versao} desfeita` }));
      else auditar('regra', Object.assign(base, { detalhe: acao === 'retomar' ? 'Retomada' : dados.minutos ? `Pausada por ${GC.tempoTexto(dados.minutos)}` : 'Pausada até reativar' }));
      return true;
    }
    // ---- Minha conta e Auditoria ----
    const sair = () => {
      auditar('sair');
      GC.sessao.sair();
      window.location.href = GC.urlEntrar({ motivo: 'saiu' });
    };
    const temaAtual = () => (document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro');
    const telaConta = GC.criarTelaConta ? GC.criarTelaConta($('tela-conta'), {
      aoTrocarSenha: (atual, nova) => {
        const u = GC.usuarioAtual();
        const r = GC.sessao.trocarSenha(u.id, atual, nova);
        if (r.ok) auditar('trocar_senha');
        return r;
      },
      aoSair: sair,
      aoEntrar: () => { window.location.href = GC.urlEntrar(); },
      aoVerAuditoria: () => app.rotas.ir({ tela: 'auditoria' }),
      // O botão de tema do mapa já sabe trocar mapa e interface juntos; sem mapa, troca só a interface.
      aoTema: (t) => {
        if (t === temaAtual()) return;
        const botao = document.querySelector('#btn-tema[data-ligado]');
        if (botao) botao.click();
        else {
          try { localStorage.setItem('vd-mapa-tema', t); } catch (e) { /* sem armazenamento */ }
          GC.aplicarTemaInterface(t);
        }
        if (tela === 'conta') telaConta.atualizar(estadoConta());
      },
    }) : null;
    const estadoConta = () => {
      const u = GC.usuarioAtual();
      return {
        usuario: u,
        perfilRotulo: GC.visaoDe(app.perfil) === 'pasta' ? 'Gestor do setor' : 'Gestor geral',
        nomeArea: u && u.area ? nomeSecretaria(u.area) : null,
        login: !!GC.loginExigido,
        sessao: GC.loginExigido ? GC.sessao.dados() : null,
        acessos: u && GC.loginExigido ? GC.sessao.acessos(u.id) : [],
        atividade: u ? GC.auditoria.todos().filter((e) => e.usuarioId === u.id).slice(0, 10) : [],
        senhaTrocada: u ? GC.sessao.senhaTrocada(u.id) : false,
        tema: temaAtual(),
        agora: GC.agora(),
      };
    };
    const hojeArquivo = () => new Date(GC.agora()).toISOString().slice(0, 10);
    const telaAuditoria = GC.criarTelaAuditoria ? GC.criarTelaAuditoria($('tela-auditoria'), {
      aoExportar: (lista) => {
        GC.baixarArquivo(GC.csvAuditoria(lista), `auditoria-${GC.cidade ? GC.cidade.id : 'cidade'}-${hojeArquivo()}.csv`, 'text/csv;charset=utf-8');
        auditar('exportar', { alvo: 'Auditoria', detalhe: `CSV · ${lista.length} eventos` });
      },
      // Os filtros (menos a busca) vão para o endereço: dá para mandar o link de um recorte.
      aoFiltrar: (rota) => app.rotas.ir(rota),
      // O "Em quê" abre o item que a ação tocou (ocorrência, gabinete, demanda ou regra).
      aoAbrir: (ref) => {
        if (ref.tipo === 'ocorrencia') noPainel(() => app.detalhar(ref.id));
        else if (ref.tipo === 'gabinete') app.rotas.ir({ tela: 'crise', id: ref.id });
        else if (ref.tipo === 'tarefa') app.rotas.ir({ tela: 'tarefas', id: ref.id });
        else if (ref.tipo === 'regra') app.rotas.ir({ tela: 'regras', id: ref.id });
        else if (ref.tipo === 'post') app.rotas.ir({ tela: 'comunicacao', pub: ref.id });
        else if (ref.tipo === 'ouvidoria') app.rotas.ir({ tela: 'ouvidoria', id: ref.id });
        else if (ref.tipo === 'contrato') app.rotas.ir({ tela: 'contratos', id: ref.id });
        else if (ref.tipo === 'remanejamento') { const r = GC.registroOrcamento && GC.registroOrcamento.buscar(ref.id); app.rotas.ir({ tela: 'orcamento', area: r ? r.area : null, ...(r ? { rem: r.id } : { remanejamentos: true }) }); }
        else if (ref.tipo === 'dea') { const p = GC.registroDEA && GC.registroDEA.buscar(ref.id); app.rotas.ir({ tela: 'orcamento', area: null, dea: p ? p.id : true }); }
        else if (ref.tipo === 'participacao') app.rotas.ir({ tela: 'participacao', id: ref.id });
        else if (ref.tipo === 'comunicado') app.rotas.ir({ tela: 'comunicados', id: ref.id });
      },
    }) : null;
    // O item ainda existe e está no recorte de quem olha? Só então o "Em quê" vira link.
    const abrivelNaAuditoria = (ref) => {
      if (!ref) return false;
      if (ref.tipo === 'ocorrencia') { const o = store.buscar(ref.id); return !!o && (!areasPerfil || daPasta(o)); }
      if (ref.tipo === 'gabinete') { const g = gabinetes.buscar(ref.id); return !!g && gabineteDaPasta(g); }
      if (ref.tipo === 'tarefa') return !!(GC.tarefas && GC.tarefas.buscar(ref.id));
      if (ref.tipo === 'regra') return !!(store.regrasAlerta && store.regrasAlerta.buscar(ref.id));
      if (ref.tipo === 'post') { const p = GC.comunicacao && GC.comunicacao.buscar(ref.id); return !!p && GC.podeNaComunicacao('ver', p); }
      if (ref.tipo === 'ouvidoria') { const m = GC.ouvidoria && GC.ouvidoria.buscar(ref.id); return !!m && GC.podeNaOuvidoria('ver', m); }
      if (ref.tipo === 'contrato') { const c = GC.contratos && GC.contratos.buscar(ref.id); return !!c && (!areasPerfil || areasPerfil.includes(c.area)); }
      if (ref.tipo === 'remanejamento') { const r = GC.registroOrcamento && GC.registroOrcamento.buscar(ref.id); return !!r && (!areasPerfil || areasPerfil.includes(r.area)); }
      if (ref.tipo === 'dea') { const p = GC.registroDEA && GC.registroDEA.buscar(ref.id); return !!p && (!areasPerfil || areasPerfil.includes(p.area)); }
      if (ref.tipo === 'participacao') return !!(GC.participacao && GC.participacao.ciclo(ref.id)) && GC.pode('participacao.gerir');
      if (ref.tipo === 'comunicado') return !!(GC.comunicados && GC.comunicados.buscar(ref.id)) && GC.podeNoComunicado('ver');
      return false;
    };
    // ---- Histórico de cobranças (#/cobrancas, js/tela-cobrancas.js): as cobranças do painel + o histórico simulado ----
    let historicoDemo = null; // calculado uma vez (é o mesmo a cada abertura)
    const estadoCobrancas = () => {
      if (!historicoDemo) historicoDemo = GC.historicoDemoCobrancas ? GC.historicoDemoCobrancas(GC.agora()) : [];
      return {
        lista: [...(GC.cobrancas ? GC.cobrancas.todas() : []), ...historicoDemo],
        cobrancas: GC.cobrancas || null,
        agora: GC.agora(),
        areaFixa: areasPerfil ? areasPerfil[0] : null,
        existe: (id) => !!store.buscar(id),
      };
    };
    const telaCobrancas = GC.criarTelaCobrancas ? GC.criarTelaCobrancas($('tela-cobrancas'), {
      aoAbrir: (id) => noPainel(() => app.detalhar(id)),
      // Os filtros (menos a busca) vão para o endereço, como na Auditoria.
      aoFiltrar: (rota) => app.rotas.ir(rota),
      aoExportar: (lista) => {
        GC.baixarArquivo(GC.csvCobrancas(lista, GC.cobrancas, GC.agora()), `cobrancas-${GC.cidade ? GC.cidade.id : 'cidade'}-${new Date(GC.agora()).toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
        auditar('exportar', { alvo: 'Histórico de cobranças', detalhe: `CSV · ${lista.length} cobranças` });
      },
    }) : null;
    // ---- Ouvidoria do portal (#/ouvidoria, js/tela-ouvidoria.js): a secretaria responde, prorroga ou passa de pasta ----
    const AUDITORIA_OUVIDORIA = { responder: 'ouvidoria_responder', prorrogar: 'ouvidoria_prorrogar', encaminhar: 'ouvidoria_encaminhar' };
    function agirNaOuvidoria(acao, protocolo, d = {}) {
      const reg = GC.ouvidoria;
      const m = reg && reg.buscar(protocolo);
      if (!m || !AUDITORIA_OUVIDORIA[acao] || !GC.podeNaOuvidoria(acao, m)) return { ok: false, motivo: 'permissao' };
      const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
      const quem = { cargo: GC.visaoDe(GC.perfil) === 'cidade' ? 'Gabinete' : 'Secretário(a)', id: u ? u.id : null };
      return app.comDesfazer(() => {
        const r = reg[acao](protocolo, d, quem);
        if (r.ok) auditar(AUDITORIA_OUVIDORIA[acao], { alvo: `${m.protocolo} · ${m.assunto}`, areaAlvo: m.area, detalhe: acao === 'encaminhar' ? `Para a ${GC.secretariaDaArea(d.area)}` : acao === 'prorrogar' ? d.motivo : '', ref: { tipo: 'ouvidoria', id: m.protocolo } });
        return r;
      }, { rotulo: `${GC.ACOES_AUDITORIA[AUDITORIA_OUVIDORIA[acao]].nome}: ${m.protocolo}` });
    }
    const telaOuvidoria = GC.criarTelaOuvidoria && TELAS.ouvidoria ? GC.criarTelaOuvidoria(TELAS.ouvidoria, {
      ir: (r) => app.rotas.ir(r), agir: agirNaOuvidoria, areas: () => areasPerfil,
    }) : null;
    if (GC.ouvidoria) {
      // O painel aberto encaminha à secretaria o que chegou pelo portal (só o caminho: responder é da secretaria).
      const chegar = () => { if (GC.ouvidoria.lista({ situacao: 'recebida' }).length) GC.ouvidoria.chegarTodas(); };
      setTimeout(chegar, 0);
      window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_OUVIDORIA) { GC.ouvidoria.recarregar(); chegar(); app.render(); } });
      GC.ouvidoria.assinar(() => { if (tela === 'ouvidoria' && telaOuvidoria) telaOuvidoria.atualizar(); });
    }
    // Ação que tira algo do ar (encerrar votação, retirar comunicado): abre GC.confirmar com o texto de
    // GC.ACOES_CRITICAS e devolve true na hora; confirmada, chama `refazer` com { confirmado: true }.
    // As telas tratam o motivo 'confirmar' como "sem erro" e redesenham pelo assinar do registro.
    function confirmarAntes(chave, alvo, dados, refazer) {
      if ((dados && dados.confirmado) || !GC.confirmar || !GC.confirmacaoDe) return false;
      const txt = GC.confirmacaoDe(chave, alvo, dados);
      if (!txt) return false;
      GC.confirmar(Object.assign({ focoCancelar: true }, txt)).then((sim) => { if (sim) refazer(Object.assign({}, dados || {}, { confirmado: true })); });
      return true;
    }
    // ---- Participação do portal (#/participacao, js/tela-participacao.js): o gestor geral abre e encerra ----
    function agirNaParticipacao(acao, d = {}) {
      const reg = GC.participacao;
      if (!reg || !GC.pode('participacao.gerir')) return { ok: false, motivo: 'permissao' };
      if (acao === 'criar') {
        return app.comDesfazer(() => {
          const r = reg.criar(d);
          if (r.ok) auditar('participacao_criar', { alvo: r.ciclo.titulo, detalhe: `${GC.TIPOS_PARTICIPACAO[r.ciclo.tipo]} · fecha em ${r.ciclo.fechaEm.split('-').reverse().join('/')}`, ref: { tipo: 'participacao', id: r.ciclo.id } });
          return r;
        }, { rotulo: `${GC.ACOES_AUDITORIA.participacao_criar.nome}: ${String(d.titulo || '').trim()}` });
      }
      if (acao === 'encerrar') {
        const c = reg.ciclo(d.id);
        if (!c) return { ok: false, motivo: 'ciclo' };
        if (confirmarAntes('participacao.encerrar', c, d, (dd) => agirNaParticipacao(acao, dd))) return { ok: false, motivo: 'confirmar' };
        return app.comDesfazer(() => {
          const r = reg.encerrar(d.id);
          if (r.ok) auditar('participacao_encerrar', { alvo: c.titulo, detalhe: reg.frase(c.id), ref: { tipo: 'participacao', id: c.id } });
          return r;
        }, { rotulo: `${GC.ACOES_AUDITORIA.participacao_encerrar.nome}: ${c.titulo}` });
      }
      return { ok: false, motivo: 'acao' };
    }
    const telaParticipacao = GC.criarTelaParticipacao && TELAS.participacao ? GC.criarTelaParticipacao(TELAS.participacao, { ir: (r) => app.rotas.ir(r), agir: agirNaParticipacao }) : null;
    if (GC.participacao) {
      window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_PARTICIPACAO) { GC.participacao.recarregar(); if (tela === 'participacao' && telaParticipacao) telaParticipacao.atualizar(); } });
      GC.participacao.assinar(() => { if (tela === 'participacao' && telaParticipacao) telaParticipacao.atualizar(); });
    }
    // ---- Governança da Maia e Fontes e integrações (js/tela-governanca.js, js/tela-fontes.js; regras em js/fontes-dados.js) ----
    const telaGovernanca = GC.criarTelaGovernanca && TELAS.governanca ? GC.criarTelaGovernanca(TELAS.governanca, {
      dados: () => ({
        auditoria: GC.auditoria ? GC.auditoria.todos() : [],
        posts: GC.comunicacao ? GC.comunicacao.lista() : [],
        regras: store.regrasAlerta && store.regrasAlerta.efetivas ? store.regrasAlerta.efetivas() : [],
        agora: GC.agora(),
      }),
    }) : null;
    // "Pedir atualização": uma demanda para a pasta da fonte, com o prazo esperado da fonte (de 2 h a 30 dias).
    const telaFontes = GC.criarTelaFontes && TELAS.fontes ? GC.criarTelaFontes(TELAS.fontes, {
      ir: (r) => app.rotas.ir(r),
      areas: () => areasPerfil || null,
      podePedir: (area) => GC.podeNaTarefa('passar', { area }),
      // Tabelas da aba Tabelas (#/dados) com o mesmo código da fonte: só quem tem dados.ver.
      tabelas: () => (GC.tabelasDados && GC.pode('dados.ver') ? GC.tabelasDados(store).map((t) => t.id) : []),
      pedir: (f) => (f && f.area && GC.agirNaTarefa ? GC.agirNaTarefa('passar', null, {
        area: f.area, texto: `Atualizar a fonte ${f.nome}`.slice(0, 140),
        detalhe: `A base ${f.sistema} (${f.id}) está com dado de ${f.frescor ? f.frescor.idadeMin : '?'} min; o esperado é ${f.tipo.toLowerCase()}. Pedido pela tela Dados e fontes.`,
        prazoEm: GC.agora() + GC.prazoPedidoFonte(f) * 60000, contexto: { tipo: 'fonte', id: f.id, nome: f.nome },
      }) : { ok: false }),
    }) : null;
    if ($('btn-governanca')) { $('btn-governanca').hidden = !GC.pode('perfis.gerir'); $('btn-governanca').addEventListener('click', () => app.rotas.ir({ tela: 'governanca' })); }
    if ($('btn-fontes')) $('btn-fontes').addEventListener('click', () => app.rotas.ir({ tela: 'fontes' }));
    if ($('btn-participacao')) {
      $('btn-participacao').hidden = !GC.pode('participacao.gerir');
      $('btn-participacao').addEventListener('click', () => app.rotas.ir({ tela: 'participacao' }));
    }
    // ---- Mural dos servidores (#/comunicados, js/tela-comunicados.js): publicar, editar e retirar, com auditoria ----
    const AUDITORIA_COMUNICADO = { publicar: 'comunicado_publicar', editar: 'comunicado_editar', retirar: 'comunicado_retirar' };
    function agirNoComunicado(acao, id, d = {}) {
      const reg = GC.comunicados;
      if (!reg || !AUDITORIA_COMUNICADO[acao]) return { ok: false, motivo: 'permissao' };
      const c = acao === 'publicar' ? { publico: GC.normalizarPublico(d.publico) } : reg.buscar(id);
      if (!c) return { ok: false, motivo: acao === 'publicar' ? 'publico' : 'nao_encontrado' };
      if (!GC.podeNoComunicado(acao, c)) return { ok: false, motivo: 'permissao' };
      if (acao === 'retirar' && confirmarAntes('comunicado.retirar', c, d, (dd) => agirNoComunicado(acao, id, dd))) return { ok: false, motivo: 'confirmar' };
      const quem = quemFaz();
      return app.comDesfazer(() => {
        const r = acao === 'publicar' ? reg.publicar(d, quem) : acao === 'editar' ? reg.editar(id, d, quem) : reg.retirar(id, quem);
        if (r.ok) auditar(AUDITORIA_COMUNICADO[acao], { alvo: r.comunicado.titulo, detalhe: GC.textoPublicoComunicado(r.comunicado.publico), ref: { tipo: 'comunicado', id: r.comunicado.id } });
        return r;
      }, { rotulo: `${GC.ACOES_AUDITORIA[AUDITORIA_COMUNICADO[acao]].nome}: ${acao === 'publicar' ? String(d.titulo || '').trim() : c.titulo}` });
    }
    const telaComunicados = GC.criarTelaComunicados && TELAS.comunicados ? GC.criarTelaComunicados(TELAS.comunicados, {
      ir: (r) => app.rotas.ir(r), agir: agirNoComunicado, areas: () => areasPerfil,
    }) : null;
    if (GC.comunicados) {
      // O portal do servidor lê e dá ciência em outra aba: os números do mural acompanham.
      window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_COMUNICADOS) GC.comunicados.recarregar(); });
      GC.comunicados.assinar(() => { if (tela === 'comunicados' && telaComunicados) telaComunicados.atualizar(); });
    }
    if ($('btn-comunicados')) {
      $('btn-comunicados').hidden = !GC.podeNoComunicado('ver');
      $('btn-comunicados').addEventListener('click', () => app.rotas.ir({ tela: 'comunicados' }));
    }
    if ($('btn-ouvidoria')) {
      $('btn-ouvidoria').hidden = !GC.pode('ouvidoria.ver');
      $('btn-ouvidoria').addEventListener('click', () => app.rotas.ir({ tela: 'ouvidoria' }));
    }

    // ---- Jeito de usar (js/uso.js, js/modulos.js): modo Cartões, tela Início e primeiro acesso ----
    const usoLigado = !!(GC.usoPainel && GC.modulosDoPerfil && GC.visaoDe(GC.perfil) !== 'portal');
    const usuarioUso = () => (GC.usuarioAtual ? GC.usuarioAtual() : null);
    const ctxModulos = () => ({
      perfil: GC.perfil, usuario: usuarioUso(), store, areas: areasPerfil || null,
      atencao: store.atencao(areasPerfil).todas.length,
      // O que espera na aba Cobranças (o botão Alertas soma os dois; o cartão Pendentes também).
      // (A gaveta Alertas monta depois desta parte: antes dela, zero.)
      cobrancas: (() => { try { return app.decisao ? app.decisao.pendentesCobranca() : 0; } catch (e) { return 0; } })(),
      gabinetes: gabinetes.ativos().filter(gabineteDaPasta), gabinetesRegistro: gabinetes,
      caixa: () => (app.doca && app.doca.dadosResumoDia ? app.doca.dadosResumoDia().caixa : null),
      // Sinais da Maia (js/ia/sinais.js, lidos pela doca): a lista "Hoje" do modo Lista e o bloco do Início.
      sinais: () => (app.doca && app.doca.sinais ? app.doca.sinais() : []),
      agora: GC.agora(),
    });
    const estadoInicio = () => {
      const ctx = ctxModulos();
      const uso = GC.usoAtual(ctx.usuario);
      const escolhidos = GC.modulosEscolhidos(uso, GC.perfil, ctx.usuario);
      const pessoal = GC.usoPainel.pessoal(ctx.usuario);
      const cartoes = GC.cartoesDoInicio(ctx, escolhidos);
      // A manchete do Resumo do dia (o mesmo texto e o mesmo recorte), logo abaixo da saudação.
      const resumo = app.doca && app.doca.dadosResumoDia ? app.doca.dadosResumoDia() : null;
      return {
        usuario: ctx.usuario, agora: ctx.agora, modo: uso.modo,
        manchete: resumo && resumo.manchete ? { texto: resumo.manchete, sub: resumo.sub || null } : null,
        cartoes,
        hoje: uso.modo === 'lista' ? GC.itensDeHoje(ctx, escolhidos) : null,
        // Fora o que já está na tela (os escolhidos e o que entra sozinho, como as decisões do gestor geral).
        outros: GC.modulosDoPerfil().filter((m) => !escolhidos.includes(m.id) && !cartoes.some((c) => c.id === m.id)).map((m) => ({ id: m.id, nome: GC.nomeDoModulo(m), emoji: m.emoji })),
        atalhos: GC.acoesProntasMaia ? GC.acoesProntasMaia({ perfil: GC.perfil }).atalhos.slice(0, 3) : [],
        temPessoal: !!pessoal && Object.keys(pessoal).some((k) => k !== 'vistoEm'),
        hub: hubDoInicio(),
        // Nova base do Início: o botão Alertas (a mesma conta de "N precisam de você"), o cartão do mapa e a agenda.
        alertas: ctx.atencao + ctx.cobrancas,
        mostrarAlertas: !GC.telasDoPerfil || !GC.telasDoPerfil() || GC.telasDoPerfil().includes('alertas'),
        // O sino do topo: as novidades da aba Atividade da Maia ainda não vistas (o número muda pelo evento gc:notificacoes).
        notificacoes: app.chat && app.chat.atividadeNaoVista ? { n: app.chat.atividadeNaoVista() } : null,
        mapa: mapaDoInicio(),
        tempo: uso.modo === 'lista' ? null : tempoDoInicio(ctx.agora),
        agenda: uso.modo === 'lista' ? null : agendaDoInicio(ctx.agora),
        painel: uso.modo === 'lista' ? null : painelDoInicio(),
        // A Maia vê chegando: até 3, um por tipo (no modo Lista, os sinais entram na lista "Hoje").
        ...(() => {
          if (uso.modo === 'lista') return { sinais: null, sinaisTotal: 0 };
          const todos = ctx.sinais();
          return { sinais: GC.sinaisDoInicio ? GC.sinaisDoInicio(todos) : [], sinaisTotal: todos.length };
        })(),
      };
    };
    // Cartão do mapa: os bairros com o contorno e a situação das ocorrências abertas no recorte do perfil
    // (GC.calorBairros, a mesma conta do widget "Calor por bairro").
    function mapaDoInicio() {
      if ((GC.perfilSemMapa && GC.perfilSemMapa(GC.perfil)) || !GC.calorBairros) return null;
      const abertas = store.ocorrencias().filter((o) => o.status !== 'resolvida' && (!areasPerfil || daPasta(o)));
      const calor = GC.calorBairros(abertas, GC.data.bairros);
      return {
        abertas: abertas.length,
        bairros: calor.map((c) => Object.assign({ poligono: (GC.data.bairros.find((b) => b.id === c.id) || {}).poligono || [] }, c)),
      };
    }
    // Cartão "Linha do tempo" do Início: a curva de hoje no recorte do perfil (GC.tempoCidade.resumoDoDia, a mesma
    // conta da tela #/tempo). Só quando a tela existe e o perfil a abre.
    // (O try cobre também o começo: o Início pode se desenhar antes de a tela da Linha do tempo ser criada.)
    function tempoDoInicio(agora) {
      try {
        if (!telaTempo || !GC.tempoCidade) return null;
        const telas = GC.telasDoPerfil ? GC.telasDoPerfil() : null;
        if (telas && !telas.includes('tempo')) return null;
        return GC.tempoCidade.resumoDoDia({ data: GC.data, ocorrencias: store.todas(), agora, filtro: areasPerfil ? daPasta : null });
      } catch (e) { return null; }
    }
    // Agenda do Início: a mesma do widget Agenda (js/widgets-extra.js), nos próximos 5 dias. Só a visão da cidade.
    function agendaDoInicio(agora) {
      if (!GC.gestao || !GC.gestao.agenda || GC.visaoDe(GC.perfil) !== 'cidade') return null;
      try {
        const lista = GC.entregas ? GC.entregas.lista() : null;
        const inauguracoes = GC.registroEntregas && lista ? GC.registroEntregas.inauguracoes().map((x) => Object.assign({ titulo: (lista.find((e) => e.id === x.entregaId) || { titulo: 'entrega' }).titulo }, x)) : [];
        const extras = GC.acoesPrefeito && GC.acoesPrefeito.agendaDoGabinete ? GC.acoesPrefeito.agendaDoGabinete(agora) : [];
        return GC.gestao.agenda(agora, { inauguracoes, extras, entregas: lista, obras: GC.obras && GC.obras.resumo ? GC.obras.resumo().obras : [], dias: 5 });
      } catch (e) { return null; }
    }
    // Painel do Início: os widgets da visualização em uso, na mesma grade da gaveta de Indicadores (o #widgets
    // muda de lugar, js/app/doca.js). Perfil sem mapa (a assessoria) e o cidadão não têm.
    function painelDoInicio() {
      if ((GC.perfilSemMapa && GC.perfilSemMapa(GC.perfil)) || app.ehCidadao || !app.widgetsUI) return null;
      const vistas = app.vistas ? app.vistas() : [];
      const atual = app.vistaAtual ? vistas.find((v) => v.id === app.vistaAtual()) : null;
      const cfg = app.estadoAtual ? app.estadoAtual().widgets : null;
      return {
        vista: atual ? atual.nome : null,
        n: cfg && cfg.ativos ? cfg.ativos.length : 0,
        editando: app.widgetsUI.editando(),
        fichas: !GC.motivoNegado || !GC.motivoNegado({ tela: 'indicadores' }),
      };
    }
    function agirNoPainel(acao) {
      if (acao === 'fichas') { app.rotas.ir({ tela: 'indicadores', alvo: null }); return null; }
      if (acao === 'editar') { app.widgetsUI.alternarEdicao(); return app.widgetsUI.editando(); }
      return null;
    }
    // Põe o #widgets no encaixe do Início, quando ele está à vista (depois de cada desenho do Início, a cada
    // troca de tela e quando a gaveta de Indicadores fecha).
    function encaixarPainel() {
      const slot = TELAS.inicio && !TELAS.inicio.hidden ? TELAS.inicio.querySelector('[data-painel-slot]') : null;
      if (slot && app.doca) app.doca.emprestarWidgets(slot);
    }
    // O botão Personalizar do Painel acompanha a edição, venha ela de onde vier (Esc, gaveta Widgets, Concluir).
    function marcarEditarPainel() {
      const b = TELAS.inicio && TELAS.inicio.querySelector('[data-painel="editar"]');
      if (!b) return;
      if (GC.marcarBotaoEditarInicio) GC.marcarBotaoEditarInicio(b, $('widgets').classList.contains('editando'));
    }
    if (window.MutationObserver && $('widgets')) new MutationObserver(marcarEditarPainel).observe($('widgets'), { attributes: true, attributeFilter: ['class'] });
    // A faixa "Modos e visualizações" do Início (o hub). Perfil sem mapa (a assessoria) não tem.
    function hubDoInicio() {
      if (GC.perfilSemMapa && GC.perfilSemMapa(GC.perfil)) return null;
      const vistas = app.vistas ? app.vistas() : [];
      return {
        vistas: vistas.map((v) => ({ id: v.id, nome: v.nome, emoji: v.emoji || '', fixa: !!v.fixa })),
        vistaAtual: app.vistaAtual ? app.vistaAtual() : null,
        tempo: !!app.linhaTempo,
        telao: !!$('btn-telao'),
        ronda: !!app.ronda && GC.rondaDisponivel(),
      };
    }
    // Abre o mapa a partir do hub, sempre em tela cheia (só o menu fica ao lado); `depois` roda com o mapa à vista.
    function abrirMapa({ depois = null } = {}) {
      if (tela === 'painel') { if (depois) depois(); return; }
      aoChegarNoPainel = depois;
      app.rotas.ir({ tela: 'painel' });
    }
    function agirNoHub(id, valor) {
      if (id === 'mapa') abrirMapa();
      // Em tela cheia, o mapa abre na Ronda uma vez por visita (preferência "Abrir o mapa na Ronda", js/app.js).
      else if (id === 'mapa-cheio') abrirMapa({ depois: () => { if (app.rondaNaEntrada) app.rondaNaEntrada(); } });
      else if (id === 'ronda') { if (app.entrarNaRonda) app.entrarNaRonda(); }
      // A visualização escolhe o Início inteiro (blocos e widgets, js/widgets-inicio.js) e o mapa: fica onde está.
      else if (id === 'vista') { if (app.aplicarVista) app.aplicarVista(valor); }
      // "Gerenciar visualizações" do seletor do Início: a mesma gaveta do seletor do mapa (js/filtros.js).
      else if (id === 'gerenciar-vistas') app.gavetas.abrir('vistas');
      // O botão da Maia no topo do Início: com novidade, abre na aba Atividade; sem novidade, na conversa.
      else if (id === 'notificacoes') {
        const c = app.chat;
        if (c && c.atividadeNaoVista && c.atividadeNaoVista() > 0 && c.abrirAtividade) c.abrirAtividade();
        else if (c && c.recolher) c.recolher(false);
      }
      else if (id === 'tempo') abrirMapa({ depois: () => { if (app.linhaTempo && !app.linhaTempo.aberta()) app.linhaTempo.alternar(); } });
      else if (id === 'telao') abrirMapa({ depois: () => { if ($('btn-telao')) $('btn-telao').click(); } });
      // Nova base do Início: o botão Alertas leva à Central; o bairro do cartão do mapa abre o mapa nele.
      else if (id === 'alertas') app.rotas.ir({ tela: 'alertas' });
      else if (id === 'bairro') abrirMapa({ depois: () => app.selecionarBairro(valor) });
    }
    // ---- Lançador "Todas as funções" (js/lancador.js): o que não está no trilho do menu ----
    // As telas do menu fora do trilho (js/dashboard.js, já no recorte do perfil), os modos do mapa e as ferramentas
    // que moravam no menu ⋯ (marcadas com data-lancador no index.html; o lançador as clica, então a permissão
    // de cada uma continua sendo o `hidden` que esta parte e o app.js já põem).
    const FUNCAO_TELA = {
      inicio: ['home', 'Acompanhar', 'A sua tela de abertura'], alertas: ['bell', 'Acompanhar', 'Central de alertas'],
      painel: ['map-2', 'Acompanhar', 'Em tela cheia, com camadas'], crise: ['alarm', 'Acompanhar', 'Salas de crise e preventivos'],
      cruzamento: ['chart-dots-3', 'Acompanhar', 'Indicadores por bairro'], tempo: ['history', 'Acompanhar', 'Tela do dia e comparação de períodos'], sazonal: ['calendar-stats', 'Gestão', 'Temporadas do ano'],
      tarefas: ['list-check', 'Acompanhar', 'Passadas às secretarias'], secretarias: ['building-community', 'Gestão', 'Situação de cada pasta'],
      secretaria: ['building-community', 'Gestão', 'A página da pasta'], metas: ['target-arrow', 'Gestão', 'Compromissos e eixos'],
      entregas: ['package', 'Gestão', 'Obras e inaugurações'], orcamento: ['coin', 'Gestão', 'Execução e remanejamentos'],
      contratos: ['file-certificate', 'Gestão', 'Vencimentos e SLA'], relatorios: ['file-analytics', 'Gestão', 'Executivo, bairro, secretaria'],
      comunicacao: ['speakerphone', 'Cidadão e comunicação', 'Publicações nas redes'],
    };
    // Opções da conta (menu ⋯ do avatar): o lançador só as acha pela busca ("tema", "minha conta").
    const CONTA_NA_BUSCA = [
      ['btn-conta', 'Minha conta', 'Seus dados, senha e sessões', 'user'],
      ['btn-jeito', 'Personalizar a minha tela', 'Tema, fundo, modo da tela e leitura', 'layout-grid'],
      ['btn-tema', null, 'Claro ou escuro neste aparelho', 'moon'],
      ['link-privacidade', 'Privacidade', 'O que o painel guarda', 'shield-lock'],
    ];
    function itensDoLancador() {
      const atencao = app.dashboard && app.dashboard.atencao ? app.dashboard.atencao() : {};
      const doMenu = (app.dashboard && app.dashboard.funcoes ? app.dashboard.funcoes() : []).map((i) => {
        const [icone, grupo, desc] = FUNCAO_TELA[i.rota.tela] || ['point', 'Acompanhar', ''];
        return { id: `tela:${i.rota.tela}`, nome: i.nome, desc, icone, grupo, selo: atencao[i.rota.tela] || 0, abrir: () => app.rotas.ir(i.rota) };
      });
      // Os destinos do trilho: só na busca (já estão no menu), a não ser os que não cabem na barra do celular.
      const barraDoCelular = corpo.classList.contains('modo-cartoes') && window.matchMedia && window.matchMedia('(max-width: 720px)').matches;
      const doTrilho = (app.dashboard && app.dashboard.trilho ? app.dashboard.trilho() : []).map((i) => {
        const [icone, grupo, desc] = i.crise ? ['urgent', 'Acompanhar', 'O gabinete em crise agora'] : FUNCAO_TELA[i.rota.tela] || ['point', 'Acompanhar', ''];
        const soBusca = !(barraDoCelular && !i.celular);
        return { id: `trilho:${i.rota.tela}${i.crise ? ':sala' : ''}`, nome: i.nome, desc, busca: i.nomeLongo, icone: i.icone || icone, grupo, soBusca, noMenu: soBusca,
          selo: i.contador ? 0 : atencao[i.rota.tela] || 0, abrir: () => app.rotas.ir(i.rota) };
      });
      const daConta = CONTA_NA_BUSCA.map(([id, nome, desc, icone]) => {
        const b = $(id);
        if (!b || b.hidden) return null;
        return { id: `conta:${id}`, nome: nome || b.textContent.trim(), desc, icone, grupo: 'Conta', soBusca: true, abrir: () => b.click() };
      }).filter(Boolean);
      const hub = hubDoInicio();
      const modos = hub ? [
        { id: 'modo:mapa-cheio', nome: 'Mapa em tela cheia', desc: 'Só o mapa, com camadas e widgets', icone: 'arrows-maximize', grupo: 'Acompanhar', abrir: () => agirNoHub('mapa-cheio') },
        hub.tempo ? { id: 'modo:tempo', nome: 'Mapa em outro dia e hora', desc: 'O mapa como estava num instante', icone: 'map-search', grupo: 'Acompanhar', abrir: () => agirNoHub('tempo') } : null,
      ].filter(Boolean) : [];
      // Telão e Ronda abrem com o mapa à vista (o mesmo caminho do Início); o resto, pelo próprio botão do menu ⋯.
      const PELO_HUB = { 'btn-telao': 'telao', 'btn-ronda': 'ronda' };
      const doMais = [...document.querySelectorAll('#menu-mais .item-mais[data-lancador]')].filter((b) => !b.hidden).map((b) => {
        const ic = b.querySelector('.ti');
        const icone = ic ? ([...ic.classList].find((c) => c.startsWith('ti-')) || 'ti-point').slice(3) : 'point';
        return {
          id: b.id, nome: b.textContent.trim(), desc: b.dataset.desc || '', icone, grupo: b.dataset.lancador,
          selo: b.dataset.tela ? atencao[b.dataset.tela] || 0 : 0,
          abrir: () => { if (PELO_HUB[b.id]) agirNoHub(PELO_HUB[b.id]); else b.click(); },
        };
      });
      // Indicadores (fichas com meta e evolução): fora do trilho; nos modos sem mapa, uma tela própria.
      const fichas = !app.ehCidadao && (!GC.motivoNegado || !GC.motivoNegado({ tela: 'indicadores' }))
        ? [{ id: 'tela:indicadores', nome: 'Indicadores', desc: 'Fichas com meta e evolução', icone: 'chart-bar', grupo: 'Acompanhar', abrir: () => app.rotas.ir({ tela: 'indicadores', alvo: null }) }]
        : [];
      return [...doTrilho, ...doMenu, ...fichas, ...modos, ...doMais, ...daConta];
    }
    const lancador = GC.criarLancador ? GC.criarLancador({ itens: itensDoLancador }) : null;
    function abrirFuncoes(gatilho) { if (lancador) lancador.abrir(gatilho); }

    function abrirModulo(id) {
      const m = GC.moduloPorId(id);
      if (!m) return;
      if (m.abrir === 'resumo-dia') {
        app.noPainel(() => { if (app.doca && !app.doca.resumoDia.aberto()) { app.doca.resumoDia.alternar(false); app.doca.atualizar(); } });
        return;
      }
      // "Esperam a sua decisão": o bloco do topo do Início (sem tela própria).
      if (m.abrir === 'decisoes') {
        if (tela !== 'inicio') app.rotas.ir({ tela: 'inicio' });
        setTimeout(() => { if (telaInicio && telaInicio.focarDecisoes) telaInicio.focarDecisoes(); }, 0);
        return;
      }
      // Um gabinete aberto só: o cartão entra direto na sala.
      const ativos = gabinetes.ativos().filter(gabineteDaPasta);
      if (id === 'crise' && ativos.length === 1) { irParaGabinete(ativos[0]); return; }
      app.rotas.ir(m.rota(GC.perfil));
    }
    // Item da lista "Hoje": o da caixa abre como no Resumo do dia; a ocorrência, o detalhe; o resto, a tela.
    function abrirItemHoje(it) {
      const a = it.abrir || {};
      if (a.tipo === 'caixa' && app.doca && app.doca.abrirItemCaixa) return app.doca.abrirItemCaixa(a.item);
      if (a.tipo === 'sinal') return agirNoSinal(a.sinal, null);
      if (a.tipo === 'ocorrencia') return app.detalhar(a.id);
      if (a.tipo === 'rota') return app.rotas.ir(a.rota);
      return abrirModulo(it.modulo);
    }
    const telaInicio = usoLigado && GC.criarTelaInicio && TELAS.inicio ? GC.criarTelaInicio(TELAS.inicio, {
      aoAbrir: abrirModulo,
      aoItem: abrirItemHoje,
      aoModo: agirNoHub,
      aoPainel: agirNoPainel,
      aoSinal: (s, acao, dispensar) => (dispensar ? app.doca.dispensarSinal(s, dispensar === 'tipo') : agirNoSinal(s, acao)),
      sinaisTodos: () => (app.doca && app.doca.sinais ? app.doca.sinais() : []),
      aoDesenhar: () => encaixarPainel(),
      aoAntesDeDesenhar: () => { if (app.doca) app.doca.devolverWidgets(); },
      aoTrocarModo: (modo) => { GC.usoPainel.salvarPessoal(usuarioUso(), { modo }, { visto: false }); aplicarUso(true); },
      aoPerguntar: (texto) => { app.abrirCopiloto(); app.perguntar(texto); },
      aoMudarTela: () => abrirBoasVindas(),
      aoVoltarPadrao: () => {
        const u = usuarioUso();
        const retrato = GC.usoPainel.pessoal(u);
        GC.usoPainel.limparPessoal(u, { manterVisto: true });
        aplicarUso(true);
        if (GC.mostrarDesfazer) GC.mostrarDesfazer({ rotulo: 'A sua tela voltou ao padrão', semAtalho: true }, () => { GC.usoPainel.restaurarPessoal(u, retrato); aplicarUso(true); });
      },
    }) : null;
    // O selo "pedem você" do menu (e a soma em "Mais funções"): no máximo a cada 5 s (lê várias fontes).
    let atencaoEm = 0;
    function marcarAtencaoDoMenu(forcar) {
      if (!usoLigado || !app.dashboard || !app.dashboard.marcarAtencaoMenu) return;
      const agora = Date.now();
      if (!forcar && agora - atencaoEm < 5000) return;
      atencaoEm = agora;
      app.dashboard.marcarAtencaoMenu(GC.atencaoPorTela(ctxModulos()));
    }
    // Aplica o jeito que vale agora: classe do modo, menu e, quando trocarCasa, leva à casa nova.
    function aplicarUso(trocarCasa) {
      if (!usoLigado) return;
      // modo-cartoes vale para os dois modos sem mapa (cartões e lista); modo-lista marca a lista.
      const uso = GC.usoAtual();
      const cartoes = uso.modo !== 'mapa';
      corpo.classList.toggle('modo-cartoes', cartoes);
      corpo.classList.toggle('modo-lista', uso.modo === 'lista');
      if (GC.aplicarLeitura) GC.aplicarLeitura(uso);
      marcarGavetaMapa();
      const fechar = $('sobre-fechar');
      if (fechar) {
        // Perfil com casa própria (a assessoria volta às publicações).
        const casa = GC.casaDoPerfil ? GC.casaDoPerfil(GC.perfil) : null;
        const destino = casa === 'comunicacao' ? 'às publicações' : cartoes ? 'ao início' : 'ao mapa';
        fechar.title = `Voltar ${destino} (Esc)`;
        const rot = fechar.querySelector('.sobre-fechar-rotulo');
        if (rot) rot.textContent = `Voltar ${destino}`;
      }
      if (GC.expandir) $('sobre').classList.toggle('expandida', cartoes || GC.expandir.ligado('tela'));
      if (app.dashboard && app.dashboard.remontarMenu) app.dashboard.remontarMenu();
      marcarAtencaoDoMenu(true);
      if (!trocarCasa || !app.rotas) return;
      if (cartoes && tela === 'painel') app.rotas.ir(GC.rotaDeCasa ? GC.rotaDeCasa() : { tela: 'inicio' });
      else if (!cartoes && tela === 'inicio') app.rotas.ir({ tela: 'painel' });
      else if (tela === 'inicio' && telaInicio) telaInicio.mostrar(estadoInicio());
    }
    // O primeiro acesso: grava só quando a pessoa conclui (ou marca que viu, ao pular).
    function abrirBoasVindas() {
      if (!usoLigado || !GC.abrirBoasVindas) return;
      const u = usuarioUso();
      if (!u) return;
      const demo = !GC.loginExigido;
      const retrato = GC.usoPainel.pessoal(u);
      GC.abrirBoasVindas({
        perfil: GC.perfil, usuario: u, uso: GC.usoAtual(u), demo,
        aoConcluir: (v) => {
          GC.usoPainel.salvarPessoal(u, v);
          aplicarUso(true);
          if (GC.mostrarDesfazer) {
            const nome = (u.nome || '').split(' ')[0];
            GC.mostrarDesfazer({ rotulo: demo ? `Escolhas guardadas para ${nome} neste navegador` : 'Pronto: a sua tela foi ajustada', semAtalho: true }, () => { GC.usoPainel.restaurarPessoal(u, retrato); aplicarUso(true); });
          }
        },
        aoPular: () => { GC.usoPainel.salvarPessoal(u, {}, { visto: true }); },
      });
    }

    // ---- Jeito de usar, fase 3: preparar para alguém, padrões e resumo por mensagem ----
    const autorUso = () => usuarioUso();
    // O perfil com que a pessoa abre o painel (o tipo de painel sai do cadastro; o papel próprio vai junto).
    const perfilDeUsuario = (u) => Object.assign(GC.resolverPerfil(u.perfil, u.area), u.papel ? { papel: u.papel } : {});
    function urlComoUsuario(u) {
      const x = new URL(GC.urlDoPerfil(u.perfil, u.area));
      x.searchParams.set('usuario', u.id);
      x.hash = '';
      return x.toString();
    }
    // Usuários → "Preparar o jeito de usar": o mesmo passo a passo, em nome da pessoa (os módulos são os do perfil DELA).
    function prepararUsoDe(u) {
      if (!usoLigado || !GC.podeNoUso('pessoa', u)) return;
      const eu = autorUso();
      const perfil = perfilDeUsuario(u);
      const retrato = GC.usoPainel.pessoal(u);
      GC.abrirBoasVindas({
        perfil, usuario: u, uso: GC.usoPainel.vale(u, { papel: perfil.papel || null }), preparando: true,
        aoConcluir: (v) => {
          GC.usoPainel.salvarPessoal(u, v, { preparadoPor: eu });
          auditar('uso_preparar', { alvo: u.nome, areaAlvo: u.area || null, detalhe: `${(GC.MODOS_USO_NOMES || {})[v.modo] || v.modo} · ${v.modulos.length} módulos` });
          if (GC.mostrarDesfazer) GC.mostrarDesfazer({ rotulo: `Tela de ${(u.nome || '').split(' ')[0]} preparada. "Ver o painel como" mostra como ficou.`, semAtalho: true }, () => GC.usoPainel.restaurarPessoal(u, retrato));
        },
      });
    }
    GC.MODOS_USO_NOMES = { mapa: 'Com o mapa', cartoes: 'Em cartões', lista: 'Só o que fazer hoje' };
    const nomePapelUso = (id) => (GC.papelPorId(id) || { nome: id }).nome;
    const descreverAlvoUso = (nivel, alvo) => (nivel === 'pasta' ? `Pasta: ${nomeSecretaria(alvo)}` : nivel === 'perfil' ? `Perfil: ${nomePapelUso(alvo)}` : 'Padrão de todos');
    const temCampos = (x) => !!x && ['jeito', 'modo', 'modulos', 'letra', 'escala', 'contraste', 'explicar', 'detalhe'].some((k) => k in x);
    function estadoJeito() {
      const u = usuarioUso();
      const alvos = [{ nivel: 'pessoal', nome: 'Só para mim', quem: 'Só você vê.', icone: 'user' }];
      const pastas = GC.data.areas.filter((a) => GC.podeNoUso('pasta', a.id));
      if (pastas.length) alvos.push({ nivel: 'pasta', nome: 'Padrão da pasta', quem: 'Quem é da pasta e não escolheu o próprio jeito.', icone: 'building', rotuloOpcoes: 'Pasta', opcoes: pastas.map((a) => ({ id: a.id, nome: a.secretaria.nome })) });
      if (GC.podeNoUso('perfil')) {
        const papeis = (GC.perfisAcesso ? GC.perfisAcesso.lista() : GC.PERFIS_SISTEMA).filter((p) => p.pagina === 'painel' || (!p.pagina && p.visao !== 'pessoal'));
        alvos.push({ nivel: 'perfil', nome: 'Por perfil de acesso', quem: 'Todos com o perfil escolhido (por exemplo, o diretor de unidade).', icone: 'id-badge-2', rotuloOpcoes: 'Perfil de acesso', opcoes: papeis.map((p) => ({ id: p.id, nome: p.nome })) });
      }
      if (GC.podeNoUso('prefeitura')) alvos.push({ nivel: 'prefeitura', nome: 'Padrão de todos', quem: 'Todos os gestores do painel.', icone: 'users-group' });
      return {
        usuario: u, alvos,
        aparencia: aparenciaDaPessoa(u),
        valor(nivel, alvo) {
          if (nivel !== 'pessoal') return GC.usoPainel.doPadrao(nivel, alvo);
          return Object.assign(GC.usoAtual(u), { guardado: temCampos(GC.usoPainel.pessoal(u)) });
        },
        perfilDoAlvo(nivel, alvo) {
          if (nivel === 'pasta') return GC.resolverPerfil('setor', alvo);
          if (nivel === 'perfil') {
            const papel = GC.papelPorId(alvo);
            const pid = GC.perfilDoPapel(papel) || 'prefeito';
            return Object.assign(GC.resolverPerfil(pid, (areasPerfil && areasPerfil[0]) || GC.data.areas[0].id), { papel: alvo });
          }
          if (nivel === 'prefeitura') return GC.resolverPerfil('prefeito');
          return GC.perfil;
        },
        resumo: GC.usoAtual(u).resumo,
        // Os blocos do Início da visualização em uso (a grade do modo Cartões, js/widgets-inicio.js): a mesma
        // arrumação do Personalizar do Início. Sem grade (perfil sem mapa, portal), null: valem os módulos.
        inicio: () => blocosDoInicioNaVista(),
        previaResumo(canal) {
          const ctx = ctxModulos();
          const escolhidos = GC.modulosEscolhidos(GC.usoAtual(u), GC.perfil, u);
          return GC.mensagemResumoUso({ usuario: u, hoje: GC.itensDeHoje(ctx, escolhidos), canal, agora: GC.agora(), base: `${location.origin}${location.pathname}` });
        },
      };
    }
    // A aparência que a pessoa muda em "Para mim": o tema deste aparelho e o fundo (o nível pessoal, só { palco }).
    // antiga: uma aparência pessoal inteira, de antes; noite: o padrão usa o modelo Noite (sempre escuro).
    function temaGuardado() {
      try { return localStorage.getItem('vd-mapa-tema') === 'escuro' ? 'escuro' : 'claro'; } catch (e) { return document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro'; }
    }
    function aparenciaDaPessoa(u) {
      if (!GC.personalizacao || !u) return { tema: temaGuardado(), palco: true, podeFundo: false };
      const cfg = GC.personalizacao.config();
      const r = cfg.resolver(u);
      const proprio = cfg.doNivel('pessoal', u);
      return {
        tema: temaGuardado(), palco: r.aparencia.palco !== false, noite: r.aparencia.modelo === 'noite',
        podeFundo: GC.podePersonalizar(u, 'pessoal', 'aparencia', cfg.ler()),
        antiga: !!proprio && !(GC.aparenciaSoFundo && GC.aparenciaSoFundo(proprio)) && r.origem === 'pessoal',
      };
    }
    // Tema e fundo de "Para mim". O fundo igual ao do padrão apaga a escolha (volta a seguir o padrão).
    function aplicarAparenciaDaPessoa(u, d) {
      if (d.tema) trocarTemaAparelho(d.tema);
      if (d.palco == null || !GC.personalizacao) return;
      const cfg = GC.personalizacao.config();
      const proprio = cfg.doNivel('pessoal', u);
      const base = GC.normalizarAparencia(cfg.herdado('pessoal', u).aparencia);
      const antiga = proprio && !GC.aparenciaSoFundo(proprio);
      const valor = antiga ? Object.assign({}, GC.normalizarAparencia(proprio), { palco: d.palco }) : d.palco === (base.palco !== false) ? null : { palco: d.palco };
      if (cfg.salvarAparencia('pessoal', u, valor).ok) {
        auditar('aparencia_pessoal', { alvo: d.palco ? 'Fundo que sente a cidade' : 'Fundo fixo' });
        reaplicarMarca();
      }
    }
    // Os blocos do Início que o perfil vê, na ordem da visualização em uso (os desligados ficam fora dos ativos).
    const blocosPermitidos = () => (GC.widgetsDoPerfil ? GC.widgetsDoPerfil(GC.WIDGETS_INICIO.slice()) : GC.WIDGETS_INICIO).filter((id) => GC.WIDGETS_INICIO.includes(id));
    function blocosDoInicioNaVista() {
      if (!GC.WIDGETS_INICIO || !app.widgetsUI || !app.estadoAtual || app.ehCidadao || (GC.perfilSemMapa && GC.perfilSemMapa(GC.perfil))) return null;
      const permitidos = blocosPermitidos();
      const blocos = permitidos.map((id) => (GC.WIDGETS || []).find((w) => w.id === id)).filter(Boolean)
        .map((w) => ({ id: w.id, nome: w.nome, descricao: w.descricao, icone: w.icone, emoji: w.emoji }));
      const ligados = (app.estadoAtual().widgets.ativos || []).filter((id) => permitidos.includes(id));
      const vista = (app.vistas().find((v) => v.id === app.vistaAtual()) || {}).nome || null;
      return { blocos, ligados, vista, crise: !!(app.modoCrise && app.modoCrise.naVista && app.modoCrise.naVista()) };
    }
    // Aplica a ordem e o liga/desliga dos blocos na visualização em uso, pelo mesmo caminho do Personalizar do
    // Início (js/app.js: aplicar os widgets e guardar na visualização; numa pronta, a cópia "Meu Início").
    // Devolve o desfazer (ou null, sem mudança).
    function guardarBlocosInicio(ligados) {
      const cfg = app.estadoAtual().widgets;
      const ativos = GC.arrumarBlocosInicio(cfg.ativos || [], ligados, blocosPermitidos());
      if (ativos.join() === (cfg.ativos || []).join()) return null;
      if (app.widgetsUI && app.widgetsUI.editando()) app.widgetsUI.alternarEdicao(false); // conclui o Personalizar antes
      // Bloco recém-ligado ganha o tamanho de fábrica do Início (como nas visualizações prontas).
      const tamanhos = Object.assign({}, cfg.tamanhos || {});
      ativos.filter((id) => !(cfg.ativos || []).includes(id) && GC.TAMANHOS_INICIO && GC.TAMANHOS_INICIO[id] && !tamanhos[id]).forEach((id) => { tamanhos[id] = GC.TAMANHOS_INICIO[id]; });
      const w = Object.assign({}, cfg, { ativos, tamanhos });
      if (app.guardarWidgets) {
        const r = app.guardarWidgets(w, { noInicio: true, silencioso: true });
        return r && r.desfazer ? r.desfazer : null;
      }
      // Sem o gancho de js/app.js: muda a grade nesta visita (a visualização fica "alterada" até o Personalizar).
      const antes = { ...cfg };
      app.aplicarEstado({ filtros: app.estadoFiltros(), widgets: w });
      return () => app.aplicarEstado({ filtros: app.estadoFiltros(), widgets: antes });
    }
    function agirNoJeito(acao, d) {
      const u = usuarioUso();
      const pessoal = d.nivel === 'pessoal';
      if (acao === 'bloco') {
        // Um bloco da tela de volta no resumido (ou escondido de novo), só para a pessoa; sem auditoria (é pessoal).
        GC.usoPainel.salvarBloco(u, d.tela, d.bloco, d.mostrar);
        if (tela === 'jeito' && telaJeito) telaJeito.atualizar(estadoJeito());
        return;
      }
      if (acao === 'aparencia') {
        // "Usar as da Prefeitura": apaga a aparência pessoal inteira de antes.
        const cfg = GC.personalizacao.config();
        const antes = cfg.retrato();
        if (cfg.salvarAparencia('pessoal', u, null).ok) {
          auditar('aparencia_pessoal', { alvo: 'Volta a seguir o padrão' });
          reaplicarMarca();
          if (GC.mostrarDesfazer) GC.mostrarDesfazer({ rotulo: 'Você voltou às cores da Prefeitura', semAtalho: true }, () => { cfg.restaurar(antes); reaplicarMarca(); if (tela === 'jeito' && telaJeito) telaJeito.atualizar(estadoJeito()); });
        }
        if (tela === 'jeito' && telaJeito) telaJeito.atualizar(estadoJeito());
        return;
      }
      if (acao === 'resumo') {
        const r = GC.usoPainel.salvarResumo(u, d.resumo);
        if (r.ok && GC.avisoDesfazer) GC.avisoDesfazer(d.resumo ? `Resumo do dia por ${GC.CANAIS_RESUMO_USO[d.resumo.canal]} às ${d.resumo.hora} (simulado).` : 'Você não recebe mais o resumo do dia.', true);
      } else if (pessoal) {
        const retrato = GC.usoPainel.pessoal(u);
        const temaAntes = temaGuardado();
        const aparenciaAntes = GC.personalizacao ? GC.personalizacao.config().retrato() : null;
        if (acao === 'salvar' && d.aparencia) aplicarAparenciaDaPessoa(u, d.aparencia);
        // Só os blocos da grade (ou só o tema e o fundo) mudaram: o jeito de usar fica como está.
        if (acao === 'salvar' && !d.soInicio && !d.soAparencia) GC.usoPainel.salvarPessoal(u, d.valor, { visto: false });
        else if (acao !== 'salvar') GC.usoPainel.limparPessoal(u, { manterVisto: true });
        // Os blocos do Início vão para a visualização em uso; o "Desfazer" volta as duas coisas.
        const desfazerVista = acao === 'salvar' && Array.isArray(d.inicio) ? guardarBlocosInicio(d.inicio) : null;
        const rotulo = acao !== 'salvar' ? 'A sua tela voltou ao padrão' : d.soInicio && !d.aparencia ? 'Blocos do Início aplicados' : 'Aplicado só para você';
        if (GC.mostrarDesfazer) GC.mostrarDesfazer({ rotulo, semAtalho: true }, () => {
          if (!d.soInicio && !d.soAparencia) GC.usoPainel.restaurarPessoal(u, retrato);
          if (d.aparencia) {
            if (d.aparencia.tema) trocarTemaAparelho(temaAntes);
            if (aparenciaAntes) { GC.personalizacao.config().restaurar(aparenciaAntes); reaplicarMarca(); }
          }
          if (desfazerVista) desfazerVista();
          aplicarUso(true);
          if (tela === 'jeito' && telaJeito) telaJeito.atualizar(estadoJeito());
        });
      } else {
        if (!GC.podeNoUso(d.nivel, d.alvo)) return;
        const retrato = GC.usoPainel.retrato();
        const r = acao === 'salvar' ? GC.usoPainel.salvarPadrao(d.nivel, d.alvo, d.valor) : GC.usoPainel.limparPadrao(d.nivel, d.alvo);
        if (!r.ok) return;
        const alvoTxt = descreverAlvoUso(d.nivel, d.alvo);
        auditar('uso_padrao', { alvo: alvoTxt, areaAlvo: d.nivel === 'pasta' ? d.alvo : null, detalhe: acao === 'salvar' ? `${GC.MODOS_USO_NOMES[d.valor.modo] || d.valor.modo}${d.valor.modulos ? ` · ${d.valor.modulos.length} módulos` : ''} · letra ${d.valor.letra}` : 'Apagou o padrão' });
        if (GC.mostrarDesfazer) GC.mostrarDesfazer({ rotulo: `${alvoTxt}: ${acao === 'salvar' ? 'aplicado' : 'padrão apagado'}`, semAtalho: true }, () => { GC.usoPainel.restaurar(retrato); aplicarUso(true); if (tela === 'jeito' && telaJeito) telaJeito.atualizar(estadoJeito()); });
      }
      aplicarUso(true);
      if (tela === 'jeito' && telaJeito) telaJeito.atualizar(estadoJeito());
    }
    // Modo resumido das telas (js/resumo-telas.js): o observador esconde os blocos de detalhe da tela à vista.
    const resumoTelas = usoLigado && GC.ligarResumoTelas ? GC.ligarResumoTelas({ telaAtual: () => (tela && TELAS[tela] && tela !== 'painel' ? { id: tela, el: TELAS[tela] } : null) }) : null;
    const telaJeito = usoLigado && GC.criarTelaJeito && TELAS.jeito ? GC.criarTelaJeito(TELAS.jeito, { agir: agirNoJeito, abrirFluxo: () => abrirBoasVindas() }) : null;

    // Sugestão da Maia pelo uso: conta neste navegador quantas vezes cada módulo foi aberto (js/uso.js).
    const contagemUso = usoLigado && GC.criarContagemUso ? GC.criarContagemUso({
      armazenamento: (() => {
        const chave = `gc.uso.contagem.${GC.cidade ? GC.cidade.id : 'media'}.${(usuarioUso() || {}).id || 'demo'}`;
        return { ler() { try { return JSON.parse(localStorage.getItem(chave)); } catch (e) { return null; } }, gravar(x) { try { localStorage.setItem(chave, JSON.stringify(x)); } catch (e) { /* sem armazenamento */ } } };
      })(),
    }) : null;
    function contarUsoDaTela(nomeTela) {
      if (!contagemUso || nomeTela === 'painel' || nomeTela === 'inicio' || nomeTela === 'jeito') return;
      const m = GC.modulosDoPerfil().find((x) => !x.semMenu && x.rota(GC.perfil).tela === nomeTela);
      if (!m) return;
      contagemUso.contar(m.id);
      const u = usuarioUso();
      const uso = GC.usoAtual(u);
      // Só sugere a quem já tem tela inicial (modo sem mapa ou módulos escolhidos): no mapa sem escolha, o menu é o de sempre.
      if (uso.modo === 'mapa' && !Array.isArray(uso.modulos)) return;
      const escolhidos = GC.modulosEscolhidos(uso, GC.perfil, u);
      if (escolhidos.length >= GC.MAX_MODULOS_INICIO) return;
      const s = contagemUso.sugestao(escolhidos, GC.modulosDoPerfil().map((x) => x.id));
      if (!s || !app.chat) return;
      contagemUso.marcarSugerido();
      const mod = GC.moduloPorId(s.id);
      app.chat.ia({
        texto: `Você abriu ${GC.nomeDoModulo(mod)} ${s.vezes} vezes esta semana. Quer pôr na sua tela inicial?`,
        acoes: [{ rotulo: 'Pôr na minha tela', tipo: 'usoModulo', payload: { id: s.id } }, { rotulo: 'Agora não', tipo: 'usoDispensar', payload: { id: s.id } }],
      }, { atrasoMs: 600 });
    }
    // ---- Sinais da Maia (js/ia/sinais.js): as ações do Início, do Resumo do dia, da lista "Hoje" e da conversa ----
    // Passar demanda: o formulário de sempre (GC.htmlFormTarefa numa folha), já preenchido; quem passa é a pessoa
    // (GC.agirNaTarefa confere a permissão, audita e põe o "Desfazer"). Com a demanda aberta, o sinal sai da lista.
    function abrirDemandaSinal(p) {
      if (!GC.htmlFormTarefa || !GC.ligarTarefas || !GC.podeNaTarefa('passar', { area: p.area })) return false;
      const velho = document.getElementById('sinal-demanda');
      if (velho) velho.remove();
      const host = document.createElement('div');
      host.id = 'sinal-demanda';
      host.setAttribute('data-tf-caixa', '');
      const ctx = { tipo: 'sinal', id: p.sinalId, nome: p.nome, area: p.area, prazoSugerido: { em: GC.agora() + p.prazoH * 3600000, rotulo: p.prazoRotulo || 'Sugerido' } };
      host.innerHTML = GC.htmlFormTarefa(ctx, {}, p.texto, { folha: true });
      document.body.appendChild(host);
      GC.ligarTarefas(host, {
        aoConcluir: () => {
          auditar('maia_sinal', { alvo: (GC.tipoSinal(String(p.sinalId).split(':')[0]) || { nome: 'Aviso da Maia' }).nome, areaAlvo: p.area, detalhe: `passou demanda: ${p.sinalId}`.slice(0, 140) });
          if (app.doca) app.doca.esquecerSinais();
          host.remove();
          app.render();
        },
      });
      const form = host.querySelector('.tf-passar');
      const campo = (n) => form.querySelector(`[name="${n}"]`);
      if (p.detalhe && campo('detalhe')) campo('detalhe').value = p.detalhe;
      if (p.bairroId && campo('localBairro')) campo('localBairro').value = p.bairroId;
      if (p.checklistId && campo('roteiro') && [...campo('roteiro').options].some((o) => o.value === p.checklistId)) campo('roteiro').value = p.checklistId;
      if (p.detalhe || p.bairroId) { const extra = form.querySelector('.tf-extra'); if (extra) extra.open = true; }
      form.hidden = false;
      campo('texto').focus({ preventScroll: true });
      return true;
    }
    // A ação de um sinal (ou, sem ação, a primeira que a pessoa pode fazer).
    function agirNoSinal(s, acao) {
      const a = acao || (s && (s.acoes || []).find((x) => GC.acaoSinalPermitida(x)));
      if (!a) { if (s && s.rota) app.rotas.ir(s.rota); return; }
      if (!GC.acaoSinalPermitida(a)) return;
      const p = a.payload || {};
      if (a.tipo === 'passarDemandaSinal') { abrirDemandaSinal(p); return; }
      if (a.tipo === 'abrirPreventivoSinal') {
        auditar('maia_sinal', { alvo: 'Gabinete preventivo', areaAlvo: 'defesa_civil', detalhe: `abriu pelo aviso: ${p.areaId}`.slice(0, 140) });
        abrirPreventivo(p.areaId);
        return;
      }
      if (a.tipo === 'abrirCamada') { noPainel(() => { app.subirAoMapa(); app.abrirCamada(p.camada, p.id); }); return; }
      if (a.tipo === 'focarOcorrencia') { if (store.buscar(p.ocorrenciaId)) noPainel(() => app.detalhar(p.ocorrenciaId)); return; }
      if (a.tipo === 'abrirTela') app.rotas.ir(p.rota);
    }
    GC.agirNoSinal = agirNoSinal;

    // Botões da sugestão (o app.js chama por GC.acaoChatUso). Também as ações dos sinais que chegam pela conversa.
    GC.acaoChatUso = function (tipo, p) {
      if (tipo === 'passarDemandaSinal' && p) { agirNoSinal(null, { tipo, payload: p }); return true; }
      if (tipo === 'abrirPreventivoSinal' && p) { agirNoSinal(null, { tipo, payload: p }); return true; }
      if (!usoLigado || !p) return false;
      const u = usuarioUso();
      if (tipo === 'usoModulo') {
        const escolhidos = GC.modulosEscolhidos(GC.usoAtual(u), GC.perfil, u);
        if (!escolhidos.includes(p.id)) GC.usoPainel.salvarPessoal(u, { modulos: [...escolhidos, p.id].slice(0, GC.MAX_MODULOS_INICIO) }, { visto: false });
        aplicarUso(true);
        if (app.chat) app.chat.ia({ texto: `Pronto: ${GC.nomeDoModulo(GC.moduloPorId(p.id))} está na sua tela inicial e no topo do menu.` }, { atrasoMs: 200 });
        return true;
      }
      if (tipo === 'usoDispensar') {
        if (contagemUso) contagemUso.dispensar(p.id);
        if (app.chat) app.chat.ia({ texto: 'Tudo bem. Não pergunto mais sobre esse por um mês.' }, { atrasoMs: 200 });
        return true;
      }
      return false;
    };
    // Liga o jeito de usar depois que a variável da tela existe (fim deste arquivo).
    function iniciarUso() {
    if (usoLigado) {
      // "Jeito de usar" abre a aba da Personalização (#/jeito); "Ver o primeiro acesso", o passo a passo.
      if ($('btn-jeito')) $('btn-jeito').addEventListener('click', () => app.rotas.ir({ tela: 'jeito' }));
      if ($('btn-boasvindas')) $('btn-boasvindas').addEventListener('click', () => abrirBoasVindas());
      // Tela preparada por outra pessoa: avisa uma vez, ao entrar.
      setTimeout(() => {
        const u = usuarioUso();
        const uso = u ? GC.usoAtual(u) : null;
        if (uso && uso.preparadoPor && !uso.preparoVisto && uso.preparadoPor.usuarioId !== u.id) {
          if (GC.avisoDesfazer) GC.avisoDesfazer(`Sua tela foi preparada por ${uso.preparadoPor.nome}. Para mudar, use "Mudar a minha tela" no Início ou Personalização → Jeito de usar.`, true);
          GC.usoPainel.marcarPreparoVisto(u);
        }
      }, 1200);
      // "Ver o primeiro acesso" é da demonstração (sem login); "Jeito de usar" vale sempre.
      if ($('btn-boasvindas')) $('btn-boasvindas').hidden = !!GC.loginExigido;
      // Outra aba mudou o jeito (ou "Desfazer"): menu e casa acompanham.
      GC.usoPainel.assinar(() => aplicarUso(false));
      aplicarUso(false);
      // Botão "← Início" sobre o mapa, no modo Cartões.
      const voltar = document.createElement('button');
      voltar.type = 'button';
      voltar.id = 'btn-voltar-inicio';
      voltar.className = 'btn-voltar-inicio btn-vidro';
      voltar.innerHTML = '<i class="ti ti-arrow-left" aria-hidden="true"></i> Início';
      voltar.setAttribute('aria-label', 'Voltar ao Início');
      voltar.addEventListener('click', () => app.rotas.ir({ tela: 'inicio' }));
      // Os dois botões de volta moram na fileira de cima do mapa (.sob-topo), no fluxo, antes das pílulas dos
      // filtros: soltos sobre o mapa, eles cobriam a faixa da crise e a pílula "Sem filtro".
      const voltaMapa = document.createElement('div');
      voltaMapa.className = 'mapa-volta';
      voltaMapa.setAttribute('role', 'group');
      voltaMapa.setAttribute('aria-label', 'Voltar ao Início');
      voltaMapa.appendChild(voltar);
      const sobTopo = document.querySelector('.sob-topo');
      if (sobTopo) sobTopo.prepend(voltaMapa); else document.body.appendChild(voltaMapa);
      // Abre sozinho só com login na primeira entrada, ou quando pedido (?boasvindas=1, a caixa da tela de entrada).
      setTimeout(() => {
        const u = usuarioUso();
        if (u && GC.usoPainel.precisaBoasVindas(u, { login: !!GC.loginExigido, forcar: GC.boasVindasPedidas() })) abrirBoasVindas();
      }, 900);
    } else if ($('btn-jeito') || $('btn-boasvindas')) ['btn-jeito', 'btn-boasvindas'].forEach((id) => { if ($(id)) $(id).hidden = true; });
    }
    const estadoAuditoria = () => {
      const eventos = GC.auditoriaDoPerfil(GC.auditoria.todos());
      const ids = new Set(eventos.map((e) => e.usuarioId));
      return {
        eventos,
        usuarios: GC.data.usuarios.filter((u) => ids.has(u.id)),
        areas: areasPerfil ? null : GC.data.areas.map((a) => ({ id: a.id, nome: a.secretaria.nome })),
        setor: areasPerfil ? areasPerfil[0] : null,
        nomeArea: nomeSecretaria,
        abrivel: abrivelNaAuditoria,
        agora: GC.agora(),
      };
    };
    // ---- Parâmetros de prazo (js/tela-prazos.js; registro em js/prazos-parametros.js) ----
    // Só o gestor geral muda (GC.podeMudarParametrosPrazo); a auditoria guarda o que mudou.
    const estadoPrazos = () => {
      const reg = GC.parametrosPrazo;
      return {
        valores: reg ? reg.valores() : JSON.parse(JSON.stringify(GC.PARAMETROS_PRAZO_FABRICA || {})),
        fabrica: GC.PARAMETROS_PRAZO_FABRICA,
        podeMudar: !!reg && GC.podeMudarParametrosPrazo(),
        sobre: reg ? reg.sobre() : null,
        ocorrencias: store.ocorrencias(), // para o "Com estes valores" da barra
      };
    };
    const quemMudaPrazo = () => { const u = GC.usuarioAtual ? GC.usuarioAtual() : null; return u ? u.nome : null; };
    const telaPrazos = GC.criarTelaPrazos ? GC.criarTelaPrazos($('tela-prazos'), {
      aoSalvar: (valores) => {
        const reg = GC.parametrosPrazo;
        if (!reg || !GC.podeMudarParametrosPrazo()) return { ok: false, motivo: 'permissao' };
        // A tela só salva com mudança; o "Desfazer" volta o registro (gc.prazos.<cidade>) como estava.
        return app.comDesfazer(() => {
          const res = reg.salvar(valores, quemMudaPrazo());
          if (res.ok && res.mudancas.length) auditar('prazo_parametros', { alvo: 'Parâmetros de prazo', detalhe: res.mudancas.join('; ') });
          return res.semMudanca ? Object.assign({}, res, { ok: 'sem_mudanca' }) : res;
        }, { rotulo: 'Parâmetros de prazo salvos' });
      },
      aoRestaurar: () => {
        const reg = GC.parametrosPrazo;
        if (!reg || !GC.podeMudarParametrosPrazo()) return { ok: false, motivo: 'permissao' };
        return app.comDesfazer(() => {
          const res = reg.restaurar(quemMudaPrazo());
          if (res.ok) auditar('prazo_parametros', { alvo: 'Parâmetros de prazo', detalhe: `Voltou aos valores de fábrica${res.mudancas.length ? `: ${res.mudancas.join('; ')}` : ''}` });
          return res;
        }, { rotulo: 'Parâmetros de prazo de volta aos de fábrica' });
      },
    }) : null;
    if (GC.parametrosPrazo) GC.parametrosPrazo.assinar(() => { if (tela === 'prazos' && telaPrazos) telaPrazos.atualizar(estadoPrazos()); });

    // ---- Regras de alerta (js/tela-regras.js; registro em js/regras-alerta.js) ----
    // O setor vê as regras da pasta (e as sem secretaria); quem pode mudar decide GC.podeNaRegra.
    const regrasDoPerfil = () => store.regras().filter((r) => !areasPerfil || !r.area || areasPerfil.includes(r.area));
    const estadoRegras = () => ({
      regras: regrasDoPerfil(),
      podeRegra: (acao, r) => GC.podeNaRegra(acao, r),
      setor: areasPerfil ? areasPerfil[0] : null,
      areas: GC.data.areas.map((x) => ({ id: x.id, nome: x.secretaria.nome })),
      tipos: Object.keys(GC.data.regras).map((t) => ({ tipo: t, nome: t.charAt(0).toUpperCase() + t.slice(1), area: GC.areaDoTipo(t) })),
      bairros: GC.data.bairros,
      prazos: GC.data.prazoMin,
      atencao: GC.limitesAtencao(),
      podeLimites: GC.podeNaRegra('limites', { area: '*' }),
    });
    const NOME_SEV = { critica: 'crítica', alta: 'alta', media: 'média' };
    const limitesTexto = (a) => `caso repetido ${a.recorrenteMin}+ (${a.recorrenteGravidades.map((g) => NOME_SEV[g]).join(', ') || 'nenhuma'}) · várias secretarias ${a.conjunta ? 'sim' : 'não'} · laranja a ${a.quasePct}% · avisa antes ${a.antecipar !== false ? 'sim' : 'não'}`;
    const quemEdita = () => { const u = GC.usuarioAtual ? GC.usuarioAtual() : null; return u ? u.nome : null; };
    const telaRegras = GC.criarTelaRegras ? GC.criarTelaRegras($('tela-regras'), {
      estado: estadoRegras,
      aoIr: (r) => app.rotas.ir(r),
      aoRegra: (id, acao, dados) => telaAlertasRegra(id, acao, dados),
      aoSalvar: (id, mudancas) => {
        const reg = store.regrasAlerta;
        const r = reg && reg.buscar(id);
        if (!r || !GC.podeNaRegra('editar', r)) return { ok: false, motivo: 'permissao' };
        // O tipo novo não pode tirar a regra da pasta do setor.
        if (mudancas.tipo && !GC.podeNaRegra('editar', { area: GC.areaDoTipo(mudancas.tipo) })) return { ok: false, motivo: 'permissao' };
        const res = reg.salvar(id, mudancas, quemEdita());
        if (res.ok) {
          const ativou = r.rascunho && !res.regra.rascunho;
          auditar('regra_editada', { alvo: res.regra.nome, areaAlvo: res.regra.area || null, detalhe: [ativou ? 'Rascunho ativado' : '', ...res.mudancas].filter(Boolean).join(' · ') || `Versão ${res.regra.versao}`, ref: { tipo: 'regra', id: res.regra.id } });
        }
        return res;
      },
      aoCriar: (dados) => {
        const reg = store.regrasAlerta;
        if (!reg || !GC.podeNaRegra('criar', { area: GC.areaDoTipo(dados.tipo) || (areasPerfil ? null : '*') })) return { ok: false, motivo: dados.tipo ? 'permissao' : 'tipo' };
        const res = reg.criar(dados, quemEdita());
        if (res.ok) auditar('regra_criada', { alvo: res.regra.nome, areaAlvo: res.regra.area || null, detalhe: `${res.regra.palavras} · ${res.regra.escopo.bairros.length ? `${res.regra.escopo.bairros.length} bairro(s)` : 'cidade inteira'}`, ref: { tipo: 'regra', id: res.regra.id } });
        return res;
      },
      aoSalvarAtencao: (limites) => {
        const reg = store.regrasAlerta;
        if (!reg || !GC.podeNaRegra('limites', { area: '*' })) return { ok: false, motivo: 'permissao' };
        const res = reg.salvarAtencao(limites, quemEdita());
        if (res.ok) auditar('regra_limites', { alvo: 'Pendentes', detalhe: `${limitesTexto(res.antes)} → ${limitesTexto(res.atencao)}` });
        return res;
      },
      aoRestaurarAtencao: () => {
        const reg = store.regrasAlerta;
        if (!reg || !GC.podeNaRegra('limites', { area: '*' })) return { ok: false, motivo: 'permissao' };
        const res = reg.restaurarAtencao();
        if (res.ok) auditar('regra_limites', { alvo: 'Pendentes', detalhe: `Voltou ao padrão: ${limitesTexto(res.atencao)}` });
        return res;
      },
      aoExcluir: (id) => {
        const reg = store.regrasAlerta;
        const r = reg && reg.buscar(id);
        if (!r || !GC.podeNaRegra('excluir', r)) return { ok: false, motivo: 'permissao' };
        const res = reg.excluir(id);
        if (res.ok) auditar('regra_excluida', { alvo: r.nome, areaAlvo: r.area || null, detalhe: r.palavras || r.expressao });
        return res;
      },
    }) : null;

    // ---- Usuários e permissões (js/tela-usuarios.js; regras em js/usuarios.js) ----
    const autor = () => GC.usuarioAtual();
    const rotuloUsuario = (u) => `${u.nome} (${u.email})`;
    const nomePapel = (u) => (GC.papelDoUsuario(u) || { nome: u.perfil }).nome;
    // perfil, papel e nível mudam juntos: tudo vira "perfil" (uma vez) no detalhe da auditoria.
    const NOME_CAMPO = { nome: 'nome', cargo: 'cargo', perfil: 'perfil', papel: 'perfil', nivel: 'perfil', area: 'secretaria' };
    // Toda ação de cadastro vai para a auditoria e a tela se redesenha com a lista nova.
    const cadastrar = (acao, r, detalhe) => {
      if (r.ok) {
        auditar(acao, { alvo: rotuloUsuario(r.usuario), areaAlvo: r.usuario.area, detalhe: typeof detalhe === 'function' ? detalhe(r) : detalhe || '' });
        if (tela === 'usuarios') telaUsuarios.atualizar(estadoUsuarios(app.rotas.atual()));
      }
      return r;
    };
    // Perfis de acesso (js/tela-perfis.js; registro em js/perfis-acesso.js): criar, editar e excluir vão para a auditoria.
    const usoDoPerfil = () => {
      const m = {};
      GC.data.usuarios.forEach((u) => { const x = GC.papelDoUsuario(u); if (x) m[x.id] = (m[x.id] || 0) + 1; });
      return m;
    };
    const NOME_CAMPO_PERFIL = { nome: 'nome', descricao: 'descrição', visao: 'visão', permissoes: 'permissões', travas: 'só o modo resumido' };
    const noPerfil = (acao, r, detalhe) => {
      if (r.ok) {
        if (acao) auditar(acao, { alvo: r.perfil.nome, detalhe });
        if (tela === 'usuarios') telaUsuarios.atualizar(estadoUsuarios(app.rotas.atual()));
      }
      return r;
    };
    // Outra aba criou ou mudou um perfil: a tela aberta acompanha.
    window.addEventListener('storage', (e) => { if (e.key === 'vd-perfis' && tela === 'usuarios' && telaUsuarios) telaUsuarios.atualizar(estadoUsuarios(app.rotas.atual())); });
    const telaUsuarios = GC.criarTelaUsuarios ? GC.criarTelaUsuarios($('tela-usuarios'), {
      aoAba: (aba) => app.rotas.ir({ tela: 'usuarios', aba }),
      aoCriar: (d) => cadastrar('usuario_criar', GC.cadastro.criar(d, autor()), (r) => `${nomePapel(r.usuario)}${r.usuario.area ? ` · ${nomeSecretaria(r.usuario.area)}` : ''}`),
      aoEditar: (id, d) => {
        const r = GC.cadastro.editar(id, d, autor());
        if (r.ok && !r.mudou.length) return r;
        return cadastrar('usuario_editar', r, (x) => `Mudou: ${[...new Set(x.mudou.map((k) => NOME_CAMPO[k] || k))].join(', ')}${x.mudou.some((k) => ['perfil', 'papel', 'nivel'].includes(k)) ? ` · agora ${nomePapel(x.usuario)}` : ''}`);
      },
      perfis: {
        aoIr: (r) => app.rotas.ir({ tela: 'usuarios', aba: 'perfis', perfil: r.perfil || null, base: r.base || null }),
        aoCriar: (d) => noPerfil('perfil_criar', GC.perfisAcesso.criar(d, autor()), `A partir de ${(GC.papelPorId(d.base) || { nome: '—' }).nome} · ${Object.keys(GC.normalizarPermissoes(d.visao, d.permissoes)).length} permissões`),
        aoEditar: (id, d) => {
          const r = GC.perfisAcesso.editar(id, d, autor(), usoDoPerfil()[id] || 0);
          return noPerfil(r.ok && r.mudou.length ? 'perfil_editar' : null, r, r.ok ? `Mudou: ${r.mudou.map((k) => NOME_CAMPO_PERFIL[k] || k).join(', ')}` : '');
        },
        aoExcluir: (id) => noPerfil('perfil_excluir', GC.perfisAcesso.excluir(id, autor(), usoDoPerfil()[id] || 0), ''),
        aoRestaurar: (id) => {
          const r = GC.perfisAcesso.restaurar(id, autor());
          return noPerfil(r.ok && r.mudou.length ? 'perfil_restaurar' : null, r, 'Nome, descrição e permissões de fábrica');
        },
      },
      aoDesativar: (id) => cadastrar('usuario_desativar', GC.cadastro.desativar(id, autor())),
      aoReativar: (id) => cadastrar('usuario_reativar', GC.cadastro.reativar(id, autor())),
      aoReenviar: (id) => cadastrar('usuario_reenviar', GC.cadastro.reenviarAcesso(id, autor()), 'Senha provisória nova'),
      // Jeito de usar: preparar a tela de alguém (js/uso.js, GC.podeNoUso) e ver o painel como a pessoa.
      podePrepararUso: (u) => usoLigado && GC.podeNoUso('pessoa', u),
      aoPrepararUso: (u) => prepararUsoDe(u),
      urlComo: (u) => urlComoUsuario(u),
    }) : null;
    // Último acesso de cada pessoa: a entrada mais recente na auditoria (o histórico simulado conta).
    const ultimosAcessos = () => {
      const m = {};
      GC.auditoria.todos().forEach((e) => { if (e.acao === 'entrar' && e.usuarioId && !m[e.usuarioId]) m[e.usuarioId] = e.t; });
      return m;
    };
    // rota: a de #/usuarios (aba, e na aba de perfis o perfil aberto e a base do novo).
    const estadoUsuarios = (rota) => {
      const r = rota && typeof rota === 'object' ? rota : { aba: rota };
      const aba = r.aba;
      const a = autor();
      const podePerfis = GC.perfisAcesso.podeGerir(a);
      const visiveis = GC.cadastro.visiveis(a);
      return {
        aba: aba === 'perfis' ? 'perfis' : 'pessoas',
        autor: a,
        usuarios: visiveis,
        areas: GC.data.areas.map((x) => ({ id: x.id, nome: x.secretaria.nome })),
        setor: areasPerfil ? areasPerfil[0] : null,
        nomeArea: nomeSecretaria,
        ultimoAcesso: ultimosAcessos(),
        // Perfis de acesso: todos que abrem Usuários veem; só quem tem 'perfis.gerir' muda.
        perfis: { rota: { perfil: r.perfil || null, base: r.base || null }, podeGerir: podePerfis, emUso: usoDoPerfil() },
      };
    };

    // ---- Acesso restrito e Página não encontrada (js/tela-aviso.js) ----
    const telaAviso = GC.criarTelaAviso ? GC.criarTelaAviso($('tela-aviso'), {
      aoIr: (r) => app.rotas.ir(r),
      aoBuscar: () => noPainel(() => { const b = $('btn-busca'); if (b) b.click(); }),
    }) : null;
    let ultimoNegado = null; // a mesma tentativa (re)desenhada não vira dois eventos na auditoria

    // Evento novo (ação aqui ou em outra parte do painel): a tela aberta acompanha.
    if (GC.auditoria) GC.auditoria.aoRegistrar(() => {
      if (tela === 'auditoria' && telaAuditoria) telaAuditoria.atualizar(estadoAuditoria());
      if (tela === 'conta' && telaConta) telaConta.atualizar(estadoConta());
    });
    const telaDados = GC.criarTelaDados($('tela-dados'), {
      aoAbrirTabela: (id) => app.rotas.ir({ tela: 'dados', tabela: id }),
      base: () => store,
    });
    const estadoDados = () => ({ resumo: GC.resumoDados(store), tabelas: GC.tabelasDados(store) });
    // Os números do topo são contados pela própria tela na lista da pasta (perfil) e no recorte dela.
    // O balanço de 30 dias (tempo médio, total de resolvidas) vem da store, no mesmo recorte.
    // Última visita à Central, por cidade e pessoa (localStorage). null = nunca veio (sem novidades para mostrar).
    let visitaCentral = null;
    const chaveVisita = () => { const u = GC.usuarioAtual ? GC.usuarioAtual() : null; return `gc.visitaCentral.${GC.cidade ? GC.cidade.id : 'media'}.${u ? u.id : 'demo'}`; };
    const lerVisita = () => { try { const v = Number(window.localStorage.getItem(chaveVisita())); return v > 0 ? v : null; } catch (e) { return null; } };
    const gravarVisita = (t) => { try { window.localStorage.setItem(chaveVisita(), String(t)); } catch (e) { /* sem armazenamento */ } };
    const estadoAlertas = () => ({
      ocorrencias: store.todas().filter(daPasta),
      historico: (GC.data.resolvidasRecentes || []).filter(daPasta),
      // Pastas do perfil (null = todas): recorta os casos recorrentes, que vêm do histórico da cidade.
      areas: areasPerfil || null,
      regras: store.regras().filter((r) => !areasPerfil || !r.area || areasPerfil.includes(r.area)),
      desempenho: (areas, bairros) => store.desempenho(bairros, areas || areasPerfil),
      // Os Filtros do mapa (o setor já está recortado na pasta: a secretaria não entra no filtro).
      filtros: areasPerfil ? Object.assign(app.estadoFiltros(), { areas: [] }) : app.estadoFiltros(),
      // Última visita à Central (antes desta): o que é novo ou mudou desde então aparece separado.
      visita: visitaCentral,
      // Modo de crise (js/modo-crise.js): o chip "Da crise" e o selo nas linhas.
      modoCrise: app.modoCrise ? app.modoCrise.modo() : null,
    });
    const telaRelatorios = GC.criarTelaRelatorios($('tela-relatorios'), {
      aoMudar: (r) => app.rotas.ir(r),
      // Itens do relatório levam ao que citam: a ocorrência (no mapa) ou a página da secretaria.
      aoAbrir: (l) => {
        if (l.tipo === 'ocorrencia') noPainel(() => app.detalhar(l.id));
        else if (l.tipo === 'secretaria') app.rotas.ir({ tela: 'secretaria', area: l.id });
      },
    });
    const relatorioDe = (r) => GC.montarRelatorio(store, r);
    // Cruzamento de dados (js/tela-cruzamento.js): o recorte do perfil vai junto (o setor só vê o que é da pasta).
    const ctxCruzamento = () => ({ ocorrencias: store.ocorrencias(), areas: areasPerfil });
    const telaCruzamento = GC.criarTelaCruzamento && TELAS.cruzamento ? GC.criarTelaCruzamento(TELAS.cruzamento, {
      aoIr: (r) => app.rotas.ir(r),
      // Recebe a camada pronta: os bairros pelo grupo (GC.cruzamento.mapa) ou um bairro só em destaque.
      aoVerNoMapa: (camada) => noPainel(() => { app.subirAoMapa(); app.mapa.mostrarCamada(camada); }),
      aoBaixar: (conteudo, nome) => GC.baixarArquivo(conteudo, nome, 'text/csv;charset=utf-8'),
    }) : null;
    // Calendário sazonal (js/tela-sazonal.js): a camada liga pelo próprio interruptor do painel Camadas.
    // Linha do tempo (js/tela-tempo.js): o recorte do perfil vai junto (o setor vê a curva, o mapa e a comparação
    // da pasta). "Ver no mapa neste instante" abre o mapa em tela cheia com a linha do tempo do mapa no mesmo instante.
    const telaTempo = GC.criarTelaTempo && TELAS.tempo && GC.tempoCidade ? GC.criarTelaTempo(TELAS.tempo, {
      ocorrencias: () => store.todas(),
      noRecorte: (o) => !areasPerfil || daPasta(o),
      areas: areasPerfil,
      agenda: () => agendaDoInicio(GC.agora()) || [],
      irMapa: GC.perfilSemMapa && GC.perfilSemMapa(GC.perfil) ? null
        : (t) => abrirMapa({ depois: () => { if (app.linhaTempo && app.linhaTempo.irParaInstante) app.linhaTempo.irParaInstante(t); } }),
      ir: (r) => app.rotas.ir(r),
      podeVoz: () => !!(GC.falaMaia && GC.falaMaia.suportada) && (!GC.pode || GC.pode('maia.voz', null)),
    }) : null;
    const telaSazonal = GC.criarTelaSazonal && TELAS.sazonal ? GC.criarTelaSazonal(TELAS.sazonal, {
      aoIr: (r) => app.rotas.ir(r),
      aoVerCamada: (nome) => {
        const t = $(`toggle-${nome}`);
        if (!t || (app.podeCamada && !app.podeCamada(`toggle-${nome}`))) return;
        if (!t.checked) { t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }
        noPainel(() => { app.subirAoMapa(); app.mapa.visaoGeral(); });
      },
    }) : null;
    // Configuração do calendário sazonal (#/sazonal/config; registro em js/sazonal-registro.js), no mesmo painel.
    // Só o gestor geral muda (sazonal.editar); cada mudança vai à auditoria e vira um "Desfazer".
    const registroSazonal = () => GC.registroSazonal;
    const nomeTemporada = (id) => ((registroSazonal().buscar(id) || {}).nome || id);
    function naTemporada(acao, fazer, alvo) {
      if (!GC.pode('sazonal.editar', null)) return { ok: false, motivo: 'sem_permissao' };
      return app.comDesfazer(() => {
        const r = fazer();
        if (r && r.ok) auditar(acao, { alvo: (r.temporada && r.temporada.nome) || alvo });
        return r;
      }, { rotulo: `${((GC.ACOES_AUDITORIA || {})[acao] || { nome: 'Mudou o calendário sazonal' }).nome}: ${alvo}` });
    }
    const telaSazonalConfig = GC.criarTelaSazonalConfig && TELAS.sazonal ? GC.criarTelaSazonalConfig(TELAS.sazonal, {
      ir: (r) => app.rotas.ir(r),
      aoSalvar: (id, dados) => naTemporada('sazonal_salvar', () => registroSazonal().salvar(id, dados), nomeTemporada(id)),
      aoCriar: (base, dados) => naTemporada('sazonal_criar', () => registroSazonal().criar(base, dados), dados.nome),
      aoExcluir: (id) => naTemporada('sazonal_excluir', () => registroSazonal().excluir(id), nomeTemporada(id)),
      aoRestaurar: (id) => naTemporada('sazonal_restaurar', () => registroSazonal().restaurar(id), nomeTemporada(id)),
    }) : null;
    // Outra aba mudou o calendário (o registro já releu sozinho): a tela aberta se redesenha.
    window.addEventListener('storage', (e) => {
      if (e.key !== GC.CHAVE_SAZONAL || tela !== 'sazonal') return;
      const r = app.rotas.atual();
      // A lista se redesenha; o editor aberto só avisa se a temporada mudou ou saiu (o texto digitado fica).
      if (r.config && telaSazonalConfig) telaSazonalConfig.atualizar(r); else if (telaSazonal) telaSazonal.atualizar();
    });
    // ---- Tarefas (js/tarefas.js, js/tarefas-ui.js, tela #/tarefas em js/tela-tarefas.js) ----
    // Passar, começar, concluir, cobrar, responder, mudar o prazo e cancelar. Quem pode: GC.podeNaTarefa; cada ação
    // vai à auditoria (tarefa_*) e vira um "Desfazer". Tarefa ligada a um gabinete entra na lista dele (js/crise.js).
    const AUDITORIA_TAREFA = { passar: 'tarefa_passar', iniciar: 'tarefa_iniciar', concluir: 'tarefa_concluir', cobrar: 'tarefa_cobrar', responder: 'tarefa_responder', remarcar: 'tarefa_remarcar', cancelar: 'tarefa_cancelar', esclarecer: 'tarefa_esclarecer', pedir_atualizacao: 'tarefa_pedir_atualizacao' };
    const contextoTexto = (c) => (c.tipo === 'avulsa' ? 'avulsa' : `${GC.CONTEXTOS_TAREFA[c.tipo].nome}: ${c.nome}`);
    function quemFaz() {
      const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
      return { id: u ? u.id : null, nome: u ? u.nome : (GC.visaoDe(GC.perfil) === 'pasta' ? 'Secretaria' : 'Prefeito(a)'), area: (GC.perfil && GC.perfil.area) || null };
    }
    function depoisDaTarefa(t) {
      // O detalhe aberto do alerta e a tela do calendário mostram o bloco de tarefas: redesenham na hora.
      const oid = t && t.contexto && t.contexto.tipo === 'alerta' ? t.contexto.id : null;
      if (oid && app.gaveta && app.gaveta.abertaId() === oid && store.buscar(oid)) app.gaveta.atualizar(store.buscar(oid), true);
      if (tela === 'sazonal' && telaSazonal && !app.rotas.atual().config) telaSazonal.atualizar();
      if (tela === 'tarefas' && telaTarefas) telaTarefas.mostrar(app.rotas.atual());
    }
    function agirNaTarefa(acao, id, dados = {}) {
      const reg = GC.tarefas;
      if (!reg || !AUDITORIA_TAREFA[acao]) return { ok: false, motivo: 'estado' };
      const quem = quemFaz();
      if (acao === 'passar') {
        const ctx = dados.contexto || { tipo: 'avulsa' };
        if (!GC.podeNaTarefa('passar', { area: dados.area })) return { ok: false, motivo: 'permissao' };
        if (ctx.tipo === 'gabinete') {
          if (!GC.podeNaCrise('gerir')) return { ok: false, motivo: 'permissao' };
          const g = gabinetes.buscar(ctx.id);
          if (!g || g.encerradoEm) return { ok: false, motivo: 'gabinete' };
          const texto = String(dados.texto || '').trim();
          const prazoMin = Math.round((Number(dados.prazoEm) - GC.agora()) / 60000);
          if (!texto) return { ok: false, motivo: 'texto' };
          if (!(prazoMin >= GC.LIMITES_TAREFA.prazoMinMin - 1)) return { ok: false, motivo: 'prazo' };
          const r = app.comDesfazer(() => {
            const t = gabinetes.adicionarTarefa(ctx.id, { area: dados.area, texto, prazoMin });
            if (!t) return { ok: false, motivo: 'texto' };
            auditar('crise_tarefa', { alvo: t.texto, areaAlvo: t.area, detalhe: tituloGabinete(ctx.id), ref: { tipo: 'gabinete', id: ctx.id } });
            atualizarCrise();
            return { ok: true, tarefaGabinete: t };
          }, { rotulo: `Passou demanda ao gabinete: ${texto}` });
          if (r && r.ok) depoisDaTarefa(null);
          return r;
        }
        const r = app.comDesfazer(() => {
          const x = reg.passar(dados, quem);
          if (x.ok) auditar('tarefa_passar', { alvo: x.tarefa.texto, areaAlvo: x.tarefa.area, detalhe: `${nomeSecretaria(x.tarefa.area)} · ${contextoTexto(x.tarefa.contexto)}`, ref: { tipo: 'tarefa', id: x.tarefa.id } });
          return x;
        }, { rotulo: `${GC.ACOES_AUDITORIA.tarefa_passar.nome}: ${String(dados.texto || '').trim()}` });
        if (r && r.ok) depoisDaTarefa(r.tarefa);
        return r;
      }
      const t = reg.buscar(id);
      if (!t) return { ok: false, motivo: 'nao_encontrada' };
      if (!GC.podeNaTarefa(acao, t)) return { ok: false, motivo: 'permissao' };
      const r = app.comDesfazer(() => {
        let x;
        if (acao === 'iniciar') x = reg.iniciar(id, quem);
        else if (acao === 'concluir') x = reg.concluir(id, dados.texto, quem);
        else if (acao === 'cobrar') x = reg.cobrar(id, quem);
        else if (acao === 'responder') x = reg.responder(id, dados.texto, quem);
        else if (acao === 'remarcar') x = reg.remarcar(id, dados.prazoEm, dados.texto, quem);
        else if (acao === 'esclarecer') x = reg.esclarecer(id, dados.texto, quem);
        else if (acao === 'pedir_atualizacao') x = reg.pedirAtualizacao(id, quem);
        else x = reg.cancelar(id, dados.texto, quem);
        if (x.ok) auditar(AUDITORIA_TAREFA[acao], { alvo: t.texto, areaAlvo: t.area, detalhe: [contextoTexto(t.contexto), dados.texto].filter(Boolean).join(' · '), ref: { tipo: 'tarefa', id: t.id } });
        return x;
      }, { rotulo: `${GC.ACOES_AUDITORIA[AUDITORIA_TAREFA[acao]].nome}: ${t.texto}` });
      if (r && r.ok) depoisDaTarefa(r.tarefa || t);
      return r;
    }
    GC.agirNaTarefa = agirNaTarefa;
    // O chip do contexto: a temporada abre no calendário, o alerta no detalhe, o gabinete na sala.
    GC.irParaContextoTarefa = function (tipo, id) {
      if (tipo === 'temporada') { app.rotas.ir({ tela: 'sazonal' }); if (telaSazonal) telaSazonal.selecionar(id); return; }
      if (tipo === 'alerta') { if (store.buscar(id)) noPainel(() => app.detalhar(id)); return; }
      if (tipo === 'gabinete') app.rotas.ir({ tela: 'crise', id });
      if (tipo === 'fonte') app.rotas.ir({ tela: 'fontes', id });
      if (tipo === 'sinal') app.rotas.ir(GC.rotaDeCasa ? GC.rotaDeCasa() : { tela: 'inicio' }); // o aviso mora no Início
    };
    const telaTarefas = GC.criarTelaTarefas && TELAS.tarefas ? GC.criarTelaTarefas(TELAS.tarefas, {
      ir: (r) => app.rotas.ir(r),
      dados: () => ({
        gabinetes,
        alertas: store.ocorrencias().filter((o) => o.status !== 'resolvida').map((o) => ({ id: o.id, nome: `${o.titulo} · ${(GC.data.bairros.find((b) => b.id === o.bairroId) || { nome: '' }).nome}`, area: o.area })),
      }),
    }) : null;
    // Comunicação (js/comunicacao.js, tela #/comunicacao em js/tela-comunicacao.js): as ações (GC.agirNaComunicacao,
    // com GC.podeNaComunicacao, auditoria comunicacao_* e "Desfazer") moram na própria tela.
    const telaComunicacao = GC.criarTelaComunicacao && TELAS.comunicacao ? GC.criarTelaComunicacao(TELAS.comunicacao, {
      ir: (r) => app.rotas.ir(r),
      rota: () => app.rotas.atual(),
      aberta: () => tela === 'comunicacao',
      comDesfazer: (fn, opcoes) => app.comDesfazer(fn, opcoes),
      store,
      gabinetes: () => gabinetes.ativos(), // pauta de crise (fase 2)
    }) : null;
    if (GC.tarefas) {
      // Outra aba mudou as tarefas: relê e o painel acompanha (bloco do alerta, caixa, tela).
      window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_TAREFAS) GC.tarefas.recarregar(); });
      GC.tarefas.assinar((ev) => { if (ev.tipo === 'recarga') { app.render(); depoisDaTarefa(null); } });
    }
    // Agenda de entregas (js/tela-entregas.js): "Ver no mapa" liga a camada de obras e abre o pino.
    // Confirmar e remarcar (secretaria) e inauguração (prefeito) vão ao registro js/entregas-registro.js, com a
    // permissão (GC.pode 'entrega.*') e a auditoria entrega_*. A remarcação muda a data da obra: o painel redesenha.
    const PERMISSAO_ENTREGA = { confirmar: 'entrega.confirmar', remarcar: 'entrega.remarcar', inaugurar: 'entrega.inaugurar', desmarcar: 'entrega.inaugurar' };
    const podeNaEntrega = (acao, e) => !!(e && PERMISSAO_ENTREGA[acao] && GC.pode(PERMISSAO_ENTREGA[acao], { area: e.area }));
    function agirNaEntrega(acao, id, d = {}) {
      const reg = GC.registroEntregas;
      const e = reg && GC.entregas ? GC.entregas.lista().find((x) => x.id === id) : null;
      if (!e || !podeNaEntrega(acao, e)) return { ok: false, motivo: 'permissao' };
      const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
      const quem = { quem: u ? u.id : null, quemNome: u ? u.nome : '' };
      const r = reg[acao](id, Object.assign({}, d, quem));
      if (r.ok) {
        const data = (iso) => iso.split('-').reverse().join('/');
        const detalhe = acao === 'remarcar' ? `de ${data(r.evento.de)} para ${data(r.evento.data)} · ${GC.MOTIVOS_REMARCAR[r.evento.motivo]}${r.evento.texto ? ` (${r.evento.texto})` : ''}`
          : acao === 'confirmar' ? `data ${data(r.evento.data)}`
            : acao === 'inaugurar' ? `${data(r.evento.dia)} às ${r.evento.hora} · ${r.evento.local}` : '';
        auditar(`entrega_${acao}`, { alvo: e.titulo, areaAlvo: e.area, detalhe });
      }
      return r;
    }
    const telaEntregas = GC.criarTelaEntregas && TELAS.entregas ? GC.criarTelaEntregas(TELAS.entregas, {
      aoIr: (r) => app.rotas.ir(r),
      aoVerObra: (id) => noPainel(() => { app.subirAoMapa(); app.abrirCamada('obras', id); }),
      pode: podeNaEntrega,
      aoAgir: agirNaEntrega,
      // Alerta aberto da obra (regra medida "entrega em risco", fonte obra_entrega): cobrar e acompanhar ficam
      // na Central; a agenda só aponta para ele.
      alertaDe: (e) => {
        if (!e || !e.origem.obra) return null;
        const fim = `|${e.origem.obra}`;
        return store.ocorrencias().find((o) => o.status !== 'resolvida' && o.alvoMedido && o.alvoMedido.endsWith(fim)) || null;
      },
      aoAbrirAlerta: (id) => noPainel(() => app.detalhar(id)),
      // Previsão da Maia: a data provável da obra pela velocidade (sinal obra_data_real), da mesma lista do Início
      // (recorte do perfil e dispensas).
      sinaisMaia: () => (app.doca && app.doca.sinais ? app.doca.sinais() : []).filter((s) => s.tipo === 'obra_data_real'),
      // Atalho do relatório com o recorte da agenda. O setor só abre o relatório da própria pasta (js/perfil.js),
      // que já tem a seção de entregas; a cidade abre o relatório de entregas (bairro como alvo, pasta como recorte).
      aoRelatorio: ({ pasta, bairro }) => app.rotas.ir(areasPerfil
        ? { tela: 'relatorios', tipo: 'secretaria', alvo: areasPerfil[0], periodo: '90' }
        : { tela: 'relatorios', tipo: 'entregas', alvo: bairro || '-', periodo: '90', secretarias: pasta ? [pasta] : [] }),
    }) : null;
    // Contratos e orçamento (js/tela-contratos.js, js/tela-orcamento.js). "Ver no mapa" do contrato de obra liga a
    // camada de obras e abre o pino. As ações (agirNoContrato, agirNoOrcamento: permissão, confirmação, "Desfazer" e
    // auditoria) moram em js/financas-acoes.js; aqui só se liga e se redesenha.
    const atualizarFinancas = () => { if (tela === 'contratos' && telaContratos) telaContratos.atualizar(); if (tela === 'orcamento' && telaOrcamento) telaOrcamento.atualizar(); };
    const financas = GC.criarAcoesFinancas ? GC.criarAcoesFinancas(app, { auditar, depois: () => { app.render(); atualizarFinancas(); } }) : null;
    const telaContratos = GC.criarTelaContratos && TELAS.contratos ? GC.criarTelaContratos(TELAS.contratos, {
      aoIr: (r) => app.rotas.ir(r),
      aoVerObra: (id) => noPainel(() => { app.subirAoMapa(); app.abrirCamada('obras', id); }),
      pode: (acao, c) => GC.podeNoContrato(acao, c),
      aoAgir: (acao, id, d) => (financas ? financas.agirNoContrato(acao, id, d) : { ok: false, motivo: 'permissao' }),
    }) : null;
    const telaOrcamento = GC.criarTelaOrcamento && TELAS.orcamento ? GC.criarTelaOrcamento(TELAS.orcamento, {
      aoIr: (r) => app.rotas.ir(r),
      pode: (acao, r) => GC.podeNoOrcamento(acao, r),
      aoAgir: (acao, id, d) => (financas ? financas.agirNoOrcamento(acao, id, d) : { ok: false, motivo: 'permissao' }),
      // Despesa de exercícios anteriores (js/dea-registro.js) e as ordens com custo (js/tarefas.js), spec 2026-12-01.
      podeDea: (acao, p) => GC.podeNaDEA(acao, p),
      aoAgirDea: (acao, id, d) => (financas ? financas.agirNaDea(acao, id, d) : { ok: false, motivo: 'permissao' }),
      aoAgirOrdem: (acao, id) => (financas ? financas.agirNaOrdem(acao, id) : { ok: false, motivo: 'permissao' }),
    }) : null;
    [[GC.CHAVE_CONTRATOS, GC.registroContratos], [GC.CHAVE_ORCAMENTO, GC.registroOrcamento], [GC.CHAVE_DEA, GC.registroDEA]].forEach(([chave, reg]) => {
      if (!reg) return;
      window.addEventListener('storage', (e) => { if (e.key === chave) reg.recarregar(); });
      reg.ouvir(() => { app.render(); atualizarFinancas(); });
    });
    // Plano de governo (js/tela-metas.js + js/metas-governo.js). Quem pode o quê: GC.podeNaMetaGoverno (js/perfil.js).
    function agirNaMetaGoverno(acao, d = {}) {
      const mg = GC.metasGoverno;
      if (!mg) return { ok: false, motivo: 'permissao' };
      // Eixos do plano (js/eixos-governo.js): só quem edita o plano da cidade inteira; com "Desfazer".
      if (acao === 'eixos' || acao === 'eixos_restaurar') {
        const eg = GC.eixosGoverno;
        if (!eg || !(GC.data.areas || []).every((a) => GC.podeNaMetaGoverno('editar', a.id))) return { ok: false, motivo: 'permissao' };
        const rotulo = acao === 'eixos' ? 'Eixos do plano salvos' : 'Eixos de fábrica de volta';
        const r = app.comDesfazer(() => (acao === 'eixos' ? eg.salvarTodos(d.eixos) : eg.restaurar()), { rotulo });
        if (r.ok) {
          const m = r.mudou || {};
          const partes = acao === 'eixos_restaurar' ? ['voltou aos de fábrica']
            : [['criados', 'criou'], ['alterados', 'mudou'], ['removidos', 'retirou']].filter(([k]) => (m[k] || []).length).map(([k, v]) => `${v} ${m[k].join(', ')}`);
          auditar('meta_governo_eixos', { alvo: 'Eixos do plano de governo', detalhe: partes.join('; ') });
        }
        return r;
      }
      const meta = d.id ? mg.buscar(d.id) : null;
      const area = meta ? meta.area : d.area;
      if (!GC.podeNaMetaGoverno(acao === 'informar' ? 'informar' : 'editar', area)) return { ok: false, motivo: 'permissao' };
      const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
      const quem = u ? u.nome : '';
      let r;
      if (acao === 'criar') r = mg.criar({ area: d.area, titulo: d.titulo, prazoMes: d.prazoMes, vinculo: d.vinculo }, quem);
      else if (acao === 'editar') r = mg.editar(d.id, { titulo: d.titulo, prazoMes: d.prazoMes, vinculo: d.vinculo }, quem);
      else if (acao === 'remover') r = mg.remover(d.id, quem);
      else if (acao === 'restaurar') r = mg.restaurar(d.id);
      else if (acao === 'informar') r = mg.informar(d.id, { progressoPct: d.progressoPct, nota: d.nota }, quem);
      else return { ok: false, motivo: 'permissao' };
      if (r.ok) {
        const titulo = meta ? meta.titulo : d.titulo;
        const detalhe = acao === 'informar' ? `${r.informe.progressoPct}%: ${r.informe.nota}` : acao === 'editar' ? Object.keys(r.mudanca).join(', ') : acao === 'criar' ? `prazo ${d.prazoMes}` : '';
        auditar(`meta_governo_${acao}`, { alvo: titulo, areaAlvo: area, detalhe });
      }
      return r;
    }
    const telaMetas = GC.criarTelaMetas && TELAS.metas ? GC.criarTelaMetas(TELAS.metas, {
      aoIr: (r) => app.rotas.ir(r),
      aoAgir: agirNaMetaGoverno,
      pode: (acao, area) => GC.podeNaMetaGoverno(acao, area),
    }) : null;
    if (GC.metasGoverno) {
      if (GC.CHAVE_METAS_GOVERNO) window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_METAS_GOVERNO) GC.metasGoverno.recarregar(); });
      GC.metasGoverno.assinar(() => { app.render(); if (telaMetas && tela === 'metas') telaMetas.atualizar(); });
      // Eixos mudados (aqui, em outra aba ou pelo "Desfazer"): a tela redesenha os cartões e a vista.
      if (GC.eixosGoverno) GC.eixosGoverno.assinar(() => { if (telaMetas && tela === 'metas') telaMetas.atualizar(); });
      // Entrega remarcada ou entregue muda o progresso das metas ligadas a ela (antes de o painel redesenhar).
      if (GC.registroEntregas) GC.registroEntregas.ouvir(() => GC.metasGoverno.alinhar());
    }
    if (GC.pactos) GC.pactos.assinar(() => { if (telaMetas && tela === 'metas') telaMetas.atualizar(); });
    // Qualquer mudança no registro (nesta aba ou em outra) muda datas e situações: redesenha o painel e a agenda.
    if (GC.registroEntregas) GC.registroEntregas.ouvir(() => { app.render(); if (telaEntregas && tela === 'entregas') telaEntregas.atualizar(); });
    // Metas pactuadas, plano de ação e notas da reunião. Quem pode o quê: GC.podePactuar (js/perfil.js).
    const PERMISSAO_METAS = { propor: 'propor', aceitar: 'aceitar', plano: 'plano', encerrar: 'plano', nota: 'nota' };
    // Ações do plano (fase 2): permissão por ação do plano (GC.podeNaAcaoPlano: o diretor só nas dele).
    const PERMISSAO_ACAO_PLANO = { acao: 'marcar', feita: 'marcar', desfazer: 'marcar', editar_acao: 'editar', nova_acao: 'editar', cobrar_acao: 'cobrar', responder_acao: 'responder' };
    const AUDITORIA_METAS = {
      propor: 'pacto_propor', aceitar: 'pacto_aceitar', plano: 'plano_criar', acao: 'plano_acao', feita: 'plano_acao', desfazer: 'plano_acao', encerrar: 'plano_encerrar', nota: 'reuniao_nota',
      editar_acao: 'plano_editar', nova_acao: 'plano_nova_acao', cobrar_acao: 'plano_cobrar', responder_acao: 'plano_responder',
    };
    const indicadorAgora = (ind, area) => GC.avaliarIndicadores(GC.contextoIndicadores(store), { area }).find((i) => i.id === ind.id) || null;
    // Metas e plano de ação: cada gesto vira um "Desfazer" (o "desfazer" do próprio plano, marcar como não feita, também).
    function agirNasMetas(acao, d = {}) {
      const ind = d.indId ? GC.CATALOGO_INDICADORES.find((i) => i.id === d.indId) : null;
      return app.comDesfazer(() => agirNasMetasDeVez(acao, d), { rotulo: `${((GC.ACOES_AUDITORIA || {})[AUDITORIA_METAS[acao]] || { nome: 'Mudou a meta' }).nome}${ind ? `: ${ind.nome}` : ''}` });
    }
    function agirNasMetasDeVez(acao, d = {}) {
      const pc = GC.pactos;
      const ind = d.indId ? GC.CATALOGO_INDICADORES.find((i) => i.id === d.indId) : null;
      const area = ind ? ind.area : d.area;
      if (!pc) return { ok: false, motivo: 'permissao' };
      if (PERMISSAO_ACAO_PLANO[acao]) {
        const item = ind && d.acaoId != null ? pc.acao(ind.id, d.acaoId) : null;
        if (!ind || !GC.podeNaAcaoPlano(PERMISSAO_ACAO_PLANO[acao], item, area)) return { ok: false, motivo: 'permissao' };
      } else if (!PERMISSAO_METAS[acao] || !GC.podePactuar(PERMISSAO_METAS[acao], area)) return { ok: false, motivo: 'permissao' };
      const u = GC.usuarioAtual ? GC.usuarioAtual() : null;
      const quem = u ? u.nome : '';
      const lado = GC.ladoPacto();
      let r;
      if (PERMISSAO_ACAO_PLANO[acao]) {
        if (acao === 'acao') r = pc.marcarAcao(ind.id, d.acaoId, d.feita, { quem });
        else if (acao === 'feita') r = pc.marcarAcao(ind.id, d.acaoId, true, { quem, evidencia: { texto: d.texto, foto: d.foto } });
        else if (acao === 'desfazer') r = pc.marcarAcao(ind.id, d.acaoId, false, { quem });
        else if (acao === 'editar_acao') r = pc.editarAcao(ind.id, d.acaoId, { texto: d.texto, prazo: d.prazo, responsavel: d.responsavel || null }, quem);
        else if (acao === 'nova_acao') r = pc.adicionarAcao(ind.id, { texto: d.texto, prazo: d.prazo, responsavel: d.responsavel || null }, quem);
        else if (acao === 'cobrar_acao') r = pc.cobrarAcao(ind.id, d.acaoId, quem);
        else r = pc.responderCobrancaAcao(ind.id, d.acaoId, { tipo: d.tipo, prazo: d.prazo, texto: d.texto, foto: d.foto }, quem);
        if (r.ok && GC.auditar) {
          const a = r.acao;
          const detalhe = !a ? '' : acao === 'responder_acao' && d.tipo === 'nova_data' ? `${a.texto}: nova data ${d.prazo.split('-').reverse().join('/')} (${d.texto})`
            : (acao === 'feita' || acao === 'responder_acao') && a.evidencia ? `${a.texto}: ${a.evidencia.texto || 'com foto'}${a.evidencia.foto && a.evidencia.texto ? ' (com foto)' : ''}` : a.texto;
          GC.auditar(AUDITORIA_METAS[acao], { alvo: ind.nome, areaAlvo: area, detalhe });
        }
        return r;
      }
      if (acao === 'propor') r = pc.propor(ind, { valor: d.valor, prazo: d.prazo, motivo: d.motivo, marcos: d.marcos }, lado, quem);
      else if (acao === 'aceitar') {
        // Linha de base do ciclo: o valor do indicador no dia do aceite (o mesmo número do cartão).
        const atual = indicadorAgora(ind, area);
        r = pc.aceitar(ind.id, lado, quem, { linhaBase: atual ? atual.valorAtual : null });
      }
      else if (acao === 'plano') {
        // Valor do indicador no dia do plano: o efeito do plano compara com ele (GC.efeitoPlano).
        const atual = indicadorAgora(ind, area);
        r = pc.criarPlano(ind, { causa: d.causa, acoes: d.acoes, valorInicial: atual ? atual.valorAtual : null }, quem);
      }
      else if (acao === 'encerrar') r = pc.encerrarPlano(ind.id, '', quem);
      else r = pc.salvarNota(area, d.texto, quem);
      if (r.ok && GC.auditar) {
        const detalhe = acao === 'propor' ? `${d.valor} até ${d.prazo}: ${d.motivo}` : acao === 'aceitar' ? `${r.pacto.vigente.valor} até ${r.pacto.vigente.prazo}` : '';
        GC.auditar(AUDITORIA_METAS[acao], { alvo: ind ? ind.nome : nomeSecretaria(area), areaAlvo: area, detalhe });
      }
      return r;
    }
    if (GC.pactos) {
      if (GC.CHAVE_PACTOS) window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_PACTOS) GC.pactos.recarregar(); });
      GC.pactos.assinar(() => app.render());
    }

    const telaSecretaria = GC.criarTelaSecretaria ? GC.criarTelaSecretaria($('tela-secretaria'), {
      aoAbrirAlerta: (id) => noPainel(() => app.detalhar(id)),
      aoPerguntar: (texto) => { app.abrirCopiloto(); app.perguntar(texto); },
      aoGerarRelatorio: (a) => app.rotas.ir({ tela: 'relatorios', tipo: 'secretaria', alvo: a, periodo: '30' }),
      aoVerIndicadores: (a) => app.rotas.ir({ tela: 'indicadores', alvo: a }),
      // Abas da Educação (js/tela-educacao.js): a aba fica na rota (#/secretaria/educacao/<aba>).
      aoIrAba: (a, aba) => app.rotas.ir({ tela: 'secretaria', area: a, aba }),
      aoVerEscola: (id) => noPainel(() => { app.subirAoMapa(); app.abrirCamada('escolas', id); }),
      contextoEducacao: () => ({ ocorrencias: store.todas() }),
      aoMudar: () => app.render(),
      equipesHtml: (a) => (GC.htmlEquipesPasta ? GC.htmlEquipesPasta(store, a) : ''),
      // Metas pactuadas, plano de ação e reunião de resultados (js/pactos.js, js/reuniao.js, js/pactos-ui.js).
      extrasHtml: (a) => {
        if (!GC.pactos || !GC.htmlMetasPasta) return '';
        const inds = GC.avaliarIndicadores(GC.contextoIndicadores(store), { area: a });
        const pauta = GC.pautaReuniao({ area: a, indicadores: inds, pactos: GC.pactos, cobrancas: GC.cobrancas || null, ajudas: GC.ajudas || null, acoesPrefeito: GC.acoesPrefeito || null, ocorrencias: store.todas(), agora: GC.agora() });
        return `<div class="sec-grade"><section class="painel-card sec-metas"><h3>Metas dos indicadores <small>pactuadas com o prefeito</small></h3>${GC.htmlMetasPasta(inds)}</section>
          <section class="painel-card sec-reuniao"><h3>Reunião de resultados</h3>${GC.htmlReuniao(pauta)}</section></div>`;
      },
      aoExtras: (el) => { if (GC.ligarPactos) GC.ligarPactos(el, { executar: agirNasMetas, aoConcluir: () => app.render() }); },
    }) : null;
    const telaSecretarias = GC.criarTelaSecretarias ? GC.criarTelaSecretarias($('tela-secretarias'), {
      aoSelecionarBairro: (id) => app.escolherBairro(id),
      // Chip da secretaria: filtra só esta tela (não mexe no filtro de secretarias do mapa).
      // Fica na rota (#/secretarias/<área>): Voltar desfaz a escolha e o link pode ser enviado.
      aoSelecionarArea: (a) => app.rotas.ir(a ? { tela: 'secretarias', area: a } : { tela: 'secretarias' }),
      aoAbrirSecretaria: (a) => app.rotas.ir({ tela: 'secretaria', area: a }),
      aoRelatorioExecutivo: () => app.rotas.ir({ tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30' }),
      aoRelatorioSecretaria: (a) => app.rotas.ir({ tela: 'relatorios', tipo: 'secretaria', alvo: a, periodo: '30' }),
      aoAbrirAlerta: (id) => noPainel(() => app.detalhar(id)),
      aoPerguntar: (texto) => { app.abrirCopiloto(); app.perguntar(texto); },
      aoVerResolvida: (r) => { if (r && typeof r.lat === 'number') noPainel(() => app.mapa.mostrarResolvida(r)); },
    }) : null;
    // ---- Personalização (js/tela-personalizar.js; regras em js/personalizacao.js) ----
    // Cada mudança vai para a auditoria e o painel inteiro passa a usar a aparência nova na hora.
    const cfgAparencia = () => GC.personalizacao.config();
    const ACAO_DO_NIVEL = { pessoal: 'aparencia_pessoal', pasta: 'aparencia_pasta', prefeitura: 'aparencia_todos' };
    const nomeModelo = (a) => GC.descreverAparencia(a);
    // Nome do cabeçalho e título da aba: o da cidade, ou o que o gestor geral definiu.
    // Volta ao que js/app/cabecalho.js escreveu e deixa a personalização trocar o que for dela.
    function reaplicarMarca() {
      const cidade = GC.cidade ? GC.cidade.nome : 'Vila Dourada';
      $('cidade-nome').textContent = cidade;
      document.title = `${cidade} · ${areasPerfil ? GC.perfilRotulo() : 'Golden Atlas'}`;
      GC.personalizacao.aplicar();
    }
    const telaPersonalizar = GC.criarTelaPersonalizar && GC.personalizacao ? GC.criarTelaPersonalizar($('tela-personalizar'), {
      aoAplicar: ({ nivel, aparencia, marca }) => {
        const u = GC.usuarioAtual();
        const cfg = cfgAparencia();
        if (marca) {
          const antes = cfg.marca();
          const rm = cfg.salvarMarca(u, marca);
          if (!rm.ok) return rm;
          const depois = cfg.marca();
          const partes = [];
          if (antes.nome !== depois.nome) partes.push(`Nome: ${depois.nome}`);
          if (antes.nomeCabecalho !== depois.nomeCabecalho) partes.push(`Cabeçalho: ${depois.nomeCabecalho || 'nome da cidade'}`);
          if (antes.nomeOficial !== depois.nomeOficial) partes.push(`Nome oficial: ${depois.nomeOficial || 'o padrão'}`);
          if (antes.slogan !== depois.slogan) partes.push(`Slogan: ${depois.slogan || 'sem slogan'}`);
          if (JSON.stringify(antes.assistente) !== JSON.stringify(depois.assistente)) partes.push(`Assistente: ${depois.assistente.nome}`);
          if (JSON.stringify(antes.entrada) !== JSON.stringify(depois.entrada)) partes.push(`Entrada: fundo ${depois.entrada.estilo}, transição ${depois.entrada.transicao}`);
          if (antes.logo !== depois.logo) partes.push(depois.logo ? 'Logo novo' : 'Logo original');
          if (partes.length) auditar('marca', { alvo: depois.nome, detalhe: partes.join(' · ') });
        }
        const anterior = JSON.stringify(cfg.doNivel(nivel, u));
        const r = cfg.salvarAparencia(nivel, u, aparencia);
        if (!r.ok) return r;
        if (JSON.stringify(cfg.doNivel(nivel, u)) !== anterior) {
          auditar(ACAO_DO_NIVEL[nivel], { alvo: nomeModelo(aparencia), areaAlvo: nivel === 'pasta' ? u.area : null });
        }
        reaplicarMarca();
        return r;
      },
      aoVoltarPadrao: (nivel) => {
        const u = GC.usuarioAtual();
        const r = cfgAparencia().salvarAparencia(nivel, u, null);
        if (r.ok) {
          auditar(ACAO_DO_NIVEL[nivel], { alvo: nivel === 'prefeitura' ? 'Marca original' : 'Volta a seguir o padrão', areaAlvo: nivel === 'pasta' ? u.area : null });
          reaplicarMarca();
        }
        return r;
      },
      // Portal do Cidadão: o que mudou vai no detalhe da auditoria (cores, telefone, canais, assinatura).
      aoAplicarPortal: (dados) => {
        const cfg = cfgAparencia();
        const antes = cfg.portal();
        const r = cfg.salvarPortal(GC.usuarioAtual(), dados);
        if (!r.ok) return r;
        const depois = cfg.portal();
        const partes = [];
        if (JSON.stringify(antes.aparencia) !== JSON.stringify(depois.aparencia) || antes.segue !== depois.segue) partes.push(depois.segue ? 'Cores: as do painel' : `Cores: ${nomeModelo(depois.aparencia)}`);
        if (antes.atendimento.telefone !== depois.atendimento.telefone) partes.push(`Telefone: ${depois.atendimento.telefone}`);
        if (antes.atendimento.whatsapp !== depois.atendimento.whatsapp) partes.push(depois.atendimento.whatsapp ? `WhatsApp: ${depois.atendimento.whatsapp}` : 'Sem WhatsApp');
        if (antes.atendimento.email !== depois.atendimento.email) partes.push(depois.atendimento.email ? `Ouvidoria: ${depois.atendimento.email}` : 'Sem e-mail da ouvidoria');
        if (antes.assinatura !== depois.assinatura) partes.push(depois.assinatura ? 'Com assinatura' : 'Sem assinatura');
        if (partes.length) auditar('portal', { alvo: 'Portal do Cidadão', detalhe: partes.join(' · ') });
        return r;
      },
      aoRestaurarMarca: () => {
        const cfg = cfgAparencia();
        const r = cfg.restaurarMarca(GC.usuarioAtual());
        if (r.ok) {
          auditar('marca', { alvo: cfg.MARCA_PADRAO.nome, detalhe: 'Nome e logo originais' });
          reaplicarMarca();
        }
        return r;
      },
      // "Aplicado · Desfazer": a tela tira o retrato antes de aplicar e pede o aviso depois (js/desfazer-ui.js).
      retrato: () => ({ cfg: cfgAparencia().retrato(), tema: temaDoAparelho() }),
      oferecerDesfazer: (rotulo, antes) => {
        if (!GC.mostrarDesfazer) return;
        GC.mostrarDesfazer({ rotulo, semAtalho: true }, () => {
          cfgAparencia().restaurar(antes.cfg);
          trocarTemaAparelho(antes.tema);
          auditar('marca', { alvo: cfgAparencia().marca().nome, detalhe: 'Desfez a última mudança da Personalização' });
          reaplicarMarca();
          if (tela === 'personalizar' && telaPersonalizar) telaPersonalizar.mostrar(estadoPersonalizar(), { recarregar: true });
          if (GC.avisoDesfazer) GC.avisoDesfazer('A aparência voltou como estava.', true);
        });
      },
      // Tema claro, escuro ou automático: vale neste aparelho (o mesmo botão de tema do mapa e de Minha conta).
      tema: { atual: () => temaDoAparelho(), trocar: (t) => trocarTemaAparelho(t) },
      // Cidade com exemplo de fábrica (Nova Aurora): apaga o que foi salvo e volta ao exemplo.
      aoRestaurarExemplo: () => {
        const cfg = cfgAparencia();
        const r = cfg.restaurarExemplo(GC.usuarioAtual());
        if (r.ok) {
          auditar('marca', { alvo: cfg.marca().nome, detalhe: 'Exemplo da demonstração restaurado' });
          reaplicarMarca();
        }
        return r;
      },
    }) : null;
    // O tema guardado neste aparelho (o modelo Noite pinta de escuro por cima, sem mudar a escolha).
    const temaDoAparelho = () => { try { return localStorage.getItem('vd-mapa-tema') === 'escuro' ? 'escuro' : 'claro'; } catch (e) { return temaAtual(); } };
    // O mesmo caminho do "Tema" de Minha conta: com o mapa, o botão dele troca mapa e interface juntos.
    function trocarTemaAparelho(t) {
      if (t === temaDoAparelho()) return; // o da pessoa, não o que a Noite pinta por cima
      const botao = document.querySelector('#btn-tema[data-ligado]');
      if (botao) botao.click();
      else {
        try { localStorage.setItem('vd-mapa-tema', t); } catch (e) { /* sem armazenamento */ }
        GC.aplicarTemaInterface(t);
      }
    }
    const estadoPersonalizar = () => {
      const u = GC.usuarioAtual();
      return {
        usuario: u,
        cfg: cfgAparencia(),
        nomeArea: u && u.area ? nomeSecretaria(u.area) : null,
        cidadeNome: GC.cidade ? GC.cidade.nome : 'Vila Dourada',
        perfilRotulo: GC.perfilRotulo ? GC.perfilRotulo() : 'Gestor geral',
      };
    };

    let tela = null;
    let rotaAnterior = null;
    let aoChegarNoPainel = null; // ação que espera o painel da tela sair da frente do mapa
    iniciarUso();

    // Troca de tela suave: o esqueleto aparece por um instante e o conteúdo entra com fade.
    const esqueleto = $('esqueleto');
    let fimEsqueleto = null;
    function transicao(alvo) {
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      clearTimeout(fimEsqueleto);
      esqueleto.hidden = false;
      alvo.classList.add('entrando');
      fimEsqueleto = setTimeout(() => {
        esqueleto.hidden = true;
        alvo.classList.remove('entrando');
      }, 280);
    }

    // Ajustes do "Montar" do relatório (/sem:, /sec:, /grav:, /cmp) mudam a rota, mas não são outra tela: sem transição.
    // A secretaria escolhida na visão geral (#/secretarias/<área>) também não é outra tela.
    // Os filtros da auditoria e do histórico de cobranças no endereço também não.
    const semAjustes = (r) => GC.hashDe(r).replace(/\/(?:(?:sem|sec|grav):[^/]*|cmp$)/g, '').replace(/^#\/secretarias\/.*/, '#/secretarias').replace(/^#\/auditoria\/.*/, '#/auditoria').replace(/^#\/cobrancas\/.*/, '#/cobrancas').replace(/^#\/ouvidoria\/.*/, '#/ouvidoria').replace(/^#\/usuarios\/.*/, '#/usuarios')
      // Trocar de aba na Educação não é trocar de tela (a página fica, só o conteúdo de baixo muda).
      .replace(/^#\/secretaria\/educacao\/.*/, '#/secretaria/educacao');

    // Troca de tela com View Transitions (Chrome e Edge): o painel que sai encolhe e some, o que entra
    // sobe e aparece (estilo em css/premium.css, #sobre). Sem suporte, com menos movimento ou indo para os
    // Indicadores (gaveta própria), troca direto com o esqueleto de sempre.
    //
    // Tela pesada (montar leva PESADA_MS ou mais; o Início, ~0,5 s) não vai pela View Transition: enquanto o callback
    // dela roda, o navegador segura o último quadro e a tela parecia congelada. Ela vai por carregarTela: o menu
    // acende o destino na hora, a tela de agora esmaece e a barra de carregamento (css/premium.css, animada só em
    // transform e opacity, que andam mesmo com o JS ocupado) aparece; no quadro seguinte a tela é montada e entra
    // com o fade do esqueleto. O custo de cada tela é medido a cada troca (custoTela), então a escolha se ajusta.
    const PESADA_MS = 150;
    const custoTela = { inicio: 500 };
    let trocaPendente = null;
    const agoraMs = () => (window.performance && performance.now ? performance.now() : Date.now());
    function medindo(rota, f) {
      const t = agoraMs();
      try { f(); } finally {
        const d = agoraMs() - t;
        const antes = custoTela[rota.tela];
        custoTela[rota.tela] = antes == null ? d : (antes + d) / 2;
      }
    }
    function carregarTela(rota) {
      const vez = {};
      trocaPendente = vez;
      const raiz = document.documentElement;
      if (app.dashboard && app.dashboard.marcarTela) app.dashboard.marcarTela(rota);
      raiz.classList.add('trocando-tela');
      $('sobre').setAttribute('aria-busy', 'true');
      const ir = () => {
        if (trocaPendente !== vez) return; // outra troca chegou antes: ela é quem vale
        trocaPendente = null;
        try { medindo(rota, () => trocarTela(rota, false)); } finally {
          raiz.classList.remove('trocando-tela');
          $('sobre').removeAttribute('aria-busy');
        }
      };
      // rAF e depois um setTimeout: o quadro com a barra e o esmaecido chega à tela antes do trabalho pesado. Sem
      // quadro (janela atrás de outra, aba de fundo), o rAF não vem: em 60 ms a troca segue assim mesmo.
      let foi = false;
      const seguir = () => { if (foi) return; foi = true; setTimeout(ir, 0); };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(seguir);
      setTimeout(seguir, 60);
    }
    function mostrarTela(rota) {
      trocaPendente = null;
      document.documentElement.classList.remove('trocando-tela');
      const outra = rotaAnterior && semAjustes(rotaAnterior) !== semAjustes(rota);
      const pesada = (custoTela[rota.tela] || 0) >= PESADA_MS;
      if (outra && pesada && !document.hidden && rota.tela !== 'indicadores' && rotaAnterior.tela !== 'indicadores') { carregarTela(rota); return; }
      const comVT = outra && typeof document.startViewTransition === 'function' && !document.hidden
        && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)
        && rota.tela !== 'indicadores' && rotaAnterior.tela !== 'indicadores';
      if (!comVT) { medindo(rota, () => trocarTela(rota, false)); return; }
      document.documentElement.classList.add('vt-tela');
      // A transição já fez a entrada: sem esta marca, ao tirar o vt-tela a animação do #sobre (sobre-entra)
      // voltava a valer e tocava de novo, e a tela parecia carregar duas vezes. Sai quando o #sobre some.
      $('sobre').classList.add('ja-entrou');
      const vt = document.startViewTransition(() => medindo(rota, () => trocarTela(rota, true)));
      // Transição pulada (aba escondida, outra troca no meio): a tela já trocou; só não anima.
      vt.ready.catch(() => {});
      vt.updateCallbackDone.catch(() => {});
      vt.finished.catch(() => {}).finally(() => document.documentElement.classList.remove('vt-tela'));
    }

    // Hub (modos sem mapa): o mapa abre sempre em tela cheia, com o menu lateral e o "← Início" (pedido de 2/12:
    // a gaveta ao lado do Início saiu).
    function marcarGavetaMapa() {
      if (!tela) return;
      const noMapa = tela === 'painel';
      corpo.classList.toggle('mapa-no-modo-cartoes', noMapa && corpo.classList.contains('modo-cartoes'));
      if (TELAS.inicio) TELAS.inicio.hidden = tela !== 'inicio';
    }

    function trocarTela(rota, comVT) {
      const { rotas, gavetas, doca } = app;
      // O perfil manda: rota fora dele sem equivalente mostra "Acesso restrito" (o endereço fica); com
      // equivalente, vai para ela (ex.: setor em #/secretarias → a própria secretaria).
      const negado = GC.motivoNegado ? GC.motivoNegado(rota) : null;
      const permitida = negado ? rota : GC.rotaDoPerfil ? GC.rotaDoPerfil(rota) : rota;
      if (GC.hashDe(permitida) !== GC.hashDe(rota)) { rotas.ir(permitida); return; }
      // Personalização: a aba Prefeitura (ou Secretaria) só abre a parte que a pessoa muda para os outros; sem
      // nenhuma, vai para "Para mim" (js/tela-personalizar.js, GC.equipePersonalizar).
      if (!negado && GC.equipePersonalizar && (rota.tela === 'personalizar' || (rota.tela === 'jeito' && rota.padroes))) {
        const e = GC.equipePersonalizar();
        const pode = !!e && (rota.tela === 'jeito' ? e.uso : rota.alvo === 'portal' ? e.portal : e.marca);
        if (!pode) { location.replace(`${location.pathname}${location.search}${GC.rotaEquipePersonalizar(e)}`); return; }
      }
      // #/cidadao: o cidadão tem portal próprio (cidadao.html); daqui, o gestor só "vê como cidadão".
      if (rota.tela === 'cidadao') { window.location.href = GC.urlDoPerfil('cidadao'); return; }
      const anterior = tela;
      const mudou = rotaAnterior && semAjustes(rotaAnterior) !== semAjustes(rota);
      rotaAnterior = rota;
      // #/indicadores não é uma tela sobre o mapa: abre a gaveta de baixo na aba "Fichas".
      const ehIndicadores = rota.tela === 'indicadores' && !negado;
      // Nos modos sem mapa (js/uso.js), as Fichas são uma tela como as outras (as peças vêm da gaveta).
      const fichasNaTela = ehIndicadores && !!TELAS.indicadores && corpo.classList.contains('modo-cartoes');
      tela = negado || rota.tela === 'nao-encontrada' ? 'aviso' : ehIndicadores && !fichasNaTela ? 'painel' : rota.tela;
      const noMapa = tela === 'painel';
      Object.entries(TELAS).forEach(([nome, el]) => { el.hidden = nome !== tela; });
      $('sobre').hidden = noMapa;
      if (noMapa) $('sobre').classList.remove('ja-entrou');
      corpo.classList.toggle('tela-aberta', !noMapa);
      // Na casa do perfil (a fila da assessoria), não há para onde voltar: o X some.
      { const casa = GC.casaDoPerfil ? GC.casaDoPerfil(GC.perfil) : null; if ($('sobre-fechar')) $('sobre-fechar').hidden = !!casa && tela === casa; }
      // Modos sem mapa (js/uso.js): o mapa abre em tela cheia com o "← Início".
      marcarGavetaMapa();
      app.dashboard.marcarTela(rota);
      if (!noMapa) {
        if (GC.fecharDashboard) GC.fecharDashboard(); // o mapa inteiro fica atrás do painel
        if (gavetas.aberta() && gavetas.aberta() !== 'copiloto') gavetas.fechar();
        if (mudou && !comVT) transicao(TELAS[tela]);
      }
      // Voltar ao mapa vindo de outra tela começa do topo (sem herdar a rolagem do dashboard).
      if (noMapa && anterior && anterior !== 'painel') window.scrollTo(0, 0);
      // No celular a gaveta ocupa a tela inteira: trocar de tela fecha até a Maia.
      if (mudou && gavetas.aberta() && window.matchMedia && window.matchMedia('(max-width: 720px)').matches) gavetas.fechar();
      if (noMapa && anterior && anterior !== 'painel') {
        // Espera o painel sair da frente (fade) e só então roda a ação pendente no mapa.
        setTimeout(() => {
          const acao = aoChegarNoPainel;
          aoChegarNoPainel = null;
          if (acao) acao();
        }, 120);
      }
      if (tela === 'secretaria' && telaSecretaria) telaSecretaria.mostrar(store.paginaSecretaria(rota.area), rota);
      if (tela === 'secretarias' && telaSecretarias) telaSecretarias.mostrar(estadoSecretarias());
      if (tela === 'relatorios') telaRelatorios.mostrar(rota, relatorioDe(rota));
      if (tela === 'cruzamento' && telaCruzamento) telaCruzamento.mostrar(rota, ctxCruzamento());
      if (tela === 'tempo' && telaTempo) telaTempo.mostrar(rota);
      else if (anterior === 'tempo' && telaTempo) telaTempo.sair();
      if (tela === 'sazonal' && rota.config && telaSazonalConfig) telaSazonalConfig.mostrar(rota);
      else if (tela === 'sazonal' && telaSazonal) telaSazonal.mostrar(rota, { areas: areasPerfil });
      if (tela === 'entregas' && telaEntregas) telaEntregas.mostrar(rota, { areas: areasPerfil });
      if (tela === 'metas' && telaMetas) telaMetas.mostrar(rota, { areas: areasPerfil });
      if (tela === 'contratos' && telaContratos) telaContratos.mostrar(rota, { areas: areasPerfil });
      if (tela === 'orcamento' && telaOrcamento) telaOrcamento.mostrar(rota, { areas: areasPerfil });
      if (tela === 'tarefas' && telaTarefas) telaTarefas.mostrar(rota);
      if (tela === 'inicio' && telaInicio) telaInicio.mostrar(estadoInicio());
      if (tela === 'jeito' && telaJeito) telaJeito.mostrar(estadoJeito(), { blocos: rota.blocos || null, padroes: !!rota.padroes });
      if (mudou) contarUsoDaTela(tela);
      if (resumoTelas) resumoTelas.aplicar();
      if (tela === 'comunicacao' && telaComunicacao) telaComunicacao.mostrar(rota);
      // Ao entrar na Central: guarda a visita anterior (para as novidades) e marca esta como a última.
      if (tela === 'alertas' && anterior !== 'alertas') { visitaCentral = lerVisita(); gravarVisita(GC.agora()); }
      if (tela === 'alertas') telaAlertas.mostrar(estadoAlertas());
      if (tela === 'dados') telaDados.mostrar(rota.tabela, estadoDados());
      if (tela === 'crise' && rota.modelos && telaModelos) telaModelos.mostrar(rota);
      else if (tela === 'crise') telaCrise.mostrar(estadoCrise(rota));
      if (tela === 'conta' && telaConta) telaConta.mostrar(estadoConta());
      if (tela === 'auditoria' && telaAuditoria) telaAuditoria.mostrar(estadoAuditoria(), rota);
      if (tela === 'cobrancas' && telaCobrancas) telaCobrancas.mostrar(estadoCobrancas(), rota);
      if (tela === 'ouvidoria' && telaOuvidoria) telaOuvidoria.mostrar(rota);
      if (tela === 'participacao' && telaParticipacao) telaParticipacao.mostrar(rota);
      if (tela === 'governanca' && telaGovernanca) telaGovernanca.mostrar();
      if (tela === 'fontes' && telaFontes) telaFontes.mostrar(rota);
      if (tela === 'comunicados' && telaComunicados) telaComunicados.mostrar(rota);
      if (tela === 'usuarios' && telaUsuarios) telaUsuarios.mostrar(estadoUsuarios(rota));
      if (tela === 'regras' && telaRegras) telaRegras.mostrar(rota, estadoRegras());
      if (tela === 'prazos' && telaPrazos) telaPrazos.mostrar(estadoPrazos());
      if (tela === 'personalizar' && telaPersonalizar) telaPersonalizar.mostrar(estadoPersonalizar(), { alvo: rota.alvo || null });
      if (tela === 'aviso' && telaAviso) {
        if (negado) {
          telaAviso.mostrar(Object.assign({ tipo: 'negado', perfilRotulo: `Gestor do setor · ${GC.perfilRotulo()}`, inicio: { tela: 'secretaria', area: areasPerfil[0] } }, negado));
          if (ultimoNegado !== GC.hashDe(rota)) auditar('acesso_negado', { alvo: negado.tela, detalhe: GC.hashDe(rota) });
        } else telaAviso.mostrar({ tipo: 'nao-encontrada', caminho: rota.caminho });
      }
      ultimoNegado = negado ? GC.hashDe(rota) : null;
      if (!fichasNaTela) doca.recolherFichas();
      encaixarPainel();
      if (fichasNaTela) {
        // Aba Indicadores do Plano (GC.abasPlano, js/tela-metas.js); sem as abas, a tela fica com o título dela.
        const slotAbas = TELAS.indicadores.querySelector('[data-plano-abas]');
        const abas = GC.abasPlano ? GC.abasPlano('indicadores') : '';
        if (slotAbas) slotAbas.innerHTML = abas;
        const titulo = TELAS.indicadores.querySelector('[data-ind-titulo]');
        if (titulo) titulo.textContent = abas ? 'Plano de governo' : '📊 Indicadores';
        doca.emprestarFichas(TELAS.indicadores.querySelector('[data-fichas-slot]'));
        doca.telaIndicadores.mostrar(rota.alvo, doca.estadoIndicadores());
      } else if (ehIndicadores) {
        doca.abrirDashboard(true);
        doca.escolherAba('metas');
        doca.telaIndicadores.mostrar(rota.alvo, doca.estadoIndicadores());
      } else if (doca.dashAberto() && doca.abaDash() === 'metas' && !app.ehCidadao) doca.escolherAba('widgets'); // voltar (#/painel) com a gaveta aberta: Painel
      // Trocar a secretaria escolhida na visão geral mantém a rolagem.
      // Mudar um filtro da auditoria (vai para o endereço) também, e abrir ou fechar a ficha de uma meta do plano de governo.
      if (TELAS[tela] && !(tela === 'secretarias' && anterior === 'secretarias') && !(tela === 'auditoria' && anterior === 'auditoria') && !(tela === 'metas' && anterior === 'metas') && !(tela === 'ouvidoria' && anterior === 'ouvidoria') && !(tela === 'orcamento' && anterior === 'orcamento')) TELAS[tela].scrollTop = 0;
    }
    const estadoSecretarias = () => {
      const a = app.rotas.atual().area || null;
      const bs = app.filtroBairros();
      return {
        bairro: app.bairroUnico(),
        bairros: bs,
        area: a,
        // A tela mostra sempre todas as pastas; a escolhida abre na folha com os números dela (desempenhoArea).
        desempenho: store.desempenho(bs, null),
        desempenhoArea: a ? store.desempenho(bs, [a]) : null,
        pulsos: store.pulsos(bs),
        pagina: a ? store.paginaSecretaria(a) : null,
        bairrosDaArea: a ? store.bairrosDaSecretaria(a) : [],
      };
    };
    // Fechar a tela volta para a casa: o mapa, ou o Início no modo Cartões (js/uso.js).
    const irParaCasa = () => app.rotas.ir(GC.rotaDeCasa && tela !== 'inicio' ? GC.rotaDeCasa() : { tela: 'painel' });
    $('sobre-fechar').onclick = irParaCasa;
    // Expandir: a tela cobre o cabeçalho e vai de ponta a ponta (o menu lateral continua). Vale para todas as telas.
    if (GC.expandir && $('sobre-expandir')) {
      const sobre = $('sobre');
      const aplicarExpandir = () => {
        sobre.classList.toggle('expandida', GC.expandir.ligado('tela') || corpo.classList.contains('modo-cartoes'));
        GC.expandir.marcarBotoes(sobre, 'tela');
      };
      aplicarExpandir();
      $('sobre-expandir').onclick = () => { GC.expandir.alternar('tela'); aplicarExpandir(); };
    }
    // Clique no mapa esmaecido também volta.
    document.querySelector('.esmaecer').onclick = irParaCasa;

    // Ações que precisam do mapa: fecha o painel da tela e age depois.
    function noPainel(acao) {
      if (tela === 'painel') return acao();
      aoChegarNoPainel = acao;
      app.rotas.ir({ tela: 'painel' });
    }

    // A cada render: a tela aberta acompanha os dados.
    function atualizar() {
      const rotas = app.rotas;
      if (tela === 'secretaria' && telaSecretaria) telaSecretaria.atualizar(store.paginaSecretaria(rotas.atual().area), rotas.atual());
      if (tela === 'secretarias' && telaSecretarias) telaSecretarias.atualizar(estadoSecretarias());
      if (tela === 'relatorios') telaRelatorios.atualizar(relatorioDe(rotas.atual()));
      if (tela === 'cruzamento' && telaCruzamento) telaCruzamento.atualizar(ctxCruzamento());
      if (tela === 'tempo' && telaTempo) telaTempo.atualizar();
      if (tela === 'alertas') telaAlertas.atualizar(estadoAlertas());
      if (tela === 'regras' && telaRegras) telaRegras.atualizar(estadoRegras());
      if (tela === 'crise' && rotas.atual().modelos && telaModelos) telaModelos.atualizar(rotas.atual());
      if (tela === 'sazonal' && rotas.atual().config && telaSazonalConfig) telaSazonalConfig.atualizar(rotas.atual());
      if (tela === 'tarefas' && telaTarefas) telaTarefas.atualizar();
      if (tela === 'inicio' && telaInicio) telaInicio.atualizar(estadoInicio());
      marcarAtencaoDoMenu(false);
      if (tela === 'comunicacao' && telaComunicacao) telaComunicacao.atualizar();
      if (tela === 'dados') telaDados.atualizar(estadoDados());
      if (tela === 'cobrancas' && telaCobrancas) telaCobrancas.atualizar(estadoCobrancas());
      if (tela === 'ouvidoria' && telaOuvidoria) telaOuvidoria.atualizar();
      if (tela === 'participacao' && telaParticipacao) telaParticipacao.atualizar();
      if (tela === 'governanca' && telaGovernanca) telaGovernanca.atualizar();
      if (tela === 'comunicados' && telaComunicados) telaComunicados.atualizar();
      atualizarCrise();
    }

    // O que a Maia recebe da tela aberta (js/app/maia-telas.js): a sala de crise aberta ou o relatório da rota.
    function focoMaia() {
      const rota = app.rotas.atual();
      if (tela === 'crise') {
        const e = estadoCrise(rota);
        if (e.atual) return { tipo: 'gabinete', resumo: e.atual, rascunhos: e.rascunhos };
      }
      if (tela === 'relatorios' && rota && rota.tipo) return { tipo: 'relatorio', rel: relatorioDe(rota) };
      if (tela === 'cruzamento' && telaCruzamento && telaCruzamento.resultado()) return { tipo: 'cruzamento', res: telaCruzamento.resultado() };
      return null;
    }

    // Esc: a tela aberta fecha antes o que estiver suspenso nela (o calendário da Linha do tempo); true se fechou algo.
    const fecharSuspenso = () => (tela === 'tempo' && telaTempo ? telaTempo.fecharSuspenso() : false);
    // O painel de comando (Ctrl K, js/busca.js) acha as mesmas funções do lançador.
    const funcoesDaBusca = () => itensDoLancador();
    return { tela: () => tela, mostrarTela, noPainel, atualizar, gabinetes, gabineteDaPasta, irParaGabinete, abrirPreventivo, sair, focoMaia, abrirMapa, abrirFuncoes, funcoesDaBusca, encaixarPainel, agirNoSinal, fecharSuspenso };
  };
})(window.GC = window.GC || {});
