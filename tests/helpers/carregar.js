const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Executa arquivos de js/ num contexto isolado (como o navegador faria) e devolve window.GC.
function carregar(...arquivos) {
  // Primeiro argumento opcional { cidade: 'pequena' | 'grande', hoje } força a cidade de js/cidade.js e o dia do relógio.
  const opcoes = typeof arquivos[0] === 'object' ? arquivos.shift() : {};
  // { hoje: 'aaaa-mm-dd' } muda o "hoje" do relógio; sem ele, os testes rodam no dia em que os dados foram escritos.
  const GC = { hojeForcado: opcoes.hoje || '2026-11-05' };
  if (opcoes.cidade) GC.cidadeForcada = opcoes.cidade;
  const ctx = { window: { GC }, console, URL, URLSearchParams };
  vm.createContext(ctx);
  if (!arquivos.includes('relogio.js')) arquivos.unshift('relogio.js');
  // Os prazos (js/prazos.js) vêm logo depois do relógio, como no index.html: store, cobranças, ajudas e caixa os leem.
  if (!arquivos.includes('prazos.js')) arquivos.splice(arquivos.indexOf('relogio.js') + 1, 0, 'prazos.js');
  // O catálogo de permissões (GC.pode) não depende de nada e vem antes de quem decide permissão, como no <head>.
  if (!arquivos.includes('permissoes.js')) arquivos.splice(1, 0, 'permissoes.js');
  // Os perfis criados pelo gestor (js/perfis-acesso.js) logo depois; sem localStorage, a lista começa vazia.
  if (!arquivos.includes('perfis-acesso.js')) arquivos.splice(arquivos.indexOf('permissoes.js') + 1, 0, 'perfis-acesso.js');
  // Arquivos que se registram num catálogo vêm junto com quem tem o catálogo, como no index.html:
  // os temas da IA (js/ia/) com o motor, as cobranças com o store e os widgets de domínio (js/widgets/, base.js primeiro) com visualizacoes.js.
  const pasta = (p) => fs.readdirSync(path.join(__dirname, '..', '..', 'js', p)).filter((f) => f.endsWith('.js')).sort().map((f) => `${p}/${f}`);
  const JUNTO = {
    // O tema da comunicação (js/ia/tema-comunicacao.js) lê o registro e as pautas: vêm junto, como no index.html.
    'ia-roteiro.js': () => [...['data-comunicacao.js', 'comunicacao-maia.js', 'comunicacao-arte.js', 'comunicacao.js'].filter((f) => !arquivos.includes(f)), ...pasta('ia')],
    // A cobrança tem registro próprio (js/cobrancas.js), que o store consulta: no index.html vem logo depois.
    // As regras de alerta (js/regras-alerta.js) também: sem localStorage, cada store cria o próprio registro.
    'store.js': () => ['cobrancas.js', 'regras-alerta.js'].filter((f) => !arquivos.includes(f)),
    // O calendário sazonal lê as séries das secretarias: no index.html vem logo depois de data-secretarias.js.
    'data-secretarias.js': () => (arquivos.includes('data-sazonal.js') ? [] : ['data-sazonal.js', 'sazonal-registro.js']),
    // O registro do calendário (o que o gestor mudou nas temporadas) vem logo depois do motor, como no index.html.
    'data-sazonal.js': () => (arquivos.includes('sazonal-registro.js') ? [] : ['sazonal-registro.js']),
    // Os modelos de gabinete (js/modelos-crise.js) vêm com o gabinete: o crise.js os lê na hora da chamada.
    // O modo de crise (js/modo-crise.js) também: a lógica dele lê os gabinetes.
    'crise.js': () => ['modelos-crise.js', 'modo-crise.js'].filter((f) => !arquivos.includes(f)),
    // Orçamento e contratos (js/data-orcamento.js, js/data-contratos.js): os adaptadores de GC.gestao (orçamento e
    // contratos) leem deles, então vêm junto com js/data-gestao.js.
    // A DEA (js/data-dea.js, js/dea-registro.js) também: a execução soma o que o registro reconheceu.
    'data-gestao.js': () => ['data-orcamento.js', 'data-contratos.js', 'data-licitacoes.js', 'data-dea.js', 'contratos-registro.js', 'orcamento-registro.js', 'dea-registro.js'].filter((f) => !arquivos.includes(f)),
    // As ordens com custo (js/ordens-custo.js) leem as demandas: vêm junto, como no index.html.
    'tarefas.js': () => (arquivos.includes('ordens-custo.js') ? [] : ['ordens-custo.js']),
    'visualizacoes.js': () => ['widgets/base.js', ...pasta('widgets').filter((f) => f !== 'widgets/base.js')],
  };
  // A agenda de entregas (js/data-entregas.js) vem logo antes de cidade.js, como no index.html.
  if (arquivos.includes('cidade.js') && !arquivos.includes('data-entregas.js')) arquivos.splice(arquivos.indexOf('cidade.js'), 0, 'data-entregas.js');
  // Itapipoca (js/cidade-itapipoca.js, dados reais) vem logo antes de cidade.js, e a troca de nomes dos textos
  // (js/cidade-textos.js) depois de tudo, como no index.html. Nas cidades fictícias as duas não mudam nada.
  if (arquivos.includes('cidade.js') && !arquivos.includes('cidade-itapipoca.js')) arquivos.splice(arquivos.indexOf('cidade.js'), 0, 'cidade-itapipoca.js');
  if (arquivos.includes('cidade.js') && !arquivos.includes('cidade-textos.js')) arquivos.push('cidade-textos.js');
  // A rede de Educação por dentro (js/educacao-rede.js) vem logo depois de cidade.js, como no index.html.
  if (arquivos.includes('cidade.js') && !arquivos.includes('educacao-rede.js')) arquivos.splice(arquivos.indexOf('cidade.js') + 1, 0, 'educacao-rede.js');
  // As matrículas (js/matriculas.js) logo depois, como no index.html.
  if (arquivos.includes('educacao-rede.js') && !arquivos.includes('matriculas.js')) arquivos.splice(arquivos.indexOf('educacao-rede.js') + 1, 0, 'matriculas.js');
  // E a rede escola a escola (js/educacao-escolas.js) depois das matrículas.
  if (arquivos.includes('matriculas.js') && !arquivos.includes('educacao-escolas.js')) arquivos.splice(arquivos.indexOf('matriculas.js') + 1, 0, 'educacao-escolas.js');
  const comJuntos = arquivos.flatMap((a) => (JUNTO[a] ? [a, ...JUNTO[a]()] : [a]));
  for (const arquivo of comJuntos) {
    const codigo = fs.readFileSync(path.join(__dirname, '..', '..', 'js', arquivo), 'utf8');
    vm.runInContext(codigo, ctx, { filename: arquivo });
  }
  return ctx.window.GC;
}

module.exports = { carregar };
