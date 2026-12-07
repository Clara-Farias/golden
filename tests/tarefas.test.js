const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Tarefas (js/tarefas.js): passar para uma secretaria, ligada a uma temporada, a um alerta, a um gabinete (que
// continua com a lista dele) ou a nada; quem pode o quê (GC.podeNaTarefa), o que cada um vê, a caixa do secretário,
// a rota, a auditoria e as peças de tela (js/tarefas-ui.js, js/tela-tarefas.js).
const ARQUIVOS = ['icones.js', 'data.js', 'contrato.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'data-usuarios.js', 'perfil.js', 'auditoria.js', 'store.js', 'caixa-entrada.js', 'tarefas.js'];
const MIN = 60000;
const DIA = 1440 * MIN;
const AGORA = new Date(2026, 10, 12, 12).getTime(); // 12/11/2026
const DIRETOR = 'u-saude-d1';
const js = (v) => JSON.parse(JSON.stringify(v)); // objetos do vm são de outro realm

function preparar(extra = []) {
  const GC = carregar({ cidade: 'media' }, ...ARQUIVOS, ...extra);
  const relogio = { t: AGORA };
  GC.agora = () => relogio.t;
  GC.tarefas = GC.criarTarefas({ agora: () => relogio.t });
  return { GC, relogio };
}
const nova = (extra = {}) => Object.assign({ texto: 'Limpar os bueiros da Rua das Flores', area: 'saude', responsavelId: null, prazoEm: AGORA + 3 * DIA, contexto: { tipo: 'avulsa' } }, extra);
const PREFEITA = { id: 'u-prefeita', nome: 'Helena Prado' };

test('passar: tarefa avulsa, de temporada e de alerta; os motivos de recusa', () => {
  const { GC } = preparar();
  const a = GC.tarefas.passar(nova(), PREFEITA);
  assert.ok(a.ok, a.motivo);
  assert.equal(a.tarefa.status, 'a_fazer');
  assert.equal(a.tarefa.contexto.tipo, 'avulsa');
  assert.equal(a.tarefa.criadaPor.nome, 'Helena Prado');
  const t = GC.tarefas.passar(nova({ contexto: { tipo: 'temporada', id: 'dengue', nome: 'Dengue e arboviroses' } }), PREFEITA);
  assert.ok(t.ok);
  const o = GC.data.ocorrencias[0];
  assert.ok(GC.tarefas.passar(nova({ area: o.area, contexto: { tipo: 'alerta', id: o.id, nome: o.titulo } }), PREFEITA).ok);
  assert.equal(GC.tarefas.doContexto('temporada', 'dengue').length, 1);
  assert.equal(GC.tarefas.doContexto('alerta', o.id).length, 1);

  assert.equal(GC.tarefas.passar(nova({ texto: ' ' })).motivo, 'texto');
  assert.equal(GC.tarefas.passar(nova({ area: 'nada' })).motivo, 'area');
  assert.equal(GC.tarefas.passar(nova({ responsavelId: 'u-educacao-d1' })).motivo, 'responsavel', 'diretor de outra pasta');
  assert.equal(GC.tarefas.passar(nova({ prazoEm: AGORA + 5 * MIN })).motivo, 'prazo');
  assert.equal(GC.tarefas.passar(nova({ prazoEm: AGORA + 500 * DIA })).motivo, 'prazo');
  assert.equal(GC.tarefas.passar(nova({ contexto: { tipo: 'temporada' } })).motivo, 'contexto', 'temporada sem id');
  assert.equal(GC.tarefas.passar(nova({ contexto: { tipo: 'gabinete', id: 'g1' } })).motivo, 'contexto', 'gabinete vai para a lista do gabinete');
});

test('fazer: começar, cobrar, responder, mudar o prazo, concluir com evidência e cancelar', () => {
  const { GC, relogio } = preparar();
  const { tarefa } = GC.tarefas.passar(nova({ responsavelId: DIRETOR }), PREFEITA);
  const id = tarefa.id;
  assert.ok(GC.tarefas.iniciar(id, { nome: 'Diretor' }).ok);
  assert.equal(GC.tarefas.iniciar(id).motivo, 'estado', 'já começou');
  assert.ok(GC.tarefas.cobrar(id, PREFEITA).ok);
  assert.equal(GC.tarefas.cobrar(id, PREFEITA).motivo, 'estado', 'espera a resposta');
  assert.equal(GC.tarefas.responder(id, '').motivo, 'resposta');
  assert.ok(GC.tarefas.responder(id, 'Equipe na rua; termina sexta').ok);
  assert.equal(GC.tarefas.buscar(id).respostaPendente, false);
  assert.ok(GC.tarefas.remarcar(id, AGORA + 10 * DIA, 'Material atrasou').ok);
  assert.equal(GC.tarefas.buscar(id).prazoEm, AGORA + 10 * DIA);
  relogio.t = AGORA + 11 * DIA;
  assert.ok(GC.tarefaAtrasada(GC.tarefas.buscar(id), relogio.t));
  assert.match(GC.prazoTarefaTexto(GC.tarefas.buscar(id), relogio.t), /atrasada há/);
  assert.equal(GC.tarefas.concluir(id, '').motivo, 'evidencia');
  assert.ok(GC.tarefas.concluir(id, '42 bueiros limpos').ok);
  const feita = GC.tarefas.buscar(id);
  assert.equal(feita.status, 'feita');
  assert.ok(!GC.tarefaAtrasada(feita, relogio.t));
  assert.equal(GC.tarefas.cancelar(id, 'x').motivo, 'estado', 'feita não se cancela');
  assert.ok(feita.historico.length >= 6, 'cada passo fica no histórico');

  const outra = GC.tarefas.passar(nova({ prazoEm: relogio.t + 3 * DIA }), PREFEITA).tarefa;
  assert.equal(GC.tarefas.cancelar(outra.id, '').motivo, 'motivo');
  assert.ok(GC.tarefas.cancelar(outra.id, 'Resolvido de outro jeito').ok);
});

test('permissões: o prefeito passa e cobra; o secretário passa na pasta e faz; o diretor só faz as dele', () => {
  const { GC } = preparar();
  const prefeito = { id: 'prefeito' };
  const setor = { id: 'setor', area: 'saude' };
  const secretario = GC.usuarioDoPerfil(setor);
  const diretor = GC.buscarUsuario(DIRETOR);
  const prefeita = GC.usuarioDoPerfil(prefeito);
  const daSecretaria = Object.assign({ origem: 'registro', responsavelId: null, criadaPor: { id: prefeita.id } }, nova());
  const doDiretor = Object.assign({}, daSecretaria, { responsavelId: DIRETOR, criadaPor: { id: secretario.id } });

  assert.equal(GC.podeNaTarefa('passar', { area: 'educacao' }, prefeito, prefeita), true);
  assert.equal(GC.podeNaTarefa('passar', { area: 'saude' }, setor, secretario), true);
  assert.equal(GC.podeNaTarefa('passar', { area: 'educacao' }, setor, secretario), false, 'outra pasta é pedido de ajuda');
  assert.equal(GC.podeNaTarefa('passar', { area: 'saude' }, setor, diretor), false);

  assert.equal(GC.podeNaTarefa('concluir', daSecretaria, prefeito, prefeita), false, 'quem faz é a secretaria');
  assert.equal(GC.podeNaTarefa('concluir', daSecretaria, setor, secretario), true);
  assert.equal(GC.podeNaTarefa('concluir', daSecretaria, setor, diretor), false, 'não foi passada a ele');
  assert.equal(GC.podeNaTarefa('concluir', doDiretor, setor, diretor), true);
  assert.equal(GC.podeNaTarefa('responder', doDiretor, setor, diretor), true);

  assert.equal(GC.podeNaTarefa('cobrar', daSecretaria, prefeito, prefeita), true);
  assert.equal(GC.podeNaTarefa('cobrar', daSecretaria, setor, secretario), false, 'o secretário não cobra a si mesmo');
  assert.equal(GC.podeNaTarefa('cobrar', doDiretor, setor, secretario), true, 'cobra o diretor');
  assert.equal(GC.podeNaTarefa('cobrar', doDiretor, setor, diretor), false);

  assert.equal(GC.podeNaTarefa('cancelar', daSecretaria, prefeito, prefeita), true);
  assert.equal(GC.podeNaTarefa('cancelar', daSecretaria, setor, secretario), false, 'não cancela o que o prefeito passou');
  assert.equal(GC.podeNaTarefa('remarcar', doDiretor, setor, secretario), true, 'remarca o que ele passou');
  assert.equal(GC.podeNaTarefa('concluir', Object.assign({}, daSecretaria, { origem: 'gabinete' }), setor, secretario), false, 'a do gabinete é feita na sala');
});

test('o que cada um vê: a cidade tudo, a pasta a dela, o diretor as dele', () => {
  const { GC } = preparar();
  const secretario = GC.usuarioDoPerfil({ id: 'setor', area: 'saude' });
  GC.tarefas.passar(nova(), PREFEITA);
  GC.tarefas.passar(nova({ responsavelId: DIRETOR }), { id: secretario.id, nome: secretario.nome });
  GC.tarefas.passar(nova({ area: 'educacao' }), PREFEITA);
  const lista = GC.tarefas.lista();
  assert.equal(GC.tarefasVisiveis(lista, { id: 'prefeito' }, null).length, 3);
  assert.equal(GC.tarefasVisiveis(lista, { id: 'setor', area: 'saude' }, secretario).length, 2);
  assert.equal(GC.tarefasVisiveis(lista, { id: 'setor', area: 'saude' }, GC.buscarUsuario(DIRETOR)).length, 1);
  assert.equal(GC.tarefasVisiveis(lista, { id: 'cidadao' }, null).length, 0);
});

test('lista unificada: as tarefas do gabinete entram no mesmo formato, feitas na sala', () => {
  const { GC } = preparar();
  GC.tarefas.passar(nova(), PREFEITA);
  const gabinetes = {
    todos: () => [
      { id: 'g1', titulo: 'Alagamento no Centro', abertoEm: AGORA - 2 * 60 * MIN, encerradoEm: null, tarefas: [
        { id: 't1', area: 'defesa_civil', texto: 'Vistoriar a encosta', prazoMin: 60, status: 'em_andamento', criadaEm: AGORA - 2 * 60 * MIN, cobrancas: 1, respostaPendente: true },
        { id: 't2', area: 'limpeza', texto: 'Desobstruir bueiros', prazoMin: 90, status: 'concluida', criadaEm: AGORA - 2 * 60 * MIN, concluidaEm: AGORA - 10 * MIN },
      ] },
      { id: 'g2', titulo: 'Já encerrado', abertoEm: AGORA - DIA, encerradoEm: AGORA - 60 * MIN, tarefas: [{ id: 't1', area: 'saude', texto: 'Plantão', prazoMin: 120, status: 'a_fazer', criadaEm: AGORA - DIA }] },
    ],
  };
  const u = GC.tarefasUnificadas({ tarefas: GC.tarefas, gabinetes });
  assert.equal(u.length, 4);
  const g = u.find((t) => t.id === 'g1:t1');
  assert.equal(g.origem, 'gabinete');
  assert.equal(g.status, 'fazendo');
  assert.equal(g.contexto.tipo, 'gabinete');
  assert.equal(g.prazoEm, AGORA - 60 * MIN);
  assert.ok(GC.tarefaAtrasada(g, AGORA));
  assert.equal(u.find((t) => t.id === 'g1:t2').status, 'feita');
  assert.equal(u.find((t) => t.id === 'g2:t1').status, 'cancelada', 'gabinete encerrado não cobra mais');
});

test('caixa do secretário: tarefa cobrada, atrasada e vencendo em 24 h; o diretor vê só as dele', () => {
  const { GC, relogio } = preparar();
  const secretario = GC.usuarioDoPerfil({ id: 'setor', area: 'saude' });
  const cobrada = GC.tarefas.passar(nova({ texto: 'Cobrada' }), PREFEITA).tarefa;
  GC.tarefas.cobrar(cobrada.id, PREFEITA);
  GC.tarefas.passar(nova({ texto: 'Vence amanhã', prazoEm: AGORA + 20 * 60 * MIN }), PREFEITA);
  GC.tarefas.passar(nova({ texto: 'Longe', prazoEm: AGORA + 9 * DIA }), PREFEITA);
  GC.tarefas.passar(nova({ texto: 'Do diretor', prazoEm: AGORA + 60 * MIN, responsavelId: DIRETOR }), { id: secretario.id });
  GC.tarefas.passar(nova({ texto: 'Atrasada', prazoEm: AGORA + 60 * MIN }), PREFEITA);
  relogio.t = AGORA + 2 * 60 * MIN;
  const caixa = (u) => GC.caixaDeEntrada({ tarefas: GC.tarefas.lista(), area: 'saude', usuario: u, agora: relogio.t });
  const doSecretario = caixa(secretario).itens.filter((i) => i.tarefaId);
  assert.deepEqual(js(doSecretario.map((i) => [i.tipo, i.titulo])), [['tarefa_cobrada', 'Cobrada'], ['tarefa_atrasada', 'Atrasada'], ['tarefa_vence', 'Vence amanhã']]);
  const doDiretor = caixa(GC.buscarUsuario(DIRETOR)).itens.filter((i) => i.tarefaId);
  assert.deepEqual(js(doDiretor.map((i) => i.titulo)), ['Do diretor']);
  assert.ok(GC.TIPOS_CAIXA.tarefa_cobrada && GC.TIPOS_CAIXA.tarefa_atrasada && GC.TIPOS_CAIXA.tarefa_vence);
});

test('armazenamento: relê antes de mudar (outra aba) e volta vazio quando a chave some', () => {
  const { GC } = preparar();
  const disco = {};
  const arm = { ler: (k) => (disco[k] ? JSON.parse(disco[k]) : null), gravar: (k, v) => { if (v == null) delete disco[k]; else disco[k] = JSON.stringify(v); } };
  const a = GC.criarTarefas({ armazenamento: arm, agora: () => AGORA });
  const b = GC.criarTarefas({ armazenamento: arm, agora: () => AGORA });
  const t = a.passar(nova(), PREFEITA).tarefa;
  assert.ok(b.iniciar(t.id).ok, 'a outra aba acha a tarefa');
  b.recarregar();
  a.recarregar();
  assert.equal(a.buscar(t.id).status, 'fazendo');
  delete disco['gc.tarefas'];
  a.recarregar();
  assert.equal(a.lista().length, 0);
});

test('rota, permissões do catálogo, auditoria e matriz', () => {
  const R = carregar({}, 'rotas.js');
  assert.deepEqual({ ...R.lerRota('#/demandas') }, { tela: 'tarefas', id: null });
  assert.deepEqual({ ...R.lerRota('#/tarefas') }, { tela: 'tarefas', id: null }, 'o endereço antigo continua valendo');
  assert.deepEqual({ ...R.lerRota('#/demandas/tf-3') }, { tela: 'tarefas', id: 'tf-3' });
  assert.equal(R.hashDe({ tela: 'tarefas', id: 'tf-3' }), '#/demandas/tf-3');
  assert.equal(R.hashDe({ tela: 'tarefas' }), '#/demandas');
  const { GC } = preparar();
  ['tarefa.passar', 'tarefa.fazer', 'tarefa.cobrar'].forEach((k) => assert.ok(GC.PERMISSOES.some((p) => p.id === k), k));
  ['tarefa_passar', 'tarefa_iniciar', 'tarefa_concluir', 'tarefa_cobrar', 'tarefa_responder', 'tarefa_remarcar', 'tarefa_cancelar'].forEach((a) => assert.ok(GC.ACOES_AUDITORIA[a], a));
  assert.ok(GC.MATRIZ_PERMISSOES.some((l) => /Passar demanda/.test(l[0])));
  assert.equal(GC.rotaDoPerfil({ tela: 'tarefas', id: null }, { id: 'setor', area: 'saude' }).tela, 'tarefas');
  assert.ok(GC.menuDoPerfil([], { id: 'setor', area: 'saude' }).some((i) => i.rota.tela === 'tarefas'));
});

test('telas: o bloco do contexto e a tela #/tarefas', () => {
  const { GC } = preparar(['crise.js', 'tarefas-ui.js', 'tela-tarefas.js']);
  GC.perfil = { id: 'prefeito' };
  GC.tarefas.passar(nova({ contexto: { tipo: 'temporada', id: 'dengue', nome: 'Dengue e arboviroses' } }), PREFEITA);
  const bloco = GC.htmlBlocoTarefas({ tipo: 'temporada', id: 'dengue', nome: 'Dengue e arboviroses', area: 'saude' });
  assert.match(bloco, /Demandas · 1 aberta/);
  assert.match(bloco, /Passar demanda/);
  assert.match(bloco, /Limpar os bueiros/);
  assert.match(bloco, /Cobrar/, 'o prefeito cobra');
  assert.doesNotMatch(bloco, /Concluir/, 'o prefeito não conclui');
  const el = { innerHTML: '' };
  const tela = GC.criarTelaTarefas(el, { ir() {}, dados: () => ({ gabinetes: null, alertas: [] }) });
  tela.mostrar({ tela: 'tarefas', id: null });
  assert.match(el.innerHTML, /📋 Demandas/);
  assert.doesNotMatch(el.innerHTML, /[Tt]arefa/, 'a tela fala em demanda');
  assert.match(el.innerHTML, /Temporada: Dengue e arboviroses/);
  assert.match(el.innerHTML, /Vencem nos próximos 7 dias/);
});

test('passar: onde e mais detalhes são opcionais; bairro desconhecido não entra', () => {
  const { GC } = preparar();
  const b = GC.data.bairros[0];
  const com = GC.tarefas.passar(nova({ local: { texto: '  Rua das Flores,   120 ', bairroId: b.id }, detalhe: ' Levar tampa de 60 cm ' }), PREFEITA);
  assert.ok(com.ok, com.motivo);
  assert.deepEqual(js(com.tarefa.local), { texto: 'Rua das Flores, 120', bairroId: b.id });
  assert.equal(com.tarefa.detalhe, 'Levar tampa de 60 cm');
  const sem = GC.tarefas.passar(nova(), PREFEITA);
  assert.equal(sem.tarefa.local, undefined);
  assert.equal(sem.tarefa.detalhe, undefined);
  const soBairro = GC.tarefas.passar(nova({ local: { texto: '', bairroId: b.id } }), PREFEITA);
  assert.deepEqual(js(soBairro.tarefa.local), { texto: '', bairroId: b.id });
  const bairroErrado = GC.tarefas.passar(nova({ local: { texto: 'Praça', bairroId: 'nao-existe' } }), PREFEITA);
  assert.deepEqual(js(bairroErrado.tarefa.local), { texto: 'Praça', bairroId: null });
  assert.equal(GC.tarefas.passar(nova({ local: { texto: ' ', bairroId: 'x' } }), PREFEITA).tarefa.local, undefined);
});
