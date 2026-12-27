import json, numpy as np, cv2, warnings, re
warnings.filterwarnings("ignore")
from shapely.geometry import shape, mapping, MultiPoint
from shapely.ops import unary_union, transform
from pyproj import Transformer
from especies import ESPECIES, SECTORES, TIPO
fw=Transformer.from_crs(4326,32721,always_xy=True).transform; bw=Transformer.from_crs(32721,4326,always_xy=True).transform
H=np.load('H.npy'); Hi=np.linalg.inv(H)
gcp=json.load(open('gcp.json')); hull=MultiPoint([tuple(p) for p in gcp['px']]).convex_hull.buffer(90)
a=json.load(open('asig.json'))
COL={"a":"#0ea5e9","b":"#84cc16","c":"#eab308","d":"#f97316","e":"#ef4444"}
feats=[]
for code,gs in sorted(a.items()):
    keep=[]
    for g in gs:
        g=transform(fw,shape(g)); p=g.representative_point()
        x,y=cv2.perspectiveTransform(np.array([[[p.x,p.y]]]),Hi)[0,0]
        from shapely.geometry import Point
        if hull.contains(Point(x,y)): keep.append(g)
    if not keep: continue
    zona=unary_union([k.buffer(10) for k in keep]).buffer(-2).simplify(1)
    m=re.match(r'^(\d?)([a-e])(A?)$',code); num,let,amp=m.groups()
    lista=[]; 
    for t in SECTORES[code].split():
        r=t.endswith('r'); n=int(t.rstrip('r')); v,c=ESPECIES[n]
        lista.append(f"{n}. {v} ({c}){' — con riego' if r else ''}")
    lista=list(dict.fromkeys(lista))
    tipo=TIPO[let]+(" · área oeste" if amp else "")
    props={"SECTOR":code,"CARACTER":tipo,"ESPECIES_PERMITIDAS":"; ".join(lista),"CANTIDAD_ESPECIES":len(lista),
           "MANZANAS":len(keep),"FUENTE":"Plano de sectores de arbolado y tabla de especies (Ord. 54/2017, anexo técnico)",
           "_fill":COL[let]}
    if code=="6eA": props["NOTA"]="Límite aproximado: el plano no marca línea entre 6eA y el área aA vecina"
    feats.append({"type":"Feature","geometry":mapping(transform(bw,zona)),"properties":props})
    print(code,len(keep),len(lista))
json.dump({"type":"FeatureCollection","features":feats},open('/home/claude/visorurbanocolon/artifacts/colon-3d/public/data/zonas_arbolado.geojson','w',encoding='utf-8'),ensure_ascii=False)
