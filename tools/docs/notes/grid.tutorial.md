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

Each step ends the same way: what you see is the grid's own state; reload with `setState(saved)` and it comes back.
