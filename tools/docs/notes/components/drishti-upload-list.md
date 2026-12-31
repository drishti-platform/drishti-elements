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

Use it when a reader sends one or more files that your server checks: a large drop area, then one card per file with its state in words, its own progress bar, the server's checks and Cancel or Remove. It sends no byte itself: your page sends each file on `send` and reports back. A file of the wrong ending, too large, or one too many is refused at once and never sent. `ready` tells you when every file is ready, so a Load button can wait for it.

## Accessibility

The drop area takes focus and Enter opens the file chooser, so dragging is never needed. Each card is named by its file; its state is in words and its bar is a named `progressbar`. A refusal is announced. Remove and Cancel are native buttons, and the focus moves to the next card when one is removed.
