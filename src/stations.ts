import * as THREE from 'three';
import {
  CUSTOMER_LANE_X, CUSTOMER_SPAWN_Z, ITEM_ICON, ITEM_PRICE,
  type AltarDef, type CounterDef, type ItemType, type ProcessorDef, type SourceDef,
} from './config';
import { Item, Pile, gridLayout, zoneLayout, type Layout } from './items';
import { buildAltar, buildCutter, buildDock, buildStall, buildSushiBar } from './models';
import { makeTextSprite, zoneOutline } from './textures';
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
}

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
  private boat: THREE.Object3D;
  private t = 0;
  private time = Math.random() * 10;

  constructor(public def: SourceDef, scene: THREE.Scene, prefill = 6) {
    this.group = stationGroup(scene, def.pos.x, def.pos.z);
    const dock = buildDock(!!def.barrel);
    this.group.add(dock.group);
    this.boat = dock.boat;
    this.outZone = makeZone(this.group, def.pos.x, def.pos.z, 2.8, 2.8, 'pickup', def.capacity, zoneLayout(def.output), undefined, 0.11);
    this.zones.push(this.outZone);
    for (let i = 0; i < prefill; i++) this.outZone.pile.spawn(def.output);
  }

  update(dt: number) {
    this.time += dt;
    this.boat.position.y = -0.05 + Math.sin(this.time * 2) * 0.05;
    this.boat.rotation.z = Math.sin(this.time * 1.4) * 0.05;
    this.t += dt;
    if (this.t < this.def.interval) return;
    this.t = 0;
    const p = this.outZone.pile;
    if (p.total >= p.max) return;
    const it = new Item(this.def.output);
    it.mesh.position.set(this.def.pos.x + 1.4, 0.4, this.def.pos.z - 4.4); // from the boat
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
  private t = 0;

  constructor(public def: ProcessorDef, scene: THREE.Scene) {
    this.group = stationGroup(scene, def.pos.x, def.pos.z);
    const model = def.style === 'cutter' ? buildCutter() : buildSushiBar();
    this.group.add(model.group);
    this.tool = model.tool;
    this.workPile = new Pile(model.work, () => new THREE.Vector3(), 1);
    this.inZone = makeZone(this.group, def.inPos.x, def.inPos.z, 2, 2, 'drop', 24, zoneLayout(def.input), def.input);
    this.outZone = makeZone(this.group, def.outPos.x, def.outPos.z, 2, 2, 'pickup', def.capacity, zoneLayout(def.output));
    this.zones.push(this.inZone, this.outZone);
    this.colliders = [{ x: def.pos.x, z: def.pos.z, hw: 1.25, hd: 0.72 }];
    const sign = makeTextSprite(`${ITEM_ICON[def.input]} ➜ ${ITEM_ICON[def.output]}`, { bg: 'rgba(255,255,255,0.9)', color: '#3b2a14', height: 0.5, size: 40 });
    sign.position.set(0, 2.6, -0.4);
    this.group.add(sign);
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
      this.tool.rotation.z = 0.15 + Math.abs(Math.sin(this.t * 12)) * 0.9;
      if (this.t >= this.def.interval) {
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
    const sign = makeTextSprite(`${ITEM_ICON[def.item]} $${ITEM_PRICE[def.item]}`, { bg: 'rgba(255,255,255,0.92)', color: '#2e7d32', height: 0.55, size: 44 });
    sign.position.set(1.25, 2.65, -0.55);
    this.group.add(sign);
  }

  private slot(i: number) {
    return new THREE.Vector3(this.def.queuePos.x, 0, this.def.queuePos.z + i * 1.1);
  }

  update(dt: number, game: Game) {
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.queue.length < 4) {
      this.spawnT = 2.2 + Math.random() * 2.8;
      const c = new Customer(world.scene, this.def.item, 1 + Math.floor(Math.random() * 3));
      const s = this.slot(this.queue.length);
      c.pos.set(CUSTOMER_LANE_X, 0, CUSTOMER_SPAWN_Z);
      c.setPath([new THREE.Vector3(CUSTOMER_LANE_X, 0, s.z), s]);
      this.queue.push(c);
    }
    for (const c of this.queue) c.update(dt);
    for (const c of this.leaving) c.update(dt);

    const f = this.queue[0];
    if (f && f.arrived) {
      if (f.got < f.want) {
        f.buyT += dt;
        if (f.buyT >= 0.3 && this.shelf.items.length > 0) {
          f.buyT = 0;
          f.bag.receive(this.shelf.pop()!, 0.3, 0.9);
          f.got++;
          f.refresh();
        }
      } else if (f.bag.incoming === 0) {
        const value = Math.round((ITEM_PRICE[this.def.item] ?? 1) * game.incomeMult);
        for (let i = 0; i < f.want; i++) {
          const bill = new Item('cash', value);
          bill.mesh.position.copy(f.pos).setY(1.1);
          world.scene.add(bill.mesh);
          this.cashZone.pile.receive(bill, 0.4 + i * 0.07, 1.4);
        }
        floatText(`+$${value * f.want}`, f.pos.clone().setY(2.8), '#7CFC00');
        sfx.sold();
        f.leave([new THREE.Vector3(CUSTOMER_LANE_X, 0, f.pos.z), new THREE.Vector3(CUSTOMER_LANE_X, 0, CUSTOMER_SPAWN_Z)]);
        this.leaving.push(f);
        this.queue.shift();
        this.queue.forEach((c, i) => c.setPath([this.slot(i)]));
      }
    }
    this.leaving = this.leaving.filter((c) => {
      if (!c.gone) return true;
      c.dispose();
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
