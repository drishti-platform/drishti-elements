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

"""The incremental live chart in a real browser under the strict CSP (tests/support/drishti_live-chart.html): after ticks pushed in several paints, the
series the engine holds (points added at the end, the window trimmed at the front, merge mode) are exactly the series the kind's builder gives for the
same rows, and the kind's builder was never asked again for the live chart."""
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_live-chart.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = ("window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")


def router():
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0]
        f = STATIC / path[1:] if path.startswith("/") else None
        if f and f.is_file():
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers.update(HEADERS)
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        return await r.fulfill(status=404, body="")
    return route


def test_incremental_drawing_equals_a_rebuild(browsers):
    async def go():
        async with browsers.page(900, 600, route=router()) as pg:
            await pg.add_init_script(CSP_JS)
            await pg.goto(ORIGIN + PAGE)
            await pg.wait_for_function("() => window.__harness && window.__harness.ready", timeout=30000)
            assert await pg.evaluate("window.__harness.error || null") is None
            for n in (5, 20, 1, 60):                                      # the window (40) is passed on the third push
                await pg.evaluate("(n) => { window.__harness.push(n); window.__harness.flush(); }", n)
            live = await pg.evaluate("window.__harness.dataOf('live')")
            ref = await pg.evaluate("window.__harness.dataOf('ref')")
            assert len(live) == 40 and live == ref, (live[:3], ref[:3])
            stats = await pg.evaluate("window.__harness.stats()")
            assert stats["rebuilt"] == 0 and stats["incremental"] == 4, stats
            assert await pg.evaluate("window.__harness.rowsLen()") == 40
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)
