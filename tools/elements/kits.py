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
* ``src/drishti_kits-vue.d.ts``      the Vue kit's types (the application's own Vue types);
* ``src/drishti_kits-angular.js``   a typed Angular standalone directive per element (selector: the tag), in Angular's partial-declaration form,
  which the application's Angular build links; with ``src/drishti_kits-angular.d.ts``, its types and Angular's declarations;
* ``src/drishti_kits-svelte-<tag>.svelte`` a Svelte 5 component per element, ``src/drishti_kits-svelte.js`` exporting them all and
  ``src/drishti_kits-svelte.d.ts`` their types (the application's own Svelte types).

A property's type is the library's own: the typedef of the element's options (OPTIONS), a property of the same name in it (``SelectOptions['value']``),
or an entry of PROPERTY_TYPES. ``unknown`` is left only where the library has no typedef: UNTYPED names each such property with the reason, and
``untyped()`` must equal it (the strict declarations test checks), so a new property cannot fall back to ``unknown`` unseen."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KITS = ROOT / "elements" / "drishti-kits" / "src"
TABLE, ELEMENT_TYPES, REACT_TYPES, VUE_TYPES = (KITS / f for f in ("drishti_kits-table.js", "drishti_kits-elements.d.ts", "drishti_kits-react.d.ts",
                                                                       "drishti_kits-vue.d.ts"))
ANGULAR, ANGULAR_TYPES, SVELTE, SVELTE_TYPES = (KITS / f for f in ("drishti_kits-angular.js", "drishti_kits-angular.d.ts", "drishti_kits-svelte.js",
                                                                   "drishti_kits-svelte.d.ts"))
SVELTE_COMPONENT = "drishti_kits-svelte-{tag}.svelte"
#: the Angular version the partial declarations name: the linker of this version and every later one reads them (the kit's peer: @angular/core >=16)
ANGULAR_DECLARED = "16.2.0"
HTML_ELEMENT_METHODS = {"focus", "blur", "click"}     # already on HTMLElement: not declared again

#: the typedef of each element's options property, in the element's library (or "<library>:<Typedef>" in another one)
OPTIONS = {
    "drishti-board": "BoardOptions", "drishti-button": "ButtonOptions", "drishti-button-group": "ButtonGroupOptions", "drishti-chart": "ChartOptions",   # keys: custom element tags
    "drishti-code": "CodeEditorOptions", "drishti-code-diff": "CodeDiffOptions", "drishti-column-map": "ColumnMapOptions", "drishti-combobox": "ComboboxOptions", "drishti-date": "DatePickerOptions",
    "drishti-date-range": "DateRangeOptions", "drishti-datetime": "DateTimePickerOptions", "drishti-designer-shell": "ShellOptions",
    "drishti-file-drop": "FileDropOptions", "drishti-filter-bar": "FilterBarOptions", "drishti-form": "FormOptions", "drishti-graph": "GraphOptions",   # keys: custom element tags
    "drishti-grid": "GridViewOptions", "drishti-inspector": "InspectorOptions", "drishti-layout-canvas": "LayoutCanvasOptions",   # keys: custom element tags
    "drishti-multiselect": "MultiSelectOptions", "drishti-nav-list": "NavListOptions", "drishti-outline": "drishti-tree-core:OutlineOptions",
    "drishti-select": "SelectOptions", "drishti-sequence": "SequenceOptions", "drishti-spans": "SpansOptions", "drishti-spans-compare": "CompareOptions",
    "drishti-split": "SplitPaneOptions", "drishti-switch": "SwitchOptions", "drishti-tabs": "TabsOptions", "drishti-threads": "ThreadsOptions",
    "drishti-time": "TimePickerOptions", "drishti-tree": "TreeOptions", "drishti-tree-picker": "TreePickerOptions", "drishti-turn": "TurnOptions",   # keys: custom element tags
    "drishti-yaml-pane": "YamlPaneOptions", "elements-shell": "PageShellOptions", "elements-view": "PaintOptions",
    "drishti-accordion": "AccordionOptions", "drishti-masked": "MaskedInputOptions", "drishti-number": "NumberInputOptions",   # drishti-inputs-more
    "drishti-slider": "SliderOptions", "drishti-tags": "TagsInputOptions", "drishti-wizard": "WizardOptions",
    "drishti-progress": "ProgressOptions", "drishti-bulk-bar": "BulkBarOptions", "drishti-upload-list": "UploadListOptions",   # drishti-inputs-runs
}
#: a property typed otherwise: a typedef of the element's library (a bare name) or a TypeScript type of plain words
PROPERTY_TYPES = {"disabled": "boolean", ("drishti-inert", "text"): "string", ("drishti-graph", "data"): "GraphData",   # keys: custom element tags
                  ("drishti-chart", "spec"): "ChartSpec", ("elements-view", "controls"): "string | null",   # keys: custom element tags
                  ("drishti-button", "value"): "boolean", ("drishti-code-diff", "value"): "string", ("drishti-code-diff", "options"): "Record<string, unknown>",   # keys: custom element tags
                  ("drishti-file-drop", "value"): "null", ("drishti-filter-bar", "value"): "FilterBarValue", ("drishti-split", "value"): "number[]",   # keys: custom element tags
                  ("drishti-palette", "options"): "Record<string, unknown>", ("elements-view", "viewModel"): "Record<string, unknown>",   # keys: custom element tags
                  ("drishti-progress", "value"): "Array<Record<string, unknown>>",   # keys: custom element tags
                  ("drishti-bulk-bar", "value"): "Array<{ key: string; values: Record<string, unknown>; version?: unknown }>",   # keys: custom element tags
                  ("drishti-upload-list", "value"): "Array<{ handle: string; name: string; bytes: number; mediaType: string; checks: Array<{ name: string; ok: boolean; words: string }> }>",   # keys: custom element tags
                  ("drishti-python-runner", "args"): "Record<string, unknown>", ("drishti-python-runner", "host"): "Record<string, unknown>",   # keys: custom element tags
                  ("drishti-python-runner", "runner"): "Record<string, unknown>"}   # keys: custom element tags
#: the properties left unknown, each because its library has no typedef for it (none today)
UNTYPED: dict = {}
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
        details = {n: d["detail"] for n, d in (e.get("event_docs") or {}).items() if d.get("detail") and "<" not in n}
        out.append({"tag": e["tag"], "name": component_name(e["tag"]), "library": e["library"], "attributes": attrs, "properties": props,
                    "methods": list(e["methods"]), "events": list(e["events"]), "details": details})
    return out


def _list(items: list[str]) -> str:
    return "[" + ", ".join(f"'{i}'" for i in items) + "]"


def table_js(rs: list[dict]) -> str:
    lines = [HEADER + GENERATED.rstrip("\n"),
             "/* The contract of every Elements custom element as the kits read it: the same reading of the code as docs/WEB_COMPONENTS.md. */", "",
             "/**", " * One row per custom element, by tag.", " * @type {Array<KitElement>}", " */", "export const KIT_ELEMENTS = Object.freeze(["]
    # the attribute list most input elements share is written once (each row still gets its own array, as before)
    counts: dict[tuple, int] = {}
    for r in rs:
        counts[tuple(r["attributes"])] = counts.get(tuple(r["attributes"]), 0) + 1
    shared = max(counts, key=lambda k: (counts[k], len(k))) if counts else ()
    if counts.get(shared, 0) > 1 and shared:
        lines[-5:-5] = ["/** @private the attributes most input elements read, written once */", f"const SHARED_ATTRIBUTES = {_list(list(shared))};", ""]
    for r in rs:
        attrs = "[...SHARED_ATTRIBUTES]" if counts.get(shared, 0) > 1 and shared and tuple(r["attributes"]) == shared else _list(r["attributes"])
        lines.append(f"  Object.freeze({{ tag: '{r['tag']}', name: '{r['name']}', library: '{r['library']}', attributes: {attrs}, "
                     f"properties: {_list(r['properties'])}, methods: {_list(r['methods'])}, events: {_list(r['events'])} }}),")
    lines[-1] = lines[-1].rstrip(",")
    lines.append("]);")
    return "\n".join(lines) + "\n"


def _classes(lib: str) -> set[str]:
    return {n for f in sorted((ROOT / "elements" / lib / "src").glob("*.js")) for n in re.findall(r"^export class (\w+)", f.read_text(encoding="utf-8"), re.M)}


def _public(lib: str, name: str) -> bool:
    """Whether the library's package declarations give the class out (the reference's reading of what its entry exports)."""
    sys.path.insert(0, str(ROOT / "tools" / "docs"))
    import elements_api                                                     # noqa: E402
    entry = json.loads((ROOT / "elements" / lib / "drishti_library.json").read_text(encoding="utf-8"))["entry"]
    return name in {n for n, _ in elements_api.exports_of((ROOT / "elements" / lib / entry).resolve())}


def detail_ts(lib: str, t: str, named) -> str:
    """An event's detail type (the JSDoc of its @fires) as TypeScript. A typedef or class, of the element's library or of another
    (``drishti-x:Name``, ``import('…/drishti-x/src/…').Name``), is imported from that library; one that cannot be read fails."""
    if t in ("void", "null"):
        return "null"
    of: dict[str, str] = {}

    def imported(m):
        found = re.search(r"(drishti-[a-z-]+)/", m.group(1))
        of[m.group(2)] = found.group(1) if found else lib
        return m.group(2)
    t = re.sub(r"import\(\s*['\"]([^'\"]+)['\"]\s*\)\.(\w+)", imported, t)
    sys.path.insert(0, str(ROOT / "tools" / "elements"))
    import dts                                                             # the one JSDoc to TypeScript translator (it imports the reference)
    t = re.sub(r"(drishti-[a-z-]+):([A-Z]\w*)", lambda m: of.setdefault(m.group(2), m.group(1)) and m.group(2), t)
    problems: list[str] = []
    out = dts.ts_type(t, lambda n: named(of.get(n, lib), n), problems)
    if problems:
        raise ValueError(f"kits.py: {lib}: a @fires type cannot be read: {problems}")
    return out


def element_types(rs: list[dict]) -> str:
    types, imports = property_types(rs)
    cache: dict[str, dict] = {}

    def named(lib: str, name: str) -> str:
        if name not in cache.setdefault(lib, _typedefs(lib)) and name not in _classes(lib):
            raise ValueError(f"kits.py: {lib} has no typedef or class {name} (an @fires type)")
        if name in _classes(lib) and not _public(lib, name):
            return "object"                                     # a class its library keeps to itself
        imports.setdefault(lib, set()).add(name)
        return name
    body = []
    for r in rs:
        if r.get("details"):                                    # the detail type of each event its @element block types (@fires event {Type})
            body.append(f"/** The detail of each event of <{r['tag']}> that its library types. */")
            body.append(f"export interface {r['name']}Events {{")
            body += [f"  '{n}': {detail_ts(r['library'], t, named)};" for n, t in r["details"].items()]
            body.append("}")
            body.append("")
        body.append(f"/** <{r['tag']}> of {r['library']}. */")
        body.append(f"export interface {r['name']}Element extends HTMLElement {{")
        body += [f"  {p}: {types[(r['tag'], p)]};" for p in r["properties"]]
        body += [f"  {m}(...args: unknown[]): unknown;" for m in r["methods"] if m not in HTML_ELEMENT_METHODS]
        body.append("}")
        body.append("")
    out = [HEADER + GENERATED.rstrip("\n"), "/* Each Elements custom element's interface (its properties and methods, from the contract) and its entry in",
           "   HTMLElementTagNameMap. A property's type is its library's own typedef; unknown only where the library has none. */"]
    out += [f"import type {{ {', '.join(sorted(n))} }} from '@drishti/elements/{short(lib)}';" for lib, n in sorted(imports.items())]
    out += ["", "/** A kit handler: called with the event's detail and the event. */",
            "export type KitHandler<D = unknown> = { bivarianceHack(detail: D, event: CustomEvent<D>): void }['bivarianceHack'];", ""] + body
    out.append("declare global {")
    out.append("  interface HTMLElementTagNameMap {")
    out += [f"    '{r['tag']}': {r['name']}Element;   // the custom element <{r['tag']}>" for r in rs]
    out += ["  }", "}", ""]
    return "\n".join(out)


def _handlers(r: dict) -> list[str]:
    return list(_typed_handlers(r))


def _typed_handlers(r: dict) -> dict[str, str]:
    """on<Name> -> its KitHandler type (``KitHandler<SelectEvents['drishti:change']>`` where the library types the event's detail)."""
    seen: dict[str, str] = {}
    for e in r["events"]:
        if "<" in e:
            continue
        n = camel(re.sub(r"^[a-z-]+:", "", e))
        h = "on" + n[:1].upper() + n[1:]
        if h not in seen:
            seen[h] = f"KitHandler<{r['name']}Events['{e}']>" if e in r.get("details", {}) else "KitHandler"
    return seen


def _events_names(rs: list[dict]) -> str:
    """The Events interfaces a kit's types import (", AEvents, BEvents" or "")."""
    return "".join(f", {r['name']}Events" for r in rs if r.get("details"))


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

HEADER_MENU_TYPES = [
    "/** The column a heading belongs to: its definition, as the grid holds it. */",
    "export interface KitHeaderColumn { id: string; field: string; header: string; type: string; [name: string]: unknown }",
    "/** The props a heading component gets: the heading's words, its column and the column's sort. */",
    "export interface KitHeaderProps { label: string; column: KitHeaderColumn; sort: 'asc' | 'desc' | null }",
    "/** What the grid gives a column's headerRenderer. */",
    "export interface KitHeaderContext { label: string; column: KitHeaderColumn; sort: 'asc' | 'desc' | null; doc: Document }",
    "/** A column's headerRenderer, as the grid's options take it. */",
    "export type KitHeaderRenderer = { bivarianceHack(ctx: KitHeaderContext): Node }['bivarianceHack'];",
    "/** What a menu item's callbacks get: the column menu's {column, header}, the cell menu's {row, rowId, column, at}. */",
    "export interface KitMenuContext { column: string; header?: string; row?: number; rowId?: unknown; at?: { x: number; y: number } }",
    "/** One of the host's menu items: run is the action; disabled and visible a value or a function of the menu's context; items a submenu. */",
    "export interface KitMenuItem {",
    "  label?: string; icon?: string; key?: string; why?: string; sep?: boolean;",
    "  run?(ctx: KitMenuContext): void;",
    "  disabled?: boolean | ((ctx: KitMenuContext) => boolean);",
    "  visible?: boolean | ((ctx: KitMenuContext) => boolean);",
    "  items?: KitMenuItem[];",
    "}",
    "/** The host's items of the column menu and the cell menu. */",
    "export interface KitMenuItems { column?: KitMenuItem[]; cell?: KitMenuItem[] }",
    "/** The grid's menuItems option: the items, read again each time a menu opens. */",
    "export interface KitHostMenu { readonly column: KitMenuItem[]; readonly cell: KitMenuItem[] }",
    "",
]

ATTR = "string | number | boolean | null"
KIT_PROPS = {"className", "style", "id", "children", "role", "title", "hidden", "tabIndex", "lang", "dir", "slot"}


def react_types(rs: list[dict]) -> str:
    out = [HEADER + GENERATED.rstrip("\n"),
           "/* The React kit: reactKit(React) gives a component per custom element. React is the application's own (a peer): these types read its types. */",
           "import type * as React from 'react';",
           "import type { KitHandler, " + ", ".join(r["name"] + "Element" for r in rs) + _events_names(rs) + " } from './drishti_kits-elements.js';", "",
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
        out += [f"  {h}?: {t};" for h, t in _typed_handlers(r).items()]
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
            "export declare function reactCellEditor(react: typeof React, dom: KitReactDom, component: React.ComponentType<KitEditorProps>): KitEditorFactory;", ""] + HEADER_MENU_TYPES + [
            "/** A grid column's headerRenderer drawing a React component in the place of the heading's words. */",
            "export declare function reactHeaderRenderer(react: typeof React, dom: Pick<KitReactDom, 'createRoot'>, component: React.ComponentType<KitHeaderProps>): KitHeaderRenderer;",
            "/** A hook: the grid's menuItems option from the component's items, read again each time a menu opens (the same object across renders). */",
            "export declare function useHostMenu(react: typeof React, items: KitMenuItems): KitHostMenu;", ""]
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
            "export declare function vueCellEditor(vue: typeof Vue, component: Vue.Component, opts?: KitVueCellOptions): KitEditorFactory;", ""] + HEADER_MENU_TYPES + [
            "/** A grid column's headerRenderer drawing a Vue component in the place of the heading's words. */",
            "export declare function vueHeaderRenderer(vue: typeof Vue, component: Vue.Component, opts?: KitVueCellOptions): KitHeaderRenderer;",
            "/** The grid's menuItems option from a ref, a reactive object or a getter of the items, read again each time a menu opens. */",
            "export declare function vueHostMenu(vue: typeof Vue, source: Vue.MaybeRefOrGetter<KitMenuItems>): KitHostMenu;", ""]
    return "\n".join(out)


def _inputs(r: dict) -> list[str]:
    """A typed directive's or Svelte component's attribute and property names (camelCase attributes; not the plain HTML ones of KIT_PROPS)."""
    out = [camel(a) for a in r["attributes"] if camel(a) not in KIT_PROPS]
    return out + [p for p in r["properties"] if p not in out]


def _outputs(r: dict) -> list[tuple[str, str]]:
    """(output name, DOM event) of each event of the element: drishti and the event's name (drishti:change: drishtiChange)."""
    out = []
    for e in r["events"]:
        if "<" not in e:
            n = camel(re.sub(r"^[a-z-]+:", "", e))
            name = "drishti" + n[:1].upper() + n[1:]
            if name not in [o for o, _ in out]:
                out.append((name, e))
    return out


def _js_list(items: list[str]) -> str:
    return "[" + ", ".join(f"'{i}'" for i in items) + "]"


def angular_js(rs: list[dict]) -> str:
    v = ANGULAR_DECLARED
    out = [HEADER + GENERATED.rstrip("\n"),
           "/* The Angular kit: a typed standalone directive per Elements custom element, its selector the tag, so a template binds the element's",
           "   attributes and properties as inputs and its events as outputs: <drishti-grid [options]=\"options\" (drishtiReady)=\"ready($event)\">. Written in",
           "   Angular's partial-declaration form (the form Angular libraries ship), which the application's Angular build links with its own Angular:",
           "   Angular is a peer, never shipped. Each directive binds through KitDirective (the one binding, bindElement). */",
           "import * as i0 from '@angular/core';", "import { KitDirective } from './drishti_kits-directive.js';", "",
           "export { KitDirective, angularOutputName, angularHeaderRenderer, angularHostMenu } from './drishti_kits-directive.js';", ""]
    for r in rs:
        ins, outs = _inputs(r), _outputs(r)
        inputs = ", ".join(f'{i}: "{i}"' for i in ins + ["handlers"])
        outputs = ", ".join(f'{o}: "{o}"' for o, _ in outs)
        export_as = r["name"][:1].lower() + r["name"][1:]
        out.append(f"/** <{r['tag']}> of {r['library']} as an Angular standalone directive (exportAs {export_as}). */")
        out.append(f"export class {r['name']} extends KitDirective {{")
        out.append("  constructor() {")
        out.append(f"    super(i0.inject(i0.ElementRef), i0.inject(i0.NgZone), '{r['tag']}', {_js_list(ins)}, "
                   + "{ " + ", ".join(f"{o}: '{e}'" for o, e in outs) + " });")
        out += [f"    /** @type {{*}} the output of {e} */\n    this.{o} = new i0.EventEmitter();" for o, e in outs]
        out.append("  }")
        out.append(f'  static {{ this.\u0275fac = i0.\u0275\u0275ngDeclareFactory({{ minVersion: "12.0.0", version: "{v}", ngImport: i0, type: {r["name"]}, deps: [], '
                   'target: i0.\u0275\u0275FactoryTarget.Directive }); }')
        out.append(f'  static {{ this.\u0275dir = i0.\u0275\u0275ngDeclareDirective({{ minVersion: "14.0.0", version: "{v}", type: {r["name"]}, isStandalone: true, '
                   f'selector: "{r["tag"]}", inputs: {{ {inputs} }}, outputs: {{ {outputs} }}, exportAs: ["{export_as}"], usesOnChanges: true, ngImport: i0 }}); }}')
        out.append("}")
        out.append("")
    out.append("/** Every typed directive, for a standalone component's imports: imports: [DRISHTI_ELEMENTS]. */")
    out.append("export const DRISHTI_ELEMENTS = Object.freeze([" + ", ".join(r["name"] for r in rs) + "]);")
    return "\n".join(out) + "\n"


def angular_types(rs: list[dict]) -> str:
    out = [HEADER + GENERATED.rstrip("\n"),
           "/* The Angular kit's types: each directive's inputs (the element's attributes and properties, with its library's own types), its outputs and",
           "   Angular's declarations, so an application with strict templates checks every binding. Angular is the application's own (a peer). */",
           "import * as i0 from '@angular/core';", "import type { EventEmitter, OnChanges, OnDestroy, OnInit } from '@angular/core';",
           "import type { KitHandler, " + ", ".join(r["name"] + "Element" for r in rs) + _events_names(rs) + " } from './drishti_kits-elements.js';", "",
           "export type { KitHandler } from './drishti_kits-elements.js';", "",
           "/** Handlers of DOM events that are not the element's own: on<Name> listens to drishti:<kebab-name> (onCellClicked: drishti:cell-clicked). */",
           "export type KitHandlers = { [handler: `on${Capitalize<string>}`]: KitHandler | undefined };", "",
           "/** The shared part of every typed directive: the element, the other handlers, and Angular's hooks. */",
           "export declare abstract class KitDirective<E extends HTMLElement = HTMLElement> implements OnInit, OnChanges, OnDestroy {",
           "  /** The element itself. */", "  readonly element: E;",
           "  /** Handlers of DOM events that are not the element's own, each run in Angular's zone. */", "  handlers?: KitHandlers;",
           "  ngOnInit(): void;", "  ngOnChanges(): void;", "  ngOnDestroy(): void;", "}", "",
           "/** The output name a directive gives a DOM event (drishti:change: drishtiChange). */",
           "export declare function angularOutputName(event: string): string;", ""] + HEADER_MENU_TYPES + [
           "/** What angularHeaderRenderer needs of the application: its ApplicationRef (the injector, change detection) and its NgZone. */",
           "export interface KitAngularHeaderOptions { appRef?: i0.ApplicationRef; environmentInjector?: i0.EnvironmentInjector; zone?: i0.NgZone }",
           "/** A grid column's headerRenderer drawing a standalone component (its inputs label, column, sort) in the place of the heading's words. */",
           "export declare function angularHeaderRenderer(ng: { createComponent: typeof i0.createComponent; reflectComponentType?: typeof i0.reflectComponentType },",
           "  component: i0.Type<unknown>, opts: KitAngularHeaderOptions): KitHeaderRenderer;",
           "/** The grid's menuItems option from the items, read again each time a menu opens, each callback run in Angular's zone. */",
           "export declare function angularHostMenu(zone: Pick<i0.NgZone, 'run'>, source: KitMenuItems | (() => KitMenuItems)): KitHostMenu;", ""]
    for r in rs:
        ins, outs = _inputs(r), _outputs(r)
        attrs = {camel(a) for a in r["attributes"]}
        export_as = r["name"][:1].lower() + r["name"][1:]
        out.append(f"/** <{r['tag']}> of {r['library']} as an Angular standalone directive. */")
        out.append(f"export declare class {r['name']} extends KitDirective<{r['name']}Element> {{")
        out += [f"  {i}?: {ATTR};" if i in attrs else f"  {i}?: {r['name']}Element['{i}'];" for i in ins]
        out += [f"  /** {e} */\n  readonly {o}: EventEmitter<" + (f"{r['name']}Events['{e}']" if e in r.get("details", {}) else "unknown") + ">;" for o, e in outs]
        imap = " ".join(f'"{i}": {{ "alias": "{i}"; "required": false; }};' for i in ins + ["handlers"])
        omap = " ".join(f'"{o}": "{o}";' for o, _ in outs)
        out.append(f"  static \u0275fac: i0.\u0275\u0275FactoryDeclaration<{r['name']}, never>;")
        out.append(f'  static \u0275dir: i0.\u0275\u0275DirectiveDeclaration<{r["name"]}, "{r["tag"]}", ["{export_as}"], {{ {imap} }}, {{ {omap} }}, never, never, true, never>;')
        out.append("}")
        out.append("")
    out.append("/** Every typed directive, for a standalone component's imports: imports: [DRISHTI_ELEMENTS]. */")
    out.append("export declare const DRISHTI_ELEMENTS: readonly [" + ", ".join(f"typeof {r['name']}" for r in rs) + "];")
    return "\n".join(out) + "\n"


def svelte_component(r: dict) -> str:
    head = HEADER.replace("/*\n", "<!--\n", 1).replace("\n */\n", "\n-->\n").replace("\n * ", "\n  ").replace("\n *\n", "\n\n")
    return (head + "<!-- Generated by tools/elements/custom_elements.py --write from the code (tools/elements/kits.py). Do not edit by hand. -->\n"
            f"<!-- <{r['tag']}> of {r['library']} as a Svelte 5 component: its props are the element's attributes (camelCase) and properties, on<Name>\n"
            "     handlers and class; bind:element gives the element. It draws the tag with its attributes (in the server's markup too) and binds the\n"
            "     rest through the kit's one action. -->\n"
            "<script>\n"
            "  import { elementAction, svelteValues, svelteMarkup } from './drishti_index.js';\n\n"
            "  let { children, element = $bindable(null), ...props } = $props();\n"
            "  const values = $derived(svelteValues(props));\n"
            "</script>\n\n"
            f"<{r['tag']} bind:this={{element}} {{...svelteMarkup('{r['tag']}', values)}} use:elementAction={{values}}>{{@render children?.()}}</{r['tag']}>\n")


def svelte_js(rs: list[dict]) -> str:
    out = [HEADER + GENERATED.rstrip("\n"),
           "/* The Svelte kit: a Svelte 5 component per Elements custom element (drishti_kits-svelte-<tag>.svelte, compiled by the application's own",
           "   Svelte: a peer, never shipped). Svelte 4 binds a tag with elementAction of @drishti/elements/kits. */"]
    out += [f"export {{ default as {r['name']} }} from './{SVELTE_COMPONENT.format(tag=r['tag'])}';" for r in rs]
    out.append("export { svelteHeaderRenderer, hostMenu } from './drishti_index.js';")
    return "\n".join(out) + "\n"


def svelte_types(rs: list[dict]) -> str:
    out = [HEADER + GENERATED.rstrip("\n"),
           "/* The Svelte kit's types: each component's props (the element's attributes and properties, with its library's own types) and its handlers.",
           "   Svelte is the application's own (a peer): these types read its types. */",
           "import type { Component, Snippet } from 'svelte';",
           "import type { KitHandler, " + ", ".join(r["name"] + "Element" for r in rs) + _events_names(rs) + " } from './drishti_kits-elements.js';", "",
           "export type { KitHandler } from './drishti_kits-elements.js';", "",
           "/** What every component takes besides the element's own attributes, properties and events. */",
           "export interface KitSvelteProps {",
           "  class?: string;", "  style?: string;", "  id?: string;", "  children?: Snippet;", "  role?: string;", "  title?: string;", "  hidden?: boolean;",
           "  tabIndex?: number;", "  lang?: string;", "  dir?: string;", "  slot?: string;",
           f"  [data: `data-${{string}}`]: {ATTR} | undefined;", f"  [aria: `aria-${{string}}`]: {ATTR} | undefined;",
           "  /** Any other on<Name> handler listens to the DOM event drishti:<kebab-name> (onCellClicked: drishti:cell-clicked). */",
           "  [handler: `on${Capitalize<string>}`]: KitHandler | undefined;", "}", ""] + HEADER_MENU_TYPES + [
           "/** A grid column's headerRenderer drawing a Svelte 5 component in the place of the heading's words. */",
           "export declare function svelteHeaderRenderer(svelte: { mount: typeof import('svelte').mount; unmount: typeof import('svelte').unmount },",
           "  component: Component<KitHeaderProps>): KitHeaderRenderer;",
           "/** The grid's menuItems option from the items, read again each time a menu opens ($state read anew). */",
           "export declare function hostMenu(source: KitMenuItems | (() => KitMenuItems), call?: <R>(fn: () => R) => R): KitHostMenu;", ""]
    for r in rs:
        out.append(f"/** The props of <{r['tag']}> ({r['library']}); bind:element gives the element. */")
        out.append(f"export interface {r['name']}SvelteProps extends KitSvelteProps {{")
        out.append(f"  element?: {r['name']}Element | null;")
        out += [f"  {camel(a)}?: {ATTR};" for a in r["attributes"] if camel(a) not in KIT_PROPS]
        out += [f"  {p}?: {r['name']}Element['{p}'];" for p in r["properties"]]
        out += [f"  {h}?: {t};" for h, t in _typed_handlers(r).items()]
        out.append("}")
        out.append(f"export declare const {r['name']}: Component<{r['name']}SvelteProps, {{}}, 'element'>;")
        out.append("")
    return "\n".join(out)


def files(els: list[dict]) -> dict[Path, str]:
    rs = rows(els)
    out = {TABLE: table_js(rs), ELEMENT_TYPES: element_types(rs), REACT_TYPES: react_types(rs), VUE_TYPES: vue_types(rs),
           ANGULAR: angular_js(rs), ANGULAR_TYPES: angular_types(rs), SVELTE: svelte_js(rs), SVELTE_TYPES: svelte_types(rs)}
    out.update({KITS / SVELTE_COMPONENT.format(tag=r["tag"]): svelte_component(r) for r in rs})
    return out


def _orphans(made: dict[Path, str]) -> list[Path]:
    """Svelte components of elements the code no longer has."""
    return [p for p in sorted(KITS.glob(SVELTE_COMPONENT.format(tag="*"))) if p not in made]


def write(els: list[dict]) -> list[Path]:
    out = files(els)
    for p, text in out.items():
        p.write_text(text, encoding="utf-8")
    for p in _orphans(out):
        p.unlink()
    return list(out)


def stale(els: list[dict]) -> list[Path]:
    made = files(els)
    return [p for p, text in made.items() if not p.is_file() or p.read_text(encoding="utf-8") != text] + _orphans(made)
