#!/usr/bin/env node
/* global process, console */
// Retargets the converted Unreal Archer and Dagger FBX libraries onto the fused Eve and Adam rigs.
// Blender writes a zero-based, 60 fps GLB for each source FBX first. This script then emits compact skeleton-only
// chunk GLBs and a manifest; the game can fetch only the chunk containing the selected animation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGlb } from './glb-io.mjs';
import { animationSampler, buildNodeGraph } from './rig-graph.mjs';
import { makeRetargeter, UNREAL_MANNY_BONE_MAP } from './retarget-fused.mjs';
import { appendAnimation, serializeGlb, skeletonOnly } from '../../src/lib/mocap/glbClip.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_CONVERTED_ROOT = path.resolve(ROOT, '../../../FallenSkyAnimationExports/_converted');
const DEFAULT_OUTPUT_ROOT = path.join(ROOT, 'public/models/animations/unreal-retargeted');
const BODY_FILES = {
  'fused-male-v1': 'public/models/characters/fused/Male_Fused_v2.glb',
  'fused-female-v1': 'public/models/characters/fused/Female_Fused_v2.glb',
};
const BODY_NAMES = { 'fused-male-v1': 'male', 'fused-female-v1': 'female' };
const PACKS = ['Archer', 'Dagger'];
const CHUNK_SIZE = 32;
const MAX_CHUNK_BYTES = 15 * 1024 * 1024;

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i];
    if (!value.startsWith('--')) continue;
    const [key, inline] = value.slice(2).split('=', 2);
    out[key] = inline ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true);
  }
  return out;
}

function walk(dir) {
  if (!fs.existsSync(dir)) throw new Error(`converted source directory not found: ${dir}`);
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.isFile() && entry.name.toLowerCase().endsWith('.glb') ? [full] : [];
  }).sort((a, b) => a.localeCompare(b, 'en'));
}

function clipId(pack, relative) {
  return `${pack}_${relative.replace(/\.glb$/i, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`;
}

function fpsOf(glb, animation) {
  const first = animation.channels[0];
  if (!first) return 60;
  const accessor = glb.json.accessors[animation.samplers[first.sampler].input];
  const seconds = (accessor.max?.[0] ?? 0) - (accessor.min?.[0] ?? 0);
  return seconds > 0 && accessor.count > 1 ? Math.max(1, Math.round((accessor.count - 1) / seconds)) : 60;
}

function outputChannels(retargeter, animation, duration, fps) {
  const { times, rot, hips } = retargeter.bake(animation, fps);
  const channels = [];
  const stillTimes = [0, duration];
  const add = (node, path, rows) => {
    const still = rows.every((row) => row.every((value, index) => Math.abs(value - rows[0][index]) < 1e-6));
    channels.push({ node, path, times: still ? stillTimes : times, values: (still ? [rows[0], rows[0]] : rows).flat() });
  };
  for (const [bone, rows] of rot) add(bone.userData.index, 'rotation', rows);
  add(retargeter.tHips.userData.index, 'translation', hips);
  return { channels, times, duration };
}

function estimateAnimationBytes(channels) {
  const uniqueTimes = new Set(channels.map((channel) => channel.times));
  return channels.reduce((sum, channel) => sum + channel.values.length * 4, 0)
    + [...uniqueTimes].reduce((sum, times) => sum + times.length * 4, 0)
    + channels.length * 200 + 8192;
}

function writeManifest(root, manifest) {
  const file = path.join(root, 'manifest.json');
  const temp = `${file}.tmp`;
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(temp, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.renameSync(temp, file);
}

function processPack(pack, convertedRoot, outputRoot, manifest) {
  const packKey = pack.toLowerCase();
  const files = walk(path.join(convertedRoot, pack));
  if (!files.length) throw new Error(`no converted GLBs found for ${pack}`);
  console.log(`[retarget] ${pack}: ${files.length} converted source clips`);

  for (const [rigId, targetRelative] of Object.entries(BODY_FILES)) {
    const body = BODY_NAMES[rigId];
    const targetGlb = readGlb(path.join(ROOT, targetRelative));
    const targetGraph = buildNodeGraph(targetGlb);
    const targetNames = new Set([...targetGraph.byName.keys()]);
    const missingTargetBones = UNREAL_MANNY_BONE_MAP.filter((entry) => !targetNames.has(`mixamorig:${entry.t}`));
    if (missingTargetBones.length) throw new Error(`${body}: target model is missing mapped bones: ${missingTargetBones.map((x) => x.t).join(', ')}`);

    const bodyRoot = path.join(outputRoot, body, packKey);
    fs.mkdirSync(bodyRoot, { recursive: true });
    const chunks = [];
    let packChunk = null;
    const failures = [];

    for (const [index, sourceFile] of files.entries()) {
      try {
        const srcGlb = readGlb(sourceFile);
        const sourceAnimation = srcGlb.json.animations?.[0];
        if (!sourceAnimation) throw new Error('converted source has no animation');
        const fps = fpsOf(srcGlb, sourceAnimation);
        const sampler = animationSampler(srcGlb, sourceAnimation);
        if (!(sampler.duration > 0)) throw new Error('animation duration is not positive');
        const retargeter = makeRetargeter(srcGlb, targetGlb, UNREAL_MANNY_BONE_MAP);
        if (retargeter.entries.length !== 52 || retargeter.legs.length !== 2) {
          throw new Error(`incomplete rig mapping: ${retargeter.entries.length}/52 bones, ${retargeter.legs.length}/2 legs`);
        }
        const { channels, times, duration } = outputChannels(retargeter, sourceAnimation, sampler.duration, fps);
        const relative = path.relative(path.join(convertedRoot, pack), sourceFile).replace(/\\/g, '/');
        const name = clipId(pack, relative);
        const estimatedBytes = estimateAnimationBytes(channels);
        if (!packChunk || packChunk.count >= CHUNK_SIZE || packChunk.glb.length + estimatedBytes > MAX_CHUNK_BYTES) {
          const chunkNumber = chunks.length + 1;
          const file = `${body}-${packKey}-${String(chunkNumber).padStart(3, '0')}.glb`;
          const base = skeletonOnly({ json: targetGlb.json });
          base.json.asset.generator = 'Fallen Sky Unreal Animation Retargeter';
          base.json.extras = { rigId, sourcePack: pack };
          packChunk = { file, glb: base, count: 0, clips: [] };
          chunks.push(packChunk);
        }
        appendAnimation(packChunk.glb, {
          name,
          channels,
          extras: {
            sourcePack: pack,
            sourcePath: relative.replace(/\.glb$/i, '.FBX'),
            sourceAction: sourceAnimation.name,
            sourceFps: fps,
            frameCount: times.length,
            duration: +duration.toFixed(6),
            targetRig: rigId,
            mappedBones: retargeter.entries.length,
            legRatio: +retargeter.ratio.toFixed(4),
            retargeted: true,
          },
        });
        packChunk.count++;
        packChunk.clips.push({ name, sourcePath: relative.replace(/\.glb$/i, '.FBX'), duration: +duration.toFixed(6), fps, frames: times.length });
      } catch (error) {
        failures.push({ file: path.relative(path.join(convertedRoot, pack), sourceFile).replace(/\\/g, '/'), error: String(error?.message || error) });
        console.error(`[retarget] ${pack}/${body} failed ${path.basename(sourceFile)}: ${error?.message || error}`);
      }
      if ((index + 1) % 25 === 0 || index + 1 === files.length) {
        console.log(`[retarget] ${pack}/${body}: ${index + 1}/${files.length}`);
      }
    }

    for (const chunk of chunks) {
      const destination = path.join(bodyRoot, chunk.file);
      const temp = `${destination}.tmp`;
      const bytes = serializeGlb(chunk.glb);
      if (bytes.byteLength > MAX_CHUNK_BYTES + 256 * 1024) throw new Error(`${pack}/${body}/${chunk.file} exceeded the 15 MB chunk target`);
      fs.writeFileSync(temp, bytes);
      fs.renameSync(temp, destination);
      chunk.bytes = bytes.byteLength;
      delete chunk.glb;
    }
    manifest.bodies[rigId].packs[pack] = {
      animationCount: chunks.reduce((sum, chunk) => sum + chunk.count, 0),
      sourceCount: files.length,
      failures,
      chunks: chunks.map(({ file, clips, bytes }) => ({ file: `${body}/${packKey}/${file}`, bytes, clips })),
    };
    writeManifest(outputRoot, manifest);
    console.log(`[retarget] ${pack}/${body}: ${manifest.bodies[rigId].packs[pack].animationCount}/${files.length} clips in ${chunks.length} chunks`);
  }
}

export function buildUnrealRetargetedPacks({ convertedRoot = DEFAULT_CONVERTED_ROOT, outputRoot = DEFAULT_OUTPUT_ROOT, packs = PACKS } = {}) {
  const manifest = { version: 1, chunkSize: CHUNK_SIZE, retargeter: 'UE Manny to Fused Mixamo', bodies: {} };
  for (const rigId of Object.keys(BODY_FILES)) manifest.bodies[rigId] = { packs: {} };
  for (const pack of packs) {
    if (!PACKS.includes(pack)) throw new Error(`unsupported pack ${pack}; choose Archer or Dagger`);
    processPack(pack, convertedRoot, outputRoot, manifest);
  }
  writeManifest(outputRoot, manifest);
  return manifest;
}

if (process.argv[1]?.endsWith('retarget-unreal-packs.mjs')) {
  const parsed = args(process.argv.slice(2));
  const packs = parsed.pack ? String(parsed.pack).split(',').map((value) => value.trim()) : PACKS;
  const manifest = buildUnrealRetargetedPacks({
    convertedRoot: parsed['converted-root'] || DEFAULT_CONVERTED_ROOT,
    outputRoot: parsed['output-root'] || DEFAULT_OUTPUT_ROOT,
    packs,
  });
  console.log(JSON.stringify(Object.fromEntries(Object.entries(manifest.bodies).map(([id, body]) => [id,
    Object.fromEntries(Object.entries(body.packs).map(([pack, value]) => [pack, { animations: value.animationCount, failures: value.failures.length }]))])), null, 2));
}
