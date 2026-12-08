// What the owner's sky-land pages let you do, in the game (owner, 2026-12-06: "If there's any features that were there,
// such as the Sky platform had like a roller coaster, another one had a time reverse effect. All those things I want you
// to enable to make them better and polish them and finish them").
//
//   - Kazehana Celestia and Sirocco Solis: both coasters of each land are ridden from their boarding stations (E at a
//     station, or step onto a launch ring, as on the pages), with the pages' own ride physics: gravity on the slopes,
//     boosters on the climbs and through the loops, W pushes, S brakes, A/D lean across the trough. Space gets off: onto
//     the land when there is ground under the board, otherwise at the next station (never into the open sky). A glowing
//     board under the hero, snow or sand spray, and the camera swings round behind the run.
//   - Aethelgard: its seven Chrono-Relics attune as you walk up to them (the page's 4.5 m), and at any attuned relic or on
//     the Sundial Sanctum, E turns the flow of time (the page's presets: Normal, Rewind -1.8x, Freeze, Surge 2.6x):
//     the streams of time, the drifting stones, the celestial rings and the cascades all run back, stand still or race.
//     With all seven attuned, E turns time anywhere on its islands.
//   - Cloudborne: its six Sky-Relics are found as on the page (8.5 m) and vanish when found.
//   - Every land: a waystone at each district; E at one travels to the next.
// What is found and attuned is kept (localStorage) and shown again when a land is built again.

/* global performance */
import { createParticles } from '../../../monsters/upgrade/monsterFx.mjs';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The pages' own ride numbers (Kazehana: boardCoaster / updateExplorerAndCoaster; Sirocco: the same, its values). */
export const SKYLAND_RIDES = Object.freeze({
  kazehana: Object.freeze({ start: 58, min: 48, max: 96, slope: 40, boostUp: 58, boostFlat: 18, push: 24, brake: -18, steer: 4.8, board: 0x7ef0ff, spray: 0xf1fbff, auto: 4.4, near: 12 }),
  sirocco: Object.freeze({ start: 52, min: 42, max: 86, slope: 38, boostUp: 54, boostFlat: 16, push: 22, brake: -16, steer: 4.6, board: 0xfbbf24, spray: 0xe7c48a, auto: 4.4, near: 12 }),
});
/** Aethelgard's time presets (the page's setTimeFlowPreset). */
export const TIME_FLOW = Object.freeze([
  Object.freeze({ id: 'normal', name: 'Normal', rate: 1 }),
  Object.freeze({ id: 'rewind', name: 'Rewind', rate: -1.8 }),
  Object.freeze({ id: 'freeze', name: 'Freeze', rate: 0 }),
  Object.freeze({ id: 'surge', name: 'Surge', rate: 2.6 }),
]);
export const SKYLAND_FEATURE_RULES = Object.freeze({ attune: 4.5, attuneHeight: 4.5, skyRelic: 8.5, waystone: 6, timeShrine: 6, exitDrop: 6, cooldown: 1.4, onLandReach: 8 });
const STORE_KEY = 'fallenSky.skylandFeatures.v1';
const LANDS = ['grass', 'snow', 'sand', 'ocean'];

function readStore(storage) {
  try { const v = JSON.parse(storage?.getItem?.(STORE_KEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function writeStore(storage, data) { try { storage?.setItem?.(STORE_KEY, JSON.stringify(data)); } catch { /* private mode: kept for the session */ } }

/**
 * @param THREE
 * @param {object} o
 * @param {(id: string) => object|null} o.getLand  the loaded sky land of a vortex (windGlider.getSkyland), or null
 * @param {object} o.scene  where the board and the spray are drawn
 * @param {(text: string) => void} [o.notice]
 * @param {Storage} [o.storage]
 */
export function createSkylandFeatures(THREE, { getLand, scene, notice = () => {}, storage = globalThis.localStorage } = {}) {
  const R = SKYLAND_FEATURE_RULES;
  const saved = readStore(storage);
  saved.aethelgard ||= []; saved.cloudborne ||= []; saved.timeFlow ||= 'normal';
  const save = () => writeStore(storage, saved);
  const prepared = new WeakMap(); // land -> its waystones and the page's pieces
  const v = new THREE.Vector3(), w = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const fx = createParticles(THREE, { max: 140 });
  fx.mesh.name = 'skyland-feature-particles';
  scene?.add(fx.mesh);
  // the board under the hero on a coaster: a glowing deck with a rim
  const boardGroup = new THREE.Group(); boardGroup.name = 'skyland-coaster-board'; boardGroup.visible = false;
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.35, metalness: 0.4, emissive: 0x7ef0ff, emissiveIntensity: 0.6 });
  const rimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7ef0ff).multiplyScalar(2.4), toneMapped: false });
  const deckGeo = new THREE.BoxGeometry(0.62, 0.08, 1.7), rimGeo = new THREE.BoxGeometry(0.66, 0.03, 1.74);
  const deck = new THREE.Mesh(deckGeo, deckMat), rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = -0.05; boardGroup.add(deck, rim); scene?.add(boardGroup);

  let ride = null, cooldown = 0, timeIndex = Math.max(0, TIME_FLOW.findIndex((f) => f.id === saved.timeFlow));
  let timeRate = TIME_FLOW[timeIndex].rate;

  const innerOf = (land) => land.group.children[0] || land.group;
  const toWorld = (land, p, out = new THREE.Vector3()) => out.copy(p).applyMatrix4(innerOf(land).matrixWorld);
  const toPage = (land, p, out = new THREE.Vector3()) => { const inner = innerOf(land); inner.updateWorldMatrix(true, false); return out.copy(p).applyMatrix4(m4.copy(inner.matrixWorld).invert()); };
  const floorNear = (land, x, y, z) => land.sample(x, y, z);

  // ---------------------------------------------------------------- per land: the page's pieces and the waystones
  function districtsOf(land) {
    const src = land.source || {};
    const list = land.key === 'aethelgard' ? src.islands : land.key === 'cloudborne' ? land.districts : (src.districts || land.districts);
    return (list || []).filter((d) => Number.isFinite(d?.cx) && Number.isFinite(d?.cz)).map((d) => ({ name: String(d.name || d.id).replace(/^(District|Part) \d+: /, ''), cx: d.cx, cz: d.cz }));
  }
  function prepare(land) {
    if (prepared.has(land)) return prepared.get(land);
    const inner = innerOf(land); inner.updateWorldMatrix(true, true);
    const P = { waystones: [], relics: [], skyRelics: [], stations: [], tracks: [], sundial: null };
    // waystones: an obelisk and a turning ring at each district, on the floor nearest its centre
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.6, metalness: 0.1, flatShading: true });
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9be7ff).multiplyScalar(2.2), toneMapped: false });
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9be7ff).multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    const obeliskGeo = new THREE.CylinderGeometry(0.35, 0.7, 4.2, 5), capGeo = new THREE.OctahedronGeometry(0.55, 0), ringGeo = new THREE.TorusGeometry(1.25, 0.06, 6, 28);
    for (const d of districtsOf(land)) {
      let spot = null;
      for (const r of [0, 6, 12, 20, 30]) {
        for (let k = 0; k < (r ? 8 : 1) && !spot; k++) {
          const a = (k / 8) * TAU, px = d.cx + Math.cos(a) * r, pz = d.cz + Math.sin(a) * r;
          const world = toWorld(land, v.set(px, 0, pz));
          const h = floorNear(land, world.x, 1e5, world.z);
          if (Number.isFinite(h)) spot = { x: world.x, y: h, z: world.z };
        }
        if (spot) break;
      }
      if (!spot) continue;
      const g = new THREE.Group(); g.name = 'skyland-waystone'; g.userData.skylandFeature = true;
      const page = toPage(land, v.set(spot.x, spot.y, spot.z));
      g.position.copy(page);
      const ob = new THREE.Mesh(obeliskGeo, stoneMat); ob.position.y = 2.1; ob.castShadow = true;
      const cap = new THREE.Mesh(capGeo, glowMat); cap.position.y = 4.9;
      const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 4.9;
      g.add(ob, cap, ring); inner.add(g);
      P.waystones.push({ name: d.name, at: spot, cap, ring });
    }
    // Kazehana and Sirocco: the coasters
    if (land.source?.coasterTracks) { P.tracks = land.source.coasterTracks; P.stations = land.source.coasterStations || []; }
    // Aethelgard: the relics (as saved) and the Sundial Sanctum
    if (land.key === 'aethelgard' && land.source?.chronoRelics) {
      P.relics = land.source.chronoRelics;
      for (const r of P.relics) if (saved.aethelgard.includes(r.id)) attuneLook(r);
      const sd = land.source.islands?.find((i) => i.id === 'sundial');
      if (sd) P.sundial = sd;
      land.timeScale = timeRate;
    }
    if (land.key === 'cloudborne' && land.source?.skyRelics) {
      P.skyRelics = land.source.skyRelics;
      for (const r of P.skyRelics) if (saved.cloudborne.includes(r.name)) r.found = true;
    }
    prepared.set(land, P);
    return P;
  }
  function attuneLook(r) {
    // the page's own colours for an attuned relic
    r.collected = true;
    r.mesh?.material?.color?.setHex?.(0x67e8f9); r.mesh?.material?.emissive?.setHex?.(0x0ea5e9); r.ring?.material?.color?.setHex?.(0x67e8f9);
  }
  const loaded = () => LANDS.map((id) => getLand?.(id)).filter(Boolean);

  function burst(at, color, n = 24, speed = 4) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, e = 0.3 + Math.random();
      fx.spawn({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * speed * e, vy: 1 + Math.random() * speed, vz: Math.sin(a) * speed * e, life: 0.9 + Math.random() * 0.6, size: 0.09, color, bright: 2.4, gravity: 2, drag: 1.4 }); }
  }

  // ---------------------------------------------------------------- the coaster
  const frameAt = (track, u, out) => {
    const idx = clamp(Math.floor(u * track.segs), 0, track.segs);
    const next = track.closed ? (idx + 1) % (track.segs + 1) : Math.min(track.segs, idx + 1);
    const frac = u * track.segs - idx, a = track.frames[idx], b = track.frames[next];
    out.p.lerpVectors(a.p, b.p, frac); out.tan.lerpVectors(a.tan, b.tan, frac).normalize();
    out.right.lerpVectors(a.right, b.right, frac).normalize(); out.up.lerpVectors(a.up, b.up, frac).normalize(); out.inLoop = !!a.inLoop;
    return out;
  };
  const F = { p: new THREE.Vector3(), tan: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(), inLoop: false };
  function board(land, station) {
    const P = SKYLAND_RIDES[land.key];
    ride = { land, P, track: station.track, u: station.uPos, speed: P.start, lateral: 0, exitAtStation: false, t: 0 };
    deckMat.emissive.setHex(P.board); rimMat.color.set(P.board).multiplyScalar(2.4);
    boardGroup.visible = true;
    notice(`${station.track.name} — W push, S brake, A/D lean, Space to get off`);
    return { message: `Boarded the ${station.track.name}` };
  }
  function leave(land, at, why) {
    ride = null; cooldown = R.cooldown; boardGroup.visible = false;
    if (why) notice(why);
    return { exited: true, landed: at };
  }
  function stationExit(land, st) {
    const plat = toWorld(land, st.platPos, new THREE.Vector3());
    const h = floorNear(land, plat.x, plat.y + 3, plat.z);
    return { x: plat.x, y: Number.isFinite(h) ? h : plat.y, z: plat.z };
  }
  function stepRide(dt, input) {
    const { land, P, track } = ride;
    if (!land.group.parent) return leave(land, null, null); // the land was taken down under the ride
    ride.t += dt;
    frameAt(track, ride.u, F);
    // the page's ride: gravity on the slope, boosters on the climbs and in the loops, W pushes, S brakes
    const slope = -F.tan.y * P.slope, boost = F.tan.y > 0.1 || F.inLoop ? P.boostUp : P.boostFlat, key = input.forward ? P.push : input.back ? P.brake : 0;
    ride.speed = clamp(ride.speed + (slope + boost + key) * dt, P.min, P.max);
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    ride.lateral = clamp((ride.lateral + steer * P.steer * dt) * Math.pow(0.28, dt), -1.95, 1.95);
    const was = ride.u;
    ride.u += (ride.speed * dt) / track.totalLength;
    let wrapped = false;
    if (track.closed) { if (ride.u >= 1) { ride.u -= 1; wrapped = true; } }
    else if (ride.u >= 0.995) {
      // the end of an open run: off at the last station of this track, or onto the ground at the end
      const end = toWorld(land, track.frames[track.segs].p, new THREE.Vector3());
      const h = floorNear(land, end.x, end.y + 2, end.z);
      if (Number.isFinite(h)) return leave(land, { x: end.x, y: h, z: end.z }, `End of the ${track.name}`);
      const st = (ride.land.source.coasterStations || []).filter((s) => s.track === track).sort((a, b) => b.uPos - a.uPos)[0];
      return leave(land, st ? stationExit(land, st) : null, `End of the ${track.name}`);
    }
    if (ride.exitAtStation && ride.t > 0.4) {
      for (const st of ride.land.source.coasterStations || []) {
        if (st.track !== track) continue;
        const passed = wrapped ? (st.uPos > was || st.uPos <= ride.u) : (st.uPos > was && st.uPos <= ride.u);
        if (passed) return leave(land, stationExit(land, st), st.name);
      }
    }
    frameAt(track, ride.u, F);
    const wallRise = Math.pow(Math.abs(ride.lateral / 2.45), 2) * 1.05;
    const local = v.copy(F.p).addScaledVector(F.right, ride.lateral).addScaledVector(F.up, 0.28 + wallRise);
    const inner = innerOf(land); inner.updateWorldMatrix(true, false);
    const pos = local.clone().applyMatrix4(inner.matrixWorld);
    const tan = F.tan.clone().transformDirection(inner.matrixWorld), up = F.up.clone().transformDirection(inner.matrixWorld);
    const x = new THREE.Vector3().crossVectors(up, tan).normalize(), y = new THREE.Vector3().crossVectors(tan, x).normalize();
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(x, y, tan));
    // the board under the feet, the spray off its rails
    boardGroup.position.copy(pos).addScaledVector(y, -0.02); boardGroup.quaternion.copy(quaternion);
    const k = ride.speed / P.max;
    for (const s of [-1, 1]) if (Math.random() < 0.9) {
      w.copy(pos).addScaledVector(x, s * 0.35).addScaledVector(tan, -0.7);
      fx.spawn({ x: w.x, y: w.y, z: w.z, vx: x.x * s * 4 * k - tan.x * 3 + y.x * 2.5, vy: 2 + Math.random() * 2.5 * k, vz: x.z * s * 4 * k - tan.z * 3 + y.z * 2.5,
        life: 0.55, size: 0.08, grow: 0.2, color: P.spray, bright: land.key === 'kazehana' ? 1.3 : 0.9, gravity: 7, drag: 1.6 });
    }
    return { riding: true, position: pos, quaternion, heading: Math.atan2(tan.x, tan.z), speed: ride.speed, track: track.name };
  }

  // ---------------------------------------------------------------- the frame
  const api = {
    riding: () => !!ride,
    get timeFlow() { return TIME_FLOW[timeIndex]; },
    get attuned() { return saved.aethelgard.length; },
    get skyRelicsFound() { return saved.cloudborne.length; },
    /**
     * One frame. position: the hero (world). input: { forward, back, left, right } (held keys).
     * Returns, on a coaster, { riding, position, quaternion, heading } for the hero; when a ride ends, { exited, landed }.
     */
    update(dt, { position = null, input = {} } = {}) {
      dt = Math.min(0.1, Math.max(0, Number(dt) || 0));
      cooldown = Math.max(0, cooldown - dt);
      let out = null;
      for (const land of loaded()) {
        const P = prepare(land);
        for (const ws of P.waystones) { ws.ring.rotation.x = Math.PI / 2 + Math.sin(performance.now() * 0.0007) * 0.2; ws.ring.rotation.z += dt * 0.8; ws.cap.rotation.y += dt * 1.5; }
        if (land.key === 'aethelgard') {
          // the flow of time eases to its preset, as the page's rate eases to its target
          land.timeScale += (timeRate - land.timeScale) * Math.min(1, dt * 2.5);
        }
        if (!position || ride) continue;
        if (land.key === 'aethelgard') {
          const p = toPage(land, v.set(position.x, position.y, position.z));
          for (const r of P.relics) {
            if (r.collected || Math.hypot(p.x - r.x, p.z - r.z) >= R.attune || Math.abs(p.y - (r.baseY - 2.4)) >= R.attuneHeight) continue;
            attuneLook(r); saved.aethelgard.push(r.id); save();
            burst(toWorld(land, w.set(r.x, r.baseY, r.z)), 0x67e8f9, 40, 5);
            const n = saved.aethelgard.length;
            notice(n >= P.relics.length ? `✦ ${r.name} attuned — all seven! Aethelgard's time answers you anywhere on its islands (E)`
              : `✦ ${r.name} attuned — ${n} of ${P.relics.length}. E at a relic turns the flow of time`);
          }
        }
        if (land.key === 'cloudborne') {
          const p = toPage(land, v.set(position.x, position.y, position.z));
          for (const r of P.skyRelics) {
            if (r.found || Math.hypot(p.x - r.x, p.z - r.z) >= R.skyRelic || Math.abs(p.y - r.y) > 12) continue;
            r.found = true; saved.cloudborne.push(r.name); save();
            burst(toWorld(land, w.set(r.x, r.y, r.z)), 0xfde047, 40, 5);
            notice(`✦ ${r.name} found — ${saved.cloudborne.length} of ${P.skyRelics.length} Sky-Relics`);
          }
        }
        // the pages board you when you step onto a launch ring
        if (P.stations.length && cooldown <= 0 && SKYLAND_RIDES[land.key]) {
          const p = toPage(land, v.set(position.x, position.y, position.z));
          const st = P.stations.find((s) => p.distanceTo(s.pos) < SKYLAND_RIDES[land.key].auto);
          if (st) board(land, st);
        }
      }
      if (ride) out = stepRide(dt, input);
      fx.update(dt);
      return out;
    },
    /** Space on a coaster: off onto the ground under the board, or at the next station when there is only sky. */
    requestExit(position) {
      if (!ride) return null;
      const p = position || boardGroup.position;
      const h = floorNear(ride.land, p.x, p.y + 0.5, p.z);
      if (Number.isFinite(h) && p.y - h < R.exitDrop) return leave(ride.land, { x: p.x, y: h, z: p.z }, null);
      if (!ride.exitAtStation) { ride.exitAtStation = true; notice('Only sky below — getting off at the next station'); }
      return null;
    },
    /** What E would do here (the prompt), or null. */
    prompt(position) {
      if (ride) return 'Space · get off' + (ride.exitAtStation ? ' (at the next station)' : '');
      const act = find(position);
      return act ? 'E · ' + act.label : null;
    },
    /** E: board, turn time, or travel. Returns { message, teleport? } or null. */
    interact(position) {
      if (ride || !position) return null;
      const act = find(position);
      return act ? act.run() : null;
    },
    dispose() { fx.dispose(); boardGroup.removeFromParent(); deckGeo.dispose(); rimGeo.dispose(); deckMat.dispose(); rimMat.dispose(); },
  };

  /**
   * Is the hero on this land (its floor under the feet, within reach)? The lands hang at different heights over the
   * same ground (Cloudborne is 470 m above Aethelgard's sundial), so a land's waystones and its flow of time answer
   * only to someone standing on it (owner, 2026-12-07: "some features on the floating islands aren't working").
   */
  const standingOn = (land, position) => {
    const h = land.sample(position.x, position.y + R.onLandReach, position.z);
    return h !== null && Number.isFinite(h) && position.y - h < R.onLandReach;
  };
  function find(position) {
    for (const land of loaded()) {
      const P = prepare(land);
      const p = toPage(land, v.set(position.x, position.y, position.z));
      if (SKYLAND_RIDES[land.key] && cooldown <= 0) {
        const near = SKYLAND_RIDES[land.key].near;
        const st = P.stations.find((s) => p.distanceTo(s.pos) < near || p.distanceTo(s.platPos) < near);
        if (st) return { label: `Board the ${st.track.name} (${st.name})`, run: () => board(land, st) };
      }
      if (!standingOn(land, position)) continue;
      // a waystone before the flow of time: Aethelgard's sundial island has one of its own
      const i = P.waystones.findIndex((s) => Math.hypot(position.x - s.at.x, position.z - s.at.z) < R.waystone && Math.abs(position.y - s.at.y) < 4);
      if (i >= 0 && P.waystones.length > 1) return waystoneTravel(land, P, i, position);
      if (land.key === 'aethelgard' && P.relics.length) {
        const attuned = P.relics.filter((r) => r.collected);
        const atShrine = attuned.some((r) => Math.hypot(p.x - r.x, p.z - r.z) < R.timeShrine);
        const onSundial = P.sundial && Math.hypot((p.x - P.sundial.cx) / (P.sundial.rx || 60), (p.z - P.sundial.cz) / (P.sundial.rz || 60)) < 1;
        const everywhere = attuned.length >= P.relics.length && land.sample(position.x, position.y + 0.5, position.z) !== null;
        if (atShrine || onSundial || everywhere) {
          const next = TIME_FLOW[(timeIndex + 1) % TIME_FLOW.length];
          if (!attuned.length) return { label: 'The sundial is still — attune a Chrono-Relic first', run: () => ({ message: 'Attune a Chrono-Relic to turn the flow of time' }) };
          return { label: `Turn time to ${next.name} (now ${TIME_FLOW[timeIndex].name})`, run: () => {
            timeIndex = (timeIndex + 1) % TIME_FLOW.length; timeRate = TIME_FLOW[timeIndex].rate; saved.timeFlow = TIME_FLOW[timeIndex].id; save();
            burst(w.set(position.x, position.y + 1.4, position.z), timeRate < 0 ? 0xa78bfa : timeRate === 0 ? 0xe0f2fe : timeRate > 1 ? 0xfde68a : 0x67e8f9, 36, 4);
            const words = { normal: 'Time flows on', rewind: 'Time runs backward', freeze: 'Time stands still', surge: 'Time surges forward' }[TIME_FLOW[timeIndex].id];
            return { message: `${words} over Aethelgard` };
          } };
        }
      }
    }
    return null;
  }
  function waystoneTravel(land, P, i, position) {
    const to = P.waystones[(i + 1) % P.waystones.length];
    return { label: `Waystone — travel to ${to.name}`, run: () => {
      burst(w.set(position.x, position.y + 1, position.z), 0x9be7ff, 30, 4);
      const at = { x: to.at.x + 2.5, y: to.at.y, z: to.at.z + 2.5 };
      const h = floorNear(land, at.x, at.y + 3, at.z);
      if (Number.isFinite(h)) at.y = h; else { at.x = to.at.x; at.z = to.at.z; }
      burst(w.set(at.x, at.y + 1, at.z), 0x9be7ff, 30, 4);
      return { message: `Travelled to ${to.name}`, teleport: at };
    } };
  }
  return api;
}
