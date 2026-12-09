// Fallen Sky PvE leveling curve. Integer XP, no exponential late-game runaway.
// At cap, callers expose Infinity (client) or null (server).
export function xpRequirement(level) {
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError('Invalid character level');
  const n = level - 1;
  return 100 + 10 * n + Math.floor(n * n / 2);
}
