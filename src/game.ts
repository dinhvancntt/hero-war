import * as THREE from 'three';
import { BUILDS, HERO_TIERS, type AltarDef, type BuildDef, type WorkerDef } from './config';
import { world, updateFx, burst, floatText, flyObject, popIn } from './fx';
import { Player, Worker } from './entities';
import {
  AltarStation, CounterStation, ProcessorStation, SourceStation, insideZone,
  type Collider, type Station, type Zone,
} from './stations';
import { Pad } from './pad';
import { Item } from './items';
import { buildEnvironment } from './environment';
import { buildArrow } from './models';
import { Input } from './input';
import { Hud } from './hud';
import { sfx, unlockAudio, setMuted, isMuted } from './audio';
import { clamp } from './util';

const SAVE_KEY = 'heroward_save_v1';
interface SaveData { v: 1; money: number; tier: number; built: string[]; pads: Record<string, number> }

const BOUNDS = { minX: -8.4, maxX: 8.4, minZ: -12.6, maxZ: 12.5 };

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  private sun = new THREE.DirectionalLight(0xffffff, 2.4);
  private input: Input;
  private hud = new Hud();
  private env: ReturnType<typeof buildEnvironment>;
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

  get incomeMult() { return HERO_TIERS[this.tier].income; }

  constructor(canvas: HTMLCanvasElement) {
    world.scene = this.scene;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene.background = new THREE.Color(0x9ad7f0);
    this.scene.fog = new THREE.Fog(0x9ad7f0, 38, 75);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9c7a4f, 1.2));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.env = buildEnvironment(this.scene);
    this.input = new Input(canvas, document.getElementById('joy-base')!, document.getElementById('joy-knob')!);
    this.input.onFirstInput = () => { unlockAudio(); this.hud.hideHint(); };
    canvas.addEventListener('pointerdown', unlockAudio);

    this.player = new Player(this.scene);
    this.player.pos.set(0, 0, -1);
    this.scene.add(this.arrow);

    const saved = this.load();
    for (const def of BUILDS) if (def.cost === 0 || saved.has(def.id)) this.construct(def, false);
    this.applyTier(false);
    this.refreshPads();
    this.hud.setMoneyNow(this.money);
    if (saved.size === 0) this.hud.toast('🐟 Grab fish → 🔪 cut → 🥩 sell!', 3500);

    this.camTarget.copy(this.player.pos);
    this.setupUi();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    window.addEventListener('pagehide', () => this.save());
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
      if (animate) popIn(st.group, 0.5);
    }
    this.built.add(def.id);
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
  }

  private completePad(pad: Pad) {
    this.pads = this.pads.filter((p) => p !== pad);
    pad.dispose();
    delete this.padProgress[pad.key];
    const at = new THREE.Vector3(pad.x, 0.6, pad.z);
    if (pad.id === 'evolve') {
      this.tier++;
      this.applyTier(true);
      this.hud.toast(`⭐ Evolved into ${HERO_TIERS[this.tier].name}!`, 2800);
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
    this.hud.setHero(this.tier, t);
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
    for (const st of this.stations.values()) st.update(dt, this);
    for (const w of this.workers) w.update(dt);
    this.updatePads(dt);
    updateFx(dt);
    this.env.update(this.time);
    this.updateArrow(dt);
    this.updateCamera(dt);
    this.hud.update(dt, this.money);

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
    let cheapest: Pad | null = null;
    for (const pad of this.pads) if (!cheapest || pad.remaining < cheapest.remaining) cheapest = pad;
    if (cheapest && this.money >= cheapest.remaining) return cheapest;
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
    const w = window.innerWidth, h = window.innerHeight;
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
    document.getElementById('btn-reset')!.addEventListener('click', () => {
      if (!confirm('Reset all progress?')) return;
      this.resetting = true;
      localStorage.removeItem(SAVE_KEY);
      location.reload();
    });
  }

  private save() {
    if (this.resetting) return;
    const pads: Record<string, number> = {};
    for (const p of this.pads) if (p.paid > 0) pads[p.key] = p.paid;
    const data: SaveData = { v: 1, money: Math.floor(this.money), tier: this.tier, built: [...this.built], pads };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* storage full / private mode */ }
  }

  private load(): Set<string> {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return new Set();
      const d = JSON.parse(raw) as SaveData;
      this.money = Math.max(0, d.money | 0);
      this.tier = clamp(d.tier | 0, 0, HERO_TIERS.length - 1);
      this.padProgress = d.pads ?? {};
      return new Set(d.built ?? []);
    } catch {
      return new Set();
    }
  }
}
