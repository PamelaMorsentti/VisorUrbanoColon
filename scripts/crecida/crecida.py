"""Simulación de crecida del río Uruguay en Colón (método de "bañera" con conectividad).

Uso: python3 crecida.py c_nivel.geojson Parcela.geojson manzana.geojson salida_dir [mde_ign_30m.img]
- MDT de 5 m interpolado (TIN lineal) de las curvas de nivel municipales (cota IGN, equidistancia 1 m).
  Verificado con el punto MOP del puerto relevado por INA-CARU 2019 (6,93 m IGN, a 1 m de la curva de 7 m).
- Cota del agua (IGN) = altura del hidrómetro de Colón − 0,26 m (cero de escala medido con GPS diferencial,
  INA-CARU 2019).
- Opcional: MDE-Ar v2.1 30 m del IGN (hoja 3357-1) para completar el terreno fuera de la cobertura de curvas y
  para ubicar el cauce (el IGN aplana la superficie del río en 4,0 m). En la zona común la diferencia mediana
  IGN − curvas es 0 m (en zonas bajas el MDE da ~1 m más por la vegetación ribereña), por eso las curvas mandan.
- Para cada altura del hidrómetro de 5,0 a 11,0 m (paso 0,1 m) se inunda el terreno por debajo de la cota del
  agua que esté conectado con el río (las zonas bajas aisladas no se cuentan).
Salidas: crecida_parcelas.json (% inundado por nivel, solo parcelas afectadas) y crecida_nivel.png
(nivel mínimo que inunda cada celda, en EPSG:3857, para dibujar la mancha en el visor).
"""
import json, sys, os, numpy as np, rasterio
from pyproj import Transformer
from scipy.interpolate import griddata
from scipy import ndimage as ndi
from rasterio.transform import from_origin
from rasterio.features import rasterize
from rasterio.warp import transform_geom, reproject, Resampling, calculate_default_transform
from PIL import Image

curvas_p, parc_p, manz_p, out_dir = sys.argv[1:5]
ign_p = sys.argv[5] if len(sys.argv) > 5 else None
CERO_IGN = -0.26
NIVELES = np.round(np.arange(5.0, 11.0001, 0.1), 1)
R = 5.0
t = Transformer.from_crs(4326, 32721, always_xy=True)
X, Y, Z = [], [], []
for f in json.load(open(curvas_p))["features"]:
    cs = np.array(f["geometry"]["coordinates"]); z = f["properties"]["COTA"]
    x, y = t.transform(cs[:, 0], cs[:, 1]); x = np.asarray(x); y = np.asarray(y)
    d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
    if d[-1] == 0: continue
    s = np.arange(0, d[-1], R)
    X += list(np.interp(s, d, x)); Y += list(np.interp(s, d, y)); Z += [z] * len(s)
X, Y, Z = map(np.asarray, (X, Y, Z))
x0, y1 = np.floor(X.min()), np.ceil(Y.max())
W = int(np.ceil((X.max() - x0) / R)); H = int(np.ceil((y1 - Y.min()) / R))
tr = from_origin(x0, y1, R, R)
GX, GY = np.meshgrid(x0 + (np.arange(W) + .5) * R, y1 - (np.arange(H) + .5) * R)
dem = griddata((X, Y), Z, (GX, GY), method="linear").astype(np.float32)

if ign_p:
    ign = np.full(dem.shape, np.nan, np.float32)
    with rasterio.open(ign_p) as s_:
        reproject(rasterio.band(s_, 1), ign, dst_transform=tr, dst_crs="EPSG:32721", resampling=Resampling.bilinear,
                  src_nodata=s_.nodata, dst_nodata=np.nan)
    sin_curvas = np.isnan(dem)
    rio = sin_curvas & (ign <= 4.05)                     # cauce aplanado del IGN
    dem = np.where(sin_curvas & ~rio, ign, dem)          # completa el terreno fuera de las curvas
    seed = rio | (dem <= 3.5)
    demf = np.where(np.isnan(dem), -99, dem)             # cauce y sin dato: agua
    print("celdas de cauce (IGN):", int(rio.sum()), "· completadas con IGN:", int((sin_curvas & ~rio & np.isfinite(ign)).sum()))
else:
    # Semillas del río: celdas fuera de la cobertura de curvas (cauce) y las más bajas de la barranca (≤ 3,5 m).
    seed = np.isnan(dem) | (dem <= 3.5)
    demf = np.where(np.isnan(dem), -99, dem)
nivel_min = np.full(dem.shape, 255, np.uint8)  # índice del primer nivel que inunda la celda
for k, h in enumerate(NIVELES):
    agua = demf < (h + CERO_IGN)
    lab, n = ndi.label(agua)
    conectados = np.unique(lab[seed & agua]); conectados = conectados[conectados > 0]
    m = np.isin(lab, conectados) & ~np.isnan(dem) & (nivel_min == 255)
    if ign_p: m &= ~rio
    nivel_min[m] = k
print("celdas inundables a 11 m:", int((nivel_min < 255).sum()), "≈", round((nivel_min < 255).sum() * R * R / 1e4), "ha")

def por_poligono(path, key):
    fs = json.load(open(path))["features"]
    lab = rasterize(((transform_geom("EPSG:4326", "EPSG:32721", f["geometry"]), i + 1) for i, f in enumerate(fs)),
                    out_shape=dem.shape, transform=tr, fill=0, dtype="int32")
    n = len(fs) + 1
    tot = np.bincount(lab.ravel(), minlength=n)
    m = (lab > 0) & (nivel_min < 255)
    hist = np.zeros((n, len(NIVELES)), np.int64)
    np.add.at(hist, (lab[m], nivel_min[m]), 1)
    cum = np.cumsum(hist, axis=1)
    out = {}
    for i, f in enumerate(fs):
        if tot[i + 1] == 0 or cum[i + 1, -1] == 0: continue
        pct = np.round(cum[i + 1] / tot[i + 1] * 100).astype(int)
        o = int(np.argmax(cum[i + 1] > 0))
        out[f["properties"][key]] = {"o": o, "f": pct[o:].tolist()}
    return out

res = {"meta": {"cero_ign": CERO_IGN, "niveles": [float(NIVELES[0]), float(NIVELES[-1]), 0.1],
                "fuente": "MDT 5 m de curvas de nivel municipales (cota IGN), completado con MDE-Ar v2.1 30 m del IGN; cero de escala de Colón −0,26 m IGN (INA-CARU 2019)",
                "nota": "o = índice del primer nivel con agua; f = % de la superficie inundada desde ese nivel en pasos de 0,1 m."},
       "parcelas": por_poligono(parc_p, "NCP"), "manzanas": por_poligono(manz_p, "NCM")}
os.makedirs(out_dir, exist_ok=True)
json.dump(res, open(os.path.join(out_dir, "crecida.json"), "w"), separators=(",", ":"))

# Raster del nivel mínimo en EPSG:3857, recortado a la mancha máxima.
rows, cols = np.where(nivel_min < 255)
r0, r1, c0, c1 = rows.min(), rows.max() + 1, cols.min(), cols.max() + 1
sub = nivel_min[r0:r1, c0:c1]; subtr = rasterio.windows.transform(rasterio.windows.Window(c0, r0, c1 - c0, r1 - r0), tr)
dtr, dw, dh = calculate_default_transform("EPSG:32721", "EPSG:3857", sub.shape[1], sub.shape[0],
                                          *rasterio.transform.array_bounds(sub.shape[0], sub.shape[1], subtr))
dst = np.full((dh, dw), 255, np.uint8)
reproject(sub, dst, src_transform=subtr, src_crs="EPSG:32721", dst_transform=dtr, dst_crs="EPSG:3857",
          resampling=Resampling.nearest, src_nodata=255, dst_nodata=255)
Image.fromarray(dst, "L").save(os.path.join(out_dir, "crecida_nivel.png"))
left, bottom, right, top = rasterio.transform.array_bounds(dh, dw, dtr)
lo, la = Transformer.from_crs(3857, 4326, always_xy=True).transform([left, right], [bottom, top])
res2 = json.load(open(os.path.join(out_dir, "crecida.json")))
res2["meta"]["png_bounds"] = [[round(la[0], 6), round(lo[0], 6)], [round(la[1], 6), round(lo[1], 6)]]
json.dump(res2, open(os.path.join(out_dir, "crecida.json"), "w"), separators=(",", ":"))
print("parcelas afectadas", len(res2["parcelas"]), "manzanas", len(res2["manzanas"]), "png", dst.shape, res2["meta"]["png_bounds"])
