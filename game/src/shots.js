// The screenshot scenes behind ?shot=cover|scan|discovery|complete. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, steered by the autopilot (aim for the nearest unsurveyed world,
// refuel when low, scan when a hidden site may be near), so every frame is
// what a real game looks like and the same seed always gives the same frame.
// Nothing is posed by hand.
import { QUEST, TICK } from './config.js';
import { pickDestination, steerToward } from './physics.js';
import { EV_OVER, EV_WIN } from './world.js';
import { MODE_OVER, MODE_PLAY } from './render.js';

const MAX_SECONDS = 240;

// One autopilot step, with the scan folded in: scan whenever the cooldown is
// ready and a hidden site is still unrevealed, so the pilot finds every world.
// `speedCap` lets a slow, scenic flight use the same steering.
function pilotStep(game, dt, forceScan, speedCap = 300) {
  const s = game.state;
  const target = pickDestination(s);
  const controls = steerToward(s, target, speedCap);
  const unrevealed = s.sites.some((t) => !t.revealed);
  if ((forceScan || unrevealed) && s.scanCooldown <= 0 && s.ship.fuel > QUEST.scanFuel + 10) {
    controls.scan = true;
  }
  return game.advance(dt, controls, null);
}

function flyUntil(game, seconds, stop, speedCap = 300) {
  const steps = Math.floor(seconds / TICK);
  for (let i = 0; i < steps; i += 1) {
    const events = pilotStep(game, TICK, false, speedCap);
    if (stop && stop(game, events)) return events;
    if (events & EV_OVER) return events;
  }
  return 0;
}

// The scenic pilot for the complete shot (v2): before the autopilot takes
// over, the ship wanders the sector on a slow, winding tour — the belt's
// clusters, the far corners — at a capped speed, lingering at each stop to
// take in the view, so the finished mission reads as a real two-to-three
// minute exploration, not a 51-second speedrun. Fuel is watched the whole
// way: low tanks send the ship home to refuel, then the tour resumes where
// it left off.
const TOUR_STOPS = [
  { x: 300, y: 180, name: 'BELT NORTH' },
  { x: 760, y: 600, name: 'BELT SOUTH' },
  { x: 560, y: 380, name: 'BELT CENTRE' },
  { x: 150, y: 120, name: 'FAR NORTH' },
  { x: 950, y: 120, name: 'FAR EAST' },
  { x: 950, y: 620, name: 'FAR SOUTH' },
];
const TOUR_DWELL_STEPS = 480; // 8 s lingering at each stop
const TOUR_SPEED = 100;

function tourStep(game, dt, tour) {
  const s = game.state;
  const home = s.planets[0];
  let target = null;
  let cap = TOUR_SPEED;
  if (s.ship.fuel < 28) {
    target = home;
    cap = 300;
  } else if (tour.stops.length > 0) {
    target = tour.stops[0];
    const d = Math.hypot(target.x - s.ship.x, target.y - s.ship.y);
    if (d < 60) {
      tour.dwell += 1;
      if (tour.dwell >= TOUR_DWELL_STEPS) {
        tour.stops.shift();
        tour.dwell = 0;
      }
    } else {
      tour.dwell = 0;
    }
    target = tour.stops[0] ?? null;
  }
  if (!target) target = pickDestination(s);
  if (tour.stops.length === 0) cap = 300;
  const controls = steerToward(s, target, cap);
  const unrevealed = s.sites.some((t) => !t.revealed);
  if (unrevealed && s.scanCooldown <= 0 && s.ship.fuel > QUEST.scanFuel + 10) {
    controls.scan = true;
  }
  return game.advance(dt, controls, null);
}

function flyTour(game, seconds) {
  const tour = { stops: TOUR_STOPS.map((t) => ({ ...t })), dwell: 0 };
  const steps = Math.floor(seconds / TICK);
  for (let i = 0; i < steps; i += 1) {
    const events = tourStep(game, TICK, tour);
    if (events & EV_OVER) return events;
    if (tour.stops.length === 0) return 0;
  }
  return 0;
}

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * cover: the ship beside KHARON, the ringed giant, just surveyed — the banner,
 * the log and the ore figure all filled. scan: a pulse mid-expansion, a hidden
 * site just revealed. discovery (v2): a LATER survey in progress — the sixth
 * target, so the frame shows SURVEY 5/8 and an ore figure in the five
 * hundreds, a clearly different moment from the cover. complete (v2): a whole
 * winning mission flown the scenic way, so TIME USED reads two to three
 * minutes.
 */
export function arrangeScene(name, game) {
  game.restart();
  if (name === 'scan') {
    // Fly until a hidden site is within scan reach, fire the pulse, and hold
    // the frame while the ring is mid-expansion and the site has just popped.
    flyUntil(game, MAX_SECONDS, (g) => {
      const s = g.state;
      if (s.scanCooldown > 0) return false;
      return s.sites.some((t) => !t.revealed && Math.hypot(t.x - s.ship.x, t.y - s.ship.y) < QUEST.scanReach - 40);
    });
    pilotStep(game, TICK, true);
    for (let i = 0; i < 30; i += 1) pilotStep(game, TICK, false);
    return { screen: MODE_PLAY, best: 0 };
  }
  if (name === 'discovery') {
    // v2: hold the frame on a LATER survey — the seventh target, about 70%
    // through the hold — so the ore figure, the log and the survey count
    // (6/8) all read as a different, further-along moment than the cover.
    flyUntil(game, MAX_SECONDS, (g) => g.state.survey && g.state.survey.progress > 0.65 && g.state.surveyedCount >= 6);
    return { screen: MODE_PLAY, best: 0 };
  }
  if (name === 'complete') {
    // v2: wander the sector first (the scenic tour), then play the mission
    // out to the win at a gentler pace. The tour makes the clock read two
    // to three minutes.
    flyTour(game, MAX_SECONDS);
    flyUntil(game, QUEST.timeLimit, (g, events) => (events & EV_WIN) !== 0, 150);
    return { screen: game.state.over ? MODE_OVER : MODE_PLAY, best: game.state.score };
  }
  // cover (default): stop the moment KHARON, the ringed giant, is surveyed —
  // the ship is beside the biggest planet, the banner is fresh, the log has
  // entries and the ore figure is already in the hundreds.
  flyUntil(game, MAX_SECONDS, (g) => g.state.planets.find((p) => p.id === 'kharon').surveyed);
  for (let i = 0; i < 24; i += 1) pilotStep(game, TICK, false);
  return { screen: MODE_PLAY, best: 0 };
}
