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
## When to use

Use it to show a long job while it runs: an import, a recalculation, a report being built. It draws the newest run as a bar (or as named steps) and the earlier runs as a short list, from the rows your server sends. It starts nothing and cancels nothing: Cancel raises `cancel` and your page asks the server. Each run's end (`done`, `failed`, `cancelled`) is said once, when the rows say so, never for a run that had already ended when the panel first saw it.

## Accessibility

The panel is a named group; the bar is a `progressbar` with its value and its state in words (`aria-valuetext`), or without a value while the run gives no percent. Steps are a list with the current step marked. The end of a run is announced politely. State is always in words, never by colour alone. Cancel is a native button, reached by Tab.
