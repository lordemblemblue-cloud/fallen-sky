// A building plot outside a gated town's wall: stakes and a rope round its ground and a sign while it is for sale,
// the owner's pennant once bought, scaffolding while a house of the town's own design goes up, and then the house
// (the owner's town houses: territoryGatedTowns buildHouse). All in the town group's own frame.
import { PLOT_HALF } from './townProperty.mjs';

const WOOD = 0x7a5532, ROPE = 0xd6c08f, SIGN = 0xe8d7b0, OWNED = 0x0f766e, SCAFFOLD = 0x9a7b4f;

/** A sign's face: words on a board (a plain board where there is no canvas). */
export function makeSignTexture(THREE, document, lines, { width = 256, height = 128, color = '#e8d7b0', ink = '#3b2a17' } = {}) {
  try {
    const canvas = document?.createElement?.('canvas');
    const ctx = canvas?.getContext?.('2d');
    if (!ctx) return null;
    canvas.width = width; canvas.height = height;
    ctx.fillStyle = color; ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.strokeRect(6, 6, width - 12, height - 12);
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      ctx.font = `${i === 0 ? 'bold 34' : '24'}px Georgia, serif`;
      ctx.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * 38);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  } catch {
    return null;
  }
}

/** A sign post with a board facing +z (the board's words from `texture`). */
export function buildSignPost(THREE, texture, { height = 1.9, board = [1.1, 0.55] } = {}) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.9, flatShading: true });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, height, 0.12), wood);
  post.position.y = height / 2; post.castShadow = true;
  const face = new THREE.MeshStandardMaterial({ color: texture ? 0xffffff : SIGN, map: texture || null, roughness: 0.8 });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(board[0], board[1], 0.05), [wood, wood, wood, wood, face, wood]);
  plank.position.set(0, height - board[1] / 2 - 0.05, 0.09); plank.castShadow = true;
  g.add(post, plank);
  g.userData.signBoard = plank;
  for (const m of [post, plank]) m.userData.walkThrough = true;
  return g;
}

/**
 * One plot. townGroup: the town's group (its world matrix current); layout: PLOT_LAYOUT entry; kit: the towns'
 * buildHouse(theme, design); groundAt(x, z): world terrain height.
 */
export function createPlotSite(THREE, { townGroup, layout, theme, kit, groundAt, document, id }) {
  const root = new THREE.Group();
  root.name = `town-plot:${id}`;
  root.position.set(layout.x, 0, layout.z);
  root.rotation.y = layout.rotY;
  townGroup.add(root);
  root.updateMatrixWorld(true);
  // Seat on the highest ground under the plot (the town level; the plateau is flat out to the plots).
  const inv = new THREE.Matrix4().copy(townGroup.matrixWorld).invert();
  let top = -Infinity;
  const corner = new THREE.Vector3();
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
    corner.set(a * PLOT_HALF.across, 0, b * PLOT_HALF.deep).applyMatrix4(root.matrixWorld);
    const y = groundAt(corner.x, corner.z);
    if (Number.isFinite(y)) top = Math.max(top, new THREE.Vector3(corner.x, y, corner.z).applyMatrix4(inv).y);
  }
  root.position.y = Number.isFinite(top) ? top : 0;
  root.updateMatrixWorld(true);

  // Stakes and rope round the plot (the plot's across axis is its local x, its along axis its local z).
  const markers = new THREE.Group();
  root.add(markers);
  const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.9, flatShading: true });
  const rope = new THREE.MeshStandardMaterial({ color: ROPE, roughness: 0.95 });
  const pennantMat = new THREE.MeshStandardMaterial({ color: OWNED, roughness: 0.7, side: THREE.DoubleSide });
  const hx = PLOT_HALF.across, hz = PLOT_HALF.deep;
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) {
    const stake = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), wood);
    stake.position.set(x, 0.45, z); stake.castShadow = true;
    markers.add(stake);
  }
  for (const [x, z, w, d] of [[0, -hz, hx * 2, 0.03], [0, hz, hx * 2, 0.03], [-hx, 0, 0.03, hz * 2], [hx, 0, 0.03, hz * 2]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), rope);
    r.position.set(x, 0.75, z);
    markers.add(r);
  }
  const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), pennantMat);
  pennant.position.set(hx + 0.3, 0.7, hz); pennant.visible = false;
  markers.add(pennant);
  markers.traverse((o) => { if (o.isMesh) o.userData.walkThrough = true; });
  // The sign at the plot's front corner, facing out (+z of the plot is the house's front).
  const sign = buildSignPost(THREE, makeSignTexture(THREE, document, ['LAND FOR SALE', 'Ask with E']));
  sign.position.set(hx - 0.4, 0, hz + 0.6);
  root.add(sign);

  // Scaffolding while the builders work.
  const scaffold = new THREE.Group();
  scaffold.visible = false;
  root.add(scaffold);
  const poleMat = new THREE.MeshStandardMaterial({ color: SCAFFOLD, roughness: 0.9, flatShading: true });
  for (const x of [-hx + 0.4, 0, hx - 0.4]) for (const z of [-hz + 0.4, hz - 0.4]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 7.5, 0.1), poleMat);
    pole.position.set(x, 3.75, z); pole.castShadow = true; scaffold.add(pole);
  }
  for (const y of [2.4, 4.8]) for (const z of [-hz + 0.4, hz - 0.4]) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(hx * 2 - 0.6, 0.06, 0.45), poleMat);
    plank.position.set(0, y, z); scaffold.add(plank);
  }
  const slab = new THREE.Mesh(new THREE.BoxGeometry(hx * 2 - 1.2, 0.5, hz * 2 - 1.2),
    new THREE.MeshStandardMaterial({ color: 0x8b8378, roughness: 0.95, flatShading: true }));
  slab.position.y = 0.25; slab.visible = false; root.add(slab);
  scaffold.traverse((o) => { if (o.isMesh) o.userData.walkThrough = true; });
  slab.userData.walkThrough = true;

  let house = null, design = null, stage = null, owned = false;
  function ensureHouse(nextDesign) {
    if (house && design === nextDesign) return house;
    if (house) { root.remove(house.root); house = null; }
    design = nextDesign;
    house = kit(theme, nextDesign);
    // The house's own footprint centred on the plot; its front (+z) faces the plot's front.
    const fp = house.footprint;
    house.root.position.set(-(fp.minX + fp.maxX) / 2, 0, -(fp.minZ + fp.maxZ) / 2);
    house.root.name = `town-plot-house:${id}`;
    root.add(house.root);
    root.updateMatrixWorld(true);
    return house;
  }

  /**
   * Show the plot as it stands. plot: the store's record (null: for sale); progress: buildProgress(...).
   * Returns 'for-sale' | 'owned' | 'building' | 'built'.
   */
  function show(plot, progress) {
    owned = Boolean(plot);
    sign.visible = !owned;
    pennant.visible = owned && !progress?.finished;
    markers.visible = !progress?.finished;
    if (!owned || plot.design === null || !progress) {
      scaffold.visible = false; slab.visible = false;
      if (house) { root.remove(house.root); house = null; design = null; }
      stage = owned ? 'owned' : 'for-sale';
      return stage;
    }
    const h = ensureHouse(plot.design);
    const id = progress.stage.id;
    slab.visible = id === 'foundation';
    h.root.visible = id !== 'foundation';
    h.groundGroup.visible = id !== 'foundation';
    h.upperGroup.visible = ['loft', 'roof', 'done'].includes(id);
    h.roofGroup.visible = ['roof', 'done'].includes(id);
    scaffold.visible = !progress.finished;
    stage = progress.finished ? 'built' : 'building';
    return stage;
  }

  return {
    id, root, layout,
    get house() { return house; },
    get stage() { return stage; },
    get owned() { return owned; },
    show,
    /** The plot's world centre and whether a point is on (or within `margin` m of) its ground. */
    contains(x, z, margin = 0) {
      const p = root.worldToLocal(new THREE.Vector3(x, root.matrixWorld.elements[13], z));
      return Math.abs(p.x) <= hx + margin && Math.abs(p.z) <= hz + margin;
    },
    center() { return new THREE.Vector3().setFromMatrixPosition(root.matrixWorld); },
    /** The spot in front of the plot (where its sign stands), in world space. */
    front() { return new THREE.Vector3(0, 0, hz + 1.4).applyMatrix4(root.matrixWorld); },
    /** Where the town's carpenter works on the plot: at its front corner, by the sign. */
    workSpot() { return new THREE.Vector3(hx - 1.6, 0, hz + 0.9).applyMatrix4(root.matrixWorld); },
    dispose() {
      root.parent?.remove(root);
      // the house shares the town's geometry and materials: only the plot's own pieces are freed
      if (house) root.remove(house.root);
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry?.dispose?.();
        for (const m of [o.material].flat()) { m?.map?.dispose?.(); m?.dispose?.(); }
      });
    },
  };
}
