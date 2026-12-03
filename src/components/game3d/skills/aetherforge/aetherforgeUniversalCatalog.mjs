// AetherForge intake: source-derived definitions, not yet registered in the live game.
// Damage is nominal raw HP before the game's combat authority/defense rules.
// Proposed values are explicitly marked; do not publish as approved balance.
const define = (id, name, kind, source, trigger, damage, extra={}) => Object.freeze({
  skill_id: 'aetherforge_'+id, skill_name: name, group: 'universal',
  weapon_type: null, kind, source, trigger, damage: Object.freeze(damage), ...extra
});
export const AETHERFORGE_UNIVERSAL_SKILLS=Object.freeze([
  define('speed_blitz','Speed Blitz','attack','speed_blitz_magical_swords','btn-vfx-1',{perHit:480,hits:1},{impactSeconds:0.72,visualSeconds:2.15}),
  define('magical_swords','Magical Swords','attack','speed_blitz_magical_swords','btn-vfx-2',{perHit:65,hits:14},{visualSeconds:4.2}),
  define('twin_dagger_x_slash','Twin Dagger X-Slash','attack','daggers_astral_bow','btn-atk-1',{perHit:340,hits:1},{impactSeconds:0.56,visualSeconds:2.4}),
  define('five_seeking_arrows','Five Seeking Arrows','attack','daggers_astral_bow','btn-atk-2',{perHit:115,hits:5},{visualSeconds:2.6}),
  define('charged_giant_arrow','Charged Giant Arrow','attack','daggers_astral_bow','btn-atk-3',{perHit:580,hits:1,splashPerTarget:290},{splashRadius:9.5,visualSeconds:3.8}),
  define('sumie_reality_vortex','Sumi-e Reality Vortex','attack','sumi_e_vortex_spiritual_lightning_dragon','btn-vortex',{perHit:450,hits:1,proposed:true},{impactSeconds:3.35,visualSeconds:5.2}),
  define('spiritual_lightning_dragon','Spiritual Lightning Dragon','invocation','sumi_e_vortex_spiritual_lightning_dragon','btn-dragon',{perHit:850,hits:1,proposed:true},{impactSeconds:2.6,visualSeconds:5.6}),
  define('shadow_wolf_summon','Shadow Wolf Summon','summon','shadow_wolf_summon','btn-summon',{perHit:0,hits:0},{weaveSeconds:2.8}),
  define('wolf_ranged_slash','Wolf Ranged Slash','summon_command','shadow_wolf_summon','btn-slash',{perHit:220,hits:1,sourceMin:195,sourceMax:239,proposed:true},{requiresSummon:'aetherforge_shadow_wolf_summon'}),
  define('wolf_triple_barrage','Wolf Triple Barrage','summon_command','shadow_wolf_summon','btn-barrage',{perHit:220,hits:3,sourceMin:195,sourceMax:239,proposed:true},{requiresSummon:'aetherforge_shadow_wolf_summon',launchIntervalSeconds:0.16}),
  define('aerial_dagger_energy_wolf','Aerial Dagger Vortex & Energy Wolf','channel','aerial_dagger_vortex_energy_wolf','btn-hold',{releaseBase:320,tickMin:35,tickMax:60,tickIntervalSeconds:0.44,maxMultiplier:2.5},{holdChargeSeconds:4.5})
]);
const byId=new Map(AETHERFORGE_UNIVERSAL_SKILLS.map(s=>[s.skill_id,s]));
export function getAetherforgeSkill(id){return byId.get(id)??null;}
export function nominalDirectDamage(id){
  const d=getAetherforgeSkill(id)?.damage;
  return d && Number.isFinite(d.perHit) ? d.perHit*d.hits : null;
}
// Stage 2 charge, as authored in the preview; the ignition stage is separate.
export function energyWolfHoldStats(seconds){
  const ratio=Math.max(0,Math.min(1,Number.isFinite(seconds)?seconds/4.5:0));
  const multiplier=1.2+ratio*1.3;
  return {multiplier,tickDamage:Math.round(35+ratio*25),releaseDamage:Math.round(320*multiplier)};
}
