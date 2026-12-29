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
"""The web components of Elements, read from the code: the Custom Elements Manifest (``custom-elements.json`` of the release tree) and the
contract page (``docs/WEB_COMPONENTS.md``).

Each library's ``install`` runs under Node against a stand-in window whose registry records what is defined, so the list is the code's own:
the tag, the attributes the element watches (a change draws again), the attributes it reads once when it joins the page, its properties and
public methods, the DOM events it sends, whether it draws into a shadow root, its slots and ``::part`` names, and whether it is
form-associated. An input element's events are its component's (``emit('change')`` reaches the page as ``drishti:change``).

    python3 tools/elements/custom_elements.py --write    # rewrite docs/WEB_COMPONENTS.md and the framework kits' generated files (kits.py)
    python3 tools/elements/custom_elements.py --check    # fail when the page or a kit file is not what the code says
    python3 tools/elements/custom_elements.py --json     # print the manifest"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import kits

ROOT = Path(__file__).resolve().parents[2]
PAGE = ROOT / "docs" / "WEB_COMPONENTS.md"
MANIFEST_NAME = "custom-elements.json"

NODE_PROBE = r"""
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
(async () => {
  const ROOT = process.argv[1];
  const M = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti_elements.json'), 'utf8'));
  const mods = {}, out = [], tables = {};
  for (const name of Object.keys(M.libraries).sort()) {
    try { mods[name] = await import(pathToFileURL(join(ROOT, 'elements', name, M.libraries[name].entry)).href); } catch (e) { /* the import test reports it */ }
  }
  for (const name of Object.keys(mods)) {
    const mod = mods[name];
    if (mod.INPUT_ELEMENTS) { Object.assign(tables, mod.INPUT_ELEMENTS); }
    if (mod.DESIGNER_ELEMENTS) { Object.assign(tables, mod.DESIGNER_ELEMENTS); }
  }
  for (const name of Object.keys(mods)) {
    const mod = mods[name];
    if (typeof mod.install !== 'function') { continue; }
    const defs = [];
    class HTMLElement {}
    const registry = { m: new Map(), define(t, c) { defs.push([t, c]); this.m.set(t, c); }, get(t) { return this.m.get(t); }, whenDefined() { return Promise.resolve(); } };
    const node = () => ({ getAttribute() { return null; }, setAttribute() {}, appendChild() {}, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {}, style: {}, classList: { add() {}, remove() {}, contains() { return false; } } });
    const doc = Object.assign(node(), { createElement: node, documentElement: node(), head: node(), body: node(), readyState: 'complete' });
    const root = { customElements: registry, HTMLElement, CustomEvent: class {}, Event: class {}, document: doc, getComputedStyle() { return {}; },
                   addEventListener() {}, MutationObserver: class { observe() {} disconnect() {} }, requestAnimationFrame() { return 0; }, setTimeout() { return 0; }, location: { pathname: '/' } };
    root.window = root;
    try { mod.install(root); } catch (e) { /* what it defined before the stand-in fell short still counts */ }
    for (const [tag, cls] of defs) {
      const props = {}, methods = [];
      for (let p = cls.prototype; p && p !== HTMLElement.prototype && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
        for (const k of Object.getOwnPropertyNames(p)) {
          if (k === 'constructor' || k in props || methods.includes(k)) { continue; }
          const d = Object.getOwnPropertyDescriptor(p, k);
          if (d.get || d.set) { props[k] = { get: !!d.get, set: !!d.set }; } else if (typeof d.value === 'function') { methods.push(k); }
        }
      }
      const comp = tables[tag];
      out.push({ library: name, entry: M.libraries[name].entry, tag, observed: [].concat(cls.observedAttributes || []),
                 formAssociated: !!cls.formAssociated, props, methods, src: cls.toString(), component: comp ? comp.toString() : '' });
    }
  }
  process.stdout.write(JSON.stringify(out));
})().catch((e) => { process.stderr.write(String(e && e.stack)); process.exit(1); });
"""

INTERNAL = {"make"}   # the input elements' own step from options to component (connectedCallback and the options setter call it)
LIFECYCLE = {"connectedCallback", "disconnectedCallback", "attributeChangedCallback", "adoptedCallback", "formResetCallback", "formDisabledCallback",
             "formStateRestoreCallback", "formAssociatedCallback"}


def probe(root: Path = ROOT) -> list[dict]:
    r = subprocess.run(["node", "-e", NODE_PROBE, str(root)], capture_output=True, text=True, check=False)
    if r.returncode != 0:
        raise RuntimeError("node could not read the web components: " + r.stderr.strip()[:600])
    return json.loads(r.stdout)


def _input_attributes(root: Path) -> list[str]:
    """The attributes an input element reads when it joins the page (drishti_inputs-element.js: ATTRS, then options-json)."""
    src = (root / "elements" / "drishti-inputs-core" / "src" / "drishti_inputs-element.js").read_text(encoding="utf-8")
    m = re.search(r"const ATTRS = \[([^\]]*)\]", src)
    return (re.findall(r"'([a-z-]+)'", m.group(1)) if m else []) + ["options-json"]


def _private(src: str) -> set[str]:
    return set(re.findall(r"@private[^\n]*\*/\s*(?:static\s+|async\s+|get\s+|set\s+)?([A-Za-z_]\w*)\s*\(", src))


def _kebab(name: str) -> str:
    return re.sub(r"[A-Z]", lambda c: "-" + c.group(0).lower(), name)


def describe(raw: dict, input_attrs: list[str]) -> dict:
    """One element's contract from what the probe read."""
    src, comp = raw["src"], raw["component"]
    observed = sorted(set(raw["observed"]))
    read = set(re.findall(r"this\.(?:getAttribute|hasAttribute)\(\s*'([a-z][a-z0-9-]*)'", src))
    if "fromAttributes(this)" in src:
        read = (read | set(input_attrs)) - {"native"}
        if "o.native" in comp:                                         # <drishti-select native>
            read.add("native")
    events = set()
    for m in re.finditer(r"CustomEvent\(\s*'([a-z][a-z0-9:.-]*)'(\s*\+)?", src):
        events.add(m.group(1) + ("<name>" if m.group(2) else ""))
    if "fromAttributes(this)" in src:                                  # an input element: its component's emit(name) is drishti:<name>
        events |= {"drishti:" + _kebab(n) for n in re.findall(r"\bemit\(\s*'([A-Za-z]+)'", comp)}
    private = _private(src)
    props = {k: v for k, v in raw["props"].items() if not k.startswith("_") and k not in private}
    methods = sorted(k for k in raw["methods"] if not k.startswith("_") and k not in LIFECYCLE and k not in INTERNAL and k not in private)
    return {
        "tag": raw["tag"], "library": raw["library"], "entry": raw["entry"],
        "observed": observed, "read": sorted(read - set(observed)),
        "properties": {k: ("read and write" if v["get"] and v["set"] else "read" if v["get"] else "write") for k, v in sorted(props.items())},
        "methods": methods, "events": sorted(events),
        "shadow": "attachShadow" in src or "this.shadowRoot" in src,
        "slots": sorted(set(re.findall(r"<slot(?:\s+name=\\?[\"']([\w-]+))?", src)) - {""}),
        "parts": sorted(set(re.findall(r"\bpart=\\?[\"']([\w -]+)", src)) | set(re.findall(r"setAttribute\(\s*'part'\s*,\s*'([\w -]+)'", src))),
        "formAssociated": raw["formAssociated"],
    }


def elements(root: Path = ROOT) -> list[dict]:
    attrs = _input_attributes(root)
    return sorted((describe(r, attrs) for r in probe(root)), key=lambda e: e["tag"])


def manifest(els: list[dict], version: str) -> dict:
    """The Custom Elements Manifest (schema 2.1.0): one module per library entry, one class declaration per element."""
    modules: dict[str, dict] = {}
    for e in els:
        path = f"elements/{e['library']}/{e['entry']}"
        mod = modules.setdefault(path, {"kind": "javascript-module", "path": path, "declarations": [], "exports": []})
        name = "".join(p.capitalize() for p in e["tag"].split("-")) + "Element"
        attrs = [{"name": a, "description": "watched: a change draws the element again"} for a in e["observed"]]
        attrs += [{"name": a, "description": "read when the element joins the page"} for a in e["read"]]
        members = [{"kind": "field", "name": k, "description": v, **({"readonly": True} if v == "read" else {})} for k, v in e["properties"].items()]
        members += [{"kind": "method", "name": m} for m in e["methods"]]
        mod["declarations"].append({"kind": "class", "name": name, "tagName": e["tag"], "customElement": True,
                                    "description": f"<{e['tag']}> of {e['library']}" + ("; draws into an open shadow root" if e["shadow"] else "; no shadow root")
                                    + ("; form-associated" if e["formAssociated"] else "; not form-associated"),
                                    "attributes": attrs, "members": members, "events": [{"name": n} for n in e["events"]],
                                    "slots": [{"name": s} for s in e["slots"]], "cssParts": [{"name": p} for p in e["parts"]]})
        mod["exports"].append({"kind": "custom-element-definition", "name": e["tag"], "declaration": {"name": name, "module": path}})
    return {"schemaVersion": "2.1.0", "readme": "docs/WEB_COMPONENTS.md", "package": {"name": "drishti-elements", "version": version},
            "modules": [modules[k] for k in sorted(modules)]}


def manifest_bytes(version: str, root: Path = ROOT) -> bytes:
    return (json.dumps(manifest(elements(root), version), indent=2, ensure_ascii=False) + "\n").encode("utf-8")


HEADER = """<!--
  Drishti Elements

  Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
  All rights reserved.

  PROPRIETARY.

  This file is the proprietary property of Ashutosh Sinha.
  Copying, use, modification or distribution of this file, via any medium,
  is not permitted except with the express prior written permission of the
  copyright holder.

  See the LICENSE file in the root of this repository.
-->
<!-- Generated by tools/elements/custom_elements.py --write from the code. Do not edit by hand. -->
"""


def _cell(items: list[str]) -> str:
    return ", ".join(f"`{i}`" for i in items) if items else "none"


def page(els: list[dict]) -> str:
    libs = sorted({e["library"] for e in els})
    shadow = [e["tag"] for e in els if e["shadow"]]
    slots = sorted({f"<{e['tag']}>" for e in els if e["slots"]})
    parts = sorted({f"<{e['tag']}>" for e in els if e["parts"]})
    forms = sorted({f"<{e['tag']}>" for e in els if e["formAssociated"]})
    other = sorted({n for e in els for n in e["events"] if not n.startswith("drishti:")})
    lines = [HEADER, "# The web components", "",
             f"Elements defines **{len(els)} custom elements** in {len(libs)} libraries. Each library's `install` defines its own when the library "
             "loads in a page; `define({ tag })` (or the library's own define function) registers one under another name. The release tree carries "
             f"the same list as a Custom Elements Manifest, `{MANIFEST_NAME}` (schema 2.1.0), for editors and documentation tools. The framework kits "
             "(drishti-kits: React, Vue 3, Svelte, Angular) are generated from the same reading of the code ([KITS.md](KITS.md)).", "",
             "## The contract", "",
             "- **Attributes and properties.** Attributes carry the simple values (text, a mode, a density). A *watched* attribute draws the element "
             "again when it changes; a *read* attribute is read when the element joins the page. Objects (options, a model, data) are properties "
             "only: `el.options = {...}`. Setting `options` draws again; `el.component` (or the element's own named property) is the plain API.",
             "- **Events.** DOM events are named `drishti:<name>`" + (f" (besides {_cell(other)})" if other else "") + ", bubble, and carry their "
             "data in `detail`. Events that a drawn part sends from inside (a grid's cell click) are on the library's API page.",
             (f"- **Shadow DOM.** {_cell(shadow)} {'draws' if len(shadow) == 1 else 'draw'} into an open shadow root; every other element draws in "
              "the light DOM, so the page's theme tokens and the library's style sheet reach it." if shadow else
              "- **Shadow DOM.** Every element draws in the light DOM, so the page's theme tokens and the library's style sheet reach it."),
             (f"- **Slots.** {_cell(slots)} {'has' if len(slots) == 1 else 'have'} slots (see the table)." if slots else
              "- **Slots.** No element has slots: an element draws its content from its properties and options; child content is not projected "
              "(`<elements-view>` reads an inline `<script type=\"application/json\">` child as its ViewModel)."),
             (f"- **`::part`.** {_cell(parts)} {'exposes' if len(parts) == 1 else 'expose'} `::part` names (see the table)." if parts else
              "- **`::part`.** No element exposes `::part` names. Styling goes through the theme tokens (`css/drishti_tokens.css`) and the "
              "documented class names of each library."),
             (f"- **Forms.** {_cell(forms)} {'is' if len(forms) == 1 else 'are'} form-associated." if forms else
              "- **Forms.** No element is form-associated (no `ElementInternals`): an input element is not submitted by a surrounding `<form>`. "
              "Read `el.value` and listen for `drishti:change`; `<drishti-form>` gathers its own fields."), "",
             "## Every element", ""]
    for lib in libs:
        lines += [f"### {lib}", ""]
        for e in (x for x in els if x["library"] == lib):
            props = [f"{k} ({v})" for k, v in e["properties"].items()]
            lines += [f"#### `<{e['tag']}>`", "",
                      "| | |", "|---|---|",
                      f"| Watched attributes | {_cell(e['observed'])} |",
                      f"| Read attributes | {_cell(e['read'])} |",
                      f"| Properties | {_cell(props)} |",
                      f"| Methods | {_cell(e['methods'])} |",
                      f"| Events | {_cell(e['events'])} |",
                      f"| Shadow root | {'open' if e['shadow'] else 'none'} |",
                      f"| Slots, `::part` | {_cell(e['slots'] + e['parts'])} |",
                      f"| Form-associated | {'yes' if e['formAssociated'] else 'no'} |", ""]
    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--write", action="store_true")
    g.add_argument("--check", action="store_true")
    g.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    els = elements()
    if a.json:
        version = json.loads((ROOT / "elements" / "drishti_train.json").read_text(encoding="utf-8")).get("version", "")
        sys.stdout.write(json.dumps(manifest(els, version), indent=2) + "\n")
        return 0
    text = page(els)
    if a.write:
        PAGE.write_text(text, encoding="utf-8")
        kit_files = kits.write(els)
        print(f"{PAGE.relative_to(ROOT)}: {len(els)} elements; {len(kit_files)} kit files")
        return 0
    if not PAGE.is_file() or PAGE.read_text(encoding="utf-8") != text:
        print(f"{PAGE.relative_to(ROOT)} is not what the code says: run python3 tools/elements/custom_elements.py --write")
        return 1
    old = kits.stale(els)
    if old:
        print(", ".join(str(p.relative_to(ROOT)) for p in old) + " not what the code says: run python3 tools/elements/custom_elements.py --write")
        return 1
    print(f"{PAGE.relative_to(ROOT)} is current ({len(els)} elements)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
