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

# drishti-views-makers

The drill table and the painters of the dataset kinds (grid, live, tree, chart) and of the flow kinds (spans, sequence, thread, board)

Bundle `elements/drishti-views-makers/drishti_views_makers.js`, global `Drishti.elements.views_makers`, declarations `elements/drishti-views-makers/drishti-views-makers.d.ts`; layer 5, stability [stable](../POLICY.md#stability-tiers), since 3.7.0, bundle 86,967 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-views-core`](drishti-views-core.md), [`drishti-views-kinds`](drishti-views-kinds.md) |
| May load at run time (uses) | [`drishti-grid-columnar`](drishti-grid-columnar.md), [`drishti-grid-view`](drishti-grid-view.md), [`drishti-grid-live`](drishti-grid-live.md), [`drishti-tree-core`](drishti-tree-core.md), [`drishti-tree-spans`](drishti-tree-spans.md), [`drishti-chart-core`](drishti-chart-core.md), [`drishti-chart-kinds`](drishti-chart-kinds.md), [`drishti-chart-report`](drishti-chart-report.md), [`drishti-linked-live`](drishti-linked-live.md) |
| Provides | `views.part`: `makers` |

## drishti_makers-export.js

### `exportPanel(ctx, frame, format)`

**Deprecated:** internal; will be removed at the next major.

One panel's download.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context (doc, dataset, messages) |
| `frame` | `Object` | the panel's frame (panel, element, body, instance) |
| `format` | `('csv'\|'json'\|'png'\|'svg')` |  |

Returns `Promise<Blob>`.

## drishti_makers-menu.js

### `columnMenu(view, col, opener)`

**Deprecated:** internal; will be removed at the next major.

Opens a column's funnel menu on a table.

| Parameter | Type | Meaning |
|---|---|---|
| `view` | `Object` | the TableView (its filters, columns, rows and redraws) |
| `col` | `number` | the column's index |
| `opener` | `HTMLElement` | the funnel button (gets the focus back) |

Returns `void`.

## drishti_makers-words.js

### `MAKER_WORDS`

The words registered.

## drishti_makers-drill.js

### `drill(body, panel, ctx)`

**Deprecated:** internal; will be removed at the next major.

Draws a table that has levels as a drill table.

| Parameter | Type | Meaning |
|---|---|---|
| `body` | `HTMLElement` | the panel's body |
| `panel` | `Object` |  |
| `ctx` | `Object` | the painter's context |

Returns `{update: function(Object): void, dispose: function(): void}`.

## drishti_makers-chart.js

### `chartExtras(ctx, kind, box, el, table, panel)`

**Deprecated:** internal; will be removed at the next major.

Draws a chart's chrome around its picture and keeps it current.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `kind` | `string` |  |
| `box` | `HTMLElement` | the chart's box (the picture, then the data table) |
| `el` | `HTMLElement` | the picture's element |
| `table` | `HTMLElement` | the data table (the chrome goes before it; the entity list after) |
| `panel` | `Object` |  |

Returns `{update: function(Object, Object): void, places: function(Array, string): void}`.

## drishti_makers-states.js

### `phoneBody(ctx, panel)`

**Deprecated:** internal; will be removed at the next major.

The phone tier of a panel: a sparkline with its last value and change (phone.spark), or a short list (phone.list). The server computed every figure.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `panel` | `Object` | a panel with a `phone` part |

Returns `HTMLElement`.

### `computeStrip(ctx, strip, panel)`

**Deprecated:** internal; will be removed at the next major.

Draws the strip of a computed source (compute.state, never a blank panel): computing with a bar and the percent when progress gives done and of, stale with its message, failed or refused with the connector, the reason and the request; "showing the last result" when the last result is drawn under it. Words only: the percent is the server's done over of, shown as given.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `strip` | `HTMLElement` | the panel's strip element |
| `panel` | `Object` |  |

Returns `void`.

## drishti_makers-livechart.js

### `liveChart(C, box, panel, ds, ctx)`

**Deprecated:** internal; will be removed at the next major.

The maker of a chart panel that follows a live table with `last`: the toolbar, the banner and the drishti-linked-live drawing.

| Parameter | Type | Meaning |
|---|---|---|
| `C` | `Object` | drishti-chart |
| `box` | `HTMLElement` | the chart's box |
| `panel` | `Object` |  |
| `ds` | `Object` | the dataset (its def.live names the table) |
| `ctx` | `Object` | the painter's context |

Returns `Promise<{component: Object, change: function(): void, destroy: function(): void}>`.

### class `LiveWindow`

The logic of one live chart panel: the rows held by key, the window, the reader's pause and what came since.

#### `new LiveWindow(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `{x: string, key: string[], ms: number, size: number}` | x the time field, key the row key, ms the window, size the most rows held |

#### `LiveWindow.apply(p)`

Applies one table patch ({reset, remove, update, add}).

| Parameter | Type | Meaning |
|---|---|---|
| `p` | `Object` |  |

Returns `{added: Object[], rebuild: boolean}`: the rows to draw on the end, and whether the held rows changed in another way.

#### `LiveWindow.rows()`

The rows to draw: the window back from the newest x, oldest first; while paused, the rows as they were.

Returns `Object[]`.

#### `LiveWindow.setWindow(ms)`

Takes the window the reader picked.

| Parameter | Type | Meaning |
|---|---|---|
| `ms` | `number` | the window the reader picked |

Returns `void`.

#### `LiveWindow.pause()`

The reader pauses: the chart keeps the rows it shows.

Returns `void`.

#### `LiveWindow.resume()`

The reader resumes: the rows that came meanwhile are drawn.

Returns `void`.

#### `LiveWindow.status()`

What the status chip says.

Returns `string`: live, paused or stale (the reader's pause wins over the feed's state).

### `lastChoices(d)`

**Deprecated:** internal; will be removed at the next major.

The windows a chart panel offers (DataChart.last), or null when it offers none.

| Parameter | Type | Meaning |
|---|---|---|
| `d` | `Object` | the panel's data |

Returns `?{choices: number[], def: number}`: choices ascending in milliseconds; def one of them.

### `windowText(ms)`

**Deprecated:** internal; will be removed at the next major.

A window as the chip says it: 30000 is 30s, 60000 is 1m, 3600000 is 1h.

| Parameter | Type | Meaning |
|---|---|---|
| `ms` | `number` |  |

Returns `string`.

### `bucketOf(d)`

**Deprecated:** internal; will be removed at the next major.

The width of a time bucket a chart panel asks for (DataChart.bucketMs, Rachana 1.8, SPEC 2.16.4), or 0. The SERVER buckets the time x and combines the rows of a bucket with the panel's agg on every re-ask: the painter asks with the width and never adds up.

| Parameter | Type | Meaning |
|---|---|---|
| `d` | `Object` | the panel's data |

Returns `number`: milliseconds.

## drishti_makers-explorer.js

### `explorer(o)`

**Deprecated:** internal; will be removed at the next major.

The explorer over a grid: the field bar before the grid's host, the chart after it, the switch in the bar.

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `Object` | {C: drishti-chart loader (a function giving a promise of the library), G: the grid, host, panel, ds, ctx, rows: function giving the rows now held} |

Returns `{destroy: function(): void, view: function(string=): string}`.

### `asksExplorer(kind, d)`

**Deprecated:** internal; will be removed at the next major.

Whether a panel's data asks for the explorer: a live panel that writes a pivot, a grid whose pivot uses a word of contract 1.7.

| Parameter | Type | Meaning |
|---|---|---|
| `kind` | `string` | the panel's kind |
| `d` | `Object` | the panel's data |

Returns `boolean`.

### `explorerFields(d, field)`

**Deprecated:** internal; will be removed at the next major.

The fields a reader may regroup by: the pivot's `fields`, else the panel's columns that are not figures; a field that is a value of the pivot is a value, not a group.

| Parameter | Type | Meaning |
|---|---|---|
| `d` | `Object` | the panel's data |
| `field` | `function(string): ?Object` | a dataset's field by name |

Returns `string[]`.

### `pivotChart(answer, chart)`

The chart of a pivot answer (the grid's own: {measures, rows, columns, cells}): the first level of the rows is the x, the first level of the columns the series (one series, the grand total, when no column field is written), the first measure the figure. Nothing is added up: each figure is the answer's.

| Parameter | Type | Meaning |
|---|---|---|
| `answer` | `Object` | the grid's pivot answer |
| `chart` | `string` | bar, line or heatmap |

Returns `?{kind: string, x: string[], series: Array<{name: string, values: Array<?number>}>, measure: string}`: null when the answer holds nothing to draw.

### `chartSpecOf(pc, title)`

**Deprecated:** internal; will be removed at the next major.

The rows and the spec drishti-chart draws a pivotChart as.

| Parameter | Type | Meaning |
|---|---|---|
| `pc` | `{kind: string, x: Array<string>, series: Array<{name: string, values: Array<?number>}>, measure: string}` | what pivotChart() made |
| `[title]` | `string` |  |

Returns `Object`: the chart spec.

### `EXPLORER_VIEWS`

The views of the explorer, in the order of the switch.

## drishti_makers.js

### `MAKERS_PART`

The part's name.

### `MAKERS`

Every kind the part draws, with its library and its function.

### `make(kind, box, panel, ds, ctx)`

Draws one panel of a dataset or flow kind: loads the kind's library and its sheets (the host's own libraries first), then its maker.

| Parameter | Type | Meaning |
|---|---|---|
| `kind` | `string` |  |
| `box` | `HTMLElement` | the dataset's host element |
| `panel` | `Object` |  |
| `ds` | `Object` | the dataset |
| `ctx` | `Object` | the painter's context |

Returns `Promise<Object>} {component, change(c), destroy()`.
