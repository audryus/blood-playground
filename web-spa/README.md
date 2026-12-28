# web-spa: Pixel wall

A shared pixel canvas, written as a **single-page app (SPA)** in Blood with
[blood-web](https://github.com/anomalyco/blood-web). Open it in two windows and paint: every
stroke appears everywhere at once.

- The **whole UI** is one WebAssembly module, compiled from Blood (`client/`).
- **Client-side routing**: `/`, `/stats` and `/about` switch without reloading the page. The
  address bar, the back button and deep links all work.
- **WebSocket** (`/ws`): paints go up, everyone's paints come back down.
- **Server-Sent Events** (`/events`): how many people are online, and an activity feed.
- **fetch** (`/api/stats`): JSON for the stats page, decoded into the *same Blood type* the
  server encoded.
- The server is Blood too (`pkg/http`), and so is the shared model in `wall/`: one board, one
  protocol parser, used on both sides.

The only hand-written JavaScript is `static/net.js` (about 80 lines, half of them comments). It exists because blood-web
has no WebSocket client; see [Why a JavaScript bridge](#why-a-javascript-bridge).

Compare with [`../web-ssr`](../web-ssr), where the server renders every page.

## Run it

You need Blood 0.0.25 and `wasm-ld` (LLVM's lld) for the wasm build, as in `../life-wasm`.

```sh
make run            # builds static/app.wasm and build/server, serves http://127.0.0.1:8080
make run PORT=9000  # another port
make test           # every test, no browser needed
make check          # types, ownership, lint
```

The first build downloads blood-web (pinned to one commit in each `package.blood`; the lock file
records it). State lives in memory: restarting the server gives a blank wall.

## How an SPA works here

```
browser                                          server (build/server)
───────                                          ─────────────────────
GET /stats  ───────────────────────────────────► same tiny HTML shell for /, /stats, /about
            ◄── <div data-bw-island="app" data-bw-src="/app.wasm" data-bw-state="path=/stats">
blood-dom.js loads /app.wasm and calls bw_open("path=/stats"), bw_mount
the Blood app draws the stats page ─────────────► GET /api/stats   (fetch, JSON)
the app draws <div id="net" data-bw-hook-src="/net.js">
net.js opens  ──────────────────────────────────► GET /ws          (WebSocket, upgraded)
              ──────────────────────────────────► GET /events      (SSE stream)
click "Wall": the app calls preventDefault + pushState, redraws. No request.
```

1. **The shell** (`server/shell.blood`). Every app URL gets the same HTML: one *island* named
   `app`, a stylesheet and blood-dom.js. The island's `state` carries the path that was asked
   for, which is how a deep link to `/stats` opens the stats page. Unknown paths get the same
   shell with status 404, and the app shows its own "not found" page.

2. **The app** (`client/`). blood-dom.js fetches `app.wasm` and calls its `bw_*` exports
   (`client/app.blood`). From there the app is a classic Elm-style loop:

   | file | role |
   |---|---|
   | `model.blood`  | `State`, `Route` (and `route_of` / `route_path`), `Msg` |
   | `update.blood` | `init` (once), `on(msg, event)` for DOM events, `notify(event)` for host events |
   | `view.blood`   | `draw(state, view)`: builds the page with `web.View` |
   | `app.blood`    | the exports; the same boilerplate in every blood-web island |

   After each event, blood-web redraws the view, diffs it against the previous one, and sends
   the browser only the DOM changes. When someone paints, that is one `class` attribute on one
   of the 960 cells.

3. **Routing**. Links are ordinary `<a href="/stats">` with `on_click(.Go(.Stats))`. In `on`,
   a plain left click becomes `cmds.prevent_default()` + `cmds.push_state("/stats")` and a
   redraw; ctrl/shift/middle clicks are left to the browser (new tab), like any website. The
   back button arrives as `HostEvent.PopState(path)` thanks to `cmds.subscribe(.., "popstate")`.

4. **Effects are commands**. Reducers never touch the network or the DOM directly. They queue
   commands (`fetch_get`, `push_state`, `storage_get`/`storage_set` for the nickname,
   `set_title`, `port`) and blood-dom.js runs them after the reducer returns. Replies come back
   through `notify`. That is what makes the client testable without a browser:
   `client/client_tests.blood` feeds clicks, pointer events, WebSocket lines, popstate and
   fetch replies straight into the app and checks the state, the HTML and the commands.

## WebSocket and SSE

**Both are available.** Blood's `pkg/http` has a Server-Sent Events hub (`http.SseHub`) and the
WebSocket pieces: the handshake (`http.websocket_accept_key`, a `101` response on a route with
`route_kind: .Upgrade`) and the frame codec (`http.ws_decode_frame`, `http.ws_encode_frame`).
It doesn't ship a WebSocket server loop, so `server/ws.blood` is a small one:

- `on_upgrade` (in `server/routes.blood`) runs on the HTTP reactor. It takes the raw socket
  (`detached.into_fd()`) and drops it in the `Inbox` service.
- `ws_loop` runs in its own task (`fork` in `server/main.blood`). Every 10 ms it adopts new
  sockets (sending each the whole board, `snap ...`), reads what arrived on every socket
  (non-blocking), applies the paints to the `Canvas` service, sends each accepted paint
  (`px ...`) to every socket, publishes it to SSE as a `feed` event, and closes dead sockets.
  It answers pings and the close handshake.
- File descriptors are **linear** in Blood: the compiler checks that each socket is closed
  exactly once, on every path, including shutdown.

Why both transports? They fit different jobs:

| | WebSocket `/ws` | SSE `/events` |
|---|---|---|
| direction | both ways | server to browser only |
| carries | paints (`paint ...` up, `snap` / `px` down) | `online` count, `feed` lines |
| reconnect | by hand (net.js, growing back-off) | automatic (built into `EventSource`) |
| on reconnect | server re-sends the whole board | nothing needed: counts and feed are "latest only" |

The wire protocol is plain text, one line per message, documented in `wall/protocol.blood`.
The server re-checks every field of every `paint` line (on the board, colour in the palette,
valid nickname) before it touches the wall.

## Why a JavaScript bridge

blood-web gives an island `fetch`, history, storage, timers and more, but no WebSocket or
EventSource. It does have **hooks**, its official way to plug JavaScript into a Blood view:

```blood
// client/view.blood: drawn on every route, so the connections survive page changes
v.div { v =>
    v.id("net")
    v.hook_src("net", "/net.js")
    v.aria_hidden()
}
```

blood-dom.js imports `/net.js` and calls `mounted(el, ctx)`. From then on:

- **JS to Blood**: `ctx.push("ws", line)` arrives in `notify` as
  `HostEvent.Port { id: "net", event: "ws", data: line }`.
- **Blood to JS**: `cmds.port("net", "paint 3 4 2 ada")` calls the hook's
  `onPort(el, data)`, which does `ws.send(data)`.

The same mechanism is how you would embed any other JavaScript widget, React included; see
[`../web-react`](../web-react).

## Files

```
web-spa/
├── workspace.blood        the three packages + pkg/http's grants
├── Makefile
├── wall/                  shared, pure (no caps): compiled into both the wasm and the server
│   ├── board.blood        Board (40 x 24), palette, encode/decode
│   ├── protocol.blood     paint / snap / px lines, parsing and validation
│   ├── stats.blood        Wall (the server's state) and Stats (the JSON, `@derive(std.Json)`)
│   └── wall_tests.blood
├── client/                the SPA (compiled to static/app.wasm)
│   ├── model.blood        State, Route, Msg, ids
│   ├── update.blood       init / on / notify: routing, painting, the net messages
│   ├── view.blood         draw: header, wall, feed, stats, about, 404
│   ├── app.blood          bw_* exports for blood-dom.js
│   └── client_tests.blood the whole app driven without a browser
├── server/
│   ├── main.blood         wires the services, forks the WebSocket task, serves HTTP
│   ├── routes.blood       every URL (an `http.Exchange` layer)
│   ├── shell.blood        the SPA's HTML shell
│   ├── canvas.blood       the shared wall as a `shareable service` (mutex inside)
│   ├── ws.blood           the WebSocket loop
│   └── server_tests.blood
└── static/
    ├── net.js             the hook: WebSocket + EventSource <-> Blood
    ├── style.css
    ├── blood-dom.js       blood-web's browser runtime, vendored (MIT, see blood-dom.LICENSE)
    └── app.wasm           built by `make wasm` (not committed)
```

## Limits (it's a demo)

- **In memory.** The wall and the scores vanish on restart.
- **Polling WebSocket loop.** One task polls non-blocking sockets every 10 ms. Fine for a few
  hundred people; a real server would wait on the sockets (epoll / io_uring; `../uringtcp` shows
  io_uring in Blood). A slow reader that fills its send buffer misses frames instead of
  stalling the others; it catches up on its next reconnect.
- **No auth, no rate limit.** Anyone can paint as anyone. Nicknames are only labels.
- **No server rendering.** Until the wasm loads (about 240 KB, `--opt z`), the page shows
  "Loading the wall…". That's the classic SPA trade-off; `../web-ssr` shows the other side.
- **blood-web is experimental.** It is pinned to one commit; newer ones may change the API.
