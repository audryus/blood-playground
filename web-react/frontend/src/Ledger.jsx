// The Blood island, wrapped as a React component.
//
// React renders an empty <div id="ledger"> and never gives it children, so it never touches what
// Blood draws inside. The island (ledger.wasm, built from ../../ledger) is mounted in an effect
// and closed when the component unmounts.
//
//   React ──app.notify(HOST_CUSTOM, "people\n…")──► island ──cmds.port("ledger", json)──► React
import { useEffect, useRef } from "react";
import { mountWasm } from "./vendor/blood-dom.js";

// blood-dom's host-event kind for custom messages. The island's `notify` decodes it as
// `HostEvent.Broadcast { topic, data }` from the payload "topic\ndata".
const HOST_CUSTOM = 15;

export default function Ledger({ initialPeople, people, onSummary }) {
  const ref = useRef(null);
  const app = useRef(null);
  // The list the island knows about. It starts with the names in the state string.
  const sent = useRef(initialPeople.join("\n"));
  const latest = useRef(people);
  latest.current = people;
  // Keep the newest callback without re-running the mount effect.
  const summaryCb = useRef(onSummary);
  summaryCb.current = onSummary;

  useEffect(() => {
    const el = ref.current;
    // `cmds.port("ledger", json)` in Blood looks the element up by id and fires a `bw-port`
    // event on it. Listen before mounting: `init` publishes the first summary straight away.
    const onPort = (e) => {
      try { summaryCb.current(JSON.parse(e.detail)); } catch (err) { console.error("bad summary", err); }
    };
    el.addEventListener("bw-port", onPort);

    const abort = new AbortController();
    const state = "people=" + encodeURIComponent(initialPeople.join(",")) + "&demo=1";
    // An absolute URL: served by Vite from public/ in dev, and by the Blood server from dist/.
    mountWasm("/ledger.wasm", el, { state, signal: abort.signal }).then((a) => {
      if (!a) return; // unmounted while the wasm was loading
      app.current = a;
      // People may have changed while the wasm was loading: catch up.
      const now = latest.current.join("\n");
      if (now !== sent.current) { sent.current = now; a.notify(HOST_CUSTOM, 0, "people\n" + now); }
    }, (err) => console.error("ledger.wasm failed to load (did you run `make wasm`?)", err));

    return () => {
      abort.abort();
      el.removeEventListener("bw-port", onPort);
      app.current?.close();
      app.current = null;
    };
    // Mount once. `initialPeople` only seeds the island; later changes go through notify.
  }, []);

  // Tell the island whenever the people list changes.
  useEffect(() => {
    const now = people.join("\n");
    if (!app.current || now === sent.current) return;
    sent.current = now;
    app.current.notify(HOST_CUSTOM, 0, "people\n" + now);
  }, [people]);

  return <div id="ledger" ref={ref} className="ledger-host" />;
}
