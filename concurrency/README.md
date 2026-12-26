# concurrency

A tour of Blood's concurrency, side by side with Go. Every demo runs on real OS threads.

```
make run     # the tour, with timings
make test    # 7 tests on real threads + 1 on the deterministic scheduler
make build   # build/conc
make check   # blood check + blood lint
```

## Go → Blood

| Go | Blood | File |
|---|---|---|
| `go f()` | `fork { f() }` (only inside a `scope`) | `spawn.blood` |
| `sync.WaitGroup` | `scope { ... }`: it can't end before every task it started | `spawn.blood` |
| `errgroup` / start 2, wait for both | `let (a, b) = all { f(), g() }`: a failure cancels the other | `spawn.blood` |
| `make(chan T, n)` | `std.sync.Channel.new<T>(n)` (`0` = unbounded) | `channels.blood` |
| `ch <- v` / `v := <-ch` | `ch.send(move v)` / `ch.recv()` | `channels.blood` |
| `close(ch)` + `for v := range ch` | `std.sync.Channel.close(ch)` + `while (try ch.recv()).ok() is .Some(v) { ... }`: ends once closed and empty | `channels.blood` |
| `select` (first wins) | `race { a, b, c }`: the losers are cancelled and waited for | `select.blood` |
| first success, ignore failures | `race_ok { a, b }` | `select.blood` |
| `context.WithTimeout` | `with_timeout(d) { ... }` fails `std.tasks.Timeout` | `select.blood` |
| `context.WithCancel` + `cancel()` | `std.tasks.scope_token().cancel()`: wakes sleeping tasks at once | `select.blood` |
| `sync.Mutex` | `std.sync.Mutex.new(v)`, `m.with { mut v => ... }`: the lock owns the data | `shared.blood` |
| `atomic.Uint64` | `std.sync.Atomic.new(0u64)`, `a.fetch_add(1, .Relaxed)` | `shared.blood` |
| N goroutines splitting a slice | `std.tasks.par_map(items) { x => ... }`, on every core, results in order | `parallel.blood` |
| semaphore channel to limit goroutines | `scope(max_concurrency = 4)` or `std.sync.Semaphore` | (not in the demo) |
| `GOMAXPROCS` | `BLOOD_THREADS=2 make run`, `std.tasks.Tasks.width()` | |

## What's different from Go

- **No fire-and-forget.** A `fork` handle is *linear*: you must `join` or `cancel` it, and
  the compiler refuses code where some path forgets. That's why the demos collect every
  result before checking errors: an early `?` return would leave tasks unjoined.
- **No task outlives its scope.** In Go a goroutine can leak and run forever. Here `race`,
  `with_timeout` and cancelling all *wait* for the cancelled tasks before going on.
- **Data races don't compile.** Changing a plain variable from two forks is refused
  (`worker_violation`). Reading shared data is fine; to change it, wrap it in a `Mutex`,
  an `Atomic` or send it through a channel. `shared.blood` has both cases you'd write in
  Go: workers popping one shared stack (`Mutex<Vec<u64>>`) and workers taking the next
  index from one `Atomic` counter (no lock).
  Go finds races at run time with `-race`; Blood rejects them when it compiles.
- **Channels are linear too:** free each one exactly once (`defer Channel.release(move ch)`).
- **Effects are visible.** A function that starts tasks says `needs { std.tasks.Tasks }`, and
  `main` picks the scheduler: `provide { std.tasks.PoolTasks }` for real threads.
- **A deterministic scheduler for tests.** `provide { std.tasks.Tasks.Deterministic }` with
  `blood test --engine vm` runs the tasks in turns on one thread, in a seeded order, with
  `sleep` on a virtual clock. The same order every run, and sleeps take no real time.

## Distributed?

Blood's package list has nothing like Erlang's nodes or actors that talk across machines. Like Go, programs
on different machines talk over the network, with Blood's own packages: `http`, `grpc`,
`jsonrpc`, `quic`, plain TCP in `std.sys.Net` (see `../iouring` and `../uringtcp`), and
`redis` or `pg` for shared state.

## Output on this machine (12 cores)

```
1. go + WaitGroup  ->  scope { fork { ... } }
   5 jobs of 200 ms each -> [0, 10, 20, 30, 40] in 200 ms (one after another: 1000 ms)
2. chan + close + range  ->  std.sync.Channel
   worker pool, 40 jobs on 4 workers: jobs per worker [10, 9, 10, 11], sum 20540, 117 ms
3. select / context  ->  race, race_ok, with_timeout, cancel
   race of 3 mirrors -> "mirror-b (40 ms)" after 40 ms (the others were cancelled)
   3 workers ticking every 20 ms, cancelled at 110 ms -> ticks [5, 5, 5]
4. sharing a variable  ->  std.sync.Mutex, std.sync.Atomic
   8 tasks x 10000 increments: mutex 80000, atomic 80000 (expected 80000)
   4 workers popping one shared stack of 10000 jobs: jobs per worker [4031, 1772, 1891, 2306], left 0
   4 workers taking indexes from one Atomic, no lock: total 99990000 (expected 99990000)
5. parallel CPU work  ->  primes below 3 million: 392 ms on 1 core, 94 ms with par_map
```
