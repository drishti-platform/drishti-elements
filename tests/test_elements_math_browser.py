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
"""drishti-math in a real browser, against its harness (elements/drishti-math/drishti_harness.html), served under the strict CSP of the other
browser tests plus Trusted Types: the same answers from the maths worker and from the page's thread, a refusal arriving as a MathError, the
preview marker drawn; with ?worker=false the page's thread; and with a policy that forbids workers (worker-src 'none') the same answers from the
fallback, no page error. No server: static files only."""
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://math.test"
PAGE = "/elements/drishti-math/drishti_harness.html"
STRICT = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; require-trusted-types-for 'script'; trusted-types drishti-elements"
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
READY = "() => window.__harness && window.__harness.ready"


def router(fetched, policy):
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0]
        f = STATIC / path[1:] if path.startswith("/") else None
        if f and f.is_file():
            fetched.append(path)
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers["content-security-policy"] = policy
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")
    return route


@pytest.mark.parametrize("case", ["worker", "page-thread", "workers-forbidden"])
def test_math_worker_and_fallback_give_the_same_answers_under_a_strict_policy(browsers, case):
    fetched = []
    policy = STRICT + ("; worker-src 'none'" if case == "workers-forbidden" else "")

    async def go():
        async with browsers.page(1000, 700, route=router(fetched, policy)) as pg:
            await pg.goto(ORIGIN + PAGE + ("?worker=false" if case == "page-thread" else ""))
            await pg.wait_for_function(READY, timeout=60000)
            h = await pg.evaluate("() => window.__harness")
            assert h["error"] is None, h["error"]
            assert h["same"], h["mismatches"]
            assert h["marked"], "the preview marker"
            worker_file = "/elements/drishti-math/drishti_math-worker.js" in fetched
            if case == "worker":
                assert h["usesWorker"] is True and worker_file, fetched
            else:
                assert h["usesWorker"] is False, h
            assert not [f for f in fetched if f.endswith(" 404")], fetched
            if case != "workers-forbidden":
                assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)

