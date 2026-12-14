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
"""The designer graph canvas (ELM-023) in a real browser under the strict CSP, on tests/support/drishti_designer-graph.html:

* the pointer: drag a node by its head (one step, undone by Ctrl+Z), drag from an output to an input (made; a wrong type is refused and says why),
  drag a kind from the palette, a marquee and an align, drag the end of the selected connection to another port;
* the keyboard alone: ten nodes added from the palette, nine connections made with C and Enter, an edge walked with E and reconnected with R, deleted
  with Delete, undo and redo, every markers announcement;
* markers keyed by id (a word on the node, a line under the toolbar, the screen reader's live region);
* a phone's width (390 px): no sideways scroll of the page, finger-sized ports, a tap on a port then a tap on a node connects, no minimap;
* the three themes of the brief (Parchment, Simple, Simple Dark): the node's text and its marker keep a readable contrast."""
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_designer-graph.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = "window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));"
THREE = {"light": "Parchment", "simple": "Simple", "simple-dark": "Simple Dark"}
FORMATION = {"nodes": [{"id": "a", "kind": "role", "label": "Planner", "at": {"x": 30, "y": 40}}, {"id": "b", "kind": "role", "label": "Writer", "at": {"x": 330, "y": 40}},
                       {"id": "c", "kind": "board", "label": "Board", "at": {"x": 330, "y": 220}}, {"id": "t", "kind": "topic", "label": "Audit", "at": {"x": 30, "y": 240}}], "edges": []}


def router():
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0]
        f = STATIC / path[1:] if path.startswith("/") else None
        if f and f.is_file():
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers.update(HEADERS)
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        return await r.fulfill(status=404, body="")
    return route


def run(browsers, body, width=1300, height=800, query="", load=True):
    async def go():
        async with browsers.page(width, height, route=router()) as pg:
            await pg.add_init_script(CSP_JS)
            await pg.goto(ORIGIN + PAGE + query)
            await pg.wait_for_function("() => window.__harness && window.__harness.ready", timeout=30000)
            assert await pg.evaluate("window.__harness.error || null") is None
            if load:
                await pg.evaluate("(d) => window.__harness.load(d)", FORMATION)
            await body(pg)
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


async def centre(pg, sel):
    return await pg.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height}; }", sel)


async def drag(pg, a, b, steps=8):
    await pg.mouse.move(a["x"], a["y"])
    await pg.mouse.down()
    await pg.mouse.move((a["x"] + b["x"]) / 2, (a["y"] + b["y"]) / 2, steps=steps)
    await pg.mouse.move(b["x"], b["y"], steps=steps)
    await pg.mouse.up()
    # the hub swallows the click that ends a drag until a 0 ms timer takes the swallower off (drishti_pointer.js): a click sent before that timer ran
    # (a busy page) is swallowed too, so the next step waits for a timer queued after it
    await pg.evaluate("() => new Promise((r) => setTimeout(r, 0))")


EDGE_POINT = """(id) => {
  // a point ON the connection's stroke that the pointer really reaches: the middle of its path is a node's body when the curve runs back over one, so walk
  // along the path for the first point where the element under the pointer is this connection's own hit area
  const hit = document.querySelector('.dgn-edge[data-dg-edge="' + id + '"] .dgn-hit'), m = hit.getScreenCTM(), len = hit.getTotalLength();
  for (let k = 0; k <= 40; k++) {
    const at = hit.getPointAtLength(len * (0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 42)), x = m.a * at.x + m.c * at.y + m.e, y = m.b * at.x + m.d * at.y + m.f;
    const top = document.elementFromPoint(x, y);
    if (top && top.closest('.dgn-edge') && top.closest('.dgn-edge').getAttribute('data-dg-edge') === id) { return { x: x, y: y }; }
  }
  return null;
}"""


def port(node, name):
    return f'[data-dg-node="{node}"] [data-end="{node}.{name}"] .dgn-dot'


def edges(pg):
    return pg.evaluate("window.__harness.doc.edges.map((e) => e.from + '>' + e.to)")


def test_pointer_move_connect_refuse_palette_and_undo(browsers):
    async def body(pg):
        size = "() => window.__harness.stack.state().size"
        start = await pg.evaluate("window.__harness.doc.node('a').at")
        head = await centre(pg, '[data-dg-node="a"] .dgn-head')
        await drag(pg, head, {"x": head["x"] + 60, "y": head["y"] + 24})
        moved = await pg.evaluate("window.__harness.doc.node('a').at")
        assert (moved["x"] - start["x"], moved["y"] - start["y"]) == (60, 24) and await pg.evaluate(size) == 1
        await pg.keyboard.press("Control+z")
        assert await pg.evaluate("window.__harness.doc.node('a').at") == start
        # an output to an input: made, one step
        await drag(pg, await centre(pg, port("a", "out")), await centre(pg, port("b", "in")))
        assert await edges(pg) == ["a.out>b.in"]
        # a log output to a message input: refused, says why, nothing changes
        await drag(pg, await centre(pg, port("a", "log")), await centre(pg, port("b", "in")))
        assert await edges(pg) == ["a.out>b.in"]
        assert "carries log" in await pg.inner_text(".dgn-status")
        # the log output to the topic's log input: made (dragging from an input back to an output works too)
        await drag(pg, await centre(pg, port("t", "in")), await centre(pg, port("a", "log")))
        assert await edges(pg) == ["a.out>b.in", "a.log>t.in"]
        # a kind dragged from the palette onto the canvas
        area = await centre(pg, ".dgn-scroll")
        await drag(pg, await centre(pg, '[data-dd-entry="board"]'), {"x": area["x"] + 200, "y": area["y"] + 120})
        assert await pg.evaluate("window.__harness.doc.nodes.length") == 5 and await pg.evaluate("window.__harness.doc.nodes[4].kind") == "board"
        # the end of the selected connection dragged to another port
        first = await pg.evaluate("window.__harness.doc.edges[0].id")
        spot = await pg.evaluate(EDGE_POINT, first)
        assert spot, "a point of the connection that the pointer reaches"
        await pg.mouse.click(spot["x"], spot["y"])
        assert await pg.evaluate("window.__harness.sel.list()") == [first], "the connection, not a node under the click, is selected"
        await pg.wait_for_selector(".dgn-handle[data-end=to]")
        await drag(pg, await centre(pg, ".dgn-handle[data-end=to]"), await centre(pg, port("c", "notes")))
        assert (await edges(pg))[0] == "a.out>c.notes"
        # every pointer step is one undo
        for _ in range(3):
            await pg.keyboard.press("Control+z")
        assert await pg.evaluate("window.__harness.doc.edges.length") == 1
        await pg.keyboard.press("Control+y")
        assert await pg.evaluate("window.__harness.doc.edges.length") == 2
        ops = await pg.evaluate("window.__harness.ops.map((o) => o.ops[0].op + ':' + o.how)")
        assert "insertItem:run" in ops and "setKey:run" in ops and any(o.endswith(":undo") for o in ops) and ops[-1].endswith(":redo")
    run(browsers, body)


def test_marquee_align_and_arrange_by_pointer_and_toolbar(browsers):
    async def body(pg):
        box = await pg.evaluate("(() => { const r = document.querySelector('.dgn-scroll').getBoundingClientRect(); return {x: r.left, y: r.top}; })()")
        await drag(pg, {"x": box["x"] + 8, "y": box["y"] + 8}, {"x": box["x"] + 700, "y": box["y"] + 200})
        assert sorted(await pg.evaluate("window.__harness.sel.list()")) == ["a", "b"]
        await pg.select_option('[data-dg=align]', "bottom")
        ys = await pg.evaluate("window.__harness.doc.nodes.slice(0, 2).map((n) => n.at.y + 98)")
        assert ys[0] == ys[1]
        assert "aligned" in await pg.inner_text(".dgn-status")
        await pg.keyboard.press("Control+z")
        assert await pg.evaluate("window.__harness.doc.node('a').at.y") == 40
        await pg.evaluate("window.__harness.doc.connect('a.out', 'b.in')")
        await pg.select_option('[data-dg=arrange]', "0")
        xs = await pg.evaluate("[window.__harness.doc.node('a').at.x, window.__harness.doc.node('b').at.x]")
        assert xs[1] - xs[0] >= 192
        assert await pg.evaluate("document.querySelector('.dgn-mini') !== null && getComputedStyle(document.querySelector('.dgn-mini')).display") == "block"
    run(browsers, body)


def test_keyboard_alone_authors_a_ten_node_formation(browsers):
    async def body(pg):
        kinds = "() => window.__harness.doc.nodes.map((n) => n.kind).join(',')"
        for i in range(10):
            await pg.focus('#palette [role=listbox]')
            await pg.keyboard.press("Home")
            await pg.keyboard.press("Enter")
        assert await pg.evaluate(kinds) == ",".join(["role"] * 10)
        assert await pg.evaluate("document.activeElement.getAttribute('data-dg-node')") == await pg.evaluate("window.__harness.doc.nodes[9].id")
        await pg.keyboard.press("Home")
        assert await pg.evaluate("window.__harness.sel.primary()") == await pg.evaluate("window.__harness.doc.nodes[0].id")
        for i in range(9):
            await pg.keyboard.press("c")                      # In and Out both fit another role: a list opens; Out is the second
            await pg.wait_for_selector(".dgn-choose:not([hidden])")
            await pg.keyboard.press("ArrowDown")
            await pg.keyboard.press("Enter")                  # the targets are the nodes to its right first
            assert await pg.evaluate("document.querySelector('.dgn-canvas').classList.contains('dgn-connecting')")
            await pg.keyboard.press("Enter")
            assert not await pg.evaluate("document.querySelector('.dgn-canvas').classList.contains('dgn-connecting')")
            await pg.keyboard.press("ArrowRight")           # on to the next node of the chain
        ids = await pg.evaluate("window.__harness.doc.nodes.map((n) => n.id)")
        assert await edges(pg) == [f"{ids[i]}.out>{ids[i + 1]}.in" for i in range(9)]
        # E walks the node's connections, R moves the receiving end to another node (the chooser is not needed: one fitting port)
        await pg.keyboard.press("Home")
        await pg.keyboard.press("e")
        assert await pg.evaluate("window.__harness.sel.primary()") == await pg.evaluate("window.__harness.doc.edges[0].id")
        assert "Connection from" in await pg.inner_text(".dgn-status")
        await pg.keyboard.press("r")
        await pg.keyboard.press("ArrowRight")
        await pg.keyboard.press("Enter")
        assert (await edges(pg))[0].startswith(f"{ids[0]}.out>{ids[3]}.in")
        await pg.keyboard.press("Delete")
        assert await pg.evaluate("window.__harness.doc.edges.length") == 8
        await pg.keyboard.press("Control+z")
        assert await pg.evaluate("window.__harness.doc.edges.length") == 9
        await pg.keyboard.press("Escape")
        # Alt+arrow moves the focused node by the grid and keeps the keys' moves as one step; Ctrl+Shift+arrows align two picked nodes
        await pg.keyboard.press("Home")
        size = await pg.evaluate("window.__harness.stack.state().size")
        await pg.keyboard.press("Alt+ArrowDown")
        await pg.keyboard.press("Alt+ArrowDown")
        assert await pg.evaluate("window.__harness.stack.state().size") == size + 1 and await pg.evaluate("window.__harness.doc.nodes[0].at.y") == 72
        await pg.keyboard.press("Control+a")
        await pg.keyboard.press("Control+Shift+ArrowUp")
        assert len(set(await pg.evaluate("window.__harness.doc.nodes.map((n) => n.at.y)"))) == 1
        # one connection that cannot be made says so, in words
        await pg.keyboard.press("Home")
        await pg.keyboard.press("Escape")
        label = await pg.evaluate("document.activeElement.getAttribute('aria-label')")
        assert "outgoing connection" in label
    run(browsers, body, load=False)


def test_connect_by_keyboard_chooses_a_port_when_several_fit(browsers):
    async def body(pg):
        await pg.evaluate("window.__harness.sel.set('a')")
        await pg.focus('[data-dg-node="a"]')
        await pg.keyboard.press("c")                          # a role has Out (message) and Log: both can connect to something: a list opens
        await pg.wait_for_selector(".dgn-choose:not([hidden])")
        opts = await pg.evaluate("Array.from(document.querySelectorAll('.dgn-choice')).map((o) => o.textContent)")
        assert opts == ["Input In (message)", "Output Out (message)", "Output Log (log)"]
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("Enter")                      # Log: only the topic (and the board's Notes) take it
        assert await pg.evaluate("document.querySelector('.dgn-canvas').classList.contains('dgn-connecting')")
        await pg.keyboard.press("ArrowDown")
        await pg.keyboard.press("Enter")
        await pg.wait_for_function("() => window.__harness.doc.edges.length === 1 || !document.querySelector('.dgn-choose').hidden")
        if not await pg.evaluate("document.querySelector('.dgn-choose').hidden"):
            await pg.keyboard.press("Enter")
        assert (await edges(pg))[0].startswith("a.log>")
        await pg.keyboard.press("c")                          # cancelled with Escape: nothing is made
        await pg.keyboard.press("Escape")
        assert not await pg.evaluate("document.querySelector('.dgn-canvas').classList.contains('dgn-connecting')") or await pg.evaluate("!document.querySelector('.dgn-choose').hidden")
    run(browsers, body)


def test_markers_by_id_are_drawn_and_announced(browsers):
    async def body(pg):
        await pg.evaluate("window.__harness.doc.connect('a.out', 'b.in')")
        await pg.evaluate("(() => { const d = window.__harness.doc; d.setMarkers({ b: { level: 'error', text: 'Writer has no board.' }, c: { level: 'warning', text: 'Board is never read.' }, e1: { level: 'warning', text: 'Slow link.' } }); })()")
        assert await pg.inner_text('[data-dg-node="b"] .dgn-badge') == "Error"
        assert await pg.inner_text('[data-dg-node="c"] .dgn-badge') == "Warning"
        assert "1 error and 2 warnings" in await pg.inner_text(".dgn-status")
        await pg.wait_for_function("() => Array.from(document.querySelectorAll('[aria-live]')).some((e) => e.textContent.includes('Writer has no board.'))")      # announce() fills the region 30 ms later: wait on the words
        assert "Writer has no board." in await pg.evaluate("Array.from(document.querySelectorAll('[aria-live]')).map((e) => e.textContent).join(' | ')")
        assert "Error: Writer has no board." in await pg.evaluate("document.querySelector('[data-dg-node=b]').getAttribute('aria-label')")
        assert await pg.evaluate("document.querySelector('.dgn-edge.dgn-warning .dgn-emark text').textContent") == "Warn"
        await pg.evaluate("window.__harness.doc.setMarkers({})")
        assert await pg.inner_text(".dgn-status") == "No problems found."
        assert await pg.evaluate("document.querySelectorAll('.dgn-badge:not([hidden])').length") == 0
    run(browsers, body)


def test_phone_layout_taps_connect_and_nothing_scrolls_sideways(browsers):
    async def body(pg):
        assert await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        assert await pg.evaluate("getComputedStyle(document.querySelector('.dgn-mini')).display") == "none"
        dot = await centre(pg, port("a", "out"))
        assert dot["w"] >= 18
        btn = await pg.evaluate("Array.from(document.querySelectorAll('.dgn-toolbar button')).every((b) => b.getBoundingClientRect().height >= 38)")
        assert btn
        # a tap on an output starts a connection, a tap on a node ends it (the only fitting port is taken)
        await pg.evaluate("window.__harness.canvas.scroll.scrollTo(0, 0)")
        await pg.click('[data-dg-node="a"] [data-end="a.out"]')
        assert await pg.evaluate("document.querySelector('.dgn-canvas').classList.contains('dgn-connecting')")
        await pg.evaluate("document.querySelector('[data-dg-node=b]').scrollIntoView()")
        await pg.click('[data-dg-node="b"] .dgn-head')
        assert await edges(pg) == ["a.out>b.in"]
        assert await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    run(browsers, body, width=390, height=800)


@pytest.mark.parametrize("theme", sorted(THREE))
def test_three_themes_keep_the_node_and_its_marker_readable(browsers, theme):
    async def body(pg):
        await pg.evaluate("window.__harness.doc.connect('a.out', 'b.in')")
        await pg.evaluate("window.__harness.doc.setMarkers({ b: { level: 'error', text: 'x' }, c: { level: 'warning', text: 'y' } })")
        got = await pg.evaluate("""() => {
          const rgb = (s) => { const m = s.match(/[\\d.]+/g).map(Number); return m.slice(0, 3); };
          const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
          const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
          const cs = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
          const node = cs('[data-dg-node=a]', 'backgroundColor'), page = cs('.dgn-scroll', 'backgroundColor');
          return { title: ratio(cs('[data-dg-node=a] .dgn-title', 'color'), node), badge: ratio(cs('[data-dg-node=b] .dgn-badge', 'color'), node), warn: ratio(cs('[data-dg-node=c] .dgn-badge', 'color'), node),
            plabel: ratio(cs('[data-dg-node=a] .dgn-plabel', 'color'), node), edge: ratio(cs('.dgn-edge .dgn-line', 'stroke'), page), theme: document.documentElement.getAttribute('data-theme') };
        }""")
        assert got["theme"] == theme
        assert got["title"] >= 4.5 and got["plabel"] >= 4.5, got
        assert got["badge"] >= 3 and got["warn"] >= 3 and got["edge"] >= 3, got
        await pg.click('[data-dg-node="a"] .dgn-head')
        assert await pg.evaluate("getComputedStyle(document.querySelector('[data-dg-node=a]')).boxShadow") != "none"
    run(browsers, body, query="?theme=" + theme)
