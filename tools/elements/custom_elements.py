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


def elements(root: Path = ROOT, words: bool = True) -> list[dict]:
    """Every custom element's contract; with ``words`` also its words, types and defaults (``enrich``)."""
    attrs = _input_attributes(root)
    raws = probe(root)
    els = sorted((describe(r, attrs) for r in raws), key=lambda e: e["tag"])
    if words:
        enrich(els, {r["tag"]: r for r in raws}, attrs, root)
    return els


# -- the words: anchor blocks (@element), the options typedef, the class's own JSDoc ---------------------------------------------------
ANCHOR = re.compile(r"/\*\*((?:(?!\*/).)*?@element\s+([a-z][a-z0-9]*-[a-z0-9-]+)(?:(?!\*/).)*?)\*/", re.S)
OPTIONS_JSON_WORDS = "Every option at once as one JSON object, read when the element joins the page (the `options` property takes the same object)."
#: words that say nothing about a field: the guard treats a field with only these as one without words
STOCK = ("watched: a change draws the element again", "read when the element joins the page", "read and write", "read", "write")


def _braced(text: str) -> tuple[str, str]:
    """``{Type} rest`` -> (``Type``, ``rest``) with nested braces kept; text that does not start with ``{`` -> ("", text)."""
    text = text.lstrip()
    if not text.startswith("{"):
        return "", text
    depth = 0
    for i, ch in enumerate(text):
        depth += ch == "{"
        depth -= ch == "}"
        if depth == 0:
            return text[1:i].strip(), text[i + 1:].strip()
    return "", text


def anchors(root: Path = ROOT) -> dict[str, dict]:
    """tag -> the words of its ``@element`` JSDoc block(s) in any library's ``src``: ``lead`` (the words before the tags), ``fires``
    (event -> {detail, words}), ``attr``, ``prop``, ``method`` (name -> words) and ``where`` (the files)."""
    out: dict[str, dict] = {}
    for f in sorted((root / "elements").glob("*/src/*.js")):
        text = f.read_text(encoding="utf-8")
        if "@element" not in text:
            continue
        for m in ANCHOR.finditer(text):
            d = out.setdefault(m.group(2), {"lead": "", "fires": {}, "attr": {}, "prop": {}, "method": {}, "where": []})
            d["where"].append(f.relative_to(root).as_posix())
            lead, tags = [], []
            for ln in (re.sub(r"^\s*\* ?", "", x) for x in m.group(1).strip().splitlines()):
                if ln.lstrip().startswith("@"):
                    tags.append(ln.strip())
                elif tags:
                    tags[-1] += " " + ln.strip()
                else:
                    lead.append(ln.strip())
            if any(lead):
                d["lead"] = " ".join(x for x in lead if x)
            for t in tags:
                k = re.match(r"@(fires|attr|prop|method)\s+(\S+)\s*(.*)", t, re.S)
                if not k:
                    continue
                kind, name, rest = k.group(1), k.group(2), " ".join(k.group(3).split())
                if kind == "fires":
                    detail, words = _braced(rest)
                    d["fires"][name] = {"detail": detail, "words": words}
                else:
                    typ, words = _braced(rest)
                    d[kind][name] = words
                    if typ:
                        d.setdefault(kind + "_type", {})[name] = typ
    return out


def _api():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "docs"))
    import elements_api                                                     # noqa: E402  the one JSDoc reader
    return elements_api


def options_of(tag: str, library: str, cache: dict) -> tuple[str, str, list[dict]]:
    """The element's options typedef (kits.OPTIONS): (library, name, [{name, type, default, optional, words}]); ("", "", []) when it has none."""
    opt = kits.OPTIONS.get(tag)
    if not opt:
        return "", "", []
    lib, name = opt.split(":") if ":" in opt else (library, opt)
    if lib not in cache:
        cache[lib] = {t["name"]: t for t in _api().typedefs(ROOT / "elements" / lib / "src")}
    t = cache[lib].get(name)
    if not t:
        return lib, name, []
    rows = []
    for p in t["doc"]["props"]:
        m = re.match(r"^(\[)?([\w.$]+)(?:=(.*?))?(\])?$", p["name"])
        if m:
            rows.append({"name": m.group(2), "type": p["type"], "default": m.group(3) or "", "optional": bool(m.group(1)), "words": p["desc"]})
    return lib, name, rows


def _class_docs(src: str) -> dict[str, str]:
    """name -> the description of the JSDoc block right above a method, getter or setter in a class's text."""
    api, out = _api(), {}
    for m in re.finditer(r"/\*\*((?:(?!\*/).)*?)\*/\s*(?:static\s+)?(?:async\s+)?(?:get\s+|set\s+)?([A-Za-z_]\w*)\s*\(", src, re.S):
        words = api.parse_doc(m.group(1))["desc"]
        if words and not words.startswith("@"):
            out.setdefault(m.group(2), words)
    return out


def enrich(els: list[dict], raws: dict[str, dict], input_attrs: list[str], root: Path = ROOT) -> None:
    """Add each element's words, types and defaults (the pages, the manifest and the coverage guard read them):

    ``lead``; ``attributes`` [{name, when (watched|read), type, default, words, option, ignored}]; ``fields`` {property: {access, type, words}};
    ``method_docs`` {method: words}; ``event_docs`` {event: {detail, words}}; ``options`` {library, typedef, rows}. Words come from the
    element's ``@element`` block first, then the option of the same name in its options typedef, then the JSDoc in its class."""
    marks, cache = anchors(root), {}
    types, _ = kits.property_types([{"tag": e["tag"], "library": e["library"], "properties": list(e["properties"])} for e in els])
    for e in els:
        a = marks.get(e["tag"], {"lead": "", "fires": {}, "attr": {}, "prop": {}, "method": {}, "where": []})
        olib, oname, rows = options_of(e["tag"], e["library"], cache)
        by_name = {r["name"]: r for r in rows}
        raw = raws.get(e["tag"], {})
        docs = {**_class_docs(raw.get("component", "")), **_class_docs(raw.get("src", ""))}
        is_input = "fromAttributes(this)" in raw.get("src", "")
        attrs = []
        for name, when in [(n, "watched") for n in e["observed"]] + [(n, "read") for n in e["read"]]:
            o = by_name.get(kits.camel(name))
            words = a["attr"].get(name) or (o["words"] if o else "") or (OPTIONS_JSON_WORDS if name == "options-json" else "")
            given = a.get("attr_type", {}).get(name, "")
            attrs.append({"name": name, "when": when, "type": "JSON" if name == "options-json" else (given or (o["type"] if o else "string")),
                          "typed": bool(given or o or name == "options-json"),
                          "default": o["default"] if o else "", "words": words, "option": o["name"] if o else "",
                          "ignored": bool(is_input and name in input_attrs and name != "options-json" and not o and not a["attr"].get(name))})
        fields = {}
        for p, access in e["properties"].items():
            o = by_name.get(p) if p != "options" else None            # an option named options (a select's list) is not the property
            words = a["prop"].get(p) or docs.get(p, "") or (o["words"] if o else "")
            if not words and p == "options" and oname:
                words = f"Every option at once (`{oname}`); setting it draws the element again."
            fields[p] = {"access": access, "type": types.get((e["tag"], p), "unknown"), "words": words}
        cls = re.match(r"\s*class\s+([A-Z]\w*)", raw.get("component", ""))
        e["lead"] = a["lead"]
        e["component_class"] = cls.group(1) if cls else ""
        e["attributes"] = attrs
        e["fields"] = fields
        e["method_docs"] = {m: a["method"].get(m) or docs.get(m, "") for m in e["methods"]}
        e["event_docs"] = {n: a["fires"].get(n, {"detail": "", "words": ""}) for n in e["events"]}
        e["fires"] = a["fires"]                                   # also of events a part of the element sends (the kind manifest has them)
        e["options"] = {"library": olib, "typedef": oname, "rows": rows}
        e["anchors"] = a["where"]


def manifest_events(root: Path = ROOT) -> dict[str, dict]:
    """tag -> {DOM event name: {detail schema, doc}} of the kind manifest (elements/drishti_kinds.json, the option schemas' reading)."""
    f = root / "elements" / "drishti_kinds.json"
    kinds = json.loads(f.read_text(encoding="utf-8"))["kinds"] if f.is_file() else []
    return {k["tag"]: {e["dom"]: e for e in k["eventDetail"].values()} for k in kinds}


def _shape(s: dict) -> str:
    """A detail schema as the type words of a page."""
    if "$ref" in s:
        return s["$ref"].split("/")[-1]
    if "x-code" in s:
        return "unknown"
    if "enum" in s:
        return "(" + "|".join(f"'{v}'" if isinstance(v, str) else json.dumps(v) for v in s["enum"]) + ")"
    if "anyOf" in s:
        return "(" + "|".join(_shape(x) for x in s["anyOf"]) + ")"
    if s.get("type") == "array":
        return _shape(s.get("items", {})) + "[]"
    if "properties" in s:
        return "{ " + ", ".join(f"{n}: {_shape(v)}" for n, v in s["properties"].items()) + " }" if s["properties"] else "{}"
    return str(s.get("type", "*"))


def page_events(read: dict[str, dict], manifest: dict[str, dict]) -> dict[str, dict]:
    """The rows of a page's Events table: every event of the manifest, and what else the element's code sends; the element's own @fires
    words win over the manifest's. A family the code names as ``x-<name>`` gives way to the manifest's names of it."""
    out = {n: d for n, d in read.items() if not ("<name>" in n and any(m.startswith(n.split("<")[0]) for m in manifest))}
    for name, e in manifest.items():
        had = out.get(name) or {}
        out[name] = {"detail": had.get("detail") or _shape(e["detail"]), "words": had.get("words") or e.get("doc", "")}
    return dict(sorted(out.items()))


def listed(els: list[dict], root: Path = ROOT) -> list[dict]:
    """The elements as the references list them (component pages, WEB_COMPONENTS.md, custom-elements.json, the framework kits): each with the events of its
    kind manifest beside those read from its code. Copies: the code's own reading, which the manifest is made from, stays as it was."""
    kinds = manifest_events(root)
    out = []
    for e in els:
        read = e.get("event_docs") or {n: {"detail": "", "words": ""} for n in e["events"]}
        of = kinds.get(e["tag"], {})
        read = {**{n: d for n, d in e.get("fires", {}).items() if n in of}, **read}      # a @fires type is said as written
        docs = page_events(read, of)
        out.append({**e, "events": list(docs), "event_docs": docs})
    return out


def _words(words: str, kind: str) -> str:
    return f"{words} ({kind})" if words else kind


def _type(t: str) -> dict:
    return {"type": {"text": t}} if t and t != "unknown" else {}


def manifest(els: list[dict], version: str) -> dict:
    """The Custom Elements Manifest (schema 2.1.0): one module per library entry, one class declaration per element."""
    modules: dict[str, dict] = {}
    for e in listed(els):
        path = f"elements/{e['library']}/{e['entry']}"
        mod = modules.setdefault(path, {"kind": "javascript-module", "path": path, "declarations": [], "exports": []})
        name = "".join(p.capitalize() for p in e["tag"].split("-")) + "Element"
        attrs = [{"name": x["name"], "description": _words(x["words"], "watched: a change draws the element again" if x["when"] == "watched" else
                                                             "read when the element joins the page"), **_type(x["type"]),
                  **({"default": x["default"]} if x["default"] else {}), **({"fieldName": x["option"]} if x["option"] else {})}
                 for x in e.get("attributes", [])]
        members = [{"kind": "field", "name": k, "description": _words(f["words"], f["access"]), **_type(f["type"]),
                    **({"readonly": True} if f["access"] == "read" else {})} for k, f in e.get("fields", {}).items()]
        members += [{"kind": "method", "name": m, **({"description": w} if w else {})} for m, w in e.get("method_docs", {}).items()]
        mod["declarations"].append({"kind": "class", "name": name, "tagName": e["tag"], "customElement": True,
                                    "description": (e["lead"] + " " if e.get("lead") else "") + f"<{e['tag']}> of {e['library']}" + ("; draws into an open shadow root" if e["shadow"] else "; no shadow root")
                                    + ("; form-associated" if e["formAssociated"] else "; not form-associated"),
                                    "attributes": attrs, "members": members,
                                    "events": [{"name": n, **_type(d["detail"]), **({"description": d["words"]} if d["words"] else {})}
                                               for n, d in e.get("event_docs", {}).items()],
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
    els = listed(els)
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
             (f"- **Forms.** {_cell(forms)} {'is' if len(forms) == 1 else 'are'} form-associated: the element is the form's field, so a `name` on it is all a form needs (read, set and reset the value through the form; see [inputs in a form](guides/inputs.md#in-a-form))." if forms else
              "- **Forms.** No element is form-associated (no `ElementInternals`): an input element is not submitted by a surrounding `<form>`. "
              "Read `el.value` and listen for `drishti:change`; `<drishti-form>` gathers its own fields."), "",
             "## Every element", "",
             "Each element has a page of its own under [components/](components/README.md); the tables below are the contract in brief.", ""]
    for lib in libs:
        lines += [f"### {lib}", ""]
        for e in (x for x in els if x["library"] == lib):
            props = [f"{k} ({v})" for k, v in e["properties"].items()]
            lines += [f"#### `<{e['tag']}>`", "",
                      f"[Its page](components/{e['tag']}.md): a live example, every attribute, property, option, event and method with its type and words, "
                      "and accessibility.", "",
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
        kit_files = kits.write(listed(els))
        print(f"{PAGE.relative_to(ROOT)}: {len(els)} elements; {len(kit_files)} kit files")
        return 0
    if not PAGE.is_file() or PAGE.read_text(encoding="utf-8") != text:
        print(f"{PAGE.relative_to(ROOT)} is not what the code says: run python3 tools/elements/custom_elements.py --write")
        return 1
    old = kits.stale(listed(els))
    if old:
        print(", ".join(str(p.relative_to(ROOT)) for p in old) + " not what the code says: run python3 tools/elements/custom_elements.py --write")
        return 1
    print(f"{PAGE.relative_to(ROOT)} is current ({len(els)} elements)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
