"""Categorías de la Tasa General Inmobiliaria (Art. 219) por parcela.
A: frente a calle con pavimento (y cordón) · B: frente a calle con cordón cuneta ·
C: resto del núcleo urbano y periurbano con calles abiertas · D: sector productivo y resto del periurbano."""
import json, pickle, warnings, collections
warnings.filterwarnings("ignore")
from shapely.geometry import shape, mapping
from shapely.ops import unary_union, transform
from shapely.strtree import STRtree
from pyproj import Transformer
fw=Transformer.from_crs(4326,32721,always_xy=True).transform; bw=Transformer.from_crs(32721,4326,always_xy=True).transform
D='/home/claude/visorurbanocolon/artifacts/colon-3d/public/data'
I=pickle.load(open('infra.pkl','rb'))
from shapely import prepare
pav=unary_union([v for k,v in I['pav'].items() if k in I['PAVIMENTO']]).buffer(6); cordb=unary_union(list(I['cordon'].values())).buffer(14); prepare(pav); prepare(cordb)
calles=[]
for f in json.load(open(D+'/Calle.geojson'))['features']:
    g=transform(fw,shape(f['geometry']))
    if g.length<5: continue
    fp=g.intersection(pav).length/g.length
    fc=g.intersection(cordb).length/g.length if not g.is_empty else 0
    calles.append((g,fp>=0.5,fc>=0.5 or fp>=0.5,f['properties']['CALLE']))
print('cuadras',len(calles),'pavimentadas',sum(c[1] for c in calles),'con cordón',sum(c[2] for c in calles))
tree=STRtree([c[0] for c in calles])
import math
from shapely.geometry import Polygon
zf=json.load(open(D+'/zonas.geojson'))['features']
allc=[p for f in zf for p in f['geometry']['coordinates']]
cx=sum(p[0] for p in allc)/len(allc); cy=sum(p[1] for p in allc)/len(allc); k=math.cos(math.radians(cy))
ang=math.radians(0.745); co,si=math.cos(ang),math.sin(ang)
def tz(p):
    dx=(p[0]-cx)*k; dy=p[1]-cy
    return ((dx*co-dy*si)/k+cx-0.000155, dx*si+dy*co+cy-0.000819)
zonas=[]
for f in zf:
    ring=[tz(p) for p in f['geometry']['coordinates']]
    zonas.append((transform(fw,Polygon(ring).buffer(0)),f['properties'].get('ZONA') or ''))
ztree=STRtree([z[0] for z in zonas])
URB={'CENTRO','URBANA'}; PERI={'PERIURBANA','PERIURBANA-AMP SERVICIOS','PERIURBANA-COL HUGHES'}
out=[];cnt=collections.Counter()
for f in json.load(open(D+'/Parcela.geojson'))['features']:
    g=transform(fw,shape(f['geometry']))
    if g.is_empty: continue
    borde=g.boundary; frentes=[]
    for i in tree.query(g.buffer(14)):
        c=calles[i]
        if c[0].distance(g)<=14 and borde.intersection(c[0].buffer(14)).length>=3: frentes.append(c)
    rp=g.representative_point(); zona=''
    cand=[zonas[j] for j in ztree.query(rp) if zonas[j][0].contains(rp)]
    if cand: zona=min(cand,key=lambda z:z[0].area)[1]
    if any(c[1] for c in frentes): cat,mot='A','Frente pavimentado'
    elif any(c[2] for c in frentes): cat,mot='B','Frente con cordón cuneta'
    elif zona in URB: cat,mot='C','Núcleo urbano sin cordón cuneta'
    elif zona in PERI and frentes: cat,mot='C','Periurbano con calle abierta'
    else: cat,mot='D','Periurbano sin calle abierta, sector productivo o rural' if zona else 'Fuera de la zonificación'
    cnt[cat]+=1
    cn=sorted({c[3] for c in frentes if c[3] and (c[1] if cat=='A' else c[2])}) if cat in 'AB' else []
    out.append({'type':'Feature','geometry':mapping(transform(bw,g.simplify(0.3))),'properties':{'cat':cat,'motivo':mot,'zona_130':zona,'calles':', '.join(cn),'ncp':f['properties'].get('NCP')}})
print(cnt)
pickle.dump(out,open('categorias.pkl','wb'))
