// This controls only a local visual/combat preview overlay. It is NOT authorization
// for an admin action; production privileges must be checked by the game server.
export function allowsSpiritualPreviewMax({ hostname = '', enabled = '', serverEnv = '', dev = false, previewHost = '' } = {}) {
  const host = String(hostname).toLowerCase();
  const allowedPreviewHost = String(previewHost).toLowerCase().trim();
  // Base44's unpublished preview uses its reserved preview hostnames. The
  // editor may not inject custom VITE_* flags, which previously hid every
  // test control there. This is only an ephemeral client-side test overlay.
  // Never accept query strings, embedded frames, arbitrary subdomains or an
  // explicit production/disabled configuration.
  if (enabled === 'false' || (serverEnv && serverEnv !== 'test')) return false;
  const base44Preview = /^(?:preview--[a-z0-9][a-z0-9-]*|preview-sandbox--[a-f0-9]{24})\.base44\.app$/.test(host);
  if (base44Preview && !allowedPreviewHost) return true;
  if (enabled !== 'true' || serverEnv !== 'test') return false;
  if (dev && (host === 'localhost' || host === '127.0.0.1' || host === '[::1]')) return true;
  // A named preview deployment requires an exact hostname match. Never use
  // "contains preview" or "*.base44.app": those can include published apps.
  return Boolean(allowedPreviewHost) && host === allowedPreviewHost && host !== 'localhost';
}

export const SPIRITUAL_TEST_CAPS=Object.freeze({halo:200,wings:200,titles:15});
export function nextSpiritualTestLevel(system,current,action) {
  if(!Object.hasOwn(SPIRITUAL_TEST_CAPS,system))return null;
  const cap=SPIRITUAL_TEST_CAPS[system];
  if(action==='max')return 'max';
  if(action!=='step')return null;
  const level=Math.max(0,Math.min(cap,Math.floor(Number(current)||0)));
  const next=Math.min(cap,level+(system==='titles'?1:Math.round(cap*.25)));
  return next===cap?'max':next;
}
export function validSpiritualTestPreset(system,preset) {
  if(!Object.hasOwn(SPIRITUAL_TEST_CAPS,system))return false;
  return preset===null||preset==='max'||(Number.isInteger(preset)&&preset>=1&&preset<=SPIRITUAL_TEST_CAPS[system]);
}
