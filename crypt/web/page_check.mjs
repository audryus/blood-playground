// Opens the page in a headless browser, presses real keys and the mouse, then lets the bot play
// to the end: `make web-test`. Needs a Chromium browser: BROWSER=brave, chromium, ...
// SITE=https://.../ checks a published page instead of web/dist/.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

const dist = new URL("dist/", import.meta.url).pathname;
const pictures = new URL("../pictures/", import.meta.url).pathname;
const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".ogg": "audio/ogg", ".png": "image/png" };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let failures = 0;
const check = (what, good, detail = "") => {
  if (!good) failures++;
  console.log(good ? "ok  " : "FAIL", what, detail);
};

const server = createServer(async (ask, answer) => {
  const path = normalize(new URL(ask.url, "http://x").pathname);
  try {
    const body = await readFile(join(dist, path === "/" ? "index.html" : path));
    answer.writeHead(200, { "content-type": types[extname(path)] ?? (path === "/" ? "text/html" : "application/octet-stream") }).end(body);
  } catch { answer.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const home = process.env.SITE || `http://127.0.0.1:${server.address().port}/`;

const profile = await mkdtemp(join(tmpdir(), "crypt-check-"));
const browser = spawn(process.env.BROWSER || "brave", [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--mute-audio",
  "--disable-background-networking", "--window-size=1280,720", "--enable-gpu", "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
const problems = [];
try {
  const address = await new Promise((done, fail) => {
    let text = "";
    browser.stderr.on("data", (data) => {
      const found = (text += data).match(/ws:\/\/\S+/);
      if (found) done(found[0]);
    });
    browser.on("error", fail);
    browser.on("exit", () => fail(new Error(`the browser stopped:\n${text}`)));
    setTimeout(() => fail(new Error(`the browser did not start:\n${text}`)), 15000).unref();
  });
  const targets = await (await fetch(`http://${new URL(address).host}/json`)).json();
  const socket = new WebSocket(targets.find((one) => one.type === "page").webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    } else if (message.method === "Runtime.exceptionThrown") problems.push(message.params.exceptionDetails.exception?.description ?? "exception");
    else if (message.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(message.params.type)) problems.push(message.params.args.map((a) => a.value ?? a.description).join(" "));
    else if (message.method === "Network.responseReceived" && message.params.response.status >= 400) problems.push(`${message.params.response.status} ${message.params.response.url}`);
  };
  const send = (method, params = {}) => new Promise((done, fail) => {
    waiting.set(++id, (m) => (m.error ? fail(new Error(`${method}: ${m.error.message}`)) : done(m.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  const ask = async (code) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? code);
    return result.value;
  };
  const until = async (code, seconds) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(50)) if (await ask(code)) return true;
    return false;
  };
  const picture = async (name) => {
    await mkdir(pictures, { recursive: true });
    await writeFile(join(pictures, name), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  };
  const key = (type, code, key) => send("Input.dispatchKeyEvent", { type, code, key });
  const mouse = (type, button, x = 640, y = 360) => send("Input.dispatchMouseEvent", { type, button, x, y, clickCount: 1 });
  await Promise.all(["Runtime", "Network", "Page"].map((part) => send(`${part}.enable`)));

  await send("Page.navigate", { url: home });
  check("the page loads and waits for a click", await until("window.crypt && !crypt.running", 30));
  console.log("    drawn by", await ask("(() => { const gl = crypt.stage.renderer.getContext(); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER); })()"));
  await picture("web-start.png");
  await mouse("mousePressed", "left");
  await mouse("mouseReleased", "left");
  check("a click starts the game and hides the mouse", await until("crypt.running && !!document.pointerLockElement", 5));
  check("that click does not shoot", await ask("crypt.frame.shots === 0"));

  const z = await ask("crypt.frame.hero.at.z");
  await key("keyDown", "KeyW", "w");
  check("W walks away from the camera", await until(`crypt.frame.hero.at.z < ${z - 0.5}`, 5));
  await key("keyUp", "KeyW", "w");
  await mouse("mouseMoved", "none", 700, 360);
  check("the mouse turns the camera to the right", await until("crypt.frame.dir.x > 0.05", 3));
  await mouse("mousePressed", "right");
  check("right mouse aims", await until("crypt.frame.zoom > 0.9", 5));
  await mouse("mousePressed", "left");
  check("left mouse shoots", await until("crypt.seen.shot >= 1", 5));
  await picture("web-aim.png");
  await mouse("mouseReleased", "left");
  await mouse("mouseReleased", "right");
  await key("keyDown", "Space", " ");
  await key("keyUp", "Space", " ");
  check("space rolls", await until("crypt.seen.roll === 1", 3));
  await ask("document.exitPointerLock()");
  check("a free mouse stops the game", await until("!crypt.running", 3));

  await send("Page.navigate", { url: `${home}?demo` });
  await until("window.crypt?.running && crypt.stage.time > 7", 40);
  await picture("web-demo.png");
  const fps = await ask("new Promise((done) => { let n = 0; const t = performance.now(); (function go() { n++; performance.now() - t > 2000 ? done(n / 2) : requestAnimationFrame(go); })(); })");
  console.log(`    ${Math.round(fps)} pictures a second`);

  await send("Page.navigate", { url: `${home}?demo&speed=8` });
  await until("window.crypt?.frame.wave >= 4 && crypt.frame.skeletons.filter((s) => s.seen).length > 7", 45);
  await picture("web-fight.png");
  await until("crypt.frame.phase >= 2", 45);
  await sleep(500);
  await picture("web-end.png");
  const end = await ask("({ phase: crypt.frame.phase, kills: crypt.frame.kills, models: crypt.stage.skeletons.length, seen: crypt.seen })");
  check("the bot wins on the page", end.phase === 2 && end.models === end.kills, JSON.stringify(end));
  await key("keyDown", "KeyR", "r");
  check("R begins again", await until("crypt.frame.kills === 0 && crypt.frame.health === 100", 3));
  check("no errors in the console", problems.length === 0, problems.slice(0, 5).join("\n"));
} finally {
  if (browser.exitCode === null) {
    const gone = new Promise((done) => browser.on("exit", done));
    browser.kill();
    await gone;
  }
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log("PAGE CHECK", failures ? "FAIL" : "PASS");
process.exit(failures ? 1 : 0);
