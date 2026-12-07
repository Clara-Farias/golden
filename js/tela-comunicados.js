(function (GC) {
  // Tela "Mural dos servidores" do painel (#/comunicados[/<id>]): os comunicados que vão ao portal do servidor
  // (js/comunicados.js). O gestor geral publica para todos ou algumas pastas; o secretário, só para a pasta dele
  // (ou uma unidade dela). Cada comunicado mostra quantos servidores leram e, quando pede ciência, quem ainda falta.
  // Editar muda só o texto e a validade; retirar tira do mural. As ações vão a cb.agir (js/app/telas.js), que confere
  // GC.podeNoComunicado, passa pelo "Desfazer" e audita.
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 2).
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome) => `<i class="ti ti-${nome}" aria-hidden="true"></i>`;
  const DIA = 1440 * 60000;
  const dia = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const isoDia = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fimDoDia = (iso) => { if (!iso) return null; const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d, 23, 59).getTime(); };
  const nomeArea = (id) => ((GC.data.areas || []).find((a) => a.id === id) || { nome: id }).nome;

  // cb: { ir(rota), agir(acao, id, dados) → { ok, motivo }, areas() → pastas do perfil (null = todas) }.
  GC.criarTelaComunicados = function (el, cb) {
    let rota = { tela: 'comunicados' };
    let aberto = null; // 'novo' | 'editar:<id>'
    let erro = '';
    let verFora = false;
    const reg = () => GC.comunicados;
    const areasPerfil = () => cb.areas();
    // Pastas para as quais quem usa pode publicar (null = todas, e também "todos os servidores").
    const pastasQuePublica = () => (GC.data.areas || []).filter((a) => GC.podeNoComunicado('publicar', { publico: { tipo: 'pastas', areas: [a.id] } })).map((a) => a.id);
    const publicaParaTodos = () => GC.podeNoComunicado('publicar', { publico: { tipo: 'todos' } });
    const visivel = (c) => {
      const a = areasPerfil();
      if (!a) return true;
      const ap = GC.areasDoPublico(c.publico);
      return !ap || ap.some((x) => a.includes(x));
    };
    const unidadesDa = (area) => [...new Set((GC.data.usuarios || []).filter((u) => u.perfil === 'servidor' && u.area === area && u.unidade).map((u) => u.unidade))];

    function htmlForm() {
      const todos = publicaParaTodos();
      const pastas = pastasQuePublica();
      const umaPasta = !todos && pastas.length === 1;
      const unidades = pastas.flatMap((a) => unidadesDa(a).map((un) => ({ area: a, un })));
      const cats = Object.entries(GC.CATEGORIAS_COMUNICADO).map(([id, c]) => `<option value="${esc(id)}">${esc(c.nome)}</option>`).join('');
      return `<form class="cm-form" data-cm-form="novo">
          <h2>Novo comunicado</h2>
          <label class="cm-campo">Título<input name="titulo" maxlength="${GC.LIMITES_COMUNICADO.titulo}" required placeholder="Ex.: Recadastramento anual até 30/11"></label>
          <label class="cm-campo">Texto<textarea name="texto" rows="5" maxlength="${GC.LIMITES_COMUNICADO.texto}" required placeholder="O que muda, para quem, até quando e o que a pessoa precisa fazer."></textarea></label>
          <div class="cm-linha">
            <label class="cm-campo">Tipo<select name="categoria">${cats}</select></label>
            <label class="cm-campo">Vale até <small>opcional</small><input type="date" name="validade" min="${isoDia(GC.agora() + DIA)}"></label>
          </div>
          <fieldset class="cm-publico"><legend>Para quem</legend>
            ${todos ? '<label class="cm-op"><input type="radio" name="publico" value="todos" checked> Todos os servidores</label>' : ''}
            <label class="cm-op"><input type="radio" name="publico" value="pastas"${todos ? '' : ' checked'}> ${umaPasta ? esc(`Os servidores de ${nomeArea(pastas[0])}`) : 'Algumas secretarias'}</label>
            ${umaPasta ? `<input type="hidden" name="pasta" value="${esc(pastas[0])}">` : `<div class="cm-pastas" data-cm-se="pastas"${todos ? ' hidden' : ''}>${pastas.map((a) => `<label class="cm-op"><input type="checkbox" name="pasta" value="${esc(a)}"> ${esc(nomeArea(a))}</label>`).join('')}</div>`}
            ${unidades.length ? `<label class="cm-op"><input type="radio" name="publico" value="unidade"> Uma unidade</label>
            <label class="cm-campo" data-cm-se="unidade" hidden>Unidade<select name="unidade">${unidades.map((x) => `<option value="${esc(`${x.area}|${x.un}`)}">${esc(`${x.un} · ${nomeArea(x.area)}`)}</option>`).join('')}</select></label>` : ''}
          </fieldset>
          <label class="cm-op"><input type="checkbox" name="pedeCiencia"> Pede ciência (a pessoa confirma que leu; entra na fila dela até confirmar)</label>
          <label class="cm-op"><input type="checkbox" name="fixado"> Fixar no topo do mural</label>
          <p class="cm-erro" role="alert">${esc(erro)}</p>
          <div class="cm-pe"><button type="submit" class="btn-acao principal">${ic('send')} Publicar</button><button type="button" class="btn-sec" data-cm-fechar>Voltar</button></div>
        </form>`;
    }

    function htmlEditar(c) {
      return `<form class="cm-form cm-form-editar" data-cm-form="editar" data-cm-id="${esc(c.id)}">
          <p class="cm-dica">${ic('info-circle')} Dá para mudar o texto e a validade. ${c.pedeCiencia ? 'Com texto novo, quem já deu ciência vê que mudou e confirma de novo.' : 'Com texto novo, o comunicado volta a aparecer como não lido.'}</p>
          <label class="cm-campo">Texto<textarea name="texto" rows="5" maxlength="${GC.LIMITES_COMUNICADO.texto}" required>${esc(c.texto)}</textarea></label>
          <label class="cm-campo">Vale até <small>vazio = sem fim</small><input type="date" name="validade" value="${c.validoAte ? isoDia(c.validoAte) : ''}" min="${isoDia(GC.agora() + DIA)}"></label>
          <p class="cm-erro" role="alert">${esc(erro)}</p>
          <div class="cm-pe"><button type="submit" class="btn-acao principal">Salvar comunicado</button><button type="button" class="btn-sec" data-cm-fechar>Voltar</button></div>
        </form>`;
    }

    function htmlCartao(c) {
      const cat = GC.CATEGORIAS_COMUNICADO[c.categoria] || GC.CATEGORIAS_COMUNICADO.aviso;
      const noAr = GC.comunicadoNoAr(c);
      const al = GC.alcanceDoMural(c);
      const pode = (acao) => GC.podeNoComunicado(acao, c);
      const editando = aberto === `editar:${c.id}`;
      const pct = (n) => (al.total ? Math.round((n / al.total) * 100) : 0);
      const faltam = c.pedeCiencia ? al.faltamCiencia : al.faltamLer;
      const situacao = c.retiradoEm ? `Retirado em ${dia(c.retiradoEm)}` : !noAr ? `Venceu em ${dia(c.validoAte)}` : c.validoAte ? `Vale até ${dia(c.validoAte)}` : 'Sem data para sair';
      return `<li class="cm-cartao${c.fixado ? ' fixado' : ''}${noAr ? '' : ' fora'}${rota.id === c.id ? ' atual' : ''}" id="cm-${esc(c.id)}">
          <div class="cm-topo">
            <span class="cm-cat ${esc(c.categoria)}">${ic(cat.icone)} ${esc(cat.nome)}</span>
            ${c.fixado ? `<span class="cm-fixo">${ic('pin')} Fixado</span>` : ''}
            ${c.pedeCiencia ? `<span class="cm-pede">${ic('circle-check')} Pede ciência</span>` : ''}
            <span class="cm-quando">${esc(situacao)}</span>
          </div>
          <h3>${esc(c.titulo)}</h3>
          ${editando ? htmlEditar(c) : `<p class="cm-texto">${esc(c.texto)}</p>`}
          <p class="cm-meta">${ic('users')} ${esc(GC.textoPublicoComunicado(c.publico))} · ${esc(c.autor.nome || 'Prefeitura')} · ${esc(quando(c.publicadoEm))}${c.editadoEm ? ` · texto mudou em ${esc(quando(c.editadoEm))}` : ''}</p>
          <div class="cm-numeros">
            <div class="cm-num"><b>${al.leram} de ${al.total}</b> leram<span class="cm-barra"><i style="width:${pct(al.leram)}%"></i></span></div>
            ${c.pedeCiencia ? `<div class="cm-num"><b>${al.ciencia} de ${al.total}</b> deram ciência<span class="cm-barra ciencia"><i style="width:${pct(al.ciencia)}%"></i></span></div>` : ''}
          </div>
          ${faltam.length && noAr ? `<details class="cm-faltam"><summary>${esc(c.pedeCiencia ? `Faltam ${faltam.length} dar ciência` : `Faltam ${faltam.length} ler`)}</summary><ul>${faltam.map((u) => `<li>${esc(u.nome)} <small>${esc([u.cargo, nomeArea(u.area)].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul></details>` : ''}
          ${noAr && !editando && (pode('editar') || pode('retirar')) ? `<div class="cm-acoes">
            ${pode('editar') ? `<button type="button" class="btn-sec" data-cm-editar="${esc(c.id)}">${ic('pencil')} Editar</button>` : ''}
            ${pode('retirar') ? `<button type="button" class="btn-sec cm-perigo" data-cm-retirar="${esc(c.id)}">${ic('trash')} Retirar do mural</button>` : ''}
          </div>` : ''}
        </li>`;
    }

    function desenhar() {
      const todos = reg() ? reg().lista().filter(visivel) : [];
      const noAr = todos.filter((c) => GC.comunicadoNoAr(c)).sort((a, b) => (b.fixado ? 1 : 0) - (a.fixado ? 1 : 0) || b.publicadoEm - a.publicadoEm);
      const fora = todos.filter((c) => !GC.comunicadoNoAr(c)).sort((a, b) => (b.retiradoEm || b.validoAte || 0) - (a.retiradoEm || a.validoAte || 0));
      const podePublicar = publicaParaTodos() || pastasQuePublica().length > 0;
      const pendentes = noAr.filter((c) => c.pedeCiencia).reduce((n, c) => n + GC.alcanceDoMural(c).faltamCiencia.length, 0);
      el.innerHTML = `<div class="cm-tela">
          <header class="cm-cab">
            <div><h1>${ic('speakerphone')} Mural dos servidores</h1>
              <p class="cm-sub">O que vai ao portal do servidor. ${areasPerfil() ? 'Você vê os comunicados para todos e os da sua pasta.' : 'Todos os comunicados, de todas as pastas.'}${pendentes ? ` <b>${pendentes} ciência${pendentes === 1 ? '' : 's'} por vir.</b>` : ''}</p></div>
            ${podePublicar && aberto !== 'novo' ? `<button type="button" class="btn-acao principal" data-cm-novo>${ic('plus')} Novo comunicado</button>` : ''}
          </header>
          ${aberto === 'novo' ? htmlForm() : ''}
          ${noAr.length ? `<ul class="cm-lista">${noAr.map(htmlCartao).join('')}</ul>` : aberto === 'novo' ? '' : `<div class="cm-vazio"><p><b>Nenhum comunicado no mural agora.</b></p>
            <p>${podePublicar ? 'Publique um aviso e os servidores leem no portal deles, com ciência quando for preciso.' : 'Quando a Prefeitura ou a sua pasta publicar um aviso, ele aparece aqui.'}</p>
            ${podePublicar ? `<button type="button" class="btn-acao principal" data-cm-novo>${ic('plus')} Novo comunicado</button>` : ''}</div>`}
          ${fora.length ? `<details class="cm-fora"${verFora ? ' open' : ''}><summary>${fora.length} fora do mural (vencidos ou retirados)</summary><ul class="cm-lista">${fora.map(htmlCartao).join('')}</ul></details>` : ''}
        </div>`;
      if (rota.id) { const alvo = el.querySelector(`#cm-${CSS.escape(rota.id)}`); if (alvo) alvo.scrollIntoView({ block: 'nearest' }); }
    }

    // Formulário aberto com algo escrito: não redesenha por baixo (o mural muda quando alguém lê no portal).
    const escrevendo = () => !!el.querySelector('.cm-form') && [...el.querySelectorAll('.cm-form input[type=text], .cm-form input:not([type]), .cm-form textarea')].some((c) => c.value.trim() && !c.defaultValue);

    el.addEventListener('click', (e) => {
      const alvo = e.target.closest('[data-cm-novo], [data-cm-fechar], [data-cm-editar], [data-cm-retirar]');
      if (!alvo) return;
      if (alvo.matches('[data-cm-novo]')) { aberto = 'novo'; erro = ''; desenhar(); el.querySelector('[name="titulo"]').focus(); return; }
      if (alvo.matches('[data-cm-fechar]')) { aberto = null; erro = ''; desenhar(); return; }
      if (alvo.matches('[data-cm-editar]')) { aberto = `editar:${alvo.dataset.cmEditar}`; erro = ''; desenhar(); const t = el.querySelector('.cm-form-editar textarea'); if (t) t.focus(); return; }
      if (alvo.matches('[data-cm-retirar]')) {
        const r = cb.agir('retirar', alvo.dataset.cmRetirar, {});
        if (!r.ok && r.motivo !== 'confirmar') { erro = GC.ERROS_COMUNICADO[r.motivo] || 'Não deu certo. Tente de novo.'; }
        desenhar();
      }
    });
    el.addEventListener('change', (e) => {
      if (e.target.name !== 'publico') return;
      const f = e.target.closest('form');
      f.querySelectorAll('[data-cm-se]').forEach((x) => { x.hidden = x.dataset.cmSe !== e.target.value; });
    });
    el.addEventListener('toggle', (e) => { if (e.target.matches && e.target.matches('.cm-fora')) verFora = e.target.open; }, true);
    el.addEventListener('submit', (e) => {
      const f = e.target.closest('[data-cm-form]');
      if (!f) return;
      e.preventDefault();
      const v = (n) => { const c = f.querySelector(`[name="${n}"]`); return c ? c.value : ''; };
      let r;
      if (f.dataset.cmForm === 'novo') {
        const tipo = (f.querySelector('[name="publico"]:checked') || {}).value || 'pastas';
        const areas = [...f.querySelectorAll('[name="pasta"]')].filter((c) => c.type === 'hidden' || c.checked).map((c) => c.value);
        const [area, unidade] = v('unidade').split('|');
        const publico = tipo === 'todos' ? { tipo: 'todos' } : tipo === 'unidade' ? { tipo: 'unidade', area, unidade } : { tipo: 'pastas', areas };
        r = cb.agir('publicar', null, {
          titulo: v('titulo'), texto: v('texto'), categoria: v('categoria'), publico, validoAte: fimDoDia(v('validade')),
          pedeCiencia: f.querySelector('[name="pedeCiencia"]').checked, fixado: f.querySelector('[name="fixado"]').checked,
        });
        if (r.ok) rota = { tela: 'comunicados', id: r.comunicado.id };
      } else {
        r = cb.agir('editar', f.dataset.cmId, { texto: v('texto'), validoAte: fimDoDia(v('validade')) });
      }
      if (!r.ok) { const p = f.querySelector('.cm-erro'); erro = GC.ERROS_COMUNICADO[r.motivo] || 'Não deu certo. Tente de novo.'; p.textContent = erro; return; }
      aberto = null;
      erro = '';
      desenhar();
    });

    return {
      mostrar(r) { rota = r || { tela: 'comunicados' }; if (aberto === 'novo' && !escrevendo()) aberto = null; desenhar(); },
      atualizar() { if (!aberto) desenhar(); },
    };
  };
})(window.GC = window.GC || {});
