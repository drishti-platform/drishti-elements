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
"""The board (a lazy part of drishti-views) on its gallery page, in a real browser under the strict CSP: cards in the host's columns with a
group per column named by its count; the header count is the host's when given; an unlisted value goes to Other; a restricted title is the
chip; lanes are bands; 10,000 cards are a bounded number of nodes; a keyboard move (M, the arrows, Enter) raises one `move` and the card
stays until the host's transaction; a transaction moves the card; the table lists every card."""
import pytest

from test_elements_gallery_browser import ORIGIN, frames, router, run

pytestmark = pytest.mark.spread

STAGE = ".gx-stage"

MAKE = """(opts) => { const host = document.createElement('div'); host.id = 'bd-test'; document.body.prepend(host);
  return window.Drishti.elements.kernel.load('drishti-views-board').then((P) => { window.__bd = new P.Board(host, opts); window.__P = P; return true; }); }"""
COLS = {"field": "status", "order": ["todo", "doing", "done"], "labels": {"todo": "To do"}}

#: the cards of the drawing test: one column's worth of each kind, a restricted title and a status that is no column
CARDS = [dict(zip(("id", "title", "status", "team", "prio", "pts"), r)) for r in [
    ("c1", "Fix the curve", "todo", "rates", "P1", 3), ("c2", "Add the source", "todo", "rates", "P2", 1), ("c3", "Review limits", "doing", "risk", "P1", 5),
    ("c4", "Close the audit", "doing", "risk", "P3", 2), ("c5", "Publish the report", "done", "rates", "P2", 2),
    ("c6", {"$masked": True, "reason": "desk"}, "todo", "risk", "P1", 8), ("c7", "Old ticket", "parked", "rates", "P3", 1)]]
FIXTURE = """(rows) => { window.Drishti.elements.values.registerMaskReasons({ desk: 'this card is restricted to its desk' });
  const host = document.createElement('div'); host.id = 'bd-test'; document.body.prepend(host);
  return window.Drishti.elements.kernel.load('drishti-views-board').then((P) => { window.__bd = new P.Board(host, { rows, columns: { field: 'status', order: ['todo', 'doing', 'done'], labels: { todo: 'To do', doing: 'Doing', done: 'Done' } },
    card: { title: 'title', chips: [{ field: 'prio', tone: 'warn' }, 'team'], measure: { field: 'pts', format: (v) => v + ' pts' } }, move: true, density: 'compact', label: 'Work board', height: 280 }); return true; }); }"""


def test_the_board_draws_columns_other_the_restricted_chip_and_the_hosts_counts(browsers):
    async def body(pg):
        await pg.wait_for_selector(STAGE + " .dv-bd-card")                    # the gallery's own demo draws its board
        assert await pg.locator(STAGE + " .dv-bd-card").count() == 5
        await pg.evaluate(FIXTURE, CARDS)
        await pg.wait_for_selector("#bd-test .dv-bd-card")
        heads = await pg.eval_on_selector_all("#bd-test .dv-bd-head", "els => els.map((e) => e.textContent)")
        assert heads == ["To do3", "Doing2", "Done1", "Other1"]               # held cards: the board's own count, no "loaded" for a board not fed in pages
        groups = await pg.eval_on_selector_all("#bd-test .dv-bd-cell", "els => els.map((e) => e.getAttribute('aria-label'))")
        assert groups[0] == "To do, 3 cards"
        assert await pg.locator("#bd-test .dv-bd-cell [role=list]").count() == 4
        assert await pg.locator("#bd-test .dv-bd-card .drishti-mask").count() == 1
        assert (await pg.text_content("#bd-test .dv-bd-cell[data-column=done] .dv-bd-card")).startswith("Publish the report")
        # a chip is its words; the measure is formatted by the host's function
        assert "3 pts" in await pg.text_content("#bd-test [data-id=c1]")
        await pg.evaluate("() => { window.__bd.destroy(); document.getElementById('bd-test').remove(); }")
        # lanes
        await pg.evaluate("window.__x = 0")
        await pg.evaluate(MAKE, {"rows": [{"id": "1", "status": "todo", "team": "a", "t": "x"}, {"id": "2", "status": "todo", "team": "b", "t": "y"}], "columns": COLS, "lanes": {"field": "team", "order": ["b", "a"]}, "card": {"title": "t"}, "counts": {"b": {"todo": 40}}})
        await frames(pg)
        lanes = await pg.eval_on_selector_all("#bd-test .dv-bd-lanehead", "els => els.map((e) => e.textContent)")
        assert lanes == ["b", "a"]
        names = await pg.eval_on_selector_all("#bd-test .dv-bd-cell[data-column=todo]", "els => els.map((e) => e.getAttribute('aria-label'))")
        assert names == ["b, To do, 40 cards", "a, To do, 1 cards"]
        # a host count above the cards held says how many are held
        await pg.evaluate("(o) => { window.__bd.destroy(); document.getElementById('bd-test').remove(); }", None)
        await pg.evaluate(MAKE, {"rows": [{"id": "1", "status": "todo", "t": "x"}], "columns": COLS, "card": {"title": "t"}, "counts": {"todo": 500}})
        assert (await pg.text_content("#bd-test .dv-bd-head")).replace(" ", "") == "Todo500(1shown)"
    run(browsers, body, "#c=board")


def test_a_keyboard_move_raises_one_event_and_the_card_stays_until_the_hosts_transaction(browsers):
    async def body(pg):
        await pg.evaluate(MAKE, {"rows": [{"id": "1", "status": "todo", "t": "one"}, {"id": "2", "status": "todo", "t": "two"}, {"id": "3", "status": "doing", "t": "three"}],
                                 "columns": COLS, "card": {"title": "t"}, "move": True})
        await pg.evaluate("window.__moves = []; window.__bd.on('move', (e) => window.__moves.push(e)); 0")
        await pg.focus("#bd-test [data-id='1']")
        await pg.keyboard.press("ArrowDown")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "2"
        await pg.keyboard.press("ArrowRight")
        await frames(pg)
        assert await pg.evaluate("document.activeElement.dataset.id") == "3"
        await pg.keyboard.press("ArrowLeft")
        await pg.keyboard.press("m")
        await pg.keyboard.press("ArrowRight")
        await pg.keyboard.press("ArrowRight")
        await frames(pg)
        assert await pg.locator("#bd-test .dv-bd-target").count() == 1
        await pg.keyboard.press("Enter")
        await frames(pg)
        moves = await pg.evaluate("window.__moves")
        assert len(moves) == 1 and moves[0]["id"] == "1" and moves[0]["from"]["column"] == "todo" and moves[0]["to"]["column"] == "done"
        # the board changed nothing: the card is still in To do
        assert await pg.locator("#bd-test .dv-bd-cell[data-column=todo] [data-id='1']").count() == 1
        await pg.evaluate("window.__bd.applyTransaction({ update: [{ id: '1', status: 'done' }] }); 0")
        await frames(pg, 3)
        assert await pg.locator("#bd-test .dv-bd-cell[data-column=done] [data-id='1']").count() == 1
        assert await pg.locator("#bd-test .dv-bd-cell[data-column=todo] [data-id='1']").count() == 0
        # Escape cancels
        await pg.focus("#bd-test [data-id='2']")
        await pg.keyboard.press("m")
        await pg.keyboard.press("ArrowRight")
        await pg.keyboard.press("Escape")
        await pg.keyboard.press("m")
        await pg.keyboard.press("Escape")
        assert await pg.evaluate("window.__moves.length") == 1
        # the table alternative lists every card
        await pg.click("#bd-test .dv-bd-alt summary")
        await frames(pg)
        assert await pg.locator("#bd-test .dv-bd-table tbody tr").count() == 3
    run(browsers, body, "#c=board")


def test_ten_thousand_cards_are_a_bounded_number_of_nodes(browsers):
    async def body(pg):
        await pg.evaluate("""() => { const r = []; for (let i = 0; i < 10000; i++) { r.push({ id: 'c' + i, status: ['todo', 'doing', 'done'][i % 3], t: 'card ' + i }); } window.__rows = r; }""")
        await pg.evaluate(MAKE, {"rows": [], "columns": COLS, "card": {"title": "t"}})
        await pg.evaluate("window.__bd.destroy(); window.__bd = new window.__P.Board(document.getElementById('bd-test'), { rows: window.__rows, columns: { field: 'status', order: ['todo', 'doing', 'done'] }, card: { title: 't' } }); 0")
        await frames(pg, 3)
        assert await pg.locator("#bd-test .dv-bd-card").count() < 120
        await pg.evaluate("document.querySelector('#bd-test .dv-bd-cell[data-column=todo] .dv-bd-list').scrollTop = 100000")
        await frames(pg, 3)
        ids = await pg.eval_on_selector_all("#bd-test .dv-bd-cell[data-column=todo] .dv-bd-card", "els => els.map((e) => e.dataset.id)")
        assert ids and "c0" not in ids and len(ids) < 40
        assert (await pg.text_content("#bd-test .dv-bd-head")).endswith("3334")
    run(browsers, body, "#c=board")


@pytest.mark.parametrize("library, tag, prop, value, drawn", [
    ("drishti-views-board", "drishti-board", "rows", [{"id": "1", "status": "todo", "t": "x"}], ".dv-bd-card"),
    ("drishti-views-threads", "drishti-threads", "messages", [{"id": "a", "thread": "T", "author": "x", "at": 1, "body": "hi"}], ".dv-th-msg")])
def test_loading_a_part_alone_defines_its_element_and_loading_it_again_is_quiet(browsers, library, tag, prop, value, drawn):
    async def go():
        fetched = []
        async with browsers.page(1000, 700, route=router(fetched)) as pg:
            await pg.goto(ORIGIN + "/gallery/drishti_minimal.html?lib=" + library)
            await pg.wait_for_function("() => window.__minimal && document.querySelector('#minimal').getAttribute('data-state') !== 'loading'", timeout=30000)
            assert await pg.evaluate("(t) => !!customElements.get(t)", tag)
            await pg.evaluate("""([tag, prop, value]) => { const el = document.createElement(tag); el.id = 'el'; document.body.appendChild(el);
              el.options = tag === 'drishti-board' ? { columns: { field: 'status', order: ['todo'] }, card: { title: 't' } } : {}; el[prop] = value; }""", [tag, prop, value])
            await pg.wait_for_selector("#el " + drawn)
            # the library asked for again, its file run a second time and its install called by hand: nothing is thrown, the element stays
            await pg.evaluate("""async (lib) => { const E = window.Drishti.elements; await E.kernel.load(lib);
              const src = '/elements/' + lib + '/' + lib.replaceAll('-', '_') + '.js';
              await new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
              E.libs[lib].install(window); }""", library)
            assert await pg.locator("#el " + drawn).count() == 1
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=90)
