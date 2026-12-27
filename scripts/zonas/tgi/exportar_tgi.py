import pickle, json, warnings
warnings.filterwarnings("ignore")
from shapely.geometry import shape, mapping
from shapely.ops import unary_union, transform
from pyproj import Transformer
fw=Transformer.from_crs(4326,32721,always_xy=True).transform; bw=Transformer.from_crs(32721,4326,always_xy=True).transform
def r(c):
    if isinstance(c[0],(list,tuple)): return [r(x) for x in c]
    return [round(c[0],6),round(c[1],6)]
out=pickle.load(open('categorias.pkl','rb'))
DEF={'A':'Inmuebles con servicios, cordón cuneta y pavimento (hormigón, asfalto o articulado)','B':'Inmuebles con servicios y cordón cuneta',
     'C':'Resto del núcleo urbano, y periurbano urbanizado con calles abiertas (Tratamiento Urbano)','D':'Sector productivo (Ord. 130/22) y resto del área periurbana'}
ALI={'A':'0,1408 %','B':'0,1222 %','C':'0,1037 %','D':'0,0742 %'}; MIN={'A':'$ 26.974','B':'$ 21.902','C':'$ 17.107','D':'$ 7.342'}
BAL={'A':'350 %','B':'200 %','C':'100 %','D':'—'}; COL={'A':'#dc2626','B':'#f59e0b','C':'#3b82f6','D':'#94a3b8'}
feats=[]
for cat in 'ABCD':
    gs=[transform(fw,shape(f['geometry'])).buffer(0.6) for f in out if f['properties']['cat']==cat]
    u=unary_union(gs).buffer(-0.6).simplify(1.0)
    m=mapping(transform(bw,u)); m={'type':m['type'],'coordinates':r(m['coordinates'])}
    feats.append({'type':'Feature','geometry':m,'properties':{'CATEGORIA':cat,'DEFINICION':DEF[cat],'ALICUOTA_BIMESTRAL':ALI[cat],'MINIMO_BIMESTRAL':MIN[cat],
        'RECARGO_BALDIO':BAL[cat],'PARCELAS':len(gs),'NORMA':'Código Tributario Municipal, parte impositiva (dic. 2026), Arts. 218 y 219',
        'ORIGEN':'Estimada: cordón cuneta del plano municipal (actualizado 29/11/2021) y pavimento del plano 13/06/2023 (sin las calles de ripio); no reemplaza la categoría registrada en Catastro','_fill':COL[cat]}})
s=json.dumps({'type':'FeatureCollection','features':feats},ensure_ascii=False,separators=(',',':'))
open('/home/claude/visorurbanocolon/artifacts/colon-3d/public/data/categorias_tgi.geojson','w',encoding='utf-8').write(s); print(len(s))
