// audio.js — tiny procedural WebAudio sounds for SUNDOWN SEVENS.
// No audio files, no network, no copyrighted material: every sound is a
// synthesized tone. Safe to call before any user gesture (the context is
// created lazily and resumed on the first gesture); everything is guarded
// so the game plays identically with sound off or muted (M key).
const Sfx = (() => {
  let ctx = null;
  let muted = false;
  function ac() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, gain, delay) {
    if (muted) return;
    const c = ac();
    if (!c) return;
    try {
      const t0 = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(gain || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g).connect(c.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e) { /* audio is optional — never break the game */ }
  }
  return {
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    unlock() { ac(); },
    click() { tone(620, 0.06, 'sine', 0.08); },
    kick() { tone(170, 0.09, 'square', 0.10); tone(90, 0.12, 'sine', 0.12); },
    pass() { tone(440, 0.06, 'sine', 0.07); },
    tackle() { tone(140, 0.10, 'sawtooth', 0.08); },
    save() { tone(320, 0.16, 'triangle', 0.12); tone(240, 0.18, 'triangle', 0.10, 0.05); },
    whistle() { tone(2350, 0.28, 'square', 0.06); tone(2350, 0.4, 'square', 0.06, 0.35); },
    goal() {
      tone(523, 0.16, 'sine', 0.14);
      tone(659, 0.16, 'sine', 0.14, 0.12);
      tone(784, 0.3, 'sine', 0.16, 0.24);
      tone(1047, 0.34, 'sine', 0.12, 0.36);
    },
  };
})();
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => Sfx.unlock());
  window.addEventListener('keydown', () => Sfx.unlock());
}
