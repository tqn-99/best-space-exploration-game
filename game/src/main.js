// Starfall Survey — entry point (written from scratch).
//
// Wires the world, physics, input, and renderer together: a fixed-step loop,
// title / play / pause / over screens, a tiny WebAudio beeper (M mutes),
// click-to-navigate, and a deterministic autopilot that stages the four
// screenshots (?shot=cover|scan|discovery|complete). For staged shots the
// animation clock is the mission clock, so the same shot always paints the
// same pixels.

import { createWorld } from './world.js';
import { stepWorld } from './physics.js';
import { render, VIEW_W, VIEW_H, ZOOM_MIN, ZOOM_MAX, ZOOM_STEP, screenToWorld } from './render.js';
import { createInput, seekSteering, parkPoint } from './input.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const SEED = Number(params.get('seed') || 1);
const SHOT = params.get('shot') || '';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

let world = createWorld(SEED);
let state = world.state;
let screen = SHOT ? 'play' : 'title';
let frozen = false;
let muted = false;

/** The input device. */
const input = createInput(canvas);

/** A tiny beeper. Silent when muted or when audio is unavailable. */
let audioCtx = null;
function beep(freq, dur, type = 'sine', vol = 0.12, when = 0) {
  if (muted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  } catch (e) {
    // Headless or no audio device: stay silent.
  }
}
function soundScan() { beep(620, 0.18, 'sine', 0.1); beep(930, 0.22, 'sine', 0.08, 0.09); }
function soundSurvey() { beep(523, 0.12, 'sine', 0.12); beep(659, 0.12, 'sine', 0.12, 0.1); beep(784, 0.2, 'sine', 0.12, 0.2); }
function soundMine() { beep(880, 0.06, 'triangle', 0.08); }
function soundWin() { [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.25, 'sine', 0.12, i * 0.14)); }
function soundLose() { beep(220, 0.5, 'sawtooth', 0.08); beep(165, 0.6, 'sawtooth', 0.08, 0.2); }

/** Find a surveyable body by id (planet or site). */
function findTarget(id) {
  return state.planets.find((p) => p.id === id) || state.sites.find((t) => t.id === id) || null;
}

/** A park point above a body, close enough to survey from. */
function parkFor(body) {
  const distance = (body.radius || 20) + 45;
  const p = parkPoint(body, distance, -Math.PI / 2);
  // Keep the park point inside the play area: a target near the top edge
  // (Thalea) would otherwise put the park point above the ceiling, where
  // the ship can never reach it and keeps bouncing off the planet.
  p.x = Math.min(1000, Math.max(20, p.x));
  p.y = Math.min(680, Math.max(75, p.y));
  return p;
}

// ---------------------------------------------------------------------------
// Autopilot: a list of steps that plays the game for a staged screenshot.
// ---------------------------------------------------------------------------

/**
 * Build the step list for a shot. Step kinds:
 *  fly     { x, y, arrive, cruise } — steer to a point, settle, done.
 *  survey  { id } — fly to the body's park point, hold F until surveyed.
 *  scan    {} — press Space once (waits for the cooldown first).
 *  surveyScan { id } — survey, but fire a scan 1s in and finish at 1.6s.
 *  mine    { cx, cy, count } — mine `count` rocks near a cluster centre.
 *  wait    { steps } — idle.
 *  ready   {} — signal the shot is ready and freeze the world.
 */
function buildPlan(shot) {
  const C2 = { cx: 515, cy: 385 };
  const C1 = { cx: 290, cy: 185 };
  const C3 = { cx: 730, cy: 615 };
  if (shot === 'cover') {
    return [
      { k: 'survey', id: 'aurelia' },
      { k: 'scan' },
      { k: 'survey', id: 'pyra' },
      { k: 'mine', ...C2, count: 4 },
      { k: 'survey', id: 'kharon' },
      { k: 'wait', steps: 30 },
      { k: 'ready' },
    ];
  }
  if (shot === 'scan') {
    return [
      { k: 'survey', id: 'aurelia' },
      { k: 'surveyScan', id: 'pyra' },
      { k: 'ready' },
    ];
  }
  if (shot === 'discovery') {
    return [
      { k: 'survey', id: 'aurelia' },
      { k: 'scan' },
      { k: 'survey', id: 'pyra' },
      { k: 'mine', ...C2, count: 3 },
      { k: 'survey', id: 'kharon' },
      { k: 'survey', id: 'thalea' },
      { k: 'survey', id: 'vesk' },
      { k: 'scan' },
      { k: 'survey', id: 'crystal' },
      { k: 'wait', steps: 30 },
      { k: 'ready' },
    ];
  }
  // complete: all eight surveys plus enough mining to clear 700 ORE.
  // A slow, exploratory pace: more belt mining, a leisurely cruise, and a
  // long deep-scan pause mid-mission, so the win screen shows a long
  // playthrough (~2:00).
  return [
    { k: 'survey', id: 'aurelia' },
    { k: 'scan' },
    { k: 'mine', ...C1, count: 6 },
    { k: 'survey', id: 'derelict' },
    { k: 'survey', id: 'pyra' },
    { k: 'scan' },
    { k: 'survey', id: 'crystal' },
    { k: 'wait', steps: 2700 },
    { k: 'mine', ...C2, count: 6 },
    { k: 'survey', id: 'kharon' },
    { k: 'survey', id: 'thalea' },
    { k: 'scan' },
    { k: 'survey', id: 'anomaly' },
    { k: 'mine', ...C3, count: 6 },
    { k: 'survey', id: 'vesk' },
    { k: 'wait', steps: 60 },
    { k: 'ready' },
  ];
}

/** The autopilot interpreter. */
class Autopilot {
  constructor(steps, cruise = 320) {
    this.steps = steps;
    this.cruise = cruise;
    this.i = 0;
    this.t = 0; // steps spent on the current step
    this.holdT = 0; // steps F has been held in a surveyScan
    this.scanSent = false;
    this.mineList = null;
    this.surveyPhase = 0; // 0 = stage above, 1 = descend, 2 = hold F
    this.done = false;
  }

  /** The nearest active rock to a point, from a list. */
  nearestRock(list, from) {
    let best = null;
    let bestD = Infinity;
    for (const rock of list) {
      if (!rock.active) continue;
      const d = Math.hypot(rock.x - from.x, rock.y - from.y);
      if (d < bestD) {
        bestD = d;
        best = rock;
      }
    }
    return best;
  }

  /** Advance to the next step, clearing per-step state. */
  next() {
    this.i++;
    this.t = 0;
    this.holdT = 0;
    this.scanSent = false;
    this.mineList = null;
    this.surveyPhase = 0;
  }

  /** One frame of autopilot input. Returns null when the plan is done. */
  update() {
    if (this.done || this.i >= this.steps.length) return null;
    const step = this.steps[this.i];
    this.t++;
    const ship = state.ship;
    const idle = { tx: 0, ty: 0, brake: false, scan: false, survey: false };

    // A step that runs too long is skipped, so a stuck plan still finishes.
    const TIMEOUT = 3600;
    if (this.t > TIMEOUT) {
      this.next();
      return idle;
    }

    if (step.k === 'fly') {
      const s = seekSteering(ship, { x: step.x, y: step.y }, step.arrive || 25, this.cruise);
      const d = Math.hypot(step.x - ship.x, step.y - ship.y);
      const speed = Math.hypot(ship.vx, ship.vy);
      if (d < (step.arrive || 25) && speed < 60) {
        this.next();
      }
      return { tx: s.tx, ty: s.ty, brake: s.brake, scan: false, survey: false };
    }

    if (step.k === 'survey' || step.k === 'surveyScan') {
      const target = findTarget(step.id);
      if (!target || target.surveyed) {
        this.next();
        return idle;
      }
      const park = parkFor(target);
      const speed = Math.hypot(ship.vx, ship.vy);
      // Phase 0: get directly above the target, well clear of the body, so
      // the descent is radial and never grazes the planet's edge.
      if (this.surveyPhase === 0) {
        const stage = { x: target.x, y: target.y - ((target.radius || 20) + 130) };
        const dStage = Math.hypot(stage.x - ship.x, stage.y - ship.y);
        const alreadyAbove = Math.abs(ship.x - target.x) < 70 && ship.y < target.y - (target.radius || 20);
        if (dStage < 35 || alreadyAbove) {
          this.surveyPhase = 1;
        } else {
          const s = seekSteering(ship, stage, 35, this.cruise);
          return { tx: s.tx, ty: s.ty, brake: s.brake, scan: false, survey: false };
        }
      }
      // Phase 1: descend vertically to the park point and come to a stop.
      if (this.surveyPhase === 1) {
        const dPark = Math.hypot(park.x - ship.x, park.y - ship.y);
        if (dPark < 20 && speed < 25) {
          this.surveyPhase = 2;
        } else {
          const s = seekSteering(ship, park, 20, this.cruise);
          return { tx: s.tx, ty: s.ty, brake: s.brake, scan: false, survey: false };
        }
      }
      // Phase 2: parked and still — hold F until the survey completes.
      // For surveyScan, fire a scan 1s in and finish at 1.6s.
      this.holdT++;
      let scan = false;
      if (step.k === 'surveyScan') {
        if (this.holdT === 60 && !this.scanSent) {
          scan = true;
          this.scanSent = true;
        }
        if (this.holdT >= 96) {
          this.next();
          return { tx: 0, ty: 0, brake: true, scan, survey: true };
        }
      }
      return { tx: 0, ty: 0, brake: true, scan, survey: true };
    }

    if (step.k === 'scan') {
      if (state.scanCooldown <= 0) {
        this.next();
        return { tx: 0, ty: 0, brake: true, scan: true, survey: false };
      }
      return { tx: 0, ty: 0, brake: true, scan: false, survey: false };
    }

    if (step.k === 'mine') {
      if (!this.mineList) {
        const near = state.asteroids.filter(
          (r) => r.active && Math.hypot(r.homeX - step.cx, r.homeY - step.cy) < 150,
        );
        near.sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y));
        this.mineList = near.slice(0, step.count);
      }
      const rock = this.nearestRock(this.mineList, ship);
      if (!rock) {
        this.next();
        return idle;
      }
      const s = seekSteering(ship, { x: rock.x, y: rock.y }, rock.radius + 10, this.cruise);
      return { tx: s.tx, ty: s.ty, brake: s.brake, scan: false, survey: false };
    }

    if (step.k === 'wait') {
      if (this.t >= step.steps) {
        this.next();
      }
      return idle;
    }

    if (step.k === 'ready') {
      this.done = true;
      window.__shotReady = true;
      frozen = true;
      return idle;
    }

    this.next();
    return idle;
  }
}

const autopilot = SHOT ? new Autopilot(buildPlan(SHOT), SHOT === 'complete' ? 70 : 320) : null;

// ---------------------------------------------------------------------------
// Main loop.
// ---------------------------------------------------------------------------

let last = performance.now();
let acc = 0;
let prevSurveyed = 0;
let prevOre = 0;
let prevScan = null;
let prevOver = null;

/** Restart the mission from a fresh world. */
function restart() {
  world = createWorld(SEED);
  state = world.state;
  screen = 'play';
  frozen = false;
  prevSurveyed = 0;
  prevOre = 0;
  prevScan = null;
  prevOver = null;
  if (autopilot) {
    autopilot.i = 0;
    autopilot.t = 0;
    autopilot.holdT = 0;
    autopilot.scanSent = false;
    autopilot.mineList = null;
    autopilot.surveyPhase = 0;
    autopilot.done = false;
  }
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const dtMs = Math.min(100, nowMs - last);
  last = nowMs;
  acc += dtMs / 1000;

  // Screen keys and clicks, read once per frame.
  const frameInput = input.frame();
  if (input.enterPressed && screen === 'title') screen = 'play';
  if (input.escapePressed && screen === 'play') screen = 'pause';
  else if (input.escapePressed && screen === 'pause') screen = 'play';
  if (input.restartPressed && (screen === 'play' || screen === 'pause' || screen === 'over')) restart();
  if (input.mutePressed) muted = !muted;
  // Camera zoom (wheel / Z / X / C): one step per notch or key press, so a
  // staged zoom is exact. Applied every frame, on every screen.
  if (input.zoomResetPressed) state.camera.zoom = ZOOM_MIN;
  else {
    if (input.zoomInPressed) state.camera.zoom = Math.min(ZOOM_MAX, state.camera.zoom * ZOOM_STEP);
    if (input.zoomOutPressed) state.camera.zoom = Math.max(ZOOM_MIN, state.camera.zoom / ZOOM_STEP);
    if (input.wheelDelta < 0) state.camera.zoom = Math.min(ZOOM_MAX, state.camera.zoom * ZOOM_STEP);
    if (input.wheelDelta > 0) state.camera.zoom = Math.max(ZOOM_MIN, state.camera.zoom / ZOOM_STEP);
  }
  if (input.click && screen === 'play') {
    // A click names a screen point; the nav target lives in world space.
    state.target = screenToWorld(state, input.click.x, input.click.y);
  }
  input.consume();

  // Fixed steps.
  while (acc >= STEP) {
    acc -= STEP;
    if (screen !== 'play' || frozen) break;
    let stepInput = frameInput;
    if (autopilot) {
      const auto = autopilot.update();
      if (frozen) break; // the autopilot just froze the world; do not step
      if (auto) stepInput = auto;
      else stepInput = { tx: 0, ty: 0, brake: false, scan: false, survey: false };
    }
    stepWorld(state, stepInput, STEP);
    if (state.over) screen = 'over';
  }

  // After the mission ends, the physics stops, but the autopilot still has
  // closing steps (wait, ready) — let it finish them so the shot signals.
  if (autopilot && !frozen && screen === 'over') {
    autopilot.update();
  }

  // Sounds on state changes.
  if (state.surveyedCount > prevSurveyed) soundSurvey();
  if (state.ore > prevOre && state.surveyedCount === prevSurveyed && state.ore - prevOre < 30) soundMine();
  if (!prevScan && state.scan) soundScan();
  if (!prevOver && state.over === 'win') soundWin();
  if (!prevOver && state.over === 'lose') soundLose();
  prevSurveyed = state.surveyedCount;
  prevOre = state.ore;
  prevScan = state.scan;
  prevOver = state.over;

  // Staged shots use the mission clock, so the frame is deterministic.
  const now = SHOT ? state.time : nowMs / 1000;
  render(ctx, state, screen, now);
}

window.__game = {
  get state() { return state; },
  get screen() { return screen; },
  restart,
};
window.__shotReady = false;

requestAnimationFrame(frame);
