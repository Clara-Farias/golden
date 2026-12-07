(function (GC) {
  // Central de alertas: todas as ocorrências da cidade em tabela, cartões ou quadro por equipe (segue os Filtros do
  // mapa; abas, busca, ordenação por coluna, seleção com ações em lote, exportação e a folha de detalhe à direita).
  // Funções puras primeiro (busca, ordem, CSV, relacionados, recorrentes, agrupar, novidades); a tela no fim.
  const esc = (t) => GC.escaparHtml(t);
  const SEV = GC.NOME_URGENCIA;
  const PESO = { critica: 0, alta: 1, media: 2 };
  const ORDEM_MOTIVO = { prazo: 0, prorrogacao: 1, escalada: 2, pausa_longa: 3, vai_estourar: 4, conjunta: 5, recorrente: 6 }; // a mesma de js/store.js
  // Os nomes dos filtros são os mesmos dos números do topo (Abertas, Prazo estourado, Em campo).
  const SITUACOES = [['abertas', 'Abertas'], ['criticas', 'Urgência alta'], ['estourado', 'Fora do prazo'], ['em_campo', 'Em campo'], ['solucao', 'Solução atrasada'], ['resolvidas', 'Resolvidas']];
  const FILTRO = {
    abertas: (o) => o.status !== 'resolvida',
    criticas: (o) => o.status !== 'resolvida' && o.severidade === 'critica',
    estourado: (o) => GC.estourada(o),
    em_campo: (o) => o.status === 'em_campo',
    // Passou do prazo de solução ainda aberta (js/prazos.js). Não pede o prefeito: só aparece aqui e no detalhe.
    solucao: (o) => o.status !== 'resolvida' && GC.solucaoAtrasada(o),
    resolvidas: (o) => o.status === 'resolvida',
  };
  // Situação curta: o prazo já tem coluna própria.
  const STATUS = { encaminhada: '📡 Encaminhada', em_campo: '🚧 Em campo', resolvida: '✅ Resolvida' };
  const ACAO = { cobrar: '📣 cobrada', priorizar: '⚡ priorizada', gabinete: '🚨 gabinete' };
  const area = (id) => GC.data.areas.find((a) => a.id === id);
  const bairro = (id) => GC.data.bairros.find((b) => b.id === id);

  // Sem equipe em campo, a coluna mostra o prazo de atendimento. Em campo, se a equipe chegou a tempo, até passar
  // do prazo de solução ("solução atrasada"). Na resolvida, se fechou no prazo de solução (js/prazos.js).
  GC.prazoAlerta = function (o) {
    if (o.status === 'resolvida') {
      return o.noPrazo === false ? { texto: 'resolvida fora do prazo', tom: 'ruim' } : { texto: 'resolvida no prazo', tom: 'ok' };
    }
    if (o.status === 'em_campo') {
      const p = GC.prazoDe(o);
      if (p.solucao.estourado) return { texto: `solução atrasada há ${GC.tempoTexto(-p.solucao.restanteMin)}`, tom: 'ruim' };
      const atraso = -p.atendimento.restanteMin;
      return atraso > 0 ? { texto: `equipe chegou ${GC.tempoTexto(atraso)} após o prazo`, tom: 'ruim' } : { texto: 'equipe chegou no prazo', tom: 'ok' };
    }
    const r = GC.prazoRestanteMin(o);
    return r < 0 ? { texto: `⏰ estourado há ${GC.tempoTexto(-r)}`, tom: 'estourado' } : { texto: `faltam ${GC.tempoTexto(r)}`, tom: '' };
  };

  // Números do topo: contados na mesma lista da tabela (perfil, secretaria e bairro da tela),
  // sem o filtro de situação, para não zerar ao clicar num chip.
  GC.resumoAlertas = function (lista) {
    const abertas = lista.filter((o) => o.status !== 'resolvida');
    return {
      abertas: abertas.length,
      estouradas: abertas.filter(GC.estourada).length,
      emCampo: abertas.filter((o) => o.status === 'em_campo').length,
    };
  };

  // Mesma prioridade da gaveta Alertas (gravidade, depois motivo); resolvidas por último, a mais recente primeiro.
  function ordenar(lista) {
    const chave = (o) => {
      const m = GC.motivosAtencao(o)[0];
      return m ? ORDEM_MOTIVO[m.tipo] : 5;
    };
    return lista.slice().sort((a, b) => (a.status === 'resolvida') - (b.status === 'resolvida')
      || (a.status === 'resolvida' ? b.resolvidaEm - a.resolvidaEm : 0)
      || PESO[a.severidade] - PESO[b.severidade]
      || chave(a) - chave(b)
      || GC.idadeMin(b) - GC.idadeMin(a));
  }

  function situacaoCurta(o) {
    if (o.status === 'resolvida') return `${STATUS.resolvida} há ${GC.tempoTexto((GC.agora() - o.resolvidaEm) / 60000)}`;
    return `${STATUS[o.status]}${o.acaoPrefeito ? ` · ${ACAO[o.acaoPrefeito]}` : GC.cobrancas && GC.cobrancas.aberta(o.id) ? ' · 📣 cobrada' : ''}`;
  }

  // ---- Central mais produtiva: filtros globais, busca, ordenação, seleção e exportação (funções puras) ----

  // Os Filtros do mapa (gaveta Filtros, js/filtros.js) valem também aqui: secretaria (a principal ou uma das
  // envolvidas), bairro, recorte, gravidade e atributos. Depois, a situação da tela e a busca.
  const RECORTE = { criticas: (o) => o.severidade === 'critica', estourado: (o) => GC.estourada(o), andamento: (o) => o.status === 'em_campo' };
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  GC.noFiltroGlobal = function (o, filtros) {
    const f = filtros || {};
    const areas = f.areas || [];
    const bairros = f.bairros || [];
    if (areas.length && !areas.includes(o.area) && !(o.areasEnvolvidas || []).some((a) => areas.includes(a))) return false;
    if (bairros.length && !bairros.includes(o.bairroId)) return false;
    if (f.recorte && !(RECORTE[f.recorte] && RECORTE[f.recorte](o))) return false;
    return GC.filtrarPorAtributos ? GC.filtrarPorAtributos([o], f).length > 0 : true;
  };
  // Busca: título, tipo, bairro, secretarias, número da ocorrência e nome da regra (sem diferença de acento).
  GC.buscaCentral = function (o, texto) {
    const t = semAcento(texto).trim();
    if (!t) return true;
    const regra = o.regraDisparo ? o.regraDisparo.nome : '';
    const alvo = semAcento([o.id, o.titulo, o.tipo, (bairro(o.bairroId) || {}).nome, ...(o.areasEnvolvidas || [o.area]).map((a) => (area(a) || {}).nome), regra].join(' '));
    return t.split(/\s+/).every((p) => alvo.includes(p));
  };

  // Ordenação por coluna. coluna null = a prioridade de sempre (a mesma da gaveta Alertas).
  const ORDEM_STATUS = { encaminhada: 0, em_campo: 1, resolvida: 2 };
  const CHAVES = {
    gravidade: (o) => PESO[o.severidade],
    alerta: (o) => semAcento(o.titulo),
    secretaria: (o) => semAcento((area(o.area) || {}).nome),
    bairro: (o) => semAcento((bairro(o.bairroId) || {}).nome),
    // Prazo: o que vence (ou venceu) primeiro em cima; resolvidas por último, a mais recente antes.
    prazo: (o) => (o.status === 'resolvida' ? 1e9 + (GC.agora() - o.resolvidaEm) / 60000 : o.status === 'em_campo' ? 1e8 : GC.prazoRestanteMin(o)),
    situacao: (o) => ORDEM_STATUS[o.status] * 10 + (o.acaoPrefeito || (GC.cobrancas && GC.cobrancas.aberta(o.id)) ? 1 : 0),
  };
  GC.COLUNAS_CENTRAL = Object.keys(CHAVES);
  GC.ordenarCentral = function (lista, coluna, direcao = 'asc') {
    if (!coluna || !CHAVES[coluna]) return ordenar(lista);
    const k = CHAVES[coluna];
    const sinal = direcao === 'desc' ? -1 : 1;
    const base = ordenar(lista); // desempate: a prioridade de sempre
    const pos = new Map(base.map((o, i) => [o.id, i]));
    return base.slice().sort((a, b) => {
      const x = k(a);
      const y = k(b);
      const c = typeof x === 'string' ? x.localeCompare(y, 'pt-BR') : x - y;
      return c * sinal || pos.get(a.id) - pos.get(b.id);
    });
  };

  // CSV da Central (o que está na tela, na ordem da tela). Separador ";" e BOM, como as outras exportações.
  GC.csvCentral = function (lista) {
    const campo = GC.campoCsv || ((v) => `"${String(v === null || v === undefined ? '' : v).replace(/"/g, '""')}"`);
    const data = (t) => (t ? new Date(t).toLocaleString('pt-BR') : '');
    // Planilha sem emoji: os ícones da tela viram só o texto.
    const limpo = (t) => String(t || '').replace(/\p{Extended_Pictographic}️?\s?/gu, '').replace(/\s{2,}/g, ' ').trim();
    const cab = ['Número', 'Urgência', 'Alerta', 'Tipo', 'Secretarias', 'Bairro', 'Prazo', 'Situação', 'Aberta em', 'Pessoas afetadas', 'Regra', 'Motivos de atenção'];
    const linhas = lista.map((o) => [
      o.id, SEV[o.severidade], o.titulo, o.tipo, (o.areasEnvolvidas || [o.area]).map((a) => (area(a) || {}).nome).join(' + '),
      (bairro(o.bairroId) || {}).nome, limpo(GC.prazoAlerta(o).texto), limpo(situacaoCurta(o)),
      data(o.criadaEm), o.afetados || 0, o.regraDisparo ? o.regraDisparo.nome : o.tipo,
      GC.motivosAtencao(o).map((m) => limpo(m.texto)).join(' · '),
    ]);
    return `﻿${[cab, ...linhas].map((l) => l.map(campo).join(';')).join('\r\n')}\r\n`;
  };

  // Alertas relacionados: abertos do mesmo tipo no mesmo bairro, ou a menos de RAIO_RELACIONADAS_M um do outro.
  // O principal é o mais antigo (o que a cidade viu primeiro); os outros ficam embaixo dele na Central.
  // Devolve Map principalId → [ids relacionados]. Resolvidas não entram.
  GC.RAIO_RELACIONADAS_M = 400;
  const distM = (a, b) => {
    if (![a.lat, a.lng, b.lat, b.lng].every(Number.isFinite)) return Infinity;
    const kx = 111320 * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180);
    return Math.hypot((a.lng - b.lng) * kx, (a.lat - b.lat) * 110540);
  };
  GC.gruposRelacionados = function (lista) {
    const abertas = lista.filter((o) => o.status !== 'resolvida').slice().sort((a, b) => a.criadaEm - b.criadaEm || String(a.id).localeCompare(String(b.id)));
    const grupos = new Map();
    const dono = new Map();
    abertas.forEach((o) => {
      const principal = abertas.find((x) => x !== o && dono.get(x.id) === undefined && x.criadaEm <= o.criadaEm && x.tipo === o.tipo
        && (x.bairroId === o.bairroId || distM(x, o) <= GC.RAIO_RELACIONADAS_M) && abertas.indexOf(x) < abertas.indexOf(o));
      if (!principal) return;
      dono.set(o.id, principal.id);
      if (!grupos.has(principal.id)) grupos.set(principal.id, []);
      grupos.get(principal.id).push(o.id);
    });
    return grupos;
  };

  // Casos recorrentes: a mesma secretaria no mesmo bairro com mais de `limite` casos em 30 dias (o histórico de
  // GC.data.historico30d mais as ocorrências desta sessão). O limite é o mesmo do motivo "caso repetido" de
  // "Precisam de você" (GC.limitesAtencao().recorrenteMin). opcoes: { limite, filtros (do mapa), areas (do perfil) }.
  // Devolve [{ chave: 'area|bairro', area, bairroId, casos, historico, anterior, variacao, ocorrencias, abertas, tipos }],
  // primeiro os que têm caso aberto agora, depois os de mais casos.
  GC.casosRecorrentes = function (lista, opcoes = {}) {
    const limite = opcoes.limite || (GC.limitesAtencao ? GC.limitesAtencao().recorrenteMin : 6);
    const f = opcoes.filtros || {};
    const hist = GC.data.historico30d || {};
    const antes = GC.data.historicoMesAnterior || {};
    const pares = new Map();
    const par = (a, b) => {
      const k = `${a}|${b}`;
      if (!pares.has(k)) pares.set(k, { chave: k, area: a, bairroId: b, historico: (hist[a] || {})[b] || 0, anterior: (antes[a] || {})[b] || 0, ocorrencias: [] });
      return pares.get(k);
    };
    Object.entries(hist).forEach(([a, porBairro]) => Object.keys(porBairro).forEach((b) => par(a, b)));
    lista.forEach((o) => par(o.area, o.bairroId).ocorrencias.push(o));
    const noRecorte = (p) => (!opcoes.areas || opcoes.areas.includes(p.area))
      && (!(f.areas || []).length || f.areas.includes(p.area)) && (!(f.bairros || []).length || f.bairros.includes(p.bairroId));
    return [...pares.values()].filter(noRecorte).map((p) => {
      const casos = p.historico + p.ocorrencias.length;
      return Object.assign(p, { casos, variacao: casos - p.anterior, abertas: p.ocorrencias.filter((o) => o.status !== 'resolvida'), tipos: [...new Set(p.ocorrencias.map((o) => o.tipo))] });
    }).filter((p) => p.casos > limite)
      .sort((x, y) => (y.abertas.length > 0) - (x.abertas.length > 0) || y.casos - x.casos || x.chave.localeCompare(y.chave));
  };

  // Agrupar ocorrências parecidas na Central: por tipo de problema, bairro ou secretaria. A lista chega na ordem
  // da tela e cada grupo fica na posição da sua primeira ocorrência. Por tipo, os tipos que só têm uma ocorrência
  // vão juntos para o último grupo, "Sem parecidas". Modo sem chave (relacionados, nenhum): null.
  GC.MODOS_AGRUPAR = [['relacionados', 'Relacionados (mesmo tipo e lugar)'], ['tipo', 'Por tipo de problema'], ['bairro', 'Por bairro'], ['secretaria', 'Por secretaria'], ['nenhum', 'Sem agrupar']];
  const CHAVE_GRUPO = { tipo: (o) => o.tipo, bairro: (o) => o.bairroId, secretaria: (o) => o.area };
  const maiuscula = (t) => { const s = String(t || ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  const ROTULO_GRUPO = { tipo: maiuscula, bairro: (k) => (bairro(k) || { nome: k }).nome, secretaria: (k) => (area(k) || { nome: k }).nome };
  GC.agruparCentral = function (lista, modo) {
    const chave = CHAVE_GRUPO[modo];
    if (!chave) return null;
    const mapa = new Map();
    lista.forEach((o) => { const k = chave(o); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(o); });
    const grupo = (k, rotulo, itens, extra = {}) => {
      const abertas = itens.filter((o) => o.status !== 'resolvida');
      return Object.assign({
        chave: k, rotulo, itens,
        abertas: abertas.length,
        criticas: abertas.filter((o) => o.severidade === 'critica').length,
        estouradas: abertas.filter((o) => GC.estourada(o)).length,
        bairros: new Set(itens.map((o) => o.bairroId)).size,
        secretarias: new Set(itens.map((o) => o.area)).size,
      }, extra);
    };
    let grupos = [...mapa].map(([k, itens]) => grupo(k, ROTULO_GRUPO[modo](k), itens));
    if (modo === 'tipo') {
      const unicos = new Set(grupos.filter((g) => g.itens.length === 1).map((g) => g.itens[0].id));
      if (unicos.size > 1) grupos = [...grupos.filter((g) => g.itens.length > 1), grupo('_sem_parecidas', 'Sem parecidas', lista.filter((o) => unicos.has(o.id)), { outros: true })];
    }
    return grupos;
  };

  // Novidades desde a última visita à Central: o que nasceu depois e o que mudou depois (linha do tempo ou
  // resposta da secretaria à cobrança). Devolve Map id → { tipo: 'nova' | 'mudou', texto }. Sem visita: vazio.
  GC.novidadesDesde = function (lista, desde) {
    const novidades = new Map();
    if (!desde) return novidades;
    const limpo = (t) => String(t || '').replace(/\p{Extended_Pictographic}\uFE0F?\s?/gu, '').trim();
    lista.forEach((o) => {
      if (o.criadaEm > desde) { novidades.set(o.id, { tipo: 'nova', texto: 'nova desde a sua última visita' }); return; }
      const c = GC.cobrancas && GC.cobrancas.daOcorrencia ? GC.cobrancas.daOcorrencia(o.id) : null;
      const resposta = c && (c.respostas || []).filter((r) => r.em > desde && r.tipo !== 'recobranca').pop();
      const registro = (o.linhaTempo || []).filter((x) => x.t > desde).pop();
      if (resposta) novidades.set(o.id, { tipo: 'mudou', texto: 'a secretaria respondeu a cobrança' });
      else if (registro) novidades.set(o.id, { tipo: 'mudou', texto: limpo(registro.texto) });
    });
    return novidades;
  };

  // ---- Tela (identidade v2, "Atlas que se sente": docs/propostas/v2/alertas.html) ----
  // Topo com as abas Pendentes, Cobranças e Todos; "Desde a sua última visita" em pílulas; a faixa da Maia com a
  // previsão do dia (GC.vaoEstourar e o sinal "faltam equipes", nada inventado); os casos recorrentes em cartões que
  // filtram. A coleção em três formas (Tabela, Cartões, Quadro por equipe), guardada por pessoa (GC.formaDaTela).
  // Peças em css/colecoes.css e js/pecas-v2.js; o que é só da Central em css/regras-alerta.css (classes alr-).
  const ABAS = [['pendentes', 'Pendentes', 'O que fugiu do normal e pede você'], ['cobrancas', 'Cobranças', 'As que têm cobrança aberta, esperando a secretaria'], ['todos', 'Todos', 'Todas as ocorrências abertas']];
  const CHIPS = [['estourado', 'Fora do prazo'], ['vao', 'Vão estourar'], ['em_campo', 'Em campo'], ['solucao', 'Solução atrasada'], ['resolvidas', 'Resolvidas']];
  const URGENCIAS = ['critica', 'alta', 'media'];
  const FORMAS = [['tabela', 'Tabela', 'table'], ['cartoes', 'Cartões', 'layout-grid'], ['quadro', 'Quadro', 'layout-kanban']];
  const AGRUPAR_CURTO = { relacionados: 'Relacionados', tipo: 'Tipo', bairro: 'Bairro', secretaria: 'Secretaria', nenhum: 'Nenhum' };
  // Situação da equipe (a do quadro): não é guardada, sai do status e de o.equipeId (como GC.situacaoEquipes).
  // "No local" em --andamento (a cor de situação "em andamento" de tokens.css), nunca uma cor de clima.
  const EQUIPE = { sem: ['Sem equipe', 'var(--g-alta)'], caminho: ['A caminho', 'var(--g-media)'], local: ['No local', 'var(--andamento)'], resolvida: ['Resolvida', 'var(--g-ok)'] };
  // Ícone Tabler da secretaria, pelo emoji dela no dicionário de js/icones.js (o mesmo que troca o emoji no resto do
  // painel); sem par, o prédio da Prefeitura.
  const iconeArea = (a) => {
    const e = a && a.emoji && GC.ICONES ? GC.ICONES[String(a.emoji).replace('️', '')] : null;
    const nome = Array.isArray(e) ? e[0] : e;
    return nome && !nome.startsWith('@') ? nome : 'building-bank';
  };
  const COLUNAS_QUADRO = ['sem', 'caminho', 'local', 'resolvida'];
  const equipeDe = (o) => (o.status === 'resolvida' ? 'resolvida' : o.status === 'em_campo' ? 'local' : o.equipeId ? 'caminho' : 'sem');
  const ic = (nome, classe = '') => `<i class="ti ti-${nome}${classe ? ` ${classe}` : ''}" aria-hidden="true"></i>`;
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const nomeArea = (id) => (area(id) || { nome: id }).nome;
  const nomeBairro = (id) => (bairro(id) || { nome: id }).nome;
  const tempoCurto = (min) => GC.tempoTexto(Math.max(1, Math.round(Math.abs(min))));

  // O prazo que está correndo, em barra e contagem: sem equipe no local, o de atendimento ("vence em 25 min",
  // "fora há 20 min"); com a equipe no local, o de solução; resolvida, se fechou no prazo. Nunca a hora solta.
  function prazoInfo(o) {
    if (o.status === 'resolvida') { const r = GC.prazoAlerta(o); return { pct: null, texto: r.texto, fora: r.tom === 'ruim' }; }
    const p = GC.prazoDe(o);
    const f = o.status === 'em_campo' ? p.solucao : p.atendimento;
    const fora = f.restanteMin < 0;
    const pct = fora ? 100 : Math.round(f.usadoPct);
    const t = tempoCurto(f.restanteMin);
    const base = o.status === 'em_campo' ? (fora ? `solução atrasada há ${t}` : `resolver em ${t}`) : fora ? `fora há ${t}` : `vence em ${t}`;
    return { pct, fora, pausada: f.pausada, texto: f.pausada ? `pausado · ${base}` : base, cor: fora ? 'var(--g-alta)' : pct >= 75 ? 'var(--g-media)' : 'var(--texto)' };
  }
  const urgHtml = (o) => `<span class="v2-urg ${o.severidade}"><i></i>${esc(SEV[o.severidade])}</span>`;
  const equipeHtml = (o) => {
    const e = equipeDe(o);
    const nome = o.equipeId && e !== 'resolvida' && GC.nomeEquipe ? GC.nomeEquipe(o.equipeId) : '';
    return `<span class="alr-equipe" ${nome ? `title="${esc(nome)}"` : ''}><i style="background:${EQUIPE[e][1]}"></i>${EQUIPE[e][0]}</span>`;
  };
  // Anel do prazo usado (cartões): o mesmo número da barra da tabela.
  function anelHtml(o, p) {
    if (p.pct === null) return `<span class="alr-anel feito" aria-hidden="true">${ic('check')}</span>`;
    const C = 2 * Math.PI * 18;
    return `<span class="alr-anel" role="img" aria-label="${p.pct}% do prazo usado"><svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="18" class="fundo"/><circle cx="23" cy="23" r="18" style="stroke:${p.cor}" stroke-dasharray="${((p.pct / 100) * C).toFixed(1)} 999"/></svg><span>${p.pct}%</span></span>`;
  }
  // Ação do prefeito já feita (ou cobrança aberta), numa palavra, para a linha de apoio.
  function feitoCurto(o) {
    if (o.status === 'resolvida') return '';
    if (o.acaoPrefeito) return GC.semEmoji ? GC.semEmoji(ACAO[o.acaoPrefeito]) : ACAO[o.acaoPrefeito];
    if (GC.cobrancas && GC.cobrancas.aberta(o.id)) return 'cobrada';
    return '';
  }

  // aoAgir(id, acao); aoAbrir(id) abre o detalhe completo; aoVerNoMapa(id); aoLote(ids, acao) → { feitas, ignoradas };
  // aoExportar(lista, { selecao }); aoFiltros() abre a gaveta Filtros; aoLimparFiltros(); aoJuntar(id, principalId);
  // aoMarcarVisto(); aoOperar(acao, id, dados) (gestos da pasta: despachar, chegar, juntar; js/operacao.js);
  // aoVerNovidadesNoMapa(bairros) (opcional: pinta os bairros com novidade; sem ele, "Ver no mapa" foca a mais nova).
  GC.criarTelaAlertas = function (el, { aoAgir, aoAbrir, aoVerNoMapa, aoLote, aoExportar, aoFiltros, aoLimparFiltros, aoJuntar, aoMarcarVisto, aoOperar, aoVerNovidadesNoMapa }) {
    const operar = aoOperar || ((acao, id, dados) => (acao === 'juntar' && aoJuntar ? aoJuntar(id, dados.principal) : { ok: false, motivo: 'permissao' }));
    // aba: pendentes | cobrancas | todos. situacao: um de CHIPS, 'novidades' ou 'crise' (ou null). urgencias: as marcadas.
    const filtro = { aba: 'pendentes', situacao: null, urgencias: new Set(), busca: '', recorrente: null };
    let forma = GC.formaDaTela ? GC.formaDaTela('alertas', 'tabela') : 'tabela';
    if (!FORMAS.some(([id]) => id === forma)) forma = 'tabela';
    let agrupar = 'relacionados'; // um de GC.MODOS_AGRUPAR
    const recolhidosRel = new Set(); // principais com as relacionadas escondidas (de fábrica ficam à mostra)
    const recolhidos = new Set(); // 'modo|chave' dos grupos fechados
    let recorrentes = [];
    let recorrentePorChave = new Map();
    let todosRecorrentes = false;
    const REC_VISIVEIS = 3;
    let gruposAgora = [];
    let grupos = new Map();
    let novidades = new Map();
    let idsCrise = new Set();
    let vaoIds = new Set(); // GC.vaoEstourar + o motivo "vai estourar": a pílula da previsão
    const ordem = { coluna: null, direcao: 'asc' };
    const selecao = new Set();
    let ultimo = null;
    let filhosAgora = new Map();
    let visiveisAgora = [];
    let entrou = ''; // a forma que já fez a entrada (a cascata roda uma vez por troca de forma, não a cada relógio)
    let folha = null; // { id, f } da folha à direita

    el.innerHTML = `
      <header class="sec-topo alr-topo"><div><h2>Central de alertas</h2><p>Tudo o que está aberto na cidade, do mais urgente ao que pode esperar.</p></div>
        <span class="sec-acoes">
          <span class="v2-seg alr-abas" role="group" aria-label="Quais alertas">${ABAS.map(([id, nome, dica]) => `<button type="button" data-aba="${id}" aria-pressed="false" title="${esc(dica)}">${nome} <span class="alr-abas-n">0</span></button>`).join('')}</span>
          <a class="btn-sec alr-regras-link" href="#/regras">${ic('adjustments-alt')} Regras de alerta <b class="alr-pausadas" hidden></b></a>
          <button type="button" class="btn-circ alr-exportar" aria-label="Exportar a planilha (CSV)">${ic('download')}</button>
        </span></header>
      <div class="alr-novidades" role="status" hidden></div>
      <div class="alr-maia" role="status"></div>
      <div class="alr-recorrentes" hidden></div>
      <div class="v2-barra-col alr-filtros">
        <label class="alr-busca"><i class="ti ti-search" aria-hidden="true"></i><input type="search" placeholder="Buscar ocorrência, bairro, secretaria ou número" aria-label="Buscar na Central"></label>
        <span class="alr-chips" role="group" aria-label="Urgência e situação">
          ${URGENCIAS.map((u) => `<button type="button" class="chip-filtro alr-chip-urg" data-urg="${u}" aria-pressed="false"><i class="alr-ponto ${u}" aria-hidden="true"></i>${esc(SEV[u])}</button>`).join('')}
          ${CHIPS.map(([id, nome]) => `<button type="button" class="chip-filtro" data-situacao="${id}" aria-pressed="false"${id === 'vao' ? ' hidden' : ''}>${nome}${id === 'vao' ? ' <b></b>' : ''}</button>`).join('')}
          <button type="button" class="chip-filtro alr-chip-novidades" data-situacao="novidades" aria-pressed="false" hidden>Novidades <b></b></button>
          <button type="button" class="chip-filtro alr-chip-crise" data-situacao="crise" aria-pressed="false" title="Só as ligadas ao gabinete de crise aberto" hidden>Da crise <b></b></button>
        </span>
        <span class="alr-global" role="status"></span>
        <div class="dir">
          <div class="v2-como alr-agrupar"><span class="rot" id="alr-rot-agrupar">Agrupar</span><span class="v2-seg p" role="group" aria-labelledby="alr-rot-agrupar">${GC.MODOS_AGRUPAR.map(([id, nome]) => `<button type="button" data-agrupar="${id}" aria-pressed="false" title="${esc(nome)}">${AGRUPAR_CURTO[id] || nome}</button>`).join('')}</span></div>
          <div class="v2-como"><span class="rot" id="alr-rot-como">Mostrar como</span><span class="v2-seg p" role="group" aria-labelledby="alr-rot-como">${FORMAS.map(([id, nome, icone]) => `<button type="button" data-forma="${id}" aria-pressed="false">${ic(icone)}${nome}</button>`).join('')}</span></div>
        </div>
      </div>
      <p class="alr-aviso" role="status" hidden></p>
      <section class="alr-tabela-wrap"></section>
      <div class="v2-lote alr-lote" role="region" aria-label="Ações nas ocorrências selecionadas" aria-hidden="true" inert></div>`;
    const busca = el.querySelector('.alr-busca input');
    busca.oninput = () => { filtro.busca = busca.value; desenhar(); };
    el.querySelectorAll('[data-aba]').forEach((b) => {
      b.onclick = () => {
        filtro.aba = b.dataset.aba;
        // Resolvidas e novidades valem para a cidade inteira: noutra aba, o chip sai.
        if (filtro.aba !== 'todos' && ['resolvidas', 'novidades'].includes(filtro.situacao)) filtro.situacao = null;
        selecao.clear();
        desenhar();
      };
    });
    el.querySelectorAll('[data-urg]').forEach((b) => {
      b.onclick = () => { const u = b.dataset.urg; if (filtro.urgencias.has(u)) filtro.urgencias.delete(u); else filtro.urgencias.add(u); desenhar(); };
    });
    el.querySelectorAll('[data-situacao]').forEach((b) => {
      b.onclick = () => {
        filtro.situacao = filtro.situacao === b.dataset.situacao ? null : b.dataset.situacao;
        if (['resolvidas', 'novidades'].includes(filtro.situacao)) filtro.aba = 'todos';
        desenhar();
      };
    });
    el.querySelectorAll('[data-agrupar]').forEach((b) => { b.onclick = () => { agrupar = b.dataset.agrupar; desenhar(); }; });
    el.querySelectorAll('[data-forma]').forEach((b) => {
      b.onclick = () => {
        if (forma === b.dataset.forma) return;
        forma = b.dataset.forma;
        if (GC.guardarForma) { try { GC.guardarForma('alertas', forma); } catch (e) { /* sem armazenamento: vale só nesta visita */ } }
        desenhar();
      };
    });
    el.querySelector('.alr-exportar').onclick = () => {
      if (!visiveisAgora.length) { mostrarAviso('Nada para exportar neste recorte.', true); return; }
      aoExportar(visiveisAgora, { selecao: false });
    };

    const noRecorte = (o) => GC.noFiltroGlobal(o, ultimo.filtros) && GC.buscaCentral(o, filtro.busca)
      && (!filtro.recorrente || `${o.area}|${o.bairroId}` === filtro.recorrente);
    const historicoNoRecorte = (r) => {
      const f = ultimo.filtros || {};
      return (!(f.areas || []).length || f.areas.includes(r.area)) && (!(f.bairros || []).length || f.bairros.includes(r.bairroId))
        && !f.recorte && !(f.severidades || []).length && !filtro.urgencias.size
        && (!filtro.busca.trim() || semAcento([r.titulo, nomeBairro(r.bairroId), nomeArea(r.area)].join(' ')).includes(semAcento(filtro.busca).trim()));
    };
    // Abas: Pendentes = o que tem motivo de atenção (o mesmo de "Precisam de você", GC.motivosAtencao); Cobranças = com
    // cobrança aberta; Todos = as abertas. Resolvidas e novidades olham a cidade inteira.
    const NA_ABA = {
      pendentes: (o) => o.status !== 'resolvida' && GC.motivosAtencao(o).length > 0,
      cobrancas: (o) => o.status !== 'resolvida' && !!(GC.cobrancas && GC.cobrancas.aberta(o.id)),
      todos: (o) => o.status !== 'resolvida',
    };
    const NA_SITUACAO = {
      estourado: FILTRO.estourado, em_campo: FILTRO.em_campo, solucao: FILTRO.solucao,
      vao: (o) => vaoIds.has(o.id),
      resolvidas: FILTRO.resolvidas,
      novidades: (o) => novidades.has(o.id),
      crise: (o) => o.status !== 'resolvida' && idsCrise.has(o.id),
    };
    const naTela = (o) => {
      const s = filtro.situacao;
      const base = s === 'resolvidas' || s === 'novidades' ? true : NA_ABA[filtro.aba](o);
      return base && (!s || NA_SITUACAO[s](o)) && (!filtro.urgencias.size || filtro.urgencias.has(o.severidade)) && noRecorte(o);
    };

    function mostrarAviso(texto, erro) {
      const p = el.querySelector('.alr-aviso');
      p.textContent = texto;
      p.hidden = false;
      p.classList.toggle('alr-aviso-erro', !!erro);
    }

    // Caixa de seleção redonda da v2 por cima de um checkbox de verdade (teclado, leitor de tela e "parcial").
    const caixa = (attrs, marcada, rotulo, parcial) => `<input type="checkbox" class="alr-caixa" ${attrs}${marcada ? ' checked' : ''}${parcial ? ' data-parcial' : ''} aria-label="${esc(rotulo)}"><span class="v2-caixa-sel" aria-hidden="true">${ic('check', 'alr-v')}${ic('minus', 'alr-p')}</span>`;

    // ---------- tabela ----------
    function selosHtml(o, extra = {}) {
      const nov = novidades.get(o.id);
      const rec = o.status !== 'resolvida' && recorrentePorChave.get(`${o.area}|${o.bairroId}`);
      return [
        o.status !== 'resolvida' && idsCrise.has(o.id) ? '<span class="selo-crise" title="Ligada ao gabinete de crise aberto">Crise</span>' : '',
        nov ? `<span class="alr-novo alr-novo-${nov.tipo}" title="${esc(nov.texto)}">${nov.tipo === 'nova' ? 'Nova' : 'Mudou'}</span>` : '',
        rec ? `<span class="alr-selo-rec" title="${esc(`Caso recorrente: ${rec.casos} casos de ${nomeArea(rec.area)} em ${nomeBairro(rec.bairroId)} em 30 dias`)}">recorrente</span>` : '',
        extra.relacionadas ? `<button type="button" class="alr-selo-rel" data-expandir="${esc(o.id)}" aria-expanded="${!recolhidosRel.has(o.id)}" title="Alertas do mesmo tipo no mesmo bairro ou a menos de ${GC.RAIO_RELACIONADAS_M} m">+${extra.relacionadas} relacionada${extra.relacionadas > 1 ? 's' : ''}</button>` : '',
      ].join('');
    }
    function prazoHtml(o) {
      const p = prazoInfo(o);
      const vai = vaoIds.has(o.id) ? `<span class="alr-prev" title="Sem equipe e perto do fim do prazo: a Maia prevê que estoura se ninguém agir">${'<i class="ic-maia" aria-hidden="true"></i>'}vai estourar</span>` : '';
      if (p.pct === null) return `<div class="alr-prazo"><div class="alr-prazo-txt"><span class="${p.fora ? 'alr-fora' : 'suave'}">${esc(p.texto)}</span></div></div>`;
      return `<div class="alr-prazo"><div class="v2-prog" role="img" aria-label="${p.pct}% do prazo usado"><i style="width:${p.pct}%;background:${p.cor}"></i></div>
        <div class="alr-prazo-txt">${p.fora ? `<b class="alr-fora">${esc(p.texto)}</b>` : `<span>${esc(p.texto)}</span>`}${vai}</div></div>`;
    }
    function linha(o, extra = {}) {
      const sel = selecao.has(o.id);
      const nov = novidades.get(o.id);
      const principal = extra.principal ? ultimo.ocorrencias.find((x) => x.id === extra.principal) : null;
      const juntar = principal && GC.podeOperar && GC.podeOperar('juntar', o) ? `<button type="button" class="alr-link alr-juntar" data-juntar="${esc(o.id)}" data-principal="${esc(principal.id)}" title="Fecha esta como duplicada e soma as pessoas afetadas à principal">Juntar à principal</button>` : '';
      const feito = feitoCurto(o);
      const apoio = o.status === 'resolvida'
        ? `${nomeBairro(o.bairroId)} · resolvida há ${tempoCurto((GC.agora() - o.resolvidaEm) / 60000)}`
        : `${nomeBairro(o.bairroId)} · aberta há ${tempoCurto(GC.idadeMin(o))}${feito ? ` · ${feito}` : ''}`;
      const classe = [sel ? 'sel' : '', extra.principal ? 'filho' : '', o.status === 'resolvida' ? 'resolvida' : ''].filter(Boolean).join(' ');
      return `<tr data-id="${o.id}" data-abrir tabindex="0" class="${classe}">
          <td class="alr-marca">${caixa(`data-marcar="${esc(o.id)}"`, sel, `Selecionar ${o.titulo}`)}</td>
          <td>${urgHtml(o)}</td>
          <td class="t">${extra.principal ? ic('corner-down-right', 'alr-filho-seta') : ''}<b title="Regra: ${esc(GC.detalharOcorrencia(o).regra.expressao)}">${esc(o.titulo)}</b>${selosHtml(o, extra)}<small>${esc(apoio)}</small>${nov && nov.tipo === 'mudou' ? `<small class="alr-mudou">${esc(nov.texto)}</small>` : ''}${juntar}</td>
          <td class="so-largo">${esc((o.areasEnvolvidas || [o.area]).map(nomeArea).join(' + '))}</td>
          <td>${prazoHtml(o)}</td>
          <td class="so-largo">${equipeHtml(o)}</td>
          <td class="so-largo n"><span class="alr-relatos-n${o.relatos ? '' : ' zero'}" title="${esc(`${plural(o.relatos || 0, 'relato', 'relatos')} de moradores`)}">${ic('user')}${(o.relatos || 0).toLocaleString('pt-BR')}</span>${o.afetados ? `<small class="alr-afetados">${(o.afetados || 0).toLocaleString('pt-BR')} ${o.afetados === 1 ? 'afetada' : 'afetadas'}</small>` : ''}</td>
          <td class="alr-mais-cel"><button type="button" class="alr-mais" data-mais="${esc(o.id)}" aria-haspopup="menu" aria-label="Mais ações: ${esc(o.titulo)}">${ic('dots')}</button></td>
        </tr>`;
    }
    function linhaHistorica(r) {
      return `<tr class="resolvida historica">
          <td></td>
          <td><span class="suave">—</span></td>
          <td class="t"><b>${esc(r.titulo)}</b><small>${esc(nomeBairro(r.bairroId))} · registro do histórico</small></td>
          <td class="so-largo">${esc(nomeArea(r.area))}</td>
          <td>${r.atrasoMin ? `<span class="alr-fora">resolvida ${esc(GC.tempoTexto(r.atrasoMin))} após o prazo</span>` : '<span class="suave">resolvida no prazo</span>'}</td>
          <td class="so-largo">${esc(`Resolvida há ${GC.tempoTexto(r.haMin)}`)}</td>
          <td class="so-largo"></td><td></td>
        </tr>`;
    }
    function linhaGrupo(g) {
      const aberto = !recolhidos.has(`${agrupar}|${g.chave}`);
      const marcadas = g.itens.filter((o) => selecao.has(o.id)).length;
      const nBairros = `em ${plural(g.bairros, 'bairro', 'bairros')}`;
      const onde = agrupar === 'tipo' ? (g.outros ? 'um caso de cada tipo' : nBairros)
        : agrupar === 'bairro' ? plural(g.secretarias, 'secretaria', 'secretarias') : nBairros;
      const partes = [
        g.criticas ? `<span class="alr-grupo-critica">${g.criticas} de urgência alta</span>` : '',
        g.estouradas ? `<span class="alr-fora">${g.estouradas} fora do prazo</span>` : '',
        esc(onde),
      ].filter(Boolean).join(' · ');
      return `<tr class="grupo-linha alr-grupo${g.outros ? ' outros' : ''}" data-grupo="${esc(g.chave)}">
          <td class="alr-marca">${caixa(`data-marcar-grupo="${esc(g.chave)}"`, marcadas && marcadas === g.itens.length, `Selecionar o grupo ${g.rotulo}`, marcadas && marcadas < g.itens.length)}</td>
          <td colspan="7"><button type="button" class="alr-grupo-btn" data-recolher="${esc(g.chave)}" aria-expanded="${aberto}">${ic(aberto ? 'chevron-down' : 'chevron-right')} <b>${esc(g.rotulo)}</b> <span class="alr-grupo-n">${g.itens.length}</span></button> <small>${partes}</small></td>
        </tr>`;
    }
    const COLUNAS = [['gravidade', 'Urgência'], ['alerta', 'Ocorrência'], ['secretaria', 'Secretaria', 'so-largo'], ['prazo', 'Prazo'], ['situacao', 'Equipe', 'so-largo']];
    function cabecalho(todasMarcadas, algumaMarcada) {
      const th = ([id, nome, classe]) => {
        const ativa = ordem.coluna === id;
        const sort = ativa ? (ordem.direcao === 'asc' ? 'ascending' : 'descending') : null;
        return `<th scope="col"${classe ? ` class="${classe}"` : ''}${sort ? ` aria-sort="${sort}"` : ''}><button type="button" class="alr-ordenar${ativa ? ' ativa' : ''}" data-ordenar="${id}" title="Ordenar por ${nome.toLowerCase()}">${nome} ${ic(ativa ? 'chevron-down' : 'selector', 'ti-ord')}</button></th>`;
      };
      return `<thead><tr><th scope="col" class="alr-marca">${caixa('data-marcar-todas', todasMarcadas, 'Selecionar todas as ocorrências da tabela', algumaMarcada && !todasMarcadas)}</th>${COLUNAS.map(th).join('')}<th scope="col" class="so-largo n" title="Relatos de moradores; embaixo, as pessoas afetadas">Relatos</th><th scope="col"><span class="so-leitor">Ações</span></th></tr></thead>`;
    }

    // As linhas na ordem da tela: grupos de parecidas, ou as relacionadas embaixo da mais antiga.
    function montarLinhas(visiveis) {
      const ids = new Set(visiveis.map((o) => o.id));
      const filhoDe = new Map();
      const porGrupo = GC.agruparCentral(visiveis, agrupar);
      gruposAgora = porGrupo || [];
      if (agrupar === 'relacionados') grupos.forEach((filhos, pid) => { if (ids.has(pid)) filhos.filter((f) => ids.has(f)).forEach((f) => filhoDe.set(f, pid)); });
      filhosAgora = filhoDe;
      return { porGrupo, filhoDe };
    }

    function vazioHtml(resolvidas) {
      const nomeSit = filtro.situacao === 'novidades' ? 'novidades' : filtro.situacao === 'crise' ? 'da crise' : filtro.situacao ? CHIPS.find(([id]) => id === filtro.situacao)[1].toLowerCase() : ABAS.find(([id]) => id === filtro.aba)[1].toLowerCase();
      const filtrou = filtro.situacao || filtro.urgencias.size || filtro.busca.trim() || filtro.recorrente;
      if (!filtrou && filtro.aba === 'pendentes') {
        const abertas = ultimo.ocorrencias.filter((o) => o.status !== 'resolvida' && GC.noFiltroGlobal(o, ultimo.filtros)).length;
        return `<div class="alr-vazio">${GC.htmlCalmo ? GC.htmlCalmo('Nada fugiu do normal agora.', 'alr-calmo') : '<p>Nada fugiu do normal agora.</p>'}${abertas ? `<button type="button" class="btn-sec" data-ir-aba="todos">Ver as ${abertas} abertas</button>` : ''}</div>`;
      }
      const texto = `Nenhuma ocorrência ${resolvidas ? 'resolvida recentemente' : `em “${esc(nomeSit)}”`} ${filtro.busca.trim() ? `com “${esc(filtro.busca.trim())}”` : 'neste recorte'}.`;
      return `<div class="alr-vazio"><p><b>${texto}</b></p>${filtrou ? `<p class="suave">Tire um filtro ou troque de aba.</p><button type="button" class="btn-sec" data-alr-limpar>${ic('x')} Limpar filtros</button>` : ''}</div>`;
    }

    function faixaRecorrente() {
      if (!filtro.recorrente) return '';
      const [a, b] = filtro.recorrente.split('|');
      const relatorio = GC.hashDe ? ` <a class="alr-link" href="${GC.hashDe({ tela: 'relatorios', tipo: 'bairro', alvo: b, periodo: '30' })}">Relatório do bairro</a>` : '';
      return `<p class="alr-rec-faixa">${ic('repeat')} <span>Só o caso recorrente <b>${esc(nomeArea(a))} · ${esc(nomeBairro(b))}</b></span>${relatorio} <button type="button" class="alr-link" data-rec-limpar>Mostrar tudo</button></p>`;
    }

    function tabela(visiveis, antigas) {
      const { porGrupo, filhoDe } = montarLinhas(visiveis);
      const linhas = porGrupo
        ? porGrupo.map((g) => linhaGrupo(g) + (recolhidos.has(`${agrupar}|${g.chave}`) ? '' : g.itens.map((o) => linha(o)).join('')))
        : visiveis.filter((o) => !filhoDe.has(o.id)).map((o) => {
          const filhos = visiveis.filter((x) => filhoDe.get(x.id) === o.id);
          const html = linha(o, { relacionadas: filhos.length });
          return filhos.length && !recolhidosRel.has(o.id) ? html + filhos.map((f) => linha(f, { principal: o.id })).join('') : html;
        });
      const marcadas = visiveis.filter((o) => selecao.has(o.id)).length;
      return `<div class="v2-tbl-caixa"><table class="v2-tbl alr-tabela${porGrupo ? ' agrupada' : ''}">${cabecalho(marcadas > 0 && marcadas === visiveis.length, marcadas > 0)}<tbody>
        ${linhas.join('')}${antigas.map(linhaHistorica).join('')}</tbody></table></div>`;
    }

    // ---------- cartões ----------
    function cartao(o, i) {
      const p = prazoInfo(o);
      const rec = o.status !== 'resolvida' && recorrentePorChave.get(`${o.area}|${o.bairroId}`);
      const a = area(o.area) || {};
      return `<button type="button" class="v2-cc alr-cc${selecao.has(o.id) ? ' sel' : ''}" data-id="${o.id}" data-abrir style="--i:${i}">
          <span class="v2-cc-topo">${urgHtml(o)}${rec ? '<span class="alr-selo-rec">recorrente</span>' : ''}${novidades.get(o.id) ? `<span class="alr-novo alr-novo-${novidades.get(o.id).tipo}">${novidades.get(o.id).tipo === 'nova' ? 'Nova' : 'Mudou'}</span>` : ''}<span class="dir">${anelHtml(o, p)}</span></span>
          <h4>${esc(o.titulo)}</h4>
          <span class="meta"><span>${ic('map-pin')}${esc(nomeBairro(o.bairroId))}</span><span>${ic(iconeArea(a))}${esc(a.nome || '')}</span></span>
          <span class="meta alr-cc-pe">${equipeHtml(o)}${p.fora ? `<b class="alr-fora">${esc(p.texto)}</b>` : `<span>${esc(p.texto)}</span>`}</span>
          ${vaoIds.has(o.id) ? '<span class="v2-sit ia alr-cc-prev"><i></i>a Maia prevê que estoura</span>' : ''}
        </button>`;
    }
    function cartoes(visiveis) {
      const porGrupo = GC.agruparCentral(visiveis, agrupar);
      montarLinhas(visiveis);
      let i = 0;
      const bloco = (lista) => `<div class="v2-cards">${lista.map((o) => cartao(o, i++)).join('')}</div>`;
      return porGrupo ? porGrupo.map((g) => `<div class="v2-lst-g">${esc(g.rotulo)}<span class="mono">${g.itens.length}</span></div>${bloco(g.itens)}`).join('') : bloco(visiveis);
    }

    // ---------- quadro por equipe ----------
    // Arrastar muda a situação só pelos gestos que já existem (js/operacao.js), com a permissão de quem vê
    // (GC.podeOperar) e o "Desfazer" do app: Sem equipe → A caminho = despachar uma equipe livre da pasta;
    // A caminho → No local = chegou; → Resolvida abre o detalhe (resolver pede o que foi feito).
    const equipeLivre = (areaId) => (GC.situacaoEquipes ? GC.situacaoEquipes({ todas: () => ultimo.ocorrencias }, areaId).find((e) => e.situacao === 'livre') : null);
    function destinos(o) {
      const d = {};
      if (!aoOperar || !GC.podeOperar || o.status === 'resolvida') return d;
      const e = equipeDe(o);
      if (e === 'sem' && GC.podeOperar('despachar', o)) {
        const livre = equipeLivre(o.area);
        d.caminho = livre ? { acao: 'despachar', dados: { equipeId: livre.id }, rotulo: `Despachar ${GC.nomeEquipe(livre.id)}` } : { erro: `Nenhuma equipe livre na ${nomeArea(o.area)} agora.` };
      }
      if (e === 'caminho' && GC.podeOperar('chegar', o)) d.local = { acao: 'chegar', dados: {}, rotulo: 'Marcar chegada' };
      if (GC.podeOperar('resolver', o)) d.resolvida = { acao: 'resolver', rotulo: 'Resolver' };
      return d;
    }
    const passoTeclado = (o) => { const d = destinos(o); return (d.caminho && !d.caminho.erro && d.caminho) || d.local || null; };
    function quadro(visiveis) {
      const doRecorte = ultimo.ocorrencias.filter((o) => o.status === 'resolvida' && GC.noFiltroGlobal(o, ultimo.filtros) && GC.buscaCentral(o, filtro.busca)
        && (!filtro.urgencias.size || filtro.urgencias.has(o.severidade)))
        .sort((a, b) => b.resolvidaEm - a.resolvidaEm).slice(0, 8);
      const abertas = visiveis.filter((o) => o.status !== 'resolvida');
      const resolvidas = filtro.situacao === 'resolvidas' ? visiveis : doRecorte;
      return `<div class="v2-quadro alr-quadro" style="--cols:4">${COLUNAS_QUADRO.map((c) => {
        const os = c === 'resolvida' ? resolvidas : abertas.filter((o) => equipeDe(o) === c);
        return `<section class="v2-coluna" data-col="${c}" aria-label="${EQUIPE[c][0]}: ${os.length}"><h3 class="v2-coluna-t"><span class="alr-equipe"><i style="background:${EQUIPE[c][1]}"></i></span>${EQUIPE[c][0]}<span class="n">${os.length}</span></h3>
          ${os.map((o, i) => {
            const d = destinos(o);
            const arrasta = Object.keys(d).length > 0;
            const passo = passoTeclado(o);
            const p = prazoInfo(o);
            return `<article class="v2-cc alr-qc" data-id="${o.id}" data-abrir tabindex="0"${arrasta ? ' draggable="true"' : ''} style="--i:${i}" aria-label="${esc(`${SEV[o.severidade]}: ${o.titulo}, ${nomeBairro(o.bairroId)}`)}">
                <span class="v2-cc-topo">${urgHtml(o)}<span class="dir mono">${esc(p.pct === null ? '' : p.fora ? 'fora do prazo' : p.texto.replace(/^(vence|resolver) /, ''))}</span></span>
                <h4>${esc(o.titulo)}</h4>
                <span class="meta"><span>${ic('map-pin')}${esc(nomeBairro(o.bairroId))}</span>${o.equipeId && c !== 'resolvida' && GC.nomeEquipe ? `<span>${ic('users')}${esc(GC.nomeEquipe(o.equipeId))}</span>` : ''}</span>
                ${p.pct === null ? '' : `<div class="v2-prog alr-qc-prog" aria-hidden="true"><i style="width:${p.pct}%;background:${p.cor}"></i></div>`}
                ${passo ? `<button type="button" class="alr-link alr-passo" data-passo="${esc(o.id)}">${esc(passo.rotulo)}</button>` : ''}
              </article>`;
          }).join('') || '<p class="alr-col-vazia">Nenhuma aqui.</p>'}
        </section>`;
      }).join('')}</div>`;
    }
    function moverNoQuadro(id, col) {
      const o = ultimo.ocorrencias.find((x) => x.id === id);
      if (!o || equipeDe(o) === col) return;
      const d = destinos(o)[col];
      if (!d) { mostrarAviso(col === 'sem' ? 'Não dá para tirar a equipe por aqui: devolver ou trocar fica no detalhe.' : `“${o.titulo}” não pode ir para ${EQUIPE[col][0].toLowerCase()} agora.`, true); return; }
      if (d.erro) { mostrarAviso(d.erro, true); return; }
      if (d.acao === 'resolver') { mostrarAviso(`Para dar “${o.titulo}” por resolvida, escreva o que foi feito no detalhe.`); abrirDetalheCompleto(o.id); return; }
      const r = operar(d.acao, o.id, d.dados);
      if (r && r.ok === false && r.motivo !== 'confirmar') mostrarAviso('Não deu para mudar a situação: ela mudou antes ou você não pode fazer esse gesto.', true);
    }

    // ---------- topo: novidades, Maia e recorrentes ----------
    function desenharNovidades(doRecorte) {
      const caixaNov = el.querySelector('.alr-novidades');
      caixaNov.hidden = !ultimo.visita;
      if (!ultimo.visita) { caixaNov.innerHTML = ''; return; }
      const quando = new Date(ultimo.visita).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const novas = [...novidades.values()].filter((x) => x.tipo === 'nova').length;
      const resolvidas = doRecorte.filter((o) => o.status === 'resolvida' && o.resolvidaEm > ultimo.visita).length;
      const andaram = novidades.size - novas - doRecorte.filter((o) => o.status === 'resolvida' && o.resolvidaEm > ultimo.visita && novidades.get(o.id) && novidades.get(o.id).tipo === 'mudou').length;
      if (!novidades.size && !resolvidas) {
        caixaNov.innerHTML = `<span class="alr-desde-rot">Desde a sua última visita</span><span class="mono">${esc(quando)}</span><span class="suave">Nada novo.</span>`;
        return;
      }
      const noMapa = doRecorte.filter((o) => o.status !== 'resolvida' && novidades.get(o.id));
      const pil = (n, rotulo, cor, sit) => `<button type="button" class="alr-pil ${cor}" data-pil="${sit}" aria-pressed="${filtro.situacao === sit}"><b>${n}</b>${rotulo}</button>`;
      caixaNov.innerHTML = `<span class="alr-desde-rot">Desde a sua última visita</span><span class="mono">${esc(quando)}</span>
        ${pil(novas, novas === 1 ? 'nova' : 'novas', 'pessego', 'novidades')}${pil(resolvidas, resolvidas === 1 ? 'resolvida' : 'resolvidas', 'menta', 'resolvidas')}${pil(Math.max(0, andaram), Math.max(0, andaram) === 1 ? 'andou' : 'andaram', 'lavanda', 'novidades')}
        <span class="alr-desde-acoes">${noMapa.length ? `<button type="button" class="btn-sec alr-visto" data-desde-mapa>${ic('map-2')}Ver no mapa</button>` : ''}<button type="button" class="btn-sec alr-visto" data-marcar-visto>Marcar como visto</button></span>`;
      caixaNov.querySelectorAll('[data-pil]').forEach((b) => {
        b.onclick = () => { filtro.situacao = filtro.situacao === b.dataset.pil ? null : b.dataset.pil; if (filtro.situacao) filtro.aba = 'todos'; desenhar(); };
      });
      // "Ver no mapa": os bairros das abertas que mudaram desde a visita (dado agregado). Sem o callback de bairros,
      // a mais nova no mapa (o mesmo "Ver no mapa" da linha).
      const mapa = caixaNov.querySelector('[data-desde-mapa]');
      if (mapa) {
        mapa.onclick = () => {
          const bairros = [...new Set(noMapa.map((o) => o.bairroId).filter(Boolean))];
          if (aoVerNovidadesNoMapa && bairros.length) aoVerNovidadesNoMapa(bairros);
          else if (aoVerNoMapa) aoVerNoMapa(noMapa.slice().sort((x, y) => (y.criadaEm || 0) - (x.criadaEm || 0))[0].id);
        };
      }
      caixaNov.querySelector('[data-marcar-visto]').onclick = () => { if (filtro.situacao === 'novidades') filtro.situacao = null; if (aoMarcarVisto) aoMarcarVisto(); };
    }

    // A faixa da Maia: só o que já se sabe. As que vão estourar nas próximas 2 h (GC.vaoEstourar), as que já estão
    // fora do prazo sem ninguém agir e a falta de equipe da pasta (o sinal "faltam equipes", js/ia/sinais.js).
    // Ao lado, por hora: os prazos de atendimento que venceram (sólido) e os que vão vencer (hachura).
    function desenharMaia(abertas) {
      const faixa = el.querySelector('.alr-maia');
      const agora = GC.agora();
      const vao = GC.vaoEstourar ? GC.vaoEstourar(abertas, agora) : [];
      const fora = abertas.filter((o) => GC.estourada(o) && !GC.tratada(o));
      let falta = [];
      try { falta = GC.geradoresSinal && GC.geradoresSinal.prazo_sem_equipe ? GC.geradoresSinal.prazo_sem_equipe({ abertas, agora }) : []; } catch (e) { falta = []; }
      const janela = GC.tempoTexto(GC.JANELA_ANTECIPA_MIN || 120);
      const partes = [];
      if (vao.length) {
        const r = GC.prazoRestanteMin(vao[0]);
        partes.push(`<b>${vao.length === 1 ? '1 vai estourar' : `${vao.length} vão estourar`} o prazo</b> nas próximas ${esc(janela)} se ninguém agir; a primeira em ${esc(tempoCurto(r))} (${esc(vao[0].titulo)}).`);
      }
      if (fora.length) partes.push(`${fora.length === 1 ? '1 já está' : `${fora.length} já estão`} fora do prazo sem ação sua.`);
      if (falta[0]) partes.push(`${esc(falta[0].titulo)}.`);
      // Barras por hora: 3 h para trás (sólido) e 4 h para frente (hachura), só as sem equipe no local.
      const semEquipe = abertas.filter((o) => o.status === 'encaminhada');
      const HORA = 3600000;
      const conta = (de, ate) => semEquipe.filter((o) => { const l = GC.prazoDe(o, agora).atendimento.limiteEm; return l >= de && l < ate; }).length;
      const barras = [-3, -2, -1, 0, 1, 2, 3].map((k) => ({ k, n: conta(agora + k * HORA, agora + (k + 1) * HORA) }));
      const max = Math.max(1, ...barras.map((b) => b.n));
      const mini = `<span class="alr-maia-mini" role="img" aria-label="${esc(`Prazos de atendimento por hora: ${barras.filter((b) => b.k < 0).reduce((s, b) => s + b.n, 0)} venceram nas últimas 3 h e ${barras.filter((b) => b.k >= 0).reduce((s, b) => s + b.n, 0)} vencem nas próximas 4 h`)}">${barras.map((b) => `<i class="${b.k >= 0 ? 'prev' : ''}" style="height:${Math.max(8, Math.round((b.n / max) * 100))}%" title="${esc(`${b.n} ${b.k < 0 ? `venceram há ${-b.k} h` : b.k === 0 ? 'vencem na próxima hora' : `vencem em ${b.k + 1} h`}`)}"></i>`).join('')}</span>`;
      const ver = vao.length ? `<button type="button" class="btn-sec alr-maia-ver" data-situacao-maia="vao">Ver ${vao.length === 1 ? 'a que vai' : `as ${vao.length} que vão`} estourar</button>` : '';
      faixa.classList.toggle('calma', !partes.length);
      faixa.innerHTML = `<span class="maia-orbe alr-orbe" aria-hidden="true"><i class="ic-maia"></i></span>
        <p>${partes.length ? `<span class="so-leitor">A Maia: </span>${partes.join(' ')}` : `Nenhum prazo de atendimento vence nas próximas ${esc(janela)}. A Maia avisa aqui se isso mudar.`}</p>
        ${ver}${mini}`;
      const b = faixa.querySelector('[data-situacao-maia]');
      if (b) b.onclick = () => { filtro.situacao = 'vao'; if (filtro.aba === 'cobrancas') filtro.aba = 'todos'; desenhar(); };
    }

    function desenharRecorrentes() {
      const caixaRec = el.querySelector('.alr-recorrentes');
      caixaRec.hidden = !recorrentes.length;
      if (!recorrentes.length) { caixaRec.innerHTML = ''; return; }
      const lim = GC.limitesAtencao ? GC.limitesAtencao().recorrenteMin : 6;
      const mostrar = todosRecorrentes ? recorrentes : recorrentes.filter((p, i) => i < REC_VISIVEIS || p.chave === filtro.recorrente);
      caixaRec.innerHTML = `<div class="alr-rec-cab"><h3>Casos recorrentes <span class="mono">${recorrentes.length}</span></h3><small class="suave">mesma secretaria no mesmo bairro, mais de ${lim} casos em 30 dias</small>
          ${recorrentes.length > REC_VISIVEIS ? `<button type="button" class="alr-link" data-rec-mais>${todosRecorrentes ? 'Mostrar menos' : `Ver todos os ${recorrentes.length}`}</button>` : ''}</div>
        <div class="alr-rec-lista">${mostrar.map((p) => {
          const a = area(p.area) || {};
          const v = p.variacao;
          const varTexto = v > 0 ? `${v} a mais que no mês anterior` : v < 0 ? `${-v} a menos que no mês anterior` : 'igual ao mês anterior';
          const ativo = filtro.recorrente === p.chave;
          const abertasTxt = p.abertas.length ? `${plural(p.abertas.length, 'aberta', 'abertas')} agora` : 'nenhuma aberta agora';
          return `<button type="button" class="alr-rec" data-rec="${esc(p.chave)}" aria-pressed="${ativo}" title="${esc(ativo ? 'Mostrar tudo' : `Mostrar só ${nomeArea(p.area)} em ${nomeBairro(p.bairroId)}`)}">
              <span class="v2-qd alr-rec-ic" aria-hidden="true">${ic(iconeArea(a))}</span>
              <span class="alr-rec-txt"><b>${esc(a.nome || p.area)} · ${esc(nomeBairro(p.bairroId))}</b><small>caso que se repete · ${esc(abertasTxt)} · ${esc(varTexto)}</small></span>
              <span class="alr-rec-num">${p.casos}<small>em 30 dias</small></span>
            </button>`;
        }).join('')}</div>`;
      const mais = caixaRec.querySelector('[data-rec-mais]');
      if (mais) mais.onclick = () => { todosRecorrentes = !todosRecorrentes; desenharRecorrentes(); };
      caixaRec.querySelectorAll('[data-rec]').forEach((b) => {
        b.onclick = () => {
          filtro.recorrente = filtro.recorrente === b.dataset.rec ? null : b.dataset.rec;
          if (filtro.recorrente && filtro.aba === 'cobrancas') filtro.aba = 'todos';
          if (filtro.recorrente && ['resolvidas', 'novidades'].includes(filtro.situacao)) filtro.situacao = null;
          desenhar();
          const de = el.querySelector(`[data-rec="${CSS.escape(b.dataset.rec)}"]`);
          if (de) de.focus();
        };
      });
    }

    // ---------- barra de lote (preta, embaixo) ----------
    function desenharLote() {
      const barra = el.querySelector('.alr-lote');
      const sel = visiveisAgora.filter((o) => selecao.has(o.id));
      // Sem [hidden]: a barra desliza para fora e fica inerte (a entrada e a saída animam).
      barra.classList.toggle('vis', sel.length > 0);
      barra.inert = !sel.length;
      barra.setAttribute('aria-hidden', String(!sel.length));
      if (!sel.length) { barra.innerHTML = ''; return; }
      const podem = (acao) => sel.filter((o) => GC.acoesDisponiveis(o).includes(acao));
      const cobrar = podem('cobrar');
      const priorizar = podem('priorizar');
      const pode = (chave) => (GC.pode ? GC.pode(chave) : true);
      // Passar demanda: uma ocorrência por vez (a demanda leva o alerta como contexto).
      const umaSo = sel.length === 1 ? sel[0] : null;
      const passar = umaSo && umaSo.status !== 'resolvida' && GC.htmlFormTarefa && GC.ligarTarefas && GC.podeNaTarefa && GC.podeNaTarefa('passar', { area: umaSo.area });
      // Juntar: a mais antiga fica como principal; as outras, da mesma pasta, fecham como duplicadas.
      const principal = sel.filter((o) => o.status !== 'resolvida').sort((a, b) => a.criadaEm - b.criadaEm)[0];
      const juntaveis = principal ? sel.filter((o) => o !== principal && o.status !== 'resolvida' && o.area === principal.area && GC.podeOperar && GC.podeOperar('juntar', o)) : [];
      const mostraJuntar = aoOperar && GC.podeOperar && sel.some((o) => GC.podeOperar('juntar', o));
      barra.innerHTML = `
        <b>${sel.length === 1 ? '1 selecionada' : `${sel.length} selecionadas`}</b>
        ${pode('ocorrencia.cobrar') ? `<button type="button" class="pri" data-lote="cobrar"${cobrar.length ? '' : ' disabled'} title="${cobrar.length ? 'Cobrar as secretarias destas ocorrências' : 'Nenhuma das selecionadas pode ser cobrada agora (prazo dentro do limite ou cobrança já aberta)'}">Cobrar ${cobrar.length}</button>` : ''}
        ${pode('ocorrencia.priorizar') ? `<button type="button" data-lote="priorizar"${priorizar.length ? '' : ' disabled'}>Priorizar ${priorizar.length}</button>` : ''}
        ${passar ? '<button type="button" data-lote="demanda">Passar demanda</button>' : ''}
        ${mostraJuntar ? `<button type="button" data-lote="juntar"${juntaveis.length ? '' : ' disabled'} title="${juntaveis.length ? `Fecha ${plural(juntaveis.length, 'duplicada', 'duplicadas')} e mantém “${esc(principal.titulo)}” aberta` : 'Selecione duas ou mais da mesma secretaria'}">Juntar${juntaveis.length ? ` ${juntaveis.length + 1}` : ''}</button>` : ''}
        <button type="button" data-lote="exportar">Exportar</button>
        <button type="button" class="alr-lote-x" data-lote="limpar" aria-label="Limpar seleção">${ic('x')}</button>`;
      barra.querySelectorAll('[data-lote]').forEach((b) => {
        b.onclick = () => {
          const acao = b.dataset.lote;
          if (acao === 'limpar') { selecao.clear(); desenhar(); return; }
          if (acao === 'exportar') { aoExportar(sel, { selecao: true }); return; }
          if (acao === 'demanda') { passarDemanda(umaSo); return; }
          if (acao === 'juntar') { juntarLote(principal, juntaveis); return; }
          const alvo = acao === 'cobrar' ? cobrar : priorizar;
          const secretarias = [...new Set(alvo.map((o) => nomeArea(o.area)))];
          const pergunta = acao === 'cobrar'
            ? `Cobrar ${plural(alvo.length, 'ocorrência', 'ocorrências')} (${secretarias.join(', ')})? Cada secretaria recebe a cobrança com prazo de resposta.`
            : `Priorizar ${plural(alvo.length, 'ocorrência', 'ocorrências')}? O tempo que falta de cada prazo cai pela metade.`;
          const pedir = GC.confirmar
            ? GC.confirmar({ titulo: acao === 'cobrar' ? 'Cobrar as secretarias?' : 'Priorizar as ocorrências?', texto: pergunta, sim: acao === 'cobrar' ? `Cobrar ${alvo.length}` : `Priorizar ${alvo.length}` })
            : Promise.resolve(window.confirm(pergunta));
          pedir.then((sim) => {
            if (!sim) return;
            const r = aoLote(alvo.map((o) => o.id), acao);
            const ignoradas = sel.length - r.feitas.length;
            const feito = acao === 'cobrar' ? (r.feitas.length === 1 ? '1 cobrança enviada' : `${r.feitas.length} cobranças enviadas`) : (r.feitas.length === 1 ? '1 ocorrência priorizada' : `${r.feitas.length} ocorrências priorizadas`);
            selecao.clear();
            mostrarAviso(`${feito}.${ignoradas ? ` ${ignoradas} ${ignoradas === 1 ? 'selecionada não aceitava' : 'selecionadas não aceitavam'} essa ação e ficaram como estavam.` : ''}`);
            desenhar();
          });
        };
      });
    }
    function juntarLote(principal, outras) {
      if (!principal || !outras.length) return;
      const pergunta = `${plural(outras.length, 'ocorrência fecha', 'ocorrências fecham')} como duplicada${outras.length > 1 ? 's' : ''} e fica${outras.length > 1 ? 'm' : ''} ligada${outras.length > 1 ? 's' : ''} a “${principal.titulo}”, que segue aberta. As pessoas afetadas somam na principal.`;
      const pedir = GC.confirmar ? GC.confirmar({ titulo: 'Juntar como duplicadas?', texto: pergunta, sim: 'Juntar', perigo: true, focoCancelar: true }) : Promise.resolve(window.confirm(pergunta));
      pedir.then((sim) => {
        if (!sim) return;
        const feitas = outras.filter((o) => { const r = operar('juntar', o.id, { principal: principal.id, confirmado: true }); return r && r.ok; });
        selecao.clear();
        mostrarAviso(feitas.length ? `${plural(feitas.length, 'juntada', 'juntadas')} a “${principal.titulo}”.` : 'Não deu para juntar: só a secretaria da ocorrência junta, e as duas precisam ser da mesma pasta.', !feitas.length);
        desenhar();
      });
    }
    // Passar demanda pelo formulário de sempre (GC.htmlFormTarefa numa folha), com o alerta como contexto.
    function passarDemanda(o) {
      const velho = document.getElementById('alr-demanda');
      if (velho) velho.remove();
      const host = document.createElement('div');
      host.id = 'alr-demanda';
      host.setAttribute('data-tf-caixa', '');
      host.innerHTML = GC.htmlFormTarefa({ tipo: 'alerta', id: o.id, nome: o.titulo, area: o.area }, {}, '', { folha: true });
      document.body.appendChild(host);
      GC.ligarTarefas(host, { aoConcluir: () => { host.remove(); selecao.clear(); mostrarAviso(`Demanda passada para “${o.titulo}”.`); desenhar(); } });
      const form = host.querySelector('.tf-passar');
      if (!form) { host.remove(); abrirDetalheCompleto(o.id); return; }
      form.hidden = false;
      const campo = form.querySelector('[name="texto"]');
      if (campo) campo.focus({ preventScroll: true });
    }

    // ---------- menu ⋯ da linha ----------
    let menu = null;
    function fecharMenu(devolver) {
      if (!menu) return;
      const { m, botao } = menu;
      m.remove();
      menu = null;
      document.removeEventListener('pointerdown', foraDoMenu, true);
      if (devolver && botao && botao.isConnected) botao.focus();
    }
    function foraDoMenu(e) { if (menu && !menu.m.contains(e.target) && !menu.botao.contains(e.target)) fecharMenu(false); }
    const NOME_ACAO = { cobrar: (o) => `Cobrar ${nomeArea(o.area)}`, priorizar: () => 'Priorizar', gabinete: () => 'Abrir gabinete de crise' };
    function abrirMenu(botao, id) {
      if (menu && menu.botao === botao) { fecharMenu(true); return; }
      fecharMenu(false);
      const o = ultimo.ocorrencias.find((x) => x.id === id);
      if (!o) return;
      const itens = [
        ...GC.acoesDisponiveis(o).map((a) => [`acao:${a}`, NOME_ACAO[a] ? NOME_ACAO[a](o) : a, a === 'cobrar' ? 'speakerphone' : a === 'priorizar' ? 'arrow-big-up-lines' : 'urgent']),
        o.status !== 'resolvida' ? ['mapa', 'Ver no mapa', 'map-2'] : null,
        ['detalhe', 'Detalhe completo', 'file-text'],
      ].filter(Boolean);
      const m = document.createElement('div');
      m.className = 'alr-menu';
      m.setAttribute('role', 'menu');
      m.setAttribute('aria-label', `Ações: ${o.titulo}`);
      m.innerHTML = itens.map(([k, nome, icone]) => `<button type="button" role="menuitem" data-item="${k}">${ic(icone)}${esc(nome)}</button>`).join('');
      document.body.appendChild(m);
      const z = GC.escalaTela ? GC.escalaTela() : 1;
      const r = botao.getBoundingClientRect();
      const larg = m.offsetWidth;
      const alt = m.offsetHeight;
      const vw = window.innerWidth / z;
      const vh = window.innerHeight / z;
      let top = r.bottom / z + 4;
      if (top + alt > vh - 8) top = Math.max(8, r.top / z - alt - 4);
      m.style.top = `${top}px`;
      m.style.left = `${Math.max(8, Math.min(vw - larg - 8, r.right / z - larg))}px`;
      menu = { m, botao };
      botao.setAttribute('aria-expanded', 'true');
      const botoes = [...m.querySelectorAll('[role="menuitem"]')];
      botoes[0].focus();
      m.addEventListener('keydown', (e) => {
        const i = botoes.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); botoes[(i + 1) % botoes.length].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); botoes[(i - 1 + botoes.length) % botoes.length].focus(); } else if (e.key === 'Tab') { botao.setAttribute('aria-expanded', 'false'); fecharMenu(false); }
      });
      m.addEventListener('click', (e) => {
        const b = e.target.closest('[data-item]');
        if (!b) return;
        botao.setAttribute('aria-expanded', 'false');
        fecharMenu(true);
        const k = b.dataset.item;
        if (k.startsWith('acao:')) aoAgir(id, k.slice(5));
        else if (k === 'mapa') { fecharFolha(); aoVerNoMapa(id); } else abrirDetalheCompleto(id);
      });
      document.addEventListener('pointerdown', foraDoMenu, true);
    }

    // ---------- folha à direita ----------
    // O resumo para decidir sem sair da tela: os dois prazos, a Maia, as relacionadas com "Juntar", o histórico e as
    // ações. Tudo o mais (por que disparou, decisões, cobrança, demandas, operação) fica no detalhe completo.
    const fecharFolha = () => { if (folha) { const f = folha.f; folha = null; f.fechar(true); } };
    function abrirDetalheCompleto(id) { fecharFolha(); aoAbrir(id); }
    function faseHtml(nome, f, cumprida) {
      const fora = f.restanteMin < 0;
      const t = tempoCurto(f.restanteMin);
      const valor = cumprida ? (fora ? `cumprido ${t} depois` : 'cumprido no prazo') : fora ? `fora há ${t}` : `vence em ${t}`;
      const cor = cumprida ? 'var(--g-ok)' : fora ? 'var(--g-alta)' : f.usadoPct >= 75 ? 'var(--g-media)' : 'var(--texto)';
      return `<div class="alr-fase"><div class="alr-fase-cab"><span>${nome}</span><span class="${fora && !cumprida ? 'alr-fora' : ''}">${esc(f.pausada ? `pausado · ${valor}` : valor)}</span></div>
        <div class="v2-prog alr-fase-prog" role="img" aria-label="${Math.round(f.usadoPct)}% do prazo usado"><i style="width:${fora ? 100 : Math.round(f.usadoPct)}%;background:${cor}"></i></div></div>`;
    }
    function relacionadasDe(o) {
      let pid = null;
      grupos.forEach((filhos, p) => { if (p === o.id || filhos.includes(o.id)) pid = p; });
      if (!pid) return { principal: null, outras: [] };
      const ids = [pid, ...(grupos.get(pid) || [])].filter((x) => x !== o.id);
      return { principal: pid, outras: ids.map((x) => ultimo.ocorrencias.find((y) => y.id === x)).filter(Boolean) };
    }
    function corpoFolha(o) {
      const p = GC.prazoDe(o);
      const det = GC.detalharOcorrencia(o);
      const livres = GC.situacaoEquipes ? GC.situacaoEquipes({ todas: () => ultimo.ocorrencias }, o.area).filter((e) => e.situacao === 'livre').length : null;
      const maia = [];
      if (o.status !== 'resolvida') {
        if (GC.estourada(o)) maia.push(`Já passou do prazo de atendimento há <b>${esc(tempoCurto(-p.atendimento.restanteMin))}</b>.`);
        else if (vaoIds.has(o.id)) maia.push(`Sem equipe e com o relógio de agora, <b>estoura em ${esc(tempoCurto(p.atendimento.restanteMin))}</b>.`);
        if (o.status === 'encaminhada' && !o.equipeId && livres !== null) maia.push(livres ? `A ${esc(nomeArea(o.area))} tem ${plural(livres, 'equipe livre', 'equipes livres')} agora.` : `A ${esc(nomeArea(o.area))} não tem equipe livre agora.`);
        maia.push(esc(det.acaoRecomendada));
      }
      const acoes = GC.acoesDisponiveis(o);
      const { principal, outras } = relacionadasDe(o);
      const juntar = (r) => {
        // Só a duplicada fecha: a principal é a mais antiga do grupo.
        const filho = r.id === principal ? o : r;
        const alvo = r.id === principal ? r : o;
        return aoOperar && GC.podeOperar && GC.podeOperar('juntar', filho) && alvo.id === principal
          ? `<button type="button" class="btn-sec alr-folha-juntar" data-folha-juntar="${esc(filho.id)}" data-principal="${esc(principal)}">Juntar</button>` : '';
      };
      const hist = (o.linhaTempo || []).slice(-6).reverse();
      return `
        <div class="alr-folha-prazos">${faseHtml('Pôr equipe em campo', p.atendimento, !!p.atendimento.cumpridoEm)}${faseHtml('Resolver', p.solucao, !!p.solucao.cumpridoEm)}</div>
        ${maia.length ? `<div class="balao-maia alr-folha-maia"><span class="maia-orbe alr-orbe" aria-hidden="true"><i class="ic-maia"></i></span><div><p>${maia.join(' ')}</p>${acoes.includes('cobrar') ? `<div class="alr-folha-maia-acoes"><button type="button" class="btn-sec" data-folha-acao="cobrar">Cobrar a secretaria</button></div>` : ''}</div></div>` : ''}
        <table class="v2-kv"><tbody>
          <tr><td>Equipe</td><td>${equipeHtml(o)}${o.equipeId && o.status !== 'resolvida' && GC.nomeEquipe ? ` <small class="suave">${esc(GC.nomeEquipe(o.equipeId))}</small>` : ''}</td></tr>
          ${feitoCurto(o) ? `<tr><td>Ação do gabinete</td><td>${esc(feitoCurto(o))}</td></tr>` : ''}
          <tr><td>${(o.areasEnvolvidas || []).length > 1 ? 'Secretarias' : 'Secretaria'}</td><td>${esc((o.areasEnvolvidas || [o.area]).map(nomeArea).join(' + '))}</td></tr>
          <tr><td>Regra que disparou</td><td>${esc(det.regra.nome || o.tipo)}</td></tr>
          <tr><td>Pessoas afetadas</td><td>${esc(det.impacto || String(o.afetados || 0))}</td></tr>
          <tr><td>Número</td><td class="mono">${esc(o.id)}</td></tr>
        </tbody></table>
        ${outras.length ? `<section><h4 class="alr-folha-rot">Relacionadas · mesmo tipo no bairro ou a menos de ${GC.RAIO_RELACIONADAS_M} m</h4><div class="v2-lst">${outras.map((r) => `<div class="v2-lst-i alr-folha-rel">${urgHtml(r)}<span><b>${esc(r.titulo)}</b><small>${esc(nomeBairro(r.bairroId))}${r.id === principal ? ' · a principal (a mais antiga)' : ''}</small></span><span class="dir">${juntar(r)}<button type="button" class="btn-circ alr-folha-ir" data-folha-ir="${esc(r.id)}" aria-label="Abrir ${esc(r.titulo)}">${ic('chevron-right')}</button></span></div>`).join('')}</div></section>` : ''}
        ${hist.length ? `<section><h4 class="alr-folha-rot">Histórico</h4><ul class="alr-hist">${hist.map((x) => `<li><i aria-hidden="true"></i><span>${esc(x.texto)}</span><span class="mono">há ${esc(tempoCurto((GC.agora() - x.t) / 60000))}</span></li>`).join('')}</ul></section>` : ''}`;
    }
    function peFolha(o) {
      const acoes = GC.acoesDisponiveis(o);
      const sec = acoes.filter((a) => a !== 'cobrar').map((a) => `<button type="button" class="btn-sec" data-folha-acao="${a}">${esc(NOME_ACAO[a] ? NOME_ACAO[a](o) : a)}</button>`).join('');
      return `${sec}${o.status !== 'resolvida' ? '<button type="button" class="btn-sec" data-folha-mapa>Ver no mapa</button>' : ''}<button type="button" class="${acoes.includes('cobrar') ? 'btn-sec' : 'btn-primario btn-seta'}" data-folha-detalhe>${acoes.includes('cobrar') ? 'Mais ações' : `Detalhe completo<span class="seta">${ic('arrow-up-right')}</span>`}</button>${acoes.includes('cobrar') ? `<button type="button" class="btn-primario btn-seta" data-folha-acao="cobrar">Cobrar<span class="seta">${ic('arrow-up-right')}</span></button>` : ''}`;
    }
    function topoFolha(o) {
      return `<div class="alr-folha-topo">${urgHtml(o)}<span class="mono">${esc(nomeArea(o.area))}</span>${o.status !== 'resolvida' && idsCrise.has(o.id) ? '<span class="selo-crise">Crise</span>' : ''}</div>`;
    }
    function subFolha(o) {
      return esc(`${nomeBairro(o.bairroId)} · ${o.status === 'resolvida' ? `resolvida há ${tempoCurto((GC.agora() - o.resolvidaEm) / 60000)}` : `aberta há ${tempoCurto(GC.idadeMin(o))}`}${o.relatos ? ` · ${plural(o.relatos, 'relato', 'relatos')} de moradores` : ''}`);
    }
    function ligarFolha(f, id) {
      f.el.onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.folhaAcao) { aoAgir(id, b.dataset.folhaAcao); return; }
        if (b.hasAttribute('data-folha-mapa')) { fecharFolha(); aoVerNoMapa(id); return; }
        if (b.hasAttribute('data-folha-detalhe')) { abrirDetalheCompleto(id); return; }
        if (b.dataset.folhaIr) { abrirFolha(b.dataset.folhaIr); return; }
        if (b.dataset.folhaJuntar) {
          const r = operar('juntar', b.dataset.folhaJuntar, { principal: b.dataset.principal });
          if (r && r.ok === false && r.motivo !== 'confirmar') mostrarAviso('Não deu para juntar: só a secretaria da ocorrência junta, e as duas precisam ser da mesma pasta.', true);
        }
      };
    }
    function abrirFolha(id) {
      const o = ultimo.ocorrencias.find((x) => x.id === id);
      if (!o) return;
      if (!GC.pecasV2 || !GC.pecasV2.folha) { aoAbrir(id); return; }
      const f = GC.pecasV2.folha({ rotulo: `Ocorrência: ${o.titulo}`, topo: topoFolha(o), titulo: esc(o.titulo), sub: subFolha(o), corpo: corpoFolha(o), pe: peFolha(o), aoFechar: () => { if (folha && folha.f === f) folha = null; } });
      f.el.classList.add('alr-folha');
      folha = { id, f };
      ligarFolha(f, id);
    }
    // Esc fecha antes o menu, depois a folha, e só então a tela. Na fase de captura da janela: o Esc geral do app
    // (js/app.js) escuta na captura do documento, que vem depois, e fecharia a tela inteira por cima da folha.
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (menu) { e.preventDefault(); e.stopImmediatePropagation(); menu.botao.setAttribute('aria-expanded', 'false'); fecharMenu(true); return; }
      if (folha && folha.f.el.isConnected) { e.preventDefault(); e.stopImmediatePropagation(); const f = folha.f; folha = null; f.fechar(); }
    }, true);
    // Trocou de tela: a folha e o menu (presos ao <body>) saem junto.
    window.addEventListener('hashchange', () => { fecharMenu(false); fecharFolha(); });
    // A cada redesenho (relógio, ação feita), a folha aberta acompanha.
    function atualizarFolha() {
      if (!folha || !folha.f.el.isConnected) return;
      const o = ultimo.ocorrencias.find((x) => x.id === folha.id);
      if (!o) { fecharFolha(); return; }
      const el2 = folha.f.el;
      const corpo = el2.querySelector('.v2-folha-corpo');
      const rolagem = corpo.scrollTop;
      const foco = document.activeElement && el2.contains(document.activeElement) ? document.activeElement : null;
      const chaveFoco = foco ? [...foco.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '';
      const topo = el2.querySelector('.alr-folha-topo');
      if (topo) topo.outerHTML = topoFolha(o);
      const sub = el2.querySelector('.v2-folha-cab .sub');
      if (sub) sub.innerHTML = subFolha(o);
      corpo.innerHTML = corpoFolha(o);
      corpo.scrollTop = rolagem;
      const pe = el2.querySelector('.v2-folha-pe');
      if (pe) pe.innerHTML = peFolha(o);
      if (chaveFoco) { const de = el2.querySelector(chaveFoco); if (de) de.focus(); }
    }

    // ---------- desenho ----------
    function desenhar() {
      if (!ultimo) return;
      const { ocorrencias, historico, regras: lista, desempenho, filtros } = ultimo;
      const f = filtros || {};
      const doRecorte = ocorrencias.filter((o) => GC.noFiltroGlobal(o, f));
      const abertas = doRecorte.filter((o) => o.status !== 'resolvida');
      grupos = GC.gruposRelacionados(ocorrencias);
      recorrentes = GC.casosRecorrentes(ocorrencias, { filtros: f, areas: ultimo.areas || null });
      recorrentePorChave = new Map(recorrentes.map((p) => [p.chave, p]));
      if (filtro.recorrente && !recorrentePorChave.has(filtro.recorrente)) filtro.recorrente = null;
      novidades = GC.novidadesDesde(doRecorte, ultimo.visita);
      if (filtro.situacao === 'novidades' && !novidades.size) filtro.situacao = null;
      const mc = ultimo.modoCrise;
      idsCrise = new Set(mc && mc.nivel !== 'nenhum' ? mc.ocorrenciaIds || [] : []);
      const nCrise = abertas.filter((o) => idsCrise.has(o.id)).length;
      if (filtro.situacao === 'crise' && !nCrise) filtro.situacao = null;
      vaoIds = new Set([...(GC.vaoEstourar ? GC.vaoEstourar(abertas) : []).map((o) => o.id),
        ...abertas.filter((o) => GC.motivosAtencao(o).some((m) => m.tipo === 'vai_estourar')).map((o) => o.id)]);
      if (filtro.situacao === 'vao' && !vaoIds.size) filtro.situacao = null;

      // Abas: os números contam o recorte do mapa, sem a busca nem os chips (não zeram ao filtrar).
      el.querySelectorAll('[data-aba]').forEach((b) => {
        const ativo = b.dataset.aba === filtro.aba;
        b.setAttribute('aria-pressed', String(ativo));
        const n = doRecorte.filter(NA_ABA[b.dataset.aba]).length;
        const num = b.querySelector('.alr-abas-n');
        num.textContent = n;
        num.classList.toggle('zero', !n);
      });
      el.querySelectorAll('[data-urg]').forEach((b) => b.setAttribute('aria-pressed', String(filtro.urgencias.has(b.dataset.urg))));
      el.querySelectorAll('[data-situacao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.situacao === filtro.situacao)));
      const chipVao = el.querySelector('[data-situacao="vao"]');
      chipVao.hidden = !vaoIds.size;
      chipVao.querySelector('b').textContent = vaoIds.size;
      const chipCrise = el.querySelector('.alr-chip-crise');
      chipCrise.hidden = !nCrise;
      chipCrise.querySelector('b').textContent = nCrise;
      const chipNov = el.querySelector('.alr-chip-novidades');
      chipNov.hidden = !novidades.size;
      chipNov.querySelector('b').textContent = novidades.size;
      el.querySelectorAll('[data-agrupar]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.agrupar === agrupar)));
      el.querySelector('.alr-agrupar').hidden = forma === 'quadro';
      el.querySelectorAll('[data-forma]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.forma === forma)));

      desenharNovidades(doRecorte);
      desenharMaia(abertas);
      desenharRecorrentes();

      // Os Filtros do mapa valem aqui: um chip diz quais e leva à gaveta Filtros.
      const partes = GC.resumoFiltros ? GC.resumoFiltros(f) : [];
      const global = el.querySelector('.alr-global');
      global.innerHTML = `<button type="button" class="chip-filtro alr-editar-filtros" title="${partes.length ? 'Os Filtros do mapa valem aqui. Clique para mudar.' : 'Sem filtros do mapa: a Central mostra a cidade inteira. Clique para filtrar.'}">${ic('filter')} ${partes.length ? `Filtros do mapa: <b>${esc(partes.join(' · '))}</b>` : 'Cidade inteira'}</button>${partes.length ? `<button type="button" class="alr-limpar-filtro" aria-label="Limpar os filtros do mapa">${ic('x')}</button>` : ''}`;
      global.classList.toggle('com-filtro', partes.length > 0);
      global.querySelector('.alr-editar-filtros').onclick = () => aoFiltros();
      const limpar = global.querySelector('.alr-limpar-filtro');
      if (limpar) limpar.onclick = () => aoLimparFiltros();

      // A coleção.
      const visiveis = GC.ordenarCentral(ocorrencias.filter(naTela), ordem.coluna, ordem.direcao);
      visiveisAgora = visiveis;
      [...selecao].forEach((id) => { if (!visiveis.some((o) => o.id === id)) selecao.delete(id); });
      const resolvidas = filtro.situacao === 'resolvidas';
      const antigas = resolvidas && forma === 'tabela' ? (historico || []).filter(historicoNoRecorte).slice().sort((a, b) => a.haMin - b.haMin) : [];
      const n = visiveis.length + antigas.length;
      const d = desempenho((f.areas || []).length ? f.areas : null, (f.bairros || []).length ? f.bairros : null).resumo;
      const notaTempo = (f.bairros || []).length
        ? `Tempo médio de resolução em 30 dias: ${d.tempoMedioH.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h (sem dado por bairro: média geral)`
        : `Em 30 dias: ${d.resolvidas.toLocaleString('pt-BR')} resolvidas, ${d.noPrazoPct}% no prazo, ${d.tempoMedioH.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h em média para resolver`;
      const rodapeResolvidas = resolvidas && d.resolvidas > n
        ? `<p class="alr-nota">Mostrando as ${n} mais recentes de ${d.resolvidas.toLocaleString('pt-BR')} resolvidas nos últimos 30 dias. <a class="alr-link" href="${GC.hashDe({ tela: 'relatorios', tipo: 'alertas', alvo: '-', periodo: '30' })}">Ver o relatório de alertas</a></p>` : '';
      const novaForma = entrou !== forma;
      let corpo;
      if (forma === 'quadro') corpo = quadro(visiveis);
      else if (!n) corpo = vazioHtml(resolvidas);
      else corpo = forma === 'cartoes' ? cartoes(visiveis) : tabela(visiveis, antigas);
      const rodape = `<p class="au-rodape alr-rodape">${plural(visiveis.length, 'ocorrência', 'ocorrências')}${forma === 'quadro' ? '' : ordem.coluna ? ` · ordenadas por ${COLUNAS.find(([id]) => id === ordem.coluna)[1].toLowerCase()} <button type="button" class="alr-link alr-prioridade">voltar à prioridade</button>` : ' · por prioridade'} · ${esc(notaTempo)}</p>`;
      const wrap = el.querySelector('.alr-tabela-wrap');
      wrap.innerHTML = `${faixaRecorrente()}<div class="${novaForma ? 'v2-vista' : 'alr-quieto'} alr-forma-${forma}">${corpo}</div>${n || forma === 'quadro' ? rodape : ''}${rodapeResolvidas}`;
      entrou = forma;
      ligarColecao(wrap);
      desenharLote();
      atualizarFolha();

      // Atalho das regras: quantas estão pausadas (retendo alertas) no recorte do perfil.
      const pausadas = (lista || []).filter((r) => !r.rascunho && !r.ativa);
      const selo = el.querySelector('.alr-pausadas');
      selo.hidden = !pausadas.length;
      selo.textContent = pausadas.length ? `· ${pausadas.length} pausada${pausadas.length > 1 ? 's' : ''}` : '';
      el.querySelector('.alr-regras-link').title = pausadas.length
        ? `${pausadas.length} regra${pausadas.length > 1 ? 's' : ''} pausada${pausadas.length > 1 ? 's' : ''}: alertas novos dela${pausadas.length > 1 ? 's' : ''} ficam retidos`
        : 'O que faz cada alerta nascer: condições, gravidade, prazo e pausa';
    }

    function ligarColecao(wrap) {
      const limparVazio = wrap.querySelector('[data-alr-limpar]');
      if (limparVazio) {
        limparVazio.onclick = () => {
          Object.assign(filtro, { situacao: null, busca: '', recorrente: null });
          filtro.urgencias.clear();
          busca.value = '';
          desenhar();
          busca.focus();
        };
      }
      const irAba = wrap.querySelector('[data-ir-aba]');
      if (irAba) irAba.onclick = () => { filtro.aba = irAba.dataset.irAba; desenhar(); };
      const limparRec = wrap.querySelector('[data-rec-limpar]');
      if (limparRec) limparRec.onclick = () => { filtro.recorrente = null; desenhar(); };
      const prioridade = wrap.querySelector('.alr-prioridade');
      if (prioridade) prioridade.onclick = () => { ordem.coluna = null; ordem.direcao = 'asc'; desenhar(); };
      // Abrir: a linha, o cartão ou o cartão do quadro abrem a folha (Enter ou espaço no teclado).
      wrap.querySelectorAll('[data-abrir]').forEach((x) => {
        x.onclick = (e) => { if (e.target.closest('button, input, a') && e.target.closest('button, input, a') !== x) return; abrirFolha(x.dataset.id); };
        if (x.tagName !== 'BUTTON') x.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === x) { e.preventDefault(); abrirFolha(x.dataset.id); } };
      });
      wrap.querySelectorAll('[data-mais]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); abrirMenu(b, b.dataset.mais); }; });
      wrap.querySelectorAll('[data-marcar]').forEach((c) => {
        const tr = c.closest('tr');
        c.onclick = (e) => e.stopPropagation();
        c.parentElement.onclick = (e) => { e.stopPropagation(); if (e.target === c.parentElement) c.click(); };
        c.onchange = () => {
          // Principal com as relacionadas recolhidas: marcar leva junto as que estão embaixo dele.
          const doGrupo = recolhidosRel.has(tr.dataset.id) ? [...filhosAgora].filter(([, pid]) => pid === tr.dataset.id).map(([fid]) => fid) : [];
          [tr.dataset.id, ...doGrupo].forEach((id) => { if (c.checked) selecao.add(id); else selecao.delete(id); });
          tr.classList.toggle('sel', c.checked);
          atualizarMarcaTodas();
          desenharLote();
        };
      });
      wrap.querySelectorAll('[data-expandir]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const id = b.dataset.expandir;
          if (recolhidosRel.has(id)) recolhidosRel.delete(id); else recolhidosRel.add(id);
          desenhar();
          const de = el.querySelector(`[data-expandir="${CSS.escape(id)}"]`);
          if (de) de.focus();
        };
      });
      wrap.querySelectorAll('[data-recolher]').forEach((b) => {
        b.onclick = () => {
          const k = `${agrupar}|${b.dataset.recolher}`;
          if (recolhidos.has(k)) recolhidos.delete(k); else recolhidos.add(k);
          desenhar();
          const de = el.querySelector(`[data-recolher="${CSS.escape(b.dataset.recolher)}"]`);
          if (de) de.focus();
        };
      });
      wrap.querySelectorAll('[data-marcar-grupo]').forEach((c) => {
        c.indeterminate = c.hasAttribute('data-parcial');
        c.parentElement.onclick = (e) => { if (e.target === c.parentElement) c.click(); };
        c.onchange = () => {
          const g = gruposAgora.find((x) => String(x.chave) === c.dataset.marcarGrupo);
          if (g) g.itens.forEach((o) => { if (c.checked) selecao.add(o.id); else selecao.delete(o.id); });
          desenhar();
        };
      });
      wrap.querySelectorAll('[data-juntar]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const r = aoJuntar ? aoJuntar(b.dataset.juntar, b.dataset.principal) : operar('juntar', b.dataset.juntar, { principal: b.dataset.principal });
          if (r && r.ok === false && r.motivo !== 'confirmar') mostrarAviso('Não deu para juntar: só a secretaria da ocorrência junta, e as duas precisam ser da mesma pasta.', true);
        };
      });
      const todas = wrap.querySelector('[data-marcar-todas]');
      if (todas) {
        todas.indeterminate = todas.hasAttribute('data-parcial');
        todas.parentElement.onclick = (e) => { if (e.target === todas.parentElement) todas.click(); };
        todas.onchange = () => {
          visiveisAgora.forEach((o) => { if (todas.checked) selecao.add(o.id); else selecao.delete(o.id); });
          desenhar();
        };
      }
      wrap.querySelectorAll('[data-ordenar]').forEach((b) => {
        b.onclick = () => {
          const col = b.dataset.ordenar;
          if (ordem.coluna === col) ordem.direcao = ordem.direcao === 'asc' ? 'desc' : 'asc';
          else { ordem.coluna = col; ordem.direcao = 'asc'; }
          desenhar();
          const de = el.querySelector(`[data-ordenar="${col}"]`);
          if (de) de.focus();
        };
      });
      // Quadro: o passo pelo teclado e o arrastar.
      wrap.querySelectorAll('[data-passo]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const o = ultimo.ocorrencias.find((x) => x.id === b.dataset.passo);
          const d = o && destinos(o);
          const col = d && ((d.caminho && !d.caminho.erro && 'caminho') || (d.local && 'local'));
          if (col) moverNoQuadro(o.id, col);
        };
      });
      const q = wrap.querySelector('.alr-quadro');
      if (q) ligarArrastar(q);
    }
    function ligarArrastar(q) {
      let arr = null;
      const colunas = [...q.querySelectorAll('.v2-coluna')];
      const limpar = () => { q.querySelectorAll('.arrastando').forEach((x) => x.classList.remove('arrastando')); colunas.forEach((c) => c.classList.remove('sobre-alvo', 'alvo-ok', 'alvo-nao')); };
      q.addEventListener('dragstart', (e) => {
        const c = e.target.closest('.alr-qc[draggable]');
        if (!c) return;
        arr = c.dataset.id;
        c.classList.add('arrastando');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', arr); } catch (er) { /* alguns navegadores pedem dado */ }
        const o = ultimo.ocorrencias.find((x) => x.id === arr);
        const d = o ? destinos(o) : {};
        colunas.forEach((col) => { if (col.dataset.col !== equipeDe(o)) col.classList.add(d[col.dataset.col] && !d[col.dataset.col].erro ? 'alvo-ok' : 'alvo-nao'); });
      });
      q.addEventListener('dragend', () => { arr = null; limpar(); });
      q.addEventListener('dragover', (e) => {
        const col = e.target.closest('.v2-coluna');
        if (!col || !arr) return;
        e.preventDefault();
        colunas.forEach((x) => x.classList.toggle('sobre-alvo', x === col));
      });
      q.addEventListener('drop', (e) => {
        const col = e.target.closest('.v2-coluna');
        if (!col || !arr) return;
        e.preventDefault();
        const id = arr;
        arr = null;
        limpar();
        moverNoQuadro(id, col.dataset.col);
      });
    }

    function atualizarMarcaTodas() {
      const todas = el.querySelector('[data-marcar-todas]');
      if (!todas) return;
      const n = visiveisAgora.filter((o) => selecao.has(o.id)).length;
      todas.checked = n > 0 && n === visiveisAgora.length;
      todas.indeterminate = n > 0 && n < visiveisAgora.length;
    }

    function atualizar(estado) {
      ultimo = estado;
      fecharMenu(false);
      GC.redesenharMantendo(el, ['.alr-tabela-wrap', '.v2-tbl-caixa'], desenhar);
    }

    return { mostrar: atualizar, atualizar };
  };
})(window.GC = window.GC || {});
