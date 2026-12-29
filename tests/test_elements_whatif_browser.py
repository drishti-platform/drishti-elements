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
"""The upgrade promise is in the tree (5.0.0): every library says its stability tier, and the policy and security pages say what they must."""
"""The what-if controls (WhatIf of drishti-inputs-filters) in a real browser, on the gallery's example: the slider and the range are
drishti-inputs-more's Slider and the stepper its NumberInput, so the keys, the words for a screen reader and the fit to the step are theirs;
a change is asked of the stand-in server once it rests, and the answer is said in the live region."""

import pytest

from test_elements_gallery_browser import run as gallery

pytestmark = pytest.mark.spread

STAGE = ".gx-stage.di-whatif"       # the stage itself is the WhatIf host


def address(mode):
    """The what-if demo has one example per mode (slider, stepper, range): the playground opens on the mode's example."""
    return "#c=what-if" + ("&ex=" + str(["slider", "stepper", "range"].index(mode)) if mode != "slider" else "")


def test_the_slider_moves_by_keys_on_its_step_and_the_answer_is_said_once_it_rests(browsers):
    async def body(pg):
        t = STAGE + " .di-slider-thumb"
        assert await pg.get_attribute(t, "role") == "slider" and await pg.get_attribute(t, "aria-label") == "Parallel shock"
        assert await pg.get_attribute(t, "aria-valuenow") == "25" and await pg.get_attribute(t, "aria-valuetext") == "+25 bp"
        await pg.focus(t)
        await pg.keyboard.press("ArrowRight")
        assert await pg.get_attribute(t, "aria-valuenow") == "30"                       # one step of 5
        await pg.keyboard.press("End")
        assert await pg.get_attribute(t, "aria-valuenow") == "100"
        await pg.wait_for_function("(s) => document.querySelector(s + ' [role=status]').textContent.includes('VaR 99% 1d')", arg=STAGE)
        assert await pg.locator(STAGE + " input[type=range]").count() == 0                # no second slider of its own
        await pg.wait_for_function("() => document.querySelector('.gx-evlog').textContent.includes('change')")
    gallery(browsers, body, address("slider"))


def test_the_range_has_two_thumbs_that_never_cross(browsers):
    async def body(pg):
        lo, hi = STAGE + " .di-slider-thumb[data-i='0']", STAGE + " .di-slider-thumb[data-i='1']"
        assert await pg.get_attribute(lo, "aria-label") == "Shock range, low" and await pg.get_attribute(hi, "aria-label") == "Shock range, high"
        await pg.focus(lo)
        await pg.keyboard.press("End")
        assert await pg.get_attribute(lo, "aria-valuenow") == "25"                       # stops at the high thumb
        await pg.wait_for_function("(s) => document.querySelector(s + ' [role=status]').textContent.includes('VaR 99% 1d')", arg=STAGE)
    gallery(browsers, body, address("range"))


def test_the_stepper_is_a_spin_button_and_writes_the_figure_with_its_format(browsers):
    async def body(pg):
        f = STAGE + " .di-number-field"
        assert await pg.get_attribute(f, "role") == "spinbutton" and await pg.get_attribute(f, "aria-valuenow") == "25"
        assert await pg.text_content(STAGE + " .di-whatif-value") == "+25 bp"
        await pg.click(STAGE + " .di-number-up")
        assert await pg.get_attribute(f, "aria-valuenow") == "30"
        assert await pg.text_content(STAGE + " .di-whatif-value") == "+30 bp"
        await pg.fill(f, "42")
        await pg.keyboard.press("Enter")
        assert await pg.get_attribute(f, "aria-valuenow") == "40"                        # a typed figure is put on the step of 5
        await pg.wait_for_function("(s) => document.querySelector(s + ' [role=status]').textContent.includes('VaR 99% 1d')", arg=STAGE)
    gallery(browsers, body, address("stepper"))
