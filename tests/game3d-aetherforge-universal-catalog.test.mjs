import test from 'node:test';
import assert from 'node:assert/strict';
import { AETHERFORGE_UNIVERSAL_SKILLS as skills, getAetherforgeSkill, nominalDirectDamage, energyWolfHoldStats } from '../src/components/game3d/skills/aetherforge/aetherforgeUniversalCatalog.mjs';
test('11 unique weapon-independent skills',()=>{
 assert.equal(skills.length,11);assert.equal(new Set(skills.map(s=>s.skill_id)).size,11);
 assert.ok(skills.every(s=>s.group==='universal'&&s.weapon_type===null));
});
test('source totals and splash are distinct',()=>{
 for(const [id,d] of [['speed_blitz',480],['magical_swords',910],['twin_dagger_x_slash',340],['five_seeking_arrows',575],['charged_giant_arrow',580],['wolf_triple_barrage',660]])assert.equal(nominalDirectDamage('aetherforge_'+id),d);
 assert.equal(getAetherforgeSkill('aetherforge_charged_giant_arrow').damage.splashPerTarget,290);
});
test('summon is not an immediate damage hit and commands require the wolf',()=>{
 assert.equal(nominalDirectDamage('aetherforge_shadow_wolf_summon'),0);
 for(const s of skills.filter(s=>s.kind==='summon_command')) assert.equal(s.requiresSummon,'aetherforge_shadow_wolf_summon');
});
test('charge matches source and clamps at maximum',()=>{
 assert.deepEqual(energyWolfHoldStats(0),{multiplier:1.2,tickDamage:35,releaseDamage:384});
 assert.deepEqual(energyWolfHoldStats(4.5),{multiplier:2.5,tickDamage:60,releaseDamage:800});
 assert.deepEqual(energyWolfHoldStats(100),energyWolfHoldStats(4.5));
});
test('proposed values remain distinguishable',()=>{
 assert.equal(getAetherforgeSkill('aetherforge_sumie_reality_vortex').damage.proposed,true);
 assert.equal(getAetherforgeSkill('aetherforge_spiritual_lightning_dragon').damage.proposed,true);
 assert.equal(getAetherforgeSkill('unknown'),null);
});
