import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sanitizeRemoteVisual} from '../src/components/game3d/network/remoteVisualState.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const root='src/components/game3d/';
test('local identity uses selected character and equipped visible title; no world-space name tag',()=>{
 const local=read(root+'hud/LocalPlayerIdentity.jsx'),hud=read(root+'hud/JadeSoulHUD.jsx'),world=read(root+'GameWorld3D.jsx'),css=read(root+'hud/LocalPlayerIdentity.css');
 assert.match(local,/subscribeCharacters/);assert.match(local,/subscribeTitles/);
 assert.match(local,/!titles.displayHidden&&titles.equippedTitle\?\.level>0/);
 assert.match(local,/getPrismaticTitleImage\(titles.equippedPathId,title.level\)/);
 assert.match(hud,/\{!hideTarget && <LocalPlayerIdentity \/>\}/);
 assert.ok(!world.includes('<PlayerNameTag'));assert.match(world,/playerNameUI && localMicOn/);
 assert.match(css,/left:calc\(100% \+ 10px\)/);assert.match(css,/pointer-events:none/);
});
test('remote identity only projects current duel opponent, near actual head, with real duel HP',()=>{
 const world=read(root+'GameWorld3D.jsx'),duel=read(root+'social/DuelSystem.jsx'),overlay=read(root+'social/DuelOpponentIdentity.jsx');
 assert.match(world,/pid===window.__activeDuel\?\.opponentId/);
 assert.match(world,/identityHead.getWorldPosition\(tmpVec\);tmpVec.y\+=.20/);
 assert.match(duel,/id=\{theirId\} name=\{theirName\} hp=\{theirHP\} maxHp=\{theirMaxHP\}/);
 assert.match(overlay,/anchor\?\.id===id/);assert.match(overlay,/!Number.isFinite\(hp\)/);
 assert.match(overlay,/<EnemyHealthBar x=\{18\} y=\{36\} hp=\{hp\} maxHp=\{maxHp\}/);
 assert.ok(overlay.indexOf('{label}</span>')<overlay.indexOf('<EnemyHealthBar'));
});
test('cosmetic title transport is bounded and never carries HP, stats or arbitrary text',()=>{
 for(const path of ['strength','vitality','dexterity','spirit','harmony'])for(const rank of [1,12,15]){
  const v=sanitizeRemoteVisual({titlePath:path,titleRank:rank,hp:999999,damage:1000,title:'Admin'});
  assert.equal(v.titlePath,path);assert.equal(v.titleRank,rank);assert.ok(!Object.hasOwn(v,'hp'));assert.ok(!Object.hasOwn(v,'damage'));assert.ok(!Object.hasOwn(v,'title'));
 }
 for(const bad of [{},{titlePath:'admin',titleRank:15},{titlePath:'spirit',titleRank:0},{titlePath:'strength',titleRank:16},{titlePath:'harmony',titleRank:1.2},{titlePath:'spirit',titleRank:'12'}]){
  const v=sanitizeRemoteVisual(bad);assert.equal(v.titlePath,null);assert.equal(v.titleRank,0);
 }
});
test('actor and client apply identical cosmetic title constraints; preview rank stays local',()=>{
 const client=read(root+'network/remoteVisualState.mjs'),actor=read('base44/actors/FallenSkyPresence/entry.ts'),world=read(root+'GameWorld3D.jsx');
 for(const field of ['titlePath','titleRank']){
  const line=client.split('\n').find(l=>l.trim().startsWith(field+':'));
  assert.ok(line);assert.ok(actor.includes(line));
 }
 assert.match(world,/visibleTitle=!t.displayHidden&&t.equippedTitle\?\.level>0&&!t.previewActive/);
 assert.match(world,/titlePath:visibleTitle\?t.equippedPathId:null,titleRank:visibleTitle\?t.equippedTitle.level:0/);
});
