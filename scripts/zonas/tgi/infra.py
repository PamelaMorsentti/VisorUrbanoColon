"""Lee pavimento (DXF) y cordón cuneta (GeoJSON de libredwg) y los lleva a UTM 21S.
Tipos de pavimento según la leyenda del plano (capa + color + trama del hatch)."""
import ezdxf, json, numpy as np, cv2, warnings, re, pickle, collections
warnings.filterwarnings("ignore")
from ezdxf import path as ezpath
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union
H=np.load('H_cad.npy')
def tr(pts): return cv2.perspectiveTransform(np.array(pts,float)[:,:2][None],H)[0]
def en_plano(x,y): return 42500<x<48500 and 3700<y<7800
def en_leyenda(x,y): return 47250<x<47700 and 5600<y<6700

LAYER_COLOR={}
TIPO_COLOR={3:'Hormigón',114:'Hormigón',4:'Asfáltico',6:'Articulado',5:'Asfalto en frío ejecutado',
            55:'Ripio',10:'Asfalto en caliente',1:'Asfalto en caliente',30:'Asfalto en frío a ejecutar',2:'Asfalto en frío a ejecutar'}
CAPAS_PAV={'HORMIGON','PAVIMENTO EJECUTADO','ASFALTADO EN CALIENTE','Pavimento Licitacion N 02-2013'}
def color(e):
    c=e.dxf.color
    return LAYER_COLOR.get(e.dxf.layer,7) if c==256 else c
def tipo(e):
    """Tipo según el color de la leyenda del plano (verde hormigón, celeste asfáltico,
    magenta articulado, azul frío ejecutado, oliva ripio, rojo caliente, naranja a ejecutar)."""
    if e.dxf.layer not in CAPAS_PAV: return None
    return TIPO_COLOR.get(color(e))
PAVIMENTO={'Hormigón','Asfáltico','Articulado','Asfalto en caliente','Asfalto en frío ejecutado'}

doc=ezdxf.readfile('/tmp/dwg/pav.dxf'); msp=doc.modelspace()
LAYER_COLOR.update({l.dxf.name:l.dxf.color for l in doc.layers})
pav=collections.defaultdict(list)
for h in msp.query('HATCH'):
    t=tipo(h)
    if not t: continue
    for bp in h.paths:
        try: v=[(q.x,q.y) for q in ezpath.from_hatch_boundary_path(bp,h.ocs(),h.dxf.elevation).flattening(0.5)]
        except Exception: continue
        if len(v)<3 or not en_plano(*v[0]) or en_leyenda(*v[0]): continue
        g=Polygon(tr(v)).buffer(0)
        if g.area>1: pav[t].append(g)
for e in msp.query('LINE LWPOLYLINE ARC'):
    t=tipo(e)
    if not t: continue
    try: v=[(q.x,q.y) for q in ezpath.make_path(e).flattening(0.5)]
    except Exception: continue
    if len(v)<2 or not en_plano(*v[0]) or en_leyenda(*v[0]): continue
    pav[t].append(LineString(tr(v)).buffer(5))
pav={k:unary_union(v) for k,v in pav.items()}
for k,v in pav.items(): print(k,round(v.area))

def limpiar(s):
    try: s=s.encode('cp1252').decode('utf-8')
    except Exception: pass
    return s.replace('MINICIPAL','MUNICIPAL').replace('TRASA','TRAZA')
d=json.load(open('/tmp/dwg/cordon.geojson'))['features']
NO=re.compile(r'EJECUTAR|PROY|pendiente|DECRETO|TEXTO|COTA|PLUVIAL|CLOACA|MANZANA|Silueta|Vereda|DISTANC|escorrent|Nodos|ejes|Agua|BR Y|ROTULO|GENERAL|CCPROSDIM|Numero|Niveles',re.I)
SI=re.compile(r'cord|^CC|ccun|cuadrilla|aridos|cafesg|EJECUTADO',re.I)
cordon=collections.defaultdict(list)
for f in d:
    p=f.get('properties') or {}; L=p.get('Layer') or ''
    g=f.get('geometry')
    if not g or g['type'] not in('LineString','Polygon') or NO.search(L) or not SI.search(L): continue
    cs=g['coordinates'] if g['type']=='LineString' else g['coordinates'][0]
    if len(cs)<2 or not(36000<cs[0][0]<43000 and -1000<cs[0][1]<3600): continue
    cordon[limpiar(L)].append(LineString(tr([(c[0]+7983,c[1]+4408) for c in cs])))
cordon={k:unary_union(v) for k,v in cordon.items()}
print(sorted(cordon))
pickle.dump({'pav':pav,'PAVIMENTO':PAVIMENTO,'cordon':cordon},open('infra.pkl','wb'))
