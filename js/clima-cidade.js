(function (GC) {
  // Pulso da cidade e clima (identidade v2, identidade-visual/proposta-v2.md, seção 2).
  // O Pulso (0 a 100) compara a carga de agora com o comum para aquele dia da semana e aquela hora: 50 é o comum.
  // Ele decide o clima: tranquila (abaixo de 40), normal (40 a 65) ou tensa (acima de 65). O clima muda a cor do
  // palco, o ritmo do movimento, a primeira frase do Início e o que a Maia diz (tokens.css: [data-clima]).
  //
  // Carga = abertas + 2 × urgência alta + 1 × fora do prazo (GC.PESOS_PULSO).
  // Comum = a carga típica do cenário (as ocorrências de partida, sem o fora do prazo, que é do momento) mais a
  // mediana do que o histórico simulado (js/linha-tempo.js) tinha aberto no mesmo dia da semana e na mesma hora,
  // nas últimas 8 semanas. O histórico simulado é pequeno perto do cenário; por isso a base do cenário entra na
  // conta (num produto de verdade, o comum seria só a mediana das 8 semanas reais).
  // A troca de clima não pisca: só vale quando o Pulso fica na faixa nova por 30 min (GC.CLIMA_PERMANENCIA_MIN).
  // Lógica pura em cima; a parte do navegador (no fim) põe data-clima no <html>. ?clima=tranquila|normal|tensa força.
  const MIN = 60000;
  const SEMANA = 7 * 24 * 60 * MIN;

  GC.CLIMAS = [
    { id: 'tranquila', nome: 'Tranquila', frase: 'A cidade está tranquila.', ate: 40 },
    { id: 'normal', nome: 'Normal', frase: 'A cidade está como sempre.', ate: 65 },
    { id: 'tensa', nome: 'Tensa', frase: 'A cidade está tensa.', ate: Infinity },
  ];
  GC.PESOS_PULSO = { aberta: 1, critica: 2, foraDoPrazo: 1 };
  GC.SEMANAS_PULSO = 8;
  GC.CLIMA_PERMANENCIA_MIN = 30;

  const fora = (o, t) => (t == null ? !!(GC.estourada && GC.estourada(o)) : o.status === 'encaminhada' && (t - o.criadaEm) / MIN > (o.prazoMin || Infinity));
  // Carga de uma lista de abertas. t (opcional): conta o fora do prazo naquele instante (histórico); sem t, agora.
  GC.cargaCidade = function (abertas, t, { comPrazo = true } = {}) {
    const P = GC.PESOS_PULSO;
    return (abertas || []).reduce((s, o) => s + P.aberta + (o.severidade === 'critica' ? P.critica : 0) + (comPrazo && fora(o, t) ? P.foraDoPrazo : 0), 0);
  };
  const mediana = (xs) => {
    if (!xs.length) return 0;
    const v = xs.slice().sort((a, b) => a - b);
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  };
  GC.medianaPulso = mediana;

  GC.climaDoPulso = (p) => GC.CLIMAS.find((c) => p < c.ate) || GC.CLIMAS[GC.CLIMAS.length - 1];
  // 50 = igual ao comum; o dobro do comum ou mais = 100.
  GC.pulsoCidade = function ({ carga, comum }) {
    if (!(comum > 0)) return carga > 0 ? 100 : 50;
    return Math.max(0, Math.min(100, Math.round((50 * carga) / comum)));
  };

  // A medida completa. ocorrencias: as da sessão (store.todas()); base: as de partida do cenário (data.ocorrencias).
  // Devolve { pulso, clima, nome, frase, carga, comum, abertas, comumAbertas, diferenca }.
  GC.medirPulso = function ({ data, ocorrencias, base, agora }) {
    const abertasAgora = (ocorrencias || []).filter((o) => o.status !== 'resolvida' && !o.falsoAlarme);
    const partida = (base || []).filter((o) => o.status !== 'resolvida');
    const cargaBase = GC.cargaCidade(partida, null, { comPrazo: false });
    const semanas = [];
    const abertasSemanas = [];
    if (data && GC.historicoEm && GC.abertasEm) {
      for (let k = 1; k <= GC.SEMANAS_PULSO; k++) {
        const t = agora - k * SEMANA;
        const hist = GC.abertasEm(t, [], GC.historicoEm(data, t, agora));
        semanas.push(GC.cargaCidade(hist, t));
        abertasSemanas.push(hist.length);
      }
    }
    const carga = GC.cargaCidade(abertasAgora);
    const comum = cargaBase + mediana(semanas);
    const comumAbertas = Math.round(partida.length + mediana(abertasSemanas));
    const pulso = GC.pulsoCidade({ carga, comum });
    const c = GC.climaDoPulso(pulso);
    return { pulso, clima: c.id, nome: c.nome, frase: c.frase, carga, comum, abertas: abertasAgora.length, comumAbertas, diferenca: abertasAgora.length - comumAbertas };
  };

  // Permanência: o clima só muda quando a faixa nova dura GC.CLIMA_PERMANENCIA_MIN. estado: { clima, candidato,
  // desde } (null na primeira medida: vale direto). Devolve o estado novo.
  GC.climaComPermanencia = function (estado, clima, agora) {
    if (!estado || !estado.clima) return { clima, candidato: null, desde: null };
    if (clima === estado.clima) return { clima, candidato: null, desde: null };
    if (estado.candidato !== clima) return { clima: estado.clima, candidato: clima, desde: agora };
    if (agora - estado.desde >= GC.CLIMA_PERMANENCIA_MIN * MIN) return { clima, candidato: null, desde: null };
    return estado;
  };
  // "↓ 14 do comum", "↑ 3 do comum" ou "No comum da hora".
  GC.textoDoComum = (m) => (!m || !m.diferenca ? 'No comum da hora' : `${m.diferenca < 0 ? '↓' : '↑'} ${Math.abs(m.diferenca)} do comum`);

  // ---------- navegador ----------
  if (typeof document === 'undefined' || !document.documentElement) return;
  const raiz = document.documentElement;
  const VALIDOS = GC.CLIMAS.map((c) => c.id);
  let forcado = null;
  try { const q = new URLSearchParams(window.location.search).get('clima'); if (VALIDOS.includes(q)) forcado = q; } catch (e) { /* sem URL */ }
  // A cidade ainda pode não ter carregado (no <head>): ?cidade= ou a última escolhida, como em js/personalizacao.js.
  const cidadeId = () => { if (GC.cidade) return GC.cidade.id; try { return new URLSearchParams(window.location.search).get('cidade') || localStorage.getItem('gc-cidade') || (window.location ? 'itapipoca' : 'media'); } catch (e) { return 'media'; } };
  const chave = () => `gc.clima.${cidadeId()}`;
  const lerEstado = () => { try { return JSON.parse(sessionStorage.getItem(chave())); } catch (e) { return null; } };
  const gravarEstado = (e) => { try { sessionStorage.setItem(chave(), JSON.stringify(e)); } catch (e2) { /* sem armazenamento */ } };
  let ultima = null;
  const ouvintes = [];

  function aplicar(clima) {
    if (raiz.dataset.clima === clima) return;
    raiz.dataset.clima = clima;
    ouvintes.forEach((f) => { try { f(clima); } catch (e) { /* ouvinte quebrado não para o clima */ } });
  }
  // Antes de desenhar: o último clima desta aba (ou o forçado), para não abrir num e trocar para outro.
  aplicar(forcado || (lerEstado() || {}).clima || 'normal');

  GC.climaCidade = {
    // Mede com a store e aplica (com a permanência). Chamado ao abrir e a cada passo da cidade (js/app/simulacao.js).
    atualizar(store, data) {
      if (!store || !store.todas) return ultima;
      const agora = GC.agora ? GC.agora() : Date.now();
      ultima = GC.medirPulso({ data: data || GC.data, ocorrencias: store.todas(), base: (data || GC.data || {}).ocorrencias, agora });
      const estado = GC.climaComPermanencia(lerEstado(), ultima.clima, agora);
      gravarEstado(estado);
      aplicar(forcado || estado.clima);
      return ultima;
    },
    // A medida mais recente (o Início e a Maia leem daqui) com o clima que está valendo na tela.
    medida() { return ultima ? Object.assign({}, ultima, { climaAtual: raiz.dataset.clima }) : null; },
    atual: () => raiz.dataset.clima || 'normal',
    // Demonstração: força um clima nesta aba (null volta ao medido).
    forcar(clima) { forcado = VALIDOS.includes(clima) ? clima : null; aplicar(forcado || (lerEstado() || {}).clima || 'normal'); },
    forcado: () => forcado,
    aoMudar(f) { ouvintes.push(f); },
  };
})(window.GC = window.GC || {});
