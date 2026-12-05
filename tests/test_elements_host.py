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

"""A host's own libraries (3.7.0, M11): `build.py --root DIR` reads one drishti_library.json per library under DIR/elements (no train file of its own: the
one Elements version is the tree they are built against), writes their index and bundles, refuses a library that imports one it does not require, and
`register()` takes `provides` so that need() loads the library on the first ask. Built in a scratch tree; the gallery's own example (gallery/host,
drishti-extra) must be current and must draw. The designer stands on the seven libraries it uses, not on the old packs."""
import json
import os
import shutil
import subprocess
import sys

import pytest

from conftest import ROOT

NODE = shutil.which("node")
BUILD = ROOT / "tools" / "elements" / "build.py"
HEADER = ROOT / "config" / "license-header.txt"
OWN = ROOT / "elements"


def build(root, *more):
    return subprocess.run([sys.executable, str(BUILD), "--root", str(root), "--header", str(HEADER), "--elements", str(OWN), *more], capture_output=True, text=True)


def entry_of(root, name, lib):
    """The relative path from a host library's src/ to this project's library entry: a host reaches it by the path to the tree it is built against."""
    return "'" + os.path.relpath(OWN / lib / "src" / "drishti_index.js", root / "elements" / name / "src").replace(os.sep, "/") + "'"


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def host_library(root, name, src, **spec):
    base = {"name": name, "summary": name, "entry": "src/drishti_index.js", "requires": ["drishti-kernel"], "css": []}
    base.update(spec)
    write(root / "elements" / name / "drishti_library.json", json.dumps(base))
    write(root / "elements" / name / "src" / "drishti_index.js", src)


@pytest.fixture(scope="module")
def host(tmp_path_factory):
    # the host tree is built against this project's elements/ by the relative path from each library's src/
    t = tmp_path_factory.mktemp("host")
    host_library(t, "drishti-hostlib", "import { provide } from " + entry_of(t, "drishti-hostlib", "drishti-kernel") + ";\n"
                 "export function hello() { return 'hello'; }\nprovide('host.point', 'hello', hello);\n",
                 provides={"host.point": ["hello"]})
    r = build(t)
    assert r.returncode == 0, r.stderr
    return t


@pytest.mark.static
def test_a_host_tree_of_per_library_manifests_builds_and_is_checked(host):
    index = json.loads((host / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))
    own = json.loads((OWN / "drishti_elements.json").read_text(encoding="utf-8"))
    assert list(index["libraries"]) == ["drishti-hostlib"] and index["elements"] == own["elements"]
    assert index["libraries"]["drishti-hostlib"]["provides"] == {"host.point": ["hello"]}
    assert "budget" not in index["libraries"]["drishti-hostlib"] and "name" not in index["libraries"]["drishti-hostlib"]
    assert (host / "elements" / "drishti-hostlib" / "drishti_hostlib.js").is_file()
    assert build(host, "--check").returncode == 0
    write(host / "elements" / "drishti-hostlib" / "drishti_hostlib.js", "// edited")
    stale = build(host, "--check")
    assert stale.returncode == 1 and "drishti_hostlib.js" in stale.stdout
    assert build(host).returncode == 0


@pytest.mark.static
def test_a_host_library_may_import_only_what_it_requires(tmp_path):
    host_library(tmp_path, "drishti-bad", "import { Grid } from " + entry_of(tmp_path, "drishti-bad", "drishti-grid-view") + ";\nexport const x = Grid;\n")
    r = build(tmp_path)
    assert r.returncode == 2 and "does not require" in r.stderr, r.stderr


@pytest.mark.static
def test_the_gallery_example_is_current():
    r = build(ROOT / "gallery" / "host", "--check")
    assert r.returncode == 0, r.stdout + r.stderr
    spec = json.loads((ROOT / "gallery" / "host" / "elements" / "drishti-extra" / "drishti_library.json").read_text(encoding="utf-8"))
    assert spec["requires"] == ["drishti-kernel"] and spec["provides"] == {"extra.badge": ["status-pill"]}


@pytest.mark.static
def test_the_designer_names_the_libraries_it_uses():
    spec = json.loads((OWN / "drishti-designer" / "drishti_library.json").read_text(encoding="utf-8"))
    assert spec["requires"] == ["drishti-kernel", "drishti-values", "drishti-keys", "drishti-inputs-core", "drishti-inputs-forms", "drishti-inputs-code", "drishti-tree-core"]
    for f in (OWN / "drishti-designer" / "src").glob("*.js"):
        bad = [ln for ln in f.read_text(encoding="utf-8").splitlines() if ln.startswith(("import ", "export ")) and ("drishti-core/" in ln or "drishti-inputs/" in ln or "drishti-tree/" in ln)]
        assert not bad, (f.name, bad)


@pytest.mark.skipif(NODE is None, reason="needs Node.js")
@pytest.mark.static
def test_register_provides_and_need_loads_the_library_on_the_first_ask():
    code = """
const C = require(%s);
C.register('drishti-extra', { bundle: 'drishti-extra/drishti_extra.js', requires: ['drishti-kernel'], provides: { 'extra.badge': ['status-pill'] } });
const out = { before: C.providers('extra.badge'), at: C.providerLibraries('extra.badge'), have: C.provided('extra.badge', 'status-pill') === undefined };
C.need('extra.badge', 'nothing').catch((e) => { out.err = String(e.message); console.log(JSON.stringify(out)); });
""" % json.dumps(str(OWN / "drishti-kernel" / "drishti_kernel.js"))
    r = subprocess.run([NODE, "-e", code], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout)
    assert out["before"] == ["status-pill"] and out["at"] == {"status-pill": ["drishti-extra"]} and out["have"] is True
    assert "no library provides it" in out["err"]


def test_the_gallery_example_loads_its_library_on_the_first_ask(browsers):
    """gallery/drishti_host_example.html under the strict policy: before need() the library is not on the page; after it, two pills are drawn."""
    origin, fetched = "http://host.test", []
    types = {".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json"}
    csp = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}

    async def route(r):
        path = r.request.url[len(origin):].split("?")[0]
        f = ROOT / path[1:]
        if f.is_file() and ROOT in f.resolve().parents:
            fetched.append(path)
            return await r.fulfill(status=200, body=f.read_bytes(), headers={"content-type": types.get(f.suffix, "application/octet-stream"), **(csp if f.suffix == ".html" else {})})
        fetched.append(path + " 404")
        return await r.fulfill(status=404, body="")

    async def go():
        async with browsers.page(900, 500, route=route) as pg:
            await pg.goto(origin + "/gallery/drishti_host_example.html")
            await pg.wait_for_function("() => window.__host && window.__host.state !== 'loading'", timeout=30000)
            return await pg.evaluate("() => ({ report: window.__host, pills: [...document.querySelectorAll('.extra-pill')].map((e) => e.textContent) })"), list(pg.errors)
    got, errors = browsers.run(go(), timeout=90)
    assert errors == [] and not [f for f in fetched if f.endswith(" 404")], (errors, fetched)
    r = got["report"]
    assert r["state"] == "ready" and r["providers"] == ["status-pill"] and r["before"] == "not loaded" and r["after"] == "loaded", r
    assert got["pills"] == ["Settled (ok)", "Stale (warn)"] and "drishti-extra" in r["libs"]
    assert "/gallery/host/elements/drishti-extra/drishti_extra.js" in fetched
