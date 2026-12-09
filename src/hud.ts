import { HERO_TIERS, type HeroTier } from './config';
import { fmt } from './util';

export class Hud {
  private moneyEl = document.getElementById('money')!;
  private moneyPill = document.getElementById('money-pill')!;
  private heroName = document.getElementById('hero-name')!;
  private heroStars = document.getElementById('hero-stars')!;
  private heroStats = document.getElementById('hero-stats')!;
  private toastEl = document.getElementById('toast')!;
  private hintEl = document.getElementById('hint')!;
  private shown = 0;
  private lastText = '';
  private toastTimer = 0;
  private bumpTimer = 0;

  update(dt: number, money: number) {
    this.shown += (money - this.shown) * Math.min(1, dt * 12);
    if (Math.abs(money - this.shown) < 1) this.shown = money;
    const txt = fmt(Math.round(this.shown));
    if (txt !== this.lastText) {
      this.lastText = txt;
      this.moneyEl.textContent = txt;
    }
  }

  setMoneyNow(money: number) { this.shown = money; this.update(0, money); }

  bump() {
    this.moneyPill.classList.add('bump');
    clearTimeout(this.bumpTimer);
    this.bumpTimer = window.setTimeout(() => this.moneyPill.classList.remove('bump'), 90);
  }

  setHero(tier: number, t: HeroTier) {
    this.heroName.textContent = t.name;
    this.heroStars.textContent = '★'.repeat(tier + 1) + '☆'.repeat(HERO_TIERS.length - tier - 1);
    this.heroStats.textContent = `🎒 ${t.capacity}   👟 ${t.speed.toFixed(1)}   💰 x${t.income}`;
  }

  toast(msg: string, ms = 2200) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  hideHint() { this.hintEl.classList.add('hide'); }

  // ------------------------------------------------------------------ ad boost button
  private boostBtn = document.getElementById('btn-boost')!;
  private boostText = '';
  onBoost: () => void = () => {};

  constructor() {
    this.boostBtn.addEventListener('click', () => this.onBoost());
  }

  /** Shows "x2 2:59" while the boost runs, otherwise an offer to watch an ad. */
  setBoost(secondsLeft: number, busy: boolean) {
    const s = Math.ceil(secondsLeft);
    const txt = busy ? '📺 …' : s > 0 ? `🚀 x2 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '📺 x2 Income';
    if (txt === this.boostText) return;
    this.boostText = txt;
    this.boostBtn.textContent = txt;
    this.boostBtn.classList.toggle('active', s > 0);
  }

  // ------------------------------------------------------------------ rush hour banner
  private rushEl = document.getElementById('rush')!;
  private rushText = '';
  setRush(secondsLeft: number) {
    const s = Math.ceil(secondsLeft);
    const txt = s > 0 ? `🔥 RUSH ${s}s` : '';
    if (txt === this.rushText) return;
    this.rushText = txt;
    this.rushEl.textContent = txt;
    this.rushEl.classList.toggle('show', s > 0);
  }

  // ------------------------------------------------------------------ offline earnings
  showOffline(amount: number, seconds: number, mult: number, collect: (double: boolean) => void) {
    const box = document.getElementById('offline')!;
    const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60);
    document.getElementById('offline-time')!.textContent = h > 0 ? `${h}h ${m}m` : `${m}m`;
    document.getElementById('offline-amount')!.textContent = `$${fmt(amount)}`;
    const dbl = document.getElementById('offline-double')!;
    dbl.textContent = `📺 Collect x${mult}`;
    const take = document.getElementById('offline-take')!;
    const done = (double: boolean) => {
      box.classList.remove('show');
      dbl.onclick = take.onclick = null;
      collect(double);
    };
    dbl.onclick = () => done(true);
    take.onclick = () => done(false);
    box.classList.add('show');
  }
}
