import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { URL } from 'node:url';
import { GAMES_HUB_TILES, JEDI_OUTCAST_RELEASED, isTilePlayable, tileBackdrop } from '../src/components/games/hub/gamesHubCatalog.mjs';
import { JEDI_OUTCAST_CHAPTERS, JEDI_OUTCAST_ENTITIES, JEDI_OUTCAST_MAPS } from '../src/components/jediOutcast/jediOutcastCampaign.mjs';
import { CAMPAIGN_MAPS } from '../jedi-outcast/base44-sync/maps.mjs';
import { JO_ENTITIES } from '../jedi-outcast/base44-sync/base44.mjs';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Jedi Outcast is the fourth game on the hub and launches its own page', () => {
  const tile = GAMES_HUB_TILES[3];
  assert.equal(tile.id, 'jedi-outcast');
  assert.equal(tile.title, 'Jedi Outcast');
  assert.equal(tile.to, '/jedi-outcast');
  assert.equal(JEDI_OUTCAST_RELEASED, true);
  assert.equal(tile.releaseStatus, 'ready');
  assert.equal(isTilePlayable(tile, { '/jedi-outcast': {} }), true);
  assert.equal(isTilePlayable(tile, { '/': {} }), false, 'no route, no launch');
  assert.equal(isTilePlayable({ ...tile, releaseStatus: 'coming-soon' }, { '/jedi-outcast': {} }), false);
  for (const url of [tile.art, tile.backdrop]) {
    assert.match(url, /^\/hub\/jedi-outcast-[a-z]+\.webp$/);
    const file = new URL(`../public${url}`, import.meta.url);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(8, 12).toString('latin1'), 'WEBP');
    assert.ok(statSync(file).size < 80 * 1024, `${url} stays under 80 KB`);
  }
  assert.equal(tileBackdrop(tile), '/hub/jedi-outcast-backdrop.webp');
});

test('the other three games are unchanged by the new tile', () => {
  const [duelist, fallen, fantasy] = GAMES_HUB_TILES;
  assert.deepEqual([duelist.id, duelist.to], ['duelist', '/duelist']);
  assert.deepEqual([fallen.id, fallen.to, fallen.releaseStatus], ['fallen-sky', '/gameview', 'beta-experimental']);
  assert.deepEqual([fantasy.id, fantasy.to, fantasy.releaseStatus], ['fantasy-battle', '/fantasy-battle', 'coming-soon']);
});

test('the direct /jedi-outcast link follows the same release switch', () => {
  const route = source('src/routes/jedi-outcast.jsx');
  assert.match(route, /createFileRoute\('\/jedi-outcast'\)/);
  assert.match(route, /component: JEDI_OUTCAST_RELEASED \? JediOutcastPage : JediOutcastComingSoon/);
  assert.match(source('src/components/jediOutcast/JediOutcastPage.jsx'), /href="\/"/);
});

test('the page and the PC sync tool list the same 24 missions in order', () => {
  assert.equal(JEDI_OUTCAST_MAPS.length, 24);
  assert.deepEqual([...JEDI_OUTCAST_MAPS], CAMPAIGN_MAPS);
  assert.equal(JEDI_OUTCAST_CHAPTERS.reduce((n, chapter) => n + chapter.maps.length, 0), 24);
});

test('Jedi Outcast player data entities are owner-only and match the sync tool', () => {
  assert.deepEqual([...JEDI_OUTCAST_ENTITIES], [...JO_ENTITIES]);
  for (const name of JEDI_OUTCAST_ENTITIES) {
    const schema = JSON.parse(source(`base44/entities/${name}.jsonc`));
    assert.equal(schema.name, name);
    assert.ok(schema.required.includes('player_id'), `${name} requires player_id`);
    for (const op of ['create', 'read', 'update', 'delete']) {
      assert.deepEqual(schema.rls[op], { 'data.player_id': '{{user.id}}' }, `${name} ${op} is owner-only`);
    }
  }
  const profile = JSON.parse(source('base44/entities/JediOutcastProfile.jsonc'));
  assert.deepEqual(profile.properties.missions_completed.items.enum, CAMPAIGN_MAPS);
});
