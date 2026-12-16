"""Detección de copas individuales sobre alturas de copa (CHM) de 1 m.

Método (similar a PyCrown / lidR): suavizado gaussiano, cimas = máximos
locales >= H_MIN con distancia mínima creciente con la altura, y copas por
watershed sobre la altura invertida, limitadas a píxeles con vegetación.
"""
import sys, json, math
import numpy as np
import rasterio
from rasterio.warp import transform
from scipy import ndimage as ndi
from skimage.feature import peak_local_max
from skimage.segmentation import watershed


chm_path, out_geojson, out_crowns = sys.argv[1], sys.argv[2], sys.argv[3]
H_MIN = 3.0       # altura mínima de una cima (m)
H_VEG = 2.0       # píxeles considerados copa (m)
SIGMA = 1.2
H_PROM = 0.25     # prominencia mínima de una cima (m)

with rasterio.open(chm_path) as r:
    chm = r.read(1).astype(np.float32)
    tr, crs = r.transform, r.crs

px = abs(tr.a)
# 3857 → escala real a la latitud del recorte
lat_c = math.degrees(2 * math.atan(math.exp((tr.f - chm.shape[0] * px / 2) / 6378137)) - math.pi / 2)
ground = px * math.cos(math.radians(lat_c))
pix_area = ground * ground

sm = ndi.gaussian_filter(chm, SIGMA)
# Cimas sobre una versión más suavizada: las alturas vienen en metros enteros y
# generan mesetas con falsos máximos.
sm_peaks = ndi.gaussian_filter(chm, 2.0)
mask = sm >= H_VEG

# Distancia mínima variable: árboles altos tienen copas más anchas.
peaks = []
for lo, hi, md in ((H_MIN, 8, 3), (8, 15, 4), (15, 60, 5)):
    p = peak_local_max(sm_peaks, min_distance=md, threshold_abs=lo, labels=((sm_peaks >= lo) & (sm_peaks < hi)).astype(np.uint8), exclude_border=False)
    peaks.append(p)
peaks = np.vstack(peaks)
# Descartar cimas poco prominentes (ramas de una misma copa): h-maxima.
from skimage.morphology import h_maxima
prom = np.ones(sm.shape, bool)
prom = ndi.binary_dilation(prom, iterations=1)
peaks = peaks[prom[peaks[:, 0], peaks[:, 1]]]
# Supresión de no-máximos entre bandas: una sola cima por copa.
from scipy.spatial import cKDTree
hp = sm_peaks[peaks[:, 0], peaks[:, 1]]
order = np.argsort(-hp)
peaks, hp = peaks[order], hp[order]
radius = np.where(hp < 8, 3.0, np.where(hp < 15, 4.0, 5.5)) / ground
tree = cKDTree(peaks)
alive = np.ones(len(peaks), bool)
for i in range(len(peaks)):
    if not alive[i]:
        continue
    for j in tree.query_ball_point(peaks[i], radius[i]):
        if j > i:
            alive[j] = False
peaks = peaks[alive]
markers = np.zeros(chm.shape, dtype=np.int32)
markers[peaks[:, 0], peaks[:, 1]] = np.arange(1, len(peaks) + 1)
# Radio máximo de copa: evita que una arboleda continua quede como una sola copa gigante.
R_MAX_PX = int(round(8.0 / ground))
dist = ndi.distance_transform_edt(markers == 0)
labels = watershed(-sm, markers, mask=mask & (dist <= R_MAX_PX))

# Cada copa se limita a un radio alométrico desde su propia cima
# (radio ≈ 1,5 m + 0,35 × altura, entre 2,5 y 9 m).
hpk = sm_peaks[peaks[:, 0], peaks[:, 1]]
rmax_px = np.clip(1.5 + 0.35 * hpk, 2.5, 9.0) / ground
rr, cc = np.nonzero(labels)
li = labels[rr, cc] - 1
far = np.hypot(rr - peaks[li, 0], cc - peaks[li, 1]) > rmax_px[li]
labels[rr[far], cc[far]] = 0

ids = np.arange(1, len(peaks) + 1)
area_px = ndi.sum(np.ones_like(labels), labels, ids)
hmax = ndi.maximum(chm, labels, ids)
keep = area_px * pix_area >= 5.0

rows, cols = peaks[:, 0], peaks[:, 1]
xs = tr.c + (cols + 0.5) * tr.a
ys = tr.f + (rows + 0.5) * tr.e
lons, lats = transform(crs, "EPSG:4326", xs.tolist(), ys.tolist())

feats = []
for i in np.nonzero(keep)[0]:
    a = float(area_px[i] * pix_area)
    feats.append({
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [round(lons[i], 6), round(lats[i], 6)]},
        "properties": {
            "h": int(hmax[i]),
            "d": round(2 * math.sqrt(a / math.pi), 1),
            "a": round(a),
        },
    })
json.dump({"type": "FeatureCollection", "features": feats}, open(out_geojson, "w"), separators=(",", ":"))

prof = rasterio.open(chm_path).profile
prof.update(dtype="int32", compress="deflate")
with rasterio.open(out_crowns, "w", **prof) as d:
    d.write(np.where(np.isin(labels, ids[keep]), labels, 0).astype(np.int32), 1)

h = np.array([f["properties"]["h"] for f in feats]); dd = np.array([f["properties"]["d"] for f in feats])
print("ground px m", round(ground, 3), "detecciones", len(feats))
print("altura p10/50/90", np.percentile(h, [10, 50, 90]).tolist(), "diámetro p10/50/90", np.percentile(dd, [10, 50, 90]).round(1).tolist())
print("cobertura copas %", round(mask.mean() * 100, 1))
