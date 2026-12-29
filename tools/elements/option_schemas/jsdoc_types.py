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
"""A JSDoc type expression as JSON Schema: the one reader of the option schemas (option_schemas.py).

The grammar is the one the libraries write: ``string``, ``number``, ``boolean``, ``null``, ``*``; string and number literals; ``T[]``;
``Array<T>``, ``Object<K, V>``, ``Record<K, V>``, ``Promise<T>``; record types ``{a: T, b?: T}``; unions with or without parentheses;
``?T`` (nullable) and ``!T``; ``function(...): T``; ``import('./file.js').Name``; a named type (a typedef of a library, resolved by the
caller's ``named``); ``Name['key']`` (an indexed type). What JSON cannot hold (a function, a DOM node, an engine object, a promise) is
marked ``{"x-code": "<what>"}``: such a value is code, never a Sutra's. ``*`` and a bare ``Object`` give ``{}`` (open): the schema says
nothing about them, so they count as untyped until a finish file says what they hold."""
from __future__ import annotations

import re
from typing import Callable

#: names whose values are code or live objects of the page, never data a Sutra can write
CODE_NAMES = {
    "Function", "function", "HTMLElement", "Element", "Node", "Document", "DocumentFragment", "Window", "Event", "KeyboardEvent", "MouseEvent",
    "PointerEvent", "AbortSignal", "AbortController", "Blob", "File", "FileList", "Worker", "ShadowRoot", "HTMLInputElement", "HTMLCanvasElement",
    "CanvasRenderingContext2D", "CSSStyleSheet", "Error", "Response", "EventTarget", "Map", "Set", "WeakMap", "RegExp", "Promise", "Date", "Symbol", "ResizeObserver", "MutationObserver",
}

TOKEN = re.compile(r"\s*(=>|\.\.\.|[A-Za-z_$][\w$]*|'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\"|-?\d+(?:\.\d+)?|[()<>{}\[\],:|?!.*=])")


class TypeError_(ValueError):
    """A type text the reader cannot read."""


def tokens(text: str) -> list[str]:
    out, i = [], 0
    text = text.strip()
    while i < len(text):
        m = TOKEN.match(text, i)
        if not m:
            raise TypeError_(f"unreadable at {text[i:i + 20]!r}")
        out.append(m.group(1))
        i = m.end()
    return out


def is_code(s: dict) -> bool:
    return isinstance(s, dict) and "x-code" in s


def is_open(s) -> bool:
    """True when the schema node says nothing: ``{}``, or an object with no properties and no rule for its values."""
    if not isinstance(s, dict):
        return False
    keys = set(s) - {"description", "default", "x-code", "x-drop", "title", "x-words", "examples", "x-class"}
    if not keys:
        return True
    if s.get("type") == "object" and not ({"properties", "patternProperties", "$ref", "oneOf", "anyOf"} & keys):
        ap = s.get("additionalProperties", True)
        return ap is True or is_open(ap)
    return False


def holds_rows(s) -> bool:
    """True when a node is (or offers, in a union) a list of open records: rows."""
    if not isinstance(s, dict):
        return False
    if s.get("type") == "array" and is_open(s.get("items", {})):
        return True
    return any(holds_rows(x) or (isinstance(x, dict) and any(holds_rows(v) for v in x.get("properties", {}).values())) for x in s.get("anyOf", []))


def mark_rows(s, names) -> dict:
    """The node with every property named in ``names`` (rows, data) that holds rows marked ``x-class: data``, at any depth: rows come
    from a panel's data entry, never written by hand."""
    if isinstance(s, list):
        return [mark_rows(x, names) for x in s]
    if not isinstance(s, dict):
        return s
    out = {k: mark_rows(v, names) for k, v in s.items()}
    for k, v in (out.get("properties") or {}).items():
        if k in names and holds_rows(v):
            out["properties"][k] = {**v, "x-class": "data"}
    return out


def open_paths(s, path: str = "", defs: dict | None = None, seen: frozenset = frozenset()) -> list[str]:
    """Every place inside a schema that is open (``is_open``), with its JSON path; ``$ref`` into ``defs`` followed once."""
    if not isinstance(s, dict):
        return []
    if is_code(s) or s.get("x-class") in ("data", "code-only"):
        return []                                                       # rows from a data entry, or code: not the schema's to type
    if is_open(s):
        return [path or "$"]
    out = []
    ref = s.get("$ref", "")
    if ref.startswith("#/$defs/") and defs is not None:
        name = ref[len("#/$defs/"):]
        if name not in seen and name in defs:
            out += open_paths(defs[name], path, defs, seen | {name})
    for k, v in (s.get("properties") or {}).items():
        out += open_paths(v, f"{path}.{k}", defs, seen)
    if isinstance(s.get("additionalProperties"), dict):
        out += open_paths(s["additionalProperties"], f"{path}.*", defs, seen)
    if isinstance(s.get("items"), dict):
        out += open_paths(s["items"], f"{path}[]", defs, seen)
    for k in ("anyOf", "oneOf"):
        for i, v in enumerate(s.get(k) or []):
            out += open_paths(v, f"{path}|{i}", defs, seen)
    return out


def has_code(s, defs: dict | None = None, seen: frozenset = frozenset()) -> bool:
    if not isinstance(s, dict):
        return False
    if is_code(s):
        return True
    ref = s.get("$ref", "")
    if ref.startswith("#/$defs/") and defs is not None:
        name = ref[len("#/$defs/"):]
        if name not in seen and name in defs and has_code(defs[name], defs, seen | {name}):
            return True
    kids = list((s.get("properties") or {}).values()) + [s.get("additionalProperties"), s.get("items")] + list(s.get("anyOf") or []) + list(s.get("oneOf") or [])
    return any(has_code(k, defs, seen) for k in kids if isinstance(k, dict))


def union(parts: list[dict]) -> dict:
    """A union of schemas, flattened; string literals folded into one ``enum``; a lone part returned as it is."""
    flat: list[dict] = []
    for p in parts:
        flat += p["anyOf"] if set(p) == {"anyOf"} else [p]
    lits = [p["const"] for p in flat if set(p) == {"const"}]
    rest = [p for p in flat if set(p) != {"const"}]
    out = rest + ([{"enum": lits}] if len(lits) > 1 else [{"const": lits[0]}] if lits else [])
    if any(p == {} for p in out):
        return {}                                                        # anything at all
    dedup: list[dict] = []
    for p in out:
        if p not in dedup:
            dedup.append(p)
    return dedup[0] if len(dedup) == 1 else {"anyOf": dedup}


def nullable(s: dict) -> dict:
    return s if s == {} else union([s, {"type": "null"}])


class Parser:
    def __init__(self, text: str, named: Callable[[str, str], dict]):
        self.t = tokens(text)
        self.i = 0
        self.named = named

    def peek(self, k: int = 0) -> str:
        return self.t[self.i + k] if self.i + k < len(self.t) else ""

    def take(self, want: str | None = None) -> str:
        tok = self.peek()
        if want is not None and tok != want:
            raise TypeError_(f"wanted {want!r}, found {tok!r}")
        self.i += 1
        return tok

    def parse(self) -> dict:
        s = self.union()
        if self.i != len(self.t):
            raise TypeError_(f"left over: {' '.join(self.t[self.i:])}")
        return s

    def union(self) -> dict:
        parts = [self.postfix()]
        while self.peek() == "|":
            self.take("|")
            parts.append(self.postfix())
        return union(parts)

    def postfix(self) -> dict:
        nul = False
        while self.peek() in ("?", "!"):
            nul = self.take() == "?" or nul
        s = self.atom()
        while True:
            if self.peek() == "[" and self.peek(1) == "]":
                self.take("[")
                self.take("]")
                s = {"type": "array", "items": s} if not is_code(s) or True else s
            elif self.peek() == "[" and self.peek(1)[:1] in "'\"":      # Name['key']: an indexed type
                self.take("[")
                key = self.take()[1:-1]
                self.take("]")
                s = index(s, key)
            elif self.peek() == "=" and self.peek(1) != ">":            # an optional parameter's mark (function(string=))
                self.take("=")
            else:
                break
        if self.peek() == "?" and self.peek(1) not in (":",):       # a trailing ? (TypeScript-ish optional): ignored
            pass
        return nullable(s) if nul else s

    def atom(self) -> dict:
        tok = self.peek()
        if tok == "(":
            self.take("(")
            if self.peek() == ")" or self._arrow_params():
                return self.arrow()
            s = self.union()
            self.take(")")
            return s
        if tok == "{":
            return self.record()
        if tok == "*":
            self.take()
            return {}
        if tok == "...":
            self.take()
            return {"type": "array", "items": self.postfix()}
        if tok[:1] in "'\"":
            self.take()
            return {"const": tok[1:-1]}
        if re.match(r"-?\d", tok):
            self.take()
            return {"const": float(tok) if "." in tok else int(tok)}
        if tok == "function":
            return self.function()
        if tok == "import":
            self.take("import")
            self.take("(")
            path = self.take()[1:-1]
            self.take(")")
            name = self.dotted(after_dot=True)
            return self.generic(name, path)
        if re.match(r"[A-Za-z_$]", tok):
            return self.generic(self.dotted(), "")
        raise TypeError_(f"unexpected {tok!r}")

    def _arrow_params(self) -> bool:
        """After '(': is this an arrow function's parameter list ``(a: T, b) => R``?"""
        depth, j = 1, self.i
        while j < len(self.t) and depth:
            depth += self.t[j] in "({<["
            depth -= self.t[j] in ")}>]"
            j += 1
        return j < len(self.t) and self.t[j] == "=>"

    def arrow(self) -> dict:
        depth = 1
        while depth:
            tok = self.take()
            depth += tok in "({<["
            depth -= tok in ")}>]"
        self.take("=>")
        self.postfix()
        return {"x-code": "function"}

    def dotted(self, after_dot: bool = False) -> str:
        if after_dot:
            self.take(".")
        name = self.take()
        while self.peek() == "." and re.match(r"[A-Za-z_$]", self.peek(1)):
            self.take(".")
            name += "." + self.take()
        return name

    def args(self) -> list[dict]:
        self.take("<")
        out = [self.union()]
        while self.peek() == ",":
            self.take(",")
            out.append(self.union())
        self.take(">")
        return out

    def generic(self, name: str, path: str) -> dict:
        a = self.args() if self.peek() == "<" else []
        base = name.split(".")[-1]
        if name in ("string", "String"):
            return {"type": "string"}
        if name in ("number", "Number"):
            return {"type": "number"}
        if name in ("integer",):
            return {"type": "integer"}
        if name in ("boolean", "Boolean"):
            return {"type": "boolean"}
        if name in ("true", "false"):
            return {"const": name == "true"}
        if name in ("null",):
            return {"type": "null"}
        if name in ("undefined", "void"):
            return {"x-code": "nothing"}
        if name in ("unknown", "any"):
            return {}
        if name in ("Array", "ReadonlyArray"):
            return {"type": "array", "items": a[0] if a else {}}
        if name in ("Object", "object", "Record"):
            if len(a) == 2:
                return {"type": "object", "additionalProperties": a[1]}
            return {"type": "object"}
        if name == "Promise":
            return {"x-code": "Promise"}
        if name in CODE_NAMES or base in CODE_NAMES:
            return {"x-code": base}
        return self.named(name, path)

    def record(self) -> dict:
        self.take("{")
        props, req = {}, []
        while self.peek() != "}":
            key = self.take()
            if key[:1] in "'\"":
                key = key[1:-1]
            opt = False
            if self.peek() == "?":
                self.take("?")
                opt = True
            if self.peek() == ":":
                self.take(":")
                props[key] = self.union()
            else:
                props[key] = {}
            if not opt:
                req.append(key)
            if self.peek() == ",":
                self.take(",")
        self.take("}")
        out = {"type": "object", "properties": props, "additionalProperties": False}
        # a record type in JSDoc names what is there; it does not say every key is required (the libraries write {a: T} for optional ones
        # too), so required is left to the typedefs, whose [brackets] say it
        return out

    def function(self) -> dict:
        self.take("function")
        if self.peek() != "(":                                          # a bare `function`
            return {"x-code": "function"}
        self.take("(")
        depth = 1
        while depth:
            tok = self.take()
            depth += tok in "({<["
            depth -= tok in ")}>]"
        if self.peek() == ":":
            self.take(":")
            self.postfix()
        return {"x-code": "function"}


def index(s: dict, key: str) -> dict:
    props = s.get("properties") or {}
    return props.get(key, {})


def parse(text: str, named: Callable[[str, str], dict]) -> dict:
    """The schema of one JSDoc type text; ``named(name, import_path)`` resolves a named type to a schema (a ``$ref`` usually)."""
    if not text or not text.strip():
        return {}
    return Parser(text, named).parse()


def strip_code(s: dict) -> tuple[dict, list[str]]:
    """The schema without its code branches (a union's function, a record's hook): what a Sutra may write. Returns (schema, what was dropped).
    A schema that is code all through comes back as ``{"x-code": ...}``."""
    dropped: list[str] = []

    def walk(n, path):
        if not isinstance(n, dict):
            return n
        if is_code(n):
            return n
        n = dict(n)
        for k in ("anyOf", "oneOf"):
            if k in n:
                kept = []
                for i, v in enumerate(n[k]):
                    if is_code(v):
                        dropped.append(f"{path}|{v['x-code']}")
                    else:
                        kept.append(walk(v, path))
                if not kept:
                    return {"x-code": "function"}
                n.pop(k)
                if len(kept) == 1:
                    rest = {kk: vv for kk, vv in n.items()}
                    n = {**kept[0], **{kk: vv for kk, vv in rest.items() if kk not in kept[0]}}
                else:
                    n[k] = kept
        if "properties" in n:
            had = bool(n["properties"])
            props = {}
            for k, v in n["properties"].items():
                w = walk(v, f"{path}.{k}")
                if is_code(w):
                    dropped.append(f"{path}.{k}")
                    continue
                props[k] = w
            n["properties"] = props
            if had and not props:                                       # every part of it was code (a hooks object)
                return {"x-code": "hooks"}
            if "required" in n:
                n["required"] = [r for r in n["required"] if r in props]
                if not n["required"]:
                    n.pop("required")
        if isinstance(n.get("items"), dict):
            w = walk(n["items"], f"{path}[]")
            if is_code(w):
                return w
            n["items"] = w
        if isinstance(n.get("additionalProperties"), dict):
            w = walk(n["additionalProperties"], f"{path}.*")
            if is_code(w):
                return w
            n["additionalProperties"] = w
        return n

    out = walk(s, "$")
    return out, dropped
