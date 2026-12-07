(function (GC) {
  // Fila da creche pelo Portal do Cidadão (fase 2 da spec docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // Registro compartilhado com o painel (gc.creche.<cidade>). Sem nome nem data de nascimento da criança: a faixa
  // (GC.FAIXAS_CRECHE) basta para a fila. Até 3 CMEIs em ordem de preferência.
  // A posição mostrada é a fila oficial do 1º CMEI (GC.educacao.resumo()) mais as inscrições do portal feitas antes
  // no mesmo CMEI. As inscrições do portal NÃO mudam o `fila` do CMEI no painel (dúvida aberta da spec): o painel vê
  // a contagem ao lado da fila oficial (GC.creche.contagem). Só lógica, sem DOM.

  GC.SITUACOES_CRECHE = { na_fila: 'Na fila', vaga_oferecida: 'Vaga oferecida', matriculada: 'Matriculada', desistiu: 'Desistiu' };
  const falha = (motivo) => ({ ok: false, motivo });
  const ABERTAS = ['na_fila', 'vaga_oferecida'];
  const protocoloDe = (ano, n) => `CR-${ano}-${String(n).padStart(6, '0')}`;

  GC.criarCreche = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.creche' } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ouvintes = new Set();
    const emitir = (tipo, i) => ouvintes.forEach((fn) => fn({ tipo, inscricao: i }));
    const ler = () => { const v = A.ler(chave); return v && Array.isArray(v.lista) ? v : { seq: 44, lista: [] }; };
    const aberta = (i) => ABERTAS.includes(i.situacao);

    const api = {
      todas: () => ler().lista.slice(),
      buscar: (protocolo) => ler().lista.find((i) => i.protocolo === String(protocolo || '').trim().toUpperCase()) || null,
      daConta: (contaId) => (contaId ? ler().lista.filter((i) => i.contaId === contaId).sort((a, b) => b.criadaEm - a.criadaEm) : []),
      aberta,
      // Inscrever: { contaId, faixa, bairroId, cmeis: [ids, até 3, em ordem] }. Uma inscrição aberta por conta e faixa.
      inscrever({ contaId, faixa, bairroId, cmeis } = {}) {
        if (!contaId) return falha('conta');
        if (!GC.FAIXAS_CRECHE[faixa]) return falha('faixa');
        const validos = new Set(GC.cmeisCreche().map((c) => c.id));
        const lista = [...new Set(cmeis || [])];
        if (!lista.length) return falha('cmei');
        if (lista.length > GC.MAX_CMEIS_CRECHE) return falha('cmeis_demais');
        if (!lista.every((id) => validos.has(id))) return falha('cmei');
        if (bairroId && !GC.data.bairros.some((b) => b.id === bairroId)) return falha('bairro');
        const st = ler();
        if (st.lista.some((i) => i.contaId === contaId && i.faixa === faixa && aberta(i))) return falha('ja_inscrita');
        st.seq += 1;
        const i = { id: `cr-${st.seq}`, protocolo: protocoloDe(new Date(agora()).getFullYear(), st.seq), contaId, faixa, bairroId: bairroId || null,
          cmeis: lista, criadaEm: agora(), situacao: 'na_fila' };
        st.lista.push(i);
        A.gravar(chave, st);
        emitir('nova', i);
        return { ok: true, inscricao: i };
      },
      desistir(protocolo, contaId) {
        const st = ler();
        const i = st.lista.find((x) => x.protocolo === protocolo);
        if (!i) return falha('nao_encontrada');
        if (!contaId || i.contaId !== contaId) return falha('conta');
        if (!aberta(i)) return falha('estado');
        i.situacao = 'desistiu';
        i.desistiuEm = agora();
        A.gravar(chave, st);
        emitir('desistiu', i);
        return { ok: true, inscricao: i };
      },
      // Posição no 1º CMEI escolhido: a fila oficial + as inscrições abertas do portal feitas antes + 1.
      posicao(protocolo) {
        const st = ler();
        const i = st.lista.find((x) => x.protocolo === protocolo);
        if (!i || !aberta(i)) return null;
        const cmei = GC.cmeisCreche().find((c) => c.id === i.cmeis[0]);
        const antes = st.lista.filter((x) => x !== i && aberta(x) && x.cmeis[0] === i.cmeis[0] && x.criadaEm <= i.criadaEm).length;
        return { cmeiId: i.cmeis[0], filaOficial: cmei ? cmei.fila : 0, doPortalAntes: antes, posicao: (cmei ? cmei.fila : 0) + antes + 1 };
      },
      // O que o painel vê no popup do CMEI: quantas inscrições abertas do portal o citam (sem quem).
      contagem(cmeiId) { return ler().lista.filter((i) => aberta(i) && i.cmeis.includes(cmeiId)).length; },
      tirarConta(contaId) {
        if (!contaId) return 0;
        const st = ler();
        const dela = st.lista.filter((i) => i.contaId === contaId);
        dela.forEach((i) => { i.contaId = null; });
        if (dela.length) { A.gravar(chave, st); emitir('recarga', null); }
        return dela.length;
      },
      recarregar() { emitir('recarga', null); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
    return api;
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    const chave = `gc.creche.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_CRECHE = chave;
    GC.creche = GC.criarCreche({
      chave,
      armazenamento: {
        ler(k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
        gravar(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: vale só nesta aba */ } },
      },
    });
  } else GC.creche = GC.criarCreche();
})(window.GC = window.GC || {});
