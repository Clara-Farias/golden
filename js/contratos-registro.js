(function (GC) {
  // Registro dos contratos (fase 2 da spec docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md):
  // o encaminhamento do vencimento. Contrato de serviço, fornecimento ou concessão a 90 dias ou menos do fim da
  // vigência pede à secretaria uma de quatro saídas: prorrogar, nova licitação, contratação emergencial ou encerrar.
  // O sistema não renova nada sozinho: o registro guarda a decisão (o último encaminhamento vale; os anteriores
  // ficam na linha do tempo da ficha), e GC.contratos (js/data-contratos.js) lê o último por `ultimo(id)`.
  // Fase 3: a fiscalização (o fiscal do contrato, no portal do servidor, ou a pasta): lançar o SLA do mês (o atual ou o
  // último fechado), propor glosa e registrar ocorrência do contrato. GC.contratos lê tudo por `fiscalizacao(id)`.
  // Só lógica, sem DOM. Mesmo molde dos outros registros: localStorage em gc.contratos.<cidade> (sem armazenamento,
  // memória), as abas se falam pelo evento `storage`. Quem pode fica fora daqui (GC.podeNoContrato, js/perfil.js).
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const texto = (t) => String(t == null ? '' : t).trim().slice(0, 400);
  const falha = (motivo) => ({ ok: false, motivo });
  // Saídas que pedem uma data prevista (o novo contrato) e as que pedem justificativa por escrito.
  GC.SAIDAS_CONTRATO = {
    prorrogar: { nome: 'Prorrogar', efeito: 'Mais 12 meses com a mesma empresa, por termo aditivo de prazo.', data: false, obs: false },
    licitar: { nome: 'Nova licitação', efeito: 'Abre licitação para um contrato novo; diga quando ele deve começar.', data: true, obs: false },
    emergencial: { nome: 'Contratação emergencial', efeito: 'Contrato curto, sem licitação, enquanto a nova sai. Precisa de justificativa.', data: true, obs: true },
    encerrar: { nome: 'Encerrar', efeito: 'O serviço para no fim da vigência. Diga por quê e quem assume.', data: false, obs: true },
  };

  GC.criarRegistroContratos = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), hoje = () => GC.relogio.hoje, chave = 'gc.contratos', contratos = () => GC.contratos } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ler = () => { const v = A.ler(chave); return Array.isArray(v) ? v : []; };
    let cache = ler();
    const ouvintes = new Set();
    const emitir = (tipo, ev) => ouvintes.forEach((fn) => fn({ tipo, evento: ev }));
    let seq = 0;

    const DECISAO = (e) => !e.tipo || e.tipo === 'encaminhar';
    // Meses que o fiscal pode lançar: o atual (parcial) e o último fechado.
    const mesesLancaveis = () => {
      const h = hoje();
      const t = +h.slice(0, 4) * 12 + (+h.slice(5, 7) - 1);
      const m = (k) => `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`;
      return [m(t), m(t - 1)];
    };
    function gravarEvento(ev) {
      cache = ler();
      const novo = Object.assign({ id: `ce-${agora().toString(36)}-${(seq++).toString(36)}`, em: agora() }, ev);
      cache.push(novo);
      A.gravar(chave, cache);
      emitir(ev.tipo, novo);
      return { ok: true, evento: novo };
    }
    const contratoDe = (id) => { const reg = contratos(); return reg ? reg.buscar(id) : null; };

    const api = {
      // As decisões do vencimento (sem os lançamentos da fiscalização).
      eventos: (contratoId = null) => cache.filter((e) => DECISAO(e) && (!contratoId || e.contratoId === contratoId)),
      ultimo: (contratoId) => cache.filter((e) => DECISAO(e) && e.contratoId === contratoId).pop() || null,
      mesesLancaveis,
      // O que a fiscalização registrou: { sla: { 'aaaa-mm': o último lançamento }, glosas, ocorrencias, todos }.
      fiscalizacao(contratoId) {
        const evs = cache.filter((e) => e.contratoId === contratoId && !DECISAO(e));
        const sla = {};
        evs.filter((e) => e.tipo === 'sla').forEach((e) => { sla[e.mes] = e; });
        return { sla, glosas: evs.filter((e) => e.tipo === 'glosa'), ocorrencias: evs.filter((e) => e.tipo === 'ocorrencia'), todos: evs };
      },
      // SLA do mês (0 a 100), com observação. Só contrato com SLA, não encerrado.
      lancarSla(contratoId, { mes, pct, obs = '', quem = null, quemNome = '' } = {}) {
        const c = contratoDe(contratoId);
        if (!c) return falha('nao_encontrado');
        if (c.situacao === 'encerrado') return falha('encerrado');
        if (!c.sla) return falha('sem_sla');
        if (!mesesLancaveis().includes(mes)) return falha('mes');
        const v = Math.round(Number(pct) * 10) / 10;
        if (!(v >= 0 && v <= 100) || String(pct).trim() === '') return falha('pct');
        if (v < c.metaSlaPct && !texto(obs)) return falha('obs_sla'); // abaixo da meta: o porquê
        return gravarEvento({ tipo: 'sla', contratoId, mes, pct: v, obs: texto(obs), quem, quemNome, area: c.area || null });
      },
      // Glosa proposta (R$ mil, com o motivo): a pasta confere antes de descontar da fatura.
      proporGlosa(contratoId, { mes, valorMil, motivo = '', quem = null, quemNome = '' } = {}) {
        const c = contratoDe(contratoId);
        if (!c) return falha('nao_encontrado');
        if (c.situacao === 'encerrado') return falha('encerrado');
        if (!mesesLancaveis().includes(mes)) return falha('mes');
        const v = Math.round(Number(valorMil) * 10) / 10;
        if (!(v > 0)) return falha('valor');
        if (!texto(motivo)) return falha('motivo');
        return gravarEvento({ tipo: 'glosa', contratoId, mes, valorMil: v, motivo: texto(motivo), situacao: 'proposta', quem, quemNome, area: c.area || null });
      },
      // Ocorrência do contrato (o que o fiscal viu em campo).
      registrarOcorrencia(contratoId, { texto: t = '', gravidade = 'media', quem = null, quemNome = '' } = {}) {
        const c = contratoDe(contratoId);
        if (!c) return falha('nao_encontrado');
        if (c.situacao === 'encerrado') return falha('encerrado');
        if (!texto(t)) return falha('texto');
        if (!['baixa', 'media', 'alta'].includes(gravidade)) return falha('gravidade');
        return gravarEvento({ tipo: 'ocorrencia', contratoId, texto: texto(t), gravidade, quem, quemNome, area: c.area || null });
      },
      // saida: GC.SAIDAS_CONTRATO; previsto: aaaa-mm-dd (licitar, emergencial); obs: o porquê (emergencial, encerrar).
      // As regras do encaminhamento, sem gravar: a falha ou { ok, c, s }. js/financas-acoes.js usa antes da janela de
      // confirmar (encerrar sem o porquê diz o que falta, sem pedir confirmação primeiro).
      validarEncaminhar(contratoId, { saida, previsto = null, obs = '' } = {}) {
        const reg = contratos();
        const c = reg ? reg.buscar(contratoId) : null;
        if (!c) return falha('nao_encontrado');
        if (c.tipo === 'obra') return falha('obra'); // obra pede aditivo de prazo, não encaminhamento
        if (c.situacao === 'encerrado') return falha('encerrado');
        if (c.diasParaVencer > GC.contratos.JANELA_90) return falha('cedo');
        const s = GC.SAIDAS_CONTRATO[saida];
        if (!s) return falha('saida');
        if (saida === 'prorrogar' && !c.podeProrrogar) return falha('vigencia_maxima');
        if (s.data && (!ISO.test(previsto || '') || previsto < hoje())) return falha('data');
        if (s.obs && !texto(obs)) return falha('obs');
        const ultimo = api.ultimo(contratoId);
        if (ultimo && ultimo.saida === saida && (ultimo.previsto || null) === (s.data ? previsto : null) && ultimo.obs === texto(obs)) return falha('igual');
        return { ok: true, c, s };
      },
      encaminhar(contratoId, { saida, previsto = null, obs = '', quem = null, quemNome = '' } = {}) {
        const v = api.validarEncaminhar(contratoId, { saida, previsto, obs });
        if (!v.ok) return v;
        const { c, s } = v;
        const r = gravarEvento({ tipo: 'encaminhar', contratoId, saida, previsto: s.data ? previsto : null, obs: texto(obs), quem, quemNome, area: c.area || null });
        return Object.assign(r, { contrato: c });
      },
      recarregar() { cache = ler(); emitir('recarga', null); },
      ouvir(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
    return api;
  };

  // Instância do navegador, por cidade.
  const local = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  GC.CHAVE_CONTRATOS = `gc.contratos.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.registroContratos = GC.criarRegistroContratos(local ? {
    chave: GC.CHAVE_CONTRATOS,
    armazenamento: {
      ler(k) { try { return JSON.parse(local.getItem(k)); } catch (e) { return null; } },
      gravar(k, v) { try { if (v == null) local.removeItem(k); else local.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    },
  } : { chave: GC.CHAVE_CONTRATOS });
})(window.GC = window.GC || {});
