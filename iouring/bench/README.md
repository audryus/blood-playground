# Blood io_uring server vs Go net/http

`bench.py` runs five servers with the same routes and bodies, one at a time, for 3 rounds of
8 s per cell after a 2 s warm-up, round-robin:

- **blood-1ring**: `../main.blood` with 1 io_uring ring on one thread, pinned to CPU 0.
- **go-1proc**: `gosrv/` (`net/http`, epoll), `GOMAXPROCS=1`, pinned to CPU 0. Same CPU budget.
- **blood-3rings**, **blood-6rings**: 3 or 6 rings (`SO_REUSEPORT`, one thread each) on CPUs
  0-2,6-8 (3 cores, 6 threads).
- **go-6proc**: `GOMAXPROCS=6` on the same CPUs 0-2,6-8.

`load/` is the load generator: a closed loop of C keep-alive connections over raw TCP, pinned
to the other 3 cores (CPUs 3-5,9-11). Machine: Ryzen 5 8500G (6c/12t), Linux 7.3, Go 1.27.5,
Blood 0.0.23 (`--release`), loopback.

```sh
(cd .. && blood build iouring.main --release -o build/iouring)
go build -o ../build/gosrv ./gosrv && go build -o ../build/load ./load
python3 bench.py           # ROUNDS=3 DUR=8s by default; writes results.json
```

## Results (median of 3 rounds)

| workload | server | req/s | p50 ms | p99 ms | req per server CPU-s | peak RSS |
|---|---|---:|---:|---:|---:|---:|
| GET /hello, 64 conns | blood-1ring | 272 k | 0.24 | 0.35 | **415 k** | **3.2 MB** |
| | go-1proc | 117 k | 0.55 | 1.20 | 143 k | 13.5 MB |
| | blood-3rings | 592 k | 0.10 | **0.27** | 294 k | 4.5 MB |
| | blood-6rings | **696 k** | **0.08** | 0.30 | 183 k | 6.3 MB |
| | go-6proc | 349 k | 0.14 | 0.81 | 74 k | 16.1 MB |
| GET /hello, 256 conns | blood-1ring | 268 k | 0.94 | 1.31 | **413 k** | **3.3 MB** |
| | go-1proc | 104 k | 2.42 | 5.05 | 124 k | 17.4 MB |
| | blood-3rings | 612 k | 0.39 | **1.12** | 305 k | 4.6 MB |
| | blood-6rings | **685 k** | **0.29** | 1.55 | 193 k | 6.4 MB |
| | go-6proc | 337 k | 0.55 | 3.28 | 70 k | 21.0 MB |
| POST /echo 16 KiB, 64 conns | blood-1ring | 137 k | 0.48 | 0.80 | **176 k** | **7.2 MB** |
| | go-1proc | 42 k | 1.56 | 3.23 | 48 k | 13.6 MB |
| | blood-3rings | 232 k | 0.26 | **0.57** | 94 k | 12.1 MB |
| | blood-6rings | **272 k** | **0.22** | 0.71 | 57 k | 18.7 MB |
| | go-6proc | 63 k | 0.23 | 7.35 | 15 k | 18.1 MB |

No errors. Rounds mostly agree within 5%; the noisiest cell is blood-3rings POST (172 k to
235 k).

## What it means

- **Same CPU, one Blood ring does 2.3x to 3.3x Go's throughput**, with a lower p99 and a
  quarter of the memory.
- **One Blood core is full, and most of it is the kernel.** `/proc/stat` for CPU 0 during a
  64-connection GET run with one ring: 8% user (all of Blood's code), 55% system (io_uring +
  TCP send), 34% softirq (TCP receive), 1% idle. More connections can't help (64 → 256 gives
  the same req/s).
- **More rings on the same 6 CPUs as Go-6proc: 2x Go on small GETs** (696 k vs 349 k) and
  **4.3x on 16 KiB POSTs** (272 k vs 63 k), with a lower p99 and less memory.
- **The 6-ring number is the machine's limit, not the server's.** During a 6-ring run all 12
  CPUs are about 95% busy: the load generator's 6 CPUs as well as the server's. Over loopback
  both sides pay for the same kernel TCP work. A faster test needs a second machine and a real
  NIC.
- That is also why "req per server CPU-s" falls with more rings: the rings wait for a load
  generator that can't keep up, and they share softirq time with it. With one ring, per CPU
  Blood does about 3x Go's work; with 6 threads each, about 2.5x (GET) to 4x (POST).
- "req per server CPU-s" counts the process's user + system time only. Softirq time isn't
  charged to the process, for either server, so every server costs more than that column says.
- Go's replies also carry a `Date` header (about 37 more bytes). That doesn't change the
  picture.
