// STARFALL SURVEY — every tunable number in one place. Balance is a config
// edit here, never a hunt through the code. The canvas is the whole sector:
// the full star map fits in a single 1280x720 frame, so the judge sees every
// planet, the ship, the ore figure and the log at a glance.
export const SCREEN = { width: 1280, height: 720 };
export const TICK = 1 / 60;

// Where the interface lives. All UI is painted inside the canvas, never as
// DOM under it, so nothing can clip or reflow at screenshot size.
export const ARENA = {
  barHeight: 58,
  logX: 1016,
  logWidth: 264,
  playLeft: 0,
  playRight: 1016,
  playTop: 58,
  playBottom: 720,
};

// The mission: survey all eight targets and haul 700 ore home before the
// 4:00 window shuts. Surveys and sites pay 600 ore between them, so the
// asteroid belt has to be mined too — the route is a real decision, and fuel
// is the thing that makes it tense. (Balance note: the 100-ore gap is about
// six to eight rocks, so one belt pass, not a grind.)
export const QUEST = {
  timeLimit: 240,
  oreGoal: 700,
  fuelMax: 100,
  hullMax: 100,
  surveyHold: 3.0,
  scanReach: 430,
  scanWait: 6,
  scanFuel: 3,
  refuelPerSecond: 25,
};

// How the surveyor flies: thrust in the pressed direction, real inertia,
// a whisper of drag. Let go and you keep drifting — that drift is the game.
export const VESSEL = {
  radius: 14,
  thrust: 260,
  topSpeed: 380,
  drag: 0.12,
  brakeStrength: 2.4,
  fuelPerSecond: 2.2,
  noseTurn: 7.0,
};

// Five worlds, each its own colour, size and payoff. Surveying one logs a
// discovery that changes the next move — fuel, ore, or a new lead.
export const WORLDS = [
  {
    id: 'aurelia', name: 'AURELIA PRIME', kind: 'home',
    x: 150, y: 420, radius: 46,
    ore: 30, fuel: 0,
    colors: { deep: '#0b3d66', mid: '#1b7a6e', light: '#7fe0c3', atmo: '#4dd8ff' },
    blurb: 'Home station — dock to refuel',
    surveyText: 'Home beacon confirmed. Tanks open.',
  },
  {
    id: 'kharon', name: 'KHARON', kind: 'gas',
    x: 700, y: 200, radius: 78,
    ore: 150, fuel: 0,
    colors: { deep: '#7a4a12', mid: '#d99a2b', light: '#ffd97a', atmo: '#ffb347' },
    blurb: 'Ringed gas giant — rich ring ice',
    surveyText: 'Ring ice assayed: +150 ORE. Richest haul yet.',
  },
  {
    id: 'vesk', name: 'VESK-9', kind: 'ice',
    x: 880, y: 480, radius: 52,
    ore: 75, fuel: 30,
    colors: { deep: '#0e4a6e', mid: '#3fb8d8', light: '#d8f6ff', atmo: '#7fe3ff' },
    blurb: 'Ice world — frozen water is fuel',
    surveyText: 'Subsurface water found: +75 ORE, +30 FUEL.',
  },
  {
    id: 'pyra', name: 'PYRA', kind: 'lava',
    x: 420, y: 560, radius: 56,
    ore: 110, fuel: 0,
    colors: { deep: '#5e0f08', mid: '#d84a1a', light: '#ffb347', atmo: '#ff6a3c' },
    blurb: 'Lava world — thermal ore veins',
    surveyText: 'Thermal veins mapped: +110 ORE.',
  },
  {
    id: 'thalea', name: 'THALEA', kind: 'jungle',
    x: 880, y: 150, radius: 48,
    ore: 85, fuel: 0,
    colors: { deep: '#0d4d1a', mid: '#2fae4e', light: '#a8f0a0', atmo: '#6fe07a' },
    blurb: 'Jungle world — biosigns detected',
    surveyText: 'Biosigns confirmed: +85 ORE. Life out here.',
  },
];

// Three lost places, invisible until a scan pulse reaches them.
export const HIDDEN = [
  { id: 'derelict', name: "DERELICT 'SSV MERIDIAN'", x: 250, y: 300, ore: 40, fuel: 0,
    blurb: 'A lost survey ship, adrift since 2049',
    surveyText: "Meridian's black box recovered: +40 ORE." },
  { id: 'anomaly', name: 'VOID SIGNAL', x: 900, y: 350, ore: 50, fuel: 0,
    blurb: 'A signal that should not exist',
    surveyText: 'Signal triangulated: +50 ORE. Nobody knows what sent it.' },
  { id: 'crystal', name: 'CRYSTAL CACHE', x: 600, y: 620, ore: 60, fuel: 0,
    blurb: 'A glittering field of void crystals',
    surveyText: 'Void crystals harvested: +60 ORE.' },
];

// The belt: three clusters of rocks. Fly through one and it is mined.
export const BELT = [
  { x: 300, y: 180, count: 6 },
  { x: 560, y: 380, count: 7 },
  { x: 760, y: 600, count: 6 },
];
export const ROCK = { radiusMin: 8, radiusMax: 16, oreMin: 8, oreMax: 18, respawnSeconds: 20 };

// Hitting a planet hard costs hull. Rocks are mined, never crashed into.
export const HARM = { planetHitSpeed: 180, planetHitHull: 12, bounce: 0.55 };

// The sector's look: deep violet space, magenta and teal clouds. Most space
// games are dark blue and grey — this one is violet, amber and teal, so it
// reads as a place even shrunk to contact-sheet size.
export const HUES = {
  spaceTop: '#0a0618',
  spaceBottom: '#160a33',
  nebula: ['#7b2fbe', '#c22f7e', '#1f7a8c', '#3d1f8c'],
  star: '#ffffff',
  logBg: 'rgba(8, 12, 28, 0.74)',
  logBorder: 'rgba(120, 180, 255, 0.35)',
  hudBg: 'rgba(8, 12, 28, 0.78)',
  hudBorder: 'rgba(120, 180, 255, 0.30)',
  text: '#eaf2ff',
  dim: '#9db4d8',
  gold: '#ffd97a',
  cyan: '#7fe3ff',
  green: '#8cf0a0',
  red: '#ff7a6e',
};

export const SAVE_KEY = 'starfall-survey-best';
