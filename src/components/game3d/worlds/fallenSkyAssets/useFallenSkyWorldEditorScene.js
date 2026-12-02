import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createFallenSkySceneRuntime } from "./sceneRuntime.mjs";

const EMPTY_MANIFEST = Object.freeze({ schemaVersion: 1, entries: [] });

export function useFallenSkyWorldEditorScene(onReady, selectedInstanceId, sculpt) {
  const canvasRef = useRef(null);
  const selectedIdRef = useRef(selectedInstanceId);
  const sculptRef = useRef(sculpt);
  const [status, setStatus] = useState("Preparing the 3D editor…");

  selectedIdRef.current = selectedInstanceId;
  sculptRef.current = sculpt;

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
      const worldGrid = new THREE.GridHelper(8000, 32, 0x64748b, 0x334155);
      worldGrid.position.y = -0.1;
      scene.add(worldGrid);
      const planningGrid = new THREE.GridHelper(2000, 8, 0x94a3b8, 0x475569);
      planningGrid.position.y = -0.08;
      scene.add(planningGrid);
      const detailGrid = new THREE.GridHelper(128, 32, 0x42516a, 0x26344a);
      detailGrid.position.y = -0.06;
      scene.add(detailGrid);

      const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 10000);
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
      const target = new THREE.Vector3(0, 0, 0);
      const aim = () => {
        camera.position.set(
          target.x + distance * Math.sin(elevation) * Math.sin(azimuth),
          target.y + distance * Math.cos(elevation),
          target.z + distance * Math.sin(elevation) * Math.cos(azimuth),
        );
        camera.lookAt(target);
      };
      aim();
      runtime = createFallenSkySceneRuntime(THREE, scene, EMPTY_MANIFEST, { chunkRadius: 1 });
      runtime.focusView = (position = {}) => {
        target.set(Number(position.x) || 0, Number(position.y) || 0, Number(position.z) || 0);
        aim();
        return runtime.updateFocus({ x: target.x, z: target.z });
      };
      runtime.updateFocus({ x: 0, z: 0 });
      onReady?.(runtime);

      let pointer = null;
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const hitSculptableTerrain = (event, instanceId) => {
        const targets = runtime.getSculptTargets(instanceId);
        if (!targets.length) return null;
        const bounds = canvas.getBoundingClientRect();
        pointerNdc.set(
          ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 2 - 1,
          -(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 2 - 1),
        );
        raycaster.setFromCamera(pointerNdc, camera);
        return raycaster.intersectObjects(targets, false)[0] || null;
      };
      const addStrokePoint = (stroke, point) => {
        const scale = stroke.scale;
        const radius = stroke.settings.radius / scale;
        const amount = stroke.settings.amount / scale;
        const previous = stroke.lastPoint;
        const distance = previous ? Math.hypot(point.x - previous.x, point.z - previous.z) : Infinity;
        const spacing = Math.max(0.05, radius * 0.24);
        if (previous && distance < spacing) return false;
        const steps = previous ? Math.min(64, Math.max(1, Math.ceil(distance / spacing))) : 1;
        let added = false;
        for (let index = 1; index <= steps && stroke.dabs.length < 256; index++) {
          if (stroke.before.surfaceEdits.length + stroke.dabs.length >= 1024) break;
          const t = previous ? index / steps : 1;
          stroke.dabs.push({
            x: previous ? previous.x + (point.x - previous.x) * t : point.x,
            z: previous ? previous.z + (point.z - previous.z) * t : point.z,
            radius,
            amount,
            mode: stroke.settings.mode,
          });
          added = true;
        }
        if (added) {
          const lastDab = stroke.dabs[stroke.dabs.length - 1];
          stroke.lastPoint = { x: lastDab.x, z: lastDab.z };
        }
        return added;
      };
      const down = (event) => {
        const isPan = event.button === 1 || event.button === 2 || (event.button === 0 && event.shiftKey);
        if (isPan) {
          pointer = { type: "pan", pointerId: event.pointerId, x: event.clientX, y: event.clientY };
          canvas.setPointerCapture(event.pointerId);
          return;
        }
        if (event.button !== 0) return;
        const settings = sculptRef.current;
        const selectedId = selectedIdRef.current;
        const hit = settings?.enabled && selectedId ? hitSculptableTerrain(event, selectedId) : null;
        if (hit) {
          const before = runtime.getState(selectedId);
          const rawScale = Number(before.transform?.scale || 1);
          pointer = {
            type: "sculpt",
            pointerId: event.pointerId,
            instanceId: selectedId,
            before,
            settings: { ...settings },
            scale: Math.max(0.01, Math.abs(rawScale)),
            dabs: [],
            lastPoint: null,
          };
          const local = runtime.worldToModuleLocal(selectedId, hit.point);
          if (addStrokePoint(pointer, local)) {
            runtime.previewModuleUpdate(selectedId, { surfaceEdits: [...before.surfaceEdits, ...pointer.dabs] });
          }
          setStatus("Sculpting selected terrain. Release to save one undoable brush stroke.");
        } else {
          pointer = { type: "orbit", pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        }
        canvas.setPointerCapture(event.pointerId);
      };
      const move = (event) => {
        if (!pointer) return;
        if (pointer.type === "sculpt") {
          const hit = hitSculptableTerrain(event, pointer.instanceId);
          if (!hit) return;
          const local = runtime.worldToModuleLocal(pointer.instanceId, hit.point);
          if (addStrokePoint(pointer, local)) {
            runtime.previewModuleUpdate(pointer.instanceId, {
              surfaceEdits: [...pointer.before.surfaceEdits, ...pointer.dabs],
            });
          }
          return;
        }
        if (pointer.type === "pan") {
          const bounds = canvas.getBoundingClientRect();
          const worldUnitsPerPixel = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
            / Math.max(1, bounds.height);
          const dx = event.clientX - pointer.x;
          const dy = event.clientY - pointer.y;
          const rightX = Math.cos(azimuth), rightZ = -Math.sin(azimuth);
          const horizontalUpX = -Math.cos(elevation) * Math.sin(azimuth);
          const horizontalUpZ = -Math.cos(elevation) * Math.cos(azimuth);
          target.x -= (rightX * dx + horizontalUpX * dy) * worldUnitsPerPixel;
          target.z -= (rightZ * dx + horizontalUpZ * dy) * worldUnitsPerPixel;
          pointer = { ...pointer, x: event.clientX, y: event.clientY };
          aim();
          runtime.updateFocus({ x: target.x, z: target.z });
          return;
        }
        azimuth -= (event.clientX - pointer.x) * 0.006;
        elevation = Math.max(0.18, Math.min(1.48, elevation + (event.clientY - pointer.y) * 0.006));
        pointer = { x: event.clientX, y: event.clientY };
        aim();
      };
      const up = (event) => {
        if (!pointer) return;
        if (pointer.type === "sculpt" && pointer.dabs.length) {
          runtime.commitModulePreview(pointer.instanceId, pointer.before);
          setStatus("Saved terrain brush stroke. Use Undo to revert it.");
        }
        const pointerId = pointer.pointerId;
        pointer = null;
        if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
      };
      const cancel = () => {
        if (pointer?.type === "sculpt" && pointer.dabs.length) {
          runtime.cancelModulePreview(pointer.instanceId, pointer.before);
          setStatus("Cancelled terrain brush stroke.");
        }
        pointer = null;
      };
      const wheel = (event) => {
        event.preventDefault();
        distance = Math.max(8, Math.min(3000, distance * Math.exp(event.deltaY * 0.001)));
        runtime.setChunkRadius(Math.max(1, Math.ceil(distance * 0.5 / runtime.chunkSize)));
        aim();
      };
      const preventContextMenu = (event) => event.preventDefault();
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", cancel);
      canvas.addEventListener("wheel", wheel, { passive: false });
      canvas.addEventListener("contextmenu", preventContextMenu);
      removers.push(() => {
        canvas.removeEventListener("pointerdown", down);
        canvas.removeEventListener("pointermove", move);
        canvas.removeEventListener("pointerup", up);
        canvas.removeEventListener("pointercancel", cancel);
        canvas.removeEventListener("wheel", wheel);
        canvas.removeEventListener("contextmenu", preventContextMenu);
      });
      renderer.setAnimationLoop(() => renderer.render(scene, camera));
      setStatus("8 km streamed atlas · Shift/right-drag to pan · drag to orbit · scroll to zoom · 250 m planning grid / 4 m detail grid");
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
