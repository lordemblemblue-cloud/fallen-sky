import * as THREE from 'three';
import { combatBlendSeconds, bufferedFollowupDeadline, canSettleFinishedCombo } from './combatFluency.mjs';
import { blocksBowMovement, shouldBlendBowFootwork } from './BowMovementRules.mjs';
import { PLAYER_AFK_DELAY_SECONDS } from './playerNativeAnimationClips';
import { UPLOADED_PLAYER_ACTIONS, PLAYER_IDLE_VARIANTS, PLAYER_DEATH_ACTIONS, resolvePlayerAnimationKey } from './playerAnimationActions.mjs';
import {GAME3D_MOBILITY_SECONDS,fitGame3DMobilityTiming} from './game3dMobilityTiming.mjs';
import {EIGHT_WAY_DODGE_MOVES,SIDE_ROLL_VARIANTS,getEightWayDodgeMove} from './game3dEightWayDodge.mjs';
import {dodgeTravelStep} from './dodgeMoves.js';
import {DODGE_VARIANT_MOVES,dodgeMoveCandidates,pickDodgeMove} from './game3dDodgeProfiles.mjs';
import {SWIM,SWIM_STATES} from './playerSwimState.mjs';
import { WEAPON_COMBO_STATES, WEAPON_IDLE_STATES, BOW_POSE_STATES, CHARGE_STATE_FOR_KIND, BOW_HOP_STATES, weaponIdleState, findComboBones } from '../weapons/weaponComboClips.js';
import { chainCarry, switchInBlend, easeBlend } from '../weapons/weaponChainCombo.mjs';
import { COMBAT_JUMP, DOUBLE_JUMP, canDoubleJump, canBridgeGroundSwing, canManualCombatJump, combatJumpDecision, aerialFollowupKind, aerialCarryIndex, isCombatLauncher } from './combatJumpMontage.mjs';
import { createLocomotionUnderlay } from './locomotionUnderlay.js';
import { LOCOMOTION_CADENCE } from './fusedLocomotionSync.js';
import { HOLD_CHARGE, chargeWindUpSpeed } from '../combat/HoldChargeRules.mjs';
import {
  createAirWalkState,deployAirWalkGlide,beginAirWalkBoost,
  beginAirWalkFinisher,setAirWalkKickHeld,
  advanceAirWalk,releaseAirWalkGlide,isAirWalkInFlight,
} from './AirWalkTraversal.mjs';
import {HALO_FLIGHT_RULES,paidGlideSeconds} from './haloWingFlightRules.mjs';
import { JUMP, HOVER, HOP, jumpTakeoffSpeed, jumpLaunchSpeed, stepJumpTravel } from './jumpHover.mjs';
import {DODGE_MONTAGE,dodgeBlendIn,dodgeDashSeconds,DODGE_DURATION_MULTIPLIER,DODGE_DISTANCE_MULTIPLIER,DODGE_SPEED_MULTIPLIER} from './dodgeMontage.mjs';

// 3-hit weapon combos (weapons/weaponComboClips.js, baked per held weapon). A press inside the chain window
// continues the chain; a press during a swing is buffered and starts the next hit at that swing's cancel point.
const WEAPON_COMBO_STATE_SET = new Set(Object.values(WEAPON_COMBO_STATES).flat());
// Looping stances for the weapon in hand (sword, two-hand sword, daggers, bow), baked with the combos.
const WEAPON_IDLE_STATE_SET = new Set(WEAPON_IDLE_STATES);
export const WEAPON_COMBO_CHAIN_GRACE_SECONDS = 0.55; // after a swing ends, the next press still continues the chain
export const WEAPON_COMBO_BUFFER_SECONDS = 0.6; // how long a buffered press waits for the cancel point
// Animation montages over locomotion (owner 2026-11-19): weapon swings and the bow's draw, hold and shots play
// on the upper body; while the player moves, the legs keep the walk / run / sprint under them
// (player/locomotionUnderlay.js), and moving is allowed. The bow: holding the aim draws (bowDraw) and holds at
// full draw (bowHold); letting go looses (bowRelease from the held draw, bowQuick when there was none); while
// running, the bow arm is carried low and out from the hip (bowRunCarry).
const BOW_DRAW = 'bowDraw';
const BOW_HOLD = 'bowHold';
const BOW_RUN_CARRY = 'bowRunCarry';
// (the bow hop combo's shots in the air too: a shot after them starts from the nock as well)
const BOW_SHOT_STATES = new Set([...WEAPON_COMBO_STATES.bowRelease, ...WEAPON_COMBO_STATES.bowQuick,
  ...WEAPON_COMBO_STATES.bowAirRelease, ...WEAPON_COMBO_STATES.bowSpinShot]);
const BOW_SHOT_KINDS = new Set(['bowRelease', 'bowQuick']);
// The bow hop combo (player/bowManifestationRuntime.mjs): a hop's clip carries on into its shot in the air (BOW_AIR_SHOT)
// at the world's `releaseAt` (clip seconds), as the same swing; the last hop is the spin shot, one clip.
const BOW_HOP_STATE_SET = new Set(BOW_HOP_STATES);
const BOW_AIR_SHOT = 'bowAirRelease';
const BOW_SPIN_SHOT = 'bowSpinShot';
// The retargeted packs' air chains (weapons/unrealComboSegments.mjs): taken in a jump's air like a bow shot; so are the
// slams (combat/airJuggle.mjs).
const PACK_AIR_KINDS = new Set(['bowAir', 'daggerAir', 'daggerAirHeavy', 'bowAirHeavy', 'bowSlam', 'daggerSlam', 'swordCombo', 'swordTwoHand']);
// Every bow shot in the air plays the aerial release (owner 2026-11-29, "Yes, all air shots"): a jump, the hover, a
// ledge fall, a skill's shots. A release from the held draw looses with it at once; a quick shot draws as before and
// carries on into it at its own release frame, so the arrow keeps its time. false: only the hop combo's shots do.
export const BOW_AERIAL_RELEASE_IN_AIR = true;
const UPPER_BODY_STATES = new Set([...WEAPON_COMBO_STATE_SET, BOW_DRAW, BOW_HOLD]);
const FAST_GAITS = new Set(['run', 'sprint', 'runBack', 'runLeft', 'runRight', 'bowRun', 'bowRunBack', 'bowRunLeft', 'bowRunRight']);
// The bow's own locomotion from the owner's Pro Longbow Pack (mobility clip pack, owner 2026-11-28: "fix the bow idle,
// bow run, bow locomotion"): played while a bow is in hand. Its runs carry the bow themselves, so the code-made run
// carry (bowRunCarry) stays off over them.
export const BOW_LOCOMOTION_STATES = Object.freeze(['bowIdle', 'bowWalk', 'bowWalkBack', 'bowWalkLeft', 'bowWalkRight',
  'bowRun', 'bowRunBack', 'bowRunLeft', 'bowRunRight']);
export const BOW_RUN_STOP = 'bowRunStop';
// The run stop keeps the input busy at most this long; its settle plays on under whatever comes next.
const RUN_STOP_BUSY_MAX = 0.6;
// Owner 2026-12-01: keep the natural body turn, but do not bank the character
// sideways by ~13 degrees. Yaw and directional gait blending remain untouched.
// Add only a small balance correction while actually changing heading.
export const TURN_LEAN = Object.freeze({ perTurnSpeed: 0.008, walkMaxRadians: 0.045, maxRadians: 0.075,
  easeSeconds: 0.16, hipsShare: 0.35, headLevel: 0.75, strafeScale: 0.5 });
// The diagonals (owner 2026-11-28: "you kind of slightly use A and W"): while the body keeps its facing, the gait plays
// the nearest of its four directions and the next one round is blended in by the travel's angle (45 deg: half each), at
// the same phase of the stride, easing over blendSeconds (per whole weight: half a gait in 0.125 s, about the 0.16 s
// a gait change crossfades, so a change of direction never moves the legs faster than the gaits' own crossfade).
export const DIAGONAL_BLEND = Object.freeze({ blendSeconds: 0.25 });
const DIRECTION_ANGLE = Object.freeze({ '': 0, Left: Math.PI / 2, Right: -Math.PI / 2, Back: Math.PI });
const directionSuffix = (angle) => {
  const a = Math.atan2(Math.sin(angle), Math.cos(angle));
  return Math.abs(a) < Math.PI / 4 ? '' : Math.abs(a) > 3 * Math.PI / 4 ? 'Back' : a > 0 ? 'Left' : 'Right';
};
// Turning on the spot (owner 2026-11-28): with a bow in hand the body turns to face the camera, so turning the camera
// while standing turns the body where it stands. The legs then step through the pack's own turn (its hips' turn taken
// out: the game turns the body), at the rate the body turns (clamped to minRate..maxRate of the take's own pace). A step
// starts when the body turns faster than startRadPerSecond, or has turned startRadians without a step; the legs settle
// back into the stance once the body has been nearly still (stopRadPerSecond) for holdSeconds.
export const TURN_STEP = Object.freeze({ startRadPerSecond: 0.9, startRadians: 0.6, stopRadPerSecond: 0.35,
  holdSeconds: 0.15, minRate: 0.6, maxRate: 2.2, inSeconds: 0.1, outSeconds: 0.22, rateSeconds: 0.06 });
export const BOW_TURN_STATES = Object.freeze({ left: 'bowTurnLeft', right: 'bowTurnRight' });
// Each weapon family's own locomotion from the owner's packs, by the prefix of its states: the bow's from the longbow
// pack, the daggers' from the sword-and-shield pack (owner 2026-11-28: "We can use the idle for shield and sword for
// daggers. And the locomotion and motion as well"). <prefix>Idle, <prefix>Walk / Run [Back|Left|Right],
// <prefix>TurnLeft / TurnRight; a family whose clips are not loaded keeps the old stance and gaits.
export const FAMILY_LOCOMOTION = Object.freeze({ bow: 'bow', dual_blades: 'dagger' });
export const DAGGER_LOCOMOTION_STATES = Object.freeze(['daggerIdle', 'daggerWalk', 'daggerWalkBack', 'daggerWalkLeft',
  'daggerWalkRight', 'daggerRun', 'daggerRunBack', 'daggerRunLeft', 'daggerRunRight']);
// Combat-ready locomotion for everything without its own (owner 2026-11-28: eight directions with the body facing
// forward): while the world says the body keeps its facing (`strafe`, player/strafeLocomotion.mjs), empty hands and the
// other weapons walk and run four ways with the owner's Pro Magic Pack (its hands are empty) and step its turns on the
// spot. Each weapon keeps its own stance standing; exploration (no strafe) keeps the old walk and run.
export const READY_LOCOMOTION = 'ready';
export const READY_LOCOMOTION_STATES = Object.freeze(['readyWalk', 'readyWalkBack', 'readyWalkLeft', 'readyWalkRight',
  'readyRun', 'readyRunBack', 'readyRunLeft', 'readyRunRight']);
// The swords strafe with the sword-and-shield pack's gaits and turns (the daggers' set), whose right hand carries a
// one-hand sword: the game's swords stay clear of the body in them, where the magic pack's raised casting hand put
// their blades through the head (tests/game3d-eight-way-locomotion.test.mjs). The sword keeps its own stance standing.
export const STRAFE_GAITS = Object.freeze({ sword: 'dagger' });
// The hybrid gaits (owner 2026-12-02: "Use the new animation packs for slower movement and jogging, and retain the
// existing running animations at full speed"; player/packRunCycles.mjs): the Archer and Dagger packs' walk and run
// loops under their own states. With them bound, the bow and the daggers move by the hero's measured speed: the pack's
// walk when slow, the pack's run loop as the jog (up to the fastest it keeps pace without sliding), and the family's own
// run beyond that (full speed). The switch keeps the stride (the loops all start on the left touchdown), crossfades over
// GAIT_FADE, and a band holds for PACK_GAIT.dwellSeconds with PACK_GAIT.hysteresis either side of its edges.
export const PACK_GAIT_STATES = Object.freeze(['bow', 'dagger'].flatMap((p) => ['Walk', 'Run']
  .flatMap((g) => ['', 'Back', 'Left', 'Right'].map((d) => `${p}Pack${g}${d}`))));
// a bow's or daggers' walk or run, theirs or the packs' (the bands switch between these)
const FAMILY_GAIT = /^(?:bow|dagger)(?:Pack)?(?:Run|Walk)(?:Back|Left|Right)?$/;
export const PACK_GAIT = Object.freeze({ hysteresis: 0.08, dwellSeconds: 0.25, measureSeconds: 0.12, maxMeasuredSpeed: 20 });
// Gaits whose stride carries on into the next one (it starts at the old one's phase).
const STRIDE_STATE = /^(?:run|walk|aimWalk|sprint|bowRun|bowWalk|daggerRun|daggerWalk|bowPackRun|bowPackWalk|daggerPackRun|daggerPackWalk|readyRun|readyWalk)/;
// The crossfade from one gait to another; into the opposite direction (W to S, A to D, and back) it is longer, so the
// legs turn round over it instead of swapping one stride for the other in a few frames.
export const GAIT_FADE = Object.freeze({ seconds: 0.16, reversalSeconds: 0.24 });
const GAIT_PARTS = /^(.*?(?:Run|Walk|run|walk))(Back|Left|Right)?$/;
const OPPOSITE = Object.freeze({ '': 'Back', Back: '', Left: 'Right', Right: 'Left' });
const gaitChangeFade = (from, to) => {
  const a = GAIT_PARTS.exec(from || ''), b = GAIT_PARTS.exec(to || '');
  return a && b && OPPOSITE[a[2] || ''] === (b[2] || '') ? GAIT_FADE.reversalSeconds : GAIT_FADE.seconds;
};
export const MONTAGE_BLEND = Object.freeze({
  inSeconds: 0.1, // locomotion -> a swing or shot (between hits of a chain: 0.06)
  outSeconds: 0.2, // a swing or shot -> locomotion
  legsSeconds: 0.14, // the legs taking over / handing back the stance when moving starts or stops
  bowCarrySeconds: 0.16, // the bow arm settling into / out of the running carry
  bowLowerSeconds: 0.22, // after the aim is let go, how long the draw waits for the shot
  fullDraw: 0.92, // this much of the draw counts as fully drawn (the shot looses from the hold)
});
const approach = (value, target, step) => (value < target ? Math.min(target, value + step) : Math.max(target, value - step));

const STATES = {
  IDLE: 'idle',
  AFK: 'afk',
  COMBAT_IDLE: 'combatIdle',
  RUN: 'run',
  SPRINT: 'sprint',
  WALK: 'walk',
  RUN_STOP: 'runStop',
  RUN_BACK: 'runBack',
  DRAW_ARROW: 'drawArrow',
  MELEE_ATTACK: 'meleeAttack',
  MELEE_COMBO_2: 'meleeCombo2',
  MELEE_COMBO_3: 'meleeCombo3',
  HEAVY_ATTACK: 'heavyAttack',
  HIT_REACT: 'hitReact',
  DODGE_RIGHT: 'dodgeRight',
  DODGE_LEFT: 'dodgeLeft',
  DODGE_FORWARD: 'dodgeForward',
  DODGE_BACKWARD: 'dodgeBackward',
  DIVE_FORWARD: 'diveForward',
  JUMP_START: 'jumpStart',
  JUMP_LOOP: 'jumpLoop',
  JUMP_LAND: 'jumpLand',
  ROLL: 'roll',
  AIM_WALK_RIGHT: 'aimWalkRight',
  AIM_WALK_LEFT: 'aimWalkLeft',
  AIM_WALK_FORWARD: 'aimWalkForward',
  AIM_WALK_BACKWARD: 'aimWalkBackward',
};

const LOOP_STATES = new Set([
  ...PACK_GAIT_STATES,
  STATES.IDLE, STATES.AFK, STATES.COMBAT_IDLE, STATES.WALK, STATES.RUN, STATES.SPRINT, STATES.RUN_BACK, STATES.JUMP_LOOP,
  STATES.AIM_WALK_RIGHT, STATES.AIM_WALK_LEFT, STATES.AIM_WALK_FORWARD, STATES.AIM_WALK_BACKWARD,
  'fallLoop', // regular falling still uses its existing pose
  'wingGlide','airWalkLoop', // real rig-local flight motions
  SWIM_STATES.idle, SWIM_STATES.forward, // deep water (player/playerSwimState.mjs)
  'glideHang', // hanging from the glider (player/playerGlide.mjs)
  ...WEAPON_IDLE_STATES, BOW_HOLD, ...BOW_LOCOMOTION_STATES, ...DAGGER_LOCOMOTION_STATES, ...READY_LOCOMOTION_STATES,
  ...UPLOADED_PLAYER_ACTIONS.filter(action => action.loop).map(action => action.key),
]);

const ONE_SHOT_DURATION = {
  [STATES.RUN_STOP]: 0.28,
  [STATES.DRAW_ARROW]: 0.32,
  [STATES.MELEE_ATTACK]: 0.36,
  [STATES.MELEE_COMBO_2]: 0.38,
  [STATES.MELEE_COMBO_3]: 0.40,
  [STATES.HEAVY_ATTACK]: 0.48,
  [STATES.HIT_REACT]: 0.24,
  [STATES.DODGE_RIGHT]: GAME3D_MOBILITY_SECONDS.dodgeRight,
  [STATES.DODGE_LEFT]: GAME3D_MOBILITY_SECONDS.dodgeLeft,
  [STATES.DODGE_FORWARD]: GAME3D_MOBILITY_SECONDS.dodgeForward,
  [STATES.DODGE_BACKWARD]: GAME3D_MOBILITY_SECONDS.dodgeBackward,
  [STATES.DIVE_FORWARD]: 0.68,
  [STATES.JUMP_START]: 0.24,
  [STATES.JUMP_LAND]: 0.22,
  [STATES.ROLL]: GAME3D_MOBILITY_SECONDS.roll,
  ...Object.fromEntries([...EIGHT_WAY_DODGE_MOVES,...SIDE_ROLL_VARIANTS,...Object.values(DODGE_VARIANT_MOVES)]
    .map(move=>[move.key,move.duration])),
};

const LEGACY_DODGE_STATE_BY_DIRECTION = {
  right: STATES.DODGE_RIGHT,
  left: STATES.DODGE_LEFT,
  forward: STATES.DODGE_FORWARD,
  backward: STATES.DODGE_BACKWARD,
};

export function createLunaDashboardPlayerController({
  mixer,oneShotRef,
  // Inject the world's existing character-scoped stamina ledger. The
  // animation controller never mutates stamina or a player save directly.
  getAirWalkStamina=()=>0,
  spendAirWalkBoost=()=>({ok:false,reason:'unavailable'}),
  spendAirWalkGlide=()=>({ok:false,reason:'unavailable'}),
  spendAirWalkRun=()=>({ok:false,reason:'unavailable'}),
  spendAirWalkFinisher=()=>({ok:false,reason:'unavailable'}),
}={}) {
  const actions = {};
  let currentState = null;
  let previousMoving = false;
  let lastMovement = { moving: false, running: false, direction: 'forward', aiming: false, strafe: false };
  let isBusy = false;
  // Only the ranged release/recoil montage may overlap real locomotion.
  let bowAttackAllowsMovement = false;
  let isAiming = false;
  let isBlocking = false;
  // family: the held weapon's mastery family (sword, dual_blades, bow); twoHand: the sword stance is held
  let equipment = { weaponType: 'unarmed', equipped: false, family: null, twoHand: false };
  let pendingEquipmentTransition = null;
  let idleVariantIndex = 0;
  let externallyAirborne = false;
  let blendTransition = null;
  const poseSnapshots = new Set();
  const releasePoseSnapshot = action => {
    if (!poseSnapshots.delete(action)) return;
    action.stop(); mixer.uncacheClip(action.getClip());
  };
  const releasePoseSnapshots = () => { for (const action of poseSnapshots) releasePoseSnapshot(action); };
  let finishedCombo = null;
  let kickContact = null, kickContactReady = false;
  const sampleKickContact = () => {
    if (!kickContact) return;
    const {action,at}=kickContact;
    if(action.time>=at){kickContactReady=true;kickContact=null;}
  };
  let isDead = false;
  let isMounted = false;
  // Deep water (setSwimming from GameWorld3D, player/playerSwimState.mjs): the swim loops replace the walk and idle,
  // and jumps, dodges, rolls, strikes and hit reactions are refused until the hero stands again.
  let isSwimming = false;
  // In the air on the world's say (setGliding from GameWorld3D, player/playerGlide.mjs): hanging from the glider, or
  // falling off a ledge / out of a glide. The world owns the height then; jumps, dodges, strikes are refused.
  let isGliding = false, isFalling = false;
  let idleStartedAt = null;
  let busyResetAt = 0;
  let specialMoveVelocity = null;
  let specialMoveTimer = 0;
  // Authored dodges (dodgeMoves.js) cover the dash distance along their own
  // travel curve: airborne / rolling only, never sliding through a crouch.
  let travelMove = null;
  let lastAttackAt = -Infinity;
  let jumpOffset=0;
  let jumpVelocity=0;
  let jumpPhase=null;
  let doubleJumpUsed=false;
  let jumpPhaseSeconds=0;
  let airWalk=createAirWalkState();
  let airDashDirection=null;
  let lastAirWorldY=null;
  let lastAirGroundY=null;
  const cancelAirWalk=()=>{
    if(isAirWalkInFlight(airWalk)) airWalk=releaseAirWalkGlide(airWalk);
    airDashDirection=null;
    return airWalk.mode;
  };
  const resetAirWalk=()=>{
    airWalk=createAirWalkState();lastAirWorldY=null;lastAirGroundY=null;
    airDashDirection=null;
  };
  // The jump (owner 2026-11-29, player/jumpHover.mjs): about 4 times the height it had (0.81 m -> 3.24 m) at the same
  // gravity, so it takes off at twice the speed (10.8 m/s) and stays up twice as long (1.2 s on flat ground).
  const GRAVITY=JUMP.gravity;
  const JUMP_SPEED=jumpTakeoffSpeed();
  let jumpTakeoffY=null; // the ground the jump left (the world's reach rule measures from it)
  let jumpLandedAt=-Infinity; // when the jump last landed (the world's landing report then is about that landing)
  // The jump carries the body the way the keys send it (owner 2026-12-05, player/jumpHover.mjs JUMP_TRAVEL): GameWorld3D
  // hands over the keys' ground velocity every frame (setJumpTravelWish); a plain jump leaves with it and steers by it.
  let jumpTravel=null; // {x,z} m/s while a plain jump carries the body; null: the jump moves only up and down
  let jumpTravelWish={x:0,z:0}; // this frame's keys as a ground velocity (m/s, world x/z)
  let jumpTravelPaused=false; // something else moves the body this frame (the world's blink, a dash, a lock)
  // The hover (player/jumpHover.mjs): GameWorld3D runs one for the jump and for a fall from a ledge (setHover); while it
  // holds, the weapon's own upper body plays over the hover's legs.
  let hover=null;
  let wasHovering=false;
  // the legs laid in the air under the upper body (airLegs): the hover's, the airborne loop's and the fall's
  const airLegsPose={hoverLoop:{weight:0,time:0},[STATES.JUMP_LOOP]:{weight:0,time:0},fallLoop:{weight:0,time:0}};
  // The jump's own air: a jump or one of the bow's hops (not the Halo flight, which owns its height and its rules).
  const jumpAir=()=>(jumpPhase==='takeoff'||jumpPhase==='airborne')&&!externallyAirborne;
  // the jump's own whole-body poses (a hop may take over from them)
  const JUMP_POSES=new Set([STATES.JUMP_START,STATES.JUMP_LOOP,'fallLoop',STATES.JUMP_LAND]);
  // ...and the Halo air jump's take-off: the poses a jump keeps the body busy with. They are no strike, so that busy
  // does not refuse a dodge (requestBlink).
  const JUMP_BUSY_POSES=new Set([...JUMP_POSES,'airJump','doubleJump']);
  let blinkBusyUntil=-Infinity; // a blink's own busy lasts until then (it is not the jump's: no second blink inside one)
  const extraClips = {}; // weapon combo clips: kept across bindClips
  let comboChain = { kind: null, index: -1, until: -Infinity };
  let activeCombo = null; // { state, kind, index, sweepSent, hitSent, serial }
  let queuedCombo = null; // { kind, config, at, from, serial }
  let combatJumpRequest = null, airChainCarry = null, combatJumpAscent = false, autoJumpAttemptSerial = null;
  let canCombatJump = () => true, onCombatJump = () => true;
  // Every accepted swing (started now or buffered) gets a number; its cues carry it, so the world can land
  // each click's strike on that swing's own contact frame (and drop it if the swing never happens).
  let swingSerial = 0;
  let lastSwingSerial = 0;
  // Montages over locomotion: the legs follow the gait under a swing or a shot while the player moves.
  const underlay = createLocomotionUnderlay(mixer.getRoot?.(), findComboBones(mixer.getRoot?.()));
  let legsBlend = 0; // 0 standing still .. 1 moving
  let gait = null; // the walk / run / sprint the legs follow while moving
  let lastMontageClip = null; // the latest swing / shot / draw clip played
  let bowCarry = 0; // 0..1: the bow arm carried low and out while running
  let bowDrawn = false; // the draw reached full draw since the aim began (or since the last shot)
  let bowLowerAt = null; // the aim was let go while drawn: the draw waits until then for the shot
  let pendingShots = 0; // further arrows waiting behind the queued shot: each plays its own shot
  // Hold to charge (owner 2026-11-19, combat/HoldChargeRules.mjs): a basic swing whose button is still down at its
  // wind-up waits there; held past HOLD_CHARGE.engageMs it turns into its family's charge move, whose wind-up plays
  // in slow motion until the button is let go, then the strike plays faster. Presentation only: the world decides
  // the damage from getSwingCharge(serial) when the swing lands.
  let hold = null; // { serial, pressedAt, releasedAt, engaged } of the swing on screen
  let bowDrawStartedAt = null; // when the bow's draw on screen started (its slow, charging draw)
  const swingCharges = new Map(); // serial -> { heldMs, engaged }: how each held swing ended (the latest few)
  const noteSwingCharge = (serial, heldMs, engaged) => {
    swingCharges.set(serial, { heldMs, engaged });
    while (swingCharges.size > 8) swingCharges.delete(swingCharges.keys().next().value);
  };

  const ATTACK_STATES = new Set([
    STATES.DRAW_ARROW, STATES.MELEE_ATTACK, STATES.MELEE_COMBO_2,
    STATES.MELEE_COMBO_3, STATES.HEAVY_ATTACK,
    'kick', 'punch', 'aimRecoil', ...WEAPON_COMBO_STATE_SET,
  ]);
  const now = () => performance.now() / 1000;
  const hasAction = (state) => !!actions[resolvePlayerAnimationKey(state)];
  const isIdleVariant = state => PLAYER_IDLE_VARIANTS.includes(state);
  const isDeathState = state => PLAYER_DEATH_ACTIONS.includes(state);
  const durationFor = (state, speed = 1) => Math.max(0.01, (actions[state]?.getClip().duration || ONE_SHOT_DURATION[state] || 0.3) / speed);
  const advanceBlend = (sampleTime = mixer.time) => {
    if (!blendTransition) return;
    const { target, weights, startedAt, duration, ease } = blendTransition;
    const amount = duration > 0 ? THREE.MathUtils.clamp((sampleTime - startedAt) / duration, 0, 1) : 1;
    // (a switched-in chain swing eases in and out of its blend: weapons/weaponChainCombo.mjs; every other blend is linear)
    const share = ease ? easeBlend(amount) : amount;
    for (const [action, weight] of weights) action.setEffectiveWeight(action === target
      ? weight + (1 - weight) * share : weight * (1 - share));
    if (amount === 1) {
      for (const action of weights.keys()) if (action !== target) {
        if (poseSnapshots.has(action)) releasePoseSnapshot(action); else action.stop();
      }
      blendTransition = null;
    }
  };

  // ---- weapon combos ----
  const comboAction = () => (activeCombo && currentState === activeCombo.state ? actions[activeCombo.state] || null : null);
  const comboCancelAt = (state) => {
    const clip = actions[state]?.getClip();
    return clip ? clip.userData?.cancel ?? clip.duration : 0;
  };
  // A bow shot in the air (BOW_AERIAL_RELEASE_IN_AIR): the jump's own air (a jump or a bow hop), the hover, a ledge fall,
  // or a lift the world owns (a tornado, a boss's fall); not the Halo flight, whose poses are its own.
  const shotInAir = () => !isAirWalkInFlight(airWalk) && (jumpAir() || !!hover?.isHovering() || isFalling || externallyAirborne);
  const startWeaponCombo = (kind, config, at, serial = ++swingSerial) => {
    // a bow shot in the air plays the aerial release: the held draw's release becomes it, a quick shot carries on into it
    // at its own release frame (continueWeaponCombo)
    const airShot = BOW_AERIAL_RELEASE_IN_AIR && BOW_SHOT_KINDS.has(kind) && hasAction(BOW_AIR_SHOT) && shotInAir();
    if (airShot && kind === 'bowRelease') kind = BOW_AIR_SHOT;
    const airQuick = airShot && kind === 'bowQuick';
    const states = WEAPON_COMBO_STATES[kind];
    const hitIndex = config.hitIndex;
    const explicit = hitIndex !== undefined && hitIndex !== null && Number.isFinite(Number(hitIndex));
    // a press with another weapon while the chain is open continues the count on this weapon's chain
    // (weapons/weaponSwitchCombo.mjs: daggers 1, 2, then the bow's step 3; weapons/weaponChainCombo.mjs: the sword too)
    const jumpIndex = !config.combo && !config.heavy && !explicit && jumpAir() ? aerialCarryIndex(airChainCarry, kind, at, states.length) : null;
    const jumpStep = jumpIndex === null ? null : airChainCarry.step;
    const carried = config.heavy ? null : chainCarry(comboChain, kind, at);
    const continues = comboChain.kind === kind && at <= comboChain.until;
    const index = config.heavy ? states.length - 1
      : explicit ? Math.abs(Math.trunc(Number(hitIndex))) % states.length
        : jumpIndex !== null ? jumpIndex
        : carried !== null ? carried % states.length
          : continues ? (comboChain.index + 1) % states.length : 0;
    // the steps played in this combo so far, across switches (a heavy strike starts none)
    const step = jumpStep !== null ? jumpStep + 1 : carried !== null ? carried + 1 : continues ? (comboChain.step || 0) + 1 : 1;
    const state = states[index];
    // a retargeted pack's segment (weapons/unrealComboSegments.mjs) carries its own time scale, on top of the attack speed
    const segment = actions[state]?.getClip().userData || {};
    const speed = Math.max(0.7, Math.min(2.2, Number(config.speed) || 1)) * (Number(segment.speedScale) || 1);
    queuedCombo = null;
    // ...and, played in the jump's air, a hang: its start sets the vertical speed to a small upward pop (a rise or a fall
    // under way stops there), and gravity is lighter while it plays (airComboGravityScale), so a chain of air steps holds
    // the hero up about where it began
    // On the first linked rising attack, keep the real jump's upward momentum.
    // Normal gravity remains in force until its apex; subsequent hangs keep Claude's timings.
    if (segment.airHang && jumpAir() && !(combatJumpAscent && jumpVelocity > 0)) jumpVelocity = Number(segment.airHang.pop) || 0;
    // ...and a slam dives: its start sends the hero down fast, so the ground comes about with its strike
    if (segment.airSlam && jumpAir()) { combatJumpAscent=false; jumpVelocity = -Math.abs(Number(segment.airSlam.speed) || 0); }
    // a montage: a chain's next hit cuts in quickly, the first one blends in from the walk / idle
    // ...and a chain swing that cuts in over another weapon's chain swing (a switch mid-combo) blends in over its own
    // wind-up, eased (weapons/weaponChainCombo.mjs switchInBlend: how long)
    const switchIn = comboAction() ? switchInBlend({ from: activeCombo.kind, to: kind, hit: segment.hit, startAt: config.startAt, speed }) : null;
    const branch = !!activeCombo && activeCombo.kind !== kind;
    // Keep approved cross-weapon and spirit/phantom choreography. The new pack
    // branches use an eased, contact-aware blend rather than a fixed hard cut.
    const preserveChoreography = config.forceBowSpirit || /^daggerPhantom|^bowHop/.test(kind) || BOW_SHOT_KINDS.has(kind) || kind===BOW_AIR_SHOT;
    const fade = switchIn ? switchIn.seconds : preserveChoreography
      ? (UPPER_BODY_STATES.has(currentState) ? 0.06 : MONTAGE_BLEND.inSeconds)
      : combatBlendSeconds({hit:segment.hit,startAt:config.startAt,speed,airborne:!!segment.airborne,branch});
    if (!playState(state, { force: true, fade, ease: !!switchIn?.ease || !preserveChoreography, timeScale: speed, startAt: config.startAt })) return false;
    if (jumpIndex !== null) airChainCarry = null;
    const duration = Math.max(0.01, durationFor(state, speed) - (actions[state]?.time || 0) / speed);
    isBusy = true;
    lastAttackAt = at;
    busyResetAt = at + duration;
    if (oneShotRef) oneShotRef.current = true;
    comboChain = { kind, index, step, until: at + duration + WEAPON_COMBO_CHAIN_GRACE_SECONDS };
    // a bow hop looses nothing (no contact, no 'hit' cue): it carries on into its shot in the air at config.releaseAt
    // (clip seconds, no later than the hop's own cancel point; continueWeaponCombo)
    const hop = BOW_HOP_STATE_SET.has(state);
    const cancel = comboCancelAt(state);
    const releaseAt = typeof config.releaseAt === 'number' && config.releaseAt >= 0 ? Math.min(cancel, config.releaseAt) : cancel;
    // a quick shot in the air: no cue of its own; it carries on into the aerial release at its own release frame (air:
    // unless the hero has landed by then)
    const quickHit = actions[state]?.getClip().userData?.hit;
    activeCombo = { state, kind, index, sweepSent: false, hitSent: false, serial, speed, noContact: hop || airQuick,
      then: hop ? { kind: BOW_AIR_SHOT, at: releaseAt }
        : airQuick ? { kind: BOW_AIR_SHOT, at: Number.isFinite(quickHit) ? quickHit : cancel, air: true } : null };
    lastSwingSerial = serial;
    // An authored clip can begin partway through its draw. Only integrate
    // root travel after that start, not the skipped prefix as one large step.
    rootMotionMark = segment.rootMotion ? {serial,state,t:actions[state].time} : null;
    // a press still held: the swing may become a charge (only basic swings with a charge move of their own)
    hold = config.hold && hasAction(CHARGE_STATE_FOR_KIND[kind]) && Number.isFinite(actions[state].getClip().userData?.windUp)
      ? { serial, pressedAt: Number.isFinite(config.pressedAt) ? config.pressedAt : at,
        releasedAt: Number.isFinite(config.releasedAt) ? config.releasedAt : null, engaged: false }
      : null;
    if (hold && hold.releasedAt !== null) { noteSwingCharge(serial, (hold.releasedAt - hold.pressedAt) * 1000, false); hold = null; }
    return true;
  };
  // Once a frame, before the queue: a bow hop (or a quick shot in the air) that has reached its release point carries on
  // into the aerial release, as the same swing (its number: the arrow waiting for that press leaves on the shot's
  // release frame). A press made meanwhile then waits behind the shot. True when it carried on.
  const continueWeaponCombo = () => {
    const swing = comboAction();
    const then = activeCombo?.then;
    if (!swing || !then || swing.time < then.at) return false;
    // landed before a quick shot's release: it looses on its own frame, as on the ground
    if (then.air && !shotInAir()) { activeCombo.then = null; activeCombo.noContact = false; return false; }
    const { serial, speed } = activeCombo;
    activeCombo.then = null;
    const waiting = queuedCombo;
    const latest = lastSwingSerial;
    if (!startWeaponCombo(then.kind, { speed }, now(), serial)) return false;
    lastSwingSerial = latest; // not a new press
    if (waiting) {
      const at=now(), action=comboAction();
      queuedCombo = { ...waiting, at, from: currentState,
        until:bufferedFollowupDeadline(at,comboCancelAt(currentState),action?.time,action?.getEffectiveTimeScale?.()) };
    }
    return true;
  };
  // The held swing turns into its family's charge move, from where that move's slow wind-up starts.
  const engageCharge = () => {
    const chargeState = CHARGE_STATE_FOR_KIND[activeCombo.kind];
    const from = actions[chargeState]?.getClip().userData?.chargeFrom ?? 0;
    const { kind, index, serial, speed } = activeCombo;
    if (!playState(chargeState, { force: true, fade: 0.12, timeScale: speed, startAt: from })) { hold = null; return; }
    activeCombo = { state: chargeState, kind, index, sweepSent: false, hitSent: false, serial, speed };
    hold.engaged = true;
    busyResetAt = 0; // a charge lasts as long as it is held: it ends with its clip
    comboChain = { kind: null, index: -1, until: -Infinity }; // a charged strike ends the chain
  };
  // Once a frame, before the mixer: the held swing's speed (see `hold`).
  // delta: the frame the mixer is about to play. While the button is down no frame, however long (the game's delta is
  // not clamped: a first swing that loads its effects can take a second), carries the swing past its wind-up or the
  // coil past its peak.
  const updateHoldCharge = (delta = 0) => {
    const swing = comboAction();
    if (!hold) return;
    if (!swing || activeCombo.serial !== hold.serial) { hold = null; return; } // cut short (dodge, hit, death)
    const userData = swing.getClip().userData || {};
    const speed = activeCombo.speed || 1;
    const held = hold.releasedAt === null;
    const heldMs = ((held ? now() : hold.releasedAt) - hold.pressedAt) * 1000;
    const t = swing.time;
    const hit = Number.isFinite(userData.hit) ? userData.hit : swing.getClip().duration;
    const upTo = (stop, scale) => (held && delta > 0 ? Math.min(scale, Math.max(0, stop - t) / (delta * speed)) : scale);
    if (!hold.engaged) {
      if (held && heldMs >= HOLD_CHARGE.engageMs && t < hit) { // the charge, coiling from this very frame
        engageCharge();
        if (hold?.engaged) updateHoldCharge(delta);
        return;
      }
      // still deciding: the swing waits at its wind-up while the button is down; a click plays straight through
      const waiting = held && t >= userData.windUp - 1e-4;
      swing.setEffectiveTimeScale(waiting ? 0 : speed * upTo(userData.windUp, 1));
      busyResetAt = waiting ? 0 : busyResetAt || now() + Math.max(0.01, swing.getClip().duration - t) / speed;
      if (!held) hold = null;
      return;
    }
    const from = userData.chargeFrom ?? 0;
    const peak = Number.isFinite(userData.charge) ? userData.charge : hit;
    let scale = 1;
    if (held) scale = upTo(peak, t < from ? 1 : t < peak - 1e-4 ? chargeWindUpSpeed(peak - t, heldMs) : 0); // coil slowly, then hold it
    else if (t < hit) scale = HOLD_CHARGE.releaseSpeed; // let go: the strike, faster
    swing.setEffectiveTimeScale(speed * scale);
    if (!held && t >= hit) hold = null; // landed: the recovery plays at its own speed
  };
  // The attack button let go: ends the hold on the swing on screen (or on the press still waiting to swing).
  const releaseCharge = () => {
    const at = now();
    if (queuedCombo?.config?.hold && !Number.isFinite(queuedCombo.config.releasedAt)) queuedCombo.config.releasedAt = at;
    if (!hold || hold.releasedAt !== null) return null;
    hold.releasedAt = at;
    const heldMs = (at - hold.pressedAt) * 1000;
    noteSwingCharge(hold.serial, heldMs, hold.engaged);
    return { serial: hold.serial, heldMs, engaged: hold.engaged };
  };
  // A run stop is only the legs settling: whatever the player asks for next takes over from it at once.
  const inRunStop = () => currentState === STATES.RUN_STOP || currentState === BOW_RUN_STOP;
  const yieldRunStop = () => {
    if (!isBusy || !inRunStop()) return;
    isBusy = false; busyResetAt = 0;
    if (oneShotRef) oneShotRef.current = false;
  };
  // null: no combo clips for this kind (the caller falls back to the regular attack montage)
  const requestWeaponCombo = (kind, config) => {
    const states = WEAPON_COMBO_STATES[kind];
    if (!states || !states.every(hasAction)) return null;
    if (isDead || isMounted || isSwimming || isGliding) return false;
    const at = now();
    yieldRunStop();
    if (isBusy) {
      const swing = comboAction();
      // Buffer the press during takeoff; it must not fire at ground height or wait for the full jump clip.
      if (!swing && jumpPhase === 'takeoff' && !externallyAirborne && JUMP_BUSY_POSES.has(currentState)
        && (PACK_AIR_KINDS.has(kind) || BOW_SHOT_KINDS.has(kind) || kind === BOW_AIR_SHOT) && !config.combo) {
        queuedCombo = { kind, config: {...config}, at, from: currentState, serial: ++swingSerial, jumpFollowup:true };
        lastSwingSerial = queuedCombo.serial;
        return true;
      }
      if (swing && swing.time < comboCancelAt(currentState)) {
        if (BOW_SHOT_KINDS.has(kind) && queuedCombo && BOW_SHOT_KINDS.has(queuedCombo.kind)) {
          // every arrow of a multi-shot plays its own shot: this one follows the shot already waiting
          pendingShots += 1;
          lastSwingSerial = ++swingSerial;
          return true;
        }
        queuedCombo = { kind, config: { ...config }, at, from: currentState, serial: ++swingSerial,
          until:bufferedFollowupDeadline(at,comboCancelAt(currentState),swing.time,swing.getEffectiveTimeScale?.()) };
        lastSwingSerial = queuedCombo.serial;
        return true;
      }
      if (!swing && currentState !== STATES.RUN_STOP && !(config.combo && ATTACK_STATES.has(currentState))
        && !bowShotOverJump(kind)) return false;
    }
    return startWeaponCombo(kind, config, at);
  };
  // A bow shot in the jump's own air takes over from its airborne pose and plays the aerial release (owner 2026-11-29,
  // "Yes, all air shots"), as a bow hop does (launchBowHop); before, the controller refused it and the arrow flew with no
  // shot. Not in the take-off, whose end plays the airborne loop over whatever is on.
  // (the retargeted packs' air chains take over the same way: weapons/unrealComboSegments.mjs)
  const bowShotOverJump = (kind) => ((BOW_AERIAL_RELEASE_IN_AIR && BOW_SHOT_KINDS.has(kind) && hasAction(BOW_AIR_SHOT)) || PACK_AIR_KINDS.has(kind))
    && jumpPhase === 'airborne' && !externallyAirborne && (currentState === STATES.JUMP_LOOP || currentState === 'fallLoop');
  // Starts a buffered press once the current swing reaches its cancel point (or ends).
  const pumpWeaponCombo = () => {
    if (!queuedCombo) return false;
    const at = now();
    if (combatJumpRequest && at <= combatJumpRequest.until && comboAction()?.time >= 0 && activeCombo?.serial === combatJumpRequest.serial) return false;
    if (queuedCombo.jumpFollowup && (!jumpAir() || at - queuedCombo.at > WEAPON_COMBO_BUFFER_SECONDS)) { queuedCombo=null; return false; }
    if (queuedCombo.jumpFollowup && currentState === queuedCombo.from && jumpOffset < COMBAT_JUMP.minAirHeight) return false;
    if (isDead || isMounted || isSwimming || isGliding || at > (queuedCombo.until ?? queuedCombo.at+WEAPON_COMBO_BUFFER_SECONDS) || currentState !== queuedCombo.from) {
      queuedCombo = null; // expired, or a dodge / hit / jump took over
      pendingShots = 0;
      return false;
    }
    if (!queuedCombo.jumpFollowup && isBusy && (actions[currentState]?.time ?? 0) < comboCancelAt(currentState)) return false;
    const { kind, config, serial, jumpFollowup } = queuedCombo;
    if (jumpFollowup) { combatJumpAscent=jumpVelocity>0; jumpPhase = 'airborne'; jumpPhaseSeconds = 0; }
    const started = startWeaponCombo(kind, config, at, serial);
    if (started && pendingShots > 0 && BOW_SHOT_KINDS.has(kind)) {
      pendingShots -= 1; // the next waiting arrow: a quick shot from the nock once this one has loosed
      queuedCombo = { kind: 'bowQuick', config: { ...config, startAt: undefined }, at, from: currentState, serial: ++swingSerial };
    }
    return started;
  };
  // Combo clips are baked per held weapon (weapons/weaponComboBinder.js) and survive bindClips. Returns false,
  // changing nothing, while a combo swing is still playing or fading out; the caller retries later.
  const setWeaponComboClips = (clipsByKey = {}) => {
    const entries = Object.entries(clipsByKey).filter(([key, clip]) => (WEAPON_COMBO_STATE_SET.has(key) || WEAPON_IDLE_STATE_SET.has(key)
      || BOW_POSE_STATES.includes(key)) && clip);
    if ([...WEAPON_COMBO_STATE_SET].some((key) => actions[key]?.isScheduled() && actions[key].getEffectiveWeight() > 0)) return false;
    let replayIdle = false;
    for (const [key, clip] of entries) {
      const old = actions[key];
      if (old?.getClip() === clip) continue;
      if (old && key === currentState) replayIdle = true; // the stance on screen is being replaced
      if (old) { old.stop(); mixer.uncacheClip(old.getClip()); }
      extraClips[key] = clip;
      const action = mixer.clipAction(clip);
      action.enabled = true;
      action.setEffectiveWeight(1);
      actions[key] = action;
    }
    if (replayIdle) { const state = currentState; currentState = null; releasePoseSnapshots();finishedCombo=null; blendTransition = null; playState(state, { force: true, fade: 0 }); }
    return true;
  };
  const getComboState = () => {
    const action = comboAction();
    if (!action) return null;
    const { hit = 0, cancel = action.getClip().duration, sweep = null } = action.getClip().userData || {};
    return { state: activeCombo.state, kind: activeCombo.kind, index: activeCombo.index, time: action.time,
      duration: action.getClip().duration, hit, cancel, sweep, queued: !!queuedCombo,
      // the press waiting behind it (a switch mid-combo queues the other weapon's step: weapons/weaponSwitchCombo.mjs)
      queuedKind: queuedCombo?.kind ?? null };
  };
  // A combo clip's own timing at speed 1 (clip seconds), or null when this body has no such clip.
  const getWeaponComboTiming = (kind, index = 0) => {
    const states = WEAPON_COMBO_STATES[kind];
    const state = states?.[Math.abs(Math.trunc(Number(index) || 0)) % (states?.length || 1)];
    const clip = state ? actions[state]?.getClip() : null;
    if (!clip) return null;
    const { hit = 0, cancel = clip.duration } = clip.userData || {};
    return { state, duration: clip.duration, hit, cancel };
  };
  // Ends the swing on screen, its recovery and any press waiting behind it, and hands back to the locomotion
  // (combat/phantomBlade: the phantom's passage begins, or a dodge cancels the attack). A swing cut before its contact
  // frame never sends its 'hit' cue, so it lands nothing; one past it has already landed. Returns null when no swing
  // was playing or waiting, else { serial, kind, hitSent }.
  const interruptWeaponCombo = () => {
    const swing = comboAction();
    if (!swing && !queuedCombo) return null;
    const cut = swing ? { serial: activeCombo.serial, kind: activeCombo.kind, hitSent: activeCombo.hitSent }
      : { serial: queuedCombo.serial, kind: queuedCombo.kind, hitSent: false };
    hold = null; activeCombo = null; queuedCombo = null; pendingShots = 0;
    combatJumpRequest = null; airChainCarry = null; combatJumpAscent=false;
    comboChain = { kind: null, index: -1, until: -Infinity };
    if (isBusy && ATTACK_STATES.has(currentState)) { isBusy = false; busyResetAt = 0; if (oneShotRef) oneShotRef.current = false; }
    if (!isBusy) handleMovement(lastMovement);
    return cut;
  };
  // A dodge may first end a Phantom Blade attack (combat/phantomBlade/phantomBladeRuntime.mjs cancelForDodge): the world
  // sets this, and every dodge request asks it before the busy check. It returns true when it ended an attack, and
  // does nothing when none is under way.
  let worldDodgeCancel = null;
  // What every dodge request asks before its busy check.
  // - First the world's hook: the Phantom Blade's and the bow combo's own attacks end at any stage.
  // - Then any other shot or swing is cut from its cancel point on (owner 2026-11-29: "Let a dodge cut an attack from its
  //   cancel point on the ground too"; in the jump's air since the air dodge). That is the point where a step may
  //   already cut it (handleMovement): its hit has landed or its arrow has left, and only the recovery is lost. Until
  //   2026-12-07 a strike was not cut before its cancel point (see below: now it is, at any moment).
  // Returns true when the world's hook ended an attack.
  // Owner 2026-12-07 ("if you're doing a combo and you want to dodge, you should be able to dodge out that combo"):
  // a dodge cuts a shot or a swing at any moment (player/dodgeMontage.mjs DODGE_MONTAGE.cutsSwingAnyTime); one cut
  // before its hit lands nothing, a hit already landed stays.
  let dodgeCutRecovery = false; // the last dodge request cut a swing's recovery (the blink then leaves its pose)
  const dodgeCancel = () => {
    const ended = worldDodgeCancel ? !!worldDodgeCancel() : false;
    const swing = comboAction();
    if (isBusy && swing && (DODGE_MONTAGE.cutsSwingAnyTime || swing.time >= comboCancelAt(currentState))) {
      hold = null; activeCombo = null; queuedCombo = null; pendingShots = 0; isBusy = false; busyResetAt = 0;
      dodgeCutRecovery = true;
    }
    return ended;
  };
  // Presentation cues of the swing in progress, each once: 'sweep' when the blade starts its cutting arc
  // (seconds = how long it lasts at the current speed) and 'hit' at the strike / arrow release.
  const pollComboEvents = () => {
    // a hop or a quick shot in the air past its release point carries on here too, after the mixer, so the aerial
    // release's cue goes out in this very frame: one long frame can carry a clip past its release and its busy time at once
    continueWeaponCombo();
    const action = comboAction();
    if (!action) return [];
    const events = [];
    const { hit = 0, sweep = null } = action.getClip().userData || {};
    const speed = action.getEffectiveTimeScale() || 1;
    const t = action.time;
    const base = { kind: activeCombo.kind, index: activeCombo.index, state: activeCombo.state, serial: activeCombo.serial };
    if (sweep && !activeCombo.sweepSent && t >= sweep[0]) {
      activeCombo.sweepSent = true;
      events.push({ type: 'sweep', ...base, seconds: Math.max(0.05, (sweep[1] - Math.max(t, sweep[0])) / speed) });
    }
    if (!activeCombo.hitSent && !activeCombo.noContact && t >= hit) {
      activeCombo.hitSent = true;
      events.push({ type: 'hit', ...base });
    }
    return events;
  };

  const playState = (state, options = {}) => {
    state = resolvePlayerAnimationKey(state);
    if ((isDead && !isDeathState(state)) || isMounted || !hasAction(state)) return false;
    if (!options.force && currentState === state) return true;
    // A replacement montage cancels an unlanded standalone kick, never its delivered contact.
    kickContact=null;
    const nextAction = actions[state];
    const previousAction = currentState ? actions[currentState] : null;
    advanceBlend();
    // anything but the draw itself ends a held draw (a shot, a dodge, a hit): the next aim draws again
    if (state !== BOW_DRAW && state !== BOW_HOLD) bowDrawn = false;
    // a draw or quick shot right after a shot starts from the nock: the bow stays up between shots
    let startAt = Number.isFinite(options.startAt) ? options.startAt : null;
    if (startAt === null && (state === BOW_DRAW || state === 'bowQuick') && BOW_SHOT_STATES.has(currentState)) {
      const nock = nextAction.getClip().userData?.nock;
      if (Number.isFinite(nock)) startAt = nock;
    }
    if (UPPER_BODY_STATES.has(state)) lastMontageClip = nextAction.getClip();
    if (state === BOW_DRAW) bowDrawStartedAt = now(); // the bow's charge starts with the draw
    if (![STATES.IDLE, STATES.AFK, 'idleArmed', ...WEAPON_IDLE_STATES, ...PLAYER_IDLE_VARIANTS].includes(state)) idleStartedAt = null;
    // Two semantic states can share a fallback clip. Changing the state must
    // not rewind that action or crossfade it against itself.
    if (previousAction === nextAction && !options.force) {
      currentState = state;
      return true;
    }
    // Keep every contributing pose in the same normalized transition. A→B→C
    // or A→B→A must never leave residual weight to the original bind/T-pose.
    const weights = new Map();
    let totalWeight = 0;
    for (const action of new Set([...Object.values(actions),...poseSnapshots])) {
      if (!action.isScheduled()) continue;
      const weight = action.getEffectiveWeight();
      if (weight > 0) { weights.set(action, weight); totalWeight += weight; }
    }
    for (const [action, weight] of weights) {
      action.enabled = true;
      action.stopFading().setEffectiveWeight(weight / totalWeight);
      weights.set(action, weight / totalWeight);
    }
    // Replaying a contributing clip rewinds it immediately. Freeze its old
    // sampled pose in an independent action, then blend from that pose to the
    // new action. No change to the incoming clip's clock, contact or root.
    if (options.force && (options.fade ?? .16)>0 && (weights.get(nextAction)||0)>1e-4 &&
        (ATTACK_STATES.has(state)||ATTACK_STATES.has(currentState))){
      const weight=weights.get(nextAction);
      const snapshot=mixer.clipAction(nextAction.getClip().clone());
      snapshot.reset().play();snapshot.time=nextAction.time;
      snapshot.setEffectiveTimeScale(0);snapshot.setEffectiveWeight(weight);
      poseSnapshots.add(snapshot);weights.set(snapshot,weight);weights.set(nextAction,0);
    }
    if (!weights.has(nextAction)) weights.set(nextAction, totalWeight > 0 ? 0 : 1);
    nextAction.enabled = true;
    nextAction.stopFading().setEffectiveWeight(weights.get(nextAction));
    nextAction.setEffectiveTimeScale(options.timeScale || 1);
    if (LOOP_STATES.has(state)) {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.clampWhenFinished = false;
    } else {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = state !== STATES.DRAW_ARROW;
    }
    const phase = previousAction && LOOP_STATES.has(currentState) && LOOP_STATES.has(state)
      && STRIDE_STATE.test(currentState) && STRIDE_STATE.test(state)
      ? previousAction.time / Math.max(0.001, previousAction.getClip().duration) : null;
    nextAction.reset().play();
    nextAction.setEffectiveWeight(weights.get(nextAction));
    if (phase !== null && !options.resetPhase) nextAction.time = phase * nextAction.getClip().duration;
    // the walk / run taking over from a montage continues the stride the legs kept under it
    if (Number.isFinite(options.phase)) nextAction.time = (((options.phase % 1) + 1) % 1) * nextAction.getClip().duration;
    if (startAt !== null) nextAction.time = Math.min(Math.max(0, startAt), nextAction.getClip().duration);
    blendTransition = { target: nextAction, weights, startedAt: mixer.time, duration: options.fade ?? 0.16, ease: !!options.ease };
    advanceBlend();
    currentState = state;
    return true;
  };

  const combatMovementState = (direction) => {
    if (direction === 'backward' && hasAction(STATES.AIM_WALK_BACKWARD)) return STATES.AIM_WALK_BACKWARD;
    if (direction === 'left' && hasAction(STATES.AIM_WALK_LEFT)) return STATES.AIM_WALK_LEFT;
    if (direction === 'right' && hasAction(STATES.AIM_WALK_RIGHT)) return STATES.AIM_WALK_RIGHT;
    if (hasAction(STATES.AIM_WALK_FORWARD)) return STATES.AIM_WALK_FORWARD;
    return direction === 'backward' && hasAction(STATES.RUN_BACK) ? STATES.RUN_BACK : STATES.RUN;
  };

  // Standing still with a weapon drawn: the owner's uploaded bow idle when it is loaded, otherwise the
  // baked stance of the weapon family (and the two-hand sword stance while it is held); empty hands: idle.
  const standingIdle = () => {
    if (!equipment.equipped) return STATES.IDLE;
    const familyIdle = FAMILY_LOCOMOTION[equipment.family] ? `${FAMILY_LOCOMOTION[equipment.family]}Idle` : null;
    if (familyIdle && hasAction(familyIdle)) return familyIdle;
    if (equipment.weaponType === 'bow' && hasAction('idleArmed')) return 'idleArmed';
    const stance = weaponIdleState(equipment.family, { twoHand: equipment.twoHand });
    return stance && hasAction(stance) ? stance : STATES.IDLE;
  };
  // The walk / run / sprint for this movement (also what the legs keep under a montage).
  // Owner 2026-11-28: ordinary movement must not play the former Ctrl sprint take.
  // Choose each weapon family's gait from run intent, not the ground speed. Cadence sync still applies.
  let groundSpeed = 0;
  // The hybrid gaits' band by the measured speed (PACK_GAIT_STATES above): world m/s, the body's world scale for the
  // clips' own units, each family's band and when it last changed.
  const measured = { speed: 0, x: null, z: null };
  let gaitBodyScale = 1;
  const packTier = {}, packTierAt = {};
  const packGaitFor = (prefix, suffix) => {
    const walk = actions[`${prefix}PackWalk`]?.getClip().userData?.speed;
    const jog = actions[`${prefix}PackRun`]?.getClip().userData?.speed;
    if (!(walk > 0 && jog > 0)) return null;
    // from a standstill the hero is not up to speed yet (and the last speed the world gave is an old one): the band
    // starts from the run key (full speed with it, the jog without), and the measured speed takes over from there
    const fromStill = !STRIDE_STATE.test(currentState || '');
    const u = measured.speed / gaitBodyScale;
    const toJog = Math.sqrt(walk * jog), toRun = jog * LOCOMOTION_CADENCE.max;
    const was = packTier[prefix] || 'walk', h = PACK_GAIT.hysteresis;
    const over = (edge, held) => u > edge * (held ? 1 - h : 1 + h);
    let tier = fromStill ? (lastMovement.running ? 'run' : 'jog')
      : over(toRun, was === 'run') ? 'run' : over(toJog, was !== 'walk') ? 'jog' : 'walk';
    if (tier !== was && !fromStill && now() - (packTierAt[prefix] ?? -Infinity) < PACK_GAIT.dwellSeconds) tier = was;
    if (tier !== was) { packTier[prefix] = tier; packTierAt[prefix] = now(); }
    const state = tier === 'run' ? `${prefix}Run${suffix}` : `${prefix}Pack${tier === 'jog' ? 'Run' : 'Walk'}${suffix}`;
    return hasAction(state) ? state : null;
  };
  const familyGaitFor = (prefix, suffix, running) => {
    const state = `${prefix}${running ? 'Run' : 'Walk'}${suffix}`;
    return hasAction(state) ? state : null;
  };
  // Locomotion clips from the longbow pack hold the bow in their own arms: the code-made run carry stays off them.
  const carriesBowItself = (state) => /longbow/i.test(actions[state]?.getClip()?.userData?.sourcePack || '');
  const gaitState = ({ running, sprinting, direction, strafe }) => {
    if (sprinting && hasAction(STATES.SPRINT)) return STATES.SPRINT;
    const suffix = { backward: 'Back', left: 'Left', right: 'Right' }[direction] || '';
    // A weapon family with its own locomotion (FAMILY_LOCOMOTION): walk by default, run only on explicit run intent.
    const prefix = equipment.equipped ? FAMILY_LOCOMOTION[equipment.family] : null;
    if (prefix) {
      // the hybrid gaits by the measured speed, when this body has the packs' loops
      const packGait = packGaitFor(prefix, suffix);
      if (packGait) return packGait;
      const familyGait = familyGaitFor(prefix, suffix, running);
      if (familyGait) return familyGait;
    }
    // The body keeping its facing, no locomotion of its own: the swords' strafing gaits or the ready set's, in the
    // direction of travel (S walks backward, A and D strafe), so the legs never play a forward gait while the body
    // moves another way.
    if (strafe) {
      const set = STRAFE_GAITS[equipment.equipped ? equipment.family : null];
      const strafeGait = (set && familyGaitFor(set, suffix, running)) || familyGaitFor(READY_LOCOMOTION, suffix, running);
      if (strafeGait) return strafeGait;
    }
    const directional = `${running ? 'run' : 'walk'}${suffix}`;
    if (hasAction(directional)) return directional;
    if (!running && hasAction(STATES.WALK)) return STATES.WALK;
    if (direction === 'backward' && hasAction(STATES.RUN_BACK)) return STATES.RUN_BACK;
    return STATES.RUN;
  };
  // The bow's own draw: a bow in hand and its draw clips baked.
  const bowStatesReady = () => equipment.family === 'bow' && equipment.equipped && hasAction(BOW_DRAW) && hasAction(BOW_HOLD);
  const bowLowering = () => bowLowerAt !== null && (currentState === BOW_DRAW || currentState === BOW_HOLD);
  // Swimming: forward while moving, treading water standing still; a body without the clips keeps its walk / idle.
  const swimmingState = (moving) => (moving && hasAction(SWIM_STATES.forward) ? SWIM_STATES.forward
    : hasAction(SWIM_STATES.idle) ? SWIM_STATES.idle : null);
  const movementStateFor = ({ moving, running, sprinting, direction, aiming, blocking, strafe }) => {
    if (isSwimming) { const swim = swimmingState(moving); if (swim) return swim; }
    // Hovering (player/jumpHover.mjs): the weapon's own upper body, standing (its stance, the bow's draw and hold);
    // lateUpdate lays the hover's legs under it.
    if (hover?.isHovering() && !isGliding) {
      if ((aiming || bowLowering()) && bowStatesReady()) return bowDrawn ? BOW_HOLD : BOW_DRAW;
      if (blocking && hasAction('block')) return 'block';
      return standingIdle();
    }
    // The jump's air with nothing else on (after a hover, a shot that ended there, or one of the bow's hops): the bow
    // drawn stays drawn over the airborne legs (airLegs); anything else shows the airborne pose.
    if (jumpAir()) {
      if ((aiming || bowLowering()) && bowStatesReady()) return bowDrawn ? BOW_HOLD : BOW_DRAW;
      return jumpVelocity < -JUMP.fallPoseSpeed && hasAction('fallLoop') ? 'fallLoop' : STATES.JUMP_LOOP;
    }
    if (isGliding && hasAction('glideHang')) return 'glideHang';
    if (isFalling) { if (hasAction('fallLoop')) return 'fallLoop'; if (hasAction(STATES.JUMP_LOOP)) return STATES.JUMP_LOOP; }
    if (blocking && hasAction('block')) return 'block';
    if (blocking && hasAction(STATES.COMBAT_IDLE)) return STATES.COMBAT_IDLE;
    if (externallyAirborne && hasAction('fallLoop')) return 'fallLoop';
    // the aim held with a bow: draw, then hold at full draw (over the walk / run while moving)
    if ((aiming || bowLowering()) && bowStatesReady()) return bowDrawn ? BOW_HOLD : BOW_DRAW;
    if (!moving) {
      if (!equipment.equipped && !aiming && !blocking) return STATES.IDLE;
      if (aiming && hasAction('aimOverdraw')) return 'aimOverdraw';
      if (aiming && hasAction(STATES.COMBAT_IDLE)) return STATES.COMBAT_IDLE;
      // The armed idle and its look/examine variants come from the longbow pack: the hands hold a bow.
      // With a sword or daggers drawn they read as a stuck bow loop, so melee keeps the normal idle.
      const meleeDrawn = equipment.equipped && equipment.weaponType === 'melee';
      if (!aiming && !blocking && !meleeDrawn && idleStartedAt !== null && now() - idleStartedAt >= PLAYER_AFK_DELAY_SECONDS) {
        const variants = PLAYER_IDLE_VARIANTS.filter(hasAction);
        if (variants.length) return variants[idleVariantIndex++ % variants.length];
        // the generic AFK pose has empty hands: a drawn weapon keeps its own stance instead
        if (hasAction(STATES.AFK) && standingIdle() === STATES.IDLE) return STATES.AFK;
      }
      return standingIdle();
    }
    if (aiming) return combatMovementState(direction);
    return gaitState({ running, sprinting, direction, strafe });
  };

  const resetBusy = () => {
    const currentClipData = actions[currentState]?.getClip()?.userData || {};
    const resumeAirDodge = !!currentClipData.weaponDodge && !!currentClipData.airborne;
    const resumeFallingDodge = resumeAirDodge && (isFalling || externallyAirborne);
    isBusy = false;
    bowAttackAllowsMovement = false;
    busyResetAt = 0;
    // the landing ends here; a jump still in the air flies on (a swing or a shot that ends while hovering) and lands
    if(jumpPhase==='landing')jumpPhase=null;
    specialMoveTimer=0;
    specialMoveVelocity=null;
    travelMove = null;
    if (oneShotRef) oneShotRef.current = false;
    if (pumpWeaponCombo()) return;
    if (combatJumpRequest && activeCombo?.serial === combatJumpRequest.serial && now() <= combatJumpRequest.until) return;
    if (pendingEquipmentTransition) {
      const transition = pendingEquipmentTransition;
      pendingEquipmentTransition = null;
      if (playMontage(transition, { equipmentContext: false })) return;
    }
    if (resumeAirDodge && jumpAir()) {
      const resume = jumpVelocity < -JUMP.fallPoseSpeed && hasAction('fallLoop') ? 'fallLoop' : STATES.JUMP_LOOP;
      if (hasAction(resume)) playState(resume, { force: true, fade: 0.12 });
      return;
    }
    if (resumeFallingDodge && hasAction('fallLoop')) {
      playState('fallLoop', { force: true, fade: 0.12 });
      return;
    }
    handleMovement(lastMovement);
  };

  const handleMovement = ({ moving = lastMovement.moving, running = lastMovement.running, sprinting = false, direction = lastMovement.direction, moveAngle = null, aiming = isAiming, blocking = isBlocking, strafe = lastMovement.strafe } = {}) => {
    const wasRunning = lastMovement.running;
    lastMovement = { moving: !!moving, running: !!running || !!sprinting, sprinting: !!sprinting, direction,
      moveAngle: Number.isFinite(moveAngle) ? moveAngle : null, aiming: !!aiming, blocking: !!blocking, strafe: !!strafe };
    if (moving || aiming || blocking) yieldRunStop();
    // Movement may cancel only the recovery, never a live weapon strike or queued follow-up.
    if (moving && isBusy && !queuedCombo && !(combatJumpRequest && activeCombo?.serial===combatJumpRequest.serial && now()<=combatJumpRequest.until) && comboAction() && comboAction().time >= comboCancelAt(currentState)) {
      isBusy = false; busyResetAt = 0; if (oneShotRef) oneShotRef.current = false;
    }
    if (isDead || isMounted) return;
    // While actual Halo flight owns the character, the ordinary walk/idle
    // locomotion updater must not overwrite WingGlide / Skywalk animation
    // every frame. We still remember the player's latest movement intent
    // to restore locomotion once they land.
    if(isAirWalkInFlight(airWalk)) return;
    if (isBusy) {
      // A bow release may keep its short recoil pose while the PLAYER ROOT
      // still walks. After 120ms, the normal aim-walk/strafe clip resumes.
      if (shouldBlendBowFootwork({
        bowAttackActive: bowAttackAllowsMovement,
        moving, elapsedSeconds: now() - lastAttackAt,
      })) {
        const footwork = movementStateFor({ ...lastMovement, aiming:true });
        if (currentState !== footwork) playState(footwork, { fade:0.12 });
      }
      return;
    }
    if (equipment.equipped && isIdleVariant(currentState) && !moving && !aiming && !blocking) return;
    if (moving || aiming || blocking) idleStartedAt = null;
    else if (idleStartedAt === null) idleStartedAt = now();
    const runStop = equipment.equipped && equipment.family === 'bow' && hasAction(BOW_RUN_STOP) ? BOW_RUN_STOP : STATES.RUN_STOP;
    if (previousMoving && wasRunning && !moving && hasAction(runStop) && !aiming && !blocking && !jumpPhase && !isFalling) {
      previousMoving = false;
      isBusy = true;
      busyResetAt = now() + Math.min(RUN_STOP_BUSY_MAX, durationFor(runStop));
      if (oneShotRef) oneShotRef.current = true;
      playState(runStop, { force: true, fade: 0.12 });
      return;
    }
    previousMoving = !!moving;
    const next = movementStateFor(lastMovement);
    // a montage hands back to the locomotion with a longer blend, the walk / run carrying on the stride the
    // legs kept under it
    const fromMontage = UPPER_BODY_STATES.has(currentState) && !UPPER_BODY_STATES.has(next);
    playState(next, { fade: fromMontage ? MONTAGE_BLEND.outSeconds : gaitChangeFade(currentState, next),
      ...(fromMontage && underlay && next === gait && legsBlend > 0 ? { phase: underlay.getPhase() } : {}) });
  };

  const bindClips = (clipsByKey = {}) => {
    const previousState = currentState;
    const previousAction = actions[previousState];
    const previousDuration = previousAction?.getClip().duration || 0;
    const previousProgress = previousDuration > 0 ? previousAction.time / previousDuration : 0;
    const previousSpeed = previousAction?.getEffectiveTimeScale() || 1;
    // Async uploads replace the initial native/fallback binding. Old actions
    // must release their tracks, including an active generated roll or jump.
    for (const action of new Set(Object.values(actions))) action.stop();
    releasePoseSnapshots();finishedCombo=null;
    blendTransition = null;
    for (const key of Object.keys(actions)) delete actions[key];
    currentState = null;
    Object.entries({ ...clipsByKey, ...extraClips }).forEach(([key, clip]) => {
      const action = mixer.clipAction(clip);
      action.enabled = true;
      action.setEffectiveWeight(1);
      actions[resolvePlayerAnimationKey(key)] = action;
    });
    if (isMounted) return;
    if (isDead && (!isDeathState(previousState) || !hasAction(previousState))) {
      const death = PLAYER_DEATH_ACTIONS.find(hasAction);
      if (death) playState(death, { force: true, fade: 0.12 });
      return;
    }
    if (previousState && hasAction(previousState)) {
      const duration = actions[previousState].getClip().duration;
      const timeScale = previousDuration > 0 && duration > 0 ? previousSpeed * duration / previousDuration : previousSpeed;
      playState(previousState, { force: true, timeScale });
      actions[previousState].time = previousProgress * duration;
    } else {
      playState(STATES.IDLE, { force: true });
    }
  };

  // Explicit commands cover every uploaded filename as well as canonical
  // keys. Cosmetic playback never applies root translation, damage or yaw.
  const playMontage = (name, options = {}) => {
    const state = resolvePlayerAnimationKey(name);
    const config = typeof options === 'number' ? { timeScale: options } : options;
    if (isDeathState(state)) return requestDeath(state);
    if (!isDead && !isMounted && hasAction(state)) yieldRunStop();
    if (isDead || isMounted || !hasAction(state) || (isBusy && !config.force)) return false;
    bowAttackAllowsMovement = false;
    const speed = Math.max(0.05, Number(config.timeScale) || 1);
    if (!playState(state, { ...config, force: true, timeScale: speed, fade: config.fade ?? 0.16 })) return false;
    if (config.equipmentContext !== false && state === 'equipBow') equipment = { weaponType: 'bow', equipped: true, family: 'bow', twoHand: false };
    if (config.equipmentContext !== false && state === 'disarmBow') equipment = { weaponType: 'unarmed', equipped: false, family: null, twoHand: false };
    if (state === 'block') isBlocking = true;
    if (state === 'aimOverdraw') isAiming = true;
    if (!LOOP_STATES.has(state) && !isIdleVariant(state)) {
      isBusy = true;
      busyResetAt = now() + (Number(config.duration) || durationFor(state, speed));
      if (oneShotRef) oneShotRef.current = true;
    } else if (config.force) {
      isBusy = false;
      busyResetAt = 0;
      if (oneShotRef) oneShotRef.current = false;
    }
    return true;
  };

  const requestDeath = (kind = 'forward') => {
    if (isDead || isMounted) return false;
    const requested = resolvePlayerAnimationKey(kind);
    const state = isDeathState(requested) ? requested : /back/i.test(kind) ? 'deathBackward' : 'deathForward';
    const available = hasAction(state) ? state : PLAYER_DEATH_ACTIONS.find(hasAction);
    combatJumpRequest=null; airChainCarry=null; combatJumpAscent=false;
    queuedCombo = null;
    pendingShots = 0;
    hold = null;
    isBusy = false;
    bowAttackAllowsMovement = false;
    busyResetAt = 0;
    specialMoveTimer = 0;
    specialMoveVelocity = null;
    travelMove = null;
    resetAirWalk();
    jumpOffset=0;
    jumpVelocity=0;
    jumpPhase=null;
    const played = available ? playState(available, { force: true, fade: 0.12 }) : false;
    if (!played) {
      // Native boot may precede the death montage. Preserve the last rendered
      // pose while it loads; a dead actor must not keep walking in place.
      blendTransition = null;
      for (const action of new Set(Object.values(actions))) {
        if (action.isScheduled()) action.paused = true;
      }
    }
    isDead = true;
    if (oneShotRef) oneShotRef.current = false;
    return played;
  };

  const revive = () => {
    if (!isDead) return false;
    for (const action of new Set(Object.values(actions))) action.stop();
    releasePoseSnapshots();finishedCombo=null;
    blendTransition = null;
    isDead = false;
    isBusy = false;
    bowAttackAllowsMovement = false;
    currentState = null;
    busyResetAt = 0;
    specialMoveTimer = 0;
    specialMoveVelocity = null;
    travelMove = null;
    jumpOffset = 0;
    jumpVelocity = 0;
    jumpPhase = null;
    jumpPhaseSeconds = 0;
    externallyAirborne = false;
    resetAirWalk();
    idleStartedAt = null;
    previousMoving = false;
    pendingEquipmentTransition = null;
    isAiming = false;
    isBlocking = false;
    queuedCombo = null;
    activeCombo = null;
    comboChain = { kind: null, index: -1, until: -Infinity };
    bowDrawn = false; bowLowerAt = null; legsBlend = 0; bowCarry = 0; pendingShots = 0; hold = null;
    if (oneShotRef) oneShotRef.current = false;
    handleMovement({ moving: false, running: false, aiming: false, blocking: false });
    return true;
  };

  // plan: a pack dodge's fast timing (player/packDodgeTiming.mjs packDodgePlan): { startAt, timeScale, duration, travel }
  const startSpecialMove = (state, directionVector, speed, duration = ONE_SHOT_DURATION[state], { allowAir = false, distance = null, plan = null, fasterDodge = false } = {}) => {
    // Ordinary rolls stay grounded. Imported airborne dodge clips keep jump height and only add a collision-swept planar move.
    const inJumpAir = jumpAir();
    if (inJumpAir && !allowAir) return false;
    const resumesJumpBusy = allowAir && inJumpAir && isBusy && now() >= blinkBusyUntil
      && JUMP_BUSY_POSES.has(currentState);
    if (resumesJumpBusy) { isBusy = false; busyResetAt = 0; if (oneShotRef) oneShotRef.current = false; }
    // a dodge cancels a swing whose button is still held (a charge, or a press waiting at its wind-up): it lands nothing
    if (isBusy && hold && hold.releasedAt === null && comboAction() && hasAction(state) && !isDead && !isMounted) {
      hold = null; activeCombo = null; queuedCombo = null; isBusy = false; busyResetAt = 0;
    }
    // ...and a Phantom Blade attack, at any stage (owner spec §9), a swing on screen or not (a phantom standing
    // between cuts, or one passing through an enemy): the world ends it where the hero is and materializes them first
    const fromSwing = isBusy && !!comboAction(); // the dodge then crossfades out of the swing's pose (dodgeMontage.mjs)
    if (dodgeCancel && hasAction(state) && !isDead && !isMounted) dodgeCancel();
    if (isDead || isMounted || isSwimming || isGliding || (isFalling && !allowAir) || isBusy || !hasAction(state)) return false;
    combatJumpRequest=null; airChainCarry=null; combatJumpAscent=false;
    if(queuedCombo?.jumpFollowup)queuedCombo=null;
    const dir = directionVector?.clone?.() || new THREE.Vector3(0, 0, -1);
    if (dir.lengthSq() === 0) dir.set(0, 0, -1);
    dir.y = 0;
    dir.normalize();
    // (a planned pack dodge starts at its first motion and ends when the body is back up; its tail blends into the stride)
    const baseTiming=plan?{timeScale:plan.timeScale,duration:plan.duration}
      :fitGame3DMobilityTiming(actions[state].getClip()?.duration,duration);
    const timing = fasterDodge ? { timeScale: baseTiming.timeScale / DODGE_DURATION_MULTIPLIER,
      duration: baseTiming.duration * DODGE_DURATION_MULTIPLIER } : baseTiming;
    const fallbackDistanceScale = fasterDodge ? DODGE_DISTANCE_MULTIPLIER : 1;
    const fallbackSpeed = speed * (fasterDodge ? DODGE_SPEED_MULTIPLIER : 1);
    // Only this clip plays, from its authored initial frame. Its own duration
    // controls recovery, not an arbitrary shorter timer that cuts off Eve.
    // the montage's blend: the two poses mixed for a moment, eased (longer out of a swing)
    if(!playState(state,{force:true,fade:dodgeBlendIn({fromSwing}),ease:true,timeScale:timing.timeScale,...(plan?{startAt:plan.startAt}:{})}))return false;
    isBusy = true;
    bowAttackAllowsMovement = false;
    busyResetAt = now() + timing.duration;
    if (oneShotRef) oneShotRef.current = true;
    const clipData = actions[state].getClip()?.userData || {};
    const travel = plan?.travel || clipData.dodgeTravel;
    if (allowAir) blinkBusyUntil = busyResetAt;
    if (travel) {
      // Keep root travel in the world's collision sweep, using the mapped clip reach curve.
      const authoredDistance = Number.isFinite(distance) ? Math.max(0, distance)
        : Number.isFinite(clipData.dodgeDistance) ? Math.max(0, clipData.dodgeDistance) * fallbackDistanceScale
          : Number.isFinite(travel.distance) ? Math.max(0, travel.distance) * fallbackDistanceScale : fallbackSpeed * Math.min(.68 * (fasterDodge ? DODGE_DURATION_MULTIPLIER : 1),timing.duration);
      travelMove = { dir: dir.clone(), travel, duration: timing.duration, elapsed: 0,
        distance: authoredDistance };
      specialMoveVelocity = null;
      specialMoveTimer = 0;
      return true;
    }
    travelMove = null;
    // Move with the real world's collision sweep, not raw animation root
    // translations or teleportation. Bound the dash for unusually long clips.
    // A distance the world asked for (the dodge's travel, player/dodgeMontage.mjs) is covered at a steady speed over
    // the clip's first share, so the clip's end (which releases the hero) does not cut its last frame of travel.
    const dashSeconds = Number.isFinite(distance) && distance > 0 ? dodgeDashSeconds(timing.duration) : 0;
    specialMoveTimer = dashSeconds > 0 ? dashSeconds : Math.min(.68 * (fasterDodge ? DODGE_DURATION_MULTIPLIER : 1),timing.duration);
    specialMoveVelocity = dir.multiplyScalar(dashSeconds > 0 ? distance / dashSeconds : fallbackSpeed);
    return true;
  };

  // rollDodges: the player's "Roll dodges" setting. The forward sidestep / back roll variants
  // (game3dDodgeProfiles.mjs) play when this body has their clips; otherwise the eight-way move does.
  const requestDodge = (directionVector, directionName = 'forward', {
    rollDodges = false, animationKey = null, duration = null, distance = null, airborne = false, plan = null,
  } = {}) => {
    yieldRunStop();
    if (animationKey && hasAction(animationKey)) {
      const move = getEightWayDodgeMove(directionName);
      const clipDuration = actions[animationKey].getClip()?.duration;
      return startSpecialMove(animationKey, directionVector, move.speed,
        Number.isFinite(duration) && duration > 0 ? duration : clipDuration || move.duration,
        { allowAir: airborne, distance, plan, fasterDodge: true });
    }
    const move=pickDodgeMove(dodgeMoveCandidates(directionName,{rollDodges}),hasAction)||getEightWayDodgeMove(directionName);
    // All eight named generated clips remain a fallback if an imported pack cannot bind on this body.
    const state=hasAction(move.key)?move.key:
      (LEGACY_DODGE_STATE_BY_DIRECTION[directionName] || STATES.DIVE_FORWARD);
    if(!hasAction(state))return false;
    return startSpecialMove(state,directionVector,move.speed,duration || move.duration,{allowAir:airborne,distance,fasterDodge:true});
  };

  const requestRoll = (directionVector, directionName = 'backward') => {
    yieldRunStop();
    const move=pickDodgeMove(dodgeMoveCandidates(directionName,{rollKey:true}),hasAction)||getEightWayDodgeMove(directionName,{roll:true});
    const state=hasAction(move.key)?move.key:
      hasAction(STATES.ROLL)?STATES.ROLL:STATES.DIVE_FORWARD;
    if(!hasAction(state))return false;
    // R + direction rolls on the same collision-safe 360-degree trajectory;
    // R alone performs the distinct backward perfect-dodge-style shoulder roll.
    return startSpecialMove(state,directionVector,move.speed,move.duration);
  }; 

  // The blink dodge (game3dBlinkDodge.mjs): the hero is unseen while the world carries them to the landing spot, so
  // no clip plays and they reappear in their stance or stride. Granted and refused like the dodges above; for
  // `seconds` nothing else starts and the keys do not walk the hero.
  // In the jump's air too (owner 2026-11-29: dodging while jumping; player/airBlinkDodge.mjs): in a jump, a hover or one
  // of the bow's hops the world carries the hero across at their own height, the jump flies on, and they reappear in
  // its airborne pose (or under the hover, a drawn bow).
  // A shot or a swing is not cut before its cancel point; from there on a dodge cuts its recovery, in the air and on the
  // ground (dodgeCancel).
  const requestBlink = (seconds = 0) => {
    yieldRunStop();
    // a dodge cancels a swing whose button is still held (a charge, or a press waiting at its wind-up): it lands nothing
    const cutsHeldSwing = isBusy && hold && hold.releasedAt === null && comboAction() && !isDead && !isMounted;
    if (cutsHeldSwing) {
      hold = null; activeCombo = null; queuedCombo = null; isBusy = false; busyResetAt = 0;
    }
    dodgeCutRecovery = false;
    // The jump's own pose (its take-off, its airborne loop, the fall's pose, its landing) keeps the body busy but is no
    // strike: that busy does not refuse a dodge.
    const fromJump = isBusy && now() >= blinkBusyUntil && (jumpAir() || jumpPhase === 'landing') && JUMP_BUSY_POSES.has(currentState);
    if (fromJump) { isBusy = false; busyResetAt = 0; }
    // ...and a Phantom Blade attack, at any stage (owner spec §9), as startSpecialMove does on every dodge request:
    // the world ends it where the hero is and materializes them first, and the blink then starts from that spot.
    // After the world's hooks, any other shot or swing is cut from its cancel point on (dodgeCancel above).
    if (dodgeCancel && !isDead && !isMounted) dodgeCancel();
    if (isDead || isMounted || isSwimming || isGliding || isFalling || isBusy) return false;
    combatJumpRequest=null; airChainCarry=null; combatJumpAscent=false;
    if(queuedCombo?.jumpFollowup)queuedCombo=null;
    if (cutsHeldSwing || dodgeCutRecovery) handleMovement(lastMovement); // out of the swing's pose before the hero is seen again
    if (jumpPhase === 'landing') { jumpPhase = null; jumpPhaseSeconds = 0; } // the landing's recovery ends in the blink
    isBusy = true;
    bowAttackAllowsMovement = false;
    busyResetAt = now() + Math.max(0, Number(seconds) || 0);
    blinkBusyUntil = busyResetAt;
    if (oneShotRef) oneShotRef.current = true;
    travelMove = null;
    specialMoveVelocity = null;
    specialMoveTimer = 0;
    return true;
  };

  const hasDoubleJumpAvailable=()=>canDoubleJump({phase:jumpPhase,used:doubleJumpUsed,
    blocked:isDead||isMounted||isSwimming||isGliding||isFalling||externallyAirborne||isAirWalkInFlight(airWalk)});
  const requestDoubleJump=()=>{
    if(!hasDoubleJumpAvailable())return false;
    // Preserve an active aerial strike's contact and chain; only replace jump locomotion.
    if(isBusy&&!comboAction()&&!ATTACK_STATES.has(currentState)&&!JUMP_BUSY_POSES.has(currentState))return false;
    doubleJumpUsed=true;
    jumpVelocity=Math.min(JUMP_SPEED*1.1,Math.max(jumpVelocity+JUMP_SPEED*.15,JUMP_SPEED*DOUBLE_JUMP.speedScale));
    jumpPhase='airborne';jumpPhaseSeconds=0;combatJumpAscent=true;
    if(hover?.isHovering())hover.end?.();
    wasHovering=false;
    if(!comboAction()&&!ATTACK_STATES.has(currentState)){
      const state=hasAction('doubleJump')?'doubleJump':hasAction(STATES.JUMP_START)?STATES.JUMP_START:STATES.JUMP_LOOP;
      playState(state,{force:true,fade:DOUBLE_JUMP.blend});
      isBusy=false;busyResetAt=0;if(oneShotRef)oneShotRef.current=false;
      // Both dedicated and fallback takeoff clips can yield immediately to aerial attacks.
      if(state!==STATES.JUMP_LOOP){jumpPhase='takeoff';jumpPhaseSeconds=Math.min(.16,durationFor(state));isBusy=true;if(oneShotRef)oneShotRef.current=true;}
    }
    return true;
  };
  const requestJump=({haloPercent=0,directionVector=null}={})=>{
    if(jumpAir())return requestDoubleJump();
    yieldRunStop();
    const swing = comboAction();
    if (!isDead && !isMounted && !isSwimming && !isGliding && !isFalling && !externallyAirborne && !isAirWalkInFlight(airWalk)
      && !jumpPhase && jumpOffset <= 0 && hasAction(STATES.JUMP_START) && swing && canCombatJump()
      && canManualCombatJump(activeCombo.kind)) {
      combatJumpRequest = { serial: activeCombo.serial, until: now() + COMBAT_JUMP.bufferSeconds, manual: true };
      return true;
    }
    if(isDead || isMounted || isSwimming || isGliding || isFalling || externallyAirborne || jumpPhase || jumpOffset>0 || !hasAction(STATES.JUMP_START))return false;
    // Fallback attacks without an authored combo serial may also yield to a manual jump.
    // Never cut a dodge, hit reaction, or other busy state here.
    if (isBusy) {
      if (swing || !ATTACK_STATES.has(currentState) || !canCombatJump() || onCombatJump() === false) return false;
      hold = null; activeCombo = null; queuedCombo = null; pendingShots = 0;
      isBusy = false; busyResetAt = 0;
    }
    // A jump pressed just after recovery also carries the still-open ground chain.
    const carryAt=now();
    const carryGround=canCombatJump() && canBridgeGroundSwing({kind:comboChain.kind}) && !isCombatLauncher(comboChain.kind)
      && comboChain.step>0 && carryAt<=comboChain.until && onCombatJump()!==false;
    airChainCarry=carryGround?{step:comboChain.step,until:carryAt+COMBAT_JUMP.carrySeconds}:null;
    combatJumpAscent=!!airChainCarry;
    doubleJumpUsed=false;
    jumpOffset=0;
    jumpVelocity=JUMP_SPEED;
    jumpTakeoffY=Number.isFinite(lastAirGroundY)?lastAirGroundY:null;
    jumpPhase='takeoff';
    // taken moving, the jump leaves with the keys' own speed and heading (JUMP_TRAVEL); standing, straight up
    jumpTravel={x:jumpTravelWish.x,z:jumpTravelWish.z};
    // the take-off lasts as long as its clip (never held on its last pose before the airborne loop takes over)
    jumpPhaseSeconds=Math.min(ONE_SHOT_DURATION[STATES.JUMP_START],actions[STATES.JUMP_START]?.getClip()?.duration||Infinity);
    isBusy=true;
    bowAttackAllowsMovement=false;
    busyResetAt=0;
    if(oneShotRef)oneShotRef.current=true;
    const played=playState(STATES.JUMP_START,{force:true,fade:COMBAT_JUMP.takeoffBlend});
    if(played&&haloPercent>=HALO_FLIGHT_RULES.wingUnlockPercent&&directionVector?.lengthSq?.()>0){
      if(hasAction('airJump'))playState('airJump',{force:true,fade:.08});
      // Air Jump launches diagonally upward and forward. Its X/Z impulse
      // uses the same swept world collision as roll/dodge, never rig root motion.
      jumpTravel=null; // (its own impulse, not the jump's travel)
      specialMoveVelocity=directionVector.clone().setY(0).normalize()
        .multiplyScalar(HALO_FLIGHT_RULES.initialAirJumpForwardSpeed);
      specialMoveTimer=HALO_FLIGHT_RULES.initialAirJumpSeconds;
    }
    return played;
  };

  // Called only after the world's ordinary contact cue dispatch. Keep one damage
  // event per accepted swing. The jump uses the existing vertical solver and collision.
  const flushCombatJump = () => {
    const swing = comboAction(), at = now();
    if (!combatJumpRequest && swing && activeCombo.hitSent && isCombatLauncher(activeCombo.kind) && autoJumpAttemptSerial!==activeCombo.serial) {
      autoJumpAttemptSerial=activeCombo.serial;
      if (!jumpPhase && canCombatJump()) combatJumpRequest = {serial:activeCombo.serial, until:at + COMBAT_JUMP.bufferSeconds};
    }
    if (!combatJumpRequest) return false;
    const decision = combatJumpDecision(combatJumpRequest, swing && {...activeCombo, time:swing.time,
      cancel:comboCancelAt(currentState), charging:!!hold?.engaged || !!(hold && hold.releasedAt === null)}, at);
    if (decision === 'discard' || isDead || isMounted || isSwimming || isGliding || isFalling || externallyAirborne ||
      isAirWalkInFlight(airWalk) || jumpPhase || !hasAction(STATES.JUMP_START) || !canCombatJump()) {
      combatJumpRequest = null; return false;
    }
    if (decision !== 'jump') return false;
    const carry = isCombatLauncher(activeCombo.kind) ? 0 : Math.max(0, comboChain.step || 0);
    const manualJump = combatJumpRequest.manual === true;
    const waiting = queuedCombo;
    // End the ground-only Phantom Blade state without undoing a delivered contact.
    if (onCombatJump() === false) { combatJumpRequest = null; return false; }
    combatJumpRequest = null; activeCombo = null; queuedCombo = null; hold = null; pendingShots = 0;
    combatJumpAscent=true;
    doubleJumpUsed=false;
    jumpOffset = 0; jumpVelocity = JUMP_SPEED; jumpPhase = 'takeoff';
    jumpTravel = manualJump ? {x:jumpTravelWish.x,z:jumpTravelWish.z} : null; // manual jump retains directional input
    jumpTakeoffY = Number.isFinite(lastAirGroundY) ? lastAirGroundY : null;
    jumpPhaseSeconds = Math.min(ONE_SHOT_DURATION[STATES.JUMP_START], actions[STATES.JUMP_START].getClip().duration);
    isBusy = true; busyResetAt = 0; bowAttackAllowsMovement = false;
    if (oneShotRef) oneShotRef.current = true;
    playState(STATES.JUMP_START,{force:true,fade:COMBAT_JUMP.takeoffBlend});
    airChainCarry = { step:carry, until:at + COMBAT_JUMP.carrySeconds };
    const next = waiting && !waiting.config.combo && !waiting.config.forceBowSpirit ? aerialFollowupKind(waiting.kind) : null;
    if (next && WEAPON_COMBO_STATES[next]?.every(hasAction))
      queuedCombo = {...waiting, kind:next, config:{...waiting.config,hitIndex:undefined}, at, from:currentState, jumpFollowup:true};
    return true;
  };

  // The bow-attack session's rising hops (OWNER-20261129-BOW-SPIRIT-COMBO, agreed through the hub 2026-11-29; owner:
  // "Full high jump" for each hop). The body rises the given metres above where it is now, under the jump's own gravity,
  // terminal fall, ceiling and landing.
  // - From the ground there is no take-off clip. In the air, the hop is more of the same airborne period, so the reach
  //   rule still measures from the ground the chain left.
  // - It ends a hover, which stays spent until landing.
  // - A shot or a draw on screen plays on over the airborne legs (airLegs); otherwise the airborne loop shows.
  // - The bow code moves x/z itself.
  // - Refused when dead, mounted, swimming, gliding, in a ledge fall, in Halo flight, or busy with something else
  //   (a hit, a dodge).
  const launchBowHop = ({ rise = HOP.riseMeters } = {}) => {
    if (isDead || isMounted || isSwimming || isGliding || isFalling || externallyAirborne || isAirWalkInFlight(airWalk)) return false;
    if (!(Number.isFinite(rise) && rise > 0)) return false;
    if (isBusy && !UPPER_BODY_STATES.has(currentState) && !JUMP_POSES.has(currentState)) return false;
    if (!jumpAir()) {
      doubleJumpUsed=false;
      // from the ground (or a landing): a new airborne period, measured from the ground under the feet
      jumpOffset = Math.max(0, jumpOffset);
      jumpTakeoffY = Number.isFinite(lastAirGroundY) ? lastAirGroundY : null;
    }
    jumpPhase = 'airborne';
    jumpPhaseSeconds = 0;
    jumpVelocity = jumpLaunchSpeed(rise);
    jumpTravel = null; // the bow's hops keep their own (stationary) movement: no carry from a jump before them
    if (hover?.isHovering()) hover.end?.();
    wasHovering = false;
    if (!UPPER_BODY_STATES.has(currentState)) {
      // the jump's own pose gives way to the airborne loop, and its busy goes with it (the bow's next shot is not refused)
      isBusy = false; busyResetAt = 0;
      if (oneShotRef) oneShotRef.current = false;
      if (hasAction(STATES.JUMP_LOOP)) playState(STATES.JUMP_LOOP, { force: true, fade: 0.1 });
    }
    return true;
  };

  // Space: grounded Air Jump, midair wing glide, repeated upward Air Walk
  // kicks, hold for continuous sky-run, double-tap the kick for the finishing
  // forward dash. All charges use the canonical character stamina ledger.
  const requestAirWalkAction=({haloPercent,directionVector,doubleTap=false}={})=>{
    if(isDead||isMounted||isSwimming||isGliding)return {ok:false,reason:'unavailable'};
    if((airWalk.mode==='boost'||airWalk.mode==='walk')&&doubleTap){
      const planned=beginAirWalkFinisher(airWalk,{stamina:getAirWalkStamina()});
      if(!planned.ok)return planned;
      const paid=spendAirWalkFinisher();
      if(!paid?.ok)return {ok:false,reason:paid?.reason||'not_enough_stamina'};
      airWalk=planned.state;
      const dir=directionVector?.clone?.();
      airDashDirection=(dir&&dir.lengthSq()>0?dir:
        new THREE.Vector3(0,0,1)).setY(0).normalize();
      const finisher=hasAction('airWalkFinisher')?'airWalkFinisher':STATES.DIVE_FORWARD;
      if(hasAction(finisher))playState(finisher,{force:true,fade:.07});
      isBusy=true;
      busyResetAt=now()+HALO_FLIGHT_RULES.finisherSeconds;
      if(oneShotRef)oneShotRef.current=true;
      return {ok:true,action:'air_walk_finisher'};
    }
    if(airWalk.mode==='glide'){
      const planned=beginAirWalkBoost(airWalk,{stamina:getAirWalkStamina()});
      if(!planned.ok)return planned;
      const paid=spendAirWalkBoost();
      if(!paid?.ok)return {ok:false,reason:paid?.reason||'not_enough_stamina'};
      airWalk=setAirWalkKickHeld(planned.state,true);
      const airKick=hasAction('airWalkKick')?'airWalkKick':STATES.JUMP_LOOP;
      if(hasAction(airKick))playState(airKick,{force:true,fade:.07});
      isBusy=true;busyResetAt=0;
      if(oneShotRef)oneShotRef.current=true;
      return {ok:true,action:'air_walk'};
    }
    if(isAirWalkInFlight(airWalk))return {ok:false,reason:'boost_in_progress'};
    if(jumpPhase==='takeoff'||jumpPhase==='airborne'){
      if(hasDoubleJumpAvailable())return requestDoubleJump()?{ok:true,action:'double_jump'}:{ok:false,reason:'busy'};
      const planned=deployAirWalkGlide(airWalk,{
        worldY:lastAirWorldY,floorY:lastAirGroundY,stamina:getAirWalkStamina(),
        haloPercent,
      });
      if(!planned.ok)return planned;
      airWalk=planned.state;
      jumpPhase='airborne';
      jumpVelocity=0;
      jumpPhaseSeconds=0;
      isBusy=false;
      busyResetAt=0;
      externallyAirborne=true;
      if(oneShotRef)oneShotRef.current=false;
      const glideLoop=hasAction('wingGlide')?'wingGlide':
        hasAction('fallLoop')?'fallLoop':STATES.JUMP_LOOP;
      if(hasAction(glideLoop))playState(glideLoop,{force:true,fade:.12});
      return {ok:true,action:'glide',freeSeconds:airWalk.freeGlideRemaining};
    }
    if(jumpPhase)return {ok:false,reason:'landing'};
    const jumped=requestJump({haloPercent,directionVector});
    return jumped?{ok:true,action:'jump'}:{ok:false,reason:'jump_unavailable'};
  };
  const setAirWalkHeld=held=>{
    const before=airWalk.mode;
    airWalk=setAirWalkKickHeld(airWalk,held);
    if(before==='walk'&&airWalk.mode==='glide'){
      const loop=hasAction('wingGlide')?'wingGlide':
        hasAction('fallLoop')?'fallLoop':STATES.JUMP_LOOP;
      if(hasAction(loop))playState(loop,{force:true,fade:.10});
    }
    return airWalk.mode;
  };

  // a fallback for existing avatars without a registered melee animation.
  // Timed skill combos may restart a compatible attack montage at most once
  // every 90ms; regular clicks still obey the ordinary busy/cooldown gates.
  // How far the draw on screen has come, in bowDraw's own seconds (Infinity: held at full draw; null: no draw).
  const drawSeconds = () => (currentState === BOW_HOLD ? Infinity
    : currentState === BOW_DRAW ? actions[BOW_DRAW]?.time ?? 0 : null);
  // A ranged attack's shot: loosed from the held draw (bowRelease), or drawn and loosed at once (bowQuick); a
  // draw let go early carries on in the quick shot from the same point of its own, faster draw.
  const bowShotFor = () => {
    bowLowerAt = null;
    const at = drawSeconds();
    const draw = actions[BOW_DRAW]?.getClip()?.userData || {};
    const quick = actions.bowQuick?.getClip()?.userData || {};
    const full = Number.isFinite(draw.full) ? draw.full : Infinity;
    if (at !== null && at >= full * MONTAGE_BLEND.fullDraw) return { kind: 'bowRelease' };
    if (at === null) return { kind: 'bowQuick' };
    const nockD = draw.nock || 0, nockQ = quick.nock || 0, fullQ = quick.full || 0;
    const startAt = at < nockD ? (at / Math.max(1e-3, nockD)) * nockQ
      : nockQ + ((at - nockD) / Math.max(1e-3, full - nockD)) * (fullQ - nockQ);
    return { kind: 'bowQuick', startAt: Math.min(fullQ, startAt) };
  };

  // The retargeted packs' combos (weapons/unrealComboSegments.mjs) for a basic press, when this body has the whole chain:
  // the bow chains its ground combo, or its air combo in the air; daggers in the air chain theirs (on the ground Phantom
  // Blade plays the Dagger pack's cuts). null: the game's own moves.
  const packComboKind = (kind) => {
    const air = shotInAir();
    // (the world sends a basic bow press as 'bowQuick', a skill's as 'bowCombo' with combo set)
    const pick = kind === 'bowHeavy' ? (air ? 'bowAirHeavy' : 'bowHeavy')
      : kind === 'daggerHeavy' ? (air ? 'daggerAirHeavy' : 'daggerHeavy')
      : kind === 'bowCombo' || kind === 'bowQuick' ? (air ? 'bowAir' : 'bowGround')
      : (kind === 'daggerLight' || kind === 'daggerStab') && air ? 'daggerAir' : null;
    return pick && WEAPON_COMBO_STATES[pick].every(hasAction) ? pick : null;
  };
  // A pack segment's own travel since the last call, in the model's own space (userData.rootMotion): the world carries the
  // body through its collision with it. null when no segment with travel plays.
  let rootMotionMark = null; // { serial, state, t }
  const rootMotionAt = (rm, t) => {
    const ts = rm.times, last = ts.length - 1;
    if (t <= ts[0]) return [rm.x[0], rm.z[0]];
    if (t >= ts[last]) return [rm.x[last], rm.z[last]];
    let i = 1;
    while (ts[i] < t) i++;
    const u = (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
    return [rm.x[i - 1] + (rm.x[i] - rm.x[i - 1]) * u, rm.z[i - 1] + (rm.z[i] - rm.z[i - 1]) * u];
  };
  // While a pack combo's air step plays, the share of the jump's gravity it leaves (userData.airHang); 1 otherwise.
  const airComboGravityScale = () => {
    if (combatJumpAscent && jumpVelocity > 0) return 1;
    combatJumpAscent=false;
    const hang = comboAction()?.getClip().userData?.airHang;
    return hang && Number(hang.gravityScale) >= 0 ? Number(hang.gravityScale) : 1;
  };
  const consumeRootMotion = () => {
    const action = comboAction();
    const rm = action?.getClip().userData?.rootMotion;
    if (!action || !rm) { rootMotionMark = null; return null; }
    const t = action.time;
    const same = rootMotionMark && rootMotionMark.serial === activeCombo.serial && rootMotionMark.state === activeCombo.state;
    const from = same ? rootMotionMark.t : 0;
    rootMotionMark = { serial: activeCombo.serial, state: activeCombo.state, t };
    if (!(t > from)) return null;
    const a = rootMotionAt(rm, from), b = rootMotionAt(rm, t);
    return { x: b[0] - a[0], z: b[1] - a[1] };
  };

  const requestAttack = (kind = 'attack', options = {}) => {
    let config = typeof options === 'number' ? { speed: options } : (options || {});
    // a basic press with a retargeted pack's chain for it (a skill's shots and swings keep theirs)
    const packKind = !config.combo && !config.forceBowSpirit ? packComboKind(kind) : null;
    if (packKind) kind = packKind;
    else if(kind==='daggerHeavy')kind='daggerStab';
    else if(kind==='bowHeavy')kind='bowQuick';
    // a ranged attack plays the bow's own shots when they are baked: one shot animation per arrow
    if (kind === 'bowCombo' && hasAction('bowRelease') && hasAction('bowQuick')) {
      const shot = bowShotFor();
      kind = shot.kind;
      config = { ...config, startAt: shot.startAt };
      // the bow hop combo: the world names the hop's clip (player/bowManifestationRuntime.mjs); a hop needs its shot in
      // the air too, the spin shot is one clip. Without them, the shot above.
      const hop = config.bowHop;
      if ((BOW_HOP_STATE_SET.has(hop) && hasAction(hop) && hasAction(BOW_AIR_SHOT)) || (hop === BOW_SPIN_SHOT && hasAction(hop))) {
        kind = hop;
        config = { ...config, startAt: undefined };
      }
    }
    // 'swordCombo' / 'bowCombo': the held weapon's 3-hit combo; without its clips, the regular attack below
    if (WEAPON_COMBO_STATES[kind]) {
      const combo = requestWeaponCombo(kind, config);
      if (combo !== null) return combo;
      kind = kind === 'bowCombo' ? 'attack' : 'kick';
    }
    const melee = ['kick', 'punch', 'melee', 'meleeAttack'].includes(kind);
    const comboIndex = Math.max(0, Number(config.hitIndex) || 0);
    const heavy = melee && (config.heavy === true);
    const preferred = heavy ? STATES.HEAVY_ATTACK
      : comboIndex % 3 === 1 ? STATES.MELEE_COMBO_2
      : comboIndex % 3 === 2 ? STATES.MELEE_COMBO_3
      : STATES.MELEE_ATTACK;
    const state = melee
      ? (hasAction(kind) ? kind : hasAction(preferred) ? preferred : hasAction('punch') ? 'punch' : hasAction(STATES.MELEE_ATTACK) ? STATES.MELEE_ATTACK : STATES.DRAW_ARROW)
      : hasAction('aimRecoil') ? 'aimRecoil' : STATES.DRAW_ARROW;
    if (isDead || isMounted || isSwimming || isGliding || !hasAction(state)) return false;
    const instant = now();
    yieldRunStop();
    const jumpAttack = jumpAir() && jumpOffset >= COMBAT_JUMP.minAirHeight && JUMP_BUSY_POSES.has(currentState);
    if (isBusy && !jumpAttack && (!config.combo || !ATTACK_STATES.has(currentState) || instant - lastAttackAt < 0.09)) return false;
    if (jumpAttack) { jumpPhase = 'airborne'; jumpPhaseSeconds = 0; }
    const speed = Math.max(0.7, Math.min(2.2, Number(config.speed) || 1));
    const played = playState(state, { force: true, fade: 0.045, timeScale: speed });
    if (!played) return false;
    isBusy = true;
    // A true bow release is not a stun. Melee, hit reactions, dodges and
    // authored special attacks keep their original lock semantics.
    bowAttackAllowsMovement = !melee && equipment.weaponType === 'bow';
    lastAttackAt = instant;
    busyResetAt = instant + durationFor(state, speed);
    if (oneShotRef) oneShotRef.current = true;
    return true;
  };

  // Standalone F-key kick: one contact from the real clip clock, not a
  // wall-clock timer that subsequently requests an unrelated weapon swing.
  const requestKick = (speed=1) => {
    if(!hasAction('kick') || !requestAttack('kick',{speed}))return false;
    const action=actions[currentState];
    if(currentState!=='kick'||!action)return false;
    const clip=action.getClip();
    const authored=Number(clip.userData?.hit);
    const at=Number.isFinite(authored)&&authored>0&&authored<clip.duration?authored:clip.duration*.45;
    kickContact={action,at};kickContactReady=false;
    // Mixer completion releases the lock; a long frame must not expire it
    // before its final contact has been sampled.
    busyResetAt=0;
    return true;
  };

  const requestHitReact = (kind = 'front') => {
    const state = /head/i.test(kind) && hasAction('headshotReact') ? 'headshotReact' : STATES.HIT_REACT;
    if (isDead || isMounted || isSwimming || isGliding || isFalling || !hasAction(state)) return false;
    // Do not cancel a dodge or other mobility move for a cosmetic hit reaction.
    if (isBusy && !ATTACK_STATES.has(currentState)) return false;
    if (!playState(state, { force: true, fade: 0.06, timeScale: 1.05 })) return false;
    combatJumpRequest=null; airChainCarry=null; combatJumpAscent=false;
    if(queuedCombo?.jumpFollowup)queuedCombo=null;
    isBusy = true;
    bowAttackAllowsMovement = false;
    busyResetAt = now() + durationFor(state, 1.05);
    if (oneShotRef) oneShotRef.current = true;
    return true;
  };

  // The world does not move the body by its keys while this holds (a jump's own poses, a dodge, a strike's busy): the
  // bow's attacks and every swing let the keys move it (BowMovementRules.mjs)
  const movementOverridden = () => blocksBowMovement({busy:isBusy,dead:isDead,bowAttackActive:bowAttackAllowsMovement || (isBusy && !!comboAction())});
  // Motion requests never move directly through unvalidated terrain. The
  // world owns the swept boundary/building/tree/rail collision checks; this
  // callback hands them the requested planar displacement only.
  const updateMotion = (model, delta, groundY = model.position.y, moveWithCollision, resolveCeilingY) => {
    advanceBlend();
    const dt=Number.isFinite(delta)?Math.max(0,Math.min(.08,delta)):0;
    // the speed the body really moves over the ground (world m/s, smoothed; a teleport is ignored): the hybrid gaits'
    // band and their cadence follow it (PACK_GAIT)
    // (over the frame's real length: the clamped dt above would turn a long frame's travel into a teleport)
    const frameSeconds=Number.isFinite(delta)&&delta>0?delta:0;
    if(model?.position){
      const x=model.position.x,z=model.position.z;
      if(measured.x!==null&&frameSeconds>0){
        const v=Math.hypot(x-measured.x,z-measured.z)/frameSeconds;
        if(v<=PACK_GAIT.maxMeasuredSpeed)measured.speed+=(v-measured.speed)*(1-Math.exp(-frameSeconds/PACK_GAIT.measureSeconds));
      }
      measured.x=x;measured.z=z;
    }
    let correctedGroundY=groundY;
    if (travelMove) {
      const [dx, dz] = dodgeTravelStep(travelMove, dt);
      if(typeof moveWithCollision==='function' && (dx || dz)){
        const corrected=moveWithCollision(dx,dz);
        if(Number.isFinite(corrected))correctedGroundY=corrected;
      }
      if(travelMove.elapsed>=travelMove.duration)travelMove=null;
    }
    if (specialMoveTimer > 0 && specialMoveVelocity) {
      const step=Math.min(dt,specialMoveTimer);
      if(typeof moveWithCollision==='function' && step>0){
        const corrected=moveWithCollision(specialMoveVelocity.x*step,specialMoveVelocity.z*step);
        if(Number.isFinite(corrected))correctedGroundY=corrected;
      }
      specialMoveTimer=Math.max(0,specialMoveTimer-step);
      if(specialMoveTimer===0)specialMoveVelocity=null;
    }
    if(isAirWalkInFlight(airWalk)){
      // The single owner of vertical gliding height keeps absolute world Y.
      // Ordinary X/Z still goes through the collision-safe World3D callback.
      // Free Halo wing time is spent first. On a crossing frame bill only
      // the exact fraction after expiry; no upfront stamina cost for gliding.
      const paidSeconds=airWalk.mode==='glide'?paidGlideSeconds(airWalk,dt):0;
      const canGlide=paidSeconds<=0||!!spendAirWalkGlide(paidSeconds)?.ok;
      const entersAirRun=airWalk.mode==='boost'&&airWalk.kickHeld&&
        (airWalk.kickHoldSeconds||0)+dt>=HALO_FLIGHT_RULES.airRunHoldThresholdSeconds;
      const canAirWalk=(airWalk.mode==='walk'||entersAirRun)
        ?!!spendAirWalkRun(dt)?.ok:true;
      const before=airWalk.mode;
      if(typeof moveWithCollision==='function'&&dt>0){
        if(before==='walk'&&canAirWalk){
          // Forward flight is collision swept, so buildings, cave walls
          // and mountains cannot be passed by holding Space.
          const yaw=model.rotation.y;
          const x=Math.sin(yaw)*HALO_FLIGHT_RULES.airRunForwardSpeed*dt;
          const z=Math.cos(yaw)*HALO_FLIGHT_RULES.airRunForwardSpeed*dt;
          const corrected=moveWithCollision(x,z);
          if(Number.isFinite(corrected))correctedGroundY=corrected;
        }else if(before==='dash'){
          const dir=airDashDirection||new THREE.Vector3(Math.sin(model.rotation.y),0,Math.cos(model.rotation.y));
          const step=Math.min(dt,airWalk.dashRemaining||0);
          const corrected=moveWithCollision(dir.x*HALO_FLIGHT_RULES.finisherForwardSpeed*step,
            dir.z*HALO_FLIGHT_RULES.finisherForwardSpeed*step);
          if(Number.isFinite(corrected))correctedGroundY=corrected;
        }
      }
      const next=advanceAirWalk(airWalk,dt,{
        floorY:correctedGroundY,
        ceilingY:typeof resolveCeilingY==='function'
          ?resolveCeilingY(airWalk.y):null,
        canGlide,canAirWalk,
      });
      airWalk=next.state;
      if(before!==airWalk.mode){
        if(airWalk.mode==='walk'){
          isBusy=false;busyResetAt=0;
          if(oneShotRef)oneShotRef.current=false;
          const run=hasAction('airWalkLoop')?'airWalkLoop':STATES.RUN;
          if(hasAction(run))playState(run,{force:true,fade:.12});
        }else if(['glide','fall'].includes(airWalk.mode)){
          airDashDirection=null;
          isBusy=false;busyResetAt=0;
          if(oneShotRef)oneShotRef.current=false;
          const loop=airWalk.mode==='glide'&&hasAction('wingGlide')?'wingGlide':
            hasAction('fallLoop')?'fallLoop':STATES.JUMP_LOOP;
          if(hasAction(loop))playState(loop,{force:true,fade:.12});
        }
      }
      if(next.landed){
        jumpOffset=0;
        jumpVelocity=0;
        jumpPhase='landing';
        jumpPhaseSeconds=ONE_SHOT_DURATION[STATES.JUMP_LAND];
        busyResetAt=now()+jumpPhaseSeconds;
        externallyAirborne=false;
        model.position.y=correctedGroundY;
        lastAirWorldY=correctedGroundY;
        lastAirGroundY=correctedGroundY;
        if(hasAction(STATES.JUMP_LAND))
          playState(STATES.JUMP_LAND,{force:true,fade:.09});
      }else{
        jumpOffset=Math.max(0,airWalk.y-correctedGroundY);
        model.position.y=airWalk.y;
        lastAirWorldY=airWalk.y;
        lastAirGroundY=correctedGroundY;
      }
      return;
    }
    if(jumpPhase==='takeoff' || jumpPhase==='airborne'){
      // The jump's travel (JUMP_TRAVEL): steered by the keys, carried on by its momentum. It moves the body only while
      // nothing else does: a swing, a shot or the hover let the world's keys move it (the travel follows the keys
      // meanwhile, so it hands back without a jolt); a dodge, a dash or a lock own the travel and pause it.
      if(jumpTravel&&!jumpTravelPaused&&!travelMove&&!(specialMoveTimer>0&&specialMoveVelocity)){
        jumpTravel=stepJumpTravel(jumpTravel,jumpTravelWish,dt);
        if((jumpTravel.x||jumpTravel.z)&&movementOverridden()&&typeof moveWithCollision==='function'&&dt>0){
          const corrected=moveWithCollision(jumpTravel.x*dt,jumpTravel.z*dt);
          if(Number.isFinite(corrected))correctedGroundY=corrected;
        }
      }
      // Ground rising under the body in the air (a step, a slope, a box it moves over) does not lift it: it keeps its
      // height and lands when its feet meet that ground (GameWorld3D takes back a move into ground out of reach).
      if(Number.isFinite(lastAirGroundY) && correctedGroundY>lastAirGroundY)jumpOffset-=correctedGroundY-lastAirGroundY;
      const hovering=!!hover?.isHovering();
      if(hovering){
        // hovering: a slow, steady descent instead of gravity (eased in, so the rise stops without a jolt)
        jumpVelocity=hover.ease(jumpVelocity,dt);
        jumpOffset+=jumpVelocity*dt;
      }else{
        // an air combo step (weapons/unrealComboSegments.mjs userData.airHang) hangs the hero: lighter gravity while it plays
        const g=GRAVITY*airComboGravityScale();
        jumpOffset+=jumpVelocity*dt-.5*g*dt*dt;
        jumpVelocity=Math.max(-JUMP.terminalFall,jumpVelocity-g*dt);
      }
      // A ceiling over the jump stops the rise with the head under it (the same ray as the Air Walk's).
      const ceilingY=typeof resolveCeilingY==='function'?resolveCeilingY(correctedGroundY+Math.max(0,jumpOffset)):null;
      if(Number.isFinite(ceilingY)){
        const top=ceilingY-JUMP.headClearance-correctedGroundY;
        if(jumpOffset>top){jumpOffset=top;jumpVelocity=Math.min(0,jumpVelocity);}
      }
      jumpOffset=Math.max(0,jumpOffset);
      jumpPhaseSeconds=Math.max(0,jumpPhaseSeconds-dt);
      if(jumpPhase==='takeoff' && jumpPhaseSeconds===0 && !queuedCombo?.jumpFollowup){
        jumpPhase='airborne';
        // (a draw or a shot on screen by then, after a blink out of the take-off, plays on over the airborne legs)
        if(!hovering&&!ATTACK_STATES.has(currentState)&&!UPPER_BODY_STATES.has(currentState)&&hasAction(STATES.JUMP_LOOP))playState(STATES.JUMP_LOOP,{force:true,fade:.06});
      }
      if(hovering!==wasHovering){
        wasHovering=hovering;
        if(hovering){
          // the hover: the state machine runs again, so the weapon's own upper body (stance, draw, shots) plays
          isBusy=false;busyResetAt=0;
          if(oneShotRef)oneShotRef.current=false;
          handleMovement(lastMovement);
        }else if(!UPPER_BODY_STATES.has(currentState)){
          // the hover over (let go, or its time spent): falling on. The fall's whole-body pose keeps the jump's busy air;
          // a drawn bow plays on over the airborne legs, not busy.
          const next=movementStateFor(lastMovement);
          if(!UPPER_BODY_STATES.has(next)){isBusy=true;busyResetAt=0;}
          playState(next,{force:true,fade:.25});
        }
      }
      // past the top, the airborne pose turns into the fall's
      if(jumpPhase==='airborne'&&!hovering&&currentState===STATES.JUMP_LOOP&&jumpVelocity<-JUMP.fallPoseSpeed&&hasAction('fallLoop'))
        playState('fallLoop',{force:true,fade:.3});
      if(jumpVelocity<=0 && jumpOffset===0){
        doubleJumpUsed=false;
        airChainCarry=null; combatJumpAscent=false;
        if(queuedCombo?.jumpFollowup)queuedCombo=null;
        // a plain jump coming down with a direction still held runs on (owner 2026-12-05: "That way they can continue
        // moving"); on the ground the world's keys move the body again
        // (from the jump's own poses, or the hover's stance; not out of a dodge's or another move's busy)
        const runsOn=!!jumpTravel&&!!(jumpTravel.x||jumpTravel.z)&&!!lastMovement.moving&&(JUMP_POSES.has(currentState)||!isBusy);
        jumpTravel=null;
        jumpPhase='landing';
        jumpLandedAt=now();
        wasHovering=false;
        jumpPhaseSeconds=ONE_SHOT_DURATION[STATES.JUMP_LAND];
        if(UPPER_BODY_STATES.has(currentState)){
          // landing under a draw, a shot or a swing: it plays on (its own feet are standing ones)
          jumpPhase=null;jumpPhaseSeconds=0;
        }else if(runsOn){
          // no standing landing: the jump's pose blends straight into the walk / run the keys ask for
          jumpPhase=null;jumpPhaseSeconds=0;
          resetBusy();
        }else{
          isBusy=true;
          if(hasAction(STATES.JUMP_LAND))playState(STATES.JUMP_LAND,{force:true,fade:.07});
          busyResetAt=now()+jumpPhaseSeconds;
        }
      }
    }else if(jumpPhase==='landing'){
      jumpPhaseSeconds=Math.max(0,jumpPhaseSeconds-dt);
      if(jumpPhaseSeconds===0)resetBusy();
    }
    if(busyResetAt>0 && now()>=busyResetAt)resetBusy();
    // The actual world height is sampled again every frame, so jumping follows
    // the same hill/floor baseline and cannot permanently change the spawn Y.
    model.position.y=correctedGroundY+jumpOffset;
    lastAirWorldY=model.position.y;
    lastAirGroundY=correctedGroundY;
  };

  const setAiming = (enabled) => {
    const was = isAiming;
    isAiming = !!enabled;
    // the aim let go while drawn: the draw stays a moment, for the shot that the release fires
    if (was && !isAiming && (currentState === BOW_DRAW || currentState === BOW_HOLD)) bowLowerAt = now() + MONTAGE_BLEND.bowLowerSeconds;
    if (isAiming) bowLowerAt = null;
    handleMovement({ ...lastMovement, aiming: isAiming });
    return true;
  };

  // Once a frame, before the mixer: the draw reaching full draw holds it; a draw whose aim was let go without
  // a shot lowers the bow.
  const updateBowDraw = () => {
    // the aim still held after a shot: the next arrow is drawn from the shot's cancel point
    const shot = comboAction();
    if (shot && isBusy && isAiming && BOW_SHOT_STATES.has(currentState) && !queuedCombo && bowStatesReady()
      && shot.time >= comboCancelAt(currentState)) resetBusy();
    const draw = actions[BOW_DRAW];
    if (currentState === BOW_DRAW && draw && !bowDrawn && draw.time >= draw.getClip().duration - 1e-3) {
      bowDrawn = true;
      if (!isBusy) handleMovement(lastMovement);
    }
    // the charge (owner 2026-11-19): past the nock the string comes back slowly, reaching full draw just as the shot
    // is fully charged (HOLD_CHARGE.fullMs, the bow's 100 %); a draw that had already started stays where it is
    if (currentState === BOW_DRAW && draw && bowDrawStartedAt !== null && !bowDrawn) {
      const userData = draw.getClip().userData || {};
      const full = Number.isFinite(userData.full) ? userData.full : draw.getClip().duration;
      draw.setEffectiveTimeScale(draw.time < (userData.nock ?? 0) ? 1
        : chargeWindUpSpeed(full - draw.time, (now() - bowDrawStartedAt) * 1000));
    }
    if (bowLowerAt !== null && now() >= bowLowerAt) {
      bowLowerAt = null;
      if (currentState === BOW_DRAW || currentState === BOW_HOLD) { bowDrawn = false; if (!isBusy) handleMovement(lastMovement); }
    }
  };

  // After the mixer has posed the body: under a swing, a shot or the bow's draw, the legs keep the gait the
  // player moves with (standing still, the montage's own stance stays), and while running with the bow its arm
  // carries the bow low and out from the hip.
  const lateUpdate = (delta = 0) => {
    if (!underlay || isMounted) { leanYaw = null; return; }
    const dt = Math.max(0, Math.min(0.1, Number(delta) || 0));
    const moving = !!lastMovement.moving && !isDead && !externallyAirborne && !jumpPhase && !isAirWalkInFlight(airWalk);
    if (moving) gait = gaitState(lastMovement);
    // the hybrid gaits change band with the measured speed, not only with the keys: the gait on screen follows, keeping
    // its stride (playState carries the phase between gaits)
    if (moving && !isBusy && gait && currentState !== gait && FAMILY_GAIT.test(gait) && FAMILY_GAIT.test(currentState || '')
      && GAIT_PARTS.exec(gait)?.[2] === GAIT_PARTS.exec(currentState)?.[2]) {
      playState(gait, { fade: GAIT_FADE.seconds });
    }
    legsBlend = approach(legsBlend, moving ? 1 : 0, dt / MONTAGE_BLEND.legsSeconds);
    const gaitAction = gait ? actions[gait] : null;
    const gaitClip = gaitAction?.getClip() || null;
    if (gaitClip && currentState === gait && gaitAction.isRunning()) underlay.sync(gaitClip, gaitAction.time / Math.max(1e-3, gaitClip.duration));
    let upper = 0;
    for (const state of UPPER_BODY_STATES) {
      const action = actions[state];
      if (action?.isScheduled()) upper += action.getEffectiveWeight();
    }
    underlay.update(dt, { locomotion: gaitClip, timeScale: gaitAction?.timeScale || 1,
      weight: Math.min(1, upper) * legsBlend, montage: upper > 1e-3 ? lastMontageClip : null });
    const carry = actions[BOW_RUN_CARRY];
    const carrying = !!carry && equipment.family === 'bow' && equipment.equipped && FAST_GAITS.has(currentState)
      && !carriesBowItself(currentState) && !isBusy;
    bowCarry = approach(bowCarry, carrying ? 1 : 0, dt / MONTAGE_BLEND.bowCarrySeconds);
    if (carry && bowCarry > 0) underlay.overlayArm(carry.getClip(), 'left', bowCarry, { animated: actions[currentState]?.getClip() || null });
    blendDiagonal(dt, moving, upper);
    const yawRate = trackBodyYaw(dt);
    turnOnTheSpot(dt, moving, yawRate);
    airLegs(dt);
    leanIntoTurn(dt, moving, yawRate);
  };

  // In the air (player/jumpHover.mjs), legs only, under whatever the upper body shows (the weapon's stance, a draw, a shot
  // or a swing):
  // - while hovering, the hover's legs;
  // - otherwise in the jump's air (a jump or one of the bow's hops) under an upper-body state, the airborne loop's legs
  //   rising and the fall's falling.
  // Each eases in and out, its loop running on.
  const airLegs = (dt) => {
    const free = !isDead && !isSwimming && !isGliding && !isMounted;
    // A whole-body clip made for the air (userData.airborne: the bow hop combo's) keeps its own legs, except under the
    // hover, whose calm legs stay (the aerial release plays over them).
    const ownLegs = !!actions[currentState]?.getClip()?.userData?.airborne;
    let want = null;
    if (free && hover?.isHovering()) want = 'hoverLoop';
    else if (free && !ownLegs && jumpAir() && UPPER_BODY_STATES.has(currentState))
      want = jumpVelocity < -JUMP.fallPoseSpeed && hasAction('fallLoop') ? 'fallLoop' : STATES.JUMP_LOOP;
    for (const [key, pose] of Object.entries(airLegsPose)) {
      const clip = actions[key]?.getClip();
      pose.weight = approach(pose.weight, want === key && clip ? 1 : 0, dt / HOVER.poseBlendSeconds);
      if (!clip || pose.weight <= 1e-3) { pose.time = 0; continue; }
      pose.time = (pose.time + dt) % clip.duration;
      underlay.blendPose(clip, pose.time / clip.duration, pose.weight, { legsOnly: true });
    }
  };

  // Turning on the spot (TURN_STEP): the turn's legs laid over the stance (or under the draw / hold) by its weight.
  let turnStep = { state: null, time: 0, weight: 0, still: 0 };
  let turnRate = 0; // the body's turn, smoothed (rad/s, + = to its left)
  let turnUnstepped = 0; // how far the body has turned since the last step
  const turnOnTheSpot = (dt, moving, rate) => {
    // a family's own turns, or while the body keeps its facing (turning the camera turns the body) the swords' strafing
    // set's or the ready set's
    const family = equipment.equipped ? equipment.family : null;
    const turnPrefix = FAMILY_LOCOMOTION[family]
      || (lastMovement.strafe ? (STRAFE_GAITS[family] && hasAction(`${STRAFE_GAITS[family]}TurnLeft`) ? STRAFE_GAITS[family] : READY_LOCOMOTION) : null);
    const standing = !moving && !!turnPrefix && !isDead && !isSwimming && !isGliding
      && !isFalling && !externallyAirborne && !jumpPhase && (!isBusy || UPPER_BODY_STATES.has(currentState));
    turnRate += (rate - turnRate) * (1 - Math.exp(-dt / TURN_STEP.rateSeconds));
    const speed = Math.abs(turnRate);
    if (!standing) turnUnstepped = 0;
    else {
      if (turnStep.weight <= 0) turnUnstepped += rate * dt;
      const side = speed >= TURN_STEP.startRadPerSecond ? Math.sign(turnRate)
        : Math.abs(turnUnstepped) >= TURN_STEP.startRadians ? Math.sign(turnUnstepped) : 0;
      const wanted = side > 0 ? `${turnPrefix}TurnLeft` : side < 0 ? `${turnPrefix}TurnRight` : null;
      if (wanted && hasAction(wanted)) {
        if (wanted !== turnStep.state) turnStep = { ...turnStep, state: wanted, time: 0 };
        turnStep.still = 0; turnUnstepped = 0;
      } else if (turnStep.state) turnStep.still = speed < TURN_STEP.stopRadPerSecond ? turnStep.still + dt : 0;
    }
    const active = standing && !!turnStep.state && turnStep.still < TURN_STEP.holdSeconds;
    const clip = turnStep.state ? actions[turnStep.state]?.getClip() : null;
    if (active && clip) {
      // stepping at the take's own pace for the speed the body turns; still while the body is
      const pace = Math.abs(clip.userData?.turnDegrees || 90) * (Math.PI / 180) / Math.max(1e-3, clip.duration);
      const along = Math.max(0, turnRate * (/TurnLeft$/.test(turnStep.state) ? 1 : -1));
      turnStep.time = (turnStep.time + dt * THREE.MathUtils.clamp(along / pace, TURN_STEP.minRate, TURN_STEP.maxRate)) % clip.duration;
    }
    turnStep.weight = approach(turnStep.weight, active ? 1 : 0, dt / (active ? TURN_STEP.inSeconds : TURN_STEP.outSeconds));
    if (turnStep.weight <= 0 || !clip) { turnStep = { state: null, time: 0, weight: 0, still: 0 }; return; }
    underlay.blendPose(clip, turnStep.time / clip.duration, turnStep.weight, { legsOnly: true });
  };

  // The diagonal (DIAGONAL_BLEND): the gait's neighbour round toward the travel, laid over by the share of the 90 deg
  // between them, at the stride's phase (all the gaits' loops start on the left touchdown). Over the gait on screen it
  // is the whole body; under a montage only the legs, as far as the legs follow the gait there.
  let diagonal = { weight: 0, state: null };
  const blendDiagonal = (dt, moving, upper) => {
    const angle = lastMovement.moveAngle;
    const match = gait && (/^(bowRun|bowWalk|daggerRun|daggerWalk|readyRun|readyWalk|run|walk)(Back|Left|Right)?$/.exec(gait)
      // (and the packs' walk and run loops: PACK_GAIT_STATES)
      || /^(bowPackRun|bowPackWalk|daggerPackRun|daggerPackWalk)(Back|Left|Right)?$/.exec(gait));
    let target = 0, state = diagonal.state;
    if (moving && match && Number.isFinite(angle)) {
      const own = DIRECTION_ANGLE[match[2] || ''];
      const off = Math.atan2(Math.sin(angle - own), Math.cos(angle - own));
      const next = `${match[1]}${directionSuffix(own + Math.sign(off || 1) * Math.PI / 2)}`;
      // another neighbour (W+A to S+D, or the walk to the run): the one laid over fades out first, then the new one
      // fades in, so the legs never jump from one strafe to the other
      if (hasAction(next) && next !== gait && (next === diagonal.state || diagonal.weight <= 1e-3)) {
        state = next; target = Math.min(1, Math.abs(off) / (Math.PI / 2));
      }
    }
    diagonal = { weight: approach(diagonal.weight, target, dt / DIAGONAL_BLEND.blendSeconds), state };
    if (diagonal.weight <= 1e-3 || !diagonal.state || !hasAction(diagonal.state)) return;
    const gaitAction = actions[gait];
    const onScreen = currentState === gait && gaitAction?.isRunning();
    const phase = onScreen ? gaitAction.time / Math.max(1e-3, gaitAction.getClip().duration) : underlay.getPhase();
    const weight = diagonal.weight * (onScreen ? 1 : Math.min(1, upper) * legsBlend);
    underlay.blendPose(actions[diagonal.state].getClip(), phase, weight, { legsOnly: !onScreen });
  };

  // The lean (TURN_LEAN): measured from the character root's own yaw each frame, applied after the mixer as a roll
  // about the body's forward axis, shared by the hips and the spine, the head turned back toward level.
  const leanRoot = mixer.getRoot?.();
  const leanBones = (() => {
    const bones = leanRoot ? findComboBones(leanRoot) : {};
    return { hips: bones.hips || null, spine: bones.spine || null, head: bones.head || null };
  })();
  const leanQ = new THREE.Quaternion(), leanPQ = new THREE.Quaternion(), leanBQ = new THREE.Quaternion(), leanDQ = new THREE.Quaternion();
  const leanAxis = new THREE.Vector3();
  let lean = 0;
  let leanYaw = null;
  const rollBone = (bone, angle) => {
    if (!bone?.parent || Math.abs(angle) < 1e-5) return;
    bone.parent.getWorldQuaternion(leanPQ);
    bone.getWorldQuaternion(leanBQ);
    leanDQ.setFromAxisAngle(leanAxis, angle);
    underlay?.remember(bone); // undone before the next mixer update, like the underlay's own writes
    bone.quaternion.copy(leanPQ.invert().multiply(leanDQ.multiply(leanBQ)));
    bone.updateMatrixWorld(true);
  };
  // The body's own turn this frame (rad/s, + = to its left), from the character root's world yaw (leanQ keeps that
  // rotation for the lean's axis).
  const trackBodyYaw = (dt) => {
    if (!leanRoot || !(dt > 0)) { leanYaw = null; return 0; }
    leanRoot.updateMatrixWorld(true);
    leanRoot.getWorldQuaternion(leanQ);
    const yaw = Math.atan2(2 * (leanQ.w * leanQ.y + leanQ.x * leanQ.z), 1 - 2 * (leanQ.y * leanQ.y + leanQ.x * leanQ.x));
    let rate = 0;
    if (leanYaw !== null) { const d = yaw - leanYaw; rate = Math.atan2(Math.sin(d), Math.cos(d)) / dt; }
    leanYaw = yaw;
    return rate;
  };
  const leanIntoTurn = (dt, moving, rate) => {
    if (!leanRoot || !(dt > 0) || isMounted || isDead || isSwimming || isGliding) { lean = 0; return; }
    const cap = (lastMovement.running ? TURN_LEAN.maxRadians : TURN_LEAN.walkMaxRadians)
      * (lastMovement.strafe ? TURN_LEAN.strafeScale : 1);
    const speed = moving && !isBusy && !isAiming ? groundSpeed : 0;
    const target = THREE.MathUtils.clamp(-rate * speed * TURN_LEAN.perTurnSpeed, -cap, cap);
    lean += (target - lean) * (1 - Math.exp(-dt / TURN_LEAN.easeSeconds));
    if (Math.abs(lean) < 1e-4) return;
    leanAxis.set(0, 0, 1).applyQuaternion(leanQ); // the body's forward
    rollBone(leanBones.hips, lean * TURN_LEAN.hipsShare);
    rollBone(leanBones.spine, lean * (1 - TURN_LEAN.hipsShare));
    rollBone(leanBones.head, -lean * TURN_LEAN.headLevel);
  };

  const setBlocking = (enabled) => {
    isBlocking = !!enabled;
    handleMovement({ ...lastMovement, blocking: isBlocking });
    return true;
  };

  const setEquipmentContext = (context = {}) => {
    const requested = String(context.weaponType || context.type || 'unarmed').toLowerCase();
    const equipped = context.equipped ?? requested !== 'unarmed';
    const weaponType = !equipped ? 'unarmed' : /bow|ranged|archer/.test(requested) ? 'bow' : 'melee';
    const family = !equipped ? null : weaponType === 'bow' ? 'bow'
      : /dual_blades|dagger/.test(requested) ? 'dual_blades' : /sword|blade/.test(requested) ? 'sword' : null;
    const twoHand = !!context.twoHand && family === 'sword';
    if (equipment.weaponType === weaponType && equipment.equipped === !!equipped
      && equipment.family === family && equipment.twoHand === twoHand) return false;
    const previous = equipment;
    equipment = { weaponType, equipped: !!equipped, family, twoHand };
    if (previous.family !== family) idleStartedAt = null; // another weapon: its stance first, idle variants later
    if (previous.weaponType === weaponType && previous.equipped === !!equipped) {
      // same kind of weapon, another family or stance: only the standing pose changes
      handleMovement(lastMovement);
      return true;
    }
    // Summoned weapons (weapons/playerWeaponSummon.js) form in the hand with their own one-shot gesture,
    // so the longbow pack's draw-from-the-back / put-away clips do not play for them.
    const transition = context.summon ? null
      : weaponType === 'bow' && previous.weaponType !== 'bow' ? 'equipBow'
      : previous.weaponType === 'bow' && weaponType !== 'bow' ? 'disarmBow' : null;
    if (transition && hasAction(transition) && !isMounted && !isDead) {
      if (isBusy) pendingEquipmentTransition = transition;
      else playMontage(transition, { equipmentContext: false });
    } else handleMovement(lastMovement);
    return true;
  };

  const setAirborneState = ({ grounded = true, justLanded = false } = {}) => {
    if (isDead || isMounted || jumpPhase) return false;
    // the world's report of the landing the jump has just made itself: the jump played its own landing, or under a draw,
    // a shot or a swing let that play on; no second landing over it
    if (justLanded && grounded && !externallyAirborne && now() - jumpLandedAt < 0.25) return false;
    const wasAirborne = externallyAirborne;
    externallyAirborne = !grounded;
    if (externallyAirborne) {
      if (!isBusy && hasAction('fallLoop')) return playState('fallLoop', { fade: 0.14 });
    } else if (wasAirborne || justLanded) {
      const landing = lastMovement.moving && lastMovement.running && hasAction('landRun') ? 'landRun'
        : hasAction('landIdle') ? 'landIdle' : STATES.JUMP_LAND;
      return playMontage(landing, { force: true });
    }
    return false;
  };

  // The world's air state (player/playerGlide.mjs): 'glide' hangs from the glider, 'fall' falls (off a ledge or out
  // of a glide), 'ground' hands back to the locomotion (a run carries on). The world owns the height in the air, so the
  // controller's own jump ends here.
  const setGliding = (mode = 'ground') => {
    const glide = mode === 'glide', fall = mode === 'fall';
    if (glide === isGliding && fall === isFalling) return mode;
    if ((glide || fall) && (isDead || isMounted || isSwimming)) return 'ground';
    isGliding = glide; isFalling = fall;
    if (glide || fall) {
      combatJumpRequest=null; airChainCarry=null; combatJumpAscent=false;
      isBusy = false; bowAttackAllowsMovement = false; busyResetAt = 0;
      jumpOffset = 0; jumpVelocity = 0; jumpPhase = null; jumpPhaseSeconds = 0;
      specialMoveTimer = 0; specialMoveVelocity = null; travelMove = null;
      resetAirWalk(); queuedCombo = null; activeCombo = null; hold = null;
      if (oneShotRef) oneShotRef.current = false;
    }
    previousMoving = false;
    idleStartedAt = null;
    if (!isDead && !isMounted) playState(movementStateFor(lastMovement), { force: true, fade: glide ? 0.25 : 0.18 });
    return mode;
  };
  // Halo Wings from an open glider (Space again): the wings' glide takes over at the glider's height, and their air
  // kicks, sky-run and dash follow as from a jump.
  const requestWingsFromGlide = ({ worldY, floorY, haloPercent } = {}) => {
    if (isDead || isMounted || isSwimming || !isGliding) return { ok: false, reason: 'not_gliding' };
    const planned = deployAirWalkGlide(createAirWalkState(), { worldY, floorY, stamina: getAirWalkStamina(), haloPercent });
    if (!planned.ok) return planned;
    isGliding = false; isFalling = false;
    airWalk = planned.state;
    lastAirWorldY = worldY; lastAirGroundY = floorY;
    jumpPhase = 'airborne'; jumpVelocity = 0; jumpPhaseSeconds = 0;
    isBusy = false; busyResetAt = 0; externallyAirborne = true;
    if (oneShotRef) oneShotRef.current = false;
    const glideLoop = hasAction('wingGlide') ? 'wingGlide' : hasAction('fallLoop') ? 'fallLoop' : STATES.JUMP_LOOP;
    if (hasAction(glideLoop)) playState(glideLoop, { force: true, fade: 0.12 });
    return { ok: true, action: 'glide', freeSeconds: airWalk.freeGlideRemaining };
  };

  // Into the water: whatever was playing(a jump, a dodge, a swing, the glide) ends and the swim loop cross-fades
  // in over SWIM.blendSeconds while GameWorld3D floats the body up at the same pace; out again, the walk / idle.
  const setSwimming = (enabled) => {
    const next = !!enabled;
    if (isSwimming === next) return isSwimming;
    if (next && (isDead || isMounted)) return false;
    isSwimming = next;
    if (next) {
      combatJumpRequest=null; airChainCarry=null; combatJumpAscent=false;
      isBusy = false; bowAttackAllowsMovement = false; busyResetAt = 0;
      jumpOffset = 0; jumpVelocity = 0; jumpPhase = null; jumpPhaseSeconds = 0;
      specialMoveTimer = 0; specialMoveVelocity = null; travelMove = null;
      externallyAirborne = false; resetAirWalk();
      queuedCombo = null; activeCombo = null; hold = null; // a charge held into the water lands nothing
      if (oneShotRef) oneShotRef.current = false;
    }
    previousMoving = false;
    idleStartedAt = null;
    if (!isDead && !isMounted) playState(movementStateFor(lastMovement), { force: true, fade: SWIM.blendSeconds });
    return isSwimming;
  };

  // Riding is posed by the mount's seat/grip runtime. Foot locomotion must
  // release its bone bindings before that runtime seats the rider.
  const setMounted = (enabled) => {
    if (enabled && isDead) return false;
    if (isMounted === !!enabled) return;
    isMounted = !!enabled;
    for (const action of new Set(Object.values(actions))) action.stop();
    releasePoseSnapshots();finishedCombo=null;
    blendTransition = null;
    currentState = null;
    isBusy = false;
    bowAttackAllowsMovement = false;
    busyResetAt = 0;
    jumpOffset = 0;
    jumpVelocity = 0;
    jumpPhase = null;
    jumpPhaseSeconds = 0;
    specialMoveTimer = 0;
    specialMoveVelocity = null;
    travelMove = null;
    externallyAirborne = false;
    resetAirWalk();
    pendingEquipmentTransition = null;
    previousMoving = false;
    idleStartedAt = null;
    queuedCombo = null;
    activeCombo = null;
    bowDrawn = false; bowLowerAt = null; legsBlend = 0; bowCarry = 0; pendingShots = 0; hold = null;
    if (oneShotRef) oneShotRef.current = false;
    if (!isMounted) handleMovement(lastMovement);
  };

  mixer.addEventListener('finished', (event) => {
    if (event.action !== actions[currentState]) return;
    if(kickContact?.action===event.action)sampleKickContact();
    if (isDeathState(currentState)) return;
    if (currentState === BOW_DRAW) { // fully drawn: hold it
      bowDrawn = true;
      if (!isBusy) handleMovement(lastMovement);
      return;
    }
    if (isIdleVariant(currentState)) {
      idleStartedAt = now();
      playState(standingIdle(), { force: true, fade: 0.2 });
      return;
    }
    // The mixer emits 'finished' inside mixer.update(), before world contact
    // dispatch. Do not replace a finishing swing (and lose its last contact)
    // until that frame's cue processing has had a chance to run.
    if (comboAction() === event.action) {
      finishedCombo={serial:activeCombo.serial,state:activeCombo.state};
      return;
    }
    // A jump's takeoff animation can end while the character is still
    // airborne. Landing, not the first finished clip, releases movement.
    if(jumpPhase)return;
    if (!LOOP_STATES.has(currentState)) resetBusy();
  });

  return {
    actions,
    bindClips,
    ChangeState: playMontage,
    PlayAnimation: playMontage,
    HandleMovement: handleMovement,
    HandleCombat: requestAttack,
    HandleJump: requestJump,
    HandleAirborne: setAirborneState,
    HandleDamage: requestHitReact,
    HandleDeath: requestDeath,
    revive,
    playOneShot: (name, speed = 1) => hasAction(name) ? playMontage(name, { timeScale: speed }) : requestAttack(name, speed),
    requestAttack,
    requestKick,
    pollKickContact: () => {sampleKickContact();const ready=kickContactReady;kickContactReady=false;return ready;},
    requestCrouch: () => false,
    requestDodge,
    requestHitReact,
    requestJump,
    requestDoubleJump, hasDoubleJumpAvailable,
    requestAirWalkAction,
    setAirWalkHeld,
    cancelAirWalk,
    resetAirWalkMotion:()=>{
      combatJumpRequest=null; airChainCarry=null; combatJumpAscent=false;
      if(queuedCombo?.jumpFollowup)queuedCombo=null;
      resetAirWalk();jumpOffset=0;jumpVelocity=0;jumpPhase=null;
      jumpPhaseSeconds=0;externallyAirborne=false;
      isBusy=false;busyResetAt=0;
    },
    getAirWalkState:()=>({...airWalk}),
    requestRoll,
    requestBlink,
    setAiming,
    setBlocking,
    setEquipmentContext,
    setAirborneState,
    setMounted,
    setSwimming,
    getIsSwimming: () => isSwimming,
    setGliding,
    getIsGliding: () => isGliding,
    getIsFalling: () => isFalling,
    requestWingsFromGlide,
    updateActionState: handleMovement,
    updateMotion,
    // Before the mixer's update: the bones the last frame's overlays wrote get the mixer's values back
    // (locomotionUnderlay restore: the mixer does not rewrite a bone whose clip value did not change).
    updateAnimation: (delta = 0) => { underlay?.restore(); continueWeaponCombo(); pumpWeaponCombo();
      if(finishedCombo){
        const settled=canSettleFinishedCombo(finishedCombo,activeCombo,{jumping:!!jumpPhase});
        finishedCombo=null;
        if(settled && comboAction() && isBusy) resetBusy();
      }
      updateHoldCharge(Math.max(0, Number(delta) || 0)); updateBowDraw(); advanceBlend(mixer.time + Math.max(0, Number(delta) || 0)); },
    // after mixer.update: the legs under a montage and the bow carried while running
    lateUpdate,
    // true while the bow is drawn (the arrow nocked and the string pulled), false otherwise; null without a bow
    getBowDrawing: () => {
      if (equipment.family !== 'bow') return null;
      const nockedFrom = (action) => 0.6 * (action?.getClip().userData?.nock || 0);
      if (currentState === BOW_HOLD) return true;
      if (currentState === BOW_DRAW) return (actions[BOW_DRAW]?.time ?? 0) >= nockedFrom(actions[BOW_DRAW]);
      const swing = comboAction();
      if (swing && (activeCombo.state === 'bowQuick' || activeCombo.state === BOW_SPIN_SHOT)) return swing.time >= nockedFrom(swing) && swing.time < (swing.getClip().userData?.hit ?? 0);
      return false;
    },
    // the state the weapon in hand should be gripped for: the running bow carry holds it like a drawn bow
    getWeaponState: () => (bowCarry > 0.5 ? BOW_RUN_CARRY : currentState || STATES.IDLE),
    // the walk / run / sprint the legs follow while moving (under a montage too); null standing still
    getGait: () => (lastMovement.moving && !isMounted ? gait : null),
    // the speed the body moves over the ground (m/s) and its world scale, from fusedLocomotionSync each moving frame
    setGroundSpeed: (speed, bodyScale) => {
      groundSpeed = Number(speed) > 0 ? Number(speed) : 0;
      if (Number(bodyScale) > 0) gaitBodyScale = Number(bodyScale);
    },
    // the speed the body really moves over the ground (world m/s, smoothed): the hybrid gaits' cadence follows it
    getMeasuredSpeed: () => measured.speed,
    // the hybrid gaits' band per family ('walk' | 'jog' | 'run'), for checks
    getPackGaitTier: (prefix) => packTier[prefix] || null,
    // the Archer and Dagger packs' walk and run loops (player/packRunCycles.mjs), under their own states; kept across
    // bindClips like the combo clips. Returns how many were taken.
    setPackGaitClips: (clipsByKey = {}) => {
      let taken = 0, replay = false;
      for (const [key, clip] of Object.entries(clipsByKey)) {
        if (!PACK_GAIT_STATES.includes(key) || !clip) continue;
        const old = actions[key];
        if (old?.getClip() === clip) continue;
        if (old && key === currentState) replay = true;
        if (old) { old.stop(); mixer.uncacheClip(old.getClip()); }
        extraClips[key] = clip;
        const action = mixer.clipAction(clip);
        action.enabled = true;
        action.setEffectiveWeight(1);
        actions[key] = action;
        taken += 1;
      }
      if (replay) { const state = currentState; currentState = null; releasePoseSnapshots();finishedCombo=null; blendTransition = null; playState(state, { force: true, fade: 0.16 }); }
      return taken;
    },
    // the executions' clips (combat/execution/executionClips.mjs), each under its own state (executionBow, executionDagger),
    // kept across bindClips like the combo clips; the world plays one with playMontage. Returns how many were taken.
    setExecutionClips: (clipsByKey = {}) => {
      let taken = 0;
      for (const [key, clip] of Object.entries(clipsByKey)) {
        if (!/^execution[A-Z]\w*$/.test(key) || !clip) continue;
        const old = actions[key];
        if (old?.getClip() === clip) continue;
        if (old) { old.stop(); mixer.uncacheClip(old.getClip()); }
        extraClips[key] = clip;
        const action = mixer.clipAction(clip);
        action.enabled = true;
        action.setEffectiveWeight(1);
        actions[key] = action;
        taken += 1;
      }
      return taken;
    },
    getLean: () => lean,
    // the gait blended in for a diagonal and its share
    getDiagonal: () => ({ ...diagonal }),
    // the step the legs take turning on the spot: its turn clip, time, weight, and the body's turn rate (rad/s)
    getTurnStep: () => ({ ...turnStep, rate: turnRate }),
    getMontageState: () => ({ legs: legsBlend, gait, phase: underlay?.getPhase() ?? null, weight: underlay?.getWeight() ?? 0,
      bowCarry, bowDrawn, bowLowering: bowLowerAt !== null }),
    setWeaponComboClips,
    getComboState,
    getWeaponComboTiming,
    // the retargeted packs' combos (weapons/unrealComboSegments.mjs): whether this body has a whole chain, and the active
    // segment's travel since the last call (model space)
    hasPackCombo: (kind) => !!WEAPON_COMBO_STATES[kind]?.every(hasAction),
    consumeRootMotion,
    // a switch mid-combo (weapons/weaponSwitchCombo.mjs; the sword too: weapons/weaponChainCombo.mjs): the steps a press of
    // `kind` now would carry over from another weapon's chain (Phantom Blade opens on the cut after them), or null
    comboCarryFor: (kind) => chainCarry(comboChain, kind, now()),
    getComboChain: () => ({ ...comboChain }),
    flushCombatJump,
    isAttackingForJump: () => (isBusy && (ATTACK_STATES.has(currentState) || !!comboAction())) || (comboChain.step > 0 && now() <= comboChain.until),
    hasBufferedCombatJump: () => !!combatJumpRequest && now() <= combatJumpRequest.until && !!comboAction() && activeCombo?.serial === combatJumpRequest.serial,
    hasCombatJumpFollowup: () => jumpAir() && ((!!airChainCarry && now() <= airChainCarry.until) || jumpPhase === 'takeoff'),
    setCombatJumpHooks: ({canJump, onJump} = {}) => {canCombatJump=typeof canJump==='function'?canJump:()=>true;onCombatJump=typeof onJump==='function'?onJump:()=>true;},
    interruptWeaponCombo,
    setDodgeCancel: (fn) => { worldDodgeCancel = typeof fn === 'function' ? fn : null; },
    pollComboEvents,
    // the number of the swing the latest accepted combo press will play (started now or buffered)
    getLastSwingSerial: () => lastSwingSerial,
    // hold to charge: the attack button let go; how a held swing ended (the world lands its damage with it); the
    // charge on screen (for the HUD)
    releaseCharge,
    getSwingCharge: (serial) => swingCharges.get(serial) || null,
    getHoldCharge: () => (hold ? { serial: hold.serial, held: hold.releasedAt === null, engaged: hold.engaged,
      heldMs: ((hold.releasedAt ?? now()) - hold.pressedAt) * 1000 } : null),
    getCurrent: () => isMounted ? 'mounted' : currentState || STATES.IDLE,
    // Read-only phase of the actual authored action. No changes to protected clip playback.
    getNetworkActionTiming:()=>{const a=actions[currentState];const d=a?.getClip()?.duration;if(isMounted||!(d>0))return null;return {phase:Math.min(1,Math.max(0,a.time/d)),phaseRate:Math.min(20,Math.max(0,a.getEffectiveTimeScale()/d))};},
    getIsAiming: () => isAiming,
    getIsBlocking: () => isBlocking,
    getIsCrouching: () => false,
    getJumpOffset:()=>jumpOffset,
    // The hover (player/jumpHover.mjs) the world runs for the jump and a fall from a ledge.
    setHover:(h)=>{hover=h||null;},
    // The bow-attack session's rising hops (see launchBowHop): true when the hop starts.
    launchBowHop,
    // While the jump is in the air: the ground it took off from (the world's reach rule), else null.
    getJumpReach:()=>jumpAir()?{takeoffY:jumpTakeoffY}:null,
    // Read-only, for the bow-attack session and the HUD: in the air (the jump, or a fall from a ledge), rising, falling
    // or hovering, for how long, and how much hover is left.
    getAirState:()=>{
      const h=hover?.state?.();
      const jumping=jumpAir();
      // the Halo Air Walk or wings own the height: no hover, no hop and no reach rule there
      const flying=externallyAirborne||isAirWalkInFlight(airWalk);
      return Object.freeze({
        airborne:jumping||isFalling||flying||!!h?.airborne,
        jumping,
        falling:isFalling,
        phase:h?.hovering?'hovering':jumping?(jumpVelocity>0?'rising':'falling'):isFalling?'falling':flying?'flying':null,
        vy:jumping?jumpVelocity:null,
        // m/s, + up: the jump's, a ledge fall's (as the world last gave it), 0 on the ground, null in Halo flight
        velocityY:jumping?jumpVelocity:isFalling?(h?.vy??null):flying?null:0,
        // the height over the ground under the body: the jump's; null where the world owns the height (a ledge fall, flight)
        heightAboveGround:jumping?jumpOffset:(isFalling||flying)?null:0,
        airSeconds:h?.airSeconds??0,
        hovering:!!h?.hovering,
        hoverSeconds:h?.hoverSeconds??0,
        hoverSecondsLeft:h?.hoverSecondsLeft??0,
        hoverAvailable:h?.hoverAvailable??true,
      });
    },
    // a swing or a shot is a montage over locomotion: the player keeps moving through it
    isMovementOverridden: movementOverridden,
    // The keys' ground velocity this frame (m/s, world x/z), from GameWorld3D every frame: a plain jump leaves with it and
    // steers by it in the air (player/jumpHover.mjs JUMP_TRAVEL). paused: something else moves the body this frame.
    setJumpTravelWish: (x = 0, z = 0, { paused = false } = {}) => {
      jumpTravelWish = { x: Number.isFinite(x) ? x : 0, z: Number.isFinite(z) ? z : 0 };
      jumpTravelPaused = !!paused;
    },
    // The plain jump's travel now (m/s, world x/z) while it carries the body, else null (read-only: the world's facing, QA)
    getJumpTravel: () => (jumpTravel && jumpAir() ? { ...jumpTravel } : null),
    has: hasAction,
    getDebugState: () => ({ currentState, ...lastMovement, isBusy, bowAttackAllowsMovement, isAiming, isBlocking, equipment: { ...equipment }, isMounted, isDead, specialMoveTimer,jumpPhase,jumpOffset,airWalk:{...airWalk} }),
  };
}
