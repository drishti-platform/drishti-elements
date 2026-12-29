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
# Svelte starter

Svelte (4 and 5) uses an Elements custom element as it is; the kit's action binds properties and events by the binding rules
([KITS.md](../../KITS.md#the-binding-rules)). [App.svelte](src/App.svelte) is the desk picker and the grid of trades.

1. `python3 tools/elements/cli.py pack --libs grid-view,inputs-core --out public/drishti`, and load the two files in the page.
2. `npm install ./drishti-elements-<version>.tgz`
