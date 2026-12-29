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
"""Drishti Elements distributed: the release tree, one folder and its zip, the one form the libraries are handed over in.

``dist/drishti-elements-<version>/`` holds ``elements/<library>/`` (``src/``, the bundle, the ``.d.ts``, the library's style sheet),
``css/`` (the token sheet and the components' sheets), ``themes/`` (one complete token sheet per theme), ``vendor/`` (the engines the
libraries load, each with its licence, and ``VENDOR.md``), ``gallery/`` (the live documentation: open ``gallery/drishti_gallery.html``),
``data/`` (the two shared tables), ``config/`` and the build tool (``tools/elements/build.py`` and ``manifest.py``, with ``elements/drishti_train.json``, to bundle a host's own libraries), ``brand/`` when the
project has one, ``LICENSE``, ``README.md``, ``CHANGELOG.md``, ``THIRD-PARTY-NOTICES.txt`` (generated from ``vendor/VENDOR.md``), ``drishti-elements.cdx.json`` (the software bill of materials, CycloneDX: tools/elements/sbom.py), ``custom-elements.json`` (the Custom Elements Manifest, read from the code) and ``drishti-elements.json`` (the version, the libraries, and a SHA-384
integrity hash of every file). The loader of drishti-core works in it unchanged: the folder above ``elements/`` is its static root.
Harness pages and tests are not in it. Offline, Python only: no npm, no network, nothing is uploaded anywhere. The build is reproducible:
the same sources make the same bytes (fixed timestamps, sorted entries)."""
from __future__ import annotations

import base64
import gzip
import hashlib
import io
import json
import re
import tarfile
import zipfile
from pathlib import Path

import build as builder
import custom_elements
import dts
import manifest as manifest_reader

ROOT = Path(__file__).resolve().parents[2]
ELEMENTS = ROOT / "elements"
MANIFEST = ELEMENTS / "drishti_elements.json"
TOKENS = "css/drishti_tokens.css"
HEADER_TEXT = (ROOT / "config" / "license-header.txt").read_text(encoding="utf-8").strip()
ZIP_TIME = (1980, 1, 1, 0, 0, 0)
SHIPPED = ("gallery", "data", "config", "brand", "tools/vendor")                   # folders of the repository copied into the tree as they are
SHIPPED_FILES = ("LICENSE", "README.md", "CHANGELOG.md", "SECURITY.md", "docs/POLICY.md", "vendor/VENDOR.md", "vendor/echarts/PATCHED.md", "elements/drishti_train.json",
                 "elements/drishti_kinds.json",                                     # the kind manifests (option_schemas.py): schema pointers relative to it
                 "tools/elements/build.py", "tools/elements/manifest.py", "tools/elements/minify.cjs",
                 "tools/elements/python_runtime.py")   # build.py imports manifest.py: both ship, or the vendored tool cannot run; python_runtime.py: drishti-python's runtime installer (a host runs it)


OPTION_SCHEMA = "drishti_options.schema.json"
OPTION_CASES = ("tests/elements/option_schema_cases.json", "option_schema_cases.json")   # the cases every reader of the schemas passes: repository path, tree path


class DistError(Exception):
    """A request the distribution refuses, in words (an unknown library)."""


def css_comment(text: str) -> str:
    return "/*\n" + "".join(f" * {ln}".rstrip() + "\n" for ln in text.splitlines()) + " */\n"


HEADER_CSS = css_comment(HEADER_TEXT)


def sri(data: bytes) -> str:
    return "sha384-" + base64.b64encode(hashlib.sha384(data).digest()).decode("ascii")


def short(lib: str) -> str:
    return lib[len("drishti-"):] if lib.startswith("drishti-") else lib


def bundle_name(lib: str) -> str:
    return "drishti_" + short(lib).replace("-", "_") + ".js"


# -- the libraries a request names ---------------------------------------------------------------------------------------------------
class Train:
    """The manifest (``drishti_elements.json``): every library, the one version, requirements and files."""

    def __init__(self, manifest_path: Path = MANIFEST):
        self.raw = manifest_reader.load(manifest_path.parent, manifest_path)
        self.version = self.raw["elements"]
        self.libs: dict[str, dict] = self.raw["libraries"]
        # the manifest-only keys (since, stability) live in each library's own file, not in the generated index
        self.written = manifest_reader.raw_libraries(manifest_path.parent) if manifest_reader.library_files(manifest_path.parent) else {}

    def name(self, given: str) -> str:
        n = given.strip()
        n = n if n.startswith("drishti-") else "drishti-" + n
        if n not in self.libs:
            raise DistError(f"there is no library {given} in this build (built: {', '.join(short(x) for x in self.libs)})")
        return n

    def resolve(self, names: list[str]) -> list[str]:
        """The libraries named (``all``: every one) and every one they require, deepest first, each once."""
        out: list[str] = []

        def visit(n: str, trail: list[str]) -> None:
            if n in trail:
                raise DistError("libraries require each other: " + " -> ".join(trail + [n]))
            held = self.libs[n].get("legacy") or []            # a pack holds its members: they are not fetched or packed again
            for r in self.libs[n].get("requires") or []:
                if r not in held and not any(r in (self.libs[o].get("legacy") or []) for o in out):    # a pack already in the chain holds it
                    visit(r, trail + [n])
            if n not in out:
                out.append(n)

        for g in names:
            if g.strip() == "all":
                for n in self.libs:
                    visit(n, [])
            elif g.strip():
                visit(self.name(g), [])
        if not out:
            raise DistError("no library named (for example --libs core,grid,chart)")
        return out

    def providers(self, point: str) -> list[str]:
        """The libraries that provide something at a registry point (``views.part``): the ones a ``needs`` of that point is answered by."""
        return [n for n, spec in self.libs.items() if point in (spec.get("provides") or {})]

    def with_uses(self, names: list[str]) -> list[str]:
        """The libraries named and, until nothing new appears, what they may load at run time: each ``uses`` (a library of another family) and every
        provider of a point they ``need`` (``pack --with-uses``: a page that wants every part its painter may ask for). ``all`` stays ``all``."""
        if any(g.strip() == "all" for g in names):
            return list(names)
        chosen = [self.name(g) for g in names if g.strip()]
        i = 0
        while i < len(chosen):
            for n in self.resolve([chosen[i]]):                 # what it requires brings its own uses and needs
                spec = self.libs[n]
                extra = [u for u in spec.get("uses") or []] + [p for pt in spec.get("needs") or [] for p in self.providers(pt)]
                for u in extra:
                    if u in self.libs and u not in chosen:
                        chosen.append(u)
            i += 1
        return chosen

    def carried(self, chain: list[str]) -> list[str]:
        """The libraries of a chain a page loads: those a pack of the chain holds are inside its file, so they are not packed or fetched twice."""
        held = {m for n in chain for m in self.libs[n].get("legacy") or []}
        holder = {m: n for n in chain for m in self.libs[n].get("legacy") or []}
        out: list[str] = []
        placing: set[str] = set()

        def place(n: str) -> None:
            """A library after everything it requires, a required member standing for the pack that holds it (its file is the member): a
            pack is placed where its first member is first needed, never after a library that reads the member when it runs."""
            if n in out or n in placing:
                return
            placing.add(n)
            for r in self.libs[n].get("requires") or []:
                h = holder.get(r, r)
                if h != n and h in chain:
                    place(h)
            placing.discard(n)
            out.append(n)

        for n in chain:
            if n not in held:
                place(n)
        return out


# -- the themes: drishti_tokens.css read into blocks ------------------------------------------------------------------------------------
def css_blocks(text: str) -> list[tuple[str, str]]:
    """The top-level blocks of a style sheet: (prelude, body), comments dropped; an @media block's body is its inside."""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    out, i, n = [], 0, len(text)
    while i < n:
        j = text.find("{", i)
        if j < 0:
            break
        depth, k = 0, j
        while k < n:
            if text[k] == "{":
                depth += 1
            elif text[k] == "}":
                depth -= 1
                if depth == 0:
                    break
            k += 1
        out.append((" ".join(text[i:j].split()), text[j + 1:k]))
        i = k + 1
    return out


THEME_SELECTOR = re.compile(r'^(?::root(?:\[data-theme="[\w-]+"\])?\s*,?\s*)+$')


def declarations(body: str) -> dict[str, str]:
    out = {}
    for d in body.split(";"):
        if ":" in d:
            k, v = (x.strip() for x in d.split(":", 1))
            if k:
                out[k] = " ".join(v.split())
    return out


def themes(tokens_css: str | None = None) -> dict[str, dict]:
    """Every theme of drishti_tokens.css (data-theme on <html>) with its full set of declarations (the default's, then its own), the
    default first; and the blocks every theme shares (the fixed colours, the scales, print) under the key ``""``."""
    css = tokens_css if tokens_css is not None else (ROOT / TOKENS).read_text(encoding="utf-8")
    named: dict[str, dict[str, str]] = {}
    default = None
    shared: list[str] = []
    for prelude, body in css_blocks(css):
        if THEME_SELECTOR.match(prelude) and "data-theme" in prelude:
            names = re.findall(r'data-theme="([\w-]+)"', prelude)
            if re.search(r"(^|,)\s*:root\s*(,|$)", prelude):
                default = default or names[0]
            for t in names:
                named.setdefault(t, {}).update(declarations(body))
        elif prelude.startswith("@media (prefers-color-scheme"):
            continue                                             # the no-theme fallback: a page that picks a theme does not need it
        else:
            shared.append(f"{prelude} {{{body.rstrip()}\n}}")
    if not named:
        raise DistError(f"{TOKENS} defines no theme")
    default = default or next(iter(named))
    base = named[default]
    out = {default: {"default": True, "decls": dict(base)}}
    for t, d in named.items():
        if t != default:
            out[t] = {"default": False, "decls": {**base, **d}}
    for t in out:
        out[t]["scheme"] = out[t]["decls"].get("color-scheme", "dark")
    out[""] = {"shared": shared}
    return out


def theme_names(table: dict | None = None) -> list[str]:
    return [t for t in (table or themes()) if t]


def theme_alias(name: str, table: dict | None = None) -> str:
    """``dark`` is the default theme (or the first dark one), ``light`` the first light one; any other name is a theme of the file."""
    table = table or themes()
    names = theme_names(table)
    if name in names:
        return name
    if name in ("dark", "light"):
        for t in names:
            if (table[t]["scheme"] == name) and (name == "light" or table[t]["default"]):
                return t
        for t in names:
            if table[t]["scheme"] == name:
                return t
    raise DistError(f"there is no theme {name} (themes: {', '.join(['dark', 'light'] + names)})")


def theme_css(name: str, table: dict | None = None) -> str:
    """One theme as a complete token sheet: every token on :root (so no data-theme is needed), then the shared scales and print."""
    table = table or themes()
    t = table[theme_alias(name, table)]
    lines = [HEADER_CSS, f"/* Drishti Elements theme {theme_alias(name, table)} ({t['scheme']}): every design token of drishti-core on :root.\n"
             "   An application overrides a token by setting it after this sheet (see the guide, Theming). Generated from drishti_tokens.css. */\n",
             f':root,\n:root[data-theme="{theme_alias(name, table)}"] {{\n']
    lines += [f"  {k}: {v};\n" for k, v in t["decls"].items()]
    lines.append("}\n\n")
    base = table[theme_names(table)[0]]["decls"]
    own = {k for k, v in t["decls"].items() if base.get(k) != v}
    lines += [b + "\n\n" for b in (theme_block(b, theme_alias(name, table), own) for b in table[""]["shared"]) if b]
    return "".join(lines).rstrip("\n") + "\n"


def theme_block(block: str, name: str, own: set[str] = frozenset()) -> str | None:
    """A shared block as one theme's sheet carries it: a block for named themes only (the contrast theme's focus ring) goes to those
    themes alone, its selector on :root as the theme's tokens are; every other block as it is. A token the theme changes (``own``) is left out of
    the shared :root blocks: on a page with no data-theme the later :root would win over the theme."""
    prelude, brace, body = block.partition("{")
    named = re.findall(r'data-theme="([\w-]+)"', prelude)
    if not named:
        if prelude.strip() != ":root":
            return block
        return prelude + brace + re.sub(r"(--d-[\w-]+)\s*:[^;{}]*;", lambda m: "" if m[1] in own else m[0], body)
    if name not in named:
        return None
    keep = [s.strip() for s in prelude.split(",") if f'data-theme="{name}"' in s or "data-theme" not in s]
    return ", ".join(keep).replace(f'[data-theme="{name}"]', "") + " " + brace + body


# -- the files of a library, laid out as the static root -------------------------------------------------------------------------------
def owner(rel: str) -> str | None:
    m = re.match(r"elements/(drishti-[\w-]+)/", rel)
    return m.group(1) if m else None


def folder_files(rel_dir: str) -> dict[str, bytes]:
    base = ROOT / rel_dir
    if not base.is_dir():
        raise DistError(f"{rel_dir} is missing")
    return {f.relative_to(ROOT).as_posix(): f.read_bytes() for f in sorted(base.rglob("*")) if f.is_file()}


RELATIVE_IMPORT = re.compile(r"""(?:\bimport\b[^'"`;]*?\bfrom\s*|\bimport\s*)['"](\.[^'"]+)['"]""")
IMPORT_SCRIPTS = re.compile(r"importScripts\(([^)]*)\)")


def worker_needs(path: Path, seen: set[Path] | None = None) -> set[Path]:
    """The files a worker file reads by relative address: its ES imports (followed) and the ``importScripts`` it names."""
    seen = seen if seen is not None else set()
    text = path.read_text(encoding="utf-8")
    found = [path.parent / m for m in RELATIVE_IMPORT.findall(text)]
    for group in IMPORT_SCRIPTS.findall(text):
        found += [path.parent / m for m in re.findall(r"['\"]([^'\"]+)['\"]", group)]
    for f in found:
        f = f.resolve()
        if f.is_file() and f not in seen:
            seen.add(f)
            if f.suffix == ".js":
                worker_needs(f, seen)
    return seen


MAPS_DIR = "vendor/echarts/maps"


def map_groups() -> list[str]:
    """The asset groups of the map shapes: ``world`` (the world's countries and points) and one per country (its ISO 3166-1 alpha-3 code: that
    country's first-level regions, ``regions/<CODE>.json``)."""
    return ["world"] + sorted(f.stem for f in (ROOT / MAPS_DIR / "regions").glob("*.json"))


def maps_wanted(spec) -> bool | frozenset:
    """What ``--maps`` asked for: True or ``all`` (every shape), False or nothing (none), or a comma list or list of groups
    (``world,USA,CAN``) as a set. A group that is not one of ``map_groups()`` is refused in words."""
    if spec in (None, False, "", "none"):
        return False
    if spec is True or spec == "all":
        return True
    names = [g.strip() for g in (spec.split(",") if isinstance(spec, str) else spec) if g.strip()]
    if "all" in names:
        return True
    known = map_groups()
    got = {"world" if g.lower() == "world" else g.upper() for g in names}
    unknown = sorted(got - set(known))
    if unknown:
        raise DistError(f"there is no map group {', '.join(unknown)} (groups: world and one per country by its three-letter code, for example USA, CAN, GBR; {len(known) - 1} countries)")
    return frozenset(got)


def map_file_wanted(rel: str, groups: bool | frozenset) -> bool:
    """Whether one file under the maps folder belongs to the groups asked for."""
    if groups is True:
        return True
    if not groups:
        return False
    sub = rel[len(MAPS_DIR) + 1:]
    return ("world" in groups and sub.startswith("world-")) or (sub.startswith("regions/") and Path(sub).stem in groups)


def runtime_files(train: Train, lib: str, maps: bool | frozenset = True) -> dict[str, bytes]:
    """What a library reads at run time beside its bundle, from the manifest ALONE (``workers``, ``parts``, ``fixtures``, ``assets``): the one
    list that ``dist`` and ``pack`` both ship, so a kind loaded from either finds its lazy part, its worker and its fixture. A worker's own
    imports ride with it; a part's style sheets are listed too (``pack`` folds them into its one sheet). ``maps`` False leaves the map shapes out."""
    spec = train.libs[lib]
    out: dict[str, bytes] = {}

    def add(f: Path) -> None:
        f = f.resolve()
        out[f.relative_to(ROOT).as_posix()] = f.read_bytes()

    workers = [ELEMENTS / lib / w for w in spec.get("workers") or []]            # a hand-written module worker: not generated, a page starts it by address
    for w in workers:
        if not w.is_file():
            raise DistError(f"{lib}: the worker {w.name} is missing")
    for part in (spec.get("parts") or {}).values():                              # its parts: files beside the bundle (a worker, an inspector)
        workers.append(ELEMENTS / lib / part["file"]) if part.get("worker") else add(ELEMENTS / lib / part["file"])
        for c in part.get("css") or []:
            add(ROOT / c)
        for a in part.get("alias") or []:                                        # a part that became a library: the loader fetches that library's bundle
            add(ELEMENTS / a / bundle_name(a))
    for w in workers:
        add(w)
        for f in worker_needs(w):
            add(f)
    for dest, src in (spec.get("fixtures") or {}).items():                       # a data file a host's check reads (served at dest)
        if not (ROOT / src).is_file():
            raise DistError(f"{lib}: the fixture {src} is missing")
        out[dest] = (ROOT / src).read_bytes()
    for a in spec.get("assets") or []:
        if a.rstrip("/") == MAPS_DIR and maps is not True:
            out.update({p: b for p, b in folder_files(MAPS_DIR).items() if map_file_wanted(p, maps)})     # only the groups asked for
            continue
        out.update(folder_files(a.rstrip("/")))                                  # a vendored folder carries its own LICENSE
    for member in spec.get("legacy") or []:                                      # an old name that is a pack carries what its members read at run time (a worker, a fixture)
        out.update(runtime_files(train, member, maps))
    return out



def minified(train: Train, lib: str) -> dict[str, bytes]:
    """A library's minified bundle and parts, each with its source map, at their places in the tree (``build.minify``)."""
    out: dict[str, bytes] = {}
    try:
        made = builder.minify_all(builder.minified_sources(lib, train.libs[lib], ELEMENTS / lib))
    except builder.BuildError as e:
        raise DistError(str(e)) from e
    for f, (code, source_map) in made.items():
        out[f"elements/{lib}/{builder.min_name(f.name)}"] = code
        out[f"elements/{lib}/{builder.min_name(f.name)}.map"] = source_map
    return out


def library_declarations(train: Train, lib: str) -> dict[str, bytes]:
    """A library's TypeScript declarations at their places in the tree: ``drishti-<name>.d.ts`` and one per part a page imports (the release
    tree, and a test that compiles against the declarations without building the tree)."""
    spec = train.libs[lib]
    out: dict[str, bytes] = {}
    srcs = lambda libs: [(ELEMENTS / n / "src").resolve() for n in libs]                                  # noqa: E731
    aliased = [a for ps in (spec.get("parts") or {}).values() for a in ps.get("alias") or []]            # libraries that were this one's parts
    d = dts.declarations(lib, (ELEMENTS / lib / spec["entry"]).resolve(), lambda other: f"../{other}/drishti-{short(other)}", spec.get("requires"), srcs(aliased))
    out[f"elements/{lib}/drishti-{short(lib)}.d.ts"] = (HEADER_CSS + f"/* {lib} {train.version}: TypeScript declarations, generated from the typed JSDoc "
                                                        "by tools/elements/dts.py. */\n" + d).encode("utf-8")
    for part, ps in sorted((spec.get("parts") or {}).items()):   # a part loaded when needed has declarations of its own
        if ps.get("worker"):
            continue                                              # a worker's file has nothing for a page to import
        if ps.get("alias"):                                       # a part that became a library: that library's names, with the typedefs the whole old library had
            held = list(spec.get("legacy") or []) + aliased
            d = dts.declarations(lib, (ELEMENTS / ps["alias"][0] / train.libs[ps["alias"][0]]["entry"]).resolve(), lambda other: f"../{other}/drishti-{short(other)}",
                                 spec.get("requires"), srcs(held), held)
        else:
            d = dts.declarations(lib, (ELEMENTS / lib / ps["entry"]).resolve(), lambda other: f"../{other}/drishti-{short(other)}", spec.get("requires"))
        out[f"elements/{lib}/drishti-{short(lib)}-{part}.d.ts"] = (HEADER_CSS + f"/* {lib} {train.version}, its part '{part}' ({ps['file']}): TypeScript "
                                                                   "declarations, generated from the typed JSDoc by tools/elements/dts.py. */\n" + d).encode("utf-8")
    return out


def library_tree(train: Train, lib: str) -> dict[str, bytes]:
    """One library's files: its ES modules, bundle, style sheets (its own), vendored engine and assets with their licences and its
    declarations; drishti-core also the token sheet and every theme."""
    spec = train.libs[lib]
    out: dict[str, bytes] = {}
    out.update(folder_files(f"elements/{lib}/src"))
    out[f"elements/{lib}/{bundle_name(lib)}"] = (ELEMENTS / lib / bundle_name(lib)).read_bytes()
    out.update(minified(train, lib))
    out.update(runtime_files(train, lib))                               # workers, parts, fixtures, assets: the ONE list, shared with pack
    for c in spec.get("css") or []:
        if owner(c) in (None, lib):
            out[c] = (ROOT / c).read_bytes()
    for s in spec.get("scripts") or []:
        out[s] = (ROOT / s).read_bytes()
        for lic in ("LICENSE", "NOTICE"):
            p = ROOT / Path(s).parent / lic
            if p.is_file():
                out[(Path(s).parent / lic).as_posix()] = p.read_bytes()
    if lib == "drishti-kernel":
        table = themes()
        for t in theme_names(table):
            out[f"themes/drishti-theme-{t}.css"] = theme_css(t, table).encode("utf-8")
        out["themes/drishti-themes.json"] = (ELEMENTS / "drishti-kernel" / "drishti_themes.json").read_bytes()      # the one list of themes (generated by build.py)
        out["themes/drishti-theme-boot.js"] = (ELEMENTS / "drishti-kernel" / "drishti_theme-boot.js").read_bytes()  # the no-flash start of a page (generated by build.py)
    out.update(library_declarations(train, lib))
    schema = ELEMENTS / lib / OPTION_SCHEMA
    if schema.is_file():                                                # the option schemas of its elements (tools/elements/option_schemas)
        out[f"elements/{lib}/{OPTION_SCHEMA}"] = schema.read_bytes()
    return out


def integrity(files: dict[str, bytes]) -> dict[str, dict]:
    return {p: {"bytes": len(b), "integrity": sri(b)} for p, b in sorted(files.items())}


PACKAGE_NAME = "@drishti/elements"
PACKAGE_LEFT_OUT = ("gallery/", "brand/", "tools/", "config/")          # for people and for builds of a host's own libraries: the zip has them


def package_json(train: Train) -> bytes:
    """The ``package.json`` of the npm-shaped tarball: an ``exports`` entry per library (its ES modules with their declarations, ``/bundle`` the
    readable classic script, ``/min`` the minified one), a library's typed ``subpaths`` (``/kits/react``, ``/kits/angular``, ``/kits/svelte``), and the folders of the tree by their own
    names. A library's ``peers`` (the frameworks a kit binds) are optional peer dependencies: never installed with the package, never bundled.
    ``private``: it is never published."""
    exports: dict = {}
    for n, spec in sorted(train.libs.items()):
        types = f"./elements/{n}/drishti-{short(n)}.d.ts"
        bundle = bundle_name(n)
        exports[f"./{short(n)}"] = {"types": types, "default": f"./elements/{n}/{spec['entry']}"}
        exports[f"./{short(n)}/bundle"] = {"types": types, "default": f"./elements/{n}/{bundle}"}
        exports[f"./{short(n)}/min"] = {"types": types, "default": f"./elements/{n}/{builder.min_name(bundle)}"}
    peers: dict = {}
    for n, written in sorted(train.written.items()):          # a library's typed entries beside its main one (drishti-kits: /kits/react, /kits/vue)
        for sub, given in sorted((written.get("subpaths") or {}).items()):   # a module path, or {module, conditions} (svelte: a bundler's Svelte condition)
            module = given if isinstance(given, str) else given["module"]
            entry = {"types": f"./elements/{n}/{module}.d.ts"}
            entry.update({c: f"./elements/{n}/{module}.js" for c in ([] if isinstance(given, str) else given.get("conditions") or [])})
            exports[f"./{short(n)}/{sub}"] = dict(entry, default=f"./elements/{n}/{module}.js")
        peers.update(written.get("peers") or {})              # a framework a kit binds: the application's own copy, never installed with the package
    for folder in ("elements", "css", "themes", "vendor", "data"):
        exports[f"./{folder}/*"] = f"./{folder}/*"
    exports["./package.json"] = "./package.json"
    body = {"name": PACKAGE_NAME, "version": train.version, "description": "Drishti Elements: reusable JavaScript libraries", "private": True,
            "license": "SEE LICENSE IN LICENSE", "exports": exports}
    if peers:
        body["peerDependencies"] = dict(sorted(peers.items()))
        body["peerDependenciesMeta"] = {k: {"optional": True} for k in sorted(peers)}
    return (json.dumps(body, indent=2) + "\n").encode("utf-8")


def package_name(version: str) -> str:
    return f"drishti-elements-{version}.tgz"


def package_tarball(train: Train, files: dict[str, bytes]) -> bytes:
    """The tree as a package a front-end project installs from a file path (``npm install ./drishti-elements-<version>.tgz``): every path under
    ``package/``, a ``package.json`` at its root and one in each ``src/`` folder saying those are ES modules (the bundles are classic scripts).
    Reproducible: fixed times and owners, sorted entries."""
    body = {p: b for p, b in files.items() if not p.startswith(PACKAGE_LEFT_OUT)}
    body["package.json"] = package_json(train)
    for n in train.libs:
        if any(p.startswith(f"elements/{n}/src/") for p in body):
            body[f"elements/{n}/src/package.json"] = b'{"type": "module"}\n'
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.PAX_FORMAT) as tar:
        for p in sorted(body):
            info = tarfile.TarInfo(f"package/{p}")
            info.size, info.mode, info.mtime = len(body[p]), 0o644, 0
            tar.addfile(info, io.BytesIO(body[p]))
    return gzip.compress(raw.getvalue(), 9, mtime=0)


def full_tree(train: Train, since: dict | None = None) -> dict[str, bytes]:
    """Every library, the themes, the gallery, the data tables, the project's own files, and ``drishti-elements.json``."""
    libs = train.resolve(["all"])
    files: dict[str, bytes] = {}
    for lib in libs:
        files.update(library_tree(train, lib))
    files["elements/drishti_elements.json"] = (json.dumps(train.raw, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    for d in SHIPPED:
        if (ROOT / d).is_dir():
            files.update(folder_files(d))
    for f in SHIPPED_FILES:
        if not (ROOT / f).is_file():
            raise DistError(f"{f} is listed in SHIPPED_FILES and is not on disk")
        files[f] = (ROOT / f).read_bytes()
    files[OPTION_CASES[1]] = (ROOT / OPTION_CASES[0]).read_bytes()
    files[IMPORTMAP] = import_map(train)
    files[NOTICES] = third_party_notices(ROOT / "vendor", (ROOT / "vendor" / "VENDOR.md").read_text(encoding="utf-8"), train.version,
                                         ROOT / "tools" / "vendor")           # the release tree ships the minifier with the build tool
    files[custom_elements.MANIFEST_NAME] = custom_elements.manifest_bytes(train.version)   # the web components, read from the code (Node)
    import sbom                                                                           # here: sbom reads dist's table reader
    files[sbom.SBOM_NAME] = sbom.document(train, files)                                   # the bill of materials: every bundle and vendored library
    check_tools_standalone(files)
    files[package_name(train.version)] = package_tarball(train, files)
    files["drishti-elements.json"] = dist_manifest(train, libs, files, since)
    return files


NOTICES = "THIRD-PARTY-NOTICES.txt"
VENDOR_ROW = re.compile(r"^\|(?!\s*Library\s*\|)(?!\s*-)(.+)$", re.M)
LICENCE_FILE = re.compile(r"^(LICEN[CS]E[^/]*|NOTICE[^/]*|PATCHED\.md)$", re.I)


def plain(cell: str) -> str:
    """A table cell of VENDOR.md as plain words (no bold, no code marks, no links)."""
    cell = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", cell)
    return re.sub(r"\s+", " ", cell.replace("**", "").replace("`", "")).strip()


#: vendored for the tests alone: never part of a release, so no notice is owed by one
TEST_ONLY_VENDOR = frozenset({"axe-core"})


def vendor_rows(vendor_md: str) -> list[dict]:
    """The rows of VENDOR.md's table: library, version, licence and the vendored folder its Where column names (None: not under vendor/)."""
    rows = []
    for m in VENDOR_ROW.finditer(vendor_md):
        cells = [c.strip() for c in m.group(1).rstrip().rstrip("|").split(" | ")]
        if len(cells) < 4:
            continue
        where = re.search(r"`([A-Za-z0-9_.-]+)/", cells[3])
        rows.append({"library": plain(cells[0]), "version": plain(cells[1]), "licence": plain(cells[2]), "folder": where.group(1) if where else None})
    return rows


def third_party_notices(vendor: Path, vendor_md: str, version: str, tools_vendor: Path | None = None) -> bytes:
    """``THIRD-PARTY-NOTICES.txt`` of the release tree, from ``vendor/VENDOR.md``: for each vendored library its name, version and licence, then
    the licence and notice texts beside it and what was changed (its ``PATCHED.md``). A folder under ``vendor/`` that no row of VENDOR.md names
    refuses the distribution, so nothing is shipped without its notice. ``tools_vendor``: the vendored build tools the release tree also ships."""
    rows = vendor_rows(vendor_md)
    for r in rows:
        if r["folder"] and not (vendor / r["folder"]).is_dir():
            r["folder"] = None                                                   # a row for data kept elsewhere in the tree (the world regions)
    rows = [r for r in rows if r["folder"] not in TEST_ONLY_VENDOR]
    named = {r["folder"] for r in rows if r["folder"]}
    folders = sorted(d.name for d in vendor.iterdir() if d.is_dir() and d.name not in TEST_ONLY_VENDOR)
    missing = [f for f in folders if f not in named]
    if missing:
        raise DistError("vendor/VENDOR.md has no row for the vendored folder(s) " + ", ".join(missing) + ": add one (library, version, licence, where) before a release")
    out = [f"Drishti Elements {version}: third-party notices", "",
           "Drishti Elements ships the third-party software below, each under its own licence. This file is generated from vendor/VENDOR.md",
           "by tools/elements/dist.py; the licence files also sit beside each library under vendor/.", ""]
    for r in rows:
        out += ["=" * 100, r["library"], f"Version: {r['version']}", f"Licence: {r['licence']}"]
        if r["folder"]:
            out.append(f"Folder: vendor/{r['folder']}/")
        out.append("")
    done: set[str] = set()
    for f in folders:
        for lic in sorted(p for p in (vendor / f).rglob("*") if p.is_file() and LICENCE_FILE.match(p.name)):
            rel = lic.relative_to(vendor).as_posix()
            if rel in done:
                continue
            done.add(rel)
            title = "Changes made to it (" if lic.name.upper() == "PATCHED.MD" else "Text of "
            out += ["=" * 100, f"{title}vendor/{rel}" + (")" if title.startswith("Changes") else ""), "", lic.read_text(encoding="utf-8", errors="replace").rstrip(), ""]
    for lic in sorted(p for p in tools_vendor.rglob("*") if p.is_file() and LICENCE_FILE.match(p.name)) if tools_vendor else []:
        out += ["=" * 100, f"Text of tools/vendor/{lic.relative_to(tools_vendor).as_posix()}", "", lic.read_text(encoding="utf-8").rstrip(), ""]
    return ("\n".join(out) + "\n").encode("utf-8")


IMPORTMAP = "drishti-elements.importmap.json"
TOOL_IMPORT = re.compile(r"^\s*(?:import|from)\s+([A-Za-z_][\w ,]*)", re.M)


def check_tools_standalone(files: dict[str, bytes]) -> None:
    """Fails the release when a shipped tool (``tools/**.py``) imports a sibling module of ``tools/elements`` that is not in the tree: the
    vendored tool would die with ``ModuleNotFoundError`` in a consumer."""
    siblings = {f.stem for f in (ROOT / "tools" / "elements").glob("*.py")}
    for path, data in sorted(files.items()):
        if not (path.startswith("tools/") and path.endswith(".py")):
            continue
        here = Path(path).parent.as_posix()
        for mod in sorted({m.strip().split(" ")[0] for chunk in TOOL_IMPORT.findall(data.decode("utf-8")) for m in chunk.split(",") if m.strip()}):
            if here == "tools/elements" and mod in siblings and f"tools/elements/{mod}.py" not in files:
                raise DistError(f"{path} imports {mod}, which the release tree does not ship (add tools/elements/{mod}.py to SHIPPED_FILES)")


def import_map(train: Train) -> bytes:
    """The import map of the release (standard form): ``@drishti/elements/<name>`` -> the library's entry module, addresses relative to the file
    (so it sits at the root of the tree). A convenience for a host that writes its own ES modules; the loader does not read it (it reads its
    own table, and a browser takes an import map only inline)."""
    imports = {f"@drishti/elements/{short(n)}": f"./elements/{n}/{spec['entry']}" for n, spec in sorted(train.libs.items())}
    return (json.dumps({"imports": imports}, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def import_map_hash(data: bytes) -> str:
    """The SHA-256 of the import map as a host's ``script-src`` names it (``'sha256-...'``), for a page that carries the map inline."""
    return "'sha256-" + base64.b64encode(hashlib.sha256(data).digest()).decode("ascii") + "'"


def library_digest(files: dict[str, bytes], lib: str) -> dict:
    """A library's own files in the tree (``elements/<library>/``): how many, how many bytes, and one SHA-384 over their paths and hashes in sorted order,
    so a host that cached the library by this digest fetches it again only when one of its files moved."""
    own = {p: b for p, b in sorted(files.items()) if p.startswith(f"elements/{lib}/")}
    body = "".join(f"{p} {sri(b)}\n" for p, b in own.items()).encode("utf-8")
    return {"files": len(own), "bytes": sum(len(b) for b in own.values()), "digest": sri(body)}


def previous_index(source: Path) -> dict:
    """The index of an earlier release: its ``drishti-elements.json``, the release folder holding it, or the release zip."""
    source = Path(source)
    if source.is_dir():
        source = source / "drishti-elements.json"
    if not source.is_file():
        raise DistError(f"no earlier release at {source} (a drishti-elements.json, a release folder or its zip)")
    if source.suffix == ".zip":
        with zipfile.ZipFile(source) as z:
            names = [n for n in z.namelist() if n.endswith("/drishti-elements.json") and n.count("/") == 1]
            if not names:
                raise DistError(f"{source} holds no drishti-elements.json")
            return json.loads(z.read(names[0]).decode("utf-8"))
    return json.loads(source.read_text(encoding="utf-8"))


def changed_since(previous: dict, files: dict[str, bytes], libs: list[str]) -> dict:
    """What moved since an earlier release, from the file hashes alone (both indexes list every file with its SHA-384): a library is ``added`` when
    that release had no folder of its name, ``changed`` when any file under ``elements/<library>/`` was added, removed or differs, else ``unchanged``;
    a library the earlier release had and this one does not is ``removed``."""
    old: dict[str, dict] = {}
    for p, rec in (previous.get("files") or {}).items():
        m = re.match(r"elements/(drishti-[\w-]+)/", p)
        if m:
            old.setdefault(m.group(1), {})[p] = rec.get("integrity")
    out = {"release": previous.get("version", ""), "added": [], "changed": [], "unchanged": [], "removed": []}
    for n in libs:
        mine = {p: sri(b) for p, b in files.items() if p.startswith(f"elements/{n}/")}
        out["added" if n not in old else ("unchanged" if old[n] == mine else "changed")].append(n)
    out["removed"] = sorted(set(old) - set(libs))
    return out


def dist_manifest(train: Train, libs: list[str], files: dict[str, bytes], since: dict | None = None) -> bytes:
    """``drishti-elements.json``: the version, every library (what it needs, its layer, the release that first shipped it, its stability, its files' count,
    bytes and digest, its bundle's hash), the themes, every file's hash and, given an earlier release's index, what changed since."""
    layer = manifest_reader.layers(train.libs)
    entries = {}
    for n in libs:
        spec, written = train.libs[n], train.written.get(n) or {}
        e = {"title": spec.get("title", ""), "summary": spec.get("summary", ""), "layer": layer[n],
             "stability": written.get("stability", "stable")}                      # a host's library may say none
        if written.get("since"):
            e["since"] = written["since"]
        bundle = files[f"elements/{n}/{bundle_name(n)}"]
        e.update({"requires": spec.get("requires") or [], "uses": spec.get("uses") or [], "needs": spec.get("needs") or [], "provides": spec.get("provides") or {},
                  "bundle": f"elements/{n}/{bundle_name(n)}", "bundleBytes": len(bundle), "bundleIntegrity": sri(bundle),
                  "entry": f"elements/{n}/{spec['entry']}", "types": f"elements/{n}/drishti-{short(n)}.d.ts", "css": spec.get("css") or [],
                  **library_digest(files, n)})
        if spec.get("legacy"):
            e["legacy"] = spec["legacy"]
        entries[n] = e
    body = {"name": "drishti-elements", "version": train.version, "minifier": f"terser {builder.terser_version()}", "reproducible": not builder.override(),
            "package": package_name(train.version), "libraries": entries,
            "themes": [p[len("themes/drishti-theme-"):-4] for p in sorted(files) if p.startswith("themes/drishti-theme-") and p.endswith(".css")]}
    if since is not None:
        body["changedSince"] = changed_since(since, files, libs)
    body["files"] = integrity({p: b for p, b in files.items() if p != "drishti-elements.json"})
    return (json.dumps(body, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


# -- the forms -----------------------------------------------------------------------------------------------------------------------
def write_zip(files: dict[str, bytes], path: Path, top: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(files):
            info = zipfile.ZipInfo(f"{top}/{p}", date_time=ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, files[p])
    return path


def write_tree(files: dict[str, bytes], out: Path) -> Path:
    for p, b in files.items():
        f = out / p
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(b)
    return out


def build_all(out: Path, since: Path | None = None) -> list[tuple[Path, int]]:
    """The release: the tree ``drishti-elements-<version>/`` and its zip, into ``out``. ``since``: an earlier release (its index, folder or zip): the
    new index then says which libraries were added, changed or removed."""
    train = Train()
    files = full_tree(train, previous_index(since) if since else None)
    name = f"drishti-elements-{train.version}"
    write_tree(files, out / name)
    z = write_zip(files, out / f"{name}.zip", name)
    return [(out / name, sum(len(b) for b in files.values())), (z, z.stat().st_size)]
