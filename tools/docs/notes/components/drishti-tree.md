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

One hierarchy, four drawings: a tree grid, an org chart, a sunburst and an icicle. The same data and selection carry over when the mode changes.

## When to use

- Use the tree grid to read figures per node, the org chart to see structure, the sunburst or icicle to see share of a total.
- Give totals for measures that do not add up (a ratio, a percentile) through `serverMeasures`; the tree never sums them.
- For work over time, use `drishti-spans`.

## Accessibility

- One Tab stop. Arrows, Home and End move; right and left open and close a node; + and - do the same; * opens everything below; Enter or E explains; space selects.
- The nodes are a tree for a screen reader, each with its level and whether it is open.

## Events from inside the tree

The element sends `drishti:<event>`, among them `selection-changed`, `node-expanded`, `node-collapsed`, `searched`, `mode-changed`, `values-requested`, `values-updated`, `proposal`, `proposal-submitted`, `move-refused` and `exported`.
