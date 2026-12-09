import * as THREE from 'three';
import {
  CUSTOMERS, CUSTOMER_LANE_X, pileBonusLevels, CUSTOMER_SPAWN_X, ITEM_ICON, ITEM_PRICE, LEVEL_PRICE, LEVEL_SPEED, PATIENCE, RUSH, VIP, gateZ,
  type AltarDef, type CounterDef, type ItemType, type ProcessorDef, type SourceDef,
} from './config';
import { Item, Pile, gridLayout, zoneLayout, type Layout } from './items';
import {
  buildAltar, buildBarn, buildCutter, buildDock, buildField, buildFryer, buildIceCreamMachine, buildOven, buildPond,
  buildStall, buildSushiBar,
} from './models';
import { disposeSprite, makeTextSprite, zoneOutline } from './textures';
import { burst, floatText, world } from './fx';
import { Customer } from './entities';
import { sfx } from './audio';
import type { Game } from './game';

export interface Zone {
  x: number; z: number; hw: number; hd: number;
  mode: 'pickup' | 'drop' | 'cash'; pile: Pile; accepts?: ItemType;
}
export interface Collider { x: number; z: number; hw: number; hd: number }
export interface Station {
  group: THREE.Group; zones: Zone[]; colliders: Collider[];
  inZone?: Zone; outZone?: Zone;
  update(dt: number, game: Game): void;
  /** Machines only: apply an upgrade level (1..MAX_LEVEL). */
  setLevel?(level: number): void;
}

/** Camera-facing sign that can be re-rendered (e.g. when the station levels up). */
class Sign {
  private sprite: THREE.Sprite | null = null;
  constructor(private parent: THREE.Object3D, private pos: THREE.Vector3, private opts: Parameters<typeof makeTextSprite>[1]) {}
  set(text: string) {
    if (this.sprite) { this.sprite.removeFromParent(); disposeSprite(this.sprite); }
    this.sprite = makeTextSprite(text, this.opts);
    this.sprite.position.copy(this.pos);
    this.parent.add(this.sprite);
  }
}

const lvLabel = (l: number) => `Lv${l}`;

export const insideZone = (z: Zone, x: number, zz: number) => Math.abs(x - z.x) <= z.hw && Math.abs(zz - z.z) <= z.hd;

/** Draw a zone outline at a world position (as a child of the station group) and return its anchor. */
function zoneAnchor(group: THREE.Group, wx: number, wz: number, w: number, d: number, y = 0.03) {
  const anchor = new THREE.Group();
  anchor.position.set(wx - group.position.x, y, wz - group.position.z);
  anchor.add(zoneOutline(w, d));
  group.add(anchor);
  return anchor;
}

function makeZone(
  group: THREE.Group, wx: number, wz: number, w: number, d: number,
  mode: Zone['mode'], max: number, layout: Layout, accepts?: ItemType, y = 0.03,
): Zone {
  const pile = new Pile(zoneAnchor(group, wx, wz, w, d, y), layout, max);
  return { x: wx, z: wz, hw: w / 2, hd: d / 2, mode, pile, accepts };
}

function stationGroup(scene: THREE.Scene, x: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}

/** Fishing dock: fish keep arriving from the sea onto a pile you can pick up from. */
export class SourceStation implements Station {
  readonly group: THREE.Group;
  readonly zones: Zone[] = [];
  readonly colliders: Collider[] = [];
  readonly outZone: Zone;
  private bob: THREE.Object3D;
  private spawnAt: THREE.Vector3;
  private style: NonNullable<SourceDef['style']>;
  private sign: Sign;
  private speed = 1;
  private t = 0;
  private time = Math.random() * 10;

  constructor(public def: SourceDef, scene: THREE.Scene, prefill = 6) {
    this.group = stationGroup(scene, def.pos.x, def.pos.z);
    this.style = def.style ?? 'dock';
    const out = def.outPos ?? def.pos;
    if (this.style !== 'dock') {
      // land sources: pond / barn / field, pickup zone off to the side
      const signStyle = { bg: 'rgba(255,255,255,0.9)', color: '#1f618d', height: 0.5, size: 40 };
      if (this.style === 'pond') {
        const pond = buildPond();
        this.group.add(pond.group);
        this.bob = pond.water;
        this.spawnAt = new THREE.Vector3(def.pos.x, 0.3, def.pos.z);
        this.colliders.push({ x: def.pos.x, z: def.pos.z, hw: 1.75, hd: 1.75 });
        this.sign = new Sign(this.group, new THREE.Vector3(0, 1.6, 0), signStyle);
      } else if (this.style === 'barn') {
        const barn = buildBarn();
        this.group.add(barn.group);
        this.bob = barn.water;
        this.spawnAt = new THREE.Vector3(def.pos.x, 0.5, def.pos.z + 0.4);
        this.colliders.push({ x: def.pos.x, z: def.pos.z + 0.3, hw: 1.3, hd: 1.6 });
        this.sign = new Sign(this.group, new THREE.Vector3(0, 2.75, -0.6), signStyle);
      } else {
        const field = buildField();
        this.group.add(field.group);
        this.bob = field.water;
        this.spawnAt = new THREE.Vector3(def.pos.x, 0.6, def.pos.z);
        this.colliders.push({ x: def.pos.x, z: def.pos.z, hw: 1.7, hd: 1.5 });
        this.sign = new Sign(this.group, new THREE.Vector3(0, 2.1, -1.4), signStyle);
      }
      this.outZone = makeZone(this.group, out.x, out.z, 2, 2, 'pickup', def.capacity, zoneLayout(def.output));
    } else {
      const dock = buildDock(!!def.barrel);
      this.group.add(dock.group);
      this.bob = dock.boat;
      this.spawnAt = new THREE.Vector3(def.pos.x + 1.4, 0.4, def.pos.z - 4.4); // from the boat
      this.outZone = makeZone(this.group, out.x, out.z, 2.8, 2.8, 'pickup', def.capacity, zoneLayout(def.output), undefined, 0.11);
      this.sign = new Sign(this.group, new THREE.Vector3(0, 1.9, -1.8), { bg: 'rgba(255,255,255,0.9)', color: '#1f618d', height: 0.5, size: 40 });
    }
    this.zones.push(this.outZone);
    this.setLevel(1);
    for (let i = 0; i < prefill; i++) this.outZone.pile.spawn(def.output);
  }

  setLevel(level: number) {
    this.speed = LEVEL_SPEED[level - 1];
    this.outZone.pile.max = this.def.capacity + pileBonusLevels(level) * 8;
    this.sign.set(`${ITEM_ICON[this.def.output]} ${lvLabel(level)}`);
  }

  update(dt: number) {
    this.time += dt;
    if (this.style === 'pond') {
      this.bob.position.y = 0.05 + Math.sin(this.time * 1.5) * 0.015;
    } else if (this.style === 'barn') {
      this.bob.position.y = 0.3 + Math.sin(this.time * 2) * 0.01;
    } else if (this.style === 'field') {
      this.bob.rotation.z = Math.sin(this.time * 1.3) * 0.08;
    } else {
      this.bob.position.y = -0.05 + Math.sin(this.time * 2) * 0.05;
      this.bob.rotation.z = Math.sin(this.time * 1.4) * 0.05;
    }
    this.t += dt;
    if (this.t < this.def.interval / this.speed) return;
    this.t = 0;
    const p = this.outZone.pile;
    if (p.total >= p.max) return;
    const it = new Item(this.def.output);
    it.mesh.position.copy(this.spawnAt);
    world.scene.add(it.mesh);
    p.receive(it, 0.55, 1.8);
  }
}

/** Turns one item type into another (fish → steak, steak → sushi). */
export class ProcessorStation implements Station {
  readonly group: THREE.Group;
  readonly zones: Zone[] = [];
  readonly colliders: Collider[];
  readonly inZone: Zone;
  readonly outZone: Zone;
  private workPile: Pile;
  private tool: THREE.Object3D;
  private sign: Sign;
  private speed = 1;
  private t = 0;

  constructor(public def: ProcessorDef, scene: THREE.Scene) {
    this.group = stationGroup(scene, def.pos.x, def.pos.z);
    const model =
      def.style === 'cutter' ? buildCutter()
      : def.style === 'fryer' ? buildFryer()
      : def.style === 'icecream' ? buildIceCreamMachine()
      : def.style === 'oven' ? buildOven()
      : buildSushiBar();
    this.group.add(model.group);
    this.tool = model.tool;
    this.workPile = new Pile(model.work, () => new THREE.Vector3(), 1);
    this.inZone = makeZone(this.group, def.inPos.x, def.inPos.z, 2, 2, 'drop', 24, zoneLayout(def.input), def.input);
    this.outZone = makeZone(this.group, def.outPos.x, def.outPos.z, 2, 2, 'pickup', def.capacity, zoneLayout(def.output));
    this.zones.push(this.inZone, this.outZone);
    this.colliders = [{ x: def.pos.x, z: def.pos.z, hw: 1.25, hd: 0.72 }];
    this.sign = new Sign(this.group, new THREE.Vector3(0, 2.75, -0.4), { bg: 'rgba(255,255,255,0.9)', color: '#3b2a14', height: 0.5, size: 40 });
    this.setLevel(1);
  }

  setLevel(level: number) {
    this.speed = LEVEL_SPEED[level - 1];
    this.inZone.pile.max = 24 + pileBonusLevels(level) * 8;
    this.outZone.pile.max = this.def.capacity + pileBonusLevels(level) * 10;
    this.sign.set(`${ITEM_ICON[this.def.input]} ➜ ${ITEM_ICON[this.def.output]}  ${lvLabel(level)}`);
  }

  update(dt: number) {
    const wp = this.workPile;
    const inP = this.inZone.pile, outP = this.outZone.pile;
    if (wp.total === 0 && inP.items.length > 0 && outP.total < outP.max) {
      wp.receive(inP.pop()!, 0.3, 0.9);
      this.t = 0;
    }
    if (wp.items.length === 1) {
      this.t += dt;
      this.tool.rotation.z = 0.15 + Math.abs(Math.sin(this.t * 12 * this.speed)) * 0.9;
      if (this.t >= this.def.interval / this.speed) {
        this.t = 0;
        const old = wp.pop()!;
        const p = old.mesh.position.clone();
        old.dispose();
        const out = new Item(this.def.output);
        out.mesh.position.copy(p);
        world.scene.add(out.mesh);
        outP.receive(out, 0.35, 1.2);
        burst(p, [0xffffff, 0xe74c3c], 6, 2.5);
      }
    } else {
      this.tool.rotation.z = 0.5;
    }
  }
}

/** Selling stall: customers queue up, take items from the shelf and leave cash on the cash zone. */
export class CounterStation implements Station {
  readonly group: THREE.Group;
  readonly zones: Zone[];
  readonly colliders: Collider[];
  readonly inZone: Zone;
  readonly cashZone: Zone;
  readonly shelf: Pile;
  private queue: Customer[] = [];
  private leaving: Customer[] = [];
  private spawnT = 1;
  private sign: Sign;
  private level = 1;

  constructor(public def: CounterDef, scene: THREE.Scene) {
    this.group = stationGroup(scene, def.pos.x, def.pos.z);
    const stall = buildStall(def.accent);
    this.group.add(stall.group);
    this.shelf = new Pile(stall.shelf, gridLayout(5, 2, 0.46, 0.5), 30);
    zoneAnchor(this.group, def.dropPos.x, def.dropPos.z, 1.8, 1.8);
    this.inZone = { x: def.dropPos.x, z: def.dropPos.z, hw: 0.9, hd: 0.9, mode: 'drop', pile: this.shelf, accepts: def.item };
    this.cashZone = makeZone(this.group, def.cashPos.x, def.cashPos.z, 2, 1.6, 'cash', 9999, zoneLayout('cash'));
    this.zones = [this.inZone, this.cashZone];
    this.colliders = [{ x: def.pos.x, z: def.pos.z, hw: 1.35, hd: 0.72 }];
    this.sign = new Sign(this.group, new THREE.Vector3(1.25, 2.65, -0.55), { bg: 'rgba(255,255,255,0.92)', color: '#2e7d32', height: 0.55, size: 44 });
    this.setLevel(1);
  }

  /** Price of one item before the hero / ad multipliers. */
  get price() { return (ITEM_PRICE[this.def.item] ?? 1) * LEVEL_PRICE[this.level - 1]; }
  private get speed() { return LEVEL_SPEED[this.level - 1]; }
  private maxQueue(rush: boolean) { return (this.level >= 3 ? 5 : 4) + (rush ? RUSH.extraQueue : 0); }
  /** Customers walking around the whole map (all counters) — keeps crowds under control. */
  static live = 0;
  /** Raised by the game for every opened land. */
  static maxLive = CUSTOMERS.maxLive;
  /** Seconds until this counter may get another VIP. */
  private vipT = VIP.cooldown;

  /** Items the current queue still wants that the shelf can't cover yet. */
  private get shortfall() {
    let want = 0;
    for (const c of this.queue) want += c.want - c.got;
    return want - this.shelf.items.length;
  }

  setLevel(level: number) {
    this.level = level;
    this.shelf.max = 30 + pileBonusLevels(level) * 10;
    this.sign.set(`${ITEM_ICON[this.def.item]} $${Math.round(this.price)}  ${lvLabel(level)}`);
  }

  private slot(i: number) {
    return new THREE.Vector3(this.def.queuePos.x, 0, this.def.queuePos.z + i * 1.1);
  }

  /** Customers come and go through a gate in the right fence right beside this stall. */
  private get gate() { return gateZ(this.def); }
  private exitPath(c: Customer) {
    return [
      new THREE.Vector3(CUSTOMER_LANE_X, 0, c.pos.z),
      new THREE.Vector3(CUSTOMER_LANE_X, 0, this.gate),
      new THREE.Vector3(CUSTOMER_SPAWN_X, 0, this.gate),
    ];
  }

  private spawnCustomer(game: Game) {
    const rush = game.rush;
    const vip = game.vipReady && this.vipT <= 0 && !this.queue.some((c) => c.vip) && Math.random() < VIP.chance;
    let want: number, patience: number;
    if (vip) {
      this.vipT = VIP.cooldown;
      want = VIP.minWant + Math.floor(Math.random() * (VIP.maxWant - VIP.minWant + 1));
      patience = VIP.patience;
    } else {
      const maxWant = 3 + Math.floor((this.level - 1) / 2);
      want = 1 + Math.floor(Math.random() * maxWant);
      patience = (PATIENCE.base + want * PATIENCE.perItem) * (rush ? RUSH.patienceMult : 1);
    }
    // Customers further back in a long line get a little extra time.
    patience += this.queue.length * 3;
    CounterStation.live++;
    const c = new Customer(world.scene, this.def.item, want, patience, vip);
    const s = this.slot(this.queue.length);
    c.pos.set(CUSTOMER_SPAWN_X + Math.random() * 1.5, 0, this.gate);
    c.setPath([
      new THREE.Vector3(CUSTOMER_LANE_X, 0, this.gate),
      new THREE.Vector3(CUSTOMER_LANE_X, 0, s.z),
      s,
    ]);
    this.queue.push(c);
    if (vip) game.noteVip(this.def.item, want);
  }

  update(dt: number, game: Game) {
    const rush = game.rush;
    this.spawnT -= dt;
    this.vipT -= dt;
    // Don't let a crowd build up: limited line length, a global cap, and no new
    // customers while the shelf is already well short of what the line wants.
    // During a rush the limits loosen and customers come much faster.
    if (
      this.spawnT <= 0 &&
      this.queue.length < this.maxQueue(rush) &&
      CounterStation.live < CounterStation.maxLive + (rush ? RUSH.extraLive : 0) &&
      (rush || this.shortfall < 4)
    ) {
      this.spawnT = (2.0 + Math.random() * 2.0) / Math.sqrt(this.speed) / (rush ? RUSH.spawnMult : 1);
      this.spawnCustomer(game);
    }
    for (const c of this.queue) c.update(dt);
    for (const c of this.leaving) c.update(dt);

    // Out of patience → walk off angry, no sale. Whatever they already took is lost.
    let left = false;
    this.queue = this.queue.filter((c) => {
      if (!c.wait(dt)) return true;
      c.leave(this.exitPath(c), true);
      this.leaving.push(c);
      game.noteLostCustomer(c);
      left = true;
      return false;
    });
    if (left) this.queue.forEach((c, i) => c.setPath([this.slot(i)]));

    const f = this.queue[0];
    if (f && f.arrived) {
      if (f.got < f.want) {
        f.buyT += dt;
        if (f.buyT >= 0.3 / this.speed && this.shelf.items.length > 0) {
          f.buyT = 0;
          f.bag.receive(this.shelf.pop()!, 0.3, 0.9);
          f.served(PATIENCE.refundPerItem);
        }
      } else if (f.bag.incoming === 0) {
        const bonus = (f.vip ? VIP.priceMult : 1) * (rush ? RUSH.priceMult : 1);
        const value = Math.round(this.price * game.incomeMult * bonus);
        const bills = Math.min(f.want, 12);
        const per = Math.round((value * f.want) / bills);
        for (let i = 0; i < bills; i++) {
          const bill = new Item('cash', per);
          bill.mesh.position.copy(f.pos).setY(1.1);
          world.scene.add(bill.mesh);
          this.cashZone.pile.receive(bill, 0.4 + i * 0.07, 1.4);
        }
        const total = per * bills;
        floatText(`${f.vip ? '👑 ' : ''}+$${total}`, f.pos.clone().setY(2.8), f.vip ? '#ffd43b' : '#7CFC00');
        sfx.sold();
        game.noteSale(total, bonus);
        f.leave(this.exitPath(f));
        this.leaving.push(f);
        this.queue.shift();
        this.queue.forEach((c, i) => c.setPath([this.slot(i)]));
      }
    }
    this.leaving = this.leaving.filter((c) => {
      if (!c.gone) return true;
      c.dispose();
      CounterStation.live--;
      return false;
    });
  }
}

/** Hero Altar: where the hero evolves. */
export class AltarStation implements Station {
  readonly group: THREE.Group;
  readonly zones: Zone[] = [];
  readonly colliders: Collider[];
  private crystal: THREE.Object3D;
  private ring: THREE.Object3D;
  private t = 0;
  constructor(public def: AltarDef, scene: THREE.Scene) {
    this.group = stationGroup(scene, def.pos.x, def.pos.z);
    const a = buildAltar();
    this.group.add(a.group);
    this.crystal = a.crystal;
    this.ring = a.ring;
    this.colliders = [{ x: def.pos.x, z: def.pos.z, hw: 1.0, hd: 1.0 }];
  }
  update(dt: number) {
    this.t += dt;
    this.crystal.rotation.y += dt * 1.5;
    this.crystal.position.y = 2.0 + Math.sin(this.t * 2) * 0.15;
    this.ring.rotation.z += dt;
    this.ring.position.y = this.crystal.position.y;
  }
}
