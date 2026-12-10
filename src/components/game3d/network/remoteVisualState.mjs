// Bounded presentation only. No ownership, inventory, damage or arbitrary URLs.
export const REMOTE_WEAPON_IDS=Object.freeze(['energy_sword','odachi','fantasy_sword','fantasy_bow','violet_bow','ornate_bow','daggers','training_bow']);
const rarities=['common','unique','rare','elite','legendary','mythic','chosen'];
const n=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):min;
export function sanitizeRemoteVisual(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 return {weapon:REMOTE_WEAPON_IDS.includes(raw.weapon)?raw.weapon:null,
 enchant:n(raw.enchant,0,200),rarity:rarities.includes(raw.rarity)?raw.rarity:'common',
 drawing:raw.drawing===true,aiming:raw.aiming===true,
 titlePath:['strength','vitality','dexterity','spirit','harmony'].includes(raw.titlePath)&&Number.isInteger(raw.titleRank)&&raw.titleRank>=1&&raw.titleRank<=15?raw.titlePath:null,
 titleRank:['strength','vitality','dexterity','spirit','harmony'].includes(raw.titlePath)&&Number.isInteger(raw.titleRank)&&raw.titleRank>=1&&raw.titleRank<=15?raw.titleRank:0,
 halo:n(raw.halo,0,200),haloHidden:raw.haloHidden===true,wing:raw.wing===null||raw.wing===undefined?null:n(raw.wing,0,200),prism:Math.floor(n(raw.prism,0,6)),
 auraActive:raw.auraActive===true||raw.ascended===true,auraNature:['destroyer','defensive','marksman','balanced','neutral'].includes(raw.auraNature)?raw.auraNature:raw.nature&&['destroyer','defensive','marksman','balanced'].includes(raw.nature)?raw.nature:'neutral',
 ascended:raw.ascended===true,nature:['destroyer','defensive','marksman','balanced'].includes(raw.nature)?raw.nature:'neutral',cloak:raw.ascended===true&&raw.cloak===true,hover:n(raw.hover,0,1)};
}
// Euler Y in XYZ order folds at +/-90 degrees; the projected +Z forward
// vector from the actual quaternion preserves all four quadrants.
export function quaternionHeading(q){
 const x=2*(q.x*q.z+q.w*q.y),z=1-2*(q.x*q.x+q.y*q.y);
 return Math.atan2(x,z);
}
export function remoteWeaponId(visual,family){
 if(!visual)return null;
 if(visual.type==='daggers')return 'daggers';
 if(visual.type==='pack'&&REMOTE_WEAPON_IDS.includes(visual.id))return visual.id;
 if(visual.type==='external'&&visual.id==='/game3d/test-gear/training-bow.glb')return 'training_bow';
 return family==='bow'?'violet_bow':family==='dual_blades'?'daggers':family==='sword'?'fantasy_sword':null;
}
