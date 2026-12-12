#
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
#
"""The searchable API reference page and the copy link of each gallery example (the Documentation page of the gallery).

The reference page (gallery/drishti_reference.html) opens offline under a strict CSP, searches the whole catalogue as the reader types, keeps the
search in the address and shows a type's options as a table. The gallery's Examples tab has a Copy link button on every example, and the address it
copies (#mode=docs&c=<component>&tab=examples&ex=<n>) opens the page on that example."""
import pytest

from test_elements_gallery_browser import ORIGIN, PAGE, READY, router, run

pytestmark = pytest.mark.spread

REFERENCE = "/gallery/drishti_reference.html"


def test_the_reference_searches_the_catalogue_and_keeps_the_search_in_the_address(browsers):
    async def go():
        fetched = []
        async with browsers.page(1300, 900, route=router(fetched)) as pg:
            await pg.goto(ORIGIN + REFERENCE)
            await pg.wait_for_selector(".rf-item")
            assert await pg.evaluate("window.__csp") == [] if await pg.evaluate("typeof window.__csp !== 'undefined'") else True
            assert "entries" in await pg.text_content("[role=status]")
            await pg.fill("#rf-q", "stickyGroups")
            await pg.wait_for_function("() => document.querySelector('[role=status]').textContent.includes('result')")
            names = await pg.eval_on_selector_all(".rf-item h2 code", "els => els.map((e) => e.textContent)")
            assert any(n.endswith(".stickyGroups") for n in names), names
            assert "q=stickyGroups" in await pg.evaluate("location.hash")
            await pg.select_option("#rf-kind", "type")                                     # a type shows its options as a table
            await pg.fill("#rf-q", "")
            await pg.wait_for_selector(".rf-item .rf-props")
            assert await pg.locator(".rf-item[data-kind=type]").count() > 0 and await pg.locator(".rf-item[data-kind=function]").count() == 0
            await pg.fill("#rf-q", "zzqqxx")
            assert "Nothing found" in await pg.text_content("[role=status]")
            await pg.goto(ORIGIN + REFERENCE + "#q=grid&kind=method")                       # the address restores the search
            await pg.reload()
            await pg.wait_for_selector(".rf-item")
            assert await pg.input_value("#rf-q") == "grid" and await pg.input_value("#rf-kind") == "method"
            await pg.wait_for_selector(".rf-more button")
            assert await pg.locator(".rf-more button").count() == 1                        # more than a page of results: Show more, the Elements button
            assert pg.errors == [], pg.errors
            assert not [f for f in fetched if f.endswith(" 404")], fetched
    browsers.run(go(), timeout=120)


def test_each_example_has_a_copy_link_and_the_link_opens_the_page_on_that_example(browsers):
    async def body(pg):
        n = await pg.locator(".gx-example").count()
        assert n >= 2 and await pg.locator(".gx-example [data-action=copy-link]").count() == n
        link = await pg.evaluate("window.__gallery.exampleLink(window.__gallery.demo(), 1)")
        assert "#mode=docs&c=select&tab=examples&ex=1" in link
        await pg.click(".gx-example:nth-of-type(2) [data-action=copy-link]")
        await pg.goto(link)
        await pg.reload()
        await pg.wait_for_function(READY, timeout=30000)
        top = await pg.evaluate("document.getElementById('gx-ex-1').getBoundingClientRect().top")
        assert 0 <= top < 700, top                                                         # the shared example is in view, not below the fold
    run(browsers, body, "#mode=docs&c=select&tab=examples")
