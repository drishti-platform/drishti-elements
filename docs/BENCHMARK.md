<!--
  Drishti Elements

  Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
  All rights reserved.

  PROPRIETARY.

  This file is the proprietary property of Ashutosh Sinha.
  Copying, use, modification or distribution of this file, via any medium,
  is not permitted except with the express prior written permission of the
  copyright holder.

  See the LICENSE file in the root of this repository.
-->
# Benchmark

The one benchmark document of Drishti Elements: the method, the machine and every run. Guides summarise and link here.

## Grid

**Method.** `tools/bench/gen_rows.mjs` writes the same seeded rows for every run (20 columns: 4 low-cardinality text, 2 ids, 3 dates, 10 numbers of which two hold nulls, 1 boolean; 100,000 and 1,000,000 rows as an Arrow file, 100,000 also as JSON). The page `elements/drishti-grid-view/drishti_bench.html` builds a grid through the public `Grid` API only and `tools/bench/grid_bench.py` drives it with Playwright and the pinned Chromium, one page at a time. First paint is the median of three fresh pages; every other step runs five times and reports the median, in milliseconds and as a ratio to a calibration loop run in the same page (a fixed amount of plain arithmetic, about 40 ms on the machine below), so a slower machine moves the milliseconds and not the ratios. A step is the call to the rows redrawn, two animation frames after the work, so a figure under 70 ms is one or two frames. Scroll is scripted: 24 rows a frame for 2.5 s down, then 2.5 s across; "fast" is 150 rows a frame; frame times come from `requestAnimationFrame`. Memory is Chromium's JS heap after a forced collection; the Arrow bytes (136 MB at 1,000,000 rows) live outside the JS heap and are not in that figure. The grid is given row views over the Arrow columns, as `arrowSource` gives them (`rows=views`).

**Machine.** 24 CPUs, 61 GB, Chromium 156.0.8078.4, run alone on the machine, one run at a time.

**Scope.** Elements' own figures only: no other product is measured or named.

### Baseline: Elements 3.6.0

**100,000 rows.**

| Measure | Drishti 3.6.0 |
|---|---|
| Decode the Arrow file to rows | 147 ms |
| Construct to first row drawn | 113 ms |
| Page start to first row drawn | 346 ms |
| Scroll down, p95 frame | 16.8 ms (1% of frames over 16.7) |
| Scroll across, p95 frame | 16.8 ms (0% of frames over 16.7) |
| Fast scroll, p95 frame | 33.4 ms (32% of frames over 16.7) |
| Sort one number column | 98 ms (2.72) |
| Sort one text column | 98 ms (2.7) |
| Sort three keys | 115 ms (3.18) |
| Filter: text contains | 64 ms (1.79) |
| Filter: number between | 65 ms (1.8) |
| Filter: set of 50 members | 281 ms (7.78) |
| Quick filter, two words | 413 ms (11.44) |
| Group one level, sums | 98 ms (2.71) |
| Group three levels, sums | 430 ms (11.93) |
| Expand all | 64 ms (1.79) |
| Pivot 2 x 1 x 2 | 498 ms (13.79) |
| JS heap at rest, after a collection | 21.4 MB |
| DOM nodes after a scroll | 1376 |

**1,000,000 rows.**

| Measure | Drishti 3.6.0 |
|---|---|
| Decode the Arrow file to rows | 1,458 ms |
| Construct to first row drawn | 599 ms |
| Page start to first row drawn | 2,291 ms |
| Scroll down, p95 frame | 16.8 ms (5% of frames over 16.7) |
| Scroll across, p95 frame | 16.8 ms (0% of frames over 16.7) |
| Fast scroll, p95 frame | 16.8 ms (3% of frames over 16.7) |
| Sort one number column | 547 ms (13.0) |
| Sort one text column | 365 ms (8.68) |
| Sort three keys | 815 ms (19.38) |
| Filter: text contains | 213 ms (5.07) |
| Filter: number between | 131 ms (3.12) |
| Filter: set of 50 members | 1,563 ms (37.17) |
| Quick filter, two words | 3,080 ms (73.26) |
| Group one level, sums | 630 ms (14.99) |
| Group three levels, sums | 5,581 ms (132.72) |
| Expand all | 63 ms (1.49) |
| Pivot 2 x 1 x 2 | 2,701 ms (64.23) |
| JS heap at rest, after a collection | 184.8 MB |
| DOM nodes after a scroll | 2495 |

**Reading the baseline.** At 100,000 rows the grid holds 60 frames a second at a steady scroll, and sorts and filters in about 0.1 s (a two-word quick filter takes 0.4 s). At 1,000,000 rows it sorts in under a second and filters a number or a text in about 0.2 s, but a set filter (1.6 s), a two-word quick filter (3.1 s), grouping three levels (5.6 s) and a pivot (2.7 s) are the slowest steps. The body is cleared and drawn again on every paint, which shows as 5% of frames over budget at a steady scroll and 32% at 100,000 rows on a fast fling.

The raw results (every repeat, the memory after every step) are kept with the data in a results folder beside the data; none is committed. Run it again with:

```
node tools/bench/gen_rows.mjs <data folder> 100000 1000000
python3 tools/bench/grid_bench.py --sizes 100000,1000000 --out <results>.json [--root <older tree>]
```

(`DRISHTI_BENCH_DATA` names the data folder; a 1,000,000-row run holds over 1 GB in the page: run it on its own, not beside other heavy work.)

### The recycled body and the columnar row model

Three runs of the same runner on the same machine within half an hour (`--rows views` on the earlier tree, `--rows views` with the recycled body, `--rows columnar` with the columnar row model), three repeats each, while other work held the machine at a load average of 14 to 16 on 24 CPUs. Times and frame shares are therefore **not** comparable with the baseline above (run alone), and the scroll rows below are not conclusive; the memory and the algorithmic rows (filters, set filter, grouping) are.

| Measure, 1,000,000 rows | Earlier tree (views) | Recycled body (views) | Columnar |
|---|---|---|---|
| JS heap at rest | 184.8 MB | 184.8 MB | **32.2 MB** (the Arrow file is 136 MB) |
| Construct to first row drawn | 1,015 ms | 753 ms | 182 ms |
| Decode the frame (columnar: rows are not made, the columns are encoded) | 2,384 ms | 2,047 ms | 5,033 ms |
| Filter: text contains | 345 ms | 429 ms | 115 ms |
| Filter: set of 50 members | 2,699 ms | 1,913 ms | 222 ms |
| Group one level, sums | 1,595 ms | 1,279 ms | 884 ms |
| Group three levels, sums | 12,444 ms | 10,879 ms | 5,113 ms |
| Sort one number column | 832 ms | 881 ms | 1,564 ms |
| Scroll down, p95 frame (share over 16.7 ms) | 50 ms (57%) | 66.6 ms (78%) | 66.7 ms (91%) |
| DOM nodes after a scroll | 1137 | 1137 | 1079 |

At 100,000 rows the columnar heap is 6.0 MB against 21.5 MB. What the runs show: the recycled body is not faster on the fast fling (every row of every frame is new there, so patching a cell costs about what making one does; the gain is in a steady scroll, where the rows still in view are kept); a columnar sort of a number column is slower than the client model's on the page's thread (the comparator reads typed keys, the sort in a worker is described below); the frame's encoding adds to the decode.

### Repeatability (100,000 rows, two runs of Elements 3.6.0)

Each step's ratio uses a calibration measured around that step. The machine is shared with other work (load average about 10 on 24 CPUs during these runs), so heavy steps vary: the median disagreement between the two runs is 12% and the worst 57%; the acceptance bar of 10% on every ratio is **not met** on a shared machine, and the milliseconds of steps of one or two frames (a filter, an expand) agree to a frame. Milestone comparisons are made between runs on a quiet machine, on the medians in the raw files, and read together with this spread.

| Step | ms (run 1 / run 2) | Ratio (run 1 / run 2) | Disagreement |
|---|---|---|---|
| sortNumber | 178 / 178 | 4.67 / 5.96 | 28% |
| sortText | 133 / 146 | 3.89 / 4.79 | 23% |
| sortThree | 147 / 278 | 4.65 / 7.31 | 57% |
| filterText | 65 / 94 | 2.44 / 2.74 | 12% |
| filterNumber | 79 / 64 | 2.64 / 2.83 | 7% |
| filterSet50 | 348 / 298 | 12.1 / 11.13 | 8% |
| filterQuick | 479 / 548 | 18.47 / 23.45 | 27% |
| groupOne | 113 / 147 | 4.29 / 4.55 | 6% |
| groupThree | 763 / 1093 | 33.02 / 32.15 | 3% |
| expandAll | 64 / 72 | 2.44 / 2.2 | 10% |
| pivot | 663 / 796 | 22.56 / 30.39 | 35% |

### The data worker, the stream and the pager

What the tests (not the runner) show on the benchmark page's synthetic data, which any machine can make (`?synthetic=1`, 20 columns from typed arrays):

* **A sort does not block the page.** At 1,000,000 rows with the data worker, a sort of a number column, a sort of a text column, a numeric filter and a two-level grouping each leave no gap between two animation frames longer than 50 ms times the machine's calibration ratio (`tests/test_elements_grid_scale_browser.py`, the third test; the same steps on the page's thread block it).
* **Same answers with the worker on and off.** At 200,000 rows a sort, a filter, a quick filter, a two-level grouping and an expanded grouping give the same rows and the same counts and figures in the worker and on the page (the Node suite also compares both with the client model, group figures to the bit).
* **First rows before the last batch.** A throttled stream of 30,000 rows in 60 chunks draws its first rows after a handful of chunks and the grid scrolls to row 200 while it loads.



## Python in the browser (drishti-python)

**Method.** `tests/test_elements_python_browser.py` opens `elements/drishti-python/drishti_harness.html` from a routed origin with the
page policy (no `'wasm-unsafe-eval'`) and the worker policy on the worker alone, on the pinned runtime (Pyodide 314.0.7, profile `maths`:
NumPy and SciPy, 30.5 MB on disk) installed by `python3 tools/elements/python_runtime.py`. The harness times five things: the worker
started and the runtime ready (cold), the first call that loads NumPy, the first call that loads SciPy (the gamma fit), a fresh worker
after a timeout ended the last one (restart), and a call to a function already loaded (cached). One page, one run per engine, files served
from disk with no network.

**Machine.** 24 CPUs, 61 GB, Playwright 1.64.1 (Chromium, Firefox, WebKit), a shared machine with a 1-minute load near 30: read the
figures as an upper bound.

**Scope.** Elements' own figures only.

### Elements 5.1.0 (preview)

| Measure | Chromium | Firefox | WebKit |
|---|---|---|---|
| Cold: worker to runtime ready | 7.3 s | 7.3 s | 8.5 s |
| First call that loads NumPy | 2.8 s | 2.7 s | 2.6 s |
| First call that loads SciPy | 14.0 s | 17.6 s | 19.8 s |
| Restart after a timeout | 8.4 s | 8.2 s | 8.8 s |
| A cached call (quantiles of 2,000 numbers) | 7 ms | 5 ms | 15 ms |

* **Pay once per page, not per call.** The worker stays for five idle minutes; every call after the first to a function is a cached call.
  A page should `warm()` the runner when the user opens the panel that needs it, and show its JavaScript figure until the answer comes.
* **SciPy is the slow part.** Load it only when a function declares it; a NumPy-only function never pays for it. A call's own limit
  (`timeoutMs`) starts after its packages are loaded, so the first call is not refused for the download.
* **A timeout costs a restart.** Ending the worker is the only way to stop Python; the next call starts a fresh worker (about the cold time
  without the browser's first download, which it keeps in its cache).
