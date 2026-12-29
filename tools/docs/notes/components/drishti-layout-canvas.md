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

The surface where a person arranges items: a column grid, or areas that flow.

## When to use

- Use it to build a designer: dashboards, forms, page layouts.
- It needs a `model` and a `selection`, given in `options`.
- For a fixed layout that only shows content, use CSS; this is an editor.

## Accessibility

- Everything a mouse does has a key: arrows move the selection, Shift+arrows size it, Tab selects the next item, Delete removes, Mod+Z and Mod+Y undo and redo, Mod+G groups. With `keys: 'select'` the arrows select and Alt+arrows move.
