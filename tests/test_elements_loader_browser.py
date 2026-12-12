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
"""The loader in a browser (3.7.0, M14), on the minimal page under the strict content security policy:

* FETCH TOGETHER, RUN IN ORDER: under a throttled network where the libraries a library requires answer LAST, every file of the closure is
  on the wire together (the peak of requests in flight is the closure), each file is asked for once, the libraries still run in dependency
  order, and the page is ready sooner than the files one after another could have made it (the speed budget: not more than the slowest answer
  plus a margin, which is less than the sum of the answers);
* MODULE MODE: ``mode=module`` imports the library's entry module and its requirements' (no bundle is fetched), and ``styles=none`` adds no sheet
  to the page, ``styles=link`` does."""
import asyncio
import sys
import time
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_elements_minimal_browser as mini  # noqa: E402

ORIGIN, PAGE, ROOT = mini.ORIGIN, mini.PAGE, mini.ROOT
DELAY = 0.6        # seconds: the answer of the file that comes last


def throttled(fetched, flight, delays):
    """A router that holds each bundle in ``delays`` back by its time (the others answer at once), counting what is in flight."""
    plain = mini.router(fetched)

    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0]
        if path in delays:
            flight["now"] += 1
            flight["peak"] = max(flight["peak"], flight["now"])
            await asyncio.sleep(delays[path])
            flight["now"] -= 1
        return await plain(r)
    return route


def test_a_closure_is_fetched_together_and_runs_in_dependency_order_under_a_throttled_network(browsers):
    lib = "drishti-grid-view"
    chain = [n for n in mini.closure(lib) if n != mini.KERNEL]
    paths = [mini.bundle(n) for n in chain]
    assert len(paths) >= 4, chain
    # the first (deepest) library answers last, the last one first: the network would run them in the reverse order
    delays = {p: DELAY * (len(paths) - i) / len(paths) for i, p in enumerate(paths)}
    fetched, flight, console = [], {"now": 0, "peak": 0}, []

    async def go():
        async with browsers.page(1000, 700, route=throttled(fetched, flight, delays)) as pg:
            pg.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
            t0 = time.monotonic()
            await pg.goto(f"{ORIGIN}{PAGE}?lib={lib}")
            await pg.wait_for_function("() => window.__minimal && window.__minimal.state !== 'loading'", timeout=30000)
            took = time.monotonic() - t0
            return await pg.evaluate("() => window.__minimal"), took, list(pg.errors)
    report, took, errors = browsers.run(go(), timeout=90)
    assert report["state"] == "ready" and errors == [] and console == [], (report["error"], errors, console)
    assert flight["peak"] == len(paths), f"the closure ({len(paths)} bundles) is on the wire together, not one after another: peak {flight['peak']}"
    ran = [n for n in report["order"] if n in chain]
    want = [n for n in mini.registered(lib) if n in chain]
    assert ran == want, f"the libraries ran in the order {ran}, not the order they require each other {want}"
    asked = [f for f in fetched if not f.endswith(" 404")]
    assert sorted(asked) == sorted(set(asked)), "a file is asked for once: " + str([f for f in set(asked) if asked.count(f) > 1])
    assert set(asked) == mini.expected_requests(lib)
    sequential = sum(delays.values())
    assert took < sequential, f"ready in {took:.2f}s: no better than one file after another ({sequential:.2f}s of answers)"


def open_mode(browsers, lib, query):
    fetched, console = [], []

    async def go():
        async with browsers.page(1000, 700, route=mini.router(fetched)) as pg:
            pg.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
            await pg.goto(f"{ORIGIN}{PAGE}?lib={lib}&{query}")
            await pg.wait_for_function("() => window.__minimal && window.__minimal.state !== 'loading'", timeout=30000)
            return await pg.evaluate("() => ({ report: window.__minimal, csp: window.__csp, links: [...document.querySelectorAll('link[data-drishti-elements]')].map((l) => l.getAttribute('href').split('?')[0]) })"), list(pg.errors)
    got, errors = browsers.run(go(), timeout=90)
    return got, errors, fetched, console


def test_module_mode_imports_the_entry_modules_and_styles_none_adds_no_sheet(browsers):
    got, errors, fetched, console = open_mode(browsers, "drishti-values", "mode=module&styles=none")
    assert got["report"]["state"] == "ready", got["report"]["error"]
    assert errors == [] and console == [] and got["csp"] == [], (errors, console, got["csp"])
    assert "/elements/drishti-values/src/drishti_index.js" in fetched
    assert mini.bundle("drishti-values") not in fetched, "module mode fetches the entry module, not the bundle"
    assert got["links"] == [], "styles: none adds no sheet to the page"


def test_module_mode_with_styles_link_adds_the_sheets(browsers):
    got, errors, fetched, console = open_mode(browsers, "drishti-values", "mode=module&styles=link")
    assert got["report"]["state"] == "ready", got["report"]["error"]
    assert errors == [] and console == [] and got["csp"] == [], (errors, console, got["csp"])
    want = {f"{ORIGIN}/{c}" for n in ("drishti-kernel", "drishti-values") for c in mini.LIBS[n].get("css") or []}     # the closure's sheets
    assert want and set(got["links"]) == want, got["links"]
