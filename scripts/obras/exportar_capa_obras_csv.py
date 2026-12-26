#!/usr/bin/env python3
"""Convierte la capa fija de obras (obras-professional.geojson) en el CSV que se importa
en Supabase (tabla core.obras_capa_import). Ver supabase/05 y 06.

Uso: python exportar_capa_obras_csv.py [geojson] [salida.csv]
"""
import csv, json, sys
from collections import Counter
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
src = Path(sys.argv[1]) if len(sys.argv) > 1 else repo / "artifacts/colon-3d/public/data/planos/obras-professional.geojson"
out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("obras_capa_import.csv")

fc = json.loads(src.read_text(encoding="utf-8"))
vistos: Counter = Counter()
with out.open("w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["clave", "fuente", "ano", "source_row_number", "legajo", "fecha", "ncp", "lon", "lat", "datos"])
    for f in fc["features"]:
        p = {k: v for k, v in (f.get("properties") or {}).items() if v not in ("", None)}
        coords = (f.get("geometry") or {}).get("coordinates") or [None, None]
        fuente = str(p.get("fuente_datos") or "")
        ano = str(p.get("ano") or "")
        srn = str(p.get("source_row_number") or "")
        base = f"{fuente}|{ano}|{srn}"
        vistos[base] += 1
        clave = base if vistos[base] == 1 else f"{base}|{vistos[base]}"
        w.writerow([clave, fuente, ano, srn, str(p.get("legajo_canonico") or ""),
                    str(p.get("fecha_de_visado") or ""), str(p.get("ncp_formatted") or p.get("ncp") or ""),
                    "" if coords[0] is None else coords[0], "" if coords[1] is None else coords[1],
                    json.dumps(p, ensure_ascii=False)])
print(f"{sum(vistos.values())} filas → {out}")
