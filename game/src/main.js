// Sky Courier — bootstrap and frame loop. Wires the canvas, the input, the
// audio and the world together; runs the world at a fixed 60 Hz step and
// draws the renderer frame plus the HUD. With ?shot=start|play|end the
// screenshot scene is staged synchronously first, so one frame is the shot.
import { STEP } from './config.js';
import { createGame, stepGame, selectMission, resumeAfterCrash, restartMission, toTitle } from './world.js';
import { createRenderer } from './render.js';
import { drawHud, drawOverlay } from './hud.js';
import { createInput, readCommand } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '20261126');
const shotName = params.get('shot');

const game = createGame(seed);
window.__skyCourier = game; // debug handle: lets a test drive the live game
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
input.attach();

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
  // A resize clears the canvas; redraw the (possibly frozen) frame at once.
  renderFrame();
}
window.addEventListener('resize', resize);
resize();

if (shotName) stageShot(shotName, game);

// Render once right away so a screenshot captures the staged frame even
// before the first animation frame. A staged screenshot stays frozen: the
// frame is the shot, and the live loop would only fly on unguided.
renderFrame();
if (!shotName) requestAnimationFrame(frame);

let last = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  accumulator += elapsed;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    tick();
  }
  renderFrame();
  requestAnimationFrame(frame);
}

function tick() {
  // Edge-triggered keys: pause, mute, restart, mission select, confirm.
  if (input.consume('KeyP')) {
    if (game.screen === 'play') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'play';
  }
  if (input.consume('KeyM')) audio.toggleMute();
  if (input.consume('KeyR') && (game.screen === 'play' || game.screen === 'paused')) restartMission(game);
  if (game.screen === 'title') {
    if (input.consume('Digit1')) selectMission(game, 0);
    if (input.consume('Digit2')) selectMission(game, 1);
    if (input.consume('Digit3')) selectMission(game, 2);
  }
  if (input.consume('Enter') || input.consume('MouseClick')) {
    audio.start();
    if (game.screen === 'title') {
      game.screen = 'play';
    } else if (game.screen === 'crashed') {
      resumeAfterCrash(game);
    } else if (game.screen === 'landed') {
      const next = game.mission.missionIndex + 1;
      if (next < 3) {
        selectMission(game, next);
        game.screen = 'play';
      } else {
        restartMission(game);
      }
    } else if (game.screen === 'gameover') {
      restartMission(game);
    }
  }
  if (input.consume('KeyT') && game.screen !== 'title' && game.screen !== 'play') toTitle(game);
  if (input.consume('Space') && game.screen === 'title') audio.start();

  const cmd = readCommand(input);
  const events = [];
  stepGame(game, cmd, events);
  for (const e of events) {
    if (e === 'ring') audio.ring();
    else if (e === 'mailbag') audio.pickup();
    else if (e === 'land') audio.land();
    else if (e === 'crash') audio.crash();
  }
  audio.update(game.plane.throttle, game.plane.speed, game.screen === 'play');
  if (game.screen === 'play' || game.screen === 'paused') {
    statusEl.textContent = `Altitude ${Math.round(game.plane.y * 3.28)} feet, speed ${Math.round(game.plane.speed * 1.94)} knots, wind ${Math.round(game.weather.speed * 1.94)} knots, ${game.mission.ringsCollected} of ${game.mission.mission.rings.length} rings, ${game.mission.cargo.collected} mailbags.`;
  }
  input.endFrame();
}

function renderFrame() {
  const view = renderer.render(game, game.time);
  drawHud(renderer.ctx, renderer.width, renderer.height, game, view, game.mission.time);
  if (game.screen !== 'play') {
    drawOverlay(renderer.ctx, renderer.width, renderer.height, game);
  }
}
