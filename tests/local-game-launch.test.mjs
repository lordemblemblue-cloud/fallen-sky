import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JEDI_OUTCAST_REQUIRED, inspectOutcastFiles, LOCAL_GAME_PROTOCOLS } from '../src/components/games/launch/localGameManifest.mjs';
import { GAMES_HUB_TILES, isTilePlayable } from '../src/components/games/hub/gamesHubCatalog.mjs';
import { stepFocusIndex, focusIndexForId } from '../src/components/games/hub/gamesHubNavigation.mjs';
const files = (prefix, required = JEDI_OUTCAST_REQUIRED) => required.map(name => ({webkitRelativePath: prefix + name, size: 100}));
test('directory selection works for installation root or GameData', () => {
  assert.deepEqual(inspectOutcastFiles(files('Copy/GameData/')), {missing: [], multiplayer: false, archiveCount: 3});
  assert.deepEqual(inspectOutcastFiles([...files('GameData/'), {webkitRelativePath:'GameData/jk2mp.exe',size:100}, {webkitRelativePath:'GameData/base/patch.pk3',size:5}]), {missing: [], multiplayer:true, archiveCount: 4});
});
test('missing, empty or scattered files do not pass inventory', () => {
  assert.equal(inspectOutcastFiles([]).missing.length, JEDI_OUTCAST_REQUIRED.length);
  assert.deepEqual(inspectOutcastFiles(files('GameData/', JEDI_OUTCAST_REQUIRED.slice(1))).missing, ['jk2sp.exe']);
  const split = [...files('Copy/', JEDI_OUTCAST_REQUIRED.slice(0,2)), ...files('Copy/GameData/', JEDI_OUTCAST_REQUIRED.slice(2))];
  assert.ok(inspectOutcastFiles(split).missing.length > 0);
  const empty = files('GameData/'); empty[0].size=0;
  assert.deepEqual(inspectOutcastFiles(empty).missing, ['jk2sp.exe']);
});
test('native setup tile resolves only to registered route; Fantasy Battle gate unchanged', () => {
  const routes = {'/jedi-outcast':{},'/fantasy-battle':{}};
  assert.equal(GAMES_HUB_TILES.length, 4);
  const tile = GAMES_HUB_TILES.find(x=>x.id==='jedi-outcast');
  assert.equal(isTilePlayable(tile,routes),true);
  assert.equal(isTilePlayable(tile,{}),false);
  assert.equal(isTilePlayable(GAMES_HUB_TILES[2], routes),false);
});
test('launch protocols are fixed actions, not an executable or command from the web', () => {
  assert.deepEqual(Object.values(LOCAL_GAME_PROTOCOLS), ['axe-outcast://play','axe-outcast-mp://play']);
  const script=readFileSync(new URL('../public/launchers/Install-AXE-Outcast.ps1',import.meta.url),'utf8');
  const command=script.split('\n').find(x=>x.trim().startsWith('$command ='));
  assert.ok(command);
  assert.doesNotMatch(command, /%1|Invoke-Expression|ExecutionPolicy/i);
  assert.match(script, /Start-Process -FilePath \$binary -WorkingDirectory \$root/);
  assert.doesNotMatch(script,/Invoke-WebRequest|Set-ExecutionPolicy|RunAs/);
  assert.match(script, /Get-FileHash .* -Algorithm SHA256/);
  assert.match(script, /\[IO\.Directory\]::Move\(\$stage,\$target\)/);
});
test('native game reached beyond Fantasy Battle with existing navigation', () => {
  const count=GAMES_HUB_TILES.length;
  assert.equal(stepFocusIndex(2,1,count).index,focusIndexForId(GAMES_HUB_TILES,'jedi-outcast'));
  assert.equal(stepFocusIndex(3,1,count).edge,'end');
});
