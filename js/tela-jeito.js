(function (GC) {
  // Duas telas da Personalização (identidade v2; protótipo em docs/propostas/v2/personalizacao.html), com as
  // abas, as seções, a prévia no palco e a barra de aplicar de js/tela-personalizar.js (css/personalizar.css); o
  // resto fica em css/jeito.css (jt-):
  //   - "Para mim" (#/jeito): só a pessoa. Tema (deste aparelho) e fundo que sente a cidade, como o painel abre,
  //     leitura, quanto mostrar em cada tela, blocos do Início e o resumo do dia por mensagem (simulado).
  //   - "Jeito de usar" da aba Prefeitura ou Secretaria (#/personalizar/uso, extra.padroes): os padrões da pasta
  //     (uso.pasta: o secretário, a dele; o gestor geral, qualquer uma), por perfil de acesso (uso.perfil) e de
  //     todos (uso.prefeitura).
  // Nada vale até "Aplicar". Só desenha e devolve a escolha: gravar, auditar e "Desfazer" ficam em js/app/telas.js
  // (opcoes.agir).
  const esc = (t) => GC.escaparHtml(t);

  const MODOS = [
    ['cartoes', 'Início em cartões', 'o dia de relance'],
    ['mapa', 'Mapa', 'a cidade inteira'],
    ['lista', 'Lista do dia', 'o que fazer hoje'],
  ];
  // A ilustração de cada modo (desenho simples nas placas pastel).
  const ILUSTRA = {
    cartoes: '<span class="ilu jt-ilu-cartoes" aria-hidden="true"><i class="largo"></i><i class="alto"></i><i></i><i></i></span>',
    mapa: '<span class="ilu jt-ilu-mapa" aria-hidden="true"><i class="ti ti-map-2"></i></span>',
    lista: '<span class="ilu jt-ilu-lista" aria-hidden="true"><i></i><i></i><i></i><i></i></span>',
  };
  const LETRAS = [['normal', 'A', 'Letra normal', 1], ['grande', 'A+', 'Letra grande', 1.12], ['maior', 'A++', 'Letra maior', 1.25]];
  const ESC_LETRA = { normal: 1, grande: 1.12, maior: 1.25 };
  // Tamanho do painel inteiro (GC.ESCALAS_USO, css/leitura.css): só muda em tela de computador.
  const ESCALAS = [['compacta', 'Compacto'], ['normal', 'Normal']];
  // Movimento (js/efeitos.js, GC.EFEITOS_USO): "Calmo" tira os efeitos e deixa só o que informa.
  const MOVIMENTOS = [['completos', 'Completo'], ['leves', 'Calmo']];
  const DETALHES = [['completo', 'Tudo'], ['resumido', 'Resumido']];
  const ORIGEM = { trava: 'perfil de acesso', fabrica: 'padrão de fábrica', prefeitura: 'padrão de todos', perfil: 'padrão do perfil', pasta: 'padrão da pasta', pessoal: 'escolha sua', endereco: 'endereço' };
  const APLICAR = { pessoal: 'Aplicar só para mim', pasta: 'Aplicar para a pasta', perfil: 'Aplicar ao perfil', prefeitura: 'Aplicar para todos' };
  const CAMPOS = ['modo', 'modulos', 'letra', 'escala', 'contraste', 'explicar', 'detalhe', 'ronda', 'efeitos', 'boasVindas', 'inicio', 'tema', 'palco'];
  const TEMAS = [['claro', 'Claro'], ['escuro', 'Escuro']];

  // Os blocos do Início (js/widgets-inicio.js) moram nos widgets ativos da visualização, no meio dos widgets de
  // domínio. Devolve a lista nova de ativos com os blocos na ordem escolhida (ligados) e sem os desligados: cada
  // lugar que era de um bloco recebe o próximo da ordem nova, os widgets de domínio ficam onde estavam e os blocos
  // que sobram (recém-ligados) entram logo depois do último bloco (ou no começo, se não havia nenhum).
  GC.arrumarBlocosInicio = function (ativos, ligados, blocos) {
    const ehBloco = (id) => blocos.includes(id);
    const fila = [...new Set((ligados || []).filter(ehBloco))];
    const saida = [];
    let depois = 0;
    (ativos || []).forEach((id) => {
      if (!ehBloco(id)) { saida.push(id); return; }
      if (fila.length) saida.push(fila.shift());
      depois = saida.length;
    });
    saida.splice(depois, 0, ...fila);
    return saida;
  };

  // estado (opcoes.estado()): { usuario, alvos: [{ nivel, nome, quem, opcoes?: [{ id, nome }] }], valor(nivel, alvo),
  //   perfilDoAlvo(nivel, alvo), resumo, previaResumo(canal) }
  GC.criarTelaJeito = function (el, opcoes) {
    let nivel = 'pessoal';
    let alvo = null;
    let rascunho = null; // { modo, modulos, letra, escala, contraste, explicar, detalhe, ronda, efeitos, boasVindas }
    let carregado = null; // o mesmo, como estava
    let estado = null;
    let canalPrevia = null;
    let focoBlocos = null; // #/jeito/tela:<id>: a tela a mostrar aberta em "O que aparece no resumido"
    let vista = 'painel';
    let erro = null;
    let previa = null;
    let infoInicio = null; // os blocos do Início da visualização em uso (estado.inicio()), só no "Para mim"
    let padroes = false; // false = "Para mim"; true = os padrões dos outros (aba Prefeitura ou Secretaria)

    function carregar() {
      const v = estado.valor(nivel, alvo);
      rascunho = { modo: v.modo, modulos: Array.isArray(v.modulos) ? v.modulos.slice() : null, letra: v.letra || 'normal', escala: v.escala || 'compacta', contraste: v.contraste || 'normal', explicar: !!v.explicar, detalhe: v.detalhe || 'completo', ronda: v.ronda !== false, efeitos: v.efeitos || 'completos', boasVindas: v.boasVindas !== false };
      infoInicio = nivel === 'pessoal' && estado.inicio ? estado.inicio() : null;
      rascunho.inicio = infoInicio ? infoInicio.ligados.slice() : null;
      // Aparência da pessoa (só em "Para mim"): o tema deste aparelho e o fundo.
      const ap = estado.aparencia || {};
      rascunho.tema = padroes ? null : ap.tema || 'claro';
      rascunho.palco = padroes ? null : ap.palco !== false;
      carregado = JSON.parse(JSON.stringify(rascunho));
      rascunho.travado = !!(v.travas && v.travas.detalhe);
      rascunho.blocos = v.blocos || {};
      rascunho.origem = v.origem || {};
      rascunho.guardado = v.guardado;
      erro = null;
    }
    const alvoAtual = () => estado.alvos.find((a) => a.nivel === nivel);
    // Em "Para mim" só a pessoa; nos padrões, os outros níveis.
    const alvosDaTela = () => estado.alvos.filter((a) => (padroes ? a.nivel !== 'pessoal' : a.nivel === 'pessoal'));
    // O Início é a grade de widgets (modo Cartões, perfil com mapa): os blocos são os da visualização, não os módulos.
    const gradeNoInicio = () => rascunho.modo === 'cartoes' && !(GC.perfilSemMapa && GC.perfilSemMapa(estado.perfilDoAlvo(nivel, alvo)));
    // Arrumação da grade editável aqui: só a da própria pessoa, fora da vista da sala de crise.
    const editaGrade = () => gradeNoInicio() && nivel === 'pessoal' && !!infoInicio && !infoInicio.crise;
    const mudancas = () => CAMPOS.filter((k) => JSON.stringify(rascunho[k]) !== JSON.stringify(carregado[k]) && !(k === 'detalhe' && rascunho.travado) && !(k === 'inicio' && !editaGrade()));

    function desenhar() {
      const a = alvoAtual();
      const perfil = estado.perfilDoAlvo(nivel, alvo);
      const origem = (k) => (rascunho.origem[k] && rascunho.origem[k] !== nivel ? `<small class="jt-origem">hoje vem do ${esc(ORIGEM[rascunho.origem[k]] || rascunho.origem[k])}</small>` : '');
      const seg = (attr, lista, atual, rotulo, desligado = false) => `<div class="v2-seg p" role="group" aria-label="${esc(rotulo)}">${lista.map(([id, nome, dica]) => `<button type="button" ${attr}="${id}" aria-pressed="${atual === id}"${dica ? ` aria-label="${esc(dica)}"` : ''}${desligado ? ' disabled' : ''}>${esc(nome)}</button>`).join('')}</div>`;
      const chave = (id, titulo, texto, ligado) => `<div class="pz-linha"><span class="t"><b id="jt-r-${id}">${esc(titulo)}</b><small>${esc(texto)}</small></span>
        <button type="button" class="v2-chave" role="switch" data-chave="${id}" aria-checked="${ligado}" aria-labelledby="jt-r-${id}"></button></div>`;
      const topo = GC.topoPersonalizar ? GC.topoPersonalizar(padroes ? 'uso' : 'mim') : '<header class="sec-topo"><div><h2>Personalização</h2></div></header>';
      const alvos = alvosDaTela();
      el.innerHTML = `<div class="jt">
        ${topo}
        <div class="pz-contexto">
          ${alvos.length > 1 ? `<span class="pz-rot" id="jt-alvos-rot">Vale para</span>
          <div class="v2-seg jt-alvos" role="group" aria-labelledby="jt-alvos-rot">${alvos.map((x) => `<button type="button" data-nivel="${x.nivel}" aria-pressed="${x.nivel === nivel}"><i class="ti ti-${x.icone}" aria-hidden="true"></i> ${esc(x.nome)}</button>`).join('')}</div>` : ''}
          ${a && a.opcoes ? `<label class="jt-escolha">${esc(a.rotuloOpcoes)} <select data-alvo-sel>${a.opcoes.map((o) => `<option value="${esc(o.id)}"${o.id === alvo ? ' selected' : ''}>${esc(o.nome)}</option>`).join('')}</select></label>` : ''}
        </div>
        ${a ? `<p class="pz-quem"><i class="ti ti-${a.icone}" aria-hidden="true"></i><span><b>${esc(a.nome)}:</b> ${esc(a.quem)}${nivel === 'prefeitura' ? ' Cada pessoa só vê os módulos que o perfil dela abre; o padrão do perfil, da pasta e a escolha de cada um valem por cima deste.' : ''}</span>
          ${rascunho.guardado ? `<button type="button" class="ct-link" data-limpar>${nivel === 'pessoal' ? 'Voltar ao padrão' : 'Apagar este padrão'}</button>` : ''}
          ${nivel === 'pessoal' ? '<button type="button" class="ct-link" data-fluxo>Fazer pelo passo a passo</button>' : ''}</p>` : ''}

        <div class="pz">
          <div class="pz-esq">
            ${padroes ? '' : aparenciaHtml()}

            <section class="pz-sec" aria-labelledby="jt-t-modo"><h3 id="jt-t-modo">Como o painel abre ${origem('modo')}</h3><p class="pz-exp">Escolha o que aparece primeiro ao entrar.</p>
              <div class="jt-modos" role="radiogroup" aria-labelledby="jt-t-modo">${MODOS.map(([id, nome, texto]) => `<button type="button" role="radio" class="jt-modo" data-modo="${id}" aria-checked="${rascunho.modo === id}">${ILUSTRA[id]}<b>${esc(nome)}</b><small>${esc(texto)}</small></button>`).join('')}</div>
              ${nivel === 'prefeitura' || GC.visaoDe(perfil) === 'cidade' ? chave('ronda', 'Abrir o mapa na Ronda', 'Com alerta esperando, a primeira tela do mapa é a Ronda, uma vez por visita.', rascunho.ronda) : ''}
            </section>

            <section class="pz-sec" aria-labelledby="jt-t-leit"><h3 id="jt-t-leit">Leitura ${origem('letra')}</h3>
              <div class="pz-linha pz-linha-1"><span class="t"><b>Tamanho da letra</b></span>${seg('data-letra', LETRAS.map(([id, n, d]) => [id, n, d]), rascunho.letra, 'Tamanho da letra')}</div>
              <div class="pz-linha"><span class="t"><b>Tamanho do painel</b><small>Compacto cabe mais na tela, como o navegador em 90%. Só no computador.</small></span>${seg('data-escala', ESCALAS, rascunho.escala, 'Tamanho do painel')}</div>
              <div class="pz-linha"><span class="t"><b>Movimento</b><small>"Calmo" tira os efeitos e deixa só o que informa.</small></span>${seg('data-efeitos', MOVIMENTOS, rascunho.efeitos, 'Movimento')}</div>
              ${chave('explicar', 'Explicar as palavras técnicas', 'Um "?" ao lado de palavras como empenho, aditivo e SLA.', rascunho.explicar)}
              ${chave('contraste', 'Contraste reforçado', 'Textos e bordas mais escuros.', rascunho.contraste === 'reforcado')}
              ${nivel === 'prefeitura' ? chave('boasVindas', 'Mostrar o primeiro acesso', 'A quem entra pela primeira vez com login: escolher o jeito em três passos.', rascunho.boasVindas) : ''}
            </section>

            <section class="pz-sec" aria-labelledby="jt-t-det"><h3 id="jt-t-det">Quanto mostrar em cada tela ${rascunho.travado ? '' : origem('detalhe')}</h3>
              ${rascunho.travado ? '<p class="pz-trava"><i class="ti ti-lock" aria-hidden="true"></i><span>O seu perfil de acesso mostra as telas sempre no modo resumido. Dá para pôr de volta um bloco de cada tela, logo abaixo.</span></p>' : ''}
              <div class="pz-linha pz-linha-1"><span class="t"><b>Cada tela</b><small>Resumido mostra só o principal; o resto fica a um clique.</small></span>${seg('data-detalhe', DETALHES, rascunho.travado ? 'resumido' : rascunho.detalhe, 'Quanto mostrar', rascunho.travado)}</div>
              ${nivel === 'pessoal' && (rascunho.travado || carregado.detalhe === 'resumido') ? blocosHtml() : ''}
            </section>

            ${secaoInicioHtml(perfil)}

            ${nivel === 'pessoal' ? resumoHtml() : ''}
          </div>
          <aside class="pz-dir" aria-label="Prévia">
            <div class="pz-previa-cab"><h3>Prévia</h3><span class="mono pz-previa-quem">${padroes ? 'com a sua aparência de hoje' : 'como você vai ver'}</span>
              <div class="v2-seg p" role="group" aria-label="O que a prévia mostra"><button type="button" data-vista="painel" aria-pressed="${vista === 'painel'}">Painel</button><button type="button" data-vista="cel" aria-pressed="${vista === 'cel'}">Celular</button></div></div>
            <div class="pz-previa-host"></div>
            <p class="pz-previa-nota">${padroes ? 'A letra já muda a prévia. As cores, a letra dos títulos e os cantos ficam em "Marca e assistente".' : 'O tema, o fundo e a letra já mudam a prévia. As cores, a letra dos títulos e os cantos são da Prefeitura.'}</p>
          </aside>
        </div>
        <div class="pz-aplicar" role="region" aria-label="Mudanças por aplicar">
          <span class="pz-n" aria-hidden="true">0</span><span class="pz-txt" role="status"></span>
          <span class="pz-aplicar-dir"><button type="button" class="pz-descartar">Descartar</button><button type="button" class="pz-aplicar-btn">${APLICAR[nivel]}</button></span>
        </div>
      </div>`;
      previa = GC.criarPreviaPersonalizar ? GC.criarPreviaPersonalizar(el.querySelector('.pz-previa-host')) : null;
      ligar();
      atualizar();
    }

    // Aparência da pessoa: o tema (deste aparelho) e o fundo que sente a cidade (o nível pessoal da aparência).
    function aparenciaHtml() {
      const ap = estado.aparencia || {};
      const noite = !!ap.noite;
      return `<section class="pz-sec" aria-labelledby="jt-t-ap"><h3 id="jt-t-ap">Aparência</h3><p class="pz-exp">As cores e a letra dos títulos são da Prefeitura. Aqui, só o que muda a sua tela.</p>
        <div class="pz-linha pz-linha-1"><span class="t"><b id="jt-r-tema">Tema</b><small>${noite ? 'O padrão da Prefeitura usa o modelo Noite, que é sempre escuro.' : 'Vale neste aparelho. O tema do menu da conta faz a mesma troca.'}</small></span>
          <div class="v2-seg p" role="group" aria-labelledby="jt-r-tema">${TEMAS.map(([id, nome]) => `<button type="button" data-tema="${id}" aria-pressed="${noite ? id === 'escuro' : rascunho.tema === id}"${noite ? ' disabled' : ''}><i class="ti ti-${id === 'claro' ? 'sun' : 'moon'}" aria-hidden="true"></i> ${nome}</button>`).join('')}</div></div>
        ${ap.podeFundo ? `<div class="pz-linha"><span class="t"><b id="jt-r-palco">Fundo que sente a cidade</b><small>O fundo muda de cor com o clima da cidade. Desligado, fica fixo.</small></span>
          <button type="button" class="v2-chave" role="switch" data-palco aria-checked="${rascunho.palco}" aria-labelledby="jt-r-palco"></button></div>`
        : '<p class="pz-trava"><i class="ti ti-lock" aria-hidden="true"></i><span>O fundo é o mesmo para todos: o gestor geral não deixa cada pessoa mudar.</span></p>'}
        ${ap.antiga ? '<p class="pz-trava"><i class="ti ti-info-circle" aria-hidden="true"></i><span>Você tem cores próprias, escolhidas antes. Agora as cores são da Prefeitura.</span><button type="button" class="ct-link" data-aparencia-padrao>Usar as da Prefeitura</button></p>' : ''}
      </section>`;
    }

    // "Blocos do Início". Com a grade (modo Cartões e mapa), os blocos da visualização em uso: a mesma arrumação
    // do Personalizar do Início, que é de cada pessoa. No modo Lista e no perfil sem mapa, os módulos.
    function secaoInicioHtml(perfil) {
      const abre = '<section class="pz-sec" id="jt-sec-inicio" aria-labelledby="jt-t-mod">';
      if (gradeNoInicio() && (nivel !== 'pessoal' || infoInicio)) {
        const titulo = '<h3 id="jt-t-mod">Blocos do Início</h3>';
        if (nivel !== 'pessoal') return `${abre}${titulo}<p class="pz-exp jt-nota"><i class="ti ti-user" aria-hidden="true"></i><span>A arrumação do Início é de cada pessoa: fica na visualização que ela usa. Cada um muda a sua em "Só para mim" ou no Personalizar do Início.</span></p></section>`;
        if (infoInicio.crise) return `${abre}${titulo}<p class="pz-exp jt-nota"><i class="ti ti-alert-triangle" aria-hidden="true"></i><span>Durante a crise, o Início segue a vista da sala. A sua arrumação volta quando você sair dela.</span></p></section>`;
        return `${abre}${titulo}
          <p class="pz-exp">Arraste para mudar a ordem. Desligado, o bloco sai do Início. Fica guardado na visualização${infoInicio.vista ? ` “${esc(infoInicio.vista)}”` : ' em uso'}, a mesma do Personalizar do Início.</p>
          <ul class="jt-blocos" data-tipo="inicio" aria-labelledby="jt-t-mod">${blocosDaGrade()}</ul></section>`;
      }
      return `${abre}<h3 id="jt-t-mod">Blocos do Início ${origemDe('modulos')}</h3>
        <p class="pz-exp">Arraste para mudar a ordem. Desligado, o bloco sai do Início (até ${GC.MAX_MODULOS_INICIO} ligados).${Array.isArray(rascunho.modulos) ? '' : ' Sem escolha guardada: valem os sugeridos para este perfil.'}</p>
        <ul class="jt-blocos" data-tipo="modulos" aria-labelledby="jt-t-mod">${blocosInicio(perfil)}</ul></section>`;
    }
    const origemDe = (k) => (rascunho.origem[k] && rascunho.origem[k] !== nivel ? `<small class="jt-origem">hoje vem do ${esc(ORIGEM[rascunho.origem[k]] || rascunho.origem[k])}</small>` : '');
    const itemBloco = (id, nome, descricao, simbolo, ligado) => `<li class="jt-bloco" draggable="true" data-item="${esc(id)}">
          <button type="button" class="jt-pega" aria-label="Mover ${esc(nome)} (setas para cima e para baixo)"><i class="ti ti-grip-vertical" aria-hidden="true"></i></button>
          <span class="jt-q" aria-hidden="true">${simbolo}</span>
          <span class="jt-bloco-t"><b id="jt-m-${esc(id)}">${esc(nome)}</b><small>${esc(descricao || '')}</small></span>
          <button type="button" class="v2-chave" role="switch" data-liga="${esc(id)}" aria-checked="${ligado}" aria-labelledby="jt-m-${esc(id)}"></button></li>`;
    // Os blocos da grade: os ligados na ordem da visualização (ou do rascunho); depois os desligados.
    function blocosDaGrade() {
      const ligados = rascunho.inicio.filter((id) => infoInicio.blocos.some((b) => b.id === id));
      const ordem = [...ligados.map((id) => infoInicio.blocos.find((b) => b.id === id)), ...infoInicio.blocos.filter((b) => !ligados.includes(b.id))];
      return ordem.map((b) => itemBloco(b.id, b.nome, b.descricao, b.icone ? `<i class="ti ti-${esc(b.icone)}"></i>` : esc(b.emoji || ''), ligados.includes(b.id))).join('');
    }

    // Os blocos (módulos) do Início: os ligados primeiro, na ordem escolhida; depois os outros.
    function blocosInicio(perfil) {
      const modulos = GC.modulosDoPerfil(perfil);
      const ligados = (Array.isArray(rascunho.modulos) ? rascunho.modulos : GC.modulosSugeridos(perfil)).filter((id) => modulos.some((m) => m.id === id));
      const ordem = [...ligados.map((id) => modulos.find((m) => m.id === id)), ...modulos.filter((m) => !ligados.includes(m.id))];
      return ordem.map((m) => itemBloco(m.id, GC.nomeDoModulo(m, perfil), m.descricao, m.emoji, ligados.includes(m.id))).join('');
    }
    // A ordem da lista manda: os ligados, na ordem em que aparecem (módulos ou blocos da grade).
    function lerBlocos() {
      const lista = el.querySelector('.jt-blocos');
      if (!lista) return;
      const ligados = [...lista.querySelectorAll('.jt-bloco')].filter((li) => li.querySelector('[data-liga]').getAttribute('aria-checked') === 'true').map((li) => li.dataset.item);
      if (lista.dataset.tipo === 'inicio') rascunho.inicio = ligados;
      else rascunho.modulos = ligados;
    }
    // Trocar o modo no rascunho troca a lista (blocos da grade ou módulos) sem redesenhar a tela.
    function trocarSecaoInicio() {
      const sec = el.querySelector('#jt-sec-inicio');
      if (!sec) return;
      sec.outerHTML = secaoInicioHtml(estado.perfilDoAlvo(nivel, alvo));
      ligarBlocos();
    }

    // O que aparece no resumido, tela a tela: cada bloco de detalhe pode voltar só para a pessoa (grava na hora).
    function blocosHtml() {
      const telas = Object.entries(GC.BLOCOS_TELAS || {});
      if (!telas.length) return '';
      return `<div class="jt-rt" id="jt-rt">
        <p class="jt-rot">O que aparece no modo resumido <small>Ligue um bloco para vê-lo mesmo no resumido. Vale só para você e grava na hora.</small></p>
        ${telas.map(([id, t]) => {
          const meus = rascunho.blocos[id] || {};
          const n = t.blocos.filter((b) => meus[b.id]).length;
          return `<details class="jt-rt-tela" data-rt-tela="${esc(id)}"${focoBlocos === id ? ' open' : ''}><summary><b>${esc(t.nome)}</b> <small>${n ? `${n} de volta` : 'tudo resumido'}</small></summary>
            <div class="jt-rt-lista">${t.blocos.map((b) => chaveBloco(id, b, !!meus[b.id])).join('')}</div></details>`;
        }).join('')}
      </div>`;
    }
    const chaveBloco = (tela, b, ligado) => `<div class="pz-linha"><span class="t"><b id="jt-rb-${esc(tela)}-${esc(b.id)}">${esc(b.nome.charAt(0).toUpperCase() + b.nome.slice(1))}</b><small>${ligado ? 'Aparece no resumido' : 'Fica de fora no resumido'}</small></span>
        <button type="button" class="v2-chave" role="switch" aria-checked="${ligado}" data-bloco="${esc(b.id)}" data-bloco-tela="${esc(tela)}" aria-labelledby="jt-rb-${esc(tela)}-${esc(b.id)}"></button></div>`;

    // Resumo do dia por mensagem (simulado; nada é enviado). Grava na hora, com o próprio botão.
    function resumoHtml() {
      const r = estado.resumo;
      const canal = canalPrevia || (r ? r.canal : 'whatsapp');
      const msg = estado.previaResumo(canal);
      return `<section class="pz-sec jt-resumo" aria-labelledby="jt-res-t">
        <h3 id="jt-res-t">Receber o resumo do dia</h3>
        <p class="pz-exp">Para quem quase não abre o painel: as três coisas mais urgentes do dia, com o link que abre direto nelas. <b>Simulado: nenhuma mensagem é enviada.</b></p>
        <div class="jt-res-campos">
          <label class="pz-campo">Canal <select data-res="canal">${Object.entries(GC.CANAIS_RESUMO_USO).map(([id, nome]) => `<option value="${id}"${canal === id ? ' selected' : ''}>${nome}</option>`).join('')}</select></label>
          <label class="pz-campo">Hora <input type="time" data-res="hora" value="${esc(r ? r.hora : '08:00')}"></label>
          <label class="pz-campo">Dias <select data-res="dias"><option value="uteis"${!r || r.dias === 'uteis' ? ' selected' : ''}>Dias úteis</option><option value="todos"${r && r.dias === 'todos' ? ' selected' : ''}>Todos os dias</option></select></label>
        </div>
        <div class="jt-acoes">
          <button type="button" class="btn-primario" data-res-salvar><i class="ti ti-bell" aria-hidden="true"></i> ${r ? 'Atualizar o resumo' : 'Receber o resumo'}</button>
          ${r ? '<button type="button" class="btn-sec" data-res-parar><i class="ti ti-bell-off" aria-hidden="true"></i> Parar de receber</button>' : ''}
        </div>
        <figure class="jt-msg jt-msg-${esc(canal)}" aria-label="Mensagem de hoje (prévia)">
          <figcaption><span class="jt-selo">Simulado: nenhuma mensagem foi enviada</span> ${canal === 'email' ? `<b>${esc(msg.assunto)}</b>` : '<b>WhatsApp</b>'}</figcaption>
          <div class="jt-msg-corpo">${msg.linhas.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
        </figure>
      </section>`;
    }

    // A prévia: a aparência que vale hoje para quem usa, com a letra do rascunho.
    function dadosPrevia(letra, ap) {
      const u = estado.usuario;
      let r = null;
      try { r = GC.personalizacao ? GC.personalizacao.config().resolver(u) : null; } catch (e) { r = null; }
      return {
        aparencia: r ? (ap && ap.palco != null ? Object.assign({}, r.aparencia, { palco: ap.palco }) : r.aparencia) : null,
        escuro: ap && ap.tema ? ap.tema === 'escuro' || !!(estado.aparencia && estado.aparencia.noite) : document.documentElement.dataset.tema === 'escuro',
        assistente: r ? r.marca.assistente : null,
        marca: r ? r.marca : null, entrada: r ? r.marca.entrada : null,
        cidade: GC.cidade ? GC.cidade.nome : 'Vila Dourada', esc: ESC_LETRA[letra] || 1, vista,
      };
    }
    function atualizar(pulo) {
      const n = mudancas().length;
      const barra = el.querySelector('.pz-aplicar');
      barra.querySelector('.pz-n').textContent = n;
      const txt = barra.querySelector('.pz-txt');
      txt.classList.toggle('pz-txt-erro', !!erro);
      txt.textContent = erro || (n === 1 ? '1 mudança ainda não vale' : `${n} mudanças ainda não valem`);
      barra.classList.toggle('vis', n > 0 || !!erro);
      barra.classList.toggle('pz-com-erro', !!erro);
      if (previa) previa.mostrar(dadosPrevia(rascunho.letra, rascunho), dadosPrevia(carregado.letra, carregado), { pulo });
    }
    const mudou = () => { erro = null; atualizar(true); };
    const marcar = (attr, valor, aria = 'aria-pressed') => el.querySelectorAll(`[${attr}]`).forEach((b) => b.setAttribute(aria, String(b.getAttribute(attr) === String(valor))));

    function ligar() {
      const on = (sel, ev, fn) => el.querySelectorAll(sel).forEach((x) => x.addEventListener(ev, (e) => fn(x, e)));
      const trocarNivel = async (fazer) => {
        if (mudancas().length && GC.confirmar && !(await GC.confirmar({ titulo: 'Descartar as mudanças?', texto: 'O que você mudou ainda não foi aplicado. Ao trocar para quem vale, as mudanças se perdem.', sim: 'Descartar e trocar', nao: 'Continuar editando', perigo: true, nota: 'Para guardar, use "Aplicar" antes de trocar.' }))) return;
        fazer();
        carregar(); desenhar();
      };
      on('[data-nivel]', 'click', (b) => {
        if (b.dataset.nivel === nivel) return;
        void trocarNivel(() => {
          nivel = b.dataset.nivel;
          const a = alvoAtual();
          alvo = a && a.opcoes ? a.opcoes[0].id : a ? a.alvo || null : null;
        }).then(() => focar(`[data-nivel="${nivel}"]`));
      });
      on('[data-alvo-sel]', 'change', (s) => { const v = s.value; void trocarNivel(() => { alvo = v; }).then(() => focar('[data-alvo-sel]')); });
      on('[data-vista]', 'click', (b) => { vista = b.dataset.vista; marcar('data-vista', vista); atualizar(true); });
      on('[data-modo]', 'click', (b) => {
        const antes = gradeNoInicio();
        rascunho.modo = b.dataset.modo; marcar('data-modo', rascunho.modo, 'aria-checked');
        if (gradeNoInicio() !== antes) trocarSecaoInicio();
        mudou();
      });
      on('[data-tema]', 'click', (b) => { rascunho.tema = b.dataset.tema; marcar('data-tema', rascunho.tema); mudou(); });
      on('[data-palco]', 'click', (b) => { rascunho.palco = !rascunho.palco; b.setAttribute('aria-checked', String(rascunho.palco)); mudou(); });
      on('[data-aparencia-padrao]', 'click', () => opcoes.agir('aparencia', { nivel: 'pessoal', padrao: true }));
      on('[data-letra]', 'click', (b) => { rascunho.letra = b.dataset.letra; marcar('data-letra', rascunho.letra); mudou(); });
      on('[data-escala]', 'click', (b) => { rascunho.escala = b.dataset.escala; marcar('data-escala', rascunho.escala); mudou(); });
      on('[data-efeitos]', 'click', (b) => { rascunho.efeitos = b.dataset.efeitos; marcar('data-efeitos', rascunho.efeitos); mudou(); });
      on('[data-detalhe]', 'click', (b) => { if (rascunho.travado) return; rascunho.detalhe = b.dataset.detalhe; marcar('data-detalhe', rascunho.detalhe); mudou(); });
      on('[data-chave]', 'click', (b) => {
        const k = b.dataset.chave;
        if (k === 'contraste') rascunho.contraste = rascunho.contraste === 'reforcado' ? 'normal' : 'reforcado';
        else rascunho[k] = !rascunho[k];
        b.setAttribute('aria-checked', String(k === 'contraste' ? rascunho.contraste === 'reforcado' : rascunho[k]));
        mudou();
      });
      on('[data-bloco]', 'click', (b) => {
        const tela = b.dataset.blocoTela;
        const bloco = b.dataset.bloco;
        focoBlocos = tela;
        opcoes.agir('bloco', { tela, bloco, mostrar: b.getAttribute('aria-checked') !== 'true' });
        focar(`[data-bloco-tela="${tela}"][data-bloco="${bloco}"]`);
      });
      ligarBlocos();
      // Barra de aplicar
      on('.pz-descartar', 'click', () => { carregar(); desenhar(); if (GC.avisoDesfazer) GC.avisoDesfazer('Mudanças descartadas.', true); });
      on('.pz-aplicar-btn', 'click', () => {
        const lista = mudancas();
        if (!lista.length) { erro = 'Nada mudou ainda.'; atualizar(); return; }
        // Os blocos da grade vão para a visualização em uso (js/app/telas.js); o resto, para o jeito de usar.
        const inicio = lista.includes('inicio') ? rascunho.inicio.slice() : null;
        // Tema e fundo são da aparência (js/personalizacao.js), não do jeito de usar.
        const aparencia = lista.includes('tema') || lista.includes('palco') ? { tema: lista.includes('tema') ? rascunho.tema : null, palco: lista.includes('palco') ? rascunho.palco : null } : null;
        const doUso = lista.filter((k) => k !== 'tema' && k !== 'palco');
        const soInicio = doUso.length === 1 && !!inicio;
        const soAparencia = !doUso.length;
        const valor = { modo: rascunho.modo, letra: rascunho.letra, escala: rascunho.escala, contraste: rascunho.contraste, explicar: rascunho.explicar, ronda: rascunho.ronda, efeitos: rascunho.efeitos };
        if (!rascunho.travado) valor.detalhe = rascunho.detalhe;
        if (Array.isArray(rascunho.modulos)) valor.modulos = rascunho.modulos;
        if (nivel === 'prefeitura' && !rascunho.boasVindas) valor.boasVindas = false;
        opcoes.agir('salvar', { nivel, alvo, valor, inicio, soInicio, aparencia, soAparencia });
      });
      on('[data-limpar]', 'click', () => opcoes.agir('limpar', { nivel, alvo }));
      on('[data-fluxo]', 'click', () => opcoes.abrirFluxo());
      on('[data-res="canal"]', 'change', (c) => { canalPrevia = c.value; const y = el.scrollTop; desenhar(); el.scrollTop = y; focar('[data-res="canal"]'); });
      const lerResumo = () => ({ canal: el.querySelector('[data-res="canal"]').value, hora: el.querySelector('[data-res="hora"]').value, dias: el.querySelector('[data-res="dias"]').value });
      on('[data-res-salvar]', 'click', () => opcoes.agir('resumo', { resumo: lerResumo() }));
      on('[data-res-parar]', 'click', () => opcoes.agir('resumo', { resumo: null }));
    }
    const focar = (sel) => { const x = el.querySelector(sel); if (x) x.focus(); };

    // Blocos do Início: ligar e desligar, arrastar (mouse) e setas no pegador (teclado). Só a lista de módulos
    // tem o limite de ligados; a grade não tem.
    function ligarBlocos() {
      const lista = el.querySelector('.jt-blocos');
      if (!lista) return;
      const doInicio = lista.dataset.tipo === 'inicio';
      lista.querySelectorAll('[data-liga]').forEach((b) => b.addEventListener('click', () => {
        const ligar = b.getAttribute('aria-checked') !== 'true';
        const ligados = lista.querySelectorAll('[data-liga][aria-checked="true"]').length;
        if (!doInicio && ligar && ligados >= GC.MAX_MODULOS_INICIO) { erro = `Até ${GC.MAX_MODULOS_INICIO} blocos no Início. Desligue um para ligar este.`; atualizar(); return; }
        b.setAttribute('aria-checked', String(ligar));
        lerBlocos(); mudou();
      }));
      let arrastando = null;
      lista.addEventListener('dragstart', (e) => { arrastando = e.target.closest('.jt-bloco'); if (!arrastando) return; arrastando.classList.add('arrastando'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', arrastando.dataset.item); } catch (er) { /* sem dados */ } });
      lista.addEventListener('dragend', () => { if (arrastando) arrastando.classList.remove('arrastando'); arrastando = null; lerBlocos(); mudou(); });
      lista.addEventListener('dragover', (e) => {
        e.preventDefault();
        const sob = e.target.closest('.jt-bloco');
        if (!arrastando || !sob || sob === arrastando) return;
        const r = sob.getBoundingClientRect();
        lista.insertBefore(arrastando, e.clientY < r.top + r.height / 2 ? sob : sob.nextSibling);
      });
      lista.querySelectorAll('.jt-pega').forEach((p) => p.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const li = p.closest('.jt-bloco');
        const outro = e.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling;
        if (!outro) return;
        lista.insertBefore(li, e.key === 'ArrowUp' ? outro : outro.nextSibling);
        p.focus();
        lerBlocos(); mudou();
      }));
    }

    return {
      // extra.blocos (#/jeito/tela:<id>): abre o "Só para mim" com a tela pedida aberta e rola até ela.
      // extra.padroes: os padrões dos outros (#/personalizar/uso); sem ele, "Para mim".
      mostrar(e, extra = {}) {
        estado = e;
        const eraPadroes = padroes;
        padroes = !!extra.padroes;
        if (extra.blocos) { padroes = false; focoBlocos = extra.blocos; }
        const alvos = alvosDaTela();
        if (padroes !== eraPadroes || !alvos.some((a) => a.nivel === nivel)) {
          const a = alvos[0];
          nivel = a ? a.nivel : 'pessoal';
          alvo = a && a.opcoes ? a.opcoes[0].id : a ? a.alvo || null : null;
        }
        carregar(); desenhar();
        const t = extra.blocos ? el.querySelector(`[data-rt-tela="${extra.blocos}"]`) : null;
        if (t) { t.scrollIntoView({ block: 'center' }); const s = t.querySelector('summary'); if (s) s.focus({ preventScroll: true }); }
      },
      // Depois de salvar (ou de outra aba): relê o que vale, sem perder o nível escolhido.
      atualizar(e) { estado = e; const y = el.scrollTop; carregar(); desenhar(); el.scrollTop = y; },
    };
  };
})(window.GC = window.GC || {});
