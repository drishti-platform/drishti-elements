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
"""drishti-inputs-more in a real browser, against the inputs harness (its "More controls" card) under the strict CSP: the number input's
spin button (keys, typed figures, bounds, words for a screen reader), the slider and the range slider (keys, the track, thumbs that never
cross), the masked input (marks put in, Backspace over a mark, an incomplete value in words), the tags input (separators, duplicates, the
tags by keyboard), the form association (a native form submits, refuses, resets them), the accordion and the wizard by keyboard, the
slider on a right-to-left page, and the card at phone width."""
import pytest

from test_elements_inputs_browser import run, h

pytestmark = pytest.mark.spread


def test_the_number_input_is_a_spin_button_with_typed_figures_bounds_and_words(browsers):
    async def body(pg):
        f = "#hx-number .di-number-field"
        assert await pg.get_attribute(f, "role") == "spinbutton"
        assert await pg.get_attribute(f, "aria-valuenow") == "2500000" and await pg.get_attribute(f, "aria-valuemin") == "0"
        assert await pg.input_value(f) == "2,500,000"                                            # grouped when not typed in
        assert await pg.get_attribute("#hx-number .di-number-up", "tabindex") == "-1"            # the keys do what the buttons do
        await pg.focus(f)
        assert await pg.input_value(f) == "2500000"                                              # plain while typed in
        await pg.keyboard.press("ArrowUp")
        assert await pg.get_attribute(f, "aria-valuenow") == "2600000"
        await pg.keyboard.press("PageDown")
        assert await pg.get_attribute(f, "aria-valuenow") == "1600000"                           # ten steps
        await pg.keyboard.press("Home")
        assert await pg.get_attribute(f, "aria-valuenow") == "0"
        assert await pg.is_disabled("#hx-number .di-number-down")                                # at the bound
        await pg.fill(f, "1.5m")
        await pg.keyboard.press("Enter")
        assert await pg.get_attribute(f, "aria-valuenow") == "1500000"
        await pg.fill(f, "1,234,567")
        await pg.keyboard.press("Enter")
        assert await pg.get_attribute(f, "aria-valuenow") == "1200000"                           # put on the step of 100,000
        await pg.fill(f, "lots")
        await pg.keyboard.press("Tab")
        assert await pg.get_attribute(f, "aria-invalid") == "true"
        assert "Not a number" in await pg.text_content("#hx-number .di-msg")
        assert await pg.get_attribute(f, "aria-describedby") == await pg.get_attribute("#hx-number .di-msg", "id")
        assert await h(pg, "document.getElementById('hx-number').value") == 1200000              # the last good value kept
        await pg.click("#hx-number .di-number-up")
        assert await h(pg, "document.getElementById('hx-number').value") == 1300000
        assert await pg.get_attribute(f, "aria-invalid") is None
        changes = await h(pg, "window.__harness.events.filter((e) => e.name === 'change:hx-number').map((e) => e.detail.value)")
        assert changes[-1] == 1300000 and 2600000 in changes
    run(browsers, body)


def test_the_slider_and_the_range_by_keys_and_pointer_never_cross(browsers):
    async def body(pg):
        t = "#hx-slider .di-slider-thumb"
        assert await pg.get_attribute(t, "role") == "slider"
        assert await pg.get_attribute(t, "aria-label") == "Confidence level"
        assert await pg.get_attribute(t, "aria-valuenow") == "99" and await pg.get_attribute(t, "aria-valuetext") == "99.0%"
        await pg.focus(t)
        await pg.keyboard.press("ArrowRight")
        assert await pg.get_attribute(t, "aria-valuenow") == "99.1"
        await pg.keyboard.press("End")
        assert await pg.get_attribute(t, "aria-valuenow") == "99.9"
        await pg.keyboard.press("ArrowUp")
        assert await pg.get_attribute(t, "aria-valuenow") == "99.9"                               # the bound holds
        await pg.keyboard.press("Home")
        assert await pg.get_attribute(t, "aria-valuenow") == "90"
        lo, hi = "#hx-range2 .di-slider-thumb[data-i='0']", "#hx-range2 .di-slider-thumb[data-i='1']"
        assert await pg.get_attribute(lo, "aria-label") == "Tenor, low" and await pg.get_attribute(hi, "aria-label") == "Tenor, high"
        await pg.focus(lo)
        await pg.keyboard.press("End")
        assert await pg.get_attribute(lo, "aria-valuenow") == "10"                                # stops at the high thumb
        assert await pg.get_attribute(hi, "aria-valuemin") == "10"
        box = await pg.evaluate("() => { const r = document.querySelector('#hx-range2 .di-slider-track').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
        await pg.mouse.click(box[0] + box[2] * 0.9, box[1] + box[3] / 2)                          # a press near the end moves the high thumb
        assert int(await pg.get_attribute(hi, "aria-valuenow")) in (26, 27, 28)
        assert await h(pg, "window.__harness.range2.getValue()[0]") == 10
        ticks = await pg.evaluate("() => Array.from(document.querySelectorAll('#hx-range2 .di-slider-tick')).map((t) => t.textContent)")
        assert ticks == ["0y", "5y", "10y", "20y", "30y"]
    run(browsers, body)


def test_the_masked_input_puts_in_its_marks_and_names_an_incomplete_value(browsers):
    async def body(pg):
        f = "#hx-masked .di-masked-field"
        assert await pg.get_attribute(f, "placeholder") == "__-______"
        assert "Shape: __-______" in await pg.get_attribute(f, "aria-description")
        await pg.focus(f)
        await pg.keyboard.type("ab1")
        assert await pg.input_value(f) == "ab-1"
        await pg.keyboard.press("Backspace")
        assert await pg.input_value(f) == "ab"                                                    # the mark waits for the next character
        await pg.keyboard.type("12x3")
        assert await pg.input_value(f) == "ab-123"                                                # a letter in a digit's place is dropped
        await pg.keyboard.press("Tab")
        assert await pg.get_attribute(f, "aria-invalid") == "true"
        assert "Incomplete: 3 more characters" in await pg.text_content("#hx-masked .di-msg")
        await pg.focus(f)
        await pg.keyboard.press("End")
        await pg.keyboard.type("456")
        assert await pg.input_value(f) == "ab-123456" and await h(pg, "document.getElementById('hx-masked').component.isComplete()")
        await pg.evaluate("() => { const el = document.querySelector('#hx-masked .di-masked-field'); el.setSelectionRange(3, 3); }")
        await pg.keyboard.press("Backspace")                                                      # just after the mark: the b goes, and the
        assert await pg.input_value(f) == "a"                                                     # digits cannot take a letter's slot (applyMask)
    run(browsers, body)


def test_the_tags_input_adds_refuses_and_is_walked_by_keyboard(browsers):
    async def body(pg):
        f = "#hx-tags-box .di-tags-field"
        tags = lambda: pg.evaluate("() => Array.from(document.querySelectorAll('#hx-tags-box .di-tag-label')).map((t) => t.textContent)")
        assert await tags() == ["Rates"]
        assert await pg.get_attribute("#hx-tags-box .di-tags-list", "role") == "list"
        await pg.focus(f)
        await pg.keyboard.type("FX,")
        assert await tags() == ["Rates", "FX"]
        await pg.keyboard.type("rates")
        await pg.keyboard.press("Enter")
        assert await tags() == ["Rates", "FX"] and "rates is already there" in await pg.text_content("#hx-tags-box .di-msg")
        await pg.keyboard.type("Cre")
        assert await pg.get_attribute(f, "aria-expanded") == "true"                               # the suggestions, a listbox
        await pg.keyboard.press("Enter")
        assert await tags() == ["Rates", "FX", "Credit"]
        await pg.keyboard.press("Backspace")                                                      # empty field: to the last tag
        assert await h(pg, "document.activeElement.getAttribute('aria-label')") == "Remove Credit"
        await pg.keyboard.press("ArrowLeft")
        assert await h(pg, "document.activeElement.getAttribute('aria-label')") == "Remove FX"
        await pg.keyboard.press("Delete")
        assert await tags() == ["Rates", "Credit"]
        assert await h(pg, "document.activeElement.getAttribute('aria-label')") == "Remove Credit"  # the neighbour takes the focus
        await pg.keyboard.press("ArrowRight")
        assert await h(pg, "document.activeElement.classList.contains('di-tags-field')")
        await pg.keyboard.type("A,B,C,")
        assert await tags() == ["Rates", "Credit", "A", "B"] and "At most 4 tags" in await pg.text_content("#hx-tags-box .di-msg")
    run(browsers, body)


def test_a_native_form_submits_refuses_and_resets_the_value_controls(browsers):
    async def body(pg):
        assert await h(pg, "customElements.get('drishti-number').formAssociated && !customElements.get('drishti-accordion').formAssociated")
        await pg.click("#hx-more-submit")
        assert await h(pg, "window.__harness.moreSubmitted") == []                                # the required account is empty: refused
        assert await h(pg, "document.getElementById('hx-more-form').checkValidity()") is False
        await pg.fill("#hx-masked .di-masked-field", "ab123456")
        await pg.focus("#hx-number .di-number-field")
        await pg.keyboard.press("ArrowUp")
        await pg.click("#hx-more-submit")
        sent = await h(pg, "window.__harness.moreSubmitted")
        assert sent == [[["notional", "2600000"], ["account", "ab-123456"], ["desks", "Rates"]]]
        await pg.click("#hx-more-reset")
        assert await h(pg, "document.getElementById('hx-number').value") == 2500000
        assert await h(pg, "document.getElementById('hx-masked').value") == ""
        await pg.evaluate("() => { const fs = document.createElement('fieldset'); fs.disabled = true; fs.appendChild(document.getElementById('hx-number').parentNode);"
                          " document.getElementById('hx-more-form').appendChild(fs); }")
        assert await h(pg, "document.getElementById('hx-number').disabled") is True                # a disabled fieldset turns the component off
    run(browsers, body)


def test_the_accordion_and_the_wizard_by_keyboard(browsers):
    async def body(pg):
        b = lambda i: f"#hx-accordion .di-acc-section:nth-child({i}) .di-acc-btn"
        assert await pg.evaluate("() => document.querySelector('#hx-accordion .di-acc-head').tagName") == "H3"
        assert await pg.get_attribute(b(1), "aria-expanded") == "true" and await pg.get_attribute(b(2), "aria-expanded") == "false"
        panel = await pg.get_attribute(b(1), "aria-controls")
        assert await pg.get_attribute("#" + panel, "role") == "region" and await pg.get_attribute("#" + panel, "aria-labelledby") == await pg.get_attribute(b(1), "id")
        await pg.focus(b(1))
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("Enter")
        assert await pg.get_attribute(b(2), "aria-expanded") == "true" and await h(pg, "window.__harness.accMade") == 1
        await pg.keyboard.press("ArrowDown")                                                      # the disabled section is skipped
        assert await h(pg, "document.activeElement.textContent") == "Notes"
        await pg.keyboard.press("Home")
        await pg.keyboard.press(" ")
        assert await h(pg, "window.__harness.accordion.getValue()") == ["parties"]
        # ---- the wizard: a refused step stays, the focus moves to the new step's heading, Back, a locked later step, Finish
        cur = lambda: pg.evaluate("() => document.querySelector('#hx-wizard [aria-current=step] .di-wiz-name').textContent")
        assert await cur() == "Desk"
        assert await pg.is_disabled("#hx-wizard .di-wiz-link[data-step='review']")
        await pg.click("#hx-wizard .di-wiz-next")
        await pg.wait_for_function("() => document.querySelector('#hx-wizard .di-wiz-msg').textContent === 'Name the desk'")
        assert await pg.get_attribute("#hx-wizard .di-wiz-msg", "role") == "alert" and await cur() == "Desk"
        await pg.evaluate("() => { window.__harness.wizardOk = true; }")
        await pg.click("#hx-wizard .di-wiz-next")
        await pg.wait_for_function("() => document.activeElement && document.activeElement.textContent === 'Amount'")
        assert await cur() == "Amount" and await h(pg, "document.activeElement.tagName") == "H2"
        await pg.click("#hx-wizard .di-wiz-next")                                                 # the amount's check answers later
        await pg.wait_for_function("() => window.__harness.wizard.getValue() === 'note'")
        await pg.click("#hx-wizard .di-wiz-back")
        assert await cur() == "Amount"
        assert await pg.is_disabled("#hx-wizard .di-wiz-link[data-step='review']")                # the note is optional but not done: locked
        await pg.evaluate("() => window.__harness.wizard.setValue('review')")
        assert await pg.is_visible("#hx-wizard .di-wiz-finish") and not await pg.is_visible("#hx-wizard .di-wiz-next")
        await pg.click("#hx-wizard .di-wiz-finish")
        await pg.wait_for_function("() => window.__harness.wizardFinished === 'review'")
    run(browsers, body)


def test_the_more_controls_fit_a_phone(browsers):
    async def body(pg):
        over = await pg.evaluate("() => { const c = document.querySelector('[aria-labelledby=hx-h-more]'); return Array.from(c.querySelectorAll('*'))"
                                 ".filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.className).slice(0, 5); }")
        assert over == []
    run(browsers, body, width=390, height=844)


def test_the_more_controls_mirror_right_to_left(browsers):
    async def body(pg):
        await pg.evaluate("() => document.documentElement.setAttribute('dir', 'rtl')")
        await h(pg, "window.__harness.slider.setValue(95)")
        t = "#hx-slider .di-slider-thumb"
        await pg.focus(t)
        await pg.keyboard.press("ArrowLeft")
        assert await pg.get_attribute(t, "aria-valuenow") == "95.1"                               # the track runs from the right: Left moves on
        await pg.keyboard.press("ArrowRight")
        assert await pg.get_attribute(t, "aria-valuenow") == "95"
        lo, hi = (await pg.evaluate("() => Array.from(document.querySelectorAll('#hx-range2 .di-slider-thumb')).map((e) => e.getBoundingClientRect().left)"))[:2]
        assert hi < lo, (lo, hi)                                                                  # the high thumb is the one further left
        assert await h(pg, "document.documentElement.scrollWidth <= window.innerWidth + 1")
    run(browsers, body)


def test_the_everyday_inputs_are_submitted_checked_and_reset_by_a_native_form(browsers):
    async def body(pg):
        tags = ["drishti-select", "drishti-multiselect", "drishti-combobox", "drishti-switch", "drishti-tree-picker", "drishti-date", "drishti-date-range",
                "drishti-time", "drishti-datetime"]
        assert await pg.evaluate("(t) => t.every((n) => customElements.get(n).formAssociated)", tags)
        assert await pg.evaluate("() => ['drishti-file-drop', 'drishti-code', 'drishti-form', 'drishti-filter-bar'].every((n) => !customElements.get(n) || !customElements.get(n).formAssociated)")
        await pg.click("#hx-all-submit")
        sent = await h(pg, "window.__harness.allSubmitted[0]")
        assert sent == [["ccy", "USD"], ["ccys", "USD"], ["ccys", "EUR"], ["cpty", "Acme Bank"], ["live", "on"], ["books", "FX"], ["asof", "2026-11-05"],
                        ["period", "2026-11-02/2026-11-06"], ["cut", "15:00"], ["at", "2026-11-05T15:00"]]
        await pg.fill("#hx-f-cut input", "")
        await pg.keyboard.press("Tab")                                                            # required and emptied: the form refuses
        assert await h(pg, "document.getElementById('hx-all-form').checkValidity()") is False
        await pg.fill("#hx-f-asof input", "2026-11-26")                                           # a holiday: the picker's own words
        await pg.keyboard.press("Tab")
        assert await h(pg, "document.getElementById('hx-f-asof').matches(':invalid')")
        await pg.click("#hx-f-live button")
        await pg.click("#hx-all-reset")
        assert await h(pg, "document.getElementById('hx-f-live').value") is True
        assert await h(pg, "document.getElementById('hx-f-cut').value") == "15:00"
        assert await h(pg, "document.getElementById('hx-all-form').checkValidity()") is True
        await pg.evaluate("() => { const fs = document.createElement('fieldset'); fs.disabled = true; const f = document.getElementById('hx-all-form');"
                          " ['hx-f-ccys', 'hx-f-period', 'hx-f-ccy'].forEach((id) => fs.appendChild(document.getElementById(id).parentNode)); f.appendChild(fs); window.__fs = fs; }")
        assert await h(pg, "document.querySelector('#hx-f-ccys input').disabled && document.querySelector('#hx-f-period button').disabled")   # no setDisabled: its controls
        assert await h(pg, "document.getElementById('hx-f-ccy').disabled") is True                                                         # its own setDisabled
        await pg.evaluate("() => { window.__fs.disabled = false; }")
        assert await h(pg, "!document.querySelector('#hx-f-ccys input').disabled && !document.getElementById('hx-f-ccy').disabled")
    run(browsers, body)
