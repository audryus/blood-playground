// A blood-web *hook* that renders a React chart inside the Blood island.
//
// The island's view draws <div id="chart" data-bw-hook="chart" data-bw-hook-src="/chart.js">.
// When blood-dom mounts that element it imports this module and calls its default export:
//
//   mounted(el, ctx)       create a React root in `el`, then ctx.push("ready"): "send me data"
//   onPort(el, data, ctx)  Blood's `cmds.port("chart", "<focus>\n<summary json>")` lands here
//   destroyed(el)          the island removed the element (or closed): unmount React
//
// ctx.push(event, data) goes back to Blood as a HOST_PORT event, which the island's `notify`
// decodes as `Port { id: "chart", event, data }`. Clicking a bar sends "pick" with the name,
// and Blood filters its expense list to that person.
//
// React here is the *same* React as the shell's (one import map entry), but a separate root:
// the shell and the chart never pass props to each other, only messages through Blood.

import { createElement } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";

const html = htm.bind(createElement);
const roots = new WeakMap(); // el → React root

const money = (cents) =>
  (Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// One row per person: a bar to the right of the middle line for money owed to them (they paid
// more than their share), to the left for money they owe.
function Balances({ people, focus, pick }) {
  const W = 360, ROW = 30, MID = W / 2, PAD = 6;
  const max = Math.max(1, ...people.map((p) => Math.abs(p.balance)));
  const h = people.length * ROW;
  return html`
    <figure class="balances">
      <svg viewBox=${`0 0 ${W} ${h}`} width="100%" role="img" aria-label="Balance per person">
        <line x1=${MID} x2=${MID} y1="0" y2=${h} class="axis" />
        ${people.map((p, i) => {
          const len = (Math.abs(p.balance) / max) * (MID - 70);
          const y = i * ROW + PAD;
          const pos = p.balance >= 0;
          const x = pos ? MID : MID - len;
          const cls = ["bar", pos ? "bar--pos" : "bar--neg", focus === p.name ? "bar--focus" : "",
            focus && focus !== p.name ? "bar--dim" : ""].join(" ");
          return html`
            <g key=${p.name} class="row" onClick=${() => pick(p.name)} tabIndex="0"
               onKeyDown=${(e) => (e.key === "Enter" || e.key === " ") && pick(p.name)}>
              <title>${p.name}: ${pos ? "gets back" : "owes"} ${money(p.balance)} (paid ${money(p.paid)}, share ${money(p.share)})</title>
              <rect x="0" y=${i * ROW} width=${W} height=${ROW} class="row__hit" />
              <rect x=${x} y=${y} width=${Math.max(len, 1)} height=${ROW - 2 * PAD} rx="3" class=${cls} />
              <text x=${pos ? MID - 6 : MID + 6} y=${y + 13} text-anchor=${pos ? "end" : "start"} class="name">${p.name}</text>
              <text x=${pos ? x + len + 4 : x - 4} y=${y + 13} text-anchor=${pos ? "start" : "end"} class="value">
                ${p.balance === 0 ? "even" : (pos ? "+" : "−") + money(p.balance)}
              </text>
            </g>`;
        })}
      </svg>
    </figure>`;
}

export default {
  mounted(el, ctx) {
    roots.set(el, createRoot(el));
    ctx.push("ready");
  },

  onPort(el, data, ctx) {
    const root = roots.get(el);
    if (!root) return;
    const nl = data.indexOf("\n");
    const focus = data.slice(0, nl);
    let summary;
    try { summary = JSON.parse(data.slice(nl + 1)); } catch (err) { console.error("chart: bad data", err); return; }
    root.render(html`<${Balances} people=${summary.people} focus=${focus} pick=${(name) => ctx.push("pick", name)} />`);
  },

  destroyed(el) {
    roots.get(el)?.unmount();
    roots.delete(el);
  },
};
