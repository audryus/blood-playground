This is a Blood workspace (`workspace.blood` + one `package.blood` per folder). Our code is `game/` (the rules), `node/` (Godot) and `web/` (browser); `vendor/` is a pinned clone of godot-blood, patched by `patch-binding.sh` (run `make vendor`), never edit it by hand.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics. This project needs Blood 0.0.30.
Run `make test` after edits to the rules, `make godot-test` to check the game inside Godot (needs Godot 4.7.x: `godot` on PATH or `GODOT=...`), and `make web-test` to check the browser version (needs Node and a Chromium browser, `BROWSER=...`).
Both versions show the same `game/`. Put rules, places and the choice of animation there, never in `node/`, GDScript or JavaScript. `game/` has no engine and no host access.
Models and sounds are not in git: `assets.sh` downloads them at pinned commits. All are CC0; keep it so.
