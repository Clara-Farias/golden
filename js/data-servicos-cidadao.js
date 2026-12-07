(function (GC) {
  // Serviços do Portal do Cidadão, fase 2 (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // - GC.CARTA_SERVICOS: a carta de serviços no formato da Lei 13.460 (art. 7): o que é, quem pode pedir,
  //   documentos, prazo, custo, onde e como, e a ação no portal quando houver.
  // - GC.SERVICOS_AGENDA: o que se agenda pelo portal (consulta na UBS, atendimento no CRAS), com os horários e a
  //   capacidade por horário. As unidades vêm dos dados do painel na hora da chamada: as UBS são as farmácias de
  //   js/data-medicamentos.js e os CRAS são os prédios de js/data-predios.js, pelo id.
  // - GC.diasDeAgenda: os próximos dias úteis em que dá para marcar.
  // Só dados e regras puras, sem DOM.

  const tel = () => (GC.telefonePrefeitura ? GC.telefonePrefeitura() : '156');
  GC.CARTA_SERVICOS = [
    { id: 'consulta_ubs', nome: 'Consulta na UBS', area: 'saude', icone: 'stethoscope', palavras: 'medico consulta posto saude clinico',
      oQueE: 'Consulta com clínico geral na Unidade Básica de Saúde (UBS) do seu bairro.', quem: 'Qualquer morador, de qualquer idade.',
      documentos: ['Cartão do SUS', 'Documento com foto'], prazo: 'Na data marcada; vagas para os próximos 10 dias úteis.', custo: 'Gratuito.',
      onde: 'Na UBS escolhida, de segunda a sexta, das 7h30 às 16h.', acao: '#/agendar/ubs_consulta' },
    { id: 'cras_atendimento', nome: 'Atendimento no CRAS', area: null, icone: 'heart-handshake', palavras: 'assistencia social bolsa cadunico beneficio cras',
      oQueE: 'Atendimento no Centro de Referência de Assistência Social (CRAS): Cadastro Único, benefícios e orientação.', quem: 'Famílias que precisam de apoio social.',
      documentos: ['Documento com foto e CPF de todos da família', 'Comprovante de endereço'], prazo: 'Na data marcada.', custo: 'Gratuito.',
      onde: 'No CRAS, de segunda a sexta, das 8h às 16h.', acao: '#/agendar/cras_atendimento' },
    { id: 'creche', nome: 'Vaga na creche (CMEI)', area: 'educacao', icone: 'baby-carriage', palavras: 'creche vaga cmei bercario maternal crianca',
      oQueE: 'Inscrição na fila dos Centros Municipais de Educação Infantil (CMEI), para crianças de até 3 anos.', quem: 'Mãe, pai ou responsável que mora na cidade.',
      documentos: ['Certidão de nascimento da criança (na matrícula)', 'Comprovante de endereço (na matrícula)'], prazo: 'A vaga é oferecida pela ordem da fila.', custo: 'Gratuito.',
      onde: 'Pelo portal ou na secretaria do CMEI.', acao: '#/creche' },
    { id: 'iptu', nome: '2ª via do IPTU', area: null, icone: 'receipt', palavras: 'iptu imposto boleto segunda via casa imovel',
      oQueE: 'Consulta das cotas do Imposto Predial e Territorial Urbano (IPTU) do seu imóvel e 2ª via para imprimir.', quem: 'Dono ou morador do imóvel.',
      documentos: ['Número da inscrição do imóvel (vem no carnê)'], prazo: 'Na hora.', custo: 'Gratuito (a 2ª via não tem taxa).',
      onde: 'Pelo portal ou na Secretaria de Fazenda.', acao: '#/iptu' },
    { id: 'ouvidoria', nome: 'Ouvidoria', area: null, icone: 'message-chatbot', palavras: 'reclamacao elogio sugestao ouvidoria',
      oQueE: 'Elogio, reclamação, sugestão ou pedido de informação sobre um serviço da Prefeitura.', quem: 'Qualquer pessoa, com ou sem identificação.',
      documentos: ['Nenhum'], prazo: 'Resposta da secretaria em até 30 dias, prorrogáveis uma vez.', custo: 'Gratuito.',
      onde: 'Pelo portal ou por e-mail.', acao: '#/ouvidoria' },
    { id: 'reparo', nome: 'Pedir um reparo na rua', area: 'infraestrutura', icone: 'tool', palavras: 'buraco poste lixo entulho bueiro vazamento arvore',
      oQueE: 'Buraco, poste apagado, árvore caída, lixo, vazamento ou bueiro entupido.', quem: 'Qualquer pessoa.',
      documentos: ['Nenhum (uma foto ajuda)'], prazo: 'Depende do tipo; você acompanha pelo protocolo.', custo: 'Gratuito.',
      onde: 'Pelo portal ou pelo telefone da Prefeitura.', acao: '#/pedir' },
    { id: 'vacina', nome: 'Vacinação', area: 'saude', icone: 'vaccine', palavras: 'vacina vacinacao gripe dengue',
      oQueE: 'Vacinas do calendário nacional e campanhas (gripe, dengue).', quem: 'Todas as idades, conforme o calendário.',
      documentos: ['Caderneta de vacinação', 'Cartão do SUS'], prazo: 'Na hora, sem agendamento.', custo: 'Gratuito.',
      onde: 'Em qualquer UBS, de segunda a sexta, das 8h às 16h.' },
    { id: 'remedio', nome: 'Remédio na farmácia da UBS', area: 'saude', icone: 'pill', palavras: 'remedio farmacia medicamento receita',
      oQueE: 'Retirada de remédios da lista municipal com receita.', quem: 'Quem tem receita do SUS válida.',
      documentos: ['Receita', 'Cartão do SUS'], prazo: 'Na hora, se houver estoque.', custo: 'Gratuito.',
      onde: 'Na farmácia de qualquer UBS.' },
    { id: 'matricula', nome: 'Matrícula na escola municipal', area: 'educacao', icone: 'school', palavras: 'escola matricula rematricula renovacao vaga aluno estudar transferencia pre-escola eja',
      oQueE: 'Pedido de vaga na rede municipal: pré-escola, ensino fundamental e EJA (a creche tem fila própria).', quem: 'Mãe, pai ou responsável; na EJA, o próprio aluno a partir de 15 anos.',
      documentos: ['Certidão de nascimento', 'Comprovante de endereço', 'Cartão de vacina', 'CPF do aluno', 'Declaração de transferência ou histórico escolar (se vier de outra escola)'],
      prazo: 'A Secretaria responde em até 2 dias úteis, pelo portal. Quem já estuda na rede renova na própria escola.', custo: 'Gratuito.',
      onde: 'Pelo portal ou na secretaria da escola.', acao: '#/matricula' },
    { id: 'coleta', nome: 'Coleta de lixo e cata-treco', area: 'limpeza', icone: 'recycle', palavras: 'lixo coleta reciclavel sofa movel treco',
      oQueE: 'Dias da coleta no seu bairro e recolhimento de móveis velhos (cata-treco).', quem: 'Qualquer morador.',
      documentos: ['Nenhum'], prazo: 'Cata-treco em até 7 dias.', custo: 'Gratuito.',
      onde: `Os dias estão em "Seu bairro"; o cata-treco se pede pelo ${tel()}.` },
    { id: 'onibus', nome: 'Ônibus: linhas e horários', area: 'mobilidade', icone: 'bus', palavras: 'onibus linha horario transporte',
      oQueE: 'Linhas, horários e pontos do transporte público municipal.', quem: 'Qualquer pessoa.',
      documentos: ['Nenhum'], prazo: 'Na hora.', custo: 'Gratuito para consultar.',
      onde: `Pelo telefone da Prefeitura (${tel()}).` },
    { id: 'defesa_civil', nome: 'Vistoria da Defesa Civil', area: 'defesa_civil', icone: 'home-shield', palavras: 'rachadura risco deslizamento vistoria casa',
      oQueE: 'Vistoria de casa com rachadura, infiltração grave ou risco de deslizamento.', quem: 'Morador do imóvel.',
      documentos: ['Nenhum'], prazo: 'Até 48 horas; em risco imediato, ligue 199.', custo: 'Gratuito.',
      onde: 'Pelo 199, a qualquer hora.' },
    { id: 'poda', nome: 'Poda de árvore', area: 'defesa_civil', icone: 'trees', palavras: 'poda arvore galho',
      oQueE: 'Poda de árvore em calçada ou praça.', quem: 'Qualquer pessoa.',
      documentos: ['Nenhum'], prazo: 'Até 30 dias; árvore caída tem prioridade.', custo: 'Gratuito.',
      onde: 'Pelo portal (Pedir um reparo) ou pelo telefone da Prefeitura.', acao: '#/pedir/arvore' },
    { id: 'transparencia', nome: 'Dinheiro e obras do bairro', area: null, icone: 'coin', palavras: 'orcamento gasto dinheiro obra transparencia',
      oQueE: 'Quanto a Prefeitura gasta em cada bairro e como andam as obras.', quem: 'Qualquer pessoa.',
      documentos: ['Nenhum'], prazo: 'Na hora.', custo: 'Gratuito.', onde: 'Pelo portal.', acao: '#/transparencia' },
    { id: 'eventos', nome: 'Agenda de eventos da cidade', area: null, icone: 'calendar-event', palavras: 'evento show festa agenda campeonato',
      oQueE: 'Eventos dos próximos 30 dias, com local, horário e dicas para chegar.', quem: 'Qualquer pessoa.',
      documentos: ['Nenhum'], prazo: 'Na hora.', custo: 'A maior parte é gratuita.', onde: 'Pelo portal.', acao: '#/agenda' },
    { id: 'beneficios', nome: 'Quais benefícios posso ter?', area: null, icone: 'heart-handshake', palavras: 'beneficio bolsa familia bpc tarifa social auxilio renda cadunico simular',
      oQueE: 'Uma conta rápida, com a renda e as pessoas da casa, para saber quais benefícios vale pedir no CRAS. Não é a decisão oficial: quem decide é o CRAS, com o Cadastro Único.', quem: 'Qualquer pessoa.',
      documentos: ['Nenhum para simular', 'No CRAS: documento com foto e CPF de todos da casa'], prazo: 'Na hora.', custo: 'Gratuito.', onde: 'Pelo portal; o pedido é feito no CRAS.', acao: '#/agendar/cras_atendimento' },
  ];
  GC.servicoDaCarta = (id) => GC.CARTA_SERVICOS.find((s) => s.id === id) || null;

  // O que se agenda pelo portal. capacidade: pessoas por horário. As unidades são lidas na hora (dados do painel).
  const horarios = (de, ate, passoMin) => { const r = []; for (let m = de; m <= ate; m += passoMin) r.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); return r; };
  GC.SERVICOS_AGENDA = {
    ubs_consulta: {
      nome: 'Consulta na UBS', icone: 'stethoscope', carta: 'consulta_ubs', unidadeNome: 'UBS',
      horarios: [...horarios(450, 660, 30), ...horarios(780, 960, 30)], capacidade: 2,
      unidades: () => (GC.medicamentos ? GC.medicamentos.resumo().farmacias.map((f) => ({ id: f.id, nome: f.nome, bairroId: f.bairroId, lat: f.lat, lng: f.lng })) : []),
    },
    cras_atendimento: {
      nome: 'Atendimento no CRAS', icone: 'heart-handshake', carta: 'cras_atendimento', unidadeNome: 'CRAS',
      horarios: [...horarios(480, 690, 30), ...horarios(810, 960, 30)], capacidade: 1,
      unidades: () => (GC.predios ? GC.predios.resumo().predios.filter((p) => p.tipo === 'cras').map((p) => ({ id: p.id, nome: p.nome, bairroId: p.bairroId, lat: p.lat, lng: p.lng })) : []),
    },
  };
  GC.unidadeDeAgenda = (servico, id) => ((GC.SERVICOS_AGENDA[servico] || { unidades: () => [] }).unidades().find((u) => u.id === id) || null);

  // Próximos n dias úteis (seg a sex), a partir de amanhã. hoje: 'aaaa-mm-dd'.
  const DIA = 86400000;
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  GC.diasDeAgenda = function (n = 10, hoje = (GC.relogio && GC.relogio.hoje) || iso(Date.now())) {
    const r = [];
    let t = Date.parse(`${hoje}T12:00:00Z`);
    while (r.length < n) { t += DIA; const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) r.push(iso(t)); }
    return r;
  };
  GC.somarDiasIso = (dia, n) => iso(Date.parse(`${dia}T12:00:00Z`) + n * DIA);

  // Faixas da creche (só a faixa: sem nome nem nascimento da criança).
  GC.FAIXAS_CRECHE = {
    bercario: { nome: 'Berçário', idade: 'até 1 ano' },
    maternal1: { nome: 'Maternal I', idade: '1 a 2 anos' },
    maternal2: { nome: 'Maternal II', idade: '2 a 3 anos' },
  };
  // ---- Simular benefícios (fase 5 das melhorias da versão da Clara) ----
  // Conta de orientação, com valores de referência da demonstração (não são os da lei de hoje): diz o que vale a
  // pena pedir no CRAS. Nada é guardado. casa: { pessoas, renda (R$/mês da casa toda), criancas0a6, criancas7a17,
  // gestante (bool), idosoOuDeficiencia (bool) }.
  GC.REFERENCIAS_BENEFICIOS = { salarioMinimo: 1518, linhaBolsa: 218, baseBolsa: 600, porCrianca0a6: 150, porDependente: 50 };
  const reais = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  GC.simularBeneficios = function (casa = {}) {
    const R = GC.REFERENCIAS_BENEFICIOS;
    const pessoas = Math.max(1, Math.round(Number(casa.pessoas) || 1));
    const renda = Math.max(0, Number(casa.renda) || 0);
    const c06 = Math.max(0, Math.round(Number(casa.criancas0a6) || 0));
    const c717 = Math.max(0, Math.round(Number(casa.criancas7a17) || 0));
    const porPessoa = Math.round((renda / pessoas) * 100) / 100;
    const bolsa = porPessoa <= R.linhaBolsa;
    const valorBolsa = bolsa ? R.baseBolsa + c06 * R.porCrianca0a6 + (c717 + (casa.gestante ? 1 : 0)) * R.porDependente : 0;
    const bpc = !!casa.idosoOuDeficiencia && porPessoa <= R.salarioMinimo / 4;
    const tarifa = porPessoa <= R.salarioMinimo / 2;
    const itens = [
      { id: 'bolsa_familia', nome: 'Bolsa Família', elegivel: bolsa, valor: bolsa ? valorBolsa : null,
        porque: bolsa ? `A renda por pessoa (${reais(porPessoa)}) fica abaixo de ${reais(R.linhaBolsa)}.` : `A renda por pessoa (${reais(porPessoa)}) passa de ${reais(R.linhaBolsa)}.` },
      { id: 'bpc', nome: 'BPC (idoso de 65 anos ou mais, ou pessoa com deficiência)', elegivel: bpc, valor: bpc ? R.salarioMinimo : null,
        porque: !casa.idosoOuDeficiencia ? 'Só para quem tem 65 anos ou mais, ou deficiência.' : bpc ? `A renda por pessoa fica abaixo de 1/4 do salário mínimo (${reais(R.salarioMinimo / 4)}).` : `A renda por pessoa passa de 1/4 do salário mínimo (${reais(R.salarioMinimo / 4)}).` },
      { id: 'tarifa_social', nome: 'Tarifa social de energia', elegivel: tarifa, valor: null,
        porque: tarifa ? `A renda por pessoa fica abaixo de meio salário mínimo (${reais(R.salarioMinimo / 2)}): a conta de luz tem desconto.` : 'A renda por pessoa passa de meio salário mínimo.' },
    ];
    return { pessoas, renda, porPessoa, itens, algum: itens.some((x) => x.elegivel) };
  };

  // ---- Refis do IPTU (simulação) ----
  // principal: o valor das cotas em atraso; mesesAtraso: há quantos meses, em média. Multa de 10% e juros de 1% ao
  // mês; o Refis da demonstração desconta multa e juros: 90% à vista, 60% em 6 vezes, 30% em 12 vezes.
  GC.OPCOES_REFIS = [{ parcelas: 1, desconto: 90 }, { parcelas: 6, desconto: 60 }, { parcelas: 12, desconto: 30 }];
  GC.simularRefis = function (principal, mesesAtraso = 1) {
    const p = Math.max(0, Math.round((Number(principal) || 0) * 100) / 100);
    const m = Math.max(0, Math.round(Number(mesesAtraso) || 0));
    const centavos = (v) => Math.round(v * 100) / 100;
    const multa = centavos(p * 0.1);
    const juros = centavos(p * 0.01 * m);
    const semRefis = centavos(p + multa + juros);
    const opcoes = GC.OPCOES_REFIS.map((o) => {
      const total = centavos(p + (multa + juros) * (1 - o.desconto / 100));
      return { parcelas: o.parcelas, desconto: o.desconto, total, parcela: centavos(total / o.parcelas), economia: centavos(semRefis - total) };
    });
    return { principal: p, mesesAtraso: m, multa, juros, semRefis, opcoes };
  };

  // ---- Onde ser atendido (seção #sec-regiao do portal) ----
  // Regionais tiradas do mapa: o bairro Centro (ou o do meio) é a Regional Centro e os outros se dividem em Norte, Sul, Leste e Oeste pelo
  // lado em que ficam. Cada regional diz as UBS e os CRAS dela (as unidades da agenda, GC.SERVICOS_AGENDA).
  const NOMES_REGIONAL = { centro: 'Regional Centro', norte: 'Regional Norte', sul: 'Regional Sul', leste: 'Regional Leste', oeste: 'Regional Oeste' };
  const unidadesDe = (servico) => (GC.SERVICOS_AGENDA[servico] ? GC.SERVICOS_AGENDA[servico].unidades() : []);
  GC.regionaisAtendimento = function () {
    const bs = (GC.data && GC.data.bairros) || [];
    if (!bs.length) return [];
    const lat = bs.reduce((s, b) => s + b.centro[0], 0) / bs.length;
    const lng = bs.reduce((s, b) => s + b.centro[1], 0) / bs.length;
    const dist = (b) => Math.hypot(b.centro[0] - lat, b.centro[1] - lng);
    // O bairro Centro, se a cidade tem um; senão, o mais perto do meio do mapa.
    const meio = bs.find((b) => b.id === 'centro') || bs.slice().sort((a, b) => dist(a) - dist(b))[0];
    const lado = (b) => {
      if (b === meio) return 'centro';
      const dy = b.centro[0] - lat;
      const dx = b.centro[1] - lng;
      return Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 'norte' : 'sul') : (dx > 0 ? 'leste' : 'oeste');
    };
    const ubs = unidadesDe('ubs_consulta');
    const cras = unidadesDe('cras_atendimento');
    return ['centro', 'norte', 'sul', 'leste', 'oeste'].map((id) => {
      const bairros = bs.filter((b) => lado(b) === id).map((b) => b.id);
      return { id, nome: NOMES_REGIONAL[id], bairros, ubs: ubs.filter((u) => bairros.includes(u.bairroId)), cras: cras.filter((u) => bairros.includes(u.bairroId)) };
    }).filter((r) => r.bairros.length);
  };
  // Para um bairro: a regional dele e a UBS e o CRAS mais perto (pelo centro do bairro).
  GC.ondeSerAtendido = function (bairroId) {
    const b = ((GC.data && GC.data.bairros) || []).find((x) => x.id === bairroId);
    if (!b) return null;
    const regional = GC.regionaisAtendimento().find((r) => r.bairros.includes(bairroId)) || null;
    const perto = (servico) => {
      const pos = (u) => { const ub = GC.data.bairros.find((x) => x.id === u.bairroId); return u.lat != null ? [u.lat, u.lng] : ub ? ub.centro : null; };
      const lista = unidadesDe(servico).map((u) => ({ u, p: pos(u) })).filter((x) => x.p);
      lista.sort((x, y) => Math.hypot(x.p[0] - b.centro[0], x.p[1] - b.centro[1]) - Math.hypot(y.p[0] - b.centro[0], y.p[1] - b.centro[1]));
      return lista.length ? Object.assign({}, lista[0].u, { noBairro: lista[0].u.bairroId === bairroId }) : null;
    };
    return { bairro: b, regional, ubs: perto('ubs_consulta'), cras: perto('cras_atendimento') };
  };

  GC.MAX_CMEIS_CRECHE = 3;
  GC.cmeisCreche = () => (GC.educacao ? GC.educacao.resumo().escolas.filter((e) => e.tipo === 'cmei').map((e) => ({ id: e.id, nome: e.nome, bairroId: e.bairroId, fila: e.fila || 0 })) : []);
})(window.GC = window.GC || {});
