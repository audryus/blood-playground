// Serves a folder and opens it in a headless browser, with real keys and a real mouse. Used by the
// page checks of both browser versions. Needs a Chromium browser: BROWSER=brave, chromium, ...
// SITE=https://.../ checks a published page instead of the folder.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

const pictures = new URL("../pictures/", import.meta.url).pathname;
const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".ogg": "audio/ogg", ".png": "image/png" };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/// Runs `steps(page)` and prints PAGE CHECK PASS or FAIL.
export async function checkPage(dist, steps) {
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

    await steps({ home, problems, check, send, ask, until, picture, key, mouse, sleep });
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
}
