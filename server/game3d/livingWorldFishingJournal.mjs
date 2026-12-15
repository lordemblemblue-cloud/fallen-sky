// LW02/LW15 read-only catch journal preview. The caller supplies committed,
// authorized catch rows from the SAME character snapshot, never client saves.
// No XP, trophies, leaderboards or rewards are issued here.
import {FISHING_HABITATS} from './livingWorldFishingPreview.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__anon__','__default__'].includes(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const deny=reason=>({ok:false,reason,productionReady:false});
export function projectFishingJournal({actor,rows}={}){
 if(!actor||actor.trusted!==true||!id(actor.ownerId)||!id(actor.characterId)||!Array.isArray(rows))return deny('invalid_journal_scope');
 const species=Object.keys(FISHING_HABITATS),records=new Map(species.map(key=>[key,{species:key,catches:0,firstCaughtAt:null,bestLengthMm:null,bestMassGrams:null}]));
 const receipts=new Set(),sessions=new Set();
 for(const row of rows){
  if(!row||row.committed!==true||row.provenanceVerified!==true||
   row.ownerId!==actor.ownerId||row.characterId!==actor.characterId||!id(row.scopeId)||
   !id(row.receiptId)||!id(row.sessionId)||receipts.has(row.receiptId)||sessions.has(row.sessionId)||
   !records.has(row.species)||!int(row.completedAt)||
   !int(row.lengthMm)||row.lengthMm===0||!int(row.massGrams)||row.massGrams===0||
   row.measurementVerified!==true)return deny('invalid_catch_record');
  receipts.add(row.receiptId);sessions.add(row.sessionId);
  const rec=records.get(row.species);
  rec.catches++;
  rec.firstCaughtAt=rec.firstCaughtAt===null?row.completedAt:Math.min(rec.firstCaughtAt,row.completedAt);
  rec.bestLengthMm=Math.max(rec.bestLengthMm??0,row.lengthMm);
  rec.bestMassGrams=Math.max(rec.bestMassGrams??0,row.massGrams);
 }
 const entries=[...records.values()];
 return {ok:true,productionReady:false,readOnly:true,characterId:actor.characterId,
 totalCatches:receipts.size,discoveredSpecies:entries.filter(x=>x.catches>0).length,
 catalogSpecies:entries.length,entries,rewardsIssued:false};
}
