const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Sinais da Maia (js/ia/sinais.js) e o tema "O que dá para antecipar?" (js/ia/tema-sinais.js).
// Spec: docs/specs/2026-11-30-vila-dourada-maia-preditiva-design.md (fases 1 e 2).
const ARQUIVOS = ['icones.js', 'data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-vigilancia.js',
  'data-eventos.js', 'data-secretarias.js', 'data-gestao.js', 'store.js', 'data-equipes.js', 'operacao.js', 'caixa-entrada.js', 'indicadores.js', 'metas-governo.js', 'tela-alertas.js', 'fontes-dados.js', 'tarefas.js',
  'resumo-dia.js', 'contrato.js', 'ia-roteiro.js', 'telao/cena-sinais.js'];
const novo = (opcoes = {}) => carregar(opcoes, ...ARQUIVOS);
const GC = novo();
const store = GC.criarStore(GC.data);
const ocorrencias = store.ocorrencias();
const abertas = ocorrencias.filter((o) => o.status !== 'resolvida');
const sinais = (opcoes = {}, ctx = {}) => GC.sinaisMaia(Object.assign({ ocorrencias }, ctx), opcoes);
const doTipo = (lista, tipo) => lista.filter((s) => s.tipo === tipo);

test('tipos: ids e ordens únicos, cada emoji com ícone e um gerador por tipo', () => {
  const ids = GC.TIPOS_SINAL.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(GC.TIPOS_SINAL.map((t) => t.ordem)).size, ids.length);
  for (const t of GC.TIPOS_SINAL) {
    assert.ok(GC.ICONES[t.emoji], `${t.id}: emoji sem ícone`);
    assert.equal(typeof GC.geradoresSinal[t.id], 'function', `${t.id}: gerador`);
  }
});

test('no cenário de hoje, cada tipo gera sinal', () => {
  const l = sinais();
  for (const t of GC.TIPOS_SINAL) assert.ok(doTipo(l, t.id).length, `${t.id} não gerou`);
  for (const s of l) {
    assert.ok(s.titulo && s.porque && s.quando, s.id);
    assert.ok(['alta', 'media', 'baixa'].includes(s.confianca), s.id);
    assert.ok(s.fontes.every((f) => GC.fonteDados(f)), `${s.id}: fonte fora do catálogo`);
    assert.deepEqual([...GC.validarResposta({ texto: 'x', acoes: s.acoes })], [], `${s.id}: ações fora do contrato`);
  }
});

test('o número do porquê é o da fonte (a mesma função da tela)', () => {
  const l = sinais();
  const risco = GC.risco.resumo(abertas);
  for (const s of doTipo(l, 'chuva_area')) {
    const a = risco.areas.find((x) => x.id === s.alvo);
    assert.equal(s.horizonteH, a.horasAte);
    assert.match(s.porque, new RegExp(`${a.familias} famílias`));
    assert.equal(a.atingida, false, 'área já atingida é alerta, não sinal');
  }
  const meds = GC.medicamentos.resumo();
  for (const s of doTipo(l, 'remedio_falta')) {
    const m = meds.vaoFaltar.find((x) => x.id === s.alvo);
    assert.ok(m, s.id);
    assert.match(s.porque, new RegExp(String(m.dias).replace('.', ',')));
  }
  const ev = GC.eventos.resumo();
  for (const s of doTipo(l, 'evento_frente')) {
    const e = ev.proximos.find((x) => x.id === s.alvo);
    assert.ok(e.faltamDias <= GC.LIMITES_SINAL.eventoDias);
    assert.equal(s.horizonteH, e.faltamDias * 24);
  }
  const leitos = GC.leitos.resumo().unidades;
  for (const s of doTipo(l, 'leitos_pico')) assert.equal(leitos.find((u) => u.id === s.alvo).situacao, 'atencao', 'a crítica já é problema');
});

test('o limite do bueiro é o mesmo da regra de alerta "bueiro"', () => {
  const cond = GC.data.regras.bueiro.condicoes.flat().find((c) => c.metrica === 'chuva_prevista_mm');
  assert.equal(GC.LIMITES_SINAL.bueiroMm, cond.valor);
});

test('alerta aberto no lugar tira o sinal: o alerta assume', () => {
  const s = doTipo(sinais(), 'bueiro_antes_chuva').find((x) => x.bairroId);
  assert.ok(s);
  const com = ocorrencias.concat([{ id: 'oc-teste', area: 'limpeza', tipo: 'bueiro', bairroId: s.bairroId, status: 'aberta', severidade: 'media' }]);
  assert.ok(!GC.sinaisMaia({ ocorrencias: com }).some((x) => x.id === s.id));
});

test('demanda aberta do sinal tira o sinal; feita ou cancelada, ele volta', () => {
  const s = sinais()[0];
  const t = { contexto: { tipo: 'sinal', id: s.id }, status: 'a_fazer' };
  assert.ok(!sinais({}, { tarefas: [t] }).some((x) => x.id === s.id));
  assert.ok(sinais({}, { tarefas: [Object.assign({}, t, { status: 'feita' })] }).some((x) => x.id === s.id));
});

test('passar demanda pelo sinal: o registro aceita o contexto "sinal"', () => {
  const s = doTipo(sinais(), 'remedio_falta')[0];
  const a = s.acoes.find((x) => x.tipo === 'passarDemandaSinal');
  const reg = GC.tarefas; // sem localStorage, o registro fica na memória
  const r = reg.passar({ texto: a.payload.texto, area: a.payload.area, prazoEm: GC.agora() + a.payload.prazoH * 3600000, contexto: { tipo: 'sinal', id: s.id, nome: s.titulo } }, { id: 'u-prefeito', nome: 'Prefeita' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(!sinais({}, { tarefas: reg.lista() }).some((x) => x.id === s.id));
});

test('recorte do setor: só os sinais da pasta', () => {
  const l = sinais({ areas: ['saude'] });
  assert.ok(l.length);
  assert.ok(l.every((s) => s.area === 'saude'));
});

test('ordem: o mais perto primeiro; o Início pega até 3, um por tipo', () => {
  const l = sinais();
  for (let i = 1; i < l.length; i += 1) assert.ok(l[i - 1].horizonteH <= l[i].horizonteH);
  const ini = GC.sinaisDoInicio(l);
  assert.equal(ini.length, 3);
  assert.equal(new Set(ini.map((s) => s.tipo)).size, 3);
  assert.equal(ini[0].id, l[0].id);
});

test('dispensar vale 24 h e calar o tipo vale 7 dias', () => {
  const G = novo();
  const st = G.criarStore(G.data);
  const lista = () => G.sinaisMaia({ ocorrencias: st.ocorrencias() }, { dispensas: d.ler() });
  const d = G.criarDispensasSinais('teste', null);
  const [primeiro] = lista();
  d.dispensar(primeiro.id);
  assert.ok(!lista().some((s) => s.id === primeiro.id));
  d.calar('remedio_falta');
  assert.ok(!lista().some((s) => s.tipo === 'remedio_falta'));
  const ler = d.ler();
  assert.ok(Math.abs(ler.dispensados[primeiro.id] - G.agora() - G.DISPENSA_SINAL_MS) < 1000);
  assert.ok(Math.abs(ler.calados.remedio_falta - G.agora() - G.CALAR_SINAL_MS) < 1000);
  // Passado o prazo, volta.
  const passou = { dispensados: { [primeiro.id]: G.agora() - 1 }, calados: { remedio_falta: G.agora() - 1 } };
  const de_novo = G.sinaisMaia({ ocorrencias: st.ocorrencias() }, { dispensas: passou });
  assert.ok(de_novo.some((s) => s.id === primeiro.id) && de_novo.some((s) => s.tipo === 'remedio_falta'));
});

test('sem chuva acima do limite, nem encosta nem bueiro', () => {
  const G = novo();
  G.data.risco.previsao.janelas = G.data.risco.previsao.janelas.map((j) => Object.assign({}, j, { mm: 5 }));
  G.data.risco.previsao.acumulado72h = 0;
  const l = G.sinaisMaia({ ocorrencias: G.criarStore(G.data).ocorrencias() });
  assert.equal(doTipo(l, 'chuva_area').length, 0);
  assert.equal(doTipo(l, 'bueiro_antes_chuva').length, 0);
});

test('Resumo do dia: o destaque "A Maia vê chegando" com o primeiro sinal', () => {
  const s = sinais()[1];
  const r = GC.resumoDoDia({ sinal: s, risco: GC.risco.resumo(ocorrencias) });
  const d = r.destaques.find((x) => x.tipo === 'sinal');
  assert.ok(d);
  assert.equal(d.sinal.id, s.id);
  assert.match(d.rotulo, /^A Maia vê chegando: /);
  assert.ok(!GC.resumoDoDia({ risco: GC.risco.resumo(ocorrencias) }).destaques.some((x) => x.tipo === 'sinal'));
});

test('tema: "o que dá para antecipar" lista os sinais; "vem por aí" e "previsão" continuam com os temas deles', () => {
  const ctx = { ocorrencias, memoria: [] };
  for (const q of ['O que dá para antecipar?', 'O que vai dar problema?', 'O que a Maia vê chegando?']) {
    const r = GC.ia.perguntar(q, ctx);
    assert.equal(r.cenario, 'sinais', q);
    assert.deepEqual([...GC.validarResposta(GC.sanearResposta(r))], [], q);
    assert.ok(GC.sanearResposta(r).acoes.length, `${q}: sem ação`);
  }
  assert.equal(GC.ia.perguntar('O que vem por aí nos próximos meses?', ctx).cenario, 'sazonal');
  assert.equal(GC.ia.perguntar('Qual a previsão de chuva nas encostas?', ctx).cenario, 'risco');
  const daSaude = GC.ia.perguntar('O que dá para antecipar?', Object.assign({ areasPerfil: ['saude'] }, ctx));
  assert.doesNotMatch(daSaude.texto, /bueiros|encosta/);
});

// ---------- Fase 2 ----------
test('prazo sem equipe: mais ocorrências sem equipe perto do prazo do que equipes livres (as de "Equipes agora")', () => {
  const l = doTipo(sinais(), 'prazo_sem_equipe');
  assert.ok(l.length);
  for (const s of l) {
    const livres = GC.situacaoEquipes(store, s.area).filter((e) => e.situacao === 'livre').length;
    assert.equal(s.livres, livres);
    assert.ok(s.ocorrencias.length > livres);
    for (const id of s.ocorrencias) {
      const o = store.buscar(id);
      assert.ok(!o.equipeId && o.status === 'encaminhada');
      assert.ok(GC.prazoDe(o).atendimento.restanteMin <= GC.LIMITES_SINAL.prazoJanelaMin);
    }
    assert.equal(s.acoes[0].payload.ocorrenciaId, s.ocorrencias[0]);
  }
});

test('prazo sem equipe: o secretário recebe na caixa ("Faltam equipes"); o diretor de unidade não', () => {
  const s = doTipo(sinais(), 'prazo_sem_equipe')[0];
  const caixa = GC.caixaDeEntrada({ sinais: sinais(), ocorrencias: [], area: s.area });
  const item = caixa.itens.find((i) => i.tipo === 'sinal_prazo');
  assert.ok(item);
  assert.equal(item.sinal.id, s.id);
  assert.ok(GC.TIPOS_CAIXA.sinal_prazo);
  const diretor = { id: 'u-x', perfil: 'setor', area: s.area, nivel: 'unidade' };
  const doDiretor = GC.caixaDeEntrada({ sinais: sinais(), ocorrencias: [], area: s.area, usuario: diretor });
  assert.ok(!doDiretor.itens.some((i) => i.tipo === 'sinal_prazo'));
});

test('compromisso fora do ritmo: só o "em dia" que passa a "atenção" em até 90 dias, com a conta do esperado', () => {
  const l = doTipo(sinais(), 'compromisso_ritmo');
  assert.ok(l.length);
  const todas = Object.values(GC.data.secretarias).flatMap((s) => s.metas || []);
  for (const s of l) {
    const m = todas.find((x) => x.id === s.alvo);
    assert.equal(m.status, 'em_dia');
    assert.ok(m.esperadoPct - m.progressoPct <= GC.LIMITES_META_GOVERNO.atencaoPp);
    assert.ok(s.horizonteH <= GC.LIMITES_SINAL.compromissoDias * 24);
    assert.ok(s.terminaPct < 100);
    assert.match(s.porque, new RegExp(`${m.progressoPct}% com ${m.esperadoPct}%`));
  }
});

test('obra: a data provável pela velocidade passa mais de 30 dias da agenda; parada e concluída ficam de fora', () => {
  const l = doTipo(sinais(), 'obra_data_real');
  assert.ok(l.length);
  const obras = GC.obras.resumo().obras;
  for (const s of l) {
    const ob = obras.find((o) => `obra:${o.id}` === s.alvo);
    assert.ok(!['paralisada', 'concluida'].includes(ob.situacao));
    assert.ok(s.atrasoDias > GC.LIMITES_SINAL.obraFolgaDias);
    const e = GC.entregas.lista().find((x) => x.id === s.alvo);
    assert.equal(e.area, s.area);
    // A data provável que a agenda de entregas mostra: a da agenda mais o atraso (arredondado).
    assert.match(s.provavelEm, /^\d{4}-\d{2}-\d{2}$/);
    const dias = Math.round((Date.parse(`${s.provavelEm}T00:00:00Z`) - Date.parse(`${e.dataAtual}T00:00:00Z`)) / 86400000);
    assert.ok(Math.abs(dias - s.atrasoDias) <= 1, `${s.alvo}: ${dias} × ${s.atrasoDias}`);
  }
});

test('obra: a publicação aprovada que anuncia a entrega entra no porquê', () => {
  const G = novo();
  const s = doTipo(G.sinaisMaia({ ocorrencias: G.criarStore(G.data).ocorrencias() }), 'obra_data_real')[0];
  G.comunicacao = { lista: () => [{ id: 'p1', titulo: 'Vem aí a obra', estado: 'aprovado', pauta: { tipo: 'entrega', id: s.alvo } }] };
  const com = G.sinaisMaia({ ocorrencias: G.criarStore(G.data).ocorrencias() }).find((x) => x.id === s.id);
  assert.match(com.porque, /A publicação "Vem aí a obra" anuncia/);
  assert.ok(com.acoes.some((a) => a.payload.rota && a.payload.rota.tela === 'comunicacao'));
});

test('quando em palavras: horas, dias e meses', () => {
  assert.equal(GC.quandoSinal(6), 'em 6 h');
  assert.equal(GC.quandoSinal(24), 'amanhã');
  assert.equal(GC.quandoSinal(10 * 24), 'em 10 dias');
  assert.equal(GC.quandoSinal(35 * 24), 'em um mês');
  assert.equal(GC.quandoSinal(95 * 24), 'em 3 meses');
});

test('telão: a cena "A Maia vê chegando" mostra só o de até 24 h e confiança alta', () => {
  const c = GC.cenasTelao.find((x) => x.id === 'sinais');
  const dados = { todas: ocorrencias, agora: GC.agora(), desempenho: null };
  assert.ok(c.disponivel(dados));
  assert.ok(GC.sinaisDoTelao(dados).every((s) => s.horizonteH <= 24 && s.confianca === 'alta'));
  const r = c.montar({ dados });
  assert.match(r.titulo, /para antecipar/);
  assert.match(r.html, /tr-lista/);
  assert.equal(c.montar({ dados: { todas: [], agora: GC.agora(), desempenho: { secretarias: [{ area: 'educacao', noFiltro: true }] } } }), null);
});
