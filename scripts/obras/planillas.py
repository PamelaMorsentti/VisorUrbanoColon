#!/usr/bin/env python3
"""Lectura de las planillas de Obras Privadas (Excel) respetando su estructura real.

- Un legajo puede ocupar varias filas: una por parcela. Las columnas del legajo
  (legajo, expediente, ingreso, condición, fecha de visado...) están combinadas
  (celdas combinadas) sobre esas filas; cada fila trae su propia nomenclatura,
  partidas, superficies, FOS/FOT y observaciones.
- Los encabezados cambian entre años (2003-2014 vs 2019-2026) y en algunos años
  están corridos respecto de los datos: se detectan por contenido.

Uso como módulo: leer_planilla(ruta, hoja=None) -> list[dict] (una fila por parcela),
con 'grupo' (id del legajo dentro de la planilla) y 'fila' (número de fila de Excel).
"""
import re
import datetime as dt
import unicodedata
import openpyxl

def _n(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", s).strip().lower()

# patrón de encabezado (normalizado) -> clave
CLAVES = [
    (r"^legajo", "legajo"), (r"^expediente", "expediente"), (r"^ingreso", "ingreso"),
    (r"^condicion", "condicion"), (r"^plano de mensura", "plano_mensura"),
    (r"^partida provincial", "partida_provincial"), (r"^partida municipal", "partida_municipal"),
    (r"^concesion", "concesion"), (r"^ex-?quinta", "ex_quinta"), (r"^manzana", "manzana"),
    (r"^parcela", "parcela"), (r"^zonificacion", "zonificacion"), (r"^ubicacion", "ubicacion"),
    (r"^propietario", "propietario"), (r"^nombre del establecimiento", "establecimiento"),
    (r"^proyecto", "proyecto"), (r"^direccion de obra", "direccion_obra"), (r"^estructura", "estructura"),
    (r"^constructor", "constructor"),
    (r"^(relevamiento|inaugurados)", "n_relevamiento"), (r"^prox a inaugurar", "n_prox_inaugurar"),
    (r"^(a con(s)?truir|en construccion)", "n_a_construir"), (r"^(ampliacion|en ampliacion)", "n_ampliacion"),
    (r"^(proyectado|en proyecto)", "n_proyectado"),
    (r"^tipo", "tipo"), (r"^cat \(", "categoria_hotelera"),
    (r"^(cantidad de habitaciones|n\* de habitaciones)", "habitaciones"),
    (r"^locales de 1", "locales_habitables"), (r"^(n. de plazas|n\* de plazas)", "plazas"),
    (r"^m. existentes \(con antecedente", "m2_antecedente"), (r"^m. existentes \(relevados", "m2_relevado"),
    (r"^m. +\(a construir", "m2_a_construir"), (r"^terreno", "terreno"), (r"^f\. ?o\. ?s|^fos$", "fos"),
    (r"^f\. ?o\. ?t|^fot$", "fot"), (r"^categoria", "categoria"), (r"^monto de la inversion", "monto"),
    (r"^derechos de edificacion", "derechos"), (r"^observaciones", "observaciones"),
    (r"^fecha de visado", "fecha_visado"), (r"^final de obra", "final_obra"), (r"^avance de obra", "avance"),
]
SUB = {"vivienda": "vivienda", "local": "local", "existente": "existente", "existentes": "existente",
       "nuevas": "nuevo", "nuevos": "nuevo"}
MESES = {m: i + 1 for i, m in enumerate(["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
         "agosto", "septiembre", "octubre", "noviembre", "diciembre"])}
IDENTIDAD = ("legajo", "expediente", "ingreso", "condicion", "fecha_visado", "final_obra", "propietario_grupo")


def _fila_encabezado(ws):
    for r in range(1, 12):
        for c in range(1, 4):
            v = _n(ws.cell(r, c).value)
            if v in ("ano", "año") or v.startswith("ano"):
                return r
    return None


def mapa_columnas(ws, hr):
    """Devuelve {columna: clave} combinando las 3 filas de encabezado."""
    cols, padre = {}, None
    maxc = min(ws.max_column, 80)
    for c in range(1, maxc + 1):
        a = _n(ws.cell(hr, c).value)
        b = _n(ws.cell(hr + 1, c).value)
        s = _n(ws.cell(hr + 2, c).value)
        etiqueta = b or a
        clave = None
        for pat, k in CLAVES:
            if etiqueta and re.search(pat, etiqueta):
                clave = k
                break
        if clave is None and a in ("ano", "año"):
            clave = "ano"
        if clave is None and a == "mes":
            clave = "mes"
        if clave is None and a == "observaciones":
            clave = "observaciones"
        if clave in ("habitaciones", "locales_habitables", "plazas", "m2_antecedente", "m2_relevado", "m2_a_construir"):
            padre = clave
            sub = SUB.get(s)
            clave = f"{clave}_{sub}" if sub else clave
        elif clave is None and s in SUB and padre:
            clave = f"{padre}_{SUB[s]}"
        elif clave is not None:
            padre = None
        if clave:
            if clave in cols.values():
                clave = f"{clave}_{c}"
            cols[c] = clave
    return cols


def _es_anio(v):
    return isinstance(v, (int, float)) and 1960 <= v <= 2030 or (isinstance(v, str) and re.fullmatch(r"(19|20)\d\d", v.strip() or ""))


def _corregir_corrimiento(filas):
    """Planillas viejas: 'AÑO' trae el legajo, 'MES' el expediente, 'EXPEDIENTE' la fecha de ingreso."""
    def muestra(k):
        return [f[k] for f in filas if f.get(k) not in (None, "")][:60]
    ano, mes, exp = muestra("ano"), muestra("mes"), muestra("expediente")
    if ano and sum(1 for v in ano if not _es_anio(v)) > len(ano) * 0.6 and not any(f.get("legajo") for f in filas):
        for f in filas:
            f["legajo"], f["ano"] = f.get("ano"), None
    if mes and sum(1 for v in mes if isinstance(v, (int, float)) or (isinstance(v, str) and re.fullmatch(r"[\d.]{5,8}", v.strip()))) > len(mes) * 0.6 \
            and not any(f.get("expediente_real") for f in filas):
        for f in filas:
            if f.get("expediente") not in (None, "") and isinstance(f.get("expediente"), dt.datetime) and not f.get("ingreso"):
                f["ingreso"] = f["expediente"]
            f["expediente"], f["mes"] = f.get("mes"), None
    return filas


def leer_planilla(ruta, hoja=None):
    wb = openpyxl.load_workbook(ruta, data_only=True)
    ws = wb[hoja] if hoja else wb.worksheets[0]
    hr = _fila_encabezado(ws)
    if hr is None:
        return []
    cols = mapa_columnas(ws, hr)
    col_de = {k: c for c, k in cols.items()}
    # celdas combinadas: fila -> rango (por columna de identidad)
    merge_top = {}
    for m in ws.merged_cells.ranges:
        if m.max_row > m.min_row and m.min_row > hr + 1:
            for c in range(m.min_col, m.max_col + 1):
                for r in range(m.min_row, m.max_row + 1):
                    merge_top[(r, c)] = (m.min_row, m.max_row)
    ident_cols = [col_de[k] for k in ("legajo", "expediente", "ingreso", "condicion", "fecha_visado", "propietario", "ano", "mes") if k in col_de]
    filas = []
    primera = hr + 3
    for r in range(primera, ws.max_row + 1):
        f = {"fila": r}
        vacia = True
        for c, k in cols.items():
            v = ws.cell(r, c).value
            if (r, c) in merge_top and merge_top[(r, c)][0] != r:
                # celda combinada: el valor vale para todas sus filas (concesión, zona, ubicación...),
                # salvo números que no deben repetirse por parcela (superficies, indicadores, montos)
                if re.match(r"(m2_|terreno|fos|fot|habitaciones|locales|plazas|monto|derechos)", k):
                    v = None
                else:
                    v = ws.cell(merge_top[(r, c)][0], c).value
            if isinstance(v, str):
                v = v.strip() or None
            f[k] = v
            if v not in (None, "") and k not in ("ano", "mes"):
                vacia = False
        if vacia:
            continue
        # filas de totales o separadores
        texto = " ".join(str(v) for v in f.values() if isinstance(v, str)).lower()
        if re.search(r"\btotal(es)?\b", texto) and not f.get("partida_municipal") and not f.get("manzana"):
            continue
        # grupo: unión de los rangos combinados en columnas de identidad
        tops = [merge_top[(r, c)] for c in ident_cols if (r, c) in merge_top]
        f["_rango"] = (min(t[0] for t in tops), max(t[1] for t in tops)) if tops else (r, r)
        filas.append(f)
    filas = _corregir_corrimiento(filas)
    # asignar grupos: rangos combinados que se superponen = mismo legajo; además, una fila sin
    # ningún dato de identidad pero con datos de parcela continúa el legajo de la fila anterior
    # (planillas donde no se combinaron las celdas).
    IDENT = ("legajo", "expediente", "ingreso", "condicion", "fecha_visado", "propietario", "proyecto", "tipo",
             "establecimiento", "final_obra")
    PARCELA = ("partida_municipal", "partida_provincial", "plano_mensura", "manzana", "parcela", "concesion",
               "ex_quinta", "terreno", "m2_antecedente_vivienda", "m2_antecedente_local", "m2_relevado_vivienda",
               "m2_relevado_local", "m2_a_construir_vivienda", "m2_a_construir_local", "observaciones")
    grupo, fin = 0, -1
    for f in filas:
        a, b = f["_rango"]
        continua = grupo > 0 and not any(f.get(k) not in (None, "") for k in IDENT) \
            and any(f.get(k) not in (None, "") for k in PARCELA)
        if a > fin and not continua:
            grupo += 1
        f["continuacion_sin_combinar"] = bool(continua and a > fin)
        fin = max(fin, b)
        f["grupo"] = grupo
    # completar datos de identidad del grupo en todas sus filas
    por_grupo = {}
    for f in filas:
        por_grupo.setdefault(f["grupo"], []).append(f)
    for g, fs in por_grupo.items():
        for k in ("legajo", "expediente", "ingreso", "condicion", "fecha_visado", "final_obra", "mes", "ano",
                  "propietario", "establecimiento", "proyecto", "direccion_obra", "estructura", "constructor",
                  "tipo", "categoria", "monto", "derechos", "avance", "n_relevamiento", "n_a_construir",
                  "n_ampliacion", "n_proyectado", "zonificacion", "ubicacion"):
            vals = [f.get(k) for f in fs if f.get(k) not in (None, "")]
            if vals:
                for f in fs:
                    if f.get(k) in (None, ""):
                        f[k] = vals[0]
        for i, f in enumerate(fs):
            f["parcela_n"] = i + 1
            f["parcelas_en_legajo"] = len(fs)
            del f["_rango"]
    return filas, cols


def num(v):
    """Superficies y números: 3 decimales con punto o coma = decimal; sumas escritas se calculan."""
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return float(v)
    t = re.sub(r"\s+", "", str(v)).replace("m²", "").replace("m2", "")
    if re.fullmatch(r"[\d.,+\-*/()]+", t) and re.search(r"\d[+*/]", t):
        def tok(m):
            x = m.group(0)
            return str(num(x))
        expr = re.sub(r"[\d.,]+", tok, t)
        try:
            return round(float(eval(expr, {"__builtins__": {}}, {})), 3)
        except Exception:
            return None
    if "," in t and "." in t:
        t = t.replace(".", "").replace(",", ".") if t.rfind(",") > t.rfind(".") else t.replace(",", "")
    elif re.fullmatch(r"\d{1,3}(\.\d{3}){2,}", t):
        t = t.replace(".", "")
    else:
        t = t.replace(",", ".")
    try:
        return float(t)
    except ValueError:
        return None
