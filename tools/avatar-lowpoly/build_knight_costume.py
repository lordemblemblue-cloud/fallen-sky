"""Knight costume bodies: the Tripo knight as a complete player body on Eve's or Adam's own rig.

python tools/avatar-lowpoly/build_knight_costume.py female|male [texture_px]

The output keeps the body file's skeleton (joint names, order, inverse binds), rig id and every animation clip,
so weapons, abilities and locomotion play exactly as on the body it replaces. Only the meshes change.
"""
import os,sys,io,json,copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.spatial import cKDTree
from PIL import Image
from gltfio import GLB,Writer
from paths import FUSED,KNIGHT_SOURCE

GENDER=sys.argv[1] if len(sys.argv)>1 else 'female'
TEX=int(sys.argv[2]) if len(sys.argv)>2 else 1024
TARGET=os.path.join(FUSED,'Female_Fused_v2.glb' if GENDER=='female' else 'Male_Fused_v2.glb')
OUT=os.path.join(FUSED,'costumes',f'Knight_{"Female" if GENDER=="female" else "Male"}.glb')
os.makedirs(os.path.dirname(OUT),exist_ok=True)
K=GLB(KNIGHT_SOURCE);T=GLB(TARGET)

def joints(g):
    sk=g.j['skins'][0];ibm=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
    names=[g.j['nodes'][i]['name'].replace('mixamorig:','') for i in sk['joints']]
    return names,{n:np.linalg.inv(m)[:3,3] for n,m in zip(names,ibm)}
kn,Kp=joints(K);tn,Tp=joints(T)
FING=['Thumb','Index','Middle','Ring','Pinky']
def child_of(b):
    for side in ('Left','Right'):
        m={side+'Shoulder':side+'Arm',side+'Arm':side+'ForeArm',side+'ForeArm':side+'Hand',side+'Hand':side+'HandMiddle1',
           side+'UpLeg':side+'Leg',side+'Leg':side+'Foot',side+'Foot':side+'ToeBase',side+'ToeBase':side+'Toe_End'}
        if b in m: return m[b]
        for f in FING:
            for n in (1,2):
                if b==f'{side}Hand{f}{n}': return f'{side}Hand{f}{n+1}'
    return {'Hips':'Spine','Spine':'Spine1','Spine1':'Spine2','Spine2':'Neck','Neck':'Head','Head':'HeadTop_End'}.get(b)
def parent_dir_bone(b):
    # bones without a usable child take their parent's direction
    if b[-1] in '34': return b[:-1]+'2'
    if b.endswith('Toe_End'): return b.replace('Toe_End','ToeBase')
    if b.endswith('ToeBase'): return b.replace('ToeBase','Foot')
    return {'HeadTop_End':'Head'}.get(b,'Hips')
def rot(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b
    if c<-0.9999: return -np.eye(3)
    vx=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+vx+vx@vx/(1+c)
def tname(b):
    # the target bone a knight bone maps to (Adam has no RightToe_End; neither body has the fourth finger joints)
    while b not in Tp:
        b=b[:-1]+'3' if b[-1]=='4' else parent_dir_bone(b)
    return b
def bone_xf(b):
    base=tname(b);d=base;c=child_of(d)
    while c is None or c not in Tp or c not in Kp:
        d=parent_dir_bone(d);c=child_of(d)
        if d=='Hips': c='Spine';break
    dk=Kp[c]-Kp[d];de=Tp[c]-Tp[d]
    R=rot(dk,de);r=np.clip(np.linalg.norm(de)/max(np.linalg.norm(dk),1e-6),0.6,1.6)
    u=dk/np.linalg.norm(dk);A=R@(np.eye(3)+(r-1)*np.outer(u,u))
    oe=Tp[base] if b==base else Tp[base]+A@(Kp[b]-Kp[base])
    return A,Kp[b],oe

prim=K.j['meshes'][0]['primitives'][0];at=prim['attributes']
P=K.acc(at['POSITION']).astype(np.float64);N=K.acc(at['NORMAL']).astype(np.float64);UV=K.acc(at['TEXCOORD_0'])
J=K.acc(at['JOINTS_0']).astype(int);W=K.acc(at['WEIGHTS_0']).astype(np.float64);F=K.acc(prim['indices']).reshape(-1,3)
W/=W.sum(1,keepdims=True)
# Tripo's rig gives the hip flaps arm/hand weight (the hands hang beside them): keep arm weights only where the arm
# chain owns the vertex (inside a capsule round the arm, and at least half arm-weighted), so raising the arms to the
# T-pose does not tear the flaps upward.
def segdist(X,a,b):
    ab=b-a;t=np.clip(((X-a)@ab)/max(ab@ab,1e-9),0,1);return np.linalg.norm(X-(a+t[:,None]*ab),axis=1)
armbone=np.array([next((s for s in ('Left','Right') if b.startswith(s) and any(k in b for k in ('Shoulder','Arm','Hand'))),'') for b in kn])
for side in ('Left','Right'):
    tip=Kp.get(side+'HandMiddle4',Kp[side+'HandMiddle3'])
    dmin=np.full(len(P),np.inf)
    for a,b,r in ((side+'Shoulder',side+'Arm',0.10),(side+'Arm',side+'ForeArm',0.075),(side+'ForeArm',side+'Hand',0.06),(side+'Hand',None,0.045)):
        dmin=np.minimum(dmin,segdist(P,Kp[a],tip if b is None else Kp[b])/r)
    armtot=sum(np.where(armbone[J[:,q]]==side,W[:,q],0) for q in range(4))
    for q in range(4):
        m=(armbone[J[:,q]]==side)&((dmin>1)|(armtot<0.5))
        W[m,q]=0
orph=W.sum(1)<1e-6;J[orph,0]=kn.index('Hips');W[orph]=0;W[orph,0]=1;W/=W.sum(1,keepdims=True)
# re-pose every knight bone onto the target body's bone
XF={b:bone_xf(b) for b in kn}
P2=np.zeros_like(P);N2=np.zeros_like(N)
for q in range(4):
    for ji,b in enumerate(kn):
        m=J[:,q]==ji
        if not m.any(): continue
        A,ok,oe=XF[b];w=W[m,q:q+1]
        P2[m]+=w*((P[m]-ok)@A.T+oe);N2[m]+=w*(N[m]@np.linalg.inv(A))
N2/=np.linalg.norm(N2,axis=1,keepdims=True)
# skin with the target body's own weights (distance-weighted nearest skin vertices, top four)
bodyNode=next(n for n in T.j['nodes'] if n.get('name') in ('Female_Body','Male_Body'))
bp=T.j['meshes'][bodyNode['mesh']]['primitives']
BP=np.concatenate([T.acc(p['attributes']['POSITION']) for p in bp]).astype(np.float64)
BJ=np.concatenate([T.acc(p['attributes']['JOINTS_0']) for p in bp]).astype(int)
BW=np.concatenate([T.acc(p['attributes']['WEIGHTS_0']) for p in bp]).astype(np.float64)
dd,nn=cKDTree(BP).query(P2,10)
Jo=np.zeros((len(P),4),np.uint16);Wo=np.zeros((len(P),4),np.float32)
for i in range(len(P)):
    wv=1/(dd[i]+0.004)**2;acc={}
    for k,v in enumerate(nn[i]):
        for q in range(4):
            if BW[v,q]>0: acc[BJ[v,q]]=acc.get(BJ[v,q],0)+wv[k]*BW[v,q]
    top=sorted(acc.items(),key=lambda z:-z[1])[:4];t=sum(x for _,x in top)
    for q,(a,b) in enumerate(top): Jo[i,q]=a;Wo[i,q]=b/t
# drop faces the refit stretched (Tripo strips joining armpit to hip)
def maxedge(X): return np.max(np.stack([np.linalg.norm(X[F[:,a]]-X[F[:,b]],axis=1) for a,b in ((0,1),(1,2),(2,0))],1),1)
keep=~((maxedge(P2)>2.5*maxedge(P))&(maxedge(P2)>0.05));F=F[keep]
# drop small detached fragments floating away from the body (Tripo leftovers; skinned to two bones they streak)
from scipy.sparse.csgraph import connected_components
from scipy.sparse import coo_matrix
_,wid=np.unique(P2.round(5),axis=0,return_inverse=True);wid=wid.ravel()
e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);nv=wid.max()+1
_,lab=connected_components(coo_matrix((np.ones(len(e)),(wid[e[:,0]],wid[e[:,1]])),shape=(nv,nv)),directed=False)
flab=lab[wid[F[:,0]]];sizes=np.bincount(flab)
bodyd=cKDTree(BP).query(P2[F].mean(1))[0]
compd=np.array([bodyd[flab==c].min() if sizes[c] else 0 for c in range(len(sizes))])
stray=(sizes[flab]<40)&(compd[flab]>0.03)
print('stray fragment faces dropped',int(stray.sum()))
F=F[~stray]
used=np.unique(F);remap=-np.ones(len(P),int);remap[used]=np.arange(len(used));F=remap[F]
P2,N2,UV,Jo,Wo=P2[used],N2[used],UV[used],Jo[used],Wo[used]

# ---- write: the target body file with its meshes replaced by the knight
g=T;j=copy.deepcopy(T.j)
mesh_acc=set()
for m in j['meshes']:
    for p in m['primitives']:
        mesh_acc|=set(p['attributes'].values());mesh_acc.add(p['indices'])
        for tg in p.get('targets',[]): mesh_acc|=set(tg.values())
w=Writer(j);old=T.j['accessors'];j['accessors']=[];remapA={}
for i,a in enumerate(old):
    if i in mesh_acc: continue
    na=dict(a);na['bufferView']=w.add(T.view(a['bufferView']));j['accessors'].append(na);remapA[i]=len(j['accessors'])-1
for sk in j['skins']: sk['inverseBindMatrices']=remapA[sk['inverseBindMatrices']]
for an in j.get('animations',[]):
    for sm in an['samplers']: sm['input']=remapA[sm['input']];sm['output']=remapA[sm['output']]
# knight material and textures
mat=copy.deepcopy(K.j['materials'][0]);mat['name']='Knight_Costume'
j['images']=[];j['textures']=[];j['samplers']=[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}]
def addtex(ti):
    im=K.j['images'][K.j['textures'][ti]['source']];img=Image.open(io.BytesIO(K.view(im['bufferView'])))
    if max(img.size)>TEX: img.thumbnail((TEX,TEX),Image.LANCZOS)
    b=io.BytesIO();img.convert('RGB').save(b,'JPEG',quality=86,optimize=True)
    j['images'].append({'bufferView':w.add(b.getvalue()),'mimeType':'image/jpeg','name':f'knight_{len(j["images"])}'})
    j['textures'].append({'sampler':0,'source':len(j['images'])-1});return len(j['textures'])-1
pb=mat.get('pbrMetallicRoughness',{})
for key in ('baseColorTexture','metallicRoughnessTexture'):
    if key in pb: pb[key]={'index':addtex(pb[key]['index'])}
if 'normalTexture' in mat: mat['normalTexture']={'index':addtex(mat['normalTexture']['index'])}
j['materials']=[mat]
pr={'attributes':{'POSITION':w.accessor(P2.astype(np.float32),5126,'VEC3',34962,minmax=True),
    'NORMAL':w.accessor(N2.astype(np.float32),5126,'VEC3',34962),'TEXCOORD_0':w.accessor(UV.astype(np.float32),5126,'VEC2',34962),
    'JOINTS_0':w.accessor(Jo.astype(np.uint8),5121,'VEC4',34962),'WEIGHTS_0':w.accessor(Wo,5126,'VEC4',34962)},
    'indices':w.accessor(F.astype(np.uint16).reshape(-1,1),5123,'SCALAR',34963),'material':0}
j['meshes']=[{'name':'Knight_Costume','primitives':[pr]}]
for nd in j['nodes']:
    if 'mesh' in nd:
        if nd.get('name') in ('Female_Body','Male_Body'): nd['mesh']=0   # keeps the body node name and skin
        else: nd.pop('mesh',None);nd.pop('skin',None)                     # hair node stays as an empty transform
        nd.pop('weights',None)
j['extras']={**j.get('extras',{}),'costume':'knight','costumeSource':'tools/avatar-lowpoly/source/knight_tripo.glb'}
j['asset']={'generator':'Fallen Sky tools/avatar-lowpoly','version':'2.0'}
w.save(OUT)
print(GENDER,'verts',len(P2),'tris',len(F),'dropped',int((~keep).sum()),'->',OUT,os.path.getsize(OUT))
