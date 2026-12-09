import * as THREE from 'three';
import {TRAIL_COLORS,TRAIL_RANGE} from './questNavigationState.mjs';

// Geometry, animation and palette constants taken from the owner's Fable II HTML.
// MeshBasicMaterial/vertex alpha also works with Three's WebGPU renderer.
// No demo terrain, autoplay, camera or global scene replacement.
const SEGMENTS=180,SPARKLES=260;
const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
const fade=(d)=>smooth(.4,4.2,d)*(1-smooth(TRAIL_RANGE*.68,TRAIL_RANGE,d));
function makeTexture(glow=false){
 const canvas=document.createElement('canvas');canvas.width=glow?64:128;canvas.height=64;
 const ctx=canvas.getContext('2d');const img=ctx.createImageData(canvas.width,canvas.height);
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
  const a=glow?Math.max(0,1-Math.hypot((x+.5)/32-1,(y+.5)/32-1))**2:Math.max(0,1-Math.abs((y+.5)/32-1))**1.7*(.68+.32*Math.sin(x*.21+y*.17)**2);
  const i=(y*canvas.width+x)*4;img.data[i]=img.data[i+1]=img.data[i+2]=255;img.data[i+3]=Math.round(a*255);
 }
 ctx.putImageData(img,0,0);const tex=new THREE.CanvasTexture(canvas);tex.wrapS=THREE.RepeatWrapping;return tex;
}
const vertex=`attribute float aAheadDist;varying vec2 vUv;varying float vAheadDist;void main(){vUv=uv;vAheadDist=aAheadDist;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment=`
uniform float uTime,uMaxRange;uniform vec3 uCoreColor,uPrimaryColor,uSecondaryColor;varying vec2 vUv;varying float vAheadDist;
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise2D(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y);}
void main(){float fadeIn=smoothstep(.4,4.2,vAheadDist);float fadeOut=1.-smoothstep(uMaxRange*.68,uMaxRange,vAheadDist);float rangeMask=fadeIn*fadeOut;if(rangeMask<=.002)discard;
float across=abs(vUv.y-.5)*2.;float coreMask=pow(max(0.,1.-across),2.4);float softEdge=1.-smoothstep(.15,1.,across);
float eddy1=noise2D(vec2(vUv.x*.42-uTime*2.35,vUv.y*3.5+uTime*.4));float eddy2=noise2D(vec2(vUv.x*.85-uTime*3.4,vUv.y*6.-uTime*.6));float wisps=mix(eddy1,eddy2,.45);
float surge=pow(.5+.5*sin(vAheadDist*.22-uTime*4.2),5.);float dissolve=smoothstep(.18,.78,wisps+fadeOut*.48);vec3 col=mix(uSecondaryColor,uPrimaryColor,softEdge*.78+wisps*.35);col=mix(col,uCoreColor,clamp(coreMask*.85+surge*.42,0.,1.));float alpha=rangeMask*softEdge*dissolve*(.62+coreMask*.38+surge*.28);if(alpha<.005)discard;gl_FragColor=vec4(col,clamp(alpha,0.,.95));}`;
const filamentFragment=`uniform float uTime,uMaxRange,uPhaseOffset;uniform vec3 uColor;varying vec2 vUv;varying float vAheadDist;void main(){float a=smoothstep(.8,5.,vAheadDist)*(1.-smoothstep(uMaxRange*.65,uMaxRange*.98,vAheadDist))*pow(max(0.,1.-abs(vUv.y-.5)*2.),1.8)*(.55+.45*sin(vUv.x*.55-uTime*3.8+uPhaseOffset))*.72;if(a<.004)discard;gl_FragColor=vec4(uColor,a);}`;
function geometry(){const g=new THREE.BufferGeometry(),n=(SEGMENTS+1)*2;
 g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('aAheadDist',new THREE.BufferAttribute(new Float32Array(n),1));
 g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*4),4).setUsage(THREE.DynamicDrawUsage));
 const indices=[];for(let i=0;i<SEGMENTS;i++){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}g.setIndex(indices);return g;}
export function createFableQuestTrail(scene,{webgpu=false}={}){
 const group=new THREE.Group();group.name='FallenSkyPrivateGoldenQuestTrail';group.visible=false;scene.add(group);
 const ribbonTexture=makeTexture(),sparkTexture=makeTexture(true),common={transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false};
 const meshes=Array.from({length:3},(_,i)=>{
  const material=webgpu?new THREE.MeshBasicMaterial({...common,map:ribbonTexture,vertexColors:true}):
    new THREE.ShaderMaterial({...common,vertexShader:vertex,fragmentShader:i===0?fragment:filamentFragment,uniforms:{uTime:{value:0},uMaxRange:{value:TRAIL_RANGE},uCoreColor:{value:new THREE.Color()},uPrimaryColor:{value:new THREE.Color()},uSecondaryColor:{value:new THREE.Color()},uColor:{value:new THREE.Color()},uPhaseOffset:{value:i===2?.48:0}}});
  const mesh=new THREE.Mesh(geometry(),material);mesh.frustumCulled=false;mesh.renderOrder=10+i;group.add(mesh);return mesh;
 });
 // Camera-facing quads preserve the drifting golden sparkles on both renderers.
 const sparkGeo=new THREE.PlaneGeometry(1,1),sparkMat=new THREE.MeshBasicMaterial({...common,map:sparkTexture});
 const sparks=new THREE.InstancedMesh(sparkGeo,sparkMat,SPARKLES);sparks.frustumCulled=false;sparks.renderOrder=13;group.add(sparks);
 const seeds=Array.from({length:SPARKLES},()=>({d:Math.random()*TRAIL_RANGE,lateral:(Math.random()-.5)*1.1,vertical:(Math.random()-.35)*.75,speed:1.5+Math.random()*2.5,phase:Math.random()*Math.PI*2}));
 const colors=Array.from({length:5},()=>new THREE.Color());const temp=new THREE.Color(),obj=new THREE.Object3D();
 let route=[],time=0,span=0,palette='gold';const positions=Array.from({length:SEGMENTS+1},()=>new THREE.Vector3());let initialized=false;
 function setRoute(points){route=points;span=points.at(-1)?.dist||0;group.visible=span>0;}
 function sample(d,out){if(!span)return out.set(0,0,0);d=Math.max(0,Math.min(span,d));let i=1;while(i<route.length-1&&route[i].dist<d)i++;const a=route[i-1],b=route[i],t=(d-a.dist)/Math.max(.0001,b.dist-a.dist);return out.set(THREE.MathUtils.lerp(a.x,b.x,t),THREE.MathUtils.lerp(a.y,b.y,t)+.35,THREE.MathUtils.lerp(a.z,b.z,t));}
 const v=new THREE.Vector3();
 function update(dt,camera,paletteId){
  if(!group.visible||!route.length)return;time+=Math.min(.1,dt);
  palette=TRAIL_COLORS[paletteId]?paletteId:'gold';const p=TRAIL_COLORS[palette];[p.core,p.primary,p.secondary,p.a,p.b].forEach((hex,i)=>{temp.set(hex);if(!initialized)colors[i].copy(temp);else colors[i].lerp(temp,Math.min(1,dt*4.5));});initialized=true;
  for(let i=0;i<=SEGMENTS;i++)sample(i/SEGMENTS*span,positions[i]);
  for(let i=0;i<=SEGMENTS;i++){
   const d=i/SEGMENTS*span,pt=positions[i],a=positions[Math.max(0,i-1)],b=positions[Math.min(SEGMENTS,i+1)];
   const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,rx=-dz/len,rz=dx/len;
   const sway=Math.sin(d*.24-time*2.4)*.28*smooth(.5,6,d),lift=Math.cos(d*.31-time*2.9)*.12+.14;
   const cx=pt.x+rx*sway,cy=pt.y+lift,cz=pt.z+rz*sway,taper=1-smooth(TRAIL_RANGE*.65,TRAIL_RANGE,d)*.45;
   const bank=Math.sin(d*.22-time*1.8)*.24;
   for(let j=0;j<3;j++){
    const g=meshes[j].geometry,w=(j===0?.34+Math.sin(d*.35-time*2)*.06:.065)*taper,ang=d*.48-time*3.1+(j===2?Math.PI:0),off=j?Math.cos(ang)*.26*taper:0,up=j?Math.sin(ang)*.26*taper*.65:0;
    const alpha=fade(d)*(j===0?.8+.2*Math.sin(d*.22-time*4.2):.55+.4*Math.sin(d*.55-time*3.8+j));
    const col=j===0?temp.copy(colors[1]).lerp(colors[0],.35+.3*Math.sin(d*.22-time*4.2)**2):colors[j+2];
    for(let k=0;k<2;k++){const sign=k===0?-1:1,idx=i*2+k,edge=sign*w*(j===0?Math.cos(bank):1);
     g.attributes.position.setXYZ(idx,cx+rx*(off+edge),cy+up+(j===0?sign*w*Math.sin(bank):0),cz+rz*(off+edge));
     g.attributes.uv.setXY(idx,webgpu?d*.42-time*2.35:d,k);g.attributes.aAheadDist.setX(idx,d);g.attributes.color.setXYZW(idx,col.r,col.g,col.b,Math.max(0,alpha));}
   }
  }
  for(let j=0;j<3;j++){const mesh=meshes[j];for(const attr of Object.values(mesh.geometry.attributes))attr.needsUpdate=true;if(!webgpu){const u=mesh.material.uniforms;u.uTime.value=time;u.uCoreColor.value.copy(colors[0]);u.uPrimaryColor.value.copy(colors[1]);u.uSecondaryColor.value.copy(colors[2]);u.uColor.value.copy(colors[j===0?1:j+2]);}}
  for(let i=0;i<SPARKLES;i++){const s=seeds[i];s.d+=s.speed*dt;if(s.d>span)s.d=0;sample(s.d,v);obj.position.set(v.x+Math.cos(time*1.8+s.phase)*s.lateral,v.y+s.vertical+Math.sin(time*2.4+s.phase)*.18+.16,v.z+Math.sin(time*1.8+s.phase)*s.lateral);if(camera)obj.quaternion.copy(camera.quaternion);const a=fade(s.d)*(.55+.45*Math.sin(time*4+s.phase));obj.scale.setScalar(.17*Math.sqrt(Math.max(0,a)));obj.updateMatrix();sparks.setMatrixAt(i,obj.matrix);sparks.setColorAt(i,temp.copy(colors[2]).lerp(colors[0],.4+.5*a));}
  sparks.instanceMatrix.needsUpdate=true;if(sparks.instanceColor)sparks.instanceColor.needsUpdate=true;
 }
 return {setRoute,update,hide(){group.visible=false;},dispose(){scene.remove(group);for(const m of meshes){m.geometry.dispose();m.material.dispose();}sparkGeo.dispose();sparkMat.dispose();ribbonTexture.dispose();sparkTexture.dispose();}};
}
