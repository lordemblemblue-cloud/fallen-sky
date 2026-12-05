import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np,fbxread,os
from paths import EVE_HIGH,EVE_SOURCE,WORK
from gltfio import GLB
from scipy.spatial import cKDTree
EVE=EVE_HIGH
g=GLB(EVE)
prims=[(mi,pi,p) for mi,m in enumerate(g.j['meshes']) for pi,p in enumerate(m['primitives'])]
hiP=np.concatenate([g.acc(p['attributes']['POSITION']) for _,_,p in prims])
low,_=fbxread.meshes(EVE_SOURCE)
def conv(v,flip):
    w=np.stack([v[:,0],v[:,2],-v[:,1]],1)
    if flip: w=w*np.array([-1,1,-1])
    return w
allv=lambda flip:np.concatenate([conv(x['v'],flip) for x in low.values()])
tree=cKDTree(hiP)
best=None
for flip in (0,1):
    L=allv(flip); s=1.122; t=np.zeros(3)
    for it in range(40):
        X=L*s+t; d,i=tree.query(X); Y=hiP[i]
        # also reverse correspondences
        d2,i2=cKDTree(X).query(hiP[::7]); 
        A=np.concatenate([L,L[i2]]); B=np.concatenate([Y,hiP[::7]])
        mA=A.mean(0);mB=B.mean(0)
        s=((A-mA)*(B-mB)).sum()/((A-mA)**2).sum(); t=mB-s*mA
    err=np.sqrt((tree.query(L*s+t)[0]**2).mean())
    print('flip',flip,'s',s,'t',t,'rms',err)
    if best is None or err<best[0]: best=(err,flip,s,t)
np.save(os.path.join(WORK,'align.npy'),np.array([best[1],best[2],*best[3]]))
