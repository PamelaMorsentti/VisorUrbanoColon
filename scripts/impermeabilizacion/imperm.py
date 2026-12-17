"""Impermeabilización estimada del suelo por parcela y por manzana.

Uso: python3 imperm.py ndvi_2026.tif Edif.geojson Parcela.geojson manzana.geojson salida.json

Componentes por superficie:
- techo: polígonos de edificación del catastro (todas las plantas, unidos), rasterizados a 2 m.
- verde: fracción de vegetación de cada píxel Sentinel-2 de 10 m (NDVI desmezclado entre los extremos
  techo/solado y vegetación densa, calibrados con los propios datos), ubicada solo fuera de los techos.
- sin vegetación fuera de techo: solados, cocheras, veredas internas, tierra compactada o suelo desnudo.
Sellado estimado = techo + sin vegetación. C = 0,90·techo + 0,80·sin veg. + 0,20·verde (método racional;
valores típicos, ajustables).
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
techo = rasterize(((g, 1) for g in eg), out_shape=(H * F, W * F), transform=tr2, fill=0, dtype="uint8").astype(bool)

# Extremos de la mezcla: NDVI de techos puros (celdas 10 m 100 % techo) y vegetación densa.
techo10 = techo.reshape(H, F, W, F).mean(axis=(1, 3))
ok = np.isfinite(nd)
nd_imp = float(np.nanpercentile(nd[(techo10 >= 0.99) & ok], 50))
nd_veg = float(np.nanpercentile(nd[ok & (nd > 0)], 95))
fv = np.clip((nd - nd_imp) / (nd_veg - nd_imp), 0, 1)
fv[~ok | (nd < 0)] = 0  # agua / sin dato
# La vegetación solo puede estar fuera de techo: verde de la parte libre de cada celda.
libre10 = 1 - techo10
verde_libre = np.where(libre10 > 0, np.minimum(fv, libre10) / np.maximum(libre10, 1e-6), 0)
verde2 = np.repeat(np.repeat(verde_libre, F, 0), F, 1) * (~techo)  # fracción verde en cada subpíxel libre
agua2 = np.repeat(np.repeat((nd < 0) & ok, F, 0), F, 1)

def stats(path, key):
    fs, gs = geoms(path)
    lab = rasterize(((g, i + 1) for i, g in enumerate(gs)), out_shape=techo.shape, transform=tr2, fill=0, dtype="int32")
    n = len(fs) + 1
    m = (lab > 0) & ~agua2
    tot = np.bincount(lab[m], minlength=n).astype(float)
    t = np.bincount(lab[m], weights=techo[m].astype(float), minlength=n)
    v = np.bincount(lab[m], weights=verde2[m], minlength=n)
    px = 4.0  # m² por subpíxel
    out = {}
    for i, f in enumerate(fs):
        a = tot[i + 1]
        if a < 25: continue  # < 100 m² analizables
        tp, vp = t[i + 1] / a, v[i + 1] / a
        sp = max(0.0, 1 - tp - vp)
        out[f["properties"][key]] = {"s": round(a * px), "t": round(tp * 100, 1), "v": round(vp * 100, 1),
                                     "x": round(sp * 100, 1), "c": round(C_TECHO * tp + C_SELL * sp + C_VERDE * vp, 2)}
    return out

res = {"meta": {"ndvi_techo": round(nd_imp, 3), "ndvi_vegetacion": round(nd_veg, 3),
                "fuente": "Edificaciones del catastro municipal + Sentinel-2 L2A verano 2025-26 (Copernicus/ESA)",
                "coef_escorrentia": {"techo": C_TECHO, "sin_vegetacion": C_SELL, "verde": C_VERDE},
                "nota": "t = % techo, v = % verde, x = % sin vegetación fuera de techo (solados, cocheras, tierra compactada o suelo desnudo), sellado estimado = t + x, c = coef. de escorrentía ponderado."},
       "parcelas": stats(parc_p, "NCP"), "manzanas": stats(manz_p, "NCM")}
json.dump(res, open(out_p, "w"), separators=(",", ":"))
print(res["meta"]["ndvi_techo"], res["meta"]["ndvi_vegetacion"], len(res["parcelas"]), len(res["manzanas"]))
