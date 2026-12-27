import json, numpy as np, cv2, warnings
warnings.filterwarnings("ignore")
from shapely.geometry import shape
from shapely.ops import unary_union, transform, nearest_points
from pyproj import Transformer
fw = Transformer.from_crs(4326, 32721, always_xy=True).transform
D='/home/claude/visorurbanocolon/artifacts/colon-3d/public/data'
calles=json.load(open(D+'/Calle.geojson'))['features']
idx={}
for f in calles:
    n=f['properties']['CALLE'] or ''
    idx.setdefault(n,[]).append(transform(fw,shape(f['geometry'])))
L={k:unary_union(v) for k,v in idx.items()}
K=2447/2296
V=[(535,'NESTOR KIRCHNER EX N° 25'),(572,'N° 23'),(612,'CALLE DR. RAUL R. ALFONSIN'),(693,'EVITA'),(731,'J. BERNARD'),(772,'G. C. RIO IGUAZU'),(812,'AGUSTIN CRAVIOTTO'),(853,'BVARD. FERRARI'),(890,'B. MITRE'),(932,'TUCUMAN'),(966,'MARTIN REIBEL'),(1008,'NOAILLES'),(1047,'M. MORENO'),(1080,'AVDA. GRAL. URQUIZA'),(1110,'12 DE ABRIL'),(1148,'SAN MARTIN'),(1185,'S. BOLIVAR'),(1228,'E. GOUCHON'),(1270,'CHACABUCO'),(1308,'ALBERDI'),(1345,'PASO DE LOS ANDES'),(1388,'BVARD. GAILLARD'),(1428,'ROCAMORA'),(1468,'AVDA. PAYSANDU'),(1508,'MARINO LIMA'),(1548,'COMBT. DE MALVINAS'),(1585,'TRATADO DEL PILAR'),(1625,'BATALLA DE CEPEDA'),(1665,'M. VIOLLAZ'),(1705,'M. SABATIER')]
H=[(1280,'BROWN','A. PEYRET'),(1238,'J. J. PASO','BELGRANO'),(1200,'LUGONES','3 DE FEBRERO'),(1159,'F. LAPRIDA','LAVALLE'),(1119,'L. N. ALEM','SARMIENTO'),(1081,'ESTEVA BERGA','BALCARCE'),(1040,'ANDRADE','MAIPU'),(999,'25 DE MAYO','9 DE JULIO'),(961,'ARTIGAS','SOURIGUES'),(921,'HERNANDEZ','GRAL. PAZ'),(891,'AVDA. GÜEMES','PRESIDENTE PERON'),(862,'PTRO. COT','ALVEAR'),(820,'HIPOLITO VIEYTES','PRIMERA JUNTA'),(781,'CASTELLI','SALTA'),(741,'LEGUIZAMON','FRANCISCO CREPPY'),(701,'MONTEAGUDO','GRAL. RAMIREZ'),(660,'BVARD. L. GONZALEZ','BVARD. SANGUINETTI'),(619,'CIPRIANO BERIN','CELIA PELLENC'),(580,'CANTON DE VALAIS','PRESIDENTE A. ILLIA'),(540,'J. DURAN','PROF. R. VERGNIAUD'),(500,'RUFINO MIR','ANGELA SANTA CRUZ'),(463,'MARIANO REBORD','PROF. J. CONTE GRAND'),(421,'LAS PIEDRAS (S)','PIAMONTE'),(382,'FLORENTINA GOMEZ MIRANDA (EX.NS20)','SOL. ARAUJO PENON'),(343,'PTRO. LANTELME','PBRO. JORGE DUCE'),(302,'MADRE ISABEL FERNANDEZ','EDUARDO TORRIERI EX N*24')]
px=[];geo=[];lab=[]
for x,vn in V:
    if vn not in L: print('falta',vn); continue
    for y,hl,hr in H:
        best=None
        for hn in (hl,hr):
            if hn not in L: continue
            a,b=nearest_points(L[vn],L[hn]); d=a.distance(b)
            if d<25 and (best is None or d<best[0]): best=(d,a)
        if best: px.append((x*K,y*K)); geo.append(best[1].coords[0]); lab.append((vn,hl))
px=np.array(px,float); geo=np.array(geo,float)
print('GCP',len(px))
Hm,mask=cv2.findHomography(px,geo,cv2.RANSAC,25.0)
pr=cv2.perspectiveTransform(px[None],Hm)[0]; err=np.hypot(*(pr-geo).T)
print('inliers',mask.sum(),'err med',np.median(err[mask.ravel()==1]),'p90',np.percentile(err[mask.ravel()==1],90))
bad=[(lab[i],round(err[i])) for i in np.argsort(-err)[:12]]; print(bad)
np.save('H.npy',Hm); json.dump({'px':px.tolist(),'geo':geo.tolist(),'ok':mask.ravel().tolist()},open('gcp.json','w'))
