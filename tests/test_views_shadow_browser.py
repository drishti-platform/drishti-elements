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

"""The measured renderer differences of the console's real-shadow comparison (i9d): what a reader of the page finds in the painter's drawing that
the server-drawn page has: no heading for a panel without a title, the empty table's column headers, the controls' kinds, the dense table, the
disabled reasons and buttons of actions and alerts, the group headings, the chart words and the provenance links. Each in the light and the dark theme."""
import pytest
from test_views_browser import ev, frame, run
from test_views_outline_browser import OUTLINE, kv, panel, paint, table

pytestmark = pytest.mark.spread
THEMES = ["light", "terminal"]


@pytest.mark.parametrize("theme", THEMES)
def test_a_panel_without_a_title_has_no_heading_but_keeps_its_name(browsers, theme):
    async def body(pg):
        await paint(pg, [kv("named"), kv("bare", title=""), table("t")], None, None)
        out = await ev(pg, OUTLINE)
        assert [h[1] for h in out if h[0] == 3] == ["named", "t"], out
        assert await ev(pg, "(() => { const p = R.querySelector('[data-panel=bare]'), n = R.getElementById(p.getAttribute('aria-labelledby')); return [p.getAttribute('role'), n.hidden, n.localName, n.textContent]; })()") == ["group", True, "span", "bare"]
        await paint(pg, [kv("bare", title="Now named")])                                 # painted again with a title, it is a heading
        assert [3, "Now named"] in await ev(pg, OUTLINE)
    run(browsers, body, "view=V001&theme=" + theme)
