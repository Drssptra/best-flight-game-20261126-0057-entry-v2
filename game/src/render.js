// Renderer: a chase camera behind the plane, projecting a procedural
// archipelago, runways, glowing rings and clouds onto the 2D canvas with a
// plain perspective projection. No libraries, no images — every pixel is
// drawn from the world state each frame.
import { PALETTES, RUNWAYS } from './config.js';
import { groundHeight, groundColor } from './terrain.js';

const ROWS = 28;
const COLS = 34;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const renderer = {
    canvas, ctx,
    width: 0, height: 0,
    resize(w, h) {
      renderer.width = w;
      renderer.height = h;
      canvas.width = w;
      canvas.height = h;
    },
    render(game, time) {
      const { plane, mission, clouds } = game;
      const palette = PALETTES[mission.mission.palette];
      const W = renderer.width;
      const H = renderer.height;
      const cx = W / 2;
      const cy = H * 0.46;
      const focal = H * 1.05;

      // --- camera basis: behind and above the plane, looking along its nose
      // (pitched up a touch on the title screen, so the sky shows over the strip)
      const fx = Math.sin(plane.heading);
      const fz = Math.cos(plane.heading);
      const camPos = { x: plane.x - fx * 26, y: plane.y + 9, z: plane.z - fz * 26 };
      const lookPitch = Math.sin(plane.pitch) * 0.4 + (game.screen === 'title' ? 0.13 : 0);
      const fwd = norm3(fx, lookPitch, fz);
      const r = cross3(0, 1, 0, fwd.x, fwd.y, fwd.z);
      const rightV = norm3(r[0], r[1], r[2]);
      const upV = cross3(fwd.x, fwd.y, fwd.z, rightV.x, rightV.y, rightV.z);
      const up = norm3(upV[0], upV[1], upV[2]);

      function project(px, py, pz) {
        const vx = px - camPos.x;
        const vy = py - camPos.y;
        const vz = pz - camPos.z;
        const zd = vx * fwd.x + vy * fwd.y + vz * fwd.z;
        if (zd < 2) return null;
        const xd = vx * rightV.x + vy * rightV.y + vz * rightV.z;
        const yd = vx * up.x + vy * up.y + vz * up.z;
        return { x: cx + (xd / zd) * focal, y: cy - (yd / zd) * focal, d: zd, s: focal / zd };
      }

      // --- sky
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, palette.skyTop);
      sky.addColorStop(0.55, palette.skyMid);
      sky.addColorStop(0.8, palette.skyLow);
      sky.addColorStop(1, palette.seaNear);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Sun with a soft halo.
      const sunX = palette.sunX * W;
      const sunY = palette.sunY * H;
      const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.28);
      halo.addColorStop(0, palette.sun);
      halo.addColorStop(0.25, hexA(palette.sun, 0.55));
      halo.addColorStop(1, hexA(palette.sun, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      // Horizon line: where a level ray from the camera meets the screen.
      const horizonPt = project(camPos.x + fwd.x * 1000, camPos.y, camPos.z + fwd.z * 1000);
      const horizonY = horizonPt ? horizonPt.y : H * 0.42;

      // --- sea: gradient from the horizon down, with a glitter band under the sun
      const sea = ctx.createLinearGradient(0, horizonY, 0, H);
      sea.addColorStop(0, palette.seaFar);
      sea.addColorStop(1, palette.seaNear);
      ctx.fillStyle = sea;
      ctx.fillRect(0, Math.max(0, horizonY), W, H - Math.max(0, horizonY));
      ctx.fillStyle = hexA(palette.sun, 0.14);
      const glitterW = W * 0.16;
      ctx.fillRect(sunX - glitterW / 2, horizonY, glitterW, H - horizonY);

      // --- terrain mesh: rows of growing depth, far to near, quads coloured
      // by height and hazed with distance.
      const grid = [];
      for (let i = 0; i < ROWS; i += 1) {
        const d = 20 * Math.pow(1.17, i);
        const half = d * 0.72;
        const row = [];
        for (let j = 0; j <= COLS; j += 1) {
          const lat = -half + (2 * half * j) / COLS;
          const wx = camPos.x + fwd.x * d + rightV.x * lat;
          const wz = camPos.z + fwd.z * d + rightV.z * lat;
          const wy = camPos.y + fwd.y * d + rightV.y * lat;
          const gh = groundHeight(wx, wz);
          const p = project(wx, Math.max(gh, 0.4), wz);
          row.push({ p, h: gh, d });
        }
        grid.push(row);
      }
      for (let i = ROWS - 1; i > 0; i -= 1) {
        const rowFar = grid[i];
        const rowNear = grid[i - 1];
        for (let j = 0; j < COLS; j += 1) {
          const a = rowFar[j];
          const b = rowFar[j + 1];
          const c = rowNear[j + 1];
          const d2 = rowNear[j];
          if (!a.p || !b.p || !c.p || !d2.p) continue;
          const haze = Math.min(0.72, Math.max(0, (a.d - 160) / 750));
          ctx.fillStyle = quadColor(a.h, haze, palette);
          ctx.beginPath();
          ctx.moveTo(a.p.x, a.p.y);
          ctx.lineTo(b.p.x, b.p.y);
          ctx.lineTo(c.p.x, c.p.y);
          ctx.lineTo(d2.p.x, d2.p.y);
          ctx.closePath();
          ctx.fill();
        }
      }

      // --- runway strip (the mission's landing runway)
      drawRunway(ctx, project, RUNWAYS[mission.mission.runway]);

      // --- rings, far to near, next one gold
      const rings = mission.mission.rings.map((ring, i) => ({ ring, i }));
      rings.sort((a, b) => {
        const da = dist3(a.ring, plane);
        const db = dist3(b.ring, plane);
        return db - da;
      });
      for (const { ring, i } of rings) {
        drawRing(ctx, project, ring, i, mission.ringIndex, time);
      }

      // --- mailbags, far to near: gold satchels floating on the route
      const bags = mission.cargo.bags.map((bag) => ({ bag, p: project(bag.x, bag.y, bag.z) })).filter((o) => o.p);
      bags.sort((a, b) => b.p.d - a.p.d);
      for (const { bag, p } of bags) {
        if (bag.collected) continue;
        drawMailbag(ctx, bag, p, time);
      }

      // --- clouds, far to near
      const cloudPts = clouds.map((c) => ({ c, p: project(c.x, c.y, c.z) })).filter((o) => o.p);
      cloudPts.sort((a, b) => b.p.d - a.p.d);
      for (const { c, p } of cloudPts) {
        drawCloud(ctx, c, p, palette);
      }

      // --- the plane itself, drawn in screen space, banked with its roll
      // (lower in frame on the title screen, clear of the menu panels)
      drawPlane(ctx, cx, game.screen === 'title' ? H * 0.83 : H * 0.62, H / 640, plane, time);

      // --- speed streaks when fast
      if (plane.speed > 52) drawStreaks(ctx, W, H, plane.speed, time);

      // --- vignette
      const vig = ctx.createRadialGradient(cx, H / 2, H * 0.45, cx, H / 2, H * 0.95);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,20,0.28)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      // Return the projection helpers the HUD reuses for the ring arrow.
      return { project, horizonY, cx, cy, W, H };
    },
  };
  return renderer;
}

function norm3(x, y, z) {
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function dist3(a, plane) {
  const dx = a.x - plane.x;
  const dy = a.y - plane.y;
  const dz = a.z - plane.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function mixRgb(rgb, haze, skyLow) {
  const n = parseInt(skyLow.slice(1), 16);
  const sr = (n >> 16) & 255;
  const sg = (n >> 8) & 255;
  const sb = n & 255;
  return `rgb(${Math.round(rgb[0] + (sr - rgb[0]) * haze)},${Math.round(rgb[1] + (sg - rgb[1]) * haze)},${Math.round(rgb[2] + (sb - rgb[2]) * haze)})`;
}

function quadColor(h, haze, palette) {
  if (h <= 0.6) {
    // Sea: near and far water blend smoothly with distance, no hard band.
    const f = Math.min(1, Math.max(0, haze * 1.3));
    const sea = [32 + (74 - 32) * f, 104 + (138 - 104) * f, 145 + (172 - 145) * f];
    return mixRgb(sea, haze, palette.skyLow);
  }
  return mixRgb(groundColor(h), haze, palette.skyLow);
}

function drawRunway(ctx, project, runway) {
  const half = runway.length / 2;
  const w = runway.width / 2;
  const sx = Math.sin(runway.heading);
  const sz = Math.cos(runway.heading);
  const cxp = Math.cos(runway.heading);
  const czp = -Math.sin(runway.heading);
  const corner = (a, b) => project(
    runway.x + sx * a + cxp * b,
    runway.elev + 0.4,
    runway.z + sz * a + czp * b,
  );
  // Draw the strip in segments: the strip runs behind the camera at the
  // threshold, so a whole-strip polygon would vanish entirely.
  const segments = 10;
  for (let s = 0; s < segments; s += 1) {
    const a0 = -half + (runway.length * s) / segments;
    const a1 = -half + (runway.length * (s + 1)) / segments;
    const p1 = corner(a0, -w);
    const p2 = corner(a1, -w);
    const p3 = corner(a1, w);
    const p4 = corner(a0, w);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.fillStyle = '#3b4048';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
  }
  // Centreline dashes.
  ctx.fillStyle = '#f5f2e8';
  for (let a = -half + 20; a < half - 10; a += 46) {
    const q1 = corner(a, -1.6);
    const q2 = corner(a + 22, -1.6);
    const q3 = corner(a + 22, 1.6);
    const q4 = corner(a, 1.6);
    if (!q1 || !q2 || !q3 || !q4) continue;
    ctx.beginPath();
    ctx.moveTo(q1.x, q1.y);
    ctx.lineTo(q2.x, q2.y);
    ctx.lineTo(q3.x, q3.y);
    ctx.lineTo(q4.x, q4.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRing(ctx, project, ring, index, nextIndex, time) {
  const p = project(ring.x, ring.y, ring.z);
  if (!p) return;
  const radius = ring.r * p.s;
  if (radius < 2) return;
  const done = index < nextIndex;
  const isNext = index === nextIndex;
  const color = done ? '#58d68d' : isNext ? '#ffc93c' : '#4dd0e1';
  // Light pillar down to the ground.
  const gp = project(ring.x, 1, ring.z);
  if (gp) {
    const grad = ctx.createLinearGradient(p.x, p.y, gp.x, gp.y);
    grad.addColorStop(0, hexA(color, 0.35));
    grad.addColorStop(1, hexA(color, 0));
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1, radius * 0.08);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(gp.x, gp.y);
    ctx.stroke();
  }
  ctx.save();
  ctx.globalAlpha = done ? 0.45 : 0.95;
  ctx.shadowColor = color;
  ctx.shadowBlur = isNext ? 22 : 10;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, radius * 0.09);
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, radius * 0.03);
  ctx.setLineDash([radius * 0.28, radius * 0.2]);
  ctx.lineDashOffset = -time * 30;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  if (isNext) {
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(13, radius * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(index + 1), p.x, p.y - radius - 14);
  }
}

function drawMailbag(ctx, bag, p, time) {
  // A bobbing gold satchel: diamond body, flap, and a bob that keeps it
  // visibly alive against the terrain.
  const bob = Math.sin(time * 2 + bag.x * 0.01) * 3 * p.s;
  const s = Math.max(3, bag.r * p.s * 0.55);
  const x = p.x;
  const y = p.y + bob;
  ctx.save();
  ctx.shadowColor = '#ffc93c';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffc93c';
  ctx.strokeStyle = '#8a6d1a';
  ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s * 0.8, y);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s * 0.8, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#8a6d1a';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.55);
  ctx.lineTo(x + s * 0.45, y - s * 0.1);
  ctx.lineTo(x - s * 0.45, y - s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${Math.max(11, s * 0.7)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✉', x, y + s * 0.28);
  ctx.restore();
}

function drawCloud(ctx, c, p, palette) {
  // Fade out when the camera flies into the puff (a billboard at arm's
  // length would white out the whole frame) and cap the drawn size.
  const nearFade = Math.min(1, Math.max(0, (p.d - 90) / 220));
  if (nearFade <= 0) return;
  const s = Math.min(c.s * p.s, 300);
  if (s < 4) return;
  ctx.save();
  ctx.globalAlpha = c.a * nearFade * Math.min(1, 900 / p.d);
  ctx.fillStyle = palette.cloud;
  for (const [ox, oy, os] of [[-0.5, 0.1, 0.55], [0, -0.15, 0.75], [0.5, 0.12, 0.6], [0.1, 0.18, 0.5]]) {
    ctx.beginPath();
    ctx.ellipse(p.x + ox * s, p.y + oy * s, os * s, os * s * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The bush plane, rear three-quarter view, banked with its roll. */
function drawPlane(ctx, x, y, s, plane, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(plane.roll * 0.85);
  ctx.scale(s, s);
  // Soft shadow blob under the plane for depth.
  ctx.fillStyle = 'rgba(10,20,40,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 96, 120, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Floats (it is a seaplane) with struts.
  ctx.fillStyle = '#8a2f23';
  ctx.fillRect(-58, 74, 34, 12);
  ctx.fillRect(24, 74, 34, 12);
  ctx.strokeStyle = '#5d3a2a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-40, 74); ctx.lineTo(-28, 46);
  ctx.moveTo(40, 74); ctx.lineTo(28, 46);
  ctx.stroke();
  // Wings, slight dihedral, red tips.
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-150, 30); ctx.lineTo(-14, 8); ctx.lineTo(-14, 30); ctx.lineTo(-150, 52);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(150, 30); ctx.lineTo(14, 8); ctx.lineTo(14, 30); ctx.lineTo(150, 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-150, 30); ctx.lineTo(-128, 26); ctx.lineTo(-128, 48); ctx.lineTo(-150, 52);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(150, 30); ctx.lineTo(128, 26); ctx.lineTo(128, 48); ctx.lineTo(150, 52);
  ctx.closePath();
  ctx.fill();
  // Fuselage: tapered body, nose up-screen, tail toward the viewer.
  const body = ctx.createLinearGradient(0, -95, 0, 70);
  body.addColorStop(0, '#f6ecd2');
  body.addColorStop(0.7, '#e8d6ae');
  body.addColorStop(1, '#cbb27f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-16, -92);
  ctx.quadraticCurveTo(-30, -30, -26, 30);
  ctx.quadraticCurveTo(-24, 62, -14, 72);
  ctx.lineTo(14, 72);
  ctx.quadraticCurveTo(24, 62, 26, 30);
  ctx.quadraticCurveTo(30, -30, 16, -92);
  ctx.quadraticCurveTo(0, -102, -16, -92);
  ctx.closePath();
  ctx.fill();
  // Red cheatline stripe along the fuselage.
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-27, -10); ctx.lineTo(27, -10); ctx.lineTo(26, 2); ctx.lineTo(-26, 2);
  ctx.closePath();
  ctx.fill();
  // Tail: vertical fin and horizontal stabiliser.
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-8, 66); ctx.lineTo(-12, 108); ctx.lineTo(12, 108); ctx.lineTo(8, 66);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-64, 78); ctx.lineTo(-10, 70); ctx.lineTo(-10, 84); ctx.lineTo(-64, 92);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, 78); ctx.lineTo(10, 70); ctx.lineTo(10, 84); ctx.lineTo(64, 92);
  ctx.closePath();
  ctx.fill();
  // Cockpit windows.
  ctx.fillStyle = '#20344a';
  ctx.beginPath();
  ctx.ellipse(0, -58, 13, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-4, -63, 4, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spinning propeller disc at the nose, with two blurred blades.
  ctx.save();
  ctx.translate(0, -96);
  ctx.fillStyle = 'rgba(40,40,50,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(time * (4 + plane.throttle * 22));
  ctx.strokeStyle = 'rgba(50,45,40,0.5)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -38); ctx.lineTo(0, 38);
  ctx.moveTo(-38, 0); ctx.lineTo(38, 0);
  ctx.stroke();
  ctx.restore();
  // Engine glow at full throttle.
  if (plane.throttle > 0.75) {
    const glow = ctx.createRadialGradient(0, -96, 2, 0, -96, 26);
    glow.addColorStop(0, 'rgba(255,180,80,0.5)');
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -96, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStreaks(ctx, W, H, speed, time) {
  const n = Math.min(18, Math.floor((speed - 50) / 2));
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < n; i += 1) {
    const seed = i * 137.5 + Math.floor(time * 24) * 7.3;
    const rx = ((seed * 0.731) % 1 + 1) % 1;
    const ry = ((seed * 0.417) % 1 + 1) % 1;
    const x = rx * W;
    const y = ry * H;
    const len = 14 + speed * 0.35;
    const ang = Math.atan2(y - H * 0.5, x - W * 0.5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();
}
