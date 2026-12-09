import * as THREE from 'three';
import { ITEM_HEIGHT, type ItemType } from './config';
import { makeItemMesh } from './models';
import { flyObject, popIn, world } from './fx';

export class Item {
  readonly mesh: THREE.Object3D;
  readonly yaw: number;
  constructor(public readonly type: ItemType, public value = 0) {
    this.mesh = makeItemMesh(type);
    this.yaw = type === 'cash' ? 0 : (Math.random() - 0.5) * 0.35;
  }
  dispose() {
    this.mesh.removeFromParent();
  }
}

/** Where the i-th item of a pile sits, relative to the pile anchor. */
export type Layout = (i: number, type: ItemType) => THREE.Vector3;

export const stackLayout = (): Layout => (i, t) => new THREE.Vector3(0, i * ITEM_HEIGHT[t], 0);

export const gridLayout = (cols: number, rows: number, sx: number, sz: number): Layout => (i, t) => {
  const per = cols * rows;
  const layer = Math.floor(i / per);
  const r = i % per;
  return new THREE.Vector3(((r % cols) - (cols - 1) / 2) * sx, layer * ITEM_HEIGHT[t], (Math.floor(r / cols) - (rows - 1) / 2) * sz);
};

/** Ground pile layout that fits each item type nicely in a 2x2 zone. */
export function zoneLayout(t: ItemType): Layout {
  switch (t) {
    case 'fish': return gridLayout(2, 4, 0.95, 0.38);
    case 'steak': return gridLayout(3, 3, 0.46, 0.46);
    case 'sushi': return gridLayout(3, 4, 0.44, 0.3);
    case 'shrimp': return gridLayout(3, 3, 0.46, 0.46);
    case 'tempura': return gridLayout(2, 5, 0.8, 0.28);
    case 'milk': return gridLayout(3, 3, 0.42, 0.42);
    case 'icecream': return gridLayout(3, 3, 0.44, 0.44);
    case 'wheat': return gridLayout(2, 5, 0.8, 0.3);
    case 'pizza': return gridLayout(2, 2, 0.6, 0.6);
    case 'cash': return gridLayout(4, 4, 0.42, 0.26);
  }
}

/**
 * A pile of items of one type attached to an anchor (ground zone, table, a character's back...).
 * `incoming` counts items currently flying toward this pile so capacity is respected mid-flight.
 */
export class Pile {
  items: Item[] = [];
  incoming = 0;
  kind: ItemType | null = null;
  constructor(public anchor: THREE.Object3D, public layout: Layout, public max: number) {}

  get total() { return this.items.length + this.incoming; }
  get full() { return this.total >= this.max; }
  canAccept(t: ItemType) { return this.total < this.max && (this.total === 0 || this.kind === t); }

  add(item: Item) {
    this.anchor.add(item.mesh);
    item.mesh.position.copy(this.layout(this.items.length, item.type));
    item.mesh.rotation.set(0, item.yaw, 0);
    item.mesh.scale.setScalar(1);
    this.items.push(item);
    this.kind = item.type;
  }

  /** Remove the top item; it keeps its world position (now parented to the scene). */
  pop(): Item | undefined {
    const it = this.items.pop();
    if (!it) return undefined;
    world.scene.attach(it.mesh);
    if (this.total === 0) this.kind = null;
    return it;
  }

  /** Fly an item (already in the world) onto this pile. */
  receive(item: Item, dur = 0.25, arc = 1.1, onArrive?: () => void) {
    this.incoming++;
    this.kind = item.type;
    const local = this.layout(this.items.length + this.incoming - 1, item.type);
    const out = new THREE.Vector3();
    flyObject(item.mesh, () => this.anchor.localToWorld(out.copy(local)), dur, arc, () => {
      this.incoming--;
      this.add(item);
      onArrive?.();
    });
  }

  spawn(type: ItemType, value = 0) {
    const it = new Item(type, value);
    this.add(it);
    popIn(it.mesh, 0.25);
    return it;
  }
}
