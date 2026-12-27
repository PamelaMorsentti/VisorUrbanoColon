import ezdxf, json, numpy as np, cv2, warnings, unicodedata, re
warnings.filterwarnings("ignore")
from shapely.geometry import shape
from shapely.ops import unary_union, transform, nearest_points
from pyproj import Transformer
fw=Transformer.from_crs(4326,32721,always_xy=True).transform
D='/home/claude/visorurbanocolon/artifacts/colon-3d/public/data'
calles=json.load(open(D+'/Calle.geojson'))['features']
idx={}
for f in calles:
    n=f['properties']['CALLE'] or ''
    if 'COL.H' in n: continue
    idx.setdefault(n,[]).append(transform(fw,shape(f['geometry'])))
L={k:unary_union(v) for k,v in idx.items()}
MAP={'AVDA. URQUIZA':'AVDA. GRAL. URQUIZA','CALLE MORENO':'M. MORENO','CALLE BOLIVAR':'S. BOLIVAR','CALLE GOUCHON':'E. GOUCHON',
'CALLE REIBEL':'MARTIN REIBEL','C. PASO DE LOS ANDES':'PASO DE LOS ANDES','CALLE CRAVIOTTO':'AGUSTIN CRAVIOTTO','CALLE PAYSANDU':'AVDA. PAYSANDU',
'CALLE BERNARD':'J. BERNARD','CALLE RIO IGUAZU':'G. C. RIO IGUAZU','CALLE MITRE':'B. MITRE','BVARD FERRARI':'BVARD. FERRARI','CALLE LIMA':'MARINO LIMA',
'CALLE N 23':'N° 23','C. COMB. DE MALVINAS':'COMBT. DE MALVINAS','C. TRATADO DEL PILAR':'TRATADO DEL PILAR','C. BATALLA DE CEPEDA':'BATALLA DE CEPEDA',
'CALLE M SABATIER':'M. SABATIER','CALLE M. VIOLLAZ':'M. VIOLLAZ','CALLE N 25':'NESTOR KIRCHNER EX N° 25',
'CALLE ALTE. BROWN':'BROWN','CALLE PEYRET':'A. PEYRET','CALLE JUAN JOSE PASO':'J. J. PASO','CALLE LAPRIDA':'F. LAPRIDA','CALLE ALEM':'L. N. ALEM',
'CALLE GUEMES':'AVDA. GÜEMES','AVDA. PTE PERON':'PRESIDENTE PERON','CALLE PBRO. COT.':'PTRO. COT','CALLE VIEYTES':'HIPOLITO VIEYTES',
'CALLE PRA. JUNTA':'PRIMERA JUNTA','CALLE FCO. CREPPY':'FRANCISCO CREPPY','CALLE RAMIREZ':'GRAL. RAMIREZ','BVARD. GONZALEZ':'BVARD. L. GONZALEZ',
'CALLE C. PELLENC':'CELIA PELLENC','CALLE PTE. ILLIA':'PRESIDENTE A. ILLIA','CALLE R. VERGNIAUD':'PROF. R. VERGNIAUD','CALLE A. SANTA CRUZ':'ANGELA SANTA CRUZ',
'CALLE R. MIR':'RUFINO MIR','CALLE J. CONTE GRAND':'PROF. J. CONTE GRAND','CALLE M. REBORD':'MARIANO REBORD','CALLE LAS PIEDRAS':'LAS PIEDRAS (S)',
'CALLE LANTELME':'PTRO. LANTELME','CALLE P. DUCE.':'PBRO. JORGE DUCE','CALLE GRAL. PAZ':'GRAL. PAZ','CALLE N 20.':'FLORENTINA GOMEZ MIRANDA (EX.NS20)'}
def calle(t):
    t=t.strip()
    if t in MAP: return MAP[t]
    s=re.sub(r'^(CALLE|C\.)\s+','',t)
    return s if s in L else (t if t in L else None)
doc=ezdxf.readfile('/tmp/dwg/pav.dxf'); msp=doc.modelspace()
V=[];H=[]
for e in msp.query('TEXT[layer=="NOMBRES DE CALLES"]'):
    x,y,r=e.dxf.insert.x,e.dxf.insert.y,round(e.dxf.rotation)
    if not (42500<x<48500 and 3700<y<7500): continue
    n=calle(e.dxf.text)
    if not n: continue
    h=e.dxf.height
    if r==90: V.append((x-h/2,n))
    elif r==0: H.append((y+h/2,n,x))
print('V',len(V),'H',len(H))
# Horizontales: agrupar por y (izquierda/derecha)
px=[];geo=[];lab=[]
for x,vn in V:
    for y,hn,_ in H:
        a,b=nearest_points(L[vn],L[hn])
        if a.distance(b)<25: px.append((x,y)); geo.append(a.coords[0]); lab.append((vn,hn))
px=np.array(px);geo=np.array(geo)
Hm,mask=cv2.findHomography(px,geo,cv2.RANSAC,25.0)
pr=cv2.perspectiveTransform(px[None],Hm)[0]; err=np.hypot(*(pr-geo).T); ok=mask.ravel()==1
print('GCP',len(px),'inl',ok.sum(),'med',np.median(err[ok]),'p90',np.percentile(err[ok],90))
np.save('/home/claude/zonas/pav/H_cad.npy',Hm)
