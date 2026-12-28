# Trip splitter: React and Blood on one page

A small app for splitting trip costs among friends. Add the people, add what each one paid and
who shared it, and you get the balances and the fewest payments to settle up.

The point of this example is to show that **[blood-web](https://github.com/anomalyco/blood-web)
works next to another frontend framework**, in both directions:

1. **Blood inside React.** React draws the page and mounts a Blood island (compiled to
   WebAssembly) into one of its `<div>`s, like any other widget.
2. **React inside Blood.** The island draws a *hook* element, and a React component renders the
   balance chart inside it.

The two talk only through messages. Neither one touches the other's DOM.

```
┌───────────────────────── React (frontend/src/App.jsx) ────────────────────────┐
│  "Who's on the trip"   (React state)        "Settle up"   (from Blood's JSON)  │
│                                                                              │
│   ┌──────────────── Blood island (ledger.wasm), in <div id="ledger"> ───────┐ │
│   │  Add-expense form, expense list, all the money maths                   │ │
│   │                                                                        │ │
│   │   ┌──── React again (frontend/src/Chart.jsx), in <div id="chart"> ───┐ │ │
│   │   │  SVG balance chart; click a bar to filter the list               │ │ │
│   │   └──────────────────────────────────────────────────────────────────┘ │ │
│   └────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Run it

You need Blood 0.0.25 and `wasm-ld` (LLVM's lld) for the island, and Node with npm for the React
frontend. The first build runs `npm ci`, which installs what `frontend/package-lock.json` lists
into `frontend/node_modules/` (about 50 MB, git-ignored). After that, nothing needs internet.

```sh
make run            # builds everything, serves http://127.0.0.1:8080 with the Blood server
make run PORT=9000  # another port
make dev            # builds the island, then Vite's dev server on http://localhost:5173
make test           # 17 Blood tests: the maths, the whole island, the server (no browser)
make check          # blood check + blood lint
```

`make dev` is for working on the React side. Vite serves everything itself, including
`ledger.wasm` from `frontend/public/`, and reloads the page as you save. The Blood server isn't
used in dev, because it only serves files. After a change in `ledger/` or `split/`, run `make wasm`
and reload.

Things to try:

- Add a person on the left (React). They appear at once in the island's "Paid by" list and in
  the "Split among" ticks (Blood).
- Add an expense (Blood). The chart (React inside Blood) and "Settle up" (React) both update.
- Click a bar in the chart. The expense list shows only that person's expenses. "Show all" clears it.
- Try to remove someone who paid or shares an expense: the ✕ is disabled until their expenses are gone.
- Type `abc` as the amount: the island shows the error.

## How the pieces talk

All the arrows are plain strings. There's no shared state and no shared objects.

| From → to | How | Data |
|---|---|---|
| React shell → island | `app.notify(15, 0, "people\nAna\nBo")`: host event kind 15, `HOST_CUSTOM` | the people list, one name per line |
| Island → React shell | `cmds.port("ledger", json)`. blood-dom finds `#ledger` and fires a `bw-port` DOM event on it | the summary as JSON |
| Island → chart | `cmds.port("chart", focus + "\n" + json)`. blood-dom calls the hook's `onPort` | the focused name, then the same JSON |
| Chart → island | `ctx.push("ready")` / `ctx.push("pick", "Ana")` | host event `HOST_PORT`, decoded as `Port { id: "chart", event, data }` |

The summary JSON comes straight from Blood's `@derive(std.Json)` on `split.Summary`:

```json
{"total":16830,
 "people":[{"name":"Ana","paid":5430,"share":6010,"balance":-580,"involved":true}, ...],
 "transfers":[{"from":"Cy","to":"Bo","cents":3610},{"from":"Ana","to":"Bo","cents":580}]}
```

Money is always whole **cents** in a `u64` (balances are `i64`). There are no floats anywhere in
the maths.

### Why the island owns the maths

The island has the expenses, so it computes the summary (`split.summary`) and *publishes* it after
every change (`ledger.publish`). React only displays it. If you moved the people list into Blood
too, React would be a pure view. I kept the people in React to show data flowing *into* the
island as well as out of it.

## Who owns which DOM

That's the one rule for mixing frameworks: **every element has exactly one owner.**

- React renders `<div id="ledger">` with **no children**, and never re-renders anything inside it.
  `mountWasm` gives that element to Blood, which draws into it and patches its own nodes.
- Blood draws `<div id="chart" data-bw-hook="chart" data-b-ignore>` with no children.
  `v.ignore_children()` writes `data-b-ignore`, which tells blood-dom to diff the element's own
  attributes but never its children, so React's `createRoot(el)` owns everything inside.
- When Blood removes the hook element (or the island closes), blood-dom calls the hook's
  `destroyed`, which unmounts the React root. When React unmounts `<Ledger>`, the effect cleanup
  calls `app.close()`, which closes the island and with it the chart's hook.

## The build

`frontend/` is an ordinary [Vite](https://vite.dev) + React project, the kind
`npm create vite@latest` makes. The Blood parts plug into it in two places:

1. **The island is a file in `public/`.** `make wasm` compiles `ledger/` to
   `frontend/public/ledger.wasm`. Vite serves `public/` as it is in dev and copies it into `dist/`
   on build, so `mountWasm("/ledger.wasm", ...)` works in both.
2. **blood-dom is a module in the bundle.** `frontend/src/vendor/blood-dom.js` is blood-web's
   browser runtime, copied from the pinned commit (MIT, see `blood-dom.LICENSE`). `Ledger.jsx`
   imports `mountWasm` from it like any other module.

`npm run build` (or `make frontend`) then writes:

```
frontend/dist/
├── index.html                  the page, pointing at the hashed files below
├── assets/index-<hash>.js      React, the shell, the chart and blood-dom, minified (~256 KB, 81 KB gzipped)
├── assets/index-<hash>.css     style.css
└── ledger.wasm                 the Blood island (~220 KB)
```

The Blood server serves only these files (see [server](#server)).

### The chart is a registered hook

blood-dom can load a hook in two ways. With `data-bw-hook-src="/chart.js"` it `import()`s a module
from that URL. Or the page registers the hook object in `window.__bw_hooks` under its name, and
blood-dom uses it directly. A bundle has no separate `chart.js` to point at, so `main.jsx` does:

```js
window.__bw_hooks = { ...(window.__bw_hooks ?? {}), chart: chartHook };
```

and the Blood view only names it: `v.hook("chart")`. A bonus: the chart uses the bundle's copy of
React, so there's exactly one React on the page.

A registered hook is mounted *while* blood-dom applies the island's first patch, so `Chart.jsx`
asks for its data a moment later (`queueMicrotask(() => ctx.push("ready"))`).

Vite prints one warning in dev, "dynamic import cannot be analyzed", pointing at `import(src)`
in `blood-dom.js`. That's the URL loader from the first way, which this app doesn't use. The
vendored file is left as it is, so it stays identical to blood-web's.

### Without a bundler

The first version of this example had no build step: an import map pointed `react` at the esm.sh
CDN, and [`htm`](https://github.com/developit/htm) template strings stood in for JSX. That works
and is handy for a quick demo, but it needs internet and isn't how React projects usually look.
It's in this repo's git history (commit `7e0ccd9`).

## The code

```
web-react/
├── workspace.blood        members: split, ledger, server; capability grants for pkg/http
├── package.lock           pinned Blood dependencies (blood-web at one commit, pkg/http, ...)
├── Makefile               run / dev / build / test / check / clean
├── split/                 pure maths, no web, no capabilities
│   ├── money.blood        parse_money("1,234.5") → 123450 cents; format_money / format_signed
│   ├── trip.blood         Expense, shares(), summary(), settle()
│   └── split_tests.blood
├── ledger/                the Blood island (compiled to wasm32)
│   ├── ledger.blood       State, Msg, init / on / notify, publish to React
│   ├── view.blood         draw: the form, the chart hook, the expense list
│   ├── app.blood          the bw_* exports blood-dom calls (boilerplate)
│   └── ledger_tests.blood the island driven headlessly with web.IslandHost
├── server/
│   └── server.blood       serves frontend/dist/ on pkg/http
└── frontend/              a Vite + React project
    ├── package.json       react, react-dom; vite and @vitejs/plugin-react for the build
    ├── package-lock.json  exact versions, used by `npm ci`
    ├── vite.config.js
    ├── index.html         Vite's entry page
    ├── public/            ledger.wasm lands here (`make wasm`, git-ignored)
    └── src/
        ├── main.jsx       registers the chart hook, renders <App>
        ├── App.jsx        the shell: people, "Settle up", the layout
        ├── Ledger.jsx     the Blood island as a React component
        ├── Chart.jsx      the balance chart, as a blood-web hook object
        ├── money.js       cents → "1,234.56"
        ├── style.css
        └── vendor/        blood-dom.js + its LICENSE, copied from blood-web
```

### split: the maths

- **`shares(cents, n)`** splits an amount into `n` whole-cent shares that add up exactly. The
  leftover cents go to the first people: 10.00 among 3 is 3.34, 3.33, 3.33.
- **`summary(people, expenses)`** adds up, for each person, what they **paid**, their **share**,
  and the **balance** (paid − share; positive means they get money back). A payer who isn't in
  `people` (for example someone removed after paying) is added at the end, so no money is lost.
- **`settle(people)`** is greedy. Each step, the person who owes the most pays the person who is
  owed the most, as much as one of them needs. This gives at most n − 1 payments. It's not always
  the fewest possible (that problem is NP-hard), but it's short and easy to follow.
- **`parse_money`** accepts `12`, `12.5`, `12.50`, `1,234.56`, and rejects zero, a sign, more than
  two decimals, other characters, and overflow.

### ledger: the island

A blood-web island is three functions over a `State`:

- **`init`** runs once at mount. Here it publishes the first summary.
- **`on(state, msg, event, cmds)`** handles events from the island's own DOM: `.Add` on the form's
  submit, `.Remove(id)` and `.ShowAll` on clicks. It returns `true` when the state changed and the
  view must be redrawn.
- **`notify(state, host_event, cmds)`** handles everything from outside: `Broadcast` (the people
  list from React) and `Port` (the chart's `ready` and `pick`).

The form is **uncontrolled**: the inputs have no `value` bound to state. On submit, blood-web sends
the whole form URL-encoded, and `try_add` reads it with `web.form_parse`. The repeated `among`
checkboxes are read with `.items`. After a good add, `form_gen` goes up. The form's key includes
it, so the browser gets a brand-new, empty form.

`State.open("people=Ana,Bo,Cy&demo=1")` reads the state string React passes to `mountWasm`. With
`demo=1`, three example expenses are filled in.

### server

Three routes on `pkg/http`, all reading from `frontend/dist/`:

| Route | File | Cache |
|---|---|---|
| `GET /` | `index.html` | `no-cache` |
| `GET /ledger.wasm` | `ledger.wasm` | `no-cache` |
| `GET /assets/{file}` | `assets/<file>` | a year, `immutable`: Vite puts a content hash in every name |

`{file}` is checked by `safe_asset_name` before it touches the disk: letters, digits, `-`, `_` and
dots only, no leading dot, no `..`. So `/assets/../../server/server.blood` and `/assets/.env` are
404s. Anything else is a 404 too.

## Tests

`make test` runs 17 tests, none needing a browser:

- **split (7):** money parsing and formatting, the cent-exact shares, name rules, a full summary with its
  transfers, someone in an expense but not in the list, a trip where nobody spent anything.
- **ledger (9):** the island runs headlessly with `web.IslandHost`. The tests deliver real form
  payloads and host events and look at the state, the rendered HTML, and the commands sent (for
  example, that adding an expense sends exactly two `port` commands, to React and to the chart).
- **server (1):** which asset names are accepted, including path-traversal attempts.

What the tests can't see is the JavaScript. I checked that by hand in Chrome, on both the Blood
server and `make dev`: adding people, adding and removing expenses, a bad amount, picking a bar,
"Show all", and a hot reload that keeps the island running.

## Limits

- **blood-web is experimental.** It's pinned to one commit in `ledger/package.blood` and
  `server/package.blood`, and its API may change.
- **Everything lives in the tab.** Reloading starts over. Saving the trip would be a `storage_set`
  command from the island (see web-spa, which saves the nickname that way) or a POST to the server.
- **The first build needs npm** to download React and Vite. After that it works offline.
- The chart is a plain SVG, deliberately. A charting library would work the same way inside the hook.
