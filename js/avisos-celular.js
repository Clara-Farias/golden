(function (GC) {
  // Avisos no celular por SMS e WhatsApp, SIMULADOS (fase 3 da spec docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // O morador escolhe canais, bairros e temas; nenhum número real é pedido: a conta tem um número fictício mascarado
  // (DDD 00, que não existe) e o portal mostra "Mensagens que você receberia". Nada é enviado.
  // Registro compartilhado (gc.avisosCelular.<cidade>) só com o contaId e as escolhas. O painel lê só a contagem por
  // bairro, no comunicado do gabinete de crise ("vai a 214 inscritos no bairro (simulado)"). Só lógica, sem DOM.

  GC.CANAIS_AVISO_CELULAR = { sms: 'SMS', whatsapp: 'WhatsApp' };
  // Temas e as palavras que ligam um aviso do portal a cada um (sem acento).
  GC.TEMAS_AVISO_CELULAR = {
    defesa_civil: { nome: 'Chuva e Defesa Civil', palavras: ['chuva', 'alaga', 'desliza', 'risco', 'defesa civil', 'temporal', 'enchente'] },
    agua_luz: { nome: 'Água e energia', palavras: ['agua', 'energia', 'luz', 'vazamento', 'apagao'] },
    transito: { nome: 'Trânsito e ônibus', palavras: ['transito', 'onibus', 'semaforo', 'congestionamento', 'interdi', 'linha'] },
    saude: { nome: 'Saúde e vacinação', palavras: ['saude', 'dengue', 'vacina', 'ubs', 'upa', 'hospital'] },
    eventos: { nome: 'Eventos e obras', palavras: ['evento', 'show', 'festa', 'feira', 'obra'] },
  };
  const falha = (motivo) => ({ ok: false, motivo });
  const sem = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const PROPORCAO_BASE = 0.008; // inscritos simulados por morador antes do portal (cadastro antigo de SMS)

  // Número fictício mascarado tirado do contaId: (00) 9••••-1234.
  GC.numeroFicticioCelular = (contaId) => { let h = 7; for (const c of String(contaId || '')) h = (h * 31 + c.charCodeAt(0)) % 10000; return `(00) 9••••-${String(h).padStart(4, '0')}`; };

  GC.criarAvisosCelular = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.avisosCelular' } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ouvintes = new Set();
    const emitir = (tipo) => ouvintes.forEach((fn) => fn({ tipo }));
    const ler = () => { const v = A.ler(chave); return v && Array.isArray(v.lista) ? v : { lista: [] }; };
    const api = {
      daConta: (contaId) => (contaId ? ler().lista.find((i) => i.contaId === contaId) || null : null),
      // Inscrever ou trocar as escolhas: { canais, bairros, temas }.
      inscrever(contaId, { canais = [], bairros = [], temas = [] } = {}) {
        if (!contaId) return falha('conta');
        const cs = [...new Set(canais)].filter((c) => GC.CANAIS_AVISO_CELULAR[c]);
        const bs = [...new Set(bairros)].filter((b) => GC.data.bairros.some((x) => x.id === b));
        const ts = [...new Set(temas)].filter((t) => GC.TEMAS_AVISO_CELULAR[t]);
        if (!cs.length) return falha('canal');
        if (!bs.length) return falha('bairro');
        if (!ts.length) return falha('tema');
        const s = ler();
        const antes = s.lista.find((i) => i.contaId === contaId);
        const i = { contaId, canais: cs, bairros: bs, temas: ts, numero: GC.numeroFicticioCelular(contaId), desde: antes ? antes.desde : agora(), atualizadoEm: agora() };
        s.lista = s.lista.filter((x) => x.contaId !== contaId).concat(i);
        A.gravar(chave, s);
        emitir('inscricao');
        return { ok: true, inscricao: i };
      },
      cancelar(contaId) {
        const s = ler();
        const n = s.lista.length;
        s.lista = s.lista.filter((x) => x.contaId !== contaId);
        if (s.lista.length === n) return falha('nao_inscrito');
        A.gravar(chave, s);
        emitir('cancelada');
        return { ok: true };
      },
      // Inscritos num bairro (null = cidade): a base simulada mais os do portal. Só número.
      contagem(bairroId = null) {
        const pop = bairroId ? ((GC.data.bairros.find((b) => b.id === bairroId) || {}).populacao || 0) : GC.data.bairros.reduce((n, b) => n + (b.populacao || 0), 0);
        const doPortal = ler().lista.filter((i) => !bairroId || i.bairros.includes(bairroId)).length;
        return { base: Math.round(pop * PROPORCAO_BASE), doPortal, total: Math.round(pop * PROPORCAO_BASE) + doPortal };
      },
      // "Apagar meus dados": a inscrição sai.
      tirarConta(contaId) { return api.cancelar(contaId).ok ? 1 : 0; },
      recarregar() { emitir('recarga'); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
    return api;
  };

  // Texto do comunicado do gabinete de crise (painel).
  GC.textoInscritosAvisos = function (bairroId, reg = GC.avisosCelular) {
    if (!reg) return '';
    const c = reg.contagem(bairroId || null);
    const nome = bairroId ? (GC.data.bairros.find((b) => b.id === bairroId) || {}).nome : null;
    return `Vai a ${c.total.toLocaleString('pt-BR')} inscritos em avisos por SMS e WhatsApp ${nome ? `no bairro ${nome}` : 'na cidade'} (simulado)`;
  };

  // O tema de um aviso do portal (pelo título e texto), ou null.
  GC.temaDoAviso = (a) => {
    const t = sem(`${a.titulo || ''} ${a.texto || ''}`);
    return Object.keys(GC.TEMAS_AVISO_CELULAR).find((k) => GC.TEMAS_AVISO_CELULAR[k].palavras.some((p) => t.includes(p))) || null;
  };
  // "Mensagens que você receberia": os avisos de agora que batem com os bairros e temas da inscrição, um por canal.
  // O SMS vai sem acento e cortado em 160 caracteres. avisos: os do portal ({ titulo, texto, bairroId?, doMeuBairro, nivel, tipo }).
  GC.mensagensSimuladas = function (inscricao, avisos = [], cidade = (GC.cidade && GC.cidade.nome) || 'Vila Dourada') {
    if (!inscricao) return [];
    const r = [];
    avisos.forEach((a) => {
      const tema = GC.temaDoAviso(a);
      const bairrosDoAviso = [a.bairroId, ...(a.bairros || [])].filter(Boolean);
      const noBairro = !bairrosDoAviso.length || bairrosDoAviso.some((b) => inscricao.bairros.includes(b));
      if (!tema || !inscricao.temas.includes(tema) || !noBairro) return;
      inscricao.canais.forEach((canal) => {
        const corpo = `Prefeitura de ${cidade}: ${a.titulo}. ${a.texto}`;
        const semAcento = corpo.normalize('NFD').replace(/[̀-ͯ]/g, '');
        const txt = canal === 'sms' ? (semAcento.length > 160 ? `${semAcento.slice(0, 157)}...` : semAcento) : corpo;
        r.push({ canal, tema, avisoId: a.id, texto: txt, nivel: a.nivel || 'informativo' });
      });
    });
    return r;
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    const chave = `gc.avisosCelular.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_AVISOS_CELULAR = chave;
    GC.avisosCelular = GC.criarAvisosCelular({
      chave,
      armazenamento: {
        ler(k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
        gravar(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: vale só nesta aba */ } },
      },
    });
  } else GC.avisosCelular = GC.criarAvisosCelular();
})(window.GC = window.GC || {});
