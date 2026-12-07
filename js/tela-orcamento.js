(function (GC) {
  // Tela "Orçamento" (#/orcamento[/<área>][/programa:<id>][/remanejamentos]).
  // O ano em quatro números (previsto, empenhado, liquidado, pago) com o esperado até o mês e a projeção até dezembro,
  // os limites legais (piso da Educação e da Saúde e despesa com pessoal na LRF), a execução por secretaria (com as
  // outras unidades na visão da cidade), a pasta aberta com os programas e os contratos que cada um paga, e a
  // arrecadação. Remanejamentos (fase 2): a secretaria pede, outro gestor da cidade confere, o prefeito decide
  // (registro em js/orcamento-registro.js, ações em js/financas-acoes.js).
  // O motor é js/data-orcamento.js (GC.orcamento: o mesmo da página da secretaria, dos relatórios e do widget); aqui é
  // só o desenho. Classes orc- (css/orcamento.css; o pino da camada por bairro é css/dominios/orcamento.css).
  // Spec: docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome, cls) => GC.icone(nome, cls);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const num = (n, c = 1) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: c });
  const mi = (n) => `R$ ${num(n, n < 10 ? 2 : 1)} mi`;
  const pp = (n) => `${num(Math.abs(n))} ${Math.abs(n) < 2 ? 'ponto' : 'pontos'}`;
  const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nomeSecretaria = (id) => (((GC.data.areas || []).find((a) => a.id === id) || {}).secretaria || { nome: id }).nome;
  // Situação em bolinha + palavra (.v2-sit de css/colecoes.css): ok, atencao, critico, andando, feito.
  const SIT = {
    cumpre: ['ok', 'Cumpre'], apertado: ['atencao', 'Cumpre, mas apertado'], nao_cumpre: ['critico', 'Não cumpre'],
    alerta: ['atencao', 'Acima do limite de alerta'], prudencial: ['critico', 'Acima do limite prudencial'],
  };
  const sit = (cls, rot) => `<span class="v2-sit ${cls}"><i aria-hidden="true"></i>${esc(rot)}</span>`;

  // Uma barra por linha (identidade v2): liquidado sólido (o executado), empenhado mais claro, a projeção até dezembro
  // em hachura e a marca do esperado até o mês. O pago fica em número, embaixo.
  // Palavra técnica com a explicação do glossário ("Explicar os termos", js/glossario.js).
  const T = (id, t) => (GC.termo ? GC.termo(id, t) : t);
  const cap = (v) => Math.max(0, Math.min(100, v));
  const barras = (x, esperado) => `<span class="orc-barras" role="img" aria-label="Liquidado ${num(x.liquidadoPct)}%, empenhado ${num(x.empenhadoPct)}%, projeção até dezembro ${num(x.fimDoAnoPct)}%, pago ${num(x.pagoPct)}%; esperado até agora ${esperado}%">
      <i class="emp" style="--v:${cap(x.empenhadoPct)}%"></i><i class="proj" style="--de:${cap(x.liquidadoPct)}%;--v:${cap(Math.max(0, x.fimDoAnoPct - x.liquidadoPct))}%"></i><i class="liq" style="--v:${cap(x.liquidadoPct)}%"></i><em style="--m:${esperado}%"></em>
    </span><small class="orc-barras-nota">empenhado ${num(x.empenhadoPct)}% · pago ${num(x.pagoPct)}%</small>`;
  const legenda = () => `<p class="orc-legenda"><span><i class="liq"></i>liquidado (o executado)</span><span><i class="emp"></i>empenhado</span><span><i class="proj"></i>projeção até dezembro</span><span><i class="esp"></i>esperado até o mês</span></p>`;

  // Cartão de um limite legal: aplicado, projeção, a linha do mínimo (ou do máximo) e a frase direta.
  function cartaoLimite(l, ateMes) {
    const [cls, rot] = SIT[l.situacao];
    const teto = l.id === 'pessoal';
    const escala = teto ? 60 : Math.max(30, Math.ceil(l.projetadoPct / 5) * 5 + 5);
    const pos = (v) => `${Math.min(100, (v / escala) * 100)}%`;
    const frase = teto
      ? `${num(l.aplicadoPct)}% da receita corrente líquida nos últimos 12 meses. ${l.aplicadoPct >= l.alertaPct ? `Passou do alerta (${num(l.alertaPct)}%)` : `Abaixo do alerta (${num(l.alertaPct)}%)`}; ${l.prudencialPct - l.aplicadoPct > 0 ? `faltam ${pp(l.prudencialPct - l.aplicadoPct)} para o prudencial (${num(l.prudencialPct)}%), que trava contratações e reajustes.` : 'acima do prudencial: contratações e reajustes travados.'}`
      : `Projeção de ${num(l.projetadoPct)}%, ${pp(l.projetadoPct - l.minimoPct)} ${l.projetadoPct >= l.minimoPct ? 'acima' : 'abaixo'} do mínimo de ${l.minimoPct}%. Aplicado até ${ateMes}: ${num(l.aplicadoPct)}%.`;
    return `<article class="rel-cartao orc-limite">
        <header><h4>${esc(l.nome)}</h4>${sit(cls, rot)}</header>
        <b class="orc-limite-num">${num(teto ? l.aplicadoPct : l.projetadoPct)}%<small>${teto ? 'agora' : 'projeção do ano'}</small></b>
        <div class="orc-regua" role="img" aria-label="${esc(frase)}">
          <i class="aplicado" style="--v:${pos(l.aplicadoPct)}"></i>
          ${teto ? '' : `<i class="projetado" style="--v:${pos(l.projetadoPct)}"></i>`}
          ${teto ? `<em class="alerta" style="--m:${pos(l.alertaPct)}" title="Alerta ${num(l.alertaPct)}%"></em><em class="prudencial" style="--m:${pos(l.prudencialPct)}" title="Prudencial ${num(l.prudencialPct)}%"></em><em class="limite" style="--m:${pos(l.maximoPct)}" title="Máximo ${l.maximoPct}%"></em>`
    : `<em class="limite" style="--m:${pos(l.minimoPct)}" title="Mínimo ${l.minimoPct}%"></em>`}
        </div>
        <p>${esc(frase)}</p>
        <small class="orc-lei">${esc(l.lei)} · base: ${esc(l.base)}</small>
      </article>`;
  }

  // Recursos de fora do tesouro (melhorias de 23/11, fase 1): GC.orcamento.recursos, o mesmo da Maia e das regras.
  const SIT_RECURSO = { risco_devolucao: ['critico', 'Risco de devolução'], atencao: ['atencao', 'Atenção'], em_dia: ['ok', 'Em dia'], concluido: ['feito', 'Concluído'] };
  const dataBr = (iso) => iso.split('-').reverse().join('/');
  function blocoRecursos(opcoes, fonte) {
    if (!GC.orcamento.resumoRecursos) return '';
    const rr = GC.orcamento.resumoRecursos(opcoes);
    if (!rr.total) return '';
    const F = GC.orcamento.FONTES_RECURSO;
    const lista = fonte ? rr.lista.filter((r) => r.fonte === fonte) : rr.lista;
    const conta = (id) => rr.lista.filter((r) => r.fonte === id).length;
    const chips = `<span class="v2-seg p orc-seg" role="group" aria-label="Fonte do recurso">${[['', 'Todas', rr.total], ...Object.keys(F).filter(conta).map((id) => [id, F[id].curto, conta(id)])]
      .map(([id, rot, n]) => `<button type="button" data-orc-fonte="${id}" aria-pressed="${(fonte || '') === id}">${esc(rot)} <small>${n}</small></button>`).join('')}</span>`;
    const linha = (r) => {
      const [cls, rot] = SIT_RECURSO[r.situacao];
      return `<tr class="${r.situacao === 'risco_devolucao' ? 'atrasada' : ''}">
          <th scope="row">${esc(r.nome)}<small class="orc-rec-orgao">${ic(F[r.fonte].icone)} ${esc(F[r.fonte].curto)} · ${esc(r.orgao)}</small>
            ${r.meta ? `<a class="orc-link orc-rec-meta" href="#/metas/${esc(r.area)}">${ic('target-arrow')} ${esc(r.meta)}</a>` : ''}</th>
          <td class="num" data-rot="Valor">${mi(r.valorMi)}<small>recebido ${r.recebidoPct}%</small></td>
          <td data-rot="Execução"><span class="orc-rec-barra" role="img" aria-label="${r.executadoPct}% executado"><i style="--v:${r.executadoPct}%"></i></span><small>${r.executadoPct}% executado · saldo ${mi(r.saldoMi)}</small></td>
          <td data-rot="Prazo para gastar">${dataBr(r.prazoExecucao)}<small>${r.diasParaPrazo >= 0 ? `em ${plural(r.diasParaPrazo, 'dia', 'dias')}` : `há ${plural(-r.diasParaPrazo, 'dia', 'dias')}`} · contas até ${dataBr(r.prazoContas)}</small></td>
          <td data-rot="Situação">${sit(cls, rot)}${r.situacao === 'risco_devolucao' ? `<button type="button" class="btn-sec btn-maia-tela orc-rec-oficio" data-maia="${esc(`Escreva o ofício pedindo a prorrogação do recurso ${r.nome}`)}"><i class="ti ti-sparkles" aria-hidden="true"></i> Ofício com a Maia</button>` : ''}</td>
        </tr>`;
    };
    return `<section class="rel-cartao orc-sec orc-recursos" id="orc-recursos" aria-labelledby="orc-rec-titulo">
        <div class="orc-rems-topo">
          <h3 id="orc-rec-titulo">Recursos de fora do tesouro <small>${mi(rr.valorMi)} em transferências, emendas e convênios, ${mi(rr.executadoMi)} executados${rr.emRiscoMi ? ` · <b class="orc-ruim">${mi(rr.emRiscoMi)} podem voltar</b>` : ''}</small></h3>
          ${chips}
        </div>
        <div class="v2-tbl-caixa orc-tabela-rolagem"><table class="v2-tbl orc-tabela orc-rec-tabela">
          <thead><tr><th scope="col">Recurso</th><th scope="col" class="num">Valor</th><th scope="col">Execução</th><th scope="col">Prazo para gastar</th><th scope="col">Situação</th></tr></thead>
          <tbody>${lista.map(linha).join('')}</tbody>
        </table></div>
        <p class="orc-legenda">O saldo que não for executado até o prazo volta a quem mandou. Cada recurso é uma parte da dotação do programa que paga (não soma a ela) e não entra na base dos pisos da Saúde e da Educação. Risco de devolução: faltam ${GC.orcamento.LIMITES_RECURSO.riscoDias} dias ou menos e menos de ${GC.orcamento.LIMITES_RECURSO.riscoExecPct}% executado.</p>
      </section>`;
  }

  // Exercícios anteriores (DEA, spec docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md):
  // GC.orcamento.dea, a mesma conta do sinal da Maia. Em cima, o que pode virar dívida até 31/12 (contratos sem
  // cobertura e ordens com custo sem empenho); embaixo, os processos do ano, que abrem na folha (rota dea:<id>).
  const mesAnoBr = (comp) => `${comp.slice(5, 7)}/${comp.slice(0, 4)}`;
  const SIT_DEA = (p) => [GC.STATUS_DEA[p.status].sit, GC.STATUS_DEA[p.status].nome];
  const nomePastaDea = (a) => (a === 'administracao' ? 'Administração' : nomeSecretaria(a));
  const apuracao = (p) => (GC.MOTIVOS_DEA[p.motivo] && GC.MOTIVOS_DEA[p.motivo].pedeApuracao && !['negado', 'cancelado'].includes(p.status) ? '<small class="orc-tag ruim">pede apuração</small>' : '');
  // x: { pode(acao, alvo) (GC.podeNaDEA), areaAbrir (a pasta da tela, ou null na cidade), aviso ({ ok, texto } na lista) }.
  function blocoDea(dd, porPasta, x = {}) {
    const pd = x.pode || (() => false);
    const podeAbrir = pd('abrir', { area: x.areaAbrir || 'administracao' });
    if (!dd || (!dd.processos.length && !dd.risco.riscoMi && !podeAbrir)) return '';
    const ano = GC.relogio ? GC.relogio.hoje.slice(0, 4) : '';
    const risco = dd.risco;
    const itemContrato = (c) => `<li class="orc-dea-item">
        <span class="orc-dea-ic" aria-hidden="true">${ic(c.tipo === 'obra' ? 'crane' : 'file-certificate')}</span>
        <div><a class="orc-link" href="#/contratos/${encodeURIComponent(c.id)}">${esc(c.objeto)}</a>
          <p>${esc(c.riscoDea.frase)}</p>
          <small>${esc(c.empresa)}${porPasta ? ` · ${esc(nomePastaDea(c.area || 'administracao'))}` : ''}</small></div>
        <b class="orc-dea-valor">${mi(c.riscoDea.valorMi)}</b>
      </li>`;
    const itemOrdem = (o) => `<li class="orc-dea-item">
        <span class="orc-dea-ic" aria-hidden="true">${ic('clipboard-list')}</span>
        <div><a class="orc-link" href="#/demandas/${encodeURIComponent(o.ref.id)}">${esc(o.texto)}</a>
          <p>Ordem de ${esc(o.ordemDeNome || 'quem passou a demanda')} em ${quando(o.ordemEm)}, ${o.situacao === 'feita' ? 'já feita' : 'em execução'} e sem empenho. Paga por ${esc(o.programaNome)}.${o.semOrcamento ? ' <small class="orc-tag ruim">sem orçamento</small>' : ''}</p>
          ${porPasta ? `<small>${esc(o.areaNome)}</small>` : ''}</div>
        <span class="orc-dea-fim"><b class="orc-dea-valor">${mi(o.valorMi)}</b>${pd('custo', { area: o.area }) ? `<button type="button" class="btn-sec orc-dea-emp" data-orc-ordem-emp="${esc(o.ref.id)}">${ic('coin')} Marcar como empenhada</button>` : ''}</span>
      </li>`;
    const linha = (p) => {
      const [cls, rot] = SIT_DEA(p);
      return `<tr data-orc-linha-dea="${esc(p.id)}">
          <th scope="row"><button type="button" class="orc-link orc-prog-abrir" data-orc-dea="${esc(p.id)}">${esc(p.credor)}</button>
            <small class="orc-dea-motivo">${esc(GC.MOTIVOS_DEA[p.motivo].nome)}</small>${apuracao(p)}</th>
          <td data-rot="Competência">${mesAnoBr(p.competencia)}</td>
          ${porPasta ? `<td data-rot="Secretaria">${esc(nomePastaDea(p.area))}</td>` : ''}
          <td class="num" data-rot="Valor">${mi(p.valorReconhecidoMi != null ? p.valorReconhecidoMi : p.valorMi)}</td>
          <td data-rot="Situação">${sit(cls, rot)}</td>
        </tr>`;
    };
    const ordem = { pendente: 0, devolvido: 1, conferido: 2, reconhecido: 3, empenhado: 4, negado: 5, cancelado: 6 };
    const processos = dd.processos.slice().sort((a, b) => (ordem[a.status] - ordem[b.status]) || (b.abertoEm - a.abertoEm));
    const motivos = dd.porMotivo.map((m) => `<span><b>${mi(m.mi)}</b> ${esc(GC.MOTIVOS_DEA[m.id].curto.toLowerCase())}</span>`).join('');
    const partes = [risco.contratos.length ? plural(risco.contratos.length, 'contrato sem cobertura', 'contratos sem cobertura') : '', risco.ordens.length ? plural(risco.ordens.length, 'ordem sem empenho', 'ordens sem empenho') : ''].filter(Boolean).join(' e ');
    return `<section class="rel-cartao orc-sec orc-dea" id="orc-dea" aria-labelledby="orc-dea-titulo">
        <div class="orc-rems-topo">
          <h3 id="orc-dea-titulo">Exercícios anteriores <small>${dd.totalMi ? `${mi(dd.totalMi)} de anos que já fecharam, pagos com o orçamento de ${ano} (${num(dd.pctDaDotacao)}% da dotação)` : `nenhuma dívida de anos anteriores pesa no orçamento de ${ano}`}${dd.abertos.length ? ` · ${plural(dd.abertos.length, 'processo aberto', 'processos abertos')}` : ''}</small></h3>
          ${podeAbrir ? `<button type="button" class="btn-sec principal" data-orc-dea-novo>${ic('receipt')} Abrir processo</button>` : ''}
        </div>
        ${x.aviso ? `<p class="orc-msg ${x.aviso.ok ? 'ok' : 'erro'}" role="status" tabindex="-1">${esc(x.aviso.texto)}</p>` : ''}
        ${risco.riscoMi ? `<div class="orc-dea-risco">
          <div class="balao-maia orc-dea-maia"><span class="maia-orbe" aria-hidden="true">${ic('@maia')}</span>
            <p><b>${mi(risco.riscoMi)} podem virar dívida do ano que vem</b> se ninguém agir até 31/12: ${partes}.</p></div>
          <ul class="orc-dea-lista">${risco.contratos.map(itemContrato).join('')}${risco.ordens.map(itemOrdem).join('')}</ul>
        </div>` : ''}
        ${processos.length ? `<h4 class="orc-sub">Processos do ano</h4>
        <div class="v2-tbl-caixa orc-tabela-rolagem"><table class="v2-tbl orc-tabela orc-dea-tabela">
          <thead><tr><th scope="col">Credor e motivo</th><th scope="col">Competência</th>${porPasta ? '<th scope="col">Secretaria</th>' : ''}<th scope="col" class="num">Valor</th><th scope="col">Situação</th></tr></thead>
          <tbody>${processos.map(linha).join('')}</tbody>
        </table></div>` : ''}
        ${motivos ? `<p class="orc-dea-motivos">${motivos}</p>` : ''}
        <p class="orc-legenda">Despesa de exercícios anteriores é a conta de um ano que já fechou, paga com o orçamento de agora depois que a Prefeitura reconhece a dívida. Ela sai do disponível do programa que paga. Serviço feito sem contrato ou por ordem sem orçamento pede apuração. Dívida com mais de ${GC.PRESCRICAO_DEA_ANOS} anos prescreve.</p>
      </section>`;
  }

  // Folha de um processo de DEA: o valor, a situação, os dados, os documentos, o parecer e a linha do tempo.
  // x: { pode(acao, p) (GC.podeNaDEA), acao ('conferir' | 'devolver' | 'negar' | 'reconhecer' com o formulário aberto),
  // aviso ({ ok, texto }) }.
  function corpoDea(p, x = {}) {
    const pd = x.pode || (() => false);
    const [cls, rot] = SIT_DEA(p);
    const ct = p.contratoId && GC.contratos ? GC.contratos.buscar(p.contratoId) : null;
    const prog = GC.orcamento.programa(p.programa) || (GC.orcamento.execucao().areas.find((a) => a.id === p.programa) || null);
    const linha = (r, valor, extra = '') => `<li><span>${r}</span><b>${valor}</b>${extra ? `<small>${extra}</small>` : ''}</li>`;
    const us = (GC.data && GC.data.usuarios) || [];
    const quemMandou = p.origem && p.origem.tipo === 'ordem' ? (us.find((u) => u.id === p.origem.ordemDe) || { nome: 'o gabinete' }).nome : null;
    const podeDoc = (k) => pd(k === 'atesto' ? 'atestar' : 'documento', p);
    const doc = (k) => { const d = p.documentos[k]; return `<li><span>${esc(GC.DOCUMENTOS_DEA[k])}${d.feito && d.quem ? `<small> · ${esc(d.quem)}</small>` : ''}</span>${d.feito ? sit('ok', 'Junto') : podeDoc(k) ? `<button type="button" class="btn-sec orc-dea-doc" data-orc-dea-doc="${k}">${ic(k === 'atesto' ? 'circle-check' : 'paperclip')} ${k === 'atesto' ? 'Atestar' : 'Marcar como junto'}</button>` : sit('atencao', 'Falta')}</li>`; };
    const eu = GC.usuarioAtual ? (GC.usuarioAtual() || {}).id : null;
    const aberto = ['pendente', 'devolvido', 'conferido'].includes(p.status);
    const bt = (acao, rotulo, icone, principal) => (pd(acao, p) ? `<button type="button" class="btn-sec${principal ? ' principal' : ''}" data-orc-dea-acao="${acao}">${ic(icone)} ${rotulo}</button>` : '');
    const botoes = [bt('reenviar', 'Mandar de novo', 'send', true), bt('conferir', 'Dar parecer', 'clipboard-check', true), bt('reconhecer', 'Reconhecer a dívida', 'gavel', true),
      bt('empenhar', 'Marcar como empenhado', 'coin', true), bt('devolver', p.status === 'conferido' ? 'Devolver para corrigir' : 'Devolver à secretaria', 'arrow-back-up'), bt('negar', 'Negar', 'ban'), bt('cancelar', 'Cancelar o processo', 'x')].filter(Boolean);
    // Por que a pessoa não vê o botão que esperava (quatro olhos e a ordem).
    const porque = !aberto ? '' : eu && p.origem && p.origem.ordemDe === eu && ['pendente', 'conferido'].includes(p.status)
      ? 'Você deu a ordem que gerou esta despesa: o parecer e o reconhecimento ficam com outras pessoas.'
      : p.status === 'pendente' && p.abertoPor && p.abertoPor.id === eu ? 'O parecer é do controle interno: quem abriu o processo não confere.'
        : p.status === 'conferido' && p.parecer && p.parecer.quem === eu ? 'O reconhecimento é do ordenador da pasta: quem deu o parecer não reconhece.' : '';
    const form = x.acao && pd(x.acao, p) ? formDea(p, x.acao) : '';
    const recado = x.aviso ? `<p class="orc-msg ${x.aviso.ok ? 'ok' : 'erro'}" role="status" tabindex="-1">${esc(x.aviso.texto)}</p>` : '';
    const valor = p.valorReconhecidoMi != null ? p.valorReconhecidoMi : p.valorMi;
    return `<div class="orc-folha-num"><b>${mi(valor)}</b><span>${p.valorReconhecidoMi != null && p.valorReconhecidoMi < p.valorMi ? `reconhecidos de ${mi(p.valorMi)} pedidos` : `devidos a ${esc(p.credor)}`}</span></div>
        <p class="orc-folha-nota">${sit(cls, rot)}${apuracao(p)}</p>
        ${recado}
        ${form || (botoes.length ? `<div class="orc-rm-acoes orc-dea-acoes">${botoes.join('')}</div>` : '')}
        ${porque ? `<p class="orc-folha-nota">${ic('info-circle')} ${esc(porque)}</p>` : ''}
        ${p.devolucao && p.status === 'devolvido' ? `<section class="orc-folha-bloco"><h4>O que falta</h4><p class="orc-folha-nota">${esc(p.devolucao.nota)} · ${esc(p.devolucao.quemNome)}, ${quando(p.devolucao.em)}</p></section>` : ''}
        ${p.descricao ? `<p class="orc-rm-motivo">${esc(p.descricao)}</p>` : ''}
        <ul class="orc-folha-dados">
          ${linha('Competência', mesAnoBr(p.competencia), 'o mês em que o serviço foi feito')}
          ${linha('Motivo', esc(GC.MOTIVOS_DEA[p.motivo].curto), esc(GC.MOTIVOS_DEA[p.motivo].nome))}
          ${linha('Paga por', esc(prog ? prog.nome : p.programa), prog && prog.disponivelMi != null ? `${mi(prog.disponivelMi)} disponíveis` : '')}
          ${linha('Secretaria', esc(nomePastaDea(p.area)))}
        </ul>
        ${ct ? `<section class="orc-folha-bloco"><h4>Contrato</h4><ul class="orc-folha-lista"><li><a class="orc-link" href="#/contratos/${encodeURIComponent(ct.id)}">${ic('file-certificate')} ${esc(ct.numero)} · ${esc(ct.objeto)}</a></li></ul></section>` : ''}
        ${quemMandou ? `<section class="orc-folha-bloco"><h4>Ordem que gerou a despesa</h4><p class="orc-folha-nota">Mandada por ${esc(quemMandou)}${p.origem.ordemEm ? ` em ${quando(p.origem.ordemEm)}` : ''}. Quem deu a ordem não confere nem reconhece esta dívida.</p></section>` : ''}
        <section class="orc-folha-bloco"><h4>Documentos</h4><ul class="orc-folha-lista orc-dea-docs">${Object.keys(GC.DOCUMENTOS_DEA).map(doc).join('')}</ul></section>
        ${p.parecer ? `<section class="orc-folha-bloco"><h4>Parecer do controle interno</h4><p class="orc-folha-nota">${p.parecer.sentido === 'favoravel' ? 'Favorável' : 'Contrário'}, de ${esc(p.parecer.quemNome)} em ${quando(p.parecer.em)}: ${esc(p.parecer.nota)}</p></section>` : ''}
        ${p.justificativa ? `<section class="orc-folha-bloco"><h4>Por que foi negado</h4><p class="orc-folha-nota">${esc(p.justificativa)}</p></section>` : ''}
        <section class="orc-folha-bloco"><h4>Linha do tempo</h4><ul class="orc-folha-lista orc-dea-hist">${p.historico.slice().reverse().map((h) => `<li><span>${esc(h.texto)}</span><small>${quando(h.t)}${h.quem ? ` · ${esc(h.quem)}` : ''}</small></li>`).join('')}</ul></section>`;
  }

  // Formulário do passo (parecer, devolver, negar, reconhecer), aberto dentro da folha do processo.
  function formDea(p, acao) {
    const fechar = '<button type="button" class="btn-sec" data-orc-dea-fechar-acao>Voltar</button>';
    if (acao === 'conferir') {
      return `<form class="orc-form" data-orc-form="dea-conferir" data-orc-id="${esc(p.id)}">
          <fieldset><legend>Parecer do controle interno</legend>
            <label><input type="radio" name="parecer" value="favoravel" required> Favorável</label>
            <label><input type="radio" name="parecer" value="contrario"> Contrário</label>
          </fieldset>
          <label class="orc-form-largo">Por quê <textarea name="nota" rows="2" maxlength="400" required placeholder="O que pesou no parecer"></textarea></label>
          <p class="orc-legenda">Favorável pede os três documentos. Com o parecer, o processo vai ao ordenador da pasta, que reconhece ou não a dívida.</p>
          <span class="orc-form-acoes"><button type="submit" class="btn-sec principal">Enviar o parecer</button>${fechar}</span>
        </form>`;
    }
    if (acao === 'reconhecer') {
      const prog = GC.orcamento.programa(p.programa) || GC.orcamento.execucao().areas.find((a) => a.id === p.programa);
      return `<form class="orc-form" data-orc-form="dea-reconhecer" data-orc-id="${esc(p.id)}">
          <h4>Reconhecer a dívida</h4>
          <label>Valor reconhecido (R$ mi) <input type="number" name="valorMi" min="0.01" step="0.01" max="${p.valorMi}" value="${p.valorMi}" inputmode="decimal" required></label>
          <label class="orc-form-largo">Observação <span class="tf-opcional">opcional</span><textarea name="nota" rows="2" maxlength="400"></textarea></label>
          <p class="orc-legenda">O valor sai agora do disponível de ${esc(prog ? prog.nome : p.programa)}${prog ? ` (${mi(prog.disponivelMi)})` : ''}. Sem disponível, peça remanejamento antes.</p>
          <span class="orc-form-acoes"><button type="submit" class="btn-sec principal">Reconhecer</button>${fechar}</span>
        </form>`;
    }
    const negar = acao === 'negar';
    return `<form class="orc-form" data-orc-form="dea-${acao}" data-orc-id="${esc(p.id)}">
        <label class="orc-form-largo">${negar ? 'Por que a despesa é negada' : 'O que falta para seguir'} <textarea name="nota" rows="2" maxlength="400" required placeholder="${negar ? 'Ex.: o serviço não foi prestado' : 'Ex.: falta a nota fiscal de dezembro'}"></textarea></label>
        <p class="orc-legenda">${negar ? 'Negado, o processo se encerra. A secretaria precisa abrir outro para pedir de novo.' : 'O processo volta à secretaria, que corrige e manda de novo.'}</p>
        <span class="orc-form-acoes"><button type="submit" class="btn-sec principal">${negar ? 'Negar a despesa' : 'Devolver'}</button>${fechar}</span>
      </form>`;
  }

  // Abrir processo (a secretaria, ou o gestor geral em qualquer pasta): credor, competência, valor, programa, contrato,
  // motivo e o que aconteceu. r: o rascunho (sobrevive à troca de secretaria). areas: as que a pessoa pode abrir.
  function formNovoDea(r, areas) {
    const area = r.area && areas.some((a) => a.id === r.area) ? r.area : areas[0].id;
    const ex = GC.orcamento.execucao();
    const progs = ex.programas.filter((x) => x.area === area);
    const unidade = !progs.length ? ex.areas.find((a) => a.id === area) : null;
    const opcoesProg = (progs.length ? progs : unidade ? [unidade] : []).map((x) => `<option value="${esc(x.id)}"${r.programa === x.id ? ' selected' : ''}>${esc(x.nome)} · ${mi(x.disponivelMi)} disponíveis</option>`).join('');
    const contratos = GC.contratos ? GC.contratos.lista({ area: area === 'administracao' ? '-' : area }) : [];
    const hoje = GC.relogio ? GC.relogio.hoje : '2026-11-05';
    const maxMes = `${+hoje.slice(0, 4) - 1}-12`;
    const minMes = `${+hoje.slice(0, 4) - GC.PRESCRICAO_DEA_ANOS}${hoje.slice(4, 7)}`;
    return `<form class="orc-form orc-form-dea-novo" data-orc-form="dea-abrir">
        ${areas.length > 1 ? `<label>Secretaria <select name="area">${areas.map((a) => `<option value="${esc(a.id)}"${a.id === area ? ' selected' : ''}>${esc(a.nome)}</option>`).join('')}</select></label>` : `<input type="hidden" name="area" value="${esc(area)}">`}
        <label class="orc-form-largo">A quem a Prefeitura deve <input type="text" name="credor" maxlength="120" required autocomplete="off" value="${esc(r.credor || '')}" placeholder="Ex.: Pavimenta Serra Ltda."></label>
        <label>Mês do serviço <input type="month" name="competencia" required min="${minMes}" max="${maxMes}" value="${esc(r.competencia || '')}"></label>
        <label>Valor (R$ mil) <input type="text" name="valorMil" inputmode="decimal" required autocomplete="off" value="${esc(r.valorMil || '')}" placeholder="Ex.: 420"></label>
        <label class="orc-form-largo">Programa que paga <select name="programa">${opcoesProg}</select></label>
        <label class="orc-form-largo">Contrato <span class="tf-opcional">opcional</span><select name="contratoId"><option value="">Sem contrato</option>${contratos.map((c) => `<option value="${esc(c.id)}"${r.contratoId === c.id ? ' selected' : ''}>${esc(c.numero)} · ${esc(c.objeto)}</option>`).join('')}</select></label>
        <label class="orc-form-largo">Por que não foi empenhado no ano certo <select name="motivo">${Object.entries(GC.MOTIVOS_DEA).map(([id, m]) => `<option value="${id}"${r.motivo === id ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}</select></label>
        <label class="orc-form-largo">O que aconteceu <textarea name="descricao" rows="3" maxlength="600" placeholder="Ex.: fatura de dezembro entregue em janeiro, depois do fechamento do ano">${esc(r.descricao || '')}</textarea></label>
        <p class="orc-legenda">O processo vai ao parecer do controle interno e depois ao reconhecimento do ordenador da pasta. Competência de até ${GC.PRESCRICAO_DEA_ANOS} anos. Junte os documentos na ficha do processo.</p>
        <span class="orc-form-acoes"><button type="submit" class="btn-sec principal">Abrir o processo</button><button type="button" class="btn-sec" data-orc-fechar-form>Cancelar</button></span>
      </form>`;
  }

  const STATUS_CLS = { pendente: 'atencao', conferido: 'andando', aprovado: 'ok', parcial: 'ok', negado: 'critico', cancelado: 'feito' };
  const nomeLado = (lado) => (lado.reserva ? 'Reserva de contingência' : ((GC.orcamento.programa(lado.programa)) || { nome: lado.programa }).nome);
  const quando = (ms) => new Date(ms).toLocaleDateString('pt-BR');
  const eu = () => { const u = GC.usuarioAtual ? GC.usuarioAtual() : null; return u ? u.id : null; };

  // pode(acao, remanejamento) e aoAgir(acao, id, dados) vêm de js/app/telas.js (permissão, confirmação, "Desfazer" e auditoria).
  GC.criarTelaOrcamento = function (el, {
    aoIr = () => {}, pode = () => false, aoAgir = () => ({ ok: false, motivo: 'permissao' }),
    podeDea = () => false, aoAgirDea = () => ({ ok: false, motivo: 'permissao' }), aoAgirOrdem = () => ({ ok: false, motivo: 'permissao' }),
  } = {}) {
    let acaoAberta = null; // { id, tipo: 'conferir' | 'decidir' }
    // DEA: o formulário aberto na folha do processo, o recado da folha, o recado da lista e o rascunho do processo novo.
    let deaAcao = null;
    let avisoDea = null; // { ok, texto, confirmar?, status? }
    let avisoDeaLista = null;
    let rascunhoDea = {};
    const areasAbrirDea = () => {
      const l = [...(GC.data.areas || []).map((a) => ({ id: a.id, nome: a.secretaria ? a.secretaria.nome : a.nome })), { id: 'administracao', nome: 'Administração' }];
      return l.filter((a) => (!ctx.areas || ctx.areas.includes(a.id)) && podeDea('abrir', { area: a.id }));
    };
    let aviso = null; // { ok, texto, id? }
    let rascunho = {}; // o que estava no formulário (sobrevive ao redesenho)
    let fonteRec = ''; // filtro dos recursos de fora (federal, estadual, emenda, convênio)
    // Folha à direita (identidade v2: o detalhe e a ação abrem sem sair da tela; GC.pecasV2.folha).
    // { tipo: 'programa', id } (pela rota programa:<id>) | { tipo: 'rem', id } (rem:<id>) | { tipo: 'pedido', acao, area }.
    let folha = null;
    let folhaObj = null;
    let fechandoPorCodigo = false;

    const msgHtml = (onde) => (aviso && aviso.id === onde ? `<p class="orc-msg ${aviso.ok ? 'ok' : 'erro'}" role="status" tabindex="-1">${esc(aviso.texto)}</p>` : '');
    const esperaVoce = (r) => pode('conferir', r) || pode('decidir', r);

    // ---- remanejamentos ----
    // Linha da lista: situação, valor, de onde para onde e a pasta. O resto (e as ações) abre na folha.
    function itemRem(r) {
      const st = GC.STATUS_REMANEJAMENTO[r.status];
      return `<li class="orc-rm" id="orc-rm-${esc(r.id)}">
          <button type="button" class="orc-rm-abrir" data-orc-rem="${esc(r.id)}" aria-label="${esc(`${st}: ${mi(r.valorMi)} de ${nomeLado(r.de)} para ${nomeLado(r.para)}. Abrir o detalhe`)}">
            <span class="orc-rm-linha1">${sit(STATUS_CLS[r.status], st)}<b>${mi(r.valorMi)}</b>${esperaVoce(r) ? '<span class="tend ruim">espera você</span>' : ''}</span>
            <span class="orc-rm-linha2">de ${esc(nomeLado(r.de))} para ${esc(nomeLado(r.para))}</span>
            <small>${esc(nomeSecretaria(r.area))} · ${r.decididoEm ? `decidido em ${quando(r.decididoEm)}` : `pedido em ${quando(r.pedidoEm)}`}</small>
            <span class="orc-rm-ir" aria-hidden="true">${ic('arrow-up-right')}</span>
          </button>
          ${msgHtml(r.id)}
        </li>`;
    }

    // Corpo da folha de um remanejamento, com as ações de quem vê (e o porquê quando os quatro olhos impedem).
    function corpoRem(r) {
      const meu = eu();
      const st = GC.STATUS_REMANEJAMENTO[r.status];
      const linhas = [];
      linhas.push(`${r.tipo === 'proposta' ? 'Proposto' : 'Pedido'} por ${esc(r.pedidoPor.nome || 'secretaria')} em ${quando(r.pedidoEm)}${r.pedidoPor.id === meu ? ' (você)' : ''}`);
      if (r.parecer) linhas.push(`Parecer ${r.parecer.sentido === 'favoravel' ? 'favorável' : 'contrário'} de ${esc(r.parecer.quemNome)}${r.parecer.quem === meu ? ' (você)' : ''}: ${esc(r.parecer.nota)}`);
      if (r.decididoEm) linhas.push(`${esc(st)} por ${esc(r.decididoPor.nome)} em ${quando(r.decididoEm)}${r.valorAprovadoMi && r.status === 'parcial' ? `: ${mi(r.valorAprovadoMi)}` : ''}${r.justificativa ? ` · ${esc(r.justificativa)}` : ''}`);
      const contrato = r.ligacao && r.ligacao.contrato && GC.contratos ? GC.contratos.buscar(r.ligacao.contrato) : null;
      const botoes = [];
      if (pode('conferir', r)) botoes.push(`<button type="button" class="btn-sec principal" data-orc-acao="conferir" data-orc-id="${esc(r.id)}">${ic('clipboard-check')} Dar parecer</button>`);
      if (pode('decidir', r)) botoes.push(`<button type="button" class="btn-sec principal" data-orc-acao="decidir" data-orc-id="${esc(r.id)}">${ic('gavel')} Decidir</button>`);
      if (pode('cancelar', r)) botoes.push(`<button type="button" class="btn-sec" data-orc-cancelar="${esc(r.id)}">Cancelar o pedido</button>`);
      let nota = '';
      if (r.status === 'pendente' && r.pedidoPor.id === meu) nota = 'Quem confere é outro gestor da cidade, não quem pediu.';
      else if (r.status === 'conferido' && r.parecer && r.parecer.quem === meu) nota = 'Você deu o parecer: a decisão fica com outro gestor.';
      else if (r.status === 'pendente' && !pode('conferir', r)) nota = 'Esperando o parecer de um gestor da cidade.';
      else if (r.status === 'conferido' && !pode('decidir', r)) nota = 'Conferido: esperando a decisão do prefeito.';
      const aberta = acaoAberta && acaoAberta.id === r.id ? formAcao(r, acaoAberta.tipo) : '';
      const sai = r.de.area && r.de.area !== r.area ? `<p class="orc-folha-nota">Sai da ${esc(nomeSecretaria(r.de.area))}.</p>` : '';
      return `<div class="orc-folha-num"><b>${mi(r.valorMi)}</b><span>de ${esc(nomeLado(r.de))} para ${esc(nomeLado(r.para))}</span></div>
          ${sai}
          <section class="orc-folha-bloco"><h4>Motivo</h4><p class="orc-rm-motivo">${esc(r.motivo)}</p>
            ${contrato ? `<p class="orc-rm-ligacao">${ic('file-certificate')} Ligado ao contrato <a class="orc-link" href="#/contratos/${encodeURIComponent(contrato.id)}">${esc(contrato.objeto)}</a></p>` : ''}</section>
          <section class="orc-folha-bloco"><h4>Caminho</h4><ul class="orc-rm-linhas">${linhas.map((l) => `<li>${l}</li>`).join('')}</ul></section>
          ${aberta || (botoes.length || nota ? `<div class="orc-rm-acoes">${botoes.join('')}${nota ? `<small>${esc(nota)}</small>` : ''}</div>` : '')}
          ${msgHtml(r.id)}`;
    }

    // Parecer (favorável ou contrário, com nota) ou decisão (aprovar, aprovar em parte com o valor, negar com justificativa).
    function formAcao(r, tipo) {
      if (tipo === 'conferir') {
        return `<form class="orc-form" data-orc-form="conferir" data-orc-id="${esc(r.id)}">
            <fieldset><legend>Seu parecer</legend>
              <label><input type="radio" name="sentido" value="favoravel" required> Favorável</label>
              <label><input type="radio" name="sentido" value="contrario"> Contrário</label>
            </fieldset>
            <label class="orc-form-largo">Por quê <textarea name="nota" rows="2" maxlength="400" required placeholder="O que pesou no parecer"></textarea></label>
            <p class="orc-legenda">Com o parecer, o pedido vai à decisão de outro gestor (você não decide este).</p>
            <span class="orc-form-acoes"><button type="submit" class="btn-sec principal">Enviar parecer</button><button type="button" class="btn-sec" data-orc-fechar-acao>Cancelar</button></span>
          </form>`;
      }
      return `<form class="orc-form" data-orc-form="decidir" data-orc-id="${esc(r.id)}">
          <fieldset><legend>Sua decisão</legend>
            <label><input type="radio" name="decisao" value="aprovar" required> Aprovar ${mi(r.valorMi)}</label>
            <label><input type="radio" name="decisao" value="parcial"> Aprovar em parte</label>
            <label><input type="radio" name="decisao" value="negar"> Negar</label>
          </fieldset>
          <label>Valor aprovado (R$ mi, só em parte) <input type="number" name="valorAprovadoMi" min="0.01" step="0.01" max="${r.valorMi}" inputmode="decimal"></label>
          <label class="orc-form-largo">Justificativa (obrigatória para negar) <textarea name="justificativa" rows="2" maxlength="400"></textarea></label>
          <span class="orc-form-acoes"><button type="submit" class="btn-sec principal">Registrar a decisão</button><button type="button" class="btn-sec" data-orc-fechar-acao>Cancelar</button></span>
        </form>`;
    }

    // Pedido da secretaria (de um programa da pasta ou da reserva) ou proposta do gestor geral (de qualquer programa).
    function formPedido(area, acao) {
      const exec = GC.orcamento.execucao();
      const grupo = (a) => `<optgroup label="${esc(a.nome)}">${a.programas.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)} · ${mi(p.disponivelMi)} livres</option>`).join('')}</optgroup>`;
      const pastas = exec.areas.filter((a) => a.pasta);
      const daArea = pastas.filter((a) => !area || a.id === area);
      const origens = acao === 'propor' ? pastas : daArea;
      const reserva = exec.areas.find((a) => a.id === 'reserva');
      const contratos = GC.contratos ? GC.contratos.lista(area ? { area } : {}).filter((c) => c.situacao !== 'encerrado' && c.tipo !== 'obra') : [];
      const sel = (nome, valor) => (rascunho[nome] === valor ? ' selected' : '');
      return `<form class="orc-form orc-form-pedido" data-orc-form="${acao}">
          <label>De onde sai <select name="de" required><option value="">Escolha</option>${origens.map((a) => grupo(a).replace(new RegExp(`value="${rascunho.de}"`), `value="${rascunho.de}" selected`)).join('')}${reserva ? `<option value="reserva"${sel('de', 'reserva')}>Reserva de contingência · ${mi(reserva.disponivelMi)} livres</option>` : ''}</select></label>
          <label>Para onde vai <select name="para" required><option value="">Escolha</option>${daArea.map((a) => grupo(a).replace(new RegExp(`value="${rascunho.para}"`), `value="${rascunho.para}" selected`)).join('')}</select></label>
          <label>Valor (R$ mi) <input type="number" name="valorMi" min="0.01" step="0.01" inputmode="decimal" required value="${esc(rascunho.valorMi || '')}"></label>
          ${contratos.length ? `<label>Contrato ligado (opcional) <select name="contrato"><option value="">Nenhum</option>${contratos.map((c) => `<option value="${esc(c.id)}"${sel('contrato', c.id)}>${esc(c.objeto)}</option>`).join('')}</select></label>` : ''}
          <label class="orc-form-largo">Motivo <textarea name="motivo" rows="2" maxlength="400" required placeholder="O que muda com o dinheiro e por que agora">${esc(rascunho.motivo || '')}</textarea></label>
          <p class="orc-efeito" aria-live="polite">${efeitoTexto()}</p>
          <p class="orc-legenda">${acao === 'propor' ? 'A proposta' : 'O pedido'} passa pelo parecer de outro gestor da cidade e depois pela decisão do prefeito. Só sai dinheiro ainda não empenhado.</p>
          <span class="orc-form-acoes"><button type="submit" class="btn-sec principal">${acao === 'propor' ? 'Enviar a proposta' : 'Enviar o pedido'}</button><button type="button" class="btn-sec" data-orc-fechar-form>Cancelar</button></span>
          ${msgHtml('form')}
        </form>`;
    }
    // "A Atenção básica fica com R$ 2,1 mi disponíveis" (e o piso, quando mexe num programa que conta para ele).
    function efeitoTexto() {
      const reg = GC.registroOrcamento;
      if (!reg || !rascunho.de || !rascunho.para || !(Number(rascunho.valorMi) > 0)) return 'Escolha a origem, o destino e o valor para ver o efeito.';
      const ladoDe = rascunho.de === 'reserva' ? { reserva: true } : { programa: rascunho.de };
      const e = reg.efeito({ de: ladoDe, para: { programa: rascunho.para }, valorMi: Number(rascunho.valorMi) });
      if (!e) return '';
      if (!e.cabe) return `${e.origem} não tem tanto: sobram só ${mi(e.origemDisponivelMi + Number(rascunho.valorMi))} disponíveis.`;
      const prog = (id) => GC.orcamento.programa(id);
      const toca = [prog(rascunho.de), prog(rascunho.para)].filter(Boolean);
      const pisos = e.limites.filter((l) => toca.some((p) => (l.id === 'educacao' && p.mde) || (l.id === 'saude' && p.asps)));
      return `${e.origem} fica com ${mi(e.origemDisponivelMi)} disponíveis; ${e.destino} passa a ${mi(e.destinoDotacaoMi)}.${pisos.map((l) => ` Piso da ${l.nome}: projeção de ${num(l.projetadoPct)}% (mínimo ${l.minimoPct}%).`).join('')}`;
    }

    // A seção: os abertos primeiro (esperando conferência, depois decisão), depois os decididos. area: a pasta (ou null).
    function blocoRemanejamentos(area, todos) {
      const reg = GC.registroOrcamento;
      if (!reg) return '';
      const ordem = { pendente: 0, conferido: 1 };
      const lista = (area ? reg.daArea(area) : reg.lista()).slice()
        .sort((a, b) => ((ordem[a.status] ?? 2) - (ordem[b.status] ?? 2)) || ((b.decididoEm || b.pedidoEm) - (a.decididoEm || a.pedidoEm)));
      const abertos = lista.filter((r) => r.status === 'pendente' || r.status === 'conferido');
      const decididos = lista.filter((r) => !(r.status === 'pendente' || r.status === 'conferido'));
      const mostrados = todos ? decididos : decididos.slice(0, 3);
      const acao = area && pode('pedir', { area }) ? 'pedir' : pode('propor', {}) ? 'propor' : null;
      const pendentesEu = abertos.filter(esperaVoce).length;
      return `<section class="rel-cartao orc-sec orc-rems" id="orc-remanejamentos" aria-labelledby="orc-rem-titulo">
          <div class="orc-rems-topo">
            <h3 id="orc-rem-titulo">Remanejamentos ${area ? 'do ano' : ''}<small>${abertos.length ? `${abertos.length} ${abertos.length === 1 ? 'aberto' : 'abertos'}${pendentesEu ? ` · ${pendentesEu} ${pendentesEu === 1 ? 'espera' : 'esperam'} você` : ''}` : 'nenhum aberto'}</small></h3>
            ${acao ? `<button type="button" class="btn-sec principal" data-orc-abrir-form="${acao}">${ic('arrows-exchange')} ${acao === 'propor' ? 'Propor remanejamento' : 'Pedir remanejamento'}</button>` : ''}
          </div>
          ${msgHtml('lista')}
          ${abertos.length ? `<ul class="orc-rm-lista">${abertos.map(itemRem).join('')}</ul>` : ''}
          ${mostrados.length ? `<h4>Decididos</h4><ul class="orc-rm-lista">${mostrados.map(itemRem).join('')}</ul>` : ''}
          ${!todos && decididos.length > mostrados.length ? `<a class="orc-link" href="#/orcamento${area ? `/${esc(area)}` : ''}/remanejamentos">Ver os ${decididos.length} decididos</a>` : ''}
          ${!lista.length ? '<p class="painel-vazio">Nenhum remanejamento neste ano: a dotação de hoje é a do início do ano.</p>' : ''}
        </section>`;
    }

    let rota = { tela: 'orcamento' };
    let ctx = { areas: null };

    let focar = null; // seletor que recebe o foco depois do redesenho
    function desenhar() {
      const minhas = ctx.areas || null;
      const todasAreas = GC.orcamento.execucao().areas;
      const area = minhas ? minhas[0] : (rota.area && todasAreas.some((a) => a.id === rota.area) ? rota.area : null);
      const exCidade = GC.orcamento.execucao(minhas ? { areas: minhas } : {});
      const ex = area ? GC.orcamento.execucao({ area }) : exCidade;
      const c = ex.cidade;
      const m = ex.mesesFechados;
      const ateMes = m ? MESES_LONGOS[m - 1] : 'agora';
      const pasta = area ? ex.areas[0] : null;
      const limites = GC.orcamento.limites().filter((l) => (area ? l.area === area : true)); // pasta aberta (ou o setor): só o piso dela
      const titulo = area ? (pasta.pasta ? nomeSecretaria(area) : pasta.nome) : 'Prefeitura';

      const opRec = area ? { area } : minhas ? { areas: minhas } : {};
      const rec = GC.orcamento.resumoRecursos ? GC.orcamento.resumoRecursos(opRec) : null;
      const dd = GC.orcamento.dea ? GC.orcamento.dea(opRec) : null;
      // Números do ano em placas pastel (identidade v2). O que pede atenção vira placa pêssego com a pílula do motivo.
      const numero = (rot, valor, texto, cor, ruim = '') => `<div class="placa ${ruim ? 'pessego' : cor} orc-num">
          <small>${rot}</small>${ruim ? `<span class="tend ruim orc-num-tend">${esc(ruim)}</span>` : ''}<b>${valor}</b><span>${texto}</span></div>`;
      const topo = `<div class="orc-nums">
          ${numero(T('dotacao', 'Dotação do ano'), mi(c.dotacaoAtualMi), c.dotacaoAtualMi !== c.dotacaoInicialMi ? `era ${mi(c.dotacaoInicialMi)} no início do ano` : 'o previsto para gastar', 'nevoa')}
          ${numero(T('empenhado', 'Empenhado'), `${num(c.empenhadoPct)}%`, `${mi(c.empenhadoMi)} · ${mi(c.disponivelMi)} ainda livres`, 'ceu')}
          ${numero(T('liquidado', 'Liquidado'), `${num(c.liquidadoPct)}%`, `${mi(c.liquidadoMi)} · é o "executado"`, 'lavanda', c.liquidadoPct < ex.esperadoPct - 10 ? 'abaixo do esperado' : '')}
          ${numero('Pago', `${num(c.pagoPct)}%`, `${mi(c.pagoMi)} · esperado ~${ex.esperadoPct}% até ${ateMes}`, 'menta', c.pagoPct < ex.esperadoPct - 15 ? 'pagamento atrasado' : '')}
          ${rec && rec.total ? numero('De fora do tesouro', mi(rec.valorMi), rec.emRiscoMi ? `${mi(rec.emRiscoMi)} podem voltar a quem mandou` : 'nenhum em risco de devolução', 'lima', rec.emRiscoMi ? 'risco de devolução' : '') : ''}
          ${dd && (dd.processos.length || dd.risco.riscoMi) ? numero(T('dea', 'De anos anteriores'), mi(dd.totalMi), dd.risco.riscoMi ? `${mi(dd.risco.riscoMi)} podem virar dívida até 31/12` : `${num(dd.pctDaDotacao)}% da dotação`, 'nevoa', dd.risco.riscoMi ? 'pode virar dívida' : '') : ''}
        </div>
        <div class="balao-maia orc-projecao"><span class="maia-orbe" aria-hidden="true">${ic('@maia')}</span>
          <div><p>No ritmo dos últimos três meses, ${area ? 'a pasta fecha' : 'o ano fecha'} com <b>${num(c.fimDoAnoPct)}% liquidado</b> (${mi(c.fimDoAnoMi)})${c.sobraMi > 0.05 ? ` e <b>${mi(c.sobraMi)} sem uso</b>` : ''}.</p>
            ${c.sobraMi > 0.05 ? `<button type="button" class="btn-sec btn-maia-tela" data-maia="${esc(area ? `Onde sobra dinheiro na ${titulo}?` : 'Onde sobra dinheiro no orçamento?')}">Onde sobra, com a Maia</button>` : ''}</div>
        </div>`;

      const blocoLimites = limites.length ? `<section class="orc-sec" aria-labelledby="orc-lim-titulo">
          <h3 id="orc-lim-titulo">Limites legais <small>${area ? 'o piso desta pasta' : 'da prefeitura inteira'}</small></h3>
          <div class="orc-limites">${limites.map((l) => cartaoLimite(l, ateMes)).join('')}</div>
        </section>` : '';

      // data-rot: o rótulo da coluna, que aparece ao lado do valor quando a tabela vira lista (contêiner estreito).
      const linhaArea = (a) => `<tr class="${a.atrasada ? 'atrasada' : ''}">
          <th scope="row">${a.pasta && !minhas ? `<button type="button" class="orc-link" data-orc-area="${esc(a.id)}">${esc(a.nome)}</button>` : esc(a.nome)}${a.atrasada ? '<small class="orc-tag ruim">pagamento atrasado</small>' : ''}</th>
          <td class="num" data-rot="Previsto">${mi(a.dotacaoAtualMi)}</td>
          <td class="orc-col-barras">${a.reserva ? '<small>reserva para imprevistos</small>' : barras(a, ex.esperadoPct)}</td>
          <td class="num" data-rot="Executado">${a.executadoPct}%</td>
          <td class="num" data-rot="Projeção">${a.reserva ? '—' : `${num(a.fimDoAnoPct)}%`}</td>
        </tr>`;
      const cab = (primeira) => `<thead><tr><th scope="col">${primeira}</th><th scope="col" class="num">Previsto</th><th scope="col">Execução</th><th scope="col" class="num">${T('executado', 'Executado')}</th><th scope="col" class="num">${T('projecao', 'Projeção')}</th></tr></thead>`;
      // Cartão de uma secretaria ("Mostrar como: cartões"): o executado grande, a barra e a situação pelo ritmo.
      const sitArea = (a) => (a.atrasada ? ['critico', 'Pagamento atrasado'] : a.liquidadoPct < ex.esperadoPct - 10 ? ['atencao', 'Abaixo do esperado'] : ['ok', 'No ritmo']);
      const cartaoArea = (a) => {
        const corpo = `<span class="v2-cc-topo">${sit(...sitArea(a))}</span>
            <h4>${esc(a.nome)}</h4>
            <span class="grande">${a.executadoPct}%<small> executado</small></span>
            ${barras(a, ex.esperadoPct)}
            <span class="meta"><span>${mi(a.dotacaoAtualMi)} previstos</span><span>projeção ${num(a.fimDoAnoPct)}%</span></span>`;
        return a.pasta && !minhas
          ? `<button type="button" class="v2-cc orc-cc" data-orc-area="${esc(a.id)}">${corpo}<span class="ir" aria-hidden="true">${ic('arrow-up-right')}</span></button>`
          : `<div class="v2-cc orc-cc orc-cc-parado">${corpo}</div>`;
      };
      const forma = GC.formaDaTela ? GC.formaDaTela('orcamento', 'tabela') : 'tabela';
      const seletorForma = GC.guardarForma ? `<span class="v2-seg p" role="group" aria-label="Mostrar como">${[['tabela', 'table', 'Tabela'], ['cartoes', 'layout-grid', 'Cartões']]
        .map(([f, icone, rot]) => `<button type="button" data-orc-forma="${f}" aria-pressed="${forma === f}">${ic(icone)} ${rot}</button>`).join('')}</span>` : '';
      const pastas = ex.areas.filter((a) => a.pasta);
      const outras = minhas ? [] : ex.areas.filter((a) => !a.pasta && !a.reserva);
      const porSecretaria = !area ? `<section class="rel-cartao orc-sec" aria-labelledby="orc-sec-titulo">
          <div class="orc-rems-topo"><h3 id="orc-sec-titulo">Por secretaria <small>escolha uma para ver os programas</small></h3>${seletorForma}</div>
          ${forma === 'cartoes'
    ? `<div class="v2-cards orc-cards">${pastas.map(cartaoArea).join('')}</div>${outras.length ? `<h4 class="orc-sub">Outras unidades</h4><div class="v2-cards orc-cards">${outras.map(cartaoArea).join('')}</div>` : ''}`
    : `<div class="v2-tbl-caixa orc-tabela-rolagem"><table class="v2-tbl orc-tabela">${cab('Secretaria')}<tbody>${pastas.map(linhaArea).join('')}</tbody>
            ${minhas ? '' : `<tbody class="orc-outras"><tr><th colspan="5" scope="rowgroup">Outras unidades</th></tr>${ex.areas.filter((a) => !a.pasta).map(linhaArea).join('')}</tbody>`}</table></div>`}
          ${legenda()}
        </section>` : '';

      // Pasta aberta: os programas, com os contratos que cada um paga.
      let blocoPasta = '';
      if (area && pasta) {
        const progs = pasta.programas.length ? pasta.programas : [];
        const contratos = GC.contratos ? GC.contratos.lista({ area: pasta.pasta ? area : '-' }) : [];
        const progSel = rota.programa || null;
        const recursosDaPasta = GC.orcamento.recursos ? GC.orcamento.recursos({ area }) : [];
        const linhaProg = (p) => {
          const dele = contratos.filter((x) => x.programa === p.id);
          const rcs = recursosDaPasta.filter((x) => x.programa === p.id);
          return `<tr id="orc-prog-${esc(p.id)}" class="${p.id === progSel ? 'escolhido' : ''}${p.atrasada ? ' atrasada' : ''}" data-orc-linha-prog="${esc(p.id)}">
              <th scope="row"><button type="button" class="orc-link orc-prog-abrir" data-orc-prog="${esc(p.id)}">${esc(p.nome)}</button>${p.mde ? '<small class="orc-tag">piso da Educação</small>' : ''}${p.asps ? '<small class="orc-tag">piso da Saúde</small>' : ''}${p.atrasada ? '<small class="orc-tag ruim">pagamento atrasado</small>' : ''}
                ${dele.length ? `<span class="orc-contratos">${dele.slice(0, 4).map((x) => `<a class="orc-link" href="#/contratos/${encodeURIComponent(x.id)}">${ic('file-certificate')} ${esc(x.objeto)}</a>`).join('')}${dele.length > 4 ? `<small>e mais ${dele.length - 4}</small>` : ''}</span>` : ''}
                ${rcs.length ? `<span class="orc-contratos">${rcs.map((x) => `<a class="orc-link" href="#orc-recursos" data-orc-ir-recursos>${ic('building-bank')} ${esc(x.nome)}: ${mi(x.valorMi)} de fora${x.situacao === 'risco_devolucao' ? ' · <b class="orc-ruim">risco de devolução</b>' : ''}</a>`).join('')}</span>` : ''}</th>
              <td class="num" data-rot="Dotação">${mi(p.dotacaoInicialMi)}${p.dotacaoAtualMi !== p.dotacaoInicialMi ? `<small>agora ${mi(p.dotacaoAtualMi)}</small>` : ''}</td>
              <td class="orc-col-barras">${barras(p, ex.esperadoPct)}</td>
              <td class="num" data-rot="Disponível">${mi(p.disponivelMi)}</td>
              <td class="num" data-rot="Projeção">${num(p.fimDoAnoPct)}%</td>
            </tr>`;
        };
        blocoPasta = `<section class="rel-cartao orc-sec" aria-labelledby="orc-prog-titulo">
            <h3 id="orc-prog-titulo">${progs.length ? 'Programas' : 'Execução'} <small>${progs.length ? 'abra um programa para ver os contratos, os recursos e os remanejamentos dele' : ''}</small></h3>
            ${progs.length ? `<div class="v2-tbl-caixa orc-tabela-rolagem"><table class="v2-tbl orc-tabela">
              <thead><tr><th scope="col">Programa</th><th scope="col" class="num">${T('dotacao', 'Dotação')}</th><th scope="col">Execução</th><th scope="col" class="num">${T('disponivel', 'Disponível')}</th><th scope="col" class="num">${T('projecao', 'Projeção')}</th></tr></thead>
              <tbody>${progs.map(linhaProg).join('')}</tbody></table></div>${legenda()}`
    : `<div class="v2-tbl-caixa orc-tabela-rolagem"><table class="v2-tbl orc-tabela">${cab('Unidade')}<tbody>${linhaArea(pasta)}</tbody></table></div>${contratos.length ? `<p class="orc-contratos">${contratos.map((x) => `<a class="orc-link" href="#/contratos/${encodeURIComponent(x.id)}">${ic('file-certificate')} ${esc(x.objeto)}</a>`).join('')}</p>` : ''}`}
          </section>
          ${blocoRemanejamentos(area, !!rota.remanejamentos)}`;
      }

      // Arrecadação: só a visão da cidade (receita da prefeitura inteira).
      let blocoArrec = '';
      if (!minhas && !area) {
        const r = GC.orcamento.receitas();
        const pe = GC.orcamento.pessoal();
        const linha = (t, mes) => `<tr><th scope="row">${esc(t.nome)}</th>${mes ? `<td class="num" data-rot="No mês">${mi(t.mesMi)}<small>meta ${mi(t.metaMesMi)}</small></td>` : '<td class="num orc-so-tabela">—</td>'}<td class="num" data-rot="No ano">${mi(t.realizadoMi)}</td><td class="num" data-rot="Previsto no ano">${mi(t.previstoAnoMi)}</td><td data-rot="% do ano" class="num ${t.abaixo ? 'ruim' : ''}">${num(t.pct)}%${t.abaixo ? '<small>abaixo do esperado</small>' : ''}</td></tr>`;
        blocoArrec = `<section class="rel-cartao orc-sec" aria-labelledby="orc-arr-titulo">
            <h3 id="orc-arr-titulo">Arrecadação <small>até ${ateMes}: ${mi(r.realizadoMi)} de ${mi(r.previstoMi)} previstos (${num(r.realizadoPct)}%; o esperado até aqui é ~${r.esperadoPct}%)</small></h3>
            <div class="v2-tbl-caixa orc-tabela-rolagem"><table class="v2-tbl orc-tabela orc-receitas">
              <thead><tr><th scope="col">Receita</th><th scope="col" class="num">No mês</th><th scope="col" class="num">No ano</th><th scope="col" class="num">Previsto no ano</th><th scope="col" class="num">% do ano</th></tr></thead>
              <tbody><tr class="grupo"><th colspan="5" scope="rowgroup">Receitas próprias · inadimplência do IPTU em ${num(r.inadimplenciaIptuPct)}%</th></tr>${r.proprias.map((t) => linha(t, true)).join('')}</tbody>
              <tbody><tr class="grupo"><th colspan="5" scope="rowgroup">Transferências</th></tr>${r.transferencias.map((t) => linha(t, false)).join('')}</tbody>
            </table></div>
            <p class="orc-legenda">Base dos pisos da Educação e da Saúde (impostos e transferências, sem as taxas): ${mi(r.baseImpostosMi)} no ano, ${mi(r.baseRealizadaMi)} até ${ateMes}. Receita corrente líquida dos últimos 12 meses: ${mi(r.rclMi12m)}; despesa com pessoal: ${mi(pe.despesa12mMi)}.</p>
          </section>`;
      }

      const voltar = area && !minhas ? `<button type="button" class="btn-sec orc-voltar" data-orc-area="">${ic('arrow-left')} Todas as secretarias</button>` : '';
      el.innerHTML = `
        <header class="sec-topo orc-topo">
          <div>
            ${voltar}
            <h2>${ic('building-bank')} Orçamento <small>${esc(titulo)} · ${ex.ano}</small></h2>
            <p>Quanto foi previsto, empenhado, liquidado e pago até ${ateMes}, e como o ano fecha no ritmo de hoje.</p>
            <details class="orc-ajuda"><summary>${ic('info-circle')} O que quer dizer cada número</summary>
              <p><b>Empenhado</b>: o dinheiro reservado para um gasto já contratado. <b>Liquidado</b>: o serviço entregue e conferido; é o que a página da secretaria e os relatórios chamam de executado. <b>Pago</b>: o que já saiu do caixa. O esperado até o mês segue a curva do ano (dezembro pesa mais, pelo 13º); na arrecadação, o esperado conta os meses por igual. A projeção aplica o ritmo dos últimos três meses aos meses que faltam.</p>
            </details>
          </div>
          <span class="orc-topo-acoes"><a class="btn-sec" href="#/contratos${minhas ? '' : area && pasta.pasta ? `/sec:${esc(area)}` : ''}">${ic('file-certificate')} <span class="orc-rot">Abrir os contratos</span></a><button type="button" class="btn-sec btn-maia-tela" data-maia="${limites.length ? 'Vamos cumprir os pisos da Saúde e da Educação?' : 'Como está a execução do orçamento?'}"><i class="ic-maia" aria-hidden="true"></i> <span class="orc-rot">${limites.length ? 'Os pisos, com a Maia' : 'A execução, com a Maia'}</span></button></span>
        </header>
        ${topo}
        ${blocoLimites}
        ${!area ? blocoRemanejamentos(null, !!rota.remanejamentos) : ''}
        ${porSecretaria}
        ${blocoPasta}
        ${blocoRecursos(opRec, fonteRec)}
        ${blocoDea(dd, !area && !minhas, { pode: podeDea, areaAbrir: area || (minhas && minhas[0]) || null, aviso: avisoDeaLista })}
        ${blocoArrec}`;
      if (focar) { const alvo = el.querySelector(focar); if (alvo) { alvo.focus({ preventScroll: false }); } focar = null; }
      desenharFolha();
    }

    // ---- a folha à direita ----
    // Folha de um programa: o executado grande, a barra, os números do ano e o que ele paga e recebe.
    function corpoPrograma(p) {
      const esperado = GC.orcamento.execucao({ area: p.area }).esperadoPct;
      const contratos = GC.contratos ? GC.contratos.lista({ area: p.area }).filter((x) => x.programa === p.id) : [];
      const recursos = GC.orcamento.recursos ? GC.orcamento.recursos({ area: p.area }).filter((x) => x.programa === p.id) : [];
      const rems = GC.registroOrcamento ? GC.registroOrcamento.lista().filter((r) => (r.de && r.de.programa === p.id) || (r.para && r.para.programa === p.id)) : [];
      const acao = pode('pedir', { area: p.area }) ? 'pedir' : pode('propor', {}) ? 'propor' : null;
      const linha = (rot, valor, extra = '') => `<li><span>${rot}</span><b>${valor}</b>${extra ? `<small>${extra}</small>` : ''}</li>`;
      return `<div class="orc-folha-num"><b>${num(p.liquidadoPct)}%</b><span>liquidado até agora · esperado ~${esperado}%</span></div>
          <div class="orc-folha-barra">${barras(p, esperado)}</div>
          ${legenda()}
          <ul class="orc-folha-dados">
            ${linha(T('dotacao', 'Dotação'), mi(p.dotacaoAtualMi), p.dotacaoAtualMi !== p.dotacaoInicialMi ? `era ${mi(p.dotacaoInicialMi)} no início do ano` : '')}
            ${linha(T('empenhado', 'Empenhado'), mi(p.empenhadoMi), `${num(p.empenhadoPct)}%`)}
            ${linha(T('liquidado', 'Liquidado'), mi(p.liquidadoMi), `${num(p.liquidadoPct)}%`)}
            ${linha(T('pago', 'Pago'), mi(p.pagoMi), `${num(p.pagoPct)}%`)}
            ${linha(T('disponivel', 'Disponível'), mi(p.disponivelMi), 'ainda dá para empenhar')}
            ${p.deaMi ? linha(T('dea', 'De anos anteriores'), mi(p.deaMi), 'dívida reconhecida, dentro do empenhado') : ''}
            ${linha(T('projecao', 'Projeção'), `${num(p.fimDoAnoPct)}%`, p.sobraMi > 0.05 ? `${mi(p.sobraMi)} sem uso em dezembro` : 'usa a dotação toda')}
          </ul>
          ${p.atrasada ? `<p class="orc-folha-nota">${sit('critico', 'Pagamento atrasado')} O pago está mais de 15 pontos abaixo do esperado.</p>` : ''}
          <section class="orc-folha-bloco"><h4>Contratos que paga</h4>${contratos.length
    ? `<ul class="orc-folha-lista">${contratos.map((x) => `<li><a class="orc-link" href="#/contratos/${encodeURIComponent(x.id)}">${ic('file-certificate')} ${esc(x.objeto)}</a></li>`).join('')}</ul>`
    : '<p class="orc-folha-nota">Nenhum contrato ligado a este programa.</p>'}</section>
          ${recursos.length ? `<section class="orc-folha-bloco"><h4>Recursos de fora</h4><ul class="orc-folha-lista">${recursos.map((x) => {
    const [cls, rot] = SIT_RECURSO[x.situacao];
    return `<li><span>${esc(x.nome)}: ${mi(x.valorMi)} · ${x.executadoPct}% executado</span>${sit(cls, rot)}</li>`;
  }).join('')}</ul></section>` : ''}
          <section class="orc-folha-bloco"><h4>Remanejamentos</h4>${rems.length
    ? `<ul class="orc-rm-lista">${rems.map(itemRem).join('')}</ul>`
    : '<p class="orc-folha-nota">Nenhum remanejamento mexeu neste programa.</p>'}</section>
          ${acao ? `<div class="orc-rm-acoes"><button type="button" class="btn-sec principal" data-orc-abrir-form="${acao}" data-orc-para="${esc(p.id)}">${ic('arrows-exchange')} ${acao === 'propor' ? 'Propor remanejamento para cá' : 'Pedir remanejamento para cá'}</button></div>` : ''}`;
    }

    // O que vai na folha agora (ou null, quando o item sumiu).
    function conteudoFolha() {
      if (!folha) return null;
      if (folha.tipo === 'programa') {
        const p = GC.orcamento.programa(folha.id);
        if (!p) return null;
        const tags = [p.mde ? 'piso da Educação' : '', p.asps ? 'piso da Saúde' : ''].filter(Boolean).join(' · ');
        return { rotulo: `Programa ${p.nome}`, titulo: esc(p.nome), sub: `${esc(nomeSecretaria(p.area))}${tags ? ` · ${tags}` : ''}`, corpo: corpoPrograma(p) };
      }
      if (folha.tipo === 'rem') {
        const r = GC.registroOrcamento && GC.registroOrcamento.buscar(folha.id);
        if (!r) return null;
        const st = GC.STATUS_REMANEJAMENTO[r.status];
        return { rotulo: `Remanejamento de ${mi(r.valorMi)}`, titulo: `${r.tipo === 'proposta' ? 'Proposta' : 'Pedido'} de remanejamento`, sub: `${sit(STATUS_CLS[r.status], st)} <span>${esc(nomeSecretaria(r.area))}</span>`, corpo: corpoRem(r) };
      }
      if (folha.tipo === 'dea') {
        const p = GC.registroDEA && GC.registroDEA.buscar(folha.id);
        if (!p) return null;
        // A confirmação (reconhecer, negar) chegou ao registro: o recado de "confirme" vira o de feito.
        if (avisoDea && avisoDea.confirmar && avisoDea.status !== p.status) { avisoDea = { ok: true, texto: OK_DEA[deaAcao] || 'Feito.' }; deaAcao = null; }
        return { rotulo: `Processo de DEA: ${p.credor}`, titulo: esc(p.credor), sub: `Exercícios anteriores · ${esc(nomePastaDea(p.area))}`, corpo: corpoDea(p, { pode: podeDea, acao: deaAcao, aviso: avisoDea }) };
      }
      if (folha.tipo === 'dea-novo') {
        const areas = areasAbrirDea();
        if (!areas.length) return null;
        return { rotulo: 'Abrir processo de DEA', titulo: 'Abrir processo de DEA', sub: 'Despesa de um ano que já fechou', corpo: `${avisoDea && !avisoDea.ok ? `<p class="orc-msg erro" role="status" tabindex="-1">${esc(avisoDea.texto)}</p>` : ''}${formNovoDea(rascunhoDea, areas)}` };
      }
      const propor = folha.acao === 'propor';
      return { rotulo: propor ? 'Propor remanejamento' : 'Pedir remanejamento', titulo: propor ? 'Propor remanejamento' : 'Pedir remanejamento', sub: propor ? 'De qualquer programa para outro, pela decisão do prefeito' : `Dentro da ${esc(nomeSecretaria(folha.area))} ou da reserva`, corpo: formPedido(folha.area, folha.acao) };
    }

    // Abre a folha (ou troca o conteúdo da que está aberta, sem animar de novo).
    function desenharFolha() {
      const c = conteudoFolha();
      if (!c) { if (folhaObj) fecharFolha(); folha = null; return; }
      if (folhaObj && folhaObj.el.isConnected && folhaObj.tipo === folha.tipo) {
        const cab = folhaObj.el.querySelector('.v2-folha-cab');
        const h = cab && cab.querySelector('h3'); if (h) h.innerHTML = c.titulo;
        const s = cab && cab.querySelector('.sub'); if (s) s.innerHTML = c.sub;
        folhaObj.el.setAttribute('aria-label', c.rotulo);
        folhaObj.el.querySelector('.v2-folha-corpo').innerHTML = c.corpo;
      } else {
        if (folhaObj) fecharFolha();
        const aberta = GC.pecasV2.folha({ titulo: c.titulo, sub: c.sub, corpo: c.corpo, rotulo: c.rotulo, aoFechar: aoFecharFolha });
        aberta.tipo = folha.tipo;
        aberta.el.classList.add('orc-folha');
        aberta.el.addEventListener('click', aoClicar);
        aberta.el.addEventListener('input', aoDigitar);
        aberta.el.addEventListener('submit', aoEnviar);
        folhaObj = aberta;
      }
      if (focarFolha) {
        const alvo = folhaObj.el.querySelector(focarFolha);
        focarFolha = null;
        if (alvo) requestAnimationFrame(() => alvo.focus());
      }
    }
    let focarFolha = null;
    // Fechar por código (troca de rota, ação feita): sem mexer no endereço nem no foco.
    function fecharFolha() {
      if (!folhaObj) return;
      fechandoPorCodigo = true;
      folhaObj.fechar(true);
      fechandoPorCodigo = false;
      folhaObj = null;
    }
    // Fechada pela pessoa (×, Esc, clique fora): o endereço perde o programa:/rem: e o foco volta a quem abriu.
    function aoFecharFolha() {
      if (fechandoPorCodigo) return;
      const f = folha;
      folha = null; folhaObj = null; acaoAberta = null;
      if (aviso && aviso.id !== 'lista' && !(f && f.tipo === 'rem' && aviso.ok)) aviso = null;
      if (f && f.tipo && f.tipo.startsWith('dea')) { deaAcao = null; avisoDea = null; }
      const volta = f && (f.tipo === 'programa' ? `[data-orc-prog="${f.id}"]` : f.tipo === 'rem' ? `[data-orc-rem="${f.id}"]` : f.tipo === 'dea' ? `[data-orc-dea="${f.id}"]` : f.tipo === 'dea-novo' ? '[data-orc-dea-novo]' : '[data-orc-abrir-form]');
      if (f && ((f.tipo === 'programa' && rota.programa) || (f.tipo === 'rem' && rota.rem) || (f.tipo === 'dea' && typeof rota.dea === 'string'))) {
        focar = volta;
        aoIr(Object.assign({}, rota, { programa: undefined, rem: undefined, dea: undefined }));
      } else if (volta) {
        const alvo = el.querySelector(volta);
        if (alvo) alvo.focus();
      }
    }
    function abrirFolha(f, foco) {
      folha = f;
      focarFolha = foco || null;
      desenharFolha();
    }

    // Resultado de uma ação. Deu certo: a folha fecha e o recado fica na lista (no item ou no alto dos remanejamentos).
    // Não deu: o recado fica na folha, ao lado do formulário. Pedir confirmação conta como "não deu" até a janela
    // responder (atualizar() troca o recado quando a decisão chega ao registro).
    function depoisDeAgir(r, onde, ok) {
      if (r && r.ok) {
        aviso = { ok: true, texto: ok, id: onde === 'form' ? 'lista' : onde };
        acaoAberta = null;
        if (onde === 'form') rascunho = {};
        const f = folha;
        folha = null;
        fecharFolha();
        focar = onde === 'form' ? '#orc-remanejamentos .orc-msg' : `#orc-rm-${CSS.escape(onde)} .orc-msg`;
        if (f && f.tipo === 'rem' && rota.rem) return aoIr(Object.assign({}, rota, { rem: undefined }));
        return desenhar();
      }
      aviso = { ok: false, texto: GC.erroFinancas ? GC.erroFinancas(r) : 'Não deu certo.', id: onde };
      focarFolha = '.orc-msg';
      return desenharFolha();
    }
    // Resultado de um passo da DEA: a folha fica aberta, com o processo já no estado novo e o recado em cima.
    const OK_DEA = {
      abrir: 'Processo aberto: agora vai ao parecer do controle interno. Junte os documentos aqui.', documento: 'Documento marcado como junto.', atestar: 'Serviço atestado.',
      reenviar: 'Mandado de novo ao controle interno.', cancelar: 'Processo cancelado.', conferir: 'Parecer registrado: o processo vai ao ordenador da pasta.',
      devolver: 'Devolvido à secretaria.', negar: 'Despesa negada.', reconhecer: 'Dívida reconhecida: o valor saiu do disponível do programa.', empenhar: 'Empenho registrado.',
    };
    function depoisDeAgirDea(r, acao) {
      const p = folha && folha.id && GC.registroDEA ? GC.registroDEA.buscar(folha.id) : null;
      if (r && r.ok) { avisoDea = { ok: true, texto: OK_DEA[acao] || 'Feito.' }; deaAcao = null; }
      else if (r && r.motivo === 'confirmar') { avisoDea = { ok: false, texto: GC.erroDea(r), confirmar: true, status: p ? p.status : null }; deaAcao = deaAcao || acao; }
      else avisoDea = { ok: false, texto: GC.erroDea(r) };
      focarFolha = '.orc-msg';
      // Não deu (ou espera a confirmação): o formulário volta como estava, com o que a pessoa escreveu e escolheu.
      if (!(r && r.ok)) return comFormGuardado(desenharFolha);
      return desenharFolha();
    }
    function comFormGuardado(fn) {
      const f = folhaObj && folhaObj.el.querySelector('form.orc-form');
      const valores = f ? [...f.elements].filter((c) => c.name).map((c) => [c.name, c.type, c.type === 'radio' || c.type === 'checkbox' ? c.checked : c.value, c.value]) : [];
      const r = fn();
      const g = folhaObj && folhaObj.el.querySelector('form.orc-form');
      if (g) valores.forEach(([nome, tipo, v, valor]) => {
        const c = [...g.elements].find((x) => x.name === nome && (tipo !== 'radio' || x.value === valor));
        if (!c) return;
        if (tipo === 'radio' || tipo === 'checkbox') c.checked = v; else c.value = v;
      });
      return r;
    }
    const OK = {
      pedir: 'Pedido enviado: agora vai ao parecer de outro gestor da cidade.', propor: 'Proposta enviada: agora vai ao parecer de outro gestor da cidade.',
      conferir: 'Parecer registrado: o pedido vai à decisão.', cancelar: 'Pedido cancelado.',
    };
    const okDecisao = (r) => (r && r.remanejamento ? `Decisão registrada: ${GC.STATUS_REMANEJAMENTO[r.remanejamento.status].toLowerCase()}.` : '');

    // Os mesmos ouvintes na tela e na folha (a folha mora no <body>, fora do el).
    function aoClicar(e) {
      const a = e.target.closest('[data-orc-area]');
      if (a) return aoIr({ tela: 'orcamento', area: a.dataset.orcArea || null });
      if (e.target.closest('[data-orc-ir-recursos]')) {
        e.preventDefault();
        const sec = el.querySelector('#orc-recursos');
        if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' });
        return undefined;
      }
      const fr = e.target.closest('[data-orc-fonte]');
      if (fr) { fonteRec = fr.dataset.orcFonte || ''; focar = `[data-orc-fonte="${fonteRec}"]`; return desenhar(); }
      const fm = e.target.closest('[data-orc-forma]');
      if (fm) { if (GC.guardarForma) GC.guardarForma('orcamento', fm.dataset.orcForma); focar = `[data-orc-forma="${fm.dataset.orcForma}"]`; return desenhar(); }
      // Programa: pela rota (programa:<id>), para o endereço abrir a mesma folha. A linha toda abre, menos os links dela.
      const pg = e.target.closest('[data-orc-prog]') || (!e.target.closest('a, button') && e.target.closest('[data-orc-linha-prog]'));
      if (pg) {
        const id = pg.dataset.orcProg || pg.dataset.orcLinhaProg;
        const p = GC.orcamento.programa(id);
        return aoIr(Object.assign({}, rota, { area: p ? p.area : rota.area, programa: id, rem: undefined, remanejamentos: undefined, dea: undefined }));
      }
      const dv = e.target.closest('[data-orc-dea]') || (!e.target.closest('a, button') && e.target.closest('[data-orc-linha-dea]'));
      if (dv) return aoIr(Object.assign({}, rota, { dea: dv.dataset.orcDea || dv.dataset.orcLinhaDea, programa: undefined, rem: undefined }));
      const rm = e.target.closest('[data-orc-rem]');
      if (rm) { aviso = null; acaoAberta = null; return abrirFolha({ tipo: 'rem', id: rm.dataset.orcRem }); }
      const ab = e.target.closest('[data-orc-abrir-form]');
      if (ab) {
        aviso = null;
        if (ab.dataset.orcPara) rascunho = { para: ab.dataset.orcPara };
        const p = ab.dataset.orcPara ? GC.orcamento.programa(ab.dataset.orcPara) : null;
        const area = (ctx.areas && ctx.areas[0]) || (p ? p.area : null) || rota.area || null;
        return abrirFolha({ tipo: 'pedido', acao: ab.dataset.orcAbrirForm || 'pedir', area: ab.dataset.orcAbrirForm === 'propor' && !ab.dataset.orcPara ? null : area }, '.orc-form-pedido select');
      }
      if (e.target.closest('[data-orc-dea-novo]')) { avisoDea = null; avisoDeaLista = null; return abrirFolha({ tipo: 'dea-novo' }, '.orc-form-dea-novo input[name="credor"]'); }
      const dd = e.target.closest('[data-orc-dea-doc]');
      if (dd) return depoisDeAgirDea(aoAgirDea(dd.dataset.orcDeaDoc === 'atesto' ? 'atestar' : 'documento', folha && folha.id, { doc: dd.dataset.orcDeaDoc }), dd.dataset.orcDeaDoc === 'atesto' ? 'atestar' : 'documento');
      const da = e.target.closest('[data-orc-dea-acao]');
      if (da) {
        const a = da.dataset.orcDeaAcao;
        if (['reenviar', 'empenhar', 'cancelar'].includes(a)) return depoisDeAgirDea(aoAgirDea(a, folha && folha.id, {}), a);
        deaAcao = a; avisoDea = null; focarFolha = '.orc-form :is(input, textarea)';
        return desenharFolha();
      }
      if (e.target.closest('[data-orc-dea-fechar-acao]')) { deaAcao = null; avisoDea = null; focarFolha = '[data-orc-dea-acao]'; return desenharFolha(); }
      const oe = e.target.closest('[data-orc-ordem-emp]');
      if (oe) {
        const r = aoAgirOrdem('empenhar', oe.dataset.orcOrdemEmp);
        avisoDeaLista = r && r.ok ? { ok: true, texto: 'Gasto da ordem marcado como empenhado: saiu do risco de virar dívida.' } : { ok: false, texto: GC.erroDea(r) };
        focar = '#orc-dea .orc-msg';
        return desenhar();
      }
      if (e.target.closest('[data-orc-fechar-form]')) { rascunho = {}; rascunhoDea = {}; aviso = null; avisoDea = null; return folhaObj && folhaObj.fechar(); }
      const ac = e.target.closest('[data-orc-acao]');
      if (ac) { acaoAberta = { id: ac.dataset.orcId, tipo: ac.dataset.orcAcao }; aviso = null; return abrirFolha({ tipo: 'rem', id: ac.dataset.orcId }, '.orc-form input'); }
      if (e.target.closest('[data-orc-fechar-acao]')) { acaoAberta = null; aviso = null; focarFolha = '[data-orc-acao]'; return desenharFolha(); }
      const cx = e.target.closest('[data-orc-cancelar]');
      if (cx) return depoisDeAgir(aoAgir('cancelar', cx.dataset.orcCancelar, {}), cx.dataset.orcCancelar, OK.cancelar);
      return undefined;
    }
    // O formulário de pedido guarda o rascunho e mostra o efeito enquanto se escolhe.
    function aoDigitar(e) {
      const fn = e.target.closest('.orc-form-dea-novo');
      if (fn) {
        rascunhoDea = Object.fromEntries(new FormData(fn).entries());
        // Trocou a secretaria: o programa e o contrato mudam de lista.
        if (e.target.name === 'area') { rascunhoDea.programa = ''; rascunhoDea.contratoId = ''; focarFolha = '.orc-form-dea-novo select[name="area"]'; desenharFolha(); }
        return;
      }
      const f = e.target.closest('.orc-form-pedido');
      if (!f) return;
      const fd = new FormData(f);
      rascunho = { de: fd.get('de') || '', para: fd.get('para') || '', valorMi: fd.get('valorMi') || '', motivo: fd.get('motivo') || '', contrato: fd.get('contrato') || '' };
      const p = f.querySelector('.orc-efeito');
      if (p) p.textContent = efeitoTexto();
    }
    function aoEnviar(e) {
      const f = e.target.closest('[data-orc-form]');
      if (!f) return undefined;
      e.preventDefault();
      const fd = new FormData(f);
      const tipo = f.dataset.orcForm;
      if (tipo === 'pedir' || tipo === 'propor') {
        const de = fd.get('de');
        const dados = { de: de === 'reserva' ? { reserva: true } : { programa: de }, para: { programa: fd.get('para') }, valorMi: Number(String(fd.get('valorMi') || '').replace(',', '.')), motivo: fd.get('motivo'), ligacao: fd.get('contrato') ? { contrato: fd.get('contrato') } : null };
        return depoisDeAgir(aoAgir(tipo, null, dados), 'form', OK[tipo]);
      }
      if (tipo === 'dea-abrir') {
        rascunhoDea = Object.fromEntries(fd.entries());
        const dados = { credor: fd.get('credor'), competencia: fd.get('competencia'), valorMi: Number(String(fd.get('valorMil') || '').replace(/\./g, '').replace(',', '.')) / 1000,
          area: fd.get('area'), programa: fd.get('programa'), contratoId: fd.get('contratoId') || null, motivo: fd.get('motivo'), descricao: fd.get('descricao') };
        const r = aoAgirDea('abrir', null, dados);
        if (r && r.ok) { rascunhoDea = {}; avisoDea = { ok: true, texto: OK_DEA.abrir }; folha = null; fecharFolha(); return aoIr(Object.assign({}, rota, { dea: r.processo.id, programa: undefined, rem: undefined })); }
        avisoDea = { ok: false, texto: GC.erroDea(r) };
        focarFolha = '.orc-msg';
        return comFormGuardado(desenharFolha);
      }
      if (tipo && tipo.startsWith('dea-')) {
        const a = tipo.slice(4);
        const dados = a === 'conferir' ? { parecer: fd.get('parecer'), nota: fd.get('nota') } : a === 'reconhecer' ? { valorMi: Number(String(fd.get('valorMi') || '').replace(',', '.')), nota: fd.get('nota') } : { nota: fd.get('nota') };
        return depoisDeAgirDea(aoAgirDea(a, f.dataset.orcId, dados), a);
      }
      const id = f.dataset.orcId;
      if (tipo === 'conferir') return depoisDeAgir(aoAgir('conferir', id, { sentido: fd.get('sentido'), nota: fd.get('nota') }), id, OK.conferir);
      if (tipo === 'decidir') {
        const r = aoAgir('decidir', id, { decisao: fd.get('decisao'), valorAprovadoMi: Number(String(fd.get('valorAprovadoMi') || '').replace(',', '.')), justificativa: fd.get('justificativa') });
        return depoisDeAgir(r, id, okDecisao(r));
      }
      return undefined;
    }
    el.addEventListener('click', aoClicar);
    el.addEventListener('input', aoDigitar);
    el.addEventListener('submit', aoEnviar);
    // Saiu do orçamento (outra tela, o mapa): a folha, que mora no <body>, fecha junto.
    window.addEventListener('hashchange', () => {
      if (!/^#\/orcamento(\/|$)/.test(location.hash) && folhaObj) { folha = null; acaoAberta = null; fecharFolha(); }
    });

    return {
      mostrar(r, c = {}) {
        const outra = !r || r.area !== rota.area;
        if (outra) { acaoAberta = null; aviso = null; rascunho = {}; if (folha && folha.tipo === 'pedido') folha = null; }
        rota = r || { tela: 'orcamento' };
        ctx = c;
        // A folha segue o endereço: programa:<id> abre o programa, rem:<id> o remanejamento (com o parecer ou a decisão
        // já aberta para quem pode: é a porta de "Esperam a sua decisão"). Sem eles, a folha de programa/rem fecha.
        if (rota.programa) folha = { tipo: 'programa', id: rota.programa };
        else if (typeof rota.dea === 'string') {
          if (!folha || folha.tipo !== 'dea' || folha.id !== rota.dea) { deaAcao = null; if (!(avisoDea && avisoDea.texto === OK_DEA.abrir)) avisoDea = null; }
          folha = { tipo: 'dea', id: rota.dea };
        }
        else if (rota.rem) {
          const x = GC.registroOrcamento && GC.registroOrcamento.buscar(rota.rem);
          if (!folha || folha.tipo !== 'rem' || folha.id !== rota.rem) {
            folha = { tipo: 'rem', id: rota.rem };
            acaoAberta = x && pode('decidir', x) ? { id: x.id, tipo: 'decidir' } : x && pode('conferir', x) ? { id: x.id, tipo: 'conferir' } : null;
            if (acaoAberta) focarFolha = '.orc-form input';
          }
        } else if (folha && folha.tipo !== 'pedido' && folha.tipo !== 'dea-novo') { folha = null; fecharFolha(); }
        // A secretaria abriu a pasta: as decisões novas saem da caixa "Para fazer hoje".
        if (ctx.areas && GC.registroOrcamento) GC.registroOrcamento.daArea(ctx.areas[0]).filter((x) => x.vistoPelaPasta === false && x.area === ctx.areas[0]).forEach((x) => GC.registroOrcamento.marcarVisto(x.id));
        desenhar();
        // Trocar de secretaria começa do alto; abrir e fechar a folha não mexe na rolagem (js/app/telas.js a mantém).
        if (outra) el.scrollTop = 0;
        if (rota.remanejamentos || rota.rem) { const sec = el.querySelector('#orc-remanejamentos'); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' }); }
        if (rota.dea === true) { const sec = el.querySelector('#orc-dea'); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' }); }
      },
      // Depois de uma ação vinda de fora (a janela de confirmação, outra aba, o "Desfazer"): o recado de confirmar sai.
      atualizar: () => {
        if (aviso && aviso.texto === (GC.ERROS_FINANCAS || {}).confirmar) {
          const x = GC.registroOrcamento && GC.registroOrcamento.buscar(aviso.id);
          if (x && x.decididoEm) return depoisDeAgir({ ok: true }, x.id, `Decisão registrada: ${GC.STATUS_REMANEJAMENTO[x.status].toLowerCase()}.`);
        }
        return desenhar();
      },
    };
  };
})(window.GC = window.GC || {});
