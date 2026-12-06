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

**Method.** `tools/bench/gen_rows.mjs` writes the same seeded rows for every run and every grid (20 columns: 4 low-cardinality text, 2 ids, 3 dates, 10 numbers of which two hold nulls, 1 boolean; 100,000 and 1,000,000 rows as an Arrow file, 100,000 also as JSON). The page `elements/drishti-grid/drishti_bench.html` builds a grid through the public `Grid` API only and `tools/bench/grid_bench.py` drives it with Playwright and the pinned Chromium, one page at a time. First paint is the median of three fresh pages; every other step runs five times and reports the median, in milliseconds and as a ratio to a calibration loop run in the same page (a fixed amount of plain arithmetic, about 40 ms on the machine below), so a slower machine moves the milliseconds and not the ratios. A step is the call to the rows redrawn, two animation frames after the work, so a figure under 70 ms is one or two frames. Scroll is scripted: 24 rows a frame for 2.5 s down, then 2.5 s across; "fast" is 150 rows a frame; frame times come from `requestAnimationFrame`. Memory is Chromium's JS heap after a forced collection; the Arrow bytes (136 MB at 1,000,000 rows) live outside the JS heap and are not in that figure. Both grids are given the same rows: row views over the Arrow columns, as `arrowSource` gives them (`rows=views`).

**Machine.** 24 CPUs, 61 GB, Chromium 156.0.8078.4, run alone on the machine (no drill, one run at a time through `heavy.sh`).

**Comparison.** AG Grid Community 36.3.0 (licence MIT), downloaded once for this benchmark into `~/drishti-bench-scratch/elements-grid-bench/third-party/` and used only there: it is outside every repository, never vendored, committed or shipped, and no test that gates uses it. The runner loads it only when `--against <folder>` is given. Community has no row grouping, pivot or set filter, so those cells say n/a. AG Grid Enterprise is under a commercial licence and is not benchmarked. The figures stay internal.

### Baseline: Elements 3.6.0

**100,000 rows.**

| Measure | Drishti 3.6.0 | AG Grid Community 36.3.0 |
|---|---|---|
| Decode the Arrow file to rows | 147 ms | 187 ms |
| Construct to first row drawn | 113 ms | 296 ms |
| Page start to first row drawn | 346 ms | 567 ms |
| Scroll down, p95 frame | 16.8 ms (1% of frames over 16.7) | 33.4 ms (30% of frames over 16.7) |
| Scroll across, p95 frame | 16.8 ms (0% of frames over 16.7) | 16.7 ms (1% of frames over 16.7) |
| Fast scroll, p95 frame | 33.4 ms (32% of frames over 16.7) | 50.0 ms (63% of frames over 16.7) |
| Sort one number column | 98 ms (2.72) | 302 ms (5.56) |
| Sort one text column | 98 ms (2.7) | 231 ms (4.25) |
| Sort three keys | 115 ms (3.18) | 542 ms (9.96) |
| Filter: text contains | 64 ms (1.79) | 111 ms (2.05) |
| Filter: number between | 65 ms (1.8) | 90 ms (1.65) |
| Filter: set of 50 members | 281 ms (7.78) | n/a |
| Quick filter, two words | 413 ms (11.44) | 328 ms (6.03) |
| Group one level, sums | 98 ms (2.71) | n/a |
| Group three levels, sums | 430 ms (11.93) | n/a |
| Expand all | 64 ms (1.79) | n/a |
| Pivot 2 x 1 x 2 | 498 ms (13.79) | n/a |
| JS heap at rest, after a collection | 21.4 MB | 45.0 MB |
| DOM nodes after a scroll | 1376 | 2368 |

**1,000,000 rows.**

| Measure | Drishti 3.6.0 | AG Grid Community 36.3.0 |
|---|---|---|
| Decode the Arrow file to rows | 1,458 ms | 1,412 ms |
| Construct to first row drawn | 599 ms | 1,366 ms |
| Page start to first row drawn | 2,291 ms | 3,028 ms |
| Scroll down, p95 frame | 16.8 ms (5% of frames over 16.7) | 33.4 ms (27% of frames over 16.7) |
| Scroll across, p95 frame | 16.8 ms (0% of frames over 16.7) | 16.7 ms (1% of frames over 16.7) |
| Fast scroll, p95 frame | 16.8 ms (3% of frames over 16.7) | 50.0 ms (53% of frames over 16.7) |
| Sort one number column | 547 ms (13.0) | 4,242 ms (95.77) |
| Sort one text column | 365 ms (8.68) | 1,708 ms (38.56) |
| Sort three keys | 815 ms (19.38) | 8,751 ms (197.54) |
| Filter: text contains | 213 ms (5.07) | 379 ms (8.56) |
| Filter: number between | 131 ms (3.12) | 293 ms (6.6) |
| Filter: set of 50 members | 1,563 ms (37.17) | n/a |
| Quick filter, two words | 3,080 ms (73.26) | 2,761 ms (62.32) |
| Group one level, sums | 630 ms (14.99) | n/a |
| Group three levels, sums | 5,581 ms (132.72) | n/a |
| Expand all | 63 ms (1.49) | n/a |
| Pivot 2 x 1 x 2 | 2,701 ms (64.23) | n/a |
| JS heap at rest, after a collection | 184.8 MB | 383.7 MB |
| DOM nodes after a scroll | 2495 | 2368 |

**Reading the baseline.** At 100,000 rows both grids hold 60 frames a second at a steady scroll; Drishti's sorts and filters are well under AG Grid Community's (a two-word quick filter is the exception: 413 ms against 328 ms). At 1,000,000 rows Drishti sorts in under a second (AG Grid Community: 1.7 to 8.8 s) and filters a number or a text in about 0.2 s, but a set filter (1.6 s), a two-word quick filter (3.1 s), grouping three levels (5.6 s) and a pivot (2.7 s) are the figures the track sets out to lower (E04 to E11). The body is cleared and drawn again on every paint, which shows as 5% of frames over budget at a steady scroll and 32% at 100,000 rows on a fast fling (E03).

The raw results (every repeat, the memory after every step) are kept with the data in `~/drishti-bench-scratch/elements-grid-bench/results/`; none is committed. Run it again with:

```
node tools/bench/gen_rows.mjs <data folder> 100000 1000000
python3 tools/bench/grid_bench.py --sizes 100000,1000000 --out <results>.json [--against <AG Grid Community folder>] [--root <older tree>]
```

(`DRISHTI_BENCH_DATA` names the data folder; a 1,000,000-row run holds over 1 GB in the page: start it through `~/.cache/drishti-lanes/heavy.sh`, never during a drill; the runner refuses to start while `i9d-drill` or `i9d-rehearsal` is active.)

### After E03 (the recycled body) and E04 (the columnar row model)

Three runs of the same runner on the same machine within half an hour (`--rows views` on the sync-1 tree, `--rows views` with the E03 body, `--rows columnar` on the current tree), three repeats each, while other lanes held the machine at a load average of 14 to 16 on 24 CPUs. Times and frame shares are therefore **not** comparable with the baseline above (run alone), and the scroll rows below are not conclusive; the memory and the algorithmic rows (filters, set filter, grouping) are.

| Measure, 1,000,000 rows | sync 1 (views) | E03 body (views) | E04 columnar |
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

At 100,000 rows the columnar heap is 6.0 MB against 21.5 MB. Open items the runs show: the E03 body is not faster on the fast fling (every row of every frame is new there, so patching a cell costs about what making one does; the gain is in a steady scroll, where the rows still in view are kept); a columnar sort of a number column is slower than the client model's on the page's thread (the comparator reads typed keys, but the kernel sort is E05's work, in a worker); the frame's encoding adds to the decode.

### Repeatability (100,000 rows, two runs of Elements 3.6.0)

Each step's ratio uses a calibration measured around that step. The machine is shared with other builders (load average about 10 on 24 CPUs during these runs), so heavy steps vary: the median disagreement between the two runs is 12% and the worst 57%; the acceptance bar of 10% on every ratio is **not met** on a shared machine, and the milliseconds of steps of one or two frames (a filter, an expand) agree to a frame. Milestone comparisons are made between runs on a quiet machine, on the medians in the raw files, and read together with this spread.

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

### After E05, E06 and E08 (the worker, the stream, the pager)

What the tests (not the runner) show on the benchmark page's synthetic data, which any machine can make (`?synthetic=1`, 20 columns from typed arrays):

* **A sort does not block the page.** At 1,000,000 rows with the data worker, a sort of a number column, a sort of a text column, a numeric filter and a two-level grouping each leave no gap between two animation frames longer than 50 ms times the machine's calibration ratio (`tests/test_elements_grid_scale_browser.py`, the third test; the same steps on the page's thread are the old behaviour).
* **Same answers with the worker on and off.** At 200,000 rows a sort, a filter, a quick filter, a two-level grouping and an expanded grouping give the same rows and the same counts and figures in the worker and on the page (the Node suite also compares both with the client model, group figures to the bit).
* **First rows before the last batch.** A throttled stream of 30,000 rows in 60 chunks draws its first rows after a handful of chunks and the grid scrolls to row 200 while it loads.

The runner's 100,000 and 1,000,000 row runs of the worker form (`--rows columnar`) against the 3.6.0 baseline above are **not recorded here yet**: the owner put the i9e drill first and the machine is shared, so they follow it (one heavy run at a time, through `heavy.sh`, the calibration ratio beside every figure).

