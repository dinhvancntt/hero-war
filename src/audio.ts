// Tiny synthesized sound effects (no audio files needed).

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Sound effects are routed through this bus so their loudness can be tuned separately from the music. */
let sfxBus: GainNode | null = null;
const MASTER_VOL = 1;
let muted = localStorage.getItem('hw_muted') === '1';
const last: Record<string, number> = {};

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOL;
      // A compressor lets everything be loud on phone speakers without crackling when many sounds overlap.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master.connect(comp).connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 3;
      sfxBus.connect(master);
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  if (musicOn) startMusic();
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('hw_muted', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : MASTER_VOL;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.1, delay = 0, slideTo?: number) {
  if (!ctx || !sfxBus || muted) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(sfxBus);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function throttled(key: string, ms: number, fn: () => void) {
  const now = performance.now();
  if ((last[key] ?? 0) + ms > now) return;
  last[key] = now;
  fn();
}

// ------------------------------------------------------------------ background music
// A soft, looping lo-fi tune scheduled ahead of time with Web Audio.
let musicOn = localStorage.getItem('hw_music') !== '0';
let musicGain: GainNode | null = null;
let musicTimer: number | null = null;
let nextBeat = 0;
let beat = 0;
const BPM = 96;
const BEAT = 60 / BPM / 2; // eighth notes

// I–V–vi–IV in C major: root (bass) + chord tones.
const CHORDS = [
  [130.81, 261.63, 329.63, 392.0],
  [98.0, 246.94, 293.66, 392.0],
  [110.0, 220.0, 261.63, 329.63],
  [87.31, 220.0, 261.63, 349.23],
];
// Pentatonic melody (0 = rest), 16 eighths per chord.
const MELODY = [
  659, 0, 784, 0, 659, 587, 523, 0, 587, 0, 659, 0, 0, 0, 0, 0,
  587, 0, 659, 0, 587, 523, 494, 0, 523, 0, 587, 0, 0, 0, 0, 0,
  523, 0, 659, 0, 784, 0, 880, 784, 659, 0, 587, 0, 523, 0, 0, 0,
  440, 0, 523, 0, 587, 0, 659, 0, 587, 0, 523, 0, 0, 0, 0, 0,
];

function note(freq: number, t0: number, dur: number, type: OscillatorType, vol: number) {
  if (!ctx || !musicGain) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(musicGain);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function scheduleMusic() {
  if (!ctx) return;
  while (nextBeat < ctx.currentTime + 0.3) {
    const chord = CHORDS[Math.floor(beat / 16) % CHORDS.length];
    const step = beat % 16;
    if (step === 0) {
      chord.slice(1).forEach((f) => note(f, nextBeat, BEAT * 15, 'sine', 0.035));
    }
    if (step % 4 === 0) note(chord[0], nextBeat, BEAT * 3, 'triangle', 0.09);
    const m = MELODY[beat % MELODY.length];
    if (m) note(m, nextBeat, BEAT * 1.8, 'triangle', 0.05);
    if (step % 2 === 1) note(chord[1 + (step >> 1) % 3] * 2, nextBeat, BEAT * 0.6, 'sine', 0.018);
    nextBeat += BEAT;
    beat++;
  }
}

function startMusic() {
  if (!ctx || !master || musicTimer !== null) return;
  if (!musicGain) {
    musicGain = ctx.createGain();
    musicGain.gain.value = 1.5;
    musicGain.connect(master);
  }
  nextBeat = ctx.currentTime + 0.1;
  musicTimer = window.setInterval(scheduleMusic, 100);
  scheduleMusic();
}

function stopMusic() {
  if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null; }
  if (musicGain && ctx) {
    // Fade out notes that are already scheduled, then swap in a fresh gain node.
    const old = musicGain;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    setTimeout(() => old.disconnect(), 400);
    musicGain = null;
  }
}

export const isMusicOn = () => musicOn;
export function setMusicOn(on: boolean) {
  musicOn = on;
  localStorage.setItem('hw_music', on ? '1' : '0');
  if (on) startMusic(); else stopMusic();
}

/** Pause music while the app is in the background (and resume afterwards). */
export function pauseMusic(paused: boolean) {
  if (paused) stopMusic();
  else if (musicOn) startMusic();
}

export const sfx = {
  pick: () => throttled('pick', 45, () => tone(520 + Math.random() * 120, 0.07, 'triangle', 0.07, 0, 900)),
  drop: () => throttled('drop', 45, () => tone(700, 0.06, 'triangle', 0.06, 0, 420)),
  cash: () => throttled('cash', 40, () => { tone(1320, 0.05, 'square', 0.025); tone(1760, 0.08, 'square', 0.025, 0.045); }),
  pay: () => throttled('pay', 55, () => tone(380 + Math.random() * 80, 0.05, 'sine', 0.05)),
  sold: () => throttled('sold', 80, () => tone(880, 0.12, 'sine', 0.06, 0, 1320)),
  angry: () => throttled('angry', 300, () => { tone(220, 0.16, 'sawtooth', 0.04, 0, 150); tone(160, 0.2, 'sawtooth', 0.04, 0.12, 110); }),
  build: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, i * 0.08)),
  evolve: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.045, i * 0.09)),
};
