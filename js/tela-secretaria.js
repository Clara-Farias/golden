(function (GC) {
  // Página de uma secretaria (identidade v2): cabeçalho com titular, situação e orçamento; os indicadores em placas
  // pastel; 12 meses com meta e projeção (sólido = o que aconteceu, hachura violeta = a projeção da Maia) e o marco de
  // uma ação; compromissos do plano com a marca do esperado; unidades e alertas da pasta; equipes; metas e reunião.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome, cls) => (GC.icone ? GC.icone(nome, cls) : '');
  const STATUS_META = { concluida: ['feito', 'Concluído'], em_dia: ['ok', 'No ritmo'], atencao: ['atencao', 'Atenção'], critico: ['critico', 'Fora do ritmo'] };
  const SITUACAO = { ok: ['ok', 'Normal'], atencao: ['atencao', 'Atenção'], critica: ['critico', 'Crítica'] };
  const pilula = ([c, t]) => `<span class="v2-sit ${c}"><i></i>${t}</span>`;
  const sitSecretaria = (st) => (GC.htmlSituacaoSecretaria ? GC.htmlSituacaoSecretaria(st) : '');
  const bairro = (id) => GC.data.bairros.find((b) => b.id === id) || { nome: '' };
  const PERGUNTA = {
    defesa_civil: 'Onde mais alaga este mês?',
    infraestrutura: 'Quais bairros têm mais falta de energia?',
    saude: 'Como está a lotação das UBS?',
    seguranca: 'Como evoluiu a criminalidade?',
    mobilidade: 'Onde está o trânsito mais crítico?',
    educacao: 'Como está a frequência nas escolas?',
    limpeza: 'Onde a coleta de lixo está atrasada?',
  };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  // Os meses da projeção vêm depois do último mês da série (nunca escritos à mão: a série anda com o relógio).
  function mesesDaProjecao(meses, n) {
    const ult = MESES.indexOf(String(meses[meses.length - 1] || '').replace(/[^a-z]/g, '').slice(0, 3));
    return Array.from({ length: n }, (_, i) => `${ult < 0 ? `+${i + 1}` : MESES[(ult + 1 + i) % 12]}*`);
  }
  const ALERTAS_VISIVEIS = 5;
  const CORES_PLACA = ['ceu', 'lavanda', 'menta', 'nevoa'];

  function valor(n, unidade) {
    if (unidade === 'min') return `${n} min`;
    if (unidade === '%') return `${n}%`;
    return n.toLocaleString('pt-BR');
  }

  // Cores do gráfico pelos tokens da marca (seguem o tema e a personalização).
  function cor(nome, reserva) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
    return v || reserva;
  }
  // Hachura (o "previsto" da v2) como padrão do canvas.
  function hachura(c) {
    const t = document.createElement('canvas');
    t.width = 8; t.height = 8;
    const x = t.getContext('2d');
    x.strokeStyle = c; x.globalAlpha = 0.35; x.lineWidth = 2;
    x.beginPath(); x.moveTo(-2, 10); x.lineTo(10, -2); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(6, 10); x.lineTo(10, 6); x.stroke();
    return x.createPattern(t, 'repeat');
  }

  // Linha vertical do marco de uma ação (ex.: "lembretes ativados").
  const pluginMarco = {
    id: 'marco',
    afterDatasetsDraw(chart, _args, opcoes) {
      if (!opcoes || opcoes.indice === undefined) return;
      const { ctx, chartArea } = chart;
      const x = chart.scales.x.getPixelForValue(opcoes.indice);
      ctx.save();
      ctx.strokeStyle = cor('--apagado', '#8a8f9c');
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = cor('--suave', '#5b6170');
      ctx.font = `11px ${cor('--fonte-texto', '"Plus Jakarta Sans", system-ui, sans-serif')}`;
      ctx.textAlign = x > chartArea.left + chartArea.width / 2 ? 'right' : 'left';
      ctx.fillText(`▼ ${opcoes.texto}`, x + (ctx.textAlign === 'left' ? 4 : -4), chartArea.top + 10);
      ctx.restore();
    },
  };

  // equipesHtml(area): quadro "Equipes agora" (js/operacao-ui.js); sem ele, a seção não aparece.
  // extrasHtml(area): metas da pasta e reunião de resultados (js/pactos-ui.js); aoExtras(el): liga os cliques uma vez.
  // Educação: abas próprias (js/tela-educacao.js) abaixo do cabeçalho; a "Visão geral" é esta página de sempre.
  // aoIrAba(área, aba) muda a rota; aoVerEscola(id) abre a escola no mapa; contextoEducacao() dá as ocorrências da store.
  GC.criarTelaSecretaria = function (el, { aoAbrirAlerta, aoPerguntar, aoGerarRelatorio, aoVerIndicadores, equipesHtml, extrasHtml, aoExtras, aoIrAba, aoVerEscola, contextoEducacao, aoMudar }) {
    let grafico = null;
    let areaAtual = null;
    let abaAtual = null;
    let todosAlertas = false; // "Mostrar todos" vale até trocar de secretaria
    const abasEdu = GC.criarAbasEducacao ? GC.criarAbasEducacao({
      aoIrAba: (aba) => aoIrAba && aoIrAba('educacao', aba), aoAbrirAlerta, aoPerguntar, aoVerEscola, contexto: contextoEducacao, aoMudar,
    }) : null;
    const comAbas = (p) => !!abasEdu && p.area === 'educacao';

    function cabecalho(p) {
      const titular = GC.titularDaPasta ? GC.titularDaPasta(p.area, p.titular) : p.titular;
      return `
        <header class="sec-topo sec-pg-topo">
          <div>
            <h2><span class="v2-qd sec-pg-ic" aria-hidden="true">${p.secretaria.emoji}</span> ${esc(p.secretaria.nome)} ${sitSecretaria(p.status)}</h2>
            <p class="sec-pg-linha">${titular ? `<span>Titular: <b>${esc(titular)}</b></span>` : ''}
              <span class="sec-pg-orc">Orçamento 2026: <b>R$ ${p.orcamento.dotacaoMi.toLocaleString('pt-BR')} mi</b>
                <span class="v2-prog" aria-hidden="true"><i style="width:${p.orcamento.executadoPct}%"></i></span> ${p.orcamento.executadoPct}% executado</span>
              <span class="mono">base atualizada há ${p.base.atualizadoHaMin} min</span></p>
          </div>
          <span class="sec-acoes">${aoVerIndicadores ? `<button type="button" class="btn-sec sec-indicadores-btn">${ic('ruler-measure')} Indicadores da pasta</button>` : ''}<button type="button" class="btn-sec sec-perguntar">${ic('@maia')} Perguntar</button><button type="button" class="btn-primario btn-seta sec-relatorio">Gerar relatório<span class="seta" aria-hidden="true">${ic('arrow-up-right')}</span></button></span>
        </header>`;
    }

    // Indicadores em placas pastel; o que piorou vira pêssego (a mesma regra da tela de orçamento).
    function indicadores(p) {
      return `<div class="sec-indicadores sec-placas">${p.indicadores.map((i, k) => `
        <div class="placa ${i.bom ? CORES_PLACA[k % CORES_PLACA.length] : 'pessego'} sec-placa"><small>${esc(i.rotulo)}</small><b>${esc(i.valor)}</b><span class="${i.bom ? 'melhor' : 'pior'}">${i.bom ? '' : '<span class="sr-only">Pede atenção: </span>'}${esc(i.variacao)}</span></div>`).join('')}</div>`;
    }

    // Sem Chart.js (sem internet): a mesma informação em texto.
    function listaSerie(p) {
      const s = p.serie;
      const proj = mesesDaProjecao(p.meses, s.projecao.length);
      return `<ul class="grafico-texto">${s.meses.map((v, i) => `<li>${p.meses[i]}: ${valor(v, s.unidade)}${s.marco && s.marco.mes === i ? ` · ${esc(s.marco.texto)}` : ''}</li>`).join('')}
        <li>projeção da Maia: ${s.projecao.map((v, i) => `${proj[i]} ${valor(v, s.unidade)}`).join(', ')}</li><li>meta: ${valor(s.meta, s.unidade)}</li></ul>`;
    }

    function desenharGrafico(p) {
      const caixa = el.querySelector('.sec-grafico');
      if (grafico) { grafico.destroy(); grafico = null; }
      if (typeof Chart === 'undefined') { caixa.innerHTML = listaSerie(p); return; }
      const s = p.serie;
      const n = s.meses.length;
      const rotulos = [...p.meses, ...mesesDaProjecao(p.meses, s.projecao.length)];
      const nulos = (k) => Array(k).fill(null);
      const tinta = cor('--texto', '#14161c');
      const ia = cor('--ia', '#7050f5');
      const ok = cor('--positivo', '#15803d');
      const grade = cor('--linha', cor('--borda', '#e6e8ee'));
      const suave = cor('--suave', '#5b6170');
      caixa.innerHTML = '<canvas></canvas>';
      grafico = new Chart(caixa.querySelector('canvas'), {
        type: 'line',
        data: {
          labels: rotulos,
          datasets: [
            { label: s.rotulo, data: [...s.meses, ...nulos(s.projecao.length)], borderColor: tinta, backgroundColor: tinta, borderWidth: 2, tension: 0.3, pointRadius: 2.5 },
            { label: 'projeção da Maia', data: [...nulos(n - 1), s.meses[n - 1], ...s.projecao], borderColor: ia, backgroundColor: hachura(ia), borderDash: [5, 4], borderWidth: 2, tension: 0.3, pointRadius: 2.5, pointBackgroundColor: ia, fill: 'origin' },
            { label: `meta ${valor(s.meta, s.unidade)}`, data: rotulos.map(() => s.meta), borderColor: ok, borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0 },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, color: suave, font: { size: 12 } } },
            tooltip: { callbacks: { label: (c) => (c.raw === null ? '' : `${c.dataset.label}: ${valor(c.raw, s.unidade)}`) } },
            marco: s.marco ? { indice: s.marco.mes, texto: s.marco.texto } : {},
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: suave } },
            y: { grid: { color: grade }, border: { display: false }, ticks: { color: suave, callback: (v) => valor(v, s.unidade) } },
          },
        },
        plugins: [pluginMarco],
      });
    }

    // Compromissos: a barra do progresso com a marca do esperado (a mesma do plano de governo).
    function metas(p) {
      return `<ul class="sec-pg-metas">${p.metas.map((m) => {
        const esp = m.esperadoPct != null && m.status !== 'concluida' ? Math.round(m.esperadoPct) : null;
        return `<li>
          <div class="sec-pg-meta-topo"><span>${esc(m.titulo)}</span>${pilula(STATUS_META[m.status] || STATUS_META.em_dia)}</div>
          <span class="v2-prog"><i style="width:${m.progressoPct}%"></i>${esp != null ? `<span class="esp" style="left:${esp}%" title="Esperado hoje: ${esp}%"></span>` : ''}</span>
          <small>${m.progressoPct}%${esp != null ? ` · esperado ${esp}%` : ''} · prazo ${esc(m.prazo)}</small>
        </li>`;
      }).join('')}</ul>`;
    }

    function unidades(p) {
      const cols = p.unidades[0].metricas.map((m) => `<th>${esc(m.rotulo)}</th>`).join('');
      return `<div class="sec-pg-tabela"><table class="sec-tabela v2-tbl"><thead><tr><th>Unidade</th><th>Bairro</th>${cols}<th>Situação</th></tr></thead><tbody>${p.unidades.map((u) => `
        <tr class="${u.situacao !== 'ok' ? `pede pede-${u.situacao === 'critica' ? 'critico' : 'atencao'}` : ''}"><td class="t"><b>${esc(u.nome)}</b></td><td>${esc(bairro(u.bairroId).nome)}</td>${u.metricas.map((m) => `<td>${esc(m.valor)}</td>`).join('')}
        <td>${pilula(SITUACAO[u.situacao] || SITUACAO.ok)}</td></tr>`).join('')}</tbody></table></div>`;
    }

    function alertas(p) {
      if (!p.alertas.length) return GC.htmlCalmo('Nenhum alerta ativo nesta pasta.');
      const lista = todosAlertas ? p.alertas : p.alertas.slice(0, ALERTAS_VISIVEIS);
      const resto = p.alertas.length - lista.length;
      return `<ul class="sec-alertas">${lista.map((o) => {
        const m = GC.motivosAtencao(o)[0];
        return `<li><button type="button" data-alerta="${o.id}"><span class="v2-urg ${o.severidade}" title="Urgência ${esc(GC.nomeUrgencia ? GC.nomeUrgencia(o.severidade) : '')}"><i></i></span>
          <span class="sec-alerta-txt">${m ? `<span class="motivo m-${m.tipo}">${esc(m.texto)}</span>` : ''}<b>${esc(o.titulo)}</b><small>${esc(bairro(o.bairroId).nome)} · ${esc(GC.situacao(o))}</small></span></button></li>`;
      }).join('')}</ul>
      ${resto > 0 ? `<button type="button" class="link-mais sec-alertas-mais" aria-expanded="false">Mostrar mais ${resto}</button>` : ''}
      ${todosAlertas && p.alertas.length > ALERTAS_VISIVEIS ? '<button type="button" class="link-mais sec-alertas-menos" aria-expanded="true">Mostrar menos</button>' : ''}`;
    }

    const equipes = (p) => (equipesHtml ? equipesHtml(p.area) : '');

    function ligarTopo(p) {
      el.querySelector('.sec-perguntar').onclick = () => aoPerguntar(PERGUNTA[p.area]);
      el.querySelector('.sec-relatorio').onclick = () => aoGerarRelatorio(p.area);
      const ind = el.querySelector('.sec-indicadores-btn');
      if (ind) ind.onclick = () => aoVerIndicadores(p.area);
    }
    function ligar(p) {
      ligarTopo(p);
      el.querySelectorAll('.sec-alertas-wrap [data-alerta]').forEach((b) => { b.onclick = () => aoAbrirAlerta(b.dataset.alerta); });
      const mais = el.querySelector('.sec-alertas-mais');
      if (mais) mais.onclick = () => { todosAlertas = true; redesenharAlertas(p); const b = el.querySelector('.sec-alertas-menos'); if (b) b.focus(); };
      const menos = el.querySelector('.sec-alertas-menos');
      if (menos) menos.onclick = () => { todosAlertas = false; redesenharAlertas(p); const b = el.querySelector('.sec-alertas-mais'); if (b) b.focus(); };
    }
    function redesenharAlertas(p) {
      el.querySelector('.sec-alertas-wrap').innerHTML = alertas(p);
      ligar(p);
    }

    function mostrar(p, rota) {
      if (!p) return;
      if (p.area !== areaAtual) todosAlertas = false;
      areaAtual = p.area;
      const aba = comAbas(p) ? GC.normalizarAbaEducacao(rota && rota.aba) : null;
      abaAtual = aba;
      el.classList.toggle('sec-com-abas', !!aba);
      if (aba && aba !== 'visao') {
        if (grafico) { grafico.destroy(); grafico = null; }
        el.innerHTML = `${cabecalho(p)}${abasEdu.barra(aba)}${abasEdu.html(aba)}`;
        abasEdu.ligar(el);
        ligarTopo(p);
        if (rota && rota.escola && abasEdu.abrirFicha) abasEdu.abrirFicha(rota.escola);
        return;
      }
      el.innerHTML = `
        ${cabecalho(p)}
        ${aba ? abasEdu.barra(aba) : ''}
        <div class="sec-ind-wrap">${indicadores(p)}</div>
        <div class="sec-grade">
          <section class="painel-card sec-evolucao"><h3>${esc(p.serie.rotulo)} <small>12 meses e a projeção da Maia</small></h3><div class="sec-grafico"></div></section>
          <section class="painel-card sec-compromissos"><h3>Compromissos do plano de governo</h3>${metas(p)}</section>
        </div>
        <div class="sec-grade">
          <section class="painel-card sec-unidades"><h3>Unidades</h3>${unidades(p)}</section>
          <section class="painel-card sec-alertas-card"><h3>Alertas da pasta <small class="sec-alertas-n">${p.alertas.length}</small></h3><div class="sec-alertas-wrap">${alertas(p)}</div></section>
        </div>
        ${equipes(p) ? `<section class="painel-card sec-equipes"><h3>Equipes agora</h3><div class="sec-equipes-wrap">${equipes(p)}</div></section>` : ''}
        <div class="sec-extras">${extrasHtml ? extrasHtml(p.area) : ''}</div>`;
      if (aoExtras) aoExtras(el);
      if (aba) abasEdu.ligar(el);
      desenharGrafico(p);
      ligar(p);
    }

    // A cidade anda: status, indicadores e alertas mudam; o gráfico (12 meses) não.
    function atualizar(p, rota) {
      if (!p) return;
      const aba = comAbas(p) ? GC.normalizarAbaEducacao(rota && rota.aba) : null;
      if (p.area !== areaAtual || aba !== abaAtual) return mostrar(p, rota);
      if (aba && aba !== 'visao') {
        el.querySelector('.sec-topo').outerHTML = cabecalho(p);
        ligarTopo(p);
        abasEdu.atualizar(el);
        if (rota && rota.escola && abasEdu.abrirFicha) abasEdu.abrirFicha(rota.escola);
        return;
      }
      el.querySelector('.sec-topo').outerHTML = cabecalho(p);
      el.querySelector('.sec-ind-wrap').innerHTML = indicadores(p);
      el.querySelector('.sec-alertas-wrap').innerHTML = alertas(p);
      el.querySelector('.sec-alertas-n').textContent = p.alertas.length;
      const eq = el.querySelector('.sec-equipes-wrap');
      if (eq) eq.innerHTML = equipes(p);
      // Metas e reunião: não redesenha com um formulário aberto ou com as notas sendo escritas.
      const ex = el.querySelector('.sec-extras');
      const ativo = document.activeElement;
      const escrevendo = ex && (ex.querySelector('.cb-form:not([hidden])') || (ativo && ex.contains(ativo) && /^(TEXTAREA|INPUT|SELECT)$/.test(ativo.tagName)));
      if (ex && extrasHtml && !escrevendo) ex.innerHTML = extrasHtml(p.area);
      ligar(p);
    }

    return { mostrar, atualizar };
  };
})(window.GC = window.GC || {});
