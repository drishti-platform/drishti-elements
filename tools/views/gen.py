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
"""drishti-views' specification: the pinned copy of the ViewModel schema and the compact form its validator reads.

    python3 tools/views/gen.py                     # write elements/drishti-views-spec/src/drishti_views-schema.js from the copy
    python3 tools/views/gen.py --check             # exit 1 when the copy differs from its pin or the compact form is stale
    python3 tools/views/gen.py --sync ../drishti-rachana [--commit abc1234]
                                                   # copy spec/1/viewmodel.schema.json again, rewrite the pin, then write

The ViewModel specification has one home, drishti-rachana's ``spec/1/viewmodel.schema.json`` (decision N3). drishti-views ships a
byte-for-byte copy (``spec/drishti_viewmodel.schema.json``) whose SHA-256 is in ``spec/drishti_viewmodel.pin.json``. The compact form
is the copy without its annotations (``description``, ``title``, ``$comment``, ``$schema``, ``$id``, ``x-*``): only the keywords the
bundled validator implements. A schema that uses any other keyword is refused here, so the schema cannot outgrow its validator.
``tools/elements/build.py`` writes the same compact form (one build); this command is for the sync and for running it alone."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

HOME = Path(__file__).resolve().parents[2]
VIEWS = HOME / "elements" / "drishti-views-spec"
COPY = VIEWS / "spec" / "drishti_viewmodel.schema.json"
PIN = VIEWS / "spec" / "drishti_viewmodel.pin.json"
OUT = VIEWS / "src" / "drishti_views-schema.js"
SOURCE = Path("spec") / "1" / "viewmodel.schema.json"          # inside a drishti-rachana checkout

#: The keywords the validator (drishti_views-validate.js) implements; nothing else may appear in the compact form.
KEYWORDS = ("$ref", "$defs", "type", "properties", "required", "additionalProperties", "propertyNames", "items", "enum", "const",
            "pattern", "minimum", "maximum", "maxItems", "maxLength", "anyOf", "oneOf", "allOf", "if", "then", "format")
#: Annotations: read by people and tools, dropped from the compact form.
ANNOTATIONS = ("description", "title", "$comment", "$schema", "$id")
#: The names of a map (property names, definition names), not keywords.
MAPS = ("properties", "$defs")


class SpecError(Exception):
    """The copy or its schema cannot be used."""


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def compact(node, where: str = "#"):
    """The schema without annotations; a keyword the validator does not implement is refused with its place."""
    if isinstance(node, list):
        return [compact(x, f"{where}/{i}") for i, x in enumerate(node)]
    if not isinstance(node, dict):
        return node
    out = {}
    for k, v in node.items():
        if k in ANNOTATIONS or k.startswith("x-"):
            continue
        if k not in KEYWORDS:
            raise SpecError(f"{where}: the keyword {k!r} is not one the validator implements ({', '.join(KEYWORDS)})")
        if k in MAPS:
            out[k] = {name: compact(sub, f"{where}/{k}/{name}") for name, sub in v.items()}
        else:
            out[k] = compact(v, f"{where}/{k}")
    return out


def header() -> str:
    text = (HOME / "config" / "license-header.txt").read_text(encoding="utf-8").strip().splitlines()
    return "/*\n" + "".join(f" * {line}".rstrip() + "\n" for line in text) + " */\n"


#: Fragments that repeat hundreds of times in the compact form, written once as constants (the browser bundle's size is budgeted);
#: longest first, each defined from the ones before it.
ALIASES = (("$ns", '{"anyOf":[{"type":"string"},{"type":"null"}]}'), ("$s", '{"type":"string"}'), ("$o", '{"type":"object"}'),
           ("$b", '{"type":"boolean"}'), ("$i", '{"type":"integer"}'), ("$n", '{"type":"null"}'), ("$a", '{"type":"array"}'))


def aliased(body: str) -> tuple[str, str]:
    """The body with every repeated fragment replaced by its constant, and the constants' declarations (same object, shared)."""
    decl = []
    for name, frag in ALIASES:
        if frag in body:
            body = body.replace(frag, name)
            decl.append((name, frag))
    out = []
    for name, frag in decl:                       # a constant may use the shorter ones defined before it: replaced in order above, so use them here
        for n2, f2 in decl:
            if n2 != name:
                frag = frag.replace(f2, n2) if len(f2) < len(frag) else frag
        out.append(f"{name}={frag}")
    out.reverse()                                 # the shorter first: a constant is defined before the one that uses it
    return body, ("const " + ",".join(out) + ";\n") if out else ""


def shared(body: str) -> tuple[str, str]:
    """Second pass over the aliased body: key pairs written once as spreads, then the references and the arrays of them that repeat three
    times or more, each a constant (names $0, $1, ...; a constant may use the ones before it)."""
    decl = []
    kind = re.compile(r'\{"if":\{"properties":\{"kind":\{"const":"(\w+)"\}\},"required":\["kind"\]\},"then":\{"properties":\{"data":\{"anyOf":\[(\$\w+|\{"\$ref":"#/\$defs/\w+"\}),\$n\]\}\}\}\}')
    if len(kind.findall(body)) >= 3:                       # one function for the thirty-odd "this kind's data is that shape or null" clauses of a panel
        body = kind.sub(lambda m: '$k("' + m.group(1) + '",' + m.group(2) + ')', body)
        decl.append(("$k", '(k,r)=>({"if":{"properties":{"kind":{"const":k}},"required":["kind"]},"then":{"properties":{"data":{"anyOf":[r,$n]}}}})'))
    for name, frag in (("$X", '"additionalProperties":false'), ("$T", '"type":"object"')):
        if frag in body:
            body = body.replace(frag, "..." + name)
            decl.append((name, "{" + frag + "}"))
    for pat in (r'\{"\$ref":"#/\$defs/\w+"\}', r'\{"type":"array","items":\$\d+\}', r'\{"type":"array","items":\$\w\}'):
        counts: dict[str, int] = {}
        for m in re.findall(pat, body):
            counts[m] = counts.get(m, 0) + 1
        for frag, n in sorted(counts.items(), key=lambda kv: -len(kv[0]) * kv[1]):
            if n >= 3 and len(frag) * n > len(frag) + 6 * n:
                name = f"${sum(1 for d in decl if d[0][1:].isdigit())}"
                body = body.replace(frag, name)
                decl.append((name, frag))
    if not decl:
        return body, ""
    return body, "const " + ",".join(f"{n}={f}" for n, f in decl) + ";\n"


def render() -> str:
    """The generated module: the compact schema, its contract and the hash of the copy it was made from."""
    pin = json.loads(PIN.read_text(encoding="utf-8"))
    raw = json.loads(COPY.read_text(encoding="utf-8"))
    body = json.dumps(compact(raw), separators=(",", ":"), ensure_ascii=False)
    contract = str(raw.get("x-contract") or pin["contract"])
    body, consts = aliased(body)
    body, more = shared(body)
    consts += more
    return (header()
            + "/* The ViewModel schema in its compact form. GENERATED by tools/elements/build.py (tools/views/gen.py) from\n"
            "   elements/drishti-views-spec/spec/drishti_viewmodel.schema.json, the pinned copy of drishti-rachana's spec/1/viewmodel.schema.json:\n"
            "   do not edit (a static test refuses a stale copy). */\n\n"
            "/** The contract the schema describes, major.minor. @type {string} */\n"
            f"export const CONTRACT = {json.dumps(contract)};\n"
            "/** SHA-256 of the copy this form was made from (the pin). @type {string} */\n"
            f"export const SCHEMA_SHA256 = {json.dumps(pin['sha256'])};\n"
            + consts +
            "/** The compact schema (draft 2020-12 keywords only). @type {Object} */\n"
            f"export const SCHEMA = Object.freeze({body});\n")


def check_pin() -> list[str]:
    pin = json.loads(PIN.read_text(encoding="utf-8"))
    have = sha256(COPY)
    return [] if have == pin["sha256"] else [f"{COPY.relative_to(HOME)} has SHA-256 {have}, its pin says {pin['sha256']}: sync it (--sync)"]


def sync(rachana: Path, commit: str | None) -> None:
    src = rachana / SOURCE
    if not src.is_file():
        raise SpecError(f"{src}: no ViewModel schema there (a drishti-rachana checkout holds {SOURCE})")
    compact(json.loads(src.read_text(encoding="utf-8")))          # refused before anything is copied
    shutil.copyfile(src, COPY)
    pin = json.loads(PIN.read_text(encoding="utf-8"))
    pin["sha256"] = sha256(COPY)
    pin["contract"] = str(json.loads(COPY.read_text(encoding="utf-8")).get("x-contract") or pin["contract"])
    if commit:
        pin["commit"] = commit
    PIN.write_text(json.dumps(pin, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="exit 1 when the copy differs from its pin or the compact form is stale")
    ap.add_argument("--sync", metavar="DIR", help="a drishti-rachana checkout to copy spec/1/viewmodel.schema.json from")
    ap.add_argument("--commit", help="the drishti-rachana commit the copy is from (written into the pin)")
    a = ap.parse_args(argv)
    try:
        if a.sync:
            sync(Path(a.sync).resolve(), a.commit)
        problems = check_pin()
        text = render()
    except (SpecError, OSError, ValueError, KeyError) as e:
        print(f"views: {e}", file=sys.stderr)
        return 2
    if not OUT.is_file() or OUT.read_text(encoding="utf-8") != text:
        if a.check:
            problems.append(f"{OUT.relative_to(HOME)} is stale: run python3 tools/views/gen.py")
        else:
            OUT.write_text(text, encoding="utf-8")
            print(f"wrote: {OUT.relative_to(HOME)}")
    for p in problems:
        print(p, file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
