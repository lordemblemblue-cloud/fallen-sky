import struct,zlib,numpy as np
def load(path):
    d=open(path,'rb').read(); ver=struct.unpack('<I',d[23:27])[0]
    def rd(o):
        if ver>=7500: end,np_,pl=struct.unpack('<QQQ',d[o:o+24]);o+=24
        else: end,np_,pl=struct.unpack('<III',d[o:o+12]);o+=12
        if end==0: return None,o
        nl=d[o];name=d[o+1:o+1+nl].decode(errors='replace');o+=1+nl
        props=[];p=o
        for _ in range(np_):
            t=chr(d[p]);p+=1
            if t in 'YCIFDL':
                f={'Y':'h','C':'?','I':'i','F':'f','D':'d','L':'q'}[t];sz=struct.calcsize(f)
                props.append(struct.unpack('<'+f,d[p:p+sz])[0]);p+=sz
            elif t in 'fdlib':
                n,enc,cl=struct.unpack('<III',d[p:p+12]);p+=12;raw=d[p:p+cl];p+=cl
                if enc: raw=zlib.decompress(raw)
                dt={'f':'<f4','d':'<f8','l':'<i8','i':'<i4','b':'u1'}[t]
                props.append(np.frombuffer(raw,dt,n))
            elif t in 'SR':
                n=struct.unpack('<I',d[p:p+4])[0];p+=4;props.append(d[p:p+n]);p+=n
        o=o+pl;kids=[]
        while o<end:
            k,o=rd(o)
            if k is None: break
            kids.append(k)
        return (name,props,kids),end
    o=27;top=[]
    while o<len(d)-200:
        n,o2=rd(o)
        if n is None: break
        top.append(n);o=o2
    return top
def child(n,name):
    for c in n[2]:
        if c[0]==name: return c
def meshes(path):
    top=load(path); objs=[n for n in top if n[0]=='Objects'][0]; out={}
    for k in objs[2]:
        if k[0]!='Geometry': continue
        nm=k[1][1].split(b'\x00')[0].decode()
        v=child(k,'Vertices')[1][0].reshape(-1,3); pvi=child(k,'PolygonVertexIndex')[1][0]
        uvl=child(k,'LayerElementUV'); uv=child(uvl,'UV')[1][0].reshape(-1,2); uvi=child(uvl,'UVIndex')[1][0]
        mapping=child(uvl,'MappingInformationType')[1][0]; ref=child(uvl,'ReferenceInformationType')[1][0]
        out[nm]=dict(v=v,pvi=pvi,uv=uv,uvi=uvi,map=mapping,ref=ref)
    return out,top
