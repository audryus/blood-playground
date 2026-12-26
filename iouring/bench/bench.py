#!/usr/bin/env python3
"""Blood io_uring server vs Go net/http. Servers get CPUs 0-2,6-8 (3 cores), the load generator
3-5,9-11. Each cell: warm-up, then a measured run; server CPU time comes from /proc/PID/stat."""
import json, os, socket, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "..", "build")
LOAD_CPUS = "3,4,5,9,10,11"
TICK = os.sysconf("SC_CLK_TCK")

# (name, argv with {port}, CPUs, env)
SERVERS = [
    ("blood-1ring", [os.path.join(BUILD, "iouring"), "{port}"], "0", {"RINGS": "1"}),
    ("go-1proc", [os.path.join(BUILD, "gosrv"), "{port}"], "0", {"GOMAXPROCS": "1"}),
    ("blood-3rings", [os.path.join(BUILD, "iouring"), "{port}"], "0,1,2,6,7,8", {"RINGS": "3"}),
    ("blood-6rings", [os.path.join(BUILD, "iouring"), "{port}"], "0,1,2,6,7,8", {"RINGS": "6"}),
    ("go-6proc", [os.path.join(BUILD, "gosrv"), "{port}"], "0,1,2,6,7,8", {"GOMAXPROCS": "6"}),
]
WORKLOADS = [
    ("GET /hello c=64", ["-c", "64", "-path", "/hello"]),
    ("GET /hello c=256", ["-c", "256", "-path", "/hello"]),
    ("POST /echo 16KiB c=64", ["-c", "64", "-path", "/echo", "-body", "16384"]),
]
ROUNDS = int(os.environ.get("ROUNDS", "3"))
DUR = os.environ.get("DUR", "8s")

def cpu_s(pid):
    f = open(f"/proc/{pid}/stat").read().rsplit(")", 1)[1].split()
    return (int(f[11]) + int(f[12])) / TICK

def hwm_kb(pid):
    for line in open(f"/proc/{pid}/status"):
        if line.startswith("VmHWM"):
            return int(line.split()[1])

def wait_port(port):
    for _ in range(100):
        try:
            socket.create_connection(("127.0.0.1", port), 0.2).close()
            return
        except OSError:
            time.sleep(0.05)
    raise SystemExit(f"port {port} never opened")

def load(port, args, dur, warm="0s"):
    cmd = ["taskset", "-c", LOAD_CPUS, os.path.join(BUILD, "load"), "-addr", f"127.0.0.1:{port}", "-d", dur, "-w", warm] + args
    return json.loads(subprocess.run(cmd, capture_output=True, text=True, check=True).stdout)

results = []
port = 19000
for rnd in range(ROUNDS):
    for name, cmd, cpus, env in SERVERS:
        for wname, wargs in WORKLOADS:
            port += 1
            p = subprocess.Popen(["taskset", "-c", cpus] + [a.replace("{port}", str(port)) for a in cmd], env={**os.environ, **env},
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                wait_port(port)
                load(port, wargs, "2s")  # warm-up
                c0 = cpu_s(p.pid)
                r = load(port, wargs, DUR)
                r["server_cpu_s"] = cpu_s(p.pid) - c0
                r["req_per_cpu_s"] = r["requests"] / r["server_cpu_s"] if r["server_cpu_s"] else 0
                r["rss_peak_mb"] = hwm_kb(p.pid) / 1024
                r.update(round=rnd, server=name, workload=wname)
                results.append(r)
                print(f"{rnd} {name:13} {wname:22} {r['rps']:>9.0f} rps  p50 {r['p50_ms']:.3f}  p99 {r['p99_ms']:.3f} ms  "
                      f"cpu {r['server_cpu_s']:.1f}s  {r['req_per_cpu_s']:>8.0f} req/cpu-s  rss {r['rss_peak_mb']:.1f} MB  err {r['errors']}",
                      flush=True)
            finally:
                p.kill(); p.wait()
json.dump(results, open(os.path.join(HERE, "results.json"), "w"), indent=1)
