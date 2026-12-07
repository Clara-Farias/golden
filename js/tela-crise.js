(function (GC) {
  // Tela do Gabinete de crise (#/crise/<id>): números da sala, ações por secretaria (Cobrar / Avançar),
  // chuva prevista, comunicado à população e o registro da crise. Sem gabinete aberto (ou em
  // #/crise/novo), mostra a listagem: as salas, o que pede gabinete agora e o contexto de risco.
  const esc = (t) => GC.escaparHtml(t);
  const STATUS = { a_fazer: 'A fazer', em_andamento: 'Em andamento', concluida: 'Concluída', cancelada: 'Cancelada' };
  const CLASSE = { a_fazer: 'st-atencao', em_andamento: 'st-andamento', concluida: 'st-concluida', cancelada: 'st-cancelada' };
  const FIM = (t) => t.status === 'concluida' || t.status === 'cancelada';
  const PROXIMO = { a_fazer: '▶ Iniciar', em_andamento: '✓ Concluir' };
  const hora = (t) => { const d = new Date(t); return d.getMinutes() ? `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` : `${d.getHours()}h`; }; // "8h40", "19h" (tom-de-voz.md)
  const num = (n) => Number(n || 0).toLocaleString('pt-BR');
  GC.CRISE_NOVO = 'novo'; // #/crise/novo: a tela de abrir gabinete, mesmo com outro já aberto

  GC.criarTelaCrise = function (el, cb) {
    const pode = (acao, area) => (GC.podeNaCrise ? GC.podeNaCrise(acao, area) : true);
    let atualId = null;
    let encerradoAntes = null;
    // O relógio redesenha a tela a cada passo: só troca o HTML que mudou, senão um botão
    // some debaixo do clique do prefeito. Texto que muda todo minuto (prazos, "aberto há") fica em
    // pedaços separados dos botões; e, se ainda assim um botão com foco for trocado, o foco volta
    // para o botão equivalente (quem usa teclado não perde o lugar).
    const ultimo = new WeakMap();
    const escCss = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
    function trocarEm(alvo, html) {
      if (!alvo || ultimo.get(alvo) === html) return;
      const foco = document.activeElement;
      const chave = foco && foco !== alvo && alvo.contains(foco)
        ? [...foco.attributes].find((a) => a.name.startsWith('data-')) : null;
      alvo.innerHTML = html;
      ultimo.set(alvo, html);
      if (chave) {
        const novo = alvo.querySelector(`[${chave.name}="${escCss(chave.value)}"]`);
        if (novo) novo.focus();
      }
    }
    const trocar = (sel, html) => trocarEm(el.querySelector(sel), html);

    // ---------- Sala na identidade v2 (identidade-visual/aplicacao-v2.md, seção 6: Gabinete de crise) ----------
    // Clima fixo "tensa" (palco coral, respiração curta), faixa escura no topo, placar, demandas em quadro (ou por
    // secretaria, ou tabela; a escolha fica por pessoa: GC.formaDaTela / GC.guardarForma) e, ao lado, questões,
    // mapa, comunicado e registro ao vivo. O detalhe da demanda abre na folha à direita (GC.pecasV2.folha).

    // "25 min", "1 h 10", "3 h": o prazo como contagem regressiva, nunca como hora solta.
    const duracao = (min) => {
      const m = Math.max(0, Math.round(min));
      if (m < 60) return `${m} min`;
      const h = Math.floor(m / 60);
      const r = m % 60;
      return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
    };
    const PERTO_PCT = 70;
    const usadoPct = (t) => (t.prazoMin ? Math.round(((t.prazoMin - t.restanteMin) / t.prazoMin) * 100) : 0);
    const perto = (t) => !FIM(t) && !t.atrasada && usadoPct(t) >= PERTO_PCT;
    function contagem(t) {
      if (t.status === 'concluida') return `<span class="cr2-cd feito">feita às ${hora(t.concluidaEm)}</span>`;
      if (t.status === 'cancelada') return '<span class="cr2-cd">cancelada</span>';
      // O atraso fica só aqui, na contagem (protótipo docs/propostas/v2/gabinete.html): o cartão não ganha filete.
      if (t.atrasada) return `<span class="cr2-cd atras">atrasada ${duracao(-t.restanteMin)}</span>`;
      return `<span class="cr2-cd ${perto(t) ? 'perto' : 'ok'}">vence em ${duracao(t.restanteMin)}</span>`;
    }
    // Situação: bolinha + palavra (css/colecoes.css).
    const SIT = { a_fazer: ['feito', 'A fazer'], em_andamento: ['andando', 'Em andamento'], concluida: ['ok', 'Feita'], cancelada: ['feito', 'Cancelada'] };
    const sitPill = (t) => `<span class="v2-sit ${SIT[t.status][0]}"><i></i>${SIT[t.status][1]}</span>`;
    const nomeColuna = (t) => SIT[t.status][1].toLowerCase();

    // Pasta em pílula, com o ícone dela (o emoji vira ícone pelo js/icones.js).
    const secChip = (area) => { const a = areaDe(area); return `<span class="cr2-sec">${a.emoji || ''} ${esc(a.nome)}</span>`; };

    // Nome de quem está com a demanda da sala (portal do servidor), pelos membros do gabinete.
    const nomeMembro = (uid) => {
      const g = ultimoEstado && ultimoEstado.atual ? ultimoEstado.atual.gabinete : null;
      const m = g && (g.membros || []).find((x) => x.usuarioId === uid);
      return m ? m.nome : (GC.buscarUsuario && GC.buscarUsuario(uid) ? GC.buscarUsuario(uid).nome : '');
    };
    // Avatar com as iniciais, numa placa pastel fixa por pessoa.
    const PASTEIS = ['pessego', 'ceu', 'menta', 'lima', 'nevoa'];
    const tom = (id) => PASTEIS[[...String(id)].reduce((s, c) => s + c.charCodeAt(0), 0) % PASTEIS.length];
    const iniciais = (nome) => {
      const p = String(nome || '').trim().split(/\s+/).filter((x) => x && !/^(d[aeo]s?|e)$/i.test(x));
      return p.length ? (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() : '?';
    };
    function avatar(t) {
      if (!t.responsavelId) return `<span class="cr2-av vazio" role="img" aria-label="Com a secretaria, sem pessoa" title="Com a secretaria, sem pessoa">${GC.icone('user')}</span>`;
      const nome = nomeMembro(t.responsavelId);
      return `<span class="cr2-av ${tom(t.responsavelId)}" role="img" aria-label="Com ${esc(nome)}" title="${esc(nome)}">${esc(iniciais(nome))}</span>`;
    }

    // "← Todos os gabinetes" (volta à listagem, de onde também se abre outro) e, com mais de um
    // gabinete, uma aba por gabinete para trocar de sala sem passar pela lista.
    function abas(e) {
      const outros = e.gabinetes.length > 1 ? `<span class="cr-abas-sep" aria-hidden="true"></span>${e.gabinetes.map((g) => `
        <button type="button" data-gabinete="${esc(g.id)}" class="${g.id === atualId ? 'ativo' : ''}"${g.id === atualId ? ' aria-current="page"' : ''}>
          ${g.encerradoEm ? '✅' : '🚨'} ${esc(g.titulo)}</button>`).join('')}` : '';
      return `<nav class="cr-abas" aria-label="Gabinetes">
        <button type="button" data-gabinete="${GC.CRISE_NOVO}" class="cr-voltar">← Todos os gabinetes</button>${outros}</nav>`;
    }

    // ---------- Faixa escura do topo ----------
    // Quem convocou: o gabinete não guarda a pessoa, mas a auditoria guarda o "Convocou gabinete de crise"
    // (ocorrencia_gabinete) na ocorrência de origem, na hora da abertura. Sem esse registro, não se adivinha.
    function convocadoPor(g) {
      if (!g.ocorrenciaId || !GC.auditoria || !GC.auditoria.todos) return null;
      try {
        const ev = GC.auditoria.todos().find((e) => e.acao === 'ocorrencia_gabinete' && e.usuarioId && e.ref && e.ref.id === g.ocorrenciaId && Math.abs(e.t - g.abertoEm) < 5 * 60000);
        return ev ? ev.quem : null;
      } catch (e) { return null; }
    }
    // Texto (nível, título, modelo, quem convocou e as pastas): muda só quando a sala muda.
    function faixaTexto(r) {
      const g = r.gabinete;
      const fechado = !!g.encerradoEm;
      // O gabinete não guarda nível numérico (o do protótipo, "Crise · nível 3"): fica a palavra. Com g.nivel um dia,
      // ele aparece.
      const nivelN = Number.isFinite(g.nivel) ? ` · nível ${g.nivel}` : ' · ao vivo';
      const nivel = fechado ? 'Encerrado' : g.origem === 'previsao' ? 'Prontidão · preventivo' : `Crise${nivelN}`;
      const quemConvocou = convocadoPor(g);
      const quem = g.origem === 'previsao' ? `aberto pela previsão de chuva às ${hora(g.abertoEm)}`
        : quemConvocou ? `convocado por ${esc(quemConvocou)} às ${hora(g.abertoEm)}` : `convocado às ${hora(g.abertoEm)}`;
      return `<span class="cr2-nivel${fechado ? ' fim' : ''}">${fechado ? '' : '<i aria-hidden="true"></i>'}${nivel}</span>
        <h2 class="cr2-titulo">${esc(g.titulo)}</h2>
        <p class="cr2-sub">${g.modeloNome ? `Modelo "${esc(g.modeloNome)}" · ` : ''}${quem} · ${esc(r.bairro)} · ${esc(nomesAreas(g.areas))}</p>`;
    }
    // Quem está na sala: as iniciais de quem as pastas chamaram (portal do servidor).
    function membrosHtml(r) {
      const ms = r.membros || [];
      const n = ms.length;
      if (!n) return `<span class="cr2-membros-vazio">${r.gabinete.areas.length} ${r.gabinete.areas.length === 1 ? 'pasta' : 'pastas'}<small>ninguém chamado ainda</small></span>`;
      const vis = ms.slice(0, 4);
      return `<span class="cr2-membros" role="img" aria-label="${n} ${n === 1 ? 'pessoa' : 'pessoas'} na sala: ${esc(ms.map((m) => m.nome).join(', '))}">${vis.map((m) => `<span class="cr2-av ${tom(m.usuarioId)}" title="${esc(m.nome)}">${esc(iniciais(m.nome))}</span>`).join('')}${n > 4 ? `<span class="cr2-av mais">+${n - 4}</span>` : ''}</span>`;
    }
    // O relógio da sala corre a cada segundo (só o texto, por um temporizador próprio: nada se redesenha).
    const relogioTexto = (g) => {
      const s = Math.max(0, Math.floor(((g.encerradoEm || GC.agora()) - g.abertoEm) / 1000));
      return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':');
    };
    const relogioHtml = (g) => `<span class="cr2-relogio"><span data-relogio>${relogioTexto(g)}</span><small>${g.encerradoEm ? 'de sala aberta' : 'sala aberta'}</small></span>`;
    setInterval(() => {
      if (el.hidden || !el.isConnected) return;
      const g = ultimoEstado && ultimoEstado.atual ? ultimoEstado.atual.gabinete : null;
      const s = el.querySelector('[data-relogio]');
      if (g && s && !g.encerradoEm) s.textContent = relogioTexto(g);
    }, 1000);

    // Ações da faixa: Comunicado e Encerrar à vista; o que é de consulta no "⋯".
    function faixaAcoes(r) {
      const g = r.gabinete;
      const aberto = !g.encerradoEm;
      return `${aberto && pode('comunicar') ? '<button type="button" class="cr2-btn-leve" data-cr="ir-comunicado">Comunicado</button>' : ''}
        <details class="cr-mais cr2-mais" data-flutua data-grupo="cab-mais"${abertoSe('cab-mais')}><summary class="cr2-btn-circ" aria-label="Mais ações da sala" title="Mais ações">${GC.icone('dots')}</summary>
          <div class="cr-mais-menu" role="menu">
            <button type="button" role="menuitem" data-cr="mapa">Ver no mapa</button>
            <button type="button" role="menuitem" data-maia="O que falta neste gabinete?">Perguntar à Maia</button>
            ${g.ocorrenciaId ? '<button type="button" role="menuitem" data-cr="alerta">Alerta de origem</button>' : ''}
            <button type="button" role="menuitem" data-cr="afetados">Quem será afetado?</button>
            <button type="button" role="menuitem" data-cr="baixar">Baixar registro</button>
          </div>
        </details>
        ${aberto && pode('gerir') ? '<button type="button" class="cr2-btn-claro" data-cr="encerrar">Encerrar a sala</button>' : ''}`;
    }

    // Próximo passo: uma frase com o que mais pede ação agora, na ordem de urgência, no balão da Maia. Sem minutos
    // no texto: o balão só muda quando a sala muda (o relógio não troca o botão debaixo do clique).
    function proximoPasso(r) {
      const g = r.gabinete;
      if (g.encerradoEm || r.sugestaoEncerrar) return '';
      const abertas = r.tarefas.filter((t) => !FIM(t));
      const atrasadas = abertas.filter((t) => t.atrasada && !t.respostaPendente);
      const aguardando = abertas.filter((t) => t.respostaPendente);
      const pertoDoPrazo = abertas.filter(perto);
      const questoesAbertas = (r.perguntas || []).filter((q) => !q.resposta).length;
      const nomes = (l) => juntarNomes([...new Set(l.map((t) => areaDe(t.area).nome))]);
      const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
      let p = null;
      if (atrasadas.length) {
        p = { nivel: 'alerta', texto: `<b>${plural(atrasadas.length, 'demanda fora do prazo', 'demandas fora do prazo')}.</b> Cobre ${esc(nomes(atrasadas))}.`,
          botao: pode('cobrar', atrasadas[0].area) ? `<button type="button" class="btn-primario" data-cobrar="${esc(atrasadas[0].id)}">Cobrar ${esc(areaDe(atrasadas[0].area).nome)}</button>` : '' };
      } else if (!r.ultimoComunicado) {
        p = { nivel: 'pendente', texto: '<b>A população ainda não foi avisada.</b> Publique o primeiro comunicado.',
          botao: pode('comunicar') ? '<button type="button" class="btn-primario" data-cr="ir-comunicado">Escrever comunicado</button>' : '' };
      } else if (pertoDoPrazo.length) {
        p = { nivel: 'pendente', texto: `<b>${plural(pertoDoPrazo.length, 'demanda perto do prazo', 'demandas perto do prazo')}.</b> Acompanhe ${esc(nomes(pertoDoPrazo))}.`, botao: '' };
      } else if (questoesAbertas) {
        p = { nivel: 'pendente', texto: `<b>${plural(questoesAbertas, 'questão da sala', 'questões da sala')} sem resposta.</b>`,
          botao: '<button type="button" class="btn-sec" data-cr="ir-questoes">Ver as questões</button>' };
      } else if (aguardando.length) {
        p = { nivel: '', texto: `<b>Aguardando resposta</b> de ${esc(nomes(aguardando))} à cobrança.`, botao: '' };
      } else {
        p = { nivel: 'ok', texto: '<b>Tudo em dia.</b> As secretarias estão dentro do prazo.', botao: '' };
      }
      return `<div class="balao-maia cr2-passo ${p.nivel}" role="status"><span class="maia-orbe" aria-hidden="true">🛞</span>
        <div><p>${p.texto}</p><div class="cr2-passo-acoes">${p.botao}<button type="button" class="btn-sec" data-maia="O que falta neste gabinete?">Perguntar à Maia</button></div></div></div>`;
    }

    // ---------- Placar (só dados que já existem: GC.risco, a previsão, g.tarefas, g.perguntas, comunicados) ----------
    const placa = (cor, rotulo, valor, tend, extra = '', aria = '') => `<div class="v2-pl ${cor} cr2-pl"${aria ? ` role="group" aria-label="${esc(aria)}"` : ''}><small>${rotulo}</small>${tend || ''}<b>${valor}</b>${extra}</div>`;
    const contavel = (n) => `<span data-contar="${Number(n) || 0}">${num(n)}</span>`;
    function placar(e) {
      const r = e.atual;
      const g = r.gabinete;
      const p = e.risco.previsao;
      const doBairro = e.risco.areas.filter((a) => a.bairroId === g.bairroId || a.id === g.areaRiscoId);
      // 1 · Famílias na área de risco (as áreas mapeadas do bairro); sem área mapeada, os moradores afetados.
      let p1;
      if (doBairro.length) {
        const fam = doBairro.reduce((s, a) => s + (a.familias || 0), 0);
        const altas = doBairro.filter((a) => a.nivel === 'alto').length;
        p1 = placa('pessego', 'Famílias na área de risco', contavel(fam),
          altas ? `<span class="tend ruim">${altas} em risco alto</span>` : `<span class="tend neutro">${doBairro.length} ${doBairro.length === 1 ? 'área' : 'áreas'}</span>`);
      } else {
        p1 = placa('pessego', 'Moradores afetados', contavel(g.moradores), '<span class="tend neutro">estimativa</span>');
      }
      // 2 · Demandas feitas, em barra.
      const p2 = placa('ceu', 'Demandas da sala', `${contavel(r.feitas)}<span class="cr2-pl-de"> / ${r.total} ${r.total === 1 ? 'feita' : 'feitas'}</span>`,
        r.atrasadas ? `<span class="tend ruim">${r.atrasadas} fora do prazo</span>` : '',
        `<span class="v2-prog cr2-pl-prog" role="img" aria-label="${r.pct}% das demandas feitas"><i style="width:${r.pct}%"></i></span>`);
      // 3 · Questões sem resposta.
      const total = (r.perguntas || []).length;
      const sem = total - r.respondidas;
      const p3 = placa('lavanda', 'Questões sem resposta', contavel(sem), total ? `<span class="tend neutro">${r.respondidas} de ${total} respondidas</span>` : '');
      // 4 · Próxima chuva forte (crise de chuva), com o que já choveu em sólido e a previsão hachurada; nas
      // outras crises, o comunicado à população.
      let p4;
      if (g.grupo === 'chuva' && p && p.janelas && p.janelas.length) {
        const area = areaEscolhida(doBairro, doBairro.find((a) => a.id === g.areaRiscoId));
        const limite = limiteDaArea(p, area);
        const passa = limite !== null && limite > 0 ? p.janelas.find((j) => j.mm >= limite) : null;
        const max = Math.max(p.acumulado72h, ...p.janelas.map((j) => j.mm), limite > 0 ? limite : 0, 1);
        const alt = (mm) => Math.max(8, Math.round((mm / max) * 100));
        const barrinhas = `<span class="cr2-chuva" aria-hidden="true"><i class="ja" style="height:${alt(p.acumulado72h)}%"></i>${p.janelas.map((j) => `<i class="prev${limite !== null && j.mm >= limite ? ' acima' : ''}" style="height:${alt(j.mm)}%"></i>`).join('')}</span>`;
        const valor = limite !== null && limite <= 0 ? 'já passou' : passa ? `em ~${passa.horas} h` : `${p.janelas[p.janelas.length - 1].mm} mm`;
        const tend = limite !== null && limite <= 0 ? `<span class="tend ruim">limite de ${esc(area.nome)}</span>`
          : passa ? `<span class="tend ruim">passa do limite</span>` : '<span class="tend neutro">em 24 h</span>';
        const aria = `${passa || (limite !== null && limite <= 0) ? 'Próxima chuva forte' : 'Chuva prevista'}: ${valor}. Já choveu ${p.acumulado72h} mm em 72 h; previsão de ${p.janelas.map((j) => `${j.mm} mm em ${j.horas} h`).join(', ')}.`;
        p4 = placa('cr2-pl-chuva', passa || (limite !== null && limite <= 0) ? 'Próxima chuva forte' : 'Chuva prevista', valor, tend, barrinhas, aria);
      } else {
        const c = r.ultimoComunicado;
        p4 = placa('menta', 'Comunicado à população', c ? contavel(c.alcance) : '—', c ? `<span class="tend">às ${hora(c.t)}</span>` : '<span class="tend ruim">não publicado</span>',
          `<span class="cr2-pl-nota">${c ? 'pessoas alcançadas' : 'a população ainda não foi avisada'}</span>`);
      }
      return `${p1}${p2}${p3}${p4}`;
    }

    // ---------- Demandas: quadro, por secretaria ou tabela ----------
    const FORMAS_SALA = { quadro: ['Quadro', 'layout-kanban'], lista: ['Por secretaria', 'list-details'], tabela: ['Tabela', 'table'] };
    let forma = null;
    const formaAtual = () => {
      if (forma) return forma;
      let f = 'quadro';
      try { f = GC.formaDaTela ? GC.formaDaTela('crise', 'quadro') : 'quadro'; } catch (err) { /* sem preferência: o padrão */ }
      forma = FORMAS_SALA[f] ? f : 'quadro';
      return forma;
    };
    let animarVista = true; // a coleção entra com movimento só ao abrir a sala e ao trocar de forma
    const COLUNAS = [{ id: 'a_fazer', nome: 'A fazer' }, { id: 'em_andamento', nome: 'Em andamento' }, { id: 'feita', nome: 'Feita' }];
    const colunaDe = (t) => (FIM(t) ? 'feita' : t.status);
    const POSICAO = { a_fazer: 0, em_andamento: 1, feita: 2 };

    // Ordem de urgência: fora do prazo primeiro, depois o prazo mais curto; feitas no fim.
    const ordenadas = (r) => r.tarefas.slice().sort((a, b) =>
      FIM(a) - FIM(b) || (b.atrasada ? 1 : 0) - (a.atrasada ? 1 : 0) || a.restanteMin - b.restanteMin);

    // O que a sala está esperando da demanda (cobrança, resposta), em pílula.
    const marcasDemanda = (t) => {
      const m = [];
      if (t.respostaPendente) m.push('<span class="v2-sit atencao"><i></i>Aguardando resposta</span>');
      else if (t.cobrancas && !FIM(t)) m.push(`<span class="v2-sit feito"><i></i>Cobrada ${t.cobrancas}×</span>`);
      return m.length ? `<div class="cr2-marcas">${m.join('')}</div>` : '';
    };

    function cartaoDemanda(t, fechado) {
      const arrasta = !fechado && !FIM(t) && pode('avancar', t.area);
      return `<div class="v2-cc cr2-cc${t.atrasada ? ' atrasada' : ''}${FIM(t) ? ' feita' : ''}" data-demanda="${esc(t.id)}" tabindex="0" role="button" aria-haspopup="dialog"${arrasta ? ' draggable="true"' : ''}
          aria-label="${esc(t.texto)} · ${esc(areaDe(t.area).nome)} · ${esc(nomeColuna(t))}">
          <div class="v2-cc-topo">${secChip(t.area)}</div>
          <h4>${esc(t.texto)}</h4>
          ${marcasDemanda(t)}
          <div class="v2-cc-topo">${avatar(t)}<span class="dir">${contagem(t)}</span></div>
        </div>`;
    }

    function quadro(r, fechado) {
      const lista = ordenadas(r);
      return `<div class="v2-quadro cr2-quadro" style="--cols:3">${COLUNAS.map((c) => {
        const itens = lista.filter((t) => colunaDe(t) === c.id);
        return `<div class="v2-coluna cr2-coluna" data-coluna="${c.id}" role="group" aria-label="${c.nome}: ${itens.length}">
          <div class="v2-coluna-t">${c.nome}<span class="n">${itens.length}</span></div>
          ${itens.length ? itens.map((t) => cartaoDemanda(t, fechado)).join('') : '<p class="cr2-col-vazia">Nenhuma</p>'}
        </div>`;
      }).join('')}</div>`;
    }

    function porSecretaria(r) {
      const lista = ordenadas(r);
      const areas = [...new Set([...r.gabinete.areas, ...lista.map((t) => t.area)])];
      return `<div class="v2-lst cr2-lst">${areas.map((a) => {
        const ds = lista.filter((t) => t.area === a);
        if (!ds.length) return '';
        const validas = ds.filter((t) => t.status !== 'cancelada');
        const f = validas.filter((t) => t.status === 'concluida').length;
        const pct = validas.length ? Math.round((f / validas.length) * 100) : 0;
        return `<div class="v2-lst-g">${secChip(a)}<span class="mono">${f} de ${validas.length} ${validas.length === 1 ? 'feita' : 'feitas'}</span><span class="v2-prog cr2-prog-g" role="img" aria-label="${pct}% feitas"><i style="width:${pct}%"></i></span></div>
          ${ds.map((t) => `<button type="button" class="v2-lst-i" data-demanda="${esc(t.id)}" aria-haspopup="dialog">${avatar(t)}
            <span class="cr2-lst-txt"><b${FIM(t) ? ' class="feita"' : ''}>${esc(t.texto)}</b><small>${t.responsavelId ? `com ${esc(nomeMembro(t.responsavelId))}` : 'com a secretaria'} · ${nomeColuna(t)}${t.respostaPendente ? ' · aguardando resposta' : ''}</small></span>
            <span class="dir">${contagem(t)}${GC.icone('chevron-right')}</span></button>`).join('')}`;
      }).join('')}</div>`;
    }

    const COLS_TABELA = [['texto', 'Demanda'], ['area', 'Secretaria'], ['resp', 'Responsável'], ['situacao', 'Situação'], ['prazo', 'Prazo']];
    let ordemTabela = ['prazo', 1];
    const chaveOrdem = (t, k) => (k === 'texto' ? t.texto.toLowerCase()
      : k === 'area' ? areaDe(t.area).nome
        : k === 'resp' ? (t.responsavelId ? nomeMembro(t.responsavelId) : '￿')
          : k === 'situacao' ? POSICAO[colunaDe(t)]
            : FIM(t) ? 1e9 : t.restanteMin);
    function tabela(r) {
      const [k, d] = ordemTabela;
      const linhas = r.tarefas.slice().sort((a, b) => { const x = chaveOrdem(a, k); const y = chaveOrdem(b, k); return (x < y ? -1 : x > y ? 1 : 0) * d; });
      return `<div class="v2-tbl-caixa"><table class="v2-tbl cr2-tbl" aria-label="Demandas da sala"><thead><tr>${COLS_TABELA.map(([c, n]) => `<th scope="col"${k === c ? ` aria-sort="${d > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-ordenar="${c}">${n}${GC.icone('chevron-down')}</button></th>`).join('')}</tr></thead>
        <tbody>${linhas.map((t) => `<tr data-abrir data-demanda-linha="${esc(t.id)}">
          <td class="t"><button type="button" class="cr2-tbl-abrir" data-demanda="${esc(t.id)}" aria-haspopup="dialog"><b>${esc(t.texto)}</b></button></td>
          <td>${secChip(t.area)}</td>
          <td><span class="cr2-resp">${avatar(t)}${t.responsavelId ? esc(nomeMembro(t.responsavelId)) : '<span class="cr2-suave">a secretaria</span>'}</span></td>
          <td>${sitPill(t)}</td><td>${contagem(t)}</td></tr>`).join('')}</tbody></table></div>`;
    }

    function colecao(r) {
      const fechado = !!r.gabinete.encerradoEm;
      if (!r.tarefas.length) return '<p class="painel-vazio">Nenhuma demanda nesta sala.</p>';
      const f = formaAtual();
      const corpo = f === 'tabela' ? tabela(r) : f === 'lista' ? porSecretaria(r) : quadro(r, fechado);
      const entra = animarVista;
      animarVista = false;
      return `<div class="cr2-vista${entra ? ' v2-vista' : ''}" data-vista="${f}">${corpo}</div>`;
    }

    function barraDemandas(e) {
      const f = formaAtual();
      const nova = !e.atual.gabinete.encerradoEm && pode('gerir')
        ? `<button type="button" class="btn-primario btn-seta cr2-nova-btn" data-cr="nova-demanda" aria-expanded="false" aria-controls="cr2-nova">Nova demanda<span class="seta" aria-hidden="true">${GC.icone('plus')}</span></button>` : '';
      return `<div class="v2-barra-col cr2-barra-col"><h3 class="cr2-h">Demandas da sala</h3>
        <div class="dir"><div class="v2-como"><span class="rot" id="cr2-como-rot">Mostrar como</span>
          <div class="v2-seg p" role="group" aria-labelledby="cr2-como-rot">${Object.entries(FORMAS_SALA).map(([id, [nome, ic]]) => `<button type="button" data-forma="${id}" aria-pressed="${id === f}">${GC.icone(ic)}${nome}</button>`).join('')}</div></div>
        ${nova}</div></div>`;
    }

    // ---------- Folha da demanda (à direita): o detalhe e todas as ações dela ----------
    // Um botão principal pelo estado: responder (a secretaria cobrada), cobrar (fora ou perto do prazo) ou avançar.
    function acoesDemanda(t, fechado) {
      if (fechado || FIM(t) || !(pode('cobrar', t.area) || pode('avancar', t.area) || pode('gerir'))) return { principal: null, extras: [], podeResp: false, podePassar: false, naSala: [] };
      const podeResp = !!t.respostaPendente && pode('responder', t.area);
      const podeCob = pode('cobrar', t.area);
      const podeAv = pode('avancar', t.area);
      const urgente = t.atrasada || perto(t);
      // Quem responde é a pasta: na visão da cidade, responder fica entre as outras (o gabinete cobra).
      const daPasta = !(GC.visaoDe && GC.perfil) || GC.visaoDe(GC.perfil) === 'pasta';
      const principal = podeResp && daPasta ? 'responder'
        : urgente && podeCob && !t.respostaPendente ? 'cobrar'
          : podeAv ? 'avancar' : podeCob && !t.respostaPendente ? 'cobrar' : podeResp ? 'responder' : null;
      const extras = ['avancar', 'cobrar', 'responder', 'estender'].filter((x) => x !== principal
        && (x === 'avancar' ? podeAv : x === 'cobrar' ? podeCob : x === 'responder' ? podeResp : pode('gerir')));
      // O secretário passa a demanda a um servidor que está na sala (portal do servidor), ou a devolve à secretaria.
      const g = ultimoEstado && ultimoEstado.atual ? ultimoEstado.atual.gabinete : null;
      const naSala = g ? (g.membros || []).filter((m) => !m.saiuEm && m.area === t.area) : [];
      const podePassar = !!g && !!GC.podeNoGabinete && GC.podeNoGabinete('passar', g, t) && (naSala.length > 0 || !!t.responsavelId);
      return { principal, extras, podeResp, podePassar, naSala };
    }
    const ROTULO_ACAO = (t) => ({
      responder: 'Responder à cobrança',
      cobrar: t.respostaPendente ? 'Cobrar de novo' : 'Cobrar',
      avancar: PROXIMO[t.status],
      estender: '+30 min de prazo',
    });
    let formFolha = null; // 'resposta' | 'passar': o formulário aberto na folha (sobrevive ao redesenho)
    function corpoDemanda(t) {
      const fechado = !!ultimoEstado.atual.gabinete.encerradoEm;
      const a = acoesDemanda(t, fechado);
      const ultimaResp = t.respostas && t.respostas.length ? t.respostas[t.respostas.length - 1] : null;
      const id = esc(t.id);
      const formResp = a.podeResp ? `<form class="cr-form-resposta" data-form-resposta="${id}"${formFolha === 'resposta' ? '' : ' hidden'}><label class="cr-rotulo" for="cr2-resp-${id}">Resposta à cobrança</label><input id="cr2-resp-${id}" type="text" name="texto" maxlength="240" placeholder="O que está sendo feito e quando fica pronto"><button type="submit" class="btn-primario">Enviar resposta</button><small class="cr-erro" role="alert"></small></form>` : '';
      const formPassar = a.podePassar ? `<form class="cr-form-resposta cr-form-passar" data-form-passar="${id}"${formFolha === 'passar' ? '' : ' hidden'}><label class="cr-rotulo" for="cr2-passar-${id}">Passar a demanda a</label><select id="cr2-passar-${id}" name="quem">
            <option value="">A secretaria (sem pessoa)</option>${a.naSala.map((m) => `<option value="${esc(m.usuarioId)}"${m.usuarioId === t.responsavelId ? ' selected' : ''}>${esc(m.nome)}${m.cargo ? ` · ${esc(m.cargo)}` : ''}</option>`).join('')}
          </select><button type="submit" class="btn-primario">Passar</button><small class="cr-erro" role="alert"></small></form>` : '';
      return `<div class="cr2-folha-estado">${contagem(t)}${sitPill(t)}${t.respostaPendente ? '<span class="v2-sit atencao"><i></i>Aguardando resposta</span>' : ''}</div>
        ${barraPrazo(t)}
        <table class="v2-kv"><tbody>
          <tr><td>Secretaria</td><td>${esc(areaDe(t.area).nome)}</td></tr>
          <tr><td>Com quem</td><td>${t.responsavelId ? esc(nomeMembro(t.responsavelId)) : 'A secretaria (sem pessoa)'}</td></tr>
          <tr><td>Passada pela sala</td><td>às ${hora(t.criadaEm)}</td></tr>
          <tr><td>Prazo</td><td>${duracao(t.prazoMin)}</td></tr>
          ${t.cobrancas ? `<tr><td>Cobranças</td><td>${t.cobrancas}</td></tr>` : ''}
        </tbody></table>
        ${!t.respostaPendente && ultimaResp ? `<div class="cr2-questao respondida"><b>Resposta da secretaria</b><p class="cr2-q-r">${esc(ultimaResp.texto)}<small>${ultimaResp.quem ? `${esc(ultimaResp.quem)} · ` : ''}às ${hora(ultimaResp.t)}</small></p></div>` : ''}
        ${formResp}${formPassar}`;
    }
    function peDemanda(t) {
      const a = acoesDemanda(t, !!ultimoEstado.atual.gabinete.encerradoEm);
      const rot = ROTULO_ACAO(t);
      const id = esc(t.id);
      const attr = { responder: 'data-responder', cobrar: 'data-cobrar', avancar: 'data-avancar', estender: 'data-estender' };
      const btn = (x, classe) => `<button type="button" class="${classe}" ${attr[x]}="${id}">${esc(rot[x])}</button>`;
      const passar = a.podePassar ? `<button type="button" class="btn-sec" data-passar="${id}">${t.responsavelId ? 'Passar a outra pessoa' : 'Passar a um servidor'}</button>` : '';
      const outros = a.extras.map((x) => btn(x, 'btn-sec')).join('') + passar;
      return `${outros}${a.principal ? btn(a.principal, 'btn-primario') : ''}`;
    }
    const tarefaAtual = (id) => (ultimoEstado && ultimoEstado.atual ? ultimoEstado.atual.tarefas.find((t) => t.id === id) : null);
    let folha = null; // { id, ref }
    function abrirDemanda(id) {
      const t = tarefaAtual(id);
      if (!t || !GC.pecasV2) return;
      formFolha = null;
      const ref = GC.pecasV2.folha({
        topo: secChip(t.area), titulo: esc(t.texto), sub: `${esc(nomeColuna(t))} · passada às ${hora(t.criadaEm)}`,
        corpo: corpoDemanda(t), pe: `<div class="cr2-folha-pe">${peDemanda(t)}</div>`, rotulo: `Demanda: ${t.texto}`,
        aoFechar: () => { folha = null; formFolha = null; },
      });
      folha = { id, ref };
      ref.el.addEventListener('click', agirNaFolha);
      ref.el.addEventListener('submit', enviarNaFolha);
    }
    function atualizarFolha() {
      if (!folha) return;
      const t = tarefaAtual(folha.id);
      if (!t) { folha.ref.fechar(); return; }
      const ativo = document.activeElement;
      const escrevendo = folha.ref.el.contains(ativo) && ativo.matches('input, select, textarea');
      const sub = folha.ref.el.querySelector('.v2-folha-cab .sub');
      if (sub) sub.textContent = `${nomeColuna(t)} · passada às ${hora(t.criadaEm)}`;
      if (!escrevendo) trocarEm(folha.ref.el.querySelector('.v2-folha-corpo'), corpoDemanda(t));
      trocarEm(folha.ref.el.querySelector('.cr2-folha-pe'), peDemanda(t));
    }
    function agirNaFolha(ev) {
      const b = ev.target.closest && ev.target.closest('button[data-avancar], button[data-cobrar], button[data-estender], button[data-responder], button[data-passar]');
      if (!b || !folha || !ultimoEstado || !ultimoEstado.atual) return;
      const gid = ultimoEstado.atual.gabinete.id;
      const d = b.dataset;
      if (d.avancar) cb.aoAvancar(gid, d.avancar);
      else if (d.cobrar) cb.aoCobrar(gid, d.cobrar);
      else if (d.estender) { if (cb.aoEstenderPrazo) cb.aoEstenderPrazo(gid, d.estender, 30); }
      else {
        const qual = d.responder ? 'resposta' : 'passar';
        formFolha = formFolha === qual ? null : qual;
        const t = tarefaAtual(folha.id);
        if (t) trocarEm(folha.ref.el.querySelector('.v2-folha-corpo'), corpoDemanda(t));
        const campo = formFolha && folha.ref.el.querySelector(formFolha === 'resposta' ? '[data-form-resposta] input' : '[data-form-passar] select');
        if (campo) campo.focus();
      }
    }
    function enviarNaFolha(ev) {
      const f = ev.target;
      if (!folha || !ultimoEstado || !ultimoEstado.atual) return;
      const gid = ultimoEstado.atual.gabinete.id;
      if (f.dataset.formResposta) {
        ev.preventDefault();
        const texto = f.querySelector('input').value.trim();
        if (!texto) { f.querySelector('.cr-erro').textContent = 'Escreva a resposta.'; f.querySelector('input').focus(); return; }
        formFolha = null;
        if (cb.aoResponder) cb.aoResponder(gid, f.dataset.formResposta, texto);
      } else if (f.dataset.formPassar) {
        ev.preventDefault();
        const ok = cb.aoPassarDemandaSala && cb.aoPassarDemandaSala(gid, f.dataset.formPassar, f.quem.value || null);
        if (!ok) { f.querySelector('.cr-erro').textContent = 'Já está com essa pessoa.'; return; }
        formFolha = null;
        atualizarFolha();
      }
    }

    // Barra do prazo: quanto do tempo da demanda já passou (âmbar a partir de 70%, vermelho fora do prazo).
    function barraPrazo(t) {
      if (FIM(t) || !t.prazoMin) return '';
      const usado = Math.min(100, Math.max(0, usadoPct(t)));
      const nivel = t.atrasada ? 'estourado' : usado >= PERTO_PCT ? 'perto' : 'folga';
      return `<i class="cr-prazo-barra ${nivel}" aria-hidden="true"><b style="width:${usado}%"></b></i>`;
    }

    // Arrastar no quadro: só para a frente (os mesmos "Iniciar" e "Concluir"), com permissão e "Desfazer".
    const passosAte = (id, coluna) => {
      const t = tarefaAtual(id);
      if (!t || FIM(t) || !pode('avancar', t.area)) return 0;
      return Math.max(0, POSICAO[coluna] - POSICAO[colunaDe(t)]);
    };
    let arrastando = null;
    function mover(id, passos) {
      const t = tarefaAtual(id);
      if (!t || !passos || !ultimoEstado.atual) return;
      const gid = ultimoEstado.atual.gabinete.id;
      if (cb.aoMoverDemanda) cb.aoMoverDemanda(gid, id, passos);
      else for (let i = 0; i < passos; i++) cb.aoAvancar(gid, id);
      const depois = tarefaAtual(id);
      const aviso = el.querySelector('.cr-sr');
      if (aviso && depois) aviso.textContent = `${depois.texto}: ${nomeColuna(depois)}.`;
    }
    el.addEventListener('dragstart', (ev) => {
      const c = ev.target.closest && ev.target.closest('.cr2-cc[draggable="true"]');
      if (!c) return;
      arrastando = c.dataset.demanda;
      c.classList.add('arrastando');
      try { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', arrastando); } catch (err) { /* navegador sem dados no arrasto */ }
    });
    el.addEventListener('dragover', (ev) => {
      const col = ev.target.closest && ev.target.closest('.cr2-coluna');
      if (!col || !arrastando) return;
      const ok = passosAte(arrastando, col.dataset.coluna) > 0;
      el.querySelectorAll('.cr2-coluna').forEach((x) => x.classList.toggle('sobre-alvo', x === col && ok));
      if (ok) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; }
    });
    const fimArrasto = () => {
      arrastando = null;
      el.querySelectorAll('.arrastando, .sobre-alvo').forEach((x) => x.classList.remove('arrastando', 'sobre-alvo'));
    };
    el.addEventListener('drop', (ev) => {
      const col = ev.target.closest && ev.target.closest('.cr2-coluna');
      const id = arrastando;
      if (!col || !id) return;
      ev.preventDefault();
      const n = passosAte(id, col.dataset.coluna);
      fimArrasto();
      if (n > 0) mover(id, n);
    });
    el.addEventListener('dragend', () => { if (arrastando) { fimArrasto(); if (ultimoEstado && ultimoEstado.atual) preencher(ultimoEstado); } });

    // Cliques da coleção (por delegação: a coleção se redesenha com o relógio).
    el.addEventListener('click', (ev) => {
      const forma2 = ev.target.closest && ev.target.closest('button[data-forma]');
      if (forma2 && el.contains(forma2)) {
        if (forma2.dataset.forma === formaAtual()) return;
        forma = forma2.dataset.forma;
        animarVista = true;
        try { if (GC.guardarForma) GC.guardarForma('crise', forma); } catch (err) { /* sem preferência guardada: vale para a visita */ }
        el.querySelectorAll('[data-forma]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.forma === forma)));
        if (ultimoEstado && ultimoEstado.atual) trocar('.cr2-colecao', colecao(ultimoEstado.atual));
        return;
      }
      const ord = ev.target.closest && ev.target.closest('[data-ordenar]');
      if (ord) {
        const k = ord.dataset.ordenar;
        ordemTabela = [k, ordemTabela[0] === k ? -ordemTabela[1] : 1];
        if (ultimoEstado && ultimoEstado.atual) trocar('.cr2-colecao', colecao(ultimoEstado.atual));
        const novo = el.querySelector(`[data-ordenar="${k}"]`);
        if (novo) novo.focus();
        return;
      }
      const d = ev.target.closest && ev.target.closest('.cr2-colecao [data-demanda], .cr2-colecao [data-demanda-linha]');
      if (d) abrirDemanda(d.dataset.demanda || d.dataset.demandaLinha);
    });
    el.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const c = ev.target.classList && ev.target.classList.contains('cr2-cc') ? ev.target : null;
      if (!c) return;
      ev.preventDefault();
      abrirDemanda(c.dataset.demanda);
    });

    // Barras da chuva prevista (acumulada por janela). Com uma área de risco escolhida, desenha a linha
    // do limite dela e pinta de vermelho as janelas que passam do limite. Deslizamento conta também o
    // que já choveu (solo encharcado): o limite que sobra para a chuva que vem é limiar − acumulado 72 h.
    function limiteDaArea(p, a) {
      if (!a || !Number.isFinite(a.limiarMm)) return null;
      return a.limiarMm - (a.tipo === 'deslizamento' ? p.acumulado72h : 0);
    }
    function barras(p, area) {
      const limite = limiteDaArea(p, area);
      const max = Math.max(...p.janelas.map((j) => j.mm), limite > 0 ? limite * 1.08 : 0, 1);
      const acima = (j) => limite !== null && j.mm >= limite;
      const rotulo = limite === null ? '' : limite <= 0 ? `; o limite de ${area.nome} já foi atingido` : `; limite de ${area.nome}: ${limite} mm`;
      return `<div class="cr-barras" role="img" aria-label="Chuva prevista acumulada: ${p.janelas.map((j) => `${j.mm} mm em ${j.horas} h`).join(', ')}${esc(rotulo)}">
          ${p.janelas.map((j) => `<div class="cr-barra${acima(j) ? ' acima' : ''}"><b>${j.mm} mm</b><i style="height:${Math.round((j.mm / max) * 100)}%"></i><small>${j.horas} h</small></div>`).join('')}
          ${limite === null ? '' : `<span class="cr-limite${limite <= 0 ? ' atingido' : ''}" style="bottom:${limite <= 0 ? 0 : Math.round((limite / max) * 100)}%" aria-hidden="true"><em>${limite <= 0 ? 'limite já atingido' : `limite ${limite} mm`}</em></span>`}
        </div>`;
    }
    // Legenda do gráfico: qual área, quando passa do limite e o porquê do número.
    function legendaLimite(p, a) {
      const limite = limiteDaArea(p, a);
      if (limite === null) return '';
      const passa = p.janelas.find((j) => j.mm >= limite);
      return `<p class="cr-limite-legenda"><i aria-hidden="true"></i><span><b>${esc(a.nome)}</b>: ${limite <= 0
        ? 'a chuva que já caiu passou do limite da encosta'
        : `aguenta ${limite} mm${a.tipo === 'deslizamento' ? ` (limite de ${a.limiarMm} mm menos os ${p.acumulado72h} mm que já caíram)` : ''}`} · ${passa ? `passa do limite em ~${passa.horas} h` : 'não passa do limite nas próximas 24 h'}</span></p>`;
    }
    const NIVEL_TEXTO = { alto: 'alto', medio: 'médio', baixo: 'baixo' };
    const seloRisco = (a) => `<span class="sec-status ${a.nivel === 'alto' ? 'st-critico' : a.nivel === 'medio' ? 'st-atencao' : 'st-em_dia'}">risco ${NIVEL_TEXTO[a.nivel] || a.nivel}</span>`;

    // Área cujo limite aparece no gráfico: a escolhida (clique ou passar o mouse na lista) ou a sugerida.
    let areaGrafico = null;
    const areaEscolhida = (areas, sugerida) => areas.find((a) => a.id === areaGrafico) || sugerida || areas[0] || null;

    function chuva(e) {
      const p = e.risco.previsao;
      const g = e.atual.gabinete;
      const doBairro = e.risco.areas.filter((a) => a.bairroId === g.bairroId || a.id === g.areaRiscoId);
      const area = areaEscolhida(doBairro, doBairro.find((a) => a.id === g.areaRiscoId));
      return `
        ${barras(p, area)}
        <p class="cr-nota">Já choveu ${p.acumulado72h} mm em 72 h · ${esc(p.fonte)}, atualizada há ${p.atualizadaHaMin} min</p>
        ${legendaLimite(p, area)}
        ${doBairro.length ? `<h4>Áreas de risco em ${esc(e.atual.bairro)}</h4><ul class="cr-riscos">${doBairro.map((a) => `
          <li class="${area && a.id === area.id ? 'no-grafico' : ''}"><button type="button" class="cr-risco-ver" data-area-grafico="${esc(a.id)}" aria-pressed="${!!area && a.id === area.id}">${seloRisco(a)}
          <b>${esc(a.nome)}</b> · ${a.familias} famílias${a.horasAte ? ` · limite em ~${a.horasAte} h` : ''}</button><small>${esc(a.acao)}</small></li>`).join('')}</ul>` : ''}`;
    }

    // Mini-mapa da sala (SVG, sem carregar outro mapa): o bairro do gabinete e os vizinhos, as áreas de
    // risco (a do gabinete em destaque) e as ocorrências abertas por perto; a de origem pulsa.
    // Cores da v2 (tokens.css): --g-alta, --g-media, --g-baixa como preenchimento; --tinta e --suave no resto.
    const COR_SEV = { critica: '#e5484d', alta: '#f5923e', media: '#f2c94c' };
    // As mesmas cores da camada de risco do mapa (e a mesma hachura a 16°: área nunca é só mancha de cor).
    const COR_RISCO = (GC.mapaLogica && GC.mapaLogica.COR_RISCO) || { alto: '#e5484d', medio: '#f2c94c', baixo: '#6b7080' };
    const COR_HACHURA = { alto: COR_RISCO.alto, medio: '#14161c', baixo: COR_RISCO.baixo };
    function miniMapa(e) {
      const g = e.atual.gabinete;
      const foco = GC.data.bairros.find((b) => b.id === g.bairroId);
      if (!foco || !Array.isArray(foco.poligono) || !foco.poligono.length) return '<p class="painel-vazio">Sem o contorno do bairro para desenhar o mapa.</p>';
      const areaG = e.risco.areas.find((a) => a.id === g.areaRiscoId);
      const origem = (e.pontos || []).find((o) => o.id === g.ocorrenciaId);
      const base = [...foco.poligono, ...(areaG ? areaG.poligono : []), ...(origem ? [[origem.lat, origem.lng]] : [])];
      const lats = base.map((x) => x[0]);
      const lngs = base.map((x) => x[1]);
      let [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
      const folgaLat = (maxLat - minLat) * 0.6 || 0.004;
      const folgaLng = (maxLng - minLng) * 0.6 || 0.004;
      minLat -= folgaLat; maxLat += folgaLat; minLng -= folgaLng; maxLng += folgaLng;
      const W = 320;
      const H = 200;
      const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
      const s = Math.min(W / ((maxLng - minLng) * k), H / (maxLat - minLat));
      const ox = (W - (maxLng - minLng) * k * s) / 2;
      const oy = (H - (maxLat - minLat) * s) / 2;
      const P = ([lat, lng]) => [ox + (lng - minLng) * k * s, oy + (maxLat - lat) * s];
      const caminho = (pts) => `M${pts.map((x) => P(x).map((n) => n.toFixed(1)).join(' ')).join('L')}Z`;
      const dentro = ([x, y]) => x > -20 && x < W + 20 && y > -20 && y < H + 20;
      const bairros = GC.data.bairros.filter((b) => Array.isArray(b.poligono) && b.poligono.some((x) => dentro(P(x))));
      const riscos = e.risco.areas.filter((a) => Array.isArray(a.poligono) && a.poligono.some((x) => dentro(P(x))));
      const pontos = (e.pontos || []).filter((o) => dentro(P([o.lat, o.lng])));
      const equipes = pontos.filter((o) => o.equipe); // equipe a caminho ou no local da ocorrência
      const svg = `<svg class="cr-minimapa-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de ${esc(foco.nome)}: ${riscos.length} ${riscos.length === 1 ? 'área de risco' : 'áreas de risco'} e ${pontos.length} ${pontos.length === 1 ? 'ocorrência aberta' : 'ocorrências abertas'} por perto">
          ${bairros.map((b) => `<path d="${caminho(b.poligono)}" class="cr-mm-bairro${b.id === foco.id ? ' foco' : ''}"><title>${esc(b.nome)}</title></path>`).join('')}
          ${GC.grafismo && riscos.length ? `<defs>${Object.entries(COR_HACHURA).map(([k, c]) => GC.grafismo.hachuraSvg(`cr-mm-hachura-${k}`, c)).join('')}</defs>` : ''}
          ${riscos.map((a) => `<path d="${caminho(a.poligono)}" class="cr-mm-risco${a.id === g.areaRiscoId ? ' do-gabinete' : ''}" style="--cor:${COR_RISCO[a.nivel] || '#6b7080'}"><title>${esc(a.nome)} · risco ${NIVEL_TEXTO[a.nivel] || a.nivel}</title></path>${GC.grafismo ? `<path d="${caminho(a.poligono)}" class="cr-mm-hachura" fill="url(#cr-mm-hachura-${COR_HACHURA[a.nivel] ? a.nivel : 'baixo'})" aria-hidden="true"/>` : ''}`).join('')}
          ${bairros.filter((b) => b.id !== foco.id && b.centro && dentro(P(b.centro))).map((b) => { const [x, y] = P(b.centro); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="cr-mm-nome">${esc(b.nome)}</text>`; }).join('')}
          ${(() => {
            // O nome do bairro do gabinete vai acima do contorno (abaixo, se não couber): nunca sob o
            // ponto de origem, que fica no meio do bairro.
            const ys = foco.poligono.map((x) => P(x)[1]);
            const xs = foco.poligono.map((x) => P(x)[0]);
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
            const topo = Math.min(...ys) - 6;
            const y = topo >= 12 ? topo : Math.max(...ys) + 14;
            return `<text x="${cx.toFixed(1)}" y="${y.toFixed(1)}" class="cr-mm-nome foco">${esc(foco.nome)}</text>`;
          })()}
          ${pontos.slice().sort((a, b) => (a.id === g.ocorrenciaId) - (b.id === g.ocorrenciaId) || (a.bairroId === g.bairroId) - (b.bairroId === g.bairroId)).map((o) => {
            const [x, y] = P([o.lat, o.lng]);
            const eOrigem = o.id === g.ocorrenciaId;
            const doBairro = eOrigem || o.bairroId === g.bairroId;
            return `<g class="cr-mm-ponto${eOrigem ? ' origem' : ''}${doBairro ? '' : ' fora'}" data-ponto="${esc(o.id)}" tabindex="0" role="button" aria-label="${esc(o.titulo)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${eOrigem ? 7 : doBairro ? 5 : 3.5}" fill="${COR_SEV[o.severidade] || '#6b7080'}"><title>${esc(o.titulo)}</title></circle>${eOrigem ? `<circle class="cr-mm-anel" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>` : ''}</g>`;
          }).join('')}
          ${equipes.map((o) => {
            const [x, y] = P([o.lat, o.lng]);
            return `<g class="cr-mm-equipe${o.noLocal ? ' no-local' : ''}" aria-hidden="true"><rect x="${(x + 5).toFixed(1)}" y="${(y - 13).toFixed(1)}" width="10" height="10" rx="3"/><title>${esc(o.equipe)} · ${o.noLocal ? 'no local' : 'a caminho'}</title></g>`;
          }).join('')}
        </svg>`;
      const noBairro = pontos.filter((o) => o.id !== g.ocorrenciaId && o.bairroId === g.bairroId).length;
      const vizinhas = pontos.filter((o) => o.id !== g.ocorrenciaId && o.bairroId !== g.bairroId).length;
      return `${svg}
        <ul class="cr-mm-legenda">
          <li><i class="bairro"></i>${esc(foco.nome)}</li>
          ${riscos.length ? '<li><i class="risco"></i>Área de risco</li>' : ''}
          ${origem ? '<li><i class="origem"></i>Ocorrência de origem</li>' : ''}
          ${noBairro ? `<li><i class="ponto"></i>${noBairro} ${noBairro === 1 ? 'outra aberta' : 'outras abertas'} no bairro</li>` : ''}
          ${vizinhas ? `<li><i class="ponto fora"></i>${vizinhas} nos vizinhos</li>` : ''}
          ${equipes.length ? `<li><i class="equipe"></i>${equipes.length} ${equipes.length === 1 ? 'equipe em campo' : 'equipes em campo'} · ${equipes.filter((o) => o.noLocal).length} no local</li>` : ''}
        </ul>`;
    }

    // Fase sugerida: sem comunicado ainda é alerta; depois, atualização; com tudo feito, normalização.
    function faseSugerida(r) {
      if (!r.gabinete.comunicados.length) return 'alerta';
      return r.total && r.feitas === r.total ? 'normalizacao' : 'atualizacao';
    }

    function formulario(e) {
      const g = e.atual.gabinete;
      if (g.encerradoEm) return '<p class="painel-vazio">Gabinete encerrado: não há novos comunicados.</p>';
      if (!pode('comunicar')) return '<p class="painel-vazio">O comunicado à população é publicado pelo Gabinete do Prefeito.</p>';
      const fase = faseSugerida(e.atual);
      const r = (e.rascunhos || {})[fase] || { texto: '', sms: '' };
      return `<form class="cr-form">
        <div class="cr-fases" role="group" aria-label="Modelo do comunicado">${GC.FASES_COMUNICADO.map((f) => `
          <button type="button" data-fase="${f.id}" aria-pressed="${f.id === fase}">${esc(f.nome)}</button>`).join('')}
        </div>
        <label class="cr-rotulo" for="cr-texto">Texto completo · WhatsApp, redes e rádio</label>
        <textarea id="cr-texto" rows="5" aria-describedby="cr-contador">${esc(r.texto)}</textarea>
        <small class="cr-contador" id="cr-contador"></small>
        <div class="cr-sms-bloco">
          <label class="cr-rotulo" for="cr-sms">Versão SMS · sem acentos, para caber em uma mensagem</label>
          <textarea id="cr-sms" rows="2" aria-describedby="cr-contador-sms">${esc(r.sms)}</textarea>
          <small class="cr-contador" id="cr-contador-sms"></small>
        </div>
        <fieldset class="cr-canais"><legend>Canais</legend>${GC.CANAIS_COMUNICADO.map((c, i) => `
          <label class="cr-canal"><input type="checkbox" name="canal" value="${c.id}"${i < 2 ? ' checked' : ''}><span><b>${esc(c.nome)}</b><small>~${num(c.alcance(g))}</small></span></label>`).join('')}
        </fieldset>
        ${GC.textoInscritosAvisos ? `<small class="cr-inscritos"><i class="ti ti-device-mobile-message" aria-hidden="true"></i> ${esc(GC.textoInscritosAvisos(g.bairroId))}</small>` : ''}
        <p class="cr-erro" role="alert" hidden></p>
        <p class="cr-ok" role="status" hidden></p>
        <div class="cr-form-rodape">
          <span class="cr-alcance" aria-live="polite"></span>
          <button type="submit" class="btn-primario btn-seta">Publicar comunicado<span class="seta" aria-hidden="true">${GC.icone('send')}</span></button>
        </div>
      </form>`;
    }

    const NOME_FASE = Object.fromEntries((GC.FASES_COMUNICADO || []).map((f) => [f.id, f.nome]));
    function publicados(r) {
      const lista = r.gabinete.comunicados.slice().reverse();
      if (!lista.length) return '';
      return `<h4>Publicados</h4><ul class="cr-publicados">${lista.map((c) => `
        <li><small>${c.fase && NOME_FASE[c.fase] ? `<span class="cr-fase-tag">${esc(NOME_FASE[c.fase])}</span> ` : ''}${hora(c.t)} · ${c.canais.map((id) => esc((GC.CANAIS_COMUNICADO.find((x) => x.id === id) || { nome: id }).nome)).join(', ')} · ~${num(c.alcance)} pessoas</small><p>${esc(c.texto)}</p>${c.textoSms ? `<p class="cr-publicado-sms"><b>SMS:</b> ${esc(c.textoSms)}</p>` : ''}</li>`).join('')}</ul>`;
    }

    // Linha do tempo: a cor do ponto diz de onde veio o registro (gabinete, secretaria, cobrança,
    // comunicado, encerramento ou a ocorrência de origem).
    const tipoRegistro = (x) => (x.ocorrencia ? 'oc'
      : x.tipo === 'atualizacao' || /^Dúvida para a sala/.test(x.texto) ? 'eq'
      : /^Comunicado publicado/.test(x.texto) ? 'com'
        : /cobrou/.test(x.texto) ? 'cob'
          : /^Gabinete encerrado/.test(x.texto) ? 'fim'
            : x.quem === 'Gabinete do Prefeito' ? 'gab' : 'sec');
    // Filtros do registro: cada tipo de linha cai num grupo.
    const FILTROS_REGISTRO = [
      { id: 'tudo', nome: 'Tudo', tipos: null },
      { id: 'gabinete', nome: 'Gabinete', tipos: ['gab', 'cob', 'fim'] },
      { id: 'secretarias', nome: 'Secretarias', tipos: ['sec'] },
      { id: 'equipe', nome: 'Equipe', tipos: ['eq'] }, // atualizações e dúvidas de quem está na sala (portal do servidor)
      { id: 'comunicados', nome: 'Comunicados', tipos: ['com'] },
      { id: 'ocorrencia', nome: 'Ocorrência', tipos: ['oc'] },
    ];
    let filtroRegistro = 'tudo';
    // Registro ao vivo: a novidade entra em cima (com um movimento curto, uma vez); os últimos à vista, o resto no
    // "Ver todo o registro" (sem rolagem dentro do cartão).
    const ICONE_REGISTRO = { oc: 'alert-triangle', eq: 'users', com: 'speakerphone', cob: 'bell-ringing', fim: 'circle-check', gab: 'building', sec: 'checklist' };
    const MAX_REGISTRO = 8;
    let registroTodo = false;
    let vistosRegistro = null; // linhas já mostradas nesta sala (as que chegam depois entram com movimento)
    const chaveRegistro = (x) => `${x.t}|${x.quem}|${x.texto}`;
    function registro(r) {
      const f = FILTROS_REGISTRO.find((x) => x.id === filtroRegistro) || FILTROS_REGISTRO[0];
      const linhas = f.tipos ? r.registro.filter((x) => f.tipos.includes(tipoRegistro(x))) : r.registro;
      const primeira = !vistosRegistro;
      if (primeira) vistosRegistro = new Set();
      const novas = new Set(linhas.map(chaveRegistro).filter((k) => !primeira && !vistosRegistro.has(k)));
      linhas.forEach((x) => vistosRegistro.add(chaveRegistro(x)));
      if (!linhas.length) return '<p class="painel-vazio">Nada deste tipo no registro.</p>';
      const vis = registroTodo ? linhas : linhas.slice(0, MAX_REGISTRO);
      const mais = linhas.length > MAX_REGISTRO ? `<button type="button" class="cr-link cr2-reg-mais" data-registro-todo>${registroTodo ? 'Mostrar só os últimos' : `Ver todo o registro (${linhas.length})`}</button>` : '';
      return `<ol class="cr2-feed">${vis.map((x) => { const tipo = tipoRegistro(x); return `
        <li class="cr-reg-${tipo}${novas.has(chaveRegistro(x)) ? ' novo' : ''}"><span class="q" aria-hidden="true">${GC.icone(ICONE_REGISTRO[tipo])}</span><span><b>${esc(x.quem)}</b> ${esc(x.texto)}</span><time class="mono">${hora(x.t)}</time></li>`; }).join('')}</ol>${mais}`;
    }

    function filtrosRegistro() {
      return `${FILTROS_REGISTRO.map((f) => `
        <button type="button" data-filtro="${f.id}" aria-pressed="${f.id === filtroRegistro}">${esc(f.nome)}</button>`).join('')}`;
    }

    // Registro em texto, para anexar ao relatório ou mandar por e-mail.
    function baixarRegistro(r) {
      const g = r.gabinete;
      const quando = (t) => new Date(t).toLocaleString('pt-BR');
      const linhas = r.registro.slice().reverse().map((x) => `${quando(x.t)} · ${x.quem} · ${x.texto}`);
      const cab = [`Gabinete de crise: ${g.titulo}`, `Bairro: ${r.bairro}`, `Aberto em ${quando(g.abertoEm)}${g.encerradoEm ? ` · encerrado em ${quando(g.encerradoEm)}` : ''}`, ''];
      const blob = new Blob([[...cab, ...linhas].join('\n')], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `registro-${g.id}.txt`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    }

    // Aviso para encerrar quando a crise parece resolvida (ocorrência resolvida, risco baixou, tudo feito).
    function sugestao(r) {
      if (!r.sugestaoEncerrar || r.gabinete.encerradoEm) return '';
      return `<div class="cr-sugestao" role="status"><span><b>Sugerimos encerrar este gabinete.</b> ${esc(r.sugestaoEncerrar)}</span>${pode('gerir') ? '<button type="button" class="btn-sec" data-cr="encerrar">Encerrar agora</button>' : ''}</div>`;
    }

    // Balanço do gabinete encerrado: o que foi feito, em quanto tempo, por secretaria.
    function balancoHtml(r) {
      const b = r.balanco;
      if (!b) return '';
      return `<section class="painel-card cr-balanco"><h3>Balanço da crise</h3>
        ${b.motivo ? `<p class="cr-balanco-motivo"><b>Motivo do encerramento:</b> ${esc(b.motivo)}</p>` : ''}
        <div class="cr-balanco-num">
          <div><b>${GC.tempoTexto(b.duracaoMin)}</b><small>de duração</small></div>
          <div><b>${b.concluidas}/${b.total}</b><small>demandas concluídas${b.canceladas ? ` · ${b.canceladas} canceladas` : ''}</small></div>
          <div><b>${b.concluidas ? `${b.noPrazo}/${b.concluidas}` : '—'}</b><small>concluídas no prazo</small></div>
          <div><b>${b.cobrancas}</b><small>${b.cobrancas === 1 ? 'cobrança' : 'cobranças'} do prefeito</small></div>
          <div><b>${b.comunicados}</b><small>${b.comunicados === 1 ? 'comunicado' : 'comunicados'}${b.alcance ? ` · até ~${num(b.alcance)} pessoas` : ''}</small></div>
        </div>
        <div class="cr-balanco-tabela-wrap"><table class="cr-balanco-tabela"><thead><tr><th>Secretaria</th><th>Concluídas</th><th>Tempo médio</th><th>Cobranças</th></tr></thead><tbody>
          ${b.porArea.map((x) => `<tr><td>${x.secretaria.emoji} ${esc(x.secretaria.nome)}</td><td>${x.concluidas}/${x.total}${x.canceladas ? ` <small>(${x.canceladas} cancelada${x.canceladas > 1 ? 's' : ''})</small>` : ''}</td><td>${x.minutos === null ? '—' : GC.tempoTexto(x.minutos)}</td><td>${x.cobrancas}</td></tr>`).join('')}
        </tbody></table></div>
      </section>`;
    }

    // Nova tarefa avulsa (só quem gere o gabinete, com a sala aberta).
    function formTarefa(e) {
      if (e.atual.gabinete.encerradoEm || !pode('gerir')) return '';
      // Aberto pelo botão "Nova demanda" da barra da coleção (data-cr="nova-demanda").
      return `<div class="cr2-nova" id="cr2-nova" hidden>
        <form class="cr-form-tarefa">
          <label><span>Secretaria</span><select name="area">${GC.data.areas.map((a) => `<option value="${esc(a.id)}">${esc(a.secretaria ? a.secretaria.nome : a.nome)}</option>`).join('')}</select></label>
          <label class="cr-form-tarefa-texto"><span>O que fazer</span><input name="texto" maxlength="160" placeholder="Ex.: Liberar a escola municipal como abrigo"></label>
          <label><span>Prazo</span><select name="prazo">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}"${m === 60 ? ' selected' : ''}>${GC.tempoTexto(m)}</option>`).join('')}</select></label>
          <button type="submit" class="btn-primario">Criar demanda</button>
          <p class="cr-erro" role="alert" hidden></p>
        </form></div>`;
    }

    // ---------- Questões da sala (vêm do modelo; quem gere põe outras ou tira) ----------
    // Responde quem gere o gabinete ou a secretaria que tem tarefa na sala.
    const podeResponderQuestao = (g) => pode('gerir') || g.areas.some((a) => pode('avancar', a));
    function questoes(r) {
      const g = r.gabinete;
      const lista = r.perguntas || [];
      if (!lista.length) return '<p class="painel-vazio">Nenhuma questão nesta sala.</p>';
      const aberto = !g.encerradoEm;
      const responde = aberto && podeResponderQuestao(g);
      const tira = aberto && pode('gerir');
      const form = (q, escondido) => `<form class="cr-form-questao" data-form-questao="${esc(q.id)}"${escondido ? ' hidden' : ''}>
          <input maxlength="300" placeholder="Resposta" aria-label="Resposta para: ${esc(q.texto)}" value="${esc(q.resposta || '')}">
          <button type="submit" class="btn-sec">${q.resposta ? 'Salvar resposta' : 'Responder'}</button>
        </form>`;
      // Para quem é a questão: a pasta em pílula (ou a pessoa da sala).
      const para = (q) => (!q.para ? '' : q.para.usuarioId ? `<span class="cr2-sec">${GC.icone('user')} ${esc(q.para.nome)}</span>` : secChip(q.para.area));
      const item = (q) => `<li class="cr2-questao ${q.resposta ? 'respondida' : 'pendente'}">
          ${para(q)}<b>${esc(q.texto)}</b>
          ${q.resposta
            ? `<p class="cr2-q-r">${esc(q.resposta)}<small>${q.quem ? `${esc(q.quem)} · ` : ''}às ${hora(q.respondidaEm)}${responde ? ` · <button type="button" class="cr-link" data-mudar-questao="${esc(q.id)}">Mudar</button>` : ''}</small></p>`
            : `<p class="cr2-q-pend">${GC.icone('clock')}<span>sem resposta</span><span class="cr2-q-acoes">${tira ? `<button type="button" class="cr-link cr-link-suave" data-tirar-questao="${esc(q.id)}">Tirar</button>` : ''}${responde ? `<button type="button" class="cr2-btn-p" data-mudar-questao="${esc(q.id)}">Responder</button>` : ''}</span></p>`}
          ${responde ? form(q, true) : ''}
        </li>`;
      // Sem resposta primeiro: é o que a sala ainda precisa descobrir.
      const ordem = lista.slice().sort((a, b) => (a.resposta ? 1 : 0) - (b.resposta ? 1 : 0));
      return `<ul class="cr2-questoes">${ordem.map(item).join('')}</ul>`;
    }
    function formQuestao(e) {
      if (e.atual.gabinete.encerradoEm || !pode('gerir')) return '';
      // A questão pode ser apontada a uma secretaria da sala ou a quem foi chamado para ela (portal do servidor).
      const g = e.atual.gabinete;
      const nomeArea = (a) => (GC.data.areas.find((x) => x.id === a) || { nome: a }).nome;
      const membros = (g.membros || []).filter((m) => !m.saiuEm);
      const para = `<select name="para" aria-label="Para quem é a questão"><option value="">Para a sala inteira</option>
          <optgroup label="Uma secretaria">${g.areas.map((a) => `<option value="area:${esc(a)}">${esc(nomeArea(a))}</option>`).join('')}</optgroup>
          ${membros.length ? `<optgroup label="Quem está na sala">${membros.map((m) => `<option value="u:${esc(m.usuarioId)}">${esc(m.nome)}</option>`).join('')}</optgroup>` : ''}</select>`;
      return `<details class="cr-nova-tarefa"><summary>+ Nova questão</summary>
        <form class="cr-form-questao-nova"><input name="texto" maxlength="160" placeholder="Ex.: A ponte do rio aguenta o tráfego?" aria-label="Nova questão">${para}<button type="submit" class="btn-primario">Pôr na sala</button></form></details>`;
    }

    // ---------- Equipe da sala (portal do servidor): quem a pasta chamou, os pedidos da sala e as dúvidas ----------
    function equipe(r) {
      const g = r.gabinete;
      const aberto = !g.encerradoEm;
      const nomeArea = (a) => (GC.data.areas.find((x) => x.id === a) || { nome: a }).nome;
      const podeNo = (acao, alvo) => !!GC.podeNoGabinete && GC.podeNoGabinete(acao, g, alvo);
      const porPasta = g.areas.map((a) => {
        const ms = r.membros.filter((m) => m.area === a);
        const chama = aberto && podeNo('chamar', a);
        const livres = chama && GC.servidoresParaSala ? GC.servidoresParaSala(g, a) : [];
        const pedido = r.pedidosMembro.find((p) => p.area === a);
        if (!ms.length && !chama && !pedido) return '';
        return `<li class="cr-eq-pasta${pedido ? ' pedido' : ''}"><b>${esc(nomeArea(a))}</b>
            ${pedido ? `<p class="cr-eq-pedido">📣 A sala pediu alguém: ${esc(pedido.motivo)}</p>` : ''}
            ${ms.length ? `<ul class="cr-eq-membros">${ms.map((m) => `<li><span>👤 <b>${esc(m.nome)}</b>${m.cargo ? ` · ${esc(m.cargo)}` : ''}<small> · chamado(a) às ${hora(m.chamadoEm)}${m.vistoEm ? ' · já viu' : ' · ainda não abriu'}</small></span>${aberto && chama ? `<button type="button" class="cr-link cr-link-suave" data-dispensar="${esc(m.usuarioId)}">Tirar da sala</button>` : ''}</li>`).join('')}</ul>` : '<p class="cr-nota">Ninguém da pasta chamado ainda.</p>'}
            ${livres.length ? `<form class="cr-form-chamar" data-chamar-area="${esc(a)}"><select name="quem" aria-label="Servidor da ${esc(nomeArea(a))}">${livres.map((u) => { const d = GC.disponibilidadeServidor ? GC.textoDisponibilidade(GC.disponibilidadeServidor(u)) : ''; return `<option value="${esc(u.id)}">${esc(u.nome)} · ${esc(u.cargo)}${d ? ` · ${esc(d)}` : ''}</option>`; }).join('')}</select><button type="submit" class="btn-sec">Chamar para a sala</button></form>` : ''}
          </li>`;
      }).join('');
      const pedir = aberto && podeNo('pedir') ? `<details class="cr-nova-tarefa"><summary>+ Pedir alguém de uma pasta</summary>
          <form class="cr-form-pedir"><select name="area" aria-label="Pasta">${GC.data.areas.map((a) => `<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('')}</select>
          <input name="motivo" maxlength="200" placeholder="Ex.: um técnico para avaliar a encosta" aria-label="Para quê"><button type="submit" class="btn-primario">Pedir</button></form>
          <p class="cr-nota">O secretário da pasta escolhe quem vem.</p></details>` : '';
      const responde = aberto && podeNo('esclarecer');
      const abertas = r.duvidas.filter((d) => !d.resposta);
      const respondidas = r.duvidas.filter((d) => d.resposta).slice(-3).reverse();
      const duvidas = r.duvidas.length ? `<h4 class="cr-eq-tit">Dúvidas da equipe${abertas.length ? ` <span class="cr-conta alerta">${abertas.length}</span>` : ''}</h4><ul class="cr-questoes">
          ${abertas.map((d) => `<li class="pendente"><div class="cr-questao-topo"><b>${esc(d.texto)}</b></div><small class="cr-nota">${esc(d.quem)} · às ${hora(d.t)}</small>
            ${responde ? `<form class="cr-form-questao" data-form-duvida="${esc(d.id)}"><input maxlength="300" placeholder="Resposta" aria-label="Resposta para: ${esc(d.texto)}"><button type="submit" class="btn-sec">Responder</button></form>` : ''}</li>`).join('')}
          ${respondidas.map((d) => `<li class="respondida"><div class="cr-questao-topo"><b>${esc(d.texto)}</b></div><p class="cr-questao-resposta">${esc(d.resposta)}<small>${esc(d.quem)} perguntou · ${esc(d.respondidaPor || '')} respondeu às ${hora(d.respondidaEm)}</small></p></li>`).join('')}</ul>` : '';
      if (!porPasta && !pedir && !duvidas) return '<p class="painel-vazio">Ninguém chamado para a sala. Quem chama é o secretário de cada pasta.</p>';
      return `${porPasta ? `<ul class="cr-eq">${porPasta}</ul>` : ''}${pedir}${duvidas}`;
    }
    function ligarFormQuestao(e) {
      const form = el.querySelector('.cr-form-questao-nova');
      if (!form) return;
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const texto = form.texto.value.trim();
        if (!texto) { form.texto.focus(); return; }
        const v = form.para ? form.para.value : '';
        const para = v.startsWith('area:') ? { area: v.slice(5) } : v.startsWith('u:') ? { usuarioId: v.slice(2) } : null;
        const q = cb.aoAdicionarQuestao ? cb.aoAdicionarQuestao(e.atual.gabinete.id, texto, para) : null;
        if (!q) { form.texto.setCustomValidity('Essa questão já está na sala.'); form.texto.reportValidity(); form.texto.setCustomValidity(''); return; }
        form.texto.value = '';
        const caixa = form.closest('.cr2-nova');
        if (caixa) caixa.hidden = true;
        const b = el.querySelector('[data-cr="nova-demanda"]');
        if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
      };
    }

    // ---------- Revisar antes de abrir: o modelo do tipo, com tarefas e questões que dá para mudar ----------
    // Resumo do que a sala vai ter, ao lado do botão de abrir: quem é notificado decide a convocação.
    function resumoPlano(plano) {
      const areas = [...new Set(plano.tarefas.map((t) => t.area))];
      const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
      if (!areas.length) return 'Nenhuma secretaria será notificada.';
      return `<b>${n(areas.length, 'secretaria será notificada', 'secretarias serão notificadas')}</b>: ${esc(nomesAreas(areas))} · ${n(plano.tarefas.length, 'demanda', 'demandas')} · ${n(plano.perguntas.length, 'questão', 'questões')}`;
    }
    function abrirPreparar(chave) {
      const x = todasDecisoes(ultimoEstado).find((d) => d.chave === chave);
      if (!x || !x.crise || !pode('abrir')) return;
      const antigo = document.getElementById('cr-dialogo');
      if (antigo) antigo.remove();
      const modelos = GC.modelosCrise ? GC.modelosCrise.lista() : [];
      let modeloId = ((GC.modelosCrise && GC.modelosCrise.doTipo(x.crise.tipo)) || {}).id || null;
      const prev = x.tipo === 'prev';
      const corpo = () => {
        const p = GC.planoGabinete(Object.assign({ modeloId }, x.crise));
        return GC.editorTarefasCrise({ tarefas: p.tarefas, perguntas: p.perguntas });
      };
      const dlg = document.createElement('dialog');
      dlg.id = 'cr-dialogo';
      dlg.className = 'cr-dialogo cr-preparar';
      dlg.setAttribute('aria-labelledby', 'cr-dialogo-titulo');
      dlg.innerHTML = `<form method="dialog" class="cr-dialogo-form">
        <h3 id="cr-dialogo-titulo">${prev ? 'Abrir gabinete preventivo' : 'Convocar gabinete de crise'}</h3>
        <p class="cr-dialogo-sub">${esc(x.titulo)}</p>
        <label class="cr-rotulo" for="cr-modelo">Modelo</label>
        <select id="cr-modelo">${modelos.map((m) => `<option value="${esc(m.id)}"${m.id === modeloId ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}</select>
        <p class="cr-nota">O que vem do modelo pode mudar aqui e vale só para este gabinete. As secretarias com demanda são notificadas ao abrir.${pode('modelos') ? ' <button type="button" class="cr-link" data-editar-modelo>Editar o modelo</button>' : ''}</p>
        <div class="cr-preparar-corpo">${corpo()}</div>
        <p class="cr-erro" role="alert" hidden></p>
        <div class="cr-dialogo-botoes cr-preparar-rodape">
          <p class="cr-preparar-resumo" aria-live="polite"></p>
          <button type="submit" value="voltar" class="btn-sec">Cancelar</button>
          <button type="submit" value="ok" class="btn-primario cr-btn-encerrar">🚨 ${prev ? 'Abrir gabinete preventivo' : 'Convocar gabinete'}</button>
        </div>
      </form>`;
      document.body.appendChild(dlg);
      const area = dlg.querySelector('.cr-preparar-corpo');
      const resumo = dlg.querySelector('.cr-preparar-resumo');
      const resumir = () => { resumo.innerHTML = resumoPlano(GC.lerEditorTarefasCrise(area)); };
      GC.ligarEditorTarefasCrise(area);
      resumir();
      // Linha posta ou tirada no editor: o clique muda o DOM no mesmo tique; o resumo vem logo depois.
      area.addEventListener('input', resumir);
      area.addEventListener('change', resumir);
      area.addEventListener('click', () => setTimeout(resumir, 0));
      dlg.querySelector('#cr-modelo').onchange = (ev) => {
        modeloId = ev.target.value;
        area.innerHTML = corpo();
        GC.ligarEditorTarefasCrise(area);
        resumir();
      };
      const editar = dlg.querySelector('[data-editar-modelo]');
      if (editar) editar.onclick = () => { dlg.close(); dlg.remove(); if (cb.aoIrModelos) cb.aoIrModelos(modeloId); };
      // Mesmo cuidado da janela de encerrar: decide no envio, pelo botão clicado. Esc só fecha.
      let decidido = false;
      dlg.querySelector('form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (decidido) return;
        if (!(ev.submitter && ev.submitter.value === 'ok')) { decidido = true; dlg.close(); dlg.remove(); return; }
        const plano = Object.assign({ modeloId }, GC.lerEditorTarefasCrise(area));
        if (!plano.tarefas.length) {
          const erro = dlg.querySelector('.cr-erro');
          erro.textContent = 'Deixe ao menos uma demanda para alguma secretaria.';
          erro.hidden = false;
          return;
        }
        decidido = true;
        dlg.close();
        dlg.remove();
        if (prev) cb.aoPreventivo(x.id, plano); else cb.aoConvocar(x.id, plano);
      });
      dlg.addEventListener('close', () => { if (dlg.isConnected) dlg.remove(); });
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else if (prev) cb.aoPreventivo(x.id); else cb.aoConvocar(x.id);
    }

    // ---------- Listagem (#/crise/novo, ou sem gabinete aberto) ----------
    // Ordem de leitura: como está a cidade (faixa de status) → as salas abertas → o que pede decisão
    // agora (abrir/convocar) → o contexto (chuva prevista e áreas de risco). Mesma linguagem visual do
    // detalhe: vermelho só no que está ao vivo ou pede ação.
    const bairroNome = (id) => (GC.data.bairros.find((b) => b.id === id) || { nome: id }).nome;
    const areaDe = (id) => GC.data.areas.find((x) => x.id === id) || { nome: id, emoji: '' };
    const SEV = { critica: [GC.nomeUrgencia('critica'), 'st-critico'], alta: [GC.nomeUrgencia('alta'), 'st-critico'], media: [GC.nomeUrgencia('media'), 'st-atencao'] };
    const juntarNomes = (n) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0] || '');
    const nomesAreas = (areas) => juntarNomes(areas.map((a) => areaDe(a).nome));
    const MAX_DECISOES = 3;
    let verTodasDecisoes = false;

    // O que pede gabinete agora: ocorrências com várias secretarias (já acontecendo) e áreas de risco
    // alto ainda não atingidas e sem gabinete preventivo aberto (dá para agir antes). Ordem de urgência:
    // ocorrência crítica primeiro, depois o que estoura antes (horas até o limite), depois quem afeta mais
    // gente. O gestor de setor vê só o que aciona a secretaria dele. Dispensadas saem da lista por 6 h.
    const URGENCIA_OC = { critica: 0, alta: 2, media: 8 };
    function todasDecisoes(e) {
      const comSala = new Set(e.gabinetes.filter((g) => !g.encerradoEm).map((g) => g.areaRiscoId).filter(Boolean));
      const ocorrencias = e.candidatas.map((o) => ({
        tipo: 'oc', chave: `oc:${o.id}`, id: o.id, titulo: o.titulo,
        tag: 'Ocorrência em andamento',
        selo: SEV[o.severidade] ? `<span class="sec-status ${SEV[o.severidade][1]}">${SEV[o.severidade][0]}</span>` : '',
        linha: `📍 ${esc(bairroNome(o.bairroId))}${o.afetados ? ` · ${num(o.afetados)} moradores afetados` : ''}`,
        areas: GC.areasDoGabinete(o.tipo, o.areasEnvolvidas || [o.area]),
        crise: { tipo: o.tipo, areasBase: o.areasEnvolvidas || [o.area], bairroId: o.bairroId, local: GC.localDaOcorrencia(o) },
        urgencia: URGENCIA_OC[o.severidade] ?? 8, pessoas: o.afetados || 0,
        botao: `<button type="button" class="btn-primario" data-convocar="${esc(o.id)}">🚨 Convocar gabinete</button>`,
      }));
      const preventivas = (e.risco.altas || []).filter((a) => !a.atingida && !comSala.has(a.id)).map((a) => ({
        tipo: 'prev', chave: `prev:${a.id}`, id: a.id, titulo: a.nome,
        tag: 'Preventivo · previsão de chuva',
        selo: seloRisco(a),
        linha: `📍 ${esc(bairroNome(a.bairroId))} · ${esc(a.tipo)} em ~${a.horasAte} h · ${a.familias} famílias`,
        passo: a.acao,
        areas: GC.areasDoGabinete(a.tipo, ['defesa_civil']),
        crise: { tipo: a.tipo, areasBase: ['defesa_civil'], bairroId: a.bairroId, local: a.nome },
        urgencia: a.horasAte || 24, pessoas: a.familias * 3.2,
        botao: `<button type="button" class="btn-primario" data-preventivo="${esc(a.id)}">🚨 Abrir gabinete preventivo</button>`,
      }));
      const doPerfil = GC.perfil && GC.visaoDe(GC.perfil) === 'pasta' && GC.perfil.area
        ? (x) => x.areas.includes(GC.perfil.area) : () => true;
      return [...ocorrencias, ...preventivas].filter(doPerfil).sort((a, b) => a.urgencia - b.urgencia || b.pessoas - a.pessoas);
    }
    function decisoes(e) {
      const fora = new Set((e.dispensas || []).map((d) => d.chave));
      return todasDecisoes(e).filter((x) => !fora.has(x.chave));
    }

    function listaCabecalho(e) {
      const ativos = e.salas.filter((r) => !r.gabinete.encerradoEm).length;
      return `<div><p class="cr-sobre">🚨 Gabinete de crise</p><h2>Gabinetes de crise</h2>
        <p>${ativos ? `${ativos} ${ativos === 1 ? 'gabinete ativo' : 'gabinetes ativos'} agora.` : 'Nenhuma crise ativa agora.'} Abra um gabinete a partir de uma ocorrência que envolve várias secretarias ou da previsão de chuva.</p></div>
        <span class="sec-acoes"><button type="button" class="btn-sec" data-modelos>📋 Modelos de gabinete</button></span>`;
    }

    // Faixa de status: quatro números que dizem se é hora de agir.
    function listaStatus(e, d) {
      const ativos = e.salas.filter((r) => !r.gabinete.encerradoEm);
      const atrasadas = ativos.reduce((s, r) => s + r.atrasadas, 0);
      const prev = e.risco.previsao;
      const altas = e.risco.altas || [];
      const item = (classe, valor, rotulo) => `<div class="cr-status-item ${classe}"><b>${valor}</b><small>${rotulo}</small></div>`;
      return [
        item(ativos.length ? 'alerta' : 'ok', ativos.length || '0', ativos.length ? `${ativos.length === 1 ? 'gabinete ativo' : 'gabinetes ativos'}${atrasadas ? ` · ${atrasadas} ${atrasadas === 1 ? 'demanda atrasada' : 'demandas atrasadas'}` : ''}` : 'nenhuma crise ativa'),
        item(d.length ? 'pendente' : 'ok', d.length, d.length === 1 ? 'decisão pendente' : 'decisões pendentes'),
        item(altas.length ? 'pendente' : 'ok', altas.length, `${altas.length === 1 ? 'área' : 'áreas'} em risco alto · ${num(e.risco.familiasRiscoAlto || 0)} famílias`),
        item('', `${prev.janelas[prev.janelas.length - 1].mm} mm`, `previstos em 24 h · ${prev.acumulado72h} mm nas últimas 72 h`),
      ].join('');
    }

    // <details> que o usuário abriu continuam abertos quando o relógio redesenha a lista.
    const abertos = new Set();
    el.addEventListener('toggle', (ev) => {
      const d = ev.target;
      if (!d || !d.dataset || !d.dataset.grupo) return;
      if (d.open) abertos.add(d.dataset.grupo); else abertos.delete(d.dataset.grupo);
    }, true);
    const abertoSe = (grupo) => (abertos.has(grupo) ? ' open' : '');

    // Menus "Mais" (cabeçalho e "⋯" das linhas): um aberto por vez; fecham ao escolher um item, ao
    // clicar fora e no Esc. Fecham na hora (antes do redesenho que a ação provoca).
    const fecharMenu = (d) => { if (!d) return; d.open = false; abertos.delete(d.dataset.grupo); };
    el.addEventListener('toggle', (ev) => {
      const d = ev.target;
      if (d && d.classList && d.classList.contains('cr-mais') && d.open) el.querySelectorAll('details.cr-mais[open]').forEach((x) => { if (x !== d) fecharMenu(x); });
    }, true);
    el.addEventListener('click', (ev) => {
      const item = ev.target.closest && ev.target.closest('.cr-mais-menu [role="menuitem"]');
      if (item) fecharMenu(item.closest('details.cr-mais'));
    }, true);
    document.addEventListener('click', (ev) => {
      el.querySelectorAll('details.cr-mais[open]').forEach((d) => { if (!d.contains(ev.target)) fecharMenu(d); });
    });
    el.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      const d = ev.target.closest && ev.target.closest('details.cr-mais[open]');
      if (!d) return;
      ev.stopPropagation();
      fecharMenu(d);
      const s = d.querySelector('summary');
      if (s) s.focus();
    });

    // Uma sala por cartão. Só dados estáveis (hora de abertura, não "há X min"): o relógio não troca o
    // cartão debaixo do clique.
    function cartaoSala(r) {
      const g = r.gabinete;
      const ativo = !g.encerradoEm;
      return `<button type="button" class="cr-sala ${ativo ? 'ativa' : 'encerrada'}" data-gabinete="${esc(g.id)}">
          <span class="cr-sala-topo"><span class="sec-status ${ativo ? 'st-critico' : 'st-concluida'}">${ativo ? 'Ao vivo' : 'Encerrado'}</span><small>${ativo ? (g.origem === 'previsao' ? 'preventivo' : 'convocado') : new Date(g.encerradoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</small></span>
          <span class="cr-sala-titulo">${esc(g.titulo)}</span>
          <small class="cr-sala-fatos">📍 ${esc(r.bairro)} · ${ativo ? `aberto às ${hora(g.abertoEm)}` : `durou ${GC.tempoTexto(r.abertoHaMin)}`}</small>
          <span class="cr-sala-prog"><span class="sec-barra"><i class="st-concluida" style="width:${r.pct}%"></i></span><small>${r.feitas}/${r.total} demandas</small></span>
          <span class="cr-sala-alertas">${ativo && r.atrasadas ? `<span class="cr-atrasada">⏰ ${r.atrasadas} ${r.atrasadas === 1 ? 'atrasada' : 'atrasadas'}</span>` : ''}${ativo && !r.ultimoComunicado ? '<span class="cr-sala-pend">comunicado pendente</span>' : ''}${!ativo && g.motivoEncerramento ? `<span class="cr-sala-motivo">${esc(g.motivoEncerramento)}</span>` : ''}</span>
          <span class="cr-sala-abrir">${ativo ? 'Abrir sala' : 'Ver balanço'}</span>
        </button>`;
    }

    // Ativos à vista; encerrados num histórico recolhível (aberto quando não há nenhum ativo).
    function listaSalas(e) {
      const recentes = (a, b) => (b.gabinete.encerradoEm || b.gabinete.abertoEm) - (a.gabinete.encerradoEm || a.gabinete.abertoEm);
      const ativos = e.salas.filter((r) => !r.gabinete.encerradoEm).sort(recentes);
      const encerrados = e.salas.filter((r) => r.gabinete.encerradoEm).sort(recentes);
      // Sem nenhum ativo (a faixa de status já diz isso), a seção é só o histórico, aberto.
      if (!ativos.length) return `<h3>Histórico <span class="cr-conta">${encerrados.length}</span></h3><div class="cr-salas">${encerrados.map(cartaoSala).join('')}</div>`;
      const historico = encerrados.length ? `<details class="cr-historico" data-grupo="historico"${ativos.length ? abertoSe('historico') : ' open'}>
          <summary>Encerrados <span class="cr-conta">${encerrados.length}</span></summary>
          <div class="cr-salas">${encerrados.map(cartaoSala).join('')}</div>
        </details>` : '';
      return `<h3>Gabinetes ativos <span class="cr-conta ${ativos.length ? 'alerta' : ''}">${ativos.length}</span></h3>
        ${ativos.length ? `<div class="cr-salas">${ativos.map(cartaoSala).join('')}</div>` : '<p class="painel-vazio">Nenhum gabinete ativo agora.</p>'}
        ${historico}`;
    }

    const MOTIVOS_DISPENSA = ['Equipe já em campo', 'Situação sob controle', 'Tratada em outro gabinete', 'Alerta não confirmado'];
    let dispensando = null; // chave da decisão com o formulário "Dispensar" aberto

    function listaDecisoes(e, d) {
      const cab = `<h3>Pede decisão agora <span class="cr-conta ${d.length ? 'alerta' : ''}">${d.length}</span></h3>`;
      const titulos = new Map(todasDecisoes(e).map((x) => [x.chave, x.titulo]));
      const dispensadas = (e.dispensas || []).filter((x) => titulos.has(x.chave));
      const rodape = dispensadas.length ? `<details class="cr-dispensadas" data-grupo="dispensadas"${abertoSe('dispensadas')}>
          <summary>${dispensadas.length} ${dispensadas.length === 1 ? 'dispensada' : 'dispensadas'} nas últimas 6 h</summary>
          <ul>${dispensadas.map((x) => `<li><span><b>${esc(titulos.get(x.chave))}</b><small>${esc(x.motivo)} · às ${hora(x.t)}</small></span>${pode('abrir') ? `<button type="button" class="cr-link" data-reativar="${esc(x.chave)}">Trazer de volta</button>` : ''}</li>`).join('')}</ul>
        </details>` : '';
      if (!d.length) return `${cab}<p class="painel-vazio">Nada pede gabinete agora: nenhuma ocorrência envolve várias secretarias e as áreas de risco alto já têm gabinete ou atendimento.</p>${rodape}`;
      // Compacta: as 3 mais urgentes à vista, o resto atrás do "Ver mais" (a ordem já é de urgência).
      // Quem notifica e o modelo cabem numa linha só; o próximo passo aparece só no preventivo.
      const visiveis = verTodasDecisoes || d.length <= MAX_DECISOES + 1 ? d : d.slice(0, MAX_DECISOES);
      const resto = d.length - visiveis.length;
      const mais = resto ? `<button type="button" class="cr-ver-mais" data-ver-decisoes="todas">Ver mais ${resto} ${resto === 1 ? 'decisão' : 'decisões'}</button>`
        : verTodasDecisoes && d.length > MAX_DECISOES + 1 ? '<button type="button" class="cr-ver-mais" data-ver-decisoes="menos">Mostrar só as mais urgentes</button>' : '';
      const modelo = (x) => {
        const m = x.crise && GC.modelosCrise ? GC.modelosCrise.doTipo(x.crise.tipo) : null;
        return m ? ` · modelo ${esc(m.nome)}` : '';
      };
      return `${cab}${pode('abrir') ? '' : '<p class="cr-nota-perfil">Quem abre ou convoca gabinete é o Gabinete do Prefeito.</p>'}
        <ul class="cr-decisoes">${visiveis.map((x) => `
          <li class="cr-decisao cr-decisao-${x.tipo}">
            <div class="cr-decisao-info">
              <span class="cr-decisao-titulo"><span class="cr-tag">${x.tipo === 'prev' ? 'Preventivo' : 'Em andamento'}</span><b>${esc(x.titulo)}</b>${x.selo}</span>
              <small>${x.linha}</small>
              ${x.passo ? `<small class="cr-passo"><b>Próximo passo:</b> ${esc(x.passo)}</small>` : ''}
              <small class="cr-decisao-notifica">Notifica ${esc(nomesAreas(x.areas))}${modelo(x)}</small>
              ${dispensando === x.chave ? `<div class="cr-dispensa-form">
                <label><span>Por que dispensar?</span><select data-motivo>${MOTIVOS_DISPENSA.map((m) => `<option>${esc(m)}</option>`).join('')}</select></label>
                <button type="button" class="btn-sec" data-confirmar-dispensa="${esc(x.chave)}">Dispensar por 6 h</button>
                <button type="button" class="cr-link" data-cancelar-dispensa>Cancelar</button>
              </div>` : ''}
            </div>
            ${pode('abrir') ? `<div class="cr-decisao-acoes">${x.botao}${dispensando === x.chave ? '' : `<button type="button" class="cr-link" data-dispensar="${esc(x.chave)}">Dispensar</button>`}</div>` : ''}
          </li>`).join('')}</ul>${mais}${rodape}`;
    }

    // Áreas de risco que o perfil acompanha (o gestor de setor, só as que acionam a pasta dele).
    const riscosDoPerfil = (e) => e.risco.areas.filter(GC.perfil && GC.visaoDe(GC.perfil) === 'pasta' && GC.perfil.area
      ? (a) => GC.areasDoGabinete(a.tipo, ['defesa_civil']).includes(GC.perfil.area) : () => true);

    function listaChuva(e) {
      const prev = e.risco.previsao;
      const areas = riscosDoPerfil(e);
      const area = areaEscolhida(areas, areas.find((a) => a.nivel === 'alto' && !a.atingida) || areas.find((a) => a.nivel === 'alto'));
      return `<h3>Previsão de chuva</h3>
        <p class="cr-chuva-resumo"><b>${prev.janelas[prev.janelas.length - 1].mm} mm</b> previstos em 24 h · ${prev.janelas[1].mm} mm nas próximas ${prev.janelas[1].horas} h</p>
        ${barras(prev, area)}
        <p class="cr-nota">Já choveu ${prev.acumulado72h} mm em 72 h · ${esc(prev.fonte)}, atualizada há ${prev.atualizadaHaMin} min</p>
        ${legendaLimite(prev, area)}
        <p class="cr-dica">Escolha uma área de risco ao lado para ver o limite dela no gráfico.</p>`;
    }

    // Áreas de risco agrupadas por nível; o nível baixo vem recolhido. O gestor de setor vê as áreas
    // cujo gabinete acionaria a secretaria dele.
    function listaRiscos(e) {
      const ativas = new Map(e.gabinetes.filter((g) => !g.encerradoEm && g.areaRiscoId).map((g) => [g.areaRiscoId, g.id]));
      const areas = riscosDoPerfil(e);
      const noGrafico = areaEscolhida(areas, areas.find((a) => a.nivel === 'alto' && !a.atingida) || areas.find((a) => a.nivel === 'alto'));
      const linha = (a) => `
        <li class="${noGrafico && a.id === noGrafico.id ? 'no-grafico' : ''}">
          <span class="cr-risco-nome"><span class="cr-risco-linha"><button type="button" class="cr-risco-ver" data-area-grafico="${esc(a.id)}" aria-pressed="${!!noGrafico && a.id === noGrafico.id}" title="Ver o limite no gráfico"><b>${esc(a.nome)}</b></button>${ativas.has(a.id) ? `<button type="button" class="cr-link" data-gabinete="${esc(ativas.get(a.id))}">gabinete aberto</button>` : a.atingida ? '<span class="cr-chip">já atingida</span>' : ''}</span><small>${esc(bairroNome(a.bairroId))} · ${esc(a.tipo)}</small></span>
          <span class="cr-risco-num"><b>${a.familias}</b><small>famílias</small></span>
          <span class="cr-risco-num"><b>${a.horasAte ? `~${a.horasAte} h` : '—'}</b><small>até o limite</small></span>
        </li>`;
      const grupos = ['alto', 'medio', 'baixo'].map((n) => [n, areas.filter((a) => a.nivel === n)]).filter(([, l]) => l.length);
      if (!grupos.length) return '<h3>Áreas de risco</h3><p class="painel-vazio">Nenhuma área de risco para acompanhar.</p>';
      return `<h3>Áreas de risco em observação</h3>${grupos.map(([n, l]) => {
        const corpo = `<ul class="cr-riscos-lista">${l.map(linha).join('')}</ul>`;
        const titulo = `${seloRisco({ nivel: n })} <span>${l.length} ${l.length === 1 ? 'área' : 'áreas'}</span>`;
        return n === 'baixo'
          ? `<details class="cr-risco-grupo" data-grupo="risco-baixo"${abertoSe('risco-baixo')}><summary>${titulo}</summary>${corpo}</details>`
          : `<div class="cr-risco-grupo"><div class="cr-risco-grupo-cab">${titulo}</div>${corpo}</div>`;
      }).join('')}`;
    }

    let ultimoEstado = null;
    function vazio(e) {
      ultimoEstado = e;
      const salas = e.salas || [];
      const ativos = salas.some((r) => !r.gabinete.encerradoEm);
      // Com sala ativa, as salas vêm antes das decisões; só com encerradas, o histórico vai depois.
      const chave = `${ativos ? 'a' : ''}${salas.length ? 's' : ''}`;
      let raiz = el.querySelector('[data-vazio]');
      if (!raiz || raiz.dataset.vazio !== chave) {
        const blocoSalas = salas.length ? '<section class="painel-card cr-lista-salas"></section>' : '';
        el.innerHTML = `<div data-vazio="${chave}">
          <header class="sec-topo cr-lista-cab"></header>
          <div class="cr-status"></div>
          ${ativos ? blocoSalas : ''}
          <section class="painel-card cr-lista-decisoes"></section>
          ${ativos ? '' : blocoSalas}
          <div class="cr-contexto">
            <section class="painel-card cr-lista-chuva"></section>
            <section class="painel-card cr-lista-riscos"></section>
          </div>
        </div>`;
        raiz = el.querySelector('[data-vazio]');
      }
      e.salas = salas;
      const d = decisoes(e);
      trocar('.cr-lista-cab', listaCabecalho(e));
      trocar('.cr-status', listaStatus(e, d));
      trocar('.cr-lista-salas', salas.length ? listaSalas(e) : '');
      trocar('.cr-lista-decisoes', listaDecisoes(e, d));
      trocar('.cr-lista-chuva', listaChuva(e));
      trocar('.cr-lista-riscos', listaRiscos(e));
      ligarLista();
    }

    function ligarLista() {
      el.querySelectorAll('[data-preventivo]').forEach((b) => { b.onclick = () => abrirPreparar(`prev:${b.dataset.preventivo}`); });
      el.querySelectorAll('[data-convocar]').forEach((b) => { b.onclick = () => abrirPreparar(`oc:${b.dataset.convocar}`); });
      el.querySelectorAll('[data-modelos]').forEach((b) => { b.onclick = () => cb.aoIrModelos && cb.aoIrModelos(); });
      el.querySelectorAll('[data-dispensar]').forEach((b) => {
        b.onclick = () => {
          dispensando = b.dataset.dispensar;
          vazio(ultimoEstado);
          const sel = el.querySelector('[data-motivo]');
          if (sel) sel.focus();
        };
      });
      el.querySelectorAll('[data-cancelar-dispensa]').forEach((b) => { b.onclick = () => { dispensando = null; vazio(ultimoEstado); }; });
      el.querySelectorAll('[data-confirmar-dispensa]').forEach((b) => {
        b.onclick = () => {
          const motivo = (el.querySelector('[data-motivo]') || {}).value;
          dispensando = null;
          if (cb.aoDispensar) cb.aoDispensar(b.dataset.confirmarDispensa, motivo);
        };
      });
      el.querySelectorAll('[data-area-grafico]').forEach((b) => {
        const escolher = () => { if (areaGrafico === b.dataset.areaGrafico) return; areaGrafico = b.dataset.areaGrafico; vazio(ultimoEstado); };
        b.onclick = escolher;
        b.onmouseenter = escolher;
      });
      el.querySelectorAll('[data-reativar]').forEach((b) => { b.onclick = () => { if (cb.aoReativar) cb.aoReativar(b.dataset.reativar); }; });
      el.querySelectorAll('[data-ver-decisoes]').forEach((b) => {
        b.onclick = () => {
          verTodasDecisoes = b.dataset.verDecisoes === 'todas';
          vazio(ultimoEstado);
          const alvo = el.querySelector(verTodasDecisoes ? `.cr-decisoes > li:nth-child(${MAX_DECISOES + 1}) button` : '.cr-lista-decisoes h3');
          if (alvo && alvo.focus) alvo.focus();
        };
      });
      ligarAbas();
    }

    function ligarAbas() {
      el.querySelectorAll('[data-gabinete]').forEach((b) => { b.onclick = () => cb.aoAbrirGabinete(b.dataset.gabinete); });
    }

    // Janela de encerramento (no lugar do confirm do navegador): mostra o que ficou em aberto, deixa
    // cancelar as pendentes e pede o motivo, que vai para o registro e para o balanço.
    function abrirEncerrar(r) {
      const g = r.gabinete;
      const pend = r.tarefas.filter((t) => !FIM(t));
      const antigo = document.getElementById('cr-dialogo');
      if (antigo) antigo.remove();
      const dlg = document.createElement('dialog');
      dlg.id = 'cr-dialogo';
      dlg.className = 'cr-dialogo';
      dlg.setAttribute('aria-labelledby', 'cr-dialogo-titulo');
      dlg.innerHTML = `<form method="dialog" class="cr-dialogo-form">
        <h3 id="cr-dialogo-titulo">Encerrar o gabinete “${esc(g.titulo)}”?</h3>
        <p class="cr-dialogo-sub">Aberto há ${GC.tempoTexto(r.abertoHaMin)}</p>
        ${pend.length ? `<div class="cr-dialogo-pend"><b>${pend.length} ${pend.length === 1 ? 'demanda ainda em aberto' : 'demandas ainda em aberto'}</b>
          <ul>${pend.map((t) => `<li><span class="sec-status ${CLASSE[t.status]}">${STATUS[t.status]}</span> ${esc(t.secretaria.nome)}: ${esc(t.texto)}</li>`).join('')}</ul>
          <label class="cr-check"><input type="checkbox" name="cancelar" checked> Marcar as pendentes como canceladas</label></div>`
          : '<p class="cr-dialogo-ok">Todas as demandas foram concluídas.</p>'}
        <label class="cr-rotulo" for="cr-motivo">Motivo do encerramento (vai para o registro e o balanço)</label>
        <textarea id="cr-motivo" rows="2" maxlength="200" placeholder="Ex.: Água baixou e as vias foram liberadas">${esc(r.sugestaoEncerrar || '')}</textarea>
        <div class="cr-dialogo-botoes">
          <button type="submit" value="voltar" class="btn-sec" autofocus>Cancelar</button>
          <button type="submit" value="ok" class="btn-primario cr-btn-encerrar">Encerrar gabinete</button>
        </div>
      </form>`;
      document.body.appendChild(dlg);
      // A decisão é tratada no envio do formulário, pelo botão clicado (síncrono): o evento "close" do
      // <dialog> chega depois e, em aba em segundo plano, pode nem chegar. Esc (cancel) só fecha.
      let decidido = false;
      dlg.querySelector('form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (decidido) return;
        decidido = true;
        const confirmou = ev.submitter && ev.submitter.value === 'ok';
        const cancelar = dlg.querySelector('[name="cancelar"]');
        const motivo = dlg.querySelector('#cr-motivo').value;
        dlg.close();
        dlg.remove();
        if (confirmou) cb.aoEncerrar(g.id, { motivo, cancelarPendentes: !!(cancelar && cancelar.checked) });
      });
      dlg.addEventListener('close', () => { if (dlg.isConnected) dlg.remove(); });
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else if (window.confirm(`Encerrar o gabinete “${g.titulo}”?`)) { dlg.remove(); cb.aoEncerrar(g.id, { cancelarPendentes: true }); }
    }

    function ligar(e) {
      const g = e.atual.gabinete;
      ligarAbas();
      const acao = (nome, fn) => el.querySelectorAll(`[data-cr="${nome}"]`).forEach((b) => { b.onclick = fn; });
      acao('alerta', () => cb.aoAbrirAlerta(g.ocorrenciaId));
      acao('mapa', () => cb.aoVerNoMapa(g));
      acao('afetados', () => cb.aoPerguntar(g));
      acao('baixar', () => baixarRegistro(ultimoEstado.atual));
      acao('ir-comunicado', () => {
        const caixa = el.querySelector('#cr-texto');
        if (!caixa) return;
        caixa.scrollIntoView({ behavior: 'smooth', block: 'center' });
        caixa.focus({ preventScroll: true });
      });
      acao('ir-questoes', () => {
        const card = el.querySelector('.cr-questoes-card');
        if (!card) return;
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const primeira = card.querySelector('li.pendente [data-mudar-questao]');
        if (primeira) primeira.focus({ preventScroll: true });
      });
      acao('encerrar', () => abrirEncerrar(ultimoEstado.atual));
      // "Nova demanda" abre o formulário embaixo da barra da coleção.
      acao('nova-demanda', () => {
        const caixa = el.querySelector('#cr2-nova');
        const b = el.querySelector('[data-cr="nova-demanda"]');
        if (!caixa || !b) return;
        caixa.hidden = !caixa.hidden;
        b.setAttribute('aria-expanded', String(!caixa.hidden));
        if (!caixa.hidden) caixa.querySelector('input[name="texto"]').focus();
      });
      el.querySelectorAll('[data-registro-todo]').forEach((b) => {
        b.onclick = () => {
          registroTodo = !registroTodo;
          trocar('.cr-registro-wrap', registro(ultimoEstado.atual));
          ligar(ultimoEstado);
          const novo = el.querySelector('[data-registro-todo]');
          if (novo) novo.focus();
        };
      });
      el.querySelectorAll('[data-avancar]').forEach((b) => { b.onclick = () => cb.aoAvancar(g.id, b.dataset.avancar); });
      el.querySelectorAll('[data-cobrar]').forEach((b) => { b.onclick = () => cb.aoCobrar(g.id, b.dataset.cobrar); });
      el.querySelectorAll('[data-responder]').forEach((b) => {
        b.onclick = () => {
          const f = el.querySelector(`[data-form-resposta="${escCss(b.dataset.responder)}"]`);
          if (!f) return;
          f.hidden = !f.hidden;
          if (!f.hidden) f.querySelector('input').focus();
        };
      });
      el.querySelectorAll('[data-form-resposta]').forEach((f) => {
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const texto = f.querySelector('input').value.trim();
          if (!texto) { f.querySelector('.cr-erro').textContent = 'Escreva a resposta.'; return; }
          if (cb.aoResponder) cb.aoResponder(g.id, f.dataset.formResposta, texto);
        };
      });
      el.querySelectorAll('[data-area-grafico]').forEach((b) => {
        b.onclick = () => { areaGrafico = b.dataset.areaGrafico; trocar('.cr-chuva', chuva(ultimoEstado)); ligar(ultimoEstado); };
      });
      el.querySelectorAll('[data-ponto]').forEach((p) => {
        const abrir = () => cb.aoAbrirAlerta(p.dataset.ponto);
        p.onclick = abrir;
        p.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } };
      });
      el.querySelectorAll('[data-form-questao]').forEach((f) => {
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const campo = f.querySelector('input');
          const texto = campo.value.trim();
          if (!texto) { campo.focus(); return; }
          if (cb.aoResponderQuestao) cb.aoResponderQuestao(g.id, f.dataset.formQuestao, texto);
        };
      });
      el.querySelectorAll('[data-mudar-questao]').forEach((b) => {
        b.onclick = () => {
          const f = el.querySelector(`[data-form-questao="${escCss(b.dataset.mudarQuestao)}"]`);
          if (!f) return;
          f.hidden = !f.hidden;
          if (!f.hidden) f.querySelector('input').focus();
        };
      });
      // Equipe da sala (portal do servidor).
      el.querySelectorAll('[data-form-passar]').forEach((f) => {
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const ok = cb.aoPassarDemandaSala && cb.aoPassarDemandaSala(g.id, f.dataset.formPassar, f.quem.value || null);
          if (!ok) f.querySelector('.cr-erro').textContent = 'Já está com essa pessoa.';
        };
      });
      el.querySelectorAll('[data-passar]').forEach((b) => {
        b.onclick = () => {
          const f = el.querySelector(`[data-form-passar="${escCss(b.dataset.passar)}"]`);
          const menu = b.closest('details');
          if (menu) menu.open = false;
          if (!f) return;
          f.hidden = !f.hidden;
          if (!f.hidden) f.querySelector('select').focus();
        };
      });
      el.querySelectorAll('[data-chamar-area]').forEach((f) => {
        f.onsubmit = (ev) => { ev.preventDefault(); if (cb.aoChamarMembro) cb.aoChamarMembro(g.id, f.quem.value); };
      });
      el.querySelectorAll('[data-dispensar]').forEach((b) => { b.onclick = () => { if (cb.aoDispensarMembro) cb.aoDispensarMembro(g.id, b.dataset.dispensar); }; });
      el.querySelectorAll('.cr-form-pedir').forEach((f) => {
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const motivo = f.motivo.value.trim();
          if (!motivo) { f.motivo.focus(); return; }
          const p = cb.aoPedirMembro ? cb.aoPedirMembro(g.id, f.area.value, motivo) : null;
          if (!p) { f.motivo.setCustomValidity('Já há um pedido aberto para essa pasta.'); f.motivo.reportValidity(); f.motivo.setCustomValidity(''); }
        };
      });
      el.querySelectorAll('[data-form-duvida]').forEach((f) => {
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const campo = f.querySelector('input');
          if (!campo.value.trim()) { campo.focus(); return; }
          if (cb.aoResponderDuvidaSala) cb.aoResponderDuvidaSala(g.id, f.dataset.formDuvida, campo.value.trim());
        };
      });
      el.querySelectorAll('[data-tirar-questao]').forEach((b) => { b.onclick = () => { if (cb.aoRemoverQuestao) cb.aoRemoverQuestao(g.id, b.dataset.tirarQuestao); }; });
      el.querySelectorAll('[data-estender]').forEach((b) => { b.onclick = () => { if (cb.aoEstenderPrazo) cb.aoEstenderPrazo(g.id, b.dataset.estender, 30); }; });
      el.querySelectorAll('[data-filtro]').forEach((b) => {
        b.onclick = () => {
          filtroRegistro = b.dataset.filtro;
          trocar('.cr-filtros', filtrosRegistro());
          trocar('.cr-registro-wrap', registro(ultimoEstado.atual));
          ligar(ultimoEstado);
        };
      });
    }

    function ligarFormTarefa(e) {
      const form = el.querySelector('.cr-form-tarefa');
      if (!form) return;
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const erro = form.querySelector('.cr-erro');
        const dados = { area: form.area.value, texto: form.texto.value, prazoMin: Number(form.prazo.value) };
        if (!dados.texto.trim()) { erro.textContent = 'Diga o que a secretaria deve fazer.'; erro.hidden = false; form.texto.focus(); return; }
        erro.hidden = true;
        const t = cb.aoAdicionarTarefa ? cb.aoAdicionarTarefa(e.atual.gabinete.id, dados) : null;
        if (!t) { erro.textContent = 'Não foi possível criar a demanda.'; erro.hidden = false; return; }
        form.texto.value = '';
        form.closest('details').open = false;
      };
    }

    function ligarFormulario(e) {
      const form = el.querySelector('.cr-form');
      if (!form) return;
      const caixa = form.querySelector('#cr-texto');
      const sms = form.querySelector('#cr-sms');
      const blocoSms = form.querySelector('.cr-sms-bloco');
      const erro = form.querySelector('.cr-erro');
      const ok = form.querySelector('.cr-ok');
      const contador = form.querySelector('#cr-contador');
      const contadorSms = form.querySelector('#cr-contador-sms');
      const alcance = form.querySelector('.cr-alcance');
      let fase = (form.querySelector('[data-fase][aria-pressed="true"]') || {}).dataset?.fase || 'alerta';
      const marcados = () => [...form.querySelectorAll('input[name="canal"]:checked')].map((i) => i.value);
      // O texto completo vai para WhatsApp, redes e rádio; o SMS tem versão própria, que precisa caber
      // em uma mensagem (a caixa só aparece com o canal SMS marcado).
      const contar = () => {
        contador.textContent = `${caixa.value.length} caracteres`;
        const comSms = marcados().includes('sms');
        blocoSms.hidden = !comSms;
        const partes = GC.partesSms(sms.value);
        const longo = partes > 1;
        contadorSms.textContent = sms.value.length ? `${sms.value.length} caracteres · ${partes} ${partes === 1 ? 'mensagem' : 'mensagens'}${longo ? ': encurte para chegar numa só' : ''}` : '';
        contadorSms.classList.toggle('longo', longo);
      };
      const somar = () => {
        const ids = marcados();
        alcance.innerHTML = ids.length ? `Alcance estimado <b>~${num(GC.alcanceComunicado(e.atual.gabinete, ids))}</b> pessoas` : 'Escolha ao menos um canal';
      };
      caixa.oninput = () => { ok.hidden = true; contar(); };
      sms.oninput = () => { ok.hidden = true; contar(); };
      form.querySelectorAll('input[name="canal"]').forEach((i) => { i.onchange = () => { somar(); contar(); }; });
      // Modelo por fase: preenche as duas caixas com o texto pronto (sempre do estado mais recente).
      form.querySelectorAll('[data-fase]').forEach((b) => {
        b.onclick = () => {
          fase = b.dataset.fase;
          form.querySelectorAll('[data-fase]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          const r = ((ultimoEstado && ultimoEstado.rascunhos) || e.rascunhos || {})[fase] || { texto: '', sms: '' };
          caixa.value = r.texto;
          sms.value = r.sms;
          ok.hidden = true;
          contar();
          caixa.focus();
        };
      });
      contar();
      somar();
      // Publicado: as caixas esvaziam e aparece a confirmação. Um segundo clique não republica o mesmo
      // texto sem querer; para um novo comunicado, escolhe-se um modelo ou escreve-se outro.
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const texto = caixa.value;
        const canais = marcados();
        const comSms = canais.includes('sms');
        const falta = !texto.trim() ? 'Escreva o texto do comunicado.'
          : !canais.length ? 'Escolha ao menos um canal.'
            : comSms && !sms.value.trim() ? 'Escreva a versão SMS (ou desmarque o canal SMS).' : '';
        if (falta) {
          erro.textContent = falta;
          erro.hidden = false;
          ok.hidden = true;
          return;
        }
        erro.hidden = true;
        const c = cb.aoPublicar(e.atual.gabinete.id, { texto, canais, textoSms: comSms ? sms.value : '', fase });
        if (!c) return;
        caixa.value = '';
        sms.value = '';
        contar();
        ok.textContent = `✓ Comunicado publicado às ${hora(c.t)} · alcance estimado de ~${num(c.alcance)} pessoas. Ele aparece em "Publicados".`;
        ok.hidden = false;
      };
    }

    // Demanda que acabou de sair do prazo: o leitor de tela anuncia e o cartão realça uma vez.
    const atrasadasVistas = new Map();
    function avisarAtrasos(r) {
      const g = r.gabinete;
      const agora = new Set(r.tarefas.filter((t) => t.atrasada).map((t) => t.id));
      const antes = atrasadasVistas.get(g.id);
      atrasadasVistas.set(g.id, agora);
      if (!antes || g.encerradoEm) return;
      const novas = r.tarefas.filter((t) => agora.has(t.id) && !antes.has(t.id));
      if (!novas.length) return;
      const aviso = el.querySelector('.cr-sr');
      if (aviso) aviso.textContent = `Fora do prazo: ${novas.map((t) => `${areaDe(t.area).nome}, ${t.texto}`).join('; ')}.`;
      novas.forEach((t) => {
        const c = el.querySelector(`.cr2-colecao [data-demanda="${escCss(t.id)}"]`);
        if (!c) return;
        c.classList.remove('cr-pisca');
        void c.offsetWidth; // reinicia a animação
        c.classList.add('cr-pisca');
      });
    }

    // Clima fixo da sala: "tensa" (palco coral, respiração curta) enquanto uma sala ativa está à vista. O <body>
    // recebe o clima (tokens.css: [data-clima]) só para o palco; o da cidade, no <html>, não muda.
    let climaPosto = false;
    function climaDaSala() {
      const g = ultimoEstado && ultimoEstado.atual ? ultimoEstado.atual.gabinete : null;
      const tensa = !!g && !g.encerradoEm && !el.hidden && el.isConnected;
      if (tensa && document.body.dataset.clima !== 'tensa') { document.body.dataset.clima = 'tensa'; climaPosto = true; }
      else if (!tensa && climaPosto) { delete document.body.dataset.clima; climaPosto = false; }
    }
    if (typeof MutationObserver === 'function') new MutationObserver(climaDaSala).observe(el, { attributes: true, attributeFilter: ['hidden'] });

    const comunicadoSit = (r) => (r.gabinete.encerradoEm ? '' : r.ultimoComunicado
      ? `<span class="v2-sit ok"><i></i>publicado às ${hora(r.ultimoComunicado.t)}</span>`
      : '<span class="v2-sit atencao"><i></i>não publicado</span>');
    const questoesConta = (r) => {
      const total = (r.perguntas || []).length;
      const faltam = total - r.respondidas;
      return total ? `${faltam ? `<b>${faltam} sem resposta</b> · ` : ''}${r.respondidas} de ${total} respondidas` : '';
    };

    function mostrar(e) {
      ultimoEstado = e;
      if (!e.atual) {
        atualId = null;
        encerradoAntes = null;
        if (folha) folha.ref.fechar(true);
        climaDaSala();
        vazio(e);
        return;
      }
      const g = e.atual.gabinete;
      if (atualId !== g.id) {
        areaGrafico = null;
        vistosRegistro = null;
        registroTodo = false;
        animarVista = true;
        if (folha) folha.ref.fechar(true);
      }
      atualId = g.id;
      encerradoAntes = !!g.encerradoEm;
      // Faixa escura, placar e, embaixo, duas colunas que crescem cada uma no seu ritmo: à esquerda o que se faz
      // (o próximo passo, as demandas e a equipe), à direita o que se consulta e se avisa (questões, mapa,
      // comunicado e o registro ao vivo). Nada estica para alinhar alturas.
      el.innerHTML = `<div class="cr2${g.encerradoEm ? ' encerrada' : ''}"${g.encerradoEm ? '' : ' data-clima="tensa"'}>
        ${abas(e)}
        <p class="cr-sr" role="status" aria-live="polite"></p>
        <header class="cr2-faixa cartao-escuro">
          <div class="cr2-faixa-texto"></div>
          <div class="cr2-faixa-membros"></div>
          ${relogioHtml(g)}
          <div class="cr2-faixa-acoes"></div>
        </header>
        <div class="cr-sugestao-wrap"></div>
        <div class="cr-balanco-wrap"></div>
        <div class="v2-placar cr2-placar"></div>
        <div class="cr2-grade">
          <div class="cr2-principal">
            <div class="cr-passo-wrap"></div>
            <section class="cr2-cartao cr2-demandas" aria-label="Demandas da sala">${barraDemandas(e)}${formTarefa(e)}<div class="cr2-colecao"></div></section>
            <section class="cr2-cartao cr-equipe-card"><div class="cr2-topo"><h3>Equipe da sala</h3><span class="sub">quem as pastas chamaram</span></div><div class="cr-equipe-wrap"></div></section>
          </div>
          <aside class="cr2-lado" aria-label="Ao lado da sala">
            <section class="cr2-cartao cr-questoes-card"><div class="cr2-topo"><h3>Questões da sala</h3><span class="sub cr2-questoes-conta"></span></div><div class="cr-questoes-wrap"></div>${formQuestao(e)}<small class="cr-modelo-nome"></small></section>
            <section class="cr2-cartao"><div class="cr2-topo"><h3>No mapa</h3><span class="sub">área de risco e equipes</span><button type="button" class="cr2-btn-p dir" data-cr="mapa">Abrir no mapa</button></div><div class="cr-minimapa"></div>
              ${g.grupo === 'chuva' ? '<details class="cr2-chuva-det" data-grupo="chuva-det"><summary>Chuva prevista e o limite da área</summary><div class="cr-chuva"></div></details>' : ''}</section>
            <section class="cr2-cartao cr-comunicado"><div class="cr2-topo"><h3>Comunicado</h3><span class="cr2-com-sit dir"></span></div><div class="cr-form-wrap">${formulario(e)}</div><div class="cr-publicados-wrap"></div></section>
            <section class="cr2-cartao cr2-registro-card">
              <div class="cr2-topo"><h3>Registro</h3>${g.encerradoEm ? '' : '<span class="ponto-vivo" aria-hidden="true"></span><span class="sub">ao vivo</span>'}<button type="button" class="cr2-btn-p dir" data-cr="baixar">Baixar</button></div>
              <div class="cr-filtros" role="group" aria-label="Filtrar o registro"></div>
              <div class="cr-registro-wrap" aria-live="polite"></div>
            </section>
          </aside>
        </div>
      </div>`;
      preencher(e);
      ligar(e);
      ligarFormulario(e);
      ligarFormTarefa(e);
      ligarFormQuestao(e);
      climaDaSala();
    }

    // Preenche (ou atualiza) as partes que mudam; cada uma só é trocada se o HTML dela mudou.
    const usando = (wrap) => !!wrap && wrap.contains(document.activeElement) && document.activeElement.matches('input, select, textarea');
    function preencher(e) {
      const r = e.atual;
      trocar('.cr2-faixa-texto', faixaTexto(r));
      trocar('.cr2-faixa-membros', membrosHtml(r));
      trocar('.cr2-faixa-acoes', faixaAcoes(r));
      const rel = el.querySelector('[data-relogio]');
      if (rel) rel.textContent = relogioTexto(r.gabinete);
      trocar('.cr-passo-wrap', proximoPasso(r));
      trocar('.cr-sugestao-wrap', sugestao(r));
      trocar('.cr-balanco-wrap', balancoHtml(r));
      trocar('.cr2-placar', placar(e));
      if (!arrastando) trocar('.cr2-colecao', colecao(r)); // não troca o quadro no meio de um arrasto
      // Formulários em uso (responder questão, chamar, pedir, responder dúvida) não são trocados.
      if (!usando(el.querySelector('.cr-questoes-wrap'))) trocar('.cr-questoes-wrap', questoes(r));
      trocar('.cr2-questoes-conta', questoesConta(r));
      if (!usando(el.querySelector('.cr-equipe-wrap'))) trocar('.cr-equipe-wrap', equipe(r));
      trocar('.cr-modelo-nome', r.gabinete.modeloNome ? `Questões do modelo "${esc(r.gabinete.modeloNome)}"` : '');
      trocar('.cr-minimapa', miniMapa(e));
      if (el.querySelector('.cr-chuva')) trocar('.cr-chuva', chuva(e));
      trocar('.cr2-com-sit', comunicadoSit(r));
      trocar('.cr-publicados-wrap', publicados(r));
      trocar('.cr-filtros', filtrosRegistro());
      trocar('.cr-registro-wrap', registro(r));
      avisarAtrasos(r);
      atualizarFolha();
    }

    // O relógio e as ações redesenham a tela; os formulários (comunicado, nova demanda) ficam intactos
    // (o prefeito pode estar escrevendo), a não ser que o gabinete mude ou seja encerrado.
    function atualizar(e) {
      if (!e.atual || e.atual.gabinete.id !== atualId || !!e.atual.gabinete.encerradoEm !== encerradoAntes) return mostrar(e);
      if (!el.querySelector('.cr2-faixa-texto')) return mostrar(e);
      ultimoEstado = e;
      preencher(e);
      ligar(e);
      climaDaSala();
    }

    return { mostrar, atualizar };
  };
})(window.GC = window.GC || {});
