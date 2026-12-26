"""Impermeabilización estimada del suelo por parcela y por manzana.

Uso: python3 imperm.py ndvi_2026.tif Edif.geojson Parcela.geojson manzana.geojson salida.json

Componentes por superficie:
- techo: polígonos de edificación del catastro (todas las plantas, unidos), rasterizados a 2 m. Códigos TIPO del
  catastro municipal: CC cubierto chapa, SC semicubierto chapa, CL cubierto losa, SL semicubierto losa,
  CT cubierto teja, ST semicubierto teja, GC galpón cubierto, EC en construcción, SI sin identificación → techo;
  PI pileta → clase propia (sellada, no absorbente); PA patio abierto y D demolido → no son techo: su solado
  o verde lo estima Sentinel-2 como el resto del lote. NJ no justipreciable → techo.
- verde: fracción de vegetación de cada píxel Sentinel-2 de 10 m (NDVI desmezclado entre los extremos
  techo/solado y vegetación densa, calibrados con los propios datos), ubicada solo fuera de los techos.
- sin vegetación fuera de techo: solados, cocheras, veredas internas, tierra compactada o suelo desnudo.
Sellado estimado = techo + pileta + sin vegetación. C = 0,90·(techo + pileta) + 0,80·sin veg. + 0,20·verde
(método racional; valores típicos, ajustables).
"""
import sys, json, numpy as np, rasterio
from rasterio.features import rasterize
from rasterio.warp import transform_geom
from rasterio.transform import Affine

ndvi_p, edif_p, parc_p, manz_p, out_p = sys.argv[1:6]
C_TECHO, C_SELL, C_VERDE = 0.90, 0.80, 0.20
F = 5  # 10 m -> 2 m
with rasterio.open(ndvi_p) as s:
    nd = s.read(1); tr10 = s.transform; crs = s.crs
H, W = nd.shape
tr2 = tr10 * Affine.scale(1 / F)

def geoms(path, keyf=None):
    fs = json.load(open(path))["features"]
    return fs, [transform_geom("EPSG:4326", crs, f["geometry"]) for f in fs]

ef, eg = geoms(edif_p)
tipos = [str(f["properties"].get("TIPO") or "").strip().upper() for f in ef]
TECHO = {"CC", "SC", "CL", "SL", "CT", "ST", "GC", "EC", "SI", ""}
NO_TECHO = {"PI", "PA", "D"}  # pileta (clase propia), patio abierto, demolido
techo = rasterize(((g, 1) for g, t in zip(eg, tipos) if t in TECHO or t not in NO_TECHO),
                  out_shape=(H * F, W * F), transform=tr2, fill=0, dtype="uint8").astype(bool)
pileta = rasterize(((g, 1) for g, t in zip(eg, tipos) if t == "PI"),
                   out_shape=(H * F, W * F), transform=tr2, fill=0, dtype="uint8").astype(bool) & ~techo
print("polígonos", {k: tipos.count(k) for k in sorted(set(tipos))})

# Extremos de la mezcla: NDVI de techos puros (celdas 10 m 100 % techo) y vegetación densa.
techo10 = techo.reshape(H, F, W, F).mean(axis=(1, 3))
ocup = techo | pileta
ocup10 = ocup.reshape(H, F, W, F).mean(axis=(1, 3))
ok = np.isfinite(nd)
nd_imp = float(np.nanpercentile(nd[(techo10 >= 0.99) & ok], 50))
nd_veg = float(np.nanpercentile(nd[ok & (nd > 0)], 95))
fv = np.clip((nd - nd_imp) / (nd_veg - nd_imp), 0, 1)
fv[~ok | (nd < 0)] = 0  # agua / sin dato
# La vegetación solo puede estar fuera de techo: verde de la parte libre de cada celda.
libre10 = 1 - ocup10
verde_libre = np.where(libre10 > 0, np.minimum(fv, libre10) / np.maximum(libre10, 1e-6), 0)
verde2 = np.repeat(np.repeat(verde_libre, F, 0), F, 1) * (~ocup)  # fracción verde en cada subpíxel libre
agua2 = np.repeat(np.repeat((nd < 0) & ok, F, 0), F, 1)

def stats(path, key):
    fs, gs = geoms(path)
    lab = rasterize(((g, i + 1) for i, g in enumerate(gs)), out_shape=techo.shape, transform=tr2, fill=0, dtype="int32")
    n = len(fs) + 1
    m = (lab > 0) & ~agua2
    tot = np.bincount(lab[m], minlength=n).astype(float)
    t = np.bincount(lab[m], weights=techo[m].astype(float), minlength=n)
    pl = np.bincount(lab[m], weights=pileta[m].astype(float), minlength=n)
    v = np.bincount(lab[m], weights=verde2[m], minlength=n)
    px = 4.0  # m² por subpíxel
    out = {}
    for i, f in enumerate(fs):
        a = tot[i + 1]
        if a < 25: continue  # < 100 m² analizables
        tp, pp, vp = t[i + 1] / a, pl[i + 1] / a, v[i + 1] / a
        sp = max(0.0, 1 - tp - pp - vp)
        rec = {"s": round(a * px), "t": round(tp * 100, 1), "v": round(vp * 100, 1),
               "x": round(sp * 100, 1), "c": round(C_TECHO * (tp + pp) + C_SELL * sp + C_VERDE * vp, 2)}
        if pp >= 0.0005: rec["p"] = round(pp * 100, 1)
        out[f["properties"][key]] = rec
    return out

res = {"meta": {"ndvi_techo": round(nd_imp, 3), "ndvi_vegetacion": round(nd_veg, 3),
                "fuente": "Edificaciones del catastro municipal + Sentinel-2 L2A verano 2025-26 (Copernicus/ESA)",
                "coef_escorrentia": {"techo": C_TECHO, "sin_vegetacion": C_SELL, "verde": C_VERDE},
                "nota": "t = % techo (cubiertos y semicubiertos), p = % pileta, v = % verde, x = % sin vegetación fuera de techo (solados, cocheras, patios abiertos, tierra compactada o suelo desnudo), sellado estimado = t + p + x, c = coef. de escorrentía ponderado."},
       "parcelas": stats(parc_p, "NCP"), "manzanas": stats(manz_p, "NCM")}
json.dump(res, open(out_p, "w"), separators=(",", ":"))
print(res["meta"]["ndvi_techo"], res["meta"]["ndvi_vegetacion"], len(res["parcelas"]), len(res["manzanas"]))
