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

# drishti-inputs-runs

Work that is running or waiting, and what it reports: the runs of a job as a bar or steps, one job's run as a card, a reader's notices, the Save bar of changes and of a selection, and the file list of an upload

Bundle `elements/drishti-inputs-runs/drishti_inputs_runs.js`, global `Drishti.elements.inputs_runs`, declarations `elements/drishti-inputs-runs/drishti-inputs-runs.d.ts`; layer 3, stability [preview](../POLICY.md#stability-tiers), since 5.3.0, bundle 46,210 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-inputs-core`](drishti-inputs-core.md) |
| Custom elements | `<drishti-bulk-bar>`, `<drishti-job>`, `<drishti-notice-list>`, `<drishti-progress>`, `<drishti-upload-list>` |

## drishti_runs-model.js

### `RUN_STATES`

The states a painter knows; any other word is drawn as its own text (an open set).

### `RUN_ENDS`

The states that end a run, each raising its event once.

### `MAX_STEPS`

The most step words a progress panel takes.

### `MAX_RUNS`

The most runs a progress panel draws, the newest included.

### `normalizeRun(r)`

One run row kept to its shape: text where text is drawn, numbers checked, percent kept to 0..100 (absent: null), the result left as is.

| Parameter | Type | Meaning |
|---|---|---|
| `r` | `Object` | a row of a job: entry |

Returns `{id: string, state: string, step: ?number, of: ?number, percent: ?number, words: string, started: string, ended: string, by: string, result: *}`.

### `normalizeRuns(rows, last)`

The rows of a job: entry kept to their shape, newest first as given, at most `last` of them (1..50).

| Parameter | Type | Meaning |
|---|---|---|
| `rows` | `Array&lt;Object&gt;` |  |
| `[last=50]` | `number` |  |

Returns `Array&lt;Object&gt;`.

### `stepWords(steps)`

The step words of a progress panel: 1..12 texts (more are cut at 12; none: null, so the run's words are used).

| Parameter | Type | Meaning |
|---|---|---|
| `steps` | `*` |  |

Returns `?string[]`.

### class `RunWatch`

Remembers each run's state across row updates and says which runs have just ended: an end event once per run, and never for a run that was already ended the first time it was seen (a page opened after the run ended does not react to it).

#### `new RunWatch()`

A watch that has seen no rows yet: the first rows close the runs already ended, without an event.

#### `RunWatch.update(runs)`

Takes the newest rows; answers the runs that ended since the last rows, each with the state that ended it.

| Parameter | Type | Meaning |
|---|---|---|
| `runs` | `Array&lt;Object&gt;` | normalised run rows |

Returns `Array&lt;{state: string, run: Object}&gt;`.

### class `Pacer`

The redraw pacer of level 1.5: request() asks for a paint; paints come at most once per animation frame, or once per everyMs when it is above 0. The paint function reads the newest state when it runs, so a skipped request costs nothing and an older answer is never drawn after a newer one. A hidden page has no animation frames: its paint waits until it is shown.

#### `new Pacer(win, everyMs, paint)`

| Parameter | Type | Meaning |
|---|---|---|
| `win` | `Window` | the page's window (its requestAnimationFrame, setTimeout and clock) |
| `everyMs` | `number` | the least time between paints; 0: one animation frame |
| `paint` | `function(): void` |  |

#### `Pacer.request()`

Asks for a paint (one is pending at a time).

Returns `void`.

#### `Pacer.cancel()`

Drops a pending paint.

Returns `void`.

### `timeText(v, locale)`

A time as text in the reader's locale (date and time); a value that is not a time is its own text.

| Parameter | Type | Meaning |
|---|---|---|
| `v` | `*` | an ISO 8601 text, a number of milliseconds or a Date |
| `[locale]` | `string` |  |

Returns `{iso: string, text: string}`: iso: for &lt;time datetime&gt; (empty when not a time).

### `FIELD_TYPES`

The field types a notice kind may declare; any other is drawn as text.

### `fieldText(v, type, o)`

A notice field's value as text by its declared type.

| Parameter | Type | Meaning |
|---|---|---|
| `v` | `*` |  |
| `type` | `string` | one of FIELD_TYPES (any other: text) |
| `[o]` | `{yes: string, no: string, locale: string}` | the words for a boolean |

Returns `string`.

### `noticeRow(row, o)`

One notice kept to its shape, with the kind's declared fields as label and text.

| Parameter | Type | Meaning |
|---|---|---|
| `row` | `Object` | a row of the host's notices table |
| `o` | `{keyField: string, kinds: Object&lt;string, {title: string, fields: Array&lt;{id: string, label: string, type: string}&gt;}&gt;}` |  |

Returns `{key: string, title: string, at: {iso: string, text: string}, kind: string, kindTitle: string, unread: boolean, fields: Array&lt;{id: string, label: string, text: string}&gt;}`.

## drishti_bulk-model.js

### `BULK_MAX`

The most records a bulk contract takes (2.21.6).

### `bulkMax(v)`

The row limit: a whole number in 1..500, else 500.

| Parameter | Type | Meaning |
|---|---|---|
| `v` | `*` |  |

Returns `number`.

### class `Pending`

Pending changes by row key, in the order the rows were first changed.

#### `new Pending(max)`

| Parameter | Type | Meaning |
|---|---|---|
| `max` | `number` |  |

#### `Pending.change(key, field, value, o)`

One cell's new value; a value equal to the original takes the change back.

| Parameter | Type | Meaning |
|---|---|---|
| `key` | `string` | the row's key |
| `field` | `string` |  |
| `value` | `*` |  |
| `[o]` | `{original: *, version: *}` |  |

Returns `boolean`: false: a new row past the limit, or no key or field.

#### `Pending.records()`

The changed rows to send, one record per row: its key, the changed values and the version it was read at.

Returns `Array&lt;{key: string, values: Object, version: *}&gt;`.

#### `Pending.clear()`

Forgets every change.

Returns `void`.

#### `Pending.cells()`

The cells not saved yet, for the table or grid to mark: [{key, field}] in the order the rows were first changed.

Returns `Array&lt;{key: string, field: string}&gt;`.

#### `Pending.has(key, field)`

Whether a cell (or, without a field, any cell of the row) is not saved yet.

| Parameter | Type | Meaning |
|---|---|---|
| `key` | `string` |  |
| `[field]` | `string` |  |

Returns `boolean`.

### `bulkProblems(problems, sent)`

The server's problems against the records sent: those naming `records[i].&lt;field&gt;` go to the cell, the rest are general words.

| Parameter | Type | Meaning |
|---|---|---|
| `problems` | `Object&lt;string, string&gt;` |  |
| `sent` | `Array&lt;{key: string}&gt;` |  |

Returns `{cells: Array&lt;{key: string, field: string, words: string}&gt;, general: string[]}`.

## drishti_upload-model.js

### `replyFacts(reply)`

A reply kept to {handle, name, bytes, mediaType, checks}; everything else (a hash above all) is dropped.

| Parameter | Type | Meaning |
|---|---|---|
| `reply` | `Object` |  |

Returns `{handle: string, name: string, bytes: number, mediaType: string, checks: Array&lt;{name: string, ok: boolean, words: string}&gt;}`.

### `refusedWords(facts)`

Why a reply's file is not a value: '' or the failed checks' words; null when it is accepted.

| Parameter | Type | Meaning |
|---|---|---|
| `facts` | `{handle: string, checks: Array}` |  |

Returns `?string`.

### `maxFiles(multiple)`

The most files a field holds: a whole number from 1; anything else is 1.

| Parameter | Type | Meaning |
|---|---|---|
| `multiple` | `*` |  |

Returns `number`.

### `endings(accept)`

The name endings of an accept list (media types are the server's to check).

| Parameter | Type | Meaning |
|---|---|---|
| `[accept]` | `string[]` |  |

Returns `string[]`.

### `sizeText(bytes)`

A size in words: 512 B, 1.5 KB, 2 GB.

| Parameter | Type | Meaning |
|---|---|---|
| `bytes` | `number` |  |

Returns `string`.

### `limitBytes(maxBytes)`

The size ceiling in bytes: a whole number above 0; anything else is none (0).

| Parameter | Type | Meaning |
|---|---|---|
| `maxBytes` | `*` |  |

Returns `number`.

### `zoneHint(ends, limit, max)`

The zone's line under its title (layout U1): ".jsonl, .gz or .zip · up to 2 GB · 4 files at most"; each part only when it applies.

| Parameter | Type | Meaning |
|---|---|---|
| `ends` | `string[]` | the accepted endings |
| `limit` | `number` | the size ceiling in bytes (0: none) |
| `max` | `number` | the most files |

Returns `string`.

### `stateWords(kind, percent)`

A card's state in words: sending (with its percent), done, failed (a check failed) or refused.

| Parameter | Type | Meaning |
|---|---|---|
| `kind` | `('sending'\|'done'\|'failed'\|'refused')` |  |
| `[percent]` | `number` |  |

Returns `string`.

## drishti_progress.js

### class `Progress`

The runs of a job: the newest as a bar or steps, the earlier ones as a list. Events: done {run}, failed {run}, cancelled {run}, cancel {id}.

#### `new Progress(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` |  |
| `options` | `Object` | rows, steps, states, cancel, last, label, empty, every (docs/element-contracts/drishti-progress.md) |

#### `Progress.setRows(rows)`

Takes new rows (the live path): the end events are decided now, the paint follows within the cap.

| Parameter | Type | Meaning |
|---|---|---|
| `rows` | `Array&lt;Object&gt;` | run rows, newest first |

Returns `void`.

#### `Progress.cancelRefused(id)`

The host did not cancel the run (refused, or the reader withdrew): Cancel is offered again.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `void`.

#### `Progress.getValue()`

The rows last given.

Returns `Array&lt;Object&gt;`.

#### `Progress.setValue(rows)`

Same as setRows (the element's value property).

| Parameter | Type | Meaning |
|---|---|---|
| `rows` | `Array&lt;Object&gt;` |  |

Returns `void`.

#### `Progress.focus()`

Moves the focus to Cancel when it is offered (else nothing: the panel has no other control).

Returns `void`.

#### `Progress.destroy()`

Takes the component out of its element and drops a pending paint.

Returns `void`.

## drishti_notice-list.js

### class `NoticeList`

A reader's notices. Events: open {key}, mark {key}.

#### `new NoticeList(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` |  |
| `options` | `Object` | rows, keyField, kinds, label, empty, every (docs/element-contracts/drishti-notice-list.md) |

#### `NoticeList.setRows(rows)`

Takes new rows (the live path); the paint follows within the cap.

| Parameter | Type | Meaning |
|---|---|---|
| `rows` | `Array&lt;Object&gt;` | the reader's notices |

Returns `void`.

#### `NoticeList.getValue()`

The rows last given.

Returns `Array&lt;Object&gt;`.

#### `NoticeList.setValue(rows)`

Same as setRows (the element's value property).

| Parameter | Type | Meaning |
|---|---|---|
| `rows` | `Array&lt;Object&gt;` |  |

Returns `void`.

#### `NoticeList.focus()`

Moves the focus to the active notice (the reader's own request; the list never takes the focus by itself).

Returns `void`.

#### `NoticeList.destroy()`

Takes the component out of its element and drops a pending paint.

Returns `void`.

## drishti_job.js

### class `JobCard`

One job's newest run as a card. Events: cancel {id} (only without a cancel hook); done, failed, cancelled {run} come from the progress inside and bubble.

#### `new JobCard(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` |  |
| `options` | `Object` | rows, title, steps, states, cancel, every, hooks.cancel (docs/element-contracts/drishti-job.md) |

#### `JobCard.setRows(rows)`

Takes new rows (the live path).

| Parameter | Type | Meaning |
|---|---|---|
| `rows` | `Array&lt;Object&gt;` | run rows, newest first |

Returns `void`.

#### `JobCard.getValue()`

The rows last given.

Returns `Array&lt;Object&gt;`.

#### `JobCard.setValue(rows)`

Same as setRows (the element's value property).

| Parameter | Type | Meaning |
|---|---|---|
| `rows` | `Array&lt;Object&gt;` |  |

Returns `void`.

#### `JobCard.focus()`

Moves the focus to Cancel when it is offered.

Returns `void`.

#### `JobCard.destroy()`

Takes the component out of its element; a late hook answer is ignored.

Returns `void`.

## drishti_bulk-bar.js

### class `BulkBar`

Pending changes and a selection of rows, with their buttons. Events: change {count}, save {records}, discard {}, action {id, keys}.

#### `new BulkBar(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` |  |
| `options` | `Object` | max, actions, label (docs/element-contracts/drishti-bulk-bar.md) |

#### `BulkBar.change(key, field, value, o)`

A cell changed (typed, pasted or filled). False when it is not taken: a save is in flight, or a new row past the limit.

| Parameter | Type | Meaning |
|---|---|---|
| `key` | `string` |  |
| `field` | `string` |  |
| `value` | `*` |  |
| `[o]` | `{original: *, version: *}` |  |

Returns `boolean`.

#### `BulkBar.setSelection(keys)`

The rows ticked in the table or grid.

| Parameter | Type | Meaning |
|---|---|---|
| `keys` | `string[]` |  |

Returns `void`.

#### `BulkBar.saved()`

The server took the save: the changes are forgotten.

Returns `void`.

#### `BulkBar.failed(words)`

The save did not happen (refused, or not confirmed): every change stays.

| Parameter | Type | Meaning |
|---|---|---|
| `[words]` | `string` | the server's words |

Returns `void`.

#### `BulkBar.setProblems(problems)`

The server's problems by `records[i].&lt;field&gt;`: every change stays. Returns the cells for the table or grid to mark.

| Parameter | Type | Meaning |
|---|---|---|
| `problems` | `Object&lt;string, string&gt;` |  |

Returns `{cells: Array&lt;{key: string, field: string, words: string}&gt;, general: string[]}`.

#### `BulkBar.getValue()`

The pending records.

Returns `Array&lt;Object&gt;`.

#### `BulkBar.unsaved()`

The cells not saved yet ([{key, field}]), for the table or grid to draw its "not saved" marks; they follow every change event.

Returns `Array&lt;{key: string, field: string}&gt;`.

#### `BulkBar.isUnsaved(key, field)`

Whether a cell (or, without a field, any cell of the row) is not saved yet.

| Parameter | Type | Meaning |
|---|---|---|
| `key` | `string` |  |
| `[field]` | `string` |  |

Returns `boolean`.

#### `BulkBar.focus()`

Moves the focus to the first button that stands.

Returns `void`.

## drishti_upload-list.js

### class `UploadList`

Chosen files on their way to the server. Events: send {id, file}, remove {id, handle}, files {files}, refused {name, reason}, ready {ready}.

#### `new UploadList(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` |  |
| `options` | `Object` | accept, multiple, maxBytes, label, hint, disabled (docs/element-contracts/drishti-upload-list.md) |

#### `UploadList.add(files)`

Takes chosen files (a drop does this). With one file allowed the new one replaces the old; a file of another ending, above the size ceiling or above the most files is a refused card.

| Parameter | Type | Meaning |
|---|---|---|
| `files` | `File[]` |  |

Returns `void`.

#### `UploadList.setProgress(id, loaded, total)`

The host's report of bytes sent; ignored for a line that is gone or finished.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `loaded` | `number` |  |
| `[total]` | `number` | the file's size when not given |

Returns `void`.

#### `UploadList.setReply(id, reply)`

The server's typed reply. A failed check or no handle refuses the file.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `reply` | `Object` | {handle, name, bytes, mediaType, checks: [{name, ok, words}]} |

Returns `boolean`: true when the file became a value.

#### `UploadList.setRefused(id, words, checks)`

The server (or the host) refused the file: its words (or its failed checks) are shown and it is never a value.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `[words]` | `string` |  |
| `[checks]` | `Array&lt;{name: string, ok: boolean, words: string}&gt;` |  |

Returns `void`.

#### `UploadList.remove(id, refocus)`

Drops a card and raises remove {id, handle} (handle '' while it was still going up: the host stops the send; nothing for a file that was never sent).

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `[refocus]` | `boolean` | the reader pressed Remove or Cancel: the focus moves to the next card's button, else to the zone |

Returns `void`.

#### `UploadList.getValue()`

The accepted replies, in the order of the files.

Returns `Array&lt;{handle: string, name: string, bytes: number, mediaType: string, checks: Array}&gt;`.

#### `UploadList.clear()`

Only empty can be set (a handle is the server's to give): drops every card.

Returns `void`.

#### `UploadList.setDisabled(off)`

Turns the zone and every button off or on.

| Parameter | Type | Meaning |
|---|---|---|
| `off` | `boolean` |  |

Returns `void`.

#### `UploadList.focus()`

Focuses the drop zone.

Returns `void`.

#### `UploadList.destroy()`

Takes the component out of its element.

Returns `void`.

## drishti_index.js

### `install(root)`

Starts drishti-inputs-runs in a page (the bundle calls it when it loads; nothing happens without a document): defines its elements.

| Parameter | Type | Meaning |
|---|---|---|
| `root` | `Window` |  |

Returns `void`.
