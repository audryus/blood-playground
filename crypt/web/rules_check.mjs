// Plays a full game in crypt.wasm with Node, no browser: `make web-test`.
import { readFile } from "node:fs/promises";
import { Rules, KEY } from "./page/rules.js";

let failures = 0;
const check = (what, good, detail = "") => {
  if (!good) failures++;
  console.log(good ? "ok  " : "FAIL", what, detail);
};
const rules = await Rules.load(await readFile(new URL("dist/crypt.wasm", import.meta.url)));
check("the level comes from Blood", rules.setup.props.length > 80, `${rules.setup.props.length} props`);

const before = rules.step({}, 0).hero.at.z;
let frame;
for (let i = 0; i < 20; i++) frame = rules.step({ forward: 1 }, 1 / 60);
check("W walks away from the camera", frame.hero.at.z < before - 0.5);
rules.restart();

const seen = {};
const t = performance.now();
let steps = 0;
do {
  frame = rules.step({ keys: KEY.bot }, 1 / 60);
  for (const { what } of frame.events) seen[what] = (seen[what] ?? 0) + 1;
} while (frame.phase < 2 && ++steps < 60 * 200);
const ms = performance.now() - t;
check("the bot wins", frame.phase === 2, `${Math.round(steps / 60)} s, ${frame.kills} kills, ${frame.health} health`);
check("five waves, and every skeleton that rose was killed", seen.wave === 5 && seen.rise === frame.kills, JSON.stringify(seen));
console.log(`one step with its JSON: ${(ms / steps * 1000).toFixed(0)} µs`);
console.log("RULES CHECK", failures ? "FAIL" : "PASS");
process.exitCode = failures ? 1 : 0;
