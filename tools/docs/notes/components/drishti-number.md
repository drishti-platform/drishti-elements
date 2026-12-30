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

Use it for a figure a person types or nudges: a notional, a limit, a shock in basis points. It reads `1.5m`, `300k` and `(2,000)` as typed and keeps the value on
its step and within its bounds. For a figure picked roughly by eye use a slider; for an identifier made of digits, such as an account number, use a masked input.

## Accessibility

The field has `role="spinbutton"` with its value, bounds and formatted value text. Up and Down move one step, Page Up and Page Down a big step (ten steps unless `bigStep`
says otherwise), Home and End go to the bounds, and Escape undoes what has been typed. The minus and plus buttons are named and left out of the tab order. A value that cannot
be read, or is out of bounds, marks the field invalid and says why in a polite live region tied to it.
