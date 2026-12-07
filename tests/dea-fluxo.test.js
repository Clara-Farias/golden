const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// DEA, fase 2: permissões (GC.podeNaDEA e o papel Controle interno), as ações com auditoria e confirmação
// (js/financas-acoes.js), a caixa do secretário e "Esperam a sua decisão".
// Spec: docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md.
const DADOS = ['icones.js', 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js',
  'data-gestao.js', 'data-secretarias.js', 'data-usuarios.js', 'perfil.js', 'auditoria.js', 'desfazer.js', 'caixa-entrada.js', 'tarefas.js',
  'financas-acoes.js', 'modulos.js'];
const montar = () => carregar({ cidade: 'media' }, ...DADOS);

const PREFEITO = { id: 'prefeito' };
// O papel vem do perfil aberto (?papel=, ou o u.papel de quem entra; js/permissoes.js, GC.papelDe).
const CTL = { id: 'prefeito', papel: 'controle_interno' };
const SETOR = (area) => ({ id: 'setor', area });
const PREFEITA = { id: 'u-prefeita', nome: 'Helena Prado', perfil: 'prefeito' };
const CONTROLE = { id: 'u-controle', nome: 'Beatriz Soares', perfil: 'prefeito', papel: 'controle_interno' };
const SEC_MOB = { id: 'u-mobilidade', nome: 'Fernanda Lima', perfil: 'setor', area: 'mobilidade', nivel: 'secretario' };
const SEC_SAU = { id: 'u-saude', nome: 'Marina Costa', perfil: 'setor', area: 'saude', nivel: 'secretario' };
const base = (extra = {}) => Object.assign({ credor: 'Pavimenta Serra', competencia: '2025-12', valorMi: 0.5, area: 'mobilidade', programa: 'mob-vias', motivo: 'documento_depois', descricao: 'x' }, extra);
const docs = (G, id) => ['atesto', 'nota', 'dotacaoOrigem'].forEach((d) => G.registroDEA.marcarDocumento(id, d, SEC_MOB));
// Age como alguém: o perfil aberto e o usuário de agora (como no painel).
const como = (G, p, u) => { G.perfil = p; G.usuarioAtual = () => u; };

test('o papel Controle interno: cidade, só confere (DEA e remanejamento), abre no Orçamento sem mapa', () => {
  const G = montar();
  const papel = G.papelPorId('controle_interno');
  assert.equal(papel.visao, 'cidade');
  assert.equal(papel.casa, 'orcamento');
  assert.ok(!papel.telas.includes('painel'));
  assert.ok(G.pode('dea.conferir', null, { perfil: CTL, usuario: CONTROLE }));
  assert.ok(G.pode('orcamento.conferir', null, { perfil: CTL, usuario: CONTROLE }));
  assert.ok(!G.pode('dea.reconhecer', { area: 'mobilidade' }, { perfil: CTL, usuario: CONTROLE }));
  assert.ok(!G.pode('dea.conferir', null, { perfil: PREFEITO, usuario: PREFEITA }), 'o gestor geral não confere a DEA');
});

test('GC.podeNaDEA: a pasta abre e reconhece; o controle confere; quatro olhos e a ordem', () => {
  const G = montar();
  const reg = G.registroDEA;
  assert.ok(G.podeNaDEA('abrir', { area: 'mobilidade' }, SETOR('mobilidade'), SEC_MOB));
  assert.ok(!G.podeNaDEA('abrir', { area: 'saude' }, SETOR('mobilidade'), SEC_MOB));
  const { processo: p } = reg.abrir(base({ motivo: 'ordem_sem_dotacao', origem: { tipo: 'ordem', ordemDe: PREFEITA.id } }), SEC_MOB);
  docs(G, p.id);
  assert.ok(G.podeNaDEA('conferir', reg.buscar(p.id), CTL, CONTROLE));
  assert.ok(!G.podeNaDEA('conferir', reg.buscar(p.id), SETOR('mobilidade'), SEC_MOB), 'a pasta não confere');
  reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, CONTROLE);
  const c = reg.buscar(p.id);
  assert.ok(G.podeNaDEA('reconhecer', c, SETOR('mobilidade'), SEC_MOB));
  assert.ok(!G.podeNaDEA('reconhecer', c, SETOR('saude'), SEC_SAU), 'outra pasta não reconhece');
  assert.ok(!G.podeNaDEA('reconhecer', c, PREFEITO, PREFEITA), 'quem deu a ordem não reconhece');
  assert.ok(!G.podeNaDEA('reconhecer', c, CTL, CONTROLE), 'quem conferiu não reconhece');
});

test('ações: auditoria em cada passo, reconhecer e negar pedem confirmação, erro em palavras', () => {
  const G = montar();
  const auditados = [];
  const fin = G.criarAcoesFinancas(null, { auditar: (acao, d) => auditados.push([acao, d.ref]) });
  como(G, SETOR('mobilidade'), SEC_MOB);
  const a = fin.agirNaDea('abrir', null, base());
  assert.ok(a.ok);
  const id = a.processo.id;
  ['atesto', 'nota', 'dotacaoOrigem'].forEach((doc) => assert.ok(fin.agirNaDea('documento', id, { doc }).ok));
  como(G, CTL, CONTROLE);
  assert.ok(fin.agirNaDea('conferir', id, { parecer: 'favoravel', nota: 'Conferido.' }).ok);
  como(G, SETOR('mobilidade'), SEC_MOB);
  let pediu = null;
  G.confirmar = (txt) => { pediu = txt; return Promise.resolve(false); };
  G.confirmacaoDe = (chave, alvo, d) => (G.ACOES_CRITICAS[chave] ? G.ACOES_CRITICAS[chave](alvo, d) : null);
  assert.equal(fin.agirNaDea('reconhecer', id, {}).motivo, 'confirmar');
  assert.match(pediu.titulo, /Reconhecer/);
  assert.ok(fin.agirNaDea('reconhecer', id, { confirmado: true }).ok);
  assert.ok(fin.agirNaDea('empenhar', id, {}).ok);
  const acoes = auditados.map(([x]) => x);
  ['dea_abrir', 'dea_documento', 'dea_conferir', 'dea_reconhecer', 'dea_empenhar'].forEach((x) => assert.ok(acoes.includes(x), x));
  acoes.forEach((x) => assert.ok(G.ACOES_AUDITORIA[x], `${x} fora do catálogo`));
  assert.ok(auditados.every(([, ref]) => ref && ref.tipo === 'dea'));
  assert.equal(G.erroDea({ ok: false, motivo: 'propria_ordem' }), G.ERROS_DEA.propria_ordem);
});

test('quem deu a ordem tenta conferir pela ação: recusa com o motivo certo', () => {
  const G = montar();
  const fin = G.criarAcoesFinancas(null, {});
  const { processo: p } = G.registroDEA.abrir(base({ origem: { tipo: 'ordem', ordemDe: CONTROLE.id } }), SEC_MOB);
  docs(G, p.id);
  como(G, CTL, CONTROLE);
  assert.equal(fin.agirNaDea('conferir', p.id, { parecer: 'favoravel', nota: 'x' }).motivo, 'propria_ordem');
});

test('caixa do secretário: reconhecer, devolvido, empenhar e a ordem sem empenho; o diretor não recebe', () => {
  const G = montar();
  const reg = G.registroDEA;
  const caixa = (u = SEC_MOB) => G.caixaDeEntrada({ area: 'mobilidade', usuario: u, dea: reg, ordens: G.ordensCusto, agora: Date.now() }).itens;
  const { processo: p } = reg.abrir(base(), SEC_MOB);
  docs(G, p.id);
  reg.conferir(p.id, { parecer: 'favoravel', nota: 'ok' }, CONTROLE);
  assert.ok(caixa().some((i) => i.tipo === 'dea_reconhecer' && i.deaId === p.id));
  reg.reconhecer(p.id, {}, SEC_MOB);
  assert.ok(caixa().some((i) => i.tipo === 'dea_empenhar'));
  const { processo: q } = reg.abrir(base({ credor: 'Outra' }), SEC_MOB);
  reg.devolver(q.id, 'Falta a nota.', CONTROLE);
  assert.ok(caixa().some((i) => i.tipo === 'dea_devolvido' && i.texto === 'Falta a nota.'));
  const agora = Date.now();
  const t = G.tarefas.passar({ texto: 'Recapear', area: 'mobilidade', prazoEm: agora + 86400000 * 3, contexto: { tipo: 'avulsa' }, custo: { valorMi: 0.1, programa: 'mob-vias' } }, PREFEITA).tarefa;
  G.tarefas.iniciar(t.id, SEC_MOB);
  assert.ok(caixa().some((i) => i.tipo === 'ordem_sem_orcamento' && i.ordemTarefa === t.id));
  assert.ok(!caixa({ id: 'u-mobilidade-d1', perfil: 'setor', area: 'mobilidade', nivel: 'unidade' }).some((i) => /^dea_|ordem_/.test(i.tipo)));
});

test('ordem empenhada pela ação: sai do risco e audita', () => {
  const G = montar();
  const auditados = [];
  const fin = G.criarAcoesFinancas(null, { auditar: (acao) => auditados.push(acao) });
  const agora = Date.now();
  const t = G.tarefas.passar({ texto: 'Trocar luminárias', area: 'mobilidade', prazoEm: agora + 86400000 * 3, contexto: { tipo: 'avulsa' }, custo: { valorMi: 0.1, programa: 'mob-vias' } }, PREFEITA).tarefa;
  G.tarefas.iniciar(t.id, SEC_MOB);
  como(G, SETOR('saude'), SEC_SAU);
  assert.equal(fin.agirNaOrdem('empenhar', t.id).motivo, 'permissao', 'outra pasta não empenha');
  como(G, SETOR('mobilidade'), SEC_MOB);
  assert.ok(fin.agirNaOrdem('empenhar', t.id).ok);
  assert.deepEqual(auditados, ['ordem_empenhada']);
  assert.equal(G.ordensCusto.riscoDea().length, 0);
});
