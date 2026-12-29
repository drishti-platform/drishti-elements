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

Use it for one action on a screen. Choose `variant: 'primary'` for the single main action, `link` for one that reads as a link, and `toggle: true`
for a button that stays pressed. Use a switch for a setting that is on or off, and a button group to choose one of a few views.

## Accessibility

It is a real `<button type="button">`, so Enter and Space press it and it is in the tab order. A toggle reports its state with `aria-pressed`.
Give it words; if you draw only an icon, add an `aria-label` through `attrs`.
