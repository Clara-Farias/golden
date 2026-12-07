(function (GC) {
  // Tela Participação do painel (#/participacao[/<ciclo> | /nova]): as votações de prioridades e as consultas públicas
  // do Portal do Cidadão (js/participacao.js). O gestor geral abre, encerra e lê os comentários; o resultado é só
  // contagem (nunca quem votou: o comentário nem chega com a conta). As ações vão para cb.agir (js/app/telas.js),
  // que confere a permissão participacao.gerir, passa pelo "Desfazer" e audita.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome) => `<i class="ti ti-${nome}" aria-hidden="true"></i>`;
  const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const nomeBairro = (id) => (id ? (GC.data.bairros.find((b) => b.id === id) || {}).nome || id : 'Cidade toda');
  const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const SIT = { aberto: 'Aberta', encerrado: 'Encerrada', em_breve: 'Em breve' };
  const ERROS = { titulo: 'Escreva um título de pelo menos 4 letras.', prazo: 'Escolha a data de fechamento (hoje ou depois).', opcoes: 'Escreva pelo menos 2 propostas, uma por linha.', perguntas: 'Escreva a pergunta e pelo menos 2 alternativas, uma por linha.', permissao: 'Só o gestor geral abre e encerra votações.', fechado: 'Esta votação já está encerrada.' };

  // cb: { ir(rota), agir(acao, dados) → { ok, motivo, ciclo } }
  GC.criarTelaParticipacao = function (el, cb) {
    let rota = { tela: 'participacao', id: null };
    let erro = '';
    let tipoNovo = 'prioridades';
    let ultimoHtml = null;
    const reg = () => GC.participacao;
    const pode = () => GC.pode('participacao.gerir');

    function htmlResultado(c) {
      const r = reg().resultado(c.id);
      const linha = (rot, pct, n) => `<li><span>${esc(rot)}</span><span class="pt2-barra" aria-hidden="true"><span style="width:${pct}%"></span></span><b>${pct}%</b><small>${n.toLocaleString('pt-BR')}</small></li>`;
      if (r.tipo === 'prioridades') return `<ol class="pt2-res">${r.opcoes.map((o) => linha(`${o.titulo}${o.estimativaMi ? ` (R$ ${o.estimativaMi.toLocaleString('pt-BR')} mi)` : ''}`, o.pct, o.votos)).join('')}</ol>`;
      return r.perguntas.map((p) => `<h4>${esc(p.texto)}</h4><ol class="pt2-res">${p.alternativas.map((a) => linha(a.texto, a.pct, a.votos)).join('')}</ol>`).join('');
    }
    function htmlFicha(c) {
      if (!c) return `<p class="pt2-vazio">${ic('checkbox')} Escolha uma votação ou consulta para ver o resultado e os comentários.</p>`;
      const coms = reg().comentarios(c.id);
      return `<article class="pt2-ficha">
        <p class="pt2-tipo">${esc(GC.TIPOS_PARTICIPACAO[c.tipo])} · ${esc(nomeBairro(c.bairroId))}</p>
        <h3 id="pt2-ficha-t" tabindex="-1">${esc(c.titulo)}</h3>
        <p class="pt2-meta"><span class="pt2-sit ${esc(c.situacao)}">${SIT[c.situacao]}</span> de ${esc(dataBr(c.abreEm))} a ${esc(dataBr(c.fechaEm))}${c.encerradoEm ? ` · encerrada antes, em ${esc(quando(c.encerradoEm))}` : ''}</p>
        <p>${esc(c.texto)}</p>
        <p class="pt2-frase">${esc(reg().frase(c.id))}</p>
        ${htmlResultado(c)}
        <section class="pt2-coms"><h4>${ic('message')} Comentários (${coms.length})</h4>
          <p class="pt2-dica">${ic('lock')} Chegam sem nome nem conta: só o texto.</p>
          ${coms.length ? `<ul>${coms.map((x) => `<li><small>${esc(quando(x.em))}</small> ${esc(x.texto)}</li>`).join('')}</ul>` : '<p class="pt2-vazio">Nenhum comentário ainda.</p>'}</section>
        ${pode() && c.situacao === 'aberto' ? `<div class="pt2-acoes"><button type="button" class="btn-sec" data-pt2="encerrar">${ic('lock')} Encerrar agora</button></div>` : ''}
        <p class="pt2-erro" role="alert">${esc(erro)}</p>
      </article>`;
    }
    function htmlNova() {
      if (!pode()) return `<p class="pt2-vazio">${ic('lock')} Só o gestor geral abre votações e consultas.</p>`;
      const bairros = GC.data.bairros.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const fecha = GC.somarDiasIso ? GC.somarDiasIso(GC.relogio.hoje, 14) : GC.relogio.hoje;
      return `<form class="pt2-form" data-pt2-form="nova"><h3>${ic('plus')} Nova votação ou consulta</h3>
        <div class="pt2-tipos" role="group" aria-label="Tipo">${Object.entries(GC.TIPOS_PARTICIPACAO).map(([id, n]) => `<button type="button" data-pt2-tipo="${id}" aria-pressed="${tipoNovo === id}">${esc(n)}</button>`).join('')}</div>
        <label>Título <input name="titulo" maxlength="80" required placeholder="${tipoNovo === 'prioridades' ? 'Ex.: Prioridades do Centro para 2027' : 'Ex.: Horário da feira de domingo'}"></label>
        <label>Texto para o morador <textarea name="texto" rows="2" maxlength="400"></textarea></label>
        <div class="pt2-linha"><label>Bairro <select name="bairroId"><option value="">Cidade toda</option>${bairros.map((b) => `<option value="${b.id}">${esc(b.nome)}</option>`).join('')}</select></label>
          <label>Fecha em <input type="date" name="fechaEm" value="${fecha}" min="${GC.relogio.hoje}" required></label></div>
        ${tipoNovo === 'prioridades' ? '<label>Propostas (uma por linha, até 8) <textarea name="opcoes" rows="5" required></textarea></label>'
          : '<label>Pergunta <input name="pergunta" maxlength="160" required></label><label>Alternativas (uma por linha) <textarea name="alternativas" rows="4" required></textarea></label>'}
        <p class="pt2-erro" role="alert">${esc(erro)}</p>
        <div class="pt2-acoes"><button type="button" class="btn-sec" data-pt2="cancelar">Cancelar</button><button type="submit" class="btn-primario">${ic('send')} Abrir no portal</button></div></form>`;
    }

    function desenhar(focar) {
      const lista = reg() ? reg().ciclos() : [];
      const novo = rota.id === 'nova';
      const atual = !novo && rota.id ? lista.find((c) => c.id === rota.id) || null : null;
      const abertas = lista.filter((c) => c.situacao === 'aberto');
      const item = (c) => `<li><button type="button" class="pt2-item${atual && atual.id === c.id ? ' atual' : ''}" data-pt2-abrir="${esc(c.id)}">
        <span class="pt2-item-txt"><b>${esc(c.titulo)}</b><small>${esc(GC.TIPOS_PARTICIPACAO[c.tipo])} · ${esc(nomeBairro(c.bairroId))} · ${esc(reg().frase(c.id))}</small></span>
        <span class="pt2-sit ${esc(c.situacao)}">${SIT[c.situacao]}</span></button></li>`;
      const html = `
        <header class="sec-topo"><div><h2>${ic('checkbox')} Participação</h2>
          <p class="pt2-sub">Votações de prioridades e consultas públicas do Portal do Cidadão. O portal mostra só os totais; os comentários chegam sem nome.</p></div>
          ${pode() ? `<span class="sec-acoes"><button type="button" class="btn-primario" data-pt2="nova">${ic('plus')} Nova votação ou consulta</button></span>` : ''}</header>
        <ul class="pt2-numeros"><li><b>${abertas.length}</b><span>abertas agora</span></li>
          <li><b>${abertas.reduce((n, c) => n + reg().resultado(c.id).pessoas, 0).toLocaleString('pt-BR')}</b><span>pessoas nas abertas</span></li>
          <li><b>${lista.reduce((n, c) => n + reg().comentarios(c.id).length, 0)}</b><span>comentários</span></li></ul>
        <div class="pt2-corpo">
          <section class="rel-cartao pt2-lista" aria-label="Votações e consultas"><ul>${lista.map(item).join('')}</ul></section>
          <section class="rel-cartao pt2-lado" aria-live="polite">${novo ? htmlNova() : htmlFicha(atual)}</section>
        </div>`;
      // O painel redesenha a cada passo da cidade: só troca o HTML quando algo mudou (o botão não some debaixo do dedo).
      if (html !== ultimoHtml) { el.innerHTML = html; ultimoHtml = html; ligar(atual); }
      if (focar) { const t = el.querySelector('#pt2-ficha-t, .pt2-form input'); if (t) t.focus(); }
    }
    function ligar(atual) {
      const on = (k, fn) => { const b = el.querySelector(`[data-pt2="${k}"]`); if (b) b.onclick = fn; };
      el.querySelectorAll('[data-pt2-abrir]').forEach((b) => { b.onclick = () => { erro = ''; cb.ir({ tela: 'participacao', id: b.dataset.pt2Abrir }); }; });
      on('nova', () => { erro = ''; cb.ir({ tela: 'participacao', id: 'nova' }); });
      on('cancelar', () => { erro = ''; cb.ir({ tela: 'participacao', id: null }); });
      on('encerrar', () => {
        const r = cb.agir('encerrar', { id: atual.id });
        erro = r && r.ok ? '' : ERROS[r && r.motivo] || (r && r.motivo === 'confirmar' ? '' : 'Não deu certo.');
        desenhar(false);
      });
      el.querySelectorAll('[data-pt2-tipo]').forEach((b) => { b.onclick = () => { tipoNovo = b.dataset.pt2Tipo; erro = ''; desenhar(false); }; });
      const f = el.querySelector('[data-pt2-form="nova"]');
      if (f) f.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const linhas = (k) => String(fd.get(k) || '').split('\n').map((x) => x.trim()).filter(Boolean);
        const dados = { tipo: tipoNovo, titulo: fd.get('titulo'), texto: fd.get('texto'), bairroId: fd.get('bairroId') || null, fechaEm: fd.get('fechaEm') };
        if (tipoNovo === 'prioridades') dados.opcoes = linhas('opcoes');
        else dados.perguntas = [{ texto: fd.get('pergunta'), alternativas: linhas('alternativas') }];
        const r = cb.agir('criar', dados);
        if (!r || !r.ok) { erro = ERROS[r && r.motivo] || 'Não deu para abrir.'; desenhar(false); return; }
        erro = '';
        cb.ir({ tela: 'participacao', id: r.ciclo.id });
      };
    }
    return {
      mostrar(r) { const mudou = r.id !== rota.id; rota = Object.assign({ tela: 'participacao', id: null }, r); if (mudou) erro = ''; desenhar(mudou && !!r.id); },
      atualizar() { if (!el.querySelector('.pt2-form :focus')) desenhar(false); },
    };
  };
})(window.GC = window.GC || {});
