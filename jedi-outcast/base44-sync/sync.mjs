#!/usr/bin/env node
// Jedi Outcast <-> Base44 player data sync.
//
// Keeps your OpenJO saves, settings and campaign progress in the AtomxEveGames
// Base44 app, so they live in the cloud instead of only on one PC.
//
//   node sync.mjs login            sign in to the Base44 app (stores a token in config.json)
//   node sync.mjs status           show what differs between this PC and Base44
//   node sync.mjs pull             bring newer saves and settings down from Base44
//   node sync.mjs push             send newer saves and settings up to Base44
//   node sync.mjs play [args...]   pull, start the game, push when it closes
//   node sync.mjs played <map>     mark a mission complete (e.g. played kejim_post)
//   node sync.mjs profile [--name N] [--difficulty jedi_knight]
//
// Add --force to push or pull to overwrite the other side even when it is newer.
// The game data (.pk3 files) never leaves your PC; only player data is synced.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, stat, utimes, writeFile, copyFile } from 'node:fs/promises';
import { homedir, platform } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createBase44Client } from './base44.mjs';
import { readSaveMapName } from './savegame.mjs';
import { CAMPAIGN_MAPS, DIFFICULTIES } from './maps.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CONFIG_PATH = path.join(HERE, 'config.json');
export const SYNCED_CONFIGS = ['openjo_sp.cfg', 'autoexec_sp.cfg'];
const SLOT = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_SAVE_BYTES = 32 * 1024 * 1024;
const MAX_CONFIG_BYTES = 256 * 1024;
const CLOCK_SLACK_MS = 2000;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const time = (value) => {
  const ms = Date.parse(value || '');
  return Number.isFinite(ms) ? ms : 0;
};

// ---------- settings ----------

export function defaultHomePath(env = process.env, os = platform(), home = homedir()) {
  if (os === 'win32') {
    const profile = env.USERPROFILE || home;
    const candidates = [
      path.join(profile, 'Documents', 'My Games', 'OpenJO', 'base'),
      path.join(profile, 'OneDrive', 'Documents', 'My Games', 'OpenJO', 'base'),
    ];
    return candidates.find((p) => existsSync(p)) || candidates[0];
  }
  if (os === 'darwin') return path.join(home, 'Library', 'Application Support', 'OpenJO', 'base');
  const dataHome = env.XDG_DATA_HOME || path.join(home, '.local', 'share');
  return path.join(dataHome, 'openjo', 'base');
}

export async function loadSettings(env = process.env) {
  let file = {};
  if (existsSync(CONFIG_PATH)) file = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  return {
    appId: env.BASE44_APP_ID || file.appId,
    token: env.BASE44_TOKEN || file.token,
    serverUrl: env.BASE44_SERVER_URL || file.serverUrl || 'https://base44.app',
    playerName: env.JO_PLAYER_NAME || file.playerName || 'Player',
    homePath: env.JO_HOME_PATH || file.homePath || defaultHomePath(env),
    gameDir: env.JO_GAME_DIR || file.gameDir,
  };
}

async function saveSettings(patch) {
  let file = {};
  if (existsSync(CONFIG_PATH)) file = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  await writeFile(CONFIG_PATH, `${JSON.stringify({ ...file, ...patch }, null, 2)}\n`, { mode: 0o600 });
}

// ---------- local files ----------

export async function readLocalSaves(homePath) {
  const dir = path.join(homePath, 'saves');
  const saves = new Map();
  if (!existsSync(dir)) return saves;
  for (const name of await readdir(dir)) {
    if (!name.toLowerCase().endsWith('.sav')) continue;
    const slot = name.slice(0, -4);
    if (!SLOT.test(slot)) continue;
    const file = path.join(dir, name);
    const info = await stat(file);
    if (!info.isFile() || info.size > MAX_SAVE_BYTES) continue;
    const bytes = await readFile(file);
    saves.set(slot, { slot, file, bytes, checksum: sha256(bytes), size: info.size, mtimeMs: info.mtimeMs, map: readSaveMapName(bytes) });
  }
  return saves;
}

export async function readLocalConfigs(homePath) {
  const configs = new Map();
  for (const name of SYNCED_CONFIGS) {
    const file = path.join(homePath, name);
    if (!existsSync(file)) continue;
    const info = await stat(file);
    if (info.size > MAX_CONFIG_BYTES) continue;
    configs.set(name, { name, file, text: await readFile(file, 'utf8'), mtimeMs: info.mtimeMs });
  }
  return configs;
}

function newestBy(rows, key, stamp) {
  const map = new Map();
  for (const row of rows || []) {
    const id = row[key];
    if (!id) continue;
    const prior = map.get(id);
    if (!prior || time(row[stamp]) > time(prior[stamp])) map.set(id, row);
  }
  return map;
}

async function backup(homePath, file) {
  if (!existsSync(file)) return null;
  const dir = path.join(homePath, 'base44-backup');
  await mkdir(dir, { recursive: true });
  const stampText = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(dir, `${stampText}-${path.basename(file)}`);
  await copyFile(file, target);
  return target;
}

// ---------- plan: what differs ----------

export function planSaves(local, remote) {
  const plan = [];
  for (const slot of new Set([...local.keys(), ...remote.keys()])) {
    const l = local.get(slot);
    const r = remote.get(slot);
    if (l && r && r.checksum === l.checksum) plan.push({ slot, state: 'same' });
    else if (l && !r) plan.push({ slot, state: 'local-only' });
    else if (!l && r) plan.push({ slot, state: 'remote-only' });
    else if (time(r.saved_at) > l.mtimeMs + CLOCK_SLACK_MS) plan.push({ slot, state: 'remote-newer' });
    else if (l.mtimeMs > time(r.saved_at) + CLOCK_SLACK_MS) plan.push({ slot, state: 'local-newer' });
    else plan.push({ slot, state: 'conflict' });
  }
  return plan.sort((a, b) => a.slot.localeCompare(b.slot));
}

export function planConfigs(local, remote) {
  const plan = [];
  for (const name of SYNCED_CONFIGS) {
    const l = local.get(name);
    const r = remote.get(name);
    if (!l && !r) continue;
    if (l && r && r.config_text === l.text) plan.push({ name, state: 'same' });
    else if (l && !r) plan.push({ name, state: 'local-only' });
    else if (!l && r) plan.push({ name, state: 'remote-only' });
    else if (time(r.updated_at) > l.mtimeMs + CLOCK_SLACK_MS) plan.push({ name, state: 'remote-newer' });
    else if (l.mtimeMs > time(r.updated_at) + CLOCK_SLACK_MS) plan.push({ name, state: 'local-newer' });
    else plan.push({ name, state: 'conflict' });
  }
  return plan;
}

async function remoteState(client) {
  const [saves, settings] = await Promise.all([
    client.entities.JediOutcastSave.filter({}, '-saved_at'),
    client.entities.JediOutcastSettings.filter({}, '-updated_at'),
  ]);
  return {
    saves: newestBy(saves, 'slot', 'saved_at'),
    configs: newestBy((settings || []).filter((row) => SYNCED_CONFIGS.includes(row.config_name)), 'config_name', 'updated_at'),
  };
}

// ---------- profile ----------

export async function ensureProfile(client, playerName) {
  const rows = await client.entities.JediOutcastProfile.filter({ player_name: playerName }, '-last_played', 5);
  if (rows?.length) return rows[0];
  return client.entities.JediOutcastProfile.create({
    player_name: playerName, missions_completed: [], play_time_seconds: 0, last_played: new Date().toISOString(),
  });
}

// ---------- push / pull ----------

const PUSHABLE = new Set(['local-only', 'local-newer']);
const PULLABLE = new Set(['remote-only', 'remote-newer']);
const FORCE_PUSHABLE = new Set([...PUSHABLE, 'remote-newer', 'conflict']);
const FORCE_PULLABLE = new Set([...PULLABLE, 'local-newer', 'conflict']);

export async function push(client, settings, { force = false, log = console.log } = {}) {
  const local = await readLocalSaves(settings.homePath);
  const localConfigs = await readLocalConfigs(settings.homePath);
  const remote = await remoteState(client);
  const allowed = force ? FORCE_PUSHABLE : PUSHABLE;
  const result = { uploaded: [], skipped: [], configs: [] };

  for (const { slot, state } of planSaves(local, remote.saves)) {
    if (!allowed.has(state)) {
      if (state !== 'same' && state !== 'remote-only') result.skipped.push({ slot, state });
      continue;
    }
    const save = local.get(slot);
    const fileUri = await client.uploadPrivateFile(save.bytes, `${slot}.sav`);
    const record = {
      slot, file_url: fileUri, map: save.map || undefined, file_size: save.size,
      checksum: save.checksum, saved_at: new Date(save.mtimeMs).toISOString(),
    };
    const existing = remote.saves.get(slot);
    if (existing) await client.entities.JediOutcastSave.update(existing.id, record);
    else await client.entities.JediOutcastSave.create(record);
    result.uploaded.push(slot);
    log(`  up    ${slot}.sav${save.map ? ` (${save.map})` : ''}`);
  }

  for (const { name, state } of planConfigs(localConfigs, remote.configs)) {
    if (!allowed.has(state)) continue;
    const cfg = localConfigs.get(name);
    const record = { config_name: name, config_text: cfg.text, updated_at: new Date(cfg.mtimeMs).toISOString() };
    const existing = remote.configs.get(name);
    if (existing) await client.entities.JediOutcastSettings.update(existing.id, record);
    else await client.entities.JediOutcastSettings.create(record);
    result.configs.push(name);
    log(`  up    ${name}`);
  }

  const profile = await ensureProfile(client, settings.playerName);
  const newest = [...local.values()].sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
  await client.entities.JediOutcastProfile.update(profile.id, {
    last_played: new Date().toISOString(),
    ...(newest?.map ? { current_map: newest.map } : {}),
  });
  for (const { slot, state } of result.skipped) log(`  kept  ${slot}.sav on Base44 (${state}; use --force to overwrite)`);
  return result;
}

export async function pull(client, settings, { force = false, log = console.log } = {}) {
  const local = await readLocalSaves(settings.homePath);
  const localConfigs = await readLocalConfigs(settings.homePath);
  const remote = await remoteState(client);
  const allowed = force ? FORCE_PULLABLE : PULLABLE;
  const result = { downloaded: [], skipped: [], configs: [], backups: [] };
  await mkdir(path.join(settings.homePath, 'saves'), { recursive: true });

  for (const { slot, state } of planSaves(local, remote.saves)) {
    if (!allowed.has(state)) {
      if (state !== 'same' && state !== 'local-only') result.skipped.push({ slot, state });
      continue;
    }
    if (!SLOT.test(slot)) continue;
    const row = remote.saves.get(slot);
    const bytes = await client.downloadPrivateFile(row.file_url);
    if (row.checksum && sha256(bytes) !== row.checksum) throw new Error(`The download of ${slot}.sav did not match its checksum; nothing was overwritten.`);
    const file = path.join(settings.homePath, 'saves', `${slot}.sav`);
    const saved = await backup(settings.homePath, file);
    if (saved) result.backups.push(saved);
    await writeFile(file, bytes);
    const when = time(row.saved_at);
    if (when) await utimes(file, new Date(when), new Date(when));
    result.downloaded.push(slot);
    log(`  down  ${slot}.sav${row.map ? ` (${row.map})` : ''}`);
  }

  for (const { name, state } of planConfigs(localConfigs, remote.configs)) {
    if (!allowed.has(state)) continue;
    const row = remote.configs.get(name);
    if (typeof row.config_text !== 'string' || Buffer.byteLength(row.config_text) > MAX_CONFIG_BYTES) continue;
    const file = path.join(settings.homePath, name);
    const saved = await backup(settings.homePath, file);
    if (saved) result.backups.push(saved);
    await writeFile(file, row.config_text, 'utf8');
    const when = time(row.updated_at);
    if (when) await utimes(file, new Date(when), new Date(when));
    result.configs.push(name);
    log(`  down  ${name}`);
  }
  for (const { slot, state } of result.skipped) log(`  kept  ${slot}.sav on this PC (${state}; use --force to overwrite)`);
  return result;
}

export async function markPlayed(client, settings, map) {
  if (!CAMPAIGN_MAPS.includes(map)) throw new Error(`${map} is not a campaign map. Maps: ${CAMPAIGN_MAPS.join(', ')}`);
  const profile = await ensureProfile(client, settings.playerName);
  const done = new Set(profile.missions_completed || []);
  done.add(map);
  const ordered = CAMPAIGN_MAPS.filter((m) => done.has(m));
  await client.entities.JediOutcastProfile.update(profile.id, { missions_completed: ordered, current_map: map, last_played: new Date().toISOString() });
  return ordered;
}

// ---------- CLI ----------

function findGameExe(gameDir) {
  const names = platform() === 'win32'
    ? ['openjo_sp.x86_64.exe', 'openjo_sp.x86.exe']
    : ['openjo_sp.x86_64', 'openjo_sp.arm64', 'openjo_sp.i386'];
  for (const name of names) {
    const file = path.join(gameDir, name);
    if (existsSync(file)) return file;
  }
  return null;
}

async function promptLine(question, { hidden = false } = {}) {
  const { stdin, stdout } = process;
  stdout.write(question);
  return new Promise((resolve) => {
    let value = '';
    const raw = hidden && stdin.isTTY;
    if (raw) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.removeListener('data', onData);
          if (raw) stdin.setRawMode(false);
          stdin.pause();
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') process.exit(130);
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

function printPlan(label, plan, key) {
  const words = { same: 'in sync', 'local-only': 'only on this PC', 'remote-only': 'only on Base44', 'local-newer': 'newer on this PC', 'remote-newer': 'newer on Base44', conflict: 'changed on both, same time' };
  console.log(label);
  if (!plan.length) console.log('  (none)');
  for (const item of plan) console.log(`  ${item[key].padEnd(28)} ${words[item.state]}`);
}

async function main(argv) {
  const [command = 'help', ...rest] = argv;
  const force = rest.includes('--force');
  const settings = await loadSettings();

  if (command === 'help' || command === '--help') {
    console.log(readFileSyncHeader());
    return;
  }
  if (command === 'login') {
    const email = await promptLine('Base44 email: ');
    const password = await promptLine('Password (not shown): ', { hidden: true });
    const client = createBase44Client(settings);
    const token = await client.login(email.trim(), password);
    await saveSettings({ token });
    console.log('Signed in. Your token is saved in base44-sync/config.json (never committed).');
    return;
  }

  if (!settings.token) throw new Error('Not signed in. Run: node sync.mjs login (or set BASE44_TOKEN).');
  const client = createBase44Client(settings);
  await client.useSignedInPlayer();
  console.log(`Player data folder: ${settings.homePath}`);

  if (command === 'status') {
    const remote = await remoteState(client);
    printPlan('Saves', planSaves(await readLocalSaves(settings.homePath), remote.saves), 'slot');
    printPlan('Settings', planConfigs(await readLocalConfigs(settings.homePath), remote.configs), 'name');
    return;
  }
  if (command === 'push') { await push(client, settings, { force }); console.log('Push finished.'); return; }
  if (command === 'pull') { await pull(client, settings, { force }); console.log('Pull finished.'); return; }
  if (command === 'played') {
    const done = await markPlayed(client, settings, rest[0]);
    console.log(`${done.length} of ${CAMPAIGN_MAPS.length} missions complete.`);
    return;
  }
  if (command === 'profile') {
    const profile = await ensureProfile(client, settings.playerName);
    const patch = {};
    const nameAt = rest.indexOf('--name');
    if (nameAt >= 0 && rest[nameAt + 1]) {
      patch.player_name = rest[nameAt + 1];
      await saveSettings({ playerName: patch.player_name });
    }
    const diffAt = rest.indexOf('--difficulty');
    if (diffAt >= 0) {
      if (!DIFFICULTIES.includes(rest[diffAt + 1])) throw new Error(`Difficulty must be one of: ${DIFFICULTIES.join(', ')}`);
      patch.difficulty = rest[diffAt + 1];
    }
    const updated = Object.keys(patch).length ? await client.entities.JediOutcastProfile.update(profile.id, patch) : profile;
    console.log(JSON.stringify(updated, null, 2));
    return;
  }
  if (command === 'play') {
    if (!settings.gameDir) throw new Error('Set gameDir in config.json (or JO_GAME_DIR) to the folder with openjo_sp.x86_64.exe.');
    const exe = findGameExe(settings.gameDir);
    if (!exe) throw new Error(`No OpenJO executable found in ${settings.gameDir}.`);
    console.log('Pulling from Base44...');
    await pull(client, settings);
    const started = Date.now();
    const gameArgs = rest.filter((arg) => arg !== '--force');
    await new Promise((resolve, reject) => {
      const child = spawn(exe, gameArgs, { cwd: settings.gameDir, stdio: 'inherit' });
      child.on('error', reject);
      child.on('exit', resolve);
    });
    console.log('Game closed. Pushing to Base44...');
    await push(client, settings);
    const profile = await ensureProfile(client, settings.playerName);
    const seconds = Math.round((Date.now() - started) / 1000);
    await client.entities.JediOutcastProfile.update(profile.id, { play_time_seconds: (profile.play_time_seconds || 0) + seconds });
    console.log(`Synced. Added ${Math.round(seconds / 60)} minutes of play time.`);
    return;
  }
  throw new Error(`Unknown command "${command}". Run: node sync.mjs help`);
}

function readFileSyncHeader() {
  return 'Commands: login, status, pull, push [--force], play [game args], played <map>, profile [--name N] [--difficulty D]\nSee jedi-outcast/README.md for setup.';
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}
