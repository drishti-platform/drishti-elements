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
"""The component pages (``docs/components/<tag>.md``, one per custom element), the feature pages (``docs/features/<library>.md``, one per
library that has no element of its own or has examples no element shows) and the token reference (``docs/TOKENS.md``), all generated.

Called by ``tools/docs/elements_api.py`` (one write command, one ``--check``); nothing here writes a file. Each fact comes from one place:
the tables from the custom elements' reading of the code (``tools/elements/custom_elements.py``: attributes, properties, events and methods
with their types, defaults and words) and the libraries' JSDoc; the examples from the gallery's demo files (``tools/docs/gallery_demos.mjs``);
the prose from one note per page (``tools/docs/notes/components/<tag>.md``, ``tools/docs/notes/features/<library>.md``); the tokens from
``css/drishti_tokens.css`` and the sheets that read them.

A page names an example with a fenced block whose info string is ``example <id>``; the block holds the example's plain code, so the page reads
well in the repository's own Markdown view, and the docs site (``tools/docs/render_site.py``) draws the block as the live example with its
code in five forms."""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NOTES = ROOT / "tools" / "docs" / "notes"
TOKENS_CSS = ROOT / "css" / "drishti_tokens.css"
GALLERY = "../../gallery/drishti_gallery.html"
#: the code forms of an example, in tab order: (key, label, Markdown fence language)
FRAMEWORKS = (("plain", "JavaScript", "js"), ("react", "React", "jsx"), ("vue", "Vue", "vue"), ("angular", "Angular", "ts"), ("svelte", "Svelte", "svelte"))
REQUIRED_NOTE = ("When to use", "Accessibility")
TAG = re.compile(r"\b((?:drishti|elements)-[a-z0-9]+(?:-[a-z0-9]+)*)\b")


# -- the examples -----------------------------------------------------------------------------------------------------------------------
def demos(root: Path = ROOT) -> list[dict]:
    """The gallery's demos and their examples, as ``gallery_demos.mjs`` prints them (no page is drawn)."""
    out = subprocess.run(["node", str(root / "tools" / "docs" / "gallery_demos.mjs"), str(root)], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def _guess(code: str, tags: set[str], classes: dict[str, str]) -> str:
    """The custom element an example's code names first, by its tag or by the class it draws (``new Select(``); a descriptor names its
    component, older entries only show it in their code."""
    best = (len(code or "") + 1, "")
    for m in TAG.finditer(code or ""):
        if m.group(1) in tags:
            best = min(best, (m.start(), m.group(1)))
            break
    for cls, tag in classes.items():
        m = re.search(r"\bnew\s+" + cls + r"\s*\(", code or "")
        if m:
            best = min(best, (m.start(), tag))
    return best[1]


def examples(demo_list: list[dict], tags: set[str], classes: dict[str, str] | None = None) -> list[dict]:
    """Every example as one flat record: ``id``, ``demo``, ``index``, ``library``, ``component`` (a tag, ``<library>#<Class>`` or ""),
    ``title``, ``words``, ``code`` {plain, react, vue, angular, svelte}, ``coverage`` {attributes, options, events, methods} and ``height``."""
    out = []
    for d in demo_list:
        for i, ex in enumerate(d.get("examples") or []):
            code = ex.get("code") if isinstance(ex.get("code"), dict) else {}
            plain = code.get("plain") or ex.get("js") or ""
            comp = ex.get("component") or d.get("component") or _guess(plain, tags, classes or {})
            lib = comp.split("#")[0] if "#" in comp else (ex.get("library") or d["library"])
            eid = ex.get("id") or f"{d['id']}-{i}"
            out.append({"id": eid, "demo": d["id"], "index": i, "library": lib, "component": comp,
                        "title": ex.get("title") or d["title"], "words": ex.get("words") or (d.get("summary", "") if i == 0 else ""),
                        "code": {k: (plain if k == "plain" else code.get(k, "") or "") for k, _, _ in FRAMEWORKS},
                        "sutra": code.get("sutra") or "", "error": ex.get("error") or "", "data": ex.get("data") or [],
                        "coverage": ex.get("coverage") or {}, "height": int(ex.get("height") or d.get("height") or 360),
                        "frame": ex.get("frame") or f"gallery/drishti_example-frame.html#{eid}",
                        "playground": ex.get("playground") or f"gallery/drishti_gallery.html#mode=docs&c={d['id']}&tab=page&ex={i}",
                        "gallery": ex.get("gallery") or f"gallery/drishti_gallery.html#mode=docs&c={d['id']}&tab=examples&ex={i}"})
    return out


def from_docs(path: str) -> str:
    """A repository path as a link from a page one folder under docs/ (docs/components/x.md)."""
    return "../../" + path


def example_block(ex: dict, level: str = "", root: Path = ROOT) -> list[str]:
    """An example in a page: the directive with the plain code, then the links (the site draws the frame and the tabs in its place)."""
    out = []
    if level:
        out += [f"{level} {md(ex['title'])}", ""]
        if ex["words"]:
            out += [md(ex["words"]), ""]
    fence = "````" if "```" in ex["code"]["plain"] else "```"
    out += [f"{fence}example {ex['id']}", ex["code"]["plain"].rstrip(), fence, "",
            f"[Open in the gallery]({from_docs(ex['gallery'])}) · [Open in the playground]({from_docs(ex['playground'])})"
            + (f" · [Open on its own]({from_docs(ex['frame'])})" if (root / ex["frame"].partition("#")[0]).is_file() else ""), ""]
    return out


# -- the notes ---------------------------------------------------------------------------------------------------------------------------
def note(kind: str, name: str, root: Path = ROOT) -> dict | None:
    """A page's note (``notes/components/<tag>.md`` or ``notes/features/<library>.md``): ``lead`` (the words before the first ``##``) and
    ``sections`` [(title, text)] in the note's order; None when the page has no note."""
    path = root / "tools" / "docs" / "notes" / kind / f"{name}.md"
    if not path.is_file():
        return None
    text = re.sub(r"\A\s*<!--.*?-->\s*", "", path.read_text(encoding="utf-8"), count=1, flags=re.S).strip()
    parts = re.split(r"^## +(.+?)\s*$", text, flags=re.M)
    return {"lead": parts[0].strip(), "sections": [(parts[i].strip(), parts[i + 1].strip()) for i in range(1, len(parts), 2)]}


def section(n: dict | None, title: str) -> str:
    for t, body in (n or {}).get("sections", []):
        if t.lower() == title.lower():
            return body
    return ""


# -- helpers -----------------------------------------------------------------------------------------------------------------------------
def md(text: str) -> str:
    """Words for a table cell or a line: one line, pipes and angle brackets escaped."""
    return " ".join(str(text).split()).replace("|", "\\|").replace("<", "&lt;").replace(">", "&gt;")


def code(text: str) -> str:
    """A value in a table cell as inline code (pipes escaped)."""
    t = " ".join(str(text).split()).replace("|", "\\|").replace("`", "'")
    return f"`{t}`" if t else ""


def slugify(title: str) -> str:
    """The anchor the docs site gives a heading (tools/docs/render_site.py: the same rule)."""
    return re.sub(r"[^a-z0-9 _-]", "", re.sub(r"[`*]", "", title.lower())).strip().replace(" ", "-")


def md_escape(s: str) -> str:
    return s.replace("|", "\\|").replace("<", "&lt;").replace(">", "&gt;")


def md_code(s: str) -> str:
    """Text inside inline code: pipes escaped (a table cell), nothing else; an entity in a code span shows as typed, and lands in its anchor."""
    return s.replace("|", "\\|")


def typed_heading(name: str, type_: str | None) -> str:
    """The words of the reference's heading of a type or a constant: the name and, when it has one, its type (so the anchor carries it too)."""
    return f"`{name}`" + (f" : `{md_code(type_)}`" if type_ else "")


def symbol_anchor(s: dict) -> str:
    """The anchor of a symbol's heading in its library's reference (the headings elements_api.py writes)."""
    if s["kind"] == "class":
        return slugify(f"class `{s['name']}`")
    if s["kind"] == "function":
        return slugify(f"`{s['name']}({', '.join(s.get('args', []))})`")
    return slugify(typed_heading(s["name"], s["doc"]["type"]))


def header(hdr: str, what: str) -> list[str]:
    return ["<!--", *[f"  {ln}".rstrip() for ln in hdr.splitlines()], "-->",
            f"<!-- Generated by python3 tools/docs/elements_api.py ({what}; tools/docs/elements_pages.py). Do not edit: change the code's JSDoc or the note. -->", ""]


def tokens_read(lib: str, root: Path = ROOT) -> list[str]:
    """The theme tokens (``--d-*``) a library's sheets and code read."""
    found: set[str] = set()
    for f in list((root / "elements" / lib).glob("*.css")) + list((root / "elements" / lib / "src").glob("*.js")):
        found |= set(re.findall(r"var\(\s*(--d-[a-z0-9-]+)", f.read_text(encoding="utf-8")))
    return sorted(found)


# -- a component page --------------------------------------------------------------------------------------------------------------------
def chips(lib: str, spec: dict, written: dict, size: int, e: dict | None) -> str:
    out = [f"library [`{lib}`](../api/{lib}.md)", f"stability [{written.get('stability', 'stable')}](../POLICY.md#stability-tiers)"]
    if written.get("since"):
        out.append(f"since {written['since']}")
    if size:
        out.append(f"bundle {size:,} bytes")
    if e is not None:
        out.append("form-associated" if e["formAssociated"] else "not form-associated")
        out.append("open shadow root" if e["shadow"] else "light DOM")
    return " · ".join(out)


def api_tables(e: dict, type_anchor) -> list[str]:
    out = ["## API", ""]
    attrs = e.get("attributes", [])
    out += ["### Attributes", ""]
    if attrs:
        out += ["| Attribute | Type | Default | Read | Description |", "|---|---|---|---|---|"]
        for a in (x for x in attrs if not x["ignored"]):
            when = "watched (a change draws again)" if a["when"] == "watched" else "once, when it joins the page"
            words = md(a["words"])
            if a["option"] and a["option"] != a["name"]:
                words = (words + " " if words else "") + f"Sets the option `{a['option']}`."
            out.append(f"| `{a['name']}` | {code(a['type'])} | {code(a['default'])} | {when} | {words} |")
        ignored = [x["name"] for x in attrs if x["ignored"]]
        if ignored:
            out += ["", "Every input element also reads " + ", ".join(f"`{x}`" for x in ignored) + " when it joins the page; this element has no "
                    "option of those names and ignores them."]
    else:
        out.append("None: everything is set through properties.")
    out += ["", "### Properties", ""]
    if e.get("fields"):
        out += ["| Property | Type | Access | Description |", "|---|---|---|---|"]
        out += [f"| `{p}` | {code(f['type'])} | {f['access']} | {md(f['words'])} |" for p, f in e["fields"].items()]
    else:
        out.append("None.")
    opts = e.get("options") or {}
    if opts.get("rows"):
        out += ["", "### Options", "",
                f"The `options` property takes [`{opts['typedef']}`](../api/{opts['library']}.md#{type_anchor(opts['library'], opts['typedef'])}) of `{opts['library']}`; "
                "setting it draws the element again.", "", "| Option | Type | Default | Description |", "|---|---|---|---|"]
        out += [f"| `{r['name']}` | {code(r['type'])} | {code(r['default'])} | {md(r['words'])} |" for r in opts["rows"]]
    out += ["", "### Events", ""]
    if e.get("event_docs"):
        out += ["Each bubbles and carries its data in `detail`.", "", "| Event | `detail` | When it fires |", "|---|---|---|"]
        out += [f"| `{n}` | {code(d['detail'])} | {md(d['words'])} |" for n, d in e["event_docs"].items()]
    else:
        out.append("None.")
    out += ["", "### Methods", ""]
    if e.get("method_docs"):
        out += ["| Method | Description |", "|---|---|"]
        out += [f"| `{m}()` | {md(w)} |" for m, w in e["method_docs"].items()]
    else:
        out.append("None.")
    out += ["", "### Slots and parts", ""]
    if e["slots"] or e["parts"]:
        out += [f"Slots: {', '.join(code(s) for s in e['slots']) or 'none'}. Parts: {', '.join(code(p) for p in e['parts']) or 'none'}."]
    else:
        out.append("None: the element draws its content from its properties and is styled by the theme tokens below and its library's documented classes.")
    out.append("")
    return out


def tokens_table(toks: list[str], known: dict[str, dict]) -> list[str]:
    out = ["### Tokens it reads", ""]
    if not toks:
        return out + ["Its library's sheets read no theme token directly.", ""]
    out += ["The theme tokens its library's sheets read (every theme sets them; [TOKENS.md](../TOKENS.md) has each theme's value).", "",
            "| Theme token | Default theme | Meaning |", "|---|---|---|"]
    out += [f"| `{t}` | {code(known.get(t, {}).get('value', ''))} | {md(known.get(t, {}).get('words', ''))} |" for t in toks]
    return out + [""]


def framework_table(e: dict) -> list[str]:
    name = "".join(p.capitalize() for p in e["tag"].split("-"))
    return ["## In a framework", "",
            "The kits ([KITS.md](../KITS.md)) give the element as a component of each framework, typed from the same reading of the code.", "",
            "| Framework | Component | From |", "|---|---|---|",
            f"| React | `{name}` | `reactKit(React)` of `@drishti/elements/kits/react` |",
            f"| Vue 3 | `{name}` | `vueKit(Vue)` of `@drishti/elements/kits/vue` |",
            f"| Angular | `{name}` (a standalone directive on `<{e['tag']}>`) | `@drishti/elements/kits/angular` |",
            f"| Svelte 5 | `{name}` | `@drishti/elements/kits/svelte` |", ""]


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
        return "code"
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


def component_page(e: dict, ctx: dict) -> str:
    lib = e["library"]
    n = note("components", e["tag"], ctx["root"])
    mine = sorted((x for x in ctx["examples"] if x["component"] == e["tag"]), key=lambda x: not x["code"]["react"])   # one in five forms leads
    lead = (n or {}).get("lead") or e.get("lead") or ctx["libs"].get(lib, {}).get("summary", "")
    out = header(ctx["hdr"], f"the page of <{e['tag']}>") + [f"# `<{e['tag']}>`", "", md(lead) if "\n" not in lead else lead, "",
                                                             chips(lib, ctx["libs"].get(lib, {}), ctx["written"].get(lib, {}), ctx["size"](lib), e), ""]
    if mine:
        out += example_block(mine[0], root=ctx["root"])
    else:
        out += ["No example shows this element yet: the [gallery](" + GALLERY + ") lists every example.", ""]
    when = section(n, "When to use")
    out += ["## When to use", "", when or f"See the [family guide](../guides/{ctx['family'](lib)}.md) for what the family is for.", ""]
    if len(mine) > 1:
        out += ["## Examples", ""]
        for x in mine[1:]:
            out += example_block(x, "###", ctx["root"])
    out += api_tables(e, ctx['type_anchor'])
    out += tokens_table(tokens_read(lib, ctx["root"]), ctx["tokens"])
    a11y = section(n, "Accessibility")
    out += ["## Accessibility", ""]
    if a11y:
        out += [a11y, ""]
    out += ["Every example on this page passes the gallery's accessibility smoke check (names, roles, focus order and contrast of what it draws).", ""]
    for t, body in (n or {}).get("sections", []):
        if t.lower() not in [r.lower() for r in REQUIRED_NOTE]:
            out += [f"## {t}", "", body, ""]
    out += framework_table(e)
    siblings = [t for t in ctx["elements_of"].get(lib, []) if t != e["tag"]]
    out += ["## Related", ""]
    if siblings:
        out.append("- In the same library: " + ", ".join(f"[`<{t}>`]({t}.md)" for t in siblings) + ".")
    out += [f"- [The library's reference](../api/{lib}.md): every public name, its types and words.",
            f"- [The family guide](../guides/{ctx['family'](lib)}.md) and [its tutorial](../tutorials/{ctx['family'](lib)}.md).",
            "- [The web components' contract](../WEB_COMPONENTS.md): attributes, properties, events and forms for every element.", ""]
    return "\n".join(out).rstrip() + "\n"


# -- a feature page ----------------------------------------------------------------------------------------------------------------------
def feature_page(lib: str, syms: list[dict], types: list[dict], mine: list[dict], ctx: dict) -> str:
    spec = ctx["libs"].get(lib, {})
    n = note("features", lib, ctx["root"])
    lead = (n or {}).get("lead") or spec.get("title") or spec.get("summary", "")
    out = header(ctx["hdr"], f"the page of {lib}") + [f"# {lib}", "", md(lead) if "\n" not in lead else lead, "",
                                                      chips(lib, spec, ctx["written"].get(lib, {}), ctx["size"](lib), None), ""]
    if (ctx["written"].get(lib, {}).get("stability") == "preview") or lib.startswith("drishti-math"):
        out += ["> Preview: this library may change in a minor release. Figures computed in a browser are previews; the server's figures are the reference.", ""]
    if mine:
        out += example_block(mine[0], root=ctx["root"])
    when = section(n, "When to use")
    out += ["## When to use", "", when or f"See the [family guide](../guides/{ctx['family'](lib)}.md) for what the family is for.", ""]
    if len(mine) > 1:
        out += ["## Examples", ""]
        for x in mine[1:]:
            out += example_block(x, "###", ctx["root"])
    if ctx["elements_of"].get(lib):
        out += ["## Its elements", "", ", ".join(f"[`<{t}>`](../components/{t}.md)" for t in ctx["elements_of"][lib]), ""]
    out += ["## API", "", f"Every name below is on [the library's reference](../api/{lib}.md) with its parameters, types and words.", ""]
    if syms:
        out += ["| Name | Kind | What it is |", "|---|---|---|"]
        for s in syms:
            anchor = symbol_anchor(s)
            out.append(f"| [`{s['name']}`](../api/{lib}.md#{anchor}) | {s['kind']} | {md(first_sentence(s['doc']['desc']))} |")
        out.append("")
    if types:
        out += ["### Types", "", ", ".join(f"[`{t['name']}`](../api/{lib}.md#{slugify(typed_heading(t['name'], t['type']))})" for t in types), ""]
    a11y = section(n, "Accessibility")
    if a11y:
        out += ["## Accessibility", "", a11y, ""]
    for t, body in (n or {}).get("sections", []):
        if t.lower() not in [r.lower() for r in REQUIRED_NOTE]:
            out += [f"## {t}", "", body, ""]
    out += ["## Related", "", f"- [The family guide](../guides/{ctx['family'](lib)}.md) and [its tutorial](../tutorials/{ctx['family'](lib)}.md).",
            "- [All libraries, their layers and sizes](../LIBRARIES.md).", ""]
    return "\n".join(out).rstrip() + "\n"


def first_sentence(text: str) -> str:
    text = " ".join((text or "").split())
    m = re.match(r"(.+?[.:;])(\s|$)", text)
    return (m.group(1) if m else text)[:220]


# -- the token reference -----------------------------------------------------------------------------------------------------------------
def tokens(root: Path = ROOT) -> tuple[dict[str, dict], list[str]]:
    """``--d-*`` token -> {value (the default theme's), words (its comment), themes {theme: value}}, and the themes in order."""
    text = (root / "css" / "drishti_tokens.css").read_text(encoding="utf-8")
    out: dict[str, dict] = {}
    themes: list[str] = []
    for block in re.finditer(r"((?::root[^{]*,\s*)*:root(?:\[data-theme=\"([\w-]+)\"\])?)\s*\{([^}]*)\}", text):
        names = re.findall(r'data-theme="([\w-]+)"', block.group(1)) or ["default"]
        theme = names[-1]
        if theme not in themes:
            themes.append(theme)
        for m in re.finditer(r"(--d-[a-z0-9-]+)\s*:\s*([^;]+);[ \t]*(?:/\*(.*?)\*/)?", block.group(3)):
            t = out.setdefault(m.group(1), {"value": m.group(2).strip(), "words": (m.group(3) or "").strip(), "themes": {}})
            t["themes"][theme] = m.group(2).strip()
            if m.group(3) and not t["words"]:
                t["words"] = m.group(3).strip()
    return out, themes


def tokens_page(known: dict[str, dict], themes: list[str], readers: dict[str, list[str]], hdr: str) -> str:
    out = header(hdr, "the theme tokens") + ["# Theme tokens", "",
           f"Every page's look comes from **{len(known)} tokens** (CSS custom properties) that `css/drishti_tokens.css` sets once per theme "
           f"({len(themes)} themes: {', '.join(f'`{t}`' for t in themes)}). A page picks a theme with `data-theme` on `<html>`; a host restyles "
           "Elements by setting a token, never by overriding a library's rules. Every text colour reads at 4.5:1 or more on every ground of its theme.", "",
           "| Token | Default theme | Meaning | Read by |", "|---|---|---|---|"]
    for t in sorted(known):
        libs = readers.get(t, [])
        who = ", ".join(f"[`{x}`](api/{x}.md)" for x in libs[:6]) + (f" and {len(libs) - 6} more" if len(libs) > 6 else "")
        out.append(f"| `{t}` | {code(known[t]['value'])} | {md(known[t]['words'])} | {who} |")
    out += ["", "## Every theme", ""]
    for th in themes:
        out += [f"### {th}", "", "| Name | Value |", "|---|---|"]
        out += [f"| `{t}` | {code(v['themes'][th])} |" for t, v in sorted(known.items()) if th in v["themes"]]
        out.append("")
    return "\n".join(out).rstrip() + "\n"


# -- the index pages and the whole set --------------------------------------------------------------------------------------------------
def index_page(title: str, intro: str, rows: list[tuple[str, str, str, str]], hdr: str, what: str) -> str:
    out = header(hdr, what) + [f"# {title}", "", intro, ""]
    fam = None
    for family, link, name, words in rows:
        if family != fam:
            out += ["", f"## {family}", "", "| Page | What it is |", "|---|---|"]
            fam = family
        out.append(f"| [{name}]({link}) | {md(words)} |")
    return "\n".join(out).rstrip() + "\n"


def feature_libraries(libs: dict, exs: list[dict], with_elements: set[str]) -> list[str]:
    """The libraries that get a feature page: every library that defines no custom element (not a legacy one), and every library with an
    example that no element page shows."""
    out = {n for n, s in libs.items() if n not in with_elements and not s.get("legacy")}
    out |= {x["library"] for x in exs if not x["component"] or "#" in x["component"] or not x["component"].startswith(("drishti-", "elements-"))}
    return sorted(n for n in out if n in libs)


def render(manifest: dict, written: dict, libs: list[tuple[str, dict, list[dict], list[dict]]], els: list[dict], demo_list: list[dict],
           family_of, family_title, hdr: str, size, root: Path = ROOT) -> dict[str, str]:
    """Every generated page of this module: repository path -> text."""
    specs = manifest["libraries"]
    tags = {e["tag"] for e in els}
    exs = examples(demo_list, tags, {e["component_class"]: e["tag"] for e in els if e.get("component_class")})
    known, themes = tokens(root)
    ctx = {"root": root, "hdr": hdr, "libs": specs, "written": written, "examples": exs, "tokens": known, "size": size, "family": family_of}
    ctx["elements_of"] = {}
    for e in els:
        ctx["elements_of"].setdefault(e["library"], []).append(e["tag"])
    by_lib = {n: (syms, types) for n, _, syms, types in libs}

    def type_anchor(lib: str, name: str) -> str:
        kind = next((t["type"] for t in by_lib.get(lib, ([], []))[1] if t["name"] == name), None)
        return slugify(typed_heading(name, kind))

    ctx["type_anchor"] = type_anchor
    files = {}
    kinds = manifest_events(root)
    for e in els:
        e["event_docs"] = page_events(e.get("event_docs") or {}, kinds.get(e["tag"], {}))
        files[f"docs/components/{e['tag']}.md"] = component_page(e, ctx)
    on_component = {x["id"] for x in exs if x["component"] in tags}
    feats = feature_libraries(specs, exs, {e["library"] for e in els})
    for lib in feats:
        mine = [x for x in exs if x["library"] == lib and x["id"] not in on_component]
        syms, types = by_lib.get(lib, ([], []))
        files[f"docs/features/{lib}.md"] = feature_page(lib, syms, types, mine, ctx)
    rows = sorted(((family_title(family_of(e["library"])), f"{e['tag']}.md", f"`<{e['tag']}>`", e.get("lead") or specs.get(e["library"], {}).get("summary", ""))
                   for e in els), key=lambda r: (r[0], r[2]))
    files["docs/components/README.md"] = index_page("Components", f"One page for each of the {len(els)} custom elements: a live example with its code in "
                                                    "five forms, when to use it, every attribute, property, option, event and method with its type, default and "
                                                    "words, the tokens it reads, accessibility, and its component in each framework kit.", rows, hdr, "the components index")
    frows = sorted(((family_title(family_of(n)), f"{n}.md", f"`{n}`", specs[n].get("summary", "")) for n in feats), key=lambda r: (r[0], r[2]))
    files["docs/features/README.md"] = index_page("Features", f"One page for each of the {len(feats)} libraries that a page uses through functions and "
                                                  "classes rather than an element of its own: what it is for, its examples with their code, and its public names.",
                                                  frows, hdr, "the features index")
    readers: dict[str, list[str]] = {}
    for n in sorted(specs):
        for t in tokens_read(n, root):
            readers.setdefault(t, []).append(n)
    files["docs/TOKENS.md"] = tokens_page(known, themes, readers, hdr)
    return files


def placed_examples(files: dict[str, str]) -> dict[str, list[str]]:
    """example id -> the generated pages that show it (for the coverage guard)."""
    out: dict[str, list[str]] = {}
    for path, text in files.items():
        for m in re.finditer(r"^`{3,}example +(\S+)", text, re.M):
            out.setdefault(m.group(1), []).append(path)
    return out
