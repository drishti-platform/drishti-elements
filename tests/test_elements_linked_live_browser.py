#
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
"""The live-delta adapter in a real browser under the strict CSP, on tests/support/drishti_linked-live.html with a stand-in stream: rows pushed show in the list;
the metric is the stand-in server's count (asked again, never the browser's sum); Paused holds the list and says "N updates waiting"; resuming shows the
rows and asks once more."""

from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_linked-live.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}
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


def test_live_delta_stand_in_stream(browsers):
    async def go():
        async with browsers.page(900, 600, route=router()) as pg:
            await pg.add_init_script(CSP_JS)
            await pg.goto(ORIGIN + PAGE)
            await pg.wait_for_function("() => window.__harness && window.__harness.ready", timeout=30000)
            assert await pg.evaluate("window.__harness.error || null") is None
            items = "() => Array.from(document.querySelectorAll('#list li')).map((x) => x.textContent).join(',')"
            await pg.evaluate("window.__harness.push({upserts: [{id: 'a', version: 2, doc: {id: 'a', amt: 10}}, {id: 'c', version: 1, doc: {id: 'c', amt: 5}}], removes: ['b'], seq: 2, epoch: 1})")
            await pg.wait_for_function("() => document.querySelector('#list').textContent === 'a=10c=5'", timeout=10000)
            await pg.wait_for_function("() => document.getElementById('metric').textContent === 'server says 2 rows, total 15'", timeout=10000)
            await pg.evaluate("window.__harness.pause(true)")
            before = await pg.evaluate("window.__harness.asks")
            await pg.evaluate("window.__harness.push({upserts: [{id: 'd', version: 1, doc: {id: 'd', amt: 1}}], seq: 3, epoch: 1})")
            await pg.wait_for_function("() => document.querySelector('#status [role=status]').textContent === '1 update waiting'", timeout=10000)
            await pg.wait_for_timeout(400)
            assert await pg.evaluate(items) == "a=10,c=5" and await pg.evaluate("window.__harness.asks") == before
            await pg.evaluate("window.__harness.pause(false)")
            await pg.wait_for_function("() => document.querySelector('#list').textContent === 'a=10c=5d=1'", timeout=10000)
            await pg.wait_for_function("() => document.getElementById('metric').textContent === 'server says 3 rows, total 16'", timeout=10000)
            assert await pg.evaluate("document.querySelector('#status [role=status]').hidden") is True
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)
