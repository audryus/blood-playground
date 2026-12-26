# life-wasm

Conway's Game of Life in the browser. The rules are written in Blood and compiled to a
**4.4 KB WebAssembly module** with no imports; the page only draws and handles input.

```
make run      # build, then open http://localhost:8000
make test     # 7 tests of the rules, no browser needed
make build    # web/life.wasm
make check    # blood check + blood lint
```

Needs `wasm-ld` from LLVM 23, the same version as clang (Arch: `sudo pacman -S lld`).
Rust's bundled `rust-lld` is LLD 22 and can't read LLVM 23 bitcode.

| Key | Does |
|---|---|
| space | play / pause |
| `s` | one step |
| `r` | random board |
| `g` | Gosper's glider gun |
| `c` | clear |
| click / drag | draw (or erase, if the first cell was alive) |

## How it fits together

- `life.blood`: the board is `w * h` bytes (1 alive, 0 dead), with edges that wrap. `step` writes
  the next generation into a second board and returns the population. `@export` makes
  `life_step`, `life_scatter` and `life_population` callable from JavaScript; a `[u8]`
  arrives as pointer + length.
- `life.root` is the build entry: a wasm library keeps only what that function reaches.
- `web/app.js`: allocates two boards in wasm memory with `blood_alloc`, calls `life_step(cur, next)`
  and swaps them. The "one step" figure is an average over 200 steps at load, because browsers round
  `performance.now()` to about 0.1 ms. On this machine one step of the 120×72 board is about 67 µs
  in Chrome and 52 µs in Node.
- `life_tests.blood`: blinker, block, a lonely cell, edge wrap, a glider after 4 steps,
  repeatable random fill, and a wrong-size board.
