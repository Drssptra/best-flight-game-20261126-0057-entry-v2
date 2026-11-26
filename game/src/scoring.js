// Scoring: every point in the game, in one place. Previously these
// numbers lived inside config.js and were applied inline in missions.js;
// now the mission code asks this module for each award so the rules read
// as rules, not as arithmetic buried in the step function.
export const SCORE = {
  ring: 100,
  mailbag: 75,
  landing: 500,
  cleanRun: 150, // no-crash bonus, paid on landing
  fuelBonusPerUnit: 5,
  timeBonusPerSecond: 4,
  crashPenalty: 150,
};

/** Time bonus: seconds beaten under par, at the per-second rate. */
export function timeBonus(parSeconds, time) {
  return Math.max(0, Math.round((parSeconds - time) * SCORE.timeBonusPerSecond));
}

/** Fuel bonus: what is left in the tank at touchdown. */
export function fuelBonus(fuel) {
  return Math.round(fuel * SCORE.fuelBonusPerUnit);
}

/**
 * Landing award breakdown, so the HUD can itemise it. `crashes` is how
 * many times the plane went down on this run. Mailbags already paid at
 * pickup, so they are not paid again here.
 */
export function landingAward(parSeconds, time, fuel, crashes) {
  const timeB = timeBonus(parSeconds, time);
  const fuelB = fuelBonus(fuel);
  const cleanB = crashes === 0 ? SCORE.cleanRun : 0;
  return {
    landing: SCORE.landing,
    time: timeB,
    fuel: fuelB,
    clean: cleanB,
    total: SCORE.landing + timeB + fuelB + cleanB,
  };
}
