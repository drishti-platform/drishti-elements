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
"""A pivot with row groups (the pack Sutra examples/pivot-row-groups, captured from the console's preview) draws its cells at a phone's
width and at a desktop's. The makers part draws a pivot after the painter's own first paint: until then the panel body says aria-busy (what
a reader that waits for the view to settle waits on) and it emits "drawn" when the cells are there; Drishti's render parity test read the
view in that gap and found none of them (docs/plans/RENDERER_PARITY_GAPS.md)."""
import json
from pathlib import Path

import pytest
from test_views_browser import ev, run

pytestmark = pytest.mark.spread

VIEW = json.loads((Path(__file__).parent / "support" / "pivot_row_groups_view.json").read_text(encoding="utf-8"))
BUSY = "R.querySelectorAll('.dv-panel-b[aria-busy=true]').length"


@pytest.mark.parametrize("width", [390, 1280])
def test_a_pivot_is_busy_until_the_makers_part_has_drawn_its_cells(browsers, width):
    async def body(pg):
        bad = await pg.evaluate("""(v) => new Promise((done) => { const H = window.__harness, got = (window.__drawn = []), bad = [];
          H.paint(v); H.handle.on('drawn', (e) => got.push(e.detail.panel));
          const R = document.getElementById('hx-view').shadowRoot;
          const look = () => {                                      // every frame: a pivot panel with no table yet says it is busy
            R.querySelectorAll('.dv-panel[data-panel]').forEach((p) => { const b = p.querySelector('.dv-panel-b');
              if (b && !b.querySelector('table') && b.getAttribute('aria-busy') !== 'true' && !p.querySelector('.dv-denied-why')) { bad.push(p.dataset.panel); } });
            if (got.length >= 3) { done(bad); } else { requestAnimationFrame(look); } };
          look(); })""", VIEW)
        assert bad == [], "a pivot with no cells yet is not marked busy: %s" % bad
        assert await ev(pg, BUSY) == 0
        for _ in range(10):                                        # the groups' leaf rows are a twisty away
            await pg.evaluate("() => [...document.getElementById('hx-view').shadowRoot.querySelectorAll('.dv-twisty[aria-expanded=false]')].forEach((b) => b.click())")
        texts = await ev(pg, "[...R.querySelectorAll('.dv-pivot td')].map((c) => c.textContent)")
        assert "274.9k" in texts and "\u221241.3k" in texts and len(texts) >= 17 * 2
    run(browsers, body, "view=V001", width=width)


def test_a_nested_pivot_opens_and_closes_all_and_lays_out_as_a_table(browsers):
    """The reader's own tools on the server's rows (gap E): open all, close all, stepped or tabular (a column per level); nothing is recomputed."""
    async def body(pg):
        await pg.evaluate("(v) => window.__harness.paint(v)", VIEW)
        await pg.wait_for_function("() => document.getElementById('hx-view').shadowRoot.querySelector('.dv-pivot-tools')", timeout=60000)
        click = "(i) => document.getElementById('hx-view').shadowRoot.querySelector('[data-panel=nested] .dv-pivot-tools').children[i].click()"
        await pg.evaluate(click, 0)                                # open all
        assert await ev(pg, "R.querySelectorAll('[data-panel=nested] .dv-twisty[aria-expanded=false]').length") == 0
        rows_open = await ev(pg, "R.querySelectorAll('[data-panel=nested] tbody tr').length")
        await pg.evaluate(click, 1)                                # close all
        assert await ev(pg, "R.querySelectorAll('[data-panel=nested] .dv-twisty[aria-expanded=true]').length") == 0
        assert await ev(pg, "R.querySelectorAll('[data-panel=nested] tbody tr').length") < rows_open
        await pg.evaluate(click, 0)
        await pg.evaluate(click, 3)                                # tabular: one heading per level
        heads = await ev(pg, "R.querySelector('[data-panel=nested] thead tr:last-child').querySelectorAll('th').length")
        await pg.evaluate(click, 2)                                # stepped again
        assert heads > await ev(pg, "R.querySelector('[data-panel=nested] thead tr:last-child').querySelectorAll('th').length")
    run(browsers, body, "view=V001")
