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

"""Drishti Elements distributed (tools/elements/dist.py, pack.py, cli.py):

* the release tree and its zip hold what their manifest says, every file with a matching SHA-384 integrity hash, reproducibly;
* the pack tool's dependency resolution and its themes;
* the TypeScript declarations name every export of each library.

The browser half (a static page drawing a grid and a chart from the packed files) is test_elements_pack_browser.py."""
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import cli  # noqa: E402
import dist  # noqa: E402
import pack  # noqa: E402

TRAIN = dist.Train()
ALL = list(TRAIN.libs)


def sri(b: bytes) -> str:
    return "sha384-" + base64.b64encode(hashlib.sha384(b).digest()).decode()


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    out = tmp_path_factory.mktemp("elements-dist")
    dist.build_all(out)
    return out


# what only the release tree holds, and why: the ES modules and bundles (the pack is ONE bundled file), declarations and the per-library
# and per-theme sheets (the pack folds them into its one sheet), the gallery and the project's own files
DIST_ONLY = re.compile(r"^(elements/drishti-[\w-]+/(src/(?!drishti_graph-layout-solve|drishti_data-compute|drishti_arrow)[^/]+|drishti_\w+\.js|drishti_[\w-]+\.min\.js(\.map)?|[^/]+\.d\.ts|[^/]+\.css)"
                       r"|elements/drishti-[\w-]+/drishti_options\.schema\.json|elements/drishti_kinds\.json|option_schema_cases\.json"
                       r"|elements/drishti_(?:elements|train)\.json|css/.*|themes/.*|gallery/.*|config/.*|brand/.*|data/.*|tools/.*|drishti-elements\.json|drishti-elements\.importmap\.json"
                       r"|LICENSE|README\.md|CHANGELOG\.md|SECURITY\.md|docs/POLICY\.md|drishti-elements-[\w.+-]+\.tgz|vendor/VENDOR\.md|vendor/echarts/(echarts[^/]*|LICENSE|NOTICE|PATCHED\.md))$")


def zip_files(path: Path) -> dict[str, bytes]:
    with zipfile.ZipFile(path) as z:
        top = f"drishti-elements-{TRAIN.version}/"
        assert all(n.startswith(top) for n in z.namelist())
        return {n[len(top):]: z.read(n) for n in z.namelist()}


def test_the_zip_holds_every_library_with_matching_hashes(built):
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    man = json.loads(files["drishti-elements.json"])
    assert man["version"] == TRAIN.version and sorted(man["libraries"]) == sorted(ALL)
    assert set(man["files"]) == set(files) - {"drishti-elements.json"}                 # nothing unlisted, nothing missing
    for p, rec in man["files"].items():
        assert rec["bytes"] == len(files[p]) and rec["integrity"] == sri(files[p]), p
    for lib, spec in man["libraries"].items():
        assert "version" not in spec     # one version for the release, none per library
        for key in ("bundle", "entry", "types"):
            assert spec[key] in files, (lib, key)
        for c in spec["css"]:
            assert c in files, (lib, c)
        srcdir = dist.ELEMENTS / lib / "src"
        assert {p for p in files if p.startswith(f"elements/{lib}/src/")} == {f"elements/{lib}/src/{f.relative_to(srcdir).as_posix()}" for f in srcdir.rglob("*") if f.is_file()}
        assert files[spec["bundle"]] == (dist.ELEMENTS / lib / dist.bundle_name(lib)).read_bytes()
    for must in ("vendor/echarts/echarts.min.js", "vendor/echarts/LICENSE", "vendor/codemirror/codemirror.js", "vendor/VENDOR.md", "LICENSE",
                 "README.md", "CHANGELOG.md", "gallery/drishti_gallery.html", "data/world-regions.yaml", "data/formats.yaml", "tools/elements/build.py"):
        assert must in files, must
    assert any(p.startswith("vendor/echarts/maps/") for p in files) and any(p.startswith("vendor/apache-arrow/") for p in files)
    themes = dist.theme_names()
    assert set(man["themes"]) == set(themes) and all(f"themes/drishti-theme-{t}.css" in files for t in themes)
    assert files["css/drishti_tokens.css"] == (dist.ROOT / dist.TOKENS).read_bytes()
    assert files["themes/drishti-themes.json"] == (dist.ELEMENTS / "drishti-kernel" / "drishti_themes.json").read_bytes()      # the one list of themes, beside the sheets
    assert not any("drishti_harness" in p or p.startswith("tests/") for p in files)            # harness pages and tests are not shipped


def test_the_hand_written_workers_ship_beside_their_bundles(built):
    """3.5 (F1): a module worker is not generated, so the manifest names it (``workers``) and the release ships it; a dist install otherwise fell
    back to the page's thread. Every worker file under elements/ is declared (a part, a ``workers`` entry) so none is forgotten again."""
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    declared = set()
    for lib, spec in TRAIN.libs.items():
        for w in spec.get("workers") or []:
            declared.add(f"elements/{lib}/{w}")
            assert files[f"elements/{lib}/{w}"] == (dist.ELEMENTS / lib / w).read_bytes(), w
        declared |= {f"elements/{lib}/{p['file']}" for p in (spec.get("parts") or {}).values() if p.get("worker")}
    assert {"elements/drishti-data-core/drishti_data-worker.js", "elements/drishti-graph-core/drishti_graph-layout-worker.js"} <= declared
    on_disk = {p.relative_to(dist.ROOT).as_posix() for p in (dist.ELEMENTS).glob("drishti-*/*worker*.js")}
    assert on_disk == declared, on_disk ^ declared
    # the worker's own imports (the src/ modules) ship too
    assert "elements/drishti-graph-core/src/drishti_graph-layout-solve.js" in files and "elements/drishti-data-core/src/drishti_data-compute.js" in files


def test_the_sandbox_ships_its_frame_and_its_contract(built, tmp_path):
    """drishti-sandbox's frame document runtime (frame/) and the vocabulary contract (contract/) it pins by hash ship byte for byte in the
    release and in a pack, beside the manifest of their hashes: a host serves them as they are or the frame refuses to start."""
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    lib = dist.ELEMENTS / "drishti-sandbox"
    want = {f.relative_to(dist.ROOT).as_posix(): f for d in ("frame", "contract") for f in (lib / d).rglob("*") if f.is_file()}
    assert {"elements/drishti-sandbox/frame/drishti_sandbox_nodes.js", "elements/drishti-sandbox/frame/drishti_sandbox_frame.js", "elements/drishti-sandbox/contract/drishti_render-vocabulary-1.json"} <= set(want)
    for rel, f in want.items():
        assert files.get(rel) == f.read_bytes(), rel
    assert files["elements/drishti-sandbox/drishti_sandbox_manifest.json"] == (lib / "drishti_sandbox_manifest.json").read_bytes()
    assert cli.main(["pack", "--libs", "sandbox", "--out", str(tmp_path), "--no-engines"]) == 0
    for rel, f in want.items():
        assert (tmp_path / rel).is_file() and (tmp_path / rel).read_bytes() == f.read_bytes(), rel


def test_the_shipped_build_tool_runs_alone_from_the_tree(built):
    import subprocess
    tree = next(p for p in built.iterdir() if p.is_dir())
    assert (tree / "vendor" / "echarts" / "PATCHED.md").is_file()
    assert (tree / "tools" / "elements" / "manifest.py").is_file()
    r = subprocess.run([sys.executable, "-B", "-I", str(tree / "tools" / "elements" / "build.py"), "--help"], cwd=tree,
                       capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr
    assert "ModuleNotFoundError" not in r.stderr


def test_a_per_library_host_builds_from_the_tree_without_pyyaml(built, tmp_path):
    """The vendored tool builds a host's own libraries (no ``--manifest``) with only the tree's files and no PyYAML (the yaml import is lazy)."""
    import json
    import os
    import subprocess
    tree = next(p for p in built.iterdir() if p.is_dir())
    host = tmp_path / "host"
    lib = host / "elements" / "drishti-hostlib"
    (lib / "src").mkdir(parents=True)
    kernel_entry = os.path.relpath(tree / "elements" / "drishti-kernel" / "src" / "drishti_index.js", lib / "src").replace(os.sep, "/")
    (lib / "drishti_library.json").write_text(json.dumps({"name": "drishti-hostlib", "summary": "host", "entry": "src/drishti_index.js",
                                                          "requires": ["drishti-kernel"], "css": []}), encoding="utf-8")
    (lib / "src" / "drishti_index.js").write_text(f"import {{ provide }} from '{kernel_entry}';\nexport const hello = () => 'hi';\n", encoding="utf-8")
    code = ("import runpy, sys; sys.modules['yaml'] = None; sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name='__main__')")
    cmd = [sys.executable, "-B", "-I", "-c", code, str(tree / "tools" / "elements" / "build.py"), "--root", str(host),
           "--elements", str(tree / "elements"), "--header", str(tree / "config" / "license-header.txt")]
    r = subprocess.run(cmd, cwd=tree, capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr
    assert (lib / "drishti_hostlib.js").is_file() and (host / "elements" / "drishti_elements.json").is_file()


def test_dist_refuses_a_shipped_tool_whose_sibling_import_is_missing():
    files = {"tools/elements/build.py": b"import manifest\n"}
    with pytest.raises(dist.DistError, match="manifest"):
        dist.check_tools_standalone(files)
    with pytest.raises(dist.DistError, match="manifest"):
        dist.check_tools_standalone({"tools/elements/build.py": b"import json, manifest\n"})


def test_the_release_carries_the_third_party_notices_of_every_vendored_library(built):
    """THIRD-PARTY-NOTICES.txt at the root of the tree, generated from vendor/VENDOR.md: every vendored folder with its licence text and,
    for a changed library, what was changed (PATCHED.md); the changed files say so at their top."""
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    text = files[dist.NOTICES].decode("utf-8")
    assert text.startswith(f"Drishti Elements {TRAIN.version}: third-party notices")
    for folder in sorted(d.name for d in (dist.ROOT / "vendor").iterdir() if d.is_dir() and d.name not in dist.TEST_ONLY_VENDOR):
        assert f"Folder: vendor/{folder}/" in text, folder
    for lic in ("echarts/LICENSE", "echarts/NOTICE", "echarts/LICENSE-d3", "echarts/PATCHED.md", "echarts-gl/LICENSE", "echarts-gl/PATCHED.md",
                "codemirror/LICENSE", "bootstrap-icons/LICENSE", "apache-arrow/21.2.0/LICENSE", "apache-arrow/21.2.0/NOTICE"):
        assert f"vendor/{lic}" in text, lic
    assert "Apache-2.0" in text and "BSD-3-Clause" in text and "MIT" in text
    for changed in ("vendor/echarts/echarts.min.js", "vendor/echarts-gl/echarts-gl.min.js"):
        assert b"CHANGED FILE" in files[changed][:2000], changed


def test_the_release_carries_a_bill_of_materials_of_its_own_bundles(built):
    """drishti-elements.cdx.json at the root of the tree (tools/elements/sbom.py): every library with the SHA-256 of the bundle the tree ships,
    every row of VENDOR.md, and 'shipped' true exactly for the vendored paths the tree holds. The checks against the inventory are
    tests/test_elements_sbom.py (no build)."""
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    bom = json.loads(files["drishti-elements.cdx.json"])
    own = {c["name"]: c for c in bom["components"] if c["bom-ref"].startswith("elements:")}
    assert set(own) == set(TRAIN.libs)
    for n, c in own.items():
        bundle = files[f"elements/{n}/{dist.bundle_name(n)}"]
        assert c["hashes"][0] == {"alg": "SHA-256", "content": hashlib.sha256(bundle).hexdigest()}, n
    for c in (c for c in bom["components"] if c["bom-ref"].startswith("vendor:")):
        p = {x["name"]: x["value"] for x in c["properties"]}
        held = bool(p.get("drishti:path")) and any(f.startswith(p["drishti:path"]) for f in files)
        assert p["drishti:shipped"] == ("yes" if held else "no"), c["name"]


@pytest.mark.static
def test_dist_refuses_a_vendored_folder_that_vendor_md_does_not_name(tmp_path):
    (tmp_path / "known").mkdir()
    (tmp_path / "known" / "LICENSE").write_text("MIT licence text", encoding="utf-8")
    (tmp_path / "stray").mkdir()
    table = "| Library | Version | Licence | Where | In git | Loaded by |\n|---|---|---|---|---|---|\n| Known | 1.0 | MIT | `known/` | yes | x |\n"
    with pytest.raises(dist.DistError, match="stray"):
        dist.third_party_notices(tmp_path, table, "9.9.9")
    (tmp_path / "stray").rmdir()
    text = dist.third_party_notices(tmp_path, table, "9.9.9").decode("utf-8")
    assert "Known" in text and "MIT licence text" in text and "Folder: vendor/known/" in text


def test_the_tree_and_the_zip_are_the_same_bytes_and_reproducible(built, tmp_path):
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    tree = built / f"drishti-elements-{TRAIN.version}"
    assert {p.relative_to(tree).as_posix() for p in tree.rglob("*") if p.is_file()} == set(files)
    assert all((tree / p).read_bytes() == b for p, b in files.items())
    again = dist.build_all(tmp_path)
    assert (tmp_path / f"drishti-elements-{TRAIN.version}.zip").read_bytes() == (built / f"drishti-elements-{TRAIN.version}.zip").read_bytes()
    assert again


PACK_CLOSURE = TRAIN.resolve(["grid-view", "chart-core"])
GRID_VIEW_CLOSURE = ["drishti-kernel", "drishti-values", "drishti-visual", "drishti-inputs-core", "drishti-inputs-dates", "drishti-inputs-code", "drishti-inputs-forms", "drishti-keys", "drishti-grid-model", "drishti-grid-view"]


# -- the pack tool --------------------------------------------------------------------------------------------------------------------
def test_dependencies_resolve_deepest_first_each_once():
    assert TRAIN.resolve(["grid-view"]) == GRID_VIEW_CLOSURE
    assert TRAIN.resolve(["chart-core", "drishti-grid-view", "kernel"]) == GRID_VIEW_CLOSURE[:4] + ["drishti-chart-core"] + GRID_VIEW_CLOSURE[4:]
    assert TRAIN.resolve(["designer"])[-1] == "drishti-designer" and TRAIN.resolve(["designer"])[0] == "drishti-kernel"
    assert sorted(TRAIN.resolve(["all"])) == sorted(ALL)
    with pytest.raises(dist.DistError, match="no library nope"):
        TRAIN.resolve(["nope"])


def test_the_pack_names_what_it_holds_and_carries_one_theme(tmp_path, capsys):
    assert cli.main(["pack", "--libs", "grid-view,chart-core", "--theme", "light", "--out", str(tmp_path), "--no-engines"]) == 0
    said = capsys.readouterr().out
    assert said.startswith("packed: drishti-kernel ") and "drishti-grid-view" in said and "theme light" in said
    js = (tmp_path / pack.JS_NAME).read_text(encoding="utf-8")
    css = (tmp_path / pack.CSS_NAME).read_text(encoding="utf-8")
    head = js[:1500]
    assert f"drishti-kernel {TRAIN.version}" in head and f"drishti-grid-view {TRAIN.version}" in head
    assert "echarts" not in js.lower()[:5000] and js.count("PROPRIETARY") == 1
    assert js.index("drishti-kernel ") < js.index("/* ---- drishti-grid-view")
    assert re.findall(r'data-theme="([\w-]+)"', css) == ["light"]                                          # one theme, on :root
    assert "--d-accent:" in css and "drishti_grid-view.css" in css and css.count("PROPRIETARY") == 1
    rec = json.loads((tmp_path / pack.RECORD).read_text(encoding="utf-8"))
    assert rec["libraries"] == {n: TRAIN.version for n in PACK_CLOSURE}
    assert rec["files"][pack.JS_NAME]["integrity"] == sri((tmp_path / pack.JS_NAME).read_bytes())
    assert sorted(p.name for p in (tmp_path / "vendor").iterdir()) == ["codemirror", "echarts-gl"]         # the assets: the code editor's engine, the 3D trace's
    assert not (tmp_path / "vendor" / "echarts" / "maps").exists()                                           # no maps without --maps


VM_RUN = ("const vm = require('vm'), fs = require('fs'); const ctx = vm.createContext({ console, setTimeout, clearTimeout }); ctx.globalThis = ctx;"
          "vm.runInContext(fs.readFileSync(process.argv[1], 'utf8'), ctx, { filename: 'pack.js' });"
          "process.stdout.write(JSON.stringify(Object.keys(ctx.Drishti.elements.libs)));")


@pytest.mark.static
def test_the_whole_pack_runs_from_its_first_line_to_its_last_with_every_library_after_what_it_reads(tmp_path):
    """3.7.0 (S0): drishti-grid-columnar was packed before drishti-data (the pack that holds drishti-data-core), threw while the file ran and
    left the libraries after it unregistered; a page that vendored the standard pack failed before it painted. The pack is run as the
    page runs it (a classic script, no module system), and every library it names must be registered."""
    import shutil
    import subprocess
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    rec = pack.pack(["all"], tmp_path / "pack")
    r = subprocess.run([node, "-e", VM_RUN, str(tmp_path / "pack" / "drishti-elements.js")], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr[-600:]
    registered = set(json.loads(r.stdout))
    assert set(rec["libraries"]) <= registered, sorted(set(rec["libraries"]) - registered)
    assert {"drishti-data-core", "drishti-grid-columnar"} <= registered


@pytest.mark.static
def test_a_pack_puts_the_pack_that_holds_a_library_before_whatever_requires_that_library():
    chain = TRAIN.carried(TRAIN.resolve(["all"]))
    held = {m: n for n in chain for m in TRAIN.libs[n].get("legacy") or []}
    pos = {n: i for i, n in enumerate(chain)}
    for n in chain:
        for r in TRAIN.libs[n].get("requires") or []:
            h = held.get(r, r)
            if h != n:
                assert pos[h] < pos[n], f"{n} requires {r} (in {h}) but is packed before it"


def test_a_pack_with_maps_carries_the_shapes(tmp_path):
    assert cli.main(["pack", "--libs", "maps", "--maps", "--out", str(tmp_path), "--no-engines"]) == 0
    assert (tmp_path / "vendor" / "echarts" / "maps" / "regions" / "USA.json").is_file() and (tmp_path / "vendor" / "echarts" / "maps" / "world-countries.json").is_file()


def test_pack_and_dist_ship_from_one_list_the_manifest(built, tmp_path):
    """3.5.1: ``pack`` once left out the lazy parts, the hand-written workers and the fixture that ``dist`` shipped, so those kinds could not load
    from a pack. Both take them from ``dist.runtime_files`` (the manifest's ``parts``, ``workers``, ``fixtures``, ``assets``). A pack of every
    library holds exactly the dist files minus what only a release holds (``DIST_ONLY``): nothing else may be missing, nothing extra."""
    out = tmp_path / "pack"
    assert cli.main(["pack", "--libs", "all", "--maps", "--data", "--out", str(out)]) == 0
    packed = {p.relative_to(out).as_posix() for p in out.rglob("*") if p.is_file()}
    shipped = set(zip_files(built / f"drishti-elements-{TRAIN.version}.zip"))
    only_pack = {pack.JS_NAME, pack.CSS_NAME, pack.RECORD}
    assert packed - only_pack <= shipped, sorted(packed - only_pack - shipped)
    dist_only = {p for p in shipped - packed if DIST_ONLY.match(p)}                    # the release's own files, each with its reason in DIST_ONLY
    assert not (shipped - packed - dist_only), sorted(shipped - packed - dist_only)[:20]
    for lib, spec in TRAIN.libs.items():
        for name, part in (spec.get("parts") or {}).items():
            assert f"elements/{lib}/{part['file']}" in packed, (lib, name)
        for w in spec.get("workers") or []:
            assert f"elements/{lib}/{w}" in packed, (lib, w)
        for dest in spec.get("fixtures") or {}:
            assert dest in packed, dest
    assert "elements/drishti-graph-core/src/drishti_graph-layout-solve.js" in packed and "elements/drishti-data-core/src/drishti_data-compute.js" in packed
    assert "fixtures/fire_cases.json" in packed
    css = (out / pack.CSS_NAME).read_text(encoding="utf-8")
    for part_css in ("drishti_tree-sequence.css", "drishti_views-threads.css", "drishti_views-board.css", "drishti_inputs-approval.css"):
        assert part_css in css, part_css                                                  # a part's sheet is in the one sheet


def test_themes_aliases_and_a_theme_sheet_carries_every_token():
    table = dist.themes()
    names = dist.theme_names(table)
    default = next(t for t in names if table[t]["default"])
    assert dist.theme_alias("dark", table) == default and table[dist.theme_alias("light", table)]["scheme"] == "light"
    with pytest.raises(dist.DistError, match="no theme"):
        dist.theme_alias("purple", table)
    tokens = (dist.ROOT / dist.TOKENS).read_text(encoding="utf-8")
    every = set(re.findall(r"(--d-[\w-]+)\s*:", tokens))
    for t in names:
        sheet = dist.theme_css(t, table)
        assert {k for k in every if not k.startswith("--d-series-")} <= set(re.findall(r"(--d-[\w-]+)\s*:", sheet)), t      # the chart series are named by the themes that have them (simple, simple-dark)
        assert ("@media print" in sheet) == ("@media print" in tokens) and "prefers-color-scheme" not in sheet



def test_the_contrast_sheet_keeps_its_focus_ring_and_no_other_sheet_carries_it():
    table = dist.themes()
    ring = re.compile(r":root :focus-visible\s*\{[^}]*outline:\s*3px solid")
    contrast = dist.theme_css("contrast", table)
    assert ring.search(contrast), "the contrast sheet keeps its ring, on :root as its tokens are"
    assert 'data-theme="contrast"] :focus-visible' not in contrast
    for t in dist.theme_names(table):
        if t != "contrast":
            sheet = dist.theme_css(t, table)
            assert not ring.search(sheet) and 'data-theme="contrast"' not in sheet, t           # one theme's block rides in no other sheet

def test_the_declarations_name_every_export():
    sys.path.insert(0, str(ROOT / "tools" / "docs"))
    import elements_api
    for lib in TRAIN.libs:
        files = dist.library_tree(TRAIN, lib)
        d = files[f"elements/{lib}/drishti-{dist.short(lib)}.d.ts"].decode()
        declared = set(re.findall(r"^export (?:declare (?:function|class|const)|interface|type) ([\w$]+)", d, re.M))
        for name, _ in elements_api.exports_of((dist.ELEMENTS / lib / TRAIN.libs[lib]["entry"]).resolve()):
            assert name in declared, (lib, name)
        assert d.count("{") == d.count("}") and d.count("(") == d.count(")"), lib
        assert "undefined;" not in d and ": ;" not in d
        for part, ps in (TRAIN.libs[lib].get("parts") or {}).items():           # a part's own declarations (a worker has none)
            if ps.get("worker"):
                continue
            d = files[f"elements/{lib}/drishti-{dist.short(lib)}-{part}.d.ts"].decode()
            declared = set(re.findall(r"^export (?:declare (?:function|class|const)|interface|type) ([\w$]+)", d, re.M))
            entry = dist.ELEMENTS / ps["alias"][0] / TRAIN.libs[ps["alias"][0]]["entry"] if ps.get("alias") else dist.ELEMENTS / lib / ps["entry"]   # a part that became a library
            for name, _ in elements_api.exports_of(entry.resolve()):
                assert name in declared, (lib, part, name)


# -- 3.7.0 (M15): the pack's asset groups and uses, the index's hashes and what changed since an earlier release ---------------------------
def test_maps_are_asset_groups_the_pack_copies_only_the_ones_named(tmp_path, capsys):
    out = tmp_path / "pack"
    assert cli.main(["pack", "--libs", "chart-maps", "--maps", "world,usa,CAN", "--out", str(out), "--no-engines"]) == 0
    maps = out / "vendor" / "echarts" / "maps"
    assert sorted(p.name for p in (maps / "regions").iterdir()) == ["CAN.json", "USA.json"]
    assert (maps / "world-countries.json").is_file() and (maps / "world-points.json").is_file()
    rec = json.loads((out / pack.RECORD).read_text(encoding="utf-8"))
    assert rec["maps"] == ["CAN", "USA", "world"] and all(p in rec["files"] for p in ("vendor/echarts/maps/regions/CAN.json", "vendor/echarts/maps/world-points.json"))
    assert "drishti-maps" in rec["libraries"] and "drishti-chart-maps" in rec["libraries"]
    only = tmp_path / "countries"                                                  # no `world`: no world files
    assert cli.main(["pack", "--libs", "chart-maps", "--maps", "GBR", "--out", str(only), "--no-engines"]) == 0
    assert [p.name for p in (only / "vendor" / "echarts" / "maps").rglob("*.json")] == ["GBR.json"]
    none = tmp_path / "none"
    assert cli.main(["pack", "--libs", "chart-maps", "--out", str(none), "--no-engines"]) == 0
    assert json.loads((none / pack.RECORD).read_text(encoding="utf-8"))["maps"] == "none" and not (none / "vendor" / "echarts" / "maps").exists()
    capsys.readouterr()
    assert cli.main(["pack", "--libs", "chart-maps", "--maps", "world,ZZZ", "--out", str(tmp_path / "bad")]) == 1          # an unknown group is refused in words
    assert "no map group ZZZ" in capsys.readouterr().err and not (tmp_path / "bad").exists()
    groups = dist.map_groups()
    assert groups[0] == "world" and "USA" in groups and len(groups) == len(list((dist.ROOT / dist.MAPS_DIR / "regions").glob("*.json"))) + 1


def test_with_uses_adds_what_a_library_may_load_and_the_providers_of_what_it_needs(tmp_path):
    plain = TRAIN.resolve(["views-core"])
    more = TRAIN.resolve(TRAIN.with_uses(["views-core"]))
    assert set(plain) < set(more)
    for named in ("drishti-views-shell", "drishti-views-board", "drishti-icons", "drishti-tree-sequence", "drishti-chart-core", "drishti-grid-view"):
        assert named in more and named not in plain, named              # the providers of views.part and tree.part, and the `uses` (chart; the grid through events)
    assert "drishti-tree-grid" in TRAIN.resolve(TRAIN.with_uses(["tree-core"])) and "drishti-tree-grid" not in TRAIN.resolve(["tree-core"])
    assert TRAIN.with_uses(["kernel"]) == ["drishti-kernel"] and TRAIN.with_uses(["all"]) == ["all"]
    rec = pack.pack(["tree-core"], tmp_path, with_uses=True, engines=False, train=TRAIN)
    assert "drishti-tree-grid" in rec["libraries"] and "drishti-grid-view" in rec["libraries"]
    assert "drishti-tree-grid" not in pack.pack(["tree-core"], tmp_path / "b", engines=False, train=TRAIN)["libraries"]


def test_the_index_carries_each_librarys_hashes_layer_and_registry(built):
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    man = json.loads(files["drishti-elements.json"])
    import manifest as mr
    layers = mr.layers(TRAIN.libs)
    old = {n for n, s in TRAIN.libs.items() if s.get("legacy")}
    assert "changedSince" not in man                                      # no earlier release was named
    for lib, e in man["libraries"].items():
        bundle = files[e["bundle"]]
        assert e["bundleBytes"] == len(bundle) and e["bundleIntegrity"] == sri(bundle), lib
        own = {p: b for p, b in files.items() if p.startswith(f"elements/{lib}/")}
        assert e["files"] == len(own) and e["bytes"] == sum(map(len, own.values())) and e["digest"] == dist.library_digest(files, lib)["digest"], lib
        assert e["layer"] == layers[lib] and all(layers[r] < e["layer"] for r in e["requires"]), lib
        assert e["stability"] == dist.manifest_reader.raw_libraries(dist.ELEMENTS)[lib]["stability"] in dist.manifest_reader.STABILITY and (("since" not in e) if lib in old or lib == "drishti-designer" else e["since"] == {"drishti-inputs-more": "5.0.0", "drishti-locale-hi": "5.0.0", "drishti-grid-server": "3.8.0", "drishti-chart-map": "4.0.2", "drishti-chart-map-zoom": "4.0.2", "drishti-grid-xlsx": "4.0.2", "drishti-linked": "4.0.0", "drishti-linked-brush": "4.0.0", "drishti-designer-graph": "4.0.0", "drishti-designer-rules": "4.0.0", "drishti-grid-fill": "4.0.0", "drishti-grid-formula": "4.0.0", "drishti-grid-words": "4.0.0", "drishti-tree-compare": "4.0.0", "drishti-events-agui": "4.0.0", "drishti-grid-clipboard": "4.0.0", "drishti-grid-export": "4.0.0", "drishti-linked-chips": "4.0.0", "drishti-linked-live": "4.0.0", "drishti-grid-groups": "4.0.0", "drishti-grid-headings": "4.0.0", "drishti-grid-chrome": "4.0.0", "drishti-grid-tools": "4.0.0", "drishti-grid-charts": "4.0.0", "drishti-grid-detail": "4.0.0", "drishti-kits": "5.0.0", "drishti-math": "5.0.0", "drishti-math-finance": "5.0.0", "drishti-python": "2027.1.0", "drishti-python-element": "2027.1.0", "drishti-sandbox": "5.1.0", "drishti-inputs-runs": "5.3.0", "drishti-views-drag": "5.3.0"}.get(lib, "3.7.0")), lib
        for key in ("uses", "needs", "provides"):
            assert e[key] == (TRAIN.libs[lib].get(key) or ({} if key == "provides" else [])), (lib, key)
    assert man["libraries"]["drishti-tree-grid"]["provides"] == {"tree.layout": ["grid"]}
    one = {p: b for p, b in files.items()}
    one["elements/drishti-kernel/src/drishti_index.js"] = b"changed"
    assert dist.library_digest(one, "drishti-kernel")["digest"] != man["libraries"]["drishti-kernel"]["digest"]
    assert dist.library_digest(one, "drishti-values")["digest"] == man["libraries"]["drishti-values"]["digest"]      # an untouched library keeps its digest


def test_what_changed_since_an_earlier_release_is_listed_from_the_file_hashes(built, tmp_path):
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    tree = built / f"drishti-elements-{TRAIN.version}"
    libs = TRAIN.resolve(["all"])
    prev = dist.previous_index(tree)                                       # the folder, its index and its zip say the same
    assert prev == dist.previous_index(tree / "drishti-elements.json") == dist.previous_index(built / f"drishti-elements-{TRAIN.version}.zip")
    same = dist.changed_since(prev, files, libs)
    assert same == {"release": TRAIN.version, "added": [], "changed": [], "unchanged": libs, "removed": []}
    older = json.loads(json.dumps(prev))
    older["version"] = "3.6.0"
    older["files"]["elements/drishti-values/src/drishti_index.js"]["integrity"] = "sha384-moved"                    # a file that differs
    older["files"].pop("elements/drishti-keys/drishti_keys.js")                                                      # a file the earlier release lacked
    for p in [p for p in older["files"] if p.startswith("elements/drishti-resize/")]:                                # a library it lacked altogether
        older["files"].pop(p)
    older["files"]["elements/drishti-gone/src/drishti_index.js"] = {"bytes": 1, "integrity": "sha384-x"}             # one it had and this release does not
    got = dist.changed_since(older, files, libs)
    assert got["release"] == "3.6.0" and got["added"] == ["drishti-resize"] and got["removed"] == ["drishti-gone"]
    assert sorted(got["changed"]) == ["drishti-keys", "drishti-values"]
    assert len(got["unchanged"]) == len(libs) - 3
    man = json.loads(dist.dist_manifest(TRAIN, libs, files, older))
    assert man["changedSince"] == got and list(man)[-2:] == ["changedSince", "files"]
    (tmp_path / "x").mkdir()
    with pytest.raises(dist.DistError, match="no earlier release"):
        dist.previous_index(tmp_path / "x")


def test_every_library_has_an_api_page():
    api = (dist.ROOT / "docs" / "api")
    assert {f.stem for f in api.glob("*.md")} == set(ALL)                       # one page per library, no stale page (elements_api.py --check holds the text)
    index = (dist.ROOT / "docs" / "API.md").read_text(encoding="utf-8")
    libs_page = (dist.ROOT / "docs" / "LIBRARIES.md").read_text(encoding="utf-8")
    for lib in ALL:
        assert f"](api/{lib}.md)" in index and f"](api/{lib}.md)" in libs_page, lib


def test_the_release_carries_the_custom_elements_manifest_read_from_the_code(built):
    """custom-elements.json at the root of the tree (schema 2.1.0): one module per library entry, one declaration per custom element the
    libraries define, each with its tag, attributes, events and its export as a definition; docs/WEB_COMPONENTS.md lists the same tags."""
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    cem = json.loads(files["custom-elements.json"])
    assert cem["schemaVersion"] == "2.1.0" and cem["package"]["version"] == TRAIN.version
    decls = [d for m in cem["modules"] for d in m["declarations"]]
    tags = {d["tagName"] for d in decls}
    assert len(decls) == len(tags) >= 39
    assert {"elements-view", "drishti-spans-compare", "drishti-turn", "drishti-select", "drishti-form", "drishti-inert"} <= tags
    for m in cem["modules"]:
        assert m["path"] in files, m["path"]
        assert {e["name"] for e in m["exports"]} == {d["tagName"] for d in m["declarations"]}
    compare = next(d for d in decls if d["tagName"] == "drishti-spans-compare")
    assert {a["name"] for a in compare["attributes"]} >= {"changes-only", "density"} and "drishti:ready" in {e["name"] for e in compare["events"]}
    page = (dist.ROOT / "docs" / "WEB_COMPONENTS.md").read_text(encoding="utf-8")
    assert all(f"#### `<{t}>`" in page for t in tags)


def test_the_release_carries_the_option_schemas_the_kind_manifests_and_their_cases(built):
    """Each library's drishti_options.schema.json beside its modules, elements/drishti_kinds.json (its schema pointers relative to it, each schema
    file's sha256 in its head) and option_schema_cases.json at the root: all in the signed file list and in the bill of materials."""
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    kinds = json.loads(files["elements/drishti_kinds.json"])
    assert kinds["schemaSubset"] == 1 and kinds["elementsVersion"] == TRAIN.version and kinds["kinds"]
    for rel, digest in kinds["schemas"].items():
        assert hashlib.sha256(files[f"elements/{rel}"]).hexdigest() == digest, rel
    for k in kinds["kinds"]:
        assert f"elements/{k['schema'].split('#')[0]}" in files, k["kind"]
    cases = json.loads(files["option_schema_cases.json"])
    assert {c["kind"] for c in cases["cases"]} <= {k["kind"] for k in kinds["kinds"]}
    index = json.loads(files["drishti-elements.json"])["files"]
    shipped = ["elements/drishti_kinds.json", "option_schema_cases.json"] + [f"elements/{rel}" for rel in kinds["schemas"]]
    assert all(index[p]["integrity"] == sri(files[p]) for p in shipped)
    bom = json.loads(files["drishti-elements.cdx.json"])
    meta = {x["name"]: x["value"] for x in bom["metadata"]["properties"]}
    assert meta["drishti:kindsSha256"] == hashlib.sha256(files["elements/drishti_kinds.json"]).hexdigest()
    own = {c["name"]: {x["name"]: x["value"] for x in c["properties"]} for c in bom["components"] if c["bom-ref"].startswith("elements:")}
    for rel in kinds["schemas"]:
        lib = rel.split("/")[0]
        assert own[lib]["drishti:optionSchemaSha256"] == hashlib.sha256(files[f"elements/{rel}"]).hexdigest(), lib


# -- the minified bundles (5.0.0) -------------------------------------------------------------------------------------------------------
def test_every_bundle_has_a_minified_form_within_its_budget_and_a_map(built):
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    budgets = dist.manifest_reader.budgets(dist.ELEMENTS)["min"]
    made = sorted(f"{p.parent.name}/{p.name}" for lib, spec in TRAIN.libs.items() for p in dist.builder.minified_sources(lib, spec, dist.ELEMENTS / lib))
    assert made == sorted(budgets), "every bundle and part states a budget.min in its manifest, and only those"
    for rel in made:
        code, readable = files["elements/" + rel[:-3] + ".min.js"], files["elements/" + rel]
        assert len(code) <= budgets[rel], f"{rel}: minified {len(code)} bytes, over its budget.min of {budgets[rel]}"
        assert len(code) < len(readable), rel
        source_map = json.loads(files["elements/" + rel[:-3] + ".min.js.map"])
        assert source_map["version"] == 3 and source_map["sources"] == [rel.split("/")[1]] and source_map["mappings"], rel
        assert code.rstrip().endswith(b"//# sourceMappingURL=" + rel.split("/")[1][:-3].encode() + b".min.js.map"), rel
        assert b"PROPRIETARY" in code, rel


def test_minifying_again_makes_the_same_bytes():
    f = dist.ELEMENTS / "drishti-values" / "drishti_values.js"
    first = dist.builder.minify(f)
    dist.builder._minified.clear()
    assert dist.builder.minify(f) == first


def test_another_minifier_is_refused_in_words_when_it_does_not_run_and_marks_the_build_otherwise(monkeypatch):
    monkeypatch.setattr(dist.builder, "_minified", {})
    monkeypatch.delenv("DRISHTI_TERSER", raising=False)
    assert not dist.builder.override() and dist.builder.terser_version() == "5.46.1"              # the vendored one
    monkeypatch.setenv("DRISHTI_TERSER", "/nowhere/terser")
    with pytest.raises(dist.DistError, match="does not run"):
        dist.minified(TRAIN, "drishti-values")
    with pytest.raises(dist.builder.BuildError, match="DRISHTI_TERSER"):
        dist.builder.terser_version()


def test_the_release_says_it_is_reproducible_and_carries_the_minifiers_licences(built):
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    man = json.loads(files["drishti-elements.json"])
    assert man["minifier"] == "terser 5.46.1" and man["reproducible"] is True
    notices = files["THIRD-PARTY-NOTICES.txt"].decode("utf-8")
    assert "Text of tools/vendor/LICENSE" not in notices and "Text of tools/vendor/terser/LICENSE" in notices and "Text of tools/vendor/terser/jridgewell/LICENSE" in notices
    assert "tools/vendor/terser/terser.cjs" in files and "tools/elements/minify.cjs" in files


def test_a_minified_pack_loads_and_has_a_map(tmp_path):
    rec = pack.pack(["grid-view"], tmp_path, minified=True)
    js = (tmp_path / "drishti-elements.js").read_text(encoding="utf-8")
    source_map = json.loads((tmp_path / "drishti-elements.js.map").read_text(encoding="utf-8"))
    assert len(source_map["sections"]) == len(rec["libraries"]) and "drishti-elements.js.map" in rec["files"]
    lines = js.split("\n")
    for section, name in zip(source_map["sections"], rec["libraries"]):
        assert lines[section["offset"]["line"] - 1].startswith(f"/* ---- {name} "), name     # each section starts where its library does
    said = subprocess.run(["node", "-e", "require(process.argv[1]); console.log(typeof globalThis.Drishti.elements.libs['drishti-grid-view'].Grid)",
                           str(tmp_path / "drishti-elements.js")], capture_output=True, text=True, check=True).stdout
    assert said.strip() == "function"


# -- the package and its declarations (5.0.0) -------------------------------------------------------------------------------------------
@pytest.fixture(scope="module")
def installed(built, tmp_path_factory):
    """The tarball of the zip installed by npm, offline, into an empty project."""
    where = tmp_path_factory.mktemp("elements-app")
    name = dist.package_name(TRAIN.version)
    (where / name).write_bytes(zip_files(built / f"drishti-elements-{TRAIN.version}.zip")[name])
    (where / "package.json").write_text('{"name": "app", "version": "1.0.0", "private": true}\n', encoding="utf-8")
    env = {**os.environ, "npm_config_cache": str(where / "npm-cache")}
    r = subprocess.run(["npm", "install", "--offline", "--no-audit", "--no-fund", f"./{name}"], cwd=where, capture_output=True, text=True, env=env)
    assert r.returncode == 0, r.stderr[-2000:]
    return where


def test_the_package_exports_every_library_and_every_target_exists(installed):
    home = installed / "node_modules" / "@drishti" / "elements"
    exports = json.loads((home / "package.json").read_text(encoding="utf-8"))["exports"]
    for lib in ALL:
        for key in (f"./{dist.short(lib)}", f"./{dist.short(lib)}/bundle", f"./{dist.short(lib)}/min"):
            assert (home / exports[key]["default"]).is_file() and (home / exports[key]["types"]).is_file(), key


def test_the_kits_have_typed_entries_and_their_frameworks_are_optional_peers_never_installed(installed):
    home = installed / "node_modules" / "@drishti" / "elements"
    pkg = json.loads((home / "package.json").read_text(encoding="utf-8"))
    for sub in ("react", "vue", "angular", "svelte"):
        entry = pkg["exports"][f"./kits/{sub}"]
        assert (home / entry["default"]).is_file() and (home / entry["types"]).is_file(), sub
    assert pkg["exports"]["./kits/svelte"]["svelte"] == pkg["exports"]["./kits/svelte"]["default"]      # a bundler's Svelte condition
    assert all((home / "elements" / "drishti-kits" / "src" / f"drishti_kits-svelte-{e}.svelte").is_file() for e in ("-".join(("drishti", "grid")), "elements-view"))   # a tag, spelled apart from the old library name
    peers = {"@angular/core": ">=16", "react": ">=18", "svelte": ">=5", "vue": ">=3.3"}
    assert pkg["peerDependencies"] == peers
    assert pkg["peerDependenciesMeta"] == {k: {"optional": True} for k in peers}
    assert not [k for k in peers if (installed / "node_modules" / k).exists()]
    (installed / "kits.mjs").write_text("import { reactKit } from '@drishti/elements/kits/react';\n"
                                        "import { vueKit } from '@drishti/elements/kits/vue';\n"
                                        "import { bindElement, KIT_ELEMENTS } from '@drishti/elements/kits';\n"
                                        "console.log(typeof reactKit, typeof vueKit, typeof bindElement, KIT_ELEMENTS.length > 30);\n", encoding="utf-8")
    r = subprocess.run(["node", "kits.mjs"], cwd=installed, capture_output=True, text=True)
    assert r.returncode == 0 and r.stdout.split() == ["function", "function", "function", "true"], r.stderr[-2000:]


def test_the_installed_package_imports_the_grid(installed):
    (installed / "main.mjs").write_text("import { Grid } from '@drishti/elements/grid-view';\n"
                                        "import { createRequire } from 'node:module';\n"
                                        "const min = createRequire(import.meta.url)('@drishti/elements/kernel/min');\n"
                                        "console.log(typeof Grid, typeof min.load);\n", encoding="utf-8")
    r = subprocess.run(["node", "main.mjs"], cwd=installed, capture_output=True, text=True)
    assert r.returncode == 0 and r.stdout.split() == ["function", "function"], r.stderr[-2000:]


def test_the_package_is_reproducible(built):
    files = zip_files(built / f"drishti-elements-{TRAIN.version}.zip")
    name = dist.package_name(TRAIN.version)
    body = {p: b for p, b in files.items() if p not in (name, "drishti-elements.json")}
    assert dist.package_tarball(TRAIN, body) == files[name]


def typescript() -> Path:
    """The typescript package on this machine (nothing is fetched): DRISHTI_TYPESCRIPT, the system package, or the one an editor carries."""
    tsc = shutil.which("tsc")
    places = [os.environ.get("DRISHTI_TYPESCRIPT"), Path(tsc).resolve().parents[1] if tsc else None, "/usr/share/nodejs/typescript", "/usr/lib/node_modules/typescript",
              "/usr/local/lib/node_modules/typescript", "/snap/code/current/usr/share/code/resources/app/extensions/node_modules/typescript"]
    for p in places:
        if p and (Path(p) / "lib" / "typescript.js").is_file():
            return Path(p)
    pytest.fail("the TypeScript compiler is not on this machine: install the system package 'node-typescript' or name its folder in DRISHTI_TYPESCRIPT")


def compile_strict(files: list[Path]) -> None:
    r = subprocess.run(["node", str(ROOT / "tests" / "support" / "drishti_dts-check.cjs"), str(typescript()), *map(str, files)], capture_output=True, text=True)
    assert r.returncode == 0, (r.stdout + r.stderr)[-4000:]


def consumer(short_name: str, declarations: str) -> str:
    """A sample consumer of one library: it imports the library and names every value and type its declarations export."""
    lines = [f"import * as lib from '@drishti/elements/{short_name}';", "export const surface: typeof lib = lib;"]
    lines += [f"export const v{i}: typeof lib.{n} = lib.{n};" for i, n in enumerate(re.findall(r"^export declare (?:function|class|const) (\w+)", declarations, re.M))]
    lines += [f"export type T{i} = lib.{n};" for i, n in enumerate(re.findall(r"^export (?:interface|type) (\w+)", declarations, re.M))]
    return "\n".join(lines) + "\n"


GRID_CONSUMER = """import { Grid, type GridViewOptions } from '@drishti/elements/grid-view';
import { formatNumber } from '@drishti/elements/values';

interface Trade { desk: string; pnl: number }
const rows: Trade[] = [{ desk: 'Rates', pnl: 1250000 }, { desk: 'Credit', pnl: -340000 }];
const options: GridViewOptions = {
  columns: [{ field: 'desk', header: 'Desk' }, { field: 'pnl', header: 'P&L', type: 'number', format: 'amount0' }],
  rows: rows,
  getRowId: (r) => String(r.desk),
};
export const grid = new Grid(document.body, options);
export const text: string = formatNumber(rows[0].pnl, { decimals: 0 });
"""


def test_the_declarations_compile_under_strict_in_a_consumer_of_every_library(installed):
    home = installed / "node_modules" / "@drishti" / "elements"
    samples = [installed / "use_grid_sample.ts"]
    samples[0].write_text(GRID_CONSUMER, encoding="utf-8")
    for lib in ALL:
        s = dist.short(lib)
        samples.append(installed / f"use_{s}.ts")
        samples[-1].write_text(consumer(s, (home / f"elements/{lib}/drishti-{s}.d.ts").read_text(encoding="utf-8")), encoding="utf-8")
    compile_strict(samples)


def test_the_kits_element_and_event_types_compile_under_strict(installed):
    """drishti_kits-elements.d.ts, which every framework kit's types build on, reads as TypeScript against the packaged declarations."""
    found = next((installed / "node_modules" / "@drishti" / "elements").rglob("drishti_kits-elements.d.ts"))
    sample = installed / "use_kit_types.ts"
    lines = ["import type { DrishtiBoardEvents, DrishtiGridEvents, DrishtiSequenceEvents, DrishtiThreadsEvents, ElementsViewEvents } from './%s';"
             % (found.relative_to(installed).as_posix()[:-len(".d.ts")] + ".js"),
             "export type A = DrishtiGridEvents['drishti:edit-transaction'] | ElementsViewEvents['elements-view:painted'];"]
    for name, lib in (("Board", "views-board"), ("Threads", "views-threads"), ("Sequence", "tree-sequence")):
        lines += [f"import type {{ {name} }} from '@drishti/elements/{lib}';",          # the detail is the class, not just an object
                  f"export const is{name}: (d: Drishti{name}Events['drishti:ready']) => {name} = (d) => d.{name.lower()};"]
    sample.write_text("\n".join(lines) + "\n", encoding="utf-8")
    compile_strict([sample])


def test_the_internal_names_of_stable_libraries_are_marked_deprecated():
    """Names a stable library exports only by accident stay until the next major, and the reference and the declarations say so; the part
    contract (what the painter reads through a part's namespace) stays exported and is not deprecated (docs/VIEWS.md)."""
    internal = {"views-makers": "liveChart lastChoices windowText bucketOf explorer asksExplorer explorerFields chartSpecOf",
                "views-overlays": "answer", "views-pages": "icon", "views-board": "OTHER", "views-threads": "timeOf THREAD_ROW"}
    contract = {"views-makers": "exportPanel columnMenu drill chartExtras phoneBody computeStrip",
                "views-overlays": "apply prepare menu markCard starMenu noticeEl", "views-pages": "alertEl bannerEls rowActions submitBar"}
    views = (ROOT / "docs" / "VIEWS.md").read_text(encoding="utf-8")
    wrong = []
    for short_name in sorted(set(internal) | set(contract)):
        lib = "drishti-" + short_name
        declarations = dist.library_declarations(TRAIN, lib)[f"elements/{lib}/drishti-{short_name}.d.ts"].decode("utf-8")
        page = (ROOT / "docs" / "api" / f"{lib}.md").read_text(encoding="utf-8")
        for names, deprecated in ((internal.get(short_name, ""), True), (contract.get(short_name, ""), False)):
            for n in names.split():
                marked = bool(re.search(r"@deprecated[^\n]*\*/\nexport declare (?:function|const|class) " + n + r"\b", declarations))
                entry = re.search(r"^### (?:class )?`" + n + r"\b[^\n]*\n(.*?)(?=^##)", page + "\n##", re.M | re.S)
                if not re.search(r"^export declare (?:function|const|class) " + n + r"\b", declarations, re.M) or not entry:
                    wrong.append(f"{lib}: {n} is not exported")
                elif marked != deprecated or ("**Deprecated:**" in entry.group(1)) != deprecated:
                    wrong.append(f"{lib}: {n} should {'' if deprecated else 'not '}be deprecated")
                elif not deprecated and f"`{n}(" not in views:
                    wrong.append(f"docs/VIEWS.md: {n} of the {lib} part contract is not listed")
    assert wrong == []


@pytest.mark.parametrize("written", ["Nonsense", "{a: }", "function(string): Missing"])
def test_a_type_that_cannot_be_read_fails_the_declarations(tmp_path, written):
    src = tmp_path / "drishti-odd" / "src"
    src.mkdir(parents=True)
    (src / "drishti_index.js").write_text("export { f } from './drishti_odd.js';\n", encoding="utf-8")
    (src / "drishti_odd.js").write_text(f"/**\n * Does.\n * @param {{{written}}} x the value\n */\nexport function f(x) {{ return x; }}\n", encoding="utf-8")
    with pytest.raises(dist.dts.DtsError, match="cannot be written"):
        dist.dts.declarations("drishti-odd", src / "drishti_index.js", lambda other: other)
