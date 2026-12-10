// Server-side policy foundation. These helpers require a principal obtained from
// verified authentication and grants loaded by a trusted server repository.
// NEVER populate either argument using a browser request or character name.
export const ADMIN_ROLES=Object.freeze({
 owner:Object.freeze(['players.read','players.kick','players.ban','players.unban','players.mute','players.teleport','rewards.configure','rewards.grant','preview.use','events.manage','audit.read','admins.manage']),
 admin:Object.freeze(['players.read','players.kick','players.ban','players.unban','players.mute','players.teleport','rewards.configure','rewards.grant','preview.use','events.manage','audit.read']),
 moderator:Object.freeze(['players.read','players.kick','players.mute','players.ban','players.unban','audit.read'])
});
const idValid=id=>typeof id==='string'&&id.length>0&&id.length<=256;
export function adminRole(verifiedAccountId,configuredOwnerId,storedGrants=[]){
 if(!idValid(verifiedAccountId))return null;
 if(idValid(configuredOwnerId)&&verifiedAccountId===configuredOwnerId)return 'owner';
 if(!Array.isArray(storedGrants))return null;
 const grants=storedGrants.filter(g=>g?.accountId===verifiedAccountId&&g.revoked!==true&&['admin','moderator'].includes(g.role));
 // An ambiguous or duplicated grant fails closed until fixed by the owner.
 return grants.length===1?grants[0].role:null;
}
export function requireAdminPermission({verifiedAccountId,configuredOwnerId,storedGrants,permission}={}){
 const role=adminRole(verifiedAccountId,configuredOwnerId,storedGrants);
 if(!role||!ADMIN_ROLES[role].includes(permission))
  throw Object.assign(new Error('Forbidden'),{status:403,code:'FORBIDDEN'});
 return role;
}
export const DEFAULT_ADMIN_REWARD_POLICY=Object.freeze({xpMultiplier:1,killContribution:1});
// Proposed generous bounds keep malformed / infinite reward values out of
// future persistent reward writers. No client-side multiplier authority.
export function validateAdminRewardPolicy(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||
    Object.keys(value).length!==2||
    !Number.isFinite(value.xpMultiplier)||value.xpMultiplier<0||value.xpMultiplier>1000||
    !Number.isSafeInteger(value.killContribution)||value.killContribution<0||value.killContribution>1000000)
  throw Object.assign(new Error('Invalid reward policy'),{status:400,code:'INVALID_REWARD_POLICY'});
 return {xpMultiplier:value.xpMultiplier,killContribution:value.killContribution};
}
// Invoke only after the authoritative ledger has accepted a new eligible kill
// receipt. Persist actual kill count separately from contribution points.
export function applyAdminRewardPolicy(baseXp,policy,eligible){
 const p=validateAdminRewardPolicy(policy);
 if(!Number.isSafeInteger(baseXp)||baseXp<0)throw new RangeError('Invalid base XP');
 if(eligible!==true)return {xp:0,killContribution:0};
 const xp=Math.round(baseXp*p.xpMultiplier);
 if(!Number.isSafeInteger(xp))throw new RangeError('XP overflow');
 return {xp,killContribution:p.killContribution};
}
