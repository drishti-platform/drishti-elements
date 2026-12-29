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
# Building a data screen with Elements: task by task

This guide is for a developer who is bringing a data screen to Drishti Elements. It is arranged by the jobs such a screen has to do: show rows,
group and total them, pin and size columns, edit cells, filter, export, take live updates, follow a theme and work from the keyboard. Each task
says which options, methods and events of Elements do it, with a short example. Everything here applies from 5.0.0. The full list of every option is
in the [reference](API.md) (the grid's options are on the pages of [drishti-grid-model](api/drishti-grid-model.md) and
[drishti-grid-view](api/drishti-grid-view.md)), and each feature runs live in the [gallery](../gallery/drishti_gallery.html).

How to read the examples: `grid` is a `Grid` made in task 1. `grid.model` is its engine (sorting, filtering, grouping, editing, export), which
also runs without a page. `grid.on(name, fn)` subscribes to an event of the model and returns a function that unsubscribes.

## 1. Show a table of data

Install the release tree (see [USING.md](USING.md#install-the-release-tree)) and load the grid library. The page names one script, the kernel;
the loader brings everything the grid requires.

```html
<link rel="stylesheet" href="/vendor/drishti/css/drishti_tokens.css">
<link rel="stylesheet" href="/app.css">                 <!-- your own sheet: #trades { height: 420px; } -->
<script src="/vendor/drishti/elements/drishti-kernel/drishti_kernel.js"></script>
<div id="trades"></div>
<script src="/app.js"></script>
```

```js
// app.js
Drishti.elements.load('drishti-grid-view').then(({ Grid }) => {
  window.grid = new Grid(document.getElementById('trades'), {
    columns: [
      { field: 'TRADE_ID', header: 'Trade' },
      { field: 'DESK', header: 'Desk' },
      { field: 'TRADE_DATE', header: 'Date', type: 'date' },
      { field: 'NOTIONAL', header: 'Notional', type: 'number', format: 'amount0' },
    ],
    rows: trades,                       // an array of plain objects
    getRowId: (row) => row.TRADE_ID,    // a stable id: edits, live updates and selection follow it
  });
});
```

- **A column** is an object: `field` (the row's property), `header`, `type` (`text`, `number`, `date`, `boolean`) and `format` (a named
  format such as `amount0` or `pct2`, number options, or a function of the value and the row). `valueGetter(row)` computes a value;
  `formula: 'NOTIONAL * RATE / 10000'` makes a calculated column.
- **Many rows.** The grid draws only the rows in sight, so a long array is fine. For very large tables hold the rows by column
  (`rowModel: 'columnar'`); for rows that live on a server give a `datasource` instead of `rows` and the grid asks for blocks as the reader scrolls
  (`blockSize`). Which to choose is in [USING.md](USING.md#where-a-grids-rows-live-rowmodel).
- **As a web component**: `<drishti-grid>` takes the same object as its `options` property and sends `drishti:ready` with the grid
  ([WEB_COMPONENTS.md](WEB_COMPONENTS.md)).
- **In a bundler project**: `npm install ./drishti-elements-<version>.tgz` from the release zip, then `import { Grid } from '@drishti/elements/grid-view'`.
  Framework wrappers are described in the framework kits guide, [KITS.md](KITS.md).
- **Look and layout**: `layout` (`wells`, `panel`, `terminal`), `density` (`comfortable`, `compact`, `terminal`), `title`, and
  `chrome: false` for the grid alone with no toolbar.

## 2. Sort

Every column sorts by a click on its heading (ascending, descending, none); Shift+click adds a column to the sort. From code:

```js
grid.model.setSortModel([{ colId: 'DESK', sort: 'asc' }, { colId: 'NOTIONAL', sort: 'desc' }]);
grid.on('sortChanged', (e) => save(e));
```

`sortable: false` on a column turns it off; `comparator(a, b)` gives a column its own order.

## 3. Group and total

Mark how each figure combines with `agg`, then group by one or more columns:

```js
const columns = [
  { field: 'DESK', header: 'Desk' },
  { field: 'BOOK', header: 'Book' },
  { field: 'NOTIONAL', header: 'Notional', type: 'number', agg: 'sum' },
  { field: 'RATE', header: 'Rate', type: 'number', agg: 'wavg', aggWeight: 'NOTIONAL' },
  { field: 'VAR_99', header: 'VaR 99%', type: 'number', additive: false },   // never summed in the browser
];
const grid = new Grid(el, { columns, rows, getRowId, openLevels: 1, groupFooters: true });
grid.model.setRowGroups(['DESK', 'BOOK']);
```

- `agg` is one of `sum`, `count`, `min`, `max`, `avg`, `first`, `last`, `distinct`, `median` and the others listed in the reference;
  `wavg` with `aggWeight` is a weighted average.
- A figure that cannot be added up (a risk measure, a ratio) says `additive: false`: its group figures come from the server
  (`serverGroupTotals`), never from a sum in the page. Set `clientAggregation: false` to have every figure come from the server.
- `openLevels` says how many levels start open (`-1`: all). `groupFooters` closes each group with a total row; `stickyGroups` keeps the group
  rows in view while scrolling.
- A **grand total row**: `grandTotalAt: 'bottom'` (or `'top'`) with its figures in `grandTotal`, for example the figures your server computed.
- The reader can group by dragging a heading onto the group bar (`groupWell: true`, `headingDrag: true`). `canGroup`, `canPivot` and
  `canAggregate` on a column say what the reader may do with it.
- **A pivot**: `pivot: { rows: ['DESK'], columns: ['CCY'], values: [{ colId: 'NOTIONAL', agg: 'sum' }] }` starts the grid as a cross-table, with
  totals per row and per column group.
- **Tree data**: rows that name their parent use `treeData: true` with `getParentId`; rows that carry their path use `getTreePath`.

## 4. Pin and size columns

```js
{ field: 'TRADE_ID', header: 'Trade', pinned: 'left', width: 110, fixedPin: true }
{ field: 'COMMENT', header: 'Comment', flex: 1, minWidth: 160, wrap: true }
{ field: 'NOTIONAL', header: 'Notional', type: 'number', width: 130, resizable: false }
```

- `pinned`: `'left'` or `'right'` keeps the column in view while the others scroll.
- `width`, `minWidth`, `maxWidth` in pixels; `flex` shares the width the other columns leave; `resizable: false` stops dragging the edge.
- `fixedPin` keeps a column in its pinned area; `fixedPlace` keeps it where it is; `movable: false` stops its heading from being dragged.
- `hidden: true` hides a column; the side panel (`sidePanel: true`) lets the reader show, hide, pin and size every column.
- Column groups: `group: 'Risk'` on several columns puts one heading above them; `showWhen: 'open'` or `'closed'` shows a column only while the
  group is open or closed.
- Row height: `density`, or `rowHeight` in pixels; `getRowHeight(row)` or `rowHeightRules` for rows of different heights.
- `grid.on('columnResized', fn)`, `grid.on('columnPinned', fn)` and `grid.on('columnMoved', fn)` tell you what the reader changed.

## 5. Edit cells

```js
const columns = [
  { field: 'TRADER', header: 'Trader', editable: true, editor: 'select', loadOptions: () => fetchTraders() },
  { field: 'MTM', header: 'MTM', type: 'number', editable: (row) => row.STATUS === 'OPEN' },
];
const grid = new Grid(el, {
  columns, rows, getRowId,
  editing: {
    writeBack: (tx) => fetch('/api/edits', { method: 'POST', body: JSON.stringify(tx) }).then((r) => r.json()),
    undoLimit: 50,
  },
});
grid.on('cellValueChanged', (e) => console.log(e));
```

- `editable` is `true` or a rule per row. `editor` picks the editor (`text`, `number`, `date`, `datetime`, `select`, `checkbox`,
  `largeText`, `code`) or one of your own registered in the `editors` option.
- Enter or F2 starts an edit, Enter commits, Escape cancels, Tab moves to the next editable cell. Ctrl+Z undoes the last edit.
- Each edit becomes a transaction: your `writeBack` hears it and answers; `batch: true` in `editing` keeps edits as unsaved changes until the reader
  saves them, and `fourEyes: true` sends them for approval.
- From code: `grid.model.setCellValue(row, column, value)` (the places of the row and the column in the view) makes the same edit a person would and says whether it was accepted.
- Server-side rows and calculated columns are never editable.

## 6. Filter

Every column filters from its menu (`filterable: false` turns it off). From code, a filter per column id:

```js
grid.model.setFilterModel({
  DESK: { type: 'set', values: ['RATES', 'CREDIT'] },
  NOTIONAL: { type: 'number', op: 'gte', value: 1000000 },
  TRADE_DATE: { type: 'date', op: 'between', value: 'startOfMonth', valueTo: 'today' },
});
grid.model.setQuickFilter('libor');     // words across the shown columns
```

- Filter kinds: `text` (`contains`, `equals`, `startsWith` and others), `number` and `date` (`equals`, `lt`, `lte`, `gt`, `gte`,
  `between`), `set` (the members kept), `blank`, `list`, and `compound` (two conditions of one column joined by `and` or `or`). A date may
  be relative: `today`, `today-7d`, `startOfQuarter`.
- `filterRow: true` adds a row of filter inputs under the headings.
- `advancedFilter: true` adds a builder for conditions over several columns;
  `grid.model.setAdvancedFilter("DESK = 'RATES' AND (QTY > 5 OR QTY < -5)")` sets one from code.
- `grid.on('filterChanged', fn)` tells you when the filter changed.

## 7. Export

The toolbar's Export menu offers CSV, a workbook, a PDF of the grid as shown and printing. From code:

```js
const csv = grid.model.exportCsv({ formatted: true });            // text of the grid as shown
grid.model.exportXlsx({ sheetName: 'Trades' }).then((bytes) => {   // a Uint8Array: the .xlsx file
  const url = URL.createObjectURL(new Blob([bytes]));
  // offer url as a download
});
```

- The workbook is written in the browser by Elements' own writer, with no dependency; `exportServer` hands the job to your server when every row
  of a server-side grid is wanted, and `exportTitle` titles the workbook.
- `printSetup` sets paper, orientation and fit for the PDF and for printing.
- What is exported is what the reader sees: the same columns, order, filters and groups.

## 8. Live updates

Give the grid a `getRowId`, then send it changes by id as they arrive from your server:

```js
grid.model.applyChanges({ add: [newRow], update: [changedRow], remove: ['T-1007'] });   // at once
feed.onmessage = (m) => grid.model.queueChanges(JSON.parse(m.data));                  // gathered over a few milliseconds
grid.on('rowsChanged', (e) => console.log(e.changes));                                  // what changed, cell by cell
```

- `queueChanges` turns thousands of updates a second into one refresh; `live: { asyncWaitMs, flashMs }` sets how long it gathers and how long a
  changed cell flashes up or down.
- Sorting, filtering and groups stay right as rows change: a row moves only when its sort or filter values changed.
- The DOM event `drishti:rows-changed` carries the same news to code that listens on the element.
- For live sets that are too large for the page, the window row model and the events libraries keep a moving slice in step with the server
  (see the [grid guide](guides/grid.md) and the [events guide](guides/events.md)).

## 9. Themes and look

```js
Drishti.theme.set('light');                       // one of the themes in themes/drishti-themes.json
Drishti.theme.themes();                           // [{ name, scheme }]
```

- Elements owns the theme switch: a page includes `themes/drishti-theme-boot.js` in its head for the first paint and calls `Drishti.theme.set`;
  it never writes `data-theme` itself ([USING.md](USING.md#theming)).
- Every colour, space and radius is a design token (`--d-accent` and the others): override a token after the token sheet to brand all
  components at once.
- One grid's own look: the `theme` option (`spacing`, `fontSize`, `rowLine`, `columnLine`, `stripe`, `hover`, `accent` and more),
  `density` and `rowHeight`.
- A cell's look from its data: `cellRules: [{ when, class }]` and `rowRules`, `cellClass`, `cellStyle` (colour, background, weight), `chips`
  for a status word, `conditionalFormats` for colour scales and data bars.

## 10. Keyboard and accessibility

The grid is a single tab stop with the ARIA grid role; the keys are the same in every layout:

| Keys | What they do |
|---|---|
| Arrows, Ctrl+Arrows | one cell; to the edge |
| Home, End, Ctrl+Home, Ctrl+End | first or last column; first or last cell |
| PageUp, PageDown | a page of rows |
| Tab, Shift+Tab | next or previous cell |
| Shift+Arrows | stretch the selected range |
| Space, Shift+Space, Ctrl+A | toggle the row (or open a group); select the row; select all |
| Right, Left on a group row | open, close (Shift+Right opens everything below) |
| Enter, F2 | edit an editable cell, or open a group, a link or an explanation |
| Escape | clear the range, or leave editing |
| Ctrl+C, Ctrl+Z | copy the range or cell; undo the last edit |
| Alt+Down, Alt+Up | open or close the row's detail panel |

- `label` names the grid for a screen reader (default: its `title`).
- Every label the grid shows goes through the words hook, so a page can give it another language; `dir: 'rtl'` lays it out right to left.
- `findInGrid: true` adds Ctrl+F to find text among the rows shown.
- What has been tested, and how, is stated in [POLICY.md](POLICY.md#browsers); the accessibility statement of the components is in
  [ACCESSIBILITY.md](ACCESSIBILITY.md), and the further inputs in [api/drishti-inputs-more.md](api/drishti-inputs-more.md).

## 11. Save and restore what the reader set up

```js
const saved = grid.getState();      // columns, widths, pins, sort, filters, groups, pivot
grid.setState(saved);               // the same screen again
```

A state saved by an earlier release reads the same; it is saved again with the current names.

## Where to go on

- The [grid guide](guides/grid.md) and [tutorial](tutorials/grid.md): every grid feature, step by step, with its gallery example.
- [USING.md](USING.md): installing, packing two files, TypeScript, Content-Security-Policy, server connections.
- [POLICY.md](POLICY.md): versions, stability tiers, the upgrade promise and support.
