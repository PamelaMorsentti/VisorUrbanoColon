"""Relleno de copas: agrega árboles en canopeo (>= H_FILL m) que quedó sin copa asignada.

Las manchas continuas de arbolado (hileras de vereda, patios) producen una sola
cima en el CHM suavizado. Se ubican centros adicionales en los máximos de la
distancia al borde del canopeo libre, con radio alométrico según la altura.
"""
import sys, json, math
import numpy as np, rasterio
from rasterio.warp import transform
from scipy import ndimage as ndi
from skimage.feature import peak_local_max

chm_path, det_path, out_path = sys.argv[1:4]
H_FILL = 3.0
R_MIN = 1.5     # radio mínimo de copa nueva (m)
with rasterio.open(chm_path) as r:
    chm = r.read(1).astype(np.float32); tr, crs = r.transform, r.crs
px = abs(tr.a)
lat_c = math.degrees(2*math.atan(math.exp((tr.f - chm.shape[0]*px/2)/6378137)) - math.pi/2)
g = px*math.cos(math.radians(lat_c))
sm = ndi.gaussian_filter(chm, 1.2)
canopy = sm >= H_FILL

det = json.load(open(det_path))
covered = np.zeros(chm.shape, bool)
lon = np.array([f['geometry']['coordinates'][0] for f in det['features']])
lat = np.array([f['geometry']['coordinates'][1] for f in det['features']])
d = np.array([f['properties']['d'] for f in det['features']])
X, Y = transform('EPSG:4326', crs, lon.tolist(), lat.tolist())
cols = ((np.array(X)-tr.c)/tr.a).astype(int); rows = ((np.array(Y)-tr.f)/tr.e).astype(int)
# Marca como cubierto el disco de cada copa existente (radio dibujado en el visor).
seed = np.zeros(chm.shape, bool)
ok = (rows>=0)&(rows<chm.shape[0])&(cols>=0)&(cols<chm.shape[1])
seed[rows[ok], cols[ok]] = True
dist_to_tree, (ir, ic) = ndi.distance_transform_edt(~seed, return_indices=True)
rad_px = np.zeros(chm.shape, np.float32)
rad_px[rows[ok], cols[ok]] = d[ok]/2/g
covered = dist_to_tree <= rad_px[ir, ic]
free = canopy & ~covered
free = ndi.binary_opening(free, iterations=1)
edt = ndi.distance_transform_edt(free) * g
pk = peak_local_max(ndi.gaussian_filter(edt, 1.0), min_distance=int(round(3.5/g)), threshold_abs=R_MIN, labels=free.astype(np.uint8), exclude_border=False)
h = ndi.maximum_filter(chm, 5)[pk[:,0], pk[:,1]]
r_allo = np.clip(1.5+0.35*h, 2.5, 7.0)
r = np.minimum(np.maximum(edt[pk[:,0], pk[:,1]], R_MIN) + 1.0, r_allo)   # +1 m: la mancha del CHM está erosionada
xs = tr.c + (pk[:,1]+0.5)*tr.a; ys = tr.f + (pk[:,0]+0.5)*tr.e
lo, la = transform(crs, 'EPSG:4326', xs.tolist(), ys.tolist())
feats = list(det['features'])
for f in feats: f['properties'].setdefault('o', 'c')
for i in range(len(pk)):
    feats.append({"type":"Feature","geometry":{"type":"Point","coordinates":[round(lo[i],5),round(la[i],5)]},
                  "properties":{"h":int(h[i]),"d":round(2*r[i],1),"o":"r"}})
# Cobertura resultante
c2 = covered.copy()
for i in range(len(pk)):
    rr = int(math.ceil(r[i]/g)); r0, c0 = pk[i]
    y0,y1,x0,x1 = max(r0-rr,0),min(r0+rr+1,chm.shape[0]),max(c0-rr,0),min(c0+rr+1,chm.shape[1])
    yy,xx = np.ogrid[y0:y1, x0:x1]
    c2[y0:y1,x0:x1] |= (yy-r0)**2+(xx-c0)**2 <= (r[i]/g)**2
print('existentes', len(det['features']), 'nuevas', len(pk))
print('canopeo cubierto antes %.1f%% después %.1f%%' % (100*(covered&canopy).sum()/canopy.sum(), 100*(c2&canopy).sum()/canopy.sum()))
json.dump({"type":"FeatureCollection","features":feats}, open(out_path,'w'), separators=(',',':'))
