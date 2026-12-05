import sys,io,json,base64;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np,fbxread
from gltfio import GLB,Writer
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components
from scipy.sparse import coo_matrix
from PIL import Image
import os
from paths import EVE_HIGH,EVE_LOW,EVE_SOURCE,WORK
EVE,SRC,OUT=EVE_HIGH,EVE_SOURCE,EVE_LOW
TEXMAX=int(sys.argv[1]) if len(sys.argv)>1 else 1024
g=GLB(EVE); j=g.j
al=np.load(os.path.join(WORK,'align.npy')); flip,s,t=int(al[0]),al[1],al[2:]
# ---------- high mesh tables
H=[]  # per prim dict
for mi,m in enumerate(j['meshes']):
    for pi,p in enumerate(m['primitives']):
        A=p['attributes']; d=dict(mi=mi,pi=pi,p=p)
        d['P']=g.acc(A['POSITION']).astype(np.float64); d['UV']=g.acc(A['TEXCOORD_0']).astype(np.float64)
        d['J']=g.acc(A['JOINTS_0']).astype(np.int32); d['W']=g.acc(A['WEIGHTS_0']).astype(np.float64)
        d['I']=g.acc(p['indices']).reshape(-1,3).astype(np.int64)
        d['T']=[{k:g.acc(v).astype(np.float64) for k,v in tg.items()} for tg in p.get('targets',[])]
        n=len(d['P']); I=d['I']
        e=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]])
        _,lab=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False)
        d['isl']=lab[I[:,0]]
        H.append(d)
allTri=np.concatenate([np.full(len(d['I']),k) for k,d in enumerate(H)])
allTi=np.concatenate([np.arange(len(d['I'])) for d in H])
allC=np.concatenate([d['P'][d['I']].mean(1) for d in H])
ctree=cKDTree(allC)
def closest_on_tri(p,a,b,c):
    # Ericson, vectorised over triangles a,b,c (N,3); returns point, bary (N,3)
    ab=b-a;ac=c-a;ap=p-a
    d1=(ab*ap).sum(1);d2=(ac*ap).sum(1)
    bp=p-b;d3=(ab*bp).sum(1);d4=(ac*bp).sum(1)
    cp=p-c;d5=(ab*cp).sum(1);d6=(ac*cp).sum(1)
    va=d3*d6-d5*d4;vb=d5*d2-d1*d6;vc=d1*d4-d3*d2
    N=len(a);bar=np.zeros((N,3))
    den=np.where(np.abs(va+vb+vc)<1e-20,1e-20,va+vb+vc);v=vb/den;w=vc/den;bar[:]=np.stack([1-v-w,v,w],1)
    def setm(m,val):
        bar[m]=val[m]
    # regions
    m=(d1<=0)&(d2<=0);setm(m,np.tile([1,0,0],(N,1)).astype(float))
    m2=(d3>=0)&(d4<=d3)&~m;setm(m2,np.tile([0,1,0],(N,1)).astype(float));m|=m2
    vv=d1/np.where(d1-d3==0,1e-20,d1-d3);m2=(vc<=0)&(d1>=0)&(d3<=0)&~m;setm(m2,np.stack([1-vv,vv,0*vv],1));m|=m2
    m2=(d6>=0)&(d5<=d6)&~m;setm(m2,np.tile([0,0,1],(N,1)).astype(float));m|=m2
    ww=d2/np.where(d2-d6==0,1e-20,d2-d6);m2=(vb<=0)&(d2>=0)&(d6<=0)&~m;setm(m2,np.stack([1-ww,0*ww,ww],1));m|=m2
    ww=(d4-d3)/np.where((d4-d3)+(d5-d6)==0,1e-20,(d4-d3)+(d5-d6));m2=(va<=0)&((d4-d3)>=0)&((d5-d6)>=0)&~m;setm(m2,np.stack([0*ww,1-ww,ww],1))
    q=bar[:,:1]*a+bar[:,1:2]*b+bar[:,2:]*c
    return q,bar
def nearest(p,cands):
    """cands: array of global tri ids; returns (global tri id, bary)"""
    k=allTri[cands];ti=allTi[cands]
    a=np.array([H[kk]['P'][H[kk]['I'][tt,0]] for kk,tt in zip(k,ti)]);b=np.array([H[kk]['P'][H[kk]['I'][tt,1]] for kk,tt in zip(k,ti)]);c=np.array([H[kk]['P'][H[kk]['I'][tt,2]] for kk,tt in zip(k,ti)])
    q,bar=closest_on_tri(np.tile(p,(len(a),1)),a,b,c)
    dd=((q-p)**2).sum(1);x=int(np.argmin(dd));return cands[x],bar[x],dd[x]
# island-restricted search structures
islTrees={}
def island_cands(k,isl,p,kk=24):
    key=(k,isl)
    if key not in islTrees:
        ids=np.where((allTri==k))[0]; ids=ids[H[k]['isl'][allTi[ids]]==isl]
        islTrees[key]=(ids,cKDTree(allC[ids]))
    ids,tr=islTrees[key]; q=min(kk,len(ids))
    _,ii=tr.query(p,q); return ids[np.atleast_1d(ii)]
# ---------- low mesh
low,_=fbxread.meshes(SRC)
out={k:dict(key={},pos=[],src=[],faces=[]) for k in range(len(H))}
stats=dict(faces=0)
for name,x in low.items():
    v=np.stack([x['v'][:,0],x['v'][:,2],-x['v'][:,1]],1)
    if flip: v=v*np.array([-1,1,-1])
    v=v*s+t
    hair=name.startswith('Hair')
    allowed=np.array([k for k,d in enumerate(H) if j['materials'][d['p']['material']]['name'].startswith('Hair')==hair])
    pv=x['pvi'];ends=np.where(pv<0)[0];start=0
    for e in ends:
        poly=np.concatenate([pv[start:e],[-pv[e]-1]]);start=e+1
        cen=v[poly].mean(0)
        _,ci=ctree.query(cen,96);ci=np.atleast_1d(ci);ci=ci[np.isin(allTri[ci],allowed)]
        if not len(ci): ci=np.where(np.isin(allTri,allowed))[0]
        gt,bar,_=nearest(cen,ci)
        k=allTri[gt];isl=H[k]['isl'][allTi[gt]]
        if flip: poly=poly  # winding: flip of two axes keeps handedness
        ids=[]
        for vi in poly:
            key=(int(vi),int(isl))
            o=out[k]
            if key not in o['key']:
                gt2,bar2,_=nearest(v[vi],island_cands(k,isl,v[vi]))
                o['key'][key]=len(o['pos']);o['pos'].append(v[vi]);o['src'].append((allTi[gt2],bar2))
            ids.append(o['key'][key])
        for q in range(1,len(ids)-1): out[k]['faces'].append((ids[0],ids[q],ids[q+1]))
        stats['faces']+=1
# ---------- attributes
def interp(arr,I,ti,bar): return (arr[I[ti]]*bar[:,:,None]).sum(1)
built=[]
for k,d in enumerate(H):
    o=out[k]
    if not o['pos']: built.append(None);continue
    P=np.array(o['pos']);ti=np.array([a for a,_ in o['src']]);bar=np.array([b for _,b in o['src']]);F=np.array(o['faces'],np.int64)
    I=d['I'];UV=interp(d['UV'],I,ti,bar)
    # skin weights
    n=len(P);Jo=np.zeros((n,4),np.uint8);Wo=np.zeros((n,4),np.float32)
    for i in range(n):
        acc={}
        for c in range(3):
            vv=I[ti[i],c]
            for jj,ww in zip(d['J'][vv],d['W'][vv]):
                if ww>0: acc[int(jj)]=acc.get(int(jj),0)+ww*bar[i,c]
        top=sorted(acc.items(),key=lambda z:-z[1])[:4];tot=sum(w for _,w in top) or 1
        for q,(jj,ww) in enumerate(top): Jo[i,q]=jj;Wo[i,q]=ww/tot
    # normals (welded by position within prim)
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    # check winding against high normals
    Nh=g.acc(d['p']['attributes']['NORMAL']).astype(np.float64);NI=interp(Nh,I,ti,bar)
    fdir=(fn*NI[F].mean(1)).sum(1)
    if (fdir<0).mean()>0.5: F=F[:,[0,2,1]];fn=-fn
    _,wid=np.unique(P.round(6),axis=0,return_inverse=True);wid=wid.ravel()
    acc=np.zeros((wid.max()+1,3))
    for c in range(3): np.add.at(acc,wid[F[:,c]],fn)
    Nn=acc[wid];bad=np.linalg.norm(Nn,axis=1)<1e-12;Nn[bad]=NI[bad]
    Nn/=np.linalg.norm(Nn,axis=1,keepdims=True)
    T=[{kk:interp(arr,I,ti,bar) for kk,arr in tg.items() if kk=='POSITION'} for tg in d['T']]
    hmap=I[ti,np.argmax(bar,1)].astype(np.uint16)
    built.append(dict(hmap=hmap,hcount=len(d['P']),P=P.astype(np.float32),N=Nn.astype(np.float32),UV=UV.astype(np.float32),J=Jo,W=Wo,F=F.astype(np.uint16),T=T,flipped=int((fdir<0).mean()>0.5)))
    print('prim',k,j['materials'][d['p']['material']]['name'],'verts',n,'tris',len(F),'flipped',built[-1]['flipped'])
# ---------- write GLB
mesh_acc=set()
for m in j['meshes']:
    for p in m['primitives']:
        mesh_acc|=set(p['attributes'].values());mesh_acc.add(p['indices'])
        for tg in p.get('targets',[]): mesh_acc|=set(tg.values())
old_acc=j['accessors'];old_bv=j['bufferViews']
w=Writer(j);j['accessors']=[];remap={}
for i,a in enumerate(old_acc):
    if i in mesh_acc: continue
    bv=old_bv[a['bufferView']];data=g.view(a['bufferView'])
    na=dict(a);na['bufferView']=w.add(data,bv.get('target'))
    if 'byteStride' in bv: j['bufferViews'][-1]['byteStride']=bv['byteStride']
    j['accessors'].append(na);remap[i]=len(j['accessors'])-1
for sk in j['skins']: sk['inverseBindMatrices']=remap[sk['inverseBindMatrices']]
for an in j.get('animations',[]):
    for sm in an['samplers']: sm['input']=remap[sm['input']];sm['output']=remap[sm['output']]
for im in j['images']:
    raw=g.view(im['bufferView'])
    img=Image.open(io.BytesIO(raw));
    if max(img.size)>TEXMAX:
        img=img.convert('RGB') if im['mimeType']=='image/jpeg' else img
        img.thumbnail((TEXMAX,TEXMAX),Image.LANCZOS);b=io.BytesIO()
        img.save(b,'JPEG' if im['mimeType']=='image/jpeg' else 'PNG',quality=88,optimize=True);raw=b.getvalue()
    im['bufferView']=w.add(raw)
newprims={}
for k,d in enumerate(H):
    b=built[k]
    if b is None: continue
    p=dict(d['p'])
    p['attributes']={'POSITION':w.accessor(b['P'],5126,'VEC3',34962,minmax=True),'NORMAL':w.accessor(b['N'],5126,'VEC3',34962),
      'TEXCOORD_0':w.accessor(b['UV'],5126,'VEC2',34962),'JOINTS_0':w.accessor(b['J'],5121,'VEC4',34962),'WEIGHTS_0':w.accessor(b['W'],5126,'VEC4',34962)}
    p['indices']=w.accessor(b['F'].reshape(-1,1),5123,'SCALAR',34963)
    if b['T']:
        p['targets']=[]
        for tg in b['T']:
            D=tg['POSITION'].astype(np.float32);nz=np.where(np.abs(D).max(1)>1e-6)[0].astype(np.uint16)
            a={'componentType':5126,'count':len(D),'type':'VEC3','min':[float(x) for x in D.min(0)],'max':[float(x) for x in D.max(0)]}
            if len(nz):
                a['sparse']={'count':int(len(nz)),'indices':{'bufferView':w.add(nz.tobytes()),'componentType':5123},'values':{'bufferView':w.add(np.ascontiguousarray(D[nz]).tobytes())}}
            else:
                a['sparse']={'count':1,'indices':{'bufferView':w.add(np.zeros(1,np.uint16).tobytes()),'componentType':5123},'values':{'bufferView':w.add(np.zeros(3,np.float32).tobytes())}}
            j['accessors'].append(a);p['targets'].append({'POSITION':len(j['accessors'])-1})
    # Armor body masks are baked per HIGH Eve vertex; this map lets them apply to the low body
    # (src/components/onboarding/armorBodyMask.js: low_poly_source).
    p['extras']={'low_poly_source':{'count':int(b['hcount']),'map':base64.b64encode(b['hmap'].tobytes()).decode()}}
    newprims.setdefault(d['mi'],[]).append(p)
for mi,m in enumerate(j['meshes']):
    m['primitives']=newprims.get(mi,[])
for mat in j['materials']:
    if mat['name'].startswith('Hair'): mat['doubleSided']=True  # decimated cards are single-sided
j.setdefault('extras',{})['lowPoly']={'source':'tools/avatar-lowpoly/source/eve_lowpoly_tripo.fbx','builtBy':'tools/avatar-lowpoly/build_eve_low.py'}
w.save(OUT)
print('faces',stats,'out',OUT)
