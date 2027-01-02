// Small cubes: the fire of the torches, and the bursts when something is hit.
import * as THREE from "three";

// what: [number of bits, color, speed] - the same as in project/effects.gd
const BURSTS = {
  thud: [6, [0.6, 0.58, 0.55], 1.8],
  hit: [10, [0.92, 0.88, 0.75], 3.0],
  crack: [16, [0.95, 0.9, 0.78], 4.0],
  kill: [22, [0.92, 0.88, 0.75], 3.6],
  headshot: [34, [1.0, 0.85, 0.55], 5.5],
  rise: [26, [0.3, 0.27, 0.25], 2.6],
  potion: [20, [0.4, 1.0, 0.5], 2.4],
};
const LIFE = 0.7;
const MOST = 400;
const between = (a, b) => a + Math.random() * (b - a);
const spot = new THREE.Object3D();

function cubes(scene, size, count, material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size, size), material, count);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

export class Bits {
  constructor(scene) {
    this.mesh = cubes(scene, 0.07, MOST, new THREE.MeshLambertMaterial());
    this.mesh.setColorAt(0, new THREE.Color());
    this.all = [];
  }

  burst(what, at) {
    const row = BURSTS[what];
    if (!row) return;
    const [count, rgb, speed] = row;
    // A bit brighter than real, so that they can be seen in the dark.
    const color = new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace).multiplyScalar(1.6);
    for (let i = 0; i < count && this.all.length < MOST; i++) {
      const around = Math.random() * 2 * Math.PI, lean = Math.random() * 1.4, v = between(0.4, 1) * speed;
      this.all.push({
        at: new THREE.Vector3().copy(at),
        go: new THREE.Vector3(Math.sin(lean) * Math.cos(around), Math.cos(lean), Math.sin(lean) * Math.sin(around)).multiplyScalar(v),
        size: between(0.4, 1.2),
        age: 0,
        color,
      });
    }
  }

  update(dt) {
    this.all = this.all.filter((bit) => (bit.age += dt) < LIFE);
    this.all.forEach((bit, i) => {
      bit.go.y -= 9 * dt;
      bit.at.addScaledVector(bit.go, dt);
      spot.position.copy(bit.at);
      spot.rotation.set(0, 0, 0);
      spot.scale.setScalar(bit.size);
      spot.updateMatrix();
      this.mesh.setMatrixAt(i, spot.matrix);
      this.mesh.setColorAt(i, bit.color);
    });
    this.mesh.count = this.all.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

const EACH = 14; // cubes in one fire
const HOT = new THREE.Color().setRGB(1, 0.9, 0.5, THREE.SRGBColorSpace).multiplyScalar(2.4);
const COOL = new THREE.Color().setRGB(0.9, 0.2, 0.05, THREE.SRGBColorSpace).multiplyScalar(2);

export class Flames {
  constructor(scene, fires) {
    this.mesh = cubes(scene, 0.16, fires.length * EACH, new THREE.MeshBasicMaterial());
    this.all = fires.flatMap((from) => Array.from({ length: EACH }, () => ({ from, age: 1 + Math.random(), at: new THREE.Vector3() })));
    this.color = new THREE.Color();
  }

  update(dt) {
    this.all.forEach((bit, i) => {
      bit.age += dt / 0.55;
      if (bit.age >= 1) {
        bit.age %= 1;
        bit.at.copy(bit.from).add(new THREE.Vector3().randomDirection().multiplyScalar(0.07));
        bit.up = between(0.5, 1);
        bit.size = between(0.6, 1);
        bit.turn = Math.random() * 1.6;
      }
      bit.up += 1.2 * dt;
      bit.at.y += bit.up * dt;
      spot.position.copy(bit.at);
      spot.rotation.set(0, bit.turn, bit.turn);
      spot.scale.setScalar(bit.size * (1 - bit.age ** 1.4));
      spot.updateMatrix();
      this.mesh.setMatrixAt(i, spot.matrix);
      this.mesh.setColorAt(i, this.color.lerpColors(HOT, COOL, bit.age));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
