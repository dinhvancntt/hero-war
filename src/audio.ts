// Tiny synthesized sound effects (no audio files needed).

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('hw_muted') === '1';
const last: Record<string, number> = {};

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(ctx.destination);
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('hw_muted', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 0.6;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.1, delay = 0, slideTo?: number) {
  if (!ctx || !master || muted) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function throttled(key: string, ms: number, fn: () => void) {
  const now = performance.now();
  if ((last[key] ?? 0) + ms > now) return;
  last[key] = now;
  fn();
}

export const sfx = {
  pick: () => throttled('pick', 45, () => tone(520 + Math.random() * 120, 0.07, 'triangle', 0.07, 0, 900)),
  drop: () => throttled('drop', 45, () => tone(700, 0.06, 'triangle', 0.06, 0, 420)),
  cash: () => throttled('cash', 40, () => { tone(1320, 0.05, 'square', 0.025); tone(1760, 0.08, 'square', 0.025, 0.045); }),
  pay: () => throttled('pay', 55, () => tone(380 + Math.random() * 80, 0.05, 'sine', 0.05)),
  sold: () => throttled('sold', 80, () => tone(880, 0.12, 'sine', 0.06, 0, 1320)),
  build: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, i * 0.08)),
  evolve: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.045, i * 0.09)),
};
