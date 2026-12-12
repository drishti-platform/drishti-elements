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

## The rules editor

[`drishti-designer-rules`](../api/drishti-designer-rules.md) (a lazy part, since 4.0.0) is the control the Format pane draws for a format schema's `x-control: rules` and `x-control: conditional`. `formatSections(family, type, env)` gives such a property the widget `drishti-rules` (a list, not JSON text); the designer loads the part by name the first time one is drawn, so a pane with no rules property never pays for it. The value in and out is exactly the list the key holds, so a host writes it as it wrote the text: `formatChange` answers the key and the list, and an empty list removes the key. `env` is `{measures, fields, modelMeasures, format}`: what a rule may colour, what a colour per value may colour, and what a rule may be judged on; with none, a name is typed; `format` is the panel's format: given, the short-form section (`x-control: conditional`) is drawn only when the format already holds short-form rules, so a rule is added in one place. A card shows its header, summary and preview and opens only while it is edited or just added.

- **Cards.** One card per rule, its kind (Rule, Colour scale, Icons, Colour per value) chosen on the card; changing the kind starts that kind's defaults and keeps what is coloured when it still can be. Add a rule takes the kind from the list beside it.
- **Keyboard.** Every control is a native one. Alt+Up and Alt+Down move the rule the focus is in; Remove puts the focus on the rule that took its place, or on Add when none is left. Numbers are written when the field is left or Enter is pressed, so a Tab goes on to the next field.
- **What is wrong** is said in words under the rule (a comparison with no value, a scale with no colour, thresholds out of order); the list is still written, as the old designer did. A rule of a kind the editor does not know, and any key it does not know, is kept as it is.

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
