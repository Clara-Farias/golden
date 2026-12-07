(function (GC) {
  // Agendamentos do Portal do Cidadão (fase 2 da spec docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md):
  // consulta na UBS e atendimento no CRAS. Registro compartilhado com o painel (gc.agendamentos.<cidade>, abas pelo
  // evento storage), no molde das cobranças. O agendamento guarda só o contaId (pseudônimo); o painel vê só
  // contagens por unidade e dia (GC.agendamentos.contagem), nunca a lista com nomes.
  // Regras: uma conta tem no máximo um agendamento aberto por serviço; vagas = capacidade por horário menos os
  // marcados; cancelar libera a vaga. Só lógica, sem DOM.

  GC.SITUACOES_AGENDAMENTO = { marcado: 'Marcado', cancelado: 'Cancelado', realizado: 'Realizado', faltou: 'Faltou' };
  const falha = (motivo) => ({ ok: false, motivo });
  const hojeIso = () => (GC.relogio && GC.relogio.hoje) || new Date().toISOString().slice(0, 10);
  const protocoloDe = (ano, n) => `AG-${ano}-${String(n).padStart(6, '0')}`;
  const SEQ_INICIAL = 209; // o primeiro agendamento novo é o AG-<ano>-000210

  // Estado inicial: o movimento de hoje e as faltas dos últimos dias em cada unidade (sem conta: demonstração).
  function semente(agora) {
    const ano = new Date(agora()).getFullYear();
    const hoje = hojeIso();
    const lista = [];
    let n = 0;
    Object.entries(GC.SERVICOS_AGENDA || {}).forEach(([servico, s]) => {
      s.unidades().forEach((u, k) => {
        const hojeN = Math.min(s.horarios.length * s.capacidade, (servico === 'ubs_consulta' ? 8 : 3) + ((k * 3) % 5));
        for (let i = 0; i < hojeN; i++) {
          n += 1;
          lista.push({ id: `ag-d${n}`, protocolo: protocoloDe(ano, n), servico, unidadeId: u.id, dia: hoje, horario: s.horarios[i % s.horarios.length],
            contaId: null, situacao: 'marcado', criadoEm: agora() - (n % 9 + 1) * 86400000, canceladoEm: null, inicial: true });
        }
        // Os últimos dias: faltas (o painel mostra "N faltas na semana").
        for (let d = 1; d <= 5; d++) {
          const dia = GC.somarDiasIso(hoje, -d);
          const faltas = (k + d) % 3 === 0 ? 1 : 0;
          for (let i = 0; i < faltas + 2; i++) {
            n += 1;
            lista.push({ id: `ag-d${n}`, protocolo: protocoloDe(ano, n), servico, unidadeId: u.id, dia, horario: s.horarios[i], contaId: null,
              situacao: i < faltas ? 'faltou' : 'realizado', criadoEm: agora() - (d + 5) * 86400000, canceladoEm: null, inicial: true });
          }
        }
      });
    });
    return { seq: Math.max(SEQ_INICIAL, n), lista };
  }

  GC.criarAgendamentos = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.agendamentos', hoje = hojeIso } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ouvintes = new Set();
    const emitir = (tipo, a) => ouvintes.forEach((fn) => fn({ tipo, agendamento: a }));
    function ler() {
      const v = A.ler(chave);
      if (v && Array.isArray(v.lista)) return v;
      const s = semente(agora);
      A.gravar(chave, s);
      return s;
    }
    const ocupa = (a) => a.situacao !== 'cancelado';
    const aberto = (a) => a.situacao === 'marcado' && a.dia >= hoje();

    const api = {
      todos: () => ler().lista.slice(),
      buscar: (protocolo) => ler().lista.find((a) => a.protocolo === String(protocolo || '').trim().toUpperCase()) || null,
      daConta: (contaId) => (contaId ? ler().lista.filter((a) => a.contaId === contaId).sort((a, b) => (a.dia + a.horario).localeCompare(b.dia + b.horario)) : []),
      aberto,
      abertoDaConta: (contaId, servico) => (contaId ? ler().lista.find((a) => a.contaId === contaId && a.servico === servico && aberto(a)) || null : null),
      // Horários de um dia numa unidade, com as vagas que sobram: [{ horario, livres }].
      vagas(servico, unidadeId, dia) {
        const s = GC.SERVICOS_AGENDA[servico];
        if (!s) return [];
        const doDia = ler().lista.filter((a) => a.servico === servico && a.unidadeId === unidadeId && a.dia === dia && ocupa(a));
        return s.horarios.map((horario) => ({ horario, livres: Math.max(0, s.capacidade - doDia.filter((a) => a.horario === horario).length) }));
      },
      vagasNoDia(servico, unidadeId, dia) { return api.vagas(servico, unidadeId, dia).reduce((n, h) => n + h.livres, 0); },
      // Marcar: dados { servico, unidadeId, dia, horario, contaId }. Exige conta (há uma pessoa por trás do serviço).
      marcar({ servico, unidadeId, dia, horario, contaId } = {}) {
        const s = GC.SERVICOS_AGENDA[servico];
        if (!s) return falha('servico');
        if (!contaId) return falha('conta');
        if (!GC.unidadeDeAgenda(servico, unidadeId)) return falha('unidade');
        if (!GC.diasDeAgenda(10, hoje()).includes(dia)) return falha('dia');
        if (!s.horarios.includes(horario)) return falha('horario');
        if (api.abertoDaConta(contaId, servico)) return falha('ja_tem');
        if (!(api.vagas(servico, unidadeId, dia).find((h) => h.horario === horario) || {}).livres) return falha('sem_vaga');
        const st = ler();
        st.seq += 1;
        const a = { id: `ag-${st.seq}`, protocolo: protocoloDe(new Date(agora()).getFullYear(), st.seq), servico, unidadeId, dia, horario, contaId,
          situacao: 'marcado', criadoEm: agora(), canceladoEm: null };
        st.lista.push(a);
        A.gravar(chave, st);
        emitir('novo', a);
        return { ok: true, agendamento: a };
      },
      cancelar(protocolo, contaId) {
        const st = ler();
        const a = st.lista.find((x) => x.protocolo === protocolo);
        if (!a) return falha('nao_encontrado');
        if (!contaId || a.contaId !== contaId) return falha('conta');
        if (!aberto(a)) return falha('estado');
        a.situacao = 'cancelado';
        a.canceladoEm = agora();
        A.gravar(chave, st);
        emitir('cancelado', a);
        return { ok: true, agendamento: a };
      },
      // O que o painel vê no popup da unidade: só contagens.
      contagem(unidadeId, { dia = hoje() } = {}) {
        const l = ler().lista.filter((a) => a.unidadeId === unidadeId);
        const semana = GC.somarDiasIso(dia, -7);
        return {
          hoje: l.filter((a) => a.dia === dia && ocupa(a)).length,
          proximos: l.filter((a) => a.dia > dia && a.situacao === 'marcado').length,
          faltasSemana: l.filter((a) => a.situacao === 'faltou' && a.dia >= semana && a.dia < dia).length,
        };
      },
      // "Apagar meus dados": o agendamento fica sem dono (a vaga continua ocupada até o dia).
      tirarConta(contaId) {
        if (!contaId) return 0;
        const st = ler();
        const dela = st.lista.filter((a) => a.contaId === contaId);
        dela.forEach((a) => { a.contaId = null; });
        if (dela.length) { A.gravar(chave, st); emitir('recarga', null); }
        return dela.length;
      },
      recarregar() { emitir('recarga', null); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
    return api;
  };

  // Texto curto do popup no painel ("12 agendados hoje pelo portal · 3 faltas na semana"), ou '' sem movimento.
  GC.textoAgendamentosUnidade = function (unidadeId, reg = GC.agendamentos) {
    if (!reg) return '';
    const c = reg.contagem(unidadeId);
    if (!c.hoje && !c.faltasSemana && !c.proximos) return '';
    const partes = [`${c.hoje} ${c.hoje === 1 ? 'agendado' : 'agendados'} hoje pelo portal`];
    if (c.proximos) partes.push(`${c.proximos} nos próximos dias`);
    if (c.faltasSemana) partes.push(`${c.faltasSemana} ${c.faltasSemana === 1 ? 'falta' : 'faltas'} na semana`);
    return partes.join(' · ');
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    const chave = `gc.agendamentos.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_AGENDAMENTOS = chave;
    GC.agendamentos = GC.criarAgendamentos({
      chave,
      armazenamento: {
        ler(k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
        gravar(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: vale só nesta aba */ } },
      },
    });
  } else GC.agendamentos = GC.criarAgendamentos();
})(window.GC = window.GC || {});
