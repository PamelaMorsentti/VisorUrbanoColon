"""Zona 1 / Zona 2 de actividades económicas (Código Tributario, parte impositiva, Art. 225).
Uso: python zona_actividades.py DATA_DIR SALIDA.geojson"""
import json, sys
from shapely.geometry import shape, mapping, LineString, MultiLineString
import warnings; warnings.filterwarnings("ignore")
from shapely.ops import unary_union, transform
from pyproj import Transformer

D = sys.argv[1]
fw = Transformer.from_crs(4326, 32721, always_xy=True).transform
bw = Transformer.from_crs(32721, 4326, always_xy=True).transform
calles = json.load(open(f"{D}/Calle.geojson", encoding="utf-8"))["features"]
parc = json.load(open(f"{D}/Parcela.geojson", encoding="utf-8"))["features"]

def linea(*nombres):
    gs = [transform(fw, shape(f["geometry"])) for f in calles if (f["properties"]["CALLE"] or "") in nombres]
    return unary_union(gs)

U = linea("AVDA. GRAL. URQUIZA"); A = linea("12 DE ABRIL"); S = linea("SAN MARTIN")
P = linea("PRESIDENTE PERON"); Y = linea("A. PEYRET"); J = linea("J. J. PASO")
Q = linea("AVDA. QUIROS   SUR", "AVDA. QUIROS (N)"); PY = linea("AVDA. PAYSANDU")
B = linea("BVARD. L. GONZALEZ", "BVARD. SANGUINETTI")

def segmentos(g):
    out = []
    for l in getattr(g, "geoms", [g]):
        c = list(l.coords)
        out += list(zip(c[:-1], c[1:]))
    return out

def lado(segs, x, y, eje):
    """+1/-1 según de qué lado del segmento más cercano queda el punto.
    Los segmentos se orientan todos hacia `eje` (vector) para que el signo sea coherente."""
    best = None
    for (x1, y1), (x2, y2) in segs:
        dx, dy = x2 - x1, y2 - y1
        L2 = dx * dx + dy * dy or 1e-9
        t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L2))
        d = (x1 + t * dx - x) ** 2 + (y1 + t * dy - y) ** 2
        if best is None or d < best[0]:
            if dx * eje[0] + dy * eje[1] < 0: dx, dy = -dx, -dy
            best = (d, dx * (y - y1) - dy * (x - x1))
    return 1 if best[1] > 0 else -1

NE = (1, 1); SE = (1, -1)
sU, sS, sB, sY, sP = segmentos(U), segmentos(S), segmentos(B), segmentos(Y), segmentos(P)
lado_rio_B = lado(sB, *Q.centroid.coords[0], SE)   # lado de Quirós respecto del bulevar
lado_rio_P = lado(sP, *Y.centroid.coords[0], SE)

def entre_UyS(x, y):
    return lado(sU, x, y, NE) != lado(sS, x, y, NE) and lado(sB, x, y, SE) == lado_rio_B

def recortar(linea_, cond):
    partes = []
    for (a, b) in segmentos(linea_):
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if cond(*m): partes.append(LineString([a, b]))
    return unary_union(partes) if partes else LineString()

tramos = {
    "Urquiza (Quirós a Bv. González-Sanguinetti)": recortar(U, lambda x, y: lado(sB, x, y, SE) == lado_rio_B),
    "12 de Abril (Quirós a Bv. González-Sanguinetti)": recortar(A, lambda x, y: lado(sB, x, y, SE) == lado_rio_B),
    "San Martín": S, "Pte. Perón": P, "A. Peyret": Y, "J. J. Paso": J, "Av. Quirós": Q,
    "Paysandú (Peyret a Perón)": recortar(PY, lambda x, y: lado(sY, x, y, SE) != lado(sP, x, y, SE)),
}
# Camino Costero Norte (continuación de Peyret pasando Batalla de Cepeda) y Sur (de Ansaldi y Bernard
# al arroyo de la Leche): no están en la capa de calles; traza aproximada siguiendo el borde
# de las parcelas costeras. Se usa una tolerancia mayor.
def traza(pts): return transform(fw, LineString(pts))
COSTEROS = {
    "Camino Costero Norte (traza aproximada)": traza([(-58.14405,-32.20913),(-58.1458,-32.2050),(-58.1475,-32.2030),(-58.1488,-32.2010),(-58.1520,-32.2009)]),
    "Camino Costero Sur (traza aproximada)": traza([(-58.12948,-32.22662),(-58.1282,-32.2285),(-58.1276,-32.2300),(-58.1272,-32.2318),(-58.1262,-32.2334),(-58.1250,-32.2352)]),
}
TOL = {k: 20.0 for k in COSTEROS}
tramos.update(COSTEROS)
FRENTE = 12.0  # m desde el eje de calle hasta la línea municipal

out = []; cuenta = {"ZONA_1": 0, "ZONA_2": 0}
for f in parc:
    g = transform(fw, shape(f["geometry"]))
    if g.is_empty: continue
    motivos = []
    rp = g.representative_point()
    if entre_UyS(rp.x, rp.y) and g.area < 20000:
        motivos.append("Entre Urquiza y San Martín (transversales)")
    borde = g.boundary
    for nombre, l in tramos.items():
        t = TOL.get(nombre, FRENTE)
        if l.is_empty or g.distance(l) > t: continue
        if borde.intersection(l.buffer(t)).length >= 3:
            motivos.append("Frente a " + nombre)
    z = "ZONA_1" if motivos else "ZONA_2"
    cuenta[z] += 1
    if z == "ZONA_1":
        p = f["properties"]
        out.append({"type": "Feature", "geometry": mapping(transform(bw, g)),
                    "properties": {"zona": "Zona 1", "ncp": p.get("NCP"), "motivo": "; ".join(dict.fromkeys(motivos))}})

zona1 = unary_union([transform(fw, shape(o["geometry"])).buffer(FRENTE) for o in out]).buffer(-FRENTE + 1)
res = {"type": "FeatureCollection", "metadata": {
        "fuente": "Código Tributario Municipal de Colón, parte impositiva (dic. 2026), Art. 225",
        "regla": "Zona 1: parcelas con frente a los tramos del Art. 225 y parcelas entre Urquiza y San Martín, de Av. Quirós a Bv. González-Sanguinetti. Zona 2: el resto.",
        "nota": "Camino Costero Norte y Sur: traza aproximada (no figura en la capa de calles)"},
       "features": [{"type": "Feature", "geometry": mapping(transform(bw, zona1.simplify(0.5))),
                     "properties": {"zona": "Zona 1", "parcelas": len(out)}}]}
json.dump(res, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False)
json.dump({"type": "FeatureCollection", "features": out}, open(sys.argv[2].replace(".geojson", "_parcelas.geojson"), "w", encoding="utf-8"), ensure_ascii=False)
print(cuenta, {k: round(v.length) for k, v in tramos.items()})
