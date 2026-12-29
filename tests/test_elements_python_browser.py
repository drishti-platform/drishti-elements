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
"""drishti-python (preview) in a real browser (Chromium, Firefox, WebKit by DRISHTI_BROWSER_ENGINE), against its harness
(elements/drishti-python/drishti_harness.html) and the installed runtime (target/pyodide/<version>, or DRISHTI_PYODIDE_DIR), on a made-up
origin. The page is served under the strict policy plus Trusted Types and worker-src 'self', with no 'wasm-unsafe-eval' and no 'unsafe-eval':
the page itself cannot compile WebAssembly. Only the worker's response carries the host's worker policy (Calc's: script-src 'self'
'wasm-unsafe-eval', connect-src naming the static files and the runtime). Proved: start, the sample functions (a quantile equal to
drishti-math's twin, a SciPy fit), typed arrays copied and moved, a Python error, a timeout that ends the worker and the restart, a cancelled
queued call, idle shutdown, 'unavailable' when the runtime is not there; no request leaves the origin. The start-up times are printed (the
build-step-1 measurements, docs/BENCHMARK.md). A missing runtime FAILS (python3 tools/elements/python_runtime.py)."""
import json
import os
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
RUNTIME = Path(os.environ.get("DRISHTI_PYODIDE_DIR") or STATIC / "target" / "pyodide" / "314.0.7")
ORIGIN = "http://py.test"
PAGE = "/elements/drishti-python/drishti_harness.html"
WORKER = "/elements/drishti-python/drishti_python-worker.js"
PAGE_CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; worker-src 'self'; connect-src 'self'; "
            "require-trusted-types-for 'script'; trusted-types drishti-elements")
WORKER_CSP = f"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src {ORIGIN}/tests/ {ORIGIN}/pyodide/"
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".mjs": "application/javascript",
         ".json": "application/json", ".wasm": "application/wasm", ".py": "text/plain; charset=utf-8", ".zip": "application/zip",
         ".whl": "application/zip"}
READY = "() => window.__harness && window.__harness.ready"


def router(fetched, outside, served):
    async def route(r):
        url = r.request.url
        if not url.startswith(ORIGIN + "/"):
            outside.append(url)
            return await r.abort()
        path = url[len(ORIGIN):].split("?")[0]
        if path.startswith("/pyodide/314.0.7/"):
            f = RUNTIME / path[len("/pyodide/314.0.7/"):]
        elif path.startswith("/tests/elements/python-functions/") or not path.startswith("/tests/"):
            f = STATIC / path[1:]
        else:
            f = None
        if f and f.is_file() and ".." not in path:
            fetched.append(path)
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers["content-security-policy"] = PAGE_CSP
            elif path == WORKER:
                headers["content-security-policy"] = WORKER_CSP
            served[path] = headers.get("content-security-policy", "")
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")
    return route


def test_the_python_runner_in_a_real_browser_under_a_strict_page_policy(browsers):
    assert (RUNTIME / "pyodide.asm.wasm").is_file(), f"no Pyodide runtime in {RUNTIME}: python3 tools/elements/python_runtime.py"
    fetched, outside, served = [], [], {}

    async def go():
        async with browsers.page(1000, 700, route=router(fetched, outside, served)) as pg:
            await pg.goto(ORIGIN + PAGE)
            try:
                await pg.wait_for_function(READY, timeout=300000, polling=500)
            except Exception as e:  # noqa: BLE001 - say how far the harness came, then fail
                partial = await pg.evaluate("() => window.__harness")
                raise AssertionError(f"the harness did not finish: {json.dumps(partial)[:3000]}; last requests {fetched[-8:]}; errors {pg.errors}") from e
            h = await pg.evaluate("() => window.__harness")
            csp = await pg.evaluate("() => window.__csp")
            return h, csp, pg.errors

    h, csp, errors = browsers.run(go(), timeout=360)
    print("drishti-python harness (" + os.environ.get("DRISHTI_BROWSER_ENGINE", "chromium") + "): " + json.dumps(h["times"]))
    assert h["error"] is None, h["error"]
    failed = {k: v for k, v in h["checks"].items() if v is not True}
    assert not failed, failed
    assert len(h["checks"]) >= 12, h["checks"]
    assert h["runtime"] == "314.0.7"
    assert h["pageWasm"].startswith("refused"), "the page itself must not compile WebAssembly: " + h["pageWasm"]
    assert "wasm" not in PAGE_CSP and "unsafe-eval" not in PAGE_CSP
    assert [p for p, c in served.items() if "wasm-unsafe-eval" in c] == [WORKER], served
    assert outside == [], "no request leaves the origin: " + repr(outside)
    assert "/pyodide/314.0.7/pyodide.asm.wasm" in fetched and "/tests/elements/python-functions/gamma_fit.py" in fetched, fetched
    assert not [f for f in fetched if f.endswith(" 404") and "/no-runtime-here/" not in f], fetched
    assert not any("micropip" in f for f in fetched)
    assert errors == [], errors
    assert [c for c in csp if "wasm" not in c] == [], csp       # the one expected report: the page's own compile attempt
