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
"""The generated files of the framework kits (drishti-kits), from the same reading of the code as the web-component contract
(``custom_elements.elements()``): ``custom_elements.py --write`` writes them with docs/WEB_COMPONENTS.md, ``--check`` checks them, so the
kits never list an element, attribute, property or event the code does not have.

* ``src/drishti_kits-table.js``     KIT_ELEMENTS: one row per custom element (tag, component name, library, attributes, properties, methods, events);
* ``src/drishti_kits-elements.d.ts`` each element's interface and its entry in HTMLElementTagNameMap (for typed querySelector and refs);
* ``src/drishti_kits-react.d.ts``    the React kit's types (the application's own React types: ``import type * as React from 'react'``);
* ``src/drishti_kits-vue.d.ts``      the Vue kit's types (the application's own Vue types).

A property's type is the library's own: the typedef of the element's options (OPTIONS), a property of the same name in it (``SelectOptions['value']``),
or an entry of PROPERTY_TYPES. ``unknown`` is left only where the library has no typedef: UNTYPED names each such property with the reason, and
``untyped()`` must equal it (the strict declarations test checks), so a new property cannot fall back to ``unknown`` unseen."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KITS = ROOT / "elements" / "drishti-kits" / "src"
TABLE, ELEMENT_TYPES, REACT_TYPES, VUE_TYPES = (KITS / f for f in ("drishti_kits-table.js", "drishti_kits-elements.d.ts", "drishti_kits-react.d.ts",
                                                                       "drishti_kits-vue.d.ts"))
HTML_ELEMENT_METHODS = {"focus", "blur", "click"}     # already on HTMLElement: not declared again

#: the typedef of each element's options property, in the element's library (or "<library>:<Typedef>" in another one)
OPTIONS = {
    "drishti-board": "BoardOptions", "drishti-button": "ButtonOptions", "drishti-button-group": "ButtonGroupOptions", "drishti-chart": "ChartOptions",   # keys: custom element tags
    "drishti-code": "CodeEditorOptions", "drishti-column-map": "ColumnMapOptions", "drishti-combobox": "ComboboxOptions", "drishti-date": "DatePickerOptions",
    "drishti-date-range": "DateRangeOptions", "drishti-datetime": "DateTimePickerOptions", "drishti-designer-shell": "ShellOptions",
    "drishti-file-drop": "FileDropOptions", "drishti-filter-bar": "FilterBarOptions", "drishti-form": "FormOptions", "drishti-graph": "GraphOptions",   # keys: custom element tags
    "drishti-grid": "GridViewOptions", "drishti-inspector": "InspectorOptions", "drishti-layout-canvas": "LayoutCanvasOptions",   # keys: custom element tags
    "drishti-multiselect": "MultiSelectOptions", "drishti-nav-list": "NavListOptions", "drishti-outline": "drishti-tree-core:OutlineOptions",
    "drishti-select": "SelectOptions", "drishti-sequence": "SequenceOptions", "drishti-spans": "SpansOptions", "drishti-spans-compare": "CompareOptions",
    "drishti-split": "SplitPaneOptions", "drishti-switch": "SwitchOptions", "drishti-tabs": "TabsOptions", "drishti-threads": "ThreadsOptions",
    "drishti-time": "TimePickerOptions", "drishti-tree": "TreeOptions", "drishti-tree-picker": "TreePickerOptions", "drishti-turn": "TurnOptions",   # keys: custom element tags
    "drishti-yaml-pane": "YamlPaneOptions", "elements-shell": "PageShellOptions", "elements-view": "PaintOptions",
}
#: a property typed otherwise: a typedef of the element's library (a bare name) or a TypeScript type of plain words
PROPERTY_TYPES = {"disabled": "boolean", ("drishti-inert", "text"): "string", ("drishti-graph", "data"): "GraphData",   # keys: custom element tags
                  ("drishti-chart", "spec"): "Record<string, unknown>", ("elements-view", "controls"): "string | null"}   # keys: custom element tags
#: the properties left unknown, each because its library has no typedef for it
UNTYPED = {
    ("drishti-button", "value"): "ButtonOptions has no value (a toggle's state is its pressed option)",
    ("drishti-code-diff", "options"): "drishti-inputs-code types the diff's options inline, with no typedef",
    ("drishti-code-diff", "value"): "drishti-inputs-code types the diff's options inline, with no typedef",
    ("drishti-file-drop", "value"): "FileDropOptions has no value (the files picked)",
    ("drishti-filter-bar", "value"): "FilterBarOptions has no value (the filters set)",
    ("drishti-palette", "options"): "drishti-designer types the palette's options inline, with no typedef",
    ("drishti-split", "value"): "SplitPaneOptions has no value (the panes' sizes)",
    ("elements-view", "viewModel"): "the ViewModel is a JSON document of drishti-views-spec's schema, with no typedef",
}

HEADER = """/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
"""
GENERATED = "/* Generated by tools/elements/custom_elements.py --write from the code (tools/elements/kits.py). Do not edit by hand. */\n"


def component_name(tag: str) -> str:
    return "".join(p.capitalize() for p in tag.split("-"))


def camel(name: str) -> str:
    return re.sub(r"-([a-z0-9])", lambda m: m.group(1).upper(), name)


def _typedefs(lib: str) -> dict[str, list[str]]:
    """A library's typedefs and their property names (the reference's own reading of the JSDoc)."""
    sys.path.insert(0, str(ROOT / "tools" / "docs"))
    import elements_api                                                     # noqa: E402  the one JSDoc reader
    return {t["name"]: [re.sub(r"^\[|(=.*)?\]$", "", p["name"]) for p in t["doc"]["props"]] for t in elements_api.typedefs(ROOT / "elements" / lib / "src")}


def short(lib: str) -> str:
    return lib[len("drishti-"):]


def property_types(rs: list[dict]) -> tuple[dict, dict]:
    """(tag, property) -> TypeScript type, and the library of each typedef named (for the imports). A typedef that is not in its library fails."""
    cache: dict[str, dict] = {}
    td = lambda lib: cache.setdefault(lib, _typedefs(lib))                              # noqa: E731
    out, imports = {}, {}

    def named(lib: str, name: str) -> str:
        if name not in td(lib):
            raise ValueError(f"kits.py: {lib} has no typedef {name}")
        imports.setdefault(lib, set()).add(name)
        return name
    for r in rs:
        tag, lib = r["tag"], r["library"]
        opt = OPTIONS.get(tag)
        olib, oname = (opt.split(":") if opt and ":" in opt else (lib, opt))
        for p in r["properties"]:
            given = PROPERTY_TYPES.get((tag, p), PROPERTY_TYPES.get(p))
            if p == "options" and opt:
                t = named(olib, oname)
            elif given:
                t = named(lib, given) if re.fullmatch(r"[A-Z]\w*", given) else given
            elif opt and p in td(olib)[oname]:
                t = f"{named(olib, oname)}['{p}']"
            else:
                t = "unknown"
            out[(tag, p)] = t
    return out, imports


def untyped(rs: list[dict]) -> list[tuple[str, str]]:
    return sorted(k for k, t in property_types(rs)[0].items() if t == "unknown")


def rows(els: list[dict]) -> list[dict]:
    """The kit table: attributes are those the element watches or reads, less those that are also properties (a kit sets those as properties);
    properties are the ones a kit may set (written or read and written)."""
    out = []
    for e in els:
        props = [k for k, v in e["properties"].items() if v != "read"]
        attrs = sorted((set(e["observed"]) | set(e["read"])) - set(props))
        out.append({"tag": e["tag"], "name": component_name(e["tag"]), "library": e["library"], "attributes": attrs, "properties": props,
                    "methods": list(e["methods"]), "events": list(e["events"])})
    return out


def _list(items: list[str]) -> str:
    return "[" + ", ".join(f"'{i}'" for i in items) + "]"


def table_js(rs: list[dict]) -> str:
    lines = [HEADER + GENERATED.rstrip("\n"),
             "/* The contract of every Elements custom element as the kits read it: the same reading of the code as docs/WEB_COMPONENTS.md. */", "",
             "/**", " * One row per custom element, by tag.", " * @type {Array<KitElement>}", " */", "export const KIT_ELEMENTS = Object.freeze(["]
    for r in rs:
        lines.append(f"  Object.freeze({{ tag: '{r['tag']}', name: '{r['name']}', library: '{r['library']}', attributes: {_list(r['attributes'])}, "
                     f"properties: {_list(r['properties'])}, methods: {_list(r['methods'])}, events: {_list(r['events'])} }}),")
    lines[-1] = lines[-1].rstrip(",")
    lines.append("]);")
    return "\n".join(lines) + "\n"


def element_types(rs: list[dict]) -> str:
    types, imports = property_types(rs)
    out = [HEADER + GENERATED.rstrip("\n"), "/* Each Elements custom element's interface (its properties and methods, from the contract) and its entry in",
           "   HTMLElementTagNameMap. A property's type is its library's own typedef; unknown only where the library has none. */"]
    out += [f"import type {{ {', '.join(sorted(n))} }} from '@drishti/elements/{short(lib)}';" for lib, n in sorted(imports.items())]
    out += ["", "/** A kit handler: called with the event's detail and the event. */",
            "export type KitHandler = { bivarianceHack(detail: unknown, event: CustomEvent<unknown>): void }['bivarianceHack'];", ""]
    for r in rs:
        out.append(f"/** <{r['tag']}> of {r['library']}. */")
        out.append(f"export interface {r['name']}Element extends HTMLElement {{")
        out += [f"  {p}: {types[(r['tag'], p)]};" for p in r["properties"]]
        out += [f"  {m}(...args: unknown[]): unknown;" for m in r["methods"] if m not in HTML_ELEMENT_METHODS]
        out.append("}")
        out.append("")
    out.append("declare global {")
    out.append("  interface HTMLElementTagNameMap {")
    out += [f"    '{r['tag']}': {r['name']}Element;   // the custom element <{r['tag']}>" for r in rs]
    out += ["  }", "}", ""]
    return "\n".join(out)


def _handlers(r: dict) -> list[str]:
    seen = []
    for e in r["events"]:
        if "<" in e:
            continue
        n = camel(re.sub(r"^[a-z-]+:", "", e))
        h = "on" + n[:1].upper() + n[1:]
        if h not in seen:
            seen.append(h)
    return seen


CELL_TYPES = [
    "/** The props a cell component gets: the cell's value, its text as the grid shows it, the row's data and, on a pinned row, its place. */",
    "export interface KitCellProps { value: unknown; text: string; row: Record<string, unknown>; pinned?: unknown }",
    "/** The props an editor component gets: setValue(v) gives the value the grid saves; commit() saves and closes, cancel() closes. */",
    "export interface KitEditorProps { value: unknown; row?: Record<string, unknown>; column: unknown; label: string; initial?: string; commit(): void; cancel(): void; setValue(value: unknown): void }",
    "/** What the grid gives a column's cellRenderer. */",
    "export interface KitCellContext { value: unknown; text: string; row: Record<string, unknown>; doc: Document; pinned?: unknown }",
    "/** What the grid gives a host editor. */",
    "export interface KitEditorContext { host: Element; value: unknown; row?: Record<string, unknown>; column: unknown; label: string; initial?: string; commit(): void; cancel(): void }",
    "/** A host editor's answer to the grid. */",
    "export interface KitEditor { getValue(): unknown; destroy(): void }",
    "/** A column's cellRenderer and a host editor's factory, as the grid's options take them (a method's parameters, so the grid's own types fit). */",
    "export type KitCellRenderer = { bivarianceHack(ctx: KitCellContext): Node }['bivarianceHack'];",
    "export type KitEditorFactory = { bivarianceHack(ctx: KitEditorContext): KitEditor }['bivarianceHack'];",
    "",
]

ATTR = "string | number | boolean | null"
KIT_PROPS = {"className", "style", "id", "children", "role", "title", "hidden", "tabIndex", "lang", "dir", "slot"}


def react_types(rs: list[dict]) -> str:
    out = [HEADER + GENERATED.rstrip("\n"),
           "/* The React kit: reactKit(React) gives a component per custom element. React is the application's own (a peer): these types read its types. */",
           "import type * as React from 'react';",
           "import type { KitHandler, " + ", ".join(r["name"] + "Element" for r in rs) + " } from './drishti_kits-elements.js';", "",
           "export type { KitHandler } from './drishti_kits-elements.js';", "",
           "/** What every kit component takes besides the element's own attributes, properties and events. */",
           "export interface KitProps {",
           "  className?: string;", "  style?: React.CSSProperties;", "  id?: string;", "  children?: React.ReactNode;", "  role?: string;",
           "  title?: string;", "  hidden?: boolean;", "  tabIndex?: number;", "  lang?: string;", "  dir?: string;", "  slot?: string;",
           f"  [data: `data-${{string}}`]: {ATTR} | undefined;", f"  [aria: `aria-${{string}}`]: {ATTR} | undefined;",
           "  /** Any other on<Name> handler listens to the DOM event drishti:<kebab-name> (onCellClicked: drishti:cell-clicked). */",
           "  [handler: `on${Capitalize<string>}`]: KitHandler | undefined;", "}", "",
           "/** A kit component: its ref is the element. */",
           "export type KitComponent<P, E extends HTMLElement> = React.ForwardRefExoticComponent<P & React.RefAttributes<E>>;", ""]
    for r in rs:
        out.append(f"/** The props of <{r['tag']}> ({r['library']}). */")
        out.append(f"export interface {r['name']}Props extends KitProps {{")
        out += [f"  {camel(a)}?: {ATTR};" for a in r["attributes"] if camel(a) not in KIT_PROPS]     # role, title ...: typed once, in KitProps
        out += [f"  {p}?: {r['name']}Element['{p}'];" for p in r["properties"]]
        out += [f"  {h}?: KitHandler;" for h in _handlers(r)]
        out.append("}")
        out.append("")
    out.append("/** Every custom element as a React component, and component(tag) for another tag. */")
    out.append("export interface ReactKit {")
    out += [f"  readonly {r['name']}: KitComponent<{r['name']}Props, {r['name']}Element>;" for r in rs]
    out.append("  component(tag: string, contractOf?: string): KitComponent<KitProps & { [name: string]: unknown }, HTMLElement>;")
    out += ["}", "",
            "/** The props a component gives the element it draws (the ref, class, style, attributes, data-* and aria-*). */",
            "export declare function reactMarkup(props: { [name: string]: unknown }, spec: unknown, ref: unknown): { [name: string]: unknown };",
            "/** The React component of one custom element. */",
            "export declare function reactComponent(react: typeof React, tag: string, contractOf?: string): KitComponent<KitProps & { [name: string]: unknown }, HTMLElement>;",
            "/** Every custom element as a React component; react is the application's own copy. */",
            "export declare function reactKit(react: typeof React): ReactKit;", ""] + CELL_TYPES + [
            "/** createRoot of react-dom/client, and flushSync of react-dom (draws an editor before the grid gives it focus). */",
            "export interface KitReactDom { createRoot(container: Element): { render(children: React.ReactNode): void; unmount(): void }; flushSync?<R>(fn: () => R): R }",
            "/** A grid column's cellRenderer drawing a React component in each cell. */",
            "export declare function reactCellRenderer(react: typeof React, dom: KitReactDom, component: React.ComponentType<KitCellProps>): KitCellRenderer;",
            "/** A grid host editor (for the grid's editors option) drawing a React component. */",
            "export declare function reactCellEditor(react: typeof React, dom: KitReactDom, component: React.ComponentType<KitEditorProps>): KitEditorFactory;", ""]
    return "\n".join(out)


def vue_types(rs: list[dict]) -> str:
    out = [HEADER + GENERATED.rstrip("\n"),
           "/* The Vue 3 kit: vueKit(Vue) gives a component per custom element. Vue is the application's own (a peer): these types read its types. */",
           "import type * as Vue from 'vue';", "import type { DefineComponent } from 'vue';",
           "import type { " + ", ".join(r["name"] + "Element" for r in rs) + " } from './drishti_kits-elements.js';", ""]
    for r in rs:
        out.append(f"/** The props of <{r['tag']}> ({r['library']}). */")
        out.append(f"export interface {r['name']}VueProps {{")
        out += [f"  {camel(a)}?: {ATTR};" for a in r["attributes"]]
        out += [f"  {p}?: {r['name']}Element['{p}'];" for p in r["properties"]]
        out.append("}")
        out.append("")
    out.append("/** Options of component(tag, opts): the DOM events to emit, and the tag whose contract to use. */")
    out.append("export interface VueComponentOptions { events?: string[]; contractOf?: string }")
    out.append("")
    out.append("/** Every custom element as a Vue component, and component(tag, opts) for another tag or another event list. */")
    out.append("export interface VueKit {")
    out += [f"  readonly {r['name']}: DefineComponent<{r['name']}VueProps>;" for r in rs]
    out.append("  component(tag: string, opts?: VueComponentOptions): DefineComponent<{ [name: string]: unknown }>;")
    out += ["}", "",
            "/** The name a component emits a DOM event under (drishti:cell-clicked: cell-clicked). */",
            "export declare function vueEventName(event: string): string;",
            "/** The Vue 3 component of one custom element. */",
            "export declare function vueComponent(vue: typeof Vue, tag: string, opts?: VueComponentOptions): DefineComponent<{ [name: string]: unknown }>;",
            "/** Every custom element as a Vue 3 component; vue is the application's own copy. */",
            "export declare function vueKit(vue: typeof Vue): VueKit;", ""] + CELL_TYPES + [
            "/** app: the application whose context (plugins, provide, components) the cells share. */",
            "export interface KitVueCellOptions { app?: Vue.App }",
            "/** A grid column's cellRenderer drawing a Vue component in each cell. */",
            "export declare function vueCellRenderer(vue: typeof Vue, component: Vue.Component, opts?: KitVueCellOptions): KitCellRenderer;",
            "/** A grid host editor (for the grid's editors option) drawing a Vue component. */",
            "export declare function vueCellEditor(vue: typeof Vue, component: Vue.Component, opts?: KitVueCellOptions): KitEditorFactory;", ""]
    return "\n".join(out)


def files(els: list[dict]) -> dict[Path, str]:
    rs = rows(els)
    return {TABLE: table_js(rs), ELEMENT_TYPES: element_types(rs), REACT_TYPES: react_types(rs), VUE_TYPES: vue_types(rs)}


def write(els: list[dict]) -> list[Path]:
    out = files(els)
    for p, text in out.items():
        p.write_text(text, encoding="utf-8")
    return list(out)


def stale(els: list[dict]) -> list[Path]:
    return [p for p, text in files(els).items() if not p.is_file() or p.read_text(encoding="utf-8") != text]
