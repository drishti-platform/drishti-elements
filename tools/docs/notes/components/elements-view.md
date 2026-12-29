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

Paint a page from data. A ViewModel (JSON) lists the header and the panels; the element draws them, so a server can describe a screen without shipping code.

## When to use

- Use it when the server decides what a screen shows and the same description should draw everywhere.
- When your own code builds the screen, place the components directly instead.
- Keep `validate` at `warn` or `refuse` so a ViewModel that breaks the contract is noticed.

## Accessibility

- Each panel is a named region with its title; tables, trees and charts inside keep their own keys and text forms.
- Set `label` to name the whole view.
