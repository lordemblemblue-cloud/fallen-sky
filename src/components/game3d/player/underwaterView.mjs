// What the player sees with the camera under water (owner 2026-12-05: players dive). A blue-green veil over the
// view and a short blue fog, only while the eye is below the water line; the scene's own fog comes back the moment
// it rises. One DOM element and one fog object, made once: nothing is built per frame.
export const UNDERWATER_VIEW = Object.freeze({
  fogColor: 0x0e4a5c,
  fogDensity: 0.055, // about 40 m of view
  veil: 'radial-gradient(ellipse at 50% 35%, rgba(40,140,160,0.18) 0%, rgba(6,48,66,0.42) 70%, rgba(2,24,36,0.62) 100%)',
});

export function createUnderwaterView({ THREE, scene, container = null, doc = globalThis.document } = {}) {
  let under = false;
  let savedFog = null; // our own fog was put in (the scene had none): what to put back
  const fog = THREE ? new THREE.FogExp2(UNDERWATER_VIEW.fogColor, UNDERWATER_VIEW.fogDensity) : null;
  let veil = null;
  if (container && doc?.createElement) {
    veil = doc.createElement('div');
    veil.setAttribute('aria-hidden', 'true');
    veil.dataset.game3dUnderwater = '';
    Object.assign(veil.style, { position: 'absolute', inset: '0', pointerEvents: 'none', background: UNDERWATER_VIEW.veil,
      opacity: '0', transition: 'opacity 0.25s ease', zIndex: '2' });
    if (getComputedStyleSafe(container) === 'static') container.style.position = 'relative';
    container.appendChild(veil);
  }
  function getComputedStyleSafe(el) {
    try { return globalThis.getComputedStyle?.(el)?.position || 'static'; } catch { return 'static'; }
  }
  // The scene's own fog is tinted in place (a fog of another kind would recompile every material on the first dive):
  // its colour and reach are kept and given back when the eye rises.
  let saved = null;
  function apply(f) {
    saved = { fog: f, color: f.color.getHex(), density: f.density, near: f.near, far: f.far };
    f.color.setHex(UNDERWATER_VIEW.fogColor);
    if (f.isFogExp2) f.density = UNDERWATER_VIEW.fogDensity; else { f.near = 1; f.far = 2 / UNDERWATER_VIEW.fogDensity; }
  }
  function restore() {
    if (saved?.fog) {
      const f = saved.fog;
      f.color.setHex(saved.color);
      if (f.isFogExp2) f.density = saved.density; else { f.near = saved.near; f.far = saved.far; }
    }
    if (scene && scene.fog === fog) scene.fog = savedFog;
    saved = null; savedFog = null;
  }
  function set(next) {
    if (next === under) return;
    under = next;
    if (veil) veil.style.opacity = under ? '1' : '0';
    if (!scene) return;
    if (under) {
      if (scene.fog) apply(scene.fog);
      else if (fog) { savedFog = null; scene.fog = fog; }
    } else restore();
  }
  return {
    /** Each frame: the camera's height and the water surface above it (null: no water there). */
    update(cameraY, surfaceY) {
      set(Number.isFinite(cameraY) && Number.isFinite(surfaceY) && cameraY < surfaceY - 0.05);
      // something else (a sky or a zone) may have changed the fog meanwhile: tint it again while under
      if (under && scene?.fog && scene.fog !== fog && (scene.fog !== saved?.fog || scene.fog.color.getHex() !== UNDERWATER_VIEW.fogColor)) {
        restore(); apply(scene.fog);
      }
    },
    get underwater() { return under; },
    dispose() { set(false); veil?.remove(); },
  };
}
