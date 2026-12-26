#!/usr/bin/env python3
"""Screenshot the same pages with Blood Browser and headless Zen; compare cost.

For each page and browser, runs one 1280x720 screenshot N times and records:
  wall   launch to exit, seconds
  cpu    user+sys of the whole process tree (children are reaped, so getrusage sees them)
  peak   highest sum of PSS over the process tree, MiB (PSS splits shared pages,
         so Zen's many processes are not double-counted the way RSS would be)
Shots go to shots/<browser>-<page>.png, so you can compare how pages look.

Zen runs with --headless --no-remote and its own profile in profiles/zen, so it
never touches your normal Zen window or profile. One warm-up run creates the
profile first; its time is not counted.
"""
import argparse, json, os, resource, statistics, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
PAGES = {
    "example": "https://example.com",
    "wikipedia": "https://en.wikipedia.org/wiki/Web_browser",
    "hn": "https://news.ycombinator.com",
    "mdn": "https://developer.mozilla.org/en-US/docs/Web/HTML",
    "github": "https://github.com/anomalyco/blood",
}
W, H = 1280, 720


def blood_cmd(url, out):
    return ["blood-browser", "screenshot", url, "--viewport", f"{W}x{H}", "-o", out]


def zen_cmd(url, out):
    prof = os.path.join(HERE, "profiles", "zen")
    os.makedirs(prof, exist_ok=True)
    return ["zen-browser", "--headless", "--no-remote", "--profile", prof,
            "--window-size", f"{W},{H}", "--screenshot", out, url]


BROWSERS = {"blood": blood_cmd, "zen": zen_cmd}


def tree(root):
    """PIDs of root and all its descendants."""
    kids = {}
    for p in os.listdir("/proc"):
        if not p.isdigit():
            continue
        try:
            with open(f"/proc/{p}/stat") as f:
                ppid = int(f.read().rsplit(")", 1)[1].split()[1])
        except (OSError, IndexError, ValueError):
            continue
        kids.setdefault(ppid, []).append(int(p))
    out, todo = [], [root]
    while todo:
        p = todo.pop()
        out.append(p)
        todo.extend(kids.get(p, []))
    return out


def pss_kib(pid):
    try:
        with open(f"/proc/{pid}/smaps_rollup") as f:
            for line in f:
                if line.startswith("Pss:"):
                    return int(line.split()[1])
    except OSError:
        pass
    return 0


def run(cmd, timeout):
    before = resource.getrusage(resource.RUSAGE_CHILDREN)
    t0 = time.perf_counter()
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    peak = 0
    while proc.poll() is None:
        if time.perf_counter() - t0 > timeout:
            for p in reversed(tree(proc.pid)):
                try:
                    os.kill(p, 9)
                except OSError:
                    pass
            proc.wait()
            return None
        peak = max(peak, sum(pss_kib(p) for p in tree(proc.pid)))
        time.sleep(0.02)
    wall = time.perf_counter() - t0
    after = resource.getrusage(resource.RUSAGE_CHILDREN)
    cpu = (after.ru_utime - before.ru_utime) + (after.ru_stime - before.ru_stime)
    err = proc.stderr.read().decode(errors="replace").strip()
    return {"wall": wall, "cpu": cpu, "peak_mib": peak / 1024, "rc": proc.returncode,
            "err": err[-300:]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--pages", default=",".join(PAGES))
    ap.add_argument("--browsers", default=",".join(BROWSERS))
    ap.add_argument("--timeout", type=float, default=60)
    ap.add_argument("--json", help="also write raw results here")
    a = ap.parse_args()
    shots = os.path.join(HERE, "shots")
    os.makedirs(shots, exist_ok=True)
    browsers = a.browsers.split(",")
    if "zen" in browsers:
        print("zen warm-up (creates the profile)...", file=sys.stderr)
        run(zen_cmd("https://example.com", os.path.join(shots, "warmup.png")), a.timeout)

    results = {}
    for page in a.pages.split(","):
        url = PAGES[page]
        for b in browsers:
            out = os.path.join(shots, f"{b}-{page}.png")
            rs = []
            for i in range(a.runs):
                if os.path.exists(out):
                    os.remove(out)
                r = run(BROWSERS[b](url, out), a.timeout)
                if r is not None:
                    r["png"] = os.path.exists(out)
                rs.append(r)
                print(f"{page:10} {b:6} run {i+1}: "
                      + ("timeout" if r is None else
                         f"{r['wall']:.2f}s cpu {r['cpu']:.2f}s peak {r['peak_mib']:.0f} MiB"
                         f" rc {r['rc']} png {r['png']}"), file=sys.stderr)
            results[f"{page}/{b}"] = rs

    print(f"\nMedian of {a.runs} runs, {W}x{H} screenshot\n")
    print(f"| page | browser | wall s | cpu s | peak PSS MiB | ok |")
    print(f"| --- | --- | ---: | ---: | ---: | :---: |")
    for key, rs in results.items():
        page, b = key.split("/")
        good = [r for r in rs if r and r["rc"] == 0 and r["png"]]
        if not good:
            print(f"| {page} | {b} | – | – | – | 0/{len(rs)} |")
            continue
        med = lambda k: statistics.median(r[k] for r in good)
        print(f"| {page} | {b} | {med('wall'):.2f} | {med('cpu'):.2f} | {med('peak_mib'):.0f} | {len(good)}/{len(rs)} |")
    if a.json:
        with open(a.json, "w") as f:
            json.dump(results, f, indent=2)


if __name__ == "__main__":
    main()
