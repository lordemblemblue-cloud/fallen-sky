// The gated towns' houses as places to be (owner 2026-12-07: "Inside the towns ... you can't go inside the houses"):
// which house a point is in, the doorway in front of it, the smaller body a person has indoors, and the cutaway
// (the loft and roof hidden while the player is downstairs, the roof while upstairs) with the walls the camera's
// arm stops at. The houses themselves are the owner's designs (territoryGatedTowns.mjs); their door frames, stair
// treads and loft floors are made passable there (walkThrough / floorOnly) and here nothing is moved or rebuilt.

/** The body's radius indoors and in a doorway. Outdoors the player keeps the game's own (0.62 m). */
export const INDOOR_BODY_RADIUS = 0.30;
/** How far in front of the door plane (outside) and behind it (inside) the doorway reaches, and to each side. */
export const DOORWAY_REACH = Object.freeze({ outside: 2.5, inside: 1.6, side: 1.35 });

const EPS = 1e-6;

// Continuous support follows the visible treads; it is not a solid ramp or a
// collision bypass. Never pull a person standing beneath the upper stairs up.
export function stairSupportLocal(route, x, y, z) {
  if(!route||![x,y,z].every(Number.isFinite))return null;
  const {x:cx,startY,endY,startZ,endZ,width}=route;
  if(Math.abs(x-cx)>width/2-.035||Math.abs(endZ-startZ)<EPS)return null;
  const t=(z-startZ)/(endZ-startZ);
  if(t < -EPS||t > 1+EPS)return null;
  const support=startY+(endY-startY)*Math.max(0,Math.min(1,t));
  return Math.abs(support-y)<=.48?support:null;
}

// Small swept steps and axis sliding keep angled walking from sticking to a
// door jamb, furniture corner or stair rail. Each candidate still uses the
// same world bounds, support and solid-collision test supplied by the caller.
export function sweepTownWalk(from,dx,dz,accept){
  const length=Math.hypot(dx,dz);
  if(!Number.isFinite(length)||length<=EPS)return {...from};
  const n=Math.min(64,Math.ceil(length/.12));
  const sx=dx/n,sz=dz/n;let p={x:from.x,y:from.y,z:from.z};
  for(let i=0;i<n;i++){
    const tryStep=(x,z)=>accept(p,x,z);
    const direct=tryStep(p.x+sx,p.z+sz);
    if(direct){p=direct;continue;}
    // Prefer the larger component, never move more than the requested delta.
    const axes=Math.abs(sx)>=Math.abs(sz)?[[sx,0],[0,sz]]:[[0,sz],[sx,0]];
    let moved=false;
    for(const [x,z] of axes){
      if(Math.abs(x)+Math.abs(z)<=EPS)continue;
      const next=tryStep(p.x+x,p.z+z);
      if(next){p=next;moved=true;}
    }
    if(!moved)break;
  }
  return p;
}

function invertAffine(e) {
  const a00 = e[0], a01 = e[4], a02 = e[8], a10 = e[1], a11 = e[5], a12 = e[9], a20 = e[2], a21 = e[6], a22 = e[10];
  const tx = e[12], ty = e[13], tz = e[14];
  const b01 = a22 * a11 - a12 * a21, b11 = -a22 * a10 + a12 * a20, b21 = a21 * a10 - a11 * a20;
  const det = a00 * b01 + a01 * b11 + a02 * b21;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const id = 1 / det;
  const m = [b01 * id, (-a22 * a01 + a02 * a21) * id, (a12 * a01 - a02 * a11) * id,
    b11 * id, (a22 * a00 - a02 * a20) * id, (-a12 * a00 + a02 * a10) * id,
    b21 * id, (-a21 * a00 + a01 * a20) * id, (a11 * a00 - a01 * a10) * id];
  return { m, t: [-(m[0] * tx + m[1] * ty + m[2] * tz), -(m[3] * tx + m[4] * ty + m[5] * tz), -(m[6] * tx + m[7] * ty + m[8] * tz)] };
}

/**
 * One house's frame and the places in it. `refs` is what territoryGatedTowns gives for each house (root, groups,
 * doorAt, doorDir, footprint, floorY, upperY, stairs, shell); its root must already stand in the world with a
 * current matrixWorld.
 */
export function createTownHouse(refs, { id, townId, theme } = {}) {
  const e = refs.root.matrixWorld.elements;
  const inv = invertAffine(e);
  if (!inv) throw new Error(`Town house ${id} has no usable frame.`);
  const toWorld = (x, y, z) => ({
    x: e[0] * x + e[4] * y + e[8] * z + e[12],
    y: e[1] * x + e[5] * y + e[9] * z + e[13],
    z: e[2] * x + e[6] * y + e[10] * z + e[14],
  });
  const toLocal = (x, y, z) => ({
    x: inv.m[0] * x + inv.m[1] * y + inv.m[2] * z + inv.t[0],
    y: inv.m[3] * x + inv.m[4] * y + inv.m[5] * z + inv.t[1],
    z: inv.m[6] * x + inv.m[7] * y + inv.m[8] * z + inv.t[2],
  });
  const dirToWorld = (x, z) => {
    const wx = e[0] * x + e[8] * z, wz = e[2] * x + e[10] * z, l = Math.hypot(wx, wz) || 1;
    return { x: wx / l, z: wz / l };
  };
  const fp = refs.footprint;
  const door = refs.doorAt ? toWorld(...refs.doorAt) : null;
  const doorDir = refs.doorDir ? dirToWorld(refs.doorDir[0], refs.doorDir[2]) : null;
  const baseY = toWorld(0, 0, 0).y;
  function stairGroundAt(x,y,z){const p=toLocal(x,y,z);const support=stairSupportLocal(refs.stairRoute,p.x,p.y,p.z);return support===null?null:toWorld(p.x,support,p.z).y;}
  const floorY = baseY + (refs.floorY ?? 0.62);
  const upperY = baseY + (refs.upperY ?? 3.7);
  const center = toWorld((fp.minX + fp.maxX) / 2, 0, (fp.minZ + fp.maxZ) / 2);

  /** Inside the walls, on a floor of the house (not on the ground outside under the eaves). */
  function contains(x, y, z, margin = 0) {
    const l = toLocal(x, y, z);
    if (l.x < fp.minX - margin || l.x > fp.maxX + margin || l.z < fp.minZ - margin || l.z > fp.maxZ + margin) return false;
    if (Number.isFinite(y) && (y < floorY - 0.25 || y > upperY + 4)) return false;
    return true;
  }
  /** Feet on the loft (true) or on the ground floor (false). */
  function upstairs(y) { return Number.isFinite(y) && y > (floorY + upperY) / 2 + 0.6; }
  /** In the doorway's reach: just outside, on the threshold, or just inside. */
  function inDoorway(x, z) {
    if (!door || !doorDir) return false;
    const dx = x - door.x, dz = z - door.z;
    const along = dx * doorDir.x + dz * doorDir.z; // + outside
    const side = -dx * doorDir.z + dz * doorDir.x;
    return along <= DOORWAY_REACH.outside && along >= -DOORWAY_REACH.inside && Math.abs(side) <= DOORWAY_REACH.side;
  }
  /** A point on the street side of the door (`out` m out) or inside (`out` < 0), on the door's centre line. */
  function doorPoint(out) {
    if (!door || !doorDir) return null;
    return { x: door.x + doorDir.x * out, y: out > 0 ? baseY : floorY, z: door.z + doorDir.z * out };
  }

  return {
    id, townId, theme, name: refs.name, themeIdx: refs.themeIdx, refs,
    door, doorDir, floorY, upperY, baseY, center,
    footprint: fp, toLocal, toWorld, contains, upstairs, inDoorway, doorPoint, stairGroundAt,
  };
}

/**
 * The houses of the gated towns as one index, plus the cutaway and the indoor camera walls.
 * houses: createTownHouse results. onCutaway(house|null, level) is told when the cutaway changes.
 */
export function createTownHouseIndex(houses = [], { onCutaway } = {}) {
  const list = [...houses];
  let current = null, level = null;
  // The camera's walls: a stand-in root the camera collider list can walk (otsCameraColliders), changed with a revision.
  const cameraRoot = {
    isTownHouseCameraRoot: true, visible: true, parent: null, children: [],
    userData: { otsCameraRevision: 0 },
    traverse(callback) {
      callback(this);
      for (const mesh of this.children) callback(mesh);
    },
  };
  const shown = new Map(); // house -> { upper, roof } as they were before the cutaway

  function houseAt(x, y, z) {
    for (const h of list) if (h.contains(x, y, z)) return h;
    return null;
  }
  function doorwayAt(x, z) {
    for (const h of list) if (h.inDoorway(x, z)) return h;
    return null;
  }
  /** INDOOR_BODY_RADIUS in a house or its doorway, otherwise null (the caller keeps its own radius). */
  function bodyRadiusAt(position) {
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return null;
    if (doorwayAt(position.x, position.z)) return INDOOR_BODY_RADIUS;
    if (houseAt(position.x, position.y, position.z)) return INDOOR_BODY_RADIUS;
    return null;
  }
  function walkHouseAt(x,y,z){return doorwayAt(x,z)||houseAt(x,y,z);}
  function stairGroundAt(x,y,z){const h=walkHouseAt(x,y,z);return h?.stairGroundAt(x,y,z)??null;}
  function restore(h) {
    const was = shown.get(h);
    if (!was) return;
    h.refs.upperGroup.visible = was.upper;
    h.refs.roofGroup.visible = was.roof;
    shown.delete(h);
  }
  /** Call every frame with the player's feet. Returns the house the player is in (or null). */
  function update(position) {
    const h = position ? houseAt(position.x, position.y, position.z) : null;
    const nextLevel = h ? (h.upstairs(position.y) ? 'upper' : 'ground') : null;
    if (h === current && nextLevel === level) return current;
    if (current && current !== h) restore(current);
    if (h) {
      if (!shown.has(h)) shown.set(h, { upper: h.refs.upperGroup.visible, roof: h.refs.roofGroup.visible });
      h.refs.roofGroup.visible = false;
      h.refs.upperGroup.visible = nextLevel === 'upper' ? shown.get(h).upper : false;
    }
    current = h; level = nextLevel;
    cameraRoot.children = h ? [...h.refs.shell.ground, ...(nextLevel === 'upper' ? h.refs.shell.upper : [])] : [];
    cameraRoot.userData.otsCameraRevision++;
    onCutaway?.(h, level);
    return current;
  }
  function add(house) { list.push(house); return house; }
  function remove(house) {
    const i = list.indexOf(house);
    if (i < 0) return false;
    if (current === house) { restore(house); current = null; level = null; cameraRoot.children = []; cameraRoot.userData.otsCameraRevision++; }
    list.splice(i, 1);
    return true;
  }
  return {
    houses: list, cameraRoot, houseAt, doorwayAt, walkHouseAt, stairGroundAt, bodyRadiusAt, update, add, remove,
    get current() { return current; },
    get level() { return level; },
    byId: (id) => list.find((h) => h.id === id) || null,
  };
}

export const __test = { invertAffine, EPS };
