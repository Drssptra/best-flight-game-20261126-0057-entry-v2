// Sky Courier — shared constants, palettes and the three missions.
// One file, one job: every tunable number and every route lives here so the
// flight model, the terrain and the renderer all read the same truth.
export const STEP = 1 / 60;
export const WORLD = {
  seaLevel: 0,
  maxAltitude: 900,
  stallSpeed: 19, // m/s — below this the wing stops flying
  maxSpeed: 78, // m/s at full throttle, level flight
  cruiseSpeed: 46,
  gravity: 9.81,
};

export const PLANE = {
  maxBank: 0.95, // rad, about 54 degrees
  maxPitch: 0.5,
  rollRate: 2.4, // rad/s toward the commanded bank
  pitchRate: 1.6,
  throttleRate: 0.55, // per second while the key is held
  fuelCapacity: 100,
  fuelBurnIdle: 0.10, // per second
  fuelBurnFull: 0.45, // per second at full throttle
  lives: 3,
};

/** Sky / sea / light palettes, one per mission time of day. */
export const PALETTES = {
  morning: {
    skyTop: '#2b6cc4', skyMid: '#7db4e8', skyLow: '#d8ecf7',
    seaFar: '#3f8fb8', seaNear: '#1d6a94', sun: '#fff2b8', sunX: 0.72, sunY: 0.2,
    haze: 'rgba(216,236,247,0.55)', cloud: 'rgba(255,255,255,0.92)',
  },
  afternoon: {
    skyTop: '#2f6bb0', skyMid: '#8fb8dd', skyLow: '#f2e3c2',
    seaFar: '#4a90b4', seaNear: '#226b8c', sun: '#ffe9a8', sunX: 0.25, sunY: 0.3,
    haze: 'rgba(242,227,194,0.5)', cloud: 'rgba(255,250,240,0.9)',
  },
  dusk: {
    skyTop: '#3a2d63', skyMid: '#8a5578', skyLow: '#f2a56b',
    seaFar: '#5d4a7a', seaNear: '#33254d', sun: '#ffb066', sunX: 0.5, sunY: 0.34,
    haze: 'rgba(242,165,107,0.45)', cloud: 'rgba(255,214,178,0.85)',
  },
};

/**
 * Islands: gaussian hills rising out of the sea. The runway strips flatten
 * the ground where they sit (see terrain.js).
 */
export const ISLANDS = [
  { x: 0, z: 0, r: 950, peak: 95 }, // home island, Coral Bay
  { x: 1700, z: -900, r: 720, peak: 190 }, // Palm Cay
  { x: -1400, z: 1500, r: 850, peak: 300 }, // Highland — the mountain
  { x: 2800, z: 1300, r: 620, peak: 95 }, // Turtle Rock
  { x: -2600, z: -1700, r: 680, peak: 160 }, // Gull Island
  { x: 900, z: 2400, r: 480, peak: 70 }, // Sandbar
  { x: -700, z: -2600, r: 520, peak: 110 }, // Fog Point
];

/** Runways: flat strips the player can land on. heading is radians, 0 = +z. */
export const RUNWAYS = {
  home: { name: 'Coral Bay', x: 0, z: 120, heading: 0, length: 560, width: 44, elev: 14 },
  highland: { name: 'Highland Strip', x: -1400, z: 1500, heading: Math.PI / 2, length: 480, width: 40, elev: 96 },
};

/**
 * Missions: a route of glowing rings to thread, then a runway to land on.
 * Ring y is altitude above sea level; the route is flown in order.
 * wind: steady air for the route — heading is the direction the wind blows
 * TOWARD (radians, 0 = north/+z), speed in m/s, gust the swell either way.
 * cargoKg: the load aboard — heavier means a higher stall speed and more
 * fuel burn. mailbags: bonus pickups floating near the route, +75 each.
 */
export const MISSIONS = [
  {
    id: 0, name: 'Harbour Hop', tag: 'Route 1 · Learn the ropes',
    palette: 'morning', runway: 'home', parSeconds: 150,
    wind: { speed: 3, heading: 2.4, gust: 1.5 },
    cargoKg: 180,
    mailbags: [
      { x: 700, y: 150, z: 800, r: 22 },
      { x: 1300, y: 165, z: 300, r: 22 },
    ],
    brief: 'Thread 4 rings over the bay, grab the mailbags, then put her down on Coral Bay runway. Light westerly wind, 180 kg aboard.',
    rings: [
      { x: 300, y: 140, z: 900, r: 26 },
      { x: 1100, y: 170, z: 700, r: 26 },
      { x: 1700, y: 160, z: -100, r: 26 },
      { x: 900, y: 130, z: -800, r: 26 },
    ],
  },
  {
    id: 1, name: 'Mountain Pass', tag: 'Route 2 · Mind the peaks',
    palette: 'afternoon', runway: 'highland', parSeconds: 210,
    wind: { speed: 4, heading: 4.7, gust: 1.5 },
    cargoKg: 320,
    mailbags: [
      { x: -400, y: 220, z: 1900, r: 22 },
      { x: -1500, y: 180, z: 1900, r: 22 },
    ],
    brief: 'Six rings weave between the highland peaks. 320 kg aboard, wind over the ridge — grab the mailbags, land on the Highland Strip.',
    rings: [
      { x: -600, y: 200, z: 1700, r: 26 },
      { x: -200, y: 240, z: 2100, r: 24 },
      { x: -900, y: 220, z: 2400, r: 24 },
      { x: -1600, y: 190, z: 2200, r: 24 },
      { x: -1900, y: 170, z: 1600, r: 24 },
      { x: -1200, y: 150, z: 1300, r: 24 },
    ],
  },
  {
    id: 2, name: 'Storm Run', tag: 'Route 3 · Dusk delivery',
    palette: 'dusk', runway: 'home', parSeconds: 260, storm: true,
    wind: { speed: 6, heading: 4.2, gust: 2.5 },
    cargoKg: 450,
    mailbags: [
      { x: 900, y: 185, z: 1200, r: 22 },
      { x: 2200, y: 180, z: 0, r: 22 },
    ],
    brief: 'Seven rings in a rising dusk wind, with storm cells on the route. Full 450 kg load and a crosswind on final — bring the mail home.',
    rings: [
      { x: 400, y: 170, z: 1000, r: 26 },
      { x: 1400, y: 200, z: 1400, r: 24 },
      { x: 2400, y: 190, z: 600, r: 24 },
      { x: 2600, y: 170, z: -600, r: 24 },
      { x: 1800, y: 190, z: -1400, r: 24 },
      { x: 800, y: 170, z: -1200, r: 24 },
      { x: 300, y: 140, z: 200, r: 26 },
    ],
  },
];

/** Storm cells for the dusk mission: flying through one shakes the plane. */
export const STORMS = [
  { x: 1500, y: 230, z: -900, r: 260 },
  { x: 2500, y: 210, z: 0, r: 300 },
  { x: 1000, y: 220, z: 1500, r: 260 },
];
