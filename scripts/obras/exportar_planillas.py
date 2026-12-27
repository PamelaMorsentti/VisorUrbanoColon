#!/usr/bin/env python3
"""Exporta las planillas de Obras Privadas a dos CSV para Supabase:
  planilla_obras.csv     una fila por legajo (trámite)
  planilla_parcelas.csv  una fila por parcela del legajo (fila del Excel), con su ubicación

Los CSV tienen datos personales (propietario, profesionales): NO van al repositorio.

Uso: python exportar_planillas.py CARPETA_EXCEL CARPETA_SALIDA
  CARPETA_EXCEL contiene 'LISTADO PLANOS-DICIEMBRE-2024.xlsx' y 'LISTADO PLANOS-DICIEMBRE-2026.xlsm'.
"""
import csv, json, re, sys, datetime as dt
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import planillas as P

REPO = Path(__file__).resolve().parents[2]
ent, sal = Path(sys.argv[1]), Path(sys.argv[2])
sal.mkdir(parents=True, exist_ok=True)

# ── catastro para ubicar ─────────────────────────────────────────────────────
parc = json.loads((REPO / "artifacts/colon-3d/public/data/Parcela.geojson").read_text(encoding="utf-8"))["features"]
def centroide(g):
    ring = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    return sum(xs) / len(xs), sum(ys) / len(ys)
por_partida, por_gmp, por_mp = defaultdict(list), defaultdict(list), defaultdict(list)
for f in parc:
    p = f["properties"]; ncp = p.get("NCP")
    if not ncp or not f.get("geometry"): continue
    c = centroide(f["geometry"])
    obj = str(p.get("OBJETO") or "")
    m = re.fullmatch(r"I0*(\d+)", obj)
    if m: por_partida[int(m.group(1))].append((ncp, c))
    try:
        gru, manz, pc = int(p.get("GRU") or 0), int(p.get("NMANZ") or 0), int(p.get("NPARC") or 0)
        por_gmp[(gru, manz, pc)].append((ncp, c)); por_mp[(manz, pc)].append((ncp, c))
    except (TypeError, ValueError):
        pass

def ident(v):
    """Partidas y planos: Excel guardó "5.961" (miles con punto) como el decimal 5,961 → 5961."""
    if isinstance(v, float) and not v.is_integer():
        return str(int(round(v * 1000)))
    return v

def entero(v):
    v = ident(v)
    if v in (None, ""): return None
    if isinstance(v, (int, float)): return int(v)
    d = re.sub(r"[^\d]", "", str(v).split(",")[0] if re.search(r"\d,\d{1,2}$", str(v)) else str(v))
    return int(d) if d else None

def ubicar(f):
    pm = entero(f.get("partida_municipal"))
    manz, pc, gru = entero(f.get("manzana")), entero(f.get("parcela")), entero(f.get("concesion"))
    if pm and pm in por_partida:
        c = por_partida[pm]
        if len(c) == 1:
            return c[0][0], c[0][1], "partida_municipal"
        # una partida con varias parcelas: la que coincide con el número de parcela (y manzana) de la fila
        ok = [x for x in c if pc is not None and int(x[0][18:21]) == pc and (manz is None or int(x[0][12:16]) == manz)]
        if len(ok) == 1:
            return ok[0][0], ok[0][1], "partida_municipal_y_parcela"
        multiple = c[0]
    else:
        multiple = None
    if manz is not None and pc is not None:
        if gru is not None and len(por_gmp.get((gru, manz, pc), [])) == 1:
            c = por_gmp[(gru, manz, pc)][0]; return c[0], c[1], "grupo_manzana_parcela"
        if len(por_mp.get((manz, pc), [])) == 1:
            c = por_mp[(manz, pc)][0]; return c[0], c[1], "manzana_parcela"
    if gru is not None and pc is not None:
        cand = [x for x in por_gmp.items() if x[0][0] == gru and x[0][2] == pc and len(x[1]) == 1]
        if len(cand) == 1:
            c = cand[0][1][0]; return c[0], c[1], "grupo_parcela"
    if multiple:
        return multiple[0], multiple[1], "partida_municipal_multiple"
    return None, None, None

def txt(v):
    if v is None: return ""
    if isinstance(v, dt.datetime): return v.date().isoformat()
    if isinstance(v, float) and v.is_integer(): return str(int(v))
    return re.sub(r"\s+", " ", str(v)).strip()

def fecha(v):
    if isinstance(v, dt.datetime): return v.date().isoformat()
    if isinstance(v, str):
        m = re.search(r"(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})", v)
        if m:
            d, mo, a = map(int, m.groups()); a += 2000 if a < 100 else 0
            try: return dt.date(a, mo, d).isoformat()
            except ValueError: return ""
    return ""

def nro(v):
    x = P.num(v)
    return "" if x is None else (str(round(x, 3)).rstrip("0").rstrip(".") if "." in str(round(x, 3)) else str(x))

FUENTES = [("LISTADO PLANOS-DICIEMBRE-2024.xlsx", None), ("LISTADO PLANOS-DICIEMBRE-2026.xlsm", ["2025", "2026", "Observados"])]
OBRA_CAMPOS = ["clave", "fuente", "hoja", "anio", "estado", "tipo_registro", "legajo", "expediente", "ingreso", "condicion",
    "fecha_visado", "final_obra", "propietario", "establecimiento", "profesional", "direccion_obra", "estructura",
    "constructor", "tipo", "categoria", "categoria_hotelera", "monto", "derechos", "avance", "n_relevamiento",
    "n_prox_inaugurar", "n_a_construir", "n_ampliacion", "n_proyectado", "parcelas", "fila_desde", "fila_hasta"]
PARC_CAMPOS = ["obra_clave", "orden", "fila", "plano_mensura", "partida_provincial", "partida_municipal", "concesion",
    "ex_quinta", "manzana", "parcela", "zonificacion", "ubicacion", "m2_antecedente_vivienda", "m2_antecedente_local",
    "m2_relevado_vivienda", "m2_relevado_local", "m2_a_construir_vivienda", "m2_a_construir_local",
    "habitaciones_existente", "habitaciones_nuevo", "locales_existente", "locales_nuevo", "plazas_existente",
    "plazas_nuevo", "terreno", "fos", "fot", "observaciones", "continuacion_sin_combinar", "ncp", "lon", "lat",
    "ubicado_por", "datos"]
obras_out, parc_out = [], []
resumen = defaultdict(lambda: defaultdict(int))
for archivo, hojas in FUENTES:
    import openpyxl
    nombres = hojas or [h for h in openpyxl.load_workbook(ent / archivo, read_only=True).sheetnames if re.fullmatch(r"(19|20)\d\d", h)]
    for hoja in nombres:
        filas, cols = P.leer_planilla(ent / archivo, hoja)
        grupos = defaultdict(list)
        for f in filas: grupos[f["grupo"]].append(f)
        for g, fs in grupos.items():
            f0 = fs[0]
            leg = txt(f0.get("legajo"))
            datos_utiles = any(f.get(k) not in (None, "") for f in fs for k in
                ("expediente", "partida_municipal", "partida_provincial", "manzana", "ubicacion", "propietario",
                 "m2_antecedente_vivienda", "m2_relevado_vivienda", "m2_a_construir_vivienda", "m2_a_construir_local",
                 "m2_relevado_local", "m2_antecedente_local"))
            if not datos_utiles:
                resumen[hoja]["reservados_sin_datos"] += 1; continue
            tipo_reg = "antecedente" if leg.upper().startswith("ANTECEDENTE") else "tramite"
            estado = "en_tramite" if hoja == "Observados" else ("visado" if fecha(f0.get("fecha_visado")) else "sin_fecha_visado")
            anio = hoja if hoja.isdigit() else (fecha(f0.get("ingreso"))[:4] or "")
            clave = f"{archivo.split('-')[-1].split('.')[0]}|{hoja}|{f0['fila']}"
            obras_out.append({
                "clave": clave, "fuente": archivo, "hoja": hoja, "anio": anio, "estado": estado, "tipo_registro": tipo_reg,
                "legajo": "" if tipo_reg == "antecedente" else leg, "expediente": txt(f0.get("expediente")),
                "ingreso": fecha(f0.get("ingreso")), "condicion": txt(f0.get("condicion")),
                "fecha_visado": fecha(f0.get("fecha_visado")), "final_obra": fecha(f0.get("final_obra")),
                "propietario": txt(f0.get("propietario")), "establecimiento": txt(f0.get("establecimiento")),
                "profesional": txt(f0.get("proyecto")), "direccion_obra": txt(f0.get("direccion_obra")),
                "estructura": txt(f0.get("estructura")), "constructor": txt(f0.get("constructor")), "tipo": txt(f0.get("tipo")),
                "categoria": txt(f0.get("categoria")), "categoria_hotelera": txt(f0.get("categoria_hotelera")),
                "monto": nro(f0.get("monto")), "derechos": nro(f0.get("derechos")), "avance": txt(f0.get("avance")),
                "n_relevamiento": txt(f0.get("n_relevamiento")), "n_prox_inaugurar": txt(f0.get("n_prox_inaugurar")),
                "n_a_construir": txt(f0.get("n_a_construir")), "n_ampliacion": txt(f0.get("n_ampliacion")),
                "n_proyectado": txt(f0.get("n_proyectado")), "parcelas": len(fs),
                "fila_desde": fs[0]["fila"], "fila_hasta": fs[-1]["fila"]})
            resumen[hoja]["obras"] += 1; resumen[hoja]["parcelas"] += len(fs)
            if len(fs) > 1: resumen[hoja]["multi_parcela"] += 1
            for f in fs:
                ncp, c, por = ubicar(f)
                resumen[hoja]["ubicadas" if ncp else "sin_ubicar"] += 1
                crudo = {k: txt(v) for k, v in f.items() if k not in ("grupo",) and v not in (None, "")}
                parc_out.append({
                    "obra_clave": clave, "orden": f["parcela_n"], "fila": f["fila"],
                    **{k: txt(ident(f.get(k))) for k in ("plano_mensura", "partida_provincial", "partida_municipal")},
                    **{k: txt(f.get(k)) for k in ("concesion", "ex_quinta", "manzana", "parcela", "zonificacion",
                                                   "ubicacion", "observaciones")},
                    **{k: nro(f.get(k)) for k in ("m2_antecedente_vivienda", "m2_antecedente_local", "m2_relevado_vivienda",
                                                   "m2_relevado_local", "m2_a_construir_vivienda", "m2_a_construir_local",
                                                   "terreno", "fos", "fot")},
                    "habitaciones_existente": nro(f.get("habitaciones_existente")), "habitaciones_nuevo": nro(f.get("habitaciones_nuevo")),
                    "locales_existente": nro(f.get("locales_habitables_existente")), "locales_nuevo": nro(f.get("locales_habitables_nuevo")),
                    "plazas_existente": nro(f.get("plazas_existente")), "plazas_nuevo": nro(f.get("plazas_nuevo")),
                    "continuacion_sin_combinar": "true" if f.get("continuacion_sin_combinar") else "false",
                    "ncp": ncp or "", "lon": f"{c[0]:.7f}" if c else "", "lat": f"{c[1]:.7f}" if c else "",
                    "ubicado_por": por or "", "datos": json.dumps(crudo, ensure_ascii=False)})

for nombre, campos, filas in (("planilla_obras.csv", OBRA_CAMPOS, obras_out), ("planilla_parcelas.csv", PARC_CAMPOS, parc_out)):
    with open(sal / nombre, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=campos); w.writeheader(); w.writerows(filas)
tot = defaultdict(int)
for h, d in resumen.items():
    for k, v in d.items(): tot[k] += v
print(json.dumps({"total": tot, "por_hoja": {h: dict(d) for h, d in resumen.items()}}, ensure_ascii=False))
