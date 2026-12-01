#!/usr/bin/env node
/* global process, console */
// Rebuilds a montage catalog from the original Unreal folder hierarchy. Exported FBX/GLB basenames are not
// sufficient: the same action name can exist as Root Motion and In Place, or in combat and non-combat folders.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_MANIFEST = path.join(ROOT, 'public/models/animations/unreal-retargeted/manifest.json');
const DEFAULT_CONTENT = process.env.UNREAL_CONTENT_ROOT
  || 'C:/Users/marcu/OneDrive/Documents/Unreal Projects/MyProject2/Content';
const DEFAULT_OUTPUT = path.join(ROOT, 'public/models/animations/unreal-retargeted/montage-map.json');
const PACKS = ['Archer', 'Dagger'];
const RIGS = {
  'fused-male-v1': { name: 'Adam', model: '/models/characters/fused/Male_Fused_v2.glb' },
  'fused-female-v1': { name: 'Eve', model: '/models/characters/fused/Female_Fused_v2.glb' },
};
const TRACKS = {
  idle: 'stance', attack: 'combat', walk: 'locomotion', run: 'locomotion', jump: 'mobility',
  dodge: 'mobility', roll: 'mobility', hit: 'reaction', turn: 'locomotion-transition',
};

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const [key, inline] = argv[i].slice(2).split('=', 2);
    out[key] = inline ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true);
  }
  return out;
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(full) : entry.isFile() ? [full] : [];
  });
}

function directionOf(name) {
  const value = name.toUpperCase();
  const directions = [
    [/F_L_90/, ['left', '90', 'F_L_90']], [/F_R_90/, ['right', '90', 'F_R_90']],
    [/F_L_45/, ['forward-left', '45', 'F_L_45']], [/F_R_45/, ['forward-right', '45', 'F_R_45']],
    [/B_L_45/, ['back-left', '45', 'B_L_45']], [/B_R_45/, ['back-right', '45', 'B_R_45']],
    [/B_L_90/, ['back-left', '90', 'B_L_90']], [/B_R_90/, ['back-right', '90', 'B_R_90']],
    [/B_180/, ['back', '180', 'B_180']],
    [/(?:^|_)F_0(?:_|$)|FORWARD/, ['forward', '0', 'F_0']],
    [/(?:^|_)L_90(?:_|$)/, ['left', '90', 'L_90']], [/(?:^|_)R_90(?:_|$)/, ['right', '90', 'R_90']],
  ];
  const match = directions.find(([pattern]) => pattern.test(value))?.[1];
  return match ? { direction: match[0], directionVariant: match[1], sourceDirection: match[2] } : {};
}

function phaseOf(name, section) {
  const value = name.toLowerCase();
  if (/(?:^|_)to(?:_|$)/.test(value)) return 'transition';
  if (/(?:^|_)start(?:_|$)/.test(value)) return 'start';
  if (/(?:^|_)loop(?:_|$)/.test(value)) return 'loop';
  if (/(?:^|_)stop(?:_|$)/.test(value)) return 'stop';
  if (/(?:^|_)end(?:_|$)/.test(value)) return 'end';
  if (/(?:^|_)all(?:_|$)/.test(value)) return 'aggregate';
  if (section === 'idle') return value.includes('to_') ? 'transition' : 'loop';
  return 'action';
}

function classify(pack, sourcePath) {
  const parts = sourcePath.split('/');
  const sequenceIndex = parts.findIndex((part) => part.toLowerCase() === 'sequence');
  const sectionFolder = sequenceIndex >= 0 ? parts[sequenceIndex + 1] || 'Unsorted' : 'Unsorted';
  const section = sectionFolder.replace(/^\d+_/, '').toLowerCase();
  const subfolders = sequenceIndex >= 0 ? parts.slice(sequenceIndex + 2, -1) : [];
  const allFolders = [sectionFolder, ...subfolders].join('_').toLowerCase();
  const file = path.posix.basename(sourcePath).replace(/\.fbx$/i, '').replace(/^AS_/i, '').replace(/_Seq$/i, '');
  const gait = ['walk', 'run'].includes(section) ? section : null;
  const locomotionVariant = gait ? (subfolders[0]?.replace(/^\d+_/, '').toLowerCase() || gait) : null;
  const motionMode = parts.some((part) => /^01_RM$/i.test(part)) ? 'root-motion'
    : parts.some((part) => /^02_IP$/i.test(part)) ? 'in-place' : null;
  const stance = /crouch/.test(allFolders) ? 'crouch'
    : /block/.test(allFolders) ? 'block'
      : /combat/.test(allFolders) ? 'combat'
        : /aim/.test(allFolders) ? 'aim'
          : /equip/.test(allFolders) ? 'equipment-transition' : 'neutral';
  const combo = file.match(/Combo_Attack_(\d+)_((?:\d+)|All)/i);
  const direction = directionOf(file);
  const phase = phaseOf(file, section);
  const category = Object.hasOwn(TRACKS, section) ? section : 'other';
  const groupParts = [pack.toLowerCase(), category];
  if (gait) groupParts.push(locomotionVariant, stance, motionMode || 'shared');
  else if (section === 'attack') groupParts.push(subfolders.at(-1)?.replace(/^\d+_/, '').toLowerCase() || 'attack');
  else groupParts.push(stance);
  const blendSet = gait ? groupParts.join('.') : null;
  return {
    sourceFolder: parts.slice(0, -1).join('/'), sourceSection: sectionFolder, sourceSubfolders: subfolders,
    category, track: TRACKS[section] || 'other', gait, locomotionVariant, stance, motionMode, phase, ...direction,
    blendSet,
    ...(combo ? { combo: `combo-attack-${combo[1]}`, comboStep: combo[2].toLowerCase() === 'all' ? null : Number(combo[2]), aggregate: combo[2].toLowerCase() === 'all' } : {}),
  };
}

function buildSourceInventory(contentRoot, pack) {
  const packRoot = path.join(contentRoot, pack);
  if (!fs.existsSync(packRoot)) throw new Error(`source pack folder not found: ${packRoot}`);
  const files = walkFiles(packRoot).filter((file) => file.toLowerCase().endsWith('.uasset'));
  const byRelative = new Map(files.map((file) => [path.relative(packRoot, file).replace(/\\/g, '/').toLowerCase(), file]));
  const sequenceRoot = path.join(packRoot, pack === 'Archer' ? 'Animation/Sequence' : 'Animations/Sequence');
  const animationAssetPaths = [...byRelative.keys()].filter((file) => path.posix.basename(file).startsWith('as_'));
  function buildFolderTree(dir) {
    const relativePath = path.relative(sequenceRoot, dir).replace(/\\/g, '/');
    const packRelative = path.relative(packRoot, dir).replace(/\\/g, '/').toLowerCase();
    const prefix = `${packRelative}/`;
    const children = fs.existsSync(dir)
      ? fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory())
        .sort((a, b) => a.name.localeCompare(b.name)).map((entry) => buildFolderTree(path.join(dir, entry.name)))
      : [];
    return {
      name: path.basename(dir),
      path: relativePath || '.',
      animationAssets: animationAssetPaths.filter((file) => file.startsWith(prefix)).length,
      children,
    };
  }
  const sections = fs.existsSync(sequenceRoot)
    ? fs.readdirSync(sequenceRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))
      .map((entry) => {
        const folder = path.join(sequenceRoot, entry.name);
        const count = walkFiles(folder).filter((file) => path.basename(file).startsWith('AS_') && file.toLowerCase().endsWith('.uasset')).length;
        return { name: entry.name, category: entry.name.replace(/^\d+_/, '').toLowerCase(), animationAssets: count };
      })
    : [];
  return { byRelative, sections, folderTree: fs.existsSync(sequenceRoot) ? buildFolderTree(sequenceRoot) : null };
}

function buildMontageMap(manifest, contentRoot) {
  if (manifest?.version !== 1 || !manifest.bodies) throw new Error('expected retarget manifest version 1');
  const inventories = Object.fromEntries(PACKS.map((pack) => [pack, buildSourceInventory(contentRoot, pack)]));
  const entries = [];
  const lookup = {};
  const sourceCounts = {};

  for (const pack of PACKS) {
    sourceCounts[pack] = 0;
    const canonical = manifest.bodies['fused-female-v1']?.packs?.[pack];
    if (!canonical) throw new Error(`manifest is missing ${pack}`);
    for (const chunk of canonical.chunks || []) for (const clip of chunk.clips || []) {
      const key = `${pack}:${clip.name}`;
      const sourceUasset = clip.sourcePath.replace(/\.fbx$/i, '.uasset').toLowerCase();
      const assetPath = inventories[pack].byRelative.get(sourceUasset);
      if (!assetPath) throw new Error(`${key}: source path does not match a file in the original Unreal folder: ${clip.sourcePath}`);
      const metadata = classify(pack, clip.sourcePath);
      const targets = {};
      for (const [rigId, rig] of Object.entries(RIGS)) {
        const packManifest = manifest.bodies[rigId]?.packs?.[pack];
        const targetChunk = (packManifest?.chunks || []).find((entry) => entry.clips?.some((item) => item.name === clip.name));
        const chunkUrl = targetChunk?.url || `/models/animations/unreal-retargeted/${targetChunk?.file || ''}`;
        if (!targetChunk) throw new Error(`${key}: missing ${rig.name} retargeted clip`);
        targets[rigId] = { modelUrl: rig.model, animationUrl: chunkUrl, chunk: targetChunk.file };
      }
      const row = {
        id: key, name: clip.name, pack, sourcePath: clip.sourcePath, sourceAsset: path.relative(contentRoot, assetPath).replace(/\\/g, '/'),
        duration: clip.duration, fps: clip.fps, frames: clip.frames, targets, ...metadata,
      };
      entries.push(row);
      lookup[key] = row;
      sourceCounts[pack]++;
    }
    const expected = inventories[pack].sections.reduce((sum, section) => sum + section.animationAssets, 0);
    if (sourceCounts[pack] !== expected) throw new Error(`${pack}: mapped ${sourceCounts[pack]} clips but source hierarchy contains ${expected} animation sequences`);
  }

  const sets = {};
  for (const row of entries) {
    const group = row.blendSet || `${row.pack.toLowerCase()}.${row.track}.${row.sourceSubfolders.at(-1)?.replace(/^\d+_/, '').toLowerCase() || row.category}`;
    (sets[group] ||= { id: group, pack: row.pack, track: row.track, gait: row.gait, stance: row.stance,
      locomotionVariant: row.locomotionVariant, motionMode: row.motionMode, clips: [] }).clips.push(row.id);
  }

  const directionalBlendSets = Object.values(sets).filter((set) => set.gait && set.clips.some((id) => lookup[id].phase === 'loop'))
    .map((set) => ({ ...set, clips: set.clips.map((id) => ({ id, phase: lookup[id].phase,
      direction: lookup[id].direction || null, directionVariant: lookup[id].directionVariant || null,
      sourceDirection: lookup[id].sourceDirection || null })) }));
  const chains = [];
  const phaseGroups = new Map();
  for (const row of entries.filter((item) => item.gait)) {
    const id = [row.pack, row.gait, row.locomotionVariant, row.stance, row.motionMode,
      row.direction || 'undirected', row.directionVariant || 'any-angle'].join(':');
    (phaseGroups.get(id) || phaseGroups.set(id, []).get(id)).push(row);
  }
  for (const [id, rows] of phaseGroups) {
    const byPhase = new Map(rows.map((row) => [row.phase, row]));
    const start = byPhase.get('start'), loop = byPhase.get('loop'), stop = byPhase.get('stop');
    if (start && loop) chains.push({ id: `${id}:start-loop`, from: start.id, to: loop.id, transition: 'start-to-loop', crossFadeSeconds: 0.12 });
    if (loop && stop) chains.push({ id: `${id}:loop-stop`, from: loop.id, to: stop.id, transition: 'loop-to-stop', crossFadeSeconds: 0.12 });
  }

  const attackCombos = {};
  for (const row of entries.filter((item) => item.category === 'attack')) {
    const groupName = row.sourceSubfolders.at(-1)?.replace(/^\d+_/, '') || 'Attack';
    const id = `${row.pack.toLowerCase()}.${groupName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    (attackCombos[id] ||= { id, pack: row.pack, sourceFolder: row.sourceFolder, clips: [] }).clips.push(row.id);
  }
  for (const combo of Object.values(attackCombos)) combo.clips.sort((a, b) => {
    const aa = lookup[a], bb = lookup[b];
    if (aa.aggregate !== bb.aggregate) return aa.aggregate ? 1 : -1;
    return (aa.comboStep ?? 99) - (bb.comboStep ?? 99) || aa.name.localeCompare(bb.name);
  });

  const result = {
    version: 1,
    generatedBy: 'tools/avatar-motion/build-unreal-montage-map.mjs',
    sourceRoot: 'Unreal Content/Archer and Dagger',
    counts: { total: entries.length, byPack: sourceCounts, byTrack: entries.reduce((out, row) => { out[row.track] = (out[row.track] || 0) + 1; return out; }, {}) },
    rigs: RIGS,
    importModel: 'Use the listed modelUrl as the character and animationUrl as its retargeted clips; both target the same Mixamo-named skeleton. The clip GLBs are intentionally geometry-free to avoid duplicating the character mesh in every animation file.',
    mixing: {
      sameRigCrossfade: true,
      crossPackCrossfade: true,
      crossWeaponHandoff: { supported: true, event: 'onWeaponChange', rule: 'A montage step may request a weapon id/family; switch it during the clip crossfade before the next step begins.' },
      locomotionRule: 'Blend only clips in the same gait, stance, and root-motion/in-place set. Direction blends include only directions present in that original folder group.',
      combatRule: 'Attack, skill, and reaction clips live in separate sets from locomotion. Combo folder order is preserved; All clips are marked aggregate and should not be appended after their individual steps.',
      suggestedCrossFadeSeconds: { locomotion: 0.12, action: 0.1 },
    },
    sourceFolders: Object.fromEntries(PACKS.map((pack) => [pack, inventories[pack].sections])),
    sourceFolderTrees: Object.fromEntries(PACKS.map((pack) => [pack, inventories[pack].folderTree])),
    clips: entries,
    sets,
    directionalBlendSets,
    chains,
    attackCombos,
    crossWeaponMontage: {
      sameTargetRig: true,
      sourcePacks: PACKS,
      handoffAt: 'clip crossfade start',
      runtimeWeaponMoves: {
        dagger: ['daggerLight1', 'daggerLight2', 'daggerLight3', 'daggerStab', 'daggerCharge'],
        bow: ['bowDraw', 'bowHold', 'bowRelease', 'bowQuick', 'bowCombo1', 'bowCombo2', 'bowCombo3'],
        sword: ['swordCombo1', 'swordCombo2', 'swordCombo3', 'swordCharge'],
        source: 'src/components/game3d/weapons/weaponComboClips.js',
        note: 'These game-authored moves remain available alongside the imported packs and are baked for the held weapon grip.',
      },
      sourceGap: 'The Dagger source pack has no AS_ animation files in its 02_Attack folder. Its attacks therefore come from the game’s existing weapon-specific dagger clips; Archer attack clips stay in their own source set.',
    },
  };
  return result;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifestPath = path.resolve(args.manifest || DEFAULT_MANIFEST);
  const contentRoot = path.resolve(args['source-content'] || DEFAULT_CONTENT);
  const outputPath = path.resolve(args.output || DEFAULT_OUTPUT);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const result = buildMontageMap(manifest, contentRoot);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify({ outputPath, counts: result.counts, sets: Object.keys(result.sets).length,
    directionBlendSets: result.directionalBlendSets.length, chains: result.chains.length, attackCombos: Object.keys(result.attackCombos).length,
    attackFolderAssets: Object.fromEntries(PACKS.map((pack) => [pack, result.sourceFolders[pack].find((section) => section.category === 'attack')?.animationAssets ?? 0])) }, null, 2));
}

if (process.argv[1]?.endsWith('build-unreal-montage-map.mjs')) main();

export { buildMontageMap, classify };
