// Cópia fiel das regras de permissão de ANTES do catálogo (js/permissoes.js), tiradas de js/perfil.js,
// js/usuarios.js e js/personalizacao.js. Serve só ao tests/permissoes.test.js, que confere que os atalhos novos
// (GC.pode*) respondem igual a estas em todas as combinações. Não mude: é a referência.
function legado(GC) {
  const usuarioDe = (u) => (u !== undefined ? u : GC.usuarioAtual ? GC.usuarioAtual() : null);
  const nivelDe = (u) => { const x = usuarioDe(u); return x && x.nivel === 'unidade' ? 'unidade' : 'secretario'; };
  const delegadaA = (o, u) => {
    const x = usuarioDe(u);
    const oc = typeof o === 'string' ? (GC.storeAtual && GC.storeAtual.buscar(o)) : o;
    return !!(x && oc && oc.delegadoA === x.id);
  };
  const L = {};

  L.filtrarAcoesDoPerfil = function (acoes, o, p) {
    if (p.id === 'prefeito') return acoes;
    if (p.id === 'cidadao') return [];
    return o && o.area === p.area ? acoes.filter((x) => x === 'priorizar') : [];
  };

  L.podeIncorporarWidgets = (p) => !!p && p.id === 'prefeito';

  const ACOES_COBRANCA_PREFEITO = ['recobrar', 'decidir', 'ciente', 'decidir_recurso'];
  const ACOES_COBRANCA_SETOR = ['responder', 'pedir_prazo', 'encerrar'];
  L.podeNaCobranca = function (acao, c, p, u) {
    if (!p || !c) return false;
    if (p.id === 'prefeito') return ACOES_COBRANCA_PREFEITO.includes(acao);
    if (p.id !== 'setor' || !ACOES_COBRANCA_SETOR.includes(acao) || c.area !== p.area) return false;
    return nivelDe(u) === 'unidade' ? delegadaA(c.ocorrenciaId, u) : true;
  };

  const OPERACAO_DIRETOR = ['despachar', 'chegar', 'resolver'];
  L.podeOperar = function (acao, o, p, u) {
    if (!p || p.id !== 'setor' || !o || o.status === 'resolvida' || o.area !== p.area) return false;
    if (!(GC.TIPOS_OPERACAO || ['despachar', 'chegar', 'resolver', 'devolver', 'juntar', 'delegar']).includes(acao)) return false;
    if (nivelDe(u) === 'unidade') return OPERACAO_DIRETOR.includes(acao) && delegadaA(o, u);
    return true;
  };

  L.podePactuar = function (acao, area, p, u) {
    if (!p || !area) return false;
    if (p.id === 'prefeito') return acao === 'propor' || acao === 'aceitar';
    if (p.id !== 'setor' || p.area !== area || nivelDe(u) === 'unidade') return false;
    return ['propor', 'aceitar', 'plano', 'nota'].includes(acao);
  };

  const ACOES_REGRA = ['ver', 'criar', 'editar', 'pausar', 'restaurar', 'excluir', 'limites'];
  L.podeNaRegra = function (acao, regra, p) {
    if (!p || !regra || !ACOES_REGRA.includes(acao)) return false;
    if (p.id === 'prefeito') return true;
    if (p.id === 'setor') return acao !== 'excluir' && acao !== 'limites' && !!regra.area && regra.area === p.area;
    return false;
  };

  L.podeNaAjuda = function (acao, alvo, p) {
    if (!p || !alvo) return false;
    if (p.id === 'prefeito') return acao === 'determinar' || acao === 'arquivar';
    if (p.id !== 'setor' || nivelDe() === 'unidade') return false;
    if (acao === 'pedir') return alvo.status !== 'resolvida' && alvo.area === p.area;
    if (acao === 'aceitar' || acao === 'recusar') return alvo.para === p.area;
    if (acao === 'escalar') return alvo.de === p.area;
    if (acao === 'concluir') return alvo.de === p.area || alvo.para === p.area;
    return false;
  };

  const ACOES_DO_GABINETE = ['delegar', 'explicar', 'adiar', 'retomar', 'perguntar', 'lida', 'desfazer'];
  L.podeNaAcaoPrefeito = function (acao, alvo, p, u) {
    if (!p || !alvo) return false;
    const x = usuarioDe(u);
    if (acao === 'retornar') return alvo.tipo === 'delegacao' && alvo.estado === 'ativa' && !!x && alvo.para === x.id;
    if (p.id === 'prefeito') return ACOES_DO_GABINETE.includes(acao) && (!['delegar', 'explicar', 'adiar'].includes(acao) || alvo.status !== 'resolvida');
    if (p.id !== 'setor' || acao !== 'responder' || alvo.tipo !== 'explicacao' || alvo.area !== p.area) return false;
    return nivelDe(u) === 'unidade' ? delegadaA(alvo.ocorrenciaId, u) : true;
  };

  L.podeNaCrise = function (acao, areaTarefa, p) {
    if (p.id === 'prefeito') return true;
    if (p.id === 'setor') return (acao === 'avancar' || acao === 'responder') && areaTarefa === p.area;
    return false;
  };

  L.podeGerirUsuario = function (autor, alvo, acao = 'editar') {
    if (!autor || autor.ativo === false) return false;
    if (autor.perfil === 'prefeito') return !(alvo && alvo.id === autor.id && (acao === 'desativar' || acao === 'perfil'));
    if (autor.perfil !== 'setor') return false;
    if (acao === 'perfil') return false;
    if (!alvo) return acao === 'criar';
    if (alvo.perfil !== 'setor' || alvo.area !== autor.area) return false;
    return !(alvo.id === autor.id && acao === 'desativar');
  };

  L.niveisDoUsuario = function (u) {
    if (!u || u.ativo === false) return [];
    if (u.perfil === 'prefeito') return ['pessoal', 'prefeitura'];
    if (u.perfil === 'setor' && u.area) return ['pessoal', 'pasta'];
    return [];
  };
  L.podePersonalizar = function (u, nivel, campo = 'aparencia', config = null) {
    if (!L.niveisDoUsuario(u).includes(nivel)) return false;
    if (campo === 'marca') return nivel === 'prefeitura' && u.perfil === 'prefeito';
    if (nivel === 'pessoal' && config && config.prefeitura && config.prefeitura.permitirPessoal === false) return false;
    return true;
  };

  return L;
}

module.exports = { legado };
