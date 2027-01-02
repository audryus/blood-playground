// Starts the page, and runs the loop: keys -> Blood -> picture, sounds and HUD.
// `?demo` lets the bot play; `?demo&speed=8` makes it play 8 times as fast.
import { Rules, KEY } from "./rules.js";
import { Stage } from "./stage.js";
import { Sounds } from "./sounds.js";
import { Hands } from "./input.js";
import { Hud } from "./hud.js";

const WON = 2;
const canvas = document.getElementById("view");
const cover = document.getElementById("cover");
const query = new URLSearchParams(location.search);
const demo = query.has("demo");
const speed = demo ? Math.min(Math.max(Number(query.get("speed")) || 1, 1), 16) : 1;

async function start() {
  const response = await fetch("crypt.wasm");
  if (!response.ok) throw new Error(`crypt.wasm: ${response.status}`);
  const rules = await Rules.load(await response.arrayBuffer());
  const hud = new Hud(rules.setup);
  const stage = await Stage.load(canvas, rules.setup, (part) => hud.cover(`Loading ${Math.round(part * 100)}%`));
  const sounds = await Sounds.load(stage);
  const hands = new Hands();
  let frame = rules.step({}, 0);
  let running = demo;
  let last = performance.now();
  const seen = {}; // how often each event happened, for check.mjs

  function restart() {
    rules.restart();
    stage.restart();
    hud.reset();
    frame = rules.step({}, 0);
  }

  function pause(on) {
    running = !on;
    hands.release();
    hands.active = running;
    hud.cover(on ? "Click to play" : null);
  }

  function step(dt) {
    frame = rules.step(demo ? { keys: KEY.bot } : hands.take(frame.zoom), dt);
    for (const event of frame.events) {
      seen[event.what] = (seen[event.what] ?? 0) + 1;
      sounds.play(event.what, event.at);
      stage.bits.burst(event.what, event.at);
      hud.happened(event, frame);
    }
  }

  function loop(now) {
    // After a long pause (another tab, for example) do not jump far ahead.
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (running) {
      for (let i = 0; i < speed; i++) step(dt);
      hud.draw(frame, dt * speed);
    }
    stage.draw(frame, running ? dt * speed : 0);
    requestAnimationFrame(loop);
  }

  if (demo) hud.cover(null);
  else {
    pause(true);
    cover.addEventListener("click", async () => {
      sounds.wake();
      try { await canvas.requestPointerLock(); }
      // Browsers refuse for about a second after Esc.
      catch { hud.cover("The browser needs a moment. Click again to play"); }
    });
    document.addEventListener("pointerlockchange", () => pause(document.pointerLockElement !== canvas));
  }
  addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.code === "KeyR" && frame.phase >= WON) restart();
    if (e.code === "KeyF") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  });
  // For check.mjs and for looking around in the console.
  window.crypt = { get frame() { return frame; }, get running() { return running; }, seen, stage, restart };
  requestAnimationFrame((now) => { last = now; loop(now); });
}

start().catch((error) => {
  console.error(error);
  document.getElementById("note").textContent = `The game could not start: ${error.message}`;
  cover.hidden = false;
});
