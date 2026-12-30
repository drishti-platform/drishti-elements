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

The frame of a designer: breadcrumbs, actions, rail, document tabs, editor, preview and dock.

## When to use

- Use it as the outer frame when you assemble a designer from the other parts.
- You choose the panes: leave out `search` for no objects pane, or `preview: false` for none.

## Accessibility

Name the shell for a screen reader with the option `label` or the property `shell.label`; a `div` or a custom element given a name becomes a `group`.

- Buttons have names; the New menu closes with Escape and returns focus to its button.
- Offer the keyboard alternative for every dock and rail action you add.
