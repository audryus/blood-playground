# bloodlathe

A try of [bloodlathe](https://github.com/Sstobo/bloodlathe): a pipeline written in Blood that
turns one picture into a 3D character (`.glb`) with bones and moves. An image maker draws the
character from eight sides, and Blood code carves the shape from the outlines, paints it and
puts bones in it.

This folder only holds a Makefile and notes. The code is a clone of bloodlathe at commit
`18f1665` (2026-12-31), in `vendor/` (not in git).

## Run it

Needs Blood 0.0.25, Node 22 or newer, Clang 16 or newer, and an image maker that takes a
picture as a reference (for example ChatGPT Images in the browser).

```sh
make setup        # clone bloodlathe, fetch packages, build the first tool
make skeletons    # the skeletons there are
make test         # bloodlathe's Blood tests (158, about 1 minute here)
```

Then, from `vendor/bloodlathe`, for a picture `pictures/NAME.png`:

```sh
./bloodlathe questions BODY > questions.json     # answer them in answers.json
./bloodlathe start NAME ../../pictures/NAME.png "who it is" answers.json
./bloodlathe orders NAME                         # the words for each drawing
# make each drawing, save it as studio/creatures/NAME/source/SHEET.png
./bloodlathe build NAME                          # 1 to 3 minutes, then opens the stage
```

On a Mac with the ChatGPT app, `./bloodlathe make` orders the drawings by itself. On Linux it
can't, so you make the 4 or 5 drawings by hand.

## Things learned on the way

- `setup` installs nothing when Blood 0.0.25 and Clang 16+ are already there. It only fetches
  4 packages and builds one tool.
- On 2026-12-31, `blood test` on the whole workspace: 158 tests passed in about 1 minute.

- First test, 2026-12-31: a fluffy white lizard from a phone photo (HEIC, turned into PNG with
  `heif-convert`), skeleton `fox`, drawings made by hand in an image maker.
  - The first build came out without bones ("nothing here is called four legs that stand
    apart"). The cause was one bad view: the image maker drew the 225° back three-quarter with
    the face to the camera, and it matched only 36 %. That spoiled the shape of the legs.
  - A quick fix, for a creature whose two sides are alike: replace that cell with cell 4 (135°)
    mirrored, and in the normal map also invert the red channel. Mean match went from 75 % to
    80 %, and the build gave 51 bones and 12 moves, in about 3 minutes.
  - A normal map that comes at another size must be scaled to the size of its sheet.
  - The head sheet was much fluffier than the head on the body (10.5 % alike), so the head
    sits as a lump on top of the neck. A new head drawing, closer to the body's head, should
    fix it.
  - A new head drawing with short fur, "NOT a round ball of fur" in `brief.json`, fixed the
    lump: mean match 83 %, head profile 15 % alike. It came at 1493×640, so each row was padded
    with backdrop to square cells. Left: a second mouth of the body shows under the head, and
    from the side the eyes look like dark holes.
  - Brave draws the stage on the CPU: WebGL gets the RX 9070 XT, but WebGPU gets SwiftShader,
    even with Shields off. The stage uses WebGPU.
  - Chrome screenshots of the stage time out (WebGL). `./bloodlathe far NAME` renders the walk
    without a graphics chip, which is a good way to look at the moves.

## Limits

- Characters, drawings and output live inside `vendor/bloodlathe` (`studio/creatures/`,
  `out/`), so they are not in this repository's git.
