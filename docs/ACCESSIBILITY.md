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
# Accessibility conformance report

**Self-assessed** against WCAG 2.2, levels A and AA. No outside auditor has reviewed it, and no screen reader (NVDA, JAWS, VoiceOver) has been
run against these libraries. It is not a VPAT. It says what the automated tests check and what they do not.

## What is tested

| Area | Test | What it shows |
|---|---|---|
| Rules a tool can decide | `tests/test_elements_a11y_browser.py`: axe-core 4.10.2, rules tagged WCAG 2.0, 2.1, 2.2 A and AA, on every playground demo of the gallery (dark and light) and on the libraries, reference, host example and minimal pages | names, roles, ARIA validity, contrast of drawn text, form labels, as far as a tool can decide them |
| Grid by keyboard | `tests/test_elements_semantics_browser.py` | role and name, row count, column headers, the focused cell announced with its column, the cell menu opened by Shift+F10, closed by Escape, focus returned |
| Form by keyboard | same | every control has a name; a wrong entry is marked invalid, its message tied to the field, an alert raised |
| Dialog by keyboard | same | role and name, focus moves in and stays in, a missing reason is said, Escape closes, focus returns to what opened it |
| Right to left | `tests/test_elements_rtl_browser.py`, `tests/test_elements_grid_words_browser.py` | a form and a dialog mirror; no physical side in the stylesheets; the grid flows from the right |
| More contrast | `tests/test_elements_rtl_browser.py` | muted and faint text become the ink colour |

## By principle

| Principle | Position |
|---|---|
| Perceivable | Text alternatives, roles and contrast as far as axe decides them. Charts, maps and graphs offer their figures as tables; this is not tested for every kind. |
| Operable | Keyboard paths tested for the grid, a form and a dialog. Other components have their keys documented in the gallery but no scripted pass. Target size, dragging alternatives and focus not obscured (2.4.11, 2.5.7, 2.5.8) are not tested. |
| Understandable | Errors are named and tied to fields in forms. Labels can be said in another language; the page's `lang` attribute is the host's to set. |
| Robust | Name, role and value checked by axe and the semantics tests, not with assistive technology. |

## Not covered

- Real screen readers, screen magnification, voice control and switch devices.
- axe's "incomplete" results (what it cannot decide), and content a host passes in.
- Reflow at 320 px and text spacing for every component (1.4.10, 1.4.12); charts and canvas drawings by keyboard beyond their table view.
- Safari (WebKit).

## Results

As run on this tree:

- **Chromium:** the keyboard and screen-reader semantics, right-to-left and more-contrast tests pass. axe passes on the libraries, reference,
  host example and minimal pages. On the playground demos it reports **one** open finding: in the `shell` demo the business-date field is partly
  covered at the demo's width (target size, 2.5.8). The code editor's scroll box is excluded from the run (it is scrolled with the text cursor).
- **Firefox:** the semantics tests pass. Open: the card view's bookmark button measures 22.8 px wide (24 px asked), and the more-contrast
  colours did not change under Firefox's emulation. Other Firefox browser tests of the libraries are not yet all green (code editor, playground
  sandbox, clipboard paste, brushing by drag, Arrow reading under a strict Content-Security-Policy, and tests that use Chromium-only tooling).
- **WebKit:** not run.
