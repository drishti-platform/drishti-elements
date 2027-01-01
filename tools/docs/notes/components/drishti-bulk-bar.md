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
## When to use

Use it beside a table or grid where a reader changes many rows, or ticks rows for one action. It counts the changes and the selection in words, sends every change at once with Save, and keeps every change until your server answers: `saved()` forgets them, `failed()` and `setProblems()` keep them and say why. An action is off while nothing is selected or more than `max` rows are.

## Accessibility

The bar is a named region; its counts are a status line, so a change is announced. Buttons are native and reached by Tab; an action that cannot be sent is off.
