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

### The graph canvas by keyboard and by phone

Open the [formation](../../gallery/drishti_gallery.html#mode=docs&c=designer-graph&tab=examples&ex=0) in the gallery and try each.

1. **Connect by drag.** Drag from the `out` port of Planner to the `in` port of Reviewer: an edge is drawn. Drag a kind from the palette onto the canvas: a node is added at the drop.
2. **Connect by key.** Click Writer, press `C`: choose its source port, then the target node (Board) and its port. The edge is the same one a drag would have made.
3. **Refusals.** Try to join `log` (type `log`) to `in` of Writer (type `message`): the canvas says why in words and writes nothing.
4. **Undo.** Press Ctrl+Z three times and Ctrl+Y once: each action was one step of the page's stack, and the YAML pane follows each step.
5. **Arrange and align.** Select two nodes with the marquee and press Ctrl+Shift+Left to align them; press `L` to arrange the whole graph.
6. **A phone.** At 390 px wide, tap a port and then a node: the connection is made without a drag.

Screenshots needed: the canvas with a selected edge, the refusal message, the phone tap-to-connect.
