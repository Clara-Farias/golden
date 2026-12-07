const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Ouvidoria do portal (js/ouvidoria.js): manifestação, resposta da secretaria, prazo, avaliação, caixa e permissões.
const GC = carregar('data.js', 'data-alertas.js', 'store.js', 'ouvidoria.js', 'caixa-entrada.js', 'perfil.js');
const DIA = 1440 * 60000;
let agora = 1_790_000_000_000;
GC.agora = () => agora;
const mem = (m = {}) => ({ ler: (k) => m[k], gravar: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
const novo = (m) => GC.criarOuvidoria({ agora: () => agora, armazenamento: mem(m) });
const b = GC.data.bairros[0].id;
const dados = (extra = {}) => Object.assign({ tipo: 'reclamacao', area: 'saude', bairroId: b, assunto: 'Espera no atendimento', texto: 'Esperei quatro horas na UBS.', contaId: 'cid-ana' }, extra);

test('começa com as manifestações de demonstração; protocolo único e crescente', () => {
  const r = novo();
  const inicial = r.todas();
  assert.ok(inicial.length >= 6);
  const a = r.abrir(dados()).manifestacao;
  const c = r.abrir(dados({ tipo: 'elogio', assunto: 'Atendimento da equipe' })).manifestacao;
  assert.match(a.protocolo, /^OUV-\d{4}-000031$/);
  assert.equal(c.protocolo.slice(-6), '000032');
  const todos = r.todas().map((m) => m.protocolo);
  assert.equal(new Set(todos).size, todos.length);
  assert.equal(a.situacao, 'recebida');
  assert.equal(a.prazoEm - a.criadaEm, GC.PRAZO_OUVIDORIA_DIAS * DIA);
});

test('validações e anônima sem contaId', () => {
  const r = novo();
  assert.equal(r.abrir(dados({ tipo: 'denuncia' })).motivo, 'tipo');
  assert.equal(r.abrir(dados({ area: 'nenhuma' })).motivo, 'area');
  assert.equal(r.abrir(dados({ texto: 'curto' })).motivo, 'texto');
  assert.equal(r.abrir(dados({ texto: 'x'.repeat(1001) })).motivo, 'texto_longo');
  assert.equal(r.abrir(dados({ assunto: '  ' })).motivo, 'assunto');
  const an = r.abrir(dados({ anonima: true })).manifestacao;
  assert.equal(an.contaId, null);
  assert.equal(an.identificada, false);
  assert.equal(r.abrir(dados({ contaId: null })).manifestacao.identificada, false);
});

test('prazo de 30 dias, uma prorrogação só e com motivo', () => {
  const r = novo();
  const m = r.abrir(dados()).manifestacao;
  assert.equal(r.prorrogar(m.protocolo, { motivo: '' }).motivo, 'motivo');
  const p = r.prorrogar(m.protocolo, { motivo: 'Depende de contrato novo' });
  assert.equal(p.ok, true);
  assert.equal(p.manifestacao.prazoEm - m.criadaEm, 2 * GC.PRAZO_OUVIDORIA_DIAS * DIA);
  assert.equal(r.prorrogar(m.protocolo, { motivo: 'De novo, outra vez' }).motivo, 'ja_prorrogada');
  agora += 61 * DIA;
  assert.equal(GC.ouvidoriaVencida(r.buscar(m.protocolo)), true);
  agora -= 61 * DIA;
});

test('nada responde sozinho sem ?simular=1; com simular e sem painel, a secretaria simulada responde', () => {
  const r = novo();
  const m = r.abrir(dados()).manifestacao;
  r.chegar(m.protocolo);
  agora += 60000;
  assert.equal(GC.simularOuvidoria(r, { simular: false, agora }), 0);
  assert.equal(GC.simularOuvidoria(r, { simular: true, painelAberto: true, agora }), 0);
  assert.equal(r.buscar(m.protocolo).situacao, 'na_secretaria');
  assert.equal(GC.simularOuvidoria(r, { simular: true, painelAberto: false, agora }), 1);
  assert.equal(r.buscar(m.protocolo).situacao, 'respondida');
  // As da demonstração inicial nunca são respondidas pela simulação.
  assert.ok(r.lista({ situacao: 'na_secretaria' }).every((x) => x.inicial));
});

test('passar de pasta muda a área e recomeça na secretaria', () => {
  const r = novo();
  const m = r.abrir(dados()).manifestacao;
  assert.equal(r.encaminhar(m.protocolo, { area: 'saude' }).motivo, 'area');
  const e = r.encaminhar(m.protocolo, { area: 'limpeza', motivo: 'É da coleta' });
  assert.equal(e.ok, true);
  assert.equal(e.manifestacao.area, 'limpeza');
  assert.equal(e.manifestacao.situacao, 'na_secretaria');
  assert.match(e.manifestacao.historico.pop().texto, /Limpeza Urbana/);
});

test('avaliação só depois de respondida, da conta, uma vez; encerra a manifestação', () => {
  const r = novo();
  const m = r.abrir(dados()).manifestacao;
  assert.equal(r.avaliar(m.protocolo, { nota: 5, resolvido: true }, 'cid-ana').motivo, 'estado');
  assert.equal(r.responder(m.protocolo, { texto: 'curto' }).motivo, 'texto');
  assert.equal(r.responder(m.protocolo, { texto: 'Contratamos mais um clínico.' }, { cargo: 'Secretário(a)' }).ok, true);
  assert.equal(r.responder(m.protocolo, { texto: 'Outra resposta qualquer.' }).motivo, 'estado');
  assert.equal(r.avaliar(m.protocolo, { nota: 5, resolvido: true }, 'cid-outro').motivo, 'conta');
  assert.equal(r.avaliar(m.protocolo, { nota: 9, resolvido: true }, 'cid-ana').motivo, 'nota');
  const av = r.avaliar(m.protocolo, { nota: 4, resolvido: false }, 'cid-ana');
  assert.equal(av.ok, true);
  assert.equal(av.manifestacao.situacao, 'encerrada');
  assert.equal(r.avaliar(m.protocolo, { nota: 5, resolvido: true }, 'cid-ana').motivo, 'ja_avaliada');
  const est = r.estatisticas();
  assert.ok(est.avaliadas >= 1 && est.notaMedia >= 1 && est.notaMedia <= 5);
});

test('caixa do secretário: tipo ouvidoria só da pasta e só do secretário', () => {
  const r = novo();
  const m = r.abrir(dados()).manifestacao;
  const cx = GC.caixaDeEntrada({ ouvidoria: r, area: 'saude', agora });
  const doc = cx.itens.filter((i) => i.tipo === 'ouvidoria');
  assert.ok(doc.some((i) => i.ouvidoriaProtocolo === m.protocolo));
  assert.ok(doc.every((i) => r.buscar(i.ouvidoriaProtocolo).area === 'saude'));
  assert.ok(!JSON.stringify(doc).includes('cid-'), 'a caixa não leva a conta do morador');
  assert.equal(GC.caixaDeEntrada({ ouvidoria: r, area: 'limpeza', agora }).itens.some((i) => i.ouvidoriaProtocolo === m.protocolo), false);
  assert.equal(GC.caixaDeEntrada({ ouvidoria: r, area: 'saude', agora, usuario: { id: 'u-saude-d1', nivel: 'unidade' } }).itens.some((i) => i.tipo === 'ouvidoria'), false);
  assert.equal(GC.TIPOS_CAIXA.ouvidoria.rotulo, 'Manifestação da ouvidoria');
});

test('GC.podeNaOuvidoria por perfil', () => {
  const m = { area: 'saude', situacao: 'na_secretaria' };
  const sec = { id: 'setor', area: 'saude' };
  const outro = { id: 'setor', area: 'limpeza' };
  const pref = { id: 'prefeito' };
  ['ver', 'responder', 'prorrogar', 'encaminhar'].forEach((a) => {
    assert.equal(GC.podeNaOuvidoria(a, m, sec), true, a);
    assert.equal(GC.podeNaOuvidoria(a, m, outro), false, a);
  });
  assert.equal(GC.podeNaOuvidoria('ver', m, pref), true);
  assert.equal(GC.podeNaOuvidoria('encaminhar', m, pref), true);
  assert.equal(GC.podeNaOuvidoria('responder', m, pref), false, 'quem responde é a secretaria');
  assert.equal(GC.podeNaOuvidoria('prorrogar', m, pref), false);
  assert.equal(GC.podeNaOuvidoria('responder', Object.assign({}, m, { situacao: 'respondida' }), sec), false);
  assert.equal(GC.podeNaOuvidoria('prorrogar', Object.assign({}, m, { prorrogadaEm: 1 }), sec), false);
  assert.equal(GC.podeNaOuvidoria('ver', m, { id: 'cidadao' }), false);
});

test('duas abas: o portal manda e o painel responde no mesmo registro', () => {
  const memoria = {};
  const portal = novo(memoria);
  const painel = novo(memoria);
  const m = portal.abrir(dados()).manifestacao;
  assert.equal(painel.chegarTodas(), 1);
  assert.equal(painel.responder(m.protocolo, { texto: 'Vamos ampliar o horário da UBS.' }).ok, true);
  assert.equal(portal.buscar(m.protocolo).situacao, 'respondida');
  assert.equal(portal.avaliar(m.protocolo, { nota: 5, resolvido: true }, 'cid-ana').ok, true);
  assert.equal(painel.buscar(m.protocolo).avaliacao.nota, 5);
});
