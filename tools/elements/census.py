#!/usr/bin/env python3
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
"""The render census of Elements (package M00b of the 3.7.0 modularization): a signature of what every page draws, so that "the pages draw
the same" is a comparison, not a belief.

    python3 tools/elements/census.py record [--out FOLDER] [--only PREFIX]   # run on a tree at v3.6.0 (the recorded file is the baseline)
    python3 tools/elements/census.py check  [--baseline FOLDER] [--only PREFIX]   # draw every page again and compare; exit 1 on a difference
    python3 tools/elements/census.py list                                 # the pages, by id

A **page** is one of: every gallery demo in the playground and in each tab of the documentation (``gallery:<demo>:playground``,
``gallery:<demo>:docs:<tab>``, the playground page's frame as ``...:frame``), and every mode of every harness page (``harness:<library>:<name>``).
Each is drawn on a made-up origin under the strict Content-Security-Policy of the browser tests, at 1500 x 1000 (the gallery) or the page's own
width, and read once ``Drishti.settled()`` says it is ready. What is read, from the body and every open shadow root and same-page frame:

* the **DOM** signature: each element's depth, tag, sorted classes, role, attributes (an id, and what points to one, is replaced by the
  order it first appears in, so a counter that moved does not show), its own text (whitespace collapsed);
* the **style** signature: 17 computed properties of each element (display, position, colour, background, font, spacing, borders, opacity,
  overflow, cursor) and
* the **box** signature: its width and height, rounded to a pixel.

A page's record holds the three hashes, the node count and two histograms (tags and classes) so a difference says where it is. What a page
legitimately changes between runs or releases is masked, in the page itself, before it is hashed: the Elements version, a bundle's size in
the playground's status line, "drawn in N ms", a timestamp. ``MASKS`` lists each, with its reason; nothing else is masked.

The record is stable when two runs agree (``check`` against a fresh ``record``): that is the acceptance of M00b."""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
ROOT = HERE.parents[1]
BASELINE = ROOT / "tests" / "baseline_v3_6_0" / "census"   # a folder: one file per gallery demo and per harness page (lanes re-record different pages without conflicts)
ORIGIN = "http://render.test"
DUMP: Path | None = None                   # --dump: the lines behind each hash are written here, to see what differs between two runs
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}
FRAME_HEADERS = {"content-security-policy": "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'self'"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
GALLERY = "/gallery/drishti_gallery.html"
#: the gallery is ready on a demo's stage or, with no demo named, on its home page (the browser test's READY)
GALLERY_READY = "() => window.__gallery && (document.querySelector('.gx-stage') || document.querySelector('.gx-home-hero')) && !document.querySelector('.drishti-state-loading:not([hidden])')"
DOC_TABS = ["examples", "api", "a11y", "changelog", "page"]

# What a page legitimately differs in between two runs or two releases, masked in the page before hashing. Each: (selector or '' for every
# text, regular expression, replacement, why). Nothing is masked silently: this is the whole list.
MASKS = [
    ("", r"\b{version}\b", "<elements-version>", "the Elements version is in the gallery's header, status and changelog"),
    (".gx-status", r"bundle [\d.,]+ [KM]?B, [\d,]+ lines", "bundle <size>", "a bundle's size changes when a library is cut"),
    ("", r"\b\d+(?:\.\d+)? ms\b", "<n> ms", "a time a page measured of itself (drawn in, layout in, frame)"),
    ("", r"\bec_\d+\b", "ec_<n>", "the chart engine's instance id is the time it was made"),
    ("", r"\b\d\d:\d\d:\d\d(?:\.\d+)?\b", "<hh:mm:ss>", "a clock, or the moment a demo's event was delivered"),
    ("", r"\b\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z\b", "<iso-time>", "a moment relative to now (a sample approval's times)"),
    ("", r"\b\d{4}-\d\d-\d\d \d\d:\d\d UTC\b", "<time UTC>", "a message's time in a thread sample, from now"),
    ("", r"\bdc-scale-\d+\b", "dc-scale-<n>", "a colour scale's gradient id is a random number"),
    ('drishti-grid:has([aria-label="Live rates tools"])', r"-?\b\d+(?:\.\d+)?\b", "<n>", "a figure the Connection example's mock feed moves between frames (its grid, found by its toolbar's label)"),
    (".gx-status", r"\btests: \d+ in Node\b", "tests: <n> in Node", "the count of Node tests a demo lists (generated into the catalogue) grows whenever a test is added"),
    ("[data-drishti-live]", r"\bSorted by Notional descending\b|\bPivot: 6 rows\b", "<announcement>",
     "the screen reader's announcement holds what was said last: the sorted grid and the pivot of the datasets page finish in either order"),
]

# Pages that cannot be compared, and why: each is drawn by something that moves on its own, so two runs on the same release differ. They are
# not drawn. Each is covered by its own suite (the events conformance vectors and the events, grid and tree browser tests).
LEFT_OUT = {
    "gallery:events-ticker:": "a mock feed at 10,000 messages a second",
    "gallery:events-inspector:": "an inspector over a ticking mock: its counts are the clock's",
    "gallery:events-faults:": "a mock that fails and recovers on timers: how many lines the log has is the clock's",
    "gallery:events-live-state:": "a mock feed: the log's length is the clock's",
    "gallery:events-why:": "the time a message was delivered, to the millisecond, in the page's own words",
    "gallery:server-rows:": "rows fetched from a server stand-in while the page is read: how many are drawn is the race's",
    "gallery:code-editor:": "the editor's lint line arrives from a timer after the page is ready",
    "gallery:threads:": "a reply that is written into the thread word by word on a timer",
    "gallery:spans:docs:page:": "a time axis from now (Date.now) in the page's own sample",
    "harness:events:inspector": "a ticking mock: its counts are the clock's",
}

# Gallery demos newer than 3.6.0 (each with the package that added it): the gallery's list of demos is on every gallery page, and a page of 3.6.0 did not
# list them. They are left out of the list the census reads (their own pages are covered by the library's tests); nothing else of a page is skipped.
NEW_DEMOS = {
    "run-compare": "i10b Vyuha ELM-025: run compare (drishti-tree-compare)",
    "agui-turn": "i10b Vyuha ELM-026: the AG-UI codec, reducer and turn view (drishti-events-agui)",
    "columnar-data": "grid parity E04: the columnar vectors and kernels of drishti-data-core",
    "columnar-rows": "grid parity E04: the columnar row model of drishti-grid-columnar",
    "server-blocks": "grid parity E07: the server-side row model, second form (drishti-grid-server)",
    "row-models": "grid parity E02: the row-model registry's demo (the grid library's)",
    "module-switcher": "the module model: the module switcher of drishti-modules",
    "grid-groups": "i10b grid slice: sticky group rows (drishti-grid-groups)",
}

# Links the gallery's Documents list gained since 3.6.0 (the generated Libraries page, M16): on every gallery page, left out like a new demo.
NEW_LINKS = {
    "docs/LIBRARIES.md": "the generated libraries page (M16)",
}

SIGNATURE_JS = r"""
(args) => {
  // a page is read at rest: an animation that ends (a fade, a flash) is played to its end first, so how far it ran on a slow machine is not read
  (document.getAnimations ? document.getAnimations() : []).forEach((a) => {
    try { const t = a.effect && a.effect.getComputedTiming(); if (t && isFinite(t.endTime)) { a.finish(); } } catch (e) { /* an animation that cannot end is left as it is */ }
  });
  const PROPS = ['display', 'position', 'color', 'background-color', 'font-size', 'font-weight', 'font-family', 'line-height', 'text-align', 'padding', 'margin',
                 'border-top-width', 'border-top-color', 'border-top-style', 'opacity', 'overflow', 'cursor'];
  const IDREF = new Set(['for', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-owns', 'aria-activedescendant', 'list', 'form']);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE', 'NOSCRIPT']);
  const ids = new Map();
  const idNo = (v) => { if (!ids.has(v)) { ids.set(v, '#' + (ids.size + 1)); } return ids.get(v); };
  const version = args.version.replace(/\./g, '\\.');
  const masks = args.masks.map((m) => [m[0], new RegExp(m[1].replace('{version}', version), 'g'), m[2]]);
  /* a mask's selector is matched once per document or shadow root, then each node asks whether a match holds it (closest() with :has
     on every node of a large page is far too slow) */
  const hosts = new Map();
  const within = (el, sel) => {
    const root = el.getRootNode ? el.getRootNode() : document;
    if (!hosts.has(root)) { hosts.set(root, new Map()); }
    const byRoot = hosts.get(root);
    if (!byRoot.has(sel)) { byRoot.set(sel, root.querySelectorAll ? Array.from(root.querySelectorAll(sel)) : []); }
    return byRoot.get(sel).some((h) => h.contains(el));
  };
  const mask = (el, text) => {
    masks.forEach((m) => { if (!m[0] || within(el, m[0])) { text = text.replace(m[1], m[2]); } });
    return text;
  };
  const dom = [], sty = [], box = [], tags = {}, classes = {};
  const newDemo = (li) => { const b = li.querySelector(':scope > .gx-nav-item'); return !!b && args.newDemos.indexOf(b.getAttribute('data-c')) >= 0; };
  const newOnly = (sec) => { const items = Array.from(sec.querySelectorAll('li')); return items.length > 0 && items.every(newDemo); };
  const walk = (el, depth, shadow) => {
    if (SKIP.has(el.tagName)) { return; }
    if (el.tagName === 'LI' && el.querySelector(':scope > code') && args.newLinks.indexOf(el.querySelector(':scope > code').textContent) >= 0) { return; }                // a link newer than 3.6.0 in the gallery's Docs list
    if (el.tagName === 'LI' && newDemo(el)) { return; }                                                       // a demo newer than 3.6.0 in the gallery's list
    if (el.tagName === 'SECTION' && el.classList.contains('gx-nav-lib') && newOnly(el)) { return; }
    const tag = el.tagName.toLowerCase();
    tags[tag] = (tags[tag] || 0) + 1;
    const cls = Array.from(el.classList).sort();
    cls.forEach((c) => { classes[c] = (classes[c] || 0) + 1; });
    const attrs = [];
    Array.from(el.attributes).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((a) => {
      if (a.name === 'class' || a.name === 'style') { return; }
      let v = a.value;
      if (a.name === 'id') { v = idNo(v); }
      else if (IDREF.has(a.name)) { v = v.split(/\s+/).map(idNo).join(' '); }
      else if ((a.name === 'href' || a.name === 'src') && v.charAt(0) === '#') { v = '#' + idNo(v.slice(1)); }
      attrs.push(a.name + '=' + mask(el, v));
    });
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') { attrs.push('value=' + mask(el, String(el.value)), 'checked=' + (!!el.checked)); }
    const text = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').replace(/\s+/g, ' ').trim();
    dom.push(depth + (shadow ? 's' : '') + '|' + tag + '|' + cls.join('.') + '|' + attrs.join(';') + '|' + mask(el, text));
    const cs = getComputedStyle(el);
    sty.push(PROPS.map((p) => cs.getPropertyValue(p)).join('|'));
    const r = el.getBoundingClientRect();
    box.push(Math.round(r.width) + 'x' + Math.round(r.height));
    if (el.shadowRoot) { Array.from(el.shadowRoot.children).forEach((c) => walk(c, depth + 1, true)); }
    Array.from(el.children).forEach((c) => walk(c, depth + 1, false));
  };
  // a masked text is laid out as its placeholder, so a width that follows the digits of a time or a clock is the same on every run
  const swapped = [];
  // two states that last a moment are read at rest, the same on a fast and a slow machine: a live grid's mark on a changed cell (dg-flash-up,
  // dg-flash-down) is taken off, so the cell shows its resting colours (which cells flash is the feed's timing, never the drawing), and the
  // grid's message (dg-toast, which hides itself after 2.6 s) is hidden
  const swap = (el) => {
    if (SKIP.has(el.tagName)) { return; }
    el.classList.remove('dg-flash-up', 'dg-flash-down');
    if (el.classList.contains('dg-toast')) { el.setAttribute('hidden', ''); }
    Array.from(el.childNodes).forEach((n) => {
      if (n.nodeType === 3) { const m = mask(el, n.nodeValue); if (m !== n.nodeValue) { swapped.push([n, n.nodeValue]); n.nodeValue = m; } }
    });
    if (el.shadowRoot) { Array.from(el.shadowRoot.children).forEach(swap); }
    Array.from(el.children).forEach(swap);
  };
  Array.from(document.body.children).forEach(swap);
  // the demos newer than 3.6.0 are taken out of the layout too (a list that holds them is taller), then put back
  const hidden = [];
  document.querySelectorAll('.gx-nav-lib').forEach((sec) => {
    const gone = newOnly(sec) ? [sec] : Array.from(sec.querySelectorAll('li')).filter(newDemo);
    gone.forEach((e) => { hidden.push([e, e.style.display]); e.style.display = 'none'; });
  });
  document.querySelectorAll('li').forEach((li) => { const c = li.querySelector(':scope > code'); if (c && args.newLinks.indexOf(c.textContent) >= 0) { hidden.push([li, li.style.display]); li.style.display = 'none'; } });
  Array.from(document.body.children).forEach((c) => walk(c, 0, false));
  hidden.forEach((x) => { x[0].style.display = x[1]; });
  swapped.forEach((x) => { x[0].nodeValue = x[1]; });
  return { dom: dom.join('\n'), style: sty.join('\n'), box: box.join('\n'), nodes: dom.length, tags: tags, classes: classes };
}
"""


def sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def elements_version(root: Path) -> str:
    return json.loads((root / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))["elements"]


def router(root: Path):
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0]
        f = root / path[1:] if path.startswith("/") else None
        if path == "/api/elements/visuals":
            return await r.fulfill(status=200, body='{"visuals": []}', headers={"content-type": "application/json"})
        if f and f.is_file():
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers.update(FRAME_HEADERS if path.endswith("drishti_playground-frame.html") else HEADERS)
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        return await r.fulfill(status=404, body="")
    return route


# The harness pages: (id, address, ready expression, width). Every mode the browser tests drive that draws the same twice; the modes that tick on
# a clock or need a server (the events ticker and hub) are not here, and say so in LEFT_OUT.
H = "/elements/"
R_HARNESS = "() => window.__harness && window.__harness.ready"
R_GRID = "() => window.__harness && window.__harness.ready && document.querySelector('.dg-row') && !document.querySelector('.dg-pending')"
R_SHELL = "() => window.__shell && window.__shell.ready"
LEFT_OUT["harness:events:ticker"] = "frames on a clock"
LEFT_OUT["harness:events:hub"] = "needs a feed address"


#: The library whose folder holds each harness (the nine old names were removed in 4.0.0; the page ids keep the name they were recorded under).
HARNESS_HOME = {"chart": "chart-core", "events": "events-core", "graph": "graph-core", "grid": "grid-view", "inputs": "inputs-core", "tree": "tree-core", "views": "views-core"}


def harness_pages() -> list[tuple[str, str, str, int]]:
    out: list[tuple[str, str, str, int]] = []

    def add(lib, name, page, query, ready, width=1400):
        out.append((f"harness:{lib}:{name}", f"{H}drishti-{HARNESS_HOME.get(lib, lib)}/{page}" + (("?" + query) if query else ""), ready, width))

    for v in ("board", "studio", "map", "link", "wave2"):
        add("chart", v, "drishti_harness.html", f"view={v}", R_HARNESS)
    add("chart", "board-light", "drishti_harness.html", "view=board&theme=light", R_HARNESS)
    add("chart", "studio-bar", "drishti_harness.html", "view=studio&kind=bar", R_HARNESS)
    for lay in ("studio", "side-by-side", "terminal"):
        add("designer", lay, "drishti_harness.html", f"layout={lay}", "() => window.__harness && window.__harness.ready && document.querySelector('#hx-canvas [data-dd-id]')")
    add("events", "queue", "drishti_harness.html", "mode=queue&ns=census", "() => window.__harness && (window.__harness.ready || window.__harness.error)")
    add("events", "queue-offline", "drishti_harness.html", "mode=queue&offline=1&ns=census-offline", "() => window.__harness && (window.__harness.ready || window.__harness.error)")
    for v in ("inspector", "table", "terminal", "lineage", "link", "big", "panel", "wave2"):
        add("graph", v, "drishti_harness.html", f"view={v}", R_HARNESS)
    add("graph", "big-nolayoutworker", "drishti_harness.html", "view=big&layoutWorker=false", R_HARNESS)
    add("graph", "wave2-table", "drishti_harness.html", "view=wave2&mode=table", R_HARNESS)
    for lay in ("wells", "panel", "terminal"):
        add("grid", f"pivot-{lay}", "drishti_harness.html", f"layout={lay}", R_GRID)
    add("grid", "pivot-wells-comfortable", "drishti_harness.html", "density=comfortable", R_GRID)
    add("grid", "pivot-wells-light", "drishti_harness.html", "theme=light", R_GRID)
    add("grid", "grid", "drishti_harness.html", "mode=grid", R_GRID)
    add("grid", "server", "drishti_harness.html", "mode=server&delay=0", R_GRID)
    add("grid", "matrix", "drishti_harness.html", "matrix=1", R_GRID)
    add("inputs", "default", "drishti_harness.html", "", "() => window.__harness && window.__harness.ready && document.querySelector('.dg-row') && document.querySelector('#hx-code .CodeMirror')")
    add("inputs", "four-eyes", "drishti_harness.html", "fourEyes=1", "() => window.__harness && window.__harness.ready && document.querySelector('.dg-row') && document.querySelector('#hx-code .CodeMirror')")
    add("inputs", "light-compact", "drishti_harness.html", "theme=light&density=compact", "() => window.__harness && window.__harness.ready && document.querySelector('.dg-row') && document.querySelector('#hx-code .CodeMirror')")
    for v in ("grid", "org", "sunburst", "icicle"):
        add("tree", v, "drishti_harness.html", f"view={v}", R_HARNESS)
        add("tree", f"{v}-lineage", "drishti_harness.html", f"view={v}&data=lineage", R_HARNESS)
    add("tree", "grid-edit", "drishti_harness.html", "view=grid&edit=1", R_HARNESS)
    for i in range(1, 25):
        add("views", f"V{i:03d}", "drishti_harness.html", f"view=V{i:03d}", R_HARNESS)
    add("views", "V001-noshadow", "drishti_harness.html", "view=V001&shadow=0", R_HARNESS)
    add("views", "V001-phone", "drishti_harness.html", "view=V001&width=420", R_HARNESS)
    add("views", "V002-light", "drishti_harness.html", "view=V002&theme=light", R_HARNESS)
    add("views", "shell", "drishti_shell-harness.html", "", R_SHELL)
    add("views", "shell-signed-out", "drishti_shell-harness.html", "signed=0", R_SHELL)
    add("views", "shell-page", "drishti_shell-harness.html", "page=1", R_SHELL)
    return out


def pages(root: Path = ROOT) -> list[str]:
    """The ids of the harness pages; the gallery's are read from the page (its demos) when drawn."""
    return [p[0] for p in harness_pages()]


def left_out(page_id: str) -> str | None:
    """Why a page is not compared (LEFT_OUT), or None."""
    return next((why for prefix, why in LEFT_OUT.items() if page_id.startswith(prefix)), None)


CENSUS_DAY = "2026-12-29T21:00:00Z"
"""The day the census pages are read on: the record was made that day, and a page that shows today's date (an as-of picker, a shell's
date, a dataset's dates relative to today) draws the same on every later day. The page's clock still runs from that moment."""
FIXED_DAY_JS = ("(() => { const R = Date; const off = R.parse('" + CENSUS_DAY + "') - R.now(); "
                "class D extends R { constructor(...a) { if (a.length === 0) { super(R.now() + off); } else { super(...a); } } "
                "static now() { return R.now() + off; } } "
                "window.Date = D; })();")


HOLD_TICKERS_JS = ("(() => { const set = window.setInterval; window.setInterval = function (fn, ms, ...rest) { "
                   "return set.call(window, (ms >= 1000 ? () => {} : fn), ms, ...rest); }; })();")
"""A page is read in its first state: a ticker of a second or slower (the live demos' patches, a clock) is held, so that the figure read does not
depend on how many seconds a slow machine took to settle (the recorded 3.6.0 pages were read before the first tick; a record that depends on the
race is no record)."""


DEPRECATIONS_JS = """() => { const k = window.Drishti && window.Drishti.elements && window.Drishti.elements.kernel;
  return k && typeof k.deprecations === 'function' ? k.deprecations().map((d) => (d && d.name) || String(d)) : []; }"""
"""The earlier spellings (RENAMED of drishti-grid-model) the page used: the gallery and the harness pages use the new names only, so a page
that ends with one is a finding of its own, beside the drawing."""


async def stable(frame, args: dict, agree: int = 2, tries: int = 14) -> dict:
    """The signature once ``agree`` reads in a row, 250 ms apart, are the same: a chart's engine loads and draws, and an editor writes its
    text, after the page says it is settled."""
    last, same = None, 1
    for _ in range(tries):
        sig = await frame.evaluate(SIGNATURE_JS, args)
        key = (sig["dom"], sig["box"], sig["style"])
        same = same + 1 if key == last else 1
        if same >= agree:
            return sig
        last = key
        await frame.page.wait_for_timeout(250)
    return sig


async def read(page, root: Path, label: str, into: dict, agree: int = 2) -> None:
    """Records the signature of the page's document and of every frame in it under ``label``."""
    args = {"masks": MASKS, "version": elements_version(root), "newDemos": list(NEW_DEMOS), "newLinks": list(NEW_LINKS)}
    for i, fr in enumerate(page.frames):
        key = label if fr == page.main_frame else f"{label}:frame{i}"
        if left_out(key):
            continue
        try:
            await fr.wait_for_function("() => !!document.body", timeout=15000)
            if await fr.evaluate("() => !!(window.Drishti && window.Drishti.settled)"):
                await fr.evaluate("() => window.Drishti.settled({ quiet: 50, timeout: 30000, animations: true })")
            sig = await stable(fr, args, agree)
        except Exception as e:                                     # a frame that cannot be read is recorded as such: it is a difference
            into[key] = {"error": str(e).splitlines()[0][:200]}
            continue
        if DUMP:
            for part in ("dom", "style", "box"):
                (DUMP / (re.sub(r"[^\w.-]+", "_", key) + "." + part)).write_text(sig[part] + "\n", encoding="utf-8")
        into[key] = {"nodes": sig["nodes"], "dom": sha(sig["dom"]), "style": sha(sig["style"]), "box": sha(sig["box"]),
                     "tags": dict(sorted(sig["tags"].items())), "classes": dict(sorted(sig["classes"].items()))}
        try:
            used = await fr.evaluate(DEPRECATIONS_JS)
        except Exception:                                          # noqa: BLE001 - a frame gone after its read: nothing to say
            used = []
        if used:
            into[key]["deprecations"] = sorted(set(used))


async def draw_harness(browsers, root: Path, spec, into: dict) -> None:
    pid, address, ready, width = spec
    async with browsers.page(width, 1000, route=router(root)) as pg:
        await pg.add_init_script(HOLD_TICKERS_JS)
        await pg.add_init_script(FIXED_DAY_JS)
        await pg.goto(ORIGIN + address, wait_until="load")
        await pg.wait_for_function(ready, timeout=45000)
        await read(pg, root, pid, into, agree=4)                   # a harness page is drawn by several parts, some on timers
        if pg.errors and pid in into:
            into[pid]["page_errors"] = list(pg.errors)


async def gallery_ids(browsers, root: Path) -> list[str]:
    async with browsers.page(1500, 1000, route=router(root)) as pg:
        await pg.goto(ORIGIN + GALLERY, wait_until="load")
        await pg.wait_for_function(GALLERY_READY, timeout=45000)
        return await pg.evaluate("() => window.__gallery.demos.map((d) => d.id)")


async def draw_gallery(browsers, root: Path, demo: str, into: dict) -> None:
    try:
        await draw_gallery_page(browsers, root, demo, into)
    except Exception as e:                                         # noqa: BLE001 - name the demo
        raise RuntimeError(f"gallery demo {demo}: {str(e).splitlines()[0]}") from e


async def draw_gallery_page(browsers, root: Path, demo: str, into: dict) -> None:
    async with browsers.page(1500, 1000, route=router(root)) as pg:
        await pg.add_init_script(HOLD_TICKERS_JS)
        await pg.add_init_script(FIXED_DAY_JS)
        await pg.goto(f"{ORIGIN}{GALLERY}#mode=playground&c={demo}", wait_until="load")
        await pg.wait_for_function(GALLERY_READY, timeout=45000)
        try:                                                       # a demo whose target is gone before the check never leaves "checking": its status says so
            await pg.wait_for_function("() => !(document.querySelector('.gx-status') || {textContent: ''}).textContent.includes('checking')", timeout=8000)
        except Exception:                                          # noqa: BLE001 - a timeout is a finding of the record, not of the tool
            pass
        await read(pg, root, f"gallery:{demo}:playground", into)
        await pg.click(".gx-seg-btn[data-mode=docs]")
        await pg.wait_for_selector(".gx[data-mode=docs] .gx-doctabs", timeout=15000)
        for tab in DOC_TABS:
            await pg.click(f".gx-doctabs [data-tab={tab}]")
            await pg.wait_for_selector(f".gx-doctabs [data-tab={tab}][aria-selected=true]", timeout=15000)
            # the click redrew what is under the pointer; a busy machine marks the new tab hovered late, so the pointer is put on it again
            await pg.hover(f".gx-doctabs [data-tab={tab}]")
            if tab == "page":                                       # the page's frame draws after the editors: wait for its own word (or for the note that there is no page)
                await pg.wait_for_function("() => !document.querySelector('.gx-page') || /^Drawn from/.test((document.querySelector('[data-page-status]') || {textContent: ''}).textContent) || !document.querySelector('[data-page-error]').hidden", timeout=30000)
            await read(pg, root, f"gallery:{demo}:docs:{tab}", into)
        if pg.errors and f"gallery:{demo}:playground" in into:
            into[f"gallery:{demo}:playground"]["page_errors"] = list(pg.errors)


async def census(browsers, root: Path = ROOT, only: str = "", demos: list[str] | None = None) -> dict:
    """Draws every page and returns id -> record. ``only``: pages whose id starts with this; ``demos``: just these gallery demos."""
    out: dict = {}
    demos_all = await gallery_ids(browsers, root)
    demos = demos_all if demos is None else demos
    jobs = [draw_gallery(browsers, root, d, out) for d in demos if (not only or f"gallery:{d}".startswith(only)) and not left_out(f"gallery:{d}:")]
    jobs += [draw_harness(browsers, root, spec, out) for spec in harness_pages() if spec[0].startswith(only)]
    await asyncio.gather(*jobs)
    out["__demos__"] = demos_all
    return dict(sorted(out.items()))


def record_file(root: Path, page_id: str) -> Path:
    """The file of a page's record: a gallery demo's pages (playground and every docs tab) share ``gallery/<demo>.json``; a harness page has
    ``harness/<library>__<name>.json``; the list of demos is ``demos.json``."""
    if page_id == "__demos__":
        return root / "demos.json"
    kind, _, rest = page_id.partition(":")
    if kind == "gallery":
        return root / "gallery" / (rest.split(":")[0] + ".json")
    return root / "harness" / (rest.replace(":", "__") + ".json")


def save_record(root: Path, got: dict, only: str = "") -> None:
    """Writes ``got`` as one file per page group. A whole record (``only`` empty) replaces the folder's files; a partial one rewrites just its own."""
    groups: dict[Path, dict] = {}
    for k, v in got.items():
        groups.setdefault(record_file(root, k), {})[k] = v
    if not only:
        for old in root.rglob("*.json"):
            if old not in groups:
                old.unlink()
    for f, doc in groups.items():
        if only and f.name == "demos.json":
            continue
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(doc, indent=1, sort_keys=True) + "\n", encoding="utf-8")


def load_record(root: Path) -> dict:
    """Reads the folder back into the one dict ``compare`` takes (and that ``census`` returns)."""
    out: dict = {}
    for f in sorted(root.rglob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        out.update(d)
    return dict(sorted(out.items()))


def compare(then: dict, now: dict, only: str = "") -> list[str]:
    """What differs between two censuses, in words: a missing page, an error, which hash, and the tags and classes that changed."""
    problems = []
    for k, w in then.items():
        if only and not k.startswith(only) and k != "__demos__":
            continue
        if left_out(k):
            continue
        g = now.get(k)
        if k == "__demos__":
            if not only and g != w:
                problems.append(f"the gallery's demos differ: only in 3.6.0 {sorted(set(w) - set(g or []))}, only now {sorted(set(g or []) - set(w))}")
            continue
        if g is None:
            problems.append(f"{k}: not drawn")
            continue
        if g.get("deprecations"):
            problems.append(f"{k}: the page used earlier spellings {g['deprecations']} (write the new names)")
        if "error" in g or "error" in w or g.get("page_errors") != w.get("page_errors"):
            if g != w:
                problems.append(f"{k}: {g.get('error') or g.get('page_errors')} against {w.get('error') or w.get('page_errors')}")
            continue
        bad = [h for h in ("dom", "style", "box") if g[h] != w[h]]
        if bad:
            t = {n: (w["tags"].get(n, 0), g["tags"].get(n, 0)) for n in set(w["tags"]) | set(g["tags"]) if w["tags"].get(n, 0) != g["tags"].get(n, 0)}
            c = {n: (w["classes"].get(n, 0), g["classes"].get(n, 0)) for n in set(w["classes"]) | set(g["classes"]) if w["classes"].get(n, 0) != g["classes"].get(n, 0)}
            problems.append(f"{k}: {'+'.join(bad)} differ; nodes {w['nodes']} -> {g['nodes']}; tags {dict(list(sorted(t.items()))[:6])}; classes {dict(list(sorted(c.items()))[:6])}")
    return problems


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("what", choices=["record", "check", "list"])
    ap.add_argument("--out", default=str(BASELINE), help="record: the folder written")
    ap.add_argument("--baseline", default=str(BASELINE), help="check: the folder compared with")
    ap.add_argument("--only", default="", help="only pages whose id starts with this (harness:grid, gallery:chart)")
    ap.add_argument("--dump", help="a folder: write the lines behind each hash there (diff two runs to see what moves)")
    a = ap.parse_args(argv)
    if a.dump:
        global DUMP
        DUMP = Path(a.dump)
        DUMP.mkdir(parents=True, exist_ok=True)
    if a.what == "list":
        print("\n".join(pages()))
        return 0
    sys.path.insert(0, str(ROOT / "tests"))
    from browser_harness import Browsers
    b = Browsers().start()
    try:
        got = b.run(census(b, ROOT, a.only), timeout=3000)
    finally:
        b.close()
    if a.what == "record":
        save_record(Path(a.out), got, a.only)
        print(f"census: {len(got) - 1} documents recorded in {a.out}")
        return 0
    problems = compare(load_record(Path(a.baseline)), got, a.only)
    for p in problems:
        print(p, file=sys.stderr)
    print(f"census: {len(got) - 1} documents drawn, {len(problems)} differ")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
