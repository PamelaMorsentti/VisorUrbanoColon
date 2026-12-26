"""Quita nombres de personas (titulares, adjudicatarios, propietarios) de los datos versionados.

Uso: python3 scripts/privacidad/limpiar_nombres.py   (desde la raíz del repo; reescribe los archivos)

Criterio para el titular (NOMBRE): se conserva solo el titular institucional —Municipalidad, Estado
nacional o provincial, IAPV, organismos, empresas y entidades (S.A., S.R.L., cooperativas, clubes…),
"P.H." y "CALLE PUBLICA"— y se descarta siempre la parte que nombra a una persona
(p. ej. "MUNICIPALIDAD DE COLON / <persona>" → "MUNICIPALIDAD DE COLON"; "I.A.P.V. C/<persona>" → "I.A.P.V.").
Todo otro valor (personas, sucesiones, condominios) queda vacío.
"""
import csv, json, re, struct, unicodedata
from pathlib import Path

def _norm(s: str) -> str:
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper().strip()

MUNI = re.compile(r"^(M+UNICIP|HONORABLE CORPORACION MUNICIPALIDAD)")
IAPV = re.compile(r"^(I\.?\s*A\.?\s*P\.?\s*V\.?|IAPV|INSTITUTO AUTARQUICO DE PLANEAMIENTO)")
ESTADO = re.compile(r"^(ESTADO NACIONAL|SUPERIOR GOBIERNO|SUP\.? GOB|GOBIERNO DE|PROVINCIA DE ENTRE|PREFECTURA NAVAL|"
                    r"DIRECCION (NACIONAL|PROVINCIAL)|VIALIDAD|MINISTERIO|BANCO DE LA NACION|ENTE |CONSEJO GENERAL)")
ENTIDAD = re.compile(r"(\bS\.?\s?A\.?$|\bS\.?\s?A\.?\s|S\.?\s?R\.?\s?L|\bSRL\b|\bS\.?\s?C\.?\s?A\b|COOPERATIVA|ASOCIACION|"
                     r"\bCLUB\b|FUNDACION|\bIGLESIA\b|OBISPADO|ARZOBISPADO|PARROQUIA|SINDICATO|MUTUAL|CONSORCIO DE PROPIETARIOS|"
                     r"CENTRO DE ESTUDIOS|TELEFONICA|TELECOM)")
EXACTOS = {"P.H.", "PH", "P. H.", "CALLE PUBLICA"}
CORTE = re.compile(r"(\s*/\s*|\s+C\s*/|\s+ADJ\.?|\s+Y OTROS?\b|\s+C/)")

def limpiar_titular(v):
    if v is None:
        return None
    s = str(v).strip()
    if not s:
        return s
    u = _norm(s)
    if u in EXACTOS:
        return s
    if MUNI.match(u):
        resto = CORTE.split(u, maxsplit=1)[0]
        extra = re.search(r"\((BOMBEROS|PARQUE[^)]*)\)|BAL MUNICIPA|POSEE+DOR", resto)
        return "MUNICIPALIDAD DE COLON" + (f" {extra.group(0)}" if extra else "")
    if IAPV.match(u):
        out = "I.A.P.V."
        for k in ("ESPACIO VERDE", "PLAZOLETA"):
            if k in u:
                out += f" {k}"
        return out
    if ESTADO.match(u) or ENTIDAD.search(u):
        # Entidad: se corta cualquier agregado tras "/", "C/" o "ADJ." (puede nombrar a una persona).
        return CORTE.split(s, maxsplit=1)[0].strip()
    return None  # persona, sucesión, condominio: se descarta

# ── PDF de legajos de obras: "partida-legajo-año-<PROPIETARIO>-PM nnnn.pdf" ─────────────────────
def limpiar_pdf(v):
    s = str(v)
    if not s.startswith("PDF|"):
        return v
    pre, _, base = s.rpartition("|")
    partes = []
    for p in base.split("-"):
        p = p.strip()
        if not re.search(r"\d", p):
            continue  # segmento sin números: nombre del propietario
        p = re.sub(r"^.*?(?=(PM|PO|EXP)\s*\d)", "", p) if re.search(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}", p) else p
        partes.append(p.strip())
    ext = ".pdf" if base.lower().endswith(".pdf") and not (partes and partes[-1].lower().endswith(".pdf")) else ""
    return f"{pre}|{'-'.join(partes)}{ext}"

def geojson(path, campos_titular=(), campos_pdf=()):
    p = Path(path)
    g = json.loads(p.read_text(encoding="utf-8"))
    n = 0
    for f in g["features"]:
        pr = f.get("properties") or {}
        for k in campos_titular:
            if k in pr:
                nv = limpiar_titular(pr[k])
                if nv != pr[k]: n += 1
                pr[k] = nv
        for k in campos_pdf:
            if k in pr and pr[k] is not None:
                nv = limpiar_pdf(pr[k])
                if nv != pr[k]: n += 1
                pr[k] = nv
    txt = json.dumps(g, ensure_ascii=False, separators=(",", ":"))
    p.write_text(txt, encoding="utf-8")
    print(f"{path}: {n} valores modificados")

def dbf(path, campo="NOMBRE", encoding="latin1"):
    """Edita el campo en el lugar (no toca la geometría .shp)."""
    p = Path(path); b = bytearray(p.read_bytes())
    nrec, hlen, rlen = struct.unpack("<IHH", b[4:12])
    off, pos, ini, largo = 1, 32, None, None
    while b[pos] != 0x0D:
        nombre = b[pos:pos + 11].split(b"\0")[0].decode("ascii")
        flen = b[pos + 16]
        if nombre.upper() == campo: ini, largo = off, flen
        off += flen; pos += 32
    if ini is None:
        print(f"{path}: sin campo {campo}"); return
    n = 0
    for i in range(nrec):
        a = hlen + i * rlen + ini
        v = b[a:a + largo].decode(encoding, "replace").strip()
        nv = limpiar_titular(v) or ""
        if nv != v:
            n += 1
            b[a:a + largo] = nv.encode(encoding, "replace")[:largo].ljust(largo, b" ")
    p.write_bytes(bytes(b))
    print(f"{path}: {n} de {nrec} registros modificados")

def csv_columnas(path, columnas_titular=(), columnas_vaciar=(), fila_encabezado=0):
    p = Path(path)
    filas = list(csv.reader(p.read_text(encoding="utf-8", errors="replace").splitlines()))
    enc = filas[fila_encabezado]
    n = 0
    for nombre in list(columnas_titular) + list(columnas_vaciar):
        if nombre not in enc: continue
        j = enc.index(nombre)
        for r in filas[fila_encabezado + 1:]:
            if len(r) > j and r[j].strip():
                nv = "" if nombre in columnas_vaciar else (limpiar_titular(r[j]) or "")
                if nv != r[j]: n += 1
                r[j] = nv
    with p.open("w", encoding="utf-8", newline="") as fh:
        csv.writer(fh).writerows(filas)
    print(f"{path}: {n} celdas modificadas")

if __name__ == "__main__":
    D = "artifacts/colon-3d/public/data"
    for f in ("Parcela.geojson", "SuperP.geojson", "parcela_inundacion_cota10.geojson"):
        geojson(f"{D}/{f}", campos_titular=("NOMBRE",))
    for f in ("planos/obras-public.geojson", "planos/obras-professional.geojson"):
        geojson(f"{D}/{f}", campos_pdf=("source_row_number", "archivo_origen"))
    for f in ("attached_assets/Parcela_1776203826657.dbf", "attached_assets/SHP Octubre2025/Parcela.dbf",
              "attached_assets/SHP Octubre2025/SuperP.dbf"):
        dbf(f)
    csv_columnas(f"{D}/diagnostico_parcelas_iapv_oct2025.csv", columnas_titular=("NOMBRE", "NOMBRE_NORMALIZADO"))
    csv_columnas("_temporal/diseno_fuentes/LISTADO PLANOS-hasta-2026.xlsx - 2025(1).csv",
                 columnas_vaciar=("Propietario",), fila_encabezado=1)
