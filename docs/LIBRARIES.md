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

# The libraries of Drishti Elements 5.0.0

Generated from the libraries' manifests (`elements/<library>/drishti_library.json`) by `python3 tools/docs/elements_api.py`; do not edit. Elements is **76 libraries**. A library requires only libraries of a lower layer, so there are 7 layers (0 to 6). A page loads only what it names and what those require; the sizes are the bundles' bytes. How to pick libraries, pack them and move off the names removed in 4.0.0 is in [USING.md](USING.md); the rules every library keeps are in [DESIGN.md](DESIGN.md#2-the-libraries); each library's API is on its page under [`api/`](api/).

## Foundation

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-kernel`](api/drishti-kernel.md) | 0 | 100,197 | The kernel: base path, DOM maker, events, theme tokens, dialogs and toasts, the loader and the registry; imports no library | nothing |
| [`drishti-icons`](api/drishti-icons.md) | 1 | 182,914 | The icon library | `kernel` |
| [`drishti-keys`](api/drishti-keys.md) | 1 | 12,078 | The key registry and key maps (Drishti.GridKeys) | `kernel` |
| [`drishti-resize`](api/drishti-resize.md) | 1 | 19,430 | Resize handles for panels and tables | `kernel` |
| [`drishti-values`](api/drishti-values.md) | 1 | 63,720 | Number and date formats, parsing, CSV, the filter model, chips, aggregation, restricted values, states, the as-of value | `kernel` |
| [`drishti-app`](api/drishti-app.md) | 2 | 71,934 | The application shell, command line and palette, dock, as-of control, API client, route state, selection chip, tour | `kernel`, `values`, `keys`, `resize` |
| [`drishti-visual`](api/drishti-visual.md) | 2 | 20,728 | Tone and ramp colours, sparkline, Explain's drawing, the figure tile | `kernel`, `values` |

## Chart

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-chart-map-zoom`](api/drishti-chart-map-zoom.md) | 1 | 4,202 | The drill crumb, region shading and place pick of a map (a lazy part) | `kernel` |
| [`drishti-chart-core`](api/drishti-chart-core.md) | 3 | 145,044 | The chart spec over ECharts: the axis kinds and the map, Explain, the studio, export, &lt;drishti-chart&gt; | `kernel`, `values`, `visual`, `inputs-core` |
| [`drishti-chart-panels`](api/drishti-chart-panels.md) | 3 | 32,514 | The painter's charts: panelOption and PanelCharts | `kernel`, `values`, `visual` |
| [`drishti-chart-kinds`](api/drishti-chart-kinds.md) | 4 | 37,238 | Pie, donut, gauge, treemap, sankey, radar, violin, ridgeline, curve, density, lollipop, 3D trace, segmented, matrix, calendar | `kernel`, `chart-core` |
| [`drishti-chart-map`](api/drishti-chart-map.md) | 4 | 8,651 | The map panel of the painter's charts (a lazy part) | `kernel`, `chart-panels` |
| [`drishti-chart-report`](api/drishti-chart-report.md) | 4 | 84,729 | A report page's charts, drawn from the server's answers (loaded on demand) | `kernel`, `values`, `chart-core` |
| [`drishti-chart-vega`](api/drishti-chart-vega.md) | 4 | 20,113 | Vega-Lite translated into the chart spec | `values`, `chart-core` |
| [`drishti-chart-maps`](api/drishti-chart-maps.md) | 5 | 37,108 | The chart's map kind and MapView (ranking and table modes) | `kernel`, `values`, `inputs-core`, `chart-core`, `maps` |

## Data

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-data-core`](api/drishti-data-core.md) | 2 | 60,282 | One data-source contract (memory, REST, server-side rows, Arrow, live), the Arrow client and the data worker | `kernel`, `values` |
| [`drishti-data-rdp`](api/drishti-data-rdp.md) | 3 | 52,376 | The Data Protocol client: rdpSource and its wire | `kernel`, `values`, `data-core` |

## Designer

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-designer-rules`](api/drishti-designer-rules.md) | 1 | 33,536 | The Format pane's rules and conditional-format editor: rule cards, colour scales, icons, colour per value (a lazy part of drishti-designer) | `kernel` |
| [`drishti-designer`](api/drishti-designer.md) | 5 | 167,813 | The designer kit: layout canvas, palette, inspector, outline, YAML pane, undo and redo, the designer shell | `kernel`, `values`, `keys`, `inputs-core`, `inputs-forms`, `inputs-code`, `tree-core` |
| [`drishti-designer-graph`](api/drishti-designer-graph.md) | 6 | 56,480 | Designer graph canvas: nodes, typed ports, edges, keyboard connect, markers, minimap (a lazy part of drishti-designer) | `kernel`, `designer`, `graph-core` |

## Events

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-events-core`](api/drishti-events-core.md) | 2 | 92,733 | Events in the page and across tabs: topics, publish and subscribe, request and reply, streams | `kernel`, `values` |
| [`drishti-events-agui`](api/drishti-events-agui.md) | 3 | 42,406 | AG-UI codec, turn reducer and turn view (a lazy part) | `kernel`, `events-core` |
| [`drishti-events-inspector`](api/drishti-events-inspector.md) | 3 | 18,012 | The events inspector on drishti-grid (loaded on demand) | `kernel`, `visual`, `events-core` |
| [`drishti-events-link`](api/drishti-events-link.md) | 3 | 107,085 | Events with a server: connection, outbox, sequence, transports, status, the shared hub | `kernel`, `values`, `events-core` |
| [`drishti-events-mock`](api/drishti-events-mock.md) | 4 | 22,731 | The events mock server and MockTabs (loaded on demand) | `kernel`, `events-core`, `events-link` |

## Graph

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-graph-core`](api/drishti-graph-core.md) | 3 | 163,165 | Networks on a canvas for thousands of nodes: layouts, paths, groups, selection, an adjacency table, graph diff | `kernel`, `values`, `visual`, `inputs-core` |
| [`drishti-graph-table`](api/drishti-graph-table.md) | 6 | 11,180 | The graph's tables on drishti-grid, added to the graph through graph.panel | `kernel`, `graph-core`, `grid-model`, `grid-view` |

## Grid

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-grid-clipboard`](api/drishti-grid-clipboard.md) | 1 | 4,753 | HTML table copy and paste of a grid (a lazy part) | `kernel` |
| [`drishti-grid-detail`](api/drishti-grid-detail.md) | 1 | 7,721 | Master-detail panels of a grid (a lazy part) | `kernel` |
| [`drishti-grid-groups`](api/drishti-grid-groups.md) | 1 | 3,224 | Sticky group rows of a grouped grid (a lazy part) | `kernel` |
| [`drishti-grid-headings`](api/drishti-grid-headings.md) | 1 | 16,648 | Heading drag, pin zones, group well, locks and keys of a grid (a lazy part) | `kernel` |
| [`drishti-grid-words`](api/drishti-grid-words.md) | 1 | 15,573 | The grid's word table, pseudo-locale and sample locales (a lazy part) | `kernel` |
| [`drishti-grid-fill`](api/drishti-grid-fill.md) | 2 | 13,268 | Fill handle of a grid (a lazy part) | `kernel`, `values` |
| [`drishti-grid-model`](api/drishti-grid-model.md) | 2 | 208,102 | The grid's engine with no look: columns, row models, pivot, wells, selection, viewport, export | `kernel`, `keys`, `values` |
| [`drishti-grid-chrome`](api/drishti-grid-chrome.md) | 3 | 40,467 | Side bar, status panels, menu items, overlays, tooltips and cell notes of a grid (a lazy part) | `kernel`, `values`, `grid-model` |
| [`drishti-grid-columnar`](api/drishti-grid-columnar.md) | 3 | 21,051 | A grid row model with no object per row: typed-array columns, dictionary-encoded text | `kernel`, `values`, `grid-model`, `data-core` |
| [`drishti-grid-formula`](api/drishti-grid-formula.md) | 3 | 15,803 | Calculated columns and cell formulas of a grid (a lazy part) | `kernel`, `grid-model` |
| [`drishti-grid-server`](api/drishti-grid-server.md) | 3 | 16,905 | Server-side rows as frame slices with full or partial levels, select-all as all-except, transactions | `kernel`, `values`, `grid-model`, `data-core` |
| [`drishti-grid-tools`](api/drishti-grid-tools.md) | 3 | 35,896 | Find, batch bar, set filter and advanced filter of a grid (a lazy part) | `kernel`, `grid-model` |
| [`drishti-grid-window`](api/drishti-grid-window.md) | 3 | 13,426 | The window row model for live sets and the pager over any row model | `kernel`, `values`, `grid-model` |
| [`drishti-grid-xlsx`](api/drishti-grid-xlsx.md) | 3 | 14,251 | Plain Excel export, the zip writer and Excel formats (a lazy part) | `kernel`, `values`, `grid-model` |
| [`drishti-grid-charts`](api/drishti-grid-charts.md) | 4 | 19,227 | Range charts and pivot charts of a grid (a lazy part) | `kernel`, `values`, `inputs-core`, `grid-model`, `chart-core` |
| [`drishti-grid-export`](api/drishti-grid-export.md) | 4 | 37,483 | Workbook and CSV export II: styles, merged headings, formulas, several sheets, deflate (a lazy part) | `kernel`, `values`, `grid-model`, `grid-xlsx` |
| [`drishti-grid-view`](api/drishti-grid-view.md) | 5 | 256,377 | Grid and &lt;drishti-grid&gt;: layouts, densities, menus, wells UI, editors, cell drawings | `kernel`, `values`, `visual`, `inputs-core`, `inputs-forms`, `grid-model`, `inputs-dates`, `inputs-code` |
| [`drishti-grid-live`](api/drishti-grid-live.md) | 6 | 79,607 | A live table: live rows, the record panel and live editing | `kernel`, `values`, `inputs-core`, `inputs-forms`, `grid-model`, `grid-view`, `grid-window` |

## Inputs

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-inputs-core`](api/drishti-inputs-core.md) | 2 | 114,098 | Buttons, switch, select, multi-select, combobox, tree picker, tabs, split pane, lists: the everyday controls | `kernel`, `values` |
| [`drishti-inputs-code`](api/drishti-inputs-code.md) | 3 | 52,072 | The code editor and diff over CodeMirror | `kernel`, `inputs-core` |
| [`drishti-inputs-dates`](api/drishti-inputs-dates.md) | 3 | 51,832 | Date, date-range, time and date-time pickers with holiday calendars | `kernel`, `values`, `inputs-core` |
| [`drishti-inputs-filters`](api/drishti-inputs-filters.md) | 4 | 28,459 | The filter bar, the query builder and the what-if controls | `kernel`, `values`, `inputs-core`, `inputs-dates` |
| [`drishti-inputs-forms`](api/drishti-inputs-forms.md) | 4 | 93,523 | Forms from a schema, the guarded action, column mapping, a page's own fields upgraded | `kernel`, `values`, `inputs-core`, `inputs-dates`, `inputs-code` |
| [`drishti-inputs-approval`](api/drishti-inputs-approval.md) | 5 | 25,838 | The approval panel | `kernel`, `keys`, `values`, `inputs-core`, `inputs-code`, `inputs-forms` |

## Linked

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-linked`](api/drishti-linked.md) | 3 | 67,118 | The page frame, selection contexts, the re-ask coordinator, the page clock, the answer marks and their pills (a linked painter for views) | `kernel`, `values`, `data-core` |
| [`drishti-linked-brush`](api/drishti-linked-brush.md) | 4 | 31,867 | Brushing of linked panels (a lazy part of drishti-linked) | `kernel`, `linked` |
| [`drishti-linked-chips`](api/drishti-linked-chips.md) | 4 | 22,573 | Chip strip and panel badges of linked pages (a lazy part of drishti-linked) | `kernel`, `linked` |
| [`drishti-linked-live`](api/drishti-linked-live.md) | 4 | 20,086 | Live-delta adapter, incremental live chart, frame consumers and link state of linked pages (a lazy part of drishti-linked) | `kernel`, `linked` |

## Locale

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-locale-hi`](api/drishti-locale-hi.md) | 1 | 94,581 | Hindi words for the libraries and the grid (a lazy library) | `kernel` |

## Maps

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-maps`](api/drishti-maps.md) | 4 | 50,198 | Map projections, the world's regions, the shape loader and the map helper | `kernel`, `visual`, `chart-panels` |

## Modules

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-modules`](api/drishti-modules.md) | 1 | 32,385 | Module switcher, My modules cards, admin tabs, drawer and node strip, first-run setup, the unavailable state | `kernel` |

## Tables

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-tables`](api/drishti-tables.md) | 3 | 50,151 | A page's own tables, sorted, filtered and selected, and the plain renderer | `kernel`, `values`, `inputs-core` |

## Tree

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-tree-decomposition`](api/drishti-tree-decomposition.md) | 2 | 11,733 | The decomposition tree | `kernel`, `values` |
| [`drishti-tree-core`](api/drishti-tree-core.md) | 3 | 94,546 | Hierarchies as an org chart, a sunburst or an icicle, with measures, an edit mode and the outline of an authoring screen | `kernel`, `values`, `visual`, `inputs-core` |
| [`drishti-tree-spans`](api/drishti-tree-spans.md) | 4 | 39,150 | Spans: a trace, a Gantt chart and a timeline of one shared time axis | `kernel`, `values`, `visual`, `tree-core` |
| [`drishti-tree-compare`](api/drishti-tree-compare.md) | 5 | 34,113 | Run compare: two aligned span waterfalls with change tones and deltas (a lazy part) | `kernel`, `values`, `visual`, `tree-core`, `tree-spans` |
| [`drishti-tree-sequence`](api/drishti-tree-sequence.md) | 5 | 41,424 | Sequence diagrams | `kernel`, `values`, `visual`, `tree-core`, `tree-spans` |
| [`drishti-tree-grid`](api/drishti-tree-grid.md) | 6 | 28,889 | The indented tree with measures, on the grid's tree data, and the table tree | `kernel`, `values`, `visual`, `tree-core`, `grid-view` |

## Views

| Library | Layer | Bundle | What it is | Requires |
|---|---|---|---|---|
| [`drishti-views-spec`](api/drishti-views-spec.md) | 0 | 61,014 | The contract of views: schema, validator and builders (no DOM) | nothing |
| [`drishti-views-core`](api/drishti-views-core.md) | 3 | 211,500 | The painter: paint, frames and states of panels, layout, cells, state, patches, controls, forms, datasets, live, &lt;elements-view&gt;, the registry of kinds | `kernel`, `values`, `visual`, `views-spec` |
| [`drishti-views-board`](api/drishti-views-board.md) | 4 | 27,277 | Board: cards in columns and lanes | `kernel`, `values`, `visual`, `views-core` |
| [`drishti-views-dense`](api/drishti-views-dense.md) | 4 | 7,559 | Dense screens: tiles, a line or chips | `kernel`, `views-core` |
| [`drishti-views-kinds`](api/drishti-views-kinds.md) | 4 | 57,071 | The standard kinds: tables, charts, tabs, data kinds, page kinds | `kernel`, `values`, `views-core` |
| [`drishti-views-overlays`](api/drishti-views-overlays.md) | 4 | 37,340 | Overlays: dialogs, drawers, the form answer, menus | `kernel`, `views-core` |
| [`drishti-views-shell`](api/drishti-views-shell.md) | 4 | 47,002 | The page chrome: the Shell and &lt;elements-shell&gt; | `kernel`, `views-core` |
| [`drishti-views-threads`](api/drishti-views-threads.md) | 4 | 29,346 | Threads: a discussion over a dataset | `kernel`, `values`, `visual`, `views-core` |
| [`drishti-views-makers`](api/drishti-views-makers.md) | 5 | 81,077 | Makers: drill and the painters of the dataset and flow kinds | `kernel`, `values`, `views-core`, `views-kinds` |
| [`drishti-views-pages`](api/drishti-views-pages.md) | 5 | 22,855 | Page kinds: group, prose, image, alert, row actions and the submit bar | `kernel`, `values`, `views-core`, `views-kinds` |
| [`drishti-views-tabletools`](api/drishti-views-tabletools.md) | 5 | 23,079 | Table tools: the table as a tree, the column menu, the pivot | `kernel`, `values`, `views-core`, `views-kinds` |

## What a page pays

The libraries a page asks for, with everything they require (each once; the vendored engine is named, not counted). Measured from the bundles in this tree.

| A page that wants | Ask for | JavaScript | Libraries |
|---|---|---|---|
| Nothing but the kernel | `kernel` | 100,197 bytes | 1 |
| A grid | `grid-view` | 972,727 bytes | 10 |
| A grid with live rows | `grid-live` | 1,065,760 bytes | 12 |
| A chart | `chart-core` | 443,787 bytes + ECharts | 5 |
| An org chart | `tree-core` | 393,289 bytes | 5 |
| A network | `graph-core` | 461,908 bytes | 5 |
| A painted view of words and tables | `views-core`, `views-kinds` | 514,230 bytes | 6 |
| A painted view with chart panels | `views-core`, `views-kinds`, `chart-panels` | 546,744 bytes + ECharts | 7 |
| In-page events | `events-core` | 256,650 bytes | 3 |
| The designer | `designer` | 770,607 bytes | 10 |

## The registry: how a library reaches a feature it does not name

A library never imports a feature of a sibling by name: it *needs* a point (`views.part`) and the libraries that *provide* a name at that point answer it. `pack --with-uses` packs the providers of every point the packed libraries need.

| Point | Provided by | Needed by |
|---|---|---|
| `chart.map` | [`drishti-chart-map`](api/drishti-chart-map.md): `draw`; [`drishti-chart-map-zoom`](api/drishti-chart-map-zoom.md): `zoom` | `chart-panels`, `chart-map` |
| `designer.control` | [`drishti-designer-rules`](api/drishti-designer-rules.md): `rules` | `designer` |
| `events.part` | [`drishti-events-inspector`](api/drishti-events-inspector.md): `inspector`; [`drishti-events-agui`](api/drishti-events-agui.md): `agui` | `events-core` |
| `graph.panel` | [`drishti-graph-table`](api/drishti-graph-table.md): `tables` | `graph-core` |
| `grid.band` | [`drishti-grid-groups`](api/drishti-grid-groups.md): `groups` | `grid-view` |
| `grid.charts` | [`drishti-grid-charts`](api/drishti-grid-charts.md): `charts` | `grid-view` |
| `grid.chrome` | [`drishti-grid-chrome`](api/drishti-grid-chrome.md): `sidebar`, `extras`, `rowdrag` | `grid-view` |
| `grid.clipboard` | [`drishti-grid-clipboard`](api/drishti-grid-clipboard.md): `html` | `grid-view` |
| `grid.detail` | [`drishti-grid-detail`](api/drishti-grid-detail.md): `detail` | `grid-view` |
| `grid.export` | [`drishti-grid-export`](api/drishti-grid-export.md): `workbook` | `grid-model` |
| `grid.fill` | [`drishti-grid-fill`](api/drishti-grid-fill.md): `fill` | `grid-view` |
| `grid.formula` | [`drishti-grid-formula`](api/drishti-grid-formula.md): `formula` | `grid-model` |
| `grid.headings` | [`drishti-grid-headings`](api/drishti-grid-headings.md): `headings` | `grid-view` |
| `grid.rowModel` | [`drishti-grid-model`](api/drishti-grid-model.md): `client`, `server`; [`drishti-grid-columnar`](api/drishti-grid-columnar.md): `columnar`; [`drishti-grid-server`](api/drishti-grid-server.md): `server-blocks`; [`drishti-grid-window`](api/drishti-grid-window.md): `paged`, `window` | a host |
| `grid.tools` | [`drishti-grid-tools`](api/drishti-grid-tools.md): `find`, `batch`, `setfilter`, `advanced`, `spans`, `align`, `frameworks` | `grid-view` |
| `grid.words` | [`drishti-grid-words`](api/drishti-grid-words.md): `words` | a host |
| `grid.xlsx` | [`drishti-grid-xlsx`](api/drishti-grid-xlsx.md): `plain` | `grid-model` |
| `inputs.widget` | [`drishti-inputs-code`](api/drishti-inputs-code.md): `CodeEditor`; [`drishti-inputs-core`](api/drishti-inputs-core.md): `Select`; [`drishti-inputs-dates`](api/drishti-inputs-dates.md): `DatePicker` | a host |
| `linked.part` | [`drishti-linked-brush`](api/drishti-linked-brush.md): `brush`; [`drishti-linked-chips`](api/drishti-linked-chips.md): `chips`; [`drishti-linked-live`](api/drishti-linked-live.md): `live` | a host |
| `tree.layout` | [`drishti-tree-grid`](api/drishti-tree-grid.md): `grid` | `tree-core` |
| `tree.part` | [`drishti-tree-sequence`](api/drishti-tree-sequence.md): `sequence`; [`drishti-tree-compare`](api/drishti-tree-compare.md): `compare` | `views-core` |
| `views.part` | [`drishti-icons`](api/drishti-icons.md): `icons`; [`drishti-views-shell`](api/drishti-views-shell.md): `shell`; [`drishti-views-board`](api/drishti-views-board.md): `board`; [`drishti-views-dense`](api/drishti-views-dense.md): `dense`; [`drishti-views-makers`](api/drishti-views-makers.md): `makers`; [`drishti-views-overlays`](api/drishti-views-overlays.md): `overlays`; [`drishti-views-pages`](api/drishti-views-pages.md): `pages`; [`drishti-views-tabletools`](api/drishti-views-tabletools.md): `tabletools`; [`drishti-views-threads`](api/drishti-views-threads.md): `threads` | `views-core`, `views-shell`, `views-pages` |
| `words` | [`drishti-locale-hi`](api/drishti-locale-hi.md): `hi` | a host |

## What a library may load at run time

A library may name a library of another family it loads on use (its `uses`); the guard refuses any other name in its source.

| Library | May load |
|---|---|
| `drishti-events-inspector` | `drishti-grid-view` |
| `drishti-views-core` | `drishti-inputs-core`, `drishti-inputs-dates`, `drishti-inputs-code`, `drishti-inputs-filters`, `drishti-inputs-forms`, `drishti-data-core`, `drishti-events-link`, `drishti-chart-core`, `drishti-chart-kinds`, `drishti-chart-panels`, `drishti-chart-report`, `drishti-maps`, `drishti-graph-core` |
| `drishti-views-makers` | `drishti-grid-columnar`, `drishti-grid-view`, `drishti-grid-live`, `drishti-tree-core`, `drishti-tree-spans`, `drishti-chart-core`, `drishti-chart-kinds`, `drishti-chart-report`, `drishti-linked-live` |
| `drishti-views-tabletools` | `drishti-tree-grid` |
