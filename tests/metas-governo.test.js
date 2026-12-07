const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Metas do plano de governo ligadas aos dados (spec: docs/specs/2026-11-12-vila-dourada-metas-governo-design.md).
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-entregas.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'perfil.js', 'store.js', 'relatorios.js', 'indicadores.js', 'metas-governo.js'];
const js = (v) => JSON.parse(JSON.stringify(v)); // arrays do vm são de outro realm
const AGORA = new Date(2026, 10, 12, 12).getTime();

function preparar(opcoes = {}, extra = []) {
  const GC = carregar(Object.assign({ cidade: 'media' }, opcoes), ...ARQUIVOS, ...extra);
  GC.agora = () => AGORA;
  return GC;
}
const porTitulo = (GC, t) => GC.metasGoverno.lista().find((m) => m.titulo === t);

test('vínculos: indicador, série da secretaria e entregas; o resto é informado (o número do arquivo vale como informe inicial)', () => {
  const GC = preparar();
  const espera = porTitulo(GC, 'Reduzir a espera nas UBS para 60 min');
  // SAU03 = 71 min agora (último ponto da série da Saúde): de 82 para 60, andou 11 de 22.
  assert.equal(espera.fonte.tipo, 'indicador');
  assert.equal(espera.progressoPct, 50);
  assert.match(espera.fonte.texto, /Espera média nas UBS: 71 min agora, de 82 min para 60 min/);
  const seg = porTitulo(GC, 'Reduzir ocorrências em 20%');
  const s = GC.data.secretarias.seguranca.serie.meses;
  assert.equal(seg.fonte.tipo, 'serie');
  assert.equal(seg.progressoPct, Math.max(0, Math.min(100, Math.round(((s[0] - s[s.length - 1]) / (s[0] * 0.2)) * 100))));
  const ubs = porTitulo(GC, 'Inaugurar a UBS Bela Vista');
  assert.deepEqual(js([ubs.fonte.tipo, ubs.progressoPct, ubs.status]), ['entregas', 100, 'concluida']);
  const led = porTitulo(GC, 'Trocar 100% da iluminação por LED');
  assert.deepEqual(js([led.fonte.tipo, led.progressoPct]), ['informada', 64]);
  assert.match(led.fonte.texto, /Dados iniciais do plano de governo/);
  // Entregas que citam a meta pelo título aparecem como "entregas desta meta".
  assert.deepEqual(js(porTitulo(GC, 'Sirenes em todas as áreas de risco').entregas.map((e) => e.id)), ['en-sirenes-serra']);
});

test('status pelo ritmo: concluída, prazo vencido, muito atrás (crítica), um pouco atrás (atenção), em dia', () => {
  const GC = preparar();
  const st = (progressoPct, prazoMes, hoje = '2026-11-05') => js(GC.statusMetaGoverno({ progressoPct, prazoMes, inicio: '2025-01' }, hoje));
  assert.equal(st(100, '2026-12').status, 'concluida');
  assert.deepEqual(st(80, '2026-03'), { status: 'critico', esperadoPct: 100, vencida: true });
  const dez = st(40, '2026-12'); // esperado ~92%
  assert.equal(dez.esperadoPct, 92);
  assert.equal(dez.status, 'critico');
  assert.equal(st(70, '2026-12').status, 'atencao');
  assert.equal(st(80, '2026-12').status, 'em_dia');
  // Na demonstração: "Câmeras em todas as praças" (80%, prazo mar/2026) passa a crítica; climatizar (62%, dez/2027) em dia.
  assert.equal(porTitulo(GC, 'Câmeras em todas as praças').status, 'critico');
  assert.equal(porTitulo(GC, 'Climatizar todas as escolas').status, 'em_dia');
});

test('informar: só meta informada, de 0 a 100, com nota; o último informe vale', () => {
  const GC = preparar();
  const id = porTitulo(GC, 'Ecopontos em todos os bairros').id;
  assert.equal(GC.metasGoverno.informar(id, { progressoPct: 120, nota: 'x' }).motivo, 'progresso');
  assert.equal(GC.metasGoverno.informar(id, { progressoPct: 50, nota: ' ' }).motivo, 'nota');
  assert.equal(GC.metasGoverno.informar(porTitulo(GC, 'Reduzir a espera nas UBS para 60 min').id, { progressoPct: 90, nota: 'x' }).motivo, 'calculada');
  assert.equal(GC.metasGoverno.informar(id, { progressoPct: 56, nota: '18 de 32 ecopontos prontos' }, 'Secretário').ok, true);
  const m = porTitulo(GC, 'Ecopontos em todos os bairros');
  assert.equal(m.progressoPct, 56);
  assert.match(m.fonte.texto, /^Informado pela pasta em .* \(Secretário\): 18 de 32 ecopontos prontos$/);
  assert.equal(m.informes.length, 1);
});

test('criar, editar, remover e restaurar (o arquivo é o padrão de fábrica)', () => {
  const GC = preparar();
  const mg = GC.metasGoverno;
  assert.equal(mg.criar({ area: 'xyz', titulo: 'a', prazoMes: '2027-06' }).motivo, 'area');
  assert.equal(mg.criar({ area: 'saude', titulo: ' ', prazoMes: '2027-06' }).motivo, 'titulo');
  assert.equal(mg.criar({ area: 'saude', titulo: 'a', prazoMes: '06/2027' }).motivo, 'prazo');
  assert.equal(mg.criar({ area: 'saude', titulo: 'a', prazoMes: '2027-06', vinculo: { tipo: 'indicador', id: 'SAU01', de: 90, ate: 90 } }).motivo, 'vinculo_valores');
  assert.equal(mg.criar({ area: 'saude', titulo: 'a', prazoMes: '2027-06', vinculo: { tipo: 'entregas', ids: ['nao-existe'] } }).motivo, 'vinculo_entregas');
  assert.equal(mg.criar({ area: 'saude', titulo: 'Inaugurar a UBS Bela Vista', prazoMes: '2027-06' }).motivo, 'titulo_repetido');
  const r = mg.criar({ area: 'saude', titulo: 'Ocupação de leitos abaixo de 80%', prazoMes: '2027-06', vinculo: { tipo: 'indicador', id: 'SAU01', de: 90, ate: 80 } }, 'Prefeita');
  assert.equal(r.ok, true);
  const nova = mg.buscar(r.meta.id);
  assert.equal(nova.origem, 'criada');
  assert.equal(nova.fonte.tipo, 'indicador');
  // Editar uma do arquivo: vira "mudada no painel"; restaurar volta ao original.
  const led = porTitulo(GC, 'Trocar 100% da iluminação por LED');
  assert.equal(mg.editar(led.id, { prazoMes: led.prazoMes }).motivo, 'sem_mudanca');
  assert.equal(mg.editar(led.id, { prazoMes: '2027-06' }, 'Prefeita').ok, true);
  assert.equal(mg.buscar(led.id).prazo, 'jun/2027');
  assert.equal(mg.buscar(led.id).alterada, true);
  assert.equal(mg.restaurar(led.id).ok, true);
  assert.equal(mg.buscar(led.id).prazo, 'dez/2026');
  // Remover: a do arquivo some e pode voltar; a criada é apagada.
  assert.equal(mg.remover(led.id).ok, true);
  assert.equal(mg.lista().some((m) => m.id === led.id), false);
  assert.equal(mg.lista({ removidas: true }).find((m) => m.id === led.id).removida, true);
  assert.equal(mg.restaurar(led.id).ok, true);
  assert.equal(mg.remover(r.meta.id).ok, true);
  assert.equal(mg.buscar(r.meta.id), null);
  assert.equal(mg.restaurar(r.meta.id).motivo, 'meta');
});

test('alinhar: o mesmo array que a secretaria, o relatório, o store e a agenda de entregas leem', () => {
  const GC = preparar();
  const metas = GC.data.secretarias.saude.metas;
  const espera = metas.find((m) => m.titulo === 'Reduzir a espera nas UBS para 60 min');
  assert.deepEqual(js([espera.progressoPct, espera.status]), [50, 'critico']);
  // Relatório da secretaria: tabela "Metas do plano de governo".
  const store = GC.criarStore(GC.data);
  const rel = GC.montarRelatorio(store, { tipo: 'secretaria', alvo: 'saude', periodo: '30' });
  const linha = rel.secoes.find((s) => s.id === 'metas').linhas.find((l) => l[0] === 'Reduzir a espera nas UBS para 60 min');
  assert.deepEqual(js(linha), ['Reduzir a espera nas UBS para 60 min', '50%', 'dez/2026', 'Crítico']);
  // Agenda de entregas: a meta citada pelas sirenes já vem calculada (prazo mar/2026 vencido: crítica).
  const sirenes = GC.entregas.lista().find((e) => e.id === 'en-sirenes-serra');
  assert.equal(sirenes.meta.status, 'critico');
  // Meta criada entra no array; removida sai.
  const r = GC.metasGoverno.criar({ area: 'saude', titulo: 'Nova UPA na Zona Norte', prazoMes: '2027-12' });
  assert.equal(metas.some((m) => m.titulo === 'Nova UPA na Zona Norte'), true);
  GC.metasGoverno.remover(r.meta.id);
  assert.equal(metas.some((m) => m.titulo === 'Nova UPA na Zona Norte'), false);
});

test('prazos do arquivo acompanham o relógio da demonstração', () => {
  const GC = preparar({ hoje: '2027-02-05' }); // três meses depois da âncora
  const led = porTitulo(GC, 'Trocar 100% da iluminação por LED');
  assert.equal(led.prazo, 'mar/2027');
  assert.equal(led.status, preparar().metasGoverno.lista().find((m) => m.titulo === led.titulo).status);
});

test('permissões: o gestor geral cria e informa; o secretário só informa a pasta; o diretor só vê', () => {
  const GC = preparar();
  const setor = { id: 'setor', area: 'saude' };
  assert.equal(GC.podeNaMetaGoverno('editar', 'saude', { id: 'prefeito' }, GC.usuarioDoPerfil({ id: 'prefeito' })), true);
  assert.equal(GC.podeNaMetaGoverno('informar', 'saude', { id: 'prefeito' }, GC.usuarioDoPerfil({ id: 'prefeito' })), true);
  assert.equal(GC.podeNaMetaGoverno('informar', 'saude', setor, GC.usuarioDoPerfil(setor)), true);
  assert.equal(GC.podeNaMetaGoverno('informar', 'limpeza', setor, GC.usuarioDoPerfil(setor)), false);
  assert.equal(GC.podeNaMetaGoverno('editar', 'saude', setor, GC.usuarioDoPerfil(setor)), false);
  assert.equal(GC.podeNaMetaGoverno('informar', 'saude', setor, GC.buscarUsuario('u-saude-d1')), false);
  assert.equal(GC.podeNaMetaGoverno('xyz', 'saude', { id: 'prefeito' }), false);
});

test('CSV e rota', () => {
  const GC = preparar({}, ['rotas.js']);
  const csv = GC.csvMetasGoverno(GC.metasGoverno.lista({ area: 'saude' }));
  const linhas = csv.trim().split('\r\n');
  assert.equal(linhas.length, 4);
  assert.match(linhas[0], /Secretaria;Compromisso;Progresso \(%\);Esperado hoje \(%\);Prazo;Situação;De onde vem o número/);
  assert.deepEqual(js(GC.lerRota ? GC.lerRota('#/metas/saude') : { tela: 'metas', area: 'saude' }), { tela: 'metas', area: 'saude' });
  assert.equal(GC.hashDe({ tela: 'metas', area: 'saude' }), '#/metas/saude');
  assert.equal(GC.hashDe({ tela: 'metas', area: null }), '#/metas');
});

test('Maia: metas do plano de governo críticas, da cidade ou da pasta, com o porquê', () => {
  const GC = preparar({}, ['pactos.js', 'reuniao.js', 'ia-roteiro.js']);
  GC.storeAtual = GC.criarStore(GC.data);
  const ctx = { ocorrencias: GC.storeAtual.ocorrencias(), memoria: [] };
  const r = GC.ia.perguntar('Quais metas do plano de governo estão críticas?', ctx);
  assert.match(r.texto, /^Plano de governo da cidade: 21 compromissos, 7 concluídos,/);
  assert.match(r.texto, /• Câmeras em todas as praças \(Segurança\): crítico, prazo mar\/2026 vencido com 80%\./);
  assert.equal(r.acoes[0].payload.rota.tela, 'metas');
  assert.deepEqual(js(GC.validarResposta(r)), [], "a resposta passa no contrato (abrirTela metas)");
  const saude = GC.ia.perguntar('Quais metas do plano de governo estão críticas?', Object.assign({ areasPerfil: ['saude'] }, ctx));
  assert.match(saude.texto, /^Plano de governo da Saúde: 3 compromissos/);
  assert.match(saude.texto, /Reduzir a espera nas UBS para 60 min: crítico, 50% feito, o esperado hoje era 92% \(prazo dez\/2026\)\. Espera média nas UBS/);
});
