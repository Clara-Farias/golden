(function (GC) {
  // Portal do servidor, segunda leva (fase 2): o Mural (#/mural[/<id>]) e as telas "Eu" só de leitura
  // (#/eu, #/eu/contracheque[/<aaaa-mm>], #/eu/ferias, #/eu/horas, #/eu/escala[/<aaaa-mm>]). Montado por
  // js/servidor/app.js, que cuida da rota, da barra de abas e do redesenho.
  // Mural: os comunicados de js/comunicados.js que valem para a pessoa (GC.comunicadosPara); abrir marca lido; o que
  // pede ciência tem "Li e estou ciente" (auditoria comunicado_ciencia) e fica na fila até a ciência.
  // Eu: o retrato fictício de js/data-funcional.js (só este portal o carrega), sempre do GC.usuarioAtual(). Valores
  // do contracheque escondidos até "Mostrar" (o celular é visto por cima do ombro), só nesta aba.
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 2).
  const dinheiro = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const DATA_COMPLETA = Object.freeze({ day: '2-digit', month: '2-digit', year: 'numeric' });
  const dataIso = (iso, opcoes = DATA_COMPLETA) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('pt-BR', opcoes); };
  const diaMes = (iso) => dataIso(iso, { day: '2-digit', month: '2-digit' });
  const horasTexto = (min) => { const s = min < 0 ? '−' : '+'; const a = Math.abs(min); return `${s}${Math.floor(a / 60)}h${String(a % 60).padStart(2, '0')}`; };
  const hora = (hhmm) => hhmm.replace(/^0/, '').replace(':00', 'h').replace(':', 'h');
  const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  // ctx: { esc, ic, eu() → usuário, agora(), aviso(texto), desenhar(forcar) }.
  GC.criarTelasServidorEu = function (ctx) {
    const { esc, ic } = ctx;
    const reg = GC.comunicados;
    let mostrarValores = false;
    const faixaFicticia = `<p class="sv-ficticio">${ic('flask')} Dados fictícios de demonstração</p>`;
    const voltarEu = `<a class="sv-voltar" href="#/eu">${ic('arrow-left')} Eu</a>`;
    const retrato = () => {
      const u = ctx.eu();
      return GC.funcional && u ? GC.funcional.de(u) : null;
    };
    const meus = () => (reg ? GC.comunicadosPara(reg.lista(), ctx.eu(), ctx.agora()) : []);
    const naoLidos = () => { const u = ctx.eu(); return u ? meus().filter((c) => !GC.comunicadoLido(c, u.id)).length : 0; };

    // ---------- Mural ----------
    function cartaoComunicado(c, atual) {
      const u = ctx.eu();
      const cat = GC.CATEGORIAS_COMUNICADO[c.categoria] || GC.CATEGORIAS_COMUNICADO.aviso;
      const lido = GC.comunicadoLido(c, u.id);
      const pede = GC.comunicadoPedeCiencia(c, u.id);
      const mudou = c.editadoEm && c.lidos[u.id] && c.lidos[u.id] < c.editadoEm;
      return `<li><a class="sv-cm${lido ? '' : ' nao-lido'}${c.fixado ? ' fixado' : ''}" href="#/mural/${esc(c.id)}"${atual ? ' aria-current="true"' : ''}>
          <span class="sv-cartao-topo"><span class="sv-cm-cat ${esc(c.categoria)}">${ic(cat.icone)} ${esc(cat.nome)}</span>${c.fixado ? `<span class="sv-cm-fixo">${ic('pin')} Fixado</span>` : ''}${!lido ? `<span class="sv-cm-novo">${mudou ? 'Mudou' : 'Novo'}</span>` : ''}</span>
          <b class="sv-cartao-texto">${esc(c.titulo)}</b>
          <span class="sv-cartao-meta">${esc(c.autor.nome || 'Prefeitura')} · ${esc(quando(c.publicadoEm))}${pede ? ` · ${ic('circle-check')} pede sua ciência` : ''}</span>
        </a></li>`;
    }
    function telaMural(id) {
      const u = ctx.eu();
      if (!u) return '<section class="sv-sec"><h1>Mural</h1></section>';
      const lista = meus();
      if (id) {
        const c = lista.find((x) => x.id === id) || (reg && reg.buscar(id) && GC.publicoInclui(reg.buscar(id).publico, u) ? reg.buscar(id) : null);
        if (!c) return `<section class="sv-sec"><a class="sv-voltar" href="#/mural">${ic('arrow-left')} Mural</a><div class="sv-vazio">${ic('news-off')}<p><b>Esse comunicado não está no mural.</b></p><p>Ele pode ter sido retirado ou vencido.</p></div></section>`;
        const cat = GC.CATEGORIAS_COMUNICADO[c.categoria] || GC.CATEGORIAS_COMUNICADO.aviso;
        const noAr = GC.comunicadoNoAr(c, ctx.agora());
        const pede = noAr && GC.comunicadoPedeCiencia(c, u.id);
        const deu = c.pedeCiencia && GC.comunicadoComCiencia(c, u.id);
        return `<section class="sv-sec sv-cm-det" aria-labelledby="sv-t-cm" data-sv-cm="${esc(c.id)}">
            <a class="sv-voltar" href="#/mural">${ic('arrow-left')} Mural</a>
            <div class="sv-det-topo"><span class="sv-cm-cat ${esc(c.categoria)}">${ic(cat.icone)} ${esc(cat.nome)}</span>${c.fixado ? `<span class="sv-cm-fixo">${ic('pin')} Fixado</span>` : ''}</div>
            <h1 id="sv-t-cm">${esc(c.titulo)}</h1>
            <p class="sv-quando">${esc(c.autor.nome || 'Prefeitura')} · ${esc(quando(c.publicadoEm))}${c.validoAte ? ` · vale até ${esc(new Date(c.validoAte).toLocaleDateString('pt-BR'))}` : ''}</p>
            ${!noAr ? `<p class="sv-aviso-linha">${ic('clock-off')}<span>${c.retiradoEm ? 'Este comunicado foi retirado do mural.' : 'Este comunicado venceu.'}</span></p>` : ''}
            ${c.editadoEm ? `<p class="sv-aviso-linha noticia">${ic('pencil')}<span><b>O texto mudou em ${esc(quando(c.editadoEm))}.</b>${c.pedeCiencia ? ' Leia de novo e confirme.' : ''}</span></p>` : ''}
            <div class="sv-oque sv-cm-texto"><p>${esc(c.texto)}</p></div>
            ${pede ? `<div class="sv-acoes"><button type="button" class="sv-btn sv-btn-principal" data-sv-ciencia="${esc(c.id)}">${ic('circle-check')} Li e estou ciente</button></div>` : ''}
            ${deu ? `<p class="sv-aviso-linha feita">${ic('circle-check')}<span><b>Você deu ciência</b> em ${esc(quando(c.ciencias[u.id]))}.</span></p>` : ''}
            <p class="sv-passada">${ic('users')} Para: ${esc(GC.textoPublicoComunicado(c.publico))}</p>
          </section>`;
      }
      const pedem = lista.filter((c) => GC.comunicadoPedeCiencia(c, u.id)).length;
      const n = naoLidos();
      return `<section class="sv-sec" aria-labelledby="sv-t-mural">
          <h1 id="sv-t-mural">Mural</h1>
          <p class="sv-sub">Comunicados da Prefeitura e da sua secretaria${n ? ` · <b>${n} ${n === 1 ? 'não lido' : 'não lidos'}</b>` : ''}${pedem ? ` · ${pedem} ${pedem === 1 ? 'pede' : 'pedem'} sua ciência` : ''}</p>
          ${lista.length ? `<ul class="sv-lista">${lista.map((c) => cartaoComunicado(c, false)).join('')}</ul>` : `<div class="sv-vazio">${ic('news')}<p><b>Nenhum comunicado agora.</b></p><p>Quando a Prefeitura ou a sua secretaria publicar, aparece aqui.</p></div>`}
        </section>`;
    }
    // Abrir um comunicado marca lido (uma vez; sem redesenhar a tela inteira de novo).
    function abriu(id) {
      const u = ctx.eu();
      const c = reg && reg.buscar(id);
      if (!u || !c || !GC.comunicadoVale(c, u, ctx.agora()) || GC.comunicadoLido(c, u.id)) return false;
      reg.marcarLido(id, u.id);
      return true;
    }
    function darCiencia(id) {
      const u = ctx.eu();
      reg.recarregar();
      const c = reg.buscar(id);
      if (!u || !c || !GC.comunicadoVale(c, u, ctx.agora())) return { ok: false, motivo: 'retirado' };
      const r = reg.darCiencia(id, u.id);
      if (r.ok && GC.auditar) GC.auditar('comunicado_ciencia', { alvo: c.titulo, areaAlvo: u.area, detalhe: GC.textoPublicoComunicado(c.publico), ref: { tipo: 'comunicado', id: c.id } });
      return r;
    }

    // ---------- Eu ----------
    function telaEu(secao, param) {
      const u = ctx.eu();
      const r = retrato();
      if (!u || !r) return '<section class="sv-sec"><h1>Eu</h1><p>Nenhum servidor nesta pasta.</p></section>';
      if (secao === 'contracheque') return telaContracheque(r, param);
      if (secao === 'ferias') return telaFerias(r);
      if (secao === 'horas') return telaHoras(r);
      if (secao === 'escala') return telaEscala(r, param);
      const cc = r.contracheques[0];
      const linha = GC.linhaDaEscala(r);
      const cartao = (href, icone, titulo, principal, sub) => `<li><a class="sv-eu-cartao" href="${href}"><span class="sv-eu-ic">${ic(icone)}</span><span><small>${esc(titulo)}</small><b>${principal}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</span>${ic('chevron-right')}</a></li>`;
      return `<section class="sv-sec" aria-labelledby="sv-t-eu">
          <h1 id="sv-t-eu">Eu</h1>
          <div class="sv-conta-cab"><span class="sv-avatar grande" aria-hidden="true">${esc(u.iniciais || '')}</span><div><b>${esc(u.nome)}</b><span>${esc([u.cargo, `matrícula ${r.matricula}`].filter(Boolean).join(' · '))}</span></div></div>
          ${faixaFicticia}
          <ul class="sv-eu-lista">
            ${cartao(`#/eu/contracheque/${cc.mes}`, 'receipt', 'Contracheque', `${esc(GC.nomeMesFuncional(cc.mes).replace(/ de \d+$/, '').replace(/^./, (x) => x.toUpperCase()))}: ${mostrarValores ? esc(dinheiro(cc.liquido)) : 'R$ •••••'} líquido`, mostrarValores ? '' : 'Toque para ver os valores')}
            ${cartao('#/eu/ferias', 'plane', 'Férias', r.ferias.saldoDias ? `${r.ferias.saldoDias} dias para marcar até ${esc(dataIso(r.ferias.limite))}` : 'Férias do período já marcadas', `Período ${diaMes(r.ferias.periodoAquisitivo.de)}/${r.ferias.periodoAquisitivo.de.slice(0, 4)} a ${diaMes(r.ferias.periodoAquisitivo.ate)}/${r.ferias.periodoAquisitivo.ate.slice(0, 4)}`)}
            ${cartao('#/eu/horas', 'clock-hour-4', 'Banco de horas', `Saldo: ${esc(horasTexto(r.horas.saldoMin))}`, `${r.horas.lancamentos.length} lançamentos em 60 dias`)}
            ${cartao(`#/eu/escala/${r.hoje.slice(0, 7)}`, 'calendar-week', 'Escala', esc(linha || GC.REGIMES_FUNCIONAL[r.regime].nome), r.escala.padrao)}
            ${cartao('#/conta', 'user-circle', 'Minha conta', 'Dados, tema e demonstração', '')}
          </ul>
          <dl class="sv-dados">
            <div><dt>Vínculo</dt><dd>${esc(r.vinculo)}</dd></div>
            <div><dt>Admissão</dt><dd>${esc(dataIso(r.admissao))}</dd></div>
            <div><dt>Regime</dt><dd>${esc(GC.REGIMES_FUNCIONAL[r.regime].nome)} · ${r.cargaHoraria} h por semana</dd></div>
          </dl>
          <p class="sv-nota">${ic('lock')} Só você vê estes dados. A chefia vê a escala e as férias marcadas, nunca o contracheque nem o banco de horas.</p>
        </section>`;
    }

    function telaContracheque(r, mes) {
      const cc = r.contracheques.find((c) => c.mes === mes) || r.contracheques[0];
      const valor = (v) => (mostrarValores ? esc(dinheiro(v)) : '<span class="sv-oculto" aria-label="valor escondido">R$ •••••</span>');
      const linhas = (l) => l.map((x) => `<tr><th scope="row">${esc(x.rubrica)}</th><td>${valor(x.valor)}</td></tr>`).join('');
      return `<section class="sv-sec sv-eu-det" aria-labelledby="sv-t-cc">
          ${voltarEu}
          <h1 id="sv-t-cc">Contracheque</h1>
          ${faixaFicticia}
          <nav class="sv-meses" aria-label="Meses">${r.contracheques.map((c) => `<a href="#/eu/contracheque/${c.mes}"${c.mes === cc.mes ? ' aria-current="page"' : ''}>${esc(GC.nomeMesFuncional(c.mes).replace(/ de (\d+)$/, '/$1').replace(/^(\w{3})\w*/, '$1'))}</a>`).join('')}</nav>
          <div class="sv-cc-cab"><h2 class="sv-h2">${esc(GC.nomeMesFuncional(cc.mes).replace(/^./, (x) => x.toUpperCase()))}</h2>
            <button type="button" class="sv-btn sec" data-sv-valores aria-pressed="${mostrarValores}">${ic(mostrarValores ? 'eye-off' : 'eye')} ${mostrarValores ? 'Esconder valores' : 'Mostrar valores'}</button></div>
          <div class="sv-cc-liquido"><small>Líquido</small><b>${valor(cc.liquido)}</b></div>
          <table class="sv-cc"><caption>Proventos</caption><tbody>${linhas(cc.proventos)}</tbody><tfoot><tr><th scope="row">Total de proventos</th><td>${valor(cc.bruto)}</td></tr></tfoot></table>
          <table class="sv-cc desc"><caption>Descontos</caption><tbody>${linhas(cc.descontos)}</tbody><tfoot><tr><th scope="row">Total de descontos</th><td>${valor(cc.totalDescontos)}</td></tr></tfoot></table>
        </section>`;
    }

    function telaFerias(r) {
      const f = r.ferias;
      const SIT = { gozadas: 'Já tiradas', marcadas: 'Marcadas', pedidas: 'Pedidas' };
      return `<section class="sv-sec sv-eu-det" aria-labelledby="sv-t-fe">
          ${voltarEu}
          <h1 id="sv-t-fe">Férias</h1>
          ${faixaFicticia}
          <div class="sv-cc-liquido"><small>Para marcar</small><b>${f.saldoDias} ${f.saldoDias === 1 ? 'dia' : 'dias'}</b><span>até ${esc(dataIso(f.limite))}</span></div>
          <dl class="sv-dados">
            <div><dt>Período aquisitivo</dt><dd>${esc(dataIso(f.periodoAquisitivo.de))} a ${esc(dataIso(f.periodoAquisitivo.ate))}</dd></div>
            <div><dt>Período em curso</dt><dd>${esc(dataIso(f.periodoAtual.de))} a ${esc(dataIso(f.periodoAtual.ate))}</dd></div>
          </dl>
          <h2 class="sv-h2">Marcadas e tiradas</h2>
          ${f.marcadas.length ? `<ul class="sv-linhas">${f.marcadas.map((x) => `<li><span class="sv-tag ${x.situacao}">${esc(SIT[x.situacao] || x.situacao)}</span><b>${esc(dataIso(x.de))} a ${esc(dataIso(x.ate))}</b><span>${x.dias} dias</span></li>`).join('')}</ul>` : '<p class="sv-nota">Nenhuma férias marcada neste período.</p>'}
        </section>`;
    }

    function telaHoras(r) {
      const h = r.horas;
      return `<section class="sv-sec sv-eu-det" aria-labelledby="sv-t-hr">
          ${voltarEu}
          <h1 id="sv-t-hr">Banco de horas</h1>
          ${faixaFicticia}
          <div class="sv-cc-liquido ${h.saldoMin < 0 ? 'negativo' : ''}"><small>Saldo</small><b>${esc(horasTexto(h.saldoMin))}</b><span>últimos 60 dias${h.reservadoMin ? ` · ${esc(horasTexto(h.reservadoMin).replace('+', ''))} em folga pedida` : ''}</span></div>
          <h2 class="sv-h2">Lançamentos</h2>
          ${h.lancamentos.length ? `<ul class="sv-linhas">${h.lancamentos.map((l) => `<li><span class="sv-tag ${l.minutos < 0 ? 'menos' : 'mais'}">${esc(horasTexto(l.minutos))}</span><b>${esc(dataIso(l.dia, { weekday: 'short', day: '2-digit', month: '2-digit' }))}</b><span>${esc(l.motivo)}</span></li>`).join('')}</ul>` : '<p class="sv-nota">Nenhum lançamento nos últimos 60 dias.</p>'}
        </section>`;
    }

    function telaEscala(r, mes) {
      const valido = /^\d{4}-\d{2}$/.test(mes || '') ? mes : r.hoje.slice(0, 7);
      const dias = r.escala.mes(valido);
      const [a, m] = valido.split('-').map(Number);
      const outro = (k) => { const d = new Date(a, m - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
      const vazio = (new Date(a, m - 1, 1).getDay() + 6) % 7; // semana começa na segunda
      const conta = {};
      dias.forEach((d) => { conta[d.tipo] = (conta[d.tipo] || 0) + 1; });
      const celula = (d) => {
        const t = GC.TIPOS_ESCALA[d.tipo];
        const hoje = d.dia === r.hoje;
        return `<li class="sv-esc ${d.tipo}${hoje ? ' hoje' : ''}"${hoje ? ' aria-current="date"' : ''}><span class="sv-esc-dia">${esc(dataIso(d.dia, { weekday: 'short', day: '2-digit' }).replace('.', ''))}</span><b>${ic(t.icone)} ${esc(t.nome)}</b>${d.inicio ? `<small>${esc(hora(d.inicio))} às ${esc(hora(d.fim))}</small>` : ''}</li>`;
      };
      return `<section class="sv-sec sv-eu-det" aria-labelledby="sv-t-es">
          ${voltarEu}
          <h1 id="sv-t-es">Escala</h1>
          ${faixaFicticia}
          <p class="sv-sub">${esc(r.escala.padrao)}</p>
          <div class="sv-esc-nav"><a class="sv-btn sec" href="#/eu/escala/${outro(-1)}" aria-label="Mês anterior">${ic('chevron-left')}</a><h2 class="sv-h2">${esc(GC.nomeMesFuncional(valido).replace(/^./, (x) => x.toUpperCase()))}</h2><a class="sv-btn sec" href="#/eu/escala/${outro(1)}" aria-label="Próximo mês">${ic('chevron-right')}</a></div>
          <p class="sv-esc-resumo">${Object.entries(conta).map(([t, n]) => `<span class="sv-tag ${t}">${n} ${esc(GC.TIPOS_ESCALA[t].nome.toLowerCase())}</span>`).join('')}</p>
          <ul class="sv-esc-grade"><li class="sv-esc-sem" aria-hidden="true">seg</li><li class="sv-esc-sem" aria-hidden="true">ter</li><li class="sv-esc-sem" aria-hidden="true">qua</li><li class="sv-esc-sem" aria-hidden="true">qui</li><li class="sv-esc-sem" aria-hidden="true">sex</li><li class="sv-esc-sem" aria-hidden="true">sáb</li><li class="sv-esc-sem" aria-hidden="true">dom</li>${'<li class="sv-esc-vazio" aria-hidden="true"></li>'.repeat(vazio)}${dias.map(celula).join('')}</ul>
        </section>`;
    }

    // Cliques próprios destas telas. Devolve true quando tratou.
    function clicar(alvo) {
      if (alvo.matches('[data-sv-valores]')) { mostrarValores = !mostrarValores; ctx.desenhar(true); return true; }
      if (alvo.matches('[data-sv-ciencia]')) {
        const r = darCiencia(alvo.dataset.svCiencia);
        ctx.aviso(r.ok ? 'Ciência registrada. Obrigado.' : (GC.ERROS_COMUNICADO[r.motivo] || 'Não deu certo. Tente de novo.'));
        ctx.desenhar(true);
        return true;
      }
      return false;
    }
    return {
      telaMural, telaEu, abriu, naoLidos, clicar, retrato,
      seletor: '[data-sv-valores], [data-sv-ciencia]',
    };
  };
})(window.GC = window.GC || {});
