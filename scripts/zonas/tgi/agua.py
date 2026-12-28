"""Red de agua desde el plano municipal (AGUA - ACOSTA, actualizado 29/11/2021).
El DWG tiene tres copias del plano: por material y diámetro (desplazada +12682,-8996 respecto del
plano de pavimento), por diámetro de asbesto cemento (+19155) y por año de ejecución (+27091)."""
import json, re, numpy as np, cv2, warnings, collections
warnings.filterwarnings("ignore")
from shapely.geometry import LineString, mapping
from shapely.ops import unary_union, transform
from shapely.strtree import STRtree
from pyproj import Transformer
bw=Transformer.from_crs(32721,4326,always_xy=True).transform
H=np.load('H_cad.npy')
def tr(pts): return cv2.perspectiveTransform(np.array(pts,float)[:,:2][None],H)[0]
def fix(s):
    try: return s.encode('cp1252').decode('utf-8')
    except Exception: return s
d=json.load(open('/tmp/dwg/agua.geojson'))['features']
def lineas(dx,dy):
    for x in d:
        g=x.get('geometry')
        if not g or g['type']!='LineString' or len(g['coordinates'])<2: continue
        X,Y=g['coordinates'][0][:2]
        if not(42500<X+dx<48500 and 3700<Y+dy<7800): continue
        L=fix((x.get('properties') or {}).get('Layer') or '')
        yield L, LineString(tr([(c[0]+dx,c[1]+dy) for c in g['coordinates']]))
MAT=re.compile(r'^(PVC|ABESTOCEMENTO|ACERO)\s*(\d+)$')
red=[]
for L,g in lineas(12682,-8996):
    m=MAT.match(L)
    if m:
        mat={'PVC':'PVC','ABESTOCEMENTO':'Asbesto cemento','ACERO':'Acero'}[m.group(1)]; red.append((g,mat,int(m.group(2)),'Existente'))
    elif L=='CAÑERIA PVC': red.append((g,'PVC',None,'Existente'))
    elif L.startswith('Diám') and 'AC' in L:
        red.append((g,'Asbesto cemento',int(re.search(r'\d+',L).group()),'Existente'))
    elif L in('RED A EJECUTAR','RED 1RA ETAPA'): red.append((g,None,None,'A ejecutar' if 'EJECUTAR' in L else 'Red 1ª etapa'))
anios=[(g,int(re.search(r'20\d\d',L).group())) for L,g in lineas(27091,-8996) if re.match(r'AGUA 20\d\d$',L)]
tree=STRtree([a[0] for a in anios])
# Red abastecida por cada pozo (copia por año del plano: capas POZO FONAVI, OMBU, HIPOLITO, CAMPITO)
pozos=[(g,L.replace('POZO ','').title().replace('Fonavi','Fonavi').replace('Ombu','Ombú').replace('Hipolito','Hipólito')) for L,g in lineas(27091,-8996) if L.startswith('POZO ')]
ptree=STRtree([p[0] for p in pozos])
feats=[];km=collections.Counter()
for g,mat,diam,estado in red:
    if g.length<2: continue
    anio=None
    for i in tree.query(g.buffer(8)):
        a=anios[i]
        if g.intersection(a[0].buffer(8)).length>=0.5*g.length: anio=a[1]; break
    pozo=None
    for i in ptree.query(g.buffer(8)):
        if g.intersection(pozos[i][0].buffer(8)).length>=0.5*g.length: pozo='Pozo '+pozos[i][1]; break
    p={'MATERIAL':mat or 'Sin dato','ABASTECIDA_POR':pozo,'DIAMETRO_MM':diam,'ESTADO':estado,'AÑO':anio or 'Anterior a 2004 o sin año','LARGO_M':round(g.length),
       'FUENTE':'Plano municipal de red de agua (actualizado 29/11/2021), esquemático: ubicación aproximada'}
    km[(mat,diam,estado)]+=g.length/1000
    gg=mapping(transform(bw,g)); gg={'type':gg['type'],'coordinates':[[round(c[0],6),round(c[1],6)] for c in gg['coordinates']]}
    p['_fill']='#f97316' if estado!='Existente' else {'PVC':'#3b82f6','Asbesto cemento':'#ef4444','Acero':'#a855f7'}.get(mat,'#f59e0b')
    feats.append({'type':'Feature','geometry':gg,'properties':{k:v for k,v in p.items() if v is not None}})
json.dump({'type':'FeatureCollection','features':feats},open('/home/claude/visorurbanocolon/artifacts/colon-3d/public/data/red_agua.geojson','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print(len(feats),'tramos', round(sum(km.values()),1),'km'); print(sorted(((k,round(v,1)) for k,v in km.items()),key=lambda t:-t[1])[:25])
print('con año',sum(1 for f in feats if isinstance(f['properties']['AÑO'],int)))
