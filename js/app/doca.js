(function (GC) {
  // Doca na base do mapa: Resumo do dia, Resumo da semana e a gaveta de Indicadores (aba Painel com os widgets
  // e aba Fichas, rota #/indicadores). Um painel da doca aberto por vez.
  // Recebe o app (js/app.js) e devolve o que o resto usa. Monta depois dos widgets (a aba consulta a edição deles).
  GC.criarAppDoca = function (app) {
    const { $, corpo, store, perfil, areasPerfil, ehCidadao } = app;

    // ---- Resumo do dia: cartão no canto do mapa (alertas, chuva, melhorou/piorou, decisões, gabinete) ----
    // Item da caixa de entrada ("Para fazer hoje"): o Resumo do dia e a lista "Hoje" do modo Lista (js/tela-inicio.js).
    function abrirItemCaixa(it) {
      // Concluída com pendência no campo: abrir pela caixa conta como visto (sai da caixa).
      if (it.sinal) return app.telas.agirNoSinal(it.sinal, null); // aviso da Maia (faltam equipes): a ação dele
      if (it.tipo === 'tarefa_pendencia' && GC.tarefas) { const u = GC.usuarioAtual(); GC.tarefas.verPendencia(it.tarefaId, { id: u ? u.id : null, nome: u ? u.nome : '' }); }
      if (it.tarefaId) return app.rotas.ir({ tela: 'tarefas', id: it.tarefaId }); // a tela leva até a demanda (a do gabinete, até a sala)
      if (it.gabineteId) return app.rotas.ir({ tela: 'crise', id: it.gabineteId }); // a sala pediu alguém da pasta
      if (it.ouvidoriaProtocolo) return app.rotas.ir({ tela: 'ouvidoria', id: it.ouvidoriaProtocolo }); // manifestação do portal
      if (it.contratoId) return app.rotas.ir({ tela: 'contratos', id: it.contratoId }); // vencimento sem decisão
      if (it.remanejamentoId) return app.rotas.ir({ tela: 'orcamento', area: perfil.area, remanejamentos: true }); // decisão do remanejamento
      if (it.deaId) return app.rotas.ir({ tela: 'orcamento', area: perfil.area, dea: it.deaId }); // processo de DEA da pasta
      if (it.ordemTarefa) return app.rotas.ir({ tela: 'orcamento', area: perfil.area, dea: true }); // ordem que vira DEA
      if (it.indicadorId) return app.rotas.ir({ tela: 'secretaria', area: perfil.area }); // metas e plano ficam na página da pasta
      if (it.naAba && store.buscar(it.ocorrenciaId)) return app.detalhar(it.ocorrenciaId);
      // Sem a ocorrência nesta aba: a aba Cobranças tem as cobranças e os pedidos de ajuda.
      app.gavetas.abrir('atencao');
      app.decisao.mostrarAba('cobrancas');
    }
    const resumoDia = GC.criarResumoDia($('resumo-dia'), {
      // Um painel da doca por vez: abrir o resumo fecha o dashboard e o resumo da semana.
      aoAlternar: (aberto) => { if (aberto) { abrirDashboard(false); resumoSemana.alternar(true); desdeVisita.alternar(true); } },
      aoVerAlertas: () => app.gavetas.abrir('atencao'),
      // Ronda (js/ronda.js): o roteiro do telão pelos alertas, um por vez, com as ações no cartão.
      temRonda: () => !!app.ronda && GC.rondaDisponivel(),
      aoRonda: () => app.entrarNaRonda(),
      aoAbrirAlerta: (id) => app.detalhar(id),
      // Linhas do modo resumido: o plano por eixo e o orçamento.
      aoLinha: (tipo) => app.rotas.ir(tipo === 'plano' ? { tela: 'metas', area: null } : { tela: 'orcamento', area: null }),
      // Item da caixa de entrada: abre a ocorrência (blocos da cobrança e da operação); sem ela nesta aba, a aba Cobranças.
      aoItemCaixa: (it) => abrirItemCaixa(it),
      aoAgir: (id, tipo) => app.agir(id, tipo),
      aoGabinete: (g) => (g.tipo === 'ativo' ? app.rotas.ir({ tela: 'crise', id: g.id }) : app.telas.abrirPreventivo(g.areaRiscoId)),
      aoDestaque: (d) => abrirDestaque(d),
    }, { botao: $('btn-resumo-dia'), contador: $('resumo-dia-n') });
    // ---- Sinais da Maia (js/ia/sinais.js): o que vem aí antes de virar alerta. Uma lista só para o Resumo do dia,
    // o Início, a lista "Hoje" e o aviso da simulação. Lida no máximo a cada 3 s (cada tipo lê o resumo da tela dele).
    // Perfil que não abre a Central (a assessoria de comunicação) e o cidadão não recebem.
    const chaveDispensas = () => { const u = GC.usuarioAtual ? GC.usuarioAtual() : null; return `gc.sinais.${GC.cidade ? GC.cidade.id : 'media'}.${u ? u.id : 'demo'}`; };
    let dispensasSinais = null;
    const dispensas = () => {
      const chave = chaveDispensas();
      if (!dispensasSinais || dispensasSinais.chave !== chave) dispensasSinais = Object.assign(GC.criarDispensasSinais(chave), { chave });
      return dispensasSinais;
    };
    let sinaisCache = null;
    function sinais() {
      if (!GC.sinaisMaia || ehCidadao || semAlertas()) return [];
      const agora = Date.now();
      if (sinaisCache && agora - sinaisCache.em < 3000) return sinaisCache.lista;
      let lista = [];
      try {
        lista = GC.sinaisMaia({ ocorrencias: store.ocorrencias(), tarefas: GC.tarefas ? GC.tarefas.lista() : [], agora: GC.agora() }, { areas: areasPerfil || null, dispensas: dispensas().ler() });
      } catch (e) { console.error(e); }
      sinaisCache = { em: agora, lista };
      return lista;
    }
    const esquecerSinais = () => { sinaisCache = null; };
    // "Não ajudou" (some por 24 h) e "Não quero esse tipo" (7 dias), com "Desfazer" e auditoria (sem texto livre).
    function dispensarSinal(s, calar) {
      const d = dispensas();
      const antes = d.retrato();
      if (calar) d.calar(s.tipo); else d.dispensar(s.id);
      esquecerSinais();
      if (GC.auditar) GC.auditar('maia_sinal', { alvo: GC.tipoSinal(s.tipo).nome, detalhe: `${calar ? 'calou o tipo' : 'dispensou'}: ${s.id}`.slice(0, 140) });
      app.render();
      if (GC.mostrarDesfazer) {
        GC.mostrarDesfazer({ rotulo: calar ? `A Maia não mostra "${GC.tipoSinal(s.tipo).nome.toLowerCase()}" por 7 dias` : 'Aviso dispensado por 24 h', semAtalho: true }, () => { d.restaurar(antes); esquecerSinais(); app.render(); });
      }
    }

    // Destaque do Resumo do dia (também na abertura da Ronda, js/ronda.js): leva aonde o assunto mora.
    function abrirDestaque(d) {
      if (d.tipo === 'sinal') return app.telas.agirNoSinal(d.sinal, null);
      if (d.tipo === 'alertas') return app.gavetas.abrir('atencao');
      if (d.tipo === 'caixa') return null; // a lista está logo abaixo
      if (d.tipo === 'metas') return app.rotas.ir({ tela: 'secretaria', area: d.area });
      if (d.tipo === 'remanejamentos') return app.rotas.ir({ tela: 'orcamento', area: null, remanejamentos: true });
      if (d.tipo === 'comunicacao') return app.rotas.ir(d.alvo ? { tela: 'comunicacao', pub: d.alvo } : { tela: 'comunicacao', sit: 'revisao' });
      if (d.tipo === 'antecipa') return d.alvo && store.buscar(d.alvo) ? app.detalhar(d.alvo) : null;
      if (d.tipo === 'chuva') {
        $('toggle-risco').checked = true; app.marcarCamadas();
        if (d.alvoRisco) app.mapa.focarRisco(d.alvoRisco);
        return;
      }
      if (d.area) app.rotas.ir({ tela: 'secretaria', area: d.area });
    }
    // Os dados do cartão também vão para a Maia ("Por onde começar hoje?", js/app/maia-telas.js).
    const atualizarResumoDia = () => resumoDia.atualizar(dadosResumoDia());
    const semAlertas = () => { const t = GC.telasDoPerfil ? GC.telasDoPerfil(perfil) : null; return !!t && !t.includes('alertas'); };
    const dadosResumoDia = () => GC.resumoDoDia({
      // Mesmo recorte do mapa e da gaveta de Alertas (secretaria, bairro e número clicado no topo).
      // Perfil que não abre a Central (a assessoria de comunicação): sem alertas no resumo.
      atencao: semAlertas() ? [] : store.atencao(app.filtroAreas(), app.bairros(), app.recorte()).todas,
      // O que espera na aba Cobranças: entra no "N precisam de você", como no botão Alertas.
      // (A gaveta Alertas pode montar depois da doca: antes dela, zero.)
      cobrancas: semAlertas() ? 0 : (() => { try { return app.decisao ? app.decisao.pendentesCobranca() : 0; } catch (e) { return 0; } })(),
      semAlertas: semAlertas(),
      tendencias: GC.data.tendencias,
      risco: GC.risco.resumo(store.ocorrencias()),
      gabinetesAtivos: app.telas.gabinetes.ativos().filter(app.telas.gabineteDaPasta),
      areas: app.filtroAreas(),
      bairros: app.bairros().slice(),
      agora: GC.agora(),
      sugerirGabinete: GC.pode('crise.abrir', null, { perfil }),
      // Gestor do setor: a caixa de entrada "Para fazer hoje" (js/caixa-entrada.js). Todos: o que vai estourar em 2 h.
      caixa: GC.visaoDe(perfil) === 'pasta' && GC.caixaDeEntrada
        ? GC.caixaDeEntrada({
          ocorrencias: store.ocorrencias(), cobrancas: GC.cobrancas || null, ajudas: GC.ajudas || null, pactos: GC.pactos || null, acoesPrefeito: GC.acoesPrefeito || null,
          tarefas: GC.tarefasUnificadas ? GC.tarefasUnificadas({ tarefas: GC.tarefas, gabinetes: app.telas.gabinetes }) : [],
          indicadores: GC.pactos ? estadoIndicadores().indicadores : [], usuario: GC.usuarioAtual ? GC.usuarioAtual() : null, area: perfil.area, agora: GC.agora(),
          // Em crise (com a pasta envolvida), as demandas do gabinete vêm antes de tudo (js/modo-crise.js).
          crise: !!(app.modoCrise && GC.criseMudaOrdem && GC.criseMudaOrdem(app.modoCrise.modo())),
          gabinetes: app.telas.gabinetes.ativos(),
          ouvidoria: GC.ouvidoria || null, // manifestações do portal para a pasta responder (js/ouvidoria.js)
          contratos: GC.contratos || null, orcamento: GC.registroOrcamento || null, // vencimento sem decisão e remanejamento decidido
          dea: GC.registroDEA || null, ordens: GC.ordensCusto || null, // DEA para reconhecer e ordens sem empenho (spec 2026-12-01)
          sinais: sinais(), // aviso da Maia de que faltam equipes para o prazo (js/ia/sinais.js)
        }) : null,
      // Prefeito: metas propostas pelas secretarias esperando ele (js/pactos.js).
      metasParaPactuar: GC.ladoPacto(perfil) === 'prefeito' && GC.pactos ? GC.pactos.pendentes('prefeito') : [],
      // Prefeito: metas cujo prazo venceu (apuradas) e que ninguém propôs para o próximo ciclo.
      metasVencidas: GC.ladoPacto(perfil) === 'prefeito' && GC.pactos && GC.pactos.vencidasSemNovoPacto ? GC.pactos.vencidasSemNovoPacto() : [],
      // Gestor da cidade: remanejamentos esperando o parecer ou a decisão dele (js/orcamento-registro.js).
      remanejamentos: GC.registroOrcamento && GC.visaoDe(perfil) === 'cidade' ? GC.registroOrcamento.abertos().filter((r) => GC.podeNoOrcamento('conferir', r) || GC.podeNoOrcamento('decidir', r)) : [],
      // Comunicação: as publicações em revisão que a pessoa pode aprovar (nunca as dela).
      comunicacao: GC.comunicacao && GC.podeNaComunicacao ? (() => { const l = GC.comunicacao.lista().filter((p) => GC.podeNaComunicacao('aprovar', p)); return { esperam: l.length, primeira: l[0] || null }; })() : null,
      vaoEstourar: GC.vaoEstourar ? GC.vaoEstourar(store.ocorrencias(app.filtroAreas(), app.bairros(), app.recorte()), GC.agora()) : [],
      // Manchete: as abertas no mesmo recorte do mapa.
      abertas: semAlertas() ? null : store.ocorrencias(app.filtroAreas(), app.bairros(), app.recorte()),
      // Sinal da Maia: o primeiro que o destaque da chuva ainda não mostra (a área de risco alto dele).
      // Para a pasta, o de equipes já está na caixa ("Faltam equipes").
      sinal: (() => { const r = GC.risco.resumo(store.ocorrencias()); const alvo = r.preventivo || r.altas[0]; const pasta = GC.visaoDe(perfil) === 'pasta'; return sinais().find((s) => (!alvo || s.alvo !== alvo.id) && !(pasta && s.tipo === 'prazo_sem_equipe')) || null; })(),
      ...(resumidoDoca() ? dadosDoResumido() : {}),
    });
    // Modo resumido (js/resumo-telas.js): o plano por eixo e o orçamento entram no cartão, que abre sozinho e só
    // fecha pelo botão (o clique fora não fecha).
    function resumidoDoca() { return !!(GC.resumidoAgora && GC.resumidoAgora()); }
    function dadosDoResumido() {
      const areas = app.filtroAreas().length ? app.filtroAreas() : null;
      // Com recorte de pasta, a linha fala da parte dela em cada eixo (daPasta), não do eixo inteiro.
      const plano = GC.eixosComResumo && GC.metasGoverno ? GC.eixosComResumo(GC.metasGoverno.lista(), { areas }).map((r) => (r.daPasta ? Object.assign({}, r.daPasta, { eixo: r.eixo }) : r)) : null;
      let orcamento = null;
      try { orcamento = GC.orcamento && GC.orcamento.execucao ? GC.orcamento.execucao(areas ? { areas } : {}).cidade : null; } catch (e) { orcamento = null; }
      return { resumido: true, plano, orcamento };
    }
    // O que abre sozinho ao entrar (um cartão só) é decidido junto com o "Desde a última visita", mais abaixo
    // (GC.cartaoDeEntrada em js/resumo-dia.js).
    // ---- Resumo da semana: na doca, ao lado do Resumo do dia (mesmo lugar, um por vez) ----
    const resumoSemana = GC.criarResumoSemana($('resumo-semana'), {
      aoAlternar: (aberto) => { if (aberto) { abrirDashboard(false); resumoDia.alternar(true); desdeVisita.alternar(true); atualizarResumoSemana(); } },
      aoAbrirSecretaria: (area) => app.rotas.ir({ tela: 'secretaria', area }),
      aoVerEntregas: (id) => {
        $('toggle-conquistas').checked = true; app.marcarCamadas();
        app.mapa.alternarConquistas(true);
        resumoSemana.alternar(true);
        app.noPainel(() => { subirAoMapa(); if (id) app.mapa.focarConquista(id); else app.mapa.visaoGeral(); });
      },
      aoPerguntar: (texto) => { app.abrirCopiloto(); app.perguntar(texto); },
    }, { botao: $('btn-resumo-semana') });
    function atualizarResumoSemana() {
      resumoSemana.atualizar(GC.resumoDaSemana({
        tendencias: GC.data.tendencias,
        conquistas: GC.data.conquistas,
        desempenho: GC.data.desempenho30d,
        areas: app.filtroAreas(),
        agora: GC.agora(),
      }));
    }

    // ---- Desde a sua última visita (js/desde-visita.js): o que mudou enquanto a pessoa esteve fora ----
    // A visita anterior é lida uma vez, ao abrir o painel; a de agora é gravada já (e de novo ao sair da página),
    // para a próxima visita comparar com esta. "Marcar tudo como visto" recomeça a contagem agora.
    const usuarioVisita = GC.usuarioAtual ? GC.usuarioAtual() : null;
    const visitaReg = GC.registroVisitaMapa({ cidade: GC.cidade ? GC.cidade.id : 'media', usuario: usuarioVisita ? usuarioVisita.id : 'demo' });
    const visitaAnterior = visitaReg.ler();
    let desdeVisitaT = visitaAnterior ? visitaAnterior.t : null;
    let fotoVisita = visitaAnterior ? visitaAnterior.ind : null;
    const fotoAgora = () => GC.fotoIndicadores(estadoIndicadores().indicadores);
    const desdeVisita = GC.criarDesdeVisita($('desde-visita'), {
      aoAlternar: (aberto) => { if (aberto) { abrirDashboard(false); resumoDia.alternar(true); resumoSemana.alternar(true); atualizarDesdeVisita(); } },
      aoAbrir: (id) => { if (store.buscar(id)) app.detalhar(id); },
      aoIndicador: (id) => app.rotas.ir({ tela: 'indicadores', alvo: id }),
      // Bairros com novas: dado agregado (contagem por bairro), como o data-destaque dos widgets.
      aoVerBairros: (bairros) => app.noPainel(() => {
        subirAoMapa();
        desdeVisita.alternar(true); // o cartão sai da frente dos bairros pintados
        app.mapa.mostrarCamada({ tipo: 'destaque', bairros, legenda: 'Bairros com ocorrências novas desde a sua última visita' });
      }),
      aoVisto: () => {
        desdeVisitaT = GC.agora();
        fotoVisita = fotoAgora();
        visitaReg.gravar(desdeVisitaT, fotoVisita);
        atualizarDesdeVisita();
      },
    }, { botao: $('btn-desde-visita'), contador: $('desde-visita-n') });
    const noRecorte = (o) => (!areasPerfil || areasPerfil.includes(o.area)) && GC.noFiltroGlobal(o, app.estadoFiltros());
    const dadosDesdeVisita = () => GC.desdeAUltimaVisita({
      // Mesmo recorte do mapa (filtros e pasta do perfil), com as resolvidas.
      ocorrencias: store.todas().filter(noRecorte),
      resolvidasRecentes: (GC.data.resolvidasRecentes || []).filter(noRecorte),
      indicadores: estadoIndicadores().indicadores,
      fotoIndicadores: fotoVisita,
      desde: desdeVisitaT,
      agora: GC.agora(),
    });
    function atualizarDesdeVisita() { if (!ehCidadao) desdeVisita.atualizar(dadosDesdeVisita()); }
    if (ehCidadao) $('btn-desde-visita').hidden = true;
    else {
      setTimeout(() => {
        visitaReg.gravar(GC.agora(), fotoAgora());
        const d = dadosDesdeVisita();
        desdeVisita.atualizar(d);
        // Uma porta de entrada: abre um cartão só (o Resumo do dia ou as novidades de quem ficou fora), ou nenhum
        // nos modos sem mapa, onde a porta é o Início.
        if (dashAberto || resumoDia.aberto() || resumoSemana.aberto()) return;
        const caixa = GC.visaoDe(perfil) === 'pasta' ? dadosResumoDia().caixa : null;
        const qual = GC.cartaoDeEntrada({
          modo: GC.modoDeUso ? GC.modoDeUso() : 'mapa', resumido: resumidoDoca(), visao: GC.visaoDe(perfil),
          caixaTotal: caixa ? caixa.total : 0, visitaAnteriorEm: visitaAnterior ? visitaAnterior.t : null, novidades: d.total, agora: GC.agora(),
          // A Ronda (js/ronda.js) é a porta do mapa quando a preferência está ligada e há alerta esperando.
          ronda: app.rondaNaEntradaPossivel ? app.rondaNaEntradaPossivel() : false,
        });
        if (qual === 'ronda') app.rondaNaEntrada();
        else if (qual === 'resumo') { resumoDia.alternar(false); atualizarResumoDia(); }
        else if (qual === 'desde') desdeVisita.alternar(false);
      }, 0);
      window.addEventListener('pagehide', () => visitaReg.gravar(GC.agora(), fotoAgora()));
    }

    // ---- Indicadores: catálogo com metas por porte de cidade (js/indicadores.js) ----
    const estadoIndicadores = () => ({
      cidade: (GC.cidade && GC.cidade.nome) || 'Vila Dourada',
      porte: (GC.cidade && (GC.cidade.porteMetas || GC.cidade.id)) || 'media',
      indicadores: GC.avaliarIndicadores(GC.contextoIndicadores(store, { preventivos: app.telas.gabinetes.ativos().map((g) => g.areaRiscoId).filter(Boolean) }), { area: areasPerfil ? areasPerfil[0] : null, publico: ehCidadao }),
      publico: ehCidadao,
      titulo: areasPerfil ? 'Indicadores da pasta' : null,
    });
    const telaIndicadores = GC.criarTelaIndicadores($('tela-indicadores'), {
      aoAbrir: (id) => app.rotas.ir({ tela: 'indicadores', alvo: id }),
      aoSecretaria: (area) => app.rotas.ir({ tela: 'secretaria', area }),
      aoPerguntar: (ind) => { app.abrirCopiloto(); app.perguntar(GC.perguntaIndicador(ind)); },
    });

    // ---- gaveta de Indicadores: abre só no clique ("Indicadores" na doca) e cobre a tela inteira ----
    // Abas Painel (widgets) e Fichas (catálogo, rota #/indicadores). É a porta do modo Mapa; nos modos sem mapa,
    // o Painel mora no Início e as Fichas numa tela (emprestarWidgets / emprestarFichas, abaixo).
    // A rodinha do mouse não rola mais a página: sobre o mapa, ela dá zoom.
    const palco = $('palco');
    const painelDash = $('dashboard');
    const btnDash = $('ir-dashboard');
    let dashAberto = false;
    let esconderDash = null;
    // O cidadão não tem widgets: a gaveta dele é só o catálogo público.
    let abaDash = ehCidadao ? 'metas' : 'widgets';
    // O seletor de visualização (#vistas) muda para o cabeçalho da gaveta enquanto ela está aberta: a mesma
    // peça (lista, salvar, gerenciar), só em outro lugar. Fechada a gaveta, volta para cima do mapa.
    const vistasEl = $('vistas');
    function moverVistas(naGaveta) {
      if (naGaveta) painelDash.querySelector('.dash-abas').after(vistasEl);
      else $('mapa-controles').before(vistasEl);
    }
    function escolherAba(aba) {
      if (ehCidadao) aba = 'metas';
      abaDash = aba;
      painelDash.dataset.aba = aba; // na aba Indicadores o seletor de visualização some (não muda nada lá)
      painelDash.querySelectorAll('.dash-aba').forEach((b) => {
        const sel = b.dataset.aba === aba;
        b.setAttribute('aria-selected', String(sel));
        b.tabIndex = sel ? 0 : -1;
        b.classList.toggle('ativo', sel);
      });
      $('widgets').hidden = aba !== 'widgets';
      $('tela-indicadores').hidden = aba !== 'metas';
      $('dash-editar').hidden = aba !== 'widgets' || ehCidadao;
      if (aba !== 'widgets' && app.widgetsUI.editando()) app.widgetsUI.alternarEdicao(false);
    }
    escolherAba(abaDash);
    // Trocar de aba: a aba Metas tem rota própria (#/indicadores), o Painel fica em #/painel.
    function irParaAba(aba) {
      if (aba === 'metas') app.rotas.ir({ tela: 'indicadores', alvo: null });
      else { if (app.rotas.atual().tela === 'indicadores') app.rotas.ir({ tela: 'painel' }); escolherAba('widgets'); }
      painelDash.scrollTop = 0;
    }
    painelDash.querySelectorAll('.dash-aba').forEach((b) => {
      b.onclick = () => irParaAba(b.dataset.aba);
      b.onkeydown = (ev) => {
        if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
        const outra = painelDash.querySelector(`.dash-aba:not([data-aba="${b.dataset.aba}"])`);
        irParaAba(outra.dataset.aba);
        outra.focus();
      };
    });
    function aplicarPalco() {
      // A gaveta cobre o mapa inteiro (ele não encolhe mais). A linha do tempo fecha e volta ao vivo, para o mapa
      // não ficar no passado escondido atrás da gaveta.
      palco.style.height = `${window.innerHeight / (GC.escalaTela ? GC.escalaTela() : 1)}px`;
      if (dashAberto && app.linhaTempo.aberta()) app.linhaTempo.fechar();
    }
    function abrirDashboard(valor = !dashAberto) {
      if (valor === dashAberto) return;
      dashAberto = valor;
      clearTimeout(esconderDash);
      moverVistas(valor);
      if (valor) {
        // O Painel e as Fichas podem estar emprestados ao Início e à tela #/indicadores: voltam para a gaveta.
        const vinhaDoInicio = !painelDash.contains($('widgets'));
        painelDash.append($('widgets'), $('tela-indicadores'));
        if (vinhaDoInicio && app.widgetsUI.redesenhar) app.widgetsUI.redesenhar(); // sem os blocos do Início
        $('widgets').setAttribute('role', 'tabpanel');
        $('tela-indicadores').setAttribute('role', 'tabpanel');
        escolherAba(abaDash);
        resumoDia.alternar(true);
        resumoSemana.alternar(true);
        desdeVisita.alternar(true);
        painelDash.hidden = false;
        painelDash.scrollTop = 0;
        requestAnimationFrame(() => corpo.classList.add('dash-aberto'));
      } else {
        if (app.widgetsUI.editando()) app.widgetsUI.alternarEdicao(false);
        corpo.classList.remove('dash-aberto');
        esconderDash = setTimeout(() => {
          if (dashAberto) return;
          painelDash.hidden = true;
          if (app.telas && app.telas.encaixarPainel) app.telas.encaixarPainel(); // o Painel volta ao Início, se ele estiver à vista
        }, 300);
      }
      btnDash.setAttribute('aria-expanded', String(valor));
      aplicarPalco();
      if (valor) $('dash-fechar').focus({ preventScroll: true });
    }
    // Fechar a gaveta na aba Metas também tira o #/indicadores do endereço.
    function fecharDashboard() {
      abrirDashboard(false);
      if (app.rotas.atual().tela === 'indicadores') app.rotas.ir({ tela: 'painel' });
    }
    GC.fecharDashboard = () => abrirDashboard(false); // telão e tour voltam ao mapa inteiro
    window.addEventListener('resize', aplicarPalco);
    aplicarPalco();
    function subirAoMapa() { if (dashAberto) fecharDashboard(); }
    // Nos modos sem mapa (js/uso.js), o Painel mora no Início e as Fichas na tela #/indicadores: a mesma peça,
    // só em outro lugar (como o seletor de visualização). Com a gaveta aberta, ela fica com as duas.
    function emprestarWidgets(destino) {
      const w = $('widgets');
      if (dashAberto || !destino || !w) return;
      const mudou = w.parentNode !== destino;
      if (mudou) destino.appendChild(w);
      w.hidden = false;
      w.removeAttribute('role'); // fora da gaveta não é painel de aba (volta ao abrir a gaveta)
      // Chegou ao Início: redesenha com os blocos dele (a gaveta não os mostra) e o conteúdo de agora.
      if (mudou && app.widgetsUI && app.widgetsUI.redesenhar) app.widgetsUI.redesenhar();
    }
    function emprestarFichas(destino) {
      if (dashAberto || !destino) return;
      const f = $('tela-indicadores');
      if (f.parentNode !== destino) destino.appendChild(f);
      f.hidden = false;
      f.removeAttribute('role');
    }
    // Antes de o Início se redesenhar (o innerHTML apagaria o #widgets junto), o Painel volta para a gaveta.
    function devolverWidgets() {
      const w = $('widgets');
      if (!w || painelDash.contains(w)) return;
      painelDash.insertBefore(w, painelDash.contains($('tela-indicadores')) ? $('tela-indicadores') : null);
      w.setAttribute('role', 'tabpanel');
      w.hidden = abaDash !== 'widgets';
    }
    // Fichas fora da tela (trocou de tela): param de se redesenhar a cada passo.
    function recolherFichas() {
      const f = $('tela-indicadores');
      if (!painelDash.contains(f)) f.hidden = true;
    }
    // Reabre na última aba usada (a aba Metas pela rota, para o endereço acompanhar).
    btnDash.onclick = () => { if (abaDash === 'metas') app.rotas.ir({ tela: 'indicadores', alvo: null }); else abrirDashboard(true); };
    $('dash-fechar').onclick = () => { fecharDashboard(); btnDash.focus(); };
    // Clique fora do resumo aberto (e fora do botão dele) fecha o cartão.
    document.addEventListener('click', (ev) => {
      // Alvo que saiu da página no próprio clique (o cartão se redesenhou) também conta como dentro.
      if (!ev.target.isConnected || $('doca').contains(ev.target) || $('gavetas').contains(ev.target)) return;
      if (resumoDia.aberto() && !resumidoDoca()) resumoDia.alternar(true);
      if (resumoSemana.aberto()) resumoSemana.alternar(true);
      if (desdeVisita.aberto()) desdeVisita.alternar(true);
    });

    // A cada render: indicadores (se a aba está à vista) e os dois resumos.
    function atualizar() {
      if (!$('tela-indicadores').hidden) telaIndicadores.atualizar(estadoIndicadores());
      atualizarResumoDia();
      atualizarResumoSemana();
      atualizarDesdeVisita();
    }

    return {
      atualizar, abrirDashboard, fecharDashboard, escolherAba, subirAoMapa, estadoIndicadores, telaIndicadores,
      emprestarWidgets, devolverWidgets, emprestarFichas, recolherFichas,
      resumoDia, resumoSemana, desdeVisita, btnDash, dadosResumoDia, abrirItemCaixa, abrirDestaque,
      sinais, esquecerSinais, dispensarSinal,
      dashAberto: () => dashAberto,
      abaDash: () => abaDash,
    };
  };
})(window.GC = window.GC || {});
