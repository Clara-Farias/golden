(function (GC) {
  // Comunicação (fase 1): as redes, as contas da cidade e as publicações iniciais da demonstração.
  // Spec: docs/specs/2026-11-18-vila-dourada-comunicacao-design.md. Tudo fictício e sem chamada para fora: publicar é
  // mudar o estado no registro (js/comunicacao.js) e o resultado é calculado (GC.resultadoPost).
  // Carrega depois de js/cidade.js (o nome e a população da cidade dão as contas) e de js/data-entregas.js.

  // limite: caracteres do texto (o X conta o link como 23); imagem: 'obrigatoria' | 'opcional'; hashtags: o máximo.
  GC.REDES_COMUNICACAO = [
    { id: 'instagram', nome: 'Instagram', curto: 'Instagram', limite: 2200, imagem: 'obrigatoria', hashtags: 3, icone: 'photo' },
    { id: 'facebook', nome: 'Facebook', curto: 'Facebook', limite: 5000, imagem: 'opcional', hashtags: 2, icone: 'users-group' },
    { id: 'x', nome: 'X', curto: 'X', limite: 280, imagem: 'opcional', hashtags: 1, icone: 'message' },
    { id: 'whatsapp', nome: 'Canal de WhatsApp', curto: 'WhatsApp', limite: 1000, imagem: 'opcional', hashtags: 0, icone: 'message-circle' },
  ];
  GC.redeComunicacao = (id) => GC.REDES_COMUNICACAO.find((r) => r.id === id) || null;
  GC.LINK_NO_X = 23; // o X encurta todo link para 23 caracteres

  // "Vila Dourada" → "viladourada" (sem acento e sem espaço).
  GC.slugCidade = (nome = GC.cidade ? GC.cidade.nome : 'Vila Dourada') => String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // O portal da Prefeitura na demonstração (domínio fictício).
  GC.linkPortalComunicacao = () => `https://${GC.slugCidade()}.prefeitura.demo`;

  // Contas da cidade: seguidores proporcionais à população de js/cidade.js (vale para qualquer cidade).
  const FATOR_SEGUIDORES = { instagram: 0.32, facebook: 0.4, x: 0.06, whatsapp: 0.12 };
  GC.contasComunicacao = function (cidade = GC.cidade || { nome: 'Vila Dourada', populacao: 250000 }) {
    const slug = GC.slugCidade(cidade.nome);
    return GC.REDES_COMUNICACAO.map((r) => ({
      rede: r.id,
      nome: r.id === 'whatsapp' ? `Prefeitura de ${cidade.nome}` : `@prefeitura.${slug}`,
      seguidores: Math.max(100, Math.round((cidade.populacao * FATOR_SEGUIDORES[r.id]) / 10) * 10),
    }));
  };

  // Período eleitoral padrão: os 3 meses antes do 1º turno da próxima eleição municipal (o primeiro domingo de
  // outubro de 2028) até o fim de outubro (2º turno). O gestor geral muda no registro (config.periodoEleitoral).
  GC.PERIODO_ELEITORAL_PADRAO = { de: '2028-07-01', ate: '2028-10-29', nome: 'Eleições municipais de 2028' };

  // ---- publicações iniciais (a tela não abre vazia) ----
  // Horário de Brasília (UTC−3); a data passa pelo relógio da demonstração.
  const quando = (iso, h, m = 0) => {
    const d = GC.relogio.data(iso);
    return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), h + 3, m);
  };
  const COORD = 'u-com-coord';
  const ANALISTA = 'u-com-analista';
  const nota = (t, quem, acao, de, para, texto) => ({ t, quem, acao, de, para, nota: texto || '' });

  GC.postsIniciaisComunicacao = function () {
    const tel = GC.telefoneComunicacao ? GC.telefoneComunicacao() : '156';
    const link = GC.linkPortalComunicacao();
    const cidade = GC.cidade ? GC.cidade.nome : 'Vila Dourada';
    const hashtag = `#${cidade.replace(/\s+/g, '')}`;
    const p = (o) => Object.assign({
      porRede: {}, card: null, agendadoPara: null, publicadoEm: null, revisorId: null, aprovadoPor: null,
      cientes: [], origem: { tipo: 'painel', id: null }, historico: [], utilidadePublica: null,
    }, o);
    return [
      p({
        id: 'pub-i1', titulo: 'Lembrete de consulta pelo WhatsApp',
        pauta: { tipo: 'entrega', id: 'en-whatsapp-ubs', nome: 'Lembrete de consulta por WhatsApp', area: 'saude', bairroId: null, numeros: [] },
        redes: ['facebook', 'whatsapp'],
        texto: `As UBS de ${cidade} agora avisam a sua consulta pelo WhatsApp um dia antes. Você confirma ou desmarca pela própria mensagem, e a vaga vai para outra pessoa. Dúvidas: ligue ${tel} ou veja em ${link}.`,
        porRede: { whatsapp: `A sua UBS agora avisa a consulta pelo WhatsApp um dia antes. Confirme ou desmarque pela mensagem. Saiba mais: ${link}` },
        estado: 'publicado', autorId: COORD, revisorId: ANALISTA, aprovadoPor: ANALISTA,
        publicadoEm: quando('2026-10-30', 9),
        historico: [nota(quando('2026-10-29', 14), COORD, 'criar', null, 'rascunho'), nota(quando('2026-10-29', 15), COORD, 'revisao', 'rascunho', 'revisao'), nota(quando('2026-10-29', 17), ANALISTA, 'aprovar', 'revisao', 'aprovado'), nota(quando('2026-10-30', 9), ANALISTA, 'publicar', 'aprovado', 'publicado')],
      }),
      p({
        id: 'pub-i2', titulo: 'Bilhete único digital',
        pauta: { tipo: 'entrega', id: 'en-bilhete-digital', nome: 'Bilhete único digital', area: 'mobilidade', bairroId: null, numeros: ['2'] },
        redes: ['facebook', 'x'],
        texto: `A passagem de ônibus de ${cidade} já pode ser paga pelo celular. Com o bilhete único digital, a integração entre as linhas vale por até 2 horas. Veja como usar em ${link}.`,
        porRede: { x: `Passagem de ônibus pelo celular: o bilhete único digital tem integração entre as linhas por até 2 horas. Veja como usar: ${link}` },
        estado: 'publicado', autorId: ANALISTA, revisorId: COORD, aprovadoPor: COORD,
        publicadoEm: quando('2026-11-03', 11),
        historico: [nota(quando('2026-11-02', 10), ANALISTA, 'criar', null, 'rascunho'), nota(quando('2026-11-02', 11), ANALISTA, 'revisao', 'rascunho', 'revisao'), nota(quando('2026-11-02', 16), COORD, 'aprovar', 'revisao', 'aprovado'), nota(quando('2026-11-03', 11), COORD, 'publicar', 'aprovado', 'publicado')],
      }),
      p({
        id: 'pub-i3', titulo: 'Coleta seletiva no Jardim das Flores',
        pauta: { tipo: 'entrega', id: 'en-seletiva-flores', nome: 'Coleta seletiva no Jardim das Flores', area: 'limpeza', bairroId: 'jardim_das_flores', numeros: [] },
        redes: ['instagram', 'facebook', 'whatsapp'],
        texto: `Vem aí: a coleta seletiva chega a todas as ruas do Jardim das Flores, com o caminhão passando uma vez por semana. Separe o reciclável limpo e seco. Dúvidas: ${tel}.`,
        porRede: { instagram: `Vem aí: coleta seletiva em todas as ruas do Jardim das Flores.\n\nO caminhão passa uma vez por semana. Separe o reciclável limpo e seco.\n\n${hashtag} #ColetaSeletiva` },
        card: { modelo: 'entrega', alvo: 'en-seletiva-flores', alt: 'Card "Vem aí": coleta seletiva no Jardim das Flores, com a data prevista.' },
        estado: 'agendado', autorId: ANALISTA, revisorId: COORD, aprovadoPor: COORD,
        agendadoPara: quando('2026-11-07', 9),
        historico: [nota(quando('2026-11-04', 10), ANALISTA, 'criar', null, 'rascunho'), nota(quando('2026-11-04', 11), ANALISTA, 'revisao', 'rascunho', 'revisao'), nota(quando('2026-11-04', 15), COORD, 'aprovar', 'revisao', 'aprovado'), nota(quando('2026-11-04', 15, 5), COORD, 'agendar', 'aprovado', 'agendado')],
      }),
      p({
        id: 'pub-i4', titulo: 'Matrícula pelo celular',
        pauta: { tipo: 'temporada', id: 'volta-aulas', nome: 'Volta às aulas', area: 'educacao', bairroId: null, numeros: [] },
        redes: ['facebook', 'whatsapp'],
        texto: `A matrícula na rede municipal de ${cidade} é feita pelo celular, sem fila na escola. Tenha em mãos o documento da criança e o comprovante de endereço. Passo a passo em ${link}.`,
        estado: 'aprovado', autorId: COORD, revisorId: ANALISTA, aprovadoPor: ANALISTA,
        historico: [nota(quando('2026-11-03', 9), COORD, 'criar', null, 'rascunho'), nota(quando('2026-11-03', 10), COORD, 'revisao', 'rascunho', 'revisao'), nota(quando('2026-11-04', 9), ANALISTA, 'aprovar', 'revisao', 'aprovado')],
      }),
      p({
        id: 'pub-i5', titulo: 'Fim de ano no Centro: prefira o ônibus',
        pauta: { tipo: 'temporada', id: 'fim-de-ano', nome: 'Movimento de fim de ano', area: 'seguranca', bairroId: null, numeros: [] },
        redes: ['instagram', 'facebook'],
        texto: `Em dezembro o Centro fica cheio. Se puder, venha de ônibus: a Guarda reforça as ruas de comércio e o trânsito muda em alguns trechos. Dúvidas sobre linhas e horários: ${tel}.`,
        estado: 'revisao', autorId: ANALISTA,
        historico: [nota(quando('2026-11-04', 16), ANALISTA, 'criar', null, 'rascunho'), nota(quando('2026-11-05', 8), ANALISTA, 'revisao', 'rascunho', 'revisao')],
      }),
      p({
        id: 'pub-i6', titulo: 'Como falar com a Prefeitura',
        pauta: { tipo: 'avulsa', id: null, nome: '', area: null, bairroId: null, numeros: [] },
        redes: ['facebook', 'whatsapp', 'x'],
        texto: `Precisa de um serviço ou quer avisar de um problema na rua? Ligue ${tel} ou faça o pedido pelo portal, com foto e localização: ${link}. Você acompanha tudo pelo número do protocolo.`,
        estado: 'revisao', autorId: COORD,
        historico: [nota(quando('2026-11-04', 11), COORD, 'criar', null, 'rascunho'), nota(quando('2026-11-04', 12), COORD, 'revisao', 'rascunho', 'revisao')],
      }),
      p({
        id: 'pub-i7', titulo: 'Descarte de entulho',
        pauta: { tipo: 'avulsa', id: null, nome: '', area: 'limpeza', bairroId: null, numeros: [] },
        redes: ['facebook'],
        texto: `Entulho na calçada entope bueiro e atrai bicho. Peça a retirada pelo ${tel} ou leve ao ponto de entrega voluntária mais perto de casa.`,
        estado: 'rascunho', autorId: COORD,
        historico: [nota(quando('2026-11-05', 9), COORD, 'criar', null, 'rascunho')],
      }),
      p({
        id: 'pub-i8', titulo: 'UBS no feriado de 15 de novembro',
        pauta: { tipo: 'avulsa', id: null, nome: '', area: 'saude', bairroId: null, numeros: ['15'] },
        redes: ['facebook', 'whatsapp'],
        texto: 'No feriado de 15 de novembro as UBS fecham. As unidades de pronto atendimento funcionam normalmente.',
        estado: 'rascunho', autorId: ANALISTA,
        historico: [nota(quando('2026-11-05', 10), ANALISTA, 'criar', null, 'rascunho')],
      }),
    ];
  };
  // ---- menções (fase 2) ----
  // Escritas à mão nos 14 dias antes de hoje (05/11/2026), com os temas da voz do cidadão (GC.gestao.vozCidadao)
  // para as duas visões conversarem. O bairro é o n-ésimo da cidade aberta (vale para todas as cidades) e o autor é
  // genérico ("Morador(a) do <bairro>"): nada de nome de pessoa. O sentimento sai da regra (GC.sentimentoMencao).
  // [dias atrás, hora, rede, nº do bairro, tema, texto ({bairro} vira o nome), pede resposta, publicação comentada]
  GC.TEMAS_MENCAO = {
    buraco: { nome: 'Buraco na rua', area: 'infraestrutura', pedido: 'buraco' },
    iluminacao: { nome: 'Iluminação apagada', area: 'infraestrutura', pedido: 'iluminacao' },
    ubs: { nome: 'Espera na UBS', area: 'saude', pedido: null },
    coleta: { nome: 'Coleta de lixo', area: 'limpeza', pedido: 'entulho' },
    poda: { nome: 'Poda de árvore', area: 'defesa_civil', pedido: 'arvore' },
    onibus: { nome: 'Ônibus', area: 'mobilidade', pedido: null },
    publicacao: { nome: 'Sobre uma publicação', area: null, pedido: null },
  };
  const MENCOES = [
    [0, 9, 'instagram', 0, 'buraco', 'Tem um buraco enorme na rua principal do {bairro}, já estourou dois pneus aqui. Ninguém resolve.', true],
    [0, 11, 'facebook', 1, 'iluminacao', 'Poste apagado faz uma semana no {bairro}. A rua fica um breu, perigoso voltar a pé.', true],
    [0, 14, 'x', 2, 'ubs', 'Mais de três horas esperando na UBS do {bairro} com criança com febre. Absurdo.', true],
    [0, 16, 'whatsapp', 3, 'coleta', 'O caminhão do lixo passou certinho hoje no {bairro}. Obrigado!', false],
    [0, 18, 'instagram', 4, 'publicacao', 'Gostei da explicação, ficou claro. Parabéns pela informação.', false, 'pub-i2'],
    [1, 8, 'facebook', 5, 'buraco', 'Voltou o buraco na esquina da escola do {bairro}. Tapam e abre de novo.', true],
    [1, 10, 'instagram', 6, 'poda', 'Árvore com galho quase caindo em cima da fiação no {bairro}. Quem pode ver isso?', true],
    [1, 13, 'x', 7, 'onibus', 'Ônibus atrasado de novo no {bairro}, quarenta minutos no ponto.', true],
    [1, 15, 'facebook', 8, 'ubs', 'Fui muito bem atendida na UBS do {bairro}, equipe atenciosa e rápida.', false],
    [1, 19, 'whatsapp', 9, 'iluminacao', 'Trocaram as lâmpadas da praça do {bairro}. Ficou ótimo, agora dá pra caminhar à noite.', false],
    [2, 9, 'instagram', 10, 'coleta', 'Lixo acumulado na calçada há dias no {bairro}, cheiro horrível.', true],
    [2, 11, 'facebook', 11, 'buraco', 'Quando vão consertar a rua do {bairro}? Pedi faz um mês.', true],
    [2, 12, 'x', 12, 'publicacao', 'Informação útil, compartilhei com a família.', false, 'pub-i1'],
    [2, 17, 'instagram', 0, 'onibus', 'O bilhete digital funcionou bem, mais prático que antes.', false],
    [2, 20, 'facebook', 1, 'poda', 'Pedi poda da árvore em frente de casa no {bairro} e até agora nada.', true],
    [3, 8, 'whatsapp', 2, 'buraco', 'Buraco na avenida do {bairro} perigoso pra moto. Caí ontem.', true],
    [3, 10, 'instagram', 3, 'ubs', 'Demora para marcar consulta na UBS do {bairro}, só tem vaga mês que vem.', true],
    [3, 12, 'facebook', 4, 'iluminacao', 'Rua inteira sem luz no {bairro}. Já liguei e não resolveram.', true],
    [3, 15, 'x', 5, 'coleta', 'Coleta seletiva chegando, que bom. Esperando ansioso.', false],
    [3, 18, 'instagram', 6, 'publicacao', 'Quando começa no meu bairro? Gostaria de saber a data.', true, 'pub-i2'],
    [4, 9, 'facebook', 7, 'buraco', 'Taparam o buraco da rua do {bairro} rápido, obrigado pela agilidade.', false],
    [4, 11, 'instagram', 8, 'onibus', 'Ônibus lotado toda manhã no {bairro}. Precisa de mais horário.', true],
    [4, 14, 'whatsapp', 9, 'ubs', 'A UBS do {bairro} está sem pediatra essa semana? Ninguém informa.', true],
    [4, 16, 'x', 10, 'iluminacao', 'Poste piscando a noite toda na rua do {bairro}.', true],
    [4, 19, 'facebook', 11, 'coleta', 'Varrição no {bairro} melhorou bastante, rua limpa.', false],
    [5, 8, 'instagram', 12, 'poda', 'Fizeram a poda na praça do {bairro}, ficou bom e seguro.', false],
    [5, 10, 'facebook', 0, 'buraco', 'Buraco na rua do {bairro} enchendo de água com a chuva. Descaso.', true],
    [5, 13, 'x', 1, 'ubs', 'Remédio em falta na farmácia da UBS do {bairro} de novo.', true],
    [5, 15, 'instagram', 2, 'coleta', 'Entulho jogado no terreno baldio do {bairro}, virou lixão.', true],
    [5, 18, 'whatsapp', 3, 'onibus', 'Mudaram o horário da linha do {bairro} sem avisar ninguém.', true],
    [5, 20, 'facebook', 4, 'publicacao', 'Ótima iniciativa, o lembrete pelo WhatsApp ajuda muito.', false, 'pub-i1'],
    [6, 9, 'instagram', 5, 'iluminacao', 'Iluminação nova na avenida do {bairro} ficou excelente.', false],
    [6, 11, 'facebook', 6, 'buraco', 'Rua do {bairro} esburacada, carro quebrando suspensão. Péssimo.', true],
    [6, 13, 'x', 7, 'ubs', 'Atendimento na UBS do {bairro} está mais rápido depois do lembrete.', false],
    [6, 16, 'instagram', 8, 'coleta', 'O caminhão do lixo não passou na terça no {bairro}.', true],
    [6, 19, 'whatsapp', 9, 'poda', 'Árvore caída bloqueando a calçada no {bairro} desde ontem.', true],
    [6, 21, 'facebook', 10, 'onibus', 'Ponto de ônibus sem cobertura no {bairro}, todo mundo na chuva.', true],
    [6, 22, 'instagram', 11, 'buraco', 'Obrigado pelo conserto da rua do {bairro}, ficou ótimo.', false],
    [5, 12, 'x', 12, 'iluminacao', 'Rua escura no {bairro}, insegurança à noite. Ninguém resolve.', true],
    [2, 14, 'facebook', 3, 'ubs', 'Fila grande na UBS do {bairro} hoje cedo, demora demais.', true],
    // a semana anterior (para o "com a semana anterior")
    [8, 10, 'facebook', 0, 'buraco', 'Buraco na rua do {bairro}, quando vão resolver?', true],
    [8, 15, 'instagram', 1, 'ubs', 'Espera longa na UBS do {bairro}, péssimo.', true],
    [9, 9, 'x', 2, 'iluminacao', 'Poste apagado no {bairro} faz dias.', true],
    [9, 13, 'facebook', 3, 'coleta', 'Coleta atrasada no {bairro}, lixo na calçada.', true],
    [9, 18, 'instagram', 4, 'onibus', 'Ônibus bom e pontual no {bairro} essa semana, obrigado.', false],
    [10, 10, 'whatsapp', 5, 'ubs', 'Demora absurda na UBS do {bairro}.', true],
    [10, 14, 'facebook', 6, 'buraco', 'Rua esburacada no {bairro}, descaso total.', true],
    [11, 9, 'instagram', 7, 'poda', 'Árvore precisando de poda no {bairro}.', true],
    [11, 16, 'x', 8, 'coleta', 'Lixo espalhado na rua do {bairro}, horrível.', true],
    [12, 11, 'facebook', 9, 'ubs', 'Faltou médico na UBS do {bairro}, voltei pra casa sem consulta.', true],
    [12, 17, 'instagram', 10, 'iluminacao', 'Ótimo trabalho na iluminação da praça do {bairro}.', false],
    [13, 10, 'facebook', 11, 'buraco', 'Buraco perigoso no {bairro}, caí de bicicleta.', true],
    [13, 15, 'whatsapp', 12, 'onibus', 'Linha do {bairro} atrasada de novo.', true],
  ];

  // As menções escritas, com o bairro e a hora da cidade aberta.
  GC.mencoesIniciais = function () {
    const bairros = (GC.data && GC.data.bairros) || [];
    const hoje = GC.relogio.hoje;
    const base = Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10));
    return MENCOES.map(([dias, h, rede, nb, tema, texto, pede, postId], i) => {
      const b = bairros.length ? bairros[nb % bairros.length] : { id: null, nome: 'Centro' };
      return {
        id: `men-${String(i + 1).padStart(2, '0')}`, rede, t: base - dias * 86400000 + (h + 3) * 3600000,
        autor: `Morador(a) do ${b.nome}`, texto: texto.replace('{bairro}', b.nome), postId: postId || null,
        tema, bairroId: b.id, pedeResposta: !!pede,
      };
    });
  };
})(window.GC = window.GC || {});
