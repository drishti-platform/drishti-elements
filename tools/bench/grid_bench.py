#!/usr/bin/env python3
# Drishti Elements
#
# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
# All rights reserved.
#
# PROPRIETARY.
#
# This file is the proprietary property of Ashutosh Sinha.
# Copying, use, modification or distribution of this file, via any medium,
# is not permitted except with the express prior written permission of the
# copyright holder.
#
# See the LICENSE file in the root of this repository.
"""The grid benchmark runner (docs/BENCHMARK.md, section "Grid"):

    python3 tools/bench/grid_bench.py --sizes 100000,1000000 --out ~/drishti-bench-scratch/elements-grid-bench/results/<label>.json \
        [--against ~/drishti-bench-scratch/elements-grid-bench/third-party/ag-grid-community-36.3.0] [--rows views|objects|columnar] [--repeats 5]

Playwright with the pinned Chromium, one page at a time, the page elements/drishti-grid-view/drishti_bench.html (the grid built through the public
Grid API only). Data: the files of tools/bench/gen_rows.mjs (default ~/drishti-bench-scratch/elements-grid-bench/data); nothing is written
into the repository. --against names a folder holding an AG Grid Community build (ag-grid-community.min.js + its package.json), which the
runner serves to the page from disk: it is never part of this repository or of a test that gates, and its version and licence are written
into the results. Each step runs --repeats times and reports the median in ms and as a ratio to the page's calibration loop. Refuses to run
while an i9d drill or rehearsal is active (systemctl --user). One 1M run at a time: start it through ~/.cache/drishti-lanes/heavy.sh."""
import argparse
import json
import mimetypes
import os
import statistics
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRATCH = Path.home() / "drishti-bench-scratch" / "elements-grid-bench"
PAGE = "/elements/drishti-grid-view/drishti_bench.html"
STEPS = ["sortNumber", "sortText", "sortThree", "sortClear", "filterText", "filterNumber", "filterSet50", "filterQuick", "filterClear",
         "groupOne", "groupThree", "expandAll", "groupClear"]
RESET = {"sortNumber": "sortClear", "sortText": "sortClear", "sortThree": "sortClear", "filterText": "filterClear", "filterNumber": "filterClear",
         "filterSet50": "filterClear", "filterQuick": "filterClear", "groupOne": "groupClear", "groupThree": "groupClear", "expandAll": "groupClear"}


def busy() -> list[str]:
    out = []
    for unit in ("i9d-drill", "i9d-rehearsal"):
        r = subprocess.run(["systemctl", "--user", "is-active", unit], capture_output=True, text=True)
        if r.stdout.strip() == "active":
            out.append(unit)
    return out


def machine() -> dict:
    return {"cpus": os.cpu_count(), "load": os.getloadavg(), "mem_total_gb": round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30, 1)}


class Run:
    def __init__(self, pw, against: Path | None):
        self.pw, self.against = pw, against
        self.browser = pw.chromium.launch(args=["--enable-precise-memory-info", "--js-flags=--max-old-space-size=8192"])
        self.data = Path(os.environ.get("DRISHTI_BENCH_DATA", SCRATCH / "data"))
        self.serve()

    def serve(self):
        """A local HTTP server on a free port of 127.0.0.1 (the 136 MB Arrow file is too big for a browser route's body): the repository (or --root),
        /__data/ the generated files, /__third/ the folder given to --against."""
        run = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                path = self.path.split("?")[0]
                if path.startswith("/__data/"):
                    f = run.data / path[len("/__data/"):]
                elif path.startswith("/__third/") and run.against:
                    f = run.against / path[len("/__third/"):]
                else:
                    f = ROOT / path.lstrip("/")
                if ".." in path or not f.is_file():
                    self.send_response(404)
                    self.end_headers()
                    return
                self.send_response(200)
                self.send_header("content-type", mimetypes.guess_type(str(f))[0] or "application/octet-stream")
                self.send_header("content-length", str(f.stat().st_size))
                self.end_headers()
                with open(f, "rb") as fh:
                    while chunk := fh.read(1 << 20):
                        self.wfile.write(chunk)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.origin = "http://127.0.0.1:%d" % self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def page(self, grid: str, n: int, form: str):
        ctx = self.browser.new_context(viewport={"width": 1280, "height": 720})
        pg = ctx.new_page()
        pg.set_default_timeout(900_000)
        cdp = ctx.new_cdp_session(pg)
        cdp.send("Performance.enable")
        cdp.send("Memory.getDOMCounters")
        pg.goto(f"{self.origin}{PAGE}?grid={grid}&n={n}&rows={form}")
        pg.wait_for_function("() => window.__bench && window.__bench.ready")
        return ctx, pg, cdp

    @staticmethod
    def memory(cdp) -> dict:
        cdp.send("HeapProfiler.collectGarbage")
        m = {x["name"]: x["value"] for x in cdp.send("Performance.getMetrics")["metrics"]}
        d = cdp.send("Memory.getDOMCounters")
        return {"jsHeapMB": round(m["JSHeapUsedSize"] / 2**20, 1), "domNodes": d["nodes"], "listeners": d["jsEventListeners"]}


def measure(run: Run, grid: str, n: int, form: str, repeats: int) -> dict:
    out: dict = {"grid": grid, "n": n, "rows": form, "steps": {}, "memory": {}}
    firsts = []
    for k in range(3):                                     # first paint: a fresh page each time
        ctx, pg, cdp = run.page(grid, n, form)
        load = pg.evaluate("() => window.__bench.load()")
        built = pg.evaluate("() => window.__bench.build()")
        firsts.append({"load": load, "build": built, "calib": pg.evaluate("() => window.__bench.calibrate()")})
        if k == 0:
            out["memory"]["atRest"] = run.memory(cdp)
        ctx.close()
    out["calibMs"] = statistics.median(f["calib"] for f in firsts)
    out["firstPaint"] = {"fetchMs": statistics.median(f["load"]["fetchMs"] for f in firsts), "decodeMs": statistics.median(f["load"]["decodeMs"] for f in firsts),
                         "constructToFirstRowMs": statistics.median(f["build"]["firstRowMs"] for f in firsts),
                         "pageToFirstRowMs": statistics.median(f["build"]["firstPaintPageMs"] for f in firsts)}
    ctx, pg, cdp = run.page(grid, n, form)
    pg.evaluate("() => window.__bench.load()")
    pg.evaluate("() => window.__bench.build()")
    out["calibMs"] = statistics.median([out["calibMs"], pg.evaluate("() => window.__bench.calibrate()")])
    print("   scroll", flush=True)
    scrolls = [pg.evaluate("() => window.__bench.scroll()") for _ in range(repeats)]
    for axis in ("down", "across"):
        out["scroll_" + axis] = {key: statistics.median(s[axis][key] for s in scrolls) for key in ("p50", "p95", "max", "over16", "longTasks", "dom")}
    fast = [pg.evaluate("() => window.__bench.scroll(2500, 150)") for _ in range(min(3, repeats))]    # 150 rows a frame: a fast fling
    out["scroll_fast"] = {key: statistics.median(s["down"][key] for s in fast) for key in ("p50", "p95", "max", "over16", "longTasks", "dom")}
    pg.evaluate("() => { const el = document.querySelector('.dg-scroll, .ag-body-vertical-scroll-viewport'); if (el) { el.scrollTop = 0; } }")
    out["memory"]["afterScroll"] = run.memory(cdp)
    for name in STEPS:
        if name in ("sortClear", "filterClear", "groupClear"):
            continue
        print("   step", name, flush=True)
        cal0 = pg.evaluate("() => window.__bench.calibrate()")
        first = pg.evaluate("(s) => window.__bench.step(s)", name)
        if first is None:
            out["steps"][name] = None
            continue
        times = [first]
        for _ in range(repeats - 1):
            pg.evaluate("(s) => window.__bench.step(s)", RESET[name])
            times.append(pg.evaluate("(s) => window.__bench.step(s)", name))
        pg.evaluate("(s) => window.__bench.step(s)", RESET[name])
        med = statistics.median(times)
        cal = statistics.mean([cal0, pg.evaluate("() => window.__bench.calibrate()")])      # the machine's speed around this step
        out["steps"][name] = {"ms": round(med, 1), "ratio": round(med / cal, 2), "calibMs": round(cal, 1), "all": [round(t, 1) for t in times]}
        out["memory"]["after_" + name] = run.memory(cdp)
    if grid == "drishti":
        times = []
        for _ in range(min(3, repeats)):
            times.append(pg.evaluate("() => window.__bench.step('pivot')"))
        med = statistics.median(times)
        cal = pg.evaluate("() => window.__bench.calibrate()")
        out["steps"]["pivot"] = {"ms": round(med, 1), "ratio": round(med / cal, 2), "calibMs": round(cal, 1), "all": [round(t, 1) for t in times]}
        out["memory"]["after_pivot"] = run.memory(cdp)
    ctx.close()
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--sizes", default="100000")
    ap.add_argument("--out", required=True)
    ap.add_argument("--against", help="a folder with an AG Grid Community build (outside every repository)")
    ap.add_argument("--rows", default="views", choices=["views", "objects", "columnar"])
    ap.add_argument("--repeats", type=int, default=5)
    ap.add_argument("--label", default="")
    ap.add_argument("--root", help="serve the page and the libraries from this folder (a copy of an older tag with the bench page added) instead of this checkout")
    a = ap.parse_args()
    b = busy()
    if b:
        print("refused: " + ", ".join(b) + " is active (no benchmark during a drill)", file=sys.stderr)
        return 3
    from playwright.sync_api import sync_playwright
    against = Path(a.against).expanduser() if a.against else None
    global ROOT
    if a.root:
        ROOT = Path(a.root).expanduser().resolve()
    res = {"label": a.label, "when": time.strftime("%Y-%m-%d %H:%M:%S"), "machine": machine(), "repeats": a.repeats,
           "elements": a.label or subprocess.run(["git", "describe", "--tags", "--always", "--dirty"], cwd=ROOT, capture_output=True, text=True).stdout.strip(),
           "root": str(ROOT), "runs": []}
    if against:
        pk = json.loads((against / "package.json").read_text(encoding="utf-8"))
        res["againstGrid"] = {"name": pk["name"], "version": pk["version"], "license": pk.get("license"), "path": str(against)}
    with sync_playwright() as pw:
        run = Run(pw, against)
        res["chromium"] = run.browser.version
        for n in [int(x) for x in a.sizes.split(",")]:
            for grid in ["drishti"] + (["ag"] if against else []):
                print(f"-- {grid} {n} {a.rows}", flush=True)
                res["runs"].append(measure(run, grid, n, a.rows, a.repeats))
        run.browser.close()
        run.httpd.shutdown()
    Path(a.out).expanduser().parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).expanduser().write_text(json.dumps(res, indent=1), encoding="utf-8")
    print("wrote", a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
