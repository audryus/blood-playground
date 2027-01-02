// The sounds, placed in the room.
import * as THREE from "three";

// what: [sound, volume in dB, pitch] - the same as in project/effects.gd
const SOUNDS = {
  shot: ["weapon_change", -2, 1.5],
  thud: ["fall", -10, 1.6],
  hit: ["enemy_hurt", -6, 1],
  crack: ["enemy_hurt", -3, 1.4],
  kill: ["break", -4, 1],
  headshot: ["break", 0, 1.3],
  swing: ["enemy_attack", -12, 0.8],
  rise: ["enemy_destroy", -14, 0.6],
  hurt: ["enemy_hurt", 0, 0.6],
  roll: ["jump_a", -10, 0.8],
  potion: ["coin", -4, 0.8],
  clear: ["coin", 0, 0.6],
};

export class Sounds {
  static async load(stage) {
    const sounds = new Sounds();
    const loader = new THREE.AudioLoader();
    const names = [...new Set(Object.values(SOUNDS).map((row) => row[0]))];
    sounds.buffers = {};
    await Promise.all(names.map(async (name) => {
      // A browser that cannot play .ogg still gets the game, without that sound.
      try { sounds.buffers[name] = await loader.loadAsync(`assets/sounds/${name}.ogg`); }
      catch (error) { console.warn(`no sound ${name}:`, error); }
    }));
    const ear = new THREE.AudioListener();
    stage.camera.add(ear);
    sounds.context = ear.context;
    // 24 players, used again and again, in turn.
    sounds.voices = Array.from({ length: 24 }, () => {
      const voice = new THREE.PositionalAudio(ear);
      voice.setRefDistance(12);
      stage.scene.add(voice);
      return voice;
    });
    sounds.turn = 0;
    return sounds;
  }

  /** Browsers allow sound only after a click. */
  wake() { this.context.resume(); }

  play(what, at) {
    const row = SOUNDS[what];
    if (!row || !this.buffers[row[0]] || this.context.state !== "running") return;
    const voice = this.voices[this.turn++ % this.voices.length];
    if (voice.isPlaying) voice.stop();
    voice.setBuffer(this.buffers[row[0]]);
    voice.setVolume(10 ** (row[1] / 20));
    voice.setPlaybackRate(row[2] * (0.93 + Math.random() * 0.14));
    voice.position.copy(at);
    voice.updateMatrixWorld();
    voice.play();
  }
}
