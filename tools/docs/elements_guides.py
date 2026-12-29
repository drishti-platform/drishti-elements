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
"""A guide and a tutorial for each family of Drishti Elements' libraries, written from what already exists (one home per fact).

    docs/guides/<family>.md      what the family is for, the libraries in it (linked to their reference pages), how a page loads it, the gallery's
                                 examples of it (each a link that opens the gallery on that example)
    docs/tutorials/<family>.md   one step for each gallery example: the link that runs it, what to change, and the code the gallery shows for it
    docs/guides/README.md        the index of the guides and the tutorials

The words come from the libraries' manifests (what a library is), the gallery's demos (``gallery/drishti_gallery-demos*.js``: titles, summaries,
examples, code, read by ``gallery_demos.mjs``) and the generated reference (``docs/api/``); the one sentence about when to use a family is written
here, and the sections a family needs beyond its examples are the notes in ``tools/docs/notes/`` (``<family>.guide.md``, ``<family>.tutorial.md``). ``tools/docs/elements_api.py`` calls ``render`` and holds the result like every other generated page (``--check`` refuses a stale copy)."""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

#: family id -> (title, the libraries' family names it holds, the library a first page asks for, when to use it)
FAMILIES = {
    "foundation": ("Foundation and the application shell", ("Foundation", "Modules"), "drishti-kernel",
                   "Every page uses it: the kernel loads first and then each library a page asks for. Use it directly for formats, the theme and its tokens, dialogs, "
                   "drawers and toasts, the keys, the icon set, the application shell with its command line and palette, and the module switcher."),
    "inputs": ("Inputs", ("Inputs",), "drishti-inputs-core",
               "Use it for anything a person types, picks or approves: buttons, selects, date and range pickers with holiday calendars, number inputs, sliders, "
               "masked text and tags, forms with four eyes, filters and the query builder, the code editor, the approval panel, accordions and wizards."),
    "grid": ("The grid", ("Grid", "Tables"), "drishti-grid-view",
             "Use it for rows and columns: virtual scrolling, pivot, tree data, editing with undo, live sets, server-side and columnar row models and sticky group rows. "
             "A page's own tables can be sorted and filtered without a grid (drishti-tables)."),
    "tree": ("Trees and flows", ("Tree",), "drishti-tree-core",
             "Use it for hierarchies and sequences: an org chart, an indented tree with measures, a sunburst, an icicle, the decomposition tree, sequence diagrams, "
             "spans, a Gantt chart and a timeline."),
    "designer": ("The designer kit", ("Designer",), "drishti-designer",
                 "Use it to build a design surface: the layout canvas over a layout model, the commands and their keys, the inspector, the palette and the YAML panes."),
    "linked": ("Linked and live pages", ("Linked",), "drishti-linked",
               "Use it when panels of a page must answer each other: one frame of columns, typed selections, the coordinator that asks again, the brush, the chips "
               "of what is filtered, the time strip, and live deltas applied once per paint."),
    "data": ("Data", ("Data",), "drishti-data-core",
             "Use it to read data into a page: one data-source contract over memory, REST pages, server rows, Arrow and live feeds, and the client of the Drishti "
             "Data Protocol."),
    "chart": ("Charts and maps", ("Chart", "Maps"), "drishti-chart-core",
              "Use it to draw figures: one engine-neutral chart spec over the vendored ECharts, many kinds, the map kind from the world down to a country's regions, "
              "and the charts a ViewModel panel draws."),
    "graph": ("Graphs", ("Graph",), "drishti-graph-core",
              "Use it for networks of thousands of nodes: force, layered, radial, circular and grouped layouts, zoom and pan, selection, paths and the graph's tables."),
    "events": ("Events", ("Events",), "drishti-events-core",
               "Use it to publish and subscribe in a page, across tabs and with a server: topics with wildcards, request and reply, streams, the connection with "
               "reconnect and an outbox, and the inspector."),
    "math": ("Maths in the browser", ("Math",), "drishti-math",
             "Use it when a page must compute in the browser, for a preview, a what-if or a figure drawn for presentation: statistics, distributions and time "
             "series with the server maths' names and definitions, and a worker for large arrays. An official figure is always the server's."),
    "views": ("Views from a ViewModel", ("Views",), "drishti-views-core",
              "Use it to paint a whole screen from a ViewModel that a server wrote: the painter and its kinds, the page chrome, boards, dense tables, threads, dialogs "
              "and the specification with its validator."),
}
ORDER = list(FAMILIES)
GALLERY = "../../gallery/drishti_gallery.html"


NOTES = ROOT / "tools" / "docs" / "notes"


def note(gid: str, kind: str) -> list[str]:
    """The written part of a family's page, when the family has one: ``tools/docs/notes/<family>.<guide|tutorial>.md`` (a guide's note holds its own ``##``
    sections, a tutorial's its own ``###`` steps). The text is the author's; everything around it is generated."""
    path = NOTES / f"{gid}.{kind}.md"
    if not path.is_file():
        return []
    return [re.sub(r"\A<!--.*?-->\s*", "", path.read_text(encoding="utf-8"), count=1, flags=re.S).strip(), ""]   # the licence header is not part of the page


def header(text: str) -> list[str]:
    return ["<!--", *[f"  {ln}".rstrip() for ln in text.splitlines()], "-->", ""]


def demos() -> list[dict]:
    """Every demo of the gallery with its examples and their code (gallery_demos.mjs reads the demo files; no page is drawn)."""
    out = subprocess.run(["node", str(ROOT / "tools" / "docs" / "gallery_demos.mjs"), str(ROOT)], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def family_of_library(name: str, family_of, libs: dict) -> str:
    """The guide a library (or a demo's library) belongs to: by its manifest family; a name that is not a library any more by its first word."""
    fam = family_of(name, libs[name]) if name in libs else ""
    for gid, (_, names, _, _) in FAMILIES.items():
        if fam in names:
            return gid
    short = name[len("drishti-"):].split("-")[0]
    for gid, (_, names, _, _) in FAMILIES.items():
        if short.capitalize() in names:
            return gid
    return "foundation"


def link(demo_id: str, i: int | None = None) -> str:
    return f"{GALLERY}#mode=docs&c={demo_id}&tab=examples" + (f"&ex={i}" if i is not None else "")


def md(text: str) -> str:
    return " ".join(text.split()).replace("|", "\\|").replace("<", "&lt;").replace(">", "&gt;")


def guide(gid: str, libs: dict, names: list[str], mine: list[dict], hdr: str, version: str) -> str:
    title, _, first, when = FAMILIES[gid]
    short = first[len("drishti-"):].replace("-", "_")
    out = header(hdr) + [f"# {title}: guide", "",
           f"Generated by `python3 tools/docs/elements_api.py` from the libraries' manifests, the gallery's examples, the notes of `tools/docs/notes/` and the API reference (do not edit; `--check` refuses a stale copy). "
           f"The steps to run are in [the tutorial](../tutorials/{gid}.md).", "", when, "",
           "## The libraries", "", "| Library | What it is |", "|---|---|"]
    out += [f"| [`{n}`](../api/{n}.md) | {md(libs[n].get('summary', ''))} |" for n in names]
    out += ["", "Each library's layer, size and requirements are in [LIBRARIES.md](../LIBRARIES.md); every public name, with its words, is on the library's page and in the "
            "[searchable reference](../../gallery/drishti_reference.html).", "",
            *note(gid, "guide"),
            "## Load it", "",
            "A page loads the kernel, then asks for what it uses; the loader brings what each library requires, once.", "",
            "```html", '<link rel="stylesheet" href="../css/drishti_tokens.css">', '<script src="../elements/drishti-kernel/drishti_kernel.js"></script>', "<script>",
            f"  Drishti.elements.load('{first}').then((lib) => {{ /* lib is also Drishti.elements.{short} */ }});", "</script>", "```", "",
            f"The same in a module: `import {{ ... }} from '/elements/{first}/src/drishti_index.js'`. The names a library exports, their types and their words are on "
            f"[its page](../api/{first}.md). How to pick libraries, pack them into two files and check their hashes is in [Installing and using](../topics/installing.md).", "",
            "## The examples in the gallery", ""]
    if mine:
        out += ["Each link opens the gallery's Documentation page on the example, running; every example has a Copy link button that gives its address.", "",
                "| Component | What it shows | Examples |", "|---|---|---|"]
        out += [f"| [{md(d['title'])}]({link(d['id'])}) | {md(d['summary'])} | " + ", ".join(f"[{md(e['title'])}]({link(d['id'], i)})" for i, e in enumerate(d["examples"])) + " |" for d in mine]
    else:
        out.append("This family has no example in the gallery of this version.")
    out += ["", "## Where to go on", "",
            f"- [The tutorial](../tutorials/{gid}.md): one step for each example above, with the code.",
            "- [Recipes](../RECIPES.md): this library in the console, in Rūpaka and in a GenUI page.",
            "- [DESIGN.md](../DESIGN.md) holds the rules every library keeps; [CONTRACTS.md](../CONTRACTS.md) the contracts a server meets.", ""]
    return "\n".join(out)


def tutorial(gid: str, mine: list[dict], hdr: str) -> str:
    title, _, first, _ = FAMILIES[gid]
    out = header(hdr) + [f"# {title}: tutorial", "",
           f"Generated by `python3 tools/docs/elements_api.py` from the gallery's examples (do not edit; `--check` refuses a stale copy). Each step is one example of the gallery: "
           f"open it, change what the step says, then read the code that makes it. What the family is for is in [the guide](../guides/{gid}.md). "
           "The gallery is static: build the release tree and serve it as in [tutorial 1](../TUTORIALS.md#1-build-the-release-tree-and-open-the-gallery).", "",
           "## Step 0: a page that loads it", "",
           f"Save this as a page in the release tree, next to its `css/` and `elements/` folders, and open it.", "",
           "```html", "<!doctype html><meta charset=\"utf-8\"><title>Drishti Elements</title>", '<link rel="stylesheet" href="css/drishti_tokens.css">',
           '<script src="elements/drishti-kernel/drishti_kernel.js"></script>', '<div id="here"></div>', "<script>",
           f"  Drishti.elements.load('{first}').then((lib) => console.log(Object.keys(lib)));", "</script>", "```", ""]
    n = 0
    for d in mine:
        n += 1
        out += [f"## Step {n}: {d['title']}", "", md(d["summary"]), "", f"[Open it in the gallery]({link(d['id'])}).", ""]
        for i, e in enumerate(d["examples"]):
            out += [f"### {md(e['title'])}", "", f"[Run this example]({link(d['id'], i)})."
                    + (" It differs from the first by " + ", ".join(f"`{k}` = `{json.dumps(v)}`" for k, v in e["values"].items()) + "." if i and e.get("values") else "")]
            if e.get("words"):
                out += ["", md(e["words"])]
            js = e.get("js") or (e.get("code") or {}).get("plain") or ""      # an example descriptor prints its plain form (gallery_demos.mjs)
            if js:
                out += ["", "```js", js.rstrip(), "```"]
            out.append("")
    if not mine:
        out.append("This family has no example in the gallery of this version.")
    if (NOTES / f"{gid}.tutorial.md").is_file():
        out += ["## More steps, written by hand", ""] + note(gid, "tutorial")
    out += ["## Where to go on", "", f"[The guide](../guides/{gid}.md), the [API reference](../API.md) and the [searchable reference](../../gallery/drishti_reference.html).", ""]
    return "\n".join(out)


def index(counts: dict[str, int], hdr: str) -> str:
    out = header(hdr) + ["# Guides and tutorials", "",
           "Generated by `python3 tools/docs/elements_api.py` (do not edit). One guide and one tutorial for each family of libraries, written from the manifests, "
           "the gallery's examples and the generated reference. The recipes for hosts are in [RECIPES.md](../RECIPES.md); the four first tutorials, which run commands, "
           "are in [TUTORIALS.md](../TUTORIALS.md).", "", "| Family | Guide | Tutorial | Examples |", "|---|---|---|---|"]
    out += [f"| {FAMILIES[g][0]} | [guide]({g}.md) | [tutorial](../tutorials/{g}.md) | {counts[g]} |" for g in ORDER]
    out += ["", "Every public name of every library is searchable offline in the [API reference page](../../gallery/drishti_reference.html) of the gallery; "
            "each example of the gallery has a Copy link button.", ""]
    return "\n".join(out)


def render(manifest: dict, family_of, hdr: str, version: str, demo_list: list[dict] | None = None) -> dict[str, str]:
    libs = manifest["libraries"]
    names = {g: [] for g in FAMILIES}
    for n, spec in libs.items():
        if spec.get("legacy"):
            continue
        names[family_of_library(n, family_of, libs)].append(n)
    mine = {g: [] for g in FAMILIES}
    for d in (demos() if demo_list is None else demo_list):
        mine[family_of_library(d["library"], family_of, libs)].append(d)
    files = {}
    for g in FAMILIES:
        files[f"docs/guides/{g}.md"] = guide(g, libs, names[g], mine[g], hdr, version)
        files[f"docs/tutorials/{g}.md"] = tutorial(g, mine[g], hdr)
    files["docs/guides/README.md"] = index({g: sum(len(d["examples"]) for d in mine[g]) for g in FAMILIES}, hdr)
    return files
