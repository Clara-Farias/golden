"""Monta os polígonos de bairros (sede urbana) e distritos de Itapipoca a partir das grades do CNEFE 2022.

Saída: work/regioes.json  [{id, nome, tipo, distrito, poligono: [[lat,lng]...], centro: [lat,lng], populacao}]
"""
import json
import os
import re
import sys
from collections import Counter

import numpy as np
from scipy import ndimage
import shapely
from shapely.geometry import Polygon, box, Point
from shapely.ops import unary_union

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from raw_geo import LIMITE, DIST, URB, DIST_COD, URB_COD, DOMICILIOS  # noqa: E402

POP_CENSO = 131123  # IBGE, Censo 2022

limite = Polygon([(float(p.split(',')[1]), float(p.split(',')[0])) for p in LIMITE.split(';')])  # (lng, lat)
assert limite.is_valid, 'limite inválido'


def rle(texto, cols):
    linhas = []
    for row in texto.split('/'):
        out = []
        for ch, n in re.findall(r'([^\d])(\d*)', row):
            out.extend([ch] * (int(n) if n else 1))
        assert len(out) == cols, (len(out), cols, row[:40])
        linhas.append(out)
    return np.array(linhas)


def celula(r, c, lat0, lng0, s):
    return box(lng0 + c * s, lat0 - (r + 1) * s, lng0 + (c + 1) * s, lat0 - r * s)


def preencher(grade, dentro):
    """Células vazias (".") dentro da máscara recebem o rótulo da célula rotulada mais próxima."""
    vazio = grade == '.'
    _, (ii, jj) = ndimage.distance_transform_edt(vazio, return_indices=True)
    cheia = grade[ii, jj]
    cheia[~dentro] = '.'
    return cheia


def moda(grade, dentro, passes=2):
    """Filtro de maioria 3x3 (tira o serrilhado e as células soltas)."""
    g = grade.copy()
    R, C = g.shape
    for _ in range(passes):
        nova = g.copy()
        for r in range(R):
            for c in range(C):
                if not dentro[r, c]:
                    continue
                viz = [g[i, j] for i in range(max(0, r - 1), min(R, r + 2)) for j in range(max(0, c - 1), min(C, c + 2)) if g[i, j] != '.']
                m, n = Counter(viz).most_common(1)[0]
                if n >= 5 and m != g[r, c]:
                    nova[r, c] = m
        g = nova
    return g


def sem_ilhas(grade, dentro):
    """Cada rótulo fica com um pedaço só: os pedaços menores vão para o vizinho mais comum."""
    g = grade.copy()
    for _ in range(6):
        mudou = False
        for lab in sorted(set(g[dentro].tolist())):
            comp, n = ndimage.label(g == lab)
            if n <= 1:
                continue
            tam = ndimage.sum(np.ones_like(comp), comp, index=range(1, n + 1))
            maior = int(np.argmax(tam)) + 1
            for k in range(1, n + 1):
                if k == maior:
                    continue
                m = comp == k
                borda = ndimage.binary_dilation(m) & ~m & dentro
                viz = Counter(g[borda].tolist())
                viz.pop(lab, None)
                viz.pop('.', None)
                if viz:
                    g[m] = viz.most_common(1)[0][0]
                    mudou = True
        if not mudou:
            break
    return g


def poligonos(grade, lat0, lng0, s):
    geoms = {}
    R, C = grade.shape
    caixas = {}
    for r in range(R):
        for c in range(C):
            lab = grade[r, c]
            if lab == '.':
                continue
            caixas.setdefault(lab, []).append(celula(r, c, lat0, lng0, s))
    for lab, cx in caixas.items():
        geoms[lab] = unary_union(cx)
    return geoms


def maior_parte(g):
    if not g.is_valid:
        g = shapely.make_valid(g)
    if g.geom_type == 'GeometryCollection':
        g = unary_union([x for x in g.geoms if x.geom_type in ('Polygon', 'MultiPolygon')])
    if g.geom_type == 'MultiPolygon':
        g = max(g.geoms, key=lambda x: x.area)
    return Polygon(g.exterior)  # sem buracos: o app desenha só o anel externo


# ---------- distritos ----------
D_LAT0, D_LNG0, D_S = -3.070, -39.800, 0.005
dg = rle(DIST, 86)
R, C = dg.shape
dentro_d = np.array([[celula(r, c, D_LAT0, D_LNG0, D_S).intersects(limite) for c in range(C)] for r in range(R)])
dg = preencher(dg, dentro_d)
dg = moda(dg, dentro_d, passes=3)
dg = sem_ilhas(dg, dentro_d)
dist_geo = {DIST_COD[k]: v.intersection(limite) for k, v in poligonos(dg, D_LAT0, D_LNG0, D_S).items()}

# Cobertura sem buraco nem sobreposição: cada distrito é a parte dele dentro do limite.
nomes_d = ['05', '20', '22', '25', '27', '30', '35', '36', '40', '47', '49', '50']
cob = [dist_geo[k] for k in nomes_d]
cob = list(shapely.coverage_simplify(cob, tolerance=0.004))
dist_geo = {k: g for k, g in zip(nomes_d, cob)}

# ---------- sede urbana ----------
U_LAT0, U_LNG0, U_S = -3.450, -39.630, 0.001
ug = rle(URB, 100)
urbano = np.isin(ug, list(URB_COD.keys()))
# Mancha urbana: fecha os vãos entre quarteirões e preenche os buracos.
mancha = ndimage.binary_closing(urbano, structure=np.ones((3, 3)), iterations=2)
mancha = ndimage.binary_fill_holes(mancha | urbano)
mancha = ndimage.binary_opening(mancha, structure=np.ones((3, 3)))
comp, n = ndimage.label(mancha)
tam = ndimage.sum(np.ones_like(comp), comp, index=range(1, n + 1))
mancha = comp == (int(np.argmax(tam)) + 1)  # a cidade é uma mancha só
ug2 = np.where(urbano, ug, '.')
ug2 = preencher(ug2, mancha)
ug2 = moda(ug2, mancha, passes=2)
ug2 = sem_ilhas(ug2, mancha)
urb_raw = {URB_COD[k]: v for k, v in poligonos(ug2, U_LAT0, U_LNG0, U_S).items()}

pegada = unary_union(list(urb_raw.values()))
pegada = maior_parte(pegada.buffer(0.0006).buffer(-0.0006)).simplify(0.0004)
pegada = pegada.intersection(dist_geo['05'])
pegada = maior_parte(pegada)

nomes_u = list(urb_raw.keys())
cob_u = [maior_parte(urb_raw[k].intersection(pegada)) if not urb_raw[k].intersection(pegada).is_empty else None for k in nomes_u]
pares = [(k, g) for k, g in zip(nomes_u, cob_u) if g is not None and g.area > 0]
# fecha os vãos entre a pegada suavizada e as células: o que sobrar vai para o bairro vizinho mais próximo
resto = pegada.difference(unary_union([g for _, g in pares]))
if not resto.is_empty:
    partes = list(resto.geoms) if hasattr(resto, 'geoms') else [resto]
    d = dict(pares)
    for p in partes:
        if p.area < 1e-10:
            continue
        alvo = min(d, key=lambda k: d[k].distance(p))
        d[alvo] = unary_union([d[alvo], p])
    pares = list(d.items())
nomes_u = [k for k, _ in pares]
cob_u = [maior_parte(g.buffer(0)) for _, g in pares]
cob_u = list(shapely.coverage_simplify(cob_u, tolerance=0.00035, simplify_boundary=False))
urb_geo = {k: maior_parte(maior_parte(g)) for k, g in zip(nomes_u, cob_u)}
if 'guarani' in urb_geo:
    urb_geo['julho'] = maior_parte(unary_union([urb_geo['julho'], urb_geo.pop('guarani')]))
    DOMICILIOS['julho'] += DOMICILIOS.pop('guarani')
sr = shapely.make_valid(dist_geo['05'].difference(pegada))
CORTE = -3.4935
norte = sr.intersection(box(-40, CORTE, -39, -3.0))
sul = sr.intersection(box(-40, -4.0, -39, CORTE))
sede_norte, sede_sul = maior_parte(norte), maior_parte(sul)

# ---------- regiões ----------
NOME_U = {
    'centro': 'Centro', 'coqueiro': 'Coqueiro', 'sao_sebastiao': 'São Sebastião', 'boa_vista': 'Boa Vista', 'ladeira': 'Ladeira',
    'sanharao': 'Sanharão', 'alto_alegre': 'Alto Alegre', 'fazendinha': 'Fazendinha', 'sao_francisco': 'São Francisco', 'mourao': 'Mourão',
    'urbano_teixeira': 'Urbano Teixeira', 'cacimbas': 'Cacimbas', 'encruzilhada': 'Encruzilhada', 'cruzeiro': 'Cruzeiro', 'maranhao': 'Maranhão',
    'flores': 'Bairro das Flores', 'violete': 'Violete', 'madalenas': 'Madalenas', 'area_nobre': 'Área Nobre', 'nova_aldeota': 'Nova Aldeota',
    'picos': 'Picos', 'julho': 'Julho', 'vila_jardim': 'Vila Jardim',
}
NOME_D = {
    '05': ('sede_rural', 'Zona rural da Sede'), '20': ('arapari', 'Arapari'), '22': ('ipu_mazagao', 'Ipu Mazagão'), '25': ('assuncao', 'Assunção'),
    '27': ('baleia', 'Baleia'), '30': ('barrento', 'Barrento'), '35': ('distrito_bela_vista', 'Bela Vista'), '36': ('calugi', 'Calugi'),
    '40': ('cruxati', 'Cruxati'), '47': ('deserto', 'Deserto'), '49': ('lagoa_das_merces', 'Lagoa das Mercês'), '50': ('marinheiros', 'Marinheiros'),
}
total_dom = sum(DOMICILIOS.values())
pop = lambda chave: round(POP_CENSO * DOMICILIOS[chave] / total_dom / 10) * 10


def anel(g):
    g = maior_parte(shapely.set_precision(g, 0.00001))
    pts = [[round(y, 5), round(x, 5)] for x, y in list(g.exterior.coords)[:-1]]
    return pts


def centro(g):
    c = g.centroid
    if not g.contains(c):
        c = g.representative_point()
    # pólo de inacessibilidade aproximado: ponto interno mais longe da borda
    p = shapely.polylabel(g, tolerance=0.0002) if hasattr(shapely, 'polylabel') else c
    if g.contains(p):
        # meio-termo entre o centróide (visual) e o polo (garante folga da borda)
        m = Point((c.x + p.x) / 2, (c.y + p.y) / 2)
        c = m if g.buffer(-0.0003).contains(m) else p
    return [round(c.y, 5), round(c.x, 5)]


regioes = []
for k in NOME_U:
    g = urb_geo[k]
    regioes.append({'id': k, 'nome': NOME_U[k], 'tipo': 'bairro', 'distrito': '05', 'poligono': anel(g), 'centro': centro(g), 'populacao': pop(k)})
for cod, (rid, nome) in NOME_D.items():
    if cod == '05':
        an, as_ = sede_norte.area, sede_sul.area
        for g, rid2, nome2, fr in [(sede_norte, 'sede_rural_norte', 'Zona rural norte (Sede)', an / (an + as_)), (sede_sul, 'sede_rural_sul', 'Zona rural sul (Sede)', as_ / (an + as_))]:
            regioes.append({'id': rid2, 'nome': nome2, 'tipo': 'zona_rural', 'distrito': cod, 'poligono': anel(g), 'centro': centro(g), 'populacao': round(pop('d05') * fr / 10) * 10})
        continue
    g = maior_parte(dist_geo[cod])
    regioes.append({'id': rid, 'nome': nome, 'tipo': 'distrito', 'distrito': cod, 'poligono': anel(g), 'centro': centro(g),
                    'populacao': pop('d' + cod)})

# conferências
tot = sum(r['populacao'] for r in regioes)
print('regiões', len(regioes), 'população', tot)
for r in regioes:
    g = Polygon([(x, y) for y, x in r['poligono']])
    assert g.is_valid, r['id']
    if not g.contains(Point(r['centro'][1], r['centro'][0])):
        p = g.representative_point(); r['centro'] = [round(p.y, 5), round(p.x, 5)]
    assert g.contains(Point(r['centro'][1], r['centro'][0])), r['id']
    print(f"{r['id']:22s} {len(r['poligono']):4d} pts  área {g.area * 111.32 * 111.0:8.2f} km²  pop {r['populacao']}")
json.dump(regioes, open(os.path.join(AQUI, 'regioes.json'), 'w'), ensure_ascii=False)
