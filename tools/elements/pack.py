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
"""``python3 tools/elements/cli.py pack``: one JavaScript file and one style sheet with exactly the libraries an application names and the ones
they require, for a page that wants two files and no loader (docs/topics/installing.md, Pick libraries).

* the JavaScript: a header naming what is inside, the vendored engines the libraries need (ECharts for drishti-chart; ``--no-engines``
  when the page brings its own), then each library's bundle, deepest first. Loaded as a classic script it registers every library on
  ``Drishti.elements`` and defines the web components; ``Drishti.elements.base`` is set to ``<the file's folder>/elements/`` so what a
  library loads later (CodeMirror, the map shapes) is read from beside the file;
* the style sheet: the design tokens (every theme, or with ``--theme`` one theme on :root) and each library's component sheet;
* beside them, from the manifest's one list (``dist.runtime_files``, the list ``dist`` ships too): each library's parts (``elements/<lib>/<file>``,
  loaded by ``loadPart``; their style sheets are in the one sheet), hand-written workers with the files they import, fixtures, and
  only when a packed library reads them at run time: ``vendor/codemirror/`` (drishti-inputs' code editor) and, with
  ``--maps``, ``vendor/echarts/maps/`` (the chart's map shapes: every one, or the groups named); ``THIRD-PARTY-NOTICES.txt`` (the same notices as the release tree); ``drishti-elements.cdx.json`` (its bill of materials); ``custom-elements.json`` (the same manifest as the release tree); and ``drishti-elements-pack.json``: what is inside, with SRI hashes.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import dist

JS_NAME, CSS_NAME, RECORD = "drishti-elements.js", "drishti-elements.css", "drishti-elements-pack.json"

LICENCE_BLOCK = re.compile(r"^/\*\n( \*[^\n]*\n)+? \*/\n")


DATA_FILES = ("data/formats.yaml", "data/world-regions.yaml")


def body(text: str) -> str:
    """A sheet or bundle without its own licence header (the packed file carries it once, at the top)."""
    return LICENCE_BLOCK.sub("", text, count=1).strip("\n") + "\n"


PRELUDE = ("(function (root) {\n"
           "  'use strict';\n"
           "  var D = root.Drishti = root.Drishti || {}, E = D.elements = D.elements || {};\n"
           "  var cs = typeof document !== 'undefined' && document.currentScript;\n"
           "  /* the packed file's folder stands for the static root: elements/ beside it, vendor/ beside it */\n"
           "  if (!E.base && cs && cs.src) { E.base = cs.src.replace(/[^/]*(\\?.*)?$/, '') + 'elements/'; }\n"
           "})(typeof window !== 'undefined' ? window : globalThis);\n")


def pack(libs: list[str], out: Path, theme: str | None = None, engines: bool = True,
         maps=False, train: dist.Train | None = None, data: bool = False, label: str | None = None, with_uses: bool = False, minified: bool = False) -> dict:
    """Writes the packed JavaScript and style sheet (and what they read at run time) into ``out``; returns the record of what is inside.
    With ``data`` the shared tables a server reads too (``data/formats.yaml``, ``data/world-regions.yaml``) ride along under ``data/``,
    listed with their hashes like every other file: one pinned folder holds both the painter and the tables its host formats with.
    ``maps``: False (none), True or ``all`` (every shape) or the asset groups to copy (``world,USA,CAN``: the world, and one country's first-level
    regions by its three-letter code; ``dist.map_groups()`` lists them). ``minified``: the script holds the minified bundles (the engines stay
    as vendored) with a source map beside it. ``with_uses``: also pack what the libraries may load at run time by name
    (their ``uses`` and the providers of the registry points they ``need``). ``label`` is the version the pack says of itself (headers and record) when a host pins an untagged build, e.g. ``3.3.2-dev+<commit>``:
    it must be the version of the folder the pack is vendored in; default the train's own."""
    train = train or dist.Train()
    version = label or train.version
    groups = dist.maps_wanted(maps)
    names = train.carried(train.resolve(train.with_uses(libs) if with_uses else libs))
    table = dist.themes()
    chosen = dist.theme_alias(theme, table) if theme else None
    inside = ", ".join(f"{n} {version}" for n in names)
    words = (f"Drishti Elements {version}, packed by tools/elements/cli.py pack: {inside}.")
    js = [dist.HEADER_CSS, f"/* {words}\n   Engines inside: " + ("none (the page brings its own)" if not engines else "{engines}") + ". */\n", PRELUDE]
    engine_names, css_parts, extra = [], [], {}
    for n in names:
        spec = train.libs[n]
        if engines:
            for s in spec.get("scripts") or []:
                if s not in engine_names:
                    engine_names.append(s)
                    js.append(f"/* ---- {s} (vendored, its licence: {Path(s).parent.as_posix()}/LICENSE) ---- */\n")
                    js.append((dist.ROOT / s).read_text(encoding="utf-8").rstrip("\n") + "\n;\n")
        extra.update(dist.runtime_files(train, n, maps=groups))       # workers, parts, fixtures, assets: the manifest's one list, as dist ships them
    js[1] = js[1].replace("{engines}", ", ".join(engine_names) or "none needed")
    sections: list[dict] = []                                    # minified: where each library's code starts, with its own source map
    for n in names:
        js.append(f"/* ---- {n} {version} ---- */\n")
        readable = (dist.ELEMENTS / n / dist.bundle_name(n)).read_text(encoding="utf-8")
        if not minified:
            js.append(body(readable))
            continue
        made = dist.minified(train, n)
        at = f"elements/{n}/{dist.builder.min_name(dist.bundle_name(n))}"
        code = made[at].decode("utf-8").split("\n//# sourceMappingURL=")[0] + "\n"
        source_map = json.loads(made[at + ".map"])
        source_map["sourcesContent"] = [readable]                # the pack holds no readable bundle, so its map carries the text
        sections.append({"offset": {"line": "".join(js).count("\n"), "column": 0}, "map": source_map})
        js.append(code)
        extra.update({p: b for p, b in made.items() if p != at and p != at + ".map"})     # its parts, for a page that loads them minified
    tokens = dist.theme_css(chosen, table) if chosen else (dist.ROOT / dist.TOKENS).read_text(encoding="utf-8")
    css_parts.append(f"/* {words}\n   Theme: " + (f"{chosen} only, on :root" if chosen else "every theme (data-theme on <html>; the default without one)")
                     + ". Override a token after this sheet: :root { --d-accent: #0a6; } */\n")
    css_parts.append("/* ---- the design tokens ---- */\n" + body(tokens))
    seen = {dist.TOKENS}
    for n in names:                                              # a part's sheet rides in the one sheet (the loader skips a sheet a pack has)
        for c in (train.libs[n].get("css") or []) + [c for p in (train.libs[n].get("parts") or {}).values() for c in p.get("css") or []]:
            if c not in seen:
                seen.add(c)
                css_parts.append(f"/* ---- {c} ({n}) ---- */\n" + body((dist.ROOT / c).read_text(encoding="utf-8")))
    if minified:
        js.append(f"//# sourceMappingURL={JS_NAME}.map\n")
    files = {JS_NAME: "".join(js).encode("utf-8"), CSS_NAME: (dist.HEADER_CSS + "".join(css_parts)).encode("utf-8")}
    for c in [c for c in extra if c in seen]:
        extra.pop(c)                                             # folded into the sheet above; an asset's sheet (the sandbox frame's) ships as it is
    files.update(extra)
    if minified:
        files[JS_NAME + ".map"] = (json.dumps({"version": 3, "file": JS_NAME, "sections": sections}, separators=(",", ":")) + "\n").encode("utf-8")
    if data:
        for t in DATA_FILES:
            files[t] = (dist.ROOT / t).read_bytes()
    files[dist.NOTICES] = dist.third_party_notices(dist.ROOT / "vendor", (dist.ROOT / "vendor" / "VENDOR.md").read_text(encoding="utf-8"), version)   # the same notices as the release tree
    files[dist.custom_elements.MANIFEST_NAME] = dist.custom_elements.manifest_bytes(version)   # the same Custom Elements Manifest as the release tree
    import sbom
    files[sbom.SBOM_NAME] = sbom.document(train, files, form="pack", libs=names)                    # the pack's bill of materials (its own files, every vendored row)
    out.mkdir(parents=True, exist_ok=True)
    dist.write_tree(files, out)
    record = {"elements": version, "libraries": {n: version for n in names},
              "requested": libs, "maps": "none" if not groups else ("all" if groups is True else sorted(groups)), "theme": chosen or "all", "engines": engine_names,
              "files": dist.integrity(files)}
    if minified:
        record["minifier"], record["reproducible"] = f"terser {dist.builder.terser_version()}", not dist.builder.override()
    (out / RECORD).write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    return record
