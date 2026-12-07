(function (GC) {
  // Arte das publicações (a imagem do card, js/ia/cards.js): modelo visual, fonte dos textos e imagem de fundo.
  // O padrão da Prefeitura mora na configuração da comunicação (GC.comunicacao.config().arte, só quem tem
  // comunicacao.configurar muda); cada publicação pode trocar na ficha (post.card.arte). As imagens de fundo enviadas
  // ficam num registro próprio (gc.comunicacaoFundos.<cidade>), fora do registro das publicações: cada imagem pesa.
  // Só lógica, sem DOM. Tela: js/tela-comunicacao.js (#/comunicacao/config e a seção "Arte" da ficha).

  // Modelos visuais (templates): a mesma moldura, com outra combinação de cores.
  GC.ESTILOS_ARTE = [
    { id: 'escuro', nome: 'Escuro da marca', descricao: 'Fundo na cor principal, texto branco.' },
    { id: 'claro', nome: 'Claro', descricao: 'Fundo claro, texto na cor principal.' },
    { id: 'destaque', nome: 'Cor de destaque', descricao: 'Fundo na cor de destaque, para o que precisa chamar atenção.' },
  ];
  // Fontes do aparelho: a imagem é um SVG que não carrega fonte da internet; o PNG baixado usa as mesmas.
  GC.FONTES_ARTE = [
    { id: 'marca', nome: 'Padrão da marca', familia: "Inter, 'Segoe UI', Arial, sans-serif" },
    { id: 'serifada', nome: 'Serifada', familia: "Georgia, 'Times New Roman', serif" },
    { id: 'estreita', nome: 'Estreita', familia: "'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', Arial, sans-serif" },
    { id: 'leve', nome: 'Leve', familia: "'Trebuchet MS', 'Segoe UI', Arial, sans-serif" },
  ];
  // Fundos de fábrica: o grafismo da marca (js/grafismo.js), desenhado na hora.
  GC.FUNDOS_ARTE_FABRICA = [
    { id: 'curvas-canto', nome: 'Curvas no canto' },
    { id: 'curvas', nome: 'Curvas na página' },
    { id: 'grade', nome: 'Grade do mapa' },
    { id: 'liso', nome: 'Liso' },
  ];
  GC.ARTE_PADRAO = { estilo: 'escuro', fonte: 'marca', fundo: 'curvas-canto' };
  GC.LIMITES_ARTE = { titulo: 80, chamada: 160, selo: 24, nomeFundo: 40, fundos: 8, tamanhoFundo: 700000 };

  const limpo = (t, max) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, max);
  const temId = (lista, id) => lista.some((x) => x.id === id);
  const fundoValido = (id) => temId(GC.FUNDOS_ARTE_FABRICA, id) || /^img:[\w-]+$/.test(String(id || ''));
  GC.fonteArte = (id) => (GC.FONTES_ARTE.find((f) => f.id === id) || GC.FONTES_ARTE[0]).familia;

  // O padrão da Prefeitura: o da configuração, senão o de fábrica.
  GC.artePadrao = function () {
    const c = GC.comunicacao && GC.comunicacao.config ? GC.comunicacao.config() : {};
    return GC.normalizarArte(c.arte || {}, GC.ARTE_PADRAO);
  };
  // Só ids que existem; o que faltar vem da base. Título, chamada e selo são do modelo "Título e chamada".
  GC.normalizarArte = function (a = {}, base = null) {
    const b = base || GC.artePadrao();
    const x = a || {};
    const out = {
      estilo: temId(GC.ESTILOS_ARTE, x.estilo) ? x.estilo : b.estilo,
      fonte: temId(GC.FONTES_ARTE, x.fonte) ? x.fonte : b.fonte,
      fundo: fundoValido(x.fundo) ? x.fundo : b.fundo,
    };
    ['titulo', 'chamada', 'selo'].forEach((k) => { const v = limpo(x[k], GC.LIMITES_ARTE[k]); if (v) out[k] = v; });
    return out;
  };

  // ---- imagens de fundo enviadas ----
  GC.criarFundosArte = function ({ armazenamento, chave = 'gc.comunicacaoFundos', agora = () => (GC.agora ? GC.agora() : Date.now()) } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k] || null, gravar: (k, v) => { memoria[k] = v; } };
    const ouvintes = [];
    const ler = () => { const v = A.ler(chave); return v && Array.isArray(v.fundos) ? v : { seq: 0, fundos: [] }; };
    let estado = ler();
    const gravar = () => A.gravar(chave, estado);
    const emitir = (tipo) => ouvintes.forEach((fn) => fn({ tipo }));
    return {
      chave,
      lista: () => (estado = ler()).fundos.map((f) => Object.assign({}, f)),
      buscar: (id) => { const f = (estado = ler()).fundos.find((x) => `img:${x.id}` === id || x.id === id); return f ? Object.assign({}, f) : null; },
      // src: data URL de imagem (já reduzida no navegador).
      adicionar(d = {}, quem = {}) {
        estado = ler();
        const src = String(d.src || '');
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(src)) return { ok: false, motivo: 'imagem' };
        if (src.length > GC.LIMITES_ARTE.tamanhoFundo) return { ok: false, motivo: 'grande' };
        if (estado.fundos.length >= GC.LIMITES_ARTE.fundos) return { ok: false, motivo: 'cheio' };
        estado.seq += 1;
        const f = { id: `f${estado.seq}`, nome: limpo(d.nome, GC.LIMITES_ARTE.nomeFundo) || `Imagem ${estado.seq}`, src, em: agora(), por: quem.id || null };
        estado.fundos.push(f);
        gravar();
        emitir('adicionar');
        return { ok: true, fundo: Object.assign({}, f) };
      },
      remover(id) {
        estado = ler();
        const antes = estado.fundos.length;
        estado.fundos = estado.fundos.filter((f) => f.id !== id && `img:${f.id}` !== id);
        if (estado.fundos.length === antes) return { ok: false, motivo: 'nao_encontrada' };
        gravar();
        emitir('remover');
        return { ok: true };
      },
      assinar: (fn) => { ouvintes.push(fn); return () => { const i = ouvintes.indexOf(fn); if (i >= 0) ouvintes.splice(i, 1); }; },
      recarregar: () => { estado = ler(); emitir('recarga'); },
    };
  };
  GC.ERROS_FUNDO_ARTE = {
    imagem: 'Escolha uma imagem JPG, PNG ou WebP.',
    grande: 'A imagem ficou grande demais mesmo reduzida. Tente outra.',
    cheio: `Já são ${GC.LIMITES_ARTE.fundos} imagens. Remova uma antes de enviar outra.`,
    nao_encontrada: 'Essa imagem já tinha sido removida.',
    permissao: 'Você não pode mudar as imagens de fundo.',
  };

  const ls = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  const chave = `gc.comunicacaoFundos.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.CHAVE_FUNDOS_ARTE = chave;
  GC.fundosArte = GC.criarFundosArte(ls ? {
    chave,
    armazenamento: {
      ler: (k) => { try { return JSON.parse(ls.getItem(k) || 'null'); } catch (e) { return null; } },
      gravar: (k, v) => { try { ls.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: fica na memória até recarregar */ } },
    },
  } : { chave });
  if (ls && typeof window.addEventListener === 'function') window.addEventListener('storage', (e) => { if (e.key === chave) GC.fundosArte.recarregar(); });
})(window.GC = window.GC || {});
