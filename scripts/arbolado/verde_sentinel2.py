"""Cambio de cobertura verde por manzana con Sentinel-2 L2A (Earth Search, AWS).

Uso: python3 verde_sentinel2.py manzana.geojson arbolado_detectado.geojson verde_manzana.json
Requiere acceso a earth-search.aws.element84.com y sentinel-cogs.s3.us-west-2.amazonaws.com.

- Mediana de NDVI de 3 escenas de verano sin nubes por período (máscara SCL: nubes, sombras, sin dato).
- Se eligieron veranos de humedad comparable (NDVI mediano del recorte 0,67 vs 0,68): el verano
  2017–18 fue de sequía (0,44) y no sirve como base.
- Las COG de Earth Search ya tienen aplicado el offset BOA (earthsearch:boa_offset_applied): reflectancia = DN / 10000.
- verde = % de píxeles de 10 m con NDVI >= 0,6 dentro de cada manzana (mínimo 4 píxeles).
"""
import json, sys, ssl, urllib.request, os
import numpy as np, rasterio
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.warp import transform_geom, transform

manz_path, arb_path, out_path = sys.argv[1:4]
CA = os.environ.get("CURL_CA_BUNDLE")
ctx = ssl.create_default_context(cafile=CA) if CA else None
STAC = "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/"
BOUNDS = (387300, 6429700, 396700, 6437900)   # UTM 21S (EPSG:32721), casco + periurbano de Colón
PERIODOS = {
    "2019": ["S2A_21HUE_20181225_0_L2A", "S2B_21HUE_20190218_0_L2A", "S2B_21HUE_20190228_0_L2A"],
    "2026": ["S2B_21HUE_20260112_0_L2A", "S2C_21HUE_20260226_0_L2A", "S2B_21HUE_20260313_0_L2A"],
}
UMBRAL = 0.6

env = {"GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR"}
if CA: env.update(CURL_CA_BUNDLE=CA, GDAL_CURL_CA_BUNDLE=CA)

def ndvi_periodo(ids):
    stack, tr, crs = [], None, None
    for i in ids:
        a = json.load(urllib.request.urlopen(STAC + i, context=ctx))["assets"]
        def rd(k, shape=None):
            with rasterio.open("/vsicurl/" + a[k]["href"]) as s:
                w = from_bounds(*BOUNDS, s.transform)
                return s.read(1, window=w, out_shape=shape, resampling=Resampling.nearest), s.window_transform(w), s.crs
        red, tr, crs = rd("red"); nir, _, _ = rd("nir"); scl, _, _ = rd("scl", red.shape)
        r, n = red.astype(np.float32) / 1e4, nir.astype(np.float32) / 1e4
        nd = (n - r) / np.maximum(n + r, 1e-4)
        nd[np.isin(scl, [0, 1, 3, 8, 9, 10]) | (red == 0)] = np.nan
        stack.append(nd)
    return np.nanmedian(np.stack(stack), 0), tr, crs

with rasterio.Env(**env):
    a, tr, crs = ndvi_periodo(PERIODOS["2019"])
    b, _, _ = ndvi_periodo(PERIODOS["2026"])
ok = np.isfinite(a) & np.isfinite(b)

g = json.load(open(manz_path))
keys = [f["properties"]["NCM"] for f in g["features"]]
lab = rasterize([(transform_geom("EPSG:4326", crs, f["geometry"]), i + 1) for i, f in enumerate(g["features"])],
                out_shape=a.shape, transform=tr, fill=0, dtype="int32")
t = json.load(open(arb_path))
X, Y = transform("EPSG:4326", crs, [f["geometry"]["coordinates"][0] for f in t["features"]],
                 [f["geometry"]["coordinates"][1] for f in t["features"]])
c = ((np.array(X) - tr.c) / tr.a).astype(int); r = ((np.array(Y) - tr.f) / tr.e).astype(int)
inb = (r >= 0) & (r < a.shape[0]) & (c >= 0) & (c < a.shape[1])
tl = np.zeros(len(c), int); tl[inb] = lab[r[inb], c[inb]]
cnt = np.bincount(tl, minlength=len(keys) + 1)

out = {}
for i, k in enumerate(keys):
    m = (lab == i + 1) & ok
    if m.sum() < 4: continue
    v19 = float((a[m] >= UMBRAL).mean() * 100); v26 = float((b[m] >= UMBRAL).mean() * 100)
    out[k] = {"n": int(m.sum()), "v19": round(v19, 1), "v26": round(v26, 1), "d": round(v26 - v19, 1),
              "nd19": round(float(a[m].mean()), 3), "nd26": round(float(b[m].mean()), 3), "arb": int(cnt[i + 1])}
meta = {"fuente": "Sentinel-2 L2A (Copernicus/ESA, vía Earth Search AWS)",
        "escenas_2019": ["2018-12-25", "2019-02-18", "2019-02-28"],
        "escenas_2026": ["2026-01-12", "2026-02-26", "2026-03-13"], "umbral_ndvi": UMBRAL,
        "nota": "Mediana de 3 escenas por verano, sin nubes. Veranos 2018-19 y 2025-26 de humedad comparable "
                "(NDVI mediano del recorte 0,67 y 0,68). verde = % de píxeles de 10 m con NDVI >= 0,6 "
                "(arbolado, césped regado y huertas densas)."}
json.dump({"meta": meta, "manzanas": out}, open(out_path, "w"), separators=(",", ":"))
print(len(out), "manzanas")
