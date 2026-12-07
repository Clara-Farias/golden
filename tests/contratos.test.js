const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

// Registro de contratos (js/data-contratos.js, GC.contratos). Não confundir com tests/contrato.test.js, que é o contrato
// das respostas da Maia (js/contrato.js). Spec: docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
  'data-gestao.js', 'data-secretarias.js', 'data-usuarios.js'];
const montar = (opcoes = {}) => carregar(Object.assign({ cidade: 'media' }, opcoes), ...DADOS);
const GC = montar();
const js = (x) => JSON.parse(JSON.stringify(x));

test('toda obra vira exatamente um contrato obra:<id>, com valor, pago e empresa da obra', () => {
  for (const cidade of ['pequena', 'media', 'grande']) {
    const G = montar({ cidade });
    const obras = G.obras.resumo().obras;
    const deObra = G.contratos.lista().filter((c) => c.tipo === 'obra');
    assert.equal(deObra.length, obras.length, cidade);
    obras.forEach((ob) => {
      const c = deObra.filter((x) => x.id === `obra:${ob.id}`);
      assert.equal(c.length, 1, `${cidade}: ${ob.id}`);
      assert.ok(Math.abs(c[0].valorAtualMi - ob.contratoMi) < 0.01, `${ob.id}: valor ${c[0].valorAtualMi} ≠ ${ob.contratoMi}`);
      assert.ok(Math.abs(c[0].pagoMi - ob.gastoMi) < 0.01, `${ob.id}: pago`);
      assert.equal(c[0].empresa, ob.empresa);
      assert.equal(c[0].ligacoes.obra, ob.id);
      assert.equal(c[0].situacao === 'encerrado', ob.situacao === 'concluida', `${ob.id}: encerrado só se a obra acabou`);
    });
  }
});

test('a concessão de ônibus lê a frota: operadora, disponibilidade, meta e multa do widget', () => {
  const o = GC.frota.resumo().onibus;
  const c = GC.contratos.buscar('ct-onibus');
  assert.equal(c.tipo, 'concessao');
  assert.equal(c.empresa, o.operadora);
  assert.equal(c.slaPct, o.disponibilidadePct);
  assert.equal(c.metaSlaPct, o.metaDisponibilidadePct);
  assert.equal(c.foraSla, !!o.foraDoContrato);
  assert.equal(c.multaMesMil, o.foraDoContrato ? o.multaEstimadaMil : 0);
});

test('GC.gestao.contratos(): os mesmos contratos fora do SLA e a mesma multa de antes (widget, com a concessão)', () => {
  // Antes: seis contratos escritos em js/data-gestao.js (fora do SLA: coleta, iluminação, poda; multas 41 + 18 + 9 mil)
  // e a concessão costurada à mão no widget quando a frota estava fora do contrato.
  for (const cidade of ['pequena', 'media', 'grande']) {
    const G = montar({ cidade });
    const k = G.cidade.populacao / 250000;
    const o = G.frota.resumo().onibus;
    const c = G.gestao.contratos();
    const antes = ['ct-lixo', 'ct-luz', 'ct-poda', ...(o.foraDoContrato ? ['ct-onibus'] : [])].sort();
    assert.deepEqual(js(c.foraSla.map((x) => x.id).sort()), antes, cidade);
    const multaAntes = [41, 18, 9].reduce((s, n) => s + Math.max(0, Math.round(n * k)), 0) + (o.foraDoContrato ? o.multaEstimadaMil : 0);
    assert.equal(c.multaMil, multaAntes, cidade);
    // Vencendo em 60 dias continua o ERP, a iluminação e a vigilância (as mesmas distâncias de 05/11/2026).
    assert.deepEqual(js(c.vencendo.map((x) => x.id).sort()), ['ct-luz', 'ct-ti', 'ct-vigil'], cidade);
    assert.ok(c.lista.every((x) => x.vence && Number.isFinite(x.venceDias) && x.empresa), cidade);
  }
});

test('os contratos de serviço vencem nos mesmos dias de antes, por GC.relogio', () => {
  const dias = Object.fromEntries(GC.contratos.lista().filter((c) => c.tipo !== 'obra' && c.id !== 'ct-onibus').map((c) => [c.id, c.diasParaVencer]));
  assert.deepEqual(js(dias), { 'ct-ti': 12, 'ct-luz': 22, 'ct-vigil': 48, 'ct-lixo': 74, 'ct-ambulancia': 76, 'ct-poda': 130, 'ct-merenda': 190 });
  // Outro "hoje": as datas andam junto e a distância continua a mesma.
  const G = montar({ hoje: '2026-12-01' });
  assert.equal(G.contratos.buscar('ct-luz').diasParaVencer, 22);
  assert.equal(G.contratos.buscar('ct-luz').fimVigencia, '2026-12-23');
});

test('aditivoPct, folgaAditivoMi, podeProrrogar e precisaAditivoPrazo nos casos escritos', () => {
  const luz = GC.contratos.buscar('ct-luz');
  assert.equal(luz.aditivoPct, 22);
  assert.ok(Math.abs(luz.folgaAditivoMi - 0.29) < 0.01, `folga ${luz.folgaAditivoMi}`);
  assert.ok(luz.aditivoAlto);
  assert.ok(luz.podeProrrogar, 'a iluminação ainda cabe na vigência máxima');
  const lixo = GC.contratos.buscar('ct-lixo');
  assert.equal(lixo.aditivoPct, 12);
  assert.ok(lixo.aditivos.some((a) => a.tipo === 'prazo'));
  const galeria = GC.contratos.buscar('obra:galeria-xv');
  assert.equal(galeria.aditivoPct, 24);
  assert.ok(galeria.precisaAditivoPrazo, 'a galeria termina depois da vigência');
  assert.ok(galeria.folgaAditivoMi < 0.1);
  assert.ok(!GC.contratos.buscar('obra:ubs-bela-vista').precisaAditivoPrazo, 'obra concluída não pede aditivo');
  // Reforma de edifício: limite de 50% (art. 125 da Lei 14.133).
  assert.equal(GC.contratos.buscar('obra:teatro-centro').limiteAditivoPct, 50);
  // Contrato perto da vigência máxima não pode prorrogar.
  const G = montar();
  const merenda = G.data.contratos.servicos.find((c) => c.id === 'ct-merenda');
  merenda.vigenciaMaxima = merenda.fimVigencia;
  assert.equal(G.contratos.buscar('ct-merenda').podeProrrogar, false);
});

test('o momento da demonstração: a iluminação é a mais urgente (22 dias, sem decisão, SLA 81%, aditivo 22%)', () => {
  const r = GC.contratos.resumo();
  const top = r.maisUrgente;
  assert.equal(top.id, 'ct-luz');
  assert.equal(top.situacao, 'vence_60');
  assert.ok(top.precisaDecisao && top.foraSla && top.mesesForaSla >= 2);
  assert.equal(top.slaPct, 81);
  // A licitação que renova a iluminação (js/data-licitacoes.js) termina depois do vencimento: entra no porquê.
  assert.match(top.porque, /^Vence em 22 dias, sem decisão\. A licitação que o renova \(julgamento\) termina em .+, depois do vencimento\. SLA 81% em out\/2026 \(meta 90%\)/);
  assert.equal(top.cobertura, 'nao_termina');
  assert.ok(r.semEncaminhamento.some((c) => c.id === 'ct-luz'));
  assert.ok(r.obrasAlemDaVigencia.some((c) => c.id === 'obra:galeria-xv'));
});

test('carregar({ hoje }) move contratos entre vigente, vence_90, vence_60 e vencido', () => {
  // ct-lixo vence em 18/01/2027 contra a âncora. As datas escritas andam com "hoje" (mesma distância), então a
  // situação muda pelo dia em que a lista é avaliada.
  const G = montar();
  const sit = (hoje) => G.contratos.lista({ hoje }).find((c) => c.id === 'ct-lixo').situacao;
  assert.equal(sit('2026-09-01'), 'vigente');
  assert.equal(sit('2026-11-05'), 'vence_90');
  assert.equal(sit('2026-12-01'), 'vence_60');
  assert.equal(sit('2027-02-01'), 'vencido');
  assert.equal(G.contratos.resumo({ hoje: '2027-02-01' }).vencidos.some((c) => c.id === 'ct-lixo'), true);
});

test('recortes: pasta, administração, tipo e situação; o resumo segue o recorte', () => {
  const infra = GC.contratos.lista({ area: 'infraestrutura' });
  assert.ok(infra.length && infra.every((c) => c.area === 'infraestrutura'));
  assert.ok(infra.some((c) => c.id === 'obra:teatro-centro'), 'obra de Cultura é da Infraestrutura');
  assert.deepEqual(js(GC.contratos.lista({ area: '-' }).map((c) => c.id)), ['ct-ti']);
  assert.ok(GC.contratos.lista({ tipo: 'obra' }).every((c) => c.tipo === 'obra'));
  const r = GC.contratos.resumo({ areas: ['saude'] });
  assert.ok(r.vigentes > 0 && r.foraSla.length === 0);
  // Todo contrato tem programa que existe no orçamento (as duas telas se apontam).
  const programas = new Set(GC.orcamento.execucao().programas.map((p) => p.id).concat(GC.orcamento.execucao().areas.map((a) => a.id)));
  GC.contratos.lista().forEach((c) => assert.ok(programas.has(c.programa), `${c.id}: programa ${c.programa}`));
  // E todo contrato de obra aponta a entrega da agenda, quando ela está carregada.
  const E = carregar({ cidade: 'media' }, ...DADOS.slice(0, 11), 'data-entregas.js', ...DADOS.slice(11));
  assert.ok(E.contratos.lista({ tipo: 'obra' }).every((c) => c.ligacoes.entrega));
});

test('a agenda do gabinete lê os vencimentos do registro de contratos (os próximos 14 dias)', () => {
  const a = GC.gestao.agenda(Date.now(), { obras: [] });
  assert.deepEqual(js(a.filter((x) => x.tipo === 'contrato').map((x) => x.alvo)), ['ct-ti']);
  const a30 = GC.gestao.agenda(Date.now(), { obras: [], dias: 30 });
  assert.deepEqual(js(a30.filter((x) => x.tipo === 'contrato').map((x) => x.alvo).sort()), ['ct-luz', 'ct-ti']);
  assert.ok(a30.some((x) => x.titulo === 'Vence: Manutenção da iluminação pública'));
});

test('rotas #/contratos e #/orcamento (com id, ver:, sec: e programa:) vão e voltam', () => {
  const R = carregar('data.js', 'rotas.js');
  assert.deepEqual({ ...R.lerRota('#/contratos') }, { tela: 'contratos', id: null });
  assert.deepEqual({ ...R.lerRota('#/contratos/ct-luz/ver:fora_sla/sec:limpeza') }, { tela: 'contratos', id: 'ct-luz', ver: 'fora_sla', sec: 'limpeza' });
  assert.deepEqual({ ...R.lerRota('#/contratos/obra%3Ahm-uti') }, { tela: 'contratos', id: 'obra:hm-uti' });
  assert.deepEqual({ ...R.lerRota('#/orcamento') }, { tela: 'orcamento', area: null });
  assert.deepEqual({ ...R.lerRota('#/orcamento/saude/programa:sau-obras') }, { tela: 'orcamento', area: 'saude', programa: 'sau-obras' });
  for (const h of ['#/contratos', '#/contratos/ct-luz', '#/contratos/obra%3Ahm-uti/ver:obras', '#/contratos/ver:vencendo/sec:saude', '#/orcamento', '#/orcamento/educacao', '#/orcamento/infraestrutura/programa:infra-iluminacao', '#/orcamento/remanejamentos']) {
    assert.equal(R.hashDe(R.lerRota(h)), h);
  }
});

test('o setor vê os contratos e o orçamento só da pasta; o cidadão não abre', () => {
  const P = carregar('data.js', 'perfil.js');
  const setor = { id: 'setor', area: 'saude' };
  assert.deepEqual({ ...P.rotaDoPerfil({ tela: 'orcamento', area: 'educacao' }, setor) }, { tela: 'orcamento', area: 'saude' });
  assert.deepEqual({ ...P.rotaDoPerfil({ tela: 'orcamento', area: null }, setor) }, { tela: 'orcamento', area: 'saude' });
  assert.equal(P.rotaDoPerfil({ tela: 'contratos', id: null, sec: 'limpeza' }, setor).sec, null);
  assert.equal(P.rotaDoPerfil({ tela: 'contratos', id: null }, { id: 'cidadao' }).tela, 'cidadao');
  assert.ok(P.menuDoPerfil([], setor).some((i) => i.rota.tela === 'contratos'));
  assert.ok(P.menuDoPerfil([], setor).some((i) => i.rota.tela === 'orcamento' && i.rota.area === 'saude'));
});

test('as telas, os temas e o CSS estão ligados no index.html', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  ['js/data-contratos.js', 'js/tela-contratos.js', 'js/tela-orcamento.js', 'js/ia/tema-contratos.js', 'js/ia/tema-orcamento.js', 'css/contratos.css', 'css/orcamento.css', 'id="tela-contratos"', 'id="tela-orcamento"']
    .forEach((x) => assert.ok(index.includes(x), x));
  assert.ok(index.indexOf('js/data-secretarias.js') < index.indexOf('js/data-contratos.js'));
  assert.ok(index.indexOf('js/data-gestao.js') < index.indexOf('js/data-orcamento.js'));
});
