const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Fase 2 da spec de contratos e orçamento (docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md):
// encaminhar o vencimento (js/contratos-registro.js), remanejamento com conferência (js/orcamento-registro.js),
// permissões (quatro olhos), caixa, Resumo do dia, auditoria e confirmação.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
  'data-gestao.js', 'data-secretarias.js', 'data-usuarios.js', 'perfil.js', 'auditoria.js', 'desfazer.js', 'caixa-entrada.js', 'resumo-dia.js'];
const montar = () => carregar({ cidade: 'media' }, ...DADOS);
const js = (x) => JSON.parse(JSON.stringify(x));
const PREFEITO = { id: 'prefeito' };
const CHEFE = { id: 'u-gabinete', nome: 'Rafael Moura', perfil: 'prefeito' };
const PREFEITA = { id: 'u-prefeita', nome: 'Helena Prado', perfil: 'prefeito' };
const SEC_INFRA = { id: 'u-infraestrutura', nome: 'Secretário de Infra', perfil: 'setor', area: 'infraestrutura', nivel: 'secretario' };
const SETOR = (area) => ({ id: 'setor', area });

test('encaminhar o vencimento: as regras do objeto e a última decisão vale', () => {
  const G = montar();
  const reg = G.registroContratos;
  const quem = { quem: 'u-infraestrutura', quemNome: 'Secretário' };
  assert.equal(reg.encaminhar('obra:galeria-xv', Object.assign({ saida: 'licitar', previsto: '2026-12-01' }, quem)).motivo, 'obra');
  assert.equal(reg.encaminhar('ct-merenda', Object.assign({ saida: 'prorrogar' }, quem)).motivo, 'cedo', 'a merenda vence em 190 dias');
  assert.equal(reg.encaminhar('ct-luz', Object.assign({ saida: 'xyz' }, quem)).motivo, 'saida');
  assert.equal(reg.encaminhar('ct-luz', Object.assign({ saida: 'licitar' }, quem)).motivo, 'data');
  assert.equal(reg.encaminhar('ct-luz', Object.assign({ saida: 'licitar', previsto: '2026-01-01' }, quem)).motivo, 'data', 'data no passado');
  assert.equal(reg.encaminhar('ct-luz', Object.assign({ saida: 'encerrar' }, quem)).motivo, 'obs');
  assert.equal(reg.encaminhar('ct-luz', Object.assign({ saida: 'emergencial', previsto: '2026-11-28' }, quem)).motivo, 'obs');
  // Antes: a iluminação pede decisão; depois de prorrogar, não pede mais (e sai da caixa).
  assert.ok(G.contratos.buscar('ct-luz').precisaDecisao);
  const r = reg.encaminhar('ct-luz', Object.assign({ saida: 'prorrogar', obs: 'Com plano de melhoria do SLA' }, quem));
  assert.ok(r.ok);
  const c = G.contratos.buscar('ct-luz');
  assert.equal(c.encaminhamento.saida, 'prorrogar');
  assert.ok(!c.precisaDecisao && !c.pedeEncaminhamento);
  assert.doesNotMatch(c.porque, /sem decisão/);
  assert.match(c.porque, /Vence em 22 dias: prorrogar/);
  // Trocar a decisão: a última vale, a anterior fica no histórico.
  assert.equal(reg.encaminhar('ct-luz', Object.assign({ saida: 'prorrogar', obs: 'Com plano de melhoria do SLA' }, quem)).motivo, 'igual');
  assert.ok(reg.encaminhar('ct-luz', Object.assign({ saida: 'licitar', previsto: '2027-03-01' }, quem)).ok);
  assert.equal(G.contratos.buscar('ct-luz').encaminhamento.saida, 'licitar');
  assert.equal(reg.eventos('ct-luz').length, 2);
  // Prorrogar não cabe além da vigência máxima.
  const vig = G.data.contratos.servicos.find((x) => x.id === 'ct-ti');
  vig.vigenciaMaxima = vig.fimVigencia;
  assert.equal(reg.encaminhar('ct-ti', { saida: 'prorrogar' }).motivo, 'vigencia_maxima');
});

test('quem encaminha: a pasta do contrato e o gestor geral; o ERP (sem pasta) só a cidade; o diretor não', () => {
  const G = montar();
  const luz = G.contratos.buscar('ct-luz');
  const ti = G.contratos.buscar('ct-ti');
  const merenda = G.contratos.buscar('ct-merenda');
  assert.ok(G.podeNoContrato('encaminhar', luz, PREFEITO, CHEFE));
  assert.ok(G.podeNoContrato('encaminhar', luz, SETOR('infraestrutura'), SEC_INFRA));
  assert.ok(!G.podeNoContrato('encaminhar', luz, SETOR('saude'), { id: 'u-saude', perfil: 'setor', area: 'saude' }));
  assert.ok(G.podeNoContrato('encaminhar', ti, PREFEITO, CHEFE));
  assert.ok(!G.podeNoContrato('encaminhar', ti, SETOR('infraestrutura'), SEC_INFRA));
  assert.ok(!G.podeNoContrato('encaminhar', merenda, PREFEITO, CHEFE), 'longe do vencimento: nada a decidir');
  assert.ok(!G.podeNoContrato('encaminhar', G.contratos.buscar('obra:hm-uti'), PREFEITO, CHEFE), 'obra não se encaminha');
  const diretor = { id: 'u-infraestrutura-d1', perfil: 'setor', area: 'infraestrutura', nivel: 'unidade' };
  assert.ok(!G.podeNoContrato('encaminhar', luz, SETOR('infraestrutura'), diretor));
  assert.ok(!G.podeNoContrato('encaminhar', luz, { id: 'cidadao' }, null));
});

test('permissões novas: o catálogo, os perfis do sistema e o que cabe em perfil criado', () => {
  const G = montar();
  ['contrato.encaminhar', 'orcamento.pedir', 'orcamento.propor', 'orcamento.conferir', 'orcamento.decidir'].forEach((k) => assert.ok(G.PERMISSOES.some((p) => p.id === k), k));
  const papel = (id) => G.PERFIS_SISTEMA.find((p) => p.id === id).permissoes;
  assert.deepEqual(js(['contrato.encaminhar', 'orcamento.propor', 'orcamento.conferir', 'orcamento.decidir'].map((k) => papel('gestor_geral')[k])), ['cidade', 'cidade', 'cidade', 'cidade']);
  assert.equal(papel('gestor_geral')['orcamento.pedir'], undefined);
  assert.equal(papel('secretario')['orcamento.pedir'], 'pasta');
  assert.equal(papel('secretario')['contrato.encaminhar'], 'pasta');
  assert.equal(papel('secretario')['orcamento.conferir'], undefined);
  assert.equal(papel('diretor_unidade')['orcamento.pedir'], undefined);
  assert.equal(papel('servidor')['contrato.encaminhar'], undefined);
  // Outros gestores do painel da cidade (perfil criado de visão cidade) podem conferir; perfil de pasta, não.
  assert.deepEqual(js(G.alcancesPermitidos('cidade', 'orcamento.conferir')), ['cidade']);
  assert.deepEqual(js(G.alcancesPermitidos('pasta', 'orcamento.conferir')), []);
  assert.deepEqual(js(G.alcancesPermitidos('pasta', 'orcamento.pedir')), ['pasta']);
});

test('remanejamento: pedir recusa sem disponível, fora da pasta, repetido e quando o piso cairia', () => {
  const G = montar();
  const reg = G.registroOrcamento;
  const quem = { id: 'u-educacao', nome: 'Secretária', area: 'educacao' };
  const disp = G.orcamento.programa('edu-obras').disponivelMi;
  assert.equal(reg.pedir({ de: { programa: 'edu-obras' }, para: { programa: 'edu-transporte' }, valorMi: disp + 1, motivo: 'x' }, quem).motivo, 'disponivel');
  assert.equal(reg.pedir({ de: { programa: 'edu-obras' }, para: { programa: 'edu-transporte' }, valorMi: 0, motivo: 'x' }, quem).motivo, 'valor');
  assert.equal(reg.pedir({ de: { programa: 'edu-obras' }, para: { programa: 'edu-transporte' }, valorMi: 1, motivo: ' ' }, quem).motivo, 'motivo');
  assert.equal(reg.pedir({ de: { programa: 'infra-vias' }, para: { programa: 'edu-transporte' }, valorMi: 1, motivo: 'x' }, quem).motivo, 'outra_pasta');
  assert.equal(reg.pedir({ de: { programa: 'edu-obras' }, para: { programa: 'edu-obras' }, valorMi: 1, motivo: 'x' }, quem).motivo, 'mesmo');
  // Tirar do Ensino fundamental (que conta no piso e vai gastar tudo) para a merenda (que não conta): a projeção da
  // Educação, hoje 25,4%, cairia abaixo de 25%.
  const p = reg.pedir({ de: { programa: 'edu-fundamental' }, para: { programa: 'edu-merenda' }, valorMi: 8, motivo: 'Mais merenda' }, quem);
  assert.equal(p.motivo, 'piso');
  assert.equal(p.limite, 'educacao');
  assert.ok(p.projetadoPct < 25);
  assert.ok(reg.pedir({ de: { programa: 'edu-obras' }, para: { programa: 'edu-transporte' }, valorMi: 1, motivo: 'Rotas novas' }, quem).ok);
  assert.equal(reg.pedir({ de: { programa: 'edu-obras' }, para: { programa: 'edu-transporte' }, valorMi: 0.5, motivo: 'De novo' }, quem).motivo, 'repetido');
  // Da reserva, a secretaria pode; entre pastas, só como proposta do gestor geral.
  assert.ok(reg.pedir({ de: { reserva: true }, para: { programa: 'edu-transporte' }, valorMi: 1, motivo: 'Reserva' }, quem).ok);
  assert.ok(reg.pedir({ de: { programa: 'infra-obras' }, para: { programa: 'edu-transporte' }, valorMi: 1, motivo: 'Entre pastas' }, PREFEITA, { proposta: true }).ok);
});

test('remanejamento: conferir (outro gestor), decidir (quem não conferiu), dotações e alinhar', () => {
  const G = montar();
  const reg = G.registroOrcamento;
  const sec = { id: 'u-saude', nome: 'Secretário da Saúde', area: 'saude' };
  const iniAtencao = G.orcamento.programa('sau-atencao-basica').dotacaoAtualMi;
  const iniObras = G.orcamento.programa('sau-obras').dotacaoAtualMi;
  const { remanejamento: r } = reg.pedir({ de: { programa: 'sau-obras' }, para: { programa: 'sau-atencao-basica' }, valorMi: 3, motivo: 'Mais equipes de saúde da família' }, sec);
  assert.equal(r.status, 'pendente');
  assert.equal(reg.decidir(r.id, { decisao: 'aprovar' }, PREFEITA).motivo, 'estado', 'sem parecer não se decide');
  assert.equal(reg.conferir(r.id, { sentido: 'favoravel', nota: 'ok' }, sec).motivo, 'quatro_olhos', 'quem pediu não confere');
  assert.equal(reg.conferir(r.id, { sentido: 'talvez', nota: 'ok' }, CHEFE).motivo, 'sentido');
  assert.equal(reg.conferir(r.id, { sentido: 'favoravel', nota: '' }, CHEFE).motivo, 'nota');
  assert.ok(reg.conferir(r.id, { sentido: 'favoravel', nota: 'A obra não empenha este ano' }, CHEFE).ok);
  assert.equal(reg.buscar(r.id).status, 'conferido');
  assert.equal(reg.decidir(r.id, { decisao: 'aprovar' }, CHEFE).motivo, 'quatro_olhos', 'quem conferiu não decide');
  assert.equal(reg.cancelar(r.id, sec).motivo, 'estado', 'conferido não se cancela');
  assert.ok(reg.decidir(r.id, { decisao: 'aprovar' }, PREFEITA).ok);
  assert.equal(reg.buscar(r.id).status, 'aprovado');
  assert.ok(Math.abs(G.orcamento.programa('sau-atencao-basica').dotacaoAtualMi - (iniAtencao + 3)) < 0.01);
  assert.ok(Math.abs(G.orcamento.programa('sau-obras').dotacaoAtualMi - (iniObras - 3)) < 0.01);
  assert.equal(G.data.secretarias.saude.orcamento.dotacaoMi, 298.6, 'dentro da pasta, o total não muda');
  // Da reserva para a Saúde: a dotação da pasta sobe e o alinhar() a escreve na secretaria.
  const { remanejamento: x } = reg.pedir({ de: { reserva: true }, para: { programa: 'sau-farmacia' }, valorMi: 2, motivo: 'Surto de dengue' }, sec);
  reg.conferir(x.id, { sentido: 'favoravel', nota: 'Urgente' }, CHEFE);
  assert.equal(reg.decidir(x.id, { decisao: 'parcial', valorAprovadoMi: 2 }, PREFEITA).motivo, 'valor_parcial');
  assert.ok(reg.decidir(x.id, { decisao: 'parcial', valorAprovadoMi: 1.5 }, PREFEITA).ok);
  assert.equal(reg.buscar(x.id).status, 'parcial');
  assert.equal(G.data.secretarias.saude.orcamento.dotacaoMi, 300.1);
  // Mais dotação com o mesmo liquidado: o executado da pasta cai (o mesmo liquidado sobre R$ 300,1 mi dá 73%).
  assert.equal(G.data.secretarias.saude.orcamento.executadoPct, 73);
  // Negar não mexe em nada.
  const antes = js(reg.ajustes());
  const { remanejamento: n } = reg.pedir({ de: { programa: 'sau-vigilancia' }, para: { programa: 'sau-hospitalar' }, valorMi: 0.5, motivo: 'Teste' }, sec);
  reg.conferir(n.id, { sentido: 'contrario', nota: 'Dengue chegando' }, CHEFE);
  assert.equal(reg.decidir(n.id, { decisao: 'negar' }, PREFEITA).motivo, 'justificativa');
  assert.ok(reg.decidir(n.id, { decisao: 'negar', justificativa: 'A vigilância precisa do dinheiro na temporada de chuvas' }, PREFEITA).ok);
  assert.deepEqual(js(reg.ajustes()), antes);
});

test('remanejamento: cancelar só o pendente e só quem pediu; efeito antes de enviar', () => {
  const G = montar();
  const reg = G.registroOrcamento;
  const sec = { id: 'u-infraestrutura', nome: 'Secretário', area: 'infraestrutura' };
  const e = reg.efeito({ de: { programa: 'infra-vias' }, para: { programa: 'infra-iluminacao' }, valorMi: 1.2 });
  assert.equal(e.origem, 'Manutenção de vias e tapa-buraco');
  assert.ok(Math.abs(e.origemDisponivelMi - (G.orcamento.programa('infra-vias').disponivelMi - 1.2)) < 0.01);
  assert.ok(e.cabe);
  const { remanejamento: r } = reg.pedir({ de: { programa: 'infra-vias' }, para: { programa: 'infra-iluminacao' }, valorMi: 1.2, motivo: 'Luminárias', ligacao: { contrato: 'ct-luz' } }, sec);
  assert.equal(r.ligacao.contrato, 'ct-luz');
  assert.equal(reg.cancelar(r.id, CHEFE).motivo, 'so_quem_pediu');
  assert.ok(reg.cancelar(r.id, sec).ok);
  assert.equal(reg.buscar(r.id).status, 'cancelado');
  assert.equal(reg.cancelar(r.id, sec).motivo, 'estado');
});

test('GC.podeNoOrcamento: quatro olhos no atalho de permissão', () => {
  const G = montar();
  const pend = { status: 'pendente', area: 'infraestrutura', pedidoPor: { id: 'u-infraestrutura' }, parecer: null };
  const conf = { status: 'conferido', area: 'infraestrutura', pedidoPor: { id: 'u-infraestrutura' }, parecer: { quem: 'u-gabinete' } };
  assert.ok(G.podeNoOrcamento('pedir', { area: 'infraestrutura' }, SETOR('infraestrutura'), SEC_INFRA));
  assert.ok(!G.podeNoOrcamento('pedir', { area: 'saude' }, SETOR('infraestrutura'), SEC_INFRA));
  assert.ok(!G.podeNoOrcamento('pedir', { area: 'infraestrutura' }, PREFEITO, CHEFE), 'o gestor geral propõe, não pede');
  assert.ok(G.podeNoOrcamento('propor', {}, PREFEITO, CHEFE));
  assert.ok(!G.podeNoOrcamento('propor', {}, SETOR('infraestrutura'), SEC_INFRA));
  assert.ok(G.podeNoOrcamento('conferir', pend, PREFEITO, CHEFE));
  assert.ok(!G.podeNoOrcamento('conferir', pend, SETOR('infraestrutura'), SEC_INFRA));
  assert.ok(!G.podeNoOrcamento('conferir', Object.assign({}, pend, { pedidoPor: { id: 'u-gabinete' } }), PREFEITO, CHEFE), 'quem propôs não confere');
  assert.ok(!G.podeNoOrcamento('decidir', pend, PREFEITO, PREFEITA), 'pendente não se decide');
  assert.ok(G.podeNoOrcamento('decidir', conf, PREFEITO, PREFEITA));
  assert.ok(!G.podeNoOrcamento('decidir', conf, PREFEITO, CHEFE), 'quem conferiu não decide');
  assert.ok(G.podeNoOrcamento('cancelar', pend, SETOR('infraestrutura'), SEC_INFRA));
  assert.ok(!G.podeNoOrcamento('cancelar', pend, PREFEITO, CHEFE));
  assert.ok(!G.podeNoOrcamento('cancelar', conf, SETOR('infraestrutura'), SEC_INFRA));
});

test('caixa do secretário: vencimento sem decisão e remanejamento decidido (até abrir)', () => {
  const G = montar();
  const caixa = () => G.caixaDeEntrada({ area: 'infraestrutura', usuario: SEC_INFRA, contratos: G.contratos, orcamento: G.registroOrcamento, agora: Date.now() });
  const tipos = (c) => c.itens.map((i) => i.tipo);
  assert.ok(caixa().itens.some((i) => i.tipo === 'contrato_decidir' && i.contratoId === 'ct-luz'));
  assert.ok(!G.caixaDeEntrada({ area: 'infraestrutura', usuario: { id: 'u-infraestrutura-d1', perfil: 'setor', area: 'infraestrutura', nivel: 'unidade' }, contratos: G.contratos, agora: Date.now() }).itens.some((i) => i.tipo === 'contrato_decidir'), 'o diretor não decide vencimento');
  G.registroContratos.encaminhar('ct-luz', { saida: 'licitar', previsto: '2027-02-01' });
  assert.ok(!caixa().itens.some((i) => i.contratoId === 'ct-luz'));
  const reg = G.registroOrcamento;
  const { remanejamento: r } = reg.pedir({ de: { programa: 'infra-vias' }, para: { programa: 'infra-iluminacao' }, valorMi: 1, motivo: 'Luminárias' }, { id: 'u-infraestrutura', nome: 'Sec' });
  assert.ok(!tipos(caixa()).includes('remanejamento_decidido'));
  reg.conferir(r.id, { sentido: 'favoravel', nota: 'ok' }, CHEFE);
  reg.decidir(r.id, { decisao: 'aprovar' }, PREFEITA);
  assert.ok(tipos(caixa()).includes('remanejamento_decidido'));
  assert.ok(G.TIPOS_CAIXA.contrato_decidir && G.TIPOS_CAIXA.remanejamento_decidido);
  reg.marcarVisto(r.id);
  assert.ok(!tipos(caixa()).includes('remanejamento_decidido'));
});

test('Resumo do dia: remanejamentos esperando a decisão ou o parecer de quem vê', () => {
  const G = montar();
  const base = { atencao: [], tendencias: [], agora: Date.now() };
  assert.ok(!G.resumoDoDia(base).destaques.some((d) => d.tipo === 'remanejamentos'));
  const r = G.resumoDoDia(Object.assign({}, base, { remanejamentos: [{ status: 'conferido', area: 'educacao' }, { status: 'pendente', area: 'infraestrutura' }] }));
  const d = r.destaques.find((x) => x.tipo === 'remanejamentos');
  assert.equal(d.rotulo, '1 remanejamento espera sua decisão');
  assert.match(d.detalhe, /Educação · 1 para conferir/);
});

test('auditoria, confirmação das críticas e os exemplos da demonstração', () => {
  const G = montar();
  ['contrato_encaminhar', 'orcamento_pedir', 'orcamento_propor', 'orcamento_cancelar', 'orcamento_conferir', 'orcamento_decidir']
    .forEach((a) => assert.equal(G.ACOES_AUDITORIA[a].grupo, 'financas', a));
  const luz = G.contratos.buscar('ct-luz');
  assert.equal(G.confirmacaoDe('contrato.encaminhar', luz, { saida: 'licitar' }), null, 'só encerrar pede confirmação');
  assert.match(G.confirmacaoDe('contrato.encaminhar', luz, { saida: 'encerrar' }).titulo, /Encerrar/);
  const rem = { area: 'educacao', valorMi: 0.8, de: { programa: 'edu-obras' }, para: { programa: 'edu-transporte' } };
  assert.match(G.confirmacaoDe('orcamento.decidir', rem, { decisao: 'aprovar' }).texto, /Construção e reforma de escolas.*Transporte escolar/);
  assert.equal(G.confirmacaoDe('orcamento.decidir', rem, { decisao: 'negar' }).sim, 'Negar remanejamento');
  // Exemplos: um aprovado, um conferido esperando a prefeita (conferido pelo chefe de gabinete) e um pendente.
  const ex = G.exemplosRemanejamento();
  assert.deepEqual(js(ex.map((r) => r.status)), ['aprovado', 'conferido', 'pendente']);
  const E = G.criarRegistroOrcamento({ exemplos: G.exemplosRemanejamento });
  assert.equal(E.lista().length, 3);
  assert.ok(G.podeNoOrcamento('decidir', E.buscar('rm-2'), PREFEITO, PREFEITA));
  assert.ok(!G.podeNoOrcamento('decidir', E.buscar('rm-2'), PREFEITO, CHEFE));
  assert.ok(G.podeNoOrcamento('conferir', E.buscar('rm-3'), PREFEITO, PREFEITA));
  assert.equal(E.buscar('rm-3').ligacao.contrato, 'ct-luz');
  assert.ok(E.ajustes()['sau-farmacia'] > 0);
});

// O que falta (justificativa, o porquê de encerrar) aparece antes da janela de confirmar: ninguém confirma uma ação
// que o registro recusaria. Validar não grava nada.
test('decidir e encerrar: a falta aparece antes da confirmação, e validar não grava', () => {
  const G = carregar({ cidade: 'media' }, ...DADOS, 'financas-acoes.js');
  const reg = G.registroOrcamento;
  const sec = { id: 'u-saude', nome: 'Secretário da Saúde', area: 'saude' };
  const { remanejamento: r } = reg.pedir({ de: { programa: 'sau-obras' }, para: { programa: 'sau-atencao-basica' }, valorMi: 2, motivo: 'Mais equipes' }, sec);
  assert.ok(reg.conferir(r.id, { sentido: 'favoravel', nota: 'ok' }, CHEFE).ok);
  assert.equal(reg.validarDecisao(r.id, { decisao: 'negar', justificativa: ' ' }, PREFEITA).motivo, 'justificativa');
  assert.equal(reg.validarDecisao(r.id, { decisao: 'parcial', valorAprovadoMi: 9 }, PREFEITA).motivo, 'valor_parcial');
  assert.ok(reg.validarDecisao(r.id, { decisao: 'aprovar' }, PREFEITA).ok);
  assert.equal(reg.buscar(r.id).status, 'conferido', 'validar não decide');
  assert.equal(G.registroContratos.validarEncaminhar('ct-luz', { saida: 'encerrar' }).motivo, 'obs');
  assert.equal(G.registroContratos.ultimo('ct-luz'), null, 'validar não encaminha');

  // Pelas ações do painel: com a falta, devolve o motivo sem abrir a janela; completo, pede a confirmação.
  const janelas = [];
  G.confirmar = (txt) => { janelas.push(txt); return new Promise(() => {}); };
  G.usuarioAtual = () => PREFEITA;
  G.podeNoOrcamento = () => true;
  G.podeNoContrato = () => true;
  const acoes = G.criarAcoesFinancas(null);
  assert.equal(acoes.agirNoOrcamento('decidir', r.id, { decisao: 'negar', justificativa: '' }).motivo, 'justificativa');
  assert.equal(acoes.agirNoContrato('encaminhar', 'ct-luz', { saida: 'encerrar', obs: '' }).motivo, 'obs');
  assert.equal(janelas.length, 0, 'nenhuma janela de confirmar para o que ainda falta');
  assert.equal(acoes.agirNoOrcamento('decidir', r.id, { decisao: 'negar', justificativa: 'Fica para 2027' }).motivo, 'confirmar');
  assert.equal(acoes.agirNoContrato('encaminhar', 'ct-luz', { saida: 'encerrar', obs: 'O serviço passa à concessionária' }).motivo, 'confirmar');
  assert.equal(janelas.length, 2);
});
