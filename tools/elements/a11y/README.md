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
# Accessibility checks (test tools, never shipped)

Two checks an element or a page runs in its own test.

| File | What | Runs in |
|---|---|---|
| `drishti_a11y-axe.js` | `runAxe(axe, context, {exclude})`: the vendored axe-core with the one rule set (WCAG 2.0 to 2.2, A and AA), violations in words | a browser |
| `drishti_a11y-keyboard.js` | `keyboardProblems(root)` and `walkProblems({items, focused, press, key})` | a browser, or `node --test` on a small document |

`keyboardProblems` rules: `tab-order` (no positive tabindex), `reach` (a widget role the keyboard cannot focus), `role` (a focusable element
whose role is `img`, `presentation` or `none`), `name`, `hidden-focus`,
`nested` (a control inside a control), `idref` (an ARIA reference to nothing), `selected` (a tab says `aria-selected`), `roving` (a tab list,
radio group, tree, list box or menu is one tab stop). `walkProblems` presses an arrow key once per item and expects every item and the start
again (a group that does not wrap round is walked with its own test).

In a browser test, load `vendor/axe-core/axe.min.js`, then import the modules in the page. Neither check replaces a person with a screen reader.

The tests are `tests/elements/a11y-*.test.mjs`.
