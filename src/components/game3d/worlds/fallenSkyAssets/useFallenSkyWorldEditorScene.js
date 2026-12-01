import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createFallenSkySceneRuntime } from "./sceneRuntime.mjs";

const EMPTY_MANIFEST = Object.freeze({ schemaVersion: 1, entries: [] });

export function useFallenSkyWorldEditorScene(onReady) {
  const canvasRef = useRef(null);
  const [status, setStatus] = useState("Preparing the 3D editor…");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let renderer;
    let runtime;
    const removers = [];
    try {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color("#0b1220");
      scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x233126, 1.8));
      const sun = new THREE.DirectionalLight(0xffe4b5, 2.2);
      sun.position.set(-18, 32, 14);
      scene.add(sun);
      const grid = new THREE.GridHelper(128, 32, 0x64748b, 0x334155);
      grid.position.y = -0.03;
      scene.add(grid);

      const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 1200);
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      const resize = () => {
        const { width, height } = canvas.getBoundingClientRect();
        renderer.setSize(Math.max(1, width), Math.max(1, height), false);
        camera.aspect = Math.max(1, width) / Math.max(1, height);
        camera.updateProjectionMatrix();
      };
      resize();
      window.addEventListener("resize", resize);
      removers.push(() => window.removeEventListener("resize", resize));

      let azimuth = 0.55;
      let elevation = 0.9;
      let distance = 72;
      const aim = () => {
        camera.position.set(
          distance * Math.sin(elevation) * Math.sin(azimuth),
          distance * Math.cos(elevation),
          distance * Math.sin(elevation) * Math.cos(azimuth),
        );
        camera.lookAt(0, 0, 0);
      };
      aim();
      runtime = createFallenSkySceneRuntime(THREE, scene, EMPTY_MANIFEST, { chunkRadius: 1 });
      runtime.updateFocus({ x: 0, z: 0 });
      onReady?.(runtime);

      let pointer = null;
      const down = (event) => {
        if (event.button !== 0) return;
        pointer = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
      };
      const move = (event) => {
        if (!pointer) return;
        azimuth -= (event.clientX - pointer.x) * 0.006;
        elevation = Math.max(0.18, Math.min(1.48, elevation + (event.clientY - pointer.y) * 0.006));
        pointer = { x: event.clientX, y: event.clientY };
        aim();
      };
      const up = () => { pointer = null; };
      const wheel = (event) => {
        event.preventDefault();
        distance = Math.max(8, Math.min(240, distance * Math.exp(event.deltaY * 0.001)));
        aim();
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      canvas.addEventListener("wheel", wheel, { passive: false });
      removers.push(() => {
        canvas.removeEventListener("pointerdown", down);
        canvas.removeEventListener("pointermove", move);
        canvas.removeEventListener("pointerup", up);
        canvas.removeEventListener("pointercancel", up);
        canvas.removeEventListener("wheel", wheel);
      });
      renderer.setAnimationLoop(() => renderer.render(scene, camera));
      setStatus("Drag to orbit · scroll to zoom · grid spacing is 4 m (proposed scale)");
    } catch (error) {
      removers.forEach((remove) => remove());
      runtime?.dispose();
      renderer?.dispose();
      setStatus("3D preview could not start: " + String(error?.message || error));
    }
    return () => {
      removers.forEach((remove) => remove());
      renderer?.setAnimationLoop(null);
      runtime?.dispose();
      renderer?.dispose();
      onReady?.(null);
    };
  }, [onReady]);

  return { canvasRef, status };
}
