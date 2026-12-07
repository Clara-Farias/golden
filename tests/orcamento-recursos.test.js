const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Melhorias trazidas da versão da Clara, fase 1 (docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md):
// recursos de fora do tesouro (js/data-orcamento.js), licitações (js/data-licitacoes.js) e a cobertura do contrato
// (js/data-contratos.js), as regras medidas novas (js/regras-alerta.js) e o ofício e o memorando da Maia.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
  'data-gestao.js', 'data-secretarias.js', 'data-predios.js', 'data-usuarios.js', 'perfil.js', 'auditoria.js', 'store.js'];
const montar = (opcoes = {}) => carregar(Object.assign({ cidade: 'media' }, opcoes), ...DADOS);
const js = (x) => JSON.parse(JSON.stringify(x));

test('todo recurso paga um programa que existe, cabe na dotação dele e cita um compromisso que existe', () => {
  for (const cidade of ['pequena', 'media', 'grande']) {
    const G = montar({ cidade });
    const progs = Object.fromEntries(G.orcamento.execucao().programas.map((p) => [p.id, p]));
    const titulos = new Set(Object.values(G.data.secretarias).flatMap((s) => (s.metas || []).map((m) => m.titulo)));
    const l = G.orcamento.recursos();
    assert.ok(l.length >= 8, cidade);
    l.forEach((r) => {
      const p = progs[r.programa];
      assert.ok(p, `${cidade}: ${r.id} paga ${r.programa}`);
      assert.equal(r.area, p.area);
      assert.ok(r.valorMi <= p.dotacaoAtualMi, `${cidade}: ${r.id} (R$ ${r.valorMi} mi) cabe em ${p.id} (R$ ${p.dotacaoAtualMi} mi)`);
      if (r.meta) assert.ok(titulos.has(r.meta), `${r.id}: compromisso "${r.meta}"`);
      assert.ok(r.prazoContas > r.prazoExecucao, `${r.id}: as contas vêm depois do prazo`);
    });
  }
});

test('recurso não entra na base dos pisos: as receitas e os limites não mudam', () => {
  const G = montar();
  const rec = G.orcamento.receitas();
  assert.deepEqual(js(rec.transferencias.map((t) => t.nome)), ['ICMS (cota-parte)', 'FPM', 'IPVA (cota-parte)', 'IRRF retido na fonte', 'IPI-exportação e ITR']);
});

test('situação do recurso: risco de devolução, atenção, em dia e concluído, nos limites de GC.orcamento.LIMITES_RECURSO', () => {
  const G = montar();
  const s = G.orcamento.situacaoRecurso;
  assert.equal(s(64, 35), 'risco_devolucao');
  assert.equal(s(70, 35), 'em_dia', '70% executado já sai do risco');
  assert.equal(s(41, 120), 'atencao');
  assert.equal(s(58, 120), 'em_dia');
  assert.equal(s(96, 10), 'concluido');
  const r = G.orcamento.resumoRecursos();
  assert.deepEqual(js(r.emRisco.map((x) => x.id).sort()), ['rc-fnde-creche', 'rc-pac-drenagem', 'rc-semaforos', 'rc-sirenes']);
  assert.ok(Math.abs(r.emRiscoMi - r.emRisco.reduce((t, x) => t + x.saldoMi, 0)) < 0.2);
  // A pasta só vê os dela.
  assert.ok(G.orcamento.recursos({ area: 'educacao' }).every((x) => x.area === 'educacao'));
});

test('tela e alerta concordam: as regras de fábrica dos recursos usam os mesmos limites', () => {
  const G = montar();
  const L = G.orcamento.LIMITES_RECURSO;
  const cond = (tipo) => Object.fromEntries(G.data.regras[tipo].condicoes.map((c) => [c.metrica, c.valor]));
  assert.deepEqual(cond('recurso em risco de devolução'), { recurso_prazo_dias: L.riscoDias, recurso_executado_pct: L.riscoExecPct });
  assert.deepEqual(cond('recurso em atenção'), { recurso_prazo_dias: L.atencaoDias, recurso_executado_pct: L.atencaoExecPct });
  // Ligada, a regra de risco abre um alerta por recurso, na pasta dele, e os mesmos recursos da tela.
  const reg = G.criarRegrasAlerta();
  const st = G.criarStore(G.data, { regras: reg });
  assert.ok(reg.salvar('recurso em risco de devolução', { medir: true }).ok);
  const v = st.avaliarRegras();
  assert.deepEqual(js(v.map((o) => o.alvoMedido.split('|')[1]).sort()), js(G.orcamento.resumoRecursos().emRisco.map((x) => x.id).sort()));
  assert.ok(v.every((o) => o.area === G.orcamento.recurso(o.alvoMedido.split('|')[1]).area));
  assert.equal(st.avaliarRegras().length, 0, 'não repete enquanto aberto');
});

test('regras de fábrica novas: desligadas, 0 disparos, medidas pela fonte certa', () => {
  const G = montar();
  const fonte = { 'contrato sem licitação a tempo': 'contrato', 'recurso em risco de devolução': 'recurso', 'recurso em atenção': 'recurso' };
  Object.entries(fonte).forEach(([tipo, f]) => {
    assert.equal(G.data.regras[tipo].disparos30d, 0, tipo);
    assert.equal(G.fonteDaRegra(G.data.regras[tipo]), f, tipo);
  });
  const reg = G.criarRegrasAlerta();
  Object.keys(fonte).forEach((tipo) => assert.equal(reg.buscar(tipo).medir, false, tipo));
  assert.equal(G.FONTES_MEDIDAS.recurso.porAlvo, true);
});

test('cobertura do contrato: a licitação que o renova termina antes do vencimento?', () => {
  const G = montar();
  const c = (id) => G.contratos.buscar(id);
  assert.equal(c('ct-luz').cobertura, 'nao_termina');
  assert.equal(c('ct-lixo').cobertura, 'nao_termina');
  assert.equal(c('ct-ambulancia').cobertura, 'nao_termina');
  assert.equal(c('ct-vigil').cobertura, 'termina_antes');
  assert.equal(c('ct-ti').cobertura, 'sem_licitacao', 'o ERP vence em 12 dias sem licitação');
  assert.equal(c('ct-merenda').cobertura, null, 'fora da janela de 90 dias e sem licitação: nada a dizer');
  assert.equal(c('ct-onibus').cobertura, null, 'a concessão não entra');
  assert.ok(G.contratos.lista({ tipo: 'obra' }).every((x) => x.cobertura === null));
  assert.deepEqual(js(G.contratos.resumo().semCobertura.map((x) => x.id).sort()), ['ct-ambulancia', 'ct-lixo', 'ct-luz', 'ct-ti']);
  // Toda licitação liga a um contrato ou recurso que existe, e o programa dela existe no orçamento.
  const progs = new Set(G.orcamento.execucao().programas.map((p) => p.id));
  G.licitacoes.lista().forEach((l) => {
    assert.ok(progs.has(l.programa), `${l.id}: programa ${l.programa}`);
    if (l.contratoId) assert.ok(c(l.contratoId), `${l.id}: contrato ${l.contratoId}`);
    if (l.recursoId) assert.ok(G.orcamento.recurso(l.recursoId), `${l.id}: recurso ${l.recursoId}`);
  });
});

test('o encaminhamento conta: prorrogar cobre; licitar sem licitação cadastrada não cobre', () => {
  const G = montar();
  const quem = { quem: 'u-saude', quemNome: 'Secretária de Saúde' };
  assert.ok(G.registroContratos.encaminhar('ct-ti', Object.assign({ saida: 'licitar', previsto: '2027-03-01' }, quem)).ok);
  assert.equal(G.contratos.buscar('ct-ti').cobertura, 'licitacao_nao_aberta');
  assert.ok(G.registroContratos.encaminhar('ct-ti', Object.assign({ saida: 'prorrogar' }, quem)).ok);
  const ti = G.contratos.buscar('ct-ti');
  assert.equal(ti.cobertura, 'decidido');
  assert.equal(ti.semCobertura, false);
});

test('fonte contrato: a métrica contrato_sem_cobertura e a regra "contrato sem licitação a tempo"', () => {
  const G = montar();
  const reg = G.criarRegrasAlerta();
  const st = G.criarStore(G.data, { regras: reg });
  assert.ok(reg.salvar('contrato sem licitação a tempo', { medir: true }).ok);
  // O ERP (sem pasta) fica de fora da fonte contrato, como nas outras regras.
  assert.deepEqual(js(st.avaliarRegras().map((o) => o.alvoMedido.split('|')[1]).sort()), ['ct-ambulancia', 'ct-lixo', 'ct-luz']);
});

test('licitações: por fase, e a do recurso termina com folga?', () => {
  const G = montar();
  const fases = G.licitacoes.porFase();
  assert.deepEqual(js(fases.map((f) => f.id)), ['planejamento', 'edital', 'propostas', 'julgamento', 'homologada']);
  const l = Object.fromEntries(G.licitacoes.lista().map((x) => [x.id, x]));
  assert.equal(l['lc-creche'].atrasa, true, 'a creche termina a menos de 30 dias do prazo do Proinfância');
  assert.equal(l['lc-vigil'].atrasa, false);
  assert.equal(l['lc-semaforos'].atrasa, false, 'homologada não atrasa');
  assert.ok(G.licitacoes.lista({ area: 'saude' }).every((x) => x.area === 'saude'));
});

test('ofício ao órgão e memorando à secretaria: os números da tela e os trechos a confirmar', () => {
  const G = carregar({ cidade: 'media' }, ...DADOS, 'contrato.js', 'ia-roteiro.js');
  const r = G.orcamento.recurso('rc-sirenes');
  const of = G.iaRascunho.oficioRecurso(r);
  assert.equal(of.tipo, 'oficio');
  assert.match(of.texto, /Ministério da Integração/);
  assert.match(of.texto, new RegExp(`${r.executadoPct}% foram executados`));
  assert.match(of.texto, /prorrogação do prazo de execução até \[Confirmar: nova data\]/);
  assert.ok(of.confirmar.includes('nova data'));
  const memo = G.iaRascunho.memorandoContrato(G.contratos.buscar('ct-ambulancia'));
  assert.equal(memo.tipo, 'memorando');
  assert.match(memo.texto, /À Secretaria de Saúde/);
  assert.match(memo.texto, /depois do vencimento/);
  // Pelo chat: o pedido cita o recurso ou o contrato.
  const st = G.criarStore(G.data);
  const p = (t, ctx = {}) => G.ia.perguntar(t, Object.assign({ ocorrencias: st.todas() }, ctx));
  const a = p('Escreva o ofício pedindo a prorrogação do recurso Sistema de alerta e sirenes');
  assert.equal(a.cenario, 'rascunho');
  assert.equal(a.documento.titulo, 'Ofício ao órgão · Sistema de alerta e sirenes');
  assert.equal(p('Escreva o memorando do contrato Locação de ambulâncias').documento.tipo, 'memorando');
  // O ofício de cobrança de sempre continua.
  assert.equal(p('Escreva um ofício cobrando a Saúde').documento.tipo, 'oficio');
  assert.match(p('Escreva um ofício cobrando a Saúde').documento.titulo, /^Ofício de cobrança/);
  // O setor não escreve sobre o recurso de outra pasta.
  assert.notEqual(p('Escreva o ofício pedindo a prorrogação do recurso Sistema de alerta e sirenes', { areasPerfil: ['saude'] }).documento?.titulo, 'Ofício ao órgão · Sistema de alerta e sirenes');
});

test('Maia: recursos que podem voltar e contratos sem licitação a tempo', () => {
  const G = carregar({ cidade: 'media' }, ...DADOS, 'contrato.js', 'ia-roteiro.js');
  const st = G.criarStore(G.data);
  const p = (t) => G.ia.perguntar(t, { ocorrencias: st.todas() });
  const rec = p('Tem recurso que pode ser devolvido?');
  assert.equal(rec.cenario, 'orcamento');
  assert.match(rec.texto, /podem voltar a quem mandou/);
  assert.ok(rec.acoes.some((x) => /^📝 Ofício/.test(x.rotulo)));
  const lic = p('Quais contratos estão sem licitação a tempo?');
  assert.equal(lic.cenario, 'contratos');
  assert.match(lic.texto, /Locação de ambulâncias/);
});
