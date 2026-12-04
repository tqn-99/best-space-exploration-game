// The sector and everything in it. One job: own the game state, build it
// from the seed, advance it one fixed step, and decide when the mission is
// won or lost. Movement maths lives in physics.js; drawing lives in
// render.js.
import { ARENA, BELT, HUES, QUEST, ROCK, VESSEL, WORLDS, HIDDEN } from './config.js';
import { applyThrust, bounceOffWorlds, collectRock, holdSurvey, integrate } from './physics.js';

export const EV_SURVEYED = 1;
export const EV_SCAN = 2;
export const EV_OVER = 4;
export const EV_WIN = 8;
export const EV_MINED = 16;
export const EV_REVEALED = 32;

const LOG_KEEP = 9;

function stamp(t) {
  const s = Math.max(0, Math.floor(t));
  const m = Math.floor(s / 60);
  return `T+${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createGame(dice) {
  const state = buildSector(dice);
  const game = {
    state,
    restart() {
      const next = buildSector(dice);
      for (const k of Object.keys(state)) delete state[k];
      Object.assign(state, next);
    },
    // Advance one fixed step. `controls` is the frame's control object;
    // `sfx` may be null (headless runs). Returns an event bitmask.
    advance(dt, controls, sfx) {
      const s = state;
      if (s.over) return 0;
      let events = 0;
      s.time += dt;
      s.timeLeft = Math.max(0, QUEST.timeLimit - s.time);
      s.frame += 1;

      // --- flying: thrust, drag, brake, then move and bounce off worlds ---
      const burning = applyThrust(s, dt, controls);
      integrate(s, dt);
      // Engine trail: the last positions, kept in state so staged screenshots
      // show the same drift line a live game does. Deterministic — it is the
      // ship's own path, never a random effect.
      if (s.frame % 3 === 0) {
        s.trail.push({ x: s.ship.x, y: s.ship.y });
        if (s.trail.length > 18) s.trail.shift();
      }
      const hit = bounceOffWorlds(s, dt);
      if (hit) {
        s.particles.push(...hit.sparks);
        if (sfx) sfx.thud();
      }
      if (burning && sfx) sfx.thrustTick();

      // --- mining: flying through a rock collects it ---
      const mined = collectRock(s);
      if (mined) {
        events |= EV_MINED;
        s.ore += mined.ore;
        s.score += mined.ore;
        s.floaters.push({ x: mined.x, y: mined.y, text: `+${mined.ore} ORE`, age: 0, color: HUES.gold });
        s.log.push({ t: stamp(s.time), text: `Mined asteroid: +${mined.ore} ORE`, kind: 'ore' });
        if (sfx) sfx.pickup();
      }

      // --- scan: a pulse that answers — reveals hidden sites in range ---
      if (s.scanCooldown > 0) s.scanCooldown -= dt;
      if (controls.scan && s.scanCooldown <= 0 && s.ship.fuel >= QUEST.scanFuel) {
        s.ship.fuel -= QUEST.scanFuel;
        s.scanCooldown = QUEST.scanWait;
        s.scan = { x: s.ship.x, y: s.ship.y, age: 0 };
        events |= EV_SCAN;
        if (sfx) sfx.scan();
        let revealed = 0;
        for (const site of s.sites) {
          if (site.revealed) continue;
          const d = Math.hypot(site.x - s.ship.x, site.y - s.ship.y);
          if (d <= QUEST.scanReach) {
            site.revealed = true;
            revealed += 1;
            s.log.push({ t: stamp(s.time), text: `Scan found: ${site.name}`, kind: 'scan' });
          }
        }
        if (revealed > 0) events |= EV_REVEALED;
      }
      if (s.scan) {
        s.scan.age += dt;
        if (s.scan.age > 1.4) s.scan = null;
      }

      // --- survey: hold F near a world or a revealed site ---
      const survey = holdSurvey(s, dt, controls);
      if (survey && survey.done) {
        events |= EV_SURVEYED;
        const target = survey.target;
        target.surveyed = true;
        s.ore += target.ore;
        s.ship.fuel = Math.min(QUEST.fuelMax, s.ship.fuel + (target.fuel || 0));
        s.score += target.ore + 150;
        s.surveyedCount += 1;
        s.notice = { title: `DISCOVERED: ${target.name}`, sub: target.surveyText, age: 0 };
        s.log.push({ t: stamp(s.time), text: `${target.name}: ${target.surveyText}`, kind: 'discovery' });
        if (sfx) sfx.discovery();
      }
      if (s.notice) {
        s.notice.age += dt;
        if (s.notice.age > 3.2) s.notice = null;
      }

      // --- refuel: docked at Aurelia Prime, tanks fill on their own ---
      // The dock log line fires once per docking, not every step, so the
      // log stays a record of events rather than a spam of refuel ticks.
      const home = s.planets[0];
      const nearHome = Math.hypot(s.ship.x - home.x, s.ship.y - home.y) < home.radius + 46;
      if (nearHome && s.ship.fuel < QUEST.fuelMax) {
        s.ship.fuel = Math.min(QUEST.fuelMax, s.ship.fuel + QUEST.refuelPerSecond * dt);
        if (!s.docked) {
          s.docked = true;
          s.log.push({ t: stamp(s.time), text: 'Docked at AURELIA PRIME — refuelling', kind: 'info' });
        }
      } else if (!nearHome) {
        s.docked = false;
      }

      // --- nav target: cleared when reached ---
      if (s.target) {
        const d = Math.hypot(s.target.x - s.ship.x, s.target.y - s.ship.y);
        if (d < 40) s.target = null;
      }

      // --- floaters and particles age out ---
      for (const f of s.floaters) f.age += dt;
      s.floaters = s.floaters.filter((f) => f.age < 1.4);
      for (const p of s.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      s.particles = s.particles.filter((p) => p.age < p.life);

      // --- asteroid respawn ---
      for (const a of s.asteroids) {
        if (!a.active) {
          a.respawn -= dt;
          if (a.respawn <= 0) {
            a.active = true;
            a.x = a.homeX + dice.between(-30, 30);
            a.y = a.homeY + dice.between(-30, 30);
          }
        }
      }

      // --- win / lose ---
      const allSurveyed = s.planets.every((p) => p.surveyed) && s.sites.every((t) => t.surveyed);
      if (allSurveyed && s.ore >= QUEST.oreGoal) {
        s.over = 'win';
        s.overReason = 'SECTOR SURVEYED';
        s.score += Math.round(s.timeLeft * 2) + Math.round(s.ship.fuel);
        events |= EV_OVER | EV_WIN;
        if (sfx) sfx.win();
      } else if (s.timeLeft <= 0) {
        s.over = 'lose';
        s.overReason = 'MISSION WINDOW CLOSED';
        events |= EV_OVER;
        if (sfx) sfx.lose();
      } else if (s.ship.hull <= 0) {
        s.over = 'lose';
        s.overReason = 'HULL BREACH — SHIP LOST';
        events |= EV_OVER;
        if (sfx) sfx.lose();
      }
      return events;
    },
  };
  return game;
}

function buildSector(dice) {
  // Nebula clouds and stars are built once from the seed and never move.
  const nebula = [];
  for (let i = 0; i < 8; i += 1) {
    nebula.push({
      x: dice.between(0, ARENA.playRight), y: dice.between(ARENA.playTop, ARENA.playBottom),
      r: dice.between(180, 340), color: dice.pick(HUES.nebula), alpha: dice.between(0.16, 0.28),
    });
  }
  const stars = [];
  for (let i = 0; i < 230; i += 1) {
    stars.push({
      x: dice.between(0, ARENA.playRight), y: dice.between(ARENA.playTop, ARENA.playBottom),
      r: dice.pick([0.8, 1.1, 1.5, 2.0]), tw: dice.between(0, Math.PI * 2),
      warm: dice.roll() < 0.25,
    });
  }
  const planets = WORLDS.map((p) => ({ ...p, surveyed: false, seed: dice.roll() * 1000 }));
  const sites = HIDDEN.map((t) => ({ ...t, revealed: false, surveyed: false }));
  const asteroids = [];
  for (const c of BELT) {
    for (let i = 0; i < c.count; i += 1) {
      const verts = [];
      const n = 7;
      for (let v = 0; v < n; v += 1) verts.push(dice.between(0.72, 1.18));
      asteroids.push({
        homeX: c.x + dice.between(-70, 70), homeY: c.y + dice.between(-55, 55),
        x: 0, y: 0, radius: dice.between(ROCK.radiusMin, ROCK.radiusMax),
        ore: dice.whole(ROCK.oreMin, ROCK.oreMax),
        spin: dice.between(-0.6, 0.6), angle: dice.between(0, Math.PI * 2),
        verts, active: true, respawn: 0,
      });
    }
  }
  for (const a of asteroids) { a.x = a.homeX; a.y = a.homeY; }

  return {
    frame: 0,
    time: 0,
    timeLeft: QUEST.timeLimit,
    ship: { x: 150, y: 330, vx: 0, vy: 0, angle: -Math.PI / 2, fuel: QUEST.fuelMax, hull: QUEST.hullMax, thrusting: false },
    planets,
    sites,
    asteroids,
    nebula,
    stars,
    ore: 0,
    score: 0,
    surveyedCount: 0,
    log: [{ t: 'T+00:00', text: 'Launched from AURELIA PRIME — survey the sector', kind: 'info' }],
    scan: null,
    scanCooldown: 0,
    survey: null,
    notice: null,
    floaters: [],
    particles: [],
    trail: [],
    target: null,
    docked: false,
    over: null,
    overReason: '',
  };
}

// Keep the log short enough to read: the panel shows the newest entries.
export function recentLog(state) {
  return state.log.slice(-LOG_KEEP);
}
