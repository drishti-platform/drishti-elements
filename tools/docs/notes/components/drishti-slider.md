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

Use it when the position within a range matters more than the exact digits: a confidence level, a band of tenors. Set `range` for two thumbs and a `[low, high]` value.
When the reader must enter an exact figure, use a number input.

## Accessibility

Each thumb has `role="slider"` with its value, bounds and value text; a range's thumbs are named after the label with `low` and `high`, and never cross. Arrows move a step
(Left and Right swap under right-to-left), Page Up and Page Down a big step, Home and End go to the bounds. A press on the track moves the nearer thumb there.
