"""Capas de pavimento y cordón cuneta por cuadra (sobre los ejes de la capa Calle)."""
import json, pickle, re, warnings, sys
warnings.filterwarnings("ignore")
from shapely.geometry import shape, mapping
from shapely.ops import transform
from shapely import prepare
from pyproj import Transformer
fw=Transformer.from_crs(4326,32721,always_xy=True).transform; bw=Transformer.from_crs(32721,4326,always_xy=True).transform
D='/home/claude/visorurbanocolon/artifacts/colon-3d/public/data'
I=pickle.load(open('infra.pkl','rb'))
pav={k:v.buffer(6) for k,v in I['pav'].items()}; [prepare(v) for v in pav.values()]
cor={k:v.buffer(14) for k,v in I['cordon'].items()}; [prepare(v) for v in cor.values()]
def obra(L):
    m=re.search(r'(20\d\d)',L); anio=m.group(1) if m else 'Sin año en el plano'
    if re.search(r'EXIST',L,re.I): anio='Existente' if not m else anio+' (existente)'
    eje='Cuadrilla municipal' if re.search(r'CUADRILLA',L,re.I) else 'Áridos' if re.search(r'ARIDOS',L,re.I) else 'CAFESG' if re.search(r'CAFESG|CCUN',L,re.I) else ''
    return anio, eje
def r(c):
    if isinstance(c[0],(list,tuple)): return [r(x) for x in c]
    return [round(c[0],6),round(c[1],6)]
P=[];C=[];res={}
for f in json.load(open(D+'/Calle.geojson'))['features']:
    g=transform(fw,shape(f['geometry']))
    if g.length<5: continue
    n=f['properties']['CALLE'] or ''
    fr={k:g.intersection(v).length/g.length for k,v in pav.items()}
    tipo,mx=max(fr.items(),key=lambda t:t[1]) if fr else (None,0)
    geo={'type':g.geom_type,'coordinates':r(mapping(transform(bw,g))['coordinates'])}
    pavimentada = mx>=0.5 and tipo in I['PAVIMENTO']
    if mx>=0.5:
        P.append({'type':'Feature','geometry':geo,'properties':{'CALLE':n,'TIPO':tipo,'PAVIMENTO':'Sí' if pavimentada else 'No (ripio)',
            'FUENTE':'Plano municipal de pavimento rígido y flexible, 13/06/2023 (esquemático, ubicación aproximada)'}})
    fc={k:g.intersection(v).length/g.length for k,v in cor.items()}
    k,mc=max(fc.items(),key=lambda t:t[1]) if fc else (None,0)
    if mc>=0.5:
        anio,eje=obra(k)
        C.append({'type':'Feature','geometry':geo,'properties':{'CALLE':n,'OBRA':k,'AÑO':anio,'EJECUTOR':eje,
            'FUENTE':'Plano municipal de cordón cuneta, actualizado 29/11/2021 (esquemático, ubicación aproximada)'}})
    res[id(f)]=None
for fn,fs in [('pavimento.geojson',P),('cordon_cuneta.geojson',C)]:
    s=json.dumps({'type':'FeatureCollection','features':fs},ensure_ascii=False,separators=(',',':'))
    open(f'{D}/{fn}','w',encoding='utf-8').write(s); print(fn,len(fs),len(s))
import collections
print(collections.Counter(p['properties']['TIPO'] for p in P)); print(collections.Counter(c['properties']['AÑO'] for c in C).most_common(30))
