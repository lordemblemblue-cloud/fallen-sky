// Port of the owner's celestial_spiritual_cape_winged_halo_3d_showcase.html cape
// (texture synthesis and cape geometry); no showcase renderer, CDN, or GL shader hooks.
import * as THREE from 'three';
import { getEquippedAXEItems, subscribeAXEEquipmentInventory } from './AXEEquipmentInventoryStore';
const CAPE_ID = 'axe_cape_seraphic_beta';
const norm = name => String(name || '').toLowerCase().replace(/^mixamorig[:_]?/,'').replace(/[^a-z0-9]/g,'');
const chestNames = ['upperchest','spine2','spine02','chest','spine3','spine03','spine1','spine01'];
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
 const capeTex = synthesizeCapeTexturePack();
 const capeGroup = new THREE.Group();
 const armorSilverMat = new THREE.MeshStandardMaterial({color:0xe6eff8,emissive:0x60a5fa,emissiveIntensity:0.14,roughness:0.3,metalness:0.8,flatShading:true});
 const armorBlueMat = new THREE.MeshStandardMaterial({color:0x7dd3fc,emissive:0x0ea5e9,emissiveIntensity:0.36,roughness:0.3,metalness:0.7,flatShading:true});
 const armorCoreGlowMat = new THREE.MeshStandardMaterial({color:0xf0f9ff,emissive:0x38bdf8,emissiveIntensity:1.1,roughness:0.3,metalness:0.45,flatShading:true});
 const capeClothMat = new THREE.MeshStandardMaterial({map:capeTex.map,bumpMap:capeTex.bumpMap,bumpScale:0.032,alphaMap:capeTex.alphaMap,alphaTest:0.08,roughness:0.4,metalness:0.14,transparent:true,opacity:0.95,flatShading:true,side:THREE.DoubleSide});
 const toggleableWireMats = [];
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
 const animated = [];
 capeGroup.traverse(mesh=>{
   if(mesh.isMesh && mesh.geometry?.attributes?.uv && (mesh.material===capeClothMat || mesh.material?.map===capeTex.map)) {
     const p=mesh.geometry.attributes.position;
     animated.push({p,uv:mesh.geometry.attributes.uv,rest:new Float32Array(p.array)});
     mesh.frustumCulled=false;
   }
 });
 const materials=new Set(), geometries=new Set();
 capeGroup.traverse(n=>{if(n.isMesh){materials.add(n.material);geometries.add(n.geometry);}});
 return {group:capeGroup,animated,dispose(){
   capeGroup.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
   Object.values(capeTex).forEach(t=>t.dispose());
 }};
}
export function createAXESeraphicCapeRuntime({model}={}) {
 if(!model)return {update(){},dispose(){}};
 let disposed=false, visual=null, elapsed=0, step=0, equipped=false;
 const bones=new Map();
 model.traverse(n=>{if(n.isBone&&!n.userData?.creatorLayerBone)bones.set(norm(n.name),n);});
 const chest=chestNames.map(n=>bones.get(n)).find(Boolean);
 const position=new THREE.Vector3(), scale=new THREE.Vector3();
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
       visual.group.userData.cosmetic=true;model.add(visual.group);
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
     elapsed+=Math.max(0,Math.min(.1,Number(delta)||0));step+=Math.max(0,Number(delta)||0);
     if(step<1/30)return;step=0;
     for(const {p,uv,rest} of visual.animated){
       for(let i=0;i<p.count;i++){
         const drop=1-uv.getY(i),flex=drop*drop;
         p.setXYZ(i,rest[i*3]+Math.sin(elapsed*1.7-drop*5)*.025*flex,rest[i*3+1],
           rest[i*3+2]-(.06+.06*Math.sin(elapsed*2.1-drop*6+rest[i*3]))*flex);
       }
       p.needsUpdate=true;
     }
   },
   dispose(){if(disposed)return;disposed=true;off?.();visual?.dispose();visual=null;}
 };
}
