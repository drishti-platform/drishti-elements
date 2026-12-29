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

Put two runs of the same work side by side and see what changed: added, removed, slower, faster or a different status.

## When to use

- Use it after a change to a pipeline or a nightly batch, to find what made it slower.
- Spans are matched by id; give `pairs` when ids differ between runs.
- For one run alone, use `drishti-spans`.

## Accessibility

- The rows are a grid: Up, Down, Home and End move; ] or N and [ or P go to the next and previous change; C shows only the changes; Enter or space selects; + and - zoom; Shift+PageUp and Shift+PageDown pan.
- Each row says its change in words, not by colour alone.

## Events from inside the view

`drishti:compare-select`, `drishti:compare-changes-only-changed` and `drishti:compare-window-changed`.
