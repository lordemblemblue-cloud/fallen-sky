// Duelist Adventure renders with WebGPU only (owner, 2026-12-05: "We want to use Direct 12, Web GPU"). On Windows the
// browser runs WebGPU on DirectX 12. There is no WebGL stand-in: a browser without WebGPU, or whose WebGPU cannot start
// (no usable adapter, blocked by the driver), gets a message instead of the game.
//
// The shared renderer choice (src/lib/rendererBackendChoice.mjs) is left as it is for the other games: this module is
// Duelist's own way in, over the same WebGPU scene renderer and its compatibility layer (src/lib/webgpuSceneRenderer.js).
import { createWebGPUSceneRenderer } from '../../../lib/webgpuSceneRenderer.js';

export const WEBGPU_REQUIRED_MESSAGE = 'Duelist Adventure needs WebGPU (DirectX 12 on Windows). Use a current Chrome or Edge with '
  + 'hardware acceleration turned on, and update your graphics driver.';

export class WebGPUUnavailableError extends Error {
  constructor(reason, cause = null) {
    super(WEBGPU_REQUIRED_MESSAGE);
    this.name = 'WebGPUUnavailableError';
    this.reason = reason;
    if (cause) this.cause = cause;
  }
}

export const isWebGPUUnavailable = (error) => error?.name === 'WebGPUUnavailableError';

/**
 * Whether this browser offers WebGPU at all: navigator.gpu on a secure page. Reading navigator.gpu can throw inside
 * privacy wrappers; that counts as no WebGPU. Pure on the host it is given.
 * @returns {{ ok: boolean, reason: string }}
 */
export function webgpuAvailability(host = globalThis.window) {
  try {
    if (!host) return { ok: false, reason: 'no-browser' };
    if (host.isSecureContext === false) return { ok: false, reason: 'insecure-page' };
    if (!host.navigator?.gpu) return { ok: false, reason: 'webgpu-api-unavailable' };
    return { ok: true, reason: 'webgpu' };
  } catch {
    return { ok: false, reason: 'webgpu-api-unavailable' };
  }
}

/**
 * The renderer for a Duelist scene: three's WebGPURenderer on WebGPU, never its WebGL2 backend.
 * Throws WebGPUUnavailableError at once when the browser has no WebGPU; `ready` rejects with it when WebGPU fails to
 * start. Same return shape as createSceneRenderer: { renderer, ready, kind, reason }.
 * @param {object} options canvas, antialias, alpha, powerPreference
 */
export function createDuelistRenderer(options = {}, host = globalThis.window) {
  const available = webgpuAvailability(host);
  if (!available.ok) throw new WebGPUUnavailableError(available.reason);
  const { renderer, ready } = createWebGPUSceneRenderer({
    canvas: options.canvas, antialias: options.antialias ?? true, alpha: options.alpha ?? false,
    powerPreference: options.powerPreference ?? 'high-performance', forceWebGL: false,
  });
  // three's WebGPURenderer would quietly start its WebGL2 backend when WebGPU cannot start: switch that off (r171 keeps
  // it as _getFallback until init), and check the backend once started all the same.
  if (renderer && '_getFallback' in renderer) renderer._getFallback = null;
  const checked = ready.then((info) => {
    if (!renderer.backend?.isWebGPUBackend) throw new WebGPUUnavailableError('webgpu-adapter-unavailable');
    return info;
  }, (error) => {
    throw isWebGPUUnavailable(error) ? error : new WebGPUUnavailableError('webgpu-start-failed', error);
  });
  checked.catch(() => {}); // a caller that never waits for it must not see an unhandled rejection
  return { renderer, ready: checked, kind: 'webgpu', reason: 'webgpu-only' };
}
