import * as THREE from 'three';
import { ITEM_ICON, type ItemType } from './config';
import { buildCharacter, animateCharacter, type Character, type CharStyle } from './models';
import { Pile, stackLayout } from './items';
import { Bubble } from './textures';
import { sfx } from './audio';
import { lerpAngle } from './util';
import type { Zone } from './stations';

/** Anything that walks around carrying a stack of items on its back (the hero and helper workers). */
export class Carrier {
  readonly group = new THREE.Group();
  readonly backAnchor = new THREE.Object3D();
  readonly chest = new THREE.Object3D();
  char!: Character;
  stack: Pile;
  speed = 4;
  capacity = 5;
  moving = false;
  playSounds = false;
  protected phase = 0;
  protected heading = 0;
  protected t = 0;
  protected actT = 1;
  protected actInterval = 0.085;

  constructor(style: CharStyle, scene: THREE.Scene) {
    this.group.add(this.backAnchor, this.chest);
    this.setStyle(style);
    this.stack = new Pile(this.backAnchor, stackLayout(), this.capacity);
    scene.add(this.group);
  }

  get pos() { return this.group.position; }

  setStyle(s: CharStyle) {
    if (this.char) this.group.remove(this.char.root);
    this.char = buildCharacter(s);
    this.group.add(this.char.root);
    const sc = s.scale ?? 1;
    this.backAnchor.position.set(0, 0.8 * sc, -0.45 * sc);
    this.chest.position.set(0, 1.1 * sc, 0);
  }

  chestWorld() { return this.chest.getWorldPosition(new THREE.Vector3()); }

  /** Move along (dx, dz). Magnitude up to 1 scales speed (analog joystick). */
  step(dx: number, dz: number, dt: number) {
    const len = Math.hypot(dx, dz);
    this.moving = len > 0.05;
    if (!this.moving) return;
    const s = this.speed * Math.min(1, len);
    this.pos.x += (dx / len) * s * dt;
    this.pos.z += (dz / len) * s * dt;
    this.heading = lerpAngle(this.heading, Math.atan2(dx, dz), Math.min(1, dt * 14));
    this.group.rotation.y = this.heading;
    this.phase += dt * s * 2.4;
  }

  faceTowards(angle: number, dt: number) {
    this.heading = lerpAngle(this.heading, angle, Math.min(1, dt * 10));
    this.group.rotation.y = this.heading;
  }

  tick(dt: number) {
    this.t += dt;
    this.actT = Math.min(1, this.actT + dt);
    this.stack.max = this.capacity;
    animateCharacter(this.char, this.moving, this.phase, this.t);
  }

  /** Pick up from / drop onto a zone. Returns true if an item moved. */
  tryAct(zone: Zone): boolean {
    if (this.actT < this.actInterval) return false;
    const p = zone.pile;
    if (zone.mode === 'pickup') {
      const top = p.items[p.items.length - 1];
      if (!top || !this.stack.canAccept(top.type)) return false;
      this.stack.receive(p.pop()!, 0.22, 0.9);
      this.actT = 0;
      if (this.playSounds) sfx.pick();
      return true;
    }
    if (zone.mode === 'drop') {
      const t = zone.accepts;
      if (!t || this.stack.items.length === 0 || this.stack.kind !== t || !p.canAccept(t)) return false;
      p.receive(this.stack.pop()!, 0.25, 1.1);
      this.actT = 0;
      if (this.playSounds) sfx.drop();
      return true;
    }
    return false;
  }
}

export class Player extends Carrier {
  constructor(scene: THREE.Scene) {
    super({ shirt: 0x2f7bff, pants: 0x1d3f8f, hair: 0x2a5bff }, scene);
    this.playSounds = true;
  }
}

/** Helper NPC: walks between a pickup zone and a drop zone forever. */
export class Worker extends Carrier {
  private state: 'toPick' | 'pick' | 'toDrop' | 'drop' = 'toPick';
  private wait = 0;
  constructor(scene: THREE.Scene, public pickZone: Zone, public dropZone: Zone, color: number) {
    super({ shirt: color, pants: 0x34495e, hair: 0x5d4037, hairStyle: 'cap', accent: 0xf1c40f, scale: 0.92 }, scene);
    this.speed = 3.2;
    this.capacity = 3;
  }

  private goTo(z: Zone, dt: number) {
    const dx = z.x - this.pos.x, dz = z.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) { this.moving = false; return true; }
    this.step(dx / d, dz / d, dt);
    return false;
  }

  update(dt: number) {
    this.tick(dt);
    switch (this.state) {
      case 'toPick':
        if (this.goTo(this.pickZone, dt)) { this.state = 'pick'; this.wait = 0; }
        break;
      case 'pick':
        this.moving = false;
        this.wait += dt;
        this.tryAct(this.pickZone);
        if (this.stack.total >= this.capacity || (this.stack.total > 0 && this.wait > 2.5)) this.state = 'toDrop';
        break;
      case 'toDrop':
        if (this.goTo(this.dropZone, dt)) this.state = 'drop';
        break;
      case 'drop':
        this.moving = false;
        this.tryAct(this.dropZone);
        if (this.stack.total === 0) this.state = 'toPick';
        break;
    }
  }
}

const SHIRTS = [0xe74c3c, 0xf39c12, 0x9b59b6, 0x1abc9c, 0xe84393, 0x00b894, 0x6c5ce7, 0xfd79a8];
const HAIRS = [0x2d1b0e, 0x5d4037, 0xf1c40f, 0x111111, 0xa0522d, 0x7f8c8d];
const SKINS = [0xf3c29b, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export class Customer {
  readonly group = new THREE.Group();
  readonly bag: Pile;
  private char: Character;
  private bubble = new Bubble();
  private path: THREE.Vector3[] = [];
  got = 0;
  buyT = 0;
  leaving = false;
  gone = false;
  private speed = 3 + Math.random() * 0.6;
  private phase = 0;
  private heading = Math.PI;
  private t = 0;
  /** Seconds of patience left / the full amount (counts down once at the queue spot). */
  patience: number;
  readonly maxPatience: number;
  /** Left without buying (ran out of patience). */
  angry = false;

  constructor(
    scene: THREE.Scene, public item: ItemType, public want: number,
    patience: number, public vip = false,
  ) {
    this.patience = this.maxPatience = patience;
    this.char = buildCharacter({
      shirt: vip ? 0xf1c40f : pick(SHIRTS), pants: vip ? 0x2c3e50 : 0x34495e, hair: pick(HAIRS), skin: pick(SKINS),
      hairStyle: 'round', scale: vip ? 1.05 : 0.9,
    });
    this.group.add(this.char.root);
    const bagAnchor = new THREE.Object3D();
    bagAnchor.position.set(0, 0.85, 0.4);
    this.group.add(bagAnchor);
    this.bag = new Pile(bagAnchor, stackLayout(), 20);
    this.bubble.sprite.position.y = 2.35;
    this.group.add(this.bubble.sprite);
    this.refresh();
    scene.add(this.group);
  }

  get pos() { return this.group.position; }
  get arrived() { return !this.leaving && this.path.length === 0; }
  setPath(points: THREE.Vector3[]) { this.path = points.map((p) => p.clone()); }

  refresh() {
    if (this.angry) { this.bubble.set('😠', undefined, this.vip); return; }
    if (this.got >= this.want) { this.bubble.set(this.vip ? '🤩' : '😊', undefined, this.vip); return; }
    const txt = `${this.vip ? '👑' : ITEM_ICON[this.item]} ${this.want - this.got}`;
    this.bubble.set(txt, this.leaving ? undefined : this.patience / this.maxPatience, this.vip);
  }

  /** Burns patience; returns true when it just ran out. */
  wait(dt: number) {
    if (this.leaving || this.got >= this.want || this.path.length > 0) return false;
    this.patience = Math.max(0, this.patience - dt);
    this.refresh();
    return this.patience <= 0;
  }

  /** Each item handed over calms them down a little. */
  served(refund: number) {
    this.got++;
    this.patience = Math.min(this.maxPatience, this.patience + refund);
    this.refresh();
  }

  leave(points: THREE.Vector3[], angry = false) {
    this.leaving = true;
    this.angry = angry;
    if (angry) this.speed *= 1.3;
    this.refresh();
    this.setPath(points);
  }

  update(dt: number) {
    this.t += dt;
    const tgt = this.path[0];
    let moving = false;
    if (tgt) {
      const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      const stepLen = this.speed * dt;
      if (d <= stepLen) {
        this.pos.x = tgt.x;
        this.pos.z = tgt.z;
        this.path.shift();
      } else {
        this.pos.x += (dx / d) * stepLen;
        this.pos.z += (dz / d) * stepLen;
        moving = true;
        this.heading = lerpAngle(this.heading, Math.atan2(dx, dz), Math.min(1, dt * 10));
        this.phase += dt * this.speed * 2.4;
      }
    } else if (this.leaving) {
      this.gone = true;
    } else {
      this.heading = lerpAngle(this.heading, -Math.PI / 2, Math.min(1, dt * 8)); // face the counter (-x)
    }
    this.group.rotation.y = this.heading;
    animateCharacter(this.char, moving, this.phase, this.t);
  }

  dispose() {
    this.group.removeFromParent();
    this.bubble.dispose();
  }
}
