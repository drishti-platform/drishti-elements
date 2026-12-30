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

drishti-analytics answers questions about a table **the page already holds**, off the page's thread: filters, sorts, groups, pivots and figures
over a million rows, written as one JSON plan and run by the first-party WebAssembly kernel inside the page's one data worker. It is a
**preview and off as shipped**: nothing happens until the page that builds the runner says `enabled: true`, no product page mounts it, and no
Sutra can name it.

## When to use

Use it when the rows are already on the page (an answer the page fetched with its own rights, a file the person opened, typed arrays a module
made) and the person wants to slice them faster than a round trip: a grid's sort, filter and group levels, a chart from a grouped plan, a quick
figure. Hand it the bytes by transfer (`an.table({arrow})` or `an.table({columns})`) and query with `an.query(table, plan)`.

**Use the server source instead** when the figure is official (anything stored, exported, pinned, shared, reported or checked against a limit:
the server's engines compute those, and server VaR is never replaced by a browser figure), when the rows are not on the page (this release
fetches nothing: no desktop grants, no worker-side fetch), when the page cannot run a worker or WebAssembly (the runner's state is then
`unavailable` and there is no JavaScript stand-in), or when the table is larger than the caps (1 000 000 rows and 256 MB a table by default,
512 MB a page). Tails, component tails and what-ifs are always answered with `preview: true`.

## The plan

One JSON object, version 1, one table. The steps run in a fixed order: `whatIf`, `filter`, `window`, one output form (rows with `select`, groups
with `groupBy` + `aggregates`, figures with `aggregates` alone, or a `pivot`), `sort`, `limit`. A plan with a key it does not know is refused whole
(`AN-400`, naming the key). The JSON Schema is generated from the code into
[drishti-analytics-plan.schema.json](../api/drishti-analytics-plan.schema.json); `checkPlan` is the one checker, on the page and in the worker.

```js
const an = new Drishti.elements.analytics.AnalyticsRunner({ enabled: true });
const t = await an.table({ arrow: bytes, name: 'trades', load: () => fetchAgain() });
const r = await an.query(t, { v: 1, filter: { col: 'desk', in: ['FX', 'Rates'] }, groupBy: ['desk'],
  aggregates: [{ as: 'total', op: 'sum', col: 'mtm' }, { as: 'n', op: 'count' }] });
r.table;   // a ColumnTable of drishti-data-core; r.meta: {form, rows, total, preview, wasm, plan, ms, ...}
```

## The kernel

Every pass over a column is a call into the vendored kernel file (`kernel/drishti_kernel.wasm`, copied by hash from drishti-math; its
`drishti_kernel.md` names the commit). The file exports the 36 functions of the analytics kernel: masks of comparisons, ranges and word sets
and their combinations, grouped count, sum, minimum, maximum, mean, variance and weighted sum, keys of up to four columns, pivot cells, stable
orders of up to four keys with null placement, gathers, quantiles under the nine rules, histograms, running and rolling windows, lags,
differences and ranks, and the matrix totals and tails. JavaScript only sequences the steps, turns words into codes and shapes the answer.
What the preview does not do is refused in words (`AN-422`): a grouped summed vector of filtered rows, a scaled what-if beside a filter,
window columns with different orders, pivot values other than count, sum and mean, and filters, sorts, groups and figures over 64-bit
integer, date or time columns (those are given back as rows). Refusals
lead with words; the code (`AN-400` … `AN-503`) is for a log.

## Grid and chart

`analyticsSource(an, table)` is a data source of drishti-data-core, so a grid uses its server-side row model with the worker as the server
(sort, filter, quick filter over the text columns, group levels with `childCount`; a filter with no plan form is the grid's error state).
`analyticsPivot(an, table)` (the lazy part `pivot`, `Drishti.elements.analytics_pivot`) is the grid's `serverPivot`: one plan per cell level,
the answer in the pivot's own shape; top N, value filters, show as and measures beyond sum, count, avg, min and max are refused in words.
`chartFeed(an, table, plan, chart)` gives a chart its `{columns, values}` data and runs again on `update()`. Both are code a host writes: no
option is added to the grid's or the chart's schema.
