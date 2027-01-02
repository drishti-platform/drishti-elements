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

Use the grid for rows of records that a person reads, sorts, filters, groups or edits: a trade blotter, a position list, a limits table, a work queue.
It draws only the rows in view, so a long list stays fast, and it can hold rows in the browser or fetch them from your server in blocks.

Do not use it for a handful of values (a plain table or a form reads better), or to compute figures a server owns: totals the server gives are shown as given.

## Editing and its event

A change raises `drishti:edit-transaction` with `{id, source, status, proposalId, message, edits}`; each edit is `{rowId, colId, field, old, value}`. `rowId` comes from the `rowKey` option (a field or a list of fields), else the row's `id`, else its place in the rows. A row known only by its place can be edited, but once rows are removed or replaced a change made before then (undo, redo, an unsaved or proposed change, a refusal) can no longer be told to its row: it is refused in words and nothing is written. Give such a grid a `rowKey`.

Copy and cut write text a spreadsheet would run as a formula after a `'`; a paste into a grid removes only a `'` that copy would have added (one followed by `=`, `+`, `-`, `@`, a tab or a carriage return, in text that is not a figure).

A Sutra host may turn editing on and hear the event, but it cannot approve or refuse an edit: that is the page's `writeBack` or `propose` hook.

## Accessibility

The grid is one tab stop with the ARIA grid role. Arrows move cell by cell, Home and End jump along the row, Page Up and Page Down move by a screen,
Space selects a row or opens a group, Enter or F2 edits a cell and Escape leaves it. Give it a `label` (the default is its `title`) so a screen reader
can name it. The full key list is in the [accessibility guide](../topics/accessibility.md).
