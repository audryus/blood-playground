# browser-bench

Blood Browser (headless, written in Blood) against Zen in headless mode
(Firefox's engine). Each takes a 1280×720 screenshot of the same pages.

Blood Browser has no window: it is for scraping, automation and screenshots,
so this compares that job only, not daily browsing.

```sh
python3 bench.py                       # 5 pages × 3 runs, both browsers
python3 bench.py --runs 1 --pages hn   # quick check
python3 bench.py --json results.json   # keep raw numbers
```

Zen runs with `--headless --no-remote --profile profiles/zen`, so it never touches
your normal Zen window or profile. Shots go to `shots/`; `side-*.png` put Blood
on the left and Zen on the right (`magick`).

What is measured, per run:

- **wall**: launch to exit.
- **cpu**: user + system time of the whole process tree.
- **peak PSS**: highest sum of PSS over the process tree, sampled every 20 ms.
  PSS splits shared pages between processes, so Zen's several processes are not
  counted twice.

## Results — 2026-12-25

Blood Browser 0.1.1 (release binary, 26 MB) and Zen 1.28b (416 MB installed).
Median of 3 runs, over the network, 1280×720.

| page | Blood wall s | Zen wall s | Blood CPU s | Zen CPU s | Blood peak MiB | Zen peak MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| example.com | 0.13 | 0.69 | 0.03 | 0.63 | 22 | 152 |
| Wikipedia article | 0.32 | 1.11 | 0.21 | 0.96 | 82 | 254 |
| Hacker News | 1.02 | 1.16 | 0.03 | 0.60 | 31 | 162 |
| MDN HTML page | 0.37 | 0.76 | 0.11 | 0.69 | 58 | 191 |
| GitHub repo page | 0.78 | 1.08 | 0.64 | 0.89 | 210 | 343 |

- Blood Browser wins every row. The gap is largest on small pages, where Zen's
  start-up (~0.6 s CPU and ~150 MiB before any page) dominates. On GitHub, the
  heaviest page, the gap is much smaller: 1.4× time, 1.6× memory.
- Hacker News: Blood used 0.03 s of CPU but 1 s of wall time, so it was waiting
  (network or a settle timer), not working.

How the shots look:

- **Hacker News, MDN**: practically the same.
- **Wikipedia**: same layout; the fonts differ a little (Blood's text is
  slightly smaller), and Blood shows the full Appearance panel where Zen shows
  only its heading.
- **GitHub**: Blood's shot is more complete. Zen's `--screenshot` fires at page
  load, so the latest-commit row and the branch count were still loading
  placeholders; Blood waited for them.

Not covered: JavaScript-heavy web apps, logins, sites that block bots, media
(Blood Browser plays no audio or video). See its docs/CONFORMANCE.md.
