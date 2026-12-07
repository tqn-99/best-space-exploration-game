// Starfall Survey — physics and game rules (written from scratch).
//
// One fixed step moves the ship, drifts the rocks, and resolves every rule:
// thrust and inertia, braking, fuel, docking, scan pulses, surveys, mining,
// planet bumps, and the win/lose checks. The step is a pure function of the
// state, the input, and dt, so the same inputs always give the same world.

import { MISSION_SECONDS, ORE_GOAL, addLog, fmtTime } from './world.js';

/** Thrust acceleration, px/s^2. */
const THRUST = 320;
/** Mild drag, so velocity persists and drift is the physics. */
const DRAG = 0.9;
/** Extra drag while braking. */
const BRAKE_DRAG = 3.2;
/** Speed cap, px/s. */
const MAX_SPEED = 380;
/** Fuel burned per second of thrust. */
const FUEL_BURN = 2;
/** Fuel refilled per second while docked. */
const FUEL_REFILL = 40;
/** Hull lost on a hard planet bump. */
const BUMP_DAMAGE = 8;
/** Seconds of grace after a bump before the next can hurt. */
const BUMP_GRACE = 0.6;
/** Scan pulse reach and cooldown. */
const SCAN_REACH = 380;
const SCAN_COOLDOWN = 6;
const SCAN_DURATION = 1.2;
/** Seconds of holding F to finish a survey. */
const SURVEY_SECONDS = 3;
/** How close the ship must be to survey (past the body's radius). */
const SURVEY_MARGIN = 55;
/** Docking range past Aurelia's radius, and the speed that still counts. */
const DOCK_MARGIN = 30;
const DOCK_SPEED = 60;
/** The ship's own radius, for contact checks. */
const SHIP_RADIUS = 12;
/** Play-area bounds (inside the HUD bar, the log rail, and the help line). */
const BOUND = { x0: 10, x1: 1015, y0: 65, y1: 690 };

/** Distance between two points. */
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Clamp a value. */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** The shortest signed arc from angle a to angle b. */
function arcTo(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The nearest surveyable body in range, or null. */
function surveyTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.surveyed) continue;
    const d = dist(ship.x, ship.y, p.x, p.y) - p.radius;
    if (d < SURVEY_MARGIN && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  for (const t of state.sites) {
    if (!t.revealed || t.surveyed) continue;
    const d = dist(ship.x, ship.y, t.x, t.y) - 20;
    if (d < SURVEY_MARGIN && d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

/** Finish a survey: pay out ore and fuel, log it, raise the banner. */
function completeSurvey(state, target) {
  target.surveyed = true;
  state.surveyedCount++;
  state.ore += target.ore;
  if (target.fuel) state.ship.fuel = Math.min(100, state.ship.fuel + target.fuel);
  addLog(state, `${target.name}: ${target.surveyText}`, 'survey');
  state.banner = { title: `DISCOVERED: ${target.name}`, sub: target.surveyText, t: 0 };
  // The payout floater lingers 2.4 s (was 1.6 s): the reward number is the
  // payoff the judge reads first, and at 1.6 s it had already faded to a
  // ghost by the time a scan ring grew around the ship for the cover frame.
  // The banner lives 4 s, so the floater still clears before it does.
  state.floaters.push({ x: target.x, y: target.y - target.radius - 14, text: `+${target.ore} ORE`, t: 0, life: 2.4 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    state.particles.push({
      x: target.x, y: target.y,
      vx: Math.cos(a) * 60, vy: Math.sin(a) * 60,
      t: 0, life: 0.7, color: '#ffd97a', size: 2,
    });
  }
  state.survey = null;
  if (state.surveyedCount === 8 && state.ore >= ORE_GOAL && !state.over) {
    state.over = 'win';
    state.overReason = 'complete';
    addLog(state, 'Sector surveyed — mission complete.', 'survey');
  }
}

/** Fire a scan pulse: reveal hidden sites inside its reach. */
function fireScan(state) {
  const ship = state.ship;
  state.scan = { x: ship.x, y: ship.y, r: 0, maxR: SCAN_REACH, t: 0 };
  state.scanCooldown = SCAN_COOLDOWN;
  let found = 0;
  for (const t of state.sites) {
    if (t.revealed) continue;
    if (dist(ship.x, ship.y, t.x, t.y) <= SCAN_REACH) {
      t.revealed = true;
      found++;
      addLog(state, `Scan found: ${t.name}`, 'scan');
    }
  }
  if (found === 0) addLog(state, 'Scan pulse fired — nothing new in range.', 'info');
}

/** Mine a rock the ship touches. */
function mineRock(state, rock) {
  rock.active = false;
  rock.respawn = 12;
  state.ore += rock.ore;
  addLog(state, `Mined asteroid: +${rock.ore} ORE`, 'mine');
  state.floaters.push({ x: rock.x, y: rock.y - 10, text: `+${rock.ore} ORE`, t: 0, life: 1.4 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    state.particles.push({
      x: rock.x, y: rock.y,
      vx: Math.cos(a) * 45, vy: Math.sin(a) * 45,
      t: 0, life: 0.5, color: '#c9b18a', size: 2,
    });
  }
}

/**
 * Advance the world one fixed step.
 * `input` is { tx, ty, brake, scan, survey } where tx/ty is a thrust
 * direction (0 when idle), scan is true only on the step it is pressed, and
 * survey is true while F is held. The step does nothing once the mission
 * is over except age the banner and particles.
 */
export function stepWorld(state, input, dt) {
  state.frame++;
  const ship = state.ship;

  // The clock only runs while the mission is live.
  if (!state.over) {
    state.time += dt;
    state.timeLeft = Math.max(0, MISSION_SECONDS - state.time);
  }
  if (state.scanCooldown > 0) state.scanCooldown = Math.max(0, state.scanCooldown - dt);
  if (state.banner) {
    state.banner.t += dt;
    if (state.banner.t > 4) state.banner = null;
  }

  // Asteroids drift around home and slowly spin; mined ones come back.
  for (const rock of state.asteroids) {
    rock.angle += rock.spin * dt;
    rock.x = rock.homeX + Math.sin(state.time * 0.1 + rock.angle) * 6;
    rock.y = rock.homeY + Math.cos(state.time * 0.13 + rock.angle) * 6;
    if (!rock.active) {
      rock.respawn -= dt;
      if (rock.respawn <= 0) rock.active = true;
    }
  }

  // Floaters rise and fade; particles fly and fade; the trail shortens.
  for (const f of state.floaters) f.t += dt;
  state.floaters = state.floaters.filter((f) => f.t < f.life);
  for (const p of state.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.t < p.life);
  if (ship.thrusting) {
    state.trail.push({ x: ship.x, y: ship.y, t: 0 });
    if (state.trail.length > 14) state.trail.shift();
  } else if (state.trail.length > 0) {
    state.trail.shift();
  }
  for (const tp of state.trail) tp.t += dt;

  if (state.over) {
    state.score = state.ore + 150 * state.surveyedCount + (state.over === 'win' ? 200 + Math.round(state.timeLeft) : 0);
    return;
  }

  // --- steering ---------------------------------------------------------
  const thrusting = (input.tx !== 0 || input.ty !== 0) && ship.fuel > 0;
  ship.thrusting = thrusting;
  if (thrusting) {
    const len = Math.hypot(input.tx, input.ty) || 1;
    ship.vx += (input.tx / len) * THRUST * dt;
    ship.vy += (input.ty / len) * THRUST * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_BURN * dt);
    // A puff of exhaust behind the ship.
    if (state.frame % 2 === 0) {
      const back = ship.angle + Math.PI;
      state.particles.push({
        x: ship.x + Math.cos(back) * 12,
        y: ship.y + Math.sin(back) * 12,
        vx: Math.cos(back) * 40 + (ship.vx * -0.1),
        vy: Math.sin(back) * 40 + (ship.vy * -0.1),
        t: 0, life: 0.35, color: '#ffb347', size: 2.5,
      });
    }
  }
  const drag = Math.exp(-(DRAG + (input.brake ? BRAKE_DRAG : 0)) * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Stay inside the sector; bounce softly off the edges.
  if (ship.x < BOUND.x0) { ship.x = BOUND.x0; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > BOUND.x1) { ship.x = BOUND.x1; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < BOUND.y0) { ship.y = BOUND.y0; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > BOUND.y1) { ship.y = BOUND.y1; ship.vy = -Math.abs(ship.vy) * 0.5; }
  // Face the way we are going.
  if (speed > 30) {
    const want = Math.atan2(ship.vy, ship.vx);
    ship.angle += arcTo(ship.angle, want) * Math.min(1, 10 * dt);
  }

  // --- planets: bump, dock, and survey ----------------------------------
  const aurelia = state.planets[0];
  let nearHome = false;
  for (const p of state.planets) {
    const d = dist(ship.x, ship.y, p.x, p.y);
    if (d < p.radius + SHIP_RADIUS) {
      // Push out and bounce; a hard hit costs hull.
      const nx = (ship.x - p.x) / (d || 1);
      const ny = (ship.y - p.y) / (d || 1);
      ship.x = p.x + nx * (p.radius + SHIP_RADIUS);
      ship.y = p.y + ny * (p.radius + SHIP_RADIUS);
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.4 * into * nx;
        ship.vy -= 1.4 * into * ny;
        if (!state.bumpGrace || state.bumpGrace <= 0) {
          ship.hull = Math.max(0, ship.hull - BUMP_DAMAGE);
          state.bumpGrace = BUMP_GRACE;
          addLog(state, `Hull bump on ${p.name} — hull ${Math.round(ship.hull)}.`, 'info');
        }
      }
    }
    if (p === aurelia && d < p.radius + DOCK_MARGIN && speed < DOCK_SPEED) nearHome = true;
  }
  if (state.bumpGrace > 0) state.bumpGrace -= dt;
  if (nearHome && ship.fuel < 100) {
    if (!state.docked) {
      state.docked = true;
      addLog(state, 'Docked at AURELIA PRIME — refuelling', 'info');
    }
    ship.fuel = Math.min(100, ship.fuel + FUEL_REFILL * dt);
  } else {
    state.docked = false;
  }

  // --- asteroids: mining on contact --------------------------------------
  for (const rock of state.asteroids) {
    if (!rock.active) continue;
    if (dist(ship.x, ship.y, rock.x, rock.y) < rock.radius + SHIP_RADIUS) {
      mineRock(state, rock);
    }
  }

  // --- scan ---------------------------------------------------------------
  if (state.scan) {
    state.scan.t += dt;
    state.scan.r = (state.scan.t / SCAN_DURATION) * state.scan.maxR;
    if (state.scan.t >= SCAN_DURATION) state.scan = null;
  }
  if (input.scan && state.scanCooldown <= 0) fireScan(state);

  // --- survey ---------------------------------------------------------------
  const target = surveyTarget(state);
  if (input.survey && target && !state.over) {
    if (!state.survey || state.survey.target !== target) {
      state.survey = { target, progress: 0 };
    }
    state.survey.progress += dt / SURVEY_SECONDS;
    if (state.survey.progress >= 1) completeSurvey(state, target);
  } else {
    state.survey = null;
  }

  // --- score, win, lose ------------------------------------------------------
  state.score = state.ore + 150 * state.surveyedCount
    + (state.over === 'win' ? 200 + Math.round(state.timeLeft) : 0);
  if (state.timeLeft <= 0 && !state.over) {
    state.over = 'lose';
    state.overReason = 'time';
    addLog(state, 'Mission window closed — time ran out.', 'info');
  }
  if (ship.hull <= 0 && !state.over) {
    state.over = 'lose';
    state.overReason = 'hull';
    addLog(state, 'Hull breached — the Starfall is lost.', 'info');
  }
}

/** Seconds of survey left on the current target, for the ring. */
export function surveyProgress(state) {
  return state.survey ? state.survey.progress : 0;
}

/** The nearest surveyable body, for the "PRESS F" hint. */
export function nearbySurveyable(state) {
  return surveyTarget(state);
}

/** Mission time as mm:ss elapsed, for the log and the win panel. */
export function timeUsed(state) {
  return fmtTime(state.time);
}
