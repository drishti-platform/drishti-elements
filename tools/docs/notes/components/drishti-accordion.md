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

Use it to fold long material into headed sections a reader opens as needed, such as the parts of a trade. Use `single` when only one should be open. Do not hide what
every reader needs to see; for peer views of one thing, use tabs.

## Accessibility

Each section is a heading (level 3 by default, set with `level`) holding a button with `aria-expanded` and `aria-controls`, over a region named by the heading. Enter or Space
opens and closes; Down, Up, Home and End move between headings and skip disabled ones. A closed panel stays in the page, so what was typed in it is kept.
