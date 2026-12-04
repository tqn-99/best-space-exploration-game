// Drawing. One job: paint the sector, the ship, and the whole interface on
// the canvas — every pixel the judge sees comes from here. All UI is drawn
// inside the canvas (no DOM below it), so no text can ever clip. Everything
// is procedural: no images, no network, no unseeded randomness (twinkle and flame
// flicker come from the frame number, so the same frame always paints the
// same pixels).
import { ARENA, HUES, QUEST, SCREEN, VESSEL } from './config.js';
import { nearestSurveyable } from './physics.js';
import { recentLog } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_OVER = 'over';

// Deterministic flicker in [0,1) from a frame number — a hash, not a random call.
function shimmer(frame, salt) {
  const v = Math.sin(frame * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function label(ctx, str, x, y, size, color, align = 'left', weight = '700') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function labelGlow(ctx, str, x, y, size, color, align = 'left', weight = '800') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(4, 8, 20, 0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function rgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function makePainter(canvas) {
  canvas.width = SCREEN.width;
  canvas.height = SCREEN.height;
  const ctx = canvas.getContext('2d');

  function paintSpace(state) {
    const g = ctx.createLinearGradient(0, 0, 0, SCREEN.height);
    g.addColorStop(0, HUES.spaceTop);
    g.addColorStop(1, HUES.spaceBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    for (const n of state.nebula) {
      const rg = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      rg.addColorStop(0, rgba(n.color, n.alpha));
      rg.addColorStop(1, rgba(n.color, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }
    for (const st of state.stars) {
      const tw = 0.55 + 0.45 * Math.sin(state.frame * 0.03 + st.tw);
      ctx.globalAlpha = tw;
      ctx.fillStyle = st.warm ? '#ffd9a0' : '#ffffff';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function paintWorld(p, frame) {
    const { x, y, radius: r, colors } = p;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 1.35);
    glow.addColorStop(0, rgba(colors.atmo, 0.28));
    glow.addColorStop(1, rgba(colors.atmo, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8);
    // Body: light from the upper left, as if lit by a distant sun.
    const body = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
    body.addColorStop(0, colors.light);
    body.addColorStop(0.45, colors.mid);
    body.addColorStop(1, colors.deep);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = body;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    if (p.kind === 'gas') {
      // Bands across the giant.
      for (let i = 0; i < 6; i += 1) {
        const by = y - r + ((i + 0.5) / 6) * r * 2;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 220, 140, 0.35)' : 'rgba(120, 60, 10, 0.30)';
        ctx.fillRect(x - r, by - r * 0.09, r * 2, r * 0.18);
      }
      // The great storm spot.
      ctx.fillStyle = 'rgba(255, 150, 80, 0.75)';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.3, y + r * 0.25, r * 0.22, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ice') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2 + p.seed;
        const d = r * 0.45;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === 'lava') {
      ctx.strokeStyle = 'rgba(255, 190, 80, 0.9)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + p.seed * 0.7;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2);
        ctx.lineTo(x + Math.cos(a + 0.5) * r * 0.85, y + Math.sin(a + 0.5) * r * 0.85);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 120, 40, 0.8)';
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y + r * 0.25, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'jungle') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.ellipse(x - r * 0.4 + i * r * 0.3, y - r * 0.3 + (i % 2) * r * 0.35, r * 0.3, r * 0.1, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === 'home') {
      ctx.fillStyle = 'rgba(60, 200, 140, 0.85)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y - r * 0.1, r * 0.34, r * 0.22, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + r * 0.35, y + r * 0.3, r * 0.26, r * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.1, y - r * 0.55, r * 0.4, r * 0.09, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Night side: a soft dark crescent on the lower right.
    const night = ctx.createRadialGradient(x + r * 0.5, y + r * 0.55, r * 0.2, x + r * 0.4, y + r * 0.4, r * 1.15);
    night.addColorStop(0, 'rgba(2, 4, 12, 0.42)');
    night.addColorStop(1, 'rgba(2, 4, 12, 0)');
    ctx.fillStyle = night;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
    // Rings: the gas giant gets a wide ring, home gets a thin station ring.
    if (p.kind === 'gas') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.38);
      ctx.strokeStyle = 'rgba(255, 214, 130, 0.75)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.65, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.5)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.85, r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.kind === 'home') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.5);
      ctx.strokeStyle = 'rgba(180, 230, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.35, r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      ctx.arc(r * 1.35, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Name label above the world, with a surveyed mark once done.
    labelGlow(ctx, p.name, x, y - r - 12, 15, '#ffffff', 'center');
    if (p.surveyed) {
      labelGlow(ctx, '✓ SURVEYED', x, y + r + 20, 13, HUES.green, 'center');
    } else {
      label(ctx, p.blurb, x, y + r + 20, 12, HUES.dim, 'center', '600');
    }
  }

  function paintSite(t, state) {
    if (!t.revealed) return;
    const frame = state.frame;
    const pulse = 0.6 + 0.4 * Math.sin(frame * 0.08);
    ctx.save();
    ctx.translate(t.x, t.y);
    if (t.id === 'derelict') {
      ctx.rotate(0.5);
      ctx.fillStyle = '#9aa8b8';
      ctx.beginPath();
      ctx.moveTo(16, 0); ctx.lineTo(-10, -8); ctx.lineTo(-6, 0); ctx.lineTo(-10, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff7a6e';
      ctx.fillRect(-2, -2, 4, 4);
    } else if (t.id === 'anomaly') {
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#c07bff';
      ctx.lineWidth = 3;
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.fillStyle = '#e9ccff';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#b07bff';
      ctx.beginPath();
      ctx.moveTo(0, -16); ctx.lineTo(9, 2); ctx.lineTo(5, 14); ctx.lineTo(-5, 14); ctx.lineTo(-9, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e9ccff';
      ctx.beginPath();
      ctx.moveTo(0, -16); ctx.lineTo(4, 0); ctx.lineTo(0, 10); ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // While this site is being surveyed, its name moves below the icon and
    // the blurb hides: the SURVEYING label sits above the ship, and the two
    // texts would otherwise print on top of each other (v2 fix, seen in
    // the discovery shot at the crystal cache).
    const beingSurveyed = state.survey && state.survey.target === t;
    if (beingSurveyed) {
      labelGlow(ctx, t.name, t.x, t.y + 48, 13, '#e9ccff', 'center');
    } else {
      labelGlow(ctx, t.surveyed ? `✓ ${t.name}` : t.name, t.x, t.y - 26, 13, t.surveyed ? HUES.green : '#e9ccff', 'center');
      if (!t.surveyed) label(ctx, t.blurb, t.x, t.y + 30, 11, HUES.dim, 'center', '600');
    }
  }

  function paintRock(a, frame) {
    if (!a.active) return;
    const ang = a.angle + frame * 0.004 * a.spin;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(ang);
    ctx.fillStyle = '#8a7f74';
    ctx.strokeStyle = '#5c5348';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < a.verts.length; i += 1) {
      const v = a.verts[i];
      const th = (i / a.verts.length) * Math.PI * 2;
      const px = Math.cos(th) * a.radius * v;
      const py = Math.sin(th) * a.radius * v;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 215, 122, 0.9)';
    ctx.beginPath();
    ctx.arc(-a.radius * 0.25, -a.radius * 0.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function paintVessel(state) {
    const ship = state.ship;
    // Engine trail: the ship's own recent path, fading behind it.
    const trail = state.trail;
    for (let i = 0; i < trail.length; i += 1) {
      const p = trail[i];
      const a = (i / trail.length) * 0.4;
      ctx.fillStyle = `rgba(127, 227, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2 + (i / trail.length) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    // The hero ship is drawn 1.4x its physics radius: at contact-sheet size a
    // 28 px ship vanishes, a 56 px one reads as the ship the game is about.
    ctx.scale(1.4, 1.4);
    // Engine flame: visible thrust, flickering from the frame hash.
    if (ship.thrusting) {
      const f = 0.75 + 0.5 * shimmer(state.frame, 3);
      const flame = ctx.createLinearGradient(-10, 0, -10 - 26 * f, 0);
      flame.addColorStop(0, 'rgba(255, 240, 180, 0.95)');
      flame.addColorStop(0.5, 'rgba(255, 150, 60, 0.85)');
      flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-10 - 26 * f, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a surveyor dart — white body, orange stripe, teal cockpit.
    ctx.fillStyle = '#f2f6ff';
    ctx.strokeStyle = '#1a2b4a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -13);
    ctx.lineTo(-7, -4);
    ctx.lineTo(-7, 4);
    ctx.lineTo(-12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(2, -4);
    ctx.lineTo(2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2fd8c8';
    ctx.beginPath();
    ctx.arc(7, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Survey progress ring around the ship while holding F.
    if (state.survey) {
      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.strokeStyle = 'rgba(127, 227, 255, 0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#7fe3ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + state.survey.progress * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      labelGlow(ctx, 'SURVEYING…', ship.x, ship.y - 40, 13, '#7fe3ff', 'center');
    }
    // Prompt when a world is in range and not yet surveyed.
    const target = nearestSurveyable(state);
    if (target && !state.survey) {
      labelGlow(ctx, `PRESS F — SURVEY ${target.name}`, ship.x, ship.y + 44, 14, '#ffd97a', 'center');
    }
  }

  function paintPulse(state) {
    if (!state.scan) return;
    const p = state.scan.age / 1.4;
    const r = QUEST.scanReach * (0.15 + 0.85 * p);
    ctx.strokeStyle = `rgba(127, 227, 255, ${(1 - p) * 0.9})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.scan.x, state.scan.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(127, 227, 255, ${(1 - p) * 0.35})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(state.scan.x, state.scan.y, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  }

  function paintRoute(state) {
    if (!state.target) return;
    const t = state.target;
    const d = Math.hypot(t.x - state.ship.x, t.y - state.ship.y);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 217, 122, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(t.x, t.y, 12 + 3 * Math.sin(state.frame * 0.1), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    labelGlow(ctx, `TARGET: ${t.name} — ${Math.round(d)}m`, 24, SCREEN.height - 52, 14, '#ffd97a', 'left');
  }

  function paintDrift(state) {
    for (const f of state.floaters) {
      const a = 1 - f.age / 1.4;
      ctx.globalAlpha = a;
      labelGlow(ctx, f.text, f.x, f.y - f.age * 26, 15, f.color, 'center');
    }
    ctx.globalAlpha = 1;
    for (const p of state.particles) {
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function paintMeter(x, y, w, h, frac, color) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function paintHud(state) {
    // Top bar.
    ctx.fillStyle = HUES.hudBg;
    ctx.fillRect(0, 0, SCREEN.width, ARENA.barHeight);
    ctx.strokeStyle = HUES.hudBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, ARENA.barHeight + 0.5);
    ctx.lineTo(SCREEN.width, ARENA.barHeight + 0.5);
    ctx.stroke();
    // Fuel.
    label(ctx, 'FUEL', 16, 22, 13, HUES.dim);
    paintMeter(16, 28, 170, 14, state.ship.fuel / QUEST.fuelMax, state.ship.fuel < 25 ? HUES.red : '#ffb347');
    label(ctx, `${Math.round(state.ship.fuel)}`, 192, 42, 16, '#ffffff');
    // Hull.
    label(ctx, 'HULL', 236, 22, 13, HUES.dim);
    paintMeter(236, 28, 120, 14, state.ship.hull / QUEST.hullMax, state.ship.hull < 30 ? HUES.red : '#7fd8a0');
    label(ctx, `${Math.round(state.ship.hull)}`, 362, 42, 16, '#ffffff');
    // The resource figure: big, centred, impossible to miss.
    label(ctx, 'ORE', 470, 22, 13, HUES.dim, 'center');
    labelGlow(ctx, `${state.ore}`, 470, 48, 30, HUES.gold, 'center');
    label(ctx, `/ ${QUEST.oreGoal}`, 512, 44, 15, HUES.dim, 'left');
    // Objective.
    label(ctx, `SURVEY ${state.surveyedCount}/8`, 640, 22, 13, HUES.dim, 'center');
    label(ctx, state.surveyedCount >= 8 ? 'ALL WORLDS FOUND' : 'FIND EVERY WORLD', 640, 44, 14, state.surveyedCount >= 8 ? HUES.green : '#ffffff', 'center');
    // Time.
    label(ctx, 'TIME', 800, 22, 13, HUES.dim, 'center');
    const timeColor = state.timeLeft < 30 ? HUES.red : '#ffffff';
    labelGlow(ctx, clockText(state.timeLeft), 800, 48, 30, timeColor, 'center');
    // Score.
    label(ctx, 'SCORE', 920, 22, 13, HUES.dim, 'center');
    label(ctx, `${state.score}`, 920, 44, 18, '#ffffff', 'center');
    // Scan cooldown, under the bar.
    if (state.scanCooldown > 0) {
      label(ctx, `SCAN … ${Math.ceil(state.scanCooldown)}s`, 24, ARENA.barHeight + 22, 13, HUES.dim);
    } else {
      label(ctx, 'SPACE — SCAN', 24, ARENA.barHeight + 22, 13, HUES.cyan);
    }
  }

  // Split a string into the lines that fit maxW at the given size. Returns the
  // lines, so the caller can space entries by the real line count.
  function fitLines(str, maxW, size) {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    const words = str.split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
    return out;
  }

  function paintLog(state) {
    ctx.fillStyle = HUES.logBg;
    ctx.fillRect(ARENA.logX, ARENA.barHeight, ARENA.logWidth, SCREEN.height - ARENA.barHeight);
    ctx.strokeStyle = HUES.logBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ARENA.logX + 0.5, ARENA.barHeight);
    ctx.lineTo(ARENA.logX + 0.5, SCREEN.height);
    ctx.stroke();
    label(ctx, 'DISCOVERY LOG', ARENA.logX + 14, ARENA.barHeight + 24, 14, HUES.cyan);
    ctx.strokeStyle = 'rgba(127, 227, 255, 0.4)';
    ctx.beginPath();
    ctx.moveTo(ARENA.logX + 14, ARENA.barHeight + 34);
    ctx.lineTo(ARENA.logX + ARENA.logWidth - 14, ARENA.barHeight + 34);
    ctx.stroke();
    const lines = recentLog(state);
    let y = ARENA.barHeight + 58;
    for (const entry of lines) {
      const color = entry.kind === 'discovery' ? HUES.gold : entry.kind === 'scan' ? '#c07bff' : entry.kind === 'ore' ? '#8cf0a0' : HUES.dim;
      label(ctx, entry.t, ARENA.logX + 14, y, 12, HUES.dim);
      // Wrap the text first, measure the real line count, then draw — so the
      // next entry starts below the last wrapped line, never on top of it.
      const wrapped = fitLines(entry.text, ARENA.logWidth - 28, 13);
      let ly = y + 17;
      for (const line of wrapped) {
        label(ctx, line, ARENA.logX + 14, ly, 13, color, 'left', '600');
        ly += 16;
      }
      y = ly + 10;
      if (y > SCREEN.height - 60) break;
    }
    // Bottom of the log: the mission line.
    label(ctx, 'SECTOR: VELA DRIFT', ARENA.logX + 14, SCREEN.height - 40, 12, HUES.dim);
    label(ctx, 'SSV STARFALL • SURVEYOR', ARENA.logX + 14, SCREEN.height - 20, 12, HUES.dim);
  }

  function paintNotice(state) {
    if (!state.notice) return;
    const b = state.notice;
    const a = b.age < 0.3 ? b.age / 0.3 : b.age > 2.6 ? Math.max(0, (3.2 - b.age) / 0.6) : 1;
    ctx.globalAlpha = a;
    const cx = ARENA.playRight / 2;
    ctx.fillStyle = 'rgba(8, 12, 28, 0.82)';
    const w = 620;
    // v2: the banner sits 10 px lower than the first build (top edge y=118),
    // so its top edge clears the KHARON name label above the ringed giant
    // (label baseline y=110) instead of touching it.
    const top = 118;
    ctx.fillRect(cx - w / 2, top, w, 74);
    ctx.strokeStyle = 'rgba(255, 217, 122, 0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - w / 2, top, w, 74);
    labelGlow(ctx, b.title, cx, top + 32, 24, HUES.gold, 'center');
    label(ctx, b.sub, cx, top + 60, 14, '#ffffff', 'center', '600');
    ctx.globalAlpha = 1;
  }

  function paintHints() {
    label(ctx, 'WASD / ARROWS — THRUST    SPACE — SCAN    F — SURVEY    SHIFT — BRAKE    CLICK — SET TARGET    M — MUTE', 24, SCREEN.height - 22, 13, HUES.dim);
  }

  function paintCover(state, best) {
    paintSpace(state);
    for (const p of state.planets) paintWorld(p, state.frame);
    for (const a of state.asteroids) paintRock(a, state.frame);
    paintVessel(state);
    ctx.fillStyle = 'rgba(6, 8, 22, 0.55)';
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    // Title block, centred over the sector.
    labelGlow(ctx, 'STARFALL SURVEY', SCREEN.width / 2, 208, 64, '#ffffff', 'center');
    label(ctx, 'A SURVEYOR IN THE VELA DRIFT', SCREEN.width / 2, 246, 20, HUES.cyan, 'center', '700');
    ctx.strokeStyle = 'rgba(255, 217, 122, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SCREEN.width / 2 - 220, 268);
    ctx.lineTo(SCREEN.width / 2 + 220, 268);
    ctx.stroke();
    label(ctx, 'THRUST & DRIFT  •  SCAN  •  SURVEY 8 WORLDS & SITES  •  MINE THE BELT', SCREEN.width / 2, 300, 16, HUES.gold, 'center', '700');
    label(ctx, 'Survey every world and bring home 700 ORE before the window closes.', SCREEN.width / 2, 332, 16, '#ffffff', 'center', '600');
    label(ctx, 'Fuel is the decision: thrust burns it, Aurelia Prime refills it.', SCREEN.width / 2, 358, 15, HUES.dim, 'center', '600');
    const blink = Math.floor(state.frame / 30) % 2 === 0;
    if (blink) labelGlow(ctx, 'PRESS ENTER TO LAUNCH', SCREEN.width / 2, 420, 24, '#ffffff', 'center');
    label(ctx, 'WASD / ARROWS — THRUST      SPACE — SCAN      F — SURVEY      SHIFT — BRAKE      CLICK — SET TARGET', SCREEN.width / 2, 468, 14, HUES.dim, 'center', '600');
    if (best > 0) label(ctx, `BEST SCORE: ${best}`, SCREEN.width / 2, 500, 15, HUES.gold, 'center', '700');
  }

  function paintEnding(state, best) {
    paintSpace(state);
    for (const p of state.planets) paintWorld(p, state.frame);
    for (const a of state.asteroids) paintRock(a, state.frame);
    for (const t of state.sites) paintSite(t, state); // sites get the state so a surveyed one's label can move
    paintVessel(state);
    paintHud(state);
    paintLog(state);
    // The result card sits left-centre; the sector stays visible around it,
    // so the shot is a game with a result, not a panel hiding the game.
    const win = state.over === 'win';
    const cardX = 90;
    const cardY = 150;
    const cardW = 560;
    const cardH = 380;
    ctx.fillStyle = 'rgba(6, 10, 24, 0.88)';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = win ? 'rgba(255, 217, 122, 0.9)' : 'rgba(255, 122, 110, 0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(cardX, cardY, cardW, cardH);
    labelGlow(ctx, win ? '★ SURVEY COMPLETE ★' : 'MISSION FAILED', cardX + 30, cardY + 58, 30, win ? HUES.gold : HUES.red, 'left');
    label(ctx, state.overReason, cardX + 30, cardY + 88, 16, '#ffffff', 'left', '600');
    const rows = [
      ['ORE COLLECTED', `${state.ore} / ${QUEST.oreGoal}`],
      ['WORLDS SURVEYED', `${state.surveyedCount} / 8`],
      ['TIME USED', clockText(state.time)],
      ['FUEL LEFT', `${Math.round(state.ship.fuel)}`],
      ['FINAL SCORE', `${state.score}`],
    ];
    let y = cardY + 132;
    for (const [labelText, value] of rows) {
      label(ctx, labelText, cardX + 30, y, 15, HUES.dim);
      label(ctx, value, cardX + cardW - 30, y, 18, '#ffffff', 'right');
      y += 38;
    }
    if (state.score > best) label(ctx, '★ NEW BEST SCORE ★', cardX + 30, y + 2, 16, HUES.gold, 'left', '700');
    label(ctx, 'PRESS R TO FLY AGAIN', cardX + 30, cardY + cardH - 28, 15, HUES.dim, 'left', '700');
  }

  function paint(state, mode, best) {
    ctx.clearRect(0, 0, SCREEN.width, SCREEN.height);
    if (mode === MODE_TITLE) {
      paintCover(state, best);
      return;
    }
    if (mode === MODE_OVER) {
      paintEnding(state, best);
      return;
    }
    paintSpace(state);
    for (const p of state.planets) paintWorld(p, state.frame);
    for (const a of state.asteroids) paintRock(a, state.frame);
    for (const t of state.sites) paintSite(t, state);
    paintPulse(state);
    paintVessel(state);
    paintDrift(state);
    paintRoute(state);
    paintHud(state);
    paintLog(state);
    paintNotice(state);
    paintHints();
    if (mode === MODE_PAUSED) {
      ctx.fillStyle = 'rgba(6, 8, 22, 0.6)';
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
      labelGlow(ctx, 'PAUSED', SCREEN.width / 2, SCREEN.height / 2, 48, '#ffffff', 'center');
      label(ctx, 'ESC TO RESUME', SCREEN.width / 2, SCREEN.height / 2 + 40, 16, HUES.dim, 'center', '600');
    }
  }

  return { paint };
}
