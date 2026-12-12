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
"""The baseline of Elements 3.6.0 and what is compared with it (package M00a of the modularization, 3.7.0).

``record`` writes, from a tree at a release, the fixtures in ``tests/baseline_v3_6_0/`` that every later package is asserted against
(``tests/test_elements_identity.py``):

* ``api_surface.json``   for each of the 10 bundles and 16 part files: the sorted names of its API object with their types (read under Node);
* ``declarations/``      each library's and part's ``.d.ts`` as the distribution writes it;
* ``sheets.json``        every style sheet under ``elements/`` and ``css/``: bytes and SHA-256;
* ``closures.json``      per library: its bundle, the eager closure (bundle and every library it requires), the sheets and engine scripts of
                         that closure, its parts, in bytes;
* ``side_effects.json``  per bundle and part, in a browser, on a blank page after what it requires: the custom elements it defined, the
                         names it added to ``window`` and to ``Drishti``, the observers it started, the listeners it put on ``window`` and
                         ``document``, the nodes it added to the head and the body, the timers it set;
* ``bodies.json``        the SHA-256 of every module's body (``moved.py``'s measure).

    python3 tools/elements/baseline.py record [--out DIR] [--no-browser]   # run it on a tree at v3.6.0 only

The functions are the test's: ``api_surface``, ``declarations``, ``sheets``, ``closures`` and ``side_effects`` each read the tree they are
given and return plain data."""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dist  # noqa: E402
import moved  # noqa: E402

ROOT = HERE.parents[1]
FIXTURES = ROOT / "tests" / "baseline_v3_6_0"
SIZE_TOLERANCE = 0.02                      # an old file stays within 2% of its 3.6.0 size (plan section 6.1, "Budgets")

NODE_API = r"""
const path = require('path'); const root = process.argv[1]; const files = JSON.parse(process.argv[2]); const out = {};
for (const [key, rel] of Object.entries(files)) {
  const api = require(path.join(root, rel)); const names = {};
  for (const n of Object.keys(api).sort()) {
    const v = api[n]; names[n] = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
  }
  out[key] = names;
}
process.stdout.write(JSON.stringify(out));
"""


def bundle_files(root: Path) -> dict[str, str]:
    """Every bundle and part file the manifest names: key (the names of 3.6.0: the baseline recorded the old libraries and their parts) -> path under the root."""
    m = json.loads((root / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))
    out: dict[str, str] = {}
    for lib, spec in m["libraries"].items():
        out[lib] = f"elements/{lib}/{dist.bundle_name(lib)}"
        for part, ps in (spec.get("parts") or {}).items():
            out[f"{lib}:{part}"] = f"elements/{lib}/{ps['file']}"
    return out


def api_surface(root: Path = ROOT) -> dict[str, dict[str, str]]:
    files = bundle_files(root)
    r = subprocess.run(["node", "-e", NODE_API, str(root), json.dumps(files)], capture_output=True, text=True, check=False)
    if r.returncode != 0:
        raise RuntimeError("node could not load the bundles: " + r.stderr.strip()[:600])
    return json.loads(r.stdout)


def declarations(root: Path = ROOT) -> dict[str, str]:
    """Every ``.d.ts`` of the distribution, by its path in the release tree."""
    train = dist.Train(root / "elements" / "drishti_elements.json")
    out: dict[str, str] = {}
    for lib in train.libs:
        for rel, data in dist.library_tree(train, lib).items():
            if rel.endswith(".d.ts"):
                out[rel] = data.decode("utf-8")
    return dict(sorted(out.items()))


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sheets(root: Path = ROOT) -> dict[str, dict]:
    out = {}
    for pattern in ("elements/*/*.css", "css/*.css"):
        for f in sorted(root.glob(pattern)):
            data = f.read_bytes()
            out[f.relative_to(root).as_posix()] = {"bytes": len(data), "sha256": sha(data)}
    return out


def closures(root: Path = ROOT) -> dict[str, dict]:
    train = dist.Train(root / "elements" / "drishti_elements.json")
    size = lambda rel: (root / rel).stat().st_size                                    # noqa: E731
    out = {}
    for lib, spec in train.libs.items():
        chain = train.carried(train.resolve([lib]))      # a pack carries its members: they are not counted again
        css = sorted({c for n in chain for c in train.libs[n].get("css") or []})
        scripts = sorted({c for n in chain for c in train.libs[n].get("scripts") or []})
        parts = {p: {"js": size(f"elements/{lib}/{ps['file']}"), "css": sum(size(c) for c in ps.get("css") or [])}
                 for p, ps in (spec.get("parts") or {}).items()}
        out[lib] = {"bundle": size(f"elements/{lib}/{dist.bundle_name(lib)}"), "requires": chain[:-1],
                    "closure_js": sum(size(f"elements/{n}/{dist.bundle_name(n)}") for n in chain),
                    "closure_css": sum(size(c) for c in css), "closure_engine": sum(size(s) for s in scripts), "parts": parts}
    return out


# What a page cannot see from the outside: run in the page before any bundle, it records every call that starts something.
SPY = r"""
(() => {
  const log = { ce: [], obs: {}, listeners: {}, timers: {} };
  window.__spy = log;
  const ce = customElements.define.bind(customElements);
  customElements.define = (name, ctor, opt) => { log.ce.push(name); return ce(name, ctor, opt); };
  for (const T of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'PerformanceObserver']) {
    const C = window[T]; if (!C) { continue; }
    const o = C.prototype.observe; C.prototype.observe = function () { log.obs[T] = (log.obs[T] || 0) + 1; return o.apply(this, arguments); };
  }
  for (const [label, target] of [['window', window], ['document', document]]) {
    const add = target.addEventListener.bind(target);
    target.addEventListener = function (type) { if (String(type).startsWith('__playwright')) { return add.apply(null, arguments); } const k = label + ':' + type; log.listeners[k] = (log.listeners[k] || 0) + 1; return add.apply(null, arguments); };
  }
  for (const n of ['setInterval', 'requestAnimationFrame', 'requestIdleCallback']) {
    const f = window[n]; if (!f) { continue; }
    window[n] = function () { log.timers[n] = (log.timers[n] || 0) + 1; return f.apply(window, arguments); };
  }
  window.__snap = () => ({
    globals: Object.getOwnPropertyNames(window).filter((k) => !k.startsWith('__')).sort(),
    drishti: Object.keys(window.Drishti || {}).sort(),
    elements: Object.keys((window.Drishti || {}).elements || {}).sort(),
    libs: Object.keys(((window.Drishti || {}).elements || {}).libs || {}).sort(),
    head: Array.from(document.head.children).filter((e) => e.tagName !== 'SCRIPT').map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')),
    body: Array.from(document.body.children).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')),
    adopted: document.adoptedStyleSheets.length,
    ce: log.ce.slice(), obs: Object.assign({}, log.obs), listeners: Object.assign({}, log.listeners), timers: Object.assign({}, log.timers),
  });
})();
"""
ORIGIN = "https://elements.test"


def _diff(before: dict, after: dict) -> dict:
    out = {}
    for k, v in after.items():
        b = before[k]
        if isinstance(v, list):
            added = [x for x in v if x not in b] if k not in ("head", "body") else v[len(b):]
            if added:
                out[k] = added
        elif isinstance(v, dict):
            added = {a: n - b.get(a, 0) for a, n in v.items() if n != b.get(a, 0)}
            if added:
                out[k] = dict(sorted(added.items()))
        elif v != b:
            out[k] = v
    return out


async def side_effects(browsers, root: Path = ROOT) -> dict[str, dict]:
    """What each bundle and part does on loading, in a fresh page on a made-up origin (no network). ``browsers``: tests/browser_harness.Browsers."""
    files = bundle_files(root)
    train = dist.Train(root / "elements" / "drishti_elements.json")

    async def route(r):
        rel = r.request.url[len(ORIGIN):].split("?")[0].lstrip("/")
        f = root / rel
        if rel and f.is_file():
            await r.fulfill(status=200, body=f.read_bytes(), content_type="text/javascript; charset=utf-8" if rel.endswith(".js") else "application/octet-stream")
        elif rel == "blank.html":
            await r.fulfill(status=200, body="<!doctype html><html><head><title>blank</title></head><body></body></html>", content_type="text/html")
        else:
            await r.fulfill(status=404, body="")

    async def one(key: str) -> tuple[str, dict]:
        lib, _, part = key.partition(":")
        before_chain = [files[n] for n in train.resolve([lib])[:-1]] + ([files[lib]] if part else [])
        async with browsers.page(route=route) as page:
            await page.add_init_script(SPY)
            await page.goto(ORIGIN + "/blank.html")
            for rel in before_chain:
                await page.add_script_tag(url=f"{ORIGIN}/{rel}")
            before = await page.evaluate("window.__snap()")
            await page.add_script_tag(url=f"{ORIGIN}/{files[key]}")
            after = await page.evaluate("window.__snap()")
            return key, {"errors": list(page.errors), **_diff(before, after)}

    return dict(sorted(await asyncio.gather(*[one(k) for k in files])))


def jdump(path: Path, data) -> None:
    path.write_text(json.dumps(data, indent=1, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8")


def record(out: Path, browser: bool) -> None:
    out.mkdir(parents=True, exist_ok=True)
    jdump(out / "api_surface.json", api_surface())
    for rel, text in declarations().items():
        f = out / "declarations" / Path(rel).relative_to("elements")
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, encoding="utf-8")
    jdump(out / "sheets.json", sheets())
    jdump(out / "closures.json", closures())
    jdump(out / "bodies.json", moved.bodies_of_tree(ROOT))
    if browser:
        sys.path.insert(0, str(ROOT / "tests"))
        from browser_harness import Browsers
        b = Browsers().start()
        try:
            jdump(out / "side_effects.json", b.run(side_effects(b)))
        finally:
            b.close()


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("what", choices=["record"])
    ap.add_argument("--out", default=str(FIXTURES))
    ap.add_argument("--no-browser", action="store_true", help="leave side_effects.json as it is")
    a = ap.parse_args()
    record(Path(a.out), not a.no_browser)
    print("recorded in", a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
