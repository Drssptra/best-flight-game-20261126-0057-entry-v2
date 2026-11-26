// Flight model: an arcade bush-plane. Bank turns the heading, pitch trades
// speed for altitude, throttle feeds the engine, and below stall speed the
// wing gives up and the nose drops. All in metres, seconds and radians.
import { PLANE, WORLD } from './config.js';
import { groundHeight } from './terrain.js';

export function createPlane() {
  return {
    x: 0, y: 20, z: 0,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0,
    fuel: PLANE.fuelCapacity,
    flaps: false, brake: false,
    verticalSpeed: 0, stalled: false, inStorm: false,
    massFactor: 1, stallSpeed: WORLD.stallSpeed,
    windX: 0, windZ: 0,
  };
}

/** Park the plane on a runway threshold, facing down the strip, engine idle. */
export function parkOnRunway(plane, runway) {
  plane.x = runway.x - Math.sin(runway.heading) * (runway.length / 2 - 60);
  plane.z = runway.z - Math.cos(runway.heading) * (runway.length / 2 - 60);
  plane.y = runway.elev + 2;
  plane.heading = runway.heading;
  plane.pitch = 0;
  plane.roll = 0;
  plane.speed = 0;
  plane.throttle = 0;
  plane.fuel = PLANE.fuelCapacity;
  plane.verticalSpeed = 0;
  plane.stalled = false;
}

/**
 * One physics step. `env` carries the world around the plane for this
 * step: { shake, windX, windZ, massFactor, stallSpeed } — turbulence,
 * the wind drift and the cargo load (see weather.js / cargo.js).
 * Returns an event string: 'stall' when the wing quits,
 * 'outoffuel' when the tank runs dry, '' otherwise.
 */
export function stepFlight(plane, cmd, dt, env) {
  const shake = env ? env.shake || 0 : 0;
  const windX = env ? env.windX || 0 : 0;
  const windZ = env ? env.windZ || 0 : 0;
  const mass = env && env.massFactor ? env.massFactor : 1;
  const stallSpeed = env && env.stallSpeed ? env.stallSpeed : WORLD.stallSpeed;
  plane.massFactor = mass;
  plane.stallSpeed = stallSpeed;
  plane.windX = windX;
  plane.windZ = windZ;
  const targetRoll = cmd.bank * PLANE.maxBank;
  plane.roll += Math.max(-PLANE.rollRate * dt, Math.min(PLANE.rollRate * dt, targetRoll - plane.roll));
  const targetPitch = cmd.pitch * PLANE.maxPitch * (cmd.flaps ? 0.7 : 1);
  plane.pitch += Math.max(-PLANE.pitchRate * dt, Math.min(PLANE.pitchRate * dt, targetPitch - plane.pitch));

  // Throttle lever.
  plane.throttle = Math.max(0, Math.min(1, plane.throttle + cmd.throttleDelta * PLANE.throttleRate * dt));
  plane.flaps = cmd.flaps;
  plane.brake = cmd.brake;

  // Storm shake: a random shove on roll and pitch while inside a cell.
  if (shake > 0) {
    plane.roll += (Math.random() - 0.5) * shake * dt * 2;
    plane.pitch += (Math.random() - 0.5) * shake * dt;
  }

  // Speed: thrust minus drag, minus the climb penalty, plus the dive bonus.
  // A loaded plane pays more to climb and burns more fuel, and stalls
  // faster — but thrust itself is unchanged, so a heavy load does not cap
  // cruise speed (dividing thrust by mass pinned the autopilot at full
  // throttle just to hold 52 m/s and drained the tank on Storm Run).
  const mEff = 1 + (Math.sqrt(mass) - 1) * 0.5;
  const drag = 0.011 * plane.speed * plane.speed + (plane.brake ? 26 : 0) + (plane.flaps ? 9 : 0);
  const thrust = plane.throttle * 34 * (plane.fuel > 0 ? 1 : 0);
  const climbCost = WORLD.gravity * Math.sin(plane.pitch) * 0.62 * mEff;
  plane.speed += (thrust - drag - climbCost) * dt;
  plane.speed = Math.max(0, Math.min(WORLD.maxSpeed + 12, plane.speed));

  // Stall: too slow and the wing stops lifting — the nose drops. A heavy
  // load raises the stall speed, so the margin is thinner on Storm Run.
  // Thrust still accelerates the plane, so a stall is recoverable: push the
  // nose down, add power, and the wing flies again. (An earlier build bled
  // speed here too, which pinned the plane at 8 m/s forever.)
  const wasStalled = plane.stalled;
  plane.stalled = plane.speed < stallSpeed && plane.y > groundHeight(plane.x, plane.z) + 6;
  if (plane.stalled) {
    plane.pitch = Math.max(plane.pitch - 0.9 * dt, -0.45);
  }

  // Move: forward along heading, up along pitch — plus the wind drift,
  // which pushes the whole airframe sideways whatever the nose is doing.
  const cp = Math.cos(plane.pitch);
  const vx = Math.sin(plane.heading) * cp * plane.speed + windX;
  const vz = Math.cos(plane.heading) * cp * plane.speed + windZ;
  const vy = Math.sin(plane.pitch) * plane.speed;
  plane.x += vx * dt;
  plane.z += vz * dt;
  plane.y += vy * dt;
  plane.verticalSpeed = vy;

  // Banked turn: heading rate grows with bank and shrinks with speed.
  const turnRate = (WORLD.gravity * Math.tan(plane.roll)) / Math.max(24, plane.speed);
  plane.heading += turnRate * dt;

  // Fuel burns with the throttle; a heavy load burns more. Empty tank
  // means gliding only.
  if (plane.speed > 2 || plane.throttle > 0) {
    plane.fuel = Math.max(0, plane.fuel - (PLANE.fuelBurnIdle + plane.throttle * PLANE.fuelBurnFull) * mEff * dt);
  }

  if (plane.stalled && !wasStalled) return 'stall';
  if (plane.fuel <= 0 && plane.throttle > 0) return 'outoffuel';
  return '';
}

/** Metres per second to knots, metres to feet — the HUD's units. */
export function toKnots(ms) { return Math.round(ms * 1.94384); }
export function toFeet(m) { return Math.round(m * 3.28084); }
