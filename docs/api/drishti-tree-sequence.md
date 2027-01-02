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

# drishti-tree-sequence

Sequence diagrams: participants, lifelines, events, statuses

Bundle `elements/drishti-tree-sequence/drishti_tree_sequence.js`, global `Drishti.elements.tree_sequence`, declarations `elements/drishti-tree-sequence/drishti-tree-sequence.d.ts`; layer 5, stability [stable](../POLICY.md#stability-tiers), since 3.7.0, bundle 41,472 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-visual`](drishti-visual.md), [`drishti-tree-core`](drishti-tree-core.md), [`drishti-tree-spans`](drishti-tree-spans.md) |
| Provides | `tree.part`: `sequence` |
| Custom elements | `<drishti-sequence>` |

## drishti_sequence-view.js

### class `Sequence`

The class a sequence diagram is: see SequenceOptions for what it takes.

#### `new Sequence(host, options)`

| Parameter | Type | Meaning |
|---|---|---|
| `host` | `HTMLElement` | the element it fills |
| `options` | `import('./drishti_sequence.js').SequenceOptions` |  |

#### `Sequence.on(name, fn)`

Listens to an event of SEQUENCE_EVENTS.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `fn` | `function(Object): void` |  |

Returns `function(): void`: stops it.

#### `Sequence.timeText(t)`

The text of a time on the gutter and in the words of an arrow.

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `number` |  |

Returns `string`.

#### `Sequence.select(id, o)`

Selects an event (null: none), scrolls it into view and says it.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `?string` |  |
| `[o]` | `{silent: boolean}` |  |

Returns `void`.

#### `Sequence.step(dir)`

Selects the event one step on (+1) or back (-1) in time order.

| Parameter | Type | Meaning |
|---|---|---|
| `dir` | `number` |  |

Returns `?string`: the id.

#### `Sequence.setAxis(a)`

Changes the axis.

| Parameter | Type | Meaning |
|---|---|---|
| `a` | `('time'\|'ordinal')` |  |

Returns `void`.

#### `Sequence.foldGroup(group, folded)`

Folds or unfolds a group (its lifelines become one, or are many again).

| Parameter | Type | Meaning |
|---|---|---|
| `group` | `string` |  |
| `folded` | `boolean` |  |

Returns `void`.

#### `Sequence.zoom(f, about)`

Zooms the rows about the view's middle.

| Parameter | Type | Meaning |
|---|---|---|
| `f` | `number` | above 1 spreads the rows |
| `[about]` | `number` | a y in pixels of the whole (default: the view's middle) |

Returns `void`.

#### `Sequence.pan(fraction)`

Scrolls by a fraction of the view (negative: earlier).

| Parameter | Type | Meaning |
|---|---|---|
| `fraction` | `number` |  |

Returns `void`.

#### `Sequence.reset()`

Shows the first scale and the top again.

Returns `void`.

#### `Sequence.applyTransaction(t)`

Adds, updates and removes events (a live feed), applied at most every live.throttleMs. A reader at the bottom follows; another gets "N new".

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{add: Object[], update: Object[], remove: string[]}` |  |

Returns `{queued: number}`: how many changes were taken.

#### `Sequence.flush()`

Applies what the throttle held.

Returns `void`.

#### `Sequence.destroy()`

Stops the timers and watchers and empties the host.

Returns `void`.

## drishti_sequence-model.js

### class `SequenceModel`

The pure state of a sequence diagram.

#### `new SequenceModel(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `import('./drishti_sequence.js').SequenceOptions` |  |

#### `SequenceModel.onChange(fn)`

Listens to every change.

| Parameter | Type | Meaning |
|---|---|---|
| `fn` | `function(Object): void` |  |

Returns `function(): void`.

#### `SequenceModel.lifelines()`

The lifelines now (folded groups as one).

Returns `SequenceLifeline[]`.

#### `SequenceModel.groups()`

The group names.

Returns `string[]`.

#### `SequenceModel.isFolded(g)`

Whether a group is folded.

| Parameter | Type | Meaning |
|---|---|---|
| `g` | `string` |  |

Returns `boolean`.

#### `SequenceModel.foldGroup(group, folded)`

Folds or unfolds a group.

| Parameter | Type | Meaning |
|---|---|---|
| `group` | `string` |  |
| `folded` | `boolean` |  |

Returns `boolean`: whether it changed.

#### `SequenceModel.setAxis(a)`

Changes the axis.

| Parameter | Type | Meaning |
|---|---|---|
| `a` | `('time'\|'ordinal')` |  |

Returns `string`: the axis now.

#### `SequenceModel.event(id)`

One event by id, or null.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `?Object`.

#### `SequenceModel.select(id)`

Selects an event (null: none).

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `?string` |  |

Returns `?string`: the id selected.

#### `SequenceModel.step(id, dir)`

The id one step from an event in time order (from none: the first for +1, the last for -1); the end stays at the end.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `?string` |  |
| `dir` | `number` |  |

Returns `?string`.

#### `SequenceModel.nextCritical(id)`

The next critical event after one (wrapping), in time order.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `?string` |  |

Returns `?string`.

#### `SequenceModel.applyTransaction(t)`

Adds, updates and removes events. An update merges the given fields.

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{add: Object[], update: Object[], remove: string[]}` |  |

Returns `{added: number, updated: number, removed: number}`.

#### `SequenceModel.zoom(f)`

Zooms the rows (above 1: further apart).

| Parameter | Type | Meaning |
|---|---|---|
| `f` | `number` |  |

Returns `number`: the scale.

#### `SequenceModel.reset()`

Shows the rows at the first scale again.

Returns `number`.

#### `SequenceModel.height(rowH)`

The height of everything in pixels.

| Parameter | Type | Meaning |
|---|---|---|
| `rowH` | `number` |  |

Returns `number`.

#### `SequenceModel.width(colW)`

The width of everything in pixels.

| Parameter | Type | Meaning |
|---|---|---|
| `colW` | `number` |  |

Returns `number`.

#### `SequenceModel.layout(w)`

The layout of a window: only the lifelines and rows in view (virtual in both directions), activation bars and axis ticks.

| Parameter | Type | Meaning |
|---|---|---|
| `w` | `{top: number, height: number, rowH: number, colW: number, left?: number, width?: number}` | pixels |

Returns `{lifelines: SequenceLifeline[], rows: SequenceRow[], activations: Object[], ticks: Object[], total: number, width: number}`.

#### `SequenceModel.yOf(id, rowH)`

The y in pixels of an event's row, or -1.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `rowH` | `number` |  |

Returns `number`.

#### `SequenceModel.xOf(pid, colW)`

The x in pixels of a lifeline by participant id, or -1.

| Parameter | Type | Meaning |
|---|---|---|
| `pid` | `string` |  |
| `colW` | `number` |  |

Returns `number`.

#### `SequenceModel.table()`

Every event as a table, the text alternative: critical rows first (in time order) when `critical` is set, else time order. A restricted label stays restricted (the caller writes it).

Returns `{head: string[], rows: Array<Array<*>>}`.

#### `SequenceModel.name(id, atText)`

The words a screen reader gets for an event: "&lt;at&gt; &lt;from&gt; to &lt;to&gt;: &lt;label&gt;, &lt;status&gt;" (a restricted value reads its words).

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |
| `[atText]` | `string` | the time as the view writes it (default: the number) |

Returns `string`.

## drishti_sequence-element.js

### `defineSequenceElement(registry, win)`

Defines &lt;drishti-sequence&gt; in a registry (once; the part does it when it loads in a page).

| Parameter | Type | Meaning |
|---|---|---|
| `[registry]` | `CustomElementRegistry` | default: the window's |
| `[win]` | `Window` | the window whose HTMLElement the element extends |

Returns `boolean`: whether it was defined now.

## drishti_sequence.js

### `SEQUENCE_PART`

The part's name.

### `SEQUENCE_EVENTS`

The events a Sequence emits.

### `SEQUENCE_LINES`

Line styles of a status (line style and glyph, never colour alone).

### `SEQUENCE_ENDS`

Arrow ends of a status.

### `SEQUENCE_ELEMENT`

The custom element's tag.

### `install(root)`

Defines &lt;drishti-sequence&gt; in a page (a part has no install hook: this runs when the part loads in a window).

| Parameter | Type | Meaning |
|---|---|---|
| `root` | `Window` |  |

Returns `void`.

## Types of drishti-tree-sequence

### `SequenceLifeline` : `Object`

One lifeline as laid out.

| Name | Type | Meaning |
|---|---|---|
| `id` | `string` | the participant's id, or "group:&lt;name&gt;" for a folded group |
| `x` | `number` | its centre in pixels |
| `label` | `string` | the words at the head of the line |
| `folded` | `boolean` | a group drawn as one lifeline |
| `group` | `?string` | the group the participant is in |
| `badge` | `number` | events inside a folded group (between its own members) |

### `SequenceRow` : `Object`

One event row as laid out.

| Name | Type | Meaning |
|---|---|---|
| `id` | `string` | the event's id |
| `y` | `number` | top of its row in pixels |
| `fromX` | `number` | where the arrow starts, in pixels |
| `toX` | `number` | where the arrow ends, in pixels |
| `self` | `boolean` | an arrow on its own lifeline |
| `line` | `string` | 'solid', 'dashed' or 'dotted' |
| `end` | `string` | 'arrow', 'cross' or 'none' |
| `glyph` | `string` | the arrow head of the kind ('arrow', 'open', 'dot', 'square', 'none') |
| `tone` | `?string` | the colour word of the arrow, or null |
| `label` | `*` | a text or a restricted value |
| `critical` | `boolean` | one of the events listed as critical |
| `selected` | `boolean` | the picked event |
| `broken` | `boolean` | the time axis was pushed down here to keep two events apart |

### `SequenceParticipant` : `Object`

One participant (a lifeline). Order given is left to right; absent, derived from the events in first-seen order.

| Name | Type | Meaning |
|---|---|---|
| `id` | `string` | a unique name for the participant |
| `label` | `string` | the words at the head of its lifeline |
| `[group]` | `string` | participants with the same group fold into one lifeline when `groups: 'folded'` |

### `SequenceEvent` : `Object`

One event (an arrow between two lifelines, or a self event when `to` is absent or equals `from`).

| Name | Type | Meaning |
|---|---|---|
| `id` | `string` | a unique name for the event |
| `from` | `string` | participant id |
| `[to]` | `string` | the receiving participant's id |
| `at` | `number` | time (epoch ms) or an ordinal; ties keep input order |
| `[kind]` | `string` | a host word, a key of `kinds` |
| `label` | `(string\|import('../../drishti-values/src/drishti_index.js').RestrictedValue)` | may be a restricted value |
| `[status]` | `string` | a host word, a key of `statuses` |
| `[tone]` | `string` | a SPAN_TONES member |
| `[link]` | `string` | where the event leads |
| `[values]` | `Object<string, (string\|number\|boolean\|null\|import('../../drishti-values/src/drishti_index.js').RestrictedValue)>` | other figures the host keeps with the event |

### `SequenceOptions` : `Object`

The options of `new Sequence(host, options)` (contract C2 of the wave-2 specs; lane T builds it, drishti-views' `sequence` kind calls it). Host words (kinds, statuses, tones) are data: the library holds no domain vocabulary.

| Name | Type | Meaning |
|---|---|---|
| `[participants]` | `SequenceParticipant[]` | the lifelines, left to right |
| `events` | `SequenceEvent[]` | the arrows |
| `[axis]` | `'time'\|'ordinal'` | default 'ordinal' (equal steps in `at` order) |
| `[kinds]` | `Object<string, {label: string, glyph?: 'arrow'\|'open'\|'dot'\|'square'\|'none', opens?: boolean, closes?: boolean}>` | default one kind, arrow |
| `[statuses]` | `Object<string, {label: string, tone?: string, line?: 'solid'\|'dashed'\|'dotted', end?: 'arrow'\|'cross'\|'none'}>` | each status word's look |
| `[critical]` | `string[]` | event ids drawn emphasised and listed first in the table alternative |
| `[groups]` | `'open'\|'folded'` | whether groups start folded |
| `[now]` | `function(): number` | the clock (default: the machine's) |
| `[unit]` | `string` | the unit of `at`, when it is not epoch milliseconds |
| `[density]` | `string` | 'comfortable', 'compact' or 'terminal' |
| `[live]` | `{throttleMs: number}` | default 200 |
| `[height]` | `number` | the view's height in pixels (default 420) |
| `[label]` | `string` | the name of the list for a screen reader (default "Sequence diagram") |
| `[formatTime]` | `function(number): string` | a time as text (default: the unit, an ISO time for epoch milliseconds, else the number) |
