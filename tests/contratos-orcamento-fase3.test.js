const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Fase 3 da spec de contratos e orçamento (docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md): alertas
// medidos (fontes contrato e orcamento_programa, porAlvo na store, regras de fábrica desligadas), seções dos relatórios,
// widget "Limites legais" e o fiscal no portal do servidor.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
  'data-gestao.js', 'data-secretarias.js', 'data-predios.js', 'data-usuarios.js', 'perfil.js', 'auditoria.js', 'store.js'];
const montar = () => carregar({ cidade: 'media' }, ...DADOS);
const js = (x) => JSON.parse(JSON.stringify(x));
const NOVAS = ['contrato vencendo sem decisão', 'contrato fora do SLA', 'aditivo perto do limite', 'execução abaixo do esperado'];

test('fontes medidas novas: contrato e orçamento por programa, porAlvo, no Paço ou na obra', () => {
  const G = montar();
  assert.equal(G.FONTES_MEDIDAS.contrato.porAlvo, true);
  assert.equal(G.FONTES_MEDIDAS.orcamento_programa.porAlvo, true);
  ['contrato_vence_dias', 'contrato_sla_pp', 'contrato_meses_fora_sla', 'aditivo_pct'].forEach((m) => assert.equal(G.METRICAS_ALERTA.find((x) => x.id === m).fonte, 'contrato', m));
  ['execucao_atraso_pp', 'limite_folga_pp'].forEach((m) => assert.equal(G.METRICAS_ALERTA.find((x) => x.id === m).fonte, 'orcamento_programa', m));
  const alvos = G.FONTES_MEDIDAS.contrato.alvos();
  assert.ok(!alvos.some((a) => a.id === 'ct-ti'), 'o ERP (sem pasta) fica de fora');
  const luz = alvos.find((a) => a.id === 'ct-luz');
  assert.equal(luz.area, 'infraestrutura');
  assert.equal(luz.valores.contrato_vence_dias, 22);
  assert.equal(luz.valores.contrato_sla_pp, 9);
  assert.equal(luz.valores.aditivo_pct, 22);
  const paco = G.predios.lista().find((p) => p.id === 'paco');
  assert.deepEqual([luz.lat, luz.lng, luz.bairroId], [paco.lat, paco.lng, paco.bairroId], 'contrato sem lugar: o Paço');
  const obra = alvos.find((a) => a.id === 'obra:galeria-xv');
  assert.equal(obra.lat, G.obras.resumo().obras.find((o) => o.id === 'galeria-xv').lat, 'contrato de obra: o ponto da obra');
  assert.equal(obra.valores.contrato_vence_dias, null, 'obra não tem vencimento a decidir');
  const prog = G.FONTES_MEDIDAS.orcamento_programa.alvos();
  assert.equal(prog.length, G.orcamento.execucao().programas.length);
  assert.ok(prog.find((p) => p.id === 'edu-fundamental').valores.limite_folga_pp === 0.4);
  assert.equal(prog.find((p) => p.id === 'edu-merenda').valores.limite_folga_pp, null);
});

test('regras de fábrica novas: desligadas, sem disparos, sem pasta (só a cidade muda)', () => {
  const G = montar();
  NOVAS.forEach((t) => {
    assert.ok(G.data.regras[t], t);
    assert.equal(G.data.regras[t].disparos30d, 0, t);
    assert.equal(G.areaDoTipo(t), null, t);
  });
  const reg = G.criarRegrasAlerta();
  NOVAS.forEach((t) => {
    const r = reg.buscar(t);
    assert.equal(r.medir, false, t);
    assert.ok(G.fonteDaRegra(r), `${t}: medida por uma fonte`);
  });
  const s = G.criarStore(G.data, { regras: reg });
  assert.equal(s.avaliarRegras().length, 0, 'desligadas: o painel não muda');
  assert.ok(!G.podeNaRegra('editar', reg.buscar('contrato fora do SLA'), { id: 'setor', area: 'infraestrutura' }));
  assert.ok(G.podeNaRegra('editar', reg.buscar('contrato fora do SLA'), { id: 'prefeito' }));
});

test('ligadas: um alerta por contrato (porAlvo), na pasta dele, sem repetir; a decisão tira o vencimento', () => {
  const G = montar();
  const reg = G.criarRegrasAlerta();
  const s = G.criarStore(G.data, { regras: reg });
  assert.ok(reg.salvar('contrato vencendo sem decisão', { medir: true }).ok);
  const v = s.avaliarRegras();
  assert.deepEqual(js(v.map((o) => o.alvoMedido).sort()), ['contrato vencendo sem decisão|ct-luz', 'contrato vencendo sem decisão|ct-vigil']);
  assert.deepEqual(js(v.map((o) => o.area).sort()), ['infraestrutura', 'seguranca']);
  assert.equal(v[0].bairroId, v[1].bairroId, 'os dois no Paço: porAlvo deixa os dois abrirem');
  assert.equal(s.avaliarRegras().length, 0, 'não repete enquanto aberto');
  // Fora do SLA há 2 meses: iluminação, coleta, poda e ônibus (os quatro no Paço).
  assert.ok(reg.salvar('contrato fora do SLA', { medir: true }).ok);
  assert.deepEqual(js(s.avaliarRegras().map((o) => o.alvoMedido.split('|')[1]).sort()), ['ct-lixo', 'ct-luz', 'ct-onibus', 'ct-poda']);
  // Aditivo perto do limite e execução atrasada.
  assert.ok(reg.salvar('aditivo perto do limite', { medir: true }).ok);
  assert.deepEqual(js(s.avaliarRegras().map((o) => o.alvoMedido.split('|')[1]).sort()), ['ct-luz', 'obra:galeria-xv']);
  assert.ok(reg.salvar('execução abaixo do esperado', { medir: true }).ok);
  const ex = s.avaliarRegras();
  assert.ok(ex.length > 0);
  ex.forEach((o) => assert.ok(G.orcamento.programa(o.alvoMedido.split('|')[1]).pagoPct <= G.orcamento.execucao().esperadoPct - 15, o.alvoMedido));
  assert.ok(ex.some((o) => o.area === 'infraestrutura'));
  // Decidido o vencimento da vigilância, ela não dispara mais (mesmo depois de resolvido o alerta antigo).
  const G2 = montar();
  const reg2 = G2.criarRegrasAlerta();
  const s2 = G2.criarStore(G2.data, { regras: reg2 });
  reg2.salvar('contrato vencendo sem decisão', { medir: true });
  G2.registroContratos.encaminhar('ct-vigil', { saida: 'licitar', previsto: '2026-12-20' });
  assert.deepEqual(js(s2.avaliarRegras().map((o) => o.alvoMedido.split('|')[1])), ['ct-luz']);
});

test('"Transformar em alerta" da Maia: os dois temas têm modelo medível', () => {
  const G = montar();
  const a = G.MODELOS_ALERTA_MAIA['contrato.dias_para_vencer <= 60 E contrato.sem_encaminhamento'];
  const b = G.MODELOS_ALERTA_MAIA['orcamento.esperado_pct - orcamento.pago_pct > 15'];
  assert.equal(a.tipo, 'contrato vencendo sem decisão');
  assert.equal(b.tipo, 'execução abaixo do esperado');
  assert.equal(G.fonteDaRegra(a), 'contrato');
  assert.equal(G.fonteDaRegra(b), 'orcamento_programa');
});

test('relatórios: limites e contratos no executivo; programas e contratos no da secretaria', () => {
  const G = carregar({ cidade: 'media' }, ...DADOS, 'indicadores.js', 'relatorios.js');
  const store = G.criarStore(G.data);
  const exe = G.montarRelatorio(store, { tipo: 'executivo', alvo: '-', periodo: '30' });
  const lim = exe.secoes.find((x) => x.id === 'limites');
  assert.deepEqual(js(lim.linhas.map((l) => l[0])), ['Educação', 'Saúde', 'Despesa com pessoal']);
  assert.equal(lim.linhas[0][4], 'cumpre, mas apertado');
  const ctr = exe.secoes.find((x) => x.id === 'contratos');
  assert.ok(ctr.linhas.some((l) => /Manutenção da iluminação pública/.test(l[0])));
  assert.ok(!ctr.linhas.some((l) => /Merenda/.test(l[0])), 'só o que pede atenção');
  const sec = G.montarRelatorio(store, { tipo: 'secretaria', alvo: 'infraestrutura', periodo: '30' });
  assert.equal(sec.secoes.find((x) => x.id === 'programas').linhas.length, 5);
  assert.ok(sec.secoes.find((x) => x.id === 'contratos').linhas.every((l) => l[2] === 'Secretaria de Obras e Infraestrutura'));
  // O recorte de secretarias do executivo vale para as seções novas.
  const saude = G.montarRelatorio(store, { tipo: 'executivo', alvo: '-', periodo: '30', secretarias: ['saude'] });
  assert.deepEqual(js(saude.secoes.find((x) => x.id === 'limites').linhas.map((l) => l[0])), ['Saúde']);
});

test('widget "Limites legais": no catálogo de finanças, fora do painel padrão e do setor', () => {
  const G = carregar({ cidade: 'media' }, ...DADOS, 'contrato.js', 'visualizacoes.js');
  const w = G.WIDGETS.find((x) => x.id === 'limites');
  assert.equal(w.ordem, 365);
  assert.equal(w.categoria, 'financas');
  assert.ok(!G.WIDGETS_PADRAO.includes('limites'));
  const html = G.conteudoWidget.limites();
  assert.match(html, /Educação/);
  assert.match(html, /Apertado/);
  assert.match(html, /Acima do alerta/);
  assert.match(html, /#\/orcamento/);
  assert.ok(!G.widgetsDoPerfil(['limites', 'numeros'], { id: 'setor', area: 'educacao' }).includes('limites'));
});

test('fiscal: lança o SLA do mês, propõe glosa e registra ocorrência; só o fiscal (alcance delegadas)', () => {
  const G = montar();
  const reg = G.registroContratos;
  const [atual, fechado] = reg.mesesLancaveis();
  assert.deepEqual([atual, fechado], ['2026-11', '2026-10']);
  const quem = { quem: 'u-infraestrutura-s1', quemNome: 'Jorge Batista' };
  assert.equal(reg.lancarSla('ct-luz', Object.assign({ mes: '2026-09', pct: 90 }, quem)).motivo, 'mes');
  assert.equal(reg.lancarSla('ct-luz', Object.assign({ mes: atual, pct: 120 }, quem)).motivo, 'pct');
  assert.equal(reg.lancarSla('ct-luz', Object.assign({ mes: atual, pct: 84 }, quem)).motivo, 'obs_sla', 'abaixo da meta pede o porquê');
  assert.equal(reg.lancarSla('obra:hm-uti', Object.assign({ mes: atual, pct: 90 }, quem)).motivo, 'sem_sla');
  // O mês atual entra como o mais novo (a janela segue com 12): a iluminação volta à meta.
  assert.ok(reg.lancarSla('ct-luz', Object.assign({ mes: atual, pct: 91, obs: 'Equipe nova à noite' }, quem)).ok);
  const c = G.contratos.buscar('ct-luz');
  assert.equal(c.sla.meses.length, 12);
  assert.equal(c.sla.meses[11].mes, atual);
  assert.equal(c.slaPct, 91);
  assert.equal(c.foraSla, false);
  assert.equal(c.slaLancadoMes, true);
  // Corrigir o último mês fechado: vale o lançado.
  assert.ok(reg.lancarSla('ct-poda', Object.assign({ mes: fechado, pct: 86, obs: 'Conferido em campo' }, quem)).ok);
  assert.equal(G.contratos.buscar('ct-poda').sla.meses[11].pct, 86);
  assert.equal(reg.proporGlosa('ct-luz', Object.assign({ mes: fechado, valorMil: 0, motivo: 'x' }, quem)).motivo, 'valor');
  assert.ok(reg.proporGlosa('ct-luz', Object.assign({ mes: fechado, valorMil: 12.5, motivo: 'Pontos faturados sem troca' }, quem)).ok);
  assert.equal(G.contratos.buscar('ct-luz').glosasPropostas[0].valorMil, 12.5);
  assert.equal(reg.registrarOcorrencia('ct-luz', Object.assign({ texto: '' }, quem)).motivo, 'texto');
  assert.ok(reg.registrarOcorrencia('ct-luz', Object.assign({ texto: 'Equipe sem EPI', gravidade: 'alta' }, quem)).ok);
  assert.equal(G.contratos.buscar('ct-luz').ocorrenciasFiscal.length, 1);
  assert.equal(reg.eventos('ct-luz').length, 0, 'a fiscalização não conta como decisão do vencimento');
  assert.equal(G.contratos.buscar('ct-luz').encaminhamento, null);
  // Quem pode: o fiscal (servidor), não outro servidor; o secretário e o diretor da pasta também; outra pasta, não.
  const SERV = { id: 'servidor', area: 'infraestrutura' };
  const fiscal = { id: 'u-infraestrutura-s1', perfil: 'servidor', area: 'infraestrutura' };
  const outro = { id: 'u-infraestrutura-s3', perfil: 'servidor', area: 'infraestrutura' };
  assert.equal(c.fiscalId, 'u-infraestrutura-s1');
  assert.ok(G.podeNoContrato('fiscalizar', c, SERV, fiscal));
  assert.ok(!G.podeNoContrato('fiscalizar', c, SERV, outro));
  assert.ok(G.podeNoContrato('fiscalizar', c, { id: 'setor', area: 'infraestrutura' }, { id: 'u-infraestrutura', perfil: 'setor', area: 'infraestrutura' }));
  assert.ok(!G.podeNoContrato('fiscalizar', c, { id: 'setor', area: 'saude' }, { id: 'u-saude', perfil: 'setor', area: 'saude' }));
  assert.ok(!G.podeNoContrato('fiscalizar', c, { id: 'prefeito' }, { id: 'u-prefeita', perfil: 'prefeito' }), 'o gestor geral não fiscaliza');
  assert.equal(G.contratos.doFiscal('u-infraestrutura-s1').some((x) => x.id === 'ct-luz'), true);
  assert.equal(G.contratos.buscar('obra:galeria-xv').fiscalId, 'u-infraestrutura-s2', 'obra: a engenheira');
  ['contrato_sla', 'contrato_glosa', 'contrato_ocorrencia'].forEach((a) => assert.equal(G.ACOES_AUDITORIA[a].grupo, 'financas', a));
  assert.ok(G.PERFIS_SISTEMA.find((p) => p.id === 'servidor').permissoes['contrato.fiscalizar'] === 'delegadas');
});
