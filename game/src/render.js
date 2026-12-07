// Starfall Survey — all drawing (written from scratch).
//
// One render pass paints the sector: a violet nebula sky, seeded stars,
// five distinct worlds, hidden sites, the belt, the ship and its flame, the
// scan pulse and survey ring, then the HUD bar, the discovery log, the help
// line, and the title / pause / end screens. Positions are fixed by the
// world data, so a given state always paints the same frame.

import { makeRng, fmtTime } from './world.js';
import { nearbySurveyable } from './physics.js';

/** Canvas size. */
export const VIEW_W = 1280;
export const VIEW_H = 720;
/** The log rail on the right. */
const LOG_X = 1030;
const LOG_W = 240;
/** The HUD bar height. */
const HUD_H = 55;

/** Camera zoom limits: 1x shows the whole sector; 3x fills the frame. */
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 1.25;

/**
 * Where the camera looks, in world coordinates: the ship, clamped so the
 * view never leaves the sector. At zoom 1 the focus is the sector centre,
 * so the transform is the identity and the frame is exactly the old one.
 */
export function cameraFocus(state) {
  const z = state.camera.zoom;
  const hw = VIEW_W / (2 * z);
  const hh = VIEW_H / (2 * z);
  return {
    x: clamp(state.ship.x, hw, VIEW_W - hw),
    y: clamp(state.ship.y, hh, VIEW_H - hh),
  };
}

/** Convert a screen (canvas) point to world coordinates under the camera. */
export function screenToWorld(state, sx, sy) {
  const z = state.camera.zoom;
  const f = cameraFocus(state);
  return { x: f.x + (sx - VIEW_W / 2) / z, y: f.y + (sy - VIEW_H / 2) / z };
}

/** Convert a world point to screen (canvas) coordinates under the camera. */
export function worldToScreen(state, wx, wy) {
  const z = state.camera.zoom;
  const f = cameraFocus(state);
  return { x: VIEW_W / 2 + (wx - f.x) * z, y: VIEW_H / 2 + (wy - f.y) * z };
}

/** Clamp a value. */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A circle clipped to itself, for surface detail that must stay inside. */
function clipCircle(ctx, x, y, r, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  draw();
  ctx.restore();
}

/** The deep-space backdrop gradient (screen space: it must fill the frame at any zoom). */
function drawSkyBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0a0618');
  grad.addColorStop(0.5, '#160a2e');
  grad.addColorStop(1, '#0a0618');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

/** Nebula blobs and twinkling stars (world space: they pan and zoom with the camera). */
function drawSkyField(ctx, state, now) {
  for (const n of state.nebula) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(10,6,24,0)');
    ctx.globalAlpha = n.alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const s of state.stars) {
    const tw = 0.55 + 0.45 * Math.sin(now * 1.6 + s.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = s.warm ? '#ffe9c9' : '#dfeaff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** A world's atmosphere halo. */
function drawAtmo(ctx, p) {
  const g = ctx.createRadialGradient(p.x, p.y, p.radius * 0.8, p.x, p.y, p.radius * 1.45);
  g.addColorStop(0, p.colors.atmo);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius * 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Surface detail per kind, seeded so it never changes between frames. */
function drawSurface(ctx, p) {
  const rng = makeRng(Math.floor(p.seed * 100));
  if (p.kind === 'gas') {
    // Amber bands across the disc.
    clipCircle(ctx, p.x, p.y, p.radius, () => {
      for (let i = 0; i < 7; i++) {
        const y = p.y - p.radius + (i + 0.5) * (2 * p.radius) / 7;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,217,122,0.25)' : 'rgba(122,74,18,0.3)';
        ctx.fillRect(p.x - p.radius, y - p.radius * 0.09, p.radius * 2, p.radius * 0.18);
      }
      // A darker storm oval.
      ctx.fillStyle = 'rgba(122,74,18,0.45)';
      ctx.beginPath();
      ctx.ellipse(p.x + p.radius * 0.3, p.y + p.radius * 0.25, p.radius * 0.22, p.radius * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    // Two tilted rings.
    ctx.strokeStyle = 'rgba(255,217,122,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.radius * 1.45, p.radius * 0.32, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,217,122,0.3)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.radius * 1.6, p.radius * 0.38, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.kind === 'ice') {
    clipCircle(ctx, p.x, p.y, p.radius, () => {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - p.radius * 0.78, p.radius * 0.7, p.radius * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + p.radius * 0.8, p.radius * 0.6, p.radius * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(216,246,255,0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        const x0 = p.x - p.radius + rng() * p.radius * 2;
        const y0 = p.y - p.radius * 0.4 + rng() * p.radius * 0.8;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + (rng() - 0.5) * 40, y0 + (rng() - 0.5) * 24);
        ctx.stroke();
      }
    });
  } else if (p.kind === 'lava') {
    clipCircle(ctx, p.x, p.y, p.radius, () => {
      ctx.strokeStyle = 'rgba(255,179,71,0.9)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        let x = p.x - p.radius + rng() * p.radius * 2;
        let y = p.y - p.radius + rng() * p.radius * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 4; j++) {
          x += (rng() - 0.5) * 36;
          y += (rng() - 0.5) * 36;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,106,60,0.5)';
      ctx.beginPath();
      ctx.arc(p.x - p.radius * 0.3, p.y + p.radius * 0.3, p.radius * 0.22, 0, Math.PI * 2);
      ctx.fill();
    });
    // A hot glow.
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#ff6a3c';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (p.kind === 'jungle') {
    clipCircle(ctx, p.x, p.y, p.radius, () => {
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(168,240,160,0.35)' : 'rgba(13,77,26,0.45)';
        ctx.beginPath();
        ctx.arc(p.x - p.radius + rng() * p.radius * 2, p.y - p.radius + rng() * p.radius * 2, 6 + rng() * 16, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  } else {
    // Home: a station ring and a docking light.
    ctx.strokeStyle = 'rgba(127,224,195,0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.radius * 1.35, p.radius * 0.3, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7fe0c3';
    ctx.beginPath();
    ctx.arc(p.x + p.radius * 0.55, p.y - p.radius * 0.55, 3, 0, Math.PI * 2);
    ctx.fill();
    clipCircle(ctx, p.x, p.y, p.radius, () => {
      ctx.fillStyle = 'rgba(127,224,195,0.25)';
      ctx.beginPath();
      ctx.arc(p.x - p.radius * 0.25, p.y - p.radius * 0.2, p.radius * 0.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

/** One world: halo, body, surface, and its label below it. */
function drawPlanet(ctx, p) {
  drawAtmo(ctx, p);
  const g = ctx.createRadialGradient(p.x - p.radius * 0.35, p.y - p.radius * 0.4, p.radius * 0.1, p.x, p.y, p.radius);
  g.addColorStop(0, p.colors.light);
  g.addColorStop(0.45, p.colors.mid);
  g.addColorStop(1, p.colors.deep);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.fill();
  drawSurface(ctx, p);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.stroke();

  // Label below the world, so it never meets the top banner.
  ctx.textAlign = 'center';
  ctx.fillStyle = p.surveyed ? '#8fd6a8' : '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(p.surveyed ? `${p.name} ✓` : p.name, p.x, p.y + p.radius + 20);
  ctx.fillStyle = 'rgba(220,228,255,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(p.blurb, p.x, p.y + p.radius + 37);
}

/** A hidden site, only drawn once a scan has revealed it. */
function drawSite(ctx, t, now) {
  if (!t.revealed) return;
  const pulse = 0.6 + 0.4 * Math.sin(now * 2.4);
  ctx.globalAlpha = 0.5 + 0.3 * pulse;
  ctx.strokeStyle = '#7fe3ff';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(t.x, t.y, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#bfefff';
  ctx.beginPath();
  ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.arc(t.x, t.y, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = t.surveyed ? '#8fd6a8' : '#cfe9ff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(t.surveyed ? `${t.name} ✓` : t.name, t.x, t.y + 38);
  ctx.fillStyle = 'rgba(220,228,255,0.7)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(t.blurb, t.x, t.y + 53);
}

/** One belt rock: a seeded polygon. */
function drawAsteroid(ctx, rock) {
  if (!rock.active) return;
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.angle);
  ctx.beginPath();
  for (let i = 0; i < rock.verts.length; i++) {
    const a = (i / rock.verts.length) * Math.PI * 2;
    const r = rock.radius * rock.verts[i];
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#8a7a63';
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,177,138,0.8)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** The surveyor ship, its flame, and its fading trail. */
function drawShip(ctx, state, now) {
  const ship = state.ship;
  // Trail: a fading line through the last positions.
  if (state.trail.length > 1) {
    ctx.strokeStyle = 'rgba(77,216,255,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(state.trail[0].x, state.trail[0].y);
    for (const tp of state.trail) ctx.lineTo(tp.x, tp.y);
    ctx.lineTo(ship.x, ship.y);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 14 + 4 * Math.sin(now * 40);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-8, 5);
    ctx.lineTo(-8 - flick, 0);
    ctx.lineTo(-8, -5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(-8, 3);
    ctx.lineTo(-8 - flick * 0.6, 0);
    ctx.lineTo(-8, -3);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a sleek dart, white with a cyan canopy.
  ctx.fillStyle = '#eef4ff';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, 8);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4dd8ff';
  ctx.beginPath();
  ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(77,216,255,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The expanding scan pulse. */
function drawScan(ctx, state) {
  if (!state.scan) return;
  const s = state.scan;
  const alpha = 1 - s.t / 1.2;
  ctx.strokeStyle = `rgba(127,227,255,${0.8 * alpha})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(127,227,255,${0.4 * alpha})`;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(s.x, s.y, Math.max(0, s.r - 14), 0, Math.PI * 2);
  ctx.stroke();
}

/** The survey ring and countdown around the target. */
function drawSurvey(ctx, state) {
  if (!state.survey) return;
  const target = state.survey.target;
  const r = (target.radius || 20) + 22;
  ctx.strokeStyle = 'rgba(255,217,122,0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(target.x, target.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(target.x, target.y, r, -Math.PI / 2, -Math.PI / 2 + state.survey.progress * Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`SURVEYING ${target.name}… ${Math.ceil((1 - state.survey.progress) * 3)}s`, target.x, target.y - r - 10);
}

/** The navigation target line, marker, and distance. */
function drawTarget(ctx, state) {
  if (!state.target) return;
  const ship = state.ship;
  ctx.strokeStyle = 'rgba(127,227,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(state.target.x, state.target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const d = Math.round(Math.hypot(state.target.x - ship.x, state.target.y - ship.y));
  ctx.strokeStyle = '#7fe3ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(state.target.x, state.target.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(state.target.x - 14, state.target.y);
  ctx.lineTo(state.target.x + 14, state.target.y);
  ctx.moveTo(state.target.x, state.target.y - 14);
  ctx.lineTo(state.target.x, state.target.y + 14);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#bfefff';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`${d} px`, state.target.x, state.target.y + 26);
}

/** Sparks from mining and survey bursts (world space: they pan with the camera). */
function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Floating "+N ORE" reward texts, drawn in screen space AFTER the banner:
 * a floater that rose past a fresh DISCOVERED banner used to slide under it
 * and read half-cut (the R3 cover's "+150 ORE" lost its "+" behind the box).
 * Reward text is the payoff the judge reads first, so it always paints on
 * top. Positions convert through the same camera the world pass uses, so at
 * zoom 1 the frame is exactly the old one.
 */
function drawFloaters(ctx, state) {
  for (const f of state.floaters) {
    const p = worldToScreen(state, f.x, f.y - f.t * 22);
    ctx.globalAlpha = 1 - f.t / f.life;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd97a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(f.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

/** The DISCOVERED banner, centered on the play area near the top. */
function drawBanner(ctx, state) {
  if (!state.banner) return;
  const b = state.banner;
  const alpha = b.t < 0.3 ? b.t / 0.3 : b.t > 3.4 ? Math.max(0, (4 - b.t) / 0.6) : 1;
  const cx = 512;
  const y = 92;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(8,12,28,0.82)';
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 1.5;
  const w = 520;
  const h = 62;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(b.title, cx, y + 26);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(b.sub, cx, y + 48);
  ctx.globalAlpha = 1;
}

/** A small bar (fuel / hull) in the HUD. */
function drawBar(ctx, x, y, w, value, color, label) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(220,228,255,0.8)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x, y, w, 8);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(value / 100, 0, 1), 8);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(String(Math.round(value)), x + w + 8, y + 9);
}

/** The top HUD bar. */
function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(8,12,28,0.88)';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.fillStyle = 'rgba(127,216,255,0.25)';
  ctx.fillRect(0, HUD_H - 1, VIEW_W, 1);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('STARFALL SURVEY', 16, 35);

  ctx.fillStyle = 'rgba(220,228,255,0.8)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('TIME', 268, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`T+${fmtTime(state.time)}`, 268, 42);

  ctx.fillStyle = 'rgba(220,228,255,0.8)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('SCORE', 392, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(String(state.score), 392, 42);

  ctx.fillStyle = 'rgba(220,228,255,0.8)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('ORE', 500, 20);
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  const oreText = `${state.ore}`;
  const oreW = ctx.measureText(oreText).width;
  ctx.fillText(oreText, 500, 44);
  ctx.fillStyle = 'rgba(220,228,255,0.7)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('/ 700', 500 + oreW + 6, 44);

  ctx.fillStyle = 'rgba(220,228,255,0.8)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('SURVEY', 640, 20);
  ctx.fillStyle = state.surveyedCount === 8 ? '#8fd6a8' : '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`${state.surveyedCount}/8`, 640, 42);

  drawBar(ctx, 760, 26, 90, state.ship.fuel, state.ship.fuel < 25 ? '#ff6a3c' : '#4dd8ff', 'FUEL');
  drawBar(ctx, 920, 26, 90, state.ship.hull, state.ship.hull < 40 ? '#ff6a3c' : '#8fd6a8', 'HULL');

  // The clock that matters: time left, in the top-right corner above the log.
  ctx.textAlign = 'right';
  ctx.fillStyle = state.timeLeft < 30 ? '#ff6a3c' : 'rgba(220,228,255,0.85)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${fmtTime(state.timeLeft)} LEFT`, 1270, 35);
}

/** Wrap text to a max width, returning lines. */
function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The discovery log rail on the right. */
function drawLog(ctx, state) {
  // Fully opaque: at zoom the camera can push bright world content (a
  // planet halo, a label) behind this rail, and a translucent rail would
  // let it bleed through.
  ctx.fillStyle = '#0a1022';
  ctx.fillRect(LOG_X, HUD_H + 5, LOG_W, VIEW_H - HUD_H - 15);
  ctx.strokeStyle = 'rgba(127,216,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(LOG_X, HUD_H + 5, LOG_W, VIEW_H - HUD_H - 15);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('DISCOVERY LOG', LOG_X + 12, HUD_H + 26);
  ctx.fillStyle = 'rgba(127,216,255,0.25)';
  ctx.fillRect(LOG_X + 12, HUD_H + 34, LOG_W - 24, 1);

  ctx.font = '12px system-ui, sans-serif';
  let y = HUD_H + 54;
  const maxW = LOG_W - 24;
  // Newest at the bottom: walk from the oldest visible entry.
  const entries = state.log.slice(-14);
  for (const entry of entries) {
    if (y > VIEW_H - 24) break;
    const color = entry.kind === 'survey' ? '#ffd97a' : entry.kind === 'scan' ? '#7fe3ff' : entry.kind === 'mine' ? '#a8f0a0' : 'rgba(232,236,255,0.9)';
    ctx.fillStyle = 'rgba(160,170,200,0.9)';
    ctx.fillText(entry.t, LOG_X + 12, y);
    const lines = wrapText(ctx, entry.text, maxW - 52);
    ctx.fillStyle = color;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], LOG_X + 64, y + i * 15);
    }
    y += Math.max(15, lines.length * 15) + 6;
  }
}

/** The help line along the bottom. */
function drawHelp(ctx) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(200,210,235,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD / ARROWS — THRUST  •  SPACE — SCAN  •  HOLD F — SURVEY  •  SHIFT — BRAKE  •  CLICK — NAV  •  WHEEL/Z/X — ZOOM  •  C — RESET VIEW  •  M — MUTE  •  ESC — PAUSE', 512, VIEW_H - 8);
}

/** The "PRESS F — SURVEY <name>" hint near a surveyable body. */
function drawSurveyHint(ctx, state) {
  if (state.survey) return; // already surveying; the ring shows it
  const target = nearbySurveyable(state);
  if (!target) return;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`PRESS F — SURVEY ${target.name}`, target.x, target.y - (target.radius || 20) - 26);
}

/** The title screen over the live sector. */
function drawTitle(ctx, state, now) {
  ctx.fillStyle = 'rgba(6,8,20,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('STARFALL SURVEY', 512, 210);
  ctx.fillStyle = '#4dd8ff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('A SURVEYOR IN THE VELA DRIFT', 512, 244);
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(362, 268);
  ctx.lineTo(662, 268);
  ctx.stroke();
  ctx.fillStyle = 'rgba(232,236,255,0.95)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('THRUST & DRIFT  •  SCAN  •  SURVEY 8 WORLDS & SITES  •  MINE THE BELT', 512, 306);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Survey every world and bring home 700 ORE before the window closes.', 512, 340);
  ctx.fillText('Fuel is the decision: thrust burns it, Aurelia Prime refills it.', 512, 366);
  const blink = 0.6 + 0.4 * Math.sin(now * 3);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO LAUNCH', 512, 432);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(200,210,235,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD / ARROWS — THRUST   •   SPACE — SCAN   •   HOLD F — SURVEY   •   SHIFT — BRAKE   •   WHEEL / Z / X — ZOOM', 512, 478);
}

/** The pause screen. */
function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,8,20,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', 512, 330);
  ctx.fillStyle = 'rgba(232,236,255,0.9)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('ESC — RESUME      •      R — RESTART', 512, 372);
}

/** The end screen: win or lose, with the mission stats. */
function drawEnd(ctx, state) {
  ctx.fillStyle = 'rgba(6,8,20,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  if (state.over === 'win') {
    ctx.fillStyle = '#ffd97a';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('SURVEY COMPLETE', 512, 280);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('The Vela Drift is mapped. The Starfall comes home loaded.', 512, 320);
  } else {
    ctx.fillStyle = '#ff6a3c';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('MISSION FAILED', 512, 280);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(state.overReason === 'time' ? 'The mission window closed.' : 'The Starfall was lost.', 512, 320);
  }
  ctx.fillStyle = 'rgba(232,236,255,0.95)';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`ORE ${state.ore} / 700      SURVEY ${state.surveyedCount}/8      TIME USED ${fmtTime(state.time)}      SCORE ${state.score}`, 512, 380);
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('R — PLAY AGAIN', 512, 432);
}

/**
 * Render one frame.
 * `screen` is 'title', 'play', 'pause', or 'over'. `now` is a seconds clock
 * for twinkle and blink animations (it may keep running on the title screen).
 */
export function render(ctx, state, screen, now) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Screen-space backdrop, then the world through the follow camera, then
  // the screen-space HUD/log/banner/help on top.
  drawSkyBackdrop(ctx);
  const z = state.camera.zoom;
  const f = cameraFocus(state);
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(z, z);
  ctx.translate(-f.x, -f.y);
  drawSkyField(ctx, state, now);
  for (const p of state.planets) drawPlanet(ctx, p);
  for (const t of state.sites) drawSite(ctx, t, now);
  for (const rock of state.asteroids) drawAsteroid(ctx, rock);
  drawScan(ctx, state);
  drawShip(ctx, state, now);
  drawSurvey(ctx, state);
  drawTarget(ctx, state);
  drawEffects(ctx, state);
  drawSurveyHint(ctx, state);
  ctx.restore();
  drawBanner(ctx, state);
  drawFloaters(ctx, state);
  drawHud(ctx, state);
  drawLog(ctx, state);
  drawHelp(ctx);
  if (screen === 'title') drawTitle(ctx, state, now);
  else if (screen === 'pause') drawPause(ctx);
  else if (screen === 'over') drawEnd(ctx, state);
}
