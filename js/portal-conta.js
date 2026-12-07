(function (GC) {
  // Conta, avisos e ouvidoria no Portal do Cidadão (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // Telas na folha #p-folha, seção #aba-conta (js/portal-cidadao.js chama GC.criarPortalConta e passa a rota):
  //   #/entrar                    escolher a pessoa da demonstração ou criar uma conta de teste
  //   #/conta                     Minha conta: avisos, meus pedidos, minhas manifestações, sair, apagar meus dados
  //   #/ouvidoria[/<tipo>]        manifestação em dois passos (sobre o quê → o que aconteceu)
  //   #/ouvidoria/<protocolo>     situação, linha do tempo, resposta da secretaria e avaliação
  //   #/transparencia/obra/<id>   ficha pública da obra (js/portal-transparencia.js)
  // A conta (GC.contaCidadao) mora só neste aparelho; o registro da ouvidoria (GC.ouvidoria) é o do painel.
  // Nada responde sozinho: a manifestação só chega à secretaria; com ?simular=1 e sem painel aberto, a secretaria
  // simulada responde (GC.simularOuvidoria).
  const PRESENCA_VALE_MS = 45000;
  const CHEGA_APOS_MS = 3000;

  // ctx: { $, esc, ic, toast, bairroAtual, definirBairro, aoMudar, verObraNoMapa }
  GC.criarPortalConta = function (ctx) {
    const { $, esc, ic, toast } = ctx;
    const conta = GC.contaCidadao;
    const ov = GC.ouvidoria;
    const pd = GC.pedidos;
    const cidade = GC.cidade ? GC.cidade.id : 'media';
    const el = () => $('aba-conta');
    const bairros = () => GC.data.bairros.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const nomeBairro = (id) => (GC.data.bairros.find((b) => b.id === id) || { nome: '' }).nome;
    const sec = (area) => GC.secretariaDaArea(area);
    const dia = (t) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
    const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const simular = /[?&]simular=1\b/.test(location.search);
    const painelAberto = () => { try { return Date.now() - Number(localStorage.getItem(`gc.presenca.${cidade}.painel`) || 0) < PRESENCA_VALE_MS; } catch (e) { return false; } };
    let rota = [];
    let form = null; // ouvidoria: { passo, tipo, area, assunto, bairroId, texto, anonima, erro, enviado }
    let confirmarApagar = false;
    const enviadasAqui = new Set(); // protocolos mandados nesta visita (a anônima mostra o texto só aqui)

    const cab = (titulo, sub, extra = '') => `<div class="p-cab">${extra}<h1 id="t-folha" tabindex="-1">${esc(titulo)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
    const avisoMemoria = () => (conta.persistente ? '' : `<p class="pc-aviso">${ic('alert-circle')} Este navegador não guarda dados (modo privado): a conta vale só nesta visita.</p>`);
    const primeiroNome = (c) => String(c.nome).split(' ')[0];

    // ---------- topo: "Entrar" ou o nome com os avisos não lidos ----------
    function atualizarTopo() {
      const b = $('p-conta');
      if (!b) return;
      const c = conta.atual();
      const n = c ? GC.notificacoesCidadao(c).naoLidas : 0;
      b.href = c ? '#/conta' : '#/entrar';
      b.innerHTML = c ? `${ic('user-circle')} <span>${esc(primeiroNome(c))}</span>${n ? `<b class="pc-badge" aria-hidden="true">${n}</b>` : ''}` : `${ic('login-2')} <span>Entrar</span>`;
      b.setAttribute('aria-label', c ? `Minha conta: ${c.nome}${n ? `, ${n} ${n === 1 ? 'aviso novo' : 'avisos novos'}` : ''}` : 'Entrar com a conta da Prefeitura');
    }

    // ---------- entrar ----------
    function htmlEntrar() {
      const c = conta.atual();
      const testes = conta.contasDeTeste();
      return `${cab('Entrar com a conta da Prefeitura', 'Demonstração: escolha quem você é. Sem senha, sem CPF, sem e-mail.', `<p class="pc-selo">${ic('presentation')} Demonstração</p>`)}
        ${c ? `<p class="pc-aviso">${ic('user-check')} Você já está como <b>${esc(c.nome)}</b>. <a class="p-link" href="#/conta">Ir para Minha conta</a></p>` : ''}
        <section class="p-card" aria-labelledby="t-pc-pessoas">
          <h2 id="t-pc-pessoas">${ic('users')} Moradores da demonstração</h2>
          <ul class="pc-pessoas">${conta.pessoas().map((p) => `<li><button type="button" class="pc-pessoa" data-pc-entrar="${esc(p.id)}">
            <span class="pc-avatar" aria-hidden="true">${esc(p.nome.split(' ').map((x) => x[0]).slice(0, 2).join(''))}</span>
            <span><b>${esc(p.nome)}</b><small>${esc(nomeBairro(p.bairroId))} · ${esc(p.sobre)}</small></span>${ic('arrow-right')}</button></li>`).join('')}
            ${testes.map((p) => `<li><button type="button" class="pc-pessoa" data-pc-entrar="${esc(p.id)}"><span class="pc-avatar teste" aria-hidden="true">${ic('user')}</span>
              <span><b>${esc(p.nome)}</b><small>${esc(nomeBairro(p.bairroId))} · conta de teste deste aparelho</small></span>${ic('arrow-right')}</button></li>`).join('')}</ul>
        </section>
        <section class="p-card" aria-labelledby="t-pc-teste">
          <h2 id="t-pc-teste">${ic('user-plus')} Criar uma conta de teste</h2>
          <form class="pc-form" data-pc-form="teste">
            <label class="p-campo">Seu nome <input name="nome" maxlength="40" autocomplete="name" required></label>
            <label class="p-campo">Seu bairro <select name="bairroId" required><option value="">Escolha…</option>${bairros().map((b) => `<option value="${b.id}"${b.id === ctx.bairroAtual() ? ' selected' : ''}>${esc(b.nome)}</option>`).join('')}</select></label>
            <p class="pp-erro" role="alert"></p>
            <button type="submit" class="p-btn">${ic('login-2')} Criar e entrar</button>
          </form>
        </section>
        <p class="pc-privacidade">${ic('lock')} A conta fica só neste aparelho. O que você manda à Prefeitura leva um código no lugar do seu nome. <a class="p-link" href="privacidade.html">Como cuidamos dos seus dados</a></p>
        ${avisoMemoria()}`;
    }

    // ---------- Minha conta ----------
    const chipPedido = (p) => `<span class="pp-chip ${esc(p.situacao)}">${esc(GC.SITUACOES_PEDIDO[p.situacao])}</span>`;
    const chipOuv = (m) => `<span class="pc-chip ${esc(m.situacao)}">${esc(GC.SITUACOES_OUVIDORIA[m.situacao])}</span>`;
    function htmlConta() {
      const c = conta.atual();
      if (!c) return htmlEntrar();
      const n = GC.notificacoesCidadao(c);
      const pedidos = pd ? pd.daConta(c.id) : [];
      const manif = ov ? ov.daConta(c.id) : [];
      const tipoNome = (id) => (GC.tipoPedido(id) || { nome: id }).nome;
      return `${cab(`Olá, ${primeiroNome(c)}`, `${nomeBairro(c.bairroId)} · conta da Prefeitura (demonstração)`)}
        <section class="p-card" aria-labelledby="t-pc-avisos">
          <div class="p-card-cab"><h2 id="t-pc-avisos">${ic('bell')} Avisos para você${n.naoLidas ? ` <span class="pc-badge">${n.naoLidas}</span>` : ''}</h2>
            ${n.naoLidas ? '<button type="button" class="p-link" data-pc="lidas">Marcar todos como lidos</button>' : ''}</div>
          ${n.avisos.length ? `<ul class="pc-avisos">${n.avisos.map((a) => `<li class="${a.lida ? 'lida' : 'nova'}"><a href="${esc(a.href)}" data-pc-aviso="${esc(a.chave)}">
            <span class="pc-aviso-ic">${ic(a.icone)}</span><span><b>${esc(a.texto)}</b><small>${esc(quando(a.t))}${a.lida ? '' : ' · novo'}</small></span>${ic('chevron-right')}</a></li>`).join('')}</ul>`
            : `<p class="p-vazio">${ic('bell-off')} Nenhum aviso agora. Quando um pedido ou uma manifestação sua andar, aparece aqui.</p>`}
        </section>
        <section class="p-card" aria-labelledby="t-pc-pedidos">
          <div class="p-card-cab"><h2 id="t-pc-pedidos">${ic('tool')} Meus pedidos</h2><a class="p-link" href="#/pedir">${ic('plus')} Pedir um reparo</a></div>
          ${pedidos.length ? `<ul class="pp-lista">${pedidos.map((m) => `<li><a class="pp-item" href="#/pedidos/${esc(m.protocolo)}"><span class="pp-item-ic">${ic((GC.tipoPedido(m.ponto.tipo) || { icone: 'tool' }).icone)}</span>
            <span class="pp-item-txt"><b>${esc(tipoNome(m.ponto.tipo))} · ${esc(nomeBairro(m.ponto.bairroId))}</b><small>Protocolo ${esc(m.protocolo)} · ${esc(m.ponto.detalhe || '')}</small></span>${chipPedido(m.ponto)}</a></li>`).join('')}</ul>`
            : `<p class="p-vazio">${ic('clipboard-list')} Nenhum pedido de reparo ainda. Peça um reparo e acompanhe cada passo por aqui.</p>`}
        </section>
        ${htmlFase2(c)}
        ${GC.avisosCelular ? (() => { const i = GC.avisosCelular.daConta(c.id); return `<section class="p-card" aria-labelledby="t-pc-cel"><div class="p-card-cab"><h2 id="t-pc-cel">${ic('device-mobile-message')} Avisos no celular</h2><a class="p-link" href="#/avisos-celular">${i ? 'Ver mensagens e mudar' : 'Quero receber'}</a></div>
          <p>${i ? `Você recebe por ${esc(i.canais.map((x) => GC.CANAIS_AVISO_CELULAR[x]).join(' e '))} para ${esc(i.bairros.map(nomeBairro).join(', '))} (simulado).` : 'Receba os avisos do seu bairro por SMS ou WhatsApp (simulado).'}</p></section>`; })() : ''}
        <section class="p-card" aria-labelledby="t-pc-manif">
          <div class="p-card-cab"><h2 id="t-pc-manif">${ic('message-chatbot')} Minhas manifestações</h2><a class="p-link" href="#/ouvidoria">${ic('plus')} Falar com a ouvidoria</a></div>
          ${manif.length ? `<ul class="pp-lista">${manif.map((m) => `<li><a class="pp-item" href="#/ouvidoria/${esc(m.protocolo)}"><span class="pp-item-ic pc-ic-ouv">${ic(GC.TIPOS_OUVIDORIA[m.tipo].icone)}</span>
            <span class="pp-item-txt"><b>${esc(GC.TIPOS_OUVIDORIA[m.tipo].nome)}: ${esc(m.assunto)}</b><small>${esc(m.protocolo)} · ${esc(sec(m.area))}</small>${m.situacao === 'respondida' ? '<small><strong class="pp-avaliar">Avalie a resposta</strong></small>' : ''}</span>${chipOuv(m)}</a></li>`).join('')}</ul>`
            : `<p class="p-vazio">${ic('message-2')} Nenhuma manifestação ainda. Reclamação, elogio ou sugestão vão à ouvidoria e a resposta chega aqui.</p>`}
        </section>
        <section class="p-card pc-pe" aria-label="Sair ou apagar a conta">
          <div class="pp-pe"><button type="button" class="p-btn p-btn-sec" data-pc="sair">${ic('logout')} Sair</button>
            <button type="button" class="p-btn p-btn-sec pc-apagar" data-pc="apagar">${ic('trash')} ${confirmarApagar ? 'Toque de novo para apagar' : 'Apagar meus dados deste aparelho'}</button></div>
          ${confirmarApagar ? `<p class="pc-aviso" role="alert">${ic('alert-triangle')} A conta some deste aparelho. O que você já mandou continua na Prefeitura, mas sem o seu código: não dá mais para acompanhar por aqui.</p>` : ''}
          <p class="pc-privacidade">${ic('lock')} A Prefeitura vê só um código (não o seu nome) nos seus pedidos e manifestações. <a class="p-link" href="privacidade.html">Privacidade</a></p>
        </section>
        ${avisoMemoria()}`;
    }

    // Fase 2: os agendamentos abertos e as inscrições na creche da conta.
    function htmlFase2(c) {
      const ag = GC.agendamentos;
      const cr = GC.creche;
      if (!ag || !cr) return '';
      const ags = ag.daConta(c.id).filter(ag.aberto);
      const ins = cr.daConta(c.id).filter(cr.aberta);
      const diaBr = (iso) => iso.split('-').reverse().join('/');
      const cmei = (id) => (GC.cmeisCreche().find((x) => x.id === id) || { nome: id }).nome;
      return `<section class="p-card" aria-labelledby="t-pc-ag">
          <div class="p-card-cab"><h2 id="t-pc-ag">${ic('calendar-time')} Meus agendamentos</h2><a class="p-link" href="#/agendar">${ic('plus')} Agendar</a></div>
          ${ags.length ? `<ul class="pp-lista">${ags.map((a) => { const s = GC.SERVICOS_AGENDA[a.servico]; const u = GC.unidadeDeAgenda(a.servico, a.unidadeId) || { nome: '' };
            return `<li><a class="pp-item" href="#/agendamentos/${esc(a.protocolo)}"><span class="pp-item-ic pc-ic-ouv">${ic(s.icone)}</span><span class="pp-item-txt"><b>${esc(s.nome)} · ${esc(u.nome)}</b><small>${esc(diaBr(a.dia))} às ${esc(a.horario.replace(':', 'h'))} · ${esc(a.protocolo)}</small></span><span class="pc-chip na_secretaria">Marcado</span></a></li>`; }).join('')}</ul>`
            : `<p class="p-vazio">${ic('calendar')} Nenhum atendimento marcado. Agende na unidade e no horário que servem para você.</p>`}
        </section>
        ${(() => {
          const mts = GC.matriculas ? GC.matriculas.daConta(c.id).filter((p) => p.situacao !== 'cancelado') : [];
          if (!mts.length) return '';
          const SIT = { recebido: ['na_secretaria', 'Esperando resposta'], documento: ['respondida', 'Falta documento'], vaga_confirmada: ['encerrada', 'Vaga confirmada'], outra_escola: ['respondida', 'Vaga em outra escola'], lista_espera: ['', 'Lista de espera'] };
          return `<section class="p-card" aria-labelledby="t-pc-mt"><div class="p-card-cab"><h2 id="t-pc-mt">${ic('school')} Matrícula</h2><a class="p-link" href="#/matricula">${ic('plus')} Pedir vaga</a></div>
            <ul class="pp-lista">${mts.map((p) => { const et = GC.matriculasRede.etapaDe(p.etapa); const [cls, rot] = SIT[p.situacao] || ['', p.situacao]; const esc1 = ((GC.data.educacao.escolas || []).find((e) => e.id === (p.escolaId || p.opcoes[0])) || { nome: '' }).nome;
              return `<li><a class="pp-item" href="#/matricula/${esc(p.protocolo)}"><span class="pp-item-ic pc-ic-ouv">${ic('school')}</span><span class="pp-item-txt"><b>${esc(et ? et.nome : p.etapa)} · ${esc(esc1)}</b><small>${esc(p.protocolo)}</small></span><span class="pc-chip ${cls}">${esc(rot)}</span></a></li>`; }).join('')}</ul></section>`;
        })()}
        ${ins.length ? `<section class="p-card" aria-labelledby="t-pc-creche"><div class="p-card-cab"><h2 id="t-pc-creche">${ic('baby-carriage')} Creche</h2><a class="p-link" href="#/creche">Ver a fila</a></div>
          <ul class="pp-lista">${ins.map((i) => { const p = cr.posicao(i.protocolo); return `<li><a class="pp-item" href="#/creche"><span class="pp-item-ic pc-ic-ouv">${ic('baby-carriage')}</span><span class="pp-item-txt"><b>${p ? `${p.posicao}º na fila` : 'Na fila'} · ${esc(cmei(i.cmeis[0]))}</b><small>${esc(GC.FAIXAS_CRECHE[i.faixa].nome)} · ${esc(i.protocolo)}</small></span></a></li>`; }).join('')}</ul></section>` : ''}`;
    }

    // ---------- ouvidoria: formulário ----------
    const novoForm = (tipo) => {
      const c = conta.atual();
      return { passo: 'sobre', tipo: GC.TIPOS_OUVIDORIA[tipo] ? tipo : null, area: '', assunto: '', bairroId: (c && c.bairroId) || ctx.bairroAtual() || '', texto: '', anonima: !c, erro: '', enviado: null };
    };
    function htmlSobre() {
      const tipos = Object.entries(GC.TIPOS_OUVIDORIA);
      const assuntos = form.area ? GC.ASSUNTOS_OUVIDORIA[form.area] || [] : [];
      return `${cab('Fale com a ouvidoria', 'Elogio, reclamação, sugestão ou pedido de informação. Quem responde é a secretaria responsável, em até 30 dias.', `<p class="pc-passo">Passo 1 de 2 · Sobre o quê</p>`)}
        <section class="p-card">
          <fieldset class="po-tipos"><legend>O que você quer fazer?</legend>
            ${tipos.map(([id, t]) => `<label class="po-tipo"><input type="radio" name="tipo" value="${id}"${form.tipo === id ? ' checked' : ''} data-po="tipo"><span>${ic(t.icone)} ${esc(t.nome)}</span></label>`).join('')}</fieldset>
          <label class="p-campo">Qual secretaria? <select data-po="area"><option value="">Escolha…</option>${GC.data.areas.map((a) => `<option value="${a.id}"${form.area === a.id ? ' selected' : ''}>${esc(a.secretaria.nome)}</option>`).join('')}</select></label>
          ${assuntos.length ? `<div class="po-assuntos" role="group" aria-label="Assuntos comuns">${assuntos.map((s) => `<button type="button" class="po-assunto" data-po-assunto="${esc(s)}" aria-pressed="${form.assunto === s}">${esc(s)}</button>`).join('')}</div>` : ''}
          <label class="p-campo">Assunto <input data-po="assunto" maxlength="${GC.MAX_ASSUNTO_OUVIDORIA}" value="${esc(form.assunto)}" placeholder="Ex.: espera no atendimento da UBS"></label>
          <label class="p-campo">Bairro <select data-po="bairro"><option value="">Não é de um bairro</option>${bairros().map((b) => `<option value="${b.id}"${form.bairroId === b.id ? ' selected' : ''}>${esc(b.nome)}</option>`).join('')}</select></label>
          <p class="po-desvio">${ic('tool')} <span>É um buraco, poste apagado, lixo ou vazamento? <a class="p-link" href="#/pedir">Isto é um reparo: peça aqui</a>, com protocolo e acompanhamento no mapa.</span></p>
          <p class="po-desvio">${ic('shield-lock')} <span>Denúncia de corrupção ou assédio vai para a Controladoria-Geral do Município, pelo telefone ${esc(GC.telefonePrefeitura())}. O portal não guarda denúncias.</span></p>
          <p class="pp-erro" role="alert">${esc(form.erro)}</p>
          <div class="pp-pe"><a class="p-btn p-btn-sec" href="#/inicio">${ic('x')} Cancelar</a><button type="button" class="p-btn" data-po="continuar">Continuar</button></div>
        </section>`;
    }
    function htmlTexto() {
      const c = conta.atual();
      const t = GC.TIPOS_OUVIDORIA[form.tipo];
      return `${cab('O que aconteceu?', `${t.nome} para a ${sec(form.area)}: ${form.assunto}`, `<p class="pc-passo">Passo 2 de 2 · O que aconteceu</p>`)}
        <section class="p-card">
          <label class="p-campo">Conte com suas palavras <textarea data-po="texto" rows="6" maxlength="${GC.MAX_TEXTO_OUVIDORIA}" placeholder="Onde foi, quando, o que você esperava. Não escreva CPF, telefone nem dados de outras pessoas.">${esc(form.texto)}</textarea></label>
          <p class="po-contador" aria-live="polite"><span data-po-conta>${form.texto.length}</span> de ${GC.MAX_TEXTO_OUVIDORIA} caracteres</p>
          ${c ? `<label class="po-anonimo"><input type="checkbox" data-po="anonima"${form.anonima ? ' checked' : ''}> Quero ficar anônimo <small>(sem acompanhamento: você segue só pelo protocolo)</small></label>`
            : `<p class="pc-aviso">${ic('user-question')} <span>Sem entrar, a manifestação vai <b>anônima</b>: você acompanha só pelo protocolo. <a class="p-link" href="#/entrar">Entrar</a> para receber o aviso quando a secretaria responder.</span></p>`}
          <div class="po-privacidade">${ic('lock')} <div><b>O que guardamos e quem vê.</b> O seu texto, o assunto e o bairro vão para a ${esc(sec(form.area))}, que responde em até ${GC.PRAZO_OUVIDORIA_DIAS} dias. ${c && !form.anonima ? 'O seu nome não sai deste aparelho: a secretaria vê só que a manifestação é identificada (sigilo da ouvidoria).' : 'Sem conta, ninguém sabe quem mandou.'} Guardamos por até dois anos. <a class="p-link" href="privacidade.html">Ver a política de privacidade</a></div></div>
          <p class="pp-erro" role="alert">${esc(form.erro)}</p>
          <div class="pp-pe"><button type="button" class="p-btn p-btn-sec" data-po="voltar">${ic('arrow-left')} Voltar</button><button type="button" class="p-btn" data-po="enviar">${ic('send')} Enviar à ouvidoria</button></div>
        </section>`;
    }
    function htmlEnviado() {
      const r = form.enviado;
      return `${cab('Manifestação enviada', r.anonima ? 'Ela vai anônima para a secretaria.' : 'Avisamos você aqui no portal quando a secretaria responder.')}
        <section class="p-card pp-enviado"><p>Seu protocolo</p><p class="pp-protocolo">${esc(r.protocolo)}</p>
          <p class="p-dica">Anote o número para acompanhar${r.anonima ? '' : ' (também fica em Minha conta)'}. A resposta vem em até ${GC.PRAZO_OUVIDORIA_DIAS} dias.</p>
          <div class="pp-pe"><a class="p-btn p-btn-sec" href="#/inicio">Voltar ao portal</a><a class="p-btn" href="#/ouvidoria/${esc(r.protocolo)}">Acompanhar</a></div></section>`;
    }
    const MOTIVOS = { tipo: 'Escolha o que você quer fazer.', area: 'Escolha a secretaria.', assunto: 'Escreva o assunto.', texto: 'Conte o que aconteceu (pelo menos 10 letras).', texto_longo: 'O texto passou de 1.000 caracteres.', bairro: 'Escolha um bairro da lista.' };
    // Leva ao campo que falta (o botão nunca fica apagado; a mensagem fica acima dos botões).
    function irAoCampo(po) {
      const x = el().querySelector(`[data-po="${po}"]`);
      if (x) { x.focus(); x.scrollIntoView({ block: 'center' }); }
    }
    function continuar() {
      form.erro = !form.tipo ? MOTIVOS.tipo : !form.area ? MOTIVOS.area : !form.assunto.trim() ? MOTIVOS.assunto : '';
      if (form.erro) { desenhar(false); irAoCampo(!form.tipo ? 'tipo' : !form.area ? 'area' : 'assunto'); return; }
      form.passo = 'texto';
      desenhar(true);
    }
    function enviar() {
      const c = conta.atual();
      const r = ov.abrir({ tipo: form.tipo, area: form.area, assunto: form.assunto, bairroId: form.bairroId || null, texto: form.texto, contaId: c ? c.id : null, anonima: form.anonima || !c });
      if (!r.ok) { form.erro = MOTIVOS[r.motivo] || 'Não deu para enviar. Tente de novo.'; desenhar(false); if (/^texto/.test(r.motivo || '')) irAoCampo('texto'); return; }
      enviadasAqui.add(r.manifestacao.protocolo);
      form.enviado = { protocolo: r.manifestacao.protocolo, anonima: !r.manifestacao.contaId };
      form.passo = 'enviado';
      desenhar(true);
      ctx.aoMudar();
    }

    // ---------- ouvidoria: uma manifestação ----------
    function htmlManifestacao(protocolo) {
      const m = ov.buscar(protocolo);
      const voltar = `<p><a class="p-link" href="${conta.atual() ? '#/conta' : '#/ouvidoria'}">${ic('arrow-left')} ${conta.atual() ? 'Minha conta' : 'Ouvidoria'}</a></p>`;
      if (!m) return `${cab('Manifestação não encontrada', 'Confira o número do protocolo (começa com OUV).')}${voltar}`;
      const c = conta.atual();
      const minha = (c && m.contaId === c.id) || enviadasAqui.has(m.protocolo);
      const t = GC.TIPOS_OUVIDORIA[m.tipo];
      const ordem = ['recebida', 'na_secretaria', 'respondida'];
      const k = m.resposta ? 3 : ordem.indexOf(m.situacao); // respondida: todos os passos feitos
      const d = GC.diasParaOuvidoria(m);
      const prazo = GC.ouvidoriaAberta(m) ? (d < 0 ? `O prazo de resposta passou há ${-d} ${-d === 1 ? 'dia' : 'dias'}. A ouvidoria cobra a secretaria.` : `A secretaria tem até ${dia(m.prazoEm)} para responder.`) : '';
      if (c && m.contaId === c.id && m.situacao === 'respondida') conta.marcarLida(`ouv:${m.protocolo}:respondida`);
      return `${cab(`Protocolo ${m.protocolo}`, `${t.nome} para a ${sec(m.area)} · ${dia(m.criadaEm)}`, `<p class="pp-tipo">${ic(t.icone)} ${esc(m.assunto)}</p>`)}
        <section class="p-card">
          <ol class="pp-passos po-passos" aria-label="Situação da manifestação">${ordem.map((s, i) => `<li class="${i < k ? 'feito' : i === k ? 'agora' : ''}"${i === k ? ' aria-current="step"' : ''}><span aria-hidden="true">${i < k ? ic('check') : i + 1}</span>${esc(GC.SITUACOES_OUVIDORIA[s])}</li>`).join('')}</ol>
          ${prazo ? `<p class="pp-agora">${ic('clock')} ${esc(prazo)}</p>` : ''}
          ${m.prorrogadaEm ? `<p class="pc-aviso">${ic('calendar-time')} A secretaria pediu mais ${GC.PRAZO_OUVIDORIA_DIAS} dias: ${esc(m.motivoProrrogacao)}</p>` : ''}
          <p class="pc-privacidade">${ic(m.identificada ? 'lock' : 'user-question')} ${m.identificada ? 'Manifestação identificada: só a ouvidoria sabe quem mandou.' : 'Manifestação anônima.'}</p>
        </section>
        ${m.resposta ? `<section class="p-card po-resposta"><h2>${ic('message-reply')} Resposta da ${esc(sec(m.resposta.quem.area))}</h2><p>${esc(m.resposta.texto)}</p><small>${esc(m.resposta.quem.cargo)} · ${esc(quando(m.resposta.em))}</small></section>` : ''}
        ${minha && c && m.contaId === c.id && m.situacao === 'respondida' ? htmlAvaliar() : ''}
        ${m.avaliacao && minha ? `<section class="p-card"><h2>${ic('star')} Sua avaliação</h2><p><span class="pp-nota" role="img" aria-label="Nota ${m.avaliacao.nota} de 5">${[1, 2, 3, 4, 5].map((n) => ic(n <= m.avaliacao.nota ? 'star-filled' : 'star')).join('')}</span> · ${m.avaliacao.resolvido ? 'A resposta resolveu' : 'A resposta não resolveu'}</p><p class="p-dica">Obrigado. A sua nota chega à secretaria.</p></section>` : ''}
        ${minha ? `<section class="p-card"><h2>${ic('message')} O que você escreveu</h2><p class="po-texto">${esc(m.texto)}</p></section>` : ''}
        <section class="p-card"><h2>${ic('timeline')} Linha do tempo</h2><ul class="pp-tempo">${m.historico.slice().reverse().map((h) => `<li><small>${esc(quando(h.t))}</small>${esc(h.texto)}</li>`).join('')}</ul></section>
        ${voltar}`;
    }
    function htmlAvaliar() {
      return `<section class="p-card pp-avaliacao" aria-labelledby="t-po-avaliar">
        <h2 id="t-po-avaliar">${ic('star')} A resposta ajudou?</h2>
        <form data-po-form="avaliar">
          <fieldset class="pp-sim-nao"><legend>A resposta resolveu o que você pediu?</legend>
            <label><input type="radio" name="resolvido" value="sim" required> Sim</label><label><input type="radio" name="resolvido" value="nao"> Não</label></fieldset>
          <fieldset class="pp-estrelas"><legend>Sua nota para a resposta</legend>
            ${[5, 4, 3, 2, 1].map((n) => `<label><input type="radio" name="nota" value="${n}" required><span aria-hidden="true">${ic('star-filled')}</span><span class="p-so-leitor">${n} de 5</span></label>`).join('')}</fieldset>
          <label class="p-campo">Comentário (opcional, só a secretaria lê) <textarea name="comentario" rows="2" maxlength="300"></textarea></label>
          <p class="pp-erro" role="alert"></p>
          <button type="submit" class="p-btn">Enviar avaliação</button>
        </form></section>`;
    }

    // ---------- desenho e eventos ----------
    function htmlAtual() {
      const [r0, r1, r2] = rota;
      if (r0 === 'entrar') return htmlEntrar();
      if (r0 === 'conta') return htmlConta();
      if (r0 === 'transparencia' && r1 === 'obra') return GC.htmlObraPortal(decodeURIComponent(r2 || ''));
      if (r0 === 'ouvidoria' && r1 && /^OUV-/i.test(r1)) return htmlManifestacao(decodeURIComponent(r1).toUpperCase());
      if (!form) form = novoForm(r1);
      return { sobre: htmlSobre, texto: htmlTexto, enviado: htmlEnviado }[form.passo]();
    }
    // A seção #aba-conta é dividida com js/portal-servicos.js: só desenha quem mostrou por último (data-dono).
    function desenhar(focar) {
      const raiz = el();
      if (raiz.dataset.dono !== 'conta') { atualizarTopo(); return; }
      raiz.innerHTML = htmlAtual();
      ligar(raiz);
      atualizarTopo();
      if (focar) { const t = $('t-folha'); if (t) t.focus({ preventScroll: true }); const caixa = raiz.closest('.p-folha-caixa'); if (caixa) caixa.scrollTop = 0; }
    }
    function ligar(raiz) {
      const q = (s) => raiz.querySelector(s);
      const on = (k, fn) => { const b = q(`[data-pc="${k}"], [data-po="${k}"]`); if (b) b.onclick = fn; };
      raiz.querySelectorAll('[data-pc-entrar]').forEach((b) => { b.onclick = () => entrou(conta.entrar(b.dataset.pcEntrar)); });
      const ft = q('[data-pc-form="teste"]');
      if (ft) ft.onsubmit = (e) => {
        e.preventDefault();
        const r = conta.criarTeste({ nome: ft.nome.value, bairroId: ft.bairroId.value });
        if (!r.ok) { ft.querySelector('.pp-erro').textContent = r.motivo === 'nome' ? 'Escreva um nome de 2 a 40 letras.' : 'Escolha o seu bairro.'; return; }
        entrou(r);
      };
      raiz.querySelectorAll('[data-pc-aviso]').forEach((a) => { a.addEventListener('click', () => { conta.marcarLida(a.dataset.pcAviso); }); });
      on('lidas', () => { const c = conta.atual(); conta.marcarTodasLidas(GC.notificacoesCidadao(c).avisos.map((a) => a.chave)); desenhar(false); ctx.aoMudar(); });
      on('sair', () => { conta.sair(); toast('Você saiu da conta.'); location.hash = '#/inicio'; ctx.aoMudar(); });
      on('apagar', () => {
        if (!confirmarApagar) { confirmarApagar = true; desenhar(false); return; }
        confirmarApagar = false;
        conta.apagarMeusDados();
        toast('Seus dados foram apagados deste aparelho.');
        location.hash = '#/inicio';
        ctx.aoMudar();
      });
      // ouvidoria
      raiz.querySelectorAll('[data-po="tipo"]').forEach((r) => { r.onchange = () => { form.tipo = r.value; form.erro = ''; }; });
      const area = q('[data-po="area"]');
      if (area) area.onchange = () => { form.area = area.value; form.erro = ''; desenhar(false); };
      raiz.querySelectorAll('[data-po-assunto]').forEach((b) => { b.onclick = () => { form.assunto = b.dataset.poAssunto; desenhar(false); }; });
      const ass = q('[data-po="assunto"]');
      if (ass) ass.oninput = () => { form.assunto = ass.value; };
      const bai = q('[data-po="bairro"]');
      if (bai) bai.onchange = () => { form.bairroId = bai.value; };
      const txt = q('[data-po="texto"]');
      if (txt) txt.oninput = () => { form.texto = txt.value; const n = q('[data-po-conta]'); if (n) n.textContent = txt.value.length; };
      const an = q('[data-po="anonima"]');
      if (an) an.onchange = () => { form.anonima = an.checked; desenhar(false); };
      on('continuar', continuar);
      on('voltar', () => { form.passo = 'sobre'; form.erro = ''; desenhar(true); });
      on('enviar', enviar);
      const av = q('[data-po-form="avaliar"]');
      if (av) av.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(av);
        const c = conta.atual();
        const r = ov.avaliar(decodeURIComponent(rota[1]).toUpperCase(), { resolvido: fd.get('resolvido') === 'sim', nota: Number(fd.get('nota')), comentario: fd.get('comentario') }, c ? c.id : null);
        if (!r.ok) { av.querySelector('.pp-erro').textContent = 'Escolha se resolveu e uma nota de 1 a 5.'; return; }
        toast('Avaliação enviada. Obrigado!');
        desenhar(false);
        ctx.aoMudar();
      };
      const obra = q('[data-obra-mapa]');
      if (obra) obra.onclick = () => ctx.verObraNoMapa(obra.dataset.obraMapa);
    }
    function entrou(r) {
      if (!r.ok) return;
      toast(`Olá, ${primeiroNome(r.conta)}! Você entrou na conta da Prefeitura.`);
      // O portal passa a mostrar primeiro o bairro da pessoa.
      if (r.conta.bairroId && ctx.bairroAtual() !== r.conta.bairroId) ctx.definirBairro(r.conta.bairroId);
      if (location.hash === '#/conta') desenhar(true); else location.hash = '#/conta';
      ctx.aoMudar();
    }

    // ---------- o caminho da manifestação (e a secretaria simulada da demonstração) ----------
    function andar() {
      if (!ov) return;
      const t = Date.now();
      ov.lista({ situacao: 'recebida' }).filter((m) => t - m.criadaEm >= CHEGA_APOS_MS || GC.agora() - m.criadaEm >= CHEGA_APOS_MS).forEach((m) => ov.chegar(m.protocolo));
      GC.simularOuvidoria(ov, { simular, painelAberto: painelAberto(), agora: GC.agora() });
    }
    if (ov) {
      setInterval(andar, 2000);
      // Mudou no registro (aqui ou no painel): a manifestação aberta e Minha conta acompanham; o topo também.
      ov.assinar(() => { atualizarTopo(); if (rota[0] === 'conta' || (rota[0] === 'ouvidoria' && rota[1] && /^OUV-/i.test(rota[1]))) desenhar(false); ctx.aoMudar(); });
    }
    if (pd) pd.assinar((e) => { if (e.tipo === 'situacao' || e.tipo === 'recarga') { atualizarTopo(); if (rota[0] === 'conta') desenhar(false); } });
    conta.assinar(atualizarTopo);
    atualizarTopo();

    return {
      // As rotas desta parte (o resto fica com portal-cidadao.js e portal-pedidos.js).
      trata: (partes) => ['entrar', 'conta', 'ouvidoria'].includes(partes[0]) || (partes[0] === 'transparencia' && partes[1] === 'obra'),
      mostrar(partes, { focar = false } = {}) {
        const antes = rota.join('/');
        rota = partes;
        el().dataset.dono = 'conta';
        // Formulário: voltar ao começo da ouvidoria (ou trocar o tipo pela rota) começa um novo; o enviado também.
        if (rota[0] === 'ouvidoria' && !(rota[1] && /^OUV-/i.test(rota[1])) && (!form || form.passo === 'enviado' || (rota[1] && rota[1] !== form.tipo) || antes.split('/')[0] !== 'ouvidoria')) form = novoForm(rota[1]);
        if (rota[0] !== 'conta') confirmarApagar = false;
        desenhar(focar || antes !== rota.join('/'));
      },
      titulo: () => ({ entrar: 'Entrar', conta: 'Minha conta', ouvidoria: 'Ouvidoria', transparencia: 'Obra' }[rota[0]] || ''),
      atualizarTopo,
      recarregar() { conta.recarregar(); if (rota.length && this.trata(rota) && !(rota[0] === 'ouvidoria' && form && form.passo !== 'enviado' && !/^OUV-/i.test(rota[1] || ''))) desenhar(false); atualizarTopo(); },
    };
  };
})(window.GC = window.GC || {});
