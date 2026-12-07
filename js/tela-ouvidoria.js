(function (GC) {
  // Tela Ouvidoria do painel (#/ouvidoria[/sit:…][/sec:…][/tipo:…][/<protocolo>]): as manifestações que os moradores
  // mandaram pelo Portal do Cidadão (js/ouvidoria.js). A secretaria responde, pede mais prazo (uma vez, com motivo)
  // ou passa a outra pasta; o gestor geral vê todas e só passa de pasta. Os filtros (menos a busca) vão para o endereço.
  // Nunca aparece quem mandou: só "identificada (sigilo da ouvidoria)" ou "anônima". As ações vão para cb.agir
  // (js/app/telas.js), que confere GC.podeNaOuvidoria, passa pelo "Desfazer" e audita.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome) => `<i class="ti ti-${nome}" aria-hidden="true"></i>`;
  const DIA = 1440 * 60000;
  const SITUACOES = [['abertas', 'Para responder'], ['vencidas', 'Prazo passou'], ['respondidas', 'Respondidas'], ['todas', 'Todas']];
  const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const dia = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const MOTIVOS = {
    permissao: 'Você não pode fazer isso nesta manifestação.', estado: 'Esta manifestação já foi respondida.', texto: `Escreva a resposta (pelo menos ${GC.MIN_RESPOSTA_OUVIDORIA || 10} letras).`,
    texto_longo: 'A resposta passou de 1.000 caracteres.', motivo: 'Diga o motivo do novo prazo.', ja_prorrogada: 'O prazo já foi prorrogado uma vez.', area: 'Escolha outra secretaria.',
  };

  // cb: { ir(rota), agir(acao, protocolo, dados) → { ok, motivo }, areas() → pastas do perfil (null = todas) }.
  GC.criarTelaOuvidoria = function (el, cb) {
    let rota = { tela: 'ouvidoria' };
    let busca = '';
    let erro = '';
    let aberto = null; // 'responder' | 'prorrogar' | 'encaminhar'
    let rascunho = null; // o que já foi escrito no formulário aberto (o painel redesenha sozinho)
    const reg = () => GC.ouvidoria;
    const nomeArea = (id) => GC.secretariaDaArea(id);
    const nomeBairro = (id) => ((GC.data.bairros.find((b) => b.id === id) || {}).nome || '');
    const sit = () => (SITUACOES.some(([v]) => v === rota.sit) ? rota.sit : 'abertas');
    const visiveis = () => { const a = cb.areas(); return reg() ? reg().todas().filter((m) => !a || a.includes(m.area)) : []; };

    function noFiltro(m, { semSit = false } = {}) {
      const t = GC.agora();
      if (rota.sec && m.area !== rota.sec) return false;
      if (rota.tipo && m.tipo !== rota.tipo) return false;
      if (busca) { const txt = normal([m.protocolo, m.assunto, m.texto, nomeBairro(m.bairroId), nomeArea(m.area)].join(' ')); if (!normal(busca).split(/\s+/).every((p) => txt.includes(p))) return false; }
      if (semSit) return true;
      const s = sit();
      if (s === 'abertas') return GC.ouvidoriaAberta(m);
      if (s === 'vencidas') return GC.ouvidoriaVencida(m, t);
      if (s === 'respondidas') return !!m.resposta;
      return true;
    }
    const contar = (lista, s) => lista.filter((m) => (s === 'abertas' ? GC.ouvidoriaAberta(m) : s === 'vencidas' ? GC.ouvidoriaVencida(m) : s === 'respondidas' ? !!m.resposta : true)).length;

    function prazoTexto(m) {
      if (!GC.ouvidoriaAberta(m)) return m.resposta ? `Respondida em ${dia(m.resposta.em)}` : '';
      const d = GC.diasParaOuvidoria(m);
      return d < 0 ? `Prazo passou há ${-d} ${-d === 1 ? 'dia' : 'dias'}` : d === 0 ? 'Responder hoje' : `Responder em ${d} ${d === 1 ? 'dia' : 'dias'} (até ${dia(m.prazoEm)})`;
    }
    const chipSit = (m) => {
      const v = GC.ouvidoriaVencida(m);
      return `<span class="ov-sit ${v ? 'vencida' : m.situacao}">${esc(v ? 'Prazo passou' : GC.SITUACOES_OUVIDORIA[m.situacao])}</span>`;
    };
    const tipoDe = (m) => GC.TIPOS_OUVIDORIA[m.tipo] || { nome: m.tipo, icone: 'message' };

    function htmlItem(m) {
      const tp = tipoDe(m);
      return `<li><button type="button" class="ov-item${rota.id === m.protocolo ? ' atual' : ''}" data-ov-abrir="${esc(m.protocolo)}" aria-current="${rota.id === m.protocolo}">
        <span class="ov-item-ic ${esc(m.tipo)}">${ic(tp.icone)}</span>
        <span class="ov-item-txt"><b>${esc(tp.nome)}: ${esc(m.assunto)}</b>
          <small>${esc(m.protocolo)} · ${esc(nomeArea(m.area))}${m.bairroId ? ` · ${esc(nomeBairro(m.bairroId))}` : ''}</small>
          <small class="${GC.ouvidoriaVencida(m) ? 'ov-atraso' : ''}">${esc(prazoTexto(m))}</small></span>
        ${chipSit(m)}</button></li>`;
    }

    function htmlFicha(m) {
      if (!m) return `<p class="ov-vazio">${ic('message-2')} Escolha uma manifestação na lista para ler e responder.</p>`;
      const tp = tipoDe(m);
      const pode = (a) => GC.podeNaOuvidoria(a, m);
      const areas = GC.data.areas.filter((a) => a.id !== m.area);
      const form = aberto === 'responder' && pode('responder') ? `<form class="ov-form" data-ov-form="responder">
            <label>Resposta ao morador <textarea name="texto" rows="5" maxlength="${GC.MAX_TEXTO_OUVIDORIA}" required placeholder="Escreva em linguagem simples: o que foi feito ou o que vai ser feito, e quando.">${esc(rascunho != null ? rascunho : m.tipo === 'elogio' ? GC.RESPOSTA_ELOGIO_OUVIDORIA : '')}</textarea></label>
            <p class="ov-dica">${ic('eye')} O morador lê esta resposta no portal, assinada pela ${esc(nomeArea(m.area))}.</p>
            <div class="ov-form-pe"><button type="button" class="btn-sec" data-ov="cancelar">Cancelar</button><button type="submit" class="btn-primario">${ic('send')} Enviar resposta</button></div></form>`
        : aberto === 'prorrogar' && pode('prorrogar') ? `<form class="ov-form" data-ov-form="prorrogar">
            <label>Por que precisa de mais ${GC.PRAZO_OUVIDORIA_DIAS} dias? <textarea name="motivo" rows="3" maxlength="300" required placeholder="O morador vê este motivo.">${esc(rascunho || '')}</textarea></label>
            <div class="ov-form-pe"><button type="button" class="btn-sec" data-ov="cancelar">Cancelar</button><button type="submit" class="btn-primario">${ic('calendar-time')} Pedir mais prazo</button></div></form>`
          : aberto === 'encaminhar' && pode('encaminhar') ? `<form class="ov-form" data-ov-form="encaminhar">
            <label>Passar para <select name="area" required><option value="">Escolha a secretaria…</option>${areas.map((a) => `<option value="${esc(a.id)}">${esc(a.secretaria.nome)}</option>`).join('')}</select></label>
            <label>Motivo (opcional) <input name="motivo" maxlength="200" placeholder="Ex.: a coleta é da Limpeza Urbana"></label>
            <div class="ov-form-pe"><button type="button" class="btn-sec" data-ov="cancelar">Cancelar</button><button type="submit" class="btn-primario">${ic('arrow-forward-up')} Passar</button></div></form>` : '';
      const botoes = [
        pode('responder') && m.tipo === 'elogio' ? `<button type="button" class="btn-primario" data-ov="agradecer">${ic('heart-handshake')} Agradecer</button>` : '',
        pode('responder') ? `<button type="button" class="${m.tipo === 'elogio' ? 'btn-sec' : 'btn-primario'}" data-ov="responder">${ic('message-reply')} Responder</button>` : '',
        pode('prorrogar') ? `<button type="button" class="btn-sec" data-ov="prorrogar">${ic('calendar-time')} Pedir mais ${GC.PRAZO_OUVIDORIA_DIAS} dias</button>` : '',
        pode('encaminhar') ? `<button type="button" class="btn-sec" data-ov="encaminhar">${ic('arrow-forward-up')} Passar a outra secretaria</button>` : '',
      ].join('');
      const av = m.avaliacao;
      return `<article class="ov-ficha" aria-labelledby="ov-ficha-t">
        <header><p class="ov-ficha-tipo ${esc(m.tipo)}">${ic(tp.icone)} ${esc(tp.nome)} · ${esc(m.protocolo)}</p>
          <h3 id="ov-ficha-t" tabindex="-1">${esc(m.assunto)}</h3>
          <p class="ov-ficha-meta">${chipSit(m)} ${esc(nomeArea(m.area))}${m.bairroId ? ` · ${esc(nomeBairro(m.bairroId))}` : ''} · recebida em ${esc(dia(m.criadaEm))}</p>
          <p class="ov-ficha-quem">${ic(m.identificada ? 'lock' : 'user-question')} ${m.identificada ? 'Manifestação identificada (sigilo da ouvidoria): a resposta chega ao morador pelo portal.' : 'Manifestação anônima: o morador acompanha só pelo protocolo.'}</p></header>
        <blockquote class="ov-texto">${esc(m.texto)}</blockquote>
        <p class="ov-prazo ${GC.ouvidoriaVencida(m) ? 'ov-atraso' : ''}">${ic('clock')} ${esc(prazoTexto(m))}${m.prorrogadaEm ? ` · prazo prorrogado: ${esc(m.motivoProrrogacao)}` : ''}</p>
        ${m.resposta ? `<section class="ov-resposta"><h4>${ic('message-reply')} Resposta da ${esc(nomeArea(m.resposta.quem.area))}</h4><p>${esc(m.resposta.texto)}</p><small>${esc(quando(m.resposta.em))}</small></section>` : ''}
        ${av ? `<p class="ov-avaliacao">${ic('star-filled')} O morador deu ${av.nota} de 5 · ${av.resolvido ? 'disse que resolveu' : 'disse que não resolveu'}${av.comentario ? ` · “${esc(av.comentario)}”` : ''}</p>` : m.resposta && m.identificada ? `<p class="ov-avaliacao suave">${ic('star')} Esperando a avaliação do morador.</p>` : ''}
        ${botoes ? `<div class="ov-acoes">${botoes}</div>` : ''}
        ${form}
        <p class="ov-erro" role="alert">${esc(erro)}</p>
        <details class="ov-historico"><summary>${ic('timeline')} Linha do tempo</summary><ul>${m.historico.slice().reverse().map((h) => `<li><small>${esc(quando(h.t))}</small> ${esc(h.texto)}</li>`).join('')}</ul></details>
      </article>`;
    }

    function desenhar(focarFicha) {
      const todas = visiveis();
      const base = todas.filter((m) => noFiltro(m, { semSit: true }));
      const lista = base.filter((m) => noFiltro(m)).sort((a, b) => (GC.ouvidoriaAberta(b) - GC.ouvidoriaAberta(a)) || (GC.ouvidoriaAberta(a) ? a.prazoEm - b.prazoEm : b.criadaEm - a.criadaEm));
      const est = reg() ? reg().estatisticas({ areas: cb.areas() }) : { abertas: 0, vencidas: 0, respondidas: 0, avaliadas: 0, notaMedia: null };
      const atual = rota.id ? todas.find((m) => m.protocolo === rota.id) || null : null;
      const areasVer = cb.areas();
      const campoBusca = el.querySelector('.ov-busca input');
      const comFoco = campoBusca && document.activeElement === campoBusca;
      el.innerHTML = `
        <header class="sec-topo"><div><h2>${ic('message-chatbot')} Ouvidoria</h2>
          <p class="ov-sub">Elogios, reclamações, sugestões e pedidos de informação dos moradores, pelo Portal do Cidadão. Quem responde é a secretaria, em até ${GC.PRAZO_OUVIDORIA_DIAS} dias.</p></div></header>
        <ul class="ov-numeros" aria-label="Resumo da ouvidoria">
          <li><button type="button" data-ov-sit="abertas" aria-pressed="${sit() === 'abertas'}"><b>${est.abertas}</b><span>para responder</span></button></li>
          <li class="${est.vencidas ? 'critica' : ''}"><button type="button" data-ov-sit="vencidas" aria-pressed="${sit() === 'vencidas'}"><b>${est.vencidas}</b><span>com o prazo passado</span></button></li>
          <li><button type="button" data-ov-sit="respondidas" aria-pressed="${sit() === 'respondidas'}"><b>${est.respondidas}</b><span>respondidas</span></button></li>
          <li><div><b>${est.notaMedia == null ? '—' : `${String(est.notaMedia).replace('.', ',')} de 5`}</b><span>${est.avaliadas} ${est.avaliadas === 1 ? 'resposta avaliada' : 'respostas avaliadas'}</span></div></li>
        </ul>
        <form class="rel-cartao ov-filtros" role="search" aria-label="Filtrar as manifestações">
          <label class="ov-busca">${ic('search')}<input type="search" name="busca" value="${esc(busca)}" placeholder="Buscar protocolo, assunto ou bairro…" aria-label="Buscar nas manifestações"></label>
          <div class="ov-chips" role="group" aria-label="Situação">${SITUACOES.map(([v, r]) => `<button type="button" data-ov-sit="${v}" aria-pressed="${sit() === v}">${esc(r)} <small>${contar(base, v)}</small></button>`).join('')}</div>
          <div class="ov-selects">
            <label>Tipo <select data-ov-filtro="tipo"><option value="">Todos</option>${Object.entries(GC.TIPOS_OUVIDORIA).map(([id, t]) => `<option value="${id}"${rota.tipo === id ? ' selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></label>
            ${!areasVer || areasVer.length > 1 ? `<label>Secretaria <select data-ov-filtro="sec"><option value="">Todas</option>${GC.data.areas.filter((a) => !areasVer || areasVer.includes(a.id)).map((a) => `<option value="${a.id}"${rota.sec === a.id ? ' selected' : ''}>${esc(a.secretaria.nome)}</option>`).join('')}</select></label>` : ''}
          </div>
        </form>
        <div class="ov-corpo">
          <section class="rel-cartao ov-lista" aria-label="Manifestações">${lista.length ? `<ul>${lista.map(htmlItem).join('')}</ul>` : `<p class="ov-vazio">${ic('circle-check')} Nenhuma manifestação com estes filtros.</p>`}</section>
          <section class="rel-cartao ov-lado" aria-live="polite">${htmlFicha(atual)}</section>
        </div>`;
      ligar(atual);
      if (comFoco) { const b = el.querySelector('.ov-busca input'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
      if (focarFicha && atual) { const t = el.querySelector('#ov-ficha-t'); if (t) t.focus({ preventScroll: false }); }
    }

    const irCom = (mud) => cb.ir(Object.assign({ tela: 'ouvidoria' }, ['sit', 'sec', 'tipo', 'id'].reduce((o, k) => (rota[k] ? Object.assign(o, { [k]: rota[k] }) : o), {}), mud));
    function agir(acao, dados) {
      const r = cb.agir(acao, rota.id, dados);
      if (r && r.ok) { aberto = null; erro = ''; rascunho = null; } else erro = MOTIVOS[(r && r.motivo) || ''] || (r && r.motivo === 'confirmar' ? '' : 'Não deu certo. Tente de novo.');
      desenhar(false);
    }
    function ligar(m) {
      el.querySelector('.ov-filtros').onsubmit = (e) => e.preventDefault();
      el.querySelectorAll('[data-ov-sit]').forEach((b) => { b.onclick = () => irCom({ sit: b.dataset.ovSit === 'abertas' ? null : b.dataset.ovSit }); });
      el.querySelectorAll('[data-ov-filtro]').forEach((s) => { s.onchange = () => irCom({ [s.dataset.ovFiltro]: s.value || null }); });
      el.querySelectorAll('[data-ov-abrir]').forEach((b) => { b.onclick = () => { aberto = null; erro = ''; irCom({ id: b.dataset.ovAbrir }); }; });
      const busq = el.querySelector('.ov-busca input');
      busq.oninput = () => { busca = busq.value; desenhar(false); };
      const on = (k, fn) => { const b = el.querySelector(`[data-ov="${k}"]`); if (b) b.onclick = fn; };
      ['responder', 'prorrogar', 'encaminhar'].forEach((k) => on(k, () => { aberto = k; erro = ''; rascunho = null; desenhar(false); const c = el.querySelector('.ov-form textarea, .ov-form select'); if (c) c.focus(); }));
      const txt = el.querySelector('.ov-form textarea');
      if (txt) txt.oninput = () => { rascunho = txt.value; };
      on('cancelar', () => { aberto = null; erro = ''; rascunho = null; desenhar(false); });
      on('agradecer', () => agir('responder', { texto: GC.RESPOSTA_ELOGIO_OUVIDORIA }));
      const f = el.querySelector('[data-ov-form]');
      if (f && m) f.onsubmit = (e) => { e.preventDefault(); agir(f.dataset.ovForm, Object.fromEntries(new FormData(f))); };
    }

    return {
      mostrar(r) {
        const mudouId = r.id !== rota.id;
        rota = Object.assign({ tela: 'ouvidoria' }, r);
        if (mudouId) { aberto = null; erro = ''; rascunho = null; }
        desenhar(mudouId && !!r.id);
      },
      atualizar() { if (!el.querySelector('.ov-form :focus')) desenhar(false); },
    };
  };
})(window.GC = window.GC || {});
