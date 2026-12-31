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

# Element contract: the bulk bar (selection and Save for many rows)

The bar beside a table or grid that holds many pending cell changes, or a selection, until one send. The table or grid draws the cells and
the ticks. Source of the shape: Rachana level 1.13, 2.21.6 (`form.bulk`, `each:`). Library: `drishti-inputs-more` (class `BulkBar`). The
tag, the export and the painter use come with the registration. It calls no contract and confirms nothing: the host does both.

## Options

| Name | Type | Default | Meaning |
|---|---|---|---|
| `max` | integer 1..500 | `500` | the most rows in one send (the contract input's `max`) |
| `actions` | list of `{id, label}` | none | the actions on selected rows |
| `label` | text | "Changes to many rows" | names the region |

## Methods

| Name | Meaning |
|---|---|
| `change(key, field, value, {original, version}?)` | a cell changed; equal to `original` takes it back. `false` while a save is in flight, or for a new row past `max` (the bar says so) |
| `setSelection(keys)` | the ticked rows |
| `saved()` | the server took the save: the changes are forgotten |
| `failed(words)` | the save did not happen: every change stays |
| `setProblems(problems)` | the server's words by `records[i].<field>`: every change stays; returns `{cells: [{key, field, words}], general}` for the table to mark |
| `getValue()` | the pending records `{key, values, version?}`, in the order the rows were first changed |
| `unsaved()` | the cells not saved yet, `[{key, field}]`: the table or grid draws its "not saved" marks from them after each `drishti:change` |
| `isUnsaved(key, field?)` | whether that cell (without `field`: any cell of the row) is not saved yet |

## Events

| Event | Detail | When |
|---|---|---|
| `drishti:change` | `{count}` | the pending rows changed |
| `drishti:save` | `{records}` | the reader pressed Save: once until the host answers |
| `drishti:discard` | `{}` | the reader pressed Discard |
| `drishti:action` | `{id, keys}` | an action on the selection; off while it is empty or above `max` |

## Accessibility and keyboard

`role="region"` with `aria-label`; the counts are a `role="status"` line; refusals are listed in words and announced politely. Every
control is a native button, reached by Tab and pressed by Enter or Space. The bar is hidden when there is nothing pending, selected or to
say. Text only (`textContent`).

Classes `di-bulk-*` in `staging/drishti-inputs-more/drishti_job-bulk.css`.
