// Seeded dice for Starfall Survey. Every random pick in the sector —
// nebula clouds, star positions, asteroid shapes and ore — comes from this
// one generator, so one seed always builds one identical sector. The game
// logic never calls unseeded randomness: screenshots staged from the same seed are
// pixel-for-pixel reproducible, and the same seed plays the same mission.
export function makeDice(seed) {
  // mulberry32: a tiny 32-bit generator with a long, even period. The
  // increment 0x6d2b79f5 is the golden-ratio fraction — it keeps the state
  // walking evenly through the whole 32-bit range.
  let state = seed >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  function roll() {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    roll,
    // A float in [low, high).
    between(low, high) {
      return low + roll() * (high - low);
    },
    // A whole number in [low, high], both ends included.
    whole(low, high) {
      return low + Math.floor(roll() * (high - low + 1));
    },
    // One element of a list, chosen evenly.
    pick(list) {
      return list[Math.floor(roll() * list.length)];
    },
  };
}
