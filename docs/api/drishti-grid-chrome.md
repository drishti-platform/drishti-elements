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

# drishti-grid-chrome

The grid's chrome beyond the rows: a side bar (Columns with search, show, hide and pin, Filters in words, the host's own panes, autosize all, size to fit), status panels, the host's items in the column and cell menus with submenus, overlays (loading, error, custom), tooltips of cells and headings and notes on cells; a lazy part loaded by a grid whose sideBar, statusPanels, menuItems, cellNotes, overlay or a column tooltip is set

Bundle `elements/drishti-grid-chrome/drishti_grid_chrome.js`, global `Drishti.elements.grid_chrome`, declarations `elements/drishti-grid-chrome/drishti-grid-chrome.d.ts`; layer 3, stability stable, since 4.0.0, bundle 21,851 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-grid-model`](drishti-grid-model.md) |
| Provides | `grid.chrome`: `sidebar`, `extras` |

## drishti_fit.js

### `fitWidths(cols, available)`

The widths of columns that fill `available` px, each in proportion to its own width within its minWidth and maxWidth (a column that hits a limit gives its surplus or shortfall to the others).

| Parameter | Type | Meaning |
|---|---|---|
| `cols` | `Array&lt;{id: string, width: number, minWidth: ?number, maxWidth: ?number}&gt;` |  |
| `available` | `number` | px |

Returns `Object&lt;string, number&gt;`: the new width by column id (the same ids; nothing when there is no room to share).

### `sizeToFit(view)`

Sizes the shown columns to fill the grid's width (the columns that are not data, as the row numbers, keep theirs).

| Parameter | Type | Meaning |
|---|---|---|
| `view` | `Object` | the Grid |

Returns `{count: number, width: number}`: how many columns were set and the room they share.

## drishti_sidebar.js

### `attachSidebar(view)`

Puts the side bar on a grid.

| Parameter | Type | Meaning |
|---|---|---|
| `view` | `Object` | the Grid |

Returns `{open: function(string): boolean, close: function(): void, toggle: function(string): void, isOpen: function(): ?string, el: ?Element, panes: string[]}`.

## drishti_extras.js

### `attachExtras(view)`

Puts the status panels, the host's menu items, the overlay, the tooltips and the notes on a grid.

| Parameter | Type | Meaning |
|---|---|---|
| `view` | `Object` | the Grid |

Returns `{setOverlay: function((?string), Object=): void, setNote: function(string, string, ?string): void, getNotes: function(): Object, panels: ?Element}`.

### `tooltipFor(col, value, row)`

The words of a column's tooltip for a cell, or null.

| Parameter | Type | Meaning |
|---|---|---|
| `col` | `Object` | a normalized column |
| `value` | `*` |  |
| `row` | `Object` |  |

Returns `?string`.

### `notesStore(start)`

The notes of a grid: a map of `rowId` to `{colId: text}`; empty text takes a note away.

| Parameter | Type | Meaning |
|---|---|---|
| `[start]` | `Object&lt;string, Object&lt;string, string&gt;&gt;` |  |

Returns `{get: function(string, string): ?string, set: function(string, string, ?string): void, all: function(): Object, load: function(Object): void}`.
