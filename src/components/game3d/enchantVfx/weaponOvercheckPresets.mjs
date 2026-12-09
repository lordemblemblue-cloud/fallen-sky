// Owner reference: fallen_sky_weapon_enchantment_overcheck_prismatic_aura.html.
// Exact percentage breakpoints and interpolated author parameters; no demo rig.
const palettes=Object.freeze({
 neutral:['#cbd5e1','#f5f0e6','#ffffff','#94a3b8','#475569'],
 range:['#7dd3fc','#e0f2fe','#ffffff','#38bdf8','#1e3a8a'],
 chi:['#6366f1','#a855f7','#e9d5ff','#3b82f6','#1e1b4b'],
 defense:['#10b981','#6ee7b7','#ecfdf5','#059669','#064e3b'],
});
// Each pair is base + k * delta from the supplied HTML.
const fields=['clearance','emanationReach','innerIntensity','outerIntensity','prismSpread','plumeFraction','plumeIntensity','moteFraction','overcheckDetail','crimsonVein','harmonicSpeed'];
const tiers=[
 [0,35,'Base Temper','neutral',[[.008,.004],[.012,.008],[.42,.22],0,[.25,.15],.22,[.35,.15],.20,0,0,.72]],
 [35,70,'Keen Resonance','range',[[.012,.004],[.022,.012],[.68,.22],[.18,.14],[.48,.18],.45,[.58,.18],.42,.10,0,.88]],
 [70,105,'Astral Infusion','chi',[[.016,.004],[.036,.014],[.92,.16],[.35,.15],[.72,.15],.68,[.82,.16],.65,.25,0,1.02]],
 [105,120,'Apex Saturation','defense',[[.020,.003],[.050,.012],[1.08,.12],[.52,.12],[.88,.08],.80,[.98,.12],.78,.42,0,1.12]],
 [120,140,'Overcheck I','chi',[[.022,.004],[.062,.014],[1.22,.12],[.68,.14],1,.90,[1.12,.12],.88,[.72,.18],0,1.22]],
 [140,170,'Overcheck II','defense',[[.026,.005],[.076,.018],[1.35,.14],[.82,.16],1.12,.96,[1.25,.15],.95,[1.05,.25],[.08,.12],1.32]],
 [170,200,'Max Overcheck','neutral',[[.030,.006],[.092,.022],[1.48,.18],[.96,.20],1.25,1,[1.40,.18],1,[1.45,.35],[.85,.15],1.45]],
];
export function resolveWeaponOvercheckPreset(value){
 const number=Number(value);
 const percent=Number.isFinite(number)?Math.max(0,Math.min(200,number)):0;
 // 120 and 170 are inclusive on the new tier in the actual source resolver.
 const index=percent<=35?0:percent<=70?1:percent<=105?2:percent<120?3:percent<=140?4:percent<170?5:6;
 const [lo,hi,label,specialization,values]=tiers[index];
 const k=(percent-lo)/(hi-lo);
 const [primary,secondary,tertiary,prism,deepCore]=palettes[specialization];
 return {percent,active:true,index,label,specialization,palette:{primary,secondary,tertiary,prism,deepCore},
  ...Object.fromEntries(fields.map((name,i)=>[name,Array.isArray(values[i])?values[i][0]+k*values[i][1]:values[i]]))};
}
// Keep rarity/quality as budgets only, not as replacement colors or tier thresholds.
export function withWeaponOvercheck(style){
 if(!style)return style;
 const preset=resolveWeaponOvercheckPreset(style.percent);
 const layers=style.quality==='mobile'?1:preset.outerIntensity>0?2:1;
 return {...style,active:preset.active,stageLabel:preset.label,palette:preset.palette,preset,
   stageIndex:Math.min(5,preset.index+1),accent:null,accent2:null,accentAmount:0,
   emissiveGain:Math.min(1,preset.innerIntensity*.45),stageEmissive:Math.min(1,preset.innerIntensity*.6),
   motion:Math.min(1,preset.harmonicSpeed/1.45),reach:1,
   externalAura:{strength:Math.min(1,preset.innerIntensity*.5),layers},
   // Containment: no free-floating legacy sparks; detailed filaments are on the shell.
   sparks:0};
}
