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

Draw a chart by describing it: a `spec` names the kind, the rows and the fields. Set the spec and the element draws; set it again and it redraws.

## When to use

- Use it for figures you already have as rows: trends, comparisons, distributions, shares, prices and maps.
- Give the server's figures as they are. A chart groups and sums rows for drawing; it does not replace your server's calculations.
- For a number with a small trend inside a table cell, use a sparkline or bullet instead of a chart element.

## Accessibility

- The drawing is one keyboard stop. Arrow keys, Home and End walk the marks of the first series and each value is announced.
- Enter or E explains the mark in focus (when you give the `explain` hook); T opens the same data as a table; Escape closes it.
- Offer the table: it is the text form of the chart for a screen reader user.

## Events from inside the chart

Besides `drishti:ready`, the element sends one DOM event for each thing a reader does or the chart does, named `drishti:<event>`: `rendered`, `mark-clicked`, `selection-changed`, `legend-toggled`, `zoom-changed`, `explain-opened`, `explain-shown`, `exported`, `table-toggled`, `data-updated`, `mode-changed`, `density-changed`, `kind-changed`, `level-changed`, `metric-changed`, `place-selected`, `pointer-moved`, `brushed`, `frame-changed` and `error`. Listen on the element:

```js
el.addEventListener('drishti:mark-clicked', (e) => console.log(e.detail));
```
