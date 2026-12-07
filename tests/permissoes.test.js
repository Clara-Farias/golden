const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');
const { legado } = require('./helpers/permissoes-legado');

// Catálogo de permissões e perfis do sistema (js/permissoes.js). Fase 1: nada muda de comportamento. Cada atalho
// GC.pode* precisa responder igual à lógica antiga (tests/helpers/permissoes-legado.js) em todas as combinações.
const GC = carregar('data.js', 'contrato.js', 'data-usuarios.js', 'usuarios.js', 'sessao.js', 'personalizacao.js', 'store.js', 'perfil.js', 'operacao.js', 'auditoria.js');
const L = legado(GC);

const u = (id) => GC.buscarUsuario(id);
const PREFEITA = u('u-prefeita');
const SEC_SAUDE = u('u-saude');
const DIR_SAUDE = u('u-saude-d1');
const SEC_EDU = u('u-educacao');
assert.ok(PREFEITA && SEC_SAUDE && DIR_SAUDE && SEC_EDU && DIR_SAUDE.nivel === 'unidade');

const PERFIS = [
  { id: 'prefeito', area: null }, { id: 'setor', area: 'saude' }, { id: 'setor', area: 'educacao' }, { id: 'cidadao', area: null },
];
// undefined: o usuário atual (que também varia, pelo GC.usuarioAtual); null: nenhum.
const USUARIOS = [undefined, null, PREFEITA, SEC_SAUDE, DIR_SAUDE, SEC_EDU];
const ATUAIS = [null, PREFEITA, SEC_SAUDE, DIR_SAUDE, SEC_EDU];
const AREAS = ['saude', 'educacao', undefined, null];
const DELEGADO = [DIR_SAUDE.id, SEC_SAUDE.id, undefined];

// Ocorrências que a store das telas devolve pelo id (delegação por id, na cobrança e na explicação).
const OCORRENCIAS = {};
AREAS.forEach((area, i) => DELEGADO.forEach((d, j) => ['aberta', 'resolvida'].forEach((status) => {
  const id = `o-${i}-${j}-${status}`;
  OCORRENCIAS[id] = { id, area, status, delegadoA: d };
})));
GC.storeAtual = { buscar: (id) => OCORRENCIAS[id] || null };
const ocorrencias = Object.values(OCORRENCIAS);

// Roda f para cada usuário atual e compara o novo com o antigo.
function confere(nome, casos, novo, antigo) {
  let n = 0;
  for (const atual of ATUAIS) {
    GC.usuarioAtual = () => atual;
    for (const c of casos) {
      const esperado = antigo(...c);
      const obtido = novo(...c);
      // Por JSON: os arrays do vm são de outro "realm" e o deepEqual estrito os separa pelo protótipo.
      assert.equal(JSON.stringify(obtido), JSON.stringify(esperado),`${nome}(${JSON.stringify(c)}) com atual=${atual && atual.id}`);
      n++;
    }
  }
  return n;
}
const produto = (...listas) => listas.reduce((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]);

test('ações sobre ocorrência: igual a antes', () => {
  const listas = [['cobrar', 'gabinete', 'priorizar'], ['priorizar'], ['cobrar'], []];
  const casos = produto(listas, [null, ...ocorrencias], PERFIS);
  confere('filtrarAcoesDoPerfil', casos, GC.filtrarAcoesDoPerfil, L.filtrarAcoesDoPerfil);
});

test('cobrança: igual a antes', () => {
  const acoes = ['recobrar', 'decidir', 'ciente', 'decidir_recurso', 'responder', 'pedir_prazo', 'encerrar', 'xyz'];
  const cobrancas = [null, ...Object.keys(OCORRENCIAS).map((id) => ({ ocorrenciaId: id, area: OCORRENCIAS[id].area }))];
  const casos = produto(acoes, cobrancas, [null, ...PERFIS], USUARIOS);
  confere('podeNaCobranca', casos, GC.podeNaCobranca, L.podeNaCobranca);
});

test('operação da pasta: igual a antes', () => {
  const acoes = [...GC.TIPOS_OPERACAO, 'xyz'];
  const casos = produto(acoes, [null, ...ocorrencias], [null, ...PERFIS], USUARIOS);
  confere('podeOperar', casos, GC.podeOperar, L.podeOperar);
});

test('metas pactuadas: igual a antes', () => {
  const casos = produto(['propor', 'aceitar', 'plano', 'nota', 'xyz'], AREAS, [null, ...PERFIS], USUARIOS);
  confere('podePactuar', casos, GC.podePactuar, L.podePactuar);
});

test('regras de alerta: igual a antes', () => {
  const acoes = ['ver', 'criar', 'editar', 'pausar', 'restaurar', 'excluir', 'limites', 'xyz'];
  const regras = [null, ...AREAS.map((area) => ({ id: 'r', area }))];
  const casos = produto(acoes, regras, [null, ...PERFIS]);
  confere('podeNaRegra', casos, GC.podeNaRegra, L.podeNaRegra);
});

test('pedido de ajuda: igual a antes', () => {
  const acoes = ['pedir', 'aceitar', 'recusar', 'escalar', 'concluir', 'determinar', 'arquivar', 'xyz'];
  const alvos = [null, ...ocorrencias];
  produto(['saude', 'educacao', undefined], ['saude', 'educacao', undefined]).forEach(([de, para]) => alvos.push({ de, para }));
  const casos = produto(acoes, alvos, [null, ...PERFIS]);
  confere('podeNaAjuda', casos, GC.podeNaAjuda, L.podeNaAjuda);
});

test('ações do gabinete do prefeito: igual a antes', () => {
  const acoes = ['delegar', 'explicar', 'adiar', 'retomar', 'perguntar', 'lida', 'desfazer', 'responder', 'retornar', 'xyz'];
  const alvos = [null, ...ocorrencias];
  Object.keys(OCORRENCIAS).forEach((id) => alvos.push({ tipo: 'explicacao', area: OCORRENCIAS[id].area, ocorrenciaId: id }));
  [DIR_SAUDE.id, PREFEITA.id].forEach((para) => ['ativa', 'encerrada'].forEach((estado) => alvos.push({ tipo: 'delegacao', estado, para, area: 'saude' })));
  const casos = produto(acoes, alvos, [null, ...PERFIS], USUARIOS);
  confere('podeNaAcaoPrefeito', casos, GC.podeNaAcaoPrefeito, L.podeNaAcaoPrefeito);
});

test('gabinete de crise: igual a antes', () => {
  const casos = produto(['abrir', 'gerir', 'comunicar', 'cobrar', 'avancar', 'responder'], AREAS, PERFIS);
  confere('podeNaCrise', casos, GC.podeNaCrise, L.podeNaCrise);
});

test('widgets no site da Prefeitura: igual a antes', () => {
  confere('podeIncorporarWidgets', [null, ...PERFIS].map((p) => [p]), GC.podeIncorporarWidgets, L.podeIncorporarWidgets);
});

test('usuários: igual a antes', () => {
  const inativo = Object.assign({}, SEC_SAUDE, { ativo: false });
  const autores = [null, PREFEITA, u('u-gabinete'), SEC_SAUDE, DIR_SAUDE, SEC_EDU, inativo, { id: 'x', perfil: 'cidadao' }];
  const alvos = [null, PREFEITA, u('u-gabinete'), SEC_SAUDE, DIR_SAUDE, SEC_EDU, u('u-educacao-d1')];
  const casos = produto(autores, alvos, ['ver', 'criar', 'editar', 'desativar', 'perfil']);
  confere('podeGerirUsuario', casos, GC.podeGerirUsuario, L.podeGerirUsuario);
});

test('personalização: igual a antes', () => {
  const usuarios = [null, PREFEITA, SEC_SAUDE, DIR_SAUDE, Object.assign({}, PREFEITA, { ativo: false }), { id: 'y', perfil: 'setor', area: null }, { id: 'z', perfil: 'cidadao' }];
  confere('niveisDoUsuario', usuarios.map((x) => [x]), GC.niveisDoUsuario, L.niveisDoUsuario);
  const configs = [null, { prefeitura: { permitirPessoal: false } }, { prefeitura: { permitirPessoal: true } }];
  const casos = produto(usuarios, ['pessoal', 'pasta', 'prefeitura'], ['aparencia', 'marca'], configs);
  confere('podePersonalizar', casos, GC.podePersonalizar, L.podePersonalizar);
});

test('catálogo: chaves únicas, perfis do sistema só com chaves e alcances conhecidos', () => {
  const ids = GC.PERMISSOES.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  const alcances = GC.ALCANCES.map((a) => a.id);
  GC.PERFIS_SISTEMA.forEach((papel) => {
    assert.ok(papel.sistema && ['painel', 'portal', 'servidor'].includes(papel.pagina) && ['cidade', 'pasta', 'pessoal'].includes(papel.visao), papel.id);
    Object.entries(papel.permissoes).forEach(([chave, alcance]) => {
      assert.ok(ids.includes(chave), `${papel.id}: chave ${chave}`);
      assert.ok(alcances.includes(alcance), `${papel.id}: alcance ${alcance}`);
    });
  });
  // Toda permissão do catálogo está em algum perfil do sistema (nada órfão).
  ids.forEach((id) => assert.ok(GC.PERFIS_SISTEMA.some((p) => p.permissoes[id]), id));
});

test('papel de quem usa e GC.pode por alcance', () => {
  GC.usuarioAtual = () => null;
  assert.equal(GC.papelDe({ id: 'prefeito' }).id, 'gestor_geral');
  assert.equal(GC.papelDe({ id: 'setor', area: 'saude' }, SEC_SAUDE).id, 'secretario');
  assert.equal(GC.papelDe({ id: 'setor', area: 'saude' }, DIR_SAUDE).id, 'diretor_unidade');
  assert.equal(GC.papelDe({ id: 'setor', area: null }), null);
  assert.equal(GC.papelDe({ id: 'cidadao' }).id, 'cidadao');
  const sec = { perfil: { id: 'setor', area: 'saude' }, usuario: SEC_SAUDE };
  const dir = { perfil: { id: 'setor', area: 'saude' }, usuario: DIR_SAUDE };
  assert.equal(GC.alcance('operacao.despachar', sec), 'pasta');
  assert.equal(GC.alcance('operacao.despachar', dir), 'delegadas');
  assert.equal(GC.alcance('operacao.juntar', dir), null);
  assert.equal(GC.pode('operacao.despachar', { area: 'saude' }, sec), true);
  assert.equal(GC.pode('operacao.despachar', { area: 'educacao' }, sec), false);
  assert.equal(GC.pode('operacao.despachar', { area: 'saude' }, dir), false);
  assert.equal(GC.pode('operacao.despachar', { area: 'saude', delegada: true }, dir), true);
  assert.equal(GC.pode('operacao.despachar', null, dir), true); // sem alvo: tem a permissão em algum alcance
  assert.equal(GC.pode('chave.que.nao.existe', null, { perfil: { id: 'prefeito' } }), false);
});

// ---- Fase 2: visão (recorte) e as checagens espalhadas ----

test('visão de cada perfil: cidade, pasta ou portal', () => {
  GC.usuarioAtual = () => null;
  assert.equal(GC.visaoDe({ id: 'prefeito', area: null }), 'cidade');
  assert.equal(GC.visaoDe({ id: 'setor', area: 'saude' }), 'pasta');
  assert.equal(GC.visaoDe({ id: 'setor', area: 'saude' }, DIR_SAUDE), 'pasta');
  assert.equal(GC.visaoDe({ id: 'cidadao', area: null }), 'portal');
  assert.equal(GC.visaoDe(null), null);
  assert.equal(GC.ladoPacto({ id: 'prefeito' }), 'prefeito');
  assert.equal(GC.ladoPacto({ id: 'setor', area: 'saude' }), 'setor');
  assert.equal(GC.ladoPacto({ id: 'cidadao' }), 'setor');
});

test('dados e auditoria pelas permissões novas', () => {
  GC.usuarioAtual = () => null;
  assert.equal(GC.pode('dados.ver', null, { perfil: { id: 'prefeito' } }), true);
  assert.equal(GC.pode('dados.ver', null, { perfil: { id: 'setor', area: 'saude' } }), false);
  assert.ok(GC.motivoNegado({ tela: 'dados' }, { id: 'setor', area: 'saude' }));
  const lista = [{ area: 'saude' }, { area: 'educacao', areaAlvo: 'saude' }, { area: 'educacao' }, { area: null }];
  const antiga = (p) => (!p || p.id === 'prefeito' ? lista : p.id === 'setor' ? lista.filter((e) => e.area === p.area || e.areaAlvo === p.area) : []);
  [null, ...PERFIS].forEach((p) => ATUAIS.forEach((atual) => {
    GC.usuarioAtual = () => atual;
    assert.equal(JSON.stringify(GC.auditoriaDoPerfil(lista, p)), JSON.stringify(antiga(p)), JSON.stringify(p));
  }));
});

// Permissão se decide por GC.pode/GC.alcance e recorte por GC.visaoDe: nada de perfil.id === 'prefeito'/'setor'
// espalhado (é o que deixa um perfil novo funcionar sem caçar checagens). Exceções: a identidade do perfil de
// acesso (o seletor do cabeçalho, o usuário de demonstração de cada perfil) e o porte da cidade (js/cidade.js).
test('nenhuma checagem de perfil.id fora do catálogo', () => {
  const fs = require('fs');
  const path = require('path');
  const raiz = path.join(__dirname, '..', 'js');
  const PODE = ['permissoes.js', 'cidade.js', 'app/cabecalho.js', 'data-usuarios.js'];
  const arquivos = (dir) => fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? arquivos(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name).split(path.sep).join('/')] : []));
  const achados = arquivos('').filter((a) => !PODE.includes(a)).flatMap((a) => fs.readFileSync(path.join(raiz, a), 'utf8').split('\n')
    .map((linha, i) => (/\b(perfil\w*|\w*Perfil|p)\.id\s*[!=]==?\s*'(prefeito|setor|cidadao)'/.test(linha) ? `${a}:${i + 1}` : null)).filter(Boolean));
  assert.deepEqual(achados, []);
});
