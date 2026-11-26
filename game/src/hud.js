// HUD: the instruments — compass tape, altimeter, airspeed, heading,
// fuel, throttle, artificial horizon — plus the title, pause, landing and
// game-over screens. Everything is drawn, nothing is an image.
import { MISSIONS, RUNWAYS } from './config.js';
import { toFeet, toKnots } from './flight.js';
import { windKnots, windDegrees, crosswind } from './weather.js';
import { nextRing, distanceToNextRing, ringsRemaining } from './missions.js';

const PANEL = 'rgba(8, 18, 34, 0.62)';
const PANEL_EDGE = 'rgba(255,255,255,0.22)';
const INK = '#f2f6fa';
const DIM = '#b9c8d6';
const GOLD = '#ffc93c';
const GREEN = '#58d68d';
const RED = '#ff6b5e';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = '600') {
  ctx.fillStyle = color || INK;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

/** Heading in degrees, 0 = north (+z), clockwise. */
export function headingDegrees(heading) {
  return Math.round(((heading * 180) / Math.PI % 360 + 360) % 360);
}

function compassLabel(deg) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(deg / 45) % 8];
}

/** Draw the flight instruments over the rendered frame. */
export function drawHud(ctx, W, H, game, view, time) {
  const { plane, mission } = game;
  const hdg = headingDegrees(plane.heading);

  // --- compass tape across the top (hidden on the title screen, where the
  // game name sits). Ticks are stepped on absolute degrees so a label always
  // lands on a tick whatever the heading is.
  if (game.screen !== 'title') {
    const tapeW = Math.min(560, W * 0.44);
    const tapeX = (W - tapeW) / 2;
    const tapeY = 14;
    panel(ctx, tapeX, tapeY, tapeW, 40);
    ctx.save();
    ctx.beginPath();
    ctx.rect(tapeX, tapeY, tapeW, 40);
    ctx.clip();
    const pxPerDeg = tapeW / 90;
    const firstDeg = Math.floor((hdg - 60) / 5) * 5;
    for (let deg = firstDeg; deg <= hdg + 60; deg += 5) {
      const d = deg - hdg;
      const norm = ((deg % 360) + 360) % 360;
      const x = tapeX + tapeW / 2 + d * pxPerDeg;
      const major = norm % 45 === 0;
      const minor = norm % 15 === 0;
      ctx.strokeStyle = major ? INK : DIM;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, tapeY + 30);
      ctx.lineTo(x, tapeY + (major ? 14 : minor ? 20 : 25));
      ctx.stroke();
      if (major) text(ctx, compassLabel(norm), x, tapeY + 12, 11, INK, 'center', '700');
      else if (minor) text(ctx, String(norm), x, tapeY + 12, 9, DIM, 'center');
    }
    ctx.restore();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(tapeX + tapeW / 2 - 6, tapeY + 40);
    ctx.lineTo(tapeX + tapeW / 2 + 6, tapeY + 40);
    ctx.lineTo(tapeX + tapeW / 2, tapeY + 48);
    ctx.closePath();
    ctx.fill();
    text(ctx, `HDG ${String(hdg).padStart(3, '0')}°`, tapeX + tapeW / 2, tapeY + 62, 13, GOLD, 'center', '700');
  }

  // --- left instrument stack: altitude, speed, vertical speed
  panel(ctx, 14, 14, 168, 108);
  text(ctx, 'ALT', 26, 38, 11, DIM, 'left', '700');
  text(ctx, `${toFeet(plane.y).toLocaleString()} ft`, 26, 64, 22, INK, 'left', '700');
  text(ctx, 'SPD', 26, 88, 11, DIM, 'left', '700');
  text(ctx, `${toKnots(plane.speed)} kt`, 26, 112, 22, INK, 'left', '700');
  const vsi = Math.round(plane.verticalSpeed * 196.85);
  text(ctx, vsi >= 0 ? `▲ +${vsi} fpm` : `▼ ${vsi} fpm`, 150, 88, 11, vsi >= 0 ? GREEN : RED, 'right');

  // --- right stack: score, rings, mailbags, fuel, wind, cargo, lives
  panel(ctx, W - 182, 14, 168, 196);
  text(ctx, 'SCORE', W - 170, 38, 11, DIM, 'left', '700');
  text(ctx, String(mission.score), W - 170, 64, 22, GOLD, 'left', '700');
  text(ctx, `RINGS ${mission.ringsCollected}/${mission.mission.rings.length}`, W - 170, 88, 12, INK, 'left', '700');
  text(ctx, `⏱ ${Math.floor(mission.time / 60)}:${String(Math.floor(mission.time % 60)).padStart(2, '0')}`, W - 26, 88, 12, DIM, 'right');
  // Mailbags stowed on this route.
  text(ctx, `✉ MAIL ${mission.cargo.collected}/${mission.cargo.bags.length}`, W - 170, 108, 12, mission.cargo.collected > 0 ? GOLD : DIM, 'left', '700');
  // Fuel bar.
  text(ctx, 'FUEL', W - 170, 130, 11, DIM, 'left', '700');
  const fuelW = 100;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(W - 170, 138, fuelW, 9);
  const fuelFrac = plane.fuel / 100;
  ctx.fillStyle = fuelFrac < 0.25 ? RED : fuelFrac < 0.5 ? GOLD : GREEN;
  ctx.fillRect(W - 170, 138, fuelW * fuelFrac, 9);
  text(ctx, `${Math.round(plane.fuel)}%`, W - 64, 147, 11, INK, 'left', '700');
  // Wind: speed, direction and the crosswind on the landing runway.
  const xw = crosswind(game.weather, RUNWAYS[mission.mission.runway].heading);
  text(ctx, `WIND ${windKnots(game.weather)} kt ${windDegrees(game.weather)}°`, W - 170, 168, 12, INK, 'left', '700');
  text(ctx, `X-WIND ${xw >= 0 ? '+' : ''}${Math.round(xw * 1.94)} kt · LOAD ${mission.cargo.loadKg} kg`, W - 170, 186, 11, Math.abs(xw) > 4 ? RED : DIM, 'left', '700');
  // Lives as little plane silhouettes.
  for (let i = 0; i < mission.lives; i += 1) {
    drawMiniPlane(ctx, W - 164 + i * 24, 202, 1);
  }

  // --- artificial horizon, bottom left
  drawArtificialHorizon(ctx, 76, H - 76, 56, plane);

  // --- throttle bar, bottom centre (only while flying)
  if (game.screen === 'play' || game.screen === 'paused') {
    const thrW = 190;
    const thrX = (W - thrW) / 2;
    const thrY = H - 34;
    panel(ctx, thrX - 40, thrY - 10, thrW + 52, 30);
    text(ctx, 'THR', thrX - 2, thrY + 9, 11, DIM, 'right', '700');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(thrX + 8, thrY - 3, thrW - 40, 10);
    ctx.fillStyle = plane.throttle > 0.85 ? RED : GOLD;
    ctx.fillRect(thrX + 8, thrY - 3, (thrW - 40) * plane.throttle, 10);
    text(ctx, `${Math.round(plane.throttle * 100)}%`, thrX + thrW - 26, thrY + 9, 11, INK, 'left', '700');
    if (plane.flaps) text(ctx, 'FLAPS', thrX + thrW + 18, thrY + 9, 11, GOLD, 'left', '700');
    if (plane.brake) text(ctx, 'BRAKE', thrX + thrW + 18, thrY + 9, 11, RED, 'left', '700');
  }

  // --- mission line under the compass
  text(ctx, `${mission.mission.name} · ${mission.mission.tag}`, W / 2, 104, 13, DIM, 'center');
  if (game.screen === 'title') {
    text(ctx, `Best score this session: ${game.bestScore}`, W - 20, H - 24, 13, DIM, 'right');
  }

  // --- next-ring pointer: arrow at the screen edge when the ring is off-frame
  const ring = nextRing(mission);
  if (ring && game.screen === 'play') {
    const p = view.project(ring.x, ring.y, ring.z);
    const dist = Math.round(distanceToNextRing(mission, plane));
    if (!p || p.x < 40 || p.x > W - 40 || p.y < 90 || p.y > H - 90) {
      const dx = p ? p.x - W / 2 : (ring.x - plane.x);
      const dy = p ? p.y - H / 2 : (ring.z - plane.z);
      const ang = Math.atan2(dy, dx);
      const ax = W / 2 + Math.cos(ang) * (Math.min(W, H) * 0.36);
      const ay = H / 2 + Math.sin(ang) * (Math.min(W, H) * 0.36);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -11);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      text(ctx, `${dist} m`, ax, ay + 30, 12, GOLD, 'center', '700');
    } else {
      text(ctx, `${dist} m`, p.x, p.y - 34, 12, GOLD, 'center', '700');
    }
  } else if (!ring && game.screen === 'play') {
    const rw = RUNWAYS[mission.mission.runway];
    const dist = Math.round(Math.hypot(rw.x - plane.x, rw.z - plane.z));
    text(ctx, `LAND AT ${rw.name.toUpperCase()} · ${dist} m`, W / 2, H - 66, 14, GREEN, 'center', '700');
  }

  // --- centre message (ring scored, landing, warnings) — while flying only
  if (game.screen === 'play' && mission.message && time < mission.messageUntil) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (mission.messageUntil - time) * 2);
    text(ctx, mission.message, W / 2, H * 0.3, 24, GOLD, 'center', '800');
    ctx.restore();
  }
  if (plane.stalled && game.screen === 'play') {
    const blink = Math.floor(time * 4) % 2 === 0;
    if (blink) text(ctx, '⚠ STALL — NOSE DOWN, ADD POWER', W / 2, H * 0.36, 20, RED, 'center', '800');
  }
  if (plane.fuel < 20 && plane.fuel > 0 && game.screen === 'play') {
    const blink = Math.floor(time * 2) % 2 === 0;
    if (blink) text(ctx, 'LOW FUEL', W / 2, H * 0.4, 18, RED, 'center', '800');
  }
  if (plane.fuel <= 0 && game.screen === 'play') {
    text(ctx, 'OUT OF FUEL — GLIDE TO THE RUNWAY', W / 2, H * 0.4, 18, RED, 'center', '800');
  }
  if (game.stormWarning) {
    text(ctx, '⛈ STORM CELL — TURBULENCE', W / 2, H * 0.44, 16, '#ffb066', 'center', '800');
  }
  if (game.weather && game.weather.gustNow > 2 && game.screen === 'play') {
    text(ctx, '💨 GUSTING WIND — HOLD YOUR LINE', W / 2, H * 0.48, 14, '#ffd27d', 'center', '800');
  }
}

function drawMiniPlane(ctx, x, y, s) {
  // Top-view silhouette: fuselage, wings, tail.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(2.5, -2);
  ctx.lineTo(2.5, 6);
  ctx.lineTo(0, 8);
  ctx.lineTo(-2.5, 6);
  ctx.lineTo(-2.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-9, -1, 18, 2.5);
  ctx.fillRect(-5, 5, 10, 2);
  ctx.restore();
}

/** Artificial horizon: sky/ground disc that rolls and pitches with the plane. */
function drawArtificialHorizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = Math.max(-r, Math.min(r, plane.pitch * r * 2.2));
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r, -r - pitchPx, r * 2, r + pitchPx);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-r, pitchPx, r * 2, r - pitchPx + 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-r, pitchPx);
  ctx.lineTo(r, pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  // Fixed wings marker.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r + 6, y);
  ctx.lineTo(x - 8, y);
  ctx.moveTo(x + 8, y);
  ctx.lineTo(x + r - 6, y);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'ATT', x, y + r + 16, 10, DIM, 'center', '700');
}

/** Full-screen overlays: title, pause, landing summary, crash, game over. */
export function drawOverlay(ctx, W, H, game) {
  const { plane, mission } = game;
  ctx.save();
  if (game.screen === 'title') {
    ctx.fillStyle = 'rgba(6,14,28,0.45)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'SKY COURIER', W / 2, H * 0.13, 64, '#fff', 'center', '900');
    text(ctx, 'Island Hopper · a bush-plane mail run', W / 2, H * 0.13 + 42, 20, GOLD, 'center', '700');
    text(ctx, 'Thread the glowing rings, grab the floating mailbags, then land on the runway. Watch your fuel —', W / 2, H * 0.13 + 80, 16, INK, 'center');
    text(ctx, 'a dead stick over the sea ends the sortie. Wind drifts the plane, and a heavy load stalls sooner.', W / 2, H * 0.13 + 102, 16, INK, 'center');
    panel(ctx, W / 2 - 330, H * 0.3, 660, 150);
    const rows = [
      ['↑ / W · ↓ / S', 'Climb / descend'],
      ['← / → · A / D', 'Bank left / right (or steer with the mouse)'],
      ['Shift / Ctrl', 'Throttle up / down'],
      ['Space', 'Airbrake      ·      F  Flaps'],
      ['P', 'Pause      ·      M  Mute      ·      1/2/3  Choose route'],
    ];
    rows.forEach(([keys, what], i) => {
      text(ctx, keys, W / 2 - 310, H * 0.3 + 32 + i * 26, 15, GOLD, 'left', '700');
      text(ctx, what, W / 2 - 120, H * 0.3 + 32 + i * 26, 15, INK, 'left');
    });
    MISSIONS.forEach((m, i) => {
      const sel = i === mission.missionIndex;
      const bx = W / 2 - 300 + i * 210;
      const by = H * 0.3 + 168;
      ctx.fillStyle = sel ? 'rgba(255,201,60,0.9)' : 'rgba(255,255,255,0.14)';
      roundRect(ctx, bx, by, 190, 56, 8);
      ctx.fill();
      text(ctx, `${i + 1} · ${m.name}`, bx + 95, by + 24, 15, sel ? '#1a2433' : INK, 'center', '800');
      text(ctx, m.tag, bx + 95, by + 44, 11, sel ? '#3a2c10' : DIM, 'center');
    });
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) text(ctx, 'PRESS ENTER OR CLICK TO FLY', W / 2, H * 0.3 + 256, 20, '#fff', 'center', '800');
  } else if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(6,14,28,0.6)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H * 0.42, 52, '#fff', 'center', '900');
    text(ctx, 'P to resume · R to restart the route', W / 2, H * 0.42 + 40, 16, DIM, 'center');
  } else if (game.screen === 'landed') {
    ctx.fillStyle = 'rgba(6,20,12,0.55)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'DELIVERED!', W / 2, H * 0.32, 56, GREEN, 'center', '900');
    text(ctx, `${mission.mission.name} complete`, W / 2, H * 0.32 + 44, 20, INK, 'center', '700');
    panel(ctx, W / 2 - 240, H * 0.42, 480, 144);
    text(ctx, `Rings flown      ${mission.ringsCollected}/${mission.mission.rings.length}`, W / 2 - 210, H * 0.42 + 34, 16, INK, 'left');
    text(ctx, `Mailbags         ${mission.cargo.collected}/${mission.cargo.bags.length}  (+${mission.cargo.collected * 75})`, W / 2 - 210, H * 0.42 + 60, 16, INK, 'left');
    text(ctx, `Time              ${Math.floor(mission.time / 60)}:${String(Math.floor(mission.time % 60)).padStart(2, '0')}  (par ${mission.mission.parSeconds}s)`, W / 2 - 210, H * 0.42 + 86, 16, INK, 'left');
    text(ctx, `Fuel left         ${Math.round(plane.fuel)}%` + (mission.landing && mission.landing.clean > 0 ? `   ·   Clean run +${mission.landing.clean}` : ''), W / 2 - 210, H * 0.42 + 112, 16, INK, 'left');
    text(ctx, `SCORE  ${mission.score}`, W / 2, H * 0.42 + 138, 22, GOLD, 'center', '800');
    const next = MISSIONS[mission.missionIndex + 1];
    text(ctx, next ? `ENTER — fly ${next.name} next` : 'ENTER — fly it again', W / 2, H * 0.64, 18, '#fff', 'center', '800');
    text(ctx, 'T — back to title', W / 2, H * 0.64 + 30, 14, DIM, 'center');
  } else if (game.screen === 'crashed') {
    ctx.fillStyle = 'rgba(28,6,6,0.55)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'CRASHED', W / 2, H * 0.38, 56, RED, 'center', '900');
    text(ctx, mission.message, W / 2, H * 0.38 + 44, 18, INK, 'center');
    if (mission.lives > 0) text(ctx, 'ENTER — climb back in and keep flying', W / 2, H * 0.52, 18, '#fff', 'center', '800');
    else text(ctx, 'ENTER — see the debrief', W / 2, H * 0.52, 18, '#fff', 'center', '800');
  } else if (game.screen === 'gameover') {
    ctx.fillStyle = 'rgba(6,14,28,0.7)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'SORTIE OVER', W / 2, H * 0.36, 52, '#fff', 'center', '900');
    text(ctx, `${mission.mission.name} — ${mission.ringsCollected}/${mission.mission.rings.length} rings`, W / 2, H * 0.36 + 44, 18, INK, 'center');
    text(ctx, `FINAL SCORE  ${mission.score}`, W / 2, H * 0.5, 28, GOLD, 'center', '800');
    text(ctx, `Best this session: ${game.bestScore}`, W / 2, H * 0.5 + 36, 16, DIM, 'center');
    text(ctx, 'ENTER — fly again · T — title', W / 2, H * 0.62, 18, '#fff', 'center', '800');
  }
  ctx.restore();
}
