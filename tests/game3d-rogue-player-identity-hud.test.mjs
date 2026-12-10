import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../src/components/game3d/'+path, import.meta.url),'utf8');
test('rogue name is opt-in and ordinary enemy markers preserve their existing level and HP layout',()=>{
 const bar=read('EnemyHealthBar.jsx'), layer=read('RogueAIHPBarLayer.jsx');
 assert.match(bar,/showName = false/);
 assert.match(bar,/showName && name/);
 assert.ok(bar.indexOf('showName && name')<bar.indexOf('role="progressbar"'));
 assert.match(layer,/name=\{b.name\}\s+showName/);
});
test('rogue marker follows the cached rig head and has a close fallback',()=>{
 const layer=read('RogueAIHPBarLayer.jsx');
 assert.match(layer,/new WeakMap\(\)/);
 assert.match(layer,/head.getWorldPosition\(tmpVec.current\)/);
 assert.match(layer,/tmpVec.current.y \+= 0.20/);
 assert.match(layer,/r.group.position.y \+ 1.85/);
 assert.doesNotMatch(layer,/r.group.position.y \+ 2.2/);
});
test('world teardown removes stale rogue HP markers and retains alive/visibility filters',()=>{
 const layer=read('RogueAIHPBarLayer.jsx');
 assert.match(layer,/if \(!rogues \|\| !camera \|\| !containerRef.current\) \{\s*setBars\(previous => previous.length \? \[\] : previous\)/);
 assert.match(layer,/!r.alive \|\| r.dying \|\| !r.group.visible/);
});
