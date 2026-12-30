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
hold a value are form-associated, like the everyday value inputs ([in a form](#in-a-form)).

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

## In a form

The value inputs are form-associated: select, multi-select, combobox, switch, tree picker, the date, date range, time and date-and-time
pickers, the number input, slider, masked text and tags. The element itself is the form's field, so give it a `name` once and nothing else: no
hidden input is needed, and a second field of the same name would make `form.elements[name]` a list. A plain `<form>` submits the value
under that name (a list as one entry per item, a date range as `from/to`, a switch that is on as `on`), turns the input off with a disabled
fieldset and asks it whether it is valid. `form.reset()` puts back the value the element started with.

```html
<form id="order">
  <drishti-select name="ccy" label="Currency" options-json='{"options": ["USD", "EUR"], "value": "EUR"}'></drishti-select>
  <button>Send</button>
  <button type="reset">Reset</button>
</form>
```

```js
const form = document.getElementById('order');
form.addEventListener('submit', (e) => { e.preventDefault(); console.log(new FormData(form).get('ccy')); });
form.elements.ccy.value = 'USD';          // reads and sets the input
```

A page that draws a select in code uses `selectElement`; give the `name` among the element's attributes or the options:

```js
const inputs = Drishti.elements.libs['drishti-inputs-core'];
const ccy = inputs.selectElement(document, { options: ['USD', 'EUR'], label: 'Currency' }, { name: 'ccy' });
form.prepend(ccy);
```

The class used on a plain element of your own (`new Select(div, { name: 'ccy' })`) adds a hidden input of the name instead. The same
inputs from a screen written in Sutra are described in [option schemas](../topics/sutra-options.md).

### Hook attributes of a drawn form

A form's `pathAttr`, `submitHook` and a field's `hook` or `optionHook` name `data-*` attributes your page's handlers find. A name that
starts with `on` (in any case) is refused with a `TypeError` before the form draws.

