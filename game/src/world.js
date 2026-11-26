// World: the game itself — state machine (title / play / paused / landed /
// crashed / gameover), one fixed step per frame, crash and landing checks,
// and the camera-ready snapshot the renderer reads. The wind, gusts and
// storm cells now live in weather.js and the cargo in cargo.js; this file
// only samples them each step and hands the result to the flight model.
import { STEP, MISSIONS, RUNWAYS } from './config.js';
import { createPlane, stepFlight, parkOnRunway } from './flight.js';
import { createMissionState, startMission, stepMission, respawnAfterCrash, missionStallSpeed } from './missions.js';
import { createWeather, sampleWind, stormShakeAt } from './weather.js';
import { massFactor } from './cargo.js';
import { groundHeight, onRunway, makeClouds } from './terrain.js';

export function createGame(seed) {
  const plane = createPlane();
  const mission = createMissionState(0);
  const game = {
    plane,
    mission,
    weather: createWeather(mission.mission),
    clouds: makeClouds(seed || 20261126),
    screen: 'title',
    bestScore: 0,
    time: 0,
    stormWarning: false,
    crashTimer: 0,
  };
  startMission(mission, plane);
  return game;
}

/** Switch to a mission (from the title screen) and park on its runway. */
export function selectMission(game, index) {
  const clamped = Math.max(0, Math.min(MISSIONS.length - 1, index));
  game.mission = createMissionState(clamped);
  game.mission.bestScore = game.bestScore;
  game.weather = createWeather(game.mission.mission);
  startMission(game.mission, game.plane);
}

/** One fixed step. `cmd` is the steering command, `events` collects sounds. */
export function stepGame(game, cmd, events) {
  game.time += STEP;
  const { plane, mission } = game;

  if (game.screen !== 'play') {
    // On the title screen the plane sits parked; idle the propeller.
    if (game.screen === 'title') {
      plane.throttle = Math.max(0, plane.throttle - STEP * 0.5);
    }
    return;
  }

  // Weather for this step: steady wind + gusts, storm shake if inside a
  // cell on the dusk route. The flight model gets them as one env object.
  const wind = sampleWind(game.weather, mission.time);
  const shake = stormShakeAt(game.weather, plane.x, plane.y, plane.z);
  game.stormWarning = game.weather.warning;
  const env = {
    shake,
    windX: wind.wx,
    windZ: wind.wz,
    massFactor: massFactor(mission.cargo),
    stallSpeed: missionStallSpeed(mission),
  };

  const flightEvent = stepFlight(plane, cmd, STEP, env);
  if (flightEvent === 'stall') events.push('stall');
  if (flightEvent === 'outoffuel') {
    mission.message = 'OUT OF FUEL — GLIDE!';
    mission.messageUntil = mission.time + 3;
  }

  const missionEvent = stepMission(mission, plane, STEP, events);
  if (missionEvent === 'landed') {
    game.screen = 'landed';
    game.bestScore = Math.max(game.bestScore, mission.score);
    mission.bestScore = game.bestScore;
    events.push('land');
    return;
  }

  // --- terrain and water contact
  const ground = groundHeight(plane.x, plane.z);
  const runway = RUNWAYS[mission.mission.runway];
  const overRunway = onRunway(plane.x, plane.z, runway);
  const groundAtPlane = overRunway ? runway.elev : ground;
  if (plane.y <= groundAtPlane + 1.2) {
    const gentle = plane.verticalSpeed > -7 && plane.speed < 46 && Math.abs(plane.roll) < 0.5;
    const aligned = Math.abs(angleDiff(plane.heading, runway.heading)) < 0.6;
    if (overRunway && gentle && aligned && mission.ringIndex >= mission.mission.rings.length) {
      // A good touchdown is handled by stepMission's landing check; if we are
      // here the descent was just a touch firm — settle on the strip.
      plane.y = groundAtPlane + 1.2;
      plane.speed = Math.max(0, plane.speed - 30 * STEP);
      if (plane.speed < 3) {
        plane.speed = 0;
      }
      return;
    }
    if (overRunway && gentle && aligned && plane.speed < 46) {
      // Landed early (rings left): rolling on the strip is fine, no crash.
      plane.y = groundAtPlane + 1.2;
      plane.speed = Math.max(0, plane.speed - 18 * STEP);
      return;
    }
    crash(game, events, ground <= 0.5 ? 'Ditched in the sea' : 'Flew into the ground');
    return;
  }
  if (plane.y > 880) {
    plane.y = 880;
    plane.pitch = Math.min(plane.pitch, 0);
  }
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function crash(game, events, why) {
  const { plane, mission } = game;
  respawnAfterCrash(mission, plane);
  mission.message = `${why}! ${mission.message}`;
  events.push('crash');
  if (mission.lives > 0) {
    game.screen = 'crashed';
    game.crashTimer = 0;
  } else {
    game.screen = 'gameover';
    game.bestScore = Math.max(game.bestScore, mission.score);
    mission.bestScore = game.bestScore;
  }
}

/** After a crash, climb back in at the last safe point and keep flying. */
export function resumeAfterCrash(game) {
  if (game.screen === 'crashed') {
    game.screen = 'play';
  }
}

/** Restart the current mission from its runway. */
export function restartMission(game) {
  startMission(game.mission, game.plane);
  game.weather = createWeather(game.mission.mission);
  game.screen = 'play';
}

/** Park the plane back on the runway and show the title screen. */
export function toTitle(game) {
  const runway = RUNWAYS[game.mission.mission.runway];
  parkOnRunway(game.plane, runway);
  game.screen = 'title';
}
