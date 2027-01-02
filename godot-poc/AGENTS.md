This is a Blood workspace (`workspace.blood` + one `package.blood` per folder). Our code is `orbits/`; `vendor/` is a pinned clone of godot-blood, patched for Blood 0.0.30 by `patch-binding.sh` (run `make vendor`), never edit it by hand.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood test orbits` after edits, `make godot-test` to check the extension inside Godot (needs Godot 4.7.x: `godot` on PATH or `GODOT=...`).
