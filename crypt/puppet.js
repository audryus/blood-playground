// A model with its animations.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const clean = THREE.PropertyBinding.sanitizeNodeName; // three.js takes the dots out of names
const boneOf = (track) => track.name.slice(0, track.name.lastIndexOf("."));

/** Makes the `Aim_...` animations: the legs of one, the arms of another. */
export function addAimClips(clips, setup) {
  const upper = new Set(setup.upper.map(clean));
  const find = (name) => clips.find((clip) => clip.name === name);
  const arms = find(setup.aiming).tracks.filter((track) => upper.has(boneOf(track)));
  for (const legs of setup.aim_legs) {
    const walk = find(legs);
    const rest = walk.tracks.filter((track) => !upper.has(boneOf(track)));
    clips.push(new THREE.AnimationClip(`Aim_${legs}`, walk.duration, [...rest, ...arms]));
  }
}

export class Puppet {
  constructor(gltf, setup) {
    this.body = clone(gltf.scene);
    this.body.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = node.receiveShadow = true;
      // The box around a skinned mesh does not follow its bones, so do not hide it by that box.
      node.frustumCulled = false;
    });
    this.clips = gltf.animations;
    this.loops = new Set(setup.loops.flatMap((name) => [name, `Aim_${name}`]));
    this.mixer = new THREE.AnimationMixer(this.body);
    this.parts = new Map(); // name: { action, weight }
    this.playing = "";
  }

  hide(names) {
    for (const name of names) this.body.getObjectByName(clean(name)).visible = false;
  }

  arm(weapon) {
    this.body.getObjectByName(clean("handslot.r")).add(weapon);
  }

  play({ act, blend, speed, again }) {
    if (this.playing === act && !again) return;
    let part = this.parts.get(act);
    if (!part) {
      const clip = this.clips.find((one) => one.name === act);
      if (!clip) throw new Error(`no animation ${act}`);
      const action = this.mixer.clipAction(clip);
      action.setLoop(this.loops.has(act) ? THREE.LoopRepeat : THREE.LoopOnce);
      action.clampWhenFinished = true;
      part = { action, weight: 0 };
      this.parts.set(act, part);
    }
    part.action.reset().setEffectiveTimeScale(speed).play();
    this.playing = act;
    this.blend = blend;
  }

  /** The weights of all animations always add up to 1, or the model would show its T-pose. */
  update(dt) {
    const main = this.parts.get(this.playing);
    const before = main.weight;
    const alone = this.parts.size === 1 || this.blend <= 0;
    main.weight = alone ? 1 : Math.min(1, before + dt / this.blend);
    const keep = before < 1 ? (1 - main.weight) / (1 - before) : 0;
    for (const part of this.parts.values()) {
      if (part !== main) part.weight *= keep;
      if (part.weight < 1e-4 && part !== main) {
        part.weight = 0;
        part.action.stop();
      } else part.action.setEffectiveWeight(part.weight);
    }
    this.mixer.update(dt);
  }
}
