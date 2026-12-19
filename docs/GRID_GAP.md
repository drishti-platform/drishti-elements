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
# Grid gap table: AG Grid Enterprise against the Drishti grid

Written 2026-12-19 (i12, item G-1) on Elements 4.2.0 (develop 93ade06a). One home for the gap: the option-by-option map of the AG
Grid-style adapter is in [USING.md](USING.md#moving-an-ag-grid-application) (generated); what the grid does is in
[guides/grid.md](guides/grid.md); the speed figures are in [BENCHMARK.md](BENCHMARK.md). Nothing here changes code.

**Sources.** AG Grid's public documentation only (the licensing page and the Community versus Enterprise page list the Enterprise features:
server-side row model, Excel export, pivot and aggregation, range selection, integrated charts, master/detail, row grouping, clipboard,
tool panels, context menu and side bar; the rest of the rows come from the documentation's feature pages). Nothing of AG Grid is run,
vendored or sent anywhere. The Drishti column is read from the guides, the adapter's map and the Sutra key table
(`drishti-rachana/docs/RACHANA_KEYS.md`, language 1.7).

**Gap size.** none = same meaning; S = a difference an application will notice but can work round; M = a part is missing, with a
Drishti way; L = no equivalent (named in the adapter's console warning and in `reportUnsupported()`).

**Sutra key.** "yes" = a key of the Rachana language 1.7 sets it from a ViewModel; "open" = in one of the key groups of G-2 (data
shaping, i13) or G-3 (interaction, on a real page's request); "n/a" = not a ViewModel matter. The 15 keys present: dir, floatingFilters,
grandTotalRow, groupFooters, pinRows, rowNumbers, sideBar, statusPanels, columnGroupShow, group, headerTooltip, lockPinned, lockPosition,
movable, tooltipField.

| Feature (AG Grid Enterprise) | AG status | Drishti grid status | Sutra key | Gap |
|---|---|---|---|---|
| Row grouping, group columns, group footers, grand total | Enterprise | built: grouped rows, `stickyGroups`, `groupFooters`, `groupDisplay`, `grandTotalRow` | groupFooters, grandTotalRow yes; groupDisplay open (G-2) | none |
| Aggregation (sum, min, max, count, avg, first, last, custom) | Enterprise | built, plus median, `p0` to `p100`, `wavg`; custom by `registerAggFunc` | aggWeight, median, pNN open (G-2) | none |
| Pivoting, pivot totals, pivot sort | Enterprise | built, columnar pivot in a worker; totals and column sort | columnTotals, pivot column sort open (G-2) | none |
| Server-side row model (blocks, groups, pivot, tree, refresh) | Enterprise | built (`ServerRowModel`), mapped by the adapter | datasource is a host function: n/a | none |
| Infinite and viewport row models | Community / Enterprise | infinite: partial (server model without groups); viewport: unsupported | n/a | S (infinite), M (viewport) |
| Tree data (paths, parent ids, server-side tree) | Enterprise | built: `getDataPath`, `getParentId`, `treeFilterMode`, `treeRollup` | treeFilterMode, getParentId open (G-2) | none |
| Set filter | Enterprise | built (set of any size, search, server source) | n/a (per column filter type) | none |
| Multi filter / compound filter (two conditions, and/or) | Enterprise | built: `{type:'compound'}`, relative dates, case and accent options | compound filter open (G-2) | none |
| Advanced filter (builder) | Enterprise | built (advanced filter and find) | open | S |
| Floating filters, quick filter | Community | built | floatingFilters yes | none |
| Per-type filter pop-ups (the filter menu's own panel) | Community | cut by the owner's decision (E24); the floating row and the menu carry the same filters | n/a | S |
| Range (cell) selection, fill handle | Enterprise | built: ranges, `fillHandle` series, Ctrl+D / Ctrl+R | range handle open (G-3) | none |
| Clipboard (copy, cut, paste, processors) | Enterprise | built (lazy part), reads a spreadsheet's HTML table | n/a | none |
| Excel export (styled, multi-sheet, formulas) | Enterprise | built: `exportWorkbook`, standalone writer | n/a | none |
| CSV export | Community | built | n/a | none |
| PDF and print layout | not in AG Grid | built (`exportPdf`, `printGrid`) | printSetup open (G-3) | Drishti ahead |
| Integrated charts (range, pivot, cross-filter) | Enterprise | built through `drishti-grid-charts` (own chart path); AG's chart options not mapped (unsupported in adapter) | charts, crossFilter open (G-3) | S (no option mapping) |
| Master / detail (panel, loaded detail, nested grid) | Enterprise | built: option `detail`; adapter: unsupported, use `detail` | detail.* open (G-3) | S |
| Side bar, columns and filters tool panels | Enterprise | built (`sideBar`, own panes) | sideBar yes | none |
| Status bar and status panels | Enterprise | built (`statusPanels`) | statusPanels yes | none |
| Context menu and column menu (custom items) | Enterprise | built: `menuItems`; AG's `getContextMenuItems` / `getMainMenuItems` unsupported (Drishti's own menus) | open | S |
| Row dragging (reorder, between grids, drop zone) | Community / Enterprise | built, with `rowDrag.group` | rowDrag, dropZone open (G-3) | none |
| Column drag, pin zones, group well | Community / Enterprise | built (`headingDrag`, `groupWell`) | headingDrag, groupWell open (G-3) | none |
| Column groups, `columnGroupShow` | Community | built | columnGroupShow, group yes | none |
| Column locks (`lockPosition`, `lockPinned`, `suppressMovable`) | Community | built; `lockVisible` unsupported (no lock on visibility) | lockPosition, lockPinned, movable yes | S |
| Row pinning (top, bottom) | Community | built: `pinnedTopRows`, `pinnedBottomRows`, `pinRows` | pinRows yes | none |
| Row spanning / cell spanning | Community | built (`rowSpan`) | open | none |
| Aligned grids | Community | built (`alignedGrids`) | n/a | none |
| Cell editing (editors, batch, undo) | Community | built: editors by type, batch, undo; custom `cellEditor` components unsupported | editing: batch, editor, editable rule open (G-3) | M (no custom editor component) |
| Custom cell renderers, header components, overlays | Community | unsupported by design: `valueFormatter`, `cellClass`, conditional formats, `sparklineCell`, `barCell`, `bulletCell` | overlay, cellNotes open (G-3) | M |
| Row and cell class rules, `getRowStyle` | Community | `rowClassRules` and `cellClass` built (data rules); function `getRowStyle` / `getRowClass` unsupported | row and cell class rules open (G-2) | S |
| Sparklines in cells | Enterprise | built (`sparklineCell`: line, area, column, winloss) | sparkline kind, markers open (G-2) | none |
| Calculated columns and cell formulas | not in AG Grid | built (`formula`, `cellFormulas`) | formula open (G-3) | Drishti ahead |
| Row height, header height | Community | `rowHeight` 16 to 160 px built; adapter maps the nearest density; `headerHeight` unsupported (density sets it) | rowHeight open (G-2) | S |
| Pagination | Community | virtual scrolling; `pagination` option for a pager on the window model; adapter `pagination` unsupported | n/a | S |
| Theming (Quartz, parameters) | Community | Drishti theme tokens and per-grid `theme` parameters | theme parameters open (G-2) | S (by design) |
| Localisation (`localeText`), RTL | Community | words hook, French, Arabic, pseudo, RTL built; `localeText` unsupported | dir yes; words language open (G-3) | S (French topic dropped by owner 2026-12-17) |
| State save and restore | Community | built: `getState()`, `setState()`, version 2 | n/a | none |
| Framework bindings (React, Vue, Angular) | Community | built as thin bindings and the `<drishti-grid>` element | n/a | none |
| Accessibility (keyboard, screen reader, forced colours) | Community | built, with browser tests | n/a | none |
| AG Grid Enterprise API and event names | Enterprise | adapter: 45 mapping rows, the common calls and every event name | n/a | none |

**Reading the table.** No row is a large gap that a real page has asked for. The "open" Sutra keys are 17 groups (G-2 and G-3 in the
later-work plan); the owner's decision of 2026-12-17 is G-2 in i13 and G-3 only when a real Sutra page asks. The M and S rows with no
Drishti equivalent are by design (custom renderers and editors, AG's themes, pagination, viewport row model) and are named by the
adapter.

## `reportUnsupported()` on the benchmark's three grid forms

The adapter's `reportUnsupported()` was run on the E01 benchmark's 20 columns (text and number filters, a row group on `desk`, sums on
the ten number columns, a quick filter) in the adapter's three row models: client side, server side and tree data. Result: **empty
for client side and server side, one entry for tree data** when the options are the ones the Drishti grid takes. The benchmark's own
AG Grid page also passes `rowHeight: 28` and `headerHeight: 32`; those two options give `rowHeight` (partial: the nearest density,
compact) and `headerHeight` (unsupported: the density sets every height), which is the same difference as in the table above. The
adapter lists 26 unsupported option names and 45 mapping rows. The list changes only with the map, which the adapter test
(`tests/elements/ag-adapter.test.mjs`) keeps in step.

## The benchmark (E01) on this tag

The commands and the expected times for 100,000 and 1,000,000 rows are in the Q batch plan, because a 1,000,000-row run needs a quiet
machine. The BENCHMARK.md row is updated when it has run; until then BENCHMARK.md holds the 3.6.0 baseline and the later rows.
