// Boot and the one loop: controls are read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// painter draws what is there. The game moves between four screens: title,
// play, paused and game over.
//
// ?seed=N fixes the sector. ?shot=cover|scan|discovery|complete (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { SAVE_KEY, TICK } from './config.js';
import { makeDice } from './random.js';
import { createGame, EV_OVER } from './world.js';
import { ACT_CONFIRM, ACT_MUTE, ACT_PAUSE, ACT_RESTART, makeControls } from './input.js';
import { makeSound } from './audio.js';
import { makePainter, MODE_OVER, MODE_PAUSED, MODE_PLAY, MODE_TITLE } from './render.js';
import { arrangeScene } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
// The seed comes from the URL when given (?seed=N); without one the game
// rolls its own, so every fresh visit is a new sector while ?shot= stays fixed.

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(makeDice(seed));
const painter = makePainter(canvas);
const sound = makeSound();

function loadBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(SAVE_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function storeBest(value) {
  try {
    window.localStorage.setItem(SAVE_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(text) {
  if (status) status.textContent = text;
}

function runScene(name) {
  const scene = arrangeScene(name, game);
  let painted = 0;
  function paint() {
    painter.paint(game.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runLoop() {
  const controls = makeControls(canvas);
  let mode = MODE_TITLE;
  let best = loadBest();
  let accumulator = 0;
  let last = performance.now();

  // Debug handle for play-testing: the live state and screen, read-only.
  window.__game = {
    get state() { return game.state; },
    get screen() { return mode; },
  };

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (controls.takeGesture()) sound.unlock();
    const action = controls.action();
    if (action === ACT_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off' : 'Sound on');
    }
    if (action === ACT_PAUSE && (mode === MODE_PLAY || mode === MODE_PAUSED)) {
      mode = mode === MODE_PLAY ? MODE_PAUSED : MODE_PLAY;
    }
    if (action === ACT_RESTART && (mode === MODE_OVER || mode === MODE_PLAY)) {
      game.restart();
      mode = MODE_TITLE;
    }
    if (mode === MODE_TITLE && action === ACT_CONFIRM) {
      game.restart();
      mode = MODE_PLAY;
      announce('Surveying the Vela Drift. Scan with Space, survey with F.');
    }
    if (mode === MODE_PLAY) {
      const held = controls.read();
      const click = controls.takeClick();
      if (click) {
        // Click a world or a site to set it as the nav target; anywhere else
        // clears the target. The target line shows the way and the distance.
        let target = null;
        let bestD = 60;
        for (const p of game.state.planets) {
          const d = Math.hypot(p.x - click.x, p.y - click.y);
          if (d < p.radius + 24 && d < bestD) { target = { x: p.x, y: p.y, name: p.name }; bestD = d; }
        }
        for (const t of game.state.sites) {
          if (!t.revealed) continue;
          const d = Math.hypot(t.x - click.x, t.y - click.y);
          if (d < 46 && d < bestD) { target = { x: t.x, y: t.y, name: t.name }; bestD = d; }
        }
        game.state.target = target;
      }
      accumulator += dt;
      while (accumulator >= TICK) {
        accumulator -= TICK;
        const events = game.advance(TICK, held, sound);
        if (events & EV_OVER) {
          mode = MODE_OVER;
          if (game.state.score > best) {
            best = game.state.score;
            storeBest(best);
          }
          announce(game.state.over === 'win' ? 'Survey complete.' : game.state.overReason);
          break;
        }
      }
    }
    painter.paint(game.state, mode, best);
    controls.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runScene(shot);
else runLoop();
