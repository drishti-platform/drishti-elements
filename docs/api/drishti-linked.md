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

# drishti-linked

Linked and live, the headless part: one columnar frame per page (views over shared columns), typed selection contexts, the one coordinator that applies the other panels' brushes and asks the server for every figure again, the page clock (as-of follow, fixed or a date) and the partial, thinned and stale marks

Bundle `elements/drishti-linked/drishti_linked.js`, global `Drishti.elements.linked`, declarations `elements/drishti-linked/drishti-linked.d.ts`; layer 3, stability stable, since 3.9.0, bundle 34,012 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-data-core`](drishti-data-core.md) |

## drishti_interact.js

### `NAMES`

The ViewModel's names for linking and the clock: the only place this library spells them.

### `PAGE_GROUP`

The group a panel joins when its mapping names none: the page's one group.

### `DEFAULT_BRUSH`

What a panel publishes when its mapping says nothing, by kind (the painter's default of each kind; a mapping's `brush` overrides it).

### `readInteract(panel)`

What a panel's `interact` says, resolved.

| Parameter | Type | Meaning |
|---|---|---|
| `panel` | `Object` | a ViewModel panel ({id, kind, interact?, data?}) |

Returns `?{joins: boolean, as: string, brush: ?string, by: string[], group: string, publishes: boolean}`: null: the view says nothing (the panel is not linked).

### `entryOf(panel)`

The dataset (data entry) a panel reads, by the view's own reference.

| Parameter | Type | Meaning |
|---|---|---|
| `panel` | `Object` |  |

Returns `?string`.

### `clockWordOf(panel)`

The clock word of a panel's table: follow, fixed or a date (YYYY-MM-DD); null when the Sutra said nothing.

| Parameter | Type | Meaning |
|---|---|---|
| `panel` | `Object` |  |

Returns `?string`.

## drishti_contexts.js

### `keysContext(ids)`

A context of row ids.

| Parameter | Type | Meaning |
|---|---|---|
| `ids` | `Array` |  |

Returns `{kind: string, ids: Array}`.

### `filterContext(tree)`

A context of a filter tree.

| Parameter | Type | Meaning |
|---|---|---|
| `tree` | `Object` |  |

Returns `{kind: string, tree: Object}`.

### `rangeContext(field, from, to)`

A context of an interval of one field (an end that is null is open).

| Parameter | Type | Meaning |
|---|---|---|
| `field` | `string` |  |
| `from` | `*` |  |
| `to` | `*` |  |

Returns `{kind: string, field: string, from: *, to: *}`.

### `pickContext(by, picks)`

A pick of marks by fields: one value per field, or a list of such picks (several bars): the filter context of "desk in RATES, FX".

| Parameter | Type | Meaning |
|---|---|---|
| `by` | `string[]` |  |
| `picks` | `Array&lt;Array&gt;` | each an array of one value per field of by |

Returns `{kind: string, tree: Object}`.

### `isContext(c)`

Whether a value is a context of a known kind, well formed.

| Parameter | Type | Meaning |
|---|---|---|
| `c` | `*` |  |

Returns `boolean`.

### `treeOf(ctx, keyFields)`

The tree a context stands for on an entry whose rows are keyed by `keyFields`.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` |  |
| `keyFields` | `string[]` | the entry's key columns (needed by a keys context) |

Returns `?Object`: the tree, or null when the context selects nothing it can name (a keys context on an entry without a key).

### `andTrees(trees)`

The AND of trees (nulls left out), flattened; null when there is none.

| Parameter | Type | Meaning |
|---|---|---|
| `trees` | `Array&lt;?Object&gt;` |  |

Returns `?Object`.

### `treeKey(t)`

A stable text for a tree (the same filter always gives the same text): a cache key and a test of "did it change".

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `?Object` |  |

Returns `string`.

### `bitsOf(table, tree, o)`

The rows of a table that pass a tree, as a bitmap. A leaf on a field the table lacks passes every row when `lenient` (the field is another entry's; the server applies it), else is refused. A leaf on a masked column is always refused: a brush cannot probe a masked value.

| Parameter | Type | Meaning |
|---|---|---|
| `table` | `Object` | a ColumnTable |
| `tree` | `?Object` |  |
| `[o]` | `{lenient: boolean}` |  |

Returns `BitSet`.

### `fieldsOf(t, into)`

The fields a tree names.

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `?Object` |  |
| `[into]` | `Set&lt;string&gt;` |  |

Returns `Set&lt;string&gt;`.

### class `FilterRefused`

An error code a caller can read: `masked-column` (the field is masked), `unknown-column`.

#### `new FilterRefused(code, field)`

| Parameter | Type | Meaning |
|---|---|---|
| `code` | `string` |  |
| `field` | `string` |  |

## drishti_marks.js

### `marksOf(a)`

The marks of an answer, normalised and frozen.

| Parameter | Type | Meaning |
|---|---|---|
| `a` | `?Object` | an answer ({version, partial, cap, rowsSeen, thinned, rule, historical, stale, asOfNotices?, liveOnly?}) |

Returns `Readonly&lt;{version: ?{epoch: number, seq: number}, partial: boolean, cap: ?number, rowsSeen: ?number, thinned: boolean, rule: ?string, historical: boolean, stale: boolean, liveOnly: boolean, notices: string[]}&gt;`.

### `withMarks(marks, change)`

The marks with some fields changed (a stale mark set by the coordinator, a partial mark set by the frame when it windows an entry).

| Parameter | Type | Meaning |
|---|---|---|
| `marks` | `Object` |  |
| `change` | `Object` |  |

Returns `Object`.

### `sameVersion(a, b)`

Whether two answers are of one snapshot (the same epoch and seq): what makes the figures of one brush agree.

| Parameter | Type | Meaning |
|---|---|---|
| `a` | `?{epoch: number, seq: number}` |  |
| `b` | `?{epoch: number, seq: number}` |  |

Returns `boolean`.

### `markWords(m)`

The marks in words, for a panel's status line (none when nothing is marked).

| Parameter | Type | Meaning |
|---|---|---|
| `m` | `Object` | marksOf(...) |

Returns `string[]`.

### `officialRefusal(m)`

Why an official or sign-off figure cannot be taken from this answer, or null when it can: a partial or thinned answer is refused, never cut.

| Parameter | Type | Meaning |
|---|---|---|
| `m` | `Object` |  |

Returns `?string`.

## drishti_clock.js

### class `PageClock`

The one clock of a page.

#### `new PageClock(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `[o]` | `{value: *, bus: ?Object}` | value: the first as-of (default live); bus: an EventBus whose `asof.changed` this clock follows |

#### `PageClock.set(v)`

Moves the clock; listeners hear one change when the value is different.

| Parameter | Type | Meaning |
|---|---|---|
| `v` | `*` |  |

Returns `boolean`: whether it changed.

#### `PageClock.onChange(fn)`

Listens to changes.

| Parameter | Type | Meaning |
|---|---|---|
| `fn` | `function(Object): void` |  |

Returns `function(): void`: stops listening.

#### `PageClock.resolve(entry, word)`

How an entry reads the clock now.

| Parameter | Type | Meaning |
|---|---|---|
| `entry` | `string` |  |
| `word` | `?string` | follow \| fixed \| YYYY-MM-DD \| null (null: says nothing, so it is read as today's: live) |

Returns `{mode: string, value: *, pinned: boolean}`: mode: follow \| fixed \| date \| none; value: the as-of to ask with; pinned: show the "pinned" chip.

#### `PageClock.follows(word)`

Whether a step of the clock makes the entry read again (only an entry that follows it).

| Parameter | Type | Meaning |
|---|---|---|
| `word` | `?string` |  |

Returns `boolean`.

#### `PageClock.liveOnly(entry, word, capabilities)`

Whether an entry cannot be shown at the clock now: the clock is in the past and the table cannot answer as-of.

| Parameter | Type | Meaning |
|---|---|---|
| `entry` | `string` |  |
| `word` | `?string` |  |
| `[capabilities]` | `{asOf: boolean}` | what the table can do (absent: assume it can) |

Returns `boolean`.

#### `PageClock.reset()`

Forgets the pins of `fixed` entries (a new page).

Returns `void`.

#### `PageClock.dispose()`

Stops listening to the bus.

Returns `void`.

## drishti_page-frame.js

### class `PageFrame`

The one owner of the columns a page's panels show.

#### `new PageFrame(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `[o]` | `{limits: ?Object, reader: ?function(Object): Promise&lt;Object&gt;}` | limits: override of LIMITS; reader: ({entry, query, asOf, signal}) answers an entry (the host's adapter) |

#### `PageFrame.declare(name, spec)`

Declares a data entry of the page.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `[spec]` | `{key: ?string[], cap: ?number, detail: ?string, asOf: ?string, capabilities: ?Object}` | key: the key columns; cap: the entry's row cap; asOf: follow \| fixed \| a date; capabilities: {asOf: false} for a table that cannot answer as-of |

Returns `PageFrame`: this.

#### `PageFrame.entry(name)`

What was declared for an entry.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |

Returns `?Object`: what was declared.

#### `PageFrame.entries()`

The declared entries.

Returns `string[]`: the declared entries.

#### `PageFrame.ingest(name, request, answer)`

Keeps an answer. The entry's current slot becomes this one.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `request` | `{query: ?Object, asOf: *}` | what was asked (the key of the slot) |
| `answer` | `Object` | {table \| rows, names?, version, partial, cap, rowsSeen, thinned, rule, historical, stale, liveOnly} |

Returns `Object`: the slot's marks.

#### `PageFrame.slotOf(name)`

The slot an entry now shows.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |

Returns `?Object} the slot: {table, marks, mode, bytes, request`.

#### `PageFrame.has(name, request)`

Whether the frame already holds the answer of this request (a cache hit, no read).

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `request` | `{query: ?Object, asOf: *}` |  |

Returns `boolean`.

#### `PageFrame.restore(name, request)`

Makes the held answer of an earlier request the entry's current one again (stepping back to a date already read).

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `request` | `{query: ?Object, asOf: *}` |  |

Returns `boolean`: whether it was held.

#### `PageFrame.mark(name, change)`

Sets one entry's marks (the coordinator marks an answer stale).

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `change` | `Object` | fields of the marks to change |

Returns `void`.

#### `PageFrame.view(name, o)`

A view over an entry for one panel.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `[o]` | `{columns: ?string[], detail: ?string, id: ?string}` |  |

Returns `FrameView`.

#### `PageFrame.snapshot()`

The {epoch, seq} of each entry's answer, by entry: the snapshot a brush reads.

Returns `Object`: the versions by entry.

#### `PageFrame.bytes()`

The bytes of column buffers held.

Returns `number`: the bytes.

#### `PageFrame.dispose()`

Drops everything (sign-out, a change of identity): the frame holds only what this reader may see.

Returns `void`.

### class `FrameView`

A panel's window over an entry's columns.

#### `new FrameView(frame, name, o)`

| Parameter | Type | Meaning |
|---|---|---|
| `frame` | `PageFrame` |  |
| `name` | `string` | the entry |
| `[o]` | `{columns: ?string[], detail: ?string, id: ?string}` |  |

#### `FrameView.setFilter(f)`

Sets the filter (hide) and the highlight (mark) of this view. The change event fires when either differs from before.

| Parameter | Type | Meaning |
|---|---|---|
| `f` | `{filter: ?Object, highlight: ?Object}` | trees |

Returns `boolean`: whether anything changed.

#### `FrameView.indices()`

The rows held that pass the filter, in the table's order. A windowed entry is not filtered here (the server filters it).

Returns `Uint32Array`.

#### `FrameView.highlighted()`

The rows held that pass the highlight (a bitmap), or null when nothing is highlighted.

Returns `?Object`: a BitSet.

#### `FrameView.row(i)`

One row as a small object reading the columns (made when asked; nothing else makes row objects).

| Parameter | Type | Meaning |
|---|---|---|
| `i` | `number` | the row number in the table |

Returns `?Object`.

#### `FrameView.on(type, fn)`

Listens to changes: `change` {reason: filter \| data \| marks, length}.

| Parameter | Type | Meaning |
|---|---|---|
| `type` | `string` | only 'change' |
| `fn` | `function(Object): void` |  |

Returns `function(): void`: stops listening.

#### `FrameView.dispose()`

Lets go of the view.

Returns `void`.

### `LIMITS`

The proposed caps (C1 and the owner's decision of 2026-12-11): rows and bytes per entry, bytes per page.

## drishti_coordinator.js

### class `LinkCoordinator`

The one coordinator of a page's linking.

#### `new LinkCoordinator(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `{frame: Object, clock: ?Object, debounce: ?number, schedule: ?function, cancel: ?function, toWire: ?function(Object): *, fallback: ?Object}` | frame: a PageFrame; clock: a PageClock; debounce: ms (default 150); schedule(fn, ms) and cancel(handle): timers (default setTimeout and clearTimeout); toWire(tree): the host's form of a filter tree (default: the tree itself); fallback: the mapping a panel without `interact` takes (default none: not linked) |

#### `LinkCoordinator.register(panel, o)`

Registers a panel.

| Parameter | Type | Meaning |
|---|---|---|
| `panel` | `Object` | a ViewModel panel ({id, kind, interact?, asOf?, data: {dataset}}) |
| `[o]` | `{entry: ?string, view: ?Object, ask: ?function(Object): Promise&lt;Object&gt;, onAnswer: ?function(Object, Object): void}` | entry: the dataset (default: the panel's); view: its FrameView; ask(request): the server's answer for this panel's figures; onAnswer(answer, request) |

Returns `?Object`: the panel's resolved mapping, or null when it is not linked.

#### `LinkCoordinator.unregister(id)`

Removes a panel and its brush.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `void`.

#### `LinkCoordinator.publish(id, ctx)`

Publishes a brush of a panel: it replaces the panel's earlier one.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` | the publishing panel |
| `ctx` | `Object` | a context (contexts.js) |

Returns `{ok: boolean, reason: ?string}`.

#### `LinkCoordinator.clear(id)`

Clears a panel's brush.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `boolean`: whether it had one.

#### `LinkCoordinator.clearGroup(group)`

Clears every brush of a group (Shift+Esc).

| Parameter | Type | Meaning |
|---|---|---|
| `[group]` | `string` | default: the page's |

Returns `number`: how many brushes went.

#### `LinkCoordinator.contexts(group)`

The brushes of a group, by panel.

| Parameter | Type | Meaning |
|---|---|---|
| `[group]` | `?string` |  |

Returns `Object&lt;string, Object&gt;`.

#### `LinkCoordinator.filterFor(id)`

What a panel receives: the AND of the other panels' contexts of its group.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `{filter: ?Object, highlight: ?Object, from: string[]}`.

#### `LinkCoordinator.flush()`

Runs what is due now instead of waiting for the timer, and resolves when everything asked has been answered or dropped.

Returns `Promise&lt;void&gt;`.

#### `LinkCoordinator.dispose()`

Stops listening to the clock and drops every panel and brush.

Returns `void`.
