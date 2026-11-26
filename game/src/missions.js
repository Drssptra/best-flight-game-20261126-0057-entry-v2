// Missions: one route at a time — thread its rings in order, grab the
// mailbags, then land on its runway. Holds score, lives, the clock, the
// cargo and the respawn point. Scoring rules live in scoring.js, cargo
// rules in cargo.js; this module only wires them into the step.
import { MISSIONS, RUNWAYS, PLANE, WORLD } from './config.js';
import { SCORE, landingAward } from './scoring.js';
import { createCargo, stepCargo, loadedStallSpeed, scatterCargo } from './cargo.js';
import { parkOnRunway } from './flight.js';
import { onRunway } from './terrain.js';

export function createMissionState(missionIndex) {
  const mission = MISSIONS[missionIndex];
  return {
    mission,
    missionIndex,
    ringIndex: 0,
    ringsCollected: 0,
    score: 0,
    lives: PLANE.lives,
    crashes: 0,
    time: 0,
    bestScore: 0,
    message: '',
    messageUntil: 0,
    lastSafe: null, // respawn point: last ring flown through
    cargo: createCargo(mission),
    landing: null, // landingAward breakdown, set on touchdown
  };
}

/** Reset the plane to the mission start and clear the run. */
export function startMission(state, plane) {
  const runway = RUNWAYS[state.mission.runway];
  parkOnRunway(plane, runway);
  state.ringIndex = 0;
  state.ringsCollected = 0;
  state.score = 0;
  state.lives = PLANE.lives;
  state.crashes = 0;
  state.time = 0;
  state.cargo = createCargo(state.mission);
  state.landing = null;
  state.lastSafe = { x: plane.x, y: plane.y, z: plane.z, heading: plane.heading };
  state.message = state.mission.brief;
  state.messageUntil = state.time + 6;
}

export function nextRing(state) {
  return state.mission.rings[state.ringIndex] || null;
}

export function ringsRemaining(state) {
  return state.mission.rings.length - state.ringIndex;
}

/** Distance from the plane to the next ring, metres. */
export function distanceToNextRing(state, plane) {
  const ring = nextRing(state);
  if (!ring) return 0;
  const dx = ring.x - plane.x;
  const dy = ring.y - plane.y;
  const dz = ring.z - plane.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Stall speed for this run's load — the flight model reads it each step. */
export function missionStallSpeed(state) {
  return loadedStallSpeed(WORLD.stallSpeed, state.cargo);
}

/**
 * Ring, mailbag and landing checks for one step. Ring/mailbag awards go
 * onto `events` (the world turns them into sounds); landing returns
 * 'landed' and banks the landing award on the state.
 */
export function stepMission(state, plane, dt, events) {
  state.time += dt;
  const ring = nextRing(state);
  if (ring) {
    const dx = ring.x - plane.x;
    const dy = ring.y - plane.y;
    const dz = ring.z - plane.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < ring.r * 0.95) {
      state.ringIndex += 1;
      state.ringsCollected += 1;
      state.score += SCORE.ring;
      state.lastSafe = { x: ring.x, y: ring.y, z: ring.z, heading: plane.heading };
      state.message = `RING ${state.ringsCollected}/${state.mission.rings.length}  +${SCORE.ring}`;
      state.messageUntil = state.time + 2.5;
      events.push('ring');
    }
  }
  // Mailbags pay at pickup, the moment they are stowed.
  const bagsBefore = state.cargo.collected;
  stepCargo(state.cargo, plane, events);
  if (state.cargo.collected > bagsBefore) {
    state.score += SCORE.mailbag * (state.cargo.collected - bagsBefore);
    state.message = `MAILBAG +${SCORE.mailbag}  ·  ${state.cargo.collected}/${state.cargo.bags.length} stowed`;
    state.messageUntil = state.time + 2.5;
  }
  // Landing: all rings done, wheels on the strip, gentle descent, slow.
  if (state.ringIndex >= state.mission.rings.length) {
    const runway = RUNWAYS[state.mission.runway];
    const ground = runway.elev;
    if (onRunway(plane.x, plane.z, runway) && plane.y <= ground + 4 && plane.verticalSpeed > -6 && plane.speed < 42) {
      const award = landingAward(state.mission.parSeconds, state.time, plane.fuel, state.crashes);
      state.landing = award;
      state.score += award.total;
      state.message = `LANDED! +${award.landing}  TIME +${award.time}  FUEL +${award.fuel}` +
        (award.clean > 0 ? `  CLEAN +${award.clean}` : '');
      state.messageUntil = state.time + 6;
      return 'landed';
    }
  }
  return '';
}

/** After a crash: lose a life, lose the un-delivered mailbags, respawn. */
export function respawnAfterCrash(state, plane) {
  state.lives -= 1;
  state.crashes += 1;
  state.score = Math.max(0, state.score - SCORE.crashPenalty);
  scatterCargo(state.cargo);
  const safe = state.lastSafe;
  plane.x = safe.x;
  plane.y = safe.y + 30;
  plane.z = safe.z;
  plane.heading = safe.heading;
  plane.pitch = 0;
  plane.roll = 0;
  plane.speed = 42;
  plane.throttle = 0.6;
  plane.fuel = Math.max(plane.fuel, 45);
  plane.stalled = false;
  state.message = state.lives > 0 ? `CRASH! -${SCORE.crashPenalty} · ${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left · mail scattered` : 'CRASH!';
  state.messageUntil = state.time + 3;
}
