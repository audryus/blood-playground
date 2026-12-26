# iouring

A small HTTP/1.1 server in Blood on Linux **io_uring**, plus Go-style tests (`httptest` server
+ client). It's a proof of concept, not a production server.

## How it works

Blood's std has a thin io_uring wrapper, `std.sys.Uring`. The kernel does all the socket I/O;
Blood only reacts to completions:

```
listen() ──► Uring.open(listener)        one ring, one thread, no epoll
             push_accept ─────────────►  kernel accepts          ─► CQE(accept, fd)
             push_recv_mshot(fd) ─────►  kernel reads into one of
                                         128 x 16 KiB ring buffers ─► CQE(recv, bid, len)  (many)
   copy_buf_into + recycle_buf,
   parse_request, handler(req) ─► Response
             push_send(bytes) ────────►  kernel writes            ─► CQE(send, n)
   short send? push the rest. keep-alive? parse the next request.
UringWake (eventfd) polled by the ring ─► stop from any thread
```

- `server.blood`: the ring loop. `user_data` = `kind << 32 | connection slot`. Multishot RECV
  (one SQE gives many completions), one response in flight per connection (pipelined requests
  wait in the buffer), close = `shutdown` the socket, wait for the RECV and SEND to end, then
  `close` the fd.
- `http.blood`: `Request`, `Response`, `parse_request` (Content-Length bodies, keep-alive rules,
  400/413/431/501/505) and `encode_response`.
- `httptest.blood`: Go's `httptest.NewServer` for Blood.
- `client.blood`: a small blocking client (plain sockets, no io_uring), like `http.Get`.
- `main.blood`: demo server.

## Run

```sh
blood run                  # http://127.0.0.1:8080, or: blood run iouring.main -- 9000
curl -i localhost:8080/hello
curl -i -d 'hi there' localhost:8080/echo

blood build iouring.main --release -o build/iouring
```

## Test

```sh
blood test                              # 15 tests
BLOOD_NO_VERDICT_CACHE=1 blood test     # re-run even when nothing changed
```

A test looks like Go's:

```blood
test "GET through io_uring" {
    provide { std.sys.Host, std.tasks.PoolTasks } {
        let ts = httptest.Server.start()?              // free port on 127.0.0.1
        defer httptest.Server.close(move ts)
        let r = scope {
            let t = fork { ts.run(routes)? }           // the server runs on a pool thread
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
at once with 20 requests each. `http_tests.blood` tests the parser alone.

## Blood things learned the hard way

- **Function values aren't `Portable`**, so they can't cross threads. That's why the handler
  goes to `serve(srv, stop, handler)` and isn't stored in `Server`. Naming a top-level `fn`
  inside `fork { .. }` is fine because it isn't a capture.
- **`fork` can only borrow `Shareable` values and can't move linear ones.** `Server` owns its
  listener `Fd`, so `httptest` passes it to the worker through a one-slot `Channel`.
- **A `fork` body may fail with only one error type, and `try { }` turns only one type into a
  `Result`.** So the client fails only with `IoError` (a bad reply is `EPROTO`).
- Do the client work inside `try { }` so `ts.stop()` and `t.join()` always run. Otherwise a
  failed request leaves the server task running, and the scope waits forever.
- The ring is `SINGLE_ISSUER`: open it and use it on the same thread (`serve` opens it itself).
- `Uring.open` returns `None` when io_uring is blocked (seccomp, some containers). Then
  `stopper()` / `serve` fail with `ENOSYS`.

## Checked

- 15/15 tests pass, 8 uncached runs in a row, and also with `--release`.
- `/proc/PID/fd` of the demo shows `anon_inode:[io_uring]`, and curl works against it.
- 300 concurrent curls: the open-fd count is 6 before and 6 after (no leaked sockets).

Not done: chunked request bodies, timeouts for idle connections, TLS, more than one ring/thread.
