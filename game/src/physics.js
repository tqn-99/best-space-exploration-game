// Flight and contact. One job: the pure movement maths — thrust and drift,
// planet bounces, mining a rock, the survey hold. No drawing, no state
// ownership. Everything here is deterministic: no unseeded randomness, no wall
// clock, only the fixed step and the seed.
import { ARENA, HARM, QUEST, ROCK, VESSEL } from './config.js';

// Push the ship along the pressed direction. True while the engine burns.
export function applyThrust(s, dt, controls) {
  const ship = s.ship;
  let ax = 0;
  let ay = 0;
  if (controls.up) ay -= 1;
  if (controls.down) ay += 1;
  if (controls.left) ax -= 1;
  if (controls.right) ax += 1;
  const len = Math.hypot(ax, ay);
  let burning = false;
  if (len > 0 && ship.fuel > 0) {
    ax /= len;
    ay /= len;
    ship.vx += ax * VESSEL.thrust * dt;
    ship.vy += ay * VESSEL.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - VESSEL.fuelPerSecond * dt);
    burning = true;
  }
  // Brake: strong damping while Shift is held. A real control, not a cheat.
  if (controls.brake) {
    const k = Math.exp(-VESSEL.brakeStrength * dt);
    ship.vx *= k;
    ship.vy *= k;
  }
  // A whisper of drag, so velocity lingers: drift is the physics, not an effect.
  const drag = Math.exp(-VESSEL.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > VESSEL.topSpeed) {
    ship.vx = (ship.vx / speed) * VESSEL.topSpeed;
    ship.vy = (ship.vy / speed) * VESSEL.topSpeed;
  }
  // The nose chases the velocity, so the ship reads as flying where it goes.
// The turn is rate-limited (not snapped), which is what makes the drift
// feel like flying rather than sliding a cursor.
  if (speed > 24) {
    const want = Math.atan2(ship.vy, ship.vx);
    let diff = want - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const maxTurn = VESSEL.noseTurn * dt;
    ship.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
  }
  ship.thrusting = burning;
  return burning;
}

// Step the position forward and keep the ship inside the play area.
export function integrate(s, dt) {
  const ship = s.ship;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  const m = VESSEL.radius;
  if (ship.x < ARENA.playLeft + m) { ship.x = ARENA.playLeft + m; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > ARENA.playRight - m) { ship.x = ARENA.playRight - m; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < ARENA.playTop + m) { ship.y = ARENA.playTop + m; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > ARENA.playBottom - m) { ship.y = ARENA.playBottom - m; ship.vy = -Math.abs(ship.vy) * 0.5; }
}

// Bounce off worlds. A hard hit costs hull and throws sparks; a gentle touch
// just slides the ship around the world. Returns null, or { sparks } on a hit.
export function bounceOffWorlds(s, dt) {
  const ship = s.ship;
  for (const p of s.planets) {
    const dx = ship.x - p.x;
    const dy = ship.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = p.radius + VESSEL.radius;
    if (d < min && d > 0.001) {
      const nx = dx / d;
      const ny = dy / d;
      const vn = ship.vx * nx + ship.vy * ny;
      ship.x = p.x + nx * min;
      ship.y = p.y + ny * min;
      if (vn < 0) {
        ship.vx -= (1 + HARM.bounce) * vn * nx;
        ship.vy -= (1 + HARM.bounce) * vn * ny;
        const impact = -vn;
        if (impact > HARM.planetHitSpeed) {
          ship.hull = Math.max(0, ship.hull - HARM.planetHitHull);
          const sparks = [];
          for (let i = 0; i < 10; i += 1) {
            const a = (i / 10) * Math.PI * 2 + 0.3;
            sparks.push({
              x: ship.x, y: ship.y,
              vx: Math.cos(a) * 120 + nx * 60, vy: Math.sin(a) * 120 + ny * 60,
              age: 0, life: 0.5, color: '#ffb347', size: 2.5,
            });
          }
          return { sparks };
        }
      }
    }
  }
  return null;
}

// Flying through a rock mines it. Returns the mined rock, or null.
export function collectRock(s) {
  const ship = s.ship;
  for (const a of s.asteroids) {
    if (!a.active) continue;
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < a.radius + VESSEL.radius + 4) {
      a.active = false;
      a.respawn = ROCK.respawnSeconds;
      return { x: a.x, y: a.y, ore: a.ore };
    }
  }
  return null;
}

// The nearest body that can be surveyed right now, or null.
export function nearestSurveyable(s) {
  const ship = s.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of s.planets) {
    if (p.surveyed) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.radius;
    if (d < 46 && d < bestD) { best = p; bestD = d; }
  }
  for (const t of s.sites) {
    if (!t.revealed || t.surveyed) continue;
    const d = Math.hypot(t.x - ship.x, t.y - ship.y) - 26;
    if (d < 46 && d < bestD) { best = t; bestD = d; }
  }
  return best;
}

// Hold F near a world to survey it. Returns { done, target } when the hold
// completes, { target } while holding, or null when nothing is in range.
export function holdSurvey(s, dt, controls) {
  const target = nearestSurveyable(s);
  if (!target) { s.survey = null; return null; }
  if (controls.survey) {
    if (!s.survey || s.survey.target !== target) s.survey = { target, progress: 0 };
    s.survey.progress += dt / QUEST.surveyHold;
    if (s.survey.progress >= 1) {
      s.survey = null;
      return { done: true, target };
    }
    return { target };
  }
  s.survey = null;
  return null;
}

// Where the autopilot should aim: the nearest unsurveyed world, the home
// station when fuel runs low, or the nearest rock when only ore is missing.
export function pickDestination(s) {
  const ship = s.ship;
  const home = s.planets[0];
  if (ship.fuel < 28 && Math.hypot(ship.x - home.x, ship.y - home.y) > home.radius + 30) return home;
  let best = null;
  let bestD = Infinity;
  for (const p of s.planets) {
    if (p.surveyed) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < bestD) { best = p; bestD = d; }
  }
  if (best) return best;
  for (const t of s.sites) {
    if (!t.revealed || t.surveyed) continue;
    const d = Math.hypot(t.x - ship.x, t.y - ship.y);
    if (d < bestD) { best = t; bestD = d; }
  }
  if (best) return best;
  if (s.ore < QUEST.oreGoal) {
    for (const a of s.asteroids) {
      if (!a.active) continue;
      const d = Math.hypot(a.x - ship.x, a.y - ship.y);
      if (d < bestD) { best = a; bestD = d; }
    }
  }
  return best;
}

// Steer the ship toward a point with direct thrust: aim for a velocity that
// points at the target and shrinks as we close in, then brake on arrival.
// `speedCap` lets a slow, scenic flight use the same steering. Returns a
// controls-shaped object the world can step with.
export function steerToward(s, target, speedCap = 300) {
  const ship = s.ship;
  const controls = { up: false, down: false, left: false, right: false, brake: false, scan: false, survey: false };
  if (!target) return controls;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const stop = target.radius !== undefined ? target.radius + 30 : 26;
  if (dist < stop) {
    controls.brake = true;
    // In survey range: hold F.
    if (nearestSurveyable(s)) controls.survey = true;
    return controls;
  }
  const wantSpeed = Math.min(speedCap, 60 + dist * 0.55);
  const wantVx = (dx / dist) * wantSpeed;
  const wantVy = (dy / dist) * wantSpeed;
  const dvx = wantVx - ship.vx;
  const dvy = wantVy - ship.vy;
  if (dvx > 24) controls.right = true;
  if (dvx < -24) controls.left = true;
  if (dvy > 24) controls.down = true;
  if (dvy < -24) controls.up = true;
  return controls;
}
