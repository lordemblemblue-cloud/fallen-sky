import * as THREE from 'three';

// The original viewers evaluated GLSL in their own unscaled coordinate space.
// Keep that space when placing the same geometry on a small, moving character.
// No original shader equation is changed: only its built-in world transforms
// are supplied relative to the wearable's mount rather than the map origin.
export function bindAuthoredShaderSpace(root) {
  const mats=new Set();
  const inverse=new THREE.Matrix4();
  const worldScale=new THREE.Vector3();
  root.traverse(object=>{
    const mat=object.material;
    if (!mat) return;
    if (object.isPoints) {
      const size=mat.size;
      object.onBeforeRender=()=>{
        root.getWorldScale(worldScale);
        mat.size=size*Math.abs(worldScale.x);
      };
    }
    if (!mat.isShaderMaterial) return;
    if (!mats.has(mat)) {
      mats.add(mat);
      mat.uniforms.uAuthoredModel={value:new THREE.Matrix4()};
      mat.uniforms.uAuthoredView={value:new THREE.Matrix4()};
      mat.uniforms.uAuthoredCamera={value:new THREE.Vector3()};
      mat.vertexShader='uniform mat4 uAuthoredModel;\nuniform mat4 uAuthoredView;\nuniform vec3 uAuthoredCamera;\n#define modelMatrix uAuthoredModel\n#define viewMatrix uAuthoredView\n#define cameraPosition uAuthoredCamera\n'+mat.vertexShader;
      mat.fragmentShader='uniform vec3 uAuthoredCamera;\n#define cameraPosition uAuthoredCamera\n'+mat.fragmentShader;
      mat.needsUpdate=true;
    }
    object.onBeforeRender=(_renderer,_scene,camera)=>{
      inverse.copy(root.matrixWorld).invert();
      mat.uniforms.uAuthoredModel.value.multiplyMatrices(inverse,object.matrixWorld);
      mat.uniforms.uAuthoredView.value.multiplyMatrices(camera.matrixWorldInverse,root.matrixWorld);
      mat.uniforms.uAuthoredCamera.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
      mat.uniformsNeedUpdate=true;
    };
    // Authored vertex displacement and animated feathers extend past their
    // rest geometry. Do not accidentally cull a visible part of the design.
    object.frustumCulled=false;
  });
}

export function disposeAuthoredObjects(root) {
  const geometries=new Set(),materials=new Set();
  root.removeFromParent();
  root.traverse(node=>{
    if(node.geometry)geometries.add(node.geometry);
    for(const mat of Array.isArray(node.material)?node.material:[node.material])if(mat)materials.add(mat);
  });
  geometries.forEach(g=>g.dispose());
  materials.forEach(m=>m.dispose());
  root.clear();
}
