# crypt: a 3D shooter with an over-the-shoulder camera

A small demo game, "Crypt Watch". You are a rogue with a crossbow in a walled yard at night.
Five waves of skeletons come out of the ground. Godot 4 draws the game. The game itself is
written in [Blood](https://github.com/anomalyco/blood), with the
[godot-blood](https://github.com/rayonx/godot-blood) binding.

There is also a **browser version** ([play it here](https://audryus.github.io/blood-playground/crypt/)): the same Blood code compiled to WebAssembly, and drawn by
[three.js](https://threejs.org). The Godot version runs in the browser too: see
[Godot in the browser](#godot-in-the-browser).

![the rogue aims at a skeleton, in Godot](shot.jpg)
![the same game in a browser](shot-web.jpg)

```
make run          # build and play in Godot (the first time it downloads about 19 MB)
make web          # build the browser version, then open http://localhost:8000
make demo         # watch the bot play
make test         # 31 Blood tests, no Godot and no browser needed
make godot-test   # press keys and play a full game in headless Godot: prints CHECK PASS
make web-test     # the same for the browser: RULES CHECK PASS, PAGE CHECK PASS
make godot-web    # the Godot game itself in the browser (the first time: Emscripten, about 1 GB)
make godot-web-test   # press keys and let the bot win on that page: PAGE CHECK PASS, two times
make check        # blood check + blood lint
make shots        # let the bot play in a window and save pictures
make edit         # open the project in the Godot editor
```

You need **Blood 0.0.30**, **Godot 4.7.x** (`godot` on your `PATH`, or `make run GODOT=...`),
Clang, `git` and `curl`. The browser version does not need Godot, but it needs `wasm-ld` (Arch:
`sudo pacman -S lld`) and Python for the small web server. `make web-test` needs Node 22+ and a
Chromium browser (`make web-test BROWSER=chromium`; the default is `brave`).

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
| Esc | pause; Esc again quits (Godot only) |
| R | play again, after the end |
| F11 | full screen (F in the browser) |

A hit on the head does more damage. Some skeletons are fast, some are strong. Bottles
give health back.

## The layout

```
workspace.blood        game, node, web + the two godot-blood packages in vendor/
assets.sh              downloads the models and sounds at pinned commits
patch-binding.sh       makes godot-blood build on Blood 0.0.30
game/                  the game: plain Blood, no engine
  geom.blood           vectors, boxes, rays
  level.blood          where the walls and boxes are, and the way around them
  camera.blood         the over-the-shoulder camera
  sim.blood            the rules: hero, skeletons, bolts, waves
  bot.blood            a player made of code
  acts.blood           which animation each model plays
  *_tests.blood        tests, next to the file they test
node/                  the Godot side
  node.blood           the Crypt class that Godot sees
  puppet.blood         a model with its animations
project/               the Godot project
  main.gd              mouse, pause, restart
  hud.gd               health, wave, crosshair, messages
  effects.gd           sounds and small bursts
  check.gd             the headless test of `make godot-test`
web/                   the browser side
  web.blood            what JavaScript can call: a new game, and one step
  page/                the page: rules.js talks to the wasm, stage.js draws with three.js
  three.sh             downloads three.js and checks its hash
  dist.sh              puts the page, the models and three.js into web/dist/
  publish.sh           puts web/dist/ on GitHub Pages
  rules_check.mjs      plays a game in the wasm with Node
  page_check.mjs       plays a game on the page in a headless browser
  browser.mjs          starts that browser; both page checks use it
godot-web/             the Godot game in the browser
  cc.py                Blood's C compiler for this build: Emscripten's clang
  ld.py                Blood's linker for this build: makes a "side module"
  runtime.c            memory from Godot, and the first function that Godot calls
  templates.py         downloads the one Godot web template that is needed
  page_check.mjs       plays a game on that page
project/web.gd         the address, the mouse and the page check, only in the browser
project/export_presets.cfg   the web export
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

### In the browser

`crypt.wasm` imports nothing. JavaScript calls four functions: `crypt_setup` (the level, once),
`crypt_new`, `crypt_step` and `crypt_drop`. `crypt_step` gets the keys and the mouse, and writes
one JSON text: the camera, every model with its animation, the events and the numbers of the HUD.
JSON is not the fastest way, but it is easy to read and hard to get wrong. One step with its JSON
takes about 43 µs in Node, and a picture at 60 Hz has 16,700 µs.

The bot gets the same result in the wasm file and in Godot at 60 steps a second: 41 kills and 94
bolts in 92 s.

`make web-build` fills `web/dist/` (about 21 MB). It is a plain folder of files, so any static web
server can host it. `make publish` tests it and puts it on GitHub Pages, in the `gh-pages` branch.
That branch always has one commit, so the repository does not grow. Add `?demo` to the address to watch the bot, and `?demo&speed=8` to see it
play faster.

### Godot in the browser

Godot can export a game to the web: Godot itself becomes wasm, and draws with WebGL. Our library
must then be wasm too, and Godot loads it while it runs. Emscripten calls such a file a *side
module*. Blood 0.0.30 cannot make one: it only makes wasm files that work alone. But Blood lets us
choose its C compiler (`BLOOD_CC`) and its wasm linker (`BLOOD_WASM_LD`), so two small scripts
take their place:

1. `cc.py` gives Blood's code to Emscripten's clang with `-fPIC`. It also changes Blood's
   generated code in three places: memory comes from Godot, the first function gets another name,
   and one address is written in a way that a side module allows.
2. `ld.py` links the objects with `emcc -sSIDE_MODULE`. The result is `libcrypt.wasm`.
3. Godot exports the project with its `dlink_nothreads` template. "No threads" means that any
   static web server is enough, with no special headers.

`game/` and `node/` have no change at all. The HUD, sounds and bursts of the Godot project also
work as they are. Add `?demo` to the address to watch the bot, or `?demo&speed=3` for a faster bot.

| | Godot (`make godot-web`) | three.js (`make web`) |
|---|---|---|
| All files | 57 MB | 22 MB |
| All files with gzip | 20 MB | 7 MB |
| The Blood part | 130 KB | 135 KB |
| Drawing code of our own | none | `web/page/` |
| Tools to build it | Emscripten, about 1 GB | `wasm-ld` |
| Depends on | details inside Blood's compiler | normal Blood |

### No physics engine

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
- **State in wasm.** Blood has no global variables. `std.hot.try_box_new` keeps the game and gives
  a number for it. JavaScript gives that number back in each call.
- **Mixing animations in three.js.** When the weights do not add up to 1, the model shows a bit of
  its T-pose. `puppet.js` always makes them add up to 1.
- **Lights.** The light numbers of Godot times PI give nearly the same picture in three.js.
- **wasm checks the types of every call.** Blood has 64-bit numbers for pointers, and Godot has
  32-bit pointers on the web. On a PC nobody sees a difference. In wasm, Godot stopped with
  "function signature mismatch". A C function with the right types now stands between them.
- **Two owners of one memory.** Blood's wasm runtime thinks that the whole memory is its own. Inside
  Godot it must ask Godot, with blocks aligned to 16 bytes. Emscripten promises only 8.
- **godot-blood thought that a pointer has 8 bytes.** `patch-binding.sh` now uses `sizeof(void *)`
  for the sizes of Godot's strings and arrays. Nothing changes on a PC.
- **The browser takes Esc.** The game never sees that key: the mouse is just free again. So `web.gd`
  looks at the mouse, and pauses the game.
- **Godot has a simpler renderer for browsers.** The moon was stronger there and the sky nearly
  black. `main.gd` changes two numbers for it.
- **Which Clang?** Lean brings its own `clang`, without the C headers. If it is first on the
  `PATH`, the build says `stddef.h` not found. Set `BLOOD_CC=/usr/bin/clang`.

## Limits

- **The Godot web build is an experiment.** Blood and godot-blood do not support it. `cc.py` changes
  Blood's generated code, so a new Blood version can break it. It then stops with a message.
- The three.js version has its own drawing code. The HUD, sounds and bursts are written twice.
- If Blood code traps in the Godot web build, the whole page stops, with no message from Blood.
- Both browser versions need a keyboard and a mouse. They were tried only in Brave. Old
  versions of Safari cannot play `.ogg` sounds; the three.js version should then run without them.
- On a PC, the Godot version is for Linux only: the `.gdextension` file names only a `.so` and the
  web file.
- The level is flat, and the skeletons only know how to walk around boxes.
- Blood warns that Clang 23.1.5 can make wrong code for some loops, and asks for 23.1.8 or
  newer. No problem was seen here.

Tried on 2027-01-02 with Blood 0.0.30, Godot 4.7.2, Clang 23.1.5, three.js 0.188.0, Node 26.15.1,
Emscripten 4.0.20 and Brave 159.

## Credits

All models and sounds are CC0. Thank you to:

- [KayKit](https://kaylousberg.com) by Kay Lousberg: Adventurers, Skeletons and Dungeon Remastered
- [Kenney](https://kenney.nl): the sounds, from the FPS and 3D Platformer starter kits

three.js and Godot are under the MIT license.
