(function (GC) {
  // Visão geral das secretarias (identidade v2): cabeçalho com o recorte, o balão da Maia com o que pede atenção,
  // os números do mês em placas e as secretarias em cartões ou tabela (GC.formaDaTela('secretarias'), por pessoa).
  // Escolher uma secretaria (cartão, linha ou um item da Maia) abre o resumo dela na folha à direita
  // (GC.pecasV2.folha); a escolha fica na rota (#/secretarias/<área>), então Voltar e o Esc fecham a folha.
  const plural = (n, um, varios) => `${n} ${Number(n) === 1 ? um : varios}`;
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome, cls) => (GC.icone ? GC.icone(nome, cls) : '');
  const STATUS_META = { concluida: ['feito', 'Concluído'], em_dia: ['ok', 'No ritmo'], atencao: ['atencao', 'Atenção'], critico: ['critico', 'Fora do ritmo'] };
  const area = (id) => GC.data.areas.find((a) => a.id === id);
  const nomeBairro = (id) => (GC.data.bairros.find((b) => b.id === id) || { nome: '' }).nome;
  const sit = (st) => (GC.htmlSituacaoSecretaria ? GC.htmlSituacaoSecretaria(st) : '');
  const sitMeta = (st) => { const [c, t] = STATUS_META[st] || STATUS_META.em_dia; return `<span class="v2-sit ${c}"><i></i>${t}</span>`; };
  const FORMAS = [{ id: 'cartoes', nome: 'Cartões', icone: 'layout-grid' }, { id: 'tabela', nome: 'Tabela', icone: 'table' }];
  // Quem é o titular: o secretário da pasta no cadastro; sem ele, o cargo escrito nos dados.
  GC.titularDaPasta = (areaId, reserva) => {
    const u = GC.buscarUsuario ? GC.buscarUsuario(`u-${areaId}`) : null;
    return u && u.ativo !== false ? u.nome : String(reserva || '').replace(/\(a\)/g, '');
  };

  // Placa de número (a mesma forma da tela de orçamento): rótulo, número grande, texto e a tendência.
  const placa = (cor, rotulo, valor, texto, extra = '') => `<div class="placa ${cor} sec-placa"><small>${rotulo}</small><b>${valor}</b>${texto ? `<span>${texto}</span>` : ''}${extra}</div>`;

  // Corpo da folha da secretaria escolhida.
  function corpoFolha(estado) {
    const p = estado.pagina;
    const da = estado.desempenhoArea || estado.desempenho;
    const s = da.secretarias.find((x) => x.area === p.area) || {};
    const r = da.resumo || {};
    const temR = r.resolvidas !== undefined;
    const bs = estado.bairros;
    const alertas = bs ? p.alertas.filter((o) => bs.includes(o.bairroId)) : p.alertas;
    const meta = s.metaPrazoPct || 85;
    const noPrazo = temR ? r.noPrazoPct : s.noPrazoPct;
    const pulso = estado.pulsos.find((x) => x.area === p.area);
    const exec = p.orcamento.executadoPct;
    const casos = estado.bairrosDaArea.map((b) => b.casos);
    const maxCasos = Math.max(1, ...casos);

    const principal = pulso ? placa(pulso.neutro || pulso.positivo ? 'lavanda' : 'pessego', esc(pulso.rotulo), esc(pulso.nivel), '',
      `<span class="tend${pulso.neutro ? ' neutro' : pulso.positivo ? '' : ' ruim'}">${esc(pulso.variacao)}${pulso.periodo ? ` ${esc(pulso.periodo)}` : ''}</span>`) : '';
    const numeros = `<div class="sec-f-placas">
        ${principal}
        ${placa('ceu', `Abertas${bs ? ' no bairro' : ''}`, s.abertas ?? alertas.length, 'agora')}
        ${placa(s.atrasadas ? 'pessego' : 'nevoa', 'Fora do prazo', s.atrasadas || 0, s.atrasadas ? 'pedem equipe ou solução' : 'nenhuma agora')}
        ${placa('menta', 'Resolvidas', temR ? r.resolvidas : s.resolvidas ?? '—', 'em 30 dias', temR && GC.variacaoTexto ? GC.variacaoTexto(r.resolvidas, r.resolvidasAnt, '%', 'mais', true) : '')}
        ${placa(noPrazo < meta ? 'pessego' : 'menta', 'No prazo', `${noPrazo ?? '—'}%`, `meta ${meta}%`, temR && GC.variacaoTexto ? GC.variacaoTexto(r.noPrazoPct, r.noPrazoPctAnt, 'p.p.', 'mais', true) : '')}
      </div>`;
    const orcamento = `<div class="sec-f-orc"><div><small>Orçamento 2026</small><b>R$ ${p.orcamento.dotacaoMi.toLocaleString('pt-BR')} mi</b></div>
        <div class="sec-f-orc-barra"><span class="v2-prog"><i style="width:${exec}%"></i></span><small>${exec}% executado</small></div></div>`;
    const metas = p.metas.length ? `<section class="sec-f-bloco"><h4>Compromissos do plano de governo</h4><ul class="sec-f-metas">${p.metas.map((m) => `<li>
          <div class="sec-f-meta-topo"><span title="${esc(m.titulo)}">${esc(m.titulo)}</span>${sitMeta(m.status)}</div>
          <span class="v2-prog"><i style="width:${m.progressoPct}%"></i>${m.esperadoPct != null && m.status !== 'concluida' ? `<span class="esp" style="left:${Math.round(m.esperadoPct)}%" title="Esperado hoje: ${Math.round(m.esperadoPct)}%"></span>` : ''}</span>
          <small>${m.progressoPct}%${m.esperadoPct != null && m.status !== 'concluida' ? ` · esperado ${Math.round(m.esperadoPct)}%` : ''} · até ${esc(m.prazo)}</small></li>`).join('')}</ul></section>` : '';
    const bairros = `<section class="sec-f-bloco"><h4>Bairros com mais casos <small>30 dias</small></h4>
        ${estado.bairrosDaArea.length ? `<ul class="sec-f-bairros">${estado.bairrosDaArea.map((b) => `<li><button type="button" data-bairro="${b.bairroId}"
          class="${bs && bs.includes(b.bairroId) ? 'ativo' : ''}" aria-pressed="${!!(bs && bs.includes(b.bairroId))}" title="${bs && bs.includes(b.bairroId) ? 'Ver a cidade inteira' : `Ver só ${esc(b.nome)}`}">
          <span class="nome">${esc(b.nome)}</span><span class="v2-prog"><i style="width:${Math.round((b.casos / maxCasos) * 100)}%"></i></span>
          <b>${b.casos}</b><small>${b.abertas ? plural(b.abertas, 'aberta', 'abertas') : ''}</small></button></li>`).join('')}</ul>`
          : '<p class="painel-vazio">Sem casos registrados em 30 dias.</p>'}</section>`;
    const lista = alertas.slice(0, 4);
    const blocoAlertas = `<section class="sec-f-bloco"><h4>Alertas ativos${bs ? ' no bairro' : ''} <small>${alertas.length}</small></h4>
        ${alertas.length ? `<ul class="sec-f-alertas">${lista.map((o) => `<li><button type="button" data-alerta="${o.id}">
          <span class="v2-urg ${o.severidade}"><i></i></span><span><b>${esc(o.titulo)}</b><small>${esc(nomeBairro(o.bairroId))} · ${esc(GC.situacao(o))}</small></span></button></li>`).join('')}</ul>
          ${alertas.length > lista.length ? `<button type="button" class="link-mais" data-foco="pagina">Ver os ${alertas.length} na página da secretaria</button>` : ''}`
          : (GC.htmlCalmo ? GC.htmlCalmo('Nenhum alerta ativo.') : '<p class="painel-vazio">Nenhum alerta ativo.</p>')}</section>`;
    return `${numeros}${orcamento}${metas}${bairros}${blocoAlertas}
      <p class="sec-f-nota">Base atualizada há ${p.base.atualizadoHaMin} min</p>`;
  }

  GC.criarTelaSecretarias = function (el, opcoes) {
    const { aoSelecionarBairro, aoSelecionarArea, aoAbrirSecretaria, aoVerResolvida, aoRelatorioExecutivo, aoRelatorioSecretaria, aoAbrirAlerta, aoPerguntar } = opcoes;
    el.innerHTML = `
      <header class="sec-topo">
        <div><h2>${ic('building-community', 'sec-topo-ic')} Secretarias</h2>
          <p class="sec-recorte"><span>Como cada pasta está agora e nos últimos 30 dias</span><span class="sec-bairro"></span></p></div>
      </header>
      <div class="sec-ruim"></div>
      <h3 class="sec-secao"><span>Atendimento</span> <small>últimos 30 dias</small></h3>
      <div class="visao-desempenho"></div>`;
    const seletor = GC.seletorBairro(aoSelecionarBairro);
    const acoes = document.createElement('span');
    acoes.className = 'sec-acoes';
    acoes.innerHTML = `<button type="button" class="btn-primario btn-seta sec-relatorio">Relatório executivo<span class="seta" aria-hidden="true">${ic('arrow-up-right')}</span></button>`;
    acoes.prepend(seletor.el);
    el.querySelector('.sec-topo').appendChild(acoes);
    const $ = (s) => el.querySelector(s);
    let ultimo = null;
    let folha = null; // { el, fechar, area }
    let fechandoPorRota = false;
    let formaSessao = null;
    const formaPadrao = () => (document.documentElement.dataset.detalhe === 'resumido' ? 'tabela' : 'cartoes');
    const forma = () => formaSessao || (GC.formaDaTela ? GC.formaDaTela('secretarias', formaPadrao()) : formaPadrao());

    function fecharFolha() {
      if (!folha) return;
      fechandoPorRota = true;
      folha.fechar(true);
      fechandoPorRota = false;
      folha = null;
    }
    // A tela some (outra rota): a folha vai junto.
    new MutationObserver(() => { if (el.hidden) fecharFolha(); }).observe(el, { attributes: true, attributeFilter: ['hidden'] });

    function ligarFolha(estado) {
      const f = folha.el;
      const escolhida = estado.area;
      f.querySelectorAll('[data-foco="pagina"]').forEach((b) => { b.onclick = () => { fecharFolha(); aoAbrirSecretaria(escolhida); }; });
      const perg = f.querySelector('[data-foco="perguntar"]');
      if (perg) perg.onclick = () => { fecharFolha(); aoPerguntar(`Como está a ${area(escolhida).secretaria.nome}${estado.bairro ? ` em ${nomeBairro(estado.bairro)}` : ''}?`); };
      const rel = f.querySelector('[data-foco="relatorio"]');
      if (rel) rel.onclick = () => { fecharFolha(); aoRelatorioSecretaria(escolhida); };
      f.querySelectorAll('[data-bairro]').forEach((b) => { b.onclick = () => aoSelecionarBairro(estado.bairro === b.dataset.bairro ? null : b.dataset.bairro); });
      f.querySelectorAll('[data-alerta]').forEach((b) => { b.onclick = () => { fecharFolha(); aoAbrirAlerta(b.dataset.alerta); }; });
    }

    function mostrarFolha(estado) {
      const p = estado.pagina;
      if (!p || !GC.pecasV2) { fecharFolha(); return; }
      const titular = GC.titularDaPasta(p.area, p.titular);
      const topo = `<div class="sec-f-topo"><span class="v2-qd" aria-hidden="true">${p.secretaria.emoji}</span>${sit(p.status)}</div>`;
      const sub = `${titular ? `Titular: ${esc(titular)}` : ''}${estado.bairro ? ` · ${esc(nomeBairro(estado.bairro))}` : ''}`;
      if (folha && folha.area === p.area && folha.el.isConnected) {
        // A cidade anda: troca só o miolo e o selo, sem fechar nem tirar o foco do botão de fechar.
        const corpo = folha.el.querySelector('.v2-folha-corpo');
        const rolagem = corpo.scrollTop;
        corpo.innerHTML = corpoFolha(estado);
        corpo.scrollTop = rolagem;
        const t = folha.el.querySelector('.sec-f-topo');
        if (t) t.outerHTML = topo;
        const s = folha.el.querySelector('.v2-folha-cab .sub');
        if (s) s.innerHTML = sub;
        ligarFolha(estado);
        return;
      }
      fecharFolha();
      const pe = `<button type="button" class="btn-sec" data-foco="perguntar">${ic('@maia')} Perguntar</button>
        <button type="button" class="btn-sec" data-foco="relatorio">Relatório</button>
        <button type="button" class="btn-primario btn-seta" data-foco="pagina">Abrir a página<span class="seta" aria-hidden="true">${ic('arrow-up-right')}</span></button>`;
      const areaFolha = p.area;
      const f = GC.pecasV2.folha({
        topo, titulo: esc(p.secretaria.nome), sub, corpo: corpoFolha(estado), pe, rotulo: `Resumo: ${p.secretaria.nome}`,
        aoFechar: () => {
          const era = folha;
          folha = null;
          // Fechada pela pessoa (×, Esc, fundo): a escolha sai da rota. Fechada pela troca de rota: nada a fazer.
          if (!fechandoPorRota && era && ultimo && ultimo.area === areaFolha) aoSelecionarArea(null);
        },
      });
      f.el.classList.add('sec-folha');
      folha = { el: f.el, fechar: f.fechar, area: p.area };
      ligarFolha(estado);
    }

    function barraForma() {
      const f = forma();
      return `<div class="v2-como"><span class="rot" id="sec-como-rot">Mostrar como</span>
        <div class="v2-seg p" role="group" aria-labelledby="sec-como-rot">${FORMAS.map((x) => `<button type="button" data-sec-forma="${x.id}" aria-pressed="${f === x.id}">${ic(x.icone)}<span>${x.nome}</span></button>`).join('')}</div></div>`;
    }

    function atualizar(estado) {
      ultimo = estado;
      const { bairro, desempenho: d, area: escolhida } = estado;
      seletor.marcar(bairro);
      const nBairros = estado.bairros ? estado.bairros.length : 0;
      const local = bairro ? nomeBairro(bairro) : nBairros > 1 ? `${nBairros} bairros` : '';
      $('.sec-bairro').innerHTML = local ? `<span class="sec-tag">${ic('map-pin')} ${esc(local)}</span>` : '';
      const rel = $('.sec-relatorio');
      rel.onclick = () => aoRelatorioExecutivo();

      const situacoes = Object.fromEntries(estado.pulsos.map((p) => [p.area, p.status]));
      GC.desenharDesempenho($('.visao-desempenho'), d, {
        aoClicarArea: (a) => { fecharFolha(); aoAbrirSecretaria(a); },
        aoEscolherArea: aoSelecionarArea, // a linha (ou o cartão) abre o resumo na folha; "Abrir" leva à página
        alvoRuim: $('.sec-ruim'), // o balão da Maia fica no topo
        aoVerResolvida,
        selecionada: escolhida,
        situacoes,
        forma: forma(),
        cabExtra: barraForma(),
        aoAcaoRuim: (acao) => {
          if (!acao) return;
          if (acao.area) aoSelecionarArea(acao.area);
          else if (acao.bairro) aoSelecionarBairro(acao.bairro);
        },
      });
      $('.visao-desempenho').querySelectorAll('[data-sec-forma]').forEach((b) => {
        b.onclick = () => {
          formaSessao = b.dataset.secForma;
          try { if (GC.guardarForma) GC.guardarForma('secretarias', formaSessao); } catch (err) { /* sem usuário: vale só nesta visita */ }
          atualizar(ultimo);
          const foco = $(`[data-sec-forma="${formaSessao}"]`);
          if (foco) foco.focus();
        };
      });

      if (escolhida && estado.pagina) mostrarFolha(estado);
      else fecharFolha();
    }

    return { mostrar: atualizar, atualizar, estado: () => ultimo };
  };
})(window.GC = window.GC || {});
