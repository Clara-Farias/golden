(function (GC) {
  // Conta simulada do morador no Portal do Cidadão (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // "Entrar com a conta da Prefeitura · demonstração": o morador escolhe uma pessoa fictícia (js/data-cidadaos.js)
  // ou cria uma conta de teste (só nome e bairro). Sem CPF, senha, e-mail ou telefone.
  // A conta mora só neste aparelho (gc.contaCidadao.<cidade>); o painel nunca lê esta chave. Os registros
  // compartilhados (pedidos, ouvidoria) levam só o contaId (pseudônimo cid-…).
  // Avisos de andamento são derivados dos registros (GC.notificacoesCidadao): a conta guarda só o que já foi lido.
  // Só lógica, sem DOM. Sem localStorage (modo privado), vale só nesta visita (persistente: false).

  const texto = (t) => String(t == null ? '' : t).trim();
  const falha = (motivo) => ({ ok: false, motivo });
  const MAX_LIDAS = 200;

  // pedidos e ouvidoria: os registros compartilhados (GC.pedidos, GC.ouvidoria), lidos na hora da chamada.
  GC.criarContaCidadao = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.contaCidadao', pedidos = () => GC.pedidos, ouvidoria = () => GC.ouvidoria, outros = () => [GC.agendamentos, GC.creche, GC.participacao, GC.avisosCelular] } = {}) {
    const memoria = {};
    const A = armazenamento || {
      ler: (k) => memoria[k],
      gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); },
    };
    const ouvintes = new Set();
    const emitir = (tipo) => ouvintes.forEach((fn) => fn({ tipo }));
    const ler = () => { const v = A.ler(chave); return v && v.contas ? v : { atual: null, contas: {} }; };
    const gravar = (s) => { A.gravar(chave, s); emitir('mudou'); };
    const pessoas = () => (GC.data && GC.data.cidadaos) || [];
    const bairroValido = (id) => !!(GC.data && GC.data.bairros.some((b) => b.id === id));

    function entrarNa(s, conta) {
      s.contas[conta.id] = conta;
      s.atual = conta.id;
      conta.ultimaEntrada = agora();
      gravar(s);
      // Os pedidos feitos neste aparelho antes de entrar passam a ser da conta.
      const pd = pedidos();
      if (pd && pd.vincularConta) pd.vincularConta(conta.id);
      return { ok: true, conta };
    }

    return {
      pessoas,
      atual() { const s = ler(); return (s.atual && s.contas[s.atual]) || null; },
      // Entra como uma pessoa da demonstração (ou volta a uma conta de teste já criada neste aparelho).
      entrar(id) {
        const s = ler();
        const p = pessoas().find((x) => x.id === id);
        const conta = s.contas[id] || (p ? { id: p.id, nome: p.nome, bairroId: p.bairroId, criadaEm: agora(), demonstracao: true, lidas: [] } : null);
        if (!conta) return falha('conta');
        return entrarNa(s, conta);
      },
      // Conta de teste: só nome e bairro.
      criarTeste({ nome, bairroId } = {}) {
        const n = texto(nome).replace(/\s+/g, ' ');
        if (n.length < 2 || n.length > 40) return falha('nome');
        if (!bairroValido(bairroId)) return falha('bairro');
        const s = ler();
        let id = `cid-t${agora().toString(36)}`;
        while (s.contas[id]) id += 'x';
        return entrarNa(s, { id, nome: n, bairroId, criadaEm: agora(), demonstracao: true, teste: true, lidas: [] });
      },
      // As contas de teste já criadas neste aparelho (para voltar a elas).
      contasDeTeste() { return Object.values(ler().contas).filter((c) => c.teste); },
      sair() { const s = ler(); if (!s.atual) return false; s.atual = null; gravar(s); return true; },
      marcarLida(chaveAviso) {
        const s = ler();
        const c = s.atual && s.contas[s.atual];
        if (!c || c.lidas.includes(chaveAviso)) return false;
        c.lidas = c.lidas.concat(chaveAviso).slice(-MAX_LIDAS);
        gravar(s);
        return true;
      },
      marcarTodasLidas(chaves) {
        const s = ler();
        const c = s.atual && s.contas[s.atual];
        if (!c) return 0;
        const novas = (chaves || []).filter((k) => !c.lidas.includes(k));
        if (!novas.length) return 0;
        c.lidas = c.lidas.concat(novas).slice(-MAX_LIDAS);
        gravar(s);
        return novas.length;
      },
      // Apaga a conta deste aparelho e tira o contaId dos registros compartilhados: o que já foi feito fica anônimo.
      apagarMeusDados() {
        const s = ler();
        const id = s.atual;
        if (!id) return falha('conta');
        const pd = pedidos();
        const ov = ouvidoria();
        const r = { ok: true, pedidos: pd && pd.desvincularConta ? pd.desvincularConta(id) : 0, manifestacoes: ov && ov.tirarConta ? ov.tirarConta(id) : 0 };
        // Agendamentos e creche (fase 2): ficam sem dono; a vaga continua ocupada até o dia.
        r.outros = (outros() || []).filter((x) => x && x.tirarConta).reduce((n, x) => n + x.tirarConta(id), 0);
        delete s.contas[id];
        s.atual = null;
        gravar(s);
        return r;
      },
      persistente: !!armazenamento,
      recarregar() { emitir('recarga'); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };

  // Avisos de andamento para a conta: um por pedido e por manifestação, na situação de agora. Cada aviso tem uma
  // chave fixa (tipo:protocolo:situação); "lida" vem da lista da conta. Devolve { avisos, naoLidas }, o mais novo primeiro.
  // fontes: { pedidos, ouvidoria } (os registros).
  const FRASE_PEDIDO = {
    encaminhado: (tp, p) => `Seu pedido de ${tp} foi encaminhado: ${String(p.detalhe || '').replace(/^./, (c) => c.toLowerCase())}`,
    em_campo: (tp) => `Seu pedido de ${tp} está em campo: a equipe chegou ao local`,
    resolvido: (tp) => `Seu pedido de ${tp} foi resolvido. Conte como foi o atendimento`,
  };
  GC.notificacoesCidadao = function (conta, { pedidos = GC.pedidos, ouvidoria = GC.ouvidoria, agendamentos = GC.agendamentos, participacao = GC.participacao, hoje = (GC.relogio && GC.relogio.hoje) } = {}) {
    if (!conta) return { avisos: [], naoLidas: 0 };
    const lidas = new Set(conta.lidas || []);
    const avisos = [];
    (pedidos && pedidos.daConta ? pedidos.daConta(conta.id) : []).forEach((m) => {
      const p = m.ponto;
      if (!p || !FRASE_PEDIDO[p.situacao]) return;
      const tp = String((GC.tipoPedido && GC.tipoPedido(p.tipo) || { nome: p.tipo }).nome).toLowerCase();
      if (p.situacao === 'resolvido' && m.avaliacao) return; // já avaliou: nada pendente
      // Reaberto pelo prefeito: a situação se repete, então a chave leva a vez (o aviso volta a ser não lido).
      avisos.push({ chave: `ped:${m.protocolo}:${p.situacao}${p.reaberturas ? `:r${p.reaberturas}` : ''}`, tipo: 'pedido', situacao: p.situacao, protocolo: m.protocolo, t: p.situacaoEm || m.criadoEm,
        texto: FRASE_PEDIDO[p.situacao](tp, p), href: `#/pedidos/${m.protocolo}`, icone: p.situacao === 'resolvido' ? 'circle-check' : 'tool' });
    });
    (ouvidoria && ouvidoria.daConta ? ouvidoria.daConta(conta.id) : []).forEach((m) => {
      const sec = GC.secretariaDaArea(m.area);
      const href = `#/ouvidoria/${m.protocolo}`;
      if (m.situacao === 'respondida') {
        avisos.push({ chave: `ouv:${m.protocolo}:respondida`, tipo: 'ouvidoria', situacao: m.situacao, protocolo: m.protocolo, t: m.resposta.em,
          texto: `A ${sec} respondeu à sua manifestação. Conte se a resposta ajudou`, href, icone: 'message-reply' });
      } else if (m.situacao === 'na_secretaria' && m.prorrogadaEm) {
        avisos.push({ chave: `ouv:${m.protocolo}:prorrogada`, tipo: 'ouvidoria', situacao: m.situacao, protocolo: m.protocolo, t: m.prorrogadaEm,
          texto: `A ${sec} pediu mais ${GC.PRAZO_OUVIDORIA_DIAS} dias para responder: ${m.motivoProrrogacao}`, href, icone: 'calendar-time' });
      } else if (m.situacao === 'na_secretaria') {
        const passo = m.historico[m.historico.length - 1];
        avisos.push({ chave: `ouv:${m.protocolo}:na_secretaria:${m.area}`, tipo: 'ouvidoria', situacao: m.situacao, protocolo: m.protocolo, t: passo.t,
          texto: `Sua manifestação chegou à ${sec}. A resposta vem em até ${GC.PRAZO_OUVIDORIA_DIAS} dias`, href, icone: 'building' });
      }
    });
    // Votação ou consulta aberta (fase 3) que fecha em até 2 dias e a conta ainda não respondeu.
    if (participacao && participacao.ciclos && hoje && GC.somarDiasIso) {
      const limite = GC.somarDiasIso(hoje, 2);
      participacao.ciclos({ bairroId: conta.bairroId, situacao: 'aberto' }).filter((c) => c.fechaEm <= limite && !participacao.jaVotou(c.id, conta.id)).forEach((c) => {
        const dias = Math.round((Date.parse(`${c.fechaEm}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86400000);
        avisos.push({ chave: `part:${c.id}:fecha`, tipo: 'participacao', situacao: 'aberto', protocolo: c.id, t: Date.parse(`${c.abreEm}T12:00:00Z`),
          texto: `${c.tipo === 'consulta' ? 'A consulta' : 'A votação'} "${c.titulo}" fecha ${dias <= 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`}. Sua opinião ainda não foi dada`, href: `#/participar/${c.id}`, icone: 'checkbox' });
      });
    }
    // Agendamento amanhã (fase 2): o lembrete da véspera.
    if (agendamentos && agendamentos.daConta && hoje && GC.somarDiasIso) {
      const amanha = GC.somarDiasIso(hoje, 1);
      agendamentos.daConta(conta.id).filter((a) => a.situacao === 'marcado' && a.dia === amanha).forEach((a) => {
        const s = GC.SERVICOS_AGENDA[a.servico];
        const u = GC.unidadeDeAgenda(a.servico, a.unidadeId);
        avisos.push({ chave: `ag:${a.protocolo}:amanha`, tipo: 'agendamento', situacao: a.situacao, protocolo: a.protocolo, t: a.criadoEm,
          texto: `Lembrete: ${s ? s.nome.charAt(0).toLowerCase() + s.nome.slice(1) : 'seu atendimento'} amanhã às ${a.horario.replace(':', 'h')}${u ? `, na ${u.nome}` : ''}`, href: `#/agendamentos/${a.protocolo}`, icone: 'calendar-time' });
      });
    }
    avisos.forEach((a) => { a.lida = lidas.has(a.chave); });
    avisos.sort((a, b) => (a.lida - b.lida) || b.t - a.t);
    return { avisos, naoLidas: avisos.filter((a) => !a.lida).length };
  };

  // Instância do navegador, por cidade.
  const temArmazenamento = (() => { try { return typeof window !== 'undefined' && !!window.localStorage && (window.localStorage.setItem('gc.teste', '1'), window.localStorage.removeItem('gc.teste'), true); } catch (e) { return false; } })();
  if (temArmazenamento) {
    const chave = `gc.contaCidadao.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_CONTA_CIDADAO = chave;
    GC.contaCidadao = GC.criarContaCidadao({
      chave,
      armazenamento: {
        ler(k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
        gravar(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: vale só nesta visita */ } },
      },
    });
  } else GC.contaCidadao = GC.criarContaCidadao();
})(window.GC = window.GC || {});
