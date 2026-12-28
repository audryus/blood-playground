// net.js: the network bridge for the Blood app. The only hand-written JavaScript here.
//
// blood-web can fetch, but it has no WebSocket or EventSource client of its own. What it does
// have are *hooks*: the app draws an element with `data-bw-hook="net"` and
// `data-bw-hook-src="/net.js"`, and blood-dom.js imports this module and calls:
//
//   mounted(el, ctx)    when the element appears (once: it is drawn on every route)
//   onPort(el, data)    when Blood runs `cmds.port("net", data)`: here, "send this line"
//   destroyed(el)       when the element goes away (it doesn't, unless the app is closed)
//
// and `ctx.push(event, data)` sends a message into the Blood app, which receives it in `notify`
// as `HostEvent.Port { id: "net", event, data }` (see client/update.blood, `from_net`).
//
// Events pushed to Blood:
//   status  "connecting" | "open" | "closed"   the WebSocket's state
//   ws      a line from the WebSocket ("snap ..." or "px ...")
//   online  a number, from SSE
//   feed    a "px ..." line, from SSE

const conns = new WeakMap(); // el -> { ws, es, retry, stopped }

function wsUrl() {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${location.host}/ws`;
}

function openSocket(el, ctx, c) {
  if (c.stopped) return;
  ctx.push("status", "connecting");
  const ws = new WebSocket(wsUrl());
  c.ws = ws;
  ws.onopen = () => {
    c.backoff = 500;
    ctx.push("status", "open");
  };
  ws.onmessage = (e) => ctx.push("ws", String(e.data));
  ws.onclose = () => {
    if (c.ws !== ws) return;
    c.ws = null;
    if (c.stopped) return;
    ctx.push("status", "closed");
    // Reconnect with a growing pause (0.5 s, 1 s, 2 s ... up to 8 s). The server sends a fresh
    // snapshot on every connect, so nothing missed in between is lost.
    c.retry = setTimeout(() => openSocket(el, ctx, c), c.backoff);
    c.backoff = Math.min(c.backoff * 2, 8000);
  };
}

export default {
  mounted(el, ctx) {
    const c = { ws: null, es: null, retry: 0, backoff: 500, stopped: false };
    conns.set(el, c);
    openSocket(el, ctx, c);

    // EventSource reconnects by itself, so no retry logic is needed for SSE.
    const es = new EventSource("/events");
    c.es = es;
    es.addEventListener("online", (e) => ctx.push("online", e.data));
    es.addEventListener("feed", (e) => ctx.push("feed", e.data));
  },

  onPort(el, data) {
    const c = conns.get(el);
    // Only send on an open socket. The app doesn't paint while it isn't open anyway.
    if (c?.ws?.readyState === WebSocket.OPEN) c.ws.send(data);
  },

  destroyed(el) {
    const c = conns.get(el);
    if (!c) return;
    c.stopped = true;
    clearTimeout(c.retry);
    c.ws?.close();
    c.es?.close();
    conns.delete(el);
  },
};
