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

"""Every gallery example drawn alone in its example frame (gallery/drishti_example-frame.html#<id>, the frame the docs pages show), in a real
browser under the strict CSP of the gallery's static origin: it is drawn (ready, not failed), with no page error and no policy violation, its
keyboard and ARIA smoke check clean, and each event its descriptor listens to reaches its handler when the element sends it. The first example
of every demo is drawn again at phone width, right to left, and in high contrast. The examples are the descriptors of the demo files; their
five printed forms are proved in tests/elements/examples-code.test.mjs."""
import json
import os
import subprocess

import pytest

from test_elements_gallery_browser import ORIGIN, SHARDS, STATIC, part, router

pytestmark = pytest.mark.spread

FRAME = "/gallery/drishti_example-frame.html"


def examples():
    out = subprocess.run(["node", str(STATIC / "tools" / "docs" / "gallery_demos.mjs"), str(STATIC)], check=True, capture_output=True, text=True).stdout
    demos = [d for d in json.loads(out) if not d["legacy"]]
    only = [x for x in os.environ.get("DRISHTI_EXAMPLES", "").split(",") if x]      # a person's quick look at some examples; the gate runs them all
    return [(d["id"], e["id"], i == 0) for d in demos for i, e in enumerate(d["examples"]) if not only or e["id"] in only]


async def draw(browsers, eid, query="", width=1100, height=800):
    fetched = []
    async with browsers.page(width, height, route=router(fetched)) as pg:
        await pg.goto(ORIGIN + FRAME + query + "#" + eid)
        print("  opened", eid, flush=True)
        await pg.wait_for_function("() => window.__example && window.__example.status !== 'loading'", timeout=30000)
        print("  drawn", eid, flush=True)
        state = await pg.evaluate("() => { const s = window.__example; return { status: s.status, error: s.error, problems: s.problems, events: s.events, errors: s.errors }; }")
        assert state["status"] == "ready", (eid, query, state["error"], state["errors"])
        assert state["problems"] == [], (eid, query, state["problems"])
        fired = []
        for ev in state["events"] or []:
            n = await pg.evaluate("""(ev) => { const s = window.__example, el = s.mounted.element; s.firing = true; s.calls[ev.key] = 0;
                el.dispatchEvent(new CustomEvent(ev.event, { detail: {}, bubbles: true })); s.firing = false; return s.calls[ev.key]; }""", ev)
            fired.append((ev["event"], n))
        assert all(n == 1 for _, n in fired), (eid, fired)
        assert state["errors"] == [] and pg.errors == [], (eid, query, state["errors"], pg.errors)
        assert await pg.evaluate("window.__csp") == [], eid
        assert not [f for f in fetched if f.endswith(" 404")], (eid, [f for f in fetched if f.endswith(" 404")])


@pytest.mark.parametrize("k", range(SHARDS))
def test_every_example_draws_alone_in_its_frame(browsers, k):
    found = examples()
    assert len(found) >= (1 if os.environ.get("DRISHTI_EXAMPLES") else 40)

    async def body():                                                    # in SHARDS parts, as the gallery's walks (each example in one part)
        for _, eid, _first in part(found, k):
            print("example", eid, flush=True)
            await draw(browsers, eid)
    browsers.run(body(), timeout=900)


@pytest.mark.parametrize("k", range(SHARDS))
def test_the_first_example_of_every_demo_at_phone_width_right_to_left_and_in_high_contrast(browsers, k):
    found = [x for x in examples() if x[2]]

    async def body():
        for _, eid, _first in part(found, k):
            await draw(browsers, eid, "?dir=rtl&theme=contrast", width=390, height=780)
            await draw(browsers, eid, "?theme=terminal")
    browsers.run(body(), timeout=900)



def showcase_ids():
    import sys
    sys.path.insert(0, str(STATIC / "tools" / "docs"))
    import gallery_thumbs
    return list(gallery_thumbs.showcases())


def test_every_showcase_draws_full_width_and_shows_its_source(browsers):
    ids = showcase_ids()
    assert ids

    async def one(sid, query, width, height):
        fetched = []
        async with browsers.page(width, height, route=router(fetched)) as pg:
            await pg.goto(ORIGIN + "/gallery/showcase/drishti_showcase.html" + query + "#" + sid)
            await pg.wait_for_function("() => window.__showcase && window.__showcase.status !== 'loading'", timeout=30000)
            s = await pg.evaluate("() => ({ status: window.__showcase.status, error: window.__showcase.error, problems: window.__showcase.problems, errors: window.__showcase.errors })")
            assert s["status"] == "ready" and s["problems"] == [] and s["errors"] == [], (sid, query, s)
            await pg.click("[data-action=view-source]")
            whole = await pg.text_content(".sx-source .sx-code")
            # a showcase of elements binds them with the kits; one made of classes constructs them
            assert "Drishti.elements.kits.bindElement" in whole or "new Drishti.elements." in whole or "Drishti.elements.load(" in whole, sid
            await pg.click(".sx-panel [data-action=panel-source] >> nth=0")
            await pg.click(".sx-panel .sx-tab[data-tab=react] >> nth=0")
            assert ("reactKit(React)" if "bindElement" in whole else "React") in await pg.text_content(".sx-panel .sx-code >> nth=0"), sid
            assert await pg.locator(".sx-panel [data-action=open-playground]").count() == await pg.locator(".sx-panel").count()
            assert await pg.evaluate("document.scrollingElement.scrollWidth <= window.innerWidth + 1"), (sid, query, "scrolls sideways")
            assert pg.errors == [] and await pg.evaluate("window.__csp") == [], (sid, pg.errors)
            assert not [f for f in fetched if f.endswith(" 404")], (sid, [f for f in fetched if f.endswith(" 404")])

    async def body():
        for sid in ids:
            await one(sid, "", 1440, 900)
            await one(sid, "?dir=rtl&theme=contrast", 390, 800)
    browsers.run(body(), timeout=600)


def test_the_desk_showcase_joins_its_panels(browsers):
    async def body():
        fetched = []
        async with browsers.page(1440, 900, route=router(fetched)) as pg:
            await pg.goto(ORIGIN + "/gallery/showcase/drishti_showcase.html#desk")
            await pg.wait_for_function("() => window.__showcase && window.__showcase.status === 'ready'", timeout=30000)
            n = await pg.evaluate("() => document.querySelector('[data-area=trades] drishti-grid').grid.model.rowCount()")
            await pg.evaluate("() => document.querySelector('[data-area=picker] drishti-select').dispatchEvent(new CustomEvent('drishti:change', { detail: { value: 'JPY' }, bubbles: true }))")
            m = await pg.evaluate("() => document.querySelector('[data-area=trades] drishti-grid').grid.model.rowCount()")
            assert 0 < m < n, (n, m)
    browsers.run(body(), timeout=120)
