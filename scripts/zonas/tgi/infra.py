import ezdxf, json, numpy as np, cv2, warnings, re
warnings.filterwarnings("ignore")
from ezdxf import path as ezpath
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import unary_union
H=np.load('H_cad.npy')
def tr(pts):
    a=np.array(pts,float)[:,:2]
    return cv2.perspectiveTransform(a[None],H)[0]
doc=ezdxf.readfile('/tmp/dwg/pav.dxf'); msp=doc.modelspace()
def en_plano(x,y): return 42500<x<48500 and 3700<y<7800
pav={}
for lay in ['PAVIMENTO EJECUTADO','HORMIGON','ASFALTADO EN CALIENTE']:
    polys=[]
    for h in msp.query(f'HATCH[layer=="{lay}"]'):
        for bp in h.paths:
            try: p=ezpath.from_hatch_boundary_path(bp,h.ocs(),h.dxf.elevation)
            except Exception: continue
            v=[(q.x,q.y) for q in p.flattening(0.5)]
            if len(v)<3 or not en_plano(*v[0]): continue
            g=Polygon(tr(v)).buffer(0)
            if g.area>1: polys.append(g)
    pav[lay]=unary_union(polys); print(lay,len(polys),round(pav[lay].area))
lin={}
for lay in ['Pavimento Frio','Pavimento Hormigon','PAVIMENTO EJECUTADO']:
    ls=[]
    for e in msp.query(f'LINE LWPOLYLINE[layer=="{lay}"]'):
        pts=[(e.dxf.start.x,e.dxf.start.y),(e.dxf.end.x,e.dxf.end.y)] if e.dxftype()=='LINE' else [(p[0],p[1]) for p in e.get_points()]
        if len(pts)<2 or not en_plano(*pts[0]): continue
        ls.append(LineString(tr(pts)))
    lin[lay]=unary_union(ls); print('lineas',lay,len(ls))
# cordón (geojson de libredwg, plano desplazado +7983,+4408)
d=json.load(open('/tmp/dwg/cordon.geojson'))['features']
NO=re.compile(r'EJECUTAR|PROY|pendiente|PENDIENTE|DECRETO|TEXTO|COTA|Cota|PLUVIAL|CLOACA|MANZANA|Silueta|Vereda|DISTANC|escorrent|Nodos|ejes|Agua|BR Y|ROTULO|GENERAL|CCPROSDIM|Numero|Niveles',re.I)
SI=re.compile(r'cord|^CC|ccun|cuadrilla|aridos|cafesg|EJECUTADO',re.I)
cl=[];capas=set()
for f in d:
    p=f.get('properties') or {}; L=p.get('Layer') or ''
    g=f.get('geometry')
    if not g or g['type'] not in('LineString','Polygon') or NO.search(L) or not SI.search(L): continue
    cs=g['coordinates'] if g['type']=='LineString' else g['coordinates'][0]
    if len(cs)<2: continue
    x,y=cs[0][:2]
    if not(36000<x<43000 and -1000<y<3600): continue
    capas.add(L)
    cl.append(LineString(tr([(c[0]+7983,c[1]+4408) for c in cs])))
cordon=unary_union(cl); print('cordon',len(cl),sorted(capas))
import pickle; pickle.dump({'pav':pav,'lin':lin,'cordon':cordon},open('infra.pkl','wb'))
