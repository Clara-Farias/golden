(function (GC) {
  // Voz da Maia (spec: docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md, fase 4), nas três
  // conversas: o painel (#chat-form), o Portal do Cidadão (#p-maia-form) e o portal do servidor (#sv-maia-form).
  // - Microfone: o reconhecimento de fala do navegador, em pt-BR. O texto aparece no campo e vai quando a pessoa
  //   para de falar. Sem suporte (Firefox), o botão não aparece. No Chrome o áudio passa pelo servidor do Google
  //   (a privacidade.html diz isso).
  // - Alto-falante: lê as respostas que chegam depois de uma pergunta (nunca as restauradas). A escolha fica em
  //   gc.maia.voz, só neste aparelho.
  // - GC.falaMaia é a única dona da fala: quem começa a falar avisa quem estava falando (o player do resumo em
  //   áudio, em js/chat.js, usa a mesma).
  const temJanela = typeof window !== 'undefined';
  const sintese = temJanela && window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
  const Reconhecer = temJanela ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;
  const CHAVE = 'gc.maia.voz';
  const ic = (nome) => (GC.icone ? GC.icone(nome) : `<i class="ti ti-${nome}" aria-hidden="true"></i>`);

  // Tira a última palavra (cortada no meio) e os espaços antes dela; sem espaço, fica como está.
  // O texto chega com os espaços já reduzidos a ' '. Sem regex: a de antes retrocedia em texto longo.
  const semPalavraCortada = (s) => {
    let i = s.lastIndexOf(' ');
    if (i < 0) return s;
    while (i > 0 && s[i - 1] === ' ') i--;
    return s.slice(0, i);
  };

  // Texto que vai para a voz: sem fontes, selos e botões; com o nome da assistente da Personalização.
  GC.textoParaFala = function (el, max = 700) {
    if (!el) return '';
    const c = el.cloneNode(true);
    c.querySelectorAll('button, .autor, details, svg, canvas, script, style, img, .maia-rosto, [class*="fonte"], [class*="selo"], [class*="acoes"], [class*="dados-de"], .msg-meta, .p-so-leitor, .sv-so-leitor').forEach((x) => x.remove());
    let t = (c.textContent || '').replace(/\s+/g, ' ').trim();
    if (GC.textoAssistente) t = GC.textoAssistente(t);
    return t.length > max ? `${semPalavraCortada(t.slice(0, max))}…` : t;
  };

  // A dona da fala. falar(texto, { aoFim }) para quem estava falando (o aoFim dele roda) e começa.
  let atual = null; // { u, aoFim }
  const encerrar = () => { const a = atual; atual = null; if (a && a.aoFim) a.aoFim(); };
  GC.falaMaia = {
    suportada: !!sintese,
    vozPtBR() {
      if (!sintese) return null;
      const vozes = sintese.getVoices();
      return vozes.find((v) => /^pt(-|_)BR/i.test(v.lang)) || vozes.find((v) => /^pt/i.test(v.lang)) || null;
    },
    falar(texto, { aoFim = null, rate = 1.02 } = {}) {
      if (!sintese || !texto) return false;
      encerrar();
      sintese.cancel();
      const u = new window.SpeechSynthesisUtterance(texto);
      u.lang = 'pt-BR';
      const voz = GC.falaMaia.vozPtBR();
      if (voz) u.voice = voz;
      u.rate = rate;
      const dona = { u, aoFim };
      atual = dona;
      const fim = () => { if (atual === dona) encerrar(); };
      u.onend = fim;
      u.onerror = fim;
      sintese.speak(u);
      return true;
    },
    parar() { if (!sintese) return; encerrar(); sintese.cancel(); },
    pausar() { if (sintese && atual) sintese.pause(); },
    retomar() { if (sintese && atual) sintese.resume(); },
    pausada: () => !!(sintese && sintese.paused),
    falando: () => !!atual,
  };

  const lerEscolha = () => { try { return window.localStorage.getItem(CHAVE) === 'ligada'; } catch (e) { return false; } };
  const gravarEscolha = (v) => { try { if (v) window.localStorage.setItem(CHAVE, 'ligada'); else window.localStorage.removeItem(CHAVE); } catch (e) { /* sem armazenamento */ } };

  const ERROS_MICROFONE = {
    'not-allowed': 'O navegador não deixou usar o microfone. Libere o microfone no cadeado ao lado do endereço e toque de novo.',
    'service-not-allowed': 'O navegador não deixou usar o microfone. Libere o microfone no cadeado ao lado do endereço e toque de novo.',
    'no-speech': 'Não ouvi nada. Toque no microfone e fale de novo.',
    'audio-capture': 'Não achei um microfone neste aparelho. Confira se ele está ligado e toque de novo.',
    network: 'Sem conexão para entender a fala agora. Escreva a pergunta ou tente de novo daqui a pouco.',
  };

  // Liga a voz numa conversa. form, campo, log: os elementos; resposta: seletor das mensagens da Maia.
  GC.ligarVozMaia = function ({ form, campo, log, resposta }) {
    if (!form || !campo || form.dataset.vozLigada) return null;
    // Perfil sem a permissão maia.voz (tela #/governanca): sem os botões.
    if (GC.perfil && GC.pode && !GC.pode('maia.voz', null)) return null;
    form.dataset.vozLigada = '1';
    const enviar = form.querySelector('[type="submit"]');
    const erro = document.createElement('p');
    erro.className = 'voz-erro';
    erro.setAttribute('role', 'alert');
    erro.hidden = true;
    form.after(erro);
    const mostrarErro = (t) => { erro.textContent = t || ''; erro.hidden = !t; };
    campo.addEventListener('input', () => mostrarErro(''));

    // ---- alto-falante ----
    let ligada = lerEscolha() && !!sintese;
    let aguardando = false; // só lê o que chega depois de uma pergunta
    const lidas = new WeakSet();
    let botaoVoz = null;
    if (sintese && log) {
      botaoVoz = document.createElement('button');
      botaoVoz.type = 'button';
      botaoVoz.className = 'voz-btn voz-falar';
      const marcar = () => {
        botaoVoz.setAttribute('aria-pressed', String(ligada));
        botaoVoz.setAttribute('aria-label', ligada ? 'Parar de ler as respostas em voz alta' : 'Ler as respostas em voz alta');
        botaoVoz.innerHTML = ic(ligada ? 'volume' : 'volume-off');
      };
      marcar();
      botaoVoz.addEventListener('click', () => {
        ligada = !ligada;
        gravarEscolha(ligada);
        if (!ligada) GC.falaMaia.parar();
        marcar();
      });
      form.insertBefore(botaoVoz, enviar);
      form.addEventListener('submit', () => { aguardando = true; GC.falaMaia.parar(); });
      // Lê a última resposta quando ela para de mudar (as respostas do painel chegam aos poucos).
      let espera = null;
      new MutationObserver(() => {
        if (!ligada || !aguardando) return;
        clearTimeout(espera);
        espera = setTimeout(() => {
          const todas = log.querySelectorAll(resposta);
          const ultima = todas[todas.length - 1];
          if (!ultima || lidas.has(ultima) || ultima.classList.contains('msg-restaurada')) return;
          lidas.add(ultima);
          aguardando = false;
          GC.falaMaia.falar(GC.textoParaFala(ultima));
        }, 900);
      }).observe(log, { childList: true, subtree: true, characterData: true });
    }

    // ---- microfone ----
    if (Reconhecer) {
      const mic = document.createElement('button');
      mic.type = 'button';
      mic.className = 'voz-btn voz-mic';
      mic.setAttribute('aria-pressed', 'false');
      mic.setAttribute('aria-label', 'Falar a pergunta');
      mic.innerHTML = ic('microphone');
      form.insertBefore(mic, enviar);
      let rec = null;
      let ouvido = '';
      const parar = () => { if (rec) { try { rec.stop(); } catch (e) { /* já parou */ } } };
      const estado = (ouvindo) => {
        mic.setAttribute('aria-pressed', String(ouvindo));
        mic.setAttribute('aria-label', ouvindo ? 'Parar de ouvir' : 'Falar a pergunta');
        mic.classList.toggle('ouvindo', ouvindo);
        mic.innerHTML = ic(ouvindo ? 'player-stop' : 'microphone');
      };
      mic.addEventListener('click', () => {
        if (rec) { parar(); return; }
        mostrarErro('');
        GC.falaMaia.parar();
        rec = new Reconhecer();
        rec.lang = 'pt-BR';
        rec.interimResults = true;
        rec.continuous = false;
        ouvido = '';
        rec.onresult = (e) => {
          ouvido = Array.from(e.results).map((r) => r[0].transcript).join(' ').trim();
          campo.value = ouvido;
        };
        rec.onerror = (e) => { mostrarErro(ERROS_MICROFONE[e.error] || 'Não deu para ouvir agora. Escreva a pergunta ou toque de novo.'); };
        rec.onend = () => {
          rec = null;
          estado(false);
          // A pessoa parou de falar: a pergunta vai.
          if (ouvido) { if (form.requestSubmit) form.requestSubmit(enviar || undefined); else if (enviar) enviar.click(); }
          else campo.focus();
        };
        try { rec.start(); estado(true); } catch (e) { rec = null; mostrarErro(ERROS_MICROFONE['audio-capture']); }
      });
    }
    return { falando: () => GC.falaMaia.falando() };
  };

  // As três conversas: liga a que existir na página.
  const CONVERSAS = [
    { form: 'chat-form', campo: 'chat-input', log: 'chat-mensagens', resposta: '.msg.ia' },
    { form: 'p-maia-form', campo: 'p-maia-campo', log: 'p-maia-log', resposta: '.pm-msg.pm-dela' },
    { form: 'sv-maia-form', campo: 'sv-maia-campo', log: 'sv-maia-log', resposta: '.sv-maia-msg.dela' },
  ];
  function ligarTodas() {
    CONVERSAS.forEach((c) => {
      const $ = (id) => document.getElementById(id);
      GC.ligarVozMaia({ form: $(c.form), campo: $(c.campo), log: $(c.log), resposta: c.resposta });
    });
  }
  if (temJanela && typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarTodas);
    else ligarTodas();
  }
})(window.GC = window.GC || {});
