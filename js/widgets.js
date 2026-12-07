(function (GC) {
  // v3: dashboard abaixo do mapa (widgets ligados, na ordem escolhida) e a gaveta Widgets.
  const esc = (t) => GC.escaparHtml(t);
  const widget = (id) => GC.WIDGETS.find((w) => w.id === id);

  GC.criarWidgetsUI = function (el, { aoMudar, aoFechar, aoSalvarVista, aoAbrirSecretaria, aoVerResolvida, aoSelecionarBairro, aoAbrirCamada, aoDestacarBairros, aoFiltrarObras, widgetsIA, graficoAtualIA, aoPerguntarIA, aoExcluirIA, aoAbrirIndicador, aoAbrirAlerta, aoIrCrise, aoResumo, aoRestaurar, infoVista, aoMudarLugares, aoConcluir }) {
    let cfg = { ativos: (GC.WIDGETS_PADRAO || GC.WIDGETS.map((w) => w.id)).slice(), pulsos: null };
    const mudar = (parcial) => aoMudar(Object.assign({}, cfg, parcial));

    // Conteúdo de cada widget: um arquivo por domínio em js/widgets/<id>.js (GC.conteudoWidget).
    const conteudo = GC.conteudoWidget;
    let setorObras = null;
    let dadosObras = null; // últimos dados do painel: o chip de setor redesenha só o widget de obras

    // Conteúdo de um widget num elemento (o cartão no dashboard ou o corpo do modal de detalhes).
    function preencher(corpo, id, d) {
        if (id === 'pulsos') {
          const lista = GC.widgetsVisiveis(d.pulsos, cfg.pulsos);
          corpo.innerHTML = `<div class="pulsos">${lista.map((p) => GC.cartaoPulso(p)).join('')}</div><a class="w-link" href="#/secretarias">Ranking e detalhes na tela Secretarias</a>`;
        }
        if (id === 'desempenho') GC.desenharDesempenho(corpo, d.desempenho, { aoClicarArea: aoAbrirSecretaria, aoVerResolvida });
        if (id === 'obras') dadosObras = d;
        // __wFonte: o HTML de origem, para quem escreve no corpo por fora saber se mudou (refrescarBlocos do Início).
        if (conteudo[id]) { const h = conteudo[id](d, id === 'obras' ? { setor: setorObras } : (cfg.opcoes || {})[id] || {}); corpo.innerHTML = h; corpo.__wFonte = h; }
        if (GC.WIDGETS_EXTRA && GC.WIDGETS_EXTRA[id]) {
          try { corpo.innerHTML = GC.WIDGETS_EXTRA[id](d, (cfg.opcoes || {})[id] || {}); } catch (e) { corpo.innerHTML = '<p class="wx-vazio">Não foi possível montar este widget agora.</p>'; if (window.console) console.error(e); }
        }
        if (GC.ehWidgetIA && GC.ehWidgetIA(id) && widgetsIA) {
          const w = widgetsIA.buscar(id);
          if (w) corpo.innerHTML = GC.htmlWidgetIA(w, graficoAtualIA ? graficoAtualIA(w) : null);
        }
    }

    // ---- linhas: a grade tem linhas de altura fixa (--w-linha, 96 px) e cada cartão ocupa linhas inteiras: as que
    // o conteúdo pede (automática, o padrão) ou as escolhidas no Personalizar (1 a 8; o que passar some num
    // esmaecido, com "Ver detalhes"). Linhas inteiras alinham as bordas de baixo, o cartão estica até o fim das
    // linhas dele e o `dense` do CSS preenche os buracos com os cartões que cabem neles.
    const LINHA = 96; // sem --w-linha
    // O vão entre cartões: 14 px, ou o --vao da grade (o Início da v2 usa 20 px, como o protótipo).
    const vao = () => { const v = Number.parseFloat(getComputedStyle(el.area).getPropertyValue('--vao')); return Number.isFinite(v) ? v : 14; };
    const linhaPx = () => { const v = Number.parseFloat(getComputedStyle(el.area).getPropertyValue('--w-linha')); return Number.isFinite(v) && v > 0 ? v : LINHA; };
    const spans = {}; // últimas linhas de cada um: o redesenho já nasce encaixado, sem pulo
    const alturaEscolhida = (id) => (GC.alturaWidget ? GC.alturaWidget(cfg.alturas, id) : null);
    // A altura que o conteúdo pede: o cartão medido sem esticar (.w-medindo; altura de layout, certa com o painel em 90%).
    const linhasPara = (h, v = vao(), lp = linhaPx()) => Math.max(1, Math.ceil((h + v) / (lp + v)));
    const encaixavel = (w) => w.isConnected && !w.classList.contains('w-na-mao') && !w.classList.contains('w-lugar') && !w.classList.contains('w-redim');
    function encaixar(w) { encaixarVarios([w]); }
    // Mede todos de uma vez: primeiro lê (vão, linha e as alturas, num layout só), depois escreve. Medir um por um,
    // escrevendo entre as leituras, forçava um layout da página inteira por cartão (a travada ao entrar no Início).
    function encaixarVarios(lista) {
      const alvos = [...lista].filter(encaixavel);
      if (!alvos.length) return;
      // Uma coluna só (celular): cada cartão na altura dele, sem linhas.
      if (colunas === 1) { alvos.forEach((w) => { w.style.gridRowEnd = ''; w.classList.remove('w-corta'); delete w.dataset.linhas; }); return; }
      const v = vao();
      const lp = linhaPx();
      alvos.forEach((w) => w.classList.add('w-medindo'));
      const alturas = alvos.map((w) => w.offsetHeight);
      alvos.forEach((w) => w.classList.remove('w-medindo'));
      alvos.forEach((w, i) => { if (alturas[i]) aplicarEncaixe(w, linhasPara(alturas[i], v, lp)); });
    }
    function aplicarEncaixe(w, precisa) {
      const id = w.dataset.widget;
      const escolhida = id ? alturaEscolhida(id) : null;
      const n = escolhida || precisa;
      if (id) spans[id] = n;
      // A altura escolhida vai para o CSS (data-linhas): com 1 ou 2 linhas, os blocos do Início mostram só o resumo.
      if (escolhida) { if (w.dataset.linhas !== String(escolhida)) w.dataset.linhas = String(escolhida); } else if (w.dataset.linhas) delete w.dataset.linhas;
      if (w.style.gridRowEnd !== `span ${n}`) w.style.gridRowEnd = `span ${n}`;
      const corta = !!escolhida && precisa > escolhida;
      w.classList.toggle('w-corta', corta);
      // Cortado: o "Ver detalhes" abre o conteúdo inteiro.
      if (corta && id && !w.querySelector(':scope > .w-mais')) w.insertAdjacentHTML('beforeend', `<button type="button" class="w-mais" data-detalhes="${id}" aria-haspopup="dialog">Ver detalhes <i class="ti ti-arrow-up-right" aria-hidden="true"></i></button>`);
    }
    const observador = window.ResizeObserver ? new ResizeObserver((lista) => encaixarVarios(lista.map((x) => x.target))) : null;
    if (observador) el.area.classList.add('encaixe');

    // ---- colunas: 6 na tela larga, e cada widget ocupa de 1 a 6 (GC.larguraWidget, a escolha da visualização).
    // Mais estreita, a grade passa a 4 colunas (a mesma proporção, GC.colunasNaGrade) e, no celular, a 1.
    const COLUNAS = GC.COLUNAS_GRADE || 6;
    let colunas = COLUNAS;
    const largura = (id) => (GC.larguraWidget ? GC.larguraWidget(cfg.tamanhos, id) : 3);
    const naGrade = (l) => (GC.colunasNaGrade ? GC.colunasNaGrade(l, colunas) : Math.min(l, colunas));
    function porColunas(w, id) { w.style.gridColumn = `span ${naGrade(largura(id))}`; }
    function medirColunas() {
      const w = el.area.clientWidth;
      if (!w) return;
      const antes = colunas;
      // 6 colunas a partir de 720 px: com a gaveta Widgets aberta ao lado, o Personalizar ainda mostra a grade de verdade.
      // Abaixo de 640 px, uma coluna: em 4 colunas o widget de largura 1 ficava com ~110 px (o Início ao lado da
      // gaveta do mapa cortava o Pulso e a Maia).
      colunas = w >= 720 ? COLUNAS : w >= 640 ? 4 : 1;
      el.area.style.setProperty('--w-cols', String(colunas));
      el.area.classList.toggle('w-estreito', colunas === 1);
      if (colunas !== antes) {
        el.area.querySelectorAll(':scope > .widget[data-widget]').forEach((x) => porColunas(x, x.dataset.widget));
        const novo = el.area.querySelector(':scope > .w-novo');
        if (novo) novo.style.gridColumn = `span ${naGrade(2)}`;
        if (colunas === 1 || antes === 1) encaixarVarios(el.area.querySelectorAll(':scope > .widget[data-widget], :scope > .w-novo'));
      }
    }
    if (window.ResizeObserver) new ResizeObserver(medirColunas).observe(el.area);

    // ---- Compacto: mostra só o bloco-resumo do widget (números, placar, KPI…, ou o primeiro bloco do corpo)
    // e esconde os irmãos dele em cada nível. Antes era uma lista fixa de classes no CSS, e os widgets fora dela
    // ficavam só com o título.
    const RESUMO_P = '.w-numeros, .wx-compacto, .wx-placar, .wx-kpi, .pulsos, [data-resumo-p]';
    // Fora do resumo: detalhe, legendas, rótulos ("ao vivo") e os seletores do próprio cartão (no Compacto,
    // as opções ficam na gaveta Widgets).
    const NAO_RESUMO = '.w-det, .w-legenda, .wx-sub, .w-link, .w-mais, .wx-ao-vivo, .wx-comp-sel';
    function marcarCompacto(corpo) {
      let alvo = corpo.querySelector(RESUMO_P);
      if (!alvo) {
        let n = corpo;
        while (n.children.length === 1 && n.firstElementChild.tagName === 'DIV') n = n.firstElementChild;
        const blocos = [...n.children].filter((x) => !x.matches(NAO_RESUMO));
        // Um parágrafo solto (aviso curto) só é o resumo se não houver bloco de conteúdo ao lado.
        alvo = blocos.find((x) => x.tagName !== 'P') || blocos[0] || null;
      }
      if (!alvo) return; // corpo vazio ou só texto solto: fica como está
      alvo.classList.add('w-p-resumo');
      for (let n = alvo; n && n !== corpo; n = n.parentElement) {
        [...n.parentElement.children].forEach((irmao) => { if (irmao !== n) irmao.classList.add('w-p-oculto'); });
      }
    }

    // ---- modal de detalhes ----
    const modal = document.getElementById('w-modal');
    let modalId = null;
    let ultimoDados = null;
    function desenharModal() {
      const corpo = modal.querySelector('.w-modal-corpo');
      const rolagem = corpo.scrollTop;
      corpo.innerHTML = `<div class="widget widget-${modalId} w-no-modal"><div class="w-corpo"></div></div>`;
      preencher(corpo.querySelector('.w-corpo'), modalId, ultimoDados);
      corpo.scrollTop = rolagem;
    }
    function abrirModal(id) {
      if (!modal || !ultimoDados) return;
      modalId = id;
      modal.querySelector('#w-modal-titulo').innerHTML = `${iconeWidget(id)} ${esc(widget(id).nome)}`;
      modal.querySelector('.w-modal-corpo').scrollTop = 0;
      desenharModal();
      if (!modal.open) modal.showModal();
    }
    function fecharModal() { if (modal && modal.open) modal.close(); }
    if (modal) {
      modal.addEventListener('close', () => {
        const id = modalId;
        modalId = null;
        const b = id && el.area.querySelector(`[data-detalhes="${id}"]`);
        if (b) b.focus({ preventScroll: true });
      });
      modal.addEventListener('click', (e) => {
        // Clique no fundo escuro (fora da caixa) ou no X fecha.
        if (e.target === modal || e.target.closest('[data-fechar-modal]')) return fecharModal();
        const vaiAoMapa = e.target.closest('[data-leito],[data-calor-bo],[data-escola],[data-frota],[data-coleta],[data-farmacia],[data-obra],[data-risco],[data-social],[data-violencia],[data-pulso],[data-ver-bairro],[data-abrir-alerta],[data-abrir-ind],[data-ir-crise]')
          && !e.target.closest('[data-setor-obra]');
        clique(e);
        if (vaiAoMapa) fecharModal(); // a ação leva ao mapa: o modal sai da frente
      });
      modal.addEventListener('change', mudouCampo);
      modal.addEventListener('input', digitou);
    }

    // ---- ícone e categoria ----
    const categoria = (id) => (GC.CATEGORIAS_WIDGET || []).find((c) => c.id === (widget(id).ia ? 'ia' : widget(id).categoria)) || { id: 'util', nome: 'Outros', icone: 'tool', cor: '#14161c' };
    function iconeWidget(id) {
      const w = widget(id);
      if (w.icone && GC.icone) return GC.icone(w.icone);
      return w.emoji || '';
    }
    const ladrilho = (id) => `<span class="w-ladrilho" style="--cor:${categoria(id).cor}">${iconeWidget(id)}</span>`;

    // ---- modo edição (no próprio painel) e aviso de desfazer ----
    let editando = false;
    let arrastando = null; // id do widget (ou do catálogo, com "novo:")
    let desfazer = null;
    let toastTimer = null;
    const toast = document.createElement('div');
    toast.className = 'w-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.hidden = true;
    document.body.appendChild(toast); // no body: fica acima da gaveta de Indicadores e das gavetas da direita
    const anuncio = document.createElement('div');
    anuncio.className = 'sr-only';
    anuncio.setAttribute('aria-live', 'assertive');
    (el.area.parentElement || document.body).appendChild(anuncio);
    const anunciar = (t) => { anuncio.textContent = ''; setTimeout(() => { anuncio.textContent = t; }, 30); };

    function mostrarToast(texto, acao) {
      desfazer = acao;
      toast.innerHTML = `<span>${texto}</span>${acao ? '<button type="button" data-desfazer>Desfazer</button>' : ''}<button type="button" class="w-toast-x" data-toast-fechar aria-label="Fechar aviso">✕</button>`;
      toast.hidden = false;
      toast.classList.remove('saindo');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(esconderToast, 7000);
    }
    function esconderToast() { toast.classList.add('saindo'); setTimeout(() => { toast.hidden = true; desfazer = null; }, 200); }
    toast.addEventListener('click', (e) => {
      if (e.target.closest('[data-desfazer]') && desfazer) { const f = desfazer; desfazer = null; f(); esconderToast(); }
      if (e.target.closest('[data-toast-fechar]')) esconderToast();
    });

    function ocultar(id) {
      const i = cfg.ativos.indexOf(id);
      if (i < 0) return;
      mudar({ ativos: cfg.ativos.filter((x) => x !== id) });
      mostrarToast(`<b>${esc(widget(id).nome)}</b> saiu do painel.`, () => {
        const a = cfg.ativos.filter((x) => x !== id);
        a.splice(Math.min(i, a.length), 0, id);
        mudar({ ativos: a });
      });
    }
    function adicionar(id, pos) {
      if (cfg.ativos.includes(id)) return;
      const a = cfg.ativos.slice();
      a.splice(pos === undefined ? a.length : pos, 0, id);
      // Na gaveta, o item continua no lugar com "✓ No painel" (o catálogo não pula), até a gaveta fechar.
      recentes.add(id);
      mudar({ ativos: a });
      anunciar(`${widget(id).nome} adicionado ao painel, posição ${a.indexOf(id) + 1} de ${a.length}.`);
      mostrarToast(`<b>${esc(widget(id).nome)}</b> entrou no painel (${a.indexOf(id) + 1}º de ${a.length}).`, () => {
        recentes.delete(id);
        mudar({ ativos: cfg.ativos.filter((x) => x !== id) });
      });
      // Leva até o widget novo e dá um destaque rápido.
      setTimeout(() => {
        const alvo = el.area.querySelector(`[data-widget="${id}"]`);
        if (!alvo) return;
        if (el.area.offsetParent) alvo.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        alvo.classList.add('w-recem');
        setTimeout(() => alvo.classList.remove('w-recem'), 1600);
      }, 60);
    }
    function moverPara(id, j) {
      const a = cfg.ativos.filter((x) => x !== id);
      const k = Math.max(0, Math.min(a.length, j));
      a.splice(k, 0, id);
      if (a.join() === cfg.ativos.join()) return;
      mudar({ ativos: a });
      anunciar(`${widget(id).nome}: posição ${k + 1} de ${a.length}.`);
    }
    // Largura em colunas (1 a 6). A de fábrica do widget não se guarda (o estado continua enxuto).
    function definirLargura(id, n) {
      const l = Math.max(1, Math.min(COLUNAS, Math.round(Number(n)) || 1));
      if (l === largura(id)) return;
      const tam = Object.assign({}, cfg.tamanhos || {});
      if (l === (GC.larguraPadraoWidget ? GC.larguraPadraoWidget(id) : 3)) delete tam[id]; else tam[id] = l;
      mudar({ tamanhos: tam });
      anunciar(`${widget(id).nome}: ${l} de ${COLUNAS} colunas.`);
    }
    // Altura em linhas (1 a 8) ou automática (null: as linhas que o conteúdo pede).
    const LINHAS_MAX = GC.LINHAS_MAX_WIDGET || 8;
    function definirAltura(id, n) {
      const a = n === '' || n == null || n === 'auto' ? null : Math.max(1, Math.min(LINHAS_MAX, Math.round(Number(n)) || 1));
      if (a === alturaEscolhida(id)) return;
      const alt = Object.assign({}, cfg.alturas || {});
      if (a == null) delete alt[id]; else alt[id] = a;
      mudar({ alturas: alt });
      anunciar(`${widget(id).nome}: ${a == null ? 'altura automática' : `${a} ${a === 1 ? 'linha' : 'linhas'} de altura`}.`);
    }
    function controleAltura(id) {
      const a = alturaEscolhida(id);
      const nome = esc(widget(id).nome);
      const opcoes = [['', 'Altura auto'], ...Array.from({ length: LINHAS_MAX }, (_, i) => [String(i + 1), `${i + 1} ${i ? 'linhas' : 'linha'}`])];
      return `<label class="w-alt"><span class="sr-only">Altura de ${nome}</span><i class="ti ti-arrows-vertical" aria-hidden="true"></i><select data-altura data-alvo="${id}">${opcoes.map(([v, r]) => `<option value="${v}"${String(a || '') === v ? ' selected' : ''}>${r}</option>`).join('')}</select></label>`;
    }
    // O controle de largura: seis barrinhas, as cheias são as colunas que o widget ocupa.
    function controleLargura(id, attr = 'data-largura') {
      const l = largura(id);
      const nome = esc(widget(id).nome);
      return `<span class="w-larg" role="group" aria-label="Largura de ${nome}: ${l} de ${COLUNAS} colunas">${Array.from({ length: COLUNAS }, (_, i) => i + 1).map((n) => `<button type="button" ${attr}="${n}" data-alvo="${id}" class="${n <= l ? 'cheia' : ''}${n === l ? ' ativo' : ''}" aria-pressed="${n === l}" aria-label="${n} ${n === 1 ? 'coluna' : 'colunas'}" title="${n} de ${COLUNAS} colunas"></button>`).join('')}<b class="w-larg-num" aria-hidden="true">${l}/${COLUNAS}</b></span>`;
    }
    function definirOpcao(id, campo, valor) {
      const op = Object.assign({}, cfg.opcoes || {});
      op[id] = Object.assign({}, op[id] || {}, { [campo]: valor });
      if (id === 'resumo') op[id] = { periodo: valor };
      mudar({ opcoes: op });
    }
    // Tela estreita: a gaveta cobriria a grade inteira; ela abre só pelo "Adicionar widget" do fim da grade.
    const estreito = () => !!(window.matchMedia && window.matchMedia('(max-width: 720px)').matches);
    function alternarEdicao(forcar) {
      const estava = editando;
      editando = typeof forcar === 'boolean' ? forcar : !editando;
      if (!editando && arrasteGrade) soltarGrade(null, true);
      el.area.classList.toggle('editando', editando);
      if (el.botaoEditar) {
        el.botaoEditar.setAttribute('aria-pressed', String(editando));
        // O mesmo botão sai da edição: o rótulo diz isso (antes só mudava a cor).
        const rot = el.botaoEditar.querySelector('.rot');
        if (rot) rot.textContent = editando ? 'Concluir a edição' : 'Personalizar';
        el.botaoEditar.title = editando ? 'Concluir a personalização (Esc)' : 'Adicionar, ordenar, redimensionar e ocultar widgets';
      }
      if (ultimoDados) desenharArea(ultimoDados);
      // "Personalizar" é um gesto só: a edição no painel (ordem, tamanho, ocultar) e a gaveta para adicionar.
      if (editando) {
        abaGaveta = 'adicionar';
        recentes.clear();
        // A gaveta abre recolhida (só o cabeçalho), no canto de baixo à direita: a grade fica à vista para arrumar.
        posGaveta.recolhida = true; posGaveta.x = 0; posGaveta.y = 0;
        guardarPosGaveta();
        ultimoHtmlGaveta = '';
        desenharGaveta();
        if (estreito()) {
          mostrarToast('Arraste pela alça para mudar a ordem, escolha P, M ou L ou oculte. No fim, “Adicionar widget”. Ao concluir, fica guardado.', null);
        } else {
          if (el.aoConfigurar) el.aoConfigurar();
          mostrarToast('Arraste os cartões pela alça, escolha P, M ou L ou oculte. Na gaveta Widgets, embaixo à direita, adicione widgets. Ao concluir (ou Esc), fica guardado.', null);
        }
      } else {
        esconderToast();
        if (el.aoFecharGaveta) el.aoFecharGaveta(); // só fecha se a aberta for a Widgets
        // A arrumação vai para a visualização sozinha (js/app.js): sair da edição nunca perde nada.
        if (estava && aoConcluir) aoConcluir({ noInicio: !!el.area.closest('[data-painel-slot]') });
      }
    }
    // "Adicionar widget" (o cartão tracejado do fim da grade): a gaveta na aba Adicionar.
    function abrirAdicionar() {
      esconderToast(); // o aviso do Personalizar cobriria o pé da gaveta
      abaGaveta = 'adicionar';
      recentes.clear();
      // Pediu para adicionar: a gaveta abre inteira, mesmo que o Personalizar a tenha deixado recolhida.
      if (posGaveta.recolhida) { posGaveta.recolhida = false; guardarPosGaveta(); ultimoHtmlGaveta = ''; }
      desenharGaveta();
      if (el.aoConfigurar) el.aoConfigurar();
      aplicarPosGaveta();
    }

    // ---- widgets fixados no mapa (cfg.fixados): cartões compactos sobre o mapa, salvos com a visualização ----
    const fixados = () => cfg.fixados || [];
    const estaFixado = (id) => fixados().includes(id);
    function botaoFixar(id, classe) {
      if (widget(id).soInicio) return ''; // os blocos do Início são a tela, não vão para o mapa
      const f = estaFixado(id);
      const rot = f ? `Tirar ${esc(widget(id).nome)} do mapa` : `Fixar ${esc(widget(id).nome)} no mapa`;
      return `<button type="button" class="${classe}${f ? ' ativo' : ''}" data-fixar="${id}" aria-pressed="${f}" title="${f ? 'Tirar do mapa' : 'Fixar no mapa'}" aria-label="${rot}">${GC.icone ? GC.icone(f ? 'pinned' : 'pin') : 'Fixar'}</button>`;
    }
    function alternarFixado(id) {
      if (estaFixado(id)) {
        mudar({ fixados: fixados().filter((x) => x !== id) });
        if (aoMudarLugares) aoMudarLugares();
        return anunciar(`${widget(id).nome} saiu do mapa.`);
      }
      if (fixados().length >= GC.MAX_FIXADOS_MAPA) {
        return mostrarToast(`Cabem até ${GC.MAX_FIXADOS_MAPA} widgets no mapa. Tire um (no próprio cartão do mapa) para fixar <b>${esc(widget(id).nome)}</b>.`, null);
      }
      const lugar = lugarParaNovo();
      ajustarNoMapa(id, { lugar }, [...fixados(), id]);
      mostrarToast(`<b>${esc(widget(id).nome)}</b> fixado no mapa (${esc(nomeLugar(lugar).toLowerCase())}).`, () => mudar({ fixados: fixados().filter((x) => x !== id) }));
    }
    // O lugar do recém-fixado: o primeiro canto com espaço (GC.lugarParaFixar). Um lugar de cima ocupado ainda
    // recebe mais um se a coluna tem a altura de um cartão sobrando; os de baixo ocupados contam como cheios.
    const ALTURA_CARTAO_NOVO = 210;
    function lugarParaNovo() {
      const contagem = {};
      fixados().filter((id) => widget(id)).forEach((id) => { const l = noMapa(id).lugar; contagem[l] = (contagem[l] || 0) + 1; });
      const cabeMais = (lugar) => {
        if (!lugar.endsWith('-cima') || !el.mapa || el.mapa.hidden) return false;
        const l = el.mapa.querySelector(`.wm-lugar[data-lugar="${lugar}"]`);
        return !!l && l.scrollHeight + 10 + ALTURA_CARTAO_NOVO <= l.clientHeight;
      };
      return GC.lugarParaFixar ? GC.lugarParaFixar({ contagem, cabeMais }) : LUGARES()[0].id;
    }
    // Lugar e tamanho de cada fixado (cfg.noMapa, só o que fugiu do padrão: direita em cima, Compacto).
    const LUGARES = () => (GC.LUGARES_WIDGET_MAPA || [{ id: 'dir-cima', nome: 'Direita, em cima' }]);
    const nomeLugar = (l) => (LUGARES().find((x) => x.id === l) || LUGARES()[0]).nome;
    const noMapa = (id) => Object.assign({ lugar: LUGARES()[0].id, tam: 'p' }, (cfg.noMapa || {})[id] || {});
    function ajustarNoMapa(id, parcial, ordem) {
      const n = Object.assign({}, cfg.noMapa || {});
      n[id] = Object.assign({}, n[id] || {}, parcial);
      mudar(Object.assign({ noMapa: n }, ordem ? { fixados: ordem } : {}));
      if (aoMudarLugares) aoMudarLugares(); // os cantos ocupados mudaram: o mapa reenquadra no que sobra
    }
    // Um cartão: ajustes (tamanho e lugar) abertos em no máximo um por vez.
    let ajustesMapa = null;
    function cartaoMapa(id) {
      const { lugar, tam } = noMapa(id);
      const nome = esc(widget(id).nome);
      const i = GC.icone || (() => '');
      const ajustes = ajustesMapa === id ? `
          <div class="wm-ajustes" role="group" aria-label="Ajustar ${nome} no mapa">
            <span class="wm-aj-rot">Tamanho</span>
            <span class="w-tam" role="group" aria-label="Tamanho">${['p', 'm', 'l'].map((x) => `<button type="button" data-tam-mapa="${x}" data-alvo="${id}" class="${tam === x ? 'ativo' : ''}" aria-pressed="${tam === x}" title="${TAM_ROT[x]}">${x.toUpperCase()}</button>`).join('')}</span>
            <span class="wm-aj-rot wm-aj-lugar">Lugar no mapa</span>
            <span class="wm-lugares" role="group" aria-label="Lugar no mapa">${LUGARES().map((l) => `<button type="button" class="wm-l-${l.id}${lugar === l.id ? ' ativo' : ''}" data-lugar-mapa="${l.id}" data-alvo="${id}" aria-pressed="${lugar === l.id}" title="${esc(l.nome)}" aria-label="${esc(l.nome)}"></button>`).join('')}</span>
            <small class="wm-aj-dica">Ou arraste o cartão pelo cabeçalho.</small>
          </div>` : '';
      return `<section class="widget widget-${id} w-fixo wm-${tam}${tam === 'p' ? ' tam-p' : ''}" data-widget-mapa="${id}" style="--cor:${categoria(id).cor}" aria-label="${nome}">
          <header>
            <button type="button" class="w-fixo-btn wm-alca" data-alca-mapa="${id}" title="Arraste para outro lugar do mapa" aria-label="Mover ${nome} (${esc(nomeLugar(lugar))}). Setas para mudar a ordem.">${i('grip-vertical') || '⋮⋮'}</button>
            <h3 title="${nome}" data-arrastar-mapa="${id}">${ladrilho(id)} <span class="w-titulo">${nome}</span></h3>
            <button type="button" class="w-fixo-btn${ajustesMapa === id ? ' ativo' : ''}" data-ajustar-mapa="${id}" aria-expanded="${ajustesMapa === id}" title="Tamanho e lugar" aria-label="Tamanho e lugar de ${nome}">${i('adjustments-horizontal') || '⚙'}</button>
            <button type="button" class="w-fixo-btn" data-detalhes="${id}" aria-haspopup="dialog" title="Ver detalhes" aria-label="Ver detalhes de ${nome}">${i('arrows-maximize') || '+'}</button>
            ${botaoFixar(id, 'w-fixo-btn')}
          </header>${ajustes}
          <div class="w-corpo"></div>
        </section>`;
    }
    // Compacto mostra o resumo (o número que importa); Médio e Largo, o cartão inteiro. O resto abre em "Ver detalhes".
    let pendenteMapa = null; // redesenho que chegou no meio de um arraste: fica para quando soltar
    let ultimoDadosMapa = null;
    function desenharMapa(d) {
      if (!el.mapa) return;
      ultimoDadosMapa = d;
      if (arrasteMapa) { pendenteMapa = d; return; }
      const ids = fixados().filter((id) => widget(id));
      el.mapa.hidden = !ids.length || !d;
      if (el.mapa.hidden) { el.mapa.innerHTML = ''; return; }
      if (ajustesMapa && !ids.includes(ajustesMapa)) ajustesMapa = null;
      const rolagens = {};
      el.mapa.querySelectorAll('.wm-lugar').forEach((l) => { rolagens[l.dataset.lugar] = l.scrollTop; });
      const foco = (() => {
        const a = document.activeElement;
        if (!a || !el.mapa.contains(a)) return null;
        const k = ['data-alca-mapa', 'data-ajustar-mapa', 'data-tam-mapa', 'data-lugar-mapa', 'data-detalhes', 'data-fixar'].find((x) => a.hasAttribute(x));
        return k ? `[${k}="${a.getAttribute(k)}"]${a.dataset.alvo ? `[data-alvo="${a.dataset.alvo}"]` : ''}` : null;
      })();
      el.mapa.innerHTML = LUGARES().map((l) => {
        const aqui = ids.filter((id) => noMapa(id).lugar === l.id);
        return `<div class="wm-lugar" data-lugar="${l.id}" data-rotulo="${esc(l.nome)}">${aqui.map(cartaoMapa).join('')}</div>`;
      }).join('');
      ids.forEach((id) => {
        const corpo = el.mapa.querySelector(`[data-widget-mapa="${id}"] .w-corpo`);
        preencher(corpo, id, d);
        if (noMapa(id).tam === 'p') marcarCompacto(corpo);
      });
      el.mapa.querySelectorAll('.wm-lugar').forEach((l) => { if (rolagens[l.dataset.lugar]) l.scrollTop = rolagens[l.dataset.lugar]; });
      if (foco) { const n = el.mapa.querySelector(foco); if (n) n.focus({ preventScroll: true }); }
      if (observadorMapa) { observadorMapa.disconnect(); el.mapa.querySelectorAll('.w-fixo').forEach((w) => observadorMapa.observe(w)); }
      marcarTransbordo();
    }
    const redesenharMapa = () => { if (ultimoDadosMapa) desenharMapa(ultimoDadosMapa); };

    // ---- coluna com mais cartões do que cabe (tela baixa, cartões Médio/Largo): sem isso o último ficava
    // cortado ou escondido na rolagem, sem sinal. A borda esmaece e "Mais N" rola até o próximo escondido. ----
    const celular = () => !!(window.matchMedia && window.matchMedia('(max-width: 760px)').matches);
    function escondidosEmbaixo(l) {
      const fim = l.getBoundingClientRect().bottom + 2;
      return [...l.querySelectorAll(':scope > .w-fixo')].filter((w) => w.getBoundingClientRect().bottom > fim);
    }
    let quadroTransbordo = 0;
    function marcarTransbordo() {
      if (!el.mapa) return;
      cancelAnimationFrame(quadroTransbordo);
      quadroTransbordo = requestAnimationFrame(() => {
        const parado = !el.mapa.hidden && !celular() && !arrasteMapa;
        const base = el.mapa.getBoundingClientRect();
        el.mapa.querySelectorAll('.wm-lugar').forEach((l) => {
          const fora = !parado || l.dataset.lugar === 'baixo' ? [] : escondidosEmbaixo(l);
          l.classList.toggle('wm-transborda', fora.length > 0);
          let b = el.mapa.querySelector(`.wm-mais[data-mais-mapa="${l.dataset.lugar}"]`);
          if (!fora.length) { if (b) b.remove(); return; }
          const r = l.getBoundingClientRect();
          if (!b) {
            b = document.createElement('button');
            b.type = 'button';
            b.className = 'wm-mais';
            b.dataset.maisMapa = l.dataset.lugar;
            el.mapa.appendChild(b);
          }
          const nomes = fora.map((w) => widget(w.dataset.widgetMapa)).filter(Boolean).map((w) => w.nome);
          b.title = nomes.join(', ');
          b.setAttribute('aria-label', `Mais ${fora.length} ${fora.length === 1 ? 'widget' : 'widgets'} abaixo: ${nomes.join(', ')}`);
          b.innerHTML = `Mais ${fora.length} ${GC.icone ? GC.icone('chevron-down') : '↓'}`;
          const z = (GC.escalaTela ? GC.escalaTela() : 1); // pixels da tela → medida de CSS
          b.style.left = `${(r.left - base.left + r.width / 2) / z - b.offsetWidth / 2}px`;
          b.style.top = `${(r.bottom - base.top) / z - b.offsetHeight - 6}px`;
        });
      });
    }
    // "Mais N": o próximo cartão escondido sobe até aparecer inteiro (ou até o topo, se for mais alto que a coluna).
    function rolarAoProximo(lugar) {
      const l = el.mapa.querySelector(`.wm-lugar[data-lugar="${lugar}"]`);
      const w = l && escondidosEmbaixo(l)[0];
      if (!w) return;
      const rl = l.getBoundingClientRect(); const rw = w.getBoundingClientRect();
      const passo = rw.height > rl.height ? rw.top - rl.top : rw.bottom - rl.bottom + 4;
      l.scrollBy({ top: passo / (GC.escalaDe ? GC.escalaDe(l) : 1), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    const observadorMapa = el.mapa && window.ResizeObserver ? new ResizeObserver(() => marcarTransbordo()) : null;
    if (el.mapa) {
      el.mapa.addEventListener('scroll', () => marcarTransbordo(), true);
      window.addEventListener('resize', () => marcarTransbordo());
    }

    // ---- arrastar o cartão do mapa para outro lugar (pelo cabeçalho ou pela alça) ----
    let arrasteMapa = null;
    function lugarMaisPerto(x, y) {
      let melhor = null;
      el.mapa.querySelectorAll('.wm-lugar').forEach((l) => {
        const r = l.getBoundingClientRect();
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        const dist = Math.hypot(dx, dy);
        // Empate (o ponteiro dentro de dois lugares): vence o de centro mais perto.
        const centro = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        if (!melhor || dist < melhor.dist || (dist === melhor.dist && centro < melhor.centro)) melhor = { l, dist, centro };
      });
      return melhor && melhor.l;
    }
    function moverMarcador(x, y) {
      const a = arrasteMapa;
      const alvo = lugarMaisPerto(x, y);
      if (!alvo) return;
      const linha = alvo.dataset.lugar === 'baixo';
      const irmaos = [...alvo.querySelectorAll('.widget[data-widget-mapa]')].filter((w) => w !== a.cartao);
      const depois = irmaos.find((w) => { const r = w.getBoundingClientRect(); return linha ? x < r.left + r.width / 2 : y < r.top + r.height / 2; });
      if (depois) alvo.insertBefore(a.marcador, depois); else alvo.appendChild(a.marcador);
      el.mapa.querySelectorAll('.wm-lugar').forEach((l) => l.classList.toggle('wm-alvo', l === alvo));
    }
    function iniciarArrasteMapa(e, id) {
      const cartao = el.mapa.querySelector(`[data-widget-mapa="${id}"]`);
      if (!cartao) return;
      const r = cartao.getBoundingClientRect();
      arrasteMapa = { id, cartao, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, ativo: false, ponteiro: e.pointerId };
    }
    function comecarDeVerdade() {
      const a = arrasteMapa;
      a.ativo = true;
      a.marcador = document.createElement('div');
      a.marcador.className = 'wm-marcador';
      const z = (GC.escalaTela ? GC.escalaTela() : 1); // a.w/a.h vêm em pixels da tela
      a.marcador.style.height = `${Math.min(a.h / z, 160)}px`;
      a.marcador.style.width = `${a.w / z}px`;
      a.cartao.parentElement.insertBefore(a.marcador, a.cartao);
      el.mapa.classList.add('wm-arrastando');
      a.cartao.classList.add('wm-voando');
      a.cartao.style.width = `${a.w / z}px`;
      document.body.appendChild(a.cartao); // fora do lugar: segue o ponteiro por cima de tudo
    }
    function seguir(e) {
      const a = arrasteMapa;
      if (!a || e.pointerId !== a.ponteiro) return;
      if (!a.ativo) {
        if (Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < 5) return;
        comecarDeVerdade();
      }
      e.preventDefault();
      const z = (GC.escalaTela ? GC.escalaTela() : 1);
      a.cartao.style.transform = `translate(${(e.clientX - a.dx) / z}px, ${(e.clientY - a.dy) / z}px)`;
      moverMarcador(e.clientX, e.clientY);
    }
    function soltar(e, cancelar) {
      const a = arrasteMapa;
      if (!a || (e && e.pointerId !== a.ponteiro)) return;
      arrasteMapa = null;
      if (!a.ativo) return; // foi só um clique
      const destino = a.marcador.parentElement;
      const lugar = destino && destino.dataset.lugar;
      // A ordem nova: os cartões de cada lugar como ficaram na tela (o marcador no lugar do que voou).
      const ordem = [];
      el.mapa.querySelectorAll('.wm-lugar').forEach((l) => [...l.children].forEach((c) => {
        if (c === a.marcador) ordem.push(a.id);
        else if (c.dataset.widgetMapa) ordem.push(c.dataset.widgetMapa);
      }));
      a.cartao.remove();
      el.mapa.classList.remove('wm-arrastando');
      const antes = noMapa(a.id).lugar;
      const pendente = pendenteMapa;
      pendenteMapa = null;
      if (cancelar || !lugar) { if (pendente) desenharMapa(pendente); else redesenharMapa(); return; }
      const mudouOrdem = ordem.join() !== fixados().join();
      if (lugar === antes && !mudouOrdem) { if (pendente) desenharMapa(pendente); else redesenharMapa(); return; }
      if (pendente) ultimoDadosMapa = pendente;
      ajustarNoMapa(a.id, { lugar }, ordem);
      if (lugar !== antes) anunciar(`${widget(a.id).nome}: ${nomeLugar(lugar)}.`);
      // O cartão pousa com um destaque rápido.
      setTimeout(() => {
        const n = el.mapa.querySelector(`[data-widget-mapa="${a.id}"]`);
        if (n) { n.classList.add('w-recem'); setTimeout(() => n.classList.remove('w-recem'), 1200); }
      }, 30);
    }
    if (el.mapa) {
      el.mapa.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !window.matchMedia || window.matchMedia('(max-width: 760px)').matches) return;
        const p = e.target.closest('[data-alca-mapa], [data-arrastar-mapa]');
        if (!p) return;
        iniciarArrasteMapa(e, p.dataset.alcaMapa || p.dataset.arrastarMapa);
      });
      window.addEventListener('pointermove', seguir, { passive: false });
      window.addEventListener('pointerup', (e) => soltar(e, false));
      window.addEventListener('pointercancel', (e) => soltar(e, true));
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && arrasteMapa && arrasteMapa.ativo) { e.stopPropagation(); soltar(null, true); } }, true);
      // Teclado na alça: setas mudam a ordem dentro do lugar.
      el.mapa.addEventListener('keydown', (e) => {
        const b = e.target.closest('[data-alca-mapa]');
        if (!b) return;
        const id = b.dataset.alcaMapa;
        const lugar = noMapa(id).lugar;
        const doLugar = fixados().filter((x) => noMapa(x).lugar === lugar);
        const k = doLugar.indexOf(id);
        const passo = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
        if (!passo) return;
        e.preventDefault();
        const vizinho = doLugar[k + passo];
        if (!vizinho) return;
        const ordem = fixados().slice();
        const a = ordem.indexOf(id); const v = ordem.indexOf(vizinho);
        [ordem[a], ordem[v]] = [ordem[v], ordem[a]];
        mudar({ fixados: ordem });
        anunciar(`${widget(id).nome}: ${k + passo + 1}º de ${doLugar.length} em ${nomeLugar(lugar)}.`);
      });
    }
    // Cliques próprios do cartão do mapa (os outros seguem para clique()).
    function cliqueMapa(e) {
      const mais = e.target.closest('[data-mais-mapa]');
      if (mais) { rolarAoProximo(mais.dataset.maisMapa); return true; }
      const aj =e.target.closest('[data-ajustar-mapa]');
      if (aj) { ajustesMapa = ajustesMapa === aj.dataset.ajustarMapa ? null : aj.dataset.ajustarMapa; redesenharMapa(); return true; }
      const tm = e.target.closest('[data-tam-mapa]');
      if (tm) { ajustarNoMapa(tm.dataset.alvo, { tam: tm.dataset.tamMapa }); return true; }
      const lg = e.target.closest('[data-lugar-mapa]');
      if (lg) {
        const id = lg.dataset.alvo;
        // Vai para o fim do lugar novo.
        const ordem = [...fixados().filter((x) => x !== id), id];
        ajustarNoMapa(id, { lugar: lg.dataset.lugarMapa }, ordem);
        anunciar(`${widget(id).nome}: ${nomeLugar(lg.dataset.lugarMapa)}.`);
        return true;
      }
      return !!e.target.closest('[data-alca-mapa], [data-arrastar-mapa]');
    }

    // ---- desenho do painel ----
    const TAM_ROT = { p: 'Compacto', m: 'Médio', l: 'Largo' };
    function cabecalho(id, i) {
      const edicao = editando ? `<span class="w-edicao">${controleLargura(id)}${controleAltura(id)}</span>` : '';
      return `<header>
          ${editando ? `<button type="button" class="w-alca" data-alca="${id}" aria-label="Mover ${esc(widget(id).nome)} (posição ${i + 1} de ${cfg.ativos.length}). Setas para mover." title="Arraste para mudar a ordem">${GC.icone ? GC.icone('grip-vertical') : '⋮⋮'}</button>` : ''}
          <h3 title="${esc(widget(id).nome)}">${ladrilho(id)} <span class="w-titulo">${esc(widget(id).nome)}</span></h3>
          ${edicao}
          ${botaoFixar(id, 'w-fixar')}
          ${editando ? `<button type="button" class="w-ocultar" data-ocultar="${id}" title="Tirar do painel" aria-label="Tirar ${esc(widget(id).nome)} do painel">${GC.icone ? GC.icone('eye-off') : '✕'}</button>` : ''}
        </header>`;
    }

    // Guarda o campo em foco (select/textarea de opção) para devolver depois do redesenho.
    function focoAtual(raiz) {
      const a = document.activeElement;
      if (!a || !raiz.contains(a)) return null;
      const w = a.closest('[data-widget]');
      // Os blocos do Início (js/widgets-inicio.js) têm os próprios botões: o foco volta a eles também.
      const chave = ['data-opcao', 'data-alca', 'data-largura', 'data-altura', 'data-ocultar', 'data-fixar', 'data-modo', 'data-abrir', 'data-item', 'data-dia', 'data-bairro', 'data-dec-todas', 'data-sinal-acao'].find((k) => a.hasAttribute(k));
      if (!w || !chave) return null;
      return { w: w.dataset.widget, sel: `[${chave}="${a.getAttribute(chave)}"]${a.dataset.campo ? `[data-campo="${a.dataset.campo}"]` : ''}${a.dataset.largura || a.hasAttribute('data-altura') ? `[data-alvo="${a.dataset.alvo}"]` : ''}`, ini: a.selectionStart, fim: a.selectionEnd };
    }
    function devolverFoco(f, raiz) {
      if (!f) return;
      const n = raiz.querySelector(`[data-widget="${f.w}"] ${f.sel}`);
      if (!n) return;
      n.focus({ preventScroll: true });
      if (typeof f.ini === 'number' && n.setSelectionRange) try { n.setSelectionRange(f.ini, f.fim); } catch (e) { /* select não tem seleção */ }
    }

    let paiDoFlip = null; // onde a grade estava no último desenho (o FLIP só vale no mesmo lugar)
    let pendenteGrade = null; // redesenho que chegou no meio de um arraste da grade: fica para quando soltar
    // ---- Atualização no lugar. A cidade anda a cada passo e o render() pede a grade de novo. Refazer tudo
    // (innerHTML da grade e o encaixe de todos os cartões) custava um layout da página inteira, ~200 ms por vez,
    // e o Início dava um soluço a cada passo. Com a mesma arrumação de antes (os mesmos cartões, larguras,
    // alturas e cabeçalhos), cada corpo é montado à parte e só os que mudaram trocam e se reencaixam.
    // O HTML de cada corpo fica em corpo.__wHtml (quem escreve num corpo por fora, como o refrescarBlocos de
    // js/tela-inicio.js, grava o mesmo campo).
    const DESENHO_NO_LUGAR = new Set(['desempenho']); // montam com ouvintes no próprio corpo: vão direto nele
    let chaveGrade = '';
    function chaveDaGrade(visiveis, noInicio) {
      return [editando ? 'e' : '', noInicio ? 'i' : '', colunas, ...visiveis.map((id, i) => `${id}|${largura(id)}|${alturaEscolhida(id) || ''}|${cabecalho(id, i)}`)].join('\n');
    }
    function sincronizarMais(sec, id, corpo) {
      const precisa = largura(id) === 1 || !!corpo.querySelector('.w-det') || sec.classList.contains('w-corta');
      const tem = sec.querySelector(':scope > .w-mais');
      if (precisa && !tem) sec.insertAdjacentHTML('beforeend', `<button type="button" class="w-mais" data-detalhes="${id}" aria-haspopup="dialog">Ver detalhes <i class="ti ti-arrow-up-right" aria-hidden="true"></i></button>`);
      else if (!precisa && tem) tem.remove();
    }
    function atualizarNoLugar(visiveis, d) {
      const secoes = visiveis.map((id) => el.area.querySelector(`:scope > .widget[data-widget="${id}"]`));
      if (secoes.some((s) => !s || !s.querySelector(':scope > .w-corpo'))) return false;
      const foco = focoAtual(el.area);
      const mudados = [];
      visiveis.forEach((id, i) => {
        const sec = secoes[i];
        const corpo = sec.querySelector(':scope > .w-corpo');
        let html;
        if (DESENHO_NO_LUGAR.has(id)) {
          preencher(corpo, id, d);
          html = corpo.innerHTML;
          if (html === corpo.__wHtml) return;
        } else {
          const tmp = document.createElement('div');
          preencher(tmp, id, d);
          html = tmp.innerHTML;
          if (html === corpo.__wHtml) return;
          corpo.replaceChildren(...tmp.childNodes);
          corpo.__wFonte = tmp.__wFonte;
        }
        corpo.__wHtml = html;
        if (largura(id) === 1) marcarCompacto(corpo);
        sincronizarMais(sec, id, corpo);
        mudados.push(sec);
      });
      if (mudados.length && el.area.offsetParent) encaixarVarios(mudados);
      devolverFoco(foco, el.area);
      if (modal && modal.open && modalId) {
        if (cfg.ativos.includes(modalId) || estaFixado(modalId)) desenharModal();
        else fecharModal();
      }
      return true;
    }
    function desenharArea(d) {
      // A cidade anda a cada passo e redesenharia a grade: com um cartão na mão, espera ele pousar.
      if (arrasteGrade || redimGrade) { pendenteGrade = d; return; }
      ultimoDados = d;
      el.escopo.textContent = d.escopo || '';
      if (cfg.ativos.length && !editando) {
        const noInicio = !!el.area.closest('[data-painel-slot]');
        const visiveis = cfg.ativos.filter((id) => noInicio || !widget(id).soInicio);
        if (chaveDaGrade(visiveis, noInicio) === chaveGrade && atualizarNoLugar(visiveis, d)) return;
      }
      chaveGrade = '';
      if (observador) observador.disconnect();
      if (!cfg.ativos.length) {
        el.area.innerHTML = `<div class="w-vazio"><p>Nenhum widget no painel.</p><button type="button" class="btn-sec principal" data-configurar>${GC.icone ? GC.icone('layout-dashboard') : ''} Escolher widgets</button></div>`;
        fecharModal();
        return;
      }
      // FLIP: onde cada cartão estava antes do redesenho (para deslizar até o lugar novo).
      // Só com a grade no mesmo lugar: ao chegar a outro (o Início se redesenhou e a emprestou de novo), a posição
      // de antes não diz nada, e medir forçaria um layout da página inteira.
      const antes = {};
      const mesmoLugar = el.area.parentNode === paiDoFlip;
      paiDoFlip = el.area.parentNode;
      if (mesmoLugar && !semMovimento()) el.area.querySelectorAll('.widget[data-widget]').forEach((w) => { antes[w.dataset.widget] = w.getBoundingClientRect(); });
      const foco = focoAtual(el.area);
      // Os blocos do Início só aparecem no Início (o #widgets mora no encaixe dele nos modos sem mapa); na gaveta
      // de Indicadores do modo Mapa ficam de fora, mas continuam na visualização.
      const noInicio = !!el.area.closest('[data-painel-slot]');
      const visiveis = cfg.ativos.filter((id) => noInicio || !widget(id).soInicio);
      // Uma coluna é estreita demais para o cartão inteiro: fica o resumo (tam-p); as seis, a linha toda (tam-l).
      const classeLargura = (l) => (l === 1 ? ' tam-p' : l === COLUNAS ? ' tam-l' : '');
      el.area.innerHTML = visiveis.map((id, i) => {
        const l = largura(id);
        return `<section class="widget widget-${id}${classeLargura(l)}" data-widget="${id}" data-largura-atual="${l}"${alturaEscolhida(id) && colunas > 1 ? ` data-linhas="${alturaEscolhida(id)}"` : ''} style="--cor:${categoria(id).cor};grid-column: span ${naGrade(l)}${spans[id] ? `;grid-row-end: span ${spans[id]}` : ''}">
          ${cabecalho(id, i)}
          <div class="w-corpo"></div>
          ${editando ? `<span class="w-borda" data-redim="${id}" title="Arraste para mudar a largura" aria-hidden="true"></span><span class="w-borda-baixo" data-redim-alt="${id}" title="Arraste para mudar a altura (duplo clique: automática)" aria-hidden="true"></span>` : ''}
        </section>`;
      }).join('') + (editando ? `<button type="button" class="w-novo" data-adicionar-widget style="grid-column: span ${naGrade(2)}">${GC.icone ? GC.icone('plus') : '+'}<span><b>Adicionar widget</b><small>Escolha no catálogo ou arraste de lá para cá</small></span></button>` : '');
      visiveis.forEach((id) => {
        const sec = el.area.querySelector(`[data-widget="${id}"]`);
        const corpoSec = sec.querySelector('.w-corpo');
        preencher(corpoSec, id, d);
        corpoSec.__wHtml = corpoSec.innerHTML;
        const compacto = largura(id) === 1;
        if (compacto) marcarCompacto(sec.querySelector('.w-corpo'));
        // Tem detalhe guardado para o modal (ou está Compacto, com parte escondida): o cartão ganha o "Ver detalhes".
        if (compacto || sec.querySelector('.w-det')) {
          sec.insertAdjacentHTML('beforeend', `<button type="button" class="w-mais" data-detalhes="${id}" aria-haspopup="dialog">Ver detalhes <i class="ti ti-arrow-up-right" aria-hidden="true"></i></button>`);
        }
        if (observador) observador.observe(sec);
      });
      // Já visível: encaixa agora (o observador cobre o resto: abrir a gaveta, gráfico que carrega depois, resize).
      medirColunas();
      // A arrumação deste desenho: o próximo, se for igual, só troca os corpos que mudaram (atualizarNoLugar).
      if (!editando) chaveGrade = chaveDaGrade(visiveis, noInicio);
      const novoBtn = el.area.querySelector('.w-novo');
      if (novoBtn && observador) observador.observe(novoBtn);
      if (observador && el.area.offsetParent) encaixarVarios(el.area.querySelectorAll('.widget, .w-novo'));
      devolverFoco(foco, el.area);
      // FLIP: desliza de onde estava (só os que mudaram de lugar).
      Object.keys(antes).forEach((id) => {
        const w = el.area.querySelector(`[data-widget="${id}"]`);
        if (!w) return;
        const b = antes[id]; const a = w.getBoundingClientRect();
        const z = GC.escalaDe ? GC.escalaDe(w) : 1;
        const dx = (b.left - a.left) / z; const dy = (b.top - a.top) / z;
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
        w.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
      });
      // Modal aberto: acompanha os números novos (ou fecha, se o widget foi desligado).
      if (modal && modal.open && modalId) {
        if (cfg.ativos.includes(modalId) || estaFixado(modalId)) desenharModal();
        else fecharModal();
      }
    }
    const semMovimento = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    // Cliques do cartão e do modal (as mesmas ações: ver no mapa, filtrar obras, abrir secretaria…).
    function clique(e) {
      const t = e.target;
      if (t.closest('[data-adicionar-widget]')) return abrirAdicionar();
      const det = t.closest('[data-detalhes]');
      if (det) return abrirModal(det.dataset.detalhes);
      const ocultarB = t.closest('[data-ocultar]');
      if (ocultarB) return ocultar(ocultarB.dataset.ocultar);
      const fx = t.closest('[data-fixar]');
      if (fx) return alternarFixado(fx.dataset.fixar);
      const lg = t.closest('[data-largura]');
      if (lg) return definirLargura(lg.dataset.alvo, lg.dataset.largura);
      const opc = t.closest('button[data-opcao]');
      if (opc) return definirOpcao(opc.dataset.opcao, opc.dataset.campo || 'periodo', opc.dataset.valor);
      const ind = t.closest('[data-abrir-ind]');
      if (ind) return aoAbrirIndicador && aoAbrirIndicador(ind.dataset.abrirInd);
      const al = t.closest('[data-abrir-alerta]');
      if (al) return aoAbrirAlerta && aoAbrirAlerta(al.dataset.abrirAlerta);
      const vb = t.closest('[data-ver-bairro]');
      if (vb) return aoSelecionarBairro && aoSelecionarBairro(vb.dataset.verBairro);
      const cr = t.closest('[data-ir-crise]');
      if (cr) return aoIrCrise && aoIrCrise(cr.dataset.irCrise);
      const rs = t.closest('[data-resumo]');
      if (rs) return aoResumo && aoResumo(rs.dataset.resumo, rs.dataset.area || null);
      // Item de domínio: data-camada="<camada do mapa>" data-id="<ponto>" liga a camada e abre o ponto;
      // data-destaque="<bairros, por vírgula>" data-legenda="..." destaca bairros (dado agregado, nunca um ponto).
      const cam = t.closest('[data-camada]');
      if (cam) return aoAbrirCamada && aoAbrirCamada(cam.dataset.camada, cam.dataset.id || null);
      const dq = t.closest('[data-destaque]');
      if (dq) return aoDestacarBairros && aoDestacarBairros(dq.dataset.destaque.split(','), dq.dataset.legenda || '');
      const so = t.closest('[data-setor-obra]');
      if (so) {
        setorObras = so.dataset.setorObra || null;
        const corpo = el.area.querySelector('[data-widget="obras"] .w-corpo');
        if (corpo && dadosObras) corpo.innerHTML = conteudo.obras(dadosObras, { setor: setorObras });
        if (modalId === 'obras') desenharModal();
        return aoFiltrarObras && aoFiltrarObras(setorObras);
      }
      const p = t.closest('[data-pulso]');
      if (p) return aoAbrirSecretaria(p.dataset.pulso);
      const ip = t.closest('[data-ia-perguntar]');
      if (ip) return aoPerguntarIA && aoPerguntarIA(ip.dataset.iaPerguntar);
      // Satisfação só informa: filtrar por bairro é na gaveta Filtros (ou clicando no bairro no mapa).
      if (t.closest('[data-configurar]')) return el.aoConfigurar();
    }
    // Selects das opções (bairro, indicador, comparar) e a nota (salva ao parar de digitar).
    function mudouCampo(e) {
      const alt = e.target.closest('select[data-altura]');
      if (alt) return definirAltura(alt.dataset.alvo, alt.value);
      const c = e.target.closest('select[data-opcao], textarea[data-opcao]');
      if (c) definirOpcao(c.dataset.opcao, c.dataset.campo, c.value);
    }
    let notaTimer = null;
    function digitou(e) {
      const c = e.target.closest('textarea[data-opcao]');
      if (!c) return;
      clearTimeout(notaTimer);
      notaTimer = setTimeout(() => definirOpcao(c.dataset.opcao, c.dataset.campo, c.value), 700);
    }
    el.area.addEventListener('click', clique);
    // Cartões fixados no mapa: ajustes próprios (tamanho, lugar) e, no resto, as mesmas ações do painel.
    if (el.mapa) el.mapa.addEventListener('click', (e) => { if (!cliqueMapa(e)) clique(e); });
    el.area.addEventListener('change', mudouCampo);
    el.area.addEventListener('input', digitou);

    // Teclado na alça: setas movem o widget (o foco acompanha).
    el.area.addEventListener('keydown', (e) => {
      const a = e.target.closest('[data-alca]');
      if (!a) return;
      const id = a.dataset.alca; const i = cfg.ativos.indexOf(id);
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); moverPara(id, i - 1); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); moverPara(id, i + 1); }
      if (e.key === 'Home') { e.preventDefault(); moverPara(id, 0); }
      if (e.key === 'End') { e.preventDefault(); moverPara(id, cfg.ativos.length - 1); }
    });
    // Setas no controle de largura: uma coluna a menos ou a mais (o foco vai para a barrinha nova).
    function teclaLargura(e, raiz) {
      const b = e.target.closest('[data-largura]');
      const passo = b && { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!passo) return;
      e.preventDefault();
      const id = b.dataset.alvo;
      definirLargura(id, largura(id) + passo);
      const n = raiz.querySelector(`[data-largura="${largura(id)}"][data-alvo="${id}"]`);
      if (n) n.focus({ preventScroll: true });
    }
    el.area.addEventListener('keydown', (e) => teclaLargura(e, el.area));

    // ---- mudar o tamanho pelas bordas do cartão (no Personalizar): a direita encaixa de coluna em coluna, a de
    // baixo de linha em linha (duplo clique nela volta à altura automática) ----
    let redimGrade = null;
    const textoRedim = (r) => (r.eixo === 'x' ? `${r.span} de ${colunas} colunas` : `${r.span} ${r.span === 1 ? 'linha' : 'linhas'}`);
    el.area.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('[data-redim], [data-redim-alt]');
      if (!editando || !h || arrasteGrade || redimGrade || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const card = h.closest('.widget[data-widget]');
      if (!card) return;
      e.preventDefault();
      const id = card.dataset.widget;
      const eixo = h.hasAttribute('data-redim') ? 'x' : 'y';
      const rc = card.getBoundingClientRect();
      const span = eixo === 'x' ? naGrade(largura(id)) : (spans[id] || linhasPara(card.offsetHeight));
      redimGrade = { id, card, eixo, ponteiro: e.pointerId, esquerda: rc.left, topo: rc.top, span, inicial: span };
      card.classList.add('w-redim');
      el.area.classList.add(eixo === 'x' ? 'w-com-redim' : 'w-com-redim-alt');
      card.insertAdjacentHTML('beforeend', `<span class="w-larg-selo" aria-hidden="true">${textoRedim(redimGrade)}</span>`);
    });
    el.area.addEventListener('dblclick', (e) => {
      const h = e.target.closest('[data-redim-alt]');
      if (editando && h) definirAltura(h.dataset.redimAlt, null);
    });
    window.addEventListener('pointermove', (e) => {
      const r = redimGrade;
      if (!r || e.pointerId !== r.ponteiro) return;
      e.preventDefault();
      const z = escalaGrade();
      let span;
      if (r.eixo === 'x') {
        const est = getComputedStyle(el.area);
        const col = Number.parseFloat(est.gridTemplateColumns) || 0;
        const gap = Number.parseFloat(est.columnGap) || vao();
        if (!col) return;
        span = Math.max(1, Math.min(colunas, Math.round(((e.clientX - r.esquerda) / z + gap) / (col + gap))));
      } else {
        if (colunas === 1) return; // sem linhas no celular
        span = Math.max(1, Math.min(LINHAS_MAX, Math.round(((e.clientY - r.topo) / z + vao()) / (linhaPx() + vao()))));
      }
      if (span === r.span) return;
      r.span = span;
      comDeslize(() => { r.card.style[r.eixo === 'x' ? 'gridColumn' : 'gridRowEnd'] = `span ${span}`; });
      const selo = r.card.querySelector('.w-larg-selo');
      if (selo) selo.textContent = textoRedim(r);
    }, { passive: false });
    function soltarRedim(e, cancelar) {
      const r = redimGrade;
      if (!r || (e && e.pointerId !== r.ponteiro)) return;
      redimGrade = null;
      el.area.classList.remove('w-com-redim', 'w-com-redim-alt');
      r.card.classList.remove('w-redim');
      const selo = r.card.querySelector('.w-larg-selo');
      if (selo) selo.remove();
      const pendente = pendenteGrade;
      pendenteGrade = null;
      const antes = JSON.stringify([cfg.tamanhos || {}, cfg.alturas || {}]);
      if (!cancelar && r.span !== r.inicial) {
        // Na grade de 4 colunas a largura volta à escala de 6 (a mesma proporção).
        if (r.eixo === 'x') definirLargura(r.id, colunas >= COLUNAS ? r.span : Math.round((r.span * COLUNAS) / colunas));
        else definirAltura(r.id, r.span);
      }
      if (JSON.stringify([cfg.tamanhos || {}, cfg.alturas || {}]) === antes) {
        r.card.style[r.eixo === 'x' ? 'gridColumn' : 'gridRowEnd'] = `span ${r.inicial}`;
        if (pendente) desenharArea(pendente);
      }
    }
    window.addEventListener('pointerup', (e) => soltarRedim(e, false));
    window.addEventListener('pointercancel', (e) => soltarRedim(e, true));

    // Arrastar e soltar no painel (em edição) — e do catálogo da gaveta para o painel.
    function posicaoNoPainel(x, y) {
      const cartoes = [...el.area.querySelectorAll('.widget[data-widget]')].filter((w) => w.dataset.widget !== arrastando);
      // Ponteiro em cima de um cartão: antes dele na metade de cima (cartão largo) ou da esquerda; senão, depois.
      const largura = el.area.getBoundingClientRect().width;
      const sob = cartoes.findIndex((w) => { const r = w.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
      if (sob >= 0) {
        const r = cartoes[sob].getBoundingClientRect();
        const antes = r.width > largura * 0.75 ? y < r.top + Math.min(r.height, 200) / 2 : x < r.left + r.width / 2;
        return antes ? sob : sob + 1;
      }
      let melhor = cartoes.length; let dist = Infinity;
      cartoes.forEach((w, k) => {
        const r = w.getBoundingClientRect();
        const cx = r.left + r.width / 2; const cy = r.top + Math.min(r.height, 160) / 2;
        const dd = Math.hypot(x - cx, y - cy);
        if (dd < dist) { dist = dd; melhor = (x < cx || y < r.top + 40) ? k : k + 1; }
      });
      return melhor;
    }
    // ---- o lugar marcado: um cartão tracejado e preenchido do tamanho do que vai cair ali ----
    // Para o cartão na mão, as classes de tamanho dele (P, M, L, os de linha inteira) e a altura; para o que vem do
    // catálogo, um Médio. Ele entra no meio dos cartões, que abrem espaço (e deslizam até o lugar novo).
    function criarLugar(modelo, altura) {
      const l = document.createElement('div');
      l.setAttribute('aria-hidden', 'true');
      const tamanho = modelo ? modelo.className.split(/\s+/).filter((c) => /^(widget-[\w-]+|tam-[plm])$/.test(c)) : [];
      l.className = ['widget', 'w-lugar', ...tamanho].join(' ');
      // Nas linhas, o lugar estica até o fim das dele; numa coluna só (sem linhas), a altura do que vai cair.
      if (colunas === 1) l.style.height = `${Math.max(96, altura || 180)}px`;
      l.style.gridColumn = modelo && modelo.style.gridColumn ? modelo.style.gridColumn : `span ${naGrade(GC.larguraPadraoWidget ? GC.larguraPadraoWidget('') : 3)}`;
      if (modelo && modelo.style.gridRowEnd) l.style.gridRowEnd = modelo.style.gridRowEnd;
      else if (colunas > 1) l.style.gridRowEnd = `span ${linhasPara(altura || 180)}`;
      return l;
    }
    const cartoesDaGrade = () => [...el.area.querySelectorAll(':scope > .widget[data-widget]')].filter((w) => w.dataset.widget !== arrastando);
    // Os cartões que mudaram de lugar deslizam até o novo (FLIP), também no meio de outro deslize.
    function comDeslize(mudanca) {
      const ws = [...cartoesDaGrade(), ...el.area.querySelectorAll(':scope > .w-novo')];
      const antes = semMovimento() ? null : new Map(ws.map((w) => [w, w.getBoundingClientRect()]));
      mudanca();
      if (!antes) return;
      ws.forEach((w) => {
        const b = antes.get(w); const a = w.getBoundingClientRect();
        const z = GC.escalaDe ? GC.escalaDe(w) : 1;
        const dx = (b.left - a.left) / z; const dy = (b.top - a.top) / z;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        w.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
      });
    }
    // Põe o lugar antes do k-ésimo cartão (ou no fim, antes do "Adicionar widget"). Devolve se mudou.
    function porNoLugar(lugar, k) {
      const ref = cartoesDaGrade()[k] || el.area.querySelector(':scope > .w-novo');
      let prox = lugar.parentNode === el.area ? lugar.nextElementSibling : undefined;
      while (prox && prox.classList.contains('w-na-mao')) prox = prox.nextElementSibling;
      if (prox !== undefined && prox === (ref || null)) return false;
      comDeslize(() => el.area.insertBefore(lugar, ref || null));
      return true;
    }
    // O primeiro cartão depois do lugar: é antes dele que o widget fica na lista.
    function cartaoDepois(lugar) {
      let n = lugar.nextElementSibling;
      while (n && (n.classList.contains('w-na-mao') || !n.matches('.widget[data-widget]'))) n = n.nextElementSibling;
      return n;
    }

    // ---- arrastar um cartão da grade (pela alça ou pelo título, no Personalizar; mouse, caneta e toque) ----
    // O cartão sai do lugar e segue o ponteiro, um pouco inclinado e com sombra; onde ele vai cair aparece o lugar
    // marcado. Soltar pousa o cartão ali; Esc (ou o toque cancelado) devolve ao lugar de antes.
    let arrasteGrade = null;
    const escalaGrade = () => (GC.escalaDe ? GC.escalaDe(el.area) : 1);
    el.area.addEventListener('pointerdown', (e) => {
      if (!editando || arrasteGrade || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const p = e.target.closest('[data-alca], .widget[data-widget] > header h3');
      const card = p && p.closest('.widget[data-widget]');
      if (!card || card.parentNode !== el.area) return;
      if (!p.matches('[data-alca]')) e.preventDefault(); // pelo título: sem selecionar texto
      const r = card.getBoundingClientRect();
      arrasteGrade = { id: card.dataset.widget, card, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, ativo: false, ponteiro: e.pointerId, trava: 0 };
    });
    function moverCartaoGrade() {
      const a = arrasteGrade;
      const ra = el.area.getBoundingClientRect(); const z = escalaGrade();
      a.card.style.transform = `translate(${(a.x - a.dx - ra.left) / z}px, ${(a.y - a.dy - ra.top) / z}px)`;
    }
    function comecarGrade() {
      const a = arrasteGrade;
      const z = escalaGrade();
      a.ativo = true;
      arrastando = a.id;
      a.lugar = criarLugar(a.card, a.h / z);
      el.area.insertBefore(a.lugar, a.card);
      a.card.style.width = `${a.w / z}px`;
      a.card.classList.add('w-na-mao');
      el.area.classList.add('w-com-mao');
      moverCartaoGrade();
      a.quadro = requestAnimationFrame(rolarNaBorda);
    }
    function mirarGrade() {
      const a = arrasteGrade;
      if (!a || !a.ativo || performance.now() < a.trava) return;
      // Em cima do próprio lugar, ou longe da grade: fica onde está (sem o lugar pular para lá e para cá).
      const rl = a.lugar.getBoundingClientRect();
      if (a.x >= rl.left && a.x <= rl.right && a.y >= rl.top && a.y <= rl.bottom) return;
      const ra = el.area.getBoundingClientRect();
      if (a.x < ra.left - 80 || a.x > ra.right + 80 || a.y < ra.top - 80 || a.y > ra.bottom + 80) return;
      if (porNoLugar(a.lugar, posicaoNoPainel(a.x, a.y))) a.trava = performance.now() + 200;
    }
    // Perto da borda de cima ou de baixo, a tela rola sozinha (o Início é comprido).
    function rolagemDaGrade() {
      for (let n = el.area.parentElement; n && n !== document.body; n = n.parentElement) {
        const s = getComputedStyle(n).overflowY;
        if ((s === 'auto' || s === 'scroll') && n.scrollHeight > n.clientHeight + 2) return n;
      }
      return document.scrollingElement || document.documentElement;
    }
    function rolarNaBorda() {
      const a = arrasteGrade;
      if (!a || !a.ativo) return;
      const alvo = a.rolar || (a.rolar = rolagemDaGrade());
      const r = alvo === document.scrollingElement || alvo === document.documentElement ? { top: 0, bottom: window.innerHeight } : alvo.getBoundingClientRect();
      const borda = 80;
      let v = 0;
      if (a.y < r.top + borda) v = -Math.ceil((r.top + borda - a.y) / 5);
      else if (a.y > r.bottom - borda) v = Math.ceil((a.y - (r.bottom - borda)) / 5);
      if (v) {
        const antes = alvo.scrollTop;
        alvo.scrollTop += v;
        if (alvo.scrollTop !== antes) { moverCartaoGrade(); mirarGrade(); }
      }
      a.quadro = requestAnimationFrame(rolarNaBorda);
    }
    function seguirGrade(e) {
      const a = arrasteGrade;
      if (!a || e.pointerId !== a.ponteiro) return;
      a.x = e.clientX; a.y = e.clientY;
      if (!a.ativo) {
        if (Math.hypot(a.x - a.x0, a.y - a.y0) < 6) return;
        comecarGrade();
      }
      e.preventDefault();
      moverCartaoGrade();
      mirarGrade();
    }
    function soltarGrade(e, cancelar) {
      const a = arrasteGrade;
      if (!a || (e && e.pointerId !== a.ponteiro)) return;
      arrasteGrade = null;
      arrastando = null;
      const pendente = pendenteGrade;
      pendenteGrade = null;
      if (!a.ativo) { if (pendente) desenharArea(pendente); return; }
      cancelAnimationFrame(a.quadro);
      const voo = a.card.getBoundingClientRect();
      const prox = cartaoDepois(a.lugar);
      // Cancelado, o cartão volta para onde estava (ele nunca saiu dali na lista da página).
      if (!cancelar) a.lugar.replaceWith(a.card); else a.lugar.remove();
      a.card.classList.remove('w-na-mao');
      a.card.style.transform = ''; a.card.style.width = '';
      el.area.classList.remove('w-com-mao');
      const resto = cfg.ativos.filter((x) => x !== a.id);
      const k = prox ? resto.indexOf(prox.dataset.widget) : resto.length;
      const antesOrdem = cfg.ativos.join();
      if (!cancelar) moverPara(a.id, k);
      if (cfg.ativos.join() === antesOrdem && pendente) desenharArea(pendente);
      // Pousa: do lugar onde estava no ar até o lugar dele na grade (o cartão pode ter sido redesenhado).
      const pousado = el.area.querySelector(`:scope > .widget[data-widget="${a.id}"]`);
      if (pousado && !semMovimento()) {
        const r = pousado.getBoundingClientRect(); const z = escalaGrade();
        pousado.animate([
          { transform: `translate(${(voo.left - r.left) / z}px, ${(voo.top - r.top) / z}px) rotate(2deg) scale(1.02)`, boxShadow: '0 24px 48px -16px rgba(20, 22, 28, 0.35)' },
          { transform: 'none' },
        ], { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
      }
      if (pousado && !cancelar) {
        const al = pousado.querySelector('[data-alca]');
        if (al && document.activeElement && document.activeElement.closest && document.activeElement.closest('.widgets') === el.area) al.focus({ preventScroll: true });
      }
    }
    window.addEventListener('pointermove', seguirGrade, { passive: false });
    window.addEventListener('pointerup', (e) => soltarGrade(e, false));
    window.addEventListener('pointercancel', (e) => soltarGrade(e, true));
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && arrasteGrade && arrasteGrade.ativo) { e.stopPropagation(); e.preventDefault(); soltarGrade(null, true); } }, true);

    // ---- do catálogo da gaveta para a grade (arrastar e soltar do navegador): o mesmo lugar marcado ----
    let lugarNovo = null;
    const tirarLugarNovo = () => { if (lugarNovo) { comDeslize(() => lugarNovo.remove()); lugarNovo = null; } };
    el.area.addEventListener('dragover', (e) => {
      const tipos = [...(e.dataTransfer.types || [])];
      if (!tipos.includes('text/x-widget-novo')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!lugarNovo) lugarNovo = criarLugar(null, 180);
      const rl = lugarNovo.parentNode ? lugarNovo.getBoundingClientRect() : null;
      if (rl && e.clientX >= rl.left && e.clientX <= rl.right && e.clientY >= rl.top && e.clientY <= rl.bottom) return;
      porNoLugar(lugarNovo, posicaoNoPainel(e.clientX, e.clientY));
    });
    el.area.addEventListener('dragleave', (e) => { if (!el.area.contains(e.relatedTarget)) tirarLugarNovo(); });
    el.area.addEventListener('drop', (e) => {
      const novo = e.dataTransfer.getData('text/x-widget-novo');
      if (!novo) return;
      e.preventDefault();
      // A posição é entre os cartões à vista; na lista inteira ficam também os que não aparecem aqui (os do Início
      // na gaveta do modo Mapa): o lugar real é o do cartão que estava depois do lugar marcado.
      const prox = lugarNovo && lugarNovo.parentNode ? cartaoDepois(lugarNovo) : null;
      if (lugarNovo) { lugarNovo.remove(); lugarNovo = null; }
      adicionar(novo, prox ? cfg.ativos.indexOf(prox.dataset.widget) : cfg.ativos.length);
    });
    document.addEventListener('dragend', tirarLugarNovo);

    // ---- gaveta Widgets: "No painel" (ordem, tamanho, opções) e o catálogo "Disponíveis" ----
    // Lugar e "recolhida" da gaveta Widgets (por cima da grade, arrastável): só neste navegador.
    const CHAVE_GAVETA = 'gc.gavetaWidgets';
    const posGaveta = (() => { try { return JSON.parse(localStorage.getItem(CHAVE_GAVETA)) || {}; } catch (e) { return {}; } })();
    const guardarPosGaveta = () => { try { localStorage.setItem(CHAVE_GAVETA, JSON.stringify(posGaveta)); } catch (e) { /* sem armazenamento */ } };
    let busca = '';
    let categoriaFiltro = null;
    const opcoesAbertas = new Set();
    const previas = new Set();
    let confirmarExcluir = null;
    let ultimoHtmlGaveta = '';
    // Duas abas: "No painel" (ordem, tamanho, opções) e "Adicionar" (sugestões, Maia e catálogo).
    let abaGaveta = 'painel';
    // Adicionados nesta abertura da gaveta: ficam no catálogo com "✓ No painel" em vez de sumir.
    const recentes = new Set();
    const sem = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const casa = (id) => !busca || sem(`${widget(id).nome} ${widget(id).descricao} ${categoria(id).nome}`).includes(sem(busca));

    function opcoesHtml(id) {
      const op = (cfg.opcoes || {})[id] || {};
      if (id === 'pulsos') {
        const marcados = cfg.pulsos || GC.data.areas.map((a) => a.id);
        return `<fieldset class="w-sub"><legend>Secretarias no pulso</legend>${GC.data.areas.map((a) => `<label><input type="checkbox" data-pulso-area="${a.id}"${marcados.includes(a.id) ? ' checked' : ''}> ${a.secretaria.emoji} ${esc(a.nome)}</label>`).join('')}</fieldset>`;
      }
      const sel = (campo, lista, atual, rotulo) => `<label class="w-sub-campo">${rotulo}<select data-opcao="${id}" data-campo="${campo}"><option value="">Automático</option>${lista.map((x) => `<option value="${esc(x.id)}"${x.id === atual ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>`;
      const bairros = GC.data.bairros.map((b) => ({ id: b.id, nome: b.nome }));
      if (id === 'bairro_foco') return `<div class="w-sub">${sel('bairro', bairros, op.bairro, 'Bairro')}</div>`;
      if (id === 'comparativo') return `<div class="w-sub">${sel('a', bairros, op.a, 'Bairro A')}${sel('b', bairros, op.b, 'Bairro B')}</div>`;
      if (id === 'kpi') return `<div class="w-sub">${sel('ind', (GC.CATALOGO_INDICADORES || []).map((i) => ({ id: i.id, nome: `${i.id} · ${i.nome}` })), op.ind, 'Indicador')}</div>`;
      if (id === 'resumo') return `<div class="w-sub"><label class="w-sub-campo">Período<select data-opcao="resumo" data-campo="periodo"><option value="dia">Hoje</option><option value="semana"${op.periodo === 'semana' ? ' selected' : ''}>Semana</option></select></label></div>`;
      if (id === 'nota') return '<p class="w-sub w-sub-dica">O texto da nota é escrito direto no cartão.</p>';
      return '';
    }

    // Widget com versão pública (GC.conteudoPublico, embed.html): atalho para o código do site da Prefeitura.
    // A janela fica em js/embed/dialogo.js; quem pode, em GC.podeIncorporarWidgets (js/perfil.js).
    const podeSite = () => !!(GC.abrirIncorporar && GC.podeIncorporarWidgets && GC.podeIncorporarWidgets());
    const botaoSite = (id) => (podeSite() && GC.conteudoPublico && GC.conteudoPublico[id]
      ? `<button type="button" class="icone" data-incorporar="${id}" title="Colocar no site da Prefeitura" aria-label="Colocar ${esc(widget(id).nome)} no site da Prefeitura">${GC.icone ? GC.icone('code') : 'Site'}</button>` : '');

    function itemNoPainel(id, i) {
      const temOpcoes = !!widget(id).opcoes;
      const aberto = opcoesAbertas.has(id);
      const ia = widget(id).ia;
      const w = ia && widgetsIA ? widgetsIA.buscar(id) : null;
      const nome = esc(widget(id).nome);
      const ic = (n) => (GC.icone ? GC.icone(n) : '');
      const fixado = estaFixado(id);
      const temSite = podeSite() && GC.conteudoPublico && GC.conteudoPublico[id];
      // Uma linha: alça, nome, tamanho e "Mais". O resto (mover, fixar, site, opções, tirar) abre por baixo,
      // com nome escrito em cada botão (antes eram seis ícones soltos).
      return `<li class="w-item ligado${aberto ? ' aberto' : ''}" data-item="${id}" draggable="true">
        <button type="button" class="w-alca" data-alca-lista="${id}" aria-label="Mover ${nome} (posição ${i + 1} de ${cfg.ativos.length}). Setas para mover." title="Arraste para mudar a ordem">${GC.icone ? GC.icone('grip-vertical') : '⋮⋮'}</button>
        ${ladrilho(id)}
        <span class="w-item-txt"><b>${nome}${fixado ? ` <span class="w-selo-mapa" title="Fixado no mapa">${ic('pinned')}<span class="sr-only">fixado no mapa</span></span>` : ''}</b><small title="${esc(widget(id).descricao)}">${ia && w ? `“${esc(w.pergunta || widget(id).nome)}”` : esc(widget(id).descricao)}</small></span>
        ${controleLargura(id)}
        <button type="button" class="icone w-mais-acoes${aberto ? ' ativo' : ''}" data-opcoes="${id}" aria-expanded="${aberto}" title="Mais ações" aria-label="Mais ações de ${nome}">${ic('dots')}</button>
        ${aberto ? `<div class="w-item-opcoes">
          <div class="w-acoes-rot">
            <button type="button" class="btn-sec" data-subir="${id}"${i === 0 ? ' disabled' : ''}>${ic('arrow-up')} Subir</button>
            <button type="button" class="btn-sec" data-descer="${id}"${i === cfg.ativos.length - 1 ? ' disabled' : ''}>${ic('arrow-down')} Descer</button>
            <button type="button" class="btn-sec${fixado ? ' ativo' : ''}" data-fixar="${id}" aria-pressed="${fixado}">${ic(fixado ? 'pinned-off' : 'pin')} ${fixado ? 'Tirar do mapa' : 'Fixar no mapa'}</button>
            ${temSite ? `<button type="button" class="btn-sec" data-incorporar="${id}">${ic('code')} No site da Prefeitura</button>` : ''}
            <button type="button" class="btn-sec w-perigo" data-remover="${id}">${ic('eye-off')} Tirar do painel</button>
          </div>
          <div class="w-sub w-sub-altura">${controleAltura(id)}</div>
          ${temOpcoes ? opcoesHtml(id) : ''}
        </div>` : ''}
      </li>`;
    }

    // "Adicionar", ou "✓ No painel" logo depois de adicionar (clicar de novo tira).
    function botaoAdicionar(id) {
      const nome = esc(widget(id).nome);
      if (cfg.ativos.includes(id)) {
        return `<button type="button" class="btn-sec w-add w-no-painel" data-remover="${id}" aria-pressed="true" title="Tirar do painel" aria-label="${nome} está no painel. Tirar do painel">${GC.icone ? GC.icone('check') : '✓'} No painel</button>`;
      }
      return `<button type="button" class="btn-sec w-add" data-ligar-btn="${id}" aria-label="Adicionar ${nome} ao painel">${GC.icone ? GC.icone('plus') : '+'} Adicionar</button>`;
    }

    function itemCatalogo(id) {
      const ia = widget(id).ia;
      const w = ia && widgetsIA ? widgetsIA.buscar(id) : null;
      const quando = w && w.criadoEm ? new Date(w.criadoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '';
      const confirmando = confirmarExcluir === id;
      return `<li class="w-item" data-item="${id}" draggable="true" data-catalogo="${id}">
        ${ladrilho(id)}
        <span class="w-item-txt"><b>${esc(widget(id).nome)}</b><small title="${esc(widget(id).descricao)}">${ia && w ? `“${esc(w.pergunta || '')}”${quando ? ` · criado em ${quando}` : ''}` : esc(widget(id).descricao)}</small></span>
        <span class="w-item-acoes">
          ${botaoSite(id)}
          <button type="button" class="icone${previas.has(id) ? ' ativo' : ''}" data-previa="${id}" aria-expanded="${previas.has(id)}" title="Prévia com os dados de agora" aria-label="Prévia de ${esc(widget(id).nome)}">${GC.icone ? GC.icone('eye') : '👁'}</button>
          ${ia ? `<button type="button" class="icone${confirmando ? ' perigo' : ''}" data-excluir-ia="${id}" title="${confirmando ? 'Clique de novo para excluir' : 'Excluir este widget da Maia'}" aria-label="${confirmando ? 'Confirmar exclusão de' : 'Excluir'} ${esc(widget(id).nome)}">${confirmando ? 'Excluir?' : (GC.icone ? GC.icone('trash') : '🗑')}</button>` : ''}
          ${botaoAdicionar(id)}
        </span>
        ${previas.has(id) ? `<div class="w-previa" aria-hidden="true"><div class="widget widget-${id} w-no-previa"><div class="w-corpo" data-previa-corpo="${id}"></div></div></div>` : ''}
      </li>`;
    }

    // Widget da Maia: pergunta de origem, data, se está no painel, e excluir com confirmação.
    function itemIA(id) {
      const w = widgetsIA ? widgetsIA.buscar(id) : null;
      const quando = w && w.criadoEm ? new Date(w.criadoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
      const ligado = cfg.ativos.includes(id);
      const confirmando = confirmarExcluir === id;
      return `<li class="w-item w-item-ia" data-item-ia="${id}">
        ${ladrilho(id)}
        <span class="w-item-txt"><b>${esc(widget(id).nome)}</b><small title="${esc(w ? w.pergunta : '')}">“${esc(w ? w.pergunta : widget(id).nome)}”</small>
          <em class="w-pos">${quando ? `criado em ${quando}` : 'da Maia'} · ${ligado ? `no painel (${cfg.ativos.indexOf(id) + 1}º)` : 'fora do painel'}</em></span>
        <span class="w-item-acoes">
          <button type="button" class="icone" data-ia-perguntar-gaveta="${id}" title="Refazer a pergunta à Maia" aria-label="Perguntar de novo: ${esc(w ? w.pergunta : '')}">${GC.icone ? GC.icone('message-circle') : '💬'}</button>
          <button type="button" class="icone${confirmando ? ' perigo' : ''}" data-excluir-ia="${id}" title="${confirmando ? 'Clique de novo para excluir' : 'Excluir este widget da Maia'}" aria-label="${confirmando ? 'Confirmar exclusão de' : 'Excluir'} ${esc(widget(id).nome)}">${confirmando ? 'Excluir?' : (GC.icone ? GC.icone('trash') : '🗑')}</button>
          ${ligado ? `<button type="button" class="btn-sec w-add" data-remover="${id}">${GC.icone ? GC.icone('eye-off') : ''} Tirar do painel</button>`
            : `<button type="button" class="btn-sec w-add" data-ligar-btn="${id}">${GC.icone ? GC.icone('plus') : '+'} Adicionar</button>`}
        </span>
      </li>`;
    }

    function desenharGaveta() {
      const d = ultimoDados || {};
      // Os da Maia têm seção própria (pergunta de origem e data), fora do catálogo "Disponíveis".
      const doCopiloto = GC.WIDGETS.filter((w) => w.ia).map((w) => w.id);
      // Na aba Adicionar, os recém-adicionados continuam no lugar (com "✓ No painel").
      const disponiveis = GC.WIDGETS.map((w) => w.id).filter((id) => (!cfg.ativos.includes(id) || recentes.has(id)) && !widget(id).ia);
      const todos = GC.WIDGETS.map((w) => w.id);
      const cats = (GC.CATEGORIAS_WIDGET || []).filter((c) => todos.some((id) => categoria(id).id === c.id));
      if (categoriaFiltro && !cats.some((c) => c.id === categoriaFiltro)) categoriaFiltro = null;
      // A categoria vale só para a aba Adicionar (é onde se procura); a busca vale para as duas.
      const cat = abaGaveta === 'adicionar' ? categoriaFiltro : null;
      const passa = (id) => casa(id) && (!cat || categoria(id).id === cat);
      const filtrados = disponiveis.filter(passa);
      const noPainel = cfg.ativos.filter((id) => casa(id));
      const iaVisiveis = doCopiloto.filter(passa);
      const nomeFiltro = cat ? (cats.find((c) => c.id === cat) || {}).nome : '';
      const ic = (n, c) => (GC.icone ? GC.icone(n, c) : '');
      let sugestoes = [];
      try {
        sugestoes = GC.sugerirWidgets ? GC.sugerirWidgets({
          ativos: cfg.ativos.filter((id) => !recentes.has(id)), risco: d.risco, gabinetes: typeof d.gabinetes === 'function' ? d.gabinetes() : [],
          indicadores: typeof d.indicadores === 'function' ? d.indicadores() : [], atencao: typeof d.atencao === 'function' ? d.atencao() : [],
          contratos: GC.gestao ? GC.gestao.contratos(d.agora) : null,
        }).filter((s) => GC.WIDGETS.some((w) => w.id === s.id)) : [];
      } catch (e) { sugestoes = []; }
      const vista = infoVista ? infoVista() : null;
      const alterada = !!(vista && vista.alterada);
      const grupos = (GC.CATEGORIAS_WIDGET || []).map((c) => {
        const ids = filtrados.filter((id) => categoria(id).id === c.id);
        return ids.length ? `<li class="w-grupo"><h4>${ic(c.icone)} ${esc(c.nome)} <small>${ids.length}</small></h4><ul class="w-lista">${ids.map(itemCatalogo).join('')}</ul></li>` : '';
      }).join('');
      const nDisp = GC.WIDGETS.filter((w) => !cfg.ativos.includes(w.id) && !w.ia).length;
      // Buscando na aba Adicionar um widget que já está no painel: um atalho para a outra aba.
      const jaNoPainel = abaGaveta === 'adicionar' && busca ? cfg.ativos.filter((id) => casa(id) && !recentes.has(id)).length : 0;
      const aba = (id, rot, n) => `<button type="button" role="tab" class="w-aba${abaGaveta === id ? ' ativo' : ''}" data-aba-gaveta="${id}" aria-selected="${abaGaveta === id}" aria-controls="w-aba-corpo"${abaGaveta === id ? '' : ' tabindex="-1"'}>${rot} <small>${n}</small></button>`;
      const site = podeSite() ? `<section class="w-site w-site-pe"><span>${ic('world-www')}<b>No site da Prefeitura</b><small>${Object.keys(GC.conteudoPublico || {}).length} widgets têm versão para o cidadão, com código para colar.</small></span>
            <button type="button" class="btn-sec" data-incorporar="">${ic('code')} Configurar e copiar código</button></section>` : '';
      const corpoPainel = `
          <section class="w-secao">
            ${noPainel.length ? `<p class="w-dica">Arraste pela alça ou use as setas do teclado para mudar a ordem.</p><ul class="w-lista w-lista-painel" data-lista-painel>${noPainel.map((id) => itemNoPainel(id, cfg.ativos.indexOf(id))).join('')}</ul>`
              : `<p class="w-vazio-lista">${!cfg.ativos.length ? 'O painel está vazio.' : 'Nenhum widget do painel com esse nome.'} <button type="button" class="w-link-btn" data-aba-gaveta="adicionar">Adicionar widgets</button></p>`}
          </section>
          ${site}`;
      const corpoAdicionar = `
          ${jaNoPainel ? `<p class="w-dica">${jaNoPainel === 1 ? '1 widget com esse nome já está' : `${jaNoPainel} widgets com esse nome já estão`} no painel. <button type="button" class="w-link-btn" data-aba-gaveta="painel">Ver no painel</button></p>` : ''}
          ${sugestoes.length && !busca && !cat ? `<section class="w-sugestoes"><h3>${ic('sparkles', 'ic-ia')} Sugerido agora</h3><ul>${sugestoes.map((s) => `<li>${ladrilho(s.id)}<span><b>${esc(widget(s.id).nome)}</b><small>${esc(s.motivo)}</small></span>${botaoAdicionar(s.id)}</li>`).join('')}</ul></section>` : ''}
          ${cat && !iaVisiveis.length ? '' : `<section class="w-secao w-secao-ia">
            <h3>${ic('sparkles', 'ic-ia')} Criados pela Maia <small>${doCopiloto.length}</small></h3>
            ${iaVisiveis.length ? `<ul class="w-lista">${iaVisiveis.map(itemIA).join('')}</ul>`
              : `<p class="w-vazio-lista">${doCopiloto.length ? 'Nenhum widget da Maia com esse nome.' : 'Pergunte à Maia e use “Fixar como widget” num gráfico da resposta: ele aparece aqui, com a pergunta e a data.'}</p>`}
          </section>`}
          ${cat === 'ia' ? '' : `<section class="w-secao">
            <h3>Disponíveis <small>${nDisp}</small></h3>
            ${filtrados.length ? `<ul class="w-grupos">${grupos}</ul>` : `<p class="w-vazio-lista">${cat && !busca ? `Todos os widgets de ${esc(nomeFiltro)} já estão no painel.` : 'Nenhum widget encontrado.'}</p>`}
          </section>`}`;
      const html = `
        <header class="gaveta-cab w-gaveta-cab" data-mover-gaveta title="Arraste para mover">
          <span class="w-gaveta-pega" aria-hidden="true">${ic('grip-horizontal')}</span>
          <div><h2>${ic('layout-dashboard')} Widgets</h2><p>O que aparece ${el.area.closest('[data-painel-slot]') ? 'no Início' : 'no painel de Indicadores'}, em que ordem e em que tamanho.</p></div>
          <button type="button" class="gaveta-x" data-recolher-gaveta aria-expanded="${!posGaveta.recolhida}" aria-label="${posGaveta.recolhida ? 'Abrir a gaveta Widgets' : 'Recolher a gaveta Widgets'}">${ic(posGaveta.recolhida ? 'chevron-up' : 'chevron-down')}</button>
          <button type="button" class="gaveta-x" data-fechar aria-label="Fechar">${GC.icone ? GC.icone('x') : '✕'}</button>
        </header>
        <div class="w-abas" role="tablist" aria-label="Widgets">${aba('painel', 'No painel', cfg.ativos.length)}${aba('adicionar', 'Adicionar', nDisp)}</div>
        <div class="w-busca">
          <label class="w-busca-campo">${ic('search')}<input type="search" data-busca-widget placeholder="${abaGaveta === 'painel' ? 'Buscar no painel…' : 'Buscar widget…'}" value="${esc(busca)}" aria-label="Buscar widget"></label>
          ${abaGaveta === 'adicionar' ? `<label class="w-cat-campo">${ic('filter')}<span class="sr-only">Categoria</span><select data-cat-sel aria-label="Categoria">
            <option value="">Todas as categorias</option>
            ${cats.map((c) => `<option value="${c.id}"${categoriaFiltro === c.id ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}
          </select></label>` : ''}
        </div>
        <div class="gaveta-corpo" id="w-aba-corpo" role="tabpanel">
          ${abaGaveta === 'painel' ? corpoPainel : corpoAdicionar}
        </div>
        <footer class="gaveta-pe">
          <div class="w-pe-txt">${alterada ? `<small class="w-alterada">${ic('point-filled', 'ic-alerta')} Alterações não salvas em <b>${esc(vista.nome)}</b></small>` : `<small>Visualização em uso: <b>${esc(vista ? vista.nome : '')}</b></small>`}
            <button type="button" class="w-link-btn" data-restaurar>Restaurar padrão</button></div>
          <button type="button" class="btn-sec${alterada ? ' principal' : ''}" data-salvar-vista>${ic('device-floppy')} Salvar visualização</button>
        </footer>`;
      if (html === ultimoHtmlGaveta) return;
      ultimoHtmlGaveta = html;
      const corpo = el.gaveta.querySelector('.gaveta-corpo');
      // Trocou de aba: começa do topo; senão, mantém a rolagem.
      const rolagem = corpo && abaDesenhada === abaGaveta ? corpo.scrollTop : 0;
      abaDesenhada = abaGaveta;
      const a = document.activeElement;
      const naBusca = a && a.hasAttribute && a.hasAttribute('data-busca-widget');
      const pos = naBusca ? a.selectionStart : null;
      const focoSel = !naBusca && a && el.gaveta.contains(a) ? ['data-ligar-btn', 'data-subir', 'data-descer', 'data-remover', 'data-opcoes', 'data-previa', 'data-largura', 'data-altura', 'data-cat-sel', 'data-aba-gaveta', 'data-alca-lista', 'data-excluir-ia', 'data-incorporar', 'data-fixar'].find((k) => a.hasAttribute(k)) : null;
      const focoVal = focoSel ? a.getAttribute(focoSel) : null;
      const focoAlvo = focoSel === 'data-largura' || focoSel === 'data-altura' ? a.dataset.alvo : null;
      el.gaveta.innerHTML = html;
      const corpoNovo = el.gaveta.querySelector('.gaveta-corpo');
      if (corpoNovo) corpoNovo.scrollTop = rolagem;
      el.gaveta.querySelectorAll('[data-previa-corpo]').forEach((c) => { if (ultimoDados) preencher(c, c.dataset.previaCorpo, ultimoDados); });
      if (naBusca) { const i = el.gaveta.querySelector('[data-busca-widget]'); i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { /* ok */ } }
      if (focoSel) {
        let n = el.gaveta.querySelector(`[${focoSel}="${CSS.escape(focoVal)}"]${focoAlvo ? `[data-alvo="${focoAlvo}"]` : ''}`);
        // Adicionou: o foco vai para o item no painel.
        if (!n && focoSel === 'data-ligar-btn') n = el.gaveta.querySelector(`[data-remover="${CSS.escape(focoVal)}"]`) || el.gaveta.querySelector(`[data-alca-lista="${CSS.escape(focoVal)}"]`);
        // Tirou pelo "✓ No painel": o foco volta ao "Adicionar" do mesmo item.
        if (!n && focoSel === 'data-remover') n = el.gaveta.querySelector(`[data-ligar-btn="${CSS.escape(focoVal)}"]`);
        if (n) n.focus({ preventScroll: true });
      }
    }

    let abaDesenhada = null;
    function trocarAba(aba) {
      if (aba === abaGaveta) return;
      abaGaveta = aba;
      recentes.clear();
      desenharGaveta();
    }
    // Gaveta fechada: os recém-adicionados saem do catálogo na próxima abertura.
    // (As gavetas da direita dividem uma raiz; a aberta é a do data-aberta dela.)
    const raizGavetas = el.gaveta.parentElement;
    const gavetaAberta = () => !!raizGavetas && !raizGavetas.hidden && raizGavetas.dataset.aberta === el.gaveta.dataset.gaveta;
    if (raizGavetas) {
      new MutationObserver(() => {
        aplicarPosGaveta();
        if (!gavetaAberta() && recentes.size) { recentes.clear(); desenharGaveta(); }
      }).observe(raizGavetas, { attributes: true, attributeFilter: ['data-aberta', 'hidden'] });
    }

    // ---- a gaveta Widgets fica por cima da grade (não a encolhe): arrasta-se pelo cabeçalho e recolhe-se ----
    // Lugar e "recolhida" valem só neste navegador (gc.gavetaWidgets). No celular ela não se arrasta.
    function aplicarPosGaveta() {
      if (!raizGavetas) return;
      const nossa = raizGavetas.dataset.aberta === el.gaveta.dataset.gaveta;
      raizGavetas.classList.toggle('w-recolhida', nossa && !!posGaveta.recolhida);
      if (nossa && !estreito() && (posGaveta.x || posGaveta.y)) {
        raizGavetas.style.setProperty('--wg-x', `${posGaveta.x || 0}px`);
        raizGavetas.style.setProperty('--wg-y', `${posGaveta.y || 0}px`);
        prenderGaveta();
      } else {
        raizGavetas.style.removeProperty('--wg-x');
        raizGavetas.style.removeProperty('--wg-y');
      }
    }
    // Não deixa a gaveta sair da tela (o cabeçalho sempre à mão; aberta, o pé também).
    function limitesGaveta() {
      const z = GC.escalaTela ? GC.escalaTela() : 1;
      const r = raizGavetas.getBoundingClientRect();
      const x0 = (posGaveta.x || 0) * z; const y0 = (posGaveta.y || 0) * z;
      const base = { left: r.left - x0, right: r.right - x0, top: r.top - y0, bottom: r.bottom - y0 };
      const m = 8;
      return {
        minX: (m - base.left) / z, maxX: (window.innerWidth - m - base.right) / z,
        minY: (m - base.top) / z, maxY: (window.innerHeight - m - base.bottom) / z,
      };
    }
    function prenderGaveta() {
      const l = limitesGaveta();
      const x = Math.max(l.minX, Math.min(l.maxX, posGaveta.x || 0));
      const y = Math.max(l.minY, Math.min(l.maxY, posGaveta.y || 0));
      if (x !== (posGaveta.x || 0) || y !== (posGaveta.y || 0)) {
        posGaveta.x = Math.round(x); posGaveta.y = Math.round(y);
        raizGavetas.style.setProperty('--wg-x', `${posGaveta.x}px`);
        raizGavetas.style.setProperty('--wg-y', `${posGaveta.y}px`);
      }
    }
    function recolherGaveta(sim) {
      posGaveta.recolhida = sim;
      guardarPosGaveta();
      ultimoHtmlGaveta = '';
      desenharGaveta();
      aplicarPosGaveta();
      const b = el.gaveta.querySelector('[data-recolher-gaveta]');
      if (b) b.focus({ preventScroll: true });
    }
    let moverGaveta = null;
    el.gaveta.addEventListener('pointerdown', (e) => {
      const cab = e.target.closest('[data-mover-gaveta]');
      if (!cab || e.target.closest('button, a, input, select') || estreito() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      moverGaveta = { ponteiro: e.pointerId, x0: e.clientX, y0: e.clientY, px: posGaveta.x || 0, py: posGaveta.y || 0, lim: limitesGaveta() };
      raizGavetas.classList.add('w-movendo');
    });
    window.addEventListener('pointermove', (e) => {
      const m = moverGaveta;
      if (!m || e.pointerId !== m.ponteiro) return;
      const z = GC.escalaTela ? GC.escalaTela() : 1;
      posGaveta.x = Math.round(Math.max(m.lim.minX, Math.min(m.lim.maxX, m.px + (e.clientX - m.x0) / z)));
      posGaveta.y = Math.round(Math.max(m.lim.minY, Math.min(m.lim.maxY, m.py + (e.clientY - m.y0) / z)));
      raizGavetas.style.setProperty('--wg-x', `${posGaveta.x}px`);
      raizGavetas.style.setProperty('--wg-y', `${posGaveta.y}px`);
    });
    const soltarGaveta = (e) => {
      if (!moverGaveta || e.pointerId !== moverGaveta.ponteiro) return;
      moverGaveta = null;
      raizGavetas.classList.remove('w-movendo');
      guardarPosGaveta();
    };
    window.addEventListener('pointerup', soltarGaveta);
    window.addEventListener('pointercancel', soltarGaveta);
    // Duplo clique no cabeçalho: volta ao lugar de sempre, à direita.
    el.gaveta.addEventListener('dblclick', (e) => {
      if (!e.target.closest('[data-mover-gaveta]') || e.target.closest('button')) return;
      posGaveta.x = 0; posGaveta.y = 0;
      guardarPosGaveta();
      aplicarPosGaveta();
    });
    window.addEventListener('resize', () => { if (gavetaAberta()) aplicarPosGaveta(); });

    function mover(id, passo) {
      const i = cfg.ativos.indexOf(id);
      if (i < 0) return;
      moverPara(id, i + passo);
    }

    el.gaveta.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-fechar]')) return aoFechar();
      if (t.closest('[data-recolher-gaveta]')) return recolherGaveta(!posGaveta.recolhida);
      if (t.closest('[data-salvar-vista]')) return aoSalvarVista();
      if (t.closest('[data-restaurar]')) {
        const antes = { ativos: cfg.ativos.slice(), pulsos: cfg.pulsos, tamanhos: cfg.tamanhos, alturas: cfg.alturas, opcoes: cfg.opcoes };
        if (aoRestaurar) aoRestaurar();
        return mostrarToast('Painel restaurado para o padrão da visualização.', () => mudar(antes));
      }
      if (t.closest('[data-editar-painel]')) { aoFechar(); return alternarEdicao(true); }
      const site = t.closest('[data-incorporar]');
      if (site) return GC.abrirIncorporar(site.dataset.incorporar || null);
      const cat = t.closest('[data-cat]');
      if (cat) { categoriaFiltro = cat.dataset.cat || null; return desenharGaveta(); }
      const ab = t.closest('[data-aba-gaveta]');
      if (ab) { trocarAba(ab.dataset.abaGaveta); const n = el.gaveta.querySelector(`.w-aba[data-aba-gaveta="${abaGaveta}"]`); if (n) n.focus({ preventScroll: true }); return; }
      const s = t.closest('[data-subir]');
      if (s) return mover(s.dataset.subir, -1);
      const d = t.closest('[data-descer]');
      if (d) return mover(d.dataset.descer, 1);
      const fx = t.closest('[data-fixar]');
      if (fx) return alternarFixado(fx.dataset.fixar);
      const r = t.closest('[data-remover]');
      if (r) return ocultar(r.dataset.remover);
      const add = t.closest('[data-ligar-btn]');
      if (add) return adicionar(add.dataset.ligarBtn);
      const lg = t.closest('[data-largura]');
      if (lg) return definirLargura(lg.dataset.alvo, lg.dataset.largura);
      const op = t.closest('[data-opcoes]');
      if (op) { const id = op.dataset.opcoes; if (opcoesAbertas.has(id)) opcoesAbertas.delete(id); else opcoesAbertas.add(id); return desenharGaveta(); }
      const ip = t.closest('[data-ia-perguntar-gaveta]');
      if (ip) return aoPerguntarIA && aoPerguntarIA(ip.dataset.iaPerguntarGaveta);
      const pv = t.closest('[data-previa]');
      if (pv) { const id = pv.dataset.previa; if (previas.has(id)) previas.delete(id); else previas.add(id); return desenharGaveta(); }
      const x = t.closest('[data-excluir-ia]');
      if (x) {
        const id = x.dataset.excluirIa;
        if (confirmarExcluir !== id) { confirmarExcluir = id; setTimeout(() => { if (confirmarExcluir === id) { confirmarExcluir = null; desenharGaveta(); } }, 4000); return desenharGaveta(); }
        confirmarExcluir = null;
        return aoExcluirIA && aoExcluirIA(id);
      }
    });
    el.gaveta.addEventListener('input', (e) => {
      if (e.target.hasAttribute('data-busca-widget')) { busca = e.target.value; desenharGaveta(); }
    });
    el.gaveta.addEventListener('change', (e) => {
      const t = e.target;
      if (t.hasAttribute('data-cat-sel')) { categoriaFiltro = t.value || null; return desenharGaveta(); }
      if (t.dataset.pulsoArea) {
        const marcados = [...el.gaveta.querySelectorAll('[data-pulso-area]:checked')].map((c) => c.dataset.pulsoArea);
        // Todas marcadas (ou nenhuma) = sem escolha: o widget mostra as 7.
        mudar({ pulsos: marcados.length && marcados.length < GC.data.areas.length ? marcados : null });
      }
      if (t.matches('select[data-opcao]')) definirOpcao(t.dataset.opcao, t.dataset.campo, t.value || undefined);
      if (t.matches('select[data-altura]')) definirAltura(t.dataset.alvo, t.value);
    });
    // Teclado na alça da lista: setas movem.
    el.gaveta.addEventListener('keydown', (e) => {
      if (e.target.closest('[data-largura]')) return teclaLargura(e, el.gaveta);
      // Abas: setas trocam (padrão de tablist).
      const ab = e.target.closest('.w-aba[data-aba-gaveta]');
      if (ab && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        trocarAba(ab.dataset.abaGaveta === 'painel' ? 'adicionar' : 'painel');
        const n = el.gaveta.querySelector(`.w-aba[data-aba-gaveta="${abaGaveta}"]`);
        if (n) n.focus();
        return;
      }
      const a = e.target.closest('[data-alca-lista]');
      if (!a) return;
      const id = a.dataset.alcaLista; const i = cfg.ativos.indexOf(id);
      if (e.key === 'ArrowUp') { e.preventDefault(); moverPara(id, i - 1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); moverPara(id, i + 1); }
    });
    // Arrastar na lista "No painel" (reordenar) e do catálogo (para a lista ou direto para o painel).
    let arrastoLista = null;
    el.gaveta.addEventListener('dragstart', (e) => {
      const it = e.target.closest('[data-item]');
      if (!it) return;
      arrastoLista = it.dataset.item;
      if (it.dataset.catalogo) e.dataTransfer.setData('text/x-widget-novo', arrastoLista);
      e.dataTransfer.setData('text/plain', arrastoLista);
      e.dataTransfer.effectAllowed = 'copyMove';
      setTimeout(() => it.classList.add('w-arrastando'), 0);
    });
    const alvoLista = (y) => {
      const itens = [...el.gaveta.querySelectorAll('[data-lista-painel] > [data-item]')].filter((x) => x.dataset.item !== arrastoLista);
      const k = itens.findIndex((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; });
      return { itens, k: k < 0 ? itens.length : k };
    };
    el.gaveta.addEventListener('dragover', (e) => {
      if (!arrastoLista || !e.target.closest('[data-lista-painel], .w-secao')) return;
      e.preventDefault();
      const { itens, k } = alvoLista(e.clientY);
      el.gaveta.querySelectorAll('.w-alvo-antes, .w-alvo-depois').forEach((x) => x.classList.remove('w-alvo-antes', 'w-alvo-depois'));
      if (itens[k]) itens[k].classList.add('w-alvo-antes'); else if (itens.length) itens[itens.length - 1].classList.add('w-alvo-depois');
    });
    el.gaveta.addEventListener('drop', (e) => {
      if (!arrastoLista) return;
      e.preventDefault();
      const id = arrastoLista; arrastoLista = null;
      const { itens, k } = alvoLista(e.clientY);
      const destino = itens[k] ? cfg.ativos.indexOf(itens[k].dataset.item) : cfg.ativos.length;
      if (cfg.ativos.includes(id)) moverPara(id, destino > cfg.ativos.indexOf(id) ? destino - 1 : destino);
      else adicionar(id, destino);
    });
    el.gaveta.addEventListener('dragend', () => {
      arrastoLista = null;
      el.gaveta.querySelectorAll('.w-arrastando, .w-alvo-antes, .w-alvo-depois').forEach((x) => x.classList.remove('w-arrastando', 'w-alvo-antes', 'w-alvo-depois'));
    });

    if (el.botaoEditar) el.botaoEditar.addEventListener('click', () => alternarEdicao());

    function atualizar(novoCfg, dados) {
      cfg = GC.normalizarEstado({ widgets: novoCfg }).widgets;
      desenharMapa(dados);
      desenharArea(dados);
      desenharGaveta();
    }

    // Redesenha com os últimos dados (o #widgets mudou de lugar: entre o Início e a gaveta muda o que aparece).
    const redesenhar = () => { if (ultimoDados) desenharArea(ultimoDados); };
    return { atualizar, alternarEdicao, redesenhar, editando: () => editando };
  };
})(window.GC = window.GC || {});
