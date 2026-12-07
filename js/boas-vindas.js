(function (GC) {
  // Primeiro acesso do jeito de usar (docs/specs/2026-11-18-vila-dourada-jeito-de-usar-design.md): três passos em
  // tela cheia, com "Pular" sempre à vista. 1) Qual frase parece mais com você? (os jeitos prontos de
  // js/modulos.js, com "Ajustar o que aparece"); 2) Como prefere ver a tela? (mapa, cartões ou lista);
  // 3) Leitura (tamanho da letra, contraste reforçado e "Explicar os termos"), que vale ao vivo na própria janela.
  // Não grava nada: devolve a escolha em aoConcluir({ jeito, modo, modulos, letra, contraste, explicar }) ou chama
  // aoPular() (e a leitura de antes volta).
  // Estilo em css/boas-vindas.css (classes bv-).
  const esc = (t) => GC.escaparHtml(t);

  // preparando: quem usa está montando o jeito de OUTRA pessoa (Usuários → "Preparar o jeito de usar"): os textos
  // falam dela e a leitura escolhida não fica na tela de quem prepara.
  GC.abrirBoasVindas = function ({ perfil = GC.perfil, usuario = null, uso = {}, demo = false, preparando = false, aoConcluir, aoPular }) {
    const anterior = document.getElementById('bv');
    if (anterior) anterior.remove();
    const disponiveis = GC.modulosDoPerfil(perfil);
    const jeitos = GC.jeitosDoPerfil(perfil);
    let jeito = jeitos.some((j) => j.id === uso.jeito) ? uso.jeito : GC.jeitoInicial(perfil, usuario);
    if (!jeitos.some((j) => j.id === jeito)) jeito = jeitos[0].id;
    let { modo, modulos, letra, explicar } = GC.aplicarJeito(jeito, perfil);
    let contraste = uso.contraste || 'normal';
    // Quem já escolheu antes começa com o que tem.
    if (Array.isArray(uso.modulos)) modulos = GC.modulosEscolhidos(uso, perfil, usuario);
    const doPessoal = (k) => uso.origem && uso.origem[k] === 'pessoal';
    if (uso.modo && doPessoal('modo')) modo = uso.modo;
    if (doPessoal('letra')) letra = uso.letra;
    if (doPessoal('explicar')) explicar = uso.explicar;
    // A leitura vale ao vivo enquanto a janela está aberta; ao pular, volta a de antes.
    const h = document.documentElement;
    const leituraAntes = { letra: h.dataset.letra, contraste: h.dataset.contraste, explicar: h.dataset.explicar };
    const verLeitura = () => { if (GC.aplicarLeitura) GC.aplicarLeitura({ letra, contraste, explicar }); };
    const voltarLeitura = () => {
      ['letra', 'contraste', 'explicar'].forEach((k) => { if (leituraAntes[k] == null) delete h.dataset[k]; else h.dataset[k] = leituraAntes[k]; });
    };
    const TOTAL = 3;
    let passo = 1;
    let ajustando = false;
    const foco = document.activeElement;

    const raiz = document.createElement('div');
    raiz.id = 'bv';
    raiz.className = 'bv';
    raiz.setAttribute('role', 'dialog');
    raiz.setAttribute('aria-modal', 'true');
    raiz.setAttribute('aria-labelledby', 'bv-tit');
    document.body.appendChild(raiz);

    function fechar() {
      document.removeEventListener('keydown', tecla);
      raiz.remove();
      if (foco && foco.focus) try { foco.focus(); } catch (e) { /* sem foco */ }
    }
    function pular() { voltarLeitura(); fechar(); if (aoPular) aoPular(); }
    function tecla(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); pular(); } }
    document.addEventListener('keydown', tecla);

    const primeiroNome = usuario && usuario.nome ? usuario.nome.split(' ')[0] : '';

    function passo1() {
      const marcados = new Set(modulos);
      const cabeca = preparando
        ? `<h2 id="bv-tit" class="bv-tit">Qual frase parece mais com ${esc(primeiroNome || 'a pessoa')}?</h2>
        <p class="bv-sub">Você está preparando a tela de ${esc(usuario ? usuario.nome : '')}. Ela entra direto nesse jeito e pode mudar depois.</p>`
        : `<h2 id="bv-tit" class="bv-tit">${primeiroNome ? `${esc(primeiroNome)}, qual` : 'Qual'} frase parece mais com você?</h2>
        <p class="bv-sub">Assim o painel mostra primeiro o que você mais usa. Você pode mudar isso quando quiser.</p>`;
      return `${cabeca}
        <div class="bv-jeitos" role="radiogroup" aria-label="Jeito de usar">
          ${jeitos.map((j) => `<button type="button" class="bv-jeito${j.id === jeito ? ' ativo' : ''}" role="radio" aria-checked="${j.id === jeito}" data-jeito="${esc(j.id)}">
            <i class="ti ti-${esc(j.icone)}" aria-hidden="true"></i>
            <b>${esc(GC.fraseDoJeito(j, perfil))}</b>
            <small>${esc(j.efeito)}</small>
          </button>`).join('')}
        </div>
        <button type="button" class="bv-ajustar" data-ajustar aria-expanded="${ajustando}"><i class="ti ti-adjustments" aria-hidden="true"></i> ${ajustando ? 'Esconder a lista' : 'Ajustar o que aparece'}</button>
        ${ajustando ? `<div class="bv-modulos" aria-label="O que aparece na sua tela">
          <p class="bv-dica">Toque para marcar ou desmarcar. A ordem é a do toque (até ${GC.MAX_MODULOS_INICIO}).</p>
          ${disponiveis.map((m) => `<button type="button" class="bv-modulo${marcados.has(m.id) ? ' ativo' : ''}" aria-pressed="${marcados.has(m.id)}" data-modulo="${esc(m.id)}">
            <span class="bv-mod-ordem" aria-hidden="true">${marcados.has(m.id) ? modulos.indexOf(m.id) + 1 : ''}</span>
            <span class="bv-mod-txt"><b><span aria-hidden="true">${m.emoji}</span> ${esc(GC.nomeDoModulo(m, perfil))}</b><small>${esc(m.descricao)}</small></span>
          </button>`).join('')}
        </div>` : ''}`;
    }

    // Prévia desenhada (não é captura de tela).
    const previaMapa = '<span class="bv-pv bv-pv-mapa" aria-hidden="true"><i class="bv-pv-pino p1"></i><i class="bv-pv-pino p2"></i><i class="bv-pv-pino p3"></i><i class="bv-pv-painel"></i></span>';
    const previaCartoes = '<span class="bv-pv bv-pv-cartoes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>';
    const previaLista = '<span class="bv-pv bv-pv-lista" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
    function passo2() {
      const opcao = (id, titulo, texto, previa) => `<button type="button" class="bv-modo${modo === id ? ' ativo' : ''}" role="radio" aria-checked="${modo === id}" data-modo="${id}">
        ${previa}<b>${titulo}</b><small>${texto}</small></button>`;
      return `<h2 id="bv-tit" class="bv-tit">Como prefere ver a tela?</h2>
        <p class="bv-sub">Já vem marcado o que combina com a sua escolha. Dá para trocar depois, em "Mudar a minha tela".</p>
        <div class="bv-modos" role="radiogroup" aria-label="Modo de tela">
          ${opcao('mapa', 'Com o mapa', 'A cidade no centro, com os pinos e os painéis por cima. Bom para acompanhar tudo ao mesmo tempo.', previaMapa)}
          ${opcao('cartoes', 'Em cartões', 'Um cartão grande para cada coisa que você escolheu. Mais simples, sem mapa à vista.', previaCartoes)}
          ${opcao('lista', 'Só o que fazer hoje', 'Uma lista do que precisa de você agora, com um botão em cada item. O mais simples.', previaLista)}
        </div>`;
    }

    const LETRAS = [['normal', 'Normal'], ['grande', 'Grande'], ['maior', 'Maior']];
    function passo3() {
      const chave = (id, titulo, texto, ligado) => `<button type="button" class="bv-chave" role="switch" aria-checked="${ligado}" data-chave="${id}">
        <span class="bv-chave-txt"><b>${titulo}</b><small>${texto}</small></span><span class="bv-chave-trilho" aria-hidden="true"><i></i></span></button>`;
      return `<h2 id="bv-tit" class="bv-tit">Como fica melhor para ler?</h2>
        <p class="bv-sub">Escolha e veja aqui mesmo. Vale para as telas, as gavetas e esta janela; o mapa continua igual.</p>
        <p class="bv-rot" id="bv-letra-rot">Tamanho da letra</p>
        <div class="bv-letras" role="radiogroup" aria-labelledby="bv-letra-rot">
          ${LETRAS.map(([id, nome]) => `<button type="button" class="bv-letra bv-letra-${id}${letra === id ? ' ativo' : ''}" role="radio" aria-checked="${letra === id}" data-letra="${id}"><span aria-hidden="true">Aa</span> ${nome}</button>`).join('')}
        </div>
        <p class="bv-exemplo">Exemplo: a Secretaria de Saúde tem 2 ocorrências que precisam de você hoje.</p>
        <div class="bv-chaves">
          ${chave('contraste', 'Contraste reforçado', 'Textos e bordas mais escuros, mais fáceis de ver.', contraste === 'reforcado')}
          ${chave('explicar', 'Explicar os termos', 'Um "?" ao lado de palavras como empenhado, aditivo e SLA, com o que elas querem dizer.', !!explicar)}
        </div>`;
    }

    // O botão de seguir diz o próximo passo (verbo + objeto, nunca "Continuar").
    function rotuloSeguir() {
      if (passo === 1) return 'Escolher a tela';
      if (passo === 2) return 'Ajustar a leitura';
      return preparando ? `Preparar a tela de ${primeiroNome || 'a pessoa'}` : 'Abrir o painel';
    }

    function desenhar() {
      raiz.innerHTML = `<div class="bv-caixa">
        <div class="bv-barra">
          <span class="bv-passo">Passo ${passo} de ${TOTAL}</span>
          <button type="button" class="bv-pular" data-pular>Pular o passo a passo</button>
        </div>
        <div class="bv-corpo">${passo === 1 ? passo1() : passo === 2 ? passo2() : passo3()}</div>
        <div class="bv-pe">
          ${passo > 1 ? '<button type="button" class="bv-voltar" data-voltar><i class="ti ti-arrow-left" aria-hidden="true"></i> Voltar</button>' : '<span></span>'}
          <button type="button" class="bv-seguir" data-seguir>${esc(rotuloSeguir())}</button>
        </div>
        ${demo ? '<p class="bv-demo">Demonstração: as escolhas ficam só neste navegador.</p>' : ''}
      </div>`;
      raiz.querySelector('[data-pular]').onclick = pular;
      raiz.querySelectorAll('[data-jeito]').forEach((b) => { b.onclick = () => { jeito = b.dataset.jeito; ({ modo, modulos, letra, explicar } = GC.aplicarJeito(jeito, perfil)); verLeitura(); desenhar(); focar(`[data-jeito="${jeito}"]`); }; });
      raiz.querySelectorAll('[data-letra]').forEach((b) => { b.onclick = () => { letra = b.dataset.letra; verLeitura(); desenhar(); focar(`[data-letra="${letra}"]`); }; });
      raiz.querySelectorAll('[data-chave]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.chave === 'contraste') contraste = contraste === 'reforcado' ? 'normal' : 'reforcado';
          else explicar = !explicar;
          verLeitura(); desenhar(); focar(`[data-chave="${b.dataset.chave}"]`);
        };
      });
      const aj = raiz.querySelector('[data-ajustar]');
      if (aj) aj.onclick = () => { ajustando = !ajustando; desenhar(); focar('[data-ajustar]'); };
      raiz.querySelectorAll('[data-modulo]').forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.modulo;
          if (modulos.includes(id)) modulos = modulos.filter((x) => x !== id);
          else if (modulos.length < GC.MAX_MODULOS_INICIO) modulos = [...modulos, id];
          desenhar(); focar(`[data-modulo="${id}"]`);
        };
      });
      raiz.querySelectorAll('[data-modo]').forEach((b) => { b.onclick = () => { modo = b.dataset.modo; desenhar(); focar(`[data-modo="${modo}"]`); }; });
      const voltar = raiz.querySelector('[data-voltar]');
      if (voltar) voltar.onclick = () => { passo -= 1; desenhar(); focar('[data-seguir]'); };
      raiz.querySelector('[data-seguir]').onclick = () => {
        if (passo < TOTAL) { passo += 1; desenhar(); focar(passo === 2 ? '.bv-modo.ativo' : '.bv-letra.ativo'); return; }
        if (preparando) voltarLeitura(); // a leitura escolhida é da outra pessoa
        fechar();
        aoConcluir({ jeito, modo, modulos: modulos.slice(), letra, contraste, explicar: !!explicar });
      };
    }
    const focar = (sel) => { const x = raiz.querySelector(sel); if (x) x.focus(); };
    desenhar();
    focar('.bv-jeito.ativo');
    return { fechar };
  };
})(window.GC = window.GC || {});
