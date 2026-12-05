import json,struct,numpy as np
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,path):
        b=open(path,'rb').read(); l=struct.unpack('<I',b[12:16])[0]
        s.j=json.loads(b[20:20+l]); o=20+l; s.bvs=list(s.j['bufferViews'])
        bl=struct.unpack('<I',b[o:o+4])[0]; s.bin=b[o+8:o+8+bl]
    def acc(s,i):
        a=s.j['accessors'][i]; n=NC[a['type']]; dt=np.dtype(CT[a['componentType']])
        if 'bufferView' not in a: return np.zeros((a['count'],n),dt)
        bv=s.bvs[a['bufferView']]; off=bv.get('byteOffset',0)+a.get('byteOffset',0)
        stride=bv.get('byteStride',dt.itemsize*n)
        if stride==dt.itemsize*n:
            arr=np.frombuffer(s.bin,dt,a['count']*n,off).reshape(a['count'],n)
        else:
            arr=np.lib.stride_tricks.as_strided(np.frombuffer(s.bin,np.uint8,offset=off),
              shape=(a['count'],n),strides=(stride,dt.itemsize)).view(dt) if False else np.array([np.frombuffer(s.bin,dt,n,off+k*stride) for k in range(a['count'])])
        if a.get('normalized') and dt.kind in 'ui': arr=arr.astype(np.float32)/np.iinfo(dt).max
        return arr.copy()
    def view(s,i):
        bv=s.bvs[i];o=bv.get('byteOffset',0);return s.bin[o:o+bv['byteLength']]
class Writer:
    """Rebuild a glTF JSON+bin: call add(bytes)->bufferView index."""
    def __init__(s,j): s.j=j; s.chunks=[]; s.size=0; s.j['bufferViews']=[]
    def add(s,data,target=None):
        pad=(-s.size)%4
        if pad: s.chunks.append(b'\0'*pad); s.size+=pad
        bv={'buffer':0,'byteOffset':s.size,'byteLength':len(data)}
        if target: bv['target']=target
        s.chunks.append(data); s.size+=len(data); s.j['bufferViews'].append(bv); return len(s.j['bufferViews'])-1
    def accessor(s,arr,ctype,typ,target=None,minmax=False,normalized=False):
        arr=np.ascontiguousarray(arr)
        a={'bufferView':s.add(arr.tobytes(),target),'componentType':ctype,'count':int(arr.shape[0]),'type':typ}
        if normalized: a['normalized']=True
        if minmax:
            a['min']=[float(x) for x in arr.reshape(arr.shape[0],-1).min(0)]; a['max']=[float(x) for x in arr.reshape(arr.shape[0],-1).max(0)]
        s.j['accessors'].append(a); return len(s.j['accessors'])-1
    def save(s,path):
        b=b''.join(s.chunks); b+=b'\0'*((-len(b))%4)
        s.j['buffers']=[{'byteLength':len(b)}]
        js=json.dumps(s.j,separators=(',',':')).encode(); js+=b' '*((-len(js))%4)
        out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(b),0x004E4942)+b
        open(path,'wb').write(out)
