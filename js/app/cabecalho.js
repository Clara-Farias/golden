(function (GC) {
  // Cabeçalho: botão Alertas (contador e dica), altura do topo, seletores de cidade e de perfil, relógio
  // e os painéis suspensos (menu ⋯ e Camadas). Monta depois do Esc geral do app: o Esc dos suspensos vem depois dele.
  const MOTIVO_ALERTA = {
    prazo: ['fora do prazo', 'fora do prazo'],
    conjunta: ['envolve várias secretarias', 'envolvem várias secretarias'],
    recorrente: ['caso repetido no bairro', 'casos repetidos no bairro'],
  };

  GC.criarAppCabecalho = function (app) {
    const { $, perfil, areasPerfil, ehCidadao } = app;

    // Botão Alertas do cabeçalho: o número é o da gaveta (segue os filtros). O title diz de onde ele vem
    // (Alertas são exceções, não "críticas": prazo estourado, várias secretarias ou caso repetido) e,
    // com filtro, quantos há no total, que é o número do menu.
    let tituloAlertas = '';
    // cobrancas: quantas cobranças esperam quem está vendo (resposta do secretário, decisão do prefeito).
    function marcarBotaoAlertas(lista, temFiltro, total, cobrancas = 0) {
      const filtrado = temFiltro || lista.length !== total;
      const porMotivo = {};
      lista.forEach((o) => { const m = GC.motivosAtencao(o)[0]; if (m) porMotivo[m.tipo] = (porMotivo[m.tipo] || 0) + 1; });
      const partes = Object.keys(MOTIVO_ALERTA).filter((t) => porMotivo[t]).map((t) => `${porMotivo[t]} ${MOTIVO_ALERTA[t][porMotivo[t] === 1 ? 0 : 1]}`);
      if (cobrancas) partes.push(cobrancas === 1 ? '1 cobrança esperando você' : `${cobrancas} cobranças esperando você`);
      const n = lista.length + cobrancas;
      const qtd = n === 1 ? '1 precisa' : `${n} precisam`;
      const titulo = `Alertas: ${qtd} de você${filtrado ? ` no recorte atual (${total} no total)` : ''}`
        + (partes.length ? `. ${partes.join(' · ')}` : '');
      // Só o número, em vermelho: "Alertas (16)". Com filtro, "2 de 16" (o total do perfil); o resto vai no title.
      // Em tela estreita fica só o número (css/cabecalho.css esconde o complemento).
      const contador = $('alertas-contador');
      const doTotal = total + cobrancas;
      // O número fica num <span> que não é recriado a cada render: só os algarismos que mudaram trocam (GC.trocarNumero).
      let num = contador.querySelector('.cont-n');
      if (!num) { contador.textContent = ''; num = document.createElement('span'); num.className = 'cont-n'; contador.appendChild(num); }
      if (GC.trocarNumero && num.dataset.numTexto != null) GC.trocarNumero(num, String(n));
      else { num.textContent = String(n); num.dataset.numTexto = String(n); }
      let mais = contador.querySelector('.cont-mais');
      if (filtrado && doTotal > n) {
        if (!mais) { mais = document.createElement('span'); mais.className = 'cont-mais'; contador.appendChild(mais); }
        mais.textContent = ` de ${doTotal}`;
      } else if (mais) mais.remove();
      contador.hidden = !n;
      contador.classList.toggle('filtrado', filtrado);
      if (titulo !== tituloAlertas) {
        tituloAlertas = titulo;
        $('btn-alertas').title = titulo;
        $('btn-alertas').setAttribute('aria-label', titulo);
      }
    }

    // A altura do cabeçalho muda com a largura (quebra de linha): o que vem abaixo dele acompanha.
    const topoEl = document.querySelector('.topo');
    const medirTopo = () => document.documentElement.style.setProperty('--topo-h', `${topoEl.offsetHeight}px`);
    medirTopo();
    if (window.ResizeObserver) new ResizeObserver(medirTopo).observe(topoEl);

    // Cidade da demonstração (pequena, média, grande): trocar recarrega a página com os dados da outra cidade.
    if (GC.cidade) {
      const hab = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi hab.` : `${Math.round(n / 1000)} mil hab.`);
      $('cidade-nome').textContent = GC.cidade.nome;
      document.title = `${GC.cidade.nome} · Golden Atlas`;
      const sel = $('cidade-sel');
      // "marca própria": a cidade tem personalização (Nova Aurora já vem com o exemplo de fábrica).
      const propria = (id) => { try { return !!(GC.personalizacao && GC.personalizacao.daCidade(id).personalizada()); } catch (e) { return false; } };
      sel.innerHTML = GC.CIDADES.map((c) => `<option value="${c.id}"${c.id === GC.cidade.id ? ' selected' : ''}>${GC.escaparHtml(`${c.nome} · ${hab(c.populacao)}${propria(c.id) ? ' · marca própria' : ''}`)}</option>`).join('');
      sel.addEventListener('change', () => {
        const nova = GC.CIDADES.find((c) => c.id === sel.value);
        if (GC.auditar) GC.auditar('trocar_cidade', { alvo: nova ? nova.nome : sel.value, detalhe: `Antes: ${GC.cidade.nome}` });
        GC.escolherCidade(sel.value);
      });
    }

    // Perfil que não abre a Central (a assessoria de comunicação): sem o botão Alertas.
    { const t = GC.telasDoPerfil ? GC.telasDoPerfil(perfil) : null; if (t && !t.includes('alertas') && $('btn-alertas')) $('btn-alertas').hidden = true; }
    // Perfil de acesso: rótulo no cabeçalho e seletor no menu ⋯ (trocar recarrega a página, como a cidade).
    if (GC.PERFIS) {
      const esc = GC.escaparHtml;
      // Perfil criado pelo gestor (ou o "Ver como" da tela de perfis): o nome dele vai junto.
      const papel = GC.papelDe ? GC.papelDe(perfil) : null;
      const doPapel = papel && (!papel.sistema || perfil.papel) ? ` · ${papel.nome}` : '';
      // Perfil do sistema que é da própria pessoa (a assessoria de comunicação): não é "Vendo como" e o nome dele basta.
      const vendo = !!perfil.papel && !perfil.papelProprio;
      // Perfil próprio do sistema (a assessoria, o vice que só acompanha): o nome dele basta.
      const rotulo = papel && (papel.telas || perfil.papelProprio) ? papel.nome : `${GC.perfilRotulo()}${doPapel}`;
      const dica = vendo ? 'Vendo o painel como este perfil. Troque o perfil no menu ⋯ para sair.' : 'Perfil de acesso';
      // "Gestor geral" sozinho não vai ao cabeçalho: o perfil já está no menu do usuário. A pasta do setor e o
      // "Vendo como" continuam (mudam o que a tela mostra).
      if (vendo || rotulo !== 'Gestor geral') $('topo-perfil').insertAdjacentHTML('beforeend', `<span class="perfil-chip${vendo ? ' perfil-chip-vendo' : ''}" title="${esc(dica)}">${vendo ? 'Vendo como: ' : ''}${esc(rotulo)}</span>`);
      document.title = `${GC.cidade ? GC.cidade.nome : 'Vila Dourada'} · ${ehCidadao ? 'Prefeitura' : areasPerfil ? GC.perfilRotulo() : 'Golden Atlas'}`;
      const sel = $('perfil-sel');
      const comunicacao = GC.buscarUsuario ? GC.buscarUsuario('u-com-coord') : null;
      const vice = GC.buscarUsuario ? GC.buscarUsuario('u-vice') : null;
      const valor = papel && papel.telas && comunicacao ? `prefeito::${comunicacao.id}` : papel && papel.id === 'acompanhamento' && vice ? `prefeito::${vice.id}` : perfil.id === 'setor' ? `setor:${perfil.area}` : perfil.id;
      const p = (id) => GC.PERFIS.find((x) => x.id === id);
      sel.innerHTML = `<option value="prefeito">${esc(p('prefeito').emoji)} Gestor geral (Prefeito)</option>
        <optgroup label="Gestor do setor">${GC.data.areas.map((a) => `<option value="setor:${a.id}">${esc(a.secretaria.nome)}</option>`).join('')}</optgroup>
        <optgroup label="Servidor (portal do servidor)">${GC.data.areas.map((a) => `<option value="servidor:${a.id}">${esc(a.secretaria.nome)}</option>`).join('')}</optgroup>
        ${comunicacao ? `<option value="prefeito::${comunicacao.id}">📢 Assessoria de comunicação</option>` : ''}
        ${vice ? `<option value="prefeito::${vice.id}">Só acompanha (vice-prefeito)</option>` : ''}
        <option value="cidadao">${esc(p('cidadao').emoji)} Cidadão</option>`;
      sel.value = valor;
      $('perfil-desc').textContent = papel && (papel.telas || perfil.papelProprio) ? papel.descricao : p(perfil.id).descricao;
      sel.addEventListener('change', () => {
        const [id, area, usuarioId] = sel.value.split(':');
        if (GC.auditar) GC.auditar('trocar_perfil', { alvo: sel.options[sel.selectedIndex].text.trim(), detalhe: `Antes: ${GC.perfilRotulo()}` });
        GC.escolherPerfil(id, area || null, usuarioId || null);
      });
    }

    // Conta: "Minha conta" no topo do menu ⋯ com o nome de quem usa o painel. Com login (?login=1), o perfil é
    // o do usuário: o seletor de perfil dá lugar a "Sair". Sem login, "Entrar com usuário" leva à página de entrada.
    const usuario = GC.usuarioAtual ? GC.usuarioAtual() : null;
    if (usuario && $('btn-conta')) {
      $('conta-nome').textContent = usuario.nome;
      $('conta-cargo').textContent = usuario.cargo;
      // Avatar no cabeçalho: é o próprio botão do menu ⋯ (um avatar só; dentro do menu fica o nome e o cargo).
      const avatar = $('btn-mais');
      if (avatar && usuario.iniciais) {
        $('avatar-iniciais').textContent = usuario.iniciais;
        $('avatar-iniciais').hidden = false;
        avatar.classList.add('com-avatar');
        avatar.title = `${usuario.nome}${usuario.cargo ? ` · ${usuario.cargo}` : ''}. Conta e mais opções`;
        avatar.setAttribute('aria-label', `${usuario.nome}: conta e mais opções`);
      }
      $('btn-conta').addEventListener('click', () => app.rotas.ir({ tela: 'conta' }));
      const login = !!GC.loginExigido;
      $('perfil-campo').hidden = login;
      $('perfil-desc').hidden = login;
      $('btn-sair').hidden = !login;
      $('btn-entrar').hidden = login;
      $('btn-sair').addEventListener('click', () => app.telas.sair());
      $('btn-entrar').addEventListener('click', () => { window.location.href = GC.urlEntrar(); });
    }
    // Auditoria e Usuários: no menu ⋯ (o setor vê a da pasta); Privacidade abre a página própria com a cidade.
    if ($('btn-auditoria')) $('btn-auditoria').addEventListener('click', () => app.rotas.ir({ tela: 'auditoria' }));
    if ($('btn-historico-cobrancas')) $('btn-historico-cobrancas').addEventListener('click', () => app.rotas.ir({ tela: 'cobrancas' }));
    if ($('btn-usuarios')) $('btn-usuarios').addEventListener('click', () => app.rotas.ir({ tela: 'usuarios', aba: 'pessoas' }));
    if ($('btn-regras')) $('btn-regras').addEventListener('click', () => app.rotas.ir({ tela: 'regras', id: null }));
    if ($('btn-prazos')) $('btn-prazos').addEventListener('click', () => app.rotas.ir({ tela: 'prazos' }));
    if ($('btn-personalizar')) $('btn-personalizar').addEventListener('click', () => app.rotas.ir({ tela: 'personalizar' }));
    if ($('link-privacidade')) {
      const u = new URL('privacidade.html', window.location.href);
      if (GC.cidade) u.searchParams.set('cidade', GC.cidade.id);
      if (GC.loginExigido) u.searchParams.set('login', '1');
      $('link-privacidade').href = u.toString();
    }

    // "Ao vivo · 23:42" na linha de contexto: dá para conferir se o dado está fresco. A data inteira fica no title.
    const relogio = () => {
      const d = new Date();
      const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const completa = d.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      // Em crise, o relógio vira o tempo da crise ("Crise há 1 h 12", js/app/modo-crise.js); a hora fica no title.
      const crise = app.modoCrise ? app.modoCrise.relogio() : null;
      $('relogio').textContent = crise || `Ao vivo · ${hora}`;
      $('relogio').parentElement.title = `Dados ao vivo · atualizado ${completa}`;
    };
    relogio();
    setInterval(relogio, 30000);

    // ---- painéis suspensos (menu ⋯): fecham no clique fora e no Esc. Camadas é gaveta (js/app.js). ----
    // O menu mora no <body>, fora do palco: o palco (position: fixed) é uma camada própria abaixo das gavetas
    // da direita, e o menu dentro dele ficava atrás de Filtros e Camadas. Ao abrir, ele se alinha ao avatar.
    const menuMais = $('menu-mais');
    document.body.appendChild(menuMais);
    menuMais.classList.add('menu-mais-solto');
    // O menu também abre pelo avatar do pé do trilho (#menu-conta-btn, js/dashboard.js): aí ele sobe ao lado dele.
    let abertoPeloTrilho = false;
    const contaTrilho = () => document.getElementById('menu-conta-btn');
    const alinharMenu = () => {
      if (menuMais.hidden) return;
      const z = (GC.escalaTela ? GC.escalaTela() : 1); // pixels da tela → medida de CSS (o painel tem zoom)
      const t = contaTrilho();
      if (abertoPeloTrilho && t) {
        const r = t.getBoundingClientRect();
        const estreita = window.innerWidth <= 720;
        menuMais.style.top = 'auto';
        menuMais.style.right = estreita ? '8px' : 'auto';
        menuMais.style.left = estreita ? 'auto' : `${Math.round((r.right + 12) / z)}px`;
        menuMais.style.bottom = `${Math.max(8, Math.round((window.innerHeight - (estreita ? r.top - 8 : r.bottom)) / z))}px`;
        return;
      }
      const r = $('btn-mais').getBoundingClientRect();
      menuMais.style.left = 'auto';
      menuMais.style.bottom = 'auto';
      menuMais.style.top = `${Math.round((r.bottom + 8) / z)}px`;
      menuMais.style.right = `${Math.max(8, Math.round((window.innerWidth - r.right) / z))}px`;
    };
    window.addEventListener('resize', alinharMenu);
    const suspensos = [
      { botao: $('btn-mais'), painel: menuMais },
    ];
    function abrirSuspenso(alvo, abrir) {
      suspensos.forEach((s) => {
        const aberto = s === alvo && abrir;
        s.painel.hidden = !aberto;
        if (aberto && s.painel === menuMais) alinharMenu();
        s.botao.setAttribute('aria-expanded', String(aberto));
        s.botao.classList.toggle('ativo', aberto);
      });
      const t = contaTrilho();
      if (t && !(alvo && abrir)) t.setAttribute('aria-expanded', 'false');
    }
    suspensos.forEach((s) => {
      s.botao.addEventListener('click', (ev) => { ev.stopPropagation(); abertoPeloTrilho = false; abrirSuspenso(s, s.painel.hidden); });
    });
    // O avatar do trilho é remontado com o menu (jeito de usar): o clique é ouvido no documento.
    document.addEventListener('click', (ev) => {
      const t = ev.target.closest && ev.target.closest('#menu-conta-btn');
      if (!t) return;
      ev.stopPropagation();
      const abrir = menuMais.hidden || !abertoPeloTrilho;
      abertoPeloTrilho = true;
      abrirSuspenso(abrir ? suspensos[0] : null, abrir);
      t.setAttribute('aria-expanded', String(abrir));
      if (abrir) { const p = menuMais.querySelector('.item-mais'); if (p) p.focus(); }
    });
    document.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest && ev.target.closest('#menu-conta-btn')) return;
      if (!suspensos.some((s) => s.botao.contains(ev.target) || s.painel.contains(ev.target))) abrirSuspenso(null, false);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && suspensos.some((s) => !s.painel.hidden)) { abrirSuspenso(null, false); ev.stopImmediatePropagation(); }
    }, true);
    // Itens do menu ⋯ fecham o menu depois de agir (Tour começa; o modo telão abre).
    $('menu-mais').querySelectorAll('.item-mais').forEach((b) => b.addEventListener('click', () => abrirSuspenso(null, false)));
    // Trocar de tela fecha o menu (o Esc geral troca a rota antes de o Esc do menu rodar).
    window.addEventListener('hashchange', () => abrirSuspenso(null, false));
    // Setas para cima e para baixo andam pelos itens e campos do menu; Home e End vão às pontas.
    $('menu-mais').addEventListener('keydown', (ev) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key) || ev.target.tagName === 'SELECT') return;
      const itens = [...$('menu-mais').querySelectorAll('.item-mais, select')].filter((x) => x.offsetParent);
      if (!itens.length) return;
      const i = itens.indexOf(document.activeElement);
      const prox = ev.key === 'Home' ? 0 : ev.key === 'End' ? itens.length - 1
        : ev.key === 'ArrowDown' ? (i + 1) % itens.length : (i - 1 + itens.length) % itens.length;
      itens[prox].focus();
      ev.preventDefault();
    });
    $('btn-mais').addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowDown') return;
      ev.preventDefault();
      abrirSuspenso(suspensos[0], true);
      const primeiro = $('menu-mais').querySelector('.item-mais');
      if (primeiro) primeiro.focus();
    });

    // Aparência (js/personalizacao.js): cores, nome e logo de quem usa o painel, depois do nome da cidade e do título.
    if (GC.personalizacao) GC.personalizacao.aplicar();

    return { marcarBotaoAlertas };
  };
})(window.GC = window.GC || {});
