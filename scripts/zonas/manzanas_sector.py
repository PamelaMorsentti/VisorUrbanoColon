import json, numpy as np, cv2, warnings, collections
warnings.filterwarnings("ignore")
from shapely.geometry import shape, mapping
from shapely.ops import unary_union, transform
from pyproj import Transformer
fw=Transformer.from_crs(4326,32721,always_xy=True).transform; bw=Transformer.from_crs(32721,4326,always_xy=True).transform
D='/home/claude/visorurbanocolon/artifacts/colon-3d/public/data'
H=np.load('H.npy'); Hi=np.linalg.inv(H); who=np.load('who_fill.npy'); ext=np.load('exterior.npy'); seeds=json.load(open('seeds.json')); S=0.5
mz=json.load(open(D+'/manzana.geojson'))['features']
asig=collections.defaultdict(list); fuera=0
for f in mz:
    g=transform(fw,shape(f['geometry']))
    if g.is_empty: continue
    # varios puntos de la manzana: mayoría
    pts=[g.representative_point()]+[g.centroid]
    votos=[]
    for p in pts:
        x,y=cv2.perspectiveTransform(np.array([[[p.x,p.y]]]),Hi)[0,0]*S
        xi,yi=int(round(x)),int(round(y))
        if 0<=yi<who.shape[0] and 0<=xi<who.shape[1] and who[yi,xi]>=0 and not ext[min(yi,ext.shape[0]-1),min(xi,ext.shape[1]-1)]: votos.append(seeds[who[yi,xi]])
    if not votos: fuera+=1; continue
    asig[collections.Counter(votos).most_common(1)[0][0]].append(g)
print('fuera',fuera,{k:len(v) for k,v in sorted(asig.items())})
json.dump({k:[mapping(transform(bw,g)) for g in v] for k,v in asig.items()},open('asig.json','w'))
