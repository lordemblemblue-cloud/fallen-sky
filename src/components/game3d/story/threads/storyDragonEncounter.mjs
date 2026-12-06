// A story dragon fight: the owner's Sumi-e Energy Dragon (ownerSumieDragon.mjs; owner 2026-12-05: the upgraded
// "seamless animation" page replaces the 2026-12-03 one, "the animations were very choppy") with the game's boss HP,
// a three-stage fight and the owner's move set.
//
// - HP: a boss entry in GameWorld3D's boss list, so every attack, skill, spell and combo that targets bosses
//   (melee, bow, skills, magic) hits it; the floating BossHeadHPTank shows it with its stage.
// - Level (owner 2026-12-05): a dragon with a level of its own meets the player halfway ("scale it 50-50": a level-15
//   dragon fought at level 35 is level 25), so its HP and defence, the player's hits on it and its hits on the player
//   all keep rewarding the player's levels (the game's level-gap rule, AXEPowerBudget). See storyDragonLevel.
// - Stages follow The Threads of Our Pain M03 "The Fractured Beast" (A 100-70 %, B 70-35 %, C below 35 %):
//   1 = the owner's Normal Attack (talon swipe, wing-buffet sweep, jaw-snap bite), 2 adds Fly & Ground Blast and
//   Dash-Two, 3 adds the Charge ram and plays faster with shorter rests. The owner's Grab & Fireblast stays out: it
//   carries its target into the air, and the game cannot lift the player.
// - Between moves the dragon flies the owner's patrol figure-8 over the arena: the opening to strike back.
// - Each move is re-aimed at its target (the player, or in M03's stage 2 the fragment the woman holds) by
//   moving the dragon's own frame, never the dragon: rebaseOwnerDragon keeps every point where it is. The page then
//   flies the dragon into the move along its own bridge curve (no jump), and the move's clock starts when it arrives.
// - The owner's hit moments (the page's target-dummy hits) are the damage moments; the hit volumes match
//   what the page draws (slash arcs, the ground seal, the dash and ram lines).
// - The player's hits land on the WHOLE dragon (owner 2026-12-05): getBodyVolumes() covers the head, neck, back,
//   tail, both wings and the four legs in the current pose (combat/bodyHitVolumes.mjs), read when the hit is checked.
/* global performance */
import { buildOwnerSumieDragon } from './ownerSumieDragon.mjs';
import { nearestBodyVolume, volumesAlong } from '../../combat/bodyHitVolumes.mjs';
import { getAXELevelGapMultiplier } from '../../axe/balance/AXEPowerBudget.js';

export const STORY_DRAGON = Object.freeze({
  scale: 0.45, // the owner's dragon is about 62 units across the wings; 0.45 = about 28 m in the game
  hpPerNormalEnemy: 15, // the fight's HP = 15 ordinary enemies of the dragon's level (the game's own curve)
  hpTanks: 10,
  levelBlend: 0.5, // owner 2026-12-05: halfway between the dragon's own level and the player's
  arenaLeashMeters: 40, // farther than this from the arena centre for leashSeconds and the fight resets
  leashSeconds: 5,
  stages: Object.freeze([
    Object.freeze({ stage: 1, above: 0.70, moves: Object.freeze(['normal']), rest: 3.2, speed: 1 }),
    Object.freeze({ stage: 2, above: 0.35, moves: Object.freeze(['groundblast', 'normal', 'dashtwo']), rest: 2.6, speed: 1 }),
    Object.freeze({ stage: 3, above: 0, moves: Object.freeze(['charge', 'dashtwo', 'normal', 'groundblast']), rest: 1.8, speed: 1.12 }),
  ]),
  // M03 stage 2: Fly & Ground Blast aimed at the fragment can be interrupted in its charge: the page's "Seal Lock &
  // Throat Charge", u 0.44-0.60 of the move's cycle (the move's length comes from the page, MOVE_SPECS)
  barrier: Object.freeze({ segments: 3, interruptWindowU: Object.freeze([0.44, 0.60]), interruptHpFraction: 0.03 }),
  beamTickSeconds: 0.4,
  // hit volumes, in the page's units for places and in metres for sizes; damage = share of the player's max HP
  hits: Object.freeze({
    norm_r: Object.freeze({ kind: 'circle', at: [0, 0], radius: 3.0, damage: 0.05 }), // talon swipe
    norm_l: Object.freeze({ kind: 'circle', at: [0, 0], radius: 3.0, damage: 0.05 }), // wing-buffet sweep
    norm_bite: Object.freeze({ kind: 'circle', at: [0, 0], radius: 2.6, damage: 0.06 }),
    beam: Object.freeze({ kind: 'circle', at: [0, 0], radiusUnits: 0.45 * 22 * 1.05, damage: 0.025 }),
    d2_1: Object.freeze({ kind: 'segment', a: [-22, -17], b: [22, 17], width: 2.0, damage: 0.06 }),
    d2_2: Object.freeze({ kind: 'segment', a: [22, -17], b: [-22, 17], width: 2.0, damage: 0.06 }),
    charge_ram: Object.freeze({ kind: 'box', halfX: 2.2, halfZ: 4.0, damage: 0.09 }),
  }),
});

/** M03's three stages by the share of HP left: 1 above 70 %, 2 above 35 %, 3 below. */
export function dragonStageForHp(hp, maxHp) {
  const f = maxHp > 0 ? Math.max(0, Number(hp) || 0) / maxHp : 0;
  return STORY_DRAGON.stages.find((s) => f > s.above)?.stage ?? 3;
}

export function stageDefinition(stage) {
  return STORY_DRAGON.stages.find((s) => s.stage === stage) || STORY_DRAGON.stages[0];
}

/** The fight's HP from the game's enemy curve: hpPerNormalEnemy ordinary enemies of that level. */
export function storyDragonMaxHp(normalEnemyMaxHp, hpScale = 1) {
  return Math.max(1, Math.round((Number(normalEnemyMaxHp) || 100) * STORY_DRAGON.hpPerNormalEnemy * (Number(hpScale) || 1)));
}

/**
 * The level a dragon fights at. With a level of its own (`def.level`) it meets the player halfway (owner 2026-12-05:
 * "if it was a level 15 boss ... and they're level 35", not level 35: 15 + (35 - 15) x 0.5 = 25), so a player above it
 * still gains from every level, and one below it is not crushed. Without one, the player's level + `def.levelOffset`.
 */
export function storyDragonLevel(def, playerLevel) {
  const player = Math.max(1, Math.round(Number(playerLevel) || 1));
  const own = Number(def?.level);
  if (!(own > 0)) return Math.max(1, player + (Math.round(Number(def?.levelOffset)) || 0));
  return Math.max(1, Math.round(own + (player - own) * STORY_DRAGON.levelBlend));
}

/** The frame's yaw that puts a move's start (in its own frame) on the dragon's side of the target. */
export function moveFrameYaw(startLocal, towardDragonWorld) {
  const [lx, lz] = startLocal;
  const wx = Number(towardDragonWorld?.x) || 0, wz = Number(towardDragonWorld?.z) || 0;
  if (Math.hypot(wx, wz) < 1e-6) return 0;
  return Math.atan2(wx, wz) - Math.atan2(lx, lz);
}

function pointSegmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** Is a point (in the move's frame, page units) inside a hit volume? `scale` = metres per page unit. */
export function hitVolumeContains(shape, x, z, scale = STORY_DRAGON.scale) {
  if (!shape) return false;
  if (shape.kind === 'circle') {
    const radius = shape.radiusUnits != null ? shape.radiusUnits * scale : shape.radius;
    return Math.hypot(x - shape.at[0], z - shape.at[1]) * scale <= radius;
  }
  if (shape.kind === 'segment') {
    return pointSegmentDistance(x, z, shape.a[0], shape.a[1], shape.b[0], shape.b[1]) * scale <= shape.width;
  }
  if (shape.kind === 'box') return Math.abs(x) * scale <= shape.halfX && Math.abs(z) * scale <= shape.halfZ;
  return false;
}

/** The hit volume for one of the page's target-dummy hits (the beam has no once-key). */
export function hitVolumeFor(mode, key) {
  if (mode === 'groundblast') return STORY_DRAGON.hits.beam;
  return STORY_DRAGON.hits[key] || null;
}

/**
 * Moves the dragon's frame (`container`) to a new place and yaw without moving anything drawn in it: the rig's
 * spine, trails and every live effect are carried into the new frame. The scale stays the same.
 */
export function rebaseOwnerDragon(THREE, handle, container, position, yaw) {
  container.updateMatrixWorld(true);
  const oldWorld = container.matrixWorld.clone();
  const oldYaw = container.rotation.y;
  container.position.copy(position);
  container.rotation.set(0, yaw, 0);
  container.updateMatrixWorld(true);
  const toNew = container.matrixWorld.clone().invert().multiply(oldWorld);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), oldYaw - yaw);
  const d = handle.dragon;
  // the follow chain the page drags, and the drawn chain with its wave
  [d.spineBasePos, d.spinePos].forEach((list) => list?.forEach((p) => p.applyMatrix4(toNew)));
  d.headPos.applyMatrix4(toNew);
  d.headDir.applyQuaternion(turn);
  [d.spineTan, d.spineUp, d.spineRight].forEach((list) => list.forEach((v) => v.applyQuaternion(turn)));
  [...d.wingTrails, d.tailTrail].filter(Boolean).forEach((trail) => trail.points.forEach((p) => {
    if (p.y > -900) p.applyMatrix4(toNew);
  }));
  // a flight-bridge under way keeps its curve where it was drawn
  const anim = handle.animState;
  if (anim?.transCurve) anim.transCurve.points.forEach((p) => p.applyMatrix4(toNew));
  anim?.transLookStart?.applyMatrix4(toNew);
  anim?.transLookEnd?.applyMatrix4(toNew);
  const vfx = handle.vfx;
  vfx.effects.forEach((ef) => {
    ef.mesh.position.applyMatrix4(toNew);
    ef.mesh.quaternion.premultiply(turn);
    ef.vel?.applyQuaternion(turn);
  });
  vfx.fData.forEach((f) => {
    if (f.life > 0) { f.pos.applyMatrix4(toNew); f.vel.applyQuaternion(turn); }
  });
  [vfx.targetSeal, vfx.telegraphLine, vfx.beamGroup, vfx.chargeVortex].filter(Boolean).forEach((o) => {
    o.position.applyMatrix4(toNew);
    o.quaternion.premultiply(turn);
  });
}

/**
 * One story dragon. `def`: { id, name, title, palette, hpScale, damageScale, playerDamageBonusPct, level,
 * levelOffset, barrier }. `playerDamageBonusPct`: extra damage the player deals it (combat/targetDamageBonus.mjs).
 * `arenaCenter`: {x,z}. `getPlayer()`: { x, y, z, alive, maxHp, level }.
 * `applyPlayerDamage(amount, info)`. `getBarrierTarget()`: {x,z} of what stage 2's blast aims at, or null.
 */
export function createStoryDragonEncounter({
  THREE, scene, def, arenaCenter, sampleGroundY, getPlayer, applyPlayerDamage,
  bossEntities, setBosses, enemyStatsFor, getBarrierTarget = () => null, createCanvas,
  onStage, onDefeat, onBarrierHit, onInterrupt, onBarrierBroken, onReset, onPlayerHit, onBarrierThreat,
} = {}) {
  if (!THREE || !scene || !def?.id || !arenaCenter) throw new Error('story dragon: THREE, scene, def and arenaCenter are required');
  const groundAt = (x, z) => {
    const y = sampleGroundY?.(x, z);
    return Number.isFinite(y) ? y : 0;
  };
  const container = new THREE.Group();
  container.name = `Story dragon ${def.id}`;
  container.scale.setScalar(STORY_DRAGON.scale);
  container.position.set(arenaCenter.x, groundAt(arenaCenter.x, arenaCenter.z), arenaCenter.z);
  container.visible = false;
  scene.add(container);
  const handle = buildOwnerSumieDragon(THREE, { scene: container, palette: def.palette || 'sand', createCanvas });

  // The page's target-dummy hits are the damage moments.
  const pendingHits = [];
  const dummyHit = handle.targetDummy.triggerHit.bind(handle.targetDummy);
  handle.targetDummy.triggerHit = (intensity, push) => {
    pendingHits.push({ mode: handle.animState.mode, key: handle.lastTrigger });
    dummyHit(intensity, push);
  };

  // The boss entry: an invisible hit body that follows the dragon part nearest the player.
  const proxy = new THREE.Group();
  proxy.name = `${def.name} hit body`;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ visible: false }));
  shell.raycast = () => {}; // never a camera or ground collider
  proxy.add(shell);
  proxy.visible = true;
  scene.add(proxy);
  const d = handle.dragon;
  const fadeMaterials = [d.bodyMat, d.plateMat, d.crestMat, d.hornMat, d.fangMat, d.membraneMat, d.eyeMat, d.pupilMat];
  const hudAnchor = new THREE.Vector3();
  let boss = null;

  let state = 'dormant'; // dormant | fight | dying | defeated
  let stage = 1;
  let move = 'flight';
  let moveTime = 0; // the page's clock in the move (0 while it flies the bridge into it)
  let moveWall = 0; // time since the move was asked for, bridge included (a guard only)
  let rest = 0;
  let moveIndex = 0;
  let elapsed = 0;
  let beamTick = 0;
  let integrity = STORY_DRAGON.barrier.segments;
  let interruptHp = null;
  let blastAtBarrier = false;
  let barrierStruck = false;
  let leashTimer = 0;
  let defeatSent = false;
  let playerDown = false;
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  // ---- the whole body as hit volumes (world spheres), from the pose of this moment ----
  const S = STORY_DRAGON.scale;
  const BODY = Object.freeze({ spineGrow: 1.15, minR: 0.5, headR: 0.85, snoutR: 0.6, snoutAhead: 2.4, wingR: 1.1, legR: 0.85 });
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const footLocal = new THREE.Vector3();
  const xyz = (v) => ({ x: v.x, y: v.y, z: v.z });
  let volumeCache = null, volumeStamp = -1;
  function bodyVolumes() {
    if (!container.visible || state === 'dormant' || state === 'defeated') return [];
    // one build per moment (several strikes in the same frame share it; never older than 8 ms)
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (volumeCache && now - volumeStamp >= 0 && now - volumeStamp < 8) return volumeCache;
    container.updateMatrixWorld(true);
    const out = [];
    for (let i = 0; i < d.numSpine; i++) {
      vA.copy(d.spinePos[i]);
      container.localToWorld(vA);
      out.push({ x: vA.x, y: vA.y, z: vA.z, r: Math.max(BODY.minR, d.radii[i] * S * BODY.spineGrow),
        part: i === 0 ? 'head' : i < 6 ? 'neck' : i < 15 ? 'body' : 'tail' });
    }
    vA.copy(d.headPos);
    container.localToWorld(vA);
    out.push({ ...xyz(vA), r: BODY.headR, part: 'head' });
    vB.copy(d.headPos).addScaledVector(d.headDir, BODY.snoutAhead / S);
    container.localToWorld(vB);
    out.push({ ...xyz(vB), r: BODY.snoutR, part: 'head' });
    // wings: the bones (shoulder, elbow, wrist, every finger) and the membrane between the fingers and the back
    vC.copy(d.spinePos[Math.min(d.numSpine - 1, 11)]);
    container.localToWorld(vC);
    const back = xyz(vC);
    for (const w of d.wings || []) {
      const sh = xyz(w.shoulder.getWorldPosition(vA));
      const el = xyz(w.elbow.getWorldPosition(vA));
      const wr = xyz(w.wrist.getWorldPosition(vA));
      volumesAlong(sh, el, BODY.wingR, 'wing', 4, out);
      volumesAlong(el, wr, BODY.wingR, 'wing', 4, out);
      for (const tip of w.fingerTips || []) {
        const t = xyz(tip.getWorldPosition(vA));
        volumesAlong(wr, t, BODY.wingR, 'wing', 4, out);
        volumesAlong(t, back, BODY.wingR, 'wing', 5, out);
      }
    }
    // legs: hip to foot
    for (const leg of [...(d.foreLimbs || []), ...(d.hindLimbs || [])]) {
      const hip = xyz(leg.hip.getWorldPosition(vA));
      footLocal.set(leg.side * 0.65, -4.2, 1.5);
      const foot = xyz(leg.hip.localToWorld(footLocal));
      volumesAlong(hip, foot, BODY.legR, 'leg', 4, out);
    }
    volumeCache = out;
    volumeStamp = now;
    return out;
  }

  function makeBoss() {
    const player = getPlayer?.() || {};
    const level = storyDragonLevel(def, player.level);
    const normal = enemyStatsFor?.(level, 'normal') || { maxHP: 100 };
    const derived = { ...(enemyStatsFor?.(level, 'elite') || {}), level };
    const maxHp = storyDragonMaxHp(normal.maxHP, def.hpScale);
    derived.maxHP = maxHp;
    boss = {
      id: def.id, bossDefinitionId: def.id, storyDragon: true,
      name: def.name, title: def.title || '', isBoss: true, customMovement: true,
      group: proxy, mixer: null, alive: true, dying: false, defeated: false,
      // Mouse selection uses the visible animated rig, not the moving combat
      // proxy (whose raycast intentionally stays disabled for ground/camera).
      lockOnRoot: d.root,
      prepareLockOnRaycast: () => {
        if (!container.visible) return false;
        d.root.updateWorldMatrix(true, true);
        // Body and membranes deform every frame; stale raycast bounds would
        // miss a dragon that has moved. Refresh only on explicit selection.
        for (const geometry of [d.bodyGeo, ...d.wings.map(w => w.memGeo)]) {
          geometry.computeBoundingSphere();
          if (geometry.boundingBox) geometry.computeBoundingBox();
        }
        for (const mesh of [d.scalePlates, d.dorsalCrests]) {
          mesh.computeBoundingSphere();
        }
        return true;
      },
      deathAction: null, deathDuration: 2.6, deathTimer: 0, deathStarted: false,
      hp: maxHp, maxHp, hpTanks: STORY_DRAGON.hpTanks, hpTankSize: Math.ceil(maxHp / STORY_DRAGON.hpTanks),
      derived, level, xpReward: 0, speed: 0,
      // the player's hits on it count this much more (owner 2026-12-05: +15 % on the first dragon)
      playerDamageBonusPct: Math.max(0, Number(def.playerDamageBonusPct) || 0),
      tintMaterials: fadeMaterials, fadeMaterials,
      hitRadius: 2, hudAnchor, hudLift: 3.5,
      // every attack measures to the whole body (combat/bodyHitVolumes.mjs)
      getBodyVolumes: bodyVolumes,
      stage: 1, stageCount: 3, barrierIntegrity: def.barrier ? integrity : null,
      barrierSegments: def.barrier ? STORY_DRAGON.barrier.segments : null,
      metadata: { story: def.story || null, palette: def.palette || 'sand' },
    };
    bossEntities?.push(boss);
    setBosses?.(bossEntities);
  }

  function startMove(name, target) {
    const playerWorld = target;
    tmp.set(d.headPos.x, d.headPos.y, d.headPos.z);
    container.localToWorld(tmp); // the dragon's head in the world
    // where the page's move begins (its spline at u = 0, target at 0,0): the frame turns so that is on the dragon's side
    const entry = handle.MOVE_SPECS[name].curve.getPointAt(0, tmp2);
    const yaw = moveFrameYaw([entry.x, entry.z], { x: tmp.x - playerWorld.x, z: tmp.z - playerWorld.z });
    tmp2.set(playerWorld.x, groundAt(playerWorld.x, playerWorld.z), playerWorld.z);
    rebaseOwnerDragon(THREE, handle, container, tmp2, yaw);
    volumeCache = null;
    handle.setMode(name); // the page flies its bridge from here into the move
    move = name;
    moveTime = 0;
    moveWall = 0;
    beamTick = 0;
    barrierStruck = false;
    interruptHp = null;
  }

  function startRest() {
    tmp2.set(arenaCenter.x, groundAt(arenaCenter.x, arenaCenter.z), arenaCenter.z);
    rebaseOwnerDragon(THREE, handle, container, tmp2, 0);
    volumeCache = null;
    handle.setMode('flight');
    move = 'flight';
    moveTime = 0;
    rest = stageDefinition(stage).rest;
  }

  function nextMove(player) {
    const moves = stageDefinition(stage).moves;
    const name = moves[moveIndex % moves.length];
    moveIndex++;
    const barrierTarget = def.barrier && stage === 2 && name === 'groundblast' && integrity > 0 ? getBarrierTarget?.() : null;
    blastAtBarrier = !!barrierTarget;
    startMove(name, barrierTarget || player);
    // M03: "The Goddess warns before integrity drops": the blast is aimed at the fragment and can still be broken
    if (blastAtBarrier) onBarrierThreat?.(boss);
  }

  function damagePlayer(shape, info) {
    const player = getPlayer?.();
    if (!player || player.alive === false || !shape) return false;
    tmp.set(player.x, player.y, player.z);
    container.worldToLocal(tmp);
    if (!hitVolumeContains(shape, tmp.x, tmp.z)) return false;
    // a share of the player's max HP, times the game's level-gap rule between the dragon and the player: a player
    // above the dragon's level takes less, one below takes more (x0.5 to x1.5)
    const gap = boss ? getAXELevelGapMultiplier(boss.level, Math.max(1, Math.round(Number(player.level) || 1))) : 1;
    const amount = Math.max(1, Math.round((Number(player.maxHp) || 100) * shape.damage * (Number(def.damageScale) || 1) * gap));
    applyPlayerDamage?.(amount, { bossId: def.id, ...info });
    onPlayerHit?.(amount, info);
    return true;
  }

  function placeProxy(player) {
    // the body part nearest the player (head, back, tail, a wing or a leg), as the point attacks without
    // body volumes measure to (the lock-on camera, spell aim)
    const near = player ? nearestBodyVolume(player, bodyVolumes()) : null;
    if (near) tmp.set(near.volume.x, near.volume.y, near.volume.z);
    else { tmp.copy(d.spinePos[6]); container.localToWorld(tmp); }
    proxy.position.copy(tmp);
    const r = Math.max(0.6, near ? near.volume.r : d.radii[6] * STORY_DRAGON.scale);
    shell.scale.set(r * 2.4, r * 2.2, r * 2.4);
    if (boss) boss.hitRadius = r + 0.6;
    tmp.copy(d.spinePos[6]);
    container.localToWorld(tmp);
    hudAnchor.copy(tmp);
  }

  function start() {
    if (state !== 'dormant') return;
    container.visible = true;
    makeBoss();
    state = 'fight';
    stage = 1;
    moveIndex = 0;
    integrity = STORY_DRAGON.barrier.segments;
    startRest();
    rest = 1.2;
    onStage?.(1, boss);
  }

  /** M03: player defeat or a broken barrier sends the fight back to its start. */
  function reset(reason = 'reset') {
    if (!boss || state !== 'fight') return;
    boss.hp = boss.maxHp;
    stage = 1;
    boss.stage = 1;
    moveIndex = 0;
    integrity = STORY_DRAGON.barrier.segments;
    if (def.barrier) boss.barrierIntegrity = integrity;
    startRest();
    rest = 2.5;
    leashTimer = 0;
    onReset?.(reason, boss);
  }

  function updateFight(dt, player) {
    // stage by HP (any damage source)
    const nextStage = dragonStageForHp(boss.hp, boss.maxHp);
    if (nextStage !== stage) {
      stage = nextStage;
      boss.stage = stage;
      onStage?.(stage, boss);
    }
    // leash: far from the arena for a while resets the fight
    const away = player ? Math.hypot(player.x - arenaCenter.x, player.z - arenaCenter.z) : Infinity;
    leashTimer = away > STORY_DRAGON.arenaLeashMeters ? leashTimer + dt : 0;
    if (leashTimer > STORY_DRAGON.leashSeconds) { reset('left-arena'); return 0; }
    const speed = stageDefinition(stage).speed;
    if (move === 'flight') {
      rest -= dt;
      if (rest <= 0 && player && player.alive !== false && away <= STORY_DRAGON.arenaLeashMeters) nextMove(player);
    } else {
      // the page's own clock in the move: it starts when the bridge has brought the dragon in
      const clock = handle.moveClock();
      moveTime = clock.mode === move && !clock.bridging ? clock.time : 0;
      moveWall += dt * speed;
      const moveSeconds = handle.MOVE_SPECS[move].duration;
      // M03 stage 2: ordinary damage during the blast's charge interrupts it
      if (blastAtBarrier && move === 'groundblast') {
        const [a, b] = STORY_DRAGON.barrier.interruptWindowU.map((u) => u * moveSeconds);
        if (moveTime >= a && interruptHp == null) interruptHp = boss.hp;
        if (interruptHp != null && moveTime < b && interruptHp - boss.hp >= boss.maxHp * STORY_DRAGON.barrier.interruptHpFraction) {
          onInterrupt?.(boss);
          startRest();
          return speed;
        }
        if (moveTime >= b && !barrierStruck) {
          barrierStruck = true;
          integrity = Math.max(0, integrity - 1);
          boss.barrierIntegrity = integrity;
          onBarrierHit?.(integrity, boss);
          if (integrity <= 0) { onBarrierBroken?.(boss); reset('barrier'); return 0; }
        }
      }
      // one cycle of the move, then back to the patrol (the guard: a bridge never takes more than about 2 s)
      if (moveTime >= moveSeconds || moveWall > moveSeconds + 4) startRest();
    }
    return speed;
  }

  function update(delta) {
    if (state === 'dormant') { // shown but not fighting: it flies the owner's flight path, no moves
      if (container.visible) { const t = Math.min(Math.max(Number(delta) || 0, 0), 0.1); elapsed += t; handle.step(t, elapsed); }
      return;
    }
    const dt = Math.min(Math.max(Number(delta) || 0, 0), 0.1);
    elapsed += dt;
    const player = getPlayer?.();
    let speed = 1;
    if (state === 'fight') {
      if (boss.dying || boss.hp <= 0) state = 'dying';
      else if (player?.alive === false) {
        if (!playerDown) { playerDown = true; reset('player-down'); }
        speed = 1; // it keeps circling; no moves until the player is back
      } else {
        playerDown = false;
        speed = updateFight(dt, player);
      }
    }
    if (state === 'dying') {
      // the owner's rig settles to the ground (the page has no death move): wings fold, the head comes down, the
      // fire goes out; the page's own damping eases every part there
      d.targetWingTuck = 1;
      d.targetJawAngle = 0.1;
      d.flareTarget = 0;
      d.targetMawOpacity = 0;
      d.targetClawSwipeL = d.targetClawSwipeR = d.targetGrabOpen = 0;
      const fullTurn = Math.PI * 2; // a corkscrew cut short comes back upright
      d.barrelRollAccum += (Math.round(d.barrelRollAccum / fullTurn) * fullTurn - d.barrelRollAccum) * (1 - Math.exp(-5 * dt));
      handle.vfx.beamGroup.visible = false;
      handle.vfx.chargeVortex.visible = false;
      handle.vfx.targetSeal.material.opacity = Math.max(0, handle.vfx.targetSeal.material.opacity - dt * 2.5);
      tmp.set(0, 1.5, 6);
      handle.steerDragon(tmp, tmp2.set(0, 0, 14), 0, dt, 2.5, 3.0);
      handle.step(dt, elapsed, { choreograph: false });
      if (boss.defeated && !defeatSent) {
        defeatSent = true;
        state = 'defeated';
        container.visible = false;
        onDefeat?.(boss);
      }
      return;
    }
    if (state === 'defeated') return;
    pendingHits.length = 0;
    handle.step(dt * speed, elapsed);
    volumeCache = null; // the pose changed: the next hit check reads the new one
    for (const hit of pendingHits) {
      const shape = hitVolumeFor(hit.mode, hit.key);
      if (hit.mode === 'groundblast') {
        if (beamTick > 0) continue;
        beamTick = STORY_DRAGON.beamTickSeconds;
      }
      damagePlayer(shape, { attack: hit.mode === 'groundblast' ? 'ground_blast' : hit.key, stage });
    }
    beamTick = Math.max(0, beamTick - dt);
    placeProxy(player);
  }

  function dispose() {
    scene.remove(container);
    scene.remove(proxy);
    container.traverse((o) => {
      o.geometry?.dispose?.();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (!m) return; m.map?.dispose?.(); m.dispose?.(); });
    });
    shell.geometry.dispose();
    shell.material.dispose();
    const i = boss ? bossEntities?.indexOf(boss) : -1;
    if (i >= 0) { bossEntities.splice(i, 1); setBosses?.(bossEntities); }
    boss = null;
    state = 'dormant';
  }

  return {
    start, reset, update, dispose, handle, container,
    getBoss: () => boss,
    getState: () => ({ state, stage, move, moveTime, integrity, hp: boss?.hp ?? null, maxHp: boss?.maxHp ?? null, level: boss?.level ?? null }),
    /** Tests and the play-through: show the dragon resting over the arena without starting the fight. */
    showIdle() { container.visible = true; },
  };
}
