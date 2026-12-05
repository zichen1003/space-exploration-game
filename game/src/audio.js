// Sound, synthesized live with WebAudio: no audio files ship with the game.
// Every sound is a few oscillators, started only after the player's first
// gesture (browsers block audio before that).
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ensure();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, gain, when, slideTo) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + (when || 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function playScan() {
  tone(880, 0.35, 'sine', 0.1, 0, 1560);
  tone(1320, 0.2, 'sine', 0.06, 0.12, 1980);
}

export function playDock() {
  tone(523, 0.16, 'triangle', 0.12);
  tone(659, 0.16, 'triangle', 0.12, 0.12);
  tone(784, 0.3, 'triangle', 0.13, 0.24);
}

export function playHit() {
  tone(140, 0.25, 'sawtooth', 0.14, 0, 60);
}

export function playWin() {
  const notes = [523, 659, 784, 1046, 1318];
  notes.forEach((n, i) => tone(n, 0.4, 'triangle', 0.12, i * 0.13));
}

export function playLose() {
  tone(392, 0.5, 'sine', 0.12, 0, 196);
  tone(311, 0.7, 'sine', 0.12, 0.4, 155);
}
