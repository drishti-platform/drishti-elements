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

## More controls

[`drishti-inputs-more`](../api/drishti-inputs-more.md) adds six controls to the everyday ones. Each is an element and a class. The four that
hold a value are form-associated, and so are the everyday value inputs: select, multi-select, combobox, switch, tree picker and the date,
date range, time and date-and-time pickers. A plain `<form>` submits them under their `name` (a list as one entry per item, a date range
as `from/to`, a switch that is on as `on`), resets them, turns them off with a disabled fieldset and asks them whether they are valid.

| Element | Class | Value | Keys |
|---|---|---|---|
| `<drishti-number>` | `NumberInput` | a number or null; the form gets the plain digits | Up, Down a step; Page Up, Page Down a big step; Home, End the bounds; Enter reads what was typed |
| `<drishti-slider>` | `Slider` | a number, or `[low, high]` with `range`; the form gets `low,high` | Right, Up a step; Left, Down back (swapped right to left); Page keys; Home, End |
| `<drishti-masked>` | `MaskedInput` | the masked text, or the characters alone with `valueAs: 'raw'` | typing and paste keep the shape; Backspace over a mark removes the character before it |
| `<drishti-tags>` | `TagsInput` | a list of words; the form gets one entry per tag | Enter, comma or semicolon adds; Backspace in an empty field goes to the tags; on a tag the arrows move, Delete removes |
| `<drishti-accordion>` | `Accordion` | the open sections' ids | Enter, Space open and close; Down, Up, Home, End move between headings |
| `<drishti-wizard>` | `Wizard` | the current step's id | the buttons; a step in the list goes back, or forward past done steps |

```html
<form>
  <drishti-number name="notional" label="Notional" min="0" step="100000" value="2500000"></drishti-number>
  <drishti-masked name="account" label="Account" mask="AA-999999" required></drishti-masked>
  <drishti-tags name="desks" label="Desks"></drishti-tags>
  <button>Send</button>
</form>
```

- **Masks.** `9` is a digit, `A` a letter, `*` either; any other character is a fixed mark, and `\` before a slot character makes it one. A character removed in the middle moves the ones after it up a slot; in a mask that mixes letters and digits, one that then no longer fits its slot is dropped.
- **Checks.** A tag may be refused by `pattern`, by `only` (the suggestions alone) or by the page's `check(tag)` returning words; a wizard
  step's `check()` returns words (or a promise of them) to keep the person on the step.
- **Attributes.** `label`, `value`, `min`, `max`, `step`, `mask`, `required`, `disabled`, `readonly` and `name` are read when the element joins
  the page; lists (a slider's ticks, a tag's suggestions, sections, steps) are given as `el.options = {...}`.
