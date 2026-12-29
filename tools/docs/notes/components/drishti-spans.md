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

Work with a start and an end, shown as a trace tree, a Gantt chart with dependencies, or a flat timeline.

## When to use

- Use it for batch runs, pipelines, traces and plans.
- `tree` puts parents above their children, `gantt` adds the waits-for arrows (`after`), `timeline` ignores parents.
- A span with no `end` is open and grows to now.

## Accessibility

- The rows are a tree grid: Up, Down, Home and End move; Right and Left open and close; Enter or space selects; + and - zoom; Shift+PageUp and Shift+PageDown pan; C sets the time cut at the row's start and X clears it.

## Events from inside the view

`drishti:spans-select`, `drishti:spans-open-changed`, `drishti:spans-mode-changed`, `drishti:spans-window-changed` and `drishti:spans-cut-changed`.
