// Presentation catalogue: reaching a level is not the same as a reward claim.
// Keep these stable IDs for the future authoritative per-character ledger.
export const LEVEL_MILESTONES = Object.freeze([
  [10,'adventurers-blessing',"Adventurer's Blessing",'Starter equipment and consumables'],
  [25,'pathfinder','Pathfinder','Exploration rewards and a title'],
  [50,'seasoned-warrior','Seasoned Warrior','Rare equipment and upgrade materials'],
  [75,'veteran','Veteran','Cosmetics and skill rewards'],
  [90,'trial-of-the-elite','Trial of the Elite','Advanced hunting contracts'],
  [100,'centurion','Centurion','Title and equipment reward'],
  [135,'legendary-warrior','Legendary Warrior','Legendary hunting challenges'],
  [155,'celestial-champion','Celestial Champion','Endgame encounters and rewards'],
  [175,'path-to-divinity','Path to Divinity','Ascension preparation rewards'],
  [200,'ascension','Ascension','Access to the existing Ascension progression'],
].map(([level,id,title,reward])=>Object.freeze({level,id,title,reward})));

export function milestoneProgress(hud) {
  const raw=hud?.levelPreviewActive ? hud.levelPreviewOriginal : hud?.level;
  const level=Number.isSafeInteger(raw)?Math.max(1,Math.min(200,raw)):1;
  return {level,rows:LEVEL_MILESTONES.map(row=>({...row,reached:level>=row.level})),
    next:LEVEL_MILESTONES.find(row=>row.level>level)??null};
}
