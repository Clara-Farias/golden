"""Gera js/cidade-itapipoca.js: geografia (IBGE), regiões (CNEFE 2022), escolas municipais (INEP/escol.as + CNEFE) e fatos da cidade."""
import json
import os
import math
import re
import sys
import unicodedata

from shapely.geometry import Point, Polygon

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from raw_geo import LIMITE  # noqa: E402

regioes = json.load(open(os.path.join(AQUI, 'regioes.json')))

# Os 8 bairros escritos à mão (data*.js) viram bairros reais de Itapipoca de mesmo jeito (o id fica, o nome muda):
# o que já acontece neles (ocorrências, áreas de risco, histórico) continua coerente.
HERDEIRO = {
    'centro': 'centro',             # comércio, alagamento no Centro
    'cruzeiro': 'vila_nova',        # o bairro mais populoso
    'coqueiro': 'bela_vista',       # trânsito perto do Centro
    'flores': 'jardim_das_flores',  # Bairro das Flores
    'julho': 'parque_industrial',   # periferia nordeste, SAMU
    'baleia': 'porto_dourado',      # o litoral
    'madalenas': 'lagoa_azul',      # alagamento do Riacho das Almas
    'ladeira': 'alto_da_serra',     # encosta com risco de deslizamento
}
MOLDE = {
    'sao_sebastiao': 'bela_vista', 'boa_vista': 'bela_vista', 'sanharao': 'alto_da_serra', 'alto_alegre': 'vila_nova',
    'fazendinha': 'vila_nova', 'sao_francisco': 'jardim_das_flores', 'mourao': 'jardim_das_flores', 'urbano_teixeira': 'parque_industrial',
    'cacimbas': 'vila_nova', 'encruzilhada': 'parque_industrial', 'maranhao': 'lagoa_azul', 'violete': 'vila_nova',
    'area_nobre': 'bela_vista', 'nova_aldeota': 'jardim_das_flores', 'picos': 'alto_da_serra', 'vila_jardim': 'parque_industrial',
    'sede_rural_norte': 'lagoa_azul', 'sede_rural_sul': 'lagoa_azul', 'arapari': 'alto_da_serra', 'assuncao': 'alto_da_serra',
    'ipu_mazagao': 'lagoa_azul', 'marinheiros': 'porto_dourado', 'lagoa_das_merces': 'porto_dourado', 'barrento': 'lagoa_azul',
    'distrito_bela_vista': 'lagoa_azul', 'calugi': 'lagoa_azul', 'cruxati': 'lagoa_azul', 'deserto': 'lagoa_azul',
}
NOME_DISTRITO = {'05': 'Itapipoca (Sede)', '20': 'Arapari', '22': 'Ipu Mazagão', '25': 'Assunção', '27': 'Baleia', '30': 'Barrento',
                 '35': 'Bela Vista', '36': 'Calugi', '40': 'Cruxati', '47': 'Deserto', '49': 'Lagoa das Mercês', '50': 'Marinheiros'}
for r in regioes:
    real = r['id']
    r['real'] = real
    r['id'] = HERDEIRO.get(real, real)
    r['molde'] = r['id'] if real in HERDEIRO else MOLDE[real]
    r['distritoNome'] = NOME_DISTRITO[r['distrito']]
geo = {r['id']: Polygon([(x, y) for y, x in r['poligono']]) for r in regioes}

# ---------- escolas ----------
ACENTO = {
    'Joao': 'João', 'Jose': 'José', 'Antonio': 'Antônio', 'Sebastiao': 'Sebastião', 'Goncalves': 'Gonçalves', 'Gracas': 'Graças',
    'Assuncao': 'Assunção', 'Merces': 'Mercês', 'Teofilo': 'Teófilo', 'Otavio': 'Otávio', 'Verissimo': 'Veríssimo', 'Araujo': 'Araújo',
    'Isaias': 'Isaías', 'Anastacio': 'Anastácio', 'Eulampio': 'Eulâmpio', 'Pautilia': 'Pautília', 'Claudio': 'Cláudio', 'Pericles': 'Péricles',
    'Inacio': 'Inácio', 'Jeronimo': 'Jerônimo', 'Guimaraes': 'Guimarães', 'Magalhaes': 'Magalhães', 'Julia': 'Júlia', 'Paixao': 'Paixão',
    'Mulatao': 'Mulatão', 'Maceio': 'Maceió', 'Cunhata': 'Cunhatã', 'Xii': 'XII', 'Lucio': 'Lúcio', 'Mae': 'Mãe', 'Sao': 'São', 'Basica': 'Básica',
    'Educação': 'Educação', 'Joaquim': 'Joaquim', 'Vitoria': 'Vitória',
}
ESPECIAL = {
    '23209518': 'CEJA Padre Abelardo Ferreira Lima', '23201398': 'EEB Dom Paulo Eduardo de Andrade Pontes',
    '23564164': 'EEB Dr. Péricles Fernandes Teixeira', '23035927': 'EEB Dr. Geraldo Gomes de Azevedo', '23036311': 'EEB Prof. Pedro Teixeira Barroso',
    '23248807': 'EEB Monsenhor Antônio Tabosa Braga', '23038080': 'EEB Professora Maria das Mercês Gomes', '23035943': 'Creche Nossa Senhora das Graças',
    '23221780': 'Centro Educacional Maria Magalhães Viana Azevedo', '23262419': 'Creche Modelo da Ladeira', '23268000': 'EEB Santa Edwirgens',
    '23038110': 'EEB de Mulatão', '23038381': 'EEB de Maceió', '23564156': 'CEI Maria Dalva Pacheco Teixeira', '23262354': 'CEI Júlia Tabosa Mesquita',
    '23259914': 'CEI Francisca de Sousa Braga', '23258853': 'CEI Emanuel Neco Teixeira', '23275197': 'CEI Cláudio José Ribeiro da Costa',
    '23282576': 'CEI Ana Ione Braga Gomes', '23281294': 'CEI Dona Juranda', '23282177': 'CEI Francisco Jair Barroso Braga',
    '23282169': 'CEI Maria Esmeralda Montenegro Alves', '23273550': 'EEB Meu Doce Lar', '23281308': 'EEB Pio XII', '23283890': 'CEI João Coelho de Araújo',
    '23037369': 'EEB João Irineu da Silva', '23259906': 'EEB Indígena Curumim e Cunhatã', '23036176': 'EEB Luzia Rola Teixeira',
}


def nome_escola(inep, bruto):
    if inep in ESPECIAL:
        return ESPECIAL[inep]
    n = re.sub(r'\s+Eeb$', '', bruto.strip())
    n = ' '.join(ACENTO.get(p, p) for p in n.split())
    return f'EEB {n}'


def h(*xs):
    v = 2166136261
    for x in xs:
        for ch in str(x):
            v = ((v ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return v / 4294967296


def dentro_de(lat, lng):
    p = Point(lng, lat)
    for r in regioes:
        if geo[r['id']].contains(p):
            return r['id'], lat, lng
    # perto da borda (limites aproximados): vai para a região mais próxima, um pouco para dentro
    rid = min(geo, key=lambda k: geo[k].distance(p))
    g = geo[rid].buffer(-0.0004)
    from shapely.ops import nearest_points
    q = nearest_points(g, p)[0]
    return rid, round(q.y, 5), round(q.x, 5)


escolas = []
for linha in open(os.path.join(AQUI, 'escolas_raw.txt'), encoding='utf-8'):
    if linha.startswith('#') or not linha.strip():
        continue
    c = linha.rstrip('\n').split('|')
    inep, bruto, lat, lng, dist, fonte = c[0], c[1], float(c[2]), float(c[3]), c[4], c[5]
    mat, creche, pre, ai, af, eja, esp, noite = map(int, c[6:14])
    endereco = c[14]
    rid, lat, lng = dentro_de(lat, lng)
    so_infantil = (ai + af + eja) == 0
    # ---- simulados (demonstração): professores, capacidade, frequência, evasão, alfabetização, fila ----
    precisa = max(3, math.ceil(creche / 12 + pre / 18 + ai / 22 + af / 24 + eja / 28))
    s = h(inep)
    capacidade = int(round(mat * (1.06 + 0.2 * h(inep, 'cap')) / 5) * 5)
    freq = round(94 + 4 * h(inep, 'f'))
    evasao = None if so_infantil else round(0.6 + 3.0 * h(inep, 'e'), 1)
    alfa = round(78 + 16 * h(inep, 'a')) if ai else None
    fila = min(30, int(round(creche * 0.2 * h(inep, 'fila')))) if creche >= 40 else 0
    escolas.append({
        'id': f'esc-{inep}', 'inep': inep, 'nome': nome_escola(inep, bruto), 'tipo': 'cmei' if so_infantil else 'emef', 'bairroId': rid,
        'lat': lat, 'lng': lng, 'distrito': NOME_DISTRITO[dist], 'endereco': endereco.split(' / ')[0], 'posicao': fonte,
        'alunos': mat, 'etapas': {'creche': creche, 'pre': pre, 'iniciais': ai, 'finais': af, 'eja': eja, 'especial': esp}, 'noite': bool(noite),
        'capacidade': capacidade, 'professores': precisa, 'necessarios': precisa,
        'frequenciaPct': freq, 'evasaoPct': evasao, 'alfabetizacao3anoPct': alfa, 'fila': fila,
    })

por_inep = {e['inep']: e for e in escolas}


def ajustar(inep, **kw):
    e = por_inep[inep]
    for k, v in kw.items():
        if k == 'faltando':
            e['professores'] = e['necessarios'] - v
        else:
            e[k] = v


# Roteiro da demonstração: poucas escolas pedem atenção, cada uma por um motivo diferente (os números são simulados).
ajustar('23221780', faltando=5, evasaoPct=3.1)                       # Centro Educacional Maria Magalhães (1.180 alunos): professores
ajustar('23036192', id='emef-serra', faltando=2)                     # Ladeira: telhado (chamado ch-01)
ajustar('23259914', id='emef-lagoa', frequenciaPct=89, fila=46)      # Madalenas: sem água (oc-15, ch-02)
ajustar('23036311', id='emef-vn', evasaoPct=6.4, frequenciaPct=91)   # Cruzeiro: evasão nos anos finais
ajustar('23258853', id='cmei-vila-nova', fila=92)                    # CEI Emanuel Neco Teixeira: fila da creche
ajustar('23281308', id='emef-centro')                                # Pio XII: acessibilidade (ch-09)
ajustar('23210273', id='emef-jardim')                                # João Idálio Teixeira: manutenção elétrica
ajustar('23038322', id='emef-porto')                                 # Baleia: SPDA
ajustar('23036761', faltando=3, evasaoPct=7.2, frequenciaPct=90)     # Gerardo Mesquita (Assunção): serra, transporte
ajustar('23038110', faltando=2, evasaoPct=5.1)                       # Mulatão (Deserto)
ajustar('23201290', frequenciaPct=91, evasaoPct=4.6)                 # Sebastião Malaquias (Barrento)
ajustar('23035978', capacidade=580)                                  # João Araújo Teixeira: acima da capacidade
ajustar('23037563', faltando=1)                                      # Iracilda (Cruxati)
ajustar('23209909', alfabetizacao3anoPct=71)                         # Pautília (Assunção): alfabetização abaixo da meta

# ---------- saúde (posições do CNEFE 2022) ----------
SAUDE = {
    'hm': {'nome': 'Hospital e Maternidade São Vicente de Paulo', 'lat': -3.499553, 'lng': -39.587707},
    'hrl': {'nome': 'Hospital Regional de Itapipoca (Sesa)', 'lat': -3.4925, 'lng': -39.5955},
    'upa-centro': {'nome': 'UPA 24h Itapipoca', 'lat': -3.490568, 'lng': -39.589647},
    'samu': {'nome': 'Base do SAMU Itapipoca', 'lat': -3.482746, 'lng': -39.565298},
}
for k, v in SAUDE.items():
    rid, la, lo = dentro_de(v['lat'], v['lng'])
    v.update({'bairroId': rid, 'lat': la, 'lng': lo})

limite = [[float(p.split(',')[0]), float(p.split(',')[1])] for p in LIMITE.split(';')]

saida = {
    'limite': limite,
    'regioes': [{k: r[k] for k in ['id', 'nome', 'tipo', 'distrito', 'distritoNome', 'real', 'molde', 'centro', 'populacao', 'poligono']} for r in regioes],
    'escolas': escolas,
    'saude': SAUDE,
}

FATOS = {
    'populacao': 131123, 'populacaoFonte': 'IBGE, Censo 2022', 'populacaoEstimada2025': 138978,
    'areaKm2': 1596.225, 'densidade': 81.93, 'idhm': 0.640, 'idhmAno': 2010, 'mortalidadeInfantil': 11.47, 'mortalidadeInfantilAno': 2023,
    'gentilico': 'itapipoquense', 'aniversario': '31 de agosto', 'apelido': 'Cidade dos Três Climas', 'regiao': 'Litoral Oeste · Vale do Curu',
    'distanciaFortalezaKm': 130, 'distritos': 12, 'ibge': '2306405', 'crede': 'CREDE 2 · Itapipoca',
    'educacao': {'escolasEmAtividade': 118, 'escolasMunicipais': 97, 'matriculasBasica': 38441, 'matriculasMunicipais': sum(e['alunos'] for e in escolas),
                 'censo': 'Censo Escolar 2025 (INEP)', 'ideb': {'anosIniciais': 6.7, 'anosFinais': 5.7, 'ensinoMedio': 4.8, 'ano': 2025}},
    'saude': {'hospitalRegional': 'Hospital Regional de Itapipoca (HRI), estadualizado em nov/2025, 81 leitos'},
    'economia': {'empregosCalcados': 4860, 'calcadosFonte': 'O Povo, dez/2025'},
    'clima': {'quadraChuvosa': 'fevereiro a maio', 'recordeChuva': '264,8 mm em 28/01/2026 (5ª maior chuva da série da Funceme no Ceará)'},
}
saida['fatos'] = FATOS
saida['fontes'] = [
    'Limite municipal: IBGE, API de malhas (2306405).',
    'Bairros e distritos: limites aproximados a partir dos endereços do CNEFE 2022 (IBGE). Não são os limites oficiais.',
    'Escolas municipais (97): Censo Escolar 2025 (INEP), via escol.as; posição pelo CNEFE 2022 (IBGE).',
    'População por bairro/distrito: Censo 2022 (131.123) repartido pelos domicílios do CNEFE 2022.',
    'Professores, frequência, evasão, alfabetização, filas e todo o resto do painel: dados simulados de demonstração.',
]

js = ['(function (GC) {',
      '  // Itapipoca (CE): dados reais que a demonstração usa. Gerado em 03/12/2026 a partir de fontes públicas (ver GC.ITAPIPOCA.fontes).',
      '  // Lido por js/cidade.js (perfil "itapipoca"). Coordenadas em [lat, lng].',
      '  GC.ITAPIPOCA = ' + json.dumps(saida, ensure_ascii=False, separators=(',', ':')) + ';',
      '})(window.GC = window.GC || {});', '']
open(os.path.join(AQUI, '..', '..', 'js', 'cidade-itapipoca.js'), 'w', encoding='utf-8').write('\n'.join(js))
print('regiões', len(regioes), 'escolas', len(escolas), 'matrículas', FATOS['educacao']['matriculasMunicipais'])
print({k: (v['bairroId'], v['lat'], v['lng']) for k, v in SAUDE.items()})
from collections import Counter
print(Counter(e['bairroId'] for e in escolas).most_common(40))
print('posição:', Counter(e['posicao'] for e in escolas))
