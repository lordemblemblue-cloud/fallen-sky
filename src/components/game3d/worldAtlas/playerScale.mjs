// The real player scale and controller numbers every map package measures against (owner prompt book p.2 "Ensure
// camera, combat, dodge, sprint and touch traversal fit the actual player controller"; p.3 "verify actual controller
// radius, dodge/jump and camera"; p.7 "Treat measurements below as proposed until checked against actual player scale").
// Imported from the controller's own modules where they export them; the few that live only as literals in
// GameWorld3D.jsx / Game3DGame2Camera.mjs are pinned to their source by tests/game3d/world-atlas/playerScale.test.mjs.
import { JUMP } from '../player/jumpHover.mjs';
import { GLIDE } from '../player/playerGlide.mjs';
import { SWIM } from '../player/playerSwimState.mjs';
import { BLINK_DODGE } from '../player/game3dBlinkDodge.mjs';
import { AXE_PLAYER_TRAVERSAL_CONFIG } from '../axe/player/AXEPlayerTraversalConfig.js';
import { AXE_WORLD_SCALE } from '../axe/core/axeWorldScaleConfig.js';

const MOVE = AXE_PLAYER_TRAVERSAL_CONFIG.movement;

export const PLAYER_SCALE = Object.freeze({
  bodyHeight: 1.73, // m, both fused bodies (player/playerSwimState.mjs)
  radius: 0.62, // m, GameWorld3D's actorRadius on foot (walls, footprints)
  mountedRadius: 0.85, // m, GameWorld3D's actorRadius mounted
  mountedHeight: AXE_WORLD_SCALE.mountClearance.playerMountedHeight, // 3.5 m
  mountedWidth: AXE_WORLD_SCALE.mountClearance.playerMountedWidth, // 2.4 m
  walkSpeed: MOVE.walkSpeed, // 4 m/s
  runSpeed: MOVE.runSpeed, // 9 m/s at run skill level 1
  runSkillMaxMultiplier: 1.6, // runSkillStore.jsx: 1 + (level - 1) x 0.15 at level 5 (its comment says +75 %; the code gives +60 %)
  jumpApex: JUMP.apexMeters, // 3.24 m
  jumpLedgeReach: JUMP.ledgeReach, // 1.9 m: higher ground than this above the take-off is a wall
  stepUp: JUMP.stepUp, // 1.1 m: the ground ray takes the highest floor at most this far above the feet
  headClearance: JUMP.headClearance, // 1.95 m: a ceiling stops the jump with the head under it
  blinkDistance: BLINK_DODGE.distance, // 3.5 m dodge
  glideReachPerMeter: GLIDE.trimSpeed / GLIDE.trimSink, // ~4.2 m forward per metre of height
  glideOpenHeight: GLIDE.openHeight, // 1.6 m over the landing
  glideWallHeight: GLIDE.wallHeight, // 2 m
  swimEnterDepth: SWIM.enterDepth, // 1.45 m
  swimExitDepth: SWIM.exitDepth, // 1.2 m
  swimSpeed: SWIM.speed, // 1.9 m/s
  cameraDistance: 3.45, // m, GAME3D_GAME2_CAMERA.distance (min 2.35, max 5.4)
  cameraMaxDistance: 5.4,
  declaredMaxWalkableSlopeDeg: AXE_PLAYER_TRAVERSAL_CONFIG.ground.maxWalkableSlopeDegrees, // 44, declared only (below)
});

/**
 * What the live ground code really climbs: GameWorld3D samples the floor with a downward ray and takes the highest hit
 * at most stepUp (1.1 m) above the feet, every frame. It does NOT apply the declared 44 degree slope limit, so any slope
 * that rises less than 1.1 m per frame is walkable: at the top run speed (9 x 1.6 m/s) and 60 fps that is a
 * 0.24 m step, i.e. slopes up to ~78 degrees. Cliffs the player must not climb therefore need collider walls; the
 * heightfield alone does not stop anyone. (Measured from source; see the MAP01 acceptance notes.)
 */
export function liveClimbableSlopeDeg({ fps = 60, speed = PLAYER_SCALE.runSpeed * PLAYER_SCALE.runSkillMaxMultiplier } = {}) {
  const perFrame = speed / fps;
  return Math.atan2(PLAYER_SCALE.stepUp, perFrame) * 180 / Math.PI;
}

/** Check a proposed route section against the controller. Returns { ok, notes } (notes explain any failure). */
export function checkRouteSection({ width, headroom = Infinity, slopeDeg = 0, mounted = false, exposedEdge = false, railHeight = 0 }) {
  const notes = [];
  const radius = mounted ? PLAYER_SCALE.mountedRadius : PLAYER_SCALE.radius;
  if (!(width >= 2 * radius)) notes.push(`width ${width} m is under the ${mounted ? 'mounted ' : ''}body (${2 * radius} m)`);
  const needHeight = mounted ? PLAYER_SCALE.mountedHeight : PLAYER_SCALE.bodyHeight;
  if (!(headroom >= needHeight)) notes.push(`headroom ${headroom} m is under the ${mounted ? 'mounted ' : ''}height (${needHeight} m)`);
  if (slopeDeg > PLAYER_SCALE.declaredMaxWalkableSlopeDeg) notes.push(`slope ${slopeDeg} deg is over the declared ${PLAYER_SCALE.declaredMaxWalkableSlopeDeg} deg walkable limit`);
  if (exposedEdge && !(railHeight >= 1.1)) notes.push('an exposed edge needs a 1.1-1.2 m rail or a natural boundary (book p.3)');
  return { ok: notes.length === 0, notes };
}
