// The React shell of the trip splitter.
//
// React owns the page: the header, the people list and the "Settle up" panel. In the middle it
// renders <Ledger>, an empty <div id="ledger"> handed to a Blood island (ledger.wasm). The island
// owns the expense form and list and does all the money maths. Inside the island, Blood draws a
// <div id="chart"> hook, and Chart.jsx mounts a second React root there.
//
//   React ──notify(HOST_CUSTOM, "people\n…")──► Blood island ──cmds.port("ledger", json)──► React
//                                                   │  cmds.port("chart", focus + json)
//                                                   ▼
//                                              React chart ──ctx.push("pick", name)──► Blood
import { useState } from "react";
import Ledger from "./Ledger.jsx";
import { money } from "./money.js";

const START_PEOPLE = ["Ana", "Bo", "Cy"];

// The same rule as `split.valid_name` in Blood: 1–20 characters, no comma or newline.
// The island checks again; this is only for a friendly message.
const validName = (n) => n.length >= 1 && n.length <= 20 && !/[,\n]/.test(n);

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

  return (
    <section className="card people">
      <h2>Who's on the trip</h2>
      <ul className="chips">
        {people.map((name) => (
          <li key={name} className="chip">
            <span>{name}</span>
            <button
              type="button"
              className="chip__x"
              aria-label={"Remove " + name}
              disabled={involved.has(name) || people.length <= 1}
              title={involved.has(name) ? name + " has expenses, remove those first" : "Remove " + name}
              onClick={() => setPeople(people.filter((p) => p !== name))}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form className="people__add" onSubmit={add}>
        <input
          value={draft}
          placeholder="Add a person"
          aria-label="New person's name"
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

// ── Settle up: reads the summary Blood computed ──────────────────────────────────────────────
function Settle({ summary }) {
  if (!summary) {
    return (
      <section className="card settle">
        <h2>Settle up</h2>
        <p className="muted">Loading…</p>
      </section>
    );
  }
  const { total, people, transfers } = summary;
  const n = people.filter((p) => p.involved).length;
  return (
    <section className="card settle">
      <h2>Settle up</h2>
      <p className="total">
        <span className="muted">Trip total</span> <strong>{money(total)}</strong>
      </p>
      {n > 0 && (
        <p className="muted">
          {money(Math.round(total / n))} each on average, among {n} {n === 1 ? "person" : "people"}.
        </p>
      )}
      {transfers.length === 0 ? (
        <p className="even">Everyone is even. 🎉</p>
      ) : (
        <ol className="transfers">
          {transfers.map((t, i) => (
            <li key={i}>
              <b>{t.from}</b> pays <b>{t.to}</b> <span className="amount">{money(t.cents)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function App() {
  const [people, setPeople] = useState(START_PEOPLE);
  const [summary, setSummary] = useState(null);
  return (
    <>
      <header className="top">
        <h1>🧾 Trip splitter</h1>
        <p className="muted">
          React draws this page. The expenses, the maths and the form are a Blood island (wasm).
          The chart is React again, mounted from inside the island.
        </p>
      </header>
      <main className="grid">
        <aside className="side">
          <People people={people} summary={summary} setPeople={setPeople} />
          <Settle summary={summary} />
        </aside>
        <section className="card main">
          <Ledger initialPeople={START_PEOPLE} people={people} onSummary={setSummary} />
        </section>
      </main>
      <footer className="muted">Blood and React · everything lives in this tab only</footer>
    </>
  );
}
