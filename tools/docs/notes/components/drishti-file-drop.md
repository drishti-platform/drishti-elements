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

Use it for sending a data file. It checks the name ending against `accept`, shows progress and lets the reader cancel. It streams, so large files are fine.

## Sending the file

The element has no upload address, on purpose: it only takes the file and says so with `drishti:pick`. The page decides where it goes and calls `send(url)` on the element's component, which streams the file as the body of a POST and raises `drishti:progress` and `drishti:done`.

```js
const drop = document.querySelector('drishti-file-drop');
drop.addEventListener('drishti:pick', () => { drop.component.send('/uploads').catch((e) => console.error(e)); });
drop.addEventListener('drishti:done', (e) => console.log(e.detail.status, e.detail.reply));
```

## Accessibility

The zone takes focus and Enter opens the file chooser, so dragging is never required. A refused file is said in words.
