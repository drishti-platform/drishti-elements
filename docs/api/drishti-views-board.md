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

# drishti-views-board

A board of cards in columns and lanes

Bundle `elements/drishti-views-board/drishti_views_board.js`, global `Drishti.elements.views_board`, declarations `elements/drishti-views-board/drishti-views-board.d.ts`; layer 4, stability [stable](../POLICY.md#stability-tiers), since 3.7.0, bundle 27,361 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-visual`](drishti-visual.md), [`drishti-views-core`](drishti-views-core.md) |
| Provides | `views.part`: `board` |
| Custom elements | `<drishti-board>` |

## drishti_board-view.js

### class `Board`

The board component.

#### `new Board(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` | the element it fills |
| `options` | `BoardOptions` |  |

#### `Board.on(name, fn)`

Listens to an event of BOARD_EVENTS.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `fn` | `function(Object): void` |  |

Returns `function(): void`: stops listening.

#### `Board.select(id)`

Selects a card (emits select with its row and link).

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `?string` |  |

Returns `void`.

#### `Board.applyTransaction(t)`

Adds, replaces and removes cards; a card whose column changed moves, and it is told once a second at most.

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{add?: Object[], update?: Object[], remove?: string[]}` |  |

Returns `void`.

#### `Board.setCounts(c)`

New counts per column from the host, drawn at once.

| Parameter | Type | Meaning |
|---|---|---|
| `c` | `(Object\|function)` | the host's counts |

Returns `void`.

#### `Board.destroy()`

Removes the component's drawing and stops it.

Returns `void`.

### `BOARD_EVENTS`

Every event the board emits (on board.on, and as drishti:board-&lt;name&gt; on its host).

### `BOARD_WORDS`

The words the board says; a host passes `words` to say them its own way.

## drishti_board-model.js

### class `BoardModel`

The board's data.

#### `new BoardModel(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `{rows: Object[], key?: string, columns: BoardColumns, lanes?: {field: string, order?: string[], labels?: Object<string, string>}, card?: Object, counts?: (Object\|function(string, ?string): ?number), otherLabel?: string}` |  |

#### `BoardModel.onChange(fn)`

Calls fn after every change.

| Parameter | Type | Meaning |
|---|---|---|
| `fn` | `function(): void` |  |

Returns `function(): void`: stops listening.

#### `BoardModel.get(id)`

The row of an id.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `?Object`: the row.

#### `BoardModel.setCounts(c)`

New counts per column from the host.

| Parameter | Type | Meaning |
|---|---|---|
| `c` | `(Object\|function)` | the host's counts |

Returns `void`.

#### `BoardModel.columns()`

The columns of the board.

Returns `Array<{value: string, label: string, other: boolean}>`: the columns drawn, in order.

#### `BoardModel.lanes()`

The swimlanes.

Returns `Array<{value: string, label: string}>`: the lanes (one unnamed lane when the board has none).

#### `BoardModel.ids(lane, column)`

The cards of a cell.

| Parameter | Type | Meaning |
|---|---|---|
| `lane` | `string` |  |
| `column` | `string` |  |

Returns `string[]`: the ids of the cards in a cell, in the order given.

#### `BoardModel.rows(lane, column)`

The rows of a cell.

| Parameter | Type | Meaning |
|---|---|---|
| `lane` | `string` |  |
| `column` | `string` |  |

Returns `Object[]`: the rows of a cell.

#### `BoardModel.count(column, lane)`

The number a header shows: the host's when it gave one (for a column, or a lane's cell), else the cards held, said to be only those.

| Parameter | Type | Meaning |
|---|---|---|
| `column` | `string` |  |
| `[lane]` | `?string` | a lane value for one cell; absent: the whole column |

Returns `{n: number, host: boolean, held: number}`.

#### `BoardModel.applyTransaction(t)`

Adds, replaces and removes cards; answers the cards whose cell changed.

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{add?: Object[], update?: Object[], remove?: string[]}` |  |

Returns `Array<{id: string, from: {column: string, lane: string}, to: {column: string, lane: string}}>`.

#### `BoardModel.table(cells)`

The cards as table rows: Lane, Column, then the card's title, chips and measure as text.

| Parameter | Type | Meaning |
|---|---|---|
| `cells` | `function(Object): string[]` | the card's text cells (the view's) |

Returns `string[][]`.

### `OTHER`

The key of the "Other" column (a column value that is not in the host's order).

**Deprecated:** internal, nothing replaces it: the next major stops exporting it.

## drishti_board-element.js

### `BOARD_ELEMENT`

The element's tag name.

### `defineBoardElement(registry, win)`

Defines &lt;drishti-board&gt; in a registry (once).

| Parameter | Type | Meaning |
|---|---|---|
| `[registry]` | `CustomElementRegistry` | default: the window's |
| `[win]` | `Window` | the window whose HTMLElement the element extends |

Returns `boolean`: whether it was defined now.

## drishti_board.js

### `BOARD_PART`

The part's name.

### `install(root)`

Registers &lt;drishti-board&gt; in a page (the part calls it when it loads); nothing under Node.

| Parameter | Type | Meaning |
|---|---|---|
| `root` | `Object` | the page's window |

Returns `void`.

## Types of drishti-views-board

### `BoardColumns` : `Object`

| Name | Type | Meaning |
|---|---|---|
| `field` | `string` | the row's field that names its column |
| `order` | `string[]` | the column values, left to right |
| `[labels]` | `Object<string, string>` | the words of a column value |
| `[other='show']` | `('show'\|'hide')` | rows whose value is not in `order`: an "Other" column, or left out and counted |

### `BoardOptions` : `Object`

The options of the board component.

| Name | Type | Meaning |
|---|---|---|
| `rows` | `Object[]` | the cards' rows |
| `[key='id']` | `string` | the field that identifies a row |
| `columns` | `import('./drishti_board-model.js').BoardColumns` | which row field says the column, and the columns in order |
| `[lanes]` | `{field: string, order?: string[], labels?: Object<string, string>}` | horizontal bands |
| `card` | `{title: string, chips?: Array<(string\|{field: string, tone?: string})>, measure?: {field: string, format?: function(*): string}, link?: string}` | which fields draw a card |
| `[counts]` | `(Object<string, (number\|Object<string, number>)>\|function(string, ?string): ?number)` | the host's counts per column (or per lane then column) |
| `[paged=false]` | `boolean` | the rows arrive in pages: a count the host did not give is said to be "loaded" |
| `[move=false]` | `boolean` | the keyboard and a drag raise `move` |
| `[density='compact']` | `('comfortable'\|'compact'\|'terminal')` | how tight the cards are |
| `[height=360]` | `number` | the height of a column's scroll window in pixels |
| `[words]` | `Object<string, string>` | the board's words over BOARD_WORDS |
| `[label]` | `string` | the name for a screen reader (default "Board") |
| `[now]` | `function(): number` | the clock (the announcements' pace) |

### `BoardData` : `Object`

The `panel.data` of a `board` panel (ViewModel contract 1.4); `columns` and `counts` are literal, the rest are field names.

| Name | Type | Meaning |
|---|---|---|
| `dataset` | `string` | the dataset of the cards |
| `id` | `string` | the field that identifies a card |
| `column` | `string` | the field that says which column a card is in |
| `title` | `string` | the field with the card's title |
| `columns` | `Array<{value: string, label: string}>` | literal, in order |
| `[lane]` | `string` | the field that puts a card in a horizontal lane |
| `[chips]` | `string[]` | fields shown as chips on a card |
| `[measure]` | `string` | the field with the card's figure |
| `[fmt]` | `string` | the format name of that figure |
| `[counts]` | `{dataset: string, column: string, count: string, lane?: string}` | the host's column counts when not every card is sent |

### `SpansKindData` : `Object`

The `panel.data` of a `spans` panel (carried kind; registered with the three new ones in one views module, one loader helper).

| Name | Type | Meaning |
|---|---|---|
| `dataset` | `string` | the dataset of the spans |
| `id` | `string` | the field that identifies a span |
| `start` | `string` | the field with the start |
| `[end]` | `string` | the field with the end |
| `[parent]` | `string` | the field naming the parent span |
| `label` | `string` | the field with the words |
| `[status]` | `string` | the field with the status word |
| `[kind]` | `string` | the field with the span's type |
| `[after]` | `string` | the field with the ids it waits for |
| `[mode]` | `'tree'\|'gantt'\|'timeline'` | how the spans are arranged |
| `[measures]` | `Array<{field: string, label?: string, fmt?: string, additive?: boolean}>` | the figures shown beside each span |
| `[tones]` | `Object<string, string>` | status word to tone |

### `SequenceKindData` : `Object`

The `panel.data` of a `sequence` panel (`critical` is a boolean field).

| Name | Type | Meaning |
|---|---|---|
| `dataset` | `string` | the dataset of the events |
| `id` | `string` | the field that identifies an event |
| `from` | `string` | the field with the sender |
| `[to]` | `string` | the field with the receiver |
| `at` | `string` | the field with the time or order |
| `label` | `string` | the field with the words on the arrow |
| `[kind]` | `string` | the field with the kind word |
| `[status]` | `string` | the field with the status word |
| `[critical]` | `string` | the boolean field that emphasises an event |
| `[axis]` | `'time'\|'ordinal'` | whether the axis follows real time or equal steps |
| `[participants]` | `{dataset: string, id: string, label: string, group?: string}` | the dataset of the lifelines and its fields |
| `[statuses]` | `Object<string, {label: string, tone?: string, line?: string, end?: string}>` | each status word's look |
