const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Agendamentos do portal (js/agendamentos.js): vagas, um aberto por serviço, cancelar libera a vaga, contagem por unidade.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-entregas.js',
  'cidade.js', 'data-predios.js', 'data-eventos.js', 'data-servicos-cidadao.js', 'agendamentos.js'];
const GC = carregar(...DADOS);
const mem = (m = {}) => ({ ler: (k) => m[k], gravar: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
const novo = (m) => GC.criarAgendamentos({ armazenamento: mem(m) });
const ubs = () => GC.SERVICOS_AGENDA.ubs_consulta.unidades()[0].id;
const dia = () => GC.diasDeAgenda(10)[0];

test('as unidades vêm dos dados do painel: UBS das farmácias e CRAS dos prédios', () => {
  assert.deepEqual(GC.SERVICOS_AGENDA.ubs_consulta.unidades().map((u) => u.id), GC.medicamentos.resumo().farmacias.map((f) => f.id));
  assert.ok(GC.SERVICOS_AGENDA.cras_atendimento.unidades().every((u) => /^cras-/.test(u.id)));
  const dias = GC.diasDeAgenda(10, '2026-11-05');
  assert.equal(dias.length, 10);
  assert.ok(dias.every((d) => ![0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()) && d > '2026-11-05'));
});

test('vagas: capacidade por horário menos os marcados; conta obrigatória', () => {
  const r = novo();
  const s = GC.SERVICOS_AGENDA.ubs_consulta;
  const antes = r.vagasNoDia('ubs_consulta', ubs(), dia());
  assert.equal(antes, s.horarios.length * s.capacidade);
  assert.equal(r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: s.horarios[0] }).motivo, 'conta');
  assert.equal(r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: '2020-01-01', horario: s.horarios[0], contaId: 'cid-a' }).motivo, 'dia');
  assert.equal(r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: '03:00', contaId: 'cid-a' }).motivo, 'horario');
  const a = r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: s.horarios[0], contaId: 'cid-a' });
  assert.equal(a.ok, true);
  assert.match(a.agendamento.protocolo, /^AG-\d{4}-\d{6}$/);
  assert.equal(r.vagasNoDia('ubs_consulta', ubs(), dia()), antes - 1);
  // O horário enche com a capacidade.
  r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: s.horarios[0], contaId: 'cid-b' });
  assert.equal(r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: s.horarios[0], contaId: 'cid-c' }).motivo, 'sem_vaga');
});

test('um agendamento aberto por serviço; cancelar libera a vaga e só o dono cancela', () => {
  const r = novo();
  const h = GC.SERVICOS_AGENDA.ubs_consulta.horarios;
  const a = r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: h[3], contaId: 'cid-a' }).agendamento;
  assert.equal(r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: h[4], contaId: 'cid-a' }).motivo, 'ja_tem');
  const cras = GC.SERVICOS_AGENDA.cras_atendimento;
  assert.equal(r.marcar({ servico: 'cras_atendimento', unidadeId: cras.unidades()[0].id, dia: dia(), horario: cras.horarios[0], contaId: 'cid-a' }).ok, true, 'outro serviço pode');
  const vagas = r.vagasNoDia('ubs_consulta', ubs(), dia());
  assert.equal(r.cancelar(a.protocolo, 'cid-outro').motivo, 'conta');
  assert.equal(r.cancelar(a.protocolo, 'cid-a').ok, true);
  assert.equal(r.vagasNoDia('ubs_consulta', ubs(), dia()), vagas + 1);
  assert.equal(r.cancelar(a.protocolo, 'cid-a').motivo, 'estado');
  assert.equal(r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: h[4], contaId: 'cid-a' }).ok, true, 'depois de cancelar, marca de novo');
});

test('contagem por unidade: só números, com o movimento de demonstração', () => {
  const r = novo();
  const c = r.contagem(ubs());
  assert.ok(c.hoje > 0);
  assert.ok(Object.values(c).every((v) => typeof v === 'number'));
  const h = GC.SERVICOS_AGENDA.ubs_consulta.horarios;
  r.marcar({ servico: 'ubs_consulta', unidadeId: ubs(), dia: dia(), horario: h[5], contaId: 'cid-a' });
  assert.equal(r.contagem(ubs()).proximos, c.proximos + 1);
  assert.match(GC.textoAgendamentosUnidade(ubs(), r), /agendados? hoje pelo portal/);
  assert.ok(!GC.textoAgendamentosUnidade(ubs(), r).includes('cid-'));
  assert.equal(r.tirarConta('cid-a'), 1);
  assert.equal(r.daConta('cid-a').length, 0);
  assert.equal(r.contagem(ubs()).proximos, c.proximos + 1, 'a vaga continua ocupada');
});
