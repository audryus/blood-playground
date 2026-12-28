// live.js: switches the lot page's bid panel to Live mode.
//
// The server rendered the panel inside <div id="live" data-sid="N">. Here we hand that div to
// blood-dom.js's `connectLive`, which:
//   1. opens an EventSource on /live/N and applies every `bw-op` frame (binary DOM patches,
//      base64 in the SSE data) to the div. The first frame *resumes* the server HTML: it adopts
//      the existing nodes and binds the click/submit handlers, so nothing is re-rendered;
//   2. on a bound event (a click, a form submit) POSTs {slot, kind, value} to /live/N/event.
//      The server runs the reducer and answers with patches on the stream.
// That is the whole client: no app logic runs in the browser.
//
// Without JavaScript this file never runs, and the panel stays an ordinary HTML form.
import { connectLive } from "/blood-dom.js";

const root = document.getElementById("live");
if (root && root.dataset.sid) {
  const sid = root.dataset.sid;
  // CSS shows the quick-bid buttons only in Live mode (they need a round trip to work).
  root.classList.add("is-live");
  const live = connectLive(`/live/${sid}`, `/live/${sid}/event`, root);
  // Close the stream when the page goes away, so the server drops the viewer right away
  // (it would notice anyway when the connection closes).
  window.addEventListener("pagehide", () => live.close());
}
