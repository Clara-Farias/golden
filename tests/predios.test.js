const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Manutenção de prédios públicos (js/data-predios.js): os prédios são os mesmos das camadas de escolas e saúde.
const GC = carregar('data.js', 'data-educacao.js', 'data-leitos.js', 'data-medicamentos.js', 'data-predios.js');
const r = GC.predios.resumo();
const por = (id) => r.predios.find((p) => p.id === id);

test('cada prédio fica dentro do seu bairro', () => {
  for (const p of r.predios) {
    const b = GC.data.bairros.find((x) => x.id === p.bairroId);
    assert.ok(b, p.id);
    assert.ok(GC.predios.dentro([p.lat, p.lng], b.poligono), `${p.id}: fora de ${b.id}`);
  }
});

test('mesmos prédios das outras camadas: id e posição de lá', () => {
  const escola = GC.data.educacao.escolas.find((x) => x.id === 'emef-serra');
  assert.deepEqual([por('emef-serra').lat, por('emef-serra').lng], [escola.lat, escola.lng]);
  assert.equal(por('emef-serra').pastaUsuaria, 'educacao');
  const ubs = GC.medicamentos.farmacias().find((x) => x.id === 'farmacia-centro');
  assert.deepEqual([por('farmacia-centro').lat, por('farmacia-centro').lng], [ubs.lat, ubs.lng]);
  assert.equal(por('farmacia-centro').pastaUsuaria, 'saude');
  assert.ok(por('hm') && por('paco') && por('cras-lagoa') && por('ginasio-vn'));
  assert.ok(r.predios.every((p) => p.area === 'infraestrutura'));
  // Todo chamado é de um prédio que existe.
  const ids = new Set(r.predios.map((p) => p.id));
  for (const c of GC.data.predios.chamados) assert.ok(ids.has(c.predioId), c.id);
});

test('sem as outras camadas, só os prédios administrativos', () => {
  const S = carregar('data.js', 'data-predios.js');
  const s = S.predios.resumo();
  assert.deepEqual([...s.predios.map((p) => p.id)].sort(), ['cras-lagoa', 'ginasio-vn', 'paco']);
  assert.ok(s.chamados.every((c) => ['cras-lagoa', 'ginasio-vn', 'paco'].includes(c.predioId)));
});

test('situação: telhado vazando, UBS sem ar-condicionado e vistorias vencidas são críticos', () => {
  assert.equal(por('emef-serra').situacao, 'critica');
  assert.equal(por('emef-serra').chamados[0].tipo, 'telhado');
  assert.equal(por('farmacia-centro').situacao, 'critica');
  assert.equal(por('farmacia-centro').chamados[0].tipo, 'ar');
  assert.equal(por('hm').situacao, 'critica'); // AVCB vencido
  assert.equal(por('hm').vencidas[0].tipo, 'avcb');
  assert.equal(por('emef-jardim').situacao, 'critica'); // só o laudo elétrico vencido
  assert.equal(por('paco').situacao, 'atencao'); // para-raios a vencer + chamado baixo
  assert.equal(por('mat').situacao, 'ok');
  assert.equal(r.predios[0].situacao, 'critica');
  assert.equal(r.predios[r.predios.length - 1].situacao, 'ok');
});

test('resumo coerente: contagens batem', () => {
  assert.equal(r.chamados.length, GC.data.predios.chamados.length);
  assert.equal(r.chamados.length, r.predios.reduce((s, p) => s + p.chamados.length, 0));
  assert.equal(Object.values(r.porTipo).reduce((s, n) => s + n, 0), r.chamados.length);
  assert.equal(r.chamadosGraves.length, 3);
  assert.deepEqual([...r.chamadosAtrasados.map((x) => x.id)].sort(), ['ch-01', 'ch-03', 'ch-04', 'ch-06', 'ch-09', 'ch-12']);
  assert.equal(r.vistoriasVencidas.length, 4);
  assert.equal(r.vistoriasAVencer.length, 4);
  assert.ok(r.vistoriasAVencer.every((v) => v.faltamDias >= 0 && v.faltamDias <= 30));
  assert.equal(r.criticos.length + r.emAtencao.length + r.predios.filter((p) => p.situacao === 'ok').length, r.predios.length);
  assert.equal(por('emef-serra').chamados[0].diasAberto, 14);
});

test('dias em aberto e vistorias andam com o relógio', () => {
  const D = carregar({ hoje: '2026-11-12' }, 'data.js', 'data-educacao.js', 'data-leitos.js', 'data-medicamentos.js', 'data-predios.js');
  const s = D.predios.resumo();
  assert.equal(s.predios.find((p) => p.id === 'emef-serra').chamados[0].diasAberto, 14);
  assert.equal(s.vistoriasVencidas.length, 4);
});

test('contagemCamada: prédios críticos em vermelho', () => {
  const c = GC.predios.contagemCamada();
  assert.equal(c.total, r.predios.length);
  assert.equal(c.alerta, r.criticos.length);
  assert.deepEqual([...c.rotulo], ['prédio', 'prédios']);
});

test('widget: vazio sem dados; com dados, itens abrem a camada de prédios', () => {
  const sem = carregar('contrato.js', 'data.js', 'visualizacoes.js');
  assert.equal(sem.conteudoWidget.predios({}, {}), '');
  assert.ok(sem.WIDGETS.some((w) => w.id === 'predios' && w.ordem === 85));
  const com = carregar('contrato.js', 'data.js', 'data-educacao.js', 'data-leitos.js', 'data-medicamentos.js', 'data-predios.js', 'visualizacoes.js');
  const html = com.conteudoWidget.predios({}, {});
  assert.match(html, /data-camada="predios" data-id="emef-serra"/);
  assert.match(html, /data-camada="predios" data-id="farmacia-centro"/);
  assert.match(html, /data-camada="predios" data-id="hm"/);
  assert.doesNotMatch(html, /data-destaque/);
});

test('Maia: responde sobre prédios e escolhe o tema de prédios', () => {
  const M = carregar({ cidade: 'media' }, 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
    'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-predios.js', 'cidade.js', 'data-secretarias.js',
    'store.js', 'contrato.js', 'ia-roteiro.js');
  const ctx = () => ({ ocorrencias: M.criarStore(M.data).ocorrencias() });
  const tema = M.temasIA.find((t) => t.id === 'predios');
  assert.equal(tema.ordem, 45);
  const perguntas = [tema.exemplo, 'Qual escola está com telhado vazando?', 'Tem UBS sem ar-condicionado?', 'Quais vistorias venceram?', 'Como está o AVCB dos prédios?', 'Chamados de manutenção predial'];
  for (const p of perguntas) {
    const res = M.ia.perguntar(p, ctx());
    assert.equal(res.cenario, 'predios', p);
    // A camada 'predios' entra no contrato (js/contrato.js) junto com o painel Camadas; até lá, só essa ação é desconhecida.
    const erros = M.validarResposta(res).filter((e) => !/abrirCamada/.test(e));
    assert.deepEqual([...erros], [], `${p}: ${erros.join('; ')}`);
  }
  const escola = M.ia.perguntar('Qual escola está com telhado vazando?', ctx());
  assert.match(escola.texto, /Escola Alto da Serra/);
  assert.doesNotMatch(escola.texto, /UBS Central/);
  assert.equal(escola.acoes[0].payload.camada, 'predios');
  const ubs = M.ia.perguntar('Tem UBS sem ar-condicionado?', ctx());
  assert.match(ubs.texto, /UBS Central/);
  assert.doesNotMatch(ubs.texto, /Escola Alto da Serra/);
  assert.match(M.ia.perguntar('Quais vistorias venceram?', ctx()).texto, /Hospital Municipal \(AVCB dos bombeiros/);
  // Não rouba as perguntas dos outros temas.
  assert.equal(M.ia.perguntar('Como está a frequência nas escolas?', ctx()).cenario, 'educacao');
  assert.equal(M.ia.perguntar('Como está a lotação das UBS hoje?', ctx()).cenario, 'saude');
  assert.equal(M.ia.perguntar('Quais obras estão atrasadas?', ctx()).cenario, 'obras');
});
