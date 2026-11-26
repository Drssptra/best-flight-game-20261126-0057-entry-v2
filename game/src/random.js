// Deterministic randomness: mulberry32, so a seed always builds the same sky.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Small deterministic 2D value noise from a hash — rolling hills on the islands. */
export function hashNoise(x, z) {
  const s = Math.sin(x * 0.021 + z * 0.017) * 43758.5453 + Math.sin(x * 0.005 - z * 0.011) * 12543.21;
  return (s - Math.floor(s)) * 2 - 1;
}
