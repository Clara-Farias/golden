(function (GC) {
  // Tour guiado: o painel se apresenta passo a passo (menu ⋯ → Tour guiado, index.html?tour
  // ou index.html?tour=N para começar no passo N).
  // Só lê o DOM e troca o hash; o painel continua clicável durante o tour, então dá para seguir as dicas.
  // Passo de tela nova: rota e alvo (`#tela-<id>`); alvo que não existe ou está escondido põe o cartão no centro.
  const PASSOS = [
    {
      titulo: `👋 Bem-vindo a ${GC.cidade ? GC.cidade.nome : 'Vila Dourada'}`,
      texto: 'Hoje a informação chega espalhada: uma ligação da Defesa Civil, um relatório da Saúde, uma planilha da Infraestrutura. Este painel junta tudo num lugar só. E o prefeito não é o gargalo: cada problema vai sozinho para a secretaria certa, com prazo para pôr equipe em campo e prazo para resolver.',
      dica: 'Use → e ← (ou os botões). Durante o tour o painel continua clicável.',
      rota: '#/painel',
      antes: () => { fecharGaveta(); fecharLinhaTempo(); if (GC.fecharDashboard) GC.fecharDashboard(); },
    },
    {
      titulo: 'Os números da cidade',
      texto: 'Críticas, fora do prazo e em atendimento: só o que pede ação. Cada número é um atalho para o filtro de situação (aparece como chip sobre o mapa); clicar de novo desfaz.',
      dica: 'Clique em "fora do prazo" e veja o mapa filtrar.',
      rota: '#/painel', alvo: '#kpis',
    },
    {
      titulo: 'O menu: uma tela para cada trabalho',
      texto: 'Na lateral ficam as telas do painel: o Mapa, o Gabinete de crise, as Secretarias, os Relatórios, o Cruzamento de dados, o Calendário sazonal, a Agenda de entregas, o Plano de governo e as Demandas. O botão de cima abre o menu com os nomes.',
      rota: '#/painel', alvo: '#menu', lado: 'direita',
      antes: () => { fecharGaveta(); window.scrollTo(0, 0); },
    },
    {
      titulo: '⚙ Filtros e visualização',
      texto: 'Tudo o que filtra fica aqui: a visualização (um jeito de olhar a cidade, salvo com filtros, widgets e camadas) e, abaixo, situação, gravidade, secretarias e bairro. Vale na hora para o mapa, os alertas e os indicadores. Os filtros ligados viram chips sobre o mapa; o ✕ tira um de cada vez.',
      dica: 'Troque a visualização para "Saúde", depois "Chuva e obras", e volte para "Cidade inteira".',
      rota: '#/painel', alvo: '#gavetas', lado: 'esquerda',
      antes: () => { if (gavetaDaVez() !== 'filtros') clicar('btn-filtros'); },
    },
    {
      titulo: 'Cada ponto é um problema',
      texto: 'Todos já estão com alguém, com responsável e prazo correndo. Cor = gravidade, ícone = tipo. Pontos próximos viram um círculo com o total; clicar nele aproxima. Os que pulsam passaram do prazo: esses, sim, são com o prefeito. A Legenda, no canto, explica as cores e conta o que está no mapa.',
      dica: 'Passe o mouse num ponto. Aperte N para simular uma ocorrência: ela chega já encaminhada.',
      rota: '#/painel', alvo: '#mapa',
      antes: () => { fecharGaveta(); window.scrollTo(0, 0); },
    },
    {
      titulo: '🗂 Camadas: a cidade funcionando',
      texto: 'Além dos problemas, o mapa mostra os serviços, em grupos: leitos, medicamentos, vigilância em saúde, áreas de risco, frota, trânsito, B.O.s, coleta, obras, escolas, prédios públicos, economia local, grandes eventos e mais. Com duas ou mais ligadas, "Só o que pede atenção" esconde o que está em dia; passar o mouse numa camada destaca só ela.',
      dica: (GC.trocarNomes || ((t) => t))('Ligue "Áreas de risco": o Morro da Vila Nova está vermelho e ainda não foi atingido. Depois ligue "Coleta de lixo".'),
      rota: '#/painel', alvo: '#gavetas', lado: 'esquerda',
      antes: () => { window.scrollTo(0, 0); if (gavetaDaVez() !== 'camadas') clicar('btn-camadas'); },
    },
    {
      titulo: '🕰 Linha do tempo',
      texto: 'O botão do relógio, no canto do mapa, volta no tempo: escolha um dia (até um ano atrás) e a hora, ou toque o dia inteiro em 24 segundos. "Comparar" põe dois períodos lado a lado, em dois mapas ou numa tabela, e mostra onde os alertas subiram. Enquanto você olha o passado, alerta novo chega numa linha discreta no alto.',
      dica: 'Clique no relógio, arraste a régua para a manhã e depois volte com "Ao vivo".',
      rota: '#/painel', alvo: '.ctrl-linha-tempo', lado: 'esquerda',
      antes: () => { fecharGaveta(); },
    },
    {
      titulo: '☀ Resumo do dia e da semana',
      texto: 'Na base do mapa: o Resumo do dia (o que pede decisão hoje e o que vai estourar em 2 horas), o Resumo da semana (o que andou e o que vem aí), "Desde a última visita" (o que mudou enquanto você esteve fora) e os Indicadores.',
      dica: 'Abra "Desde a última visita".',
      rota: '#/painel', alvo: '#doca', lado: 'acima',
      antes: () => { fecharGaveta(); fecharLinhaTempo(); },
    },
    {
      titulo: '🔔 Alertas: o que precisa de você',
      texto: 'Uma gaveta pela direita, sem cobrir o mapa. "Pendentes" só traz o que fugiu do normal, e cada item diz o porquê: ⏰ fora do prazo ou perto de estourar, 🤝 mais de uma secretaria, 🔁 caso que se repete no bairro. "Ativos" lista tudo; "Cobranças" acompanha o que você cobrou, perguntou ou delegou.',
      rota: '#/painel', alvo: '#gavetas', lado: 'esquerda',
      antes: () => { if (gavetaDaVez() !== 'atencao') clicar('btn-alertas'); },
    },
    {
      titulo: 'O detalhe mostra o motivo',
      texto: 'A regra que disparou, os números, a linha do tempo e os dois prazos: pôr equipe em campo e resolver. A secretaria trabalha por aqui: despacha a equipe, pausa com motivo, pede mais prazo ou devolve para a pasta certa.',
      rota: '#/painel', alvo: '#gavetas', lado: 'esquerda',
      antes: () => { if (!gavetaAberta()) { const c = cartaoHospital(); if (c) c.click(); } },
    },
    {
      titulo: 'Agir: o prefeito não aciona, ele cobra',
      texto: '📣 Cobrar: a secretaria responde por escrito, no prazo. ⚡ Priorizar: o tempo que falta cai pela metade. 🚨 Gabinete de crise: reúne as secretarias. Em "Mais ações": pedir explicação, delegar, adiar com motivo, acionar órgão de fora, avisar a população. Errou? "Desfazer" (ou Ctrl+Z) volta atrás.',
      dica: 'Clique em 📣 Cobrar: a cobrança espera a resposta da secretaria (nada responde sozinho).',
      rota: '#/painel', alvo: '#gavetas', lado: 'esquerda',
      antes: () => { if (!gavetaAberta()) { const c = cartaoHospital(); if (c) c.click(); } },
    },
    {
      titulo: '🛞 Maia',
      texto: 'O prefeito também pode perguntar: leitos de UTI, onde vai alagar, obras atrasadas, o que vem aí na agenda de entregas… A resposta vem com gráfico, de onde saíram os números e um botão que abre a camada certa no mapa. O botão "Ações" traz pedidos prontos, como o briefing do dia, o relatório da semana e o card para as redes. A IA aqui é simulada.',
      dica: 'Pergunte "Como estão os leitos de UTI?" e clique no botão que abre o mapa. Esc limpa o mapa.',
      rota: '#/painel', alvo: '#gavetas', lado: 'esquerda',
      antes: () => { if (gavetaDaVez() !== 'copiloto') clicar('chat-aba'); },
    },
    {
      titulo: '▦ Indicadores e widgets',
      texto: 'Indicadores, na base do mapa, sobe uma gaveta com duas abas: Painel (os widgets da visualização) e Fichas (cada indicador com meta, fórmula e fonte). Um widget pode ser fixado sobre o mapa pelo alfinete; quais aparecem, e em que ordem, se escolhe no botão Personalizar, no alto da gaveta.',
      dica: 'Fixe um widget no mapa pelo alfinete do cartão.',
      rota: '#/painel', alvo: '#widgets',
      antes: () => { fecharGaveta(); if (document.getElementById('ir-dashboard').getAttribute('aria-expanded') !== 'true') clicar('ir-dashboard'); },
    },
    {
      titulo: '🔔 Central de alertas',
      texto: 'A versão completa da gaveta Alertas: tudo o que está acontecendo, numa tabela que segue os filtros do mapa, com busca, agrupamento, casos recorrentes, cobrança em lote e CSV. As regras que disparam cada alerta ficam no atalho "Regras de alerta": regra gerando alarme demais? Pause.',
      dica: 'Marque duas linhas e veja as ações em lote.',
      rota: '#/alertas', alvo: '#tela-alertas',
    },
    {
      titulo: '🚨 Gabinete de crise',
      texto: 'Quando um problema envolve várias secretarias, o gabinete reúne todas, com demandas por pasta, prazos e as questões que a sala precisa responder, a partir de um modelo pronto para cada tipo de crise. Com um gabinete aberto, o painel entra no modo de crise: faixa no topo, relógio da crise e a vista "Sala de crise".',
      rota: '#/crise', alvo: '#tela-crise',
    },
    {
      titulo: 'Quem está dando conta',
      texto: 'Se o prefeito não aciona cada coisa, ele precisa saber quem entrega: quanto foi resolvido no mês, quanto ficou no prazo e quem está atrasando. Cada secretaria tem a sua página, com 12 meses de evolução, metas pactuadas e plano de ação.',
      rota: '#/secretarias', alvo: '#tela-secretarias',
    },
    {
      titulo: '🎯 Plano de governo',
      texto: 'Os compromissos da gestão, com o progresso tirado dos indicadores e das entregas ligadas a eles, ou informado pela secretaria. O placar no topo filtra por situação, e a ficha de cada compromisso abre ao lado.',
      rota: '#/metas', alvo: '#tela-metas',
    },
    {
      titulo: '📅 Agenda de entregas',
      texto: 'Toda obra, serviço e programa com data: o que vem aí, o que está fora do prazo e o que já foi entregue. A secretaria confirma ou remarca com motivo, e o prefeito marca a inauguração.',
      rota: '#/entregas', alvo: '#tela-entregas',
    },
    {
      titulo: '☀ Calendário sazonal',
      texto: 'Chuvas, dengue, férias, festas: o que costuma acontecer em cada mês, com o pico tirado do histórico e o que fazer antes. Cada ação pode virar uma demanda para a secretaria, com prazo sugerido na véspera da temporada.',
      rota: '#/sazonal', alvo: '#tela-sazonal',
    },
    {
      titulo: '📋 Demandas',
      texto: 'Tudo o que foi passado para alguém fazer, de um alerta, de uma temporada, do gabinete de crise ou avulso: quem faz, até quando e o que já andou. Quem executa recebe no Portal do servidor, dá notícia e tira dúvida por lá.',
      rota: '#/demandas', alvo: '#tela-tarefas',
    },
    {
      titulo: '📊 Cruzamento de dados',
      texto: 'Dois indicadores lado a lado, bairro por bairro: onde os dois estão ruins ao mesmo tempo? O resultado pinta o mapa em grupos e diz o quanto os dois andam juntos.',
      rota: '#/cruzamento', alvo: '#tela-cruzamento',
    },
    {
      titulo: 'Relatório pronto para a reunião',
      texto: 'O executivo dos últimos 30 dias, com recomendações: quem cobrar, sobre o quê e por quê. Também por secretaria, bairro, entregas ou comparação. "Montar" escolhe as seções; sai em PDF, Word ou Excel, com a marca da Prefeitura.',
      dica: 'Clique em ⬇ PDF.',
      rota: '#/relatorios/executivo/-/30', alvo: '#tela-relatorios',
    },
    {
      titulo: '🏙 Mais opções e a demonstração',
      texto: 'No seu avatar ficam o modo telão (para a sala de situação), os dados por trás dos números, regras de alerta, prazos, usuários e permissões, auditoria e personalização. Em Demonstração: três cidades de portes diferentes e o perfil, para ver o painel como secretário, diretor de unidade, servidor ou cidadão.',
      dica: 'Troque o perfil para um secretário e veja o "Para fazer hoje" no Resumo do dia.',
      rota: '#/painel', alvo: '#menu-mais', lado: 'esquerda',
      antes: () => {
        window.scrollTo(0, 0);
        const menu = document.getElementById('menu-mais');
        if (menu && menu.hidden) clicar('btn-mais');
      },
    },
    {
      titulo: 'É isso.',
      texto: 'Tudo o que o prefeito precisa saber da cidade, num lugar só: ele vê a cidade, entende o que saiu do normal (e o que vai sair, como a chuva nas encostas), age só ali e acompanha quem entrega. Próximos passos: dados reais das secretarias e a IA real.',
      rota: '#/painel',
      antes: () => { window.scrollTo(0, 0); const menu = document.getElementById('menu-mais'); if (menu && !menu.hidden) clicar('btn-mais'); },
    },
  ];

  // ======================= Roteiros por perfil =======================
  // Ata de 03/12/2026 (preparação para Itapipoca): roteiros curtos por perfil, para quem apresenta só falar e
  // apertar → (o roteiro navega sozinho). index.html?roteiro=prefeito e
  // index.html?perfil=setor&area=educacao&roteiro=educacao. Os números vêm dos dados na hora (texto pode ser função).
  const ed = () => (GC.educacao ? GC.educacao.resumo() : null);
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const cidade = () => (GC.cidade ? GC.cidade.nome : 'a cidade');
  const ligarEscolas = () => { const t = document.getElementById('toggle-escolas'); if (t && !t.checked) t.click(); };
  // Abre a ficha/popup de uma escola crítica (o pino é HTML: um clique abre).
  const abrirEscolaCritica = () => setTimeout(() => {
    const pino = document.querySelector('.marcador-escola.critica') || document.querySelector('.marcador-escola.atencao');
    if (pino) pino.click();
  }, 900);
  // Rola até o alvo do passo (as abas da Educação são longas) e, se pedir, clica em algo dele. Tenta por até 3 s,
  // porque a tela pode ainda estar sendo montada.
  const rolarPara = (sel, depois) => {
    let n = 0;
    const tentar = () => {
      const el = document.querySelector(sel);
      if (el && el.getBoundingClientRect().width) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (depois) setTimeout(depois, 500); return; }
      if (++n < 15) setTimeout(tentar, 200);
    };
    tentar();
  };
  const clicarSeletor = (sel) => { const el = document.querySelector(sel); if (el) el.click(); };
  const rede = () => (GC.redeEducacao ? GC.redeEducacao : null);
  const ctxRede = () => ({ ocorrencias: GC.storeAtual && GC.storeAtual.todas ? GC.storeAtual.todas() : undefined });
  const ponteCalugi = () => { const r = rede(); if (!r) return null; const ps = r.ponte(ctxRede()); return ps.find((p) => p.tipo === 'estrada') || ps[0] || null; };
  const ROTEIROS = {
    prefeito: {
      nome: 'Roteiro do prefeito',
      passos: [
        { titulo: () => `${cidade()} agora`,
          texto: () => 'A primeira tela é a cidade em uma frase: o que está aberto, o que espera decisão do prefeito e o que vem por aí. Nada de menu: cada número leva direto ao que importa.',
          rota: '#/inicio', antes: () => { fecharGaveta(); window.scrollTo(0, 0); } },
        { titulo: 'O município inteiro no mapa',
          texto: () => `Sede, zona rural e os 11 distritos, dentro do limite oficial do IBGE${GC.cidade && GC.cidade.fatos ? ` (${fmt(Math.round(GC.cidade.fatos.areaKm2))} km², ${fmt(GC.cidade.fatos.populacao)} habitantes no Censo 2022)` : ''}. Cada ponto é um problema que já está com alguém, com prazo correndo.`,
          rota: '#/painel', alvo: '#mapa', antes: () => { fecharGaveta(); } },
        { titulo: '🎓 As escolas municipais',
          texto: () => { const r = ed(); return r ? `${r.escolas.length} escolas e ${fmt(r.alunos)} matrículas (Censo Escolar 2025), cada uma no seu endereço. Verde está em dia; laranja e vermelho pedem atenção: ${r.emAlerta.length} hoje.` : 'As escolas da rede, cada uma no seu lugar.'; },
          dica: 'Clique numa escola de Assunção ou de Arapari (serra) e veja o motivo.',
          rota: '#/painel', alvo: '#mapa', antes: () => { fecharGaveta(); ligarEscolas(); } },
        { titulo: '🔔 Só o que precisa do prefeito',
          texto: 'A gaveta de alertas traz só o que saiu do normal, e cada item diz por quê: fora do prazo, mais de uma secretaria, caso que se repete. O resto as secretarias resolvem sozinhas.',
          rota: '#/painel', alvo: '#gavetas', lado: 'esquerda', antes: () => { if (gavetaDaVez() !== 'atencao') clicar('btn-alertas'); } },
        { titulo: '📣 O prefeito não aciona, ele cobra',
          texto: 'No detalhe, o motivo e os dois prazos. Cobrar pede resposta por escrito da secretaria, no prazo; Priorizar corta o tempo pela metade; o Gabinete de crise reúne as pastas quando o problema é de todas.',
          dica: 'Clique em 📣 Cobrar.',
          rota: '#/painel', alvo: '#gavetas', lado: 'esquerda', antes: () => { if (!gavetaAberta()) { const c = cartaoHospital(); if (c) c.click(); } } },
        { titulo: '🛞 Pergunte à Maia',
          texto: 'Em vez de procurar a tela, o prefeito pergunta. A resposta vem com o número, de onde ele saiu e um botão que abre o mapa no lugar certo.',
          dica: 'Pergunte: "Quais escolas estão sem professor?"',
          rota: '#/painel', alvo: '#gavetas', lado: 'esquerda', antes: () => { if (gavetaDaVez() !== 'copiloto') clicar('chat-aba'); } },
        { titulo: 'Quando o problema de uma pasta cai na outra',
          texto: () => { const p = ponteCalugi(); return p ? `${p.titulo} é um alerta da ${p.pasta}, mas quem sente é a escola: ${p.efeito}. A página da Educação mostra isso sozinha, e o alerta da outra pasta passa a mostrar o efeito nas escolas.` : 'O que é de uma secretaria e pesa na outra aparece nas duas: a estrada da Infraestrutura mostra as rotas escolares que pararam.'; },
          dica: 'Clique em "Abrir o alerta" da estrada e veja o bloco "Na Educação".',
          rota: '#/secretaria/educacao', alvo: '.edu-ponte li', antes: () => { fecharGaveta(); rolarPara('.edu-ponte'); } },
        { titulo: '🎯 Plano de governo',
          texto: 'Os compromissos da gestão com o progresso medido pelos indicadores e pelas entregas, e o que está fora do ritmo.',
          rota: '#/metas', alvo: '#tela-metas' },
        { titulo: '💰 Orçamento e o piso da Educação',
          texto: 'Execução por secretaria e por programa, a projeção até dezembro e os limites: o piso da Educação (25%), o da Saúde (15%) e a despesa com pessoal.',
          rota: '#/orcamento', alvo: '#tela-orcamento' },
        { titulo: 'O dinheiro que depende da escola',
          texto: () => { const r = rede(); const m = r ? r.dinheiro(ctxRede()) : null; return m && m.real ? `Cerca de R$ ${Math.round(m.total / 1e6)} milhões por ano dependem do resultado da Educação: o VAAR do Fundeb (R$ ${Math.round(m.vaar.valor / 1e6)} milhões em 2026, o ${m.vaar.posicaoCE}º maior do Ceará) e a parte do ICMS que o Estado distribui pela alfabetização. Cada turma do 2º ano conta.` : 'O VAAR do Fundeb e a parte do ICMS distribuída pela educação: o dinheiro que depende do resultado da escola.'; },
          rota: '#/secretaria/educacao/recursos', alvo: '.edu-dinheiro', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-dinheiro'); } },
        { titulo: 'A matrícula, do celular da família à Secretaria',
          texto: () => { const m = GC.matriculasRede ? GC.matriculasRede.resumo(ctxRede()) : null; return m ? `A família pede a vaga pelo Portal do Cidadão e a Secretaria responde aqui: ${m.contagem.total} pedidos para 2027, ${m.contagem.portal} pelo portal. A tela mostra onde falta vaga (a creche, ${m.creche.faltam} crianças) e o que a matrícula vale: quem está matriculado no Censo de maio conta para o Fundeb do ano seguinte.` : 'O pedido de vaga pelo portal chega à Secretaria, que responde no mesmo lugar.'; },
          rota: '#/secretaria/educacao/matriculas', alvo: '.edu-matricula', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-matricula'); } },
        { titulo: 'Professores de 2027 e o concurso',
          texto: () => { const l = GC.redeEscolas ? GC.redeEscolas.lotacao(ctxRede()) : null; return l ? `${String(l.quadro2026.pctTemporario).replace('.', ',')}% dos professores de 2026 são temporários.${l.concurso.mp ? ` O MP recomendou concurso para ${l.concurso.mp.cargos.toLocaleString('pt-BR')} cargos efetivos vagos na Prefeitura.` : ''} O seletivo de 2026 resolve 2027, mas ainda faltam ${l.falta.professores} professores e ${l.falta.monitores} monitores, nas escolas mais longe. A tela mostra onde, e quanto custa.` : 'Professores e monitores de 2027.'; },
          rota: '#/secretaria/educacao/professores', alvo: '.edu-abre', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-abre'); } },
        { titulo: '📄 Relatório pronto para a reunião',
          texto: 'O executivo dos últimos 30 dias, com quem cobrar e por quê. Sai em PDF, Word ou Excel, com a marca da Prefeitura.',
          rota: '#/relatorios/executivo/-/30', alvo: '#tela-relatorios' },
        { titulo: 'O Atlas como porta de entrada da Educação',
          texto: 'O que se viu é a etapa final: a informação para decidir. O próximo passo é a operação da rede ligada a ela, da matrícula ao acompanhamento do aluno, frequência e faltas, professor online, numa base de dados única, com perguntas e respostas e previsão.',
          rota: '#/inicio', antes: () => { fecharGaveta(); window.scrollTo(0, 0); } },
      ],
    },
    educacao: {
      nome: 'Roteiro da Secretaria de Educação',
      passos: [
        { titulo: 'A Secretaria de Educação, num lugar só',
          texto: 'Neste perfil a tela é só da pasta: as escolas, os alunos, o transporte, os prazos e o dinheiro da Educação. O que é de outra secretaria só aparece quando pesa na escola.',
          rota: '#/inicio', antes: () => { fecharGaveta(); window.scrollTo(0, 0); } },
        { titulo: 'Hoje: o dia de aula',
          texto: () => { const r = rede(); const d = r ? r.dia(ctxRede()) : null; return d ? `${d.alunosSemAula.toLocaleString('pt-BR')} alunos estão sem aula agora, em ${d.comProblema} das ${d.escolas} escolas. É a tela de abrir toda manhã: o que o motorista, a diretora, o GPS e o diário de classe avisaram vira a lista do que precisa da secretária.` : 'O dia de aula: rotas, professores, água e frequência.'; },
          rota: '#/secretaria/educacao', alvo: '.edu-abre', antes: () => { fecharGaveta(); rolarPara('.edu-abre'); } },
        { titulo: 'Precisa de você agora',
          texto: () => { const r = rede(); const d = r ? r.dia(ctxRede()) : null; const p = d && d.rotas.lista.find((x) => x.situacao === 'parada'); return p ? `${p.nome} parada: ${p.alunos} alunos da ${p.escola} esperando. Um clique passa a demanda do ônibus reserva; outro chama os substitutos das ${d.professores.semCobertura} turmas sem professor.` : 'Cada problema do dia com a ação ao lado: ônibus reserva, substitutos, aviso às famílias.'; },
          dica: 'Clique em "Mandar o ônibus reserva".',
          rota: '#/secretaria/educacao', alvo: '.edu-pedem', antes: () => rolarPara('.edu-pedem') },
        { titulo: 'O que vem de outras secretarias',
          texto: () => { const p = ponteCalugi(); return p ? `${p.titulo}: o alerta é da ${p.pasta}, mas ${p.efeito}. A Educação vê na hora, e a Maia liga o alerta às escolas pela comunidade, mesmo quando a outra pasta não marcou a Educação.` : 'Estrada interrompida, comunidade sem água: o problema é de outra pasta, mas quem sente é a escola.'; },
          rota: '#/secretaria/educacao', alvo: '.edu-ponte', antes: () => rolarPara('.edu-ponte') },
        { titulo: 'Rotas, frota e frequência',
          texto: 'Cada rota do transporte escolar com a situação de hoje e a vistoria do Detran. A frequência chega pelo diário de classe; a escola sem sinal lança quando volta à sede.',
          rota: '#/secretaria/educacao', alvo: '.edu-rotas', antes: () => rolarPara('.edu-rotas') },
        { titulo: 'Matrícula 2027',
          texto: () => { const m = GC.matriculasRede ? GC.matriculasRede.resumo(ctxRede()) : null; return m ? `${String(m.renovacao.pct).replace('.', ',')}% dos alunos já renovaram, e ${m.contagem.total} pedidos de vaga nova chegaram, ${m.contagem.portal} pelo Portal do Cidadão. Cada pedido tem resposta aqui e a família vê no portal. O aperto é a creche: ${m.creche.faltam} crianças sem vaga. Quem não renova vai para a busca ativa; quem sai do 9º ano, para o Estado; quem precisa de ônibus, para as rotas.` : 'Renovação, pedidos de vaga pelo portal, creche, 9º ano e transporte, ligados.'; },
          dica: 'Clique em "Confirmar na 1ª opção" num pedido.',
          rota: '#/secretaria/educacao/matriculas', alvo: '.edu-pedidos', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-pedidos'); } },
        { titulo: 'Cada escola numa ficha',
          texto: () => { const r = GC.redeEscolas ? GC.redeEscolas.resumo(ctxRede(), GC.lerOverridesEscolas ? GC.lerOverridesEscolas() : {}) : null; return r ? `A aba Escolas mostra as ${GC.data.educacao.escolas.length} escolas, as que pedem atenção primeiro: ${r.merenda.sem.length} sem merenda hoje, ${r.dias.repor.length + r.dias.risco.length} que ainda não fecham os 200 dias letivos, obras e manutenção. Um clique abre a ficha: tudo da escola numa página, para levar na visita.` : 'Cada escola numa página: alunos, professores, merenda, prédio, dias letivos e aprendizagem.'; },
          dica: 'Clique numa escola da lista.',
          rota: '#/secretaria/educacao/escolas', alvo: '.edu-escolas', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-escolas'); } },
        { titulo: 'Professores para 2027',
          texto: () => { const l = GC.redeEscolas ? GC.redeEscolas.lotacao(ctxRede()) : null; return l ? `A lotação de 2027 escola por escola: ${l.necessidade.professores.toLocaleString('pt-BR')} professores para ${l.necessidade.turmas.toLocaleString('pt-BR')} turmas, ${l.efetivos2027} efetivos que ficam e o seletivo nº ${l.seletivo.numero}${l.seletivo.real ? ` (${l.seletivo.vagas} vagas)` : ''}. Ainda faltam ${l.falta.professores} professores e ${l.falta.monitores} monitores, nas escolas mais longe.${l.concurso.mp ? ' E o MP cobra concurso: a resposta ao ofício sai pronta.' : ''}` : 'Professores e monitores de 2027, escola por escola.'; },
          rota: '#/secretaria/educacao/professores', alvo: '.edu-abre', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-abre'); } },
        { titulo: 'Merenda e inclusão',
          texto: () => { const r = GC.redeEscolas ? GC.redeEscolas.resumo(ctxRede(), GC.lerOverridesEscolas ? GC.lerOverridesEscolas() : {}) : null; return r ? `A merenda de cada escola, com a escola mais perto para remanejar quando falta, e a compra da agricultura familiar (${String(r.merenda.pnae.afPct).replace('.', ',')}%, o mínimo é 45%). Na aba Inclusão, os ${r.inclusao.total.toLocaleString('pt-BR')} alunos da educação especial, os monitores que faltam e as escolas longe da sala de recursos.` : 'Merenda e educação especial, escola por escola.'; },
          rota: '#/secretaria/educacao/merenda', alvo: '.edu-merenda', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-merenda'); } },
        { titulo: 'Aprendizagem turma a turma',
          texto: () => { const r = rede(); const a = r ? r.aprendizagem() : null; return a ? `${String(a.alfabetizadosPct).replace('.', ',')}% das crianças do 2º ano estão alfabetizadas na diagnóstica de saída, e ${a.naoAlfabetizados} ainda não leem com autonomia. A lista "Visitar esta semana" diz onde estão, turma a turma.${a.real ? ` O dado oficial: ${String(a.real.alfabetizacao.pct).replace('.', ',')}% em ${a.real.alfabetizacao.ano}, ${a.real.alfabetizacao.posicao}.` : ''}` : 'A alfabetização do 2º ano, turma a turma.'; },
          rota: '#/secretaria/educacao/aprendizagem', alvo: '.edu-visitar', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-visitar'); } },
        { titulo: 'Busca ativa',
          texto: () => { const r = rede(); const b = r ? r.buscaAtiva(ctxRede(), (GC.lerBuscaAtiva && GC.lerBuscaAtiva()) || {}) : null; return b ? `${b.abertos} estudantes com 3 ou mais faltas seguidas, cada um numa etapa: a escola liga, visita a família, o CRAS acompanha, o Conselho Tutelar entra. Só código e iniciais; o nome fica na escola. ${b.bolsaFamilia.abaixo} são do Bolsa Família e precisam do motivo no Sistema Presença. Logo abaixo, quem tem sinais de risco antes das 3 faltas, com os motivos escritos.` : 'Quem está faltando e em que etapa está.'; },
          dica: 'Clique num cartão e encaminhe ao CRAS.',
          rota: '#/secretaria/educacao/busca', alvo: '.edu-fluxo', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-fluxo'); } },
        { titulo: 'O dinheiro em jogo',
          texto: () => { const r = rede(); const m = r ? r.dinheiro(ctxRede()) : null; return m && m.real ? `Cerca de R$ ${Math.round(m.total / 1e6)} milhões por ano dependem do resultado: o VAAR do Fundeb (R$ ${Math.round(m.vaar.valor / 1e6)} milhões em 2026) e a parte do ICMS que o Ceará reparte pela alfabetização. As cinco condições do VAAR e as escolas abaixo de 80% de participação no Saeb ficam à vista.` : 'O VAAR e o ICMS da educação: o que depende de resultado.'; },
          rota: '#/secretaria/educacao/recursos', alvo: '.edu-dinheiro', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-dinheiro'); } },
        { titulo: 'Os prazos da pasta',
          texto: 'Censo Escolar, SIOPE, Sistema Presença, Saeb: o que vence, de quem é e de onde vem a regra. Cada item vira demanda com um clique.',
          rota: '#/secretaria/educacao/prazos', alvo: '.edu-prazos', antes: () => { window.scrollTo(0, 0); rolarPara('.edu-prazos'); } },
        { titulo: 'Ofício respondido em minutos',
          texto: 'O ofício do Ministério Público sobre o VAAR: a Maia separa o que foi pedido, busca os números da rede e escreve a resposta. A secretária confere o que está marcado, baixa no Word e assina.',
          rota: '#/secretaria/educacao/oficios', alvo: '.edu-oficio',
          antes: () => { window.scrollTo(0, 0); rolarPara('[data-edu="oficio"][data-id="of-mp-vaar"]', () => { clicarSeletor('[data-edu="oficio"][data-id="of-mp-vaar"]'); setTimeout(() => clicarSeletor('[data-edu="rascunhar"]'), 400); }); } },
        { titulo: '📄 Relatório da Educação',
          texto: 'O relatório da pasta nos últimos 30 dias, para a reunião com o prefeito ou com o Conselho Municipal de Educação, em PDF, Word ou Excel.',
          rota: '#/relatorios/secretaria/educacao/30', alvo: '#tela-relatorios' },
        { titulo: 'O próximo passo: a operação da rede',
          texto: 'Hoje a Secretaria acompanha a rede por aqui, e a matrícula já mostra o caminho: o pedido da família pelo portal chega à Secretaria, que responde no mesmo lugar. Com o projeto, ela passa a operar nele: matrícula, diário de classe, frequência e faltas, transporte, aluno e professor online, numa base única, com perguntas e respostas e previsão de evasão.',
          rota: '#/inicio', antes: () => { fecharGaveta(); window.scrollTo(0, 0); } },
      ],
    },
  };
  GC.ROTEIROS = ROTEIROS;

  // Qual gaveta (Filtros, Camadas, Widgets, Maia, alerta) está aberta.
  const gavetaDaVez = () => document.getElementById('gavetas').dataset.aberta || null;
  const gavetaAberta = () => gavetaDaVez() === 'alerta';
  const clicar = (id) => { const el = document.getElementById(id); if (el) el.click(); };

  // Qualquer gaveta fecha no Esc.
  function fecharGaveta() {
    if (gavetaDaVez()) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }
  // A linha do tempo ocupa a base do mapa: sai da frente no começo e no passo da doca.
  function fecharLinhaTempo() {
    if (!document.body.classList.contains('com-linha-tempo')) return;
    const b = document.querySelector('.ctrl-linha-tempo');
    if (b) b.click();
  }

  function cartaoHospital() {
    const cartoes = [...document.querySelectorAll('#gaveta-atencao .alerta-item')];
    return cartoes.find((c) => /hospital/i.test(c.textContent)) || cartoes[0];
  }

  // Alvo visível do passo (null: cartão no centro da tela).
  function elementoAlvo(passo) {
    const el = passo.alvo && document.querySelector(passo.alvo);
    return el && el.getBoundingClientRect().width ? el : null;
  }

  GC.criarTour = function (passosDoTour = PASSOS) {
    const PASSOS = passosDoTour; // sombra de propósito: o roteiro troca a lista inteira
    const foco = document.createElement('div');
    foco.className = 'tour-foco';
    const cartao = document.createElement('div');
    cartao.className = 'tour-cartao';
    cartao.setAttribute('role', 'dialog');
    cartao.setAttribute('aria-live', 'polite');
    let atual = -1;
    let relogio = null;

    function posicionar() {
      const passo = PASSOS[atual];
      const el = passo && elementoAlvo(passo);
      // Contas em pixels da tela; o que vai para o CSS passa por px() (o painel tem zoom: GC.escalaTela).
      const z = GC.escalaTela ? GC.escalaTela() : 1;
      const px = (v) => `${v / z}px`;
      const vw = innerWidth;
      const vh = innerHeight;
      const m = 16;
      const c = cartao.getBoundingClientRect();
      if (!el) {
        foco.classList.add('sem-alvo');
        Object.assign(foco.style, { left: px(vw / 2), top: px(vh / 2), width: '0px', height: '0px' });
        Object.assign(cartao.style, { left: px((vw - c.width) / 2), top: px((vh - c.height) / 2) });
        return;
      }
      foco.classList.remove('sem-alvo');
      // Recorta o alvo à janela (as telas com rolagem passam da altura da tela).
      const b = el.getBoundingClientRect();
      const r = { left: Math.max(b.left, 0), top: Math.max(b.top, 0), right: Math.min(b.right, vw), bottom: Math.min(b.bottom, vh) };
      Object.assign(foco.style, { left: px(r.left - 6 * z), top: px(r.top - 6 * z), width: px(r.right - r.left + 12 * z), height: px(r.bottom - r.top + 12 * z) });

      const limitar = (v, min, max) => Math.min(Math.max(v, min), max);
      const xAlinhado = limitar(r.left, m, vw - c.width - m);
      const yAlinhado = limitar(r.top, m, vh - c.height - m);
      const opcoes = [
        { lado: 'abaixo', left: xAlinhado, top: r.bottom + 14, cabe: r.bottom + 14 + c.height <= vh - m },
        { lado: 'acima', left: xAlinhado, top: r.top - 14 - c.height, cabe: r.top - 14 - c.height >= m },
        { lado: 'direita', left: r.right + 14, top: yAlinhado, cabe: r.right + 14 + c.width <= vw - m },
        { lado: 'esquerda', left: r.left - 14 - c.width, top: yAlinhado, cabe: r.left - 14 - c.width >= m },
      ].sort((a, b) => (b.lado === passo.lado) - (a.lado === passo.lado));
      // Alvo grande (uma tela inteira): o cartão fica por cima, no canto de baixo.
      const pos = opcoes.find((o) => o.cabe) || { left: limitar(r.right - c.width - 24, m, vw - c.width - m), top: limitar(r.bottom - c.height - 24, m, vh - c.height - m) };
      Object.assign(cartao.style, { left: px(pos.left), top: px(pos.top) });
    }

    const valor = (v) => (typeof v === 'function' ? v() : v);
    function desenhar() {
      const passo = PASSOS[atual];
      const ultimo = atual === PASSOS.length - 1;
      cartao.innerHTML = `
        <div class="tour-topo"><span>Passo ${atual + 1} de ${PASSOS.length}</span><button type="button" class="tour-sair" aria-label="Sair do tour">✕</button></div>
        <h3>${GC.escaparHtml(valor(passo.titulo))}</h3>
        <p>${GC.escaparHtml(valor(passo.texto))}</p>
        ${passo.dica ? `<p class="tour-dica">👉 ${GC.escaparHtml(valor(passo.dica))}</p>` : ''}
        <div class="tour-barra"><i style="width:${((atual + 1) / PASSOS.length) * 100}%"></i></div>
        <div class="tour-pe">
          <button type="button" class="btn-sec tour-voltar"${atual === 0 ? ' disabled' : ''}>← Voltar</button>
          <button type="button" class="tour-proximo">${ultimo ? 'Concluir ✓' : 'Próximo'}</button>
        </div>`;
      cartao.querySelector('.tour-sair').onclick = encerrar;
      cartao.querySelector('.tour-voltar').onclick = () => ir(atual - 1);
      cartao.querySelector('.tour-proximo').onclick = () => (ultimo ? encerrar() : ir(atual + 1));
      posicionar();
    }

    function ir(i) {
      if (i < 0 || i >= PASSOS.length) return;
      atual = i;
      const passo = PASSOS[i];
      const trocouTela = passo.rota && location.hash !== passo.rota;
      if (passo.rota && passo.rota !== '#/painel') { fecharGaveta(); fecharLinhaTempo(); }
      if (trocouTela) location.hash = passo.rota;
      // Vindo de outra tela, o painel dela leva um instante para sair da frente do mapa.
      if (passo.antes) setTimeout(passo.antes, trocouTela ? 450 : 0);
      desenhar();
      if (typeof passo.texto === 'function') setTimeout(() => { if (atual === i) desenhar(); }, 1600);
    }

    function teclas(ev) {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (ev.key === 'ArrowRight') ir(atual + 1);
      if (ev.key === 'ArrowLeft') ir(atual - 1);
    }

    function iniciar(passo = 1) {
      if (atual >= 0) return;
      document.body.append(foco, cartao);
      document.addEventListener('keydown', teclas);
      // Telas, gaveta e mapa mudam de tamanho com transições: o destaque acompanha.
      relogio = setInterval(posicionar, 200);
      addEventListener('resize', posicionar);
      ir(Math.min(Math.max(passo, 1), PASSOS.length) - 1);
    }

    function encerrar() {
      atual = -1;
      clearInterval(relogio);
      removeEventListener('resize', posicionar);
      document.removeEventListener('keydown', teclas);
      foco.remove();
      cartao.remove();
    }

    return { iniciar, encerrar, passos: PASSOS };
  };

  document.addEventListener('DOMContentLoaded', () => {
    const tour = GC.criarTour();
    document.getElementById('btn-tour').addEventListener('click', () => tour.iniciar());
    const pedido = location.search.match(/[?&]tour(?:=(\d+))?/);
    const roteiro = new URLSearchParams(location.search).get('roteiro');
    if (roteiro && ROTEIROS[roteiro]) setTimeout(() => GC.criarTour(ROTEIROS[roteiro].passos).iniciar(1), 2200);
    else if (pedido) setTimeout(() => tour.iniciar(Number(pedido[1]) || 1), 1500);
    // Menu ⋯ › Demonstração: os roteiros abrem no perfil certo (o da Educação troca para o perfil da pasta).
    const url = (id, perfil, area) => {
      const u = new URL(location.href);
      u.searchParams.set('roteiro', id);
      u.searchParams.set('perfil', perfil);
      if (area) u.searchParams.set('area', area); else u.searchParams.delete('area');
      u.hash = '';
      return u.toString();
    };
    document.querySelectorAll('[data-roteiro]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.roteiro;
      location.href = id === 'educacao' ? url(id, 'setor', 'educacao') : url(id, 'prefeito');
    }));
  });
})(window.GC = window.GC || {});
