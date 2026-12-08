import { useEffect, useState } from 'react';
import { subscribeCharacterChange } from '../../characterStorage';
import { isAXETestWeaponTunerEnabled } from '../equipment/AXETestWeaponTuner.mjs';
import { CONFIG, WEAPON_GROWTH, creditCharge, spendCharge, forgeEnergyAttemptCost, weaponGrowthQuote } from '../../../../../base44/shared/axeEnchantmentEnergy.mjs';
import { upgradeCost, rollUpgrade } from '../../../../../base44/shared/itemUpgradeLedger.ts';
import { getAXEReinforcementCap, AXE_OVER_ENCHANT_CONFIG } from '../../../../../base44/shared/axeItemEnhancement.ts';
import { AXE_REFINE_CONFIG } from '../../../../../base44/shared/axeItemAdvancement.ts';

const empty = () => ({ balance: 0, records: {}, notice: '' });
const btn = { padding: '6px 9px', border: '1px solid #b99b68', borderRadius: 5, background: '#253849', color: '#fff0d7' };
const meter = { width: '100%', accentColor: '#d0a85b' };

// Entirely isolated rehearsal. No real inventory, combat, store, network or save writes.
export default function AXEEnchantmentEnergyPreview({ item, percent = 0, overLevel = 0, refineLevel = 0, heroLevel = 1 }) {
  const [demo, setDemo] = useState(empty);
  const [operation, setOperation] = useState('reinforcement');
  const [protectedAttempt, setProtected] = useState(false);
  useEffect(() => subscribeCharacterChange(() => { setDemo(empty()); setOperation('reinforcement'); setProtected(false); }), []);
  if (!isAXETestWeaponTunerEnabled()) return null;
  const id = item?.instanceId;
  const sourceLevel = Math.max(1, Math.floor(Number(item?.itemLevel ?? item?.level) || 1));
  const initial = { reinforcement: { percent: Number(percent) || 0 }, over_enchant: { level: Number(overLevel) || 0 }, refine: { level: Number(refineLevel) || 0 }, sourceLevel, itemLevel: sourceLevel, xp: 0, destroyed: false };
  const record = demo.records[id] || initial;
  const cap = getAXEReinforcementCap(item);
  const current = operation === 'reinforcement' ? record.reinforcement.percent : record[operation].level;
  const ceiling = operation === 'reinforcement' ? cap : operation === 'over_enchant' ? AXE_OVER_ENCHANT_CONFIG.maxLevel : AXE_REFINE_CONFIG.maxLevel;
  const cost = id ? forgeEnergyAttemptCost(operation, upgradeCost(operation, record[operation], { protectedAttempt, item })) : null;
  const gated = operation === 'over_enchant' && record.reinforcement.percent < cap;
  const weapon = item && (item.category === 'weapon' || item.slot === 'weapon');
  const growth = weapon ? weaponGrowthQuote({ sourceLevel: record.sourceLevel, itemLevel: record.itemLevel, heroLevel: Math.max(1, Math.floor(Number(heroLevel) || 1)), xp: record.xp }) : null;
  const add = (amount, name, scrap = false) => setDemo(old => {
    const result = creditCharge(old.balance, amount, { requireFull: scrap });
    return { ...old, balance: result.balance, notice: result.ok ? name + ': +' + result.credited + ' simulated energy.' : 'Not enough room in the gauge. No sample scrap consumed.' };
  });
  const attempt = () => setDemo(old => {
    const currentRecord = old.records[id] || initial;
    if (!id || currentRecord.destroyed || (operation === 'over_enchant' && currentRecord.reinforcement.percent < cap)) return old;
    const price = forgeEnergyAttemptCost(operation, upgradeCost(operation, currentRecord[operation], { protectedAttempt, item }));
    const paid = spendCharge(old.balance, price);
    if (!paid.ok) return { ...old, notice: 'Insufficient simulated energy.' };
    const result = rollUpgrade(operation, currentRecord[operation], { roll: Math.random(), protectedAttempt, item });
    if (result.reason) return { ...old, notice: result.reason };
    return { balance: paid.balance, records: { ...old.records, [id]: { ...currentRecord, [operation]: result.after, destroyed: !!result.destroyed } }, notice: 'Simulated ' + result.outcome + ' · spent ' + price + ' energy. No real item changed.' };
  });
  const train = (amount) => setDemo(old => {
    if (!weapon) return old;
    const rec = old.records[id] || initial;
    if (rec.destroyed) return old;
    return { ...old, records: { ...old.records, [id]: { ...rec, xp: rec.xp + amount } } };
  });
  const grow = () => setDemo(old => {
    const rec = old.records[id] || initial;
    const quote = weaponGrowthQuote({ sourceLevel: rec.sourceLevel, itemLevel: rec.itemLevel, heroLevel: Math.max(1, Math.floor(Number(heroLevel) || 1)), xp: rec.xp });
    if (!weapon || rec.destroyed || !quote.ok) return old;
    return { ...old, records: { ...old.records, [id]: { ...rec, xp: rec.xp - quote.requiredXP, itemLevel: quote.nextLevel } }, notice: 'Simulated weapon level ' + quote.nextLevel + '. Actual item unchanged.' };
  });
  return <details data-testid="enchantment-energy-preview" style={{ color: '#fff0d7', background: '#172738', border: '1px solid #b99b68', borderRadius: 8, padding: 10, margin: '8px 0', minWidth: 0, fontSize: 13, lineHeight: 1.45 }}>
    <summary style={{ fontWeight: 700 }}>Enchantment Energy · Test simulation</summary>
    <p>TEST ONLY. Sample actions, rolls and item levels are temporary. Nothing is saved, spent, destroyed or awarded in your real inventory.</p>
    <label>Shared energy: <b>{demo.balance} / {CONFIG.capacity}</b><progress style={meter} value={demo.balance} max={CONFIG.capacity}/></label>
    <p>How to fill: defeat enemies, gather resources or scrap unwanted gear/materials.</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
      {Object.entries(CONFIG.kill).map(([kind, n]) => <button type="button" style={btn} key={kind} onClick={() => add(n, kind + ' kill')}>{kind} +{n}</button>)}
      <button type="button" style={btn} onClick={() => add(CONFIG.gather, 'Gather')}>Gather +{CONFIG.gather}</button>
      <button type="button" style={btn} onClick={() => add(CONFIG.material, 'Sample material', true)}>Scrap material +{CONFIG.material}</button>
      <button type="button" style={btn} onClick={() => add(CONFIG.salvage.rare, 'Sample rare equipment', true)}>Scrap sample rare +{CONFIG.salvage.rare}</button>
    </div>
    <p>{item?.name || 'Select owned equipment to rehearse an upgrade.'}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
      {['reinforcement', 'refine', 'over_enchant'].map(op => <button type="button" key={op} style={{ ...btn, borderWidth: op === operation ? 2 : 1 }} aria-pressed={operation === op} onClick={() => setOperation(op)}>{op === 'reinforcement' ? 'Enchant %' : op === 'refine' ? 'Refine' : 'Over-Enchant'}</button>)}
    </div>
    <label><input type="checkbox" checked={protectedAttempt} onChange={e => setProtected(e.target.checked)}/> Protected attempt</label>
    {id && <><p>Current: {current} / {ceiling} · Cost: {cost ?? 'Unavailable'} energy · Remaining if attempted: {cost !== null && cost <= demo.balance ? demo.balance - cost : '—'}</p>
      <p>{gated ? 'Reach this item’s Enchant % cap to unlock Over-Enchant.' : operation === 'refine' ? 'Refine may destroy the simulated item at high levels without protection.' : 'Existing success and failure rules apply to this simulation.'}</p>
      <button type="button" style={btn} disabled={record.destroyed || gated || current >= ceiling || cost === null || demo.balance < cost} onClick={attempt}>Simulate attempt</button></>}
    {growth && <section style={{ marginTop: 10 }}><strong>Weapon growth · simulated</strong>
      <p>Train this individual weapon by using it. Proposed limit: source level +{WEAPON_GROWTH.bonusLevelCap}, never above character level or supported ceiling.</p>
      <p>Level {record.itemLevel} / {growth.cap} · XP {record.xp} / {growth.requiredXP}</p>
      <progress style={meter} value={Math.min(record.xp, growth.requiredXP)} max={growth.requiredXP}/>
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
        <button type="button" style={btn} onClick={() => train(WEAPON_GROWTH.hitXP)} disabled={record.destroyed}>Sample hit +{WEAPON_GROWTH.hitXP} XP</button>
        <button type="button" style={btn} onClick={() => train(WEAPON_GROWTH.killXP)} disabled={record.destroyed}>Sample kill +{WEAPON_GROWTH.killXP} XP</button>
        <button type="button" style={btn} onClick={grow} disabled={record.destroyed || !growth.ok}>Raise weapon level</button>
      </div>
      {!growth.ok && <p>{growth.reason?.replaceAll('_', ' ')}</p>}
    </section>}
    <p role="status">{demo.notice}</p><button type="button" style={btn} onClick={() => setDemo(empty())}>Reset simulation</button>
  </details>;
}
