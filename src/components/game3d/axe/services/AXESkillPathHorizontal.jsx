import { useEffect, useRef, useState } from 'react';
import { ArrowUp, BookOpen, Shield, Sparkles } from 'lucide-react';
import { getSkillById, scaleStat } from '../../skills/skillRegistry';
import { getSkillMastery, subscribeSkillMastery } from '../../skills/skillMasteryStore';
import {
  getWeaponSkillPoints, investWeaponSkillPoint, subscribeWeaponSkillPoints,
  isWeaponSkillUnlocked,
} from '../../skills/weaponSkillPointsStore';
import {
  WEAPON_SKILL_TIERS, weaponSkillTierForId, weaponTierUnlocked,
} from '../../../../../base44/shared/weaponSkillPoints.mjs';
import './AXESkillPathHorizontal.css';

const PATH_ORDER = ['single', 'three', 'aerial'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const WEAPON_LABELS = { damage:'Damage', range:'Range', defense:'Defense' };
const formatValue = (skill,key,level) => {
  const value=scaleStat(skill,key,level);
  return /pct|chance|reflect/.test(key) ? (value*100).toFixed(1)+'%'
    : Number(value).toFixed(1);
};
const prettyKey = value => String(value).replaceAll('_',' ').replace(/\b\w/g,letter=>letter.toUpperCase());
const skillIcon = (kind,size=34) => <svg viewBox="0 0 64 64" width={size} height={size}
    fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" className={'axe-hp-glyph axe-hp-glyph--'+kind}>
    {kind==='single'&&<><path d="M12 51Q31 34 52 8" strokeWidth="4"/>
      <path d="M15 46Q31 22 52 8L38 35Z" fill="currentColor" opacity=".22"/></>}
    {kind==='triple'&&<><path d="M9 46L28 12M26 52L45 16M43 55L58 28" strokeWidth="5"/></>}
    {kind==='aerial'&&<><ellipse cx="32" cy="47" rx="26" ry="8" strokeWidth="3"/>
      <path d="M32 9L26 34 32 29 38 34 32 9Z" fill="currentColor" opacity=".55"/>
      <path d="M14 20L17 39M50 20L47 39M7 35L22 42M57 35L42 42" strokeWidth="3"/></>}
    {kind==='precision'&&<><circle cx="32" cy="32" r="18" strokeWidth="3"/>
      <circle cx="32" cy="32" r="7" strokeWidth="3"/><path d="M32 3V17M32 47V61M3 32H17M47 32H61" strokeWidth="3"/></>}
    {kind==='momentum'&&<><path d="M7 19L24 32 7 45M25 19L42 32 25 45M43 19L59 32 43 45" strokeWidth="4"/></>}
    {kind==='aerial-passive'&&<><ellipse cx="32" cy="47" rx="24" ry="7" strokeWidth="3"/>
      <path d="M32 42V8M18 22L32 8 46 22" strokeWidth="3"/></>}
    {kind==='passive'&&<><path d="M10 48Q20 20 53 11Q47 43 18 54Z" strokeWidth="3"/>
      <path d="M16 52Q33 30 46 21" strokeWidth="3"/></>}
  </svg>;

function BranchCard({ icon, title, subtitle, locked=false, selected=false, equipped=false,
  onClick, onDoubleClick, onContextMenu, className='', step=null }) {
  const status=equipped?'Equipped':locked?'Locked':'Unlocked';
  return <button type="button" className={['axe-hp-node',className,selected?'axe-hp-node--selected':'',
    locked?'axe-hp-node--locked':'',equipped?'axe-hp-node--equipped':''].join(' ')} aria-pressed={selected}
    aria-label={title+(locked?' — locked':'')} title={title+(onDoubleClick?' — Double-click or right-click to equip':'')}
    onClick={onClick} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu}>
    {step&&<span className="axe-hp-node-step" aria-hidden="true">{step}</span>}
    <span className="axe-hp-node-glyph">{skillIcon(icon,34)}</span>
    <strong>{title}</strong>
    {subtitle&&<small>{subtitle}</small>}
    <span className={'axe-hp-node-status axe-hp-node-status--'+status.toLowerCase()}>{locked?'◇ ':equipped?'✦ ':'◆ '}{status}</span>
  </button>;
}

export default function AXESkillPathHorizontal({
  category, paths, activePathId, onChangePath, selected, onSelect, activeIds=[],
  onFeedback, onEquipSkill, onActivateWeapon, activeMode,
}) {
  const [points,setPoints]=useState(getWeaponSkillPoints);
  const sharedScrollRef=useRef(null);
  const [,setMasteryRevision]=useState(0);
  useEffect(()=>subscribeWeaponSkillPoints(setPoints),[]);
  useEffect(()=>subscribeSkillMastery(()=>setMasteryRevision(v=>v+1)),[]);
  const path=paths.find(item=>item.id===activePathId)||paths[0];
  // The whole tree (every path, then the passive stages) is one viewport that scrolls up and down with the mouse wheel,
  // with no visible scrollbar (owner 2026-12-06: "an invisible scroll wheel that allows you to scroll up and down so you
  // can see the rest of the skill tree. That way you don't have to squish everything"). The path chooser jumps to a path.
  const sectionRefs=useRef({});
  const showPath=id=>{
    onChangePath(id);
    const el=sectionRefs.current[id], viewport=sharedScrollRef.current;
    if(el&&viewport)viewport.scrollTo?.({top:Math.max(0,el.offsetTop-viewport.offsetTop-6),behavior:'smooth'});
  };
  useEffect(()=>{ if(sharedScrollRef.current)sharedScrollRef.current.scrollTop=0; },[category]);
  if(!path)return null;
  const select=(kind,id,tier,stageIndex=null)=>{
    onSelect({kind,id,tier,stageIndex,lane:path.id,category});
  };
  // a card in another path: that path becomes the current one, with the card selected
  const selectIn=(lane,kind,id,tier,stageIndex=null)=>{
    if(lane!==path.id)onChangePath(lane);
    onSelect({kind,id,tier,stageIndex,lane,category});
  };
  const node=selected?.lane===path.id?selected:
    {kind:'skill',id:path.active[0],tier:1,lane:path.id,category};
  const root=getSkillById(path.active[0]);
  const nodeSkill=node.kind==='skill'?getSkillById(node.id):null;
  const activeSkill=nodeSkill||root;
  const selectedPassive=path.passives.find(p=>p.id===node.id);
  const nodeStageIndex=node.kind==='stage'?node.stageIndex:
    node.kind==='passive'?Math.min(4,Math.max(0,(node.tier||1)-1)):
    (weaponSkillTierForId(activeSkill?.skill_id)?.tierIndex??0);
  const stageIndex=Math.max(0,Math.min(WEAPON_SKILL_TIERS.length-1,nodeStageIndex||0));
  const cap=WEAPON_SKILL_TIERS[stageIndex];
  const spent=points.save?.nodes?.[category]?.[stageIndex]||0;
  const stageAvailable=weaponTierUnlocked(points.save,category,stageIndex);
  const canUpgrade=stageAvailable&&spent<cap&&points.available>0;
  const nodeLevel=activeSkill?getSkillMastery(activeSkill.skill_id):null;
  const nodeIndex=path.active.indexOf(node.id);
  const displayTitle=node.kind==='stage'?'Charge Focus '+ROMAN[stageIndex]:
    node.kind==='passive'?selectedPassive?.label||'Linked Passive':
    path.titles?.[nodeIndex]||activeSkill?.skill_name||'Select a skill';
  const description=node.kind==='stage'
    ? 'Existing weapon skill point stage '+(stageIndex+1)+'. Completing the preceding stage unlocks the next paired skills and free charged-strike passive.'
    :node.kind==='passive'
      ? 'Linked passive display for the existing weapon-point system. Each newly unlocked paid stage grants +1% charged-strike damage across this weapon path.'
      :activeSkill?.description||'Select a registered ability to view its details.';
  const level=node.kind==='skill'?nodeLevel:null;
  const effectKeys=node.kind==='skill'&&activeSkill?Object.keys(activeSkill.scaling||{}):[];
  const unlockedStageCount=WEAPON_SKILL_TIERS.reduce((count,_,i)=>
    count+(weaponTierUnlocked(points.save,category,i)?1:0),0);
  const handleUpgrade=()=>{
    if(!canUpgrade)return;
    try {
      const result=investWeaponSkillPoint(category,stageIndex,1);
      onFeedback?.(result.ok
        ? 'Allocated one weapon skill point to '+WEAPON_LABELS[category]+' stage '+(stageIndex+1)+'.'
        : ({NOT_ENOUGH_SKILL_POINTS:'Earn more skill points through character levels.',
          PREVIOUS_TIER_LOCKED:'Complete the preceding weapon stage first.',
          TIER_CAPPED:'This stage is already complete.'})[result.reason]||'Unable to invest skill points.');
    } catch(error) {
      console.error('[Game3D/SkillTree] Weapon point upgrade failed:',error);
      onFeedback?.('Could not upgrade this stage. Your saved skill points were not changed by this screen.');
    }
  };
  const choosePath=index=>{
    const id=PATH_ORDER[(index+PATH_ORDER.length)%PATH_ORDER.length];
    showPath(id);
  };
  const currentIndex=PATH_ORDER.indexOf(path.id);
  // Canonical source is the registered weapon attacks; the paid weapon stages are the passive section, never presented
  // as castable attacks.
  return <div className="axe-hp-workspace">
    <nav className="axe-hp-wheel" aria-label="Single, Multi and Aerial paths"
      tabIndex={0}
      onKeyDown={event=>{
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){
          event.preventDefault();
          choosePath(currentIndex+(event.key==='ArrowDown'?1:-1));
        }
      }}>
      {paths.map(entry=><button type="button" key={entry.id}
        className={entry.id===path.id?'axe-hp-wheel-current':''}
        aria-pressed={entry.id===path.id}
        onClick={()=>showPath(entry.id)}
        aria-label={'Show '+(entry.id==='three'?'Multi':entry.id==='single'?'Single':'Aerial')+' skill path'}>
        {skillIcon(entry.icon,34)}
        <span>{entry.id==='three'?'Multi':entry.id==='single'?'Single':'Aerial'}</span>
      </button>)}
    </nav>
    <div className="axe-hp-stage">
      <div className="axe-hp-lanes-layout">
        <section className="axe-hp-fork-tree" aria-label={WEAPON_LABELS[category]+' skill tree'}>
          <div ref={sharedScrollRef} className="axe-hp-tree-branches axe-hp-tree-vertical" tabIndex={0}
            aria-label="Skill tree; scroll up and down to see all of it"
            onKeyDown={event=>{
              if(event.key==='ArrowDown'||event.key==='ArrowUp'||event.key==='PageDown'||event.key==='PageUp'){
                event.preventDefault();
                const step=event.key.startsWith('Page')?360:120;
                if(sharedScrollRef.current)sharedScrollRef.current.scrollTop+=
                  (event.key==='ArrowUp'||event.key==='PageUp')?-step:step;
              }
            }}>
            {paths.map(entry=>{
              const cards=entry.active.map((skillId,i)=>({skillId,title:entry.titles[i],icon:entry.icon,tier:i+1}));
              const unlockedHere=cards.filter(card=>{const skill=getSkillById(card.skillId);return skill&&isWeaponSkillUnlocked(skill.skill_id);}).length;
              const label=entry.id==='three'?'Multi':entry.id==='single'?'Single':'Aerial';
              return <section key={entry.id} ref={el=>{sectionRefs.current[entry.id]=el;}}
                className={'axe-hp-path-section'+(entry.id===path.id?' axe-hp-path-section--current':'')}
                aria-label={label+' path: '+entry.label}>
                <header className="axe-hp-section-head">
                  <span className="axe-hp-section-icon">{skillIcon(entry.icon,22)}</span>
                  <h4><span>{label} path</span> · {entry.label}</h4>
                  <span className="axe-hp-section-count">{unlockedHere} / {cards.length} unlocked</span>
                </header>
                <div className="axe-hp-tree-track" role="list" aria-label={'Skills · '+entry.label}>
                  {cards.map((card,i)=>{
                    const skill=card.skillId?getSkillById(card.skillId):null;
                    const id=card.skillId;
                    const locked=skill?!isWeaponSkillUnlocked(skill.skill_id):true;
                    const name=card.title||skill?.skill_name||'Unknown skill';
                    const subtitle=skill && name!==skill.skill_name ? name : '';
                    return <div role="listitem" className="axe-hp-track-item" key={id||i}>
                      <BranchCard icon={card.icon} title={skill?.skill_name||name} subtitle={subtitle} step={ROMAN[i]||String(i+1)}
                        locked={locked} selected={node.id===id&&entry.id===path.id}
                        equipped={activeIds.includes(id)}
                        onClick={()=>selectIn(entry.id,'skill',id,card.tier)}
                        onDoubleClick={skill?()=>onEquipSkill?.(skill.skill_id):undefined}
                        onContextMenu={skill?event=>{event.preventDefault();onEquipSkill?.(skill.skill_id);}:undefined}/>
                      {i<cards.length-1&&<span className="axe-hp-track-arrow" aria-hidden="true">›</span>}
                    </div>;
                  })}
                </div>
              </section>;
            })}
            <section className="axe-hp-path-section axe-hp-path-section--passive" aria-label={WEAPON_LABELS[category]+' passive stages'}>
              <header className="axe-hp-section-head">
                <span className="axe-hp-section-icon">{skillIcon('passive',22)}</span>
                <h4><span>Passive stages</span> · automatic, for every path</h4>
                <span className="axe-hp-section-count">{unlockedStageCount} / {WEAPON_SKILL_TIERS.length} unlocked</span>
              </header>
              <div className="axe-hp-tree-track axe-hp-track-passive" role="list"
                aria-label={'Passives · '+WEAPON_LABELS[category]+' (automatic)'}>
                {WEAPON_SKILL_TIERS.map((cost,i)=>{
                  const unlocked=weaponTierUnlocked(points.save,category,i);
                  const id='stage_'+category+'_'+i;
                  return <div role="listitem" className="axe-hp-track-item" key={id}>
                    <BranchCard icon={i%2?'precision':'passive'} step={ROMAN[i]}
                      title={'Charge Focus '+ROMAN[i]}
                      subtitle={unlocked?'+1% charged-strike damage':cost+' skill points · after stage '+(ROMAN[i-1]||'—')}
                      locked={!unlocked} selected={node.id===id}
                      onClick={()=>select('stage',id,i+1,i)}/>
                    {i<WEAPON_SKILL_TIERS.length-1&&
                      <span className="axe-hp-track-arrow" aria-hidden="true">›</span>}
                  </div>;
                })}
              </div>
            </section>
          </div>
        </section>
        <aside className="axe-hp-info" aria-label="Selected skill information">
          <div className="axe-hp-info-identity">
            <small>{path.label} · {WEAPON_LABELS[category]}</small>
            <h2>{displayTitle}</h2>
            <p>{description}</p>
            {level&&<span className="axe-hp-info-level">Lv. {level.level} / {level.maxLevel}</span>}
          </div>
          <h3><BookOpen size={17}/> Skill Information</h3>
          <dl>
            <div><dt>Skill Type</dt><dd>{node.kind==='skill'?'Active':node.kind==='stage'?'Passive Stage':'Linked Passive'}</dd></div>
            <div><dt>Hits</dt><dd>{node.kind==='skill'?(activeSkill?.hit_count??'—'):'—'}</dd></div>
            <div><dt>Cooldown</dt><dd>{node.kind==='skill'&&activeSkill?activeSkill.cooldown+' sec':'—'}</dd></div>
            <div><dt>Stage</dt><dd>{stageIndex+1} / {WEAPON_SKILL_TIERS.length}</dd></div>
            <div><dt>Points</dt><dd>{spent} / {cap}</dd></div>
          </dl>
          <h3><Sparkles size={17}/> Passive Gain (Path)</h3>
          <p>+{unlockedStageCount}% charged-strike damage from {unlockedStageCount} unlocked weapon stages.</p>
          <div className="axe-hp-info-progress">
            <span style={{width:Math.min(100,100*spent/cap)+'%'}}/>
          </div>
          <h3><ArrowUp size={17}/> Next Level</h3>
          {effectKeys.length>0&&activeSkill&&<dl>
            {effectKeys.slice(0,2).map(key=><div key={key}>
              <dt>{prettyKey(key)}</dt>
              <dd>{formatValue(activeSkill,key,level?.level||1)} → {formatValue(activeSkill,key,Math.min(activeSkill.max_level,(level?.level||1)+1))}</dd>
            </div>)}
          </dl>}
          <p className="axe-hp-xp-copy">{node.kind==='skill'&&level?.nextLevelXp!=null
            ? Math.max(0,Math.ceil(level.nextLevelXp-level.xp)).toLocaleString()+' mastery XP to next level'
            : node.kind==='skill'&&level?'Mastery maxed':'Mastery XP is earned through confirmed combat use.'}</p>
          <div className="axe-hp-info-actions" aria-label="Skill actions">
            <button type="button" className="axe-hp-activate-bar"
              onClick={()=>onActivateWeapon?.(category)}
              title="Switch to this weapon's saved skill bar">
              {activeMode?.id===category?'Active ':'Activate '}{WEAPON_LABELS[category]} Bar
            </button>
            <div className="axe-hp-upgrade-controls">
              <small>{points.available} skill points available</small>
              <button type="button" disabled={!canUpgrade} onClick={handleUpgrade}
                title={canUpgrade?'Spend one earned weapon skill point':stageAvailable?'No points available or stage complete':'Previous stage must be completed'}>
                <ArrowUp size={17}/> Upgrade
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  </div>;
}
