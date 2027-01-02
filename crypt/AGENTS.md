This is a Blood workspace (`workspace.blood` + one `package.blood` per folder). Our code is `game/`; `vendor/` is a pinned clone of godot-blood, patched by `patch-binding.sh` (run `make vendor`), never edit it by hand.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics. This project needs Blood 0.0.30.
Run `make test` after edits to the rules, `make godot-test` to check the game inside Godot (needs Godot 4.7.x: `godot` on PATH or `GODOT=...`).
Only `node.blood` and `puppet.blood` may use the engine; `sim`, `level`, `camera`, `geom` and `bot` stay plain Blood.
Models and sounds are not in git: `assets.sh` downloads them at pinned commits. All are CC0; keep it so.
