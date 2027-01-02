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

Show how things connect: nodes, the edges between them, and the measures on them.

## When to use

- Use it for lineage, dependencies, ownership and flows, where the question is what reaches what.
- For a strict hierarchy (one parent each), use the `<drishti-tree>` custom element: it reads faster.
- For very large networks, filter or group first (`groupBy`); a graph of tens of thousands of nodes is not readable.

## Large graphs

The layout runs in a worker, and from about 8,000 nodes and edges the first frame is drawn over several tasks, aiming at no task over 50 ms. What that costs, and where it stops:

- Above 5,000 edges the edges are stroked in slices of 5,000, so where they overlap they look darker.
- At 20,000 edges a pan takes about 70 ms a frame.
- With the worker off (`layoutWorker: false`, or a page that cannot start one) the layout of a large graph runs in one piece on the page.

## Accessibility

- The canvas takes focus. Arrow keys move to the neighbour in that direction, Enter selects (Shift+Enter adds), E explains, X expands, C collapses, P pins, Delete hides, + and - zoom, 0 fits and Escape clears. Each move is announced.
- Turn on the tables (`tables`, on by default): the same nodes and edges as text.

## Events from inside the graph

The element sends `drishti:<event>` for what happens in it, among them `node-clicked`, `node-double-clicked`, `selection-changed`, `focus-changed`, `path-found`, `path-cleared`, `layout-changed`, `expanded`, `group-changed`, `filter-changed`, `exported` and `error`.
