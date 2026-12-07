(function (GC) {
  // Serviços do Portal do Cidadão, fase 2 (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // Telas na folha #p-folha, seção #aba-conta (js/portal-cidadao.js chama GC.criarPortalServicos e passa a rota):
  //   #/servicos/todos e #/servicos/<id>          carta de serviços (GC.CARTA_SERVICOS)
  //   #/agendar[/<servico>[/<unidade>]]            consulta na UBS ou atendimento no CRAS (GC.agendamentos)
  //   #/agendamentos/<protocolo>                   o agendamento, com "Cancelar"
  //   #/creche[/<protocolo>]                       fila da creche (GC.creche)
  //   #/iptu                                       cotas do IPTU de demonstração e 2ª via para imprimir
  //   #/matricula[/<protocolo>]                    pedido de vaga na rede municipal (GC.matriculas): a Secretaria de
  //                                                Educação responde no painel e a família vê a resposta aqui
  // E a seção #sec-agenda da página (GC.htmlAgendaPortal). Agendar, creche e IPTU pedem a conta (há uma pessoa por
  // trás do serviço); a carta e a agenda, não.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome) => `<i class="ti ti-${nome}" aria-hidden="true"></i>`;
  const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const diaCurto = (iso) => { const d = new Date(`${iso}T12:00:00Z`); return `${SEMANA[d.getUTCDay()]}, ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`; };
  const diaLongo = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const reais = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const nomeBairro = (id) => ((GC.data.bairros.find((b) => b.id === id) || {}).nome || '');

  // ---------- agenda de eventos (seção da página) ----------
  GC.htmlAgendaPortal = function () {
    const lista = GC.eventosPublicos ? GC.eventosPublicos({ dias: 30 }) : [];
    const cab = `<header class="p-secao-cab"><div><p class="p-rotulo">Agenda da cidade</p><h2 id="t-agenda">Eventos dos próximos 30 dias</h2></div></header>`;
    if (!lista.length) return `${cab}<p class="p-vazio">${ic('calendar-off')} Nenhum evento marcado nos próximos 30 dias.</p>`;
    const quando = (e) => (e.inicio === e.fim ? diaLongo(e.inicio) : `de ${diaCurto(e.inicio)} a ${diaCurto(e.fim)}`);
    return `${cab}<ul class="ps-eventos">${lista.map((e) => `<li class="p-card ps-evento">
        <p class="ps-evento-quando">${e.acontecendo ? `<span class="ps-agora">${ic('point-filled')} Acontecendo agora</span>` : ''}${ic('calendar-event')} ${esc(quando(e))}${e.horario ? ` · ${esc(e.horario)}` : ''}</p>
        <h3>${esc(e.nome)} <small>${esc(e.tipoNome)}</small></h3>
        <p>${ic('map-pin')} ${esc(e.local.nome)}${e.local.bairro ? ` · ${esc(e.local.bairro)}` : ''}</p>
        <p class="ps-dica">${ic('bulb')} ${esc(e.dica)}</p></li>`).join('')}</ul>`;
  };

  // A página para imprimir: marca d'água e linha digitável toda em zeros. Abre em outra janela.
  GC.htmlSegundaViaIptu = function (i, q, cidade = (GC.cidade && GC.cidade.nome) || 'Vila Dourada') {
    const zeros = '00000.00000 00000.000000 00000.000000 0 00000000000000';
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>2ª via do IPTU · demonstração</title>
      <style>body{font-family:system-ui,sans-serif;margin:32px;color:#14161c;position:relative}h1{font-size:20px;margin:0 0 4px}.marca{position:fixed;inset:0;display:grid;place-items:center;pointer-events:none;font-size:56px;font-weight:700;color:rgba(229,72,77,.16);transform:rotate(-24deg);text-align:center}
      table{border-collapse:collapse;width:100%;margin:16px 0}td,th{border:1px solid #bbb;padding:8px;text-align:left}.linha{font-family:monospace;font-size:18px;letter-spacing:1px;padding:12px;border:1px dashed #888;margin:12px 0}.aviso{color:#c9353a;font-weight:700}</style></head>
      <body><div class="marca">DEMONSTRAÇÃO<br>SEM VALOR</div>
      <h1>Prefeitura de ${esc(cidade)} · IPTU ${esc(i.ano)}</h1><p class="aviso">Documento de demonstração. Não pague: não tem valor.</p>
      <table><tr><th>Inscrição</th><td>${esc(i.inscricao)}</td><th>Cota</th><td>${q.n}ª de 10</td></tr>
      <tr><th>Endereço</th><td>${esc(i.endereco)}</td><th>Vencimento</th><td>${esc(q.vencimento.split('-').reverse().join('/'))}</td></tr>
      <tr><th>Valor</th><td colspan="3">${esc(reais(q.valor))}</td></tr></table>
      <p>Linha digitável</p><div class="linha">${zeros}</div>
      <script>window.onload=function(){window.print()}<\/script></body></html>`;
  };

  // ctx: { $, toast, bairroAtual, aoMudar }
  GC.criarPortalServicos = function (ctx) {
    const { $, toast } = ctx;
    const conta = () => (GC.contaCidadao ? GC.contaCidadao.atual() : null);
    const ag = GC.agendamentos;
    const cr = GC.creche;
    const el = () => $('aba-conta');
    let rota = [];
    let form = null; // agendar: { servico, unidade, dia, horario, erro }
    let feito = null; // protocolo recém-marcado (para a tela de confirmação)
    let formMat = null; // matrícula: { tipo, etapa, bairro, escola1, escola2, transporte, aee, erro }

    const cab = (titulo, sub, extra = '') => `<div class="p-cab">${extra}<h1 id="t-folha" tabindex="-1">${esc(titulo)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
    const pedirConta = (oQue) => `<section class="p-card ps-entrar"><p>${ic('user-circle')} Para ${esc(oQue)}, entre com a conta da Prefeitura. Há uma pessoa por trás deste serviço.</p>
      <a class="p-btn" href="#/entrar">${ic('login-2')} Entrar</a></section>`;
    const voltarServicos = `<p><a class="p-link" href="#/servicos/todos">${ic('arrow-left')} Todos os serviços</a></p>`;

    // ---------- carta de serviços ----------
    function htmlTodos() {
      const comAcao = GC.CARTA_SERVICOS.filter((s) => s.acao);
      const semAcao = GC.CARTA_SERVICOS.filter((s) => !s.acao);
      const item = (s) => `<li><a class="p-servico" href="#/servicos/${esc(s.id)}"><span class="p-servico-ic">${ic(s.icone)}</span><span>${esc(s.nome)}<small>${esc(s.oQueE)}</small></span>${ic('arrow-right')}</a></li>`;
      return `${cab('Carta de serviços', 'O que a Prefeitura oferece, quem pode pedir, os documentos, o prazo e onde ir.')}
        <section class="p-card"><h2>${ic('device-mobile')} Pelo portal</h2><ul class="p-servicos ps-carta">${comAcao.map(item).join('')}</ul></section>
        <section class="p-card"><h2>${ic('building')} Nas unidades da Prefeitura</h2><ul class="p-servicos ps-carta">${semAcao.map(item).join('')}</ul></section>`;
    }
    function htmlServico(id) {
      const s = GC.servicoDaCarta(id);
      if (!s) return `${cab('Serviço não encontrado', '')}${voltarServicos}`;
      const linha = (rot, v) => `<div><dt>${esc(rot)}</dt><dd>${v}</dd></div>`;
      return `${cab(s.nome, s.oQueE, `<p class="pp-tipo">${ic(s.icone)} Carta de serviços</p>`)}
        <section class="p-card"><dl class="ps-ficha">
          ${linha('Quem pode pedir', esc(s.quem))}
          ${linha('Documentos', `<ul>${s.documentos.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`)}
          ${linha('Prazo', esc(s.prazo))}
          ${linha('Custo', esc(s.custo))}
          ${linha('Onde e como', esc(s.onde))}
        </dl>${s.acao && s.id !== 'beneficios' ? `<a class="p-btn" href="${esc(s.acao)}">Fazer pelo portal</a>` : ''}</section>
        ${s.id === 'remedio' ? htmlOndeTemRemedio() : s.id === 'beneficios' ? htmlSimularBeneficios() : ''}
        <p class="pc-privacidade">${ic('info-circle')} Carta de serviços conforme a Lei 13.460 (direitos do usuário do serviço público).</p>
        ${voltarServicos}`;
    }

    // ---------- agendar ----------
    const servicoDe = (id) => GC.SERVICOS_AGENDA[id];
    function htmlAgendamento(a, { comCancelar = true } = {}) {
      const s = servicoDe(a.servico);
      const u = GC.unidadeDeAgenda(a.servico, a.unidadeId) || { nome: a.unidadeId, bairroId: null };
      const carta = GC.servicoDaCarta(s.carta);
      return `<section class="p-card ps-ag">
          <p class="ps-ag-quando">${ic('calendar-time')} <b>${esc(diaLongo(a.dia))}, às ${esc(a.horario.replace(':', 'h'))}</b></p>
          <p>${ic(s.icone)} ${esc(s.nome)} · ${esc(u.nome)}${u.bairroId ? ` (${esc(nomeBairro(u.bairroId))})` : ''}</p>
          <p><span class="pc-chip ${a.situacao === 'marcado' ? 'na_secretaria' : a.situacao === 'realizado' ? 'encerrada' : ''}">${esc(GC.SITUACOES_AGENDAMENTO[a.situacao])}</span> Protocolo ${esc(a.protocolo)}</p>
          ${carta ? `<p class="ps-docs">${ic('id')} Leve: ${esc(carta.documentos.join(', '))}.</p>` : ''}
          ${comCancelar && ag.aberto(a) ? `<button type="button" class="p-btn p-btn-sec" data-ps-cancelar="${esc(a.protocolo)}">${ic('calendar-x')} Cancelar e liberar a vaga</button>` : ''}
        </section>`;
    }
    function htmlAgendar() {
      const c = conta();
      const servico = servicoDe(rota[1]) ? rota[1] : null;
      if (!servico) {
        return `${cab('Agendar atendimento', 'Escolha o que você quer marcar.')}
          <section class="p-card"><ul class="p-servicos">${Object.entries(GC.SERVICOS_AGENDA).map(([id, s]) => `<li><a class="p-servico" href="#/agendar/${id}"><span class="p-servico-ic">${ic(s.icone)}</span><span>${esc(s.nome)}<small>${esc(GC.servicoDaCarta(s.carta).onde)}</small></span>${ic('arrow-right')}</a></li>`).join('')}</ul></section>
          ${c ? '' : pedirConta('marcar')}${voltarServicos}`;
      }
      const s = servicoDe(servico);
      if (!c) return `${cab(s.nome, GC.servicoDaCarta(s.carta).oQueE)}${pedirConta('marcar')}${voltarServicos}`;
      if (feito) {
        const a = ag.buscar(feito);
        return `${cab('Atendimento marcado', 'Você recebe um lembrete aqui no portal na véspera.')}${a ? htmlAgendamento(a, { comCancelar: false }) : ''}
          <div class="pp-pe"><a class="p-btn p-btn-sec" href="#/conta">Minha conta</a><a class="p-btn" href="#/agendamentos/${esc(feito)}">Ver o agendamento</a></div>`;
      }
      const jaTem = ag.abertoDaConta(c.id, servico);
      if (jaTem) return `${cab(s.nome, `Você já tem um atendimento marcado. Para marcar outro, cancele este antes.`)}${htmlAgendamento(jaTem)}${voltarServicos}`;
      if (!form || form.servico !== servico) form = { servico, unidade: null, dia: null, horario: null, erro: '' };
      if (rota[2] && GC.unidadeDeAgenda(servico, rota[2])) form.unidade = rota[2];
      const unidades = s.unidades().slice().sort((a, b) => (b.bairroId === c.bairroId) - (a.bairroId === c.bairroId) || a.nome.localeCompare(b.nome, 'pt-BR'));
      const dias = GC.diasDeAgenda(10);
      const passoUnidade = `<fieldset class="ps-escolha"><legend>1. Onde?</legend><div class="ps-opcoes">${unidades.map((u) => {
        const livres = dias.reduce((n, d) => n + ag.vagasNoDia(servico, u.id, d), 0);
        return `<label class="po-tipo"><input type="radio" name="unidade" value="${esc(u.id)}"${form.unidade === u.id ? ' checked' : ''} data-ps="unidade"><span>${ic('building-hospital')} <span>${esc(u.nome)}<small>${esc(nomeBairro(u.bairroId))}${u.bairroId === c.bairroId ? ' · seu bairro' : ''} · ${livres} ${livres === 1 ? 'vaga' : 'vagas'} em 10 dias</small></span></span></label>`;
      }).join('')}</div></fieldset>`;
      const passoDia = form.unidade ? `<fieldset class="ps-escolha"><legend>2. Que dia?</legend><div class="ps-dias">${dias.map((d) => {
        const n = ag.vagasNoDia(servico, form.unidade, d);
        return `<label class="ps-dia${n ? '' : ' cheio'}"><input type="radio" name="dia" value="${d}"${form.dia === d ? ' checked' : ''}${n ? '' : ' disabled'} data-ps="dia"><span><b>${esc(diaCurto(d))}</b><small>${n ? `${n} ${n === 1 ? 'vaga' : 'vagas'}` : 'sem vaga'}</small></span></label>`;
      }).join('')}</div></fieldset>` : '';
      const passoHora = form.unidade && form.dia ? `<fieldset class="ps-escolha"><legend>3. Que horário?</legend>
        <div class="ps-horas" role="radiogroup" aria-label="Horários livres em ${esc(diaCurto(form.dia))}">${ag.vagas(servico, form.unidade, form.dia).map((h) => `<label class="ps-hora${h.livres ? '' : ' cheio'}"><input type="radio" name="horario" value="${h.horario}"${form.horario === h.horario ? ' checked' : ''}${h.livres ? '' : ' disabled'} data-ps="horario"><span>${h.horario.replace(':', 'h')}</span></label>`).join('')}</div></fieldset>` : '';
      return `${cab(s.nome, `Escolha a ${s.unidadeNome}, o dia e o horário. Uma consulta marcada por vez.`, `<p class="pp-tipo">${ic(s.icone)} Agendar</p>`)}
        <section class="p-card">${passoUnidade}${passoDia}${passoHora}
          <p class="po-privacidade">${ic('lock')} <span>A ${esc(s.unidadeNome)} recebe o seu horário. No painel da Prefeitura aparece só quantos foram agendados no dia, nunca o seu nome. <a class="p-link" href="privacidade.html">Ver a política de privacidade</a></span></p>
          <p class="pp-erro" role="alert">${esc(form.erro)}</p>
          <div class="pp-pe"><a class="p-btn p-btn-sec" href="#/agendar">${ic('arrow-left')} Voltar</a><button type="button" class="p-btn" data-ps="marcar">${ic('calendar-plus')} Marcar</button></div></section>`;
    }
    function htmlUmAgendamento(protocolo) {
      const a = ag.buscar(protocolo);
      const c = conta();
      if (!a || !c || a.contaId !== c.id) return `${cab('Agendamento não encontrado', 'Entre com a conta que marcou o atendimento.')}<p><a class="p-link" href="#/conta">${ic('arrow-left')} Minha conta</a></p>`;
      return `${cab(`Protocolo ${a.protocolo}`, '')}${htmlAgendamento(a)}<p><a class="p-link" href="#/conta">${ic('arrow-left')} Minha conta</a></p>`;
    }

    // ---------- creche ----------
    function htmlCreche() {
      const c = conta();
      const carta = GC.servicoDaCarta('creche');
      if (!c) return `${cab('Vaga na creche', carta.oQueE)}${pedirConta('pôr a criança na fila')}${voltarServicos}`;
      const cmeis = GC.cmeisCreche();
      const minhas = cr.daConta(c.id).filter(cr.aberta);
      const htmlInscricao = (i) => {
        const p = cr.posicao(i.protocolo);
        const nome = (id) => (cmeis.find((x) => x.id === id) || { nome: id }).nome;
        return `<section class="p-card ps-creche">
          <p class="ps-posicao"><b>${p ? `${p.posicao}º` : '—'}</b> <span>na fila do ${esc(nome(i.cmeis[0]))}<small>${GC.FAIXAS_CRECHE[i.faixa].nome} (${GC.FAIXAS_CRECHE[i.faixa].idade}) · protocolo ${esc(i.protocolo)}</small></span></p>
          ${p ? `<p class="p-dica">A fila do CMEI tinha ${p.filaOficial} ${p.filaOficial === 1 ? 'criança' : 'crianças'} antes das inscrições pelo portal${p.doPortalAntes ? `, e ${p.doPortalAntes} se ${p.doPortalAntes === 1 ? 'inscreveu' : 'inscreveram'} pelo portal antes de você` : ''}. Quando a vaga sair, avisamos aqui.</p>` : ''}
          ${i.cmeis.length > 1 ? `<p>Também escolheu: ${esc(i.cmeis.slice(1).map(nome).join(', '))}.</p>` : ''}
          <button type="button" class="p-btn p-btn-sec" data-ps-desistir="${esc(i.protocolo)}">${ic('x')} Sair da fila</button></section>`;
      };
      const pessoa = (GC.data.cidadaos || []).find((p) => p.id === c.id);
      const faixaPadrao = pessoa && pessoa.crianca ? pessoa.crianca.faixa : '';
      const opcoes = (k) => `<label class="p-campo">${k + 1}ª opção${k ? ' (opcional)' : ''} <select name="cmei${k}"${k ? '' : ' required'}><option value="">${k ? 'Nenhuma' : 'Escolha…'}</option>${cmeis.map((x) => `<option value="${esc(x.id)}">${esc(x.nome)} · ${esc(nomeBairro(x.bairroId))}</option>`).join('')}</select></label>`;
      return `${cab('Vaga na creche', 'Inscrição na fila dos CMEIs (Centros Municipais de Educação Infantil), para crianças de até 3 anos.')}
        ${minhas.map(htmlInscricao).join('')}
        <section class="p-card"><h2>${ic('baby-carriage')} ${minhas.length ? 'Inscrever outra criança' : 'Inscrever na fila'}</h2>
          <form class="pc-form" data-ps-form="creche">
            <fieldset class="po-tipos"><legend>Idade da criança</legend>${Object.entries(GC.FAIXAS_CRECHE).map(([id, f]) => `<label class="po-tipo"><input type="radio" name="faixa" value="${id}" required${faixaPadrao === id ? ' checked' : ''}><span>${esc(f.nome)} <small>${esc(f.idade)}</small></span></label>`).join('')}</fieldset>
            ${Array.from({ length: Math.min(GC.MAX_CMEIS_CRECHE, Math.max(1, cmeis.length)) }, (_, k) => opcoes(k)).join('')}
            <p class="po-privacidade">${ic('lock')} <span>Não pedimos o nome nem a data de nascimento da criança: a idade basta para a fila. Os documentos ficam para a matrícula, quando a vaga sair.</span></p>
            <p class="pp-erro" role="alert"></p>
            <button type="submit" class="p-btn">${ic('send')} Entrar na fila</button>
          </form></section>
        ${voltarServicos}`;
    }

    // ---------- matrícula ----------
    const M = () => GC.matriculasRede;
    const dataBr = (iso) => { const [, m, d] = iso.split('-'); return `${+d}/${m}`; };
    const escolaNome = (id) => ((GC.data.educacao.escolas || []).find((e) => e.id === id) || { nome: id }).nome;
    const lugarEscola = (e) => e.distrito || nomeBairro(e.bairroId);
    const TXT_PEDIDO = {
      recebido: ['na_secretaria', 'Esperando resposta', (p) => `A Secretaria de Educação recebeu o pedido e responde em até 2 dias úteis, aqui no portal.`],
      documento: ['respondida', 'Falta um documento', (p) => `Falta: ${p.documento || 'um documento'}. Leve na secretaria da ${escolaNome(p.opcoes[0])} para seguir com o pedido.`],
      vaga_confirmada: ['encerrada', 'Vaga confirmada', (p) => `A vaga está garantida na ${escolaNome(p.escolaId)}. Leve os documentos na secretaria da escola para concluir a matrícula.`],
      outra_escola: ['respondida', 'Vaga em outra escola', (p) => `A 1ª opção não tem vaga. A Secretaria oferece vaga na ${escolaNome(p.escolaId)}: leve os documentos lá para aceitar.`],
      lista_espera: ['', 'Lista de espera', (p) => `A ${escolaNome(p.opcoes[0])} está sem vaga agora. O pedido fica na lista de espera e avisamos aqui quando abrir.`],
      cancelado: ['', 'Cancelado', () => 'Este pedido foi cancelado.'],
    };
    function htmlPedidoMatricula(p, { comDesistir = true } = {}) {
      const et = M().etapaDe(p.etapa);
      const [cls, rot, txt] = TXT_PEDIDO[p.situacao] || TXT_PEDIDO.recebido;
      const docs = p.situacao === 'vaga_confirmada' || p.situacao === 'outra_escola' ? GC.servicoDaCarta('matricula').documentos.filter((d) => p.tipo === 'transferencia' || !/transfer/i.test(d)) : null;
      return `<section class="p-card ps-matricula">
          <p class="ps-ag-quando">${ic('school')} <b>${esc(et ? `${et.nome} (${et.idade})` : p.etapa)}${p.tipo === 'transferencia' ? ' · transferência' : ''}</b></p>
          <p class="ps-mt-sit"><span class="pc-chip ${cls}">${esc(rot)}</span> Protocolo ${esc(p.protocolo)}</p>
          <p>${esc(txt(p))}</p>
          ${docs ? `<p class="ps-docs">${ic('id')} Leve: ${esc(docs.join(', '))}.</p>` : ''}
          <p class="p-dica">1ª opção: ${esc(escolaNome(p.opcoes[0]))}${p.opcoes[1] ? ` · 2ª: ${esc(escolaNome(p.opcoes[1]))}` : ''}${p.transporte ? ' · precisa de transporte escolar' : ''}</p>
          ${comDesistir && ['recebido', 'documento', 'lista_espera'].includes(p.situacao) ? `<button type="button" class="p-btn p-btn-sec" data-ps-mt-desistir="${esc(p.protocolo)}">${ic('x')} Desistir do pedido</button>` : ''}
        </section>`;
    }
    function htmlMatricula() {
      const c = conta();
      const carta = GC.servicoDaCarta('matricula');
      if (!M() || !GC.matriculas) return `${cab('Matrícula', carta.oQueE)}${voltarServicos}`;
      const cal = M().calendario();
      const calHtml = `<section class="p-card ps-mt-cal"><h2>${ic('calendar')} Matrícula ${cal.ano}</h2>
          <ol class="ps-mt-passos">
            <li><b>Já estuda na rede?</b> Renove na própria escola até ${esc(dataBr(cal.renovacao.ate))}.</li>
            <li><b>Vaga nova ou transferência:</b> peça aqui de ${esc(dataBr(cal.nova.de))} a ${esc(dataBr(cal.nova.ate))}. A Secretaria responde pelo portal.</li>
            <li><b>Aulas</b> começam em ${esc(dataBr(cal.aulas))}.</li>
          </ol>
          <p class="pc-aviso">${ic('info-circle')} Datas de exemplo da demonstração: a Secretaria de Educação publica o calendário oficial.</p></section>`;
      if (!c) return `${cab('Matrícula na rede municipal', 'Pedido de vaga em creche, pré-escola, ensino fundamental ou EJA.')}${calHtml}${pedirConta('pedir a vaga')}${voltarServicos}`;
      const meus = GC.matriculas.daConta(c.id).filter((p) => p.situacao !== 'cancelado');
      if (feito && rota[0] === 'matricula') {
        const p = GC.matriculas.buscar(feito);
        return `${cab('Pedido enviado', 'Guarde o protocolo: a resposta chega aqui e na sua conta.')}${p ? htmlPedidoMatricula(p, { comDesistir: false }) : ''}
          <div class="pp-pe"><a class="p-btn p-btn-sec" href="#/conta">Minha conta</a><a class="p-btn" href="#/matricula/${esc(feito)}">Acompanhar o pedido</a></div>`;
      }
      if (!formMat) formMat = { tipo: 'nova', etapa: null, bairro: c.bairroId || '', escola1: '', escola2: '', transporte: false, aee: false, erro: '' };
      const f = formMat;
      const vs = Object.fromEntries(M().vagas({}).map((v) => [v.escolaId, v]));
      const etapaHtml = `<fieldset class="po-tipos"><legend>1. Para qual etapa?</legend>${M().ETAPAS.map((et) => `<label class="po-tipo"><input type="radio" name="etapa" value="${et.id}" data-ps="mt-etapa"${f.etapa === et.id ? ' checked' : ''}><span>${esc(et.nome)} <small>${esc(et.idade)}</small></span></label>`).join('')}</fieldset>`;
      let resto = '';
      if (f.etapa === 'creche') {
        resto = `<div class="ps-mt-creche"><p>${ic('baby-carriage')} A creche (até 3 anos) tem fila por unidade: a vaga sai pela ordem da fila. A inscrição é pelo portal, sem o nome da criança.</p>
          <a class="p-btn" href="#/creche">${ic('baby-carriage')} Entrar na fila da creche</a></div>`;
      } else if (f.etapa) {
        const lista = M().escolasPara(f.etapa, f.bairro || c.bairroId).slice(0, 14);
        const rot = (e) => { const v = vs[e.id]; const st = !v ? '' : v.situacao === 'falta' ? ' · muito procurada' : v.situacao === 'apertada' ? ' · poucas vagas' : ' · tem vaga'; return `${e.nome} · ${lugarEscola(e)}${st}`; };
        const sel = (nome, k, atual) => `<label class="p-campo">${k ? '2ª opção (opcional)' : '1ª opção'} <select name="${nome}" data-ps="mt-${nome}"><option value="">${k ? 'Nenhuma' : 'Escolha…'}</option>${lista.map((e) => `<option value="${esc(e.id)}"${atual === e.id ? ' selected' : ''}>${esc(rot(e))}</option>`).join('')}</select></label>`;
        resto = `<fieldset class="ps-escolha"><legend>2. Onde a família mora?</legend>
            <label class="p-campo">Bairro ou localidade <select name="bairro" data-ps="mt-bairro">${GC.data.bairros.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((b) => `<option value="${esc(b.id)}"${(f.bairro || c.bairroId) === b.id ? ' selected' : ''}>${esc(b.nome)}</option>`).join('')}</select></label></fieldset>
          <fieldset class="ps-escolha"><legend>3. Quais escolas? <small>da mais perto para a mais longe</small></legend>${sel('escola1', 0, f.escola1)}${sel('escola2', 1, f.escola2)}</fieldset>
          <fieldset class="ps-escolha"><legend>4. Mais alguma coisa?</legend>
            <label class="ps-check"><input type="checkbox" name="transporte" data-ps="mt-check"${f.transporte ? ' checked' : ''}> Precisa de transporte escolar (mora longe da escola ou na zona rural)</label>
            <label class="ps-check"><input type="checkbox" name="aee" data-ps="mt-check"${f.aee ? ' checked' : ''}> A criança tem deficiência ou precisa de atendimento educacional especializado</label></fieldset>
          <p class="po-privacidade">${ic('lock')} <span>Não pedimos o nome da criança agora. A escola confere os documentos quando a vaga for confirmada: ${esc(carta.documentos.join(', ').toLowerCase())}. <a class="p-link" href="privacidade.html">Privacidade</a></span></p>`;
      }
      return `${cab('Matrícula na rede municipal', 'Pedido de vaga para quem ainda não estuda na rede ou vem de outra escola.', `<p class="pp-tipo">${ic('school')} Educação</p>`)}
        ${meus.map((p) => htmlPedidoMatricula(p)).join('')}
        ${calHtml}
        <section class="p-card"><h2>${ic('school')} ${meus.length ? 'Pedir vaga para outra criança' : 'Pedir a vaga'}</h2>
          <form class="pc-form" data-ps-form="matricula" novalidate>
            <fieldset class="po-tipos"><legend>É vaga nova ou transferência?</legend>
              <label class="po-tipo"><input type="radio" name="tipo" value="nova" data-ps="mt-tipo"${f.tipo === 'nova' ? ' checked' : ''}><span>Vaga nova <small>primeira vez na rede municipal</small></span></label>
              <label class="po-tipo"><input type="radio" name="tipo" value="transferencia" data-ps="mt-tipo"${f.tipo === 'transferencia' ? ' checked' : ''}><span>Transferência <small>vem de outra escola ou cidade</small></span></label></fieldset>
            ${etapaHtml}${resto}
            <p class="pp-erro" role="alert">${esc(f.erro)}</p>
            ${f.etapa && f.etapa !== 'creche' ? `<button type="submit" class="p-btn">${ic('send')} Pedir a vaga</button>` : ''}
          </form></section>
        ${voltarServicos}`;
    }
    function htmlUmPedidoMatricula(protocolo) {
      const c = conta();
      const p = GC.matriculas ? GC.matriculas.buscar(protocolo) : null;
      if (!p || !c || p.contaId !== c.id) return `${cab('Pedido não encontrado', 'Entre com a conta que fez o pedido de vaga.')}<p><a class="p-link" href="#/matricula">${ic('arrow-left')} Matrícula</a></p>`;
      return `${cab(`Protocolo ${p.protocolo}`, 'Pedido de vaga na rede municipal')}${htmlPedidoMatricula(p)}<p><a class="p-link" href="#/matricula">${ic('arrow-left')} Matrícula</a></p>`;
    }

    // ---------- IPTU ----------
    const SIT_COTA = { paga: 'Paga', atrasada: 'Em atraso', a_vencer: 'A vencer' };
    function htmlIptu() {
      const c = conta();
      if (!c) return `${cab('2ª via do IPTU', GC.servicoDaCarta('iptu').oQueE)}${pedirConta('ver o IPTU do seu imóvel')}${htmlRefis(null)}${voltarServicos}`;
      const i = GC.iptuDemo(c.id);
      return `${cab('IPTU do seu imóvel', 'IPTU é o Imposto Predial e Territorial Urbano, pago todo ano por quem tem casa ou terreno na cidade.', `<p class="pc-selo">${ic('presentation')} Demonstração · sem valor</p>`)}
        <section class="p-card"><dl class="ps-ficha">
          <div><dt>Inscrição</dt><dd>${esc(i.inscricao)}</dd></div><div><dt>Endereço</dt><dd>${esc(i.endereco)}</dd></div>
          <div><dt>Valor de ${esc(i.ano)}</dt><dd>${esc(reais(i.valorAno))} em 10 cotas</dd></div>
          <div><dt>Situação</dt><dd>${i.pagas} pagas${i.atrasadas ? ` · <b class="ps-atraso">${i.atrasadas} em atraso</b>` : ''}${i.aVencer ? ` · ${i.aVencer} a vencer` : ''}</dd></div></dl></section>
        <section class="p-card"><h2>${ic('receipt')} Cotas</h2>
          <table class="ps-cotas"><thead><tr><th scope="col">Cota</th><th scope="col">Vencimento</th><th scope="col">Valor</th><th scope="col">Situação</th><th scope="col"><span class="p-so-leitor">2ª via</span></th></tr></thead>
          <tbody>${i.cotas.map((q) => `<tr class="${q.situacao}"><th scope="row">${q.n}ª</th><td>${esc(q.vencimento.split('-').reverse().join('/'))}</td><td>${esc(reais(q.valor))}</td><td>${esc(SIT_COTA[q.situacao])}</td>
            <td>${q.situacao === 'paga' ? '' : `<button type="button" class="p-link" data-ps-2via="${q.n}">${ic('printer')} 2ª via</button>`}</td></tr>`).join('')}</tbody></table>
          <p class="pc-aviso">${ic('alert-circle')} Esta é uma demonstração: a 2ª via sai com a marca "DEMONSTRAÇÃO · SEM VALOR" e o código de barras zerado. O portal não recebe pagamentos.</p></section>
        ${htmlRefis(i)}
        ${voltarServicos}`;
    }
    // ---------- remédio no posto, simular benefícios e Refis do IPTU (fase 5 das melhorias da versão da Clara) ----------
    // Remédio: "Onde tem hoje", pelas farmácias das UBS de GC.medicamentos (o mesmo estoque do painel).
    const ESTOQUE = { ruptura: ['falta', 'Em falta'], critico: ['pouco', 'Tem pouco'] };
    let remedioSel = null;
    function htmlOndeTemRemedio() {
      if (!GC.medicamentos) return '';
      const r = GC.medicamentos.resumo();
      if (!r.itens.length) return '';
      const sel = r.itens.some((x) => x.id === remedioSel) ? remedioSel : r.itens.slice().sort((a, b) => a.nome.localeCompare(b.nome))[0].id;
      const linhas = r.farmacias.map((f) => {
        const it = f.itens.find((x) => x.id === sel);
        const [cls, rot] = ESTOQUE[it.situacao] || ['tem', 'Tem'];
        return `<li><span><b>${esc(f.nome)}</b><br><small>${esc(nomeBairro(f.bairroId))}</small></span><span class="ps-estoque ${cls}">${rot}</span></li>`;
      });
      return `<section class="p-card"><h2>${ic('map-pin')} Onde tem hoje</h2>
        <label class="pc-campo">Qual remédio? <select data-ps="remedio">${r.itens.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map((x) => `<option value="${esc(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
        <ul class="ps-remedio-lista" aria-live="polite">${linhas.join('')}</ul>
        <p class="pc-privacidade">${ic('info-circle')} O estoque de agora, nas farmácias das UBS. Leve a receita; se acabar até você chegar, a farmácia indica outra unidade.</p></section>`;
    }
    // Benefícios: a conta de GC.simularBeneficios, sem guardar nada. Termina no agendamento do CRAS.
    let simulacao = null;
    function htmlSimularBeneficios() {
      const v = (simulacao && simulacao.casa) || {};
      const num = (nome, rot, min, val) => `<label>${rot}<input type="number" name="${nome}" min="${min}" step="1" inputmode="numeric" value="${esc(val == null ? '' : val)}"${nome === 'pessoas' ? ' required' : ''}></label>`;
      const res = simulacao ? `<ul class="ps-resultado" aria-live="polite">${simulacao.r.itens.map((x) => `<li class="${x.elegivel ? 'sim' : ''}"><b>${x.elegivel ? ic('circle-check') : ic('circle-minus')} ${esc(x.nome)}: ${x.elegivel ? 'vale pedir' : 'pela conta, não'}${x.valor ? ` (cerca de ${esc(reais(x.valor))} por mês)` : ''}</b><small>${esc(x.porque)}</small></li>`).join('')}</ul>
        <p class="pc-aviso">${ic('alert-circle')} Conta de orientação com valores de referência da demonstração. Quem decide é o CRAS, com o Cadastro Único.</p>
        <a class="p-btn" href="#/agendar/cras_atendimento">${ic('calendar-plus')} Marcar atendimento no CRAS</a>` : '';
      return `<section class="p-card"><h2>${ic('calculator')} Fazer a conta</h2>
        <form data-ps-form="beneficios" novalidate data-validar>
          <div class="ps-sim">${num('pessoas', 'Pessoas na casa', 1, v.pessoas)}${num('renda', 'Renda da casa por mês (R$)', 0, v.renda)}${num('criancas0a6', 'Crianças até 6 anos', 0, v.criancas0a6)}${num('criancas7a17', 'Crianças e jovens de 7 a 17', 0, v.criancas7a17)}
            <label class="ps-check"><input type="checkbox" name="gestante"${v.gestante ? ' checked' : ''}> Tem gestante na casa</label>
            <label class="ps-check"><input type="checkbox" name="idosoOuDeficiencia"${v.idosoOuDeficiencia ? ' checked' : ''}> Tem idoso de 65 anos ou mais, ou pessoa com deficiência</label></div>
          <button type="submit" class="p-btn">${ic('calculator')} Ver os benefícios</button>
          <p class="pc-privacidade">${ic('lock')} Nada do que você digita é guardado nem enviado.</p>
        </form>${res}</section>`;
    }
    // Refis: com conta, as cotas em atraso do IPTU de demonstração; sem conta, o valor que a pessoa digitar.
    let refisValor = null;
    function htmlRefis(i) {
      const atrasadas = i ? i.cotas.filter((q) => q.situacao === 'atrasada') : [];
      const hoje = (GC.relogio && GC.relogio.hoje) || new Date().toISOString().slice(0, 10);
      const meses = (q) => Math.max(1, Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${q.vencimento}T12:00:00Z`)) / (30.4 * 86400000)));
      const principal = atrasadas.length ? atrasadas.reduce((s, q) => s + q.valor, 0) : refisValor;
      const mesesAtraso = atrasadas.length ? Math.round(atrasadas.reduce((s, q) => s + meses(q), 0) / atrasadas.length) : 6;
      if (i && !atrasadas.length) return `<section class="p-card"><h2>${ic('discount')} Refis do IPTU</h2><p>Nenhuma cota em atraso: não há o que negociar.</p></section>`;
      const r = principal ? GC.simularRefis(principal, mesesAtraso) : null;
      const tabela = r ? `<table class="ps-refis"><thead><tr><th scope="col">Como pagar</th><th scope="col">Desconto em multa e juros</th><th scope="col">Total</th><th scope="col">Parcela</th></tr></thead>
        <tbody>${r.opcoes.map((o) => `<tr><td>${o.parcelas === 1 ? 'À vista' : `Em ${o.parcelas} vezes`}</td><td>${o.desconto}%</td><td>${esc(reais(o.total))}</td><td>${esc(reais(o.parcela))}</td></tr>`).join('')}</tbody></table>
        <p class="pc-privacidade">Sem o Refis: ${esc(reais(r.semRefis))} (multa de ${esc(reais(r.multa))} e juros de ${esc(reais(r.juros))}, ${r.mesesAtraso} ${r.mesesAtraso === 1 ? 'mês' : 'meses'} de atraso em média).</p>` : '';
      return `<section class="p-card"><h2>${ic('discount')} Refis do IPTU</h2>
        ${atrasadas.length ? `<p>${atrasadas.length === 1 ? 'Uma cota em atraso' : `${atrasadas.length} cotas em atraso`}: ${esc(reais(principal))} sem multa e juros.</p>` : `<form data-ps-form="refis" novalidate data-validar><div class="ps-sim"><label>Valor em atraso (R$)<input type="number" name="valor" min="1" step="0.01" inputmode="decimal" required value="${esc(refisValor || '')}"></label></div><button type="submit" class="p-btn">${ic('calculator')} Simular o Refis</button></form>`}
        ${tabela}<p class="pc-aviso">${ic('alert-circle')} Simulação da demonstração: o Refis de verdade é feito no atendimento da Prefeitura.</p></section>`;
    }

    // ---------- desenho e eventos ----------
    function htmlAtual() {
      const [r0, r1] = rota;
      if (r0 === 'servicos') return r1 === 'todos' ? htmlTodos() : htmlServico(decodeURIComponent(r1 || ''));
      if (r0 === 'agendar') return htmlAgendar();
      if (r0 === 'agendamentos') return htmlUmAgendamento(decodeURIComponent(r1 || '').toUpperCase());
      if (r0 === 'creche') return htmlCreche();
      if (r0 === 'iptu') return htmlIptu();
      if (r0 === 'matricula') return r1 ? htmlUmPedidoMatricula(decodeURIComponent(r1).toUpperCase()) : htmlMatricula();
      return '';
    }
    // A seção #aba-conta é dividida com js/portal-conta.js: só desenha quem mostrou por último (data-dono).
    function desenhar(focar) {
      const raiz = el();
      if (raiz.dataset.dono !== 'servicos') return;
      raiz.innerHTML = htmlAtual();
      ligar(raiz);
      if (focar) { const t = $('t-folha'); if (t) t.focus({ preventScroll: true }); const caixa = raiz.closest('.p-folha-caixa'); if (caixa) caixa.scrollTop = 0; }
    }
    const MOTIVOS = { sem_vaga: 'Esse horário acabou de ser ocupado. Escolha outro.', ja_tem: 'Você já tem um atendimento marcado neste serviço.', dia: 'Escolha um dia da lista.', horario: 'Escolha um horário.', unidade: 'Escolha a unidade.', conta: 'Entre com a conta da Prefeitura.' };
    function ligar(raiz) {
      const q = (s) => raiz.querySelector(s);
      raiz.querySelectorAll('[data-ps="unidade"]').forEach((r) => { r.onchange = () => { form.unidade = r.value; form.dia = null; form.horario = null; form.erro = ''; desenhar(false); }; });
      raiz.querySelectorAll('[data-ps="dia"]').forEach((r) => { r.onchange = () => { form.dia = r.value; form.horario = null; form.erro = ''; desenhar(false); const h = q('[data-ps="horario"]:not([disabled])'); if (h) h.focus(); }; });
      raiz.querySelectorAll('[data-ps="horario"]').forEach((r) => { r.onchange = () => { form.horario = r.value; if (form.erro) { form.erro = ''; const e = q('.pp-erro'); if (e) e.textContent = ''; } }; });
      const marcar = q('[data-ps="marcar"]');
      if (marcar) marcar.onclick = () => {
        // Faltou um passo: diz qual e leva ao primeiro campo dele (o botão nunca fica apagado).
        const falta = !form.unidade ? ['unidade', `Escolha a ${(servicoDe(form.servico) || {}).unidadeNome || 'unidade'}.`] : !form.dia ? ['dia', 'Escolha o dia.'] : !form.horario ? ['horario', 'Escolha o horário.'] : null;
        if (falta) { form.erro = falta[1]; desenhar(false); const p = q(`[data-ps="${falta[0]}"]:not([disabled])`); if (p) { p.focus(); p.scrollIntoView({ block: 'center' }); } return; }
        const c = conta();
        const r = ag.marcar({ servico: form.servico, unidadeId: form.unidade, dia: form.dia, horario: form.horario, contaId: c ? c.id : null });
        if (!r.ok) { form.erro = MOTIVOS[r.motivo] || 'Não deu para marcar. Tente de novo.'; desenhar(false); return; }
        feito = r.agendamento.protocolo;
        form = null;
        toast('Atendimento marcado.');
        desenhar(true);
        ctx.aoMudar();
      };
      raiz.querySelectorAll('[data-ps-cancelar]').forEach((b) => { b.onclick = () => {
        const c = conta();
        const r = ag.cancelar(b.dataset.psCancelar, c ? c.id : null);
        if (r.ok) { toast('Agendamento cancelado. A vaga voltou para a agenda.'); desenhar(false); ctx.aoMudar(); }
      }; });
      const fc = q('[data-ps-form="creche"]');
      if (fc) fc.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(fc);
        const c = conta();
        const cmeis = [0, 1, 2].map((k) => fd.get(`cmei${k}`)).filter(Boolean);
        const r = cr.inscrever({ contaId: c ? c.id : null, faixa: fd.get('faixa'), bairroId: c ? c.bairroId : null, cmeis });
        const erros = { faixa: 'Escolha a idade da criança.', cmei: 'Escolha pelo menos um CMEI.', ja_inscrita: 'Já há uma inscrição nesta idade. Saia da fila antes de fazer outra.' };
        if (!r.ok) { fc.querySelector('.pp-erro').textContent = erros[r.motivo] || 'Não deu para inscrever. Tente de novo.'; return; }
        toast(`Inscrição feita: protocolo ${r.inscricao.protocolo}.`);
        desenhar(true);
        ctx.aoMudar();
      };
      raiz.querySelectorAll('[data-ps-desistir]').forEach((b) => { b.onclick = () => {
        const c = conta();
        if (cr.desistir(b.dataset.psDesistir, c ? c.id : null).ok) { toast('A inscrição saiu da fila.'); desenhar(false); ctx.aoMudar(); }
      }; });
      // Matrícula: o formulário guarda o que já foi escolhido e redesenha quando a etapa ou o bairro mudam.
      const lerMat = () => {
        const fm = q('[data-ps-form="matricula"]');
        if (!fm || !formMat) return;
        const fd = new FormData(fm);
        formMat.tipo = fd.get('tipo') || 'nova';
        ['escola1', 'escola2'].forEach((k) => { if (fm.elements[k]) formMat[k] = fd.get(k) || ''; });
        if (fm.elements.bairro) formMat.bairro = fd.get('bairro') || '';
        formMat.transporte = !!fd.get('transporte');
        formMat.aee = !!fd.get('aee');
      };
      raiz.querySelectorAll('[data-ps="mt-etapa"]').forEach((r) => { r.onchange = () => { lerMat(); formMat.etapa = r.value; formMat.escola1 = ''; formMat.escola2 = ''; formMat.erro = ''; desenhar(false); const x = q(`[data-ps="mt-etapa"][value="${r.value}"]`); if (x) x.focus(); }; });
      const mb = q('[data-ps="mt-bairro"]');
      if (mb) mb.onchange = () => { lerMat(); formMat.escola1 = ''; formMat.escola2 = ''; desenhar(false); const x = q('[data-ps="mt-bairro"]'); if (x) x.focus(); };
      raiz.querySelectorAll('[data-ps="mt-tipo"], [data-ps="mt-check"], [data-ps="mt-escola1"], [data-ps="mt-escola2"]').forEach((x) => { x.addEventListener('change', lerMat); });
      const fm = q('[data-ps-form="matricula"]');
      if (fm) fm.onsubmit = (e) => {
        e.preventDefault();
        lerMat();
        const c = conta();
        const f = formMat;
        const erroEm = (msg, campo) => { f.erro = msg; desenhar(false); const x = q(campo); if (x) { x.focus(); x.scrollIntoView({ block: 'center' }); } };
        if (!f.etapa) return erroEm('Escolha a etapa.', '[data-ps="mt-etapa"]');
        if (!f.escola1) return erroEm('Escolha a escola da 1ª opção.', '[data-ps="mt-escola1"]');
        const r = GC.matriculas.pedir({ contaId: c ? c.id : null, etapa: f.etapa, bairroId: f.bairro || (c && c.bairroId), escolas: [f.escola1, f.escola2 !== f.escola1 ? f.escola2 : ''], transporte: f.transporte, aee: f.aee, tipo: f.tipo });
        const erros = { conta: 'Entre com a conta da Prefeitura.', escola: 'Escolha uma escola da lista.', ja_pediu: 'Já há um pedido aberto nesta etapa. Desista dele antes de fazer outro.' };
        if (!r.ok) return erroEm(erros[r.motivo] || 'Não deu para enviar o pedido. Tente de novo.', '[data-ps="mt-escola1"]');
        feito = r.pedido.protocolo;
        formMat = null;
        toast(`Pedido enviado: protocolo ${r.pedido.protocolo}.`);
        desenhar(true);
        ctx.aoMudar();
      };
      raiz.querySelectorAll('[data-ps-mt-desistir]').forEach((b) => { b.onclick = () => {
        const c = conta();
        const p = GC.matriculas.buscar(b.dataset.psMtDesistir);
        if (!p || !c || p.contaId !== c.id) return;
        if (GC.matriculas.decidir(p.protocolo, 'cancelar', { quem: 'A família, pelo portal' }).ok) { toast('O pedido de vaga foi cancelado.'); desenhar(false); ctx.aoMudar(); }
      }; });
      const remedio = q('[data-ps="remedio"]');
      if (remedio) remedio.onchange = () => { remedioSel = remedio.value; desenhar(false); const x = q('[data-ps="remedio"]'); if (x) x.focus(); };
      const fb = q('[data-ps-form="beneficios"]');
      if (fb) fb.onsubmit = (e) => {
        e.preventDefault();
        if (!fb.reportValidity()) return;
        const fd = new FormData(fb);
        const casa = { pessoas: fd.get('pessoas'), renda: fd.get('renda'), criancas0a6: fd.get('criancas0a6'), criancas7a17: fd.get('criancas7a17'), gestante: !!fd.get('gestante'), idosoOuDeficiencia: !!fd.get('idosoOuDeficiencia') };
        simulacao = { casa, r: GC.simularBeneficios(casa) };
        desenhar(false);
        const res = q('.ps-resultado');
        if (res) res.scrollIntoView({ block: 'nearest' });
      };
      const fr = q('[data-ps-form="refis"]');
      if (fr) fr.onsubmit = (e) => {
        e.preventDefault();
        if (!fr.reportValidity()) return;
        refisValor = Number(new FormData(fr).get('valor')) || null;
        desenhar(false);
      };
      raiz.querySelectorAll('[data-ps-2via]').forEach((b) => { b.onclick = () => {
        const i = GC.iptuDemo(conta().id);
        const cota = i.cotas.find((x) => x.n === Number(b.dataset.ps2via));
        const url = URL.createObjectURL(new Blob([GC.htmlSegundaViaIptu(i, cota)], { type: 'text/html' }));
        const w = window.open(url, '_blank');
        if (!w) toast('O navegador bloqueou a janela da 2ª via. Libere as janelas deste site e tente de novo.');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }; });
    }

    if (ag) ag.assinar(() => { if (rota[0] === 'agendar' || rota[0] === 'agendamentos') desenhar(false); });
    // A Secretaria respondeu no painel (outra aba): a família vê na hora.
    if (GC.matriculas) GC.matriculas.assinar(() => { if (rota[0] === 'matricula' && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-ps-form="matricula"]'))) desenhar(false); });

    return {
      trata: (partes) => ['agendar', 'agendamentos', 'creche', 'iptu', ...(GC.matriculas ? ['matricula'] : [])].includes(partes[0]) || (partes[0] === 'servicos' && !!partes[1]),
      mostrar(partes, { focar = false } = {}) {
        const antes = rota.join('/');
        rota = partes;
        el().dataset.dono = 'servicos';
        if (antes !== rota.join('/')) feito = null;
        desenhar(focar || antes !== rota.join('/'));
      },
      titulo: () => ({ servicos: 'Serviços', agendar: 'Agendar', agendamentos: 'Agendamento', creche: 'Creche', iptu: 'IPTU', matricula: 'Matrícula' }[rota[0]] || ''),
      recarregar() { if (rota.length) desenhar(false); },
    };
  };
})(window.GC = window.GC || {});
