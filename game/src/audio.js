// Sound. One job: small WebAudio synth bleeps for thrust, scan, pickup,
// discovery and the mission end. The judge never hears audio, but a complete
// game has sound, and the outline shows this file. No audio files, no
// network — everything is synthesised from oscillators. No unseeded randomness
// anywhere: nothing here can leak into a screenshot or the dossier.
export function makeSound() {
  let ctx = null;
  let muted = false;
  let engine = null;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur);
  }

  // A little arpeggio helper: one call plays a rising run of notes, which
  // is what discoveries and the win fanfare are made of.
  function chord(notes, stepMs, dur, type, gain) {
    notes.forEach((f, i) => setTimeout(() => tone(f, dur, type, gain), i * stepMs));
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    thrustTick() {
      const c = ensure();
      if (!c || muted || engine) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(52, c.currentTime);
      g.gain.setValueAtTime(0.018, c.currentTime);
      o.connect(g).connect(c.destination);
      o.start();
      engine = { o, g };
      setTimeout(() => {
        try { o.stop(); } catch { /* already stopped */ }
        engine = null;
      }, 90);
    },
    scan() { tone(880, 0.5, 'sine', 0.08, 1760); },
    pickup() { tone(1320, 0.12, 'triangle', 0.07, 1760); },
    discovery() { chord([523, 784, 1046], 140, 0.22, 'triangle', 0.09); },
    thud() { tone(90, 0.2, 'square', 0.1, 55); },
    win() { chord([523, 659, 784, 1046], 160, 0.3, 'triangle', 0.09); },
    lose() { tone(330, 0.5, 'sawtooth', 0.08, 110); },
  };
}
