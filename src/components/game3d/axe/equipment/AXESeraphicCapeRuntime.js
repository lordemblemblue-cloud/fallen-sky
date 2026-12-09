// Owner showcase: original cape and detached winged halo meshes and texture synthesis.
// Native materials and canvas energy textures keep the existing renderer lifecycle.
import * as THREE from 'three';
import { getEquippedAXEItems, subscribeAXEEquipmentInventory } from './AXEEquipmentInventoryStore';
import { projectCapeBehindSpheres, appendCapeSphereSpan } from './seraphicCapeCollision.mjs';
const CAPE_ID = 'axe_cape_seraphic_beta';
const norm = name => String(name || '').toLowerCase().replace(/^mixamorig[:_]?/,'').replace(/[^a-z0-9]/g,'');
const chestNames = ['upperchest','ccbasespine02','spine2','spine02','chest','spine3','spine03','spine1','spine01'];
        function mulberry32(seed) {
            let a = seed >>> 0;
            return function () {
                a |= 0; a = a + 0x6D2B79F5 | 0;
                let t = Math.imul(a ^ a >>> 15, 1 | a);
                t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
                return ((t ^ t >>> 14) >>> 0) / 4294967296;
            };
        }
        function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
        function lerp(a, b, t) { return a + (b - a) * t; }

function buildCape() {
        function synthesizeCapeTexturePack() {
            const W = 512, H = 512;
            const cDiff = document.createElement('canvas'); cDiff.width = W; cDiff.height = H;
            const cBump = document.createElement('canvas'); cBump.width = W; cBump.height = H;
            const cAlpha = document.createElement('canvas'); cAlpha.width = W; cAlpha.height = H;
            const dCtx = cDiff.getContext('2d'), bCtx = cBump.getContext('2d'), aCtx = cAlpha.getContext('2d');
            const rng = mulberry32(31415);

            // Base pearlescent ivory silk gradient
            const grad = dCtx.createLinearGradient(0, 0, 0, H);
            grad.addColorStop(0.0, '#fbfdff');
            grad.addColorStop(0.55, '#eef5fc');
            grad.addColorStop(0.86, '#dce9f8');
            grad.addColorStop(1.0, '#c8dff5');
            dCtx.fillStyle = grad;
            dCtx.fillRect(0, 0, W, H);

            bCtx.fillStyle = '#808080';
            bCtx.fillRect(0, 0, W, H);

            // Subtle silk weave texture
            for (let y = 0; y < H; y += 3) {
                const v = 122 + Math.round((rng() - 0.5) * 18);
                bCtx.fillStyle = `rgb(${v},${v},${v})`;
                bCtx.fillRect(0, y, W, 1);
            }

            // Celestial silver & pale gold embroidery filigree along side borders & central meridian
            dCtx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
            dCtx.lineWidth = 6;
            dCtx.strokeRect(20, 14, W - 40, H - 56);

            dCtx.strokeStyle = 'rgba(253, 224, 138, 0.75)';
            dCtx.lineWidth = 3;
            dCtx.strokeRect(32, 24, W - 64, H - 76);

            // Central celestial diamond star motif on the cape back
            dCtx.save();
            dCtx.translate(W * 0.5, H * 0.42);
            dCtx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
            dCtx.lineWidth = 4;
            dCtx.beginPath();
            dCtx.moveTo(0, -110); dCtx.lineTo(42, 0); dCtx.lineTo(0, 110); dCtx.lineTo(-42, 0); dCtx.closePath();
            dCtx.stroke();
            dCtx.beginPath();
            dCtx.arc(0, 0, 56, 0, Math.PI * 2);
            dCtx.stroke();
            dCtx.strokeStyle = 'rgba(253, 224, 138, 0.85)';
            dCtx.lineWidth = 2.5;
            dCtx.beginPath();
            dCtx.moveTo(0, -145); dCtx.lineTo(0, 145);
            dCtx.moveTo(-78, 0); dCtx.lineTo(78, 0);
            dCtx.stroke();
            dCtx.restore();

            // Raised embroidery bump
            bCtx.strokeStyle = '#d4d4d4';
            bCtx.lineWidth = 6;
            bCtx.strokeRect(20, 14, W - 40, H - 56);

            // Feathered / ethereal swallowtail alpha hem at bottom (y -> H)
            aCtx.fillStyle = '#ffffff';
            aCtx.fillRect(0, 0, W, H);
            for (let x = 0; x < W; x += 4) {
                const u = x / W;
                const c = Math.abs(u - 0.5) * 2.0; // 0 center .. 1 outer edge
                const hemWave = Math.cos(c * Math.PI * 2.0) * 28 + Math.sin(x * 0.12) * 14 + (rng() - 0.5) * 16;
                const cutY = H - 32 + hemWave;
                const aGrad = aCtx.createLinearGradient(0, cutY - 46, 0, cutY + 12);
                aGrad.addColorStop(0.0, 'rgba(255,255,255,1)');
                aGrad.addColorStop(0.65, 'rgba(255,255,255,0.85)');
                aGrad.addColorStop(1.0, 'rgba(0,0,0,1)');
                aCtx.fillStyle = aGrad;
                aCtx.fillRect(x, cutY - 46, 5, H - (cutY - 46) + 20);
            }

            const map = new THREE.CanvasTexture(cDiff); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 2;
            const bumpMap = new THREE.CanvasTexture(cBump); bumpMap.anisotropy = 2;
            const alphaMap = new THREE.CanvasTexture(cAlpha); alphaMap.anisotropy = 2;
            return { map, bumpMap, alphaMap };
        }
        function synthesizeMiniFeatherTexture() {
            const W = 256, H = 256;
            const cDiff = document.createElement('canvas'); cDiff.width = W; cDiff.height = H;
            const cAlpha = document.createElement('canvas'); cAlpha.width = W; cAlpha.height = H;
            const dCtx = cDiff.getContext('2d'), aCtx = cAlpha.getContext('2d');
            const rng = mulberry32(99123);

            dCtx.fillStyle = '#ffffff'; dCtx.fillRect(0, 0, W, H);
            aCtx.fillStyle = '#000000'; aCtx.fillRect(0, 0, W, H);

            for (let i = 0; i < 200; i++) {
                const t = i / 200;
                const y0 = H - t * (H - 12) - 4;
                const arch = Math.sin(Math.pow(clamp(t, 0.02, 1), 0.78) * Math.PI);
                const halfW = Math.max(4, 92 * Math.pow(clamp(arch, 0, 1), 0.68));
                [-1, 1].forEach(side => {
                    const span = halfW * (side === -1 ? 0.88 : 1.05) + (rng() - 0.5) * 6;
                    const x0 = 128 + side * 2, x1 = 128 + side * span;
                    const y1 = Math.max(2, y0 - span * 0.58);
                    dCtx.strokeStyle = '#f8fbff';
                    dCtx.lineWidth = 2.0;
                    dCtx.beginPath(); dCtx.moveTo(x0, y0); dCtx.lineTo(x1, y1); dCtx.stroke();

                    aCtx.strokeStyle = 'rgba(255,255,255,0.95)';
                    aCtx.lineWidth = 2.6;
                    aCtx.beginPath(); aCtx.moveTo(x0, y0); aCtx.lineTo(x1, y1); aCtx.stroke();
                });
            }
            aCtx.fillStyle = '#ffffff';
            aCtx.fillRect(126, 8, 4, H - 10);

            const map = new THREE.CanvasTexture(cDiff); map.colorSpace = THREE.SRGBColorSpace;
            const alphaMap = new THREE.CanvasTexture(cAlpha);
            return { map, alphaMap };
        }
 // Bake the showcase's bright edge and brush-wash band into an emissive texture.
 // No local lights or postprocessing pass: this stays luminous in the outdoor world.
 const capeTex = synthesizeCapeTexturePack();
 const hemCanvas = document.createElement('canvas');
 hemCanvas.width = hemCanvas.height = 256;
 const hemCtx = hemCanvas.getContext('2d');
 const hemPixels = hemCtx.createImageData(256,256);
 for(let y=0;y<256;y++) for(let x=0;x<256;x++){
   const u=x/255,drop=y/255;
   const brush=.5+.5*Math.sin(u*52+Math.sin(drop*18)*2.5);
   const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
   const wash=smooth(.64,.98,drop)*(.45+.55*brush);
   const band=smooth(.14,.42,wash)*(1-smooth(.42,.72,wash));
   const edge=Math.pow(Math.abs(u-.5)*2,5)*.28;
   const glow=clamp(.20+band*.72+edge+smooth(.40,.82,drop)*.16,0,1);
   const i=(y*256+x)*4;
   hemPixels.data[i]=Math.round(239*glow);
   hemPixels.data[i+1]=Math.round(249*glow);
   hemPixels.data[i+2]=Math.round(255*glow);
   hemPixels.data[i+3]=255;
 }
 hemCtx.putImageData(hemPixels,0,0);
 const hemMap=new THREE.CanvasTexture(hemCanvas);
 hemMap.colorSpace=THREE.SRGBColorSpace;
 const miniFeatherTex=synthesizeMiniFeatherTexture();
 // Original dual counter-rotating spiral equations, baked into one small
 // reusable dynamic texture instead of a renderer-specific shader.
 const vortexCanvas=document.createElement('canvas');
 const vortexSize=96;
 vortexCanvas.width=vortexCanvas.height=vortexSize;
 const vortexCtx=vortexCanvas.getContext('2d');
 const vortexPixels=vortexCtx.createImageData(vortexSize,vortexSize);
 const radius=new Float32Array(vortexSize*vortexSize);
 const angle=new Float32Array(radius.length);
 for(let y=0;y<vortexSize;y++) for(let x=0;x<vortexSize;x++){
   const i=y*vortexSize+x,px=(x+.5)/vortexSize*2-1,py=1-(y+.5)/vortexSize*2;
   radius[i]=Math.hypot(px,py);angle[i]=Math.atan2(py,px);
 }
 const vortexMap=new THREE.CanvasTexture(vortexCanvas);
 vortexMap.colorSpace=THREE.SRGBColorSpace;
 const smoothstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
 function updateVortex(t){
   const pixels=vortexPixels.data;
   for(let i=0;i<radius.length;i++){
     const rr=radius[i],aa=angle[i],j=i*4;
     if(rr>1){pixels[j+3]=0;continue;}
     const s1=.5+.5*Math.sin(aa*4+rr*11-t*3.4);
     const s2=.5+.5*Math.sin(aa*6-rr*14+t*2.6);
     const ribbons=Math.pow(s1,2.6)*.72+Math.pow(s2,3)*.55;
     const center=Math.exp(-rr*rr*7.5)*(.75+.25*Math.sin(t*3.2));
     const ring=smoothstep(.72,.96,rr)*(1-smoothstep(.96,1,rr));
     const aura=ribbons*1.15+ring*1.35,core=center*1.5+ribbons*ribbons*.65;
     pixels[j]=Math.round(255*clamp(.73*aura+core,0,1));
     pixels[j+1]=Math.round(255*clamp(.90*aura+.98*core,0,1));
     pixels[j+2]=Math.round(255*clamp(aura+.92*core,0,1));
     pixels[j+3]=Math.round(255*clamp((ribbons*.62+center*.75+ring*.78)*(1-smoothstep(.86,1,rr)),0,.92));
   }
   vortexCtx.putImageData(vortexPixels,0,0);
   vortexMap.needsUpdate=true;
 }
 updateVortex(0);
 const capeGroup = new THREE.Group();
 const armorSilverMat = new THREE.MeshStandardMaterial({color:0xe6eff8,emissive:0xb7d8ee,emissiveIntensity:0.36,roughness:0.18,metalness:0.65,flatShading:true});
 const armorBlueMat = new THREE.MeshStandardMaterial({color:0x7dd3fc,emissive:0x0ea5e9,emissiveIntensity:0.42,roughness:0.20,metalness:0.72,flatShading:true});
 const armorCoreGlowMat = new THREE.MeshStandardMaterial({color:0xf0f9ff,emissive:0x38bdf8,emissiveIntensity:1.35,roughness:0.12,metalness:0.45,flatShading:true});
 const capeClothMat = new THREE.MeshStandardMaterial({map:capeTex.map,emissive:0xffffff,emissiveMap:hemMap,emissiveIntensity:1.65,bumpMap:capeTex.bumpMap,bumpScale:0.032,alphaMap:capeTex.alphaMap,alphaTest:0.08,roughness:0.4,metalness:0.14,transparent:true,opacity:0.95,flatShading:true,side:THREE.DoubleSide});
 const toggleableWireMats = [];
 const miniFeatherMat=new THREE.MeshStandardMaterial({
   map:miniFeatherTex.map,alphaMap:miniFeatherTex.alphaMap,alphaTest:.22,color:0xffffff,
   emissive:0xeef9ff,emissiveIntensity:.7,roughness:.34,metalness:.08,side:THREE.DoubleSide,flatShading:true
 });
 const haloEnergyMat=new THREE.MeshBasicMaterial({
   map:vortexMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   side:THREE.DoubleSide,toneMapped:false
 });
        function createHexClasp(scale = 1.0) {
            const grp = new THREE.Group();
            const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.10, 6, 1), armorSilverMat);
            plate.rotation.x = Math.PI * 0.5;
            const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), armorCoreGlowMat);
            gem.scale.set(1.0, 1.35, 0.65);
            gem.position.z = 0.06;
            grp.add(plate, gem);
            grp.scale.setScalar(scale);
            return grp;
        }

        function createLowPolyMantleMesh(segsX, segsY, length, topHalfW, botHalfW, pleatDepth, splitDepth, zStart, zEnd, mat) {
            const geom = new THREE.PlaneGeometry(1.0, 1.0, segsX, segsY);
            const pos = geom.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const u = pos.getX(i) + 0.5;        // 0 (left) .. 1 (right)
                const v = pos.getY(i) + 0.5;        // 0 (bottom hem) .. 1 (collar)
                const drop = 1.0 - v;               // 0 at top -> 1 at bottom
                const c = (u - 0.5) * 2.0;          // -1 .. +1
                const absC = Math.abs(c);

                const halfW = lerp(topHalfW, botHalfW, Math.pow(drop, 0.82));
                const wrapArc = Math.cos(c * Math.PI * 0.5);

                const tailWave = Math.cos(c * Math.PI * 2.0) * 0.5 + 0.5;
                const tailExtend = (tailWave * splitDepth + (1.0 - absC) * 0.28) * Math.pow(drop, 1.4);

                const pleat = Math.cos(c * Math.PI * 4.0) * pleatDepth * Math.pow(drop, 0.85);
                const x = c * halfW;
                const y = 0.10 - drop * (length + tailExtend);
                const z = lerp(zStart - wrapArc * 0.68, zEnd - wrapArc * 0.36, Math.pow(drop, 0.72)) + pleat;

                pos.setXYZ(i, x, y, z);
            }
            geom.computeVertexNormals();
            const mesh = new THREE.Mesh(geom, mat);
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            return mesh;
        }

        (function buildSpiritualCape() {
            // 1. Sculpted Faceted Standing Royal Collar (arches behind the neck like a celestial mantle)
            const collarSegs = 8;
            const collarGeo = new THREE.CylinderGeometry(0.92, 0.78, 0.56, collarSegs, 1, true, Math.PI * 0.42, Math.PI * 1.16);
            const cPos = collarGeo.attributes.position;
            for (let i = 0; i < cPos.count; i++) {
                const vx = cPos.getX(i), vy = cPos.getY(i), vz = cPos.getZ(i);
                const backFactor = clamp(-vz / 0.92, 0, 1);
                const flare = vy > 0 ? 1.18 : 1.0;
                const crestLift = vy > 0 ? backFactor * 0.34 : 0;
                cPos.setXYZ(i, vx * flare, vy + crestLift, vz * flare);
            }
            collarGeo.computeVertexNormals();
            const collarMat = armorSilverMat.clone();
            collarMat.side = THREE.DoubleSide;
            toggleableWireMats.push(collarMat);
            const standingCollar = new THREE.Mesh(collarGeo, collarMat);
            standingCollar.position.set(0, 0.30, 0.08);
            capeGroup.add(standingCollar);

            // Anodized Light-Blue Rim Trim along the top crest of the standing collar
            const rimCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.98, 0.34, 0.24),
                new THREE.Vector3(-0.76, 0.62, -0.44),
                new THREE.Vector3(0.0, 0.92, -0.96),
                new THREE.Vector3(0.76, 0.62, -0.44),
                new THREE.Vector3(0.98, 0.34, 0.24)
            ]);
            capeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 10, 0.036, 4, false), armorBlueMat));

            // 2. Layered Low-Poly Armored Shoulder Pauldrons, Clasps & Diamond Chest Pendant
            [-1, 1].forEach(side => {
                const clasp = createHexClasp(1.15);
                clasp.position.set(side * 0.94, 0.04, 0.38);
                clasp.rotation.y = side * 0.44;
                capeGroup.add(clasp);

                for (let p = 0; p < 3; p++) {
                    const plate = new THREE.Mesh(
                        new THREE.ConeGeometry(0.32 - p * 0.05, 0.78 - p * 0.10, 4),
                        p === 1 ? armorBlueMat : armorSilverMat
                    );
                    plate.scale.set(1.25, 1.0, 0.42);
                    plate.position.set(side * (1.08 + p * 0.16), 0.14 - p * 0.18, 0.04 - p * 0.08);
                    plate.rotation.set(0.18, side * (0.28 + p * 0.08), side * (-1.12 - p * 0.14));
                    capeGroup.add(plate);
                }
            });

            // Angular V-Draped Chest Chain + Central Glowing Diamond Pendant
            const chainCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.90, 0.02, 0.40),
                new THREE.Vector3(0.0, -0.32, 0.62),
                new THREE.Vector3(0.90, 0.02, 0.40)
            ]);
            capeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 8, 0.022, 4, false), armorBlueMat));
            const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), armorCoreGlowMat);
            pendant.scale.set(0.85, 1.45, 0.55);
            pendant.position.set(0, -0.36, 0.64);
            capeGroup.add(pendant);

            // 3. Upper Scalloped Low-Poly Over-Capelet
            const overCapelet = createLowPolyMantleMesh(
                10, 5, 1.32, 1.06, 1.56, 0.11, 0.24, 0.28, -0.36, capeClothMat
            );
            overCapelet.position.set(0, 0.06, -0.04);
            capeGroup.add(overCapelet);

            // 4. Main Sweeping Low-Poly Split-Tail Spiritual Mantle (10×10 = 200 tris)
            const mainMantle = createLowPolyMantleMesh(
                10, 10, 3.65, 1.02, 2.02, 0.20, 0.52, 0.26, -0.84, capeClothMat
            );
            capeGroup.add(mainMantle);

            // 5. Inner Translucent Celestial Energy Veil (8×6 = 96 tris)
            const innerVeilMat = capeClothMat.clone();
            innerVeilMat.opacity = 0.38;
            innerVeilMat.blending = THREE.AdditiveBlending;
            innerVeilMat.depthWrite = false;
            toggleableWireMats.push(innerVeilMat);
            const innerVeil = createLowPolyMantleMesh(
                8, 6, 3.45, 0.90, 1.76, 0.12, 0.36, 0.34, -0.68, innerVeilMat
            );
            capeGroup.add(innerVeil);

            // 6. Twin Tapered Silk Shoulder Streamers (low-poly 1×6)
            [-1, 1].forEach(side => {
                const ribGeom = new THREE.PlaneGeometry(0.24, 2.95, 1, 6);
                ribGeom.translate(0, -1.475, 0);
                const rPos = ribGeom.attributes.position;
                for (let k = 0; k < rPos.count; k++) {
                    const y = rPos.getY(k);
                    const drop = clamp(-y / 2.95, 0, 1);
                    const rx = rPos.getX(k) * (1.0 - drop * 0.72);
                    rPos.setXYZ(k, rx + side * Math.sin(drop * 3.4) * 0.20, y, -drop * 0.58 + Math.cos(drop * 3.8) * 0.09);
                }
                ribGeom.computeVertexNormals();
                const streamer = new THREE.Mesh(ribGeom, capeClothMat);
                streamer.position.set(side * 1.12, -0.02, 0.16);
                capeGroup.add(streamer);
            });
        })();
        /* =========================================================================
           7. PIECE 2: DETACHED FLOATING LOW-POLY WINGED HALO
              Floats freely high above the cape with clean open air separation!
           ========================================================================= */
        const haloGroup = new THREE.Group();
        haloGroup.rotation.x = 0.12;
        haloGroup.name = 'AXE_Seraphic_Beta_Winged_Halo';
        haloGroup.userData.cosmetic = true;

        const haloWingPivots = [];
        let innerFiligreeRing = null;
        let energyStreamTorusA = null;
        let energyStreamTorusB = null;

        function createMiniFeatherGeom() {
            const g = new THREE.PlaneGeometry(1.0, 1.0, 2, 2); // Low-poly 8 tris per winglet feather
            g.translate(0, 0.5, 0);
            const pos = g.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i), y = pos.getY(i);
                const archZ = -Math.pow(y, 1.8) * 0.22 - Math.pow(Math.abs(x) * 2.0, 1.6) * 0.07 * Math.sin(y * Math.PI);
                pos.setXYZ(i, x + Math.pow(y, 2.0) * 0.05, y, archZ);
            }
            g.computeVertexNormals();
            return g;
        }
        const miniFeatherGeom = createMiniFeatherGeom();

        function buildHaloMiniWing(side, scale, mountAngle) {
            const r = 1.04;
            const piv = new THREE.Group();
            piv.position.set(Math.cos(mountAngle) * r, Math.sin(mountAngle) * r, 0.0);
            haloGroup.add(piv);

            const clasp = createHexClasp(0.58 * scale);
            piv.add(clasp);

            const ribCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 0, 0),
                new THREE.Vector3(side * 0.52 * scale, 0.34 * scale, -0.05),
                new THREE.Vector3(side * 1.18 * scale, 0.58 * scale, -0.14)
            ]);
            piv.add(new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 5, 0.032 * scale, 3, false), armorSilverMat));

            // 6 Layered Low-Poly Spiritual Feathers per winglet
            const count = 6;
            const inst = new THREE.InstancedMesh(miniFeatherGeom, miniFeatherMat, count);
            const dummy = new THREE.Object3D();
            for (let i = 0; i < count; i++) {
                const t = i / (count - 1);
                const fanAngle = lerp(0.18, 1.48, t);
                const len = lerp(0.68, 1.42, Math.sin(t * Math.PI * 0.78 + 0.22)) * scale;
                dummy.position.set(side * lerp(0.05, 0.88, t) * scale, lerp(0.02, 0.42, t) * scale, -t * 0.08);
                dummy.rotation.set(0.10 - t * 0.12, side * (0.14 + t * 0.14), side * (-Math.PI * 0.5 + fanAngle));
                dummy.scale.set(lerp(0.30, 0.40, Math.sin(t * Math.PI)) * scale, len, 1.0);
                dummy.updateMatrix();
                inst.setMatrixAt(i, dummy.matrix);
            }
            inst.instanceMatrix.needsUpdate = true;
            piv.add(inst);

            const blade = new THREE.Mesh(new THREE.ConeGeometry(0.08 * scale, 0.85 * scale, 4), armorBlueMat);
            blade.scale.set(1.0, 1.0, 0.35);
            blade.position.set(side * 0.56 * scale, 0.32 * scale, 0.04);
            blade.rotation.z = side * -1.08;
            piv.add(blade);

            haloWingPivots.push({ pivot: piv, side, baseAngle: mountAngle, scale });
        }

        (function buildWingedEnergyHalo() {
            // 1. Faceted Low-Poly Brushed Silver Outer Halo Ring (5×18 = 180 tris)
            haloGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.058, 5, 18), armorSilverMat));

            const blueRim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.024, 4, 18), armorBlueMat);
            blueRim.position.z = 0.02;
            haloGroup.add(blueRim);

            // 8 Pointed Low-Poly Celestial Star Prongs around the Halo Circle
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                const isCardinal = (i % 2 === 0);
                const spireH = isCardinal ? 0.36 : 0.18;
                const spire = new THREE.Mesh(
                    new THREE.ConeGeometry(isCardinal ? 0.068 : 0.040, spireH, 4),
                    isCardinal ? armorBlueMat : armorSilverMat
                );
                const rPos = 1.06 + spireH * 0.45;
                spire.position.set(Math.cos(a) * rPos, Math.sin(a) * rPos, 0);
                spire.rotation.z = a - Math.PI * 0.5;
                haloGroup.add(spire);
            }

            // 2. Counter-Rotating Inner Geometric Filigree Ring
            innerFiligreeRing = new THREE.Group();
            haloGroup.add(innerFiligreeRing);
            innerFiligreeRing.add(new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.016, 3, 14), armorBlueMat));
            for (let k = 0; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2;
                const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), armorCoreGlowMat);
                gem.position.set(Math.cos(a) * 0.74, Math.sin(a) * 0.74, 0);
                innerFiligreeRing.add(gem);
            }

            // 3. Swirling Celestial Energy Vortex Flowing INSIDE the Halo Circle
            haloGroup.add(new THREE.Mesh(new THREE.CircleGeometry(0.95, 18), haloEnergyMat));

            energyStreamTorusA = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 3, 14), armorCoreGlowMat);
            energyStreamTorusA.rotation.x = 0.65;
            energyStreamTorusB = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.014, 3, 14), armorCoreGlowMat);
            energyStreamTorusB.rotation.y = 0.75;
            haloGroup.add(energyStreamTorusA, energyStreamTorusB);

            // 4. Four Attached Low-Poly Small Spiritual Wings
            buildHaloMiniWing(1,  1.05,  0.14);
            buildHaloMiniWing(-1, 1.05,  Math.PI - 0.14);
            buildHaloMiniWing(1,  0.64, -0.46);
            buildHaloMiniWing(-1, 0.64,  Math.PI + 0.46);
        })();
 const animated = [];
 capeGroup.traverse(mesh=>{
   if(mesh.isMesh && mesh.geometry?.attributes?.uv && (mesh.material===capeClothMat || mesh.material?.map===capeTex.map)) {
     const p=mesh.geometry.attributes.position;
     animated.push({mesh,p,uv:mesh.geometry.attributes.uv,rest:new Float32Array(p.array)});
     mesh.frustumCulled=false;
   }
 });
 const materials=new Set(), geometries=new Set();
 for(const group of [capeGroup,haloGroup]) group.traverse(n=>{
   if(n.isMesh){materials.add(n.material);geometries.add(n.geometry);n.castShadow=false;n.receiveShadow=false;}
 });
 let energyStep=0;
 return {group:capeGroup,halo:haloGroup,animated,animateHalo(dt,t){
   haloGroup.rotation.x=.12+Math.sin(t*1.1)*.05;
   haloGroup.rotation.z=Math.cos(t*.9)*.04;
   innerFiligreeRing.rotation.z-=dt*.65;
   energyStreamTorusA.rotation.z+=dt*1.8;energyStreamTorusA.rotation.y+=dt*1.1;
   energyStreamTorusB.rotation.z-=dt*1.5;energyStreamTorusB.rotation.x+=dt*.95;
   for(const hw of haloWingPivots){
     const ph=t*1.9+(hw.scale<.8?.9:0);
     hw.pivot.rotation.y=hw.side*(-.18+Math.sin(ph)*.12);
     hw.pivot.rotation.z=hw.side*Math.cos(ph)*.054;
   }
   energyStep+=dt;
   if(energyStep>=1/20){energyStep=0;updateVortex(t);}
 },dispose(){
   capeGroup.removeFromParent();haloGroup.removeFromParent();
   geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
   for(const texture of [...Object.values(capeTex),...Object.values(miniFeatherTex),hemMap,vortexMap]) texture.dispose();
 }};
}
export function createAXESeraphicCapeRuntime({model}={}) {
 if(!model)return {update(){},dispose(){}};
 let disposed=false, visual=null, elapsed=0, equipped=false;
 const bones=new Map();
 model.traverse(n=>{if(n.isBone&&!n.userData?.creatorLayerBone)bones.set(norm(n.name),n);});
 const chest=chestNames.map(n=>bones.get(n)).find(Boolean);
 const findBone=(...names)=>names.map(n=>bones.get(n)).find(Boolean);
 const head=findBone('head','ccbasehead','biphead','bip001head','head01');
 const hips=findBone('hips','pelvis','ccbasehip','ccbasepelvis','bip001pelvis');
 const mid=findBone('spine','spine1','spine01','ccbasespine01','waist');
 const neck=findBone('neck','neck1','ccbasenecktwist01','ccbaseneck','bip001neck');
 const spans=[];
 const addSpan=(a,b,r)=>{if(a&&b)spans.push({a,b,r,pa:new THREE.Vector3(),pb:new THREE.Vector3()});};
 addSpan(hips,mid||chest,.155);
 addSpan(mid||hips,chest,.175);
 addSpan(chest,neck||head,.145);
 addSpan(neck,head,.105);
 let shoulders=[];
 for(const [side,short] of [['left','l'],['right','r']]){
   const limb=(...names)=>findBone(...names);
   const shoulder=limb(side+'shoulder',short+'clavicle','ccbase'+short+'clavicle');
   const upper=limb(side+'arm',side+'upperarm',short+'upperarm','ccbase'+short+'upperarm','bip001'+short+'upperarm');
   const elbow=limb(side+'forearm',short+'forearm','ccbase'+short+'forearm','bip001'+short+'forearm');
   const hand=limb(side+'hand',short+'hand','ccbase'+short+'hand','bip001'+short+'hand');
   const thigh=limb(side+'upleg',side+'thigh',short+'thigh','ccbase'+short+'thigh','bip001'+short+'thigh');
   const shin=limb(side+'leg',side+'calf',short+'calf','ccbase'+short+'calf','bip001'+short+'calf');
   const foot=limb(side+'foot',short+'foot','ccbase'+short+'foot','bip001'+short+'foot');
   shoulders.push(upper||shoulder);
   addSpan(chest,upper||shoulder,.105);
   addSpan(upper,elbow,.085);addSpan(elbow,hand,.065);
   addSpan(hips,thigh,.115);addSpan(thigh,shin,.105);addSpan(shin,foot,.075);
 }
 // Use avatar shoulder width to adapt the proxy envelope to the current rig.
 const fitA=new THREE.Vector3(),fitB=new THREE.Vector3();
 const bodyRatio=shoulders.every(Boolean)?clamp(shoulders[0].getWorldPosition(fitA).distanceTo(shoulders[1].getWorldPosition(fitB))/.36,.75,1.45):1;
 shoulders=null;
 const collisionSpheres=new Float32Array(256*4);
 const capeInverse=new THREE.Matrix4();
 const capeUnits={x:.22,y:.25,z:.22};
 let sphereCount=0;
 function refreshCollision(g){
   g.updateWorldMatrix(true,false);
   capeInverse.copy(g.matrixWorld).invert();
   sphereCount=0;
   const localize=(bone,v)=>bone.getWorldPosition(v).applyMatrix4(capeInverse);
   for(const span of spans){
     const a=localize(span.a,span.pa),bb=localize(span.b,span.pb);
     sphereCount=appendCapeSphereSpan(collisionSpheres,sphereCount,
       a.x*capeUnits.x,a.y*capeUnits.y,a.z*capeUnits.z,
       bb.x*capeUnits.x,bb.y*capeUnits.y,bb.z*capeUnits.z,
       (span.r+.025)*bodyRatio);
   }
   // A conservative torso envelope remains when a reduced or nonstandard rig
   // lacks the relevant joints. These proxies have no rendered geometry.
   if(!chest||!hips){
     sphereCount=appendCapeSphereSpan(collisionSpheres,sphereCount,
       0,-.12,.055,0,-.52,.055,.195*bodyRatio);
   }
 }
 const position=new THREE.Vector3(), headPosition=new THREE.Vector3(), scale=new THREE.Vector3();
 const rootQ=new THREE.Quaternion(), chestQ=new THREE.Quaternion(), restQ=new THREE.Quaternion();
 if(chest){model.getWorldQuaternion(rootQ);chest.getWorldQuaternion(chestQ);restQ.copy(rootQ.invert().multiply(chestQ)).invert();}
 const refresh=()=>{
   equipped=getEquippedAXEItems().some(i=>i.slot==='cape'&&i.appearance?.assetId===CAPE_ID);
   if(!equipped&&visual){visual.dispose();visual=null;}
 };
 const off=subscribeAXEEquipmentInventory(refresh);
 refresh();
 return {
   update(delta){
     if(disposed||!equipped)return;
     if(!visual){
       visual=buildCape();visual.group.name='AXE_Seraphic_Beta_Cape';
       visual.group.userData.cosmetic=true;model.add(visual.group,visual.halo);
     }
     // Scale from meters to the current model's native units, including Low detail.
     model.getWorldScale(scale);
     const sx=Math.max(.00001,Math.abs(scale.x)),sy=Math.max(.00001,Math.abs(scale.y)),sz=Math.max(.00001,Math.abs(scale.z));
     const g=visual.group;
     g.scale.set(.22/sx,.25/sy,.22/sz);
     if(chest){
       chest.getWorldPosition(position);model.worldToLocal(position);g.position.copy(position);
       model.getWorldQuaternion(rootQ);chest.getWorldQuaternion(chestQ);
       g.quaternion.copy(rootQ.invert().multiply(chestQ).multiply(restQ));
     }
     else g.position.set(0,1.4/sy,0);
     // Shoulder collar starts at the upper chest. The mantle lies behind the torso,
     // close to the back, with the front clasps wrapping forward.
     g.position.y+=.10/sy;g.position.z-=.055/sz;
     const dt=Math.max(0,Math.min(.1,Number(delta)||0));
     elapsed+=dt;
     // The cape relic's winged halo is cosmetic, independent of progression.
     // Head-relative placement leaves a gap above the separate progression halo.
     const h=visual.halo;
     h.scale.set(.18/sx,.18/sy,.18/sz);
     if(head){head.getWorldPosition(headPosition);model.worldToLocal(headPosition);h.position.copy(headPosition);}
     else h.position.set(0,1.65/sy,0);
     h.position.y+=(.66+Math.sin(elapsed*1.75+1.1)*.025)/sy;
     h.position.z-=.10/sz;
     visual.animateHalo(dt,elapsed);
     // Recompute the invisible bone-driven sphere envelope after the current
     // skeletal pose, on every rendered frame (not the 30 Hz wind cadence).
     refreshCollision(g);
     for(const {mesh,p,uv,rest} of visual.animated){
       const ox=mesh.position.x,oy=mesh.position.y,oz=mesh.position.z;
       for(let i=0;i<p.count;i++){
         const drop=clamp(1-uv.getY(i),0,1),flex=Math.pow(drop,1.45);
         const ph=elapsed*2.5-drop*6.2+rest[i*3]*1.4;
         const x=rest[i*3]+Math.sin(ph*.78)*.08*flex,y=rest[i*3+1];
         const z=rest[i*3+2]+(Math.sin(ph)*.28+Math.cos(ph*.62+rest[i*3]*2.1)*.12-.036)*flex;
         // Project cloth behind the body envelope without moving the skeleton
         // or changing the authored collar, shoulder armor, or halo.
         const rear=projectCapeBehindSpheres(
           (x+ox)*capeUnits.x,(y+oy)*capeUnits.y,(z+oz)*capeUnits.z,
           collisionSpheres,sphereCount);
         p.setXYZ(i,x,y,rear/capeUnits.z-oz);
       }
       p.needsUpdate=true;
       mesh.geometry.computeVertexNormals();
     }
   },
   dispose(){if(disposed)return;disposed=true;off?.();visual?.dispose();visual=null;}
 };
}
