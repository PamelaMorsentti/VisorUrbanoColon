"""Tanques elevados, accesorios de red y llaves cerradas del plano de agua (DXF convertido)."""
import ezdxf, json, numpy as np, cv2, re
from pyproj import Transformer
from shapely.geometry import Point, shape
from shapely.ops import unary_union, transform
bw=Transformer.from_crs(32721,4326,always_xy=True).transform; fw=Transformer.from_crs(4326,32721,always_xy=True).transform
H=np.load('H_cad.npy'); DX,DY=12682,-8996
D='/home/claude/visorurbanocolon/artifacts/colon-3d/public/data'
calles=unary_union([transform(fw,shape(f['geometry'])) for f in json.load(open(D+'/Calle.geojson'))['features']]).buffer(60)
doc=ezdxf.readfile('/tmp/dwg/agua.dxf'); msp=doc.modelspace()
def ll(x,y):
    X,Y=cv2.perspectiveTransform(np.array([[[x+DX,y+DY]]],float),H)[0,0]
    return (X,Y)
feats=[]
def add(x,y,tipo,col,extra=None):
    X,Y=ll(x,y)
    if not(42500<x+DX<48500 and 3700<y+DY<7800) or not calles.contains(Point(X,Y)): return
    lon,lat=bw(X,Y); p={'TIPO':tipo,'FUENTE':'Plano municipal de red de agua (29/11/2021), esquemático: ubicación aproximada','_fill':col}
    if extra: p.update(extra)
    feats.append({'type':'Feature','geometry':{'type':'Point','coordinates':[round(lon,6),round(lat,6)]},'properties':p})
for e in msp.query('CIRCLE'):
    c=e.dxf.center
    if e.dxf.layer=='Tanques elevados': add(c.x,c.y,'Tanque elevado','#0ea5e9')
    elif e.dxf.layer=='Accesorios': add(c.x,c.y,'Accesorio de red (válvula, hidrante u otro)','#a855f7')
for e in msp.query('MTEXT TEXT'):
    t=e.dxf.text if e.dxftype()=='TEXT' else e.plain_text()
    if 'LLAVE CERRADA' in t.upper(): add(e.dxf.insert.x,e.dxf.insert.y,'Llave cerrada','#ef4444')
json.dump({'type':'FeatureCollection','features':feats},open(D+'/agua_instalaciones.geojson','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
import collections; print(collections.Counter(f['properties']['TIPO'] for f in feats))
