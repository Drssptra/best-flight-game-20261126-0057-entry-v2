// Cargo: the load the plane carries and the mailbags to pick up en route.
// This is the weight-vs-fuel tradeoff: every mission loads a different
// amount of cargo, and a heavier plane climbs worse, stalls a touch
// faster and burns more fuel — but the mailbags floating along the route
// are worth points, and a clean delivery (no crash) pays a bonus. Crash
// and the un-delivered mailbags are lost with the load.
import { SCORE } from './scoring.js';

/** Fresh cargo state for a mission definition. */
export function createCargo(mission) {
  return {
    loadKg: mission.cargoKg || 0,
    bags: (mission.mailbags || []).map((b) => ({ ...b, collected: false })),
    collected: 0,
    lost: 0,
  };
}

/** Mass factor from the load: 1.0 empty, up to ~1.11 at a full 450 kg load. */
export function massFactor(cargo) {
  return 1 + cargo.loadKg / 4000;
}

/** Effective stall speed (m/s) for a loaded plane. */
export function loadedStallSpeed(baseStall, cargo) {
  return baseStall * Math.sqrt(massFactor(cargo));
}

/**
 * Mailbag pickup check for one step. Bags float along the route; fly
 * within the pickup radius and the bag is stowed (+points, via events).
 * Returns the number of bags collected this step (0 or 1, bags are spaced).
 */
export function stepCargo(cargo, plane, events) {
  let got = 0;
  for (const bag of cargo.bags) {
    if (bag.collected) continue;
    const dx = bag.x - plane.x;
    const dy = bag.y - plane.y;
    const dz = bag.z - plane.z;
    if (dx * dx + dy * dy + dz * dz < bag.r * bag.r) {
      bag.collected = true;
      cargo.collected += 1;
      got += 1;
      events.push('mailbag');
    }
  }
  return got;
}

/** Points banked from mailbags so far. */
export function mailbagScore(cargo) {
  return cargo.collected * SCORE.mailbag;
}

/** On a crash the load is scattered: uncollected bags on this route are gone. */
export function scatterCargo(cargo) {
  let lost = 0;
  for (const bag of cargo.bags) {
    if (!bag.collected) {
      bag.collected = true; // gone — no longer drawable or collectable
      lost += 1;
    }
  }
  cargo.lost += lost;
  return lost;
}
