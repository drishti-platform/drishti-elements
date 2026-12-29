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

"""Keyboard and screen-reader semantics: what a screen reader would be told (role, name, state) as a person drives the grid, a form and a
dialog with the keyboard only. It asserts the accessibility tree a browser is given; it does not run a screen reader."""
import pytest

from test_elements_gallery_browser import run as gallery
from test_elements_grid_browser import cell, opened, route, settle

pytestmark = pytest.mark.spread

GRID = ".dg-scroll"
#: the name of a control as a screen reader is given it: what Playwright computes from the accessibility tree of the element
UNNAMED = """(sel) => Array.from(document.querySelectorAll(sel)).filter((e) => e.offsetParent !== null && e.type !== 'hidden'
  && !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e.labels && e.labels.length) || e.textContent.trim() || e.getAttribute('title')))
  .map((e) => e.outerHTML.slice(0, 120))"""


def test_the_grid_tells_its_role_name_position_and_state_by_keyboard_alone(browsers):
    async def go():
        async with browsers.page(1280, 800, route=route) as pg:
            await opened(pg)
            role = await pg.get_attribute(GRID, "role")
            assert role in ("grid", "treegrid")
            await pg.get_by_role(role).first.wait_for()
            assert await pg.get_attribute(GRID, "aria-label")                              # named
            assert int(await pg.get_attribute(GRID, "aria-rowcount")) > 1
            assert await pg.get_by_role("columnheader").count() > 1
            await pg.focus(GRID)
            await pg.keyboard.press("ArrowDown")
            await settle(pg)
            first = await pg.get_attribute(GRID, "aria-activedescendant")
            assert first, "the focused cell is announced"
            await pg.keyboard.press("ArrowRight")
            await settle(pg)
            second = await pg.get_attribute(GRID, "aria-activedescendant")
            assert second != first
            told = await pg.evaluate("(id) => { const c = document.getElementById(id); return { role: c.getAttribute('role'), col: c.getAttribute('aria-colindex'), text: c.textContent }; }", second)
            assert told["role"] in ("gridcell", "rowheader") and told["col"], told
            await pg.keyboard.press("Shift+F10")                                           # the cell's menu, by keyboard
            menu = pg.get_by_role("menu").first
            await menu.wait_for()
            assert await menu.get_by_role("menuitem").count() > 0
            assert await pg.evaluate("() => document.activeElement.getAttribute('role')") == "menuitem"
            await pg.keyboard.press("Escape")
            await menu.wait_for(state="hidden")
            assert await pg.evaluate("() => !!document.activeElement.closest('.dg-root')"), "focus returns to the grid"
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=150)


def test_the_form_names_every_control_and_says_what_is_wrong(browsers):
    async def body(pg):
        form = pg.locator(".gx-stage drishti-form form")
        await form.wait_for()
        assert await form.get_attribute("aria-label")
        assert await pg.evaluate(UNNAMED, ".gx-stage drishti-form input, .gx-stage drishti-form select, .gx-stage drishti-form textarea, .gx-stage drishti-form button") == []
        book = pg.get_by_role("textbox", name="Book code")
        await book.fill("nonsense")
        await book.press("Enter")                                                          # submit from the keyboard
        await pg.wait_for_function("() => document.querySelector('.gx-stage drishti-form [aria-invalid=true]')")
        assert await book.get_attribute("aria-invalid") == "true"
        said = await book.evaluate("(e) => (e.getAttribute('aria-describedby') || '').split(' ').map((i) => (document.getElementById(i) || {}).textContent || '').join(' ')")
        assert "RT-123" in said, said                                                      # the message is tied to the field
        assert await pg.get_by_role("alert").count() >= 1
        assert await pg.evaluate("() => !!document.activeElement.closest('drishti-form')"), "focus stays in the form"
    gallery(browsers, body, "#c=form")


def test_the_dialog_takes_focus_keeps_it_names_itself_and_gives_it_back(browsers):
    async def body(pg):
        opener = pg.get_by_role("button", name="Review 2 changes…")
        await opener.focus()
        await pg.keyboard.press("Enter")
        dialog = pg.get_by_role("dialog", name="Switch off 2 engines")
        await dialog.wait_for()
        assert await pg.evaluate("() => !!document.activeElement.closest('dialog')"), "focus moves into the dialog"
        for _ in range(12):                                                                # Tab never reaches the page behind a modal dialog
            await pg.keyboard.press("Tab")
            assert await pg.evaluate("() => document.activeElement === document.body || !!document.activeElement.closest('dialog')")
        assert await pg.evaluate(UNNAMED, "dialog input, dialog textarea, dialog button") == []
        await dialog.get_by_role("button", name="Apply").click()                           # no reason yet
        reason = dialog.get_by_role("textbox", name="Reason (required)")
        assert await reason.get_attribute("aria-invalid") == "true"
        assert "Say why" in await dialog.locator(".di-msg[aria-live]").last.text_content()
        await pg.keyboard.press("Escape")
        await dialog.wait_for(state="hidden")
        assert await pg.evaluate("() => (document.activeElement.textContent || '').trim()") == "Review 2 changes…", "focus goes back to what opened it"
    gallery(browsers, body, "#c=guarded-action")
