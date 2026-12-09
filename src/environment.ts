import * as THREE from 'three';
import { mat, buildTree, buildBush } from './models';
import { makeTextSprite, sandTexture } from './textures';
import { mulberry32 } from './util';
import { BASE_FENCE_Z, BUILDS, LANDS, gateZ, type CounterDef } from './config';

const FENCE_X = 9.2;
const GATE_HALF = 0.85;
/** Gate z for every stall: customers come in through a gap in the right fence right beside it. */
const GATES = BUILDS.filter((b): b is CounterDef => b.kind === 'counter').map(gateZ);
const nearGate = (z: number, pad = 0) => GATES.some((g) => Math.abs(z - g) < GATE_HALF + pad);

/** Ground, sea, fences and scenery. Returns hooks to open lands and animate the water. */
export function buildEnvironment(scene: THREE.Scene) {
  const rnd = mulberry32(1234);
  const lastZ = LANDS[LANDS.length - 1].z1;

  const sandTex = sandTexture();
  sandTex.repeat.set(5, 7);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 26.6), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2;
  sand.receiveShadow = true;
  scene.add(sand);

  const grassLen = lastZ + 40;
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(100, grassLen), new THREE.MeshStandardMaterial({ color: 0x7dc95e, roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.02, -13 + grassLen / 2);
  grass.receiveShadow = true;
  scene.add(grass);

  // little sand paths from the right edge to each gate
  const pathTex = sandTexture();
  pathTex.repeat.set(3, 1);
  const pathMat = new THREE.MeshStandardMaterial({ map: pathTex, roughness: 1 });
  const pathGeo = new THREE.PlaneGeometry(8, 1.9);
  const gatePaths = GATES.map((z) => {
    const p = new THREE.Mesh(pathGeo, pathMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(FENCE_X + 4, -0.01, z);
    p.receiveShadow = true;
    scene.add(p);
    return { z, mesh: p };
  });

  const water = new THREE.Mesh(new THREE.PlaneGeometry(100, 50, 50, 25), new THREE.MeshStandardMaterial({ color: 0x3ec1e6, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }));
  const waterGeo = water.geometry;
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.12, -38);
  scene.add(water);
  const foam = new THREE.Mesh(new THREE.BoxGeometry(100, 0.04, 0.35), mat(0xffffff, { opacity: 0.7 }));
  foam.position.set(0, -0.05, -13.15);
  scene.add(foam);
  const basePos = (waterGeo.attributes.position.array as Float32Array).slice();

  // log fences (instanced: one draw call each)
  const logGeo = new THREE.CylinderGeometry(0.27, 0.27, 1, 8);
  const topGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.04, 8);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const fence = (spots: [number, number][]) => {
    const g = new THREE.Group();
    const logs = new THREE.InstancedMesh(logGeo, mat(0xc77b3a), spots.length);
    const tops = new THREE.InstancedMesh(topGeo, mat(0xeec18f), spots.length);
    spots.forEach(([x, z], i) => {
      const h = 0.9 + rnd() * 0.35;
      logs.setMatrixAt(i, m.compose(new THREE.Vector3(x, h / 2, z), q, new THREE.Vector3(1, h, 1)));
      tops.setMatrixAt(i, m.compose(new THREE.Vector3(x, h + 0.01, z), q, new THREE.Vector3(1, 1, 1)));
    });
    logs.castShadow = logs.receiveShadow = true;
    g.add(logs, tops);
    scene.add(g);
    return g;
  };
  /** Left + right fence between z0..z1, with gaps in the right one at the gates. */
  const sideSpots = (z0: number, z1: number) => {
    const s: [number, number][] = [];
    for (let z = z0; z <= z1; z += 0.56) {
      s.push([-FENCE_X, z]);
      if (!nearGate(z)) s.push([FENCE_X, z]);
    }
    return s;
  };
  const rowSpots = (z: number) => {
    const s: [number, number][] = [];
    for (let x = -8.7; x <= 8.7; x += 0.56) s.push([x, z]);
    return s;
  };
  fence(sideSpots(-12.9, BASE_FENCE_Z - 0.1));
  const baseSouth = fence(rowSpots(BASE_FENCE_Z));

  // gate posts beside each gap
  const gatePosts = GATES.map((z) => {
    const g = new THREE.Group();
    for (const dz of [-GATE_HALF - 0.1, GATE_HALF + 0.1]) {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.8, 8), mat(0x8b5a2b)));
      g.children[g.children.length - 1].position.set(FENCE_X, 0.9, z + dz);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, GATE_HALF * 2 + 0.6), mat(0xc77b3a));
    bar.position.set(FENCE_X, 1.75, z);
    g.add(bar);
    g.children.forEach((c) => { c.castShadow = true; });
    scene.add(g);
    return { z, group: g };
  });

  const place = (x: number, z: number, parent: THREE.Object3D = scene) => {
    const o = rnd() < 0.65 ? buildTree(rnd) : buildBush(rnd);
    o.position.set(x, 0, z);
    parent.add(o);
  };

  // extra lands, each hidden until bought
  const lands = LANDS.map((info, k) => {
    const len = info.z1 - info.z0;
    const tex = sandTexture();
    tex.repeat.set(5, len / 3.8);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(18.6, len),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 1, color: info.tint }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.005 - k * 0.001, (info.z0 + info.z1) / 2);
    ground.receiveShadow = true;
    ground.visible = false;
    scene.add(ground);
    const sides = fence(sideSpots(info.z0 + 0.46, info.z1 - 0.1));
    sides.visible = false;
    const south = fence(rowSpots(info.z1));
    south.visible = false;
    const trees = new THREE.Group();
    scene.add(trees);
    for (let i = 0; i < 9; i++) {
      const x = -8 + rnd() * 13.5;
      if (x < 5.8 && Math.abs(x) > 1.2) place(x, info.z0 + 1.5 + rnd() * (len - 3), trees);
    }
    trees.visible = false;
    const sign = makeTextSprite(`🔒 ${info.name}`, { bg: 'rgba(0,0,0,0.45)', color: '#ffffff', height: 0.9, size: 48 });
    sign.position.set(0, 1.6, (info.z0 + info.z1) / 2);
    sign.visible = false;
    scene.add(sign);
    return { info, ground, sides, south, trees, sign };
  });

  // scenery outside the fence
  for (let i = 0; i < 70; i++) {
    const side = i % 3;
    const z = -12 + rnd() * (lastZ + 16);
    if (side === 0) place(-10.6 - rnd() * 5, z);
    else if (side === 1) { if (!nearGate(z, 1.2)) place(10.6 + rnd() * 5, z); }
    else {
      const x = -9 + rnd() * 18;
      place(x, lastZ + 1.5 + rnd() * 8);
    }
  }

  const setLands = (open: number) => {
    baseSouth.visible = open === 0;
    lands.forEach((l, k) => {
      const isOpen = k < open;
      l.ground.visible = l.sides.visible = isOpen;
      l.south.visible = isOpen && k === open - 1;
      // the next land shows its trees + lock sign as a teaser; later ones stay hidden
      const isNext = k === open;
      l.trees.visible = !isOpen;
      l.sign.visible = isNext;
    });
    const reach = open === 0 ? BASE_FENCE_Z : LANDS[open - 1].z1;
    for (const g of gatePosts) g.group.visible = g.z < reach;
    for (const p of gatePaths) p.mesh.visible = p.z < reach;
  };
  setLands(0);

  return {
    /** Show the first `open` lands. */
    setLands,
    update(t: number) {
      const pos = waterGeo.attributes.position;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const x = basePos[i], y = basePos[i + 1];
        arr[i + 2] = Math.sin(x * 0.45 + t * 1.2) * 0.07 + Math.cos(y * 0.5 + t * 1.6) * 0.06;
      }
      pos.needsUpdate = true;
      waterGeo.computeVertexNormals();
    },
  };
}
