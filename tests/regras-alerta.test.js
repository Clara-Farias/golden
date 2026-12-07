const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Regras de alerta configuráveis (js/regras-alerta.js), fase 1 da spec
// docs/specs/2026-11-12-vila-dourada-regras-de-alerta-design.md.
const GC = carregar('data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-secretarias.js', 'store.js', 'perfil.js', 'auditoria.js');
let relogio = 1_700_000_000_000;
GC.agora = () => relogio;

// Armazenamento falso, compartilhado entre "abas" (dois registros sobre o mesmo objeto).
function disco() {
  const mem = {};
  return { mem, ler: (k) => (mem[k] === undefined ? null : JSON.parse(mem[k])), gravar: (k, v) => { mem[k] = JSON.stringify(v); } };
}
const novoReg = (armazenamento = disco(), chave = 'gc.regras.media') => GC.criarRegrasAlerta({ armazenamento, chave });
const extra = (tipo) => GC.data.ocorrenciasExtras.find((o) => o.tipo === tipo);
const umBairro = (o) => o.bairroId;
const outroBairro = (o) => GC.data.bairros.find((b) => b.id !== o.bairroId).id;

test('sem edição: as 22 padrão, com texto e expressão de hoje', () => {
  const reg = novoReg();
  const lista = reg.efetivas();
  assert.equal(lista.length, Object.keys(GC.data.regras).length);
  lista.forEach((r) => {
    const d = GC.data.regras[r.id];
    assert.equal(r.origem, 'padrao');
    assert.equal(r.ativa, true);
    assert.equal(r.expressao, d.expressao);
    assert.equal(r.palavras, d.texto);
    assert.equal(r.disparos30d, d.disparos30d);
    assert.ok(r.condicoes.length >= 1, `${r.id}: sem condições`);
    assert.equal(r.prazoMin, null);
    assert.equal(r.gravidade.base, null);
  });
});

test('toda condição das padrão usa métrica do catálogo e passa na validação', () => {
  const reg = novoReg();
  reg.efetivas().forEach((r) => {
    r.condicoes.forEach((c) => assert.ok(GC.METRICAS_ALERTA.some((m) => m.id === c.metrica), `${r.id}: ${c.metrica}`));
    assert.equal(reg.salvar(r.id, { condicoes: r.condicoes }).ok, true, r.id);
  });
});

test('sem edição, ocorrência nova nasce com a mesma gravidade e o mesmo prazo de antes', () => {
  const s = GC.criarStore(GC.data);
  GC.data.ocorrenciasExtras.forEach((oc) => {
    assert.equal(s.adicionar(oc), true);
    const o = s.buscar(oc.id);
    assert.equal(o.severidade, oc.severidade);
    assert.equal(o.prazoMin, GC.data.prazoMin[oc.severidade]);
    assert.equal(o.regraId, oc.tipo);
    assert.match(o.linhaTempo[0].texto, /^Regra “.+” disparou$/);
  });
});

test('editar sobe a versão, muda só o campo e restaurar volta ao padrão', () => {
  const reg = novoReg();
  const r = reg.salvar('alagamento', { prazoMin: 60 }, 'Prefeito(a)');
  assert.equal(r.ok, true);
  assert.equal(r.regra.versao, 2);
  assert.equal(r.regra.modificada, true);
  assert.equal(r.regra.prazoMin, 60);
  assert.equal(r.regra.palavras, GC.data.regras.alagamento.texto); // condição igual: texto escrito à mão continua
  assert.deepEqual([...r.mudancas], ['Prazo: o da gravidade → 1 h']);
  const volta = reg.restaurar('alagamento');
  assert.equal(volta.ok, true);
  assert.equal(reg.buscar('alagamento').versao, 1);
  assert.equal(reg.buscar('alagamento').prazoMin, null);
  assert.equal(reg.restaurar('alagamento').ok, false);
});

test('mudar a condição troca o texto pelo gerado da estrutura', () => {
  const reg = novoReg();
  const r = reg.salvar('queda de energia', { condicoes: [{ metrica: 'imoveis_sem_energia', operador: '>', valor: 500, janelaMin: 30 }] });
  assert.equal(r.regra.palavras, 'Imóveis sem energia acima de 500 imóveis em 30 min');
  assert.equal(r.regra.expressao, 'imoveis_sem_energia > 500 em 30 min');
  assert.match(r.mudancas[0], /^Quando: /);
});

test('validação recusa métrica, bairro, gravidade e prazo inválidos', () => {
  const reg = novoReg();
  assert.equal(reg.salvar('buraco', { condicoes: [{ metrica: 'inventada', operador: '>', valor: 1 }] }).motivo, 'condicao');
  assert.equal(reg.salvar('buraco', { condicoes: [{ metrica: 'via_bloqueada', operador: '>', valor: 1 }] }).motivo, 'condicao');
  assert.equal(reg.salvar('buraco', { escopo: { bairros: ['nao-existe'] } }).motivo, 'bairros');
  assert.equal(reg.salvar('buraco', { gravidade: { base: 'gravissima', sobe: [] } }).motivo, 'gravidade');
  assert.equal(reg.salvar('buraco', { prazoMin: 5 }).motivo, 'prazo');
  assert.equal(reg.buscar('buraco').versao, 1);
});

test('regra com recorte de bairro vence a da cidade inteira; empate vence a menor ordem', () => {
  const reg = novoReg();
  const oc = extra('queda de energia');
  const local = reg.criar({ nome: 'Energia no bairro', tipo: 'queda de energia', area: 'infraestrutura', escopo: { bairros: [umBairro(oc)] }, condicoes: [{ metrica: 'imoveis_sem_energia', operador: '>', valor: 50 }], prazoMin: 45 });
  assert.equal(local.ok, true);
  assert.equal(reg.paraOcorrencia(oc).id, local.regra.id);
  assert.equal(reg.paraOcorrencia(Object.assign({}, oc, { bairroId: outroBairro(oc) })).id, 'queda de energia');
  const outra = reg.criar({ nome: 'Energia no bairro 2', tipo: 'queda de energia', area: 'infraestrutura', escopo: { bairros: [umBairro(oc)] }, condicoes: [{ metrica: 'imoveis_sem_energia', operador: '>', valor: 50 }], ordem: 1 });
  assert.equal(reg.paraOcorrencia(oc).id, outra.regra.id);
});

test('regra do bairro dá gravidade e prazo; a mais específica pausada retém (não cai na geral)', () => {
  const reg = novoReg();
  const s = GC.criarStore(GC.data, { regras: reg });
  const oc = extra('queda de energia');
  const local = reg.criar({ nome: 'Energia crítica no bairro', tipo: 'queda de energia', area: 'infraestrutura', escopo: { bairros: [umBairro(oc)] }, condicoes: [{ metrica: 'imoveis_sem_energia', operador: '>', valor: 50 }], gravidade: { base: 'critica', sobe: [] }, prazoMin: 45 }).regra;
  reg.pausar(local.id, null);
  assert.equal(s.adicionar(oc), false);
  assert.equal(s.regras().find((r) => r.id === local.id).retidas, 1);
  reg.retomar(local.id); // a store ouve o registro e solta as retidas
  const o = s.buscar(oc.id);
  assert.ok(o);
  assert.equal(o.severidade, 'critica');
  assert.equal(o.prazoMin, 45);
  assert.equal(o.regraId, local.id);
  assert.equal(GC.detalharOcorrencia(o).regra.nome, 'Energia crítica no bairro');
  assert.equal(s.regras().find((r) => r.id === local.id).disparosSessao, 1);
});

test('gravidade sobe pelo número de afetados', () => {
  const reg = novoReg();
  const oc = Object.assign({}, extra('buraco') || GC.data.ocorrenciasExtras[0]);
  reg.salvar(oc.tipo, { gravidade: { base: 'media', sobe: [{ metrica: 'afetados', operador: '>', valor: 100, para: 'critica' }] } });
  const r = reg.buscar(oc.tipo);
  assert.equal(reg.aplicar(r, Object.assign({}, oc, { afetados: 50 })).severidade, 'media');
  assert.equal(reg.aplicar(r, Object.assign({}, oc, { afetados: 500 })).severidade, 'critica');
});

test('editar não muda o passado: só as ocorrências novas pegam o prazo novo', () => {
  const reg = novoReg();
  const s = GC.criarStore(GC.data, { regras: reg });
  const aberta = s.todas().find((o) => o.status === 'encaminhada');
  const prazoAntes = aberta.prazoMin;
  const [a, b] = GC.data.ocorrenciasExtras.filter((o) => o.tipo === GC.data.ocorrenciasExtras[0].tipo).concat(GC.data.ocorrenciasExtras[0]);
  s.adicionar(a);
  reg.salvar(a.tipo, { prazoMin: 30 });
  assert.equal(s.buscar(a.id).prazoMin, GC.data.prazoMin[a.severidade]);
  assert.equal(aberta.prazoMin, prazoAntes);
  const nova = Object.assign({}, b, { id: `${b.id}-depois` });
  s.adicionar(nova);
  assert.equal(s.buscar(nova.id).prazoMin, 30);
  assert.equal(s.buscar(nova.id).regraVersao, 2);
  assert.match(s.buscar(nova.id).linhaTempo[0].texto, /\(v2\) disparou$/);
});

test('pausa com hora: antes da hora retém, depois solta as retidas na ordem', () => {
  relogio = 1_700_000_000_000;
  const reg = novoReg();
  const s = GC.criarStore(GC.data, { regras: reg });
  const tipo = 'queda de energia';
  const [x, y] = [extra(tipo), Object.assign({}, extra(tipo), { id: 'oc-energia-2' })];
  reg.pausar(tipo, 60);
  assert.equal(reg.buscar(tipo).pausa.ate, relogio + 3_600_000);
  assert.equal(s.adicionar(x), false);
  assert.equal(s.adicionar(y), false);
  relogio += 30 * 60000;
  assert.equal(s.sincronizarRegras(), 0);
  relogio += 31 * 60000;
  assert.equal(reg.buscar(tipo).ativa, true);
  assert.equal(s.sincronizarRegras(), 2);
  const ids = s.todas().map((o) => o.id);
  assert.ok(ids.indexOf(x.id) < ids.indexOf(y.id));
  assert.equal(s.regras().find((r) => r.id === tipo).retidas, 0);
});

test('chave da Central: alterna pausa até reativar e retomada', () => {
  const s = GC.criarStore(GC.data);
  assert.equal(s.alternarRegra('semáforo'), true);
  const r = s.regras().find((x) => x.id === 'semáforo');
  assert.equal(r.ativa, false);
  assert.equal(r.pausa.ate, null);
  assert.equal(s.alternarRegra('semáforo'), true);
  assert.equal(s.regras().find((x) => x.id === 'semáforo').ativa, true);
  assert.equal(s.alternarRegra('nao-existe'), false);
});

test('registro salvo: outra aba relê; cidades separadas', () => {
  const d = disco();
  const aba1 = novoReg(d);
  const aba2 = novoReg(d);
  aba1.pausar('buraco', null);
  aba1.salvar('acidente', { prazoMin: 90 });
  assert.equal(aba2.buscar('buraco').ativa, true); // ainda não releu
  const eventos = [];
  aba2.assinar((e) => eventos.push(e.tipo));
  aba2.recarregar();
  assert.deepEqual(eventos, ['recarga']);
  assert.equal(aba2.buscar('buraco').ativa, false);
  assert.equal(aba2.buscar('acidente').prazoMin, 90);
  const outraCidade = novoReg(d, 'gc.regras.pequena');
  assert.equal(outraCidade.buscar('buraco').ativa, true);
  assert.equal(outraCidade.buscar('acidente').prazoMin, null);
});

test('Maia: rascunho não dispara, não duplica e pode ser excluído; padrão não se exclui', () => {
  const reg = novoReg();
  const a = reg.criar({ origem: 'maia', nome: 'Pergunta: onde mais alaga?', expressao: 'chuva_prevista_6h >= limiar', fontes: ['INMET'], area: 'defesa_civil' });
  assert.equal(a.criada, true);
  assert.equal(a.regra.rascunho, true);
  assert.equal(a.regra.ativa, false);
  assert.equal(a.regra.expressao, 'chuva_prevista_6h >= limiar');
  assert.equal(reg.criar({ origem: 'maia', nome: 'Pergunta: onde mais alaga?', expressao: 'x', fontes: ['f'], area: 'defesa_civil' }).criada, false);
  assert.equal(reg.pausar(a.regra.id).ok, false);
  assert.equal(reg.excluir('alagamento').motivo, 'padrao');
  assert.equal(reg.excluir(a.regra.id).ok, true);
  assert.equal(reg.buscar(a.regra.id), null);
});

test('criar regra exige tipo conhecido', () => {
  const reg = novoReg();
  assert.equal(reg.criar({ nome: 'Sem tipo', tipo: 'inexistente', area: 'saude' }).motivo, 'tipo');
});

test('podeNaRegra: gestor geral tudo; setor só a pasta e sem excluir; cidadão nada', () => {
  const reg = novoReg();
  const saude = reg.buscar('lotação');
  const transito = reg.buscar('semáforo');
  const prefeito = { id: 'prefeito' };
  const setor = { id: 'setor', area: saude.area };
  const cidadao = { id: 'cidadao' };
  ['ver', 'criar', 'editar', 'pausar', 'restaurar', 'excluir'].forEach((a) => assert.equal(GC.podeNaRegra(a, transito, prefeito), true, a));
  assert.equal(GC.podeNaRegra('pausar', saude, setor), true);
  assert.equal(GC.podeNaRegra('editar', saude, setor), true);
  assert.equal(GC.podeNaRegra('criar', { area: saude.area }, setor), true);
  assert.equal(GC.podeNaRegra('excluir', saude, setor), false);
  assert.equal(GC.podeNaRegra('pausar', transito, setor), false);
  assert.equal(GC.podeNaRegra('ver', saude, cidadao), false);
  assert.equal(GC.podeNaRegra('inventada', saude, prefeito), false);
  assert.ok(GC.MATRIZ_PERMISSOES.some((l) => l[0] === 'Regras de alerta'));
});

test('auditoria conhece as ações de regra', () => {
  ['regra', 'regra_criada', 'regra_editada', 'regra_excluida', 'regra_restaurada'].forEach((a) => {
    assert.ok(GC.ACOES_AUDITORIA[a], a);
    assert.equal(GC.ACOES_AUDITORIA[a].grupo, 'configuracao');
  });
});

test('mudancasRegra descreve onde, gravidade e prazo em palavras', () => {
  const reg = novoReg();
  const antes = reg.buscar('bueiro');
  const bairro = GC.data.bairros[0];
  const depois = reg.salvar('bueiro', { escopo: { bairros: [bairro.id] }, gravidade: { base: 'alta', sobe: [] }, prazoMin: 120 }).regra;
  assert.deepEqual([...GC.mudancasRegra(antes, depois)], [
    `Onde: cidade inteira → ${bairro.nome}`,
    'Gravidade: a da ocorrência → alta',
    'Prazo: o da gravidade → 2 h',
  ]);
});

// ---- fase 2: editor ----

test('rascunho da Maia: ativar exige tipo e condição; depois dispara e a secretaria vem do tipo', () => {
  const reg = novoReg();
  const s = GC.criarStore(GC.data, { regras: reg });
  const a = reg.criar({ origem: 'maia', nome: 'Pergunta: energia caindo?', expressao: 'imoveis_sem_energia > 100', fontes: ['Concessionária'], area: 'saude' }).regra;
  assert.equal(reg.salvar(a.id, { rascunho: false }).motivo, 'tipo');
  const p = GC.condicoesDaExpressao(a.expressaoOriginal);
  assert.deepEqual(JSON.parse(JSON.stringify(p)), { condicoes: [{ metrica: 'imoveis_sem_energia', operador: '>', valor: 100 }], combinar: 'E' });
  const r = reg.salvar(a.id, { rascunho: false, tipo: 'queda de energia', condicoes: p.condicoes });
  assert.equal(r.ok, true);
  assert.equal(r.regra.rascunho, false);
  assert.equal(r.regra.ativa, true);
  assert.equal(r.regra.area, GC.areaDoTipo('queda de energia'));
  assert.equal(reg.salvar(a.id, { rascunho: true }).motivo, 'rascunho');
  // Mais nova que a padrão, mas as duas valem para a cidade inteira: vence a de menor ordem (a padrão).
  assert.equal(reg.paraOcorrencia(extra('queda de energia')).id, 'queda de energia');
  assert.equal(s.adicionar(extra('queda de energia')), true);
});

test('regra padrão não muda de tipo nem vira rascunho', () => {
  const reg = novoReg();
  const r = reg.salvar('buraco', { tipo: 'surto', rascunho: true, prazoMin: 60 });
  assert.equal(r.ok, true);
  assert.equal(r.regra.tipo, 'buraco');
  assert.equal(r.regra.rascunho, false);
});

test('condicoesDaExpressao: reconhece o catálogo, ignora o resto e lê OU', () => {
  const p = GC.condicoesDaExpressao('ocupacao_uti_pct > 90 OU via_bloqueada OU chuva_prevista_6h >= limiar_area');
  assert.equal(p.combinar, 'OU');
  assert.deepEqual(JSON.parse(JSON.stringify(p.condicoes)), [{ metrica: 'ocupacao_uti_pct', operador: '>', valor: 90 }, { metrica: 'via_bloqueada', operador: 'sim' }]);
  assert.equal(GC.condicoesDaExpressao('').condicoes.length, 0);
});

test('estimarRegra: padrão dá os disparos de 30 dias; limite mais alto e recorte de bairro dão menos', () => {
  const reg = novoReg();
  const padrao = reg.buscar('queda de energia');
  const est = GC.estimarRegra(padrao);
  assert.ok(Math.abs(est.total - GC.data.regras['queda de energia'].disparos30d) <= 1);
  assert.equal(est.base, GC.data.regras['queda de energia'].disparos30d);
  assert.ok(est.porBairro.every((b, i, l) => !i || l[i - 1].n >= b.n));
  const alto = GC.estimarRegra(Object.assign({}, padrao, { condicoes: [{ metrica: 'imoveis_sem_energia', operador: '>', valor: 800 }] }));
  assert.ok(alto.total < est.total);
  const baixo = GC.estimarRegra(Object.assign({}, padrao, { condicoes: [{ metrica: 'imoveis_sem_energia', operador: '>', valor: 50 }] }));
  assert.ok(baixo.total > est.total);
  const umSo = GC.estimarRegra(Object.assign({}, padrao, { escopo: { bairros: [est.porBairro[0].bairroId] } }));
  assert.ok(umSo.total <= est.total);
  assert.ok(umSo.porBairro.every((b) => b.bairroId === est.porBairro[0].bairroId));
  const novaMetrica = GC.estimarRegra(Object.assign({}, padrao, { condicoes: [{ metrica: 'fila_km', operador: '>', valor: 2 }] }));
  assert.equal(novaMetrica.notas.length, 1);
  assert.equal(GC.estimarRegra({ tipo: null }), null);
});

test('rotaDoPerfil: o setor abre #/regras', () => {
  const setor = { id: 'setor', area: 'saude' };
  assert.deepEqual({ ...GC.rotaDoPerfil({ tela: 'regras', id: null }, setor) }, { tela: 'regras', id: null });
});

test('salvar com campos iguais aos de antes não conta como mudança (o texto escrito à mão fica)', () => {
  const reg = novoReg();
  const r0 = reg.buscar('alagamento');
  const r = reg.salvar('alagamento', { condicoes: r0.condicoes, combinar: r0.combinar, escopo: r0.escopo, prazoMin: 60 });
  assert.equal(r.regra.palavras, GC.data.regras.alagamento.texto);
  assert.deepEqual([...r.mudancas], ['Prazo: o da gravidade → 1 h']);
  const igual = reg.salvar('alagamento', { prazoMin: 60 });
  assert.equal(igual.semMudanca, true);
  assert.equal(reg.buscar('alagamento').versao, 2);
});

// ---- fase 3: limites de atenção, escalonamento e silêncio ----

test('limites de atenção: o padrão é o de antes; mudar tira o caso repetido e as várias secretarias', () => {
  delete GC.regrasAlerta;
  assert.equal(JSON.stringify(GC.limitesAtencao()), JSON.stringify(GC.ATENCAO_PADRAO));
  assert.deepEqual(JSON.parse(JSON.stringify(GC.ATENCAO_PADRAO)), { recorrenteMin: 6, recorrenteGravidades: ['critica', 'alta'], conjunta: true, quasePct: 75, antecipar: true });
  const s = GC.criarStore(GC.data);
  const tipos = (o) => GC.motivosAtencao(o).map((m) => m.tipo);
  const repetida = s.ocorrencias().find((o) => tipos(o).includes('recorrente'));
  const conjunta = s.ocorrencias().find((o) => tipos(o).includes('conjunta'));
  assert.ok(repetida && conjunta, 'os dados têm caso repetido e conjunta');
  const reg = novoReg();
  GC.regrasAlerta = reg;
  try {
    assert.equal(reg.salvarAtencao({ recorrenteMin: 99, conjunta: false }).ok, true);
    assert.ok(!tipos(repetida).includes('recorrente'));
    assert.ok(!tipos(conjunta).includes('conjunta'));
    assert.equal(reg.salvarAtencao({ quasePct: 5 }).motivo, 'atencao');
    assert.equal(reg.salvarAtencao({ recorrenteGravidades: ['inventada'] }).motivo, 'atencao');
    reg.restaurarAtencao();
    assert.ok(tipos(repetida).includes('recorrente'));
  } finally { delete GC.regrasAlerta; }
});

test('escalonamento: sem equipe depois do tempo, entra em "Precisam de você"; propor cobrança libera o botão antes do prazo', () => {
  relogio = 1_700_000_000_000;
  const reg = novoReg();
  const s = GC.criarStore(GC.data, { regras: reg });
  const oc = extra('queda de energia');
  reg.salvar('queda de energia', { escalonamento: [{ aposMin: 30, acao: 'avisar_gabinete' }, { aposMin: 60, acao: 'propor_cobranca' }] });
  s.adicionar(oc);
  const o = s.buscar(oc.id);
  assert.equal(GC.motivosAtencao(o).some((m) => m.tipo === 'escalada'), false);
  relogio += 31 * 60000;
  assert.ok(GC.prazoRestanteMin(o) > 0, 'ainda no prazo');
  const m = GC.motivosAtencao(o).find((x) => x.tipo === 'escalada');
  assert.ok(m);
  assert.match(m.texto, /atenção do Gabinete/);
  assert.ok(!GC.acoesDisponiveis(o).includes('cobrar'));
  assert.ok(s.atencao().todas.some((x) => x.id === o.id));
  relogio += 30 * 60000;
  assert.ok(GC.cobrancaProposta(o));
  assert.ok(GC.acoesDisponiveis(o).includes('cobrar'));
  s.avancar(o.id); // equipe em campo: para de escalar
  assert.equal(GC.escalonamentoAlcancado(o).length, 0);
  relogio = 1_700_000_000_000;
});

test('silêncio: repetida perto de uma aberta é juntada; no mesmo bairro dentro do intervalo, silenciada', () => {
  relogio = 1_700_000_000_000;
  const reg = novoReg();
  const s = GC.criarStore(GC.data, { regras: reg });
  const oc = extra('queda de energia');
  reg.salvar('queda de energia', { silencio: { juntarRaioM: 500, intervaloMin: 60 } });
  const eventos = [];
  s.assinar((e) => eventos.push(e.tipo));
  s.adicionar(oc);
  const a = s.buscar(oc.id);
  const afetados = a.afetados;
  const perto = Object.assign({}, oc, { id: 'perto', lat: oc.lat + 0.001, afetados: 40 });
  assert.equal(s.adicionar(perto), true);
  assert.equal(s.buscar('perto'), undefined);
  assert.equal(a.repetidas, 1);
  assert.equal(a.afetados, afetados + 40);
  assert.match(a.linhaTempo[a.linhaTempo.length - 1].texto, /juntado aqui/);
  const longeMesmoBairro = Object.assign({}, oc, { id: 'longe', lat: oc.lat + 0.03 });
  assert.equal(s.adicionar(longeMesmoBairro), true);
  assert.equal(s.buscar('longe'), undefined);
  assert.match(a.linhaTempo[a.linhaTempo.length - 1].texto, /silenciado/);
  const r = s.regras().find((x) => x.id === 'queda de energia');
  assert.equal(r.juntadas, 1);
  assert.equal(r.silenciadas, 1);
  assert.deepEqual(eventos, ['nova', 'juntada', 'juntada']);
  relogio += 61 * 60000;
  assert.equal(s.adicionar(Object.assign({}, longeMesmoBairro, { id: 'depois' })), true);
  assert.ok(s.buscar('depois'));
  relogio = 1_700_000_000_000;
});

test('validação de escalonamento e silêncio; mudanças em palavras', () => {
  const reg = novoReg();
  assert.equal(reg.salvar('buraco', { escalonamento: [{ aposMin: 1, acao: 'avisar_gabinete' }] }).motivo, 'escalonamento');
  assert.equal(reg.salvar('buraco', { escalonamento: [{ aposMin: 60, acao: 'cobrar_sozinho' }] }).motivo, 'escalonamento');
  assert.equal(reg.salvar('buraco', { silencio: { intervaloMin: 2, juntarRaioM: null } }).motivo, 'silencio');
  assert.equal(reg.salvar('buraco', { silencio: { intervaloMin: null, juntarRaioM: 9000 } }).motivo, 'silencio');
  const r = reg.salvar('buraco', { escalonamento: [{ aposMin: 120, acao: 'propor_cobranca' }], silencio: { intervaloMin: 60, juntarRaioM: null } });
  assert.equal(r.ok, true);
  assert.deepEqual([...r.mudancas], [
    'Escalar: nunca → Se ficar 2 h sem equipe em campo: propor cobrar a secretaria',
    'Silêncio: sem silêncio → não dispara de novo no mesmo bairro por 1 h',
  ]);
});

test('podeNaRegra: limites de atenção só para o gestor geral', () => {
  assert.equal(GC.podeNaRegra('limites', { area: '*' }, { id: 'prefeito' }), true);
  assert.equal(GC.podeNaRegra('limites', { area: 'saude' }, { id: 'setor', area: 'saude' }), false);
  assert.ok(GC.ACOES_AUDITORIA.regra_limites);
});

// ---- fase 4: regras que disparam sozinhas ----

test('fonteDaRegra: só quando todas as condições são medidas pela mesma fonte', () => {
  assert.equal(GC.fonteDaRegra({ condicoes: [{ metrica: 'ocupacao_uti_pct', operador: '>', valor: 90 }] }), 'unidade_saude');
  assert.equal(GC.fonteDaRegra({ condicoes: [{ metrica: 'ocupacao_uti_pct', operador: '>', valor: 90 }, { metrica: 'horas_ate_limiar', operador: '<=', valor: 6 }] }), null);
  assert.equal(GC.fonteDaRegra({ condicoes: [{ metrica: 'chuva_mm_h', operador: '>', valor: 30 }] }), null);
  assert.equal(GC.fonteDaRegra({ condicoes: [] }), null);
});

test('alvosQuePassam lê a mesma fonte das telas (leitos e áreas de risco) e respeita o recorte', () => {
  const uti = { condicoes: [{ metrica: 'ocupacao_uti_pct', operador: '>', valor: 90 }], combinar: 'E', escopo: { bairros: [] } };
  const esperado = GC.leitos.resumo().unidades.filter((u) => u.utiPct > 90).map((u) => u.id);
  assert.ok(esperado.length >= 1, 'os dados têm UTI acima de 90%');
  assert.deepEqual(GC.alvosQuePassam(uti).map((a) => a.id), esperado);
  assert.equal(GC.alvosQuePassam(Object.assign({}, uti, { condicoes: [{ metrica: 'ocupacao_uti_pct', operador: '>', valor: 99 }] })).length, 0);
  const outro = GC.data.bairros.find((b) => !GC.leitos.resumo().unidades.some((u) => u.bairroId === b.id && u.utiPct > 90));
  assert.equal(GC.alvosQuePassam(Object.assign({}, uti, { escopo: { bairros: [outro.id] } })).length, 0);
  const chuva = { condicoes: [{ metrica: 'horas_ate_limiar', operador: '<=', valor: 6 }], combinar: 'E', escopo: { bairros: [] } };
  const areas = GC.risco.resumo([]).areas.filter((a) => a.horasAte !== null && a.horasAte <= 6).map((a) => a.id);
  assert.deepEqual(GC.alvosQuePassam(chuva).map((a) => a.id), areas);
  const rota = { condicoes: [{ metrica: 'rota_atrasada', operador: 'sim' }], combinar: 'E', escopo: { bairros: [] } };
  assert.deepEqual(GC.alvosQuePassam(rota).map((a) => a.id), GC.coleta.resumo().rotas.filter((r) => r.status === 'atrasada').map((r) => r.id));
});

test('medir: padrão desligado (painel igual); ligar exige fonte única', () => {
  const reg = novoReg();
  assert.ok(reg.efetivas().every((r) => r.medir === false));
  const s = GC.criarStore(GC.data, { regras: reg });
  assert.equal(s.avaliarRegras().length, 0);
  assert.equal(reg.salvar('alagamento', { medir: true }).motivo, 'medir');
  const r = reg.salvar('lotação', { medir: true });
  assert.equal(r.ok, true);
  assert.deepEqual([...r.mudancas], ['Dispara: pela integração da secretaria → sozinha, pelos dados']);
});

test('regra medida cria alerta pelo adicionar, com a gravidade e a regra dela; não repete nem duplica o bairro', () => {
  relogio = 1_700_000_000_000;
  const reg = novoReg();
  const s = GC.criarStore(GC.data, { regras: reg });
  // Regra nova de UTI medida, crítica, prazo de 1 h.
  const rg = reg.criar({ nome: 'UTI cheia', tipo: 'lotação', condicoes: [{ metrica: 'ocupacao_uti_pct', operador: '>=', valor: 70 }], medir: true, gravidade: { base: 'critica', sobe: [] }, prazoMin: 60 }).regra;
  const passam = GC.alvosQuePassam(rg);
  const ocupados = new Set(s.ocorrencias().filter((o) => o.tipo === 'lotação').map((o) => o.bairroId));
  const ids = new Set(passam.filter((a) => !ocupados.has(a.bairroId) && !(a.ocorrenciaId && s.buscar(a.ocorrenciaId))).map((a) => a.id));
  const criadas = s.avaliarRegras();
  assert.ok(criadas.length >= 1, 'há UTI acima de 70% num bairro sem alerta de lotação aberto');
  assert.equal(criadas.length, ids.size);
  criadas.forEach((o) => {
    assert.equal(o.regraId, rg.id);
    assert.equal(o.severidade, 'critica');
    assert.equal(o.prazoMin, 60);
    assert.equal(o.area, 'saude');
    assert.ok(!ocupados.has(o.bairroId));
    const d = GC.detalharOcorrencia(o);
    assert.match(d.evidencias[0], /^Medido em leitos das unidades de saúde/);
    assert.ok(d.evidencias.some((e) => /UTI: \d/.test(e)));
  });
  assert.equal(s.avaliarRegras().length, 0, 'não repete enquanto aberta');
  // Resolvida: só volta depois do rearme.
  const o = criadas[0];
  s.avancar(o.id); s.avancar(o.id);
  assert.equal(s.avaliarRegras().length, 0);
  relogio += 7 * 60 * 60000;
  assert.equal(s.avaliarRegras().length, 1);
  // Pausada não mede.
  reg.pausar(rg.id, null);
  relogio += 7 * 60 * 60000;
  s.todas().filter((x) => x.regraId === rg.id && x.status !== 'resolvida').forEach((x) => { s.avancar(x.id); s.avancar(x.id); });
  relogio += 7 * 60 * 60000;
  assert.equal(s.avaliarRegras().length, 0);
  relogio = 1_700_000_000_000;
});

test('fontes: regra criada herda as do tipo; alerta medido mostra a fonte dos dados lidos', () => {
  const reg = novoReg();
  const r = reg.criar({ nome: 'UTI', tipo: 'lotação', condicoes: [{ metrica: 'ocupacao_uti_pct', operador: '>', valor: 90 }], medir: true }).regra;
  assert.deepEqual([...r.fontes], [...GC.data.regras['lotação'].fontes]);
  assert.deepEqual([...reg.retrato(r).fontes], ['Leitos das unidades de saúde']);
});

test('Maia: pergunta com dado medido vira regra ativa e medida; sem dado, fica rascunho', () => {
  const reg = novoReg();
  const ativa = reg.criar({ origem: 'maia', nome: 'Pergunta: UTI lotando?', expressao: 'ocupacao_uti > 90% OU ocupacao_leitos > 85%', fontes: ['Central de leitos'], area: 'saude' }).regra;
  assert.equal(ativa.origem, 'maia');
  assert.equal(ativa.rascunho, false);
  assert.equal(ativa.ativa, true);
  assert.equal(ativa.medir, true);
  assert.equal(ativa.tipo, 'lotação');
  assert.equal(GC.fonteDaRegra(ativa), 'unidade_saude');
  assert.equal(ativa.expressaoOriginal, 'ocupacao_uti > 90% OU ocupacao_leitos > 85%');
  assert.equal(reg.avaliarMedidas().filter((x) => x.regra.id === ativa.id).length, GC.alvosQuePassam(ativa).length);
  const rascunho = reg.criar({ origem: 'maia', nome: 'Pergunta: violência?', expressao: 'casos_violencia_mulher_crianca_mes > mes_anterior × 1,1', fontes: ['f'], area: 'seguranca' }).regra;
  assert.equal(rascunho.rascunho, true);
  assert.equal(rascunho.ativa, false);
  // Todo modelo aponta para um tipo que existe e mede pela mesma fonte.
  Object.entries(GC.MODELOS_ALERTA_MAIA).forEach(([expr, m]) => {
    assert.ok(GC.data.regras[m.tipo], expr);
    assert.ok(GC.fonteDaRegra(m), expr);
  });
  // E toda expressão modelada existe de fato num tema da Maia.
  const fs = require('fs');
  const temas = fs.readdirSync('js/ia').map((f) => fs.readFileSync(`js/ia/${f}`, 'utf8')).join('\n');
  Object.keys(GC.MODELOS_ALERTA_MAIA).forEach((expr) => assert.ok(temas.includes(`alerta: '${expr}'`), expr));
});
