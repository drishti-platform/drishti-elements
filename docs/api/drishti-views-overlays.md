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

# drishti-views-overlays

Dialogs and drawers over the view (contract 1.5, part B), the form answer, the form fields of password, checklist, radio, file, code and hidden, and an action's menu

Bundle `elements/drishti-views-overlays/drishti_views_overlays.js`, global `Drishti.elements.views_overlays`, declarations `elements/drishti-views-overlays/drishti-views-overlays.d.ts`; layer 4, stability [stable](../POLICY.md#stability-tiers), since 3.7.0, bundle 37,340 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-views-core`](drishti-views-core.md) |
| Provides | `views.part`: `overlays` |

## drishti_overlays-words.js

### `OVERLAY_WORDS`

The words registered.

## drishti_overlays-manager.js

### class `OverlayManager`

The overlays of one ViewHandle.

#### `new OverlayManager(handle)`

| Parameter | Type | Meaning |
|---|---|---|
| `handle` | `Object` | the ViewHandle |

#### `OverlayManager.ids()`

The open overlays.

Returns `string[]`: the ids open now, the first opened first.

#### `OverlayManager.frame(id)`

The frame of a panel an open overlay draws.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` | the panel's id |

Returns `?Object`.

#### `OverlayManager.root()`

The element the overlays and the notices live in, beside the view's root (a bind that draws the whole view again leaves it alone).

Returns `HTMLElement`.

#### `OverlayManager.open(id)`

Opens an overlay (already open: drawn again from the host's answer).

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `string` |  |

Returns `Promise<boolean>`: whether it is open.

#### `OverlayManager.refresh()`

The overlays open now drawn again from the host's answer (after a bind changed the state).

Returns `Promise<void>`.

#### `OverlayManager.close(id, by)`

Closes an overlay: the one named, else the one on top. Its close effects run after; focus goes back to what had it.

| Parameter | Type | Meaning |
|---|---|---|
| `id` | `?string` | null: the top one |
| `[by='effect']` | `string` | effect, dismiss or replaced |

Returns `Promise<boolean>`: whether one was closed.

#### `OverlayManager.notice(el)`

Shows a notice in the view's tray (a polite status line), above everything but an open overlay.

| Parameter | Type | Meaning |
|---|---|---|
| `el` | `HTMLElement` |  |

Returns `void`.

#### `OverlayManager.dispose()`

Closes every overlay and takes the layer out.

Returns `void`.

## drishti_overlays-answer.js

### `answer(handle, id, ans)`

**Deprecated:** internal; will be removed at the next major.

Applies a FormAnswer to the form it answers.

| Parameter | Type | Meaning |
|---|---|---|
| `handle` | `Object` | the ViewHandle |
| `id` | `string` | the form panel's id |
| `ans` | `Object` | the FormAnswer |

Returns `void`.

### `apply(handle, id, ans, where)`

**Deprecated:** internal; will be removed at the next major.

A FormAnswer applied (handle.answer): its problems and notice shown, a refused answer runs nothing, a sent or cancelled one runs its effects (the state writes go into the next bind; notify, host, open and close are handed on), and `go` is followed through the route event.

| Parameter | Type | Meaning |
|---|---|---|
| `handle` | `Object` | the ViewHandle |
| `id` | `string` | the form panel's id |
| `ans` | `*` | the FormAnswer |
| `[where]` | `Object` | {panel, trigger, mark} |

Returns `Promise<{effects: Object[], problems: Object[], state: Object<string, *>, outcome: string}>`.

### `noticeEl(ctx, n, gone)`

**Deprecated:** internal; will be removed at the next major.

A Notice drawn: its icon (the author's, hidden from assistive technology), its words, and a Dismiss button when `dismiss` is true.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `n` | `Object` | the Notice {text, tone?, icon?, dismiss?} |
| `[gone]` | `function(): void` | called when the reader dismisses it |

Returns `HTMLElement`.

## drishti_overlays-fields.js

### `prepare(ctx, panel, I)`

**Deprecated:** internal; will be removed at the next major.

What the form is drawn from when it has a field of contract 1.5: the schema (the painter's own, the six types written for the Form), the starting values (a password's never among them), and the widgets of the fields the Form has no widget for.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `panel` | `Object` | the form panel |
| `I` | `Object` | the drishti-inputs library |

Returns `{schema: Object, value: Object, widgets: Object}`.

## drishti_overlays-menu.js

### `menu(handle, panelId, a, button)`

**Deprecated:** internal; will be removed at the next major.

Opens (or closes, when open) the menu of an action under its button.

| Parameter | Type | Meaning |
|---|---|---|
| `handle` | `Object` | the ViewHandle |
| `panelId` | `string` | the panel the action belongs to |
| `a` | `Object` | the ActionView with a menu |
| `button` | `HTMLElement` |  |

Returns `void`.

## drishti_overlays-card.js

### `markCard(handle, spec)`

**Deprecated:** internal; will be removed at the next major.

Opens the card of a mark.

| Parameter | Type | Meaning |
|---|---|---|
| `handle` | `Object` | the ViewHandle |
| `spec` | `{id?: string, title: string, mark?: {field?: string, value?: *, label?: string}, anchor?: (HTMLElement\|{x: number, y: number, width?: number, height?: number}), sheet?: boolean, ask?: function(): Promise<{panels: Object[], title?: string}>, panels?: Object[], drill?: {page: string, field?: string}, onFilter?: function(): *, onAction?: function(Object): *}` |  |

Returns `Promise<{el: HTMLElement, close: function(string=): void}>`.

## drishti_overlays-star.js

### `starMenu(handle, button, spec)`

**Deprecated:** internal; will be removed at the next major.

Opens (or closes, when open) the star menu under its button.

| Parameter | Type | Meaning |
|---|---|---|
| `handle` | `Object` | the ViewHandle |
| `button` | `HTMLElement` |  |
| `spec` | `{list?: {name: string, label?: string}[], current?: string, save?: boolean, onSave?: function({name: string, state: Object}): *, onApply?: function(string): *}` |  |

Returns `void`.

## drishti_overlays.js

### `OVERLAYS_PART`

The part's name.

### `overlays(handle)`

The overlay manager of a view handle.

| Parameter | Type | Meaning |
|---|---|---|
| `handle` | `Object` | the ViewHandle |

Returns `Object`: the page's overlay manager.
