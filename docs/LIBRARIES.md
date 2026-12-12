<!--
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

# The libraries of Drishti Elements 3.9.0

Generated from the libraries' manifests (`elements/<library>/drishti_library.json`) by `python3 tools/docs/elements_api.py`; do not edit. Elements is **63 libraries** and 9 old names (each old name is a generated pack of the libraries that replaced it, removed in 3.9.0). A library requires only libraries of a lower layer, so there are 9 layers (0 to 8). A page loads only what it names and what those require; the sizes are the bundles' bytes. How to pick libraries, pack them and move off the old names is in [USING.md](USING.md); the rules every library keeps are in [DESIGN.md](DESIGN.md#2-the-libraries); each library's API is on its page under [`api/`](api/).

## Foundation

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-kernel`](api/drishti-kernel.md) | 0 | 103,612 | The kernel: base path, DOM maker, events, theme tokens, dialogs and toasts, the loader and the registry; imports no library | nothing |
| [`drishti-icons`](api/drishti-icons.md) | 1 | 182,282 | The icon library | `kernel` |
| [`drishti-keys`](api/drishti-keys.md) | 1 | 12,218 | The key registry and key maps (Drishti.GridKeys) | `kernel` |
| [`drishti-resize`](api/drishti-resize.md) | 1 | 19,463 | Resize handles for panels and tables | `kernel` |
| [`drishti-values`](api/drishti-values.md) | 1 | 64,708 | Number and date formats, parsing, CSV, the filter model, chips, aggregation, restricted values, states, the as-of value | `kernel` |
| [`drishti-app`](api/drishti-app.md) | 2 | 72,266 | The application shell, command line and palette, dock, as-of control, API client, route state, selection chip, tour | `kernel`, `values`, `keys`, `resize` |
| [`drishti-visual`](api/drishti-visual.md) | 2 | 20,902 | Tone and ramp colours, sparkline, Explain's drawing, the figure tile | `kernel`, `values` |

## Chart

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-chart-core`](api/drishti-chart-core.md) | 3 | 147,100 | The chart spec over ECharts: the axis kinds and the map, Explain, the studio, export, &lt;drishti-chart&gt; | `kernel`, `values`, `visual`, `inputs-core` |
| [`drishti-chart-panels`](api/drishti-chart-panels.md) | 3 | 39,737 | The painter's charts: panelOption and PanelCharts | `kernel`, `values`, `visual` |
| [`drishti-chart-kinds`](api/drishti-chart-kinds.md) | 4 | 38,152 | Pie, donut, gauge, treemap, sankey, radar, violin, ridgeline, curve, density, lollipop, 3D trace, segmented, matrix, calendar | `kernel`, `chart-core` |
| [`drishti-chart-report`](api/drishti-chart-report.md) | 4 | 78,492 | A report page's charts, drawn from the server's answers (loaded on demand) | `kernel`, `values`, `chart-core` |
| [`drishti-chart-vega`](api/drishti-chart-vega.md) | 4 | 20,281 | Vega-Lite translated into the chart spec | `values`, `chart-core` |
| [`drishti-chart-maps`](api/drishti-chart-maps.md) | 5 | 37,362 | The chart's map kind and MapView (ranking and table modes) | `kernel`, `values`, `inputs-core`, `chart-core`, `maps` |

## Data

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-data-core`](api/drishti-data-core.md) | 2 | 60,513 | One data-source contract (memory, REST, server-side rows, Arrow, live), the Arrow client and the data worker | `kernel`, `values` |
| [`drishti-data-rdp`](api/drishti-data-rdp.md) | 3 | 52,681 | The Data Protocol client: rdpSource and its wire | `kernel`, `values`, `data-core` |

## Designer

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-designer`](api/drishti-designer.md) | 5 | 161,410 | The designer kit: layout canvas, palette, inspector, outline, YAML pane, undo and redo, the designer shell | `kernel`, `values`, `keys`, `inputs-core`, `inputs-forms`, `inputs-code`, `tree-core` |
| [`drishti-designer-graph`](api/drishti-designer-graph.md) | 6 | 56,343 | Designer graph canvas: nodes, typed ports, edges, keyboard connect, markers, minimap (a lazy part of drishti-designer) | `kernel`, `designer`, `graph-core` |

## Events

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-events-core`](api/drishti-events-core.md) | 2 | 94,341 | Events in the page and across tabs: topics, publish and subscribe, request and reply, streams | `kernel`, `values` |
| [`drishti-events-inspector`](api/drishti-events-inspector.md) | 3 | 18,160 | The events inspector on drishti-grid (loaded on demand) | `kernel`, `visual`, `events-core` |
| [`drishti-events-link`](api/drishti-events-link.md) | 3 | 107,869 | Events with a server: connection, outbox, sequence, transports, status, the shared hub | `kernel`, `values`, `events-core` |
| [`drishti-events-mock`](api/drishti-events-mock.md) | 4 | 22,872 | The events mock server and MockTabs (loaded on demand) | `kernel`, `events-core`, `events-link` |

## Graph

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-graph-core`](api/drishti-graph-core.md) | 3 | 164,229 | Networks on a canvas for thousands of nodes: layouts, paths, groups, selection, an adjacency table, graph diff | `kernel`, `values`, `visual`, `inputs-core` |
| [`drishti-graph-table`](api/drishti-graph-table.md) | 6 | 11,164 | The graph's tables on drishti-grid, added to the graph through graph.panel | `kernel`, `graph-core`, `grid-model`, `grid-view` |

## Grid

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-grid-clipboard`](api/drishti-grid-clipboard.md) | 1 | 4,798 | HTML table copy and paste of a grid (a lazy part) | `kernel` |
| [`drishti-grid-fill`](api/drishti-grid-fill.md) | 1 | 12,785 | Fill handle of a grid (a lazy part) | `kernel` |
| [`drishti-grid-groups`](api/drishti-grid-groups.md) | 1 | 3,252 | Sticky group rows of a grouped grid (a lazy part) | `kernel` |
| [`drishti-grid-model`](api/drishti-grid-model.md) | 2 | 190,728 | The grid's engine with no look: columns, row models, pivot, wells, selection, viewport, export | `kernel`, `keys`, `values` |
| [`drishti-grid-columnar`](api/drishti-grid-columnar.md) | 3 | 18,600 | A grid row model with no object per row: typed-array columns, dictionary-encoded text | `kernel`, `values`, `grid-model`, `data-core` |
| [`drishti-grid-export`](api/drishti-grid-export.md) | 3 | 21,154 | Workbook and CSV export II: styles, merged headings, formulas, several sheets, deflate (a lazy part) | `kernel`, `values`, `grid-model` |
| [`drishti-grid-server`](api/drishti-grid-server.md) | 3 | 16,950 | Server-side rows as frame slices with full or partial levels, select-all as all-except, transactions | `kernel`, `values`, `grid-model`, `data-core` |
| [`drishti-grid-window`](api/drishti-grid-window.md) | 3 | 13,554 | The window row model for live sets and the pager over any row model | `kernel`, `values`, `grid-model` |
| [`drishti-grid-view`](api/drishti-grid-view.md) | 5 | 231,343 | Grid and &lt;drishti-grid&gt;: layouts, densities, menus, wells UI, editors, cell drawings | `kernel`, `values`, `visual`, `inputs-core`, `inputs-forms`, `grid-model`, `inputs-dates`, `inputs-code` |
| [`drishti-grid-ag`](api/drishti-grid-ag.md) | 6 | 81,660 | An AG Grid-style adapter over the grid | `kernel`, `grid-model`, `grid-view` |
| [`drishti-grid-live`](api/drishti-grid-live.md) | 6 | 80,705 | A live table: live rows, the record panel and live editing | `kernel`, `values`, `inputs-core`, `inputs-forms`, `grid-model`, `grid-view`, `grid-window` |

## Inputs

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-inputs-core`](api/drishti-inputs-core.md) | 2 | 114,584 | Buttons, switch, select, multi-select, combobox, tree picker, tabs, split pane, lists: the everyday controls | `kernel`, `values` |
| [`drishti-inputs-code`](api/drishti-inputs-code.md) | 3 | 52,608 | The code editor and diff over CodeMirror | `kernel`, `inputs-core` |
| [`drishti-inputs-dates`](api/drishti-inputs-dates.md) | 3 | 52,100 | Date, date-range, time and date-time pickers with holiday calendars | `kernel`, `values`, `inputs-core` |
| [`drishti-inputs-filters`](api/drishti-inputs-filters.md) | 4 | 28,504 | The filter bar, the query builder and the what-if controls | `kernel`, `values`, `inputs-core`, `inputs-dates` |
| [`drishti-inputs-forms`](api/drishti-inputs-forms.md) | 4 | 94,049 | Forms from a schema, the guarded action, column mapping, a page's own fields upgraded | `kernel`, `values`, `inputs-core`, `inputs-dates`, `inputs-code` |
| [`drishti-inputs-approval`](api/drishti-inputs-approval.md) | 5 | 26,079 | The approval panel | `kernel`, `keys`, `values`, `inputs-core`, `inputs-code`, `inputs-forms` |

## Linked

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-linked`](api/drishti-linked.md) | 3 | 67,843 | The page frame, selection contexts, the re-ask coordinator, the page clock, the answer marks and their pills (a linked painter for views) | `kernel`, `values`, `data-core` |
| [`drishti-linked-brush`](api/drishti-linked-brush.md) | 4 | 30,654 | Brushing of linked panels (a lazy part of drishti-linked) | `kernel`, `linked` |
| [`drishti-linked-chips`](api/drishti-linked-chips.md) | 4 | 22,534 | Chip strip and panel badges of linked pages (a lazy part of drishti-linked) | `kernel`, `linked` |
| [`drishti-linked-live`](api/drishti-linked-live.md) | 4 | 20,245 | Live-delta adapter, incremental live chart, frame consumers and link state of linked pages (a lazy part of drishti-linked) | `kernel`, `linked` |

## Maps

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-maps`](api/drishti-maps.md) | 4 | 50,659 | Map projections, the world's regions, the shape loader and the map helper | `kernel`, `visual`, `chart-panels` |

## Modules

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-modules`](api/drishti-modules.md) | 1 | 33,039 | Module switcher, My modules cards, admin tabs, drawer and node strip, first-run setup, the unavailable state | `kernel` |

## Tables

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-tables`](api/drishti-tables.md) | 3 | 50,100 | A page's own tables, sorted, filtered and selected, and the plain renderer | `kernel`, `values`, `inputs-core` |

## Tree

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-tree-decomposition`](api/drishti-tree-decomposition.md) | 2 | 11,710 | The decomposition tree | `kernel`, `values` |
| [`drishti-tree-core`](api/drishti-tree-core.md) | 3 | 94,679 | Hierarchies as an org chart, a sunburst or an icicle, with measures, an edit mode and the outline of an authoring screen | `kernel`, `values`, `visual`, `inputs-core` |
| [`drishti-tree-spans`](api/drishti-tree-spans.md) | 4 | 38,803 | Spans: a trace, a Gantt chart and a timeline of one shared time axis | `kernel`, `values`, `visual`, `tree-core` |
| [`drishti-tree-sequence`](api/drishti-tree-sequence.md) | 5 | 41,702 | Sequence diagrams | `kernel`, `values`, `visual`, `tree-core`, `tree-spans` |
| [`drishti-tree-grid`](api/drishti-tree-grid.md) | 6 | 28,931 | The indented tree with measures, on the grid's tree data, and the table tree | `kernel`, `values`, `visual`, `tree-core`, `grid-view` |

## Views

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-views-spec`](api/drishti-views-spec.md) | 0 | 60,327 | The contract of views: schema, validator and builders (no DOM) | nothing |
| [`drishti-views-core`](api/drishti-views-core.md) | 3 | 208,029 | The painter: paint, frames and states of panels, layout, cells, state, patches, controls, forms, datasets, live, &lt;elements-view&gt;, the registry of kinds | `kernel`, `values`, `visual`, `views-spec` |
| [`drishti-views-board`](api/drishti-views-board.md) | 4 | 27,596 | Board: cards in columns and lanes | `kernel`, `values`, `visual`, `views-core` |
| [`drishti-views-dense`](api/drishti-views-dense.md) | 4 | 7,732 | Dense screens: tiles, a line or chips | `kernel`, `views-core` |
| [`drishti-views-kinds`](api/drishti-views-kinds.md) | 4 | 57,236 | The standard kinds: tables, charts, tabs, data kinds, page kinds | `kernel`, `values`, `views-core` |
| [`drishti-views-overlays`](api/drishti-views-overlays.md) | 4 | 27,068 | Overlays: dialogs, drawers, the form answer, menus | `kernel`, `views-core` |
| [`drishti-views-shell`](api/drishti-views-shell.md) | 4 | 47,624 | The page chrome: the Shell and &lt;elements-shell&gt; | `kernel`, `views-core` |
| [`drishti-views-threads`](api/drishti-views-threads.md) | 4 | 29,876 | Threads: a discussion over a dataset | `kernel`, `values`, `visual`, `views-core` |
| [`drishti-views-makers`](api/drishti-views-makers.md) | 5 | 64,652 | Makers: pivot, drill and the painters of the dataset and flow kinds | `kernel`, `values`, `views-core`, `views-kinds` |
| [`drishti-views-pages`](api/drishti-views-pages.md) | 5 | 23,312 | Page kinds: group, prose, image, alert, row actions and the submit bar | `kernel`, `values`, `views-core`, `views-kinds` |
| [`drishti-views-tabletools`](api/drishti-views-tabletools.md) | 5 | 10,217 | Table tools: the table as a tree, the column menu | `kernel`, `views-core`, `views-kinds` |

## Old names

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-core`](api/drishti-core.md) | 3 | 285,622 | Formats, theme tokens, the API client, events, accessibility, dialogs, toasts, the state kit, the command palette and the loader | `kernel`, `values`, `visual`, `keys`, `resize`, `app` |
| [`drishti-data`](api/drishti-data.md) | 4 | 112,454 | One data-source contract (memory, REST, server-side rows, Arrow, live) and the Arrow client | `core`, `data-core`, `data-rdp`, `kernel`, `values` |
| [`drishti-events`](api/drishti-events.md) | 4 | 201,473 | Events in the page, across tabs and with a server: topics, publish and subscribe, request and reply, streams | `core`, `events-core`, `events-link`, `kernel`, `values` |
| [`drishti-inputs`](api/drishti-inputs.md) | 5 | 336,099 | Date and range pickers, multi-select, combobox, forms from a schema, the filter bar, the code editor, the approval part | `core`, `inputs-core`, `inputs-dates`, `inputs-code`, `inputs-forms`, `inputs-filters`, `kernel`, `values` |
| [`drishti-views`](api/drishti-views.md) | 5 | 323,242 | Whole screens from a ViewModel: the specification and its validator, the painter and every kind (tables, dense screens, threads and board, select: multi), live frames, &lt;elements-view&gt;, the builders | `core`, `views-spec`, `views-core`, `views-kinds`, `kernel`, `values`, `visual` |
| [`drishti-chart`](api/drishti-chart.md) | 6 | 326,073 | One chart spec over ECharts: the general kinds, maps from the world to first-level regions, Explain, export | `core`, `inputs`, `visual`, `chart-core`, `chart-kinds`, `chart-panels`, `chart-vega`, `maps`, `chart-maps`, `kernel`, `values`, `inputs-core` |
| [`drishti-grid`](api/drishti-grid.md) | 7 | 641,200 | The grid and its pivot: virtual rows, tree data, ranges, editing, live sets, export, an AG Grid-style adapter | `core`, `kernel`, `values`, `inputs`, `chart`, `tables`, `grid-model`, `grid-window`, `grid-view`, `grid-ag`, `grid-live`, `visual`, `kernel`, `keys`, `values`, `inputs-core`, `inputs-forms`, `inputs-dates`, `inputs-code` |
| [`drishti-graph`](api/drishti-graph.md) | 8 | 175,025 | Networks on a canvas for thousands of nodes: layouts, paths, groups, selection, an adjacency table, graph diff | `core`, `inputs`, `grid`, `grid-model`, `grid-view`, `graph-core`, `graph-table`, `kernel`, `values`, `visual`, `inputs-core` |
| [`drishti-tree`](api/drishti-tree.md) | 8 | 170,343 | Hierarchies as a tree grid, an org chart, a sunburst or an icicle, with measures and an edit mode, and sequence diagrams | `core`, `inputs`, `grid`, `inputs-core`, `grid-view`, `tree-core`, `tree-grid`, `tree-spans`, `tree-decomposition`, `kernel`, `values`, `visual` |

## What a page pays

The libraries a page asks for, with everything they require (each once; the vendored engine is named, not counted). Measured from the bundles in this tree.

| A page that wants | Ask for | JavaScript | Libraries |
|---|---|---|---|
| Nothing but the kernel | `kernel` | 103,612 bytes | 1 |
| A grid | `grid-view` | 936,852 bytes | 10 |
| A grid with its AG Grid-style adapter and live rows | `grid-ag`, `grid-live` | 1,112,771 bytes | 13 |
| A chart | `chart-core` | 450,906 bytes + ECharts | 5 |
| An org chart | `tree-core` | 398,485 bytes | 5 |
| A network | `graph-core` | 468,035 bytes | 5 |
| A painted view of words and tables | `views-core`, `views-kinds` | 514,814 bytes | 6 |
| A painted view with chart panels | `views-core`, `views-kinds`, `chart-panels` | 554,551 bytes + ECharts | 7 |
| In-page events | `events-core` | 262,661 bytes | 3 |
| The designer | `designer` | 770,870 bytes | 10 |

## The registry: how a library reaches a feature it does not name

A library never imports a feature of a sibling by name: it *needs* a point (`views.part`) and the libraries that *provide* a name at that point answer it. `pack --with-uses` packs the providers of every point the packed libraries need.

| Point | Provided by | Needed by |
|---|---|---|
| `events.part` | [`drishti-events-inspector`](api/drishti-events-inspector.md): `inspector` | `events-core` |
| `graph.panel` | [`drishti-graph-table`](api/drishti-graph-table.md): `tables` | `graph-core` |
| `grid.band` | [`drishti-grid-groups`](api/drishti-grid-groups.md): `groups` | `grid-view` |
| `grid.clipboard` | [`drishti-grid-clipboard`](api/drishti-grid-clipboard.md): `html` | `grid-view` |
| `grid.export` | [`drishti-grid-export`](api/drishti-grid-export.md): `workbook` | `grid-model` |
| `grid.fill` | [`drishti-grid-fill`](api/drishti-grid-fill.md): `fill` | `grid-view` |
| `grid.rowModel` | [`drishti-grid-model`](api/drishti-grid-model.md): `client`, `server`; [`drishti-grid-columnar`](api/drishti-grid-columnar.md): `columnar`; [`drishti-grid-server`](api/drishti-grid-server.md): `server-blocks`; [`drishti-grid-window`](api/drishti-grid-window.md): `paged`, `window` | a host |
| `inputs.widget` | [`drishti-inputs-code`](api/drishti-inputs-code.md): `CodeEditor`; [`drishti-inputs-core`](api/drishti-inputs-core.md): `Select`; [`drishti-inputs-dates`](api/drishti-inputs-dates.md): `DatePicker` | a host |
| `linked.part` | [`drishti-linked-brush`](api/drishti-linked-brush.md): `brush`; [`drishti-linked-chips`](api/drishti-linked-chips.md): `chips`; [`drishti-linked-live`](api/drishti-linked-live.md): `live` | a host |
| `tree.layout` | [`drishti-tree-grid`](api/drishti-tree-grid.md): `grid` | `tree-core` |
| `tree.part` | [`drishti-tree-sequence`](api/drishti-tree-sequence.md): `sequence` | `views-core` |
| `views.part` | [`drishti-icons`](api/drishti-icons.md): `icons`; [`drishti-views-shell`](api/drishti-views-shell.md): `shell`; [`drishti-views-board`](api/drishti-views-board.md): `board`; [`drishti-views-dense`](api/drishti-views-dense.md): `dense`; [`drishti-views-makers`](api/drishti-views-makers.md): `makers`; [`drishti-views-overlays`](api/drishti-views-overlays.md): `overlays`; [`drishti-views-pages`](api/drishti-views-pages.md): `pages`; [`drishti-views-tabletools`](api/drishti-views-tabletools.md): `tabletools`; [`drishti-views-threads`](api/drishti-views-threads.md): `threads` | `views-core`, `views-shell`, `views-pages` |

## What a library may load at run time

A library may name a library of another family it loads on use (its `uses`); the guard refuses any other name in its source.

| Library | May load |
|---|---|
| `drishti-events-inspector` | `drishti-grid` |
| `drishti-views-core` | `drishti-inputs`, `drishti-data`, `drishti-events`, `drishti-chart`, `drishti-graph` |
| `drishti-views-makers` | `drishti-grid-columnar`, `drishti-chart` |
| `drishti-views-tabletools` | `drishti-tree` |
