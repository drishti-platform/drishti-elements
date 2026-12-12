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

## Live screens: the chart toolbar, the explorer, the card of a mark and the star of bookmarks

These four are drawn by the painter for any host from a ViewModel that Rachana 1.6 and 1.7 wrote. A host writes no markup for them; a Sutra writes the keys and the server answers every figure. The pages of [`drishti-views-makers`](../api/drishti-views-makers.md) and [`drishti-views-overlays`](../api/drishti-views-overlays.md) hold the names.

### A live chart: windows, pause, stale

A `chart` panel that writes `last` over a live data entry draws the newest rows of the table and follows them (the entry's `every` is the throttle: new points are added, the points past the window are dropped, one paint for what arrived).

```yaml
rachana: 1.7
sutra: ticker
version: 1
data:
  ticks: { table: ticks, key: id, live: { every: 500ms, tail: 600 } }
panels:
  - { id: c, kind: chart, type: bar, rows: $.ticks, x: at, y: px, last: { choices: [30s, 1m, 5m], default: 1m } }
```

Over the chart the reader finds the **window chips** the panel wrote (the default is pressed; the window is counted back from the newest `x` held, never from the page's clock), **Pause** and a status chip **Live**, **Paused** or **Stale**. Pause is the reader's own state and writes no key: the chart keeps the rows it shows and says how many came since, and Resume draws them. When the table's schema says stale, the chip and a banner say so, and the line is drawn grey and is not extended. `x` must be a date or time field of the entry's declared fields; the window is at most the entry's `tail` capped at 5,000 rows.

### The explorer: regroup what you follow

A `live` or `grid` panel whose data carries `pivot` shows a field bar over the grid's pivot.

```yaml
panels:
  - id: x
    kind: live
    rows: $.orders
    columns: [ { label: Book, bind: "@.book" }, { label: Side, bind: "@.side" }, { label: Qty, bind: "@.qty" } ]
    pivot: { rows: [book], columns: [side], values: [{ field: qty }], chart: bar, heat: true }
```

The bar holds **Rows** and **Columns** chips: a click or Left moves a chip toward the front, Right back, Delete or the x removes it, and `+ field` adds one of `pivot.fields` (every field when the Sutra writes none), at most four levels each. **Grid / Chart / Both** chooses what is drawn: the chart is made from the pivot's answer as it is (`bar`, `line` or `heatmap`; `heat` with no `chart` opens the heatmap) and follows the live patches. A pivot with no value sums the first figure. The line "pivots the followed window (the newest rows the panel holds, at most 5,000), never the whole table" is always shown: a whole-table pivot is the server's question, not this panel's. On a phone the bar is one **Fields** sheet.

### The card of a mark

`handle.markCard(spec)` (`title`, `mark`, `anchor`, `sheet`, `ask`, `panels`, `drill`, `onFilter`, `onAction`) opens one card over the view for a mark: a bottom sheet over a scrim on a phone (a viewport of 640 px or less, or `sheet: true`; modal, Tab kept inside) and a card anchored to the mark on a wide screen (inside the viewport; a press outside closes it). It opens from a tap or Enter on a mark and never from hovering alone. The focus goes in and comes back to the mark on close; Escape closes. The body is the tooltip page's panels, asked of the host's server (`spec.ask`) or given (`spec.panels`) and drawn in frames: every figure is the server's.

| Button | When | What it does |
|---|---|---|
| Drill through | `spec.drill = { page, field }` | runs the host effect `analytic.goto-page` with the mark's value carried |
| Filter page | the host gives `onFilter` | the host filters its page |
| Close | always | closes the card, the focus back on the mark |

```js
const handle = paint(el, '/views/risk.json', { bookmarks: { list: saved, current: 'Desk view', onSave: (state) => host.save(state) } });
handle.ready.then(() => handle.markCard({ title: 'Rates', mark: { DESK: 'RATES' }, ask: (spec) => host.tooltipPanels(spec),
  drill: { page: 'by-desk', field: 'DESK' }, onFilter: (mark) => host.filterPage(mark) }));
```

The Sutra side is the keys `tooltip`, `drill-to`, `drill-target` and `bookmarks` (Rachana 1.6); the painter draws them and adds no key. Events: `card`.

### The star of bookmarks

`options.bookmarks` (a list, or `{ list, current, save, onSave, onApply }`) draws one star button in the page header. Its menu holds the saved views, the current one marked, and **Save current view** (the host gets the view's state). Choosing a bookmark runs the host effect `analytic.apply-bookmark`. Events: `bookmark`. Both the card and the star load with the overlays part the first time one opens.
