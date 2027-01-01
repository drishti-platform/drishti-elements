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
# Element contract: the rows editor (line items in a form)

A list of records a reader adds, removes and reorders. It is a live `drishti-form` over one array of objects, so controls, checks,
keyboard, words and style are the form's. Source of the shape: Rachana level 1.13, 2.21.7 (field type `rows`). Library:
the lazy part `rows` of `drishti-inputs-forms` (class `Rows`; no tag of its own). After `loadPart('drishti-inputs-forms', 'rows')` every
form draws a field that names `widget: 'rows'` (no `items`; its `options` are the options below) as this editor.

## Options

| Name | Type | Default | Meaning |
|---|---|---|---|
| `fields` | list (1..20) of `{id, label, type, options, currency, required, readonly}` | required | the fields of a row; `rows`, `file`, `password`, `code` and `hidden` are left out (the compiler refuses them) |
| `min`, `max` | integer | `0` (`1` with `required`), `50` | the fewest and most records; `max` is at most 200 |
| `rows` | records | `min` empty rows | the starting records; more than `max` are cut |
| `name` | text | `rows` | the field's id, as the server names its problems |
| `label`, `itemLabel` | text | "Lines", "Line" | the list and one record |
| `readonly`, `locale` | | | as the form's |

Field types: `text`, `textarea`, `number`, `integer`, `money`, `boolean`, `date`, `time`, `datetime`, `enum`; any other is text.

## Value, events, methods

| Name | Meaning |
|---|---|
| `drishti:change {rows}` | a cell changed, or a row was added, removed or moved |
| `getValue()` | the records in the reader's order |
| `setRows(rows)` | replaces them; the same records again draw nothing |
| `setProblems(problems)` | the server's words by path: `lines[3].amount`, or `lines` for the list; cleared when rows are added, removed or moved |
| `validate()` | `{ok, errors}` with the field's own paths |

Row rules are not run by the element; the host runs them and passes their words to `setProblems`. A move keeps the whole record, so a key
field travels with its row.

## Accessibility and keyboard

As `drishti-form`'s repeatable groups: each record is a named group; move up, move down and Remove are native buttons named for their
record; adding and removing are announced.
