// Starfall Survey — world data and creation (written from scratch).
//
// The sector: five worlds and three hidden sites in the Vela Drift, a belt of
// nineteen asteroids in three clusters, a seeded starfield and nebula. All
// placement comes from one seeded generator, so the same seed always builds
// the same sector. Nothing here touches the DOM, the network, or any
// unseeded randomness.

/** Mission length in seconds. */
export const MISSION_SECONDS = 240;
/** Ore needed to win. */
export const ORE_GOAL = 700;
/** How many worlds and sites there are to survey. */
export const SURVEY_TOTAL = 8;

/** A tiny deterministic generator (mulberry32). */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value in [min, max) from a generator. */
function between(rng, min, max) {
  return min + rng() * (max - min);
}

/** The five worlds of the Vela Drift. Positions and payoffs are fixed so the
 *  sector reads the same every run; each world also carries a seed that
 *  drives its surface detail. */
function buildWorlds() {
  return [
    {
      id: 'aurelia', name: 'AURELIA PRIME', kind: 'home',
      x: 150, y: 420, radius: 46, ore: 30, fuel: 0,
      colors: { deep: '#0b3d66', mid: '#1b7a6e', light: '#7fe0c3', atmo: '#4dd8ff' },
      blurb: 'Home station — dock to refuel',
      surveyText: 'Home beacon confirmed. Tanks open.',
      surveyed: false, seed: 630.69,
    },
    {
      id: 'kharon', name: 'KHARON', kind: 'gas',
      x: 700, y: 200, radius: 78, ore: 150, fuel: 0,
      colors: { deep: '#7a4a12', mid: '#d99a2b', light: '#ffd97a', atmo: '#ffb347' },
      blurb: 'Ringed gas giant — rich ring ice',
      surveyText: 'Ring ice assayed: +150 ORE. Richest haul yet.',
      surveyed: false, seed: 893.68,
    },
    {
      id: 'vesk', name: 'VESK-9', kind: 'ice',
      x: 880, y: 480, radius: 52, ore: 75, fuel: 30,
      colors: { deep: '#0e4a6e', mid: '#3fb8d8', light: '#d8f6ff', atmo: '#7fe3ff' },
      blurb: 'Ice world — frozen water is fuel',
      surveyText: 'Subsurface water found: +75 ORE, +30 FUEL.',
      surveyed: false, seed: 117.77,
    },
    {
      id: 'pyra', name: 'PYRA', kind: 'lava',
      x: 420, y: 560, radius: 56, ore: 110, fuel: 0,
      colors: { deep: '#5e0f08', mid: '#d84a1a', light: '#ffb347', atmo: '#ff6a3c' },
      blurb: 'Lava world — thermal ore veins',
      surveyText: 'Thermal veins mapped: +110 ORE.',
      surveyed: false, seed: 767.25,
    },
    {
      id: 'thalea', name: 'THALEA', kind: 'jungle',
      x: 880, y: 150, radius: 48, ore: 85, fuel: 0,
      colors: { deep: '#0d4d1a', mid: '#2fae4e', light: '#a8f0a0', atmo: '#6fe07a' },
      blurb: 'Jungle world — biosigns detected',
      surveyText: 'Biosigns confirmed: +85 ORE. Life out here.',
      surveyed: false, seed: 750.47,
    },
  ];
}

/** The three hidden sites. They stay invisible until a scan pulse finds them. */
function buildSites() {
  return [
    {
      id: 'derelict', name: "DERELICT 'SSV MERIDIAN'",
      x: 250, y: 300, ore: 40, fuel: 0,
      blurb: 'A lost survey ship, adrift since 2049',
      surveyText: "Meridian's black box recovered: +40 ORE.",
      revealed: false, surveyed: false,
    },
    {
      id: 'anomaly', name: 'VOID SIGNAL',
      x: 900, y: 350, ore: 50, fuel: 0,
      blurb: 'A signal that should not exist',
      surveyText: 'Signal triangulated: +50 ORE. Nobody knows what sent it.',
      revealed: false, surveyed: false,
    },
    {
      id: 'crystal', name: 'CRYSTAL CACHE',
      x: 600, y: 620, ore: 60, fuel: 0,
      blurb: 'A glittering field of void crystals',
      surveyText: 'Void crystals harvested: +60 ORE.',
      revealed: false, surveyed: false,
    },
  ];
}

/** The belt: nineteen rocks in three clusters. Each rock drifts around a home
 *  point, spins slowly, and carries a fixed ore value. */
function buildAsteroids(rng) {
  const clusters = [
    { x: 290, y: 185, spread: 85, count: 7 },
    { x: 515, y: 385, spread: 70, count: 6 },
    { x: 730, y: 615, spread: 80, count: 6 },
  ];
  const rocks = [];
  for (const c of clusters) {
    for (let i = 0; i < c.count; i++) {
      const verts = [];
      for (let v = 0; v < 7; v++) verts.push(between(rng, 0.72, 1.16));
      rocks.push({
        homeX: c.x + between(rng, -c.spread, c.spread),
        homeY: c.y + between(rng, -c.spread, c.spread),
        x: 0, y: 0,
        radius: between(rng, 8, 16),
        ore: 8 + Math.floor(rng() * 11),
        spin: between(rng, -0.5, 0.5),
        angle: rng() * Math.PI * 2,
        verts,
        active: true,
        respawn: 0,
      });
    }
  }
  for (const rock of rocks) {
    rock.x = rock.homeX;
    rock.y = rock.homeY;
  }
  return rocks;
}

/** The backdrop: 230 stars and 8 nebula blobs, all seeded. */
function buildSky(rng) {
  const stars = [];
  for (let i = 0; i < 230; i++) {
    stars.push({
      x: between(rng, 0, 1025),
      y: between(rng, 55, 695),
      r: between(rng, 0.7, 1.6),
      tw: rng() * Math.PI * 2,
      warm: rng() < 0.25,
    });
  }
  const palette = ['#7b2fbe', '#a03d8f', '#4d2a8f', '#2a4d8f', '#8f2a6d', '#5e2a9e'];
  const nebula = [];
  for (let i = 0; i < 8; i++) {
    nebula.push({
      x: between(rng, 60, 980),
      y: between(rng, 80, 660),
      r: between(rng, 140, 300),
      color: palette[i % palette.length],
      alpha: between(rng, 0.10, 0.22),
    });
  }
  return { stars, nebula };
}

/** Format seconds as mm:ss. */
export function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** A mission-clock stamp like T+02:07. */
export function stamp(seconds) {
  return `T+${fmtTime(seconds)}`;
}

/** Append a line to the discovery log. */
export function addLog(state, text, kind = 'info') {
  state.log.push({ t: stamp(state.time), text, kind });
}

/** A fresh world for a seed. The ship starts above Aurelia Prime, nose up. */
export function createWorld(seed = 1) {
  const rng = makeRng(typeof seed === 'number' ? seed : 1);
  const sky = buildSky(rng);
  const state = {
    frame: 0,
    time: 0,
    timeLeft: MISSION_SECONDS,
    ship: {
      x: 150, y: 330, vx: 0, vy: 0,
      angle: -Math.PI / 2, fuel: 100, hull: 100, thrusting: false,
    },
    planets: buildWorlds(),
    sites: buildSites(),
    asteroids: buildAsteroids(rng),
    nebula: sky.nebula,
    stars: sky.stars,
    ore: 0,
    score: 0,
    surveyedCount: 0,
    log: [],
    scan: null,
    scanCooldown: 0,
    survey: null,
    notice: null,
    floaters: [],
    particles: [],
    trail: [],
    target: null,
    docked: false,
    bumpGrace: 0,
    over: null,
    overReason: null,
    banner: null,
    // Follow camera: the view centres on the ship and can zoom in (wheel,
    // Z/X keys) so the surveyor reads as a ship, not a dot.
    camera: { zoom: 1 },
  };
  addLog(state, 'Launched from AURELIA PRIME — survey the sector', 'info');
  return { state, rng };
}
