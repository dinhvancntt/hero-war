import * as THREE from 'three';
import { mat, buildTree, buildBush } from './models';
import { makeTextSprite, sandTexture } from './textures';
import { mulberry32 } from './util';
import { CUSTOMER_LANE_X } from './config';

/** Ground, sea, fence and scenery. Returns an update hook for the animated water. */
export function buildEnvironment(scene: THREE.Scene) {
  const rnd = mulberry32(1234);

  const sandTex = sandTexture();
  sandTex.repeat.set(5, 7);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 26.6), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2;
  sand.receiveShadow = true;
  scene.add(sand);

  const grass = new THREE.Mesh(new THREE.PlaneGeometry(100, 60), new THREE.MeshStandardMaterial({ color: 0x7dc95e, roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.02, 17);
  grass.receiveShadow = true;
  scene.add(grass);

  // path where customers come in (long enough for the south land too)
  const pathTex = sandTexture();
  pathTex.repeat.set(1, 10);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 24), new THREE.MeshStandardMaterial({ map: pathTex, roughness: 1 }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(CUSTOMER_LANE_X, -0.01, 25);
  path.receiveShadow = true;
  scene.add(path);

  // south land (opened by the "New Land" pad)
  const landTex = sandTexture();
  landTex.repeat.set(5, 3.5);
  const land = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 13.2), new THREE.MeshStandardMaterial({ map: landTex, roughness: 1 }));
  land.rotation.x = -Math.PI / 2;
  land.position.set(0, -0.005, 19.8);
  land.receiveShadow = true;
  land.visible = false;
  scene.add(land);
  const lockSign = makeTextSprite('🔒 New Land', { bg: 'rgba(0,0,0,0.45)', color: '#ffffff', height: 0.9, size: 48 });
  lockSign.position.set(0, 1.6, 19.5);
  scene.add(lockSign);

  const waterGeo = new THREE.PlaneGeometry(100, 50, 50, 25);
  const water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: 0x3ec1e6, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.12, -38);
  scene.add(water);
  const foam = new THREE.Mesh(new THREE.BoxGeometry(100, 0.04, 0.35), mat(0xffffff, { opacity: 0.7 }));
  foam.position.set(0, -0.05, -13.15);
  scene.add(foam);
  const basePos = (waterGeo.attributes.position.array as Float32Array).slice();

  // log fences (instanced: one draw call each). The base fence's south row is swapped for the land fence later.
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
  const sides: [number, number][] = [];
  for (let z = -12.9; z <= 13.2; z += 0.56) { sides.push([-9.2, z]); sides.push([9.2, z]); }
  fence(sides);
  const southRow: [number, number][] = [];
  for (let x = -8.7; x <= 6.4; x += 0.56) southRow.push([x, 13.3]);
  const southFence = fence(southRow);
  const landSpots: [number, number][] = [];
  for (let z = 13.76; z <= 26.2; z += 0.56) { landSpots.push([-9.2, z]); landSpots.push([9.2, z]); }
  for (let x = -8.7; x <= 6.4; x += 0.56) landSpots.push([x, 26.3]);
  const landFence = fence(landSpots);
  landFence.visible = false;

  // trees & bushes outside the fence; the ones on the locked land disappear when it opens
  const lockedTrees = new THREE.Group();
  scene.add(lockedTrees);
  const place = (x: number, z: number, parent: THREE.Object3D = scene) => {
    const o = rnd() < 0.65 ? buildTree(rnd) : buildBush(rnd);
    o.position.set(x, 0, z);
    parent.add(o);
  };
  for (let i = 0; i < 40; i++) {
    const side = i % 4;
    if (side === 0) place(-10.6 - rnd() * 5, -12 + rnd() * 44);
    else if (side === 1) place(10.6 + rnd() * 5, -12 + rnd() * 44);
    else if (side === 2) {
      const x = -9 + rnd() * 15;
      if (x < 6.0) place(x, 27.8 + rnd() * 5);
    } else {
      const x = -8 + rnd() * 13.5;
      if (x < 5.8 && Math.abs(x) > 1.2) place(x, 15 + rnd() * 10, lockedTrees);
    }
  }

  return {
    setLand(open: boolean) {
      land.visible = open;
      landFence.visible = open;
      southFence.visible = !open;
      lockedTrees.visible = !open;
      lockSign.visible = !open;
    },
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
