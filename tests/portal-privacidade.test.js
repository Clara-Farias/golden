const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Privacidade do Portal do Cidadão 2: o que vai ao painel leva só o pseudônimo; as seções novas não têm
// atalho de mapa interno (data-camada, data-destaque) nem emoji.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-entregas.js',
  'cidade.js', 'data-gestao.js', 'data-secretarias.js', 'data-orcamento.js', 'contrato.js', 'data-pedidos.js', 'pedidos.js',
  'ouvidoria.js', 'data-cidadaos.js', 'conta-cidadao.js', 'transparencia-cidadao.js', 'portal-transparencia.js'];
const GC = carregar(...DADOS);
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

test('nenhum registro compartilhado tem nome, telefone ou e-mail', () => {
  GC.contaCidadao.entrar('cid-ana');
  GC.ouvidoria.abrir({ tipo: 'reclamacao', area: 'saude', bairroId: GC.contaCidadao.atual().bairroId, assunto: 'Espera', texto: 'Esperei demais na UBS hoje.', contaId: 'cid-ana' });
  const b = GC.data.bairros[0];
  GC.pedidos.abrir({ tipo: 'buraco', lat: b.centro[0], lng: b.centro[1], bairroId: b.id, contaId: 'cid-ana' });
  const compartilhado = JSON.stringify({ o: GC.ouvidoria.todas(), p: GC.pedidos.pedidos(), pt: GC.pedidos.pontos() });
  GC.data.cidadaos.forEach((c) => {
    assert.ok(!compartilhado.includes(c.nome), c.nome);
    assert.ok(!compartilhado.includes(c.nome.split(' ')[1]), c.nome);
  });
  assert.ok(!/@[a-z]+\.|\(\d{2}\)\s?\d{4}|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/i.test(compartilhado), 'sem e-mail, telefone nem CPF');
  ['nome', 'telefone', 'email', 'cpf'].forEach((k) => assert.ok(!new RegExp(`"${k}"`).test(compartilhado), k));
  assert.ok(compartilhado.includes('cid-ana'), 'só o pseudônimo');
});

test('o HTML da transparência e da ficha da obra não tem data-camada, data-destaque nem emoji', () => {
  GC.data.bairros.forEach((b) => {
    const html = GC.htmlTransparenciaPortal(b.id);
    assert.ok(!/data-camada|data-destaque/.test(html), b.id);
    assert.ok(!EMOJI.test(html), b.id);
    assert.ok(!/em risco|pago à frente|paga à frente/i.test(html), b.id);
    GC.obrasPublicas(b.id).forEach((o) => {
      const f = GC.htmlObraPortal(o.id);
      assert.ok(!/data-camada|data-destaque/.test(f) && !EMOJI.test(f), o.id);
    });
  });
  assert.match(GC.htmlTransparenciaPortal(null), /Escolher meu bairro/);
});

test('fase 2: agenda sem frentes de operação, 2ª via zerada e "apagar" tira a conta de agendamentos e creche', () => {
  const G = carregar(...DADOS, 'data-predios.js', 'data-eventos.js', 'data-servicos-cidadao.js', 'agendamentos.js', 'creche.js', 'portal-servicos.js');
  const ev = G.eventosPublicos({ dias: 30 });
  assert.ok(ev.length > 0);
  const txt = JSON.stringify(ev);
  assert.ok(!/frentes|publicoPrevisto|publicoReal|ambulancia|samu|efetivo|prontidao/i.test(txt), txt);
  const html = G.htmlAgendaPortal();
  assert.ok(!/data-camada|data-destaque/.test(html) && !EMOJI.test(html));
  const iptu = G.iptuDemo('cid-joaquim');
  assert.equal(iptu.cotas.length, 10);
  assert.equal(iptu.atrasadas, 1);
  const via = G.htmlSegundaViaIptu(iptu, iptu.cotas[9]);
  assert.match(via, /DEMONSTRAÇÃO/);
  assert.match(via, /SEM VALOR/);
  assert.ok(!/[1-9]/.test(via.match(/class="linha">([^<]*)</)[1]), 'linha digitável só com zeros');
  G.contaCidadao.entrar('cid-joaquim');
  const u = G.SERVICOS_AGENDA.ubs_consulta;
  assert.equal(G.agendamentos.marcar({ servico: 'ubs_consulta', unidadeId: u.unidades()[0].id, dia: G.diasDeAgenda(10)[2], horario: u.horarios[6], contaId: 'cid-joaquim' }).ok, true);
  assert.equal(G.creche.inscrever({ contaId: 'cid-joaquim', faixa: 'bercario', cmeis: [G.cmeisCreche()[0].id] }).ok, true);
  const compartilhado = JSON.stringify({ a: G.agendamentos.todos(), c: G.creche.todas() });
  assert.ok(!compartilhado.includes('Joaquim'));
  G.contaCidadao.apagarMeusDados();
  assert.equal(G.agendamentos.daConta('cid-joaquim').length, 0);
  assert.equal(G.creche.daConta('cid-joaquim').length, 0);
});

// Fase 5 das melhorias da versão da Clara (docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md).
test('fase 5: "Onde ser atendido" sem atalho do painel nem emoji; simular benefícios e Refis não guardam nada', () => {
  const G = carregar(...DADOS, 'data-predios.js', 'data-servicos-cidadao.js', 'portal-regiao.js');
  const antes = JSON.stringify({ p: G.pedidos.pedidos(), o: G.ouvidoria.todas() });
  [null, ...G.data.bairros.map((b) => b.id)].forEach((id) => {
    const html = G.htmlRegiaoPortal(id);
    assert.ok(html.includes('Onde ser atendido'), String(id));
    assert.ok(!/data-camada|data-destaque/.test(html) && !EMOJI.test(html), String(id));
  });
  // Toda pasta é de uma regional só e toda regional tem bairro.
  const regs = G.regionaisAtendimento();
  const todos = regs.flatMap((r) => r.bairros);
  assert.equal(new Set(todos).size, G.data.bairros.length);
  assert.ok(regs.some((r) => r.id === 'centro' && r.bairros.includes('centro')));
  const onde = G.ondeSerAtendido('lagoa_azul');
  assert.ok(onde.ubs && onde.cras, 'UBS e CRAS mais perto');
  G.simularBeneficios({ pessoas: 3, renda: 500 });
  G.simularRefis(300, 4);
  assert.equal(JSON.stringify({ p: G.pedidos.pedidos(), o: G.ouvidoria.todas() }), antes, 'nada vai ao registro compartilhado');
});

test('simular benefícios: renda por pessoa decide, crianças somam e BPC só com idoso ou deficiência', () => {
  const G = carregar('data.js', 'data-medicamentos.js', 'data-servicos-cidadao.js');
  const R = G.REFERENCIAS_BENEFICIOS;
  const pobre = G.simularBeneficios({ pessoas: 4, renda: 800, criancas0a6: 1, criancas7a17: 1, gestante: true });
  const bolsa = pobre.itens.find((x) => x.id === 'bolsa_familia');
  assert.equal(pobre.porPessoa, 200);
  assert.equal(bolsa.elegivel, true);
  assert.equal(bolsa.valor, R.baseBolsa + R.porCrianca0a6 + 2 * R.porDependente);
  assert.equal(pobre.itens.find((x) => x.id === 'bpc').elegivel, false, 'sem idoso nem deficiência');
  const idoso = G.simularBeneficios({ pessoas: 2, renda: 600, idosoOuDeficiencia: true });
  assert.equal(idoso.itens.find((x) => x.id === 'bpc').elegivel, true);
  const acima = G.simularBeneficios({ pessoas: 2, renda: 5000 });
  assert.equal(acima.algum, false);
  assert.ok(G.servicoDaCarta('beneficios'), 'item na carta de serviços');
});

test('Refis do IPTU: multa de 10%, juros de 1% ao mês e o desconto maior à vista', () => {
  const G = carregar('data.js', 'data-medicamentos.js', 'data-servicos-cidadao.js');
  const r = G.simularRefis(1000, 5);
  assert.equal(r.multa, 100);
  assert.equal(r.juros, 50);
  assert.equal(r.semRefis, 1150);
  assert.deepEqual(JSON.parse(JSON.stringify(r.opcoes.map((o) => o.total))), [1015, 1060, 1105]);
  assert.equal(r.opcoes[1].parcela, Math.round((1060 / 6) * 100) / 100);
  assert.ok(r.opcoes[0].economia > r.opcoes[2].economia);
  assert.equal(G.simularRefis(0).semRefis, 0);
});
