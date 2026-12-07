(function (GC) {
  // Tela "Governança da Maia" (#/governanca), para quem tem perfis.gerir (o gestor geral). Três partes:
  // - o que a Maia pode fazer em cada perfil: as permissões maia.* do catálogo (GC.matrizMaia), editadas na tela
  //   Perfis de acesso (o link leva até lá);
  // - os princípios travados (GC.PRINCIPIOS_MAIA), só leitura;
  // - conformidade (GC.conformidadeMaia), toda derivada, e o registro do que a Maia fez (auditoria, grupo maia).
  // Padrão de página: painel de configurações (seções empilhadas). Estilo em css/governanca.css (gv-).
  const esc = (t) => GC.escaparHtml(t);
  const ic = (n) => GC.icone(n);
  const ALCANCE = { cidade: 'Cidade', pasta: 'Pasta', delegadas: 'Delegadas' };

  GC.criarTelaGovernanca = function (el, { dados = () => ({}) } = {}) {
    function desenhar() {
      if (!GC.pode('perfis.gerir')) {
        el.innerHTML = `<header class="sec-topo"><div><h2>${ic('shield-check')} Governança da Maia</h2><p>Só o gestor geral vê e muda o que a Maia pode fazer.</p></div></header>`;
        return;
      }
      const d = dados();
      const { chaves, linhas } = GC.matrizMaia();
      const conf = GC.conformidadeMaia(d);
      const registros = (d.auditoria || []).filter((e) => (GC.ACOES_AUDITORIA[e.acao] || {}).grupo === 'maia');
      const conta = (acao) => registros.filter((e) => e.acao === acao).length;
      const celula = (a) => (a ? `<td class="gv-sim"><span class="sr-only">Pode: </span>${ic('check')} ${esc(ALCANCE[a] || a)}</td>` : `<td class="gv-nao"><span class="sr-only">Não pode</span>${ic('minus')}</td>`);
      el.innerHTML = `
        <header class="sec-topo"><div><h2>${ic('shield-check')} Governança da Maia</h2>
          <p>O que a Maia faz por cada perfil, as regras que ela nunca quebra e o que ela fez nos últimos dias.</p></div>
          <span class="sec-acoes"><a class="btn-sec" href="#/fontes">${ic('database')} ${GC.temAbasDados && GC.temAbasDados() ? 'Dados e fontes' : 'Fontes e integrações'}</a></span></header>

        <section class="rel-cartao gv-sec" aria-labelledby="gv-perm-t">
          <div class="gv-sec-cab"><h3 id="gv-perm-t">O que a Maia pode fazer em cada perfil</h3>
            <a class="btn-sec" href="#/usuarios/perfis">${ic('pencil')} Mudar em Perfis de acesso</a></div>
          <div class="gv-rolagem"><table class="sec-tabela gv-matriz">
            <thead><tr><th scope="col">Perfil</th>${chaves.map((c) => `<th scope="col" title="${esc(c.nome)}">${esc(c.nome.split(' (')[0])}</th>`).join('')}</tr></thead>
            <tbody>${linhas.map((l) => `<tr><th scope="row">${esc(l.perfil.nome)}${l.perfil.sistema === false ? ' <small>criado</small>' : ''}</th>${chaves.map((c) => celula(l.alcances[c.id])).join('')}</tr>`).join('')}</tbody>
          </table></div>
        </section>

        <section class="rel-cartao gv-sec" aria-labelledby="gv-princ-t">
          <h3 id="gv-princ-t">${ic('lock')} Regras que a Maia nunca quebra</h3>
          <p class="gv-nota">Fazem parte do código e não se desligam por perfil.</p>
          <ul class="gv-principios">${GC.PRINCIPIOS_MAIA.map((p) => `<li><b>${esc(p.titulo)}</b><span>${esc(p.texto)}</span></li>`).join('')}</ul>
        </section>

        <section class="rel-cartao gv-sec" aria-labelledby="gv-conf-t">
          <h3 id="gv-conf-t">Pede atenção</h3>
          <ul class="gv-conf">${conf.itens.map((x) => `<li class="${x.n ? 'tem' : ''}"><a href="${esc(x.link)}"><b>${x.n}</b><span><strong>${esc(x.titulo)}</strong><small>${esc(x.texto)}</small></span></a></li>`).join('')}</ul>
        </section>

        <section class="rel-cartao gv-sec" aria-labelledby="gv-reg-t">
          <div class="gv-sec-cab"><h3 id="gv-reg-t">O que a Maia fez</h3>
            <a class="btn-sec" href="#/auditoria/tipo:maia/entradas">${ic('list-search')} Ver na auditoria</a></div>
          <div class="gv-kpis">
            <div class="gv-kpi"><small>Respostas</small><b>${conta('maia_resposta')}</b><span>tema, fontes e confiança; nunca a pergunta</span></div>
            <div class="gv-kpi"><small>Arquivos</small><b>${conta('maia_arquivo')}</b><span>montados e baixados</span></div>
            <div class="gv-kpi"><small>Ações</small><b>${conta('maia_acao')}</b><span>cobranças em lote e alertas criados</span></div>
          </div>
        </section>`;
    }
    return { mostrar: desenhar, atualizar() { if (!el.hidden) desenhar(); } };
  };
})(window.GC = window.GC || {});
