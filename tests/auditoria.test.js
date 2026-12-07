const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Auditoria: registro, histórico simulado, recorte por perfil, filtros e CSV.
const GC = carregar('data.js', 'contrato.js', 'data-usuarios.js', 'sessao.js', 'perfil.js', 'auditoria.js');
const AGORA = new Date(2026, 10, 12, 15, 0).getTime();
const u = (id) => GC.data.usuarios.find((x) => x.id === id);

test('histórico simulado: 30 dias, estável por cidade, só ações do catálogo e nada no futuro', () => {
  const a = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media' });
  const b = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media' });
  const c = GC.criarAuditoria({ agora: () => AGORA, cidade: 'grande' });
  const lista = a.todos();
  assert.ok(lista.length > 60, `poucos eventos: ${lista.length}`);
  assert.deepEqual(lista.map((e) => e.acao), b.todos().map((e) => e.acao));
  assert.notDeepEqual(lista.map((e) => e.acao), c.todos().map((e) => e.acao));
  lista.forEach((e) => {
    assert.ok(GC.ACOES_AUDITORIA[e.acao], e.acao);
    assert.ok(e.t < AGORA && e.t > AGORA - 32 * 86400000);
  });
  for (let i = 1; i < lista.length; i += 1) assert.ok(lista[i - 1].t >= lista[i].t, 'do mais novo ao mais antigo');
  GC.GRUPOS_AUDITORIA.forEach((g) => assert.ok(Object.values(GC.ACOES_AUDITORIA).some((x) => x.grupo === g.id), g.id));
});

test('registrar: grava quem, cargo e pasta; ignora ação fora do catálogo; avisa os ouvintes', () => {
  let t = AGORA;
  const a = GC.criarAuditoria({ agora: () => t, cidade: 'media', simulado: false });
  const ouvidos = [];
  a.aoRegistrar((e) => ouvidos.push(e.acao));
  assert.equal(a.registrar('inventada', { usuario: u('u-prefeita') }), null);
  t += 1000;
  const e = a.registrar('ocorrencia_cobrar', { usuario: u('u-prefeita'), alvo: 'Alagamento', areaAlvo: 'defesa_civil' });
  assert.equal(e.quem, 'Helena Prado');
  assert.equal(e.cargo, 'Prefeita');
  assert.equal(e.perfil, 'prefeito');
  t += 1000;
  a.registrar('entrar_falhou', { usuario: null, alvo: 'x@y.com' });
  assert.equal(a.todos()[0].quem, 'Não identificado');
  assert.deepEqual(ouvidos, ['ocorrencia_cobrar', 'entrar_falhou']);
});

test('perfil: o setor vê o que a pasta fez e o que tocou a pasta; o cidadão, nada', () => {
  const a = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media', simulado: false });
  a.registrar('ocorrencia_cobrar', { usuario: u('u-prefeita'), areaAlvo: 'saude' });
  a.registrar('ocorrencia_cobrar', { usuario: u('u-prefeita'), areaAlvo: 'educacao' });
  a.registrar('entrar', { usuario: u('u-saude') });
  const lista = a.todos();
  assert.equal(GC.auditoriaDoPerfil(lista, { id: 'prefeito' }).length, 3);
  assert.equal(GC.auditoriaDoPerfil(lista, { id: 'setor', area: 'saude' }).length, 2);
  assert.equal(GC.auditoriaDoPerfil(lista, { id: 'cidadao' }).length, 0);
});

test('filtros, resumo e CSV', () => {
  const lista = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media' }).todos();
  const acessos = GC.filtrarAuditoria(lista, { grupo: 'acesso' });
  assert.ok(acessos.length && acessos.every((e) => GC.ACOES_AUDITORIA[e.acao].grupo === 'acesso'));
  const helena = GC.filtrarAuditoria(lista, { usuarioId: 'u-prefeita', desde: AGORA - 7 * 86400000 });
  assert.ok(helena.every((e) => e.usuarioId === 'u-prefeita' && e.t >= AGORA - 7 * 86400000));
  assert.ok(GC.filtrarAuditoria(lista, { texto: 'helena' }).length > 0);
  const r = GC.resumoAuditoria(lista);
  assert.equal(r.eventos, lista.length);
  assert.ok(r.pessoas >= 2);
  const csv = GC.csvAuditoria(lista.slice(0, 3));
  assert.ok(csv.startsWith('﻿'), 'BOM para o Excel abrir em UTF-8');
  const linhas = csv.slice(1).trim().split('\r\n');
  assert.equal(linhas.length, 4);
  assert.match(linhas[0], /^data_hora;pessoa;cargo/);
});

test('filtro "só o que pede atenção" e vários tipos separados por vírgula', () => {
  const lista = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media' }).todos();
  const atencao = GC.filtrarAuditoria(lista, { atencao: true });
  assert.ok(atencao.length > 0 && atencao.every((e) => GC.ACOES_AUDITORIA[e.acao].atencao));
  assert.equal(atencao.length, GC.resumoAuditoria(lista).recusas, 'o número "Acessos recusados" é o mesmo do filtro');
  const ocCrise = GC.filtrarAuditoria(lista, { grupo: 'ocorrencias,crise' });
  assert.equal(ocCrise.length, GC.resumoAuditoria(lista).ocorrencias, 'o número "Em ocorrências e crise" é o mesmo do filtro');
});

test('filtro por ação e sem entradas e saídas (a ação escolhida manda)', () => {
  const lista = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media' }).todos();
  const cobrou = GC.filtrarAuditoria(lista, { acao: 'ocorrencia_cobrar' });
  assert.ok(cobrou.length && cobrou.every((e) => e.acao === 'ocorrencia_cobrar'));
  const duas = GC.filtrarAuditoria(lista, { acao: 'entrar,sair' });
  assert.equal(duas.length, lista.filter((e) => e.acao === 'entrar' || e.acao === 'sair').length);
  const sem = GC.filtrarAuditoria(lista, { semRotina: true });
  assert.ok(sem.length && sem.length < lista.length);
  assert.ok(sem.every((e) => !GC.ACOES_ROTINA_AUDITORIA.includes(e.acao)));
  assert.ok(sem.some((e) => e.acao === 'entrar_falhou') || !lista.some((e) => e.acao === 'entrar_falhou'), 'acesso recusado nunca some');
  assert.equal(GC.filtrarAuditoria(lista, { semRotina: true, acao: 'entrar' }).length, lista.filter((e) => e.acao === 'entrar').length);
});

test('agrupar: entradas da mesma pessoa no mesmo dia viram um item, no lugar da mais nova', () => {
  const ev = (id, t, acao, usuarioId) => ({ id, t, acao, usuarioId });
  const h = (hh, mm, d = 12) => new Date(2026, 10, d, hh, mm).getTime();
  const lista = [
    ev('a', h(10, 41), 'entrar', 'u1'),
    ev('b', h(10, 40), 'entrar', 'u2'),
    ev('c', h(10, 30), 'ocorrencia_cobrar', 'u1'),
    ev('d', h(10, 26), 'entrar', 'u1'),
    ev('e', h(10, 20), 'entrar_falhou', 'u1'),
    ev('f', h(10, 10), 'entrar_falhou', 'u1'),
    ev('g', h(9, 0, 11), 'entrar', 'u1'),
    ev('h', h(8, 0, 11), 'entrar', null),
  ];
  const itens = GC.agruparAuditoria(lista);
  assert.deepEqual(Array.from(itens, (it) => it.e.id), ['a', 'b', 'c', 'e', 'f', 'g', 'h']);
  assert.deepEqual(Array.from(itens[0].vezes, (v) => v.e.id), ['a', 'd'], 'o dia e a pessoa juntam, mesmo com outra ação no meio');
  assert.equal(itens[0].i, 0);
  assert.equal(itens[1].vezes, undefined, 'um só não vira grupo');
  assert.equal(itens[3].vezes, undefined, 'acesso recusado nunca se junta');
  assert.equal(itens[5].vezes, undefined, 'outro dia é outro grupo');
  assert.equal(itens.reduce((s, it) => s + (it.vezes ? it.vezes.length : 1), 0), lista.length, 'nenhum evento some');
});

test('tendência: mesmo número do filtro, janela anterior cortada na mesma hora e série que soma o total', () => {
  const lista = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media' }).todos();
  const hoje0 = new Date(2026, 10, 12).getTime();
  const sete = { semRotina: true, desde: hoje0 - 6 * 86400000 };
  const t = GC.tendenciaAuditoria(lista, sete, AGORA);
  assert.deepEqual({ ...t.atual }, { ...GC.resumoAuditoria(GC.filtrarAuditoria(lista, sete)) });
  const antes = GC.filtrarAuditoria(lista, { semRotina: true, desde: hoje0 - 13 * 86400000, ate: AGORA - 7 * 86400000 });
  assert.equal(t.anterior.eventos, antes.length);
  assert.equal(t.passo, 'dia');
  assert.equal(t.serie.length, 7);
  assert.equal(t.serie.reduce((s, p) => s + p.resumo.eventos, 0), t.atual.eventos, 'as barras somam o número');

  const hoje = GC.tendenciaAuditoria(lista, { desde: hoje0 }, AGORA);
  assert.equal(hoje.passo, 'hora');
  assert.equal(hoje.serie.length, 16, 'de 0h às 15h');
  const ontem = GC.filtrarAuditoria(lista, { desde: hoje0 - 86400000, ate: AGORA - 86400000 });
  assert.equal(hoje.anterior.eventos, ontem.length, '"Hoje" contra ontem até esta hora');

  const tudo = GC.tendenciaAuditoria(lista, {}, AGORA);
  assert.equal(tudo.anterior, null);
  assert.ok(tudo.serie.length <= 30 && tudo.serie.length > 7);
});

test('ref: o evento guarda o item que a ação tocou, só dos tipos conhecidos', () => {
  const a = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media', simulado: false });
  const e = a.registrar('ocorrencia_cobrar', { usuario: u('u-prefeita'), alvo: 'Buraco', ref: { tipo: 'ocorrencia', id: 7 } });
  assert.deepEqual({ ...e.ref }, { tipo: 'ocorrencia', id: '7' });
  assert.equal(a.registrar('entrar', { usuario: u('u-prefeita'), ref: { tipo: 'inventado', id: 'x' } }).ref, null);
  assert.equal(a.registrar('sair', { usuario: u('u-prefeita') }).ref, null);
  const simulados = GC.criarAuditoria({ agora: () => AGORA, cidade: 'media' }).todos().filter((x) => x.acao === 'ocorrencia_cobrar');
  assert.ok(simulados.length && simulados.every((x) => x.ref && x.ref.tipo === 'ocorrencia'), 'o histórico simulado aponta a ocorrência');
});
