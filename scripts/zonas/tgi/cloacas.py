"""Red cloacal desde el plano municipal (CLOACAS - CAMPODONICO, 01/06/2022, convertido a DXF).
El plano está desplazado (-13351, +10521) respecto del plano de pavimento, que se ubicó con cruces de calles."""
import ezdxf, json, re, numpy as np, cv2, warnings, collections
warnings.filterwarnings("ignore")
from ezdxf import path as ezpath
from shapely.geometry import LineString, Point, mapping
from shapely.strtree import STRtree
from shapely.ops import transform
from pyproj import Transformer
bw=Transformer.from_crs(32721,4326,always_xy=True).transform
H=np.load('H_cad.npy'); DX,DY=-13351,10521
def tr(pts): return cv2.perspectiveTransform(np.array([(x+DX,y+DY) for x,y in pts],float)[None],H)[0]
doc=ezdxf.readfile('/tmp/dwg/cloaca.dxf'); msp=doc.modelspace()
def tipo(L):
    u=L.upper()
    if 'A EJECUTAR' in u: return 'Colectora a ejecutar'
    if 'MAXIMA' in u: return 'Cloaca máxima'
    if 'IMPULS' in u: return 'Cañería de impulsión'
    if 'NEXO' in u: return 'Nexo cloacal (CAFESG)'
    if 'BOMBEO DOMICILIARIO' in u: return 'Bombeo domiciliario'
    if 'PRIMARIA' in u: return 'Cañería primaria'
    if 'SIN CONEX' in u: return 'Colector sin conexiones'
    if 'CLOACA' in u or 'CLOACAS' in u: return 'Colectora'
    return None
def anio(L):
    m=re.search(r'(20\d\d)',L); return int(m.group(1)) if m else None
# textos de diámetro y cotas (en coordenadas del plano)
diam=[(e.dxf.insert.x,e.dxf.insert.y,e.dxf.text.strip()) for e in msp.query('TEXT') if e.dxf.layer in('Diámetros Colectora','CLOACA') and re.search(r'\d{2,3}',e.dxf.text)]
dtree=STRtree([Point(x,y) for x,y,_ in diam])
cotas=[(e.dxf.insert.x,e.dxf.insert.y,e.dxf.text.strip()) for e in msp.query('TEXT[layer=="Cotas de nivel"]')]
ctree=STRtree([Point(x,y) for x,y,_ in cotas])
def mat_diam(t):
    m=re.search(r'(PVC|H[º°o]|AC|PEAD)?\s*[ØøD]?\s*(\d{2,3})',t,re.I)
    if not m: return None,None
    mat={'PVC':'PVC','AC':'Asbesto cemento','PEAD':'PEAD'}.get((m.group(1) or '').upper(),'Hormigón' if m.group(1) else None)
    return mat,int(m.group(2))
feats=[];km=collections.Counter()
for e in msp.query('LINE LWPOLYLINE ARC'):
    t=tipo(e.dxf.layer)
    if not t: continue
    try: v=[(q.x,q.y) for q in ezpath.make_path(e).flattening(0.5)]
    except Exception: continue
    if len(v)<2: continue
    cad=LineString(v); mid=cad.interpolate(0.5,normalized=True)
    mat=dia=None
    i=dtree.nearest(mid)
    if i is not None and Point(diam[i][:2]).distance(cad)<15: mat,dia=mat_diam(diam[i][2])
    g=LineString(tr(v))
    if g.length<1: continue
    p={'TIPO':t,'AÑO':anio(e.dxf.layer) or ('Existente' if 'EXIST' in e.dxf.layer.upper() else 'Sin año en el plano'),
       'MATERIAL':mat,'DIAMETRO_MM':dia,'CAPA_PLANO':e.dxf.layer,'LARGO_M':round(g.length),
       'FUENTE':'Plano municipal de red cloacal (01/06/2022), esquemático: ubicación aproximada'}
    p['_fill']={'Colectora':'#22c55e','Cañería de impulsión':'#ef4444','Cloaca máxima':'#a855f7','Nexo cloacal (CAFESG)':'#06b6d4','Colector sin conexiones':'#94a3b8','Colectora a ejecutar':'#f97316','Bombeo domiciliario':'#eab308','Cañería primaria':'#16a34a'}[t]
    km[t]+=g.length/1000
    gg=mapping(transform(bw,g)); gg={'type':gg['type'],'coordinates':[[round(c[0],6),round(c[1],6)] for c in gg['coordinates']]}
    feats.append({'type':'Feature','geometry':gg,'properties':{k:v for k,v in p.items() if v is not None}})
# Fuera de la ciudad hay detalles e insertos del plano (en el río y al noroeste): se descartan
# los elementos a más de 40 m de cualquier calle del catastro.
from shapely.ops import unary_union
from pyproj import Transformer as _T
_fw=_T.from_crs(4326,32721,always_xy=True).transform
from shapely.geometry import shape as _shape
calles=unary_union([transform(_fw,_shape(f['geometry'])) for f in json.load(open('/home/claude/visorurbanocolon/artifacts/colon-3d/public/data/Calle.geojson'))['features']]).buffer(40)
from shapely import prepare; prepare(calles)
def en_ciudad(geo):
    g=transform(_fw,_shape(geo)); return calles.contains(g.interpolate(0.5,normalized=True)) and calles.contains(Point(g.coords[0])) and calles.contains(Point(g.coords[-1]))
antes=len(feats); km=collections.Counter()
feats=[f for f in feats if en_ciudad(f['geometry'])]
for f in feats: km[f['properties']['TIPO']]+=f['properties']['LARGO_M']/1000
print('descartados fuera de la ciudad',antes-len(feats))
bocas=[]
for e in msp.query('CIRCLE'):
    if e.dxf.layer not in('CLOACA','CLOACA EXIST','BR Y CAÑERIA'): continue
    c=e.dxf.center; pt=Point(c.x,c.y); cota=None
    j=ctree.nearest(pt)
    if j is not None and Point(cotas[j][:2]).distance(pt)<12: cota=cotas[j][2]
    x,y=tr([(c.x,c.y)])[0]; lon,lat=bw(x,y)
    p={'TIPO':'Boca de registro','COTA_TERRENO':cota,'FUENTE':'Plano municipal de red cloacal (01/06/2022), esquemático'}
    if not calles.contains(Point(*transform(_fw,Point(lon,lat)).coords[0])): continue
    bocas.append({'type':'Feature','geometry':{'type':'Point','coordinates':[round(lon,6),round(lat,6)]},'properties':{k:v for k,v in p.items() if v}})
D='/home/claude/visorurbanocolon/artifacts/colon-3d/public/data'
json.dump({'type':'FeatureCollection','features':feats},open(D+'/red_cloacal.geojson','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
json.dump({'type':'FeatureCollection','features':bocas},open(D+'/bocas_registro_cloaca.geojson','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print(len(feats),'tramos',round(sum(km.values()),1),'km',{k:round(v,1) for k,v in km.most_common()})
print('con diámetro',sum(1 for f in feats if 'DIAMETRO_MM' in f['properties']),'bocas',len(bocas),'con cota',sum(1 for b in bocas if 'COTA_TERRENO' in b['properties']))
print(collections.Counter((f['properties'].get('MATERIAL'),f['properties'].get('DIAMETRO_MM')) for f in feats).most_common(10))
