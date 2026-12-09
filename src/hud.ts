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
}
