// The React shell of the trip splitter.
//
// React owns the page: the header, the people list and the "settle up" panel. In the middle it
// renders an empty <div id="ledger"> and hands that element to a Blood island (ledger.wasm), which
// owns the expense form and list and does all the money maths. Inside the island, Blood draws a
// <div id="chart"> hook, and static/chart.js mounts a second React root there.
//
//   React ──notify(HOST_CUSTOM, "people\n…")──► Blood island ──cmds.port("ledger", json)──► React
//                                                   │  cmds.port("chart", focus + json)
//                                                   ▼
//                                              React chart ──ctx.push("pick", name)──► Blood
//
// No build step: `react`, `react-dom/client` and `htm` come from the import map the server writes
// into the page (esm.sh). `htm` turns tagged template strings into React elements, so html`<p>…</p>`
// plays the role of JSX.

import { createElement, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { mountWasm } from "/blood-dom.js";

const html = htm.bind(createElement);

// blood-dom's host-event kind for custom messages: the island's `notify` decodes it as
// `HostEvent.Broadcast { topic, data }` from the payload "topic\ndata".
const HOST_CUSTOM = 15;

const START_PEOPLE = ["Ana", "Bo", "Cy"];

// The same rule as `split.valid_name` in Blood: 1–20 characters, no comma or newline.
// The island checks again; this is only for a friendly message.
const validName = (n) => n.length >= 1 && n.length <= 20 && !/[,\n]/.test(n);

// Cents → "1,234.56". The island formats its own numbers; this is for the React panels.
const money = (cents) =>
  (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ── The island, wrapped as a React component ─────────────────────────────────────────────────
//
// React renders the <div> once and never gives it children, so it never touches what Blood draws
// inside. The island is mounted in an effect and closed when the component unmounts.
function Ledger({ people, onSummary }) {
  const ref = useRef(null);
  const app = useRef(null);
  // The list the island knows about. It starts with the names in the state string below.
  const sent = useRef(people.join("\n"));
  const latest = useRef(people);
  latest.current = people;

  useEffect(() => {
    const el = ref.current;
    // `cmds.port("ledger", json)` in Blood looks the element up by id and fires a `bw-port`
    // event on it. Listen before mounting: `init` publishes the first summary straight away.
    const onPort = (e) => {
      try { onSummary(JSON.parse(e.detail)); } catch (err) { console.error("bad summary", err); }
    };
    el.addEventListener("bw-port", onPort);

    const abort = new AbortController();
    const state = "people=" + encodeURIComponent(START_PEOPLE.join(",")) + "&demo=1";
    mountWasm("/ledger.wasm", el, { state, signal: abort.signal }).then((a) => {
      if (!a) return; // unmounted while the wasm was loading
      app.current = a;
      // People may have changed while the wasm was loading: catch up.
      const now = latest.current.join("\n");
      if (now !== sent.current) { sent.current = now; a.notify(HOST_CUSTOM, 0, "people\n" + now); }
    }, (err) => console.error("ledger.wasm failed to load", err));

    return () => {
      abort.abort();
      el.removeEventListener("bw-port", onPort);
      app.current?.close();
      app.current = null;
    };
  }, []);

  // Tell the island whenever the people list changes.
  useEffect(() => {
    const now = people.join("\n");
    if (!app.current || now === sent.current) return;
    sent.current = now;
    app.current.notify(HOST_CUSTOM, 0, "people\n" + now);
  }, [people]);

  return html`<div id="ledger" ref=${ref} class="ledger-host"></div>`;
}

// ── People: a plain React form ───────────────────────────────────────────────────────────────
function People({ people, summary, setPeople }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  // Somebody who paid or shares an expense can't leave: their money would vanish.
  const involved = new Set((summary?.people ?? []).filter((p) => p.involved).map((p) => p.name));

  const add = (e) => {
    e.preventDefault();
    const name = draft.trim();
    if (!validName(name)) return setError("A name is 1 to 20 characters, without commas.");
    if (people.includes(name)) return setError(`${name} is already on the trip.`);
    setPeople([...people, name]);
    setDraft("");
    setError("");
  };

  return html`
    <section class="card people">
      <h2>Who's on the trip</h2>
      <ul class="chips">
        ${people.map((name) => html`
          <li key=${name} class="chip">
            <span>${name}</span>
            <button type="button" class="chip__x" aria-label=${"Remove " + name}
              disabled=${involved.has(name) || people.length <= 1}
              title=${involved.has(name) ? name + " has expenses, remove those first" : "Remove " + name}
              onClick=${() => setPeople(people.filter((p) => p !== name))}>✕</button>
          </li>`)}
      </ul>
      <form class="people__add" onSubmit=${add}>
        <input value=${draft} placeholder="Add a person" aria-label="New person's name"
          onInput=${(e) => setDraft(e.target.value)} />
        <button type="submit">Add</button>
      </form>
      ${error && html`<p class="error" role="alert">${error}</p>`}
    </section>`;
}

// ── Settle up: reads the summary Blood computed ──────────────────────────────────────────────
function Settle({ summary }) {
  if (!summary) return html`<section class="card settle"><h2>Settle up</h2><p class="muted">Loading…</p></section>`;
  const { total, people, transfers } = summary;
  const n = people.filter((p) => p.involved).length;
  return html`
    <section class="card settle">
      <h2>Settle up</h2>
      <p class="total"><span class="muted">Trip total</span> <strong>${money(total)}</strong></p>
      ${n > 0 && html`<p class="muted">${money(Math.round(total / n))} each on average, among ${n} ${n === 1 ? "person" : "people"}.</p>`}
      ${transfers.length === 0
        ? html`<p class="even">Everyone is even. 🎉</p>`
        : html`<ol class="transfers">
            ${transfers.map((t, i) => html`
              <li key=${i}><b>${t.from}</b> pays <b>${t.to}</b> <span class="amount">${money(t.cents)}</span></li>`)}
          </ol>`}
    </section>`;
}

function App() {
  const [people, setPeople] = useState(START_PEOPLE);
  const [summary, setSummary] = useState(null);
  return html`
    <header class="top">
      <h1>🧾 Trip splitter</h1>
      <p class="muted">React draws this page. The expenses, the maths and the form are a Blood island (wasm). The chart is React again, mounted from inside the island.</p>
    </header>
    <main class="grid">
      <aside class="side">
        <${People} people=${people} summary=${summary} setPeople=${setPeople} />
        <${Settle} summary=${summary} />
      </aside>
      <section class="card main">
        <${Ledger} people=${people} onSummary=${setSummary} />
      </section>
    </main>
    <footer class="muted">Blood and React · everything lives in this tab only</footer>`;
}

createRoot(document.getElementById("root")).render(html`<${App} />`);
