(function (GC) {
  // Transparência no Portal do Cidadão: "para onde vai o dinheiro do meu bairro" e "obras do bairro"
  // (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // Adaptador: é o ÚNICO lugar em que o portal lê orçamento e obras. Lê as MESMAS fontes do painel
  // (GC.orcamento.resumo(), GC.gestao.orcamento(), GC.obras.resumo() e GC.entregas), nunca guarda cópia nem
  // número escrito só para o portal. A frente de contratos e orçamento pode trocar a fonte de GC.gestao.orcamento()
  // mantendo o formato; se o formato mudar, muda só este arquivo (o tests/transparencia-cidadao.test.js avisa).
  // Nunca sai daqui: "em risco" (vira "No prazo", como no site da Prefeitura) nem a obra paga à frente do feito.
  // Só lógica, sem DOM.

  const r1 = (n) => Math.round(n * 10) / 10;
  const ROTULO_PUBLICO = { entregue: 'Entregue', no_prazo: 'No prazo', atrasada: 'Atrasada', parada: 'Parada' };
  const situacaoPublica = (s) => (s === 'em_risco' || !ROTULO_PUBLICO[s] ? 'no_prazo' : s);
  GC.FONTE_TRANSPARENCIA = 'Secretaria de Fazenda';

  // Obras do bairro em linguagem pública, ordenadas pela previsão. Cada uma: { id, titulo, area, avancoPct,
  // previsao, previsaoOriginal, situacao, rotulo, empresa, contratoMi, pagoMi, lat, lng }.
  GC.obrasPublicas = function (bairroId) {
    const obras = GC.obras ? GC.obras.resumo().obras : [];
    const daObra = (id) => obras.find((o) => o.id === id) || null;
    let lista;
    if (GC.entregas) {
      lista = GC.entregas.lista({ bairro: bairroId }).filter((e) => e.tipo === 'obra' && e.origem && e.origem.obra && e.publica !== false).map((e) => {
        const ob = daObra(e.origem.obra) || {};
        const situacao = situacaoPublica(e.situacao);
        return { id: e.origem.obra, titulo: e.titulo, area: e.area, avancoPct: e.avancoPct == null ? (situacao === 'entregue' ? 100 : null) : e.avancoPct,
          previsao: e.dataAtual, previsaoOriginal: e.dataOriginal, situacao, rotulo: ROTULO_PUBLICO[situacao],
          empresa: ob.empresa || e.empresa || '', contratoMi: ob.contratoMi == null ? null : r1(ob.contratoMi), pagoMi: ob.gastoMi == null ? null : r1(ob.gastoMi), lat: e.lat, lng: e.lng };
      });
    } else {
      const DA_OBRA = { concluida: 'entregue', paralisada: 'parada' };
      lista = obras.filter((o) => o.bairroId === bairroId).map((o) => {
        const situacao = DA_OBRA[o.situacao] || (o.atrasada ? 'atrasada' : 'no_prazo');
        return { id: o.id, titulo: o.nome, area: null, avancoPct: o.avancoPct, previsao: o.previsaoAtual, previsaoOriginal: o.previsaoOriginal, situacao,
          rotulo: ROTULO_PUBLICO[situacao], empresa: o.empresa || '', contratoMi: r1(o.contratoMi), pagoMi: r1(o.gastoMi), lat: o.lat, lng: o.lng };
      });
    }
    return lista.sort((a, b) => String(a.previsao).localeCompare(String(b.previsao)));
  };
  GC.obraPublica = (id) => {
    const ob = GC.obras ? GC.obras.resumo().obras.find((o) => o.id === id) : null;
    return ob ? GC.obrasPublicas(ob.bairroId).find((o) => o.id === id) || null : null;
  };

  // Tudo o que a seção de transparência mostra para um bairro. null se o bairro não existe ou não há orçamento.
  GC.transparenciaCidadao = function (bairroId) {
    if (!GC.orcamento || !GC.gestao) return null;
    const r = GC.orcamento.resumo();
    const b = r.bairros.find((x) => x.bairroId === bairroId);
    if (!b) return null;
    const ano = GC.gestao.orcamento({ mesDoAno: GC.relogio && GC.relogio.mesCenario != null ? GC.relogio.mesCenario + 1 : 11 });
    const populacao = r.bairros.reduce((s, x) => s + (x.populacao || 0), 0) || 1;
    // R$ por morador de cada secretaria no bairro e a média da cidade (o que vai para os bairros, dividido por todos).
    const mediaArea = (id) => r.bairros.reduce((s, x) => s + ((x.areas.find((a) => a.id === id) || {}).mi || 0), 0) * 1e6 / populacao;
    const areas = b.areas.map((a) => {
      const porHab = Math.round((a.mi * 1e6) / (b.populacao || 1));
      const media = Math.round(mediaArea(a.id));
      const indice = media ? porHab / media : 1;
      return { id: a.id, nome: a.nome, mi: a.mi, porHab, mediaPorHab: media, parte: b.empenhadoMi ? Math.round((a.mi / b.empenhadoMi) * 100) : 0,
        faixa: GC.orcamento.faixa ? GC.orcamento.faixa(indice) : 'medio' };
    });
    const difPct = Math.round((b.indice - 1) * 100);
    return {
      bairro: { id: b.bairroId, nome: b.nome, populacao: b.populacao },
      empenhadoMi: b.empenhadoMi, porHab: b.porHab, mediaPorHab: r.mediaPorHab, indice: b.indice, faixa: b.faixa, difPct,
      areas, principal: areas[0] || null,
      // A parte que não dá para pôr num bairro (sede, folha da administração, frota central).
      cidadeTodaMi: r.cidadeTodaMi,
      cidade: { previstoMi: ano.previstoMi, empenhadoMi: ano.empenhadoMi, pagoMi: ano.pagoMi, empenhadoPct: ano.empenhadoPct, pagoPct: ano.pagoPct },
      obras: GC.obrasPublicas(b.bairroId),
      fonte: GC.FONTE_TRANSPARENCIA,
      atualizadoEm: GC.relogio ? GC.relogio.hoje : null,
    };
  };

  const reais = (n) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;
  // A frase do topo, número primeiro: "R$ 2.570 por morador neste ano, 17% acima da média da cidade. 42% vai para a Saúde."
  GC.fraseTransparencia = function (t) {
    if (!t) return '';
    const comp = Math.abs(t.difPct) < 3 ? 'perto da média da cidade' : `${Math.abs(t.difPct)}% ${t.difPct > 0 ? 'acima' : 'abaixo'} da média da cidade`;
    const p = t.principal;
    const parte = p ? (p.parte >= 45 ? `Quase metade vai para a ${p.nome}` : p.parte >= 30 ? `A maior parte vai para a ${p.nome} (${p.parte}%)` : `A ${p.nome} leva a maior parte (${p.parte}%)`) : '';
    return `${reais(t.porHab)} por morador neste ano, ${comp}.${parte ? ` ${parte}.` : ''}`;
  };
  GC.reaisMi = (mi) => (mi >= 1 ? `R$ ${mi.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${mi >= 2 ? 'milhões' : 'milhão'}` : `R$ ${Math.round(mi * 1000).toLocaleString('pt-BR')} mil`);
})(window.GC = window.GC || {});

(function (GC) {
  // Agenda de eventos do portal (fase 2): os eventos dos próximos `dias` (e os que estão acontecendo), a partir de
  // GC.eventos.resumo(). Só o que é público: nome, tipo, data, horário, local (nome e bairro) e uma dica por tipo.
  // As frentes de operação (SAMU de prontidão, efetivo, prontidão das secretarias) e o público previsto não saem.
  const DICA = {
    esporte: 'Haverá ruas interditadas perto do local: chegue cedo e prefira o ônibus.',
    show: 'Haverá ônibus extra na saída; evite ir de carro.',
    festa: 'Leve água e combine um ponto de encontro com quem estiver com você.',
    feira: 'Os pontos de ônibus perto da feira podem mudar de lugar no dia.',
  };
  const TIPO = { esporte: 'Esporte', show: 'Show', festa: 'Festa', feira: 'Feira' };
  GC.eventosPublicos = function ({ dias = 30 } = {}) {
    if (!GC.eventos) return [];
    const r = GC.eventos.resumo();
    const nomeBairro = (id) => ((GC.data.bairros.find((b) => b.id === id) || {}).nome || '');
    return [...(r.emAndamento || []), ...(r.proximos || []).filter((e) => e.faltamDias == null || e.faltamDias <= dias)].map((e) => ({
      id: e.id, nome: e.nome, tipo: e.tipo, tipoNome: TIPO[e.tipo] || 'Evento', inicio: e.inicio, fim: e.fim, horario: e.horario || '',
      local: { nome: (e.local && e.local.nome) || '', bairroId: (e.local && e.local.bairroId) || null, bairro: nomeBairro(e.local && e.local.bairroId) },
      acontecendo: (r.emAndamento || []).includes(e), dica: DICA[e.tipo] || 'Confira os avisos da Prefeitura no dia.',
    }));
  };
})(window.GC = window.GC || {});
