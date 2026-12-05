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
"""A minimal page per library (plan section 3.4): ``gallery/drishti_minimal.html?lib=<name>`` under the strict content security policy of the
other browser tests (nothing inline, nothing from outside). For every library of the manifest, and for the kernel alone, it asserts:

* the requests made are EXACTLY the library's closure from the manifest (the kernel's bundle, then each library's bundle, style sheets and
  vendored engine scripts): nothing more is the proof that it loads alone;
* it registered, with no page error, no console error and no CSP report;
* the custom elements and the registry points that appeared are the ones the manifest declares (``elements``, ``provides``) and no others
  (a library that has not yet declared its elements is held in UNDECLARED, which only shrinks: a package that declares them empties it);
* its own style sheet draws (a class rule of it changes an element's computed style).

``?lib=drishti-kernel`` (or drishti-core, until M04) is the page that proves the kernel runs with zero optional libraries."""
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.spread

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import manifest as manifests  # noqa: E402

ORIGIN = "http://minimal.test"
PAGE = "/gallery/drishti_minimal.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
PAGE_FILES = {PAGE, "/gallery/drishti_minimal.js"}
KERNELS = ("drishti-kernel", "drishti-core")

LIBS = manifests.load(ROOT / "elements")["libraries"]
KERNEL = next(n for n in KERNELS if n in LIBS)

#: Custom elements a library defines but its manifest does not declare yet: {library: [element names]}. Only shrinks: the package that
#: gives a library its `elements` field removes its line.
UNDECLARED: dict[str, list[str]] = {
    "drishti-inputs": ["drishti-button", "drishti-button-group", "drishti-code", "drishti-code-diff", "drishti-column-map", "drishti-combobox", "drishti-date",
                       "drishti-date-range", "drishti-datetime", "drishti-file-drop", "drishti-filter-bar", "drishti-form", "drishti-multiselect",
                       "drishti-nav-list", "drishti-select", "drishti-split", "drishti-switch", "drishti-tabs", "drishti-time", "drishti-tree-picker"],
    "drishti-chart": ["drishti-chart"],
    "drishti-tree": ["drishti-spans", "drishti-tree"],
    "drishti-graph": ["drishti-graph"],
    "drishti-designer": ["drishti-designer-shell", "drishti-inspector", "drishti-layout-canvas", "drishti-outline", "drishti-palette", "drishti-yaml-pane"],
    "drishti-views": ["drishti-inert", "elements-view"],
}


def bundle(lib):
    return f"/elements/{LIBS[lib].get('bundle') or lib + '/drishti_' + lib[len('drishti-'):].replace('-', '_') + '.js'}"


def closure(name):
    """The libraries the loader brings for a name, deepest first (what ``requirements`` of drishti-core does: a legacy pack's members are in its
    one file, so what it requires of them is not fetched again)."""
    out = []

    def visit(n):
        held = LIBS[n].get("legacy") or []
        for r in LIBS[n].get("requires") or []:
            if r not in held and not any(r in (LIBS[o].get("legacy") or []) for o in out):      # nor what a pack already in the chain holds
                visit(r)
        if n not in out:
            out.append(n)
    visit(name)
    return out


def registered(name):
    """The libraries that are on the page afterwards: the closure, and what each pack in it holds (they register as themselves as the pack loads)."""
    out = list(closure(name))
    for n in list(out):
        out += [m for m in LIBS[n].get("legacy") or [] if m not in out]
    return out


def expected_requests(lib):
    """The files the minimal page asks for: the page's two, the kernel's bundle, and for each library in the closure its sheets, its vendored
    engine scripts and its bundle (the kernel's is on the page already)."""
    want = set(PAGE_FILES) | {bundle(KERNEL)}
    for n in closure(KERNEL if lib in KERNELS else lib):
        want |= {"/" + c for c in LIBS[n].get("css") or []} | {"/" + s for s in LIBS[n].get("scripts") or []}
        if n != KERNEL:
            want.add(bundle(n))
    return want


def router(fetched):
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0]
        f = ROOT / path[1:] if path.startswith("/") else None
        if f and f.is_file() and ROOT in f.resolve().parents:
            fetched.append(path)
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers.update(HEADERS)
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")
    return route


def open_minimal(browsers, lib):
    fetched, console = [], []

    async def go():
        async with browsers.page(1000, 700, route=router(fetched)) as pg:
            pg.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
            await pg.goto(f"{ORIGIN}{PAGE}?lib={lib}")
            await pg.wait_for_function("() => window.__minimal && window.__minimal.state !== 'loading'", timeout=30000)
            return await pg.evaluate("() => ({ report: window.__minimal, csp: window.__csp, text: document.getElementById('minimal').textContent })"), list(pg.errors)
    got, errors = browsers.run(go(), timeout=90)
    return got, errors, fetched, console


@pytest.mark.parametrize("lib", ["drishti-kernel"] + sorted(LIBS), ids=lambda n: n)
def test_a_library_loads_alone_on_its_minimal_page(browsers, lib):
    got, errors, fetched, console = open_minimal(browsers, lib)
    report, name = got["report"], (KERNEL if lib in KERNELS else lib)
    assert report["state"] == "ready", (report["error"], got["text"])
    assert errors == [] and console == [] and got["csp"] == [], (errors, console, got["csp"])
    assert not [f for f in fetched if f.endswith(" 404")], fetched
    assert set(fetched) == expected_requests(lib), sorted(set(fetched) ^ expected_requests(lib))     # exactly the closure: nothing more
    assert set(report["libs"]) == set(registered(name)), report["libs"]                                   # registered, and nothing else on the page
    spec = LIBS[name]
    declared = sorted({e for n in registered(name) for e in (LIBS[n].get("elements") or []) + UNDECLARED.get(n, [])})
    assert sorted(report["elements"]) == declared, f"custom elements of the closure: the page saw {sorted(report['elements'])}; declare them in {name}'s manifest (`elements`)"
    registry = {p: sorted(v) for p, v in report["registry"].items() if v}
    asked = {}
    for n in registered(name):
        for point, names in (LIBS[n].get("provides") or {}).items():
            asked.setdefault(point, set()).update(names)
    assert registry == {p: sorted(v) for p, v in asked.items()}, registry
    own = [s for s in report["sheets"] if s["href"].lstrip("/") in (spec.get("css") or [])]
    assert len(own) == len(spec.get("css") or []) and all(s["rules"] > 0 for s in own), own
    assert not own or any(s["draws"] for s in own), f"no rule of {name}'s sheets changed an element's style: {own}"


def test_a_library_that_does_not_exist_fails_on_its_minimal_page_in_words(browsers):
    got, errors, fetched, console = open_minimal(browsers, "drishti-nothing")
    assert got["report"]["state"] == "failed" and "there is no library drishti-nothing" in got["report"]["error"], got["report"]
