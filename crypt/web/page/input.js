// Keys and mouse, collected between two steps of the game.
import { KEY } from "./rules.js";

const SENSITIVITY = 0.0024; // radians for one pixel, the same as in Godot

export class Hands {
  constructor() {
    this.release();
    addEventListener("keydown", (e) => {
      if (!this.active) return;
      if (["Space", "Tab", "KeyQ"].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      if (e.code === "Space") this.once |= KEY.roll;
      if (e.code === "KeyQ") this.once |= KEY.swap;
    });
    addEventListener("keyup", (e) => this.down.delete(e.code));
    addEventListener("mousedown", (e) => this.active && this.down.add(`Mouse${e.button}`));
    addEventListener("mouseup", (e) => this.down.delete(`Mouse${e.button}`));
    addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("mousemove", (e) => {
      if (!this.active) return;
      this.x += e.movementX;
      this.y += e.movementY;
    });
    this.active = false;
  }

  /** Forget everything that is held, for example when the game stops. */
  release() {
    this.down = new Set();
    this.once = 0;
    this.x = this.y = 0;
  }

  take(zoom) {
    const held = (code) => (this.down.has(code) ? 1 : 0);
    // Aiming is slower, so small moves are easy.
    const turn = SENSITIVITY * (1 - 0.5 * zoom);
    const input = {
      turn: -this.x * turn,
      tilt: -this.y * turn,
      strafe: held("KeyD") - held("KeyA"),
      forward: held("KeyW") - held("KeyS"),
      keys: this.once
        | (held("ShiftLeft") || held("ShiftRight") ? KEY.sprint : 0)
        | (held("Mouse2") ? KEY.aim : 0)
        | (held("Mouse0") ? KEY.fire : 0),
    };
    this.once = 0;
    this.x = this.y = 0;
    return input;
  }
}
