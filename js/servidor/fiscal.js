(function (GC) {
  // O fiscal do contrato no portal do servidor (fase 3 da spec docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md):
  // #/contratos (os contratos de que a pessoa é fiscal) e #/contratos/<id> (lançar o SLA do mês, propor glosa e registrar
  // ocorrência). O registro é o mesmo do painel (js/contratos-registro.js, gc.contratos.<cidade>): a ficha do contrato
  // na tela #/contratos do painel mostra o que o fiscal lançou. Permissão: GC.podeNoContrato('fiscalizar') (chave
  // contrato.fiscalizar, alcance 'delegadas' para o servidor); auditoria contrato_sla, contrato_glosa, contrato_ocorrencia.
  // A casca do portal (js/servidor/app.js) chama GC.fiscalServidor.tela(id) na rota e este arquivo cuida dos cliques.
  // Classes fs- (css/servidor-fiscal.css), com os botões e campos do portal (sv-btn, sv-campo, sv-form).
  if (GC.redirecionando || !GC.contratos || !GC.registroContratos) return;
  const esc = GC.escaparHtml;
  const ic = (nome, cls) => GC.icone(nome, cls);
  const eu = () => (GC.usuarioAtual ? GC.usuarioAtual() : null);
  const reg = GC.registroContratos;
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const rotuloMes = (mes) => `${MESES[+mes.slice(5, 7) - 1]}/${mes.slice(0, 4)}`;
  const dataBr = (iso) => iso.split('-').reverse().join('/');
  const quando = (ms) => new Date(ms).toLocaleDateString('pt-BR');
  const ERROS = {
    permissao: 'Você não é o fiscal deste contrato.', nao_encontrado: 'Não encontrei o contrato.', encerrado: 'Este contrato já está encerrado.',
    sem_sla: 'Este contrato não tem SLA para lançar.', mes: 'Escolha o mês atual ou o último fechado.', pct: 'Diga um número de 0 a 100.',
    obs_sla: 'Abaixo da meta: diga o que aconteceu.', valor: 'Diga um valor maior que zero.', motivo: 'Diga o motivo da glosa.',
    texto: 'Conte o que aconteceu.', gravidade: 'Escolha a gravidade.',
  };
  const GRAV = { baixa: 'Baixa', media: 'Média', alta: 'Alta' };
  let aviso = null; // { ok, texto, id }

  const meus = () => { const u = eu(); return u ? GC.contratos.doFiscal(u.id) : []; };
  const pendentesSla = () => meus().filter((c) => c.sla && !c.slaLancadoMes);

  // Os botões da navegação só aparecem para quem é fiscal de algum contrato.
  function marcarNav() {
    const tem = meus().length > 0;
    document.querySelectorAll('[data-sv-aba="contratos"]').forEach((a) => { a.hidden = !tem; });
    const n = pendentesSla().length;
    document.querySelectorAll('[data-fs-num]').forEach((b) => { b.textContent = n; b.hidden = !n; });
  }

  function cartao(c) {
    const pend = c.sla && !c.slaLancadoMes;
    return `<li><a class="sv-cartao fs-cartao${pend ? ' urgente' : ''}" href="#/contratos/${encodeURIComponent(c.id)}">
        <span class="sv-cartao-topo"><span class="fs-tipo">${ic('file-certificate')} ${esc(GC.contratos.TIPOS[c.tipo])} · nº ${esc(c.numero)}</span>${pend ? `<span class="fs-pend">${ic('gauge')} SLA de ${rotuloMes(reg.mesesLancaveis()[0])} a lançar</span>` : ''}</span>
        <b class="sv-cartao-texto">${esc(c.objeto)}</b>
        <span class="sv-cartao-meta">${esc(c.empresa)}${c.sla ? ` · SLA ${c.slaPct}% (meta ${c.metaSlaPct}%)` : ''}</span>
      </a></li>`;
  }

  function telaLista() {
    const l = meus();
    return `<section class="sv-sec" aria-labelledby="fs-t-lista">
        <h1 id="fs-t-lista">Meus contratos</h1>
        <p class="sv-sub">Os contratos de que você é o fiscal: lance o SLA do mês, proponha glosa e registre o que viu em campo.</p>
        ${l.length ? `<ul class="sv-lista">${l.map(cartao).join('')}</ul>` : '<p class="sv-vazio">Você não é fiscal de nenhum contrato agora.</p>'}
      </section>`;
  }

  function telaDetalhe(id) {
    const c = GC.contratos.buscar(id);
    if (!c) return `<section class="sv-sec"><a class="sv-voltar" href="#/contratos">${ic('arrow-left')} Meus contratos</a><p class="sv-vazio">Não encontrei este contrato.</p></section>`;
    const pode = GC.podeNoContrato('fiscalizar', c);
    const [mesAtual, mesFechado] = reg.mesesLancaveis();
    const msg = aviso && aviso.id === c.id ? `<p class="fs-msg ${aviso.ok ? 'ok' : 'erro'}" role="status" tabindex="-1">${esc(aviso.texto)}</p>` : '';
    const ultimos = c.sla ? c.sla.meses.slice(-6) : [];
    const opMes = (sel) => [mesAtual, mesFechado].map((m) => `<option value="${m}"${m === sel ? ' selected' : ''}>${rotuloMes(m)}${m === mesAtual ? ' (até agora)' : ''}</option>`).join('');
    const forms = pode ? `
        <div class="sv-botoes fs-acoes">
          ${c.sla ? `<button type="button" class="sv-btn" data-fs-abrir="sla">${ic('gauge')} Lançar o SLA</button>` : ''}
          <button type="button" class="sv-btn sec" data-fs-abrir="glosa">${ic('receipt-off')} Propor glosa</button>
          <button type="button" class="sv-btn sec" data-fs-abrir="ocorrencia">${ic('clipboard-text')} Registrar ocorrência</button>
        </div>
        ${c.sla ? `<form class="sv-form fs-form" data-fs-form="sla" hidden>
          <h3>Lançar o SLA</h3>
          <label class="sv-campo">Mês<select name="mes">${opMes(mesAtual)}</select></label>
          <label class="sv-campo">${esc(c.sla.indicador)} (%)<input type="number" name="pct" min="0" max="100" step="0.1" inputmode="decimal" required></label>
          <label class="sv-campo">O que aconteceu (obrigatório abaixo da meta de ${c.metaSlaPct}%)<textarea name="obs" rows="2" maxlength="400" placeholder="Ex.: 41 pontos reparados depois de 48 h; a empresa trocou a equipe da noite"></textarea></label>
          <div class="sv-form-pe"><button type="submit" class="sv-btn">Lançar</button><button type="button" class="sv-btn sec" data-fs-fechar>Voltar</button></div>
        </form>` : ''}
        <form class="sv-form fs-form" data-fs-form="glosa" hidden>
          <h3>Propor glosa</h3>
          <p class="sv-nota">A glosa desconta da fatura o que não foi entregue. A secretaria confere antes de descontar.</p>
          <label class="sv-campo">Mês<select name="mes">${opMes(mesFechado)}</select></label>
          <label class="sv-campo">Valor (R$ mil)<input type="number" name="valorMil" min="0.1" step="0.1" inputmode="decimal" required></label>
          <label class="sv-campo">Motivo<textarea name="motivo" rows="2" maxlength="400" placeholder="Ex.: 12 pontos faturados sem a troca comprovada" required></textarea></label>
          <div class="sv-form-pe"><button type="submit" class="sv-btn">Propor glosa</button><button type="button" class="sv-btn sec" data-fs-fechar>Voltar</button></div>
        </form>
        <form class="sv-form fs-form" data-fs-form="ocorrencia" hidden>
          <h3>Registrar ocorrência</h3>
          <fieldset class="fs-grav"><legend>Gravidade</legend>${Object.entries(GRAV).map(([k, v]) => `<label><input type="radio" name="gravidade" value="${k}"${k === 'media' ? ' checked' : ''}> ${v}</label>`).join('')}</fieldset>
          <label class="sv-campo">O que você viu<textarea name="texto" rows="3" maxlength="400" placeholder="Ex.: equipe sem EPI no poste da Rua XV" required></textarea></label>
          <div class="sv-form-pe"><button type="submit" class="sv-btn">Registrar</button><button type="button" class="sv-btn sec" data-fs-fechar>Voltar</button></div>
        </form>` : `<p class="sv-nota">${ic('lock')} Só o fiscal do contrato lança aqui.</p>`;
    const hist = (reg.fiscalizacao(c.id).todos || []).slice().reverse();
    const linhaHist = (e) => {
      if (e.tipo === 'sla') return `SLA de ${rotuloMes(e.mes)}: <b>${String(e.pct).replace('.', ',')}%</b>${e.obs ? ` · ${esc(e.obs)}` : ''}`;
      if (e.tipo === 'glosa') return `Glosa proposta de <b>R$ ${String(e.valorMil).replace('.', ',')} mil</b> (${rotuloMes(e.mes)}): ${esc(e.motivo)}`;
      return `Ocorrência (${GRAV[e.gravidade].toLowerCase()}): ${esc(e.texto)}`;
    };
    return `<section class="sv-sec fs-det" aria-labelledby="fs-t-det" data-fs-id="${esc(c.id)}">
        <a class="sv-voltar" href="#/contratos">${ic('arrow-left')} Meus contratos</a>
        <h1 id="fs-t-det">${esc(c.objeto)}</h1>
        <p class="sv-sub">nº ${esc(c.numero)} · ${esc(c.empresa)} · vigência até ${dataBr(c.fimVigencia)}</p>
        ${c.sla ? `<div class="fs-sla" role="img" aria-label="SLA dos últimos meses: ${ultimos.map((m) => `${m.rotulo} ${m.pct}%`).join(', ')}; meta ${c.metaSlaPct}%">
          ${ultimos.map((m) => `<span class="${m.pct < c.metaSlaPct ? 'abaixo' : ''}${m.lancado ? ' lancado' : ''}"><b>${String(m.pct).replace('.', ',')}%</b><small>${esc(m.rotulo.slice(0, 3))}${m.parcial ? '*' : ''}</small></span>`).join('')}
        </div>
        <p class="sv-nota">Meta de ${c.metaSlaPct}% (${esc(c.sla.indicador)}). Em destaque, os meses abaixo da meta${ultimos.some((m) => m.parcial) ? '; * o mês atual, até agora' : ''}.</p>` : ''}
        ${forms}
        ${msg}
        ${hist.length ? `<h2 class="sv-h">O que você lançou</h2><ul class="sv-hist">${hist.map((e) => `<li><span>${linhaHist(e)}</span><small>${esc(e.quemNome || '')}${e.quemNome ? ', ' : ''}${quando(e.em)}</small></li>`).join('')}</ul>` : ''}
      </section>`;
  }

  function agir(tipo, id, dados) {
    const c = GC.contratos.buscar(id);
    if (!c || !GC.podeNoContrato('fiscalizar', c)) return { ok: false, motivo: 'permissao' };
    const u = eu();
    const quem = { quem: u ? u.id : null, quemNome: u ? u.nome : '' };
    const r = tipo === 'sla' ? reg.lancarSla(id, Object.assign(dados, quem)) : tipo === 'glosa' ? reg.proporGlosa(id, Object.assign(dados, quem)) : reg.registrarOcorrencia(id, Object.assign(dados, quem));
    if (r.ok && GC.auditar) {
      const e = r.evento;
      const detalhe = tipo === 'sla' ? `${rotuloMes(e.mes)}: ${e.pct}% (meta ${c.metaSlaPct}%)${e.obs ? ` · ${e.obs}` : ''}` : tipo === 'glosa' ? `${rotuloMes(e.mes)}: R$ ${e.valorMil} mil · ${e.motivo}` : `${GRAV[e.gravidade]}: ${e.texto}`;
      GC.auditar(`contrato_${tipo}`, { alvo: c.objeto, areaAlvo: c.area, detalhe, ref: { tipo: 'contrato', id } });
    }
    return r;
  }
  const OK = { sla: 'SLA lançado. A secretaria já vê na ficha do contrato.', glosa: 'Glosa proposta. A secretaria confere antes de descontar.', ocorrencia: 'Ocorrência registrada na ficha do contrato.' };

  // Cliques e envios na área de conteúdo do portal (a casca redesenha a área; os ouvintes ficam no elemento fixo).
  function ligar(main, redesenhar) {
    main.addEventListener('click', (e) => {
      const ab = e.target.closest('[data-fs-abrir]');
      if (ab) {
        const sec = ab.closest('[data-fs-id]');
        const f = sec.querySelector(`[data-fs-form="${ab.dataset.fsAbrir}"]`);
        const abrir = f.hidden;
        sec.querySelectorAll('.fs-form').forEach((x) => { x.hidden = true; });
        f.hidden = !abrir;
        if (abrir) { const campo = f.querySelector('input, textarea'); if (campo) campo.focus(); }
        return;
      }
      if (e.target.closest('[data-fs-fechar]')) { e.target.closest('.fs-form').hidden = true; }
    });
    main.addEventListener('submit', (e) => {
      const f = e.target.closest('[data-fs-form]');
      if (!f) return;
      e.preventDefault();
      const id = f.closest('[data-fs-id]').dataset.fsId;
      const fd = new FormData(f);
      const tipo = f.dataset.fsForm;
      const dados = Object.fromEntries(fd.entries());
      const r = agir(tipo, id, dados);
      aviso = { ok: r.ok, id, texto: r.ok ? OK[tipo] : (ERROS[r.motivo] || 'Não deu certo. Tente de novo.') };
      if (r.ok) f.hidden = true;
      marcarNav();
      redesenhar();
      const m = main.querySelector('.fs-msg');
      if (m) m.focus();
    });
    // Outra aba (o painel) mudou o registro: relê.
    window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_CONTRATOS) { reg.recarregar(); marcarNav(); redesenhar(); } });
    marcarNav();
  }

  GC.fiscalServidor = {
    tela: (id) => { const t = id ? telaDetalhe(id) : telaLista(); return t; },
    ligar, marcarNav, meus, pendentesSla, agir,
    limparAviso: () => { aviso = null; },
  };
})(window.GC = window.GC || {});
