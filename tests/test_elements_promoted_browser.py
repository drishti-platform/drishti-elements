#
# Copyright © 2025-2030, Ashutosh Sinha (ajsinha@gmail.com)
# All rights reserved.
#
# Proprietary and confidential. This software and its source code are the
# property of Ashutosh Sinha. Unauthorized copying, modification, distribution
# or use of this file, via any medium, is strictly prohibited without the
# prior written permission of the copyright holder.
#
"""The stable tier's gate for a library made stable from preview (docs/POLICY.md): every example of its gallery pages runs, and each of its
components passes axe, mirrors right to left and fits a phone. One test of each kind per library, over the gallery's own demos."""
import pytest

from test_elements_a11y_browser import checked
from test_elements_gallery_browser import audited, frames, run as gallery

pytestmark = pytest.mark.spread

#: the libraries that run the gate: those made stable from preview (each also a row of STABLE_GATE in test_elements_policy.py) and those on the way
LIBS = ["drishti-data-rdp", "drishti-designer", "drishti-designer-graph", "drishti-designer-rules",
        "drishti-events-agui", "drishti-events-mock", "drishti-inputs-runs", "drishti-linked",
        "drishti-linked-brush", "drishti-linked-chips", "drishti-linked-live", "drishti-locale-hi",
        "drishti-math", "drishti-math-finance", "drishti-sandbox", "drishti-tree-compare",
        "drishti-views-drag"]

DEMOS = "(lib) => window.__gallery.demos.filter((d) => d.library === lib).map((d) => ({ id: d.id, n: (d.examples || [1]).length }))"
#: how far the page scrolls sideways, and the direction the stage is laid out in
WIDE = "() => [document.documentElement.scrollWidth - window.innerWidth, getComputedStyle(document.querySelector('.gx-stage')).direction]"


async def each(pg, lib, body):
    demos = await pg.evaluate(DEMOS, lib)
    assert demos, lib + " has no page in the gallery"
    for d in demos:
        if await pg.get_attribute(f".gx-nav-item[data-c='{d['id']}']", "aria-current") != "page":
            await pg.click(f".gx-nav-item[data-c='{d['id']}']")
        await body(d)


@pytest.mark.parametrize("lib", LIBS)
def test_every_example_runs(browsers, lib):
    async def body(pg):
        async def one(d):
            await pg.wait_for_selector(".gx-example")
            await pg.wait_for_function("() => !document.querySelector('.drishti-state-loading:not([hidden])')")
            await frames(pg)
            assert await pg.locator(".gx-example .gx-stage").count() == d["n"], d["id"]
            assert await pg.locator(".gx-error").count() == 0, (d["id"], await pg.locator(".gx-error").all_text_contents())
        await each(pg, lib, one)
    gallery(browsers, body, "#mode=docs&c=pivot")


@pytest.mark.parametrize("lib", LIBS)
def test_passes_axe(browsers, lib):
    async def body(pg):
        found = []

        async def one(d):
            await audited(pg, d["id"])
            await checked(pg, d["id"], found)
        await each(pg, lib, one)
        assert found == [], "\n".join(found)
    gallery(browsers, body)


@pytest.mark.parametrize("lib", LIBS)
def test_mirrors_right_to_left(browsers, lib):
    async def body(pg):
        await pg.evaluate("() => document.documentElement.setAttribute('dir', 'rtl')")

        async def one(d):
            await audited(pg, d["id"])
            await frames(pg)
            over, direction = await pg.evaluate(WIDE)
            assert (over <= 1, direction) == (True, "rtl"), (d["id"], over, direction)
        await each(pg, lib, one)
    gallery(browsers, body)


@pytest.mark.parametrize("lib", LIBS)
def test_fits_a_phone(browsers, lib):
    async def body(pg):
        async def one(d):
            await audited(pg, d["id"])
            await pg.set_viewport_size({"width": 390, "height": 800})
            await frames(pg, 4)
            over, _ = await pg.evaluate(WIDE)
            await pg.set_viewport_size({"width": 1500, "height": 1000})
            assert over <= 1, (d["id"], over)
        await each(pg, lib, one)
    gallery(browsers, body)
