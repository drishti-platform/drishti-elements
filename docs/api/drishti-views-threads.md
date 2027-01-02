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

# drishti-views-threads

Threaded discussion over a dataset

Bundle `elements/drishti-views-threads/drishti_views_threads.js`, global `Drishti.elements.views_threads`, declarations `elements/drishti-views-threads/drishti-views-threads.d.ts`; layer 4, stability [stable](../POLICY.md#stability-tiers), since 3.7.0, bundle 29,434 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-visual`](drishti-visual.md), [`drishti-views-core`](drishti-views-core.md) |
| Provides | `views.part`: `threads` |
| Custom elements | `<drishti-threads>` |

## drishti_threads-view.js

### class `Threads`

The threads component.

#### `new Threads(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` | the element it fills |
| `options` | `ThreadsOptions` |  |

#### `Threads.on(name, fn)`

Listens to an event of THREADS_EVENTS.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `fn` | `function(Object): void` |  |

Returns `function(): void`: stops listening.

#### `Threads.select(id)`

Selects a message (emits select with its link).

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `?string` |  |

Returns `void`.

#### `Threads.openThread(id, open)`

Opens or closes a thread.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `open` | `boolean` |  |

Returns `void`.

#### `Threads.applyTransaction(t)`

Adds, replaces and removes messages.

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{add?: Object[], update?: Object[], remove?: string[]}` |  |

Returns `void`.

#### `Threads.stream(id, meta)`

A provisional message that is being written (a streamed answer): words are added with append, it becomes a normal message with commit, or disappears with abort. It is never in a live region.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `meta` | `{author: *, role?: string, thread?: string, at?: *}` |  |

Returns `{id: string, append: function(string): void, commit: function(Object=): void, abort: function(string=): void}`.

#### `Threads.destroy()`

Removes the component's drawing and stops it.

Returns `void`.

### `THREADS_EVENTS`

Every event the threads component emits (on threads.on, and as drishti:threads-&lt;kebab-name&gt; on its host).

### `THREADS_WORDS`

The words the component says; a host passes `words` to say them its own way.

## drishti_threads-model.js

### class `ThreadsModel`

The threads' data: messages, threads, open state, counts, windows.

#### `new ThreadsModel(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `{messages: ThreadMessage[], open?: ('all'\|'last'\|string[]), counts?: (Object<string, number>\|function(string): ?number), threadTitle?: function(string): string}` |  |

#### `ThreadsModel.onChange(fn)`

Listens to the model.

| Parameter | Type | Meaning |
|---|---|---|
| `fn` | `function(): void` | called after every change |

Returns `function(): void`: stops listening.

#### `ThreadsModel.get(id)`

The message of an id.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `?Object`: the message held (a copy of its fields).

#### `ThreadsModel.applyTransaction(t)`

Adds, replaces and removes messages (a row of an update that is not held is added).

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{add?: ThreadMessage[], update?: ThreadMessage[], remove?: string[]}` |  |

Returns `void`.

#### `ThreadsModel.setOpen(id, open)`

Opens or closes a thread.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `open` | `boolean` |  |

Returns `void`.

#### `ThreadsModel.isOpen(id)`

Whether a thread is open.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `boolean`: whether the thread is open.

#### `ThreadsModel.groups()`

The threads in order of their first message, each with its messages in order of time then arrival, the count to show and whether it is the host's.

Returns `Array<{id: string, title: string, messages: Object[], count: number, loaded: boolean, open: boolean}>`.

#### `ThreadsModel.items()`

The rows to draw top to bottom: a heading per thread and, for an open thread, its messages.

Returns `Array<{type: ('head'\|'message'), key: string, group: Object, message?: Object, index?: number}>`.

#### `ThreadsModel.setHeight(key, px)`

Takes the height a row was measured at.

| Parameter | Type | Meaning |
|---|---|---|
| `key` | `string` | a message id or "h:&lt;thread&gt;" |
| `px` | `number` | the height measured |

Returns `boolean`: whether it changed.

#### `ThreadsModel.window(top, height, overscan)`

The rows in view: the index range to draw (a little beyond the edges) and the space above and below it.

| Parameter | Type | Meaning |
|---|---|---|
| `top` | `number` | the scroll position |
| `height` | `number` | the view's height |
| `[overscan=3]` | `number` | rows beyond each edge |

Returns `{start: number, end: number, before: number, after: number, total: number}`.

#### `ThreadsModel.topOf(key)`

Where a row starts.

| Parameter | Type | Meaning |
|---|---|---|
| `key` | `string` |  |

Returns `number`: the top of a row (-1 when it is not drawn: a closed thread).

#### `ThreadsModel.indexOf(key)`

The place of a row.

| Parameter | Type | Meaning |
|---|---|---|
| `key` | `string` |  |

Returns `number`: the row's index in items(), or -1.

#### `ThreadsModel.begin(id, meta)`

A provisional message (streaming): it holds no words yet.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `meta` | `{author: *, role?: string, thread?: string, at?: *}` |  |

Returns `void`.

#### `ThreadsModel.append(id, words)`

Adds words to a provisional message.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `words` | `string` | added to the end of the provisional message |

Returns `boolean`: whether it is one.

#### `ThreadsModel.commit(id, o)`

Keeps a provisional message.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `[o]` | `{ref?: string, body?: string}` | the message becomes a normal one (under a new id, with another body, when given) |

Returns `boolean`: whether it was one.

#### `ThreadsModel.abort(id)`

Drops a provisional message.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `boolean`: whether a provisional message was removed (nothing of it stays).

#### `ThreadsModel.table()`

The messages as table rows: Thread, Time, Author, Role, State, Message.

Returns `string[][]`.

### `THREAD_ROW`

The estimated height of a message and of a thread's heading, in pixels (a measured height replaces the estimate).

**Deprecated:** internal, nothing replaces it: the next major stops exporting it.

### `timeOf(at)`

**Deprecated:** internal, nothing replaces it: the next major stops exporting it.

The time of a message as a number: a number is itself, a Date its time, a string its parsed date; anything else is NaN (sorted last).

| Parameter | Type | Meaning |
|---|---|---|
| `at` | `*` |  |

Returns `number`.

## drishti_threads-element.js

### `THREADS_ELEMENT`

The element's tag name.

### `defineThreadsElement(registry, win)`

Defines &lt;drishti-threads&gt; in a registry (once).

| Parameter | Type | Meaning |
|---|---|---|
| `[registry]` | `CustomElementRegistry` | default: the window's |
| `[win]` | `Window` | the window whose HTMLElement the element extends |

Returns `boolean`: whether it was defined now.

## drishti_threads.js

### `THREADS_PART`

The part's name.

### `install(root)`

Registers &lt;drishti-threads&gt; in a page (the part calls it when it loads); nothing under Node.

| Parameter | Type | Meaning |
|---|---|---|
| `root` | `Object` | the page's window |

Returns `void`.

## Types of drishti-views-threads

### `ThreadMessage` : `Object`

One message of a thread, as the component holds it.

| Name | Type | Meaning |
|---|---|---|
| `id` | `string` | a unique name for the message |
| `[thread]` | `string` | the thread it belongs to (absent: the one unnamed thread) |
| `author` | `(string\|import('../../drishti-values/src/drishti_index.js').RestrictedValue)` | text, or a restricted value |
| `[role]` | `string` | the author's role, in the host's words |
| `at` | `(number\|string\|Date)` | when it was written |
| `body` | `(string\|import('../../drishti-values/src/drishti_index.js').RestrictedValue)` | text (untrusted), or a restricted value |
| `[state]` | `string` | a host word, a key of `states` |
| `[labels]` | `string[]` | short words shown on the message |
| `[link]` | `string` | where the message leads |

### `ThreadsOptions` : `Object`

The options of the threads component.

| Name | Type | Meaning |
|---|---|---|
| `messages` | `import('./drishti_threads-model.js').ThreadMessage[]` | the messages to show |
| `[states]` | `Object<string, {label: string, tone?: string, glyph?: string}>` | the host's message states (words are the host's) |
| `[markup='basic']` | `('plain'\|'basic')` | how a body is read (always inert) |
| `[counts]` | `(Object<string, number>\|function(string): ?number)` | the host's message count per thread; without it a thread shows the messages held and says "loaded" |
| `[threadTitle]` | `function(string): string` | a thread's title from its value |
| `[composer]` | `(HTMLElement\|function(HTMLElement): void)` | the host's own composer, put under the threads (the component never posts) |
| `[open='all']` | `('all'\|'last'\|string[])` | which threads are open at the start |
| `[density='compact']` | `('comfortable'\|'compact'\|'terminal')` | how tight the messages are |
| `[height=420]` | `number` | the scroll window's height in pixels |
| `[bodyMax=2000]` | `number` | characters of a body drawn before "Show all" |
| `[words]` | `Object<string, string>` | the component's words over THREADS_WORDS |
| `[label]` | `string` | the name for a screen reader (default "Messages") |
| `[now]` | `function(): number` | the clock (the announcement's pace) |

### `ThreadData` : `Object`

The `panel.data` of a `thread` panel, a dataset kind like `grid` (ViewModel contract 1.4); every value except `markup` and `states` is a field name of the dataset. A row click fires the panel's row event exactly as `grid` does. Bodies are drawn by `inertContent` (no second Markdown code).

| Name | Type | Meaning |
|---|---|---|
| `dataset` | `string` | the dataset of the messages |
| `id` | `string` | the field that identifies a message |
| `author` | `string` | the field with the author |
| `at` | `string` | the field with the time |
| `body` | `string` | the field with the text |
| `[thread]` | `string` | the field messages group by |
| `[role]` | `string` | the field with the author's role |
| `[state]` | `string` | the field with the state word |
| `[labels]` | `string` | a list field |
| `[markup]` | `'plain'\|'basic'` | how a body is read |
| `[states]` | `Object<string, {label: string, tone?: string}>` | each state word's words and colour |
