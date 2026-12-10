import {quaternionHeading,remoteWeaponId} from './network/remoteVisualState.mjs';
import {describeRemoteAppearance} from './network/remoteAppearance.mjs';
import {useGameAvatar,useLowPolyKnightAutoEquip} from './useGameAvatar';
import {loadAvatarModel,applyPlayerAppearance,disposeAvatarModel} from '@/components/onboarding/avatarAssetRuntime';
import { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { Loader2 } from 'lucide-react';
import WorldTileEditor from '../worldTileEditor/WorldTileEditor';
import { describeWolfveilTile } from '../worldTileEditor/wolfveilTileCatalogue.mjs';
// The Wolfveil geometry is 1100m wide, then its market-at-spawn transform adds +70m Z.
const WOLFVEIL_TILE_BOUNDS = Object.freeze({ minX: -550, maxX: 550, minZ: -480, maxZ: 620 });
const ARENA_TILE_BOUNDS = Object.freeze({ minX: -37.5, maxX: 37.5, minZ: -37.5, maxZ: 37.5 });
import EnemyHealthBar from './EnemyHealthBar';
import { enemyHpMarkerVisibility, enemyHeadHeight } from './enemyHpPresentation.mjs';
const hpHeadBox = new THREE.Box3(); // measures a monster's height once, for its overhead marker
import { staminaOverlapsEnemy } from './hud/staminaHudPlacement.mjs';
import { shouldReleaseWorldTarget } from './combat/lockedTargetLifecycle.mjs';
import BossHeadHPTank from './hud/BossHeadHPTank';
import ThreadsStoryOverlay from './hud/ThreadsStoryOverlay';
import { createThreadsStoryRuntime } from './story/threads/threadsStoryRuntime.mjs';
import { createArenaCollisionRules } from './story/threads/dragonArenaIsolation.mjs';
import { createOwnerMonsterRuntime } from './monsters/ownerMonsterRuntime.mjs';
import { planAtlasOgreCamps, ATLAS_OGRE_CAMPS, OGRE_MESH_DETAIL } from './monsters/atlasOgreCamps.mjs';
import { simplifyModelMeshes } from './monsters/lowPolySkinned.mjs';
import { createFishSchools, atlasWaterAt } from './fish/fishSchools.mjs';
import { createMossburnCave } from './worlds/caves/mossburnCave.mjs';
import { createMixerThrottle } from './performance/mixerThrottle.mjs';
import { capObjectTextures } from './performance/textureCap.mjs';
import { installThreadsStoryQuests } from './story/threads/threadsQuestLog.mjs';
import { addQuestExperience } from './questXpPayout.mjs';
import { bindDragonPowerCharacter } from './story/threads/dragonPowerStore.mjs';
import QuestFloatingLabel from './QuestFloatingLabel';
import QuestDialogueBox from './QuestDialogueBox';
import FloatingDamageNumbers from './FloatingDamageNumbers';
import { setPlayerHUD, awardXP, getPlayerHUD, setHP, tickRegen, subscribePlayerHUD } from './playerHUDStore';
import { gainAXEBuddhaEssenceExperience } from './axe/progression/AXEElixirStore';
import { DEFAULT_PLAYER_STATS, computeDerivedStats, calculateHit } from './statsSystem';
import { getAXEEnemyStats } from './axe/balance/AXEPowerBudget';
import { QUEST_NPCS, QUESTS } from './questData';
import { getAXENPCQuestHandoff } from './axe/quests/AXENPCQuestHandoff';
import { acceptQuest, completeQuest, reportEnemyKill, reportQuestEvent, subscribeQuests, getQuestState } from './useQuestStore';
import { playActionSound, getActionSound, startLoopSound, stopLoopSound, getAllActionSounds } from './combatAudioStore';
import { createWaterSoundDirector, createWaterSoundPlayer } from './audio/waterSounds.mjs';
import { createLayeredWorldSoundscape } from './audio/LayeredWorldSoundscape.mjs';
import { createGameEventSoundBridge, setOutdoorNatureBed } from './audio/GameEventSoundBridge.mjs';
import { preloadActionSounds } from './combatAudioStore';
import { isInCombat } from './combatMusicController';
import { faceMoodsFor } from '@/components/onboarding/faceMoods';
import { setPlayerPosition } from './playerPositionStore';
import { MAP_SPAWN_POINTS, getRespawnPoint, getDefaultSpawnPoint, getSpawnPointById, activateCheckpointId } from './mapSpawnPoints';
import { findSafeNearbyRespawn, NEARBY_RESPAWN_ID } from './death/nearbyRespawnRules.mjs';
import { createWorldRespawnShrines, createInstancedRespawnShrines } from './death/WorldRespawnShrines';
import { ATLAS_RESPAWN_POINTS } from './death/atlasRespawnPoints.mjs';
import { MAP_TELEPORT_EVENT, mapTeleportPoints, mapTeleportRefusal } from './death/mapTeleport.mjs';
import { enemyKillExperience } from './killExperience.mjs';
import { nearestRespawnPoint, rankRespawnPoints } from './death/respawnChoices.mjs';
import { createPlayerDeathBody } from './death/playerDeathBody.mjs';
import { worldCheckpointStore } from './worldCheckpointStore';
import { getActiveId, getStorageUser } from './characterStorage';
import { CREATURE_MODEL_URL, CREATURE_ANIMATION_URLS } from './creatureAssets';
import { setBosses, updateBoss } from './bossStore';
import { createBossEncounterController } from './boss/BossEncounterController';
import { createBossCombatDialogue } from './boss/BossCombatDialogue';
import { spawnWorldBoss } from './boss/spawnWorldBoss';
import { createQuarryDragonBoss } from './boss/QuarryDragonAerialSlam';
import { updateBossMovement, projectBossHead } from './boss/updateBossMovement';
import { castLegacyTargetedAbility } from './legacyTargetedAbilities';
import CompanionMountHUD from './CompanionMountHUD';
import { getCompanionState, subscribeCompanion, setMounted, getEffectiveSpeedMultiplier } from './companionStore';
import { getActiveAXEMountSpeedMultiplier, getAXEMountFusionState, setAXEMountRiding, tickAXEMountRideActivity } from './axe/progression/AXEMountStore';
import { getCompanionProgression, subscribeCompanionProgression } from './companionProgressionStore';
import CompanionHealthBar from './CompanionHealthBar';
import PlayerNameTag from './PlayerNameTag';
import { base44 } from '@/api/base44Client';
import { getActiveCharacter } from './characterStore';
import { getCompanionById, createCompanionLoadingManager } from './companionData';
import { loadCompanionFolderClips } from './companionAnimationLoader';
import { prepareMountAnimationClips } from './character/mountAnimations.mjs';
import {createFactionThreeMountRig,isFactionThreeMount} from './character/factionThreeMountRig.mjs';
import {createFactionThreeFacingFrame} from './character/factionThreeMountFacing.mjs';
import { createMountedRiderPose } from './player/mountedRiderPose.mjs';
import { createMountedWeaponPresentation } from './player/mountedWeaponPresentation.mjs';
import { createEquippedBowGLBPresentation } from './player/equippedBowGLBPresentation.mjs';
import { createPlayerWeaponRuntime } from './weapons/playerWeaponRuntime.js';
import { getAscensionAuraPreview } from './progression/previewMaxMode';
import { createPlayerWeaponSummon } from './weapons/playerWeaponSummon.js';
import { RIGHT_CLICK, resolveRightClickAction, createSwordStance, weaponStyleMultiplier, basicMeleeComboKind,
  isLongBlade, SWORD_STANCE, BASIC_MELEE_COMBOS } from './player/weaponRightClick.mjs';
import { createWeaponEnchantVfx } from './enchantVfx/weaponEnchantVfx.js';
import { createEnchantPercentCache } from './enchantVfx/enchantVisualState.js';
import { inferAXEMasteryWeaponId } from './axe/weapons/AXEWeaponIdentity';
import { getAbilityState, tickCooldowns as tickLegacyAbilityCooldowns, startCooldown as startLegacyAbilityCooldown, clearTarget, updateTargetHP, ABILITY_DEFINITIONS } from './abilityStore';
import { getLoadout, cycleSkillPreset, startCooldown as startSkillCooldown, tickCooldowns as tickSkillCooldowns } from './skills/loadoutStore';
import { castSkill } from './skills/skillExecutor';
import { getSkillById } from './skills/skillRegistry';
import { getSkillMasteryLevel } from './skills/skillMasteryStore';
import { isChargeableCombatSkill, getSkillChargeStatus, canAcceptFinisherChain, skillCombatFamily } from './combat/ChargedSkillRules';
import { createKillFlowCounter, isKillFlowCastEligible } from './combat/KillFlowCounter.mjs';
import { AXE_AOE_CHANNEL, isAOEChannelUnlocked } from './combat/ContinuousAOERules.mjs';
import { pickForwardCombatTargets } from './combat/FreeAimCombatTargets';
import { meleeSwingWeapon, pickMeleeSwingTargets } from './combat/meleeSwingVolume.mjs';
import { createPhantomBladeRuntime } from './combat/phantomBlade/phantomBladeRuntime.mjs';
import { createAirJuggle } from './combat/airJuggle.mjs';
import { packDodgePlan } from './player/packDodgeTiming.mjs';
import { loadPackRunCycles } from './player/packRunCycles.mjs';
import { BOW_PVE_RANGE, selectCameraBowTarget, selectLockedBowAbilityTarget, cameraBowImpactPoint } from './combat/BowCameraAim.mjs';
import { getBowChargeStatus, applyBowImpactDamage, BOW_ARROW_ON_RELEASE_FRAME, bowReleaseContactIndex } from './combat/ArcheryChargeRules.mjs';
import { holdChargeMultiplier, holdChargeStatus, isChargePassiveMaxed } from './combat/HoldChargeRules.mjs';
import { getWeaponLevel } from './progression/weaponMasteryStore';
import { MASTERY_MAX_LEVEL } from './progression/weaponSynergyData';
import { shouldUseBowAimingLocomotion } from './player/BowMovementRules.mjs';
import { createGame3DBowAimVisuals, BOW_SHOT_VISUALS } from './vfx/Game3DBowSpiritBird.mjs';
import { createBowCinematic } from './player/bowCinematicCamera.mjs';
import { createBowManifestationRuntime } from './player/bowManifestationRuntime.mjs';
import { bowDanceInput } from './combat/bowHopCombo.mjs';
import { BOW_PRACTICE_DEFAULTS, bowPracticeTuning, createBowPracticeDummy } from './combat/bowPractice.mjs';
import { createBowSpiritVfx } from './vfx/Game3DBowSpiritVfx.mjs';
import { tickActiveEffects, disposeActiveEffects } from './vfx/activeEffects.mjs';
import { createEffectLightPool } from './vfx/effectLightPool.mjs';
import { SKILL_TYPE } from './skills/skillTypes';
import { getPlayerHUD as getHUDForSkill } from './playerHUDStore';
import { tickCompanionCooldowns } from './companionAbilityStore';
import { processCompanionAbilityPress } from './companionAbilityHandler';
import { processMagicCasts, magicMoveScaleOf } from './skills/magic/magicWorldRuntime.mjs'; // Arcana spells
import { tickFusion } from './fusionStore';
import { handleCompanionKey } from './companionKeyHandler';
import { applyFusionEffects } from './applyFusionEffects';
import { tickCompanionAutoCombat, resetCompanionAutoCombat } from './companionAutoCombat';
import { createRemotePlayersManager } from './RemotePlayersManager';
import { createEchoGestureRuntime } from './social/echoGestureRuntime';
import { createRemoteCompanionManager } from './RemoteCompanionManager';
import { CompanionAISystem } from './ai/CompanionAISystem';
import { createCompanionCameraFade } from './ai/CompanionCameraFade.mjs';
import { planSelectedAbility, SELECTED_ABILITY_RANGES } from './combat/SelectedAbilityApproach.mjs';
import {
  combatEnemyProfile, enemyHomeDistance, horizontalDistance,
  shouldEnemyEngage, planEnemyStrike, isWithinEnemyStrike, enemyPursuitVector,
} from './ai/EnemyCombatIntelligence';
import { createEnemyAttackTelegraphs } from './ai/EnemyAttackTelegraphs';
import { CombatSystem } from './combat/CombatSystem';
import { emitRegularBattleActivity, BOSS_MUSIC_STARTED, BOSS_MUSIC_STOPPED } from './audio/regularBattleMusic.mjs';
import { createCombatActionQueue, basicAttackCooldown } from './combat/CombatActionQueue';
import { addDamageFeedback, feedbackKindFromStrike } from './combat/CombatFeedback';
import { createCombatImpactFeedback } from './vfx/CombatImpactFeedback';
import { createDuelDefenseFeedback } from './vfx/DuelDefenseFeedback';
import { createCombatWeaponTrails } from './vfx/CombatWeaponTrails';
import { createGlassImpactEffects, createCutDirectionSampler } from './vfx/glass/clearGlassImpact.mjs';
import { createSumiInkEffects } from './vfx/sumiInk/sumiInkEffects.js';
import { listenForSumiInkHits } from './vfx/sumiInk/sumiInkWorldHits.js';
import { inkWeaponFor } from './vfx/sumiInk/sumiInkPalette.mjs';
import { createWeaponComboBinder } from './weapons/weaponComboBinder.js';
import { loadWeaponClipPack } from './weapons/weaponClipPack.mjs';
import { loadUnrealComboSegments } from './weapons/unrealComboSegments.mjs';
// executions (owner 2026-12-05): an enemy at 20% HP or less, F, the weapon's execution, extra XP (docs/game3d/EXECUTIONS_20261205.md)
import { EXECUTION, EXECUTION_MOVES, executionMoveFor, pickExecutionTarget, executionBonusXp, executionHoldPoint, createExecutionRuntime, planBowExecutionLanding } from './combat/execution/executionRules.mjs';
import { loadExecutionClips } from './combat/execution/executionClips.mjs';
import { swordSkillComboKind, weaponSkillComboKind } from './weapons/weaponComboClips.js';
import { canSpendCombatResource, spendCombatResource, tickCombatResources, resetCombatResources, getCombatResources } from './combat/combatResourcesStore';
import { selectCombatSwingSound, selectCombatImpactSound, AUTHORED_SKILL_SOUNDS } from './combat/CombatSoundRouter';
import { AbilitySystem } from './skills/AbilitySystem';
import { ENEMY_SPAWNS } from './enemySpawnConfig';
import {selectWolfveilGroundedEnemySpawns} from './wolfveil/WolfveilEnemySpawns.mjs';
import {createWolfveilZombieHordeRuntime} from './wolfveil/WolfveilZombieHordeRuntime.js';
import {zombieAttackLevel} from './wolfveil/WolfveilZombieCamps.mjs';
import {questTestRuntimeActive} from './threeroads/questTestRuntime.mjs';
import {WOLFVEIL_ADMIN_C1_MODEL,WOLFVEIL_ADMIN_C1_ANIMATIONS} from './wolfveil/WolfveilEnemyAssets.mjs';
import { createSharedSkinnedFBXSpawner } from './performance/SharedSkinnedFBXSpawner.mjs';
import { broadcastEnemyKill } from './enemyRespawnManager';
import PlayerInteractionMenu from './PlayerInteractionMenu';
import { handleMiddleClick } from './middleClickHandler';
import VoiceMicIndicator from './VoiceMicIndicator';
import { useProximityVoiceController } from './useProximityVoiceController';
import { handleVoiceToggle, attachMicErrorListener } from './handleVoiceToggle';
import { getRunMultiplier } from './runSkillStore';
import { tickBuffs, absorbShield } from './skills/buffCompat';
import { getWeaponMoveSpeedMult } from './weaponClassCombatHelpers';
import { getAXEAttackSpeedMult, resolveAXEHeroStrike, resolveAXEStrikeOnHero } from './axe/combat/AXEStrikeRuntime';
import { getActiveWeaponPath } from './weaponClassBuffStore';
import { pvpFailureMessage, validateLockedPvpTarget } from './pvpCombatRules';
import { getActiveWeaponId } from './progression/weaponMastery/WeaponScalingPipeline';
import { getActiveEquippedAXEWeapon } from './axe/equipment/AXEEquipmentInventoryStore';
import { getAXEWeaponLegacyEchoDamage } from './axe/equipment/AXEWeaponLegacyForge';
import { reportWeaponHit, reportWeaponKill } from './progression/weaponMastery/WeaponMasteryEngine';
import { getTitleState, recordTitleKill, subscribeTitles } from './progression/titleStore';
import { creditEarnedEnergyKill } from './axe/services/AXEEarnedEnergyStore';
import { getHaloState, subscribeHalo } from './progression/haloStore';
import { getWingsState, subscribeWings } from './progression/wingsStore';
import {getHaloFlightProfile,HALO_FLIGHT_RULES} from './player/haloWingFlightRules.mjs';
import { createAXEMountFusionVisualRuntime } from './axe/progression/AXEMountFusionVisualRuntime';
import { createAXEAscensionVisualRuntime } from './axe/progression/AXEAscensionVisualRuntime';
import { createAXEArmorEquipSync } from './axe/equipment/AXEArmorEquipSync';
import { createAXEAscendedGearVisualRuntime } from './axe/equipment/AXEAscendedGearVisualRuntime';
import { createAXESeraphicCapeRuntime } from './axe/equipment/AXESeraphicCapeRuntime';
import { bankAXEAscensionDamage, getAXEAscensionProfile, getAXEAscensionBowDamageMult, getAXEAscensionBowRangeMult } from './axe/progression/AXEAscensionStore';
import { createAuthoredSpiritualWearables, authoredWingFlightMode, AUTHORED_SPIRITUAL_SHADERS_REQUIRE_WEBGL } from './spiritual/authoredSpiritualWearables.mjs'; import { addGold } from './shop/shopStore'; import { dispatchRogueAttack } from './rogueAttackBridge';

// GameWorld3D — constants & enemy tier table live in ./gameWorldConfig.js.
import { xpForLevel, pickTier, getEnemyTierByName,
  ARCHER_URL, ANIMATION_URLS,
  DEATH_FADE_DELAY, WALK_SPEED, RUN_SPEED, ROT_SMOOTH, BLEND,
  ENEMY_SPEED, ENEMY_WALK_TIME, ENEMY_IDLE_TIME, ENEMY_WANDER_RADIUS,
  NPC_INTERACT_RANGE, ENEMY_ATTACK_RANGE, RANGED_ATTACK_RANGE, PLAYER_INVUL_AFTER_HIT,
} from './gameWorldConfig';
import { attachContextGuard } from './webglContextGuard';
import { createInkWashLook, resolveInkLevel, resolveInkPalette, readGraphicsSettings } from './render/inkWashLook';
import {createGame3DRenderFramePacer} from './performance/Game3DFramePacing.mjs';
import {readCloneGPUProfile,rendererPixelRatioLimit} from './performance/AdaptiveGraphics.mjs';
import {game3dEfficiencyTighten,readGame3DGpuHints,game3dGpuContextAttributes,
  createGame3DWebGLContext,describeGame3DGpu,describeGame3DGpuAdapter} from './performance/Game3DGpuEfficiency.mjs';
import {chooseSceneRendererFor,rememberRendererFailure} from '@/lib/rendererBackendChoice.mjs';
import {createWorldDrawWatchdog,nextWebGLRecoveryStep,recoveryAttemptOf,withRecoveryAttempt} from './render/liveRendererRecovery.mjs';
import {isRecoverableWebGPUPipelineError} from './render/recoverableWebGPUPipelineError.mjs';
import {createWebGPUSceneRenderer,destroySceneRenderer,onSceneDeviceLost,precompileSceneObjects,waitForSceneRenders} from '@/lib/webgpuSceneRenderer.js';
import {GAME3D_DISPLAY_SETTINGS_EVENT,readGame3DDisplaySettings,
  game3DResolutionTarget,readGame3DRendererViewport,publishGame3DActualFramebuffer}
  from './performance/Game3DDisplaySettings.mjs';
import {game3dWorldGraphicsBudget} from './performance/Game3DWorldGraphicsBudget.mjs';
import {activateCloneUltraWorldGraphics} from './game3dPauseMenuModel.mjs';
import {isInsideMeadowCircle,meadowGroundHeight}
  from './wolfveil/WolfveilMeadowField.mjs';
import { buildGrassEnvironment } from './buildGrassEnvironment';
import {isPlatformRegion,createTemporaryPlatform,insidePlatform,clampPlatformPosition,PLATFORM_EDGE} from './worlds/temporaryPlatform.mjs';
import {createFallenSky2Runtime} from './worlds/fallenSky2/atlasRuntime.mjs';
import {createFS2NativeDungeon} from './worlds/fallenSky2/nativeDungeon.mjs';
import {FS2_WATER,FS2_OVERWORLD,stepFS2Vortex,fs2ReturnLanding} from './worlds/fallenSky2/vortexTravel.mjs';
import {isLocalDungeonRegion,isRaidRegion,RAID_TRAVEL_SOURCES} from './worlds/raids/raidRegions.mjs';
import {createRaidDungeon} from './worlds/raids/raidDungeons.mjs';
import {createDungeonBossEncounter} from './encounters/dungeonBossEncounter.mjs';
import {createEntranceExitFor} from './encounters/dungeonEntranceExit.mjs';
import {mossburnGuardianDef} from './encounters/dungeonBossRoster.mjs';
import {FALLEN_SKY_PLAY_REGION,FALLEN_SKY_PLAY_START,
  FALLEN_SKY_PLAY_CHUNK_METERS,isFallenSkyPlayRegion,isInsideFallenSkyPlayBounds,
  isFallenSkyPlayFootprintBlocked,collectFallenSkyPlayBlockers}
  from './worlds/fallenSkyAssets/playWorld.mjs';
import {createOwnerAtlasRuntime,ownerAtlasStart,isInsideOwnerAtlasBounds} from './worlds/fallenSkyAtlas/ownerAtlasRuntime.mjs';
import {isOwnerAtlasMapEnabled} from './worlds/fallenSkyAtlas/atlasMode.mjs';
import {createAtlasStormRuntime} from './worlds/fallenSkyAtlas/storms/atlasStormRuntime.mjs';
import {createOwnerLagoonVortex} from './worlds/fallenSkyAtlas/vortex/ownerLagoonVortex.mjs';
import {stepAtlasWhirlpool} from './worlds/fallenSkyAtlas/vortex/atlasVortexTravel.mjs';
import {createOwnerSandPit} from './worlds/fallenSkyAtlas/vortex/ownerSandPit.mjs'; // the desert's way down into the Sand-Fall Cavern
import {createAtlasWindGlider,ATLAS_WIND} from './worlds/fallenSkyAtlas/vortex/windGlider.mjs';
import {createSkylandFeatures} from './worlds/fallenSkyAtlas/skylands/skylandFeatures.mjs';
import {createSkylandBosses} from './encounters/skylandBosses.mjs';
import {createWolfveilVillage,createWolfveilCaveDestination} from './wolfveil/WolfveilScene';
import {WOLFVEIL_CAVES_REGION,createWolfveilDungeonPortals} from './wolfveil/WolfveilDungeonPortals.js';
import {createWolfveilAreaLoader} from './wolfveil/streaming/WolfveilAreaLoader.mjs';
import {WOLFVEIL_AREA_PORTALS} from './wolfveil/streaming/WolfveilAreaPortalPlan.mjs';
import {wolfveilAreaAtWorld,wolfveilAreaInfo} from './wolfveil/streaming/WolfveilFiveAreaPlan.mjs';
import {wolfveilGateTravel,wolfveilGatePush} from './wolfveil/streaming/WolfveilGateTravel.mjs';
import {wolfveilAreaScenesEnabled,keepInWolfveilArea} from './wolfveil/streaming/WolfveilAreaScenes.mjs';
import {createWolfveilAreaScope} from './wolfveil/streaming/WolfveilAreaClip.mjs';
import {WOLFVEIL_WHOLE_TERRAIN} from './wolfveil/WolfveilTerrainAreaStream.mjs';
import {MeshBVH} from 'three-mesh-bvh';
// Torii gates + gate-only veils replace the decorative light arches of
// ./wolfveil/WolfveilAreaPortals (kept: swap the constructor back to undo).
import {createWolfveilAreaGates} from './wolfveil/WolfveilAreaGates';
import {createWolfveilAreaCrossingMist} from './wolfveil/streaming/WolfveilAreaCrossingMist';
// Natural-zone streaming prototype (Phase B). OFF unless ?naturalZones=1 or
// localStorage game3d.naturalZones=1; the five-area loader stays the rollback.
import {createWolfveilNaturalZones,collectWolfveilSurfaceRoots} from './wolfveil/zones/WolfveilNaturalZones.js';
import {wolfveilNaturalZonesEnabled} from './wolfveil/zones/WolfveilNaturalZoneFlag.mjs';
import {GAME3D_PLATFORM_GRAPHICS_EVENT,bootGame3DPlatformGraphics} from './performance/Game3DPlatformGraphics.mjs';
import {createWolfveilAmbientBirds} from './wolfveil/ambient/WolfveilAmbientBirds.mjs';
import {createVortexLakeLandmark} from './wolfveil/VortexLakeScene.mjs';
import {loadClassicWolfveilSuigenAccents} from './worlds/WolfveilSuigenReuseAssets.mjs';
import {saveWolfveilWorldVariant,WORLD_VARIANT_CLASSIC,
  WORLD_VARIANT_EVENT,WORLD_VARIANT_STATUS_EVENT}
  from './worlds/WolfveilWorldVariants.mjs';
import {VORTEX_LAKE} from './wolfveil/VortexLakeLayout.mjs';
import {installWolfveilArtisanTown} from './wolfveil/WolfveilArtisanTownScene.mjs';
import WolfveilArtisanShopPanel from './wolfveil/WolfveilArtisanShopPanel';
// The gated towns' life (owner 2026-12-07): houses to walk into, homes and land to buy, townspeople's days.
import { installTownLife } from './worlds/fallenSkyAtlas/towns/townLife.mjs';
import { sweepTownWalk } from './worlds/fallenSkyAtlas/towns/townHouses.mjs';
import { townPropertyStore } from './worlds/fallenSkyAtlas/towns/townPropertyStore';
import TownPropertyPanel from './worlds/fallenSkyAtlas/towns/TownPropertyPanel';
import {WOLFVEIL_PLAYER_TOWN_SPAWN,wolfveilQuestNpcSpot,insideWolfveilImportedTown} from './wolfveil/WolfveilImportedTownLayout.mjs';
import {createWolfveilLivingMeadow} from './wolfveil/WolfveilLivingMeadow';
import {createWolfveilLivingSumiEMaterials} from './wolfveil/WolfveilLivingSumiEMaterials.mjs';
import { insideWolfveilClientGround } from './wolfveil/WolfveilTravelSafety.mjs';
import {wolfveilIsProtectedSWTile} from './wolfveil/WolfveilSWQuarterQuality.mjs';
import { findWorkflowSpawn } from './workflow/workflowDestinations.mjs';
import {
  initialPlayerAnimationClips, loadPlayerAnimationClips,
  createUnrealAnimationMontagePlayer, listUnrealMontageClips, listUnrealMontageSets, loadUnrealMontageClip,
} from './player/playerAnimationLibrary';
import { syncFusedLocomotion } from './player/fusedLocomotionSync';
import { createLunaDashboardPlayerController as createPlayerAnimationController } from './player/LunaDashboardPlayerController';
import { CorePlayerStateMachine } from './player/CorePlayerStateMachine';
import { CoreAnimationController } from './player/CoreAnimationController';
import AnimationPreviewPanel from './animation-preview/AnimationPreviewPanel';
import { PlayerCameraSystem } from './player/PlayerCameraSystem'; import { OTS_AIM, createOTSAimState, applyOTSAimFacing } from './player/otsAim.mjs'; import { createOTSCameraColliders } from './player/otsCameraColliders.mjs'; import { updateOTSAimFrame } from './player/otsAimRuntime'; import OTSAimReticle from './hud/OTSAimReticle';
import { holdsFacing, travelAngle, createStrafeDirection, faceYaw, cameraForwardYaw } from './player/strafeLocomotion.mjs';
import { createHover, jumpMoveBlocked } from './player/jumpHover.mjs';
import { planAirBlink } from './player/airBlinkDodge.mjs';
import { TEXT_FIELD_SELECTOR, createGameKeyboardFocus } from './player/gameKeyboardFocus.mjs';
import { createGame3DWorldEntryCamera } from './player/Game3DWorldEntryCamera.mjs';
import { createEntryBackdropHold } from './player/game3dEntryBackdropHold.mjs';
import { nextWorldBuild } from './player/game3dWorldBuildKey.mjs';
import { isCharacterDetailVariant } from '@/lib/characterModelOverrides';
import { keepSharedMorphGeometry } from './player/sharedMorphGeometry.mjs';
import {
  GAME3D_GAME2_CAMERA,applyGame3DGame2MouseLook,
  applyGame3DGame2ArrowLook,game3dGame2Zoom,
} from './player/Game3DGame2Camera.mjs';
import { createAvatarDrawCalls } from './player/avatarDrawCalls';
import { createWorldEnvironmentSystem } from './WorldEnvironmentSystem';
import { createWeatherSystem } from './weather/weatherSystem.mjs';
import { createNatureSoundscape } from './audio/natureSoundscape.mjs';
import { altitudeHearing, atlasSurfaceAt, atlasStreamLevels, buildAtlasNatureIndex, createNatureDirector, skyLandKeyAt, BIOME_BIRDS } from './audio/atlasNatureSounds.mjs';
import { biomeAt as atlasBiomeAt, biomeWeights as atlasBiomeWeights } from './worlds/fallenSkyAtlas/landscaping/atlasBiomeLandscape.mjs';
import { SKYLAND_PLACES } from './worlds/fallenSkyAtlas/skylands/atlasSkylands.mjs';
import { createCharacterReadabilityLights } from './CharacterReadabilityLights';
import { getCharacterDodge, getCharacterPlanarVectors, getInputDodge, getPlanarBasisFromYaw } from './player/characterDodgeVector';
import { DODGE_TRAVEL, dodgeTravelStep } from './player/dodgeMoves.js';
import { dodgeTravelDistance, DODGE_DURATION_MULTIPLIER } from './player/dodgeMontage.mjs';
import { game3dInputKey, game3dMoveAxes } from './player/Game3DMovementInput.mjs';
import { recordGame3DCombatEvent } from './combat/Game3DCombatLog.mjs';
import { AXE_CLICK_TO_MOVE_CONFIG, classifyAXEClick, createAXEClickToMove } from './axe/player/AXEClickToMove';
import { createAXEClickToMoveMarker, pickAXEClickToMoveGround } from './axe/player/AXEClickToMoveScene';
import { isAXEClickToMoveEnabled } from './axe/player/AXEControlSettingsStore';
import { BLINK_DODGE, BLINK_DODGE_ANIM, createBlinkDodge, createDirectionalDodgeTapTracker,
  planBlinkDestination } from './player/game3dBlinkDodge.mjs';
import { createBlinkDodgeVfx } from './vfx/Game3DBlinkDodgeVfx.mjs';
import { createPlayerSwimState, createSwimNotice, SWIM } from './player/playerSwimState.mjs';
import { createUnderwaterView } from './player/underwaterView.mjs';
import { readGame3DKeybinds, game3dActionForCode, game3dBindingLabel, game3dMouseCode } from './player/Game3DKeybinds.mjs';
import { createPlayerGlide } from './player/playerGlide.mjs';
import { createGliderProp } from './player/gliderProp.mjs';
import { createWaterSurfaceIndex } from './axe/world/game3dWaterSurface.mjs';
import { createPlayerMomentGestures } from './player/playerMomentGestures.mjs';
import { createSkillUseBurst, createSkillUseBurstLight, createLevelUpCelebration, skillBurstColor } from './vfx/playerMomentEffects.jsx';
import { createMountFlightController, MOUNT_FLIGHT } from './character/mountFlight.mjs';
import WorldEnvironmentHUD from './WorldEnvironmentHUD';
import { getDetroitWeather } from '@/functions/getDetroitWeather';
import { createPlayerCastLight, createPlayerCastLightBeam } from './vfx/playerCastLightBeam';
import { createQuestEnemySpawner } from './questEnemySpawner';
import { spawnLivingQuestNPC } from './npc/spawnLivingQuestNPC';
import {loadAXEQuestNPCVisual} from './npc/axeAnimatedQuestNpcGLB.mjs';
import LivingQuestWorldOverlay from './npc/LivingQuestWorldOverlay';
import { grantQuestReward } from './questRewards';
import QuestRewardToast from './QuestRewardToast';
import Game3DLunarNotifications from './notifications/Game3DLunarNotifications';
import { createAXEServiceStationRuntime } from './axe/services/world/AXEServiceStationRuntime';
import { getAXEDungeonState, getAXEDungeonCheckpointPosition } from './axe/dungeons/AXEDungeonStore';
import { WOLFVEIL_ROUTES, WOLFVEIL_SITES, wolfveilDistanceToRiver, wolfveilRouteClearance } from './wolfveil/WolfveilLayout';
import { wolfveilLandscapeAllowsTallGrass } from './wolfveil/WolfveilLandscapeDesign.mjs';
import { createGame3DWaterContact } from './axe/world/Game3DWaterContact';
import { LUNAR_CAVE_REGION, LUNAR_CAVE_ENTRANCE, LUNAR_CAVE_TRAINING_SPAWNS, LUNAR_CAVE_WATER_END } from './dungeons/LunarCaveLayout.mjs';
import { shouldRejectCaveGroundStep } from './dungeons/CaveRimSafety.mjs';
import { createLunarMountainEntrance, createLunarCaveDungeon } from './dungeons/LunarCaveScene';
import { ASTRAL_DUNGEON_REGION, ASTRAL_DUNGEON_ENTRANCE, ASTRAL_MONSTER_SPAWNS } from './dungeons/AstralDungeonLayout.mjs';
import { createAstralDungeon, createAstralMountainGate } from './dungeons/AstralDungeonScene';
import { clearLunarCaveMapEnemies, publishLunarCaveMapEnemies } from './dungeons/LunarCaveMapStore.mjs';
import { clearWolfveilLiveMap, publishWolfveilLiveMap } from './hud/WolfveilLiveMapStore.mjs';
import { clearFallenSkyLiveMap, publishFallenSkyLiveMap } from './hud/fallenSkyLiveMapStore.mjs';
import Game3DLowGraphicsNotice from './performance/Game3DLowGraphicsNotice';
const mapHeadingScratch = new THREE.Vector3(); // the body's facing for the map arrows

const showCombatNotice = (text) => {
  if (!text || /\bstamina\b/i.test(String(text)) || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('skillActivatedToast', { detail: { text } }));
};

// executions (combat/execution): each move's player state, and the axis the hero turns about to face the enemy
const EXECUTION_MOVES_STATE = Object.freeze(Object.fromEntries(Object.entries(EXECUTION_MOVES).map(([m, def]) => [m, def.state])));
const EXECUTION_UP = new THREE.Vector3(0, 1, 0);

export default function GameWorld3D(props) {
  const [recoveryReason, setRecoveryReason] = useState(null);
  return <GameWorldScene key={recoveryReason || 'preferred'} {...props}
    recoveryReason={recoveryReason} onRendererFailure={setRecoveryReason}/>;
}

function GameWorldScene({recoveryReason,onRendererFailure,region='wolfveil',worldArea='town',portalLanding=null,initialWorkflowTarget=null,workflowAllowed=false,portalReturn=false,portalSpawnAtGate=false,entryCinematic=false,entryMode=false,entryPreviewMode='start',resumeCheckpoint=null,animationPreview=false} = {}) {
  const avatarConfig=useGameAvatar({entryMode});
  useLowPolyKnightAutoEquip(!entryMode);
  const appearanceRef=useRef(avatarConfig);appearanceRef.current=avatarConfig;
  const appearanceNetworkKey=JSON.stringify(describeRemoteAppearance(avatarConfig));
  useEffect(()=>{if(entryMode)return;const descriptor=JSON.parse(appearanceNetworkKey);window.__fallenSkyLocalAppearance=descriptor;return()=>{if(window.__fallenSkyLocalAppearance===descriptor)delete window.__fallenSkyLocalAppearance;};},[entryMode,appearanceNetworkKey]);
  // The world is built once per mount. A new body chosen on the character screens is swapped into the running
  // world (swapPlayerAvatarRef, set by the world effect) instead of rebuilding the whole world around it, which
  // froze WebGPU pages for about 34 s after Create character. A body change during play rebuilds as before.
  const swapPlayerAvatarRef=useRef(null);
  const worldBuildRef=useRef({key:0,url:avatarConfig.model_url});
  // Graphics Low/Medium <-> High/Ultra, or putting the Knight costume on/off, only trades files on the same rig
  // (lib/characterModelDetail.mjs): swap the actor, never rebuild the world.
  worldBuildRef.current=nextWorldBuild(worldBuildRef.current,avatarConfig.model_url,
    {entryMode,canSwap:!!swapPlayerAvatarRef.current,
      detailSwap:isCharacterDetailVariant(worldBuildRef.current.url,avatarConfig.model_url)});
  const worldBuildKey=worldBuildRef.current.key;
  // This flag is read by the existing WebGL loop without destroying its scene
  // when character selection gives way to playable world control.
  const entryModeRef=useRef(entryMode);entryModeRef.current=entryMode;
  const entryPreviewModeRef=useRef(entryPreviewMode);entryPreviewModeRef.current=entryPreviewMode;
  const containerRef = useRef(null);
  const modelRef = useRef(null);
  const checkpointTeleporterRef = useRef(null);
  const checkpointOwnerRef = useRef('');
  const [loading, setLoading] = useState(true);
  const [animationPreviewRuntime, setAnimationPreviewRuntime] = useState(null);
  // Manual clone-only GLB / pure-source exporter status. No auto-downloads.
  const [mapExportState,setMapExportState]=useState('idle');
  const [mapExportError,setMapExportError]=useState('');
  // Buddha Essence tracks real local combat activity. The same character-scoped
  // store supplies the Spiritual UI and permanent stat allocations; no XP is
  // awarded by opening the menu, passive regeneration or idle ticks.
  useEffect(() => {
    let previous = getPlayerHUD();
    let worldReady = false;
    const onWorldReady = () => { previous = getPlayerHUD(); worldReady = true; };
    window.addEventListener('gw3dSceneReady', onWorldReady);
    const unsubscribe = subscribePlayerHUD(current => {
      const last = previous;
      // Claim this snapshot first: awarding Essence recomputes the HUD, and that
      // nested notification must compare against the value just seen, not re-award.
      previous = current;
      if (!worldReady || !last) return;
      if (Number(current?.hp) < Number(last.hp) && Number(current?.maxHP) === Number(last.maxHP) && Number(current.hp) > 0) {
        gainAXEBuddhaEssenceExperience('vitality', Math.max(1, Math.min(8, Math.ceil((last.hp - current.hp) / 25))));
      }
      if (Number.isFinite(Number(current?.chi)) && Number.isFinite(Number(last.chi)) && Number(current.chi) < Number(last.chi)) {
        gainAXEBuddhaEssenceExperience('spirit', Math.max(1, Math.min(8, Math.ceil((last.chi - current.chi) / 15))));
      }
    });
    return () => {
      unsubscribe();
      window.removeEventListener('gw3dSceneReady', onWorldReady);
    };
  }, []);

  const [envSystem, setEnvSystem] = useState(null);
  const [activeDialogue, setActiveDialogue] = useState(null); // { name, text }
  const [armorLayerError,setArmorLayerError]=useState('');
  useEffect(()=>{
    const handle=e=>setArmorLayerError(e.detail?.error||'');
    window.addEventListener('game3dArmorRenderStatus',handle);
    return ()=>window.removeEventListener('game3dArmorRenderStatus',handle);
  },[]);
  // Boss encounter — suppresses quest NPCs + gates boss music/dialogue while active.
  const [questNPCSuppressed, setQuestNPCSuppressed] = useState(false);
  const [nearbyNPC, setNearbyNPC] = useState(null);
  const [nearbyTownResident, setNearbyTownResident] = useState(null);
  const [nearbyArtisanShop, setNearbyArtisanShop] = useState(null);
  const [activeArtisanShop, setActiveArtisanShop] = useState(null);
  const nearbyArtisanShopRef = useRef(null);
  // A town house or building plot's deed (towns/TownPropertyPanel.jsx), opened with E at its door or on its ground.
  const [townPropertyId, setTownPropertyId] = useState(null);
  const townLifeRef = useRef(null);
  useEffect(() => {
    const open = event => { if (event.detail?.id) setTownPropertyId(event.detail.id); };
    window.addEventListener('game3dTownPropertyOpen', open);
    return () => window.removeEventListener('game3dTownPropertyOpen', open);
  }, []);
  useEffect(() => {
    const open = event => {
      const id = event.detail?.shopId;
      if (['blacksmith','potion','tailor','models'].includes(id)) setActiveArtisanShop(id);
    };
    window.addEventListener('game3dArtisanShopOpen', open);
    return () => window.removeEventListener('game3dArtisanShopOpen', open);
  }, []);
  const flatPlatform=isPlatformRegion(region);
  const fallenSkyPlayWorld=isFallenSkyPlayRegion(region);
  // The vortex dungeons and the menu raids: local-only scenes the dungeon object (fs2Dungeon) runs.
  const fs2DungeonRegion=isLocalDungeonRegion(region);
  const raidRegion=isRaidRegion(region);
  const [bowPractice,setBowPractice]=useState(BOW_PRACTICE_DEFAULTS);
  const bowPracticeRef=useRef(BOW_PRACTICE_DEFAULTS);
  const [bowPracticeStats,setBowPracticeStats]=useState({hits:0,misses:0,damage:0});
  const toggleBowPractice=(key)=>{
    const next={...bowPracticeRef.current,[key]:!bowPracticeRef.current[key]};
    bowPracticeRef.current=next;setBowPractice(next);
  };
  const [enemyCount, setEnemyCount] = useState(flatPlatform||fallenSkyPlayWorld||fs2DungeonRegion||region==='wolfveil'?0:region===LUNAR_CAVE_REGION?LUNAR_CAVE_TRAINING_SPAWNS.length:region===ASTRAL_DUNGEON_REGION?ASTRAL_MONSTER_SPAWNS.length:ENEMY_SPAWNS.length);
  const [score, setScore] = useState(0);
  const [playerLevel, setPlayerLevel] = useState(1);
  const [playerXP, setPlayerXP] = useState(0);
  const [enemiesUI, setEnemiesUI] = useState([]); // [{ id, x, y, hp, maxHp, level, visible }]
  const [bossHeadUI, setBossHeadUI] = useState(null); // { x, y, hp, maxHp, hpTanks, hpTankSize, name, level }
  const [questNPCsUI, setQuestNPCsUI] = useState([]); // [{ id, x, y, status }]
  const [nearbyQuestNPC, setNearbyQuestNPC] = useState(null); // { id, name }
  const [livingQuestUI, setLivingQuestUI] = useState(null); // projected head label { x, y }
  const [nearbyLivingQuest, setNearbyLivingQuest] = useState(false);
  const livingQuestNearRef = useRef(false);
  const [activeQuestDialogue, setActiveQuestDialogue] = useState(null); // { npcName, quest, mode, progress }
  const spawnQuestEnemiesRef = useRef(null); // set inside useEffect once scene is ready
  const [questState, setQuestState] = useState(getQuestState());
  // Quest and NPC dialogues release the cursor and own A/D/F/R input.
  useEffect(() => {
    const open = !!(activeDialogue || activeQuestDialogue);
    window.__axeDialogueOpen = open;
    if (open) {
      if (document.pointerLockElement) document.exitPointerLock?.();
      window.dispatchEvent(new Event('axeDialogueOpened'));
    }
    return () => { if (window.__axeDialogueOpen === open) window.__axeDialogueOpen = false; };
  }, [activeDialogue, activeQuestDialogue]);
  useEffect(() => {
    if (!activeDialogue || activeQuestDialogue) return;
    const onDialogueKey = event => {
      const key = event.key.toLowerCase();
      if (!event.repeat && (key === 'escape' || key === 'f' || key === 'enter')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setActiveDialogue(null);
      }
    };
    window.addEventListener('keydown', onDialogueKey, true);
    return () => window.removeEventListener('keydown', onDialogueKey, true);
  }, [activeDialogue, activeQuestDialogue]);
  const [playerMenu, setPlayerMenu] = useState(null); const remoteManagerRef = useRef(null);
  const [localMicOn, setLocalMicOn] = useState(false);
  const [talkingPeers, setTalkingPeers] = useState({});
  const [remoteMicUI, setRemoteMicUI] = useState([]);
  const { voiceRef } = useProximityVoiceController({
    remoteManagerRef,
    onTalkingChange: (peerId, talking) => setTalkingPeers((prev) => {
      if (!!prev[peerId] === talking) return prev;
      const next = { ...prev }; if (talking) next[peerId] = true; else delete next[peerId]; return next;
    }),
  });
  const [nearbyCompanion, setNearbyCompanion] = useState(false);
  const [executionPrompt, setExecutionPrompt] = useState(null); // { id, name, move } of the enemy the execution key would execute
  const nearbyCompanionRef = useRef(false);
  const [isMounted, setIsMounted] = useState(false);
  // Companion live HP bar (projected to screen each frame)
  const [companionUI, setCompanionUI] = useState(null); // { x, y, hp, maxHp, level }
  // Player name tag floating above the player's head
  const [playerName, setPlayerName] = useState('');
  const [playerTitleDisplay, setPlayerTitleDisplay] = useState(() => {
    const s = getTitleState();
    return (!s.displayHidden && s.equippedTitle?.level > 0) ? s.equippedTitle.name : '';
  });
  const [playerNameUI, setPlayerNameUI] = useState(null); // { x, y }
  // Companion live combat stats (HP, derived, level) — updated when stats are allocated
  const companionStatsRef = useRef(null);
  const companionRegenAccumRef = useRef(0);
  const companionGroupRef = useRef(null);
  const companionMixerRef = useRef(null);
  const companionWalkActionRef = useRef(null);
  const companionIdleActionRef = useRef(null);
  const companionRunActionRef = useRef(null);
  const companionFlyActionRef = useRef(null); // ridden flight wing beat (character/mountFlight.mjs)
  const companionCurrentAnimRef = useRef('idle');
  const mountToggleRef = useRef(false);
  const isMountedRef = useRef(false);
  const companionDefRef = useRef(getCompanionById(getCompanionState().activeCompanionId));
  // Floating damage/XP numbers — projected to screen each frame.
  const floatsRef = useRef([]);
  const [floats, setFloats] = useState([]);
  const floatIdRef = useRef(0);
  // Keep every critical/miss distinct. Rapid SAME-KIND numeric strikes
  // combine into a total and hit count, not the last-hit overwrite.
  const spawnDamageFloat = (enemyId, value, { kind } = {}) => {
    const resolvedKind = kind || (value === 'MISS' ? 'miss' : 'normal');
    floatsRef.current = addDamageFeedback(floatsRef.current, {
      id: ++floatIdRef.current, enemyId, value,
      kind: resolvedKind, born: performance.now(),
    });
  };
  const spawnXPFloat = (value, enemy) => {
    if (!Number.isFinite(value) || value <= 0) return;
    if (!enemy?.group?.position) { showCombatNotice(`+${Math.round(value)} XP`); return; }
    // Snapshot the defeated actor's head before its corpse falls or despawns.
    const p = enemy.group.position;
    const height = enemyHeadHeight(enemy, e => {
      const box = new THREE.Box3().setFromObject(e.group);
      return box.isEmpty() ? NaN : box.max.y - p.y;
    });
    floatsRef.current.push({ id: ++floatIdRef.current, enemyId: enemy.id,
      worldAnchor: { x: p.x, y: p.y + height, z: p.z }, value: Math.round(value), type: 'xp', born: performance.now() });
  };
  const playerLevelRef = useRef(1);
  const playerXPRef = useRef(0);
  // Quest experience, paid one way for NPC quests and the story's chapters: add the reward, climb the
  // curve, let the progression store add any rested bonus, then follow what the store ended up with.
  // The sum starts from the progression store (the character's saved level and XP), not from this
  // component's copies: the store follows the selected character, and awardXP writes what it is given.
  const payQuestExperience = ({ xp = 0, points = 0, showFloat = false } = {}) => {
    const rewardXP = Math.max(0, Number(xp) || 0);
    const rewardPoints = Math.max(0, Number(points) || 0);
    const saved = getPlayerHUD();
    const levelBeforeReward = Number(saved?.level) >= 1 ? saved.level : playerLevelRef.current;
    const xpBeforeReward = Number(saved?.xp) >= 0 ? saved.xp : playerXPRef.current;
    const { newLevel, newXP, levelsGained } = addQuestExperience({
      level: levelBeforeReward, xp: xpBeforeReward, gained: rewardXP, xpForLevel,
    });
    awardXP({
      newLevel, newXP, xpForNext: xpForLevel(newLevel), levelsGained,
      bonusPoints: rewardPoints, xpGained: rewardXP, xpSource: 'quest',
    });
    const hudProgression = getPlayerHUD();
    playerXPRef.current = hudProgression.xp;
    playerLevelRef.current = hudProgression.level;
    setPlayerXP(hudProgression.xp);
    setPlayerLevel(hudProgression.level);
    if (showFloat && rewardXP > 0) spawnXPFloat(rewardXP);
    playActionSound('quest_complete');
    if (hudProgression.level > levelBeforeReward) {
      playActionSound('level_up');
      window.dispatchEvent(new CustomEvent('playerLevelUp', { detail: { level: hudProgression.level, from: levelBeforeReward, source: 'quest' } }));
    }
    return { level: hudProgression.level, levelsGained: hudProgression.level - levelBeforeReward };
  };
  // Player stats: base + gear → derived combat values
  const playerBaseStatsRef = useRef({ ...DEFAULT_PLAYER_STATS });
  const playerEquipmentRef = useRef([]);
  const playerDerivedRef = useRef(
    computeDerivedStats(DEFAULT_PLAYER_STATS, [])
  );
  const keys = useRef({});
  const drag = useRef({ active: false, x: 0, y: 0 });
  const abilityKeyPressed = useRef(-1); // slot index pressed this frame (-1 = none)
  const companionAbilityPressed = useRef(null);
  const activeEffects = useRef([]); // { alive: fn, update: fn }
  const orbit = useRef({ yaw: 0, pitch: GAME3D_GAME2_CAMERA.pitch, distance: GAME3D_GAME2_CAMERA.distance }); const otsAim = useRef(null); if (!otsAim.current) otsAim.current = createOTSAimState();
  const nearbyNPCRef = useRef(null);
  const nearbyTownResidentRef = useRef(null);
  const interactPressed = useRef(false);
  const attackPressed = useRef(false);
  const rangedClickAttackPressed = useRef(false);
  const oneShotPlaying = useRef(false);
  const lockOnTargetRef = useRef(null);
  const playerAttackCooldown = useRef(0);
  const playerInvulTimer = useRef(0);
  const nearbyQuestNPCRef = useRef(null);
  // Master visibility flag for all non-boss entities on the map (quest NPCs,
  // mutant enemies, companion). Hidden by default; press '=' to toggle back.
  const npcsVisibleRef = useRef(region === 'wolfveil' || region === LUNAR_CAVE_REGION);
  const playerLevelStateRef = useRef(1); // kept in sync with playerLevel for quest gating

  // Hydrate persistent progression (level, XP, stats, HP) from localStorage.
  useEffect(() => {
    const saved = getPlayerHUD();
    playerLevelRef.current = saved.level || 1;
    playerXPRef.current = saved.xp || 0;
    playerBaseStatsRef.current = { ...saved.baseStats };
    playerDerivedRef.current = saved.derived || computeDerivedStats(saved.baseStats, []);
    setPlayerLevel(saved.level || 1);
    setPlayerXP(saved.xp || 0);
    // Refresh xpForNext to match the loaded level's curve
    setPlayerHUD({ xpForNext: xpForLevel(saved.level || 1) });
    // Character selection, quest rewards and ascension can change the HUD
    // without remounting the world. Keep combat's progression cache current.
    return subscribePlayerHUD(current => {
      if (playerLevelRef.current !== current.level) {
        playerLevelRef.current = current.level;
        setPlayerLevel(current.level);
      }
      if (playerXPRef.current !== current.xp) {
        playerXPRef.current = current.xp;
        setPlayerXP(current.xp);
      }
    });
  }, []);

  // Quest store subscription
  useEffect(() => subscribeQuests((s) => setQuestState({ ...s })), []);
  // Toast when mic permission is denied
  useEffect(() => attachMicErrorListener(), []);
  useEffect(()=>{if(modelRef.current)applyPlayerAppearance(modelRef.current,avatarConfig);},[JSON.stringify(avatarConfig)]);
  // Show the selected Game 3D character's own name, including same-model swaps.
  // The editor-only Dev Test avatar continues to use the account display name.
  const activeCharacterId=getActiveCharacter()?.id;
  useEffect(() => {
    const character=getActiveCharacter();
    if(character?.name && !character.isDevTest){setPlayerName(character.name);return;}
    base44.auth.me().then((u) => { if (u) setPlayerName(u.username || u.full_name || u.email?.split('@')[0] || 'Player'); }).catch(() => setPlayerName('Player'));
  }, [activeCharacterId]);

  // A renderer can stay mounted behind character selection. Only save a
  // position under the identity that actually entered world play.
  useEffect(() => {
    checkpointOwnerRef.current = entryMode ? '' : getStorageUser() + '::' + getActiveId();
  }, [entryMode, activeCharacterId]);

  useEffect(() => subscribeTitles((s) => {
    setPlayerTitleDisplay((!s.displayHidden && s.equippedTitle?.level > 0) ? s.equippedTitle.name : '');
  }), []);

  // Keep companion def ref in sync when player picks a different companion in the menu
  useEffect(() => {
    return subscribeCompanion((s) => {
      companionDefRef.current = getCompanionById(s.activeCompanionId);
    });
  }, []);

  // Live companion combat stats — recomputed when player allocates Skill Tree points.
  // Result is consumed by the HP-bar UI and (later) any companion attack/ability code.
  useEffect(() => {
    return subscribeCompanionProgression(() => {
      const def = companionDefRef.current;
      if (!def) return;
      const prog = getCompanionProgression(def.id);
      const derived = computeDerivedStats(prog.baseStats, []);
      const prev = companionStatsRef.current;
      const hp = prev ? Math.min(derived.maxHP, prev.hp + Math.max(0, derived.maxHP - prev.maxHp)) : derived.maxHP;
      companionStatsRef.current = { hp, maxHp: derived.maxHP, level: prog.level, derived };
    });
  }, []);

  // Keep a ref of the latest player level for the animation loop to read
  useEffect(() => {
    playerLevelStateRef.current = playerLevel;
  }, [playerLevel]);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;

    // Scene — natural sky dome + retained terrain fog depth.
    // No static skybox: the WorldEnvironmentSystem paints a gradient sky
    // (day/night/season/weather) and drives the sun + moon across it.
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x080b18, 350, 2200);
    scene.background = null;

    // Renderer — keep it simple and proven. Create a canvas explicitly so we
    // can attach the WebGL context-loss listener BEFORE THREE allocates the
    // context, and we can detect a failed context immediately.
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    // Browser, desktop app and mobile each keep their own graphics settings.
    // Copy this platform's saved profile into the live settings BEFORE the
    // renderer reads its GPU profile, resolution and quality below.
    try { bootGame3DPlatformGraphics(window); }
    catch { /* a settings problem must never stop the world from starting */ }

    let renderer;
    // WebGPU builds the area's shaders in slices of about this many ms, with the browser getting a turn between them
    // (webgpuSceneRenderer.js precompileSceneObjects sliceMs): one synchronous build froze cold loads for 22 s.
    const WORLD_PRECOMPILE_SLICE_MS = 40;
    // The longest the loading screen waits for the hero's final animation set before letting the player in anyway.
    const AVATAR_FINAL_CLIPS_TIMEOUT_MS = 25000;
    // GameView's entry timers count 30 s without progress, not 30 s in all, while the shaders build.
    const reportCompileProgress = (progress) => window.dispatchEvent(new CustomEvent('game3dWorldCompileProgress', { detail: progress }));
    // Draws the frame again after a resize (assigned next to handleResize below; until then a no-op)
    let redrawAfterResize = () => {};
    const rendererChoice = recoveryReason
      ? { kind: 'webgl', reason: recoveryReason }
      // The supplied atlas's instanced grass and sky effects use GLSL and
      // onBeforeCompile. Do not silently drop them in the WebGPU backend.
      // Remove this atlas-only compatibility fence when node twins are validated.
      : fallenSkyPlayWorld ? {kind:'webgl',reason:'fallen-sky-2-source-shader-compatibility'}
      : AUTHORED_SPIRITUAL_SHADERS_REQUIRE_WEBGL ? {kind:'webgl',reason:'owner-authored-halo-wing-glsl-compatibility'}
      : chooseSceneRendererFor('fallen-sky', window);
    window.__gw3dRendererChoice = rendererChoice;
    const checkEmptyDraws = createWorldDrawWatchdog();
    let recovering = false;
    const recoverRenderer = (reason) => {
      if (recovering || rendererChoice.kind === 'webgl') return;
      recovering = true;
      rememberRendererFailure(window, 'fallen-sky');
      onRendererFailure(reason);
    };
    try {
      const gpuHints = readGame3DGpuHints(window);
      const bootProfile = readCloneGPUProfile(window);
      const attributes = game3dGpuContextAttributes({ profile: bootProfile, hints: gpuHints });
      if (rendererChoice.kind === 'webgl') {
        const gl = createGame3DWebGLContext(canvas, attributes);
        renderer = gl
          ? new THREE.WebGLRenderer({ canvas, context: gl })
          : new THREE.WebGLRenderer({ canvas, antialias: attributes.antialias, powerPreference: 'high-performance' });
        window.__gw3dGpuInfo = describeGame3DGpu(renderer.getContext(), gpuHints);
      } else {
        const created = createWebGPUSceneRenderer({ canvas, antialias: attributes.antialias,
          powerPreference: 'high-performance', forceWebGL: rendererChoice.kind === 'webgl2' });
        const gpuRenderer = created.renderer;
        renderer = gpuRenderer;
        gpuRenderer.__sceneState.gameplayScene = scene;
        window.__gw3dGpuInfo = describeGame3DGpuAdapter(null, gpuHints, 'Initializing');
        // Nothing is drawn until init resolves (webglContextGuard); then the GPU class is known and the
        // graphics budget is worked out again, as WebGL does at once from the context.
        created.ready.then(({ api, adapter }) => {
          if (window.__gw3dRenderer !== gpuRenderer) return;
          window.__gw3dGpuInfo = describeGame3DGpuAdapter(adapter, gpuHints, api);
          applyWorldGraphicsBudget();
          // Build the area's shaders in slices behind the menus before the world's first frame: that frame built
          // them all in one go (267 shaders, 22 s with the page frozen). Frames are held until this is done.
          precompileSceneObjects(gpuRenderer, scene, camera, { target: inkLook.sceneTarget(),
            sliceMs: WORLD_PRECOMPILE_SLICE_MS, onProgress: reportCompileProgress })
            .then((result) => { window.__gw3dEarlyPrecompile = result; }, () => {});
        }, (error) => {
          console.error('GameWorld3D: WebGPURenderer could not start —', error);
          if (window.__gw3dRenderer === gpuRenderer) recoverRenderer('webgpu-init-failed');
        });
        onSceneDeviceLost(gpuRenderer, () => {
          if (window.__gw3dRenderer === gpuRenderer) recoverRenderer('webgpu-device-lost');
        });
      }
    } catch (e) {
      if (rendererChoice.kind !== 'webgl') {
        canvas.remove();
        console.error('GameWorld3D: renderer initialization failed', e);
        recoverRenderer('webgpu-init-failed');
        return;
      }
      console.error('GameWorld3D: WebGL unavailable —', e);
      // Recovering from a lost WebGPU device (in this mount, or before a reload): the GPU process may still be
      // restarting. Try again after a short wait, then reload once (WebGL stays chosen for this tab), and only then
      // give up (liveRendererRecovery.mjs).
      const recoveringFrom = recoveryReason || (rendererChoice.reason === 'webgpu-failed-earlier' ? rendererChoice.reason : null);
      const step = recoveringFrom
        ? nextWebGLRecoveryStep({ attempt: recoveryAttemptOf(recoveringFrom), storage: window.sessionStorage })
        : { action: 'give-up' };
      if (step.action !== 'give-up') {
        canvas.remove();
        const note = document.createElement('div');
        note.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-family:sans-serif;background:#0f1419;font-size:16px;';
        note.textContent = 'Restarting graphics…';
        container.appendChild(note);
        const timer = setTimeout(() => {
          if (step.action === 'reload') window.location.reload();
          else onRendererFailure(withRecoveryAttempt(recoveringFrom, step.attempt));
        }, step.action === 'reload' ? 0 : step.delayMs);
        return () => { clearTimeout(timer); note.remove(); };
      }
      window.dispatchEvent(new CustomEvent('game3dWorldAvatarLoadError',{detail:{message:'WebGL could not start. Check browser graphics support and reload.'}}));
      setLoading(false);
      canvas.remove();
      const msg = document.createElement('div');
      msg.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-family:sans-serif;background:#0f1419;text-align:center;padding:24px;';
      const content = document.createElement('div');
      const heading = document.createElement('div');
      heading.style.cssText = 'font-size:18px;font-weight:600;margin-bottom:8px';
      heading.textContent = '3D world unavailable';
      const guidance = document.createElement('div');
      guidance.style.cssText = 'opacity:0.6;font-size:14px';
      guidance.textContent = "Your browser couldn't allocate a WebGL context. Close other tabs and reload.";
      content.append(heading, guidance);
      msg.appendChild(content);
      container.appendChild(msg);
      return;
    }

    // Width/height may be 0 on first paint inside hidden tabs — guard against that.
    const w0 = container.clientWidth || window.innerWidth;
    const h0 = container.clientHeight || window.innerHeight;
    // Apply the player's saved framebuffer resolution on the very first frame.
    // Previously this always started at DPR <=1.5 and waited for the optional
    // async graphics bootstrap to discover the renderer. A slow scene could
    // therefore ignore the user's selected 720p/1080p preset during loading.
    const bootDisplay=readGame3DDisplaySettings(window);
    const bootTarget=game3DResolutionTarget({
      resolution:bootDisplay.resolution,viewportWidth:w0,viewportHeight:h0,
      devicePixelRatio:window.devicePixelRatio||1,
      autoRatio:rendererPixelRatioLimit({
        profile:readCloneGPUProfile(window),quality:readGraphicsSettings().quality,
        devicePixelRatio:window.devicePixelRatio||1,
      }),maxTextureSize:renderer.capabilities?.maxTextureSize,
    });
    renderer.setPixelRatio(bootTarget.ratio);
    renderer.setSize(w0,h0,false);
    publishGame3DActualFramebuffer({
      renderer,host:window,resolution:bootDisplay.resolution,limited:bootTarget.limited,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Cave-specific exposure: protect readable monster colors and surfaces
    // in an enclosed map without brightening outdoor Wolfveil or other games.
    renderer.toneMappingExposure = region===LUNAR_CAVE_REGION ? 1.55 : region===ASTRAL_DUNGEON_REGION ? 1.45 : 1.1;
    // Perf: cheaper shadow filtering + don't re-render the shadow map every
    // frame (the sun is static, so shadows only need an occasional refresh).
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    // Guard against WebGL context loss + post-dispose render calls — without
    // this, three.js shadow-map pass crashes inside getUniforms() with
    // "Cannot read properties of null (reading 'trim')".
    const rendererGuard = attachContextGuard(renderer);
    // Sanitize retired Ultra-Sumi saves; only Classic or Ink can load.
    try{activateCloneUltraWorldGraphics(window.localStorage);}
    catch{/* Rendering must work even with blocked storage. */}
    // The world's look: sumi-e ink wash (render/inkWashLook.js), as the pause menu's Graphics settings say (or ?ink=).
    const inkLook = createInkWashLook({ renderer, guard: rendererGuard, level: resolveInkLevel(), palette: resolveInkPalette() });
    let livingInkWorld = null; // initialized only after the Game 3D Wolfveil roots exist
    let suigenActive=false; // set before any Graphics listeners can fire
    // A refresh-rate-independent rendering cap; game simulation still runs
    // on every browser rAF, so movement and server authority are not throttled.
    const renderPacer=createGame3DRenderFramePacer(readGraphicsSettings().fpsCap);
    window.__gw3dInkLook = inkLook; // the bench and reviews read and set its level
    let worldSun = null;
    const applyWorldGraphicsBudget = () => {
      const hints = readGame3DGpuHints(window);
      const budget = game3dWorldGraphicsBudget(readGraphicsSettings(), {
        tighten: game3dEfficiencyTighten({
          profile: readCloneGPUProfile(window),
          gpuClass: window.__gw3dGpuInfo?.gpuClass,
          deviceMemoryGb: hints.deviceMemoryGb,
        }),
      });
      window.__gw3dGraphicsBudget = budget;
      renderer.shadowMap.enabled = budget.shadows;
      if (worldSun) {
        worldSun.castShadow = budget.shadows;
        if (budget.shadows) {
          if (worldSun.shadow.mapSize.x !== budget.shadowSize || worldSun.shadow.mapSize.y !== budget.shadowSize) {
            worldSun.shadow.mapSize.set(budget.shadowSize, budget.shadowSize);
            worldSun.shadow.map?.dispose?.();
            worldSun.shadow.map = null;
          }
          const extent = budget.shadowExtent;
          worldSun.shadow.camera.left = -extent;
          worldSun.shadow.camera.right = extent;
          worldSun.shadow.camera.top = extent;
          worldSun.shadow.camera.bottom = -extent;
          worldSun.shadow.camera.updateProjectionMatrix();
        }
      }
      renderer.shadowMap.needsUpdate = true;
      return budget;
    };
    const onGraphicsSettings = () => {
      renderPacer.setFPSCap(readGraphicsSettings().fpsCap);
      inkLook.setPalette(resolveInkPalette());
      inkLook.setLevel(resolveInkLevel());
      livingInkWorld?.setLevel(resolveInkLevel());
      ambientBirds?.setQuality(readGraphicsSettings().quality||'low');
      applyWorldGraphicsBudget();
    };
    window.addEventListener('graphicsSettingsChanged', onGraphicsSettings);
    const onGpuProfile = () => applyWorldGraphicsBudget();
    window.addEventListener('game3dCloneGPUProfileChanged', onGpuProfile);
    // Apply fixed resolution changes synchronously to the already-mounted
    // WebGL canvas, even before the adaptive GPU governor finishes attaching.
    // When switching back to Adaptive the governor owns subsequent changes.
    const onDisplayResolution = () => {
      const saved=readGame3DDisplaySettings(window);
      if(saved.resolution==='auto'&&window.__axe3dCloneGovernor?.syncViewport){
        window.__axe3dCloneGovernor.syncViewport();
        return;
      }
      const viewport=readGame3DRendererViewport(renderer,window);
      const target=game3DResolutionTarget({
        resolution:saved.resolution,
        viewportWidth:viewport.width,viewportHeight:viewport.height,
        devicePixelRatio:window.devicePixelRatio||1,
        autoRatio:rendererPixelRatioLimit({
          profile:readCloneGPUProfile(window),quality:readGraphicsSettings().quality,
          devicePixelRatio:window.devicePixelRatio||1,
        }),maxTextureSize:renderer.capabilities?.maxTextureSize,
      });
      try {
        if(renderer.getContext?.()?.isContextLost?.())return;
        const resized=Math.abs((renderer.getPixelRatio?.()||1)-target.ratio)>=.001;
        if(resized)renderer.setPixelRatio(target.ratio);
        inkLook.setSize();
        if(resized)redrawAfterResize();
        publishGame3DActualFramebuffer({
          renderer,host:window,resolution:saved.resolution,limited:target.limited,
        });
      }catch { /* Display changes must not stop combat or WebGL. */ }
    };
    window.addEventListener(GAME3D_DISPLAY_SETTINGS_EVENT,onDisplayResolution);

    // Camera
    const camera = new THREE.PerspectiveCamera(GAME3D_GAME2_CAMERA.fov, (w0 || 1) / (h0 || 1), 0.1, 3200);
    // Ashroot Hollow keeps its torches on layer 2 so the sun does not flood the cave.
    camera.layers.enable(2);
    camera.position.set(0, 3, -5);
    // One-shot cinematic after genuine Wolfveil Play has loaded its own actor.
    // No second preview world, alternate ground height or authority fork.
    const entryCamera=createGame3DWorldEntryCamera({enabled:entryCinematic && region==='wolfveil' && !entryMode});
    let menuCameraHeld=Boolean(entryModeRef.current);
    // Behind the open character creator the world holds its last frame once settled (game3dEntryBackdropHold.mjs).
    const entryBackdrop=createEntryBackdropHold();
    let entryCameraReleased=false; // only after the real player model/animation load

    // The blink dodge's afterimage and trail (vfx/Game3DBlinkDodgeVfx.mjs): the hero's and other players'.
    const blinkDodgeVfx = createBlinkDodgeVfx({ scene });
    window.__gw3dBlinkDodgeVfx = blinkDodgeVfx; // QA: __gw3dBlinkDodgeVfx.describe()
    // The bow's spirit manifestations (vfx/Game3DBowSpiritVfx.mjs): the hero's own body drawn again as a Jade spirit.
    const bowSpiritVfx = createBowSpiritVfx({ scene });
    remoteManagerRef.current = createRemotePlayersManager(scene);
    remoteManagerRef.current.setBlinkDodgeVfx(blinkDodgeVfx);
    // Dedicated duels use server-owned X/Z and 2D capsule collision.
    // This is a visual projection, NOT a replacement for world terrain physics.
    let dedicatedMode=flatPlatform||fs2DungeonRegion?null:(window.__game3dDedicatedMode||null);
    let dedicatedPose=window.__game3dDedicatedPose||null;
    const onDedicatedMode=event=>{
      if(flatPlatform||fs2DungeonRegion)return;
      dedicatedMode=event.detail||null;
      if(!dedicatedMode){
        dedicatedPose=null;
      }else{
        // Movement input is disabled by the per-frame authority gate.
      }
    };
    const onDedicatedPose=event=>{
      const pose=event.detail;
      if(dedicatedMode && pose?.matchId===dedicatedMode.matchId &&
          Array.isArray(pose.players)&&pose.players.length===2)
        dedicatedPose=pose;
    };
    window.addEventListener('game3dDedicatedMode',onDedicatedMode);
    window.addEventListener('game3dDedicatedPose',onDedicatedPose);
    const remoteCompanionManager = createRemoteCompanionManager(scene);
    // Echo gestures are presentation-only and never override movement or combat.
    // A gesture is emitted only after the server confirms it in an active,
    // participant-authorized conversation. Every client renders its own actor.
    const echoGestureRuntime = createEchoGestureRuntime({
      scene,
      getLocalModel: () => modelRef.current,
      getRemoteModel: (playerId) => remoteManagerRef.current?.getRemotes?.().get(playerId)?.group,
    });
    const onEchoGestureObserved = (event) => {
      echoGestureRuntime.play(event.detail);
    };
    window.addEventListener('echoGestureObserved', onEchoGestureObserved);
    // Skill-cast and level-up gestures on the local hero (player/playerMomentGestures.mjs): layered over the
    // posed skeleton after the mixers, restored before the next frame's mixers, like the Echo gestures.
    const momentGestures = createPlayerMomentGestures({ getActor: () => modelRef.current });

    // Slice C — expose scene + camera + legacy remote manager on window so the
    // network-remotes pipeline (mounted as a sibling) can attach without code
    // changes inside this giant useEffect. Cleared on unmount below.
    window.__gw3dScene = scene;
    window.__gw3dCamera = camera;
    window.__gw3dRenderer = renderer; // read by debug/RenderStatsOverlay (default off)
    window.__gw3dLegacyRemoteManager = remoteManagerRef.current;
    const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x4a3a2a, 1.0);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4d6, 2.2);
    sun.position.set(20, 30, 10);
    sun.castShadow = true;
    // Perf: 1024 shadow map (down from 2048) + tighter shadow frustum around
    // the playable arena — quarter of the texture memory & fill cost.
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    sun.shadow.camera.far = 80;
    scene.add(sun);
    worldSun = sun;
    applyWorldGraphicsBudget();

    // GLTF loader shared by runtime VFX (e.g. player cast beam).
    const worldGltfLoader = new GLTFLoader();

    // Day/night + seasons + dynamic weather (rain, snow, storm, fog, clouds)
    // Wolfveil's landscape is framed by mountain ranges 450-900 m away: give
    // the overworld ~1.4 km of clear-weather visibility (weather still thins it).
    // The owner's 2000 m atlas gets the same view distance (its own page sees ~1.7 km).
    const envSystem = createWorldEnvironmentSystem({ scene, sun, hemi, fog: scene.fog, camera, renderer, dayLengthSeconds: 86400, serverControlled:fallenSkyPlayWorld,
      viewScale: region === 'wolfveil' || fallenSkyPlayWorld ? 5.5 : 1 });
    setEnvSystem(envSystem);
    window.__worldEnv = envSystem;
    // A live world takes its calendar from the admitted room, including when
    // the environment scene is rebuilt after character selection or travel.
    const onServerEnvironment=event=>envSystem.setServerEnvironment?.(event.detail);
    if(fallenSkyPlayWorld){window.addEventListener('fallenSkyServerEnvironment',onServerEnvironment);envSystem.setServerEnvironment?.(window.__fallenSkyServerEnvironment??null);}
    if(flatPlatform){envSystem.setSkyEnabled(false);scene.background=new THREE.Color(0x9ba9b7);sun.intensity=2.2;hemi.intensity=1.3;}
    if(region===ASTRAL_DUNGEON_REGION||fs2DungeonRegion){
      envSystem.setSkyEnabled(false);
      if(fs2DungeonRegion){scene.background=new THREE.Color(0x100f12);scene.fog=new THREE.Fog(0x100f12,35,190);}
      sun.intensity=0;hemi.intensity=0;
    }

    // Character readability layer — fill + rim lights that follow the player
    // and camera so avatars stay visible at dusk/night while the WORLD stays
    // dark. Applied after envSystem.update each frame so weather/time can't
    // crush character visibility.
    const charLights = createCharacterReadabilityLights({ scene });

    // Tornado weather/boss effect is temporarily removed from the playable
    // Game Viewer. Keep an inert compatibility object so older movement/camera
    // code can run without spawning visuals, physics, lift, or camera shake.
    // The weather (weather/weatherSystem.mjs, owner 2026-12-06) brings tornadoes back as weather: its winds push the
    // hero about and lift them at the core, and an earthquake shakes the camera, through this same hook. It never
    // reports itself active, so jumping, air-walk and gliding stay as they are.
    let worldWeather = null;
    const tornado = {
      update: (dt, ctx = {}) => worldWeather
        ? worldWeather.playerEffect(dt, ctx.player, ctx.groundY)
        : ({ allowLookUp: false, lockMovement: false, liftY: 0, shake: 0 }),
      getState: () => ({ active: false }),
      spawn: () => false,
      stop: () => {},
      dispose: () => {},
    };
    window.__tornado = null;
    const tornadoView = { allowLookUp: false, wasActive: false };

    // Fetch the real 7-day Detroit forecast from the NWS and feed it to the
    // environment system so rain/snow/storm/fog/cloud cover mirror the actual
    // weather at that time. Re-fetch every 30 minutes to stay current.
    const fetchWeather = async () => {
      try {
        const res = await getDetroitWeather({});
        const data = res?.data;
        if (data && Array.isArray(data.hours) && data.hours.length > 0) {
          envSystem.loadForecast(data);
        }
      } catch (e) { /* keep the probabilistic fallback until the next fetch */ }
    };
    if(!flatPlatform&&!fallenSkyPlayWorld&&!fs2DungeonRegion)fetchWeather();
    const weatherInterval = flatPlatform||fallenSkyPlayWorld||fs2DungeonRegion?null:setInterval(fetchWeather, 30 * 60 * 1000);

    // Game 1 Verdant Wilds forest: real raised bark, wind/rain grass, water,
    // muddy puddles, and wandering fauna on this world's Three.js scene.
    // This intentionally does NOT mount Game 2's separate WebGL arena.

    // LOW-POLY ENVIRONMENT MAP — bundle URLs from admin AssetFile manifest. groundMeshes used for raycast snapping.
    const groundMeshes = [];           // classic Wolfveil terrain raycasts
    let suigenGroundMeshes=[];
    const activeGroundMeshes=()=>suigenActive&&suigenGroundMeshes.length
      ?suigenGroundMeshes:groundMeshes;
    const fallenSkyWorldRoot=fallenSkyPlayWorld?new THREE.Group():null;
    if(fallenSkyWorldRoot){
      fallenSkyWorldRoot.name='FallenSky2_ReplacementOverworld';
      scene.add(fallenSkyWorldRoot);
      // Neither the scene nor the map's holder ever moves: a matrix recomposed every frame here would recompute every
      // world matrix under it (the atlas freezes its own static pieces: performance/staticMatrixFreeze.mjs).
      scene.matrixAutoUpdate=false;scene.updateMatrix();
      fallenSkyWorldRoot.matrixAutoUpdate=false;fallenSkyWorldRoot.updateMatrix();
    }
    // The owner's Unified 3D World Atlas is the play world, live and in preview (owner, 2026-12-03:
    // "The one you are doing is going to be the one that replace it"); ?fallenSkyMap=fs2 brings back
    // the Fallen Sky 2 candidate (PR #645), kept in the code, not deleted.
    const ownerAtlasMap=fallenSkyPlayWorld&&isOwnerAtlasMapEnabled();
    const fallenSkyRuntime=!fallenSkyWorldRoot?null:ownerAtlasMap
      ?createOwnerAtlasRuntime(THREE,fallenSkyWorldRoot)
      :createFallenSky2Runtime(THREE,fallenSkyWorldRoot,{initialFocus:FALLEN_SKY_PLAY_START});
    // Fallen Sky 2's own hooks (sky islands, wind columns, vortex travel) only when it is the map.
    const fs2World=fallenSkyRuntime&&!ownerAtlasMap?fallenSkyRuntime:null;
    const ownerWind=ownerAtlasMap?createAtlasWindGlider(THREE,fallenSkyRuntime.world):null;
    // What the owner's sky-land pages let you do (skylands/skylandFeatures.mjs, owner 2026-12-06): ride Kazehana's and
    // Sirocco's coasters, turn Aethelgard's time and attune its relics, find Cloudborne's, travel by waystone.
    const skyFeatures=ownerWind?createSkylandFeatures(THREE,{getLand:id=>ownerWind.getSkyland(id),scene,notice:t=>showCombatNotice(t)}):null;
    // The gated towns' life (worlds/fallenSkyAtlas/towns/townLife.mjs, owner 2026-12-07): the houses are walked into
    // (a smaller body indoors, the loft and roof cut away), two empty houses in each town and six plots outside its
    // walls are for sale, and ten townspeople in each town keep the world clock's hours.
    let townLife=null;
    if(ownerAtlasMap){
      try{
        townLife=installTownLife(THREE,{runtime:fallenSkyRuntime,parent:scene,store:townPropertyStore,
          getHour:()=>envSystem.getState().time,
          // a house finished on a plot: the next stream sync rebuilds the player's blockers with it
          onCollisionChanged:()=>{fallenSkyStreamChunkKey=null;},
          onEnterHouse:text=>showCombatNotice(text)});
      }catch(error){console.warn('[Fallen Sky] Town life unavailable; the towns stay as built.',error);}
    }
    townLifeRef.current=townLife;
    // The sky lands' bosses (encounters/skylandBosses.mjs; owner 2026-12-07): made on the first frame, once the enemy list,
    // the boss hooks and the footprint test all exist.
    let skyBosses=null,skyBossesTried=false;
    let skyRideHeading=null;
    // Off a coaster: on the ground it left the hero at, upright, facing the way the run went.
    const applySkyRideExit=(off)=>{
      const m=modelRef.current;if(!m)return;
      if(off.landed)m.position.set(off.landed.x,off.landed.y,off.landed.z);
      if(Number.isFinite(skyRideHeading))m.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),skyRideHeading);
      skyRideHeading=null;playerAnim?.resetAirWalkMotion?.();
    };
    const windWorld=ownerWind||fs2World;
    const fallenSkyStart=ownerAtlasMap?ownerAtlasStart(fallenSkyRuntime.world):FALLEN_SKY_PLAY_START;
    // The owner's lagoon whirlpool in the atlas sea under its Eastern Sea Vortex: down to the Whirlpool Grotto.
    const atlasWhirlpool=ownerAtlasMap?createOwnerLagoonVortex({THREE,world:fallenSkyRuntime.world,
      createCanvas:(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})}):null;
    // The desert's sand pit by the Golden Dune Vortex: down to the Sand-Fall Cavern; its opening is the way back out.
    const atlasSandPit=ownerAtlasMap?createOwnerSandPit({THREE,world:fallenSkyRuntime.world}):null;
    const fallenSkyInBounds=(x,z,margin)=>ownerAtlasMap
      ?isInsideOwnerAtlasBounds(x,z,margin):isInsideFallenSkyPlayBounds(x,z,margin);
    // The owner's sandstorm and winter storm in the atlas's desert and snow (worlds/fallenSkyAtlas/storms).
    // The sandstorm is weather on the world's clock, season and rain (owner 2026-12-05: rare, not always there).
    const atlasStorms=ownerAtlasMap?createAtlasStormRuntime(THREE,scene,fallenSkyRuntime.world,{environment:envSystem}):null;
    if(atlasStorms)window.__atlasStorms=atlasStorms;
    // The weather on the atlas (weather/weatherSystem.mjs, owner 2026-12-06): realistic rain and snow, thunderstorms
    // with lightning and thunder, wind that bends the trees by its speed and direction, windstorms, hurricanes,
    // tornadoes and earthquakes. It draws the rain, snow and lightning in place of the sky system's own.
    if(ownerAtlasMap){
      try{
        worldWeather=createWeatherSystem(THREE,{scene,camera,env:envSystem,groundAt:(x,z)=>fallenSkyRuntime.world.getTerrainHeight(x,z),terrainMaterial:fallenSkyRuntime.world.terrainMat,
          clouds:true,sunLight:sun});
        // The owner's volumetric clouds (weather/volumetricClouds.mjs) take the low-poly sky clouds' place.
        if(worldWeather.clouds)for(const c of fallenSkyRuntime.world.skyClouds||[])c.mesh.visible=false;
        envSystem.setExternalWeather?.(true);
        window.__weatherSystem=worldWeather;
      }catch(error){console.warn('[Fallen Sky] Weather system unavailable; the sky keeps its own rain and snow.',error);worldWeather=null;}
    }
    // The atlas's nature sounds (audio/natureSoundscape.mjs and atlasNatureSounds.mjs, owner 2026-12-06): footsteps
    // by what is underfoot (grass, forest floor, earth, gravel roads, sand, snow, rock, stone, boards, shallow water),
    // landings, plants rustling as the player pushes through them, the trees' leaves in the wind, the air rushing past
    // in a fast glide or fall; and the open wind heard by height (louder high up, gone above the cloud layer).
    let natureAudio=null,natureDirector=null,natureIndex=null,atlasHearing=null,lastWeatherWind=null;
    if(ownerAtlasMap){
      try{
        natureAudio=createNatureSoundscape();
        natureDirector=createNatureDirector(natureAudio);
        natureIndex=buildAtlasNatureIndex(fallenSkyRuntime.world);
      }catch(error){console.warn('[Fallen Sky] Nature sounds unavailable.',error);natureAudio?.dispose?.();natureAudio=natureDirector=natureIndex=null;}
    }
    const fs2Dungeon=!fs2DungeonRegion?null:raidRegion?createRaidDungeon(THREE,scene,region):createFS2NativeDungeon(THREE,scene,region);
    // A raid page's own background and fog (scaled with its rooms), in place of the vortex dungeons' dark default.
    if(fs2Dungeon?.look){
      scene.background=new THREE.Color(fs2Dungeon.look.background);
      if(fs2Dungeon.look.fog)scene.fog=new THREE.FogExp2(fs2Dungeon.look.fog.color,fs2Dungeon.look.fog.density);
    }
    let fs2TravelDispatched=false,fs2Drop=null,fs2WindFlight=false,fs2WindSpent=null;
    let fs2UseHint=null,fs2UseHintAt=0; // "Press E" for the dungeon's chests, lever and steles (the raids' doors, relics...)
    let fs2ZoneShown=null; // the page's zone name, shown when the player walks into a new one
    let fs2StartUnder=null; // out of the Whirlpool Grotto: start the swim this deep under the sea (fs2ReturnLanding)
    // The way out by the entrance (owner 2026-12-05: "The same way you came in, it should be the same way you'll be
    // able to leave"): a pillar of light where the player arrives. Walking back into it, or E beside it, leaves as the
    // dungeon's own exit does (encounters/dungeonEntranceExit.mjs); the dungeons' other exits stay.
    const dungeonEntrance=fs2Dungeon?createEntranceExitFor(THREE,scene,region,fs2Dungeon):null;
    const leaveDungeon=()=>{
      if(fs2TravelDispatched||!fs2Dungeon||getPlayerHUD().hp<=0)return false;
      fs2TravelDispatched=true;keys.current={};clickToMove.cancel('dungeon-exit');
      window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:{target:FS2_OVERWORLD,
        source:raidRegion?RAID_TRAVEL_SOURCES.exit:'fallen-sky-2-exit'}}));
      return true;
    };
    // A dungeon boss's view of the player and its hits on them (encounters/dungeonBossEncounter.mjs): a blink dodge
    // passes through, the hero is unhurt while executing, shields absorb first.
    let dungeonBoss=null;
    const dungeonBossPlayer=()=>{
      const actor=modelRef.current;if(!actor)return null;
      const hud=getPlayerHUD();
      return {x:actor.position.x,y:actor.position.y,z:actor.position.z,alive:hud.hp>0,maxHp:hud.maxHP||hud.hp||100,level:hud.level||1};
    };
    const dungeonBossHitsPlayer=(incoming,info)=>{
      const hud=getPlayerHUD();
      if(!hud||hud.hp<=0||dodgeVanish.active||execution.isActive())return;
      const dmg=Math.max(0,incoming-absorbShield(incoming));
      if(dmg<=0)return;
      setHP(Math.max(0,hud.hp-dmg));
      recordGame3DCombatEvent('taken',dmg,{source:info?.source||'Boss'});
      playerAnim?.requestHitReact();
      playActionSound('player_hit');
    };
    let fallenSkyStreamChunkKey=null;
    // Shape-true blocker index (oriented boxes, step height ignored), rebuilt per streamed chunk.
    let fallenSkyBlockerBounds=null;
    const groundRaycaster = new THREE.Raycaster();
    const downVec = new THREE.Vector3(0, -1, 0);
    // The tallest step up the player's feet take onto a floor (deck ends, stair treads).
    const WOLFVEIL_FLOOR_STEP_UP = 1.1;
    /** Returns terrain Y at (x,z), or null if no hit. `referenceY`: the feet (see below). */
    // The owner's Mossburn cave (worlds/caves/mossburnCave.mjs, atlas only): while the player is in it, its floor is
    // the ground over its square (the boss walks on it; rock is no ground).
    let mossburnCave=null;
    // A dragon fight that has the map hidden (story/threads/dragonArenaIsolation.mjs): set once the story runtime is up.
    let arenaCollision=null;
    const sampleGroundY = (x, z, referenceY=null, stepUp=WOLFVEIL_FLOOR_STEP_UP) => {
      if(fs2Dungeon)return fs2Dungeon.groundAt(x,z,referenceY);
      const caveGround=mossburnCave?.groundAt(x,z);if(caveGround!==undefined)return caveGround;
      const terrain=activeGroundMeshes();
      if (terrain.length === 0) return null;
      // Wolfveil mountains exceed the old 50m ray origin. Cast from above
      // the highest ridge, otherwise walking can find no floor and appear to fall.
      groundRaycaster.set(new THREE.Vector3(x, region === 'wolfveil'||fallenSkyPlayWorld ? 1500 : 50, z), downVec);
      let hits = groundRaycaster.intersectObjects(terrain, true);
      // in a dragon fight's arena the hidden map's decks, roofs and bridges are not floors: only what is drawn is
      const arenaHere=arenaCollision?.active({x,z});
      if(arenaHere)hits=hits.filter(hit=>arenaCollision.keepsHit(hit.object));
      if(!hits.length)return null;
      // Select a floor reachable from the current feet, not the highest
      // upstairs floor above the character's head.
      if(suigenActive&&Number.isFinite(referenceY)){
        const reachable=hits.find(hit=>hit.point.y<=referenceY+.72);
        if(reachable)return reachable.point.y;
        // Underground cave feet must never snap UP to an overlying mountain
        // roof merely because a ray found no reachable tread. A null contact
        // is blocked by the seven-foot cave edge movement guard instead.
        
      }
      // Classic Wolfveil, given the feet (`referenceY`): the highest floor
      // within one step of them, so walking under a bridge deck (or an upper
      // house floor) keeps the player under it, while a deck end at step
      // height still takes them onto it. Nothing in reach (a tall ledge, feet
      // below the ground): the nearest floor above. No feet: the highest, as before.
      let floorY=hits[0].point.y;
      if(!suigenActive&&Number.isFinite(referenceY))
        floorY=(hits.find(hit=>hit.point.y<=referenceY+stepUp)??hits[hits.length-1]).point.y;
      // The old town's analytic floor belongs ONLY to the Classic map; it
      // would otherwise make the new import's roads float above the ground.
      const skyFloor=windWorld&&Number.isFinite(referenceY)&&!arenaHere
        ? windWorld.sampleSkyGround(x,referenceY,z):null;
      // The volumetric clouds' tops are floors for feet that come down onto them (weather/volumetricClouds.mjs).
      const cloudFloor=worldWeather?.root.visible&&Number.isFinite(referenceY)&&!arenaHere
        ? worldWeather.cloudFloorAt(x,z,referenceY):null;
      return suigenActive?hits[0].point.y:
        Math.max(floorY,skyFloor??-Infinity,cloudFloor??-Infinity, importedSpawnTown?.groundY(x, z) ?? -Infinity);
    };
    const navigationGround=(x,z,y)=>sampleGroundY(x,z,y);
    window.__fallenSkyNavigationGround=navigationGround;
    // The floor the ground probe stands the feet on, with what it is (the nature sounds' footsteps ask what is
    // underfoot): the same floor rule as sampleGroundY.
    const groundHitAt=(x,z,referenceY)=>{
      const terrain=activeGroundMeshes();
      if(!terrain.length)return null;
      groundRaycaster.set(new THREE.Vector3(x,1500,z),downVec);
      const hits=groundRaycaster.intersectObjects(terrain,true);
      if(!hits.length)return null;
      return (Number.isFinite(referenceY)?hits.find(hit=>hit.point.y<=referenceY+WOLFVEIL_FLOOR_STEP_UP):null)??hits[0];
    };
    // Aerial reports sample from above the highest peaks rather than the
    // regular player-foot 50m ray origin; this preserves mountain elevations.
    const sampleTileGroundY = (x,z) => {
      const terrain=activeGroundMeshes();
      if (!terrain.length) return null;
      groundRaycaster.set(new THREE.Vector3(x, 1500, z), downVec);
      const hits = groundRaycaster.intersectObjects(terrain, true);
      return hits.length ? hits[0].point.y : null;
    };
    window.__axeTileInspectionSampleGroundY = sampleTileGroundY;

    const syncFallenSkyStream=(position)=>{
      if(!fallenSkyRuntime||!Number.isFinite(position?.x)||!Number.isFinite(position?.z))return false;
      ownerWind?.updateFocus(position);
      const nextKey=`${Math.floor(position.x/FALLEN_SKY_PLAY_CHUNK_METERS)},${Math.floor(position.z/FALLEN_SKY_PLAY_CHUNK_METERS)}`;
      if(nextKey===fallenSkyStreamChunkKey)return false;
      fallenSkyRuntime.updateFocus(position);
      fallenSkyStreamChunkKey=nextKey;
      scene.updateMatrixWorld(true);
      groundMeshes.splice(0,groundMeshes.length,...fallenSkyRuntime.getWalkableSurfaces());
      fallenSkyBlockerBounds=collectFallenSkyPlayBlockers(atlasSandPit?{getBlockingColliders:()=>[
        ...fallenSkyRuntime.getBlockingColliders(),...atlasSandPit.solids]}:fallenSkyRuntime);
      return true;
    };
    if(fallenSkyRuntime)syncFallenSkyStream(fallenSkyStart);

    let mapReady = false;
    const pendingFootings = []; // entities waiting to be snapped to ground once map loads

    // Game 1 enters the Shadow Wolf hometown by default. Its ground is the
    // very same mesh used by the full-size village renderer and physics.
    // Keep the old forest test world selectable, never silently delete it.
    const areaGate=region==='wolfveil'&&worldArea!=='town'
      ?WOLFVEIL_AREA_PORTALS.find(gate=>gate.a===worldArea||gate.b===worldArea):null;
    const areaForward=areaGate?{x:areaGate.x+areaGate.dirX*14,
      z:areaGate.z+areaGate.dirZ*14+70}:null;
    const areaBackward=areaGate?{x:areaGate.x-areaGate.dirX*14,
      z:areaGate.z-areaGate.dirZ*14+70}:null;
    const areaFallback=wolfveilAreaAtWorld(areaForward)===worldArea
      ?areaForward:areaBackward;
    const initialAreaPosition=portalLanding||(
      fallenSkyPlayWorld&&!ownerAtlasMap&&resumeCheckpoint?.region===FALLEN_SKY_PLAY_REGION
        ?resumeCheckpoint:fallenSkyPlayWorld?fallenSkyStart:null)||(
      resumeCheckpoint?.region==='wolfveil'&&wolfveilAreaAtWorld(resumeCheckpoint)===worldArea
        ?resumeCheckpoint:null)||areaFallback||{x:0,z:70};
    // Portal scenes (default): only this area exists until a gate is passed.
    // ?wholeWorld=1 loads the whole valley in one scene (WolfveilAreaScenes.mjs).
    const areaScenes=region==='wolfveil'&&wolfveilAreaScenesEnabled(window);
    const wolfveilVillage=region==='wolfveil'
      ?createWolfveilVillage(scene,{
          initialArea:areaScenes?worldArea:WOLFVEIL_WHOLE_TERRAIN,
          originAtMarket:true,
          loadCaves:false,
          // Game 3D-only silver river; default Game 1 material stays unchanged.
          silverWater:true,
          sunLight:sun,
          hideMarketStalls:true, // remove requested vendor shelters/tables
          importedTownAtMarket:true, // replace old market fountain/plaza with assembled town
          // First 96m x 96m spawn square: textured earth/grass underneath
          // actual 3D clumps, preserving paved plaza and road readability.
          // Keep all other squares and the shared Game 1 view untouched.
          spawnGroundTile:true,
          groundCover:{radius:68,cellSize:16,attemptsPerCell:450,squareHalfExtent:48},
          // The model loads asynchronously. Register its true floors and
          // stair treads for player-foot and companion raycasts as soon as
          // the single shared GLB finishes loading.
          onHouseWalkableSurfaces(surfaces){
            groundMeshes.push(...surfaces);
            scene.updateMatrixWorld(true);
          },
        }) : null;
    // Five areas (town plus front, left, right and back) share the SAME
    // physical Wolfveil: one BVH floor, river, server collision and world
    // coordinates. Only the area the player is in is drawn; the others are
    // unloaded until a portal is near. How much stays loaded is this
    // platform's own setting (browser, desktop app or mobile).
    // Outlines of unloaded areas are decoration: without them the loader
    // still works, the far side of a portal is just barer.
    // Distant-area skyline silhouettes are intentionally excluded from portal-only play.
    const farOutline=null;
    let areaTravelStarted=false;
    const regionStream=wolfveilVillage?createWolfveilAreaLoader({
      world:wolfveilVillage.world,position:initialAreaPosition,portals:WOLFVEIL_AREA_PORTALS,
      // Competition-safe portal mode: never pre-draw the neighboring four maps.
      mode:'single',preloadMeters:0,batchesPerFrame:12,settleSeconds:0,
      releaseGpuMemory:true,releaseDelaySeconds:0,
      farScenery:false,farProxy:null,
      groundHeightAt:(x,z)=>wolfveilVillage.worldHeight(x,z),
      onTransition(detail){
        window.dispatchEvent(new CustomEvent('game3dWorldRegionChange',{detail}));
        if(!areaScenes||entryModeRef.current||areaTravelStarted||!detail.gateway||
          detail.to===worldArea||!modelRef.current)return;
        const actor=modelRef.current;
        const landing={x:actor.position.x,y:actor.position.y,z:actor.position.z,
          yaw:orbit.current.yaw};
        if(wolfveilAreaAtWorld(landing)!==detail.to)return;
        areaTravelStarted=true;
        window.dispatchEvent(new CustomEvent('game3dPortalTravel',
          {detail:{target:'wolfveil-area',area:detail.to,gateway:detail.gateway,landing}}));
      },
      onStats(stats){window.__gw3dRegionStreamingStatus=stats;},
      // Shadows are redrawn only on request (static sun): ask again whenever
      // an area's scenery appears or leaves.
      onAreasChanged(){
        renderer.shadowMap.needsUpdate=true;
        // The camera arm collides with what is drawn: have it look again
        // whenever an area's scenery appears or leaves.
        const valley=wolfveilVillage.world.group;
        valley.userData.otsCameraRevision=(valley.userData.otsCameraRevision||0)+1;
      },
    }):null;
    if(regionStream){
      window.__gw3dRegionStreamer=regionStream; // name kept for existing console checks
      window.__gw3dAreaLoader=regionStream;
      // The whole valley in one scene: the loader draws everything as built.
      if(!areaScenes)regionStream.setEnabled(false);
    }
    // A portal scene holds one area: its loader never leaves it, so a stray
    // position (a teleport, the model briefly elsewhere) cannot hide this
    // scene's own ground and town for a frame. Only a gate changes the area.
    const loaderPosition=()=>{
      const position=modelRef.current?.position||initialAreaPosition;
      return areaScenes?keepInWolfveilArea(position,worldArea):position;
    };
    // Gateways: torii gates at every area portal, joined by spirit-veil
    // walls that let the player (and AI) cross a border only through a gate.
    // The veil walls are not drawn: what is past the border is cut away below.
    // If they cannot be built the world still starts, with open borders.
    let areaPortals=null;
    try{areaPortals=wolfveilVillage?createWolfveilAreaGates(wolfveilVillage.world,{area:areaScenes?worldArea:null,veil:false}):null;}
    catch(error){console.warn('Wolfveil area gates unavailable:',error);}
    // Portal scenes: whatever reaches past this area's border (trails, paved
    // roads, the river, the far half of a bridge, scattered grass, flowers,
    // rocks and trees) is cut off at the border, also as it streams in, so
    // nothing past a gate is drawn until the player goes through it.
    let areaScope=null;
    if(wolfveilVillage&&areaScenes){
      try{
        areaScope=createWolfveilAreaScope({area:worldArea,
          roots:()=>[wolfveilVillage.world.group,scene.getObjectByName('WV_4MileRadius_StreamingSolidMeadow'),
            scene.getObjectByName('Wolfveil_Classic_Reused_Suigen_Trees_Bamboo_Rocks')],
          exclude:()=>[areaPortals?.root,wolfveilVillage.world.group.getObjectByName('SWV_Streamed_OverworldFloor')],
          rebuildBoundsTree:geometry=>{geometry.boundsTree=new MeshBVH(geometry,{maxLeafTris:16});},
        });
        window.__gw3dAreaClip=areaScope?.report;
      }catch(error){console.warn('Wolfveil area border could not be cut:',error);}
    }
    const keepToArea=()=>{
      try{areaScope?.update();}
      catch(error){console.warn('Wolfveil area border stopped:',error);areaScope=null;}
    };
    // Walking through a gate thickens a screen mist; an area change flashes it.
    const areaMist=areaPortals?createWolfveilAreaCrossingMist(container):null;
    // Natural zones (flag, default OFF): the Jade Lantern Grotto loads as two
    // zones behind authored doorways and is released completely on exit.
    let naturalZones=null;
    if(wolfveilVillage&&!dedicatedMode&&wolfveilNaturalZonesEnabled()){
      try{
        naturalZones=createWolfveilNaturalZones({scene,container,
          onNotice:text=>showCombatNotice(text),
          requestShadowUpdate:()=>{renderer.shadowMap.needsUpdate=true;},
          addGroundMeshes:meshes=>{groundMeshes.push(...meshes);},
          removeGroundMeshes:meshes=>{for(const mesh of meshes){const i=groundMeshes.indexOf(mesh);if(i>=0)groundMeshes.splice(i,1);}},
          // Phase B.2: underground, stop drawing the classic world (the same
          // roots the world-variant switch hides) and the named valley layers.
          surfaceRoots:()=>collectWolfveilSurfaceRoots(scene,classicWorldRoots,{exclude:[modelRef.current]}),
          onSurfaceVisibility:()=>{const valley=wolfveilVillage.world.group;
            valley.userData.otsCameraRevision=(valley.userData.otsCameraRevision||0)+1;},
        });
        window.__gw3dNaturalZones=naturalZones;
      }catch(error){console.warn('Wolfveil natural zones unavailable:',error);naturalZones=null;}
    }
    // The owner's Mossburn cave dungeon (2026-12-05): a cave mouth on the atlas; walking in loads only the cave (the
    // map is hidden), the rune ring at its mouth chamber's back brings the player out again. It is the atlas's natural
    // zone: the game's ground, wall, checkpoint and camera hooks above and below serve it as they serve the grotto.
    if(ownerAtlasMap&&!dedicatedMode&&!naturalZones){
      try{
        const caveBoss={};
        mossburnCave=createMossburnCave({THREE,scene,worldRoot:fallenSkyRuntime.world.root,
          groundAt:(x,z)=>fallenSkyRuntime.world.getTerrainHeight(x,z),
          createCanvas:(w,h)=>Object.assign(document.createElement('canvas'),{width:w||1,height:h||1}),
          isSuppressed:()=>!!threadsStory?.getIsolatedArena?.(),
          hooks:{
            onNotice:text=>showCombatNotice(text),
            onVisibility:()=>{scene.userData.otsCameraRevision=(scene.userData.otsCameraRevision||0)+1;},
            teleport:({x,y,z,faceX,faceZ})=>{
              const actor=modelRef.current;if(!actor)return;
              clickToMove.cancel('cave');playerSwim.reset();playerAnim?.setSwimming?.(false);
              actor.position.set(x,Number.isFinite(y)?y:actor.position.y,z);
              syncFallenSkyStream({x,z});
              if(Number.isFinite(faceX))orbit.current.yaw=Math.atan2(x-faceX,z-faceZ);
              window.__localPlayerPos={x:actor.position.x,y:actor.position.y,z:actor.position.z};
              setPlayerPosition({x:actor.position.x,z:actor.position.z,yaw:orbit.current.yaw});
            },
            damagePlayer:fraction=>{
              const hud=getPlayerHUD();if(!hud||hud.hp<=0)return;
              const incoming=Math.max(1,Math.round((hud.maxHP||hud.hp||100)*fraction));
              const dmg=Math.max(0,incoming-absorbShield(incoming));
              if(dmg>0){setHP(Math.max(0,hud.hp-dmg));recordGame3DCombatEvent('taken',dmg,{source:'Cave trap'});}
            },
            movePlayer:(dx,dz)=>{const actor=modelRef.current;if(actor)moveWorldActor(actor,dx,dz,isMountedRef.current);},
            spawnBoss:position=>{
              try{
                // its own moves, warned on the floor (encounters/dungeonBossEncounter.mjs), in the cave's boss sanctum
                caveBoss.handle=createDungeonBossEncounter({THREE,scene,enemies,
                  def:mossburnGuardianDef(position,getPlayerHUD().level||1),
                  dungeon:{groundAt:(x,z)=>sampleGroundY(x,z),blocked:()=>false},
                  enemyStatsFor:getAXEEnemyStats,createCanvas:()=>document.createElement('canvas'),
                  getPlayer:dungeonBossPlayer,applyPlayerDamage:dungeonBossHitsPlayer,
                  notify:text=>{if(text)showCombatNotice(text);},
                  onCountChange:()=>setEnemyCount(enemies.filter(en=>en.alive&&!en.dying).length)});
                return caveBoss.handle;
              }catch(error){console.warn('Mossburn cave boss unavailable:',error);return null;}
            },
          }});
        naturalZones=mossburnCave;
        if(import.meta.env?.DEV)window.__gw3dMossburnCave=mossburnCave;
      }catch(error){console.warn('Mossburn cave unavailable:',error);mossburnCave=null;}
    }
    const onAreaMist=event=>{if(event?.detail?.gateway||event?.detail?.gatewayLabel)areaMist?.flash();};
    window.addEventListener('game3dWorldRegionChange',onAreaMist);
    // Veils are client presentation collision like buildings: never in a
    // server-owned duel body, never underground (cave tunnels pass under).
    const resolveAreaVeils=(position,from,radius)=>{
      if(!areaScenes||!areaPortals?.resolveCollision||dedicatedMode||region!=='wolfveil'||
        wolfveilVillage?.caveSystem?.isActive?.()||naturalZones?.isInside())return false;
      return areaPortals.resolveCollision(position,from,radius);
    };
    // Going through a gate, on foot or riding, travels to the area beyond it
    // at once (WolfveilGateTravel.mjs). Only this area's ground exists, so the
    // loader's switch 12 m past the border is out of reach: a bridge deck ends
    // there, a trail at the border. Teleports, caves and duels never travel.
    let lastGatePosition=null,arrivalMount=null;
    const gateTravelOpen=actor=>Boolean(areaScenes&&actor&&areaPortals?.gates?.length&&!(areaTravelStarted||dedicatedMode||region!=='wolfveil'||
        entryModeRef.current||wolfveilVillage?.caveSystem?.isActive?.()||naturalZones?.isInside()));
    // Crossing the gate's plane (a bridge deck runs on through the gate), or
    // standing in its opening past the plane after a long frame.
    const passAreaGate=()=>{
      const actor=modelRef.current;
      if(!gateTravelOpen(actor)){lastGatePosition=null;return;}
      const here={x:actor.position.x,z:actor.position.z};
      const pass=wolfveilGateTravel(lastGatePosition,here,{area:worldArea,gates:areaPortals.gates});
      lastGatePosition=here;
      if(pass)travelThroughGate(pass,actor);
    };
    // Walking or riding into the opening and being held up short of it (a
    // trail's ground ends at the border here): `dx`/`dz` is the step asked for.
    const pushAreaGate=(actor,fromX,fromZ,dx,dz)=>{
      if(!gateTravelOpen(actor))return;
      const pass=wolfveilGatePush({x:fromX,z:fromZ},actor.position,{x:dx,z:dz},
        {area:worldArea,gates:areaPortals.gates});
      if(pass)travelThroughGate(pass,actor);
    };
    const travelThroughGate=(pass,actor)=>{
      // A bridge landing is on the deck (in both scenes); elsewhere the
      // destination scene puts the player on its own ground.
      const deckY=sampleGroundY(pass.landing.x,pass.landing.z,actor.position.y);
      const landing={x:pass.landing.x,z:pass.landing.z,
        y:Number.isFinite(deckY)&&Math.abs(deckY-actor.position.y)<4?deckY:actor.position.y,
        yaw:orbit.current.yaw,heading:pass.heading,mounted:isMountedRef.current===true};
      areaTravelStarted=true;
      const info=wolfveilAreaInfo(pass.to);
      window.dispatchEvent(new CustomEvent('game3dWorldRegionChange',{detail:{
        from:worldArea,to:pass.to,label:info?.label||pass.to,side:info?.side||null,
        detail:info?.description||null,gateway:pass.gate.id,gatewayLabel:pass.gate.label}}));
      window.dispatchEvent(new CustomEvent('game3dPortalTravel',
        {detail:{target:'wolfveil-area',area:pass.to,gateway:pass.gate.id,landing}}));
    };
    const onPlatformGraphics=()=>{
      // Graphics presets may alter resolution/FPS, never reactivate hidden maps.
      regionStream?.setOptions({mode:'single',preloadMeters:0,
        releaseGpuMemory:true,releaseDelaySeconds:0,farScenery:false});
    };
    window.addEventListener(GAME3D_PLATFORM_GRAPHICS_EVENT,onPlatformGraphics);
    // In an explicitly E-entered cave session, movement's ground-step guard
    // must use the nearby real ramp contact rather than the overhead sealed
    // mountain. Outside (no cave session), the cave system returns no Y, so
    // the fully preserved surface roof remains the only valid floor.
    const caveAwareGroundY=(x,z,referenceY)=>{
      const ordinary=sampleGroundY(x,z,referenceY);
      if((region!=='wolfveil'&&region!==WOLFVEIL_CAVES_REGION)||suigenActive||!(wolfveilVillage?.caveSystem||wolfveilCaveDestination?.caveSystem)||
         !Number.isFinite(referenceY))return ordinary;
      const caveY=(wolfveilVillage?.caveSystem||wolfveilCaveDestination?.caveSystem)?.playerGroundY({x,y:referenceY,z});
      return Number.isFinite(caveY)&&Math.abs(caveY-referenceY)<=1.1
        ?caveY:ordinary;
    };
    // Clone-only ambient wildlife: one owner bird GLB, cosmetic flight only.
    const ambientBirds=wolfveilVillage?createWolfveilAmbientBirds({
      scene,quality:readGraphicsSettings().quality||'high',
      mobile:window.matchMedia?.('(pointer: coarse)')?.matches??false,
    }):null;
    const waterContact=wolfveilVillage
      ?createGame3DWaterContact(wolfveilVillage.river.water,{originZ:70,fog:scene.fog})
      :null;
    // Share the same wake rings and clock between foam and water normals.
    wolfveilVillage?.river?.bindContact?.(waterContact);
    // The cave is an entirely separate map, sharing only Game 3D's real
    // character, renderer, animations and combat systems.
    const wolfveilCaveDestination=region===WOLFVEIL_CAVES_REGION?createWolfveilCaveDestination(scene):null;
    const lunarDungeon = region===LUNAR_CAVE_REGION ? createLunarCaveDungeon(scene) : null;
    const astralDungeon = region===ASTRAL_DUNGEON_REGION ? createAstralDungeon(scene) : null;
    const grassGround=flatPlatform?createTemporaryPlatform(THREE,scene):fallenSkyPlayWorld?fallenSkyWorldRoot:fs2Dungeon?fs2Dungeon.ground:(wolfveilVillage?.ground||lunarDungeon?.ground||astralDungeon?.ground||wolfveilCaveDestination?.floor||buildGrassEnvironment(scene));
    const forestBiome = grassGround?.userData?.forestBiome;
    if(wolfveilCaveDestination)groundMeshes.push(...wolfveilCaveDestination.walkableSurfaces);
    else if(fallenSkyRuntime)syncFallenSkyStream(fallenSkyStart);
    else groundMeshes.push(...(grassGround.userData.walkableSurfaces || [grassGround]));
    // The owner's Japanese-Egyptian artisan town now replaces the old 80-tile
    // Blender town, while the authoritative Wolfveil terrain stays intact.
    const importedSpawnTown=region==='wolfveil'&&worldArea==='town'?installWolfveilArtisanTown(scene,{renderer,onReady:()=>{livingInkWorld?.refresh();for(const npc of questNPCs)snapToGround(npc.group,0);}}):null;
    const onArtisanModelSelect = event => importedSpawnTown?.selectShowroomModel(event.detail?.index ?? 0);
    window.addEventListener('game3dArtisanShowroomSelect', onArtisanModelSelect);
    // The town sits beside the valley builder in the scene; hand it to the
    // area loader so its buildings unload with the town area too.
    if(importedSpawnTown?.root)regionStream?.addUnits([importedSpawnTown.root]);
    const vortexLake=region==='wolfveil'&&worldArea===wolfveilAreaAtWorld({x:VORTEX_LAKE.centerX,z:VORTEX_LAKE.centerZ+70})
      ?createVortexLakeLandmark(scene,{
        sampleGroundY,
        addGroundMesh:mesh=>groundMeshes.push(mesh),
        removeGroundMesh:mesh=>{
          const i=groundMeshes.indexOf(mesh);
          if(i>=0)groundMeshes.splice(i,1);
        },
      }):null;
    window.__gw3dVortexLake=vortexLake;
    const wolfveilDungeonPortals=region==='wolfveil'||region===WOLFVEIL_CAVES_REGION
      ?createWolfveilDungeonPortals(scene,{mode:region==='wolfveil'?'surface':'destination',area:worldArea,
        exclude:naturalZones?['jade_lantern_grotto']:[]}):null; // the prototype doorway replaces that ring
    const lunarGate = region==='wolfveil'&&worldArea===wolfveilAreaAtWorld({x:LUNAR_CAVE_ENTRANCE.approachX,z:LUNAR_CAVE_ENTRANCE.approachZ}) ? createLunarMountainEntrance(scene,{sampleGroundY}) : null;
    const astralGate = region==='wolfveil'&&worldArea===wolfveilAreaAtWorld({x:ASTRAL_DUNGEON_ENTRANCE.approachX,z:ASTRAL_DUNGEON_ENTRANCE.approachZ}) ? createAstralMountainGate(scene,{sampleGroundY}) : null;
    if(wolfveilVillage?.walkableSurfaces?.length) groundMeshes.push(...wolfveilVillage.walkableSurfaces);
    // Streamed outer meadow + map-wide Sumi-e brushwork across terrain, mountains, caves & town.
    const livingMeadow=wolfveilVillage?createWolfveilLivingMeadow({
      scene, offsetZ:70, grassTileReplacement:wolfveilVillage.grassTileReplacement,
      addGroundMesh(mesh){groundMeshes.push(mesh);},
      removeGroundMesh(mesh){const index=groundMeshes.indexOf(mesh);if(index>=0)groundMeshes.splice(index,1);},
    }):null;
    livingMeadow?.update(0,{}, {x:0,z:0}, []);
    livingInkWorld = wolfveilVillage ? createWolfveilLivingSumiEMaterials({
      roots:[wolfveilVillage.world.group,livingMeadow?.root,importedSpawnTown?.root],
      level:resolveInkLevel(),
    }) : null;
    // Ultra-Sumi's extra full-frame and player-following grass render passes
    // were removed. Draw the existing Classic/Ink world without that subsystem.
    window.__gw3dAtomicLook=null;

    // Owner-required rollback: Classic Wolfveil is the actual live Game 3D
    // world. The complete Suigen map is preserved as an offline/archive asset,
    // NOT mounted into this renderer or even fetched from the network.
    // Selected real Suigen trees/bamboo/boulders load below as cosmetic GLBs.
    // Original terrain, NPCs, portals, player saves and collision stay Classic.
    const classicWorldRoots=[
      wolfveilVillage?.world?.group,importedSpawnTown?.root,livingMeadow?.root,
      // The Classic vortex and gates have different elevation than Suigen.
      vortexLake?.root,lunarGate?.root,astralGate?.root,
    ].filter(Boolean);
    const originalVisibility=new Map(classicWorldRoots.map(root=>[root,root.visible]));
    let suigenRuntime=null; // legacy branch compatibility only, never loaded
    let worldMapUnloaded=false;

    // Genuine source trees, bamboo and boulders are now SMALL isolated GLB
    // prefabs on Classic Wolfveil. Never import Suigen's 2400m terrain into
    // this display mode. Collision, quests, roads and player saves unchanged.
    let classicSuigenAccents=null,classicSuigenAccentPromise=null;
    const classicAccentAbort=new AbortController();
    const ensureClassicSuigenAccents=()=>{
      if(worldMapUnloaded||region!=='wolfveil'||!wolfveilVillage)return;
      if(classicSuigenAccents||classicSuigenAccentPromise)return;
      classicSuigenAccentPromise=loadClassicWolfveilSuigenAccents({
        scene,signal:classicAccentAbort.signal,
        // Classic village includes the actual +70m map placement and
        // authoritative style terrain grading, unlike imported Suigen.
        sampleGroundY:(x,z)=>wolfveilVillage.worldHeight(x,z),
        insideTravel:insideWolfveilClientGround,
        routeDistance:wolfveilRouteClearance,
        riverDistance:wolfveilDistanceToRiver,
        protectedTile:wolfveilIsProtectedSWTile,
        insideTown:insideWolfveilImportedTown,
        nearGameplaySite:(x,z,radius)=>
          
          Object.values(WOLFVEIL_SITES).some(site=>
            Math.hypot(x-site.x,z-(site.z+70))<radius+18),
      }).then(layer=>{
        if(worldMapUnloaded){layer?.dispose?.();return;}
        if(!layer)return;
        classicSuigenAccents=layer;
        layer.setVisible(!suigenActive);
        window.dispatchEvent(new CustomEvent('game3dClassicSuigenAssetsReady',
          {detail:layer.status}));
      }).catch(error=>{
        // Cosmetic network failure MUST NOT stop Classic Wolfveil or
        // replace the original trees with blank terrain.
        if(!worldMapUnloaded)
          console.warn('[Game3D Classic] Suigen accent pack unavailable; existing landscape retained.',error);
        classicSuigenAccentPromise=null;
      });
    };
    const showClassic=()=>{
      suigenActive=false;
      suigenGroundMeshes=[];
      suigenRuntime?.setVisible(false);
      for(const root of classicWorldRoots)
        root.visible=originalVisibility.get(root)??true;
      classicSuigenAccents?.setVisible(true);
      ensureClassicSuigenAccents();
    };
    const worldVariantStatus=detail=>{
      window.dispatchEvent(new CustomEvent(WORLD_VARIANT_STATUS_EVENT,{detail}));
    };
    // We previously changed only the default, but a persisted v2 Suigen
    // choice still selected the entire new map. Ignore ALL such selections.
    // The only world shown in Play is Classic Wolfveil + selected old Suigen
    // vegetation assets. No full-map loader can run from this code path.
    const applyWorldVariant=()=>{
      if(region!=='wolfveil'||worldMapUnloaded)return;
      showClassic();
      saveWolfveilWorldVariant(WORLD_VARIANT_CLASSIC);
      worldVariantStatus({variant:WORLD_VARIANT_CLASSIC,ready:true});
    };
    const onWorldVariantChange=()=>applyWorldVariant();
    const townPrompt=document.createElement('div');
    townPrompt.setAttribute('role','status');
    townPrompt.className='suigen-town-interaction-hint';
    townPrompt.style.cssText='position:absolute;left:50%;bottom:18%;transform:translateX(-50%);pointer-events:none;z-index:78;display:none;padding:7px 13px;border:1px solid #d3ac7f8a;background:#12202cee;color:#f5e7cf;border-radius:7px;font:13px Georgia,serif;white-space:nowrap;max-width:90vw;overflow:hidden;text-overflow:ellipsis';
    renderer.domElement.parentElement?.appendChild(townPrompt);
    let previousTownPrompt='';
    window.addEventListener(WORLD_VARIANT_EVENT,onWorldVariantChange);
    applyWorldVariant();
    // Explicit, opt-in clone map export. Captures the SAME assembled scene
    // seen in play; it never repositions or detaches world objects.
    const exportLiveGame3DMap = async ({allowPartialAssets=false,...options}={}) => {
      if (window.__gw3dScene !== scene) throw Error('The Game 3D world is no longer mounted');
      if (region === 'wolfveil' && !allowPartialAssets) {
        // The current map retires legacy housing in some regions; only require
        // the optional house GLB when residence placements actually exist.
        const hasResidence=wolfveilVillage?.town?.buildings?.some(b=>b.kind==='residence');
        if(hasResidence){
          const houses=await wolfveilVillage?.houseModels?.ready;
          if(!houses)throw Error('Wolfveil house GLB unavailable: refusing incomplete full-map export');
        }
        let checks = 0;
        while (importedSpawnTown?.status === 'loading' && checks++ < 120) {
          await new Promise(resolve => setTimeout(resolve, 250));
        }
        if (importedSpawnTown?.status !== 'ready')
          throw Error('Wolfveil imported town GLB not ready: refusing incomplete full-map export');
      }
      const {exportGame3DFullMap} = await import('./mapExport/Game3DFullMapExporter.mjs');
      // The caves hide their buried interior while the player is on the
      // surface; an export must still contain every tunnel and chamber.
      const exportScene=()=>exportGame3DFullMap({...options,scene,region});
      const caves=wolfveilVillage?.caveSystem;
      const performExport=()=>caves?.withInteriorShown
        ?caves.withInteriorShown(exportScene):exportScene();
      // Export ALL original static meshes, not only today's loaded chunks.
      return regionStream?regionStream.withFullMapExport(performExport):performExport();
    };
    window.exportGame3DMap = exportLiveGame3DMap;
    mapReady = true;
    // Flush any spawn snapping that queued before this point (none in practice
    // since this runs synchronously, but kept for safety).
    pendingFootings.forEach((fn) => fn());
    pendingFootings.length = 0;

    // Helper: stand an object on the terrain at (x,z). If map isn't ready yet,
    // queue the snap for after the FBX finishes loading.
    const snapToGround = (obj3d, footOffset = 0) => {
      const apply = () => {
        const y = sampleGroundY(obj3d.position.x, obj3d.position.z);
        if (y !== null) obj3d.position.y = y + footOffset;
      };
      if (mapReady) apply();
      else pendingFootings.push(apply);
    };

    // Generic capsule NPCs removed; only real quest NPC assets remain.
    const npcs = [];

    // Shared FBX loader (used for player + enemies + quest NPCs)
    const loader = new FBXLoader();
    // One reusable FBX source per world; each actor gets its own skeleton.
    const creatureSource = createSharedSkinnedFBXSpawner(loader, CREATURE_MODEL_URL);
    // Load ahead of later quest spawns, without blocking the first frame.
    if (region === 'wolfveil') {
      const warm = () => { void creatureSource.warm().catch(() => {}); };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 3000 });
      else setTimeout(warm, 1500);
    }
    const clock = new THREE.Clock();
    const playerModelRef = { current: null };

    // Quest-NPC idle clip — uses the ARCHER idle (player-style anim set), not the
    // mutant idle that enemies use. Quest NPCs must ONLY play this idle.
    const questNPCIdleClipPromise = flatPlatform?Promise.resolve(null):new Promise((resolve) => {
      loader.load(
        ANIMATION_URLS.idle,
        (animFbx) => resolve(animFbx.animations?.[0] || null),
        undefined,
        () => resolve(null),
      );
    });

    // Quest NPC — cloned archer model, spawned right next to the player.
    const questNPCs = []; // populated after ARCHER_URL loads below
    let livingQuestEntity = null; // { group, mixer } — oversized Living Quest NPC

        // COMPANION SPAWN — rideable mount (GLB w/ embedded clips OR FBX w/ separate idle+walk anim files).
    let companionAssetVersion = 0;
    let companionAssetDisposed = false;
    let companionSecondaryRig = null; // actual Faction 3 mount, never rider/camera
    let companionCameraFade = null; // restore materials when switching pets/regions
    let factionThreeLastRunAt = -Infinity; // absorb tiny follower/terrain state flickers
    let mountedRider = null;
    let mountedWeapon = null;
    let heldBowPresentation = null;
    let weaponCombos = null; // Claude's rig-fitted sword and bow attack clips; cosmetic only.
    let heldBowPlayer = null;
    let mountedRiderPlayer = null;
    let mountedRiderMount = null;
    let mountAppearanceSeconds = 0, mountedAttackSeconds = 0; // weapon is drawn while riding only briefly after an attack
    const restoreMountedRider = () => {
      mountedWeapon?.dispose();
      mountedWeapon = null;
      mountedRider?.restore();
      mountedRider = null;
      mountedRiderPlayer = null;
      mountedRiderMount = null;
      mountAppearanceSeconds = 0;
    };
    const loadCompanionAsset = (companionDef) => {
      const assetVersion = ++companionAssetVersion;
      if (flatPlatform || !companionDef) return;
      const setupCompanion = (companionModel, embeddedClips = []) => {
        if (companionAssetDisposed || assetVersion !== companionAssetVersion) return;
        // Keep the navigation root aligned with world +Z while the actual
        // Faction 3 animal mesh faces the same bearing as its anatomy.
        // This inner-only correction never changes the player's motion/yaw.
        const {worldRoot: companionWorldRoot} =
          createFactionThreeFacingFrame(companionModel, companionDef);
        const box = new THREE.Box3().setFromObject(companionWorldRoot);
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const compScale = (1.7 / maxDim) * (companionDef.scale || 1.0);
        companionWorldRoot.scale.setScalar(compScale);
        companionWorldRoot.position.set(
          companionDef.spawnPos[0],
          companionDef.spawnPos[1],
          companionDef.spawnPos[2],
        );

        companionModel.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = !node.isSkinnedMesh;
            node.receiveShadow = true;
          }
        });

        // Golden friendly ring under the companion
        const ringGeo = new THREE.RingGeometry(0.8 / compScale, 1.05 / compScale, 32);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.02 / compScale;
        companionWorldRoot.add(ring);

        scene.add(companionWorldRoot);
        companionCameraFade?.dispose();
        companionCameraFade=createCompanionCameraFade(companionWorldRoot);
        snapToGround(companionWorldRoot, 0);
        // Anchor repair is calculated after placement, before animation;
        // spring motion remains driven only by the mount's own transform.
        companionSecondaryRig?.dispose();
        companionSecondaryRig=createFactionThreeMountRig(companionModel,companionDef);

        const compMixer = new THREE.AnimationMixer(companionModel);
        companionGroupRef.current = companionWorldRoot;
        companionMixerRef.current = compMixer;

        // Helper: bind idle + walk clips onto this companion's mixer.
        // Used both for embedded-clip and external-clip flows.
        const bindCompanionClips = (clips) => {
          if (companionAssetDisposed || assetVersion !== companionAssetVersion) return;
          const findClip = (substr) => {
            if (!substr || !clips.length) return null;
            const lc = substr.toLowerCase();
            return clips.find((c) => (c.name || '').toLowerCase().includes(lc)) || null;
          };
          const idleClip = findClip(companionDef.idleClipName) || clips[0];
          const walkClip = findClip(companionDef.walkClipName) || clips[1] || clips[0];
          const runClip  = findClip(companionDef.runClipName)  || clips[2] || null;
          const flyClip  = findClip('fly'); // ridden flight (mountAnimations.withMountFlightClip, or the GLB's own Fly)
          if (flyClip && flyClip !== idleClip && flyClip !== walkClip && flyClip !== runClip) {
            const fly = compMixer.clipAction(flyClip);
            fly.setEffectiveTimeScale(1.0);
            companionFlyActionRef.current = fly;
          }
          if (idleClip) {
            const idle = compMixer.clipAction(idleClip);
            companionIdleActionRef.current = idle;
            idle.reset().fadeIn(0.2).play();
          }
          if (walkClip && walkClip !== idleClip) {
            const walk = compMixer.clipAction(walkClip);
            walk.setEffectiveTimeScale(1.0);
            companionWalkActionRef.current = walk;
          }
          if (runClip && runClip !== idleClip && runClip !== walkClip) {
            const run = compMixer.clipAction(runClip);
            run.setEffectiveTimeScale(1.0);
            companionRunActionRef.current = run;
          }
        };

        if (companionDef.modelFormat === 'glb' &&
            (embeddedClips.length > 0 || companionDef.animationSource?.startsWith('baby-wolf-'))) {
          // Split the dog's authored timeline and bake it onto the target's
          // actual bind pose; never bind dog tracks directly to a different rig.
          prepareMountAnimationClips(companionModel, embeddedClips, companionDef)
            .then(bindCompanionClips)
            .catch(err => console.error('Mount animation preparation error:', err));
        } else if (companionDef.modelFormat === 'glb' && companionDef.animationSource !== 'none') {
          // Legacy mesh — source idle / walk clips from the admin AnimationFBX
          // library (folder = "companion"). See companionAnimationLoader.js.
          loadCompanionFolderClips(loader)
            .then((clips) => bindCompanionClips(clips))
            .catch((err) => console.error('Companion AnimationFBX load error:', err));
        } else if (companionDef.modelFormat !== 'glb') {
          // FBX format — load idle + walk anim files separately via FBXLoader
          loader.load(companionDef.idleAnim, (af) => {
            if (af.animations?.[0]) {
              const idle = compMixer.clipAction(af.animations[0]);
              companionIdleActionRef.current = idle;
              idle.reset().fadeIn(0.2).play();
            }
          });
          loader.load(companionDef.walkAnim, (af) => {
            if (af.animations?.[0]) {
              const walk = compMixer.clipAction(af.animations[0]);
              walk.setEffectiveTimeScale(0.7);
              companionWalkActionRef.current = walk;
            }
          });
        }
      };

      if (companionDef.modelFormat === 'glb') {
        // For glTF bundles (separate .bin + textures), wire a LoadingManager
        // whose URLModifier maps relative paths to absolute Base44 URLs.
        const compManager = createCompanionLoadingManager(THREE, companionDef);
        const gltfLoader = compManager ? new GLTFLoader(compManager) : new GLTFLoader();
        const failToPreviousModel = err => {
          if (companionAssetDisposed || assetVersion !== companionAssetVersion) return;
          if (companionDef.previousModelUrl) {
            console.warn('Faction pet asset unavailable; restoring previous rig', err);
            // Incrementing the asset generation invalidates any still-pending
            // callbacks. The old rig needs its original dog retarget profile.
            loadCompanionAsset({
              ...companionDef,
              modelUrl: companionDef.previousModelUrl,
              previousModelUrl: null,
              // A shipped re-rig falls back to its hosted original with that file's own animation path.
              animationSource: companionDef.previousAnimationSource || companionDef.animationSource,
              animationRigProfile: companionDef.previousAnimationRigProfile ?? null,
            });
          } else console.error('Companion GLB load error:', err);
        };
        gltfLoader.load(
          companionDef.modelUrl,
          (gltf) => {
            const root = gltf.scene || gltf.scenes?.[0];
            if (root) capObjectTextures(root); // a mount's 2048 textures at 1024 (performance/textureCap.mjs)
            if (root) setupCompanion(root, gltf.animations || []);
            else failToPreviousModel(new Error('Companion GLB has no scene'));
          },
          undefined,
          failToPreviousModel,
        );
      } else {
        loader.load(companionDef.modelUrl, (fbx) => setupCompanion(fbx, []));
      }
    };
    // The mount and the Companion tab share this SAME model, even when the
    // player changes their active mount mid-session. No scene or map reload.
    let renderedCompanionId = companionDefRef.current?.id || null;
    loadCompanionAsset(companionDefRef.current);
    const unsubCompanionAsset = subscribeCompanion(snapshot => {
      const nextId = snapshot.activeCompanionId || null;
      if (nextId === renderedCompanionId) return;
      renderedCompanionId = nextId;
      ++companionAssetVersion; // invalidate in-flight GLB/FBX callbacks
      if (isMountedRef.current) {
        restoreMountedRider();
        isMountedRef.current = false;
        playerAnim?.setMounted?.(false);
        playerStateMachine.setMounted(false);
        setIsMounted(false);
        setMounted(false);
        setAXEMountRiding(false);
        if (modelRef.current) modelRef.current.visible = true;
      }
      const previous = companionGroupRef.current;
      companionSecondaryRig?.dispose();
      companionSecondaryRig=null;
      companionCameraFade?.dispose();
      companionCameraFade=null;
      factionThreeLastRunAt=-Infinity;
      companionGroupRef.current = null;
      companionMixerRef.current?.stopAllAction?.();
      companionMixerRef.current = null;
      companionIdleActionRef.current = null;
      companionWalkActionRef.current = null;
      companionRunActionRef.current = null;
      companionFlyActionRef.current = null;
      companionCurrentAnimRef.current = 'idle';
      if (previous) {
        scene.remove(previous);
        previous.traverse(node => {
          node.geometry?.dispose?.();
          const materials = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
          materials.forEach(material => material.dispose?.());
        });
      }
      companionDefRef.current = getCompanionById(nextId);
      loadCompanionAsset(companionDefRef.current);
    });

    // Enemy spawns — mutant model patrolling between waypoints
    const enemies = [];
    let lastDungeonMapSync=0;
    let lastWolfveilMapSync=0;
    let lastFallenSkyMapSync=0;
    if(region===LUNAR_CAVE_REGION||region===ASTRAL_DUNGEON_REGION) clearLunarCaveMapEnemies();
    if(region==='wolfveil') clearWolfveilLiveMap();
    if(fallenSkyPlayWorld||fs2DungeonRegion) clearFallenSkyLiveMap();
    // Keep all ordinary enemy AI in the existing GameWorld3D loop. Do not
    // update the separate legacy EnemyAISystem as a second, competing AI.
    const enemyTelegraphs = createEnemyAttackTelegraphs(scene);
    // Remote kill listener: peer killed an enemy → kill it here too.
    const handleRemoteAction = (e) => {
      const d = e.detail; if (!d || d.kind !== 'enemy_killed') return;
      const t = enemies.find((en) => en.id === d.enemy_id && en.alive && !en.dying);
      if (!t || t.wolfveilVisualSpawn) return;
      enemyTelegraphs.clear(t);
      t.respawnAt = t.isQuestSpawn ? null : performance.now() + 10000; t.dying = true; t.deathTimer = 0; t.hp = 0;
      if (t.walkAction) t.walkAction.fadeOut(0.15);
      if (t.runAction) t.runAction.fadeOut(0.15);
      if (t.idleAction) t.idleAction.fadeOut(0.15);
      if (cachedDeathClip && t.mixer) { const da = t.mixer.clipAction(cachedDeathClip); da.setLoop(THREE.LoopOnce); da.clampWhenFinished = true; da.reset().fadeIn(0.15).play(); }
      setEnemyCount(enemies.filter((en) => en.alive && !en.dying).length);
    };
    window.addEventListener('webrtcRemoteAction', handleRemoteAction);
    // Each playerSkillStrike is already one timed hit emitted by skillExecutor.
    // Keep each one instead of collapsing repeated events into attackPressed.
    const skillStrikeQueue = createCombatActionQueue();
    let wingCastUntil = 0; // local presentation only; never gates attacks or movement
    const handlePlayerSkillStrike = (e) => {
      skillStrikeQueue.enqueueSkillStrike(e.detail || {});
      wingCastUntil = Math.max(wingCastUntil, performance.now() + 180);
    };
    const handleAXEAerialSkillCast = () => {
      playerAnim?.requestJump?.();
    };
    // A skill cast's beam and burst light the scene through one light each, there from before the first frame until
    // teardown (vfx/sharedEffectLight.mjs): a light per cast changed the scene's light count, and three.js then
    // recompiled every lit material in the middle of the fight.
    const playerCastLight = createPlayerCastLight(scene);
    const skillUseBurstLight = createSkillUseBurstLight(scene);
    // Companion abilities, legacy spells and the level-up celebration borrow lights from this pool, for the same
    // reason (vfx/effectLightPool.mjs).
    const effectLightPool = createEffectLightPool(scene);
    const handlePlayerSkillCastStart = (e) => {
      const duration = e.detail?.duration || 0.45;
      wingCastUntil = Math.max(wingCastUntil, performance.now() + Math.max(180, Math.min(10000, (Number(duration) || .45) * 1000)));
      // Arcana spells (skills/magic) bring their own effect and name a cast gesture: play only that gesture.
      if (e.detail?.gesture && momentGestures.play(e.detail.gesture, { seconds: duration })) return;
      activeEffects.current.push(createPlayerCastLightBeam({
        scene,
        loader: worldGltfLoader,
        playerRef: modelRef,
        getGroundY: (x, z) => sampleGroundY?.(x, z) ?? 0,
        duration,
        castLight: playerCastLight,
      }));
      // The skill's own moment: a burst in the weapon family's color and a power-surge gesture layered over
      // whatever strike the cast plays. Presentation only; nothing here changes the cast.
      const castSkill = getSkillById(e.detail?.skillId);
      activeEffects.current.push(createSkillUseBurst({
        scene, playerRef: modelRef, getGroundY: (x, z) => sampleGroundY?.(x, z) ?? 0,
        color: skillBurstColor(castSkill?.weapon_type), duration: Math.max(0.5, Math.min(0.9, duration)),
        burstLight: skillUseBurstLight,
      }));
      momentGestures.play('skillCast', { seconds: Math.max(0.45, Math.min(0.8, duration)) });
    };
    // A level actually gained (playerHUDStore.awardXP through this world's XP paths): light pillar, rings,
    // sparks and a cheer; LevelUpToastListener shows the HUD toast on the same event.
    const handlePlayerLevelUp = () => {
      activeEffects.current.push(createLevelUpCelebration({
        scene, playerRef: modelRef, getGroundY: (x, z) => sampleGroundY?.(x, z) ?? 0,
      }));
      momentGestures.play('levelUp');
    };
    window.addEventListener('playerLevelUp', handlePlayerLevelUp);
    window.addEventListener('playerSkillStrike', handlePlayerSkillStrike);
    // Mount Soul Fusion absorbed the mount: run the normal dismount on the next frame
    const handleForceDismount = () => { if (isMountedRef.current) mountToggleRef.current = true; };
    window.addEventListener('axeMountForceDismount', handleForceDismount);
    window.addEventListener('playerSkillCastStart', handlePlayerSkillCastStart);
    const clearWingCast = () => { wingCastUntil = 0; };
    window.addEventListener('playerSkillCastCancel', clearWingCast);
    window.addEventListener('axeAerialSkillCast', handleAXEAerialSkillCast);

    // Boss entities — declared early so the bus + minion spawner can close over it.
    const bossEntities = [];
    // Expose live arrays for world-sync layer (after both are declared).
    window.__gw3dEnemies = enemies; window.__gw3dBosses = bossEntities;
    window.dispatchEvent(new CustomEvent('gw3dSceneReady'));
    // When Luna's real architecture fails, the fallback geometry is intentionally
    // empty. The client and dedicated worker still enforce the authored palace
    // footprint. Tell players that this area is temporarily restricted rather
    // than leaving an unexplained invisible barrier after removing old platforms.
    if(wolfveilVillage?.palaceLoadStatus==='fallback_source_unavailable'){
      showCombatNotice('Luna mansion failed to load. Placeholder platforms are removed; this area remains restricted. Refresh the preview.');
    }

    // ─── Boss Encounter Controller ──────────────────────────────────────────
    // Single source of truth for "boss encounter" mode. While active: quest NPCs
    // hide, boss music plays, combat dialogue is scoped to the fight. Boss attack
    // patterns (tornado-lift-beam, telegraphs, grab chains) gate on this later.
    const bossEncounter = createBossEncounterController({
      setActiveDialogue,
      setQuestNPCSuppressed,
      startBossMusic: () => {
        window.dispatchEvent(new CustomEvent(BOSS_MUSIC_STARTED));
        stopLoopSound('bgm_character_select');
        stopLoopSound('bgm_dashboard');
        startLoopSound('bgm_boss', { volume: 0.55 });
      },
      stopBossMusic: () => {
        stopLoopSound('bgm_boss');
        window.dispatchEvent(new CustomEvent(BOSS_MUSIC_STOPPED));
      },
    });
    window.__gw3dBossEncounter = bossEncounter;

    // World-boss special abilities are temporarily disabled. The boss itself
    // stays in the world and can move / take damage, but tornado, beam, meteor,
    // summon and telegraph systems cannot fire or spam the player.
    const bossTornadoLiftBeam = {
      start: () => false,
      update: () => ({ lockMovement: false, forcedFall: false }),
      isActive: () => false,
      cancel: () => {},
    };
    const cameraShake = { update: () => {}, shake: () => {}, dispose: () => {} };
    const bossTelegraphs = {
      update: () => {},
      spawnLine: () => false,
      spawnCircle: () => false,
      dispose: () => {},
    };
    const detachBossBus = () => {};
    window.__gw3dBossTornadoLiftBeam = null;
    window.__gw3dCameraShake = null;
    window.__gw3dBossTelegraphs = null;

    // Boss combat dialogue remains available for encounter/HP feedback only.
    const bossDialogue = createBossCombatDialogue({ setActiveDialogue });
    window.__gw3dBossDialogue = bossDialogue;

    // Pre-load enemy creature clips once (shared across all enemies).
    // These come from the "creature" folder in admin → AnimationFBX manager
    // (Survivor A Lusth model + mutant animation set).
    const walkClipPromise = flatPlatform?Promise.resolve(null):new Promise((resolve) => {
      loader.load(CREATURE_ANIMATION_URLS.walk, (animFbx) => resolve(animFbx.animations?.[0] || null), undefined, () => resolve(null));
    });
    const idleClipPromise = flatPlatform?Promise.resolve(null):new Promise((resolve) => {
      loader.load(CREATURE_ANIMATION_URLS.idle, (animFbx) => resolve(animFbx.animations?.[0] || null), undefined, () => resolve(null));
    });
    // Existing mutant clips are preserved for quest/dungeon enemies. C1 uses
    // its separate admin-bound run/kick/death assets below, not mutant clips.
    const runClipPromise=Promise.resolve(null);
    const deathClipPromise = flatPlatform?Promise.resolve(null):new Promise((resolve) => {
      loader.load(CREATURE_ANIMATION_URLS.death, (animFbx) => resolve(animFbx.animations?.[0] || null), undefined, () => resolve(null));
    });
    // Use the mutant "punch" animation for attacks (different from the default
    // "swiping" attack so the player sees variety in enemy strikes).
    const attackClipPromise = flatPlatform?Promise.resolve(null):new Promise((resolve) => {
      loader.load(CREATURE_ANIMATION_URLS.punch, (animFbx) => resolve(animFbx.animations?.[0] || null), undefined, () => resolve(null));
    });
    // Cache the death + attack clips once they load so we can reuse them per-enemy
    let cachedDeathClip = null;
    let cachedAttackClip = null;
    deathClipPromise.then((clip) => { cachedDeathClip = clip; });
    attackClipPromise.then((clip) => { cachedAttackClip = clip; });

    // Helper: pick a random wander point inside the enemy's zone
    const pickWanderTarget = (enemy) => {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * ENEMY_WANDER_RADIUS;
      const tx = enemy.group.position.x + Math.cos(angle) * dist;
      const tz = enemy.group.position.z + Math.sin(angle) * dist;
      // Clamp to zone bounds
      const dx = tx - enemy.zoneCenter[0];
      const dz = tz - enemy.zoneCenter[2];
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > enemy.zoneRadius) {
        const k = enemy.zoneRadius / d;
        enemy.target = new THREE.Vector3(
          enemy.zoneCenter[0] + dx * k,
          enemy.group.position.y,
          enemy.zoneCenter[2] + dz * k,
        );
      } else {
        enemy.target = new THREE.Vector3(tx, enemy.group.position.y, tz);
      }
    };

    // Spawn the visible world boss (creature model x7, 1000x HP). isBoss=true
    // keeps it outside the '=' visibility toggle. The autonomous attack cycle
    // above fires scripted patterns using this entity as the beam origin.
    // Default world boss disabled: this scene is for movement, animation and
    // combat-system experiments. Preserve dungeon-boss APIs for future modes.
    setBosses([]);
    // The vortex dungeons' and the raids' bosses (owner 2026-12-05: "Each boss should have their own attack patterns
    // ... They should be able to attack you"): encounters/dungeonBossEncounter.mjs, one per dungeon region.
    if(fs2Dungeon&&!dedicatedMode){
      try{
        dungeonBoss=createDungeonBossEncounter({THREE,scene,region,dungeon:fs2Dungeon,enemies,bossEntities,setBosses,
          enemyStatsFor:getAXEEnemyStats,createCanvas:()=>document.createElement('canvas'),
          getPlayer:dungeonBossPlayer,applyPlayerDamage:dungeonBossHitsPlayer,
          notify:text=>{if(text)showCombatNotice(text);},
          onCountChange:()=>setEnemyCount(enemies.filter(en=>en.alive&&!en.dying).length),
          onDefeat:boss=>window.dispatchEvent(new CustomEvent('dungeonBossDefeated',{detail:{
            bossId:boss?.bossDefinitionId||boss?.id||null,region}})),
        });
        if(dungeonBoss&&import.meta.env?.DEV)window.__gw3dDungeonBoss=dungeonBoss;
      }catch(error){console.warn('Dungeon boss unavailable:',error);dungeonBoss=null;}
    }
    // Wolfveil's existing quarry site is outside the protected hometown.
    // The hosted GLB is fetched only when the player approaches the quarry.
    // The encounter has exactly one ability: a warned jump-and-ground slam.
    const quarryDragon = region === 'wolfveil'&&worldArea===wolfveilAreaAtWorld({x:WOLFVEIL_SITES.quarry.x,z:WOLFVEIL_SITES.quarry.z+70}) ? createQuarryDragonBoss({
      loader: worldGltfLoader,
      scene,
      bossEntities,
      setBosses,
      sampleGroundY: sampleTileGroundY,
      spawnPosition: {
        x: WOLFVEIL_SITES.quarry.x,
        z: WOLFVEIL_SITES.quarry.z + 70, // createWolfveilVillage(originAtMarket:true)
      },
      getPlayerPosition: () => {
        const position = modelRef.current?.position;
        return position ? { x: position.x, z: position.z, alive: getPlayerHUD().hp > 0 } : null;
      },
      applyPlayerDamage: (incoming) => {
        const player = getPlayerHUD();
        if (!player || player.hp <= 0) return;
        const damage = Math.max(0, incoming - absorbShield(incoming));
        if (damage > 0) setHP(Math.max(0, player.hp - damage));
      },
      onEngage: (boss) => {
        if (!bossEncounter.isActive()) {
          bossEncounter.start({ bossId: boss.id });
          bossEncounter.beginCombat();
        }
      },
    }) : null;
    // The Threads of Our Pain intro (M01-M03) and the story dragons: the owner's atlas map only.
    // Its chapters are quest-list entries in every world, so the Quest Logbook shows them wherever the
    // player is; only the story runtime below (the atlas map) accepts, advances and completes them.
    installThreadsStoryQuests(QUESTS);
    bindDragonPowerCharacter(() => getActiveCharacter()?.id);
    const threadsStory = ownerAtlasMap ? createThreadsStoryRuntime({
      THREE, scene, world: fallenSkyRuntime.world,
      sampleGroundY: (x, z) => sampleGroundY(x, z),
      characterId: String(getActiveCharacter()?.id || 'default'),
      getCharacterId: () => getActiveCharacter()?.id,
      getPlayer: () => {
        const actor = modelRef.current;
        if (!actor) return null;
        const hud = getPlayerHUD();
        return { x: actor.position.x, y: actor.position.y, z: actor.position.z, alive: hud.hp > 0, maxHp: hud.maxHP || hud.hp || 100,
          level: hud.level || 1, name: getActiveCharacter()?.name || null };
      },
      teleportPlayer: (x, z, faceX, faceZ) => {
        const actor = modelRef.current;
        if (!actor) return;
        syncFallenSkyStream({ x, z });
        const ground = sampleGroundY(x, z);
        actor.position.set(x, Number.isFinite(ground) ? ground : actor.position.y, z);
        if (Number.isFinite(faceX)) orbit.current.yaw = Math.atan2(x - faceX, z - faceZ);
        window.__localPlayerPos = { x: actor.position.x, y: actor.position.y, z: actor.position.z };
        setPlayerPosition({ x: actor.position.x, z: actor.position.z, yaw: orbit.current.yaw });
      },
      // the story's characters at 1024 textures (performance/textureCap.mjs: a quarter of the memory, a faster first frame)
      loadGltf: (url) => worldGltfLoader.loadAsync(url).then((gltf) => { capObjectTextures(gltf.scene); return gltf; }),
      bossEntities, setBosses, enemyStatsFor: getAXEEnemyStats,
      applyPlayerDamage: (incoming) => {
        const player = getPlayerHUD();
        if (!player || player.hp <= 0 || dodgeVanish.active) return; // a blink dodge passes through
        if (execution.isActive()) return; // the hero is unhurt while executing (combat/execution)
        const damage = Math.max(0, incoming - absorbShield(incoming));
        if (damage > 0) setHP(Math.max(0, player.hp - damage));
      },
      createCanvas: () => document.createElement('canvas'),
      playAudio: (url) => { const a = new Audio(url); a.volume = 0.9; a.play().catch(() => {}); return a; },
      fetchJson: (url) => fetch(url).then((r) => (r.ok ? r.json() : null)),
      // The chapters in the Quest Logbook and HUD tracker (a projection of the story, threadsQuestLog.mjs)
      // and their one-time experience, through the same payout as every other quest.
      questLog: {
        getState: getQuestState,
        accept: (quest) => acceptQuest(quest.id, quest),
        report: (quest, event) => reportQuestEvent([quest], event),
        complete: (quest) => completeQuest(quest.id, quest),
      },
      awardStoryXp: ({ xp }) => { payQuestExperience({ xp, showFloat: true }); return true; },
    }) : null;
    if (threadsStory) window.__threadsStory = threadsStory; // QA and the play-through
    if (threadsStory) arenaCollision = createArenaCollisionRules({ world: fallenSkyRuntime.world, getArena: () => threadsStory.getIsolatedArena() });
    // A SECOND instance of the same real GLB dragon watches the new lake
    // from the eastern mountain rim. It loads only when a player explores
    // nearby; the old quarry encounter, boss HP system and animations stay.
    const lakeStormDragon=null;
    const pendingAXEDungeonBossSpawns = new Set();
    window.__gw3dSpawnAXEDungeonBoss = ({
      bossDef,
      position,
      sessionId = null,
      roomId = null,
    } = {}) => {
      if (flatPlatform || !bossDef?.id || !position) return null;
      const runtimeId = `${bossDef.id}::${sessionId || 'runtime'}`;
      const alreadyLive = bossEntities.some((boss) =>
        boss?.id === runtimeId &&
        boss.alive !== false &&
        !boss.dying &&
        !boss.defeated
      );
      if (alreadyLive || pendingAXEDungeonBossSpawns.has(runtimeId)) return null;
      pendingAXEDungeonBossSpawns.add(runtimeId);
      return spawnWorldBoss({
        loader,
        scene,
        snapToGround,
        bossEntities,
        setBosses,
        walkClipPromise,
        idleClipPromise,
        bossDefOverride: bossDef,
        spawnPosition: position,
        instanceId: runtimeId,
        metadata: {
          dungeonBossId: bossDef.id,
          dungeonSessionId: sessionId,
          dungeonRoomId: roomId,
        },
        onSpawn: () => pendingAXEDungeonBossSpawns.delete(runtimeId),
      });
    };

    // Wolfveil's actual quarry/ravine/wolfstone outlands have their own
    // fixed, steep-ground-checked encounter sites. The SAFE settlement and
    // legacy AXE arena coordinates are not mixed. These client visuals are
    // not an authoritative server enemy/XP/loot seed.
    // The owner's atlas map has the owner's own monster groups (monsters/ownerMonsterRuntime.mjs, 2026-12-05) in
    // place of the old stand-in creatures, which were spawned there hidden.
    const enemySpawnDefinitions=flatPlatform||fs2DungeonRegion||ownerAtlasMap?[]:region===LUNAR_CAVE_REGION
      ?LUNAR_CAVE_TRAINING_SPAWNS
      :region===ASTRAL_DUNGEON_REGION?ASTRAL_MONSTER_SPAWNS
      :region==='wolfveil'?selectWolfveilGroundedEnemySpawns(sampleGroundY)
        .filter(spawn=>wolfveilAreaAtWorld({x:spawn.home[0],z:spawn.home[2]})===worldArea):ENEMY_SPAWNS;
    // The 150 planned zombie camp spawns are proximity-streamed at most
    // 30 rigged enemies at once. The single GameWorld3D AI/XP loop owns them.
    // On the atlas the same horde is the owner's crazed ogres (monsters/atlasOgreCamps.mjs, owner 2026-12-05): camps of
    // five to seven over the map, drawn ogre-sized, away while a dragon fight or the cave has the map.
    const zombieCamps=region==='wolfveil'
      ?createWolfveilZombieHordeRuntime({
          scene,loader,enemies,sampleGroundY,onCountChange:setEnemyCount,
        })
      :ownerAtlasMap&&!dedicatedMode?createWolfveilZombieHordeRuntime({
          scene,loader,enemies,sampleGroundY,onCountChange:setEnemyCount,
          planned:planAtlasOgreCamps().spawns,height:ATLAS_OGRE_CAMPS.height,namePrefix:'Crazed Ogre',
          // owner 21:17 "reduce their poly count": the horde's mesh simplified once, before any ogre is cloned
          simplify:root=>simplifyModelMeshes(root,OGRE_MESH_DETAIL),
          // the owner's monsters: always drawn and fighting, not hidden with the old stand-ins ('=' is off on the atlas)
          ownerMonster:{species:'crazedOgre'},
          maxActive:14,minGroundY:.6,
          isSuppressed:()=>!!threadsStory?.getIsolatedArena?.()||!!mossburnCave?.isInside(),
        }):null;
    if(typeof window!=='undefined')window.__gw3dZombieCamps=zombieCamps;
    // The owner's monsters on the atlas (2026-12-05): groups of up to five, brought in near the player; the game's own
    // AI, combat, XP and loot apply. None while a dragon fight has the map unloaded (story/threads/dragonArenaIsolation.mjs).
    const ownerMonsters=ownerAtlasMap?createOwnerMonsterRuntime({
      THREE,scene,enemies,enemyStatsFor:getAXEEnemyStats,tierFor:getEnemyTierByName,
      sampleGroundY:(x,z)=>sampleGroundY(x,z),createCanvas:()=>document.createElement('canvas'),
      onCountChange:()=>setEnemyCount(enemies.filter(en=>en.alive&&!en.dying).length),
      isSuppressed:()=>!!threadsStory?.getIsolatedArena?.()||!!mossburnCave?.isInside(),
    }):null;
    if(typeof window!=='undefined'&&import.meta.env?.DEV)window.__gw3dOwnerMonsters=ownerMonsters;
    // The owner's four fish in the atlas water (fish/fishSchools.mjs, 2026-12-05): schools near the player only.
    const fishSchools=ownerAtlasMap?createFishSchools({THREE,scene,waterAt:atlasWaterAt(fallenSkyRuntime.world),
      isSuppressed:()=>!!threadsStory?.getIsolatedArena?.()||!!mossburnCave?.isInside()}):null;
    // C1 is already owner-assigned as an AI enemy in Admin Model3D. Do not
    // graft unrelated mutant animation tracks onto its Erika Archer skeleton.
    // The admin C1 walk field is unassigned: a slower CLONED running clip
    // is used for patrol, preserving independent run/patrol actions.
    const c1ClipPromises=region==='wolfveil'&&enemySpawnDefinitions.length
      ?Object.fromEntries(Object.entries(WOLFVEIL_ADMIN_C1_ANIMATIONS).map(([role,asset])=>[
        role,new Promise(resolve=>loader.load(asset.url,
          fbx=>resolve(fbx.animations?.[0]||null),undefined,
          error=>{console.warn('C1 '+role+' FBX animation unavailable',error);resolve(null);}))
      ])):null;
    // C1's owner-approved rig is reused independently of the legacy creature.
    const wolfveilEnemySource=region==='wolfveil'&&enemySpawnDefinitions.length
      ?createSharedSkinnedFBXSpawner(loader,WOLFVEIL_ADMIN_C1_MODEL.modelUrl,{lowPolyTextures:true})
      :null;
    const loadVisibleCreature=onLoaded=>
      (wolfveilEnemySource||creatureSource).spawn(onLoaded,
        error=>console.warn('Game 3D enemy model unavailable',error));
    enemySpawnDefinitions.forEach((spawn) => {
      loadVisibleCreature((fbx) => {
        const enemyModel = fbx;
        // DETERMINISTIC tier + level — uses the seeded tierRoll from spawn config
        // so every client picks the same tier for the same enemy id.
        const tier = spawn.fixedTier ? getEnemyTierByName(spawn.fixedTier) : pickTier(spawn.tierRoll);
        const enemyLevel = spawn.level || tier.level + (spawn.tierRoll > 0.5 ? 1 : 0); // the zone sets the level
        // stats from the enemy's level and tier: the power budget's enemy curve
        const enemyDerived = getAXEEnemyStats(enemyLevel, tier.name);
        const box = new THREE.Box3().setFromObject(fbx);
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const scale = (1.7 / maxDim) * tier.scale;
        enemyModel.scale.setScalar(scale);
        enemyModel.position.set(spawn.home[0], spawn.home[1], spawn.home[2]);

        // Keep the enemy's natural model color — no red tint, no emissive glow.
        // tintMaterials is still tracked so the death-fade can adjust opacity.
        const tintMaterials = [];
        enemyModel.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = !node.isSkinnedMesh;
            node.receiveShadow = true;
            if (node.material) {
              // Skinned-geometry clones can share materials by default.
              // Give each Wolfveil enemy independent fade/appearance state.
              // Cloned enemies share geometry but not mutable death-fade materials.
              node.material=Array.isArray(node.material)
                ?node.material.map(m=>m.clone()):node.material.clone();
              const mats = Array.isArray(node.material) ? node.material : [node.material];
              mats.forEach((m) => tintMaterials.push(m));
            }
          }
        });

        // Hostile red ground ring
        const ringGeo = new THREE.RingGeometry(0.7 / scale, 0.9 / scale, 24);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3030, side: THREE.DoubleSide, transparent: true, opacity: 0.55 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.02 / scale;
        enemyModel.add(ring);

        scene.add(enemyModel);
        // Stand enemy feet on the terrain at its spawn point
        snapToGround(enemyModel, 0);

        const enemyMixer = new THREE.AnimationMixer(enemyModel);
        // Randomize initial state + timer so the herd isn't synced
        const startsWalking = Math.random() < 0.5;
        const enemyEntry = {
          id: spawn.id,
          group: enemyModel,
          mixer: enemyMixer,
          walkAction: null,
          runAction: null,
          idleAction: null,
          state: startsWalking ? 'walk' : 'idle',
          stateTimer: Math.random() * (startsWalking ? ENEMY_WALK_TIME : ENEMY_IDLE_TIME),
          target: null,
          alive: true,
          hitCooldown: 0,
          tintMaterials,
          zoneCenter: spawn.zoneCenter,
          zoneRadius: spawn.zoneRadius,
          home: spawn.home, // remembered for respawn
          respawnAt: null,  // set when killed; checked each frame
          tier: tier.name,
          level: enemyLevel,
          hp: enemyDerived.maxHP,
          maxHp: enemyDerived.maxHP,
          derived: enemyDerived,
          xpReward: spawn.wolfveilVisualSpawn || spawn.dungeonTrainingSpawn ? 0 : tier.xp,
          wolfveilVisualSpawn: spawn.wolfveilVisualSpawn === true,
          // Staged training enemies are fought locally; they cannot award
          // currency, XP, quest kills, title progress or peer kill claims.
          dungeonTrainingSpawn: spawn.dungeonTrainingSpawn === true,
          authoritativeServerSpawnVerified: spawn.authoritativeServerSpawnVerified === true,
          attackCooldown: Math.random() * 1.5, // stagger initial attacks
          aiProfile: spawn.aiProfile || 'standard',
          attacking: false,
          attackWindupTimer: 0,
          // Phase 5 desync fix — per-enemy randomized think/move/idle timing.
          thinkInterval: 0.2 + Math.random() * 1.2,
          thinkTimer: Math.random() * 0.9,
          speedJitter: 0.85 + Math.random() * 0.3,
          idleVariance: 0.7 + Math.random() * 0.8,
          walkVariance: 0.7 + Math.random() * 0.8,
        };
        enemies.push(enemyEntry);
        setEnemyCount(enemies.filter(en=>en.alive&&!en.dying).length);
        if (startsWalking) pickWanderTarget(enemyEntry);

        // Attach the ACTUAL admin-model C1 animation assignment for the
        // C1 ambient enemy; legacy quest/dungeon actors retain mutant clips.
        const assignedClips=c1ClipPromises?Promise.all([
          c1ClipPromises.run.then(clip=>clip?.clone()||null),
          c1ClipPromises.idle,c1ClipPromises.run,
          c1ClipPromises.attack,c1ClipPromises.death,
          c1ClipPromises.hit,c1ClipPromises.dodge,
        ]):Promise.all([walkClipPromise,idleClipPromise,runClipPromise,
          null,null,null,null]);
        assignedClips.then(([walkClip,idleClip,runClip,attackClip,deathClip,hitClip,dodgeClip])=>{
          enemyEntry.attackClip=attackClip;
          enemyEntry.deathClip=deathClip;
          enemyEntry.hitClip=hitClip; // Admin 'hit' slot is standing BLOCK.
          enemyEntry.dodgeClip=dodgeClip;
          if (walkClip) {
            const wa = enemyMixer.clipAction(walkClip);
            wa.setEffectiveTimeScale(0.55); // slow it down → walk, not sprint
            enemyEntry.walkAction = wa;
          }
          if (idleClip) {
            enemyEntry.idleAction = enemyMixer.clipAction(idleClip);
          }
          if(runClip){
            enemyEntry.runAction=enemyMixer.clipAction(runClip);
            enemyEntry.runAction.setEffectiveTimeScale(0.8);
          }
          // Play whichever matches initial state
          const initial = enemyEntry.state === 'walk' ? enemyEntry.walkAction : enemyEntry.idleAction;
          if (initial) initial.reset().fadeIn(0.2).play();
        });
      });
    });

    // Load the player model + admin-managed player animation library
    let avatarLoadDisposed=false;
    let mixer;
    let model;
    let playerAnim;
    let playerDeathBody = null; // the body falls and lies on its side until the respawn (death/playerDeathBody.mjs)
    let playerDeathElapsed = null;
    let playerDeathRequested = false;
    let nextRespawnCheckpointProbeAt = 0;
    // Weapon in hand: summoned (oil-metal forming) and dismissed, never sheathed (weapons/).
    let weaponRuntime = null;
    let weaponSummon = null;
    let remoteSpiritual=null,remoteSpiritualAt=-Infinity;
    // Enchantment light on the held weapon: its own renderer, the armor's shared rules (enchantVfx/).
    let weaponEnchantVfx = null;
    let enchantPercentCache = null;
    let weaponPlayerMoving = false;
    let lastMountedWeaponObject = null;
    let haloVisualRuntime = null;
    let seraphicCapeRuntime = null;
    let fusionVisualRuntime = null; // Mount Soul Fusion aura
    let ascensionVisualRuntime = null; // Taurus Chosen Ascension: levitation, Angel Cloak, Destroyer shockwave, Defensive shield
    let armorEquipSync = null; // equipped armor-pack items -> the armor bridge ('game3d:armor-equip')
    let ascendedGearVisualRuntime = null; // original procedural spiritual aura for ascended equipped gear
    let avatarDrawCalls = null; // skips the avatar's parked skill-effect meshes (docs/game3d/AVATAR_DRAW_CALLS.md)
    const playerStateMachine = new CorePlayerStateMachine();
    let coreAnimationController = null;
    const otsCameraColliders = createOTSCameraColliders({ groundMeshes, roots: () => [wolfveilVillage?.world?.group, importedSpawnTown?.root, naturalZones?.cameraRoot, fs2Dungeon?.roof, fallenSkyRuntime?.world?.moonSanctum?.cameraRoot, townLife?.cameraRoot] }); const playerCameraSystem = new PlayerCameraSystem({ camera, orbit, modelRef, lockOnTargetRef, groundMeshes, aim: otsAim.current, cameraColliders: otsCameraColliders });
    const hudProjection = new THREE.Vector3(); // reuse: no per-frame vector allocations for stamina anchor
    // Clone already owns the tiny OTS aim dot. Add only the confirmed-hit
    // brackets and original spirit-bird animation, not a second crosshair.
    const bowOccluders=otsCameraColliders;
    // How far the bow reaches in PvE: BowCameraAim's 40 m, 25% farther on the Marksman Nature (Taurus Chosen Ascension).
    const bowPveReach=()=>BOW_PVE_RANGE*getAXEAscensionBowRangeMult();
    window.__gw3dBowOccluders=bowOccluders;
    // Sumi-e ink on every weapon attack (vfx/sumiInk, docs/game3d/SUMI_INK_ATTACKS_20261128.md): in the scene before
    // the WebGPU precompile; an arrow that hits splashes where it lands.
    const sumiInk=createSumiInkEffects({scene});
    const glassImpact=createGlassImpactEffects({scene});
    const cutDirection=createCutDirectionSampler();
    // A failed optional effect must never interrupt the existing hit resolver.
    const glassStrike=options=>{try{return glassImpact.strike({...options,height:options.height??options.heightAboveFeet,cutDirection:options.cutDirection||cutDirection.get(options.target?.group||options.target)||sumiInk.getLastCutDirection?.()});}catch{return false;}};
    // Preserve the weapon and actual sweep at contact, before awaiting a duel receipt.
    const impactSnapshot=(weapon,targetId)=>{
      const target=remoteManagerRef.current?.getRemotes?.()?.get?.(targetId)?.group||lockOnTargetRef.current?.group;
      const d=cutDirection.get(target)||sumiInk.getLastCutDirection?.();
      return {weapon,cutDirection:d&&[d.x,d.y,d.z].every(Number.isFinite)?{x:d.x,y:d.y,z:d.z}:null};
    };
    remoteManagerRef.current?.setRemoteInk(sumiInk);
    const bowVisuals=createGame3DBowAimVisuals({scene,container,showDot:false,
      onArrowImpact:(point,direction,target)=>{let shown=false;try{shown=glassImpact.arrow({point,direction,target});}catch{/* existing ink fallback */}if(!shown)sumiInk.splashAt({weapon:'bow',point,direction});}});
    const stopSumiInkHits=listenForSumiInkHits({ink:{strike:options=>glassStrike(options)||sumiInk.strike(options)},
      getWeapon:()=>inkWeaponFor({family:inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon())}),
      getPlayer:()=>modelRef.current,
      getRogue:id=>(window.__gw3dRogues||[]).find(r=>String(r?.id)===String(id))||null,
      getRemoteAvatar:id=>remoteManagerRef.current?.getRemotes?.()?.get?.(id)?.group||null,
      markArrowHit:target=>bowVisuals.markHit(target)});
    // Read-only, local timing and HIT/MISS counters for repeatable bow QA.
    window.__axe3dBowShotStats=bowVisuals.stats;
    // The basic bow attack's cinematic camera and 700 ms continuation window (owner 2026-11-28,
    // player/bowCinematicCamera.mjs; values in combat/BowCinematicRules.mjs). `?bowCinematic=0` turns it off.
    const bowCinematic=createBowCinematic({enabled:new URLSearchParams(window.location.search).get('bowCinematic')!=='0'});
    playerCameraSystem.bowCinematic=bowCinematic;
    const bowPracticeBase=bowCinematic.config();
    // Temporary platform is the isolated staging map. Never add the dummy to the normal enemy or reward arrays.
    const practiceSpot=flatPlatform?{x:0,z:5}:fallenSkyPlayWorld?{x:fallenSkyStart.x,z:fallenSkyStart.z+5}:null;
    const practiceY=practiceSpot?sampleGroundY(practiceSpot.x,practiceSpot.z):null;
    const bowPracticeDummy=practiceSpot&&Number.isFinite(practiceY)?createBowPracticeDummy(THREE,scene,getAXEEnemyStats(1,'normal'),{...practiceSpot,y:practiceY}):null;
    const practiceAvailable=()=>!!bowPracticeDummy&&!entryModeRef.current&&!window.__activeDuel&&!dedicatedMode;
    const practiceTargets=()=>practiceAvailable()?[bowPracticeDummy]:[];
    // Launch, juggle and slam (owner 2026-12-02, "Back + click"; combat/airJuggle.mjs): who is up, lying or getting up.
    // Each frame every such body stands at its ground height plus its height in the air, leaning back as it says.
    const airJuggle=createAirJuggle();
    if(import.meta.env?.DEV)window.__gw3dAirJuggle=airJuggle; // QA: stateOf(target), heightOf(target)
    const juggleEuler=new THREE.Euler(0,0,0,'YXZ');
    const juggleYaw=new WeakMap(); // each body's facing when it left its feet
    const placeJuggled=(events)=>{
      const at=performance.now()/1000;
      for(const target of airJuggle.targets()){
        const g=target.group;
        if(!juggleYaw.has(target))juggleYaw.set(target,juggleEuler.setFromQuaternion(g.quaternion,'YXZ').y);
        const ground=sampleGroundY(g.position.x,g.position.z);
        if(ground!==null&&ground!==undefined)g.position.y=ground+airJuggle.heightOf(target);
        g.quaternion.setFromEuler(juggleEuler.set(-airJuggle.tiltOf(target,at),juggleYaw.get(target),0,'YXZ'));
      }
      for(const event of events){
        if(event.type!=='recovered'&&airJuggle.holds(event.target))continue;
        // back on its feet (or dead on the ground): upright, facing as it was
        const yaw=juggleYaw.get(event.target);
        if(yaw!==undefined)event.target.group.quaternion.setFromEuler(juggleEuler.set(0,yaw,0,'YXZ'));
        juggleYaw.delete(event.target);
      }
    };
    // Explicit selection only; never put this actor in normal AI/reward or auto-target arrays.
    const practiceLocked=()=>practiceAvailable()&&lockOnTargetRef.current?.id===bowPracticeDummy.id;
    const markPracticeLock=target=>target&&bowPracticeDummy&&target.id===bowPracticeDummy.id?{...target,practiceDummy:true}:target;
    const resolvePracticeBowLock=(origin,reticleHit)=>practiceLocked()
      ? (reticleHit?.target===bowPracticeDummy?reticleHit:selectLockedBowAbilityTarget({origin,target:bowPracticeDummy,groundMeshes:otsCameraColliders(),maxRange:BOW_PVE_RANGE}))
      : reticleHit;
    window.__fallenSkyBowCinematic=bowCinematic; // QA and playtests: describe(), setTuning({ camera: { ... } })
    const onBowVerifiedHit=(event)=>{
      bowVisuals.confirmHit(event?.detail?.damage);
      if(event?.detail?.headshot)bowVisuals.showHeadshot?.(event?.detail?.damage);
    };
    const onBowVerifiedMiss=(event)=>bowVisuals.confirmMiss(event?.detail?.reason);
    window.addEventListener('game3dVerifiedBowHit',onBowVerifiedHit);
    window.addEventListener('game3dVerifiedBowMiss',onBowVerifiedMiss);
    // Lightweight abilities progress meter. Charges tick in 10% increments;
    // this text is updated in the existing animation frame, not by React
    // rerenders, new intervals or network events.
    const skillChargeHud=document.createElement('div');
    skillChargeHud.dataset.game3dSkillCharge='true';
    skillChargeHud.setAttribute('role','progressbar');
    skillChargeHud.setAttribute('aria-label','Charged ability progress');
    skillChargeHud.setAttribute('aria-valuemin','0');
    skillChargeHud.setAttribute('aria-valuemax','100');
    Object.assign(skillChargeHud.style,{
      position:'absolute',bottom:'15%',left:'50%',transform:'translateX(-50%)',
      zIndex:'64',width:'156px',padding:'6px 9px',borderRadius:'8px',
      pointerEvents:'none',textAlign:'center',font:'bold 11px system-ui,sans-serif',
      color:'#d8efff',background:'rgba(5,25,45,.78)',
      border:'1px solid rgba(128,218,252,.62)',opacity:'0',
    });
    const skillChargeLabel=document.createElement('div');
    skillChargeLabel.textContent='SKILL CHARGE 0%';
    const skillChargeTrack=document.createElement('div');
    Object.assign(skillChargeTrack.style,{
      height:'5px',marginTop:'5px',background:'rgba(13,51,72,.95)',
      borderRadius:'4px',overflow:'hidden',
    });
    const skillChargeFill=document.createElement('div');
    Object.assign(skillChargeFill.style,{
      height:'100%',width:'0%',background:'linear-gradient(90deg,#4aaee2,#ffe4a5)',
    });
    skillChargeTrack.appendChild(skillChargeFill);
    skillChargeHud.appendChild(skillChargeLabel);
    skillChargeHud.appendChild(skillChargeTrack);
    container.appendChild(skillChargeHud);
    const hideSkillCharge=()=>{skillChargeHud.style.opacity='0';};
    const dodgeVanish = { active: false, timer: 0, duration: 0.45, hideModel: false };
    const crouchTogglePressed = { current: false };
    let wasAirborneLastFrame=false; // one-shot landing transition, not repeated montage
    // Double-tap WASD groups directional chords, so W+D selects the diagonal dodge as one input.
    const dodgeTaps = createDirectionalDodgeTapTracker();
    const blinkDodge = createBlinkDodge();
    const blinkProbe = { position: new THREE.Vector3() }; // walks a blink's line through the hero's own collision
    let blinkTravelLocked = false; // a storm, a boss or a duel worker holds the hero where they stand (set each frame)
    // Winged mount flight (character/mountFlight.mjs): Space while riding takes off and lands; the mount follows
    // the terrain a few metres up and the seated rider rides along.
    const mountFlight = createMountFlightController();
    // Deep water (player/playerSwimState.mjs): the river's and the Vortex Lake's own surfaces. The hero floats and swims
    // there, the camera keeps above the water line, and a mount stops at the edge unless it is flying.
    const waterSurface = createWaterSurfaceIndex();
    if (wolfveilVillage?.river?.water) waterSurface.addMesh(wolfveilVillage.river.water);
    if (vortexLake?.water) waterSurface.addMesh(vortexLake.water);
    // The owner's atlas: its water plane (rivers, the sunken lake, marsh and the eastern ocean).
    if (ownerAtlasMap) waterSurface.addMesh(fallenSkyRuntime.world.waterMesh);
    for(const mesh of atlasWhirlpool?.swimMeshes||[])waterSurface.addMesh(mesh);
    if(fs2World?.water)waterSurface.addMesh(fs2World.water);
    if(fs2Dungeon?.water)waterSurface.addMesh(fs2Dungeon.water);
    window.__gw3dWater = waterSurface;
    const playerSwim = createPlayerSwimState();
    // Water sounds (audio/waterSounds.mjs, owner 2026-12-06): splashing footsteps in shallow water, strokes, kicks and
    // lapping while swimming, the hush under water, splashes in and out. ElevenLabs recordings; an upload replaces one.
    const waterSoundPlayer = createWaterSoundPlayer({ uploaded: (key) => getAllActionSounds()[key] || null });
    const waterSoundDirector = createWaterSoundDirector(waterSoundPlayer);
    const mixerThrottle = createMixerThrottle();
    const swimNotice = createSwimNotice((text) => showCombatNotice(text));
    // Diving (owner 2026-12-05): the Swim down key (Ctrl by default, Esc > Keybinds) held takes the swimmer down, Jump
    // brings them up. Read by its physical key, Ctrl included. While it is held, Ctrl+W (which closes a browser tab and
    // cannot be blocked) asks before leaving.
    let swimDownHeld=false;
    const swimDownCode=()=>readGame3DKeybinds().swimDown;
    const releaseSwimDown=()=>{swimDownHeld=false;};
    const guardCtrlW=(e)=>{if(swimDownHeld&&playerSwim.isSwimming()){e.preventDefault();e.returnValue='';}};
    window.addEventListener('blur',releaseSwimDown);
    window.addEventListener('beforeunload',guardCtrlW);
    const underwaterView=createUnderwaterView({THREE,scene,container});
    // Gliding (player/playerGlide.mjs): run or jump off a height and press Space in the air to open the glider; Space
    // again closes it (with Halo Wings, it opens the wings and their air chain instead). Prop: player/gliderProp.mjs.
    const playerGlide = createPlayerGlide();
    // The hover (player/jumpHover.mjs, owner 2026-11-29): right-click held in the air, with any weapon or none, once each
    // time in the air; the controller's jump and playerGlide's fall from a ledge both sink by it.
    const playerHover = createHover();
    const gliderProp = createGliderProp(scene);
    const glideSteer = new THREE.Vector3();
    // The ground an open glider would meet ahead, as the glue finds it from the glider's height: playerGlide keeps
    // the glider off faces more than 2 m above it (it slides along them or is held) instead of landing on top.
    const glideProbe = new THREE.Vector3();
    const glideGroundAt = (x, z, y) => {
      glideProbe.set(x, y, z);
      return (naturalZones?.playerGroundY(glideProbe) ?? (suigenActive ? null : wolfveilVillage?.playerPalaceGroundY(glideProbe)))
        ?? sampleGroundY(x, z, y);
    };
    const glideJumping = () => ['takeoff','airborne'].includes(playerAnim?.getDebugState?.().jumpPhase);
    const haloWingsFlying = () => (playerAnim?.getAirWalkState?.().mode || 'idle') !== 'idle';
    // Each frame on the atlas: the nature sounds from the hero's motion (audio/atlasNatureSounds.mjs). The feet's
    // bones keep the steps in time with the animation; what is underfoot is asked of the ground probe per step only.
    const natureFeet={model:null,left:null,right:null},natureVec=new THREE.Vector3();
    const natureFootBones=actor=>{
      if(natureFeet.model===actor)return natureFeet;
      natureFeet.model=actor;natureFeet.left=natureFeet.right=null;
      actor?.traverse?.(node=>{
        if(!node.isBone)return;
        const name=String(node.name).replace(/^mixamorig\d*:?/i,'');
        if(!natureFeet.left&&(name==='LeftFoot'||name==='foot_l'))natureFeet.left=node;
        if(!natureFeet.right&&(name==='RightFoot'||name==='foot_r'))natureFeet.right=node;
      });
      return natureFeet;
    };
    const updateNatureAudio=dt=>{
      const actor=modelRef.current;
      natureAudio.setMuted(!!entryModeRef.current);
      if(!actor||entryModeRef.current)return;
      const p=actor.position,world=fallenSkyRuntime.world;
      const air=playerAnim?.getAirState?.();
      const mode=getPlayerHUD().hp<=0?'dead':isMountedRef.current?'ride':playerSwim.isSwimming()?'swim':
        (playerGlide.isGliding()||haloWingsFlying())?'glide':'walk';
      const grounded=(mode==='walk'||mode==='dead')&&!air?.jumping&&!playerGlide.isAirborne();
      const feet=natureFootBones(actor);
      const footY=bone=>bone.getWorldPosition(natureVec).y-p.y;
      const terrainY=world.getTerrainHeight(p.x,p.z);
      natureDirector.update(dt,{
        position:p,grounded,mode,
        feet:feet.left&&feet.right?{left:footY(feet.left),right:footY(feet.right)}:null,
        footAt:foot=>{
          const bone=foot==='left'?feet.left:foot==='right'?feet.right:null;
          if(!bone)return p;
          bone.getWorldPosition(natureVec);
          return {x:natureVec.x,z:natureVec.z};
        },
        surfaceAt:(x,z)=>{
          // standing on a cloud top (walkable volumetric clouds, when the weather has them): no footfalls
          const cloudTop=worldWeather?.cloudFloorAt?.(x,z,p.y);
          if(Number.isFinite(cloudTop)&&Math.abs(p.y-cloudTop)<1.2)return 'cloud';
          if(mossburnCave?.groundAt(x,z)!==undefined)return 'rock';
          const skyLand=Number.isFinite(terrainY)&&p.y-terrainY>20?skyLandKeyAt(p,SKYLAND_PLACES):null;
          return atlasSurfaceAt({x,z,y:p.y,hit:skyLand?null:groundHitAt(x,z,p.y),skyLand,
            biomeAt:atlasBiomeAt,biomeWeights:atlasBiomeWeights,terrainHeight:(px,pz)=>world.getTerrainHeight(px,pz),
            water:waterSurface.surfaceAt?.(x,z,p.y+1)});
        },
        plants:natureIndex.plants,trees:natureIndex.trees,
        wind:lastWeatherWind||{mph:8,gust:.3},
        hearing:atlasHearing,
        stream:atlasStreamLevels(p.x,p.z,world.getRiverCenterX),
      });
    };
    // Space on foot in the air; true when the glider took the press (on the ground it goes on to the jump chain).
    const glideSpace = () => {
      if (!model || isMountedRef.current || playerSwim.isSwimming() || haloWingsFlying()) return false;
      const groundY = sampleGroundY(model.position.x, model.position.z, model.position.y);
      const profile = getHaloFlightProfile({ level: getHaloState().level });
      const wingsAllowed = profile.unlocked && !dedicatedMode && !window.__activeDuel;
      if (playerGlide.isGliding()) {
        if(playerGlide.isWindLifting())fs2WindSpent=playerGlide.getUpdraftId();
        if (wingsAllowed && playerAnim?.requestWingsFromGlide?.({ worldY: model.position.y, floorY: groundY,
          haloPercent: profile.haloPercent })?.ok) { playerGlide.reset(); return true; }
        playerGlide.toggle();
        playerAnim?.setGliding?.('fall');
        return true;
      }
      const jumping = glideJumping();
      if (!jumping && !playerGlide.isAirborne()) return false;
      const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(model.quaternion);
      const opened = playerGlide.toggle({ heroY: model.position.y, groundY, jumping,
        surfaceY: waterSurface.surfaceAt(model.position.x, model.position.z, model.position.y),
        bodyHeading: Math.atan2(facing.x, facing.z) });
      if (opened.ok) { playerAnim?.setGliding?.('glide'); return true; }
      // Too low for the glider: Halo Wings still open from a short hop, as before; otherwise say why.
      if (wingsAllowed && jumping) return false;
      swimNotice('Too low to open the glider');
      return true;
    };
    // A diver's camera goes under with them (underwaterView tints what it sees); otherwise the eye stays above the water.
    playerCameraSystem.waterSurfaceAt = (x, z, nearY) => playerSwim.isUnderwater() ? null : waterSurface.surfaceAt(x, z, nearY);
    const waterDepthAt = (x, z, nearY) => {
      const surface = waterSurface.surfaceAt(x, z, nearY);
      if (surface === null) return -Infinity;
      const bed = sampleGroundY(x, z, nearY);
      return Number.isFinite(bed) ? surface - bed : -Infinity;
    };
    const mountTargetQuat = new THREE.Quaternion(), mountPitchQuat = new THREE.Quaternion();
    const MOUNT_PITCH_AXIS = new THREE.Vector3(1, 0, 0);

    let lastAirKickTapMs=0;
    const chargedKeys = new Map();
    // Draw on canvas down, fire one resolved arrow only on window release.
    const heldBow={active:false,startedAt:0};
    // Eight-direction locomotion (player/strafeLocomotion.mjs): a weapon in hand this frame, whether the body keeps its
    // facing while it moves (the blink dodge goes by the same rule), and the legs' direction from that facing.
    let weaponInHandNow=false,playerHoldsFacing=false;
    const strafeDirection=createStrafeDirection();
    // The right mouse button by weapon (player/weaponRightClick.mjs): the bow aims, a sword takes the
    // two-hand stance while held, daggers stab, anything else guards on a tap.
    const swordStance=createSwordStance();
    let rightClickAction=null,rightPressAt=0,swordStanceActive=false;
    let rightButtonHeld=false; // the hover's input (player/jumpHover.mjs): held in the air, the fall slows
    let nextMeleeVariant='light'; // 'normal' after a dagger right click
    let pendingBasicAt=-Infinity;
    const queueBasicPress=()=>{pendingBasicAt=performance.now();attackPressed.current=true;};
    // Basic melee strikes waiting for their swing's contact frame: [{ serial, at, land }]
    const pendingMeleeContacts=[];
    const PACK_SKILL_RELEASE_WAIT_MS=700; // the longest a bow skill's arrow waits for its move's release
    let pendingBowShotCharge=null;
    // Hold to charge a melee swing (combat/HoldChargeRules.mjs): the left button held down, since when.
    const meleeHold={active:false,at:0};
    let meleeChargeShown=false;
    const releaseMeleeHold=()=>{
      if(!meleeHold.active)return;
      meleeHold.active=false;
      playerAnim?.releaseCharge?.();
    };
    // A landed basic swing's charge: double damage for a full charge with the weapon's mastery passive maxed
    // (PvE; duels resolve damage on the server).
    const meleeChargeMultiplier=(serial)=>{
      const charge=playerAnim?.getSwingCharge?.(serial);
      if(!charge?.engaged||window.__activeDuel)return 1;
      return holdChargeMultiplier({heldMs:charge.heldMs,engaged:charge.engaged,
        passiveMaxed:isChargePassiveMaxed(inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon()),
          {levelOf:getWeaponLevel,maxLevel:MASTERY_MAX_LEVEL})});
    };
    const cancelBowCharge=()=>{
      heldBow.active=false;pendingBowShotCharge=null;
      bowVisuals.setCharge?.(null);
      releaseMeleeHold();
    };
    const heldAOEKeys = new Map();
    const killFlowCounter = createKillFlowCounter();
    // Never auto-pursue/retarget from a kill. An ability press owns the pursuit.
    let pendingAbilityApproach = null;
    // Executions (combat/execution): the timeline, each move's clip timing on this body, the enemy F would execute now
    // and a press of F waiting for the next frame.
    const execution = createExecutionRuntime();
    let executionTiming = {};
    let executionCandidate = null;
    let executionPressed = false;
    let executionPromptId = null;
    let rangedExecutionPose = null;
    const castInputMeta = { current: null };
    let chargedFinisherWindow = null;
    const onChargedFinisherWindow = (event) => {
      const d = event.detail;
      if (d?.charged && Number.isFinite(d.expiresAt)) chargedFinisherWindow = d;
    };
    window.addEventListener('axeChargedFinisherWindow', onChargedFinisherWindow);
    let playerDodgeSequence = 0; // local verified dodge-start; not a network claim

    // Stations share this world's terrain, collision and renderer. Never create
    // another Canvas or restart the world when opening a personal workspace.
    const stationGroundRay = new THREE.Raycaster();
    const stationGroundOrigin = new THREE.Vector3();
    const isRuntimeFootprintBlocked = (position, radius) => {
        if(fs2Dungeon)return fs2Dungeon.blocked(position,radius);
        // in a dragon fight's arena the hidden map's houses, rocks and trees do not stand in the way (the altar kept does)
        // indoors and in a town house's doorway a body is smaller (towns/townHouses.mjs INDOOR_BODY_RADIUS)
        if(fallenSkyPlayWorld&&!arenaCollision?.ignoresBlockersAt(position)&&
          isFallenSkyPlayFootprintBlocked(position,Math.min(radius,townLife?.bodyRadiusAt(position)??radius),fallenSkyBlockerBounds))return true;
        const offsetZ = region === 'wolfveil' ? 70 : 0;
        if (wolfveilVillage?.colliders.some(b => Math.abs(position.x - b.x) < b.w / 2 + radius + .8 && Math.abs(position.z - (b.z + offsetZ)) < b.d / 2 + radius + .8)) return true;
        const trees = forestBiome?.trees || wolfveilVillage?.vegetation?.trees || [];
        if (trees.some(t => Math.hypot(position.x - t.x, position.z - t.z - offsetZ) < radius + (t.radius || .7))) return true;
        if (wolfveilVillage) {
          if (wolfveilDistanceToRiver(position.x, position.z - offsetZ) < 13 + radius) return true;
          for (const road of WOLFVEIL_ROUTES) for (let i = 0; i < road.points.length - 1; i++) {
            const a = road.points[i], b = road.points[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
            const t = Math.max(0, Math.min(1, ((position.x - a[0]) * dx + (position.z - offsetZ - a[1]) * dz) / (dx * dx + dz * dz || 1)));
            if (Math.hypot(position.x - a[0] - t * dx, position.z - offsetZ - a[1] - t * dz) < road.width / 2 + radius + .5) return true;
          }
        }
        if (forestBiome) {
          // Resolve against the real forest obstacles using footprint probes,
          // including fallen timber not exposed as a separate placement list.
          for (const [dx, dz] of [[0,0],[-radius,0],[radius,0],[0,-radius],[0,radius]]) {
            const probe = new THREE.Vector3(position.x + dx, position.y, position.z + dz);
            if (forestBiome.resolveCollision(probe, .7)) return true;
          }
        }
        return false;
    };
    // Landings and their markers ask one question: is the point inside real
    // world geometry? The town's baked walls are not in the footprint guard.
    const respawnSpotBlocked = (x, y, z, radius) => {
      const probe = new THREE.Vector3(x, y, z);
      importedSpawnTown?.resolveCollision(probe, { x, z }); // town walls and ledges
      stationRuntime?.resolveCollision(probe, radius);
      return Math.hypot(probe.x - x, probe.z - z) > .1 || isRuntimeFootprintBlocked({ x, y, z }, radius);
    };
    const resolveSafeNearbyRespawn = deathPosition => {
      const actor = modelRef.current;
      if (region !== 'wolfveil' || dedicatedMode || !deathPosition || !actor ||
        Math.hypot(actor.position.x - deathPosition.x, actor.position.z - deathPosition.z) > 4) return null;
      return findSafeNearbyRespawn(deathPosition, {
        sampleGroundY, isInBounds: (x,z) => insideWolfveilClientGround(x,z,.9),
        isDangerous: ({x,z}) => enemies.some(enemy => enemy?.alive && !enemy?.dying && enemy?.group && Math.hypot(enemy.group.position.x-x, enemy.group.position.z-z) < 5),
        isBlocked: ({x,y,z},radius) => respawnSpotBlocked(x,y,z,radius),
      });
    };
    // Which way a dying body falls (death/playerDeathBody.mjs): its right or its left, away from the nearest enemy,
    // not into a wall and not up a steeper slope than the other side.
    const deathFallSide = actor => {
      const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(actor.getWorldQuaternion(new THREE.Quaternion())).setY(0);
      if (facing.lengthSq() < 1e-6) facing.set(0, 0, 1);
      const right = new THREE.Vector3().crossVectors(facing.normalize(), new THREE.Vector3(0, 1, 0)).normalize();
      const at = actor.position;
      const feet = sampleGroundY(at.x, at.z, at.y);
      const foe = [...enemies, ...bossEntities, ...(window.__gw3dRogues || [])]
        .filter(enemy => enemy?.alive !== false && !enemy?.dying && enemy?.group?.position)
        .map(enemy => enemy.group.position)
        .sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
      const score = side => {
        const x = at.x + side.x * 1.4, z = at.z + side.z * 1.4;
        const ground = sampleGroundY(x, z, at.y + .5);
        if (!Number.isFinite(ground)) return 10;
        let cost = Number.isFinite(feet) ? Math.abs(ground - feet) * 2 : 0;
        if (isRuntimeFootprintBlocked({ x, y: ground, z }, .3)) cost += 10;
        if (foe && Math.hypot(foe.x - at.x, foe.z - at.z) < 12 && (foe.x - at.x) * side.x + (foe.z - at.z) * side.z > 0) cost += 1;
        return cost;
      };
      const left = right.clone().negate();
      return score(left) < score(right) ? left : right;
    };
    // The atlas's respawn points (death/atlasRespawnPoints.mjs, owner 2026-12-06: "respawn points throughout the
    // actual map"): a shrine beside each landing.
    const atlasRespawnShrines = fallenSkyPlayWorld && ownerAtlasMap
      ? createInstancedRespawnShrines({ scene, points: ATLAS_RESPAWN_POINTS }) : null;
    // A landing at an atlas respawn point, or the nearest open ground beside it when something stands there now
    // (a monster, a cart): the game's own ground and footprint tests, around that point's area.
    const atlasRespawnLanding = point => {
      syncFallenSkyStream(point);
      const dangerous = ({x,z}) => [...enemies, ...bossEntities].some(enemy => enemy?.alive && !enemy?.dying &&
        enemy?.group && Math.hypot(enemy.group.position.x-x, enemy.group.position.z-z) < 6);
      const ground = sampleGroundY(point.x, point.z, Number.isFinite(point.y) ? point.y : null);
      if (Number.isFinite(ground) && !isRuntimeFootprintBlocked({ x:point.x, y:ground, z:point.z }, .62) && !dangerous(point))
        return { x:point.x, y:ground, z:point.z };
      const beside = findSafeNearbyRespawn(point, {
        sampleGroundY, isInBounds: (x,z) => fallenSkyInBounds(x,z,.65), isDangerous: dangerous,
        isBlocked: ({x,y,z},radius) => isRuntimeFootprintBlocked({x,y,z},radius),
      });
      return beside ? { x:beside.x, y:beside.y, z:beside.z } : null;
    };
    const respawnShrines = region === 'wolfveil'
      ? createWorldRespawnShrines({ scene, points: MAP_SPAWN_POINTS, sampleGroundY,
          isInBounds: (x,z) => insideWolfveilClientGround(x,z,.7) && !importedSpawnTown?.isSolid(x,z) }) : null;
    const stationRuntime = createAXEServiceStationRuntime({
      scene, camera, renderer,
      onChanged: () => { renderer.shadowMap.needsUpdate = true; },
      context: () => {
        const player = modelRef.current?.position || { x: 0, y: 0, z: 0 };
        const nearbyThreat = [...enemies, ...bossEntities, ...(window.__gw3dRogues || [])].some(en => en.alive && !en.dying && en.group?.visible && Math.hypot(en.group.position.x - player.x, en.group.position.z - player.z) < 10);
        const busy = !['none', 'aim'].includes(playerStateMachine.current.combat);
        // Nearby hostiles make placing a physical station unsafe, but they do
        // not mean the player actually entered combat. A separate station
        // placement warning lets the already-open service panel remain usable.
        // Genuine combat/death/dungeon states still close the workspace.
        const reason = !modelRef.current ? 'WORLD_NOT_READY'
          : getPlayerHUD().hp <= 0 ? 'PLAYER_DEAD'
          : getAXEDungeonState().activeSession ? 'SERVICES_DISABLED_IN_DUNGEON'
          : busy ? 'SERVICES_UNAVAILABLE_IN_COMBAT'
          : nearbyThreat ? 'STATION_UNSAFE_NEAR_HOSTILES'
          : null;
        return { region, player, yaw: orbit.current.yaw + Math.PI, allowed: !reason, reason };
      },
      sampleGround: (x, z) => {
        stationGroundOrigin.set(x, 1000, z); stationGroundRay.set(stationGroundOrigin, downVec);
        return stationGroundRay.intersectObjects(groundMeshes, true)[0]?.point.y ?? null;
      },
      getPlayers: () => [...(remoteManagerRef.current?.getRemotes?.()?.values() || [])].map(r => r.group.position),
      isBlocked: isRuntimeFootprintBlocked,
    });

    // A browser checkpoint is a *candidate* spawn. Terrain, world bounds and
    // collision must accept it; it cannot override a portal or admin workflow.
    const tryResumeCheckpoint = (point) => {
      const actor = modelRef.current;
      if (!actor || !point || point.region !== region || dedicatedMode ||
          portalReturn || initialWorkflowTarget) return false;
      // The atlas (owner 2026-12-06: "if a player logs out, they should log back in the spot they actually logged
      // out at"): its area is streamed in first, then the same landing test as a respawn; somewhere taken now, the
      // open ground beside it. Logged out on a sky land or in the cave (far above the ground, not loaded yet), or no
      // ground there: the respawn point nearest that spot.
      if (fallenSkyPlayWorld && ownerAtlasMap) {
        const terrain = fallenSkyRuntime.groundHeightAt(point.x, point.z);
        const aloft = !Number.isFinite(terrain) || point.y > terrain + 40;
        const spot = aloft ? null : atlasRespawnLanding({ x:point.x, y:point.y, z:point.z });
        const landing = spot || atlasRespawnLanding(nearestRespawnPoint(point, ATLAS_RESPAWN_POINTS));
        if (!landing) return false;
        actor.position.set(landing.x, spot && Math.abs(point.y-landing.y) <= .6 ? point.y : landing.y, landing.z);
        orbit.current.yaw = point.yaw;
        window.__localPlayerPos = { x:actor.position.x, y:actor.position.y, z:actor.position.z };
        setPlayerPosition({ x:actor.position.x, z:actor.position.z, yaw:orbit.current.yaw });
        return true;
      }
      const ground = sampleGroundY(point.x, point.z);
      if (!Number.isFinite(ground) ||
          (region === 'wolfveil' && !insideWolfveilClientGround(point.x, point.z, .65)) ||
          isRuntimeFootprintBlocked({ x:point.x, y:ground, z:point.z }, .62)) return false;
      actor.position.set(point.x, Math.abs(point.y-ground) <= .6 ? point.y : ground, point.z);
      orbit.current.yaw = point.yaw;
      window.__localPlayerPos = { x:actor.position.x, y:actor.position.y, z:actor.position.z };
      return true;
    };
    checkpointTeleporterRef.current = tryResumeCheckpoint;

    // Sets up a loaded player model. `swap` (a body change on the character screens, swapPlayerAvatar below) keeps
    // the actor where the old one stood and skips the world's one-time spawn, NPC and quest setup.
    const setupPlayerAvatar = (fbx, swap = null) => {
      if(avatarLoadDisposed){disposeAvatarModel(fbx);return;}
      const loadedModelUrl = shownAvatarUrl;
      model = fbx;
      modelRef.current = fbx;
      playerModelRef.current = fbx;
      // Character appearance can change while asynchronous GLB loading is
      // pending. Apply canonical equipped armor immediately to the live actor
      // before the first frame; viewers follow the same inventory state.
      void applyPlayerAppearance(fbx,appearanceRef.current);
      window.__gw3dPlayerHeight=1.7*(appearanceRef.current.height_scale||1);
      // A chosen workflow location replaces only this character's initial Play spawn.
      // The real terrain raycast and existing tree/building/river guard reject unsafe spots.
      // It never changes remote players, collision meshes, or server-authoritative duels.
      const workflowSpawn = !swap && region === 'wolfveil' && workflowAllowed && initialWorkflowTarget && !dedicatedMode
        ? findWorkflowSpawn(initialWorkflowTarget, {
            sampleGroundY,
            isBlocked: (x,z) => isRuntimeFootprintBlocked({x,y:sampleGroundY(x,z) ?? 0,z},.75),
          }) : null;
      const areaArrival=!swap&&region==='wolfveil'&&portalLanding&&
        wolfveilAreaAtWorld(portalLanding)===worldArea&&
        [portalLanding.x,portalLanding.y,portalLanding.z].every(Number.isFinite)
          ?portalLanding:null;
      const returnSite=portalReturn==='astral'?ASTRAL_DUNGEON_ENTRANCE:LUNAR_CAVE_ENTRANCE;
      const vortexReturn=portalReturn==='vortex'?VORTEX_LAKE.safeReturn:null;
      const sumiReturn=portalReturn==='sumi'?{x:-360,z:-400+70}:null;
      const fs2Landing=!swap&&fallenSkyPlayWorld&&portalLanding&&[portalLanding.x,portalLanding.z].every(Number.isFinite)
        ? portalLanding:null;
      const candidate=fs2Landing??fallenSkyStart;
      const candidateY=fallenSkyPlayWorld?sampleGroundY(candidate.x,candidate.z):null;
      const validFS2Landing=Number.isFinite(candidateY)&&fallenSkyInBounds(candidate.x,candidate.z,.65)&&
        !isRuntimeFootprintBlocked({x:candidate.x,y:candidateY,z:candidate.z},.62);
      const fallenSkySpawn=!swap&&fallenSkyPlayWorld?validFS2Landing?{x:candidate.x,z:candidate.z,y:candidateY+.23}:{
        ...fallenSkyStart,y:(sampleGroundY(fallenSkyStart.x,fallenSkyStart.z)??fallenSkyStart.y)+.23,
      }:!swap&&fs2Dungeon?fs2Dungeon.entry:null;
      const returnPosition=!swap&&region==='wolfveil'&&portalReturn ? {
        x:vortexReturn?.x??sumiReturn?.x??returnSite.approachX,
        z:vortexReturn?.z??sumiReturn?.z??returnSite.approachZ,
        y:vortexReturn?.y??sampleGroundY(sumiReturn?.x??returnSite.approachX,sumiReturn?.z??returnSite.approachZ)??0.3,
      }:null;
      if(swap){fbx.position.copy(swap.position);fbx.quaternion.copy(swap.quaternion);}
      else fbx.position.set(areaArrival?.x ?? returnPosition?.x ?? workflowSpawn?.x ??
          fallenSkySpawn?.x ?? (region==='wolfveil'?(areaFallback?.x??WOLFVEIL_PLAYER_TOWN_SPAWN.x):region===WOLFVEIL_CAVES_REGION?-6:0),
        areaArrival?.y ?? returnPosition?.y ?? workflowSpawn?.y ?? fallenSkySpawn?.y ?? (region===WOLFVEIL_CAVES_REGION?-7.9:0.3),
        areaArrival?.z ?? returnPosition?.z ?? workflowSpawn?.z ??
          fallenSkySpawn?.z ?? (region==='wolfveil'?(areaFallback?.z??WOLFVEIL_PLAYER_TOWN_SPAWN.z):region===WOLFVEIL_CAVES_REGION?(portalSpawnAtGate?124:94):0));
      if(areaArrival&&Number.isFinite(sampleGroundY(areaArrival.x,areaArrival.z,areaArrival.y))){
        const groundY=sampleGroundY(areaArrival.x,areaArrival.z,areaArrival.y);
        if(Math.abs(areaArrival.y-groundY)>1)fbx.position.y=groundY;
        if(Number.isFinite(areaArrival.yaw))orbit.current.yaw=areaArrival.yaw;
      }
      // Rode through a gate: ride on as soon as this scene's mount has loaded.
      if(areaArrival?.mounted===true)arrivalMount={heading:areaArrival.heading,seconds:20};
      if (!swap && initialWorkflowTarget && !workflowSpawn)
        showCombatNotice('Workflow target has no safe ground. Spawned at the Wolfveil market.');

      fbx.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = !node.isSkinnedMesh;
          node.receiveShadow = true;
        }
      });

      // Before the halo and aura runtimes attach their meshes: the budget manages the GLB's own.
      avatarDrawCalls = createAvatarDrawCalls(fbx);
      window.__gw3dAvatarDrawCalls = avatarDrawCalls;
      scene.add(fbx);
      // Use the live player model, not a cloned actor or second skeleton: it is the body that falls on death.
      playerDeathBody?.dispose();
      playerDeathBody = createPlayerDeathBody({ THREE, model: fbx, sampleGroundY });
      // The skipped effect meshes are never drawn at load, so compile their shaders now, as the first frame did.
      // (WebGPURenderer compiles asynchronously: its promise must not reject unhandled.)
      try { renderer.compile(fbx, camera, scene)?.catch?.(() => {}); } catch { /* a lost context: they compile on first draw */ }
      haloVisualRuntime = createAuthoredSpiritualWearables({model:fbx,scene,bodyHeight:window.__gw3dPlayerHeight||1.7,subscribeHalo,subscribeWings});
      seraphicCapeRuntime = createAXESeraphicCapeRuntime({model:fbx});
      fusionVisualRuntime = createAXEMountFusionVisualRuntime({ model: fbx, initialState: getAXEMountFusionState() });
      ascensionVisualRuntime = createAXEAscensionVisualRuntime({ model: fbx, initialState: getAXEAscensionProfile() });
      ascendedGearVisualRuntime = createAXEAscendedGearVisualRuntime({ model: fbx, getWeaponRoots: () => { const roots=weaponRuntime?.getRoots?.()||[]; if(weaponSummon?.getVisual()?.type!=='external')return roots; const bow=fbx.getObjectByName?.('AXE_Equipped_Training_Bow'); return bow?.visible ? [...roots,bow] : roots; } });
      // After the avatar loads, so the armor bridge (mounted with the page) hears the start-up equips.
      armorEquipSync = createAXEArmorEquipSync();
      // Workflow already uses the live ground height; normal Play keeps its market snap.
      if (!swap&&!workflowSpawn&&!returnPosition&&!areaArrival&&!fs2Dungeon) snapToGround(fbx, 0);
      // Out of a vortex dungeon onto the atlas (fs2ReturnLanding): face the way out of the opening or toward the
      // beach; out of the Whirlpool Grotto the player starts swimming under the sea (the frame loop starts the swim).
      if(!swap&&fs2Landing&&validFS2Landing){
        if(Number.isFinite(fs2Landing.yaw))orbit.current.yaw=fs2Landing.yaw;
        const surface=fs2Landing.surfacing?waterSurface.surfaceAt(candidate.x,candidate.z):null;
        if(Number.isFinite(surface)&&surface-candidateY>=SWIM.enterDepth){
          fbx.position.y=Math.max(candidateY+SWIM.bedClearance,surface-SWIM.waterline-fs2Landing.surfacing.depth);
          fs2StartUnder={depth:fs2Landing.surfacing.depth};
        }
      }
      if(!swap&&fs2Dungeon){
        fs2Drop={y:fs2Dungeon.entry.y,vy:fs2Dungeon.entry.vy};
        // Face into the dungeon: a raid gives the orbit yaw; the vortex pages' yaw faces (sin yaw, cos yaw), the orbit's
        // yaw 0 faces -Z, so the orbit yaw is the page's plus pi.
        const entryYaw=Number.isFinite(fs2Dungeon.entry.orbitYaw)?fs2Dungeon.entry.orbitYaw
          :Number.isFinite(fs2Dungeon.entry.yaw)?fs2Dungeon.entry.yaw+Math.PI:null;
        if(entryYaw!==null)orbit.current.yaw=entryYaw;
      }
      if (!swap && !entryModeRef.current && resumeCheckpoint && !workflowSpawn && !returnPosition&&!areaArrival)
        tryResumeCheckpoint(resumeCheckpoint);
      if (workflowSpawn) window.dispatchEvent(new CustomEvent('axeWorkflowArrived', {
        detail: { id: workflowSpawn.id, x: workflowSpawn.x, y: workflowSpawn.y, z: workflowSpawn.z },
      }));
      mixer = new THREE.AnimationMixer(fbx);
      playerAnim = createPlayerAnimationController({
        mixer,blend:BLEND,oneShotRef:oneShotPlaying,
        // No duplicate stamina pool: the very same ledger powers dodge,
        // blocking, combat abilities, gliding and Air Walk.
        getAirWalkStamina:()=>getCombatResources().stamina,
        spendAirWalkBoost:()=>spendCombatResource('air_walk'),
        spendAirWalkGlide:seconds=>spendCombatResource('glide',{seconds}),
        spendAirWalkRun:seconds=>spendCombatResource('air_walk_run',{seconds}),
        spendAirWalkFinisher:()=>spendCombatResource('air_walk_finisher'),
      });
      // A dodge first ends a Phantom Blade attack where the hero is (combat/phantomBlade, owner spec §9).
      playerAnim.setDodgeCancel?.(() => phantomBlade.cancelForDodge());
      playerAnim.setHover?.(playerHover);
      // Native clips are ready with the GLB. Optional admin FBXs must never
      // hold the playable actor in its bind pose while a request is pending.
      playerAnim.bindClips(initialPlayerAnimationClips(fbx));
      // The weapon pack (public/game3d/weapons) is summoned into the hand and melted away again.
      weaponEnchantVfx?.dispose();
      enchantPercentCache?.dispose();
      weaponSummon?.dispose();
      weaponRuntime?.dispose();
      weaponRuntime = createPlayerWeaponRuntime({ model: fbx, scene, bodyHeight: window.__gw3dPlayerHeight || 1.7 });
      weaponSummon = createPlayerWeaponSummon({ model: fbx, scene, runtime: weaponRuntime, renderer,
        getPixelScale: () => renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) });
      // Capture the actual player rig's rest pose before the first mixer update; the combos are
      // rebaked with the held pack weapon's own grip once it is in hand.
      try { weaponCombos = createWeaponComboBinder({ model: fbx, controller: playerAnim, runtime: weaponRuntime,
        bodyHeight: window.__gw3dPlayerHeight || 1.7 }); }
      catch (error) { console.warn('[Game 3D clone] weapon combo rig bake unavailable', error); weaponCombos = null; }
      // The weapon clips the owner edited in Blender (public/models/animations/weapons, weapons/weaponClipPack.mjs)
      // replace their baked ones once loaded; without that pack every weapon keeps its baked clips.
      if (weaponCombos) {
        const binder = weaponCombos;
        // the weapon pack, then the retargeted Archer and Dagger packs' combo segments over it (weapons/unrealComboSegments.mjs:
        // the bow's ground and air combos, the daggers' air combo, Phantom Blade's cuts); either may be missing
        // Bind the original local clips as soon as they arrive; remote Dagger chunks
        // must not hold the already approved bow/Phantom Blade pack hostage.
        let originalClips = {}, recoveredSegments = {};
        const applyRecoveredClips = () => {
          const all = { ...originalClips, ...recoveredSegments };
          if (weaponCombos === binder && Object.keys(all).length) binder.setAuthoredClips(all);
        };
        loadWeaponClipPack(fbx).then(clips => { originalClips = clips; applyRecoveredClips(); })
          .catch(error => console.warn('[Fallen Sky] Original weapon clip load failed', error));
        loadUnrealComboSegments(fbx).then(segments => { recoveredSegments = segments; applyRecoveredClips(); })
          .catch(error => console.warn('[Fallen Sky] Recovered weapon segment load failed', error));
        // the bow's and daggers' slow walk and jog from the same packs (player/packRunCycles.mjs; owner 2026-12-02)
        loadPackRunCycles(fbx).then((gaits) => { if (weaponCombos === binder) playerAnim?.setPackGaitClips?.(gaits); }).catch(() => {});
      }
      // The executions' moves from the same packs (combat/execution/executionClips.mjs): the bow's and the daggers' (the
      // sword borrows the daggers'), each with its blow's time. A move that cannot load offers no execution.
      executionTiming = {};
      {
        const executionBody = fbx;
        loadExecutionClips(fbx).then(({ clips, timing }) => {
          if (model !== executionBody || !playerAnim?.setExecutionClips) return;
          playerAnim.setExecutionClips(clips);
          executionTiming = timing;
          window.__game3dExecutionTiming = timing; // QA: each move's clip, length and blow
        }).catch(error => console.warn('[Fallen Sky] Execution clips unavailable', error));
      }
      // The held weapon's enchantment light (enchantVfx/weaponEnchantVfx.js): visual only.
      enchantPercentCache = createEnchantPercentCache();
      weaponEnchantVfx = createWeaponEnchantVfx({ getPercent: (item) => enchantPercentCache?.get(item) || 0 });
      window.__game3dWeaponEnchantVfx = weaponEnchantVfx; // QA: __game3dWeaponEnchantVfx.describe()
      blinkDodgeVfx.bind(fbx); // the blink's afterimage is drawn from this body's own meshes
      bowSpiritVfx.bind(fbx); // and so are the bow's spirits (made and warmed now, before the first shot)
      // The bow's combo joins the dodge's cancel (player/bowManifestationRuntime.mjs; this replaces the Phantom Blade
      // hook set above): a dodge first ends a Phantom Blade attack, else a bow hop or spirit, where the hero is.
      playerAnim.setDodgeCancel?.(() => phantomBlade.cancelForDodge() || bowSpirit.cancelForDodge());
      playerAnim.setCombatJumpHooks?.({
        canJump: () => !entryModeRef.current && !window.__activeDuel && !dedicatedMode && !fs2Drop &&
          !phantomBlade.isTravelling() && !phantomBlade.holdsPress() && !phantomBlade.hidesModel() && !bowSpirit.hopping() &&
          !tornado.getState().active && getPlayerHUD().hp > 0,
        onJump: () => phantomBlade.cancelForJump(),
      });
      let previewAirDodgeMove = null;
      const getPreviewDodgeIntent = (scenario) => {
        const direction = String(scenario?.direction || 'forward').toLowerCase();
        const input = {
          forward: /forward|front/.test(direction), backward: /back/.test(direction),
          left: /left/.test(direction), right: /right/.test(direction),
        };
        return getInputDodge(fbx, orbit.current.yaw, input,
          { fallback: input.backward ? 'backward' : 'forward' });
      };
      const waitForPreviewAirborne = () => new Promise((resolve) => {
        const startedAt = performance.now();
        const poll = () => {
          const phase = playerAnim?.getDebugState?.()?.jumpPhase;
          if (phase === 'airborne') { resolve(true); return; }
          if (performance.now() - startedAt >= 1800) { resolve(false); return; }
          setTimeout(poll, 16);
        };
        poll();
      });
      const beginPreviewJump = () => {
        const phase = playerAnim?.getDebugState?.()?.jumpPhase;
        if (phase === 'airborne') return Promise.resolve(true);
        if (phase !== 'takeoff' && !playerAnim?.requestJump?.()) return Promise.resolve(false);
        return waitForPreviewAirborne();
      };
      const onPreviewScenarioStart = async (scenario) => {
        if (!animationPreview || !scenario) return true;
        if (scenario.kind === 'air-attack') return beginPreviewJump();
        if (scenario.kind === 'jump') return !!playerAnim?.requestJump?.();
        const intent = getPreviewDodgeIntent(scenario);
        if (scenario.kind === 'dodge') {
          if (!scenario.airborne) return !!playerAnim?.requestDodge?.(intent.vector, intent.direction);
          if (!await beginPreviewJump()) return false;
          const direction = String(scenario.direction || 'forward').toLowerCase();
          const travel = DODGE_TRAVEL[/left/.test(direction) ? 'Flip_Left'
            : /right/.test(direction) ? 'Flip_Right' : /back/.test(direction) ? 'Back_Flip' : 'Front_Roll'];
          previewAirDodgeMove = {
            dir: intent.vector.clone().setY(0).normalize(), travel,
            duration: Math.max(0.25, Number(scenario.duration) || 0.933), elapsed: 0,
            distance: travel.distance * Math.max(0.5, (window.__gw3dPlayerHeight || 1.7) / 1.7),
          };
          return true;
        }
        if (scenario.kind === 'roll') return !!playerAnim?.requestRoll?.(intent.vector, intent.direction);
        return true;
      };
      const unrealMontagePlayer = createUnrealAnimationMontagePlayer({
        target: fbx, mixer,
        onScenarioStart: onPreviewScenarioStart,
        onScenarioUpdate: (deltaSeconds, { scenario } = {}) => {
          if (!animationPreview || scenario?.kind !== 'dodge' || !scenario.airborne || !previewAirDodgeMove) return;
          const move = previewAirDodgeMove;
          const [dx, dz] = dodgeTravelStep(move, deltaSeconds);
          moveWorldActor(fbx, dx, dz);
          if (move.elapsed >= move.duration) previewAirDodgeMove = null;
        },
        onScenarioStop: () => { previewAirDodgeMove = null; },
      });
      const montageCatalog = {
        listClips: (filters) => listUnrealMontageClips(fbx, filters),
        listSets: (filters) => listUnrealMontageSets(fbx, filters),
        loadClip: (clipId) => loadUnrealMontageClip(fbx, clipId),
      };
      coreAnimationController = new CoreAnimationController({ legacyController: playerAnim, unrealMontagePlayer, montageCatalog });
      // Lazy-loaded Archer/Dagger packs are available to game systems through the active player controller.
      playerAnim.unrealMontages = {
        listClips: (filters) => coreAnimationController.listUnrealMontageClips(filters),
        listSets: (filters) => coreAnimationController.listUnrealMontageSets(filters),
        loadClip: (clipId) => coreAnimationController.loadUnrealMontageClip(clipId),
        play: (steps, options) => coreAnimationController.playUnrealMontage(steps, options),
        stop: (fadeSeconds) => coreAnimationController.stopUnrealMontage(fadeSeconds),
        getCurrentStep: () => coreAnimationController.getUnrealMontageStep(),
      };
      if (animationPreview) setAnimationPreviewRuntime(playerAnim.unrealMontages);
      if (import.meta.env?.DEV) window.__gw3dWeaponDebug = {
        model: fbx, runtime: weaponRuntime, summon: weaponSummon, combos: weaponCombos,
        anim: playerAnim, montages: playerAnim.unrealMontages,
      };

      // ─── Spawn all 5 Quest NPCs as individual archer model copies ───
      // Each gets its own independent skeleton + mixer — no shared-rig conflicts.
      // Preserve the original quest IDs, positions, dialogues and player XP.
      // Only use an authored GLB if it actually contains a playable idle clip.
      let questNpcSharedIdle=null;
      if(!swap&&!flatPlatform&&!fs2DungeonRegion&&region!==LUNAR_CAVE_REGION&&region!==ASTRAL_DUNGEON_REGION) QUEST_NPCS.forEach((npcDef) => {
        loadAXEQuestNPCVisual({
          npcId:npcDef.id,gltfLoader:worldGltfLoader,
          fbxLoader:loader,fallbackUrl:ARCHER_URL,
          onLoaded: ({model:npcFbx,embeddedIdleClip,isEmbeddedGLB,sourceUrl}) => {
          if(avatarLoadDisposed){disposeAvatarModel(npcFbx);return;}
          const npcBox = new THREE.Box3().setFromObject(npcFbx);
          const npcSize = npcBox.getSize(new THREE.Vector3());
          const npcMaxDim = Math.max(.001,npcSize.x, npcSize.y, npcSize.z);
          const npcScale = 1.7 / npcMaxDim;
          npcFbx.scale.setScalar(npcScale);
          const npcSpot = wolfveilQuestNpcSpot(region, npcDef); // around the town in Wolfveil
          npcFbx.position.set(npcSpot.x, npcDef.pos[1], npcSpot.z);
          const ang = npcSpot.facing; // toward where players arrive
          npcFbx.rotation.y = ang;

          // Apply the NPC's tint color so each archer looks distinct
          npcFbx.traverse((node) => {
            if (node.isMesh) {
              node.castShadow = !node.isSkinnedMesh;
              node.receiveShadow = true;
              if (node.material) {
                const mats = Array.isArray(node.material) ? node.material : [node.material];
                // Don't overwrite the carefully authored textures of uploaded
                // GLB characters. Legacy archer NPCs keep their old tint.
                if(!isEmbeddedGLB)
                  mats.forEach((m) => { m.color?.setHex(npcDef.tint); });
              }
            }
          });

          // Golden quest ring under feet
          const npcRingGeo = new THREE.RingGeometry(0.7 / npcScale, 0.95 / npcScale, 32);
          const npcRingMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.7 });
          const npcRing = new THREE.Mesh(npcRingGeo, npcRingMat);
          npcRing.rotation.x = -Math.PI / 2;
          npcRing.position.y = 0.02 / npcScale;
          npcFbx.add(npcRing);

          scene.add(npcFbx);
          snapToGround(npcFbx, 0);

          const npcMixer = new THREE.AnimationMixer(npcFbx);
          const chosenIdle=embeddedIdleClip||questNpcSharedIdle;
          const npcIdleAction=chosenIdle?npcMixer.clipAction(chosenIdle):null;
          if(npcIdleAction)npcIdleAction.reset().fadeIn(0.2).play();

          questNPCs.push({
            id: npcDef.id,
            name: npcDef.name,
            group: npcFbx,
            mixer: npcMixer,
            idleAction:npcIdleAction,
            ringMesh:npcRing,
            // Only a legacy FBX still awaiting the player idle needs a handoff.
            _pendingMixer:chosenIdle?null:npcMixer,
            modelFormat:isEmbeddedGLB?'glb':'fbx',
            modelSource:sourceUrl,
          });
          },
          onError:(error)=>console.warn('Quest NPC model failed:',npcDef.id,error),
        });
      });

      // Wire up the quest enemy spawner — set on the ref so the React layer can call it
      if (!swap&&!flatPlatform&&!fs2DungeonRegion) spawnQuestEnemiesRef.current = createQuestEnemySpawner({ scene, enemies, loader, snapToGround, walkClipPromise, idleClipPromise, setEnemyCount, creatureSource });
      window.__gw3dSpawnQuestEnemies = spawnQuestEnemiesRef.current;

      // Load player animation clips once — bind to player AND reuse for quest NPC idle
      // The world is shown when both are done: the scene is prepared (WebGPU shaders compiled) and the hero's final
      // clip set is bound (avatarClipsFinal, below). The preparation starts as soon as the body can stand, as before.
      let avatarReadyReported = false, avatarPrepStarted = false, avatarPrepared = false;
      const announce = () => {
        if (avatarReadyReported || !avatarPrepared || !avatarClipsFinal) return;
        if (avatarLoadDisposed || modelRef.current !== fbx || loadedModelUrl !== appearanceRef.current.model_url) return;
        avatarReadyReported = true;
        setLoading(false);
        entryCameraReleased = true;
        window.dispatchEvent(new CustomEvent('game3dWorldAvatarReady', {
          detail: { modelUrl: loadedModelUrl, characterId: getActiveCharacter()?.id || null },
        }));
      };
      const prepareAvatarScene = () => {
        if (avatarLoadDisposed || modelRef.current !== fbx || avatarPrepStarted) return;
        avatarPrepStarted = true;
        const prepared = () => { avatarPrepared = true; announce(); };
        // WebGPU: compile the area's shaders in the background while the loading screen is still up, instead of
        // one by one at each object's first draw (webgpuSceneRenderer.js precompileSceneObjects); then draw a few
        // frames behind it (the shadow map and the ink pass compile there) before the world is shown
        if (renderer.isWebGPURenderer) {
          precompileSceneObjects(renderer, scene, camera, { target: inkLook.sceneTarget(),
            sliceMs: WORLD_PRECOMPILE_SLICE_MS, onProgress: reportCompileProgress })
            .then((result) => { window.__gw3dPrecompile = result; }, () => {})
            .then(() => waitForSceneRenders(renderer, 6))
            .then(prepared, prepared);
        } else prepared();
      };
      const markAvatarReady = () => { prepareAvatarScene(); announce(); };
      // Owner 2026-12-05: the old moves (the code-made placeholders and the old uploads) must not play while the game
      // loads. The body is shown, and the loading screen lifts, only once its final clip set (the new packs) is bound:
      // no early "ready" on the placeholder idle and no interim montage set (the final set includes the montage).
      // A load that takes longer than AVATAR_FINAL_CLIPS_TIMEOUT_MS still lets the player in with what is bound.
      avatarClipsFinal = false;
      if (playerAnim.has('idle')) prepareAvatarScene();
      const finalClipsTimer = setTimeout(() => {
        if (avatarLoadDisposed || modelRef.current !== fbx || avatarClipsFinal) return;
        console.warn('[Game3D] The player animation packs are slow; showing the hero with the clips loaded so far.');
        avatarClipsFinal = true;
        markAvatarReady();
      }, AVATAR_FINAL_CLIPS_TIMEOUT_MS);
      loadPlayerAnimationClips(loader,fbx)
        .then(({clipsByKey,sourceClips}) => {
          if (avatarLoadDisposed || modelRef.current !== fbx) return;
          playerAnim.bindClips(clipsByKey);
          clearTimeout(finalClipsTimer);
          avatarClipsFinal = true;
          // Bind idle to the quest NPC using the already-loaded clip (no extra fetch)
          const idleClip = sourceClips['idle'];
          questNpcSharedIdle=idleClip||null;
          if (idleClip) {
            questNPCs.forEach((qn) => {
              if (qn._pendingMixer) {
                const idleAction = qn._pendingMixer.clipAction(idleClip);
                idleAction.reset().fadeIn(0.2).play();
                qn.idleAction = idleAction;
                delete qn._pendingMixer;
              }
            });
          }
          // Spawn the oversized Living Quest NPC away from the cluster (once: not again for a swapped body)
          if (!swap&&!flatPlatform&&!fs2DungeonRegion) spawnLivingQuestNPC({
            scene, loader, archerUrl: ARCHER_URL, snapToGround,
            idleClip: sourceClips['idle'] || null,
            onReady: (h) => { livingQuestEntity = h; window.__gw3dLivingQuestNPC = h?.group || null; },
          });
          renderer.shadowMap.needsUpdate = true;
          markAvatarReady();
        })
        .catch((err) => {
          console.error('Player AnimationFBX library load error:', err);
          // Missing optional animation clips must not strand a rendered actor.
          if (avatarLoadDisposed || modelRef.current !== fbx) return;
          clearTimeout(finalClipsTimer);
          avatarClipsFinal = true;
          markAvatarReady();
        });
      // A body chosen while this one was loading is swapped in now.
      if (!swap && appearanceRef.current.model_url !== avatarUrl) swapPlayerAvatar(appearanceRef.current.model_url);
    };
    // The body the actor shows (shownAvatarUrl) and the one it shows or is loading (avatarUrl).
    let shownAvatarUrl = appearanceRef.current.model_url;
    let avatarUrl = shownAvatarUrl;
    let avatarSwapSeq = 0;
    let avatarSwapPending = false; // the old actor stays hidden in the select backdrop while the new body loads
    let avatarClipsFinal = false; // the shown body has its final clip set bound (setupPlayerAvatar), not the placeholders
    loadAvatarModel(appearanceRef.current,1.7,appearanceRef.current.model_url).then((fbx) => setupPlayerAvatar(fbx)).catch((err) => {
      console.error('Player model load error:', err);
      setLoading(false);
      if(!avatarLoadDisposed)window.dispatchEvent(new CustomEvent('game3dWorldAvatarLoadError',{
        detail:{message:err?.message || 'Character model could not load. Try again or return to Character Select.'}}));
    });
    // Everything the actor carries, released before a swapped body takes its place (the set the teardown releases).
    // World systems that pose or follow the actor read `model` or modelRef each frame; the held bow and the
    // mounted rider rebuild themselves when `model` changes.
    const releasePlayerAvatar = (old) => {
      restoreMountedRider();
      blinkDodge.cancel();
      blinkDodgeVfx.release(old);
      bowSpirit.cancel(); bowSpiritVfx.release(old); // a manifestation ends with the body it was drawn from
      heldBowPresentation?.dispose(); heldBowPresentation = null; heldBowPlayer = null;
      weaponEnchantVfx?.dispose(); weaponEnchantVfx = null;
      enchantPercentCache?.dispose(); enchantPercentCache = null;
      weaponSummon?.dispose(); weaponSummon = null;
      weaponCombos = null;
      weaponRuntime?.dispose(); weaponRuntime = null;
      lastMountedWeaponObject = null;
      seraphicCapeRuntime?.dispose?.(); seraphicCapeRuntime = null;
      haloVisualRuntime?.dispose?.(); haloVisualRuntime = null;
      fusionVisualRuntime?.dispose?.(); fusionVisualRuntime = null;
      ascensionVisualRuntime?.dispose?.(); ascensionVisualRuntime = null;
      ascendedGearVisualRuntime?.dispose?.(); ascendedGearVisualRuntime = null;
      armorEquipSync?.dispose(); armorEquipSync = null;
      avatarDrawCalls?.dispose();
      if (window.__gw3dAvatarDrawCalls === avatarDrawCalls) window.__gw3dAvatarDrawCalls = null;
      avatarDrawCalls = null;
      playerDeathBody?.dispose(); playerDeathBody = null;
      coreAnimationController?.stopUnrealMontage(0);
      if (mixer) { mixer.stopAllAction(); if (old) mixer.uncacheRoot(old); }
      mixer = null; playerAnim = null; coreAnimationController = null;
      // A live mesh with the same layout (a fused-body NPC) may be drawing with this body's morph textures: keep
      // those geometries (sharedMorphGeometry.mjs; disposing them blacked out the world on WebGPU).
      if (old) { old.parent?.remove(old); disposeAvatarModel(old, { keepGeometry: keepSharedMorphGeometry(scene) }); }
      model = null; modelRef.current = null; playerModelRef.current = null;
    };
    // A new character never inherits the old one's ride: dismount the way F does (the old body is set down beside
    // the mount), so the world's riding state (isMountedRef, the companion and mount stores) is cleared. Left set, the
    // swapped body stood still in the world: live, swapping while mounted gave a character that could not walk.
    const dismountForSwap = (old) => {
      if (!isMountedRef.current) return;
      restoreMountedRider();
      const compGroup = companionGroupRef.current;
      if (old && compGroup) {
        moveWorldActor(old, Math.cos(compGroup.rotation.y) * 1.2, -Math.sin(compGroup.rotation.y) * 1.2, false);
        const groundY = sampleGroundY(old.position.x, old.position.z);
        if (groundY !== null) old.position.y = groundY;
      }
      isMountedRef.current = false;
      setIsMounted(false);
      setMounted(false);
      setAXEMountRiding(false);
    };
    // A new body on the character screens (GameWorldScene's swapPlayerAvatarRef): load it, then stand it where the
    // old actor stood, without rebuilding the world. It is announced like the first body (game3dWorldAvatarReady).
    const swapPlayerAvatar = (url) => {
      if (avatarLoadDisposed || !url || url === avatarUrl || !model) return; // no actor yet: setupPlayerAvatar swaps
      avatarUrl = url;
      avatarSwapPending = true;
      const seq = ++avatarSwapSeq;
      const started = performance.now();
      loadAvatarModel(appearanceRef.current, 1.7, url).then((fbx) => {
        if (avatarLoadDisposed || seq !== avatarSwapSeq) { disposeAvatarModel(fbx); return; }
        const old = model;
        dismountForSwap(old);
        const swap = { position: old.position.clone(), quaternion: old.quaternion.clone() };
        releasePlayerAvatar(old);
        avatarSwapPending = false;
        shownAvatarUrl = url;
        window.__gw3dAvatarSwaps = (window.__gw3dAvatarSwaps || 0) + 1; // QA: swaps without a world rebuild
        window.__gw3dLastAvatarSwapMs = Math.round(performance.now() - started);
        setupPlayerAvatar(fbx, swap);
      }).catch((err) => {
        if (avatarLoadDisposed || seq !== avatarSwapSeq) return;
        console.error('Player model swap error:', err);
        avatarSwapPending = false;
        avatarUrl = shownAvatarUrl; // the old body stays; choosing the new one again retries
        window.dispatchEvent(new CustomEvent('game3dWorldAvatarLoadError', {
          detail: { message: err?.message || 'Character model could not load. Try again or return to Character Select.' } }));
      });
    };
    swapPlayerAvatarRef.current = swapPlayerAvatar;

    // Controls
    const playOneShot = (name, timeScale = 1) => {
      if (!model || !playerAnim) return;
      playerAnim.playOneShot(name, timeScale);
    };

    // Selection is owned by explicit user click/middle-lock. Never rebind it
    // when an enemy dies or another target enters range.
    const selectedPvETarget=() => {
      const id=lockOnTargetRef.current?.id;
      if(id==null||lockOnTargetRef.current?.kind==='player')return null;
      return [...enemies,...bossEntities,...(window.__gw3dRogues||[])].find(enemy=>
        String(enemy?.id)===String(id)&&enemy.alive===true&&!enemy.dying&&
        !enemy.defeated&&enemy.group?.visible!==false&&enemy.group?.position) || null;
    };
    const getLockOnTargetPosition = () => {
      const target = lockOnTargetRef.current;
      if (!target?.group || (target.aliveRef && !target.aliveRef())) return null;
      return target.group.position;
    };

    const getCombatAxes = () => {
      const target = getLockOnTargetPosition();
      if (!target || !model) return null;
      const forward = new THREE.Vector3(target.x - model.position.x, 0, target.z - model.position.z);
      if (forward.lengthSq() <= 0.0001) return null;
      forward.normalize();
      const cameraForward = new THREE.Vector3();
      camera.getWorldDirection(cameraForward);
      cameraForward.y = 0;
      if (cameraForward.lengthSq() <= 0.0001) cameraForward.copy(forward);
      cameraForward.normalize();
      const cameraRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      cameraRight.y = 0;
      if (cameraRight.lengthSq() <= 0.0001) cameraRight.set(forward.z, 0, -forward.x);
      cameraRight.normalize();
      return { forward, right: cameraRight, cameraForward, cameraRight };
    };

    // Eight-way dodges on the Luna dashboard controls (owner, 2026-11): the
    // keys point on SCREEN through the camera yaw (or the lock-on axes), like
    // WASD movement, so double-tap A always dodges screen-left. The eight-way
    // move (its animation) is picked from where that points relative to the
    // body. The tapped key wins over a held opposite key. R alone is the
    // backward roll; R + WASD rolls toward the keys.
    const getDodgeVectorAndName = (key) => {
      if (!model) return { direction: 'backward', vector: new THREE.Vector3(0, 0, -1) };
      const held = (k, opposite) => key === k || (key !== opposite && !!keys.current[k]);
      const lockAxes = getCombatAxes();
      return getInputDodge(model, orbit.current.yaw, {
        forward: held('w', 's'),
        backward: held('s', 'w'),
        left: held('a', 'd'),
        right: held('d', 'a'),
      }, { basis: lockAxes ? { forward: lockAxes.forward, right: lockAxes.cameraRight } : null,
        fallback: key === 'r' ? 'backward' : 'forward' });
    };
    // The angled Air Jump keeps its body-relative aim: forward plus any held W/A/S/D.
    const getAirJumpVector = () => (model ? getCharacterDodge(model, {
      forward: true,
      backward: !!keys.current['s'],
      left: !!keys.current['a'],
      right: !!keys.current['d'],
    }).vector : new THREE.Vector3(0, 0, 1));

    const updateLockOnRotation = (delta) => {
      const target = getLockOnTargetPosition();
      if (!target || !model || playerAnim?.isMovementOverridden?.()) return;
      const dir = new THREE.Vector3(target.x - model.position.x, 0, target.z - model.position.z);
      if (dir.lengthSq() <= 0.0001) return;
      dir.normalize();
      const targetYaw = Math.atan2(dir.x, dir.z);
      const targetQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetYaw);
      model.quaternion.slerp(targetQuat, 1 - Math.exp(-14 * delta));
    };

    // Dodge invulnerability lasts 0.45 s. The new animation dodge keeps the hero visible; only legacy callers may
    // request a hidden transition.
    const startDodgeVanish = ({ duration = dodgeVanish.duration, hideModel = false } = {}) => {
      if (!model) return;
      dodgeVanish.active = true;
      dodgeVanish.timer = 0;
      dodgeVanish.duration = Number.isFinite(duration) ? Math.max(0, duration) : 0.45;
      dodgeVanish.hideModel = !!hideModel;
      if (dodgeVanish.hideModel) model.visible = false;
    };

    const blinkGroundAt = (position) => (naturalZones?.playerGroundY(position)
      ?? (suigenActive ? null : wolfveilVillage?.playerPalaceGroundY(position)))
      ?? sampleGroundY(position.x, position.z, position.y);
    const blinkStepTo = (from, to) => {
      blinkProbe.position.set(from.x, from.y, from.z);
      moveWorldActor(blinkProbe, to.x - from.x, to.z - from.z, false);
      return { x: blinkProbe.position.x, z: blinkProbe.position.z,
        y: mapReady ? blinkGroundAt(blinkProbe.position) : from.y };
    };
    // The same collision sweep previews the Sumi-E trail endpoint. During any airborne dodge the trail stays at the
    // current feet height; the actual vertical arc remains owned by jump/fall physics.
    const blinkAirProbe = (from, to) => {
      blinkProbe.position.set(from.x, from.y, from.z);
      moveWorldActor(blinkProbe, to.x - from.x, to.z - from.z, false);
      return { x: blinkProbe.position.x, z: blinkProbe.position.z,
        ground: mapReady ? blinkGroundAt(blinkProbe.position) : from.y };
    };

    const findWeaponDodgeAction = (pack, direction, airborne, combat) => {
      const candidates = Object.entries(playerAnim?.actions || {}).map(([key, action]) => {
        const clip = action?.getClip?.();
        return { key, clip, data: clip?.userData || {} };
      }).filter(({ data }) => data.weaponDodge && data.dodgePack === pack &&
        data.dodgeDirection === direction && !data.dodgeTransition);
      if (!candidates.length) return null;
      const exactAir = candidates.filter(({ data }) => !!data.dodgeAirborne === !!airborne);
      const pool = exactAir.length ? exactAir : candidates;
      pool.sort((a, b) => {
        const combatScore = Number(!!a.data.dodgeCombat !== !!combat) - Number(!!b.data.dodgeCombat !== !!combat);
        if (combatScore) return combatScore;
        const variantScore = (a.data.dodgeVariant === 'in-place' ? 0 : a.data.dodgeVariant === 'default' ? 1 : 2)
          - (b.data.dodgeVariant === 'in-place' ? 0 : b.data.dodgeVariant === 'default' ? 1 : 2);
        return variantScore || a.key.localeCompare(b.key);
      });
      return pool[0];
    };

    // Double-taps choose the action pack currently in hand, resolve the direction against the player's facing/camera
    // basis, and move through the same world collision sweep as ordinary locomotion.
    const startDirectionalDodge = (tap) => {
      if (!model || blinkDodge.isActive()) return false;
      if (!canSpendCombatResource('dodge').ok) { showCombatNotice('Not enough stamina to dodge'); return false; }
      if (!playerStateMachine.canStart('dodge')) return false;

      const move = getDodgeVectorAndName(tap.key);
      const direction = move.direction || tap.direction || 'forward';
      const rawVector = tap.vector || move.vector;
      const vector = rawVector?.clone?.() || new THREE.Vector3(rawVector?.x || 0, 0, rawVector?.z || 0);
      vector.y = 0;
      if (vector.lengthSq() < 1e-6) vector.set(0, 0, 1);
      vector.normalize();

      const airState = playerAnim?.getAirState?.() || {};
      const airborne = !!airState.airborne;
      const combat = isInCombat() || playerStateMachine.current?.combat !== 'none';
      const pack = getActiveWeaponPath() === 'ranged' ? 'Archer' : 'Dagger';
      const selected = findWeaponDodgeAction(pack, direction, airborne, combat);
      const clip = selected?.clip;
      const data = clip?.userData || {};
      // fast and fluid (owner 2026-12-01; player/packDodgeTiming.mjs): from its first motion, back in control after 0.6 s
      // (0.45 s in the air), travelling only while and as far as the clip does; null: the whole clip, as before
      const plan = packDodgePlan(data, { airborne });
      const duration = plan ? plan.duration : Number.isFinite(clip?.duration) && clip.duration > 0 ? clip.duration : null;
      // the dodge travels clearly (owner 2026-12-07: "you don't really go nowhere"; player/dodgeMontage.mjs): 5-6.2 m on
      // the ground, 4.5-5.5 m in the air, along the clip's own travel window; the trail below lays the same distance
      const reach = plan ? plan.distance : Number.isFinite(data.dodgeDistance) ? data.dodgeDistance : null;
      const distance = blinkTravelLocked ? 0 : dodgeTravelDistance(reach, { airborne });

      if (!playerAnim?.requestDodge?.(vector, direction, {
        animationKey: selected?.key || null, duration, distance, airborne, plan,
      })) return false;
      const scaledDuration = duration ? duration * DODGE_DURATION_MULTIPLIER : null;
      const lock = scaledDuration ? Math.max(BLINK_DODGE.lockSeconds * DODGE_DURATION_MULTIPLIER, Math.min(scaledDuration, 1.25)) : BLINK_DODGE.lockSeconds * DODGE_DURATION_MULTIPLIER;
      if (!playerStateMachine.startCombat('dodge', { lock, cancel: 0.18 })) return false;

      spendCombatResource('dodge');
      window.dispatchEvent(new CustomEvent('playerSkillCastCancel'));
      startDodgeVanish({ hideModel: false });
      playerDodgeSequence += 1;
      gainAXEBuddhaEssenceExperience('dexterity', 2);
      playActionSound('player_jump');

      const from = { x: model.position.x, y: model.position.y, z: model.position.z };
      const trailDistance = distance;
      const directionXZ = { x: vector.x, z: vector.z };
      const landing = airborne
        ? planAirBlink({ from, dir: directionXZ, distance: trailDistance,
          heights: { lowestY: from.y, endY: from.y }, probe: blinkAirProbe })
        : planBlinkDestination({ from, dir: directionXZ, distance: trailDistance,
          maxStepUp: WOLFVEIL_FLOOR_STEP_UP, maxStepDown: WOLFVEIL_FLOOR_STEP_UP, stepTo: blinkStepTo });
      if ((landing?.travelled || 0) >= 0.0762) {
        blinkDodgeVfx.play({ source: model, from, to: landing, seconds: scaledDuration || BLINK_DODGE.vanishSeconds * DODGE_DURATION_MULTIPLIER });
      }
      return true;
    };

    // Click-to-move: a Settings option, off by default (axe/player/AXEClickToMove.js). With it off,
    // nothing below changes WASD play. Walkable = terrain under the point, inside the arena clamp.
    const arenaRadius = flatPlatform?PLATFORM_EDGE:fallenSkyPlayWorld||fs2DungeonRegion?Infinity:region===LUNAR_CAVE_REGION?675:region===ASTRAL_DUNGEON_REGION?330:region===WOLFVEIL_CAVES_REGION?675:36.5; // dungeon bounds use their dedicated collision geometry
    // Wolfveil is an explorable landscape, not the 36.5m combat test arena.
    // Both click-to-move and keyboard movement stop only at actual terrain edges.
    const isClickMoveWalkable = (x, z) => {
      const inWorld=fs2Dungeon?fs2Dungeon.inside(x,z):fallenSkyPlayWorld?fallenSkyInBounds(x,z,.65):flatPlatform?insidePlatform(x,z):region===LUNAR_CAVE_REGION?lunarDungeon?.isWalkable(x,z):region===ASTRAL_DUNGEON_REGION?astralDungeon?.isWalkable(x,z):region==='wolfveil'||region===WOLFVEIL_CAVES_REGION||Math.hypot(x,z)<=arenaRadius;
      const ground=sampleGroundY(x,z);
      return !!inWorld&&ground!==null&&(!(fallenSkyPlayWorld||fs2DungeonRegion)||!isRuntimeFootprintBlocked({x,y:ground,z},.62));
    };
    const clickMoveMarker = createAXEClickToMoveMarker(scene);
    const clickToMove = createAXEClickToMove({
      isEnabled: isAXEClickToMoveEnabled,
      isWalkable: isClickMoveWalkable,
      onChange: (target) => {
        if (target) clickMoveMarker.show(target, sampleGroundY(target.x, target.z));
        else clickMoveMarker.hide();
      },
    });
    const getClickEntityRoots = () => [
      ...[...enemies, ...bossEntities, ...(window.__gw3dRogues || [])].filter((en) => en?.alive && !en.dying).map((en) => en.group),
      ...questNPCs.map((qn) => qn.group),
      livingQuestEntity?.group,
      isMountedRef.current ? null : companionGroupRef.current,
      ...(remoteManagerRef.current?.getMeshes?.() || []),
    ];
    // Ground clicks can still move; actor clicks now select a deliberate
    // ability target without turning selection alone into damage or a dash.
    const tryClickToMove = (e) => {
      if (!model || AXE_CLICK_TO_MOVE_CONFIG.movementKeys.some((k) => keys.current[k])) return false;
      const pick = pickAXEClickToMoveGround({ event: e, element: renderer.domElement, camera, groundMeshes, entityRoots: getClickEntityRoots() });
      const walkable = !!pick.point && isClickMoveWalkable(pick.point.x, pick.point.z);
      if (classifyAXEClick({ enabled: true, ...pick, walkable }) !== 'move') return false;
      return clickToMove.setTarget(pick.point);
    };

    const altCursorHeld = { current: false };
    // Who has the keyboard (player/gameKeyboardFocus.mjs, owner 2026-11-29: the controls lock-up). Enter gives it to
    // the world chat; a press on the game view takes it back, a text field taking it lets go of the held keys (their
    // key-ups go to the field), and a lone Alt does not hand it to the browser's own menu.
    const keyboardFocus = createGameKeyboardFocus({ getActiveElement: () => document.activeElement, releaseHeldKeys: () => releaseHeldKeys() });
    const pointerKeyRoles=new Map(),pointerButtonRoles=new Map();
    const heldCanonicalKeys=new Map();
    const pointerEvent=(event,button,keyboardPointer=false)=>{
      const bounds=renderer.domElement.getBoundingClientRect();
      return {button,clientX:keyboardPointer?bounds.left+bounds.width/2:event.clientX,
        clientY:keyboardPointer?bounds.top+bounds.height/2:event.clientY,
        altKey:!!event.altKey,shiftKey:!!event.shiftKey,ctrlKey:!!event.ctrlKey,
        target:renderer.domElement,keyboardPointer,preventDefault:()=>event.preventDefault()};
    };
    const onKeyDown = (e) => {
      // Alt temporarily frees the cursor from the 3D pointer lock so the
      // player can choose an actor without accidentally swinging a weapon.
      if (e.key === 'Alt') {
        keyboardFocus.onKey(e);
        if (!entryModeRef.current) {
          altCursorHeld.current = true;
          drag.current.active = false;
          if (document.pointerLockElement === renderer.domElement)
            document.exitPointerLock?.();
        }
        return;
      }
      if (entryModeRef.current || entryCamera.isActive() || window.__axeHudEditMode) return; // no movement/combat while arranging UI
      if (window.__axeTileInspectionEditing) return;
      if (window.__axeUiModalOpen || window.__axeServiceModeOpen || window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen) return;
      if(e.isComposing || e.target?.matches?.(TEXT_FIELD_SELECTOR)) return;
      const k = game3dInputKey(e);
      const binding=game3dActionForCode(e.code);
      if(binding?.pointer!==undefined && k===binding.value){
        if(!e.repeat&&!pointerKeyRoles.has(e.code)){
          pointerKeyRoles.set(e.code,binding.pointer);onCombatPointerDown(pointerEvent(e,binding.pointer,true));
        }
        e.preventDefault();return;
      }
      // Preserve the diagnostic chord before rejecting unmapped canonical keys.
      if(e.code==='F9'&&e.shiftKey&&!e.repeat){npcsVisibleRef.current=!npcsVisibleRef.current;e.preventDefault();return;}
      if(!k)return;
      if(e.code)heldCanonicalKeys.set(e.code,k);
      if (k === 'v' && !e.repeat && otsAim.current.aiming) otsAim.current.toggleShoulder(); // shoulder swap
      // On a sky land's coaster Space gets off (onto the ground under the board, or at the next station over open sky);
      // it never jumps, glides or flies from the board.
      if (skyFeatures?.riding() && k === ' ') {
        e.preventDefault();
        if (!e.repeat) { const off = skyFeatures.requestExit(modelRef.current?.position); if (off?.exited) applySkyRideExit(off); }
        return;
      }
      if (e.code === swimDownCode()) { swimDownHeld = true; if (playerSwim.isSwimming()) e.preventDefault(); }
      // Ctrl held to dive: Ctrl+S/D/A (save, bookmark, select all) stay with the swim. Ctrl+W cannot be held back by a page
      // (the leave-page prompt above guards it).
      if (swimDownHeld && e.ctrlKey && playerSwim.isSwimming() && /^(Key[WASD]|Space|ShiftLeft|ShiftRight)$/.test(e.code)) e.preventDefault();
      if (k === 'skillpreset') {
        e.preventDefault();
        if (!e.repeat) {
          const result = cycleSkillPreset();
          if (result.ok) showCombatNotice(`Skill preset ${result.index + 1} ready`);
        }
        return;
      }
      // In Wolfveil the imported Luna mansion is a real playable interior.
      // E operates its genuine front, balcony sliders and attic door; if no
      // mansion door is nearby, the existing NPC/loot interaction is unchanged.
      if(k==='e'&&!e.repeat&&model){
        // a sky land's coaster station, Aethelgard's flow of time, a waystone (skylands/skylandFeatures.mjs)
        const skyUse=skyFeatures?.interact(model.position);
        if(skyUse){
          e.preventDefault();
          if(skyUse.teleport){
            model.position.set(skyUse.teleport.x,skyUse.teleport.y,skyUse.teleport.z);
            playerAnim?.resetAirWalkMotion?.();clickToMove.cancel('waystone');
          }
          if(skyUse.message)showCombatNotice(skyUse.message);
          return;
        }
        // a townsperson to talk to, a house or plot to buy or build on, or rest in your own home (towns/townLife.mjs)
        const townUse=townLife&&!bossEncounter.isNPCSuppressed()&&!window.__axeUiModalOpen?townLife.interact(model.position):null;
        if(townUse){
          e.preventDefault();
          if(townUse.open==='property')window.dispatchEvent(new CustomEvent('game3dTownPropertyOpen',{detail:{id:townUse.id}}));
          if(townUse.rest){const hud=getPlayerHUD();if(hud.hp>0)setHP(hud.maxHP||hud.hp);}
          if(townUse.message)showCombatNotice(townUse.message);
          return;
        }
        // the dungeon's boss (the sanctum's challenge), then the way out by the entrance, then the dungeon's own uses
        const bossUse=dungeonBoss?.interact?.(model.position);
        if(bossUse){e.preventDefault();showCombatNotice(bossUse.message||'Done.');return;}
        if(dungeonEntrance?.near(model.position)&&!fs2Dungeon?.nearestUse(model.position)&&leaveDungeon()){e.preventDefault();return;}
        // E at the dungeon's own exit (its door or opening) leaves too, as walking into it does
        if(fs2Dungeon?.nearExit?.(model.position)&&!fs2Dungeon.nearestUse(model.position)&&leaveDungeon()){e.preventDefault();return;}
        const dungeonUse=fs2Dungeon?.interact(model.position);
        if(dungeonUse){e.preventDefault();showCombatNotice(dungeonUse.message||'Done.');return;}
        if(mossburnCave?.interact()){e.preventDefault();return;} // a lever, trap plate or hidden rock in the cave (its own notice)
        // Discover the actual chamber treasure cache with E; no client loot
        // or XP is granted. Server ledger validation is a separate gate.
        if(region===LUNAR_CAVE_REGION){
          const cache=lunarDungeon?.inspectTreasure(model.position);
          if(cache){
            e.preventDefault();
            showCombatNotice(cache.name+' discovered · Rewards require verified dungeon completion');
            return;
          }
        }
        if(region==='wolfveil'&&!suigenActive&&!dedicatedMode){
          // E should open the captain's side-quest dialogue when nearby,
          // rather than unexpectedly entering the tunnel through its arch.
          const caveTravel=wolfveilVillage?.caveWatch?.nearestResident(model.position)
            ? null : wolfveilVillage?.interactCave(model.position);
          if(caveTravel){
            e.preventDefault();
            showCombatNotice(
              (caveTravel.action==='enter'?'Entered ':'Exited ')+caveTravel.name+
              ' · Press E at the cave arch to '+(caveTravel.action==='enter'?'leave':'enter'));
            return;
          }
        }
        if(suigenActive){
          const action=suigenRuntime?.district?.interact(model.position);
          if(action){
            e.preventDefault();
            if(action.kind==='merchant'){
              window.dispatchEvent(new CustomEvent('game3dSuigenMerchantOpen',
                {detail:{merchantId:action.merchantId}}));
            }else showCombatNotice((action.open?'Opened ':'Closed ')+action.name);
            return;
          }
          const passage=suigenRuntime?.mountains?.interact(model.position);
          if(passage?.target){
            e.preventDefault();
            window.dispatchEvent(new CustomEvent('game3dPortalTravel',
              {detail:passage}));
            return;
          }
        }else{
          const door=wolfveilVillage?.interactPalace(model.position);
          if(door){e.preventDefault();return;}
        }
      }
      // Civic retrieval objects have placed, collision-safe world positions.
      // E records a LOCAL objective observation, never XP, currency, loot
      // or authoritative quest completion without the server ledger.
      if(k==='e'&&!e.repeat&&model&&region==='wolfveil'&&!suigenActive&&
         !bossEncounter.isNPCSuppressed()){
        const result=importedSpawnTown?.collectCivicQuestSource(model.position);
        if(result){
          e.preventDefault();
          showCombatNotice(result.text);
          return;
        }
      }
      // Shop interactions are deliberate and only work at real entryways or
      // inside the corresponding physical shop. No invisible door blocks E.
      if (k === 'e' && !e.repeat && model && region === 'wolfveil' && !suigenActive) {
        const shop = importedSpawnTown?.nearestShop(model.position);
        if (shop && !bossEncounter.isNPCSuppressed()) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('game3dArtisanShopOpen', { detail: { shopId: shop.id } }));
          return;
        }
      }
      keys.current[k] = true;
      // Game 2/Luna camera fallback: arrow keys steer camera yaw/pitch.
      if (k.startsWith('arrow')) e.preventDefault();
      clickToMove.noteKey(k); // any WASD key cancels a click move
      // During an execution no dodge, jump, skill, kick or mount starts (combat/execution).
      if (execution.isActive()) { e.preventDefault(); return; }
      // Double-tap any WASD direction (or chord such as W+D) to play the selected weapon's matching dodge.
      const dodgeTap = dodgeTaps.keyDown(k, performance.now(), {
        repeat: e.repeat, vector: ['w','a','s','d'].includes(k) ? getDodgeVectorAndName(k).vector : null,
      });
      if (dodgeTap) {
        startDirectionalDodge(dodgeTap);
        e.preventDefault();
        return;
      }
      // Space always prioritizes the physical jump, then the second jump,
      // then the existing glider / wing traversal. It no longer dismisses a weapon.
      if(k===' '){
        if(!e.repeat&&!isMountedRef.current&&phantomBlade.isTravelling())phantomBlade.cancelForDodge();
        if(!e.repeat&&!isMountedRef.current&&playerAnim?.hasDoubleJumpAvailable?.()){
          if(playerAnim.requestDoubleJump())playActionSound('player_jump');
        }
        else if(!e.repeat && glideSpace()){ /* the glider took it after double jump */ }
        // Swimming: no jump, glide or Skywalk from the water (player/playerSwimState.mjs).
        else if(!e.repeat && !isMountedRef.current && playerSwim.isSwimming()){ /* treading water */ }
        else if(!e.repeat && isMountedRef.current){
          // Riding: Space takes off with the mount and lands it again (character/mountFlight.mjs). On foot
          // Space stays the Air Jump -> wing glide -> Skywalk chain below.
          if(!companionFlyActionRef.current)showCombatNotice('This mount cannot fly');
          else if(mountFlight.isAirborne()&&waterDepthAt(model.position.x,model.position.z,model.position.y)>=SWIM.enterDepth)
            swimNotice("Your mount can't land on deep water");
          else showCombatNotice(mountFlight.toggle()==='takeoff'?'Taking off':'Landing');
        }
        else if(!e.repeat && !isMountedRef.current){
          const allowAirWalk=!dedicatedMode && !window.__activeDuel &&
            !tornado.getState().active && getPlayerHUD().hp>0;
          const profile=getHaloFlightProfile({level:getHaloState().level});
          const currentMode=playerAnim?.getAirWalkState?.().mode||'idle';
          const nowMs=performance.now();
          const kickDoubleTap=['boost','walk'].includes(currentMode)&&
            lastAirKickTapMs>0 && nowMs-lastAirKickTapMs<=HALO_FLIGHT_RULES.doubleTapMilliseconds;
          const vector=getAirJumpVector();
          const result=allowAirWalk
            ?playerAnim?.requestAirWalkAction?.({
              haloPercent:profile.haloPercent,directionVector:vector,doubleTap:kickDoubleTap,
            })
            :{ok:!!playerAnim?.requestJump?.(),action:'jump'};
          if(result?.ok && ['jump','double_jump','air_walk','air_walk_finisher'].includes(result.action) && !playerAnim?.hasBufferedCombatJump?.())
            playActionSound('player_jump');
          if(result?.ok && result.action==='air_walk')lastAirKickTapMs=nowMs;
          else if(result?.ok && result.action==='air_walk_finisher')lastAirKickTapMs=0;
          else if(result?.ok && result.action==='jump')lastAirKickTapMs=0;
          if(!result?.ok && result?.reason==='not_enough_stamina')
            showCombatNotice('Air Walk needs more stamina');
          else if(!result?.ok && result?.reason==='must_be_airborne')
            showCombatNotice('Jump first, then press Space to glide');
          else if(!result?.ok && result?.reason==='wings_not_awakened')
            showCombatNotice('Halo Wings unlock at 10% (Halo Lv 20)');
        }
        e.preventDefault();
      }
      if(k==='dodge'){
        if(!e.repeat&&!isMountedRef.current)startDirectionalDodge({key:'r'});
        e.preventDefault();
      }
      if(k==='holster'){
        if(!e.repeat&&!isMountedRef.current&&!playerAnim?.getComboState?.()){
          if(weaponSummon?.isOut())weaponSummon.dismiss();else weaponSummon?.ensureOut();
        }
        e.preventDefault();return;
      }
      if(k==='execute'){
        if(!e.repeat&&!isMountedRef.current&&executionCandidate)executionPressed=true;
        e.preventDefault();
        return;
      }
      // C is reserved for the unified Character Hub. Shift is the sole run modifier.
      // Crouch has its own configurable action, distinct from weapon cycling.
      if (k === 'q' && !crouchTogglePressed.current) {
        crouchTogglePressed.current = true;
        playerAnim?.requestCrouch(!playerAnim.getIsCrouching());
        e.preventDefault();
      }
      // E = interact, F = Kick. Next to your companion (while the Mount prompt shows) or while
      // riding, the mount key mounts / dismounts instead: the kick rebinding (6a64a744) had left mounting unreachable.
      // While the 'Execute' prompt shows over a weakened enemy, F executes it (combat/execution; owner 2026-12-05).
      if (k === 'e') interactPressed.current = true;
      if (k === 'f') {
        if (!isMountedRef.current && playerSwim.isSwimming()) { if (!e.repeat) swimNotice("You can't mount while swimming"); }
        else if (!isMountedRef.current && playerGlide.isAirborne()) { if (!e.repeat) swimNotice("You can't mount in the air"); }
        else if (nearbyCompanionRef.current || isMountedRef.current) { if (!e.repeat) mountToggleRef.current = true; }
        else if(window.__activeDuel) {
          // Keep the existing server-authoritative duel attack path.
          if(playerAnim?.requestAttack('kick',1.0))setTimeout(()=>{queueBasicPress();},260);
        } else if(!playerGlide.isGliding() && playerAttackCooldown.current<=0 && canSpendCombatResource('basic').ok) {
          const speed=Math.max(.7,Math.min(2.2,getAXEAttackSpeedMult(getPlayerHUD().derived)));
          if(playerAnim?.requestKick?.(speed)){
            spendCombatResource('basic');
            playerAttackCooldown.current=basicAttackCooldown(speed);
          }
        }
        e.preventDefault();
      }
      // Kill Flow: a locally earned PvE kill counter replaces the hold only
      // for the next selected single/three-hit skill in real attack range.
      // Master-ranked AoE instead uses a hold to start its bounded channel.
      // At maximum skill mastery: hold a single/three-hit key for ~1 second,
      // then RELEASE to cast charged. A quick tap still casts normally.
      // Below max mastery, retain instant keydown casts (no added latency).
      if ((k >= '1' && k <= '9') || k === '0') {
        e.preventDefault();
        if (!e.repeat) {
          const slotIndex = k === '0' ? 9 : Number(k) - 1;
          const skillId = getLoadout().activeSlots[slotIndex];
          const skill = getSkillById(skillId);
          const family = skillCombatFamily(skill);
          const counterNow = Date.now();
          const pending = killFlowCounter.peek(counterNow);
          const counterTarget = pending && enemies.find(enemy =>
            enemy.id === pending.targetId);
          if (isKillFlowCastEligible({
            opportunity: pending, opportunityId: pending?.id, target: counterTarget,
            lockedTarget: lockOnTargetRef.current, origin: model?.position,
            family, now: counterNow, maxRange: ENEMY_ATTACK_RANGE + 0.5,
            pvp: !!window.__activeDuel, playerAlive: getPlayerHUD().hp > 0,
          })) {
            abilityKeyPressed.current = slotIndex;
            castInputMeta.current = { slotIndex, heldMs: 0,
              counterOpportunityId: pending.id };
          } else if (!window.__activeDuel &&
              isAOEChannelUnlocked(skill, getSkillMasteryLevel(skillId))) {
            heldAOEKeys.set(k, { slotIndex, skillId,
              token: 'axe_aoe_' + Date.now() + '_' + k, at: Date.now(), started: false });
          } else if (isChargeableCombatSkill(skill, getSkillMasteryLevel(skillId))) {
            const activeDuel = window.__activeDuel;
            const chargeId = activeDuel && skill?.skill_type === 'ACTIVE_ATTACK'
              ? `axech${Date.now().toString(36)}_${Math.random().toString(36).slice(2,12)}`
              : null;
            chargedKeys.set(k, { slotIndex, skillId, chargeId, startAt: Date.now() });
            if (chargeId) window.dispatchEvent(new CustomEvent('axeDuelChargeStart', {
              detail: { duelId: activeDuel.duelId, chargeId, skillId,
                weaponPath: getActiveWeaponPath() },
            }));
            showCombatNotice('Hold to charge · release to strike');
          } else {
            abilityKeyPressed.current = slotIndex;
            castInputMeta.current = { slotIndex, heldMs: 0 };
          }
        }
      }
      // GameView owns I/C/L/K/P/M/J/= menu keys before gameplay listeners.
      // Preserve the old test-scene NPC visibility diagnostic on Shift+F9
      // rather than stealing the Blacksmith '=' shortcut.
      if (e.code === 'F9' && e.shiftKey && !e.repeat) {
        npcsVisibleRef.current = !npcsVisibleRef.current;
        e.preventDefault();
      }
      // Z/X/V/B = companion abilities or Deity Fusion (resolved via loadout).
      handleCompanionKey(k, companionAbilityPressed);
      if (k === '`') {
        e.preventDefault();
        handleVoiceToggle(voiceRef, setLocalMicOn);
      }
    };
    const clearWorldMapMovement = () => {
      // Disengage glide on overlays/blur, but descend physically rather
      // than teleporting the player straight onto a cave roof or bridge.
      playerAnim?.cancelAirWalk?.();
      keys.current = {};
      pointerKeyRoles.clear();pointerButtonRoles.clear();heldCanonicalKeys.clear();
      attackPressed.current=false;rangedClickAttackPressed.current=false;pendingBasicAt=-Infinity;
      rightButtonHeld=false;swordStance.cancel();rightClickAction=null;meleeHold.active=false;
      chargedKeys.clear();
      cancelBowCharge();
      hideSkillCharge();
      for (const held of heldAOEKeys.values()) {
        window.dispatchEvent(new CustomEvent('axeAoeChannelStop', { detail: { token: held.token } }));
      }
      heldAOEKeys.clear();
      killFlowCounter.reset();
      pendingAbilityApproach = null;
      castInputMeta.current = null;
      // Release captured look whenever map or ESC overlays take focus.
      if (document.pointerLockElement === renderer.domElement)
        document.exitPointerLock?.();
    };
    const onInputBlur = () => {
      altCursorHeld.current = false;
      rightButtonHeld = false;
      dodgeTaps.reset();
      playerAnim?.setAirWalkHeld?.(false);
      lastAirKickTapMs=0;
      clearWorldMapMovement();
      drag.current.active = false;
      rightDragMoved.current = false;
    };
    // A text field took the keyboard (the chat on Enter). Every key held for the game is let go, because its key-up
    // will go to the field: what each key-up below would have done, with a held skill dropped rather than cast, as
    // when a menu opens. Keys only: the mouse keeps its holds, its drag and its captured look, so mouse-look goes on
    // while typing and after it. (A lost window, onInputBlur above, drops those too.)
    const releaseHeldKeys = () => {
      altCursorHeld.current = false;
      dodgeTaps.reset();
      playerAnim?.setAirWalkHeld?.(false);
      lastAirKickTapMs = 0;
      crouchTogglePressed.current = false;
      keys.current = {};
      heldCanonicalKeys.clear();pointerKeyRoles.clear();
      chargedKeys.clear();
      hideSkillCharge();
      for (const held of heldAOEKeys.values()) {
        // a channel queued but not yet cast must never start after its key is let go
        if (abilityKeyPressed.current === held.slotIndex && castInputMeta.current?.channelToken === held.token) {
          abilityKeyPressed.current = -1;
          castInputMeta.current = null;
        }
        window.dispatchEvent(new CustomEvent('axeAoeChannelStop', { detail: { token: held.token } }));
      }
      heldAOEKeys.clear();
    };
    const onFieldFocus = (e) => { keyboardFocus.onFocusIn(e.target); };
    // After a mouse click on the interface, the keyboard is the game's again (player/gameKeyboardFocus.mjs): a weapon
    // slot left holding it made Enter press the slot again and never open the chat. Only while the game is taking
    // input, which is when none of the things the handlers here give way to is open: a control inside a menu keeps
    // the keyboard, and so does one pressed with the keyboard itself.
    const gameTakesInput = () => !(entryModeRef.current || entryCamera.isActive() || window.__axeHudEditMode || window.__axeTileInspectionEditing
      || window.__axeUiModalOpen || window.__axeServiceModeOpen || window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen);
    const onAnyPress = () => { keyboardFocus.onPress(gameTakesInput()); };
    const onAnyClick = (e) => { keyboardFocus.onClick(e, gameTakesInput()); };
    const onKeyUp = (e) => {
      if (e.key === 'Alt') { keyboardFocus.onKey(e); altCursorHeld.current = false; return; }
      if (e.code === swimDownCode()) swimDownHeld = false;
      if(pointerKeyRoles.has(e.code)){
        const role=pointerKeyRoles.get(e.code);pointerKeyRoles.delete(e.code);
        onCombatPointerUp(pointerEvent(e,role,true));e.preventDefault();return;
      }
      const k=heldCanonicalKeys.get(e.code)||game3dInputKey(e);
      heldCanonicalKeys.delete(e.code);
      keys.current[k] = false;
      dodgeTaps.keyUp(k, performance.now());
      if(k===' ')playerAnim?.setAirWalkHeld?.(false);
      // Release of a charged/held input while navigating the ESC menu must
      // never cast a queued skill when the player returns to the world.
      if (window.__axePauseMenuOpen || window.__axeDialogueOpen) return;
      if (k === 'q') crouchTogglePressed.current = false;
      const aoeHeld = heldAOEKeys.get(k);
      if (aoeHeld) {
        heldAOEKeys.delete(k);
        if (aoeHeld.started) {
          // A channel queued but not yet cast must never start after release.
          if (abilityKeyPressed.current === aoeHeld.slotIndex &&
              castInputMeta.current?.channelToken === aoeHeld.token) {
            abilityKeyPressed.current = -1;
            castInputMeta.current = null;
          }
          window.dispatchEvent(new CustomEvent('axeAoeChannelStop',
            { detail: { token: aoeHeld.token } }));
        } else if (!window.__axeUiModalOpen && !window.__axeServiceModeOpen &&
            !window.__axeWorldMapOpen &&
            getLoadout().activeSlots[aoeHeld.slotIndex] === aoeHeld.skillId) {
          abilityKeyPressed.current = aoeHeld.slotIndex;
          castInputMeta.current = { slotIndex: aoeHeld.slotIndex, heldMs: 0 };
        }
      }
      const held = chargedKeys.get(k);
      if (held) {
        chargedKeys.delete(k);
        if (!window.__axeUiModalOpen && !window.__axeServiceModeOpen &&
            !window.__axeWorldMapOpen &&
            getLoadout().activeSlots[held.slotIndex] === held.skillId) {
          abilityKeyPressed.current = held.slotIndex;
          castInputMeta.current = {
            slotIndex: held.slotIndex,
            heldMs: Math.max(0, Date.now() - held.startAt),
            chargeId: held.chargeId || null,
          };
        }
      }
    };
    const rightDragMoved = { current: false };
    const contextRay = new THREE.Raycaster();
    const pickContextActor = (event) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return null;
      contextRay.setFromCamera({
        x: ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        y: -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      }, camera);
      const remoteHits = contextRay.intersectObjects(remoteManagerRef.current?.getMeshes?.() || [], false);
      const mount = !isMountedRef.current && companionGroupRef.current?.visible
        ? companionGroupRef.current : null;
      const mountHits = mount ? contextRay.intersectObject(mount, true) : [];
      const remoteHit = remoteHits.find(hit => hit.object?.userData?.remotePlayerId);
      const mountHit = mountHits[0];
      if (mountHit && (!remoteHit || mountHit.distance < remoteHit.distance)) {
        const def = companionDefRef.current;
        return def ? { kind:'mount', target:{ id:def.id, name:def.name || 'Mount' } } : null;
      }
      const mesh = remoteHit?.object;
      return mesh ? { kind:'player', target:{
        id:mesh.userData.remotePlayerId,
        name:mesh.userData.remotePlayerName || 'Player',
      } } : null;
    };
    const onCombatPointerDown = (e) => {
      if (entryModeRef.current || entryCamera.isActive()) return;
      if (window.__axeUiModalOpen || window.__axeServiceModeOpen || window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen) return;
      // A press on the game view takes the keyboard back from whatever control has it: a text field (the chat keeps
      // what was typed) or a button. The preventDefault calls below also cancel the browser's own change of focus, so
      // without this the keyboard stayed where it was.
      keyboardFocus.onGamePress();
      // Left click = attack, middle click = Lock-On, right click = camera drag (+ block if no drag)
      if (e.button === 0) {
        if (altCursorHeld.current) {
          // Free cursor: select a visible enemy or remote player, but do not attack.
          const selected=handleMiddleClick({event:e,renderer,camera,enemies:[...enemies,...practiceTargets()],
            remoteManager:remoteManagerRef.current,setPlayerMenu,
            rogues:window.__gw3dRogues||[],bosses:bossEntities,clearOnMiss:false});
          if(selected){lockOnTargetRef.current=markPracticeLock(selected);pendingAbilityApproach=null;}
          e.preventDefault();return;
        }
        if (!e.keyboardPointer && getActiveWeaponPath()!=='ranged' && isAXEClickToMoveEnabled() && tryClickToMove(e)) { e.preventDefault(); return; }
        // Basic left-click attacks are FREE-AIM for sword and dagger (and
        // remain reticle-driven for bows). Never invoke the selection handler
        // or modify lockOnTargetRef here: only explicit Alt+click or middle
        // click may create a manual lock. Existing manual selections survive.
        // Melee clicks never borrow the bow's 12m range or attack montage.
        // The clone's existing over-the-shoulder reticle stays independent.
        if(getActiveWeaponPath()==='ranged'){
          if(!heldBow.active){
            heldBow.active=true;heldBow.startedAt=performance.now();
            bowVisuals.setCharge?.(getBowChargeStatus(0));
            // the draw shows the bow: a dismissed bow is summoned with the press (presentation only)
            if(!isMountedRef.current)weaponSummon?.ensureOut();
          }
        }else{
          rangedClickAttackPressed.current=false;
          nextMeleeVariant='light';queueBasicPress();
          // held down, the swing charges (released on mouse up)
          meleeHold.active=true;meleeHold.at=performance.now();
        }
        // Like Luna's Game 2 exploration: a click in the 3D viewport locks
        // free-look. Keep left attack and optional click-to-move intact.
        // Embedded previews can refuse pointer lock; right-drag still works.
        // Dead, the pointer stays free for the respawn panel at the side (death/RespawnMapOverlay.jsx).
        if (!isAXEClickToMoveEnabled() && getPlayerHUD().hp > 0 &&
            document.pointerLockElement !== renderer.domElement) {
          try {
            const capture = renderer.domElement.requestPointerLock?.();
            capture?.catch?.(() => {});
          } catch { /* Right-drag fallback remains available. */ }
        }
        e.preventDefault();
      } else if (e.button === 1) {
        e.preventDefault();
        if(practiceLocked()){
          lockOnTargetRef.current=null;pendingAbilityApproach=null;clearTarget();return;
        }
        const target = handleMiddleClick({ event: e, renderer, camera, enemies:[...enemies,...practiceTargets()], remoteManager: remoteManagerRef.current, setPlayerMenu, rogues: window.__gw3dRogues || [], bosses: bossEntities });
        const toggledOff=target&&String(lockOnTargetRef.current?.id)===String(target.id);
        lockOnTargetRef.current=toggledOff?null:markPracticeLock(target);
        if(toggledOff)clearTarget(); // handler selected the same actor first
        pendingAbilityApproach=null;
      } else if (e.button === 2) {
        // Right-click a visible player or your mount with the cursor freed.
        // On empty space, retain the existing right-drag camera / short guard.
        if (!e.keyboardPointer && (altCursorHeld.current || e.altKey ||
            document.pointerLockElement !== renderer.domElement)) {
          const picked = pickContextActor(e);
          if (picked) {
            e.preventDefault();
            drag.current.active = false;
            setPlayerMenu({ ...picked });
            return;
          }
        }
        // Start camera drag on right-click
        drag.current.active = true;
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
        rightDragMoved.current = false;
        rightPressAt = performance.now();
        rightButtonHeld = true;
        rightClickAction = resolveRightClickAction({
          family: inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon()),
          ranged: getActiveWeaponPath()==='ranged', mounted: !!isMountedRef.current,
        });
        if (rightClickAction === RIGHT_CLICK.AIM) otsAim.current.beginHold(rightPressAt); // only the bow zooms
        else if (rightClickAction === RIGHT_CLICK.STANCE) swordStance.press(rightPressAt); // held: both hands on the hilt
        else if (rightClickAction === RIGHT_CLICK.ATTACK) { // daggers: the normal attack
          nextMeleeVariant = 'normal'; rangedClickAttackPressed.current = false; queueBasicPress();
        }
        // A browser cannot move its OS cursor programmatically. Pointer lock
        // uses relative mouse deltas and hides the cursor so the reticle stays
        // at the exact centre while the camera follows the mouse.
        if (getActiveWeaponPath()==='ranged' && !altCursorHeld.current && getPlayerHUD().hp > 0 &&
            document.pointerLockElement!==renderer.domElement) {
          try { renderer.domElement.requestPointerLock?.()?.catch?.(()=>{}); }
          catch { /* Right-drag remains available in restricted previews. */ }
        }
        e.preventDefault();
      }
    };
    const onCombatPointerUp = (e) => {
      if (entryModeRef.current || entryCamera.isActive()) {cancelBowCharge();return;}
      if (window.__axeUiModalOpen || window.__axeServiceModeOpen || window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen) {
        cancelBowCharge();drag.current.active=false;rightDragMoved.current=false;
        otsAim.current.endHold(performance.now());swordStance.cancel();rightClickAction=null;rightButtonHeld=false;return;
      }
      if(e.button===0)releaseMeleeHold(); // a held swing strikes
      if(e.button===0&&heldBow.active){
        const status=getBowChargeStatus(Math.max(0,performance.now()-heldBow.startedAt));
        heldBow.active=false;
        bowVisuals.setCharge?.(null);
        if(getActiveWeaponPath()==='ranged'&&!isMountedRef.current&&
          getPlayerHUD().hp>0&&!entryModeRef.current){
          pendingBowShotCharge=status;
          rangedClickAttackPressed.current = getActiveWeaponPath()==='ranged';
          nextMeleeVariant='light';queueBasicPress();
        }
        return;
      }
      if (e.button === 2) {
        rightButtonHeld = false;
        const startedOnWorldCanvas = drag.current.active; const releasedAt = performance.now();
        const action = rightClickAction; rightClickAction = null;
        const aimHeldMs = otsAim.current.endHold(releasedAt);
        const stance = swordStance.release(releasedAt);
        const heldMs = action === RIGHT_CLICK.AIM ? aimHeldMs : releasedAt - rightPressAt;
        drag.current.active = false;
        // A quick right-button tap during a bow chain selects a different
        // authored attack branch. Holding RMB retains aiming and charged shots.
        const chain=playerAnim?.getComboChain?.();
        const air=!!playerAnim?.getAirState?.().airborne;
        if(startedOnWorldCanvas&&!rightDragMoved.current&&heldMs<OTS_AIM.tapGuardMs&&action===RIGHT_CLICK.AIM&&
          !window.__activeDuel&&!bowPracticeRef.current.spiritCombo&&!bowPracticeRef.current.spiritAvatar&&
          !bowPracticeRef.current.stationary&&/^bow/.test(chain?.kind||'')&&chain.step>0&&performance.now()/1000<=chain.until&&
          playerAnim?.hasPackCombo?.(air?'bowAirHeavy':'bowHeavy')){
          nextMeleeVariant='bowHeavy';pendingBowShotCharge=getBowChargeStatus(0);
          rangedClickAttackPressed.current=true;queueBasicPress();rightDragMoved.current=false;return;
        }
        // Only a quick right-click that never dragged still guards; holding aims (bow) or takes the two-hand
        // stance (sword). Daggers attack with the right button, so it never guards with them.
        if (startedOnWorldCanvas && !rightDragMoved.current && heldMs < OTS_AIM.tapGuardMs &&
            !stance.wasActive && action !== RIGHT_CLICK.ATTACK) {
          const guardSpend = spendCombatResource('guard');
          if (guardSpend.ok) {
            playerStateMachine.setIntent({ blockHeld: true });
            playerAnim?.setBlocking(true);
            if (!isMountedRef.current) weaponSummon?.ensureOut(); // guarding with nothing out summons the weapon
            setTimeout(() => {
              playerStateMachine.setIntent({ blockHeld: false });
              playerAnim?.setBlocking(false);
            }, 150);
          } else {
            showCombatNotice('Not enough stamina to guard');
          }
        }
        rightDragMoved.current = false;
      } else {
        drag.current.active = false;
      }
    };
    // Physical buttons can be reassigned to gameplay or menu actions; preserve
    // the action that was pressed even if the mapping changes before release.
    const dispatchPointerKey=(e,code,type)=>{
      const keyEvent=new KeyboardEvent(type,{code,key:'',bubbles:true,cancelable:true,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey,altKey:e.altKey});
      window.dispatchEvent(keyEvent);
      e.preventDefault();
    };
    const onMouseDown=e=>{
      if(!gameTakesInput())return;
      const code=game3dMouseCode(e.button),binding=game3dActionForCode(code);
      if(!binding)return;
      pointerButtonRoles.set(e.button,{code,pointer:binding.pointer});
      if(binding.pointer!==undefined)onCombatPointerDown(pointerEvent(e,binding.pointer));
      else dispatchPointerKey(e,code,'keydown');
    };
    const onMouseUp=e=>{
      const held=pointerButtonRoles.get(e.button);
      if(!held)return;
      pointerButtonRoles.delete(e.button);
      if(held.pointer!==undefined)onCombatPointerUp(pointerEvent(e,held.pointer));
      else dispatchPointerKey(e,held.code,'keyup');
    };
    const onMouseMove = (e) => {
      if (entryModeRef.current || entryCamera.isActive()) return;
      if (window.__axeUiModalOpen || window.__axeServiceModeOpen ||
          window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen) {
        drag.current.active = false;
        return;
      }
      // Luna dashboard mouse look: relative movement while the pointer is
      // locked (left-click the world). Without the lock, as on the dashboard,
      // plain hover over the world canvas free-looks, so a page or iframe that
      // refuses pointer lock still has a working camera. Right-drag remains.
      const captured = document.pointerLockElement === renderer.domElement;
      let dx = 0, dy = 0;
      if (captured) {
        dx = e.movementX; dy = e.movementY;
      } else if (drag.current.active) {
        dx = e.clientX - drag.current.x;
        dy = e.clientY - drag.current.y;
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) rightDragMoved.current = true;
      } else if (e.target === renderer.domElement && !isAXEClickToMoveEnabled() && getPlayerHUD().hp > 0) {
        // (dead: no hover look, so reaching for the respawn panel does not swing the camera; a right-drag still turns it)
        // Some browsers report one large jump when the cursor re-enters the page.
        dx = Math.max(-120, Math.min(120, e.movementX || 0));
        dy = Math.max(-120, Math.min(120, e.movementY || 0));
      } else return;
      applyGame3DGame2MouseLook(orbit.current, dx, dy);
    };
    // Native touch camera look: the on-screen drag surface provides CSS-pixel
    // deltas. Reuse exactly the desktop camera math, not a second camera rig.
    const onMobileLook = event => {
      if (entryModeRef.current || entryCamera.isActive() ||
          window.__axeUiModalOpen || window.__axeServiceModeOpen ||
          window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen) return;
      const dx = Number(event.detail?.dx);
      const dy = Number(event.detail?.dy);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      applyGame3DGame2MouseLook(orbit.current,
        THREE.MathUtils.clamp(dx, -100, 100),
        THREE.MathUtils.clamp(dy, -100, 100));
    };
    const onWheel = (e) => {
      if (entryModeRef.current || entryCamera.isActive()) return;
      if (window.__axeUiModalOpen || window.__axeServiceModeOpen ||
          window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen) return;
      orbit.current.distance = game3dGame2Zoom(orbit.current.distance, e.deltaY);
      e.preventDefault();
    };
    const onContext = (e) => e.preventDefault();

    const onNearbyRespawnQuery = event => {
      if (typeof event.detail?.respond !== 'function') return;
      event.detail.respond(resolveSafeNearbyRespawn(event.detail.deathPosition));
    };
    window.addEventListener('axeNearbyRespawnQuery', onNearbyRespawnQuery);
    // What the death panel offers here (death/RespawnMapOverlay.jsx): on the atlas its respawn points, nearest first;
    // in a vortex dungeon or a raid, the way back out. Classic Wolfveil does not answer (its checkpoints, as before).
    const onRespawnOptionsQuery = event => {
      const respond = event.detail?.respond;
      if (typeof respond !== 'function') return;
      const at = event.detail.deathPosition || modelRef.current?.position;
      if (fs2DungeonRegion) {
        respond({ kind: raidRegion ? 'raid' : 'dungeon', points: [{ id: 'fs2-vortex-return', label: 'Leave the way you came in',
          detail: 'Back out onto the open world, by this place\'s way out' }] });
      } else if (fallenSkyPlayWorld && ownerAtlasMap) {
        respond({ kind: 'atlas', points: rankRespawnPoints(at, ATLAS_RESPAWN_POINTS, { limit: 4 }) });
      }
    };
    window.addEventListener('axeRespawnOptionsQuery', onRespawnOptionsQuery);
    const onPlayerDeathAnimation = () => { playerDeathRequested = true; };
    window.addEventListener('playerDeathAnimation', onPlayerDeathAnimation);
    // Named permanent spawns are resolved from the trusted registry. Do not
    // accept arbitrary x/z supplied by the client as permanent checkpoints.
    const onPlayerRespawn = event => {
      const request = event.detail;
      const respond = response => request?.respond?.(response);
      const actor = modelRef.current || playerModelRef.current;
      if (!actor || !request || entryModeRef.current) {
        respond({ ok: false, reason: 'The world is not ready to respawn yet.' });
        return;
      }
      const dungeonPoint = request.source === 'axe-dungeon-checkpoint'
        ? getAXEDungeonCheckpointPosition() : null;
      if (request.source === 'axe-dungeon-checkpoint' &&
          (!dungeonPoint || ![dungeonPoint.x, dungeonPoint.z].every(Number.isFinite) ||
            Math.hypot((request.x ?? Infinity) - dungeonPoint.x,
              (request.z ?? Infinity) - dungeonPoint.z) > .01)) {
        respond({ ok:false, reason:'This dungeon checkpoint is no longer available.' });
        return;
      }
      const returningToFS2=fs2DungeonRegion;
      const returningToWolfveil = !flatPlatform && !fallenSkyPlayWorld && !fs2DungeonRegion && region !== 'wolfveil' &&
        request.source !== 'axe-dungeon-checkpoint';
      const candidates = returningToFS2?[{...(fs2ReturnLanding(region)||{x:0,z:0}),id:'fs2-vortex-return'}]:fallenSkyPlayWorld?(ownerAtlasMap
        // the point chosen, else the nearest to where the player fell, else the town gate (death/atlasRespawnPoints.mjs)
        ?[...new Set([ATLAS_RESPAWN_POINTS.find(point=>point.id===request.spawnId),
          nearestRespawnPoint(request.deathPosition||actor.position),ATLAS_RESPAWN_POINTS.find(point=>point.default)])].filter(Boolean)
        :[{...fallenSkyStart,id:'fs2-start'}]):flatPlatform?[{id:'temporary-platform-center',x:0,z:0}]:request.source === NEARBY_RESPAWN_ID && region === 'wolfveil'
        ? [resolveSafeNearbyRespawn(request.deathPosition), getRespawnPoint(), getDefaultSpawnPoint()]
        : request.source === 'axe-dungeon-checkpoint'
          ? [dungeonPoint]
          : [getSpawnPointById(request.spawnId), getRespawnPoint(), getDefaultSpawnPoint()];
      let landing = null;
      let destinationArea = worldArea;
      for (const candidate of candidates) {
        if (!candidate || !Number.isFinite(candidate.x) || !Number.isFinite(candidate.z)) continue;
        const candidateArea = (region === 'wolfveil' || returningToWolfveil)
          ? wolfveilAreaAtWorld(candidate) : null;
        if(returningToFS2){landing=candidate;break;}
        if(fallenSkyPlayWorld&&ownerAtlasMap){
          const spot=atlasRespawnLanding(candidate);
          if(!spot)continue;
          landing={...candidate,...spot};
          break;
        }
        if (returningToWolfveil) {
          // The current cave/dungeon scene contains no Wolfveil geometry.
          // Ask GameView to remount the correct world area; its avatar entry
          // samples the destination's real terrain before allowing play.
          landing = { ...candidate, y: .3 };
          destinationArea = candidateArea || 'town';
          break;
        }
        if (region === 'wolfveil' && candidateArea && candidateArea !== worldArea) {
          // The adjacent area is unloaded; the portal handler remounts it.
          // Collision validation happens during the destination's world entry.
          if (request.source === 'axe-dungeon-checkpoint') continue;
          landing = { ...candidate, y: Number.isFinite(candidate.y) ? candidate.y : .3 };
          destinationArea = candidateArea;
          break;
        }
        const ground = sampleGroundY(candidate.x, candidate.z);
        if (!Number.isFinite(ground) ||
            (region === 'wolfveil' && !insideWolfveilClientGround(candidate.x, candidate.z, .65)) ||
            isRuntimeFootprintBlocked({ x:candidate.x, y:ground, z:candidate.z }, .62)) continue;
        landing = { ...candidate, y:ground };
        break;
      }
      if (!landing) {
        respond({ ok: false, reason: 'No safe spawn was found. Choose Town Plaza or another checkpoint.' });
        return;
      }
      playerDeathBody?.reset(); // up from where the body lay, in the rig's own pose (the animations take it on)
      // Rebuild the equipped hand weapon now that the body is alive again.
      // On a cross-area transfer the new world will create its own runtime.
      weaponSummon?.summon?.();
      playerDeathElapsed = null;
      playerDeathRequested = false;
      actor.visible = true;
      playerAnim?.revive?.();
      playerAnim?.resetAirWalkMotion?.();
      wasAirborneLastFrame = false;
      clickToMove.cancel('respawn');
      keys.current = {};
      attackPressed.current = false;
      rangedClickAttackPressed.current = false;
      playerInvulTimer.current = PLAYER_INVUL_AFTER_HIT;
      resetCombatResources();
      if(returningToFS2){
        // Out of a vortex dungeon to its exit on the overworld; out of a raid to where the player left for it (GameView).
        window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:{target:FS2_OVERWORLD,source:'death-respawn'}}));
      }else if (returningToWolfveil) {
        window.dispatchEvent(new CustomEvent('game3dPortalTravel', {
          detail: {
            target:'wolfveil', source:'death-respawn',
            landing:{ x:landing.x, y:landing.y, z:landing.z, yaw:orbit.current.yaw },
          },
        }));
      } else if (region === 'wolfveil' && destinationArea !== worldArea) {
        window.dispatchEvent(new CustomEvent('game3dPortalTravel', {
          detail: {
            target:'wolfveil-area', area:destinationArea,
            landing:{ x:landing.x, y:landing.y, z:landing.z, yaw:orbit.current.yaw },
          },
        }));
      } else {
        actor.position.set(landing.x, landing.y, landing.z);
        window.__localPlayerPos = { x:actor.position.x, y:actor.position.y, z:actor.position.z };
        setPlayerPosition({ x:actor.position.x, z:actor.position.z, yaw:orbit.current.yaw });
      }
      respond?.({ ok: true, spawnId:landing.id, x:landing.x, z:landing.z });
    };
    window.addEventListener('playerRespawn', onPlayerRespawn);
    // Teleporting from the map (death/mapTeleport.mjs; owner 2026-12-07): to one of the atlas's respawn points, all of
    // them unlocked for now. The point is looked up in the registry here (never a position from the page), and the
    // landing is the respawn's own: that point's open ground, or the free ground beside it.
    let lastMapTeleportAt = -Infinity;
    const onMapTeleport = event => {
      const request = event.detail;
      const respond = response => request?.respond?.(response);
      const actor = modelRef.current;
      const point = ATLAS_RESPAWN_POINTS.find(candidate => candidate.id === request?.pointId) || null;
      const unlocked = mapTeleportPoints().find(candidate => candidate.id === point?.id)?.unlocked;
      const reason = mapTeleportRefusal({
        ready: !!actor && !entryModeRef.current, onAtlas: !!(fallenSkyPlayWorld && ownerAtlasMap), point, unlocked,
        alive: getPlayerHUD().hp > 0 && playerDeathElapsed === null, inCave: !!mossburnCave?.isInside?.(),
        riding: !!skyFeatures?.riding?.(), mounted: !!isMountedRef.current,
        secondsSinceLast: (performance.now() - lastMapTeleportAt) / 1000,
      });
      if (reason) { respond({ ok: false, reason }); return; }
      const landing = atlasRespawnLanding(point);
      if (!landing) { respond({ ok: false, reason: point.label + ' is blocked right now. Try another point.' }); return; }
      lastMapTeleportAt = performance.now();
      clickToMove.cancel('teleport'); keys.current = {};
      playerSwim.reset(); playerAnim?.setSwimming?.(false);
      if (playerGlide.isAirborne()) { playerGlide.reset(); playerAnim?.setGliding?.('ground'); }
      playerAnim?.resetAirWalkMotion?.(); wasAirborneLastFrame = false;
      actor.position.set(landing.x, landing.y, landing.z);
      window.__localPlayerPos = { x:actor.position.x, y:actor.position.y, z:actor.position.z };
      setPlayerPosition({ x:actor.position.x, z:actor.position.z, yaw:orbit.current.yaw });
      showCombatNotice('Teleported to ' + point.label);
      respond({ ok: true, label: point.label, x: landing.x, z: landing.z });
    };
    window.addEventListener(MAP_TELEPORT_EVENT, onMapTeleport);

    window.addEventListener('axeWorldMapOpened', clearWorldMapMovement);
    window.addEventListener('axeDialogueOpened', clearWorldMapMovement);
    window.addEventListener('axePauseMenuOpened', clearWorldMapMovement);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onInputBlur);
    window.addEventListener('focusin', onFieldFocus);
    window.addEventListener('pointerdown', onAnyPress, true);
    window.addEventListener('click', onAnyClick);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('game3dMobileLook', onMobileLook);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', onContext);
    // Prevent middle-click scroll/autoscroll on the canvas
    renderer.domElement.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });

    const playCompanionAnimation = (targetAnim) => {
      // Faction 3's retargeted clips can alternate on tiny follow packets
      // or terrain-contact steps. Hold the running cycle briefly instead
      // of resetting cross-fades every other frame. Other mounts unchanged.
      if (isFactionThreeMount(companionDefRef.current)) {
        const now=performance.now();
        if (targetAnim==='run') factionThreeLastRunAt=now;
        else if (targetAnim==='idle' && now-factionThreeLastRunAt<170) return;
      }
      const idle = companionIdleActionRef.current;
      const walk = companionWalkActionRef.current;
      const run = companionRunActionRef.current;
      const fly = companionFlyActionRef.current;
      if (targetAnim === 'fly' && !fly) targetAnim = 'run';
      if (targetAnim === 'run' && !run && walk) targetAnim = 'walk';
      const next = targetAnim === 'fly' ? fly : targetAnim === 'run' ? run : targetAnim === 'walk' ? walk : idle;
      // A clip arriving asynchronously must still start when the requested
      // state is unchanged. Missing clips must not silence the current action.
      if (!next || (targetAnim === companionCurrentAnimRef.current && next.isRunning())) return;
      if (targetAnim !== 'idle' && idle) idle.fadeOut(0.2);
      if (targetAnim !== 'walk' && walk) walk.fadeOut(0.2);
      if (targetAnim !== 'run' && run) run.fadeOut(0.2);
      if (targetAnim !== 'fly' && fly) fly.fadeOut(0.25);
      next.reset().setEffectiveWeight(1).fadeIn(0.2).play();
      companionCurrentAnimRef.current = targetAnim;
    };

    const companionSystem = new CompanionAISystem({
      companionRef: companionGroupRef,
      ownerRef: playerModelRef,
      sampleGroundY,
      playAnimation: playCompanionAnimation,
      getMounted: () => isMountedRef.current,
    });
    // Sound effects and environment beds run independently from combat music.
    const worldSoundscape=createLayeredWorldSoundscape({getSound:getActionSound,playSound:playActionSound});
    const unlockWorldSound=()=>worldSoundscape.unlock();
    container.addEventListener('pointerdown',unlockWorldSound);
    window.addEventListener('keydown',unlockWorldSound);
    // Sound-pack one-shots for chests, combo finishers, armor breaks and victories.
    const gameEventSounds=createGameEventSoundBridge({playSound:playActionSound,hasSound:key=>!!getActionSound(key),
      getListenerPosition:()=>modelRef.current?.position||null,
      getBossPosition:id=>bossEntities.find(b=>b.id===id)?.group?.position||null});
    preloadActionSounds();
    const combatSystem = new CombatSystem({ calculateHit, getPlayerHUD, setHP, spawnDamageFloat, playActionSound });
    const impactFeedback = createCombatImpactFeedback({ scene });
    const duelDefenseFeedback = createDuelDefenseFeedback({
      scene, getActor: () => modelRef.current,
    });
    const onDuelDefenseResolved = event => {
      const result = event.detail || {};
      // This event is emitted only from the defender's authenticated Duel
      // session subscription, not from a speculative local attack animation.
      duelDefenseFeedback.show(result);
      if (Number(result.hpDamage) > 0) {
        playerAnim?.requestHitReact?.();
        playActionSound('player_hit');
      }
    };
    window.addEventListener('axeDuelDefenseResolved', onDuelDefenseResolved);
    const weaponTrails = createCombatWeaponTrails({ scene });
    const hasCombatSound = (key) => !!getActionSound(key);
    // the held weapon's family for its own swing and cut sounds (2026-12-05: sword, daggers, bow)
    const heldWeaponSoundFamily = () => getActiveWeaponPath() === 'ranged' ? 'bow' : inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon());
    const bowDrawSound = { drawing: false, audio: null };
    const playSynchronizedSwing = (weaponPath, skillId) => {
      mountedAttackSeconds = 0.9; const sound = selectCombatSwingSound({ weaponPath, family: heldWeaponSoundFamily(), skillId, hasSound: hasCombatSound });
      // Authored skill tracks retain their own swing. Standard melee swings
      // combine original swing, cutting wind and optional metallic resonance.
      if(sound||(weaponPath!=='ranged'&&!AUTHORED_SKILL_SOUNDS.has(skillId)))
        worldSoundscape.playSwing({baseKey:sound,melee:weaponPath!=='ranged'});
    };
    const abilitySystem = new AbilitySystem({ getLoadout, castSkill, startSkillCooldown, bindExtendedHotkeys: false });

    // The same solid ground/roof meshes used by camera collisions also block
    // the UPWARD Air Walk kick. A missing or unloaded ceiling does not invent
    // a platform; the world still owns all X/Z boundary and ground checks.
    const airWalkCeilingRay=new THREE.Raycaster();
    const airWalkCeilingOrigin=new THREE.Vector3();
    const airWalkUp=new THREE.Vector3(0,1,0);
    const sampleAirWalkCeilingY=(actor,footY)=>{
      if(!actor || !Number.isFinite(footY) || !groundMeshes?.length)return null;
      // Start below head height so low cave arches are still detected.
      airWalkCeilingOrigin.set(actor.position.x,footY+.2,actor.position.z);
      airWalkCeilingRay.set(airWalkCeilingOrigin,airWalkUp);
      airWalkCeilingRay.near=.2;
      airWalkCeilingRay.far=3.8;
      const hit=airWalkCeilingRay.intersectObjects(fs2Dungeon?.roof?[...groundMeshes,fs2Dungeon.roof]:groundMeshes,true)
        .find(entry=>entry.object?.visible!==false && Number.isFinite(entry.distance));
      return hit?.point?.y ?? null;
    };

    // One collision path for normal WASD and short roll/dodge impulses. This
    // is client presentation only; server-authoritative duel positions stay
    // owned by their existing worker and are not modified by animation code.
    // Only ordinary grounded walking uses this house-specific surface path.
    // Bow/dagger root motion, dodge, jump and the wider world keep their existing mover.
    const townWalkHouse=(x,y,z)=>townLife?.houses.walkHouseAt(x,y,z);
    const townWalkGround=(x,z,y)=>{
      const h=townWalkHouse(x,y,z);
      if(!h||arenaCollision?.ignoresBlockersAt({x,y,z})||naturalZones?.isInside())return null;
      return h.stairGroundAt(x,y,z)??sampleGroundY(x,z,y,.42);
    };
    const moveWorldActor=(actor,dx,dz,mounted=false,townWalking=false)=>{
      if(!actor || !Number.isFinite(dx) || !Number.isFinite(dz)||fs2TravelDispatched||(fs2Drop&&actor===modelRef.current))return false;
      const fromX=actor.position.x,fromZ=actor.position.z,fromY=actor.position.y;
      let townStep=null;
      actor.position.x+=dx;
      actor.position.z+=dz;
      const model=actor;
      const distFromCenter = Math.sqrt(model.position.x * model.position.x + model.position.z * model.position.z);
    if(flatPlatform){
      const safe=clampPlatformPosition(model.position.x,model.position.z);
      model.position.x=safe.x;model.position.z=safe.z;
    }else if(fs2Dungeon){
      const y=fs2Dungeon.groundAt(model.position.x,model.position.z,model.position.y);
      if(y===null||y>model.position.y+1.45||fs2Dungeon.blocked({...model.position,y},mounted?.85:.62)){model.position.x=fromX;model.position.z=fromZ;}
    }else if(fallenSkyPlayWorld){
      // in the Mossburn cave its walls (naturalZones.resolveCollision below) are the bounds
      if(townWalking&&!mounted&&townLife&&!naturalZones?.isInside()&&!arenaCollision?.ignoresBlockersAt(model.position)&&
         (townWalkHouse(fromX,fromY,fromZ)||townWalkHouse(model.position.x,fromY,model.position.z))){
        townStep=sweepTownWalk({x:fromX,y:fromY,z:fromZ},dx,dz,(p,x,z)=>{
          if(!fallenSkyInBounds(x,z,.65))return null;
          const y=townWalkGround(x,z,p.y)??sampleGroundY(x,z,p.y,.42);
          if(!Number.isFinite(y)||y>p.y+.48||isRuntimeFootprintBlocked({x,y,z},.62))return null;
          return {x,y,z};
        });
        model.position.x=townStep.x;model.position.z=townStep.z;
      }else if(!naturalZones?.isInside()&&(!fallenSkyInBounds(model.position.x,model.position.z,.65)||
         sampleGroundY(model.position.x,model.position.z,model.position.y)===null||
         isRuntimeFootprintBlocked(model.position,mounted?.85:.62))){
        model.position.x=fromX;
        model.position.z=fromZ;
      }
    }else if(region==='wolfveil'){
      if(!insideWolfveilClientGround(model.position.x,model.position.z,.65)||
         sampleGroundY(model.position.x,model.position.z)===null){
        model.position.x=fromX;
        model.position.z=fromZ;
      }
    }else if (region!==WOLFVEIL_CAVES_REGION && distFromCenter > arenaRadius) {
      const edgeScale = arenaRadius / distFromCenter;
      model.position.x *= edgeScale;
      model.position.z *= edgeScale;
    }
    // Client presentation collision uses the same tree radii as the
    // forest mesh; this does not pretend to replace server pathfinding.
    if(suigenActive){
      suigenRuntime?.district?.resolveCollision(model.position,
        {x:fromX,z:fromZ},mounted?.85:.62);
    }else{
      // Underground in a natural zone the valley's trunks and walls are overhead, not in the way.
      if(!naturalZones?.isInside()){forestBiome?.resolveCollision(model.position, .62);
      wolfveilVillage?.resolveBuildingCollision(model.position,.62,
        {x:fromX,y:model.position.y,z:fromZ},{player:true});
      importedSpawnTown?.resolveCollision(model.position,{x:fromX,z:fromZ});
      resolveAreaVeils(model.position,{x:fromX,z:fromZ},.62);}
    }
    // Cave cliff/void protection uses the SAME ground raycast as player feet.
    // Seven-foot rim band prevents lateral fall-through without flattening
    // the mountain, falsifying a floor or changing the official cave portals.
    if(region==='wolfveil' && !dedicatedMode && mapReady &&
       !wolfveilVillage?.caveSystem?.isActive?.() && !naturalZones?.isInside() &&
       (model.position.x!==fromX || model.position.z!==fromZ) &&
       shouldRejectCaveGroundStep({
         from:{x:fromX,z:fromZ},
         to:{x:model.position.x,z:model.position.z},
         fromGroundY:caveAwareGroundY(fromX,fromZ,model.position.y),
         toGroundY:caveAwareGroundY(model.position.x,model.position.z,model.position.y),
         variant:suigenActive?'suigen':'classic',actorRadius:mounted?.85:.62,
       })){
      model.position.x=fromX;model.position.z=fromZ;
    }
    (wolfveilVillage?.caveSystem||wolfveilCaveDestination?.caveSystem)?.resolveCollision(model.position,{x:fromX,z:fromZ},mounted?.85:.62);
    naturalZones?.resolveCollision(model.position,{x:fromX,z:fromZ},mounted?.85:.62);
    lunarDungeon?.resolveCollision(model.position,{x:fromX,z:fromZ},mounted?.85:.62);
    astralDungeon?.resolveCollision(model.position,{x:fromX,z:fromZ},mounted?.85:.62);
    lunarGate?.resolveCollision(model.position,{x:fromX,z:fromZ},mounted?.85:.62);
    astralGate?.resolveCollision(model.position,{x:fromX,z:fromZ},mounted?.85:.62);
    // Prevent client player/mount lateral slip through the deck rails.
    // The server has a corresponding signed-map side-rail footprint.
    wolfveilVillage?.resolveBridgeRailCollision(
      model.position,mounted ? .90 : .62,{x:fromX,z:fromZ});
    stationRuntime.resolveCollision(model.position, .62);
    // In the jump's air (player/jumpHover.mjs): ground more than the jump's reach above the ground it took off from, or
    // more than a step above the feet, is a wall, never a landing; the move into it is taken back. The higher jump
    // (owner 2026-11-29) gives height and time in the air, not places the game kept out of reach.
    const jumpReach=playerAnim?.getJumpReach?.();
    if(jumpReach&&(model.position.x!==fromX||model.position.z!==fromZ)){
      const ahead=(naturalZones?.playerGroundY(model.position)??(suigenActive?null:wolfveilVillage?.playerPalaceGroundY(model.position)))
        ??sampleGroundY(model.position.x,model.position.z,model.position.y);
      if(jumpMoveBlocked({aheadGroundY:ahead,takeoffY:jumpReach.takeoffY,feetY:model.position.y})){
        model.position.x=fromX;model.position.z=fromZ;
      }
    }
      if(townStep&&actor.position.x===townStep.x&&actor.position.z===townStep.z)actor.position.y=townStep.y;
      return Math.hypot(actor.position.x-fromX,actor.position.z-fromZ)>0.001;
    };

    // Phantom Blade, the basic dual-dagger combination (combat/phantomBlade, owner spec 2026-11-28). Its displacements
    // walk an unseen probe through the hero's own collision (moveWorldActor: never through a wall, a gate or off the
    // ground) and over the feet's own ground; enemies are not in that collision, so the phantom passes through them.
    // Off in duels: there the server owns both positions (server/game3d/authority.mjs).
    // The hero's true yaw (forward = (sin yaw, cos yaw)). `rotation.y` is not it: the body turns by its quaternion, and
    // past about ±90° the XYZ Euler three.js keeps in step reads (π, π - yaw, π), which put a foe straight ahead behind.
    const facingEuler = new THREE.Euler();
    const heroFacingYaw = (actor) => facingEuler.setFromQuaternion(actor.quaternion, 'YXZ').y;
    const phantomProbe = new THREE.Object3D();
    const phantomGroundAt = (position) => (naturalZones?.playerGroundY(position)
      ?? (suigenActive ? null : wolfveilVillage?.playerPalaceGroundY(position)))
      ?? sampleGroundY(position.x, position.z, position.y);
    const phantomBlade = createPhantomBladeRuntime({
      getModel: () => model,
      getEnemies: () => [...enemies, ...bossEntities],
      // the melee authority's own choice, exactly as a strike from the hero now would make it
      pickTarget: (actor) => pickForwardCombatTargets({ enemies, bosses: bossEntities, origin: actor.position,
        yaw: heroFacingYaw(actor), maxRange: ENEMY_ATTACK_RANGE, lockedEnemyId: lockOnTargetRef.current?.id || null })[0]?.target || null,
      stepTo: (from, to) => {
        phantomProbe.position.set(from.x, from.y, from.z);
        moveWorldActor(phantomProbe, to.x - from.x, to.z - from.z, false);
        return { x: phantomProbe.position.x, z: phantomProbe.position.z,
          y: mapReady ? phantomGroundAt(phantomProbe.position) : from.y };
      },
      getController: () => playerAnim,
      isEnabled: () => !isMountedRef.current && !window.__activeDuel && !dedicatedMode && !playerSwim.isSwimming()
        && !playerGlide.isGliding() && inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon()) === 'dual_blades',
      // another weapon drawn: a switch mid-combo keeps the swing and the count (weapons/weaponSwitchCombo.mjs)
      switchedAway: () => inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon()) !== 'dual_blades',
      // presentation cues for the ink and camera stages; recorded for checks in development builds
      onCue: (cue) => {
        if (!import.meta.env?.DEV) return;
        const log = (window.__gw3dPhantomCues ||= []);
        log.push({ ...cue, t: Math.round(performance.now()) });
        if (log.length > 64) log.splice(0, log.length - 64);
      },
    });
    if (import.meta.env?.DEV) window.__gw3dPhantomBlade = phantomBlade;
    // The bow's spirit manifestation (player/bowManifestationRuntime.mjs, owner 2026-11-28): a basic bow shot on foot is
    // loosed by a Jade spirit of the hero on a new side; the body and its one hitbox stay at the original combo position.
    const bowSpirit = createBowManifestationRuntime({
      getModel: () => model,
      cinematic: bowCinematic,
      spirits: bowSpiritVfx,
      blinkVfx: blinkDodgeVfx,
      ink: sumiInk,
      stepTo: blinkStepTo, // the blink's probe: the hero's own collision and the ground under the feet
      maxStepUp: WOLFVEIL_FLOOR_STEP_UP, maxStepDown: WOLFVEIL_FLOOR_STEP_UP,
      getEnemies: () => [...enemies, ...bossEntities, ...(window.__gw3dRogues || []), ...practiceTargets()],
      getController: () => playerAnim,
      isSpiritAvatarEnabled: () => (practiceAvailable()||fs2DungeonRegion) && bowPracticeRef.current.spiritAvatar,
      isEnabled: () => getActiveWeaponPath() === 'ranged' && !isMountedRef.current && !window.__activeDuel && !dedicatedMode
        && !playerSwim.isSwimming() && !playerGlide.isGliding() && getPlayerHUD().hp > 0,
      // a hop's lift: the jump physics' own hook (the studio's jump and hover branch); without it the hops stay low
      launchHop: (options) => playerAnim?.launchBowHop?.(options) === true,
      // the studio's hop clips on this body (weapon clip pack): a kind with no clip has no timing
      hasClip: (state) => !!playerAnim?.getWeaponComboTiming?.(state),
    });
    window.__fallenSkyBowSpirit = bowSpirit; // QA and playtests: describe()
    const comboRootStep = new THREE.Vector3(); // a pack combo segment's travel this frame (weapons/unrealComboSegments.mjs)

    // Save while playing, on scene handoff, and before navigation. Never save
    // the login camera's origin or a dedicated duel worker's arena position.
    const flushCheckpoint = () => {
      // Test teleports must not replace the character's normal saved location.
      if (flatPlatform || questTestRuntimeActive() || fs2WindFlight) return;
      const actor = modelRef.current;
      if (!actor || entryModeRef.current || dedicatedMode || getPlayerHUD().hp <= 0 ||
          checkpointOwnerRef.current !== getStorageUser() + '::' + getActiveId()) return;
      const point = {
        region, ...(naturalZones?.safeCheckpoint()||{x:actor.position.x, y:actor.position.y, z:actor.position.z}),
        yaw:orbit.current.yaw,
      };
      // Do not stamp a new timestamp every four seconds while standing still.
      // The cloud sync should only upload changed world checkpoints.
      const previous = worldCheckpointStore.read();
      if (previous && previous.region === point.region &&
          Math.hypot(previous.x-point.x, previous.y-point.y, previous.z-point.z)<.02 &&
          Math.abs(previous.yaw-point.yaw)<.015) return;
      worldCheckpointStore.save(point);
    };
    window.addEventListener('pagehide', flushCheckpoint);
    window.addEventListener('game3dCheckpointFlush', flushCheckpoint);
    let nextCheckpointSaveAt = 0;
    // Animation loop
    let frameId;
    let uiFrameCounter = 0;
    let staminaOccludedByEnemy = false;
    const drawWorld = (activeCamera, now) => {
      // A failed WebGPU renderer must not keep drawing while React remounts the
      // same original Wolfveil scene on the existing safe fallback path.
      if (recovering) return;
      const state = renderer.__sceneState;
      const before = state?.gameplayFrames || 0;
      try {
        inkLook.render(scene, activeCamera);
      } catch (error) {
        if (!isRecoverableWebGPUPipelineError(error, renderer)) throw error;
        console.error('[Game3D] Three.js WebGPU pipeline cache invalid while changing worlds', error);
        recoverRenderer('webgpu-pipeline-refcount-invalid');
        return;
      }
      if (state && checkEmptyDraws(now, state.ready && !state.holdRender && !document.hidden &&
          container.clientWidth > 0 && container.clientHeight > 0 && !!modelRef.current,
          (state.gameplayFrames || 0) - before)) recoverRenderer('world-submitted-no-draws');
    };
    // An enemy a strike of the hero's brought to 0 HP: its death and the kill's rewards (XP, gold, titles, quests, the kill
    // flow, the peers' kill). Moved unchanged out of the strike (landStrike) so an execution (combat/execution) lands the
    // very same kill. critical: the strike was critical; killFlowEligible: it may open a kill-flow counter (not an AoE
    // skill); bonusXP: an execution's extra experience, added to the enemy's own.
    const defeatEnemyByPlayer = (closestEnemy, { critical = false, killFlowEligible = true, bonusXP = 0, source = 'weapon' } = {}) => {
      const energyDeathWasAlive = !closestEnemy.dying;
      // one rule for every monster: its level's share of a level, by tier and level gap (killExperience.mjs, owner 2026-12-07)
      const killXP = enemyKillExperience(closestEnemy, playerLevelRef.current, xpForLevel);
      const xpGain = bonusXP > 0 ? killXP + bonusXP : killXP;
      playActionSound('enemy_death');
      // Artemis cinematic enemies are cosmetic until a trusted server
      // confirms identity, completion and rewards. Never progress local
      // character XP, gold, titles, mastery or other quests from them.
      const pendingCinematicHunt = closestEnemy.metadata?.questId === 'q_living_bleeding_moon'
        && closestEnemy.metadata?.rewardAuthority === 'server_pending';
      // a spell kill is not the weapon's kill (no weapon mastery from it)
      if (!pendingCinematicHunt && !closestEnemy.wolfveilZombieCampSpawn && source !== 'magic')
        reportWeaponKill(getActiveWeaponId());
      if (!pendingCinematicHunt && !window.__activeDuel && !closestEnemy.isBoss &&
          killFlowEligible) {
        const opportunity = killFlowCounter.grant({
          killedId: closestEnemy.id, validKill: true,
          critical: !!critical, origin: model.position,
          targets: enemies, chosen: !!getAXEAscensionProfile()?.ascended,
          pvp: false, now: Date.now(),
        });
        if (opportunity) {
          const nextEnemy = enemies.find(target => target.id === opportunity.targetId);
          if(nextEnemy){
            // A kill offers the original timed counter bonus but does
            // NOT change selected target, camera bearing or movement.
            showCombatNotice('COUNTER READY · Select '+(nextEnemy.name||'an enemy')+' and cast');
            window.dispatchEvent(new CustomEvent('axeKillFlowReady',{
              detail:{targetId:nextEnemy.id,expiresAt:opportunity.expiresAt,
                criticalKill:opportunity.criticalKill},
            }));
          }
        }
      }
      // Lethal — start death sequence + broadcast kill to all peers so
      // every player sees this enemy die in real time. 10s respawn is
      // scheduled inside killEnemyLocal.
      closestEnemy.respawnAt = closestEnemy.isQuestSpawn ? null :
        performance.now() + (closestEnemy.wolfveilZombieCampSpawn ? 18000 : 10000);
      closestEnemy.dying = true;
      // Release the exact defeated actor before the next HUD frame.
      // Never auto-select its nearest surviving neighbor.
      if (String(lockOnTargetRef.current?.id) === String(closestEnemy.id)) {
        lockOnTargetRef.current = null;
        pendingAbilityApproach = null;
        clearTarget();
      }
      closestEnemy.deathTimer = 0;
      closestEnemy.hp = 0;
      if (closestEnemy.walkAction) closestEnemy.walkAction.fadeOut(0.15);
      if (closestEnemy.runAction) closestEnemy.runAction.fadeOut(0.15);
      if (closestEnemy.idleAction) closestEnemy.idleAction.fadeOut(0.15);
      // Preserve original model-specific admin death clip for C1.
      const deathClipForEnemy=closestEnemy.wolfveilZombieCampSpawn
        ?(closestEnemy.dyingClip || closestEnemy.deathClip)
        :closestEnemy.wolfveilVisualSpawn ? closestEnemy.deathClip : cachedDeathClip;
      if (deathClipForEnemy && closestEnemy.mixer) {
        const deathAction = closestEnemy.mixer.clipAction(deathClipForEnemy);
        deathAction.setLoop(THREE.LoopOnce);
        deathAction.clampWhenFinished = true;
        deathAction.reset().fadeIn(0.15).play();
        closestEnemy.deathAction = deathAction;
      }
      // Ambient Wolfveil creatures are real rendered/animated encounters,
      // but NOT a server-owned enemy seed yet. Do not let the local
      // browser mint rewards, quest credit, loot or peer kill claims.
      if(!closestEnemy.wolfveilVisualSpawn&&!closestEnemy.dungeonTrainingSpawn&&!closestEnemy.wolfveilZombieCampSpawn)
        broadcastEnemyKill(closestEnemy.id, { tier: closestEnemy.tier || closestEnemy.derived?.tier || 'normal', isBoss: !!closestEnemy.isBoss, enemyLevel: closestEnemy.derived?.level || closestEnemy.level || getPlayerHUD().level || 1, x: closestEnemy.group.position.x, y: closestEnemy.group.position.y, z: closestEnemy.group.position.z });
      if (!pendingCinematicHunt && !closestEnemy.wolfveilVisualSpawn && !closestEnemy.dungeonTrainingSpawn) {
        // Locally animated zombie kills award XP only. They cannot
        // claim unverified network kills, gold, mastery or quest credit.
        if(!closestEnemy.wolfveilZombieCampSpawn){
          if (energyDeathWasAlive && !window.__activeDuel) creditEarnedEnergyKill(closestEnemy, performance.now());
          recordTitleKill(closestEnemy.isBoss ? 'boss' : (closestEnemy.tier === 'elite' || closestEnemy.tier === 'champion' ? 'elite' : 'normal'), 1);
          addGold(closestEnemy.isBoss ? 250 : closestEnemy.tier === 'champion' ? 60 : closestEnemy.tier === 'elite' ? 30 : 15);
        }
        setScore(prev => prev + 100 * xpGain);
      if(!closestEnemy.wolfveilZombieCampSpawn)
        reportEnemyKill(QUESTS, closestEnemy.tier);
      // Presentation-only combat hint. Does not change quest progress.
      window.dispatchEvent(new CustomEvent('echoLocalCombatMoment', {
        detail: { type: 'enemy_killed', tier: closestEnemy.tier || 'normal' },
      }));
      if (!pendingCinematicHunt && !closestEnemy.wolfveilZombieCampSpawn && (closestEnemy.metadata || closestEnemy.dungeonBoss)) {
        window.dispatchEvent(new CustomEvent('axeRuntimeEnemyDefeated', {
          detail: {
            enemyId: closestEnemy.id,
            tier: closestEnemy.tier || 'normal',
            isBoss: !!closestEnemy.isBoss,
            dungeonBoss: !!closestEnemy.dungeonBoss,
            metadata: closestEnemy.metadata ? { ...closestEnemy.metadata } : null,
          },
        }));
      }
      // Award XP, handle level-ups against the custom curve.
      // Each level-up grants stat points (handled inside awardXP).
      const levelBeforeReward = playerLevelRef.current;
      let newXP = playerXPRef.current + xpGain;
      let newLevel = playerLevelRef.current;
      let needed = xpForLevel(newLevel);
      let levelsGained = 0;
      while (newXP >= needed) {
        newXP -= needed;
        newLevel += 1;
        levelsGained += 1;
        needed = xpForLevel(newLevel);
      }
      // awardXP may grant extra rested XP levels. Read the persisted,
      // character-scoped progression after that calculation so the
      // world HUD and next enemy kill do not revert those levels.
      const awardedXP = awardXP({ newLevel, newXP, xpForNext: xpForLevel(newLevel), levelsGained, xpGained: xpGain });
      spawnXPFloat(awardedXP ?? xpGain, closestEnemy);
      const hudProgression = getPlayerHUD();
      playerXPRef.current = hudProgression.xp;
      playerLevelRef.current = hudProgression.level;
      setPlayerXP(hudProgression.xp);
      setPlayerLevel(hudProgression.level);
      if (hudProgression.level > levelBeforeReward) {
        playActionSound('level_up');
        window.dispatchEvent(new CustomEvent('playerLevelUp', { detail: { level: hudProgression.level, from: levelBeforeReward, source: 'enemy' } }));
      }
      } // Ordinary legacy client rewards; never for pending cinematic encounters.
    };

    const animate = (renderNow=performance.now()) => {
      frameId = requestAnimationFrame(animate);
      mixerThrottle.tick();
      const delta = clock.getDelta();
      // The aerial execution owns a temporary visual pose; normal movement,
      // terrain sampling and collision always begin at the safe landing point.
      if(rangedExecutionPose){
        if(model===rangedExecutionPose.model)model.position.copy(rangedExecutionPose.landing);
        rangedExecutionPose=null;
      }
      const renderThisFrame=renderPacer.shouldRender(renderNow);
      // Character selection is a camera/UI state of this SAME Wolfveil scene.
      // Suspend combat, input, rewards and physics; keep scenery, idle animation
      // and real renderer alive. No second canvas or terrain is constructed.
      if (entryModeRef.current) {
        execution.cancel();
        menuCameraHeld=true;
        entryCamera.cancel();
        keys.current={};
        attackPressed.current=false;
        rangedClickAttackPressed.current=false;
        if(!flatPlatform&&!fs2DungeonRegion&&region!==ASTRAL_DUNGEON_REGION)envSystem.update(delta);
        // The creator studio covers the world: keep its last frame instead of updating and redrawing
        // the whole scene behind it every frame (a resize still redraws it: redrawAfterResize).
        if(entryBackdrop.shouldHold(entryPreviewModeRef.current,renderNow))return;
        regionStream?.update(loaderPosition(),
          {paused:entryModeRef.current});
        syncFallenSkyStream(modelRef.current?.position||initialAreaPosition);
        fs2World?.update(delta);
        ownerWind?.update(delta);
        atlasWhirlpool?.update(delta,clock.elapsedTime,modelRef.current?.position);
        atlasSandPit?.update(delta,clock.elapsedTime,modelRef.current?.position);
        fs2Dungeon?.update(delta,modelRef.current?.position);
        areaPortals?.update(delta,modelRef.current?.position||initialAreaPosition,regionStream?.getArea());
        areaMist?.setMist(areaPortals?.mist??0);areaMist?.update(delta);
        wolfveilVillage?.update(delta,envSystem.getState(),modelRef.current?.position,regionStream?.getArea());importedSpawnTown?.update(delta,modelRef.current?.position);
        keepToArea();
        ambientBirds?.update(delta,modelRef.current?.position,envSystem.getState());
        if(!suigenActive)vortexLake?.update(delta,null);
        livingInkWorld?.update(delta,envSystem.getState());
        playerAnim?.updateAnimation?.(delta);
        if(mixer)mixer.update(delta);
        if(model){
          // The loaded world is the backdrop throughout the entry flow. Hide its
          // old actor under Start/Faction and while the creator studio draws the
          // unsaved candidate; show only the selected playable actor in Select.
          model.visible=entryPreviewModeRef.current==='select'&&!avatarSwapPending&&avatarClipsFinal;
          playerAnim?.updateActionState({moving:false,running:false,direction:'forward',aiming:false});
          charLights.update(delta,envSystem.getState,modelRef.current,camera);
          entryCamera.preview(delta,{camera,model,mode:entryPreviewModeRef.current,
            clipAgainstTerrain:pose=>playerCameraSystem.clipAgainstTerrain(pose)});
        }
        if(renderThisFrame)drawWorld(camera,renderNow);
        return;
      }
      if(menuCameraHeld){
        menuCameraHeld=false;
        if(model)model.visible=true;
        if(region==='wolfveil')entryCamera.start();
      }
      // A dead or unloaded actor must release the PvE target on the next frame,
      // independently of the slower HP-overlay projection tick. Never change
      // an active player-vs-player duel lock here.
      if (lockOnTargetRef.current && shouldReleaseWorldTarget(lockOnTargetRef.current,
        [...enemies,...bossEntities,...(window.__gw3dRogues||[]),...practiceTargets()])) {
        lockOnTargetRef.current = null;
        pendingAbilityApproach = null;
        clearTarget();
      }
      momentGestures.preUpdate(); // skill-cast / level-up gesture: give the bones back before the mixers pose them
      // Revert additive gesture poses before the normal Mixers update.
      echoGestureRuntime.preUpdate();
      weaponSummon?.preUpdate();
      impactFeedback.preUpdate(); // restore additive bone recoil before enemy Mixers pose
      const npcsVisible = npcsVisibleRef.current; // '=' toggles all non-boss entities (NPCs/enemies/companion)
      if(!flatPlatform&&!fs2DungeonRegion&&region!==ASTRAL_DUNGEON_REGION)envSystem.update(delta);
      if(worldWeather){
        // Outdoors on the atlas only: in a dungeon or another region the weather stands still and out of sight.
        const outdoors=!flatPlatform&&!fs2DungeonRegion&&region!==ASTRAL_DUNGEON_REGION;
        worldWeather.root.visible=outdoors;
        if(outdoors){
          const hero=modelRef.current?.position||camera.position;
          // the wind as heard at the hero's height: louder high up, gone above the clouds (audio/atlasNatureSounds.mjs)
          atlasHearing=altitudeHearing({y:hero.y,terrainY:fallenSkyRuntime.world.getTerrainHeight(hero.x,hero.z),
            forest:atlasBiomeWeights(hero.x,hero.z).forest});
          const weatherNow=worldWeather.update(delta,envSystem.getState(),{x:hero.x,z:hero.z,hearing:atlasHearing});
          lastWeatherWind=weatherNow?.wind||null;
          for(const alert of weatherNow.alerts)showCombatNotice(alert.text); // warnings: a tornado, a hurricane, an earthquake ...
          fallenSkyRuntime?.world?.floraMotion?.setWeather?.(worldWeather.floraWeather());
        }
      }
      forestBiome?.update(delta, envSystem.getState(), modelRef.current?.position);
      regionStream?.update(loaderPosition(),
          {paused:entryModeRef.current});
        syncFallenSkyStream(modelRef.current?.position||initialAreaPosition);
        fs2World?.update(delta);
        ownerWind?.update(delta);
        atlasWhirlpool?.update(delta,clock.elapsedTime,modelRef.current?.position);
        atlasSandPit?.update(delta,clock.elapsedTime,modelRef.current?.position);
        fs2Dungeon?.update(delta,modelRef.current?.position);
        areaPortals?.update(delta,modelRef.current?.position||initialAreaPosition,regionStream?.getArea());
        passAreaGate();
        areaMist?.setMist(areaPortals?.mist??0);areaMist?.update(delta);
        wolfveilVillage?.update(delta,envSystem.getState(),modelRef.current?.position,regionStream?.getArea());importedSpawnTown?.update(delta,modelRef.current?.position);
        keepToArea();
      ambientBirds?.update(delta,modelRef.current?.position,envSystem.getState());
      naturalZones?.update(delta,{player:modelRef.current,mounted:isMountedRef.current,
        airborne:(playerAnim?.getAirWalkState?.()?.mode||'idle')!=='idle'||['takeoff','airborne'].includes(playerAnim?.getDebugState?.()?.jumpPhase)});
      const dungeonTravel=wolfveilDungeonPortals?.update(delta,modelRef.current?.position);
      if(dungeonTravel)window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:dungeonTravel}));
      wolfveilCaveDestination?.caveSystem?.update(delta,modelRef.current?.position);
      wolfveilCaveDestination?.caveWatch?.update(delta,modelRef.current?.position);
      const vortexTravel=suigenActive?null:vortexLake?.update(delta,modelRef.current?.position);
      if(vortexTravel)
        window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:vortexTravel}));
      if(!suigenActive&&lunarGate?.update(delta,modelRef.current?.position))
        window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:{target:LUNAR_CAVE_REGION}}));
      if(!suigenActive&&astralGate?.update(delta,modelRef.current?.position))
        window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:{target:ASTRAL_DUNGEON_REGION}}));
      if(lunarDungeon?.update(delta,modelRef.current?.position))
        window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:{target:'wolfveil',returnToGate:true}}));
      if(astralDungeon?.update(delta,modelRef.current?.position))
        window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:{target:'wolfveil',returnToGate:'astral'}}));
      const meadowRemoteContacts=Array.from(
        remoteManagerRef.current?.getRemotes?.()?.values?.()||[],
        remote=>remote?.group?.position,
      ).filter(Boolean);
      livingMeadow?.update(delta,envSystem.getState(),modelRef.current?.position,meadowRemoteContacts);
      livingInkWorld?.update(delta,envSystem.getState());
      stationRuntime.update(delta);
      fusionVisualRuntime?.update?.(delta);
      ascensionVisualRuntime?.update?.(delta);
      ascendedGearVisualRuntime?.update?.(delta);
      bossEncounter.update(delta);
      charLights.update(delta, envSystem.getState, modelRef.current, camera);
      playerAnim?.setMounted?.(isMountedRef.current);
      const equippedForAnimation = getActiveEquippedAXEWeapon();
      const equippedFamily = inferAXEMasteryWeaponId(equippedForAnimation);
      swordStanceActive = swordStance.update(performance.now()) && equippedFamily === 'sword' && !isMountedRef.current;
      // A change of the active weapon is a draw: it is summoned into the hand (weapons/playerWeaponSummon.js).
      // Riding keeps a weapon pack weapon (or the daggers) drawn in the hand: the rider pose holds it, one
      // hand on the reins. Other weapons (an item's own GLB) hand over to the mount's weapon presenter.
      const ridingWithPack = !!isMountedRef.current && ['pack', 'daggers'].includes(weaponSummon?.getVisual()?.type);
      weaponSummon?.setSuspended(!!isMountedRef.current && !ridingWithPack);
      // While dead, do not immediately re-materialize the weapon just melted
      // away by the death sequence. On respawn the normal sync resumes.
      if (playerDeathElapsed === null && getPlayerHUD().hp > 0) {
        weaponSummon?.sync(equippedForAnimation, equippedFamily);
      }
      if (ridingWithPack && !weaponSummon.isOut()) weaponSummon.ensureOut();
      weaponInHandNow = !!equippedForAnimation && (!weaponSummon || !weaponSummon.getVisual() || weaponSummon.isOut());
      playerAnim?.setEquipmentContext?.({ weaponType: equippedFamily || 'unarmed', summon: !!weaponSummon,
        equipped: weaponInHandNow, twoHand: swordStanceActive });
      if ((getPlayerHUD().hp <= 0 || playerDeathRequested) &&
          playerDeathElapsed === null && !playerAnim?.getDebugState?.().isDead) {
        if (isMountedRef.current) {
          restoreMountedRider();
          isMountedRef.current = false;
          setIsMounted(false);
          setMounted(false);
          setAXEMountRiding(false);
          playerStateMachine.setMounted(false);
          playerAnim?.setMounted?.(false);
        }
        phantomBlade.cancel('death'); // a phantom falls where it is, never inside an enemy
        blinkDodge.cancel();
        model.visible = true;
        playerAnim?.HandleDeath?.();
        // The body falls and lies on its side (owner 2026-12-06): toward the side away from the nearest enemy,
        // never into a wall or up a steeper slope (death/playerDeathBody.mjs).
        playerDeathBody?.begin({ side: deathFallSide(model) });
        playerDeathElapsed = 0;
        playerDeathRequested = false;
        keys.current = {};
        attackPressed.current = false;
        rangedClickAttackPressed.current = false;
        clickToMove.cancel('death');
        cancelBowCharge();
        // The weapon melts into the player's hand before the body's ash fall.
        weaponSummon?.dismiss?.();
      }
      playerAnim?.updateAnimation?.(delta);
      if (mixer) mixer.update(delta);
      if (playerDeathElapsed !== null) {
        playerDeathElapsed += Math.max(0, delta) * 1000;
        keys.current = {};
        attackPressed.current = false;
        rangedClickAttackPressed.current = false;
      }
      // Montages over locomotion: the legs keep walking / running under a swing or a shot, and the bow is
      // carried low and out while running (player/locomotionUnderlay.js).
      playerAnim?.lateUpdate?.(delta);
      // Dead: the body's own pose, last (after the mixer and the late pose), so it lies where it fell.
      if (playerDeathElapsed !== null) playerDeathBody?.update(delta);
      // After the base pose: the summon gesture, the closed hand and the forming / melting weapon. `drawing`
      // nocks an arrow and pulls the string while the bow is drawn; the arrow in flight stays the clone's
      // bowVisuals arrow (fired with the shot), so the nocked one only disappears at the release.
      weaponSummon?.update(delta, { state: playerAnim?.getWeaponState?.() ?? playerAnim?.getCurrent?.(),
        drawing: playerAnim?.getBowDrawing?.() ?? null, aiming: !!playerAnim?.getIsAiming?.(),
        moving: weaponPlayerMoving && !isMountedRef.current, inCombat: isInCombat(),
        externalRoot: weaponSummon?.getVisual()?.type === 'external' ? model?.getObjectByName?.('AXE_Equipped_Training_Bow') || null : null });
      // The bow's draw sound (2026-12-05): starts when the string is pulled, stops at the release. It only reads the
      // controller's drawing state; the draw, hold and release themselves are unchanged.
      const bowDrawingNow = playerAnim?.getBowDrawing?.() === true;
      if (bowDrawingNow && !bowDrawSound.drawing) bowDrawSound.audio = playActionSound('player_bow_draw', { volume: 0.5 });
      else if (!bowDrawingNow && bowDrawSound.drawing && bowDrawSound.audio) { try { bowDrawSound.audio.pause(); } catch { /* already stopped */ } bowDrawSound.audio = null; }
      bowDrawSound.drawing = bowDrawingNow;
      // The held weapon's enchantment light: internal glow, tight aura and anchored sparks (visual only).
      weaponEnchantVfx?.update(delta, { roots: weaponRuntime?.getRoots() || [], item: equippedForAnimation,
        kind: equippedFamily === 'bow' ? 'bow' : 'blade' });
      weaponCombos?.update();
      cutDirection.sample(model,weaponSummon?.isOut()?weaponRuntime?.getBladeAnchors?.():null,delta,weaponRuntime?.getRoots?.());
      // Claude combo presentation cues; avoid duplicate bow arrows. Existing
      // charged-shot hit resolution and bowVisuals remain authoritative.
      for (const cue of playerAnim?.pollComboEvents?.() || []) {
        phantomBlade.noteCue(cue); // a Phantom Blade cut's hit event opens its continuation window
        // the attack ink: a brush stroke along a sword / dagger's cutting arc, a flick off the bow at the release (a bow
        // spirit's flick is drawn at the spirit as its arrow leaves, not at the unseen body: player/bowManifestationRuntime.mjs)
        const inked = bowSpirit.ownsInk(cue) || sumiInk.onCue(cue, { actor: model, weaponRuntime: weaponSummon?.isOut() ? weaponRuntime : null,
          getComboState: playerAnim?.getComboState });
        // a basic melee click's strike lands on its own swing's contact frame (owner handoff 2026-11-18)
        if (cue.type === 'hit' && BASIC_MELEE_COMBOS.has(cue.kind)) {
          const waiting = pendingMeleeContacts.findIndex((contact) => contact.serial === cue.serial);
          if (waiting >= 0) pendingMeleeContacts.splice(waiting, 1)[0].land(meleeChargeMultiplier(cue.serial));
        }
        // a basic arrow leaves on its shot's release frame (combat/ArcheryChargeRules.mjs), one arrow per release
        const releasedArrow = bowReleaseContactIndex(pendingMeleeContacts, cue);
        if (releasedArrow >= 0) pendingMeleeContacts.splice(releasedArrow, 1)[0].land(1);
        if (/^(sword|dagger)/.test(cue.kind || '') && cue.type === 'sweep' && !inked) {
          // the ribbon follows the summoned blade itself (base -> tip) over its cutting arc (the ink's brush stroke
          // takes its place when it draws)
          weaponTrails.emit({ actor: model, weaponPath: 'melee', hitIndex: cue.index, record: cue.seconds,
            blade: weaponSummon?.isOut() ? weaponRuntime?.getBladeAnchors() : null });
        }
      }
      // A real standalone kick contact is dispatched once after the mixer,
      // even if a fast clip crossed the entire contact frame in a single update.
      if(playerAnim?.pollKickContact?.() && model && getPlayerHUD().hp>0 && !window.__activeDuel && !execution.isActive() && !isMountedRef.current) {
        const chosen=pickForwardCombatTargets({enemies,bosses:bossEntities,origin:model.position,
          yaw:heroFacingYaw(model),maxRange:ENEMY_ATTACK_RANGE,lockedEnemyId:lockOnTargetRef.current?.id??null})[0];
        const t=chosen?.target;
        if(t && t.hp>0 && !t.dying && t.alive!==false){
          const strike=resolveAXEHeroStrike(getPlayerHUD().derived||playerDerivedRef.current,t.derived,{
            skillMultiplier:1,targetHp:t.hp,targetMaxHp:t.maxHp,tier:t.isBoss?'boss':t.derived?.tier,
            distance:chosen.distance,isRangedAttack:false,isSkillStrike:false,
          });
          if(strike?.kind==='hit'){
            if(enemies.includes(t))emitRegularBattleActivity(t);
            const dealt=combatSystem.applyDamage(t,strike.damage,{sourceId:t.id,sound:'enemy_hit',crit:!!strike.critical,lethal:!!strike.lethal});
            if(dealt>0){
              impactFeedback.hit(t,{critical:!!strike.critical,lethal:t.hp<=0,burst:true});
              recordGame3DCombatEvent('dealt',dealt,{target:t.name||'Enemy'});
              reportWeaponHit({weaponId:getActiveWeaponId(),damage:dealt,isCrit:!!strike.critical,isBoss:!!t.isBoss});
              if(t.isBoss&&t.brain)t.brain.recordDamage('local_player',dealt);
              if(t.hp<=0)defeatEnemyByPlayer(t,{critical:!!strike.critical,killFlowEligible:true});
            }
          }else if(strike)spawnDamageFloat(t.id,'MISS',{kind:'miss'});
        }
      }
      // Automatic launcher jumps consume recovery; manual jumps can cut a swing, after any contact
      // has been dispatched. No new attack, damage or stamina event is invented.
      if (playerAnim?.flushCombatJump?.()) playActionSound('player_jump');
      // a swing cut short before its contact (a dodge, a hit, a newer press) lands nothing; a skill's shot always lands,
      // on its release or at most PACK_SKILL_RELEASE_WAIT_MS after its cast (its cooldown is paid)
      for (let i = pendingMeleeContacts.length - 1; i >= 0; i--) {
        const waited = performance.now() - pendingMeleeContacts[i].at;
        if (pendingMeleeContacts[i].skill && waited > PACK_SKILL_RELEASE_WAIT_MS) pendingMeleeContacts.splice(i, 1)[0].land(1);
        else if (waited > 2000) pendingMeleeContacts.splice(i, 1);
      }
      ascensionVisualRuntime?.lateUpdate?.(); // levitation lifts the posed skeleton
      ascendedGearVisualRuntime?.lateUpdate?.(); // animated hand socket placement
      if (dodgeVanish.active) {
        dodgeVanish.timer += delta;
        if (dodgeVanish.timer >= dodgeVanish.duration) {
          if (model && dodgeVanish.hideModel) model.visible = true;
          dodgeVanish.active = false;
          dodgeVanish.hideModel = false;
        }
      }
      blinkDodgeVfx.update(delta); // the blink dodge's afterimage and trail fade
      if (remoteManagerRef.current) remoteManagerRef.current.update(delta);
      remoteCompanionManager.update(delta);
      remoteCompanionManager.updateRiders(remoteManagerRef.current?.getRemotes?.());
      if (voiceRef.current && remoteManagerRef.current) {
        const ids = Array.from(remoteManagerRef.current.getRemotes?.()?.keys() || []);
        voiceRef.current.syncPeers(ids);
        voiceRef.current.updateSpatialGains();
      }

      // Arrived through a gate riding: put the mount under the rider and mount
      // through the ordinary F path below (same checks, same seat pose).
      if (arrivalMount && model) {
        const mount = companionGroupRef.current;
        if (isMountedRef.current) arrivalMount = null;
        else if (mount) {
          mount.position.copy(model.position);
          if (Number.isFinite(arrivalMount.heading)) mount.rotation.y = arrivalMount.heading;
          mountToggleRef.current = true;
          arrivalMount = null;
        } else if ((arrivalMount.seconds -= delta) <= 0) arrivalMount = null;
      }
      // ─── Companion mount toggle (F) — runs once per key press ───
      if (mountToggleRef.current && model) {
        mountToggleRef.current = false;
        const compGroup = companionGroupRef.current;
        if (isMountedRef.current) {
          restoreMountedRider();
          // Dismount: place player next to companion
          if (compGroup) {
            // Use the same swept collision/ground checks as ordinary travel.
            moveWorldActor(model, Math.cos(compGroup.rotation.y) * 1.2,
              -Math.sin(compGroup.rotation.y) * 1.2, false);
            const groundY = sampleGroundY(model.position.x, model.position.z);
            if (groundY !== null) model.position.y = groundY;
            if (!dodgeVanish.active || !dodgeVanish.hideModel) model.visible = true;
          }
          isMountedRef.current = false;
          setIsMounted(false);
          setMounted(false);
          setAXEMountRiding(false);
        } else if (compGroup && getPlayerHUD().hp > 0 && !naturalZones?.isInside() &&
                   playerAnim?.getAirWalkState?.().mode==='idle' &&
                   !['takeoff','airborne'].includes(playerAnim?.getDebugState?.().jumpPhase)) {
          // Only mount if close enough
          const dx = compGroup.position.x - model.position.x;
          const dz = compGroup.position.z - model.position.z;
          if (Math.sqrt(dx * dx + dz * dz) < 3.5) {
            const rideResult = setAXEMountRiding(true);
            if (rideResult.ok) {
              // The owner permits a disappear/reappear mounting transition.
              // Reappear only after the skeletal seat pose has been applied.
              model.position.x = compGroup.position.x;
              model.position.z = compGroup.position.z;
              model.position.y = compGroup.position.y;
              model.quaternion.copy(compGroup.quaternion);
              mountAppearanceSeconds = 0.16;
              model.visible = false;
              isMountedRef.current = true;
              setIsMounted(true);
              setMounted(true);
            } else if (rideResult.reason === 'MOUNT_ABSORBED') {
              showCombatNotice('Your mount is absorbed in Soul Fusion and cannot be ridden');
            }
          }
        }
        playerAnim?.setMounted?.(isMountedRef.current);
        playerStateMachine.setMounted(isMountedRef.current);
      }

      // Movement
      if (model) {
        const mounted = isMountedRef.current;
        const compGroup = companionGroupRef.current;
        const mountTravelFromX = model.position.x;
        const mountTravelFromZ = model.position.z;
        const axeMountSpeed = getActiveAXEMountSpeedMultiplier();
        const speedMult = mounted ? (axeMountSpeed || getEffectiveSpeedMultiplier()) * mountFlight.speedMultiplier() : 1.0;
        // Opening the C Character Hub immediately releases movement input. This
        // prevents a held W/Shift/Ctrl key from continuing to move the character
        // behind a full-screen UI.
        if (window.__axeUiModalOpen || window.__axeServiceModeOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen || window.__axeHudEditMode) {
          keys.current = {};
          attackPressed.current = false;
          rangedClickAttackPressed.current = false;
          cancelBowCharge();
          hideSkillCharge();
          skillStrikeQueue.clear();
          interactPressed.current = false;
          abilityKeyPressed.current = -1;
          chargedKeys.clear();
          castInputMeta.current = null;
          chargedFinisherWindow = null;
          companionAbilityPressed.current = null;
          mountToggleRef.current = false;
          crouchTogglePressed.current = false;
          drag.current.active = false;
          rightDragMoved.current = false;
          playerStateMachine.setIntent({ blockHeld: false, aimHeld: false }); otsAim.current.endHold(performance.now()); otsAim.current.setPadAim(false);
          swordStance.cancel(); rightClickAction = null;
          playerAnim?.setBlocking(false);
          clickToMove.cancel('ui');
          playerAnim?.setAirWalkHeld?.(false);
          playerAnim?.cancelAirWalk?.();
          lastAirKickTapMs=0;
          if (document.pointerLockElement === renderer.domElement)
            document.exitPointerLock?.();
        }
        // Arrow look follows Luna's Game 2 timing before camera-relative WASD.
        applyGame3DGame2ArrowLook(orbit.current, keys.current, delta);
        const yaw = orbit.current.yaw;
        const move = new THREE.Vector3();
        const moveFacing = new THREE.Vector3();
        const combatAxes = getCombatAxes();

        // ─── Tornado: ground wind, suction, capture, lift and levitation ───
        const tGround = mapReady ? (sampleGroundY(model.position.x, model.position.z) ?? model.position.y) : model.position.y;
        const tornadoRes = tornado.update(delta, { player: model, groundY: tGround });
        // Boss tornado-lift-beam pattern — drives the tornado as a scripted boss
        // move. Receives the tornado result the world already computed this frame
        // (single update, no double-advance). While active it can lock movement,
        // tick damage, fire a beam, knock the player out, and run a short fall.
        let bossSpecialLock = false;
        let bossFallActive = false;
        if (model) {
          // Use a stand-in boss origin near the player when no boss entity is
          // spawned, so the scripted tornado-lift-beam pattern still advances
          // (auto-attack + 0 test key) instead of stalling after start().
          const bossForPattern = bossEntities[0] || {
            group: { position: { x: model.position.x + 6, y: model.position.y, z: model.position.z } },
          };
          const tornadoBossResult = bossTornadoLiftBeam.update(delta, {
            boss: bossForPattern,
            player: model,
            groundY: tGround,
            playerAnim,
            tornadoResult: tornadoRes,
          });
          bossSpecialLock = !!tornadoBossResult?.lockMovement;
          bossFallActive = !!tornadoBossResult?.forcedFall;
        }
        // HP threshold combat dialogue (Kali) — fires once per threshold.
        if (bossEncounter.isActive() && bossEntities.length > 0) {
          const b = bossEntities[0];
          if (b && b.maxHp > 0) {
            const hpRatio = b.hp / b.maxHp;
            if (hpRatio <= 0.75 && !bossDialogue.hasShown('boss_75')) {
              bossDialogue.queueLine({ id: 'boss_75', name: 'Kali', text: 'You persist longer than the others.', duration: 3.2, once: true });
            }
            if (hpRatio <= 0.4 && !bossDialogue.hasShown('boss_40')) {
              bossDialogue.queueLine({ id: 'boss_40', name: 'Kali', text: 'Then face the heart of the storm!', duration: 3.4, once: true });
            }
          }
        }
        tornadoView.allowLookUp = tornadoRes.allowLookUp;
        const tornadoActive = tornado.getState().active;
        if (tornadoRes.allowLookUp) {
          // Above the storm the sky is open — sun, stars and the wide view.
          envSystem.setWeather('clear');
        } else if (tornadoView.wasActive && !tornadoActive) {
          envSystem.clearWeatherOverride();
        }
        tornadoView.wasActive = tornadoActive;
        // Existing tornado/boss physics owns height. Animation consumes its
        // airborne state without introducing a second gravity simulation.
        const airNow=playerAnim?.getAirWalkState?.();
        const jumpNow=playerAnim?.getDebugState?.()?.jumpPhase;
        const regularJump=jumpNow==='takeoff'||jumpNow==='airborne';
        playerStateMachine.setAirborneState({
          grounded:!bossFallActive && tornadoRes.liftY<=0 && !fs2WindFlight &&
            (airNow?.mode||'idle')==='idle' && !regularJump,
          verticalVelocity:bossFallActive?-1:tornadoRes.liftY>0?1:
            (airNow?.mode||'idle')!=='idle'?(airNow?.velocityY||-1):
            fs2WindFlight?playerGlide.verticalSpeed():regularJump?1:0,
        });
        // The blink dodge in flight (player/game3dBlinkDodge.mjs): the unseen hero is carried along the line the
        // sweep cleared and reappears at its end. Where the hero is held in place, a blink lands where it started.
        blinkTravelLocked = !!(dedicatedMode || tornadoRes.lockMovement || bossSpecialLock || window.__axeTileInspectionEditing);
        if (mounted) blinkDodge.cancel(); // mounted in the blink's moment: the ride owns the hero from here
        const blinkStep = blinkDodge.update(delta);
        if (blinkStep) {
          model.position.set(blinkStep.x, blinkStep.y, blinkStep.z);
          if (blinkStep.done) model.visible = true;
          // unseen for the whole travel, whatever else shows the body meanwhile (the bow combo's sequence ends on a dodge
          // and its runtime then shows the body it may have hidden)
          else model.visible = false;
        }
        // The bow combo's hop in flight (player/bowManifestationRuntime.mjs): the hero carried along the line their own
        // collision cleared, through the world's own mover. moveWorldActor applies the walls, rails and ground edges
        // every frame, and in the jump's air the reach rule (player/jumpHover.mjs jumpMoveBlocked), so a high hop never
        // lands on a roof, a bridge or a ledge the game keeps out of reach: such a move is taken back. Lifted or already
        // in the air, the jump physics keeps the height; a ground hop follows the ground its sweep found.
        const hopStep = bowSpirit.stepHop(delta);
        if (hopStep) {
          const hopMoved = moveWorldActor(model, hopStep.x - model.position.x, hopStep.z - model.position.z);
          if (hopMoved && !hopStep.lifted) model.position.y = hopStep.y;
        }
        // A retargeted pack's combo segment carries the body along its own travel (a lunge, a roll, an aerial drift:
        // weapons/unrealComboSegments.mjs), turned to the body's facing, through the same mover and its rules.
        const rootStep = playerAnim?.consumeRootMotion?.();
        if (rootStep) {
          comboRootStep.set(rootStep.x, 0, rootStep.z).applyQuaternion(model.quaternion).multiply(model.scale);
          moveWorldActor(model, comboRootStep.x, comboRootStep.z);
        }
        // One camera-yaw movement basis for ALL WASD states. A lock controls
        // facing/skill selection, not a separate W/S axis that fights the camera.
        const { forward, right } = getPlanarBasisFromYaw(yaw);
        if (keys.current['w']) move.add(forward);
        if (keys.current['s']) move.sub(forward);
        if (keys.current['a']) move.sub(right);
        if (keys.current['d']) move.add(right);
        // Click-to-move steers only while no WASD key moves the hero (a key cancels it), through the
        // same vector, so speed, Shift run, animation and collision match WASD.
        if (window.__axeTileInspectionEditing) clickToMove.cancel('tile-editor');
        const clickSteer = clickToMove.steer({ position: model.position, delta, keyMoving: move.lengthSq() > 0 });
        if (clickSteer) move.set(clickSteer.x, 0, clickSteer.z);
        const clickMoveFrom = clickSteer ? { x: model.position.x, z: model.position.z } : null;
        // A short, deliberate melee ability press can approach a selected foe.
        // No movement occurs on kill, lock-on, or selection alone. Existing
        // collision and terrain constraints apply to every pursuit step.
        let skillApproaching=false;
        if(pendingAbilityApproach){
          const request=pendingAbilityApproach;
          const opponent=selectedPvETarget();
          const invalid=!opponent||String(opponent.id)!==String(request.targetId)||
            keys.current['w']||keys.current['a']||keys.current['s']||keys.current['d']||
            clickSteer||window.__activeDuel||mounted||dedicatedMode||
            window.__axeUiModalOpen||window.__axeServiceModeOpen||window.__axeWorldMapOpen||
            window.__axePauseMenuOpen||window.__axeDialogueOpen||
            getPlayerHUD().hp<=0||Date.now()>request.deadline;
          if(invalid){
            if(Date.now()>request.deadline)showCombatNotice('Target approach timed out');
            pendingAbilityApproach=null;
          }else{
            const approach=planSelectedAbility({
              origin:model.position,target:{position:opponent.group.position,volumes:opponent.getBodyVolumes?.(),alive:opponent.alive,
                dying:opponent.dying,defeated:opponent.defeated,visible:opponent.group.visible},
              meleeReach:ENEMY_ATTACK_RANGE-.15,
            });
            if(approach.kind==='fire'){
              // Skill executes ONLY after a collision-safe walk closes distance.
              abilityKeyPressed.current=request.slotIndex;
              castInputMeta.current={...request.inputMeta,slotIndex:request.slotIndex};
              pendingAbilityApproach=null;
            }else if(approach.kind!=='approach'){
              pendingAbilityApproach=null;
              showCombatNotice('Target is no longer in melee ability range');
            }else{
              const dx=opponent.group.position.x-model.position.x;
              const dz=opponent.group.position.z-model.position.z;
              const toward=Math.hypot(dx,dz)||1;move.set(dx/toward,0,dz/toward); // (a body's reach is to its surface, not its centre)
              skillApproaching=true;
            }
          }
        }
        // Gliding (player/playerGlide.mjs): the keys steer (kept for the glide after the glue); the glider carries
        // the hero along its heading at its own speed.
        glideSteer.copy(move);
        const glidingNow = playerGlide.isGliding() && !mounted;
        if (glidingNow) {
          if(playerGlide.isWindLifting()){
            const manual=keys.current['w']||keys.current['a']||keys.current['s']||keys.current['d'];
            if(manual&&glideSteer.lengthSq()>0)move.copy(glideSteer).normalize().multiplyScalar(ATLAS_WIND.steerSpeed);
            else{move.set(0,0,0);glideSteer.set(0,0,0);}
          }else{const v=playerGlide.velocity();move.set(v.x,0,v.z);}
        }
        const isMoving = move.lengthSq() > 0;
        weaponPlayerMoving = isMoving;
        // Deep water has one pace (player/playerSwimState.mjs): no Shift run while swimming.
        const swimmingNow = playerSwim.isSwimming() && !mounted;
        const isRunning = !!keys.current['shift'] && isMoving && !swimmingNow && !glidingNow;
        // A held LEFT click is also a drawn-bow aim state. Walk, strafe,
        // sprint and camera motion remain independent of its charge timer.
        const bowDrawAiming = shouldUseBowAimingLocomotion({
          drawn:heldBow.active, bowEquipped:getActiveWeaponPath()==='ranged',
          mounted, aimHeld:otsAim.current.aiming,
        });
        if(playerAnim?.setAiming && otsAim.current.appliedAim !== bowDrawAiming) {
          otsAim.current.appliedAim=bowDrawAiming;
          playerAnim.setAiming(bowDrawAiming);
        }
        const isAiming = !!playerAnim?.getIsAiming?.();
        const isCrouching = !!playerAnim?.getIsCrouching?.();
        const movementOverridden = !!playerAnim?.isMovementOverridden?.();
        // Shift is the sole run input; preserve its existing run upgrade.
        const airMode=playerAnim?.getAirWalkState?.()?.mode||'idle';
        const airTravel=airMode!=='idle';
        // Owner 2026-11-28 (eight directions, the body facing forward): with a weapon in hand, the bow equipped, in
        // combat, locked on or aiming, the body keeps its facing (the target, or the camera's forward) and never turns
        // toward its travel; the legs walk the travel's direction from that facing (below). Exploration with empty
        // hands still turns the body toward its travel; so do riding, swimming, gliding, air moves and a skill's
        // approach to its target.
        const holdFacing = holdsFacing({ lockedOn: !!combatAxes, aiming: bowDrawAiming || !!otsAim.current.aiming,
          bowEquipped: getActiveWeaponPath()==='ranged', weaponInHand: weaponInHandNow, inCombat: isInCombat(),
          mounted, swimming: swimmingNow, gliding: glidingNow, airTravel, approaching: skillApproaching });
        playerHoldsFacing = holdFacing;
        // Shift swims faster (owner 2026-12-05); the strokes quicken with it (player/fusedLocomotionSync.js)
        const baseMoveSpeed=swimmingNow?(keys.current['shift']&&isMoving?SWIM.sprintSpeed:SWIM.speed):airTravel
          ?WALK_SPEED*1.24 // limited steerable forward glide, never sprint XP
          :isRunning ? RUN_SPEED * getRunMultiplier() : WALK_SPEED;
        const speed = glidingNow ? (playerGlide.isWindLifting()?ATLAS_WIND.steerSpeed:playerGlide.travelSpeed()) : (baseMoveSpeed * (isCrouching ? 0.58 : 1)) *
          speedMult * getWeaponMoveSpeedMult() *
          ((!mounted&&!swimmingNow&&!airTravel) ? Math.max(.05,1+(Number(getPlayerHUD().derived?.movementSpeedPct)||0)/100) : 1) *
          (swordStanceActive ? SWORD_STANCE.moveSpeedMultiplier : 1) *
          (skillApproaching ? 2.2 : 1);
        const canMove = isMoving && airMode!=='dash' && !blinkDodge.isActive() && !bowSpirit.hopping() && !skyFeatures?.riding() &&
          !window.__axeTileInspectionEditing && !dedicatedMode && !movementOverridden &&
          !tornadoRes.lockMovement && !bossSpecialLock;
        if(dedicatedMode)clickToMove.cancel('dedicated');
        if (canMove) {
          move.normalize();
          const fromX=model.position.x,fromZ=model.position.z;
          const townWalking=!mounted&&!swimmingNow&&!glidingNow&&!airTravel&&!glideJumping()&&!playerGlide.isAirborne()&&!skillApproaching&&!phantomBlade.isActive()&&!playerAnim?.getComboState?.();
          moveWorldActor(model,move.x*speed*delta,move.z*speed*delta,mounted,townWalking);
          pushAreaGate(model,fromX,fromZ,move.x*speed*delta,move.z*speed*delta);
          // A mount does not swim: riding stops at deep water unless the mount is flying (Space takes off) or a gate
          // crossing has just started (the area travel owns the rider from here).
          if(mounted && !mountFlight.isAirborne() && !areaTravelStarted){
            const depth=waterDepthAt(model.position.x,model.position.z,model.position.y);
            if(depth>=SWIM.enterDepth && depth>waterDepthAt(fromX,fromZ,model.position.y)+.01){
              model.position.x=fromX; model.position.z=fromZ;
              swimNotice("Your mount can't swim. Take off with Space to cross the water");
            }
          }
          if(mounted){
            tickAXEMountRideActivity(delta,{moving:true,distanceMeters:
              Math.hypot(model.position.x-fromX,model.position.z-fromZ)});
          }
          if (!holdFacing) {
            const angle = Math.atan2(move.x, move.z);
            const targetQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
            // Luna dashboard turn rate (12/s, frame-rate independent).
            model.quaternion.slerp(targetQ, Math.min(1, delta * 12));
          }
        }
        // The jump carries the body the way the keys send it (player/jumpHover.mjs JUMP_TRAVEL; owner 2026-12-05: "If
        // somebody is holding W while they jump, then they should jump towards that direction as well"). The keys' ground
        // velocity goes to the controller every frame: a plain jump leaves with it and steers by it in the air, where the
        // body turns toward the keys as on the ground. Whatever owns the body's travel this frame pauses it.
        {
          const travelOwned = airMode==='dash' || blinkDodge.isActive() || bowSpirit.hopping() || !!window.__axeTileInspectionEditing ||
            dedicatedMode || !!tornadoRes.lockMovement || bossSpecialLock || mounted || glidingNow || swimmingNow || !!skyFeatures?.riding();
          const keyed = isMoving && !travelOwned ? Math.hypot(move.x, move.z) : 0;
          playerAnim?.setJumpTravelWish?.(keyed > 0 ? move.x / keyed * speed : 0, keyed > 0 ? move.z / keyed * speed : 0,
            { paused: travelOwned });
          if (keyed > 0 && !canMove && !holdFacing && playerAnim?.getJumpTravel?.()) {
            const targetQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(move.x, move.z));
            model.quaternion.slerp(targetQ, Math.min(1, delta * 12));
          }
        }
        // The hover (player/jumpHover.mjs): in the air (the jump, or a fall from a ledge) with the right button held. An
        // open glider, the Halo Wings, water, a mount or death own the air instead.
        {
          const air = playerAnim?.getAirState?.();
          const fallingNow = playerGlide.mode() === 'fall';
          playerHover.update({ dt: delta, held: rightButtonHeld, airborne: !!air?.jumping || fallingNow,
            vy: fallingNow ? playerGlide.verticalSpeed() : (air?.vy ?? 0),
            blocked: !!mounted || playerGlide.isGliding() || haloWingsFlying() || playerSwim.isSwimming() || getPlayerHUD().hp <= 0 });
        }
        // Phantom Blade (combat/phantomBlade): the passage carries the unseen phantom through the enemy (the keys do not
        // steer it), and the continuation window materializes a hero who stopped attacking where they stand.
        phantomBlade.update();
        // Sample the wind at the real actor height BEFORE terrain glue.
        // The existing fall/glide solver alone owns the resulting vertical motion.
        const fs2WindAllowed=windWorld&&mapReady&&!mounted&&!bossFallActive&&!bossSpecialLock&&
          !dedicatedMode&&!window.__activeDuel&&!fs2TravelDispatched&&!tornado.getState().active&&
          !haloWingsFlying()&&(ownerWind||!playerGlide.isGliding())&&!blinkDodge.isActive()&&
          !phantomBlade.isActive()&&!bowSpirit.hopping()&&!playerAnim?.getComboState?.()&&getPlayerHUD().hp>0;
        // A spent column (ridden to its top) takes the hero again once they leave it, or once they are back on the ground.
        if(fs2WindSpent&&(!windWorld?.insideWindColumn(model.position,fs2WindSpent)||(!glideJumping()&&!playerGlide.isAirborne())))fs2WindSpent=null;
        const priorWindId=playerGlide.getUpdraftId();
        // With the glider open the whole column lifts (centre or rim, any height: vortex/windGlider.mjs selectAtlasWind).
        const fs2Wind=fs2WindAllowed?windWorld.getWindUpdraft(model.position,priorWindId,fs2WindSpent,glideJumping()||playerGlide.isAirborne(),{gliding:playerGlide.isGliding()}):null;
        if(ownerWind&&fs2Wind&&!priorWindId){clickToMove.cancel('wind-lift');glideSteer.set(0,0,0);}
        if(fs2Wind&&playerSwim.isSwimming()){playerSwim.reset();playerAnim?.setSwimming?.(false);}
        // Glue player feet to terrain, then let the manual controller add jump/roll offsets.
        // Skip during the boss pattern's forced fall — the controller owns Y until landing.
        if (mapReady && !bossFallActive) {
          // Player's feet follow Luna's supported entrance, indoor stairs,
          // upper gallery and roof terrace. Never sample the roof from above
          // or snap an upstairs player down to Wolfveil's hillside.
          const palaceY=suigenActive?null:wolfveilVillage?.playerPalaceGroundY(model.position);
          const walkingHouseFloor=!mounted&&!glideJumping()&&!playerGlide.isAirborne()&&!haloWingsFlying()&&!playerSwim.isSwimming()&&!blinkDodge.isActive()&&!phantomBlade.isActive()&&!bowSpirit.hopping()&&!playerAnim?.getComboState?.()
            ?townWalkGround(model.position.x,model.position.z,model.position.y):null;
          const gy=(naturalZones?.playerGroundY(model.position)??palaceY)??walkingHouseFloor??sampleGroundY(model.position.x,model.position.z,model.position.y);
          if (gy !== null) model.position.y = gy;
          if(playerAnim)playerAnim.updateMotion(model,delta,gy??model.position.y,(dx,dz)=>{
            if(!dedicatedMode && !tornadoRes.lockMovement && !bossSpecialLock && !window.__axeTileInspectionEditing)
              moveWorldActor(model,dx,dz,mounted);
            return (naturalZones?.playerGroundY(model.position)??(suigenActive?null:wolfveilVillage?.playerPalaceGroundY(model.position)))
              ?? sampleGroundY(model.position.x,model.position.z,model.position.y) ?? model.position.y;
          },footY=>sampleAirWalkCeilingY(model,footY));
        } else if (playerAnim && !bossFallActive) {
          playerAnim.updateMotion(model,delta,model.position.y-(playerAnim.getJumpOffset?.()||0),(dx,dz)=>{
            if(!dedicatedMode && !tornadoRes.lockMovement && !bossSpecialLock && !window.__axeTileInspectionEditing)
              moveWorldActor(model,dx,dz,mounted);
            return (naturalZones?.playerGroundY(model.position)??(suigenActive?null:wolfveilVillage?.playerPalaceGroundY(model.position)))
              ?? sampleGroundY(model.position.x,model.position.z,model.position.y) ?? model.position.y;
          },footY=>sampleAirWalkCeilingY(model,footY));
        }
        // Gliding and falling (player/playerGlide.mjs): the glue above put the feet on the ground; a hero who ran or
        // jumped off a ledge falls, and one under an open glider sinks along its heading until it touches down (on
        // deep water the swim below takes over). The ground code is unchanged.
        const feetGroundY = model.position.y - (playerAnim?.getJumpOffset?.() || 0);
        {
          const air = playerGlide.update({
            dt: delta, x: model.position.x, z: model.position.z, groundY: feetGroundY, heroY: model.position.y,
            surfaceY: waterSurface.surfaceAt(model.position.x, model.position.z, model.position.y),
            steer: glideSteer, dive: !!keys.current['shift'], jumping: glideJumping(), groundAt: glideGroundAt, hover: playerHover, updraft:fs2Wind,
            allowed: !mounted && !bossFallActive && !dedicatedMode && getPlayerHUD().hp > 0 &&
              !playerSwim.isSwimming() && !haloWingsFlying() && !tornadoRes.lockMovement,
          });
          if (air.changed) playerAnim?.setGliding?.(air.mode);
          fs2WindFlight=!!((fs2Wind||fs2WindFlight)&&air.mode!=='ground');
          if(fs2Wind&&fs2WindFlight&&!playerGlide.getUpdraftId())fs2WindSpent=fs2Wind.id;
          else if(ownerWind&&priorWindId&&!playerGlide.getUpdraftId())fs2WindSpent=priorWindId;
          if (air.y !== null) model.position.y = air.y;
          if (air.x !== null) { model.position.x = air.x; model.position.z = air.z; } // a move into a wall, taken back
          window.__localGliding = air.mode === 'glide';
        }
        // Out of the Whirlpool Grotto into the sea: the swim starts under the water as a dive (playerSwimState
        // startUnder), so the player swims up with Jump or floats up, then swims to the beach and walks out.
        if(fs2StartUnder){
          if(playerSwim.startUnder({surfaceY:waterSurface.surfaceAt(model.position.x,model.position.z,model.position.y),
            bedY:feetGroundY,depth:fs2StartUnder.depth})){
            playerAnim?.setSwimming?.(true);
            showCombatNotice('Back in the sea: hold Jump to swim up, then swim to the beach');
          }
          fs2StartUnder=null;
        }
        // Deep water (player/playerSwimState.mjs): the glue above put the feet on the bed; water up to the neck
        // floats the hero with the neck at the surface and the controller swims. The ground code is unchanged.
        {
          const waterTopY = waterSurface.surfaceAt(model.position.x, model.position.z, model.position.y);
          const inAir = glideJumping() || playerGlide.isAirborne() || haloWingsFlying();
          const swim = playerSwim.update({
            dt: delta,
            surfaceY: waterTopY,
            bedY: feetGroundY,
            currentY: model.position.y,
            allowed: !mounted && !bossFallActive && !dedicatedMode && !fs2WindFlight && getPlayerHUD().hp > 0,
            dive: swimDownHeld ? -1 : keys.current[' '] ? 1 : 0,
            // in the air (a jump or air combo, the hover, the glider, the wings): into the water only with the feet under it
            airborne: glideJumping() || playerGlide.isAirborne() || haloWingsFlying(),
          });
          if (swim.entered || swim.left) playerAnim?.setSwimming?.(swim.swimming);
          if (swim.rootY !== null) model.position.y = swim.rootY;
          window.__localSwimming = swim.swimming;
          {
            const prev = waterSoundDirector.__last || model.position, moved = Math.hypot(model.position.x - prev.x, model.position.z - prev.z);
            waterSoundDirector.__last = { x: model.position.x, z: model.position.z };
            const moving = delta > 0 && moved / delta > 0.6;
            waterSoundDirector.update({ dt: delta, x: model.position.x, z: model.position.z, footY: model.position.y,
              surfaceY: Number.isFinite(waterTopY) ? waterTopY : null, swimming: swim.swimming, underwater: swim.underwater,
              entered: swim.entered, left: swim.left, airborne: inAir, moving, running: moving && !!keys.current['shift'] });
          }
        }
        // The world physics remains the single source of truth for grounded
        // status; no new rigid body or secondary jump/gravity loop is created.
        const traversalAfterMotion=playerAnim?.getAirWalkState?.();
        // The existing back-mounted wing renderer uses this visual-only
        // flight mode to spread and steady its feathers while actually flying.
        // It is NOT a second physics state, save slot or stamina ledger.
        window.__gw3dAirFlightMode=traversalAfterMotion?.mode||'idle';
        const jumpAfterMotion=playerAnim?.getDebugState?.()?.jumpPhase;
        if(!bossFallActive && tornadoRes.liftY<=0){
          const inFlight=fs2WindFlight||(traversalAfterMotion?.mode||'idle')!=='idle' ||
            jumpAfterMotion==='takeoff'||jumpAfterMotion==='airborne';
          const justLanded=wasAirborneLastFrame && !inFlight;
          wasAirborneLastFrame=inFlight;
          playerStateMachine.setAirborneState({
            grounded:!inFlight,
            verticalVelocity:(traversalAfterMotion?.mode||'idle')!=='idle'
              ?(traversalAfterMotion?.velocityY||-1):fs2WindFlight?playerGlide.verticalSpeed():inFlight?1:0,
            justLanded,
          });
        }else{
          wasAirborneLastFrame=false;
        }
        // Tornado lift is applied after the feet-to-ground pass so the funnel
        // can actually carry the player up out of the storm.
        if (tornadoRes.liftY > 0 && !bossFallActive) model.position.y += tornadoRes.liftY;
        const beforeRoguePush={x:model.position.x,z:model.position.z};
        // Rogue-AI body collision — push player out so they can't walk through hostile player-AIs
        { const _R = window.__gw3dRogues; if (_R) for (let i=0;i<_R.length;i++){ const r=_R[i]; if(!r.alive||r.dying||!r.group?.visible) continue; const dxR=model.position.x-r.group.position.x, dzR=model.position.z-r.group.position.z, dR=Math.sqrt(dxR*dxR+dzR*dzR); if(dR>0&&dR<0.9){ const p=(0.9-dR)/dR; model.position.x+=dxR*p; model.position.z+=dzR*p; } } }
        // A collision impulse must not push a player out of the rendered
        // terrain even if normal WASD movement was previously accepted.
        if(region==='wolfveil' &&
          (!insideWolfveilClientGround(model.position.x,model.position.z,.65) ||
           (!dedicatedMode && mapReady &&
            !wolfveilVillage?.caveSystem?.isActive?.() && !naturalZones?.isInside() &&
            shouldRejectCaveGroundStep({
             from:beforeRoguePush,
             to:{x:model.position.x,z:model.position.z},
             fromGroundY:caveAwareGroundY(beforeRoguePush.x,beforeRoguePush.z,model.position.y),
             toGroundY:caveAwareGroundY(model.position.x,model.position.z,model.position.y),
             variant:suigenActive?'suigen':'classic',
             actorRadius:mounted?.85:.62,
           })))){
          model.position.x=beforeRoguePush.x;
          model.position.z=beforeRoguePush.z;
        }
        // After movement and collision: arrival, or a step that made no headway (blocked).
        if (clickMoveFrom) clickToMove.noteStep({ from: clickMoveFrom, to: model.position, expectedMeters: canMove ? speed * delta : 0 });
        clickMoveMarker.update(delta);

        // ─── Mount handling: companion follows player while mounted ───
        if (companionMixerRef.current) companionMixerRef.current.update(delta);
        if (mounted && compGroup) {
          // Keep the gameplay root on the ground (or at the flight altitude above it). The pose pass places the
          // pelvis on the mount and solves the legs/arms after all animation.
          compGroup.position.x = model.position.x;
          compGroup.position.z = model.position.z;
          // Actual travel selects run at every speed; holding W into a wall
          // leaves the animal idle. Walk stays available as a separate clip.
          const mountMoved = Math.hypot(model.position.x - mountTravelFromX,
            model.position.z - mountTravelFromZ) > 0.0001;
          const flight = mountFlight.update(delta, { mounted: true, moving: mountMoved });
          window.__localMountFlying = flight.airborne; // the companion packet tells other players
          // The visual animal's forward axis is compensated only within
          // its child frame. The world root still tracks player movement.
          // Time-based smoothing removes frame-rate-dependent turn jitter.
          // Airborne, the mount noses down while travelling.
          const mountTurn=isFactionThreeMount(companionDefRef.current)
            ? 1-Math.exp(-16*Math.min(Math.max(delta,0),.1)) : ROT_SMOOTH;
          mountTargetQuat.copy(model.quaternion);
          if (flight.flying) mountTargetQuat.multiply(mountPitchQuat.setFromAxisAngle(MOUNT_PITCH_AXIS, flight.pitch));
          compGroup.quaternion.slerp(mountTargetQuat, mountTurn);
          if (mapReady) {
            const gy = sampleGroundY(compGroup.position.x, compGroup.position.z);
            if (gy !== null) {
              // Over water the flight height counts from the water line (the river is ~2 m deep, the Vortex Lake 4-5
              // m): the depth is added as the mount climbs, so it still stands on the bed in the shallows.
              const waterY = flight.altitude > 0 ? waterSurface.surfaceAt(compGroup.position.x, compGroup.position.z, gy + flight.altitude) : null;
              const waterLift = waterY !== null && waterY > gy
                ? (waterY - gy) * Math.min(1, flight.altitude / MOUNT_FLIGHT.cruiseAltitude) : 0;
              compGroup.position.y = gy + waterLift + flight.altitude;
              model.position.y = gy + waterLift + flight.altitude;
            }
          }
          playCompanionAnimation(flight.airborne ? 'fly' : mountMoved ? 'run' : 'idle');
        } else {
          if (mountFlight.isFlying()) mountFlight.land(true); // dismounted: no flight state lingers
          window.__localMountFlying = false;
          // Not mounted — steering-based companion AI prevents snap/micro-jitter near the player.
          if ((!dodgeVanish.active || !dodgeVanish.hideModel) && !phantomBlade.hidesModel() && !bowSpirit.hidesModel()) model.visible = true;
          companionSystem.update(delta, { ownerMoving: isMoving, ownerRunning: isRunning, ownerYaw: orbit.current.yaw });
        }

        companionSecondaryRig?.update(delta, { flying: mounted && mountFlight.isAirborne() }); // mount-owned tail/wing motion, after locomotion
        if (compGroup) compGroup.visible = mounted || npcsVisible;
        // ─── Companion proximity prompt ───
        if (compGroup && !mounted) {
          const dx = compGroup.position.x - model.position.x;
          const dz = compGroup.position.z - model.position.z;
          const isNear = Math.sqrt(dx * dx + dz * dz) < 3.5;
          if (isNear !== nearbyCompanionRef.current) {
            nearbyCompanionRef.current = isNear;
            setNearbyCompanion(isNear);
          }
        } else if (nearbyCompanionRef.current) {
          nearbyCompanionRef.current = false;
          setNearbyCompanion(false);
        }

        // Keep the active bow's centre reticle and player facing aligned to
        // mouse-controlled camera direction, even when RMB is not held.
        otsAim.current.bowEquipped=getActiveWeaponPath()==='ranged'&&!isMountedRef.current;
        // One facing a frame. The bow's (or a held aim's) camera facing first: an archer never turns to the lock-on
        // target, because the reticle decides where the arrow goes. Otherwise the lock-on turns the body to its target.
        const aimFaced = !practiceLocked() && applyOTSAimFacing(model, orbit.current.yaw, otsAim.current, delta);
        if (!aimFaced) updateLockOnRotation(delta);
        // Keeping its facing, not locked on and without the bow's camera facing: the body faces the camera's forward.
        // It waits while a dodge, Phantom Blade's passage or a move that holds the body owns the facing.
        if (holdFacing && !combatAxes && !aimFaced && !blinkDodge.isActive() && !phantomBlade.isActive() &&
            !playerAnim?.isMovementOverridden?.()) {
          faceYaw(model, cameraForwardYaw(orbit.current.yaw), delta);
        }

        // While the body keeps its facing: the travel's angle from where it faces now (0 ahead, + to its left) and the
        // nearest of the four directions. The player controller plays that gait (S walks backward, A and D strafe) and
        // blends the next one round by the angle, so W+A walks a true diagonal.
        let moveAngle = null, animationDirection = 'forward';
        if (isMoving && holdFacing) {
          moveAngle = travelAngle(move, model.getWorldDirection(moveFacing));
          animationDirection = strafeDirection.next(moveAngle);
        } else strafeDirection.reset();
        // Core player state machine drives locomotion/combat intent, while legacy animation clips remain preserved.
        playerStateMachine.setIntent({
          moveAmount: isMoving ? 1 : 0,
          runHeld: isRunning,
          sprintHeld: false,
          aimHeld: isAiming,
          direction: animationDirection,
          moveAngle,
          strafe: holdFacing,
        });
        playerStateMachine.update(delta);
        if (coreAnimationController) {
          coreAnimationController.update(playerStateMachine.getSnapshot(), playerStateMachine.intent, delta);
        } else if (playerAnim) {
          playerAnim.updateActionState({ moving: isMoving, running: isRunning, direction: animationDirection, moveAngle, aiming: isAiming, strafe: holdFacing });
        }
        if (canMove && !mounted) syncFusedLocomotion(playerAnim, model, speed);

        // Walk/run SFX loop — start/stop based on movement
        // (in water the splashing steps and strokes play instead: audio/waterSounds.mjs)
        if (isMoving && !waterSoundDirector.wading && !playerSwim.isSwimming()) {
          startLoopSound('player_walk', { volume: isRunning ? 0.6 : 0.4 });
        } else {
          stopLoopSound('player_walk');
        }

        // Dedicated world-space pose is derived ONLY from signed-worker X/Z
        // plus the server-read origin fixed at handoff. Freeze on disconnect
        // rather than continuing local movement or accepting client teleports.
        if(dedicatedMode && dedicatedPose?.matchId===dedicatedMode.matchId &&
           dedicatedPose.worldOrigin &&
           Number.isFinite(dedicatedPose.worldOrigin.x) &&
           Number.isFinite(dedicatedPose.worldOrigin.z)){
          const pose=dedicatedPose;
          const origin=pose.worldOrigin;
          const place=(group,actor,remote=false)=>{
            if(!group || !Number.isFinite(actor?.x) || !Number.isFinite(actor?.z))return;
            const x=origin.x+actor.x,z=origin.z+actor.z;
            const distance=Math.hypot(group.position.x-x,group.position.z-z);
            const blend=distance>2?1:1-Math.exp(-25*Math.min(delta,0.1));
            group.position.x+=(x-group.position.x)*blend;
            group.position.z+=(z-group.position.z)*blend;
            // When the worker has the same static terrain contract, its
            // height is authoritative. Live house GLB floors/bridges are
            // excluded from that contract until a future map manifest.
            const gy=pose.mapId==='wolfveil-v1'&&Number.isFinite(actor.y)
              ?actor.y:sampleGroundY(group.position.x,group.position.z);
            if(gy!==null)group.position.y=gy;
            if(Number.isFinite(actor.facing))group.rotation.y=actor.facing;
            if(remote){
              const other=remoteManagerRef.current?.getRemotes?.().get(actor.id);
              if(other){
                other.targetPos.set(x,group.position.y,z);
                if(Number.isFinite(actor.facing))other.targetYaw=actor.facing;
              }
            }
          };
          const mine=pose.players.find(p=>p.id===pose.playerId);
          if(mine)place(model,mine);
          for(const p of pose.players)if(p.id!==pose.playerId){
            const remote=remoteManagerRef.current?.getRemotes?.().get(p.id);
            if(remote)place(remote.group,p,true);
          }
        }
        // Actual native vortex travel, after the existing controller has resolved
        // locomotion/swimming/flight. No teleport while flying or in a signed duel.
        if(!fs2TravelDispatched&&getPlayerHUD().hp>0&&!dedicatedMode&&!window.__activeDuel){
          const actor=model.position;
          if(fs2World||atlasWhirlpool||atlasSandPit){
            const airMode=playerAnim?.getAirWalkState?.()?.mode||'idle';
            const pull={
              groundAt:(x,z)=>fs2World?.getTerrainHeight(x,z),
              waterAt:(x,z)=>waterSurface.surfaceAt(x,z,actor.y),
              blocked:mounted||airMode!=='idle'||fs2WindFlight||playerGlide.isAirborne()||['takeoff','airborne'].includes(playerAnim?.getDebugState?.()?.jumpPhase),
            };
            // the atlas: its whirlpool takes the player to the same grotto, by the same travel rules
            const step=fs2World?stepFS2Vortex(actor,delta,pull)
              :(atlasWhirlpool&&stepAtlasWhirlpool(actor,delta,pull))||atlasSandPit?.step(actor,delta,{blocked:pull.blocked})||null;
            if(step?.captured){
              fs2TravelDispatched=true;clickToMove.cancel('vortex');keys.current={};attackPressed.current=false;rangedClickAttackPressed.current=false;
              window.dispatchEvent(new CustomEvent('game3dPortalTravel',{detail:{target:step.target,source:'fallen-sky-2-capture'}}));
            }else if(step){
              moveWorldActor(model,step.dx,step.dz,false);
              const ground=sampleGroundY(actor.x,actor.z,actor.y);
              if(Number.isFinite(ground)&&!playerSwim.isSwimming())actor.y=ground;
            }
          }else if(fs2Dungeon){
            if(fs2Drop){
              const bed=fs2Dungeon.groundAt(actor.x,actor.z,fs2Drop.y)??0;
              const stop=region===FS2_WATER?Math.max(bed,fs2Dungeon.waterLevel):bed;
              const dt=Math.min(.1,Math.max(0,delta));
              fs2Drop.vy-=13.5*dt;fs2Drop.y+=fs2Drop.vy*dt;
              actor.y=Math.max(stop,fs2Drop.y);
              if(fs2Drop.y<=stop)fs2Drop=null;
            }else{
              // Both dungeons leave by their sunlit exits at the top of their staircases (the new grotto
              // has no submerged doorway: its exit puts the player in the sea, see fs2ReturnLanding).
              if(performance.now()>=fs2UseHintAt){
                fs2UseHintAt=performance.now()+700;
                const use=dungeonBoss?.useLabel?.(actor)||fs2Dungeon.nearestUse(actor)||
                  (dungeonEntrance?.near(actor)?dungeonEntrance.label:null)||
                  (fs2Dungeon.nearExit?.(actor)?(fs2Dungeon.exit?.label||'Leave the dungeon'):null);
                const zone=fs2Dungeon.zoneName?.(actor.x,actor.z,actor.y)??null;
                if(use&&use!==fs2UseHint)showCombatNotice(use==='lever'?'Press E to pull the counterweight lever':
                  use==='chest'?'Press E to open the chest':use==='lore'?'Press E to read the stele':'Press E — '+use);
                else if(zone&&zone!==fs2ZoneShown&&fs2ZoneShown!==null)showCombatNotice(zone);
                fs2UseHint=use;if(zone)fs2ZoneShown=zone;
              }
              // the dungeon's own exit, or back into the light where the player came in (dungeonEntrance)
              if(fs2Dungeon.canExit(actor)||dungeonEntrance?.canExit(actor))leaveDungeon();
            }
          }
        }
        // The sky lands' features (skylands/skylandFeatures.mjs): on a coaster the run owns the hero (after everything
        // else that moved it this frame), W/S push and brake, A/D lean, and the camera swings round behind the run.
        // the towns' people, the cutaway of the house the player is in, and the builders' progress
        townLife?.update(delta,model.position);
        if(skyFeatures){
          const ride=skyFeatures.update(delta,{position:model.position,input:{forward:!!keys.current['w'],back:!!keys.current['s'],left:!!keys.current['a'],right:!!keys.current['d']}});
          if(ride?.riding){
            model.position.copy(ride.position);model.quaternion.copy(ride.quaternion);
            playerAnim?.resetAirWalkMotion?.();clickToMove.cancel('coaster');
            skyRideHeading=ride.heading;
            // the camera's yaw toward the run's heading (orbit yaw = heading - PI: player/Game3DGame2Camera.mjs)
            let d=(ride.heading-Math.PI)-orbit.current.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));
            orbit.current.yaw+=d*Math.min(1,delta*2.2);
          }else if(ride?.exited)applySkyRideExit(ride);
        }
        // the sky lands' bosses in their arenas: Dread Captain, Ice Golem, Sand Basilisk, Aetherion
        if(ownerWind&&!skyBossesTried&&!dedicatedMode){
          skyBossesTried=true;
          try{skyBosses=createSkylandBosses({THREE,scene,enemies,getLand:id=>ownerWind.getSkyland(id),enemyStatsFor:getAXEEnemyStats,
            createCanvas:()=>document.createElement('canvas'),getPlayer:dungeonBossPlayer,applyPlayerDamage:dungeonBossHitsPlayer,
            isBlocked:(p,r)=>isRuntimeFootprintBlocked(p,r),notify:text=>{if(text)showCombatNotice(text);},
            onCountChange:()=>setEnemyCount(enemies.filter(en=>en.alive&&!en.dying).length)});
            if(skyBosses&&import.meta.env?.DEV)window.__gw3dSkyBosses=skyBosses;}
          catch(error){console.warn('Sky land bosses unavailable:',error);skyBosses=null;}
        }
        skyBosses?.update(delta,model.position);
        // Position projection is published just after the camera updates below.
        window.__localPlayerPos = { x: model.position.x, y: model.position.y, z: model.position.z };
        // Activate the shrine when the actor walks within its safe landing.
        // Unlocks persist per character but never change the chosen home.
        if (region === 'wolfveil' && playerDeathElapsed === null && getPlayerHUD().hp > 0 &&
            performance.now() >= nextRespawnCheckpointProbeAt) {
          nextRespawnCheckpointProbeAt = performance.now() + 1200;
          for (const point of MAP_SPAWN_POINTS) {
            if (point.default || Math.hypot(model.position.x - point.x, model.position.z - point.z) > 3) continue;
            const ground = sampleGroundY(point.x, point.z);
            if (Number.isFinite(ground) && Math.abs(model.position.y - ground) <= 1.8 &&
                !isRuntimeFootprintBlocked({ x:point.x, y:ground, z:point.z }, .62)) {
              if (activateCheckpointId(point.id)) showCombatNotice('Checkpoint activated: ' + point.label);
            }
          }
        }
        if (performance.now() >= nextCheckpointSaveAt) {
          nextCheckpointSaveAt = performance.now() + 4000;
          flushCheckpoint();
        }

        // Camera-relative WASD is identical for local and duel worker intent.
        // Duel actors still move only when the signed worker accepts the input.
        const duelAxes=game3dMoveAxes(keys.current);
        const duelBasis=getPlanarBasisFromYaw(orbit.current.yaw);
        // Read real local equipment; spiritual stores are sampled only four times per second.
        if(performance.now()-remoteSpiritualAt>=250||!remoteSpiritual){
          const h=getHaloState(),w=getWingsState(),a=getAXEAscensionProfile(),preview=getAscensionAuraPreview();
          remoteSpiritual={halo:h.level,haloHidden:h.hidden&&!h.previewActive,wing:w.equippedWing?.level??null,prism:w.authoredPrismIndex,ascended:a.ascended,nature:a.nature,auraActive:a.ascended||preview!==null,auraNature:preview??a.nature,cloak:a.cloakVisible,hover:a.hoverHeight};remoteSpiritualAt=performance.now();
        }
        // Broadcast to multiplayer presence system (used by MultiplayerSystem).
        window.dispatchEvent(new CustomEvent('multiplayerLocalUpdate', {
          detail: {
            x: model.position.x,
            y: model.position.y,
            z: model.position.z,
            yaw: orbit.current.yaw,
            // Only directional input, never browser position, drives the
            // dedicated duel worker's separate authoritative arena.
            combatFacing: quaternionHeading(model.quaternion),
            visual:{...remoteSpiritual,weapon:((weaponSummon?.isOut()&&weaponInHandNow)||(isMountedRef.current&&mountedAttackSeconds>0&&!!lastMountedWeaponObject))?remoteWeaponId(weaponSummon?.getVisual(),equippedFamily):null,enchant:enchantPercentCache?.get(equippedForAnimation)||0,rarity:equippedForAnimation?.rarity,drawing:playerAnim?.getBowDrawing?.()===true,aiming:playerAnim?.getIsAiming?.()===true},
            duelMoveX: duelAxes.sideways*duelBasis.right.x +
              duelAxes.forward*duelBasis.forward.x,
            duelMoveZ: duelAxes.sideways*duelBasis.right.z +
              duelAxes.forward*duelBasis.forward.z,
            anim: mounted ? companionCurrentAnimRef.current
              : playerAnim?.getCurrent?.() || (isMoving ? (isRunning ? 'run' : 'walk') : 'idle'),
            ...(!mounted&&!blinkDodge.isSignalling()?playerAnim?.getNetworkActionTiming?.():null),
            // a blink dodge is named for a few packets instead, so other players see it (RemotePlayersManager)
            ...(blinkDodge.isSignalling() ? { anim: BLINK_DODGE_ANIM } : null),
          },
        }));

        // The basic bow sequence (player/bowCinematicCamera.mjs): its window, a dodge from it (the dodge counter) and
        // what interrupts it, then the camera's pullback it drives, read by the camera system just below.
        bowCinematic.update(performance.now(),{attackHeldSince:heldBow.active?heldBow.startedAt:null,
          dodgeSerial:playerDodgeSequence,physical:model.position,
          interrupted:getActiveWeaponPath()!=='ranged'||!!isMountedRef.current||getPlayerHUD().hp<=0||
            playerSwim.isSwimming()||playerGlide.isGliding()});
        bowSpirit.update(performance.now(), delta); // the spirits, the body's vanish and return, the finisher's volley
        // Smooth camera system: damped lock-on yaw, combat distance, and sprint pullback without per-frame object spam.
        playerCameraSystem.update(delta, playerStateMachine.intent);
        underwaterView.update(camera.position.y, waterSurface.surfaceAt(camera.position.x, camera.position.z, camera.position.y));
        companionCameraFade?.update({camera,player:model,mounted,delta});
        // The real in-scene avatar is the HUD stamina anchor. Store normalized
        // screen percentages alongside existing minimap position + running
        // state. This affects no movement, camera control, worker authority,
        // skills or weapon roles.
        camera.updateMatrixWorld();
        hudProjection.set(
          model.position.x, model.position.y + (mounted ? 2.25 : 1.35),
          model.position.z,
        ).project(camera);
        mapHeadingScratch.set(0, 0, 1).applyQuaternion(model.quaternion);
        setPlayerPosition({
          x: model.position.x, z: model.position.z,
          // the body's facing, for the map arrows (hud/mapHeading.mjs)
          heading: Math.atan2(mapHeadingScratch.x, mapHeadingScratch.z),
          yaw: orbit.current.yaw, isRunning: isRunning && isMoving,
          staminaOccludedByEnemy,
          screenX:(hudProjection.x + 1) * 50,
          screenY:(1 - hudProjection.y) * 50,
          screenVisible:Number.isFinite(hudProjection.x) &&
            Number.isFinite(hudProjection.y) &&
            hudProjection.z >= -1 && hudProjection.z <= 1 &&
            Math.abs(hudProjection.x) <= 1 && Math.abs(hudProjection.y) <= 1,
        });
        updateOTSAimFrame({camera,aim:otsAim.current,colliders:otsCameraColliders(),
          extraMeshes:[...enemies,...bossEntities].map(e=>e.group).filter(Boolean),
          bowEquipped:getActiveWeaponPath()==='ranged'&&!isMountedRef.current,
          blocked:entryModeRef.current||window.__axeUiModalOpen||
            window.__axeServiceModeOpen||window.__axeWorldMapOpen||
            window.__axePauseMenuOpen||window.__axeDialogueOpen||
            window.__axeTileInspectionEditing});
        if(heldBow.active&&(getActiveWeaponPath()!=='ranged'||
          isMountedRef.current||getPlayerHUD().hp<=0))cancelBowCharge();
        if(heldBow.active)bowVisuals.setCharge?.(
          getBowChargeStatus(performance.now()-heldBow.startedAt));
        const heldSkill=chargedKeys.values().next().value;
        if(heldSkill && !window.__axeUiModalOpen &&
          !window.__axeServiceModeOpen && !window.__axeWorldMapOpen &&
          !window.__axePauseMenuOpen && !window.__axeDialogueOpen &&
          getPlayerHUD().hp>0) {
          const charge=getSkillChargeStatus(getSkillById(heldSkill.skillId),
            Date.now()-heldSkill.startAt);
          if(skillChargeHud.getAttribute('aria-valuenow')!==String(charge.percent)){
            skillChargeHud.setAttribute('aria-valuenow',String(charge.percent));
            skillChargeLabel.textContent=charge.full
              ?'ABILITY FULL · 100%': 'ABILITY CHARGE · '+charge.percent+'%';
            skillChargeFill.style.width=charge.percent+'%';
          }
          skillChargeHud.style.opacity='1';
          meleeChargeShown=false;
        } else {
          // a melee swing held into a charge: its meter (double damage once full with the mastery passive maxed)
          const melee=playerAnim?.getHoldCharge?.();
          if(melee?.held&&melee.engaged){
            const status=holdChargeStatus(melee.heldMs);
            const doubled=status.full&&isChargePassiveMaxed(inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon()),
              {levelOf:getWeaponLevel,maxLevel:MASTERY_MAX_LEVEL});
            const label=status.full?(doubled?'CHARGED · DOUBLE DAMAGE':'CHARGED'):'CHARGE · '+status.percent+'%';
            if(skillChargeLabel.textContent!==label){
              skillChargeHud.setAttribute('aria-valuenow',String(status.percent));
              skillChargeLabel.textContent=label;
              skillChargeFill.style.width=status.percent+'%';
            }
            skillChargeHud.style.opacity='1';
            meleeChargeShown=true;
          }else{
            if(meleeChargeShown)skillChargeHud.setAttribute('aria-valuenow','');
            meleeChargeShown=false;
            hideSkillCharge();
          }
        }
        bowVisuals.update(delta,{
          active:getActiveWeaponPath()==='ranged'&&!isMountedRef.current,
          blocked:entryModeRef.current||window.__axeUiModalOpen||
            window.__axeServiceModeOpen||window.__axeWorldMapOpen||
            window.__axePauseMenuOpen||window.__axeDialogueOpen,
        });
        stationRuntime.focusCamera(delta);
        if(suigenActive&&suigenRuntime){
          suigenRuntime.district?.update(delta);
          suigenRuntime.mountains?.update(delta);
          const near=suigenRuntime.district?.nearestInteraction(model.position)
            ||suigenRuntime.mountains?.nearestInteraction(model.position);
          const text=near&&!window.__axeUiModalOpen&&!window.__axePauseMenuOpen
            ?'E · '+near.label:'';
          if(text!==previousTownPrompt){
            previousTownPrompt=text;townPrompt.textContent=text;
            townPrompt.style.display=text?'':'none';
          }
        }else if(skyFeatures){
          // the sky lands: a coaster station, the flow of time, a waystone, or how to get off a coaster
          const townHint=townLife&&!skyFeatures.riding()?townLife.prompt(model.position):null;
          const text=!window.__axeUiModalOpen&&!window.__axePauseMenuOpen?(skyFeatures.prompt(model.position)||(townHint?'E · '+townHint.label:'')):'';
          if(text!==previousTownPrompt){
            previousTownPrompt=text;townPrompt.textContent=text;
            townPrompt.style.display=text?'':'none';
          }
        }else if(previousTownPrompt){
          previousTownPrompt='';townPrompt.style.display='none';
        }
        // Sweep from character-front three-quarter portrait to real Game 2
        // follow camera, clipping against the same actual terrain geometry.
        if(entryCameraReleased)entryCamera.update(delta,{camera,model,clipAgainstTerrain:pose=>playerCameraSystem.clipAgainstTerrain(pose)});

        // Tornado turbulence: the camera trembles near the funnel and inside the
        // core, then steadies almost completely once you're up in the eye.
        if (tornadoRes.shake > 0.01) {
          const s = tornadoRes.shake * 0.22;
          const ts = performance.now() / 1000;
          camera.position.x += Math.sin(ts * 37.1) * s;
          camera.position.y += Math.sin(ts * 29.7) * s * 0.7;
          camera.position.z += Math.cos(ts * 41.3) * s;
        }

        // Camera shake (meteor impacts, crit jolts) — applied after the camera
        // system finalizes position so it never drifts (offset is recomputed
        // fresh each frame, same pattern as the tornado turbulence above).
        cameraShake.update(delta);

        // Boss telegraph warnings — ground circles/lines that fire after a delay.
        bossTelegraphs.update(delta, {
          player: model,
          groundY: model ? (sampleGroundY(model.position.x, model.position.z) ?? model.position.y) : 0,
        });

        // Boss combat dialogue — non-blocking banter queue (intro/callouts/
        // thresholds/outro). Shows one line at a time, auto-hides; never pauses
        // gameplay.
        bossDialogue.update(delta);

        // Boss encounter controller — ticks encounter phase + dialogue auto-clear.
        bossEncounter.update(delta);

        // World-boss special abilities are disabled for this build. The boss
        // remains present and continues its normal movement/animation only.
        // Move + animate each world boss (chase/wander/idle).
        updateBossMovement(delta, bossEntities, model, mapReady, sampleGroundY);
        quarryDragon?.update(delta);
        // The world renders behind character selection. Do not consume the opening
        // beat until the player actually enters the atlas, or the intro can finish
        // unseen under the entry screen.
        if (!entryModeRef.current) threadsStory?.update(delta);
        lakeStormDragon?.update(delta);

        // Clone town residents use the repaired imported town's own floor
        // and separate non-combat AI actor loop. Only publish React proximity
        // when its nearest resident changes, never 60 state writes/second.
        const caveWatch=wolfveilVillage?.caveWatch || wolfveilCaveDestination?.caveWatch;
        const guardNeighbor=!bossEncounter.isNPCSuppressed()
          ?caveWatch?.nearestResident(model.position):null;
        const townNeighbor=(!bossEncounter.isNPCSuppressed()&&(npcsVisible||guardNeighbor))
          ?guardNeighbor||importedSpawnTown?.nearestResident(model.position):null;
        if(townNeighbor?.id!==nearbyTownResidentRef.current?.id){
          nearbyTownResidentRef.current=townNeighbor||null;
          setNearbyTownResident(townNeighbor?{
            id:townNeighbor.id,name:townNeighbor.name,role:townNeighbor.role,
          }:null);
        }
        // Shop prompts only change React state when a different merchant becomes
        // nearest; walk-up E opens one of the four real storefronts.
        const nearShop = !bossEncounter.isNPCSuppressed()
          ? importedSpawnTown?.nearestShop(model.position) : null;
        if (nearShop?.id !== nearbyArtisanShopRef.current?.id) {
          nearbyArtisanShopRef.current = nearShop || null;
          setNearbyArtisanShop(nearShop ? { id: nearShop.id, label: nearShop.label } : null);
        }
        // ─── NPC proximity & interaction (generic npcs array is empty) ───
        let closestNPC = null;
        // ─── Quest NPC proximity ───
        // Underground in a natural zone (flag) the valley's quest NPCs are neither drawn nor talkable.
        const npcSuppressed = bossEncounter.isNPCSuppressed() || Boolean(naturalZones?.isInside());
        // A quest giver that is not drawn is not there to be talked to either. Outside Wolfveil the quest
        // givers are hidden (npcsVisibleRef), and they used to answer E all the same.
        const questGiversAbsent = npcSuppressed || !npcsVisible;
        let closestQuestNPC = null;
        let closestQuestDist = NPC_INTERACT_RANGE;
        questNPCs.forEach((qn) => {
          if (qn.group) qn.group.visible = !npcSuppressed && npcsVisible;
          // (a hidden or far quest giver's animation waits or runs less often: performance/mixerThrottle.mjs)
          if (qn.mixer) mixerThrottle.update(qn, qn.mixer, delta, qn.group ? Math.hypot(qn.group.position.x - model.position.x, qn.group.position.z - model.position.z) : 0, qn.group?.visible !== false);
          if (questGiversAbsent) return;
          const dx = qn.group.position.x - model.position.x;
          const dz = qn.group.position.z - model.position.z;
          const d = Math.sqrt(dx * dx + dz * dz);
          if (d < closestQuestDist) { closestQuestDist = d; closestQuestNPC = qn; }
          if (qn.ringMesh) qn.ringMesh.material.opacity = 0.4 + Math.sin(clock.elapsedTime * 2) * 0.2;
        });
        if (questGiversAbsent) {
          if (nearbyQuestNPCRef.current) { nearbyQuestNPCRef.current = null; setNearbyQuestNPC(null); }
        } else if (closestQuestNPC?.id !== nearbyQuestNPCRef.current?.id) {
          nearbyQuestNPCRef.current = closestQuestNPC;
          setNearbyQuestNPC(closestQuestNPC ? { id: closestQuestNPC.id, name: closestQuestNPC.name } : null);
        }

        // ─── Living Quest NPC proximity ───
        if (livingQuestEntity?.group) {
          livingQuestEntity.group.visible = !npcSuppressed && npcsVisible;
          if (livingQuestEntity.mixer) livingQuestEntity.mixer.update(delta);
          if (questGiversAbsent) {
            if (livingQuestNearRef.current) { livingQuestNearRef.current = false; setNearbyLivingQuest(false); }
          } else {
            const dxL = livingQuestEntity.group.position.x - model.position.x;
            const dzL = livingQuestEntity.group.position.z - model.position.z;
            const nearL = Math.sqrt(dxL * dxL + dzL * dzL) < NPC_INTERACT_RANGE;
            if (nearL !== livingQuestNearRef.current) { livingQuestNearRef.current = nearL; setNearbyLivingQuest(nearL); }
          }
        }

        if (interactPressed.current && livingQuestNearRef.current) {
          interactPressed.current = false;
          window.dispatchEvent(new CustomEvent('openLivingQuest'));
        }
        if (interactPressed.current) {
          interactPressed.current = false;
          // Prefer quest NPC if also nearby (they take priority over generic NPCs)
          if (closestQuestNPC) {
            const handoff = getAXENPCQuestHandoff({
              npcId: closestQuestNPC.id,
              playerLevel: playerLevelStateRef.current,
              questState: getQuestState(),
              factionId: getActiveCharacter()?.factionId || null,
            });
            if (handoff.quest) {
              setActiveQuestDialogue({ npcName: closestQuestNPC.name, ...handoff });
            } else {
              setActiveDialogue({
                name: closestQuestNPC.name,
                text: "I've nothing for you right now, traveler. Return when you've grown stronger.",
              });
            }
          } else if (townNeighbor) {
            const conversation=guardNeighbor
              ?caveWatch?.interact(model.position)
              :importedSpawnTown?.interactResident(model.position);
            if(conversation){
              // Ambient language may suggest work but cannot forge inventory
              // grants. Only the existing quest handoff validates a real quest
              // and the QuestDialogueBox's completion path can pay rewards.
              const handoff=conversation.questNpcId?getAXENPCQuestHandoff({
                npcId:conversation.questNpcId,
                playerLevel:playerLevelStateRef.current,
                questState:getQuestState(),
                factionId:getActiveCharacter()?.factionId||null,
              }):null;
              if(handoff?.quest&&
                (handoff.mode==='turn_in'||
                (conversation.questOffer&&handoff.mode==='offer'))){
                setActiveQuestDialogue({npcName:conversation.name,...handoff});
              }else{
                setActiveDialogue({name:conversation.name,text:conversation.text});
              }
            }
          } else if (closestNPC) {
            setActiveDialogue({ name: closestNPC.name, text: closestNPC.dialogue });
          }
        }

        zombieCamps?.update(delta,model.position);
        ownerMonsters?.update(delta,model.position);
        dungeonBoss?.update(delta);
        dungeonEntrance?.update(delta,model.position);
        fishSchools?.update(delta,model.position);
        // Launched, juggled and slammed bodies (combat/airJuggle.mjs) are placed before the AI, which leaves them alone.
        placeJuggled(airJuggle.update(delta, performance.now() / 1000));
        // ─── Enemy AI: wander state machine (walk ~3s → idle ~5s → repeat) ───
        enemies.forEach((enemy) => {
          // Dying enemies must keep processing so the death animation, fade-out
          // and removal actually run (combat sets alive=false at 0 HP).
          if (!enemy.alive && !enemy.dying) return;
          // Hide all non-boss entities off the map unless toggled on with '='.
          // (the owner's monsters are always drawn: the '=' toggle is for the old stand-in creatures)
          if (!enemy.isBoss && !enemy.ownerMonster) enemy.group.visible = npcsVisible && !(enemy.dying && enemy.deathFinalized);
          // (bosses and dying enemies every frame; a far or hidden one less often: performance/mixerThrottle.mjs)
          if (enemy.mixer) mixerThrottle.update(enemy, enemy.mixer, delta,
            enemy.isBoss || enemy.dying ? 0 : Math.hypot(enemy.group.position.x - model.position.x, enemy.group.position.z - model.position.z),
            enemy.isBoss || enemy.dying || enemy.group.visible !== false);

          // BOSS PATH — delegate to BossBrain (state machine + abilities + threat).
          // Bypasses wander/attack logic entirely; brain emits bossAction events.
          if (enemy.isBoss && enemy.brain) {
            if (enemy.dying) return;
            const localPos = { id: 'local_player', x: model.position.x, z: model.position.z, hp: getPlayerHUD().hp || 100, maxHp: getPlayerHUD().maxHP || 100, isLocal: true };
            enemy.brain.tick(delta, { players: [localPos], dt: delta });
            if (mapReady) {
              const gy = sampleGroundY(enemy.group.position.x, enemy.group.position.z);
              if (gy !== null) enemy.group.position.y = gy;
            }
            // Animation: walk when aiTarget set, idle otherwise
            if (enemy.aiTarget && enemy.walkAction && enemy.idleAction) {
              if (!enemy.walkAction.isRunning()) { enemy.idleAction.fadeOut(0.2); enemy.walkAction.reset().fadeIn(0.2).play(); }
            } else if (enemy.idleAction && enemy.walkAction) {
              if (!enemy.idleAction.isRunning()) { enemy.walkAction.fadeOut(0.2); enemy.idleAction.reset().fadeIn(0.2).play(); }
            }
            // Boss damage credit when hit by player → into threat table
            if (enemy.hitCooldown > 0) enemy.hitCooldown -= delta;
            return;
          }

          // Death/remote kill interrupts any advertised strike.
          if (enemy.dying) {
            enemyTelegraphs.clear(enemy);
            enemy.attacking = false;
            enemy.attackPlan = null;
            enemy.deathTimer += delta;
            if (enemy.deathTimer >= DEATH_FADE_DELAY) {
              const fadeT = Math.min(1, (enemy.deathTimer - DEATH_FADE_DELAY) / 0.8);
              enemy.tintMaterials.forEach(m => { m.transparent = true; m.opacity = 1 - fadeT; });
              // Death finalization must run even if a test entity was hidden.
              if (fadeT >= 1 && !enemy.deathFinalized) {
                enemy.deathFinalized = true;
                enemy.group.visible = false;
                if (enemy.mixer) enemy.mixer.stopAllAction();
                // Quest-spawned enemies die for good — remove the model from
                // the scene and free its memory. No respawn, no lingering body.
                if (enemy.isQuestSpawn) {
                  scene.remove(enemy.group);
                  enemy.group.traverse((c) => {
                    if (c.geometry) c.geometry.dispose?.();
                    if (c.material) {
                      const ms = Array.isArray(c.material) ? c.material : [c.material];
                      ms.forEach((m) => m?.dispose?.());
                    }
                  });
                  enemy.alive = false;
                  enemy.dying = false; // fully done — skip all further processing
                  enemy.respawnAt = null;
                }
                setEnemyCount(enemies.filter(e => e.alive && !e.dying).length);
              }
            }
            if (enemy.respawnAt && performance.now() >= enemy.respawnAt) {
              enemy.alive = true;
              enemy.dying = false; enemy.deathTimer = 0; enemy.respawnAt = null;
              enemy.deathFinalized = false;
              enemy.hp = enemy.maxHp; enemy.state = 'idle'; enemy.stateTimer = 0;
              enemy.aiEngaged = false; enemy.aiReturning = false;
              enemy.flankTimer = 0; enemy.flankCooldown = 0;
              enemy.attackPlan = null; enemy.combatStrikeSerial = 0;
              enemy.target = null; enemy.attacking = false; enemy.attackCooldown = 0; enemy.hitCooldown = 0;
              enemy.tintMaterials.forEach(m => { m.opacity = 1; m.transparent = false; });
              if (enemy.home && enemy.group) {
                enemy.group.position.set(enemy.home[0], enemy.home[1], enemy.home[2]);
                enemy.group.visible = true;
                if (mapReady) { const gy = sampleGroundY(enemy.group.position.x, enemy.group.position.z); if (gy !== null) enemy.group.position.y = gy; }
              }
              if (enemy.idleAction) enemy.idleAction.reset().fadeIn(0.2).play();
              setEnemyCount(enemies.filter(e => e.alive && !e.dying).length);
            }
            return;
          }

          // A dungeon boss fights by its own runtime (encounters/dungeonBossEncounter.mjs): its moves, walk and warnings.
          if (enemy.encounterDriven) { if (enemy.hitCooldown > 0) enemy.hitCooldown -= delta; return; }

          // ─── Combat Foundation 2.4: live, single-loop PvE enemy intelligence ───
          // Hidden test entities never attack invisibly. Bosses and dungeon
          // enemies with their own brain continue through the earlier path.
          // (the owner's monsters are always drawn, so they fight whether or not '=' shows the old stand-ins)
          if ((!npcsVisible && !enemy.ownerMonster) || !enemy.group.visible) {
            enemyTelegraphs.clear(enemy);
            enemy.attacking = false;
            enemy.attackPlan = null;
            if (enemy.attackAction) enemy.attackAction.fadeOut(0.1);
            return;
          }
          // Held in front of the hero for an execution (combat/execution): no strike, no step, no turn; the execution
          // places it each frame until the blow.
          if (execution.holds(enemy)) {
            enemyTelegraphs.clear(enemy);
            enemy.attacking = false;
            enemy.attackPlan = null;
            enemy.attackAction?.fadeOut(0.1);
            enemy.walkAction?.fadeOut(0.1);
            enemy.runAction?.fadeOut(0.1);
            if (enemy.idleAction && !enemy.idleAction.isRunning()) enemy.idleAction.reset().fadeIn(0.1).play();
            return;
          }
          // Up in the air, lying after a slam or getting up (combat/airJuggle.mjs): no strike, no step, no turn.
          if (airJuggle.holds(enemy)) {
            enemyTelegraphs.clear(enemy);
            enemy.attacking = false;
            enemy.attackPlan = null;
            enemy.attackAction?.fadeOut(0.1);
            enemy.walkAction?.fadeOut(0.1);
            enemy.runAction?.fadeOut(0.1);
            if (enemy.hitCooldown > 0) enemy.hitCooldown -= delta;
            return;
          }
          const profile = combatEnemyProfile(enemy);
          enemy.attackCooldown = Math.max(0, (enemy.attackCooldown || 0) - delta);
          enemy.flankCooldown = Math.max(0, (enemy.flankCooldown || 0) - delta);
          enemy.flankTimer = Math.max(0, (enemy.flankTimer || 0) - delta);
          const distToPlayer = horizontalDistance(enemy.group.position, model.position);
          const homeDistance = enemyHomeDistance(enemy);
          const engaged = getPlayerHUD().hp > 0 && shouldEnemyEngage({
            playerDistance: distToPlayer, homeDistance,
            alerted: enemy.hitCooldown > 0, engaged: !!enemy.aiEngaged, profile,
          });
          if (engaged) {
            // A dodge that happened before this enemy noticed the player is
            // not an event this enemy can intelligently respond to.
            if (!enemy.aiEngaged) enemy.lastDodgeSequence = playerDodgeSequence;
            enemy.aiEngaged = true;
            enemy.aiReturning = false;
          } else if (enemy.aiEngaged) {
            enemy.aiEngaged = false;
            enemy.aiReturning = true;
            enemy.flankTimer = 0;
          }
          // Each enemy reacts to a *successful* local dodge once, and only
          // if sufficiently close. Reaction is a short grounded side-step,
          // not perfect prediction, infinite pursuit, or a teleport.
          if (enemy.aiEngaged && !enemy.attacking && distToPlayer <= 6 &&
              enemy.lastDodgeSequence !== playerDodgeSequence) {
            enemy.lastDodgeSequence = playerDodgeSequence;
            if (playerDodgeSequence > 0 && (enemy.flankCooldown || 0) === 0) {
              enemy.flankTimer = profile.flankSeconds;
              enemy.flankCooldown = 2.0;
              enemy.flankSide = [...String(enemy.id)].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2 ? 1 : -1;
            }
          }
          if (enemy.aiEngaged && !enemy.attacking) {
            const dx = model.position.x - enemy.group.position.x;
            const dz = model.position.z - enemy.group.position.z;
            if (dx * dx + dz * dz > 0.0001) {
              const facing = new THREE.Quaternion().setFromAxisAngle(
                new THREE.Vector3(0, 1, 0), Math.atan2(dx, dz),
              );
              enemy.group.quaternion.slerp(facing, Math.min(1, 7 * delta));
            }
          }

          // C1's own melee-kick clip must accompany C1's attack; never
          // graft the generic mutant punch animation onto an Erika Archer rig.
          const attackClipForEnemy=enemy.wolfveilVisualSpawn||enemy.wolfveilZombieCampSpawn
            ?enemy.attackClip:cachedAttackClip;
          if (enemy.aiEngaged && distToPlayer <= profile.range &&
              !enemy.attacking && enemy.attackCooldown <= 0 &&
              attackClipForEnemy && enemy.mixer) {
            const plan = planEnemyStrike(enemy, model.position, profile);
            emitRegularBattleActivity(enemy); // audio only: real enemy attack, not proximity
            enemy.combatStrikeSerial = (enemy.combatStrikeSerial || 0) + 1;
            enemy.attackPlan = plan;
            enemy.attacking = true;
            enemy.attackWindupTimer = plan.windup;
            enemy.attackCooldown = plan.cooldown;
            // Fix the attack direction at the visible windup start. The player
            // may move *out* of the advertised cone before damage is resolved.
            enemy.group.rotation.y = plan.facingYaw;
            enemyTelegraphs.begin(enemy, plan);
            playActionSound('enemy_attack');
            enemy.walkAction?.fadeOut(0.1);
            enemy.runAction?.fadeOut(0.1);
            enemy.idleAction?.fadeOut(0.1);
            const atkAction = enemy.mixer.clipAction(attackClipForEnemy);
            atkAction.setLoop(THREE.LoopOnce);
            atkAction.clampWhenFinished = false;
            atkAction.reset().fadeIn(0.1).play();
            enemy.attackAction = atkAction;
          }

          if (enemy.attacking) {
            enemy.attackWindupTimer -= delta;
            if (enemy.attackWindupTimer <= 0) {
              const plan = enemy.attackPlan;
              const hitInWarning = plan && isWithinEnemyStrike({
                origin: enemy.group.position, target: model.position,
                facingYaw: plan.facingYaw,
                range: plan.range, arcDegrees: plan.arcDegrees,
              });
              // The existing damage resolver still owns accuracy, crit, block,
              // reflection and defense. The warning is a geometric *gate*,
              // not a new damage formula. Dodging during the hit prevents it.
              if (hitInWarning && !dodgeVanish.active &&
                  playerInvulTimer.current <= 0 && getPlayerHUD().hp > 0) {
                const playerDerived = getPlayerHUD().derived || playerDerivedRef.current;
                const attackDerived=enemy.wolfveilZombieCampSpawn&&!enemy.ownerMonster
                  ?getAXEEnemyStats(zombieAttackLevel(enemy.level,getPlayerHUD().level),'normal')
                  :enemy.derived;
                const strike = resolveAXEStrikeOnHero(attackDerived, playerDerived, { fromBoss: false });
                if (strike.reflected > 0) {
                  enemy.hp -= strike.reflected;
                  spawnDamageFloat(enemy.id, strike.reflected);
                  playActionSound('enemy_hit');
                }
                let dmg = strike.kind === 'hit' ? strike.damage : 0;
                if (dmg > 0) {
                  const absorbed = absorbShield(dmg);
                  dmg = Math.max(0, dmg - absorbed);
                  if (dmg > 0) {
                    setHP(Math.max(0, getPlayerHUD().hp - dmg));
                    recordGame3DCombatEvent('taken',dmg,{
                      source:enemy.bossName||enemy.name||'Enemy',
                    });
                    playerAnim?.requestHitReact();
                    playActionSound('player_hit');
                  }
                }
                playerInvulTimer.current = PLAYER_INVUL_AFTER_HIT;
              }
              enemyTelegraphs.clear(enemy);
              enemy.attacking = false;
              enemy.attackPlan = null;
              enemy.attackAction?.fadeOut(0.2);
              enemy.idleAction?.reset().fadeIn(0.2).play();
            }
            if (enemy.hitCooldown > 0) enemy.hitCooldown -= delta;
            return;
          }

          const returning = !!enemy.aiReturning;
          const destination = returning
            ? { x: enemy.home?.[0] ?? enemy.group.position.x,
                z: enemy.home?.[2] ?? enemy.group.position.z }
            : model.position;
          const destinationDistance = horizontalDistance(enemy.group.position, destination);
          if (returning && destinationDistance <= 0.65) {
            enemy.aiReturning = false;
            enemy.state = 'idle';
            enemy.stateTimer = 0;
          }
          const moving = returning
            ? destinationDistance > 0.65
            : enemy.aiEngaged && (distToPlayer > profile.range * 0.87 || enemy.flankTimer > 0);
          if (moving) {
            const fromX = enemy.group.position.x, fromZ = enemy.group.position.z;
            const flank = !returning && enemy.flankTimer > 0;
            const direction = enemyPursuitVector(enemy.group.position, destination, {
              flankSide: flank ? enemy.flankSide : 0,
              flankFactor: flank ? 0.85 : 0,
            });
            // a frozen, stunned or slowed enemy (Arcana control: magicWorldRuntime.MAGIC_CONTROL_MOVE) walks slower or not at all
            const step = Math.min(destinationDistance, profile.speed * magicMoveScaleOf(enemy) * Math.max(0, delta));
            const nextX = fromX + direction.x * step;
            const nextZ = fromZ + direction.z * step;
            const nextGround = sampleGroundY(nextX, nextZ);
            const fromHome = horizontalDistance({ x: nextX, z: nextZ },
              { x: enemy.home?.[0] ?? fromX, z: enemy.home?.[2] ?? fromZ });
            if (nextGround !== null && nextGround !== undefined &&
                (returning || fromHome <= profile.leashRange)) {
              enemy.group.position.x = nextX;
              enemy.group.position.z = nextZ;
              enemy.group.position.y = nextGround;
              forestBiome?.resolveCollision(enemy.group.position, 0.55);
              wolfveilVillage?.resolveBuildingCollision(enemy.group.position, 0.55, { x: fromX, z: fromZ });importedSpawnTown?.resolveCollision(enemy.group.position, { x: fromX, z: fromZ });resolveAreaVeils(enemy.group.position, { x: fromX, z: fromZ }, 0.55);
            }
            if (enemy.idleAction?.isRunning?.()) enemy.idleAction.fadeOut(0.2);
            const motionAction=enemy.aiEngaged&&!returning&&enemy.runAction
              ?enemy.runAction:enemy.walkAction;
            const previousAction=motionAction===enemy.runAction
              ?enemy.walkAction:enemy.runAction;
            if(previousAction?.isRunning?.())previousAction.fadeOut(0.2);
            if(motionAction&&!motionAction.isRunning())
              motionAction.reset().fadeIn(0.2).play();
            if (enemy.hitCooldown > 0) enemy.hitCooldown -= delta;
            return;
          }
          if (enemy.aiEngaged || enemy.aiReturning) {
            if (enemy.walkAction?.isRunning?.()) enemy.walkAction.fadeOut(0.2);
            if (enemy.runAction?.isRunning?.()) enemy.runAction.fadeOut(0.2);
            if (enemy.idleAction && !enemy.idleAction.isRunning()) {
              enemy.idleAction.reset().fadeIn(0.2).play();
            }
            if (enemy.hitCooldown > 0) enemy.hitCooldown -= delta;
            return;
          }

          // Out of combat, preserve the existing seeded zone wander behavior.
          enemy.stateTimer += delta;
          if (enemy.state === 'walk') {
            if (enemy.target) {
              const dx = enemy.target.x - enemy.group.position.x;
              const dz = enemy.target.z - enemy.group.position.z;
              const dist = Math.hypot(dx, dz);
              if (dist > 0.15) {
                const fromX = enemy.group.position.x, fromZ = enemy.group.position.z;
                const step = Math.min(dist, ENEMY_SPEED * delta);
                const nextX = fromX + dx / dist * step;
                const nextZ = fromZ + dz / dist * step;
                const ground = sampleGroundY(nextX, nextZ);
                if (ground !== null && ground !== undefined) {
                  enemy.group.position.set(nextX, ground, nextZ);
                  forestBiome?.resolveCollision(enemy.group.position, 0.55);
                  wolfveilVillage?.resolveBuildingCollision(enemy.group.position, 0.55, { x: fromX, z: fromZ });importedSpawnTown?.resolveCollision(enemy.group.position, { x: fromX, z: fromZ });resolveAreaVeils(enemy.group.position, { x: fromX, z: fromZ }, 0.55);
                }
                const faceQ = new THREE.Quaternion().setFromAxisAngle(
                  new THREE.Vector3(0, 1, 0), Math.atan2(dx, dz),
                );
                enemy.group.quaternion.slerp(faceQ, Math.min(1, 6 * delta));
              }
            }
            if (enemy.stateTimer >= ENEMY_WALK_TIME) {
              enemy.state = 'idle';
              enemy.stateTimer = 0;
              enemy.walkAction?.fadeOut(0.2);
              enemy.idleAction?.reset().fadeIn(0.2).play();
            }
          } else if (enemy.stateTimer >= ENEMY_IDLE_TIME) {
            enemy.state = 'walk';
            enemy.stateTimer = 0;
            pickWanderTarget(enemy);
            enemy.idleAction?.fadeOut(0.2);
            enemy.walkAction?.reset().fadeIn(0.2).play();
          } else {
            enemy.state = 'idle';
          }
          if (enemy.hitCooldown > 0) enemy.hitCooldown -= delta;
        });

        enemyTelegraphs.update(delta);

        // Tick player cooldowns + player attack
        if (playerAttackCooldown.current > 0) playerAttackCooldown.current -= delta;
        if (playerInvulTimer.current > 0) playerInvulTimer.current -= delta;
        // Swimming (player/playerSwimState.mjs): no strikes or skills in deep water; the click or the key is dropped.
        if ((playerSwim.isSwimming() || playerGlide.isGliding()) && (attackPressed.current || abilityKeyPressed.current !== -1)) {
          attackPressed.current = false;
          rangedClickAttackPressed.current = false;
          abilityKeyPressed.current = -1;
          castInputMeta.current = null;
          swimNotice(playerGlide.isGliding() ? "You can't fight while gliding" : "You can't fight while swimming");
        }
        // ─── Executions (combat/execution; owner 2026-12-05) ───
        // An enemy at 20% HP or less, in reach in front: the 'Execute' prompt. the configured key plays the held weapon's execution (the
        // sword borrows the daggers'); the hero is locked and unhurt, the enemy held in front, and at the move's blow the
        // enemy dies through the same kill as a strike, with extra experience.
        {
          const nowMs = performance.now();
          const heroFamily = getActiveWeaponPath() === 'ranged' ? 'bow' : inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon());
          const moveFor = () => executionMoveFor(heroFamily, (m) => !!executionTiming[m] && !!playerAnim?.has?.(EXECUTION_MOVES_STATE[m]));
          const canExecute = !execution.isActive() && !!model && !!playerAnim && !isMountedRef.current && !window.__activeDuel &&
            getPlayerHUD().hp > 0 && !playerSwim.isSwimming() && !playerGlide.isGliding() && !playerGlide.isAirborne() &&
            !playerAnim.getAirState?.().airborne && !phantomBlade.hidesModel() && !bowSpirit.hidesModel();
          const move = canExecute ? moveFor() : null;
          const landingFor=t=>planBowExecutionLanding(model.position,t.group.position,{
            groundAt:(x,z)=>sampleGroundY(x,z),walkable:isClickMoveWalkable,
            clearance:p=>!isRuntimeFootprintBlocked(p,.62)&&Math.abs(p.y-t.group.position.y)<1.5&&
              !((waterSurface.surfaceAt(p.x,p.z,p.y)??-Infinity)>p.y+.6),
          });
          const reachable=t=>move!=='bow'||(!!selectLockedBowAbilityTarget({
            origin:model.position,target:t,groundMeshes:otsCameraColliders(),maxRange:bowPveReach(),
          })&&!!landingFor(t)&&(()=>{
            const p=t.group.position;
            const head=enemyHeadHeight(t,e=>{const box=new THREE.Box3().setFromObject(e.group);return box.isEmpty()?NaN:box.max.y-e.group.position.y;});
            const clearanceRay=new THREE.Raycaster(new THREE.Vector3(p.x,p.y+.25,p.z),EXECUTION_UP,.15,head+1.4+(window.__gw3dPlayerHeight||1.7));
            return !clearanceRay.intersectObjects(otsCameraColliders(),true).some(hit=>hit.object.visible!==false);
          })());
          const picked = move ? pickExecutionTarget({ enemies, origin: model.position, yaw: heroFacingYaw(model),
            range:move==='bow'?bowPveReach():EXECUTION.range,canReach:reachable,
            lockedId: lockOnTargetRef.current?.id ?? null, heldElsewhere: (enemy) => airJuggle.holds(enemy) }) : null;
          executionCandidate = picked ? { target: picked.target, move, landing:move==='bow'?landingFor(picked.target):null } : null;
          const promptId = executionCandidate ? String(executionCandidate.target.id) + ':' + move : null;
          if (promptId !== (executionPromptId || null)) {
            executionPromptId = promptId;
            setExecutionPrompt(executionCandidate ? { id: promptId, move,
              name: executionCandidate.target.bossName || executionCandidate.target.name || 'Enemy' } : null);
          }
          if (executionPressed) {
            executionPressed = false;
            const chosen = executionCandidate;
            const timing = chosen ? executionTiming[chosen.move] : null;
            if (chosen && timing && (chosen.move!=='bow'||chosen.landing)) {
              playerAnim.interruptWeaponCombo?.();
              phantomBlade.cancelForDodge?.();
              bowSpirit.cancelForDodge?.();
              if (weaponSummon && !weaponSummon.isOut?.()) weaponSummon.summon?.();
              const executionSpeed=chosen.move==='bow'?Math.max(.7,Math.min(2.2,getAXEAttackSpeedMult(getPlayerHUD().derived))):EXECUTION.speed;
              const started = playerAnim.PlayAnimation(EXECUTION_MOVES_STATE[chosen.move],
                { force: true, fade: 0.12, timeScale: executionSpeed });
              if (started && execution.start({ target: chosen.target, move: chosen.move, nowMs,
                durationSeconds: timing.duration, strikeSeconds: timing.strike, speed: executionSpeed,
                bonusXp: executionBonusXp(enemyKillExperience(chosen.target, playerLevelRef.current, xpForLevel)) })) {
                const t = chosen.target;
                const p = t.group.position;
                execution.current().yaw = Math.atan2(p.x - model.position.x, p.z - model.position.z);
                execution.current().from = { x: p.x, z: p.z };
                if(chosen.move==='bow'){
                  const landing=chosen.landing;
                  execution.current().landing=new THREE.Vector3(landing.x,landing.y,landing.z);
                  execution.current().yaw=landing.yaw;
                  clickToMove.cancel('ranged-execution');
                  keys.current={};
                  model.position.copy(execution.current().landing);
                }
                enemyTelegraphs.clear(t);
                t.attacking = false; t.attackPlan = null;
                executionCandidate = null;
                executionPromptId = null;
                setExecutionPrompt(null);
                window.dispatchEvent(new CustomEvent('playerSkillCastCancel'));
              }
            }
          }
          const run = execution.current();
          if (run) {
            // The bow execution's timeline advances on the same delta as its mixer.
            const runNow=run.move==='bow'?(run.startedAt+(run.elapsedMs=(run.elapsedMs||0)+(run.startedAt===nowMs?0:Math.max(0,delta)*1000))):nowMs;
            // nothing else starts while it plays: a click, a skill key or a held skill is dropped
            attackPressed.current = false;
            rangedClickAttackPressed.current = false;
            abilityKeyPressed.current = -1;
            castInputMeta.current = null;
            playerInvulTimer.current = Math.max(playerInvulTimer.current, 0.2);
            playerAttackCooldown.current = Math.max(playerAttackCooldown.current, 0.2);
            // the hero faces the enemy; the enemy is held in front, facing the hero, until the blow
            model.quaternion.setFromAxisAngle(EXECUTION_UP, run.yaw);
            const t = run.target;
            if (run.move!=='bow' && !run.struck && t?.group && t.alive !== false && !t.dying) {
              const hold = executionHoldPoint(model.position, run.yaw, EXECUTION.standOff[run.move] ?? 1);
              const u = Math.min(1, (nowMs - run.startedAt) / (EXECUTION.snapSeconds * 1000));
              t.group.position.x = run.from.x + (hold.x - run.from.x) * u;
              t.group.position.z = run.from.z + (hold.z - run.from.z) * u;
              const gy = sampleGroundY(t.group.position.x, t.group.position.z);
              if (gy !== null && gy !== undefined) t.group.position.y = gy;
              t.group.rotation.y = hold.yaw;
            }
            if(getPlayerHUD().hp<=0||window.__activeDuel||entryModeRef.current){execution.cancel();}
            const step = execution.tick(runNow);
            if(run.move==='bow' && run.landing && t?.group && !step.end && execution.isActive()){
              const head=enemyHeadHeight(t,e=>{const box=new THREE.Box3().setFromObject(e.group);return box.isEmpty()?NaN:box.max.y-e.group.position.y;});
              const strikeDuration=Math.max(1,run.strikeAt-run.startedAt);
              const rise=Math.min(1,Math.max(0,(runNow-run.startedAt)/(strikeDuration*.60)));
              const fall=Math.min(1,Math.max(0,(run.endAt-runNow)/Math.max(1,(run.endAt-run.strikeAt)*.70)));
              const lift=Math.min(rise,fall);
              model.position.set(run.landing.x+(t.group.position.x-run.landing.x)*lift,
                run.landing.y+(t.group.position.y+head+1.4-run.landing.y)*lift,
                run.landing.z+(t.group.position.z-run.landing.z)*lift);
              rangedExecutionPose={model,landing:run.landing};
            }
            if (step.strike && t && t.alive !== false && !t.dying && t.hp > 0) {
              if(run.move==='bow'){
                const head=enemyHeadHeight(t,e=>{const box=new THREE.Box3().setFromObject(e.group);return box.isEmpty()?NaN:box.max.y-e.group.position.y;});
                const target=new THREE.Vector3(t.group.position.x,t.group.position.y+head,t.group.position.z);
                const origin=target.clone().add(new THREE.Vector3(0,2.4,0));
                bowVisuals.fire({origin,target,targetEntity:t});
              }
              // the blow: all its remaining health, a lethal hit, then the kill as any strike's, with the bonus
              const dealt = combatSystem.applyDamage(t, t.hp, { sourceId: t.id, sound: 'enemy_hit', crit: false, lethal: true });
              impactFeedback.hit(t, { critical: false, lethal: true, burst: true });
              if (dealt > 0) {
                if(run.move==='bow')bowVisuals.confirmHit(dealt);
                reportWeaponHit({ weaponId: getActiveWeaponId(), damage: dealt, isCrit: false, isBoss: false });
                recordGame3DCombatEvent('dealt', dealt, { target: t.name || 'Enemy' });
              }
              if (t.hp <= 0) {
                defeatEnemyByPlayer(t, { critical: true, killFlowEligible: true, bonusXP: run.bonusXp });
                showCombatNotice('EXECUTION');
              }
            }
            // the hero died (a fall, a hazard): the execution ends where it is
            if (getPlayerHUD().hp <= 0) execution.cancel();
            if(run.move==='bow'&&run.landing&&!execution.isActive()){model.position.copy(run.landing);rangedExecutionPose=null;}
          }
        }
        const pendingSkillStrike = skillStrikeQueue.nextSkillStrike();
        // A click during cooldown should not abort the animation frame. One made while the Phantom Blade's phantom is
        // passing through an enemy waits for it to emerge, then attacks from behind (combat/phantomBlade).
        const phantomHoldsPress = attackPressed.current && phantomBlade.holdsPress();
        const waitingCombatJump = !!playerAnim?.hasBufferedCombatJump?.();
        const activeMontage=playerAnim?.getComboState?.();
        // Let the controller buffer a follow-up during a live segment rather
        // than wait for the world's attack timer, but keep PvP and spirit cadence.
        const canBufferMontage=!window.__activeDuel && !!activeMontage&&!activeMontage.queued &&
          activeMontage.time<activeMontage.cancel && !bowSpirit.hopping() &&
          !bowPracticeRef.current.spiritCombo&&!bowPracticeRef.current.spiritAvatar&&!bowPracticeRef.current.stationary;
        const canProcessBasicStrike = attackPressed.current && !phantomHoldsPress && !waitingCombatJump &&
          (playerAttackCooldown.current <= 0 || canBufferMontage);
        if (attackPressed.current && !phantomHoldsPress && !waitingCombatJump && !playerAnim?.hasCombatJumpFollowup?.() && !canProcessBasicStrike && !pendingSkillStrike && performance.now()-pendingBasicAt>500) {
          if(rangedClickAttackPressed.current)bowVisuals.showNotice('COOLDOWN');
          attackPressed.current = false;
          rangedClickAttackPressed.current = false;
          pendingBowShotCharge=null;
          nextMeleeVariant='light';
        }
        if (!execution.isActive() && (canProcessBasicStrike || pendingSkillStrike)) {
          // Attacking with the weapon dismissed summons it first (presentation only; the strike proceeds).
          if (!isMountedRef.current) weaponSummon?.ensureOut();
          // A skill strike consumes one queued skill hit. A simultaneous basic
          // click remains pending for a later frame instead of stealing its multiplier.
          const isSkillStrike = !!pendingSkillStrike;
          if (!isSkillStrike) attackPressed.current = false;
          const isRangedClickAttack = !isSkillStrike && rangedClickAttackPressed.current;
          const bowShot=isRangedClickAttack?pendingBowShotCharge:null;
          if(!isSkillStrike){
            rangedClickAttackPressed.current=false;
            pendingBowShotCharge=null;
          }
          // How the weapon is used (player/weaponRightClick.mjs): the two-hand sword stance hits harder,
          // dagger light slashes carry less than the stab. PvE only: duels use the server's own numbers.
          const styleFamily = inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon());
          const meleeVariant = isSkillStrike ? null : nextMeleeVariant;
          if (!isSkillStrike) nextMeleeVariant = 'light';
          const alternateDagger = !isSkillStrike && !window.__activeDuel && styleFamily==='dual_blades'&&meleeVariant==='normal'&&
            playerAnim?.hasPackCombo?.(playerAnim?.getAirState?.().airborne?'daggerAirHeavy':'daggerHeavy');
          const basicMeleeKind = alternateDagger?'daggerHeavy':basicMeleeComboKind({ family: styleFamily, stance: swordStanceActive,
            variant: meleeVariant, longBlade: isLongBlade(weaponRuntime?.getCurrent?.()) });
          const styleMultiplier = window.__activeDuel ? 1 : weaponStyleMultiplier({ family: styleFamily,
            stance: swordStanceActive, variant: meleeVariant, isSkill: isSkillStrike, skillWeaponType: pendingSkillStrike?.weaponType });
          // The Marksman Nature (Taurus Chosen Ascension, owner 2026-12-07): a bow in hand hits harder, shots and bow
          // skills alike. PvE only, like the style multiplier: duels use the server's own numbers.
          const marksmanMultiplier = window.__activeDuel || getActiveWeaponPath() !== 'ranged' ? 1 : getAXEAscensionBowDamageMult();
          const strikeMultiplier = (isSkillStrike ? pendingSkillStrike.multiplier : 1) * styleMultiplier * marksmanMultiplier;
          // The bow's and daggers' first single-hit and 3-hit skills play the packs' moves at their mastery tier (owner
          // 2026-12-02, weapons/weaponComboClips.js weaponSkillComboKind), when this body has them; else their old moves.
          const packSkillWanted = isSkillStrike && pendingSkillStrike?.skillId
            ? weaponSkillComboKind(pendingSkillStrike.skillId, getSkillMasteryLevel(pendingSkillStrike.skillId),
              getSkillById(pendingSkillStrike.skillId)?.max_level, styleFamily) : null;
          const packSkillKind = packSkillWanted && playerAnim?.hasPackCombo?.(packSkillWanted) ? packSkillWanted : null;

          const activeDuel = typeof window !== 'undefined' ? window.__activeDuel : null;
          const activeWeaponPath = getActiveWeaponPath();
          // Charge only basic attack attempts, never each scheduled combo hit.
          // In duels, validate a locked opponent BEFORE spending the resource.
          const validDuelBasic = !activeDuel || validateLockedPvpTarget({
            attackerPosition: model.position,
            lockedTarget: lockOnTargetRef.current,
            activeDuel, weaponPath: activeWeaponPath,
          }).ok;
          const basicBudget = isSkillStrike || !validDuelBasic
            ? { ok: true }
            : spendCombatResource('basic');
          // Phantom Blade (combat/phantomBlade): outside duels a basic dagger left click is a step of its combination,
          // a cut ({ hitIndex, speed }) or the passage through the enemy
          // (in the air, the Dagger pack's air combo takes the press: weapons/unrealComboSegments.mjs)
          // Launch and slam (owner 2026-12-02, "Back + click"; combat/airJuggle.mjs): S held with a basic left click is the
          // launcher on the ground and the slam in the air, for the bow and the daggers, outside duels, when this body has
          // the packs' moves (weapons/unrealComboSegments.mjs). Any other hit on a body that is up juggles it.
          const juggleWeapon = activeWeaponPath === 'ranged' ? 'bow' : basicMeleeKind === 'daggerLight' ? 'dagger' : null;
          const juggleWanted = basicBudget.ok && !isSkillStrike && !activeDuel && !isMountedRef.current && juggleWeapon
            && !!keys.current['s'] && (juggleWeapon === 'bow') === !!isRangedClickAttack
            ? juggleWeapon + (playerAnim?.getAirState?.().airborne ? 'Slam' : 'Launch') : null;
          const launchSlam = juggleWanted && playerAnim?.hasPackCombo?.(juggleWanted) ? juggleWanted : null;
          const juggleAction = launchSlam ? (/Launch$/.test(launchSlam) ? 'launch' : 'slam') : 'hit';
          const juggleStruck = (target) => {
            const at = performance.now() / 1000;
            if (juggleAction === 'launch') airJuggle.launch(target, at);
            else if (juggleAction === 'slam') airJuggle.slam(target, at);
            else airJuggle.hit(target, at);
          };
          if(basicBudget.ok&&alternateDagger&&!phantomBlade.isTravelling())phantomBlade.cancel('weapon-switch');
          const phantomPress = basicBudget.ok && !isSkillStrike && !activeDuel && !isRangedClickAttack && !launchSlam &&
            basicMeleeKind === 'daggerLight' && !isMountedRef.current
            && !(playerAnim?.getAirState?.().airborne && playerAnim?.hasPackCombo?.('daggerAir'))
            // (a switch from the bow mid-combo carries the count: its cuts go on from the next step, weapons/weaponSwitchCombo.mjs)
            ? phantomBlade.press({ attackSpeed: getAXEAttackSpeedMult(getPlayerHUD().derived),
              carry: playerAnim?.comboCarryFor?.('daggerPhantom') ?? null }) : null;
          const phantomCut = phantomPress?.action === 'cut' ? phantomPress : null;
          if (!basicBudget.ok) {
            showCombatNotice('Not enough stamina to attack');
            // The stamina gauge is sufficient; do not obscure the view with a bow warning.
          } else if (activeDuel) {
            const pvpCheck = validateLockedPvpTarget({
              attackerPosition: model.position,
              lockedTarget: lockOnTargetRef.current,
              activeDuel,
              weaponPath: activeWeaponPath,
            });

            if (!pvpCheck.ok) {
              showCombatNotice(pvpFailureMessage(pvpCheck, activeWeaponPath));
            } else {
              // PvP is strictly one locked target. No cones, cleaves, nearest-target
              // fallback, or collateral hits are allowed.
              if (!isSkillStrike) playerAttackCooldown.current = basicAttackCooldown(getAXEAttackSpeedMult(getPlayerHUD().derived));
              const swordSkillKind=isSkillStrike&&pendingSkillStrike?.skillId
                ?swordSkillComboKind(pendingSkillStrike.skillId,
                  getSkillMasteryLevel(pendingSkillStrike.skillId),
                  getSkillById(pendingSkillStrike.skillId)?.max_level):null;
              const comboKind = !isMountedRef.current ? (activeWeaponPath === 'ranged' ? (isSkillStrike ? (packSkillKind || 'bowCombo') : 'bowCombo')
                : (swordSkillKind||packSkillKind||basicMeleeKind)) : null;
              const montage = comboKind || (activeWeaponPath === 'ranged' ? 'attack' : 'kick');
              if (playerAnim?.HandleCombat) {
                playerAnim.HandleCombat(montage, {
                  combo: isSkillStrike, speed: getAXEAttackSpeedMult(getPlayerHUD().derived),
                  hitIndex: comboKind && !isSkillStrike ? undefined : pendingSkillStrike?.hitIndex ?? 0,
                  heavy: /heavy_strike|crushing_blow/.test(pendingSkillStrike?.skillId || ''),
                });
              } else {
                playOneShot(montage, 1.4);
              }
              playSynchronizedSwing(activeWeaponPath, pendingSkillStrike?.skillId);
              // Claude's sword combo draws at its actual cutting arc; bow keeps
              // the existing one-arrow-per-cast feedback and hit/miss registration.
              // A bow shot draws no release streak at the hand (the owner's "white animation": BOW_SHOT_VISUALS).
              if ((activeWeaponPath !== 'ranged' || BOW_SHOT_VISUALS.releaseStreak)
                && !(/^(sword|dagger)/.test(comboKind || '') && playerAnim?.getComboState?.())) weaponTrails.emit({
                actor: model, weaponPath: activeWeaponPath,
                hitIndex: pendingSkillStrike?.hitIndex ?? 0,
                blade: weaponSummon?.isOut() ? weaponRuntime?.getBladeAnchors() : null,
              });
              if(activeWeaponPath==='ranged'){
                const aimGroup=lockOnTargetRef.current?.group;
                const aimEnemy=aimGroup?.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,1.15,0));
                bowVisuals.fire({
                  origin:model.position,
                  target:aimEnemy||cameraBowImpactPoint(camera,groundMeshes),targetEntity:aimGroup||null,
                });
                if(!isSkillStrike)bowCinematic.release(performance.now(),model.position); // a basic arrow: the sequence's window
              }
              window.dispatchEvent(new CustomEvent('duelAttack', {
                detail: {
                  targetPlayerId: pvpCheck.targetId,
                  lockedTargetId: lockOnTargetRef.current?.id || null,
                  distance: pvpCheck.distance,
                  weaponPath: activeWeaponPath,
                  impactVisual:impactSnapshot(inkWeaponFor({kind:comboKind,family:styleFamily}),pvpCheck.targetId),
                  skillMultiplier: strikeMultiplier,
                  source: isSkillStrike ? 'ability' : 'basic_attack',
                  // PvP damage remains server-resolved, with existing 3x cap.
                  // No client-provided shield bypass or guaranteed fatal roll.
                  ...(isSkillStrike ? { skillId: pendingSkillStrike.skillId,
                    castId: pendingSkillStrike.castId,
                    hitIndex: pendingSkillStrike.hitIndex } : {}),
                },
              }));
            }
          } else if (phantomPress?.action === 'passage') {
            // the press carries the phantom through the enemy: a basic attack with no strike of its own; the rear cuts
            // that follow strike from behind (owner spec §4, §5)
            playerAttackCooldown.current = basicAttackCooldown(getAXEAttackSpeedMult(getPlayerHUD().derived));
            phantomBlade.started(phantomPress);
          } else {
            const practiceBow=practiceAvailable()&&(flatPlatform||practiceLocked())&&activeWeaponPath==='ranged'&&!isSkillStrike;
            const practiceTuning=practiceBow?bowPracticeTuning(bowPracticeBase,bowPracticeRef.current):null;
            if(practiceTuning)bowCinematic.setTuning(practiceTuning.overrides);
            const bowAimStartedAt=activeWeaponPath==='ranged'?performance.now():0;
            const aimedSkillTarget=isSkillStrike&&pendingSkillStrike?.targetId
              ?[...enemies,...bossEntities,...(window.__gw3dRogues||[])].find(enemy=>
                String(enemy?.id)===String(pendingSkillStrike.targetId)&&
                enemy.alive&&!enemy.dying&&!enemy.defeated) : null;
            let bowAimTarget=activeWeaponPath==='ranged'
              ?isSkillStrike&&pendingSkillStrike?.targetId
                ?selectLockedBowAbilityTarget({origin:model.position,
                  target:aimedSkillTarget,groundMeshes:otsCameraColliders(),
                  maxRange:bowPveReach()})
                :selectCameraBowTarget({
                  camera,origin:model.position,
                  enemies:practiceBow?practiceTargets():[...enemies,...(window.__gw3dRogues||[])],bosses:practiceBow?[]:bossEntities,
                  maxRange:bowPveReach(),
                  lockedEnemyId:lockOnTargetRef.current?.id,
                  groundMeshes:otsCameraColliders(),
                }):null;
            if(practiceBow)bowAimTarget=resolvePracticeBowLock(model.position,bowAimTarget);
            if(bowAimTarget&&!isSkillStrike)bowAimTarget={
              ...bowAimTarget,chargeMultiplier:bowShot?.multiplier||1,
            };
            if(activeWeaponPath==='ranged')bowVisuals.noteAimTime(performance.now()-bowAimStartedAt);
            // The spirit manifestation (player/bowManifestationRuntime.mjs, owner 2026-11-28): a basic bow shot on foot is
            // loosed by a spirit of the hero on a new side of the target (a lock-on, or what the reticle covers); the body
            // and its one hitbox stay at the original combo position. null: a plain arrow from the body.
            const bowDanceBasis = activeWeaponPath === 'ranged' && !isSkillStrike
              ? getPlanarBasisFromYaw(orbit.current.yaw) : null;
            // (with the retargeted Archer pack's combos on this body, left click chains those: weapons/unrealComboSegments.mjs)
            const forceBowSpirit = activeWeaponPath === 'ranged' && !isSkillStrike && !launchSlam && meleeVariant!=='bowHeavy' &&
              (bowPracticeRef.current.spiritCombo || bowPracticeRef.current.spiritAvatar || bowPracticeRef.current.stationary || !playerAnim?.hasPackCombo?.(playerAnim?.getAirState?.().airborne ? 'bowAir' : 'bowGround'));
            const bowSpiritShot = forceBowSpirit
              ? bowSpirit.planShot({ nowMs: performance.now(),
                target: (practiceBow&&practiceLocked()?bowPracticeDummy.group.position:null) || bowAimTarget?.target?.group?.position || null,
                aimPoint: cameraBowImpactPoint(camera, otsCameraColliders(), bowPveReach()),
                aimDirection: bowDanceBasis?.forward,
                steer: bowDanceInput(keys.current, bowDanceBasis) }) : null;
            // Basic swings use attack-speed timing. Timed skill combo hits
            // have their own scheduled spacing and bypass this basic cooldown.
            if (!isSkillStrike) playerAttackCooldown.current = basicAttackCooldown(getAXEAttackSpeedMult(getPlayerHUD().derived)) / (practiceTuning?.attack || 1);
            // the spirits' rapid-fire interval: the next manifestation shot no sooner than this
            if (bowSpiritShot) playerAttackCooldown.current = Math.max(playerAttackCooldown.current, bowSpirit.rapidFireCooldownSeconds());
            // Attack montage is manually gated by the animation state machine.
            const swordSkillKind=isSkillStrike&&pendingSkillStrike?.skillId
              ?swordSkillComboKind(pendingSkillStrike.skillId,
                getSkillMasteryLevel(pendingSkillStrike.skillId),
                getSkillById(pendingSkillStrike.skillId)?.max_level):null;
            // A basic melee click swings the held weapon's own combo (player/weaponRightClick.mjs): a sword's
            // three hits (two-handed in the stance), daggers' light chain or stab; empty hands punch and kick.
            const comboKind = !isMountedRef.current ? (activeWeaponPath === 'ranged' ? (isSkillStrike ? (packSkillKind || 'bowCombo') : (launchSlam || (forceBowSpirit ? 'bowCombo' : meleeVariant==='bowHeavy'?'bowHeavy':'bowQuick')))
              : !isRangedClickAttack ? (swordSkillKind||packSkillKind||launchSlam||basicMeleeKind) : null) : null;
            const montage = comboKind || (isRangedClickAttack || activeWeaponPath === 'ranged' ? 'attack' : 'kick');
            let swingAccepted = false;
            if (playerAnim?.HandleCombat) {
              // a Phantom Blade cut swings its own segment (the studio's daggerPhantom set, or the dagger's hooks)
              swingAccepted = playerAnim.HandleCombat(phantomCut?.kind || montage, {
                combo: isSkillStrike, forceBowSpirit, speed: practiceTuning?.animation ?? getAXEAttackSpeedMult(getPlayerHUD().derived),
                hitIndex: comboKind && !isSkillStrike ? undefined : pendingSkillStrike?.hitIndex ?? 0,
                heavy: /heavy_strike|crushing_blow/.test(pendingSkillStrike?.skillId || ''),
                // a Phantom Blade cut (combat/phantomBlade): its own segment, at its fitted speed
                ...(phantomCut ? { hitIndex: phantomCut.hitIndex, speed: phantomCut.speed } : {}),
                // a bow hop's own clip (player/bowManifestationRuntime.mjs): the hop of its side, then its shot in the air
                ...(bowSpiritShot?.clip ? { bowHop: bowSpiritShot.clip, releaseAt: bowSpiritShot.releaseAt } : {}),
                // a basic swing whose button is still down may be held into a charge (combat/HoldChargeRules.mjs)
                ...(!isSkillStrike && comboKind && comboKind === basicMeleeKind && meleeHold.active
                  ? { hold: true, pressedAt: meleeHold.at / 1000 } : {}),
              });
            } else {
              playOneShot(montage, 1.4);
            }
            if (phantomCut && swingAccepted) phantomBlade.started(phantomCut, playerAnim.getLastSwingSerial?.());
            // no shot, no hop: a bow shot the controller refused never moves the hero (player/bowManifestationRuntime.mjs)
            if (bowSpiritShot?.hop && !swingAccepted) bowSpirit.cancel();
            playSynchronizedSwing(activeWeaponPath, pendingSkillStrike?.skillId);
            // a bow shot draws no release streak at the hand (the owner's "white animation": BOW_SHOT_VISUALS)
            if ((activeWeaponPath !== 'ranged' || BOW_SHOT_VISUALS.releaseStreak)
              && !(/^(sword|dagger)/.test(comboKind || '') && playerAnim?.getComboState?.())) weaponTrails.emit({
              actor: model, weaponPath: activeWeaponPath,
              hitIndex: pendingSkillStrike?.hitIndex ?? 0,
              blade: weaponSummon?.isOut() ? weaponRuntime?.getBladeAnchors() : null,
            });
            // One swing, one strike. The bridge and normal enemy damage use exactly this SAME resolved
            // hitbox; a second independent raycast must not select another AI. A bow's strike resolves
            // right AFTER the shot tracer exists, so a same-frame boss/rogue hit paints that exact tracer
            // green; a basic melee swing's strike waits for that swing's contact frame (below).
            // charge: a held swing's multiplier, known when it lands (meleeChargeMultiplier); it multiplies this
            // strike only, so inside landStrike strikeMultiplier is the swing's multiplier times its charge
            const swingMultiplier = strikeMultiplier;
            // A bow arrow picked again from where and when it leaves: from a spirit, or later than its press (its shot's
            // release frame, the finisher). The target picked at the press may have died since; a spirit's arrow is uncharged.
            const aimBowFrom = (from, uncharged) => {
              let picked = selectCameraBowTarget({ camera, origin: from,
                enemies: practiceBow ? practiceTargets() : [...enemies, ...(window.__gw3dRogues || [])], bosses: practiceBow ? [] : bossEntities, maxRange: bowPveReach(),
                lockedEnemyId: lockOnTargetRef.current?.id, groundMeshes: otsCameraColliders() });
              if(practiceBow)picked=resolvePracticeBowLock(from,picked);
              return picked ? { ...picked, chargeMultiplier: uncharged ? 1 : bowShot?.multiplier || 1 } : null;
            };
            // origin / spirit: a spirit loosing an arrow, the finisher's or the one along a hop (player/bowManifestationRuntime.mjs)
            const landStrike = (charge = 1, { origin = null, spirit = false } = {}) => {
            const strikeMultiplier = swingMultiplier * Math.max(1, Number(charge) || 1);
            let attackConsumedByPriorityTarget = activeWeaponPath==='ranged'
              ? false : dispatchRogueAttack(playerDerivedRef, strikeMultiplier, bowAimTarget);
            if(activeWeaponPath==='ranged'){
              // where this arrow leaves: a spirit, the 2026-11-28 spirit that shoots for the unseen body, or the hero
              const avatarFrom = !spirit && !origin ? bowSpiritShot?.avatarOrigin?.() : null;
              const arrowFrom = origin || avatarFrom || (bowSpiritShot && !bowSpiritShot.hop ? bowSpiritShot.spot : null) || model.position;
              if(!isSkillStrike && (spirit || bowSpiritShot || bowShotWaits)) bowAimTarget = aimBowFrom(arrowFrom, spirit);
              const arrowTo = bowAimTarget?.point||cameraBowImpactPoint(camera,otsCameraColliders(),bowPveReach());
              bowVisuals.fire({origin:arrowFrom,target:arrowTo,targetEntity:bowAimTarget?.target||null});
              // the finisher's pose, and a spirit's Jade flick at its bow (the hero's own flick is the ink's usual one)
              if(avatarFrom) bowSpirit.arrowLoosed({ from: arrowFrom, toward: arrowTo, spirit: false, avatarShot: true });
              else if(bowSpiritShot || spirit) bowSpirit.arrowLoosed({ from: arrowFrom, toward: arrowTo, spirit: spirit || !bowSpiritShot.hop });
              if(!isSkillStrike&&!spirit)bowCinematic.release(performance.now(),model.position); // a basic arrow: the sequence's window
              // The hit event arrives synchronously and colors the just-fired
              // arrow. The bridge must never do its own separate target test.
              // Practice arrows are local only, even if a duel starts before a delayed release.
              if(practiceBow){
                if(!practiceAvailable())return;
                const hit=bowAimTarget?.target===bowPracticeDummy;
                const practiceStrike=hit?resolveAXEHeroStrike(getPlayerHUD().derived||playerDerivedRef.current,bowPracticeDummy.derived,{
                  skillMultiplier:strikeMultiplier,targetHp:bowPracticeDummy.maxHp,targetMaxHp:bowPracticeDummy.maxHp,
                  tier:'normal',distance:bowAimTarget.distance,isRangedAttack:true,isSkillStrike:false,
                }):null;
                const damage=practiceStrike?.kind==='hit'?applyBowImpactDamage(practiceStrike.damage,{
                  chargeMultiplier:spirit?1:bowShot?.multiplier||1,headshot:!!bowAimTarget?.headshot,pve:true,
                }):0;
                if(damage>0){bowVisuals.confirmHit(damage);if(bowAimTarget.headshot)bowVisuals.showHeadshot?.(damage);}
                else bowVisuals.confirmMiss('MISS');
                setBowPracticeStats(prev=>({hits:prev.hits+(damage>0?1:0),misses:prev.misses+(damage>0?0:1),damage:prev.damage+damage}));
                // No HP mutation, mastery/XP, kill, loot, lifesteal, shield, or network event.
                if(!spirit&&bowSpiritShot?.hop&&bowSpiritShot.spot)landStrike(1,{origin:bowSpiritShot.spot,spirit:true});
                return;
              }
              attackConsumedByPriorityTarget=dispatchRogueAttack(playerDerivedRef,strikeMultiplier,bowAimTarget);
            }
            // PvE bow target range matches the actual reticle trace. Duel
            // validation and its shorter authoritative weapon range stay as is.
            const attackRange = activeWeaponPath === 'ranged' ? bowPveReach() :
              isRangedClickAttack || pendingSkillStrike?.weaponType === 'ranged'
                ? RANGED_ATTACK_RANGE : ENEMY_ATTACK_RANGE;
            const aoeRadius = isSkillStrike && !pendingSkillStrike.soulEcho
              ? Math.max(0, Number(pendingSkillStrike.aoeRadius) || 0) : 0;
            // Ranged single shots now resolve against the same small camera
            // dot that is drawn on screen, not the old 150-degree melee fan.
            // AoE skills preserve their original multi-target rules.
            // A dagger or sword swing (owner 2026-12-06: "they hit everything in that particular radius") hits every
            // enemy in front of the hero out past an arm's length, from the feet to the head (combat/meleeSwingVolume.mjs).
            // Its contact frame, the hit roll and the damage are as before; duels keep their own rules.
            const meleeSwing = activeWeaponPath!=='ranged' && !isRangedClickAttack && aoeRadius===0 && !activeDuel
              && pendingSkillStrike?.weaponType!=='ranged'
              ? meleeSwingWeapon(styleFamily, { longBlade: isLongBlade(weaponRuntime?.getCurrent?.()) }) : null;
            const targetChoices = attackConsumedByPriorityTarget ? [] :
              activeWeaponPath==='ranged' && aoeRadius===0
              ?(bowAimTarget?[{target:bowAimTarget.target,
                distance:bowAimTarget.distance,locked:bowAimTarget.locked}]:[])
              :meleeSwing?pickMeleeSwingTargets({ enemies, bosses: bossEntities, origin: model.position,
                yaw: heroFacingYaw(model), heroHeight: window.__gw3dPlayerHeight || 1.7, weapon: meleeSwing,
                lockedEnemyId: lockOnTargetRef.current?.id || pendingSkillStrike?.targetId || null })
              :pickForwardCombatTargets({
              enemies, bosses: bossEntities, origin: model.position,
              yaw: heroFacingYaw(model), maxRange: attackRange,
              radius: aoeRadius,
              lockedEnemyId: lockOnTargetRef.current?.id || pendingSkillStrike?.targetId || null,
              allowEdgeGrace: isSkillStrike,
            });
            // A failed selection is a real MISS, not a silent shot or a
            // fabricated hit. Boss/rogue outcomes come from their bridge.
            if(activeWeaponPath==='ranged'&&aoeRadius===0&&
               !attackConsumedByPriorityTarget&&targetChoices.length===0)
              bowVisuals.confirmMiss('MISS');
            // Single-target attacks pick only the leading foe in front of the
            // model; AoE may hit up to 12 living enemies in its radius.
            // Never select a remote player in this PvE path.
            // the training dummy on the staging platform takes launches, juggles and slams too (presentation only; its own
            // hits and misses are counted as before)
            if (practiceAvailable() && (launchSlam || airJuggle.holds(bowPracticeDummy))) {
              const dummyStruck = activeWeaponPath === 'ranged' ? bowAimTarget?.target?.id === bowPracticeDummy.id
                : pickForwardCombatTargets({ enemies: practiceTargets(), origin: model.position, yaw: heroFacingYaw(model),
                  maxRange: attackRange }).length > 0;
              if (dummyStruck) juggleStruck(bowPracticeDummy);
            }
            for (const chosen of targetChoices) {
            const closestEnemy = chosen.target;
            if (enemies.includes(closestEnemy)) emitRegularBattleActivity(closestEnemy); // validated PvE target only
            const closestEnemyDist = chosen.distance;
          // One swing, one resolution (AXEStrikeRuntime; docs/game3d/BUILD_BALANCE.md): the hit roll,
          // the enemy's avoidance, crit, block, defense, and every build effect from the sheet. A
          // miss or a dodge shows MISS and spends no buff, charge or forced critical.
          const liveDerived = getPlayerHUD().derived || playerDerivedRef.current;
          const strike = closestEnemy ? resolveAXEHeroStrike(liveDerived, closestEnemy.derived, {
            skillMultiplier: strikeMultiplier, targetHp: closestEnemy.hp, targetMaxHp: closestEnemy.maxHp,
            tier: closestEnemy.isBoss ? 'boss' : closestEnemy.derived?.tier, distance: closestEnemyDist,
            chargedCritBonusPct: pendingSkillStrike?.chargedCritBonusPct || 0,
            chargedFatalBonusPct: pendingSkillStrike?.chargedFatalBonusPct || 0,
            defensePiercePct: pendingSkillStrike?.defensePiercePct || 0,
            criticalAllowed: pendingSkillStrike?.criticalAllowed !== false,
            // An attack executed while physically airborne qualifies for
            // Skyrend's aerial PvE set effect, not ordinary grounded attacks.
            isAerialAttack: !playerStateMachine.current.grounded ||
              !!pendingSkillStrike?.isAerialAttack || !!pendingSkillStrike?.aerial,
            isSkillStrike, isRangedAttack:activeWeaponPath==='ranged',
            skillFamily:isSkillStrike?skillCombatFamily(getSkillById(pendingSkillStrike?.skillId)):'single',
          }) : null;
          if (strike && strike.kind !== 'hit') {
            spawnDamageFloat(closestEnemy.id, 'MISS', { kind: 'miss' });
            recordGame3DCombatEvent('miss',null,{
              target:closestEnemy.bossName||closestEnemy.name||'Enemy',
            });
            if(activeWeaponPath==='ranged'&&aoeRadius===0)
              bowVisuals.confirmMiss(strike.kind==='dodge'?'DODGED':'MISS');
          }
          if (strike && strike.kind === 'hit') {
            // The hit, avoidance, block, crit and armor rules run ONCE before
            // archery's post-hit charge/headshot multiplier applies.
            const dmg=activeWeaponPath==='ranged'&&aoeRadius===0
              ?applyBowImpactDamage(strike.damage,{
                  chargeMultiplier:!isSkillStrike&&!spirit?bowShot?.multiplier||1:1, // a spirit's arrow is uncharged
                  headshot:!!bowAimTarget?.headshot,pve:true,
                })
              :strike.damage;
            const feedbackKind = feedbackKindFromStrike(strike);
            // The weapon's ink (vfx/sumiInk) takes the place of the older blue hit ring (owner 2026-11-28); the flinch
            // stays. A blade's ink splashes on the one struck here, an arrow's where it lands (onArrowImpact).
            const inkWeapon = isRangedClickAttack && activeWeaponPath !== 'ranged' ? null
              : inkWeaponFor({ kind: activeWeaponPath === 'ranged' ? null : comboKind, family: styleFamily });
            impactFeedback.hit(closestEnemy, {
              critical: feedbackKind === 'critical', lethal: feedbackKind === 'lethal', burst: !inkWeapon,
            });
            // Target glass is emitted below only after positive damage; keep authored swing ink unchanged.

            const activeWeaponId = getActiveWeaponId();
            reportWeaponHit({ weaponId: activeWeaponId, damage: dmg, isCrit: strike.critical, isBoss: !!closestEnemy.isBoss });
            gainAXEBuddhaEssenceExperience('strength', Math.min(8, Math.max(1, Math.ceil(dmg / 40))));
            bankAXEAscensionDamage(dmg, { maxHP: liveDerived?.maxHP || 0 }); // Defensive Nature: 20% of the blow becomes a shield

            const appliedDamage=combatSystem.applyDamage(closestEnemy, dmg, {
              sourceId: closestEnemy.id,
              sound: selectCombatImpactSound({ kind: feedbackKind, family: heldWeaponSoundFamily(), hasSound: hasCombatSound }),
              crit: !!strike.critical, lethal: !!strike.lethal,
            });
            // the launcher sends it up, the slam down; any other hit keeps a body that is up in the air (combat/airJuggle.mjs)
            if(appliedDamage>0&&inkWeapon&&activeWeaponPath!=='ranged'){
              const hitVisual={weapon:inkWeapon,target:closestEnemy,attacker:model,height:closestEnemy.isBoss?2.8:1.15,radius:closestEnemy.isBoss?1:.35};
              if(!glassStrike(hitVisual))sumiInk.strike({...hitVisual,target:closestEnemy.group,heightAboveFeet:hitVisual.height,critical:!!strike.critical});
            }
            if(appliedDamage>0&&!closestEnemy.practiceDummy)juggleStruck(closestEnemy);
            if(appliedDamage>0)recordGame3DCombatEvent('dealt',appliedDamage,{
              target:closestEnemy.bossName||closestEnemy.name||'Enemy',
            });
            if(activeWeaponPath==='ranged'&&aoeRadius===0){
              if(appliedDamage>0)bowVisuals.confirmHit(appliedDamage);
              else bowVisuals.confirmMiss('MISS');
              if(appliedDamage>0&&bowAimTarget?.headshot)bowVisuals.showHeadshot?.(appliedDamage);
            }
            // Additional cutting texture triggers only after the existing
            // combat resolver actually reduces the enemy's HP.
            if(appliedDamage>0&&activeWeaponPath!=='ranged'&&!isRangedClickAttack)
              worldSoundscape.playImpact({melee:true,critical:!!strike.critical});

            // 12-piece endgame set reward: a distinct, non-critical 12%-of-damage
            // attack event, never a multiplicative boost to the hero's stat sheet.
            // Successful PvE strikes alone trigger it; it never procs recursively.
            const echoDamage = getAXEWeaponLegacyEchoDamage(dmg, getActiveEquippedAXEWeapon());
            const echoApplied = echoDamage > 0 && closestEnemy.hp > 0
              ? combatSystem.applyDamage(closestEnemy, echoDamage, {
                  sourceId: closestEnemy.id, sound: 'enemy_hit', crit: false, lethal: false,
                })
              : 0;
            if (echoApplied > 0) {
              reportWeaponHit({ weaponId: activeWeaponId, damage: echoApplied,
                isCrit: false, isBoss: !!closestEnemy.isBoss });
            }


            // life steal (the advanced class), capped on the sheet; heals from the damage dealt
            if (strike.lifeSteal > 0) {
              const hudNow = getPlayerHUD();
              setHP(Math.min(hudNow.maxHP || 1, (hudNow.hp || 0) + strike.lifeSteal));
            }

            // Boss threat credit — feeds the boss brain's aggro table.
            if (closestEnemy.isBoss && closestEnemy.brain) {
              closestEnemy.brain.recordDamage('local_player', dmg + echoApplied);
            }
            if (closestEnemy.hp <= 0) {
              // its death and the kill's rewards: one function for a strike and an execution (combat/execution)
              defeatEnemyByPlayer(closestEnemy, {
                critical: !!strike.critical,
                killFlowEligible: !isSkillStrike || !Number(pendingSkillStrike?.aoeRadius),
              });
            }
          }
            } // each forward target (one for a basic or single strike; many for AoE and for a dagger or sword swing)
            // the spirit along a hop looses its arrow with the hero's: one more basic arrow, from where the hop began
            if (!spirit && bowSpiritShot?.hop && bowSpiritShot.spot) landStrike(1, { origin: bowSpiritShot.spot, spirit: true });
            };
            // A basic melee swing lands at its clip's contact frame: the controller's 'hit' cue carrying this
            // swing's number. A basic bow shot looses its arrow on its shot clip's release frame the same way
            // (combat/ArcheryChargeRules.mjs). Anything else, or a press that started no combo swing, lands right away.
            // (a retargeted Archer pack's step waits for its own release too: weapons/unrealComboSegments.mjs)
            // (the press may wait behind another step: a bow step queued after a dagger cut, a switch mid-combo)
            const packComboNow = playerAnim?.getComboState?.();
            // (and the bow's launcher and slam: combat/airJuggle.mjs)
            const packBowShot = ((comboKind === 'bowQuick'||comboKind==='bowHeavy')
              && /^bow(Ground|Air|Heavy|AirHeavy)$/.test((packComboNow?.queued ? packComboNow.queuedKind : packComboNow?.kind) || ''))
              || (!!launchSlam && comboKind === launchSlam && activeWeaponPath === 'ranged');
            // (a bow skill's pack move looses its arrow on its own release too, at most PACK_SKILL_RELEASE_WAIT_MS later:
            // weapons/unrealComboSegments.mjs; a dagger skill's cut lands when cast, as the sword's)
            const packBowSkill = isSkillStrike && activeWeaponPath === 'ranged' && !!packSkillKind && comboKind === packSkillKind;
            const bowShotWaits = BOW_ARROW_ON_RELEASE_FRAME && activeWeaponPath === 'ranged' && (comboKind === 'bowCombo' || packBowShot || packBowSkill);
            const contactSerial = swingAccepted && (!isSkillStrike || packBowSkill) && comboKind && (comboKind === basicMeleeKind || comboKind === launchSlam || bowShotWaits) &&
              playerAnim?.getComboState?.() ? playerAnim.getLastSwingSerial?.() : null;
            if (contactSerial) pendingMeleeContacts.push({ serial: contactSerial, at: performance.now(), land: landStrike, bow: bowShotWaits, skill: packBowSkill });
            else if (isSkillStrike || swingAccepted || !playerAnim?.HandleCombat) landStrike();
            // the finisher's spirits loose their arrows through this shot's strike, each from its own spot
            if (bowSpiritShot && (!practiceBow || swingAccepted)) bowSpirit.setVolley((from) => landStrike(1, { origin: from, spirit: true }));
            if(practiceBow&&!swingAccepted){bowSpirit.cancel();bowCinematic.reset();}
        }
      }
    }

      combatSystem.update(delta);
      tickSkillCooldowns(delta); tickLegacyAbilityCooldowns(delta); tickRegen(delta);
      tickCombatResources(delta);
      tickCompanionCooldowns(delta); tickBuffs(); tickFusion();
      applyFusionEffects(model, companionGroupRef.current, isMountedRef.current);
      if (companionAbilityPressed.current) { const abId = companionAbilityPressed.current; companionAbilityPressed.current = null; processCompanionAbilityPress({ abilityId: abId, scene, model, companionGroup: companionGroupRef.current, enemies, cachedDeathClip, companionDefId: companionDefRef.current?.id, playerXPRef, playerLevelRef, setScore, setPlayerXP, setPlayerLevel, spawnXPFloat, spawnDamageFloat, xpForLevel, awardXP, activeEffectsRef: activeEffects }); }
      processMagicCasts({ defeatEnemy: (enemy) => defeatEnemyByPlayer(enemy, { killFlowEligible: false, source: 'magic' }), delta, scene, camera, model, enemies, cachedDeathClip, companionDefId: companionDefRef.current?.id, playerXPRef, playerLevelRef, setScore, setPlayerXP, setPlayerLevel, spawnDamageFloat, spawnXPFloat, xpForLevel, awardXP, activeEffectsRef: activeEffects, lockedTargetId: lockOnTargetRef.current?.id || null, getAimColliders: otsCameraColliders, getGroundY: sampleGroundY, getPracticeTargets: practiceTargets });

      // ─── Companion auto-combat AI ───
      // Auto-attacks the player's target with off-cooldown abilities, and
      // auto-heals when the player's HP drops low or they take recent damage.
      // Uses the exact same processCompanionAbilityPress() path as manual casts.
      tickCompanionAutoCombat({
        delta, scene, model, companionGroup: companionGroupRef.current,
        enemies, cachedDeathClip,
        companionDefId: companionDefRef.current?.id,
        playerXPRef, playerLevelRef,
        setScore, setPlayerXP, setPlayerLevel,
        spawnXPFloat, spawnDamageFloat, xpForLevel, awardXP,
        activeEffectsRef: activeEffects,
        isMounted: isMountedRef.current,
      });

      // ─── Update active visual effects (lightning etc.) ───
      // A finished effect is disposed as it leaves the list: its scene objects, lights and listeners go too.
      activeEffects.current = tickActiveEffects(activeEffects.current, delta);

      // Menu transitions, death and PvP cancel held pulses immediately.
      if (window.__axeUiModalOpen || window.__axeServiceModeOpen ||
          window.__axeWorldMapOpen || window.__axePauseMenuOpen || window.__axeDialogueOpen || window.__activeDuel ||
          getPlayerHUD().hp <= 0) {
        for (const held of heldAOEKeys.values()) {
          window.dispatchEvent(new CustomEvent('axeAoeChannelStop',
            { detail: { token: held.token } }));
        }
        heldAOEKeys.clear();
      }
      // Master-rank AOE is held for 260ms to begin a real, bounded channel;
      // a quick tap still produces the original single AOE strike.
      if (!window.__activeDuel && getPlayerHUD().hp > 0 &&
          !window.__axeUiModalOpen && !window.__axeServiceModeOpen && !window.__axePauseMenuOpen && !window.__axeDialogueOpen) {
        for (const held of heldAOEKeys.values()) {
          if (!held.started && Date.now() - held.at >= AXE_AOE_CHANNEL.holdStartMs &&
              getLoadout().activeSlots[held.slotIndex] === held.skillId &&
              abilityKeyPressed.current === -1) {
            held.started = true;
            abilityKeyPressed.current = held.slotIndex;
            castInputMeta.current = { slotIndex: held.slotIndex, heldMs: 0,
              channelAOE: true, channelToken: held.token };
          }
        }
      }
            // An offensive ability against a manually clicked/middle-locked PvE
      // target may begin ONE collision-safe approach. Selection/kill never does.
      // PvP uses its existing authenticated duel movement and attack limits.
      if(abilityKeyPressed.current!==-1 && pendingAbilityApproach)
        pendingAbilityApproach=null; // a new deliberate cast cancels the old rush
      if(abilityKeyPressed.current!==-1 && model && !pendingAbilityApproach &&
         !window.__activeDuel){
        const slot=abilityKeyPressed.current;
        const skillId=getLoadout().activeSlots[slot];
        const skill=getSkillById(skillId);
        if(skill?.skill_type===SKILL_TYPE.ACTIVE_ATTACK &&
           getLoadout().cooldowns[slot]<=0 &&
           (getActiveWeaponPath()==='ranged' ||
             ['single','three_hit'].includes(skillCombatFamily(skill)))){
          const selected=selectedPvETarget();
          if(selected){
            const path=getActiveWeaponPath();
            const plan=planSelectedAbility({
              origin:model.position,
              target:{position:selected.group.position,volumes:selected.getBodyVolumes?.(),alive:selected.alive,
                dying:selected.dying,defeated:selected.defeated,
                visible:selected.group.visible},
              weaponPath:path,meleeReach:ENEMY_ATTACK_RANGE-.15,mounted:isMountedRef.current,
            });
            if(plan.kind==='out_of_range'||plan.kind==='mounted'){
              abilityKeyPressed.current=-1;
              castInputMeta.current=null;
              showCombatNotice(path==='ranged'?'Bow ability target exceeds 40m':
                plan.kind==='mounted'?'Dismount to rush with melee ability':
                'Melee ability target exceeds 30m');
            }else if(plan.kind==='approach'){
              clickToMove.cancel('ability_approach');
              pendingAbilityApproach={slotIndex:slot,targetId:selected.id,
                inputMeta:castInputMeta.current||{heldMs:0},
                deadline:Date.now()+SELECTED_ABILITY_RANGES.approachSeconds*1000};
              abilityKeyPressed.current=-1;
              castInputMeta.current=null;
              showCombatNotice('Approaching selected target · ability queued');
            }
          }
        }
      }
      // ─── Ability firing (1..8 keys) ───
      // NEW PIPELINE: Input → loadoutStore → skillExecutor (validates weapon
      // lock, runs buff/attack via the new system). Falls back to the LEGACY
      // targeted-ability path ONLY for skills not yet in the new registry
      // (lightning_strike, shadow_teleport, frost_tornado — kept verbatim).
      if (abilityKeyPressed.current !== -1 && model) {
        const slotIndex = abilityKeyPressed.current; abilityKeyPressed.current = -1;
        const inputMeta = castInputMeta.current?.slotIndex === slotIndex
          ? castInputMeta.current : { heldMs: 0 };
        castInputMeta.current = null;
        const loadout = getLoadout();
        const newSkillId = loadout.activeSlots[slotIndex];
        const newCooldown = loadout.cooldowns[slotIndex];

        // Try new system first.
        if (newSkillId && newCooldown <= 0) {
          const skill = getSkillById(newSkillId);
          const activeDuel = typeof window !== 'undefined' ? window.__activeDuel : null;
          let canCast = true;

          // In PvP, every offensive weapon skill is single-target and requires
          // the opponent to be explicitly locked and inside that weapon's range.
          // Self buffs remain self-cast and do not require a target.
          if (activeDuel && skill?.skill_type === SKILL_TYPE.ACTIVE_ATTACK) {
            const weaponPath = getActiveWeaponPath();
            const pvpCheck = validateLockedPvpTarget({
              attackerPosition: model.position,
              lockedTarget: lockOnTargetRef.current,
              activeDuel,
              weaponPath,
            });
            canCast = pvpCheck.ok;
            if (!canCast) showCombatNotice(pvpFailureMessage(pvpCheck, weaponPath));
          }

          if (canCast) {
            const chain = chargedFinisherWindow && canAcceptFinisherChain(
              chargedFinisherWindow, Date.now(), skill,
              lockOnTargetRef.current?.id || null,
            ) ? chargedFinisherWindow : null;
            // One unique receipt per cast, shared by its scheduled hit events.
            // No sensitive stats, claimed mastery, or client multiplier sent
            // to the duel server to register the cast.
            const duelCastId = activeDuel && skill?.skill_type === 'ACTIVE_ATTACK'
              ? `axe${Date.now().toString(36)}_${Math.random().toString(36).slice(2,12)}`
              : null;
            const counterCastAt = Date.now();
            const killOffer = !activeDuel && inputMeta.counterOpportunityId
              ? killFlowCounter.peek(counterCastAt) : null;
            const nextCounterTarget = killOffer && enemies.find(target =>
              target.id === killOffer.targetId);
            const counterReady = isKillFlowCastEligible({
              opportunity: killOffer, opportunityId: inputMeta.counterOpportunityId,
              target: nextCounterTarget, lockedTarget: lockOnTargetRef.current,
              origin: model?.position, family: skillCombatFamily(skill),
              now: counterCastAt, maxRange: ENEMY_ATTACK_RANGE + 0.5,
              pvp: !!activeDuel, playerAlive: getPlayerHUD().hp > 0,
            });
            const result = castSkill(newSkillId, { // at the skill's mastery level (skillMasteryStore)
              maxHP: getHUDForSkill().maxHP || 100,
              slotIndex,
              targetId: lockOnTargetRef.current?.id || null,
              castId: duelCastId,
              heldMs: inputMeta.heldMs,
              counterInstant: counterReady,
              channelAOE: !activeDuel && inputMeta.channelAOE === true,
              channelToken: inputMeta.channelToken || null,
              isPvp: !!activeDuel,
              specializationId: getActiveCharacter()?.combatSpecialization || 'standard',
              chainFrom: chain?.skillId || null,
              chainReadyAtMs: chain?.finalHitAtMs || null,
              // The world owns its combat ledger. Other standalone skill callers
              // retain their old behavior until they opt into this gate.
              canSpendCombatResource,
              spendCombatResource,
            });
            if (result.ok) {
              if (activeDuel && newSkillId === 'aegis_shield') {
                window.dispatchEvent(new CustomEvent('axeDuelShieldCast', {
                  detail: { duelId: activeDuel.duelId },
                }));
              }
              if (duelCastId) window.dispatchEvent(new CustomEvent('axeDuelSkillCast', {
                detail: { castId: duelCastId, skillId: newSkillId,
                  chargeId: inputMeta.chargeId || null,
                  chainFromCastId: chain?.castId || null,
                  weaponPath: getActiveWeaponPath(), duelId: activeDuel.duelId },
              }));
              if (chain) chargedFinisherWindow = null;
              if (counterReady) {
                const consumed = killFlowCounter.consume({
                  opportunityId: killOffer.id, targetId: nextCounterTarget.id,
                  family: skillCombatFamily(skill), now: counterCastAt,
                  inRange: counterReady, targetAlive: nextCounterTarget.alive === true,
                  pvp: !!activeDuel,
                });
                if (consumed) {
                  showCombatNotice('KILL FLOW · Instant charged ' +
                    (skillCombatFamily(skill) === 'single' ? 'Single' : 'Three-Hit'));
                }
              }
              startSkillCooldown(slotIndex);
              // Current Game 3D skills do not all report a live Chi balance.
              // A successful combat skill cast therefore counts as spiritual
              // activity even for builds whose Chi display is capacity-only.
              gainAXEBuddhaEssenceExperience('spirit', 3);
            }
          }
        }

        // Legacy targeted abilities still live on abilityStore for now.
        const abState = getAbilityState();
        const entry = abState.equipped[slotIndex]; const cooldownLeft = abState.cooldowns[slotIndex];
        if (entry && cooldownLeft <= 0 && !newSkillId) {
          const abId = typeof entry === 'string' ? entry : entry.id;
          const ab = ABILITY_DEFINITIONS.find((a) => a.id === abId);
          const target = abState.target;
          if (ab && target) {
            const activeDuel = typeof window !== 'undefined' ? window.__activeDuel : null;

            if (activeDuel) {
              const weaponPath = getActiveWeaponPath();
              const pvpCheck = validateLockedPvpTarget({
                attackerPosition: model.position,
                lockedTarget: lockOnTargetRef.current,
                activeDuel,
                weaponPath,
              });

              if (!pvpCheck.ok) {
                showCombatNotice(pvpFailureMessage(pvpCheck, weaponPath));
              } else {
                // Legacy abilities also use the shared one-cast resource budget.
                const paid = spendCombatResource('skill', { skill_type: 'ACTIVE_ATTACK', hit_count: 1 });
                if (!paid.ok) {
                  showCombatNotice(paid.reason === 'not_enough_will' ? 'Not enough Will' : 'Not enough stamina');
                } else {
                // Legacy PvP abilities are converted to one locked-target hit.
                // Their old enemy AOE/nearest-target paths never execute in PvP.
                startLegacyAbilityCooldown(slotIndex);
                window.dispatchEvent(new CustomEvent('duelAttack', {
                  detail: {
                    targetPlayerId: pvpCheck.targetId,
                    lockedTargetId: lockOnTargetRef.current?.id || null,
                    distance: pvpCheck.distance,
                    weaponPath,
                    impactVisual:impactSnapshot(inkWeaponFor({family:inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon())}),pvpCheck.targetId),
                    damageOverride: Math.max(1, Number(ab.pvpDamage || ab.damage || 10)),
                    source: 'ability',
                    abilityId: ab.id,
                  },
                }));
                }
              }
            } else {
              const paid = spendCombatResource('skill', { skill_type: 'ACTIVE_ATTACK', hit_count: 1 });
              if (!paid.ok) {
                showCombatNotice(paid.reason === 'not_enough_will' ? 'Not enough Will' : 'Not enough stamina');
              } else {
              startLegacyAbilityCooldown(slotIndex);
              castLegacyTargetedAbility({
                ab, target, enemies, scene, model,
                activeEffectsRef: activeEffects,
                playActionSound, spawnDamageFloat, spawnXPFloat,
                getPlayerHUD, playerDerivedRef, cachedDeathClip,
                companionDefRef, reportEnemyKill, QUESTS,
                setScore, setPlayerXP, setPlayerLevel, awardXP,
                playerXPRef, playerLevelRef, xpForLevel,
                clearTarget, updateTargetHP, getAbilityState,
              });
              }
            }
          }
        }
      }

      // ─── Project enemy world positions → screen-space for HP bars (throttled) ───
      uiFrameCounter++;
      // The HUD radar tracks ACTUAL living dungeon actors, not a static spawn
      // plan. Throttle snapshots independently of the combat/AI frame loop.
      if((region===LUNAR_CAVE_REGION||region===ASTRAL_DUNGEON_REGION) && performance.now()-lastDungeonMapSync>=220){
        lastDungeonMapSync=performance.now();
        publishLunarCaveMapEnemies(enemies.filter(e=>e.alive&&!e.dying&&e.group).map(e=>({
          id:e.id,x:e.group.position.x,z:e.group.position.z,level:e.level,
          tier:e.tier,name:e.bossName||'Dungeon monster',
        })));
      }
      if(region==='wolfveil' && performance.now()-lastWolfveilMapSync>=220){
        lastWolfveilMapSync=performance.now();
        const liveOf = (actor, extra) => actor?.group ? {
          id: actor.id, name: extra.name, x: actor.group.position.x,
          y: actor.group.position.y, z: actor.group.position.z,
          level: actor.level ?? null, tier: extra.tier, alive: actor.alive !== false && !actor.dying,
        } : null;
        publishWolfveilLiveMap({
          enemies: [
            ...enemies.filter(e => e.alive && !e.dying && e.group).map(e => liveOf(e, {
              name: e.bossName || (e.tier ? e.tier + ' enemy' : 'Enemy'), tier: e.tier || 'normal',
            })),
            ...bossEntities.filter(b => b && b.alive !== false && !b.dying && b.group).map(b => liveOf(b, {
              name: b.encounterName || b.bossName || 'Boss', tier: 'boss',
            })),
          ].filter(Boolean).filter((entry, index, list) => list.findIndex(other => other.id === entry.id) === index),
          npcs: questNPCs.filter(n => n.group).map(n => liveOf(n, { name: n.name || 'Quest NPC', tier: 'npc' })),
        });
      }
      // The Fallen Sky map (hud/fallenSkyMapLayouts.mjs): every living monster of the atlas, its sky lands and cave, the
      // vortex dungeons and the raids, wherever it was spawned from, and the player's height (which map is shown).
      if((fallenSkyPlayWorld||fs2DungeonRegion) && performance.now()-lastFallenSkyMapSync>=250){
        lastFallenSkyMapSync=performance.now();
        const at=modelRef.current?.position;
        const dot=(e,name,tier)=>e?.group?{id:e.id,name,x:e.group.position.x,y:e.group.position.y,z:e.group.position.z,
          level:e.level??null,tier}:null;
        publishFallenSkyLiveMap({
          region,player:at?{x:at.x,y:at.y,z:at.z}:null,
          enemies:[
            ...enemies.filter(e=>e.alive&&!e.dying).map(e=>dot(e,e.bossName||e.name||'Monster',e.tier||'normal')),
            ...bossEntities.filter(b=>b&&b.alive!==false&&!b.dying).map(b=>dot(b,b.encounterName||b.bossName||'Boss','boss')),
          ].filter((e,i,list)=>e&&list.findIndex(o=>o&&o.id===e.id)===i),
          npcs:questNPCs.filter(n=>n.group).map(n=>dot(n,n.name||'Quest NPC','npc')).filter(Boolean),
        });
      }
      if (uiFrameCounter % 3 === 0) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const ui = [];
        const tmpVec = new THREE.Vector3();
        // the overhead marker only near the hero (owner 2026-12-06), over the top of each body (measured once)
        const viewer = modelRef.current?.position || camera.position;
        const measureHead = (e) => { hpHeadBox.setFromObject(e.group); return hpHeadBox.isEmpty() ? NaN : hpHeadBox.max.y - e.group.position.y; };
        [...enemies,...practiceTargets()].forEach((enemy) => {
          if (!enemy.alive || enemy.dying || !enemy.group) return;
          if (!npcsVisible && !enemy.isBoss && !enemy.practiceDummy && !enemy.ownerMonster) return;
          const boss = !!enemy.isBoss || enemy.tier === 'miniBoss' || enemy.tier === 'boss';
          const shown = enemyHpMarkerVisibility(Math.hypot(enemy.group.position.x - viewer.x, enemy.group.position.y - viewer.y,
            enemy.group.position.z - viewer.z), { boss, engaged: !!enemy.target || enemy.hp < enemy.maxHp });
          if (!shown) return;
          tmpVec.set(enemy.group.position.x, enemy.group.position.y + enemyHeadHeight(enemy, measureHead), enemy.group.position.z);
          tmpVec.project(camera);
          const inView = tmpVec.z > -1 && tmpVec.z < 1 && Math.abs(tmpVec.x) < 1.2 && Math.abs(tmpVec.y) < 1.2;
          if (!inView) return;
          ui.push({
            id: enemy.id,
            x: (tmpVec.x * 0.5 + 0.5) * w,
            y: (-tmpVec.y * 0.5 + 0.5) * h,
            hp: enemy.hp,
            maxHp: enemy.maxHp,
            level: enemy.level,
            name: enemy.practiceDummy ? enemy.name : enemy.bossName || (enemy.tier ? `${enemy.tier.charAt(0).toUpperCase() + enemy.tier.slice(1)} Enemy` : 'Enemy'),
            tier: enemy.tier || null, opacity: shown.opacity, scale: shown.scale,
          });
        });
        setEnemiesUI(ui);

        // Prefer an active dungeon boss for the floating boss HUD while inside
        // a dungeon; otherwise preserve the original world-boss HUD behavior.
        const dungeonBossForUI = bossEntities.find((b) =>
          b?.dungeonBoss && b.alive && !b.dying && !b.defeated && b.group?.visible
        );
        const encounterId=bossEncounter.getState().bossId;
        const engagedBoss=bossEntities.find(b=>b.id===encounterId &&
          b.alive && !b.dying && !b.defeated);
        const nearestBoss=bossEntities
          .filter(b=>b.alive&&!b.dying&&!b.defeated&&b.group?.visible)
          .sort((a,b)=>{
            const p=model?.position||{x:0,z:0};
            const da=Math.hypot(a.group.position.x-p.x,a.group.position.z-p.z);
            const db=Math.hypot(b.group.position.x-p.x,b.group.position.z-p.z);
            return da-db;
          })[0];
        const projectedBossHead = projectBossHead(
          dungeonBossForUI||engagedBoss||nearestBoss,camera,w,h);
        setBossHeadUI(projectedBossHead);
        // Only evaluate already-projected visible combatants every third
        // HUD frame; this avoids additional 3D projections on the render path.
        staminaOccludedByEnemy = staminaOverlapsEnemy({
          screenVisible:hudProjection.z>=-1 && hudProjection.z<=1,
          screenX:(hudProjection.x+1)*50,
          screenY:(1-hudProjection.y)*50,
        }, projectedBossHead ? [...ui,projectedBossHead] : ui, w, h);

        // ─── Project quest NPC heads → screen-space for floating "QUEST" labels ───
        const qs = getQuestState();
        const lvl = playerLevelStateRef.current;
        const qUI = [];
        if (bossEncounter.isNPCSuppressed() || !npcsVisible) { setQuestNPCsUI([]); } else
        questNPCs.forEach((qn) => {
          if (!qn.group) return;
          // Same choice as E-interaction; check all objectives, flags and
          // prerequisites before drawing a marker. No client reward or claim.
          const handoff = getAXENPCQuestHandoff({
            npcId: qn.id,
            playerLevel: lvl,
            questState: qs,
            factionId: getActiveCharacter()?.factionId || null,
          });
          const status = handoff.mode === 'offer' ? 'available' : handoff.mode;
          if (!status) return;
          tmpVec.set(qn.group.position.x, qn.group.position.y + 2.4, qn.group.position.z);
          tmpVec.project(camera);
          const inView = tmpVec.z > -1 && tmpVec.z < 1 && Math.abs(tmpVec.x) < 1.2 && Math.abs(tmpVec.y) < 1.2;
          if (!inView) return;
          qUI.push({
            id: qn.id,
            x: (tmpVec.x * 0.5 + 0.5) * w,
            y: (-tmpVec.y * 0.5 + 0.5) * h,
            status,
          });
        });
        setQuestNPCsUI(qUI);

        // ─── Sync live target HP to abilityStore ───
        const currentTarget = getAbilityState().target;
        if (currentTarget) {
          const te = [...enemies,...practiceTargets()].find((e) => e.id === currentTarget.id);
          if (te && te.alive && !te.dying) {
            updateTargetHP(te.id, Math.max(0, te.hp));
          } else if (!te || !te.alive || te.dying) {
            clearTarget();
          }
        }

        // ─── Project floating damage / XP numbers to screen space ───
        const nowMs = performance.now();
        // Drop expired floats (>1.1s)
        floatsRef.current = floatsRef.current.filter((f) => nowMs - f.born < 1100);
        const projected = [];
        floatsRef.current.forEach((f) => {
          let wx, wy, wz;
          if (f.worldAnchor) {
            ({ x: wx, y: wy, z: wz } = f.worldAnchor);
          } else if (f.enemyId === 'player') {
            wx = model.position.x;
            wy = model.position.y + 2.6;
            wz = model.position.z;
          } else {
            const en = enemies.find((e) => e.id === f.enemyId) || practiceTargets().find((e) => e.id === f.enemyId);
            if (!en || !en.group) return;
            wx = en.group.position.x;
            wy = en.group.position.y + 2.4;
            wz = en.group.position.z;
          }
          tmpVec.set(wx, wy, wz);
          tmpVec.project(camera);
          if (tmpVec.z < -1 || tmpVec.z > 1) return;
          projected.push({
            id: f.id,
            x: (tmpVec.x * 0.5 + 0.5) * w,
            y: (-tmpVec.y * 0.5 + 0.5) * h,
            value: f.value,
            type: f.type,
            kind: f.kind,
            hits: f.hits,
            born: f.born,
          });
        });
        setFloats(projected);

        const cg = companionGroupRef.current;
        const cs = companionStatsRef.current;
        if (cg) { window.__localCompanionPos = { x: cg.position.x, y: cg.position.y, z: cg.position.z, yaw: cg.rotation.y }; }
        if (cg && cs && !isMountedRef.current && npcsVisible) {
          tmpVec.set(cg.position.x, cg.position.y + 2.4, cg.position.z); tmpVec.project(camera);
          const iv = tmpVec.z > -1 && tmpVec.z < 1 && Math.abs(tmpVec.x) < 1.2 && Math.abs(tmpVec.y) < 1.2;
          setCompanionUI(iv ? { x: (tmpVec.x * 0.5 + 0.5) * w, y: (-tmpVec.y * 0.5 + 0.5) * h, hp: cs.hp, maxHp: cs.maxHp, level: cs.level } : null);
        } else { setCompanionUI(null); }

        // Project player head → screen for floating name tag
        if (model && !isMountedRef.current) {
          tmpVec.set(model.position.x, model.position.y + 2.6, model.position.z); tmpVec.project(camera);
          const ivP = tmpVec.z > -1 && tmpVec.z < 1 && Math.abs(tmpVec.x) < 1.2 && Math.abs(tmpVec.y) < 1.2;
          setPlayerNameUI(ivP ? { x: (tmpVec.x * 0.5 + 0.5) * w, y: (-tmpVec.y * 0.5 + 0.5) * h } : null);
        } else { setPlayerNameUI(null); }
        // Project remote-player heads → mic icons + capture feet projections for duel markers
        const rmUI = []; const rmFeet = {};
        const rm = remoteManagerRef.current?.getRemotes?.();
        if (rm) rm.forEach((r, pid) => {
          if (!r.group) return;
          tmpVec.set(r.group.position.x, r.group.position.y + 2.6, r.group.position.z); tmpVec.project(camera);
          if (tmpVec.z > -1 && tmpVec.z < 1 && Math.abs(tmpVec.x) < 1.2 && Math.abs(tmpVec.y) < 1.2) rmUI.push({ id: pid, x: (tmpVec.x * 0.5 + 0.5) * w, y: (-tmpVec.y * 0.5 + 0.5) * h });
          tmpVec.set(r.group.position.x, r.group.position.y + 0.05, r.group.position.z); tmpVec.project(camera);
          if (tmpVec.z > -1 && tmpVec.z < 1) rmFeet[pid] = { x: (tmpVec.x * 0.5 + 0.5) * w, y: (-tmpVec.y * 0.5 + 0.5) * h };
        });
        setRemoteMicUI(rmUI);
        let lf = null; if (model) { tmpVec.set(model.position.x, model.position.y + 0.05, model.position.z); tmpVec.project(camera); if (tmpVec.z > -1 && tmpVec.z < 1) lf = { x: (tmpVec.x * 0.5 + 0.5) * w, y: (-tmpVec.y * 0.5 + 0.5) * h }; }
        window.__duelFeetPositions = { local: lf, remotes: rmFeet };

        // Sync live boss state → bossStore
        bossEntities.forEach((b) => { updateBoss(b.id, { x: b.group.position.x, z: b.group.position.z, hp: Math.max(0, b.hp), maxHp: b.maxHp, alive: b.alive && !b.dying }); });
      }

      impactFeedback.update(delta, camera); // short-lived presentation only
      duelDefenseFeedback.update(delta, camera); // confirmed PvP defense only
      weaponTrails.update(delta); // after the normal character pose
      glassImpact.update(delta);
      sumiInk.update(delta); // the strokes follow the posed blades
      seraphicCapeRuntime?.update(delta);
      avatarDrawCalls?.update(); // after everything that poses the avatar this frame
      // Light bone gestures run after the base animation pose, with no input lock.
      echoGestureRuntime.update();
      momentGestures.update();
      gliderProp.update({ open: playerGlide.isGliding(), model, bank: playerGlide.bank(), dt: delta }); // in the hands
      // A real inventory-backed GLB bow follows the active Adam/Eve hand.
      // It yields to the existing mounted weapon renderer when riding.
      if (model && heldBowPlayer !== model) {
        heldBowPresentation?.dispose();
        heldBowPlayer = model;
        heldBowPresentation = createEquippedBowGLBPresentation({
          player: model, bodyHeight: window.__gw3dPlayerHeight || 1.7,
        });
      }
      heldBowPresentation?.update({
        item: getActiveEquippedAXEWeapon(),
        mounted: !!isMountedRef.current,
        state: playerAnim?.getCurrent?.(),
        aiming: !!playerAnim?.getIsAiming?.(),
      });
      // Seat and hand constraints win over base clips, gestures and recoil.
      if (isMountedRef.current && model && companionGroupRef.current) {
        if (mountedRiderPlayer !== model || mountedRiderMount !== companionGroupRef.current) {
          mountedWeapon?.dispose();
          mountedRider?.restore();
          mountedRiderPlayer = model;
          mountedRiderMount = companionGroupRef.current;
          mountedRider = createMountedRiderPose({ player: model,
            mount: mountedRiderMount, definition: companionDefRef.current });
          mountedWeapon = createMountedWeaponPresentation({ player: model });
        }
        mountedAttackSeconds = Math.max(0, mountedAttackSeconds - delta);
        // A drawn weapon pack weapon is carried: the reins in one hand, the weapon out at the other's side
        // (daggers: a dagger in the reins hand too). Bows are held in the left hand, so the right takes the reins.
        const ridingFamily = inferAXEMasteryWeaponId(getActiveEquippedAXEWeapon());
        const ridingHands = ['pack', 'daggers'].includes(weaponSummon?.getVisual()?.type) ? weaponRuntime?.getHands?.() || [] : [];
        const ridingRoots = weaponRuntime?.getRoots?.() || [];
        const hold = ridingHands.length ? {
          family: ridingFamily,
          reins: ridingFamily === 'dual_blades' || ridingHands.every((h) => h.side === 'left') ? 'Right' : 'Left',
          weapons: ridingHands.map((h) => ({ side: h.side === 'left' ? 'Left' : 'Right', root: ridingRoots.find((r) => r.parent === h.handBone) || null })),
        } : null;
        mountedRider.update({ weaponHand: mountedAttackSeconds > 0, hold });
        // Other weapons (no pack model) still appear in the riding hand while attacking.
        const equippedWeapon = !hold && mountedAttackSeconds > 0 ? getActiveEquippedAXEWeapon() : null;
        mountedWeapon.update({ item: equippedWeapon,
          family: inferAXEMasteryWeaponId(equippedWeapon) });
        // A weapon appearing in the riding hand pours together like the on-foot summon.
        const mountedWeaponObject = mountedWeapon.getStatus?.().object || null;
        if (mountedWeaponObject && mountedWeaponObject !== lastMountedWeaponObject)
          weaponSummon?.constructOn(mountedWeaponObject, inferAXEMasteryWeaponId(equippedWeapon) === 'bow' ? 'bow' : 'blade');
        lastMountedWeaponObject = mountedWeaponObject;
        mountAppearanceSeconds = Math.max(0, mountAppearanceSeconds - delta);
        if (!dodgeVanish.active || !dodgeVanish.hideModel) model.visible = mountAppearanceSeconds === 0;
      } else if (mountedRider) {
        restoreMountedRider();
      }
      waterContact?.update(delta,modelRef.current?.position,envSystem.getState());
      // Spatial ambience follows world metres, not terrain tiles. Each track
      // fades separately and remembers its playback position if inaudible.
      const soundPos=modelRef.current?.position;
      if(soundPos){
        if(region==='wolfveil'){
          // The actual Wolfveil river is authored at local Z; only once add
          // the existing +70 world transform used by the visible river mesh.
          const riverRaw=wolfveilDistanceToRiver(soundPos.x,soundPos.z-70),riverDistance=Math.max(0,riverRaw-10);
          worldSoundscape.setBed('ambience_water_flow',{ // half the old level on the bank, up to 20% more once in the water
            distance:riverDistance,near:3,far:105,power:1.7,volume:.325*(1+.2*Math.max(0,Math.min(1,(12-riverRaw)/7))),
            policy:'duck',duckVolume:.75,fadeSeconds:.65,
          });
          const waterfallDistance=Math.hypot(
            soundPos.x-LUNAR_CAVE_ENTRANCE.x,soundPos.z-LUNAR_CAVE_ENTRANCE.z);
          worldSoundscape.setBed('ambience_waterfall',{
            distance:waterfallDistance,near:10,far:105,volume:.24,
            policy:'duck',duckVolume:.75,fadeSeconds:.9,
          });
          // Wind / non-combat world beds pause during battle then resume at
          // their preserved currentTime, like the existing music transport.
          worldSoundscape.setBed('ambience_wind',{
            volume:.035,policy:'pause',fadeSeconds:1.3,
          });
        }else if(region===LUNAR_CAVE_REGION){
          const lakeDistance=Math.hypot(
            soundPos.x-LUNAR_CAVE_WATER_END.x,soundPos.z-LUNAR_CAVE_WATER_END.z);
          worldSoundscape.setBed('ambience_water_flow',{
            distance:lakeDistance,near:6,far:105,volume:.52,
            policy:'duck',duckVolume:.72,fadeSeconds:.8,
          });
          worldSoundscape.setBed('ambience_cave_drips',{
            distance:lakeDistance,near:8,far:90,volume:.38,
            policy:'duck',duckVolume:.75,fadeSeconds:1.1,
          });
          worldSoundscape.setBed('ambience_cave',{
            volume:.25,policy:'pause',fadeSeconds:1.2,
          });
        }
        setOutdoorNatureBed(worldSoundscape,region); // Wolfveil + forest: calm nature bed
        // The atlas: the same calm nature bed (birds), by the land (woods and meadows full, desert and snow sparse),
        // near the ground only and never above the clouds.
        if(natureIndex&&atlasHearing){
          const groundHere=fallenSkyRuntime.world.getTerrainHeight(soundPos.x,soundPos.z);
          worldSoundscape.setBed('ambience_nature',{volume:.05*(BIOME_BIRDS[atlasBiomeAt(soundPos.x,soundPos.z,groundHere)]??.6)*atlasHearing.birds,
            policy:'pause',fadeSeconds:1.6});
        }
      }
      if(natureDirector)updateNatureAudio(delta);
      worldSoundscape.update(delta,{inCombat:isInCombat(),muted:entryModeRef.current});
      // Fused characters' faces follow the moment: fierce in combat, relaxed (still blinking) otherwise.
      const playerFace=faceMoodsFor(modelRef.current);
      if(playerFace){const fighting=isInCombat();playerFace.setMood(fighting?'fierce':'neutral',fighting?.85:1);playerFace.update(Math.min(delta,.1));}
      const activeCamera=window.__axeTileInspectionCamera?.worldId === 'game3d'
        ? window.__axeTileInspectionCamera.camera : camera;
      atlasStorms?.update(delta,activeCamera,modelRef.current?.position,{draw:renderThisFrame});
      // After movement and avatar pose: the authored wearables follow the real body.
      const wingHero = modelRef.current?.position;
      haloVisualRuntime?.update?.(delta,{flightMode:authoredWingFlightMode(window.__gw3dAirFlightMode,{
        gliding:playerGlide.isGliding(),lifting:playerGlide.isWindLifting(),
      }),localWingCamera:entryModeRef.current||!wingHero?null:{
        aiming:!!(otsAim.current.aiming||heldBow.active||playerAnim?.getIsAiming?.()||playerAnim?.getBowDrawing?.()),
        attacking:!!(attackPressed.current||playerAttackCooldown.current>0||playerAnim?.isAttackingForJump?.()||
          playerAnim?.getComboState?.()||phantomBlade.isActive()||bowSpirit.hopping()||execution.isActive()||
          mountedAttackSeconds>0||chargedKeys.size||heldAOEKeys.size||performance.now()<wingCastUntil),
        zoomDistance:orbit.current.distance,
        cameraDistance:Math.hypot(activeCamera.position.x-wingHero.x,activeCamera.position.y-wingHero.y-1.2,activeCamera.position.z-wingHero.z),
      }});
      if(renderThisFrame)drawWorld(activeCamera,renderNow);
    };
    animate();

    // Actual canvas container dimensions, not the screen's physical pixel
    // resolution. Keeping camera aspect in CSS space prevents stretching and
    // ensures mouse aiming and projected HUD positions stay aligned.
    // A resize clears the canvas, and every resize path runs after this frame was drawn: the
    // ResizeObserver below, display-setting events and the resolution governor's own animation-frame
    // tick (AdaptiveGraphics.mjs, via window.__gw3dRedraw). The browser would then show the cleared
    // canvas, a black frame. Draw the frame again at the new size instead.
    redrawAfterResize = () => {
      try {
        const activeCamera=window.__axeTileInspectionCamera?.worldId === 'game3d'
          ? window.__axeTileInspectionCamera.camera : camera;
        inkLook.render(scene,activeCamera);
      } catch { /* the next frame draws as usual */ }
    };
    const redrawHook = () => redrawAfterResize();
    window.__gw3dRedraw = redrawHook;
    let lastCSSWidth=w0,lastCSSHeight=h0;
    const handleResize = () => {
      const width=Math.round(container.clientWidth);
      const height=Math.round(container.clientHeight);
      if(!width||!height||(width===lastCSSWidth&&height===lastCSSHeight))return;
      lastCSSWidth=width;lastCSSHeight=height;
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
      renderer.setSize(width,height,false); // Never overwrite canvas width:100%;height:100%.
      if(window.__axe3dCloneGovernor?.syncViewport)
        window.__axe3dCloneGovernor.syncViewport();
      else onDisplayResolution();
      inkLook.setSize();
      redrawAfterResize();
    };
    const canvasResizeObserver=typeof ResizeObserver!=='undefined'
      ?new ResizeObserver(handleResize):null;
    canvasResizeObserver?.observe(container);
    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      if (window.__gw3dRedraw === redrawHook) window.__gw3dRedraw = null;
      redrawAfterResize = () => {};
      flushCheckpoint();
      window.removeEventListener('pagehide', flushCheckpoint);
      window.removeEventListener('game3dCheckpointFlush', flushCheckpoint);
      checkpointTeleporterRef.current = null;
      heldBowPresentation?.dispose();
      heldBowPresentation = null;
      heldBowPlayer = null;
      weaponEnchantVfx?.dispose();
      weaponEnchantVfx = null;
      enchantPercentCache?.dispose();
      enchantPercentCache = null;
      if (window.__game3dWeaponEnchantVfx) delete window.__game3dWeaponEnchantVfx;
      weaponSummon?.dispose();
      weaponSummon = null;
      weaponCombos = null;
      weaponRuntime?.dispose();
      weaponRuntime = null;
      restoreMountedRider();
      companionAssetDisposed = true;
      companionSecondaryRig?.dispose();
      companionSecondaryRig=null;
      companionCameraFade?.dispose();
      companionCameraFade=null;
      ++companionAssetVersion;
      unsubCompanionAsset();
      container.removeEventListener('pointerdown',unlockWorldSound);
      window.removeEventListener('keydown',unlockWorldSound);
      worldSoundscape?.dispose?.();
      gameEventSounds?.dispose?.();
      if(region===LUNAR_CAVE_REGION||region===ASTRAL_DUNGEON_REGION) clearLunarCaveMapEnemies();
      clearWolfveilLiveMap();
      clearFallenSkyLiveMap();
      window.removeEventListener('echoGestureObserved', onEchoGestureObserved);
      window.removeEventListener('axeChargedFinisherWindow', onChargedFinisherWindow);
      chargedKeys.clear();
      echoGestureRuntime?.dispose?.();
      stationRuntime?.dispose?.();
      impactFeedback?.dispose?.();
      window.removeEventListener('axeDuelDefenseResolved', onDuelDefenseResolved);
      duelDefenseFeedback?.dispose?.();
      if(window.__gw3dBowOccluders===bowOccluders)
        window.__gw3dBowOccluders=null;
      window.removeEventListener('game3dVerifiedBowHit',onBowVerifiedHit);
      window.removeEventListener('game3dVerifiedBowMiss',onBowVerifiedMiss);
      if(window.__axe3dBowShotStats===bowVisuals.stats)window.__axe3dBowShotStats=null;
      if(window.__fallenSkyBowCinematic===bowCinematic)window.__fallenSkyBowCinematic=null;
      bowVisuals?.dispose?.();
      weaponTrails?.dispose?.();
      phantomBlade?.dispose?.();
      if (window.__gw3dPhantomBlade === phantomBlade) window.__gw3dPhantomBlade = null;
      stopSumiInkHits();
      glassImpact.dispose();cutDirection.reset();
      sumiInk?.dispose?.();
      enemyTelegraphs?.dispose?.();
      avatarLoadDisposed=true;
      avatarSwapSeq++;
      if (swapPlayerAvatarRef.current === swapPlayerAvatar) swapPlayerAvatarRef.current = null;
      creatureSource?.dispose?.();
      wolfveilEnemySource?.dispose();
      seraphicCapeRuntime?.dispose?.(); seraphicCapeRuntime = null;
      haloVisualRuntime?.dispose?.();
      haloVisualRuntime = null;
      fusionVisualRuntime?.dispose?.();
      fusionVisualRuntime = null;
      ascensionVisualRuntime?.dispose?.();
      ascensionVisualRuntime = null;
      ascendedGearVisualRuntime?.dispose?.();
      ascendedGearVisualRuntime = null;
      armorEquipSync?.dispose();
      armorEquipSync = null;
      avatarDrawCalls?.dispose();
      if (window.__gw3dAvatarDrawCalls === avatarDrawCalls) window.__gw3dAvatarDrawCalls = null;
      avatarDrawCalls = null;
      modelRef.current = null;
      // Mark guard disposed FIRST so any in-flight animate() bails before
      // touching the renderer — prevents the null.trim shadow-map crash.
      rendererGuard.markDisposed();
      cancelAnimationFrame(frameId);
      rendererGuard?.dispose?.();
      window.removeEventListener('graphicsSettingsChanged', onGraphicsSettings);
      window.removeEventListener('game3dCloneGPUProfileChanged', onGpuProfile);
      window.removeEventListener('game3dDedicatedMode',onDedicatedMode);
      window.removeEventListener('game3dDedicatedPose',onDedicatedPose);
      worldMapUnloaded=true;
      classicAccentAbort.abort();
      classicSuigenAccents?.dispose();
      classicSuigenAccents=null;
      townPrompt.remove();
      window.removeEventListener(WORLD_VARIANT_EVENT,onWorldVariantChange);
      suigenRuntime?.dispose();
      suigenRuntime=null;
      showClassic();
      window.__gw3dAtomicLook=null;
      inkLook?.dispose?.(); if (window.__gw3dInkLook === inkLook) window.__gw3dInkLook = null;
      clearInterval(weatherInterval);
      window.removeEventListener('axeNearbyRespawnQuery', onNearbyRespawnQuery);
      window.removeEventListener('axeRespawnOptionsQuery', onRespawnOptionsQuery);
      window.removeEventListener('playerRespawn', onPlayerRespawn);
      window.removeEventListener(MAP_TELEPORT_EVENT, onMapTeleport);
      window.removeEventListener('playerDeathAnimation', onPlayerDeathAnimation);
      playerDeathBody?.dispose();
      playerDeathBody = null;
      respawnShrines?.dispose();
      atlasRespawnShrines?.dispose();
      window.removeEventListener('axeWorldMapOpened', clearWorldMapMovement);
      window.removeEventListener('axeDialogueOpened', clearWorldMapMovement);
      window.removeEventListener('axePauseMenuOpened', clearWorldMapMovement);
      window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur',onInputBlur);
      window.removeEventListener('focusin',onFieldFocus);
      window.removeEventListener('pointerdown',onAnyPress,true);
      window.removeEventListener('click',onAnyClick);
      if (document.pointerLockElement === renderer.domElement)
        document.exitPointerLock?.();
      window.removeEventListener('mouseup', onMouseUp); window.removeEventListener('mousemove', onMouseMove); window.removeEventListener('resize', handleResize);
      window.removeEventListener('game3dMobileLook', onMobileLook);
      window.removeEventListener(GAME3D_DISPLAY_SETTINGS_EVENT,onDisplayResolution);
      canvasResizeObserver?.disconnect();
      window.removeEventListener('playerSkillStrike', handlePlayerSkillStrike);
      for (const held of heldAOEKeys.values()) {
        window.dispatchEvent(new CustomEvent('axeAoeChannelStop',
          { detail: { token: held.token } }));
      }
      window.dispatchEvent(new CustomEvent('playerSkillCastCancel'));
      // The render loop has stopped, so dispose the effects still in flight here rather than leave them
      // (and the cast beam's window listener) holding on to this scene.
      activeEffects.current = disposeActiveEffects(activeEffects.current);
      playerCastLight?.dispose?.();
      skillUseBurstLight?.dispose?.();
      effectLightPool?.dispose?.();
      blinkDodgeVfx?.dispose?.(); // the blink dodge's ghosts, strokes, materials and assets
      bowSpirit?.dispose?.(); bowSpiritVfx?.dispose?.(); // the bow's spirits and their ghosts
      bowPracticeDummy?.dispose();
      if (window.__fallenSkyBowSpirit === bowSpirit) window.__fallenSkyBowSpirit = null;
      if (window.__gw3dBlinkDodgeVfx === blinkDodgeVfx) window.__gw3dBlinkDodgeVfx = null;
      heldAOEKeys.clear();
      chargedKeys.clear();
      cancelBowCharge();
      hideSkillCharge();
      skillChargeHud.remove();
      killFlowCounter.reset();
      skillStrikeQueue.clear();
      window.removeEventListener('axeMountForceDismount', handleForceDismount);
      window.removeEventListener('playerSkillCastStart', handlePlayerSkillCastStart);
      window.removeEventListener('playerSkillCastCancel', clearWingCast);
      window.removeEventListener('playerLevelUp', handlePlayerLevelUp);
      momentGestures?.dispose?.();
      window.removeEventListener('axeAerialSkillCast', handleAXEAerialSkillCast);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContext);
      window.removeEventListener('webrtcRemoteAction', handleRemoteAction);
      detachBossBus();
      resetCompanionAutoCombat();
      charLights?.dispose?.();
      clickToMove.cancel('teardown');
      clickMoveMarker?.dispose?.();
      tornado?.dispose?.();
      if (window.__tornado === tornado) window.__tornado = null;
      window.removeEventListener('fallenSkyServerEnvironment',onServerEnvironment);
      envSystem?.dispose?.();
      forestBiome?.dispose();
      waterContact?.dispose();
      quarryDragon?.dispose();
      threadsStory?.dispose();
      if (window.__threadsStory === threadsStory) window.__threadsStory = null;
      dungeonBoss?.dispose();
      if (window.__gw3dDungeonBoss === dungeonBoss) window.__gw3dDungeonBoss = null;
      dungeonEntrance?.dispose();
      lakeStormDragon?.dispose();
      vortexLake?.dispose();
      if(window.__gw3dVortexLake===vortexLake)window.__gw3dVortexLake=null;
      if(window.__gw3dWater===waterSurface)window.__gw3dWater=null;
      gliderProp?.dispose?.();
      livingInkWorld?.dispose();
      livingMeadow?.dispose();
      zombieCamps?.dispose();
      ownerMonsters?.dispose();
      fishSchools?.dispose();
      underwaterView.dispose();
      window.removeEventListener('blur',releaseSwimDown);
      window.removeEventListener('beforeunload',guardCtrlW);
      if(window.__gw3dZombieCamps===zombieCamps)window.__gw3dZombieCamps=null;
      // Hand every managed object back before its owner tears it down.
      window.removeEventListener(GAME3D_PLATFORM_GRAPHICS_EVENT,onPlatformGraphics);
      areaPortals?.dispose();
      naturalZones?.dispose();if(window.__gw3dNaturalZones===naturalZones)window.__gw3dNaturalZones=null;
      areaMist?.dispose();
      window.removeEventListener('game3dWorldRegionChange',onAreaMist);
      regionStream?.dispose();
      atlasStorms?.dispose();if(window.__atlasStorms===atlasStorms)window.__atlasStorms=null;
      worldWeather?.dispose();if(window.__weatherSystem===worldWeather)window.__weatherSystem=null;worldWeather=null;
      natureAudio?.dispose();natureAudio=natureDirector=natureIndex=null;
      atlasWhirlpool?.dispose();
      atlasSandPit?.dispose();
      skyFeatures?.dispose();
      townLife?.dispose();townLifeRef.current=null;
      skyBosses?.dispose();
      ownerWind?.dispose();
      fallenSkyRuntime?.dispose();
      fs2Dungeon?.dispose();
      farOutline?.disposeAll();
      if(window.__gw3dRegionStreamer===regionStream)window.__gw3dRegionStreamer=null;
      if(window.__gw3dAreaLoader===regionStream)window.__gw3dAreaLoader=null;
      window.__gw3dRegionStreamingStatus=null;
      window.removeEventListener('game3dArtisanShowroomSelect', onArtisanModelSelect);
      importedSpawnTown?.dispose();
      ambientBirds?.dispose();
      wolfveilDungeonPortals?.dispose();
      wolfveilCaveDestination?.dispose();
      wolfveilVillage?.dispose();
      lunarGate?.dispose();
      astralGate?.dispose();
      lunarDungeon?.dispose();
      astralDungeon?.dispose();
      if(!wolfveilVillage&&!lunarDungeon&&!astralDungeon){
        scene.remove(grassGround);
        grassGround.geometry?.dispose?.();
        grassGround.material?.dispose?.(); // releases the locally generated pigment texture too
      }
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
      // Free the world's GPU device (WebGPU) or WebGL context now rather than at garbage collection: every remount
      // (Retry world, gates, dungeons, React's development double mount) otherwise left one behind, until the
      // browser refused to make another WebGL context. A device destroyed on purpose is not reported as lost.
      destroySceneRenderer(renderer);
      stopLoopSound('player_walk');
      waterSoundDirector.stop(); waterSoundPlayer.dispose();
      if (remoteManagerRef.current) { remoteManagerRef.current?.dispose?.(); remoteManagerRef.current = null; }
      remoteCompanionManager?.dispose?.();
      // Slice C — clear scene refs
      if (window.exportGame3DMap === exportLiveGame3DMap) window.exportGame3DMap = null;
      if(window.__fallenSkyNavigationGround===navigationGround)delete window.__fallenSkyNavigationGround;
      if (window.__gw3dScene === scene) window.__gw3dScene = null;
      if (window.__gw3dCamera === camera) window.__gw3dCamera = null;
      if (window.__gw3dRenderer === renderer) window.__gw3dRenderer = null;
      if (window.__axeTileInspectionSampleGroundY === sampleTileGroundY) window.__axeTileInspectionSampleGroundY = null;
      window.__gw3dLegacyRemoteManager = null;
      if (window.__gw3dEnemies === enemies) window.__gw3dEnemies = null;
      if (window.__gw3dBosses === bossEntities) window.__gw3dBosses = null;
      clearWolfveilLiveMap();
      window.dispatchEvent(new CustomEvent('gw3dSceneTeardown'));
    };
  }, [worldBuildKey]);
  // A new body chosen on the character screens is swapped into the running world (see worldBuildRef above).
  useEffect(() => { swapPlayerAvatarRef.current?.(avatarConfig.model_url); }, [avatarConfig.model_url]);

  // Wolfveil is already mounted behind character select; Play does not remount
  // the renderer. Apply the chosen checkpoint on that existing world as well.
  useEffect(() => {
    if (!entryMode && resumeCheckpoint?.region === region)
      checkpointTeleporterRef.current?.(resumeCheckpoint);
  }, [entryMode, resumeCheckpoint, region]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
      {animationPreview && animationPreviewRuntime && <AnimationPreviewPanel runtime={animationPreviewRuntime} />}
      {animationPreview && !entryMode && !loading && (flatPlatform||fallenSkyPlayWorld||fs2DungeonRegion) && (
        <section aria-label="Bow training controls" className="absolute top-28 right-3 z-[70] w-[min(245px,80vw)] rounded-xl bg-slate-950/85 border border-amber-300/40 p-3 text-xs text-amber-100" onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
          <h2 className="font-semibold tracking-wider mb-2">BOW COMBAT / TRAINING</h2>
          <p className="mb-2 text-white/70">{fs2DungeonRegion?'Bow style · ALT for cursor':'Immortal dummy · middle-click to lock/unlock · ALT for cursor'}</p>
          {[['spiritCombo','Bow combo style',bowPractice.spiritCombo?'Spirit hops':'Archer pack'],['fastAnimation','Animation and effects',bowPractice.fastAnimation?'2×':'1×'],['fastAttack','Attack cooldown',bowPractice.fastAttack?'2×':'1×'],['stationary','Combo movement',bowPractice.stationary?'Stationary':'Dance'],['spiritAvatar','Spiritual avatar',bowPractice.spiritAvatar?'On':'Off']].map(([key,label,value])=>(
            <button key={key} type="button" aria-pressed={bowPractice[key]} className="flex w-full justify-between items-center gap-2 rounded-md border border-white/20 px-2 py-2 mb-1 hover:bg-white/10 focus-visible:outline focus-visible:outline-2" onClick={()=>toggleBowPractice(key)}><span>{label}</span><strong>{value}</strong></button>
          ))}
          <p className="mt-2 text-white/80">Hits {bowPracticeStats.hits} · Misses {bowPracticeStats.misses} · Damage {Math.round(bowPracticeStats.damage)}</p>
          <button type="button" className="mt-2 text-amber-200 underline" onClick={()=>setBowPracticeStats({hits:0,misses:0,damage:0})}>Reset counters</button>
        </section>
      )}
      {/* Download links are presented in a separate modal after capture;
          each needs a real user click to satisfy browser download policy. */}
      {!entryMode && !loading && import.meta.env.DEV && (
        <div className="absolute bottom-4 right-4 z-[80] max-w-[min(300px,85vw)]"
          onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
          <button type="button" disabled={mapExportState==='exporting'}
            className="rounded-xl border border-cyan-300/60 bg-slate-950/85 px-4 py-2 text-xs font-semibold text-cyan-100 backdrop-blur-xl disabled:opacity-60 hover:bg-cyan-950/95"
            onClick={async e=>{
              e.stopPropagation();setMapExportError('');setMapExportState('exporting');
              try{
                if(typeof window.exportGame3DMap!=='function')
                  throw Error('Map scene exporter is not ready. Enter Wolfveil and try again.');
                await window.exportGame3DMap({download:true});
                setMapExportState('ready');
              }catch(error){
                setMapExportError(error?.message||'Map export failed');
                setMapExportState('error');
              }
            }}>
            {mapExportState==='exporting'?'Preparing map files…':'Export full map · GLB + code'}
          </button>
          {mapExportState==='error' && <p role="alert"
            className="mt-2 rounded-md bg-slate-950/95 p-2 text-xs text-amber-200">
            {mapExportError}
          </p>}
        </div>
      )}
      {!entryMode&&(armorLayerError||avatarConfig.game3d_armor_visual_warnings?.length>0)&&(
        <div role="status" aria-live="polite"
          className="absolute bottom-28 left-3 z-[22] max-w-[min(360px,82vw)] rounded-lg border border-amber-300/35 bg-slate-950/85 px-3 py-2 text-xs text-amber-100 pointer-events-none">
          Equipped armor cannot be displayed: {String(armorLayerError||
            avatarConfig.game3d_armor_visual_warnings?.join(' · ')||'').slice(0,220)}
        </div>
      )}{!entryMode && <OTSAimReticle />}
      {!entryMode && import.meta.env.DEV && <WorldTileEditor worldId="game3d" title="Game 3D · World Terrain"
        bounds={region === 'wolfveil' ? WOLFVEIL_TILE_BOUNDS : ARENA_TILE_BOUNDS} tileSize={5}
        describeTile={region === 'wolfveil' ? describeWolfveilTile : undefined}
        getWorld={() => ({
          scene: window.__gw3dScene,
          canvas: window.__gw3dRenderer?.domElement,
          playerPosition: window.__localPlayerPos,
          sampleHeight: window.__axeTileInspectionSampleGroundY,
        })}/>}



      {!entryMode && <>
      {/* Enemy HP bars (liquid-glass) — projected above each enemy's head */}
      {!loading && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {enemiesUI.map((e) => (
            <EnemyHealthBar key={e.id} x={e.x} y={e.y} hp={e.hp} maxHp={e.maxHp} level={e.level} name={e.name} tier={e.tier}
              opacity={e.opacity} scale={e.scale} visible />
          ))}
          <ThreadsStoryOverlay />
          {/* World boss HP tank — projected above the boss's head */}
          {bossHeadUI && (
            <BossHeadHPTank
              x={bossHeadUI.x}
              y={bossHeadUI.y}
              name={bossHeadUI.name}
              level={bossHeadUI.level}
              hp={bossHeadUI.hp}
              maxHp={bossHeadUI.maxHp}
              hpTanks={bossHeadUI.hpTanks}
              hpTankSize={bossHeadUI.hpTankSize}
              stage={bossHeadUI.stage}
              stageCount={bossHeadUI.stageCount}
              barrierIntegrity={bossHeadUI.barrierIntegrity}
              barrierSegments={bossHeadUI.barrierSegments}
            />
          )}
          {/* Companion HP bar above pet's head (when not mounted) */}
          {companionUI && (
            <CompanionHealthBar x={companionUI.x} y={companionUI.y} hp={companionUI.hp} maxHp={companionUI.maxHp} level={companionUI.level} name={companionDefRef.current?.name || 'Companion'} visible />
          )}
          {/* Player name floating above the player character's head */}
          {playerNameUI && playerName && (
            <PlayerNameTag x={playerNameUI.x} y={playerNameUI.y} name={playerName} title={playerTitleDisplay} visible />
          )}
          {/* Liquid-glass mic indicators — above local player when on, and above remote talkers */}
          {playerNameUI && localMicOn && <VoiceMicIndicator x={playerNameUI.x} y={playerNameUI.y} visible />}
          {remoteMicUI.map((r) => talkingPeers[r.id] && (
            <VoiceMicIndicator key={r.id} x={r.x} y={r.y} visible />
          ))}
          {/* Floating "QUEST" labels above quest NPCs */}
          {questNPCsUI.map((q) => (
            <QuestFloatingLabel key={q.id} x={q.x} y={q.y} status={q.status} />
          ))}
          {/* Floating damage & XP numbers */}
          <FloatingDamageNumbers entries={floats} />
        </div>
      )}



      {/* Companion mount prompt */}
      <div className="axe-service-combat-overlays">
      {!loading && (
        <CompanionMountHUD
          nearby={nearbyCompanion && !executionPrompt}
          keyLabel={game3dBindingLabel(readGame3DKeybinds().kickMount)}
          mounted={isMounted}
          companionName={companionDefRef.current?.name || 'Companion'}
        />
      )}

      {/* Execution prompt (combat/execution): the configured key executes the weakened enemy in front. */}
      {!loading && executionPrompt && (
        <div className="absolute left-1/2 bottom-52 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[#1a0c0c]/85 backdrop-blur-md border border-red-300/45 pointer-events-none" data-testid="execution-prompt">
          <div className="flex items-center gap-2 text-xs text-stone-100">
            <span className="px-1.5 py-0.5 rounded bg-red-200/90 text-[#1a0c0c] font-bold">{game3dBindingLabel(readGame3DKeybinds().execution)}</span>
            <span className="font-semibold tracking-wide">Execute</span>
            <span className="text-stone-300">{executionPrompt.name}</span>
          </div>
        </div>
      )}

      {/* Local AI town residents: same E-interact action as existing quests. */}
      {!loading && nearbyTownResident && !nearbyQuestNPC &&
        !activeDialogue && !activeQuestDialogue && (
        <div className="absolute left-1/2 bottom-52 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[#0c1923]/85 backdrop-blur-md border border-amber-200/35 pointer-events-none">
          <div className="flex items-center gap-2 text-xs text-stone-100">
            <span className="px-1.5 py-0.5 rounded bg-amber-200/15 border border-amber-200/40 font-mono">E</span>
            <span>Talk to <span className="text-amber-100 font-semibold">{nearbyTownResident.name}</span></span>
          </div>
        </div>
      )}
      {/* NPC interact prompt (generic NPCs) */}
      {!loading && nearbyNPC && !nearbyQuestNPC && !nearbyTownResident && !activeDialogue && !activeQuestDialogue && (
        <div className="absolute left-1/2 bottom-52 -translate-x-1/2 px-5 py-2.5 rounded-full bg-black/70 backdrop-blur-md border border-cyan-400/50 pointer-events-none">
          <div className="flex items-center gap-2 text-sm text-white">
            <span className="px-2 py-0.5 rounded bg-cyan-500/30 border border-cyan-400/40 font-mono text-xs">E</span>
            <span>Talk to <span className="text-cyan-300 font-semibold">{nearbyNPC.name}</span></span>
          </div>
        </div>
      )}

      {!loading && <LivingQuestWorldOverlay labelPos={livingQuestUI} nearby={nearbyLivingQuest} suppress={!!activeQuestDialogue || !!activeDialogue} />}

      {/* Quest NPC interact prompt (golden) */}
      {!loading && nearbyQuestNPC && !activeQuestDialogue && !activeDialogue && (
        <div
          className="absolute left-1/2 bottom-52 -translate-x-1/2 px-5 py-2.5 rounded-full pointer-events-none"
          style={{
            background: 'rgba(15, 20, 30, 0.7)',
            backdropFilter: 'blur(14px) saturate(160%)',
            WebkitBackdropFilter: 'blur(14px) saturate(160%)',
            border: '1px solid rgba(250, 204, 21, 0.5)',
            boxShadow: '0 4px 18px rgba(250, 204, 21, 0.25)',
          }}
        >
          <div className="flex items-center gap-2 text-sm text-white">
            <span className="px-2 py-0.5 rounded bg-yellow-500/25 border border-yellow-400/40 font-mono text-xs text-yellow-200">E</span>
            <span>Speak with <span className="text-yellow-300 font-semibold">{nearbyQuestNPC.name}</span></span>
          </div>
        </div>
      )}

      {/* Quest dialogue box */}
      </div>
      {activeQuestDialogue && (
        <QuestDialogueBox
          npcName={activeQuestDialogue.npcName}
          quest={activeQuestDialogue.quest}
          mode={activeQuestDialogue.mode}
          progress={activeQuestDialogue.progress}
          objectiveProgress={activeQuestDialogue.objectiveProgress}
          onAccept={() => {
            const q = activeQuestDialogue.quest;
            const accepted = acceptQuest(q.id, q);
            if (!accepted?.ok) {
              setActiveQuestDialogue(null);
              return;
            }
            playActionSound('quest_accept');
            // Spawn the required enemies on the map so the player can fight them
            if (spawnQuestEnemiesRef.current && q.spawnCount) {
              spawnQuestEnemiesRef.current({
                count: q.spawnCount,
                tierName: q.spawnTier || 'normal',
                playerPos: window.__localPlayerPos || { x: 0, z: 0 },
              });
            }
            setActiveQuestDialogue(null);
          }}
          onDecline={() => setActiveQuestDialogue(null)}
          onClose={() => setActiveQuestDialogue(null)}
          onClaim={() => {
            const q = activeQuestDialogue.quest;
            const completed = completeQuest(q.id, q);
            if (!completed?.ok) {
              setActiveQuestDialogue((current) => current ? { ...current, mode: 'in_progress' } : current);
              return;
            }
            // Milestone unlocks, contribution, reputation and future reward hooks
            grantQuestReward(q);
            // Pay the reward: XP + stat points (the progression store can add rested bonus XP,
            // which may cross more level thresholds; payQuestExperience follows its final result).
            payQuestExperience({ xp: q.reward?.xp, points: q.reward?.points });
            setActiveQuestDialogue(null);
          }}
        />
      )}

      {/* Dialogue box */}
      {activeDialogue && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-[160px] w-[600px] max-w-[90%] rounded-xl bg-black/80 backdrop-blur-md border border-cyan-400/40 p-5 z-[9999]">
          <div className="text-cyan-300 font-bold text-sm tracking-wider uppercase mb-2">{activeDialogue.name}</div>
          <div className="text-white/90 text-sm leading-relaxed mb-3">{activeDialogue.text}</div>
          <button
            onClick={() => setActiveDialogue(null)}
            className="px-4 py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-bold tracking-wider uppercase transition-all"
          >
            Close
          </button>
        </div>
      )}

      {/* I now opens Inventory / Gear inside the unified C Character Hub. */}

      {/* Milestone quest unlock announcements (abilities / class changes) */}
      <QuestRewardToast />

      {/* Event-driven notification trio — live messages, level ups, and earned quests. */}
      {!loading && <Game3DLunarNotifications environmentSystem={envSystem} />}

      {/* Day/night + season + weather HUD */}
      {!loading && envSystem && <WorldEnvironmentHUD system={envSystem} adminTools={workflowAllowed && !entryMode} />}
      {!loading && region === 'wolfveil' && nearbyArtisanShop && !activeArtisanShop && !entryMode && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 z-[30] pointer-events-none rounded-xl border border-amber-400/50 bg-slate-950/85 backdrop-blur-lg px-4 py-2 text-center text-sm text-amber-100">
          E · {nearbyArtisanShop.label}
        </div>
      )}
      {activeArtisanShop && <WolfveilArtisanShopPanel
        shopId={activeArtisanShop} onClose={() => setActiveArtisanShop(null)} />}
      {townPropertyId && <TownPropertyPanel key={townPropertyId}
        getInfo={() => townLifeRef.current?.describeProperty(townPropertyId) ?? null}
        onClose={() => setTownPropertyId(null)} />}
      <PlayerInteractionMenu
        open={!!playerMenu}
        x={playerMenu?.x || 0}
        y={playerMenu?.y || 0}
        player={playerMenu?.target}
        kind={playerMenu?.kind || 'player'}
        onClose={() => setPlayerMenu(null)}
        onAction={(action, p) => {
          if (playerMenu?.kind === 'mount') {
            window.dispatchEvent(new CustomEvent('game3dMountAction',
              { detail:{ action, companionId:p.id, region } }));
            return;
          }
          window.dispatchEvent(new CustomEvent('gamePlayerAction', { detail: { action, playerId: p.id, playerName: p.name, contextType: questNPCSuppressed ? 'boss' : 'exploration', region } }));
        }}
      />

      {!entryMode && !loading && <Game3DLowGraphicsNotice/>}
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-10 h-10 text-cyan-400 animate-spin" />
            <span className="text-white/70 text-sm tracking-wider">Loading world...</span>
          </div>
        </div>
      )}</>}
    </div>
  );
}
