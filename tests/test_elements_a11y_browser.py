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

"""axe-core (vendored under vendor/axe-core, tests only) on every gallery page: each playground demo, the documentation mode, and the
libraries, reference, host example and minimal pages. It checks the rules tagged WCAG 2.0, 2.1 and 2.2, levels A and AA; what a tool cannot
decide (axe's "incomplete") and everything that needs a person are not covered (docs/ACCESSIBILITY.md)."""
import pytest

from test_elements_gallery_browser import ORIGIN, SHARDS, audited, part, run as gallery

pytestmark = pytest.mark.spread

AXE = "/vendor/axe-core/axe.min.js"
#: not reported: the code editor's own scroll box (keyboard users scroll it with the cursor in its text area, which axe does not see as inside it)
EXCLUDE = ".CodeMirror-scroll"
RUN = """async (skip) => (await axe.run({ exclude: [[skip]] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }))
  .violations.map((v) => v.id + ' (' + v.impact + '): ' + v.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + n.html.slice(0, 110) + ' :: ' + ((n.any[0] || n.all[0] || n.none[0] || {}).message || '')).join(' | '))"""


DROP_AXE_CSP = ("() => new Promise((r) => setTimeout(r, 50)).then(() => { if (window.__csp) { window.__csp = window.__csp.filter((v) => v.indexOf('/vendor/axe-core/') < 0); } })")


async def checked(pg, page_name, found):
    if not await pg.evaluate("() => !!window.axe"):
        await pg.add_script_tag(url=ORIGIN + AXE)
    found.extend(f"{page_name}: {v}" for v in await pg.evaluate(RUN, EXCLUDE))
    # axe (a test tool, never shipped) writes inline styles while it measures; the strict-CSP guard of run() is about the gallery's own code,
    # so only the reports whose source is axe itself are dropped
    await pg.evaluate(DROP_AXE_CSP)


@pytest.mark.parametrize("k", range(SHARDS))
@pytest.mark.parametrize("theme", ["terminal", "simple"])
def test_every_playground_demo_passes_axe(browsers, theme, k):
    async def body(pg):
        found = []
        await pg.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", theme)
        for demo in part(await pg.evaluate("() => window.__gallery.demos.map((d) => d.id)"), k):
            await pg.click(f".gx-nav-item[data-c='{demo}']")
            await audited(pg, demo)
            await checked(pg, demo, found)
        assert found == [], "\n".join(found)
    gallery(browsers, body)


@pytest.mark.parametrize("page", ["drishti_libraries.html", "drishti_reference.html", "drishti_host_example.html", "drishti_minimal.html"])
def test_every_other_gallery_page_passes_axe(browsers, page):
    from test_elements_gallery_browser import router

    async def go():
        async with browsers.page(1280, 900, route=router([])) as pg:
            await pg.goto(ORIGIN + "/gallery/" + page)
            await pg.wait_for_load_state("networkidle")
            found = []
            await checked(pg, page, found)
            assert found == [], "\n".join(found)
    browsers.run(go(), timeout=120)
