# Itapipoca: de onde vêm os dados reais

Gera `js/cidade-itapipoca.js` (`GC.ITAPIPOCA`), lido por `js/cidade.js` no perfil `itapipoca`.

| O quê | Fonte | Arquivo |
|---|---|---|
| Limite do município | IBGE, API de malhas v3 (`/api/v3/malhas/municipios/2306405`, qualidade máxima), simplificado ~130 m | `raw_geo.py` (`LIMITE`) |
| Distritos (12) | Endereços do CNEFE 2022 (IBGE), distrito de cada endereço numa grade de 0,005° | `raw_geo.py` (`DIST`) |
| Bairros da sede (23) | Endereços urbanos do CNEFE 2022 (campo localidade) numa grade de 0,001° | `raw_geo.py` (`URB`) |
| População por região | Censo 2022 (131.123) repartido pelos domicílios particulares do CNEFE 2022 | `raw_geo.py` (`DOMICILIOS`) |
| 97 escolas municipais | Censo Escolar 2025 (INEP), via escol.as: nome, código INEP, matrículas por etapa, turno da noite | `escolas_raw.txt` |
| Posição de cada escola | CNEFE 2022 (estabelecimentos de ensino): pelo nome, pelo endereço ou pelo centro da localidade (coluna `fonte`) | `escolas_raw.txt` |
| Hospitais, UPA, SAMU | CNEFE 2022 (estabelecimentos de saúde); HRI no bairro Cacimbas (Sesa) | `gerar_js.py` (`SAUDE`) |

Os limites de bairros e distritos são **aproximados** (não são os oficiais da Prefeitura). Professores, frequência,
evasão, alfabetização, filas e todas as ocorrências continuam simulados.

## Regerar

```
pip install shapely scipy numpy
python3 geo_build.py   # grava regioes.json (polígonos, centros, população)
python3 gerar_js.py    # grava ../../js/cidade-itapipoca.js
node --test tests/cidades.test.js
```

`gerar_js.py` também decide: qual bairro real herda cada bairro escrito à mão da Vila Dourada (`HERDEIRO`), o molde dos
outros (`MOLDE`), os nomes das escolas com acento (`ACENTO`, `ESPECIAL`) e as poucas escolas que pedem atenção no
roteiro da demonstração (`ajustar(...)`).

Com a lista oficial da Secretaria (endereços e coordenadas das escolas, limites dos bairros), basta trocar
`escolas_raw.txt` e as grades de `raw_geo.py` e rodar de novo.
