// Procedural low-poly models (no external 3D assets). Swap these for real GLB models later if you want.
import * as THREE from 'three';
import type { ItemType } from './config';
import { XMAS } from './season';

type MatOpts = { emissive?: number; ei?: number; metal?: number; rough?: number; opacity?: number; double?: boolean; flat?: boolean };
const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: number, o: MatOpts = {}) {
  const key = `${color}|${o.emissive ?? 0}|${o.ei ?? 1}|${o.metal ?? 0}|${o.rough ?? 0.75}|${o.opacity ?? 1}|${o.double ? 1 : 0}|${o.flat ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: o.rough ?? 0.75,
      metalness: o.metal ?? 0,
      emissive: o.emissive ?? 0x000000,
      emissiveIntensity: o.ei ?? 1,
      transparent: o.opacity !== undefined,
      opacity: o.opacity ?? 1,
      side: o.double ? THREE.DoubleSide : THREE.FrontSide,
      flatShading: o.flat ?? false,
    });
    matCache.set(key, m);
  }
  return m;
}

export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 18, 14),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  hemi: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  ico: new THREE.IcosahedronGeometry(1, 0),
  octa: new THREE.OctahedronGeometry(1, 0),
  torus: new THREE.TorusGeometry(1, 0.06, 8, 40),
  leg: new THREE.CapsuleGeometry(0.11, 0.26, 4, 10),
  arm: new THREE.CapsuleGeometry(0.085, 0.3, 4, 10),
  torso: new THREE.CapsuleGeometry(0.27, 0.28, 6, 14),
};

export function part(
  geo: THREE.BufferGeometry, color: number, sx: number, sy: number, sz: number,
  x = 0, y = 0, z = 0, o?: MatOpts,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color, o));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- items

export function makeItemMesh(type: ItemType): THREE.Group {
  const g = new THREE.Group();
  switch (type) {
    case 'fish': {
      g.add(part(G.sphere, 0xd5dee8, 0.4, 0.11, 0.14, 0, 0.11, 0, { metal: 0.35, rough: 0.35 }));
      g.add(part(G.sphere, 0x4f6d8f, 0.34, 0.06, 0.1, 0, 0.17, 0));
      g.add(part(G.sphere, 0xf5c518, 0.3, 0.035, 0.145, 0.03, 0.1, 0));
      const tail = part(G.cone, 0xf5c518, 0.12, 0.2, 0.04, -0.46, 0.11, 0);
      tail.rotation.z = -Math.PI / 2;
      g.add(tail);
      g.add(part(G.cone, 0xf5c518, 0.07, 0.12, 0.025, -0.02, 0.24, 0));
      g.add(part(G.sphere, 0x111111, 0.025, 0.025, 0.025, 0.31, 0.13, 0.1));
      g.add(part(G.sphere, 0x111111, 0.025, 0.025, 0.025, 0.31, 0.13, -0.1));
      break;
    }
    case 'steak': {
      g.add(part(G.cyl, 0xe0533d, 0.21, 0.1, 0.21, 0, 0.05, 0));
      g.add(part(G.cyl, 0xf6d5c9, 0.07, 0.104, 0.07, 0.02, 0.05, 0.03));
      const s1 = part(G.box, 0xffffff, 0.3, 0.104, 0.025, 0, 0.05, -0.08);
      s1.rotation.y = 0.4;
      const s2 = part(G.box, 0xffffff, 0.26, 0.104, 0.025, 0, 0.05, 0.11);
      s2.rotation.y = -0.3;
      g.add(s1, s2);
      break;
    }
    case 'sushi': {
      g.add(part(G.box, 0xfafafa, 0.34, 0.11, 0.2, 0, 0.055, 0, { rough: 0.95 }));
      g.add(part(G.box, 0xff8a5c, 0.38, 0.06, 0.23, 0, 0.14, 0, { rough: 0.4 }));
      g.add(part(G.box, 0xffd9c7, 0.025, 0.066, 0.235, -0.08, 0.14, 0));
      g.add(part(G.box, 0xffd9c7, 0.025, 0.066, 0.235, 0.08, 0.14, 0));
      g.add(part(G.box, 0x1b3a1b, 0.06, 0.075, 0.24, 0.0, 0.1, 0));
      break;
    }
    case 'shrimp': {
      // curled body: a few segments along an arc
      for (let k = 0; k < 5; k++) {
        const a = -0.9 + k * 0.45;
        const r = 0.15;
        g.add(part(G.sphere, k % 2 ? 0xff7f50 : 0xff6b3d, 0.085 - k * 0.008, 0.07, 0.085 - k * 0.008,
          Math.cos(a) * r, 0.075, Math.sin(a) * r, { rough: 0.45 }));
      }
      const tail = part(G.cone, 0xff4500, 0.07, 0.12, 0.03, Math.cos(1.3) * 0.15, 0.075, Math.sin(1.3) * 0.15 + 0.07);
      tail.rotation.x = Math.PI / 2;
      g.add(tail);
      g.add(part(G.sphere, 0x111111, 0.02, 0.02, 0.02, Math.cos(-0.9) * 0.15 + 0.06, 0.11, Math.sin(-0.9) * 0.15 - 0.02));
      break;
    }
    case 'tempura': {
      const body = part(G.sphere, 0xe9b44c, 0.3, 0.09, 0.1, 0, 0.07, 0, { rough: 0.95, flat: true });
      g.add(body);
      for (let k = 0; k < 6; k++) {
        g.add(part(G.ico, 0xf6d27a, 0.04, 0.035, 0.04, -0.22 + k * 0.09, 0.13, (k % 2 ? 1 : -1) * 0.04, { flat: true }));
      }
      const tail = part(G.cone, 0xe74c3c, 0.07, 0.12, 0.03, 0.34, 0.08, 0);
      tail.rotation.z = -Math.PI / 2;
      g.add(tail);
      break;
    }
    case 'milk': {
      // glass bottle with a blue cap and label
      g.add(part(G.cyl, 0xfdfdfd, 0.09, 0.17, 0.09, 0, 0.085, 0, { rough: 0.3 }));
      g.add(part(G.cyl, 0xfdfdfd, 0.05, 0.06, 0.05, 0, 0.2, 0, { rough: 0.3 }));
      g.add(part(G.cyl, 0x1c7ed6, 0.055, 0.03, 0.055, 0, 0.245, 0));
      g.add(part(G.cyl, 0x74c0fc, 0.092, 0.06, 0.092, 0, 0.09, 0));
      break;
    }
    case 'icecream': {
      // cup with two scoops and a cherry
      g.add(part(G.cyl, 0xff8fc8, 0.11, 0.1, 0.11, 0, 0.05, 0));
      g.add(part(G.sphere, 0xfff3bf, 0.1, 0.08, 0.1, -0.03, 0.12, 0, { rough: 0.9 }));
      g.add(part(G.sphere, 0xf783ac, 0.09, 0.075, 0.09, 0.04, 0.15, 0.02, { rough: 0.9 }));
      g.add(part(G.sphere, 0xe03131, 0.025, 0.025, 0.025, 0.04, 0.22, 0.02, { rough: 0.3 }));
      break;
    }
    case 'wheat': {
      // a tied bundle lying on its side
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const stalk = part(G.cyl8, 0xe9c46a, 0.018, 0.5, 0.018, -0.02, 0.065 + Math.sin(a) * 0.035, Math.cos(a) * 0.035);
        stalk.rotation.z = Math.PI / 2;
        g.add(stalk);
        g.add(part(G.sphere, 0xd4a017, 0.07, 0.025, 0.025, 0.27, 0.065 + Math.sin(a) * 0.045, Math.cos(a) * 0.045, { flat: true }));
      }
      const tie = part(G.cyl8, 0x8b5a2b, 0.06, 0.04, 0.06, 0, 0.065, 0);
      tie.rotation.z = Math.PI / 2;
      g.add(tie);
      break;
    }
    case 'pizza': {
      // pizza box with a little pizza on the lid
      g.add(part(G.box, 0xd9a066, 0.44, 0.07, 0.44, 0, 0.035, 0));
      g.add(part(G.cyl, 0xf4a259, 0.15, 0.01, 0.15, 0, 0.075, 0));
      g.add(part(G.cyl, 0xe03131, 0.12, 0.012, 0.12, 0, 0.077, 0));
      for (const [x, z] of [[0.05, 0.03], [-0.05, 0.05], [0, -0.06]]) {
        g.add(part(G.cyl, 0xfff3bf, 0.025, 0.014, 0.025, x, 0.079, z));
      }
      break;
    }
    case 'cash': {
      g.add(part(G.box, 0x2ecc71, 0.38, 0.07, 0.2, 0, 0.035, 0));
      g.add(part(G.box, 0x1e8449, 0.12, 0.072, 0.12, 0, 0.035, 0));
      break;
    }
  }
  return g;
}

// ---------------------------------------------------------------- characters

export interface CharStyle {
  shirt: number; pants: number; hair: number; skin?: number;
  hairStyle?: 'spiky' | 'round' | 'cap'; scale?: number; extras?: string[]; accent?: number;
}
export interface Character {
  root: THREE.Group; body: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group;
  wings?: THREE.Group[]; aura?: THREE.Object3D; cape?: THREE.Object3D;
}

const SPIKES: [number, number, number][] = [
  [0, 1, -0.1], [0.45, 0.85, -0.25], [-0.45, 0.85, -0.25], [0, 0.75, -0.65], [0.3, 0.75, 0.45],
  [-0.3, 0.75, 0.45], [0, 0.8, 0.5], [0.75, 0.45, -0.35], [-0.75, 0.45, -0.35], [0.3, 0.4, -0.85], [-0.3, 0.4, -0.85],
];
const UP = new THREE.Vector3(0, 1, 0);

/** Chibi character, facing +z. */
export function buildCharacter(s: CharStyle): Character {
  const skin = s.skin ?? 0xf3c29b;
  const ex = new Set(s.extras ?? []);
  const accent = s.accent ?? 0xe74c3c;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const mkLeg = (x: number) => {
    const p = new THREE.Group();
    p.position.set(x, 0.52, 0);
    p.add(part(G.leg, s.pants, 1, 1, 1, 0, -0.24, 0));
    p.add(part(G.box, 0x2d3436, 0.2, 0.1, 0.3, 0, -0.47, 0.05));
    root.add(p);
    return p;
  };
  const legL = mkLeg(0.14);
  const legR = mkLeg(-0.14);

  body.add(part(G.torso, s.shirt, 1, 1, 1, 0, 0.97, 0));
  body.add(part(G.cyl, 0x2d3436, 0.285, 0.08, 0.285, 0, 0.7, 0));

  const mkArm = (x: number) => {
    const p = new THREE.Group();
    p.position.set(x, 1.2, 0);
    p.add(part(G.arm, s.shirt, 1, 1, 1, 0, -0.2, 0));
    p.add(part(G.sphere, skin, 0.1, 0.1, 0.1, 0, -0.44, 0));
    body.add(p);
    return p;
  };
  const armL = mkArm(0.36);
  const armR = mkArm(-0.36);

  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  body.add(head);
  head.add(part(G.sphere, skin, 0.3, 0.3, 0.3));
  head.add(part(G.sphere, 0x1b1b1b, 0.045, 0.06, 0.04, 0.11, 0.03, 0.27));
  head.add(part(G.sphere, 0x1b1b1b, 0.045, 0.06, 0.04, -0.11, 0.03, 0.27));
  head.add(part(G.sphere, 0xf59c9c, 0.05, 0.03, 0.02, 0.18, -0.07, 0.24));
  head.add(part(G.sphere, 0xf59c9c, 0.05, 0.03, 0.02, -0.18, -0.07, 0.24));

  if (ex.has('helmet')) {
    const h = part(G.hemi, 0xbfc9ca, 0.34, 0.34, 0.34, 0, 0.02, 0, { metal: 0.6, rough: 0.3 });
    h.rotation.x = -0.2;
    head.add(h);
    head.add(part(G.box, accent, 0.06, 0.2, 0.42, 0, 0.36, -0.04));
    head.add(part(G.box, 0xbfc9ca, 0.05, 0.16, 0.03, 0, 0.02, 0.31, { metal: 0.6, rough: 0.3 }));
  } else {
    const style = s.hairStyle ?? 'spiky';
    const capColor = style === 'cap' ? accent : s.hair;
    const cap = part(G.hemi, capColor, 0.315, 0.315, 0.315);
    cap.rotation.x = -0.35;
    head.add(cap);
    if (style === 'spiky') {
      for (const [x, y, z] of SPIKES) {
        const dir = new THREE.Vector3(x, y, z).normalize();
        const c = part(G.cone, s.hair, 0.11, 0.34, 0.11);
        c.position.copy(dir).multiplyScalar(0.3);
        c.quaternion.setFromUnitVectors(UP, dir);
        head.add(c);
      }
    } else if (style === 'cap') {
      head.add(part(G.box, capColor, 0.32, 0.03, 0.22, 0, 0.12, 0.3));
    }
  }

  if (XMAS) {
    // Santa hat: white fur brim, red cone flopping backwards, white pompom.
    const hat = new THREE.Group();
    hat.position.set(0, ex.has('helmet') ? 0.24 : 0.2, -0.02);
    hat.rotation.x = -0.25;
    hat.add(part(G.cyl, 0xf8f9fa, 0.33, 0.1, 0.33, 0, 0, 0, { rough: 1 }));
    const cone = part(G.cone, 0xd62828, 0.28, 0.42, 0.28, 0, 0.24, -0.04);
    cone.rotation.x = -0.45;
    hat.add(cone);
    hat.add(part(G.sphere, 0xffffff, 0.09, 0.09, 0.09, 0, 0.4, -0.2, { rough: 1 }));
    head.add(hat);
  } else if (ex.has('crown')) {
    const cr = new THREE.Group();
    cr.position.y = 0.33;
    const gold = { metal: 0.8, rough: 0.25 };
    cr.add(part(G.cyl, 0xf1c40f, 0.2, 0.12, 0.2, 0, 0, 0, gold));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      cr.add(part(G.cone, 0xf1c40f, 0.05, 0.14, 0.05, Math.cos(a) * 0.17, 0.12, Math.sin(a) * 0.17, gold));
    }
    cr.add(part(G.octa, 0xe74c3c, 0.05, 0.07, 0.05, 0, 0.02, 0.2, { emissive: 0xe74c3c, ei: 0.5 }));
    head.add(cr);
  }

  let cape: THREE.Object3D | undefined;
  if (ex.has('cape')) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.32, -0.26);
    pivot.add(part(G.box, accent, 0.62, 0.85, 0.04, 0, -0.42, 0));
    body.add(pivot);
    cape = pivot;
  }

  if (ex.has('sword')) {
    const sw = new THREE.Group();
    sw.position.set(0.4, 0.85, -0.12);
    sw.rotation.z = 0.25;
    sw.add(part(G.box, 0xf1c40f, 0.22, 0.05, 0.06, 0, 0, 0, { metal: 0.8, rough: 0.3 }));
    sw.add(part(G.cyl, 0x5d4037, 0.03, 0.18, 0.03, 0, 0.11, 0));
    sw.add(part(G.box, 0xdfe6e9, 0.07, 0.7, 0.03, 0, -0.38, 0, { metal: 0.8, rough: 0.2 }));
    body.add(sw);
  }

  let wings: THREE.Group[] | undefined;
  if (ex.has('wings')) {
    wings = [1, -1].map((side) => {
      const w = new THREE.Group();
      w.position.set(side * 0.15, 1.25, -0.3);
      for (let i = 0; i < 3; i++) {
        const f = part(G.box, 0xffffff, 0.6 - i * 0.12, 0.13, 0.03, side * (0.32 - i * 0.03), -i * 0.13, 0,
          { emissive: 0xfff3c4, ei: 0.35 });
        f.rotation.z = side * (0.35 - i * 0.25);
        w.add(f);
      }
      body.add(w);
      return w;
    });
  }

  let aura: THREE.Object3D | undefined;
  if (ex.has('aura')) {
    const ring = new THREE.Mesh(G.torus, mat(0xffd54f, { emissive: 0xffc107, ei: 1.5, opacity: 0.75 }));
    ring.scale.setScalar(0.75);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    root.add(ring);
    aura = ring;
  }

  root.scale.setScalar(s.scale ?? 1);
  return { root, body, legL, legR, armL, armR, wings, aura, cape };
}

export function animateCharacter(c: Character, moving: boolean, phase: number, t: number) {
  const sw = moving ? Math.sin(phase) * 0.75 : 0;
  c.legL.rotation.x = sw;
  c.legR.rotation.x = -sw;
  c.armL.rotation.x = -sw * 0.8;
  c.armR.rotation.x = sw * 0.8;
  c.body.position.y = moving ? Math.abs(Math.cos(phase)) * 0.05 : Math.sin(t * 2.5) * 0.012;
  c.body.rotation.x = moving ? 0.08 : 0;
  if (c.wings) {
    const flap = Math.sin(t * (moving ? 11 : 4)) * 0.35;
    c.wings[0].rotation.y = 0.5 + flap;
    c.wings[1].rotation.y = -0.5 - flap;
  }
  if (c.aura) {
    c.aura.rotation.z = t * 1.5;
    c.aura.scale.setScalar(0.75 + Math.sin(t * 4) * 0.05);
  }
  if (c.cape) c.cape.rotation.x = moving ? 0.45 + Math.sin(phase * 2) * 0.08 : 0.1 + Math.sin(t * 2) * 0.03;
}

// ---------------------------------------------------------------- buildings

function table(top: number, legs: number) {
  const g = new THREE.Group();
  g.add(part(G.box, top, 2.4, 0.14, 1.3, 0, 0.88, 0));
  for (const x of [-1.05, 1.05]) for (const z of [-0.5, 0.5]) g.add(part(G.box, legs, 0.14, 0.82, 0.14, x, 0.41, z));
  return g;
}

/** Cutting table. `tool` is the cleaver pivot (rotate on z to chop). `work` is where the item being processed sits. */
export function buildCutter() {
  const g = table(0xdc9a52, 0x8a5a2b);
  g.add(part(G.box, 0xf3e0c0, 1.2, 0.06, 0.8, -0.3, 0.98, 0));
  g.add(part(G.box, 0x4b4f54, 0.5, 0.45, 0.6, 0.85, 1.17, 0, { rough: 0.5 }));
  g.add(part(G.cyl8, 0x7f8c8d, 0.12, 0.2, 0.12, 0.85, 1.48, 0, { metal: 0.5 }));
  const tool = new THREE.Group();
  tool.position.set(0.45, 1.05, 0.15);
  tool.add(part(G.box, 0x5d4037, 0.3, 0.07, 0.08, 0.12, 0, 0));
  tool.add(part(G.box, 0xe5e8ea, 0.45, 0.26, 0.03, -0.25, -0.05, 0, { metal: 0.7, rough: 0.3 }));
  g.add(tool);
  const work = new THREE.Object3D();
  work.position.set(-0.35, 1.02, -0.1);
  g.add(work);
  return { group: g, tool, work };
}

export function buildSushiBar() {
  const g = table(0x3b2f2f, 0x2c2323);
  g.add(part(G.box, 0xc0392b, 2.46, 0.06, 1.36, 0, 0.8, 0));
  g.add(part(G.box, 0x9ccc65, 0.9, 0.03, 0.6, -0.3, 0.965, 0));
  g.add(part(G.cyl, 0xb07d48, 0.28, 0.25, 0.28, 0.8, 1.07, 0));
  g.add(part(G.cyl, 0xffffff, 0.25, 0.02, 0.25, 0.8, 1.2, 0));
  for (const x of [-1.1, 1.1]) g.add(part(G.box, 0x2c2323, 0.1, 2.2, 0.1, x, 1.1, -0.6));
  const roof = part(G.box, 0xc0392b, 2.8, 0.12, 0.9, 0, 2.25, -0.4);
  roof.rotation.x = -0.25;
  g.add(roof);
  for (const x of [-0.8, 0.8]) g.add(part(G.sphere, 0xe74c3c, 0.15, 0.2, 0.15, x, 1.85, -0.5, { emissive: 0xe74c3c, ei: 0.4 }));
  const tool = new THREE.Group();
  tool.position.set(0.3, 1.02, 0.3);
  tool.add(part(G.box, 0x2c2323, 0.22, 0.05, 0.05, 0.1, 0, 0));
  tool.add(part(G.box, 0xe5e8ea, 0.4, 0.08, 0.02, -0.2, 0, 0, { metal: 0.7, rough: 0.3 }));
  g.add(tool);
  const work = new THREE.Object3D();
  work.position.set(-0.3, 0.99, 0);
  g.add(work);
  return { group: g, tool, work };
}

/** Deep fryer: a steel pot of bubbling oil; `tool` is the frying basket. */
export function buildFryer() {
  const g = table(0x95a5a6, 0x566573);
  g.add(part(G.cyl, 0x7f8c8d, 0.5, 0.42, 0.5, 0.55, 1.15, 0, { metal: 0.6, rough: 0.35 }));
  g.add(part(G.cyl, 0xf5b041, 0.44, 0.02, 0.44, 0.55, 1.36, 0, { emissive: 0xf39c12, ei: 0.35, rough: 0.2 }));
  for (let k = 0; k < 4; k++) {
    g.add(part(G.sphere, 0xfdebd0, 0.05, 0.03, 0.05, 0.55 + Math.cos(k * 1.7) * 0.25, 1.38, Math.sin(k * 1.7) * 0.25));
  }
  g.add(part(G.box, 0xfdfefe, 0.9, 0.04, 0.6, -0.55, 0.97, 0));
  // hood
  for (const x of [-1.1, 1.1]) g.add(part(G.box, 0x566573, 0.1, 2.1, 0.1, x, 1.05, -0.6));
  g.add(part(G.box, 0xb3b6b7, 2.6, 0.3, 0.9, 0, 2.2, -0.35, { metal: 0.5, rough: 0.4 }));
  const tool = new THREE.Group();
  tool.position.set(0.55, 1.45, 0.3);
  tool.add(part(G.box, 0x2c3e50, 0.06, 0.06, 0.45, 0, 0.1, 0.2));
  tool.add(part(G.box, 0xd5d8dc, 0.3, 0.14, 0.3, 0, -0.05, -0.1, { metal: 0.6, rough: 0.4 }));
  g.add(tool);
  const work = new THREE.Object3D();
  work.position.set(-0.55, 1.0, 0);
  g.add(work);
  return { group: g, tool, work };
}

/** Shrimp pond: rocky ring with water; shrimp hop out of `spout`. */
export function buildPond() {
  const g = new THREE.Group();
  const water = part(G.cyl, 0x2e86c1, 1.6, 0.08, 1.6, 0, 0.05, 0, { rough: 0.15, metal: 0.2, emissive: 0x1b4f72, ei: 0.3 });
  water.castShadow = false;
  g.add(water);
  g.add(part(G.cyl, 0x6e5a3e, 1.65, 0.04, 1.65, 0, 0.01, 0));
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const s = 0.28 + ((k * 7) % 5) * 0.03;
    g.add(part(G.ico, k % 3 ? 0x95a5a6 : 0x7f8c8d, s, s * 0.7, s, Math.cos(a) * 1.75, 0.12, Math.sin(a) * 1.75, { flat: true }));
  }
  for (const [x, z] of [[-0.6, 0.5], [0.7, -0.4], [0.1, 0.9]]) {
    g.add(part(G.cyl, 0x27ae60, 0.28, 0.02, 0.28, x, 0.1, z));
  }
  g.add(part(G.sphere, 0xff79c6, 0.08, 0.06, 0.08, -0.6, 0.14, 0.5));
  const spout = new THREE.Object3D();
  spout.position.set(0, 0.2, 0);
  g.add(spout);
  return { group: g, spout, water };
}

/** Ice cream machine: a pink soft-serve machine; `tool` is the lever. */
export function buildIceCreamMachine() {
  const g = table(0xfdf2f8, 0xc2255c);
  g.add(part(G.box, 0xff8fc8, 0.9, 0.8, 0.7, 0.6, 1.35, -0.1, { rough: 0.4 }));
  g.add(part(G.box, 0xffffff, 0.7, 0.25, 0.05, 0.6, 1.45, 0.26));
  for (const [x, c] of [[0.42, 0xfff3bf], [0.78, 0xf783ac]] as const) {
    g.add(part(G.cone, c, 0.1, 0.18, 0.1, x, 1.82, -0.1));
    g.add(part(G.cyl, 0xadb5bd, 0.05, 0.12, 0.05, x, 1.02, 0.2, { metal: 0.6 }));
  }
  g.add(part(G.box, 0xfdfdfd, 0.9, 0.04, 0.6, -0.55, 0.97, 0));
  // striped awning
  for (const x of [-1.1, 1.1]) g.add(part(G.box, 0xc2255c, 0.1, 2.2, 0.1, x, 1.1, -0.6));
  for (let k = 0; k < 6; k++) {
    const s = part(G.box, k % 2 ? 0xffffff : 0xf06595, 0.47, 0.1, 0.95, -1.18 + k * 0.47, 2.25, -0.35);
    s.rotation.x = -0.25;
    g.add(s);
  }
  const tool = new THREE.Group();
  tool.position.set(0.6, 1.62, 0.28);
  tool.add(part(G.box, 0x495057, 0.06, 0.25, 0.06, 0, 0.1, 0));
  tool.add(part(G.sphere, 0xe03131, 0.06, 0.06, 0.06, 0, 0.24, 0));
  g.add(tool);
  const work = new THREE.Object3D();
  work.position.set(-0.55, 1.0, 0);
  g.add(work);
  return { group: g, tool, work };
}

/** Brick pizza oven with a glowing mouth; `tool` is the wooden peel. */
export function buildOven() {
  const g = table(0x8d6e63, 0x5d4037);
  g.add(part(G.hemi, 0xb5523b, 0.75, 0.9, 0.7, 0.55, 0.95, -0.1, { flat: true }));
  g.add(part(G.cyl8, 0x6d4c41, 0.08, 0.6, 0.08, 0.75, 1.9, -0.3));
  g.add(part(G.box, 0x2b1a12, 0.42, 0.32, 0.05, 0.55, 1.12, 0.6));
  g.add(part(G.box, 0xff922b, 0.32, 0.2, 0.02, 0.55, 1.1, 0.63, { emissive: 0xff6b00, ei: 0.8 }));
  g.add(part(G.box, 0xf1e3d3, 0.9, 0.04, 0.6, -0.55, 0.97, 0));
  for (const x of [-1.1, 1.1]) g.add(part(G.box, 0x4e342e, 0.1, 2.2, 0.1, x, 1.1, -0.6));
  const roof = part(G.box, 0x2f9e44, 2.8, 0.12, 0.9, 0, 2.25, -0.4);
  roof.rotation.x = -0.25;
  g.add(roof);
  const tool = new THREE.Group();
  tool.position.set(-0.1, 1.05, 0.35);
  tool.add(part(G.box, 0x8b5a2b, 0.5, 0.03, 0.05, 0.25, 0, 0));
  tool.add(part(G.cyl, 0xc8874a, 0.16, 0.02, 0.16, -0.05, 0, 0));
  g.add(tool);
  const work = new THREE.Object3D();
  work.position.set(-0.55, 1.0, 0);
  g.add(work);
  return { group: g, tool, work };
}

/** Red barn with a fenced yard and two cows; `water` is the trough (bobs a little). */
export function buildBarn() {
  const g = new THREE.Group();
  g.add(part(G.box, 0xc92a2a, 2.2, 1.5, 1.6, 0, 0.75, -0.6));
  const r1 = part(G.box, 0x495057, 1.3, 0.1, 1.75, -0.55, 1.75, -0.6);
  r1.rotation.z = 0.6;
  const r2 = part(G.box, 0x495057, 1.3, 0.1, 1.75, 0.55, 1.75, -0.6);
  r2.rotation.z = -0.6;
  g.add(r1, r2);
  g.add(part(G.box, 0xffffff, 0.8, 1.0, 0.05, 0, 0.5, 0.22));
  g.add(part(G.box, 0x8b2020, 0.7, 0.9, 0.04, 0, 0.47, 0.24));
  // cows in front
  const cow = (x: number, z: number, ry: number) => {
    const c = new THREE.Group();
    c.add(part(G.box, 0xffffff, 0.7, 0.4, 0.38, 0, 0.5, 0));
    c.add(part(G.box, 0x212529, 0.25, 0.3, 0.39, -0.1, 0.52, 0));
    c.add(part(G.box, 0xffffff, 0.28, 0.26, 0.26, 0.45, 0.62, 0));
    c.add(part(G.box, 0xfcc2d7, 0.1, 0.14, 0.2, 0.6, 0.56, 0));
    for (const [lx, lz] of [[-0.25, -0.12], [-0.25, 0.12], [0.25, -0.12], [0.25, 0.12]]) {
      c.add(part(G.box, 0xf1f3f5, 0.09, 0.32, 0.09, lx, 0.16, lz));
    }
    c.position.set(x, 0, z);
    c.rotation.y = ry;
    g.add(c);
  };
  cow(-0.8, 0.9, 0.3);
  cow(0.7, 1.15, -2.6);
  const water = part(G.box, 0x4dabf7, 0.8, 0.06, 0.3, 0, 0.3, 1.55, { rough: 0.2 });
  g.add(part(G.box, 0x8b5a2b, 0.9, 0.25, 0.4, 0, 0.13, 1.55));
  g.add(water);
  return { group: g, water };
}

/** Wheat field: rows of golden stalks; `water` is the scarecrow (sways). */
export function buildField() {
  const g = new THREE.Group();
  g.add(part(G.box, 0x8d6e43, 3.4, 0.06, 3.0, 0, 0.03, 0));
  const stalks = new THREE.InstancedMesh(G.cyl8, mat(0xe9c46a), 120);
  const heads = new THREE.InstancedMesh(G.sphere, mat(0xd4a017, { flat: true }), 120);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let i = 0;
  for (let r = 0; r < 10; r++) for (let c = 0; c < 12; c++, i++) {
    const x = -1.5 + c * 0.27 + (r % 2) * 0.1, z = -1.3 + r * 0.28, h = 0.55 + ((r * 7 + c * 3) % 5) * 0.05;
    stalks.setMatrixAt(i, m.compose(new THREE.Vector3(x, h / 2, z), q, new THREE.Vector3(0.025, h, 0.025)));
    heads.setMatrixAt(i, m.compose(new THREE.Vector3(x, h + 0.06, z), q, new THREE.Vector3(0.05, 0.11, 0.05)));
  }
  stalks.castShadow = heads.castShadow = true;
  g.add(stalks, heads);
  const crow = new THREE.Group();
  crow.position.set(1.0, 0, -0.2);
  crow.add(part(G.cyl8, 0x8b5a2b, 0.04, 1.4, 0.04, 0, 0.7, 0));
  crow.add(part(G.box, 0x8b5a2b, 0.8, 0.05, 0.05, 0, 1.15, 0));
  crow.add(part(G.box, 0x1971c2, 0.32, 0.42, 0.18, 0, 1.05, 0));
  crow.add(part(G.sphere, 0xf4d58d, 0.14, 0.14, 0.14, 0, 1.42, 0));
  crow.add(part(G.cone, 0xc8874a, 0.24, 0.16, 0.24, 0, 1.58, 0));
  g.add(crow);
  return { group: g, water: crow };
}

/** Selling counter. Items for sale sit on `shelf`. */
export function buildStall(accent: number) {
  const g = new THREE.Group();
  g.add(part(G.box, 0xc8874a, 2.5, 0.9, 1.2, 0, 0.45, 0));
  g.add(part(G.box, accent, 2.52, 0.18, 1.22, 0, 0.55, 0));
  g.add(part(G.box, 0xe0a463, 2.7, 0.1, 1.4, 0, 0.95, 0));
  g.add(part(G.box, 0x8a5a2b, 0.12, 1.6, 0.12, 1.25, 1.6, -0.55));
  const shelf = new THREE.Object3D();
  shelf.position.set(0, 1.0, 0);
  g.add(shelf);
  return { group: g, shelf };
}

export function buildDock(barrel: boolean) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) g.add(part(G.box, i % 2 ? 0xb7814a : 0xa87441, 3, 0.1, 0.46, 0, 0.05, -1.17 + i * 0.47));
  g.add(part(G.box, 0xb7814a, 1.3, 0.1, 3.4, 0, 0.05, -3.0));
  for (const x of [-0.6, 0.6]) for (const z of [-2.2, -4.5]) g.add(part(G.cyl8, 0x7a4e24, 0.1, 1.2, 0.1, x, -0.3, z));
  if (barrel) {
    g.add(part(G.cyl, 0x8d5524, 0.32, 0.6, 0.32, 1.95, 0.3, -1.0));
    g.add(part(G.cyl, 0x4b4f54, 0.33, 0.06, 0.33, 1.95, 0.45, -1.0));
  }
  // little boat bobbing next to the pier
  const boat = new THREE.Group();
  boat.position.set(1.4, -0.05, -4.4);
  boat.add(part(G.box, 0xe67e22, 0.9, 0.35, 1.9, 0, 0, 0));
  boat.add(part(G.box, 0xf5f5f5, 0.95, 0.08, 1.95, 0, 0.17, 0));
  boat.add(part(G.box, 0x8a5a2b, 0.8, 0.06, 0.25, 0, 0.12, 0.2));
  g.add(boat);
  return { group: g, boat };
}

export function buildAltar() {
  const g = new THREE.Group();
  g.add(part(G.cyl8, 0x95a5a6, 1.1, 0.35, 1.1, 0, 0.17, 0, { flat: true }));
  g.add(part(G.cyl8, 0xbdc3c7, 0.8, 0.3, 0.8, 0, 0.5, 0, { flat: true }));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(part(G.box, 0xd5dbdb, 0.2, 1.4, 0.2, Math.cos(a) * 0.85, 1.0, Math.sin(a) * 0.85, { flat: true }));
    g.add(part(G.octa, 0x5dade2, 0.12, 0.16, 0.12, Math.cos(a) * 0.85, 1.85, Math.sin(a) * 0.85, { emissive: 0x3498db, ei: 0.8 }));
  }
  const crystal = part(G.octa, 0xa569bd, 0.4, 0.6, 0.4, 0, 2.0, 0, { emissive: 0x8e44ad, ei: 0.8, rough: 0.2 });
  const ring = new THREE.Mesh(G.torus, mat(0xf1c40f, { emissive: 0xf39c12, ei: 0.6 }));
  ring.scale.setScalar(0.7);
  ring.position.y = 2.0;
  ring.rotation.x = Math.PI / 2;
  g.add(crystal, ring);
  return { group: g, crystal, ring };
}

export function buildTree(rnd: () => number) {
  const g = new THREE.Group();
  const s = 0.8 + rnd() * 0.6;
  g.add(part(G.cyl8, 0x8d5a2b, 0.15, 0.8, 0.15, 0, 0.4, 0));
  g.add(part(G.ico, 0x58b04a, 0.9, 0.8, 0.9, 0, 1.3, 0, { flat: true }));
  g.add(part(G.ico, 0x6cc25a, 0.6, 0.55, 0.6, 0.2, 1.9, 0.1, { flat: true }));
  g.scale.setScalar(s);
  g.rotation.y = rnd() * Math.PI * 2;
  return g;
}

export function buildBush(rnd: () => number) {
  const s = 0.5 + rnd() * 0.5;
  return part(G.ico, rnd() < 0.5 ? 0x5aa846 : 0x4e9a3c, s, s * 0.75, s, 0, s * 0.45, 0, { flat: true });
}

/** Bouncing arrow that points at the next goal. */
export function buildArrow() {
  const g = new THREE.Group();
  const m = { emissive: 0xffb300, ei: 0.6 };
  const head = part(G.cone, 0xffd43b, 0.35, 0.5, 0.35, 0, 0, 0, m);
  head.rotation.x = Math.PI;
  g.add(head, part(G.cyl, 0xffd43b, 0.13, 0.5, 0.13, 0, 0.45, 0, m));
  return g;
}
