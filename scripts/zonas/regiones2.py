import cv2, numpy as np, json
from skimage.graph import MCP_Geometric
K=2447/2296; S=0.5
blue=cv2.imread('blue.png',0)
blue=cv2.dilate(blue,np.ones((3,3),np.uint8),iterations=4)
b=cv2.resize(blue,None,fx=S,fy=S,interpolation=cv2.INTER_AREA)>40
bm=b.astype(np.uint8)
for (x1,y1,x2,y2) in [(1468,1150,1468,1310)]:
    cv2.line(bm,(int(x1*K*S),int(y1*K*S)),(int(x2*K*S),int(y2*K*S)),1,3)
b=bm>0
cost=np.where(b,np.inf,1.0)
seeds=[('aA',820,270),('7aA',790,430),('7eA',1020,480),('e',1150,445),('6eA',1300,325),('6aA',1505,385),('aA',1480,465),
('5e',1250,580),('5a',1460,565),('a',720,615),('e',945,680),('c',1250,690),('4e',1225,775),('4c',1345,800),('4a',1575,760),
('8e',885,760),('8a',640,800),('8c',910,810),('c',1030,820),('e',1180,870),('a',1610,920),('c',1350,935),('a',545,995),
('b',808,1005),('1c',985,965),('c',1095,995),('d',1495,1010),('d',655,1070),('1b',925,1035),('2b',1160,1115),('e',1250,1095),
('3d',1360,1110),('3b',1440,1110),('b',1500,1100),('b',1095,1140),('a',1670,1135),('2e',1205,1240),('a',1300,1210),
('3a',1415,1240),('2a',1215,1300),('1a',930,1310),('a',1080,1315),('a',745,1290)]
best=np.full(cost.shape,np.inf); who=np.full(cost.shape,-1,np.int16)
ncomp,comp=cv2.connectedComponents((~b).astype(np.uint8),connectivity=4)
seedcomp={}
for i,(c,x,y) in enumerate(seeds):
    X,Y=int(x*K*S),int(y*K*S)
    if b[Y,X]:
        ys,xs=np.where(~b[Y-8:Y+8,X-8:X+8]); Y,X=Y-8+ys[0],X-8+xs[0]
    seedcomp.setdefault(comp[Y,X],[]).append((i,Y,X))
for cc,lst in seedcomp.items():
    if len({seeds[i][0] for i,_,_ in lst})==1:
        who[comp==cc]=lst[0][0]; continue
    m=comp==cc; cst=np.where(m,1.0,np.inf); bb=np.full(cost.shape,np.inf)
    for i,Y,X in lst:
        d,_=MCP_Geometric(cst).find_costs([(Y,X)])
        upd=(d<bb)&m; bb[upd]=d[upd]; who[upd]=i
codes=np.array([s[0] for s in seeds])
np.save('who.npy',who); json.dump([s[0] for s in seeds],open('seeds.json','w'))
# vista
rng=np.random.default_rng(3); cols=rng.integers(60,255,(len(seeds)+1,3))
col=cols[who].astype(np.uint8); col[who<0]=(0,0,255); col[b]=(0,0,0)
im=cv2.resize(cv2.imread('plano_rot.png'),(who.shape[1],who.shape[0]))
out=cv2.addWeighted(im,0.45,col,0.55,0)
for i,(c,x,y) in enumerate(seeds): cv2.putText(out,c,(int(x*K*S),int(y*K*S)),0,0.6,(0,0,0),2)
cv2.imwrite('regiones2.jpg',out)
