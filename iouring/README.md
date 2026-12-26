# iouring

A small HTTP/1.1 server in Blood on Linux **io_uring**, plus Go-style tests (`httptest` server
+ client). It's a proof of concept, not a production server.

## How it works

Blood's std has a thin io_uring wrapper, `std.sys.Uring`. The kernel does all the socket I/O;
Blood only reacts to completions:

```
listen() ──► Uring.open(listener)        one ring per thread, no epoll
             push_accept ─────────────►  kernel accepts          ─► CQE(accept, fd)
             push_recv_mshot(fd) ─────►  kernel reads into one of
                                         128 x 16 KiB ring buffers ─► CQE(recv, bid, len)  (many)
   copy_buf_into + recycle_buf,
   parse_request, Handler.handle(req) ─► Response
             push_send(bytes) ────────►  kernel writes            ─► CQE(send, n)
   short send? push the rest. keep-alive? parse the next request.
UringWake (eventfd) polled by every ring ─► stop from any thread
```

With N rings, `Rings.listen` opens N listening sockets on the same port with `SO_REUSEPORT`.
The kernel spreads new connections over them, and each socket gets its own ring on its own
thread. The rings share nothing except the stop eventfd, so there are no locks.

- `server.blood`: the ring loop. `user_data` = `kind << 32 | connection slot`. Multishot RECV
  (one SQE gives many completions), one response in flight per connection (pipelined requests
  wait in the buffer), close = `shutdown` the socket, wait for the RECV and SEND to end, then
  `close` the fd. The handler is a `shareable service iouring.Handler`: you provide it as a
  layer, so every ring thread can call it.
- `rings.blood`: `Rings`, N `SO_REUSEPORT` listeners, one forked task per ring, one shared stop.
- `http.blood`: `Request`, `Response`, `parse_request` (Content-Length bodies, keep-alive rules,
  400/413/431/501/505) and `encode_response`.
- `httptest.blood`: Go's `httptest.NewServer` for Blood (`start()` = 1 ring,
  `start_with(cfg, rings)`).
- `client.blood`: a small blocking client (plain sockets, no io_uring), like `http.Get`.
- `main.blood`: demo server.

## Run

```sh
make run                     # http://127.0.0.1:8080, 1 ring
make run RINGS=6 PORT=9000   # 6 rings (one per thread) on port 9000
curl -i localhost:8080/hello
curl -i -d 'hi there' localhost:8080/echo

make test                    # blood test
make build                   # release binary: RINGS=6 ./build/iouring 9000
make bench                   # build everything and run bench/bench.py
```

The ring count comes from the `RINGS` env var (default 1); the port is the first argument.

## Test

```sh
blood test                              # 17 tests
BLOOD_NO_VERDICT_CACHE=1 blood test     # re-run even when nothing changed
```

A test looks like Go's:

```blood
priv layer iouring.Routes: iouring.Handler {        // the handler, like an http.HandlerFunc
    fn handle(req: Request) -> Response {
        if req.path == "/hello" {
            Response.text(200u16, "hello, ${req.method}\n")
        } else {
            Response.text(404u16, "not found\n")
        }
    }
}

test "GET through io_uring" {
    provide { std.sys.Host, std.tasks.PoolTasks, iouring.Routes } {
        let ts = httptest.Server.start()?              // free port on 127.0.0.1
        defer httptest.Server.close(move ts)
        let r = scope {
            let t = fork { ts.run()? }                 // the ring runs on a pool thread
            let r = try { client.get(ts.addr, "/hello")? }
            ts.stop()
            t.join()?
            r
        }
        let r = r?
        assert r.status == 200u16
        assert r.text() == "hello, GET\n"
    }
}
```

`server_tests.blood` covers GET, 404, keep-alive, a 300 KiB POST (spread over many ring
buffers), a 4 MiB response, pipelining, garbage → 400 + close, HTTP/1.0 close, and 16 clients
at once with 20 requests each, and two 4-ring tests (32 clients on one port, big bodies both
ways). `http_tests.blood` tests the parser alone.

## Blood things learned the hard way

- **Function values aren't `Portable`**, so they can't cross threads. A handler `fn` stored in
  `Server` made the whole `Server` non-portable. The fix is a `shareable service` provided as
  a layer: every forked ring sees it through `needs { iouring.Handler }`.
- **`fork` can only borrow `Shareable` values and can't move linear ones.** `Server` owns its
  listener `Fd`, so `Rings` puts the N servers in a `Channel` and each forked task takes one.
- **A `fork` body may fail with only one error type, and `try { }` turns only one type into a
  `Result`.** So the client fails only with `IoError` (a bad reply is `EPROTO`).
- Do the client work inside `try { }` so `ts.stop()` and `t.join()` always run. Otherwise a
  failed request leaves the server task running, and the scope waits forever.
- The ring is `SINGLE_ISSUER`: open it and use it on the same thread (`serve` opens it itself).
- `Uring.open` returns `None` when io_uring is blocked (seccomp, some containers). Then
  `stopper()` / `serve` fail with `ENOSYS`.

## Checked

- 17/17 tests pass, 6 uncached runs in a row, and also with `--release`.
- `/proc/PID/fd` of the demo shows `anon_inode:[io_uring]` (one per ring), and curl works
  against it.
- 300 concurrent curls: the open-fd count is 6 before and 6 after (no leaked sockets).

Not done: chunked request bodies, timeouts for idle connections, TLS.

## History

Newest last. Numbers are on a Ryzen 5 8500G over loopback; see `bench/README.md` for the method.

### 1. First version: one ring, one thread (2026-12-25, `b713110`)

Goal: an HTTP server where the kernel does the socket I/O through io_uring and Blood only
handles the messages, tested like Go's `httptest`. Blood's std already wraps io_uring
(`std.sys.Uring`), so no C was needed. Built `server.blood` (accept, multishot RECV into
provided buffers, SEND, stop through an eventfd), the parser, `httptest` and a small client,
plus 15 tests. Most of the work was learning Blood's thread rules (see "Blood things learned
the hard way").

### 2. Benchmark against Go net/http (2026-12-25)

Added `bench/`: the same routes in Go `net/http`, a raw-TCP load generator and `bench.py`. On
one CPU, Blood did 276k req/s on small GETs against Go's 121k (2.3x), and 143k against 42k
(3.4x) on 16 KiB POSTs, with a quarter of the p99 and a fifth of the memory. Go with 6
threads still won small GETs (353k) while using about 4.8 CPUs.

`/proc/stat` showed why one Blood thread stops at about 276k: its CPU is 99% busy, and only 8%
of that is Blood's code. The other 89% is the kernel's TCP and io_uring work (55% system, 34%
softirq). So parsing faster or using more io_uring tricks on one ring can't help much. The next
step is more cores.

### 3. Multi-ring: one ring per thread on one port (2026-12-25)

Since one ring was mostly kernel work on one full core, the way to go faster was more cores.
`rings.blood` opens N listening sockets on the same port with `SO_REUSEPORT`, so the kernel
spreads new connections over them. Each socket gets its own ring on its own forked thread, and
the rings share only one stop eventfd: no locks, no shared queue.

To make that work, the handler changed from a `fn` value (not `Portable`, so it can't cross
threads) to a `shareable service iouring.Handler`, provided as a layer. `httptest` grew
`start_with(cfg, rings)`, the demo takes the ring count from `RINGS`, and two 4-ring tests were added
(17 tests now).

On the same 6 CPUs that Go used: 696k req/s on small GETs against Go's 349k (2x), and 272k
against 63k (4.3x) on 16 KiB POSTs, with a lower p99. All 12 CPUs of the machine were about 95%
busy (the load generator too), so loopback on one machine is now the limit, not the server.
