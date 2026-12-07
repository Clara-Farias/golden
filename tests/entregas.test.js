const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./helpers/carregar');

// Agenda de entregas (js/data-entregas.js), o widget (js/widgets/entregas.js), a rota e a agenda do gabinete.
// Spec: docs/specs/2026-11-12-vila-dourada-agenda-de-entregas-design.md.
const DADOS = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'data-entregas.js',
  'cidade.js', 'data-gestao.js', 'data-secretarias.js'];
const GC = carregar({ cidade: 'media' }, ...DADOS);

test('toda obra vira exatamente uma entrega, com as datas, o avanço e a situação da tela de obras', () => {
  const lista = GC.entregas.lista();
  const DA_OBRA = { concluida: 'entregue', paralisada: 'parada', atrasada: 'atrasada', em_dia: ['no_prazo', 'em_risco'] };
  GC.obras.resumo().obras.forEach((ob) => {
    const delas = lista.filter((e) => e.origem.obra === ob.id);
    assert.equal(delas.length, 1, ob.id);
    const e = delas[0];
    assert.equal(e.avancoPct, ob.avancoPct, ob.id);
    assert.equal(e.dataOriginal, ob.previsaoOriginal, ob.id);
    if (ob.situacao !== 'concluida') assert.equal(e.dataAtual, ob.previsaoAtual, ob.id);
    assert.ok([].concat(DA_OBRA[ob.situacao]).includes(e.situacao), `${ob.id}: ${ob.situacao} → ${e.situacao}`);
  });
});

test('conquista ligada a obra não duplica: a UBS Bela Vista aparece uma vez, com o id da conquista', () => {
  const lista = GC.entregas.lista();
  const ubs = lista.filter((e) => e.origem.obra === 'ubs-bela-vista' || e.conquista === 'cq-01');
  assert.equal(ubs.length, 1);
  assert.equal(ubs[0].id, 'cq-01');
  assert.equal(ubs[0].situacao, 'entregue');
  assert.equal(ubs[0].meta.titulo, 'Inaugurar a UBS Bela Vista');
  assert.equal(ubs[0].meta.progressoPct, 100);
  // Toda conquista aparece uma vez; ids únicos na agenda inteira.
  GC.data.conquistas.forEach((c) => assert.equal(lista.filter((e) => e.conquista === c.id).length, 1, c.id));
  assert.equal(new Set(lista.map((e) => e.id)).size, lista.length);
});

test('em risco: feito mais de 15 pontos abaixo do esperado; nunca numa entrega escrita', () => {
  const emRisco = GC.entregas.lista({ situacao: 'em_risco' });
  assert.deepEqual([...emRisco.map((e) => e.origem.obra)].sort(), ['escola-lagoa', 'teatro-centro']);
  emRisco.forEach((e) => assert.ok(e.esperadoPct - e.avancoPct > GC.entregas.LIMITE_RISCO_PP, e.id));
  // O Ginásio do Porto fica no limite (25% feito, 40% esperado) e continua no prazo.
  const ginasio = GC.entregas.lista().find((e) => e.origem.obra === 'ginasio-porto');
  assert.equal(ginasio.esperadoPct - ginasio.avancoPct, 15);
  assert.equal(ginasio.situacao, 'no_prazo');
  GC.entregas.lista().filter((e) => e.origem.escrita).forEach((e) => assert.notEqual(e.situacao, 'em_risco', e.id));
});

test('escritas: feita é entregue, remarcada é atrasada, futura é no prazo', () => {
  const por = Object.fromEntries(GC.entregas.lista().map((e) => [e.id, e]));
  assert.equal(por['en-bilhete-digital'].situacao, 'entregue');
  assert.equal(por['en-sirenes-serra'].situacao, 'atrasada');
  assert.ok(por['en-sirenes-serra'].remarcada);
  assert.match(GC.entregas.situacaoEmPalavras(por['en-sirenes-serra']), /^nova previsão: dezembro de 2026 \(era março de 2026\)$/);
  assert.equal(por['en-seletiva-flores'].situacao, 'no_prazo');
  assert.equal(por['en-seletiva-flores'].meta.progressoPct, 60);
});

test('mudar o dia move a entrega de "próxima" para "atrasada"', () => {
  const depois = carregar({ cidade: 'media', hoje: '2026-12-10' }, ...DADOS);
  // As datas escritas andam junto com o relógio: no "hoje" de 10/12 a coleta seletiva continua 18 dias à frente.
  const sel = depois.entregas.lista().find((e) => e.id === 'en-seletiva-flores');
  assert.equal(sel.diasParaEntrega, 18);
  // Mas olhar a mesma agenda de outro dia (filtro hoje) a coloca no passado: vira atrasada.
  const vista = GC.entregas.lista({ hoje: '2026-11-30' }).find((e) => e.id === 'en-seletiva-flores');
  assert.equal(vista.situacao, 'atrasada');
  assert.equal(vista.diasParaEntrega, -7);
  const r = GC.entregas.resumo({ hoje: '2026-11-30' });
  assert.ok(!r.proximas30.some((e) => e.id === 'en-seletiva-flores'));
  assert.ok(r.atrasadas.some((e) => e.id === 'en-seletiva-flores'));
});

test('resumo: números do recorte e "precisam de atenção" da mais grave para a menos grave', () => {
  const r = GC.entregas.resumo();
  assert.equal(r.paradas.length, 1);
  assert.equal(r.atencao.length, r.paradas.length + r.atrasadas.length + r.emRisco.length);
  const PESO = { parada: 0, atrasada: 1, em_risco: 2 };
  r.atencao.forEach((e, i) => { if (i) assert.ok(PESO[r.atencao[i - 1].situacao] <= PESO[e.situacao]); });
  r.proximas30.forEach((e) => assert.ok(e.diasParaEntrega >= 0 && e.diasParaEntrega <= 30, e.id));
  const saude = GC.entregas.resumo({ area: 'saude' });
  assert.ok(saude.todas.length && saude.todas.every((e) => e.area === 'saude'));
  // Obras de Cultura e Esporte são da Infraestrutura (quem executa).
  assert.equal(GC.entregas.lista().find((e) => e.origem.obra === 'teatro-centro').area, 'infraestrutura');
});

test('no site da Prefeitura "em risco" não aparece', () => {
  GC.entregas.lista({ situacao: 'em_risco' }).forEach((e) => {
    assert.equal(GC.entregas.rotulo(e, { publico: true }), 'No prazo');
    assert.doesNotMatch(GC.entregas.situacaoEmPalavras(e, { publico: true }), /esperado|risco/);
  });
});

test('a agenda do gabinete mostra as mesmas entregas de obra de antes nos próximos 14 dias', () => {
  const agora = new Date('2026-11-05T10:00:00').getTime();
  const obras = GC.obras.resumo().obras;
  const antes = GC.gestao.agenda(agora, { obras }).filter((x) => x.tipo === 'obra');
  const agora2 = GC.gestao.agenda(agora, { entregas: GC.entregas.lista() });
  assert.deepEqual(agora2.filter((x) => x.tipo === 'obra').map((x) => [x.titulo, x.data, x.alvo]), antes.map((x) => [x.titulo, x.data, x.alvo]));
  // E ganha os serviços previstos no período (a coleta seletiva está a 18 dias: entra numa janela de 30).
  assert.ok(!agora2.some((x) => x.tipo === 'entrega'));
  assert.ok(GC.gestao.agenda(agora, { entregas: GC.entregas.lista(), dias: 30 }).some((x) => x.tipo === 'entrega' && x.titulo === 'Entrega: Coleta seletiva no Jardim das Flores'));
});

test('cidade pequena: as entregas escritas vão para bairros que existem nela', () => {
  const p = carregar({ cidade: 'pequena' }, ...DADOS);
  const ids = new Set(p.data.bairros.map((b) => b.id));
  p.entregas.lista().forEach((e) => assert.ok(!e.bairroId || ids.has(e.bairroId), `${e.id}: ${e.bairroId}`));
  assert.equal(p.entregas.lista().find((e) => e.id === 'en-seletiva-flores').bairroId, 'vila_nova');
});

test('rota #/entregas e #/entregas/<aaaa-mm>', () => {
  const R = carregar('data.js', 'rotas.js');
  assert.deepEqual({ ...R.lerRota('#/entregas') }, { tela: 'entregas', mes: null });
  assert.deepEqual({ ...R.lerRota('#/entregas/2026-12') }, { tela: 'entregas', mes: '2026-12' });
  assert.equal(R.lerRota('#/entregas/dez').mes, null);
  assert.equal(R.hashDe({ tela: 'entregas', mes: '2027-01' }), '#/entregas/2027-01');
  assert.equal(R.hashDe({ tela: 'entregas', mes: null }), '#/entregas');
  // Filtros da tela (pasta, bairro e a lista escolhida nos números) viajam no link.
  assert.deepEqual({ ...R.lerRota('#/entregas/2026-12/pasta:educacao/bairro:vila_nova/sit:fora') },
    { tela: 'entregas', mes: '2026-12', pasta: 'educacao', bairro: 'vila_nova', sit: 'fora' });
  assert.deepEqual({ ...R.lerRota('#/entregas/pasta:saude/ver:fora') }, { tela: 'entregas', mes: null, pasta: 'saude', ver: 'fora' });
  assert.equal(R.hashDe({ tela: 'entregas', mes: null, pasta: 'saude', ver: 'proximas', sit: 'no_prazo' }), '#/entregas/pasta:saude/ver:proximas/sit:no_prazo');
  const ida = '#/entregas/2027-01/pasta:educacao/bairro:centro';
  assert.equal(R.hashDe(R.lerRota(ida)), ida);
});

test('widget: números, próximas e atenção, com a obra abrindo o pino', () => {
  const W = carregar({ cidade: 'media' }, ...DADOS, 'contrato.js', 'visualizacoes.js');
  assert.ok(W.WIDGETS.some((w) => w.id === 'entregas'));
  const html = W.conteudoWidget.entregas({});
  const r = W.entregas.resumo();
  assert.match(html, new RegExp(`<b>${r.entregues.length}</b><small>entregues no ano`));
  assert.match(html, /data-camada="obras" data-id="escola-lagoa"/);
  assert.match(html, /href="#\/entregas"/);
  // Recorte de uma pasta (d.entregas vem do app.js já filtrado).
  const so = W.conteudoWidget.entregas({ entregas: () => W.entregas.resumo({ area: 'limpeza' }) });
  assert.doesNotMatch(so, /Teatro/);
});

// ---- Fase 2: Maia, card, briefing, Resumo da semana, telão e relatórios ----
const MAIA = ['data.js', 'data-alertas.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js', 'data-obras.js',
  'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js', 'cidade.js', 'data-secretarias.js',
  'store.js', 'data-equipes.js', 'operacao.js', 'caixa-entrada.js', 'pactos.js', 'reuniao.js', 'indicadores.js', 'relatorios.js',
  'cruzamento.js', 'contrato.js', 'ia-roteiro.js', 'resumo-semana.js', 'telao/cena-entregas.js'];
const M = carregar({ cidade: 'media' }, ...MAIA);
const mStore = M.criarStore(M.data);
M.storeAtual = mStore;
const perguntar = (q, extra = {}) => M.sanearResposta(M.ia.perguntar(q, Object.assign({ ocorrencias: mStore.ocorrencias(), memoria: [] }, extra)));

test('Maia: entregas vão para o tema de entregas; obra atrasada continua com obras', () => {
  const r = perguntar('O que vamos entregar nos próximos 30 dias?');
  assert.equal(r.cenario, 'entregas');
  assert.deepEqual([...M.validarResposta(r)], []);
  M.entregas.resumo().proximas30.forEach((e) => assert.ok(r.texto.includes(e.titulo), e.titulo));
  assert.ok(r.acoes.some((a) => a.tipo === 'abrirTela' && a.payload.rota.tela === 'entregas'));
  assert.equal(perguntar('Quais obras estão atrasadas?').cenario, 'obras');
});

test('Maia: atenção, entregues no ano (sem aviso de período), secretaria citada e setor', () => {
  const at = perguntar('Quais entregas estão em risco ou atrasadas?');
  assert.match(at.texto, /Teatro Municipal/);
  assert.match(at.texto, /esperado hoje era 87%/);
  const ano = perguntar('O que entregamos este ano?');
  assert.doesNotMatch(ano.texto, /Ainda não tenho/);
  assert.match(ano.texto, /concluiu 9 entregas/);
  assert.match(perguntar('Qual a agenda de entregas da saúde?').texto, /^Na Secretaria de Saúde/);
  // O setor de Saúde não vê a Mobilidade, mesmo pedindo.
  const setor = perguntar('Quais entregas da mobilidade estão atrasadas?', { areasPerfil: ['saude'] });
  assert.match(setor.texto, /^Na Secretaria de Saúde/);
  assert.doesNotMatch(setor.texto, /Recapeamento/);
});

test('card "vem aí": a próxima entrega no prazo, nunca uma em risco', () => {
  const r = perguntar('Faça um card para as redes com a próxima entrega');
  assert.equal(r.arquivo.params.modelo, 'entrega');
  const e = M.entregas.lista().find((x) => x.id === r.arquivo.params.alvo);
  assert.equal(e.situacao, 'no_prazo');
  const card = M.cardMaia(r.arquivo.params);
  assert.equal(card.campos.selo, 'VEM AÍ');
  assert.match(card.svg, /VEM AÍ/);
  // O card da última entrega continua o de antes.
  assert.equal(perguntar('Faça um card para as redes sobre a última entrega').arquivo.params.alvo, 'cq-06');
});

test('briefing do bairro: o que foi entregue e o que vem por aí', () => {
  const txt = JSON.stringify(M.montarArquivoMaia({ modelo: 'briefing', params: { bairro: 'centro' } }));
  assert.match(txt, /Entregue: Recapeamento da Av. Central/);
  assert.match(txt, /Atenção: Teatro Municipal/);
});

test('Resumo da semana: "vem aí" traz as entregas dos próximos 7 dias, no recorte', () => {
  const r = M.resumoDaSemana({ areas: [] });
  assert.deepEqual([...r.vemAi.map((e) => e.id)], ['obra:recape-dourada', 'obra:galeria-xv']);
  assert.equal(M.resumoDaSemana({ areas: ['saude'] }).vemAi.length, 0);
});

test('telão: cena das entregas segue o filtro e é pulada sem nada no recorte', () => {
  const c = M.cenasTelao.find((x) => x.id === 'entregas');
  const m = c.montar({ dados: {} });
  assert.match(m.titulo, /^1 entrega prevista em 30 dias, 9 precisam de atenção$/);
  assert.match(m.html, /Coleta seletiva no Jardim das Flores/);
  const so = (area) => ({ desempenho: { secretarias: [{ area, noFiltro: true }] } });
  assert.equal(c.disponivel(so('seguranca')), false);
  assert.equal(c.montar({ dados: so('seguranca') }), null);
});

test('relatórios: seção de entregas na secretaria e no bairro, com as entregues do período', () => {
  const sec = M.montarRelatorio(mStore, { tipo: 'secretaria', alvo: 'educacao', periodo: '30' }).secoes.find((s) => s.id === 'entregas');
  const titulos = sec.linhas.map((l) => l[0]);
  assert.ok(titulos.includes('Escola Alto da Serra climatizada'), 'entregue há 18 dias');
  assert.ok(!titulos.includes('Matrícula 100% online'), 'entregue em fevereiro: fora dos 30 dias');
  assert.ok(titulos.includes('CMEI Vila Nova · ampliação (120 vagas)'));
  assert.match(sec.linhas.find((l) => l[0].startsWith('CMEI'))[3], /^Parada \(sem avanço há 77 dias\)$/);
  const ano = M.montarRelatorio(mStore, { tipo: 'secretaria', alvo: 'educacao', periodo: '12m' }).secoes.find((s) => s.id === 'entregas');
  assert.ok(ano.linhas.some((l) => l[0] === 'Matrícula 100% online'));
  const bairro = M.montarRelatorio(mStore, { tipo: 'bairro', alvo: 'centro', periodo: '30' }).secoes.find((s) => s.id === 'entregas');
  assert.deepEqual([...bairro.colunas], ['Entrega', 'Secretaria', 'Data', 'Situação']);
  assert.ok(bairro.linhas.some((l) => l[0] === 'Teatro Municipal · restauro' && l[1] === 'Secretaria de Obras e Infraestrutura'));
});

test('relatório de entregas: ids fixos e os mesmos números da agenda (cidade, bairro e recorte de pasta)', () => {
  const rel = (extra) => M.montarRelatorio(mStore, Object.assign({ tipo: 'entregas', alvo: '-', periodo: '90' }, extra));
  const r = rel();
  // Contrato: os ids viram rota (/sem:) e não mudam de nome.
  assert.deepEqual([...r.kpis.map((k) => k.id)], ['entregues', 'a-entregar', 'proximas-90', 'fora-do-prazo', 'no-prazo', 'inauguracoes']);
  assert.deepEqual([...r.secoes.map((s) => s.id)], ['entregues', 'proximas', 'fora-do-prazo', 'inauguracoes', 'remarcacoes', 'por-secretaria']);
  const json = JSON.stringify(r);
  assert.ok(!json.includes('undefined') && !json.includes('NaN'));
  const res = M.entregas.resumo();
  const kpi = (x, id) => x.kpis.find((k) => k.id === id).valor;
  assert.equal(kpi(r, 'fora-do-prazo'), String(res.atencao.length));
  assert.equal(kpi(r, 'proximas-90'), String(res.proximas90.length));
  assert.deepEqual([...r.secoes.find((s) => s.id === 'fora-do-prazo').linhas.map((l) => l[0])], [...res.atencao.map((e) => e.titulo)]);
  // Bairro como alvo e pasta como recorte: os mesmos filtros da agenda.
  const centro = rel({ alvo: 'centro' });
  assert.match(centro.titulo, /Centro$/);
  assert.equal(kpi(centro, 'a-entregar'), String(M.entregas.lista({ bairro: 'centro' }).filter((e) => e.situacao !== 'entregue').length));
  const saude = rel({ secretarias: ['saude'] });
  assert.deepEqual([...saude.filtros.areas], ['saude']);
  assert.ok(saude.secoes.find((s) => s.id === 'por-secretaria').linhas.every((l) => l[0] === 'Secretaria de Saúde'));
  // Gravidade e mês anterior não valem para entregas.
  assert.equal(rel({ gravidades: ['critica'], comparar: true, periodo: '30' }).filtros.grav, null);
  assert.equal(rel({ comparar: true, periodo: '30' }).filtros.comparar, false);
});

test('rota do relatório de entregas: bairro ou cidade, recorte de pasta, sem gravidade', () => {
  const R = carregar('data.js', 'rotas.js');
  assert.deepEqual({ ...R.lerRota('#/relatorios/entregas/-/90') }, { tela: 'relatorios', tipo: 'entregas', alvo: '-', periodo: '90' });
  assert.equal(R.lerRota('#/relatorios/entregas/centro/30').alvo, 'centro');
  assert.equal(R.lerRota('#/relatorios/entregas/nao-existe/30').alvo, '-');
  const r = R.lerRota('#/relatorios/entregas/-/12m/sec:saude/grav:critica/cmp');
  assert.deepEqual([...r.secretarias], ['saude']);
  assert.equal(r.gravidades, undefined);
  assert.equal(r.comparar, undefined);
  assert.equal(R.hashDe({ tela: 'relatorios', tipo: 'entregas', alvo: '-', periodo: '90', secretarias: ['saude'] }), '#/relatorios/entregas/-/90/sec:saude');
});

test('Maia: "relatório de entregas" monta o relatório da agenda', () => {
  const r = perguntar('Gere um relatório de entregas');
  assert.equal(r.arquivo.params.tipo, 'entregas');
  assert.equal(perguntar('Gere um relatório de entregas do Centro').arquivo.params.alvo, 'centro');
});

// ---- Fase 3: confirmar, remarcar, inauguração, regra medida e widget público ----
const comRegistro = () => carregar({ cidade: 'media' }, ...DADOS, 'entregas-registro.js');

test('remarcar muda a data da própria obra: obras, entregas e situação dizem o mesmo', () => {
  const R = comRegistro();
  const reg = R.registroEntregas;
  assert.equal(reg.remarcar('obra:teatro-centro', { data: '2027-02-26', motivo: 'fornecedor', quemNome: 'Secretário' }).ok, true);
  const ob = R.obras.resumo().obras.find((o) => o.id === 'teatro-centro');
  const e = R.entregas.lista().find((x) => x.id === 'obra:teatro-centro');
  assert.equal(ob.previsaoAtual, '2027-02-26');
  assert.equal(e.dataAtual, '2027-02-26');
  assert.equal(ob.situacao, 'atrasada'); // passou da previsão do contrato
  assert.equal(e.situacao, 'atrasada');
  assert.ok(e.remarcada);
  assert.equal(e.registro.remarcacoes.length, 1);
  assert.equal(e.registro.remarcacoes[0].de, '2026-12-15');
  // Serviço escrito também: a data nova vale e a situação segue a regra das escritas.
  assert.equal(reg.remarcar('en-seletiva-flores', { data: '2026-11-30', motivo: 'outro', texto: 'Caminhão novo atrasou' }).ok, true);
  assert.equal(R.entregas.lista().find((x) => x.id === 'en-seletiva-flores').situacao, 'atrasada');
});

test('remarcar recusa data passada, a mesma data, sem motivo, "outro" sem texto e entrega já feita', () => {
  const reg = comRegistro().registroEntregas;
  assert.equal(reg.remarcar('obra:ciclovia-industrial', { data: '2026-01-01', motivo: 'chuva' }).motivo, 'data');
  assert.equal(reg.remarcar('obra:ciclovia-industrial', { data: '2026-12-10', motivo: 'chuva' }).motivo, 'mesma_data');
  assert.equal(reg.remarcar('obra:ciclovia-industrial', { data: '2026-12-20' }).motivo, 'motivo');
  assert.equal(reg.remarcar('obra:ciclovia-industrial', { data: '2026-12-20', motivo: 'outro' }).motivo, 'texto');
  assert.equal(reg.remarcar('cq-01', { data: '2027-01-01', motivo: 'chuva' }).motivo, 'entregue');
});

test('confirmar vale para a data de agora; remarcar depois desfaz a confirmação', () => {
  const R = comRegistro();
  const reg = R.registroEntregas;
  const ve = () => R.entregas.lista().find((x) => x.id === 'obra:ciclovia-industrial').registro;
  assert.equal(reg.confirmar('obra:ciclovia-industrial', {}).ok, true);
  assert.equal(ve().confirmada, true);
  reg.remarcar('obra:ciclovia-industrial', { data: '2026-12-22', motivo: 'chuva' });
  assert.equal(ve().confirmada, false);
});

test('inauguração: marcada entra na agenda do gabinete; desmarcada sai', () => {
  const R = comRegistro();
  const reg = R.registroEntregas;
  assert.equal(reg.inaugurar('obra:ciclovia-industrial', { dia: '2026-11-14', hora: '09:30', local: 'Parque Industrial' }).ok, true);
  assert.equal(reg.inaugurar('obra:ciclovia-industrial', { dia: '2026-11-14', hora: '25:00', local: 'x' }).motivo, 'hora');
  const inaug = reg.inauguracoes().map((x) => Object.assign({ titulo: 'Ciclovia do Parque Industrial' }, x));
  const agora = new Date('2026-11-05T10:00:00').getTime();
  const it = R.gestao.agenda(agora, { inauguracoes: inaug }).find((x) => x.tipo === 'inauguracao');
  assert.equal(it.titulo, 'Inauguração: Ciclovia do Parque Industrial');
  assert.equal(new Date(it.quando).getHours(), 9);
  assert.equal(reg.desmarcar('obra:ciclovia-industrial').ok, true);
  assert.equal(reg.inauguracoes().length, 0);
});

test('permissões: a secretaria remarca só na pasta; o prefeito marca a inauguração e não remarca', () => {
  const P = carregar('permissoes.js');
  const sec = P.PERFIS_SISTEMA.find((p) => p.id === 'secretario').permissoes;
  const geral = P.PERFIS_SISTEMA.find((p) => p.id === 'gestor_geral').permissoes;
  assert.equal(sec['entrega.remarcar'], 'pasta');
  assert.equal(sec['entrega.confirmar'], 'pasta');
  assert.equal(sec['entrega.inaugurar'], undefined);
  assert.equal(geral['entrega.inaugurar'], 'cidade');
  assert.equal(geral['entrega.remarcar'], undefined);
});

test('regra de fábrica "entrega em risco": desligada de fábrica; ligada, cria o alerta na pasta da obra', () => {
  const A = carregar({ cidade: 'media' }, ...DADOS, 'store.js');
  assert.equal(A.data.regras['entrega em risco'].disparos30d, 0);
  assert.equal(A.areaDoTipo('entrega em risco'), 'infraestrutura');
  const reg = A.criarRegrasAlerta();
  const s = A.criarStore(A.data, { regras: reg });
  assert.equal(s.avaliarRegras().filter((o) => o.tipo === 'entrega em risco').length, 0, 'desligada');
  assert.equal(reg.salvar('entrega em risco', { medir: true }).ok, true);
  const criadas = s.avaliarRegras().filter((o) => o.tipo === 'entrega em risco');
  const escola = criadas.find((o) => o.alvoMedido === 'entrega em risco|escola-lagoa');
  assert.ok(escola, 'a reforma da Escola Lagoa está 21 pontos abaixo do esperado');
  assert.equal(escola.area, 'educacao');
  assert.deepEqual([...escola.areasEnvolvidas], ['educacao']);
  // Cada alerta nasce na pasta da obra; um por bairro (o Teatro espera: a Galeria já abriu o do Centro).
  const pasta = Object.fromEntries(A.entregas.lista().filter((e) => e.origem.obra).map((e) => [e.origem.obra, e.area]));
  criadas.forEach((o) => assert.equal(o.area, pasta[o.alvoMedido.split('|')[1]], o.alvoMedido));
  assert.ok(!criadas.some((o) => o.alvoMedido === 'entrega em risco|teatro-centro'));
  assert.ok(!criadas.some((o) => o.alvoMedido === 'entrega em risco|ciclovia-industrial'), 'no ritmo: não dispara');
});

test('widget público: vem aí e entregues, sem "em risco" e com a data antiga da remarcada', () => {
  const W = carregar({ cidade: 'media' }, ...DADOS, 'contrato.js', 'embed/catalogo.js', 'widgets/base.js', 'widgets/entregas.js');
  const html = W.conteudoPublico.entregas.montar({});
  assert.doesNotMatch(html, /Em risco|esperado/);
  assert.match(html, /Teatro Municipal/);
  assert.match(html, /nova previsão: dezembro de 2026 \(era março de 2026\)/);
  assert.match(html, /Entregues recentemente/);
  const centro = W.conteudoPublico.entregas.montar({ bairro: 'centro' });
  assert.doesNotMatch(centro, /Ciclovia do Parque Industrial/);
  assert.match(centro, /Galeria pluvial/);
});

test('a marca da remarcada conta os dias de verdade, não a troca de mês do calendário', () => {
  const T = carregar({ cidade: 'media' }, ...DADOS, 'tela-entregas.js');
  assert.equal(T.textoRemarcada('2026-10-26', '2026-12-03'), '+38 dias'); // antes saía "+2 meses"
  assert.equal(T.textoRemarcada('2026-11-30', '2026-12-01'), '+1 dia');
  assert.equal(T.textoRemarcada('2026-03-10', '2026-12-10'), '+9 meses');
  assert.equal(T.textoRemarcada('2026-01-01', '2026-02-20'), '+2 meses'); // 50 dias
  assert.equal(T.textoRemarcada('2026-12-10', '2026-11-30'), '−10 dias'); // antecipada
});
