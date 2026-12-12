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

## Run compare

[`drishti-tree-compare`](../api/drishti-tree-compare.md) (a lazy part of the tree family, since 4.0.0) draws two runs of spans side by side on one shared axis and window, row against row: `<drishti-spans-compare>`. Two nights of one job line up because each run's times are rebased to its own first start.

- **Matching.** The host gives the pairs (`pairs: [{a, b, change}]`), or the rows are matched by span id (`matchById`). A span no pair names is appended as added or removed, never dropped.
- **Changes are words.** `same`, `changed`, `moved`, `added`, `removed`, or the host's own word (with `changeTones`): each is drawn by its tone (a band across the row), a mark and its word, never by colour alone. A figure the reader may not see makes a restricted delta.
- **Reading it.** *Changes only* (key `c`), previous and next change (`[` and `]`, or `p` and `n`), zoom, All; the legend counts the changes; the table of pairs sits under the drawing. On a phone the names narrow and the drawing scrolls, not the page.
- **One calculation.** The window is one run's `SpansModel` and a bar is `SpansModel.layout`; nothing of a span's time, tone, figure or bar is computed twice. The event `drishti:compare-select` carries the pair the reader picked.

The tutorial's step 2 runs it with the matching given, by id, with changes only and in the terminal density.
