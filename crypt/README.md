# crypt: a 3D shooter with an over-the-shoulder camera

A small demo game, "Crypt Watch". You are a rogue with a crossbow in a walled yard at night.
Five waves of skeletons come out of the ground. Godot 4 draws the game. The game itself is
written in [Blood](https://github.com/anomalyco/blood), with the
[godot-blood](https://github.com/rayonx/godot-blood) binding.

![the rogue aims at a skeleton](shot.jpg)

```
make run          # build and play (the first time it downloads about 19 MB)
make demo         # watch the bot play
make test         # 25 Blood tests, no Godot needed
make godot-test   # press keys and play a full game in headless Godot: prints CHECK PASS
make check        # blood check + blood lint
make shots        # let the bot play in a window and save pictures
make edit         # open the project in the Godot editor
```

You need **Blood 0.0.30**, **Godot 4.7.x** (`godot` on your `PATH`, or `make run GODOT=...`),
Clang, `git` and `curl`.

## Controls

| key | action |
|---|---|
| W A S D | walk |
| Shift | run |
| mouse | look |
| right mouse | aim: the camera comes closer and you walk slowly |
| left mouse | shoot |
| Space | roll; nothing can hurt you in a roll |
| Q | camera to the other shoulder |
| Esc | pause; Esc again quits |
| R | play again, after the end |
| F11 | full screen |

A hit on the head does more damage. Some skeletons are fast, some are strong. Bottles
give health back.

## The layout

```
workspace.blood        game + the two godot-blood packages in vendor/
assets.sh              downloads the models and sounds at pinned commits
patch-binding.sh       makes godot-blood build on Blood 0.0.30
game/
  geom.blood           vectors, boxes, rays
  level.blood          where the walls and boxes are, and the way around them
  camera.blood         the over-the-shoulder camera
  sim.blood            the rules: hero, skeletons, bolts, waves
  bot.blood            a player made of code
  node.blood           the Crypt class that Godot sees
  puppet.blood         a model with its animations
  *_tests.blood        tests, next to the file they test
project/               the Godot project
  main.gd              mouse, pause, restart
  hud.gd               health, wave, crosshair, messages
  effects.gd           sounds and small bursts
  check.gd             the headless test of `make godot-test`
```

## How it works

1. Each physics frame, `node.blood` reads the keys and the mouse into an `Input`, and calls
   `Game.step`. The step moves everything and returns a list of events, such as "shot" or "kill".
2. `node.blood` then puts the Godot models where the game says they are, and sends each event
   as the signal `happened(what, at, amount)`. The HUD and the sounds only listen.
3. **The camera** turns around a point above the hero, and sits to one side and behind. When you
   aim, it moves from 3.9 to 2.7 m behind, and the view gets narrower (62 to 44 degrees). A ray
   goes from that point to the camera. If a wall is in the way, the camera stops before it.
4. **Aiming needs two rays.** The camera is not where the crossbow is. So the game first asks
   "what is under the crosshair?" with a ray from the camera. Then it sends the bolt from the
   crossbow to that point.
5. **The bot** gives the same `Input` as a person. One test lets it play the whole game. With
   no window, it wins in about 93 s of game time. So one test covers movement, waves, aiming
   and the end of the game.

Godot's own physics is not used. The level is a list of boxes, and `geom.blood` has the few
functions it needs. This is why the tests run without Godot.

## Things learned on the way

- **godot-blood was made for Blood 0.0.23.** On 0.0.30 it does not compile: values that go into
  Godot must now be `std.Storable`. `patch-binding.sh` adds this with `sed`, on a pinned commit.
- **A `str` field makes a struct not `Copy`.** Pass it with `move`, or `.clone()` it.
- **You cannot change a value inside an `Option` in place.** The Godot side of the game is
  kept in a `Vec` with zero or one item.
- **A list of numbers in a `for` needs a type**: `for x in [-8.0f64, 8.0]`.
- **Objects that Godot counts must be released.** They are `linear` in Blood, so the compiler
  tells you when you forget `.release()`. Use `godot.lend` to pass a node and keep it.
- **Walk and aim at the same time.** The models have no such animation. The game makes one: it
  copies the "aim" tracks of the arms over the "walk" animation.
- **Skeletons got stuck on corners.** The path cost did not count the box between the corner and
  the hero. The cost must be the real way around the box.
- **"Leaked instance" at the end of a fast headless run** is not from this game. A tiny Godot
  project with one sound and no Blood does the same with `--fixed-fps`, and not at normal speed.
- **Which Clang?** Lean brings its own `clang`, without the C headers. If it is first on the
  `PATH`, the build says `stddef.h` not found. Set `BLOOD_CC=/usr/bin/clang`.

## Limits

- **No browser version.** godot-blood does not build for the web. But the rules, the camera and
  the bot do not know Godot, so they could be compiled to wasm like `life-wasm/`, with a new
  drawing layer in JavaScript.
- Linux only as it is: the `.gdextension` file names only a `.so`.
- The level is flat, and the skeletons only know how to walk around boxes.
- Blood warns that Clang 23.1.5 can make wrong code for some loops, and asks for 23.1.8 or
  newer. No problem was seen here.

Tried on 2027-01-02 with Blood 0.0.30, Godot 4.7.2 and Clang 23.1.5.

## Credits

All models and sounds are CC0. Thank you to:

- [KayKit](https://kaylousberg.com) by Kay Lousberg: Adventurers, Skeletons and Dungeon Remastered
- [Kenney](https://kenney.nl): the sounds, from the FPS and 3D Platformer starter kits
