// The owner's Mossburn cave dungeon (owner, 2026-12-05: "I also gave you a new dungeon that you can add"; the cave
// entrance as a cave mouth on the map, walking in loads only the cave, the return-loop exit brings the player back,
// and the Spirit Shadow Lycanthrope as its boss).
//
// The cave itself is the owner's page, imported as written (owner/ownerMossburnCave.mjs, tools/owner-monsters). Here:
//  - the cave mouth on the atlas: a rock mound with a stone arch, a dark opening and a rune ring. Walking into the
//    arch loads the cave; the cave's mouth chamber has a way out (the rune ring at its back) that puts the player
//    back in front of the arch.
//  - the cave is built the first time anyone walks in (its rock textures are generated pixel by pixel) and kept for
//    the next visit. Its static rock, props and decor are merged per material once (draw calls), and only its traps,
//    gates, flames and water stay separate pieces.
//  - while the player is in the cave the atlas map is not drawn (its root is hidden, as in a dragon fight), and the
//    cave is drawn high above the map (ALTITUDE), scaled from the page's units to the game's metres, so nothing of
//    the map (its water, its swim and its ground) reaches into it.
//  - the game's own hooks walk the player in it (the natural-zone adapter: ground, walls, safe checkpoint), the
//    page's own frame runs its traps, gates and torches, and its traps hurt and push the hero.
//  - the boss sanctum has the Spirit Shadow Lycanthrope (monsters/ownerMiniBosses.mjs) until it is beaten.
import { createOwnerMossburnCave } from './owner/ownerMossburnCave.mjs';
import { findAnimatedMeshes, mergeStaticParts } from '../../monsters/mergeStaticParts.mjs';
import { createDungeonExitDoor } from '../../encounters/dungeonExitDoor.mjs';

export const MOSSBURN_CAVE = Object.freeze({
  name: 'Mossburn Cave',
  mouth: Object.freeze({ x: -120, z: -194 }), // open, flat, dry ground between the Old Watchtower and the Silent Waterfall
  faceToward: Object.freeze({ x: 0, z: -14 }), // the arch opens toward the atlas start
  scale: 0.32, // game metres per page unit (the page's eye height 5.4 -> 1.73 m)
  altitude: 900, // the cave is drawn this high above the map
  startPage: Object.freeze({ x: 0, z: 148 }), // the page's own start, in the mouth chamber's skylight
  exitPage: Object.freeze({ x: 0, z: 164, r: 4.2 }), // the way out: the rune ring at the mouth chamber's back
  bossPage: Object.freeze({ x: 0, z: -360 }), // the boss sanctum
  // an exit door against the boss sanctum's back wall, open once its guardian is beaten (owner 2026-12-06: a dungeon
  // needs a real exit door at its end), so the player does not have to walk the whole cave back
  exitDoorPage: Object.freeze({ x: -2, z: -392.5 }),
  triggerRadius: 1.8, // m: walking into the arch
  rearmBeyond: 4, // m: the arch loads the cave again once the player has stepped this far away from it
  mouthDrawDistance: 420, // m
  noticeWithin: 14, // m
  trapDamage: 0.07, // of the hero's max HP, for a strike of the page's usual strength (26)
  trapPushMeters: 2.1, // the page's knock-back (strength 26), in metres
  volumeMargin: 60, // m above and below the cave's floor: the player in this slab over the cave's square is in it
});

const v2 = (x, z) => ({ x, z });
const norm = (x, z) => { const l = Math.hypot(x, z) || 1; return v2(x / l, z / l); };

/** The cave mouth on the atlas: geometry and the walking spots, from the site (pure, for the tests). */
export function mossburnMouthLayout(groundAt, cfg = MOSSBURN_CAVE) {
  const s = cfg.mouth;
  const f = norm(cfg.faceToward.x - s.x, cfg.faceToward.z - s.z); // out of the cave
  const at = (d) => v2(s.x + f.x * d, s.z + f.z * d);
  const trigger = at(-0.6);
  const mound = { ...at(-5.2), r: 4.0 };
  const outside = at(4.5);
  return {
    site: s, facing: f, trigger, mound, outside, faceOutside: at(12),
    groundY: groundAt(s.x, s.z),
  };
}

function buildMouth(THREE, layout) {
  const group = new THREE.Group();
  group.name = 'Mossburn cave mouth';
  const rock = new THREE.MeshStandardMaterial({ color: 0x55604f, roughness: 0.95, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8b8578, roughness: 0.9, flatShading: true });
  const moss = new THREE.MeshStandardMaterial({ color: 0x3f6b2d, roughness: 1, flatShading: true });
  const dark = new THREE.MeshBasicMaterial({ color: 0x050608 });
  const rune = new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const y = layout.groundY;
  const { site: s, facing: f, mound } = layout;
  const yaw = Math.atan2(f.x, f.z); // +z of the pieces faces out of the cave
  const geos = [];
  const add = (geo, mat, x, yy, z, ry = yaw) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, yy, z); m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const moundGeo = new THREE.IcosahedronGeometry(5.2, 1);
  moundGeo.scale(1.25, 0.78, 1.1);
  add(moundGeo, rock, mound.x, y + 1.6, mound.z);
  const capGeo = new THREE.IcosahedronGeometry(3.4, 0);
  capGeo.scale(1.3, 0.35, 1.1);
  add(capGeo, moss, mound.x, y + 5.3, mound.z);
  const archGeo = new THREE.TorusGeometry(2.3, 0.55, 5, 10, Math.PI);
  const arch = add(archGeo, stone, s.x, y, s.z);
  arch.rotation.set(0, yaw, 0);
  const openGeo = new THREE.CircleGeometry(2.05, 14, 0, Math.PI);
  add(openGeo, dark, s.x - f.x * 0.35, y, s.z - f.z * 0.35).castShadow = false;
  const pillarGeo = new THREE.CylinderGeometry(0.62, 0.78, 0.9, 6);
  const side = v2(f.z, -f.x);
  for (const k of [-1, 1]) add(pillarGeo, stone, s.x + side.x * 2.3 * k, y + 0.3, s.z + side.z * 2.3 * k);
  const boulderGeo = new THREE.DodecahedronGeometry(1, 0);
  [[-3.6, 0.6, 1.1], [3.9, -0.4, 1.3], [-4.4, -2.4, 1.6], [4.6, -3, 1.4]].forEach(([u, w, r], i) => {
    const b = add(boulderGeo, i % 2 ? rock : stone, s.x + side.x * u + f.x * w, y + r * 0.45, s.z + side.z * u + f.z * w, i * 1.3);
    b.scale.set(r, r * 0.8, r * 1.1);
  });
  const ringGeo = new THREE.RingGeometry(1.25, 1.6, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = add(ringGeo, rune, layout.trigger.x + f.x * 2.2, y + 0.06, layout.trigger.z + f.z * 2.2);
  ring.castShadow = false; ring.receiveShadow = false;
  ring.raycast = () => {};
  group.userData.ring = ring;
  group.userData.dispose = () => { geos.forEach((g) => g.dispose()); [rock, stone, moss, dark, rune].forEach((m) => m.dispose()); };
  return group;
}

/** Play every trap and gate of a freshly built cave once, so the pieces that move are known; then put it back. */
function exerciseCave(cave, check, quiet) {
  quiet.on = true;
  const v = cave.viewer;
  let t = 0;
  const run = (seconds, every = 6) => {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) { t += 1 / 60; cave.frame(1 / 60, t); if (i % every === 0) check(); }
  };
  const standAt = (p) => { v.pos.set(p.x, cave.getPlayerGroundY(p.x, p.z) + cave.EYE_HEIGHT, p.z); v.velY = 0; v.grounded = true; };
  for (const it of cave.interactables) {
    standAt(it.pos);
    cave.frame(1 / 60, (t += 1 / 60));
    cave.interact();
    run(0.6);
  }
  for (const trap of cave.traps) if (trap.triggerPos) { standAt(trap.triggerPos); run(0.3); }
  run(5);
  // back as it was built: gates shut, scythes halted, nothing found or sprung
  for (const it of cave.interactables) {
    const target = it.target;
    const reset = (it.kind === 'gate' && target?.isOpen) || (it.kind === 'trap' && target?.kind === 'scythes' && target.running);
    if (!reset) continue;
    standAt(it.pos);
    cave.frame(1 / 60, (t += 1 / 60));
    cave.interact();
  }
  standAt(MOSSBURN_CAVE.startPage);
  run(7);
  v.triggeredTraps.clear(); v.discoveredSecrets.clear();
  v.returnGateOpen = false; v.loopCompleted = false;
  v.hitCooldown = 0; v.knockVel.set(0, 0, 0); v.shakeTime = 0;
  check();
  quiet.on = false;
}

/**
 * `hooks`:
 *  - onNotice(text): a line on the screen
 *  - teleport({x, y, z, faceX, faceZ}): put the hero there (and the camera behind, looking at the face point)
 *  - damagePlayer(fractionOfMaxHp), movePlayer(dx, dz): a trap's strike and push
 *  - spawnBoss({x, y, z}) -> { entry, update(dt, player), dispose() } | null
 *  - onVisibility(): the cave was shown or hidden (camera colliders)
 * `groundAt(x, z)`: the atlas ground height (for the mouth). `worldRoot`: the atlas map's root (hidden in the cave).
 * `isSuppressed()`: true while something else has the map (a dragon fight): the mouth is not drawn or entered.
 */
export function createMossburnCave({
  THREE, scene, groundAt, worldRoot = null, createCanvas, hooks = {}, isSuppressed = () => false, cfg = MOSSBURN_CAVE,
} = {}) {
  const layout = mossburnMouthLayout(groundAt, cfg);
  const mouth = buildMouth(THREE, layout);
  scene.add(mouth);
  const s = cfg.scale;
  const origin = { x: cfg.mouth.x, y: cfg.altitude, z: cfg.mouth.z }; // the page's (0, 0, 0)
  let cave = null, group = null, box = null;
  let active = false, armed = true, noticed = false, defeated = false, rootWasVisible = true;
  let boss = null, elapsed = 0, exitDoor = null, lastPage = null;
  const push = { x: 0, z: 0, left: 0 };
  const quiet = { on: false };
  const stats = { buildMs: 0, meshesBefore: 0, meshesAfter: 0 };

  const toPage = (x, z) => v2((x - origin.x) / s, (z - origin.z) / s);
  const toWorld = (px, pz) => v2(origin.x + px * s, origin.z + pz * s);
  const worldGround = (px, pz) => origin.y + cave.getPlayerGroundY(px, pz) * s;

  function build() {
    if (cave) return;
    const t0 = (globalThis.performance ?? Date).now();
    group = new THREE.Group();
    group.name = 'Mossburn cave';
    cave = createOwnerMossburnCave(THREE, {
      scene: group, createCanvas,
      hooks: {
        onToast: (text) => { if (!quiet.on) hooks.onNotice?.(String(text).replace(/^[^\w]+/, '')); },
        onTrapHit: (dir, strength) => {
          if (quiet.on || !active) return;
          const k = (Number(strength) || 26) / 26;
          hooks.damagePlayer?.(cfg.trapDamage * k);
          const d = norm(dir?.x || 0, dir?.z || 0);
          push.x = d.x * cfg.trapPushMeters * k; push.z = d.z * cfg.trapPushMeters * k; push.left = 0.28;
        },
      },
    });
    // the page's spores fill the cave's square; the game's renderer culls them with the rest of the cave
    const moved = findAnimatedMeshes(group, (check) => exerciseCave(cave, check, quiet), () => cave.frame(1 / 60, 0));
    const merged = mergeStaticParts(THREE, group, moved);
    stats.meshesBefore = merged.before; stats.meshesAfter = merged.after;
    const d = cfg.exitDoorPage;
    exitDoor = createDungeonExitDoor(THREE, group, { x: d.x, y: cave.getPlayerGroundY(d.x, d.z), z: d.z, yaw: 0, scale: 1 / s,
      label: `Leave ${cfg.name}` });
    exitDoor.setVisible(defeated);
    group.position.set(origin.x, origin.y, origin.z);
    group.scale.setScalar(s);
    group.visible = false;
    scene.add(group);
    group.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(group);
    box = { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
    stats.buildMs = Math.round((globalThis.performance ?? Date).now() - t0);
  }

  const inVolume = (p) => !!(box && p && p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ &&
    Math.abs(p.y - origin.y) <= cfg.volumeMargin);

  function enter() {
    build();
    active = true; armed = false;
    group.visible = true;
    mouth.visible = false;
    if (worldRoot) { rootWasVisible = worldRoot.visible; worldRoot.visible = false; }
    const start = toWorld(cfg.startPage.x, cfg.startPage.z);
    const face = toWorld(cfg.startPage.x, cfg.startPage.z - 30);
    hooks.teleport?.({ x: start.x, y: worldGround(cfg.startPage.x, cfg.startPage.z), z: start.z, faceX: face.x, faceZ: face.z });
    if (!defeated && !boss) {
      const at = toWorld(cfg.bossPage.x, cfg.bossPage.z);
      boss = hooks.spawnBoss?.({ x: at.x, y: worldGround(cfg.bossPage.x, cfg.bossPage.z), z: at.z }) || null;
    }
    hooks.onVisibility?.();
    hooks.onNotice?.(`${cfg.name}: find the way through, or step on the rune ring behind you to leave.`);
  }

  function leave(walkOut) {
    if (!active) return;
    active = false;
    group.visible = false;
    if (worldRoot) worldRoot.visible = rootWasVisible;
    if (boss) { boss.dispose(); boss = null; } // not beaten: back in its sanctum next time
    push.left = 0;
    hooks.onVisibility?.();
    if (walkOut) {
      const out = layout.outside, face = layout.faceOutside;
      hooks.teleport?.({ x: out.x, y: groundAt(out.x, out.z), z: out.z, faceX: face.x, faceZ: face.z });
      hooks.onNotice?.(`You leave ${cfg.name}.`);
    }
  }

  function update(delta, { player } = {}) {
    const p = player?.position;
    if (!p) return;
    const dt = Math.max(0, Math.min(0.1, Number(delta) || 0));
    elapsed += dt;
    const suppressed = !!isSuppressed();
    if (!active) {
      const d = Math.hypot(p.x - layout.trigger.x, p.z - layout.trigger.z);
      mouth.visible = !suppressed && Math.hypot(p.x - layout.site.x, p.z - layout.site.z) <= cfg.mouthDrawDistance;
      if (mouth.visible) mouth.userData.ring.material.opacity = 0.4 + 0.2 * Math.sin(elapsed * 2.2);
      if (d > cfg.triggerRadius + cfg.rearmBeyond) armed = true;
      if (d > cfg.noticeWithin + 6) noticed = false;
      else if (!noticed && d <= cfg.noticeWithin && !suppressed) { noticed = true; hooks.onNotice?.(`${cfg.name} - walk into the arch to enter.`); }
      if (armed && !suppressed && d <= cfg.triggerRadius && Math.abs(p.y - layout.groundY) < 4) enter();
      return;
    }
    if (!inVolume(p)) { leave(false); return; } // respawned or moved elsewhere: the map is back
    // a trap's push, through the game's own collision
    if (push.left > 0) {
      const k = Math.min(dt, push.left) / 0.28;
      push.left -= dt;
      hooks.movePlayer?.(push.x * k, push.z * k);
    }
    const pg = toPage(p.x, p.z);
    cave.viewer.pos.set(pg.x, (p.y - origin.y) / s + cave.EYE_HEIGHT, pg.z);
    cave.frame(dt, elapsed);
    if (boss) {
      boss.update(dt, { x: p.x, y: p.y, z: p.z });
      if (boss.entry && !boss.entry.alive && !boss.entry.dying) {
        defeated = true;
        hooks.onNotice?.(`${boss.entry.name || 'The guardian'} is beaten. The exit door behind the dais is open.`);
        boss = null; // the game's own death and loot ran; it is removed from the enemies by its runtime
      }
    }
    const e = cfg.exitPage;
    lastPage = { x: pg.x, y: (p.y - origin.y) / s, z: pg.z };
    if (exitDoor) { exitDoor.setVisible(defeated); exitDoor.update(dt); }
    if (Math.hypot(pg.x - e.x, pg.z - e.z) <= e.r || exitDoor?.canExit(lastPage)) leave(true);
  }

  const adapter = {
    get cameraRoot() { return active ? group : null; },
    isInside: () => active,
    playerGroundY(pos) {
      if (!active || !pos || !inVolume(pos)) return null;
      const pg = toPage(pos.x, pos.z);
      return worldGround(pg.x, pg.z);
    },
    /** The atlas ground for anything else (the boss's walk): the cave floor over the cave's square while in it. */
    groundAt(x, z) {
      if (!active || !box || x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) return undefined;
      const pg = toPage(x, z);
      return cave.isBlockedByWallOrGate(pg.x, pg.z) ? null : worldGround(pg.x, pg.z);
    },
    resolveCollision(pos, from) {
      if (!pos) return false;
      if (!active) {
        // the mound behind the arch is solid
        const m = layout.mound, dx = pos.x - m.x, dz = pos.z - m.z, d = Math.hypot(dx, dz);
        if (!mouth.visible || d >= m.r || Math.abs(pos.y - layout.groundY) > 6) return false;
        const k = (m.r + 0.01) / (d || 1);
        pos.x = m.x + (d ? dx : 1) * k; pos.z = m.z + dz * k;
        return true;
      }
      const to = toPage(pos.x, pos.z);
      if (!cave.isBlockedByWallOrGate(to.x, to.z)) return false;
      const fr = from ? toPage(from.x, from.z) : to;
      if (!cave.isBlockedByWallOrGate(to.x, fr.z)) pos.z = from.z;
      else if (!cave.isBlockedByWallOrGate(fr.x, to.z)) pos.x = from.x;
      else if (from) { pos.x = from.x; pos.z = from.z; }
      return true;
    },
    safeCheckpoint() {
      if (!active) return null;
      const start = toWorld(cfg.startPage.x, cfg.startPage.z);
      return { x: start.x, y: worldGround(cfg.startPage.x, cfg.startPage.z), z: start.z };
    },
    /** E in the cave: the page's lever, trap or hidden rock in reach. Returns its label, or null. */
    interact() {
      if (!active) return null;
      // beside the rune ring or the exit door: out
      const e = cfg.exitPage;
      if (lastPage && (Math.hypot(lastPage.x - e.x, lastPage.z - e.z) <= e.r + 6 || exitDoor?.near(lastPage))) { leave(true); return `Left ${cfg.name}`; }
      const it = cave.interact();
      return it ? it.label : null;
    },
    update,
    enter, leave,
    get layout() { return layout; },
    get stats() { return { ...stats, active, defeated, boss: !!boss, exitDoor: !!exitDoor?.visible }; },
    get exitDoor() { return exitDoor; },
    get cave() { return cave; },
    dispose() {
      if (active) leave(false);
      boss?.dispose(); boss = null;
      mouth.removeFromParent(); mouth.userData.dispose();
      if (group) {
        group.removeFromParent();
        const geos = new Set(), mats = new Set();
        group.traverse((o) => {
          if (o.geometry) geos.add(o.geometry);
          for (const m of [o.material].flat()) if (m) mats.add(m);
        });
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => { for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'bumpMap', 'emissiveMap']) m[key]?.dispose?.(); m.dispose(); });
      }
      cave = null; group = null;
    },
  };
  return adapter;
}
