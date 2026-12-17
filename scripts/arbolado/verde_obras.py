"""Agrega a verde_manzana.json las obras con visado 2019-2026 de cada manzana (por NCP → NCM).

Uso: python3 verde_obras.py obras-public.geojson verde_manzana.json
Campos agregados por manzana: ob (obras), obn (obra nueva), m2 (m² declarados a construir o relevados).
"""
import json, sys
obras_path, verde_path = sys.argv[1:3]
def num(x):
    try: return float(str(x).replace(",", "."))
    except ValueError: return 0.0
by = {}
for f in json.load(open(obras_path))["features"]:
    p = f["properties"]
    try: ano = int(p.get("ano") or 0)
    except ValueError: continue
    if p.get("row_kind") != "detail" or not p.get("ncp") or not 2019 <= ano <= 2026: continue
    b = by.setdefault(p["ncp"][:18], {"ob": 0, "obn": 0, "m2": 0.0})
    b["ob"] += 1
    if str(p.get("a_contruir_obra_nueva") or "").strip() not in ("", "0"): b["obn"] += 1
    b["m2"] += sum(num(p.get(k)) for k in ("m_a_construir_vivienda", "m_a_construir_local",
                                           "m_existentes_relevados_vivienda", "m_existentes_relevados_local"))
v = json.load(open(verde_path))
for k, m in v["manzanas"].items():
    b = by.get(k, {"ob": 0, "obn": 0, "m2": 0.0})
    m.update(ob=b["ob"], obn=b["obn"], m2=round(b["m2"]))
v["meta"]["obras"] = "Obras con visado 2019-2026 del registro de obras privadas (ob: total, obn: obra nueva, m2: m² declarados)."
json.dump(v, open(verde_path, "w"), separators=(",", ":"))
print(sum(1 for m in v["manzanas"].values() if m["ob"]), "manzanas con obras")
