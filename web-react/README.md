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
┌──────────────────────────── React (static/app.js) ───────────────────────────┐
│  "Who's on the trip"   (React state)        "Settle up"   (from Blood's JSON)  │
│                                                                              │
│   ┌──────────────── Blood island (ledger.wasm), in <div id="ledger"> ───────┐ │
│   │  Add-expense form, expense list, all the money maths                   │ │
│   │                                                                        │ │
│   │   ┌──────── React again (static/chart.js), in <div id="chart"> ──────┐ │ │
│   │   │  SVG balance chart; click a bar to filter the list               │ │ │
│   │   └──────────────────────────────────────────────────────────────────┘ │ │
│   └────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Run it

You need Blood 0.0.25 and `wasm-ld` (LLVM's lld) for the wasm build. The browser needs internet
access, because React comes from the esm.sh CDN (see [No build step](#no-build-step)).

```sh
make run            # builds static/ledger.wasm and build/server, serves http://127.0.0.1:8080
make run PORT=9000  # another port
make test           # 17 tests: the maths, the whole island, the page (no browser)
make check          # blood check + blood lint
```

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
- Blood draws `<div id="chart" data-bw-hook="chart" data-bw-hook-src="/chart.js">` with no
  children. blood-dom patches only nodes it created, so React's `createRoot(el)` can own
  everything inside.
- When Blood removes the hook element (or the island closes), blood-dom calls the hook's
  `destroyed`, which unmounts the React root. When React unmounts `<Ledger>`, the effect cleanup
  calls `app.close()`, which closes the island and with it the chart's hook.

## No build step

There's no npm, no bundler and no JSX compiler. The server writes an **import map** into the page:

```html
<script type="importmap">{"imports":{
  "react": "https://esm.sh/react@19.1.0",
  "react-dom/client": "https://esm.sh/react-dom@19.1.0/client?external=react",
  "htm": "https://esm.sh/htm@3.1.1"}}</script>
<script type="module" src="/app.js"></script>
```

- `import { useState } from "react"` in `app.js` and `chart.js` then works in the browser.
- `?external=react` makes react-dom use *our* `react` entry, so the shell and the chart share one
  copy of React. Two copies would break hooks.
- [`htm`](https://github.com/developit/htm) gives JSX-like tagged templates in plain JS:
  `` html`<${People} people=${people} />` ``.

The import map is written with blood-web's `Head.import_map`, so the page itself is built in Blood
(`server/server.blood`, `page()`).

To work offline or in production, you'd bundle React with your usual tool and serve it from
`static/`. Only `page()` would change.

## The code

```
web-react/
├── workspace.blood        members: split, ledger, server; capability grants for pkg/http
├── package.lock           pinned dependencies (blood-web at one commit, pkg/http, ...)
├── Makefile               run / build / test / check / clean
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
│   └── server.blood       the page (import map) and the static files, on pkg/http
└── static/
    ├── app.js             the React shell
    ├── chart.js           the React chart, as a blood-web hook module
    ├── style.css
    ├── blood-dom.js       blood-web's browser runtime (copied, MIT, see blood-dom.LICENSE)
    └── ledger.wasm        built by `make build` (git-ignored)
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

A few lines of routing on `pkg/http`. `/` is the page, and five fixed paths are the static
files. Anything else is a 404. The fixed list means a request can't reach outside `static/`.

## Tests

`make test` runs 17 tests, none needing a browser:

- **split (7):** money parsing and formatting, the cent-exact shares, name rules, a full summary with its
  transfers, someone in an expense but not in the list, a trip where nobody spent anything.
- **ledger (9):** the island runs headlessly with `web.IslandHost`. The tests deliver real form
  payloads and host events and look at the state, the rendered HTML, and the commands sent (for
  example, that adding an expense sends exactly two `port` commands, to React and to the chart).
- **server (1):** the page has the import map and the app script.

What the tests can't see is the JavaScript. I checked that by hand in Chrome: adding people,
adding and removing expenses, a bad amount, picking a bar, and "Show all".

## Limits

- **blood-web is experimental.** It's pinned to one commit in `ledger/package.blood` and
  `server/package.blood`, and its API may change.
- **Everything lives in the tab.** Reloading starts over. Saving the trip would be a `storage_set`
  command from the island (see web-spa, which saves the nickname that way) or a POST to the server.
- **React comes from esm.sh**, so it needs internet. See [No build step](#no-build-step).
- The chart is a plain SVG, deliberately. A charting library would work the same way inside the hook.
