"""Canales, zanjas (acequias), escurrimientos y puentes/alcantarillas de la restitución SHP
(F:\\SHP\\SETIEMBRE 2014: hidro.shp y otros.shp, Gauss-Krüger faja 5, EPSG 22185)."""
import shapefile, json, sys, collections
from pyproj import Transformer
t=Transformer.from_crs(22185,4326,always_xy=True).transform
SRC=sys.argv[1]; OUT=sys.argv[2]
TIPOS={('hidro','CANAL'):'Canal',('otros','CANALES'):'Canal',('hidro','ACEQUIAS'):'Zanja / acequia',('otros','ACEQUIAS'):'Zanja / acequia',
       ('hidro','ESCURRIMIENTOS'):'Escurrimiento natural',('otros','ESCURRIMIENTO'):'Escurrimiento natural',('otros','PUENTES'):'Puente / alcantarilla'}
COL={'Canal':'#ef4444','Zanja / acequia':'#3b82f6','Escurrimiento natural':'#22c55e','Puente / alcantarilla':'#f59e0b'}
feats=[];vistos=set();cnt=collections.Counter()
for n in ['hidro','otros']:
    r=shapefile.Reader(f'{SRC}/{n}',encoding='latin-1')
    for s,rec in zip(r.shapes(),r.records()):
        tp=TIPOS.get((n,rec['NOMBRE']))
        if not tp: continue
        for i,st in enumerate(s.parts):
            en=s.parts[i+1] if i+1<len(s.parts) else len(s.points)
            pts=[[round(c,6) for c in t(x,y)] for x,y in s.points[st:en]]
            if len(pts)<2: continue
            k=(tp,tuple(map(tuple,pts[:2])))
            if k in vistos: continue
            vistos.add(k); cnt[tp]+=1
            p={'TIPO':tp,'LARGO_M':round(float(rec['LARGO'])) if len(s.parts)==1 else None,
               'COTA':round(float(rec['COTA']),2) if 'COTA' in rec.as_dict() and rec['COTA'] else None,
               'FUENTE':'Restitución cartográfica municipal (SHP 2006, carpeta SETIEMBRE 2014); verificar estado actual','_fill':COL[tp]}
            feats.append({'type':'Feature','geometry':{'type':'LineString','coordinates':pts},'properties':{k:v for k,v in p.items() if v is not None}})
json.dump({'type':'FeatureCollection','features':feats},open(OUT,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print(cnt)
