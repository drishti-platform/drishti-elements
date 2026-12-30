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
"""drishti-analytics (preview) in a real browser, against its harness (elements/drishti-analytics/drishti_harness.html), static files only. This one
run is also SP-2 for the Elements side of S16: it reports whether each browser accepts the worker policy, the kernel's compile and first-call times,
the put and plan timings over 1 000 000 rows x 8 columns, and the worker's ledger (listed in the report, not blocking: speed-tests-not-blocking).

Cases: `worker` (page policy strict plus 'wasm-unsafe-eval' for the page's bits check; the worker file served with
default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src the static files): the vendored kernel's bits equal kernel.bits.json on the page,
every plan of the harness is answered (sorts, two filters and the pivot included), the caps refused in words, a
pivot binding answers over the million rows (P9, timed), a restart brings back a load() table and loses the other (AN-410), the grid source equals memorySource where answered; `workers-forbidden` (the page
forbids workers): the runner says unavailable; `wasm-refused` (the worker's policy lacks 'wasm-unsafe-eval'): a table is refused AN-503 in words.
Run per engine (DRISHTI_BROWSER=chromium, chrome, firefox); DRISHTI_SP2_OUT names a file the harness's figures are appended to."""
import json
import os
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://analytics.test"
PAGE = "/elements/drishti-analytics/drishti_harness.html"
WORKER = "/elements/drishti-analytics/drishti_analytics-worker.js"
PAGE_POLICY = ("default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; "
               "require-trusted-types-for 'script'; trusted-types drishti-elements")
WORKER_POLICY = f"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src {ORIGIN}/elements/ {ORIGIN}/vendor/"
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".mjs": "application/javascript",
         ".json": "application/json", ".wasm": "application/wasm"}
READY = "() => window.__harness && window.__harness.ready"


def router(fetched, page_policy, worker_policy):
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0]
        f = STATIC / path[1:] if path.startswith("/") else None
        if f and f.is_file():
            fetched.append(path)
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers["content-security-policy"] = page_policy
            if path == WORKER:
                headers["content-security-policy"] = worker_policy
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")
    return route


@pytest.mark.parametrize("case", ["worker", "workers-forbidden", "wasm-refused"])
def test_analytics_harness_under_the_worker_policy(browsers, case):
    fetched = []
    page_policy = PAGE_POLICY + ("; worker-src 'none'" if case == "workers-forbidden" else "")
    worker_policy = WORKER_POLICY.replace(" 'wasm-unsafe-eval'", "") if case == "wasm-refused" else WORKER_POLICY

    async def go():
        async with browsers.page(1200, 800, route=router(fetched, page_policy, worker_policy)) as pg:
            await pg.goto(ORIGIN + PAGE + ("?bits=1" if case == "worker" else "?rows=20000"))
            await pg.wait_for_function(READY, timeout=240000)
            h = await pg.evaluate("() => window.__harness")
            assert h["error"] is None, h["error"]
            out = os.environ.get("DRISHTI_SP2_OUT")
            if out:
                with open(out, "a", encoding="utf-8") as fh:
                    fh.write(json.dumps({"case": case, "engine": os.environ.get("DRISHTI_BROWSER", "chromium"), "harness": h}) + "\n")
            if case == "workers-forbidden":
                assert h["unavailable"] is not None and (h["unavailable"]["state"] == "unavailable" or h["unavailable"]["code"] == "AN-503"), h
                return
            if case == "wasm-refused":
                assert h["unavailable"] and h["unavailable"]["code"] == "AN-503" and "wasm-unsafe-eval" in h["unavailable"]["words"], h
                return
            assert h["state"] == "ready", h
            assert h["bits"]["cases"] > 1000 and h["bits"]["mismatches"] == [], h["bits"]
            assert h["wasm"] == h["bits"]["wasm"]
            assert h["put"]["rows"] == 1000000, h["put"]
            assert all(p["ok"] for p in h["plans"]), h["plans"]
            assert h["pivot"]["code"] is None and h["pivot"]["cells"] > 0, h["pivot"]       # P9: the pivot binding over 1M rows (its time listed)
            assert h["caps"]["code"] == "AN-413" and "1000" in h["caps"]["words"], h["caps"]
            assert h["restart"] == {"back": 6, "gone": "AN-410"}, h["restart"]
            for m in h["mapping"]:
                assert m["same"] is True, m
            assert h["ledger"] > 0
            assert WORKER in fetched and "/elements/drishti-analytics/kernel/drishti_kernel.wasm" in fetched, fetched
            assert not [f for f in fetched if f.endswith(" 404")], fetched
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=300)
