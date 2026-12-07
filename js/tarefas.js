(function (GC) {
  // Tarefas: o que alguém passa para uma secretaria fazer, ligado a uma temporada do calendário sazonal, a um alerta
  // (ocorrência), a um gabinete de crise ou a nada (avulsa). Só lógica, sem DOM; guardado em localStorage
  // (gc.tarefas.<cidade>) e relido antes de cada mudança, no molde dos pedidos de ajuda (js/ajudas.js).
  //
  // O gabinete de crise continua com a lista dele (js/crise.js): passar tarefa num gabinete usa
  // gabinetes.adicionarTarefa, e GC.tarefasUnificadas junta as duas listas para a tela #/tarefas e a caixa.
  // Quem passa e quem faz: GC.podeNaTarefa (js/perfil.js), chaves tarefa.* em js/permissoes.js.
  //
  // tarefa: { id, texto, area, responsavelId (null = a secretaria), prazoEm, contexto: { tipo, id, nome },
  //   status: 'a_fazer' | 'fazendo' | 'feita' | 'cancelada', criadaEm, criadaPor: { id, nome, area },
  //   feitaEm, evidencia, cobradaEm, respostaPendente, cobrancas, historico: [{ t, texto, quem, tipo? }],
  //   ultimaAtualizacaoEm, atualizacaoPedidaEm, duvida: { texto, t, quem } | null, esclarecidaEm, checklistId?,
  //   campo?: { checklistId, checkins, fotos, itens, pendencia, offline } }
  // Campo (spec 2026-11-18, fase 1): chegar (check-in), sair, anexarFoto/tirarFoto (a imagem em js/fotos-campo.js),
  // marcarItem do roteiro (js/checklists-campo.js) e concluir com pendência. Nenhum muda prazo.
  // Portal do servidor (spec 2026-11-17): quem faz dá notícia (atualizar), tira dúvida (duvidar) com quem passou, que
  // responde (esclarecer); quem acompanha pede notícia sem cobrar (pedirAtualizacao). Nenhum deles muda status ou prazo.

  const MIN = 60000;
  GC.CONTEXTOS_TAREFA = {
    temporada: { nome: 'Temporada', icone: 'calendar-month' },
    alerta: { nome: 'Alerta', icone: 'alert-triangle' },
    gabinete: { nome: 'Gabinete de crise', icone: 'building-community' },
    avulsa: { nome: 'Avulsa', icone: 'clipboard-list' },
    // "Pedir atualização" de uma fonte de dados (tela #/fontes, js/fontes-dados.js): id = a fonte.
    fonte: { nome: 'Fonte de dados', icone: 'database' },
    // Aviso da Maia (js/ia/sinais.js): id = o do sinal. Com a demanda aberta, o sinal sai da lista.
    sinal: { nome: 'Aviso da Maia', icone: 'radar' },
  };
  GC.STATUS_TAREFA = { a_fazer: 'A fazer', fazendo: 'Em andamento', feita: 'Feita', cancelada: 'Cancelada' };
  // Prazos prontos do formulário (minutos a partir de agora). "Até uma data" fica no próprio formulário.
  GC.PRAZOS_TAREFA = [
    [120, 'Em 2 horas'], [240, 'Em 4 horas'], [480, 'Em 8 horas'], [1440, 'Em 1 dia'], [3 * 1440, 'Em 3 dias'],
    [7 * 1440, 'Em 1 semana'], [14 * 1440, 'Em 2 semanas'], [30 * 1440, 'Em 1 mês'],
  ];
  GC.LIMITES_TAREFA = { texto: 160, resposta: 300, prazoMinMin: 30, prazoMaxDias: 400 };
  GC.ERROS_TAREFA = {
    texto: 'Diga o que precisa ser feito.',
    area: 'Escolha a secretaria.',
    responsavel: 'Essa pessoa não é da secretaria escolhida.',
    prazo: 'O prazo vai de 30 minutos a pouco mais de um ano.',
    contexto: 'Escolha a que a demanda está ligada.',
    estado: 'Essa demanda já mudou. Atualize a tela.',
    evidencia: 'Conte o que foi feito.',
    resposta: 'Escreva a resposta à cobrança.',
    atualizacao: 'Conte como está a demanda.',
    duvida: 'Escreva a sua dúvida.',
    esclarecimento: 'Escreva a resposta à dúvida.',
    duvida_aberta: 'Já há uma dúvida esperando resposta.',
    ja_pedida: 'A notícia já foi pedida. Espere a resposta.',
    motivo: 'Diga o motivo.',
    permissao: 'Você não pode fazer isso nesta demanda.',
    nao_encontrada: 'Essa demanda não existe mais.',
    gabinete: 'Esse gabinete não está mais aberto.',
    pendencia_campo: 'Falta o que o roteiro de campo pede. Diga o motivo para concluir mesmo assim.',
    sem_roteiro: 'Esta demanda não tem roteiro de campo.',
    teto_fotos: 'Já tem 4 fotos neste momento. Tire uma antes de pôr outra.',
    foto: 'Não deu para guardar a foto.',
    item: 'Esse item não está no roteiro.',
    custo: 'Diga o valor e escolha o programa que paga.',
  };

  // "Gera gasto?" (spec docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md, decisão 9): a
  // ordem que custa diz quanto e de que programa sai. Nunca barra a ordem: sem disponível, sai com semOrcamento (o
  // retrato da hora), e o que for feito sem empenho até 31/12 vira despesa de exercícios anteriores (GC.ordensCusto).
  // d: { valorMi, programa } → { ok, custo } | falha('custo'). area: a pasta da demanda (o programa tem de ser dela).
  GC.validarCustoOrdem = function (d, area, quem = {}, em = Date.now()) {
    const valorMi = Math.round(Number(d && d.valorMi) * 100) / 100;
    const prog = GC.orcamento && GC.orcamento.programa && d ? GC.orcamento.programa(d.programa) : null;
    if (!(valorMi > 0) || !prog || prog.area !== area) return { ok: false, motivo: 'custo' };
    return {
      ok: true,
      custo: { valorMi, programa: prog.id, disponivelNaHoraMi: prog.disponivelMi, semOrcamento: valorMi > prog.disponivelMi + 1e-9, informadoPor: { id: quem.id || null, nome: quem.nome || '' }, em, empenhado: null },
    };
  };

  const limpo = (t, max) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, max);
  const falha = (motivo) => ({ ok: false, motivo });
  const aberta = (t) => t.status === 'a_fazer' || t.status === 'fazendo';
  GC.tarefaAberta = aberta;
  GC.tarefaAtrasada = (t, agora = GC.agora ? GC.agora() : Date.now()) => aberta(t) && agora > t.prazoEm;

  // "vence em 2 dias", "atrasada há 3 h", "feita há 1 dia".
  GC.prazoTarefaTexto = function (t, agora = GC.agora ? GC.agora() : Date.now()) {
    const tt = (ms) => (GC.tempoTexto ? GC.tempoTexto(Math.max(1, Math.round(ms / MIN))) : `${Math.max(1, Math.round(ms / MIN))} min`);
    if (t.status === 'feita') return `feita há ${tt(agora - (t.feitaEm || agora))}`;
    if (t.status === 'cancelada') return 'cancelada';
    return agora > t.prazoEm ? `atrasada há ${tt(agora - t.prazoEm)}` : `vence em ${tt(t.prazoEm - agora)}`;
  };

  // Onde é a demanda: o local escrito por quem passou ou, se está ligada a um alerta, o lugar da ocorrência.
  // { texto, bairro, coords: [lat, lng] | null } ou null. O check-in de campo mede a distância até coords.
  GC.pontoDaDemanda = function (t) {
    const bairros = (GC.data && GC.data.bairros) || [];
    const bairro = (id) => bairros.find((b) => b.id === id);
    if (t.local) {
      const b = bairro(t.local.bairroId);
      return { texto: t.local.texto, bairro: b ? b.nome : '', coords: b ? b.centro : null };
    }
    if (t.contexto && t.contexto.tipo === 'alerta') {
      const o = [...((GC.data && GC.data.ocorrencias) || []), ...((GC.data && GC.data.ocorrenciasExtras) || [])].find((x) => x.id === t.contexto.id);
      if (o) {
        const b = bairro(o.bairroId);
        return { texto: o.titulo, bairro: b ? b.nome : '', coords: o.lat != null ? [o.lat, o.lng] : b ? b.centro : null };
      }
    }
    return null;
  };
  // Distância em metros entre [lat, lng] e [lat, lng].
  GC.distanciaM = function (a, b) {
    const r = Math.PI / 180;
    const dLat = (b[0] - a[0]) * r;
    const dLng = (b[1] - a[1]) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
  };
  // Centro da cidade: a média dos centros dos bairros. GPS a mais de 30 km daqui vira check-in simulado (a cidade é
  // fictícia sobre coordenadas reais: na demonstração, o aparelho está quase sempre longe).
  GC.CAMPO_LONGE_DA_CIDADE_M = 30000;
  GC.centroDaCidade = function () {
    const cs = ((GC.data && GC.data.bairros) || []).map((b) => b.centro).filter(Boolean);
    if (!cs.length) return null;
    return [cs.reduce((s, c) => s + c[0], 0) / cs.length, cs.reduce((s, c) => s + c[1], 0) / cs.length];
  };

  GC.criarTarefas = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.tarefas' } = {}) {
    const memoria = {};
    const A = armazenamento || {
      ler: (k) => memoria[k],
      gravar: (k, v) => { if (v == null) delete memoria[k]; else memoria[k] = JSON.parse(JSON.stringify(v)); },
    };
    const ler = () => { const v = A.ler(chave); return v && Array.isArray(v.lista) ? v : { seq: 0, lista: [] }; };
    let estado = ler();
    const ouvintes = new Set();
    const emitir = (tipo, t) => ouvintes.forEach((fn) => fn({ tipo, tarefa: t }));
    const gravar = () => A.gravar(chave, estado);
    const nota = (t, texto, quem, tipo) => { t.historico.push(Object.assign({ t: agora(), texto, quem: quem || '' }, tipo ? { tipo } : {})); };

    // Confere os campos de uma tarefa nova. d: { texto, area, responsavelId, prazoEm, contexto: { tipo, id, nome } }.
    function validar(d) {
      const L = GC.LIMITES_TAREFA;
      const texto = limpo(d.texto, L.texto);
      if (!texto) return falha('texto');
      if (!((GC.data && GC.data.areas) || []).some((a) => a.id === d.area)) return falha('area');
      const responsavelId = d.responsavelId || null;
      const podemReceber = GC.responsaveisDemanda || GC.responsaveisPlano;
      if (responsavelId && !(podemReceber ? podemReceber(d.area) : []).some((u) => u.id === responsavelId)) return falha('responsavel');
      const prazoEm = Math.round(Number(d.prazoEm));
      const t = agora();
      if (!(prazoEm >= t + L.prazoMinMin * MIN - MIN && prazoEm <= t + L.prazoMaxDias * 1440 * MIN)) return falha('prazo');
      const c = d.contexto || { tipo: 'avulsa' };
      if (!GC.CONTEXTOS_TAREFA[c.tipo] || c.tipo === 'gabinete' || (c.tipo !== 'avulsa' && !c.id)) return falha('contexto');
      const dados = { texto, area: d.area, responsavelId, prazoEm, contexto: c.tipo === 'avulsa' ? { tipo: 'avulsa', id: null, nome: '' } : { tipo: c.tipo, id: String(c.id), nome: limpo(c.nome, 120) } };
      // Opcionais: onde é (endereço e bairro) e o que fazer em mais palavras. O portal do servidor mostra os dois.
      const lugar = d.local || {};
      const local = { texto: limpo(lugar.texto, 160), bairroId: ((GC.data && GC.data.bairros) || []).some((b) => b.id === lugar.bairroId) ? lugar.bairroId : null };
      if (local.texto || local.bairroId) dados.local = local;
      const detalhe = limpo(d.detalhe, 600);
      if (detalhe) dados.detalhe = detalhe;
      // Roteiro de campo escolhido por quem passou (js/checklists-campo.js); 'nenhum' = trabalho de escritório.
      // Sem escolha, GC.checklistDaDemanda sugere na hora.
      if (d.checklistId && (d.checklistId === GC.SEM_ROTEIRO || (GC.CHECKLISTS_CAMPO && GC.CHECKLISTS_CAMPO[d.checklistId]))) dados.checklistId = d.checklistId;
      // Custo da ordem (opcional): valor e programa da pasta.
      if (d.custo) {
        const c = GC.validarCustoOrdem(d.custo, d.area, d.quem || {}, t);
        if (!c.ok) return c;
        dados.custo = c.custo;
      }
      return { ok: true, dados };
    }

    function passar(d, quem = {}) {
      estado = ler();
      const v = validar(Object.assign({}, d || {}, { quem }));
      if (!v.ok) return v;
      const t = Object.assign({ id: `tf-${++estado.seq}` }, v.dados, {
        status: 'a_fazer', criadaEm: agora(), criadaPor: { id: quem.id || null, nome: quem.nome || '', area: quem.area || null },
        feitaEm: null, evidencia: '', cobradaEm: null, respostaPendente: false, cobrancas: 0, historico: [],
      });
      nota(t, 'Demanda passada', quem.nome);
      estado.lista.push(t);
      gravar();
      emitir('passar', t);
      return { ok: true, tarefa: t };
    }

    function mudar(id, fn, evento) {
      estado = ler();
      const t = estado.lista.find((x) => x.id === id);
      if (!t) return falha('nao_encontrada');
      const r = fn(t) || { ok: true };
      if (!r.ok) return r;
      gravar();
      emitir(evento, t);
      return { ok: true, tarefa: t };
    }

    const iniciar = (id, quem = {}) => mudar(id, (t) => {
      if (t.status !== 'a_fazer') return falha('estado');
      t.status = 'fazendo';
      nota(t, 'Começou', quem.nome);
      return null;
    }, 'iniciar');

    // opcoes: { campo (quem conclui está no campo: o portal do servidor), motivoPendencia }. Com roteiro de campo e
    // quem faz concluindo (pelo portal, ou depois de um gesto de campo), item obrigatório sem fazer pede o motivo:
    // sem ele, { ok: false, motivo: 'pendencia_campo', faltam }; com ele, conclui e grava t.campo.pendencia.
    // Nada trava o serviço. Demanda sem roteiro (escritório) conclui como sempre.
    const concluir = (id, evidencia, quem = {}, opcoes = {}) => {
      let faltam = null;
      const r = mudar(id, (t) => {
        if (!aberta(t)) return falha('estado');
        const e = limpo(evidencia, GC.LIMITES_TAREFA.resposta);
        if (!e) return falha('evidencia');
        const quemFaz = !!quem.id && quem.id === t.responsavelId;
        const sit = GC.situacaoCampo && (opcoes.campo || (t.campo && quemFaz)) ? GC.situacaoCampo(t) : null;
        let pendencia = null;
        if (sit && sit.faltam.length) {
          const m = limpo(opcoes.motivoPendencia, GC.LIMITES_TAREFA.resposta);
          if (!m) { faltam = sit.faltam.map((i) => ({ id: i.id, texto: i.texto, curto: i.curto || null, exige: i.exige || null })); return falha('pendencia_campo'); }
          pendencia = { itens: sit.faltam.map((i) => i.id), motivo: m, t: agora() };
        }
        if (sit) {
          const c = garantirCampo(t);
          const ultimo = c.checkins[c.checkins.length - 1];
          if (ultimo && !ultimo.saidaEm) ultimo.saidaEm = agora();
          c.pendencia = pendencia;
        }
        Object.assign(t, { status: 'feita', feitaEm: agora(), evidencia: e, respostaPendente: false, atualizacaoPedidaEm: null });
        nota(t, `Feita: ${e}`, quem.nome);
        if (pendencia) nota(t, `Concluída com pendência (${GC.textoFaltamCampo(sit.faltam)}): ${pendencia.motivo}`, quem.nome, 'campo');
        return null;
      }, 'concluir');
      return faltam ? Object.assign(r, { faltam }) : r;
    };

    // ---------- Campo (portal do servidor, spec 2026-11-18) ----------
    // O bloco t.campo nasce no primeiro gesto de campo e fixa o roteiro. Nenhum gesto de campo muda prazo.
    function garantirCampo(t) {
      if (!t.campo) {
        const roteiro = GC.checklistDaDemanda ? GC.checklistDaDemanda(t) : null;
        t.campo = { checklistId: roteiro ? roteiro.id : null, checkins: [], fotos: [], itens: {}, pendencia: null, offline: [] };
      }
      return t.campo;
    }
    const comecar = (t, quem) => {
      if (t.status !== 'a_fazer') return;
      t.status = 'fazendo';
      nota(t, 'Começou', quem.nome);
    };

    // Check-in: { lat, lng, precisaoM, modo: 'gps' | 'manual' }. GPS longe da cidade vira 'simulado' e grava o
    // ponto da demanda. Começa a demanda se ela estava "A fazer". Pode haver mais de um (a equipe volta outro dia).
    const chegar = (id, local = {}, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      const ponto = GC.pontoDaDemanda(t);
      const alvo = ponto && ponto.coords;
      let modo = local.modo === 'gps' && Number.isFinite(local.lat) && Number.isFinite(local.lng) ? 'gps' : 'manual';
      let lat = modo === 'gps' ? local.lat : null;
      let lng = modo === 'gps' ? local.lng : null;
      const centro = GC.centroDaCidade();
      if (modo === 'gps' && centro && GC.distanciaM([lat, lng], centro) > GC.CAMPO_LONGE_DA_CIDADE_M) {
        modo = 'simulado';
        [lat, lng] = alvo || centro;
      }
      const distanciaM = modo === 'gps' && alvo ? GC.distanciaM([lat, lng], alvo) : modo === 'simulado' && alvo ? 0 : null;
      const precisaoM = modo === 'gps' && Number.isFinite(local.precisaoM) ? Math.round(local.precisaoM) : null;
      const c = garantirCampo(t);
      const anterior = c.checkins[c.checkins.length - 1];
      if (anterior && !anterior.saidaEm) anterior.saidaEm = agora();
      c.checkins.push({ t: agora(), quem: quem.nome || '', quemId: quem.id || null, lat, lng, precisaoM, distanciaM, modo, saidaEm: null });
      comecar(t, quem);
      const onde = modo === 'simulado' ? ' (local simulado: o GPS estava fora da cidade)' : modo === 'manual' ? ' (sem localização)' : distanciaM != null ? ` a ${distanciaM} m do ponto` : '';
      nota(t, `Chegou ao local${onde}`, quem.nome, 'campo');
      return null;
    }, 'campo');

    const sair = (id, quem = {}) => mudar(id, (t) => {
      const c = t.campo;
      const ultimo = c && c.checkins[c.checkins.length - 1];
      if (!aberta(t) || !ultimo || ultimo.saidaEm) return falha('estado');
      ultimo.saidaEm = agora();
      nota(t, 'Saiu do local', quem.nome, 'campo');
      return null;
    }, 'campo');

    // A imagem já foi guardada (GC.fotosCampo.guardar); aqui vai só a referência. Até 4 por momento.
    const anexarFoto = (id, { fotoId, momento, legenda } = {}, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      if (!fotoId) return falha('foto');
      if (!GC.MOMENTOS_FOTO || !GC.MOMENTOS_FOTO[momento]) return falha('foto');
      const c = garantirCampo(t);
      if (c.fotos.filter((f) => f.momento === momento).length >= (GC.LIMITES_FOTOS_CAMPO ? GC.LIMITES_FOTOS_CAMPO.porMomento : 4)) return falha('teto_fotos');
      if (c.fotos.some((f) => f.id === fotoId)) return falha('foto');
      c.fotos.push({ id: String(fotoId), momento, t: agora(), quem: quem.nome || '', quemId: quem.id || null, legenda: limpo(legenda, 120) });
      comecar(t, quem);
      nota(t, `Foto de ${GC.MOMENTOS_FOTO[momento].toLowerCase()}`, quem.nome, 'campo');
      return null;
    }, 'campo');

    // Só quem anexou, e só com a demanda aberta. A imagem sai do aparelho por quem chamou (GC.fotosCampo.remover).
    const tirarFoto = (id, fotoId, quem = {}) => mudar(id, (t) => {
      if (!aberta(t) || !t.campo) return falha('estado');
      const f = t.campo.fotos.find((x) => x.id === fotoId);
      if (!f) return falha('nao_encontrada');
      if (f.quemId && f.quemId !== quem.id) return falha('permissao');
      t.campo.fotos = t.campo.fotos.filter((x) => x.id !== fotoId);
      nota(t, `Tirou a foto de ${GC.MOMENTOS_FOTO[f.momento].toLowerCase()}`, quem.nome, 'campo');
      return null;
    }, 'campo');

    // Marcar um item do roteiro (os de foto e check-in se marcam sozinhos). Não vai ao histórico.
    const marcarItem = (id, itemId, feito, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      const roteiro = GC.checklistDaDemanda ? GC.checklistDaDemanda(t) : null;
      if (!roteiro) return falha('sem_roteiro');
      const item = roteiro.itens.find((i) => i.id === itemId);
      if (!item || item.exige) return falha('item');
      const c = garantirCampo(t);
      if (feito) c.itens[itemId] = { feito: true, t: agora(), quem: quem.nome || '' };
      else delete c.itens[itemId];
      comecar(t, quem);
      return null;
    }, 'campo');

    // Quem acompanha viu a conclusão com pendência (abriu pela caixa): sai da caixa. Não vai ao histórico.
    const verPendencia = (id, quem = {}) => mudar(id, (t) => {
      const p = t.campo && t.campo.pendencia;
      if (!p || p.vistaEm) return falha('estado');
      Object.assign(p, { vistaEm: agora(), vistaPor: quem.nome || '' });
      return null;
    }, 'campo');

    const cancelar =(id, motivo, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      const m = limpo(motivo, GC.LIMITES_TAREFA.resposta);
      if (!m) return falha('motivo');
      Object.assign(t, { status: 'cancelada', respostaPendente: false });
      nota(t, `Cancelada: ${m}`, quem.nome);
      return null;
    }, 'cancelar');

    // A cobrança espera a resposta de quem faz (nada responde sozinho).
    const cobrar = (id, quem = {}) => mudar(id, (t) => {
      if (!aberta(t) || t.respostaPendente) return falha('estado');
      Object.assign(t, { cobradaEm: agora(), respostaPendente: true, cobrancas: (t.cobrancas || 0) + 1 });
      nota(t, 'Cobrou', quem.nome);
      return null;
    }, 'cobrar');

    const responder = (id, texto, quem = {}) => mudar(id, (t) => {
      if (!t.respostaPendente) return falha('estado');
      const r = limpo(texto, GC.LIMITES_TAREFA.resposta);
      if (!r) return falha('resposta');
      t.respostaPendente = false;
      nota(t, `Respondeu à cobrança: ${r}`, quem.nome);
      return null;
    }, 'responder');

    const remarcar = (id, prazoEm, motivo, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      const p = Math.round(Number(prazoEm));
      if (!(p > agora())) return falha('prazo');
      const m = limpo(motivo, GC.LIMITES_TAREFA.resposta);
      if (!m) return falha('motivo');
      const de = t.prazoEm;
      t.prazoEm = p;
      nota(t, `Prazo mudou (${new Date(de).toLocaleDateString('pt-BR')} → ${new Date(p).toLocaleDateString('pt-BR')}): ${m}`, quem.nome);
      return null;
    }, 'remarcar');

    // Custo da ordem depois de passada (quem passou ou a pasta, fase 2: GC.podeNaDEA/ordem.custo) e o empenho, que
    // tira a ordem do risco de virar DEA. Nenhum dos dois muda status nem prazo.
    const informarCusto = (id, d, quem = {}) => mudar(id, (t) => {
      if (t.status === 'cancelada') return falha('estado');
      const c = GC.validarCustoOrdem(d, t.area, quem, agora());
      if (!c.ok) return c;
      t.custo = c.custo;
      nota(t, `Custo informado: R$ ${c.custo.valorMi.toLocaleString('pt-BR')} mi${c.custo.semOrcamento ? ', sem disponível no programa' : ''}`, quem.nome);
      return null;
    }, 'custo');
    const marcarEmpenhada = (id, quem = {}) => mudar(id, (t) => {
      if (!t.custo || t.custo.empenhado) return falha('estado');
      t.custo.empenhado = { quem: quem.id || null, quemNome: quem.nome || '', em: agora() };
      nota(t, 'Gasto empenhado', quem.nome);
      return null;
    }, 'empenhar');

    // Notícia do andamento: não muda status nem prazo; atende o pedido de notícia, se havia um.
    const atualizar = (id, texto, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      const a = limpo(texto, GC.LIMITES_TAREFA.resposta);
      if (!a) return falha('atualizacao');
      Object.assign(t, { ultimaAtualizacaoEm: agora(), atualizacaoPedidaEm: null });
      nota(t, a, quem.nome, 'atualizacao');
      return null;
    }, 'atualizar');

    // Quem faz pergunta a quem passou (uma dúvida por vez). Não pausa o prazo.
    const duvidar = (id, texto, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      if (t.duvida) return falha('duvida_aberta');
      const d = limpo(texto, GC.LIMITES_TAREFA.resposta);
      if (!d) return falha('duvida');
      t.duvida = { texto: d, t: agora(), quem: quem.nome || '' };
      nota(t, `Dúvida: ${d}`, quem.nome, 'duvida');
      return null;
    }, 'duvidar');

    const esclarecer = (id, texto, quem = {}) => mudar(id, (t) => {
      if (!t.duvida) return falha('estado');
      const r = limpo(texto, GC.LIMITES_TAREFA.resposta);
      if (!r) return falha('esclarecimento');
      Object.assign(t, { duvida: null, esclarecidaEm: agora() });
      nota(t, `Resposta à dúvida: ${r}`, quem.nome, 'esclarecimento');
      return null;
    }, 'esclarecer');

    // Pedir notícia sem cobrar: fica pendente até quem faz atualizar (ou concluir).
    const pedirAtualizacao = (id, quem = {}) => mudar(id, (t) => {
      if (!aberta(t)) return falha('estado');
      if (t.atualizacaoPedidaEm) return falha('ja_pedida');
      t.atualizacaoPedidaEm = agora();
      nota(t, 'Pediu notícia do andamento', quem.nome, 'pedido');
      return null;
    }, 'pedir_atualizacao');

    const lista = () => estado.lista.slice();
    const buscar = (id) => estado.lista.find((t) => t.id === id) || null;
    const doContexto = (tipo, id) => estado.lista.filter((t) => t.contexto.tipo === tipo && t.contexto.id === String(id));

    return {
      passar, iniciar, concluir, cancelar, cobrar, responder, remarcar, informarCusto, marcarEmpenhada, atualizar, duvidar, esclarecer, pedirAtualizacao, validar, lista, buscar, doContexto,
      chegar, sair, anexarFoto, tirarFoto, marcarItem, verPendencia,
      recarregar() { estado = ler(); emitir('recarga', null); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };

  // As tarefas do registro e as dos gabinetes numa lista só, no mesmo formato. As do gabinete trazem
  // origem 'gabinete' e são feitas na sala (a tela leva até ela). gabinetes: o registro de js/crise.js (ou null).
  const STATUS_GABINETE = { a_fazer: 'a_fazer', em_andamento: 'fazendo', concluida: 'feita', cancelada: 'cancelada' };
  GC.tarefasUnificadas = function ({ tarefas = GC.tarefas, gabinetes = null } = {}) {
    const doRegistro = tarefas ? tarefas.lista().map((t) => Object.assign({ origem: 'registro' }, t)) : [];
    const lista = gabinetes && gabinetes.todos ? gabinetes.todos() : [];
    const doGabinete = lista.flatMap((g) => (g.tarefas || []).map((t) => ({
      origem: 'gabinete', id: `${g.id}:${t.id}`, gabineteId: g.id, tarefaGabineteId: t.id,
      texto: t.texto, area: t.area, responsavelId: t.responsavelId || null, // passada a um servidor da sala
      prazoEm: (t.criadaEm || g.abertoEm || 0) + (t.prazoMin || 0) * MIN,
      contexto: { tipo: 'gabinete', id: g.id, nome: g.titulo },
      // Gabinete encerrado: o que ficou aberto não cobra mais ninguém.
      status: g.encerradoEm && !['concluida', 'cancelada'].includes(t.status) ? 'cancelada' : (STATUS_GABINETE[t.status] || 'a_fazer'),
      criadaEm: t.criadaEm, criadaPor: { id: null, nome: 'Gabinete de crise', area: null },
      feitaEm: t.concluidaEm || null, evidencia: '', cobradaEm: t.cobradaEm || null, respostaPendente: !!t.respostaPendente,
      cobrancas: t.cobrancas || 0, historico: [],
    })));
    return [...doRegistro, ...doGabinete];
  };

  // Instância do navegador, por cidade. Sem localStorage (testes), só memória.
  const local = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  GC.CHAVE_TAREFAS = `gc.tarefas.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.tarefas = GC.criarTarefas(local ? {
    chave: GC.CHAVE_TAREFAS,
    armazenamento: {
      ler(k) { try { return JSON.parse(local.getItem(k)); } catch (e) { return null; } },
      gravar(k, v) { try { if (v == null) local.removeItem(k); else local.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    },
  } : { chave: GC.CHAVE_TAREFAS });
})(window.GC = window.GC || {});
