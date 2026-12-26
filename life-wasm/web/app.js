// Draws the board and handles input. The rules live in life.wasm (built from life.blood).

const W = 120, H = 72, N = W * H, CELL = 8;
const $ = (id) => document.getElementById(id);

// Gosper's glider gun: it fires a new glider every 30 generations.
const GUN = [[24,0],[22,1],[24,1],[12,2],[13,2],[20,2],[21,2],[34,2],[35,2],[11,3],[15,3],[20,3],[21,3],
  [34,3],[35,3],[0,4],[1,4],[10,4],[16,4],[20,4],[21,4],[0,5],[1,5],[10,5],[14,5],[16,5],[17,5],[22,5],
  [24,5],[10,6],[16,6],[24,6],[11,7],[15,7],[12,8],[13,8]];

async function load() {
  const bytes = await (await fetch("life.wasm")).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports;
  if (e.__wasm_call_ctors) e.__wasm_call_ctors();
  return e;
}

function start(e) {
  // Two boards in wasm memory: step reads `cur` and writes `next`, then they swap.
  let cur = e.blood_alloc(N, 16) >>> 0;
  let next = e.blood_alloc(N, 16) >>> 0;
  if (!cur || !next) throw new Error("blood_alloc failed");
  // A view must be made again after each call: memory.grow would detach an old one.
  const cells = (p) => new Uint8Array(e.memory.buffer, p, N);

  const canvas = $("board"), ctx = canvas.getContext("2d");
  canvas.width = W * CELL;
  canvas.height = H * CELL;

  let gen = 0, pop = 0, playing = false, last = 0, seed = (Date.now() >>> 0) || 1;
  const cellColor = getComputedStyle(document.documentElement).getPropertyValue("--cell").trim();

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = cellColor;
    const c = cells(cur);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (c[y * W + x]) ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 1, CELL - 1);
    $("gen").textContent = gen;
    $("pop").textContent = pop;
  }

  // Browsers round performance.now() to about 0.1 ms, which is longer than one step,
  // so time 200 steps on a spare random board once and show the average.
  {
    const a = e.blood_alloc(N, 16) >>> 0, b = e.blood_alloc(N, 16) >>> 0, runs = 200;
    e.life_scatter(a, N, 12345, 22);
    const t = performance.now();
    for (let i = 0; i < runs; i++) e.life_step(i % 2 ? b : a, N, i % 2 ? a : b, N, W, H);
    $("us").textContent = `${Math.round((performance.now() - t) * 1000 / runs)} µs`;
    e.blood_free(a, N);
    e.blood_free(b, N);
  }

  function step() {
    pop = e.life_step(cur, N, next, N, W, H) >>> 0;
    [cur, next] = [next, cur];
    gen++;
    draw();
  }

  function reset(fill) {
    gen = 0;
    fill();
    pop = e.life_population(cur, N) >>> 0;
    draw();
  }
  const random = () => reset(() => { e.life_scatter(cur, N, seed, 22); seed = (seed * 1664525 + 1013904223) >>> 0; });
  const clear = () => reset(() => cells(cur).fill(0));
  const gun = () => reset(() => { const c = cells(cur); c.fill(0); for (const [x, y] of GUN) c[(y + 4) * W + x + 4] = 1; });

  function setPlaying(on) {
    playing = on;
    $("play").firstChild.textContent = on ? "Pause" : "Play";
  }

  function tick(now) {
    const every = 1000 / Number($("speed").value);
    if (playing && now - last >= every) { last = now; step(); }
    requestAnimationFrame(tick);
  }

  // Drawing: the first cell you press decides whether the drag paints or erases.
  let paint = -1;
  function cellAt(ev) {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - r.left) / r.width * W);
    const y = Math.floor((ev.clientY - r.top) / r.height * H);
    return x >= 0 && x < W && y >= 0 && y < H ? y * W + x : -1;
  }
  // A fast drag skips cells between two pointer events, so fill the line between them.
  let lastCell = -1;
  function paintAt(ev) {
    const i = cellAt(ev);
    if (i < 0) return;
    const c = cells(cur);
    if (paint < 0) paint = c[i] ? 0 : 1;
    const from = lastCell < 0 ? i : lastCell;
    const x0 = from % W, y0 = (from / W) | 0, x1 = i % W, y1 = (i / W) | 0;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    let changed = false;
    for (let k = 0; k <= n; k++) {
      const j = Math.round(y0 + (y1 - y0) * k / n) * W + Math.round(x0 + (x1 - x0) * k / n);
      if (c[j] !== paint) { c[j] = paint; pop += paint ? 1 : -1; changed = true; }
    }
    lastCell = i;
    if (changed) draw();
  }
  canvas.addEventListener("pointerdown", (ev) => { canvas.setPointerCapture(ev.pointerId); paint = -1; lastCell = -1; paintAt(ev); });
  canvas.addEventListener("pointermove", (ev) => { if (ev.buttons) paintAt(ev); });
  canvas.addEventListener("pointerup", () => { paint = -1; lastCell = -1; });

  $("play").onclick = () => setPlaying(!playing);
  $("step").onclick = () => { setPlaying(false); step(); };
  $("random").onclick = random;
  $("glider").onclick = gun;
  $("clear").onclick = () => { setPlaying(false); clear(); };
  $("speed").oninput = () => { $("fps").textContent = $("speed").value; };
  addEventListener("keydown", (ev) => {
    if (ev.target.tagName === "INPUT" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === " ") { ev.preventDefault(); setPlaying(!playing); }
    else if (k === "s") $("step").click();
    else if (k === "r") random();
    else if (k === "g") gun();
    else if (k === "c") $("clear").click();
  });

  gun();
  setPlaying(true);
  requestAnimationFrame(tick);
}

load().then(start).catch((err) => {
  $("error").hidden = false;
  $("error").textContent = `Could not start: ${err.message}\nBuild it first with "make build", then serve this folder with "make run".`;
});
