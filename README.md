# Blood playground

Small proofs of concept, tests and benchmarks for the [Blood](https://github.com/anomalyco/blood)
programming language: to learn it, and to see how it does against other tools. Each folder is
its own project. Nothing here is production code.

## Projects

| folder | what it is | headline |
|---|---|---|
| [`hello/`](hello) | First steps: structs, enums, "methods", services and layers | `blood run` prints a few shapes |
| [`ui-bench/`](ui-bench) | The same small GUI app in Blood's `ui` and in Odin + Skald, measured on RAM, VRAM, CPU and GPU | Blood redraws only what changed: ~4% CPU animating vs Skald's ~77% |
| [`browser-bench/`](browser-bench) | Blood Browser (headless, written in Blood) against headless Zen, taking screenshots of real pages | Faster and lighter on every page tried (e.g. 22 vs 152 MiB on example.com) |
| [`iouring/`](iouring) | An HTTP/1.1 server on Linux **io_uring**, with Go-style `httptest` tests and a benchmark against Go `net/http` | One ring per thread: 696k req/s vs Go's 349k on the same 6 CPUs |
| [`uringtcp/`](uringtcp) | A **two-way** TCP chat server on the same io_uring design: the server sends whenever it has something to say | Joins, leaves and messages are pushed to every client |
| [`todo-tui/`](todo-tui) | A small to-do list in the terminal, with Blood's `tui` package | Keyboard only; tested headless with `tui.TestApp` |
| [`life-wasm/`](life-wasm) | Conway's Game of Life in the browser: the rules in Blood, compiled to WebAssembly | A 4.4 KB module with no imports; about 67 µs a step on a 120×72 board |
| [`concurrency/`](concurrency) | A tour of Blood's concurrency next to Go: `fork`/`scope`, channels, `race`, timeouts, cancelling, `Mutex`, `Atomic`, `par_map` | 5 jobs of 200 ms finish in 200 ms; data races don't compile |
| [`web-ssr/`](web-ssr) | A live auction rendered on the server with [blood-web](https://github.com/anomalyco/blood-web): bids pushed to every browser over SSE, a countdown island in wasm | Pages work without JavaScript; with it, bids and the clock update live |
| [`web-spa/`](web-spa) | A shared pixel wall as a single-page app: the whole UI is a Blood island in wasm, with client-side routing | Paints travel over a WebSocket, presence and the feed over SSE |
| [`web-react/`](web-react) | A trip expense splitter mixing React and Blood: a Blood island inside React, and a React chart inside the island | The two frameworks share a page and talk only through messages |
| [`pg-tx/`](pg-tx) | A small bank over HTTP on Postgres: a connection pool, and one transaction per request that commits or rolls back | A failed transfer undoes its first statements; leaking a connection does not compile |
| [`godot-poc/`](godot-poc) | A Godot 4 node written in Blood with [godot-blood](https://github.com/rayonx/godot-blood): moons drawn by Blood, Inspector properties, a `lap` signal for a GDScript HUD | The maths is tested without Godot; a headless Godot run checks the rest |
| [`bloodlathe/`](bloodlathe) | A try of [bloodlathe](https://github.com/Sstobo/bloodlathe): one picture in, a 3D character with bones and moves out, all in Blood | The pipeline runs here; the drawings are made by hand on Linux |
| [`crypt/`](crypt) | A small 3D game with an over-the-shoulder camera, in Blood on Godot 4 and in the browser: a rogue with a crossbow against five waves of skeletons | The rules, the camera and a bot that wins the game are plain Blood: the same code runs in Godot and as wasm with three.js |

The numbers come from one machine (Ryzen 5 8500G, RX 9070 XT, Linux 7.3, Hyprland), on
2026-12-25. The benchmark READMEs give the method and the full tables, and `ui-bench`,
`iouring` and `uringtcp` keep a History of what was tried in what order, mistakes included.

## Getting started

You need the Blood toolchain, 0.0.25 here. Install Blood as its
[repository](https://github.com/anomalyco/blood) explains, then:

```sh
blood toolchain install 0.0.25
blood toolchain default 0.0.25
export PATH="$HOME/.blood/bin:$PATH"
```

Then, inside any project folder:

```sh
blood run          # run it
blood test         # run its tests
blood check        # type-check without running
```

`iouring/`, `uringtcp/`, `todo-tui/`, `life-wasm/`, `concurrency/`, the three `web-*` projects, `pg-tx/`, `godot-poc/` and `crypt/` also have a Makefile (`make run`, `make test`, `make build`).
The `web-*` projects pin blood-web to one commit. The benchmarks were measured on 0.0.23; their READMEs say so.
`life-wasm/` and the `web-*` projects need `wasm-ld` from LLVM 23 (Arch: `sudo pacman -S lld`), and `web-react/` also needs Node and npm.
`pg-tx/` needs a Postgres to talk to: set `DATABASE_URL` (see its `.env.example`).
`godot-poc/` needs Godot 4.7.x, and `make vendor` once to fetch the binding.
`crypt/` needs Blood 0.0.30 and Godot 4.7.x; its first `make run` downloads the binding and about 19 MB of models and sounds. Its browser version (`make web`) needs `wasm-ld`, not Godot. `make godot-web` puts the Godot version in the browser, and downloads Emscripten (about 1 GB).
`bloodlathe/` needs Node 22+, an image maker for the drawings, and `make setup` once.
The two servers need Linux with io_uring allowed (some containers and seccomp profiles block it).
`ui-bench/` needs wgpu-native and some desktop libraries, and `browser-bench/` needs Blood
Browser and Zen. See their READMEs.

## Learning Blood

- `blood guide` gives an overview, `blood guide std` the standard library signatures, and
  `blood guide list` all topics (ownership, effects, concurrency, testing, ...).
- `hello/` is the gentlest start.
- `iouring/README.md` has a list of "Blood things learned the hard way": thread rules,
  linear types, `fork`, and error types.
