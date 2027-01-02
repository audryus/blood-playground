// Draws the game with three.js. It decides nothing: every place and animation comes from Blood.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Puppet, addAimClips } from "./puppet.js";
import { Bits, Flames } from "./bits.js";

const CHARACTERS = ["hero", "minion", "runner", "warrior"];
const WEAPONS = ["arrow", "Skeleton_Blade", "Skeleton_Axe"];
const FORWARD = new THREE.Vector3(0, 0, -1);
const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);

export class Stage {
  /** Loads every model. `progress` gets a number from 0 to 1. */
  static async load(canvas, setup, progress) {
    const dungeon = [...new Set(setup.props.map((prop) => prop.model)), "bottle_A_green"];
    const files = [
      ...CHARACTERS.map((name) => [name, `characters/${name}.glb`]),
      ...WEAPONS.map((name) => [name, `weapons/${name}.gltf`]),
      ...dungeon.map((name) => [name, `dungeon/${name}.glb`]),
    ];
    const loader = new GLTFLoader();
    const models = {};
    let done = 0;
    await Promise.all(files.map(async ([name, path]) => {
      models[name] = await loader.loadAsync(`assets/${path}`);
      progress(++done / files.length);
    }));
    addAimClips(models.hero.animations, setup);
    return new Stage(canvas, setup, models);
  }

  constructor(canvas, setup, models) {
    this.setup = setup;
    this.models = models;
    this.time = 0;
    this.renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(srgb(0.09, 0.1, 0.18), 0.028);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.05, 200);
    this.scene.add(this.camera);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.4, 1));
    this.composer.addPass(new OutputPass());

    this.addSky();
    this.addMoon();
    this.addProps();
    this.bits = new Bits(this.scene);
    this.hero = new Puppet(models.hero, setup);
    this.hero.hide(setup.hidden);
    this.scene.add(this.hero.body);
    this.skeletons = [];
    this.bolts = Array.from({ length: 16 }, () => this.addBolt());
    this.potions = Array.from({ length: 6 }, () => this.addCopy("bottle_A_green"));
    this.fit();
    addEventListener("resize", () => this.fit());
  }

  fit() {
    const ratio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.composer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
  }

  addSky() {
    // The same dark sky with a few stars as project/scenes/night.gdshader.
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: "varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        varying vec3 dir;
        float noise(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
        void main() {
          vec3 eye = normalize(dir);
          vec3 color = mix(vec3(0.02, 0.024, 0.055), vec3(0.003, 0.004, 0.013), smoothstep(0.0, 0.6, eye.y));
          vec3 cell = floor(eye * 90.0);
          float here = length(fract(eye * 90.0) - 0.5);
          if (noise(cell) > 0.994) color += vec3(0.75, 0.82, 1.0) * (1.0 - smoothstep(0.0, 0.35, here)) * noise(cell + 7.0);
          gl_FragColor = vec4(color, 1.0);
        }`,
    }));
    this.scene.add(sky);
    this.sky = sky;
  }

  addMoon() {
    // Godot's light numbers are for a surface that gives all light back; three.js needs PI times more.
    this.scene.add(new THREE.AmbientLight(srgb(0.42, 0.5, 0.78), 0.38 * Math.PI));
    const moon = new THREE.DirectionalLight(srgb(0.6, 0.7, 1), 0.55 * Math.PI);
    moon.position.set(-0.329, 0.819, 0.47).multiplyScalar(40);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 5, far: 75 });
    moon.shadow.normalBias = 0.04;
    this.scene.add(moon);
  }

  /** The room. All copies of one model are drawn in one go. */
  addProps() {
    this.lights = [];
    const places = new Map();
    const fires = [];
    for (const prop of this.setup.props) {
      const at = new THREE.Object3D();
      at.position.set(prop.x, prop.y, prop.z);
      at.rotation.y = prop.turns * Math.PI / 2;
      at.updateMatrixWorld();
      if (!places.has(prop.model)) places.set(prop.model, []);
      places.get(prop.model).push(at.matrixWorld);
      if (prop.model === "torch_mounted") {
        fires.push(new THREE.Vector3(0, 0.52, 0.42).applyMatrix4(at.matrixWorld));
        const lamp = new THREE.PointLight(srgb(1, 0.58, 0.25), 0, 11, 1.2);
        lamp.position.set(0, 0.9, 0.9).applyMatrix4(at.matrixWorld);
        this.scene.add(lamp);
        this.lights.push(lamp);
      }
    }
    for (const [name, all] of places) {
      const model = this.models[name].scene;
      model.updateMatrixWorld(true);
      model.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const many = new THREE.InstancedMesh(mesh.geometry, mesh.material, all.length);
        all.forEach((place, i) => many.setMatrixAt(i, place.clone().multiply(mesh.matrixWorld)));
        many.castShadow = many.receiveShadow = true;
        this.scene.add(many);
      });
    }
    this.flames = new Flames(this.scene, fires);
  }

  copyOf(name) {
    const copy = this.models[name].scene.clone();
    copy.traverse((node) => { if (node.isMesh) node.castShadow = node.receiveShadow = true; });
    return copy;
  }

  addCopy(name) {
    const copy = this.copyOf(name);
    copy.visible = false;
    this.scene.add(copy);
    return copy;
  }

  addBolt() {
    const bolt = new THREE.Group();
    const arrow = this.copyOf("arrow");
    arrow.rotation.x = -Math.PI / 2; // the model points up
    bolt.add(arrow);
    bolt.visible = false;
    this.scene.add(bolt);
    return bolt;
  }

  restart() {
    for (const puppet of this.skeletons) {
      this.scene.remove(puppet.body);
      puppet.mixer.stopAllAction();
      puppet.body.traverse((node) => node.skeleton?.dispose());
    }
    this.skeletons = [];
  }

  place(puppet, actor, dt) {
    puppet.body.visible = actor.seen;
    if (!actor.seen) return;
    puppet.body.position.copy(actor.at);
    puppet.body.rotation.y = actor.face;
    puppet.play(actor);
    puppet.update(dt);
  }

  draw(frame, dt) {
    this.time += dt;
    this.camera.position.copy(frame.eye);
    this.camera.lookAt(frame.eye.x + frame.dir.x, frame.eye.y + frame.dir.y, frame.eye.z + frame.dir.z);
    this.camera.fov = frame.fov;
    this.camera.updateProjectionMatrix();
    this.sky.position.copy(frame.eye);

    this.place(this.hero, frame.hero, dt);
    frame.skeletons.forEach((one, i) => {
      if (!this.skeletons[i]) {
        const puppet = new Puppet(this.models[one.model], this.setup);
        puppet.arm(this.copyOf(one.weapon));
        this.scene.add(puppet.body);
        this.skeletons.push(puppet);
      }
      this.place(this.skeletons[i], one, dt);
    });
    frame.bolts.forEach((bolt, i) => {
      const body = this.bolts[i];
      body.visible = bolt.seen;
      body.position.copy(bolt.at);
      body.quaternion.setFromUnitVectors(FORWARD, new THREE.Vector3().copy(bolt.dir));
    });
    frame.potions.forEach((potion, i) => {
      const body = this.potions[i];
      body.visible = potion.there;
      body.position.copy(potion.at);
      body.position.y += 0.25 + 0.12 * Math.sin(this.time * 2.5);
      body.rotation.y = this.time * 1.5;
    });
    // Torches flicker, each one a little differently.
    this.lights.forEach((lamp, n) => {
      const wave = Math.sin(this.time * 9 + n * 2.1) * 0.25 + Math.sin(this.time * 23 + n) * 0.15;
      lamp.intensity = (3.2 + wave) * Math.PI;
    });
    this.flames.update(dt);
    this.bits.update(dt);
    this.composer.render(dt);
  }
}
