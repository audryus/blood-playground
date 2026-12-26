# uringtcp

A **two-way** TCP server in Blood on Linux **io_uring**: a line-based chat room. Unlike the
HTTP server in `../iouring`, which only sends when it answers a request, this one sends
whenever it has something to say. Your line goes to everyone else, and the server announces
joins and leaves by itself. It's a proof of concept, using the same ring design.

## Run

```sh
make run                       # chat on 127.0.0.1:9090 (make run PORT=7000)
socat - TCP:localhost:9090     # in two or more terminals; nc works too, if installed
make test                      # 5 tests
make build                     # release binary: ./build/uringtcp 9090
```

| you send | you get | everyone else gets |
|---|---|---|
| (connect) | `welcome #ID` | `* #ID joined` |
| `hello` | | `#ID: hello` |
| `/quit` | `bye`, then the server closes | `* #ID left` |

The ID is the connection's slot in the server: unique while you're connected, reused once you
leave.

## How it works

```
accept ─► welcome to it, "joined" to the others
RECV (multishot, provided buffers) ─► inbuf ─► each whole line ─► "#ID: line" to the others
                                                half a line waits in inbuf for its \n
SEND ─► at most one in flight per connection; more is appended to `pending`
        and leaves in one SEND when the current one completes
EOF / error / /quit ─► shutdown, "left" to the others, close the fd when the ring is done with it
```

- `server.blood`: the ring loop, the same as `../iouring` (accept, multishot RECV into
  provided buffers, SEND, stop through an eventfd), plus a send queue per connection so the
  server can send to anyone at any time.
- Limits: a connection whose unfinished line passes `max_in` (64 KiB) is closed, and so is
  one whose `pending` passes `max_pending` (4 MiB: a client that doesn't read). One slow
  client can't grow the server's memory forever.
- "Left" is announced from the main loop, not inside the close itself, so a broadcast that
  closes another slow client can't recurse.
- `tcptest.blood`: Go's `httptest.NewServer`, for TCP. `client.blood`: a small blocking
  client (`dial`, `send`, `send_line`, `read_line`, `read_n`, `at_eof`).

## Test

Like `../iouring`: start a test server on a free port, connect clients, chat, stop it, and
check what everyone heard.

```blood
test "two clients chat" {
    provide { std.sys.Host, std.tasks.PoolTasks } {
        let ts = tcptest.Server.start()?
        defer tcptest.Server.close(move ts)
        let r = scope {
            let t = fork { ts.run()? }                  // the ring runs on a pool thread
            let r = try {
                let a = client.Client.dial(ts.addr)?
                defer client.Client.close(move a)
                let _ = a.read_line()?                  // "welcome #0"
                let b = client.Client.dial(ts.addr)?
                defer client.Client.close(move b)
                let _ = b.read_line()?                  // "welcome #1"
                let joined = a.read_line()?             // the server talks: "* #1 joined"
                a.send_line("hi b")?
                (joined, b.read_line()?)                // "#0: hi b"
            }
            ts.stop()
            t.join()?
            r
        }
        let (joined, heard) = r?
        assert joined == "* #1 joined"
        assert heard == "#0: hi b"
    }
}
```

`server_tests.blood` covers:
- two clients chatting, with the server talking first (join, leave), bye on `/quit`, then EOF
- half a line that waits for its end, and CRLF
- a 32 KiB line, and 2000 lines in one write, both arriving whole and in order
- a too-long line closing the connection
- 8 clients, where each hears all 7 others

## Checked

- 5/5 tests pass, 3 uncached runs in a row, and also with `--release`.
- The release binary with two Python clients: welcome, joined, message, bye, EOF, left.

Not done: more than one ring (a chat would then need to pass messages between ring threads),
idle timeouts, TLS.

## History

### 1. First version (2026-12-25)

A TCP server where both sides talk, built on `../iouring`'s ring. What changed from HTTP:
sends are no longer only answers. Any event can queue bytes for any connection through a
`pending` buffer per connection, so the server can broadcast and announce. Kept to one ring for
now, because a chat across rings would need the rings to pass messages to each other.

A first try made the behaviour pluggable (a "strategy" picked with an env var: echo, upper,
chat). That was dropped: picking HTTP or two-way TCP is already the choice of folder, so this
one is just the two-way server.
