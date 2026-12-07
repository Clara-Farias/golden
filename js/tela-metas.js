(function (GC) {
  // Tela "Plano de governo" (#/metas[/<secretaria ou ->[/<meta>]]), na identidade v2 (identidade-visual/aplicacao-v2.md,
  // seção 6; protótipo docs/propostas/v2/plano.html). Os itens se chamam compromissos na tela (no código, metas).
  // Topo: os eixos em placas pastel (anel do feito, marca do esperado, uma bolinha por compromisso e a verba; o clique
  // filtra) e o placar (No ritmo, Pedem atenção, Fora do ritmo, Concluídos), que também filtra. A coleção se mostra
  // como cartões, lista ou tabela (GC.formaDaTela('metas'), guardada por pessoa; padrão: cartões na visão da cidade,
  // lista para o secretário, tabela no modo resumido) e se agrupa por eixo, situação ou prazo (vd-mg-vista). A
  // previsão ("chega a 68%", a mesma conta do sinal compromisso_ritmo de js/ia/sinais.js) é a hachura da barra e se
  // liga e desliga (vd-mg-prev). O compromisso abre na folha à direita (pela rota): número grande, trajetória
  // (sólido até hoje, hachura até o prazo, linha da meta), a Maia dizendo quanto precisa andar por mês, de onde vem o
  // número, entregas, informes e as ações (informar, editar, voltar ao original, remover). Ao lado da coleção, a Maia
  // com os que saem do ritmo e os próximos prazos. As metas pactuadas (js/pactos.js) moram na ficha do indicador;
  // aqui só um atalho. Botões: data-mg="<ação>"; formulários: data-mg-tipo.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome, cls) => GC.icone(nome, cls);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const somarMes = (m, n) => { const t = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
  const area = (id) => (GC.data.areas || []).find((a) => a.id === id) || { id, nome: id, secretaria: { nome: id, emoji: '' } };
  const fmt = (v, u) => (GC.formatarIndicador ? GC.formatarIndicador(v, u) : v);
  const umaCasa = (n) => (Math.round(n * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const reduzir = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Abas do Plano: Compromissos (#/metas) e Indicadores (as fichas, #/indicadores) são uma tela só para quem usa,
  // com as rotas de sempre. Só aparecem com as duas telas no perfil e nos modos sem mapa (no modo Mapa as fichas
  // moram na gaveta de baixo). Vazio = sem abas (a tela fica com o título dela).
  const ABAS_PLANO = [
    { id: 'metas', nome: 'Compromissos', icone: 'flag', rota: '#/metas' },
    { id: 'indicadores', nome: 'Indicadores', icone: 'chart-line', rota: '#/indicadores' },
  ];
  GC.temAbasPlano = function () {
    if (typeof document === 'undefined' || !document.body.classList.contains('modo-cartoes')) return false;
    const telas = GC.telasDoPerfil ? GC.telasDoPerfil() : null;
    return ABAS_PLANO.every((a) => (!telas || telas.includes(a.id)) && !(GC.motivoNegado && GC.motivoNegado({ tela: a.id })));
  };
  GC.abasPlano = function (ativa) {
    if (!GC.temAbasPlano()) return '';
    return `<div class="plano-abas"><span class="v2-seg" role="group" aria-label="O que ver no plano">${ABAS_PLANO.map((a) => `<button type="button" data-plano-aba="${a.rota}" aria-pressed="${a.id === ativa}">${ic(a.icone)} ${a.nome}</button>`).join('')}</span></div>`;
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest && ev.target.closest('[data-plano-aba]');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      window.location.hash = b.dataset.planoAba;
    });
  }
  const ORDEM_STATUS = { critico: 0, atencao: 1, em_dia: 2, concluida: 3 };
  // Situação na tela (a mesma de GC.statusMetaGoverno, com as palavras da v2): bolinha + palavra.
  const SIT = {
    em_dia: { nome: 'No ritmo', placar: 'No ritmo', cls: 'ok', texto: 'no ritmo do prazo' },
    atencao: { nome: 'Pede atenção', placar: 'Pedem atenção', cls: 'atencao', texto: 'atrás de onde deveriam estar' },
    critico: { nome: 'Fora do ritmo', placar: 'Fora do ritmo', cls: 'critico', texto: 'prazo vencido ou muito atrás' },
    concluida: { nome: 'Concluído', placar: 'Concluídos', cls: 'feito', texto: 'já cumpridos' },
  };
  const ORDEM_PLACAR = ['em_dia', 'atencao', 'critico', 'concluida'];
  const ORDEM_GRUPO_SIT = ['critico', 'atencao', 'em_dia', 'concluida'];
  const COR_BARRA = { em_dia: 'var(--g-ok)', atencao: 'var(--g-media)', critico: 'var(--g-alta)', concluida: 'var(--texto)' };
  const VISTAS = [
    { id: 'eixo', nome: 'Por eixo' },
    { id: 'situacao', nome: 'Por situação' },
    { id: 'prazo', nome: 'Por prazo' },
  ];
  const FORMAS = [
    { id: 'cartoes', nome: 'Cartões', icone: 'layout-grid' },
    { id: 'lista', nome: 'Lista', icone: 'list' },
    { id: 'tabela', nome: 'Tabela', icone: 'table' },
  ];
  const ICONE_FONTE = { indicador: 'chart-line', serie: 'chart-bar', entregas: 'package', informada: 'message-2' };
  const MEDIDO = { indicador: 'pelo indicador', serie: 'pela série da secretaria', entregas: 'pelas entregas', informada: 'pelo informe da pasta' };
  // Placa pastel de cada eixo: as de fábrica têm a delas; os criados seguem a roda.
  const PLACA_EIXO = { pessoas: 'pessego', educacao: 'lavanda', segura: 'ceu', funciona: 'lima', '-': 'nevoa' };
  const RODA_PLACAS = ['menta', 'pessego', 'ceu', 'lavanda', 'lima'];
  const CIRC = 2 * Math.PI * 34; // anel do eixo (r = 34)

  // Previsão no ritmo de hoje: o mesmo cálculo do sinal "compromisso saindo do ritmo" (js/ia/sinais.js): o que andou
  // por dia desde o início, levado até o fim do mês do prazo. Sem prazo, vencido ou concluído: sem previsão.
  const DIA = 864e5;
  const MES_DIAS = 30.4375;
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) || 1);
  function previsao(m) {
    if (m.status === 'concluida' || !m.prazoMes || m.vencida) return null;
    const [a, mm] = m.prazoMes.split('-').map(Number);
    const fim = Date.UTC(a, mm, 1) - 1;
    const ini = utc(`${m.inicio || GC.INICIO_MANDATO_GOVERNO || '2025-01'}-01`);
    const t = utc(GC.relogio.hoje);
    if (t <= ini || fim <= t) return null;
    const passados = (t - ini) / DIA;
    const faltam = (fim - t) / DIA;
    const porDia = m.progressoPct / passados;
    return {
      chega: Math.min(100, Math.round(m.progressoPct + porDia * faltam)),
      andaMes: porDia * MES_DIAS,
      precisaMes: (100 - m.progressoPct) / (faltam / MES_DIAS),
    };
  }

  GC.ERROS_META_GOVERNO = {
    area: 'Escolha a secretaria.', titulo: 'Escreva o compromisso.', titulo_repetido: 'Já há um compromisso com este nome na secretaria.', prazo: 'Escolha o prazo.',
    vinculo: 'Confira de onde vem o número.', vinculo_indicador: 'Escolha um indicador.', vinculo_valores: 'Confira os valores de partida e de chegada.',
    vinculo_serie: 'Esta secretaria não tem série.', vinculo_entregas: 'Escolha ao menos uma entrega.', sem_mudanca: 'Nada mudou.', meta: 'O compromisso mudou. Veja de novo.',
    progresso: 'O progresso vai de 0 a 100.', nota: 'Diga o que mudou (ex.: 18 de 32 ecopontos).', calculada: 'Este compromisso é calculado pelos dados.', permissao: 'Não é do seu papel.',
  };

  GC.ERROS_EIXOS = {
    nenhum: 'Deixe pelo menos um eixo.', demais: `No máximo ${(GC.LIMITES_EIXO || {}).eixos || 8} eixos.`, nome: 'Dê um nome a cada eixo.',
    nome_repetido: 'Dois eixos estão com o mesmo nome.', pasta_repetida: 'Cada secretaria fica em um eixo só.', meta_repetida: 'Cada compromisso fica em um eixo só.', sem_mudanca: 'Nada mudou nos eixos.', permissao: 'Não é do seu papel.',
  };


  // Nome do ícone na lista do editor (o valor continua o nome do Tabler).
  const NOMES_ICONE_EIXO = {
    'heart-handshake': 'Cuidado', school: 'Escola', 'shield-check': 'Escudo', 'building-community': 'Bairro', leaf: 'Folha',
    briefcase: 'Trabalho', users: 'Pessoas', home: 'Casa', bus: 'Ônibus', tree: 'Árvore', coin: 'Dinheiro', palette: 'Cultura',
    'ball-football': 'Esporte', 'first-aid-kit': 'Saúde', bulb: 'Ideia', 'target-arrow': 'Alvo',
  };

  // Editor dos eixos: o rascunho inteiro (nome, objetivo, ícone, o eixo padrão de cada secretaria e os
  // compromissos que vão para outro eixo); salva tudo de uma vez.
  function editorEixos(rasc, { mudado, metas = [] }) {
    const icones = (atual) => (GC.ICONES_EIXO.includes(atual) ? GC.ICONES_EIXO : [atual, ...GC.ICONES_EIXO]);
    const nomeIcone = (n) => NOMES_ICONE_EIXO[n] || n.replace(/-/g, ' ');
    const eixo = (e, i) => `<fieldset class="mg-ed-eixo${e.id ? '' : ' novo'}" data-i="${i}"><legend>${ic(e.icone || 'target-arrow')} ${e.id ? `Eixo ${i + 1}` : 'Novo eixo'}</legend>
        ${e.id ? '' : `<p class="mg-ed-ajuda mg-ed-novo-ajuda">${ic('info-circle')} <span>Dê um nome e, embaixo, escolha as secretarias (ou só alguns compromissos) que entram neste eixo.</span></p>`}
        <div class="pc-linha"><label class="cb-campo">Nome<input type="text" data-ed="nome" required maxlength="${GC.LIMITES_EIXO.nome}" value="${esc(e.nome)}" placeholder="Ex.: Cidade verde"></label>
        <label class="cb-campo mg-ed-icone">Ícone<select data-ed="icone">${icones(e.icone).map((n) => `<option value="${esc(n)}"${n === e.icone ? ' selected' : ''}>${esc(nomeIcone(n))}</option>`).join('')}</select></label></div>
        <label class="cb-campo">Objetivo<input type="text" data-ed="objetivo" maxlength="${GC.LIMITES_EIXO.objetivo}" value="${esc(e.objetivo || '')}" placeholder="O que o eixo quer mudar na cidade"></label>
        <button type="button" class="btn-sec mg-perigo" data-mg-ed="retirar" data-i="${i}"${rasc.length < 2 ? ' disabled title="O plano precisa de pelo menos um eixo"' : ''}>Retirar eixo</button>
      </fieldset>`;
    const pasta = (a) => {
      const k = rasc.findIndex((e) => e.areas.includes(a.id));
      return `<label class="cb-campo">${esc(a.secretaria.nome)}<select data-ed-area="${esc(a.id)}"><option value="">Sem eixo (Outros compromissos)</option>${rasc.map((e, i) => `<option value="${i}"${i === k ? ' selected' : ''}>${esc(e.nome || `Eixo ${i + 1}`)}</option>`).join('')}</select></label>`;
    };
    const nomeEixo = (i) => (i < 0 ? 'Outros compromissos' : rasc[i].nome || `Eixo ${i + 1}`);
    const compromissos = (a) => {
      const daPasta = metas.filter((m) => m.area === a.id);
      if (!daPasta.length) return '';
      const padrao = rasc.findIndex((e) => e.areas.includes(a.id));
      const linha = (m) => {
        const k = rasc.findIndex((e) => (e.metas || []).includes(m.id));
        return `<label class="cb-campo mg-ed-meta"><span>${esc(m.titulo)}</span><select data-ed-meta="${esc(m.id)}">
          <option value="">Padrão (${esc(nomeEixo(padrao))})</option>
          ${rasc.map((e, i) => (i === padrao ? '' : `<option value="${i}"${i === k ? ' selected' : ''}>${esc(nomeEixo(i))}</option>`)).join('')}</select></label>`;
      };
      const fora = daPasta.filter((m) => rasc.some((e, i) => i !== padrao && (e.metas || []).includes(m.id))).length;
      return `<details class="mg-ed-pasta"${fora ? ' open' : ''}><summary>${esc(a.secretaria.nome)} <small>${plural(daPasta.length, 'compromisso', 'compromissos')}${fora ? ` · ${fora} em outro eixo` : ''}</small></summary>
        <div class="mg-ed-metas">${daPasta.map(linha).join('')}</div></details>`;
    };
    return `<form class="cb-form mg-eixos-editor" data-mg-tipo="eixos" novalidate data-validar>
      <p class="cb-form-tit">Editar os eixos do plano de governo</p>
      <p class="mg-ed-ajuda">Cada secretaria tem um eixo padrão, e os compromissos dela vão junto. Quando um compromisso é de outro eixo, escolha embaixo: assim a secretaria entra em mais de um eixo. Os números do eixo são a média dos compromissos dele.</p>
      <div class="mg-ed-eixos">${rasc.map(eixo).join('')}</div>
      ${rasc.length < GC.LIMITES_EIXO.eixos ? `<button type="button" class="btn-sec mg-ed-novo" data-mg-ed="novo">${ic('plus')} Novo eixo</button>` : ''}
      <fieldset class="mg-ed-pastas"><legend>Eixo padrão de cada secretaria</legend><div class="mg-ed-pastas-grade">${(GC.data.areas || []).map(pasta).join('')}</div></fieldset>
      ${metas.length ? `<fieldset class="mg-ed-pastas mg-ed-avulsos"><legend>Compromissos em outro eixo</legend>
        <p class="mg-ed-ajuda">Abra a secretaria e escolha o eixo do compromisso que não segue o padrão dela.</p>
        ${(GC.data.areas || []).map(compromissos).join('')}</fieldset>` : ''}
      <p class="cb-erro" role="alert"></p>
      <div class="cb-form-pe"><button type="submit" class="btn-acao principal">Salvar eixos</button><button type="button" class="btn-sec" data-mg-ed="cancelar">Cancelar</button>
        ${mudado ? '<button type="button" class="btn-sec mg-ed-fabrica" data-mg-ed="fabrica">Voltar aos eixos de fábrica</button>' : ''}</div>
    </form>`;
  }

  // Campos do vínculo (criar e editar). v: o vínculo atual; areaMeta: a pasta (para a série).
  function camposVinculo(v = { tipo: 'informada' }) {
    const ind = (GC.CATALOGO_INDICADORES || []).filter((i) => i.area);
    const entregas = GC.entregas ? GC.entregas.lista() : [];
    const opc = (val, nome, atual) => `<option value="${esc(val)}"${val === atual ? ' selected' : ''}>${esc(nome)}</option>`;
    const ids = v.ids || [];
    return `<fieldset class="mg-vinculo" data-mg-vinculo="${esc(v.tipo)}">
      <label class="cb-campo">De onde vem o número<select name="tipo" data-mg-tipo-vinculo>${Object.entries(GC.TIPOS_VINCULO_META).map(([k, n]) => opc(k, n, v.tipo)).join('')}</select></label>
      <div class="pc-linha mg-so" data-so="indicador"><label class="cb-campo">Indicador<select name="indicador">${ind.map((i) => opc(i.id, `${i.nome} · ${area(i.area).nome}`, v.id)).join('')}</select></label>
        <span class="pc-linha"><label class="cb-campo">Partida<input type="number" step="any" name="de" value="${esc(v.de ?? '')}"></label><label class="cb-campo">Chegada<input type="number" step="any" name="ate" value="${esc(v.ate ?? '')}"></label></span></div>
      <div class="mg-so" data-so="serie"><label class="cb-campo">Reduzir a série da secretaria em (%)<input type="number" step="any" min="1" max="100" name="reducaoPct" value="${esc(v.reducaoPct ?? 20)}"></label></div>
      <div class="mg-so" data-so="entregas"><label class="cb-campo">Entregas (Ctrl para escolher mais de uma)<select name="entregas" multiple size="5">${entregas.map((e) => `<option value="${esc(e.id)}"${ids.includes(e.id) ? ' selected' : ''}>${esc(e.titulo)} · ${esc(area(e.area).nome)}</option>`).join('')}</select></label></div>
    </fieldset>`;
  }
  const lerVinculo = (form, areaMeta) => {
    const f = new FormData(form);
    const tipo = f.get('tipo');
    if (tipo === 'indicador') return { tipo, id: f.get('indicador'), de: f.get('de'), ate: f.get('ate') };
    if (tipo === 'serie') return { tipo, area: areaMeta, reducaoPct: f.get('reducaoPct') };
    if (tipo === 'entregas') return { tipo, ids: f.getAll('entregas') };
    return { tipo: 'informada' };
  };
  const rodape = (rotulo) => `<p class="cb-erro" role="alert"></p><div class="cb-form-pe"><button type="submit" class="btn-acao principal">${rotulo}</button><button type="button" class="btn-sec" data-mg-fechar>Cancelar</button></div>`;

  // ---- tempo em meses (para o gráfico da ficha) ----
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const idxMes = (m) => +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1); // 'aaaa-mm' → meses desde o ano 0
  const idxData = (d) => { const x = new Date(d); return x.getFullYear() * 12 + x.getMonth() + (x.getDate() - 1) / 31; };
  const rotuloIdx = (i) => `${MESES_CURTOS[Math.floor(i) % 12]}/${String(Math.floor(Math.floor(i) / 12)).slice(2)}`;
  const idxHoje = () => { const h = GC.relogio.hoje; return idxMes(h.slice(0, 7)) + (+h.slice(8, 10) - 1) / 31; };

  // Pontos reais da evolução: os informes da pasta ou a série do indicador ligado (convertida em % do caminho).
  function pontosEvolucao(m, ind) {
    const v = m.vinculo || { tipo: 'informada' };
    let pontos = [];
    if (v.tipo === 'indicador' && ind && ind.serieAtual && ind.serieAtual.meses && v.ate !== v.de) {
      const s = ind.serieAtual;
      const n = s.meses.length;
      const ultimo = Math.floor(idxHoje()) - (s.rotulos[n - 1] === 'agora' ? 0 : 1);
      pontos = s.meses.map((valor, k) => ({ x: ultimo - (n - 1 - k) + 0.5, y: Math.max(0, Math.min(100, ((valor - v.de) / (v.ate - v.de)) * 100)) }));
    } else if (v.tipo === 'informada') {
      pontos = (m.informes || []).filter((x) => x.em).map((x) => ({ x: idxData(x.em), y: x.progressoPct }));
    }
    pontos.push({ x: idxHoje(), y: m.progressoPct, agora: true });
    return pontos.sort((a, b) => a.x - b.x);
  }

  // Situação de um mês atrás, pelo mesmo GC.statusMetaGoverno, com o progresso de então tirado do histórico (os
  // informes da pasta ou a série do indicador ligado). Informe: o último dado até aquele dia; indicador: o mês de
  // então. Sem esse ponto, sem prazo ou antes do início: null (não há com o que comparar; a tendência do placar deixa
  // o compromisso de fora).
  function situacaoHaUmMes(m, ind) {
    if (!m.prazoMes || !GC.statusMetaGoverno) return null;
    const h = idxHoje();
    const indicador = (m.vinculo || {}).tipo === 'indicador';
    const pontos = pontosEvolucao(m, ind).filter((q) => !q.agora && q.x <= h - (indicador ? 0.5 : 1) && (!indicador || q.x >= h - 1.5));
    if (!pontos.length) return null;
    const alvo = indicador ? pontos.reduce((a, b) => (Math.abs(b.x - (h - 1)) < Math.abs(a.x - (h - 1)) ? b : a)) : pontos[pontos.length - 1];
    const antes = new Date(utc(GC.relogio.hoje) - 30 * DIA).toISOString().slice(0, 10);
    const inicio = m.inicio || GC.INICIO_MANDATO_GOVERNO || '2025-01';
    if (antes.slice(0, 7) < inicio) return null;
    return GC.statusMetaGoverno({ progressoPct: Math.round(alvo.y), prazoMes: m.prazoMes, inicio }, antes).status;
  }

  // ---- peças da tela (v2) ----
  const prazoTxt = (m) => String(m.prazo || '').replace('/', ' ');
  const fmtMi = (v) => (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: v >= 10 ? 0 : 1 });
  const pctTxt = (v) => String(v).replace('.', ',');
  const rotuloSit = (s, n) => ({ em_dia: 'no ritmo', atencao: n === 1 ? 'pede atenção' : 'pedem atenção', critico: 'fora do ritmo', concluida: n === 1 ? 'concluído' : 'concluídos' }[s]);
  const situacao = (s) => `<span class="v2-sit ${SIT[s].cls}"><i></i>${SIT[s].nome}</span>`;

  // Placas dos eixos (topo). Os números são do eixo inteiro; com uma secretaria, embaixo a parte dela (`daPasta`).
  function placasEixos(resumos, { podeEditar, pasta, eixoFiltro, placaDe, animar }) {
    if (!resumos.length) return '';
    const placa = (r, k) => {
      const e = r.eixo;
      const aberto = r.status !== 'concluida';
      const pg = ((r.feitoPct / 100) * CIRC).toFixed(1);
      const contas = ORDEM_GRUPO_SIT.filter((s) => r.porStatus[s]).map((s) => `${r.porStatus[s]} ${rotuloSit(s, r.porStatus[s])}`);
      const pastas = (r.areas || []).map((a) => area(a).nome).join(' · ');
      const din = r.dinheiro ? `<span class="mg-verba" title="Verba atual das secretarias do eixo e quanto já foi pago (o executado do orçamento, não o ritmo do compromisso)">R$ ${fmtMi(r.dinheiro.dotacaoMi)} mi · ${pctTxt(r.dinheiro.pagoPct)}% pago</span>` : '';
      const n = r.daPasta;
      const parte = n ? `<span class="mg-eixo-parte"><b>${esc(pasta ? pasta.nome : 'Sua pasta')}:</b> ${n.total} de ${plural(r.total, 'compromisso', 'compromissos')} · ${n.feitoPct}% feito${n.status && n.status !== 'concluida' ? `, esperado ${n.esperadoPct}%` : ''}</span>` : '';
      const rotulo = `${e.nome}: ${r.feitoPct}% feito${aberto ? `, esperado hoje ${r.esperadoPct}%` : ''}. ${plural(r.total, 'compromisso', 'compromissos')}${contas.length ? ` (${contas.join(', ')})` : ''}.${r.dinheiro ? ` Verba de R$ ${fmtMi(r.dinheiro.dotacaoMi)} milhões, ${pctTxt(r.dinheiro.pagoPct)}% pago.` : ''} ${eixoFiltro === e.id ? 'Mostrar todos os eixos' : 'Mostrar só este eixo'}`;
      return `<li><button type="button" class="mg-eixo mg-p-${placaDe(e.id)}${animar ? ' mg-entra' : ''}" style="--i:${k}" data-mg-eixo="${esc(e.id)}" aria-pressed="${eixoFiltro === e.id}" aria-label="${esc(rotulo)}">
        <span class="mg-eixo-txt"><span class="mg-eixo-nome">${esc(e.nome)}</span>${pastas ? `<span class="mg-eixo-pastas">${esc(pastas)}</span>` : ''}</span>
        <span class="mg-anel" aria-hidden="true"><svg viewBox="0 0 84 84"><circle class="fd" cx="42" cy="42" r="34"/><circle class="pg" cx="42" cy="42" r="34" style="stroke-dasharray:${animar ? 0 : pg} 999" data-pg="${pg}"/>${aberto ? `<circle class="esp" cx="42" cy="42" r="34" stroke-dasharray="2 999" stroke-dashoffset="${(-(r.esperadoPct / 100) * CIRC).toFixed(1)}"/>` : ''}</svg><span class="mg-anel-pct">${r.feitoPct}%</span></span>
        <span class="mg-eixo-esp">${aberto ? `esperado hoje ${r.esperadoPct}%` : 'tudo concluído'}</span>
        <span class="mg-eixo-pe"><span class="mg-pontos" aria-hidden="true">${r.metas.slice().sort((x, y) => ORDEM_STATUS[x.status] - ORDEM_STATUS[y.status]).map((m) => `<i class="mg-bol s-${m.status}"></i>`).join('')}</span>${din}</span>
        ${parte}
      </button></li>`;
    };
    const acoes = podeEditar ? `<span class="mg-eixos-acoes">${resumos.filter((r) => r.eixo.id !== '-').length < GC.LIMITES_EIXO.eixos ? `<button type="button" class="btn-sec" data-mg-ed="novo">${ic('plus')} Novo eixo</button>` : ''}<button type="button" class="btn-sec" data-mg-ed="abrir">${ic('pencil')} Editar eixos</button></span>` : '';
    return `<section class="mg-eixos" aria-labelledby="mg-eixos-tit">
      <div class="mg-eixos-cab"><h3 id="mg-eixos-tit">${pasta ? `Eixos em que a ${esc(pasta.nome)} entra` : 'Eixos do plano'}</h3>
        <small>${pasta ? 'Os números grandes são do eixo inteiro, com todas as secretarias; embaixo, a parte desta.' : 'Clique num eixo para ver só os compromissos dele.'}</small>${acoes}</div>
      <ul class="mg-eixos-grade">${resumos.map(placa).join('')}</ul>
    </section>`;
  }

  // Barra do compromisso: o feito na cor da situação, a marca do esperado e a hachura da previsão (quando ligada).
  function barra(m, p, { prev, animar }) {
    const aberta = m.status !== 'concluida';
    const w = Math.min(100, m.progressoPct);
    const comPrev = prev && p && p.chega > m.progressoPct;
    const rotulo = `${m.progressoPct}% feito${aberta ? `, esperado hoje ${m.esperadoPct}%` : ''}${comPrev ? `; no ritmo de hoje chega a ${p.chega}%` : ''}`;
    return `<span class="v2-prog mg-prog" role="img" aria-label="${rotulo}"><i style="width:${animar ? 0 : w}%;background:${COR_BARRA[m.status]}" data-w="${w}"></i>${comPrev ? `<span class="prev" style="left:${m.progressoPct}%;width:${p.chega - m.progressoPct}%"></span>` : ''}${aberta ? `<span class="esp" style="left:${m.esperadoPct}%"></span>` : ''}</span>`;
  }
  const textoChega = (p) => `<span class="mg-chega${p.chega >= 100 ? ' bom' : ''}">${ic('sparkles')}chega a ${p.chega}%</span>`;

  // As três formas da coleção. c: { eixoDe, placaDe, aberta, prev, animar, comPasta, previsoes }.
  function cartao(m, k, c) {
    const r = c.eixoDe.get(m.id);
    const p = c.previsoes.get(m.id);
    const a = area(m.area);
    return `<button type="button" class="v2-cc mg-cc${m.id === c.aberta ? ' sel' : ''}" style="--i:${k}" data-mg-abrir="${esc(m.id)}" aria-pressed="${m.id === c.aberta}">
      <span class="v2-cc-topo">${r ? `<span class="mg-etq mg-p-${c.placaDe(r.eixo.id)}">${esc(r.eixo.nome)}</span>` : ''}<span class="dir">${situacao(m.status)}</span></span>
      <span class="mg-cc-tit">${esc(m.titulo)}</span>
      <span class="mg-cc-num"><span class="grande">${m.progressoPct}%</span>${m.status !== 'concluida' ? `<span class="mono">esperado ${m.esperadoPct}%</span>` : ''}</span>
      ${barra(m, p, c)}
      <span class="meta">${c.comPasta ? `<span>${ic('building-bank')}${esc(a.nome)}</span>` : ''}<span>${ic('calendar')}${m.vencida ? '<b class="mg-vencida">prazo vencido</b>' : esc(prazoTxt(m))}</span>${c.prev && p ? textoChega(p) : ''}</span>
      <span class="ir" aria-hidden="true">${ic('arrow-up-right')}</span>
    </button>`;
  }
  function itemLista(m, k, c) {
    const r = c.eixoDe.get(m.id);
    const p = c.previsoes.get(m.id);
    const a = area(m.area);
    const proxima = (m.entregas || []).filter((e) => e.situacao !== 'entregue').sort((x, y) => String(x.dataAtual).localeCompare(String(y.dataAtual)))[0];
    const apoio = [c.comPasta ? esc(a.nome) : '', m.vencida ? 'prazo vencido' : `prazo ${esc(prazoTxt(m))}`, proxima ? `próxima: ${esc(proxima.titulo)}` : '', c.prev && p ? `chega a ${p.chega}%` : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="v2-lst-i mg-li${m.id === c.aberta ? ' sel' : ''}" style="animation-delay:${Math.min(k, 10) * 30}ms" data-mg-abrir="${esc(m.id)}" aria-pressed="${m.id === c.aberta}">
      <span class="v2-qd mg-p-${r ? c.placaDe(r.eixo.id) : 'nevoa'}"><i class="mg-bol s-${m.status}"></i></span>
      <span class="mg-li-txt"><b>${esc(m.titulo)}</b><small><span class="mg-li-sit">${SIT[m.status].nome}</span> · ${apoio}</small></span>
      <span class="dir"><span class="mg-li-barra">${barra(m, p, c)}</span><span class="mg-li-pct">${m.progressoPct}%</span>${ic('chevron-right')}</span>
    </button>`;
  }
  const COLUNAS = [
    { id: 'titulo', nome: 'Compromisso', valor: (m) => semAcento(m.titulo) },
    { id: 'pasta', nome: 'Secretaria', cls: 'so-largo', valor: (m) => semAcento(area(m.area).nome), soSemPasta: true },
    { id: 'prog', nome: 'Progresso', valor: (m) => m.progressoPct },
    { id: 'ritmo', nome: 'Ritmo', valor: (m) => (m.status === 'concluida' ? 1000 : m.progressoPct - m.esperadoPct) },
    { id: 'prazo', nome: 'Prazo', cls: 'so-largo', valor: (m) => m.prazoMes || '9999' },
    { id: 'chega', nome: 'Chega a', cls: 'so-largo n', valor: (m, c) => { const p = c.previsoes.get(m.id); return p ? p.chega : m.status === 'concluida' ? 101 : -1; }, soPrev: true },
  ];
  function linhaTabela(m, c, cols) {
    const r = c.eixoDe.get(m.id);
    const p = c.previsoes.get(m.id);
    const a = area(m.area);
    const dif = m.progressoPct - m.esperadoPct;
    const cel = {
      titulo: `<td class="t"><button type="button" class="mg-tbl-abrir" data-mg-abrir="${esc(m.id)}" aria-pressed="${m.id === c.aberta}">${esc(m.titulo)}</button><small>${r ? `${esc(r.eixo.nome)} · ` : ''}medido ${MEDIDO[(m.vinculo || {}).tipo] || MEDIDO.informada}</small></td>`,
      pasta: `<td class="so-largo">${esc(a.nome)}</td>`,
      prog: `<td class="mg-td-prog"><span class="mg-td-barra">${barra(m, p, c)}<span class="mg-li-pct">${m.progressoPct}%</span></span></td>`,
      ritmo: `<td><span class="v2-sit ${SIT[m.status].cls}"><i></i>${m.status === 'concluida' ? 'Concluído' : `${dif >= 0 ? '+' : '−'}${Math.abs(dif)} p.p.`}</span><span class="mg-oculto"> ${SIT[m.status].nome}</span></td>`,
      prazo: `<td class="so-largo mg-td-prazo">${m.vencida ? '<b class="mg-vencida">vencido</b> · ' : ''}${esc(prazoTxt(m))}</td>`,
      chega: `<td class="n so-largo">${p ? `${p.chega}%` : '–'}</td>`,
    };
    return `<tr data-mg-linha="${esc(m.id)}" class="${m.id === c.aberta ? 'sel' : ''}">${cols.map((x) => cel[x.id]).join('')}</tr>`;
  }

  // Trajetória da folha: sólido = o que andou (até hoje); hachura = a previsão até o prazo; tracejada clara = o caminho
  // esperado; tracejada cinza = a meta (100%).
  let seqGrafico = 0;
  function trajetoria(m, ind, p) {
    if (!m.prazoMes) return '';
    const pontos = pontosEvolucao(m, ind);
    const x0 = idxMes(m.inicio || GC.INICIO_MANDATO_GOVERNO || '2025-01');
    const xPrazo = idxMes(m.prazoMes) + 1;
    const xh = idxHoje();
    const x1 = Math.max(xPrazo, xh + 0.5);
    const L = 400; const A = 176; const mx = 12; const topo = 26; const base = 24;
    const x = (i) => mx + ((Math.max(x0, i) - x0) / (x1 - x0)) * (L - 2 * mx);
    const y = (v) => topo + (A - topo - base) * (1 - Math.max(0, Math.min(100, v)) / 100);
    const real = pontos.filter((q) => q.x >= x0);
    const pts = real.map((q) => `${x(q.x).toFixed(1)},${y(q.y).toFixed(1)}`).join(' ');
    const agora = pontos.find((q) => q.agora);
    const ancora = (xx) => (xx < 60 ? 'start' : xx > L - 60 ? 'end' : 'middle');
    const id = `mg-hach-${++seqGrafico}`;
    const comPrev = p && xPrazo > xh;
    const banda = comPrev ? `<polygon points="${x(xh).toFixed(1)},${y(m.progressoPct).toFixed(1)} ${x(xPrazo).toFixed(1)},${y(p.chega + 8).toFixed(1)} ${x(xPrazo).toFixed(1)},${y(p.chega - 8).toFixed(1)}" fill="url(#${id})" class="mg-t-banda"/>
      <line x1="${x(xh).toFixed(1)}" y1="${y(m.progressoPct).toFixed(1)}" x2="${x(xPrazo).toFixed(1)}" y2="${y(p.chega).toFixed(1)}" class="mg-t-prev"/>
      <text x="${(x(xPrazo) - 4).toFixed(1)}" y="${(y(p.chega) - 6).toFixed(1)}" text-anchor="end" class="mg-t-rot prev">chega a ${p.chega}%</text>` : '';
    const legenda = real.length > 1 ? `o que andou${(m.vinculo || {}).tipo === 'indicador' ? ' (pelo indicador, nos últimos 12 meses)' : ' (pelos informes da pasta)'}` : 'só o ponto de hoje (sem histórico ainda)';
    return `<figure class="mg-traj s-${m.status}">
      <figcaption class="mono">trajetória · sólido até hoje${comPrev ? ', hachurado é a previsão' : ''}</figcaption>
      <svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Trajetória: ${m.progressoPct}% hoje, esperado ${m.esperadoPct}%${comPrev ? `; no ritmo de hoje chega a ${p.chega}% no prazo` : ''}.">
        <defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" class="mg-t-hach"/></pattern></defs>
        ${xPrazo < x1 ? `<rect x="${x(xPrazo).toFixed(1)}" y="${topo}" width="${(x(x1) - x(xPrazo)).toFixed(1)}" height="${A - topo - base}" class="mg-t-vencido"/>` : ''}
        <line x1="${mx}" x2="${L - mx}" y1="${y(100)}" y2="${y(100)}" class="mg-t-meta"/><text x="${mx}" y="${y(100) - 5}" class="mg-t-rot">meta 100%</text>
        <line x1="${mx}" x2="${L - mx}" y1="${y(0)}" y2="${y(0)}" class="mg-t-base"/>
        <line x1="${x(x0)}" y1="${y(0)}" x2="${x(xPrazo).toFixed(1)}" y2="${y(100)}" class="mg-t-esperado"/>
        ${banda}
        ${pts.includes(' ') ? `<polyline points="${pts}" class="mg-t-real"/>` : ''}
        ${agora ? `<circle cx="${x(agora.x).toFixed(1)}" cy="${y(agora.y).toFixed(1)}" r="5" class="mg-t-ponto"/>` : ''}
        <text x="${x(x0)}" y="${A - 6}" class="mg-t-rot">${rotuloIdx(x0)}</text>
        <line x1="${x(xh).toFixed(1)}" x2="${x(xh).toFixed(1)}" y1="${topo - 4}" y2="${A - base}" class="mg-t-hoje"/>
        <text x="${x(xh).toFixed(1)}" y="${topo - 7}" text-anchor="${ancora(x(xh))}" class="mg-t-rot forte">hoje</text>
        <text x="${x(xPrazo).toFixed(1)}" y="${A - 6}" text-anchor="${ancora(x(xPrazo))}" class="mg-t-rot">prazo ${rotuloIdx(xPrazo - 1)}</text>
      </svg>
      <p class="mg-traj-leg">${ic('chart-line')} <span>Linha cheia: ${legenda}. Tracejada clara: o caminho até o prazo.</span></p>
    </figure>`;
  }

  // A folha do compromisso (à direita, por cima da coleção): número grande, trajetória, a Maia, de onde vem o número,
  // entregas, informes e as ações de quem pode.
  function folhaMeta(m, { pode, ind, pos, total, eixo, placa, verba, vis, contar }) {
    const id = esc(m.id);
    const a = area(m.area);
    const fonte = m.fonte || { tipo: 'informada', texto: '' };
    const v = m.vinculo || { tipo: 'informada' };
    const p = previsao(m);
    const podeInformar = fonte.tipo === 'informada' && v.tipo === 'informada' && pode('informar', m.area);
    const podeEditar = pode('editar', m.area);
    const aberta = m.status !== 'concluida';
    const mesesFalta = m.prazoMes ? idxMes(m.prazoMes) - Math.floor(idxHoje()) : null;
    const prazoTexto = !aberta ? `prazo ${esc(prazoTxt(m))}` : m.vencida ? `<b class="mg-vencida">prazo vencido (${esc(prazoTxt(m))})</b>`
      : mesesFalta === 0 ? `prazo ${esc(prazoTxt(m))}: vence este mês` : `prazo ${esc(prazoTxt(m))}: ${plural(mesesFalta, 'mês', 'meses')} pela frente`;
    const semInforme = fonte.tipo === 'informada' && !(m.informe && m.informe.em);
    const textoFonte = !semInforme ? fonte.texto : m.progressoPct === 0 ? 'A pasta ainda não informou o progresso.' : 'Número de partida do plano de governo; a pasta ainda não mandou informe.';
    const informes = (m.informes || []).slice().reverse();
    const ultimo = informes.find((x) => x.em);
    const diasUltimo = ultimo ? Math.max(0, Math.round((utc(GC.relogio.hoje) - utc(new Date(ultimo.em).toISOString().slice(0, 10))) / DIA)) : null;
    const proxima = (m.entregas || []).filter((e) => e.situacao !== 'entregue').sort((x, y) => String(x.dataAtual).localeCompare(String(y.dataAtual)))[0];
    const nav = total > 1 ? `<span class="mg-ficha-nav">
        <button type="button" class="gaveta-x" data-mg-nav="-1" aria-label="Compromisso anterior" title="Anterior (←)"${pos === 0 ? ' disabled' : ''}>${ic('chevron-left')}</button>
        <small>${pos + 1}/${total}</small>
        <button type="button" class="gaveta-x" data-mg-nav="1" aria-label="Próximo compromisso" title="Próximo (→)"${pos === total - 1 ? ' disabled' : ''}>${ic('chevron-right')}</button></span>` : '';
    // A Maia: quanto falta andar por mês (a mesma conta da previsão).
    let maia = '';
    if (aberta && m.vencida) maia = `O prazo venceu em ${esc(prazoTxt(m))} com <b>${m.progressoPct}%</b> feito. Vale combinar um prazo novo com a ${esc(a.nome)} ou rever o compromisso.`;
    else if (aberta && p) {
      maia = p.chega >= 100 ? `No ritmo atual, chega a <b>100%</b> até ${esc(prazoTxt(m))}. Termina no prazo.`
        : `No ritmo atual, chega a <b>${p.chega}%</b> em ${esc(prazoTxt(m))}. Para chegar a 100%, precisa andar <b>${umaCasa(p.precisaMes)} pontos por mês</b> (hoje anda ${umaCasa(p.andaMes)}).`;
    }
    const acoes = [];
    if (podeInformar) acoes.push('<button type="button" class="btn-acao principal" data-mg-form="informar">Informar progresso</button>');
    if (podeEditar) acoes.push('<button type="button" class="btn-sec" data-mg-form="editar">Editar</button>');
    if (podeEditar && m.alterada) acoes.push(`<button type="button" class="btn-sec" data-mg="restaurar" data-mg-id="${id}">Voltar ao original</button>`);
    if (podeEditar) acoes.push(`<button type="button" class="btn-sec mg-perigo" data-mg="remover" data-mg-id="${id}">Remover compromisso</button>`);
    acoes.push(`<button type="button" class="btn-sec btn-maia-tela mg-ficha-maia" data-maia="${esc(`Como está o compromisso “${m.titulo}” do plano de governo e o que falta para cumprir no prazo?`)}"><i class="ti ti-sparkles" aria-hidden="true"></i> Perguntar à Maia</button>`);
    // Fim do pé, como o protótipo: "Pedir informe" (demanda à pasta) e "Abrir a ficha" (a do indicador ligado).
    const fim = [];
    if (podePedirInforme(m)) fim.push(`<button type="button" class="btn-sec" data-mg-pedir-informe="${id}">Pedir informe</button>`);
    if (v.tipo === 'indicador' && v.id) fim.push(`<a class="btn-primario btn-seta mg-abrir-ficha" href="#/indicadores/${esc(v.id)}">Abrir a ficha<span class="seta" aria-hidden="true">${ic('arrow-up-right')}</span></a>`);
    if (fim.length) acoes.push(`<span class="mg-folha-pe-fim">${fim.join('')}</span>`);
    const kv = [
      proxima ? ['Próxima entrega', `${esc(proxima.titulo)} · ${esc(String(proxima.dataAtual).split('-').reverse().join('/'))}`] : null,
      ['Medido', esc(MEDIDO[v.tipo] || MEDIDO.informada)],
      v.tipo === 'informada' ? ['Último informe', diasUltimo == null ? 'nenhum ainda' : diasUltimo === 0 ? 'hoje' : `há ${plural(diasUltimo, 'dia', 'dias')}`] : null,
      verba ? ['Verba do eixo', `R$ ${fmtMi(verba.dotacaoMi)} mi · ${pctTxt(verba.pagoPct)}% pago`] : null,
    ].filter(Boolean);
    return `<div class="v2-folha-fundo mg-folha-fundo${vis ? ' vis' : ''}" data-mg-fechar-ficha aria-hidden="true"></div>
    <aside class="v2-folha mg-folha${vis ? ' vis' : ''}" role="dialog" aria-modal="true" aria-labelledby="mg-folha-tit" data-mg-caixa="${id}" data-mg-ficha="${id}" tabindex="-1">
      <div class="v2-folha-cab">
        <div class="mg-folha-topo">${eixo ? `<span class="mg-etq mg-p-${placa}">${esc(eixo.nome)}</span>` : ''}${nav}</div>
        <button type="button" class="btn-circ fechar" data-mg-fechar-ficha aria-label="Fechar a ficha" title="Fechar (Esc)">${ic('x')}</button>
        <h3 id="mg-folha-tit">${esc(m.titulo)}</h3>
        <div class="sub">${esc(a.secretaria.nome)} · ${m.vencida ? 'prazo vencido' : `prazo ${esc(prazoTxt(m))}`} · medido ${esc(MEDIDO[v.tipo] || MEDIDO.informada)}${m.origem === 'criada' ? ' · criado no painel' : m.alterada ? ' · mudado no painel' : ''}</div>
      </div>
      <div class="v2-folha-corpo mg-ficha-corpo">
        <div class="mg-folha-num"><span class="mg-folha-pct"${contar ? ` data-contar="${m.progressoPct}" data-sufixo="%"` : ''}>${m.progressoPct}%</span>
          <span class="mg-folha-sit">${situacao(m.status)}${aberta ? `<span class="mono">esperado hoje ${m.esperadoPct}%${m.esperadoPct > m.progressoPct ? ` · ${m.esperadoPct - m.progressoPct} pontos atrás` : ''}</span>` : ''}</span></div>
        <p class="mg-folha-prazo">${ic('calendar')} ${prazoTexto}</p>
        ${trajetoria(m, ind, p)}
        ${maia ? `<div class="balao-maia mg-balao"><span class="maia-orbe mg-orbe-p" aria-hidden="true">${ic('sparkles')}</span><p>${maia}</p></div>` : ''}
        ${kv.length ? `<table class="v2-kv"><tbody>${kv.map(([k, val]) => `<tr><td>${k}</td><td>${val}</td></tr>`).join('')}</tbody></table>` : ''}
        <section class="mg-ficha-sec"><h4>De onde vem o número</h4>
          <p>${ic(ICONE_FONTE[fonte.tipo] || 'info-circle')} <b>${esc(GC.TIPOS_VINCULO_META[v.tipo] || '')}</b>${textoFonte ? `: ${esc(textoFonte)}` : ''}</p>
          ${v.tipo === 'indicador' && v.id ? `<p><a href="#/indicadores/${esc(v.id)}">${ic('target-arrow')} Ver a ficha do indicador</a> <small>com a meta de referência e a pactuada</small></p>` : ''}</section>
        ${m.entregas && m.entregas.length ? `<section class="mg-ficha-sec"><h4>Entregas deste compromisso</h4><ul class="mg-ficha-lista">${m.entregas.map((e) => `<li><a href="#/entregas/${esc(e.dataAtual.slice(0, 7))}">${esc(e.titulo)}</a> <small>${esc(GC.entregas ? GC.entregas.ROTULOS[e.situacao] : e.situacao)} · ${esc(e.dataAtual.split('-').reverse().join('/'))}</small></li>`).join('')}</ul></section>` : ''}
        ${v.tipo === 'informada' ? `<section class="mg-ficha-sec"><h4>Informes da pasta${informes.length ? ` <small>${informes.length}</small>` : ''}</h4>
          ${informes.length ? `<ul class="mg-ficha-lista">${informes.map((x) => `<li><b>${x.progressoPct}%</b> · ${esc(x.nota)} <small>${new Date(x.em).toLocaleDateString('pt-BR')}${x.quem ? ` · ${esc(x.quem)}` : ''}</small></li>`).join('')}</ul>` : '<p class="mg-ficha-vazio">Nenhum informe ainda.</p>'}</section>` : ''}
        ${m.alterada && m.tituloOriginal && m.tituloOriginal !== m.titulo ? `<p class="mg-aviso">Nome mudado (era “${esc(m.tituloOriginal)}”): o calendário sazonal e a agenda de entregas citam o compromisso pelo nome antigo e deixam de ligar a ele.</p>` : ''}
        ${podeInformar ? `<form class="cb-form" data-mg-tipo="informar" data-mg-id="${id}" hidden>
          <p class="cb-form-tit">Progresso de hoje</p>
          <div class="pc-linha"><label class="cb-campo">Feito (%)<input type="number" min="0" max="100" step="1" name="progressoPct" value="${m.progressoPct}"></label>
          <label class="cb-campo">O que mudou<input type="text" name="nota" maxlength="200" placeholder="Ex.: 18 de 32 ecopontos prontos"></label></div>
          ${rodape('Informar')}</form>` : ''}
        ${podeEditar ? `<form class="cb-form" data-mg-tipo="editar" data-mg-id="${id}" data-mg-area="${esc(m.area)}" hidden>
          <p class="cb-form-tit">Mudar o compromisso</p>
          <label class="cb-campo">Compromisso<input type="text" name="titulo" maxlength="140" value="${esc(m.titulo)}"></label>
          <label class="cb-campo">Prazo<input type="month" name="prazoMes" value="${esc(m.prazoMes || '')}"></label>
          ${camposVinculo(m.vinculo)}
          ${rodape('Salvar compromisso')}</form>` : ''}
      </div>
      <div class="v2-folha-pe mg-folha-pe">${acoes.join('')}</div>
    </aside>`;
  }

  // "Pedir informe": o "Passar demanda" de sempre (GC.htmlFormTarefa numa folha), já preenchido para a pasta do
  // compromisso; quem passa é a pessoa (GC.agirNaTarefa confere a permissão, audita e põe o "Desfazer"), como na tela
  // do cruzamento. Sem o fluxo de demandas ou sem a permissão de passar para a pasta, o botão não aparece.
  function podePedirInforme(m) {
    return !!(m && m.status !== 'concluida' && GC.htmlFormTarefa && GC.ligarTarefas && GC.podeNaTarefa && GC.podeNaTarefa('passar', { area: m.area }));
  }
  function pedirInforme(m, depois = () => {}) {
    if (!podePedirInforme(m) || typeof document === 'undefined') return;
    const velho = document.getElementById('mg-demanda');
    if (velho) velho.remove();
    const host = document.createElement('div');
    host.id = 'mg-demanda';
    host.setAttribute('data-tf-caixa', '');
    const limite = GC.LIMITES_TAREFA ? GC.LIMITES_TAREFA.texto : 160;
    const texto = `Mandar informe do compromisso “${m.titulo}”`.slice(0, limite);
    host.innerHTML = GC.htmlFormTarefa({ tipo: 'avulsa', id: '', nome: '', area: m.area }, {}, texto, { folha: true });
    document.body.appendChild(host);
    GC.ligarTarefas(host, { aoConcluir: () => { host.remove(); depois(); } });
    const form = host.querySelector('.tf-passar');
    if (!form) return;
    const campo = (n) => form.querySelector(`[name="${n}"]`);
    const detalhe = `Do plano de governo: ${m.progressoPct}% feito${m.status !== 'concluida' ? `, esperado hoje ${m.esperadoPct}%` : ''}, ${m.vencida ? 'prazo vencido' : `prazo ${prazoTxt(m)}`}. ${(m.vinculo || {}).tipo === 'informada' || !m.vinculo ? 'Mande o progresso pelo “Informar progresso” do compromisso, com o que mudou.' : `O número vem ${MEDIDO[m.vinculo.tipo] || 'dos dados'}: conte o que está sendo feito para ele andar.`}`;
    if (campo('detalhe')) campo('detalhe').value = detalhe.slice(0, 600);
    const extra = form.querySelector('.tf-extra');
    if (extra) extra.open = true;
    form.hidden = false;
    if (campo('texto')) campo('texto').focus({ preventScroll: true });
  }

  GC.criarTelaMetas = function (el, { aoIr = () => {}, aoAgir = () => ({ ok: false }), pode = () => false } = {}) {
    let rota = { tela: 'metas', area: null };
    let ctx = { areas: null };
    const lerLocal = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const gravarLocal = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };
    let sitFiltro = null; // situação escolhida no placar
    let eixoFiltro = null; // eixo escolhido nas placas
    let ritmoFiltro = null; // "Ver os N" da Maia: { ids, nome } dos que saem do ritmo (ou não chegam a 100%)
    let busca = '';
    let vista = lerLocal('vd-mg-vista'); // como agrupar (guardado por navegador, sem garantia)
    if (!VISTAS.some((v) => v.id === vista)) vista = 'eixo';
    let vistaEscolhida = false; // no modo resumido a tela abre "Por eixo" até a pessoa escolher outro
    let prev = lerLocal('vd-mg-prev') !== '0'; // previsão na barra, ligada de fábrica
    let ord = null; // ordenação da tabela: [coluna, 1 | -1]; null = os grupos
    let ordem = []; // ids na ordem da coleção à vista (navegação ← → na folha)
    let aberta = null; // id do compromisso com a folha aberta (vem da rota)
    let rascEixos = null; // rascunho do editor de eixos (null = fechado)
    let primeira = true; // a primeira vez: os números contam e os anéis fecham
    let animarColecao = true; // a coleção entra em cascata só quando muda o que ela mostra

    const irPara = (id) => aoIr(Object.assign({ tela: 'metas', area: rota.area || null }, id ? { id } : {}));
    const formaPadrao = () => (GC.resumidoAgora && GC.resumidoAgora() ? 'tabela' : ctx.areas ? 'lista' : 'cartoes');
    const formaAtual = () => {
      const f = GC.formaDaTela ? GC.formaDaTela('metas', formaPadrao()) : formaPadrao();
      return FORMAS.some((x) => x.id === f) ? f : formaPadrao();
    };
    let formaSessao = null; // a escolha vale na hora, mesmo sem usuário para guardar

    function desenhar() {
      const mg = GC.metasGoverno;
      if (!mg) { el.innerHTML = '<p class="painel-vazio">O plano de governo não está disponível agora.</p>'; return; }
      const minhas = ctx.areas || null;
      const filtro = rota.area && (GC.data.areas || []).some((a) => a.id === rota.area) ? rota.area : (minhas && minhas.length === 1 ? minhas[0] : null);
      const naPasta = (a) => !filtro || a === filtro;
      const todas = mg.lista();
      const metas = todas.filter((m) => naPasta(m.area));
      const removidas = mg.lista({ removidas: true }).filter((m) => m.removida && naPasta(m.area));
      const hoje = GC.relogio.hoje.slice(0, 7);
      const escolhida = metas.find((m) => m.id === rota.id) || null;
      const animar = animarColecao && !reduzir();
      animarColecao = false;

      // Indicadores avaliados: os pactuados (atalho no fim) e o ligado ao compromisso aberto (gráfico da folha).
      let indicadores = [];
      try { indicadores = GC.avaliarIndicadores(GC.contextoIndicadores(GC.storeAtual || null)); } catch (e) { indicadores = []; }
      const pactuadas = indicadores.filter((i) => i.metaPactuada && naPasta(i.area));

      const podeCriar = (GC.data.areas || []).some((a) => pode('editar', a.id));
      const modo = GC.resumidoAgora && GC.resumidoAgora() && !vistaEscolhida ? 'eixo' : vista;
      const forma = formaSessao || formaAtual();
      // Eixos: o plano inteiro dá a cor e o eixo de cada compromisso; as placas, com uma pasta, só os eixos dela.
      const eixosPlano = GC.eixosComResumo ? GC.eixosComResumo(todas) : [];
      const eixos = filtro && GC.eixosComResumo ? GC.eixosComResumo(todas, { areas: [filtro] }) : eixosPlano;
      const placas = new Map();
      eixosPlano.forEach((r, k) => placas.set(r.eixo.id, PLACA_EIXO[r.eixo.id] || RODA_PLACAS[k % RODA_PLACAS.length]));
      const placaDe = (id) => placas.get(id) || 'nevoa';
      const eixoDe = new Map();
      eixosPlano.forEach((r) => r.metas.forEach((m) => eixoDe.set(m.id, r)));
      if (eixoFiltro && !eixos.some((r) => r.eixo.id === eixoFiltro)) eixoFiltro = null;
      const podeEixos = !minhas && !!GC.eixosGoverno && (GC.data.areas || []).every((a) => pode('editar', a.id));
      const comPasta = !filtro;
      const previsoes = new Map(metas.map((m) => [m.id, previsao(m)]));

      // Filtros: eixo e situação (placas e placar) e a busca. O placar conta dentro do eixo escolhido.
      const doEixo = metas.filter((m) => !eixoFiltro || (eixoDe.get(m.id) || {}).eixo?.id === eixoFiltro);
      const termo = semAcento(busca.trim());
      const visiveis = doEixo.filter((m) => (!sitFiltro || m.status === sitFiltro) && (!ritmoFiltro || ritmoFiltro.ids.includes(m.id)) && (!termo || semAcento(`${m.titulo} ${area(m.area).nome} ${area(m.area).secretaria.nome}`).includes(termo)));
      const porGravidade = (x, y) => ORDEM_STATUS[x.status] - ORDEM_STATUS[y.status] || (x.prazoMes || '').localeCompare(y.prazoMes || '');

      // Grupos: por eixo (com o feito e o esperado do eixo), por situação ou por prazo (ano a ano).
      let grupos = [];
      if (modo === 'eixo') {
        grupos = eixosPlano.map((r) => {
          const n = (eixos.find((x) => x.eixo.id === r.eixo.id) || {}).daPasta || r;
          return { titulo: r.eixo.nome, extra: `${n.feitoPct}% feito${n.status === 'concluida' ? '' : ` · esperado ${n.esperadoPct}%`}${filtro ? ' nesta secretaria' : ''}`, placa: placaDe(r.eixo.id), lista: visiveis.filter((m) => eixoDe.get(m.id) === r).sort(porGravidade) };
        });
        const semEixo = visiveis.filter((m) => !eixoDe.get(m.id));
        if (semEixo.length) grupos.push({ titulo: GC.EIXO_SEM ? GC.EIXO_SEM.nome : 'Outros compromissos', lista: semEixo.sort(porGravidade) });
      } else if (modo === 'situacao') {
        grupos = ORDEM_GRUPO_SIT.map((s) => ({ titulo: SIT[s].placar, sit: s, lista: visiveis.filter((m) => m.status === s).sort(porGravidade) }));
      } else {
        const ano = +hoje.slice(0, 4);
        const abertas = visiveis.filter((m) => m.status !== 'concluida');
        const anos = [...new Set(abertas.filter((m) => !m.vencida && m.prazoMes).map((m) => +m.prazoMes.slice(0, 4)))].sort((x, y) => x - y);
        grupos = [{ titulo: 'Prazo vencido', sit: 'critico', lista: abertas.filter((m) => m.vencida).sort(porGravidade) }]
          .concat(anos.map((y) => ({ titulo: y === ano ? `Até o fim de ${y}` : `Em ${y}`, lista: abertas.filter((m) => !m.vencida && m.prazoMes && +m.prazoMes.slice(0, 4) === y).sort((p, q) => p.prazoMes.localeCompare(q.prazoMes) || porGravidade(p, q)) })))
          .concat([{ titulo: 'Sem prazo', lista: abertas.filter((m) => !m.vencida && !m.prazoMes) }, { titulo: 'Concluídos', sit: 'concluida', lista: visiveis.filter((m) => m.status === 'concluida') }]);
      }
      grupos = grupos.filter((g) => g.lista.length);

      // A coleção na forma escolhida.
      const c = { eixoDe, placaDe, aberta: escolhida ? escolhida.id : null, prev, animar, comPasta, previsoes };
      const cabGrupo = (g) => `<h3 class="v2-lst-g mg-grupo">${g.placa ? `<span class="mg-grupo-qd mg-p-${g.placa}" aria-hidden="true"></span>` : g.sit ? `<i class="mg-bol s-${g.sit}" aria-hidden="true"></i>` : ''}${esc(g.titulo)}<span class="mono">${g.lista.length}</span>${g.extra ? `<span class="mg-grupo-extra">${esc(g.extra)}</span>` : ''}</h3>`;
      let colecao = '';
      ordem = [];
      if (!visiveis.length) {
        colecao = `<div class="mg-vazio"><b>${metas.length ? 'Nenhum compromisso com esse filtro.' : 'Nenhum compromisso neste recorte.'}</b>${metas.length ? '<p>Tire um filtro do placar, dos eixos ou da busca.</p><button type="button" class="btn-sec" data-mg-limpar>Limpar os filtros</button>' : ''}</div>`;
      } else if (forma === 'tabela') {
        const cols = COLUNAS.filter((x) => (!x.soSemPasta || comPasta) && (!x.soPrev || prev));
        const th = (x) => `<th scope="col" class="${x.cls || ''}"${ord && ord[0] === x.id ? ` aria-sort="${ord[1] > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-mg-ord="${x.id}">${x.nome} ${ic('chevron-down')}</button></th>`;
        let corpo = '';
        const col = ord && cols.find((x) => x.id === ord[0]);
        if (col) {
          const lista = visiveis.slice().sort((p, q) => { const a = col.valor(p, c); const b = col.valor(q, c); return (a < b ? -1 : a > b ? 1 : 0) * ord[1] || porGravidade(p, q); });
          lista.forEach((m) => ordem.push(m.id));
          corpo = lista.map((m) => linhaTabela(m, c, cols)).join('');
        } else {
          corpo = grupos.map((g) => { g.lista.forEach((m) => ordem.push(m.id)); return `<tr class="grupo-linha"><td colspan="${cols.length}">${esc(g.titulo)} <span class="mono">${g.lista.length}</span>${g.extra ? ` · ${esc(g.extra)}` : ''}</td></tr>${g.lista.map((m) => linhaTabela(m, c, cols)).join('')}`; }).join('');
        }
        colecao = `<div class="v2-tbl-caixa"><table class="v2-tbl mg-tbl"><caption class="mg-oculto">Compromissos do plano de governo${ord ? '' : ', agrupados'}. Clique num cabeçalho para ordenar.</caption><thead><tr>${cols.map(th).join('')}</tr></thead><tbody>${corpo}</tbody></table></div>`;
      } else if (forma === 'lista') {
        colecao = `<div class="v2-lst">${grupos.map((g) => { g.lista.forEach((m) => ordem.push(m.id)); return `${cabGrupo(g)}${g.lista.map((m, k) => itemLista(m, k, c)).join('')}`; }).join('')}</div>`;
      } else {
        colecao = grupos.map((g) => { g.lista.forEach((m) => ordem.push(m.id)); return `<section class="mg-grupo-sec">${cabGrupo(g)}<div class="v2-cards">${g.lista.map((m, k) => cartao(m, k, c)).join('')}</div></section>`; }).join('');
      }

      // Placar: cada número filtra (clique de novo para ver todos). Placas: menta, pêssego claro, rosa claro e névoa.
      // A tendência ("+2 no mês") compara só os compromissos com histórico de um mês atrás (situacaoHaUmMes); sem
      // nenhum, ou sem mudança, o placar fica sem ela.
      const indDe = (m) => (m.vinculo && m.vinculo.tipo === 'indicador' ? indicadores.find((i) => i.id === m.vinculo.id) : null);
      const comHistorico = doEixo.map((m) => ({ m, antes: situacaoHaUmMes(m, indDe(m)) })).filter((x) => x.antes);
      const BOM = { em_dia: true, concluida: true };
      const tendencia = (s) => {
        if (!comHistorico.length) return '';
        const d = comHistorico.filter((x) => x.m.status === s).length - comHistorico.filter((x) => x.antes === s).length;
        if (!d) return '';
        const ruim = BOM[s] ? d < 0 : d > 0;
        return `<span class="tend${ruim ? ' ruim' : ''}" title="Comparado com um mês atrás, nos ${plural(comHistorico.length, 'compromisso', 'compromissos')} com histórico">${d > 0 ? '+' : '−'}${Math.abs(d)} no mês</span>`;
      };
      // O texto sem as tags (sem regex: o "<[^>]+>" retrocede com muitos "<").
      const semTags = (h) => { let out = ''; let dentro = false; for (const ch of h) { if (ch === '<') dentro = true; else if (ch === '>' && dentro) dentro = false; else if (!dentro) out += ch; } return out; };
      const placar = ORDEM_PLACAR.map((s) => {
        const n = doEixo.filter((m) => m.status === s).length;
        const t = tendencia(s);
        const tTexto = t ? ` ${semTags(t)}.` : '';
        return `<button type="button" class="v2-pl mg-pl mg-pl-${s}" data-mg-sit="${s}" aria-pressed="${sitFiltro === s}" aria-label="${esc(`${SIT[s].placar}: ${n}, ${SIT[s].texto}.${tTexto} ${sitFiltro === s ? 'Mostrar todos' : 'Mostrar só estes'}`)}">
          <small>${SIT[s].placar}</small><b${primeira ? ` data-contar="${n}"` : ''}>${n}</b>${t}</button>`;
      }).join('');

      // Ao lado: a Maia com os que saem do ritmo (o mesmo sinal do Início) e os próximos prazos.
      let sinais = [];
      try { sinais = GC.geradoresSinal && GC.geradoresSinal.compromisso_ritmo ? GC.geradoresSinal.compromisso_ritmo({ agora: Date.now() }) || [] : []; } catch (e) { sinais = []; }
      const daMeta = (s) => metas.find((m) => m.id === s.alvo) || null;
      sinais = sinais.filter((s) => daMeta(s)).sort((x, y) => (x.horizonteH || 0) - (y.horizonteH || 0));
      const naoChegam = metas.filter((m) => { const p = previsoes.get(m.id); return p && p.chega < 100; }).sort((x, y) => previsoes.get(x.id).chega - previsoes.get(y.id).chega);
      // As ações do balão (protótipo): "Ver os N" filtra a coleção por eles (um só: abre o compromisso) e "Pedir
      // informe" passa uma demanda à pasta do mais perto (podePedirInforme).
      const acoesBalao = (lista, nome) => {
        const m = lista[0];
        const ver = lista.length === 1
          ? `<button type="button" class="mg-btn-maia" data-mg-abrir="${esc(m.id)}">Abrir o compromisso</button>`
          : `<button type="button" class="mg-btn-maia" data-mg-ver-ritmo="${esc(lista.map((x) => x.id).join(','))}" data-mg-ver-nome="${esc(nome)}" aria-pressed="${!!ritmoFiltro}">Ver os ${lista.length}</button>`;
        const pedir = podePedirInforme(m) ? `<button type="button" class="btn-sec" data-mg-pedir-informe="${esc(m.id)}" aria-label="${esc(`Pedir informe à ${area(m.area).nome} sobre “${m.titulo}”`)}">Pedir informe</button>` : '';
        return `<div class="mg-balao-acoes">${ver}${pedir}</div>`;
      };
      let balao = '';
      if (sinais.length) {
        const lista = sinais.map(daMeta);
        const m = lista[0];
        const p = previsoes.get(m.id);
        balao = `<p><b>${sinais.length === 1 ? 'Um compromisso sai do ritmo' : `${sinais.length} compromissos saem do ritmo`}</b> em até 90 dias se nada mudar. O mais perto é <b>${esc(m.titulo)}</b>${p ? `: anda ${umaCasa(p.andaMes)} pontos por mês e precisa de ${umaCasa(p.precisaMes)}` : ''}.</p>
          ${acoesBalao(lista, 'Saem do ritmo em até 90 dias')}`;
      } else if (naoChegam.length) {
        const m = naoChegam[0];
        balao = `<p><b>${naoChegam.length === 1 ? 'Um compromisso não chega' : `${naoChegam.length} compromissos não chegam`} a 100% no prazo</b> no ritmo de hoje. O mais longe é <b>${esc(m.titulo)}</b>: chega a ${previsoes.get(m.id).chega}% em ${esc(prazoTxt(m))}.</p>
          ${acoesBalao(naoChegam, 'Não chegam a 100% no prazo')}`;
      } else if (metas.some((m) => m.status !== 'concluida')) {
        balao = '<p>No ritmo de hoje, <b>todos os compromissos abertos chegam a 100% no prazo</b>.</p>';
      }
      const perguntaMaia = filtro ? `Quais compromissos do plano de governo da ${area(filtro).nome} estão fora do ritmo?` : 'Quais compromissos do plano de governo estão fora do ritmo?';
      // "Vencem em <ano>": os próximos prazos do ano do mais perto (até 4).
      const abertosComPrazo = metas.filter((m) => m.status !== 'concluida' && !m.vencida && m.prazoMes).sort((x, y) => x.prazoMes.localeCompare(y.prazoMes) || porGravidade(x, y));
      const anoProx = abertosComPrazo.length ? abertosComPrazo[0].prazoMes.slice(0, 4) : null;
      const proximos = abertosComPrazo.filter((m) => m.prazoMes.slice(0, 4) === anoProx).slice(0, 4);
      const lado = `<aside class="mg-lado" aria-label="A Maia e os próximos prazos">
        ${balao ? `<div class="balao-maia mg-balao"><span class="maia-orbe" aria-hidden="true">${ic('sparkles')}</span><div>${balao}</div></div>` : ''}
        ${proximos.length ? `<section class="mg-proximos" aria-labelledby="mg-proximos-tit"><div class="mg-proximos-cab"><h3 id="mg-proximos-tit">Vencem em ${anoProx}</h3><span class="mg-proximos-sub">próximos prazos</span></div><div class="mg-proximos-lista">${proximos.map((m) => `<button type="button" class="mg-prox" data-mg-abrir="${esc(m.id)}" aria-pressed="${m.id === c.aberta}"><span class="mg-prox-qd"><i class="mg-bol s-${m.status}"></i></span><span class="mg-prox-txt"><b>${esc(m.titulo)}</b><small>${esc(prazoTxt(m))} · ${m.progressoPct}% · ${SIT[m.status].nome.toLowerCase()}</small></span>${ic('chevron-right')}</button>`).join('')}</div></section>` : ''}
      </aside>`;

      // Atalho para as metas pactuadas: cada uma abre a ficha do indicador (onde ficam o pacto, o ciclo e o caminho).
      const ritmoPacto = (i) => (i.pactoVencido ? 'prazo vencido' : i.ritmo === 'no_ritmo' ? 'no ritmo' : i.ritmo === 'atrasado' ? 'atrasada' : '');
      const atalhoPactuadas = pactuadas.length ? `<aside class="mg-pactuadas">
          <p>${ic('target-arrow')} <b>${pactuadas.length === 1 ? 'Um indicador tem meta pactuada' : `${pactuadas.length} indicadores têm meta pactuada`}</b> com a secretaria. O pacto e o plano de ação ficam na ficha do indicador:</p>
          <ul class="mg-pactuadas-lista">${pactuadas.map((i) => `<li><a href="#/indicadores/${esc(i.id)}">${esc(i.nome)}</a> <small>${esc(area(i.area).nome)} · meta ${esc(fmt(i.metaAtual, i.unidade))}${ritmoPacto(i) ? ` · ${ritmoPacto(i)}` : ''}</small></li>`).join('')}</ul>
        </aside>` : '';

      // Chips de secretaria com o número dos fora do ritmo (só a visão da cidade).
      const foraDa = (id) => todas.filter((m) => (!id || m.area === id) && m.status === 'critico').length;
      const chip = (href, nome, ativo, n) => `<a href="${href}" class="chip-f mg-chip${ativo ? ' ativo' : ''}"${ativo ? ' aria-current="page"' : ''}>${nome}${n ? ` <span class="mg-n-critico" title="${plural(n, 'fora do ritmo', 'fora do ritmo')}"><span class="mg-oculto">, fora do ritmo: </span>${n}</span>` : ''}</a>`;
      const chips = !minhas ? `<nav class="mg-chips" aria-label="Secretaria">
          ${chip('#/metas', 'Todas', !filtro, foraDa(null))}
          ${(GC.data.areas || []).filter((a) => todas.some((m) => m.area === a.id)).map((a) => chip(`#/metas/${esc(a.id)}`, esc(a.nome), filtro === a.id, foraDa(a.id))).join('')}
        </nav>` : '';
      const algumFiltro = sitFiltro || eixoFiltro || ritmoFiltro || termo;
      const segVistas = `<div class="v2-seg p mg-seg-vista" role="group" aria-label="Agrupar os compromissos">${VISTAS.map((v) => `<button type="button" data-mg-vista="${v.id}" aria-pressed="${modo === v.id}">${v.nome}</button>`).join('')}</div>`;
      const barraCol = `<div class="v2-barra-col mg-barra-col">
          <label class="mg-busca">${ic('search')}<span class="mg-oculto">Buscar compromisso ou secretaria</span><input type="search" data-mg-busca value="${esc(busca)}" placeholder="Buscar compromisso ou secretaria"></label>
          <button type="button" class="chip-f mg-chip-prev" data-mg-prev aria-pressed="${prev}">${ic('sparkles')}Mostrar a previsão</button>
          ${ritmoFiltro ? `<button type="button" class="chip-f ativo mg-chip-ritmo" data-mg-ver-ritmo="" aria-label="${esc(`Filtro da Maia: ${ritmoFiltro.nome}. Tirar o filtro`)}">${ic('sparkles')}${esc(ritmoFiltro.nome)} ${ic('x')}</button>` : ''}
          ${algumFiltro ? '<button type="button" class="mg-link" data-mg-limpar>Limpar os filtros</button>' : ''}
          <div class="dir">${segVistas}<div class="v2-como"><span class="rot" id="mg-como-rot">Mostrar como</span>
            <div class="v2-seg p" role="group" aria-labelledby="mg-como-rot">${FORMAS.map((f) => `<button type="button" data-mg-forma="${f.id}" aria-pressed="${forma === f.id}">${ic(f.icone)}<span>${f.nome}</span></button>`).join('')}</div></div></div>
        </div>`;

      // Quando a navegação perde o aberto (filtro que o esconde), ela usa todos.
      if (escolhida && !ordem.includes(escolhida.id)) ordem = metas.slice().sort(porGravidade).map((m) => m.id);
      const ind = escolhida && escolhida.vinculo && escolhida.vinculo.tipo === 'indicador' ? indicadores.find((i) => i.id === escolhida.vinculo.id) : null;

      // Redesenhar não pode perder a rolagem da folha, um formulário aberto nela nem o foco da busca.
      const fichaAntes = el.querySelector('[data-mg-ficha]');
      const fundoAntes = el.querySelector('.mg-folha-fundo');
      const corpoAntes = el.querySelector('.mg-ficha-corpo');
      const mesmaFicha = fichaAntes && escolhida && fichaAntes.dataset.mgFicha === escolhida.id;
      const rolagemFicha = mesmaFicha && corpoAntes ? corpoAntes.scrollTop : 0;
      const formsAbertos = mesmaFicha ? [...fichaAntes.querySelectorAll('form[data-mg-tipo]:not([hidden])')].map((f) => f.dataset.mgTipo) : [];
      const buscaFoco = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-mg-busca]') ? document.activeElement.selectionStart : null;
      const rolagemTela = el.scrollTop;
      const eixoR = escolhida ? eixoDe.get(escolhida.id) : null;
      const ficha = escolhida ? folhaMeta(escolhida, { pode, ind, pos: ordem.indexOf(escolhida.id), total: ordem.length, eixo: eixoR ? eixoR.eixo : null, placa: eixoR ? placaDe(eixoR.eixo.id) : 'nevoa', verba: eixoR ? eixoR.dinheiro : null, vis: !!fichaAntes && !fichaAntes.classList.contains('mg-saindo'), contar: !mesmaFicha }) : '';
      const anos = (() => { const i = GC.INICIO_MANDATO_GOVERNO || '2025-01'; const a = +i.slice(0, 4); return { de: a, ate: a + 3, passados: Math.max(0, Math.min(48, Math.floor(idxHoje() - idxMes(i)))) }; })();

      el.innerHTML = `<div class="mg-tela">
        ${GC.abasPlano('metas')}
        <header class="sec-topo mg-topo">
          <div><h2>Plano de governo${filtro ? ` <span class="mg-topo-pasta">· ${esc(area(filtro).secretaria.nome)}</span>` : ''}</h2>
            <p class="mg-sub">${anos.de} a ${anos.ate} · ${plural(metas.length, 'compromisso', 'compromissos')} · ${anos.passados} meses passados de 48</p></div>
          <span class="mg-topo-acoes">
            <button type="button" class="btn-sec btn-maia-tela" data-maia="${esc(perguntaMaia)}"><i class="ti ti-sparkles" aria-hidden="true"></i> Perguntar à Maia</button>
            ${podeCriar ? `<button type="button" class="btn-sec" data-mg-form="criar">${ic('plus')} Novo compromisso</button>` : ''}
            <button type="button" class="btn-circ mg-circ" data-mg="csv" aria-label="Baixar os compromissos em CSV">${ic('download')}</button>
            ${!minhas ? `<a class="btn-primario btn-seta" href="#/relatorios/plano/${esc(filtro || '-')}/30">Relatório do plano<span class="seta" aria-hidden="true">${ic('arrow-up-right')}</span></a>` : ''}
          </span>
        </header>
        <div data-mg-caixa="topo">
          ${podeCriar ? `<form class="cb-form mg-form-nova" data-mg-tipo="criar" hidden>
            <p class="cb-form-tit">Novo compromisso do plano de governo</p>
            <div class="pc-linha mg-linha-3"><label class="cb-campo">Secretaria<select name="area">${(GC.data.areas || []).filter((a) => pode('editar', a.id)).map((a) => `<option value="${esc(a.id)}"${a.id === filtro ? ' selected' : ''}>${esc(a.nome)}</option>`).join('')}</select></label>
            <label class="cb-campo">Compromisso<input type="text" name="titulo" maxlength="140" placeholder="Ex.: Iluminar todas as quadras esportivas"></label>
            <label class="cb-campo">Prazo<input type="month" name="prazoMes" value="${esc(somarMes(hoje, 12))}"></label></div>
            ${camposVinculo()}
            ${rodape('Criar compromisso')}</form>` : ''}
        </div>
        ${rascEixos && podeEixos ? editorEixos(rascEixos, { mudado: GC.eixosGoverno.mudado(), metas: todas }) : placasEixos(eixos, { podeEditar: podeEixos && !filtro, pasta: filtro ? area(filtro) : null, eixoFiltro, placaDe, animar: primeira && !reduzir() })}
        <div class="v2-placar mg-placar" role="group" aria-label="Filtrar pela situação">${placar}</div>
        <div class="mg-linha">
          <div class="mg-principal">
            ${chips}
            ${barraCol}
            <div class="mg-colecao${animar ? ' v2-vista' : ' mg-sem-entrada'}" aria-live="polite">${colecao}</div>
            ${removidas.length && removidas.some((m) => pode('editar', m.area)) ? `<details class="mg-removidas"><summary>Compromissos removidos (${removidas.length})</summary><ul>${removidas.map((m) => `<li>${esc(m.titulo)} <small>${esc(area(m.area).nome)}</small> <button type="button" class="btn-sec" data-mg="restaurar" data-mg-id="${esc(m.id)}">Restaurar</button></li>`).join('')}</ul></details>` : ''}
            ${atalhoPactuadas}
          </div>
          ${lado}
        </div>
      </div>${ficha}`;
      aberta = escolhida ? escolhida.id : null;
      primeira = false;

      // Campos do vínculo: mostra só os do tipo escolhido.
      el.querySelectorAll('[data-mg-vinculo]').forEach(atualizarVinculo);
      el.scrollTop = rolagemTela;
      const folha = el.querySelector('[data-mg-ficha]');
      if (folha) {
        formsAbertos.forEach((t) => { const f = folha.querySelector(`form[data-mg-tipo="${t}"]`); if (f) f.hidden = false; });
        const corpo = folha.querySelector('.mg-ficha-corpo');
        if (corpo && rolagemFicha) corpo.scrollTop = rolagemFicha;
        if (!folha.classList.contains('vis')) {
          // Acabou de abrir: entra pela direita (a classe vem depois de um quadro, para a transição correr).
          const fundo = el.querySelector('.mg-folha-fundo');
          void folha.offsetWidth;
          folha.classList.add('vis');
          if (fundo) fundo.classList.add('vis');
        }
      } else if (fichaAntes && !fichaAntes.classList.contains('mg-saindo')) {
        // Fechou: a folha de antes sai pela direita e some.
        fichaAntes.classList.add('mg-saindo');
        fichaAntes.inert = true;
        el.append(...[fundoAntes, fichaAntes].filter(Boolean));
        void fichaAntes.offsetWidth;
        fichaAntes.classList.remove('vis');
        if (fundoAntes) fundoAntes.classList.remove('vis');
        setTimeout(() => { fichaAntes.remove(); if (fundoAntes) fundoAntes.remove(); }, reduzir() ? 0 : 560);
      }
      if (buscaFoco != null) {
        const b = el.querySelector('[data-mg-busca]');
        if (b) { b.focus({ preventScroll: true }); try { b.setSelectionRange(buscaFoco, buscaFoco); } catch (e) { /* campo sem seleção */ } }
      }
      // Os anéis dos eixos fecham na primeira vez; as barras crescem quando a coleção muda.
      requestAnimationFrame(() => setTimeout(() => {
        el.querySelectorAll('.mg-anel .pg[data-pg]').forEach((x) => { x.style.strokeDasharray = `${x.dataset.pg} 999`; });
        if (animar) el.querySelectorAll('.mg-colecao .mg-prog > i[data-w]').forEach((x) => { x.style.width = `${x.dataset.w}%`; });
      }, 60));
    }
    // Abre o editor com os eixos de agora.
    const rascunhoDeAgora = () => GC.eixosGoverno.lista().map((e) => ({ id: e.id, nome: e.nome, objetivo: e.objetivo || '', icone: e.icone, areas: e.areas.slice(), metas: (e.metas || []).slice() }));
    function focarEditor(sel) { const x = el.querySelector(sel); if (x) x.focus(); }
    function agirEixos(acao, dados) {
      const r = aoAgir(acao, dados) || { ok: false };
      if (!r.ok) {
        const erro = el.querySelector('.mg-eixos-editor .cb-erro');
        const texto = r.motivo === 'nome_repetido' && r.nome ? `Dois eixos se chamam “${r.nome}”.` : GC.ERROS_EIXOS[r.motivo] || 'Não deu certo. Tente de novo.';
        if (erro) erro.textContent = texto; else window.alert(texto);
        return;
      }
      rascEixos = null;
      desenhar();
      focarEditor('[data-mg-ed="abrir"]');
    }
    // Os campos do editor mudam o rascunho na hora (sem redesenhar, para o cursor não sair do lugar).
    el.addEventListener('input', (e) => {
      const campo = e.target.closest('[data-ed]');
      if (!campo || !rascEixos) return;
      const erro = el.querySelector('.mg-eixos-editor .cb-erro');
      if (erro) erro.textContent = '';
      const i = Number(campo.closest('[data-i]').dataset.i);
      rascEixos[i][campo.dataset.ed] = campo.value;
      if (campo.dataset.ed === 'nome') el.querySelectorAll(`[data-ed-area] option[value="${i}"], [data-ed-meta] option[value="${i}"]`).forEach((o) => { o.textContent = rascEixos[i].nome || `Eixo ${i + 1}`; });
    });
    el.addEventListener('change', (e) => {
      if (!rascEixos) return;
      const selMeta = e.target.closest('[data-ed-meta]');
      if (selMeta) {
        // Compromisso avulso: sai de onde estava e entra no eixo escolhido ('' = o padrão da secretaria).
        const id = selMeta.dataset.edMeta;
        rascEixos.forEach((x) => { x.metas = (x.metas || []).filter((y) => y !== id); });
        if (selMeta.value !== '') rascEixos[Number(selMeta.value)].metas.push(id);
        return;
      }
      const sel = e.target.closest('[data-ed-area]');
      if (!sel) return;
      const a = sel.dataset.edArea;
      rascEixos.forEach((x) => { x.areas = x.areas.filter((y) => y !== a); });
      if (sel.value !== '') rascEixos[Number(sel.value)].areas.push(a);
      // O padrão da pasta mudou: o avulso que caiu no novo padrão volta a seguir a secretaria, e a lista se refaz.
      const k = sel.value === '' ? -1 : Number(sel.value);
      if (k >= 0) {
        const daPasta = new Set((GC.metasGoverno ? GC.metasGoverno.lista() : []).filter((m) => m.area === a).map((m) => m.id));
        rascEixos[k].metas = (rascEixos[k].metas || []).filter((y) => !daPasta.has(y));
      }
      desenhar();
      focarEditor(`[data-ed-area="${CSS.escape(a)}"]`);
    });
    function atualizarVinculo(fs) {
      const tipo = fs.querySelector('[data-mg-tipo-vinculo]').value;
      fs.dataset.mgVinculo = tipo;
      fs.querySelectorAll('.mg-so').forEach((x) => { x.hidden = x.dataset.so !== tipo; });
    }
    function navegar(passo) {
      const k = ordem.indexOf(aberta);
      const j = k + passo;
      if (k < 0 || j < 0 || j >= ordem.length) return;
      irPara(ordem[j]);
    }

    el.addEventListener('change', (e) => {
      const sel = e.target.closest('[data-mg-tipo-vinculo]');
      if (sel) atualizarVinculo(sel.closest('[data-mg-vinculo]'));
    });
    // Com a ficha aberta: Esc fecha só ela. O Esc geral do painel (js/app.js) escuta na captura do document e voltaria ao
    // mapa; por isso este escuta na captura da janela, que vem antes, e só quando o foco está nesta tela (com a Maia
    // ou uma confirmação por cima, o Esc é delas).
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !aberta || el.hidden || document.querySelector('.cf-fundo, dialog[open]')) return;
      const foco = document.activeElement;
      if (foco && foco !== document.body && !el.contains(foco)) return;
      e.stopPropagation();
      e.preventDefault();
      irPara(null);
    }, true);
    // ← → trocam de compromisso (na folha ou num item da coleção, fora dos campos). Tab não sai da folha aberta.
    el.addEventListener('keydown', (e) => {
      const folha = e.target.closest('[data-mg-ficha]');
      if (e.key === 'Tab' && folha) {
        const focaveis = [...folha.querySelectorAll('button:not([disabled]), a[href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
        if (!focaveis.length) return;
        const [prim, ult] = [focaveis[0], focaveis[focaveis.length - 1]];
        if (e.shiftKey && (e.target === prim || e.target === folha)) { e.preventDefault(); ult.focus(); } else if (!e.shiftKey && e.target === ult) { e.preventDefault(); prim.focus(); }
        return;
      }
      if (!aberta || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest('input, textarea, select') || !e.target.closest('[data-mg-ficha], .mg-colecao [data-mg-abrir]')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); navegar(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); navegar(-1); }
    });
    // A busca filtra enquanto digita (o redesenho devolve o foco e o cursor ao campo).
    el.addEventListener('input', (e) => {
      const campo = e.target.closest('[data-mg-busca]');
      if (!campo) return;
      busca = campo.value;
      animarColecao = true;
      desenhar();
    });
    // Depois de redesenhar, o foco volta ao botão do mesmo controle.
    const refocar = (sel) => { const x = el.querySelector(sel); if (x) x.focus({ preventScroll: true }); };

    el.addEventListener('click', (e) => {
      const filtroSit = e.target.closest('[data-mg-sit]');
      if (filtroSit) {
        const s = filtroSit.dataset.mgSit || null;
        sitFiltro = sitFiltro === s ? null : s;
        animarColecao = true;
        desenhar();
        refocar(`[data-mg-sit="${s || ''}"]`);
        return;
      }
      const botaoVista = e.target.closest('[data-mg-vista]');
      if (botaoVista) {
        vista = botaoVista.dataset.mgVista;
        vistaEscolhida = true;
        ord = null;
        try { localStorage.setItem('vd-mg-vista', vista); } catch (err) { /* sem armazenamento */ }
        animarColecao = true;
        desenhar();
        refocar(`[data-mg-vista="${vista}"]`);
        return;
      }
      const botaoForma = e.target.closest('[data-mg-forma]');
      if (botaoForma) {
        formaSessao = botaoForma.dataset.mgForma;
        try { if (GC.guardarForma) GC.guardarForma('metas', formaSessao); } catch (err) { /* sem usuário: vale só nesta visita */ }
        animarColecao = true;
        desenhar();
        refocar(`[data-mg-forma="${formaSessao}"]`);
        return;
      }
      if (e.target.closest('[data-mg-prev]')) {
        prev = !prev;
        try { localStorage.setItem('vd-mg-prev', prev ? '1' : '0'); } catch (err) { /* sem armazenamento */ }
        desenhar();
        refocar('[data-mg-prev]');
        return;
      }
      const botaoOrd = e.target.closest('[data-mg-ord]');
      if (botaoOrd) {
        const col = botaoOrd.dataset.mgOrd;
        ord = ord && ord[0] === col ? [col, -ord[1]] : [col, 1];
        desenhar();
        refocar(`[data-mg-ord="${col}"]`);
        return;
      }
      const verRitmo = e.target.closest('[data-mg-ver-ritmo]');
      if (verRitmo) {
        // "Ver os N" da Maia liga o filtro (de novo: desliga); o chip na barra também desliga.
        const ids = verRitmo.dataset.mgVerRitmo ? verRitmo.dataset.mgVerRitmo.split(',') : [];
        ritmoFiltro = ids.length && !ritmoFiltro ? { ids, nome: verRitmo.dataset.mgVerNome || 'Pela Maia' } : null;
        if (ritmoFiltro) sitFiltro = null;
        animarColecao = true;
        desenhar();
        refocar(ritmoFiltro ? '.mg-chip-ritmo' : el.querySelector('.mg-balao [data-mg-ver-ritmo]') ? '.mg-balao [data-mg-ver-ritmo]' : '[data-mg-busca]');
        return;
      }
      const botaoPedir = e.target.closest('[data-mg-pedir-informe]');
      if (botaoPedir) {
        const m = GC.metasGoverno && GC.metasGoverno.lista().find((x) => x.id === botaoPedir.dataset.mgPedirInforme);
        if (m) pedirInforme(m, () => { if (botaoPedir.isConnected) botaoPedir.focus({ preventScroll: true }); });
        return;
      }
      if (e.target.closest('[data-mg-limpar]')) {
        sitFiltro = null; eixoFiltro = null; ritmoFiltro = null; busca = '';
        animarColecao = true;
        desenhar();
        refocar('[data-mg-busca]');
        return;
      }
      const placaEixo = e.target.closest('[data-mg-eixo]');
      if (placaEixo) {
        const id = placaEixo.dataset.mgEixo;
        eixoFiltro = eixoFiltro === id ? null : id;
        animarColecao = true;
        desenhar();
        refocar(`[data-mg-eixo="${CSS.escape(id)}"]`);
        return;
      }
      const ed = e.target.closest('[data-mg-ed]');
      if (ed) {
        const qual = ed.dataset.mgEd;
        if (qual === 'abrir') { rascEixos = rascunhoDeAgora(); desenhar(); focarEditor('.mg-eixos-editor [data-ed="nome"]'); return; }
        if (qual === 'cancelar') { rascEixos = null; desenhar(); focarEditor('[data-mg-ed="abrir"]'); return; }
        if (qual === 'novo') {
          // Pelo cabeçalho dos eixos, abre o editor já com o eixo novo; dentro do editor, só acrescenta.
          if (!rascEixos) rascEixos = rascunhoDeAgora();
          if (rascEixos.length >= GC.LIMITES_EIXO.eixos) return;
          rascEixos.push({ id: null, nome: '', objetivo: '', icone: 'target-arrow', areas: [], metas: [] });
          desenhar();
          const novo = el.querySelector(`.mg-ed-eixo[data-i="${rascEixos.length - 1}"]`);
          if (novo) novo.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          focarEditor(`.mg-ed-eixo[data-i="${rascEixos.length - 1}"] [data-ed="nome"]`);
          return;
        }
        if (qual === 'retirar') {
          rascEixos.splice(Number(ed.dataset.i), 1);
          desenhar();
          focarEditor('.mg-eixos-editor [data-ed="nome"]');
          return;
        }
        if (qual === 'fabrica') {
          const pedir = GC.confirmar
            ? GC.confirmar({ titulo: 'Voltar aos eixos de fábrica?', texto: 'Os quatro eixos do plano voltam, com as secretarias de antes. Os eixos criados aqui saem.', sim: 'Voltar aos de fábrica', perigo: true })
            : Promise.resolve(window.confirm('Voltar aos eixos de fábrica?'));
          pedir.then((ok) => { if (ok) agirEixos('eixos_restaurar', {}); });
        }
        return;
      }
      const cartao = e.target.closest('[data-mg-abrir]') || (e.target.closest('a, button, input, select, label') ? null : e.target.closest('[data-mg-linha]'));
      if (cartao) { const id = cartao.dataset.mgAbrir || cartao.dataset.mgLinha; irPara(id === aberta ? null : id); return; }
      if (e.target.closest('[data-mg-fechar-ficha]')) { irPara(null); return; }
      const nav = e.target.closest('[data-mg-nav]');
      if (nav) { navegar(Number(nav.dataset.mgNav)); return; }
      const alvo = e.target.closest('[data-mg], [data-mg-form], [data-mg-fechar]');
      if (!alvo || !el.contains(alvo)) return;
      if (alvo.matches('[data-mg-form]')) {
        const dono = alvo.matches('[data-mg-form="criar"]') ? el.querySelector('[data-mg-caixa="topo"]') : alvo.closest('[data-mg-caixa]');
        if (!dono) return;
        let aberto = null;
        dono.querySelectorAll('form.cb-form[data-mg-tipo]').forEach((f) => {
          f.hidden = f.dataset.mgTipo !== alvo.dataset.mgForm || !f.hidden;
          if (!f.hidden) aberto = f;
        });
        if (aberto) {
          aberto.scrollIntoView({ block: 'nearest', behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          const campo = aberto.querySelector('input, select');
          if (campo) campo.focus({ preventScroll: true });
        }
        return;
      }
      if (alvo.matches('[data-mg-fechar]')) { alvo.closest('.cb-form').hidden = true; return; }
      const acao = alvo.dataset.mg;
      if (acao === 'csv') {
        const filtro = rota.area || (ctx.areas && ctx.areas.length === 1 ? ctx.areas[0] : null);
        const lista = GC.metasGoverno.lista({ area: filtro });
        if (GC.baixarArquivo) GC.baixarArquivo(GC.csvMetasGoverno(lista), `compromissos-plano-de-governo${filtro ? `-${filtro}` : ''}.csv`, 'text/csv;charset=utf-8');
        return;
      }
      const agir = () => {
        const r = aoAgir(acao, { id: alvo.dataset.mgId }) || { ok: false };
        if (!r.ok) window.alert(GC.ERROS_META_GOVERNO[r.motivo] || 'Não deu certo. Tente de novo.');
        else if (acao === 'remover' && alvo.dataset.mgId === aberta) irPara(null);
      };
      if (acao !== 'remover') { agir(); return; }
      // A janela diz qual compromisso sai (o nome, não "este").
      const tituloRemover = (mid) => {
        const m = GC.metasGoverno && GC.metasGoverno.buscar ? GC.metasGoverno.buscar(mid) : null;
        return m && m.titulo ? `Remover o compromisso “${m.titulo}”?` : 'Remover este compromisso?';
      };
      const texto = 'O compromisso sai do plano de governo e das telas. Um compromisso do plano original pode ser restaurado depois.';
      const pedir = GC.confirmar
        ? GC.confirmar({ titulo: tituloRemover(alvo.dataset.mgId), texto, sim: 'Remover compromisso', perigo: true })
        : Promise.resolve(window.confirm(texto));
      pedir.then((ok) => { if (ok) agir(); });
    });
    el.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-mg-tipo]');
      if (!form) return;
      e.preventDefault();
      if (form.dataset.mgTipo === 'eixos') {
        if (!form.reportValidity()) return; // o erro aparece na linha do campo (js/formularios.js)
        // Retirar um eixo que existe pede confirmação, com o nome dele; o resto salva direto (com "Desfazer").
        const ficam = rascEixos.map((x) => x.id).filter(Boolean);
        const saem = GC.eixosGoverno.lista().filter((x) => !ficam.includes(x.id));
        const salvar = () => agirEixos('eixos', { eixos: rascEixos.map((x) => Object.assign({}, x, { areas: x.areas.slice(), metas: (x.metas || []).slice() })) });
        if (!saem.length) { salvar(); return; }
        const nomes = saem.map((x) => `“${x.nome}”`).join(', ');
        const pedir = GC.confirmar
          ? GC.confirmar({ titulo: saem.length === 1 ? `Retirar o eixo ${nomes}?` : `Retirar os eixos ${nomes}?`, texto: 'Os compromissos dele voltam ao eixo padrão da secretaria; sem padrão, vão para “Outros compromissos”. Os compromissos não mudam.', sim: saem.length === 1 ? 'Retirar eixo' : 'Retirar eixos', perigo: true })
          : Promise.resolve(window.confirm('Retirar eixo?'));
        pedir.then((ok) => { if (ok) salvar(); });
        return;
      }
      const f = new FormData(form);
      const tipo = form.dataset.mgTipo;
      let dados;
      if (tipo === 'informar') dados = { id: form.dataset.mgId, progressoPct: f.get('progressoPct'), nota: f.get('nota') };
      else if (tipo === 'editar') dados = { id: form.dataset.mgId, titulo: f.get('titulo'), prazoMes: f.get('prazoMes'), vinculo: lerVinculo(form, form.dataset.mgArea) };
      else dados = { area: f.get('area'), titulo: f.get('titulo'), prazoMes: f.get('prazoMes'), vinculo: lerVinculo(form, f.get('area')) };
      const r = aoAgir(tipo, dados) || { ok: false };
      const erro = form.querySelector('.cb-erro');
      if (!r.ok) { if (erro) erro.textContent = GC.ERROS_META_GOVERNO[r.motivo] || 'Não deu certo. Tente de novo.'; return; }
      // Meta nova: a ficha dela abre (o registro já avisou a tela, que redesenhou).
      if (tipo === 'criar' && r.meta) irPara(r.meta.id); else desenhar();
    });

    return {
      mostrar(r, c = {}) {
        const antes = aberta;
        if (r && (r.area || null) !== (rota.area || null)) animarColecao = true;
        rota = r || rota;
        ctx = Object.assign({ areas: null }, c);
        desenhar();
        // Ficha que acabou de abrir (ou trocou): o foco vai para ela, sem pular a página.
        if (aberta && aberta !== antes) {
          const f = el.querySelector('[data-mg-ficha]');
          if (f) f.focus({ preventScroll: true });
          const cartao = el.querySelector(`[data-mg-abrir="${CSS.escape(aberta)}"]`);
          if (cartao && cartao.scrollIntoView) cartao.scrollIntoView({ block: 'nearest' });
        } else if (!aberta && antes) {
          const cartao = el.querySelector(`[data-mg-abrir="${CSS.escape(antes)}"]`);
          if (cartao) cartao.focus({ preventScroll: true });
        }
      },
      atualizar() { if (!el.hidden) desenhar(); },
      fichaAberta: () => !!aberta,
    };
  };
})(window.GC = window.GC || {});
