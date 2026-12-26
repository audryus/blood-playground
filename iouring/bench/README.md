# Blood io_uring server vs Go net/http

`bench.py` runs three servers with the same routes and bodies, one at a time, for 3 rounds of
8 s per cell after a 2 s warm-up, round-robin:

- **blood-uring-1t**: `../main.blood`, one io_uring ring on one thread, pinned to CPU 0.
- **go-1proc**: `gosrv/` (`net/http`, epoll), `GOMAXPROCS=1`, pinned to CPU 0. Same CPU budget.
- **go-6proc**: the same with `GOMAXPROCS=6` on CPUs 0-2,6-8 (3 cores, 6 threads).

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
| GET /hello, 64 conns | blood-uring-1t | **276 k** | 0.23 | **0.35** | **426 k** | **2.9 MB** |
| | go-1proc | 121 k | 0.53 | 1.13 | 147 k | 13.7 MB |
| | go-6proc | 353 k | 0.14 | 0.78 | 73 k | 16.3 MB |
| GET /hello, 256 conns | blood-uring-1t | 275 k | 0.92 | **1.25** | **427 k** | **3.0 MB** |
| | go-1proc | 112 k | 2.23 | 4.68 | 136 k | 17.4 MB |
| | go-6proc | 348 k | 0.54 | 2.95 | 71 k | 20.6 MB |
| POST /echo 16 KiB, 64 conns | blood-uring-1t | **143 k** | 0.46 | **0.75** | **185 k** | **7.7 MB** |
| | go-1proc | 42 k | 1.55 | 3.12 | 49 k | 13.7 MB |
| | go-6proc | 65 k | 0.22 | 7.18 | 15 k | 19.1 MB |

Rounds agree within about 2% (one Blood round at 255 k, one Go round at 307 k). No errors.

## What it means

- **Same CPU, Blood does 2.3x to 3.4x Go's throughput**, with a lower p99 and a fifth of the
  memory.
- **Go with 6 threads still beats one Blood thread on small GETs** (353 k vs 276 k, about 1.3x)
  while using about 4.8 CPUs to do it. Per CPU-second Blood does about 6x more work. On 16 KiB
  bodies one Blood thread beats six Go threads.
- **The single Blood core is full, and most of it is the kernel.** `/proc/stat` for CPU 0
  during a 64-connection GET run: 8% user (all of Blood's code), 55% system (io_uring + TCP
  send), 34% softirq (TCP receive), 1% idle. More connections can't help (64 → 256 gives the
  same req/s). The next step is more rings on more cores (`SO_REUSEPORT`), not faster parsing.
- "req per server CPU-s" counts the process's user + system time only. Softirq time isn't
  charged to the process, for either server, so every server costs more than that column says.
- Go's replies also carry a `Date` header (about 37 more bytes). That doesn't change the
  picture.
