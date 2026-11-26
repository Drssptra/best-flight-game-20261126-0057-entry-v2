// Terrain: the archipelago itself. Height is a sum of gaussian island hills
// plus a little rolling noise, with flat aprons pressed in where the runways
// sit. Clouds are fixed, seeded puffs the renderer draws as billboards.
import { ISLANDS, RUNWAYS } from './config.js';
import { hashNoise, mulberry32 } from './random.js';

function smoothstep(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/** Ground height (metres above sea level) at world x, z. */
export function groundHeight(x, z) {
  let h = 0;
  for (const isle of ISLANDS) {
    const dx = x - isle.x;
    const dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 < 4) h += isle.peak * Math.exp(-2 * d2);
  }
  if (h > 12) h += hashNoise(x, z) * 7 * Math.min(1, h / 90);
  // Press each runway flat, with a long graded apron along the strip so the
  // approach corridor descends gently to the threshold instead of a cliff.
  for (const key of Object.keys(RUNWAYS)) {
    const rw = RUNWAYS[key];
    const along = (x - rw.x) * Math.sin(rw.heading) + (z - rw.z) * Math.cos(rw.heading);
    const across = (x - rw.x) * Math.cos(rw.heading) - (z - rw.z) * Math.sin(rw.heading);
    const inAlong = 1 - smoothstep(rw.length / 2, rw.length / 2 + 300, Math.abs(along));
    const inAcross = 1 - smoothstep(rw.width / 2, rw.width / 2 + 90, Math.abs(across));
    const f = inAlong * inAcross;
    if (f > 0) h = h * (1 - f) + rw.elev * f;
  }
  return Math.max(0, h);
}

/** True when (x, z) is over the runway strip itself (not just the apron). */
export function onRunway(x, z, runway) {
  const along = (x - runway.x) * Math.sin(runway.heading) + (z - runway.z) * Math.cos(runway.heading);
  const across = (x - runway.x) * Math.cos(runway.heading) - (z - runway.z) * Math.sin(runway.heading);
  return Math.abs(along) <= runway.length / 2 && Math.abs(across) <= runway.width / 2;
}

/** Along-strip distance from the threshold (negative = before the runway). */
export function runwayAlong(x, z, runway) {
  return (x - runway.x) * Math.sin(runway.heading) + (z - runway.z) * Math.cos(runway.heading);
}

/** Ground colour at a height as [r, g, b]: sand, grass, forest, rock, snow. */
export function groundColor(h) {
  if (h < 4) return [217, 196, 143]; // beach sand
  if (h < 55) return shade([93, 155, 74], h / 55); // lowland green
  if (h < 150) return shade([74, 125, 61], (h - 55) / 95); // forest
  if (h < 230) return shade([107, 111, 102], (h - 150) / 80); // rock
  return shade([232, 238, 242], (h - 230) / 120); // snow caps
}

function shade(rgb, t) {
  const f = 1 - 0.22 * t;
  return [Math.round(rgb[0] * f), Math.round(rgb[1] * f), Math.round(rgb[2] * f)];
}

/** Fixed cloud puffs, seeded so every run paints the same sky. */
export function makeClouds(seed) {
  const rnd = mulberry32(seed);
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    const angle = rnd() * Math.PI * 2;
    const dist = 700 + rnd() * 3600;
    clouds.push({
      x: Math.sin(angle) * dist,
      z: Math.cos(angle) * dist,
      y: 190 + rnd() * 170,
      s: 90 + rnd() * 190,
      a: 0.5 + rnd() * 0.4,
    });
  }
  return clouds;
}
