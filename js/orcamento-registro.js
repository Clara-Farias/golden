(function (GC) {
  // Registro dos remanejamentos de orçamento (fase 2 da spec docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md).
  // A secretaria pede (de um programa da pasta, ou da reserva de contingência, para outro programa da pasta); o gestor
  // geral também propõe, inclusive entre pastas. O pedido fica `pendente` até OUTRO gestor da cidade (permissão
  // orcamento.conferir, nunca quem pediu) dar o parecer: `conferido`. Conferido, vai à decisão (orcamento.decidir), por
  // quem não conferiu: aprova, aprova em parte ou nega. Quatro olhos. Aprovado, muda a dotação atual dos dois lados
  // (ajustes(), que GC.orcamento.execucao lê) e chama GC.orcamento.alinhar(). Só sai dotação ainda não empenhada, e
  // nunca a ponto de a projeção da Educação ou da Saúde cair abaixo do mínimo da lei (recusado, com o motivo).
  // Só lógica, sem DOM; localStorage em gc.orcamento.<cidade> (sem armazenamento, memória), abas pelo evento storage.
  // Quem pode fica fora daqui (GC.podeNoOrcamento, js/perfil.js): este arquivo confere só as regras do objeto.
  const texto = (t) => String(t == null ? '' : t).trim().slice(0, 400);
  const r2 = (n) => Math.round(n * 100) / 100;
  const falha = (motivo, extra = {}) => Object.assign({ ok: false, motivo }, extra);
  const ABERTOS = ['pendente', 'conferido'];
  GC.STATUS_REMANEJAMENTO = {
    pendente: 'Esperando conferência', conferido: 'Esperando decisão', aprovado: 'Aprovado', parcial: 'Aprovado em parte',
    negado: 'Negado', cancelado: 'Cancelado',
  };

  GC.criarRegistroOrcamento = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.orcamento', exemplos = null } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ler = () => {
      const v = A.ler(chave);
      if (v && Array.isArray(v.lista)) return v;
      // Primeira vez: os exemplos da demonstração (só no navegador), gravados para valerem em todas as abas.
      const novo = { lista: exemplos ? exemplos() : [] };
      if (novo.lista.length) A.gravar(chave, novo);
      return novo;
    };
    let estado = ler();
    const ouvintes = new Set();
    const emitir = (tipo, r) => ouvintes.forEach((fn) => fn({ tipo, remanejamento: r }));
    const alinhar = () => { if (GC.orcamento && GC.orcamento.alinhar) GC.orcamento.alinhar(); };
    const gravar = () => { A.gravar(chave, estado); };

    const lista = () => estado.lista.slice();
    const buscar = (id) => estado.lista.find((r) => r.id === id) || null;
    // Origem e destino: programa de uma pasta ou a reserva (a unidade "reserva" do orçamento).
    const chaveDe = (lado) => (lado && lado.reserva ? 'reserva' : lado && lado.programa) || null;
    const ex = (extra) => GC.orcamento.execucao(extra ? { ajustesExtra: extra } : {});
    const programaDe = (exec, id) => exec.programas.find((p) => p.id === id) || (id === 'reserva' ? exec.areas.find((a) => a.id === 'reserva') : null);

    // Remanejamentos aprovados: { programa | 'reserva': ±R$ mi }.
    function ajustes() {
      const o = {};
      estado.lista.filter((r) => r.status === 'aprovado' || r.status === 'parcial').forEach((r) => {
        const v = r.valorAprovadoMi || 0;
        o[chaveDe(r.de)] = (o[chaveDe(r.de)] || 0) - v;
        o[chaveDe(r.para)] = (o[chaveDe(r.para)] || 0) + v;
      });
      return o;
    }

    // Confere disponível e pisos para tirar `valor` da origem e pôr no destino. null = cabe; senão a falha.
    function conferirValor(de, para, valor) {
      const exec = ex();
      const origem = programaDe(exec, de);
      if (!origem) return falha('origem');
      if (valor > origem.disponivelMi + 1e-9) return falha('disponivel', { disponivelMi: origem.disponivelMi });
      const antes = Object.fromEntries(GC.orcamento.limites().map((l) => [l.id, l]));
      const depois = GC.orcamento.limites({ ajustesExtra: { [de]: -valor, [para]: valor } });
      const caiu = depois.find((l) => l.minimoPct != null && l.projetadoPct < l.minimoPct && l.projetadoPct < antes[l.id].projetadoPct);
      if (caiu) return falha('piso', { limite: caiu.id, projetadoPct: caiu.projetadoPct, minimoPct: caiu.minimoPct });
      return null;
    }

    // Efeito do pedido antes de enviar: o disponível que fica na origem e a dotação nova do destino.
    function efeito({ de, para, valorMi }) {
      const d = chaveDe(de);
      const p = chaveDe(para);
      const v = Number(valorMi) || 0;
      const exec = ex();
      const o = programaDe(exec, d);
      const q = programaDe(exec, p);
      if (!o || !q) return null;
      const lims = GC.orcamento.limites({ ajustesExtra: { [d]: -v, [p]: v } }).filter((l) => l.minimoPct != null);
      return {
        origem: o.nome, destino: q.nome, origemDisponivelMi: r2(Math.max(0, o.disponivelMi - v)), destinoDotacaoMi: r2(q.dotacaoAtualMi + v),
        cabe: v > 0 && v <= o.disponivelMi + 1e-9, limites: lims.map((l) => ({ id: l.id, nome: l.nome, projetadoPct: l.projetadoPct, minimoPct: l.minimoPct })),
      };
    }

    let seq = 0;
    const novoId = () => {
      const max = estado.lista.reduce((m, r) => Math.max(m, +String(r.id).replace(/\D/g, '') || 0), 0);
      return `rm-${max + 1 + (seq++ * 0)}`;
    };
    const historico = (r, quem, txt) => { r.historico = r.historico || []; r.historico.push({ t: agora(), quem: quem.nome || '', texto: txt }); };

    // Pedido (secretaria, dentro da pasta ou da reserva) ou proposta (gestor geral, também entre pastas).
    // dados: { de: { programa } | { reserva: true }, para: { programa }, valorMi, motivo, ligacao: { contrato } | null }.
    function pedir(dados = {}, quem = {}, { proposta = false } = {}) {
      estado = ler();
      const d = chaveDe(dados.de);
      const p = chaveDe(dados.para);
      const exec = ex();
      const destino = exec.programas.find((x) => x.id === p);
      const origem = programaDe(exec, d);
      if (!destino) return falha('destino');
      if (!origem) return falha('origem');
      if (d === p) return falha('mesmo');
      const valor = r2(Number(dados.valorMi));
      if (!(valor > 0)) return falha('valor');
      const motivo = texto(dados.motivo);
      if (!motivo) return falha('motivo');
      // A secretaria só remaneja dentro da pasta (ou da reserva); entre pastas é proposta do gestor geral.
      if (!proposta && d !== 'reserva' && origem.area !== destino.area) return falha('outra_pasta');
      if (estado.lista.some((r) => ABERTOS.includes(r.status) && chaveDe(r.de) === d && chaveDe(r.para) === p)) return falha('repetido');
      const f = conferirValor(d, p, valor);
      if (f) return f;
      const r = {
        id: novoId(), tipo: proposta ? 'proposta' : 'pedido', area: destino.area,
        de: d === 'reserva' ? { reserva: true } : { programa: d, area: origem.area }, para: { programa: p, area: destino.area },
        valorMi: valor, motivo, ligacao: dados.ligacao && dados.ligacao.contrato ? { contrato: dados.ligacao.contrato } : null,
        status: 'pendente', parecer: null,
        pedidoPor: { id: quem.id || null, nome: quem.nome || '', area: quem.area || null }, pedidoEm: agora(),
        decididoPor: null, decididoEm: null, valorAprovadoMi: null, justificativa: '',
        historico: [],
      };
      historico(r, quem, `${proposta ? 'Propôs' : 'Pediu'} R$ ${valor.toLocaleString('pt-BR')} mi de ${origem.nome} para ${destino.nome}`);
      estado.lista.push(r);
      gravar();
      emitir('pedir', r);
      return { ok: true, remanejamento: r };
    }

    // Parecer de outro gestor da cidade: só no pendente, nunca por quem pediu.
    function conferir(id, { sentido, nota = '' } = {}, quem = {}) {
      estado = ler();
      const r = buscar(id);
      if (!r) return falha('nao_encontrado');
      if (r.status !== 'pendente') return falha('estado');
      if (quem.id && r.pedidoPor.id === quem.id) return falha('quatro_olhos');
      if (sentido !== 'favoravel' && sentido !== 'contrario') return falha('sentido');
      if (!texto(nota)) return falha('nota');
      r.status = 'conferido';
      r.parecer = { quem: quem.id || null, quemNome: quem.nome || '', em: agora(), sentido, nota: texto(nota) };
      historico(r, quem, `Parecer ${sentido === 'favoravel' ? 'favorável' : 'contrário'}: ${texto(nota)}`);
      gravar();
      emitir('conferir', r);
      return { ok: true, remanejamento: r };
    }

    // Decisão: só no conferido, nunca por quem conferiu. decisao: 'aprovar' | 'parcial' | 'negar'.
    // As regras da decisão, sem gravar nada: devolve a falha ou { ok, valor, just }. É o que validarDecisao usa para
    // dizer o que falta ANTES da janela de confirmar (js/financas-acoes.js), e o que decidir confere de novo ao gravar.
    function checarDecisao(r, { decisao, valorAprovadoMi = null, justificativa = '' } = {}, quem = {}) {
      if (!r) return falha('nao_encontrado');
      if (r.status !== 'conferido') return falha('estado');
      if (quem.id && r.parecer && r.parecer.quem === quem.id) return falha('quatro_olhos');
      if (!['aprovar', 'parcial', 'negar'].includes(decisao)) return falha('decisao');
      const just = texto(justificativa);
      let valor = 0;
      if (decisao === 'negar') {
        if (!just) return falha('justificativa');
      } else {
        valor = decisao === 'aprovar' ? r.valorMi : r2(Number(valorAprovadoMi));
        if (decisao === 'parcial' && !(valor > 0 && valor < r.valorMi)) return falha('valor_parcial');
        // De novo na hora da decisão: o empenhado pode ter subido e o piso pode ter apertado.
        const f = conferirValor(chaveDe(r.de), chaveDe(r.para), valor);
        if (f) return f;
      }
      return { ok: true, valor, just };
    }
    function validarDecisao(id, dados = {}, quem = {}) {
      estado = ler();
      const c = checarDecisao(buscar(id), dados, quem);
      return c.ok ? { ok: true } : c;
    }

    function decidir(id, dados = {}, quem = {}) {
      estado = ler();
      const r = buscar(id);
      const c = checarDecisao(r, dados, quem);
      if (!c.ok) return c;
      const { decisao } = dados;
      const { valor, just } = c;
      r.status = decisao === 'negar' ? 'negado' : decisao === 'parcial' ? 'parcial' : 'aprovado';
      r.valorAprovadoMi = decisao === 'negar' ? null : valor;
      r.justificativa = just;
      r.decididoPor = { id: quem.id || null, nome: quem.nome || '' };
      r.decididoEm = agora();
      r.vistoPelaPasta = false; // a secretaria vê a decisão na caixa até abrir
      historico(r, quem, decisao === 'negar' ? `Negou: ${just}` : `${decisao === 'parcial' ? 'Aprovou em parte' : 'Aprovou'}: R$ ${valor.toLocaleString('pt-BR')} mi${just ? ` · ${just}` : ''}`);
      gravar();
      if (decisao !== 'negar') alinhar();
      emitir('decidir', r);
      return { ok: true, remanejamento: r };
    }

    // Cancelar: só o pendente, só quem pediu.
    function cancelar(id, quem = {}) {
      estado = ler();
      const r = buscar(id);
      if (!r) return falha('nao_encontrado');
      if (r.status !== 'pendente') return falha('estado');
      if (!quem.id || r.pedidoPor.id !== quem.id) return falha('so_quem_pediu');
      r.status = 'cancelado';
      historico(r, quem, 'Cancelou o pedido');
      gravar();
      emitir('cancelar', r);
      return { ok: true, remanejamento: r };
    }

    // A secretaria abriu a decisão (sai da caixa "Para fazer hoje").
    function marcarVisto(id) {
      estado = ler();
      const r = buscar(id);
      if (!r || r.vistoPelaPasta !== false) return false;
      r.vistoPelaPasta = true;
      gravar();
      return true;
    }

    return {
      lista, buscar, ajustes, efeito, pedir, conferir, decidir, validarDecisao, cancelar, marcarVisto,
      abertos: () => estado.lista.filter((r) => ABERTOS.includes(r.status)),
      daArea: (area) => estado.lista.filter((r) => r.area === area || (r.de && r.de.area === area)),
      recarregar() { estado = ler(); alinhar(); emitir('recarga', null); },
      ouvir(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };

  // Exemplos da demonstração (só no navegador, gravados na primeira vez): um aprovado em agosto, um conferido esperando
  // a decisão da prefeita e um pedido da Infraestrutura esperando conferência (ligado ao contrato da iluminação).
  function exemplos() {
    const dia = (iso, h = 10) => new Date(`${GC.relogio.data(iso)}T${String(h).padStart(2, '0')}:00:00`).getTime();
    const k = ((GC.cidade && GC.cidade.populacao) || 250000) / 250000;
    const v = (n) => Math.max(0.1, Math.round(n * k * 10) / 10);
    const sec = (a) => ({ id: `u-${a}`, nome: ((GC.data.usuarios || []).find((u) => u.id === `u-${a}`) || { nome: 'Secretaria' }).nome, area: a });
    const nome = (id) => ((GC.data.usuarios || []).find((u) => u.id === id) || { nome: '' }).nome;
    return [
      {
        id: 'rm-1', tipo: 'pedido', area: 'saude', de: { programa: 'sau-obras', area: 'saude' }, para: { programa: 'sau-farmacia', area: 'saude' },
        valorMi: v(2), motivo: 'Compra extra de insulina e antibióticos: a obra da UTI atrasou e o dinheiro dela não sai este ano.', ligacao: null,
        status: 'aprovado', parecer: { quem: 'u-gabinete', quemNome: nome('u-gabinete'), em: dia('2026-08-14'), sentido: 'favoravel', nota: 'A obra não empenha mais este ano; o remédio falta agora.' },
        pedidoPor: sec('saude'), pedidoEm: dia('2026-08-12'), decididoPor: { id: 'u-prefeita', nome: nome('u-prefeita') }, decididoEm: dia('2026-08-16'),
        valorAprovadoMi: v(2), justificativa: '', vistoPelaPasta: true,
        historico: [{ t: dia('2026-08-12'), quem: sec('saude').nome, texto: 'Pediu o remanejamento' }, { t: dia('2026-08-14'), quem: nome('u-gabinete'), texto: 'Parecer favorável' }, { t: dia('2026-08-16'), quem: nome('u-prefeita'), texto: 'Aprovou' }],
      },
      {
        id: 'rm-2', tipo: 'pedido', area: 'educacao', de: { programa: 'edu-obras', area: 'educacao' }, para: { programa: 'edu-transporte', area: 'educacao' },
        valorMi: v(0.8), motivo: (GC.trocarNomes || ((t) => t))('Mais duas rotas de ônibus escolar na zona rural do Alto da Serra a partir de fevereiro.'), ligacao: null,
        status: 'conferido', parecer: { quem: 'u-gabinete', quemNome: nome('u-gabinete'), em: dia('2026-11-04', 15), sentido: 'favoravel', nota: 'Construção e reforma de escolas não vai usar tudo até dezembro; transporte também conta no piso.' },
        pedidoPor: sec('educacao'), pedidoEm: dia('2026-11-03'), decididoPor: null, decididoEm: null, valorAprovadoMi: null, justificativa: '',
        historico: [{ t: dia('2026-11-03'), quem: sec('educacao').nome, texto: 'Pediu o remanejamento' }, { t: dia('2026-11-04', 15), quem: nome('u-gabinete'), texto: 'Parecer favorável' }],
      },
      {
        id: 'rm-3', tipo: 'pedido', area: 'infraestrutura', de: { programa: 'infra-vias', area: 'infraestrutura' }, para: { programa: 'infra-iluminacao', area: 'infraestrutura' },
        valorMi: v(1.2), motivo: 'Troca emergencial de luminárias queimadas no Centro enquanto o contrato da iluminação vence.', ligacao: { contrato: 'ct-luz' },
        status: 'pendente', parecer: null,
        pedidoPor: sec('infraestrutura'), pedidoEm: dia('2026-11-05', 9), decididoPor: null, decididoEm: null, valorAprovadoMi: null, justificativa: '',
        historico: [{ t: dia('2026-11-05', 9), quem: sec('infraestrutura').nome, texto: 'Pediu o remanejamento' }],
      },
    ];
  }
  GC.exemplosRemanejamento = exemplos;

  // Instância do navegador, por cidade (com os exemplos). Sem localStorage (testes), memória e sem exemplos.
  const local = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  GC.CHAVE_ORCAMENTO = `gc.orcamento.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.registroOrcamento = GC.criarRegistroOrcamento(local ? {
    chave: GC.CHAVE_ORCAMENTO,
    exemplos,
    armazenamento: {
      ler(k) { try { return JSON.parse(local.getItem(k)); } catch (e) { return null; } },
      gravar(k, v) { try { if (v == null) local.removeItem(k); else local.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    },
  } : { chave: GC.CHAVE_ORCAMENTO });
  // Os aprovados mudam a dotação das pastas: alinha ao carregar.
  if (GC.orcamento && GC.orcamento.alinhar && GC.data.secretarias) GC.orcamento.alinhar();
})(window.GC = window.GC || {});
