#!/usr/bin/env node
/* global process, console */
// Loads every emitted animation chunk with Three.js, checks all tracks bind to Eve/Adam, then advances each clip
// through an AnimationMixer so a bad GLB, unresolved track, invalid duration, or non-finite value is caught.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { readGlb } from './glb-io.mjs';
import { skeletonOnly, serializeGlb } from '../../src/lib/mocap/glbClip.js';
import { clipBindsToActor } from '../../src/components/game3d/player/mobilityClipPack.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_OUTPUT_ROOT = path.join(ROOT, 'public/models/animations/unreal-retargeted');
const TARGETS = {
  'fused-male-v1': 'public/models/characters/fused/Male_Fused_v2.glb',
  'fused-female-v1': 'public/models/characters/fused/Female_Fused_v2.glb',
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

function parseGlb(bytes) {
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new Promise((resolve, reject) => new GLTFLoader().parse(arrayBuffer, '', resolve, reject));
}

async function targetFor(rigId) {
  const model = readGlb(path.join(ROOT, TARGETS[rigId]));
  const bytes = serializeGlb(skeletonOnly({ json: model.json }));
  return parseGlb(bytes);
}

export async function validateUnrealPacks(outputRoot = DEFAULT_OUTPUT_ROOT) {
  const manifestPath = path.join(outputRoot, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.version !== 1) throw new Error('unsupported Unreal animation manifest version');
  const summary = {};

  for (const [rigId, body] of Object.entries(manifest.bodies || {})) {
    const target = await targetFor(rigId);
    for (const [pack, source] of Object.entries(body.packs || {})) {
      const byChunk = new Map();
      let checked = 0;
      const mixer = new THREE.AnimationMixer(target.scene);
      for (const chunk of source.chunks || []) {
        const url = chunk.file;
        const chunkPath = path.join(outputRoot, url);
        if (!fs.existsSync(chunkPath)) throw new Error(`${rigId}/${pack}: missing chunk ${url}`);
        const loaded = await parseGlb(fs.readFileSync(chunkPath));
        const animations = new Map(loaded.animations.map((clip) => [clip.name, clip]));
        if (animations.size !== chunk.clips.length) throw new Error(`${rigId}/${pack}/${url}: animation count does not match manifest`);
        for (const entry of chunk.clips) {
          const clip = animations.get(entry.name);
          if (!clip) throw new Error(`${rigId}/${pack}: missing animation ${entry.name}`);
          if (!clipBindsToActor(clip, target.scene)) throw new Error(`${rigId}/${pack}: unbound or invalid tracks in ${entry.name}`);
          if (Math.abs(clip.duration - entry.duration) > 1e-4) throw new Error(`${rigId}/${pack}: duration mismatch in ${entry.name}`);
          if (clip.tracks.some((track) => track.times.length < 2 || track.times[0] !== 0 || !Array.from(track.times).every(Number.isFinite))) {
            throw new Error(`${rigId}/${pack}: invalid key times in ${entry.name}`);
          }
          const action = mixer.clipAction(clip).reset().play();
          mixer.update(0);
          mixer.update(clip.duration / 2);
          if (!action.isRunning()) throw new Error(`${rigId}/${pack}: mixer did not start ${entry.name}`);
          mixer.stopAllAction();
          mixer.uncacheAction(clip, target.scene);
          mixer.update(0);
          checked++;
        }
        byChunk.set(url, animations.size);
      }
      if (checked !== source.sourceCount || checked !== source.animationCount || source.failures?.length) {
        throw new Error(`${rigId}/${pack}: expected ${source.sourceCount} retargets, got ${checked}; failures=${source.failures?.length || 0}`);
      }
      summary[`${rigId}/${pack}`] = { animations: checked, chunks: byChunk.size, mixer: 'passed' };
      console.log(`[validate] ${rigId}/${pack}: ${checked} clips, ${byChunk.size} chunks, AnimationMixer passed`);
    }
  }
  return summary;
}

if (process.argv[1]?.endsWith('validate-unreal-packs.mjs')) {
  const parsed = parseArgs(process.argv.slice(2));
  const result = await validateUnrealPacks(parsed['output-root'] || DEFAULT_OUTPUT_ROOT);
  console.log(JSON.stringify(result, null, 2));
}
