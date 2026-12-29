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

Rows as cards in columns by status, with optional horizontal lanes.

## When to use

- Use it for work that moves through states: approvals, incidents, tickets, breaks.
- The board does not change your data: a move raises an event and your application decides (`move: true` turns moving on).
- When the server sends only some cards, give the column totals in `counts`; without them the board says "loaded".

## Accessibility

- Cards are reached with the keyboard: Up, Down, Home and End inside a column, Left and Right across columns, Enter selects.
- M starts a move: arrows pick the column and lane, Enter raises it, Escape cancels; the target is announced. Dragging does the same.

## Events from inside the board

`drishti:board-select` (`detail.id`, `detail.row`, `detail.link`) and `drishti:board-move` (`detail.id`, `detail.from`, `detail.to`).
