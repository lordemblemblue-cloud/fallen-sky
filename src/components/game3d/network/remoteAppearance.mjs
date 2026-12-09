// Cosmetic-only network descriptor: never accept URLs, account IDs or inventory data.
const MODELS=Object.freeze({
 eve:'/models/characters/fused/Female_Fused_v2.glb',
 eveLow:'/models/characters/fused/Female_Fused_v2_low.glb',
 adam:'/models/characters/fused/Male_Fused_v2.glb',
 eveKnight:'/models/characters/fused/costumes/Knight_Female.glb',
 adamKnight:'/models/characters/fused/costumes/Knight_Male.glb',
 artemis:'/models/characters/Artemis_Character_v5.glb',
 getsuga:'/models/characters/Getsuga_Tensho_Character_v5.glb'
});
const SLOTS=['hair','tattoo','complexion','helmet','chest','pants','gloves','boots','cape'];
const COLORS=['skin_tone','skin_color','skin_tint','hair_color','eye_color','makeup_lip_color','makeup_blush_color','makeup_eye_color','skin_highlight_color'];
const FLAGS=['skin_tint_enabled','hair_tint_enabled','eye_tint_enabled','makeup_enabled','skin_finish_enabled','skin_highlight_enabled'];
const NUMS=['height_scale','skin_tint_strength','makeup_strength','skin_finish'];
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const hex=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
const number=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
export function sanitizeRemoteAppearance(raw){
 if(!record(raw)||!Object.hasOwn(MODELS,raw.body))return null;
 const out={body:raw.body};
 for(const k of COLORS)if(hex(raw[k]))out[k]=raw[k];
 for(const k of FLAGS)if(typeof raw[k]==='boolean')out[k]=raw[k];
 for(const k of NUMS)if(number(raw[k],0,2))out[k]=raw[k];
 for(const [key,filter,limit] of [
 ['selected_assets',(k,v)=>SLOTS.includes(k)&&typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v),9],
 ['shape_controls',(k,v)=>/^[a-zA-Z0-9_]{1,50}$/.test(k)&&number(v,-1,1),48],
 ['layer_colors',(k,v)=>SLOTS.includes(k)&&hex(v),9],
 ['layer_opacity',(k,v)=>['tattoo','complexion'].includes(k)&&number(v,0,1),2],
 ['body_proportions',(k,v)=>['width','depth'].includes(k)&&number(v,.8,1.2),2]
 ])if(record(raw[key]))out[key]=Object.fromEntries(Object.entries(raw[key]).filter(([k,v])=>filter(k,v)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit));
 return JSON.stringify(out).length<=3500?out:null;
}
export function describeRemoteAppearance(a={}){
 const body=Object.keys(MODELS).find(k=>MODELS[k]===a.model_url);
 // The old hosted canonical models are represented by local approved IDs.
 const fallback=a.creator_body==='fused-female-v1'?'eve':a.creator_body==='fused-male-v1'?'adam':a.gender==='female'?'artemis':'getsuga';
 return sanitizeRemoteAppearance({...a,body:body||fallback});
}
export function resolveRemoteAppearance(raw){
 const a=sanitizeRemoteAppearance(raw);if(!a)return null;
 const {body,...appearance}=a;
 const female=['eve','eveLow','eveKnight','artemis'].includes(body),fused=!['artemis','getsuga'].includes(body);
 return {...appearance,gender:female?'female':'male',creator_body:fused?(female?'fused-female-v1':'fused-male-v1'):'',model_url:MODELS[body]};
}
