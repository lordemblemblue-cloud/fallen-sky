import { useEffect, useState } from 'react';
import { getEarnedEnergy, subscribeEarnedEnergy } from './AXEEarnedEnergyStore';
import { forgeEnergyAttemptCost, CONFIG } from '../../../../../base44/shared/axeEnchantmentEnergy.mjs';

export default function AXEEarnedEnergyGauge({ operation, materialCost }) {
  const [wallet,setWallet] = useState(getEarnedEnergy);
  useEffect(() => subscribeEarnedEnergy(setWallet), []);
  if (!wallet.available) return null;
  const cost = forgeEnergyAttemptCost(operation, materialCost);
  return <section aria-label="Earned Enchantment Energy" style={{background:'#142333',color:'#f6e8ce',padding:12,border:'1px solid #b99b68',borderRadius:8,margin:'8px 0',minWidth:0}}>
    <strong>Enchantment Energy · Earned in gameplay</strong>
    <div style={{display:'flex',justifyContent:'space-between',gap:8,marginTop:6}}><span>Shared balance</span><b>{wallet.balance} / {wallet.capacity}</b></div>
    <progress aria-label="Shared energy balance" max={wallet.capacity} value={wallet.balance} style={{width:'100%',accentColor:'#d0a85b'}}/>
    <p style={{fontSize:12}}>Defeat eligible enemies (+{CONFIG.kill.normal} normal, +{CONFIG.kill.elite} elite, +{CONFIG.kill.boss} boss) or finish gathering a material node (+{CONFIG.gather}). The balance is shared by all gear and saved on this device for this preview character.</p>
    {cost !== null && <p>Proposed attempt cost: <b>{cost}</b> energy {wallet.balance >= cost ? '· affordable' : '· need '+(cost-wallet.balance)+' more'}</p>}
    <p style={{fontSize:12}}>Preview earning only. Real scrapping and energy spending are not yet enabled; existing material upgrades remain unchanged. The sample simulation below is separate.</p>
    {wallet.storageError && <p role="alert">The saved energy wallet could not be read. No energy will be credited until it is repaired.</p>}
    {!globalThis.navigator?.locks && <p role="alert">This browser lacks safe cross-tab locking. Earning is disabled.</p>}
  </section>;
}
