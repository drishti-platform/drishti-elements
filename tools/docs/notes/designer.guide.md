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

## The graph canvas

[`drishti-designer-graph`](../api/drishti-designer-graph.md) (a lazy part of the designer kit, since 4.0.0) is the design surface of a graph: nodes with typed ports and directed edges. A host that designs a formation of roles, a flow of steps or a lineage uses it as the layout canvas is used for pages; it adds no second command stack and no second drag system.

- **The document.** `GraphDoc` holds `nodes` (id, kind, label, `at`) and `edges` (id, `from` and `to` as `node.port`) over `kinds`, each kind with its ports (`id`, `dir` in or out, `type`, `label`). An output joins an input of the same type; the type `any` joins every type; the host adds its own `rule`, and a refusal says why in words.
- **Every step is the page's.** Add, delete (with the edges on it), move, connect, reconnect an end, rename, align (the grid canvas's `alignRects`) and arrange (drishti-graph's layouts) are one step each of the page's `CommandStack`; the picks are the page's `Selection`, so the outline, the inspector and the YAML pane follow. Every pointer action is a drag of the page's `DragHub`: a node by its head, from a port to a port, the end of the selected connection, a marquee, a kind from the palette.
- **Every pointer action has a key.** Arrows pick the neighbour, Alt+arrows move by the grid (a run of them is one step), `C` connects (the source port, the target node and the target port, each chosen from a list when several fit), `E` walks a node's connections, `R` and `Shift+R` move an end, Ctrl+Shift+arrows align, `L` arranges, Delete, Ctrl+Z and Ctrl+Y. On a phone, a tap on a port and then a tap on a node connects.
- **Markers.** The host's lint, keyed by node or edge id, goes to `setMarkers`: a word on the node as well as a colour, a line under the toolbar and the screen reader's live region. `outline()` feeds the outline; a minimap is drawn off a phone.
- **The text follows.** Every step tells the host the operation in the words of the `yaml-write` patch primitives (`setKey`, `removeKey`, `insertItem`, `removeItem`, `moveItem`: path, key, at, value; the inverse on undo and redo), so the host patches only the lines it touches and every other line keeps its bytes. A target the primitives refuse (flow style, an anchor on the line, several documents) is said in words: "edit it in Advanced".

```js
const doc = new GraphDoc({ kinds, stack: new CommandStack() });
doc.on('ops', (e) => patchTheText(e.ops));      // setKey, insertItem, removeItem ... for the YAML pane
new GraphCanvas(el, { doc, selection: new Selection(), hub: new DragHub() });
```

The gallery's [formation on the graph canvas](../../gallery/drishti_gallery.html#mode=docs&c=designer-graph&tab=examples) runs it, and the tutorial has it as a step.
