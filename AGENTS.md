# Blood playground

Small proofs of concept, tests and benchmarks for the [Blood](https://github.com/anomalyco/blood)
language, to learn it and to compare it with other tools. Nothing here is production code.
`README.md` has the table of projects.

## Blood

- The toolchain is **Blood 0.0.25** (`~/.blood/bin/blood`). Blood is pre-alpha and moves fast:
  check syntax against `blood guide` / `blood guide std` and the `blood` skill, not memory.
- Inner loop: edit, then `blood test`. At the end: `blood check` + `blood lint` (and `blood build`
  for binaries). Don't stop until those pass, and say so if something could not be run.
- Prefer a std or `pkg/*` dependency (`blood guide packages`) over writing your own.
- External deps that are not in Blood's repo are pinned to a commit (see `web-*` for blood-web,
  `godot-poc` for godot-blood).

## Layout and conventions

- Each top-level folder is its own project: a package (`package.blood`) or a workspace
  (`workspace.blood` + packages). Projects don't depend on each other.
- Each project has:
  - a short `AGENTS.md` (the 3-line Blood boilerplate, plus anything specific to that project);
  - a `README.md`: what it is, how to run it, a walk through the code, "things learned on the
    way" and limits. Benchmarks also give the machine, the method, full tables and a History of
    what was tried, mistakes included;
  - a `Makefile` when there is more than `blood run`/`test`: `run`, `test`, `build`, `check`
    (`check` = `blood check && blood lint`), plus project-specific targets.
- Keep pure logic apart from I/O, the engine or the host, so that `blood test` covers it with
  no server, browser or GUI (e.g. `auction/` in `web-ssr`, `sim.blood` in `godot-poc`).
- Tests go in `*_tests.blood` next to the file they test.
- A new project: add a row to the table in the root `README.md`, and a line under
  "Getting started" if it needs extra tools (wasm-ld, Postgres, Godot, Node...).
- Build output stays out of git (`build/`, `.blood/`, `vendor/`, see `.gitignore`s).

## Machine

Linux (Arch + Omarchy, Hyprland, a tiling WM), Ryzen 5 8500G, RX 9070 XT. Numbers in READMEs
come from this machine; give the date and the Blood version with them. A GUI window opened
here is resized by the WM, so it will not open at the size you ask for.

## Writing

- READMEs and comments: plain, short sentences. The owner is learning English, so avoid idioms
  and very long sentences.
- Commits: `folder: what changed` in lower case (e.g. `pg-tx: warm the pool at startup`), with a
  short body. Only commit when asked.
