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

### Try the features of the grid

Open the gallery's [Grid](../../gallery/drishti_gallery.html#mode=docs&c=grid&tab=examples&ex=0) example and work through these, each a change to the options the example shows.

1. **Ranges and the fill handle.** Click a cell and drag to select a block. Press Ctrl+Shift+Right: the range stretches to the edge of the data. Set `fillHandle: true`, select two numbers in a column and drag the handle at the corner of the range down: the series continues. Press Ctrl+Z: the whole fill is undone in one step.
2. **Cut, copy and paste.** Select a 2 by 2 block, press Ctrl+C, select a 4 by 4 range and press Ctrl+V: the block repeats over the range. Paste into a spreadsheet and back: the types survive.
3. **A compound filter.** Open the filter of a date column and add a second condition, `or`; write `today-7d` as the value of the first. `filterWords` says the filter in words.
4. **Group footers and a grand row.** Group by a column, then set `groupFooters: true` and `grandTotalRow: 'bottom'` with `grandTotal: { ... }` from your server: each group closes with its own figures and the grid sums nothing itself.
5. **Export a styled workbook.** Open the Export menu and choose **Excel: styled workbook**: the file has a merged title row, merged group headings, frozen headings and SUBTOTAL formulas in the totals row.
6. **Headings.** Set `headingDrag: true` and `groupWell: true`: drag the Qty heading beside Desk, then to the right edge to pin it, then onto the bar above the grid to group by it. Give a column `lockPosition: true` and try to drag another heading across it: the grid says why it will not. Shift+click a second heading and the sort order numbers appear.
7. **Side bar and notes.** Set `sideBar: true`, `statusPanels: ['rows', 'selected']` and `cellNotes: true`: open Columns and press Size to fit; right-click a cell and add a note; give a column `tooltip: (v) => v > 100 ? 'Large' : null` and hover it. `grid.setOverlay('loading')` covers the rows until `setOverlay(null)`.
8. **Row drag.** Set `rowDrag: true`: drag a row by its grip to a new place, select two rows and drag one of them, press Ctrl+Alt+Up on the focused row. Give two grids `rowDrag: { group: 'trades' }` and drag a row from one to the other; set `dropZone: '#bin'` and `onDrop` to take rows onto an element of your page.
9. **Look.** In the console of the page, call `grid.setTheme({ accent: '#c0392b' })` and `grid.setRowHeight(32)`: the one grid is restyled with no reload and the rest of the page is untouched. Call `grid.getState()` and read the `theme` and `rowHeight` it keeps.

10. **A pivot ordered by a column.** On a grid with `rowModel: 'columnar'`, turn Pivot on, drop Desk in Rows, Currency in Columns and Qty in Values. Click the heading of one pivot column (`USD  qty (sum)`): the desks reorder by that column's figures, largest first; a second click puts the smallest first, a third clears. Open the pivot panel and switch **Column totals before**. <!-- shot: grid-pivot-column-sort -->
   *In the options:* `rowModel: 'columnar'` and `pivotOptions: { columnTotals: 'before' }` (the pivot's own rows, columns and values are the wells above).
   *From the command line:* `node --test tests/elements/grid-pivot2.test.mjs` runs the same pivot on the page's thread and in the worker and checks them equal.
11. **Charts beside the grid.** Select a block of cells and press F7: a chart docks to the right of the grid (under it on a phone) and follows the selection. Turn Pivot on and open the chart from the toolbar: it draws the pivot's rows against its measure; click a bar and the grid filters to that member (`crossFilter`). <!-- shot: grid-charts-dock -->
   *In the options:* `charts: { open: 'pivot', dock: 'right', crossFilter: true }`; the part `drishti-grid-charts` and the chart engine load when it is first used.
   *From the command line:* `python3 tools/elements/cli.py pack --libs grid-view,grid-charts --out web/vendor/drishti` packs exactly those and what they require.
12. **A row's detail.** Set `detail: { grid: { field: 'children', columns: [...] } }` (or `load: (row) => promise`): a twisty appears in the first cell. Click it, or focus the row and press Alt+Down: a panel opens under the row with a nested grid of its detail; Alt+Down again moves the focus into it, Escape returns to the row. Open two rows: both stay open while you sort. <!-- shot: grid-detail-panel -->
13. **A calculated column and a cell formula.** Add a column `{ field: 'COST', formula: 'NOTIONAL * RATE / 10000' }`: it shows the figure and cannot be edited. Set `cellFormulas: true`, double-click a cell and type `=NOTIONAL / 1000`: the cell shows the figure and opens again as its text. Type `=1/0`: the cell shows `#DIV/0!`, a value, not an error dialog. <!-- shot: grid-formulas -->
   *From the command line* (the language runs without a page):

   ```
   $ node -e "import('./elements/drishti-grid-formula/src/drishti_index.js').then(({compile}) => console.log(compile('IF(RATE > 0, NOTIONAL / RATE, 0)').run({get: (n) => ({NOTIONAL: 2000000, RATE: 25})[n]})))"
   80000
   ```

   *The formulas it understands:* `^`, `* / %`, `+ -`, `&`, comparisons, `12%`; `ROUND`, `IF`, `IFERROR`, `MIN`, `MAX`, `SUM`, `AVG`; and `SUMC`, `AVGC`, `MINC`, `MAXC`, `COUNTC` over the rows that pass the filters. The grid does arithmetic on the values it was given and never prices.
14. **Print and PDF.** Open the Export menu and choose **PDF of the grid as shown**: the file has the heading row on every page, the title and "Page n of N". Choose **Print the grid** for the browser's own dialog. Change `printSetup: { paper: 'letter', orientation: 'landscape', fit: 'none' }` and repeat: the wide columns split over pages with the first column repeated. <!-- shot: grid-print-pdf -->
   *From the command line* (one pagination serves the PDF and the print; this writes a PDF with no browser):

   ```
   $ node print-desk.mjs        # toPdf(table, {title: 'Desk report', orientation: 'portrait'}) and layout(table, ...)
   pages: 3 rows per page: 57
   bytes: 19855 %PDF-1.4
   ```
15. **Words and right to left.** Call `setLanguage('fr')` after loading the sample locale (`need('grid.words', 'words').use('fr')`) and open a cell menu: the labels are French; a label with no entry stays English. Use `use('pseudo')` to see which labels are not said through the table: `[!! Šöŕţ àšçéñðîñĝ ~~~~~ !!]`. Set `dir: 'rtl'` (or `use('ar')`, which makes the language right to left): the columns flow from the right, a pinned column stays on the right as you scroll, the resize handle is on the left edge. <!-- shot: grid-rtl-words -->
   *From the command line:*

   ```
   $ node words.mjs      # use(l); tr('Sort ascending') for en, pseudo, fr, ar
   en      Sort ascending
   pseudo  [!! Šöŕţ àšçéñðîñĝ ~~~~~ !!]
   fr      Tri croissant
   ar      ترتيب تصاعدي
   ```

Each step ends the same way: what you see is the grid's own state; reload with `setState(saved)` and it comes back.
