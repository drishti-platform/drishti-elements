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

"""Right to left beyond the grid, the reader's "more contrast" setting, and the second sample language drawn: the gallery's pages set to
dir="rtl" mirror (a switch's knob, a drawer's edge) and nothing is left hard-coded to the left; no physical left/right margin, padding,
border or text alignment is written in a stylesheet outside the grid's own right-to-left rules."""
import re
from pathlib import Path

import pytest

from test_elements_gallery_browser import run as gallery

pytestmark = pytest.mark.spread

ROOT = Path(__file__).resolve().parents[1]
PHYSICAL = re.compile(r"(?<![\w-])(?:(?:margin|padding)-(?:left|right)|border-(?:left|right)(?:-color|-width|-style)?|border-(?:top|bottom)-(?:left|right)-radius)\s*:"
                      r"|(?<![\w-])(?:text-align|float)\s*:\s*(?:left|right)\b")
#: the grid mirrors itself with its own .dg-rtl rules; the resize handle and the designer's graph canvas are positioned by the pointer
OWN_RTL = re.compile(r"drishti-grid-|drishti_resize|designer-graph|harness")


@pytest.mark.static
def test_no_stylesheet_writes_a_physical_side():
    found = [f"{f.relative_to(ROOT)}:{n}: {line.strip()[:120]}"
             for f in list((ROOT / "css").glob("*.css")) + list((ROOT / "elements").glob("*/*.css")) if not OWN_RTL.search(str(f))
             for n, line in enumerate(f.read_text(encoding="utf-8").split("\n"), 1)
             if PHYSICAL.search(line) and not re.search(r"\[dir|-rtl|\.dv-(split|bullet|cbul|cf|hm)\b|\.dd-edge", line)]
    assert found == [], "use the logical property (margin-inline-start, inset-inline-end, text-align: start):\n" + "\n".join(found)


def test_an_input_page_mirrors_right_to_left(browsers):
    async def body(pg):
        await pg.locator(".gx-stage drishti-form input").first.wait_for()
        edges = "() => { const f = document.querySelector('.gx-stage drishti-form form').getBoundingClientRect(); const l = document.querySelector('.gx-stage drishti-form label').getBoundingClientRect(); return [l.left - f.left, f.right - l.right]; }"
        ltr = await pg.evaluate(edges)
        assert ltr[0] < ltr[1], ltr
        await pg.evaluate("() => document.documentElement.setAttribute('dir', 'rtl')")
        rtl = await pg.evaluate(edges)
        assert rtl[1] < rtl[0], rtl                                                        # the labels start at the right
        assert await pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    gallery(browsers, body, "#c=form")


def test_a_dialog_and_a_date_range_mirror_and_say_their_words_in_hindi(browsers):
    async def body(pg):
        await pg.add_script_tag(url="http://render.test/elements/drishti-locale-hi/drishti_locale_hi.js")
        await pg.evaluate("() => { document.documentElement.setAttribute('dir', 'rtl'); window.Drishti.elements.locale_hi.use('hi'); }")
        await pg.get_by_role("button", name="Review 2 changes…").click()                   # the demo's own words are the page's
        dialog = pg.locator("dialog[open]")
        await dialog.wait_for()
        assert await dialog.get_by_role("button", name="रद्द करें").count() == 1
        assert await dialog.get_by_role("textbox", name="कारण (ज़रूरी)").count() == 1
        box = await dialog.evaluate("(d) => { const l = d.querySelector('label').getBoundingClientRect(), b = d.getBoundingClientRect(); return [l.left - b.left, b.right - l.right]; }")
        assert box[1] <= box[0] + 1, box
    gallery(browsers, body, "#c=guarded-action")


def test_more_contrast_turns_the_soft_greys_into_ink(browsers):
    async def body(pg):
        read = "() => { const s = getComputedStyle(document.documentElement); return ['--d-ink', '--d-muted', '--d-faint'].map((n) => s.getPropertyValue(n).trim()); }"
        ink, muted, _ = await pg.evaluate(read)
        assert muted != ink
        await pg.emulate_media(contrast="more")
        if await pg.evaluate("() => matchMedia('(prefers-contrast: more)').matches"):
            ink, muted, faint = await pg.evaluate(read)
            assert muted == ink and faint == ink
        else:                                                                              # an engine that cannot be told: the rule is in the sheet
            assert "prefers-contrast: more" in (Path(ROOT) / "css" / "drishti_tokens.css").read_text(encoding="utf-8")
        await pg.emulate_media(contrast="no-preference")
    gallery(browsers, body, "#c=form")
