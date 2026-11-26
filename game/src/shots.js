// Screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot that aims at the next ring (or the runway), so every
// frame is what a short game really looks like — and the same seed always
// gives the same frame.
import { STEP, RUNWAYS } from './config.js';
import { stepGame, selectMission, restartMission } from './world.js';
import { nextRing } from './missions.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 34;
const LAND_SECONDS = 240;
const SAMPLE = STEP;

/** Heading difference wrapped to [-pi, pi]. */
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Autopilot: point the nose at the target (next ring, or the runway when the
 * rings are done), manage throttle for a target speed, and flare over the
 * strip. Climbs out to a safe altitude before turning hard, so it never
 * flies into the hill behind the runway. On final it steers to a point on
 * the extended centreline ahead of the plane and follows a glide slope
 * down it, instead of diving at the strip from wherever it happens to be.
 */
export function autopilot(game, target, landing, runway) {
  const { plane } = game;
  let tx = target.x;
  let ty = target.y;
  let tz = target.z;
  let targetSpeed = landing ? 36 : 52;
  // On final, steer to a point on the extended centreline ahead of the
  // plane and follow a glide slope down it, instead of diving at the strip
  // from wherever the plane happens to be.
  let along = -Infinity;
  if (landing && runway) {
    const sx = Math.sin(runway.heading);
    const sz = Math.cos(runway.heading);
    along = (plane.x - runway.x) * sx + (plane.z - runway.z) * sz;
    // Look ahead along the centreline — close on final so the plane tracks
    // the slope tightly, never past the far end of the strip.
    const lookAhead = along > -400 ? 150 : 250;
    const alongT = Math.min(along + lookAhead, 280);
    tx = runway.x + sx * alongT;
    tz = runway.z + sz * alongT;
    // Glide slope: 0.5 up from the threshold, holding altitude while far
    // out. Over the strip itself, aim below the far end so the descent
    // steepens enough to actually touch down before the strip runs out.
    ty = alongT > -280 ? runway.elev - 30 : runway.elev + 10 + 0.5 * (-(alongT + 280));
    if (along > -350) targetSpeed = 30;
    if (along > -120) targetSpeed = 26;
  }
  const dx = tx - plane.x;
  const dy = ty - plane.y;
  const dz = tz - plane.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const wantHeading = Math.atan2(dx, dz);
  const headingErr = angleDiff(wantHeading, plane.heading);
  // Gentle banks until safely above the terrain.
  const bankLimit = plane.y < 130 ? 0.55 : 1;
  const bank = Math.max(-bankLimit, Math.min(bankLimit, headingErr * 1.6));
  const wantPitch = Math.max(-0.4, Math.min(0.4, Math.atan2(dy, Math.hypot(dx, dz)) * 1.2));
  let pitch = Math.max(-1, Math.min(1, (wantPitch - plane.pitch) * 2.2));
  // Climb out: hold the nose up until above 140 m.
  if (!landing && plane.y < 140 && plane.speed > 24) pitch = Math.max(pitch, 0.55);
  // Full power if the speed ever gets low — never near the stall on final.
  const speedErr = targetSpeed - plane.speed;
  let throttleDelta = 0;
  if (speedErr > 1) throttleDelta = 1;
  else if (speedErr < -1) throttleDelta = -1;
  // Stall protection: slow means nose up and full throttle, whatever the plan.
  if (plane.speed < 26) {
    pitch = Math.max(pitch, 0.15);
    throttleDelta = 1;
  }
  // Flare: only in the last few metres over the strip, keep the descent
  // gentle enough to count as a landing (vertical speed above -6 m/s).
  // Engaging it any higher only strands the plane above the runway.
  if (landing && along > -120 && plane.y < runway.elev + 6) pitch = Math.max(pitch, -0.3);
  return { bank, pitch, throttleDelta, brake: false, flaps: landing && along > -200 };
}

/** Set `game` to the named scene and return the screen to draw over it. */
export function stageShot(name, game) {
  selectMission(game, 0);
  game.screen = 'play';
  if (name !== 'play' && name !== 'end') {
    // Title scene: parked on the Coral Bay strip, engine idling.
    game.screen = 'title';
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) stepGame(game, { bank: 0, pitch: 0, throttleDelta: 0, brake: false, flaps: false }, []);
    return { screen: 'title' };
  }
  const limit = name === 'end' ? LAND_SECONDS : PLAY_SECONDS;
  const attempts = name === 'end' ? 2 : 1;
  const events = [];
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      restartMission(game);
      game.screen = 'play';
    }
    for (let i = 0; i < limit / SAMPLE; i += 1) {
      const ring = nextRing(game.mission);
      const runway = RUNWAYS[game.mission.mission.runway];
      const landing = !ring;
      const target = ring || { x: runway.x, y: runway.elev + 8, z: runway.z };
      const cmd = autopilot(game, target, landing, runway);
      stepGame(game, cmd, events);
      if (game.screen === 'landed') break;
      if (game.screen === 'crashed') {
        // The autopilot got caught out: climb back in and keep flying.
        game.screen = 'play';
      }
      if (game.screen === 'gameover') break;
    }
    if (game.screen === 'landed') break;
  }
  return { screen: game.screen === 'landed' ? 'landed' : game.screen };
}
