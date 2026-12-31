This is a Blood workspace (`workspace.blood` + one `package.blood` per folder). Our code is `orbits/`; `vendor/` is a pinned clone of godot-blood (run `make vendor`), never edit it.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood test orbits` after edits, `make godot-test` to check the extension inside Godot (needs Godot 4.7.x: `godot` on PATH or `GODOT=...`).
