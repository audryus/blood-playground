// The door to crypt.wasm: the whole game in Blood. No browser things here, so Node can use it too.

const ROOM = 128 * 1024; // bytes for one JSON text

export const KEY = { sprint: 1, aim: 2, fire: 4, roll: 8, swap: 16, bot: 32 };

export class Rules {
  static async load(bytes) {
    const { instance } = await WebAssembly.instantiate(bytes, {});
    return new Rules(instance.exports);
  }

  constructor(wasm) {
    this.wasm = wasm;
    wasm.__wasm_call_ctors?.();
    this.out = wasm.blood_alloc(ROOM, 16) >>> 0;
    if (!this.out) throw new Error("crypt.wasm: no memory");
    this.text = new TextDecoder();
    this.setup = this.read(wasm.crypt_setup(this.out, ROOM));
    this.game = 0n;
    this.restart();
  }

  read(length) {
    if (!length) throw new Error("crypt.wasm gave no answer");
    // Make the view again each time: when the memory grows, an old one is empty.
    return JSON.parse(this.text.decode(new Uint8Array(this.wasm.memory.buffer, this.out, length)));
  }

  restart() {
    if (this.game) this.wasm.crypt_drop(this.game);
    this.game = this.wasm.crypt_new();
    if (!this.game) throw new Error("crypt.wasm: no memory for a game");
  }

  /** Moves the game on by `dt` seconds and returns what to draw. */
  step(input, dt) {
    const { turn = 0, tilt = 0, strafe = 0, forward = 0, keys = 0 } = input;
    return this.read(this.wasm.crypt_step(this.game, turn, tilt, strafe, forward, keys, dt, this.out, ROOM));
  }
}
