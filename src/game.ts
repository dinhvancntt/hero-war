import * as THREE from 'three';
import {
  AD_BOOST, BOUNDS_BASE, BUILDS, CUSTOMERS, FENCE_MARGIN, HERO_TIERS, ITEM_ICON, LANDS, MAX_LEVEL, OFFLINE,
  REBIRTH, RUSH, VIP, isMachine, rebirthCost, rebirthMult, type ItemType, upgradeCost, type AltarDef, type BuildDef, type MachineDef, type WorkerDef,
} from './config';
import { initAds, privacyOptionsRequired, showPrivacyOptions, showRewarded } from './ads';
import { world, updateFx, burst, floatText, flyObject, popIn } from './fx';
import { Player, Worker, type Customer } from './entities';
import {
  AltarStation, CounterStation, ProcessorStation, SourceStation, insideZone,
  type Collider, type Station, type Zone,
} from './stations';
import { Pad } from './pad';
import { Item } from './items';
import { buildEnvironment } from './environment';
import { buildSnow } from './snow';
import { XMAS } from './season';
import { buildArrow } from './models';
import { Input } from './input';
import { Hud } from './hud';
import { sfx, unlockAudio, setMuted, isMuted, isMusicOn, setMusicOn, pauseMusic } from './audio';
import { clamp } from './util';

const SAVE_KEY = 'heroward_save_v1';
interface SaveData {
  v: 1; money: number; tier: number; built: string[]; pads: Record<string, number>;
  levels?: Record<string, number>;
  /** When the game was last saved (ms), for offline earnings. */
  t?: number;
  /** Estimated base income per second (without the ad boost). */
  rate?: number;
  /** Ad boost seconds left. */
  boost?: number;
  /** Times the player has reborn (permanent income bonus). */
  rebirths?: number;
}

const BOUNDS = { ...BOUNDS_BASE };
const UP_PREFIX = 'up:';

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  private sun = new THREE.DirectionalLight(0xffffff, 2.4);
  private input: Input;
  private hud = new Hud();
  private env: ReturnType<typeof buildEnvironment>;
  private snow: ReturnType<typeof buildSnow> | null = null;
  readonly player: Player;

  money = 0;
  tier = 0;
  private built = new Set<string>();
  private padProgress: Record<string, number> = {};
  private stations = new Map<string, Station>();
  private workers: Worker[] = [];
  private pads: Pad[] = [];
  private colliders: Collider[] = [];
  private zones: Zone[] = [];
  private arrow = buildArrow();
  private camTarget = new THREE.Vector3();
  private camOffset = new THREE.Vector3(0, 16, 11);
  private time = 0;
  private saveT = 0;
  private cashT = 0;
  private resetting = false;
  private levels: Record<string, number> = {};
  /** Ad boost: seconds left. */
  private boostT = 0;
  private adBusy = false;
  /** Income tracking for offline earnings. */
  private rate = 0;
  private rateAcc = 0;
  private rateT = 0;
  private hiddenAt = 0;
  private rebirths = 0;

  get boostMult() { return this.boostT > 0 ? AD_BOOST.mult : 1; }
  get incomeMult() { return HERO_TIERS[this.tier].income * rebirthMult(this.rebirths) * this.boostMult; }

  /**
   * Called by counters on every sale (value already includes all multipliers).
   * `bonus` = rush / VIP extra, taken out so offline earnings use the normal rate.
   */
  noteSale(value: number, bonus = 1) { this.rateAcc += value / this.boostMult / bonus; }

  // ------------------------------------------------------------------ difficulty: rush hour, VIPs, lost customers
  /** Seconds until the next rush / seconds left in the current one. */
  private rushT = RUSH.firstAfter;
  private rushLeft = 0;
  private lostT = 0;
  get rush() { return this.rushLeft > 0; }
  get vipReady() { return this.built.size >= VIP.minLevelBuilds; }

  noteVip(item: ItemType, want: number) {
    this.hud.toast(`👑 VIP wants ${want} ${ITEM_ICON[item]} — hurry, big tip!`, 2600);
    sfx.build();
  }

  noteLostCustomer(c: Customer) {
    sfx.angry();
    floatText(c.vip ? '👑 VIP left!' : '😠 Too slow!', c.pos.clone().setY(2.8), '#ff6b6b');
    // Explain the mechanic once in a while, not on every walk-out.
    if (this.time - this.lostT > 40) {
      this.lostT = this.time;
      this.hud.toast('😠 A customer gave up — keep the stalls stocked!', 2600);
    }
  }

  private updateRush(dt: number) {
    if (this.rushLeft > 0) {
      this.rushLeft = Math.max(0, this.rushLeft - dt);
      if (this.rushLeft === 0) {
        this.rushT = RUSH.every + (Math.random() * 2 - 1) * RUSH.jitter;
        this.hud.toast('✅ Rush hour over!', 1800);
      }
    } else if (this.built.size >= RUSH.minBuilt) {
      this.rushT -= dt;
      if (this.rushT <= 0) {
        this.rushLeft = RUSH.seconds;
        this.hud.toast(`🔥 RUSH HOUR! Prices x${RUSH.priceMult}`, 2600);
        sfx.evolve();
      }
    }
    this.hud.setRush(this.rushLeft);
  }

  constructor(canvas: HTMLCanvasElement) {
    world.scene = this.scene;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // Paler winter sky during the Christmas season.
    const sky = XMAS ? 0xc4dfec : 0x9ad7f0;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(sky, 38, 75);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9c7a4f, 1.2));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.env = buildEnvironment(this.scene);
    if (XMAS) this.snow = buildSnow(this.scene);
    this.input = new Input(canvas, document.getElementById('joy-base')!, document.getElementById('joy-knob')!);
    this.input.onFirstInput = () => { unlockAudio(); this.hud.hideHint(); };
    canvas.addEventListener('pointerdown', unlockAudio);

    this.player = new Player(this.scene);
    this.player.pos.set(0, 0, -1);
    this.scene.add(this.arrow);

    const saved = this.load();
    for (const def of BUILDS) if (def.cost === 0 || saved.data?.built.includes(def.id)) this.construct(def, false);
    this.applyTier(false);
    this.refreshPads();
    this.hud.setMoneyNow(this.money);
    if (!saved.data) this.hud.toast('🐟 Grab fish → 🔪 cut → 🥩 sell!', 3500);

    this.camTarget.copy(this.player.pos);
    this.setupUi();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      pauseMusic(document.hidden);
      if (document.hidden) { this.hiddenAt = Date.now(); this.save(); }
      else if (this.hiddenAt && !this.adBusy) { this.offerOffline(Date.now() - this.hiddenAt); this.hiddenAt = 0; }
    });
    window.addEventListener('pagehide', () => this.save());

    initAds();
    if (saved.data?.t) this.offerOffline(Date.now() - saved.data.t);
  }

  start() {
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ building

  private construct(def: BuildDef, animate: boolean) {
    let st: Station | null = null;
    switch (def.kind) {
      case 'source': st = new SourceStation(def, this.scene); break;
      case 'processor': st = new ProcessorStation(def, this.scene); break;
      case 'counter': st = new CounterStation(def, this.scene); break;
      case 'altar': st = new AltarStation(def, this.scene); break;
      case 'worker': this.spawnWorker(def, animate); break;
    }
    if (st) {
      this.stations.set(def.id, st);
      this.colliders.push(...st.colliders);
      this.zones.push(...st.zones);
      st.setLevel?.(this.levelOf(def.id));
      if (animate) popIn(st.group, 0.5);
    }
    this.built.add(def.id);
    if (def.kind === 'land') this.openLands();
  }

  private levelOf(id: string) { return clamp(this.levels[id] ?? 1, 1, MAX_LEVEL); }

  /** Lands open in order; recompute how far the map goes and how many customers it holds. */
  private openLands() {
    let open = 0;
    while (open < LANDS.length && this.built.has(LANDS[open].id)) open++;
    this.env.setLands(open);
    BOUNDS.maxZ = open === 0 ? BOUNDS_BASE.maxZ : LANDS[open - 1].z1 - FENCE_MARGIN;
    CounterStation.maxLive = CUSTOMERS.maxLive + open * CUSTOMERS.perLand;
  }

  private spawnWorker(def: WorkerDef, animate: boolean) {
    const from = this.stations.get(def.from)?.outZone;
    const to = this.stations.get(def.to)?.inZone;
    if (!from || !to) return;
    const w = new Worker(this.scene, from, to, def.color);
    const p = def.padPos ?? from;
    w.pos.set(p.x, 0, p.z);
    this.workers.push(w);
    this.applyWorkerStats(w);
    if (animate) popIn(w.char.root, 0.5, 0.92);
  }

  private applyWorkerStats(w: Worker) {
    w.speed = 3.2 + this.tier * 0.35;
    w.capacity = 3 + this.tier;
  }

  private refreshPads() {
    for (const def of BUILDS) {
      if (def.cost === 0 || this.built.has(def.id) || this.pads.some((p) => p.id === def.id)) continue;
      if (!def.requires.every((r) => this.built.has(r))) continue;
      const pos = def.padPos ?? ('pos' in def ? def.pos : { x: 0, z: 0 });
      this.pads.push(new Pad(this.scene, def.id, def.id, pos.x, pos.z, def.icon, def.name, def.cost, this.padProgress[def.id] ?? 0));
    }
    const altar = BUILDS.find((b): b is AltarDef => b.kind === 'altar');
    if (altar && this.built.has(altar.id) && this.tier < HERO_TIERS.length - 1 && !this.pads.some((p) => p.id === 'evolve')) {
      const next = HERO_TIERS[this.tier + 1];
      const key = `evolve${this.tier + 1}`;
      this.pads.push(new Pad(this.scene, 'evolve', key, altar.evolvePos.x, altar.evolvePos.z, '⭐', `Evolve: ${next.name}`, next.cost, this.padProgress[key] ?? 0));
    }
    // rebirth, once the last map is fully staffed
    if (this.built.has(REBIRTH.requires) && !this.pads.some((p) => p.id === 'rebirth')) {
      const key = `rebirth${this.rebirths + 1}`;
      this.pads.push(new Pad(this.scene, 'rebirth', key, REBIRTH.padPos.x, REBIRTH.padPos.z, '♻️',
        `Rebirth #${this.rebirths + 1}`, rebirthCost(this.rebirths), this.padProgress[key] ?? 0, 2.2, 'rgba(140,60,200,0.6)'));
    }
    // machine upgrades
    for (const def of BUILDS) {
      if (!isMachine(def) || !this.built.has(def.id)) continue;
      const id = UP_PREFIX + def.id;
      const level = this.levelOf(def.id);
      if (level >= MAX_LEVEL || this.pads.some((p) => p.id === id)) continue;
      const key = `${id}:${level + 1}`;
      this.pads.push(new Pad(this.scene, id, key, def.upPos.x, def.upPos.z, '⬆️', `${def.name} Lv${level + 1}`,
        upgradeCost(def, level), this.padProgress[key] ?? 0, 1.7, 'rgba(30,90,170,0.55)'));
    }
  }

  private completePad(pad: Pad) {
    this.pads = this.pads.filter((p) => p !== pad);
    pad.dispose();
    delete this.padProgress[pad.key];
    const at = new THREE.Vector3(pad.x, 0.6, pad.z);
    if (pad.id === 'rebirth') { this.askRebirth(pad.total); return; }
    if (pad.id === 'evolve') {
      this.tier++;
      this.applyTier(true);
      this.hud.toast(`⭐ Evolved into ${HERO_TIERS[this.tier].name}!`, 2800);
    } else if (pad.id.startsWith(UP_PREFIX)) {
      const id = pad.id.slice(UP_PREFIX.length);
      const def = BUILDS.find((b): b is MachineDef => b.id === id && isMachine(b))!;
      const level = this.levelOf(id) + 1;
      this.levels[id] = level;
      this.stations.get(id)?.setLevel?.(level);
      sfx.build();
      floatText(`LEVEL ${level}!`, at.clone().setY(2.4), '#7fd3ff', 0.8);
      this.hud.toast(`⬆️ ${def.name} → Lv${level}`);
    } else {
      const def = BUILDS.find((b) => b.id === pad.id)!;
      this.construct(def, true);
      sfx.build();
      this.hud.toast(`${def.icon} ${def.name} unlocked!`);
    }
    burst(at, [0xffd43b, 0xffffff, 0x2ecc71], 36, 7);
    navigator.vibrate?.(50);
    this.refreshPads();
    this.save();
  }

  private applyTier(animate: boolean) {
    const t = HERO_TIERS[this.tier];
    this.player.setStyle({ shirt: t.shirt, pants: t.pants, hair: t.hair, accent: t.accent, scale: t.scale, extras: t.extras });
    this.player.speed = t.speed;
    this.player.capacity = t.capacity;
    for (const w of this.workers) this.applyWorkerStats(w);
    this.hud.setHero(this.tier, t, this.rebirths, rebirthMult(this.rebirths));
    if (animate) {
      popIn(this.player.char.root, 0.7, t.scale);
      const p = this.player.pos.clone().setY(1);
      burst(p, [0xffd43b, 0xffffff, 0x9b59b6, 0x3498db], 60, 9);
      floatText('EVOLVED!', p.clone().setY(3), '#ffd43b', 0.8);
      sfx.evolve();
    }
  }

  // ------------------------------------------------------------------ frame

  private update(dt: number) {
    this.time += dt;
    const p = this.player;
    const v = this.input.read();
    p.step(v.x, v.y, dt);
    this.collide(p.pos, 0.38);
    p.tick(dt);

    for (const z of this.zones) {
      if (!insideZone(z, p.pos.x, p.pos.z)) continue;
      if (z.mode === 'cash') this.collectCash(z, dt);
      else p.tryAct(z);
    }
    this.updateRush(dt);
    for (const st of this.stations.values()) st.update(dt, this);
    for (const w of this.workers) w.update(dt);
    this.updatePads(dt);
    updateFx(dt);
    this.env.update(this.time);
    this.snow?.update(dt, this.time, this.camTarget);
    this.updateArrow(dt);
    this.updateCamera(dt);
    this.hud.update(dt, this.money);

    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);
    this.hud.setBoost(this.boostT, this.adBusy);
    // base income per second, smoothed over ~1 minute
    this.rateT += dt;
    if (this.rateT >= 10) {
      const sample = this.rateAcc / this.rateT;
      this.rate = this.rate === 0 ? sample : this.rate * 0.85 + sample * 0.15;
      this.rateAcc = 0;
      this.rateT = 0;
    }

    this.saveT += dt;
    if (this.saveT > 4) { this.saveT = 0; this.save(); }
  }

  private collide(pos: THREE.Vector3, r: number) {
    for (const c of this.colliders) {
      const cx = clamp(pos.x, c.x - c.hw, c.x + c.hw);
      const cz = clamp(pos.z, c.z - c.hd, c.z + c.hd);
      const dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        pos.x = cx + (dx / d) * r;
        pos.z = cz + (dz / d) * r;
      } else {
        const px = c.hw - Math.abs(pos.x - c.x) + r;
        const pz = c.hd - Math.abs(pos.z - c.z) + r;
        if (px < pz) pos.x += Math.sign(pos.x - c.x || 1) * px;
        else pos.z += Math.sign(pos.z - c.z || 1) * pz;
      }
    }
    pos.x = clamp(pos.x, BOUNDS.minX, BOUNDS.maxX);
    pos.z = clamp(pos.z, BOUNDS.minZ, BOUNDS.maxZ);
  }

  private collectCash(zone: Zone, dt: number) {
    this.cashT += dt;
    if (this.cashT < 0.035) return;
    this.cashT = 0;
    const left = zone.pile.items.length;
    const n = left > 30 ? 4 : left > 10 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const it = zone.pile.pop();
      if (!it) break;
      flyObject(it.mesh, () => this.player.chestWorld(), 0.25, 1, () => {
        it.dispose();
        this.money += it.value;
        sfx.cash();
        this.hud.bump();
      });
    }
  }

  private updatePads(dt: number) {
    const p = this.player;
    for (const pad of [...this.pads]) {
      const inside = pad.inside(p.pos.x, p.pos.z);
      pad.animate(dt, inside && this.money > 0);
      if (!inside) { pad.standT = 0; pad.acc = 0; continue; }
      pad.standT += dt;
      if (pad.standT < 0.3 || this.money <= 0) continue;
      pad.acc += Math.max(30, pad.total / 1.8) * dt;
      let amt = Math.floor(pad.acc);
      if (amt < 1) continue;
      pad.acc -= amt;
      amt = Math.min(amt, this.money, pad.remaining);
      this.money -= amt;
      pad.paid += amt;
      pad.billT -= dt;
      if (pad.billT <= 0) {
        pad.billT = 0.07;
        const bill = new Item('cash');
        bill.mesh.position.copy(p.chestWorld());
        this.scene.add(bill.mesh);
        const target = new THREE.Vector3(pad.x, 0.1, pad.z);
        flyObject(bill.mesh, () => target, 0.3, 1.2, () => bill.dispose());
        sfx.pay();
      }
      pad.redraw();
      if (pad.remaining <= 0) this.completePad(pad);
    }
  }

  /** Where the bouncing arrow should point: an affordable pad, or (early game) the next step of the loop. */
  private arrowTarget(): { x: number; z: number } | null {
    // new buildings first, upgrades only when no new building is affordable
    for (const upgrades of [false, true]) {
      let cheapest: Pad | null = null;
      for (const pad of this.pads) {
        if (pad.id.startsWith(UP_PREFIX) !== upgrades) continue;
        if (!cheapest || pad.remaining < cheapest.remaining) cheapest = pad;
      }
      if (cheapest && this.money >= cheapest.remaining) return cheapest;
    }
    if (this.built.size > 4) return null;
    for (const st of this.stations.values()) {
      if (st instanceof CounterStation && st.cashZone.pile.items.length > 0) return st.cashZone;
    }
    const s = this.player.stack;
    if (s.total > 0) {
      for (const st of this.stations.values()) if (st.inZone && st.inZone.accepts === s.kind) return st.inZone;
      return null;
    }
    for (const st of this.stations.values()) {
      if (st instanceof ProcessorStation && st.outZone.pile.items.length > 0) return st.outZone;
    }
    return this.stations.get('dock1')?.outZone ?? null;
  }

  private updateArrow(dt: number) {
    const t = this.arrowTarget();
    const p = this.player.pos;
    if (!t || Math.hypot(t.x - p.x, t.z - p.z) < 1.2) { this.arrow.visible = false; return; }
    this.arrow.visible = true;
    this.arrow.position.set(t.x, 2.3 + Math.abs(Math.sin(this.time * 4)) * 0.45, t.z);
    this.arrow.rotation.y += dt * 2;
  }

  private updateCamera(dt: number) {
    this.camTarget.lerp(this.player.pos, Math.min(1, dt * 6));
    this.camera.position.copy(this.camTarget).add(this.camOffset);
    this.camera.lookAt(this.camTarget);
    this.sun.position.copy(this.camTarget).add(new THREE.Vector3(7, 16, 6));
    this.sun.target.position.copy(this.camTarget);
  }

  private resize() {
    // The canvas box is the screen minus the bottom banner ad (see --ad-h in style.css).
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // portrait phones need the camera further back to see enough width
    const k = this.camera.aspect < 0.8 ? 1.5 : this.camera.aspect < 1.2 ? 1.2 : 1;
    this.camOffset.set(0, 15 * k, 10.5 * k);
  }

  // ------------------------------------------------------------------ ui / save

  private setupUi() {
    const sound = document.getElementById('btn-sound')!;
    const paint = () => { sound.textContent = isMuted() ? '🔇' : '🔊'; };
    paint();
    sound.addEventListener('click', () => { unlockAudio(); setMuted(!isMuted()); paint(); });
    const music = document.getElementById('btn-music')!;
    const paintMusic = () => { music.classList.toggle('off', !isMusicOn()); };
    paintMusic();
    music.addEventListener('click', () => { unlockAudio(); setMusicOn(!isMusicOn()); paintMusic(); });
    const settings = document.getElementById('settings')!;
    const privacy = document.getElementById('btn-privacy')!;
    const syncPrivacy = () => { privacy.hidden = !privacyOptionsRequired(); };
    syncPrivacy();
    window.addEventListener('privacy-options', syncPrivacy);
    document.getElementById('btn-settings')!.addEventListener('click', () => { syncPrivacy(); settings.classList.add('show'); });
    document.getElementById('settings-close')!.addEventListener('click', () => settings.classList.remove('show'));
    privacy.addEventListener('click', () => { settings.classList.remove('show'); void showPrivacyOptions(); });
    document.getElementById('btn-policy')!.addEventListener('click', () => {
      window.open('https://dinhvancntt.github.io/hero-war/privacy.html', '_blank');
    });
    document.getElementById('btn-reset')!.addEventListener('click', () => {
      if (!confirm('Reset all progress?')) return;
      this.resetting = true;
      localStorage.removeItem(SAVE_KEY);
      location.reload();
    });
    this.hud.onBoost = () => void this.watchAdBoost();
  }

  /**
   * Rebirth pad paid in full: confirm, then restart the run keeping only the rebirth count
   * (and any running ad boost). Saying no refunds the money and puts the pad back.
   */
  private askRebirth(cost: number) {
    const n = this.rebirths + 1;
    const from = rebirthMult(this.rebirths), to = rebirthMult(n);
    this.hud.showRebirth(n, from, to, (yes) => {
      if (!yes) {
        this.money += cost;
        this.hud.bump();
        this.refreshPads();
        // don't start charging again until the hero steps off the pad
        const again = this.pads.find((p) => p.id === 'rebirth');
        if (again) again.standT = -1e9;
        this.save();
        return;
      }
      const data: SaveData = {
        v: 1, money: 0, tier: 0, built: [], pads: {}, levels: {}, boost: Math.round(this.boostT), rebirths: n,
      };
      this.resetting = true;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* storage full */ }
      sfx.evolve();
      this.hud.toast(`♻️ Reborn! Income x${to} forever`, 2000);
      window.setTimeout(() => location.reload(), 900);
    });
  }

  /** Rewarded ad → income x AD_BOOST.mult for AD_BOOST.seconds (stacks up to 3 times). */
  private async watchAdBoost() {
    if (this.adBusy) return;
    if (this.boostT > AD_BOOST.seconds * 2) { this.hud.toast('Boost is already full!'); return; }
    const ok = await this.runAd();
    if (!ok) return;
    this.boostT += AD_BOOST.seconds;
    sfx.evolve();
    this.hud.toast(`🚀 Income x${AD_BOOST.mult} for ${Math.round(AD_BOOST.seconds / 60)} min!`, 2600);
    this.save();
  }

  /** Shows a rewarded ad with the game muted. Resolves true if the reward was earned. */
  private async runAd(): Promise<boolean> {
    this.adBusy = true;
    const wasMuted = isMuted();
    setMuted(true);
    try {
      const ok = await showRewarded();
      if (!ok) this.hud.toast('No ad available right now, try again later');
      return ok;
    } finally {
      setMuted(wasMuted);
      this.adBusy = false;
      this.hiddenAt = 0; // the ad covering the screen is not "time away"
    }
  }

  /** Money earned while the app was closed: part of the recent income rate, capped. */
  private offerOffline(ms: number) {
    const sec = Math.min(ms / 1000, OFFLINE.maxHours * 3600);
    if (sec < OFFLINE.minSeconds || this.rate <= 0) return;
    const amount = Math.floor(this.rate * sec * OFFLINE.fraction);
    if (amount < 1) return;
    this.hud.showOffline(amount, sec, AD_BOOST.mult, async (double) => {
      let total = amount;
      if (double && (await this.runAd())) total *= AD_BOOST.mult;
      this.money += total;
      floatText(`+$${total}`, this.player.pos.clone().setY(3), '#7CFC00', 0.9);
      sfx.cash();
      this.hud.bump();
      this.save();
    });
  }

  private save() {
    if (this.resetting) return;
    const pads: Record<string, number> = {};
    for (const p of this.pads) if (p.paid > 0) pads[p.key] = p.paid;
    const data: SaveData = {
      v: 1, money: Math.floor(this.money), tier: this.tier, built: [...this.built], pads,
      levels: this.levels, t: Date.now(), rate: this.rate, boost: Math.round(this.boostT), rebirths: this.rebirths,
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* storage full / private mode */ }
  }

  private load(): { data: SaveData | null } {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { data: null };
      const d = JSON.parse(raw) as SaveData;
      d.built ??= [];
      this.money = Math.max(0, d.money | 0);
      this.tier = clamp(d.tier | 0, 0, HERO_TIERS.length - 1);
      this.padProgress = d.pads ?? {};
      this.levels = d.levels ?? {};
      this.rate = Math.max(0, Number(d.rate) || 0);
      this.boostT = clamp(Number(d.boost) || 0, 0, AD_BOOST.seconds * 3);
      this.rebirths = Math.max(0, Number(d.rebirths) | 0);
      return { data: d };
    } catch {
      return { data: null };
    }
  }
}
