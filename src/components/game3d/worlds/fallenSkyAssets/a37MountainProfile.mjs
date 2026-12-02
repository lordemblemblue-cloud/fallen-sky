const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smoothstep = (edge0, edge1, value) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function seededNoise(x, z, seed) {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return value - Math.floor(value);
}

/** Height offset described by A37, tapered to meet the surrounding ground cleanly. */
export function sampleA37MountainRelief(x, z, seed = 1037) {
  const halfWidth = 60;
  const halfDepth = 50;
  const edgeDistance = Math.min(halfWidth - Math.abs(x), halfDepth - Math.abs(z));
  const edgeBlend = smoothstep(0, 18, edgeDistance);
  if (edgeBlend <= 0) return 0;

  const firstPeak = Math.max(0, 24 - Math.hypot(x - 22, z + 5) * 0.58);
  const secondPeak = Math.max(0, 17 - Math.hypot(x + 26, z - 12) * 0.62);
  const surfaceVariation = (seededNoise(x, z, seed) - 0.5) * 2.2;
  return (firstPeak + secondPeak + surfaceVariation) * edgeBlend;
}

