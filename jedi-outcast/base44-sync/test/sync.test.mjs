import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, utimes, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readSaveMapName } from '../savegame.mjs';
import { createBase44Client } from '../base44.mjs';
import { planSaves, push, pull, markPlayed, defaultHomePath } from '../sync.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const id = (s) => Buffer.from(s, 'latin1').readUInt32BE(0);

function chunk(name, data, { compress = false } = {}) {
  const head = Buffer.alloc(12);
  head.writeUInt32LE(id(name), 0);
  if (!compress) {
    head.writeInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(4)]);
  }
  // RLE: one literal run per <=127 bytes
  const runs = [];
  for (let i = 0; i < data.length; i += 127) {
    const part = data.subarray(i, i + 127);
    runs.push(Buffer.from([(256 - part.length) & 0xff]), part);
  }
  const rle = Buffer.concat(runs);
  head.writeInt32LE(-data.length, 4);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(rle.length, 0);
  return Buffer.concat([head, size, rle, Buffer.alloc(4)]);
}

function fakeSave(map, opts) {
  const mapCmd = Buffer.alloc(64);
  mapCmd.write(map, 'latin1');
  return Buffer.concat([
    chunk('COMM', Buffer.from('Kejim Outpost\0'.padEnd(80, '\0'))),
    chunk('CMTM', Buffer.alloc(4)),
    chunk('SHLN', Buffer.alloc(4)),
    chunk('SHOT', Buffer.alloc(300, 7), { compress: true }),
    chunk('MPCM', mapCmd, opts),
    chunk('CVSV', Buffer.alloc(10)),
  ]);
}

test('reads the map name from a JO save, plain or RLE-compressed', () => {
  assert.equal(readSaveMapName(fakeSave('kejim_post')), 'kejim_post');
  assert.equal(readSaveMapName(fakeSave('yavin_final', { compress: true })), 'yavin_final');
  assert.equal(readSaveMapName(Buffer.from('not a save')), null);
});

test('plans by checksum first, then by which side is newer', () => {
  const t = Date.parse('2026-12-01T00:00:00Z');
  const local = new Map([
    ['same', { checksum: 'a', mtimeMs: t }],
    ['mine', { checksum: 'b', mtimeMs: t + 60_000 }],
    ['theirs', { checksum: 'c', mtimeMs: t }],
    ['new', { checksum: 'd', mtimeMs: t }],
  ]);
  const remote = new Map([
    ['same', { checksum: 'a', saved_at: '2026-11-01T00:00:00Z' }],
    ['mine', { checksum: 'x', saved_at: '2026-12-01T00:00:00Z' }],
    ['theirs', { checksum: 'y', saved_at: '2026-12-02T00:00:00Z' }],
    ['cloud', { checksum: 'z', saved_at: '2026-12-02T00:00:00Z' }],
  ]);
  const states = Object.fromEntries(planSaves(local, remote).map((p) => [p.slot, p.state]));
  assert.deepEqual(states, { same: 'same', mine: 'local-newer', theirs: 'remote-newer', new: 'local-only', cloud: 'remote-only' });
});

function fakeClient() {
  const tables = { JediOutcastProfile: [], JediOutcastSave: [], JediOutcastSettings: [] };
  const files = new Map();
  let n = 0;
  const entity = (name) => ({
    filter: async (q = {}) => tables[name].filter((r) => Object.entries(q).every(([k, v]) => r[k] === v)).map((r) => ({ ...r })),
    create: async (data) => { const row = { id: `r${++n}`, ...data }; tables[name].push(row); return { ...row }; },
    update: async (rid, data) => { const row = tables[name].find((r) => r.id === rid); Object.assign(row, data); return { ...row }; },
  });
  return {
    tables, files,
    entities: { JediOutcastProfile: entity('JediOutcastProfile'), JediOutcastSave: entity('JediOutcastSave'), JediOutcastSettings: entity('JediOutcastSettings') },
    uploadPrivateFile: async (bytes, name) => { const uri = `private/${++n}/${name}`; files.set(uri, Buffer.from(bytes)); return uri; },
    downloadPrivateFile: async (uri) => files.get(uri),
  };
}

test('push uploads saves and settings, pull restores them on another PC', async () => {
  const client = fakeClient();
  const pcA = await mkdtemp(path.join(tmpdir(), 'jo-a-'));
  await mkdir(path.join(pcA, 'saves'));
  const save = fakeSave('artus_mine');
  await writeFile(path.join(pcA, 'saves', 'quick.sav'), save);
  await writeFile(path.join(pcA, 'saves', '../evil.sav'), save); // outside saves/: ignored
  await writeFile(path.join(pcA, 'openjo_sp.cfg'), 'seta name "Kyle"\n');
  const quiet = { log: () => {} };

  const up = await push(client, { homePath: pcA, playerName: 'Marcus' }, quiet);
  assert.deepEqual(up.uploaded, ['quick']);
  assert.deepEqual(up.configs, ['openjo_sp.cfg']);
  const row = client.tables.JediOutcastSave[0];
  assert.equal(row.map, 'artus_mine');
  assert.equal(row.checksum, sha(save));
  assert.match(row.file_url, /^private\//);
  assert.equal(client.tables.JediOutcastProfile[0].current_map, 'artus_mine');

  // second push changes nothing
  const again = await push(client, { homePath: pcA, playerName: 'Marcus' }, quiet);
  assert.deepEqual(again.uploaded, []);

  const pcB = await mkdtemp(path.join(tmpdir(), 'jo-b-'));
  const down = await pull(client, { homePath: pcB, playerName: 'Marcus' }, quiet);
  assert.deepEqual(down.downloaded, ['quick']);
  assert.deepEqual(await readFile(path.join(pcB, 'saves', 'quick.sav')), save);
  assert.equal(await readFile(path.join(pcB, 'openjo_sp.cfg'), 'utf8'), 'seta name "Kyle"\n');
});

test('pull keeps a newer local save unless forced, and backs up before overwriting', async () => {
  const client = fakeClient();
  const home = await mkdtemp(path.join(tmpdir(), 'jo-c-'));
  await mkdir(path.join(home, 'saves'));
  const cloud = fakeSave('ns_streets');
  client.files.set('private/1/auto.sav', cloud);
  client.tables.JediOutcastSave.push({ id: 's1', slot: 'auto', file_url: 'private/1/auto.sav', checksum: sha(cloud), saved_at: '2026-01-01T00:00:00Z' });
  const mine = fakeSave('ns_starpad');
  const file = path.join(home, 'saves', 'auto.sav');
  await writeFile(file, mine);
  const quiet = { log: () => {} };

  const kept = await pull(client, { homePath: home }, quiet);
  assert.deepEqual(kept.downloaded, []);
  assert.deepEqual(kept.skipped, [{ slot: 'auto', state: 'local-newer' }]);
  assert.deepEqual(await readFile(file), mine);

  const forced = await pull(client, { homePath: home }, { ...quiet, force: true });
  assert.deepEqual(forced.downloaded, ['auto']);
  assert.deepEqual(await readFile(file), cloud);
  const backups = await readdir(path.join(home, 'base44-backup'));
  assert.equal(backups.length, 1);
  assert.deepEqual(await readFile(path.join(home, 'base44-backup', backups[0])), mine);
});

test('pull refuses a download that does not match its checksum', async () => {
  const client = fakeClient();
  const home = await mkdtemp(path.join(tmpdir(), 'jo-d-'));
  client.files.set('private/1/x.sav', Buffer.from('tampered'));
  client.tables.JediOutcastSave.push({ id: 's1', slot: 'x', file_url: 'private/1/x.sav', checksum: 'f'.repeat(64), saved_at: '2026-01-01T00:00:00Z' });
  await assert.rejects(pull(client, { homePath: home }, { log: () => {} }), /checksum/);
});

test('marking missions keeps campaign order and rejects unknown maps', async () => {
  const client = fakeClient();
  await markPlayed(client, { playerName: 'Marcus' }, 'kejim_base');
  const done = await markPlayed(client, { playerName: 'Marcus' }, 'kejim_post');
  assert.deepEqual(done, ['kejim_post', 'kejim_base']);
  await assert.rejects(markPlayed(client, { playerName: 'Marcus' }, 'not_a_map'), /not a campaign map/);
});

test('REST client sends the app id, bearer token and Base44 paths', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const body = String(url).includes('UploadPrivateFile') ? { file_uri: 'private/u/quick.sav' } : [];
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const client = createBase44Client({ appId: '6af625cd654fa5b8954442ce', token: 'tok', playerId: 'u1', fetchImpl });
  await client.entities.JediOutcastSave.filter({ slot: 'quick' });
  assert.equal(await client.uploadPrivateFile(Buffer.from('x'), 'quick.sav'), 'private/u/quick.sav');
  const list = new URL(calls[0].url);
  assert.equal(list.origin + list.pathname, 'https://base44.app/api/apps/6af625cd654fa5b8954442ce/entities/JediOutcastSave');
  assert.equal(list.searchParams.get('q'), '{"slot":"quick","player_id":"u1"}');
  assert.equal(calls[0].init.headers['X-App-Id'], '6af625cd654fa5b8954442ce');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok');
  assert.match(calls[1].url, /integration-endpoints\/Core\/UploadPrivateFile$/);
  assert.ok(calls[1].init.body instanceof FormData);
  assert.throws(() => createBase44Client({ appId: '../x' }), /valid Base44 app id/);
});

test('default player data folder matches OpenJO on each system', () => {
  assert.equal(defaultHomePath({ USERPROFILE: 'C:\\Users\\m' }, 'win32', 'C:\\Users\\m'),
    path.join('C:\\Users\\m', 'Documents', 'My Games', 'OpenJO', 'base'));
  assert.equal(defaultHomePath({}, 'linux', '/home/m'), '/home/m/.local/share/openjo/base');
});

test('rows carry the signed-in player id, which an update can never change', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const body = String(url).endsWith('/entities/User/me') ? { id: 'user-42' } : { id: 'row1' };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const client = createBase44Client({ appId: '6af625cd654fa5b8954442ce', token: 'tok', fetchImpl });
  assert.throws(() => client.entities.JediOutcastProfile.filter({}), /Not signed in as a player/);
  assert.equal(await client.useSignedInPlayer(), 'user-42');
  await client.entities.JediOutcastProfile.create({ player_name: 'Marcus', player_id: 'someone-else' });
  await client.entities.JediOutcastProfile.update('row1', { current_map: 'kejim_base', player_id: 'someone-else' });
  assert.match(calls[0].url, /\/entities\/User\/me$/);
  assert.deepEqual(JSON.parse(calls[1].init.body), { player_name: 'Marcus', player_id: 'user-42' });
  assert.match(calls[1].url, /\/entities\/JediOutcastProfile$/);
  assert.deepEqual(JSON.parse(calls[2].init.body), { current_map: 'kejim_base' });
  assert.equal(calls[2].init.method, 'PUT');
});
