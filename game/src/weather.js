// Weather: the wind system, extracted out of the world loop. Every mission
// flies in its own steady wind plus slow deterministic gusts (a sine of
// mission time, so the same seed always flies the same air), and the dusk
// mission's storm cells live here too. Wind is a real force now: it drifts
// the plane sideways, so approaches need a crab angle into it — strongest
// on Storm Run, where the wind cuts across the home runway.
import { STORMS } from './config.js';

/** Fresh weather state for a mission definition. */
export function createWeather(mission) {
  const wind = mission.wind || { speed: 0, heading: 0, gust: 0 };
  return {
    baseSpeed: wind.speed,
    baseHeading: wind.heading,
    gustAmp: wind.gust || 0,
    storm: !!mission.storm,
    // Gust phase: each mission gusts on its own slow rhythm.
    gustPeriod: 9 + mission.id * 3,
    gustPhase: mission.id * 1.7,
    // Last sampled wind, kept for the HUD and the flight model.
    wx: 0, wz: 0, speed: 0, gustNow: 0,
    warning: false,
  };
}

/**
 * Sample the wind at mission time `t` (seconds). Returns { wx, wz } — the
 * drift in m/s along world x/z — and stores the speed/gust on the weather
 * object for the HUD. Gusts swell and fade on a sine, never a random jump,
 * so replays and screenshots stay deterministic.
 */
export function sampleWind(weather, t) {
  const swell = Math.sin((t / weather.gustPeriod) * Math.PI * 2 + weather.gustPhase);
  const speed = Math.max(0, weather.baseSpeed + swell * weather.gustAmp);
  weather.gustNow = speed - weather.baseSpeed;
  weather.speed = speed;
  weather.wx = Math.sin(weather.baseHeading) * speed;
  weather.wz = Math.cos(weather.baseHeading) * speed;
  return { wx: weather.wx, wz: weather.wz };
}

/** Wind speed in knots for the HUD. */
export function windKnots(weather) {
  return Math.round(weather.speed * 1.94384);
}

/** Compass direction the wind blows TOWARD, in degrees (0 = north). */
export function windDegrees(weather) {
  return Math.round(((weather.baseHeading * 180) / Math.PI % 360 + 360) % 360);
}

/** Crosswind component across a runway heading, m/s (signed). */
export function crosswind(weather, runwayHeading) {
  const diff = weather.baseHeading - runwayHeading;
  return weather.speed * Math.sin(diff);
}

/**
 * Storm shake for a plane position: 0 in clear air, up to 0.9 inside a
 * cell, scaling with depth into the cell. Sets weather.warning for the HUD.
 */
export function stormShakeAt(weather, x, y, z) {
  weather.warning = false;
  if (!weather.storm) return 0;
  let shake = 0;
  for (const cell of STORMS) {
    const dx = x - cell.x;
    const dy = y - cell.y;
    const dz = z - cell.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < cell.r * cell.r) {
      const depth = 1 - Math.sqrt(d2) / cell.r;
      shake = Math.max(shake, 0.25 + depth * 0.65);
      weather.warning = true;
    }
  }
  return shake;
}
