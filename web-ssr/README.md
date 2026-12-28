# web-ssr: Blood & Gavel, a live auction house

A small auction site, rendered on the server by Blood with
[blood-web](https://github.com/anomalyco/blood-web). It shows the three ways blood-web puts a
page on screen, all in one app:

| Page          | How it is made                                                                 | JavaScript in the browser          |
|---------------|--------------------------------------------------------------------------------|------------------------------------|
| `/about`      | **Plain SSR.** HTML made per request.                                          | none, not even a `<script>` tag    |
| `/`           | **SSR + islands.** Each lot card has a clock, drawn by the server and then woken up by a WebAssembly module written in Blood. | `blood-dom.js` + `countdown.wasm`  |
| `/lot/{id}`   | **SSR + Live.** The bid panel's state stays on the server; clicks go up, DOM patches come down over **Server-Sent Events**. | `blood-dom.js` + 20 lines of `live.js` |

Open a lot in two windows and bid in one: the other updates at once, and so does the
"people watching" count. Turn JavaScript off and bid anyway: the panel is a real `<form>`, so
the browser posts it and the server answers with a redirect.

```sh
make run     # build the island and the server, then serve http://127.0.0.1:8080
make test    # 15 tests: model, pages, live sessions, the clock (no browser needed)
make build   # static/countdown.wasm + build/server
make check   # blood check + blood lint
make run PORT=9000
```

Needs Blood 0.0.25 and `wasm-ld` (LLVM's lld), like `life-wasm`. The first build downloads
blood-web (pinned by commit in each `package.blood` and in `package.lock`) and Blood's
`pkg/http`.

## What's where

```
web-ssr/
├── workspace.blood        the three packages, and the grants pkg/http needs
├── countdown/             the clock island (wasm32, no imports, no capabilities)
│   ├── countdown.blood    state, view, timer, and the bw_* exports the browser calls
│   └── countdown_tests.blood
├── auction/               the app itself, pure: no I/O, so all of it is tested directly
│   ├── model.blood        lots, bids, the rules (minimum raise, deadlines, nicknames)
│   ├── pages.blood        every page, drawn with web.View and turned into a Document
│   ├── panel.blood        the live bid panel: state, messages, reducer, view
│   ├── hall.blood         viewers and their Live sessions: who gets which patch, when
│   ├── cookie.blood       the `nick` cookie
│   └── auction_tests.blood
├── server/                the only package with host access (net, files, clock)
│   ├── main.blood         wires the services together and starts pkg/http
│   ├── hall.blood         the shared state: auction.Hall behind a mutex, + the SSE hub
│   └── routes.blood       every URL (an http.Exchange layer)
└── static/
    ├── style.css
    ├── live.js            connects the bid panel to /live/{sid}
    ├── blood-dom.js       blood-web's browser runtime, vendored (MIT, see blood-dom.LICENSE)
    └── countdown.wasm     built by `make build` (not committed)
```

## How it fits together

### 1. Server-side rendering

A page is a `web.View`: you open elements with nested closures, and blood-web records a flat
list of nodes.

```blood
let v = web.View.new<web.NoMsg>()
v.h1 { v => v.text("Today's lots") }
web.Document.from_view(head("Blood & Gavel"), v).render()   // a full HTML5 document
```

`Document` looks at what the view holds and decides how much JavaScript the page needs (its
*tier*). `/about` holds only elements and text, so it ships no script. The catalog holds
islands, so `Document` adds `<script type="module" src="/blood-dom.js">` by itself.

The server builds every page on each request (`server/routes.blood` calls
`auction.page_catalog(..)` and friends). The pages are pure functions of the state, so the
tests render them and look at the HTML (`auction_tests.blood`).

### 2. Islands: the clocks

```blood
v.island_of<web.NoMsg, countdown.State, countdown.Msg>(
    web.IslandSpec { name: "countdown", src: "/countdown.wasm", trigger: .Visible, state: "125" },
    countdown.init_state,
    countdown.draw,
)
```

The server runs `countdown.draw` natively and puts the result inside
`<div data-bw-island data-bw-src="/countdown.wasm" data-bw-state="125">`. The page reads fine
before any script runs. In the browser, `blood-dom.js` waits until the clock scrolls into view
(`.Visible`), fetches the `.wasm`, and calls `bw_resume`. *Resume* means "adopt the HTML that is
already there": the module walks the same view, matches it to the existing nodes (the
`data-b` markers), and only binds what it needs. Then `countdown.start` asks the host for a
timer (`Cmds.timeout`), and each `bw_notify` with `HostEvent.Timeout` takes a second off and
redraws. Only the changed text node is patched.

The same `countdown.blood` file is compiled twice: natively into the server (for the first
frame) and to `wasm32-unknown-unknown` for the browser (`make wasm`). The module imports
nothing: no JavaScript glue, no bindings generator. It talks to `blood-dom.js` through the
`bw_*` exports and one binary format for DOM patches (BWOP).

### 3. Live: the bid panel, over Server-Sent Events

This is blood-web's server-driven mode (the same idea as Phoenix LiveView or Hotwire).

1. `GET /lot/3` creates a *viewer*: a `web.LiveSession<Panel, PanelMsg>` with this page's
   panel state (`auction.Hall.open_lot`). `init_view` renders the panel as resumable HTML and
   remembers that tree. The page carries the session id: `<div id="live" data-sid="7">`.
2. `live.js` calls `connectLive("/live/7", "/live/7/event", div)`. That opens an `EventSource`.
3. `GET /live/7` is an SSE route (`add_stream`). The handler attaches the viewer to the
   connection and returns `Outcome.Sse`. The first frame is the *resume* batch: it adopts the
   HTML on screen and binds the form's `submit` and the buttons' `click`.
4. A submit in the browser becomes `POST /live/7/event` with `{"slot":3,"kind":3,"value":"nick=ada&amount=210"}`.
   The server looks up which message it bound to slot 3 (`rec.binding_at`), runs the reducer
   `auction.on_panel`, places the bid, then redraws the panel **for every viewer of that lot**.
   Each session diffs the new view against what its browser shows and sends only the
   difference, as an SSE frame:

   ```
   event: bw-op
   id: 3
   data: QldPUAEABgBFAAAAYgAAAAMG...   (base64 of a binary BWOP patch)
   ```

5. When the tab closes, the SSE connection closes, `Exchange.on_close` fires, and the viewer is
   removed. The others see the watcher count drop.

All the "who gets what" logic is in the pure `auction/hall.blood`, which returns frames as data
(`Push`). `server/hall.blood` only adds a mutex and hands the frames to `http.SseHub`, while
still holding the lock so one viewer's frames always leave in order.

A no-JS bid (`POST /lot/3/bid`) goes through the same `Hall`, so Live viewers see it too.
A ticker (`http.Ticker`, every 500 ms) closes lots when their time is up and pushes "🔨 sold"
to everyone watching.

### Why is the form keyed?

After an accepted bid the amount field should be empty again. Instead of controlling the
input's value from the server on every keystroke, the form has `v.key("form-${p.form_gen}")`.
An accepted bid bumps `form_gen`, so the patch replaces the form with a fresh one, nickname
prefilled.

## WebSocket?

This project uses SSE because that is what blood-web's Live mode speaks: patches go down a
one-way stream and events go up as plain POSTs. Blood's `pkg/http` does WebSocket too
(`Outcome.Upgrade` + `http.ws_decode_frame` / `ws_encode_frame`); see `../web-spa`, which
paints a shared canvas over a WebSocket.

## Limits (it's a demo)

- State is in memory. Restart the server and the auction starts over.
- One server process, no auth: anybody can bid under any nickname.
- Static files are read from disk on each request; run the server from `web-ssr/`.
- blood-web is experimental and pinned to one commit; its API may change.
