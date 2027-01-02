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
"""The option schemas and the kind manifests of the custom elements (Elements 5.1): what a Sutra may write on an element, typed.

One JSON Schema per element (draft 2020-12), kept per library in ``elements/<library>/drishti_options.schema.json`` under ``$defs/<tag>``, with the
library's named types beside it. Each schema is generated from the code's own words: the element's options typedef (and the typedefs it
names or extends), its other properties and attributes, read by ``custom_elements.py``; a **finish file**
(``tools/elements/option_schemas/finish/<tag>.json``) says by hand what the JSDoc leaves open (a bare ``Object``, ``*``) or classes an
option otherwise. Every option carries ``x-class``:

- ``value``: a literal written in the Sutra (a structure: columns, a spec, steps);
- ``expression``: a literal or a Rachana expression evaluated over the screen (a scalar: a title, a height, a switch);
- ``data``: rows that come from a ``data:`` entry of the Sutra, never written by hand or by a model;
- ``code-only``: a function, a DOM node or a live object of the page: a page's script may set it; a Sutra may not (refused at level 1.11).

The **kind manifest** of each element (``elements/drishti_kinds.json``, one list) is made from the schema: the kind's name ``el.<name>``,
its options with their class and level-1.4 type, the events with the type of their ``detail``, the two-way binding of ``value``, the text
alternative, and ``genui: offered`` or ``not-offered`` by the rule in ``rules.json`` (stable, typed, no code-only option required).

    python3 tools/elements/option_schemas/option_schemas.py --write [--only TAG ...]   # write the schemas and the manifests
    python3 tools/elements/option_schemas/option_schemas.py --check                      # fail when a file is not what the code says
    python3 tools/elements/option_schemas/option_schemas.py --measure [--only TAG ...]   # the share of options typed, and the untyped list"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parents[1] / "docs"))

import jsdoc_types as J                                   # noqa: E402
import custom_elements as CE                              # noqa: E402
import elements_api as API                                # noqa: E402

ROOT = HERE.parents[2]
FINISH = HERE / "finish"
RULES = json.loads((HERE / "rules.json").read_text(encoding="utf-8"))
SCHEMA_FILE = "drishti_options.schema.json"
KINDS_FILE = ROOT / "elements" / "drishti_kinds.json"
DIALECT = "https://json-schema.org/draft/2020-12/schema"
CLASSES = ("value", "expression", "data", "code-only")
#: schema subset 1, frozen: the only keywords a written schema may hold (check_props.mjs and the level 1.11 compiler read exactly these)
SUBSET_1 = ("$ref", "type", "enum", "const", "anyOf", "properties", "required", "additionalProperties", "items", "minItems", "maxItems",
            "minimum", "maximum", "pattern")
ANNOTATIONS = ("description", "default", "title", "$schema", "$id", "$comment", "$defs")
SCHEMA_SUBSET = 1
FINISH_ON = True                                          # False: the generator alone (the floor test measures that)
TAG_LINE = re.compile(r"^\s*\*?\s*@(bind|slot)\s+(.*)$", re.M)
EXTENDS = re.compile(r"@extends\s+\{([^}]*)\}")
CLASS_DECL = re.compile(r"^\s*(?:export\s+)?class\s+([A-Z]\w*)", re.M)


# -- the libraries' named types ------------------------------------------------------------------------------------------------------
class Types:
    """Every typedef of every library (``(library, name)``), the classes they declare (their instances are code), and the ``$defs`` a
    library's schema file collects while its elements are read."""

    def __init__(self, root: Path = ROOT):
        self.root = root
        self.typedefs: dict[tuple[str, str], dict] = {}
        self.classes: set[str] = set()
        for f in sorted((root / "elements").glob("*/src/*.js")):
            lib = f.parts[-3]
            text = f.read_text(encoding="utf-8")
            self.classes |= set(CLASS_DECL.findall(text))
            for m in API.TYPEDEF.finditer(text):
                d = API.parse_doc(m.group(1))
                if not d["typedef"] or not d["typedef"]["name"]:
                    continue
                ext = EXTENDS.search(m.group(1))
                self.typedefs.setdefault((lib, d["typedef"]["name"]), {"lib": lib, "name": d["typedef"]["name"], "type": d["typedef"]["type"],
                                                                        "props": d["props"], "desc": d["desc"], "extends": ext.group(1).strip() if ext else "",
                                                                        "module": f.relative_to(root).as_posix()})
        self.by_name: dict[str, list[tuple[str, str]]] = {}
        for k in self.typedefs:
            self.by_name.setdefault(k[1], []).append(k)

    def find(self, name: str, path: str, lib: str) -> tuple[str, str] | None:
        name = name.split(".")[-1]
        if path:
            m = re.search(r"(drishti-[a-z0-9-]+)/src/", path)
            plib = m.group(1) if m else lib
            if (plib, name) in self.typedefs:
                return (plib, name)
        if (lib, name) in self.typedefs:
            return (lib, name)
        cands = self.by_name.get(name, [])
        return cands[0] if len(cands) == 1 else (sorted(cands)[0] if cands else None)


def default_of(text: str):
    """A typedef's ``[name=default]`` as JSON, when it reads as JSON (a quoted word, a number, true, false, null, [] or {})."""
    t = (text or "").strip()
    if not t:
        return None
    if t[:1] == "'" and t[-1:] == "'":
        return t[1:-1]
    try:
        return json.loads(t)
    except ValueError:
        return None


class Reader:
    """Reads one library's elements into schemas; ``defs`` gathers the named types they use (stripped of code, finished by hand)."""

    def __init__(self, types: Types, lib: str, finish_defs: dict, def_patch: dict | None = None):
        self.types, self.lib = types, lib
        self.defs: dict[str, dict] = {}
        self.finish_defs = finish_defs
        self.def_patch = def_patch or {}
        self.busy: set[str] = set()

    def finish_node(self, n):
        """A finish file's schema with every ``{"x-jsdoc": "<type text>"}`` read as that JSDoc type (so a finish names a library's typedef)."""
        if isinstance(n, dict):
            if "x-jsdoc" in n:
                rest = {k: v for k, v in n.items() if k != "x-jsdoc"}
                return {**self.type_of(n["x-jsdoc"], self.lib), **rest}
            return {k: self.finish_node(v) for k, v in n.items()}
        if isinstance(n, list):
            return [self.finish_node(v) for v in n]
        return n

    def named(self, ctx_lib: str):
        def resolve(name: str, path: str) -> dict:
            base = name.split(".")[-1]
            if base in self.finish_defs:
                if base not in self.defs:
                    self.defs[base] = {}
                    self.defs[base] = self.finish_node(self.finish_defs[base])
                return {"$ref": f"#/$defs/{base}"}
            key = self.types.find(name, path, ctx_lib)
            if key is None:
                if base in self.types.classes:
                    return {"x-code": base}
                return {"x-unresolved": base}
            if base not in self.defs and base not in self.busy:
                self.busy.add(base)
                d = self.typedef_schema(key)
                for prop, ps in self.def_patch.get(base, {}).items():   # the finish files' word on one property of a named type
                    if set(ps) == {"x-host"}:                                # a host mark: the property keeps its type and becomes the host's
                        d.setdefault("properties", {})[prop] = {**d.get("properties", {}).get(prop, {}), "x-host": True}
                        continue
                    d.setdefault("properties", {})[prop] = self.finish_node(ps)
                self.defs[base] = d
                self.busy.discard(base)
            if J.is_code(self.defs.get(base, {})):
                return {"x-code": base}
            return {"$ref": f"#/$defs/{base}"}
        return resolve

    def type_of(self, text: str, ctx_lib: str) -> dict:
        try:
            return J.parse(text, self.named(ctx_lib))
        except J.TypeError_ as e:
            return {"x-unreadable": f"{text}: {e}"}

    def props_of(self, key: tuple[str, str], seen: frozenset = frozenset()) -> tuple[dict, list[str], dict]:
        """A typedef's properties (its @extends first), as (properties, required, rows by name)."""
        t = self.types.typedefs[key]
        props, req, rows = {}, [], {}
        if t["extends"] and key not in seen:
            m = re.match(r"(?:import\(['\"]([^'\"]+)['\"]\)\.)?([\w$]+)", t["extends"])
            base = self.types.find(m.group(2), m.group(1) or "", key[0]) if m else None
            if base:
                props, req, rows = self.props_of(base, seen | {key})
        for p in t["props"]:
            m = re.match(r"^(\[)?([\w.$]+)(?:=(.*?))?(\])?$", p["name"])
            if not m:
                continue
            name, optional, dflt = m.group(2), bool(m.group(1)), default_of(m.group(3) or "")
            s = self.type_of(p["type"], key[0])
            if p["desc"]:
                s = {**s, "description": p["desc"]}
            if dflt is not None:
                s = {**s, "default": dflt}
            parts = name.split(".")
            if len(parts) > 1:                                          # @property {T} [a.b]: b inside a
                parent = props.setdefault(parts[0], {"type": "object", "properties": {}, "additionalProperties": False})
                parent.setdefault("properties", {})[parts[1]] = s
                continue
            props[name] = s
            rows[name] = {"type": p["type"], "default": m.group(3) or "", "words": p["desc"]}
            if not optional and name not in req:
                req.append(name)
            elif optional and name in req:
                req.remove(name)
        return props, req, rows

    def typedef_schema(self, key: tuple[str, str]) -> dict:
        t = self.types.typedefs[key]
        base = t["type"].strip()
        if t["props"] or base in ("", "Object", "object"):
            props, req, _ = self.props_of(key)
            s = {"type": "object", "properties": props, "additionalProperties": False}
            if req:
                s["required"] = req
        else:
            s = self.type_of(base, key[0])
        s, dropped = J.strip_code(s)
        s = J.mark_rows(s, RULES["data_names"])
        if t["desc"]:
            s = {**s, "description": t["desc"]}
        if dropped:
            s = {**s, "x-code-dropped": sorted(set(dropped))}
        return s


# -- classes, typing, measuring ------------------------------------------------------------------------------------------------------
def scalar(s: dict, defs: dict) -> bool:
    if "$ref" in s:
        d = defs.get(s["$ref"].split("/")[-1], {})
        return scalar(d, defs) if d is not s else False
    if "anyOf" in s:
        return all(scalar(x, defs) for x in s["anyOf"])
    if "enum" in s or "const" in s:
        return True
    return s.get("type") in ("string", "number", "integer", "boolean", "null")


def classify(name: str, s: dict, defs: dict) -> str:
    if J.is_code(s):
        return "code-only"
    if name in RULES["data_names"]:
        return "data"
    if s.get("type") == "array" and J.is_open(s.get("items", {})) and name not in RULES["not_data_names"]:
        return "data"
    return "expression" if scalar(s, defs) else "value"


def untyped_reason(s: dict, cls: str, defs: dict) -> str:
    """Why an option is not typed ('' when it is): an open place, a name not found, a type text not read."""
    if cls in ("code-only", "data") or s.get("x-host"):
        return ""
    bad = []
    def walk(n, path, seen):
        if not isinstance(n, dict):
            return
        if "x-unresolved" in n:
            bad.append(f"{path}: the type {n['x-unresolved']} is not found")
        if "x-unreadable" in n:
            bad.append(f"{path}: {n['x-unreadable']}")
        ref = n.get("$ref", "")
        if ref.startswith("#/$defs/"):
            nm = ref.split("/")[-1]
            if nm not in seen:
                walk(defs.get(nm, {}), path, seen | {nm})
        for k, v in (n.get("properties") or {}).items():
            walk(v, f"{path}.{k}", seen)
        for k in ("items", "additionalProperties"):
            if isinstance(n.get(k), dict):
                walk(n[k], path + ("[]" if k == "items" else ".*"), seen)
        for v in (n.get("anyOf") or []):
            walk(v, path, seen)
    walk(s, "$", frozenset())
    clean = json.loads(json.dumps(s).replace('"x-unresolved"', '"x-unresolved-name"').replace('"x-unreadable"', '"x-unreadable-text"'))
    bad += [f"{p}: open (says nothing about what it holds)" for p in J.open_paths(_without_marks(clean), "$", defs)]
    return "; ".join(dict.fromkeys(bad))


def _without_marks(s):
    if isinstance(s, dict):
        if "x-unresolved-name" in s or "x-unreadable-text" in s:
            return {"type": "null"}                                    # reported once above, not again as open
        return {k: _without_marks(v) for k, v in s.items()}
    if isinstance(s, list):
        return [_without_marks(v) for v in s]
    return s


def loose(s, defs: dict, seen: frozenset = frozenset()) -> bool:
    """True when the schema reaches a deliberately loose place (``x-loose``: any JSON, such as a form's value): typed, but not shaped."""
    if not isinstance(s, dict):
        return False
    if s.get("x-loose"):
        return True
    ref = s.get("$ref", "")
    if ref.startswith("#/$defs/"):
        nm = ref.split("/")[-1]
        if nm not in seen and loose(defs.get(nm, {}), defs, seen | {nm}):
            return True
    kids = list((s.get("properties") or {}).values()) + [s.get("additionalProperties"), s.get("items")] + list(s.get("anyOf") or [])
    return any(loose(k, defs, seen) for k in kids if isinstance(k, dict))


def load_finish(tag: str) -> dict:
    if not FINISH_ON:
        return {}
    f = FINISH / f"{tag}.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else {}


def library_finish(tags: list[str]) -> tuple[dict, dict]:
    """(defs, def_patch) of a library's elements' finish files, with the shared ones of finish/_common.json."""
    defs, patch = {}, {}
    common = HERE / "finish" / "_common.json"
    files = [json.loads(common.read_text(encoding="utf-8"))] if common.is_file() and FINISH_ON else []
    for t in tags:
        files.append(load_finish(t))
    for f in files:
        defs.update(f.get("defs", {}))
        for k, v in f.get("def_patch", {}).items():
            patch.setdefault(k, {}).update(v)
    return defs, patch


def element_schema(e: dict, reader: Reader) -> tuple[dict, dict]:
    """(schema, report) of one element: its options with their classes; the report lists every option with typed or the reason not."""
    fin = load_finish(e["tag"])
    props: dict[str, dict] = {}
    required: list[str] = []
    source: dict[str, str] = {}
    opt = CE.kits.OPTIONS.get(e["tag"], "")
    olib, oname = (opt.split(":") if ":" in opt else (e["library"], opt)) if opt else ("", "")
    if oname:
        key = reader.types.find(oname, "", olib)
        if key:
            p, req, _ = reader.props_of(key)
            props.update(p)
            required += req
            source.update({k: "options typedef" for k in p})
    for name, f in e.get("fields", {}).items():                        # the element's own properties beyond options (a chart's spec)
        if name == "options" or name in props:
            continue
        t = f["type"]
        if "[" in t and t.endswith("']"):                              # FormOptions['value']: already an option
            continue
        s = reader.type_of(t if t != "unknown" else "*", e["library"])
        if f.get("words"):
            s = {**s, "description": f["words"]}
        if f["access"] == "read":
            continue
        props[name] = s
        source[name] = "property"
    for a in e.get("attributes", []):                                 # attributes that are no option (an input's generic ones are ignored)
        if a["ignored"] or a["name"] == "options-json" or a["option"] or CE.kits.camel(a["name"]) in props:
            continue
        s = reader.type_of(a["type"] or "string", e["library"])
        props[CE.kits.camel(a["name"])] = {**s, **({"description": a["words"]} if a["words"] else {})}
        source[CE.kits.camel(a["name"])] = "attribute"
    for name, f in fin.get("options", {}).items():                    # the hand finish: a schema, a class, words
        if name not in props and not f.get("add"):
            raise SystemExit(f"finish/{e['tag']}.json: {name} is not an option of {e['tag']} (write \"add\": true for a new one)")
        base = props.get(name, {})
        if "schema" in f:
            s = dict(reader.finish_node(f["schema"]))
            for k in ("description", "default"):
                if k in base and k not in s:
                    s[k] = base[k]
            props[name] = s
            source[name] = "finish"
        if f.get("class"):
            props[name] = {**props[name], "x-class": f["class"]}
        if f.get("host"):
            props[name] = {**props[name], "x-host": True}
        if f.get("required") is True and name not in required:
            required.append(name)
    report = {}
    out_props = {}
    for name, s in props.items():
        cls = s.get("x-class")
        stripped, dropped = J.strip_code({k: v for k, v in s.items() if k != "x-class"})
        if cls is None:
            cls = classify(name, stripped, reader.defs)
        if cls == "code-only":
            stripped = {"x-code": stripped.get("x-code", "function") if J.is_code(stripped) else "set by a page's script",
                        **({"description": s["description"]} if s.get("description") else {})}
        why = untyped_reason(stripped, cls, reader.defs)
        node = {**stripped, "x-class": cls}
        if dropped and cls != "code-only":
            node["x-code-dropped"] = sorted(set(dropped))
        if why:
            node["x-untyped"] = why
        out_props[name] = node
        report[name] = {"class": cls, "typed": not why, "why": why, "source": source.get(name, ""), "loose": loose(node, reader.defs)}
    schema = {"type": "object", "title": f"<{e['tag']}> options", "description": e.get("lead", ""), "properties": out_props,
              "additionalProperties": False}
    req = [r for r in required if r in out_props]
    if req:
        schema["required"] = req
    return schema, report


# -- the manifests -------------------------------------------------------------------------------------------------------------------
def kind_name(tag: str) -> str:
    return "el." + re.sub(r"^(drishti|elements)-", "", tag)


def level14_type(s: dict, cls: str, defs: dict) -> dict:
    """The option's type in level 1.4's words (text, integer, number, boolean, list, expression), or ``json`` (a structure, level 1.11)."""
    if cls == "expression":
        out = {"type": "expression"}
        vals = s.get("enum") or ([s["const"]] if "const" in s else None)
        if vals and all(isinstance(v, str) for v in vals):
            out["values"] = vals
        return out
    if s.get("type") == "array" and s.get("items", {}).get("type") == "string" and set(s["items"]) <= {"type", "description"}:
        return {"type": "list"}
    return {"type": "json"}


def detail_schema(text: str, reader: Reader, lib: str) -> dict:
    if not text or text.strip() in ("null", "{}"):
        return {"type": "null"} if text.strip() == "null" else {"type": "object", "properties": {}, "additionalProperties": False}
    s = reader.type_of(text, lib)
    s, _ = J.strip_code(s)
    return s


def event_detail(word: str, text: str, reader: Reader, lib: str, override: dict) -> tuple[dict, list[str]]:
    """An event's ``detail`` as a closed, typed schema: a field that is a live object stays ``x-code`` (it cannot be read as
    ``event.<field>``); the finish file may mark a field (any JSON: ``JsonValue``). Returns (schema, the fields left open)."""
    t = (text or "").strip()
    if not t or t == "null":
        return {"type": "null"}, []
    s = reader.type_of(t, lib)
    ref = s.get("$ref", "")
    if ref.startswith("#/$defs/") and reader.defs.get(ref.split("/")[-1], {}).get("type") != "object":
        s = {k: v for k, v in reader.defs[ref.split("/")[-1]].items() if k not in ("description", "x-code-dropped")}   # a named union (one record or null): written in place, the forms a detail takes
    if s.get("type") == "object" and "properties" in s:
        props = {k: (reader.finish_node(override[k]) if k in override else v) for k, v in s["properties"].items()}
        s = {**s, "properties": props}
    open_ = []
    for k, v in (s.get("properties") or {}).items():
        why = untyped_reason(v, "value", reader.defs)
        if why:
            open_.append(f"{k}: {why}")
    if "properties" not in s and not J.is_code(s):
        why = untyped_reason(s, "value", reader.defs)
        if why:
            open_.append(f"$: {why}")
    return s, open_


def source_tags(root: Path = ROOT) -> dict[str, dict]:
    """tag -> what its ``@element`` block declares for the manifest: ``@bind <property> <event> <detail field>`` (the two-way binding)
    and ``@slot <name> {<what it holds>} <words>``."""
    out: dict[str, dict] = {}
    for f in sorted((root / "elements").glob("*/src/*.js")):
        text = f.read_text(encoding="utf-8")
        if "@element" not in text:
            continue
        for m in CE.ANCHOR.finditer(text):
            d = out.setdefault(m.group(2), {"bind": [], "slots": []})
            for kind, rest in TAG_LINE.findall(m.group(1)):
                if kind == "bind":
                    parts = rest.split()
                    if len(parts) >= 3:
                        d["bind"].append({"property": parts[0], "event": parts[1].split(":")[-1], "detail": parts[2]})
                else:
                    sm = re.match(r"(\S+)\s*(?:\{([^}]*)\})?\s*(.*)", rest.strip())
                    if sm:
                        d["slots"].append({"name": sm.group(1), "holds": (sm.group(2) or "").strip(), "doc": sm.group(3).strip()})
    for tag, a in CE.anchors(root).items():                            # every @fires, also the events a part of the element dispatches
        out.setdefault(tag, {"bind": [], "slots": []})["fires"] = a["fires"]
    return out


def manifest(e: dict, schema: dict, report: dict, stability: str, reader: Reader, file: str, tags: dict) -> dict:
    fin = load_finish(e["tag"])
    opts = {}
    for name, s in schema["properties"].items():
        cls = s["x-class"]
        o = {"class": cls, **(level14_type(s, cls, reader.defs) if cls != "code-only" else {"type": "code"})}
        if name in schema.get("required", []):
            o["required"] = True
        if s.get("x-host"):
            o["host"] = True
        if report[name]["loose"]:
            o["loose"] = True
        if s.get("description"):
            o["doc"] = s["description"]
        if not report[name]["typed"]:
            o["untyped"] = True
        opts[name] = o
    events = {}
    declared_fires = tags.get(e["tag"], {}).get("fires", {})
    docs = {**{n: declared_fires.get(n, {"detail": "", "words": ""}) for n in e.get("events", [])}, **declared_fires}
    for n, d in sorted(docs.items()):
        word = n.split(":", 1)[-1]                                   # drishti:ready, elements-view:painted
        if not re.match(r"^[a-z][a-z0-9-]{0,31}$", word):
            continue
        detail, open_ = event_detail(word, d.get("detail", ""), reader, e["library"], fin.get("events", {}).get(word, {}))
        events[word] = {"dom": n, "detail": detail, **({"doc": d["words"]} if d.get("words") else {})}
        if open_:
            events[word]["untyped"] = open_
    declared = tags.get(e["tag"], {"bind": [], "slots": []})
    bind = {b["property"]: {"event": b["event"], "detail": b["detail"]} for b in declared["bind"]}
    for p, b in bind.items():
        if b["event"] not in events:
            raise SystemExit(f"<{e['tag']}> @bind {p}: the element sends no event {b['event']}")
    data = data_places(schema, reader.defs)
    use = RULES.get("use", {}).get(e["tag"], "")
    offered, why = offer(e, stability, opts, use)
    label = re.sub(r"^(drishti|elements)-", "", e["tag"]).replace("-", " ")
    return {"kind": kind_name(e["tag"]), "label": label[:1].upper() + label[1:], "tag": e["tag"], "library": e["library"], "stability": stability,
            "genui": "offered" if offered else "not-offered", **({"genuiWhy": why} if why else {}), **({"use": use} if use else {}),
            "doc": e.get("lead", ""), "schema": f"{e['library']}/{SCHEMA_FILE}#/$defs/{e['tag']}",
            "options": opts, "events": list(events), "eventDetail": events, "bind": bind, "data": data, "slots": declared["slots"],
            "alt": RULES["alt"].get(e["tag"], f"A {label}"), **({"altRequired": True} if e["tag"] in RULES.get("alt_required", []) else {})}


def data_places(schema: dict, defs: dict) -> list[dict]:
    """Where rows from a data entry go: ``{path, shape}``, shape ``rows`` (a list of records), ``record`` (one record: a grand total's
    figures) or the name of the type it takes (GraphData)."""
    out = []
    for name, s in schema["properties"].items():
        if s.get("x-class") == "data":
            ref = s.get("$ref", "")
            out.append({"path": name, "shape": ref.split("/")[-1] if ref.startswith("#/$defs/") else "rows" if s.get("type") == "array" else "record"})
    out += [{"path": p, "shape": "rows"} for p in data_inside(schema, defs)]
    return out


def data_inside(schema: dict, defs: dict) -> list[str]:
    """The places inside a structured option that hold rows from a data entry (a chart's spec.data), as dotted paths."""
    out = []
    def walk(n, path, seen):
        if not isinstance(n, dict):
            return
        if n.get("x-class") == "data" and "." in path:
            out.append(path)
            return
        ref = n.get("$ref", "")
        if ref.startswith("#/$defs/"):
            nm = ref.split("/")[-1]
            if nm not in seen:
                walk(defs.get(nm, {}), path, seen | {nm})
        for k, v in (n.get("properties") or {}).items():
            walk(v, f"{path}.{k}" if path else k, seen)
    for name, s in schema["properties"].items():
        if s.get("x-class") not in ("data", "code-only"):
            walk(s, name, frozenset())
    return out


def offer(e: dict, stability: str, opts: dict, use: str = "") -> tuple[bool, str]:
    """The rule of rules.json: stable, not a host of Sutras itself, not a job the Core language already does (``use``), not held for a
    gate (``held``), every required option writable, at least one option a Sutra may write."""
    if stability != "stable":
        return False, f"stability {stability}: only stable elements are offered"
    if e["tag"] in RULES["never_offered"]:
        return False, RULES["never_offered"][e["tag"]]
    if use:
        return False, f"the Core language does this job: write {use}"
    if e["tag"] in RULES.get("held", {}):
        return False, RULES["held"][e["tag"]]
    blocked = [n for n, o in opts.items() if o.get("required") and (o["class"] == "code-only" or o.get("untyped") or o.get("host"))]
    if blocked:
        return False, "a required option a Sutra cannot write: " + ", ".join(blocked)
    if not any(o["class"] != "code-only" and not o.get("untyped") and not o.get("host") for o in opts.values()):
        return False, "no option a Sutra may write"
    return True, ""


# -- the whole run ---------------------------------------------------------------------------------------------------------------------
def stability_of(lib: str) -> str:
    return json.loads((ROOT / "elements" / lib / "drishti_library.json").read_text(encoding="utf-8")).get("stability", "")


def selected_tags() -> list[str]:
    """The elements that have a schema: the ones rules.json lists (the hard five of the prototype, then every stable element)."""
    return list(RULES["elements"])


def check_subset(node, where: str) -> None:
    """Fails on a keyword outside schema subset 1 anywhere in a written schema (the x- marks are annotations)."""
    if isinstance(node, list):
        for i, v in enumerate(node):
            check_subset(v, f"{where}[{i}]")
        return
    if not isinstance(node, dict):
        return
    for k, v in node.items():
        if k.startswith("x-"):
            continue
        if k not in SUBSET_1 and k not in ANNOTATIONS:
            raise SystemExit(f"{where}: the keyword {k!r} is outside schema subset {SCHEMA_SUBSET} ({', '.join(SUBSET_1)})")
        if k in ("properties", "$defs"):
            for name, sub in v.items():
                check_subset(sub, f"{where}/{k}/{name}")
        elif k in ("items", "additionalProperties") and isinstance(v, dict):
            check_subset(v, f"{where}/{k}")
        elif k == "anyOf":
            check_subset(v, f"{where}/anyOf")


def elements_version() -> str:
    return json.loads((ROOT / "elements" / "drishti_train.json").read_text(encoding="utf-8"))["elements"]


def build(only: list[str] | None = None, finish: bool = True) -> tuple[dict[Path, bytes], dict]:
    """The files and the reports; ``finish=False``: the generator alone, without any finish file (what the floor measures)."""
    global FINISH_ON
    FINISH_ON = finish
    try:
        return _build(only)
    finally:
        FINISH_ON = True


def _build(only: list[str] | None) -> tuple[dict[Path, bytes], dict]:
    els = {e["tag"]: e for e in CE.elements()}
    tags_declared = source_tags()
    types = Types()
    tags = only or selected_tags()
    missing = [t for t in tags if t not in els]
    if missing:
        raise SystemExit("no such element: " + ", ".join(missing))
    by_lib: dict[str, list[str]] = {}
    for t in tags:
        by_lib.setdefault(els[t]["library"], []).append(t)
    files: dict[Path, bytes] = {}
    reports, kinds = {}, []
    for lib in sorted(by_lib):
        reader = Reader(types, lib, *library_finish(by_lib[lib]))
        file = f"elements/{lib}/{SCHEMA_FILE}"
        out_defs = {}
        for tag in sorted(by_lib[lib]):
            schema, report = element_schema(els[tag], reader)
            out_defs[tag] = schema
            reports[tag] = report
            kinds.append(manifest(els[tag], schema, report, stability_of(lib), reader, file, tags_declared))
        for k in sorted(reader.defs):
            out_defs.setdefault(k, reader.defs[k])
        doc = {"$schema": DIALECT, "$id": f"drishti-elements/{lib}/{SCHEMA_FILE}",
               "$comment": "Generated by tools/elements/option_schemas/option_schemas.py --write from the code and its finish files. Do not edit by hand.",
               "title": f"The options of the custom elements of {lib}", "x-elements": sorted(by_lib[lib]), "$defs": out_defs}
        check_subset(doc, file)
        files[ROOT / file] = (json.dumps(doc, indent=1, ensure_ascii=False, sort_keys=False) + "\n").encode("utf-8")
    kinds.sort(key=lambda k: k["kind"])
    hashes = {p.relative_to(ROOT / "elements").as_posix(): hashlib.sha256(b).hexdigest() for p, b in sorted(files.items())}
    head = {"$comment": "Generated by tools/elements/option_schemas/option_schemas.py --write. Do not edit by hand. Schema pointers are relative to this file.",
            "manifestVersion": 1, "elementsVersion": elements_version(), "schemaSubset": SCHEMA_SUBSET, "schemas": hashes, "kinds": kinds}
    files[KINDS_FILE] = (json.dumps(head, indent=1, ensure_ascii=False) + "\n").encode("utf-8")
    return files, reports


def finish_overrides(tag: str) -> int:
    """How many shapes an element's finish file writes by hand (option schemas, named-type properties, named types, event fields): the
    ceiling of rules.json bounds it; classes and marks (class, host, and a named-type property or event field that is only an ``x-code`` or ``x-host`` mark)
    are not counted."""
    f = FINISH / f"{tag}.json"
    if not f.is_file():
        return 0
    d = json.loads(f.read_text(encoding="utf-8"))
    mark = lambda s: isinstance(s, dict) and set(s) in ({"x-code"}, {"x-host"})
    return (sum(1 for o in d.get("options", {}).values() if "schema" in o) + sum(1 for v in d.get("def_patch", {}).values() for s in v.values() if not mark(s))
            + len(d.get("defs", {})) + sum(1 for v in d.get("events", {}).values() for s in v.values() if not mark(s)))


def measure(reports: dict) -> dict:
    out = {"elements": {}, "units": {}}
    for tag, rep in reports.items():
        n = len(rep)
        typed = sum(1 for r in rep.values() if r["typed"])
        code = sum(1 for r in rep.values() if r["class"] == "code-only")
        out["elements"][tag] = {"options": n, "typed": typed, "code_only": code, "share": typed / n if n else 1.0,
                                "by_hand": sum(1 for r in rep.values() if r["source"] == "finish"), "loose": sorted(k for k, r in rep.items() if r["loose"]),
                                "untyped": {k: r["why"] for k, r in rep.items() if not r["typed"]},
                                "classes": {c: sum(1 for r in rep.values() if r["class"] == c) for c in CLASSES}}
    for unit, spec in RULES.get("units", {}).items():
        rep = reports.get(spec["element"], {})
        names = [k for k in rep if re.search(spec["options"], k)]
        typed = sum(1 for k in names if rep[k]["typed"])
        out["units"][unit] = {"element": spec["element"], "options": len(names), "typed": typed, "share": typed / len(names) if names else 1.0,
                              "untyped": {k: rep[k]["why"] for k in names if not rep[k]["typed"]}}
    tot = sum(v["options"] for v in out["elements"].values())
    typ = sum(v["typed"] for v in out["elements"].values())
    nc = sum(v["options"] - v["code_only"] for v in out["elements"].values())
    ntyp = sum(v["typed"] - v["code_only"] for v in out["elements"].values())
    out["total"] = {"options": tot, "typed": typ, "share": typ / tot if tot else 1.0, "writable_options": nc, "writable_typed": ntyp,
                    "writable_share": ntyp / nc if nc else 1.0}
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--write", action="store_true")
    g.add_argument("--check", action="store_true")
    g.add_argument("--measure", action="store_true")
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--json", action="store_true", help="--measure: print the whole measure as JSON")
    ap.add_argument("--alone", action="store_true", help="--measure: the generator alone, without the finish files")
    a = ap.parse_args(argv)
    files, reports = build(a.only, finish=not a.alone)
    if a.measure:
        m = measure(reports)
        if a.json:
            print(json.dumps(m, indent=1))
            return 0
        for tag, v in m["elements"].items():
            print(f"{tag}: {v['typed']}/{v['options']} typed ({v['share']:.1%}); classes {v['classes']}; {v['by_hand']} finished by hand; loose: {', '.join(v['loose']) or 'none'}")
            for k, why in v["untyped"].items():
                print(f"    untyped {k}: {why}")
        for u, v in m["units"].items():
            print(f"[{u}] in {v['element']}: {v['typed']}/{v['options']} typed ({v['share']:.1%})")
        t = m["total"]
        print(f"TOTAL {t['typed']}/{t['options']} typed ({t['share']:.1%}); without code-only: {t['writable_typed']}/{t['writable_options']} ({t['writable_share']:.1%})")
        return 0
    if a.write:
        if a.only:
            raise SystemExit("--write writes every element of rules.json (the manifests are one file); --only is for --measure")
        for p, b in files.items():
            p.write_bytes(b)
        print(f"{len(files) - 1} schema files, {len(reports)} elements; {KINDS_FILE.relative_to(ROOT)}")
        return 0
    stale = [p for p, b in files.items() if not p.is_file() or p.read_bytes() != b]
    have = {p for p in (ROOT / "elements").glob(f"*/{SCHEMA_FILE}")}
    extra = sorted(have - set(files))
    if stale or extra:
        print("not what the code says (run python3 tools/elements/option_schemas/option_schemas.py --write): "
              + ", ".join(str(p.relative_to(ROOT)) for p in stale + extra))
        return 1
    print(f"the option schemas and kind manifests are current ({len(reports)} elements)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
