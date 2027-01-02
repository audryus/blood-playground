# godot-poc: a Godot 4 node written in Blood

A small proof of concept for [godot-blood](https://github.com/rayonx/godot-blood), the
GDExtension binding that lets you write Godot game code in Blood. A Blood class, `Orbits`,
extends `Node2D`: it moves a few moons around a sun, draws them itself, shows its settings in
the Inspector, and emits a `lap` signal that a short GDScript HUD listens to.

![orbits running in Godot](shot.png)

```
make vendor       # clone godot-blood at the pinned commit and patch it (once)
make test         # 5 Blood tests for the simulation, no Godot needed
make run          # build the .so and open the scene in Godot
make godot-test   # build, then check the extension headless: prints CHECK PASS
make edit         # open the project in the Godot editor
make check        # blood check + blood lint
```

You need **Godot 4.7.x**: `godot` on your `PATH` (Arch: `sudo pacman -S godot`), or
`make run GODOT=/path/to/Godot_v4.7.2-stable_linux.x86_64`. In the window: up / down change
the speed, `R` resets.

## The layout

```
workspace.blood        orbits + the two godot-blood packages in vendor/
orbits/
  sim.blood            the moons: plain Blood, no engine
  sim_tests.blood      tests for sim.blood
  node.blood           the Orbits class Godot sees, and the godot_blood_init entry point
project/               the Godot project
  orbits.gdextension   tells Godot to load bin/liborbits.so, entry godot_blood_init
  main.tscn            an Orbits node and a Label
  main.gd              the HUD: the only GDScript in the game
  check.gd             headless test used by `make godot-test`
```

## How it fits together

1. `blood build orbits --emit cdylib` makes `project/bin/liborbits.so`. The binding's C glue
   (`vendor/godot-blood/godot/glue/*.c`) is compiled into it.
2. Godot reads `orbits.gdextension`, loads the `.so` and calls `godot_blood_init`.
3. `init` calls `godot.run` and describes the class: its parent (`Node2D`), its virtuals
   (`_process`, `_draw`), properties with range hints, a method and a signal. All of it is plain
   Blood function calls, with no macros:

   ```blood
   library.class("Orbits", "Node2D", Orbits.new) { class =>
       godot.Node.on_process(mut class, Orbits.process)
       godot.CanvasItem.on_draw(mut class, Orbits.draw)
       class.property_hinted("speed", godot.PROPERTY_HINT_RANGE, "0,4,0.05", { o => o.sky.speed }, { o, v => o.sky.speed = v })
       class.method0("reset", Orbits.reset)
       class.signal("lap") { signal =>
           signal.argument<i64>("moon")
           signal.argument<i64>("laps")
       }
   }
   ```

4. From then on `Orbits` is a normal Godot class: you can place it in a scene, the Inspector
   shows `moons`, `speed` and `radius`, and GDScript can read `orbits.total_laps` and connect to
   `orbits.lap`.

The split is the useful part. `sim.blood` has no `needs { godot.Engine }`, so the maths is
tested with `blood test` and no engine at all. Only `node.blood` crosses into Godot, and every
function that does says so in its signature.

## Why `vendor/` and not a git `Dep`

godot-blood is not in Blood's package registry, and its `classes` package depends on its `godot`
package by path. Blood refuses to lock a git dependency that has path deps inside it ("external
package dependencies must use locked names, not paths"). Path deps must also be members of a
workspace. So `make vendor` clones the binding at a pinned commit (`d7042bd`, 2026-12-27), and
`workspace.blood` lists `vendor/godot-blood/godot` and `vendor/godot-blood/classes` as members.
`vendor/` is gitignored.

## Checked on

Blood 0.0.30 and Godot 4.7.2 (Arch package), 2027-01-02. Before that: Blood 0.0.25 and the
official Godot 4.7.2 Linux build, 2026-12-30.

The binding targets Blood 0.0.23. It builds on 0.0.25 with no changes, but not on 0.0.30: values
that go into Godot must now be `std.Storable`. `patch-binding.sh` adds this to the clone, and
`make vendor` runs it. `make godot-test`:

```
orbits: Blood extension loaded
ok   Orbits is a registered class = true
ok   properties read from the scene = [4, 0.5, 48.0]
ok   lap signals from Blood = [[0, 1], [0, 2]]
ok   total_laps read back = 2
ok   setter clamps moons = 12
ok   reset clears laps = 0
CHECK PASS
```

## Things learned on the way

- `godot.Vector2` and `godot.Color` are plain `@repr(C)` structs with public fields. Building
  them with `godot.Vector2 { x, y }` needs no engine. `godot.Vector2.new(..)` calls into Godot.
- A headless run with `--script` needs `project/.godot/extension_list.cfg`. Normally the editor
  writes it on first import. The Makefile writes it itself.
- On a tiling window manager (Hyprland) the window does not open at 640×480. Without
  `window/stretch/mode="canvas_items"` the scene was drawn off-centre and the HUD was cut off.
- Upstream's own example lives in `vendor/godot-blood/demo/`. It covers much more of the
  binding: inheritance between Blood classes, `RefCounted` returns, input events, traps.
