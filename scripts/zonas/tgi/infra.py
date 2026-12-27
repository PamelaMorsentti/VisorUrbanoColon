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

def tipo_hatch(h):
    lay=h.dxf.layer; col=h.dxf.color; pat=h.dxf.pattern_name
    if lay=='HORMIGON':
        return {'AR-CONC':'Hormigón','DOTS':'Asfáltico','AR-HBONE':'Articulado','AR-B816':'Articulado'}.get(pat,'Hormigón')
    if lay=='ASFALTADO EN CALIENTE': return 'Asfalto en caliente'
    if lay=='PAVIMENTO EJECUTADO':
        if col==55: return 'Ripio'
        if col==30: return 'Asfalto en frío a ejecutar'
        return 'Asfalto en frío ejecutado'
    if lay.startswith('Pavimento Licitacion'): return 'Asfalto en frío a ejecutar'
    return None
PAVIMENTO={'Hormigón','Asfáltico','Articulado','Asfalto en caliente','Asfalto en frío ejecutado'}

doc=ezdxf.readfile('/tmp/dwg/pav.dxf'); msp=doc.modelspace()
pav=collections.defaultdict(list)
for h in msp.query('HATCH'):
    t=tipo_hatch(h)
    if not t: continue
    for bp in h.paths:
        try: v=[(q.x,q.y) for q in ezpath.from_hatch_boundary_path(bp,h.ocs(),h.dxf.elevation).flattening(0.5)]
        except Exception: continue
        if len(v)<3 or not en_plano(*v[0]) or en_leyenda(*v[0]): continue
        g=Polygon(tr(v)).buffer(0)
        if g.area>1: pav[t].append(g)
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
