const test = require('node:test');
const assert = require('node:assert');
const { carregar } = require('./helpers/carregar');

// Mesma ordem do embed.html (sem icones.js: nos testes o ícone vira texto vazio).
const ARQUIVOS = ['data.js', 'data-alertas.js', 'data-equipes.js', 'data-leitos.js', 'data-seguranca.js', 'data-risco.js',
  'data-obras.js', 'data-educacao.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'data-social.js',
  'cidade.js', 'data-gestao.js', 'data-secretarias.js', 'contrato.js', 'embed/catalogo.js', 'widgets/base.js', 'widgets/coleta.js',
  'widgets/risco.js', 'widgets/leitos.js', 'widgets/obras.js', 'widgets/frota.js', 'widgets/medicamentos.js', 'widgets/sazonal.js', 'widgets/entregas.js'];
const embed = (cidade) => carregar(cidade ? { cidade } : {}, ...ARQUIVOS);
const EMOJI = /\p{Extended_Pictographic}/u;
// Dado que é da gestão, não do morador: famílias em risco, caminhão, metas, pagamento, multa, manutenção, compras.
const INTERNO = /famílias|caminhão C-|Caminhão S-|coletas no prazo|meta \d|pago|multa|preventiva|garagem|remanej|comprar|previsão da IA|estoque|\d+ d\b/i;
const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('o embed tem os widgets públicos, na ordem do catálogo, com nome e ícone', () => {
  const GC = embed();
  const lista = GC.widgetsPublicos();
  assert.strictEqual(lista.map((w) => w.id).join(','), 'coleta,frota,obras,risco,leitos,medicamentos,sazonal,entregas');
  lista.forEach((w) => {
    assert.ok(w.nome && w.descricao, `${w.id} sem nome ou descrição`);
    assert.notStrictEqual(w.icone, 'layout-grid', `${w.id} sem o ícone do catálogo`);
  });
});

test('todo widget público existe no catálogo do painel', () => {
  const painel = carregar('data.js', 'data-leitos.js', 'data-risco.js', 'data-obras.js', 'data-frota.js', 'data-coleta.js', 'data-medicamentos.js', 'contrato.js', 'visualizacoes.js');
  Object.keys(painel.conteudoPublico).forEach((id) => assert.ok(painel.WIDGETS.some((w) => w.id === id), id));
});

for (const cidade of ['pequena', 'media', 'grande']) {
  test(`cidade ${cidade}: versão pública monta sem atributos do painel, sem emoji e sem dado interno`, () => {
    const GC = embed(cidade);
    GC.widgetsPublicos().forEach((w) => {
      const html = w.montar({});
      // Cada valor das opções (bairro, UBS) também monta, sem dado interno.
      (w.opcoes || []).forEach((o) => o.valores().forEach((v) => {
        const h = w.montar({ [o.id]: v.id });
        assert.doesNotMatch(h, INTERNO, `${w.id} ?${o.id}=${v.id} com dado interno`);
        assert.match(h, new RegExp(`value="${escRe(GC.escaparHtml(v.id))}" selected`), `${w.id} não marcou ${v.id}`);
      }));
      assert.ok(html.length > 100, `${w.id} vazio`);
      assert.doesNotMatch(html, /data-camada|data-destaque|data-id=/, `${w.id} com atributo do mapa do painel`);
      assert.doesNotMatch(html, EMOJI, `${w.id} com emoji (use GC.widgetUtil.ic)`);
      assert.doesNotMatch(html, INTERNO, `${w.id} com dado interno`);
    });
  });
}

test('risco: na Vila Dourada há alerta de chuva forte com os bairros e o que fazer', () => {
  const GC = embed();
  const html = GC.conteudoPublico.risco.montar();
  assert.match(html, /Alerta de chuva forte/);
  const r = GC.risco.resumo(GC.data.ocorrencias);
  r.altas.forEach((a) => assert.ok(html.includes(GC.widgetUtil.nomeBairro(a.bairroId)), a.bairroId));
  assert.match(html, /Defesa Civil 199/);
  assert.match(html, /O que fazer/);
});

test('coleta: sem bairro pede a escolha; com bairro mostra dias por extenso e horário', () => {
  const GC = embed();
  assert.match(GC.conteudoPublico.coleta.montar({}), /Escolha o seu bairro para ver/);
  assert.match(GC.conteudoPublico.coleta.montar({ bairro: 'nao-existe' }), /Escolha o seu bairro para ver/);
  const centro = GC.conteudoPublico.coleta.montar({ bairro: 'centro' });
  assert.match(centro, /<option value="centro" selected>/);
  assert.match(centro, /Lixo comum<\/b>de segunda a sábado, das 19h à 1h/);
  assert.doesNotMatch(centro, /\b0\dh/, 'hora com zero à esquerda');
  // O Porto está com a rota atrasada (caminhão quebrado): o aviso aparece sem o motivo interno.
  const porto = GC.conteudoPublico.coleta.montar({ bairro: 'porto_dourado' });
  assert.match(porto, /A coleta está atrasada no seu bairro/);
  assert.doesNotMatch(porto, /quebrado/);
});

test('coleta: todo bairro de cada cidade tem dia de lixo comum ou diz que não passa', () => {
  for (const cidade of ['pequena', 'media', 'grande']) {
    const GC = embed(cidade);
    GC.data.bairros.forEach((b) => {
      const html = GC.conteudoPublico.coleta.montar({ bairro: b.id });
      assert.match(html, /Lixo comum<\/b>(de |segunda|terça|quarta|quinta|sexta|sábado|domingo|Não passa)/, `${cidade}/${b.id}`);
    });
  }
});

test('leitos: situação em palavras, sem percentual de ocupação, com o SAMU', () => {
  const GC = embed();
  const html = GC.conteudoPublico.leitos.montar();
  assert.doesNotMatch(html, /\d+\s?%/);
  assert.match(html, /Muito cheio|Cheio|Com vagas/);
  assert.match(html, /192/);
  GC.leitos.resumo().unidades.forEach((u) => assert.ok(html.includes(GC.escaparHtml(u.nome)), u.nome));
});

test('código para colar: URL absoluta com as opções e script que só aceita a origem do Atlas', () => {
  const GC = embed();
  const url = GC.urlEmbed('https://atlas.exemplo.gov.br/vila/embed.html', 'coleta', { bairro: 'centro', tema: '' });
  assert.strictEqual(url, 'https://atlas.exemplo.gov.br/vila/embed.html?w=coleta&bairro=centro');
  const codigo = GC.codigoEmbed({ url, titulo: 'Coleta "do" bairro' });
  assert.match(codigo, /<iframe src="https:\/\/atlas\.exemplo\.gov\.br\/vila\/embed\.html\?w=coleta&amp;bairro=centro"/);
  assert.match(codigo, /title="Coleta &quot;do&quot; bairro"/);
  assert.match(codigo, /e\.origin!=="https:\/\/atlas\.exemplo\.gov\.br"/);
  assert.match(codigo, /f\.contentWindow===e\.source/);
});

test('só o gestor geral pega o código do site, e copiar fica na auditoria', () => {
  const GC = carregar('data.js', 'perfil.js', 'auditoria.js');
  assert.strictEqual(GC.podeIncorporarWidgets({ id: 'prefeito' }), true);
  assert.strictEqual(GC.podeIncorporarWidgets({ id: 'setor', area: 'saude' }), false);
  assert.strictEqual(GC.podeIncorporarWidgets({ id: 'cidadao' }), false);
  assert.ok(GC.MATRIZ_PERMISSOES.some((l) => /site da Prefeitura/.test(l[0]) && l[1] && !l[2] && !l[3]));
  assert.ok(GC.ACOES_AUDITORIA.widget_site);
});

test('obras: situação em palavras, previsão por extenso e valor em milhões', () => {
  const GC = embed();
  const html = GC.conteudoPublico.obras.montar();
  assert.match(html, /Galeria pluvial da Rua XV/);
  assert.match(html, /nova previsão: novembro de 2026 \(era setembro de 2026\)/);
  assert.match(html, /contrato de R\$ 8,4 milhões · Construtora Serra Alta/);
  assert.match(html, /contrato de R\$ 1,9 milhão/);
  assert.match(html, /Entregue/);
  // Filtro por bairro: só as obras do Centro.
  const centro = GC.conteudoPublico.obras.montar({ bairro: 'centro' });
  assert.match(centro, /Teatro Municipal/);
  assert.doesNotMatch(centro, /Ginásio do Porto/);
});

test('remédios: sem UBS mostra a rede; com UBS mostra o que falta e onde ainda tem', () => {
  const GC = embed();
  assert.match(GC.conteudoPublico.medicamentos.montar(), /Como estão as farmácias das UBS/);
  const fs = GC.medicamentos.farmacias();
  const comFalta = fs.find((f) => f.rupturas.length);
  assert.ok(comFalta, 'a demonstração tem uma UBS com falta');
  const html = GC.conteudoPublico.medicamentos.montar({ ubs: comFalta.id });
  assert.match(html, /em falta nesta UBS/);
  const falta = comFalta.rupturas[0];
  const outras = fs.filter((f) => f.id !== comFalta.id && ['ok', 'atencao', 'excesso'].includes(f.itens.find((i) => i.id === falta.id).situacao));
  if (outras.length) {
    assert.match(html, /tem na /);
    outras.forEach((o) => assert.ok(html.includes(GC.escaparHtml(o.nome)), `diz que tem na ${o.nome}`));
  }
});

test('ônibus: só as linhas que passam no bairro escolhido, com a espera normal ao lado', () => {
  const GC = embed();
  const html = GC.conteudoPublico.frota.montar({ bairro: 'porto_dourado' });
  assert.match(html, /Linha 103/);
  assert.match(html, /Linha 105/);
  assert.doesNotMatch(html, /Linha 101/);
  assert.match(GC.conteudoPublico.frota.montar(), /cerca de 27 min \(o normal é 12 min\)/);
});

test('época do ano: as dicas do Portal do Cidadão, com o telefone da Prefeitura', () => {
  const GC = embed();
  const html = GC.conteudoPublico.sazonal.montar();
  GC.sazonal.paraCidadao().forEach((t) => assert.ok(html.includes(GC.escaparHtml(t.nome)), t.nome));
  assert.doesNotMatch(html, /\{tel\}/);
});
