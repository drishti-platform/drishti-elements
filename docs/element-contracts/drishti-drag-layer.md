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

# Element contract: the drag layer of a painted view (`DragLayer`, `viewDrag`)

Dragging as an input gesture on the panels a view already draws (Rachana level 1.13, 2.21.9; ViewModel contract 1.13), drawn "in
place": the item sits dimmed at its target while the server answers, and a refusal goes back with the server's words on the item. The
layer changes no data and draws no row. Library: the views family's lazy part `drag` (library `drishti-views-drag`, loaded by
need('views.part', 'drag')); `viewDrag(view)` binds it to a painted view, `treeDrag(el)` to a `<drishti-tree>` with `reparent`, `DragLayer`
is the layer itself. The painted view answers a move with `answerMove(panel, key, result)`, the tree element with `answerMove(key, result)`.

## What offers what (read from the PanelView)

| Panel | Written as | Gesture | View event |
|---|---|---|---|
| `board` with an `on.move` list | (always) | a card to another cell, or before another card | `move {panel, key, to, lane?, before?}` |
| `tree` | `reparent: true` | a node onto another node (its new parent) or onto the panel (the top level) | `move {panel, key, parent, before?}` |
| `table`, `grid`, `ladder` | `reorder: true` | a row to another place: a line shows where | `reorder {panel, key, before?}` (no `before`: last) |
| any kind above | `drag: { as: <type> }` | an item onto another panel | `drop {panel (the target), type, key, at?}` on a target whose `drop.accepts` has the type |
| any item that can be picked up | M, Shift+F10, the menu key, a right click, a long press let go without moving | "Move to…" | `move-to {panel, key}`: the host draws the menu from the same targets |

A board without an `on.move` list (every view before 1.13) offers nothing, as before. A drop carries a key and a type, never a row. An
empty optional field is left out of a detail. The events are raised through the view (`elements-view:<name>` on its element, and
`handle.on(name)`); a listener that cancels one stops its pending look.

## The host's side

| Call | When |
|---|---|
| `handle.answerMove(panel, key)` (`DragLayer.answer`) | the server took it: the item stays at its target until the host draws its data |
| `handle.answerMove(panel, key, {refused: words})` | the server refused: the item goes back where it was, with the words, "Back where it was." and Dismiss |
| (the host draws the panel again) | the layer marks the rows again: a move not answered yet is dimmed wherever the host put the row; a refusal keeps its words until Dismiss |
| `DragLayer.gesture(panel, name, gesture)` | raises a gesture as a drag would, with the same pending look (a host's "Move to…" choice) |
| `DragLayer.pending` | the moves not settled: `[{panel, key, state, words}]` |

## Actions that send a selection

The same part keeps an action whose host effect sends a selection (`each:` in its `with`, level 1.13, with an optional `max`, at most
500) off while the panel named by `each` has no row selected ("Select one or more rows first") or more than `max` ("At most 2 rows at a
time: 3 are selected"). The words stand beside the button (its description and title) and it is checked again at each selection change
and each draw of the panel. A button the host turned off stays off. The host still checks the selection when the action runs.

## Rows

A board's cards are found by `data-id` and its cells by `data-column` and `data-lane` (drishti-views-board draws them). Every other
kind's rows carry `data-dv-key="<row key>"` (the key of the data entry the rows read, LEVEL-1.13 2.21.9), written by the kind's painter.

## Accessibility and keyboard

Every item that can be picked up is focusable (a roving tab stop per panel; a board keeps its own), has `aria-keyshortcuts="M Shift+F10"`
and a description "Press M or Shift+F10 to move it". The arrows, Home and End move the focus between items. Escape puts a held item back
("Move cancelled"). Each gesture is announced ("Moving TRD-1042 to checking."), then "Moved." or, assertively, "Not moved: <words>". A
pending item is `aria-busy="true"` and says "Saving…" in words; a target held over says "Accepts: trade. Release to add." or "Does not
accept: trade." in words as well as colour. On a touch screen a long press (0.5 s) lifts an item, a plain swipe still scrolls, and the
page scrolls while an item is held at the edge. Text only (`textContent`).

## Tokens and classes

Classes `dv-drag-*` in `elements/drishti-views-drag/drishti_views-drag.css`. Tokens: `--d-accent`, `--d-accent-tint`, `--d-ok`,
`--d-ok-tint`, `--d-bad`, `--d-bad-tint`, `--d-surface`, `--d-ink`, `--d-muted`, `--d-shadow`, `--d-radius`, `--d-sp-2`, `--d-sp-4`,
`--d-sp-6`, `--d-sp-8`, `--d-sp-16`, `--d-fs-12`.
